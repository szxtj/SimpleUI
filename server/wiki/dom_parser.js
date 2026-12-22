import { parse as parseHtml } from 'node-html-parser';
import * as OpenCC from 'opencc-js';

/**
 * 知识库 DOM 解析、私有区标记编解码、OpenCC 简繁归一与消歧义结构检测。
 * 语言策略：仅中文 ZIM（zho / zh / cmn）执行 OpenCC 归一与变体展开，
 * 英文及其他语种 ZIM 保持原文不动。
 */

// ----------------------------- 错误与中止工具 -----------------------------

export function ragFailError(zh, en) {
  return new Error(`${zh} / ${en}`);
}

export function abortError() {
  const e = new Error('rag_aborted');
  e.name = 'AbortError';
  return e;
}

export function throwIfAborted(signal) {
  if (signal && signal.aborted) throw abortError();
}

export function safeParseJson(text) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    let repaired = cleaned;
    if (!repaired.endsWith('}')) {
      if (repaired.includes('"intent_tokens":') && !repaired.endsWith(']')) {
        repaired = repaired.replace(/,[^,]*$/, '') + ']}';
      } else {
        repaired += '}';
      }
      try {
        return JSON.parse(repaired);
      } catch {
        return null;
      }
    }
    return null;
  }
}

// ----------------------------- 语言策略与 OpenCC -----------------------------

const cvtCnToT = OpenCC.Converter({ from: 'cn', to: 't' });
const cvtCnToTw = OpenCC.Converter({ from: 'cn', to: 'tw' });
const cvtCnToTwp = OpenCC.Converter({ from: 'cn', to: 'twp' });
const cvtCnToHk = OpenCC.Converter({ from: 'cn', to: 'hk' });
const cvtTwpToCn = OpenCC.Converter({ from: 'twp', to: 'cn' });
const cvtHkToCn = OpenCC.Converter({ from: 'hk', to: 'cn' });

export function normalizeZimLanguage(raw) {
  const code = String(raw || '').trim().toLowerCase().split(',')[0].split(/[-_]/)[0];
  if (!code) return 'zh';
  if (code === 'zho' || code === 'chi' || code === 'zh' || code === 'cmn' || code === 'yue') return 'zh';
  if (code === 'eng' || code === 'en') return 'en';
  if (code === 'jpn' || code === 'ja') return 'ja';
  return code;
}

export function isChineseLang(lang) {
  return normalizeZimLanguage(lang) === 'zh';
}

export function toSimplifiedChinese(text) {
  if (!text || typeof text !== 'string') return text || '';
  try {
    const t = cvtCnToT(text);
    const tw = cvtTwpToCn(t);
    return cvtHkToCn(tw);
  } catch {
    return text;
  }
}

export function normalizeTextForLang(text, lang) {
  return isChineseLang(lang) ? toSimplifiedChinese(text) : String(text || '');
}

export function getAllVariants(text) {
  if (!text || typeof text !== 'string') return [];
  const trimmed = text.trim();
  if (!trimmed) return [];

  const mainland = toSimplifiedChinese(trimmed);
  const set = new Set([trimmed, mainland]);
  try {
    set.add(cvtCnToT(mainland));
    set.add(cvtCnToTw(mainland));
    set.add(cvtCnToTwp(mainland));
    set.add(cvtCnToHk(mainland));
  } catch {
    // ignore
  }
  return Array.from(set).filter(Boolean);
}

/** 按 ZIM 语种返回查询变体：中文展开 OpenCC 简繁变体，其他语种直接返回原词 */
export function getQueryVariants(text, lang = 'zh') {
  const trimmed = String(text || '').trim();
  if (!trimmed) return [];
  return isChineseLang(lang) ? getAllVariants(trimmed) : [trimmed];
}

// ----------------------------- 常量与结构过滤表 -----------------------------

const DROP_TAGS = new Set(['script', 'style', 'link', 'meta', 'noscript', 'iframe']);

