import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Download } from 'lucide-react';
import type { TtsServiceStatus } from '../../../types/chat';
import { TtsServiceAPI } from '../../../services/api';
import {
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { DownloadProgressBanner } from '../DownloadProgressBanner';
import {
  SERVICE_ACCENTS,
  ServiceCard,
  ServiceCardHeader,
  ServiceBanner,
  ServiceAssetRow,
  ServicePrimaryButton,
  ServiceFooterBar,
  ServiceAdvancedDrawer,
  type TranslateFn,
} from './shared';

const ACCENT = 'sky' as const;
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
  const palette = SERVICE_ACCENTS[ACCENT];
  const [busy, setBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
  }, [isOpen, ttsStatus]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setMsg(next);
    msgTimerRef.current = window.setTimeout(() => setMsg(null), next.isError ? 5000 : 3500);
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
    <ServiceCard>
      <ServiceCardHeader
        icon={<Volume2 className="w-4 h-4" />}
        title={t('ttsServiceTitle')}
        tag={t('ttsEngineTag')}
        accent={ACCENT}
        state={cardState}
        stateText={formatServiceStateText(cardState, t, ttsStatus?.port)}
        sublabel={
          ttsStatus?.download?.active
            ? `${t('ttsDetailDownloading')} (${ttsStatus.download.progressPercent.toFixed(1)}%)`
            : ttsStatus?.status === 'loading'
            ? t('ttsDetailLoading')
            : ttsStatus?.running
            ? t('ttsDetailActive')
            : ttsStatus?.model?.ready
            ? t('ttsDetailStandby')
            : t('ttsDetailMissing')
        }
      />

      <ServiceBanner
        accent={ACCENT}
        title={t('ttsServiceLifecycleTitle')}
        description={t('ttsServiceLifecycleHint')}
      />

      <div className="space-y-2">
        <ServiceAssetRow
          accent={ACCENT}
          title={t('runtimeLabel')}
          subtitle={t('ttsRuntimeDesc')}
          ready={ttsStatus?.runtimeReady !== false}
          readyLabel={t('runtimeBundledReady')}
          missingLabel={t('runtimeMissing')}
        />
        <ServiceAssetRow
          accent={ACCENT}
          title={t('ttsModelLabel')}
          subtitle={ttsStatus?.model?.sizeDesc ?? '—'}
          ready={Boolean(ttsStatus?.model?.ready)}
          loading={Boolean(ttsStatus?.download?.active)}
          readyLabel={t('ttsModelReady')}
          loadingLabel={t('ttsDownloading')}
          missingLabel={t('ttsModelMissing')}
          downloadLabel={t('ttsDownloadBtn')}
          onDownload={ttsStatus && !ttsStatus.download?.active ? handleDownload : undefined}
          busy={busy || Boolean(ttsStatus?.download?.active)}
          t={t}
          onUninstall={async () => {
            setBusy(true);
            try {
              const res = await TtsServiceAPI.deleteModel();
              if (!res.ok) showMsg({ text: t('modelUninstallFailed'), isError: true });
              await onRefresh();
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>

      <DownloadProgressBanner
        state={ttsStatus?.download}
        accent={ACCENT}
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

      <div>
        <label className="block text-[11px] text-zinc-600 dark:text-zinc-400 font-medium mb-1.5">
          {t('ttsVoiceLabel')}
        </label>
        <select
          value={form.voice ?? ttsStatus?.config?.voice ?? 'serena'}
          onChange={(e) => setForm((prev) => ({ ...prev, voice: e.target.value }))}
          disabled={busy || applying}
          className={`w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:outline-none ${palette.focus}`}
        >
          {(ttsStatus?.voices || ['serena']).map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {msg && (
        <div className={`text-[11px] ${msg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400 font-medium'}`}>
          {msg.text}
        </div>
      )}

      <ServicePrimaryButton
        accent={ACCENT}
        disabled={busy}
        loading={applying}
        onClick={handleApply}
      >
        {applying ? t('ttsApplying') : t('ttsApplyBtn')}
      </ServicePrimaryButton>

      <ServiceFooterBar
        onReset={handleReset}
        onOpenModelsDir={() => TtsServiceAPI.openModelsDir()}
        openModelsDirLabel={t('ttsOpenModelsDirBtn')}
        extraRight={
          ttsStatus && !ttsStatus.model?.ready && !ttsStatus.download?.active ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDownload}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${palette.btn}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('ttsDownloadAllBtn')}</span>
            </button>
          ) : undefined
        }
        t={t}
      />

      <ServiceAdvancedDrawer
        open={advancedOpen}
        onToggle={() => setAdvancedOpen((v) => !v)}
        title={t('ttsSamplingTitle')}
        t={t}
      >
        <p className="text-[10px] text-zinc-400 dark:text-zinc-500 leading-snug">
          {t('ttsSamplingHint')}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                  className={`w-full px-2 py-1.5 rounded-lg text-[11px] font-mono bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 focus:outline-none ${palette.focus}`}
                />
              </label>
            );
          })}
        </div>
      </ServiceAdvancedDrawer>
    </ServiceCard>
  );
};
