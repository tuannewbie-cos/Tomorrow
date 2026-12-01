// api/_lib/urlReader.js — Tomorrow v4.16 Deep URL Reader
// SSRF-hardened URL validator, smart source normalizer, Jina Markdown cleaner, and HTML fallback reader

import { isPrivateOrLocalHost } from './security.js';
import { safeUpstreamFetch } from './fetcher.js';

const MAX_URL_LENGTH = 2048;
const DEFAULT_MAX_CHARS = 16000;

/**
 * Validates that a URL is a safe public http/https URL (strict SSRF guard).
 * Blocks file:, javascript:, data:, ftp:, embedded credentials, >2048 chars, and private/local IPs & hosts.
 */
export function isSafePublicHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;

  // Reject control characters or whitespace inside URL
  if (/[\x00-\x1F\x7F\s]/.test(trimmed)) return false;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  const hostname = (parsed.hostname || '').trim().toLowerCase();
  if (!hostname) return false;

  if (isPrivateOrLocalHost(hostname)) {
    return false;
  }

  // Also block numeric/decimal/octal/hex IP obfuscation forms (e.g., 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(hostname)) {
    return false;
  }

  // Must look like a valid public domain (at least one dot, unless public IPv4/IPv6 already cleared)
  if (!hostname.includes('.') && !hostname.includes(':')) {
    return false;
  }

  return true;
}

/**
 * Normalizes a public URL, classifies its sourceType, and resolves GitHub blob -> raw URL when applicable.
 */
export function normalizeReadableUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  const parsed = new URL(trimmed);
  const domain = parsed.hostname.toLowerCase().replace(/^www\./, '');

  let sourceType = 'article';
  let githubRawUrl = null;

  if (domain === 'github.com' || domain === 'raw.githubusercontent.com' || domain === 'gist.github.com') {
    sourceType = 'github';
    if (domain === 'github.com') {
      const blobMatch = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
      if (blobMatch) {
        const [, owner, repo, branch, filePath] = blobMatch;
        githubRawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      }
    }
  } else if (domain === 'arxiv.org' || domain.endsWith('.arxiv.org')) {
    sourceType = 'arxiv';
  } else if (
    domain.includes('wikipedia.org') ||
    domain.startsWith('docs.') ||
    domain.includes('developer.mozilla.org') ||
    domain.includes('react.dev') ||
    domain.includes('nextjs.org') ||
    domain.includes('expo.dev') ||
    parsed.pathname.includes('/docs/')
  ) {
    sourceType = 'docs';
  }

  return {
    normalizedUrl: parsed.toString(),
    domain,
    sourceType,
    githubRawUrl,
  };
}

