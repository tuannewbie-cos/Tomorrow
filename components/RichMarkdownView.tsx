import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Linking,
} from 'react-native';
import { ThemeColors } from '../constants/theme';
import { tokenizeMarkdownMath } from '../services/mathLatexService';
import { MathFormulaView } from './MathFormulaView';
import {
  classifyRunnableLanguage,
  runSandboxCode,
  cancelActiveSandboxRun,
  type SandboxExecutionResult,
  type SandboxLanguage,
} from '../services/liveCodeSandboxService';
import { InlineCodeRunner } from './InlineCodeRunner';

/**
 * Tiện ích Copy vào Clipboard hoạt động an toàn trên cả Web Desktop và Native
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '0';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return success;
    }
  } catch (err) {
    console.warn('Copy to clipboard failed:', err);
  }
  return false;
}

/**
 * Chuyển đổi LaTeX thông dụng sang ký tự Toán học Unicode chuẩn xác
 */
export function convertLatexToUnicode(latex: string): string {
  if (!latex) return '';

  let res = latex;

  // 1. Loại bỏ các lệnh bọc dấu ngoặc \left và \right
  res = res.replace(/\\left\s*([(\[{|])/g, '$1');
  res = res.replace(/\\right\s*([)\]}|])/g, '$1');
  res = res.replace(/\\left\./g, '');
  res = res.replace(/\\right\./g, '');

  // 2. Căn bậc hai (xử lý trước để loại bỏ ngoặc nhọn lồng nhau cho phân số)
  while (/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/.test(res)) {
    res = res.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, '$1√($2)');
  }
  while (/\\sqrt\{([^{}]+)\}/.test(res)) {
    res = res.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  }

  // 3. Phân số: \frac{a}{b} -> (a / b) (hỗ trợ phân số lồng nhau)
  while (/\\frac\{([^{}]+)\}\{([^{}]+)\}/.test(res)) {
    res = res.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1 / $2)');
  }

  // 4. Môi trường ma trận LaTeX: \begin{matrix} ... \end{matrix}
  res = res.replace(/\\begin\{[a-zA-Z]*matrix\}/g, '[');
  res = res.replace(/\\end\{[a-zA-Z]*matrix\}/g, ']');
  res = res.replace(/\\\\/g, '; ');
  res = res.replace(/&/g, ', ');

  // 5. Ký tự Hy Lạp
  const greekMap: Record<string, string> = {
    '\\alpha': 'α',
    '\\beta': 'β',
    '\\gamma': 'γ',
    '\\Gamma': 'Γ',
    '\\delta': 'δ',
    '\\Delta': 'Δ',
    '\\epsilon': 'ε',
    '\\zeta': 'ζ',
    '\\eta': 'η',
    '\\theta': 'θ',
    '\\Theta': 'Θ',
    '\\lambda': 'λ',
    '\\Lambda': 'Λ',
    '\\mu': 'μ',
    '\\nu': 'ν',
    '\\xi': 'ξ',
    '\\pi': 'π',
    '\\Pi': 'Π',
    '\\rho': 'ρ',
    '\\sigma': 'σ',
    '\\Sigma': 'Σ',
    '\\tau': 'τ',
    '\\phi': 'φ',
    '\\Phi': 'Φ',
    '\\chi': 'χ',
    '\\psi': 'ψ',
    '\\omega': 'ω',
    '\\Omega': 'Ω',
  };

  for (const [k, v] of Object.entries(greekMap)) {
    res = res.split(k).join(v);
  }

  // 6. Toán tử và ký hiệu toán học (Bổ sung \mid cho P(A|B))
  const symbolMap: Record<string, string> = {
    '\\mid': '|',
    '\\sum': '∑',
    '\\prod': '∏',
    '\\int': '∫',
    '\\oint': '∮',
    '\\infty': '∞',
    '\\pm': '±',
    '\\mp': '∓',
    '\\times': '×',
    '\\div': '÷',
    '\\cdot': '·',
    '\\neq': '≠',
    '\\ne': '≠',
    '\\leq': '≤',
    '\\le': '≤',
    '\\geq': '≥',
    '\\ge': '≥',
    '\\approx': '≈',
    '\\equiv': '≡',
    '\\sim': '∼',
    '\\rightarrow': '→',
    '\\to': '→',
    '\\leftarrow': '←',
    '\\Rightarrow': '⇒',
    '\\Leftarrow': '⇐',
    '\\Leftrightarrow': '⇔',
    '\\leftrightarrow': '↔',
    '\\forall': '∀',
    '\\exists': '∃',
    '\\nabla': '∇',
    '\\partial': '∂',
    '\\in': '∈',
    '\\notin': '∉',
    '\\subset': '⊂',
    '\\subseteq': '⊆',
    '\\cap': '∩',
    '\\cup': '∪',
    '\\emptyset': '∅',
    '\\degree': '°',
  };

  for (const [k, v] of Object.entries(symbolMap)) {
    res = res.split(k).join(v);
  }

  // 7. Số mũ (Superscripts)
  const superMap: Record<string, string> = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ', 'y': 'ʸ', 't': 'ᵗ',
    'a': 'ᵃ', 'b': 'ᵇ', 'c': 'ᶜ', 'd': 'ᵈ', 'e': 'ᵉ',
  };

  res = res.replace(/\^\{([^}]+)\}/g, (_, inner) => {
    return inner.split('').map((c: string) => superMap[c] || c).join('');
  });
  res = res.replace(/\^([0-9a-zA-Z+-])/g, (_, c) => superMap[c] || c);

  // 8. Chỉ số dưới (Subscripts)
  const subMap: Record<string, string> = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
    '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
    '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
    'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ',
    'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ', 'o': 'ₒ',
    'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ',
    'v': 'ᵥ', 'x': 'ₓ',
  };

  res = res.replace(/_\{([^}]+)\}/g, (_, inner) => {
    return inner.split('').map((c: string) => subMap[c] || c).join('');
  });
  res = res.replace(/_([0-9a-zA-Z+-])/g, (_, c) => subMap[c] || c);

  // 9. Gỡ bỏ vỏ bọc văn bản LaTeX
  res = res.replace(/\\(text|textbf|textit|mathrm|mathbf)\{([^}]+)\}/g, '$2');
  res = res.replace(/\\,/g, ' ');
  res = res.replace(/\\;/g, ' ');
  res = res.replace(/\\quad/g, '   ');

  return res.trim();
}

/**
 * Kiểu dữ liệu các khối Markdown (Block AST)
 */
export type MarkdownBlock =
  | { type: 'code'; language: string; code: string; lineCount: number }
  | { type: 'table'; headers: string[]; rows: string[][]; rawText: string }
  | { type: 'math'; formula: string }
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; text: string }
  | { type: 'blockquote'; text: string }
  | { type: 'bullet_list'; items: string[] }
  | { type: 'numbered_list'; items: { num: string; text: string }[] }
  | { type: 'paragraph'; text: string };

/**
 * Regex phân tách dòng kẻ bảng chuẩn xác và linh hoạt
 */
export const TABLE_SEPARATOR_REGEX = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;

/**
 * Phân tách các ô trong hàng bảng Markdown mà không cắt nhầm dấu | bên trong công thức toán $$...$$ hoặc inline code `...`
 * Bảo vệ an toàn tuyệt đối ký tự tiền tệ $ (VD: $96,500 | $96,510) và trailing empty cell
 */
