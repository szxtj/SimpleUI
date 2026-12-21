import React, { useState, useEffect, useRef } from 'react';
import { RotateCcw, Check, Download, Trash2, Loader2, ChevronDown, FolderOpen } from 'lucide-react';
import type { TranslationKeys } from '../../../i18n';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  type ServiceState,
} from '../../../utils/serviceState';

export type TranslateFn = (k: TranslationKeys) => string;

/**
 * 统一的多彩服务主题色配置表 —— 所有设置卡片的图标、标签、开关、主按钮、
 * 焦点框与横幅配色集中在此处管理，不再分散硬编码到各组件中。
 */
export type ServiceAccent = 'blue' | 'emerald' | 'violet' | 'sky' | 'cyan' | 'indigo';

export const SERVICE_ACCENTS: Record<
  ServiceAccent,
  {
    icon: string;
    tag: string;
    btn: string;
    switchOn: string;
    focus: string;
    banner: string;
    radioActive: string;
    chipActive: string;
    loadingBadge: string;
    loadingDot: string;
    pct: string;
  }
> = {
  blue: {
    icon: 'text-blue-600 dark:text-blue-400',
    tag: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    btn: 'bg-blue-600 hover:bg-blue-500 text-white',
    switchOn: 'bg-blue-600',
    focus: 'focus:border-blue-500',
    banner: 'bg-blue-500/5 dark:bg-blue-500/10 border-blue-500/20',
    radioActive: 'border-blue-500/50 bg-blue-500/5 dark:bg-blue-500/10',
    chipActive: 'bg-blue-600 text-white border-blue-600',
    loadingBadge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    loadingDot: 'bg-blue-500 animate-pulse',
    pct: 'text-blue-600 dark:text-blue-400',
  },
  emerald: {
    icon: 'text-emerald-600 dark:text-emerald-400',
    tag: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    btn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    switchOn: 'bg-emerald-600',
    focus: 'focus:border-emerald-500',
    banner: 'bg-emerald-500/5 dark:bg-emerald-500/10 border-emerald-500/20',
    radioActive: 'border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-500/10',
    chipActive: 'bg-emerald-600 text-white border-emerald-600',
    loadingBadge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    loadingDot: 'bg-emerald-500 animate-pulse',
    pct: 'text-emerald-600 dark:text-emerald-400',
  },
  violet: {
    icon: 'text-violet-600 dark:text-violet-400',
    tag: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    btn: 'bg-violet-600 hover:bg-violet-500 text-white',
    switchOn: 'bg-violet-600',
    focus: 'focus:border-violet-500',
    banner: 'bg-violet-500/5 dark:bg-violet-500/10 border-violet-500/20',
    radioActive: 'border-violet-500/50 bg-violet-500/5 dark:bg-violet-500/10',
    chipActive: 'bg-violet-600 text-white border-violet-600',
    loadingBadge: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    loadingDot: 'bg-violet-500 animate-pulse',
    pct: 'text-violet-600 dark:text-violet-400',
  },
  sky: {
    icon: 'text-sky-600 dark:text-sky-400',
    tag: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    btn: 'bg-sky-600 hover:bg-sky-500 text-white',
    switchOn: 'bg-sky-600',
    focus: 'focus:border-sky-500',
    banner: 'bg-sky-500/5 dark:bg-sky-500/10 border-sky-500/20',
    radioActive: 'border-sky-500/50 bg-sky-500/5 dark:bg-sky-500/10',
    chipActive: 'bg-sky-600 text-white border-sky-600',
    loadingBadge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    loadingDot: 'bg-sky-500 animate-pulse',
    pct: 'text-sky-600 dark:text-sky-400',
  },
  cyan: {
    icon: 'text-cyan-600 dark:text-cyan-400',
    tag: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    btn: 'bg-cyan-600 hover:bg-cyan-500 text-white',
    switchOn: 'bg-cyan-600',
    focus: 'focus:border-cyan-500',
    banner: 'bg-cyan-500/5 dark:bg-cyan-500/10 border-cyan-500/20',
    radioActive: 'border-cyan-500/50 bg-cyan-500/5 dark:bg-cyan-500/10',
    chipActive: 'bg-cyan-600 text-white border-cyan-600',
    loadingBadge: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    loadingDot: 'bg-cyan-500 animate-pulse',
    pct: 'text-cyan-600 dark:text-cyan-400',
  },
  indigo: {
    icon: 'text-indigo-600 dark:text-indigo-400',
    tag: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    btn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    switchOn: 'bg-indigo-600',
    focus: 'focus:border-indigo-500',
    banner: 'bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/20',
    radioActive: 'border-indigo-500/50 bg-indigo-500/5 dark:bg-indigo-500/10',
    chipActive: 'bg-indigo-600 text-white border-indigo-600',
    loadingBadge: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    loadingDot: 'bg-indigo-500 animate-pulse',
    pct: 'text-indigo-600 dark:text-indigo-400',
  },
};