function countWords(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function truncateAtBoundary(text, maxChars) {
  if (!text || text.length <= maxChars) {
    return { text: text || '', truncated: false };
  }

  const slice = text.slice(0, maxChars);
  // Prefer paragraph boundary in the last 20% of the window
  const minCut = Math.floor(maxChars * 0.8);
  const paraIdx = slice.lastIndexOf('\n\n');
  if (paraIdx >= minCut) {
    return { text: slice.slice(0, paraIdx).trim(), truncated: true };
  }

  // Next prefer sentence boundary
  const sentenceMatch = slice.slice(minCut).match(/^([\s\S]*?[.!?…])(?:\s|$)/);
  if (sentenceMatch && sentenceMatch[1]) {
    return { text: (slice.slice(0, minCut) + sentenceMatch[1]).trim(), truncated: true };
  }

  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= minCut ? slice.slice(0, lastSpace) : slice;
  return { text: cut.trim(), truncated: true };
}

const NOISE_LINE_PATTERNS = [
  /^(skip to (main )?content|jump to navigation|table of contents|cookie policy|accept( all)? cookies|manage cookies|privacy policy|terms of service|sign in|log in|sign up|subscribe|newsletter|share this article|follow us|advertisement|sponsored)$/i,
  /^we use cookies/i,
  /^this website uses cookies/i,
  /^by clicking ["']?accept/i,
  /^\[?(home|menu|search|login|register|subscribe)\]?(\s*\|\s*\[?(home|menu|search|login|register|subscribe)\]?)+$/i,
  /^!\[[^\]]*\]\(\s*\)$/,
  /^={3,}$|^-{3,}$|^\*{3,}$/,
];

/**
 * Cleans r.jina.ai Markdown output: extracts title, strips Jina boilerplate, navigation/cookie noise,
 * empty image links, collapses blank lines, computes wordCount/readingTimeMin, and truncates cleanly.
 */
export function cleanJinaMarkdown(rawText, url = '', maxChars = DEFAULT_MAX_CHARS) {
  const safeMax = typeof maxChars === 'number' && maxChars > 200 ? maxChars : DEFAULT_MAX_CHARS;
  const input = String(rawText || '').replace(/\r\n/g, '\n');

  let title = '';
  let publishedTime = '';
  const keptLines = [];

  const lines = input.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (/^Title:\s*/i.test(trimmed)) {
      const candidate = trimmed.replace(/^Title:\s*/i, '').trim();
      if (candidate && !title) title = candidate;
      continue;
    }

    if (/^URL Source:\s*/i.test(trimmed)) {
      continue;
    }

    if (/^Published Time:\s*/i.test(trimmed)) {
      publishedTime = trimmed.replace(/^Published Time:\s*/i, '').trim();
      continue;
    }

    if (/^Markdown Content:\s*$/i.test(trimmed)) {
      continue;
    }

    // Remove empty/broken image markdown syntax anywhere on the line
    let cleanedLine = rawLine
      .replace(/!\[\s*\]\([^)]*\)/g, '')
      .replace(/!\[[^\]]*\]\(\s*\)/g, '')
      .replace(/!\[Image \d+:[^\]]*\]\([^)]*\)/gi, '')
      .trimEnd();

    const cleanedTrimmed = cleanedLine.trim();

    if (!cleanedTrimmed) {
      keptLines.push('');
      continue;
    }

    // Capture first H1 heading as title if not set
    if (!title && /^#\s+/.test(cleanedTrimmed)) {
      title = cleanedTrimmed.replace(/^#+\s+/, '').trim();
    }

    // Filter navigation / cookie / boilerplate single lines
    if (NOISE_LINE_PATTERNS.some((re) => re.test(cleanedTrimmed))) {
      continue;
    }

    // Filter nav-like bullet lists consisting only of very short link items like "* [Home](...)"
    if (/^[-*]\s+\[[^\]]{1,24}\]\([^)]+\)$/.test(cleanedTrimmed)) {
      const linkLabel = (cleanedTrimmed.match(/\[([^\]]+)\]/) || [])[1] || '';
      if (/^(home|about|contact|login|sign in|sign up|menu|search|privacy|terms|cookies|pricing|blog|news|help|faq|trang chủ|đăng nhập|đăng ký|liên hệ|giới thiệu)$/i.test(linkLabel.trim())) {
        continue;
      }
    }

    keptLines.push(cleanedLine);
  }

  // Collapse 3+ consecutive newlines into max 2 newlines
  const joined = keptLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const { text: content, truncated } = truncateAtBoundary(joined, safeMax);
  const wordCount = countWords(content);
  const readingTimeMin = Math.max(1, Math.ceil(wordCount / 220));

  if (!title) {
    try {
      title = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      title = 'Trang web';
    }
  }

  return {
    title,
    content,
    wordCount,
    readingTimeMin,
    truncated,
    ...(publishedTime ? { publishedTime } : {}),
  };
}

function decodeBasicHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'");
}

