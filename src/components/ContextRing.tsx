import React, { useState } from 'react';
import { useI18n } from '../i18n';
import { computePromptBudget } from '../utils/token';

interface ContextRingProps {
  usedTokens: number;
  maxContext: number;
  maxTokens?: number;
  isGenerating?: boolean;
  placement?: 'top' | 'bottom' | 'left';
  showRemainingPercent?: boolean;
  showTooltip?: boolean;
}

export const ContextRing: React.FC<ContextRingProps> = ({
  usedTokens,
  maxContext,
  maxTokens,
  isGenerating = false,
  placement = 'top',
  showRemainingPercent = false,
  showTooltip = true,
}) => {
  const { t } = useI18n();
  const [isHovered, setIsHovered] = useState(false);

  // 1A：圆环以实际可用输入预算（总窗口 - 输出预留）为分母，避免「42% 就开始裁历史」的误导
  const { maxContext: totalWindow, reservedOutputTokens, availablePromptBudget } =
    computePromptBudget(maxContext, maxTokens);
  const safeUsed = Math.max(0, usedTokens || 0);
  const percent = Math.min(100, (safeUsed / availablePromptBudget) * 100);
  const remaining = Math.max(0, availablePromptBudget - safeUsed);
  const remainingPercent = Math.max(0, 100 - percent);

  const size = 22;
  const strokeWidth = 2.4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  let progressColor = '#9ca3af';
  if (percent > 90) {
    progressColor = '#ef4444';
  } else if (percent > 75) {
    progressColor = '#f59e0b';
  } else if (percent > 30) {
    progressColor = '#60a5fa';
  }

  const formatTokens = (val: number): string => {
    if (val >= 1000) return (val / 1000).toFixed(1) + 'K';
    return val.toLocaleString();
  };

  const getPlacementClass = () => {
    switch (placement) {
      case 'left':
        return 'right-full top-1/2 -translate-y-1/2 mr-2.5';
      case 'bottom':
        return 'top-full right-0 mt-2.5';
      case 'top':
      default:
        return 'bottom-full right-0 mb-2.5';
    }
  };

  return (
    <div
      className={`relative flex items-center justify-center select-none p-1 ${
        showTooltip ? 'cursor-pointer' : 'cursor-default'
      }`}
      onMouseEnter={showTooltip ? () => setIsHovered(true) : undefined}
      onMouseLeave={showTooltip ? () => setIsHovered(false) : undefined}
      aria-label={`${t('contextOccupancy')} ${percent.toFixed(1)}%`}
    >
      <div className="flex items-center gap-1.5">
        <svg width={size} height={size} className="transform -rotate-90 shrink-0">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            strokeWidth={strokeWidth}
            className="stroke-black/15 dark:stroke-[#383a42]"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={progressColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-300 ease-out"
          />
        </svg>

        <span className="text-[11px] font-mono font-medium tracking-tight text-zinc-500 dark:text-zinc-400 select-none tabular-nums leading-none">
          {showRemainingPercent
            ? remainingPercent >= 99.95 ? '100%' : `${remainingPercent.toFixed(1)}%`
            : percent >= 99.95 ? '100%' : `${percent.toFixed(1)}%`}
        </span>
      </div>

      {showTooltip && isHovered && (
        <div className={`absolute ${getPlacementClass()} z-50 pointer-events-none`}>
          <div className="bg-white dark:bg-[#1e2025] text-zinc-900 dark:text-white text-[11px] font-sans px-3 py-2 rounded-xl shadow-2xl border border-black/10 dark:border-white/10 whitespace-nowrap animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-2 mb-1">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: progressColor }}
              />
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {t('contextRemaining')}: {formatTokens(remaining)} {t('tokens')}
              </span>
            </div>
            <div className="text-zinc-500 dark:text-zinc-400 font-mono text-[10px]">
              {t('contextUsed')} {safeUsed.toLocaleString()} / {availablePromptBudget.toLocaleString()} ({percent.toFixed(1)}%)
            </div>
            <div className="text-zinc-400 dark:text-zinc-500 font-mono text-[10px] mt-0.5">
              {t('contextReservedOutput')}: {formatTokens(reservedOutputTokens)} · {t('contextTotalWindow')}: {formatTokens(totalWindow)}
            </div>
            {isGenerating && (
              <div className="text-amber-600 dark:text-amber-400 text-[10px] mt-1">
                {t('contextLiveTransientHint')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
