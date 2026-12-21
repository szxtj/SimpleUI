import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AppSettings } from '../../types/chat';
import { useI18n, type TranslationKeys } from '../../i18n';
import { SettingsTabId } from './types';
import {
  SERVICE_STATE_CARD_DOT_CLASS,
  ServiceState,
} from '../../utils/serviceState';
import { ServicesAPI } from '../../services/api';
import { AppSettingsPanel } from './AppSettingsPanel';
import { ServicesPanel } from './ServicesPanel';
import { X } from 'lucide-react';

interface UnifiedSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSave: (settings: AppSettings) => void;
  initialTab?: SettingsTabId;
  tabNonce?: number;
}

const APP_NAV_ITEMS: Array<{ id: SettingsTabId; labelKey: TranslationKeys }> = [
  { id: 'general', labelKey: 'tabGeneral' },
  { id: 'storage', labelKey: 'tabStorage' },
];

type ServiceDotKey = 'model' | 'kb' | 'asr' | 'tts' | 'subtitles' | 'translate' | 'ocr' | 'folderSearch';

const SERVICE_NAV_ITEMS: Array<{
  id: SettingsTabId;
  labelKey: TranslationKeys;
  dotKey: ServiceDotKey;
}> = [
  { id: 'svc-model', labelKey: 'tabChatModel', dotKey: 'model' },
  { id: 'svc-kb', labelKey: 'wikiKnowledgeBase', dotKey: 'kb' },
  { id: 'svc-asr', labelKey: 'asrServiceTitle', dotKey: 'asr' },
  { id: 'svc-tts', labelKey: 'ttsServiceTitle', dotKey: 'tts' },
  { id: 'svc-subtitles', labelKey: 'subtitleServiceTitle', dotKey: 'subtitles' },
  { id: 'svc-translate', labelKey: 'translateServiceTitle', dotKey: 'translate' },
  { id: 'svc-ocr', labelKey: 'ocrServiceTitle', dotKey: 'ocr' },
  { id: 'svc-folder-search', labelKey: 'folderSearchWindowTitle', dotKey: 'folderSearch' },
];

