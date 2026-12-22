// 知识库原文展示的工具函数
//
// 设计决定：不再在 APP 内嵌维基页面 iframe。
// 原因：完整 MediaWiki 页面（Vector 2022 皮肤 + 自带 JS + 自带主题）嵌入
// 440px 面板会带来——MediaWiki JS 与父页面共享主线程导致全界面冻结、
// 页面主题跟随系统而非 APP 无法覆盖、巨型页面在窄面板中发热卡顿。
// 因此：抽取正文以原生 React 组件渲染（主题天然跟随 APP）；
// 原版页面通过系统浏览器打开（一键可达）。

let currentContentId = 'wikipedia_zh_all_maxi';
let currentWikiPort = 31236;

export const WIKI_CONTENT_ID = 'wikipedia_zh_all_maxi';
export const WIKI_BASE_URL = `http://127.0.0.1:31236/content/${WIKI_CONTENT_ID}/`;

/** 由 WikiAPI.getStatus() 动态同步当前加载 ZIM 的 contentId 与端口 */
export function setWikiTarget(target: { contentId?: string | null; port?: number | null }) {
  if (target.contentId && String(target.contentId).trim()) {
    currentContentId = String(target.contentId).trim();
  }
  if (typeof target.port === 'number' && Number.isInteger(target.port) && target.port >= 1024 && target.port <= 65535) {
    currentWikiPort = target.port;
  }
}

export function getWikiContentId(): string {
  return currentContentId;
}

/** 原版条目页（系统浏览器打开） */
export function buildWikiExternalUrl(title?: string | null): string {
  const base = `http://127.0.0.1:${currentWikiPort}/content/${currentContentId}/`;
  if (!title) return base;
  return `${base}${encodeURIComponent(title)}`;
}

/**
 * 把条目内的相对资源路径（如 `./_assets_/<hash>/x.png`）解析为同源可访问 URL。
 * 走 Node 代理的 `/content/` 转发（与页面同源，避免额外的 CORS/端口问题）。
 */
export function resolveWikiAsset(src?: string | null): string {
  const raw = (src || '').trim();
  if (!raw) return '';
  if (/^(?:https?:)?\/\//i.test(raw) || raw.startsWith('data:')) return raw;
  const rel = raw.replace(/^\.\//, '').replace(/^\/+/, '');
  return `/content/${currentContentId}/${rel}`;
}
