import {
  decodeEntities,
  getAllVariants,
  getQueryVariants,
  isChineseLang,
  normalizeTextForLang,
  parseWikipediaDOM,
  detectDisambiguation,
  extractSenses,
  assembleArticleContext,
  throwIfAborted,
} from './dom_parser.js';
import { pickSenseWithMainModel, routeArticleSectionsWithSLM } from './planner.js';

/**
 * Kiwix 多通道召回与条目抓取层：
 *  - A 通道：精确 HEAD 探针（含 301/302 重定向解析与外国人名姓段兜底）
 *  - B 通道：标题联想（大小写无关匹配）
 *  - C 通道：消歧义页义项筛选（modelRef 显式传参）
 *  - D 通道：全文检索（支持中文简繁变体兜底）
 */

const NON_ARTICLE_NAMESPACE_PREFIXES = new Set([
  'special', '特殊', 'talk', '討論', '讨论', 'user', '用戶', '用户',
  'wikipedia', '維基百科', '维基百科', 'project', 'file', 'image', '檔案', '文件', '档案',
  'mediawiki', 'template', '模板', 'help', '幫助', '帮助', 'category', '分類', '分类',
  'portal', '主題', '主题', 'draft', '草稿', 'module', '模組', '模块',
  'book', 'course', 'thread', 'summary', 'page', 'index', 'topic', 'timedtext', '朗讀', '朗读',
  'gadget', 'gadget definition', 'media', 'wi', 'wikipedia talk', 'file talk', 'template talk',
]);

const MAX_CANDIDATES = 12;
const SUGGEST_COUNT = 30;
const FULLTEXT_COUNT = 8;
const SENSES_TO_MODEL = 40;

export function isNonArticleTitle(title) {
  const t = String(title || '').trim();
  if (!t) return true;
  const colon = t.search(/[:：]/);
  if (colon <= 0) return false;
  return NON_ARTICLE_NAMESPACE_PREFIXES.has(t.slice(0, colon).trim().toLowerCase());
}

export function relevanceScore(candidate, variants) {
  const title = String(candidate.title || '');
  const lowerTitle = title.toLowerCase();
  const len = title.length || 1;
  let matched = 0;
  for (const v of variants) {
    if (!v) continue;
    const lv = v.toLowerCase();
    if (lowerTitle === lv || lowerTitle.includes(lv)) matched = Math.max(matched, v.length);
  }
  const coverage = matched / len;
  const prefix = variants.some((v) => v && lowerTitle.startsWith(v.toLowerCase())) ? 0.15 : 0;
  const reliability = typeof candidate.reliability === 'number' ? candidate.reliability : 0.5;
  const lengthPenalty = Math.min(0.3, Math.max(0, len - 20) / 100);
  return coverage + prefix + reliability * 0.5 - lengthPenalty;
}

export function cleanArticleTitle(html, fallbackTitle) {
  let canonicalTitle = fallbackTitle;
  const titleTagMatch = html.match(/<title>([^<]+?)<\/title>/i);
  if (titleTagMatch && titleTagMatch[1]) {
    const cleaned = decodeEntities(titleTagMatch[1])
      .replace(/\s*[-–—|]\s*(?:维基百科|維基百科|Wikipedia).*$/i, '')
      .trim();
    if (cleaned) canonicalTitle = cleaned;
  }
  return canonicalTitle;
}

export class WikiRetriever {
  constructor(kiwix, { onStage = () => {} } = {}) {
    this.kiwix = kiwix;
    this.onStage = onStage;
  }

  get contentId() {
    return this.kiwix.contentId || 'wikipedia_zh_all_maxi';
  }

  get port() {
    return this.kiwix.port;
  }

  get language() {
    return this.kiwix.language || 'zh';
  }