const NON_CONTENT_CLASS_TOKENS = new Set([
  'navbox', 'vertical-navbox', 'sidebar', 'ambox', 'metadata', 'mbox-small',
  'hatnote', 'mw-indicator', 'reflist', 'references', 'mw-references-wrap',
  'mw-editsection', 'sortkey', 'noprint', 'stub', 'catlinks',
  'printfooter', 'toc', 'mw-jump-link', 'mw-hidden-catlinks', 'navbox-styles',
  'mw-empty-elt', 'magnify', 'mw-cite-backlink', 'mw-file-description',
  'navigation-not-searchable', 'shortdescription',
]);

const NON_CONTENT_IDS = new Set(['toc', 'catlinks', 'printfooter', 'mw-navigation', 'mw-panel']);

const BOILERPLATE_SECTIONS = [
  '注释', '註釋', '脚注', '腳註', '参考资料', '參考資料', '参考文献', '參考文獻',
  '出处', '出處', '文献', '文獻', '外部链接', '外部連結', '外部鏈接',
  '参见', '參見', '相关条目', '相關條目', '另见', '另見', '延伸阅读', '延伸閱讀',
  '相关列表', '相關列表', '相关主题', '相關主題',
  'notes', 'references', 'external links', 'see also', 'further reading',
  'footnotes', 'sources', 'bibliography', 'citations',
];

const BLOCK_SELECTOR =
  'p, ul, ol, table, dl, blockquote, pre, h2, h3, h4, h5, h6, figure, .thumb, .gallerybox';

const DISAMBIG_CATEGORY_HINTS = ['消歧义', '消歧義', 'disambiguation'];

const MATHJAX_WRAPPER_TOKENS = ['{\\displaystyle ', '{\\textstyle '];

// ----------------------------- 私有区结构标记 -----------------------------

export const MD_START = '\uE000';
export const MD_END = '\uE001';
export const MD_ESC = '\uE002';
const MARKER_RE = new RegExp(MD_START + '([a-z0-9]+)\\|([\\s\\S]*?)' + MD_END, 'g');

export function mark(kind, payload) {
  return MD_START + kind + '|' + payload + MD_END;
}

export const escapeForNesting = (s) => String(s).split(MD_END).join(MD_ESC);
export const unescapeNesting = (s) => String(s).split(MD_ESC).join(MD_END);

function markerToInjectionText(kind, payload) {
  if (kind === 'img') {
    const i = payload.indexOf('|');
    const caption = convertMarkers(unescapeNesting(i === -1 ? '' : payload.slice(i + 1)));
    return caption ? `[图略] ${caption}` : '[图略]';
  }
  if (kind === 'tex') return payload;
  if (kind === 'sh') return '';
  if (kind === 'tbl') {
    try {
      const t = JSON.parse(payload);
      return (t.r || [])
        .map((cells) =>
          cells
            .map((c) => convertMarkers(unescapeNesting(String(c[0] == null ? '' : c[0]))))
            .filter(Boolean)
        )
        .filter((cells) => cells.length > 0)
        .map((cells) => '| ' + cells.join(' | ') + ' |')
        .join('\n');
    } catch {
      return '';
    }
  }
  return '';
}

export function convertMarkers(s) {
  return String(s).replace(MARKER_RE, (_m, kind, payload) => markerToInjectionText(kind, payload));
}

// ----------------------------- 基础 DOM 辅助 -----------------------------

function tagNameOf(el) {
  return String((el && el.tagName) || '').toLowerCase();
}

export function classTokens(el) {
  const raw = (el && el.getAttribute && el.getAttribute('class')) || '';
  const set = new Set();
  for (const t of raw.split(/\s+/)) if (t) set.add(t);
  return set;
}

export function decodeEntities(s) {
  return String(s)
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => {
      const n = Number(d);
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : '';
    });
}

