// services/mathLatexService.ts — Tomorrow v4.28 (Day 32 — Phase 3 STEM Lab)
// Pure TypeScript KaTeX Pro engine:
// 1) Smart Markdown/Math tokenizer with strict Code Shield & Currency Guard (0 false positives on $10-$20)
// 2) Pure-TS mhchem-compatible Chemistry (\ce{...}) & SI Units (\pu{...}) transpiler
// 3) Lightweight LaTeX normalizer & XSS security sanitizer (trust: false + dangerous macro stripping)
// 4) Safe KaTeX HTML renderer with 250-entry LRU Memo Cache (60fps chat & Split Screen)
// Runs 100% offline & identically on Expo Web, macOS WKWebView, and Node (train_simulator.js).

import katex from 'katex';

export type MathSegmentType =
  | 'text'
  | 'math_inline'
  | 'math_block'
  | 'code_inline'
  | 'code_block';

export interface MathSegment {
  type: MathSegmentType;
  content: string;
  raw: string;
}

export interface MathRenderResult {
  ok: boolean;
  html: string;
  normalizedLatex: string;
  displayMode: boolean;
  hasChemistry: boolean;
  fromCache: boolean;
  error?: string;
}

export interface MathCacheStats {
  size: number;
  maxEntries: number;
  hits: number;
  misses: number;
}

const MAX_CACHE_ENTRIES = 250;
const KATEX_LOCAL_CSS_URL = '/katex/katex.min.css';
const KATEX_CDN_FALLBACK_URL =
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';

const mathRenderCache = new Map<string, Omit<MathRenderResult, 'fromCache'>>();
let cacheHits = 0;
let cacheMisses = 0;
let stylesChecked = false;

/**
 * Safe HTML escaping for fallback text rendering.
 */
export function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Ensure KaTeX stylesheet & Ember Monochrome math polish CSS are present on Web/macOS WKWebView.
 * Runs idempotently once per document lifecycle; safe no-op in Node/Native.
 */
export function ensureKatexStylesLoaded(): void {
  if (stylesChecked) return;
  if (typeof document === 'undefined' || !document.head) return;
  stylesChecked = true;

  // 1. Inject Tomorrow's lightweight KaTeX visual polish (Ember Monochrome + Split Screen scroll)
  if (!document.querySelector('style[data-tomorrow-katex-polish="1"]')) {
    const polishStyle = document.createElement('style');
    polishStyle.setAttribute('data-tomorrow-katex-polish', '1');
    polishStyle.textContent = `
      .tmr-math-inline .katex {
        font-size: 1.03em;
        color: inherit;
        line-height: 1.25;
      }
      .tmr-math-block .katex-display {
        margin: 0 !important;
        padding: 2px 0;
        overflow: visible;
      }
      .tmr-math-block .katex {
        font-size: 1.08em;
        color: inherit;
      }
      .tmr-math-scroll {
        overflow-x: auto;
        overflow-y: hidden;
        max-width: 100%;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: thin;
      }
      .tmr-math-scroll::-webkit-scrollbar {
        height: 4px;
      }
      .tmr-math-scroll::-webkit-scrollbar-thumb {
        background: rgba(128, 128, 128, 0.32);
        border-radius: 999px;
      }
      .tmr-math-block-shell .tmr-math-actions,
      .tmr-math-block-shell .tmr-math-copy-btn {
        opacity: 0;
        transition: opacity 140ms ease;
      }
      .tmr-math-block-shell:hover .tmr-math-actions,
      .tmr-math-block-shell:focus-within .tmr-math-actions,
      .tmr-math-block-shell .tmr-math-actions.is-active,
      .tmr-math-block-shell:hover .tmr-math-copy-btn,
      .tmr-math-block-shell:focus-within .tmr-math-copy-btn,
      .tmr-math-block-shell .tmr-math-copy-btn.is-copied {
        opacity: 1;
      }
    `;
    document.head.appendChild(polishStyle);
  }

  // 2. Check if KaTeX core CSS is already bundled/loaded via Metro CSS or existing <link>
  if (document.querySelector('link[data-tomorrow-katex="1"]')) {
    return;
  }

  let hasKatexCss = false;
  try {
    const sheets = Array.from(document.styleSheets || []);
    for (const sheet of sheets) {
      const href = sheet.href || '';
      if (href.includes('katex')) {
        hasKatexCss = true;
        break;
      }
      try {
        const rules = sheet.cssRules;
        if (rules) {
          for (let i = 0; i < rules.length; i++) {
            const text = rules[i]?.cssText || '';
            if (text.includes('.katex-html') || text.includes('KaTeX_Main')) {
              hasKatexCss = true;
              break;
            }
          }
        }
      } catch {
        // Cross-origin stylesheet access throws SecurityError; ignore safely
      }
      if (hasKatexCss) break;
    }
  } catch {
    hasKatexCss = false;
  }

  if (!hasKatexCss) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.setAttribute('data-tomorrow-katex', '1');
    link.href = KATEX_LOCAL_CSS_URL;
    link.onerror = () => {
      if (link.href !== KATEX_CDN_FALLBACK_URL) {
        link.crossOrigin = 'anonymous';
        link.href = KATEX_CDN_FALLBACK_URL;
      }
    };
    document.head.appendChild(link);
  }
}

