import React, { useState, useEffect } from 'react';
import { RotateCcw, Check, Download } from 'lucide-react';
import type { TranslationKeys } from '../../../i18n';

export type TranslateFn = (k: TranslationKeys) => string;

/** 统一的「恢复默认」底部按钮（AppSettingsPanel 与全部服务卡片共用） */
export const CardResetButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  t: TranslateFn;
  disabledTip?: string;
}> = ({ onClick, disabled = false, t, disabledTip }) => (
  <div className="mt-3 flex">
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors ${
        disabled
          ? 'text-zinc-400 dark:text-zinc-600 opacity-40 cursor-not-allowed select-none'
          : 'text-zinc-500 dark:text-[#8c929f] hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-[#2b2d35] cursor-pointer'
      }`}
      title={disabled ? disabledTip ?? t('restoreDefaultsDisabledTip') : undefined}
    >
      <RotateCcw className="w-3.5 h-3.5" />
      <span>{t('restoreDefaults')}</span>
    </button>
  </div>
);

/** 获取字幕子模型阶段的国际化显示名称 */
export function getSubtitleModelDisplayName(
  key: string | null | undefined,
  fallback: string | undefined,
  t: TranslateFn
): string {
  if (key === 'asr') return t('subtitleModelStage1');
  if (key === 'segment') return t('subtitleModelStage2');
  if (key === 'translate') return t('subtitleModelStage3');
  return fallback || '';
}

/** 闲置内存释放时间选择器（支持预设档位与自由自定义分钟） */
export const IdleTimeoutSelector: React.FC<{
  value?: number;
  onChange: (val: number) => void;
  disabled?: boolean;
  t: TranslateFn;
}> = ({ value = 30, onChange, disabled, t }) => {
  const [isCustom, setIsCustom] = useState(() => ![0, 15, 30, 60, 120].includes(value));
  const [customVal, setCustomVal] = useState(() => value);

  useEffect(() => {
    if (![0, 15, 30, 60, 120].includes(value)) {
      setIsCustom(true);
      setCustomVal(value);
    } else {
      setIsCustom(false);
    }
  }, [value]);

  const handleSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    if (v === 'custom') {
      setIsCustom(true);
    } else {
      setIsCustom(false);
      onChange(Number(v));
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">
        {t('modelIdleTimeoutLabel')}
      </span>
      <div className="flex items-center gap-1.5">
        <select
          value={isCustom ? 'custom' : String(value)}
          onChange={handleSelect}
          disabled={disabled}
          className="flex-1 px-2 py-1.5 rounded-lg text-[11px] bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:border-violet-500 focus:outline-none"
        >
          <option value="15">{t('modelIdleTimeout15m')}</option>
          <option value="30">{t('modelIdleTimeout30m')}</option>
          <option value="60">{t('modelIdleTimeout60m')}</option>
          <option value="120">{t('modelIdleTimeout120m')}</option>
          <option value="0">{t('modelIdleTimeoutNever')}</option>
          <option value="custom">{t('modelIdleTimeoutCustom')}</option>
        </select>
        {isCustom && (
          <div className="flex items-center gap-1 flex-shrink-0">
            <input
              type="number"
              min={1}
              max={1440}
              value={customVal}
              onChange={(e) => {
                const n = Math.max(1, Math.min(1440, Number(e.target.value) || 1));
                setCustomVal(n);
                onChange(n);
              }}
              disabled={disabled}
              className="w-14 px-1.5 py-1 rounded-lg text-[11px] font-mono bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 focus:border-violet-500 focus:outline-none"
            />
            <span className="text-[10px] text-zinc-400">{t('modelIdleTimeoutMinUnit')}</span>
          </div>
        )}
      </div>
    </div>
  );
};

/** 只读的资源行（用于随包分发/共享的运行时） */
export const SharedAssetRow: React.FC<{
  title: string;
  subtitle: string;
  ready: boolean;
  readyText: string;
  missingText: string;
}> = ({ title, subtitle, ready, readyText, missingText }) => (
  <div className="rounded-lg border border-black/10 dark:border-white/10 bg-[#f6f8fa] dark:bg-[#18191c] px-2.5 py-2">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">{title}</div>
        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">{subtitle}</div>
      </div>
      {ready ? (
        <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex-shrink-0">
          <Check className="w-3 h-3" />
          {readyText}
        </span>
      ) : (
        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium flex-shrink-0">
          {missingText}
        </span>
      )}
    </div>
  </div>
);

/** Maple / QwenQA 的托管资源下载行 */
export const MapleAssetRow: React.FC<{
  title: string;
  subtitle: string;
  ready: boolean;
  readyText: string;
  progressText: string;
  percent: number;
  active: boolean;
  bytesLine: string;
  speedLine: string;
  error: string | null;
  startLabel: string;
  cancelLabel: string;
  busy: boolean;
  onStart: () => void;
  onCancel: () => void;
}> = ({
  title,
  subtitle,
  ready,
  readyText,
  progressText,
  percent,
  active,
  bytesLine,
  speedLine,
  error,
  startLabel,
  cancelLabel,
  busy,
  onStart,
  onCancel,
}) => (
  <div className="rounded-lg border border-black/10 dark:border-white/10 bg-[#f6f8fa] dark:bg-[#18191c] px-2.5 py-2">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">{title}</div>
        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">{subtitle}</div>
      </div>
      {ready && !active ? (
        <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex-shrink-0">
          <Check className="w-3 h-3" />
          {readyText}
        </span>
      ) : active ? (
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="px-2 py-0.5 rounded-md border border-black/10 dark:border-white/15 text-[10px] text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors disabled:opacity-50 cursor-pointer flex-shrink-0"
        >
          {cancelLabel}
        </button>
      ) : (
        <button
          type="button"
          onClick={onStart}
          disabled={busy}
          className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer flex-shrink-0"
        >
          <Download className="w-3 h-3" />
          {startLabel}
        </button>
      )}
    </div>

    {active && (
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between text-[10px] text-zinc-500 dark:text-zinc-400">
          <span className="truncate">{progressText}</span>
          <span className="font-mono text-violet-600 dark:text-violet-400 font-semibold flex-shrink-0 ml-2">
            {percent.toFixed(0)}%
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500 transition-all duration-200"
            style={{ width: `${Math.max(3, Math.min(100, percent))}%` }}
          />
        </div>
        {(bytesLine || speedLine) && (
          <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
            <span>{bytesLine}</span>
            <span>{speedLine}</span>
          </div>
        )}
      </div>
    )}

    {error && !active && (
      <div className="mt-1 text-[10px] text-red-500 break-words line-clamp-2">{error}</div>
    )}
  </div>
);