/** 统一的设置卡片外框 */
export const ServiceCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
    {children}
  </div>
);

/** 统一的服务卡片头部（图标 + 标题 + 可选标签 + 右上角三态状态灯） */
export const ServiceCardHeader: React.FC<{
  icon: React.ReactNode;
  title: string;
  tag?: string;
  accent: ServiceAccent;
  state: ServiceState;
  stateText: string;
  sublabel?: string;
}> = ({ icon, title, tag, accent, state, stateText, sublabel }) => {
  const palette = SERVICE_ACCENTS[accent];
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-2 pt-0.5 min-w-0">
        <span className={`flex-shrink-0 ${palette.icon}`}>{icon}</span>
        <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7] truncate">
          {title}
        </span>
        {tag && (
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono font-medium flex-shrink-0 ${palette.tag}`}
          >
            {tag}
          </span>
        )}
      </div>
      <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[state]}`} />
          <span className={SERVICE_STATE_CARD_TEXT_CLASS[state]}>{stateText}</span>
        </div>
        {sublabel && (
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
};

/** 统一的服务定位与快捷键横幅 */
export const ServiceBanner: React.FC<{
  accent: ServiceAccent;
  title: string;
  description?: string;
  hotkey?: string;
}> = ({ accent, title, description, hotkey }) => (
  <div
    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border ${SERVICE_ACCENTS[accent].banner}`}
  >
    <div className="min-w-0">
      <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">{title}</div>
      {description && (
        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
          {description}
        </div>
      )}
    </div>
    {hotkey && (
      <kbd className="flex-shrink-0 px-2 py-1 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#202127] text-[10px] font-mono text-zinc-700 dark:text-zinc-200 whitespace-nowrap shadow-xs">
        {hotkey}
      </kbd>
    )}
  </div>
);

/** 统一的运行环境 / 模型状态行（圆点 + 标题 + 副标题 + 就绪徽章 / 下载 / 卸载） */
export const ServiceAssetRow: React.FC<{
  accent: ServiceAccent;
  title: string;
  subtitle?: string;
  ready: boolean;
  loading?: boolean;
  readyLabel: string;
  loadingLabel?: string;
  missingLabel?: string;
  downloadLabel?: string;
  onDownload?: () => void;
  onUninstall?: () => Promise<void> | void;
  uninstallShared?: boolean;
  busy?: boolean;
  t?: TranslateFn;
}> = ({
  accent,
  title,
  subtitle,
  ready,
  loading = false,
  readyLabel,
  loadingLabel,
  missingLabel,
  downloadLabel,
  onDownload,
  onUninstall,
  uninstallShared = false,
  busy = false,
  t,
}) => {
  const palette = SERVICE_ACCENTS[accent];
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
            ready ? 'bg-emerald-500' : loading ? palette.loadingDot : 'bg-red-500'
          }`}
        />
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
            {title}
          </div>
          {subtitle && (
            <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono truncate">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {ready ? (
          <>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
              <Check className="w-3 h-3" />
              <span>{readyLabel}</span>
            </span>
            {onUninstall && t && (
              <UninstallModelButton
                onConfirm={onUninstall}
                shared={uninstallShared}
                disabled={busy}
                t={t}
              />
            )}
          </>
        ) : loading ? (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${palette.loadingBadge}`}
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>{loadingLabel}</span>
          </span>
        ) : (
          <>
            {missingLabel && (
              <span className="text-[10px] text-red-500 font-medium">{missingLabel}</span>
            )}
            {onDownload && downloadLabel && (
              <button
                type="button"
                disabled={busy}
                onClick={onDownload}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${palette.btn}`}
              >
                {downloadLabel}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

/** 统一的全宽主操作按钮 */
export const ServicePrimaryButton: React.FC<{
  accent: ServiceAccent;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
}> = ({ accent, onClick, disabled = false, loading = false, icon, children }) => (
  <button
    type="button"
    disabled={disabled || loading}
    onClick={onClick}
    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-xs cursor-pointer ${SERVICE_ACCENTS[accent].btn}`}
  >
    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : icon}
    <span>{children}</span>
  </button>
);

/** 统一的次级操作按钮（打开目录等） */
export const ServiceSecondaryButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
}> = ({ onClick, disabled = false, icon, children }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
  >
    {icon}
    <span>{children}</span>
  </button>
);

/** 统一的卡片底部操作行：左「恢复默认」，右「打开模型目录」等次级操作 */
export const ServiceFooterBar: React.FC<{
  onReset?: () => void;
  resetDisabled?: boolean;
  onOpenModelsDir?: () => void;
  openModelsDirLabel?: string;
  extraRight?: React.ReactNode;
  t: TranslateFn;
}> = ({ onReset, resetDisabled, onOpenModelsDir, openModelsDirLabel, extraRight, t }) => (
  <div className="flex items-center justify-between gap-2 pt-1">
    <div>
      {onReset && <CardResetButton onClick={onReset} disabled={resetDisabled} t={t} compact />}
    </div>
    <div className="flex items-center gap-2">
      {extraRight}
      {onOpenModelsDir && (
        <ServiceSecondaryButton
          onClick={onOpenModelsDir}
          icon={<FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />}
        >
          {openModelsDirLabel ?? t('settingsOpenModelsDir')}
        </ServiceSecondaryButton>
      )}
    </div>
  </div>
);

/** 统一的默认折叠「高级选项」抽屉 */
export const ServiceAdvancedDrawer: React.FC<{
  open: boolean;
  onToggle: () => void;
  title?: string;
  t: TranslateFn;
  children: React.ReactNode;
}> = ({ open, onToggle, title, t, children }) => (
  <div className="pt-2 border-t border-black/5 dark:border-white/5">
    <button
      type="button"
      onClick={onToggle}
      className="w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-black/[0.02] hover:bg-black/[0.04] dark:bg-white/[0.02] dark:hover:bg-white/[0.05] text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
    >
      <span>{title ?? t('settingsAdvancedTitle')}</span>
      <ChevronDown
        className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
      />
    </button>
    {open && (
      <div className="mt-2.5 space-y-3 rounded-xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/5 dark:border-white/5 p-3">
        {children}
      </div>
    )}
  </div>
);

/** 统一的「恢复默认」底部按钮 */
export const CardResetButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  t: TranslateFn;
  disabledTip?: string;
  compact?: boolean;
}> = ({ onClick, disabled = false, t, disabledTip, compact = false }) => (
  <div className={compact ? 'flex' : 'mt-2 flex'}>
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] transition-colors ${
        disabled
          ? 'text-zinc-400 dark:text-zinc-600 opacity-40 cursor-not-allowed select-none'
          : 'text-zinc-500 dark:text-[#8c929f] hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-[#2b2d35] cursor-pointer'
      }`}
      title={disabled ? disabledTip ?? t('restoreDefaultsDisabledTip') : undefined}
    >
      <RotateCcw className="w-3 h-3" />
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
  accent?: ServiceAccent;
  t: TranslateFn;
}> = ({ value = 30, onChange, disabled, accent = 'blue', t }) => {
  const [isCustom, setIsCustom] = useState(() => ![0, 15, 30, 60, 120].includes(value));
  const [customVal, setCustomVal] = useState(() => value);
  const focusCls = SERVICE_ACCENTS[accent].focus;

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
          className={`flex-1 px-2.5 py-1.5 rounded-lg text-[11px] bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 cursor-pointer focus:outline-none ${focusCls}`}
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
              className={`w-14 px-1.5 py-1 rounded-lg text-[11px] font-mono bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 focus:outline-none ${focusCls}`}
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
  <div className="rounded-xl border border-black/5 dark:border-white/5 bg-[#f6f8fa] dark:bg-[#18191c] px-3 py-2">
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
        <span className="text-[10px] text-red-500 font-medium flex-shrink-0">
          {missingText}
        </span>
      )}
    </div>
  </div>
);