// ============================================================================
// 1. SMART MARKDOWN + MATH TOKENIZER WITH CODE SHIELD & CURRENCY GUARD
// ============================================================================

const VIETNAMESE_DIACRITIC_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const CURRENCY_CONNECTOR_WORDS_REGEX =
  /\b(đến|den|lên|len|xuống|xuong|và|va|hoặc|hoac|vốn|von|chi|phí|phi|giá|gia|lãi|lai|lỗ|lo|tiền|tien|tổng|tong|còn|con|với|voi|cho|triệu|trieu|tỷ|ty|nghìn|nghin|ngàn|ngan|đồng|dong|usd|vnd|eur|jpy|btc|eth|to|or|and|from|for|per|cost|costs|price|worth|total|only|about|between)\b/i;

function isEscapedAt(text: string, index: number): boolean {
  let backslashes = 0;
  let i = index - 1;
  while (i >= 0 && text[i] === '\\') {
    backslashes++;
    i--;
  }
  return backslashes % 2 === 1;
}

/**
 * Strict Currency Guard for inline `$...$` spans.
 * Prevents financial phrases like "Giá từ $10 đến $20", "$1,500.00 và $2,000.00",
 * "$10-$20", "tốn $50 hoặc $100 USD" from being misparsed as inline LaTeX.
 */
