import fs from 'fs';
import {
  DEFAULT_KIWIX_PORT,
  KiwixProcess,
  expandTilde,
  isValidZimFile,
  saveStoredConfig,
} from './wiki/kiwix_process.js';
import {
  toSimplifiedChinese,
  getAllVariants,
  getQueryVariants,
  isChineseLang,
  normalizeTextForLang,
  normalizeZimLanguage,
  parseWikipediaDOM,
  detectDisambiguation,
  extractSenses,
  assembleArticleContext,
  ragFailError,
  throwIfAborted,
} from './wiki/dom_parser.js';
import {
  callMainModel,
  planQuery,
  planQueryWithMainModel,
  routeArticleSectionsWithSLM,
  buildCompactHistory,
} from './wiki/planner.js';
import {
  WikiRetriever,
  isNonArticleTitle,
  relevanceScore,
} from './wiki/retrieval.js';

// ---------------------------------------------------------------------------
// RAG 阶段上报（按 sessionId 隔离，避免多会话切换串台）
// ---------------------------------------------------------------------------
const ragStageBySession = new Map();
let lastRagStage = { stage: 'idle', detail: '', at: 0, history: [], sessionId: null };
const ragStageListeners = new Set();

export function onRagStageChange(listener) {
  if (typeof listener !== 'function') return () => {};
  ragStageListeners.add(listener);
  return () => ragStageListeners.delete(listener);
}

function setRagStage(stage, detail = '', sessionId = null) {
  const now = Date.now();
  const key = sessionId || '__default__';
  const prev = ragStageBySession.get(key) || { history: [] };
  const history = [...prev.history, { stage, detail, at: now }];
  if (history.length > 12) history.shift();
  const entry = { stage, detail, at: now, history, sessionId };
  ragStageBySession.set(key, entry);
  // 限制 Map 大小防止长期运行泄漏
  if (ragStageBySession.size > 32) {
    const oldest = ragStageBySession.keys().next().value;
    ragStageBySession.delete(oldest);
  }
  lastRagStage = entry;
  for (const listener of ragStageListeners) {
    try {
      listener({ stage, detail, at: now, sessionId });
    } catch {
      // ignore listener errors
    }
  }
}

// ---------------------------------------------------------------------------
// 门面类：统一对外接口 + HTTP API
// ---------------------------------------------------------------------------
class WikiService {
  constructor() {
    this.kiwix = new KiwixProcess();
    this.retriever = new WikiRetriever(this.kiwix, {
      onStage: (stage, detail, sessionId) => setRagStage(stage, detail, sessionId),
    });
  }

  // ---- 属性代理（保持对 proxy.js / session_service.js / 测试的兼容） ----
  get port() { return this.kiwix.port; }
  set port(v) { this.kiwix.port = v; }
  get currentZimPath() { return this.kiwix.currentZimPath; }
  set currentZimPath(v) { this.kiwix.currentZimPath = v; }
  get contentId() { return this.kiwix.contentId; }
  set contentId(v) { this.kiwix.contentId = v; }
  get language() { return this.kiwix.language; }
  set language(v) { this.kiwix.language = v; }
  get bookTitle() { return this.kiwix.bookTitle; }
  get articleCount() { return this.kiwix.articleCount; }
  get mediaCount() { return this.kiwix.mediaCount; }
  get isOnline() { return this.kiwix.isOnline; }
  set isOnline(v) { this.kiwix.isOnline = v; }
  get isStarting() { return this.kiwix.isStarting; }
  get enabled() { return true; }

  // ---- 生命周期 ----
  findZimFile(p) { return this.kiwix.findZimFile(p); }
  findKiwixServeBin() { return this.kiwix.findKiwixServeBin(); }
  deriveStatus() { return this.kiwix.deriveStatus(); }
  checkHealth() { return this.kiwix.checkHealth(); }
  startService(p) { return this.kiwix.startService(p); }
  stopService() { return this.kiwix.stopService(); }
  restartService() { return this.kiwix.restartService(); }
  initWatcher() { return this.kiwix.initWatcher(); }
  shutdownSync() { return this.kiwix.shutdownSync(); }
  shutdownForce() { return this.kiwix.shutdownForce(); }

  // ---- 检索转发 ----
  search(rawTerm) { return this.retriever.search(rawTerm); }
  getSummary(title, userQuery = '') { return this.retriever.getSummary(title, userQuery); }
  getFullArticleText(title) { return this.retriever.getFullArticleText(title); }
  _suggestTitles(variants) { return this.retriever.suggestTitles(variants); }
  _resolveForKeyword(keyword, question, signal, modelRef = null, sessionId = null) {
    return this.retriever.resolveForKeyword(keyword, question, signal, modelRef, sessionId);
  }
  _fetchSummaryForTitle(title, userQuery = '', rejectStrongDisambig = false, signal, modelRef = null, sessionId = null) {
    return this.retriever.fetchSummaryForTitle(title, userQuery, rejectStrongDisambig, signal, modelRef, sessionId);
  }

