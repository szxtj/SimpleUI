import { AppSettings, ServerHealthInfo, WikiStatusInfo, AsrServiceConfig, AsrServiceStatus, SubtitleServiceStatus, SubtitleDownloadState, TtsServiceStatus, TtsServiceConfig, TtsDownloadState, OcrServiceStatus, OcrDownloadState, OcrConfig, OcrRecognizeResult, TranslateServiceStatus, TranslateServiceConfigPatch } from '../types/chat';
import { setWikiTarget } from '../utils/wikiFrame';

async function fetchJson<T>(
  url: string,
  fallback: T,
  label: string,
  init?: RequestInit
): Promise<T> {
  try {
    const res = await fetch(url, { cache: 'no-store', ...init });
    if (res.ok) return (await res.json()) as T;
  } catch (e) {
    console.error(`${label} failed:`, e);
  }
  return fallback;
}

function postJson<T>(
  url: string,
  fallback: T,
  label: string,
  body?: unknown,
  allowErrorJson = false
): Promise<T> {
  const init: RequestInit = { method: 'POST' };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  if (!allowErrorJson) return fetchJson<T>(url, fallback, label, init);
  return (async () => {
    try {
      const res = await fetch(url, { cache: 'no-store', ...init });
      return (await res.json()) as T;
    } catch (e) {
      console.error(`${label} failed:`, e);
      return typeof fallback === 'function' ? (fallback as (err: unknown) => T)(e) : fallback;
    }
  })();
}

export class TurboFieldfareAPI {
  public static getBaseUrl(settings: AppSettings): string {
    if (settings.apiProvider === 'deepseek') {
      const url = settings.deepseekBaseUrl?.trim();
      if (url && url.startsWith('http')) {
        return url.replace(/\/+$/, '');
      }
      return 'https://api.deepseek.com';
    }
    if (settings.apiBaseUrl?.trim() && settings.apiBaseUrl.startsWith('http')) {
      return settings.apiBaseUrl.trim().replace(/\/+$/, '');
    }
    return ''; // Relative path, hits local node proxy on same origin
  }

  private static getHeaders(settings: AppSettings, extra?: Record<string, string>): Record<string, string> {
    if (settings.apiProvider === 'deepseek') {
      const apiKey = settings.deepseekApiKey?.trim() || '';
      return {
        'Accept': 'application/json',
        ...(apiKey ? { 'Authorization': `Bearer ${apiKey}` } : {}),
        ...(extra || {}),
      };
    }
    const port = settings.apiPort || 1235;
    return {
      'Accept': 'application/json',
      'x-target-port': String(port),
      ...(extra || {}),
    };
  }

