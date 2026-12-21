import React, { useState, useEffect, useRef } from 'react';
import { ScanText, Download } from 'lucide-react';
import type { OcrServiceStatus, OcrConfig } from '../../../types/chat';
import { OcrServiceAPI } from '../../../services/api';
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
  IdleTimeoutSelector,
  type TranslateFn,
} from './shared';

const ACCENT = 'violet' as const;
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
  const palette = SERVICE_ACCENTS[ACCENT];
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
  }, [isOpen, ocrStatus]);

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
    <ServiceCard>
      <ServiceCardHeader
        icon={<ScanText className="w-4 h-4" />}
        title={t('ocrServiceTitle')}
        tag={t('ocrEngineTag')}
        accent={ACCENT}
        state={cardState}
        stateText={formatServiceStateText(cardState, t, ocrStatus?.port)}
        sublabel={
          ocrStatus?.download?.active
            ? `${t('ocrDetailDownloading')} (${ocrStatus.download.progressPercent.toFixed(1)}%)`
            : ocrStatus?.status === 'loading'
            ? t('ocrDetailLoading')
            : ocrStatus?.running
            ? t('ocrDetailActive')
            : ocrStatus?.model?.ready
            ? t('ocrDetailStandby')
            : t('ocrDetailMissing')
        }
      />

      <ServiceBanner
        accent={ACCENT}
        title={t('ocrServiceLifecycleTitle')}
        description={t('ocrServiceLifecycleHint')}
      />

      <div className="space-y-2">
        <ServiceAssetRow
          accent={ACCENT}
          title={t('runtimeLabel')}
          subtitle={t('ocrRuntimeDesc')}
          ready={ocrStatus?.runtimeReady !== false}
          readyLabel={t('runtimeBundledReady')}
          missingLabel={t('runtimeMissing')}
        />
        <ServiceAssetRow
          accent={ACCENT}
          title={t('ocrModelLabel')}
          subtitle={ocrStatus?.model?.sizeDesc ?? '—'}
          ready={Boolean(ocrStatus?.model?.ready)}
          loading={Boolean(ocrStatus?.download?.active)}
          readyLabel={t('ocrModelReady')}
          loadingLabel={t('ocrDownloading')}
          missingLabel={t('ocrModelMissing')}
          downloadLabel={t('ocrDownloadBtn')}
          onDownload={ocrStatus && !ocrStatus.download?.active ? handleDownload : undefined}
          busy={busy || Boolean(ocrStatus?.download?.active)}
          t={t}
          onUninstall={async () => {
            setBusy(true);
            try {
              const res = await OcrServiceAPI.deleteModel();
              if (!res.ok) showMsg({ text: t('modelUninstallFailed'), isError: true });
              await onRefresh();
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>

      <DownloadProgressBanner
        state={ocrStatus?.download}
        accent={ACCENT}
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">{t('ocrTaskLabel')}</span>
          <select
            value={form.task ?? ocrStatus?.config?.task ?? 'ocr'}
            onChange={(e) => setForm((prev) => ({ ...prev, task: e.target.value as OcrConfig['task'] }))}
            disabled={busy || applying}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:outline-none ${palette.focus}`}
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
            className={`px-2.5 py-1.5 rounded-lg text-[11px] bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:outline-none ${palette.focus}`}
          >
            <option value="balanced">{t('ocrResBalanced')}</option>
            <option value="high">{t('ocrResHigh')}</option>
            <option value="max">{t('ocrResMax')}</option>
          </select>
        </div>
        <IdleTimeoutSelector
          accent={ACCENT}
          value={form.idleUnloadMin ?? ocrStatus?.config?.idleUnloadMin ?? 30}
          onChange={(min) => setForm((prev) => ({ ...prev, idleUnloadMin: min }))}
          disabled={busy || applying}
          t={t}
        />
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
        {applying ? t('ocrApplying') : t('ocrApplyBtn')}
      </ServicePrimaryButton>

      <ServiceFooterBar
        onReset={handleReset}
        onOpenModelsDir={() => OcrServiceAPI.openModelsDir()}
        openModelsDirLabel={t('ocrOpenModelsDirBtn')}
        extraRight={
          ocrStatus && !ocrStatus.model?.ready && !ocrStatus.download?.active ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDownload}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${palette.btn}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('ocrDownloadAllBtn')}</span>
            </button>
          ) : undefined
        }
        t={t}
      />
    </ServiceCard>
  );
};