  async probeExact(variants) {
    const content = this.contentId;
    const results = await Promise.all(
      variants.map(async (v) => {
        const url = `http://127.0.0.1:${this.port}/content/${content}/${encodeURIComponent(v)}`;
        try {
          const res = await fetch(url, {
            method: 'HEAD',
            redirect: 'manual',
            signal: AbortSignal.timeout(2000),
          });
          if (res.status === 200) {
            return { title: v, path: v, url, source: 'exact', reliability: 0.95 };
          }
          if (res.status === 301 || res.status === 302) {
            const loc = res.headers.get('location') || '';
            const target = decodeURIComponent(loc.split('/').pop() || '');
            if (target) {
              return {
                title: target,
                path: target,
                url: `http://127.0.0.1:${this.port}${loc}`,
                source: 'exact',
                reliability: 0.95,
              };
            }
          }
        } catch {
          // ignore
        }
        return null;
      })
    );
    return results.filter((x) => x && !isNonArticleTitle(x.title));
  }

  async suggestTitles(variants) {
    const content = this.contentId;
    const lists = await Promise.all(
      variants.map(async (v) => {
        try {
          const url = `http://127.0.0.1:${this.port}/suggest?content=${encodeURIComponent(
            content
          )}&term=${encodeURIComponent(v)}&count=${SUGGEST_COUNT}`;
          const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
          if (!res.ok) return [];
          const json = await res.json();
          if (!Array.isArray(json)) return [];
          return json
            .filter((it) => it.kind === 'path' && it.value)
            .map((it, idx) => {
              const title = String(it.value).trim();
              const p = it.path || title;
              return {
                title,
                path: p,
                rank: idx,
                source: 'suggest',
                reliability: 0.6,
                url: `http://127.0.0.1:${this.port}/content/${content}/${encodeURIComponent(p)}`,
              };
            });
        } catch {
          return [];
        }
      })
    );
    const out = [];
    const lowerVariants = variants.map((v) => (v ? v.toLowerCase() : '')).filter(Boolean);
    for (const list of lists) {
      for (const item of list) {
        const t = item.title;
        if (isNonArticleTitle(t)) continue;
        const lowerT = t.toLowerCase();
        if (lowerVariants.some((v) => lowerT.includes(v))) out.push(item);
      }
    }
    return out;
  }