  static async checkHealth(settings: AppSettings): Promise<ServerHealthInfo> {
    if (settings.apiProvider === 'deepseek') {
      const apiKey = settings.deepseekApiKey?.trim();
      if (!apiKey) {
        return {
          status: 'missing_key',
          vision: 'unsupported',
          online: false,
        };
      }
      const baseUrl = this.getBaseUrl(settings);
      try {
        const res = await fetch(`${baseUrl}/models`, {
          method: 'GET',
          headers: this.getHeaders(settings),
        }).catch(() => null);

        if (res && res.ok) {
          return {
            status: 'ok',
            vision: 'ready', // DeepSeek-Flash natively supports multimodal image understanding
            modelId: settings.deepseekModelId || 'deepseek-flash',
            online: true,
          };
        }
        if (res && res.status === 401) {
          return { status: 'auth_error', vision: 'unsupported', online: false };
        }
        return { status: 'offline', vision: 'unsupported', online: false };
      } catch {
        return { status: 'offline', vision: 'unsupported', online: false };
      }
    }

    const baseUrl = this.getBaseUrl(settings);
    try {
      // 1. Try /health (TurboFieldfare or compatible health check)
      const res = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        headers: this.getHeaders(settings),
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        return {
          status: data.status || 'ok',
          vision: data.vision || 'missing',
          modelId: data.model || undefined,
          online: true,
        };
      }

      // 2. Standard OpenAI health check: /v1/models (compatible with Ollama, vLLM, llama.cpp, LM Studio, etc.)
      const modelsRes = await fetch(`${baseUrl}/v1/models`, {
        method: 'GET',
        headers: this.getHeaders(settings),
      }).catch(() => null);

      if (modelsRes && modelsRes.ok) {
        const data = await modelsRes.json().catch(() => ({}));
        const modelId = Array.isArray(data.data) && data.data[0]?.id ? data.data[0].id : undefined;
        return {
          status: 'ok',
          vision: 'missing',
          modelId,
          online: true,
        };
      }

      return { status: 'offline', vision: 'missing', online: false };
    } catch {
      return { status: 'offline', vision: 'missing', online: false };
    }
  }

  static async fetchModels(settings: AppSettings): Promise<string[]> {
    if (settings.apiProvider === 'deepseek') {
      const defaultModels = ['deepseek-flash', 'deepseek-v4-pro'];
      const apiKey = settings.deepseekApiKey?.trim();
      if (!apiKey) return defaultModels;
      const baseUrl = this.getBaseUrl(settings);
      try {
        const res = await fetch(`${baseUrl}/models`, {
          method: 'GET',
          headers: this.getHeaders(settings),
        });
        if (!res.ok) return defaultModels;
        const data = await res.json();
        if (Array.isArray(data.data) && data.data.length > 0) {
          const ids: string[] = data.data.map((m: { id: string }) => m.id);
          // Prioritize deepseek-flash and deepseek-v4-pro
          ids.sort((a, b) => {
            if (a === 'deepseek-flash') return -1;
            if (b === 'deepseek-flash') return 1;
            if (a === 'deepseek-v4-pro') return -1;
            if (b === 'deepseek-v4-pro') return 1;
            return a.localeCompare(b);
          });
          return ids;
        }
        return defaultModels;
      } catch {
        return defaultModels;
      }
    }

    const baseUrl = this.getBaseUrl(settings);
    try {
      const res = await fetch(`${baseUrl}/v1/models`, {
        method: 'GET',
        headers: this.getHeaders(settings),
      });
      const fallbackDefault = settings.apiPort === 1241 ? 'qwen3.6-35b-a3b' : 'gemma-4-26b-a4b-it';
      if (!res.ok) return [settings.modelId || fallbackDefault];
      const data = await res.json();
      if (Array.isArray(data.data) && data.data.length > 0) {
        return data.data.map((m: { id: string }) => m.id);
      }
      return [settings.modelId || fallbackDefault];
    } catch {
      const fallbackDefault = settings.apiPort === 1241 ? 'qwen3.6-35b-a3b' : 'gemma-4-26b-a4b-it';
      return [settings.modelId || fallbackDefault];
    }
  }
}

export class WikiAPI {
  static async getStatus(): Promise<WikiStatusInfo> {
    try {
      const res = await fetch('/api/wiki/status');
      if (res.ok) {
        const data: WikiStatusInfo = await res.json();
        setWikiTarget({ contentId: data.contentId, port: data.port });
        return data;
      }
    } catch (e) {
      // ignore
    }
    return {
      enabled: true,
      connected: false,
      status: 'stopped',
      port: 31236,
      zimPath: null,
      contentId: null,
      bookTitle: 'Knowledge Base',
      articleCount: 0,
      mediaCount: 0,
    };
  }

