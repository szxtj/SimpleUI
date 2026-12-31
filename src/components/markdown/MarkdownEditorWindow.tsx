import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Columns2,
  Eye,
  FileText,
  FolderOpen,
  Pencil,
  Save,
  SaveAll,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { SelectionSpeak } from '../SelectionSpeak';
import { useChatFontSize } from '../../hooks/useChatFontSize';
import { mdFileBridge, type MdFilePayload } from '../../services/mdFileBridge';

/**
 * Markdown 编辑器独立窗口（原生 MarkdownEditorPanelController 承载，hash 路由 #/markdown）。
 *
 * 三态布局：编辑 / 分栏 / 浏览。预览侧**直接复用** <MarkdownRenderer>，
 * 与对话区共享同一套 remark/rehype 插件、KaTeX、Mermaid、代码块与表格工具条，
 * 因此「渲染能力完全照搬」不靠复制代码，靠共用组件。
 *
 * 文件读写一律走原生桥（NSOpenPanel / NSSavePanel），没有桥时回退到浏览器方案
 * （file input 打开、Blob 下载保存），保证无头验证也能跑通。
 */

type EditorMode = 'edit' | 'split' | 'preview';

const MODES: { id: EditorMode; labelKey: 'mdModeEdit' | 'mdModeSplit' | 'mdModePreview'; Icon: typeof Pencil }[] = [
  { id: 'edit', labelKey: 'mdModeEdit', Icon: Pencil },
  { id: 'split', labelKey: 'mdModeSplit', Icon: Columns2 },
  { id: 'preview', labelKey: 'mdModePreview', Icon: Eye },
];

const SAMPLE_DOC_ZH = [
  '# Markdown 编辑器',
  '',
  '这份窗口的渲染能力与对话区**完全一致**，下面逐项验证。',
  '',
  '## 文本与列表',
  '',
  '- **加粗**、*斜体*、~~删除线~~、`行内代码`',
  '- 中文标点可以直接被强调包住：**「引号里的加粗」**',
  '- 嵌套列表：',
  '  1. 第一层',
  '  2. 第二层',
  '',
  '> 引用块里的公式同样成立：',
  '> $$E = mc^2$$',
  '',
  '## 表格',
  '',
  '| 能力 | 状态 |',
  '| --- | --- |',
  '| 公式 | ✅ |',
  '| 表格工具条 | ✅ |',
  '| Mermaid | ✅ |',
  '',
  '## 数学公式',
  '',
  '行内 $a^2 + b^2 = c^2$，块级：',
  '',
  '$$',
  '\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}',
  '$$',
  '',
  '## 代码块',
  '',
  '```python',
  'print("Python 代码块可以直接运行")',
  '```',
  '',
  '## Mermaid',
  '',
  '```mermaid',
  'graph LR',
  '  A[编辑] --> B[预览]',
  '  B --> C[保存]',
  '```',
].join('\n');

const SAMPLE_DOC_EN = [
  '# Markdown Editor',
  '',
  'This window shares the **exact same** rendering engine as the chat pane.',
  '',
  '## Text & Lists',
  '',
  '- **Bold**, *italic*, ~~strikethrough~~, `inline code`',
  '- Nested lists:',
  '  1. First level',
  '  2. Second level',
  '',
  '> Formulas inside blockquotes work too:',
  '> $$E = mc^2$$',
  '',
  '## Tables',
  '',
  '| Feature | Status |',
  '| --- | --- |',
  '| Math | ✅ |',
  '| Table toolbar | ✅ |',
  '| Mermaid | ✅ |',
  '',
  '## Math Formulas',
  '',
  'Inline $a^2 + b^2 = c^2$, and block:',
  '',
  '$$',
  '\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}',
  '$$',
  '',
  '## Code Block',
  '',
  '```python',
  'print("Python code blocks can run directly")',
  '```',
  '',
  '## Mermaid',
  '',
  '```mermaid',
  'graph LR',
  '  A[Edit] --> B[Preview]',
  '  B --> C[Save]',
  '```',
].join('\n');

const UNTITLED_ZH = '未命名.md';
const UNTITLED_EN = 'Untitled.md';

