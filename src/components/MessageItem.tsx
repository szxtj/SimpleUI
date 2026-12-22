import React, { useState } from 'react';
import { ChatMessage } from '../types/chat';
import { useI18n } from '../i18n';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ThinkingAccordion } from './ThinkingAccordion';
import { StageLadder } from './StageLadder';
import { Check, Copy, AlertCircle, BookOpen, ExternalLink, RotateCcw, Trash2, FileText } from 'lucide-react';
import { RawMarkdownModal } from './RawMarkdownModal';
import { ImagePreviewModal } from './ImagePreviewModal';
import { MessageSpeechBar, MessageSpeechTrigger } from './MessageSpeech';

interface MessageItemProps {
  message: ChatMessage;
  onOpenWiki?: (title: string) => void;
  onRetry?: (messageId: string) => void;
  onDelete?: (messageId: string) => void;
  /** 用户气泡的重试目标：紧随其后的助手回复 id（与浮窗的用户气泡重试一致） */
  retryTargetId?: string;
  /**
   * 回答原文 / 发送的图片：主窗口传回调 → 在右侧面板开标签页。
   * 不传则退回组件内部的旧弹窗（防御：漏接一处只会"没升级"，不会点了没反应）。
   */
  onOpenRawText?: (payload: { messageId: string; content: string }) => void;
  onOpenImage?: (payload: { messageId: string; images: string[]; index: number }) => void;
  /**
   * 本条消息仍在流式输出（`isGenerating` 且是最后一条）。
   * 只用于识别「末尾那个还没写完的代码块」—— 前面的块写完即可预览。
   */
  streaming?: boolean;
}