export const UnifiedSettingsModal: React.FC<UnifiedSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
  initialTab = 'general',
  tabNonce = 0,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);

  // Sync initial tab if passed or changed
  useEffect(() => {
    if (isOpen && typeof window !== 'undefined') {
      if (window.location.search.includes('panel=services')) {
        setActiveTab('svc-model');
      } else if (window.location.search.includes('only=translate')) {
        setActiveTab('svc-translate');
      } else if (initialTab) {
        setActiveTab(initialTab);
      }
    }
  }, [isOpen, initialTab, tabNonce]);

  // Tell native macOS dragView to yield clicks when modal is open
  useEffect(() => {
    try {
      const w = window as unknown as { webkit?: { messageHandlers?: { setModalOpen?: { postMessage?: (v: boolean) => void } } } };
      w.webkit?.messageHandlers?.setModalOpen?.postMessage?.(isOpen);
    } catch {}
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const [dots, setDots] = useState<Record<ServiceDotKey, ServiceState>>({
    model: 'offline',
    kb: 'offline',
    asr: 'offline',
    tts: 'offline',
    subtitles: 'offline',
    translate: 'offline',
    ocr: 'offline',
    folderSearch: 'offline',
  });

  const pollServiceStatuses = useCallback(async () => {
    try {
      const agg = await ServicesAPI.getAggregatedStatus();
      if (!agg) return;
      setDots({
        kb: agg.wiki?.state || 'offline',
        model: agg.model?.state || 'offline',
        asr: agg.asr?.state || 'offline',
        tts: agg.tts?.state || 'offline',
        subtitles: agg.subtitles?.state || 'offline',
        translate: agg.translate?.state || 'offline',
        ocr: agg.ocr?.state || 'offline',
        folderSearch: agg.folderSearch?.state || 'offline',
      });
    } catch {}
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    pollServiceStatuses();
  }, [isOpen, pollServiceStatuses]);

  const handleServiceStatusUpdate = useCallback(
    (statuses: Partial<Record<ServiceDotKey, ServiceState>>) => {
      setDots((prev) => ({
        ...prev,
        ...(statuses.kb ? { kb: statuses.kb } : {}),
        ...(statuses.model ? { model: statuses.model } : {}),
        ...(statuses.asr ? { asr: statuses.asr } : {}),
        ...(statuses.tts ? { tts: statuses.tts } : {}),
        ...(statuses.subtitles ? { subtitles: statuses.subtitles } : {}),
        ...(statuses.translate ? { translate: statuses.translate } : {}),
        ...(statuses.ocr ? { ocr: statuses.ocr } : {}),
        ...(statuses.folderSearch ? { folderSearch: statuses.folderSearch } : {}),
      }));
    },
    []
  );

  const activeTitle = useMemo(() => {
    const appItem = APP_NAV_ITEMS.find((i) => i.id === activeTab);
    if (appItem) return t(appItem.labelKey);
    const svcItem = SERVICE_NAV_ITEMS.find((i) => i.id === activeTab);
    return svcItem ? t(svcItem.labelKey) : t('settingsTitle');
  }, [activeTab, t]);

  if (!isOpen) return null;

  const navBtnCls = (selected: boolean) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer text-left ${
      selected
        ? 'bg-black/[0.06] dark:bg-white/10 text-zinc-900 dark:text-white font-semibold'
        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
    }`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-black/60 backdrop-blur-sm select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[94vw] max-w-5xl h-[85vh] max-h-[850px] rounded-2xl bg-white dark:bg-[#1f2025] border border-black/10 dark:border-[#353842] shadow-2xl flex overflow-hidden text-[#1f2328] dark:text-[#cfd3dc]"
      >
        {/* Left Navigation Sidebar */}
        <div className="w-56 md:w-60 flex-shrink-0 border-r border-black/5 dark:border-white/5 bg-[#f8f9fb] dark:bg-[#18191c] flex flex-col p-3 overflow-y-auto select-none">
          <div className="px-2 pt-1 pb-3">
            <span className="text-sm font-bold text-[#1f2328] dark:text-[#f1f3f7]">
              {t('settingsTitle')}
            </span>
          </div>

          <div className="space-y-0.5">
            <div className="px-2 py-1 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              {t('settingsGroupApp')}
            </div>
            {APP_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-tab-id={item.id}
                onClick={() => setActiveTab(item.id)}
                className={navBtnCls(activeTab === item.id)}
              >
                <span className="truncate">{t(item.labelKey)}</span>
              </button>
            ))}
          </div>

          <div className="space-y-0.5 mt-4">
            <div className="px-2 py-1 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              {t('settingsGroupService')}
            </div>
            {SERVICE_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-tab-id={item.id}
                onClick={() => setActiveTab(item.id)}
                className={navBtnCls(activeTab === item.id)}
              >
                <span className="truncate mr-2">{t(item.labelKey)}</span>
                <span
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${SERVICE_STATE_CARD_DOT_CLASS[dots[item.dotKey]]}`}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Right Pane: Fixed Header Bar (never overlaps content!) + Independent Scroll Area */}
        <div className="flex-1 min-w-0 flex flex-col bg-[#fdfdfd] dark:bg-[#1a1b1e]">
          <div className="flex items-center justify-between gap-3 px-6 md:px-8 h-12 flex-shrink-0 border-b border-black/5 dark:border-white/5 bg-[#fdfdfd]/95 dark:bg-[#1a1b1e]/95">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 truncate">
              {activeTitle}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -mr-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-black/5 dark:text-zinc-500 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
              title={t('cancel')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 md:px-8 py-5 md:py-6">
            <div className="max-w-3xl">
              <div className={['general', 'storage'].includes(activeTab) ? 'block' : 'hidden'}>
                <AppSettingsPanel
                  activeTab={activeTab}
                  isOpen={isOpen}
                  settings={settings}
                  onSave={onSave}
                />
              </div>
              <div className={activeTab.startsWith('svc-') ? 'block' : 'hidden'}>
                <ServicesPanel
                  activeTab={activeTab}
                  settings={settings}
                  isOpen={isOpen}
                  onStatusChange={handleServiceStatusUpdate}
                  onSave={onSave}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
