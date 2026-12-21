import React, { useState, useEffect, useRef } from 'react';
import { ScanText, Check, Loader2, Download, FolderOpen } from 'lucide-react';
import type { OcrServiceStatus, OcrConfig } from '../../../types/chat';
import { OcrServiceAPI } from '../../../services/api';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { DownloadProgressBanner } from '../DownloadProgressBanner';
import { CardResetButton, IdleTimeoutSelector, type TranslateFn } from './shared';

const OCR_CARD_DEFAULTS: {
  task: OcrConfig['task'];
  resolution: OcrConfig['resolution'];
  idleUnloadMin: number;
} = {
  task: 'ocr',
  resolution: 'high',
  idleUnloadMin: 30,
};

interface OcrServiceCardProps {
  status: OcrServiceStatus | null;
  isOpen: boolean;
  onRefresh: () => Promise<OcrServiceStatus | null>;
  t: TranslateFn;
}

export const OcrServiceCard: React.FC<OcrServiceCardProps> = ({
  status: ocrStatus,
  isOpen,
  onRefresh,
  t,
}) => {
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{
    task?: OcrConfig['task'];
    resolution?: OcrConfig['resolution'];
    idleUnloadMin?: number;
  }>({});
  const [applying, setApplying] = useState(false);
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      syncedRef.current = false;
      return;
    }
    if (!syncedRef.current && ocrStatus?.config) {
      syncedRef.current = true;
      setForm({
        task: ocrStatus.config.task || OCR_CARD_DEFAULTS.task,
        resolution: ocrStatus.config.resolution || OCR_CARD_DEFAULTS.resolution,
        idleUnloadMin: ocrStatus.config.idleUnloadMin ?? OCR_CARD_DEFAULTS.idleUnloadMin,
      });
    }
  }, [isOpen, ocrStatus?.config]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setMsg(next);
    msgTimerRef.current = window.setTimeout(() => setMsg(null), 3500);
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      await OcrServiceAPI.startDownload();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCancelDownload = async () => {
    setBusy(true);
    try {
      await OcrServiceAPI.cancelDownload();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async () => {
    setApplying(true);
    setMsg(null);
    try {
      const res = await OcrServiceAPI.updateConfig(form);
      if (res.ok) {
        showMsg({ text: t('ocrApplySaved'), isError: false });
        await onRefresh();
      } else {
        showMsg({ text: t('ocrActionFailed'), isError: true });
      }
    } catch {
      showMsg({ text: t('ocrActionFailed'), isError: true });
    } finally {
      setApplying(false);
    }
  };

  const handleReset = () => {
    setForm({ ...OCR_CARD_DEFAULTS });
    setMsg(null);
  };

  const cardState = ocrStatus
    ? deriveServiceState({
        status: ocrStatus.status,
        running: ocrStatus.running,
        loaded: ocrStatus.model?.ready,
      })
    : 'offline';

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2 pt-0.5">
          <ScanText className="w-4 h-4 text-violet-600 dark:text-violet-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('ocrServiceTitle')}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-violet-500/10 text-violet-600 dark:text-violet-400 font-medium">
            {t('ocrEngineTag')}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`} />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[cardState]}>
              {formatServiceStateText(cardState, t, ocrStatus?.port)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {ocrStatus?.download?.active
              ? `${t('ocrDetailDownloading')} (${ocrStatus.download.progressPercent.toFixed(1)}%)`
              : ocrStatus?.status === 'loading'
              ? t('ocrDetailLoading')
              : ocrStatus?.running
              ? t('ocrDetailActive')
              : ocrStatus?.model?.ready
              ? t('ocrDetailStandby')
              : t('ocrDetailMissing')}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 mb-3 px-2.5 py-2 rounded-lg bg-violet-500/5 dark:bg-violet-500/10 border border-violet-500/20">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
            {t('ocrServiceLifecycleTitle')}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
            {t('ocrServiceLifecycleHint')}
          </div>
        </div>
        <kbd className="flex-shrink-0 px-2 py-1 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#202127] text-[10px] font-mono text-zinc-700 dark:text-zinc-200 whitespace-nowrap shadow-sm">
          {t('ocrHotkeyTrigger')}
        </kbd>
      </div>

      <div className="space-y-2 mb-3">
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${ocrStatus?.runtimeReady !== false ? 'bg-emerald-500' : 'bg-red-500'}`} />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {t('runtimeLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                {t('ocrRuntimeDesc')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {ocrStatus?.runtimeReady !== false ? (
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
                ocrStatus?.model?.ready
                  ? 'bg-emerald-500'
                  : ocrStatus?.download?.active
                  ? 'bg-violet-500 animate-pulse'
                  : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 truncate">
                {t('ocrModelLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
                {ocrStatus?.model?.sizeDesc ?? '—'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {ocrStatus?.model?.ready ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                <Check className="w-3 h-3" />
                <span>{t('ocrModelReady')}</span>
              </span>
            ) : ocrStatus?.download?.active ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400 text-[10px] font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{t('ocrDownloading')}</span>
              </span>
            ) : (
              <>
                <span className="text-[10px] text-red-500 font-medium">{t('ocrModelMissing')}</span>
                {ocrStatus && !ocrStatus.download?.active && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDownload}
                    className="px-2 py-0.5 rounded-md bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-[10px] font-medium transition-colors cursor-pointer"
                  >
                    {t('ocrDownloadBtn')}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <DownloadProgressBanner
        state={ocrStatus?.download}
        accent="violet"
        busy={busy}
        onCancel={handleCancelDownload}
        t={t}
        probingText={t('ocrProbingSource')}
        cleaningText={t('ocrCleaningCache')}
        activeTitle={ocrStatus?.download?.currentFile || t('ocrModelLabel')}
        cancelText={t('ocrCancelDownloadBtn')}
        selectedSourceLabel={t('ocrSelectedSourceLabel')}
        completedText={t('ocrDownloadCompleted')}
        cancelledText={t('ocrDownloadCancelled')}
      />

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">{t('ocrTaskLabel')}</span>
          <select
            value={form.task ?? ocrStatus?.config?.task ?? 'ocr'}
            onChange={(e) => setForm((prev) => ({ ...prev, task: e.target.value as OcrConfig['task'] }))}
            disabled={busy || applying}
            className="px-2 py-1.5 rounded-lg text-[11px] bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:border-violet-500 focus:outline-none"
          >
            <option value="ocr">{t('ocrTaskDoc')}</option>
            <option value="table">{t('ocrTaskTable')}</option>
            <option value="formula">{t('ocrTaskFormula')}</option>
            <option value="chart">{t('ocrTaskChart')}</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">{t('ocrResolutionLabel')}</span>
          <select
            value={form.resolution ?? ocrStatus?.config?.resolution ?? 'high'}
            onChange={(e) => setForm((prev) => ({ ...prev, resolution: e.target.value as OcrConfig['resolution'] }))}
            disabled={busy || applying}
            className="px-2 py-1.5 rounded-lg text-[11px] bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:border-violet-500 focus:outline-none"
          >
            <option value="balanced">{t('ocrResBalanced')}</option>
            <option value="high">{t('ocrResHigh')}</option>
            <option value="max">{t('ocrResMax')}</option>
          </select>
        </div>
        <IdleTimeoutSelector
          value={form.idleUnloadMin ?? ocrStatus?.config?.idleUnloadMin ?? 30}
          onChange={(min) => setForm((prev) => ({ ...prev, idleUnloadMin: min }))}
          disabled={busy || applying}
          t={t}
        />
      </div>

      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          disabled={busy || applying}
          onClick={handleApply}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-violet-600 hover:bg-violet-500 active:scale-[0.98] disabled:opacity-50 text-white font-medium shadow-sm transition-all cursor-pointer"
        >
          {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{applying ? t('ocrApplying') : t('ocrApplyBtn')}</span>
        </button>
        {msg && (
          <span className={`text-xs ${msg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {msg.text}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        {ocrStatus && !ocrStatus.model?.ready && !ocrStatus.download?.active && (
          <button
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 active:scale-[0.98] disabled:opacity-50 text-white text-xs font-medium transition-all shadow-sm cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('ocrDownloadAllBtn')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => OcrServiceAPI.openModelsDir()}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>{t('ocrOpenModelsDirBtn')}</span>
        </button>
      </div>

      <CardResetButton onClick={handleReset} t={t} />
    </div>
  );
};
