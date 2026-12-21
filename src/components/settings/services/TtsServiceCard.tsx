import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Check, Loader2, Download, FolderOpen } from 'lucide-react';
import type { TtsServiceStatus } from '../../../types/chat';
import { TtsServiceAPI } from '../../../services/api';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { DownloadProgressBanner } from '../DownloadProgressBanner';
import { CardResetButton, type TranslateFn } from './shared';

const TTS_CARD_DEFAULTS = {
  voice: 'serena',
  temperature: 0.85,
  top_p: 0.95,
  top_k: 50,
  repetitionPenalty: 1.05,
  maxTokens: 1024,
};

type TtsFormShape = Partial<typeof TTS_CARD_DEFAULTS>;
type TtsParamKey = 'temperature' | 'top_p' | 'top_k' | 'repetitionPenalty' | 'maxTokens';

const TTS_PARAM_FIELDS: Array<{
  key: TtsParamKey;
  labelKey: 'ttsTemperature' | 'ttsTopP' | 'ttsTopK' | 'ttsRepPenalty' | 'ttsMaxTokens';
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'temperature', labelKey: 'ttsTemperature', min: 0.1, max: 2, step: 0.05 },
  { key: 'top_p', labelKey: 'ttsTopP', min: 0.05, max: 1, step: 0.05 },
  { key: 'top_k', labelKey: 'ttsTopK', min: 1, max: 200, step: 1 },
  { key: 'repetitionPenalty', labelKey: 'ttsRepPenalty', min: 1, max: 1.5, step: 0.01 },
  { key: 'maxTokens', labelKey: 'ttsMaxTokens', min: 128, max: 4096, step: 64 },
];

interface TtsServiceCardProps {
  status: TtsServiceStatus | null;
  isOpen: boolean;
  onRefresh: () => Promise<TtsServiceStatus | null>;
  t: TranslateFn;
}

