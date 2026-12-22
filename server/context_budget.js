/**
 * 统一的上下文预算、分词估算、滑动窗口裁剪与校准逻辑。
 * 同时被服务端（server/session_service.js）与前端（src/utils/token.ts、src/services/chatTurn.ts）复用，
 * 保证两端的 token 估算、视觉过滤、裁剪阈值与校准行为 100% 一致。
 */

export const CALIBRATION_PROVIDERS = ['ttf', 'watershed', 'maple', 'qwen-qa', 'deepseek'];

export function createDefaultCalibrationFactors() {
  return {
    ttf: 1.0,
    watershed: 1.0,
    maple: 1.0,
    'qwen-qa': 1.0,
    deepseek: 1.0,
  };
}

export function normalizeBudgetProvider(provider) {
  const raw = String(provider || '').toLowerCase();
  if (raw === 'deepseek') return 'deepseek';
  if (raw === 'watershed') return 'watershed';
  if (raw === 'qwen-qa') return 'qwen-qa';
  if (raw === 'maple' || raw === 'maple-mlx') return 'maple';
  if (raw === 'ttf' || raw === 'turbo-fieldfare') return 'ttf';
  return 'qwen-qa';
}

/** 与 src/utils/providerCapabilities.ts 及 session_service 视觉拦截名单保持一致 */
export function supportsVisionForProvider(provider) {
  const p = normalizeBudgetProvider(provider);
  return p === 'ttf' || p === 'qwen-qa' || p === 'deepseek';
}

/**
 * 计算实际可用的输入上下文预算（总窗口 - 输出预留），以及滑动窗口触发/目标阈值。
 */
export function computePromptBudget(maxContext, maxTokens) {
  const safeMaxContext = Math.max(2048, Number(maxContext) || 16384);
  const rawReserved =
    maxTokens !== undefined && maxTokens !== null && Number.isFinite(Number(maxTokens))
      ? Math.max(0, Number(maxTokens))
      : Math.floor(safeMaxContext / 2);
  const availablePromptBudget = Math.min(
    safeMaxContext,
    Math.max(1024, safeMaxContext - rawReserved)
  );
  const reservedOutputTokens = Math.max(0, safeMaxContext - availablePromptBudget);
  const triggerThreshold = Math.floor(availablePromptBudget * 0.85);
  const targetThreshold = Math.floor(availablePromptBudget * 0.7);
  return {
    maxContext: safeMaxContext,
    reservedOutputTokens,
    availablePromptBudget,
    triggerThreshold,
    targetThreshold,
  };
}

/** 使用 EMA 平滑更新单个 Provider 的分词器校准系数（严禁跨 Provider 共享） */
export function updateCalibrationFactor(prevFactor, realTokens, rawEstimatedTokens) {
  if (!(realTokens > 0) || !(rawEstimatedTokens > 0)) return prevFactor || 1.0;
  const ratio = Math.min(2.5, Math.max(0.5, realTokens / rawEstimatedTokens));
  const base =
    typeof prevFactor === 'number' && prevFactor >= 0.5 && prevFactor <= 2.5 ? prevFactor : 1.0;
  // 若尚未偏离默认 1.0，首轮样本权重稍大（0.5）；其后平滑收敛（0.3）
  const alpha = Math.abs(base - 1.0) < 0.001 ? 0.5 : 0.3;
  return Number((base * (1 - alpha) + ratio * alpha).toFixed(4));
}

export function applyCalibration(tokens, provider, factors) {
  const key = normalizeBudgetProvider(provider);
  const raw = factors && typeof factors[key] === 'number' ? factors[key] : 1.0;
  const factor = raw >= 0.5 && raw <= 2.5 ? raw : 1.0;
  return Math.max(0, Math.round((Number(tokens) || 0) * factor));
}

