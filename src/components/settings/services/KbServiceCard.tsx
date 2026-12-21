import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, FileText } from 'lucide-react';
import type { WikiStatusInfo } from '../../../types/chat';
import { WikiAPI } from '../../../services/api';
import { formatArticleCount, type Language } from '../../../i18n';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  SERVICE_STATE_CARD_TEXT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import { CardResetButton, type TranslateFn } from './shared';

const KB_DEFAULT_ZIM_PATH = '~/Library/Application Support/SimpleUI/wiki';
const KB_DEFAULT_PORT = 31236;

interface KbServiceCardProps {
  status: WikiStatusInfo | null;
  activeLang: Language;
  customWikiDir?: string;
  pickedZimPath?: { path: string; nonce: number } | null;
  onStatusChange: (s: WikiStatusInfo) => void;
  t: TranslateFn;
}

export const KbServiceCard: React.FC<KbServiceCardProps> = ({
  status: wikiStatus,
  activeLang,
  customWikiDir,
  pickedZimPath,
  onStatusChange,
  t,
}) => {
  const [customZimPath, setCustomZimPath] = useState(KB_DEFAULT_ZIM_PATH);
  const [kbPort, setKbPort] = useState(String(KB_DEFAULT_PORT));
  const [isApplyingPath, setIsApplyingPath] = useState(false);
  const [isTogglingService, setIsTogglingService] = useState(false);
  const [pathMessage, setPathMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const initializedRef = useRef(false);

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setPathMessage(next);
    msgTimerRef.current = window.setTimeout(() => setPathMessage(null), next.isError ? 5000 : 3500);
  };

  useEffect(() => {
    if (!initializedRef.current && wikiStatus) {
      initializedRef.current = true;
      if (wikiStatus.zimPath) setCustomZimPath(wikiStatus.zimPath);
      else if (customWikiDir) setCustomZimPath(customWikiDir);
      setKbPort(String(wikiStatus.port ?? KB_DEFAULT_PORT));
    }
  }, [wikiStatus, customWikiDir]);

  useEffect(() => {
    if (pickedZimPath?.path) setCustomZimPath(pickedZimPath.path);
  }, [pickedZimPath]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const handleToggleWikiService = async (nextEnabled: boolean) => {
    setIsTogglingService(true);
    try {
      const st = await WikiAPI.setEnabled(nextEnabled);
      onStatusChange(st);
    } finally {
      setIsTogglingService(false);
    }
  };

  const handleBrowseKbFile = () => {
    const bridge = (
      window as unknown as {
        webkit?: { messageHandlers?: { chooseFile?: { postMessage: (m: unknown) => void } } };
      }
    ).webkit?.messageHandlers?.chooseFile;
    if (bridge) {
      bridge.postMessage({
        currentPath: customZimPath,
        callbackKey: 'zim',
        allowedExtensions: ['zim'],
      });
    }
  };

  const handleKbPathSave = async () => {
    if (!customZimPath.trim()) return;
    setIsApplyingPath(true);
    setPathMessage(null);
    try {
      const res = await WikiAPI.saveConfig({ zimPath: customZimPath.trim() }, { saveOnly: true });
      if (res.success !== false) {
        onStatusChange(res);
        showMsg({ text: t('modelServicePathApplied'), isError: false });
      } else {
        showMsg({ text: t('kbPathFileNotFound'), isError: true });
      }
    } catch {
      showMsg({ text: t('kbPathFileNotFound'), isError: true });
    } finally {
      setIsApplyingPath(false);
    }
  };

  const handleKbApply = async () => {
    if (!customZimPath.trim()) return;
    setIsApplyingPath(true);
    setPathMessage(null);
    try {
      const res = await WikiAPI.saveConfig(
        { zimPath: customZimPath.trim(), port: Number(kbPort) || KB_DEFAULT_PORT },
        { restartIfRunning: true }
      );
      if (res.success !== false) {
        onStatusChange(res);
        showMsg({
          text: res.restarted ? t('modelServiceApplyDone') : t('modelServiceApplySaved'),
          isError: false,
        });
      } else {
        showMsg({ text: t('kbPathFileNotFound'), isError: true });
      }
    } catch {
      showMsg({ text: t('kbPathFileNotFound'), isError: true });
    } finally {
      setIsApplyingPath(false);
    }
  };

  const handleKbCardReset = () => {
    setCustomZimPath(KB_DEFAULT_ZIM_PATH);
    setKbPort(String(KB_DEFAULT_PORT));
    setPathMessage(null);
  };

  const cardState = wikiStatus ? deriveServiceState({ status: wikiStatus.status }) : 'offline';

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-[#202127] border border-black/5 dark:border-white/5 space-y-4 shadow-xs">
      <div className="flex items-start justify-between mb-2.5">
        <div className="flex items-center gap-2 pt-0.5">
          <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-[#1f2328] dark:text-[#f1f3f7]">
            {t('wikiKnowledgeBase')}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`} />
            <span className={SERVICE_STATE_CARD_TEXT_CLASS[cardState]}>
              {formatServiceStateText(cardState, t, wikiStatus?.port)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-right leading-tight select-none">
            {cardState === 'online'
              ? (wikiStatus?.articleCount || 0) > 0
                ? `${t('wikiDetailIndexed')} ${formatArticleCount(wikiStatus!.articleCount, activeLang)}`
                : t('wikiDetailConnected')
              : cardState === 'starting'
              ? t('wikiDetailStarting')
              : wikiStatus?.enabled
              ? t('wikiDetailNoZim')
              : t('serviceDisabled')}
          </span>
        </div>
      </div>

      <div
        className={`flex items-center justify-between gap-3 ${
          wikiStatus?.enabled ?? true ? 'pb-3 border-b border-black/5 dark:border-white/5' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => handleToggleWikiService(!(wikiStatus?.enabled ?? true))}
          disabled={isTogglingService}
          className="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-not-allowed"
        >
          <div className="font-medium text-zinc-700 dark:text-zinc-200">
            {t('wikiServiceToggle')}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
            {t('wikiServiceToggleDesc')}
          </div>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={wikiStatus?.enabled ?? true}
          disabled={isTogglingService}
          onClick={() => handleToggleWikiService(!(wikiStatus?.enabled ?? true))}
          className={`relative w-10 h-[22px] rounded-full transition-colors flex-shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none ${
            wikiStatus?.enabled ?? true ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-600'
          }`}
        >
          <span
            className={`absolute top-[2px] left-[2px] w-[18px] h-[18px] rounded-full bg-white shadow transition-transform duration-200 ${
              wikiStatus?.enabled ?? true ? 'translate-x-[18px]' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {(wikiStatus?.enabled ?? true) && (
        <div className="pt-3 mb-1">
          <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            {t('kbPathLabel')}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={customZimPath}
              onChange={(e) => setCustomZimPath(e.target.value)}
              placeholder={t('kbPathPlaceholder')}
              className="flex-1 bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#f1f3f7] font-mono focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={handleBrowseKbFile}
              disabled={isApplyingPath}
              title={t('kbPathBrowse')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-black/10 dark:border-white/10 text-xs font-medium transition-all active:scale-95 disabled:opacity-50 cursor-pointer flex-shrink-0"
            >
              <FileText className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
              <span>{t('kbPathBrowse')}</span>
            </button>
            <button
              type="button"
              onClick={handleKbPathSave}
              disabled={isApplyingPath || !customZimPath.trim()}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 text-white text-xs font-medium transition-all flex items-center gap-1.5 flex-shrink-0"
            >
              {isApplyingPath ? t('kbPathApplying') : t('kbPathApply')}
            </button>
          </div>

          <div className="mt-3">
            <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              {t('svcPortLabel')}
            </label>
            <input
              type="number"
              min={1024}
              max={65535}
              value={kbPort}
              onChange={(e) => setKbPort(e.target.value)}
              className="w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#f1f3f7] font-mono focus:outline-none focus:border-blue-500"
            />
          </div>

          {pathMessage && (
            <div
              className={`mt-1 text-[11px] ${
                pathMessage.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400 font-medium'
              }`}
            >
              {pathMessage.text}
            </div>
          )}

          <button
            type="button"
            onClick={handleKbApply}
            disabled={isApplyingPath || !customZimPath.trim()}
            className="mt-2.5 w-full px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50 text-white text-xs font-medium transition-all"
          >
            {isApplyingPath ? t('modelServiceApplying') : t('modelServiceApplyRestart')}
          </button>

          <CardResetButton onClick={handleKbCardReset} t={t} />
        </div>
      )}
    </div>
  );
};
