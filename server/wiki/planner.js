import {
  applyThinkingProtocol,
  stripThinkTags,
  normalizeProtocolTarget,
  DEFAULT_WIRE_MODELS,
} from '../model_protocol.js';
import {
  isChineseLang,
  ragFailError,
  abortError,
  throwIfAborted,
  safeParseJson,
} from './dom_parser.js';

/**
 * 知识库 LLM 规划 / 长文目录路由 / 消歧义义项选择。
 *
 * 特性：
 *  - 全链路走 server/model_protocol.js，兼容 TTF / Mference / Maple / Qwen 3.5 9B / DeepSeek
 *  - 按 ZIM 语种切换中/英提示词（1A）
 *  - 附带最近 2~3 轮纯问答上下文做指代消解（2A）
 *  - 允许返回 {"target_articles": []} 跳过纯闲聊/纯代码等无需查库的提问（3A）
 */

export const MAIN_PLANNER_SYSTEM = `[任务] 从用户的提问（必要时参考最近对话上下文以消解“他/她/它/这个”等指代）中，提取需要在中文百科全书里检索的条目名称。
[输出] 只输出一个 JSON 对象：{"target_articles": ["条目名"]}，不要输出任何其他文字。
[规则]
1. 若提问属于纯闲聊、感谢、纯粹的代码编写/调试或纯数学计算等无需查阅百科事实的问题，输出 {"target_articles": []}。
2. 需要查阅百科时，默认只给 1 个条目；只有当提问确实同时涉及两个彼此独立、且都必须分别查证的实体时，才给 2 个。
3. 条目名必须是中文百科中真实存在的规范名称：人物用最通行的中文全名译名，外国人名的名与姓之间用间隔号「·」（如「艾伦·图灵」），不要用连字符、空格或外文原名；机构/作品/事件用通行名。
4. 不要保留疑问词、代词或解释性文字；问「X 是谁 / X 是什么」时，只输出 X 本身对应的条目。`;

export const MAIN_PLANNER_SYSTEM_EN = `[Task] Extract the Wikipedia article title(s) to look up for the user's question (using recent conversation context if needed to resolve pronouns like "he/she/it/this").
[Output] Output ONLY a JSON object: {"target_articles": ["Article Title"]}, with no extra text.
[Rules]
1. If the request is casual chitchat, thanks, pure coding/debugging, or pure math that does NOT need encyclopedia facts, output {"target_articles": []}.
2. Otherwise return 1 exact Wikipedia title by default, or 2 only when two independent entities must be verified.
3. Use standard English Wikipedia canonical article titles (no question words, pronouns, or commentary).`;

export function buildCompactHistory(historyMessages, maxTurns = 3) {
  if (!Array.isArray(historyMessages) || historyMessages.length === 0) return '';
  const slice = historyMessages.slice(-(maxTurns * 2));
  const lines = [];
  for (const m of slice) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    const raw = typeof m.content === 'string' ? m.content : '';
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const clipped = clean.length > 260 ? `${clean.slice(0, 260)}…` : clean;
    lines.push(`${m.role === 'user' ? 'User' : 'Assistant'}: ${clipped}`);
  }
  return lines.join('\n');
}

export const MAIN_PLANNER_USER = (query, historyText = '', language = 'zh') => {
  const ctxBlock = historyText
    ? isChineseLang(language)
      ? `[最近对话上下文]\n${historyText}\n\n`
      : `[Recent Context]\n${historyText}\n\n`
    : '';
  if (isChineseLang(language)) {
    return `${ctxBlock}[示例]
问：特斯拉现在的CEO是谁？
答：{"target_articles": ["特斯拉公司", "埃隆·马斯克"]}
问：谢谢你的解答！
答：{"target_articles": []}
问：帮我用 Python 写一个快速排序。
答：{"target_articles": []}
问：哥白尼是谁？
答：{"target_articles": ["尼古拉·哥白尼"]}

问：${query}
答：`;
  }
  return `${ctxBlock}[Examples]
Q: Who is the CEO of Tesla?
A: {"target_articles": ["Tesla, Inc.", "Elon Musk"]}
Q: Thanks for your help!
A: {"target_articles": []}
Q: Write a quicksort function in Python.
A: {"target_articles": []}
Q: What is TCP/IP?
A: {"target_articles": ["Internet protocol suite"]}

Q: ${query}
A:`;
};