export const MessageItem: React.FC<MessageItemProps> = React.memo(({
  message,
  onOpenWiki,
  onRetry,
  onDelete,
  retryTargetId,
  onOpenRawText,
  onOpenImage,
  streaming = false,
}) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [showRawModal, setShowRawModal] = useState(false);
  const [showRagRawModal, setShowRagRawModal] = useState(false);
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);
  const isUser = message.role === 'user';
  /**
   * 阶段是否仍在进行 —— 只看消息自身的 pending（服务端实时同步到所有窗口），
   * 因此两个窗口的展开/收起时机完全一致：没结束就不收起，结束了就收起。
   */
  const phasesActive = !!message.pending && !message.error;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error('Failed to copy message:', e);
    }
  };

  return (
    <div className={`w-full min-w-0 ${isUser ? 'flex justify-end' : ''}`}>
      {isUser ? (
        /* User Message: Rounded pill bubble on the right with icon-only copy button below */
        <div className="flex flex-col items-end max-w-[90%] cq-md:max-w-[85%] cq-lg:max-w-[75%] min-w-0 w-fit group">
          <div className="w-fit max-w-full min-w-0 rounded-[20px] px-3.5 cq-md:px-4 py-2 cq-md:py-2.5 bg-[#e9ebf0] text-[#1f2328] dark:bg-[#2d3037] dark:text-[#f1f3f7] border border-black/5 dark:border-white/5 shadow-sm">
            {/* User image attachments */}
            {message.images && message.images.length > 0 && (
              <div data-copy-ignore="true" className="flex flex-wrap gap-2 mb-2 select-none">
                {message.images.map((imgUrl, i) => (
                  <img
                    key={i}
                    src={imgUrl}
                    alt={`upload-${i}`}
                    draggable={false}
                    data-message-image="true"
                    onClick={() =>
                      onOpenImage
                        ? onOpenImage({ messageId: message.id, images: message.images || [], index: i })
                        : setPreviewImageIndex(i)
                    }
                    className="max-w-[200px] cq-md:max-w-[240px] max-h-[200px] cq-md:max-h-[240px] rounded-xl object-cover border border-black/10 dark:border-white/10 shadow-sm select-none cursor-zoom-in hover:opacity-90 active:scale-[0.98] transition-all"
                  />
                ))}
              </div>
            )}
            <div
              data-readable="true"
              className="break-words leading-relaxed max-w-full min-w-0"
              style={{ fontSize: 'var(--chat-font-size, 15px)' }}
            >
              <MarkdownRenderer
                content={message.content}
                breaks={true}
                className="markdown-user text-[#1f2328] dark:text-[#f1f3f7] max-w-full min-w-0"
              />
            </div>
          </div>

          {/* User question action bar: icon-only Copy + Retry（与浮窗一致；重试=重新发送本轮，生成中先停止） */}
          <div className="mt-1 flex items-center pr-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-black/5 dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-white/5 transition-colors"
              title={copied ? t('copied') : t('copyQuestionTooltip')}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            {onRetry && retryTargetId && (
              <button
                onClick={() => onRetry(retryTargetId)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-black/5 dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-white/5 transition-colors"
                title={t('retryTooltip')}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Assistant Message: Clean full-width flow on the left (Qianwen Style) */
        <div className="space-y-2 w-full min-w-0 text-[#1f2328] dark:text-[#ecedf1]">
          {/* 知识库 / 引擎阶段阶梯（一层一层往下固化，带各阶段耗时）——
              渲染在思考条**上方**，思考条始终在最下面（用户要求）。两窗口共用本组件。 */}
          <StageLadder
            messageId={message.id}
            records={message.stages}
            phasesActive={phasesActive}
            turnStage={message.stage}
            prefillStartedAt={message.prefillStartedAt}
            ragContext={message.ragContext}
            onOpenRagContext={
              message.ragContext
                ? () =>
                    onOpenRawText
                      ? onOpenRawText({
                          messageId: `${message.id}-rag`,
                          content: message.ragContext!,
                        })
                      : setShowRagRawModal(true)
                : undefined
            }
          />
          {/* Thinking Process Accordion */}
          {(message.reasoningContent || message.isThinking) && (
            <ThinkingAccordion
              content={message.reasoningContent}
              isThinking={message.isThinking}
              duration={message.thinkingDuration}
            />
          )}

          {/* Assistant Text / Markdown / KaTeX
              （思考中且尚无正文时不再额外渲染"Thinking..."——折叠条头部已表达同样状态） */}
          {message.content ? (
            <div data-readable="true" className="leading-relaxed min-w-0 max-w-full" style={{ fontSize: 'var(--chat-font-size, 15px)' }}>
              <MarkdownRenderer content={message.content} streaming={streaming} />
            </div>
          ) : null}

          {/* Error Message notice if any */}
          {message.error && (
            <div className="mt-2.5 flex items-center gap-1.5 text-xs text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 px-3 py-2 rounded-xl">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{message.error}</span>
            </div>
          )}

          {/* Offline Wiki Citations */}
          {message.citations && message.citations.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 select-none animate-in fade-in duration-200">
              <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 mr-1 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                {t('wikiCitations')}:
              </span>
              {message.citations.map((c, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenWiki?.(c.title);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-emerald-500/10 hover:bg-emerald-500/20 active:bg-emerald-500/30 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 hover:border-emerald-500/35 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer select-none"
                  title={c.title}
                >
                  <span className="font-medium truncate max-w-[200px] pointer-events-none select-none">{c.title}</span>
                  <ExternalLink className="w-3 h-3 opacity-60 pointer-events-none flex-shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* Assistant Message Footer: Action buttons (Copy, Retry, Delete) - NO TEXT + Metrics
              条件不用 content：思考/prefill 阶段中断时 content 为空，但回合已结束，
              操作按钮与指标同样应该显示。生成中（isThinking/pending）则不显示。 */}
          {!message.isThinking && !message.pending && (
            <div className="mt-2.5 flex items-center gap-3 select-none">
              <div className="flex items-center gap-0.5 text-zinc-500 dark:text-zinc-400">
                {/* 复制 */}
                <button
                  onClick={handleCopy}
                  className="p-1.5 rounded-lg hover:text-zinc-900 hover:bg-black/5 dark:hover:text-white dark:hover:bg-white/5 transition-colors cursor-pointer"
                  title={copied ? t('copied') : t('copyTooltip')}
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>

                {/* 查看原始 Markdown —— 主窗口走右侧面板的「原文」标签页 */}
                {message.content && (
                  <button
                    onClick={() =>
                      onOpenRawText
                        ? onOpenRawText({ messageId: message.id, content: message.content })
                        : setShowRawModal(true)
                    }
                    data-open-raw="true"
                    className="p-1.5 rounded-lg hover:text-zinc-900 hover:bg-black/5 dark:hover:text-white dark:hover:bg-white/5 transition-colors cursor-pointer"
                    title={t('viewRawMarkdown')}
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* 朗读本条回答（在重试左边）——语音合成的唯一入口 */}
                {message.content && (
                  <MessageSpeechTrigger
                    messageId={message.id}
                    content={message.content}
                    title={t('speakMessage')}
                  />
                )}

                {/* 重试 */}
                {onRetry && (
                  <button
                    onClick={() => onRetry(message.id)}
                    className="p-1.5 rounded-lg hover:text-zinc-900 hover:bg-black/5 dark:hover:text-white dark:hover:bg-white/5 transition-colors cursor-pointer"
                    title={t('retryTooltip')}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* 删除此轮对话 (连带删除问和答) */}
                {onDelete && (
                  <button
                    onClick={() => onDelete(message.id)}
                    className="p-1.5 rounded-lg hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                    title={t('deleteTurnTooltip')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Next to action buttons: Gray Prefill & tok/s Metrics
                  prefill 只留速度、不再显示耗时——耗时已由上方阶段阶梯的
                  「正在载入上下文 X.Xs」那行承担，避免同一信息重复两处。 */}
              {message.metrics && (
                <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  {message.metrics.ttftMs > 0 && message.metrics.promptTokens > 0
                    ? `${t('metricsPrefill')} ${(message.metrics.promptTokens / (message.metrics.ttftMs / 1000)).toFixed(1)} tok/s · `
                    : ''}
                  {`${t('metricsDecode')} ${message.metrics.tokensPerSecond} tok/s`}
                </span>
              )}
            </div>
          )}

          {/* 朗读进度 / 播放条：进度态与播放态同高（44px），状态切换不会让对话区跳动 */}
          {message.content && <MessageSpeechBar messageId={message.id} content={message.content} />}

          {/* 原始 Markdown 弹窗 */}
          <RawMarkdownModal
            isOpen={showRawModal}
            onClose={() => setShowRawModal(false)}
            content={message.content || ''}
          />
          {message.ragContext && (
            <RawMarkdownModal
              isOpen={showRagRawModal}
              onClose={() => setShowRagRawModal(false)}
              content={message.ragContext}
            />
          )}
        </div>
      )}

      {/* 图片大图预览弹窗 */}
      {message.images && message.images.length > 0 && previewImageIndex !== null && (
        <ImagePreviewModal
          isOpen={previewImageIndex !== null}
          onClose={() => setPreviewImageIndex(null)}
          images={message.images}
          initialIndex={previewImageIndex}
        />
      )}
    </div>
  );
});

MessageItem.displayName = 'MessageItem';