  async fullTextSearch(term, variants = null) {
    const content = this.contentId;
    const terms = Array.isArray(variants) && variants.length > 0 ? variants.slice(0, 2) : [term];
    const seen = new Set();
    const out = [];
    for (const t of terms) {
      if (out.length >= FULLTEXT_COUNT) break;
      try {
        const url = `http://127.0.0.1:${this.port}/search?content=${encodeURIComponent(
          content
        )}&pattern=${encodeURIComponent(t)}&books.count=1&pageLength=${FULLTEXT_COUNT}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
        if (!res.ok) continue;
        const body = await res.text();
        for (const m of body.matchAll(/href="\/content\/[^/]+\/([^"#?]+)"/g)) {
          const title = decodeURIComponent(m[1]);
          if (!title || seen.has(title) || isNonArticleTitle(title)) continue;
          seen.add(title);
          out.push({
            title,
            path: title,
            source: 'fulltext',
            reliability: 0.35,
            url: `http://127.0.0.1:${this.port}/content/${content}/${encodeURIComponent(title)}`,
          });
          if (out.length >= FULLTEXT_COUNT) break;
        }
      } catch {
        // ignore
      }
    }
    return out;
  }

  async resolveCanonical(item) {
    const content = this.contentId;
    const raw = item.path || item.title;
    const url = `http://127.0.0.1:${this.port}/content/${content}/${encodeURIComponent(raw)}`;
    try {
      const res = await fetch(url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(2000),
      });
      if (res.status === 200) return { ...item, path: raw, url };
      if (res.status === 301 || res.status === 302) {
        const loc = res.headers.get('location') || '';
        const canonicalPath = decodeURIComponent(loc.split('/').pop() || '');
        if (canonicalPath) {
          return {
            ...item,
            title: canonicalPath,
            path: canonicalPath,
            url: `http://127.0.0.1:${this.port}${loc}`,
          };
        }
      }
    } catch {
      // ignore
    }
    return { ...item, path: raw, url };
  }

  async resolveCandidates(candidates, variants) {
    if (!candidates || candidates.length === 0) return [];
    const ranked = [...candidates].sort(
      (a, b) => relevanceScore(b, variants) - relevanceScore(a, variants)
    );
    const top = ranked.slice(0, MAX_CANDIDATES);
    const resolved = await Promise.all(
      top.map((c) => (c.source === 'exact' ? c : this.resolveCanonical(c)))
    );
    const byPath = new Map();
    for (const item of resolved) {
      if (item && !byPath.has(item.path)) byPath.set(item.path, item);
    }
    return Array.from(byPath.values());
  }

  async search(rawTerm) {
    if (!rawTerm || !rawTerm.trim() || !this.kiwix.isOnline) return [];
    const variants = getQueryVariants(rawTerm.trim(), this.language);
    if (variants.length === 0) return [];

    const [probe, suggest] = await Promise.all([
      this.probeExact(variants),
      this.suggestTitles(variants),
    ]);
    const merged = [...probe, ...suggest];
    if (merged.length === 0) return [];

    const resolved = await this.resolveCandidates(merged, variants);
    return resolved.map((c) => ({
      title: c.title,
      path: c.path,
      url: c.url,
      exact:
        c.source === 'exact' ||
        variants.some((v) => v && c.title.toLowerCase() === v.toLowerCase()),
    }));
  }

  async getPage(title) {
    if (!this.kiwix.isOnline || !title) return null;
    const articleUrl = `http://127.0.0.1:${this.port}/content/${this.contentId}/${encodeURIComponent(title)}`;
    try {
      const res = await fetch(articleUrl, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return null;
      const html = await res.text();
      const finalUrl = res.url || articleUrl;
      let canonicalTitle = title;
      try {
        const rawLast = new URL(finalUrl).pathname.split('/').pop();
        if (rawLast) canonicalTitle = decodeURIComponent(rawLast);
      } catch {}
      canonicalTitle = cleanArticleTitle(html, canonicalTitle);
      return { html, finalUrl, canonicalTitle };
    } catch {
      return null;
    }
  }

  async getFullArticleText(title) {
    if (!title || !this.kiwix.isOnline) return null;
    const candidates = [title];
    const push = (t) => {
      if (t && !candidates.includes(t)) candidates.push(t);
    };
    const variants = isChineseLang(this.language) ? getAllVariants(title) : [title];
    for (const v of variants) push(v);
    for (const t of [...candidates]) push(t.replace(/ /g, '_'));
    for (const t of candidates) {
      const full = await this._getFullArticleTextOnce(t);
      if (full) return full;
    }
    return null;
  }

  async _getFullArticleTextOnce(title) {
    if (!title || !this.kiwix.isOnline) return null;
    const articleUrl = `http://127.0.0.1:${this.port}/content/${this.contentId}/${encodeURIComponent(title)}`;
    try {
      const res = await fetch(articleUrl, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) return null;
      const html = await res.text();
      const finalUrl = res.url || articleUrl;
      let canonicalTitle = title;
      try {
        const rawLast = new URL(finalUrl).pathname.split('/').pop();
        if (rawLast) canonicalTitle = decodeURIComponent(rawLast);
      } catch {}

      const dom = parseWikipediaDOM(html);
      const norm = (s) => normalizeTextForLang(s, this.language);
      const zh = isChineseLang(this.language);
      const parts = [];
      if (dom.infobox.length > 0) {
        parts.push(
          `${zh ? '[基本档案]' : '[Summary Info]'}\n${dom.infobox
            .map((i) => `${norm(i.key)}: ${norm(i.value)}`)
            .join(' | ')}`
        );
      }
      if (dom.section0.length > 0) {
        parts.push(`${zh ? '[核心导言]' : '[Lead]'}\n${dom.section0.map(norm).join('\n\n')}`);
      }
      for (const s of dom.sections) {
        parts.push(`[${norm(s.title)}]\n${s.paragraphs.map(norm).join('\n\n')}`);
      }
      const context = parts.join('\n\n');
      if (!context) return null;
      return { title: norm(canonicalTitle), url: finalUrl, context };
    } catch {
      return null;
    }
  }

  async fetchSummaryForTitle(
    title,
    userQuery = '',
    rejectStrongDisambig = false,
    signal,
    modelRef = null,
    sessionId = null
  ) {
    throwIfAborted(signal);
    this.onStage('fetching', title, sessionId);
    const page = await this.getPage(title);
    if (!page) return null;
    if (rejectStrongDisambig && detectDisambiguation(page.html).strong) return null;

    const queryStr = Array.isArray(userQuery) ? userQuery.join(' ') : userQuery || title;
    const assembled = await assembleArticleContext(page.html, queryStr, signal, modelRef, {
      language: this.language,
      routeFn: async (q, headings, keys, sig, ref, lang) => {
        this.onStage('routing', '', sessionId);
        return routeArticleSectionsWithSLM(q, headings, keys, sig, ref, lang);
      },
    });
    if (!assembled || !assembled.context) return null;

    return {
      title: normalizeTextForLang(page.canonicalTitle, this.language),
      context: assembled.context,
      url: page.finalUrl,
    };
  }

  async getSummary(title, userQuery = '') {
    if (!title) return null;
    const variants = getQueryVariants(title, this.language);
    for (const v of variants) {
      const summary = await this.fetchSummaryForTitle(v, userQuery, false, undefined, null, null);
      if (summary) return summary;
    }
    return null;
  }

  async resolveForKeyword(keyword, question, signal, modelRef = null, sessionId = null) {
    throwIfAborted(signal);
    const variants = getQueryVariants(keyword, this.language);
    if (variants.length === 0) return { articles: [], trace: 'no-variant' };

    // ① 精确命中（含空格→下划线及中文外国人名姓段兜底）
    const exactInputs = [...variants];
    for (const v of variants) {
      if (v.includes(' ') && !exactInputs.includes(v.replace(/ /g, '_'))) {
        exactInputs.push(v.replace(/ /g, '_'));
      }
    }
    let exactCands = await this.resolveCandidates(await this.probeExact(exactInputs), variants);
    if (exactCands.length === 0 && isChineseLang(this.language) && keyword.includes('·')) {
      const surname = keyword.split('·').pop().trim();
      if (surname && surname !== keyword) {
        exactCands = await this.resolveCandidates(
          await this.probeExact(getAllVariants(surname)),
          variants
        );
      }
    }
    for (const cand of exactCands) {
      throwIfAborted(signal);
      const page = await this.getPage(cand.title);
      if (!page) continue;

      const dis = detectDisambiguation(page.html);
      if (dis.isDisambig) {
        const senses = extractSenses(page.html, isNonArticleTitle, SENSES_TO_MODEL);
        this.onStage('sense', keyword, sessionId);
        const pick = modelRef
          ? await pickSenseWithMainModel(question, senses, signal, modelRef, this.language)
          : null;
        if (pick) {
          const article = await this.fetchSummaryForTitle(
            pick,
            question,
            false,
            signal,
            modelRef,
            sessionId
          );
          if (article) return { articles: [article], trace: 'disambig-picked' };
        }
        if (dis.strong) continue;
      }

      const article = await this.fetchSummaryForTitle(
        cand.title,
        question,
        false,
        signal,
        modelRef,
        sessionId
      );
      if (article) {
        return { articles: [article], trace: dis.isDisambig ? 'disambig-none' : 'exact' };
      }
    }

    // ② 包含命中
    const containCands = await this.resolveCandidates(await this.suggestTitles(variants), variants);
    const picked = [];
    for (const cand of containCands) {
      if (picked.length >= 2) break;
      throwIfAborted(signal);
      const article = await this.fetchSummaryForTitle(
        cand.title,
        question,
        true,
        signal,
        modelRef,
        sessionId
      );
      if (article) picked.push(article);
    }
    if (picked.length > 0) return { articles: picked, trace: 'containment' };

    // ③ 全文检索（带繁简变体兜底）
    const fullCands = await this.resolveCandidates(
      await this.fullTextSearch(keyword, variants),
      variants
    );
    for (const cand of fullCands) {
      if (picked.length >= 2) break;
      throwIfAborted(signal);
      const article = await this.fetchSummaryForTitle(
        cand.title,
        question,
        true,
        signal,
        modelRef,
        sessionId
      );
      if (article) picked.push(article);
    }
    return { articles: picked, trace: picked.length ? 'fulltext' : 'none' };
  }
}
