import React from 'react';
import { ChevronDown, FolderOpen } from 'lucide-react';
import type { ActiveChatProvider } from '../../../services/api';
import type { DeepSeekProviderConfig, WatershedProviderConfig } from '../../../types/chat';
import {
  SERVICE_ACCENTS,
  SETTINGS_TAB_ACCENTS,
  ServiceAdvancedDrawer,
  IdleTimeoutSelector,
  type ServiceAccent,
  type TranslateFn,
} from './shared';

interface ChatModelAdvancedDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  viewingProvider: ActiveChatProvider;
  // 本地通用兜底项
  projectDir?: string;
  onProjectDirChange?: (val: string) => void;
  projectDirPlaceholder?: string;
  onBrowseDirectory?: () => void;
  port: number;
  onPortChange: (val: number) => void;
  allowUnbackedContext?: boolean;
  onAllowUnbackedContextChange?: (val: boolean) => void;
  idleUnloadMin?: number;
  onIdleUnloadMinChange?: (val: number) => void;
  watershedReasoningEffort?: WatershedProviderConfig['reasoningEffort'];
  onWatershedReasoningEffortChange?: (val: WatershedProviderConfig['reasoningEffort']) => void;
  watershedExpertPoolMB?: number;
  onWatershedExpertPoolMBChange?: (val: number) => void;
  watershedIoThreads?: number;
  onWatershedIoThreadsChange?: (val: number) => void;
  watershedKeepWarm?: boolean;
  onWatershedKeepWarmChange?: (val: boolean) => void;
  watershedKvHalf?: boolean;
  onWatershedKvHalfChange?: (val: boolean) => void;
  // DeepSeek 兜底项
  deepseekBaseUrl?: string;
  onDeepSeekBaseUrlChange?: (val: string) => void;
  deepseekCustomModelId?: string;
  onDeepSeekCustomModelIdChange?: (val: string) => void;
  deepseekReasoningEffort?: DeepSeekProviderConfig['reasoningEffort'];
  onDeepSeekReasoningEffortChange?: (val: DeepSeekProviderConfig['reasoningEffort']) => void;
  // 本地日志
  logsOpen: boolean;
  logLines: string[] | null;
  onToggleLogs: () => void;
  busy?: boolean;
  accent?: ServiceAccent;
  t: TranslateFn;
}

/**
 * 聊天模型底部单一默认折叠的「高级选项」抽屉：
 * 仅保留真正偶尔会用到的兜底项（路径/端口/显存保护/思考深度/Base URL/自定义模型 ID/日志）。
 */