export function estimateTextTokens(text, provider = 'ttf') {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;

  const p = normalizeBudgetProvider(provider);
  const cjkMatches = trimmed.match(/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkLength = trimmed.length - cjkCount;

  if (p === 'deepseek') {
    // DeepSeek 100K Byte-level BPE
    return Math.max(1, Math.ceil(cjkCount * 0.6) + Math.ceil(nonCjkLength / 3.5));
  }
  if (p === 'watershed' || p === 'qwen-qa') {
    // Qwen 3.5 / 4 152K+ Byte-level BPE
    return Math.max(1, Math.ceil(cjkCount * 0.62) + Math.ceil(nonCjkLength / 3.6));
  }
  if (p === 'maple') {
    // Maple Preview 20B-A1B
    return Math.max(1, Math.ceil(cjkCount * 0.68) + Math.ceil(nonCjkLength / 3.7));
  }
  // TurboFieldfare / Gemma 4 256K SentencePiece
  return Math.max(1, Math.ceil(cjkCount * 0.75) + Math.ceil(nonCjkLength / 3.8));
}

/** 根据当前模型是否支持视觉，估算图片占用的 token 数 */
export function estimateImageTokens(imageCount, provider = 'ttf') {
  const count = Math.max(0, Number(imageCount) || 0);
  if (count === 0) return 0;
  if (!supportsVisionForProvider(provider)) return 0;
  const p = normalizeBudgetProvider(provider);
  const perImage = p === 'deepseek' ? 1400 : 576;
  return count * perImage;
}

/**
 * 估算会话持久化历史 token 数：
 * 仅计入 systemPrompt、user/assistant 正文与当前模型实际会发送的图片 token；
 * 排除思考内容（reasoningContent）及一次性 RAG 包装文本。
 */
export function estimateHistoryTokens(messages, systemPrompt = '', provider = 'ttf') {
  let total = 0;
  if (systemPrompt && typeof systemPrompt === 'string' && systemPrompt.trim()) {
    total += estimateTextTokens(systemPrompt.trim(), provider) + 4;
  }
  if (!Array.isArray(messages)) return total;

  for (const msg of messages) {
    if (!msg) continue;
    if (msg.role === 'user' || msg.role === 'assistant') {
      total += estimateTextTokens(msg.content || '', provider) + 4;
      if (Array.isArray(msg.images) && msg.images.length > 0) {
        total += estimateImageTokens(msg.images.length, provider);
      }
    }
  }
  return total;
}

/**
 * 统一滑动窗口裁剪：
 * - 当校准后的估算值超过 availablePromptBudget * 85% 时，按 (user, assistant) 成对剔除最早历史，
 *   回退至 70% 目标水位；
 * - 始终保留最新一条消息（即使它本身已接近预算上限）。
 */
export function selectActiveContextMessages(messages, opts = {}) {
  if (!Array.isArray(messages) || messages.length <= 1 || !opts?.maxContext) {
    return Array.isArray(messages) ? [...messages] : [];
  }

  const {
    systemPrompt = '',
    maxContext,
    maxTokens,
    provider = 'ttf',
    calibrationFactors = null,
  } = opts;
  const { triggerThreshold, targetThreshold } = computePromptBudget(maxContext, maxTokens);

  const measure = (list) =>
    applyCalibration(estimateHistoryTokens(list, systemPrompt, provider), provider, calibrationFactors);

  let candidate = [...messages];
  let currentTokens = measure(candidate);
  if (currentTokens <= triggerThreshold) {
    return candidate;
  }

  while (candidate.length > 1 && currentTokens > targetThreshold) {
    const removeCount =
      candidate.length >= 3 && candidate[0]?.role === 'user' && candidate[1]?.role === 'assistant'
        ? 2
        : 1;
    // 永不删掉最后一条（当前最新消息）
    const safeRemove = Math.min(removeCount, candidate.length - 1);
    candidate = candidate.slice(safeRemove);
    currentTokens = measure(candidate);
  }

  return candidate;
}

/** 二分法按目标 token 预算安全截断文本（优先在换行处断开） */
export function truncateTextToTokenBudget(text, maxTokens, provider = 'ttf') {
  if (!text || typeof text !== 'string' || maxTokens <= 0) return '';
  if (estimateTextTokens(text, provider) <= maxTokens) return text;

  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (estimateTextTokens(text.slice(0, mid), provider) <= maxTokens) lo = mid;
    else hi = mid - 1;
  }
  let cut = text.slice(0, lo);
  const lastNewline = cut.lastIndexOf('\n');
  if (lastNewline > lo * 0.7) {
    cut = cut.slice(0, lastNewline);
  }
  return cut.trim();
}
