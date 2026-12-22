import type { SettingsTabId } from './types';

/**
 * 统一的设置页面色系中心（唯一事实来源）。
 *
 * 修改任意设置页面的主题色，只需改下方 `SETTINGS_TAB_ACCENTS` 的一行映射即可；
 * 四态语义状态灯（online 绿 / standby 天蓝 / starting 黄 / offline 红）始终保持独立，
 * 由 `src/utils/serviceState.ts` 统一管理。
 */
export type ServiceAccent =
  | 'slate'
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'rose'
  | 'cyan'
  | 'indigo'
  | 'purple'
  | 'amber'
  | 'sky';

export interface AccentPalette {
  icon: string;
  btn: string;
  switchOn: string;
  focus: string;
  banner: string;
  radioActive: string;
  borderHover: string;
  ringActive: string;
  text: string;
  chipActive: string;
  badge: string;
  loadingBadge: string;
  loadingDot: string;
  pct: string;
  bar: string;
  accentInput: string;
}

export const SERVICE_ACCENTS: Record<ServiceAccent, AccentPalette> = {
  slate: {
    icon: 'text-slate-600 dark:text-slate-300',
    btn: 'bg-slate-800 hover:bg-slate-700 dark:bg-slate-200 dark:hover:bg-white dark:text-slate-900 text-white',
    switchOn: 'bg-slate-700 dark:bg-slate-300',
    focus: 'focus:border-slate-500',
    banner: 'bg-slate-500/5 dark:bg-slate-500/10 border-slate-500/20',
    radioActive: 'border-slate-500/50 bg-slate-500/10',
    borderHover: 'hover:border-slate-500/30',
    ringActive: 'ring-slate-500/30',
    text: 'text-slate-700 dark:text-slate-200',
    chipActive: 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200',
    badge: 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
    loadingBadge: 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
    loadingDot: 'bg-slate-500 animate-pulse',
    pct: 'text-slate-700 dark:text-slate-300',
    bar: 'bg-slate-600 dark:bg-slate-300',
    accentInput: 'accent-slate-700 dark:accent-slate-300',
  },
  blue: {
    icon: 'text-blue-600 dark:text-blue-400',
    btn: 'bg-blue-600 hover:bg-blue-500 text-white',
    switchOn: 'bg-blue-600',
    focus: 'focus:border-blue-500',
    banner: 'bg-blue-500/5 dark:bg-blue-500/10 border-blue-500/20',
    radioActive: 'border-blue-500/50 bg-blue-500/5 dark:bg-blue-500/10',
    borderHover: 'hover:border-blue-500/30',
    ringActive: 'ring-blue-500/30',
    text: 'text-blue-600 dark:text-blue-400',
    chipActive: 'bg-blue-600 text-white border-blue-600',
    badge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    loadingBadge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    loadingDot: 'bg-blue-500 animate-pulse',
    pct: 'text-blue-600 dark:text-blue-400',
    bar: 'bg-blue-500',
    accentInput: 'accent-blue-600',
  },
  emerald: {
    icon: 'text-emerald-600 dark:text-emerald-400',
    btn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    switchOn: 'bg-emerald-600',
    focus: 'focus:border-emerald-500',
    banner: 'bg-emerald-500/5 dark:bg-emerald-500/10 border-emerald-500/20',
    radioActive: 'border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-500/10',
    borderHover: 'hover:border-emerald-500/30',
    ringActive: 'ring-emerald-500/30',
    text: 'text-emerald-600 dark:text-emerald-400',
    chipActive: 'bg-emerald-600 text-white border-emerald-600',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    loadingBadge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    loadingDot: 'bg-emerald-500 animate-pulse',
    pct: 'text-emerald-600 dark:text-emerald-400',
    bar: 'bg-emerald-500',
    accentInput: 'accent-emerald-600',
  },
  violet: {
    icon: 'text-violet-600 dark:text-violet-400',
    btn: 'bg-violet-600 hover:bg-violet-500 text-white',
    switchOn: 'bg-violet-600',
    focus: 'focus:border-violet-500',
    banner: 'bg-violet-500/5 dark:bg-violet-500/10 border-violet-500/20',
    radioActive: 'border-violet-500/50 bg-violet-500/5 dark:bg-violet-500/10',
    borderHover: 'hover:border-violet-500/30',
    ringActive: 'ring-violet-500/30',
    text: 'text-violet-600 dark:text-violet-400',
    chipActive: 'bg-violet-600 text-white border-violet-600',
    badge: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    loadingBadge: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    loadingDot: 'bg-violet-500 animate-pulse',
    pct: 'text-violet-600 dark:text-violet-400',
    bar: 'bg-violet-500',
    accentInput: 'accent-violet-600',
  },
  rose: {
    icon: 'text-rose-600 dark:text-rose-400',
    btn: 'bg-rose-600 hover:bg-rose-500 text-white',
    switchOn: 'bg-rose-600',
    focus: 'focus:border-rose-500',
    banner: 'bg-rose-500/5 dark:bg-rose-500/10 border-rose-500/20',
    radioActive: 'border-rose-500/50 bg-rose-500/5 dark:bg-rose-500/10',
    borderHover: 'hover:border-rose-500/30',
    ringActive: 'ring-rose-500/30',
    text: 'text-rose-600 dark:text-rose-400',
    chipActive: 'bg-rose-600 text-white border-rose-600',
    badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    loadingBadge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    loadingDot: 'bg-rose-500 animate-pulse',
    pct: 'text-rose-600 dark:text-rose-400',
    bar: 'bg-rose-500',
    accentInput: 'accent-rose-600',
  },
  cyan: {
    icon: 'text-cyan-600 dark:text-cyan-400',
    btn: 'bg-cyan-600 hover:bg-cyan-500 text-white',
    switchOn: 'bg-cyan-600',
    focus: 'focus:border-cyan-500',
    banner: 'bg-cyan-500/5 dark:bg-cyan-500/10 border-cyan-500/20',
    radioActive: 'border-cyan-500/50 bg-cyan-500/5 dark:bg-cyan-500/10',
    borderHover: 'hover:border-cyan-500/30',
    ringActive: 'ring-cyan-500/30',
    text: 'text-cyan-600 dark:text-cyan-400',
    chipActive: 'bg-cyan-600 text-white border-cyan-600',
    badge: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    loadingBadge: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
    loadingDot: 'bg-cyan-500 animate-pulse',
    pct: 'text-cyan-600 dark:text-cyan-400',
    bar: 'bg-cyan-500',
    accentInput: 'accent-cyan-600',
  },
  indigo: {
    icon: 'text-indigo-600 dark:text-indigo-400',
    btn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    switchOn: 'bg-indigo-600',
    focus: 'focus:border-indigo-500',
    banner: 'bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/20',
    radioActive: 'border-indigo-500/50 bg-indigo-500/5 dark:bg-indigo-500/10',
    borderHover: 'hover:border-indigo-500/30',
    ringActive: 'ring-indigo-500/30',
    text: 'text-indigo-600 dark:text-indigo-400',
    chipActive: 'bg-indigo-600 text-white border-indigo-600',
    badge: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    loadingBadge: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    loadingDot: 'bg-indigo-500 animate-pulse',
    pct: 'text-indigo-600 dark:text-indigo-400',
    bar: 'bg-indigo-500',
    accentInput: 'accent-indigo-600',
  },
  purple: {
    icon: 'text-purple-600 dark:text-purple-400',
    btn: 'bg-purple-600 hover:bg-purple-500 text-white',
    switchOn: 'bg-purple-600',
    focus: 'focus:border-purple-500',
    banner: 'bg-purple-500/5 dark:bg-purple-500/10 border-purple-500/20',
    radioActive: 'border-purple-500/50 bg-purple-500/5 dark:bg-purple-500/10',
    borderHover: 'hover:border-purple-500/30',
    ringActive: 'ring-purple-500/30',
    text: 'text-purple-600 dark:text-purple-400',
    chipActive: 'bg-purple-600 text-white border-purple-600',
    badge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
    loadingBadge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
    loadingDot: 'bg-purple-500 animate-pulse',
    pct: 'text-purple-600 dark:text-purple-400',
    bar: 'bg-purple-500',
    accentInput: 'accent-purple-600',
  },
  amber: {
    icon: 'text-amber-600 dark:text-amber-400',
    btn: 'bg-amber-600 hover:bg-amber-500 text-white',
    switchOn: 'bg-amber-600',
    focus: 'focus:border-amber-500',
    banner: 'bg-amber-500/5 dark:bg-amber-500/10 border-amber-500/20',
    radioActive: 'border-amber-500/50 bg-amber-500/5 dark:bg-amber-500/10',
    borderHover: 'hover:border-amber-500/30',
    ringActive: 'ring-amber-500/30',
    text: 'text-amber-600 dark:text-amber-400',
    chipActive: 'bg-amber-600 text-white border-amber-600',
    badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    loadingBadge: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    loadingDot: 'bg-amber-500 animate-pulse',
    pct: 'text-amber-600 dark:text-amber-400',
    bar: 'bg-amber-500',
    accentInput: 'accent-amber-600',
  },
  sky: {
    icon: 'text-sky-600 dark:text-sky-400',
    btn: 'bg-sky-600 hover:bg-sky-500 text-white',
    switchOn: 'bg-sky-600',
    focus: 'focus:border-sky-500',
    banner: 'bg-sky-500/5 dark:bg-sky-500/10 border-sky-500/20',
    radioActive: 'border-sky-500/50 bg-sky-500/5 dark:bg-sky-500/10',
    borderHover: 'hover:border-sky-500/30',
    ringActive: 'ring-sky-500/30',
    text: 'text-sky-600 dark:text-sky-400',
    chipActive: 'bg-sky-600 text-white border-sky-600',
    badge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    loadingBadge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    loadingDot: 'bg-sky-500 animate-pulse',
    pct: 'text-sky-600 dark:text-sky-400',
    bar: 'bg-sky-500',
    accentInput: 'accent-sky-600',
  },
};

/** 全部 10 个设置页面的唯一色系分配表（互不撞色，避开状态灯语义色） */
export const SETTINGS_TAB_ACCENTS: Record<SettingsTabId, ServiceAccent> = {
  general: 'slate',
  storage: 'slate',
  'svc-model': 'blue',
  'svc-kb': 'emerald',
  'svc-asr': 'violet',
  'svc-tts': 'rose',
  'svc-subtitles': 'cyan',
  'svc-translate': 'indigo',
  'svc-ocr': 'purple',
  'svc-folder-search': 'amber',
};