export const MarkdownEditorWindow: React.FC = () => {
  const { t, lang } = useI18n();
  const [mode, setMode] = useState<EditorMode>('split');
  /** 分栏模式下当前活跃区域：决定 ⌘+ / ⌘- 缩放编辑框还是预览框 */
  const [activePane, setActivePane] = useState<'editor' | 'preview'>('editor');

  const effectivePane: 'editor' | 'preview' =
    mode === 'edit' ? 'editor' : mode === 'preview' ? 'preview' : activePane;

  const {
    fontSize: chatFontSize,
    zoomIn: zoomInPreview,
    zoomOut: zoomOutPreview,
  } = useChatFontSize({
    storageKey: 'simpleui_md_editor_font_size',
    defaultSize: 15,
    minSize: 12,
    maxSize: 24,
    enabled: effectivePane === 'preview',
  });

  const {
    fontSize: editFontSize,
    zoomIn: zoomInEditor,
    zoomOut: zoomOutEditor,
  } = useChatFontSize({
    storageKey: 'simpleui_md_editor_edit_font_size',
    defaultSize: 13.5,
    minSize: 11,
    maxSize: 24,
    enabled: effectivePane === 'editor',
  });
  const [text, setText] = useState('');
  const [savedText, setSavedText] = useState('');
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /**
   * 顶部 52px 是原生拖拽带（`MarkdownTitleBarDragView` 会把整条带的鼠标事件吃掉）。
   * 浮层（划选浮标、公式工具条）据此避让，规则与主窗口共用 `utils/floatingPanel`：
   * 主窗口不设这个变量 → inset 为 0，行为与改前一致。
   */
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--window-top-inset', '52px');
    return () => {
      root.style.removeProperty('--window-top-inset');
    };
  }, []);

  /**
   * 把顶栏功能区的左边界（CSS px）报给原生。
   *
   * 原生那层 52pt 拖拽带盖住整条顶栏并且会吃掉鼠标事件（WKWebView 吞事件，
   * `isMovableByWindowBackground` 也拖不动窗口），所以「按钮和红绿灯并排」必须靠
   * 它在右侧挖一个洞 —— 洞从哪开始，只能由页面告诉它。
   *
   * 两种变化都要重报：窗口缩放（left 变）、断点切换文字显隐（这一簇的宽度变）。
   * 前者靠 observer 盯着父容器宽度 + window resize，后者靠 observer 盯着自己。
   */
  useEffect(() => {
    const el = chromeActionsRef.current;
    if (!el) return;
    let last = -1;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const left = Math.round(el.getBoundingClientRect().left);
      if (left <= 0 || Math.abs(left - last) < 2) return;
      last = left;
      mdFileBridge.reportChromeHit(left);
    };
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    if (el.parentElement) observer.observe(el.parentElement);
    window.addEventListener('resize', schedule);
    schedule();

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const taRef = useRef<HTMLTextAreaElement | null>(null);
  /** 顶栏功能区（右上角那一簇按钮）—— 用于把它的左边界报给原生拖拽层 */
  const chromeActionsRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const textRef = useRef(text);
  textRef.current = text;
  const pathRef = useRef<string | null>(null);
  const pendingSaveTextRef = useRef<string | null>(null);
  const closeAfterSaveRef = useRef(false);
  const syncingScrollRef = useRef(false);

  const isDirty = text !== savedText;
  const untitled = lang === 'en' ? UNTITLED_EN : UNTITLED_ZH;
  const displayName = fileName || untitled;

  /** 预览用延迟值：长文档连续输入时，编辑区不被整篇重新渲染拖住（与聊天流式同一策略） */
  const deferredText = useDeferredValue(text);

  // ---------------------------------------------------------------- 文件读写

  const suggestedName = useCallback(() => {
    if (fileName) return fileName;
    const firstLine = textRef.current.split('\n').find((line) => line.trim());
    const heading = firstLine?.replace(/^#+\s*/, '').trim();
    if (heading) {
      const safe = heading.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 40).trim();
      if (safe) return `${safe}.md`;
    }
    return untitled;
  }, [fileName, untitled]);

  const handleSave = useCallback(
    (saveAs = false) => {
      const content = textRef.current;
      if (!mdFileBridge.available()) {
        // 浏览器回退：直接下载当前内容
        const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || untitled;
        a.click();
        URL.revokeObjectURL(url);
        setSavedText(content);
        return;
      }

      pendingSaveTextRef.current = content;
      if (!saveAs && pathRef.current) {
        mdFileBridge.save(pathRef.current, content);
      } else {
        mdFileBridge.saveAs(content, suggestedName());
      }
    },
    [fileName, suggestedName, untitled]
  );

  const handleOpen = useCallback(async () => {
    if (isDirty) {
      const ok = await mdFileBridge.confirmDiscard();
      if (!ok) return;
    }
    if (mdFileBridge.available()) {
      mdFileBridge.open();
    } else {
      fileInputRef.current?.click();
    }
  }, [isDirty]);

  const applyLoadedFile = useCallback((name: string, content: string, path: string | null) => {
    setText(content);
    setSavedText(content);
    setFilePath(path);
    pathRef.current = path;
    setFileName(name);
    // 打开新文件后回到编辑态，光标落到开头
    requestAnimationFrame(() => {
      const el = taRef.current;
      if (!el) return;
      el.focus();
      el.selectionStart = el.selectionEnd = 0;
      el.scrollTop = 0;
    });
  }, []);

  useEffect(() => {
    return mdFileBridge.install({
      onOpened: (payload: MdFilePayload) => {
        if (payload.ok) {
          applyLoadedFile(payload.name || untitled, payload.content ?? '', payload.path ?? null);
        } else if (payload.error) {
          setError(payload.error);
        }
      },
      onSaved: (payload: MdFilePayload) => {
        const written = pendingSaveTextRef.current;
        pendingSaveTextRef.current = null;

        if (!payload.ok) {
          if (closeAfterSaveRef.current) {
            closeAfterSaveRef.current = false;
            mdFileBridge.cancelClose();
          }
          if (payload.error) setError(payload.error);
          return;
        }

        // 没有对应写入请求的迟到回包：直接忽略。否则会把「打字但还没保存」的内容标成已保存，
        // 未保存标记消失、关窗也不再提醒 —— 那是真的会丢东西。
        if (written === null) return;

        setSavedText(written);
        if (payload.path) {
          pathRef.current = payload.path;
          setFilePath(payload.path);
        }
        if (payload.name) setFileName(payload.name);
        if (closeAfterSaveRef.current) {
          closeAfterSaveRef.current = false;
          mdFileBridge.closeNow();
        }
      },
      onRequestSaveClose: () => {
        closeAfterSaveRef.current = true;
        handleSave(false);
      },
    });
  }, [applyLoadedFile, handleSave, untitled]);

  /** 把文件名 / 未保存标记 / 代表文件同步给原生（窗口标题、关闭按钮小圆点、关窗提示都靠它） */
  useEffect(() => {
    const push = () =>
      mdFileBridge.syncState({
        name: displayName,
        edited: text !== savedText,
        path: filePath ?? '',
      });
    // 原生重开窗口时会调一次，避免「不保存关闭后重开」时原生与页面状态脱钩
    window.__mdRequestState = push;
    const timer = window.setTimeout(push, 120);
    return () => {
      delete window.__mdRequestState;
      window.clearTimeout(timer);
    };
  }, [displayName, text, savedText, filePath]);

  // ---------------------------------------------------------------- 快捷键

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        handleSave(e.shiftKey);
      } else if (key === 'o') {
        e.preventDefault();
        void handleOpen();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [handleOpen, handleSave]);

  // 供 macOS 顶部菜单栏调用（方案 C：打开 / 保存 / 模式切换 / 按活跃区域缩放字号）
  useEffect(() => {
    const w = window as any;
    w.__mdOpen = () => { void handleOpen(); };
    w.__mdSave = (saveAs: boolean) => { handleSave(Boolean(saveAs)); };
    w.__mdSetMode = (nextMode: EditorMode) => {
      if (nextMode === 'edit' || nextMode === 'split' || nextMode === 'preview') {
        setMode(nextMode);
      }
    };
    w.__adjustFontSize = (delta: number) => {
      if (effectivePane === 'editor') {
        if (delta > 0) zoomInEditor();
        else if (delta < 0) zoomOutEditor();
      } else {
        if (delta > 0) zoomInPreview();
        else if (delta < 0) zoomOutPreview();
      }
    };
    return () => {
      delete w.__mdOpen;
      delete w.__mdSave;
      delete w.__mdSetMode;
      delete w.__adjustFontSize;
    };
  }, [effectivePane, handleOpen, handleSave, zoomInEditor, zoomOutEditor, zoomInPreview, zoomOutPreview]);

  /** 用定界符包住选区（Cmd+B / Cmd+I / Cmd+K） */
  const wrapSelection = useCallback((before: string, after: string, placeholder: string) => {
    const el = taRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = text.slice(start, end) || placeholder;
    const next = text.slice(0, start) + before + selected + after + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = start + before.length;
      el.selectionEnd = start + before.length + selected.length;
    });
  }, [text]);

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = el.value.slice(0, start) + '  ' + el.value.slice(end);
      setText(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
      return;
    }
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'b') {
      e.preventDefault();
      wrapSelection('**', '**', t('mdBoldPlaceholder'));
    } else if (key === 'i') {
      e.preventDefault();
      wrapSelection('*', '*', t('mdItalicPlaceholder'));
    } else if (key === 'k') {
      e.preventDefault();
      wrapSelection('[', '](url)', t('mdLinkPlaceholder'));
    }
  };

  /** 分栏时编辑区滚动按比例带动预览（单向，避免两边互相打架） */
  const handleEditorScroll = () => {
    const el = taRef.current;
    const pv = previewRef.current;
    if (!el || !pv || syncingScrollRef.current) return;
    const max = el.scrollHeight - el.clientHeight;
    const ratio = max > 0 ? el.scrollTop / max : 0;
    syncingScrollRef.current = true;
    pv.scrollTop = ratio * (pv.scrollHeight - pv.clientHeight);
    requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  const loadSample = useCallback(() => {
    setText(lang === 'en' ? SAMPLE_DOC_EN : SAMPLE_DOC_ZH);
    setSavedText('');
    setFileName(null);
    setFilePath(null);
    pathRef.current = null;
    setMode('split');
  }, []);

  const lineCount = useMemo(() => text.split('\n').length, [text]);

  const previewFontStyle = useMemo(
    () => ({ '--chat-font-size': `${chatFontSize}px` }) as React.CSSProperties,
    [chatFontSize]
  );

  const previewPane = (
    <div
      ref={previewRef}
      onMouseDown={() => setActivePane('preview')}
      onPointerDown={() => setActivePane('preview')}
      className="h-full overflow-y-auto overscroll-y-contain"
    >
      <div className="mx-auto w-full max-w-[1280px] px-10 py-6" style={previewFontStyle}>
        {deferredText.trim() ? (
          <MarkdownRenderer content={deferredText} />
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 pt-24 text-center select-none">
            <FileText className="w-8 h-8 text-zinc-300 dark:text-zinc-600" />
            <p className="text-sm text-zinc-500 dark:text-zinc-400">{t('mdEmptyPreview')}</p>
            <button
              type="button"
              data-md-sample="true"
              onClick={loadSample}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-black/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t('mdLoadSample')}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const editorPane = (
    <textarea
      ref={taRef}
      data-md-editor="true"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onFocus={() => setActivePane('editor')}
      onMouseDown={() => setActivePane('editor')}
      onPointerDown={() => setActivePane('editor')}
      onKeyDown={handleEditorKeyDown}
      onScroll={handleEditorScroll}
      spellCheck={false}
      autoCorrect="off"
      autoCapitalize="off"
      style={{ fontSize: `${editFontSize}px`, lineHeight: 1.75 }}
      className="w-full h-full resize-none outline-none bg-transparent px-7 py-6 font-mono text-[#1f2328] dark:text-[#e6e8ec] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 selection:bg-blue-500/20"
      placeholder={t('mdEditorPlaceholder')}
    />
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#f8f9fb] dark:bg-[#18191c] text-[#1f2328] dark:text-[#e6e8ec]">
      {/*
        顶栏与三个系统窗口按钮（红绿灯）同一行：左侧 78px 让给红绿灯，右侧从「打开」
        到三态切换全部右对齐 —— 不再单独占一行，内容因此上移 46px。
        这条带子被原生拖拽层（MarkdownTitleBarDragView）盖住，右侧的鼠标事件靠
        reportChromeHit 报出的左边界「挖洞」让出来；洞的左边是可拖动区域。
        所以：不要在功能区左侧再放可点元素 —— 那边点了会变成拖窗口。
      */}
      <div className="h-[52px] flex-shrink-0 flex items-center justify-end gap-0.5 pl-[78px] pr-3 border-b border-black/[0.06] dark:border-white/[0.07] select-none [container-type:inline-size]">
        <div ref={chromeActionsRef} className="flex items-center gap-0.5 min-w-0">
          <button
            type="button"
            data-md-action="open"
            onClick={() => void handleOpen()}
            title={t('mdOpenHint')}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs whitespace-nowrap text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
          >
            <FolderOpen className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="hidden cq-xl:inline">{t('mdOpen')}</span>
          </button>
          <button
            type="button"
            data-md-action="save"
            onClick={() => handleSave(false)}
            title={t('mdSaveHint')}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs whitespace-nowrap text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
          >
            <Save className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="hidden cq-xl:inline">{t('mdSave')}</span>
          </button>
          <button
            type="button"
            data-md-action="saveAs"
            onClick={() => handleSave(true)}
            title={t('mdSaveAsHint')}
            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs whitespace-nowrap text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
          >
            <SaveAll className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="hidden cq-xl:inline">{t('mdSaveAs')}</span>
          </button>
        </div>

        <div className="hidden cq-2xl:block w-px h-4 bg-black/10 dark:bg-white/10 mx-1.5 flex-shrink-0" />

        {/* 文件名 / 说明文字：窄窗优先隐藏（< 864px）；按钮文字留到更窄才收（< 800px） */}
        <div
          className="hidden cq-2xl:flex items-center gap-1.5 min-w-0 flex-shrink"
          title={filePath || undefined}
        >
          <FileText className="w-3.5 h-3.5 flex-shrink-0 text-zinc-400 dark:text-zinc-500" />
          <span data-md-filename="true" className="text-xs font-medium truncate max-w-[240px]">{displayName}</span>
          {isDirty && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-amber-500 flex-shrink-0"
              title={t('mdUnsaved')}
            />
          )}
        </div>

        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] ml-1 flex-shrink-0">
          {MODES.map(({ id, labelKey, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                data-md-mode={id}
                title={t(labelKey)}
                className={`flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#2b2d33] text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="hidden cq-xl:inline">{t(labelKey)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex-shrink-0 flex items-center justify-between gap-3 px-4 py-1.5 text-[11.5px] text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200/70 dark:border-rose-900/50">
          <span className="truncate">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="flex-shrink-0 hover:underline"
          >
            {t('mdDismiss')}
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex">
        {mode !== 'preview' && (
          <div
            className={`min-w-0 h-full ${
              mode === 'split' ? 'w-1/2 border-r border-black/[0.06] dark:border-white/[0.07]' : 'w-full'
            }`}
          >
            {editorPane}
          </div>
        )}
        {mode !== 'edit' && <div className="min-w-0 h-full flex-1">{previewPane}</div>}
      </div>

      <div className="h-[26px] flex-shrink-0 flex items-center justify-between gap-4 px-4 border-t border-black/[0.06] dark:border-white/[0.07] text-[11px] text-zinc-500 dark:text-zinc-500 select-none">
        <span>
          {t('mdStats')
            .replace('{chars}', String(text.length))
            .replace('{lines}', String(lineCount))}
        </span>
        <span className="truncate max-w-[60%] text-right opacity-70">
          {isDirty ? t('mdUnsaved') : filePath || t('mdNotSavedYet')}
        </span>
      </div>

      {/* 划选浮标：与主窗口 / 浮窗同一个组件（翻译 / 朗读 / 复制），
          没有它预览区划选就只剩系统原生菜单 */}
      <SelectionSpeak />

      {/* 浏览器回退：没有原生桥时用 file input 打开 .md */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => applyLoadedFile(file.name, String(reader.result ?? ''), null);
          reader.readAsText(file);
        }}
      />
    </div>
  );
};

export default MarkdownEditorWindow;
