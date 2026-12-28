// services/visionInspectorRouter.ts — Tomorrow v4.43 (Day 47 — Phase 4 Vision Lab)
// Ultra-fast (< 2ms, 0 AI tokens) Specialized Vision Inspector Router
// - Strict exclusion guard: 0ms bypass for non-image turns, COMPANION_MIRROR, STOP_SIGNAL, PING, emotional metaphors
// - Preserves Day 46 TEXT_FIRST_TOKEN_SAVER for clear CODE_ERROR_SCREENSHOT & DATA_TABLE_DOCUMENT (OCR >= 72%)
// - Forces HYBRID_OCR_PLUS_VISION (never strips raw/ROI image) whenever specialized visual inspection triggers

import { isCasualEmotionalChitChat } from './personaRouter';
import type { VisionClassificationResult, VisionSubDomain } from './visionClassifierService';
import type { InspectorMode } from './visionInspectorService';

export type InspectorForcedOption = 'AUTO' | InspectorMode;

export interface VisionInspectorOcrPrepass {
  cleanText?: string;
  confidence?: number; // 0..100
  classification?: Partial<VisionClassificationResult> | null;
}

export interface RouteVisionInspectorInput {
  userText: string;
  hasImage: boolean;
  ocrPrepass?: VisionInspectorOcrPrepass | null;
  forcedInspectorMode?: InspectorForcedOption;
  personaMode?: string;
  intentMode?: string;
}

export interface RouteVisionInspectorResult {
  shouldRun: boolean;
  mode?: InspectorMode;
  confidence: number; // 0..1
  expertDomain?: VisionSubDomain;
  routingPolicyLock?: 'HYBRID_OCR_PLUS_VISION';
  statusLabel?: string;
  isExplicitCommand?: boolean;
  reason: string;
}

const MODE_DOMAIN_MAP: Record<InspectorMode, VisionSubDomain> = {
  CIRCUIT_BREADBOARD: 'STEM_ELECTRONICS',
  FINANCE_CHART: 'FINANCE_QUANT',
  MECHANICS_DIAGRAM: 'STEM_PHYSICS_MECHANICS',
};

const MODE_STATUS_LABELS: Record<InspectorMode, string> = {
  CIRCUIT_BREADBOARD: '⚡ Vision Inspector • Đang soi mạch & linh kiện...',
  FINANCE_CHART: '📈 Vision Inspector • Đang soi biểu đồ kỹ thuật...',
  MECHANICS_DIAGRAM: '📐 Vision Inspector • Đang soi sơ đồ cơ học...',
};

