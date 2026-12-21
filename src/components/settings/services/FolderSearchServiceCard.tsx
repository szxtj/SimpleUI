import React, { useState, useEffect } from 'react';
import { FolderSearch } from 'lucide-react';
import { FolderSearchServiceAPI, FolderSearchServiceStatus } from '../../../services/api';
import {
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import {
  ServiceCard,
  ServiceCardHeader,
  ServiceBanner,
  ServiceAssetRow,
  ServiceFooterBar,
  ServiceSecondaryButton,
  type TranslateFn,
} from './shared';

const ACCENT = 'sky' as const;

interface FolderSearchServiceCardProps {
  status: FolderSearchServiceStatus | null;
  active: boolean;
  onRefresh: () => Promise<FolderSearchServiceStatus | null>;
  t: TranslateFn;
}

export const FolderSearchServiceCard: React.FC<FolderSearchServiceCardProps> = ({
  status: folderSearchStatus,
  active,
  onRefresh,
  t,
}) => {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!active) return;
    onRefresh();
    const id = setInterval(onRefresh, 1500);
    return () => clearInterval(id);
  }, [active, onRefresh]);

  const handleDownload = async () => {
    setBusy(true);
    try {
      await FolderSearchServiceAPI.prepare();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleOpenWindow = () => {
    const bridge = (window as { webkit?: { messageHandlers?: { openFolderSearch?: { postMessage: (m: unknown) => void } } } }).webkit?.messageHandlers?.openFolderSearch;
    if (bridge) bridge.postMessage({});
    else window.location.hash = '#/folder_search';
  };

  const cardState = folderSearchStatus
    ? deriveServiceState({
        status: folderSearchStatus.status,
        running: folderSearchStatus.running,
        loaded: Boolean(folderSearchStatus.model?.ready),
      })
    : 'offline';

  return (
    <ServiceCard>
      <ServiceCardHeader
        icon={<FolderSearch className="w-4 h-4" />}
        title={t('folderSearchWindowTitle')}
        tag="EmbeddingGemma-2 · int8"
        accent={ACCENT}
        state={cardState}
        stateText={formatServiceStateText(cardState, t)}
        sublabel={
          folderSearchStatus?.download?.active
            ? `${t('folderSearchModelDownloading')} (${folderSearchStatus.download.progressPercent.toFixed(0)}%)`
            : folderSearchStatus?.running
            ? t('statusReady')
            : folderSearchStatus?.model?.ready
            ? t('statusStandby')
            : t('statusOffline')
        }
      />

      <ServiceBanner accent={ACCENT} title={t('folderSearchCardDesc')} />

      <div className="space-y-2">
        <ServiceAssetRow
          accent={ACCENT}
          title={t('runtimeLabel')}
          subtitle={t('folderSearchRuntimeDesc')}
          ready={folderSearchStatus?.runtimeReady !== false}
          readyLabel={t('runtimeBundledReady')}
          missingLabel={t('runtimeMissing')}
        />
        <ServiceAssetRow
          accent={ACCENT}
          title={folderSearchStatus?.model?.name ?? 'EmbeddingGemma-2'}
          subtitle={folderSearchStatus?.model?.sizeDesc ?? '—'}
          ready={Boolean(folderSearchStatus?.model?.ready)}
          loading={Boolean(folderSearchStatus?.download?.active)}
          readyLabel={t('statusReady')}
          loadingLabel={`${(folderSearchStatus?.download?.progressPercent ?? 0).toFixed(0)}%`}
          missingLabel={t('statusOffline')}
          downloadLabel={t('folderSearchModelDownload')}
          onDownload={handleDownload}
          busy={busy || Boolean(folderSearchStatus?.download?.active)}
          t={t}
          onUninstall={async () => {
            setBusy(true);
            try {
              await FolderSearchServiceAPI.deleteModel();
              await onRefresh();
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>

      {folderSearchStatus?.download?.active && (
        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-200"
            style={{ width: `${Math.max(3, Math.min(100, folderSearchStatus.download.progressPercent || 0))}%` }}
          />
        </div>
      )}

      <ServiceFooterBar
        onOpenModelsDir={() => FolderSearchServiceAPI.openModelsDir()}
        extraRight={
          <ServiceSecondaryButton
            onClick={handleOpenWindow}
            icon={<FolderSearch className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />}
          >
            {t('folderSearchOpenWindow')}
          </ServiceSecondaryButton>
        }
        t={t}
      />
    </ServiceCard>
  );
};
