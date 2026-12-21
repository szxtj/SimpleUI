import React, { useState, useEffect } from 'react';
import { FolderSearch, Check, Loader2 } from 'lucide-react';
import { FolderSearchServiceAPI, FolderSearchServiceStatus } from '../../../services/api';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import type { TranslateFn } from './shared';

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

  // 打开卡片时高频轮询：模型下载进度与加载状态都要实时反映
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
    : 'standby';

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2 pt-0.5">
          <FolderSearch className="w-4 h-4 text-sky-600 dark:text-sky-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('folderSearchWindowTitle')}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium">
            EmbeddingGemma-2 · int8
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`} />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[cardState]}>
              {formatServiceStateText(cardState, t)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {folderSearchStatus?.download?.active
              ? `${t('folderSearchModelDownloading')} (${folderSearchStatus.download.progressPercent.toFixed(0)}%)`
              : folderSearchStatus?.running
              ? t('statusReady')
              : folderSearchStatus?.model?.ready
              ? t('statusStandby')
              : t('statusOffline')}
          </span>
        </div>
      </div>

      <div className="mb-3 px-2.5 py-2 rounded-lg bg-sky-500/5 dark:bg-sky-500/10 border border-sky-500/20">
        <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
          {t('folderSearchCardDesc')}
        </div>
      </div>

      <div className="space-y-2 mb-3">
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-emerald-500" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {t('runtimeLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                {t('folderSearchRuntimeDesc')}
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium flex-shrink-0">
            <Check className="w-3 h-3" />
            <span>{t('runtimeBundledReady')}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                folderSearchStatus?.model?.ready
                  ? 'bg-emerald-500'
                  : folderSearchStatus?.download?.active
                  ? 'bg-sky-500 animate-pulse'
                  : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-800 dark:text-zinc-200 truncate">
                {folderSearchStatus?.model?.name ?? 'EmbeddingGemma-2'}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
                {folderSearchStatus?.model?.sizeDesc ?? '—'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {folderSearchStatus?.model?.ready ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                <Check className="w-3 h-3" />
                <span>{t('statusReady')}</span>
              </span>
            ) : folderSearchStatus?.download?.active ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[10px] font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{folderSearchStatus.download.progressPercent.toFixed(0)}%</span>
              </span>
            ) : (
              <>
                <span className="text-[10px] text-red-500 font-medium">{t('statusOffline')}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDownload}
                  className="px-2 py-0.5 rounded-md bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-[10px] font-medium transition-colors cursor-pointer"
                >
                  {t('folderSearchModelDownload')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {folderSearchStatus?.download?.active && (
        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-200"
            style={{ width: `${Math.max(3, Math.min(100, folderSearchStatus.download.progressPercent || 0))}%` }}
          />
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={handleOpenWindow}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 cursor-pointer"
        >
          <FolderSearch className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>{t('folderSearchOpenWindow')}</span>
        </button>
      </div>
    </div>
  );
};