export const ChatModelAdvancedDrawer: React.FC<ChatModelAdvancedDrawerProps> = ({
  open,
  onToggleOpen,
  viewingProvider,
  projectDir,
  onProjectDirChange,
  projectDirPlaceholder,
  onBrowseDirectory,
  port,
  onPortChange,
  allowUnbackedContext,
  onAllowUnbackedContextChange,
  idleUnloadMin,
  onIdleUnloadMinChange,
  watershedReasoningEffort,
  onWatershedReasoningEffortChange,
  watershedExpertPoolMB,
  onWatershedExpertPoolMBChange,
  watershedIoThreads,
  onWatershedIoThreadsChange,
  watershedKeepWarm,
  onWatershedKeepWarmChange,
  watershedKvHalf,
  onWatershedKvHalfChange,
  deepseekBaseUrl,
  onDeepSeekBaseUrlChange,
  deepseekCustomModelId,
  onDeepSeekCustomModelIdChange,
  deepseekReasoningEffort,
  onDeepSeekReasoningEffortChange,
  logsOpen,
  logLines,
  onToggleLogs,
  busy = false,
  accent = SETTINGS_TAB_ACCENTS['svc-model'],
  t,
}) => {
  const palette = SERVICE_ACCENTS[accent];
  const fieldCls = `w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#e2e5eb] ${palette.focus} focus:outline-none`;
  const isDeepSeek = viewingProvider === 'deepseek';
  const hasDir = viewingProvider === 'ttf' || viewingProvider === 'watershed';

  return (
    <ServiceAdvancedDrawer
      open={open}
      onToggle={onToggleOpen}
      title={t('chatModelAdvancedTitle')}
      t={t}
    >
      {isDeepSeek ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    {t('deepseekBaseUrlLabel')}
                  </label>
                  <input
                    type="text"
                    value={deepseekBaseUrl ?? 'https://api.deepseek.com'}
                    onChange={(e) => onDeepSeekBaseUrlChange?.(e.target.value)}
                    placeholder="https://api.deepseek.com"
                    className={`${fieldCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    {t('reasoningEffortLabel')}
                  </label>
                  <select
                    value={deepseekReasoningEffort || 'high'}
                    onChange={(e) =>
                      onDeepSeekReasoningEffortChange?.(
                        e.target.value as DeepSeekProviderConfig['reasoningEffort']
                      )
                    }
                    className={`${fieldCls} cursor-pointer`}
                  >
                    <option value="low">{t('reasoningEffortLow')}</option>
                    <option value="high">{t('reasoningEffortHigh')}</option>
                    <option value="max">{t('reasoningEffortMax')}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('chatModelAdvancedCustomModel')}
                </label>
                <input
                  type="text"
                  value={deepseekCustomModelId ?? ''}
                  onChange={(e) => onDeepSeekCustomModelIdChange?.(e.target.value)}
                  placeholder="deepseek-flash"
                  className={`${fieldCls} font-mono`}
                />
              </div>
            </>
          ) : (
            <>
              {hasDir && (
                <div>
                  <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    {t('modelServicePathLabel')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={projectDir ?? ''}
                      onChange={(e) => onProjectDirChange?.(e.target.value)}
                      placeholder={projectDirPlaceholder}
                      className={`${fieldCls} font-mono flex-1`}
                    />
                    <button
                      type="button"
                      onClick={onBrowseDirectory}
                      disabled={busy}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer flex-shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                      <span>{t('modelServicePathBrowse')}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    {t('svcPortLabel')}
                  </label>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={port}
                    onChange={(e) => onPortChange(Number(e.target.value))}
                    className={`${fieldCls} font-mono`}
                  />
                </div>
                {viewingProvider === 'watershed' && (
                  <div>
                    <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      {t('reasoningEffortLabel')}
                    </label>
                    <select
                      value={watershedReasoningEffort ?? 'low'}
                      onChange={(e) =>
                        onWatershedReasoningEffortChange?.(
                          e.target.value as WatershedProviderConfig['reasoningEffort']
                        )
                      }
                      className={`${fieldCls} cursor-pointer`}
                    >
                      <option value="low">{t('reasoningEffortLow')}</option>
                      <option value="high">{t('reasoningEffortHigh')}</option>
                      <option value="xhigh">{t('reasoningEffortXHigh')}</option>
                    </select>
                  </div>
                )}
              </div>

              {viewingProvider === 'watershed' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                        {t('watershedExpertPoolLabel')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={16384}
                        step={512}
                        value={watershedExpertPoolMB ?? 5120}
                        onChange={(e) => onWatershedExpertPoolMBChange?.(Math.max(0, Number(e.target.value) || 0))}
                        className={`${fieldCls} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                        {t('watershedIoThreadsLabel')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={32}
                        step={1}
                        value={watershedIoThreads ?? 0}
                        onChange={(e) => onWatershedIoThreadsChange?.(Math.max(0, Number(e.target.value) || 0))}
                        className={`${fieldCls} font-mono`}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={watershedKeepWarm !== false}
                        onChange={(e) => onWatershedKeepWarmChange?.(e.target.checked)}
                        className={`w-3.5 h-3.5 ${palette.accentInput} cursor-pointer`}
                      />
                      <span className="text-[11px] text-zinc-600 dark:text-zinc-300">
                        {t('watershedKeepWarmLabel')}
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={watershedKvHalf !== false}
                        onChange={(e) => onWatershedKvHalfChange?.(e.target.checked)}
                        className={`w-3.5 h-3.5 ${palette.accentInput} cursor-pointer`}
                      />
                      <span className="text-[11px] text-zinc-600 dark:text-zinc-300">
                        {t('watershedKvHalfLabel')}
                      </span>
                    </label>
                  </div>
                </>
              )}

              {(viewingProvider === 'maple' || viewingProvider === 'qwen-qa') && (
                <IdleTimeoutSelector
                  value={idleUnloadMin ?? 30}
                  onChange={(val) => onIdleUnloadMinChange?.(val)}
                  disabled={busy}
                  accent={accent}
                  t={t}
                />
              )}

              {viewingProvider === 'ttf' && (
                <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={Boolean(allowUnbackedContext)}
                    onChange={(e) => onAllowUnbackedContextChange?.(e.target.checked)}
                    className={`w-3.5 h-3.5 ${palette.accentInput} cursor-pointer`}
                  />
                  <span className="text-[11px] text-zinc-600 dark:text-zinc-300">
                    {t('svcAllowUnbackedLabel')}
                  </span>
                </label>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onToggleLogs}
                  className="flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${logsOpen ? 'rotate-180' : ''}`}
                  />
                  <span>{t('modelServiceLogs')}</span>
                </button>
                {logsOpen && (
                  <pre className="mt-1.5 max-h-40 overflow-y-auto bg-zinc-100 dark:bg-[#151619] border border-black/10 dark:border-[#2d3038] rounded-lg p-2 text-[10px] leading-relaxed font-mono text-zinc-600 dark:text-[#abb0bc] whitespace-pre-wrap break-all">
                    {logLines && logLines.length > 0
                      ? logLines.join('\n')
                      : t('modelServiceLogEmpty')}
                  </pre>
                )}
              </div>
            </>
          )}
    </ServiceAdvancedDrawer>
  );
};