  // 切换知识库服务总开关（后端为唯一事实来源，并负责拉起/杀掉 kiwix 进程）
  static async setEnabled(enabled: boolean): Promise<WikiStatusInfo> {
    try {
      const res = await fetch('/api/wiki/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          enabled: data.enabled !== false,
          connected: !!data.connected,
          status: data.status ?? (data.connected ? 'running' : 'stopped'),
          port: 31236,
          zimPath: data.zimPath ?? null,
          contentId: data.contentId ?? null,
          bookTitle: data.bookTitle || 'Knowledge Base',
          articleCount: data.articleCount ?? 0,
          mediaCount: data.mediaCount ?? 0,
        };
      }
    } catch (e) {
      console.error('Wiki setEnabled failed:', e);
    }
    return await this.getStatus();
  }

  static async search(query: string): Promise<Array<{ title: string; path: string; url: string; exact?: boolean }>> {
    try {
      const res = await fetch(`/api/wiki/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        return data.results || [];
      }
    } catch (e) {
      console.error('Wiki search failed:', e);
    }
    return [];
  }

  /** 完整条目文本（Infobox + 完整引言 + 全部小节，供面板原生渲染） */
  static async getFullArticle(
    title: string
  ): Promise<{ title: string; url: string; context: string } | null> {
    return fetchJson(`/api/wiki/article?title=${encodeURIComponent(title)}`, null, 'Wiki getFullArticle');
  }

  static async getSummary(
    title: string,
    userQuery?: string
  ): Promise<{ title: string; url: string; context: string } | null> {
    const url =
      `/api/wiki/summary?title=${encodeURIComponent(title)}` +
      (userQuery ? `&query=${encodeURIComponent(userQuery)}` : '');
    return fetchJson(url, null, 'Wiki getSummary');
  }

  static async updateConfig(zimPath: string): Promise<WikiStatusInfo> {
    const data = await postJson<WikiStatusInfo | null>(
      '/api/wiki/config',
      null,
      'Wiki updateConfig',
      { zimPath }
    );
    return data ?? (await this.getStatus());
  }

  /**
   * 知识库配置保存（仅 .zim 文件选择 / 清除 / 端口）：
   *  - clear: true          → 清除已选文件并回到 standby
   *  - zimPath (non-empty)  → 校验并立即拉起/重启 kiwix-serve
   *  - port                 → 修改监听端口，运行中自动热重启
   */
  static async saveConfig(
    partial: { zimPath?: string; port?: number; clear?: boolean },
    opts: { saveOnly?: boolean; restartIfRunning?: boolean } = {}
  ): Promise<WikiStatusInfo & { success?: boolean; savedOnly?: boolean; restarted?: boolean; error?: string }> {
    const data = await postJson<
      (WikiStatusInfo & { success?: boolean; savedOnly?: boolean; restarted?: boolean; error?: string }) | null
    >('/api/wiki/config', null, 'Wiki saveConfig', {
      ...partial,
      saveOnly: opts.saveOnly,
      restartIfRunning: opts.restartIfRunning,
    });
    return data ?? (await this.getStatus());
  }
}

export type ModelEngine = 'turbo-fieldfare' | 'mference' | 'maple-mlx' | 'qwen-qa';

/** 下载/安装任务状态（与 asr/tts 下载器同名字段，便于复用同一套进度条 UI） */
export interface AssetTaskState {
  active: boolean;
  phase: string;
  step?: string;
  stepLabel?: string;
  progressPercent: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  etaSeconds: number | null;
  error: string | null;
  errorCode: string | null;
  updatedAt: number;
}

/** Maple MLX 托管资源状态（运行时 venv / 权重） */
export interface MapleAssets {
  runtime: {
    ready: boolean;
    dir: string;
    deletable?: boolean;
    presentBytes: number;
    totalBytes: number;
    installState: AssetTaskState;
  };
  model: {
    ready: boolean;
    dir: string;
    presentBytes: number;
    totalBytes: number;
    downloadState: AssetTaskState;
  };
}

/** Qwen 3.5 9B 托管资源状态（运行时复用 Maple，只有权重） */
export interface QwenQaAssets {
  runtime: {
    ready: boolean;
    dir: string;
    /** 与 Maple 共用同一份 Python 运行时 */
    shared: boolean;
  };
  model: {
    ready: boolean;
    dir: string;
    presentBytes: number;
    totalBytes: number;
    downloadState: AssetTaskState;
  };
}

export interface SingleEngineStatus {
  engine: ModelEngine;
  status: 'running' | 'loading' | 'stopped' | 'starting' | 'stopping' | 'restart';
  port: number;
  pid: number | null;
  enabled: boolean;
  checks: { repo: boolean; binary: boolean; model: boolean; vision?: boolean };
  projectDir: string;
  modelPath: string;
  projectUrl: string;
  /** Maple MLX / Qwen 3.5 9B：托管资源的下载进度（两者结构略有差异） */
  assets?: MapleAssets | QwenQaAssets;
}

export type ActiveChatProvider = 'ttf' | 'mference' | 'maple' | 'qwen-qa' | 'deepseek';

export interface DeepSeekServiceStatus {
  status: 'running' | 'stopped';
  detail: 'ok' | 'missing_key' | 'auth_error' | 'offline';
  configured: boolean;
  checkedAt: number | null;
}

/** 模型服务聚合状态：与后端 ttf_service.js getStatus 对应 */
export interface ModelServiceStatus {
  activeProvider?: ActiveChatProvider;
  activeEngine?: ModelEngine;
  enabled: boolean;
  engine: ModelEngine;
  status: 'running' | 'loading' | 'stopped' | 'starting' | 'stopping' | 'restart';
  pid: number | null;
  port: number | null;
  projectDir: string;
  modelPath: string;
  /** 本体项目主页：安装交给用户按项目文档完成 */
  projectUrl: string;
  checks: { repo: boolean; binary: boolean; model: boolean; vision: boolean };
  lastActionAt?: number;
  lastActionLog?: string;
  config?: ModelServiceConfig;
  /** 独立五模型源状态（本地四引擎 + 云端 DeepSeek 同级） */
  ttf: SingleEngineStatus;
  mference: SingleEngineStatus;
  /** Maple MLX（运行时 + 权重按需下载） */
  maple?: SingleEngineStatus;
  /** Qwen 3.5 9B 问答引擎（运行时复用 Maple，只有权重按需下载） */
  qwenQa?: SingleEngineStatus;
  /** 云端 DeepSeek API 连通状态 */
  deepseek?: DeepSeekServiceStatus;
}

/** 模型服务运行配置：与后端 model_config.json 对应 */
export interface ModelServiceConfig {
  enabled: boolean;
  engine?: ModelEngine;
  ttfEnabled?: boolean;
  mferenceEnabled?: boolean;

  // TurboFieldfare 运行参数
  projectDir: string;
  port: number;
  maxContext: number;
  expertCacheSlots: number;
  expertCachePolicy: 'lfu' | 'lru';
  prefill: 'on' | 'off';
  prefillChunkTokens: 'auto' | '32' | '64' | '128' | '256';
  visionResidency: 'on-demand' | 'keep-ready';
  promptCacheMode: 'single-prefix' | 'off';
  thinking: 'default' | 'on' | 'off';
  rdadvise: 'adaptive' | 'bounded' | 'default' | 'off';
  allowUnbackedContext: boolean;

  // Mference 运行参数
  mferenceProjectDir?: string;
  mferencePort?: number;
  mferenceMaxContext?: number;
  mferencePromptCacheMode?: 'multi-prefix' | 'single-prefix' | 'off';
  mferenceShadowBudget?: number;
  mferenceVerify?: 'auto' | 'full-sha256' | 'trusted-receipt';
  mferenceQueueLimit?: number;
  mferencePrefillChunk?: string;

  // Maple MLX 运行参数（运行时与权重由 SimpleUI 托管）
  mapleEnabled?: boolean;
  maplePort?: number;
  maplePromptCacheSize?: number;
  maplePrefillStepSize?: number;
  mapleFlashHead?: boolean;

  // Qwen 3.5 9B（问答引擎：默认不推理，运行时复用 Maple 的 Python）
  qwenQaEnabled?: boolean;
  qwenQaPort?: number;
  qwenQaMaxTokens?: number;
  qwenQaPromptCacheSize?: number;
  qwenQaThinking?: boolean;

  // 闲置自动卸载时长（分钟，仅对 maple-mlx / qwen-qa 托管按需引擎生效，0 = 不自动释放）
  idleUnloadMin?: number;

  // 兼容历史字段（旧「自动重启」逻辑已移除）
  idleAutoResetMinutes: number;
}

export class ModelServiceAPI {
  static getStatus(): Promise<ModelServiceStatus | null> {
    return fetchJson('/api/model/status', null, 'ModelService getStatus');
  }

  static getConfig(): Promise<ModelServiceConfig | null> {
    return fetchJson('/api/model/config', null, 'ModelService getConfig');
  }

  /** 应用部分配置；restartIfRunning=true 时若服务在运行则自动热重启 */
  static updateConfig(
    partial: Partial<ModelServiceConfig>,
    restartIfRunning = false
  ): Promise<{ success: boolean; restarted?: boolean; error?: string; config?: ModelServiceConfig }> {
    return postJson(
      '/api/model/config',
      { success: false, error: 'request_failed' },
      'ModelService updateConfig',
      { ...partial, restartIfRunning }
    );
  }

  static control(
    action: 'start' | 'stop' | 'restart',
    engine?: ModelEngine | 'all'
  ): Promise<{ accepted: boolean; status?: string; reason?: string }> {
    return postJson(`/api/model/${action}`, { accepted: false }, `ModelService ${action}`, { engine });
  }

  static getLogs(
    lines = 200,
    engine?: ModelEngine
  ): Promise<{ found: boolean; lines: string[] } | null> {
    const qs = new URLSearchParams({ lines: String(lines) });
    if (engine) qs.set('engine', engine);
    return fetchJson(`/api/model/logs?${qs.toString()}`, null, 'ModelService getLogs');
  }

  // ------------------------- Maple MLX 托管资源 -------------------------

  static getMapleState(): Promise<MapleAssets | null> {
    return fetchJson('/api/model/maple/state', null, 'ModelService getMapleState');
  }

  static installMapleRuntime(): Promise<MapleAssets | null> {
    return postJson('/api/model/maple/runtime/install', null, 'ModelService maple action');
  }

  static cancelMapleRuntime(): Promise<MapleAssets | null> {
    return postJson('/api/model/maple/runtime/cancel', null, 'ModelService maple action');
  }

  static deleteMapleRuntime(): Promise<(MapleAssets & { ok?: boolean; error?: string }) | null> {
    return postJson('/api/model/maple/runtime/delete', null, 'ModelService deleteMapleRuntime', undefined, true);
  }

  static downloadMapleModel(): Promise<MapleAssets | null> {
    return postJson('/api/model/maple/download/start', null, 'ModelService maple action');
  }

  static cancelMapleModel(): Promise<MapleAssets | null> {
    return postJson('/api/model/maple/download/cancel', null, 'ModelService maple action');
  }

  static deleteMapleModel(): Promise<(MapleAssets & { ok?: boolean; error?: string }) | null> {
    return postJson('/api/model/maple/download/delete', null, 'ModelService deleteMapleModel', undefined, true);
  }

  // ------------------- Qwen 3.5 9B（问答引擎）托管资源 -------------------

  static getQwenQaState(): Promise<QwenQaAssets | null> {
    return fetchJson('/api/model/qwen-qa/state', null, 'ModelService getQwenQaState');
  }

  static downloadQwenQaModel(): Promise<QwenQaAssets | null> {
    return postJson('/api/model/qwen-qa/download/start', null, 'ModelService qwen-qa action');
  }

  static cancelQwenQaModel(): Promise<QwenQaAssets | null> {
    return postJson('/api/model/qwen-qa/download/cancel', null, 'ModelService qwen-qa action');
  }

  static deleteQwenQaModel(): Promise<(QwenQaAssets & { ok?: boolean; error?: string }) | null> {
    return postJson('/api/model/qwen-qa/download/delete', null, 'ModelService deleteQwenQaModel', undefined, true);
  }

  /** 主动探测云端 DeepSeek API 连通性（并刷新服务端缓存） */
  static checkDeepSeek(override?: {
    apiKey?: string;
    baseUrl?: string;
  }): Promise<{
    ok: boolean;
    status: 'ok' | 'missing_key' | 'auth_error' | 'offline';
    checkedAt?: number;
    statusObj?: ModelServiceStatus;
  }> {
    return postJson(
      '/api/model/deepseek/check',
      { ok: false, status: 'offline' },
      'ModelService checkDeepSeek',
      override || {}
    );
  }
}

/**
 * 语音识别服务（Confucius4-R2T2 / audio.cpp）。
 *
 * 与基础模型服务同构：SimpleUI 是 audiocpp_server 的唯一管理方，
 * 随 App 自动拉起、退出一并终止；配置持久化于 asr_config.json。
 */
export class ASRServiceAPI {
  static getStatus(): Promise<AsrServiceStatus | null> {
    return fetchJson('/api/asr/status', null, 'ASRService getStatus');
  }

  static getConfig(): Promise<AsrServiceConfig | null> {
    return fetchJson('/api/asr/config', null, 'ASRService getConfig');
  }

  static saveConfig(
    partial: Partial<AsrServiceConfig>
  ): Promise<{ success: boolean; restarted?: boolean; error?: string; config?: AsrServiceConfig }> {
    return this.updateConfig(partial, false);
  }

  /** 应用部分配置；restartIfRunning=true 时若服务在运行则自动热重启 */
  static updateConfig(
    partial: Partial<AsrServiceConfig>,
    restartIfRunning = false
  ): Promise<{ success: boolean; restarted?: boolean; error?: string; config?: AsrServiceConfig }> {
    return postJson(
      '/api/asr/config',
      { success: false, error: 'request_failed' },
      'ASRService updateConfig',
      { ...partial, restartIfRunning }
    );
  }

  static control(
    action: 'start' | 'stop' | 'restart'
  ): Promise<{ accepted: boolean; status?: string; reason?: string }> {
    return postJson(`/api/asr/${action}`, { accepted: false }, `ASRService ${action}`);
  }

  static getLogs(lines = 200): Promise<{ found: boolean; lines: string[] } | null> {
    return fetchJson(`/api/asr/logs?lines=${lines}`, null, 'ASRService getLogs');
  }

  /** 下载当前引擎的模型；显式传 engine 时下载指定引擎的 */
  static startDownload(
    engine?: 'qwen3' | 'r2t2'
  ): Promise<{ ok: boolean; downloadState?: SubtitleDownloadState }> {
    const qs = engine ? `?engine=${engine}` : '';
    return postJson(`/api/asr/models/download${qs}`, { ok: false }, 'ASRService startDownload');
  }

  static cancelDownload(
    engine?: 'qwen3' | 'r2t2'
  ): Promise<{ ok: boolean; downloadState?: SubtitleDownloadState }> {
    const qs = engine ? `?engine=${engine}` : '';
    return postJson(`/api/asr/models/cancel-download${qs}`, { ok: false }, 'ASRService cancelDownload');
  }

  static deleteModel(
    engine?: 'qwen3' | 'r2t2'
  ): Promise<{ ok: boolean; error?: string }> {
    return postJson('/api/asr/models/delete', { ok: false }, 'ASRService deleteModel', { engine }, true);
  }

  static openModelsDir(): Promise<{ ok: boolean; path?: string }> {
    return postJson('/api/asr/open-dir', { ok: false }, 'ASRService openModelsDir');
  }
}

/**
 * 快速翻译服务（快速模式复用字幕翻译小模型 · 详解模式走 DeepSeek / 基础模型服务）。
 */
export class TranslateServiceAPI {
  static getStatus(): Promise<TranslateServiceStatus | null> {
    return fetchJson('/api/translate/status', null, 'TranslateService getStatus');
  }

  static updateConfig(
    patch: TranslateServiceConfigPatch
  ): Promise<{ ok: boolean; config?: TranslateServiceStatus }> {
    return postJson('/api/translate/config', { ok: false }, 'TranslateService updateConfig', patch);
  }

  static startDownload(): Promise<{ ok: boolean; downloadState?: SubtitleDownloadState }> {
    return postJson('/api/translate/download', { ok: false }, 'TranslateService startDownload');
  }

  static cancelDownload(): Promise<{ ok: boolean; downloadState?: SubtitleDownloadState }> {
    return postJson('/api/translate/download/cancel', { ok: false }, 'TranslateService cancelDownload');
  }

  static deleteModel(): Promise<{ ok: boolean; error?: string }> {
    return postJson('/api/translate/delete', { ok: false }, 'TranslateService deleteModel', undefined, true);
  }

  static openModelsDir(): Promise<{ ok: boolean; path?: string }> {
    return postJson('/api/translate/open-dir', { ok: false }, 'TranslateService openModelsDir');
  }

  static warmup(): Promise<{ ok: boolean; error?: string }> {
    return postJson('/api/translate/warmup', { ok: false }, 'TranslateService warmup', undefined, true);
  }

  static unload(): Promise<{ ok: boolean; reason?: string }> {
    return postJson('/api/translate/unload', { ok: false }, 'TranslateService unload', undefined, true);
  }
}

/**
 * 实时双语字幕服务（Confucius4-R2T2 Metal + Index-Translate-2B）。
 */
export class SubtitleServiceAPI {
  static getStatus(): Promise<SubtitleServiceStatus | null> {
    return fetchJson('/api/subtitles/status', null, 'SubtitleService getStatus');
  }

  static startDownload(
    model: 'all' | 'asr' | 'translate' | 'segment' = 'all'
  ): Promise<{ ok: boolean; downloadState?: SubtitleDownloadState }> {
    return postJson('/api/subtitles/download', { ok: false }, 'SubtitleService startDownload', { model });
  }

  static cancelDownload(): Promise<{ ok: boolean; downloadState?: SubtitleDownloadState }> {
    return postJson('/api/subtitles/download/cancel', { ok: false }, 'SubtitleService cancelDownload');
  }

  static deleteModel(
    model: 'all' | 'asr' | 'translate' | 'segment'
  ): Promise<{ ok: boolean; error?: string }> {
    return postJson('/api/subtitles/models/delete', { ok: false }, 'SubtitleService deleteModel', { model }, true);
  }

  static openModelsDir(): Promise<{ ok: boolean; path?: string }> {
    return postJson('/api/subtitles/open-dir', { ok: false }, 'SubtitleService openModelsDir');
  }
}

/**
 * 文字转语音服务（Qwen3-TTS 1.7B CustomVoice · MLX 6bit）。
 */
export class TtsServiceAPI {
  static getStatus(): Promise<TtsServiceStatus | null> {
    return fetchJson('/api/tts/status', null, 'TtsService getStatus');
  }

  static startDownload(): Promise<{ ok: boolean; downloadState?: TtsDownloadState }> {
    return postJson('/api/tts/download', { ok: false }, 'TtsService startDownload');
  }

  static cancelDownload(): Promise<{ ok: boolean; downloadState?: TtsDownloadState }> {
    return postJson('/api/tts/download/cancel', { ok: false }, 'TtsService cancelDownload');
  }

  static deleteModel(): Promise<{ ok: boolean; error?: string }> {
    return postJson('/api/tts/delete', { ok: false }, 'TtsService deleteModel', undefined, true);
  }

  static openModelsDir(): Promise<{ ok: boolean; path?: string }> {
    return postJson('/api/tts/open-dir', { ok: false }, 'TtsService openModelsDir');
  }

  static updateConfig(partial: Partial<TtsServiceConfig>): Promise<{ ok: boolean }> {
    return postJson('/api/tts/config', { ok: false }, 'TtsService updateConfig', partial);
  }
}

/**
 * 视觉文档识别服务 API（PaddleOCR-VL 1.6 MLX 8bit · 按需生命周期）
 */
export class OcrServiceAPI {
  static getStatus(): Promise<OcrServiceStatus | null> {
    return fetchJson('/api/ocr/status', null, 'OcrService getStatus');
  }

  static startDownload(): Promise<{ ok: boolean; downloadState?: OcrDownloadState }> {
    return postJson('/api/ocr/download', { ok: false }, 'OcrService startDownload');
  }

  static cancelDownload(): Promise<{ ok: boolean; downloadState?: OcrDownloadState }> {
    return postJson('/api/ocr/download/cancel', { ok: false }, 'OcrService cancelDownload');
  }

  static deleteModel(): Promise<{ ok: boolean; error?: string }> {
    return postJson('/api/ocr/delete', { ok: false }, 'OcrService deleteModel', undefined, true);
  }

  static openModelsDir(): Promise<{ ok: boolean; path?: string }> {
    return postJson('/api/ocr/open-dir', { ok: false }, 'OcrService openModelsDir');
  }

  static updateConfig(
    partial: Partial<OcrConfig>
  ): Promise<{ ok: boolean; config?: OcrConfig }> {
    return postJson('/api/ocr/config', { ok: false }, 'OcrService updateConfig', partial);
  }

  static async recognize(
    imagePath: string,
    options?: { task?: string; resolution?: string }
  ): Promise<OcrRecognizeResult> {
    try {
      const res = await fetch('/api/ocr/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagePath, ...options }),
      });
      return await res.json();
    } catch (e: unknown) {
      console.error('OcrService recognize failed:', e);
      return { ok: false, error: (e as Error)?.message || 'REQUEST_FAILED' };
    }
  }
}

/**
 * 文件夹快速检索服务 API（EmbeddingGemma-2 int8 · ONNX Runtime 随包内置）。
 */
export interface FolderSearchServiceStatus {
  dir: string;
  installed: 'none' | 'text' | 'full';
  installedBytes: number;
  loaded: boolean;
  downloading: boolean;
  progress: { file: string; received: number; total: number; index: number; count: number } | null;
  status: string;
  running: boolean;
  runtimeReady: boolean;
  model: { ready: boolean; partial: boolean; name: string; sizeDesc: string };
  download: {
    active: boolean;
    progressPercent: number;
    currentFile: string;
    downloadedBytes: number;
    totalBytes: number;
  };
}

export class FolderSearchServiceAPI {
  static getStatus(): Promise<FolderSearchServiceStatus | null> {
    return fetchJson('/api/folder_index/model', null, 'FolderSearchService getStatus');
  }

  /** 手动下载模型（文本 + 视觉两段权重），后台跑，前端轮询 getStatus 看进度 */
  static prepare(): Promise<FolderSearchServiceStatus | null> {
    return postJson(
      '/api/folder_index/model/prepare',
      null,
      'FolderSearchService prepare',
      { needVision: true }
    );
  }

  /** 预加载模型（开窗时调用；失败不抛，窗口自己会提示） */
  static async load(): Promise<boolean> {
    try {
      const res = await fetch('/api/folder_index/model/load', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ needVision: true }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
  static async deleteModel(): Promise<{ ok: boolean; error?: string }> {
    return postJson('/api/folder_index/model/delete', { ok: false }, 'FolderSearchService deleteModel', undefined, true);
  }

  static openModelsDir(): Promise<{ ok: boolean; path?: string }> {
    return postJson('/api/folder_index/open-dir', { ok: false }, 'FolderSearchService openModelsDir');
  }
}

export interface AggregatedServiceEntry {
  state: 'online' | 'offline' | 'starting' | 'standby';
  port: string | null;
}

export interface AggregatedServicesStatus {
  wiki: AggregatedServiceEntry & { enabled: boolean };
  model: AggregatedServiceEntry & { activeEngine: string; activeProvider: string };
  asr: AggregatedServiceEntry;
  tts: AggregatedServiceEntry;
  subtitles: AggregatedServiceEntry;
  translate: AggregatedServiceEntry;
  ocr: AggregatedServiceEntry;
  folderSearch: AggregatedServiceEntry;
}

/** 聚合服务状态（与 macOS 状态栏菜单及设置侧栏 100% 同源） */
export class ServicesAPI {
  static getAggregatedStatus(): Promise<AggregatedServicesStatus | null> {
    return fetchJson('/api/services/status', null, 'ServicesAPI getAggregatedStatus');
  }
}