function stripMathjaxWrappers(tex) {
  let s = tex;
  for (let guard = 0; guard < 50; guard++) {
    const before = s;
    for (const token of MATHJAX_WRAPPER_TOKENS) s = s.split(token).join('{');
    if (s === before) break;
  }
  return s.trim();
}

function imageAltText(img) {
  const cls = classTokens(img);
  const isMath =
    cls.has('mwe-math-fallback-image-inline') ||
    cls.has('mwe-math-fallback-image-display') ||
    cls.has('tex') ||
    (img.parentNode && classTokens(img.parentNode).has('mwe-math-element'));
  if (!isMath) return '';
  const raw = (img.getAttribute('alt') || '').trim();
  const tex = raw ? stripMathjaxWrappers(raw) : '';
  return tex ? ' ' + mark('tex', tex) + ' ' : '';
}

function nodeText(node) {
  if (!node) return '';
  let out = '';
  for (const child of node.childNodes || []) {
    if (child.nodeType === 3) {
      out += child.text != null ? child.text : (child.rawText || '');
    } else if (child.nodeType === 1) {
      const tn = tagNameOf(child);
      if (DROP_TAGS.has(tn)) continue;
      if (tn === 'br') { out += '；'; continue; }
      if (tn === 'sup') { out += '^' + nodeText(child); continue; }
      if (tn === 'sub') { out += '_' + nodeText(child); continue; }
      if (tn === 'img') { out += imageAltText(child); continue; }
      out += nodeText(child);
    }
  }
  return out;
}

function collapse(s) {
  return decodeEntities(String(s)).replace(/\s+/g, ' ').trim();
}

function textOf(node) {
  return collapse(nodeText(node));
}

function emptyDom() {
  return { infobox: [], section0: [], sections: [] };
}

function isNonContent(el) {
  if (NON_CONTENT_IDS.has(el.getAttribute('id') || '')) return true;
  const cls = classTokens(el);
  for (const t of cls) if (NON_CONTENT_CLASS_TOKENS.has(t)) return true;
  return false;
}

function pruneNonContent(content) {
  for (const el of content.querySelectorAll('*')) {
    const tn = tagNameOf(el);
    if (DROP_TAGS.has(tn)) { el.remove(); continue; }
    const style = el.getAttribute('style') || '';
    if (/display\s*:\s*none/i.test(style)) { el.remove(); continue; }
    if (tn === 'sup') {
      const cls = classTokens(el);
      if (cls.has('reference') || cls.has('noprint')) { el.remove(); continue; }
    }
    if (isNonContent(el)) { el.remove(); continue; }
  }
}

function extractInfobox(content) {
  const out = [];
  let table = null;
  for (const t of content.querySelectorAll('table')) {
    if (classTokens(t).has('infobox')) { table = t; break; }
  }
  if (!table) return out;

  let lastKey = '';
  for (const tr of table.querySelectorAll('tr')) {
    const ths = tr.querySelectorAll('th');
    const tds = tr.querySelectorAll('td');
    const key = ths.length ? textOf(ths[0]) : '';
    if (key) lastKey = key;
    const value = tds.map((td) => textOf(td)).filter(Boolean).join(' | ');
    if (key && value) out.push({ key, value });
    else if (!key && value && lastKey) out.push({ key: lastKey, value });
  }

  table.remove();
  return out;
}

function isBoilerplateHeading(title) {
  const t = String(title).trim().toLowerCase();
  if (!t) return false;
  for (const b of BOILERPLATE_SECTIONS) if (t.includes(b)) return true;
  return false;
}

function imageMarker(el) {
  const tag = tagNameOf(el);
  const cls = classTokens(el);
  let captionEl = null;
  if (tag === 'figure') captionEl = el.querySelector('figcaption');
  else if (cls.has('thumb')) captionEl = el.querySelector('.thumbcaption');
  else if (cls.has('gallerybox')) captionEl = el.querySelector('.gallerytext');
  else return null;

  const img = el.querySelector('img');
  const src = img ? (img.getAttribute('src') || '').trim() : '';
  const caption = captionEl ? escapeForNesting(textOf(captionEl)) : '';
  if (!src && !caption) return null;
  return mark('img', src + '|' + caption);
}

