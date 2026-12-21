import React, { useState, useEffect, useRef } from 'react';
import { Server, FolderOpen, ExternalLink, ChevronDown } from 'lucide-react';
import {
  ModelServiceAPI,
  ModelServiceStatus,
  ModelServiceConfig,
  ModelEngine,
  MapleAssets,
  QwenQaAssets,
} from '../../../services/api';
import type { TranslationKeys } from '../../../i18n';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { CardResetButton, SharedAssetRow, MapleAssetRow, type TranslateFn } from './shared';

// 基础模型服务卡片默认值（与后端 ttf_service.js DEFAULT_MODEL_CONFIG 保持一致）
const SVC_DEFAULT_PROJECT_DIR = '~/turbo-fieldfare';
const SVC_DEFAULT_MFERENCE_DIR = '~/Mference';
const SVC_CARD_DEFAULTS_TTF: Partial<ModelServiceConfig> = {
  projectDir: SVC_DEFAULT_PROJECT_DIR,
  port: 1235,
  maxContext: 16384,
  expertCacheSlots: 32,
  expertCachePolicy: 'lfu',
  prefill: 'on',
  prefillChunkTokens: 'auto',
  visionResidency: 'on-demand',
  promptCacheMode: 'single-prefix',
  thinking: 'default',
  rdadvise: 'adaptive',
  allowUnbackedContext: false,
  idleAutoResetMinutes: 30,
};

const SVC_CARD_DEFAULTS_MFERENCE: Partial<ModelServiceConfig> = {
  mferenceProjectDir: SVC_DEFAULT_MFERENCE_DIR,
  mferencePort: 1241,
  mferenceMaxContext: 32768,
  mferencePromptCacheMode: 'multi-prefix',
  mferenceShadowBudget: 4,
  mferenceVerify: 'auto',
  mferenceQueueLimit: 4,
  mferencePrefillChunk: 'auto',
  idleAutoResetMinutes: 30,
};

const SVC_CARD_DEFAULTS_MAPLE: Partial<ModelServiceConfig> = {
  maplePort: 1242,
  maplePromptCacheSize: 4,
  maplePrefillStepSize: 2048,
  mapleFlashHead: false,
  idleAutoResetMinutes: 30,
};

const SVC_CARD_DEFAULTS_QWEN_QA: Partial<ModelServiceConfig> = {
  qwenQaPort: 1243,
  qwenQaMaxTokens: 4096,
  qwenQaPromptCacheSize: 2,
  qwenQaThinking: false,
  idleAutoResetMinutes: 30,
};

const ENGINE_DISPLAY_NAME: Record<ModelEngine, string> = {
  'turbo-fieldfare': 'TurboFieldfare',
  mference: 'Mference',
  'maple-mlx': 'Maple MLX',
  'qwen-qa': 'Qwen 3.5 9B',
};

