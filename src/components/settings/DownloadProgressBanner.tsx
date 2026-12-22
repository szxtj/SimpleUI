import React from 'react';
import { Loader2 } from 'lucide-react';
import type { TranslationKeys } from '../../i18n';
import { SERVICE_ACCENTS, type ServiceAccent } from './theme';

export type DownloadAccent = ServiceAccent;

export interface DownloadProgressStateLike {
  active: boolean;
  phase: string;
  currentFile?: string;
  currentModelName?: string;
  selectedSource?: {
    id?: string;
    name?: string;
    latencyMs?: number;
  } | null;
  downloadedBytes: number;
  totalBytes: number;
  progressPercent: number;
  speedBps: number;
  etaSeconds: number | null;
  error?: string | null;
  errorCode?: string | null;
}

/** 格式化下载源名称（双语国际化） */
export function formatSourceName(
  source: { id?: string; name?: string } | null | undefined,
  t: (k: TranslationKeys) => string
): string {
  if (!source) return '';
  if (source.id === 'mirror') return t('downloadSourceMirror');
  if (source.id === 'official') return t('downloadSourceOfficial');
  return source.name || '';
}

/** 格式化下载错误信息（双语国际化） */
export function formatDownloadError(
  code: string | null | undefined,
  message: string | null | undefined,
  t: (k: TranslationKeys) => string
): string | null {
  if (!message && !code) return null;
  if (code === 'ALL_SOURCES_UNREACHABLE') return t('downloadErrorAllSourcesUnreachable');
  if (code === 'FILE_SIZE_MISMATCH') return t('downloadErrorSizeMismatch');
  if (code === 'DOWNLOAD_FAILED') return t('downloadErrorGeneric');
  return message || t('downloadErrorGeneric');
}

interface DownloadProgressBannerProps {
  state: DownloadProgressStateLike | null | undefined;
  active?: boolean;
  accent: DownloadAccent;
  busy?: boolean;
  onCancel: () => void;
  t: (k: TranslationKeys) => string;
  probingText: string;
  cleaningText: string;
  activeTitle: string;
  cancelText: string;
  selectedSourceLabel: string;
  completedText: string;
  cancelledText: string;
  /** 面板间距风格：'top'（mt-3 / mt-2.5）或 'bottom'（mb-3 / mb-2.5） */
  spacing?: 'top' | 'bottom';
}

/**
 * 统一的模型下载测速 / 进度条 / 取消 / 结果提示组件（ASR / TTS / 字幕 / 翻译 / OCR 共用）。
 */
export const DownloadProgressBanner: React.FC<DownloadProgressBannerProps> = ({
  state,
  active,
  accent,
  busy = false,
  onCancel,
  t,
  probingText,
  cleaningText,
  activeTitle,
  cancelText,
  selectedSourceLabel,
  completedText,
  cancelledText,
  spacing = 'top',
}) => {
  if (!state) return null;
  const isActive = active ?? state.active;
  const palette = SERVICE_ACCENTS[accent];
  const boxMargin = spacing === 'bottom' ? 'mb-3' : 'mt-3';
  const msgMargin = spacing === 'bottom' ? 'mb-2.5' : 'mt-2.5';

  if (isActive) {
    const pct = Math.max(0, Math.min(100, state.progressPercent || 0));
    return (
      <div className={`${boxMargin} p-2.5 rounded-lg border ${palette.banner} space-y-2`}>
        <div className="flex items-center justify-between gap-2">
          <div className={`flex items-center gap-1.5 min-w-0 text-[11px] font-medium ${palette.text}`}>
            <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
            <span className="truncate">
              {state.phase === 'probing'
                ? probingText
                : state.phase === 'cleaning'
                ? cleaningText
                : activeTitle}
            </span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-2 py-0.5 rounded-md border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-[10px] font-medium transition-colors flex-shrink-0 cursor-pointer"
          >
            {cancelText}
          </button>
        </div>

        {state.selectedSource && (
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
            <span>
              {selectedSourceLabel}:{' '}
              <strong className="font-medium text-zinc-700 dark:text-zinc-200">
                {formatSourceName(state.selectedSource, t)}
              </strong>{' '}
              ({state.selectedSource.latencyMs ?? 0}ms)
            </span>
            <span className={`font-mono ${palette.pct} font-semibold`}>
              {pct.toFixed(1)}%
            </span>
          </div>
        )}

        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full ${palette.bar} transition-all duration-200`}
            style={{ width: `${Math.max(3, pct)}%` }}
          />
        </div>

        {state.phase === 'downloading' && (
          <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
            <span>
              {(state.downloadedBytes / (1024 * 1024)).toFixed(1)} MB /{' '}
              {(state.totalBytes / (1024 * 1024)).toFixed(1)} MB
            </span>
            <span>
              {(state.speedBps / (1024 * 1024)).toFixed(2)} MB/s
              {state.etaSeconds !== null && state.etaSeconds > 0
                ? ` · ETA ${Math.floor(state.etaSeconds / 60)}m${String(
                    state.etaSeconds % 60
                  ).padStart(2, '0')}s`
                : ''}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (state.phase === 'completed') {
    return (
      <div className={`${msgMargin} text-[11px] text-emerald-600 dark:text-emerald-400 font-medium`}>
        {completedText}
      </div>
    );
  }
  if (state.phase === 'cancelled') {
    return (
      <div className={`${msgMargin} text-[11px] text-amber-600 dark:text-amber-400`}>
        {cancelledText}
      </div>
    );
  }
  if (state.phase === 'error' && state.error) {
    return (
      <div className={`${msgMargin} text-[11px] text-red-500`}>
        {formatDownloadError(state.errorCode, state.error, t)}
      </div>
    );
  }
  return null;
};