function orderedBlocks(content) {
  const all = content
    .querySelectorAll(BLOCK_SELECTOR)
    .filter((el) => !classTokens(el).has('gallery'));
  const set = new Set(all);
  const out = [];
  for (const el of all) {
    let p = el.parentNode;
    let nested = false;
    while (p) {
      if (set.has(p)) { nested = true; break; }
      p = p.parentNode;
    }
    if (!nested) out.push(el);
  }
  return out;
}

function listToText(el) {
  const items = [];
  for (const li of el.querySelectorAll('li')) {
    const t = textOf(li);
    if (t) items.push('· ' + t);
  }
  return items.join('\n');
}

function tableToMarker(el) {
  const rows = [];
  let headerRows = 0;
  let dataStarted = false;

  for (const tr of el.querySelectorAll('tr')) {
    const cells = [];
    let allHeader = true;
    for (const c of tr.childNodes) {
      if (c.nodeType !== 1) continue;
      const tn = tagNameOf(c);
      if (tn !== 'th' && tn !== 'td') continue;
      if (tn !== 'th') allHeader = false;
      const cs = Math.max(1, parseInt(c.getAttribute('colspan') || '1', 10) || 1);
      const rs = Math.max(1, parseInt(c.getAttribute('rowspan') || '1', 10) || 1);
      const t = escapeForNesting(textOf(c));
      cells.push(cs === 1 && rs === 1 ? [t] : [t, cs, rs]);
    }
    if (cells.length === 0) continue;
    if (allHeader && !dataStarted) headerRows++;
    else dataStarted = true;
    rows.push(cells);
  }

  if (rows.length === 0) return '';
  return mark('tbl', JSON.stringify({ h: headerRows, r: rows }));
}

function definitionListToText(el) {
  const lines = [];
  let pendingKey = '';
  for (const c of el.childNodes) {
    if (c.nodeType !== 1) continue;
    const tn = tagNameOf(c);
    const t = textOf(c);
    if (!t) continue;
    if (tn === 'dt') pendingKey = t;
    else if (tn === 'dd') { lines.push(pendingKey ? `${pendingKey}：${t}` : t); pendingKey = ''; }
    else lines.push(t);
  }
  return lines.join('\n');
}

function blockToText(el) {
  const tn = tagNameOf(el);
  if (tn === 'ul' || tn === 'ol') return listToText(el);
  if (tn === 'table') return tableToMarker(el);
  if (tn === 'dl') return definitionListToText(el);
  return textOf(el);
}

export function parseWikipediaDOM(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return emptyDom();

  let root;
  try {
    root = parseHtml(rawHtml);
  } catch {
    return emptyDom();
  }

  const content =
    root.querySelector('.mw-parser-output') ||
    root.querySelector('#mw-content-text') ||
    root.querySelector('body') ||
    root;
  if (!content) return emptyDom();

  pruneNonContent(content);
  const infobox = extractInfobox(content);

  const section0 = [];
  const sections = [];
  let current = null;
  let pendingSubheads = '';

  for (const el of orderedBlocks(content)) {
    const tn = tagNameOf(el);

    if (tn === 'h2') {
      const title = textOf(el);
      if (isBoilerplateHeading(title)) break;
      pendingSubheads = '';
      current = { title, paragraphs: [] };
      sections.push(current);
      continue;
    }

    if (tn === 'h3' || tn === 'h4') {
      pendingSubheads += mark('sh', (tn === 'h3' ? '3' : '4') + '|' + escapeForNesting(textOf(el)));
      continue;
    }
    if (tn === 'h5' || tn === 'h6') continue;

    const marker = imageMarker(el);
    if (marker) {
      (current ? current.paragraphs : section0).push(pendingSubheads + marker);
      pendingSubheads = '';
      continue;
    }

    const text = (pendingSubheads + blockToText(el)).trim();
    pendingSubheads = '';
    if (!text) continue;
    (current ? current.paragraphs : section0).push(text);
  }

  return {
    infobox,
    section0,
    sections: sections.filter((s) => s.title && s.paragraphs.length > 0),
  };
}

