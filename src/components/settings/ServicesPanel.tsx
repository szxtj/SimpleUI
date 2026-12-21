import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  AppSettings,
  WikiStatusInfo,
  AsrServiceStatus,
  VoicePermissionStatus,
  SubtitleServiceStatus,
  TtsServiceStatus,
  OcrServiceStatus,
  TranslateServiceStatus,
} from '../../types/chat';
import {
  WikiAPI,
  ModelServiceAPI,
  ModelServiceStatus,
  ASRServiceAPI,
  SubtitleServiceAPI,
  TtsServiceAPI,
  OcrServiceAPI,
  TranslateServiceAPI,
  FolderSearchServiceAPI,
  type FolderSearchServiceStatus,
} from '../../services/api';
import { resolveLanguage, translations, Language, TranslationKeys } from '../../i18n';
import { deriveServiceState, ServiceState } from '../../utils/serviceState';
import { SettingsTabId } from './types';
import { ModelServiceCard } from './services/ModelServiceCard';
import { KbServiceCard } from './services/KbServiceCard';
import { AsrServiceCard } from './services/AsrServiceCard';
import { TtsServiceCard } from './services/TtsServiceCard';
import { SubtitlesServiceCard } from './services/SubtitlesServiceCard';
import { TranslateServiceCard } from './services/TranslateServiceCard';
import { OcrServiceCard } from './services/OcrServiceCard';
import { FolderSearchServiceCard } from './services/FolderSearchServiceCard';

function nativeVoiceBridge(): { postMessage: (msg: unknown) => void } | undefined {
  const w = window as unknown as {
    webkit?: { messageHandlers?: { voiceInput?: { postMessage: (m: unknown) => void } } };
  };
  return w.webkit?.messageHandlers?.voiceInput;
}

export interface ServicesPanelProps {
  activeTab: SettingsTabId;
  settings: AppSettings;
  isOpen: boolean;
  onStatusChange?: (statuses: {
    model?: ServiceState;
    kb?: ServiceState;
    asr?: ServiceState;
    tts?: ServiceState;
    subtitles?: ServiceState;
    translate?: ServiceState;
    ocr?: ServiceState;
    folderSearch?: ServiceState;
  }) => void;
  /** 应用级开关（如「复制文本快速翻译」）直接落盘到 AppSettings */
  onSave?: (settings: AppSettings) => void;
}

/**
 * 服务管理协调器：统一维护单一 3s 轮询与字幕 SSE 连接，
 * 聚合全部 8 个受管服务的状态灯，并分发至各自独立的卡片组件。
 */