function openExternalUrl(url?: string | null) {
  if (!url) return;
  const w = window as unknown as {
    webkit?: { messageHandlers?: { openExternal?: { postMessage: (m: unknown) => void } } };
  };
  const bridge = w.webkit?.messageHandlers?.openExternal;
  if (bridge) {
    bridge.postMessage(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function formatDownloadMeta(state?: {
  active?: boolean;
  phase?: string;
  downloadedBytes?: number;
  totalBytes?: number;
  speedBps?: number;
  etaSeconds?: number | null;
}, showCompletedPhase?: string) {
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

interface ModelServiceCardProps {
  status: ModelServiceStatus | null;
  isOpen: boolean;
  pickedDir?: { path: string; key: string; nonce: number } | null;
  onRefresh: () => Promise<ModelServiceStatus | null>;
  t: TranslateFn;
}

export const ModelServiceCard: React.FC<ModelServiceCardProps> = ({
  status: svcStatus,
  isOpen,
  pickedDir,
  onRefresh,
  t,
}) => {
  const [svcForm, setSvcForm] = useState<Partial<ModelServiceConfig>>({});
  const [selectedEngine, setSelectedEngine] = useState<ModelEngine>('turbo-fieldfare');
  const [svcProjectDir, setSvcProjectDir] = useState('');
  const [svcMferenceProjectDir, setSvcMferenceProjectDir] = useState('');
  const [svcBusy, setSvcBusy] = useState<string | null>(null);
  const [svcMsg, setSvcMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [mapleBusy, setMapleBusy] = useState<string | null>(null);
  const [qwenQaBusy, setQwenQaBusy] = useState<string | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [logLines, setLogLines] = useState<string[] | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const selectedEngineRef = useRef(selectedEngine);
  selectedEngineRef.current = selectedEngine;

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setSvcMsg(next);
    msgTimerRef.current = window.setTimeout(() => setSvcMsg(null), next.isError ? 5000 : 3500);
  };

  useEffect(() => {
    if (!isOpen) {
      setLogsOpen(false);
      setLogLines(null);
      setSvcMsg(null);
      return;
    }
    ModelServiceAPI.getConfig().then((cfg) => {
      if (cfg) {
        setSvcForm(cfg);
        setSelectedEngine(cfg.engine || 'turbo-fieldfare');
        setSvcProjectDir(cfg.projectDir || SVC_DEFAULT_PROJECT_DIR);
        setSvcMferenceProjectDir(cfg.mferenceProjectDir || SVC_DEFAULT_MFERENCE_DIR);
      }
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !logsOpen) return;
    const id = setInterval(() => {
      ModelServiceAPI.getLogs(200, selectedEngineRef.current).then((d) => setLogLines(d?.lines ?? null));
    }, 3000);
    return () => clearInterval(id);
  }, [isOpen, logsOpen]);

  useEffect(() => {
    if (!pickedDir?.path) return;
    const target = pickedDir.key || selectedEngineRef.current;
    if (target === 'mference') {
      setSvcMferenceProjectDir(pickedDir.path);
    } else if (target !== 'zim' && target !== 'wiki') {
      setSvcProjectDir(pickedDir.path);
    }
  }, [pickedDir]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const isMference = selectedEngine === 'mference';
  const isMaple = selectedEngine === 'maple-mlx';
  const isQwenQa = selectedEngine === 'qwen-qa';
  const mapleAssets = svcStatus?.maple?.assets as MapleAssets | undefined;
  const qwenQaAssets = svcStatus?.qwenQa?.assets as QwenQaAssets | undefined;
  const qwenQaDownloadState = qwenQaAssets?.model.downloadState;

  const handleSwitchEngine = (engine: ModelEngine) => {
    if (selectedEngine === engine) return;
    setSelectedEngine(engine);
    selectedEngineRef.current = engine;
    setSvcForm((prev) => ({ ...prev, engine }));
    ModelServiceAPI.updateConfig({ engine }, false).catch((err) => {
      console.error('Failed to update engine selection:', err);
    });
    if (logsOpen) {
      ModelServiceAPI.getLogs(200, engine).then((d) => setLogLines(d?.lines ?? null));
    }
  };

  const handleEngineToggle = async (engine: ModelEngine, next: boolean) => {
    setSvcBusy(`toggle-${engine}`);
    try {
      const enabledKey =
        engine === 'mference'
          ? 'mferenceEnabled'
          : engine === 'maple-mlx'
          ? 'mapleEnabled'
          : engine === 'qwen-qa'
          ? 'qwenQaEnabled'
          : 'ttfEnabled';
      await ModelServiceAPI.updateConfig(
        { [enabledKey]: next, engine: next ? engine : selectedEngine } as Partial<ModelServiceConfig>,
        false
      );
      await ModelServiceAPI.control(next ? 'start' : 'stop', engine);
      await onRefresh();
    } finally {
      setSvcBusy(null);
    }
  };

  const runAssetAction = async (
    setBusy: React.Dispatch<React.SetStateAction<string | null>>,
    label: string,
    fn: () => Promise<unknown>
  ) => {
    setBusy(label);
    try {
      await fn();
      await onRefresh();
    } finally {
      setBusy(null);
    }
  };

  const handleBrowseDirectory = () => {
    const current = isMference ? svcMferenceProjectDir : svcProjectDir;
    const bridge = (
      window as unknown as {
        webkit?: { messageHandlers?: { chooseDirectory?: { postMessage: (m: unknown) => void } } };
      }
    ).webkit?.messageHandlers?.chooseDirectory;
    if (bridge) {
      bridge.postMessage({ currentPath: current, callbackKey: selectedEngine });
    }
  };

  const handleSvcPathApply = async () => {
    const targetDir = isMference ? svcMferenceProjectDir.trim() : svcProjectDir.trim();
    if (!targetDir) return;
    setSvcBusy('path');
    setSvcMsg(null);
    try {
      const partial: Partial<ModelServiceConfig> = isMference
        ? { engine: selectedEngine, mferenceProjectDir: targetDir }
        : { engine: selectedEngine, projectDir: targetDir };
      const r = await ModelServiceAPI.updateConfig(partial, true);
      showMsg({
        text: r.success ? t('modelServicePathApplied') : t('modelServiceActionFailed'),
        isError: !r.success,
      });
      await onRefresh();
    } finally {
      setSvcBusy(null);
    }
  };

  const handleSvcApplyParams = async () => {
    setSvcBusy('apply');
    setSvcMsg(null);
    try {
      const payload: Partial<ModelServiceConfig> = {
        ...svcForm,
        engine: selectedEngine,
        port: Number(svcForm.port) || 1235,
        mferencePort: Number(svcForm.mferencePort) || 1241,
        maplePort: Number(svcForm.maplePort) || 1242,
        qwenQaPort: Number(svcForm.qwenQaPort) || 1243,
      };
      // 目录留空 = 「不改」，绝不能拿默认值兜底
      const dirFields: Array<[keyof ModelServiceConfig, string]> = [
        ['projectDir', svcProjectDir],
        ['mferenceProjectDir', svcMferenceProjectDir],
      ];
      for (const [key, value] of dirFields) {
        const trimmed = value.trim();
        if (trimmed) (payload as Record<string, unknown>)[key] = trimmed;
      }

      const r = await ModelServiceAPI.updateConfig(payload, true);
      showMsg({
        text: r.success
          ? r.restarted
            ? t('modelServiceApplyDone')
            : t('modelServiceApplySaved')
          : t('modelServiceActionFailed'),
        isError: !r.success,
      });
      await onRefresh();
    } finally {
      setSvcBusy(null);
    }
  };

  const toggleLogs = async () => {
    const next = !logsOpen;
    setLogsOpen(next);
    if (next) {
      const d = await ModelServiceAPI.getLogs(200, selectedEngine);
      setLogLines(d?.lines ?? null);
    }
  };

  const handleReset = () => {
    if (isMaple) {
      setSvcForm((prev) => ({ ...prev, ...SVC_CARD_DEFAULTS_MAPLE }));
    } else if (isQwenQa) {
      setSvcForm((prev) => ({ ...prev, ...SVC_CARD_DEFAULTS_QWEN_QA }));
    } else if (isMference) {
      setSvcForm((prev) => ({ ...prev, ...SVC_CARD_DEFAULTS_MFERENCE }));
      setSvcMferenceProjectDir(SVC_DEFAULT_MFERENCE_DIR);
    } else {
      setSvcForm((prev) => ({ ...prev, ...SVC_CARD_DEFAULTS_TTF }));
      setSvcProjectDir(SVC_DEFAULT_PROJECT_DIR);
    }
    setSvcMsg(null);
  };

  const currentEngineStatus = svcStatus
    ? isMference
      ? svcStatus.mference
      : isMaple
      ? svcStatus.maple ?? null
      : isQwenQa
      ? svcStatus.qwenQa ?? null
      : svcStatus.ttf
    : null;
  const isCurrentEngineActive =
    currentEngineStatus?.status === 'running' ||
    currentEngineStatus?.status === 'loading' ||
    currentEngineStatus?.status === 'starting' ||
    currentEngineStatus?.status === 'restart';

  const cardState = deriveServiceState({ status: svcStatus?.status });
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

  const engineTabs: Array<{
    id: ModelEngine;
    labelKey: TranslationKeys;
    engineStatus?: { status?: string; port?: number } | null;
  }> = [
    { id: 'turbo-fieldfare', labelKey: 'modelEngineTTF', engineStatus: svcStatus?.ttf },
    { id: 'mference', labelKey: 'modelEngineMference', engineStatus: svcStatus?.mference },
    { id: 'maple-mlx', labelKey: 'modelEngineMaple', engineStatus: svcStatus?.maple },
    { id: 'qwen-qa', labelKey: 'modelEngineQwenQa', engineStatus: svcStatus?.qwenQa },
  ];

  const selectCls =
    'w-full bg-[#f6f8fa] dark:bg-[#18191c] border border-black/10 dark:border-[#343740] rounded-lg px-2 py-1.5 text-xs text-[#1f2328] dark:text-[#e2e5eb] focus:border-amber-500 focus:outline-none';

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
      {/* 头部：标题 + 状态灯/端口 */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2 pt-0.5">
          <Server className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('modelServiceTitle')}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`} />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[cardState]}>
              {formatServiceStateText(cardState, t, svcStatus?.port)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {cardState === 'online'
              ? `${t('modelDetailCurrentEngine')}: ${ENGINE_DISPLAY_NAME[selectedEngine]}`
              : cardState === 'starting'
              ? t('modelDetailLoading')
              : t('modelDetailStopped')}
          </span>
        </div>
      </div>

      {/* Base Model 引擎切换选择器 (2x2 Grid) */}
      <div className="mb-3">
        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
          {t('modelEngineLabel')}
        </label>
        <div className="grid grid-cols-2 gap-2 p-1 bg-black/5 dark:bg-white/5 rounded-xl border border-black/5 dark:border-white/5">
          {engineTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSwitchEngine(tab.id)}
              className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-all flex items-center justify-between cursor-pointer gap-2 ${
                selectedEngine === tab.id
                  ? 'bg-white dark:bg-[#202127] text-amber-700 dark:text-amber-400 shadow-sm font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                    SERVICE_STATE_CARD_DOT_CLASS[deriveServiceState({ status: tab.engineStatus?.status })]
                  }`}
                />
                <span className="truncate" title={t(tab.labelKey)}>
                  {t(tab.labelKey)}
                </span>
              </div>
              <span className="text-[10px] font-mono opacity-60 flex-shrink-0 ml-1">
                {tab.engineStatus?.port ? `:${tab.engineStatus.port}` : ''}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 独立服务启停开关 */}
      <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-black/5 dark:border-white/5">
        <button
          type="button"
          onClick={() => handleEngineToggle(selectedEngine, !isCurrentEngineActive)}
          disabled={svcBusy !== null}
          className="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-not-allowed"
        >
          <div className="font-medium text-zinc-700 dark:text-zinc-200">
            {isMaple
              ? t('mapleServiceAutoStart')
              : isQwenQa
              ? t('qwenQaServiceAutoStart')
              : isMference
              ? t('mferenceServiceAutoStart')
              : t('ttfServiceAutoStart')}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
            {isMaple
              ? t('mapleServiceAutoStartDesc')
              : isQwenQa
              ? t('qwenQaServiceAutoStartDesc')
              : isMference
              ? t('mferenceServiceAutoStartDesc')
              : t('ttfServiceAutoStartDesc')}
          </div>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={isCurrentEngineActive}
          disabled={svcBusy !== null}
          onClick={() => handleEngineToggle(selectedEngine, !isCurrentEngineActive)}
          className={`relative w-10 h-[22px] rounded-full transition-colors flex-shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none ${
            isCurrentEngineActive ? 'bg-amber-600' : 'bg-zinc-300 dark:bg-zinc-600'
          }`}
        >
          <span
            className={`absolute top-[2px] left-[2px] w-[18px] h-[18px] rounded-full bg-white shadow transition-transform duration-200 ${
              isCurrentEngineActive ? 'translate-x-[18px]' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 本体项目目录（仅 TTF / Mference） */}
      {!isMaple && !isQwenQa && (
        <>
          <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            {t('modelServicePathLabel')}
          </label>
          <div className="flex gap-2 mb-1.5">
            <input
              type="text"
              value={isMference ? svcMferenceProjectDir : svcProjectDir}
              onChange={(e) => {
                if (isMference) setSvcMferenceProjectDir(e.target.value);
                else setSvcProjectDir(e.target.value);
              }}
              placeholder={isMference ? '~/Mference' : '~/turbo-fieldfare'}
              className="flex-1 bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#f1f3f7] font-mono focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={handleBrowseDirectory}
              disabled={svcBusy !== null}
              title={t('modelServicePathBrowse')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer flex-shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
              <span>{t('modelServicePathBrowse')}</span>
            </button>
            <button
              type="button"
              onClick={handleSvcPathApply}
              disabled={svcBusy !== null || !(isMference ? svcMferenceProjectDir.trim() : svcProjectDir.trim())}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 active:scale-95 disabled:opacity-50 text-white text-xs font-medium transition-all flex-shrink-0"
            >
              {svcBusy === 'path' ? t('modelServicePathApplying') : t('modelServicePathApply')}
            </button>
          </div>
        </>
      )}

      {/* 服务监听端口 */}
      <div className="mb-1.5">
        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
          {t('svcPortLabel')}
        </label>
        <input
          type="number"
          min={1024}
          max={65535}
          value={
            isMaple
              ? (svcForm.maplePort ?? 1242)
              : isQwenQa
              ? (svcForm.qwenQaPort ?? 1243)
              : isMference
              ? (svcForm.mferencePort ?? 1241)
              : (svcForm.port ?? 1235)
          }
          onChange={(e) => {
            const val = Number(e.target.value);
            if (isMaple) setSvcForm({ ...svcForm, maplePort: val || 1242 });
            else if (isQwenQa) setSvcForm({ ...svcForm, qwenQaPort: val || 1243 });
            else if (isMference) setSvcForm({ ...svcForm, mferencePort: val || 1241 });
            else setSvcForm({ ...svcForm, port: val || 1235 });
          }}
          className="w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#f1f3f7] font-mono focus:outline-none focus:border-amber-500"
        />
      </div>

      {/* 前置资源区 */}
      {isMaple ? (
        <div className="mt-1 space-y-2">
          <MapleAssetRow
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
            busy={mapleBusy !== null}
            onStart={() => runAssetAction(setMapleBusy, 'runtime', ModelServiceAPI.installMapleRuntime)}
            onCancel={() => runAssetAction(setMapleBusy, 'runtime-cancel', ModelServiceAPI.cancelMapleRuntime)}
          />
          <MapleAssetRow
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
            busy={mapleBusy !== null}
            onStart={() => runAssetAction(setMapleBusy, 'model', ModelServiceAPI.downloadMapleModel)}
            onCancel={() => runAssetAction(setMapleBusy, 'model-cancel', ModelServiceAPI.cancelMapleModel)}
          />
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 break-all">
            {t('mapleRuntimeDirLabel')}: <span className="font-mono">{mapleAssets?.runtime.dir || '—'}</span>
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 break-all">
            {t('mapleModelDirLabel')}: <span className="font-mono">{mapleAssets?.model.dir || '—'}</span>
          </div>
        </div>
      ) : isQwenQa ? (
        <div className="mt-1 space-y-2">
          <SharedAssetRow
            title={t('mapleRuntimeTitle')}
            subtitle={t('qwenQaSharedRuntime')}
            ready={Boolean(qwenQaAssets?.runtime.ready)}
            readyText={t('mapleReady')}
            missingText={t('qwenQaRuntimeMissing')}
          />
          <MapleAssetRow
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
            busy={qwenQaBusy !== null}
            onStart={() => runAssetAction(setQwenQaBusy, 'model', ModelServiceAPI.downloadQwenQaModel)}
            onCancel={() => runAssetAction(setQwenQaBusy, 'model-cancel', ModelServiceAPI.cancelQwenQaModel)}
          />
          <div>
            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              {t('qwenQaPromptCache')}
            </label>
            <select
              value={svcForm.qwenQaPromptCacheSize ?? 2}
              onChange={(e) => setSvcForm({ ...svcForm, qwenQaPromptCacheSize: Number(e.target.value) })}
              className="w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#f1f3f7] focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              {[1, 2, 4, 8].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 break-all">
            {t('qwenQaModelDirLabel')}: <span className="font-mono">{qwenQaAssets?.model.dir || '—'}</span>
          </div>
        </div>
      ) : (
        currentEngineStatus &&
        (!currentEngineStatus.checks.repo ||
          !currentEngineStatus.checks.binary ||
          !currentEngineStatus.checks.model) && (
          <div className="mt-1 rounded-lg border border-black/10 dark:border-white/10 bg-[#f6f8fa] dark:bg-[#18191c] px-2.5 py-2">
            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mb-1.5">
              {!currentEngineStatus.checks.repo
                ? t('modelServiceCheckRepo')
                : !currentEngineStatus.checks.binary
                ? t('modelServiceCheckBinary')
                : t('modelServiceCheckModel')}
            </div>
            <button
              type="button"
              onClick={() => openExternalUrl(currentEngineStatus.projectUrl)}
              className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{t('modelServiceOpenProjectPage')}</span>
            </button>
          </div>
        )
      )}

      {svcMsg && (
        <div
          className={`mt-1 text-[11px] ${
            svcMsg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400 font-medium'
          }`}
        >
          {svcMsg.text}
        </div>
      )}

      {/* 运行参数区 */}
      <div className="mt-3">
        {!isQwenQa && (
          <div className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            {t('modelServiceParamsTitle')}
          </div>
        )}

        {isMaple ? (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('mapleFlashHeadLabel')}
              </label>
              <select
                value={svcForm.mapleFlashHead === false ? 'off' : 'on'}
                onChange={(e) => setSvcForm({ ...svcForm, mapleFlashHead: e.target.value === 'on' })}
                className={selectCls}
              >
                <option value="on">{t('mapleFlashHeadOn')}</option>
                <option value="off">{t('mapleFlashHeadOff')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('maplePromptCacheLabel')}
              </label>
              <select
                value={svcForm.maplePromptCacheSize ?? 4}
                onChange={(e) => setSvcForm({ ...svcForm, maplePromptCacheSize: Number(e.target.value) })}
                className={selectCls}
              >
                {[1, 2, 4, 8, 16].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('maplePrefillStepLabel')}
              </label>
              <select
                value={svcForm.maplePrefillStepSize ?? 2048}
                onChange={(e) => setSvcForm({ ...svcForm, maplePrefillStepSize: Number(e.target.value) })}
                className={selectCls}
              >
                {[512, 1024, 2048, 4096].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : isQwenQa ? null : isMference ? (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('svcMaxContextLabel')}
              </label>
              <select
                value={svcForm.mferenceMaxContext ?? 32768}
                onChange={(e) => setSvcForm({ ...svcForm, mferenceMaxContext: Number(e.target.value) })}
                className={selectCls}
              >
                {[4096, 8192, 16384, 32768, 65536, 128000, 262144].map((v) => (
                  <option key={v} value={v}>
                    {v >= 1024 ? `${Math.round(v / 1024)}K` : v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('svcShadowBudgetLabel')}
              </label>
              <select
                value={svcForm.mferenceShadowBudget ?? 4}
                onChange={(e) => setSvcForm({ ...svcForm, mferenceShadowBudget: Number(e.target.value) })}
                className={selectCls}
              >
                <option value={0}>{t('svcShadowOff')}</option>
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={4}>{t('svcShadowRecommended')}</option>
                <option value={6}>6</option>
                <option value={8}>{t('svcShadowMax')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('svcPromptCacheLabel')}
              </label>
              <select
                value={svcForm.mferencePromptCacheMode ?? 'multi-prefix'}
                onChange={(e) =>
                  setSvcForm({
                    ...svcForm,
                    mferencePromptCacheMode: e.target.value as ModelServiceConfig['mferencePromptCacheMode'],
                  })
                }
                className={selectCls}
              >
                <option value="multi-prefix">{t('svcPromptCacheMulti')}</option>
                <option value="single-prefix">{t('svcPromptCacheSingle')}</option>
                <option value="off">{t('svcPromptCacheOff')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('svcVerifyLabel')}
              </label>
              <select
                value={svcForm.mferenceVerify ?? 'auto'}
                onChange={(e) =>
                  setSvcForm({
                    ...svcForm,
                    mferenceVerify: e.target.value as ModelServiceConfig['mferenceVerify'],
                  })
                }
                className={selectCls}
              >
                <option value="auto">{t('svcVerifyAuto')}</option>
                <option value="full-sha256">{t('svcVerifyFull')}</option>
                <option value="trusted-receipt">{t('svcVerifyTrusted')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('svcPrefillChunkMferenceLabel')}
              </label>
              <select
                value={svcForm.mferencePrefillChunk ?? 'auto'}
                onChange={(e) => setSvcForm({ ...svcForm, mferencePrefillChunk: e.target.value })}
                className={selectCls}
              >
                <option value="auto">{t('svcPrefillChunkAutoRecommended')}</option>
                <option value="512">512</option>
                <option value="1024">1024</option>
                <option value="2048">2048</option>
                <option value="4096">4096</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('svcQueueLimitLabel')}
              </label>
              <select
                value={svcForm.mferenceQueueLimit ?? 4}
                onChange={(e) => setSvcForm({ ...svcForm, mferenceQueueLimit: Number(e.target.value) })}
                className={selectCls}
              >
                <option value={1}>{t('svcQueueSingle')}</option>
                <option value={2}>2</option>
                <option value={4}>{t('svcQueueDefault')}</option>
                <option value={8}>8</option>
                <option value={16}>16</option>
              </select>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcMaxContextLabel')}
                </label>
                <select
                  value={svcForm.maxContext ?? 16384}
                  onChange={(e) => setSvcForm({ ...svcForm, maxContext: Number(e.target.value) })}
                  className={selectCls}
                >
                  {[4096, 8192, 16384, 32768, 65536, 98304, 131072, 196608, 262144].map((v) => (
                    <option key={v} value={v}>
                      {v >= 1024 ? `${v / 1024}K` : v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcExpertSlotsLabel')}
                </label>
                <select
                  value={svcForm.expertCacheSlots ?? 32}
                  onChange={(e) => setSvcForm({ ...svcForm, expertCacheSlots: Number(e.target.value) })}
                  className={selectCls}
                >
                  {[8, 16, 24, 32].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcExpertPolicyLabel')}
                </label>
                <select
                  value={svcForm.expertCachePolicy ?? 'lfu'}
                  onChange={(e) =>
                    setSvcForm({ ...svcForm, expertCachePolicy: e.target.value as 'lfu' | 'lru' })
                  }
                  className={selectCls}
                >
                  <option value="lfu">LFU</option>
                  <option value="lru">LRU</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcPrefillLabel')}
                </label>
                <select
                  value={svcForm.prefill ?? 'on'}
                  onChange={(e) =>
                    setSvcForm({ ...svcForm, prefill: e.target.value as ModelServiceConfig['prefill'] })
                  }
                  className={selectCls}
                >
                  <option value="on">{t('svcToggleOn')}</option>
                  <option value="off">{t('svcToggleOff')}</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcPrefillChunkLabel')}
                </label>
                <select
                  value={svcForm.prefillChunkTokens ?? 'auto'}
                  onChange={(e) =>
                    setSvcForm({
                      ...svcForm,
                      prefillChunkTokens: e.target.value as ModelServiceConfig['prefillChunkTokens'],
                    })
                  }
                  className={selectCls}
                >
                  <option value="auto">auto</option>
                  <option value="256">256</option>
                  <option value="128">128</option>
                  <option value="64">64</option>
                  <option value="32">32</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcVisionLabel')}
                </label>
                <select
                  value={svcForm.visionResidency ?? 'on-demand'}
                  onChange={(e) =>
                    setSvcForm({
                      ...svcForm,
                      visionResidency: e.target.value as ModelServiceConfig['visionResidency'],
                    })
                  }
                  className={selectCls}
                >
                  <option value="on-demand">on-demand</option>
                  <option value="keep-ready">keep-ready</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcPromptCacheLabel')}
                </label>
                <select
                  value={svcForm.promptCacheMode ?? 'single-prefix'}
                  onChange={(e) =>
                    setSvcForm({
                      ...svcForm,
                      promptCacheMode: e.target.value as ModelServiceConfig['promptCacheMode'],
                    })
                  }
                  className={selectCls}
                >
                  <option value="single-prefix">single-prefix</option>
                  <option value="off">off</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcThinkingLabel')}
                </label>
                <select
                  value={svcForm.thinking ?? 'default'}
                  onChange={(e) =>
                    setSvcForm({ ...svcForm, thinking: e.target.value as ModelServiceConfig['thinking'] })
                  }
                  className={selectCls}
                >
                  <option value="default">default</option>
                  <option value="on">on</option>
                  <option value="off">off</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('svcRdadviseLabel')}
                </label>
                <select
                  value={svcForm.rdadvise ?? 'adaptive'}
                  onChange={(e) =>
                    setSvcForm({ ...svcForm, rdadvise: e.target.value as ModelServiceConfig['rdadvise'] })
                  }
                  className={selectCls}
                >
                  <option value="adaptive">adaptive</option>
                  <option value="bounded">bounded</option>
                  <option value="default">default</option>
                  <option value="off">off</option>
                </select>
              </div>
            </div>
            <label className="mt-2.5 flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={svcForm.allowUnbackedContext ?? false}
                onChange={(e) => setSvcForm({ ...svcForm, allowUnbackedContext: e.target.checked })}
                className="w-3.5 h-3.5 accent-amber-600 cursor-pointer"
              />
              <span className="text-[11px] text-zinc-600 dark:text-zinc-300">
                {t('svcAllowUnbackedLabel')}
              </span>
            </label>
          </>
        )}

        <button
          type="button"
          onClick={handleSvcApplyParams}
          disabled={svcBusy !== null}
          className="mt-2.5 w-full px-2 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 active:scale-[0.98] disabled:opacity-50 text-white text-xs font-medium transition-all cursor-pointer"
        >
          {svcBusy === 'apply' ? t('modelServiceApplying') : t('modelServiceApplyRestart')}
        </button>
      </div>

      {/* 运行日志 */}
      <div className="mt-3">
        <button
          type="button"
          onClick={toggleLogs}
          className="flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${logsOpen ? 'rotate-180' : ''}`} />
          {t('modelServiceLogs')}
        </button>
        {logsOpen && (
          <pre className="mt-1.5 max-h-40 overflow-y-auto bg-zinc-100 dark:bg-[#151619] border border-black/10 dark:border-[#2d3038] rounded-lg p-2 text-[10px] leading-relaxed font-mono text-zinc-600 dark:text-[#abb0bc] whitespace-pre-wrap break-all">
            {logLines && logLines.length > 0 ? logLines.join('\n') : t('modelServiceLogEmpty')}
          </pre>
        )}
      </div>

      <CardResetButton onClick={handleReset} t={t} />
    </div>
  );
};