// ----------------------------- 消歧义检测与义项抽取 -----------------------------

function disambiguationByCategory(html) {
  const m = html.match(/"wgCategories"\s*:\s*\[([^\]]*)\]/);
  if (!m) return null;
  const cats = m[1].toLowerCase();
  return DISAMBIG_CATEGORY_HINTS.some((h) => cats.includes(h.toLowerCase()));
}

export function detectDisambiguation(html) {
  if (!html) return { isDisambig: false, strong: false, via: 'empty' };

  const byCategory = disambiguationByCategory(html);
  if (byCategory === true) return { isDisambig: true, strong: true, via: 'category' };
  if (byCategory === false) return { isDisambig: false, strong: false, via: 'category' };

  try {
    const root = parseHtml(html);
    const content = root.querySelector('.mw-parser-output') || root.querySelector('body') || root;
    if (content.querySelector('#disambigbox')) {
      return { isDisambig: true, strong: true, via: 'disambigbox' };
    }
    for (const el of content.querySelectorAll('*')) {
      if (tagNameOf(el) === 'a') continue;
      const cls = classTokens(el);
      if (cls.has('disambig') || cls.has('disambigbox') || cls.has('mw-disambig')) {
        return { isDisambig: true, strong: true, via: 'class' };
      }
    }
    const hasInfobox = [...content.querySelectorAll('table')].some((t) =>
      classTokens(t).has('infobox')
    );
    if (hasInfobox) return { isDisambig: false, strong: false, via: 'structural' };

    const h2Count = content.querySelectorAll('h2').length;
    let prose = 0;
    for (const p of content.querySelectorAll('p')) prose += textOf(p).length;
    const linkItems = content.querySelectorAll('li a').length;

    return {
      isDisambig: h2Count === 0 && prose < 400 && linkItems >= 5,
      strong: false,
      via: 'structural',
    };
  } catch {
    return { isDisambig: false, strong: false, via: 'error' };
  }
}

/**
 * 抽取消歧义页的义项列表（优先只扫描剪枝后的 <li> 首链接，避免重复描述和导航模板噪声）。
 */
export function extractSenses(html, isNonArticleTitleFn, maxSenses = 40) {
  const out = [];
  if (!html) return out;
  try {
    const root = parseHtml(html);
    const content = root.querySelector('.mw-parser-output') || root.querySelector('body') || root;
    pruneNonContent(content);
    const seen = new Set();

    const tryPush = (a, sourceEl) => {
      if (!a || out.length >= maxSenses) return false;
      const title = (a.getAttribute('title') || a.text || '').trim();
      if (!title || seen.has(title)) return false;
      if (isNonArticleTitleFn && isNonArticleTitleFn(title)) return false;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || /^[a-z]+:/i.test(href)) return false;
      const description = convertMarkers(textOf(sourceEl)).slice(0, 200);
      if (!description) return false;
      seen.add(title);
      out.push({ title, description });
      return true;
    };

    // 优先每个 <li> 只取首个有效百科链接（最准确、无重复）
    for (const li of content.querySelectorAll('li')) {
      if (out.length >= maxSenses) break;
      const links = li.querySelectorAll('a[href]');
      for (const a of links) {
        if (tryPush(a, li)) break;
      }
    }
    // 若页面没有列表项（罕见旧式排版），退回正文链接
    if (out.length === 0) {
      for (const a of content.querySelectorAll('a[title]')) {
        if (out.length >= maxSenses) break;
        tryPush(a, a.parentNode || content);
      }
    }
    return out;
  } catch {
    return out;
  }
}

