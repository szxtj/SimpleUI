import React, { useState } from 'react';
import { FileText, Download } from 'lucide-react';
import type { SubtitleServiceStatus } from '../../../types/chat';
import { SubtitleServiceAPI } from '../../../services/api';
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
  ServiceFooterBar,
  getSubtitleModelDisplayName,
  type TranslateFn,
} from './shared';

const ACCENT = 'cyan' as const;

interface SubtitlesServiceCardProps {
  status: SubtitleServiceStatus | null;
  onRefresh: () => Promise<SubtitleServiceStatus | null>;
  t: TranslateFn;
}

export const SubtitlesServiceCard: React.FC<SubtitlesServiceCardProps> = ({
  status: subtitleStatus,
  onRefresh,
  t,
}) => {
  const palette = SERVICE_ACCENTS[ACCENT];
  const [busy, setBusy] = useState(false);

  const handleDownload = async (model: 'all' | 'asr' | 'translate' | 'segment' = 'all') => {
    setBusy(true);
    try {
      await SubtitleServiceAPI.startDownload(model);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCancelDownload = async () => {
    setBusy(true);
    try {
      await SubtitleServiceAPI.cancelDownload();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const subtitleCardState = subtitleStatus
    ? deriveServiceState({
        running: subtitleStatus.running,
        loading: subtitleStatus.loading,
        loaded: subtitleStatus.allReady,
        paused: subtitleStatus.paused,
      })
    : 'offline';

  const subtitlePort =
    subtitleStatus?.asrPort && subtitleStatus?.port
      ? `${subtitleStatus.asrPort}/${subtitleStatus.port}`
      : subtitleStatus?.port ?? subtitleStatus?.asrPort;

  const stages = [
    { key: 'asr' as const, label: t('subtitleModelStage1'), shared: true },
    { key: 'segment' as const, label: t('subtitleModelStage2'), shared: false },
    { key: 'translate' as const, label: t('subtitleModelStage3'), shared: true },
  ];

  return (
    <ServiceCard>
      <ServiceCardHeader
        icon={<FileText className="w-4 h-4" />}
        title={t('subtitleServiceTitle')}
        tag={t('subtitleEngineTag')}
        accent={ACCENT}
        state={subtitleCardState}
        stateText={formatServiceStateText(subtitleCardState, t, subtitlePort)}
        sublabel={
          subtitleStatus?.downloadState?.active
            ? `${t('subtitleDetailDownloading')} (${subtitleStatus.downloadState.progressPercent.toFixed(1)}%)`
            : subtitleStatus?.loading
            ? `${t('subtitleDetailLoading')} (${Math.min(3, (subtitleStatus.loadingStage || 0) + 1)}/3)`
            : subtitleStatus?.running
            ? t('subtitleDetailActive')
            : subtitleStatus?.paused
            ? t('subtitleDetailPaused')
            : subtitleStatus?.allReady
            ? t('subtitleDetailStandby')
            : t('subtitleDetailMissing')
        }
      />

      <ServiceBanner
        accent={ACCENT}
        title={t('subtitleServiceLifecycleTitle')}
        description={t('subtitleServiceLifecycleHint')}
        hotkey={t('subtitleHotkeyTrigger')}
      />

      <ServiceAssetRow
        accent={ACCENT}
        title={t('runtimeLabel')}
        subtitle={t('subtitleRuntimeDesc')}
        ready={subtitleStatus?.runtimeReady !== false}
        readyLabel={t('runtimeBundledReady')}
        missingLabel={t('runtimeMissing')}
      />

      <div className="space-y-2">
        <div className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
          {t('subtitleModelsSectionTitle')}
        </div>
        {stages.map((item) => {
          const m = subtitleStatus?.modelsStatus?.[item.key];
          const isDownloadingThis =
            Boolean(subtitleStatus?.downloadState?.active) &&
            subtitleStatus?.downloadState?.currentModelKey === item.key;

          return (
            <ServiceAssetRow
              key={item.key}
              accent={ACCENT}
              title={item.label}
              subtitle={m?.sizeDesc ?? '—'}
              ready={Boolean(m?.ready)}
              loading={isDownloadingThis}
              readyLabel={t('subtitleModelReady')}
              loadingLabel={t('subtitleStatusDownloading')}
              missingLabel={t('subtitleModelMissing')}
              downloadLabel={t('subtitleDownloadSingleBtn')}
              onDownload={!subtitleStatus?.downloadState?.active ? () => handleDownload(item.key) : undefined}
              uninstallShared={item.shared}
              busy={busy || Boolean(subtitleStatus?.downloadState?.active)}
              t={t}
              onUninstall={async () => {
                setBusy(true);
                try {
                  await SubtitleServiceAPI.deleteModel(item.key);
                  await onRefresh();
                } finally {
                  setBusy(false);
                }
              }}
            />
          );
        })}
      </div>

      <DownloadProgressBanner
        state={subtitleStatus?.downloadState}
        accent={ACCENT}
        busy={busy}
        onCancel={handleCancelDownload}
        t={t}
        probingText={t('subtitleProbingSource')}
        cleaningText={t('subtitleCleaningCache')}
        activeTitle={
          subtitleStatus?.downloadState?.currentFile ||
          getSubtitleModelDisplayName(
            subtitleStatus?.downloadState?.currentModelKey,
            subtitleStatus?.downloadState?.currentModelName,
            t
          )
        }
        cancelText={t('subtitleCancelDownloadBtn')}
        selectedSourceLabel={t('subtitleSelectedSourceLabel')}
        completedText={t('translateDownloadCompleted')}
        cancelledText={t('subtitleDownloadCancelled')}
      />

      <ServiceFooterBar
        onOpenModelsDir={() => SubtitleServiceAPI.openModelsDir()}
        openModelsDirLabel={t('subtitleOpenModelsDirBtn')}
        extraRight={
          subtitleStatus && !subtitleStatus.modelsReady && !subtitleStatus.downloadState?.active ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDownload('all')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${palette.btn}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('subtitleDownloadAllBtn')}</span>
            </button>
          ) : undefined
        }
        t={t}
      />
    </ServiceCard>
  );
};