export function splitMarkdownTableRow(rowText: string): string[] {
  const trimmed = rowText.trim();
  let stripped = trimmed;
  if (stripped.startsWith('|')) {
    stripped = stripped.slice(1);
  }
  if (stripped.endsWith('|')) {
    stripped = stripped.slice(0, -1);
  }
  const cells: string[] = [];
  let current = '';
  let inDoubleDollar = false;
  let inBacktick = false;

  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    const next = stripped[i + 1];

    if (ch === '\\' && (next === '|' || next === '$' || next === '`')) {
      current += next;
      i++;
      continue;
    }
    if (ch === '`') {
      inBacktick = !inBacktick;
      current += ch;
      continue;
    }
    if (!inBacktick && ch === '$' && next === '$') {
      inDoubleDollar = !inDoubleDollar;
      current += '$$';
      i++;
      continue;
    }
    if (!inBacktick && !inDoubleDollar && ch === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

interface PythonBlock {
  type: string;
  indent: number;
  terminated: boolean;
}

/**
 * Tự động căn lề và định dạng code Python (4 khoảng trắng)
 * Bảo vệ an toàn chuỗi ký tự, comment và cấu trúc lồng nhau
 */
function formatPython(code: string, indentSize = 4): string {
  const indentStr = ' '.repeat(indentSize);
  let res = '';
  let indentLevel = 0;
  let inString = false;
  let stringChar = '';
  let isTriple = false;
  let inComment = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let i = 0;
  const n = code.length;
  let currentLine = '';

  const blockStack: PythonBlock[] = [];

  const getIndent = (lvl = indentLevel) => indentStr.repeat(Math.max(0, lvl));

  const pushLine = (overrideIndent: number | null = null) => {
    const trimmed = currentLine.trim();
    if (trimmed.length > 0) {
      if (res.length > 0 && !res.endsWith('\n')) res += '\n';
      const lvl = overrideIndent !== null ? overrideIndent : indentLevel;
      res += getIndent(lvl) + trimmed + '\n';
    }
    currentLine = '';
  };

  const blockStarters = [
    'def', 'class', 'if', 'elif', 'else', 'for', 'while',
    'try', 'except', 'finally', 'with', 'match', 'case', 'async'
  ];
  const dedentStarters = ['elif', 'else', 'except', 'finally'];

  while (i < n) {
    const ch = code[i];
    const next = i + 1 < n ? code[i + 1] : '';
    const next2 = i + 2 < n ? code[i + 2] : '';

    // 1. Comments & Strings Shielding
    if (!inString && !inComment) {
      if (ch === '#') {
        inComment = true;
        currentLine += '#';
        i++;
        continue;
      }
      if ((ch === '"' || ch === "'") && next === ch && next2 === ch) {
        inString = true;
        isTriple = true;
        stringChar = ch;
        currentLine += ch + ch + ch;
        i += 3;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = true;
        isTriple = false;
        stringChar = ch;
        currentLine += ch;
        i++;
        continue;
      }
    } else if (inString) {
      currentLine += ch;
      if (ch === '\\' && next) {
        currentLine += next;
        i += 2;
        continue;
      }
      if (isTriple) {
        if (ch === stringChar && next === stringChar && next2 === stringChar) {
          currentLine += stringChar + stringChar;
          inString = false;
          i += 3;
          continue;
        }
      } else {
        if (ch === stringChar) {
          inString = false;
        }
      }
      i++;
      continue;
    } else if (inComment) {
      currentLine += ch;
      if (ch === '\n') {
        inComment = false;
        pushLine();
      }
      i++;
      continue;
    }

    // 2. Depth Tracking (Shielding slices, comprehensions, dicts, tuples)
    if (ch === '(') { parenDepth++; currentLine += ch; i++; continue; }
    if (ch === ')') { if (parenDepth > 0) parenDepth--; currentLine += ch; i++; continue; }
    if (ch === '[') { bracketDepth++; currentLine += ch; i++; continue; }
    if (ch === ']') { if (bracketDepth > 0) bracketDepth--; currentLine += ch; i++; continue; }
    if (ch === '{') { braceDepth++; currentLine += ch; i++; continue; }
    if (ch === '}') { if (braceDepth > 0) braceDepth--; currentLine += ch; i++; continue; }

    // 3. Colon Block Introducer at Depth 0
    if (ch === ':' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      currentLine += ':';
      const lineTrim = currentLine.trim();
      const firstWord = lineTrim.replace(/[:(].*$/, '').trim().split(/\s+/)[0];
      const isStarter = blockStarters.includes(firstWord);

      if (isStarter) {
        let lineIndent = indentLevel;

        if (dedentStarters.includes(firstWord)) {
          // Look for matching compound starter on stack
          if (firstWord === 'except') {
            while (blockStack.length > 0 && !['try', 'except'].includes(blockStack[blockStack.length - 1].type)) {
              blockStack.pop();
            }
            if (blockStack.length > 0) {
              lineIndent = blockStack[blockStack.length - 1].indent;
              blockStack[blockStack.length - 1] = { type: 'except', indent: lineIndent, terminated: false };
            } else {
              lineIndent = Math.max(0, indentLevel - 1);
            }
          } else if (firstWord === 'finally') {
            while (blockStack.length > 0 && !['try', 'except', 'finally'].includes(blockStack[blockStack.length - 1].type)) {
              blockStack.pop();
            }
            if (blockStack.length > 0) {
              lineIndent = blockStack[blockStack.length - 1].indent;
              blockStack[blockStack.length - 1] = { type: 'finally', indent: lineIndent, terminated: false };
            } else {
              lineIndent = Math.max(0, indentLevel - 1);
            }
          } else if (firstWord === 'elif') {
            while (blockStack.length > 0 && !['if', 'elif'].includes(blockStack[blockStack.length - 1].type)) {
              blockStack.pop();
            }
            if (blockStack.length > 0) {
              lineIndent = blockStack[blockStack.length - 1].indent;
              blockStack[blockStack.length - 1] = { type: 'elif', indent: lineIndent, terminated: false };
            } else {
              lineIndent = Math.max(0, indentLevel - 1);
            }
          } else if (firstWord === 'else') {
            while (blockStack.length > 0 && !['if', 'elif', 'for', 'while', 'try'].includes(blockStack[blockStack.length - 1].type)) {
              blockStack.pop();
            }
            if (blockStack.length > 0) {
              lineIndent = blockStack[blockStack.length - 1].indent;
              blockStack[blockStack.length - 1] = { type: 'else', indent: lineIndent, terminated: false };
            } else {
              lineIndent = Math.max(0, indentLevel - 1);
            }
          }
        } else {
          if (firstWord === 'def') {
            // Sibling functions/methods: nếu đang ở trong 1 def trước đó, pop def đó (và các khối con chưa đóng)
            while (blockStack.length > 0 && blockStack[blockStack.length - 1].type !== 'class' && blockStack[blockStack.length - 1].type !== 'def') {
              blockStack.pop();
            }
            if (blockStack.length > 0 && blockStack[blockStack.length - 1].type === 'def') {
              blockStack.pop();
            }
          } else if (firstWord === 'class') {
            // Khối class mới nằm ở cấp cao nhất
            while (blockStack.length > 0) {
              blockStack.pop();
            }
          }

          // Normal block starter: if top block was terminated, pop it
          while (blockStack.length > 0 && blockStack[blockStack.length - 1].terminated) {
            blockStack.pop();
          }
          if (blockStack.length > 0) {
            lineIndent = blockStack[blockStack.length - 1].indent + 1;
          } else {
            lineIndent = 0;
          }
          blockStack.push({ type: firstWord, indent: lineIndent, terminated: false });
        }

        pushLine(lineIndent);
        indentLevel = lineIndent + 1;
      }
      i++;
      while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
      continue;
    }

    // 4. Semicolon Statement Delimiter at Depth 0
    if (ch === ';' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      const lineTrim = currentLine.trim();
      pushLine();

      if (/^(return\b|break\b|continue\b|pass\b|raise\b)/.test(lineTrim)) {
        if (blockStack.length > 0) {
          blockStack[blockStack.length - 1].terminated = true;
          indentLevel = blockStack[blockStack.length - 1].indent;
        } else if (indentLevel > 1) {
          indentLevel--;
        }
      } else {
        while (blockStack.length > 0 && blockStack[blockStack.length - 1].terminated) {
          blockStack.pop();
          if (blockStack.length > 0) {
            indentLevel = blockStack[blockStack.length - 1].indent + 1;
          }
        }
      }

      i++;
      while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
      continue;
    }

    if (ch === '\n') {
      pushLine();
      i++;
      continue;
    }

    currentLine += ch;
    i++;
  }

  pushLine();
  return res.trim();
}

/**
 * Tự động căn lề và định dạng code dạng C-style (TS, JS: 2 spaces; C, Java, C++: 4 spaces)
 * Bảo vệ an toàn chuỗi ký tự, comment và các cặp ngoặc lồng nhau
 */
function formatCStyle(code: string, indentSize = 2): string {
  const indentStr = ' '.repeat(indentSize);
  let res = '';
  let indentLevel = 0;
  let inString = false;
  let stringChar = '';
  let inLineComment = false;
  let inBlockComment = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  let i = 0;
  const n = code.length;
  let currentLine = '';

  const getIndent = () => indentStr.repeat(Math.max(0, indentLevel));

  const pushLine = () => {
    const trimmed = currentLine.trim();
    if (trimmed.length > 0) {
      if (res.length > 0 && !res.endsWith('\n')) res += '\n';
      res += getIndent() + trimmed + '\n';
    }
    currentLine = '';
  };

  while (i < n) {
    const ch = code[i];
    const next = i + 1 < n ? code[i + 1] : '';

    // 1. Comments & Strings Shielding
    if (!inString && !inLineComment && !inBlockComment) {
      if (ch === '/' && next === '/') {
        inLineComment = true;
        currentLine += '//';
        i += 2;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        currentLine += '/*';
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        inString = true;
        stringChar = ch;
        currentLine += ch;
        i++;
        continue;
      }
    } else if (inString) {
      currentLine += ch;
      if (ch === '\\' && next) {
        currentLine += next;
        i += 2;
        continue;
      }
      if (ch === stringChar) {
        inString = false;
      }
      i++;
      continue;
    } else if (inLineComment) {
      currentLine += ch;
      if (ch === '\n') {
        inLineComment = false;
        pushLine();
      }
      i++;
      continue;
    } else if (inBlockComment) {
      currentLine += ch;
      if (ch === '*' && next === '/') {
        currentLine += '*/';
        inBlockComment = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    // 2. Depth Tracking
    if (ch === '(') { parenDepth++; currentLine += ch; i++; continue; }
    if (ch === ')') { if (parenDepth > 0) parenDepth--; currentLine += ch; i++; continue; }
    if (ch === '[') { bracketDepth++; currentLine += ch; i++; continue; }
    if (ch === ']') { if (bracketDepth > 0) bracketDepth--; currentLine += ch; i++; continue; }

    // 3. Opening Brace '{'
    if (ch === '{') {
      const lineTrim = currentLine.trim();
      const isImportClause = lineTrim.startsWith('import');
      const isExportClause = /^export(\s+type)?\s*$/.test(lineTrim);

      if (isImportClause || isExportClause) {
        currentLine += ch;
        i++;
        continue;
      }

      let peek = i + 1;
      while (peek < n && (code[peek] === ' ' || code[peek] === '\t')) peek++;
      if (peek < n && code[peek] === '}') {
        currentLine = currentLine.trimEnd() + ' {}';
        i = peek + 1;
        while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
        if (i < n && code[i] === ';') {
          currentLine += ';';
          i++;
          while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
        }
        if (parenDepth === 0) {
          pushLine();
        }
        continue;
      }

      currentLine = currentLine.trimEnd() + ' {';
      pushLine();
      indentLevel++;
      i++;
      while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
      continue;
    }

    // 4. Closing Brace '}'
    if (ch === '}') {
      const lineTrim = currentLine.trim();
      const isImportExportClause =
        currentLine.includes('{') &&
        (lineTrim.startsWith('import') || /^export(\s+type)?\s*\{/.test(lineTrim));

      if (isImportExportClause) {
        currentLine += ch;
        i++;
        continue;
      }

      pushLine();
      if (indentLevel > 0) indentLevel--;
      currentLine = '}';

      let peek = i + 1;
      while (peek < n && (code[peek] === ' ' || code[peek] === '\t')) peek++;

      if (peek < n && (code[peek] === ';' || code[peek] === ',')) {
        currentLine += code[peek];
        i = peek;
      } else if (peek + 4 <= n && code.slice(peek, peek + 4) === 'else') {
        currentLine += ' else';
        i = peek + 3;
      }

      pushLine();
      i++;
      while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
      continue;
    }

    // 5. Semicolon ';' at parenDepth === 0 (preserves for-loop semicolons)
    if (ch === ';' && parenDepth === 0) {
      currentLine += ';';
      pushLine();
      i++;
      while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
      continue;
    }

    if (ch === '\n') {
      pushLine();
      i++;
      continue;
    }

    currentLine += ch;
    i++;
  }

  pushLine();
  return res.trim();
}

/**
 * Giải mã ký tự escape \\r\\n, \\n, \\t an toàn: chỉ unescape bên ngoài chuỗi string literal.
 * Bảo vệ tuyệt đối chuỗi ký tự trong C, C++, Java, Python, JS không bị biến \\n thành newline vật lý.
 */
function unescapeOutsideQuotes(code: string, language?: string): string {
  let res = '';
  let i = 0;
  const n = code.length;
  let inString = false;
  let stringChar = '';
  let inLineComment = false;
  let inBlockComment = false;

  const normLang = (language || '').toLowerCase().trim();
  const isHashCommentLang = ['python', 'py', 'sh', 'bash', 'zsh', 'yaml', 'yml', 'ruby', 'rb', 'perl', 'pl', 'r'].includes(normLang);
  const isCStyleLang = ['c', 'cpp', 'c++', 'cc', 'cxx', 'h', 'hpp', 'java', 'javascript', 'js', 'jsx', 'typescript', 'ts', 'tsx', 'cs', 'csharp', 'go', 'rust', 'rs', 'swift', 'kotlin', 'kt'].includes(normLang);

  while (i < n) {
    const ch = code[i];
    const next = i + 1 < n ? code[i + 1] : '';
    const next2 = i + 2 < n ? code[i + 2] : '';

    if (!inString && !inLineComment && !inBlockComment) {
      if (ch === '/' && next === '/') {
        inLineComment = true;
        res += '//';
        i += 2;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        res += '/*';
        i += 2;
        continue;
      }
      const isPreprocessor = /^#(include|define|pragma|ifdef|ifndef|endif|if|elif|else|error|warning)\b/.test(code.slice(i));
      const shouldTreatHashAsComment = isHashCommentLang || (!isCStyleLang && !isPreprocessor && !code.includes('{') && !code.includes(';'));
      if (ch === '#' && shouldTreatHashAsComment) {
        inLineComment = true;
        res += '#';
        i++;
        continue;
      }
      if ((ch === '"' || ch === "'") && next === ch && next2 === ch) {
        inString = true;
        stringChar = ch + ch + ch;
        res += stringChar;
        i += 3;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        inString = true;
        stringChar = ch;
        res += ch;
        i++;
        continue;
      }

      // Outside strings & comments: unescape \r\n, \n, \t
      if (ch === '\\') {
        if (next === 'r' && i + 3 < n && code[i + 2] === '\\' && code[i + 3] === 'n') {
          res += '\n';
          i += 4;
          continue;
        }
        if (next === 'n') {
          res += '\n';
          i += 2;
          continue;
        }
        if (next === 't') {
          res += '    ';
          i += 2;
          continue;
        }
        if (next === 'r') {
          i += 2;
          continue;
        }
      }

      if (ch === '\t') {
        res += '    ';
        i++;
        continue;
      }

      res += ch;
      i++;
    } else if (inString) {
      res += ch;
      if (ch === '\\' && next) {
        res += next;
        i += 2;
        continue;
      }
      if (stringChar.length === 3) {
        if (ch === stringChar[0] && next === stringChar[0] && next2 === stringChar[0]) {
          res += stringChar[0] + stringChar[0];
          inString = false;
          i += 3;
          continue;
        }
      } else if (ch === stringChar) {
        inString = false;
      }
      i++;
    } else if (inLineComment) {
      if (ch === '\\' && (next === 'n' || (next === 'r' && i + 3 < n && code[i + 2] === '\\' && code[i + 3] === 'n'))) {
        inLineComment = false;
        res += '\n';
        if (next === 'n') {
          i += 2;
        } else {
          i += 4;
        }
        continue;
      }
      res += ch;
      if (ch === '\n') {
        inLineComment = false;
      }
      i++;
    } else if (inBlockComment) {
      res += ch;
      if (ch === '*' && next === '/') {
        res += '/';
        inBlockComment = false;
        i += 2;
        continue;
      }
      i++;
    }
  }

  return res;
}

/**
 * Tự động giải mã ký tự escape và tái cấu trúc định dạng thụt lề thông minh cho code block
 * Hỗ trợ: Python (4 spaces), TypeScript/JavaScript (2 spaces), C, Java, C++ (4 spaces)
 * Bảo vệ tuyệt đối chuỗi string literal và comment không bị phá vỡ
 */
export function formatCodeForDisplay(rawCode: string, language?: string): string {
  if (!rawCode) return '';

  const rawLines = rawCode.trim().split(/\r?\n/);
  const isSingleLine = rawLines.length === 1;
  const isLongSingleLine = isSingleLine && (rawLines[0].trim().length > 55 || rawLines[0].includes('\\n'));

  // Kiểm tra xem có phải khối code dồn cục (>55 ký tự trên 1 dòng chứa dấu phân tách lệnh) hay không
  const isCondensed = isLongSingleLine || (rawLines.length <= 2 && rawLines.some(l => l.trim().length > 55 && (/[:;{]/.test(l))));

  // Nếu code đã được định dạng nhiều dòng rõ ràng, giữ nguyên 100% để không làm xáo trộn format gốc
  if (!isCondensed && rawLines.length > 2) {
    return rawCode.replace(/\t/g, '    ');
  }

  // 1. Phục hồi các ký tự escape bị mã hóa (chỉ bên ngoài chuỗi string literal)
  const unescaped = unescapeOutsideQuotes(rawCode, language);

  const unescapedLines = unescaped.trim().split('\n');
  const isStillCondensed =
    unescapedLines.length === 1
      ? (unescapedLines[0].trim().length > 55)
      : (unescapedLines.length <= 2 && unescapedLines.some(l => l.trim().length > 55 && /[:;{]/.test(l)));

  if (!isStillCondensed && !isCondensed) {
    return unescaped;
  }

  const normLang = (language || '').toLowerCase().trim();
  const isPython =
    ['python', 'py'].includes(normLang) ||
    (!normLang && (/\bdef\s+\w+\s*\(/.test(unescaped) || /\bclass\s+\w+.*:/.test(unescaped)));

  const isJs = ['javascript', 'js', 'jsx'].includes(normLang);
  const isTs = ['typescript', 'ts', 'tsx'].includes(normLang);
  const isC = ['c'].includes(normLang);
  const isCpp = ['cpp', 'c++', 'cc', 'cxx'].includes(normLang);
  const isJava = ['java'].includes(normLang);

  if (isPython) {
    return formatPython(unescaped, 4);
  }

  if (isTs || isJs) {
    return formatCStyle(unescaped, 2);
  }

  if (isC || isCpp || isJava) {
    return formatCStyle(unescaped, 4);
  }

  // Mặc định: nếu phát hiện cú pháp Python dùng formatPython (4 spaces), ngược lại dùng formatCStyle (2 spaces)
  if (/\bdef\s+\w+\s*\(/.test(unescaped) || (/\bimport\s+\w+/.test(unescaped) && !unescaped.includes('{'))) {
    return formatPython(unescaped, 4);
  }

  return formatCStyle(unescaped, 2);
}

/**
 * Tiền chuẩn hóa Code Fence cho Markdown:
 * - Chuẩn hóa CRLF -> LF
 * - Tách thẻ mở fence dính liền cuối câu (VD: "như sau: ```python" -> "như sau:\n```python")
 * - Đảm bảo sau ```lang luôn có \n tách mã nguồn xuống dòng dưới
 * - Đảm bảo thẻ đóng ``` đứng dòng riêng và nếu dính chữ giải thích phía sau thì tách ra ngoài khối code
 */
export function normalizeMarkdownFences(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // 1. Tách thẻ mở fence dính liền cuối câu: "như sau: ```python" -> "như sau:\n```python"
  text = text.replace(/([^\n])[ \t]*```([a-zA-Z0-9_+#.-]*)/g, '$1\n```$2');

  const lines = text.split('\n');
  const normalizedLines: string[] = [];
  let inCode = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!inCode) {
      if (trimmed.startsWith('```')) {
        inCode = true;
        const rest = trimmed.slice(3).trim();
        const langMatch = rest.match(/^([a-zA-Z0-9_+#.-]*)(?:[ \t]+([^\n]+))?$/);
        const lang = (langMatch && langMatch[1]) ? langMatch[1] : '';
        const inlineCode = (langMatch && langMatch[2]) ? langMatch[2] : '';
        normalizedLines.push(`\`\`\`${lang}`);
        if (inlineCode.length > 0) {
          normalizedLines.push(inlineCode);
        }
      } else {
        normalizedLines.push(line);
      }
    } else {
      if (trimmed.startsWith('```')) {
        inCode = false;
        const trailing = trimmed.slice(3).trim();
        normalizedLines.push('```');
        if (trailing.length > 0) {
          normalizedLines.push(trailing);
        }
      } else {
        normalizedLines.push(line);
      }
    }
  }

  return normalizedLines.join('\n');
}

/**
 * Bộ phân tích cú pháp khối Markdown tự chủ (Zero External Bundler Dependencies)
 * Sử dụng State Machine tuần tự theo dòng bảo vệ trọn vẹn khối mã
 */
export function parseMarkdownBlocks(rawText: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const normalizedText = normalizeMarkdownFences(rawText || '');
  const lines = normalizedText.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Khối Code: ```lang ... ```
    if (trimmed.startsWith('```')) {
      const rest = trimmed.slice(3).trim();
      const langMatch = rest.match(/^([a-zA-Z0-9_+#.-]*)/);
      const language = (langMatch && langMatch[1]) ? langMatch[1] : '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        const trailing = lines[i].trim().slice(3).trim();
        if (trailing.length > 0) {
          lines[i] = trailing; // Lượt lặp sau sẽ phân tích chữ giải thích
        } else {
          i++; // Bỏ qua dòng đóng ```
        }
      }
      const rawCode = codeLines.join('\n');

      // Cấm render khung CODE rỗng nếu không có dòng mã nào
      if (rawCode.trim().length > 0) {
        const formatted = formatCodeForDisplay(rawCode, language);
        const code = formatted.endsWith('\n') ? formatted : formatted + '\n';
        const actualLines = code.split('\n');
        const validLineCount = actualLines.length > 1 && actualLines[actualLines.length - 1] === ''
          ? actualLines.length - 1
          : actualLines.length;

        blocks.push({
          type: 'code',
          language: language.toUpperCase() || 'CODE',
          code,
          lineCount: Math.max(validLineCount, 1),
        });
      }
      continue;
    }

    // 2. Khối Công thức Toán học: $$ ... $$ hoặc \[ ... \]
    if (trimmed.startsWith('$$')) {
      if (trimmed.length > 2 && trimmed.endsWith('$$')) {
        const formula = trimmed.slice(2, -2).trim();
        if (formula) blocks.push({ type: 'math', formula });
        i++;
        continue;
      } else {
        const mathLines: string[] = [];
        const firstRest = trimmed.slice(2).trim();
        if (firstRest) mathLines.push(firstRest);
        i++;
        while (i < lines.length && !lines[i].trim().endsWith('$$')) {
          mathLines.push(lines[i]);
          i++;
        }
        if (i < lines.length && lines[i].trim().endsWith('$$')) {
          const lastLine = lines[i].trim().replace(/\$\$$/, '').trim();
          if (lastLine) mathLines.push(lastLine);
          i++;
        }
        const formula = mathLines.join('\n').trim();
        if (formula) blocks.push({ type: 'math', formula });
        continue;
      }
    }

    if (trimmed.startsWith('\\[')) {
      if (trimmed.length > 4 && trimmed.endsWith('\\]')) {
        const formula = trimmed.slice(2, -2).trim();
        if (formula) blocks.push({ type: 'math', formula });
        i++;
        continue;
      } else {
        const mathLines: string[] = [];
        const firstRest = trimmed.slice(2).trim();
        if (firstRest) mathLines.push(firstRest);
        i++;
        while (i < lines.length && !lines[i].trim().endsWith('\\]')) {
          mathLines.push(lines[i]);
          i++;
        }
        if (i < lines.length && lines[i].trim().endsWith('\\]')) {
          const lastLine = lines[i].trim().replace(/\\\]$/, '').trim();
          if (lastLine) mathLines.push(lastLine);
          i++;
        }
        const formula = mathLines.join('\n').trim();
        if (formula) blocks.push({ type: 'math', formula });
        continue;
      }
    }

    // 3. Khối Bảng Biểu: | Cột 1 | Cột 2 | kèm dòng phân cách |---|---| (linh hoạt định dạng)
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      TABLE_SEPARATOR_REGEX.test(lines[i + 1])
    ) {
      const headerLine = line;
      const separatorLine = lines[i + 1];
      const headers = splitMarkdownTableRow(headerLine);
      i += 2; // Bỏ qua header và dòng separator
      const rows: string[][] = [];
      const tableRawLines = [headerLine, separatorLine];

      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (
          !rowLine ||
          !rowLine.includes('|') ||
          rowLine.startsWith('```') ||
          rowLine.startsWith('$$') ||
          rowLine.startsWith('\\[') ||
          /^(#{1,6})\s+/.test(rowLine)
        ) {
          break;
        }
        tableRawLines.push(rowLine);
        let cells = splitMarkdownTableRow(rowLine);
        if (cells.length < headers.length) {
          cells = [...cells, ...Array(headers.length - cells.length).fill('')];
        } else if (cells.length > headers.length) {
          cells = cells.slice(0, headers.length);
        }
        rows.push(cells);
        i++;
      }

      if (headers.length > 0) {
        blocks.push({
          type: 'table',
          headers,
          rows,
          rawText: tableRawLines.join('\n'),
        });
      }
      continue;
    }

    // 4. Tiêu đề: # đến ######
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({
        type: 'heading',
        level,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // 5. Khối trích dẫn: > quote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({
        type: 'blockquote',
        text: quoteLines.join('\n'),
      });
      continue;
    }

    // 6. Danh sách gạch đầu dòng: - item, * item, • item
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push({
        type: 'bullet_list',
        items,
      });
      continue;
    }

    // 7. Danh sách đánh số: 1. item
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: { num: string; text: string }[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const m = lines[i].trim().match(/^(\d+)\.\s+(.*)$/);
        if (m) {
          items.push({ num: m[1], text: m[2] });
        }
        i++;
      }
      blocks.push({
        type: 'numbered_list',
        items,
      });
      continue;
    }

    // 8. Dòng trống
    if (!trimmed) {
      i++;
      continue;
    }

    // 9. Đoạn văn (Paragraph)
    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('$$') &&
      !lines[i].trim().startsWith('\\[') &&
      !(
        lines[i].includes('|') &&
        i + 1 < lines.length &&
        TABLE_SEPARATOR_REGEX.test(lines[i + 1])
      ) &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    const paraText = paraLines.join('\n');
    // Tách mượt các khối công thức hiển thị ($$...$$ hoặc \[...\]) nằm xen kẽ trong đoạn văn
    if (paraText.includes('$$') || paraText.includes('\\[')) {
      const mathSegments = tokenizeMarkdownMath(paraText);
      const hasEmbeddedBlock = mathSegments.some((seg) => seg.type === 'math_block');
      if (hasEmbeddedBlock) {
        let buffer = '';
        const flushParaBuffer = () => {
          const clean = buffer.trim();
          if (clean) blocks.push({ type: 'paragraph', text: clean });
          buffer = '';
        };
        for (const seg of mathSegments) {
          if (seg.type === 'math_block') {
            flushParaBuffer();
            if (seg.content.trim()) {
              blocks.push({ type: 'math', formula: seg.content.trim() });
            }
          } else {
            buffer += seg.raw;
          }
        }
        flushParaBuffer();
      } else {
        blocks.push({ type: 'paragraph', text: paraText });
      }
    } else {
      blocks.push({
        type: 'paragraph',
        text: paraText,
      });
    }
  }

  return blocks;
}

/**
 * Phân tích phần tử nội dòng: bold, italic, code, math, links
 */
interface InlineToken {
  type: 'text' | 'bold' | 'italic' | 'code' | 'math' | 'link';
  text: string;
  url?: string;
}

export function parseInlineMarkdown(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  if (!text) return tokens;

  // Bước 1: Tách công thức toán & lá chắn code/tiền tệ qua tokenizeMarkdownMath (KaTeX Pro — Ngày 32)
  const segments = tokenizeMarkdownMath(text);
  const INLINE_TEXT_REGEX =
    /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)]+|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;

  for (const seg of segments) {
    if (seg.type === 'code_inline' || seg.type === 'code_block') {
      tokens.push({
        type: 'code',
        text: seg.content,
      });
      continue;
    }

    if (seg.type === 'math_inline' || seg.type === 'math_block') {
      tokens.push({
        type: 'math',
        text: seg.content,
      });
      continue;
    }

    // Plain text segment: áp dụng định dạng link, bold, italic
    const parts = seg.content.split(INLINE_TEXT_REGEX);
    for (const part of parts) {
      if (!part) continue;

      if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
        const match = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
        if (match) {
          let linkTitle = match[1];
          if (linkTitle.length > 60 && /^https?:\/\//i.test(linkTitle)) {
            const matchHost = linkTitle.match(/^https?:\/\/([^\/?#]+)/i);
            const domain = matchHost ? matchHost[1].replace(/^www\./i, '') : 'link';
            linkTitle = `🔗 Xem bài viết (${domain})`;
          }
          tokens.push({
            type: 'link',
            text: linkTitle,
            url: match[2],
          });
        } else {
          tokens.push({ type: 'text', text: part });
        }
      } else if (/^https?:\/\/[^\s)]+$/.test(part)) {
        let displayText = part;
        if (part.length > 60) {
          try {
            const matchHost = part.match(/^https?:\/\/([^\/?#]+)/i);
            const domain = matchHost ? matchHost[1].replace(/^www\./i, '') : 'link';
            displayText = `🔗 Xem bài viết (${domain})`;
          } catch (_) {
            displayText = '🔗 Xem bài viết';
          }
        }
        tokens.push({
          type: 'link',
          text: displayText,
          url: part,
        });
      } else if (
        (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
        (part.startsWith('__') && part.endsWith('__') && part.length > 4)
      ) {
        tokens.push({
          type: 'bold',
          text: part.slice(2, -2),
        });
      } else if (
        (part.startsWith('*') && part.endsWith('*') && part.length > 2) ||
        (part.startsWith('_') && part.endsWith('_') && part.length > 2)
      ) {
        tokens.push({
          type: 'italic',
          text: part.slice(1, -1),
        });
      } else {
        tokens.push({
          type: 'text',
          text: part,
        });
      }
    }
  }

  return tokens;
}

// Tô màu nhẹ cho các dòng mã nguồn
function highlightCodeLine(line: string): React.ReactNode {
  const trimmed = line.trim();
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('/*')) {
    return <Text style={{ color: '#8B949E', fontStyle: 'italic' }}>{line}</Text>;
  }

  const TOKEN_REGEX = /(\/\/[^\n]*|#[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:const|let|var|function|return|import|export|from|if|else|for|while|switch|case|break|async|await|class|type|interface|def|self|print|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE)\b|\b(?:true|false|null|undefined|\d+)\b)/g;
  const parts = line.split(TOKEN_REGEX);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('//') || part.startsWith('#')) {
      return <Text key={idx} style={{ color: '#8B949E', fontStyle: 'italic' }}>{part}</Text>;
    }
    if (
      (part.startsWith('"') && part.endsWith('"')) ||
      (part.startsWith("'") && part.endsWith("'")) ||
      (part.startsWith('`') && part.endsWith('`'))
    ) {
      return <Text key={idx} style={{ color: '#A5D6FF' }}>{part}</Text>;
    }
    if (
      /^(const|let|var|function|return|import|export|from|if|else|for|while|switch|case|break|async|await|class|type|interface|def|self|print|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE)$/.test(
        part
      )
    ) {
      return <Text key={idx} style={{ color: '#FF7B72', fontWeight: '600' }}>{part}</Text>;
    }
    if (/^(true|false|null|undefined|\d+)$/.test(part)) {
      return <Text key={idx} style={{ color: '#79C0FF' }}>{part}</Text>;
    }
    return <Text key={idx} style={{ color: '#E6EDF3' }}>{part}</Text>;
  });
}

/**
 * Component Khối Code chuẩn phong cách macOS Terminal kèm Nút Copy 1 Chạm
 */
interface CodeBlockViewProps {
  language: string;
  code: string;
  lineCount: number;
  theme: ThemeColors;
  compact?: boolean;
  onOpenCodeInLab?: (language: SandboxLanguage, code: string) => void;
  onFixCodeWithJarvis?: (debugPrompt: string) => void;
  onAnalyzeCodeComplexity?: (language: string, code: string) => void;
  onSaveFormulaLatex?: (latex: string) => void;
}

const ALGO_ANALYZABLE_LANGS = new Set([
  'python',
  'py',
  'python3',
  'js',
  'javascript',
  'ts',
  'typescript',
  'cpp',
  'c++',
  'c',
  'java',
]);

const CodeBlockView: React.FC<CodeBlockViewProps> = ({
  language,
  code,
  lineCount,
  theme,
  compact,
  onOpenCodeInLab,
  onFixCodeWithJarvis,
  onAnalyzeCodeComplexity,
  onSaveFormulaLatex,
}) => {
  const [copied, setCopied] = useState(false);
  const [runnerOpen, setRunnerOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<SandboxExecutionResult | null>(null);

  const runnableLang = classifyRunnableLanguage(language, code);
  const canRunInline = runnableLang !== null && Platform.OS === 'web';
  const canAnalyzeBigO =
    Boolean(onAnalyzeCodeComplexity) &&
    ALGO_ANALYZABLE_LANGS.has((language || '').trim().toLowerCase());

  const handleCopy = async () => {
    const success = await copyToClipboard(code);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const executeInline = async (skipCache: boolean = false) => {
    if (!runnableLang || isRunning) return;
    setRunnerOpen(true);
    setIsRunning(true);
    try {
      const res = await runSandboxCode(runnableLang, code, {
        themeMode: theme.mode,
        captureLatex: true,
        skipCache,
      });
      setRunResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi thực thi Sandbox cục bộ.';
      setRunResult({
        ok: false,
        runId: `err-${Date.now()}`,
        language: runnableLang,
        engine: runnableLang === 'python' ? 'PYODIDE_WASM' : 'SANDBOX_IFRAME',
        logs: [{ level: 'error', text: msg, timestampMs: 0 }],
        stdout: '',
        stderr: msg,
        executionMs: 0,
        error: msg,
      });
    } finally {
      setIsRunning(false);
    }
  };

  const handleStopInline = () => {
    cancelActiveSandboxRun();
    setIsRunning(false);
  };

  const lines = code.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  return (
    <View style={styles.codeBlockWrapper}>
      {/* Header macOS Terminal */}
      <View style={styles.codeHeader}>
        <View style={styles.macOsControls}>
          <View style={[styles.macDot, { backgroundColor: '#FF5F56' }]} />
          <View style={[styles.macDot, { backgroundColor: '#FFBD2E' }]} />
          <View style={[styles.macDot, { backgroundColor: '#27C93F' }]} />
          <Text
            style={[styles.codeLangText, compact && { fontSize: 10 }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {language} • {lineCount} {lineCount > 1 ? 'DÒNG' : 'DÒNG'}
          </Text>
        </View>

        <View style={styles.codeHeaderActions}>
          {/* Nút O(n) đơn sắc mở ngay Algorithm Lab phân tích Big-O & Flowchart (Ngày 41 — 0 token) */}
          {canAnalyzeBigO ? (
            <Pressable
              style={({ pressed }) => [
                styles.runCodeBtn,
                pressed && { opacity: 0.75 },
                Platform.OS === 'web' && ({ cursor: 'pointer', transition: 'all 0.15s ease' } as any),
              ]}
              onPress={() => onAnalyzeCodeComplexity?.(language, code)}
              hitSlop={6}
            >
              <Text style={styles.runCodeText}>O(n)</Text>
            </Pressable>
          ) : null}

          {/* Nút ▶ Chạy thử (chỉ hiện khi ngôn ngữ chạy được cục bộ trên Web/macOS) */}
          {canRunInline ? (
            <Pressable
              style={({ pressed }) => [
                styles.runCodeBtn,
                isRunning && styles.runCodeBtnActive,
                pressed && { opacity: 0.75 },
                Platform.OS === 'web' && ({ cursor: 'pointer', transition: 'all 0.15s ease' } as any),
              ]}
              onPress={() => {
                if (isRunning) {
                  handleStopInline();
                } else {
                  executeInline(false);
                }
              }}
              hitSlop={6}
            >
              <Text style={[styles.runCodeText, isRunning && { color: '#F87171' }]}>
                {isRunning ? '■ Dừng' : compact ? '▶ Chạy' : '▶ Chạy thử'}
              </Text>
            </Pressable>
          ) : null}

          {/* Nút Copy 1 chạm */}
          <Pressable
            style={({ pressed }) => [
              styles.copyCodeBtn,
              pressed && { opacity: 0.75 },
              Platform.OS === 'web' && ({ cursor: 'pointer', transition: 'all 0.15s ease' } as any),
            ]}
            onPress={handleCopy}
            hitSlop={6}
          >
            <Text style={[styles.copyCodeText, copied && { color: '#10B981', fontWeight: '700' }]}>
              {copied ? '✓ Đã chép' : '📋 Sao chép'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Nội dung Code cuộn ngang mượt mà */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={true}
        style={styles.codeScrollView}
        contentContainerStyle={styles.codeScrollContent}
      >
        <View style={styles.codeContainer}>
          {/* Cột số dòng */}
          <View style={styles.lineNumbersCol}>
            {lines.map((_, idx) => (
              <Text
                key={`line-num-${idx}`}
                style={[styles.lineNumberText, compact && { fontSize: 11, lineHeight: 19 }]}
              >
                {idx + 1}
              </Text>
            ))}
          </View>

          {/* Các dòng code tô màu */}
          <View style={styles.codeLinesCol}>
            {lines.map((line, idx) => (
              <Text
                key={`code-line-${idx}`}
                style={[styles.codeLineText, compact && { fontSize: 12.5, lineHeight: 19 }]}
              >
                {line.length === 0 ? ' ' : highlightCodeLine(line)}
              </Text>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Khay Output / Visual Preview gắn gọn dưới CodeBlock (ẩn mặc định đến khi bấm ▶ Chạy thử) */}
      {canRunInline && runnableLang && runnerOpen ? (
        <InlineCodeRunner
          language={runnableLang}
          code={code}
          result={runResult}
          isRunning={isRunning}
          theme={theme}
          compact={compact}
          onRerun={() => executeInline(true)}
          onStop={handleStopInline}
          onClose={() => {
            if (isRunning) handleStopInline();
            setRunnerOpen(false);
          }}
          onOpenInLab={onOpenCodeInLab}
          onFixWithJarvis={onFixCodeWithJarvis}
        />
      ) : null}
    </View>
  );
};

export interface NormalizedMarkdownTable {
  headers: string[];
  rows: string[][];
  colCount: number;
}

export interface ComputedTableColumnWidths {
  percentages: number[];
  nativeWidths: number[];
  isShortColumn: boolean[];
  colCount: number;
}

function stripMarkdownForWidthMeasure(cell: string): string {
  return (cell || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chuẩn hóa bảng Markdown trước khi render:
 * - Đồng bộ số cột colCount = max(headers.length, ...rows.map(r => r.length))
 * - Pad/cắt đủ colCount ô cho cả headers lẫn mọi hàng dữ liệu
 */
export function normalizeMarkdownTable(
  headers: string[] = [],
  rows: string[][] = []
): NormalizedMarkdownTable {
  const safeHeaders = Array.isArray(headers) ? headers.map((h) => String(h ?? '').trim()) : [];
  const safeRows = Array.isArray(rows)
    ? rows
        .filter((r) => Array.isArray(r))
        .map((r) => r.map((c) => String(c ?? '').trim()))
    : [];

  const maxRowCols = safeRows.reduce((max, r) => Math.max(max, r.length), 0);
  const colCount = Math.max(safeHeaders.length, maxRowCols);

  if (colCount === 0) {
    return { headers: [], rows: [], colCount: 0 };
  }

  const normalizedHeaders: string[] = [];
  for (let c = 0; c < colCount; c++) {
    normalizedHeaders.push(safeHeaders[c] ?? '');
  }

  const normalizedRows: string[][] = safeRows.map((row) => {
    const out: string[] = [];
    for (let c = 0; c < colCount; c++) {
      out.push(row[c] ?? '');
    }
    return out;
  });

  return {
    headers: normalizedHeaders,
    rows: normalizedRows,
    colCount,
  };
}

/**
 * Tính tỷ lệ % chiều rộng thông minh cho từng cột (tổng luôn chính xác 100%)
 * và mảng nativeWidths cố định dùng chung giữa header & các hàng trên Native.
 * - Cột văn bản ngắn (avgLen <= 12 & maxLen <= 18, VD: Cổ phiếu, Mã, STT, Năm, P/E) giữ tỷ lệ gọn (15%–24% khi ghép cùng cột mô tả dài, minWidth 84px).
 * - Các cột mô tả dài (Ưu điểm, Nhược điểm, Phân tích) chia đều phần chiều rộng còn lại.
 */
export function computeTableColumnWidths(
  headers: string[] = [],
  rows: string[][] = []
): ComputedTableColumnWidths {
  const normalized = normalizeMarkdownTable(headers, rows);
  const { colCount } = normalized;

  if (colCount === 0) {
    return { percentages: [], nativeWidths: [], isShortColumn: [], colCount: 0 };
  }
  if (colCount === 1) {
    return { percentages: [100], nativeWidths: [280], isShortColumn: [false], colCount: 1 };
  }

  const colStats = Array.from({ length: colCount }, (_, c) => {
    const lengths: number[] = [];
    const headerLen = stripMarkdownForWidthMeasure(normalized.headers[c]).length;
    if (headerLen > 0) lengths.push(headerLen);
    for (const row of normalized.rows) {
      const cellLen = stripMarkdownForWidthMeasure(row[c]).length;
      if (cellLen > 0) lengths.push(cellLen);
    }
    const maxLen = lengths.length > 0 ? Math.max(...lengths) : 1;
    const avgLen =
      lengths.length > 0 ? lengths.reduce((sum, v) => sum + v, 0) / lengths.length : 1;
    const isShort = avgLen <= 12 && maxLen <= 18;
    const weight = Math.max(2, Math.sqrt(Math.max(1, avgLen)) + 0.35 * Math.sqrt(Math.max(1, maxLen)));
    return { avgLen, maxLen, isShort, weight };
  });

  const shortIndices = colStats.map((s, idx) => (s.isShort ? idx : -1)).filter((i) => i >= 0);
  const longIndices = colStats.map((s, idx) => (!s.isShort ? idx : -1)).filter((i) => i >= 0);

  const rawPct: number[] = new Array(colCount).fill(0);

  if (shortIndices.length > 0 && longIndices.length > 0) {
    // Mix of short columns + long description columns
    const maxTotalShortPct = Math.min(52, shortIndices.length * 22);
    const desiredShorts = shortIndices.map((idx) =>
      Math.max(15, Math.min(22, Math.round(14 + colStats[idx].avgLen * 0.8)))
    );
    const desiredSum = desiredShorts.reduce((a, b) => a + b, 0);
    const scale = desiredSum > maxTotalShortPct ? maxTotalShortPct / desiredSum : 1;

    let assignedShortTotal = 0;
    shortIndices.forEach((colIdx, pos) => {
      const pct = Math.max(12, Math.round(desiredShorts[pos] * scale));
      rawPct[colIdx] = pct;
      assignedShortTotal += pct;
    });

    const remainingForLong = Math.max(longIndices.length * 15, 100 - assignedShortTotal);
    const longWeightSum = longIndices.reduce((sum, idx) => sum + colStats[idx].weight, 0) || 1;
    longIndices.forEach((colIdx) => {
      rawPct[colIdx] = Math.max(
        15,
        Math.round((colStats[colIdx].weight / longWeightSum) * remainingForLong)
      );
    });
  } else {
    // All columns are similar length (all short or all long)
    const totalWeight = colStats.reduce((sum, s) => sum + s.weight, 0) || colCount;
    const minShare = Math.max(10, Math.floor(60 / colCount));
    const maxShare = Math.min(60, Math.ceil(160 / colCount));
    colStats.forEach((s, idx) => {
      rawPct[idx] = Math.max(
        minShare,
        Math.min(maxShare, Math.round((s.weight / totalWeight) * 100))
      );
    });
  }

  // Exact normalization to sum === 100
  const percentages = rawPct.map((v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : Math.floor(100 / colCount)));
  const currentSum = percentages.reduce((a, b) => a + b, 0);
  if (currentSum !== 100) {
    // Adjust the widest column (preferring a long column if available)
    const adjustPool = longIndices.length > 0 ? longIndices : percentages.map((_, i) => i);
    let widestIdx = adjustPool[0];
    for (const idx of adjustPool) {
      if (percentages[idx] > percentages[widestIdx]) {
        widestIdx = idx;
      }
    }
    percentages[widestIdx] = Math.max(10, percentages[widestIdx] + (100 - currentSum));
  }

  const nativeWidths = colStats.map((s) =>
    s.isShort
      ? Math.max(84, Math.min(124, Math.round(s.maxLen * 9 + 28)))
      : Math.max(150, Math.min(260, Math.round(s.avgLen * 6.5 + 42)))
  );

  return {
    percentages,
    nativeWidths,
    isShortColumn: colStats.map((s) => s.isShort),
    colCount,
  };
}

/**
 * Component Bảng Biểu Dữ Liệu chuẩn Markdown kèm Nút Copy Bảng (TSV)
 * - Web / macOS WKWebView: Semantic HTML <table> / <colgroup> / <thead> / <tbody> thẳng cột 100%, không cắt mép trái/phải
 * - Native: Dùng chung mảng nativeWidths theo chỉ số cột cho header & mọi dòng
 */
interface TableViewProps {
  headers: string[];
  rows: string[][];
  theme: ThemeColors;
  renderInline?: (text: string) => React.ReactNode;
  compact?: boolean;
}

const TableView: React.FC<TableViewProps> = ({ headers, rows, theme, renderInline, compact = false }) => {
  const [copied, setCopied] = useState(false);

  const normalized = normalizeMarkdownTable(headers, rows);
  const { percentages, nativeWidths, isShortColumn, colCount } = computeTableColumnWidths(
    normalized.headers,
    normalized.rows
  );

  const handleCopyTable = async () => {
    // Chép dưới dạng TSV (Tab Separated Values) chuẩn để dán sang Excel / Google Sheets / Notion
    const tsvLines = [
      normalized.headers.join('\t'),
      ...normalized.rows.map((r) => r.join('\t')),
    ].join('\n');

    const ok = await copyToClipboard(tsvLines);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (colCount === 0) return null;

  const isDark = theme.mode === 'dark';
  const outerBorderColor = isDark ? '#2A2A2E' : '#E5E7EB';
  const gridBorderColor = isDark ? '#26262A' : '#ECEEF0';
  const topBarBg = isDark ? '#18181B' : '#FAFAFB';
  const headerBg = isDark ? '#1E1E22' : '#F7F8FA';
  const rowBgEven = isDark ? '#141416' : '#FFFFFF';
  const rowBgOdd = isDark ? '#18181C' : '#FCFCFD';
  const headerTextColor = isDark ? '#F4F4F5' : '#111113';
  const cellTextColor = isDark ? '#E4E4E7' : '#18181B';
  const copyBtnBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(17, 17, 19, 0.05)';
  const copyBtnText = isDark ? '#A1A1AA' : '#52525B';

  const cellPadding = compact ? '8px 10px' : '10px 12px';
  const cellFontSize = compact ? 12.5 : 13.5;

  return (
    <View style={[styles.tableWrapper, { borderColor: outerBorderColor, backgroundColor: rowBgEven }]}>
      {/* Header bar nhỏ chứa nhãn Bảng và Nút Copy */}
      <View
        style={[
          styles.tableTopBar,
          {
            backgroundColor: topBarBg,
            borderBottomColor: outerBorderColor,
          },
        ]}
      >
        <Text style={[styles.tableLabel, { color: theme.textMuted }]}>BẢNG DỮ LIỆU</Text>
        <Pressable
          style={({ pressed }) => [
            styles.copyTableBtn,
            { backgroundColor: copyBtnBg },
            pressed && { opacity: 0.75 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
          onPress={handleCopyTable}
          hitSlop={6}
        >
          <Text
            style={[
              styles.copyTableText,
              { color: copied ? '#10B981' : copyBtnText },
              copied && { fontWeight: '700' },
            ]}
          >
            {copied ? '✓ Đã chép bảng' : '📋 Copy bảng'}
          </Text>
        </Pressable>
      </View>

      {Platform.OS === 'web' ? (
        <div
          style={{
            width: '100%',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            boxSizing: 'border-box',
            display: 'block',
            textAlign: 'left',
          }}
        >
          <table
            style={{
              width: '100%',
              minWidth: colCount >= 5 ? `${colCount * 130}px` : '100%',
              borderCollapse: 'collapse',
              tableLayout: colCount <= 4 ? 'fixed' : 'auto',
              margin: 0,
              boxSizing: 'border-box',
            }}
          >
            {colCount <= 4 && (
              <colgroup>
                {percentages.map((pct, cIdx) => (
                  <col
                    key={`col-${cIdx}`}
                    style={{
                      width: `${pct}%`,
                      minWidth: isShortColumn[cIdx] ? '84px' : undefined,
                    }}
                  />
                ))}
              </colgroup>
            )}
            <thead>
              <tr style={{ backgroundColor: headerBg }}>
                {normalized.headers.map((header, hIdx) => {
                  const isLastCol = hIdx === colCount - 1;
                  return (
                    <th
                      key={`th-${hIdx}`}
                      style={{
                        padding: cellPadding,
                        textAlign: 'left',
                        verticalAlign: 'top',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        lineHeight: 1.5,
                        boxSizing: 'border-box',
                        fontSize: `${cellFontSize}px`,
                        fontWeight: 700,
                        color: headerTextColor,
                        minWidth: isShortColumn[hIdx] ? '84px' : undefined,
                        borderRight: isLastCol ? 'none' : `1px solid ${gridBorderColor}`,
                        borderBottom: `1px solid ${gridBorderColor}`,
                      }}
                    >
                      <Text
                        style={[
                          styles.tableHeaderText,
                          compact && { fontSize: 12.5 },
                          { color: headerTextColor, textAlign: 'left' },
                        ]}
                      >
                        {renderInline ? renderInline(header || '—') : (header || '—')}
                      </Text>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {normalized.rows.map((row, rIdx) => {
                const isLastRow = rIdx === normalized.rows.length - 1;
                const rowBg = rIdx % 2 === 0 ? rowBgEven : rowBgOdd;
                return (
                  <tr key={`tr-${rIdx}`} style={{ backgroundColor: rowBg }}>
                    {row.map((cell, cIdx) => {
                      const isLastCol = cIdx === colCount - 1;
                      return (
                        <td
                          key={`td-${rIdx}-${cIdx}`}
                          style={{
                            padding: cellPadding,
                            textAlign: 'left',
                            verticalAlign: 'top',
                            whiteSpace: 'normal',
                            wordBreak: 'break-word',
                            overflowWrap: 'anywhere',
                            lineHeight: 1.5,
                            boxSizing: 'border-box',
                            fontSize: `${cellFontSize}px`,
                            color: cellTextColor,
                            minWidth: isShortColumn[cIdx] ? '84px' : undefined,
                            borderRight: isLastCol ? 'none' : `1px solid ${gridBorderColor}`,
                            borderBottom: isLastRow ? 'none' : `1px solid ${gridBorderColor}`,
                          }}
                        >
                          <Text
                            style={[
                              styles.tableCellText,
                              compact && { fontSize: 12.5, lineHeight: 19 },
                              { color: cellTextColor, textAlign: 'left' },
                            ]}
                          >
                            {renderInline ? renderInline(cell || '—') : (cell || '—')}
                          </Text>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Native fallback: dùng chung mảng nativeWidths cố định theo chỉ số cột */
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={true}
          style={styles.tableScrollView}
          contentContainerStyle={styles.tableNativeScrollContent}
        >
          <View style={styles.tableGrid}>
            {/* Header row */}
            <View style={[styles.tableRow, { backgroundColor: headerBg, borderTopWidth: 0 }]}>
              {normalized.headers.map((header, hIdx) => {
                const isLastCol = hIdx === colCount - 1;
                return (
                  <View
                    key={`th-${hIdx}`}
                    style={[
                      styles.tableHeaderCell,
                      {
                        width: nativeWidths[hIdx],
                        borderRightWidth: isLastCol ? 0 : 1,
                        borderRightColor: gridBorderColor,
                      },
                      compact && { paddingHorizontal: 10, paddingVertical: 8 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tableHeaderText,
                        compact && { fontSize: 12.5 },
                        { color: headerTextColor, flexShrink: 1, flexWrap: 'wrap', textAlign: 'left' },
                      ]}
                    >
                      {renderInline ? renderInline(header || '—') : (header || '—')}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Data rows */}
            {normalized.rows.map((row, rIdx) => {
              const rowBg = rIdx % 2 === 0 ? rowBgEven : rowBgOdd;
              return (
                <View
                  key={`tr-${rIdx}`}
                  style={[styles.tableRow, { backgroundColor: rowBg, borderTopColor: gridBorderColor }]}
                >
                  {row.map((cell, cIdx) => {
                    const isLastCol = cIdx === colCount - 1;
                    return (
                      <View
                        key={`td-${rIdx}-${cIdx}`}
                        style={[
                          styles.tableCell,
                          {
                            width: nativeWidths[cIdx],
                            borderRightWidth: isLastCol ? 0 : 1,
                            borderRightColor: gridBorderColor,
                          },
                          compact && { paddingHorizontal: 10, paddingVertical: 8 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tableCellText,
                            compact && { fontSize: 12.5, lineHeight: 19 },
                            { color: cellTextColor, flexShrink: 1, flexWrap: 'wrap', textAlign: 'left' },
                          ]}
                        >
                          {renderInline ? renderInline(cell || '—') : (cell || '—')}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
};

/**
 * Component Khối Công thức Toán học Khoa học ($$...$$)
 */
interface MathBlockViewProps {
  formula: string;
  theme: ThemeColors;
}

const MathBlockView: React.FC<MathBlockViewProps> = ({ formula, theme }) => {
  const isDark = theme.mode === 'dark';
  const unicodeFormula = convertLatexToUnicode(formula);

  return (
    <View
      style={[
        styles.mathBlockWrapper,
        {
          backgroundColor: isDark ? 'rgba(99, 102, 241, 0.12)' : 'rgba(99, 102, 241, 0.06)',
          borderColor: isDark ? 'rgba(99, 102, 241, 0.3)' : 'rgba(99, 102, 241, 0.2)',
        },
      ]}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mathScrollContent}>
        <Text style={[styles.mathBlockText, { color: isDark ? '#E0E7FF' : '#3730A3' }]}>
          {unicodeFormula}
        </Text>
      </ScrollView>
    </View>
  );
};

/**
 * Resolves accessible link text color based on bubble owner (`isUser`) and theme mode.
 * User bubble uses blue background (#2563EB), so links MUST render in crisp white (#FFFFFF)
 * instead of #2563EB (blue-on-blue invisible).
 */
export function resolveChatLinkColor(isUser: boolean, themeMode: 'dark' | 'light'): string {
  if (isUser) {
    return '#FFFFFF';
  }
  return themeMode === 'dark' ? '#60A5FA' : '#2563EB';
}

/**
 * Component Render Rich Markdown Toàn Diện cho Tomorrow
 */
interface RichMarkdownViewProps {
  content: string;
  theme: ThemeColors;
  defaultTextColor?: string;
  onOpenUrl?: (url: string) => void;
  compact?: boolean;
  isUser?: boolean;
  onOpenCodeInLab?: (language: SandboxLanguage, code: string) => void;
  onFixCodeWithJarvis?: (debugPrompt: string) => void;
  onAnalyzeCodeComplexity?: (language: string, code: string) => void;
  onSaveFormulaLatex?: (latex: string) => void;
}

export const RichMarkdownView: React.FC<RichMarkdownViewProps> = ({
  content,
  theme,
  defaultTextColor,
  onOpenUrl,
  compact = false,
  isUser = false,
  onOpenCodeInLab,
  onFixCodeWithJarvis,
  onAnalyzeCodeComplexity,
  onSaveFormulaLatex,
}) => {
  const textColor = defaultTextColor || (theme.mode === 'dark' ? theme.textAI : theme.textUser);
  const isDark = theme.mode === 'dark';
  const linkColor = resolveChatLinkColor(isUser, theme.mode);
  const inlineCodeBg = isUser
    ? 'rgba(255, 255, 255, 0.18)'
    : isDark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(0, 0, 0, 0.07)';
  const inlineCodeColor = isUser ? '#FFFFFF' : isDark ? '#F472B6' : '#DB2777';

  const handleOpenUrl = (url?: string) => {
    if (!url) return;
    if (onOpenUrl) {
      onOpenUrl(url);
      return;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch((err) => console.warn('Không thể mở URL:', err));
    }
  };

  const renderInline = (text: string) => {
    const tokens = parseInlineMarkdown(text);
    return tokens.map((token, idx) => {
      if (token.type === 'bold') {
        return (
          <Text key={`b-${idx}`} style={{ fontWeight: '700' }}>
            {token.text}
          </Text>
        );
      }
      if (token.type === 'italic') {
        return (
          <Text key={`i-${idx}`} style={{ fontStyle: 'italic' }}>
            {token.text}
          </Text>
        );
      }
      if (token.type === 'code') {
        return (
          <Text
            key={`c-${idx}`}
            style={[
              styles.inlineCode,
              compact && { fontSize: 12.5 },
              {
                backgroundColor: inlineCodeBg,
                color: inlineCodeColor,
              },
            ]}
          >
            {token.text}
          </Text>
        );
      }
      if (token.type === 'math') {
        return (
          <MathFormulaView
            key={`m-${idx}`}
            latex={token.text}
            displayMode={false}
            theme={theme}
            compact={compact}
            textColor={textColor}
          />
        );
      }
      if (token.type === 'link') {
        return (
          <Text
            key={`l-${idx}`}
            style={[
              {
                color: linkColor,
                textDecorationLine: 'underline',
                fontWeight: isUser ? '500' : '600',
                fontSize: compact ? 14.5 : 16,
                flexShrink: 1,
              },
              Platform.OS === 'web' &&
                ({
                  cursor: 'pointer',
                  wordBreak: 'break-word',
                  overflowWrap: 'anywhere',
                  ...(isUser
                    ? {
                        textDecorationColor: 'rgba(255, 255, 255, 0.75)',
                        transition: 'opacity 140ms ease',
                      }
                    : {}),
                } as any),
            ]}
            onPress={() => handleOpenUrl(token.url || token.text)}
          >
            {token.text}
          </Text>
        );
      }
      return <Text key={`t-${idx}`} style={compact ? { fontSize: 14.5, lineHeight: 22, fontWeight: '500' } : undefined}>{token.text}</Text>;
    });
  };

  const blocks = parseMarkdownBlocks(content);

  return (
    <View style={styles.richContainer}>
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <CodeBlockView
              key={`block-code-${bIdx}`}
              language={block.language}
              code={block.code}
              lineCount={block.lineCount}
              theme={theme}
              compact={compact}
              onOpenCodeInLab={onOpenCodeInLab}
              onFixCodeWithJarvis={onFixCodeWithJarvis}
              onAnalyzeCodeComplexity={onAnalyzeCodeComplexity}
            />
          );
        }

        if (block.type === 'table') {
          return (
            <TableView
              key={`block-table-${bIdx}`}
              headers={block.headers}
              rows={block.rows}
              theme={theme}
              renderInline={renderInline}
              compact={compact}
            />
          );
        }

        if (block.type === 'math') {
          return (
            <MathFormulaView
              key={`block-math-${bIdx}`}
              latex={block.formula}
              displayMode
              theme={theme}
              compact={compact}
              onSaveToLab={!isUser ? onSaveFormulaLatex : undefined}
            />
          );
        }

        if (block.type === 'heading') {
          const headingStyles = [
            styles.headingBase,
            block.level === 1 && (compact ? { fontSize: 17, lineHeight: 24, marginVertical: 4 } : styles.h1),
            block.level === 2 && (compact ? { fontSize: 15.5, lineHeight: 22, marginVertical: 3 } : styles.h2),
            block.level === 3 && (compact ? { fontSize: 14.5, lineHeight: 21, marginVertical: 2 } : styles.h3),
            block.level >= 4 && (compact ? { fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 2, fontWeight: '700' as const } : { fontSize: 14.5, lineHeight: 21, marginTop: 8, marginBottom: 4, fontWeight: '700' as const }),
            { color: textColor },
          ];
          return (
            <Text key={`block-heading-${bIdx}`} style={headingStyles}>
              {renderInline(block.text)}
            </Text>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <View
              key={`block-quote-${bIdx}`}
              style={[
                styles.blockquoteWrapper,
                compact && { paddingHorizontal: 9, paddingVertical: 5, marginVertical: 4 },
                {
                  borderLeftColor: '#3B82F6',
                  backgroundColor: isDark ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.05)',
                },
              ]}
            >
              <Text style={[styles.blockquoteText, compact && { fontSize: 14, lineHeight: 21 }, { color: textColor }]}>
                {renderInline(block.text)}
              </Text>
            </View>
          );
        }

        if (block.type === 'bullet_list') {
          return (
            <View key={`block-blist-${bIdx}`} style={[styles.listWrapper, compact && { marginVertical: 2 }]}>
              {block.items.map((item, itemIdx) => (
                <View key={`bli-${itemIdx}`} style={styles.listItemRow}>
                  <Text style={[styles.bulletDot, { color: linkColor }]}>•</Text>
                  <Text style={[styles.listItemText, compact && { fontSize: 14.5, lineHeight: 22 }, { color: textColor }]}>
                    {renderInline(item)}
                  </Text>
                </View>
              ))}
            </View>
          );
        }

        if (block.type === 'numbered_list') {
          return (
            <View key={`block-nlist-${bIdx}`} style={[styles.listWrapper, compact && { marginVertical: 2 }]}>
              {block.items.map((item, itemIdx) => (
                <View key={`nli-${itemIdx}`} style={styles.listItemRow}>
                  <Text style={[styles.numberPrefix, compact && { fontSize: 13.5, lineHeight: 22 }, { color: linkColor }]}>
                    {item.num}.
                  </Text>
                  <Text style={[styles.listItemText, compact && { fontSize: 14.5, lineHeight: 22 }, { color: textColor }]}>
                    {renderInline(item.text)}
                  </Text>
                </View>
              ))}
            </View>
          );
        }

        // Paragraph mặc định
        return (
          <Text
            key={`block-para-${bIdx}`}
            style={[
              styles.paragraph,
              compact && { fontSize: 14.5, lineHeight: 22, marginVertical: 2 },
              { color: textColor },
            ]}
          >
            {renderInline(block.text)}
          </Text>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  richContainer: {
    width: '100%',
  },
  paragraph: {
    fontSize: 16,
    lineHeight: 25,
    fontWeight: '500',
    letterSpacing: -0.1,
    marginVertical: 3,
    flexShrink: 1,
    ...(Platform.OS === 'web'
      ? ({
          wordBreak: 'break-word',
          overflowWrap: 'anywhere',
        } as any)
      : {}),
    fontFamily:
      Platform.OS === 'web'
        ? "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif"
        : undefined,
  },
  inlineCode: {
    fontFamily:
      Platform.OS === 'web'
        ? "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"
        : undefined,
    fontSize: 13.5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
    fontWeight: '500',
  },
  inlineMath: {
    fontFamily:
      Platform.OS === 'web'
        ? "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"
        : undefined,
    fontSize: 14.5,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  headingBase: {
    fontFamily:
      Platform.OS === 'web'
        ? "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif"
        : undefined,
    letterSpacing: -0.3,
  },
  h1: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 4,
  },
  h2: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: '700',
    marginTop: 7,
    marginBottom: 3,
  },
  h3: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
    marginTop: 6,
    marginBottom: 2,
  },
  blockquoteWrapper: {
    borderLeftWidth: 3.5,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginVertical: 6,
  },
  blockquoteText: {
    fontSize: 15,
    lineHeight: 23,
    fontWeight: '500',
    fontStyle: 'italic',
  },
  listWrapper: {
    marginVertical: 4,
  },
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 2,
  },
  bulletDot: {
    fontSize: 16,
    lineHeight: 25,
    width: 16,
    textAlign: 'center',
    marginRight: 6,
  },
  numberPrefix: {
    fontSize: 15,
    lineHeight: 25,
    fontWeight: '700',
    minWidth: 20,
    marginRight: 6,
  },
  listItemText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 25,
    fontWeight: '500',
  },
  codeBlockWrapper: {
    backgroundColor: '#0D1117',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#30363D',
    marginVertical: 6,
    overflow: 'hidden',
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box' } as any) : {}),
  },
  codeHeader: {
    backgroundColor: '#161B22',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#30363D',
    minWidth: 0,
    width: '100%',
    ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box' } as any) : {}),
  },
  macOsControls: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    marginRight: 8,
    gap: 6,
  },
  macDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    flexShrink: 0,
  },
  codeLangText: {
    color: '#8B949E',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginLeft: 6,
    flex: 1,
    minWidth: 0,
  },
  codeHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  runCodeBtn: {
    flexShrink: 0,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  runCodeBtnActive: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  runCodeText: {
    color: '#F4F4F5',
    fontSize: 11.5,
    fontWeight: '600',
  },
  copyCodeBtn: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  copyCodeText: {
    color: '#C9D1D9',
    fontSize: 11.5,
    fontWeight: '500',
  },
  codeScrollView: {
    width: '100%',
  },
  codeScrollContent: {
    paddingVertical: 10,
  },
  codeContainer: {
    flexDirection: 'row',
    paddingHorizontal: 10,
  },
  lineNumbersCol: {
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: '#30363D',
    alignItems: 'flex-end',
    minWidth: 28,
  },
  lineNumberText: {
    color: '#6E7681',
    fontFamily:
      Platform.OS === 'web'
        ? "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"
        : undefined,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'right',
  },
  codeLinesCol: {
    paddingLeft: 12,
    paddingRight: 16,
  },
  codeLineText: {
    fontFamily:
      Platform.OS === 'web'
        ? "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"
        : undefined,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#E6EDF3',
    ...(Platform.OS === 'web' ? ({ whiteSpace: 'pre' } as any) : {}),
  },
  tableWrapper: {
    borderRadius: 8,
    borderWidth: 1,
    marginVertical: 8,
    overflow: 'hidden',
    width: '100%',
  },
  tableTopBar: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  tableLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  copyTableBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  copyTableText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  tableScrollView: {
    width: '100%',
  },
  tableNativeScrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
  },
  tableGrid: {
    minWidth: '100%',
    alignItems: 'flex-start',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: 1,
  },
  tableHeaderCell: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRightWidth: 1,
    minWidth: 84,
    justifyContent: 'flex-start',
  },
  tableHeaderText: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  tableCell: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRightWidth: 1,
    minWidth: 84,
    justifyContent: 'flex-start',
  },
  tableCellText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  mathBlockWrapper: {
    borderLeftWidth: 3.5,
    borderLeftColor: '#6366F1',
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mathScrollContent: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  mathBlockText: {
    fontSize: 16.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    textAlign: 'center',
    fontFamily:
      Platform.OS === 'web'
        ? "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"
        : undefined,
  },
});