// ----------------------------- 原文上下文拼装 -----------------------------

export async function assembleArticleContext(
  rawHtml,
  userQuery,
  signal,
  modelRef = null,
  { language = 'zh', routeFn = null } = {}
) {
  throwIfAborted(signal);
  const dom = parseWikipediaDOM(rawHtml);
  const norm = (s) => convertMarkers(normalizeTextForLang(s, language));

  const normInfobox = dom.infobox.map((item) => ({
    key: norm(item.key),
    value: norm(item.value),
  }));
  const normSection0 = dom.section0.map(norm).filter((p) => p.trim().length > 0);
  const normSections = dom.sections.map((s) => ({
    title: norm(s.title),
    paragraphs: s.paragraphs.map(norm).filter((p) => p.trim().length > 0),
  }));

  const totalLength =
    normSection0.reduce((acc, p) => acc + p.length, 0) +
    normSections.reduce((acc, s) => acc + s.paragraphs.reduce((p1, p2) => p1 + p2.length, 0), 0);

  const zh = isChineseLang(language);
  const infoLabel = zh ? '[基本档案]' : '[Summary Info]';
  const leadLabel = zh ? '[核心导言]' : '[Lead]';

  // 中文 <= 3500 字，英文等西文 <= 8000 字符直接全文注入
  const panoramicLimit = zh ? 3500 : 8000;
  if (totalLength <= panoramicLimit) {
    const parts = [];
    if (normInfobox.length > 0) {
      parts.push(`${infoLabel}\n${normInfobox.map((i) => `${i.key}: ${i.value}`).join(' | ')}`);
    }
    if (normSection0.length > 0) {
      parts.push(`${leadLabel}\n${normSection0.join('\n\n')}`);
    }
    for (const s of normSections) {
      parts.push(`[${s.title}]\n${s.paragraphs.join('\n\n')}`);
    }
    return { mode: 'panoramic', totalLength, context: parts.join('\n\n') };
  }

  // 超长条目：仅在提供 modelRef 与 routeFn 时调用模型路由相关小节
  const headings = normSections.map((s) => s.title);
  const infoboxKeys = normInfobox.map((i) => i.key);
  let route = { sections: [], keys: [] };
  if (modelRef && typeof routeFn === 'function') {
    route = await routeFn(userQuery, headings, infoboxKeys, signal, modelRef, language);
  }

  const parts = [];
  const selectedKeysSet = new Set((route.keys || []).map((k) => k.trim()));
  let chosenInfobox = normInfobox.filter((item) => selectedKeysSet.has(item.key));
  if (chosenInfobox.length === 0) chosenInfobox = normInfobox.slice(0, 8);
  if (chosenInfobox.length > 0) {
    parts.push(`${infoLabel}\n${chosenInfobox.map((i) => `${i.key}: ${i.value}`).join(' | ')}`);
  }
  if (normSection0.length > 0) {
    parts.push(`${leadLabel}\n${normSection0.join('\n\n')}`);
  }

  const routeSections = Array.isArray(route.sections) ? route.sections : [];
  const selectedSectionsSet = new Set(routeSections.map((s) => s.trim().toLowerCase()));
  let loadedSections = normSections.filter(
    (s) =>
      selectedSectionsSet.has(s.title.trim().toLowerCase()) ||
      routeSections.some((target) => {
        const tl = target.toLowerCase();
        const sl = s.title.toLowerCase();
        return sl.includes(tl) || tl.includes(sl);
      })
  );
  if (loadedSections.length === 0) loadedSections = normSections.slice(0, 2);
  for (const s of loadedSections) {
    parts.push(`[${s.title}]\n${s.paragraphs.join('\n\n')}`);
  }

  return { mode: 'routed', totalLength, route, context: parts.join('\n\n') };
}