export const TtsServiceCard: React.FC<TtsServiceCardProps> = ({
  status: ttsStatus,
  isOpen,
  onRefresh,
  t,
}) => {
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<TtsFormShape>({});
  const [applying, setApplying] = useState(false);
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      syncedRef.current = false;
      return;
    }
    if (!syncedRef.current && ttsStatus?.config) {
      syncedRef.current = true;
      setForm({
        voice: ttsStatus.config.voice || TTS_CARD_DEFAULTS.voice,
        temperature: ttsStatus.config.temperature ?? TTS_CARD_DEFAULTS.temperature,
        top_p: ttsStatus.config.top_p ?? TTS_CARD_DEFAULTS.top_p,
        top_k: ttsStatus.config.top_k ?? TTS_CARD_DEFAULTS.top_k,
        repetitionPenalty: ttsStatus.config.repetitionPenalty ?? TTS_CARD_DEFAULTS.repetitionPenalty,
        maxTokens: ttsStatus.config.maxTokens ?? TTS_CARD_DEFAULTS.maxTokens,
      });
    }
  }, [isOpen, ttsStatus?.config]);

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
      await TtsServiceAPI.startDownload();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCancelDownload = async () => {
    setBusy(true);
    try {
      await TtsServiceAPI.cancelDownload();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async () => {
    setApplying(true);
    setMsg(null);
    try {
      const res = await TtsServiceAPI.updateConfig(form);
      if (res.ok) {
        showMsg({ text: t('ttsApplySaved'), isError: false });
        await onRefresh();
      } else {
        showMsg({ text: t('ttsActionFailed'), isError: true });
      }
    } catch {
      showMsg({ text: t('ttsActionFailed'), isError: true });
    } finally {
      setApplying(false);
    }
  };

  const handleReset = () => {
    setForm({ ...TTS_CARD_DEFAULTS });
    setMsg(null);
  };

  const cardState = ttsStatus
    ? deriveServiceState({
        status: ttsStatus.status,
        running: ttsStatus.running,
        loaded: ttsStatus.model?.ready,
      })
    : 'offline';

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2 pt-0.5">
          <Volume2 className="w-4 h-4 text-sky-600 dark:text-sky-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('ttsServiceTitle')}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium">
            {t('ttsEngineTag')}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`} />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[cardState]}>
              {formatServiceStateText(cardState, t, ttsStatus?.port)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {ttsStatus?.download?.active
              ? `${t('ttsDetailDownloading')} (${ttsStatus.download.progressPercent.toFixed(1)}%)`
              : ttsStatus?.status === 'loading'
              ? t('ttsDetailLoading')
              : ttsStatus?.running
              ? t('ttsDetailActive')
              : ttsStatus?.model?.ready
              ? t('ttsDetailStandby')
              : t('ttsDetailMissing')}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 mb-3 px-2.5 py-2 rounded-lg bg-sky-500/5 dark:bg-sky-500/10 border border-sky-500/20">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
            {t('ttsServiceLifecycleTitle')}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
            {t('ttsServiceLifecycleHint')}
          </div>
        </div>
        <span className="flex-shrink-0 px-2 py-1 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#202127] text-[10px] font-medium text-zinc-700 dark:text-zinc-200 whitespace-nowrap shadow-sm">
          {t('ttsHotkeyTrigger')}
        </span>
      </div>

      <div className="space-y-2 mb-3">
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${ttsStatus?.runtimeReady !== false ? 'bg-emerald-500' : 'bg-red-500'}`} />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {t('runtimeLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                {t('ttsRuntimeDesc')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {ttsStatus?.runtimeReady !== false ? (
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
                ttsStatus?.model?.ready
                  ? 'bg-emerald-500'
                  : ttsStatus?.download?.active
                  ? 'bg-sky-500 animate-pulse'
                  : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {t('ttsModelLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
                {ttsStatus?.model?.sizeDesc ?? '—'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {ttsStatus?.model?.ready ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                <Check className="w-3 h-3" />
                <span>{t('ttsModelReady')}</span>
              </span>
            ) : ttsStatus?.download?.active ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[10px] font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{t('ttsDownloading')}</span>
              </span>
            ) : (
              <>
                <span className="text-[10px] text-red-500 font-medium">{t('ttsModelMissing')}</span>
                {ttsStatus && !ttsStatus.download?.active && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDownload}
                    className="px-2 py-0.5 rounded-md bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-[10px] font-medium transition-colors cursor-pointer"
                  >
                    {t('ttsDownloadBtn')}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <DownloadProgressBanner
        state={ttsStatus?.download}
        accent="sky"
        busy={busy}
        onCancel={handleCancelDownload}
        t={t}
        probingText={t('ttsProbingSource')}
        cleaningText={t('ttsCleaningCache')}
        activeTitle={ttsStatus?.download?.currentFile || t('ttsModelLabel')}
        cancelText={t('ttsCancelDownloadBtn')}
        selectedSourceLabel={t('ttsSelectedSourceLabel')}
        completedText={t('ttsDownloadCompleted')}
        cancelledText={t('ttsDownloadCancelled')}
      />

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">{t('ttsVoiceLabel')}</span>
          <select
            value={form.voice ?? ttsStatus?.config?.voice ?? 'serena'}
            onChange={(e) => setForm((prev) => ({ ...prev, voice: e.target.value }))}
            disabled={busy || applying}
            className="px-2 py-1.5 rounded-lg text-[11px] bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:border-sky-500 focus:outline-none"
          >
            {(ttsStatus?.voices || ['serena']).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1 justify-end">
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">
            {t('ttsSamplingTitle')}
          </span>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 leading-snug">
            {t('ttsSamplingHint')}
          </span>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        {TTS_PARAM_FIELDS.map((field) => {
          const current = form[field.key] ?? ttsStatus?.config?.[field.key] ?? TTS_CARD_DEFAULTS[field.key];
          return (
            <label key={field.key} className="flex flex-col gap-1">
              <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium truncate" title={t(field.labelKey)}>
                {t(field.labelKey)}
              </span>
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step}
                value={current}
                disabled={busy || applying}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (!Number.isFinite(raw)) return;
                  const clamped = Math.min(field.max, Math.max(field.min, raw));
                  setForm((prev) => ({ ...prev, [field.key]: clamped }));
                }}
                className="w-full px-2 py-1.5 rounded-lg text-[11px] font-mono bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 focus:border-sky-500 focus:outline-none"
              />
            </label>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          disabled={busy || applying}
          onClick={handleApply}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-sky-600 hover:bg-sky-500 active:scale-[0.98] disabled:opacity-50 text-white font-medium shadow-sm transition-all cursor-pointer"
        >
          {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{applying ? t('ttsApplying') : t('ttsApplyBtn')}</span>
        </button>
        {msg && (
          <span className={`text-xs ${msg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {msg.text}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        {ttsStatus && !ttsStatus.model?.ready && !ttsStatus.download?.active && (
          <button
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 active:scale-[0.98] disabled:opacity-50 text-white text-xs font-medium transition-all shadow-sm cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('ttsDownloadAllBtn')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => TtsServiceAPI.openModelsDir()}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>{t('ttsOpenModelsDirBtn')}</span>
        </button>
      </div>

      <CardResetButton onClick={handleReset} t={t} />
    </div>
  );
};
