// api/_lib/researchParser.js — Tomorrow v4.15 Autonomous Web Researcher Planner, Ranker & Passage Extractor
// Zero-dependency helpers reusing rssParser + security guards (0 Vercel Function slots)

import {
  cleanRssText,
  extractDomain,
  normalizeMatchText,
  normalizeNewsUrl,
} from './rssParser.js';
import { isPrivateOrLocalHost } from './security.js';

const RESEARCH_PREFIX_REGEX =
  /^(?:hãy\s+|làm ơn\s+|giúp mình\s+|giúp t\s+|tìm hiểu\s+|nghiên cứu\s+sâu\s+(?:về\s+)?|nghiên cứu\s+(?:về\s+)?|deep\s+research\s+(?:on|about)?\s*|tổng hợp\s+đa\s+nguồn\s+(?:về\s+)?|phân tích\s+chuyên\s+sâu\s+(?:về\s+)?|báo cáo\s+(?:nghiên cứu\s+)?(?:về\s+)?|kiểm chứng\s+chéo\s+(?:về\s+)?)/i;

const STOPWORDS = new Set([
  'la', 'gi', 've', 'cua', 'cho', 'va', 'voi', 'cac', 'nhung', 'mot', 'hai', 'ba',
  'sau', 'chuyen', 'phan', 'tich', 'tong', 'hop', 'nghien', 'cuu', 'bao', 'cao',
  'so', 'sanh', 'chi', 'tiet', 'toan', 'dien', 'da', 'nguon', 'hay', 'giup', 'minh',
  'the', 'and', 'for', 'with', 'about', 'from', 'into', 'deep', 'research', 'overview',
  'compare', 'comparison', 'analysis', 'latest', 'today', 'hom', 'nay', 'moi', 'nhat',
]);

/**
 * Extracts normalized search tokens from a query for scoring & passage matching.
 */
