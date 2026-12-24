import React, { useEffect, useLayoutEffect, useState, useRef, useMemo } from 'react';
import {
  Trash2,
  X,
  FolderOpen,
  ChevronDown,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { SubtitleDownloadState } from '../types/chat';

interface SubtitleRecord {
  id: string;
  source_text: string;
  target_text: string;
  status: 'pending' | 'finalized';
}

interface SubtitleFatalError {
  stage: string;
  code: string;
  message: string;
  detail?: string | null;
}

type FontSizePreset = 'small' | 'medium' | 'large';
type OpenMenu = 'lang' | 'font' | null;

// 顶部控制栏 36px + 内容区上下内边距 20px (pt 6 + pb 14) = 56px；双轨间距 6px -> 62px
const CHROME_HEIGHT_BOTH = 62;
const CHROME_HEIGHT_SINGLE = 56;

// 仅保留窗口可见区足够用的滚动历史，防止长期播放后单节点 200k 字符反复排版导致卡顿与发热
const MAX_VISIBLE_SOURCE_CHARS = 2400;
const MAX_VISIBLE_RECORDS = 40;

function trimSourceTail(text: string, maxChars = MAX_VISIBLE_SOURCE_CHARS): string {
  if (text.length <= maxChars) return text;
  const sliced = text.slice(-maxChars);
  const firstSpace = sliced.indexOf(' ');
  return firstSpace > 0 && firstSpace < 80 ? sliced.slice(firstSpace + 1) : sliced;
}

// 主次层级分明的排版档位：译文为主（较大半粗），原文为辅（略小常规）
const FONT_CONFIG: Record<
  FontSizePreset,
  {
    enFontSize: number;
    enLineHeight: number;
    zhFontSize: number;
    zhLineHeight: number;
  }
> = {
  small: {
    enFontSize: 13,
    enLineHeight: 20,
    zhFontSize: 16,
    zhLineHeight: 24,
  },
  medium: {
    enFontSize: 14.5,
    enLineHeight: 22,
    zhFontSize: 18.5,
    zhLineHeight: 28,
  },
  large: {
    enFontSize: 16,
    enLineHeight: 24,
    zhFontSize: 21,
    zhLineHeight: 32,
  },
};

export const SubtitleOverlay: React.FC = () => {
  const { t, lang: uiLang } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [allReady, setAllReady] = useState(true);
  const [missingModels, setMissingModels] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [loadingStage, setLoadingStage] = useState(0);
  const [downloadState, setDownloadState] = useState<SubtitleDownloadState | null>(null);

  // 工具栏状态
  const [showOriginal, setShowOriginal] = useState<boolean>(true);
  const [fontSize, setFontSize] = useState<FontSizePreset>('medium');
  const [sourceLang, setSourceLang] = useState<'en' | 'zh'>('en');
  const [targetLang, setTargetLang] = useState<'none' | 'zh' | 'ja' | 'en'>('zh');
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);

  // 窄面板（最小 520px）下自动切为紧凑语言标签，中英文都不会折行或溢出
  const [compactBar, setCompactBar] = useState<boolean>(() => window.innerWidth < 580);
  useEffect(() => {
    const onResize = () => setCompactBar(window.innerWidth < 580);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 按 Escape 收起内联选项条
  useEffect(() => {
    if (!openMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openMenu]);

  // 严格一致的行数档位 N（2 表示双轨各 2 行，3 表示各 3 行...）
  const [linePairs, setLinePairs] = useState<number>(2);

  // 原文只追加，不重组；译文按完整句追加
  const [sourceText, setSourceText] = useState('');
  const [targetRecords, setTargetRecords] = useState<SubtitleRecord[]>([]);
  const [fatalError, setFatalError] = useState<SubtitleFatalError | null>(null);

  const enStreamRef = useRef<HTMLDivElement | null>(null);
  const zhStreamRef = useRef<HTMLDivElement | null>(null);
  const prevAllReadyRef = useRef<boolean>(true);

  const fontCfg = FONT_CONFIG[fontSize];
  const isNone = targetLang === 'none';
  const isSingleTrack = isNone || !showOriginal;
  const isCompactPopover = isSingleTrack && linePairs <= 2;
  const isNativeOverlay = Boolean((window as any).webkit?.messageHandlers?.subtitleOverlay);
  const chromeHeight = isSingleTrack ? CHROME_HEIGHT_SINGLE : CHROME_HEIGHT_BOTH;
  const pairHeight = isSingleTrack
    ? fontCfg.zhLineHeight
    : fontCfg.enLineHeight + fontCfg.zhLineHeight;

  // 注册原生面板回调：新开字幕窗口时清空旧历史，拖拽改变档位时同步 N 行数
  useEffect(() => {
    (window as any).onSubtitleOverlayShown = (initialPairs?: number) => {
      setSourceText('');
      setTargetRecords([]);
      setFatalError(null);
      setOpenMenu(null);
      if (typeof initialPairs === 'number' && initialPairs >= 2) {
        setLinePairs(initialPairs);
      } else {
        setLinePairs(2);
      }
    };

    (window as any).onSubtitleLinePairsChanged = (nextPairs: number) => {
      if (typeof nextPairs === 'number' && nextPairs >= 2) {
        setLinePairs(nextPairs);
      }
    };

    (window as any).onSubtitleFatalError = (payload: SubtitleFatalError) => {
      setFatalError(payload || { stage: 'native', code: 'UNKNOWN', message: tRef.current('subtitleErrorPipeline') });
      setIsRunning(false);
      setModelsLoaded(false);
    };

    try {
      (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({ action: 'ready' });
    } catch {}

    return () => {
      delete (window as any).onSubtitleOverlayShown;
      delete (window as any).onSubtitleLinePairsChanged;
      delete (window as any).onSubtitleFatalError;
    };
  }, []);

  // 排版参数变化或进入字幕态时，通知原生端按当前档位 N 自适应高度
  useEffect(() => {
    if (!allReady || !modelsLoaded || isLoading) return;
    try {
      (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({
        action: 'syncLayoutMetrics',
        chromeHeight,
        pairHeight,
        linePairs,
      });
    } catch {}
  }, [showOriginal, fontSize, targetLang, sourceLang, allReady, modelsLoaded, isLoading, chromeHeight, pairHeight, linePairs]);

  // 窗口宽度变化时保持双轨滚到底部最新行
  useEffect(() => {
    const handleResize = () => {
      if (enStreamRef.current) {
        enStreamRef.current.scrollTop = enStreamRef.current.scrollHeight;
      }
      if (zhStreamRef.current) {
        zhStreamRef.current.scrollTop = zhStreamRef.current.scrollHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 模型下载完成后自动启动加载
  useEffect(() => {
    if (!prevAllReadyRef.current && allReady && !modelsLoaded && !isLoading) {
      fetch('/api/subtitles/start', { method: 'POST' }).catch(() => {});
    }
    prevAllReadyRef.current = allReady;
  }, [allReady, modelsLoaded, isLoading]);

  // 模型就绪且处于运行态时启停 ScreenCaptureKit 音频内录
  useEffect(() => {
    try {
      if (modelsLoaded && isRunning && !isPaused) {
        (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({
          action: 'startCapture',
        });
      } else {
        (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({
          action: 'stopCapture',
        });
      }
    } catch {}
  }, [modelsLoaded, isRunning, isPaused]);

  const continuousSourceText = sourceText;

  const continuousTargetText = useMemo(() => {
    if (targetLang === 'none') return '';
    const separator = targetLang === 'en' ? ' ' : '';
    return targetRecords
      .filter((item) => item.status === 'finalized' && item.target_text.trim())
      .map((item) => item.target_text.trim())
      .join(separator);
  }, [targetRecords, targetLang]);

  const hasPendingTarget = useMemo(
    () => targetLang !== 'none' && targetRecords.some((item) => item.status === 'pending'),
    [targetRecords, targetLang]
  );

  useLayoutEffect(() => {
    if (enStreamRef.current) {
      enStreamRef.current.scrollTop = enStreamRef.current.scrollHeight;
    }
  }, [continuousSourceText, fontSize, showOriginal, linePairs, targetLang, sourceLang]);

  useLayoutEffect(() => {
    if (zhStreamRef.current) {
      zhStreamRef.current.scrollTop = zhStreamRef.current.scrollHeight;
    }
  }, [continuousTargetText, fontSize, showOriginal, linePairs, targetLang]);

  // 连接 SSE 实时数据流
  useEffect(() => {
    const es = new EventSource('/api/subtitles/stream');

    const applyStatus = (data: any) => {
      setIsRunning(Boolean(data.running));
      setIsPaused(Boolean(data.paused));
      setAllReady(Boolean(data.allReady));
      setMissingModels(data.missingModels || []);
      setIsLoading(Boolean(data.loading));
      setModelsLoaded(Boolean(data.modelsLoaded));
      setLoadingStage(typeof data.loadingStage === 'number' ? data.loadingStage : 0);
      if (data.downloadState) setDownloadState(data.downloadState);
      if (data.sourceLang === 'en' || data.sourceLang === 'zh') setSourceLang(data.sourceLang);
      if (
        data.targetLang === 'none' ||
        data.targetLang === 'zh' ||
        data.targetLang === 'ja' ||
        data.targetLang === 'en'
      ) {
        setTargetLang(data.targetLang);
      }
      if ('fatalError' in data) setFatalError(data.fatalError || null);
    };

    es.addEventListener('status', (e: MessageEvent) => {
      try {
        applyStatus(JSON.parse(e.data));
      } catch {
        setFatalError({ stage: 'stream', code: 'BAD_STATUS', message: tRef.current('subtitleErrorBadStatus') });
      }
    });

    es.addEventListener('snapshot', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (data.status) applyStatus(data.status);
        if (typeof data.sourceText === 'string') setSourceText(trimSourceTail(data.sourceText));
        if (Array.isArray(data.targetRecords)) {
          setTargetRecords(
            data.targetRecords.slice(-MAX_VISIBLE_RECORDS).map((r: any) => ({
              id: String(r.id),
              source_text: String(r.source_text || ''),
              target_text: String(r.target_text || ''),
              status: r.status === 'finalized' ? 'finalized' : 'pending',
            }))
          );
        }
      } catch {
        setFatalError({ stage: 'stream', code: 'BAD_SNAPSHOT', message: tRef.current('subtitleErrorBadSnapshot') });
      }
    });

    es.addEventListener('source_delta', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (typeof data.text === 'string' && data.text) {
          setSourceText((prev) => trimSourceTail(prev + data.text));
        }
      } catch {
        setFatalError({ stage: 'stream', code: 'BAD_SOURCE_DELTA', message: tRef.current('subtitleErrorBadSourceDelta') });
      }
    });

    es.addEventListener('commit', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        const r = data.record;
        if (!r || !r.id) {
          setFatalError({ stage: 'stream', code: 'BAD_COMMIT', message: tRef.current('subtitleErrorBadCommitMissing') });
          return;
        }
        const rec: SubtitleRecord = {
          id: String(r.id),
          source_text: String(r.source_text || ''),
          target_text: String(r.target_text || ''),
          status: r.status === 'finalized' ? 'finalized' : 'pending',
        };
        setTargetRecords((prev) => {
          if (prev.some((x) => x.id === rec.id)) {
            setFatalError({ stage: 'stream', code: 'DUPLICATE_COMMIT', message: `${tRef.current('subtitleErrorDuplicateCommit')}: ${rec.id}` });
            return prev;
          }
          return [...prev.slice(-(MAX_VISIBLE_RECORDS - 1)), rec];
        });
      } catch {
        setFatalError({ stage: 'stream', code: 'BAD_COMMIT', message: tRef.current('subtitleErrorBadCommit') });
      }
    });

    es.addEventListener('translation', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        const r = data.record;
        if (!r || !r.id) {
          setFatalError({ stage: 'stream', code: 'BAD_TRANSLATION', message: tRef.current('subtitleErrorBadTranslationMissing') });
          return;
        }
        setTargetRecords((prev) => {
          const idx = prev.findIndex((x) => x.id === r.id);
          if (idx === -1) {
            setFatalError({ stage: 'stream', code: 'UNKNOWN_RECORD', message: `${tRef.current('subtitleErrorUnknownRecord')}: ${r.id}` });
            return prev;
          }
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            target_text: String(r.target_text || ''),
            status: r.status === 'finalized' ? 'finalized' : next[idx].status,
          };
          return next;
        });
      } catch {
        setFatalError({ stage: 'stream', code: 'BAD_TRANSLATION', message: tRef.current('subtitleErrorBadTranslation') });
      }
    });

    es.addEventListener('fatal', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        setFatalError({
          stage: String(data.stage || 'unknown'),
          code: String(data.code || 'UNKNOWN'),
          message: String(data.message || tRef.current('subtitleErrorPipeline')),
          detail: data.detail ?? null,
        });
      } catch {
        setFatalError({ stage: 'stream', code: 'FATAL_EVENT_BAD', message: tRef.current('subtitleErrorBadFatalEvent') });
      }
      setIsRunning(false);
      setModelsLoaded(false);
      es.close();
    });

    es.addEventListener('clear', () => {
      setSourceText('');
      setTargetRecords([]);
      setFatalError(null);
    });

    es.onerror = () => {
      setFatalError({
        stage: 'stream',
        code: 'SSE_DISCONNECTED',
        message: tRef.current('subtitleErrorSseDisconnected'),
      });
      setIsRunning(false);
      setModelsLoaded(false);
      es.close();
    };

    return () => es.close();
  }, []);

  const handleSelectSourceLang = async (lang: 'en' | 'zh') => {
    if (lang === sourceLang) return;
    setSourceLang(lang);
    let nextTarget = targetLang;
    // 同语言不翻译：若切换后 sourceLang === targetLang，自动切为纯原文
    if (targetLang === lang) {
      nextTarget = 'none';
      setTargetLang('none');
      setShowOriginal(true);
    }
    setSourceText('');
    setTargetRecords([]);
    setFatalError(null);
    try {
      await fetch('/api/subtitles/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceLang: lang, targetLang: nextTarget }),
      });
    } catch (e) {
      console.error('Failed to update subtitle sourceLang:', e);
    }
  };

  const handleSelectTargetLang = async (lang: 'none' | 'zh' | 'ja' | 'en') => {
    setOpenMenu(null);
    if (lang === targetLang) return;
    setTargetLang(lang);
    setSourceText('');
    setTargetRecords([]);
    setFatalError(null);
    if (lang === 'none') {
      setShowOriginal(true);
    }
    try {
      await fetch('/api/subtitles/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetLang: lang }),
      });
    } catch (e) {
      console.error('Failed to update subtitle targetLang:', e);
    }
  };

  const handleMouseDownOnHeader = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('[data-no-drag]')) {
      return;
    }
    setOpenMenu(null);
    e.preventDefault();
    try {
      (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({
        action: 'startDrag',
      });
    } catch {}
  };

  const handleMouseDownOnResize = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    let lastX = e.screenX;
    let lastY = e.screenY;

    try {
      (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({
        action: 'resizeStart',
      });
    } catch {}

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const dw = moveEvent.screenX - lastX;
      const dh = moveEvent.screenY - lastY;
      lastX = moveEvent.screenX;
      lastY = moveEvent.screenY;
      try {
        (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({
          action: 'resizeWindow',
          dw,
          dh,
        });
      } catch {}
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleClose = () => {
    setSourceText('');
    setTargetRecords([]);
    setFatalError(null);
    try {
      (window as any).webkit?.messageHandlers?.subtitleOverlay?.postMessage({ action: 'close' });
    } catch {
      fetch('/api/subtitles/stop', { method: 'POST' }).catch(() => {});
      window.close();
    }
  };

  const handleClearHistory = async () => {
    setSourceText('');
    setTargetRecords([]);
    setFatalError(null);
    try {
      await fetch('/api/subtitles/clear', { method: 'POST' });
    } catch {}
  };

  const toggleListening = async () => {
    const endpoint = isRunning ? 'pause' : 'resume';
    try {
      const res = await fetch(`/api/subtitles/${endpoint}`, { method: 'POST' });
      const data = await res.json();
      setIsRunning(Boolean(data.running));
      setIsPaused(Boolean(data.paused));
    } catch (e) {
      console.error('Toggle listening failed:', e);
    }
  };

  const handleStartDownload = async () => {
    try {
      await fetch('/api/subtitles/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'all' }),
      });
    } catch {}
  };

  const handleCancelDownload = async () => {
    try {
      await fetch('/api/subtitles/download/cancel', { method: 'POST' });
    } catch {}
  };

  const handleOpenModelsDir = async () => {
    try {
      await fetch('/api/subtitles/open-dir', { method: 'POST' });
    } catch {}
  };

  const readyDiskCount = Math.max(0, 3 - missingModels.length);
  const showLoadingScreen = allReady && (!modelsLoaded || isLoading);
  const activeStepDisplay = Math.min(3, loadingStage + 1);
  const progressPercent = modelsLoaded ? 100 : Math.min(92, Math.max(18, loadingStage * 33 + 22));

  const stages = [
    { key: 'asr', label: t('subtitleLoadingStageAsr') },
    { key: 'ml', label: t('subtitleLoadingStageMl') },
    { key: 'trans', label: t('subtitleLoadingStageTrans') },
  ];

  const langFullName = (lang: 'en' | 'zh' | 'ja') =>
    lang === 'en' ? t('subtitleLangEn') : lang === 'zh' ? t('subtitleLangZh') : t('subtitleLangJa');

  const langShortName = (lang: 'en' | 'zh' | 'ja') =>
    lang === 'en' ? t('subtitleLangShortEn') : lang === 'zh' ? t('subtitleLangShortZh') : t('subtitleLangShortJa');

  const langDisplayName = (lang: 'en' | 'zh' | 'ja') =>
    compactBar ? langShortName(lang) : langFullName(lang);

  const sourceOptions: Array<'en' | 'zh'> = ['en', 'zh'];
  const targetOptions: Array<'none' | 'zh' | 'en' | 'ja'> = (['none', 'zh', 'en', 'ja'] as const).filter(
    (l) => l !== sourceLang
  );

  const pairDisplayText = isNone
    ? `${langDisplayName(sourceLang)} · ${t('subtitleModeOriginalOnly')}`
    : `${langDisplayName(sourceLang)} → ${langDisplayName(targetLang)}`;

  const pairTooltip = isNone
    ? `${sourceLang === 'zh' ? t('subtitleSourceAudioZh') : t('subtitleSourceAudioEn')} · ${t('subtitleTranslateNone')}`
    : `${langFullName(sourceLang)} → ${langFullName(targetLang)}`;

  const statusTooltip = fatalError
    ? t('subtitleFatalTitle')
    : !allReady
    ? `${t('subtitlePreparingModels')} (${readyDiskCount}/3)`
    : showLoadingScreen
    ? `${t('subtitleLoadingModelsTitle')} (${activeStepDisplay}/3)`
    : isRunning
    ? t('subtitleRunningTitle')
    : t('subtitlePaused');

  const statusDotClass = fatalError
    ? 'bg-red-400/90'
    : !allReady
    ? 'bg-amber-300/90 subtitle-breath'
    : showLoadingScreen
    ? 'bg-white/75 subtitle-breath'
    : isRunning
    ? 'bg-white/[0.88] subtitle-breath'
    : 'bg-white/30';

  const hasAnyContent = Boolean(continuousSourceText || continuousTargetText);

  const fatalStageLabel = (stage: string) => {
    switch (stage) {
      case 'asr':
        return t('subtitleFatalStageAsr');
      case 'segmentation':
        return t('subtitleFatalStageSegmentation');
      case 'translation':
        return t('subtitleFatalStageTranslation');
      case 'capture':
      case 'feed':
        return t('subtitleFatalStageCapture');
      case 'stream':
        return t('subtitleFatalStageStream');
      case 'lifecycle':
        return t('subtitleFatalStageLifecycle');
      default:
        return t('subtitleFatalStageUnknown');
    }
  };

  const fatalMessage = (error: SubtitleFatalError) => {
    const code = error.code || '';
    if (code === 'ASR_DONE_TIMEOUT') return t('subtitleErrorAsrTimeout');
    if (code.startsWith('ASR_')) return t('subtitleErrorAsr');
    if (code.startsWith('SAT_') || code.startsWith('ML_HELPER_')) {
      return t('subtitleErrorSegmentation');
    }
    if (code.startsWith('TRANSLATION_')) return t('subtitleErrorTranslation');
    if (code.startsWith('CAPTURE_') || code.startsWith('FEED_') || code.startsWith('PCM_')) {
      return t('subtitleErrorCapture');
    }
    if (
      code.startsWith('SSE_') ||
      code.startsWith('BAD_') ||
      code.startsWith('DUPLICATE_') ||
      code.startsWith('UNKNOWN_')
    ) {
      return t('subtitleErrorStream');
    }
    if (
      code.startsWith('RUNTIME_') ||
      code.startsWith('START_') ||
      code.startsWith('MODELS_') ||
      code === 'SERVICE_LOST'
    ) {
      return t('subtitleErrorLifecycle');
    }
    return t('subtitleErrorGeneric');
  };

  const fontPresets: Array<{ id: FontSizePreset; label: string }> = [
    { id: 'small', label: t('subtitleFontSmall') },
    { id: 'medium', label: t('subtitleFontMedium') },
    { id: 'large', label: t('subtitleFontLarge') },
  ];

  const currentFontLabel =
    fontSize === 'small'
      ? t('subtitleFontSmall')
      : fontSize === 'large'
      ? t('subtitleFontLarge')
      : t('subtitleFontMedium');

  const modeButtonLabel = isNone
    ? t('subtitleModeOriginalOnly')
    : showOriginal
    ? t('subtitleModeBilingual')
    : t('subtitleModeTargetOnly');

  return (
    <div
      className="w-full h-full flex flex-col select-none bg-transparent font-sans antialiased box-border"
      onClick={() => {
        if (openMenu) setOpenMenu(null);
      }}
    >
      <div
        className="group relative w-full h-full rounded-[16px] flex flex-col text-white overflow-hidden"
        style={
          isNativeOverlay
            ? undefined
            : {
                // 浏览器预览回退：原生窗口下底色、圆角裁切与 0.5px 描边已下沉到 scrimView 同步缩放
                backgroundColor: 'rgba(18, 18, 22, 0.56)',
                border: '0.5px solid rgba(255, 255, 255, 0.14)',
                boxShadow: 'inset 0 0.5px 0 rgba(255, 255, 255, 0.20)',
              }
        }
      >
        {/* 顶部控制栏（固定 36px，无硬分割线） */}
        <div
          onMouseDown={handleMouseDownOnHeader}
          className="h-[36px] flex items-center justify-between px-3.5 gap-2 text-[12px] select-none shrink-0"
        >
          {/* 左侧：状态点 + 统一语言对选择器 */}
          <div className="flex items-center min-w-0" data-no-drag>
            <button
              type="button"
              title={`${pairTooltip} · ${statusTooltip}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((prev) => (prev === 'lang' ? null : 'lang'));
              }}
              className={`flex items-center gap-2 px-2 py-1 rounded-lg text-[12px] font-medium transition cursor-pointer whitespace-nowrap min-w-0 ${
                openMenu === 'lang'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-white/[0.92] hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`} />
              <span className="truncate">{pairDisplayText}</span>
              <ChevronDown
                className={`w-3 h-3 text-white/[0.52] shrink-0 transition-transform duration-150 ${
                  openMenu === 'lang' ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* 右侧：双语/译文切换、字号、清空、暂停/继续、关闭 */}
          <div className="flex items-center gap-0.5 shrink-0" data-no-drag>
            <button
              type="button"
              disabled={isNone}
              onClick={(e) => {
                e.stopPropagation();
                if (isNone) return;
                setOpenMenu(null);
                setShowOriginal((prev) => !prev);
              }}
              title={
                isNone
                  ? t('subtitleOriginalLocked')
                  : showOriginal
                  ? t('subtitleHideOriginal')
                  : t('subtitleShowOriginal')
              }
              className={`px-2 py-1 rounded-lg text-[12px] font-medium transition whitespace-nowrap ${
                isNone
                  ? 'opacity-40 cursor-not-allowed text-white/60'
                  : showOriginal
                  ? 'bg-white/[0.12] text-white/[0.95] hover:bg-white/[0.18] cursor-pointer'
                  : 'text-white/[0.66] hover:text-white hover:bg-white/[0.09] cursor-pointer'
              }`}
            >
              {modeButtonLabel}
            </button>

            <button
              type="button"
              title={`Aa · ${currentFontLabel}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((prev) => (prev === 'font' ? null : 'font'));
              }}
              className={`px-2 py-1 rounded-lg text-[12px] font-semibold tracking-tight transition cursor-pointer whitespace-nowrap ${
                openMenu === 'font'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-white/[0.78] hover:text-white hover:bg-white/[0.09]'
              }`}
            >
              Aa
            </button>

            {modelsLoaded && hasAnyContent && (
              <button
                type="button"
                onClick={handleClearHistory}
                title={t('subtitleClearHistory')}
                className="p-1.5 rounded-lg text-white/[0.58] hover:text-white hover:bg-white/[0.09] transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
              </button>
            )}

            {allReady && modelsLoaded && !showLoadingScreen && (
              <button
                type="button"
                onClick={toggleListening}
                title={isRunning ? t('subtitlePauseCapture') : t('subtitleResumeCapture')}
                className="p-1.5 rounded-lg text-white/[0.76] hover:text-white hover:bg-white/[0.09] transition cursor-pointer"
              >
                {isRunning ? (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="4.5" width="4" height="15" rx="1" />
                    <rect x="14" y="4.5" width="4" height="15" rx="1" />
                  </svg>
                ) : (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M7.5 4.8v14.4L19 12 7.5 4.8z" />
                  </svg>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleClose}
              title={t('subtitleClose')}
              className="p-1.5 rounded-lg text-white/[0.62] hover:text-white hover:bg-white/[0.12] transition cursor-pointer ml-0.5"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.9} />
            </button>
          </div>
        </div>

        {/* 方案 A 紧凑左对齐语言弹层（贴合触发按钮下方，永不被 NSPanel 裁切；无 backdrop-filter 避免缩放闪白） */}
        {openMenu === 'lang' && (
          <div
            data-no-drag
            data-subtitle-options="lang"
            onClick={(e) => e.stopPropagation()}
            className={`absolute left-3.5 top-[36px] z-30 rounded-xl text-[12px] ${
              isCompactPopover
                ? 'w-[288px] px-2.5 py-1.5 space-y-1'
                : 'w-[256px] p-2 space-y-1.5'
            }`}
            style={{
              backgroundColor: 'rgba(26, 26, 31, 0.94)',
              border: '0.5px solid rgba(255, 255, 255, 0.15)',
              boxShadow: '0 12px 28px rgba(0, 0, 0, 0.44)',
            }}
          >
            {isCompactPopover ? (
              <>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-white/[0.45] text-[12px] shrink-0 ${
                      uiLang === 'en' ? 'w-[58px]' : 'w-[28px]'
                    }`}
                  >
                    {t('subtitleSourceLabel')}
                  </span>
                  <div className="flex-1 grid grid-cols-2 gap-0.5 bg-white/[0.06] p-0.5 rounded-lg">
                    {sourceOptions.map((lang) => {
                      const active = sourceLang === lang;
                      return (
                        <button
                          key={lang}
                          type="button"
                          title={langFullName(lang)}
                          onClick={() => handleSelectSourceLang(lang)}
                          className={`px-2 py-0.5 rounded-md text-[12px] font-medium transition cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white/[0.20] text-white'
                              : 'text-white/[0.58] hover:text-white'
                          }`}
                        >
                          {langDisplayName(lang)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-white/[0.45] text-[12px] shrink-0 ${
                      uiLang === 'en' ? 'w-[58px]' : 'w-[28px]'
                    }`}
                  >
                    {t('subtitleTargetLabel')}
                  </span>
                  <div
                    className={`flex-1 grid gap-0.5 bg-white/[0.06] p-0.5 rounded-lg ${
                      targetOptions.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    {targetOptions.map((lang) => {
                      const active = targetLang === lang;
                      const label = lang === 'none' ? t('subtitleLangNone') : langShortName(lang);
                      const fullTitle = lang === 'none' ? t('subtitleTranslateNone') : langFullName(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          title={fullTitle}
                          onClick={() => handleSelectTargetLang(lang)}
                          className={`px-1.5 py-0.5 rounded-md text-[12px] font-medium transition cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white/[0.20] text-white'
                              : 'text-white/[0.58] hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="text-[12px] leading-[15px] text-white/[0.45] px-1 mb-1">
                    {t('subtitleSourceLabel')}
                  </div>
                  <div className="grid grid-cols-2 gap-1 bg-white/[0.06] p-0.5 rounded-lg">
                    {sourceOptions.map((lang) => {
                      const active = sourceLang === lang;
                      return (
                        <button
                          key={lang}
                          type="button"
                          title={langFullName(lang)}
                          onClick={() => handleSelectSourceLang(lang)}
                          className={`px-2 py-0.5 rounded-md text-[12px] leading-[18px] font-medium transition cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white/[0.20] text-white'
                              : 'text-white/[0.58] hover:text-white'
                          }`}
                        >
                          {langFullName(lang)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] leading-[15px] text-white/[0.45] px-1 mb-1">
                    {t('subtitleTargetLabel')}
                  </div>
                  <div
                    className={`grid gap-1 bg-white/[0.06] p-0.5 rounded-lg ${
                      targetOptions.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    {targetOptions.map((lang) => {
                      const active = targetLang === lang;
                      const label = lang === 'none' ? t('subtitleLangNone') : langFullName(lang);
                      const fullTitle = lang === 'none' ? t('subtitleTranslateNone') : langFullName(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          title={fullTitle}
                          onClick={() => handleSelectTargetLang(lang)}
                          className={`px-1.5 py-0.5 rounded-md text-[12px] leading-[18px] font-medium transition cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-white/[0.20] text-white'
                              : 'text-white/[0.58] hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {openMenu === 'font' && (
          <div
            data-no-drag
            data-subtitle-options="font"
            onClick={(e) => e.stopPropagation()}
            className="absolute right-3.5 top-[36px] z-30 p-1 rounded-xl"
            style={{
              backgroundColor: 'rgba(26, 26, 31, 0.94)',
              border: '0.5px solid rgba(255, 255, 255, 0.15)',
              boxShadow: '0 12px 28px rgba(0, 0, 0, 0.44)',
            }}
          >
            <div className="inline-flex items-center gap-0.5 bg-white/[0.06] p-0.5 rounded-lg">
              {fontPresets.map((preset) => {
                const active = fontSize === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setFontSize(preset.id);
                      setOpenMenu(null);
                    }}
                    className={`px-3 py-1 rounded-md text-[12px] font-medium transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white/[0.20] text-white'
                        : 'text-white/[0.58] hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 主内容区域 */}
        {fatalError ? (
          <div className="flex-1 px-5 py-3 flex flex-col justify-center gap-2 text-[12px] select-text">
            <div className="flex items-center gap-2 text-white/[0.95] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400/90 shrink-0" />
              <span>{t('subtitleFatalTitle')}</span>
              <span className="font-mono text-[11px] text-white/[0.38] ml-auto truncate">
                {fatalStageLabel(fatalError.stage)} · {fatalError.code}
              </span>
            </div>
            <div className="text-white/[0.78] break-words leading-snug">
              {fatalMessage(fatalError)}
            </div>
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <span className="text-white/[0.42] text-[12px] truncate">{t('subtitleFatalHint')}</span>
              <button
                type="button"
                onClick={handleClose}
                className="px-3 py-1 rounded-lg bg-white/[0.12] hover:bg-white/[0.18] text-white text-[12px] font-medium transition cursor-pointer shrink-0"
              >
                {t('subtitleFatalClose')}
              </button>
            </div>
          </div>
        ) : !allReady ? (
          <div className="flex-1 px-5 py-3 flex flex-col justify-center gap-2.5 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/[0.92] font-medium truncate">
                {t('subtitleModelsNotReady')}
              </span>
              {missingModels.length > 0 && (
                <span className="text-white/[0.38] text-[11px] font-mono truncate">
                  {missingModels.join(', ')}
                </span>
              )}
            </div>

            {downloadState?.active ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2 text-white/[0.84] truncate">
                    <svg className="w-3.5 h-3.5 text-white/[0.75] animate-spin shrink-0" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.2" />
                      <path d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                    </svg>
                    <span className="truncate">
                      {downloadState.phase === 'probing'
                        ? t('subtitleProbingSource')
                        : downloadState.phase === 'cleaning'
                        ? t('subtitleCleaningCache')
                        : downloadState.currentFile || downloadState.currentModelName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelDownload}
                    className="px-2.5 py-0.5 rounded-md bg-white/[0.10] hover:bg-white/[0.16] text-white/[0.85] text-[12px] shrink-0 cursor-pointer transition"
                  >
                    {t('subtitleCancelDownloadBtn')}
                  </button>
                </div>
                <div className="w-full h-[2px] rounded-full bg-white/[0.12] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white/[0.85] transition-all duration-200"
                    style={{ width: `${Math.max(3, Math.min(100, downloadState.progressPercent || 0))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-white/[0.45] tabular-nums">
                  <span>
                    {downloadState.selectedSource
                      ? `${
                          downloadState.selectedSource.id === 'mirror'
                            ? t('downloadSourceMirror')
                            : downloadState.selectedSource.id === 'official'
                            ? t('downloadSourceOfficial')
                            : downloadState.selectedSource.name
                        } · ${downloadState.selectedSource.latencyMs}ms`
                      : ''}
                  </span>
                  <span>
                    {(downloadState.downloadedBytes / (1024 * 1024)).toFixed(1)} /{' '}
                    {(downloadState.totalBytes / (1024 * 1024)).toFixed(1)} MB ·{' '}
                    {(downloadState.speedBps / (1024 * 1024)).toFixed(2)} MB/s
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-white/[0.52] text-[12px]">{t('subtitleRunDownloadScript')}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartDownload}
                    className="px-3 py-1 rounded-lg bg-white/[0.16] hover:bg-white/[0.24] text-white text-[12px] font-medium transition cursor-pointer"
                  >
                    {t('subtitleDownloadAllBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenModelsDir}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white/[0.78] text-[12px] flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.7} />
                    <span>{t('subtitleOpenModelsDirBtn')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : showLoadingScreen ? (
          /* 方案 A 极简加载态：单色细环 + 2px 纯白细轨 + 行内步骤文字（无卡片无荧光） */
          <div className="flex-1 px-6 pt-1 pb-3 flex flex-col items-center justify-center select-none">
            <div className="w-full max-w-[440px] space-y-2.5">
              <div className="flex items-center justify-between text-[12px]">
                <div className="flex items-center gap-2 text-white/[0.90] font-medium">
                  <svg className="w-3.5 h-3.5 text-white/[0.78] animate-spin shrink-0" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.2" />
                    <path d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                  <span>{t('subtitleLoadingModelsTitle')}</span>
                </div>
                <span className="text-white/[0.45] tabular-nums">
                  {activeStepDisplay} / 3
                </span>
              </div>

              <div className="w-full h-[2px] rounded-full bg-white/[0.12] overflow-hidden">
                <div
                  className="h-full rounded-full bg-white/[0.85] transition-all duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-center gap-2 text-[12px]">
                {stages.map((st, idx) => {
                  const isDone = loadingStage > idx;
                  const isCurrent = loadingStage === idx;
                  return (
                    <React.Fragment key={st.key}>
                      {idx > 0 && <span className="text-white/[0.20]">·</span>}
                      <span
                        className={
                          isDone
                            ? 'text-white/[0.55]'
                            : isCurrent
                            ? 'text-white/[0.95] font-medium'
                            : 'text-white/[0.32]'
                        }
                      >
                        {isDone ? `✓ ${st.label}` : st.label}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* 严格等行双轨字幕：原文辅（略小柔白常规）、译文主（略大亮白半粗） */
          <div
            className={`flex-1 px-5 pt-[6px] pb-[14px] flex flex-col justify-between overflow-hidden select-text ${
              isSingleTrack ? '' : 'gap-[6px]'
            }`}
          >
            {!hasAnyContent ? (
              <div className="h-full flex items-center justify-center gap-2.5 text-white/[0.72] text-[13.5px] select-none">
                {isRunning && (
                  <span className="subtitle-eq-live flex items-center gap-[2.5px] text-white/[0.55]" aria-hidden="true">
                    <span className="subtitle-eq-bar" />
                    <span className="subtitle-eq-bar" />
                    <span className="subtitle-eq-bar" />
                  </span>
                )}
                <span>
                  {isRunning
                    ? sourceLang === 'zh'
                      ? t('subtitleWaitingAudioZh')
                      : t('subtitleWaitingAudioEn')
                    : t('subtitleCapturePaused')}
                </span>
              </div>
            ) : (
              <>
                {/* 上轨：源文字幕（双语时退居次要层级；纯原文模式升为主层级） */}
                {(showOriginal || isNone) && (
                  <div
                    ref={enStreamRef}
                    style={{
                      height: `${(isNone ? fontCfg.zhLineHeight : fontCfg.enLineHeight) * linePairs}px`,
                      fontSize: `${isNone ? fontCfg.zhFontSize : fontCfg.enFontSize}px`,
                      lineHeight: `${isNone ? fontCfg.zhLineHeight : fontCfg.enLineHeight}px`,
                      textShadow: isNone
                        ? '0 1px 2px rgba(0, 0, 0, 0.48)'
                        : '0 1px 2px rgba(0, 0, 0, 0.42)',
                    }}
                    className={`w-full overflow-y-hidden break-words shrink-0 ${
                      isNone
                        ? 'font-semibold text-white/[0.96] tracking-[0.01em]'
                        : 'font-normal text-white/[0.62] tracking-[0.005em]'
                    }`}
                  >
                    {continuousSourceText}
                  </div>
                )}

                {/* 下轨：目标语言译文（主层级） */}
                {!isNone && (
                  <div
                    ref={zhStreamRef}
                    style={{
                      height: `${fontCfg.zhLineHeight * linePairs}px`,
                      fontSize: `${fontCfg.zhFontSize}px`,
                      lineHeight: `${fontCfg.zhLineHeight}px`,
                      textShadow: '0 1px 2px rgba(0, 0, 0, 0.48)',
                    }}
                    className="w-full overflow-y-hidden font-semibold text-white/[0.96] tracking-[0.01em] break-words shrink-0"
                  >
                    {continuousTargetText}
                    {hasPendingTarget && (
                      <span className="ml-1.5 text-white/[0.45] font-normal text-[0.72em]">
                        {t('subtitlePendingTranslation')}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 右下角拖拽手柄：平时隐藏，悬停面板时浮现 */}
        <div
          onMouseDown={handleMouseDownOnResize}
          className="absolute bottom-1 right-1 w-4 h-4 cursor-nwse-resize opacity-0 group-hover:opacity-60 hover:!opacity-100 flex items-end justify-end p-0.5 select-none transition-opacity duration-150"
          title={t('subtitleResizeWindow')}
        >
          <svg className="w-2.5 h-2.5 text-white/80" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
            <path d="M9 4.5 4.5 9M9 7.8 7.8 9" />
          </svg>
        </div>
      </div>
    </div>
  );
};
