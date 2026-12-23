import React, { useState, useEffect, useRef } from 'react';
import {
  Server,
  Check,
  X,
  Circle,
  FolderOpen,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
} from 'lucide-react';
import {
  ModelServiceAPI,
  ModelServiceStatus,
  ModelServiceConfig,
  ModelEngine,
  MapleAssets,
  QwenQaAssets,
  ActiveChatProvider,
} from '../../../services/api';
import type {
  AppSettings,
  TtfProviderConfig,
  WatershedProviderConfig,
  MapleProviderConfig,
  QwenQaProviderConfig,
  DeepSeekProviderConfig,
} from '../../../types/chat';
import {
  DEFAULT_TTF_CONFIG,
  DEFAULT_WATERSHED_CONFIG,
  DEFAULT_MAPLE_CONFIG,
  DEFAULT_QWEN_QA_CONFIG,
  DEFAULT_DEEPSEEK_CONFIG,
} from '../../../services/storage';
import type { TranslationKeys } from '../../../i18n';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import {
  SERVICE_ACCENTS,
  SETTINGS_TAB_ACCENTS,
  ServiceCard,
  ServiceCardHeader,
  ServicePrimaryButton,
  ServiceFooterBar,
  SharedAssetRow,
  MapleAssetRow,
  type TranslateFn,
} from './shared';
import { ChatModelAdvancedDrawer } from './ChatModelAdvancedDrawer';

const ACCENT = SETTINGS_TAB_ACCENTS['svc-model'];

const SVC_DEFAULT_PROJECT_DIR = '~/turbo-fieldfare';
const SVC_DEFAULT_WATERSHED_DIR = '~/watershed-next';
const DEFAULT_PORTS: Record<Exclude<ActiveChatProvider, 'deepseek'>, number> = {
  ttf: 1235,
  watershed: 1245,
  maple: 1242,
  'qwen-qa': 1243,
};
const DEFAULT_TEMPS: Record<ActiveChatProvider, number> = {
  ttf: DEFAULT_TTF_CONFIG.temperature,
  watershed: DEFAULT_WATERSHED_CONFIG.temperature,
  maple: DEFAULT_MAPLE_CONFIG.temperature,
  'qwen-qa': DEFAULT_QWEN_QA_CONFIG.temperature,
  deepseek: DEFAULT_DEEPSEEK_CONFIG.temperature,
};
const CONTEXT_OPTIONS: Record<ActiveChatProvider, number[]> = {
  ttf: [8192, 16384, 32768, 65536, 131072, 262144],
  watershed: [8192, 16384, 32768],
  maple: [8192, 16384, 32768, 65536, 128000],
  'qwen-qa': [8192, 16384, 32768, 65536],
  deepseek: [32768, 65536, 131072, 262144, 1000000],
};
const PROVIDER_TO_ENGINE: Record<Exclude<ActiveChatProvider, 'deepseek'>, ModelEngine> = {
  ttf: 'turbo-fieldfare',
  watershed: 'watershed',
  maple: 'maple-mlx',
  'qwen-qa': 'qwen-qa',
};

function normalizeProvider(raw?: string): ActiveChatProvider {
  if (raw === 'ttf' || raw === 'watershed' || raw === 'maple' || raw === 'qwen-qa' || raw === 'deepseek') {
    return raw;
  }
  return 'qwen-qa';
}

function formatContextOption(v: number): string {
  if (v === 128000) return '128K';
  if (v === 1000000) return '1M';
  return `${Math.round(v / 1024)}K`;
}