export function extractResearchTokens(text) {
  const norm = normalizeMatchText(text || '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return [];
  const raw = norm.split(' ').filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return Array.from(new Set(raw)).slice(0, 12);
}

/**
 * Strips conversational research prefixes to isolate the core topic.
 */
export function cleanResearchTopic(rawQuery) {
  let topic = String(rawQuery || '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 2; i += 1) {
    topic = topic.replace(RESEARCH_PREFIX_REGEX, '').trim();
  }
  topic = topic.replace(/[?!.]+$/, '').trim();
  return topic || String(rawQuery || '').trim();
}

/**
 * Decomposes a complex user question into 2-3 bounded multi-hop sub-queries.
 */
export function planResearchSubQueries(rawQuery, maxHops = 3) {
  const safeMax = Math.max(1, Math.min(3, Number(maxHops) || 3));
  const coreTopic = cleanResearchTopic(rawQuery);
  if (!coreTopic) return [];

  const lower = normalizeMatchText(coreTopic);
  const subQueries = [];

  const pushUnique = (hopType, query) => {
    const cleaned = String(query || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    const norm = normalizeMatchText(cleaned);
    if (subQueries.some((item) => normalizeMatchText(item.query) === norm)) return;
    subQueries.push({ hop: subQueries.length + 1, hopType, query: cleaned });
  };

  // Detect comparative queries: "A vs B", "so sánh A và B"
  const vsMatch = coreTopic.match(/(.+?)\s+(?:vs\.?|versus|và|với)\s+(.+)/i);
  const isTechOrAi = /\b(ai|llm|gpt|claude|gemini|deepseek|rag|agent|framework|chip|nvidia|gpu|benchmark|python|rust|react|kubernetes|docker|quantum)\b/i.test(
    lower
  );
  const isScience = /\b(nghiên cứu|khoa học|arxiv|paper|vaccine|sinh học|vật lý|y học|climate|fusion|crispr)\b/i.test(
    lower
  );

  // Hop 1: Core factual overview
  pushUnique('CORE_OVERVIEW', coreTopic);

  if (safeMax >= 2) {
    if (vsMatch) {
      const entityA = cleanResearchTopic(vsMatch[1]).slice(0, 60);
      const entityB = cleanResearchTopic(vsMatch[2]).slice(0, 60);
      if (entityA && entityB) {
        pushUnique(
          'COMPARISON_EVIDENCE',
          `${entityA} vs ${entityB} benchmark pros cons 2026`
        );
      }
    } else if (isTechOrAi) {
      pushUnique('TECH_ECOSYSTEM', `${coreTopic} benchmark architecture 2026`);
    } else if (isScience) {
      pushUnique('SCIENCE_EVIDENCE', `${coreTopic} research findings study 2026`);
    } else {
      pushUnique('RECENT_DEVELOPMENTS', `${coreTopic} cập nhật mới nhất 2026`);
    }
  }

  if (safeMax >= 3) {
    if (vsMatch) {
      pushUnique('PRACTICAL_TRADEOFFS', `${coreTopic} đánh giá thực tế ưu nhược điểm`);
    } else {
      pushUnique('CRITICAL_ANALYSIS', `${coreTopic} ưu nhược điểm rủi ro tác động`);
    }
  }

  return subQueries.slice(0, safeMax);
}

/**
 * Strips tracking query parameters and enforces safe external http/https URLs.
 */
export function canonicalizeResearchUrl(rawUrl) {
  const normalized = normalizeNewsUrl(rawUrl);
  if (!normalized) return '';
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password) return '';
    if (isPrivateOrLocalHost(parsed.hostname)) return '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function tokenizeTitle(title) {
  const norm = normalizeMatchText(title || '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return new Set();
  const words = norm.split(' ').filter((w) => w.length >= 2);
  return new Set(words.length > 0 ? words : norm.split(' ').filter(Boolean));
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Deduplicates, scores, and enforces domain diversity across multi-hop research candidates.
 */
export function dedupeAndRankSources(candidates, queryTokens = [], limit = 8) {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const safeLimit = Math.max(1, Math.min(16, Number(limit) || 8));
  const tokens = Array.isArray(queryTokens) ? queryTokens : extractResearchTokens(String(queryTokens || ''));

  const enriched = [];
  for (const item of candidates) {
    if (!item || !item.title || !item.url) continue;
    const url = canonicalizeResearchUrl(item.url);
    if (!url) continue;

    const title = cleanRssText(item.title, 180);
    const snippet = cleanRssText(item.snippet || item.summary || title, 280);
    const domain = item.domain || extractDomain(url);
    const source = item.source || domain || 'Web';
    if (!title || !domain) continue;

    const haystack = normalizeMatchText(`${title} ${snippet}`);
    let tokenHits = 0;
    for (const tok of tokens) {
      if (tok && haystack.includes(tok)) tokenHits += 1;
    }

    const tokenScore = tokens.length > 0 ? (tokenHits / tokens.length) * 60 : 20;
    const directReadableBonus = domain === 'news.google.com' ? 0 : 18;
    const snippetRichBonus = Math.min(12, Math.floor(snippet.length / 25));
    const authorityBonus =
      /\b(wikipedia\.org|arxiv\.org|semanticscholar\.org|github\.com|reuters\.com|bbc\.co\.uk|vnexpress\.net|tuoitre\.vn|nature\.com|ieee\.org)\b/i.test(
        domain
      )
        ? 10
        : 0;
    const recencyBonus = item.publishedAt ? 4 : 0;

    const score = Math.round((tokenScore + directReadableBonus + snippetRichBonus + authorityBonus + recencyBonus) * 10) / 10;

    enriched.push({
      title,
      url,
      domain,
      source,
      snippet,
      publishedAt: item.publishedAt,
      hop: item.hop || 1,
      hopType: item.hopType || 'CORE_OVERVIEW',
      score,
    });
  }

  enriched.sort((a, b) => b.score - a.score);

  const seenUrls = new Set();
  const acceptedTitles = [];
  const domainCounts = new Map();
  const ranked = [];

  for (const item of enriched) {
    if (seenUrls.has(item.url)) continue;

    const titleTokens = tokenizeTitle(item.title);
    const isDuplicateTitle = acceptedTitles.some(
      (existing) => jaccardSimilarity(existing, titleTokens) >= 0.62
    );
    if (isDuplicateTitle) continue;

    const domCount = domainCounts.get(item.domain) || 0;
    if (domCount >= 2 && ranked.length < safeLimit) {
      continue;
    }

    seenUrls.add(item.url);
    acceptedTitles.push(titleTokens);
    domainCounts.set(item.domain, domCount + 1);
    ranked.push(item);

    if (ranked.length >= safeLimit) break;
  }

  return ranked;
}

/**
 * Selects up to maxPages direct, SSRF-safe, non-wrapper URLs for autonomous deep reading.
 */
export function selectDeepReadTargets(rankedSources, maxPages = 3) {
  if (!Array.isArray(rankedSources) || rankedSources.length === 0) return [];
  const safeMax = Math.max(1, Math.min(4, Number(maxPages) || 3));
  const selected = [];
  const seenDomains = new Set();

  for (const src of rankedSources) {
    if (!src || !src.url) continue;
    const url = canonicalizeResearchUrl(src.url);
    if (!url) continue;
    const domain = src.domain || extractDomain(url);
    // Google News RSS wrappers redirect via JS and fail clean extraction
    if (!domain || domain === 'news.google.com') continue;
    if (/\.(pdf|zip|png|jpe?g|gif|webp|mp4|mp3)$/i.test(url)) continue;
    if (seenDomains.has(domain)) continue;

    seenDomains.add(domain);
    selected.push({ ...src, url, domain });
    if (selected.length >= safeMax) break;
  }

  return selected;
}

/**
 * Strips raw HTML tags/scripts/styles cleanly into readable paragraphs.
 */
export function htmlToReadableText(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  const looksLikeHtml = /<(?:html|head|body|article|main|p|div|script|style)\b/i.test(rawText);
  if (!looksLikeHtml) {
    return rawText
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  let text = rawText
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '\n')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '\n')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, '\n')
    .replace(/<\/(?:p|div|h1|h2|h3|h4|li|tr|article|section|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  text = cleanRssText(text.replace(/\n+/g, ' ||NL|| '));
  return text
    .split('||NL||')
    .map((line) => line.trim())
    .filter((line) => line.length >= 25)
    .join('\n\n');
}

/**
 * Scores and extracts the highest-signal passages from a fetched web page matching query tokens.
 */
export function extractKeyPassages(rawText, queryTokens = [], maxChars = 1100) {
  const readable = htmlToReadableText(rawText);
  if (!readable) return '';

  const tokens = Array.isArray(queryTokens) ? queryTokens : extractResearchTokens(String(queryTokens || ''));
  const rawParagraphs = readable
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-ZÀ-Ỹ0-9])/)
    .map((p) => p.replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim())
    .filter((p) => {
      if (p.length < 45) return false;
      // Drop boilerplate navigation/reader headers
      if (/^(?:title:|url source:|markdown content:|cookie|subscribe|sign in|menu|skip to)/i.test(p)) {
        return false;
      }
      return true;
    });

  if (rawParagraphs.length === 0) {
    return readable.slice(0, maxChars).trim();
  }

  const scored = rawParagraphs.slice(0, 60).map((para, idx) => {
    const normPara = normalizeMatchText(para);
    let hits = 0;
    for (const tok of tokens) {
      if (tok && normPara.includes(tok)) hits += 1;
    }
    const density = tokens.length > 0 ? hits / tokens.length : 0;
    const hasNumbersOrFacts = /\d+(?:\.\d+)?%|\b202[4-6]\b|\$\d+/.test(para) ? 0.18 : 0;
    const positionBias = idx < 4 ? 0.12 : 0;
    const lengthScore = Math.min(0.25, para.length / 800);
    return {
      idx,
      para: para.length > 360 ? `${para.slice(0, 357).trim()}...` : para,
      score: density * 2.0 + hasNumbersOrFacts + positionBias + lengthScore,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const chosen = [];
  let totalLen = 0;
  for (const entry of scored) {
    const separatorLen = chosen.length > 0 ? 3 : 0;
    if (totalLen + entry.para.length + separatorLen > maxChars) {
      if (chosen.length === 0) {
        chosen.push({ idx: entry.idx, para: `${entry.para.slice(0, Math.max(80, maxChars - 3)).trim()}...` });
      }
      break;
    }
    chosen.push(entry);
    totalLen += entry.para.length + separatorLen;
    if (chosen.length >= 4) break;
  }

  chosen.sort((a, b) => a.idx - b.idx);
  return chosen.map((c) => c.para).join(' • ');
}