export const ServicesPanel: React.FC<ServicesPanelProps> = ({
  activeTab,
  settings,
  isOpen,
  onStatusChange,
  onSave,
}) => {
  const activeLang: Language = useMemo(
    () => resolveLanguage(settings.language || 'system'),
    [settings.language]
  );

  const t = useMemo(() => {
    return (key: TranslationKeys) => {
      const dict = translations[activeLang] || translations.zh;
      return dict[key] || translations.zh[key] || key;
    };
  }, [activeLang]);

  const [wikiStatus, setWikiStatus] = useState<WikiStatusInfo | null>(null);
  const [svcStatus, setSvcStatus] = useState<ModelServiceStatus | null>(null);
  const [asrStatus, setAsrStatus] = useState<AsrServiceStatus | null>(null);
  const [subtitleStatus, setSubtitleStatus] = useState<SubtitleServiceStatus | null>(null);
  const [translateStatus, setTranslateStatus] = useState<TranslateServiceStatus | null>(null);
  const [ttsStatus, setTtsStatus] = useState<TtsServiceStatus | null>(null);
  const [ocrStatus, setOcrStatus] = useState<OcrServiceStatus | null>(null);
  const [folderSearchStatus, setFolderSearchStatus] = useState<FolderSearchServiceStatus | null>(null);

  /** 原生侧回推的三件套权限快照（浏览器调试模式下为 null） */
  const [voicePerm, setVoicePerm] = useState<VoicePermissionStatus | null>(null);

  /** 原生系统文件/文件夹选择器结果（单点分发，避免多个卡片互覆写全局回调） */
  const [pickedDir, setPickedDir] = useState<{ path: string; key: string; nonce: number } | null>(null);
  const [pickedZimPath, setPickedZimPath] = useState<{ path: string; nonce: number } | null>(null);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshSvcStatus = useCallback(async () => {
    const s = await ModelServiceAPI.getStatus();
    setSvcStatus(s);
    return s;
  }, []);

  const refreshAsrStatus = useCallback(async () => {
    const s = await ASRServiceAPI.getStatus();
    setAsrStatus(s);
    return s;
  }, []);

  const refreshSubtitleStatus = useCallback(async () => {
    const s = await SubtitleServiceAPI.getStatus();
    if (s) setSubtitleStatus(s);
    return s;
  }, []);

  const refreshTranslateStatus = useCallback(async () => {
    const s = await TranslateServiceAPI.getStatus();
    if (s) setTranslateStatus(s);
    return s;
  }, []);

  const refreshTtsStatus = useCallback(async () => {
    const s = await TtsServiceAPI.getStatus();
    if (s) setTtsStatus(s);
    return s;
  }, []);

  const refreshOcrStatus = useCallback(async () => {
    const s = await OcrServiceAPI.getStatus();
    if (s) setOcrStatus(s);
    return s;
  }, []);

  const refreshFolderSearchStatus = useCallback(async () => {
    const s = await FolderSearchServiceAPI.getStatus();
    if (s) setFolderSearchStatus(s);
    return s;
  }, []);

  const requestVoicePermissions = useCallback(() => {
    const bridge = nativeVoiceBridge();
    if (bridge) {
      bridge.postMessage({ action: 'getPermissions' });
    } else {
      setVoicePerm(null);
    }
  }, []);

  // 原生权限变化推送入口（Swift 侧 evaluateJavaScript 调用）
  useEffect(() => {
    const win = window as unknown as { __onVoicePermissions?: (p: VoicePermissionStatus) => void };
    win.__onVoicePermissions = (p: VoicePermissionStatus) => setVoicePerm(p);
    return () => {
      win.__onVoicePermissions = undefined;
    };
  }, []);

  // 原生系统文件 / 文件夹选择器回调入口（Swift 侧 evaluateJavaScript 调用）
  useEffect(() => {
    const win = window as unknown as {
      __onDirectoryChosen?: (data: { path: string; key: string }) => void;
      __onFileChosen?: (data: { path: string; key: string }) => void;
    };
    win.__onDirectoryChosen = (data: { path: string; key: string }) => {
      if (!data?.path) return;
      if (data.key === 'zim' || data.key === 'wiki') {
        setPickedZimPath({ path: data.path, nonce: Date.now() });
      } else {
        setPickedDir({ path: data.path, key: data.key || '', nonce: Date.now() });
      }
    };
    win.__onFileChosen = (data: { path: string; key: string }) => {
      if (!data?.path) return;
      if (data.key === 'zim' || data.key === 'wiki' || !data.key) {
        setPickedZimPath({ path: data.path, nonce: Date.now() });
      }
    };
    return () => {
      win.__onDirectoryChosen = undefined;
      win.__onFileChosen = undefined;
    };
  }, []);

  // 打开时拉取各服务状态，之后 3s 轮询 + SSE 实时监听字幕与下载进度
  useEffect(() => {
    let subtitleEs: EventSource | null = null;
    if (isOpen) {
      WikiAPI.getStatus().then((status) => setWikiStatus(status));
      refreshSvcStatus();
      refreshAsrStatus();
      refreshSubtitleStatus();
      refreshFolderSearchStatus();
      refreshTranslateStatus();
      refreshTtsStatus();
      refreshOcrStatus();
      requestVoicePermissions();

      try {
        subtitleEs = new EventSource('/api/subtitles/stream');
        subtitleEs.addEventListener('status', (e: MessageEvent) => {
          try {
            const data = JSON.parse(e.data);
            if (data) setSubtitleStatus(data);
          } catch {}
        });
      } catch {}

      pollTimerRef.current = setInterval(() => {
        WikiAPI.getStatus().then((status) => setWikiStatus(status));
        refreshSvcStatus();
        refreshAsrStatus();
        if (!subtitleEs || subtitleEs.readyState === EventSource.CLOSED) {
          refreshSubtitleStatus();
        }
        refreshTranslateStatus();
        refreshTtsStatus();
        refreshOcrStatus();
        refreshFolderSearchStatus();
      }, 3000);
    } else if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    return () => {
      if (subtitleEs) {
        subtitleEs.close();
        subtitleEs = null;
      }
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [
    isOpen,
    refreshSvcStatus,
    refreshAsrStatus,
    refreshSubtitleStatus,
    refreshTranslateStatus,
    refreshTtsStatus,
    refreshOcrStatus,
    refreshFolderSearchStatus,
    requestVoicePermissions,
  ]);

  // 聚合实时状态并同步给左侧栏指示灯
  useEffect(() => {
    if (!onStatusChange) return;
    onStatusChange({
      model: deriveServiceState({ status: svcStatus?.status }),
      kb: wikiStatus ? deriveServiceState({ status: wikiStatus.status }) : 'offline',
      asr: asrStatus
        ? deriveServiceState({
            status: asrStatus.status,
            running: asrStatus.running,
            loaded: Boolean(asrStatus.model?.ready ?? asrStatus.checks?.model),
          })
        : 'offline',
      tts: ttsStatus
        ? deriveServiceState({
            status: ttsStatus.status,
            running: ttsStatus.running,
            loaded: Boolean(ttsStatus.model?.ready),
          })
        : 'offline',
      subtitles: subtitleStatus
        ? deriveServiceState({
            running: subtitleStatus.running,
            loading: Boolean(subtitleStatus.loading),
            loaded: Boolean(
              subtitleStatus.allReady ??
                (subtitleStatus.modelsStatus?.asr?.ready &&
                  subtitleStatus.modelsStatus?.segment?.ready &&
                  subtitleStatus.modelsStatus?.translate?.ready)
            ),
            paused: subtitleStatus.paused,
          })
        : 'offline',
      translate: translateStatus
        ? deriveServiceState({
            running: translateStatus.quick?.serverReady,
            loading: Boolean(translateStatus.quick?.starting),
            loaded: Boolean(translateStatus.quick?.modelReady),
          })
        : 'offline',
      ocr: ocrStatus
        ? deriveServiceState({
            status: ocrStatus.status,
            running: ocrStatus.running,
            loaded: Boolean(ocrStatus.model?.ready),
          })
        : 'offline',
      // 文件夹检索：未拿到状态或模型未完整下载时统一为 offline
      folderSearch: folderSearchStatus
        ? deriveServiceState({
            status: folderSearchStatus.status,
            running: folderSearchStatus.running,
            loaded: Boolean(folderSearchStatus.model?.ready),
          })
        : 'offline',
    });
  }, [
    svcStatus,
    wikiStatus,
    asrStatus,
    ttsStatus,
    subtitleStatus,
    translateStatus,
    ocrStatus,
    folderSearchStatus,
    onStatusChange,
  ]);

  return (
    <div className="space-y-6 text-xs">
      {activeTab === 'svc-model' && (
        <ModelServiceCard
          status={svcStatus}
          isOpen={isOpen}
          settings={settings}
          onSave={onSave}
          pickedDir={pickedDir}
          onRefresh={refreshSvcStatus}
          t={t}
        />
      )}
      {activeTab === 'svc-kb' && (
        <KbServiceCard
          status={wikiStatus}
          activeLang={activeLang}
          customWikiDir={settings.customWikiDir}
          pickedZimPath={pickedZimPath}
          onStatusChange={setWikiStatus}
          t={t}
        />
      )}
      {activeTab === 'svc-asr' && (
        <AsrServiceCard
          status={asrStatus}
          subtitleStatus={subtitleStatus}
          isOpen={isOpen}
          voicePerm={voicePerm}
          onRequestVoicePermissions={requestVoicePermissions}
          onRefresh={refreshAsrStatus}
          onRefreshSubtitles={refreshSubtitleStatus}
          t={t}
        />
      )}
      {activeTab === 'svc-tts' && (
        <TtsServiceCard
          status={ttsStatus}
          isOpen={isOpen}
          onRefresh={refreshTtsStatus}
          t={t}
        />
      )}
      {activeTab === 'svc-subtitles' && (
        <SubtitlesServiceCard
          status={subtitleStatus}
          onRefresh={refreshSubtitleStatus}
          t={t}
        />
      )}
      {activeTab === 'svc-translate' && (
        <TranslateServiceCard
          status={translateStatus}
          isOpen={isOpen}
          settings={settings}
          onSave={onSave}
          onRefresh={refreshTranslateStatus}
          onRefreshSubtitles={refreshSubtitleStatus}
          t={t}
        />
      )}
      {activeTab === 'svc-ocr' && (
        <OcrServiceCard
          status={ocrStatus}
          isOpen={isOpen}
          onRefresh={refreshOcrStatus}
          t={t}
        />
      )}
      {activeTab === 'svc-folder-search' && (
        <FolderSearchServiceCard
          status={folderSearchStatus}
          active={activeTab === 'svc-folder-search'}
          onRefresh={refreshFolderSearchStatus}
          t={t}
        />
      )}
    </div>
  );
};
