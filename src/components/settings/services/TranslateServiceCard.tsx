import React, { useState, useEffect, useRef } from 'react';
import { Languages, Check, Loader2, Download, FolderOpen, KeyRound, Cpu, Eye, EyeOff } from 'lucide-react';
import type { AppSettings, SubtitleServiceStatus, TranslateServiceStatus } from '../../../types/chat';
import { TranslateServiceAPI } from '../../../services/api';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { DownloadProgressBanner } from '../DownloadProgressBanner';
import { CardResetButton, IdleTimeoutSelector, type TranslateFn } from './shared';

// 快速翻译服务：详解模式的 DeepSeek 默认值（与服务端 DEFAULT_TRANSLATE_CONFIG 一致）
const TRANSLATE_DEFAULTS = {
  baseUrl: 'https://api.deepseek.com',
  modelId: 'deepseek-flash',
};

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
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{
    baseLang: 'zh' | 'en';
    detailProvider: 'deepseek' | 'base';
    apiKey: string;
    baseUrl: string;
    modelId: string;
    idleUnloadMin: number;
  }>({
    baseLang: 'zh',
    detailProvider: 'deepseek',
    apiKey: '',
    baseUrl: TRANSLATE_DEFAULTS.baseUrl,
    modelId: TRANSLATE_DEFAULTS.modelId,
    idleUnloadMin: 30,
  });
  const [showKey, setShowKey] = useState(false);
  const [applying, setApplying] = useState(false);
  const [msg, setMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const syncedRef = useRef(false);

  // 只在打开面板时把服务端配置回填到表单，轮询不覆盖用户正在编辑的内容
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
        detailProvider: translateStatus.detailProvider,
        apiKey: '',
        baseUrl: translateStatus.deepseek?.baseUrl || TRANSLATE_DEFAULTS.baseUrl,
        modelId: translateStatus.deepseek?.modelId || TRANSLATE_DEFAULTS.modelId,
        idleUnloadMin: translateStatus.idleUnloadMin ?? 30,
      });
    }
  }, [isOpen, translateStatus]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setMsg(next);
    msgTimerRef.current = window.setTimeout(() => setMsg(null), next.isError ? 5000 : 3500);
  };

  /** 保存配置：基准语言 + 详解后端 + DeepSeek 一起提交（与其他卡片的「应用」一致） */
  const handleApply = async () => {
    setApplying(true);
    setMsg(null);
    try {
      const patch: Parameters<typeof TranslateServiceAPI.updateConfig>[0] = {
        baseLang: form.baseLang,
        detailProvider: form.detailProvider,
        quickIdleUnloadMin: form.idleUnloadMin,
        deepseek: {
          baseUrl: form.baseUrl,
          modelId: form.modelId,
        },
      };
      // API Key 不回传明文：留空表示「保持已有 Key 不变」，只有真输了新 Key 才下发
      const typedKey = form.apiKey.trim();
      if (typedKey && patch.deepseek) patch.deepseek.apiKey = typedKey;
      const res = await TranslateServiceAPI.updateConfig(patch);
      if (res.ok) {
        showMsg({ text: t('translateConfigSaved'), isError: false });
        setForm((prev) => ({ ...prev, apiKey: '' }));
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
      detailProvider: 'deepseek',
      apiKey: '',
      baseUrl: TRANSLATE_DEFAULTS.baseUrl,
      modelId: TRANSLATE_DEFAULTS.modelId,
      idleUnloadMin: 30,
    });
    setMsg(null);
    // 「复制文本快速翻译」是即时生效开关，恢复默认必须同步关掉（默认值 = false）
    onSave?.({ ...settings, translatorClipboardQuickTranslate: false });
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
  // 下载进度直接引用字幕服务的 downloadState，但只有「正在下载翻译模型」才算本卡片下载中
  const translateDl = quick?.downloadState;
  const isDownloading = Boolean(
    translateDl?.active &&
      (translateDl.targetModel === 'translate' || translateDl.currentModelKey === 'translate')
  );
  const cardState = translateStatus
    ? deriveServiceState({
        running: quick?.serverReady,
        loading: Boolean(quick?.starting),
        loaded: isReady,
      })
    : 'offline';

  return (
    <div
      data-translate-card="1"
      className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs"
    >
      {/* 头部：标题 + 引擎徽标 + 运行状态指示 */}
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2 pt-0.5">
          <Languages className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('translateServiceTitle')}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium">
            {t('translateEngineTag')}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`}
            />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[cardState]}>
              {formatServiceStateText(cardState, t, quick?.port)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {isDownloading
              ? `${t('translateDetailDownloading')} (${(translateDl?.progressPercent || 0).toFixed(1)}%)`
              : quick?.starting
              ? t('translateDetailLoading')
              : quick?.serverReady
              ? t('translateDetailActive')
              : isReady
              ? t('translateDetailStandby')
              : t('translateDetailMissing')}
          </span>
        </div>
      </div>

      {/* 功能定位与快捷键横幅 */}
      <div className="flex items-center justify-between gap-2 mb-3 px-2.5 py-2 rounded-lg bg-indigo-500/5 dark:bg-indigo-500/10 border border-indigo-500/20">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
            {t('translateLifecycleTitle')}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
            {t('translatorGlobalShortcutTip')}
          </div>
        </div>
        <kbd className="flex-shrink-0 px-2 py-1 rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#202127] text-[10px] font-mono text-zinc-700 dark:text-zinc-200 whitespace-nowrap shadow-sm">
          {t('translateHotkeyTrigger')}
        </kbd>
      </div>

      {/* 复制文本快速翻译（默认关闭；与划选翻译互相独立） */}
      <div className="flex items-center justify-between gap-3 mb-3 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
              {t('translatorClipboardQuickTitle')}
            </span>
            {!settings.translatorClipboardQuickTranslate && (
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
          aria-checked={settings.translatorClipboardQuickTranslate === true}
          onClick={() =>
            onSave?.({
              ...settings,
              translatorClipboardQuickTranslate: !(settings.translatorClipboardQuickTranslate === true),
            })
          }
          className={`relative w-10 h-[22px] rounded-full transition-colors flex-shrink-0 cursor-pointer focus:outline-none ${
            settings.translatorClipboardQuickTranslate === true
              ? 'bg-indigo-600'
              : 'bg-zinc-300 dark:bg-zinc-600'
          }`}
        >
          <span
            className={`absolute top-[2px] left-[2px] w-[18px] h-[18px] rounded-full bg-white shadow transition-transform duration-200 ${
              settings.translatorClipboardQuickTranslate === true
                ? 'translate-x-[18px]'
                : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* 内置运行环境与模型状态 */}
      <div className="space-y-2 mb-3">
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                quick?.runtimeReady ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {t('runtimeLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                {t('translateRuntimeDesc')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {quick?.runtimeReady ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                <Check className="w-3 h-3" />
                <span>{t('runtimeBundledReady')}</span>
              </span>
            ) : (
              <span className="text-[10px] text-red-500 font-medium">{t('runtimeMissing')}</span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                isReady
                  ? 'bg-emerald-500'
                  : isDownloading
                  ? 'bg-indigo-500 animate-pulse'
                  : 'bg-red-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                {t('translateQuickModelLabel')}
              </div>
              <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono truncate">
                {quick?.sizeDesc ?? '—'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {isReady ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                <Check className="w-3 h-3" />
                <span>{t('subtitleModelReady')}</span>
              </span>
            ) : isDownloading ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>{t('translateDetailDownloading')}</span>
              </span>
            ) : (
              <>
                <span className="text-[10px] text-red-500 font-medium">
                  {t('subtitleModelMissing')}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDownload}
                  className="px-2 py-1 rounded-md text-[11px] font-medium transition-all active:scale-95 disabled:opacity-50 text-white bg-indigo-600 hover:bg-indigo-500 cursor-pointer"
                >
                  {t('translateQuickDownloadBtn')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 自动测速与实时下载进度面板 */}
      <DownloadProgressBanner
        state={translateDl}
        active={isDownloading}
        accent="indigo"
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
        spacing="bottom"
      />

      {/* 详解模式：后端选择与 DeepSeek 配置 */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">
            {t('translateDetailMode')}
          </label>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
            {t('translateDetailLockedHint')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-2">
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, detailProvider: 'deepseek' }))}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-all cursor-pointer ${
              form.detailProvider !== 'base'
                ? 'bg-sky-500/10 border-sky-500/40 text-sky-700 dark:text-sky-300 font-semibold'
                : 'bg-[#f6f8fa] dark:bg-[#18191c] border-black/10 dark:border-[#343740] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <KeyRound className="w-3 h-3" />
            <span>{t('translateDetailDeepseek')}</span>
          </button>
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, detailProvider: 'base' }))}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-all cursor-pointer ${
              form.detailProvider === 'base'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                : 'bg-[#f6f8fa] dark:bg-[#18191c] border-black/10 dark:border-[#343740] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Cpu className="w-3 h-3" />
            <span>{t('translateDetailBaseService')}</span>
          </button>
        </div>

        {form.detailProvider === 'base' ? (
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                  translateStatus?.base?.running ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                  {translateStatus?.base?.engine === 'mference'
                    ? 'Mference · Qwen 3.6 35B-A3B'
                    : 'TurboFieldfare · Gemma 4 26B'}
                </div>
                <div className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">
                  {translateStatus?.base?.running
                    ? t('translateBaseRunning')
                    : t('translateBaseStopped')}
                </div>
              </div>
            </div>
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-snug max-w-[48%]">
              {t('translateBaseServiceHint')}
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <div>
              <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                {t('translateDeepseekKeyLabel')}
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={form.apiKey}
                  onChange={(e) => setForm((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={
                    translateStatus?.deepseek?.configured
                      ? translateStatus.deepseek.apiKeyMasked
                      : t('translateDeepseekKeyPlaceholder')
                  }
                  className="w-full bg-[#f6f8fa] dark:bg-[#18191c] border border-black/10 dark:border-[#343740] rounded-lg pl-2.5 pr-8 py-1.5 text-[11px] text-[#1f2328] dark:text-[#e2e5eb] focus:border-indigo-500 focus:outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                  title={showKey ? t('hidePassword') : t('showPassword')}
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('translateDeepseekBaseUrlLabel')}
                </label>
                <input
                  type="text"
                  value={form.baseUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, baseUrl: e.target.value }))}
                  placeholder={TRANSLATE_DEFAULTS.baseUrl}
                  className="w-full bg-[#f6f8fa] dark:bg-[#18191c] border border-black/10 dark:border-[#343740] rounded-lg px-2.5 py-1.5 text-[11px] text-[#1f2328] dark:text-[#e2e5eb] focus:border-indigo-500 focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">
                  {t('translateDeepseekModelLabel')}
                </label>
                <input
                  type="text"
                  value={form.modelId}
                  onChange={(e) => setForm((prev) => ({ ...prev, modelId: e.target.value }))}
                  placeholder={TRANSLATE_DEFAULTS.modelId}
                  className="w-full bg-[#f6f8fa] dark:bg-[#18191c] border border-black/10 dark:border-[#343740] rounded-lg px-2.5 py-1.5 text-[11px] text-[#1f2328] dark:text-[#e2e5eb] focus:border-indigo-500 focus:outline-none font-mono"
                />
              </div>
            </div>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500 leading-snug">
              {t('translateDeepseekIndependentHint')}
            </p>
          </div>
        )}
      </div>

      {/* 基准语言 */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">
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
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm font-semibold'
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
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm font-semibold'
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

      {/* 闲置自动卸载时间选择器（默认 30 分钟） */}
      <div className="pt-2 border-t border-black/5 dark:border-white/5">
        <IdleTimeoutSelector
          value={form.idleUnloadMin}
          onChange={(min) => setForm((prev) => ({ ...prev, idleUnloadMin: min }))}
          t={t}
        />
      </div>

      {/* 保存配置按钮与反馈 */}
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          disabled={busy || applying}
          onClick={handleApply}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] disabled:opacity-50 text-white font-medium shadow-sm transition-all cursor-pointer"
        >
          {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{applying ? t('translateApplying') : t('translateApplyBtn')}</span>
        </button>
        {msg && (
          <span
            className={`text-xs ${
              msg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {msg.text}
          </span>
        )}
      </div>

      {/* 快捷动作按钮栏 */}
      <div className="mt-3 flex items-center gap-2 mb-3">
        {!isReady && !isDownloading && (
          <button
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-medium transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('translateQuickDownloadBtn')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => TranslateServiceAPI.openModelsDir()}
          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>{t('translateOpenModelsDirBtn')}</span>
        </button>
      </div>

      <CardResetButton onClick={handleReset} t={t} />
    </div>
  );
};
