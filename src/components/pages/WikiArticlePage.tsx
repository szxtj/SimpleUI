import React, { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import { pageHeaderClass } from '../pageHeader';
import { WikiAPI } from '../../services/api';
import { buildWikiExternalUrl, getWikiContentId } from '../../utils/wikiFrame';
import { WikiContextView } from '../WikiContextView';
import { KbUnavailable } from '../KbUnavailable';
import type { PageChrome } from '../../types/panel';

/**
 * 条目全文缓存：模块级 → 同一条目开两个标签也只拉一次。
 * 以 `contentId:title` 为键，避免切换 ZIM 后读取到旧包缓存。
 */
const articleCache = new Map<string, string>();

interface WikiArticlePageProps {
  title: string;
  kbReady: boolean;
  chrome?: PageChrome;
}

/**
 * 统一的百科条目阅读页（主窗口标签 / 浮窗整页共用）。
 * 从引用胶囊跳转与主动搜索打开呈现完全一致的纯净全文。
 */
export const WikiArticlePage: React.FC<WikiArticlePageProps> = ({
  title,
  kbReady,
  chrome,
}) => {
  const { t } = useI18n();
  const cacheKey = `${getWikiContentId()}:${title}`;
  const [text, setText] = useState<string | null>(() => articleCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cached = articleCache.get(cacheKey);
    if (cached) {
      setText(cached);
      setLoading(false);
      return;
    }
    if (!kbReady) {
      setText(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setText(null);
    WikiAPI.getFullArticle(title)
      .then((data) => {
        if (cancelled) return;
        if (data?.context) {
          articleCache.set(cacheKey, data.context);
          setText(data.context);
        } else {
          setText(null);
        }
      })
      .catch(() => {
        if (!cancelled) setText(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [title, cacheKey, kbReady]);

  return (
    <div className="flex h-full min-h-0 flex-col" data-page="wiki-article">
      <div className={pageHeaderClass({ gap: 'gap-2', padding: chrome?.padding })}>
        {chrome?.leading}
        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <BookOpen className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] leading-none text-zinc-500 dark:text-zinc-400">
            {t('offlineWikiTitle')}
          </div>
          <div
            className="mt-0.5 truncate text-[13px] font-semibold leading-tight text-[#1f2328] dark:text-[#f1f3f7]"
            title={title}
          >
            {title}
          </div>
        </div>

        {kbReady && (
          <a
            href={buildWikiExternalUrl(title)}
            target="_blank"
            rel="noreferrer"
            className="flex-shrink-0 rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
            title={t('openExternal')}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        {chrome?.trailing}
      </div>

      <div className="min-h-0 flex-1 select-text overflow-y-auto bg-white dark:bg-[#1e1f24]">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-zinc-400">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
            <span className="text-xs">{t('wikiLoading')}</span>
          </div>
        ) : text ? (
          <div data-wiki-body="true">
            <WikiContextView text={text} />
          </div>
        ) : kbReady ? (
          <div className="px-4 py-8 text-center text-xs text-zinc-400">{t('wikiNoResults')}</div>
        ) : (
          <KbUnavailable />
        )}
      </div>
    </div>
  );
};