function isLikelyInlineMath(
  inner: string,
  text: string,
  openIndex: number,
  closeIndex: number
): boolean {
  if (!inner || inner.length === 0) return false;

  // Reject newlines inside inline $...$
  if (inner.includes('\n') || inner.includes('\r')) return false;

  // Reject leading or trailing whitespace ($ 10 or 10 $)
  if (/^\s/.test(inner) || /\s$/.test(inner)) return false;

  // Reject if opening $ is immediately preceded by a digit or currency prefix (US$, AU$, HK$, CA$, SG$, NZ$)
  if (openIndex > 0) {
    const prevChar = text[openIndex - 1];
    if (/\d/.test(prevChar)) return false;
    const prefix2 = text.slice(Math.max(0, openIndex - 2), openIndex);
    if (/^(US|AU|CA|HK|SG|NZ|NT)$/.test(prefix2)) return false;
  }

  // Reject if closing $ is immediately followed by a digit (e.g. "$10-$20", "$10+$20")
  if (closeIndex + 1 < text.length && /\d/.test(text[closeIndex + 1])) {
    return false;
  }

  const hasBackslashCmd = /\\[a-zA-Z]+/.test(inner);

  // If it contains genuine LaTeX commands (\frac, \ce, \pu, \alpha, \sqrt, \sum, etc.), accept
  if (hasBackslashCmd) {
    return true;
  }

  // Without \text{...} or LaTeX commands, bare Vietnamese diacritics indicate prose between two prices
  if (VIETNAMESE_DIACRITIC_REGEX.test(inner)) {
    return false;
  }

  // Reject trailing dangling binary/punctuation separator (e.g. "$10-$20" -> inner="10-")
  if (/^\d[\d,.]*\s*[-–—~,/&;:]\s*$/.test(inner)) {
    return false;
  }

  // Reject currency-like span starting with formatted money followed by connector words
  if (/^\d[\d,.]*\s*[kKmMbB]?\b/.test(inner) && CURRENCY_CONNECTOR_WORDS_REGEX.test(inner)) {
    return false;
  }

  // Reject comma-separated formatted money (e.g. "1,500.00" or "2,000")
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:\s*(?:USD|VND|EUR|k|M|B))?$/i.test(inner)) {
    return false;
  }

  // Reject multi-word English prose spans without strong math structure
  const words = inner.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    const hasStrongMathOp = /[=^_{}<>≤≥≠≈±×÷→]/.test(inner);
    const plainAlphaWords = words.filter((w) => /^[a-zA-Z]{3,}$/.test(w)).length;
    if (!hasStrongMathOp && plainAlphaWords >= 2) {
      return false;
    }
  }

  // Accept if it exhibits genuine mathematical/scientific structure:
  // - superscripts/subscripts: x^2, a_1
  // - relational/arithmetic operators with variables or numbers: E = mc^2, F = ma, a + b, p < 0.05, 1/2
  // - function/complexity notation: f(x), O(n^2), sin(x)
  // - short math variable / symbol token: x, y, n, dx, f', V0, α, π
  const hasMathSyntax =
    /[\^_=<>≤≥≠≈±×÷→|{}]/.test(inner) ||
    /[a-zA-Zα-ωΑ-Ω]\s*[+\-*/]\s*[a-zA-Z0-9α-ωΑ-Ω(]/.test(inner) ||
    /\d\s*[+\-*/]\s*[a-zA-Zα-ωΑ-Ω(]/.test(inner) ||
    /^\d+(?:\.\d+)?\s*[+\-*/]\s*\d+(?:\.\d+)?$/.test(inner) ||
    /^[a-zA-Zα-ωΑ-Ω][a-zA-Z0-9_']*(\([^)]*\))$/.test(inner) ||
    /^[a-zA-Zα-ωΑ-Ω][a-zA-Z0-9']*$/.test(inner) && inner.length <= 4;

  return hasMathSyntax;
}

function pushSegment(segments: MathSegment[], segment: MathSegment): void {
  if (!segment.raw) return;
  if (
    segment.type === 'text' &&
    segments.length > 0 &&
    segments[segments.length - 1].type === 'text'
  ) {
    segments[segments.length - 1].content += segment.content;
    segments[segments.length - 1].raw += segment.raw;
    return;
  }
  segments.push(segment);
}

/**
 * Tokenizes markdown text into text, code blocks, inline code, display math, and inline math.
 * Code blocks/inline code are shielded first so `$` inside code is NEVER treated as math.
 * Supports all 4 OpenAI & Gemini delimiters: `$$...$$`, `\[...\]`, `$...$`, `\(...\)`.
 */
export function tokenizeMarkdownMath(input: string): MathSegment[] {
  if (!input || typeof input !== 'string') return [];

  const segments: MathSegment[] = [];
  const len = input.length;
  let i = 0;

  while (i < len) {
    const ch = input[i];

    // 1. Fenced code block shield: ```...``` (3+ backticks)
    if (ch === '`' && input[i + 1] === '`' && input[i + 2] === '`') {
      let tickCount = 3;
      while (i + tickCount < len && input[i + tickCount] === '`') {
        tickCount++;
      }
      const fence = '`'.repeat(tickCount);
      const closeIdx = input.indexOf(fence, i + tickCount);
      if (closeIdx !== -1) {
        const end = closeIdx + tickCount;
        const raw = input.slice(i, end);
        const content = input.slice(i + tickCount, closeIdx);
        pushSegment(segments, { type: 'code_block', content, raw });
        i = end;
        continue;
      } else {
        // Unclosed code fence: shield until end of string
        const raw = input.slice(i);
        const content = input.slice(i + tickCount);
        pushSegment(segments, { type: 'code_block', content, raw });
        i = len;
        continue;
      }
    }

    // 2. Inline code shield: `...` or ``...``
    if (ch === '`') {
      let tickCount = 1;
      while (i + tickCount < len && input[i + tickCount] === '`') {
        tickCount++;
      }
      const delim = '`'.repeat(tickCount);
      let searchFrom = i + tickCount;
      let closeIdx = -1;
      while (searchFrom < len) {
        const idx = input.indexOf(delim, searchFrom);
        if (idx === -1) break;
        // Make sure it's exact tickCount backticks
        const beforeOk = idx === 0 || input[idx - 1] !== '`';
        const afterOk = idx + tickCount >= len || input[idx + tickCount] !== '`';
        if (beforeOk && afterOk) {
          closeIdx = idx;
          break;
        }
        searchFrom = idx + 1;
      }
      if (closeIdx !== -1) {
        const end = closeIdx + tickCount;
        const raw = input.slice(i, end);
        const content = input.slice(i + tickCount, closeIdx);
        pushSegment(segments, { type: 'code_inline', content, raw });
        i = end;
        continue;
      }
      pushSegment(segments, { type: 'text', content: delim, raw: delim });
      i += tickCount;
      continue;
    }

    // 3. Display math block: $$...$$ (supports multiline matrices/integrals/systems)
    if (ch === '$' && input[i + 1] === '$' && !isEscapedAt(input, i)) {
      let searchFrom = i + 2;
      let closeIdx = -1;
      while (searchFrom < len) {
        const idx = input.indexOf('$$', searchFrom);
        if (idx === -1) break;
        if (!isEscapedAt(input, idx)) {
          closeIdx = idx;
          break;
        }
        searchFrom = idx + 2;
      }
      if (closeIdx !== -1) {
        const inner = input.slice(i + 2, closeIdx).trim();
        if (inner.length > 0) {
          const raw = input.slice(i, closeIdx + 2);
          pushSegment(segments, { type: 'math_block', content: inner, raw });
          i = closeIdx + 2;
          continue;
        }
      }
      pushSegment(segments, { type: 'text', content: '$$', raw: '$$' });
      i += 2;
      continue;
    }

    // 4. Display math block: \[...\]
    if (ch === '\\' && input[i + 1] === '[' && !isEscapedAt(input, i)) {
      let searchFrom = i + 2;
      let closeIdx = -1;
      while (searchFrom < len) {
        const idx = input.indexOf('\\]', searchFrom);
        if (idx === -1) break;
        if (!isEscapedAt(input, idx)) {
          closeIdx = idx;
          break;
        }
        searchFrom = idx + 2;
      }
      if (closeIdx !== -1) {
        const inner = input.slice(i + 2, closeIdx).trim();
        if (inner.length > 0) {
          const raw = input.slice(i, closeIdx + 2);
          pushSegment(segments, { type: 'math_block', content: inner, raw });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 5. Inline math: \(...\)
    if (ch === '\\' && input[i + 1] === '(' && !isEscapedAt(input, i)) {
      let searchFrom = i + 2;
      let closeIdx = -1;
      while (searchFrom < len) {
        const idx = input.indexOf('\\)', searchFrom);
        if (idx === -1) break;
        if (!isEscapedAt(input, idx)) {
          closeIdx = idx;
          break;
        }
        searchFrom = idx + 2;
      }
      if (closeIdx !== -1) {
        const inner = input.slice(i + 2, closeIdx).trim();
        if (inner.length > 0 && !inner.includes('\n')) {
          const raw = input.slice(i, closeIdx + 2);
          pushSegment(segments, { type: 'math_inline', content: inner, raw });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 6. Inline math: $...$ (strictly guarded by Currency Guard)
    if (ch === '$' && input[i + 1] !== '$' && !isEscapedAt(input, i)) {
      let searchFrom = i + 1;
      let closeIdx = -1;
      while (searchFrom < len) {
        const nextChar = input[searchFrom];
        if (nextChar === '\n' || nextChar === '\r') break;
        if (nextChar === '`') break; // Do not cross into inline code
        if (
          nextChar === '$' &&
          input[searchFrom + 1] !== '$' &&
          !isEscapedAt(input, searchFrom)
        ) {
          closeIdx = searchFrom;
          break;
        }
        searchFrom++;
      }
      if (closeIdx !== -1) {
        const inner = input.slice(i + 1, closeIdx);
        if (isLikelyInlineMath(inner, input, i, closeIdx)) {
          const raw = input.slice(i, closeIdx + 1);
          pushSegment(segments, { type: 'math_inline', content: inner, raw });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // Plain text character
    pushSegment(segments, { type: 'text', content: ch, raw: ch });
    i++;
  }

  return segments;
}

// ============================================================================
// 2. PURE-TYPESCRIPT MHCHEM CHEMISTRY (\ce) & SI UNIT (\pu) TRANSPILER
// ============================================================================

function findMatchingDelimiter(
  str: string,
  openPos: number,
  openChar: string,
  closeChar: string
): number {
  let depth = 0;
  for (let i = openPos; i < str.length; i++) {
    const ch = str[i];
    if (ch === '\\') {
      i++; // Skip escaped char
      continue;
    }
    if (ch === openChar) {
      depth++;
    } else if (ch === closeChar) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function replaceBalancedMacro(
  input: string,
  macroName: string,
  transform: (inner: string) => string
): string {
  let result = '';
  let i = 0;
  const macroLen = macroName.length;

  while (i < input.length) {
    const idx = input.indexOf(macroName, i);
    if (idx === -1) {
      result += input.slice(i);
      break;
    }

    // Ensure macro boundary (next char after macroName must be whitespace or '{')
    let cursor = idx + macroLen;
    while (cursor < input.length && /\s/.test(input[cursor])) {
      cursor++;
    }
    if (cursor >= input.length || input[cursor] !== '{') {
      result += input.slice(i, idx + macroLen);
      i = idx + macroLen;
      continue;
    }

    const closeIdx = findMatchingDelimiter(input, cursor, '{', '}');
    if (closeIdx === -1) {
      result += input.slice(i);
      break;
    }

    result += input.slice(i, idx);
    const inner = input.slice(cursor + 1, closeIdx);
    result += transform(inner);
    i = closeIdx + 1;
  }

  return result;
}

function formatChemicalSpecies(rawToken: string): string {
  const token = rawToken.trim();
  if (!token) return '';

  // Pure standalone symbols / states
  if (token === '+' || token === '-' || token === '=') return token;
  if (token === 'v' || token === '(v)') return '\\downarrow';
  if (token === '^' || token === '(^)') return '\\uparrow';
  if (/^\((s|l|g|aq)\)$/.test(token)) return `\\mathrm{${token}}`;

  // Preserve pure LaTeX commands intact
  if (token.startsWith('\\')) return token;

  // Handle hydrate dot separator (e.g. CuSO4*5H2O or CuSO4·5H2O)
  if (/[*·]/.test(token) && !token.includes('^')) {
    return token
      .split(/[*·]/)
      .map((part) => formatChemicalSpecies(part))
      .join(' \\cdot ');
  }

  // Extract trailing physical state: (s), (l), (g), (aq)
  let working = token;
  let stateSuffix = '';
  const stateMatch = working.match(/(\((?:s|l|g|aq)\))$/);
  if (stateMatch) {
    stateSuffix = stateMatch[1];
    working = working.slice(0, -stateMatch[1].length);
  }

  // Extract leading stoichiometric coefficient: e.g. "2H2O", "6NaOH", "1/2O2"
  let coeffPrefix = '';
  const fracCoeff = working.match(/^(\d+)\/(\d+)([A-Z(].*)$/);
  if (fracCoeff) {
    coeffPrefix = `\\frac{${fracCoeff[1]}}{${fracCoeff[2]}}\\,`;
    working = fracCoeff[3];
  } else {
    const numCoeff = working.match(/^(\d+(?:\.\d+)?)([A-Za-z(].*)$/);
    if (numCoeff) {
      coeffPrefix = `${numCoeff[1]}\\,`;
      working = numCoeff[2];
    }
  }

  // Pure number/fraction coefficient standing alone (e.g. "1/2" before "O2")
  if (/^\d+\/\d+$/.test(working)) {
    const [num, den] = working.split('/');
    return `\\frac{${num}}{${den}}`;
  }
  if (/^\d+(?:\.\d+)?$/.test(working)) {
    return working;
  }

  // Extract ion charge at end of species:
  // Explicit caret: Fe^3+, SO4^2-, OH^-, Ca^{2+}, e^-
  let chargeLatex = '';
  const bracedCharge = working.match(/\^\{([^}]+)\}$/);
  if (bracedCharge) {
    chargeLatex = `^{${bracedCharge[1]}}`;
    working = working.slice(0, -bracedCharge[0].length);
  } else {
    const caretCharge = working.match(/\^(\d*[+-]|[+-]\d*)$/);
    if (caretCharge) {
      chargeLatex = `^{${caretCharge[1]}}`;
      working = working.slice(0, -caretCharge[0].length);
    } else if (/[A-Za-z0-9)\]][+-]$/.test(working)) {
      // Implicit single charge: H+, Cl-, OH-, NH4+
      const sign = working[working.length - 1];
      chargeLatex = `^{${sign}}`;
      working = working.slice(0, -1);
    }
  }

  // Convert atomic/group subscripts: digits after letter or closing bracket
  // H2SO4 -> H_{2}SO_{4}, Fe2(SO4)3 -> Fe_{2}(SO_{4})_{3}, Ca(OH)2 -> Ca(OH)_{2}
  const subscripted = working.replace(/([A-Za-z)\]])(\d+)/g, '$1_{$2}');

  const core = `${subscripted}${chargeLatex}${stateSuffix}`;
  if (!core) return coeffPrefix.replace(/\\,$/, '');
  return `${coeffPrefix}\\mathrm{${core}}`;
}

function convertCeInner(inner: string): string {
  const src = inner.trim();
  if (!src) return '';

  const out: string[] = [];
  let i = 0;
  const n = src.length;

  const parseOptionalBracket = (): string | null => {
    if (i < n && src[i] === '[') {
      const close = findMatchingDelimiter(src, i, '[', ']');
      if (close !== -1) {
        const content = src.slice(i + 1, close).trim();
        i = close + 1;
        return content;
      }
    }
    return null;
  };

  while (i < n) {
    // Skip whitespace
    if (/\s/.test(src[i])) {
      i++;
      continue;
    }

    // 1. Equilibrium arrow: <=> or <=>> or <<=>
    if (src.startsWith('<=>', i)) {
      i += 3;
      const above = parseOptionalBracket();
      const below = parseOptionalBracket();
      if (above !== null && below !== null) {
        out.push(`\\xrightleftharpoons[${below}]{${above}}`);
      } else if (above !== null) {
        out.push(`\\xrightleftharpoons{${above}}`);
      } else {
        out.push('\\rightleftharpoons');
      }
      continue;
    }

    // 2. Bidirectional arrow: <->
    if (src.startsWith('<->', i)) {
      i += 3;
      const above = parseOptionalBracket();
      const below = parseOptionalBracket();
      if (above !== null && below !== null) {
        out.push(`\\xleftrightarrow[${below}]{${above}}`);
      } else if (above !== null) {
        out.push(`\\xleftrightarrow{${above}}`);
      } else {
        out.push('\\leftrightarrow');
      }
      continue;
    }

    // 3. Forward arrow: ->
    if (src.startsWith('->', i)) {
      i += 2;
      const above = parseOptionalBracket();
      const below = parseOptionalBracket();
      if (above !== null && below !== null) {
        out.push(`\\xrightarrow[${below}]{${above}}`);
      } else if (above !== null) {
        out.push(`\\xrightarrow{${above}}`);
      } else {
        out.push('\\rightarrow');
      }
      continue;
    }

    // 4. Reverse arrow: <-
    if (src.startsWith('<-', i)) {
      i += 2;
      const above = parseOptionalBracket();
      const below = parseOptionalBracket();
      if (above !== null && below !== null) {
        out.push(`\\xleftarrow[${below}]{${above}}`);
      } else if (above !== null) {
        out.push(`\\xleftarrow{${above}}`);
      } else {
        out.push('\\leftarrow');
      }
      continue;
    }

    // 5. Reaction separator '+' (standalone plus surrounded by space/start/end)
    if (
      src[i] === '+' &&
      (i + 1 >= n || /\s/.test(src[i + 1])) &&
      (i === 0 || /\s/.test(src[i - 1]))
    ) {
      out.push('+');
      i++;
      continue;
    }

    // 6. Read a chemical token up to whitespace or arrow start
    const start = i;
    let braceDepth = 0;
    while (i < n) {
      const c = src[i];
      if (c === '\\' && i + 1 < n) {
        i += 2;
        continue;
      }
      if (c === '{') {
        braceDepth++;
        i++;
        continue;
      }
      if (c === '}' && braceDepth > 0) {
        braceDepth--;
        i++;
        continue;
      }
      if (braceDepth === 0) {
        if (/\s/.test(c)) break;
        if (
          src.startsWith('<=>', i) ||
          src.startsWith('<->', i) ||
          src.startsWith('->', i) ||
          src.startsWith('<-', i)
        ) {
          break;
        }
      }
      i++;
    }

    const rawToken = src.slice(start, i);

    // Handle precipitate/gas arrow attached cleanly after previous species
    if ((rawToken === 'v' || rawToken === '(v)') && out.length > 0) {
      out[out.length - 1] = `${out[out.length - 1]}\\downarrow`;
      continue;
    }
    if ((rawToken === '^' || rawToken === '(^)') && out.length > 0) {
      out[out.length - 1] = `${out[out.length - 1]}\\uparrow`;
      continue;
    }

    // Merge fraction coefficient token (e.g. "1/2" followed by "O2")
    const formatted = formatChemicalSpecies(rawToken);
    if (
      out.length > 0 &&
      /^\\frac\{\d+\}\{\d+\}$/.test(out[out.length - 1]) &&
      formatted.startsWith('\\mathrm{')
    ) {
      out[out.length - 1] = `${out[out.length - 1]}\\,${formatted}`;
    } else {
      out.push(formatted);
    }
  }

  return out.join(' ');
}

function formatUnitPart(unitRaw: string): string {
  let u = unitRaw.trim();
  if (!u) return '';

  // Normalize exponents: s^2 -> s^{2}, mol^-1 -> mol^{-1}
  u = u.replace(/\^([+-]?\d+)/g, '^{$1}');
  // Convert multiplication symbol * or · into \cdot outside/inside mathrm cleanly
  // Split by * or · so \cdot renders as crisp math operator between upright unit fragments
  if (/[*·]/.test(u)) {
    const parts = u.split(/\s*[*·]\s*/).filter(Boolean);
    return parts.map((p) => formatUnitFragment(p)).join(' \\cdot ');
  }
  return formatUnitFragment(u);
}

function formatUnitFragment(fragment: string): string {
  // Wrap alphabetic unit identifiers in \mathrm{...} while preserving /, (), ^{...}
  return fragment.replace(/[A-Za-zµμΩ°%]+/g, (word) => {
    if (word === '°') return '^\\circ';
    return `\\mathrm{${word}}`;
  });
}

function convertPuInner(inner: string): string {
  const src = inner.trim();
  if (!src) return '';

  // Match optional leading numeric value (including scientific notation like 6.022e23 or 1.6E-19)
  const numUnitMatch = src.match(
    /^([+-]?\d+(?:[.,]\d+)?)(?:[eE]([+-]?\d+))?(?:\s+(.+))?$/
  );

  if (numUnitMatch) {
    const mantissa = numUnitMatch[1];
    const exp = numUnitMatch[2];
    const unitRest = numUnitMatch[3]?.trim() || '';

    const numLatex = exp
      ? `${mantissa} \\times 10^{${exp.replace(/^\+/, '')}}`
      : mantissa;

    if (!unitRest) return numLatex;
    return `${numLatex}\\,${formatUnitPart(unitRest)}`;
  }

  // Unit-only expression (e.g. \pu{J/(mol*K)} or \pu{m/s^2})
  return formatUnitPart(src);
}

export function hasChemistryMacro(expr: string): boolean {
  if (!expr) return false;
  return /\\(?:ce|pu)\s*\{/.test(expr);
}

/**
 * Pure TypeScript mhchem-compatible transpiler for `\ce{...}` and `\pu{...}`.
 * Supports nested braces, reaction arrows with conditions, precipitates/gases,
 * stoichiometric coefficients, ion charges, physical states, and SI units.
 */
export function transpileChemistryLatex(expr: string): string {
  if (!expr || typeof expr !== 'string') return '';
  let out = expr;
  if (out.includes('\\ce')) {
    out = replaceBalancedMacro(out, '\\ce', convertCeInner);
  }
  if (out.includes('\\pu')) {
    out = replaceBalancedMacro(out, '\\pu', convertPuInner);
  }
  return out;
}

// ============================================================================
// 3. LATEX NORMALIZER & XSS MACRO SANITIZER
// ============================================================================

/**
 * Strips potentially dangerous LaTeX macros before KaTeX rendering so malicious payloads
 * (such as `\href{javascript:alert(1)}{click}`) never survive even inside MathML `<annotation>`.
 */
function stripDangerousMacros(raw: string): string {
  let out = raw;

  // Replace \href{url}{label} -> \text{label} (completely removes URL payload including javascript:)
  let guard = 0;
  while (out.includes('\\href') && guard < 20) {
    guard++;
    const idx = out.indexOf('\\href');
    let cursor = idx + 5;
    while (cursor < out.length && /\s/.test(out[cursor])) cursor++;
    if (out[cursor] !== '{') {
      out = out.slice(0, idx) + out.slice(idx + 5);
      continue;
    }
    const urlEnd = findMatchingDelimiter(out, cursor, '{', '}');
    if (urlEnd === -1) {
      out = out.slice(0, idx);
      break;
    }
    let labelStart = urlEnd + 1;
    while (labelStart < out.length && /\s/.test(out[labelStart])) labelStart++;
    if (out[labelStart] === '{') {
      const labelEnd = findMatchingDelimiter(out, labelStart, '{', '}');
      if (labelEnd !== -1) {
        const label = out.slice(labelStart + 1, labelEnd);
        out = out.slice(0, idx) + `\\text{${label}}` + out.slice(labelEnd + 1);
        continue;
      }
    }
    out = out.slice(0, idx) + out.slice(urlEnd + 1);
  }

  // Strip \url{...}, \htmlStyle{...}{...}, \htmlData{...}{...}, \htmlId{...}{...}, \htmlClass{...}{...}, \includegraphics
  out = out.replace(/\\url\s*\{[^}]*\}/gi, '');
  out = out.replace(/\\html(?:Style|Data|Id|Class)\s*\{[^}]*\}/gi, '');
  out = out.replace(/\\includegraphics(?:\[[^\]]*\])?\s*\{[^}]*\}/gi, '');

  // Final defense-in-depth scrub of inline script schemes / handlers
  out = out.replace(/javascript\s*:/gi, '');
  out = out.replace(/vbscript\s*:/gi, '');
  out = out.replace(/\bon[a-z]+\s*=/gi, '');

  return out;
}

/**
 * Normalizes AI-generated LaTeX expressions:
 * - Strips dangerous macros (\href, \htmlStyle, etc.)
 * - Transpiles chemistry (\ce) & SI units (\pu)
 * - Replaces common Unicode math symbols (×, ÷, ≤, ≥, ≠, ±, ∞, →, °) with standard LaTeX commands
 */
export function normalizeLatexExpression(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let out = raw.trim();

  // 1. Security: strip dangerous macros first
  out = stripDangerousMacros(out);

  // 2. Transpile chemistry \ce{...} and scientific units \pu{...}
  if (hasChemistryMacro(out)) {
    out = transpileChemistryLatex(out);
  }

  // 3. Normalize common Unicode operators often mixed by LLMs inside LaTeX
  out = out
    .replace(/×/g, ' \\times ')
    .replace(/÷/g, ' \\div ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/≠/g, ' \\ne ')
    .replace(/±/g, ' \\pm ')
    .replace(/∞/g, ' \\infty ')
    .replace(/→/g, ' \\rightarrow ')
    .replace(/←/g, ' \\leftarrow ')
    .replace(/⇔/g, ' \\Leftrightarrow ')
    .replace(/⇒/g, ' \\Rightarrow ')
    .replace(/°/g, '^{\\circ}');

  return out.trim();
}

// ============================================================================
// 4. SAFE KATEX RENDERER + 250-ENTRY LRU MEMO CACHE
// ============================================================================

function getFromLruCache(key: string): Omit<MathRenderResult, 'fromCache'> | null {
  const existing = mathRenderCache.get(key);
  if (!existing) return null;
  // Refresh recency for LRU eviction
  mathRenderCache.delete(key);
  mathRenderCache.set(key, existing);
  return existing;
}

function setInLruCache(
  key: string,
  value: Omit<MathRenderResult, 'fromCache'>
): void {
  if (mathRenderCache.has(key)) {
    mathRenderCache.delete(key);
  } else if (mathRenderCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = mathRenderCache.keys().next().value;
    if (oldestKey !== undefined) {
      mathRenderCache.delete(oldestKey);
    }
  }
  mathRenderCache.set(key, value);
}

/**
 * Renders LaTeX safely to KaTeX HTML with 250-entry LRU Memo Cache and `trust: false` XSS lock.
 * Never throws; returns escaped fallback text if any unexpected error occurs.
 */
export function renderMathToHtml(
  rawLatex: string,
  displayMode = false
): MathRenderResult {
  const input = typeof rawLatex === 'string' ? rawLatex : String(rawLatex ?? '');
  const cacheKey = `${displayMode ? 'D' : 'I'}:${input}`;

  const cached = getFromLruCache(cacheKey);
  if (cached) {
    cacheHits++;
    return { ...cached, fromCache: true };
  }

  cacheMisses++;
  const hasChemistry = hasChemistryMacro(input);
  const normalizedLatex = normalizeLatexExpression(input);

  if (!normalizedLatex) {
    const emptyRes: Omit<MathRenderResult, 'fromCache'> = {
      ok: false,
      html: '',
      normalizedLatex: '',
      displayMode,
      hasChemistry,
      error: 'Empty LaTeX expression',
    };
    setInLruCache(cacheKey, emptyRes);
    return { ...emptyRes, fromCache: false };
  }

  try {
    // First validate strictly to detect syntax errors accurately while still rendering gracefully
    let syntaxError: string | undefined;
    try {
      katex.renderToString(normalizedLatex, {
        displayMode,
        throwOnError: true,
        strict: 'ignore',
        trust: false,
        maxExpand: 1000,
        maxSize: 10,
        output: 'htmlAndMathml',
      });
    } catch (parseErr: unknown) {
      syntaxError =
        parseErr instanceof Error ? parseErr.message : 'LaTeX syntax error';
    }

    const html = katex.renderToString(normalizedLatex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      maxExpand: 1000,
      maxSize: 10,
      output: 'htmlAndMathml',
    });

    // Defense-in-depth: confirm no javascript: or inline event handler exists in output
    const safeHtml = html
      .replace(/javascript\s*:/gi, '')
      .replace(/\bon[a-z]+\s*=/gi, '');

    const hasKatexError = Boolean(syntaxError) || safeHtml.includes('katex-error');

    const result: Omit<MathRenderResult, 'fromCache'> = {
      ok: !hasKatexError,
      html: safeHtml,
      normalizedLatex,
      displayMode,
      hasChemistry,
      ...(syntaxError ? { error: syntaxError } : {}),
    };

    setInLruCache(cacheKey, result);
    return { ...result, fromCache: false };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'KaTeX render failed';
    const fallback: Omit<MathRenderResult, 'fromCache'> = {
      ok: false,
      html: `<span class="tmr-math-fallback">${escapeHtml(input)}</span>`,
      normalizedLatex,
      displayMode,
      hasChemistry,
      error: errMsg,
    };
    setInLruCache(cacheKey, fallback);
    return { ...fallback, fromCache: false };
  }
}

export function getMathCacheStats(): MathCacheStats {
  return {
    size: mathRenderCache.size,
    maxEntries: MAX_CACHE_ENTRIES,
    hits: cacheHits,
    misses: cacheMisses,
  };
}

export function clearMathCache(): void {
  mathRenderCache.clear();
  cacheHits = 0;
  cacheMisses = 0;
}