export async function callMainModel(
  prompt,
  { systemPrompt = null, maxTokens = 64, timeoutMs = 30000, temperature = 0, seed = null, signal = null, modelRef = null } = {}
) {
  if (!modelRef || (modelRef.provider !== 'deepseek' && !modelRef.port)) {
    throw ragFailError(
      '规划模型未指定：RAG 请求缺少当前对话模型信息（chatModel）',
      'Planning model not specified: the RAG request is missing the current chat model info (chatModel)'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let abortedByUser = false;
  if (signal) {
    if (signal.aborted) {
      abortedByUser = true;
      controller.abort();
    } else {
      signal.addEventListener(
        'abort',
        () => {
          abortedByUser = true;
          controller.abort();
        },
        { once: true }
      );
    }
  }

  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: prompt });

  let apiUrl;
  let targetModel;
  let protocolTarget;
  const headers = { 'Content-Type': 'application/json' };
  if (modelRef.provider === 'deepseek') {
    if (!String(modelRef.apiKey || '').trim()) {
      clearTimeout(timer);
      throw ragFailError('DeepSeek API Key 未配置', 'DeepSeek API key is not configured');
    }
    const base = String(modelRef.baseUrl || 'https://api.deepseek.com')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/chat\/completions\/?$/, '');
    apiUrl = base.endsWith('/v1') ? base : `${base}/v1`;
    protocolTarget = 'deepseek';
    targetModel = modelRef.model || DEFAULT_WIRE_MODELS.deepseek;
    headers.Authorization = `Bearer ${modelRef.apiKey.trim()}`;
  } else {
    apiUrl = `http://127.0.0.1:${modelRef.port}`;
    protocolTarget = normalizeProtocolTarget(modelRef.engine || 'ttf');
    targetModel = modelRef.model || DEFAULT_WIRE_MODELS[protocolTarget] || 'default';
  }

  const payload = {
    model: targetModel,
    messages,
    stream: false,
    temperature,
    max_tokens: maxTokens,
    ...(seed !== null ? { seed } : {}),
    ...(protocolTarget === 'ttf' ? { top_p: 0.95, top_k: 64, repetition_penalty: 1.0 } : {}),
  };
  applyThinkingProtocol(payload, protocolTarget, { enabled: false });

  try {
    const res = await fetch(`${apiUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
    clearTimeout(timer);
    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      throw ragFailError(
        `规划模型请求失败 HTTP ${res.status}（${apiUrl}）${bodyText ? `：${bodyText.slice(0, 200)}` : ''}`,
        `Planning model request failed with HTTP ${res.status} (${apiUrl})${bodyText ? `: ${bodyText.slice(0, 200)}` : ''}`
      );
    }

    const data = await res.json().catch(() => null);
    const rawContent = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? '';
    const cleaned = stripThinkTags(rawContent);
    if (!cleaned) {
      throw ragFailError(
        '规划模型返回空内容（若使用思考型模型，请检查其是否支持关闭思考）',
        'Planning model returned an empty response (if this is a thinking model, check that thinking can be disabled)'
      );
    }
    return cleaned;
  } catch (err) {
    clearTimeout(timer);
    if (abortedByUser) throw abortError();
    if (err?.name === 'AbortError') {
      throw ragFailError(
        `规划模型请求超时（${Math.round(timeoutMs / 1000)}s，${apiUrl}）`,
        `Planning model request timed out after ${Math.round(timeoutMs / 1000)}s (${apiUrl})`
      );
    }
    if (err?.cause?.code === 'ECONNREFUSED') {
      throw ragFailError(
        `无法连接规划模型 ${apiUrl}（服务未启动或端口不对）`,
        `Cannot reach the planning model at ${apiUrl} (service not running or wrong port)`
      );
    }
    throw err;
  }
}

export async function planQueryWithMainModel(
  query,
  signal,
  modelRef = null,
  { historyMessages = [], language = 'zh' } = {}
) {
  if (!query || typeof query !== 'string') return null;
  throwIfAborted(signal);
  const trimmed = query.trim();
  if (!trimmed) return null;

  const historyText = buildCompactHistory(historyMessages, 3);
  const systemPrompt = isChineseLang(language) ? MAIN_PLANNER_SYSTEM : MAIN_PLANNER_SYSTEM_EN;
  const userPrompt = MAIN_PLANNER_USER(trimmed, historyText, language);

  const out = await callMainModel(userPrompt, {
    systemPrompt,
    maxTokens: 64,
    timeoutMs: 30000,
    signal,
    modelRef,
  });

  const cleaned = stripThinkTags(out);
  const parsed = safeParseJson(cleaned);
  if (!(parsed && Array.isArray(parsed.target_articles))) {
    throw ragFailError(
      `规划输出不是合法 JSON：${cleaned.slice(0, 160)}`,
      `Planning output is not valid JSON: ${cleaned.slice(0, 160)}`
    );
  }
  const articles = parsed.target_articles
    .map((a) => String(a).replace(/[《》]/g, '').trim())
    .filter(Boolean)
    .slice(0, 2);
  return {
    needs_wiki: articles.length > 0,
    target_articles: articles,
    planner: 'main-model',
    language,
  };
}

export async function planQuery(query, signal, modelRef = null, opts = {}) {
  return planQueryWithMainModel(query, signal, modelRef, opts);
}

export async function routeArticleSectionsWithSLM(
  query,
  headings,
  infoboxKeys,
  signal,
  modelRef = null,
  language = 'zh'
) {
  if (!query || (!headings.length && !infoboxKeys.length)) {
    return { sections: [], keys: [] };
  }
  throwIfAborted(signal);

  const zh = isChineseLang(language);
  const systemPrompt = zh
    ? `[任务] 从百科条目的章节大纲与 Infobox 属性列表中，挑选最可能直接包含用户问题答案的小节与属性。
[输出] 只输出一个 JSON 对象：{"sections": ["小节名称"], "keys": ["属性名称"]}，不要输出任何其他文字。
[规则]
1. sections 选 1~2 个最相关小节；keys 选 1~3 个最相关属性。
2. 名称必须与给定列表逐字一致，不要改写、翻译或补充。
3. 若都无法确定，输出空数组。`
    : `[Task] Choose the most relevant section titles and infobox keys to answer the user's question.
[Output] Output ONLY JSON: {"sections": ["Section Title"], "keys": ["Key Name"]}.
[Rules]
1. Pick 1-2 sections and 1-3 keys verbatim from the provided lists.
2. Output empty arrays if uncertain.`;

  const userPrompt = zh
    ? `用户问题：${query}\n章节大纲：${JSON.stringify(headings.slice(0, 25))}\n属性列表：${JSON.stringify(infoboxKeys.slice(0, 30))}\n\n输出：`
    : `Question: ${query}\nSections: ${JSON.stringify(headings.slice(0, 25))}\nInfobox keys: ${JSON.stringify(infoboxKeys.slice(0, 30))}\n\nOutput:`;

  const out = await callMainModel(userPrompt, {
    systemPrompt,
    maxTokens: 80,
    timeoutMs: 30000,
    signal,
    modelRef,
  });
  if (!out) return { sections: [], keys: [] };
  const parsed = safeParseJson(out);
  if (parsed) {
    return {
      sections: Array.isArray(parsed.sections) ? parsed.sections : [],
      keys: Array.isArray(parsed.keys) ? parsed.keys : [],
    };
  }
  return { sections: [], keys: [] };
}

export async function pickSenseWithMainModel(
  question,
  senses,
  signal,
  modelRef = null,
  language = 'zh'
) {
  if (!senses || senses.length === 0) return null;
  throwIfAborted(signal);

  const zh = isChineseLang(language);
  const systemPrompt = zh
    ? `[任务] 用户用某个词提问，该词在百科中有多个不同含义。下面给出候选条目。
[输出] 只输出一个 JSON 对象：{"pick": "条目名称"} 或 {"pick": null}，不要输出任何其他文字。
[规则]
1. 选出最符合用户问题意图的一个，名称必须与候选列表逐字一致。
2. 若都不相关，输出 {"pick": null}。严禁猜测。`
    : `[Task] The queried term is ambiguous. Pick the best matching article from the candidates.
[Output] Output ONLY JSON: {"pick": "Article Title"} or {"pick": null}.
[Rules]
1. Match the title verbatim from the list. Output null if none fits.`;

  const lines = senses.map((s) => `- ${s.title}${zh ? '：' : ': '}${s.description}`).join('\n');
  const userPrompt = zh
    ? `[用户问题]\n${question}\n\n[候选条目]\n${lines}\n\n[输出]`
    : `[Question]\n${question}\n\n[Candidates]\n${lines}\n\n[Output]`;

  const out = await callMainModel(userPrompt, {
    systemPrompt,
    maxTokens: 64,
    timeoutMs: 30000,
    signal,
    modelRef,
  });
  if (!out) return null;
  const parsed = safeParseJson(out);
  const pick = parsed && typeof parsed.pick === 'string' ? parsed.pick.trim() : '';
  if (!pick) return null;
  const target = senses.find((s) => s.title === pick);
  return target ? target.title : null;
}
