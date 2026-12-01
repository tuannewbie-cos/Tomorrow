// services/pdfReaderService.ts — Tomorrow v4.16 Local Client-Side PDF Reader (pdf.js)
// Pure TypeScript BM25 page slicer (Node-testable) + lazy-loaded browser pdfjs-dist extractor

export interface PdfPageSlice {
  pageNumber: number;
  text: string;
  charCount: number;
}

export interface ParsedPdfDocument {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  totalPages: number;
  extractedPages: number;
  pages: PdfPageSlice[];
  totalChars: number;
  isLikelyScanned: boolean;
  extractedAt: string;
}

export interface ExtractPdfOptions {
  maxPages?: number;
  maxFileSizeMB?: number;
  onProgress?: (done: number, total: number) => void;
}

export interface SelectedPdfContext {
  formattedText: string;
  includedPages: number[];
  truncated: boolean;
  totalPages: number;
}

interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
}

interface PdfPageProxyLike {
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
}

interface PdfDocumentProxyLike {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageProxyLike>;
  destroy?: () => Promise<void> | void;
}

interface PdfJsModuleLike {
  GlobalWorkerOptions?: { workerSrc: string };
  getDocument: (params: Record<string, unknown>) => { promise: Promise<PdfDocumentProxyLike> };
}

const DEFAULT_MAX_PAGES = 80;
const DEFAULT_MAX_FILE_SIZE_MB = 25;
const DEFAULT_MAX_CONTEXT_CHARS = 14000;

/**
 * Normalizes Vietnamese diacritics to ASCII lowercase for bilingual/accent-insensitive BM25 matching.
 */
export function stripVietnameseAccents(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

const STOP_WORDS = new Set([
  'la', 'va', 'cua', 'cho', 'voi', 'trong', 'tren', 'duoi', 'nay', 'kia', 'nhung', 'cac', 'mot',
  'hai', 'ba', 'co', 'khong', 'duoc', 'bi', 'tu', 'den', 've', 'o', 'tai', 'theo', 'nhu', 'thi',
  'ma', 'hay', 'hoac', 'neu', 'khi', 'nao', 'gi', 'sao', 'bao', 'nhieu', 'hay', 'giup', 'toi',
  'minh', 'ban', 'file', 'tai', 'lieu', 'pdf', 'trang', 'page', 'pages', 'the', 'and', 'for',
  'with', 'from', 'that', 'this', 'what', 'about', 'into', 'are', 'was', 'were',
]);

function tokenizeBilingual(text: string): string[] {
  const folded = stripVietnameseAccents(text);
  const rawTokens = folded.match(/[a-z0-9%./_-]{2,}/g) || [];
  return rawTokens.filter((t) => !STOP_WORDS.has(t));
}

/**
 * Extracts explicit page numbers or ranges mentioned in the user's query.
 * Examples: "trang 12", "từ trang 5 đến 8", "trang 5-8", "page 15", "pages 10-12", "p. 27"
 */
export function extractMentionedPageNumbers(userQuery: string, totalPages: number): number[] {
  const query = String(userQuery || '');
  const found = new Set<number>();

  // Range patterns: "từ trang 5 đến 8", "trang 5 - 8", "pages 10 to 12", "page 3-5"
  const rangeRegex = /(?:t[ừu]\s+)?(?:trang|page|pages|tr\.|p\.)\s*(\d{1,4})\s*(?:[-–—]|đ[ếe]n|t[ớo]i|to)\s*(?:trang\s*)?(\d{1,4})/gi;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = rangeRegex.exec(query)) !== null) {
    const start = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
    const end = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
    const lo = Math.min(start, end);
    const hi = Math.min(Math.max(start, end), lo + 12); // Cap range span
    for (let p = lo; p <= hi; p += 1) {
      found.add(p);
    }
  }

  // Single page patterns: "trang 27", "page 15", "tr. 4", "p. 9"
  const singleRegex = /(?:trang|page|tr\.|p\.)\s*(\d{1,4})\b/gi;
  let singleMatch: RegExpExecArray | null;
  while ((singleMatch = singleRegex.exec(query)) !== null) {
    const pageNum = Number(singleMatch[1]);
    if (Number.isInteger(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
      found.add(pageNum);
    }
  }

  return Array.from(found).sort((a, b) => a - b);
}

function formatPageBlock(page: PdfPageSlice): string {
  return `[Trang ${page.pageNumber}]\n${page.text.trim()}`;
}

/**
 * Pure TypeScript BM25 + explicit-page-priority context selector (< 5ms, runs on Node & Browser).
 * Guarantees output formattedText <= maxChars while preserving Page 1, explicit pages, and top BM25 matches.
 */