  // ---- Atomic RAG Pipeline ----
  async getRagContext(query, signal, modelRef, { historyMessages = [], sessionId = null } = {}) {
    if (!modelRef || (modelRef.provider !== 'deepseek' && !modelRef.port)) {
      throw ragFailError(
        '规划模型未指定：RAG 请求缺少当前对话模型信息（chatModel）',
        'Planning model not specified: the RAG request is missing the current chat model info (chatModel)'
      );
    }
    throwIfAborted(signal);
    if (!query || typeof query !== 'string' || !query.trim()) {
      return { needsWiki: false, citations: [], promptContext: '', metadata: { latencyMs: 0 } };
    }

    const expandedZim = expandTilde(this.currentZimPath);
    if (!this.isOnline || (expandedZim && !fs.existsSync(expandedZim))) {
      return {
        needsWiki: false,
        citations: [],
        promptContext: '',
        metadata: { latencyMs: 0, offline: true },
      };
    }

    const startTime = Date.now();
    const lang = this.language || 'zh';
    const trimmed = query.trim();
    const normalizedQuery = normalizeTextForLang(trimmed, lang);

    setRagStage('planning', '', sessionId);

    // 1. 语言感知 + 多轮指代消解 + 空数组跳过查库（1A / 2A / 3A）
    const plan = await planQuery(normalizedQuery, signal, modelRef, {
      historyMessages,
      language: lang,
    });
    const plannerName = plan?.planner || 'main-model';
    const targetArticles = Array.isArray(plan?.target_articles) ? plan.target_articles.slice(0, 2) : [];

    // 3A：规划模型判定无需查库（纯闲聊/纯代码/纯数学）→ 0 次 Kiwix 检索，直接进入主回答
    if (targetArticles.length === 0) {
      return {
        needsWiki: false,
        citations: [],
        promptContext: '',
        metadata: {
          planner: plannerName,
          language: lang,
          skipped: true,
          latencyMs: Date.now() - startTime,
          plan,
          retrieval: ['skipped'],
        },
      };
    }

    const validCitations = [];
    const seenTitles = new Set();
    const seenUrls = new Set();
    const traces = [];

    for (let ei = 0; ei < targetArticles.length; ei++) {
      const entity = targetArticles[ei];
      setRagStage('resolving', `${ei + 1}/${targetArticles.length} · ${entity}`, sessionId);
      const { articles, trace } = await this.retriever.resolveForKeyword(
        entity,
        trimmed,
        signal,
        modelRef,
        sessionId
      );
      traces.push(`${entity} → ${trace}`);
      if (!articles || articles.length === 0) continue;

      for (const article of articles) {
        const normTitle = article.title.trim().toLowerCase();
        const normUrl = article.url.trim().toLowerCase();
        if (seenTitles.has(normTitle) || seenUrls.has(normUrl)) continue;
        seenTitles.add(normTitle);
        seenUrls.add(normUrl);
        validCitations.push({
          title: article.title,
          url: article.url,
          context: article.context,
        });
      }
    }

    if (validCitations.length === 0) {
      return {
        needsWiki: false,
        citations: [],
        promptContext: '',
        metadata: {
          planner: plannerName,
          language: lang,
          latencyMs: Date.now() - startTime,
          plan,
          retrieval: traces,
        },
      };
    }

    const contextSections = validCitations.map((c) => `【${c.title}】\n${c.context}`);
    return {
      needsWiki: true,
      // citations 仅存 { title, url }；本轮实际注入的完整原文统一存放在 promptContext / message.ragContext
      citations: validCitations.map(({ title, url }) => ({ title, url })),
      promptContext: contextSections.join('\n\n'),
      metadata: {
        planner: plannerName,
        language: lang,
        latencyMs: Date.now() - startTime,
        plan,
        articleCount: contextSections.length,
        retrieval: traces,
      },
    };
  }