function openExternalUrl(url?: string | null) {
  if (!url) return;
  const bridge = (
    window as unknown as {
      webkit?: { messageHandlers?: { openExternal?: { postMessage: (m: unknown) => void } } };
    }
  ).webkit?.messageHandlers?.openExternal;
  if (bridge) bridge.postMessage(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

function formatRepoLabel(url?: string | null): string {
  if (!url) return 'GitHub';
  const match = url.match(/github\.com\/([^/]+\/[^/?#]+)/i);
  return match ? match[1] : url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

function formatDownloadMeta(
  state?: {
    active?: boolean;
    phase?: string;
    downloadedBytes?: number;
    totalBytes?: number;
    speedBps?: number;
    etaSeconds?: number | null;
  },
  showCompletedPhase?: string
) {
  const bytesLine =
    state?.active || (showCompletedPhase && state?.phase === showCompletedPhase)
      ? `${((state?.downloadedBytes || 0) / 1048576).toFixed(0)} MB / ${(
          (state?.totalBytes || 0) / 1048576
        ).toFixed(0)} MB`
      : '';
  const speedLine = state?.speedBps
    ? `${(state.speedBps / 1048576).toFixed(2)} MB/s${
        state.etaSeconds
          ? ` · ETA ${Math.floor(state.etaSeconds / 60)}m${String(state.etaSeconds % 60).padStart(2, '0')}s`
          : ''
      }`
    : '';
  return { bytesLine, speedLine };
}

function isEngineReady(provider: Exclude<ActiveChatProvider, 'deepseek'>, status: ModelServiceStatus | null): boolean {
  if (!status) return false;
  if (provider === 'ttf') {
    const c = status.ttf?.checks;
    return Boolean(c?.repo && c?.binary && c?.model);
  }
  if (provider === 'watershed') {
    const c = status.watershed?.checks;
    return Boolean(c?.repo && c?.binary && c?.model);
  }
  if (provider === 'maple') {
    const a = status.maple?.assets as MapleAssets | undefined;
    return Boolean(a?.runtime?.ready && a?.model?.ready);
  }
  const a = status.qwenQa?.assets as QwenQaAssets | undefined;
  return Boolean(a?.runtime?.ready && a?.model?.ready);
}

interface ModelServiceCardProps {
  status: ModelServiceStatus | null;
  isOpen: boolean;
  settings: AppSettings;
  onSave?: (settings: AppSettings) => void;
  pickedDir?: { path: string; key: string; nonce: number } | null;
  onRefresh: () => Promise<ModelServiceStatus | null>;
  t: TranslateFn;
}

export const ModelServiceCard: React.FC<ModelServiceCardProps> = ({
  status: svcStatus,
  isOpen,
  settings,
  onSave,
  pickedDir,
  onRefresh,
  t,
}) => {
  const activeProvider = normalizeProvider(settings.apiProvider);
  const [viewingProvider, setViewingProvider] = useState<ActiveChatProvider>(activeProvider);
  const palette = SERVICE_ACCENTS[ACCENT];

  // 后端进程级字段（仅在高级抽屉与精准 diff 时使用）
  const [svcForm, setSvcForm] = useState<Partial<ModelServiceConfig>>({});
  const [svcProjectDir, setSvcProjectDir] = useState('');
  const [svcWatershedProjectDir, setSvcWatershedProjectDir] = useState('');
  const loadedSvcConfigRef = useRef<Partial<ModelServiceConfig> | null>(null);

  // 5 套独立的对话偏好（UI 只暴露 maxContext / temperature / systemPrompt）
  const [ttfConfig, setTtfConfig] = useState<TtfProviderConfig>(() => ({
    ...DEFAULT_TTF_CONFIG,
    ...(settings.ttfConfig || settings.localConfig || {}),
  }));
  const [watershedConfig, setWatershedConfig] = useState<WatershedProviderConfig>(() => ({
    ...DEFAULT_WATERSHED_CONFIG,
    ...(settings.watershedConfig || {}),
  }));
  const [mapleConfig, setMapleConfig] = useState<MapleProviderConfig>(() => ({
    ...DEFAULT_MAPLE_CONFIG,
    ...(settings.mapleConfig || {}),
  }));
  const [qwenQaConfig, setQwenQaConfig] = useState<QwenQaProviderConfig>(() => ({
    ...DEFAULT_QWEN_QA_CONFIG,
    ...(settings.qwenQaConfig || {}),
  }));
  const [deepseekConfig, setDeepSeekConfig] = useState<DeepSeekProviderConfig>(() => ({
    ...DEFAULT_DEEPSEEK_CONFIG,
    ...(settings.deepseekConfig || {}),
  }));
  const [dsCustomModelId, setDsCustomModelId] = useState(() => {
    const id = settings.deepseekConfig?.modelId || settings.deepseekModelId || 'deepseek-flash';
    return ['deepseek-flash', 'deepseek-v4-pro'].includes(id) ? '' : id;
  });

  // 交互状态
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [assetBusy, setAssetBusy] = useState<string | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [dsChecking, setDsChecking] = useState(false);
  const [dsCheckMsg, setDsCheckMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);
  const [logLines, setLogLines] = useState<string[] | null>(null);

  const msgTimerRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const loadedDsCredsRef = useRef<{ apiKey: string; baseUrl: string }>({
    apiKey: '',
    baseUrl: DEFAULT_DEEPSEEK_CONFIG.baseUrl,
  });
  const viewingEngineRef = useRef<ModelEngine>('qwen-qa');
  if (viewingProvider !== 'deepseek') {
    viewingEngineRef.current = PROVIDER_TO_ENGINE[viewingProvider];
  }

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setMsg(next);
    msgTimerRef.current = window.setTimeout(() => setMsg(null), next.isError ? 5000 : 3500);
  };

  // 打开面板时一次性回填快照，避免轮询/保存覆盖正在编辑的内容
  useEffect(() => {
    if (!isOpen) {
      setAdvancedOpen(false);
      setLogsOpen(false);
      setLogLines(null);
      setMsg(null);
      setDsCheckMsg(null);
      return;
    }
    const cur = settingsRef.current;
    const initProvider = normalizeProvider(cur.apiProvider);
    setViewingProvider(initProvider);
    setTtfConfig({ ...DEFAULT_TTF_CONFIG, ...(cur.ttfConfig || cur.localConfig || {}) });
    setWatershedConfig({ ...DEFAULT_WATERSHED_CONFIG, ...(cur.watershedConfig || {}) });
    setMapleConfig({ ...DEFAULT_MAPLE_CONFIG, ...(cur.mapleConfig || {}) });
    setQwenQaConfig({ ...DEFAULT_QWEN_QA_CONFIG, ...(cur.qwenQaConfig || {}) });
    const nextDsKey = cur.deepseekConfig?.apiKey || cur.deepseekApiKey || '';
    const nextDsUrl = cur.deepseekConfig?.baseUrl || cur.deepseekBaseUrl || DEFAULT_DEEPSEEK_CONFIG.baseUrl;
    const nextDsModel = cur.deepseekConfig?.modelId || cur.deepseekModelId || 'deepseek-flash';
    setDeepSeekConfig({
      ...DEFAULT_DEEPSEEK_CONFIG,
      ...(cur.deepseekConfig || {}),
      apiKey: nextDsKey,
      baseUrl: nextDsUrl,
      modelId: nextDsModel,
    });
    setDsCustomModelId(['deepseek-flash', 'deepseek-v4-pro'].includes(nextDsModel) ? '' : nextDsModel);
    loadedDsCredsRef.current = { apiKey: nextDsKey.trim(), baseUrl: nextDsUrl.trim() };

    ModelServiceAPI.getConfig().then((cfg) => {
      if (cfg) {
        setSvcForm(cfg);
        loadedSvcConfigRef.current = { ...cfg };
        setSvcProjectDir(cfg.projectDir || SVC_DEFAULT_PROJECT_DIR);
        setSvcWatershedProjectDir(cfg.watershedProjectDir || SVC_DEFAULT_WATERSHED_DIR);
      }
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !advancedOpen || !logsOpen || viewingProvider === 'deepseek') return;
    const id = setInterval(() => {
      ModelServiceAPI.getLogs(200, viewingEngineRef.current).then((d) => setLogLines(d?.lines ?? null));
    }, 3000);
    return () => clearInterval(id);
  }, [isOpen, advancedOpen, logsOpen, viewingProvider]);

  useEffect(() => {
    if (!pickedDir?.path) return;
    const target = pickedDir.key || viewingEngineRef.current;
    if (target === 'watershed') setSvcWatershedProjectDir(pickedDir.path);
    else if (target !== 'zim' && target !== 'wiki') setSvcProjectDir(pickedDir.path);
  }, [pickedDir]);

  useEffect(
    () => () => {
      if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    },
    []
  );

  const isDeepSeek = viewingProvider === 'deepseek';
  const isWatershed = viewingProvider === 'watershed';
  const isMaple = viewingProvider === 'maple';
  const isQwenQa = viewingProvider === 'qwen-qa';
  const selectedEngine: ModelEngine = isDeepSeek ? 'qwen-qa' : PROVIDER_TO_ENGINE[viewingProvider];

  const mapleAssets = svcStatus?.maple?.assets as MapleAssets | undefined;
  const qwenQaAssets = svcStatus?.qwenQa?.assets as QwenQaAssets | undefined;
  const qwenQaDownloadState = qwenQaAssets?.model.downloadState;

  const viewingLocalStatus =
    isDeepSeek || !svcStatus
      ? null
      : isWatershed
      ? svcStatus.watershed ?? null
      : isMaple
      ? svcStatus.maple ?? null
      : isQwenQa
      ? svcStatus.qwenQa ?? null
      : svcStatus.ttf;

  // 当前查看模型的 3 个核心对话偏好读写
  const currentChat = isDeepSeek
    ? deepseekConfig
    : isWatershed
    ? watershedConfig
    : isMaple
    ? mapleConfig
    : isQwenQa
    ? qwenQaConfig
    : ttfConfig;

  const updateCurrentChat = (patch: { maxContext?: number; temperature?: number; systemPrompt?: string }) => {
    const withLinkedTokens =
      patch.maxContext !== undefined
        ? { ...patch, maxTokens: Math.floor(patch.maxContext / 2) }
        : patch;
    if (isDeepSeek) setDeepSeekConfig((prev) => ({ ...prev, ...withLinkedTokens }));
    else if (isWatershed) setWatershedConfig((prev) => ({ ...prev, ...withLinkedTokens }));
    else if (isMaple) setMapleConfig((prev) => ({ ...prev, ...withLinkedTokens }));
    else if (isQwenQa) setQwenQaConfig((prev) => ({ ...prev, ...withLinkedTokens }));
    else setTtfConfig((prev) => ({ ...prev, ...withLinkedTokens }));
  };

  const currentPort = isDeepSeek
    ? 0
    : isMaple
    ? svcForm.maplePort ?? mapleConfig.apiPort ?? DEFAULT_PORTS.maple
    : isQwenQa
    ? svcForm.qwenQaPort ?? qwenQaConfig.apiPort ?? DEFAULT_PORTS['qwen-qa']
    : isWatershed
    ? svcForm.watershedPort ?? watershedConfig.apiPort ?? DEFAULT_PORTS.watershed
    : svcForm.port ?? ttfConfig.apiPort ?? DEFAULT_PORTS.ttf;

  const setCurrentPort = (val: number) => {
    if (isMaple) {
      const p = val || DEFAULT_PORTS.maple;
      setSvcForm((prev) => ({ ...prev, maplePort: p }));
      setMapleConfig((prev) => ({ ...prev, apiPort: p }));
    } else if (isQwenQa) {
      const p = val || DEFAULT_PORTS['qwen-qa'];
      setSvcForm((prev) => ({ ...prev, qwenQaPort: p }));
      setQwenQaConfig((prev) => ({ ...prev, apiPort: p }));
    } else if (isWatershed) {
      const p = val || DEFAULT_PORTS.watershed;
      setSvcForm((prev) => ({ ...prev, watershedPort: p }));
      setWatershedConfig((prev) => ({ ...prev, apiPort: p }));
    } else {
      const p = val || DEFAULT_PORTS.ttf;
      setSvcForm((prev) => ({ ...prev, port: p }));
      setTtfConfig((prev) => ({ ...prev, apiPort: p }));
    }
  };

  const handleSelectTab = (provider: ActiveChatProvider) => {
    if (viewingProvider === provider) return;
    setViewingProvider(provider);
    setMsg(null);
    setDsCheckMsg(null);
    if (logsOpen && provider !== 'deepseek') {
      ModelServiceAPI.getLogs(200, PROVIDER_TO_ENGINE[provider]).then((d) => setLogLines(d?.lines ?? null));
    }
  };

  const runAssetAction = async (label: string, fn: () => Promise<unknown>) => {
    setAssetBusy(label);
    try {
      await fn();
      await onRefresh();
    } finally {
      setAssetBusy(null);
    }
  };

  const handleBrowseDirectory = () => {
    const current = isWatershed ? svcWatershedProjectDir : svcProjectDir;
    const bridge = (
      window as unknown as {
        webkit?: { messageHandlers?: { chooseDirectory?: { postMessage: (m: unknown) => void } } };
      }
    ).webkit?.messageHandlers?.chooseDirectory;
    if (bridge) bridge.postMessage({ currentPath: current, callbackKey: selectedEngine });
  };

  const formatDsCheckResult = (status: 'ok' | 'missing_key' | 'auth_error' | 'offline') => {
    if (status === 'ok') return { text: t('deepseekCheckOk'), isError: false };
    if (status === 'missing_key') return { text: t('deepseekCheckMissingKey'), isError: true };
    if (status === 'auth_error') return { text: t('deepseekCheckAuthError'), isError: true };
    return { text: t('deepseekCheckOffline'), isError: true };
  };

  const handleTestDeepSeek = async () => {
    setDsChecking(true);
    setDsCheckMsg(null);
    try {
      const res = await ModelServiceAPI.checkDeepSeek({
        apiKey: deepseekConfig.apiKey.trim(),
        baseUrl: deepseekConfig.baseUrl.trim() || DEFAULT_DEEPSEEK_CONFIG.baseUrl,
      });
      setDsCheckMsg(formatDsCheckResult(res.status));
      await onRefresh();
    } finally {
      setDsChecking(false);
    }
  };

  // 模式一确认操作：切换自动关旧启新；仅保存时按进程级字段精准 Diff 热重启
  const handleConfirm = async () => {
    setBusy('confirm');
    setMsg(null);
    try {
      const ttfPort = Number(svcForm.port ?? ttfConfig.apiPort) || DEFAULT_PORTS.ttf;
      const watershedPort = Number(svcForm.watershedPort ?? watershedConfig.apiPort) || DEFAULT_PORTS.watershed;
      const maplePort = Number(svcForm.maplePort ?? mapleConfig.apiPort) || DEFAULT_PORTS.maple;
      const qwenQaPort = Number(svcForm.qwenQaPort ?? qwenQaConfig.apiPort) || DEFAULT_PORTS['qwen-qa'];

      const finalTtf: TtfProviderConfig = { ...ttfConfig, apiPort: ttfPort, apiBaseUrl: '' };
      const finalWatershed: WatershedProviderConfig = { ...watershedConfig, apiPort: watershedPort, apiBaseUrl: '' };
      const finalMaple: MapleProviderConfig = { ...mapleConfig, apiPort: maplePort, apiBaseUrl: '' };
      const finalQwenQa: QwenQaProviderConfig = { ...qwenQaConfig, apiPort: qwenQaPort, apiBaseUrl: '' };

      const cleanApiKey = deepseekConfig.apiKey.trim();
      const cleanBaseUrl = deepseekConfig.baseUrl.trim() || DEFAULT_DEEPSEEK_CONFIG.baseUrl;
      const effectiveDsModel = dsCustomModelId.trim() || deepseekConfig.modelId || 'deepseek-flash';
      const dsMaxCtx = Number(deepseekConfig.maxContext || 131072);
      const finalDs: DeepSeekProviderConfig = {
        ...deepseekConfig,
        apiKey: cleanApiKey,
        baseUrl: cleanBaseUrl,
        modelId: effectiveDsModel,
        maxContext: dsMaxCtx,
        maxTokens: Math.floor(dsMaxCtx / 2),
      };

      const flatMap: Record<ActiveChatProvider, Partial<AppSettings>> = {
        ttf: {
          apiPort: finalTtf.apiPort,
          apiBaseUrl: '',
          modelId: finalTtf.modelId,
          maxContext: finalTtf.maxContext,
          maxTokens: finalTtf.maxTokens,
          temperature: finalTtf.temperature,
          topP: finalTtf.topP,
          topK: finalTtf.topK,
          minP: undefined,
          presencePenalty: undefined,
          repetitionPenalty: finalTtf.repetitionPenalty,
          reasoningEffort: finalTtf.reasoningEffort || 'default',
          seed: finalTtf.seed,
          stopStrings: finalTtf.stopStrings,
          systemPrompt: finalTtf.systemPrompt,
        },
        watershed: {
          apiPort: finalWatershed.apiPort,
          apiBaseUrl: '',
          modelId: finalWatershed.modelId,
          maxContext: finalWatershed.maxContext,
          maxTokens: finalWatershed.maxTokens,
          temperature: finalWatershed.temperature,
          topP: finalWatershed.topP,
          topK: finalWatershed.topK,
          minP: finalWatershed.minP,
          presencePenalty: finalWatershed.presencePenalty,
          repetitionPenalty: finalWatershed.repetitionPenalty,
          reasoningEffort: finalWatershed.reasoningEffort || 'low',
          seed: finalWatershed.seed,
          stopStrings: finalWatershed.stopStrings || [],
          systemPrompt: finalWatershed.systemPrompt,
        },
        maple: {
          apiPort: finalMaple.apiPort,
          apiBaseUrl: '',
          modelId: finalMaple.modelId,
          maxContext: finalMaple.maxContext,
          maxTokens: finalMaple.maxTokens,
          temperature: finalMaple.temperature,
          topP: finalMaple.topP,
          topK: finalMaple.topK,
          minP: finalMaple.minP,
          presencePenalty: finalMaple.presencePenalty,
          repetitionPenalty: finalMaple.repetitionPenalty,
          reasoningEffort: 'default',
          seed: finalMaple.seed,
          stopStrings: finalMaple.stopStrings || [],
          systemPrompt: finalMaple.systemPrompt,
        },
        'qwen-qa': {
          apiPort: finalQwenQa.apiPort,
          apiBaseUrl: '',
          modelId: finalQwenQa.modelId,
          maxContext: finalQwenQa.maxContext,
          maxTokens: finalQwenQa.maxTokens,
          temperature: finalQwenQa.temperature,
          topP: finalQwenQa.topP,
          topK: finalQwenQa.topK,
          minP: finalQwenQa.minP,
          presencePenalty: finalQwenQa.presencePenalty,
          repetitionPenalty: finalQwenQa.repetitionPenalty,
          reasoningEffort: 'default',
          seed: finalQwenQa.seed,
          stopStrings: finalQwenQa.stopStrings || [],
          systemPrompt: finalQwenQa.systemPrompt,
        },
        deepseek: {
          apiBaseUrl: finalDs.baseUrl,
          modelId: finalDs.modelId,
          maxContext: finalDs.maxContext,
          maxTokens: finalDs.maxTokens,
          temperature: finalDs.temperature,
          topP: finalDs.topP,
          topK: undefined,
          repetitionPenalty: undefined,
          reasoningEffort: finalDs.reasoningEffort,
          seed: finalDs.seed,
          stopStrings: finalDs.stopStrings,
          systemPrompt: finalDs.systemPrompt,
        },
      };

      // 1. 始终先落盘前端 settings.json（保留各模型官方推荐次级采样参数）
      onSave?.({
        ...settings,
        apiProvider: viewingProvider,
        ttfConfig: finalTtf,
        watershedConfig: finalWatershed,
        mapleConfig: finalMaple,
        qwenQaConfig: finalQwenQa,
        deepseekConfig: finalDs,
        localConfig: finalTtf as AppSettings['localConfig'],
        deepseekApiKey: cleanApiKey,
        deepseekModelId: finalDs.modelId,
        deepseekBaseUrl: finalDs.baseUrl,
        ...flatMap[viewingProvider],
      });

      const switching = viewingProvider !== activeProvider;

      // 2. 构建当前查看本地引擎对应的后端补丁
      const buildLocalPatch = (engine: ModelEngine): Partial<ModelServiceConfig> => {
        if (engine === 'watershed') {
          const dir = svcWatershedProjectDir.trim();
          return {
            engine,
            watershedPort,
            watershedMaxContext: finalWatershed.maxContext,
            watershedExpertPoolMB: Math.max(0, Number(svcForm.watershedExpertPoolMB ?? 6144)),
            watershedIoThreads: Math.max(0, Number(svcForm.watershedIoThreads ?? 0)),
            watershedKeepWarm: svcForm.watershedKeepWarm !== false,
            watershedKvHalf: svcForm.watershedKvHalf !== false,
            ...(dir ? { watershedProjectDir: dir } : {}),
          };
        }
        if (engine === 'maple-mlx') {
          return {
            engine,
            maplePort,
            idleUnloadMin: Math.max(0, Number(svcForm.idleUnloadMin ?? 30)),
          };
        }
        if (engine === 'qwen-qa') {
          return {
            engine,
            qwenQaPort,
            idleUnloadMin: Math.max(0, Number(svcForm.idleUnloadMin ?? 30)),
          };
        }
        const dir = svcProjectDir.trim();
        return {
          engine,
          port: ttfPort,
          maxContext: finalTtf.maxContext,
          allowUnbackedContext: Boolean(svcForm.allowUnbackedContext),
          ...(dir ? { projectDir: dir } : {}),
        };
      };

      if (switching) {
        if (viewingProvider === 'deepseek') {
          // 切到云端：自动停掉全部本地模型释放显存，并立即检测云端连通性
          await ModelServiceAPI.control('stop', 'all');
          const res = await ModelServiceAPI.checkDeepSeek({ apiKey: cleanApiKey, baseUrl: cleanBaseUrl });
          loadedDsCredsRef.current = { apiKey: cleanApiKey, baseUrl: cleanBaseUrl };
          setDsCheckMsg(formatDsCheckResult(res.status));
          showMsg({
            text: res.ok ? t('chatModelSwitchedCloudOk') : formatDsCheckResult(res.status).text,
            isError: !res.ok,
          });
        } else {
          // 切到本地：先同步配置；
          // 托管按需引擎（maple / qwen-qa）仅停旧腾显存并进入 standby 待命，首条消息时按需唤醒；
          // 外部引擎（ttf / watershed）就绪则立即关旧启新。
          const targetEngine = PROVIDER_TO_ENGINE[viewingProvider];
          const isManagedOnDemand = targetEngine === 'maple-mlx' || targetEngine === 'qwen-qa';
          const patch = buildLocalPatch(targetEngine);
          const cfgRes = await ModelServiceAPI.updateConfig(patch, false);
          if (cfgRes.config) loadedSvcConfigRef.current = { ...cfgRes.config };
          const latest = await onRefresh();
          if (isManagedOnDemand) {
            await ModelServiceAPI.control('stop', 'all');
            if (isEngineReady(viewingProvider, latest ?? svcStatus)) {
              showMsg({ text: t('chatModelSwitchedStandby'), isError: false });
            } else {
              showMsg({ text: t('chatModelSwitchedPendingReady'), isError: false });
            }
          } else if (isEngineReady(viewingProvider, latest ?? svcStatus)) {
            await ModelServiceAPI.control('start', targetEngine);
            showMsg({ text: t('chatModelSwitchedStarting'), isError: false });
          } else {
            await ModelServiceAPI.control('stop', 'all');
            showMsg({ text: t('chatModelSwitchedPendingReady'), isError: false });
          }
        }
        await onRefresh();
      } else {
        // 未切换模型：精准 Diff，纯对话参数变化零重启！
        if (viewingProvider === 'deepseek') {
          const credsChanged =
            cleanApiKey !== loadedDsCredsRef.current.apiKey ||
            cleanBaseUrl !== loadedDsCredsRef.current.baseUrl;
          if (credsChanged || svcStatus?.deepseek?.detail !== 'ok') {
            const res = await ModelServiceAPI.checkDeepSeek({ apiKey: cleanApiKey, baseUrl: cleanBaseUrl });
            loadedDsCredsRef.current = { apiKey: cleanApiKey, baseUrl: cleanBaseUrl };
            setDsCheckMsg(formatDsCheckResult(res.status));
            showMsg({
              text: res.ok ? t('chatModelSavedNoRestart') : formatDsCheckResult(res.status).text,
              isError: !res.ok,
            });
          } else {
            showMsg({ text: t('chatModelSavedNoRestart'), isError: false });
          }
          await onRefresh();
        } else {
          const prev = loadedSvcConfigRef.current || {};
          const engine = PROVIDER_TO_ENGINE[viewingProvider];
          const patch = buildLocalPatch(engine);
          let processChanged = false;
          let idleChanged = false;
          if (engine === 'turbo-fieldfare') {
            processChanged =
              Number(prev.port ?? DEFAULT_PORTS.ttf) !== patch.port ||
              Number(prev.maxContext ?? 16384) !== patch.maxContext ||
              Boolean(prev.allowUnbackedContext) !== Boolean(patch.allowUnbackedContext) ||
              (patch.projectDir !== undefined &&
                (prev.projectDir || SVC_DEFAULT_PROJECT_DIR) !== patch.projectDir);
          } else if (engine === 'watershed') {
            processChanged =
              Number(prev.watershedPort ?? DEFAULT_PORTS.watershed) !== patch.watershedPort ||
              Number(prev.watershedMaxContext ?? 16384) !== patch.watershedMaxContext ||
              Number(prev.watershedExpertPoolMB ?? 6144) !== patch.watershedExpertPoolMB ||
              Number(prev.watershedIoThreads ?? 0) !== patch.watershedIoThreads ||
              Boolean(prev.watershedKeepWarm !== false) !== Boolean(patch.watershedKeepWarm) ||
              Boolean(prev.watershedKvHalf !== false) !== Boolean(patch.watershedKvHalf) ||
              (patch.watershedProjectDir !== undefined &&
                (prev.watershedProjectDir || SVC_DEFAULT_WATERSHED_DIR) !== patch.watershedProjectDir);
          } else if (engine === 'maple-mlx') {
            processChanged = Number(prev.maplePort ?? DEFAULT_PORTS.maple) !== patch.maplePort;
            idleChanged = Number(prev.idleUnloadMin ?? 30) !== Number(patch.idleUnloadMin ?? 30);
          } else {
            processChanged = Number(prev.qwenQaPort ?? DEFAULT_PORTS['qwen-qa']) !== patch.qwenQaPort;
            idleChanged = Number(prev.idleUnloadMin ?? 30) !== Number(patch.idleUnloadMin ?? 30);
          }

          if (processChanged) {
            const r = await ModelServiceAPI.updateConfig(patch, true);
            if (r.config) loadedSvcConfigRef.current = { ...r.config };
            showMsg({
              text: r.success
                ? r.restarted
                  ? t('modelServiceApplyDone')
                  : t('chatModelSavedNoRestart')
                : t('modelServiceActionFailed'),
              isError: !r.success,
            });
            await onRefresh();
          } else if (idleChanged) {
            const r = await ModelServiceAPI.updateConfig({ idleUnloadMin: patch.idleUnloadMin }, false);
            if (r.config) loadedSvcConfigRef.current = { ...r.config };
            showMsg({
              text: r.success ? t('chatModelSavedNoRestart') : t('modelServiceActionFailed'),
              isError: !r.success,
            });
            await onRefresh();
          } else {
            showMsg({ text: t('chatModelSavedNoRestart'), isError: false });
          }
        }
      }
    } finally {
      setBusy(null);
    }
  };

  const toggleLogs = async () => {
    const next = !logsOpen;
    setLogsOpen(next);
    if (next && !isDeepSeek) {
      const d = await ModelServiceAPI.getLogs(200, selectedEngine);
      setLogLines(d?.lines ?? null);
    }
  };

  const handleReset = () => {
    if (isMaple) {
      setSvcForm((prev) => ({ ...prev, maplePort: DEFAULT_PORTS.maple, idleUnloadMin: 30 }));
      setMapleConfig({ ...DEFAULT_MAPLE_CONFIG });
    } else if (isQwenQa) {
      setSvcForm((prev) => ({ ...prev, qwenQaPort: DEFAULT_PORTS['qwen-qa'], idleUnloadMin: 30 }));
      setQwenQaConfig({ ...DEFAULT_QWEN_QA_CONFIG });
    } else if (isWatershed) {
      setSvcForm((prev) => ({
        ...prev,
        watershedPort: DEFAULT_PORTS.watershed,
        watershedMaxContext: 16384,
        watershedExpertPoolMB: 6144,
        watershedIoThreads: 0,
        watershedKeepWarm: true,
        watershedKvHalf: true,
      }));
      setSvcWatershedProjectDir(SVC_DEFAULT_WATERSHED_DIR);
      setWatershedConfig({ ...DEFAULT_WATERSHED_CONFIG });
    } else if (isDeepSeek) {
      setDeepSeekConfig((prev) => ({ ...DEFAULT_DEEPSEEK_CONFIG, apiKey: prev.apiKey }));
      setDsCustomModelId('');
      setDsCheckMsg(null);
    } else {
      setSvcForm((prev) => ({
        ...prev,
        port: DEFAULT_PORTS.ttf,
        maxContext: 16384,
        allowUnbackedContext: false,
      }));
      setSvcProjectDir(SVC_DEFAULT_PROJECT_DIR);
      setTtfConfig({ ...DEFAULT_TTF_CONFIG });
    }
    setMsg(null);
  };

  // 右上角简洁总状态灯
  const cardState = deriveServiceState({ status: svcStatus?.status });
  const headerPort = svcStatus?.activeProvider === 'deepseek' ? undefined : (svcStatus?.port ?? undefined);

  type ProviderTabItem = {
    id: ActiveChatProvider;
    labelKey: TranslationKeys;
    capKey: TranslationKeys;
    dotStatus?: string;
  };
  const localTabs: ProviderTabItem[] = [
    { id: 'qwen-qa', labelKey: 'modelEngineQwenQa', capKey: 'chatModelCapQwenQa', dotStatus: svcStatus?.qwenQa?.status },
    { id: 'maple', labelKey: 'modelEngineMaple', capKey: 'chatModelCapMaple', dotStatus: svcStatus?.maple?.status },
    { id: 'watershed', labelKey: 'modelEngineWatershed', capKey: 'chatModelCapWatershed', dotStatus: svcStatus?.watershed?.status },
    { id: 'ttf', labelKey: 'modelEngineTTF', capKey: 'chatModelCapTTF', dotStatus: svcStatus?.ttf?.status },
  ];
  const cloudTabs: ProviderTabItem[] = [
    { id: 'deepseek', labelKey: 'providerDeepSeekShort', capKey: 'chatModelCapDeepSeek', dotStatus: svcStatus?.deepseek?.status },
  ];

  const renderProviderTab = (tab: ProviderTabItem) => {
    const selected = viewingProvider === tab.id;
    const active = activeProvider === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => handleSelectTab(tab.id)}
        className={`px-3 py-2.5 rounded-lg text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
          selected
            ? `bg-white dark:bg-[#2a2c34] shadow-sm ring-1 ${palette.ringActive}`
            : 'hover:bg-white/60 dark:hover:bg-white/[0.04]'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                SERVICE_STATE_CARD_DOT_CLASS[deriveServiceState({ status: tab.dotStatus })]
              }`}
            />
            <span
              className={`text-[11.5px] truncate ${
                selected
                  ? `font-semibold ${palette.text}`
                  : 'font-medium text-zinc-700 dark:text-zinc-200'
              }`}
            >
              {t(tab.labelKey)}
            </span>
          </div>
          {active && (
            <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium flex-shrink-0 ${palette.badge}`}>
              {t('chatModelActiveBadge')}
            </span>
          )}
        </div>
        <span className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate pl-3">
          {t(tab.capKey)}
        </span>
      </button>
    );
  };

  const mapleRuntimeState = mapleAssets?.runtime.installState;
  const mapleDownloadState = mapleAssets?.model.downloadState;
  const mapleRuntimePhaseText = mapleRuntimeState?.active
    ? (() => {
        const key = `mapleStep_${mapleRuntimeState.step || 'prepare'}` as TranslationKeys;
        const label = t(key);
        return label === key ? mapleRuntimeState.stepLabel || t('maplePhaseWorking') : label;
      })()
    : '';
  const mapleModelPhaseText = mapleDownloadState?.active
    ? mapleDownloadState.phase === 'probing'
      ? t('maplePhaseProbing')
      : mapleDownloadState.phase === 'cleaning'
      ? t('maplePhaseCleaning')
      : t('maplePhaseDownloading')
    : '';
  const mapleModelMeta = formatDownloadMeta(mapleDownloadState, 'completed');
  const qwenQaModelMeta = formatDownloadMeta(qwenQaDownloadState, 'done');

  const isSwitching = viewingProvider !== activeProvider;
  const localChecksOk = Boolean(
    viewingLocalStatus?.checks?.repo &&
      viewingLocalStatus?.checks?.binary &&
      viewingLocalStatus?.checks?.model
  );
  const defaultTemp = DEFAULT_TEMPS[viewingProvider];

  return (
    <ServiceCard>
      {/* 1. 头部：标题 + 简洁总状态灯 */}
      <ServiceCardHeader
        icon={<Server className="w-4 h-4" />}
        title={t('tabChatModel')}
        accent={ACCENT}
        state={cardState}
        stateText={formatServiceStateText(cardState, t, headerPort)}
      />

      {/* 2. 方案 A：本地模型 / 云端 API 上下两栏横置选择器（点击仅查看/编辑，点确认按钮才真正切换） */}
      <div className="p-2 bg-black/[0.04] dark:bg-white/[0.04] rounded-xl border border-black/5 dark:border-white/5 space-y-2.5">
        <div className="space-y-1.5">
          <div className="px-1 text-[10px] font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
            {t('chatModelLocalSection')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {localTabs.map(renderProviderTab)}
          </div>
        </div>
        <div className="pt-2 border-t border-black/5 dark:border-white/5 space-y-1.5">
          <div className="px-1 text-[10px] font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
            {t('chatModelCloudSection')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {cloudTabs.map(renderProviderTab)}
          </div>
        </div>
      </div>

      {/* 3. 就绪状态与连接区 */}
      <div className="rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5 p-3 space-y-2.5">
        {isDeepSeek ? (
          <>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  {t('deepseekApiKeyLabel')}
                </label>
                <button
                  type="button"
                  onClick={() => openExternalUrl('https://platform.deepseek.com')}
                  className={`text-[10px] ${palette.text} hover:underline cursor-pointer`}
                >
                  platform.deepseek.com ↗
                </button>
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={deepseekConfig.apiKey || ''}
                    onChange={(e) => setDeepSeekConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                    placeholder={t('deepseekApiKeyPlaceholder')}
                    className={`w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg pl-2.5 pr-9 py-1.5 text-xs text-[#1f2328] dark:text-[#e2e5eb] ${palette.focus} focus:outline-none font-mono`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-0.5 cursor-pointer"
                  >
                    {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={dsChecking}
                  onClick={handleTestDeepSeek}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg active:scale-95 disabled:opacity-50 text-xs font-medium transition-all cursor-pointer flex-shrink-0 ${palette.btn}`}
                >
                  {dsChecking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlugZap className="w-3.5 h-3.5" />}
                  <span>{dsChecking ? t('deepseekChecking') : t('deepseekTestConn')}</span>
                </button>
              </div>
              {dsCheckMsg && (
                <div className={`mt-1 text-[11px] ${dsCheckMsg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400 font-medium'}`}>
                  {dsCheckMsg.text}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex gap-1.5 p-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.04]">
                {[
                  { id: 'deepseek-flash', label: t('deepseekModelFlash') },
                  { id: 'deepseek-v4-pro', label: t('deepseekModelPro') },
                ].map((m) => {
                  const selected = !dsCustomModelId.trim() && (deepseekConfig.modelId || 'deepseek-flash') === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setDsCustomModelId('');
                        setDeepSeekConfig((prev) => ({ ...prev, modelId: m.id }));
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                        selected
                          ? `bg-white dark:bg-[#2a2c34] ${palette.text} shadow-xs`
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              {dsCustomModelId.trim() && (
                <span className="text-[10px] font-mono text-zinc-500 truncate">
                  {dsCustomModelId.trim()}
                </span>
              )}
            </div>
          </>
        ) : isMaple ? (
          <div className="space-y-2">
            <MapleAssetRow
              accent={ACCENT}
              title={t('mapleRuntimeTitle')}
              subtitle={t('mapleRuntimeDesc')}
              ready={Boolean(mapleAssets?.runtime.ready)}
              readyText={t('mapleReady')}
              progressText={mapleRuntimePhaseText}
              percent={mapleRuntimeState?.progressPercent || 0}
              active={Boolean(mapleRuntimeState?.active)}
              bytesLine={
                mapleRuntimeState?.active
                  ? `${((mapleRuntimeState.downloadedBytes || 0) / 1048576).toFixed(0)} MB / ${(
                      (mapleRuntimeState.totalBytes || 0) / 1048576
                    ).toFixed(0)} MB`
                  : ''
              }
              speedLine=""
              error={mapleRuntimeState?.error || null}
              startLabel={t('mapleInstallBtn')}
              cancelLabel={t('mapleCancelBtn')}
              busy={assetBusy !== null}
              onStart={() => runAssetAction('runtime', ModelServiceAPI.installMapleRuntime)}
              onCancel={() => runAssetAction('runtime-cancel', ModelServiceAPI.cancelMapleRuntime)}
              onUninstall={
                mapleAssets?.runtime.deletable
                  ? () => runAssetAction('runtime-delete', ModelServiceAPI.deleteMapleRuntime)
                  : undefined
              }
              t={t}
            />
            <MapleAssetRow
              accent={ACCENT}
              title={t('mapleModelTitle')}
              subtitle={t('mapleModelDesc')}
              ready={Boolean(mapleAssets?.model.ready)}
              readyText={t('mapleReady')}
              progressText={mapleModelPhaseText}
              percent={mapleDownloadState?.progressPercent || 0}
              active={Boolean(mapleDownloadState?.active)}
              bytesLine={mapleModelMeta.bytesLine}
              speedLine={mapleModelMeta.speedLine}
              error={mapleDownloadState?.error || null}
              startLabel={t('mapleDownloadBtn')}
              cancelLabel={t('mapleCancelBtn')}
              busy={assetBusy !== null}
              onStart={() => runAssetAction('model', ModelServiceAPI.downloadMapleModel)}
              onCancel={() => runAssetAction('model-cancel', ModelServiceAPI.cancelMapleModel)}
              onUninstall={() => runAssetAction('model-delete', ModelServiceAPI.deleteMapleModel)}
              t={t}
            />
          </div>
        ) : isQwenQa ? (
          <div className="space-y-2">
            <SharedAssetRow
              accent={ACCENT}
              title={t('mapleRuntimeTitle')}
              subtitle={t('qwenQaSharedRuntime')}
              ready={Boolean(qwenQaAssets?.runtime.ready)}
              readyText={t('mapleReady')}
              missingText={t('qwenQaRuntimeMissing')}
            />
            <MapleAssetRow
              accent={ACCENT}
              title={t('qwenQaModelTitle')}
              subtitle={t('qwenQaModelDesc')}
              ready={Boolean(qwenQaAssets?.model.ready)}
              readyText={t('mapleReady')}
              progressText={
                qwenQaDownloadState?.active
                  ? qwenQaDownloadState.phase === 'listing'
                    ? t('qwenQaPhaseListing')
                    : t('maplePhaseDownloading')
                  : ''
              }
              percent={qwenQaDownloadState?.progressPercent || 0}
              active={Boolean(qwenQaDownloadState?.active)}
              bytesLine={qwenQaModelMeta.bytesLine}
              speedLine={qwenQaModelMeta.speedLine}
              error={qwenQaDownloadState?.error || null}
              startLabel={t('mapleDownloadBtn')}
              cancelLabel={t('mapleCancelBtn')}
              busy={assetBusy !== null}
              onStart={() => runAssetAction('qwen-model', ModelServiceAPI.downloadQwenQaModel)}
              onCancel={() => runAssetAction('qwen-cancel', ModelServiceAPI.cancelQwenQaModel)}
              onUninstall={() => runAssetAction('qwen-delete', ModelServiceAPI.deleteQwenQaModel)}
              t={t}
            />
          </div>
        ) : localChecksOk ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${palette.text} flex-shrink-0`}>
                <Check className="w-3.5 h-3.5" />
                <span>{t('chatModelReadyDir')}</span>
              </span>
              <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 truncate">
                {isWatershed ? svcWatershedProjectDir : svcProjectDir}
              </span>
            </div>
            <div className="flex items-center gap-2.5 flex-shrink-0">
              {viewingLocalStatus?.projectUrl && (
                <button
                  type="button"
                  onClick={() => openExternalUrl(viewingLocalStatus.projectUrl)}
                  title={viewingLocalStatus.projectUrl}
                  className={`inline-flex items-center gap-0.5 text-[10px] ${palette.text} hover:underline cursor-pointer`}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>GitHub</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setAdvancedOpen(true)}
                className="text-[10px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline-offset-2 hover:underline cursor-pointer"
              >
                {t('chatModelEditDir')}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-snug">
                {isWatershed
                  ? t('chatModelExternalHintWatershed')
                  : t('chatModelExternalHintTTF')}
              </span>
              {viewingLocalStatus?.projectUrl && (
                <button
                  type="button"
                  onClick={() => openExternalUrl(viewingLocalStatus.projectUrl)}
                  title={viewingLocalStatus.projectUrl}
                  className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${palette.text} hover:underline cursor-pointer flex-shrink-0`}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>{formatRepoLabel(viewingLocalStatus.projectUrl)}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  key: 'repo',
                  ok: Boolean(viewingLocalStatus?.checks?.repo),
                  autoBuild: false,
                  label: t('chatModelExternalCheckRepo'),
                },
                {
                  key: 'binary',
                  ok: Boolean(viewingLocalStatus?.checks?.binary),
                  autoBuild: true,
                  label: viewingLocalStatus?.checks?.binary
                    ? t('chatModelExternalCheckBinary')
                    : t('chatModelExternalCheckBinaryAuto'),
                },
                {
                  key: 'model',
                  ok: Boolean(viewingLocalStatus?.checks?.model),
                  autoBuild: false,
                  label: t('chatModelExternalCheckModel'),
                },
              ].map((item) => (
                <span
                  key={item.key}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] ${
                    item.ok
                      ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : item.autoBuild
                      ? 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] text-zinc-500 dark:text-zinc-400'
                      : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {item.ok ? (
                    <Check className="w-3 h-3 flex-shrink-0" />
                  ) : item.autoBuild ? (
                    <Circle className="w-2.5 h-2.5 flex-shrink-0" />
                  ) : (
                    <X className="w-3 h-3 flex-shrink-0" />
                  )}
                  <span>{item.label}</span>
                </span>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={isWatershed ? svcWatershedProjectDir : svcProjectDir}
                  onChange={(e) => {
                    if (isWatershed) setSvcWatershedProjectDir(e.target.value);
                    else setSvcProjectDir(e.target.value);
                  }}
                  placeholder={isWatershed ? SVC_DEFAULT_WATERSHED_DIR : SVC_DEFAULT_PROJECT_DIR}
                  className={`flex-1 bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#e2e5eb] font-mono focus:outline-none ${palette.focus}`}
                />
                <button
                  type="button"
                  onClick={handleBrowseDirectory}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-[11px] font-medium transition-all cursor-pointer flex-shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{t('modelServicePathBrowse')}</span>
                </button>
              </div>
              <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                {isWatershed
                  ? t('chatModelExternalPathHintWatershed')
                  : t('chatModelExternalPathHintTTF')}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. 统一对话设置（全部 5 个模型 100% 一致：上下文 / 温度 / 系统提示词） */}
      <div className="space-y-3 pt-1">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              {t('maxContextLabel')}
            </label>
            <select
              value={currentChat.maxContext}
              onChange={(e) => updateCurrentChat({ maxContext: Number(e.target.value) })}
              className={`w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#e2e5eb] ${palette.focus} focus:outline-none cursor-pointer`}
            >
              {(CONTEXT_OPTIONS[viewingProvider].includes(currentChat.maxContext)
                ? CONTEXT_OPTIONS[viewingProvider]
                : [...CONTEXT_OPTIONS[viewingProvider], currentChat.maxContext].sort((a, b) => a - b)
              ).map((v) => (
                <option key={v} value={v}>
                  {formatContextOption(v)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {t('temperatureLabel')}
              </label>
              <span className={`text-[11px] font-mono ${palette.text}`}>
                {Number(currentChat.temperature ?? defaultTemp).toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={currentChat.temperature ?? defaultTemp}
              onChange={(e) => updateCurrentChat({ temperature: Number(e.target.value) })}
              className={`w-full ${palette.accentInput} cursor-pointer`}
            />
            <div className="flex flex-wrap gap-1 mt-1">
              {[
                { val: 0.0, label: t('chatModelTempPrecise') },
                { val: 0.7, label: t('chatModelTempBalanced') },
                { val: defaultTemp, label: `${t('chatModelTempDefault')} ${defaultTemp}` },
                { val: 1.5, label: t('chatModelTempCreative') },
              ]
                .filter((p, idx, arr) => arr.findIndex((x) => x.val === p.val) === idx)
                .map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateCurrentChat({ temperature: preset.val })}
                    className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors cursor-pointer ${
                      Math.abs((currentChat.temperature ?? defaultTemp) - preset.val) < 0.001
                        ? `${palette.radioActive} ${palette.text} font-medium`
                        : 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            {t('systemPromptLabel')}
          </label>
          <textarea
            rows={2}
            value={currentChat.systemPrompt ?? ''}
            onChange={(e) => updateCurrentChat({ systemPrompt: e.target.value })}
            placeholder={
              isDeepSeek
                ? t('systemPromptPlaceholderDeepSeek')
                : isQwenQa
                ? t('systemPromptPlaceholderQwenQa')
                : isMaple
                ? t('systemPromptPlaceholderMaple')
                : isWatershed
                ? t('systemPromptPlaceholderWatershed')
                : t('systemPromptPlaceholderLocal')
            }
            className={`w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#e2e5eb] ${palette.focus} focus:outline-none resize-none leading-relaxed`}
          />
        </div>
      </div>

      {msg && (
        <div
          className={`text-[11px] ${
            msg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400 font-medium'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* 5. 统一底部主操作按钮 + 恢复默认 */}
      <ServicePrimaryButton
        accent={ACCENT}
        loading={busy === 'confirm'}
        disabled={busy !== null}
        onClick={handleConfirm}
      >
        {busy === 'confirm'
          ? t('modelServiceApplying')
          : isSwitching
          ? t('chatModelSaveAndSwitch')
          : t('saveSettings')}
      </ServicePrimaryButton>

      <ServiceFooterBar onReset={handleReset} t={t} />

      {/* 6. 单一默认折叠的「高级选项」抽屉 */}
      <ChatModelAdvancedDrawer
        accent={ACCENT}
        open={advancedOpen}
        onToggleOpen={() => setAdvancedOpen((v) => !v)}
        viewingProvider={viewingProvider}
        projectDir={isWatershed ? svcWatershedProjectDir : svcProjectDir}
        onProjectDirChange={(val) => {
          if (isWatershed) setSvcWatershedProjectDir(val);
          else setSvcProjectDir(val);
        }}
        projectDirPlaceholder={isWatershed ? SVC_DEFAULT_WATERSHED_DIR : SVC_DEFAULT_PROJECT_DIR}
        onBrowseDirectory={handleBrowseDirectory}
        port={currentPort}
        onPortChange={setCurrentPort}
        allowUnbackedContext={Boolean(svcForm.allowUnbackedContext)}
        onAllowUnbackedContextChange={(val) => setSvcForm((prev) => ({ ...prev, allowUnbackedContext: val }))}
        idleUnloadMin={Number(svcForm.idleUnloadMin ?? 30)}
        onIdleUnloadMinChange={(val) => setSvcForm((prev) => ({ ...prev, idleUnloadMin: val }))}
        watershedReasoningEffort={watershedConfig.reasoningEffort}
        onWatershedReasoningEffortChange={(val) => setWatershedConfig((prev) => ({ ...prev, reasoningEffort: val }))}
        watershedExpertPoolMB={Number(svcForm.watershedExpertPoolMB ?? 6144)}
        onWatershedExpertPoolMBChange={(val) => setSvcForm((prev) => ({ ...prev, watershedExpertPoolMB: val }))}
        watershedIoThreads={Number(svcForm.watershedIoThreads ?? 0)}
        onWatershedIoThreadsChange={(val) => setSvcForm((prev) => ({ ...prev, watershedIoThreads: val }))}
        watershedKeepWarm={svcForm.watershedKeepWarm !== false}
        onWatershedKeepWarmChange={(val) => setSvcForm((prev) => ({ ...prev, watershedKeepWarm: val }))}
        watershedKvHalf={svcForm.watershedKvHalf !== false}
        onWatershedKvHalfChange={(val) => setSvcForm((prev) => ({ ...prev, watershedKvHalf: val }))}
        deepseekBaseUrl={deepseekConfig.baseUrl}
        onDeepSeekBaseUrlChange={(val) => setDeepSeekConfig((prev) => ({ ...prev, baseUrl: val }))}
        deepseekCustomModelId={dsCustomModelId}
        onDeepSeekCustomModelIdChange={setDsCustomModelId}
        deepseekReasoningEffort={deepseekConfig.reasoningEffort}
        onDeepSeekReasoningEffortChange={(val) => setDeepSeekConfig((prev) => ({ ...prev, reasoningEffort: val }))}
        logsOpen={logsOpen}
        logLines={logLines}
        onToggleLogs={toggleLogs}
        busy={busy !== null}
        t={t}
      />
    </ServiceCard>
  );
};