function extractTextFromHtml(html, url, maxChars = DEFAULT_MAX_CHARS) {
  const source = String(html || '');
  const titleMatch = source.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeBasicHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';

  const stripped = source
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<(p|div|section|article|br|li|h[1-6]|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const decoded = decodeBasicHtmlEntities(stripped)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const { text: content, truncated } = truncateAtBoundary(decoded, maxChars);
  const wordCount = countWords(content);
  const readingTimeMin = Math.max(1, Math.ceil(wordCount / 220));

  let resolvedTitle = title;
  if (!resolvedTitle) {
    try {
      resolvedTitle = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      resolvedTitle = 'Trang web';
    }
  }

  return {
    title: resolvedTitle,
    content,
    wordCount,
    readingTimeMin,
    truncated,
  };
}

/**
 * Deeply reads a public URL via GitHub raw (for blob files), r.jina.ai Markdown reader,
 * or direct HTML extraction fallback.
 */
export async function readUrlDeeply(rawUrl, options = {}) {
  const timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 6500;
  const maxChars = typeof options.maxChars === 'number' && options.maxChars > 200 ? options.maxChars : DEFAULT_MAX_CHARS;

  if (!isSafePublicHttpUrl(rawUrl)) {
    return {
      ok: false,
      status: 403,
      error: 'TARGET_NOT_ALLOWED',
      reason: 'URL is invalid, non-HTTP(S), or points to an internal/private network target',
    };
  }

  const { normalizedUrl, domain, sourceType, githubRawUrl } = normalizeReadableUrl(rawUrl);

  // 1. Fast path for GitHub blob source files
  if (githubRawUrl) {
    try {
      const rawRes = await safeUpstreamFetch(githubRawUrl, {
        timeoutMs: Math.min(timeoutMs, 4500),
        maxBytes: 1500000,
        retries: 0,
        headers: { Accept: 'text/plain' },
      });
      if (rawRes.ok && rawRes.text && rawRes.text.trim().length >= 20) {
        const { text: content, truncated } = truncateAtBoundary(rawRes.text.trim(), maxChars);
        const wordCount = countWords(content);
        const fileName = normalizedUrl.split('/').pop() || domain;
        return {
          ok: true,
          url: normalizedUrl,
          domain,
          sourceType,
          title: `GitHub: ${fileName}`,
          content,
          wordCount,
          readingTimeMin: Math.max(1, Math.ceil(wordCount / 220)),
          truncated,
          via: 'github-raw',
          fetchedAt: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to r.jina.ai
    }
  }

  // 2. Primary path: r.jina.ai Markdown Reader
  try {
    const jinaUrl = `https://r.jina.ai/${normalizedUrl}`;
    const jinaRes = await safeUpstreamFetch(jinaUrl, {
      timeoutMs,
      maxBytes: 1500000,
      retries: 0,
      headers: {
        Accept: 'text/plain',
        'X-Return-Format': 'markdown',
      },
    });

    if (jinaRes.ok && jinaRes.text) {
      const cleaned = cleanJinaMarkdown(jinaRes.text, normalizedUrl, maxChars);
      if (cleaned.content.length >= 120) {
        return {
          ok: true,
          url: normalizedUrl,
          domain,
          sourceType,
          title: cleaned.title,
          content: cleaned.content,
          wordCount: cleaned.wordCount,
          readingTimeMin: cleaned.readingTimeMin,
          truncated: cleaned.truncated,
          via: 'jina',
          fetchedAt: new Date().toISOString(),
        };
      }
    }
  } catch {
    // Fall through to HTML fallback
  }

  // 3. Fallback path: Direct HTML fetch & strip (<= 3500ms)
  try {
    const htmlRes = await safeUpstreamFetch(normalizedUrl, {
      timeoutMs: Math.min(timeoutMs, 3500),
      maxBytes: 1500000,
      retries: 0,
      headers: {
        Accept: 'text/html, text/plain;q=0.9, */*;q=0.8',
      },
    });

    if (htmlRes.ok && htmlRes.text) {
      const extracted = extractTextFromHtml(htmlRes.text, normalizedUrl, maxChars);
      if (extracted.content.length >= 40) {
        return {
          ok: true,
          url: normalizedUrl,
          domain,
          sourceType,
          title: extracted.title,
          content: extracted.content,
          wordCount: extracted.wordCount,
          readingTimeMin: extracted.readingTimeMin,
          truncated: extracted.truncated,
          via: 'html-fallback',
          fetchedAt: new Date().toISOString(),
        };
      }
    }

    return {
      ok: false,
      status: htmlRes.status || 502,
      error: 'UPSTREAM_EMPTY_OR_ERROR',
      reason: `Could not extract readable content from ${domain}`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: 'UPSTREAM_FETCH_FAILED',
      reason: err?.message || 'Failed to read target URL',
    };
  }
}