export function selectRelevantPdfContext(
  doc: ParsedPdfDocument,
  userQuery: string,
  maxChars: number = DEFAULT_MAX_CONTEXT_CHARS
): SelectedPdfContext {
  const safeMax = Math.max(1200, Math.min(DEFAULT_MAX_CONTEXT_CHARS, maxChars));
  const pages = Array.isArray(doc.pages) ? doc.pages.filter((p) => p && p.text && p.text.trim().length > 0) : [];

  if (pages.length === 0) {
    return {
      formattedText: '',
      includedPages: [],
      truncated: false,
      totalPages: doc.totalPages || 0,
    };
  }

  // Fast path: entire document fits comfortably within maxChars
  const allBlocks = pages.map(formatPageBlock);
  const fullJoined = allBlocks.join('\n\n');
  if (doc.totalChars <= safeMax && fullJoined.length <= safeMax) {
    return {
      formattedText: fullJoined,
      includedPages: pages.map((p) => p.pageNumber),
      truncated: doc.extractedPages < doc.totalPages,
      totalPages: doc.totalPages,
    };
  }

  const pageByNumber = new Map<number, PdfPageSlice>();
  for (const p of pages) {
    pageByNumber.set(p.pageNumber, p);
  }

  // 1. Explicit pages requested by user (+ neighbors ±1)
  const explicitPages = extractMentionedPageNumbers(userQuery, doc.totalPages || pages.length);
  const priorityOrdered: number[] = [];
  const addedSet = new Set<number>();

  const pushCandidate = (pageNum: number) => {
    if (pageByNumber.has(pageNum) && !addedSet.has(pageNum)) {
      addedSet.add(pageNum);
      priorityOrdered.push(pageNum);
    }
  };

  // Exact mentioned pages have highest priority
  for (const p of explicitPages) {
    pushCandidate(p);
  }

  // Always retain Page 1 (cover/title/summary)
  pushCandidate(1);

  // Neighboring pages (±1) around explicit pages
  for (const p of explicitPages) {
    if (p - 1 >= 1) pushCandidate(p - 1);
    if (p + 1 <= (doc.totalPages || pages.length)) pushCandidate(p + 1);
  }

  // Page 2 if it looks like Table of Contents / Abstract / Introduction
  const page2 = pageByNumber.get(2);
  if (
    page2 &&
    /\b(mục lục|muc luc|tóm tắt|tom tat|abstract|contents|table of contents|tổng quan|overview|executive summary)\b/i.test(
      page2.text
    )
  ) {
    pushCandidate(2);
  }

  // 2. BM25 scoring for remaining pages (Vietnamese diacritic-aware + folded)
  const queryTokensFolded = tokenizeBilingual(userQuery);
  const queryRawWords = String(userQuery || '')
    .toLowerCase()
    .split(/[\s,.;:!?()[\]{}"']+/)
    .filter((w) => w.length >= 2);

  const docTokenLists = new Map<number, string[]>();
  const df = new Map<string, number>();
  let totalDocLen = 0;

  for (const p of pages) {
    const tokens = tokenizeBilingual(p.text);
    docTokenLists.set(p.pageNumber, tokens);
    totalDocLen += tokens.length;
    const uniqueInDoc = new Set(tokens);
    for (const tok of uniqueInDoc) {
      df.set(tok, (df.get(tok) || 0) + 1);
    }
  }

  const avgDocLen = totalDocLen / Math.max(1, pages.length);
  const k1 = 1.5;
  const b = 0.75;
  const N = pages.length;

  const scoredRemaining: Array<{ pageNumber: number; score: number }> = [];
  for (const p of pages) {
    if (addedSet.has(p.pageNumber)) continue;

    const tokens = docTokenLists.get(p.pageNumber) || [];
    const docLen = tokens.length || 1;
    const tfMap = new Map<string, number>();
    for (const tok of tokens) {
      tfMap.set(tok, (tfMap.get(tok) || 0) + 1);
    }

    let score = 0;
    for (const qTok of queryTokensFolded) {
      const tf = tfMap.get(qTok) || 0;
      if (tf === 0) continue;
      const docFreq = df.get(qTok) || 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const num = tf * (k1 + 1);
      const denom = tf + k1 * (1 - b + b * (docLen / Math.max(1, avgDocLen)));
      score += idf * (num / denom);
    }

    // Bonus for exact diacritic match
    const lowerRawText = p.text.toLowerCase();
    for (const rawW of queryRawWords) {
      if (lowerRawText.includes(rawW)) {
        score += 0.35;
      }
    }

    scoredRemaining.push({ pageNumber: p.pageNumber, score });
  }

  scoredRemaining.sort((a, bItem) => bItem.score - a.score || a.pageNumber - bItem.pageNumber);
  for (const item of scoredRemaining) {
    pushCandidate(item.pageNumber);
  }

  // 3. Greedily pack pages into safeMax budget
  const chosenPages: PdfPageSlice[] = [];
  let usedChars = 0;

  for (const pageNum of priorityOrdered) {
    const slice = pageByNumber.get(pageNum);
    if (!slice) continue;
    const block = formatPageBlock(slice);
    const separatorLen = chosenPages.length > 0 ? 2 : 0;

    if (usedChars + separatorLen + block.length <= safeMax) {
      chosenPages.push(slice);
      usedChars += separatorLen + block.length;
    } else if (chosenPages.length === 0) {
      // Edge case: even the first priority page alone exceeds safeMax -> trim cleanly
      const budgetForText = Math.max(200, safeMax - `[Trang ${slice.pageNumber}]\n...`.length);
      chosenPages.push({
        pageNumber: slice.pageNumber,
        text: `${slice.text.trim().slice(0, budgetForText).trim()}...`,
        charCount: budgetForText,
      });
      usedChars = safeMax;
      break;
    } else if (safeMax - usedChars > 600 && explicitPages.includes(pageNum)) {
      // Ensure explicitly requested page still gets partial room if budget is tight
      const remaining = safeMax - usedChars - separatorLen - `[Trang ${slice.pageNumber}]\n...`.length;
      if (remaining > 300) {
        chosenPages.push({
          pageNumber: slice.pageNumber,
          text: `${slice.text.trim().slice(0, remaining).trim()}...`,
          charCount: remaining,
        });
        usedChars = safeMax;
      }
    }
  }

  // 4. Sort included pages in ascending pageNumber order for natural reading
  chosenPages.sort((a, bItem) => a.pageNumber - bItem.pageNumber);
  const formattedText = chosenPages.map(formatPageBlock).join('\n\n').slice(0, safeMax);

  return {
    formattedText,
    includedPages: chosenPages.map((p) => p.pageNumber),
    truncated: chosenPages.length < pages.length || doc.extractedPages < doc.totalPages,
    totalPages: doc.totalPages,
  };
}

let cachedPdfJs: PdfJsModuleLike | null = null;

async function loadPdfJsLazy(): Promise<PdfJsModuleLike> {
  if (cachedPdfJs) return cachedPdfJs;

  let mod: unknown;
  try {
    mod = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch {
    mod = await import('pdfjs-dist');
  }

  const pdfjs = ((mod as { default?: PdfJsModuleLike })?.default || mod) as PdfJsModuleLike;
  if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  }
  cachedPdfJs = pdfjs;
  return pdfjs;
}

function normalizePageText(items: PdfTextItem[]): string {
  const chunks: string[] = [];
  for (const item of items) {
    const str = typeof item?.str === 'string' ? item.str : '';
    if (str) {
      chunks.push(str);
    }
    if (item?.hasEOL) {
      chunks.push('\n');
    } else if (str) {
      chunks.push(' ');
    }
  }

  return chunks
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts text locally on the client (Web / macOS WKWebView) from a browser File using lazy-loaded pdf.js.
 * Zero file bytes leave the device.
 */
export async function extractPdfFromFile(
  file: File,
  options: ExtractPdfOptions = {}
): Promise<ParsedPdfDocument> {
  const maxFileSizeMB = options.maxFileSizeMB ?? DEFAULT_MAX_FILE_SIZE_MB;
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;

  if (!file) {
    throw new Error('Không tìm thấy tệp PDF hợp lệ.');
  }

  const maxBytes = maxFileSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`Tệp PDF vượt quá giới hạn ${maxFileSizeMB}MB (hiện tại ${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
  }

  const pdfjs = await loadPdfJsLazy();
  const arrayBuffer = await file.arrayBuffer();
  const dataCopy = new Uint8Array(arrayBuffer);

  let pdfDoc: PdfDocumentProxyLike;
  try {
    pdfDoc = await pdfjs.getDocument({
      data: dataCopy,
      useSystemFonts: true,
    }).promise;
  } catch {
    // Fallback smoothly to main-thread / fake worker if WKWebView blocks worker instantiation
    pdfDoc = await pdfjs.getDocument({
      data: new Uint8Array(arrayBuffer),
      disableWorker: true,
      useSystemFonts: true,
    }).promise;
  }

  const totalPages = pdfDoc.numPages || 0;
  const pagesToRead = Math.min(totalPages, maxPages);
  const pages: PdfPageSlice[] = [];
  let totalChars = 0;

  try {
    for (let pageNum = 1; pageNum <= pagesToRead; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const text = normalizePageText((textContent?.items || []) as PdfTextItem[]);
      const charCount = text.length;
      totalChars += charCount;
      pages.push({
        pageNumber: pageNum,
        text,
        charCount,
      });

      if (typeof options.onProgress === 'function') {
        options.onProgress(pageNum, pagesToRead);
      }
    }
  } finally {
    try {
      await pdfDoc.destroy?.();
    } catch {
      // Ignore cleanup errors
    }
  }

  const isLikelyScanned = totalChars < 80 && totalPages >= 1;

  return {
    id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fileName: file.name || 'document.pdf',
    fileSizeBytes: file.size || 0,
    totalPages,
    extractedPages: pagesToRead,
    pages,
    totalChars,
    isLikelyScanned,
    extractedAt: new Date().toISOString(),
  };
}