  // ---- HTTP API ----
  async handleApi(req, res) {
    const sendJson = (code, obj) => {
      if (res.headersSent) return;
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(obj));
    };
    try {
      const host = req.headers.host || '127.0.0.1:31235';
      const urlObj = new URL(req.url, `http://${host}`);
      const pathname = urlObj.pathname;

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      if (pathname === '/api/wiki/status') {
        sendJson(200, this.kiwix.statusPayload());
        return;
      }

      if (pathname === '/api/wiki/config' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', async () => {
          try {
            const data = JSON.parse(body || '{}');

            if (
              data.enabled !== undefined &&
              data.clear === undefined &&
              data.zimPath === undefined &&
              data.port === undefined
            ) {
              sendJson(200, this.kiwix.statusPayload());
              return;
            }

            if (data.port !== undefined) {
              const portNum = Number(data.port);
              if (!Number.isInteger(portNum) || portNum < 1024 || portNum > 65535) {
                sendJson(400, { error: 'Invalid port (1024-65535)' });
                return;
              }
              this.kiwix.port = portNum;
            }

            if (data.clear === true || (data.zimPath !== undefined && !String(data.zimPath || '').trim())) {
              this.kiwix.currentZimPath = '';
              this.kiwix.resetMetadata();
              saveStoredConfig('', this.kiwix.port);
              await this.kiwix.stopService();
              sendJson(200, this.kiwix.statusPayload());
              return;
            }

            if (data.zimPath === undefined) {
              saveStoredConfig(this.kiwix.currentZimPath, this.kiwix.port);
              const wasRunning = !!(this.kiwix.kiwixProcess || this.kiwix.isOnline);
              if (wasRunning && this.kiwix.findZimFile(this.kiwix.currentZimPath)) {
                await this.kiwix.restartService();
              }
              sendJson(200, this.kiwix.statusPayload({ restarted: wasRunning }));
              return;
            }

            const expandedNewPath = expandTilde(String(data.zimPath || '').trim());
            if (!isValidZimFile(expandedNewPath)) {
              sendJson(200, {
                success: false,
                error: 'FILE_NOT_FOUND',
                message: '请选择有效的 .zim 文件',
                connected: this.kiwix.isOnline,
                status: this.kiwix.deriveStatus(),
                zimPath: this.kiwix.currentZimPath || null,
              });
              return;
            }

            this.kiwix.currentZimPath = expandedNewPath;
            this.kiwix.resetMetadata();
            saveStoredConfig(expandedNewPath, this.kiwix.port);

            if (data.saveOnly) {
              sendJson(200, this.kiwix.statusPayload({ savedOnly: true }));
              return;
            }

            const wasRunning = !!(this.kiwix.kiwixProcess || this.kiwix.isOnline);
            await this.kiwix.restartService();
            sendJson(200, this.kiwix.statusPayload({ restarted: wasRunning }));
          } catch (e) {
            sendJson(500, { error: e.message });
          }
        });
        return;
      }

      if (pathname === '/api/wiki/search') {
        const q = urlObj.searchParams.get('q') || '';
        const results = await this.search(q);
        sendJson(200, { query: q, results });
        return;
      }

      if (pathname === '/api/wiki/summary') {
        const title = urlObj.searchParams.get('title') || '';
        const query = urlObj.searchParams.get('query') || '';
        const data = await this.getSummary(title, query);
        sendJson(200, data);
        return;
      }

      if (pathname === '/api/wiki/article') {
        const title = urlObj.searchParams.get('title') || '';
        const data = await this.getFullArticleText(title);
        sendJson(200, data);
        return;
      }

      if (pathname === '/api/wiki/rag-context' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', async () => {
          const ac = new AbortController();
          res.on('close', () => {
            if (!res.writableEnded) ac.abort();
          });
          try {
            const data = JSON.parse(body || '{}');
            const result = await this.getRagContext(
              data.query || '',
              ac.signal,
              data.chatModel || null,
              {
                historyMessages: Array.isArray(data.historyMessages) ? data.historyMessages : [],
                sessionId: data.sessionId || null,
              }
            );
            if (res.writableEnded || res.destroyed) return;
            sendJson(200, result);
          } catch (e) {
            if (e?.name === 'AbortError' || res.writableEnded || res.destroyed) return;
            console.error('[WikiService] rag-context error:', e);
            sendJson(500, {
              needsWiki: false,
              citations: [],
              promptContext: '',
              error: e.message,
            });
          }
        });
        return;
      }

      if (pathname === '/api/wiki/rag-stage') {
        const sid = urlObj.searchParams.get('sessionId');
        const entry = (sid && ragStageBySession.get(sid)) || lastRagStage;
        const active = entry.stage !== 'idle';
        sendJson(200, { found: active, ...entry });
        return;
      }

      sendJson(404, { error: 'Unknown wiki endpoint' });
    } catch (err) {
      console.error('[WikiService] handleApi error:', err);
      sendJson(500, { error: err.message });
    }
  }
}

export {
  DEFAULT_KIWIX_PORT,
  toSimplifiedChinese,
  getAllVariants,
  getQueryVariants,
  isChineseLang,
  normalizeTextForLang,
  normalizeZimLanguage,
  parseWikipediaDOM,
  assembleArticleContext,
  callMainModel,
  planQuery,
  planQueryWithMainModel,
  routeArticleSectionsWithSLM,
  buildCompactHistory,
  isNonArticleTitle,
  relevanceScore,
  detectDisambiguation,
  extractSenses,
};

export const wikiService = new WikiService();
