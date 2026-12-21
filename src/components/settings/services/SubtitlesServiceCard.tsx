import React, { useState } from 'react';
import { FileText, Check, Loader2, Download, FolderOpen } from 'lucide-react';
import type { SubtitleServiceStatus } from '../../../types/chat';
import { SubtitleServiceAPI } from '../../../services/api';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { DownloadProgressBanner } from '../DownloadProgressBanner';
import { getSubtitleModelDisplayName, type TranslateFn } from './shared';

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

  // 双端口：ASR（切句/识别）与翻译各一个；缺哪个就只写另一个，不补默认值
  const subtitlePort =
    subtitleStatus?.asrPort && subtitleStatus?.port
      ? `${subtitleStatus.asrPort}/${subtitleStatus.port}`
      : subtitleStatus?.port ?? subtitleStatus?.asrPort;

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
      {/* 头部：标题 + 引擎徽标 + 运行状态指示 */}
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2 pt-0.5">
          <FileText className="w-4 h-4 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('subtitleServiceTitle')}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-medium">
            {t('subtitleEngineTag')}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[subtitleCardState]}`}
            />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[subtitleCardState]}>
              {formatServiceStateText(subtitleCardState, t, subtitlePort)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {subtitleStatus?.downloadState?.active
              ? `${t('subtitleDetailDownloading')} (${subtitleStatus.downloadState.progressPercent.toFixed(1)}%)`
              : subtitleStatus?.loading
              ? `${t('subtitleDetailLoading')} (${Math.min(3, (subtitleStatus.loadingStage || 0) + 1)}/3)`
              : subtitleStatus?.running
              ? t('subtitleDetailActive')
              : subtitleStatus?.paused
              ? t('subtitleDetailPaused')
              : subtitleStatus?.allReady
              ? t('subtitleDetailStandby')
              : t('subtitleDetailMissing')}
          </span>
        </div>
      </div>

      {/* 功能定位与触发横幅 */}
      <div className="flex items-center justify-between gap-2 mb-3 px-2.5 py-2 rounded-lg bg-cyan-500/5 dark:bg-cyan-500/10 border border-cyan-500/20">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
            {t('subtitleServiceLifecycleTitle')}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
            {t('subtitleServiceLifecycleHint')}
          </div>
        </div>
        <span className="flex-shrink-0 px-2 py-1 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#202127] text-[10px] font-medium text-zinc-700 dark:text-zinc-200 whitespace-nowrap shadow-sm">
          {t('subtitleHotkeyTrigger')}
        </span>
      </div>

      {/* 内置运行环境 */}
      <div className="flex items-center justify-between gap-2 mb-3 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
              subtitleStatus?.runtimeReady !== false ? 'bg-emerald-500' : 'bg-red-500'
            }`}
          />
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
              {t('runtimeLabel')}
            </div>
            <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
              {t('subtitleRuntimeDesc')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {subtitleStatus?.runtimeReady !== false ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
              <Check className="w-3 h-3" />
              <span>{t('runtimeBundledReady')}</span>
            </span>
          ) : (
            <span className="text-[10px] text-red-500 font-medium">{t('runtimeMissing')}</span>
          )}
        </div>
      </div>

      {/* 两级流式模型完备状态清单 */}
      <div>
        <div className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-2">
          {t('subtitleModelsSectionTitle')}
        </div>
        <div className="space-y-1.5">
          {(
            [
              { key: 'asr' as const, label: t('subtitleModelStage1') },
              { key: 'segment' as const, label: t('subtitleModelStage2') },
              { key: 'translate' as const, label: t('subtitleModelStage3') },
            ]
          ).map((item) => {
            const m = subtitleStatus?.modelsStatus?.[item.key];
            const isReady = Boolean(m?.ready);
            const isDownloadingThis =
              Boolean(subtitleStatus?.downloadState?.active) &&
              subtitleStatus?.downloadState?.currentModelKey === item.key;

            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      isReady
                        ? 'bg-emerald-500'
                        : isDownloadingThis
                        ? 'bg-cyan-500 animate-pulse'
                        : 'bg-red-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                      {item.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
                      {m?.sizeDesc ?? '—'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {isReady ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                      <Check className="w-3 h-3" />
                      <span>{t('subtitleModelReady')}</span>
                    </span>
                  ) : isDownloadingThis ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 text-[10px] font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{t('subtitleStatusDownloading')}</span>
                    </span>
                  ) : (
                    <>
                      <span className="text-[10px] text-red-500 font-medium">
                        {t('subtitleModelMissing')}
                      </span>
                      {!subtitleStatus?.downloadState?.active && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDownload(item.key)}
                          className="px-2 py-0.5 rounded-md bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-[10px] font-medium transition-colors cursor-pointer"
                        >
                          {t('subtitleDownloadSingleBtn')}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 自动测速与实时下载进度面板 */}
      <DownloadProgressBanner
        state={subtitleStatus?.downloadState}
        accent="cyan"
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

      {/* 底部操作栏：一键自动测速下载缺失模型 + 打开模型目录 */}
      <div className="mt-3 flex items-center gap-2">
        {subtitleStatus && !subtitleStatus.modelsReady && !subtitleStatus.downloadState?.active && (
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDownload('all')}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 active:scale-[0.98] disabled:opacity-50 text-white text-xs font-medium transition-all shadow-sm cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('subtitleDownloadAllBtn')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => SubtitleServiceAPI.openModelsDir()}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>{t('subtitleOpenModelsDirBtn')}</span>
        </button>
      </div>
    </div>
  );
};
