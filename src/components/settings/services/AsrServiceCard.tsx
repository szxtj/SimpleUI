import React, { useState, useEffect, useRef } from 'react';
import { Mic, ShieldCheck, ChevronDown, Check, Loader2, Download, FolderOpen } from 'lucide-react';
import type {
  AsrServiceStatus,
  AsrEngineId,
  VoicePermissionStatus,
  SubtitleServiceStatus,
} from '../../../types/chat';
import { ASRServiceAPI } from '../../../services/api';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { DownloadProgressBanner } from '../DownloadProgressBanner';
import { CardResetButton, IdleTimeoutSelector, type TranslateFn } from './shared';

const ASR_CARD_DEFAULTS = {
  idleUnloadMin: 30,
};

function nativeVoiceBridge(): { postMessage: (msg: unknown) => void } | undefined {
  const w = window as unknown as {
    webkit?: { messageHandlers?: { voiceInput?: { postMessage: (m: unknown) => void } } };
  };
  return w.webkit?.messageHandlers?.voiceInput;
}

interface AsrServiceCardProps {
  status: AsrServiceStatus | null;
  subtitleStatus: SubtitleServiceStatus | null;
  isOpen: boolean;
  voicePerm: VoicePermissionStatus | null;
  onRequestVoicePermissions: () => void;
  onRefresh: () => Promise<AsrServiceStatus | null>;
  onRefreshSubtitles: () => Promise<SubtitleServiceStatus | null>;
  t: TranslateFn;
}

