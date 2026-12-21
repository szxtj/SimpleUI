import React, { useState, useEffect, useRef } from 'react';
import { Languages, Download } from 'lucide-react';
import type { AppSettings, SubtitleServiceStatus, TranslateServiceStatus } from '../../../types/chat';
import { TranslateServiceAPI } from '../../../services/api';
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
  ServicePrimaryButton,
  ServiceFooterBar,
  ServiceAdvancedDrawer,
  IdleTimeoutSelector,
  type TranslateFn,
} from './shared';

const ACCENT = 'indigo' as const;

interface TranslateServiceCardProps {
  status: TranslateServiceStatus | null;
  isOpen: boolean;
  settings: AppSettings;
  onSave?: (settings: AppSettings) => void;
  onRefresh: () => Promise<TranslateServiceStatus | null>;
  onRefreshSubtitles: () => Promise<SubtitleServiceStatus | null>;
  t: TranslateFn;
}

export const TranslateServiceCard: React.FC<TranslateServiceCardProps> = ({
  status: translateStatus,
  isOpen,
  settings,
  onSave,
  onRefresh,
  onRefreshSubtitles,
  t,
}) => {
  const palette = SERVICE_ACCENTS[ACCENT];
  const [busy, setBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [form, setForm] = useState<{
    baseLang: 'zh' | 'en';
    idleUnloadMin: number;
    clipboardQuickTranslate: boolean;
  }>({
    baseLang: 'zh',
    idleUnloadMin: 30,
    clipboardQuickTranslate: settings.translatorClipboardQuickTranslate === true,
  });
  const [applying, setApplying] = useState(false);
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      syncedRef.current = false;
      setMsg(null);
      return;
    }
    if (!syncedRef.current && translateStatus) {
      syncedRef.current = true;
      setForm({
        baseLang: translateStatus.baseLang,
        idleUnloadMin: translateStatus.idleUnloadMin ?? 30,
        clipboardQuickTranslate: settings.translatorClipboardQuickTranslate === true,
      });
    }
  }, [isOpen, translateStatus, settings.translatorClipboardQuickTranslate]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setMsg(next);
    msgTimerRef.current = window.setTimeout(() => setMsg(null), next.isError ? 5000 : 3500);
  };

  const handleApply = async () => {
    setApplying(true);
    setMsg(null);
    try {
      const res = await TranslateServiceAPI.updateConfig({
        baseLang: form.baseLang,
        quickIdleUnloadMin: form.idleUnloadMin,
      });
      if (res.ok) {
        onSave?.({ ...settings, translatorClipboardQuickTranslate: form.clipboardQuickTranslate });
        showMsg({ text: t('translateConfigSaved'), isError: false });
        await onRefresh();
      } else {
        showMsg({ text: t('translateActionFailed'), isError: true });
      }
    } catch {
      showMsg({ text: t('translateActionFailed'), isError: true });
    } finally {
      setApplying(false);
    }
  };

  const handleReset = () => {
    setForm({
      baseLang: 'zh',
      idleUnloadMin: 30,
      clipboardQuickTranslate: false,
    });
    setMsg(null);
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      await TranslateServiceAPI.startDownload();
      await Promise.all([onRefresh(), onRefreshSubtitles()]);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelDownload = async () => {
    setBusy(true);
    try {
      await TranslateServiceAPI.cancelDownload();
      await Promise.all([onRefresh(), onRefreshSubtitles()]);
    } finally {
      setBusy(false);
    }
  };

  const quick = translateStatus?.quick;
  const isReady = Boolean(quick?.modelReady);
  const translateDl = quick?.downloadState;
  const isDownloading = Boolean(
    translateDl?.active &&
      (translateDl.targetModel === 'translate' || translateDl.currentModelKey === 'translate')
  );
  const cardState = translateStatus
    ? deriveServiceState({
        running: Boolean(quick?.serverReady),
        loading: Boolean(quick?.starting),
        loaded: isReady,
      })
    : 'offline';

  const detail = translateStatus?.detail ?? translateStatus?.base;
  const detailModelLabel =
    detail?.engine === 'deepseek'
      ? `DeepSeek API · ${detail.modelId || 'deepseek-flash'}`
      : detail?.engine === 'mference'
      ? 'Mference · Qwen 3.6 35B-A3B'
      : detail?.engine === 'maple-mlx'
      ? 'Maple MLX · 20B-A1B'
      : detail?.engine === 'qwen-qa'
      ? 'Qwen 3.5 9B'
      : 'TurboFieldfare · Gemma 4 26B';

  return (
    <ServiceCard>
      <ServiceCardHeader
        icon={<Languages className="w-4 h-4" />}
        title={t('translateServiceTitle')}
        tag={t('translateEngineTag')}
        accent={ACCENT}
        state={cardState}
        stateText={formatServiceStateText(cardState, t, quick?.port)}
        sublabel={
          isDownloading
            ? `${t('translateDetailDownloading')} (${(translateDl?.progressPercent ?? 0).toFixed(1)}%)`
            : quick?.starting
            ? t('translateDetailLoading')
            : quick?.serverReady
            ? t('translateDetailActive')
            : isReady
            ? t('translateDetailStandby')
            : t('translateDetailMissing')
        }
      />

      <ServiceBanner
        accent={ACCENT}
        title={t('translateLifecycleTitle')}
        description={t('translatorGlobalShortcutTip')}
        hotkey={t('translateHotkeyTrigger')}
      />

      {/* 复制文本快速翻译 */}
      <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
              {t('translatorClipboardQuickTitle')}
            </span>
            {!form.clipboardQuickTranslate && (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-500/10 text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                {t('translatorClipboardQuickDefaultOff')}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
            {t('translatorClipboardQuickTip')}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={form.clipboardQuickTranslate}
          onClick={() =>
            setForm((prev) => ({
              ...prev,
              clipboardQuickTranslate: !prev.clipboardQuickTranslate,
            }))
          }
          className={`relative w-10 h-[22px] rounded-full transition-colors flex-shrink-0 cursor-pointer focus:outline-none ${
            form.clipboardQuickTranslate ? palette.switchOn : 'bg-zinc-300 dark:bg-zinc-600'
          }`}
        >
          <span
            className={`absolute top-[2px] left-[2px] w-[18px] h-[18px] rounded-full bg-white shadow transition-transform duration-200 ${
              form.clipboardQuickTranslate ? 'translate-x-[18px]' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 快速模式：本地运行时与模型；详解模式：只读显示当前跟随的 Chat Model */}
      <div className="space-y-2">
        <ServiceAssetRow
          accent={ACCENT}
          title={t('runtimeLabel')}
          subtitle={t('translateRuntimeDesc')}
          ready={Boolean(quick?.runtimeReady)}
          readyLabel={t('runtimeBundledReady')}
          missingLabel={t('runtimeMissing')}
        />
        <ServiceAssetRow
          accent={ACCENT}
          title={t('translateQuickModelLabel')}
          subtitle={quick?.sizeDesc ?? '—'}
          ready={isReady}
          loading={isDownloading}
          readyLabel={t('subtitleModelReady')}
          loadingLabel={t('translateDetailDownloading')}
          missingLabel={t('subtitleModelMissing')}
          downloadLabel={t('translateQuickDownloadBtn')}
          onDownload={handleDownload}
          uninstallShared
          busy={busy || isDownloading}
          t={t}
          onUninstall={async () => {
            setBusy(true);
            try {
              const res = await TranslateServiceAPI.deleteModel();
              if (!res.ok) showMsg({ text: t('modelUninstallFailed'), isError: true });
              await Promise.all([onRefresh(), onRefreshSubtitles()]);
            } finally {
              setBusy(false);
            }
          }}
        />
        <ServiceAssetRow
          accent={ACCENT}
          title={`${t('translateDetailMode')} · ${detailModelLabel}`}
          subtitle={t('translateDetailFollowHint')}
          ready={Boolean(detail?.running)}
          readyLabel={t('translateBaseRunning')}
          missingLabel={t('translateBaseStopped')}
        />
      </div>

      <DownloadProgressBanner
        state={translateDl}
        active={isDownloading}
        accent={ACCENT}
        busy={busy}
        onCancel={handleCancelDownload}
        t={t}
        probingText={t('subtitleProbingSource')}
        cleaningText={t('subtitleCleaningCache')}
        activeTitle={translateDl?.currentModelName || t('translateQuickModelLabel')}
        cancelText={t('subtitleCancelDownloadBtn')}
        selectedSourceLabel={t('subtitleSelectedSourceLabel')}
        completedText={t('translateDownloadCompleted')}
        cancelledText={t('subtitleDownloadCancelled')}
      />

      {/* 基准语言 */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[11px] text-zinc-600 dark:text-zinc-400 font-medium">
            {t('translatorBaseLang')}
          </label>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
            {t('translatorBaseLangDefaultBadge')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, baseLang: 'zh' }))}
            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-all cursor-pointer ${
              form.baseLang !== 'en'
                ? `${palette.chipActive} shadow-xs font-semibold`
                : 'bg-[#f6f8fa] dark:bg-[#18191c] border-black/10 dark:border-[#343740] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {t('translatorBaseLangZh')}
          </button>
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, baseLang: 'en' }))}
            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-all cursor-pointer ${
              form.baseLang === 'en'
                ? `${palette.chipActive} shadow-xs font-semibold`
                : 'bg-[#f6f8fa] dark:bg-[#18191c] border-black/10 dark:border-[#343740] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {t('translatorBaseLangEn')}
          </button>
        </div>
        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
          {t('translatorBaseLangTip')}
        </p>
      </div>

      {msg && (
        <div className={`text-[11px] ${msg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400 font-medium'}`}>
          {msg.text}
        </div>
      )}

      <ServicePrimaryButton
        accent={ACCENT}
        disabled={busy}
        loading={applying}
        onClick={handleApply}
      >
        {applying ? t('translateApplying') : t('translateApplyBtn')}
      </ServicePrimaryButton>

      <ServiceFooterBar
        onReset={handleReset}
        onOpenModelsDir={() => TranslateServiceAPI.openModelsDir()}
        openModelsDirLabel={t('translateOpenModelsDirBtn')}
        extraRight={
          !isReady && !isDownloading ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDownload}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${palette.btn}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('translateQuickDownloadBtn')}</span>
            </button>
          ) : undefined
        }
        t={t}
      />

      <ServiceAdvancedDrawer
        open={advancedOpen}
        onToggle={() => setAdvancedOpen((v) => !v)}
        t={t}
      >
        <IdleTimeoutSelector
          accent={ACCENT}
          value={form.idleUnloadMin}
          onChange={(min) => setForm((prev) => ({ ...prev, idleUnloadMin: min }))}
          t={t}
        />
      </ServiceAdvancedDrawer>
    </ServiceCard>
  );
};