/** 两段式行内卸载小按钮（单击变红二次确认，4 秒未确认自动复位，无需阻塞式弹窗） */
export const UninstallModelButton: React.FC<{
  onConfirm: () => Promise<void> | void;
  disabled?: boolean;
  shared?: boolean;
  t: TranslateFn;
}> = ({ onConfirm, disabled = false, shared = false, t }) => {
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const handleClick = async () => {
    if (disabled || running) return;
    if (!confirming) {
      setConfirming(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setConfirming(false), 4000);
      return;
    }
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setConfirming(false);
    setRunning(true);
    try {
      await onConfirm();
    } finally {
      setRunning(false);
    }
  };

  return (
    <button
      type="button"
      disabled={disabled || running}
      onClick={handleClick}
      title={shared ? t('modelUninstallSharedHint') : t('modelUninstallBtn')}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0 ${
        confirming
          ? 'bg-red-500 hover:bg-red-600 text-white shadow-xs'
          : 'text-zinc-400 hover:text-red-500 hover:bg-red-500/10 dark:text-zinc-500 dark:hover:text-red-400'
      }`}
    >
      {running ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : (
        <Trash2 className="w-3 h-3" />
      )}
      {confirming && <span>{t('modelUninstallConfirmBtn')}</span>}
    </button>
  );
};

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
  onUninstall?: () => Promise<void> | void;
  t?: TranslateFn;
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
  onUninstall,
  t,
}) => (
  <div className="rounded-xl border border-black/5 dark:border-white/5 bg-[#f6f8fa] dark:bg-[#18191c] px-3 py-2">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">{title}</div>
        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">{subtitle}</div>
      </div>
      {ready && !active ? (
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
            <Check className="w-3 h-3" />
            {readyText}
          </span>
          {onUninstall && t && (
            <UninstallModelButton onConfirm={onUninstall} disabled={busy} t={t} />
          )}
        </div>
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
          className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer flex-shrink-0"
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
          <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold flex-shrink-0 ml-2">
            {percent.toFixed(0)}%
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-200"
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