function foldVietnamese(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

const EMOTIONAL_METAPHOR_REGEX =
  /(?:mach\s+cam\s+xuc|bieu\s+do\s+tam\s+trang|do\s+thi\s+cam\s+xuc|tan\s+vo|dut\s+gay\s+cam\s+xuc|tut\s+doc\s+tinh\s+than|can\s+kiet\s+tam\s+ly|ap\s+luc\s+cuoc\s+song|buon\s+qua|met\s+moi\s+qua|chan\s+nan\s+qua)/i;

const CIRCUIT_USER_KEYWORDS =
  /\b(?:breadboard|noi day|cam day|mach dien|linh kien|chap mach|ngan mach|khong sang|arduino|esp32|esp8266|stm32|dien tro|tu dien|diode|led|ic\s*\d*|schematic|kicad|proteus|vcc|gnd|gpio|jumper|bo mach|mach led|phan cuc|chan cam|lm7805|l298n|ne555)\b/i;

const CIRCUIT_OCR_KEYWORDS =
  /\b(?:esp32|esp8266|arduino|stm32|vcc|vdd|gnd|gpio\d*|led|r\d+\s*[=:]?\s*\d+|220\s*(?:ω|ohm)|10k|1k|3\.3v|5v|12v|breadboard|lm7805|l298n|ne555|dht11|dht22|hc-?sr04|sda|scl|tx|rx|schematic)\b/i;

const FINANCE_USER_KEYWORDS =
  /\b(?:bieu do nen|bieu do|chung khoan|co phieu|crypto|bitcoin|tradingview|fireant|ma20|ma50|ma200|ema\d*|rsi|macd|bollinger|ho tro|khang cu|breakout|volume|nen nhat|candlestick|vnindex|vn-?index|vn30|chart|khung 1d|khung 4h|khung 1h|phan tich ky thuat|dao chieu|diem mua|diem ban)\b/i;

const FINANCE_OCR_KEYWORDS =
  /\b(?:ma20|ma50|ma200|ema\d*|sma\d*|rsi(?:\(\d+\))?|macd|boll|bollinger|vwap|tradingview|fireant|vnindex|vn-?index|vn30|fpt\.vn|vcb\.vn|hpg\.vn|btcusdt|ethusdt|xauusd|15m|1h|4h|1d|1w|ohlc|vol(?:ume)?)\b/i;

const MECHANICS_USER_KEYWORDS =
  /\b(?:gian do luc|fbd|free body|mat phang nghieng|rong roc|lo xo|momen|moment|goi tua|dam|can bang luc|do thi v-t|do thi x-t|do thi a-t|do thi p-v|quy dao|nem xien|nem ngang|dao dong dieu hoa|he vat|ma sat|phan tich luc|vector luc|co hoc)\b/i;

const MECHANICS_OCR_KEYWORDS =
  /\b(?:fbd|free\s*body|m\s*=\s*\d+|v0\s*=\s*\d+|g\s*=\s*(?:9\.8|10)|mu\s*=\s*0\.\d+|μ\s*=\s*0\.\d+|alpha\s*=\s*\d+|theta\s*=\s*\d+|f_?ms|f_?k|m\/s\^?2|m\/s²|n\/m|kn\.?m|nm\b|ox\b|oy\b|v\(t\)|x\(t\)|a\(t\))\b/i;

function parseExplicitInspectorSlashCommand(
  userText: string
): { mode?: InspectorMode; matched: boolean } {
  const trimmed = (userText || '').trim();
  if (/^\/circuit-check(?:\s|$)/i.test(trimmed)) {
    return { matched: true, mode: 'CIRCUIT_BREADBOARD' };
  }
  if (/^\/chart-check(?:\s|$)/i.test(trimmed)) {
    return { matched: true, mode: 'FINANCE_CHART' };
  }
  if (/^\/fbd(?:\s|$)/i.test(trimmed)) {
    return { matched: true, mode: 'MECHANICS_DIAGRAM' };
  }
  if (/^\/(?:inspect|soi)(?:\s|$)/i.test(trimmed)) {
    const restFolded = foldVietnamese(trimmed.replace(/^\/(?:inspect|soi)\s*/i, ''));
    if (/\b(?:mach|circuit|breadboard|led|esp32|arduino)\b/.test(restFolded)) {
      return { matched: true, mode: 'CIRCUIT_BREADBOARD' };
    }
    if (/\b(?:chart|bieu do|nen|chung khoan|crypto|co phieu)\b/.test(restFolded)) {
      return { matched: true, mode: 'FINANCE_CHART' };
    }
    if (/\b(?:fbd|co hoc|luc|mat phang|do thi)\b/.test(restFolded)) {
      return { matched: true, mode: 'MECHANICS_DIAGRAM' };
    }
    return { matched: true };
  }
  return { matched: false };
}

function countKeywordHits(text: string, regexes: RegExp[]): number {
  let hits = 0;
  for (const rx of regexes) {
    if (rx.test(text)) hits++;
  }
  return hits;
}

const CIRCUIT_GRANULAR_PATTERNS: RegExp[] = [
  /\bbreadboard\b/i,
  /\b(?:arduino|esp32|esp8266|stm32|nodemcu)\b/i,
  /\b(?:led|diode|transistor|mosfet|ne555|lm7805|l298n)\b/i,
  /\b(?:dien tro|resistor|r\d+\s*[=:]?\s*\d+|\d+\s*(?:k?ω|ohm))\b/i,
  /\b(?:vcc|vdd|gnd|gpio\d*|3\.3v|5v|12v)\b/i,
  /\b(?:noi day|cam day|mach dien|linh kien|chap mach|khong sang|schematic|kicad|proteus)\b/i,
];

const FINANCE_GRANULAR_PATTERNS: RegExp[] = [
  /\b(?:bieu do nen|candlestick|nen nhat|tradingview|fireant)\b/i,
  /\b(?:ma20|ma50|ma200|ema\d*|sma\d*|bollinger|vwap)\b/i,
  /\b(?:rsi(?:\(\d+\))?|macd)\b/i,
  /\b(?:ho tro|khang cu|breakout|phan tich ky thuat|volume|khoi luong)\b/i,
  /\b(?:chung khoan|co phieu|crypto|bitcoin|vnindex|vn-?index|vn30|fpt\.vn|vcb\.vn|hpg\.vn|btcusdt|ethusdt|xauusd)\b/i,
  /\b(?:15m|30m|1h|4h|1d|1w)\b/i,
];

const MECHANICS_GRANULAR_PATTERNS: RegExp[] = [
  /\b(?:gian do luc|fbd|free body|phan tich luc|vector luc)\b/i,
  /\b(?:mat phang nghieng|rong roc|lo xo|ma sat)\b/i,
  /\b(?:momen|moment|goi tua|dam|can bang vat ran|can bang luc)\b/i,
  /\b(?:do thi v-t|do thi x-t|do thi a-t|do thi p-v|v\(t\)|x\(t\)|a\(t\)|nem xien|quy dao|dao dong dieu hoa)\b/i,
  /\b(?:m\s*=\s*\d+|v0\s*=\s*\d+|g\s*=\s*(?:9\.8|10)|mu\s*=\s*0\.\d+|μ\s*=\s*0\.\d+|goc\s*\d+\s*do|alpha\s*=\s*\d+)\b/i,
];

/**
 * Routes an image turn into Day 47 Specialized Vision Inspector when appropriate,
 * while strictly protecting casual/emotional chat and Day 46 TEXT_FIRST_TOKEN_SAVER.
 */
export function routeVisionInspector(
  input: RouteVisionInspectorInput
): RouteVisionInspectorResult {
  const {
    userText = '',
    hasImage,
    ocrPrepass,
    forcedInspectorMode = 'AUTO',
    personaMode,
    intentMode,
  } = input;

  // 1. Absolute Exclusion Guard: No image -> never run
  if (!hasImage) {
    return {
      shouldRun: false,
      confidence: 0,
      reason: 'NO_IMAGE',
    };
  }

  // 2. Absolute Exclusion Guard: STOP_SIGNAL, PING, COMPANION_MIRROR
  const upperIntent = (intentMode || '').toUpperCase();
  if (
    upperIntent === 'STOP_SIGNAL' ||
    upperIntent === 'PING' ||
    personaMode === 'COMPANION_MIRROR'
  ) {
    return {
      shouldRun: false,
      confidence: 0,
      reason: 'COMPANION_OR_STOP_GUARD',
    };
  }

  const foldedPrompt = foldVietnamese(userText);
  const ocrClean = (ocrPrepass?.cleanText || '').trim();
  const foldedOcr = foldVietnamese(ocrClean);
  const ocrConfidence = Number(ocrPrepass?.confidence ?? 0);
  const ocrCategory = ocrPrepass?.classification?.category;

  const isForced =
    forcedInspectorMode === 'CIRCUIT_BREADBOARD' ||
    forcedInspectorMode === 'FINANCE_CHART' ||
    forcedInspectorMode === 'MECHANICS_DIAGRAM';

  const slashCmd = parseExplicitInspectorSlashCommand(userText);

  // 3. Explicit user forced mode (from PromptBox chip or VisionInspectorModal)
  if (isForced) {
    return {
      shouldRun: true,
      mode: forcedInspectorMode,
      confidence: 0.98,
      expertDomain: MODE_DOMAIN_MAP[forcedInspectorMode],
      routingPolicyLock: 'HYBRID_OCR_PLUS_VISION',
      statusLabel: MODE_STATUS_LABELS[forcedInspectorMode],
      isExplicitCommand: true,
      reason: 'FORCED_INSPECTOR_MODE',
    };
  }

  // 4. Emotional metaphor / casual chit-chat guard (when no technical OCR signals & no explicit slash command)
  const hasTechnicalOcrCue =
    CIRCUIT_OCR_KEYWORDS.test(ocrClean) ||
    FINANCE_OCR_KEYWORDS.test(ocrClean) ||
    MECHANICS_OCR_KEYWORDS.test(ocrClean);

  if (
    !slashCmd.matched &&
    !hasTechnicalOcrCue &&
    (EMOTIONAL_METAPHOR_REGEX.test(foldedPrompt) || isCasualEmotionalChitChat(userText))
  ) {
    return {
      shouldRun: false,
      confidence: 0,
      reason: 'EMOTIONAL_METAPHOR_OR_CASUAL_GUARD',
    };
  }

  const userHasExplicitDomainKeyword =
    CIRCUIT_USER_KEYWORDS.test(foldedPrompt) ||
    FINANCE_USER_KEYWORDS.test(foldedPrompt) ||
    MECHANICS_USER_KEYWORDS.test(foldedPrompt);

  // 5. Preserve Day 46 TEXT_FIRST_TOKEN_SAVER for clear CODE_ERROR_SCREENSHOT & DATA_TABLE_DOCUMENT
  if (
    !slashCmd.matched &&
    !userHasExplicitDomainKeyword &&
    (ocrCategory === 'CODE_ERROR_SCREENSHOT' || ocrCategory === 'DATA_TABLE_DOCUMENT') &&
    ocrConfidence >= 72
  ) {
    return {
      shouldRun: false,
      confidence: 0,
      reason: 'PRESERVE_DAY46_TOKEN_SAVER',
    };
  }

  // 6. Explicit slash command with specific mode
  if (slashCmd.matched && slashCmd.mode) {
    return {
      shouldRun: true,
      mode: slashCmd.mode,
      confidence: 0.96,
      expertDomain: MODE_DOMAIN_MAP[slashCmd.mode],
      routingPolicyLock: 'HYBRID_OCR_PLUS_VISION',
      statusLabel: MODE_STATUS_LABELS[slashCmd.mode],
      isExplicitCommand: true,
      reason: 'EXPLICIT_SLASH_COMMAND',
    };
  }

  // 7. Score all 3 domains from userText + ocrClean + Day 46 classification
  const combinedFolded = `${foldedPrompt}\n${foldedOcr}`;
  const combinedRaw = `${userText}\n${ocrClean}`;

  let circuitScore =
    countKeywordHits(combinedFolded, CIRCUIT_GRANULAR_PATTERNS) * 1.4 +
    (CIRCUIT_USER_KEYWORDS.test(foldedPrompt) ? 1.8 : 0) +
    (CIRCUIT_OCR_KEYWORDS.test(ocrClean) ? 1.5 : 0);

  let financeScore =
    countKeywordHits(combinedFolded, FINANCE_GRANULAR_PATTERNS) * 1.4 +
    (FINANCE_USER_KEYWORDS.test(foldedPrompt) ? 1.8 : 0) +
    (FINANCE_OCR_KEYWORDS.test(ocrClean) ? 1.6 : 0);

  let mechanicsScore =
    countKeywordHits(combinedFolded, MECHANICS_GRANULAR_PATTERNS) * 1.4 +
    (MECHANICS_USER_KEYWORDS.test(foldedPrompt) ? 1.8 : 0) +
    (MECHANICS_OCR_KEYWORDS.test(combinedRaw) ? 1.5 : 0);

  // Boost when Day 46 classified it as CHART_DIAGRAM_GRAPH
  if (ocrCategory === 'CHART_DIAGRAM_GRAPH') {
    if (circuitScore > 0) circuitScore += 1.0;
    if (financeScore > 0) financeScore += 1.0;
    if (mechanicsScore > 0) mechanicsScore += 1.0;
    const subDom = ocrPrepass?.classification?.suggestedSubDomain;
    if (subDom === 'STEM_ELECTRONICS') circuitScore += 1.5;
    if (subDom === 'FINANCE_QUANT') financeScore += 1.5;
    if (subDom === 'STEM_PHYSICS_MECHANICS') mechanicsScore += 1.5;
  }

  const candidates: Array<{ mode: InspectorMode; score: number }> = [
    { mode: 'CIRCUIT_BREADBOARD', score: circuitScore },
    { mode: 'FINANCE_CHART', score: financeScore },
    { mode: 'MECHANICS_DIAGRAM', score: mechanicsScore },
  ];
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];
  const second = candidates[1];

  // If generic `/inspect` or `/soi` was used, pick top scoring or fallback to CIRCUIT_BREADBOARD
  if (slashCmd.matched) {
    const pickedMode: InspectorMode = top.score > 0 ? top.mode : 'CIRCUIT_BREADBOARD';
    return {
      shouldRun: true,
      mode: pickedMode,
      confidence: Number(Math.min(0.95, 0.72 + top.score * 0.04).toFixed(2)),
      expertDomain: MODE_DOMAIN_MAP[pickedMode],
      routingPolicyLock: 'HYBRID_OCR_PLUS_VISION',
      statusLabel: MODE_STATUS_LABELS[pickedMode],
      isExplicitCommand: true,
      reason: 'EXPLICIT_GENERIC_INSPECT_COMMAND',
    };
  }

  // Require high-confidence threshold (>= 2.8) for automatic activation
  if (top.score >= 2.8) {
    const margin = Math.max(0, top.score - second.score);
    const conf = Number(
      Math.min(0.97, 0.68 + Math.min(0.22, top.score * 0.03) + Math.min(0.07, margin * 0.03)).toFixed(2)
    );
    return {
      shouldRun: true,
      mode: top.mode,
      confidence: conf,
      expertDomain: MODE_DOMAIN_MAP[top.mode],
      routingPolicyLock: 'HYBRID_OCR_PLUS_VISION',
      statusLabel: MODE_STATUS_LABELS[top.mode],
      isExplicitCommand: false,
      reason: `AUTO_DETECT_${top.mode}`,
    };
  }

  return {
    shouldRun: false,
    confidence: 0,
    reason: 'BELOW_THRESHOLD',
  };
}