export const AsrServiceCard: React.FC<AsrServiceCardProps> = ({
  status: asrStatus,
  subtitleStatus,
  isOpen,
  voicePerm,
  onRequestVoicePermissions,
  onRefresh,
  onRefreshSubtitles,
  t,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState<{ idleUnloadMin?: number }>({});
  const [applying, setApplying] = useState(false);
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [logLines, setLogLines] = useState<string[] | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      syncedRef.current = false;
      setLogsOpen(false);
      setLogLines(null);
      setMsg(null);
      return;
    }
    if (!syncedRef.current && asrStatus) {
      syncedRef.current = true;
      setForm({ idleUnloadMin: asrStatus.idleUnloadMin ?? ASR_CARD_DEFAULTS.idleUnloadMin });
    }
  }, [isOpen, asrStatus]);

  useEffect(() => {
    if (!isOpen || !logsOpen) return;
    const id = setInterval(() => {
      ASRServiceAPI.getLogs(200).then((d) => setLogLines(d?.lines ?? null));
    }, 3000);
    return () => clearInterval(id);
  }, [isOpen, logsOpen]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setMsg(next);
    msgTimerRef.current = window.setTimeout(() => setMsg(null), next.isError ? 5000 : 3500);
  };

  const activeAsrEngine: AsrEngineId = asrStatus?.engine ?? 'qwen3';

  const handleApply = async () => {
    setApplying(true);
    setMsg(null);
    try {
      const res = await ASRServiceAPI.saveConfig({
        idleUnloadMin: form.idleUnloadMin ?? asrStatus?.idleUnloadMin ?? 30,
      });
      if (res.success) {
        showMsg({ text: t('asrApplySaved'), isError: false });
        await onRefresh();
      } else {
        showMsg({ text: res.error || t('asrActionFailed'), isError: true });
      }
    } catch {
      showMsg({ text: t('asrActionFailed'), isError: true });
    } finally {
      setApplying(false);
    }
  };

  const handleDownload = async () => {
    setBusy('download');
    try {
      await ASRServiceAPI.startDownload(activeAsrEngine);
      await Promise.all([onRefresh(), onRefreshSubtitles()]);
    } finally {
      setBusy(null);
    }
  };

  const handleCancelDownload = async () => {
    setBusy('cancel-download');
    try {
      await ASRServiceAPI.cancelDownload(activeAsrEngine);
      await Promise.all([onRefresh(), onRefreshSubtitles()]);
    } finally {
      setBusy(null);
    }
  };

  const handleEngineSwitch = async (engine: AsrEngineId) => {
    if (engine === activeAsrEngine || busy !== null) return;
    setBusy('engine');
    setMsg(null);
    try {
      const res = await ASRServiceAPI.updateConfig({ engine });
      if (res.success) {
        showMsg({ text: t('asrEngineSwitched'), isError: false });
        await onRefresh();
      } else {
        showMsg({ text: res.error || t('asrActionFailed'), isError: true });
      }
    } catch {
      showMsg({ text: t('asrActionFailed'), isError: true });
    } finally {
      setBusy(null);
    }
  };

  const toggleLogs = async () => {
    const next = !logsOpen;
    setLogsOpen(next);
    if (next) {
      const d = await ASRServiceAPI.getLogs(200);
      setLogLines(d?.lines ?? null);
    }
  };

  const handleReset = () => {
    setForm({ ...ASR_CARD_DEFAULTS });
    setMsg(null);
  };

  const requestVoicePermission = (kind: 'microphone' | 'accessibility' | 'inputMonitoring') => {
    const bridge = nativeVoiceBridge();
    if (!bridge) return;
    if (kind === 'microphone') bridge.postMessage({ action: 'requestMicrophone' });
    if (kind === 'accessibility') bridge.postMessage({ action: 'requestAccessibility' });
    if (kind === 'inputMonitoring') bridge.postMessage({ action: 'requestInputMonitoring' });
    setTimeout(onRequestVoicePermissions, 800);
  };

  const openVoicePrivacyPane = (kind: 'microphone' | 'accessibility' | 'inputMonitoring') => {
    nativeVoiceBridge()?.postMessage({ action: 'openPrivacyPane', pane: kind });
  };

  const voicePermRows: Array<{
    key: 'microphone' | 'accessibility' | 'inputMonitoring';
    label: string;
    granted: boolean;
    pending: boolean;
  }> = voicePerm
    ? [
        {
          key: 'microphone',
          label: t('asrPermMicrophone'),
          granted: voicePerm.microphone === 'granted',
          pending: voicePerm.microphone === 'undetermined',
        },
        {
          key: 'accessibility',
          label: t('asrPermAccessibility'),
          granted: voicePerm.accessibility,
          pending: false,
        },
        {
          key: 'inputMonitoring',
          label: t('asrPermInputMonitoring'),
          granted: voicePerm.inputMonitoring,
          pending: false,
        },
      ]
    : [];

  const asrDownload = asrStatus?.download?.active
    ? asrStatus.download
    : subtitleStatus?.downloadState?.active
    ? subtitleStatus.downloadState
    : asrStatus?.download || subtitleStatus?.downloadState;

  const isAsrDownloading = Boolean(
    asrDownload?.active &&
      (asrDownload.currentModelKey === 'asr' ||
        asrDownload.targetModel === 'asr' ||
        asrDownload.targetModel === 'all')
  );

  const isAsrModelReady = Boolean(asrStatus?.model?.ready ?? asrStatus?.checks?.model);

  const cardState = asrStatus
    ? deriveServiceState({
        status: asrStatus.status,
        running: asrStatus.running,
        loaded: isAsrModelReady,
      })
    : 'offline';

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
      {/* 头部：标题 + 引擎徽标 + 运行状态指示 */}
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2 pt-0.5">
          <Mic className="w-4 h-4 text-violet-600 dark:text-violet-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('asrServiceTitle')}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-violet-500/10 text-violet-600 dark:text-violet-400 font-medium">
            {asrStatus?.model?.shortName ?? t('asrEngineTag')}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`}
            />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[cardState]}>
              {formatServiceStateText(cardState, t, asrStatus?.port)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {asrDownload?.active
              ? `${t('asrDetailDownloading')} (${(asrDownload.progressPercent || 0).toFixed(1)}%)`
              : asrStatus?.status === 'loading'
              ? t('asrDetailLoading')
              : asrStatus?.running
              ? t('asrDetailActive')
              : isAsrModelReady
              ? t('asrDetailStandby')
              : t('asrDetailMissing')}
          </span>
        </div>
      </div>

      {/* 功能定位与快捷键横幅 */}
      <div className="flex items-center justify-between gap-2 mb-3 px-2.5 py-2 rounded-lg bg-violet-500/5 dark:bg-violet-500/10 border border-violet-500/20">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
            {t('asrServiceLifecycleTitle')}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
            {t('asrServiceLifecycleHint')}
          </div>
        </div>
        <kbd className="flex-shrink-0 px-2 py-1 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#202127] text-[10px] font-mono text-zinc-700 dark:text-zinc-200 whitespace-nowrap shadow-sm">
          {t('asrHotkeyTrigger')}
        </kbd>
      </div>

      {/* 识别引擎切换（写配置即生效，运行中会重启） */}
      <div className="space-y-1.5 mb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
            {t('asrEngineSelectorLabel')}
          </span>
          {busy === 'engine' && (
            <span className="inline-flex items-center gap-1 text-[10px] text-violet-600 dark:text-violet-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{t('asrEngineSwitchBusy')}</span>
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {
                id: 'qwen3' as AsrEngineId,
                shortKey: 'asrEngineQwen3Short',
                descKey: 'asrEngineQwen3Desc',
              },
              {
                id: 'r2t2' as AsrEngineId,
                shortKey: 'asrEngineR2T2Short',
                descKey: 'asrEngineR2T2Desc',
              },
            ] as const
          ).map((opt) => {
            const selected = opt.id === activeAsrEngine;
            const info = asrStatus?.engines?.find((e) => e.id === opt.id);
            const ready = Boolean(info?.ready);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={busy !== null}
                onClick={() => handleEngineSwitch(opt.id)}
                className={`text-left px-2.5 py-2 rounded-lg border transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer ${
                  selected
                    ? 'border-violet-500/50 bg-violet-500/10'
                    : 'border-black/5 dark:border-white/10 bg-white dark:bg-[#202127] hover:border-violet-500/30'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      ready ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  <span
                    className={`text-[11px] font-medium truncate ${
                      selected
                        ? 'text-violet-700 dark:text-violet-300'
                        : 'text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    {t(opt.shortKey)}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                  {t(opt.descKey)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 内置运行环境与模型状态 */}
      <div className="space-y-2 mb-3">
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                asrStatus?.checks?.binary ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {t('runtimeLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                {activeAsrEngine === 'qwen3' ? t('asrRuntimeDescQwen3') : t('asrRuntimeDesc')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {asrStatus?.checks?.binary ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                <Check className="w-3 h-3" />
                <span>{t('runtimeBundledReady')}</span>
              </span>
            ) : (
              <span className="text-[10px] text-red-500 font-medium">{t('runtimeMissing')}</span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                isAsrModelReady
                  ? 'bg-emerald-500'
                  : isAsrDownloading
                  ? 'bg-violet-500 animate-pulse'
                  : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {asrStatus?.model?.shortName ?? t('asrModelLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono truncate">
                {[
                  asrStatus?.model?.sizeDesc,
                  asrStatus?.model?.format,
                  asrStatus?.model?.sharedWithSubtitles ? t('asrModelSharedWithSubtitles') : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {isAsrModelReady ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                <Check className="w-3 h-3" />
                <span>{t('asrModelReady')}</span>
              </span>
            ) : isAsrDownloading ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400 text-[10px] font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{t('asrDownloading')}</span>
              </span>
            ) : (
              <>
                <span className="text-[10px] text-red-500 font-medium">{t('asrModelMissing')}</span>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleDownload}
                  className="px-2 py-1 rounded-md text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 text-white bg-violet-600 hover:bg-violet-500 cursor-pointer"
                >
                  {t('asrDownloadBtn')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 自动测速与实时下载进度面板 */}
      <DownloadProgressBanner
        state={asrDownload}
        active={isAsrDownloading}
        accent="violet"
        busy={busy !== null}
        onCancel={handleCancelDownload}
        t={t}
        probingText={t('asrProbingSource')}
        cleaningText={t('asrCleaningCache')}
        activeTitle={
          asrDownload?.currentModelName || asrStatus?.model?.shortName || t('asrDownloadBtn')
        }
        cancelText={t('asrCancelDownloadBtn')}
        selectedSourceLabel={t('asrSelectedSourceLabel')}
        completedText={t('asrDownloadCompleted')}
        cancelledText={t('asrDownloadCancelled')}
        spacing="bottom"
      />

      {/* 服务启动失败原因提示 */}
      {asrStatus && asrStatus.status === 'stopped' && asrStatus.lastActionLog && (
        <pre className="mb-2.5 max-h-24 overflow-y-auto bg-red-500/5 dark:bg-red-500/10 border border-red-500/20 rounded-lg p-2 text-[10px] leading-relaxed font-mono text-red-600 dark:text-red-400 whitespace-pre-wrap break-all">
          {asrStatus.lastActionLog}
        </pre>
      )}

      {/* 默认配置项：内存闲置释放 */}
      <div className="mb-3">
        <IdleTimeoutSelector
          value={form.idleUnloadMin ?? asrStatus?.idleUnloadMin ?? 30}
          onChange={(min) => setForm((prev) => ({ ...prev, idleUnloadMin: min }))}
          disabled={busy !== null || applying}
          t={t}
        />
      </div>

      {/* 保存配置按钮与反馈 */}
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          disabled={busy !== null || applying}
          onClick={handleApply}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-violet-600 hover:bg-violet-500 active:scale-[0.98] disabled:opacity-50 text-white font-medium shadow-sm transition-all cursor-pointer"
        >
          {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{applying ? t('asrApplying') : t('asrApplyBtn')}</span>
        </button>
        {msg && (
          <span
            className={`text-xs ${
              msg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {msg.text}
          </span>
        )}
      </div>

      {/* 快捷动作按钮栏 */}
      <div className="mt-3 flex items-center gap-2 mb-3">
        {!isAsrModelReady && !isAsrDownloading && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 active:scale-95 text-white text-xs font-medium transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('asrDownloadBtn')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => ASRServiceAPI.openModelsDir()}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>{t('asrOpenModelsDirBtn')}</span>
        </button>
      </div>

      {/* 权限（麦克风 / 辅助功能 / 输入监控） */}
      <div className="pt-3 border-t border-black/5 dark:border-white/5">
        <div className="flex items-center gap-1.5 mb-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            {t('asrPermTitle')}
          </span>
        </div>
        {!voicePerm ? (
          <div className="text-[10px] text-zinc-400 dark:text-zinc-500">
            {t('asrPermUnavailable')}
          </div>
        ) : (
          <div className="space-y-1.5">
            {voicePermRows.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      row.granted ? 'bg-emerald-500' : row.pending ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                  />
                  <span className="text-[11px] text-zinc-600 dark:text-zinc-300 truncate">
                    {row.label}
                  </span>
                  <span
                    className={`text-[10px] ${
                      row.granted
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : row.pending
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-red-500'
                    }`}
                  >
                    {row.granted
                      ? t('asrPermGranted')
                      : row.pending
                      ? t('asrPermUndetermined')
                      : t('asrPermDenied')}
                  </span>
                </div>
                {!row.granted && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => requestVoicePermission(row.key)}
                      className="px-2 py-0.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-medium transition-colors"
                    >
                      {t('asrPermGrant')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openVoicePrivacyPane(row.key)}
                      className="px-2 py-0.5 rounded-md border border-black/10 dark:border-white/15 text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/5 text-[10px] transition-colors"
                    >
                      {t('asrPermOpen')}
                    </button>
                  </div>
                )}
              </div>
            ))}
            <div className="text-[10px] text-zinc-400 dark:text-zinc-500 leading-snug pt-0.5">
              {t('asrPermTip')}
            </div>
          </div>
        )}
      </div>

      {/* 运行日志 */}
      <div className="mt-3">
        <button
          type="button"
          onClick={toggleLogs}
          className="flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${logsOpen ? 'rotate-180' : ''}`} />
          {t('asrLogs')}
        </button>
        {logsOpen && (
          <pre className="mt-1.5 max-h-40 overflow-y-auto bg-zinc-100 dark:bg-[#151619] border border-black/10 dark:border-[#2d3038] rounded-lg p-2 text-[10px] leading-relaxed font-mono text-zinc-600 dark:text-[#abb0bc] whitespace-pre-wrap break-all">
            {logLines && logLines.length > 0 ? logLines.join('\n') : t('asrLogEmpty')}
          </pre>
        )}
      </div>

      <CardResetButton onClick={handleReset} t={t} />
    </div>
  );
};
