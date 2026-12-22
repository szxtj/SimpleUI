import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AppSettings } from '../../types/chat';
import { DEFAULT_SETTINGS } from '../../services/storage';
import { resolveLanguage, translations, Language, TranslationKeys } from '../../i18n';
import { AppWindow, HardDrive, FolderOpen, Trash2, RefreshCw, RotateCcw } from 'lucide-react';
import { CardResetButton, ServiceCard, ServicePrimaryButton, SERVICE_ACCENTS, SETTINGS_TAB_ACCENTS } from './services/shared';
import {
  getStorageOverview,
  openMediaDir,
  openModelsDir,
  triggerMediaGC,
  cleanTtsOrphans,
  cleanStaleStaging,
  getTrashSessions,
  restoreTrashSession,
  deleteTrashSession,
  emptyTrashSessions,
  DEFAULT_MEDIA_GC_GRACE_SECONDS,
  StorageOverview,
  TrashSessionSummary,
} from '../../services/mediaCleanup';
import { SettingsTabId } from './types';

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

interface AppSettingsPanelProps {
  activeTab: SettingsTabId;
  isOpen: boolean;
  settings: AppSettings;
  onSave: (settings: AppSettings) => void;
}

export const AppSettingsPanel: React.FC<AppSettingsPanelProps> = ({
  activeTab,
  isOpen,
  settings,
  onSave,
}) => {
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>(() => settings?.theme || 'system');
  const [language, setLanguage] = useState<'system' | 'zh' | 'en'>(() => settings?.language || 'system');
  const [spotlightResetMinutes, setSpotlightResetMinutes] = useState<number>(
    () => settings?.spotlightResetMinutes ?? 15
  );

  const activeLang: Language = useMemo(() => resolveLanguage(language), [language]);

  const t = useMemo(() => {
    return (key: TranslationKeys) => {
      const dict = translations[activeLang] || translations.zh;
      return dict[key] || translations.zh[key] || key;
    };
  }, [activeLang]);

  // 统一存储统计与两段式清理状态
  const [overview, setOverview] = useState<StorageOverview | null>(null);
  const [trashItems, setTrashItems] = useState<TrashSessionSummary[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [storageMsg, setStorageMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const [trashMsg, setTrashMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const confirmTimer = useRef<number | null>(null);

  const refreshStorage = React.useCallback(async () => {
    const [data, trashRes] = await Promise.all([
      getStorageOverview(DEFAULT_MEDIA_GC_GRACE_SECONDS),
      getTrashSessions(),
    ]);
    setOverview(data);
    if (trashRes) setTrashItems(trashRes.items);
    return data;
  }, []);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  useEffect(() => {
    if (!isOpen) return;
    const current = settingsRef.current;
    if (!current) return;
    setTheme(current.theme || 'system');
    setLanguage(current.language || 'system');
    setSpotlightResetMinutes(current.spotlightResetMinutes ?? 15);
  }, [isOpen]);

  useEffect(() => {
    if (activeTab === 'storage') {
      refreshStorage();
    }
  }, [activeTab, refreshStorage]);

  useEffect(() => () => {
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
  }, []);

  const requestConfirm = (key: string): boolean => {
    if (confirmKey === key) {
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
      setConfirmKey(null);
      return true;
    }
    setConfirmKey(key);
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    confirmTimer.current = window.setTimeout(() => setConfirmKey(null), 4000);
    return false;
  };

  const handleCleanMedia = async () => {
    if (busyKey || !requestConfirm('media')) return;
    setBusyKey('media');
    setStorageMsg(null);
    try {
      const res = await triggerMediaGC(DEFAULT_MEDIA_GC_GRACE_SECONDS);
      if (!res) {
        setStorageMsg({ text: t('settingsCleanFailed'), isError: true });
      } else if (res.deletedCount === 0) {
        setStorageMsg({ text: t('mediaCleanEmpty') });
      } else {
        setStorageMsg({
          text:
            activeLang === 'zh'
              ? `已清理 ${res.deletedCount} 个图片文件，释放 ${res.freedMB} MB`
              : `Removed ${res.deletedCount} image${res.deletedCount === 1 ? '' : 's'}, freed ${res.freedMB} MB`,
        });
      }
      await refreshStorage();
    } finally {
      setBusyKey(null);
    }
  };

  const handleCleanTts = async () => {
    if (busyKey || !requestConfirm('tts')) return;
    setBusyKey('tts');
    setStorageMsg(null);
    try {
      const res = await cleanTtsOrphans(DEFAULT_MEDIA_GC_GRACE_SECONDS);
      if (!res) {
        setStorageMsg({ text: t('settingsCleanFailed'), isError: true });
      } else if (res.deletedCount === 0) {
        setStorageMsg({ text: t('mediaCleanEmpty') });
      } else {
        setStorageMsg({
          text:
            activeLang === 'zh'
              ? `已清理 ${res.deletedCount} 个过期音频，释放 ${res.freedMB} MB`
              : `Removed ${res.deletedCount} orphan audio file${res.deletedCount === 1 ? '' : 's'}, freed ${res.freedMB} MB`,
        });
      }
      if (res?.overview) setOverview(res.overview);
      else await refreshStorage();
    } finally {
      setBusyKey(null);
    }
  };

  const handleCleanStaging = async () => {
    if (busyKey || !requestConfirm('staging')) return;
    setBusyKey('staging');
    setStorageMsg(null);
    try {
      const res = await cleanStaleStaging();
      if (!res) {
        setStorageMsg({ text: t('settingsCleanFailed'), isError: true });
      } else if (res.removedDirs === 0) {
        setStorageMsg({ text: t('mediaCleanEmpty') });
      } else {
        setStorageMsg({
          text:
            activeLang === 'zh'
              ? `已清理 ${res.removedDirs} 个下载暂存目录`
              : `Removed ${res.removedDirs} staging director${res.removedDirs === 1 ? 'y' : 'ies'}`,
        });
      }
      if (res?.overview) setOverview(res.overview);
      else await refreshStorage();
    } finally {
      setBusyKey(null);
    }
  };

  const handleRestoreTrash = async (item: TrashSessionSummary) => {
    if (busyKey) return;
    setBusyKey(`restore:${item.id}`);
    setTrashMsg(null);
    try {
      const res = await restoreTrashSession(item.id);
      if (!res?.ok) {
        setTrashMsg({ text: t('storageTrashActionFailed'), isError: true });
      } else {
        setTrashMsg({
          text:
            activeLang === 'zh'
              ? `已恢复「${item.title}」`
              : `Restored "${item.title}"`,
        });
        if (res.trash) setTrashItems(res.trash);
      }
      await refreshStorage();
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteTrashItem = async (item: TrashSessionSummary) => {
    const key = `trash:${item.id}`;
    if (busyKey || !requestConfirm(key)) return;
    setBusyKey(key);
    setTrashMsg(null);
    try {
      const res = await deleteTrashSession(item.id);
      if (!res?.ok) {
        setTrashMsg({ text: t('storageTrashActionFailed'), isError: true });
      } else {
        setTrashMsg({
          text:
            activeLang === 'zh'
              ? `已彻底删除「${item.title}」`
              : `Permanently deleted "${item.title}"`,
        });
        if (res.trash) setTrashItems(res.trash);
      }
      await refreshStorage();
    } finally {
      setBusyKey(null);
    }
  };

  const handleEmptyTrash = async () => {
    if (busyKey || trashItems.length === 0 || !requestConfirm('trash-empty')) return;
    setBusyKey('trash-empty');
    setTrashMsg(null);
    try {
      const res = await emptyTrashSessions();
      if (!res?.ok) {
        setTrashMsg({ text: t('storageTrashActionFailed'), isError: true });
      } else {
        setTrashMsg({
          text:
            activeLang === 'zh'
              ? `已清空回收站（${res.deletedCount} 个对话）`
              : `Emptied recycle bin (${res.deletedCount} chat${res.deletedCount === 1 ? '' : 's'})`,
        });
        setTrashItems([]);
      }
      await refreshStorage();
    } finally {
      setBusyKey(null);
    }
  };

  const handleAppCardReset = () => {
    setTheme(DEFAULT_SETTINGS.theme || 'system');
    setLanguage(DEFAULT_SETTINGS.language || 'system');
    setSpotlightResetMinutes(DEFAULT_SETTINGS.spotlightResetMinutes ?? 15);
  };

  const handleSaveGeneral = () => {
    onSave({
      ...settings,
      theme,
      language,
      spotlightResetMinutes,
    });
  };

  const generalAccent = SETTINGS_TAB_ACCENTS.general;
  const generalPalette = SERVICE_ACCENTS[generalAccent];

  return (
    <div className="space-y-5 text-xs">
      {/* 1. 常规与外观 (General & Appearance) */}
      {activeTab === 'general' && (
        <div className="space-y-4">
          <ServiceCard>
            <div className="flex items-center gap-2 mb-1">
              <AppWindow className={`w-4 h-4 ${generalPalette.icon}`} />
              <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
                {t('tabGeneral')}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium mb-1.5 text-zinc-600 dark:text-[#9aa0ac]">
                  {t('themeLabel')}
                </label>
                <select
                  value={theme || 'system'}
                  onChange={(e) => setTheme(e.target.value as 'system' | 'light' | 'dark')}
                  className={`w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-[#343740] rounded-xl px-3 py-2 text-[#1f2328] dark:text-[#e2e5eb] ${generalPalette.focus} focus:outline-none cursor-pointer`}
                >
                  <option value="system">{t('themeSystem')}</option>
                  <option value="light">{t('themeLight')}</option>
                  <option value="dark">{t('themeDark')}</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5 text-zinc-600 dark:text-[#9aa0ac]">
                  {t('languageLabel')}
                </label>
                <select
                  value={language || 'system'}
                  onChange={(e) => setLanguage(e.target.value as 'system' | 'zh' | 'en')}
                  className={`w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-[#343740] rounded-xl px-3 py-2 text-[#1f2328] dark:text-[#e2e5eb] ${generalPalette.focus} focus:outline-none cursor-pointer`}
                >
                  <option value="system">{t('langSystem')}</option>
                  <option value="zh">{t('langZh')}</option>
                  <option value="en">{t('langEn')}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1.5 text-zinc-600 dark:text-[#9aa0ac]">
                {t('spotlightResetLabel')}
              </label>
              <select
                value={spotlightResetMinutes ?? 15}
                onChange={(e) => setSpotlightResetMinutes(Number(e.target.value))}
                className={`w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-[#343740] rounded-xl px-3 py-2 text-[#1f2328] dark:text-[#e2e5eb] ${generalPalette.focus} focus:outline-none cursor-pointer`}
              >
                <option value={5}>{t('spotlightReset5m')}</option>
                <option value={15}>{t('spotlightReset15m')}</option>
                <option value={30}>{t('spotlightReset30m')}</option>
                <option value={60}>{t('spotlightReset60m')}</option>
                <option value={0}>{t('spotlightResetNever')}</option>
              </select>
              <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('spotlightResetTip')}
              </p>
            </div>

            <ServicePrimaryButton accent={generalAccent} onClick={handleSaveGeneral}>
              {t('saveSettings')}
            </ServicePrimaryButton>
            <CardResetButton onClick={handleAppCardReset} t={t} compact />
          </ServiceCard>
        </div>
      )}

      {/* 2. 存储与空间 (统一展示模型 / 媒体 / TTS 缓存 / 对话 / 索引 / 暂存残留) */}
      {activeTab === 'storage' && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
                <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
                  {t('storageTotalTitle')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold font-mono text-[#1f2328] dark:text-[#f1f3f7]">
                  {overview ? formatSize(overview.totalBytes) : '—'}
                </span>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={async () => {
                    setBusyKey('refresh');
                    try { await refreshStorage(); } finally { setBusyKey(null); }
                  }}
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyKey === 'refresh' ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* 分类占用明细 */}
            <div className="space-y-2">
              {/* 本地模型 */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#1f2328] dark:text-[#f1f3f7]">
                    {t('storageModelsTitle')}
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                    {overview?.models.items.length
                      ? overview.models.items.map((m) => `${m.name} (${formatSize(m.bytes)})`).join(' · ')
                      : t('storageModelsDesc')}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-mono font-semibold text-[#1f2328] dark:text-[#f1f3f7]">
                    {overview ? formatSize(overview.models.bytes) : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openModelsDir()}
                    title={t('storageOpenModelsDir')}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 聊天图片 media */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#1f2328] dark:text-[#f1f3f7]">
                    {t('storageMediaTitle')}
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    {overview
                      ? `${overview.media.fileCount} · ${t('storageReclaimable')} ${overview.media.orphanCount} (${formatSize(overview.media.orphanBytes)})${
                          overview.media.protectedRecentCount > 0
                            ? ` · ${overview.media.protectedRecentCount} ${t('storageRecentProtected')}`
                            : ''
                        }`
                      : '—'}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-mono font-semibold text-[#1f2328] dark:text-[#f1f3f7]">
                    {overview ? formatSize(overview.media.bytes) : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openMediaDir()}
                    title={t('mediaOpenDir')}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCleanMedia}
                    disabled={!overview || overview.media.orphanCount === 0 || busyKey !== null}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                      confirmKey === 'media'
                        ? 'bg-red-500 hover:bg-red-600 text-white'
                        : 'bg-white dark:bg-[#202127] hover:bg-black/5 dark:hover:bg-white/10 text-zinc-700 dark:text-[#cfd3dc] border border-black/10 dark:border-white/10'
                    } disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{confirmKey === 'media' ? t('mediaCleanConfirm') : t('mediaCleanUnused')}</span>
                  </button>
                </div>
              </div>

              {/* TTS 音频缓存 */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#1f2328] dark:text-[#f1f3f7]">
                    {t('storageTtsTitle')}
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    {overview
                      ? `${overview.ttsOutput.fileCount} · ${t('storageReclaimable')} ${overview.ttsOutput.orphanCount} (${formatSize(overview.ttsOutput.orphanBytes)})`
                      : '—'}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-mono font-semibold text-[#1f2328] dark:text-[#f1f3f7]">
                    {overview ? formatSize(overview.ttsOutput.bytes) : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCleanTts}
                    disabled={!overview || overview.ttsOutput.orphanCount === 0 || busyKey !== null}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                      confirmKey === 'tts'
                        ? 'bg-red-500 hover:bg-red-600 text-white'
                        : 'bg-white dark:bg-[#202127] hover:bg-black/5 dark:hover:bg-white/10 text-zinc-700 dark:text-[#cfd3dc] border border-black/10 dark:border-white/10'
                    } disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{confirmKey === 'tts' ? t('mediaCleanConfirm') : t('storageTtsClean')}</span>
                  </button>
                </div>
              </div>

              {/* 暂存残留（仅在存在残留时高亮清理） */}
              {overview && overview.staging.bytes > 0 && (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {t('storageStagingTitle')}
                    </div>
                    <div className="text-[10px] text-amber-600/80 dark:text-amber-400/80">
                      {overview.staging.dirs} {t('storageDirsSuffix')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-300">
                      {formatSize(overview.staging.bytes)}
                    </span>
                    <button
                      type="button"
                      onClick={handleCleanStaging}
                      disabled={busyKey !== null}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                        confirmKey === 'staging'
                          ? 'bg-red-500 hover:bg-red-600 text-white'
                          : 'bg-white dark:bg-[#202127] hover:bg-black/5 dark:hover:bg-white/10 text-zinc-700 dark:text-[#cfd3dc] border border-black/10 dark:border-white/10'
                      } disabled:opacity-40 disabled:cursor-not-allowed`}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{confirmKey === 'staging' ? t('mediaCleanConfirm') : t('storageStagingClean')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 只读项：对话历史 + 文件夹索引 */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">{t('storageSessionsTitle')}</span>
                  <span className="text-[11px] font-mono font-medium text-[#1f2328] dark:text-[#f1f3f7]">
                    {overview ? formatSize(overview.sessions.bytes) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">{t('storageFolderIndexTitle')}</span>
                  <span className="text-[11px] font-mono font-medium text-[#1f2328] dark:text-[#f1f3f7]">
                    {overview ? formatSize(overview.folderIndex.bytes) : '—'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {t('mediaStorageDesc')}
            </p>

            {storageMsg && (
              <div
                className={`text-xs font-medium ${
                  storageMsg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {storageMsg.text}
              </div>
            )}
          </div>

          {/* 对话回收站（30 天保留，启动自动彻底删除） */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Trash2 className={`w-4 h-4 flex-shrink-0 ${SERVICE_ACCENTS[SETTINGS_TAB_ACCENTS.storage].icon}`} />
                <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7] truncate">
                  {t('storageTrashTitle')}
                </span>
                {trashItems.length > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${SERVICE_ACCENTS[SETTINGS_TAB_ACCENTS.storage].badge}`}>
                    {trashItems.length}
                    {overview?.trash?.bytes ? ` · ${formatSize(overview.trash.bytes)}` : ''}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleEmptyTrash}
                disabled={trashItems.length === 0 || busyKey !== null}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer flex-shrink-0 ${
                  confirmKey === 'trash-empty'
                    ? 'bg-red-500 hover:bg-red-600 text-white'
                    : 'bg-[#f6f8fa] dark:bg-[#18191c] hover:bg-black/5 dark:hover:bg-white/10 text-zinc-700 dark:text-[#cfd3dc] border border-black/10 dark:border-white/10'
                } disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                <Trash2 className="w-3 h-3" />
                <span>{confirmKey === 'trash-empty' ? t('storageTrashConfirmEmpty') : t('storageTrashEmptyBtn')}</span>
              </button>
            </div>

            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {t('storageTrashDesc')}
            </p>

            {trashItems.length === 0 ? (
              <div className="py-5 text-center text-[11px] text-zinc-400 dark:text-zinc-500 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
                {t('storageTrashEmpty')}
              </div>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                {trashItems.map((item) => {
                  const delKey = `trash:${item.id}`;
                  const confirming = confirmKey === delKey;
                  const expiringSoon = item.remainingDays <= 3;
                  const remainingLabel =
                    activeLang === 'zh'
                      ? item.remainingDays === 0
                        ? '即将清理'
                        : `剩 ${item.remainingDays} 天`
                      : item.remainingDays === 0
                      ? 'Due'
                      : `${item.remainingDays}d left`;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-[#1f2328] dark:text-[#f1f3f7] truncate" title={item.title}>
                          {item.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex-wrap">
                          <span>
                            {item.messageCount} {t('storageTrashItemCountSuffix')}
                          </span>
                          {item.imageCount > 0 && (
                            <>
                              <span>·</span>
                              <span>
                                {item.imageCount} {t('storageTrashImageSuffix')}
                              </span>
                            </>
                          )}
                          <span>·</span>
                          <span className={expiringSoon ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}>
                            {remainingLabel}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRestoreTrash(item)}
                          disabled={busyKey !== null}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-white dark:bg-[#202127] hover:bg-black/5 dark:hover:bg-white/10 text-zinc-700 dark:text-[#cfd3dc] border border-black/10 dark:border-white/10 transition-all cursor-pointer disabled:opacity-40"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{t('storageTrashRestore')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTrashItem(item)}
                          disabled={busyKey !== null}
                          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                            confirming
                              ? 'bg-red-500 hover:bg-red-600 text-white'
                              : 'text-zinc-400 hover:text-red-500 hover:bg-red-500/10'
                          } disabled:opacity-40`}
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{confirming ? t('storageTrashConfirmDelete') : t('storageTrashDelete')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {trashMsg && (
              <div
                className={`text-xs font-medium ${
                  trashMsg.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {trashMsg.text}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
