import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, FileText, ExternalLink, X, Loader2 } from 'lucide-react';
import type { WikiStatusInfo } from '../../../types/chat';
import { WikiAPI } from '../../../services/api';
import { formatArticleCount, type Language } from '../../../i18n';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  deriveServiceState,
  formatServiceStateText,
} from '../../../utils/serviceState';
import {
  SERVICE_ACCENTS,
  SETTINGS_TAB_ACCENTS,
  ServiceCard,
  ServiceCardHeader,
  ServiceSecondaryButton,
  ServiceFooterBar,
  ServiceAdvancedDrawer,
  openExternalUrl,
  type TranslateFn,
} from './shared';

const ACCENT = SETTINGS_TAB_ACCENTS['svc-kb'];
const KB_DEFAULT_PORT = 31236;
const KIWIX_LIBRARY_URL = 'https://library.kiwix.org';

function splitFilePath(fullPath: string): { name: string; dir: string; fullPath: string } {
  const clean = fullPath.trim();
  const idx = clean.lastIndexOf('/');
  if (idx === -1) return { name: clean, dir: clean, fullPath: clean };
  return {
    name: clean.slice(idx + 1) || clean,
    dir: idx === 0 ? '/' : clean.slice(0, idx),
    fullPath: clean,
  };
}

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
  pickedZimPath,
  onStatusChange,
  t,
}) => {
  const palette = SERVICE_ACCENTS[ACCENT];
  const [kbPort, setKbPort] = useState(String(KB_DEFAULT_PORT));
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [pathMessage, setPathMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const msgTimerRef = useRef<number | null>(null);
  const initializedRef = useRef(false);
  const lastPickedNonceRef = useRef<number>(pickedZimPath?.nonce ?? 0);

  const showMsg = (next: { text: string; isError: boolean }) => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    setPathMessage(next);
    msgTimerRef.current = window.setTimeout(() => setPathMessage(null), next.isError ? 5000 : 3500);
  };

  useEffect(() => {
    if (!initializedRef.current && wikiStatus) {
      initializedRef.current = true;
      setKbPort(String(wikiStatus.port ?? KB_DEFAULT_PORT));
    }
  }, [wikiStatus]);

  useEffect(() => {
    if (!pickedZimPath?.path || pickedZimPath.nonce === lastPickedNonceRef.current) return;
    lastPickedNonceRef.current = pickedZimPath.nonce;
    let cancelled = false;
    (async () => {
      setIsApplying(true);
      setPathMessage(null);
      try {
        const res = await WikiAPI.saveConfig({
          zimPath: pickedZimPath.path,
          port: Number(kbPort) || KB_DEFAULT_PORT,
        });
        if (cancelled) return;
        if (res.success !== false) {
          onStatusChange(res);
          showMsg({
            text: res.connected ? t('modelServiceApplyDone') : t('modelServiceApplySaved'),
            isError: false,
          });
        } else {
          showMsg({ text: t('kbPathFileNotFound'), isError: true });
        }
      } catch {
        if (!cancelled) showMsg({ text: t('kbPathFileNotFound'), isError: true });
      } finally {
        if (!cancelled) setIsApplying(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pickedZimPath, kbPort, onStatusChange, t]);

  useEffect(() => () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
  }, []);

  const selectedPath = (wikiStatus?.zimPath || '').trim();
  const cardState = wikiStatus ? deriveServiceState({ status: wikiStatus.status }) : 'standby';

  const handleBrowseKbFile = () => {
    const bridge = (
      window as unknown as {
        webkit?: { messageHandlers?: { chooseFile?: { postMessage: (m: unknown) => void } } };
      }
    ).webkit?.messageHandlers?.chooseFile;
    if (bridge) {
      bridge.postMessage({
        currentPath: selectedPath,
        callbackKey: 'zim',
        allowedExtensions: ['zim'],
      });
    }
  };

  const handleClearFile = async () => {
    setIsApplying(true);
    setPathMessage(null);
    try {
      const res = await WikiAPI.saveConfig({ clear: true });
      onStatusChange(res);
    } finally {
      setIsApplying(false);
    }
  };

  const handleSavePort = async () => {
    setIsApplying(true);
    setPathMessage(null);
    try {
      const res = await WikiAPI.saveConfig({ port: Number(kbPort) || KB_DEFAULT_PORT });
      if (res.success !== false) {
        onStatusChange(res);
        showMsg({
          text: res.restarted ? t('modelServiceApplyDone') : t('modelServiceApplySaved'),
          isError: false,
        });
      }
    } finally {
      setIsApplying(false);
    }
  };

  const handleKbCardReset = async () => {
    setKbPort(String(KB_DEFAULT_PORT));
    setPathMessage(null);
    setIsApplying(true);
    try {
      const res = await WikiAPI.saveConfig({ clear: true, port: KB_DEFAULT_PORT });
      onStatusChange(res);
    } finally {
      setIsApplying(false);
    }
  };

  const sublabel =
    cardState === 'online'
      ? (wikiStatus?.articleCount || 0) > 0
        ? `${t('wikiDetailIndexed')} ${formatArticleCount(wikiStatus!.articleCount, activeLang)}`
        : undefined
      : cardState === 'starting'
      ? t('wikiDetailStarting')
      : cardState === 'offline'
      ? t('wikiDetailFileMissing')
      : undefined;

  const fileInfo = selectedPath ? splitFilePath(selectedPath) : null;
  const detectedLang =
    cardState === 'online' && wikiStatus?.language
      ? wikiStatus.language.trim().toLowerCase()
      : null;
  const langBadgeLabel = detectedLang ? detectedLang.toUpperCase() : null;
  const isOptimizedLang = detectedLang === 'zh' || detectedLang === 'en';
  const langBadgeTitle =
    detectedLang === 'zh'
      ? t('kbLangBadgeZhTitle')
      : detectedLang === 'en'
      ? t('kbLangBadgeEnTitle')
      : t('kbLangBadgeOtherTitle');

  return (
    <ServiceCard>
      <ServiceCardHeader
        icon={<BookOpen className="w-4 h-4" />}
        title={t('wikiKnowledgeBase')}
        accent={ACCENT}
        state={cardState}
        stateText={formatServiceStateText(cardState, t, wikiStatus?.port)}
        sublabel={sublabel}
      />

      {/* 单一 .zim 文件选择区（无开关、无手动路径输入框） */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            {t('kbPathLabel')}
          </label>
          {fileInfo && (
            <button
              type="button"
              onClick={() => openExternalUrl(KIWIX_LIBRARY_URL)}
              title={KIWIX_LIBRARY_URL}
              className={`inline-flex items-center gap-1 text-[10px] ${palette.text} hover:underline cursor-pointer flex-shrink-0`}
            >
              <ExternalLink className="w-3 h-3" />
              <span>library.kiwix.org</span>
            </button>
          )}
        </div>

        {fileInfo ? (
          <div className="flex items-start justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span
                className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[cardState]}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="text-xs font-medium text-[#1f2328] dark:text-[#f1f3f7] truncate">
                    {fileInfo.name}
                  </div>
                  {langBadgeLabel && (
                    <span
                      title={langBadgeTitle}
                      className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-medium flex-shrink-0 ${
                        isOptimizedLang
                          ? palette.badge
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                      }`}
                    >
                      {langBadgeLabel}
                    </span>
                  )}
                </div>
                <div
                  className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 break-all mt-0.5 leading-relaxed"
                  title={fileInfo.fullPath}
                >
                  {fileInfo.dir}
                </div>
                {cardState === 'offline' && (
                  <div className="text-[10px] text-red-500 mt-1">
                    {t('wikiDetailFileMissing')}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0 pt-0.5">
              <ServiceSecondaryButton
                onClick={handleBrowseKbFile}
                disabled={isApplying}
                icon={
                  isApplying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-500 dark:text-zinc-400" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  )
                }
              >
                {t('kbChangeFile')}
              </ServiceSecondaryButton>
              <button
                type="button"
                onClick={handleClearFile}
                disabled={isApplying}
                title={t('kbClearFile')}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-40"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-3 py-3 rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-dashed border-black/15 dark:border-white/15">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {t('kbNoFileSelected')}
                </div>
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {t('kbNoFileSelectedHint')}
                </div>
              </div>
              <ServiceSecondaryButton
                onClick={handleBrowseKbFile}
                disabled={isApplying}
                icon={
                  isApplying ? (
                    <Loader2 className={`w-3.5 h-3.5 animate-spin ${palette.icon}`} />
                  ) : (
                    <FileText className={`w-3.5 h-3.5 ${palette.icon}`} />
                  )
                }
              >
                {t('kbPathBrowse')}
              </ServiceSecondaryButton>
            </div>

            <div className="rounded-xl bg-[#f6f8fa] dark:bg-[#18191c] border border-black/5 dark:border-white/5 px-3 py-2.5 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 leading-snug">
                  {t('kbGuideTitle')}
                </span>
                <button
                  type="button"
                  onClick={() => openExternalUrl(KIWIX_LIBRARY_URL)}
                  title={KIWIX_LIBRARY_URL}
                  className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${palette.text} hover:underline cursor-pointer flex-shrink-0`}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>library.kiwix.org</span>
                </button>
              </div>
              <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {t('kbGuideLangHint')}
              </div>
              <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {t('kbGuideEditionHint')}
              </div>
            </div>
          </>
        )}
      </div>

      {pathMessage && (
        <div
          className={`text-[11px] ${
            pathMessage.isError ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400 font-medium'
          }`}
        >
          {pathMessage.text}
        </div>
      )}

      <ServiceFooterBar onReset={handleKbCardReset} t={t} />

      <ServiceAdvancedDrawer
        open={advancedOpen}
        onToggle={() => setAdvancedOpen((v) => !v)}
        t={t}
      >
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              {t('svcPortLabel')}
            </label>
            <input
              type="number"
              min={1024}
              max={65535}
              value={kbPort}
              onChange={(e) => setKbPort(e.target.value)}
              className={`w-full bg-white dark:bg-[#202127] border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#1f2328] dark:text-[#f1f3f7] font-mono focus:outline-none ${palette.focus}`}
            />
          </div>
          <ServiceSecondaryButton onClick={handleSavePort} disabled={isApplying}>
            {t('kbPortSave')}
          </ServiceSecondaryButton>
        </div>
      </ServiceAdvancedDrawer>
    </ServiceCard>
  );
};
