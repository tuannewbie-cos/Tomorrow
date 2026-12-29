// services/screenCopilotRouter.ts — Tomorrow v4.44 (Day 48 — Phase 4 Vision Lab)
// Zero-Collision Screen Co-Pilot Intent Router (< 2ms, 0 AI tokens)
// + Context Packer ([SCREEN_COPILOT_CONTEXT] <= 950 chars)
// + Storage-Safe Compact Metadata (ScreenCopilotCompactMeta <= 1200 bytes UTF-8, 0 base64)
// + Bridge with Day 46 Vision OCR & Day 47 Specialized Vision Inspector.

import { isCasualEmotionalChitChat } from './personaRouter';
import type { VisionSubDomain } from './visionClassifierService';
import {
  SCREEN_WORKSPACE_LABELS_VI,
  detectWorkspaceAppContext,
  sanitizeWindowLabel,
  scanTextForSecretLeaks,
  type ScreenCaptureMethod,
  type ScreenWorkspaceDetection,
  type ScreenWorkspaceKind,
} from './screenCopilotService';

export type ScreenCopilotRoutingMode =
  | 'TEXT_FIRST_TOKEN_SAVER'
  | 'HYBRID_OCR_PLUS_VISION'
  | 'VISION_ONLY_FALLBACK';

export type ScreenCopilotUserSendMode =
  | 'AUTO'
  | 'HYBRID_OCR_PLUS_VISION'
  | 'TEXT_FIRST_TOKEN_SAVER';

export interface ScreenCopilotCompactMeta {
  workspace: ScreenWorkspaceKind;
  captureMethod: ScreenCaptureMethod;
  windowLabel?: string; // <= 64 chars
  resolutionLabel: string; // e.g. "1440×900"
  roiApplied: boolean;
  redactionCount: number;
  secretAlertMasked: boolean;
  routingMode: ScreenCopilotRoutingMode;
  estimatedTokensSaved: number;
  frameDeltaPct?: number;
  suggestedQuickActions: Array<{
    id: string;
    label: string; // <= 40 chars
    prompt: string; // <= 140 chars
  }>;
}

export interface ScreenCopilotIntentOptions {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
}

export interface ScreenCopilotIntentResult {
  action: 'OPEN_CAPTURE_MODAL';
  prefilledPrompt: string;
  preferredWorkspaceHint?: ScreenWorkspaceKind;
}

export interface ScreenCopilotContextInput {
  workspace: ScreenWorkspaceKind;
  captureMethod: ScreenCaptureMethod;
  windowLabel?: string;
  width?: number;
  height?: number;
  roiApplied?: boolean;
  redactionCount?: number;
  ocrText?: string;
  ocrConfidence?: number; // 0..100
  ocrOk?: boolean;
  hasChartOrDiagram?: boolean;
  recommendInspectorBridge?: boolean;
  userPrompt?: string;
  preferredSendMode?: ScreenCopilotUserSendMode;
  frameDeltaPct?: number;
  secretAlertMaskedOverride?: boolean;
}

export interface ScreenCopilotContextOutput {
  routingMode: ScreenCopilotRoutingMode;
  shouldIncludeRawImage: boolean;
  estimatedTokensSaved: number;
  secretAlertMasked: boolean;
  detectedSecretKinds: string[];
  maskedOcrText: string;
  suggestedSubDomain: VisionSubDomain;
  shouldBridgeVisionInspector: boolean;
  contextTag: string; // strictly <= 950 chars
  compactMeta: ScreenCopilotCompactMeta; // strictly <= 1200 bytes UTF-8, 0 base64
}

export const MAX_SCREEN_COPILOT_CONTEXT_CHARS = 950;
export const MAX_SCREEN_COPILOT_META_BYTES = 1200;

function foldVietnamese(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function getUtf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return Buffer.byteLength(str, 'utf8');
}

function stripBase64DataUrls(str: string): string {
  return (str || '').replace(
    /data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi,
    '[IMAGE_OMITTED]'
  );
}

// Strict exclusion list for casual / fatigue / emotional mentions of "màn hình"
const SCREEN_CASUAL_EMOTIONAL_GUARD =
  /(?:nhin\s+man\s+hinh\s+ca\s+ngay|moi\s+mat\s+qua|dau\s+mat\s+qua|nay\s+code\s+met|code\s+met\s+ghe|met\s+moi\s+qua|buon\s+ngu\s+qua|chan\s+qua|ap\s+luc\s+qua|kiet\s+suc|burnout|stress\s+qua|khong\s+muon\s+lam\s+gi|nhin\s+may\s+tinh\s+ca\s+ngay)/i;

// Dedicated finance / budget / quant phrases that must NEVER be hijacked unless explicit slash command
const FINANCE_BUDGET_GUARD =
  /\b(?:lai\s+kep|tinh\s+npv|tinh\s+irr|tinh\s+dcf|chi\s+\d+k|an\s+trua\s+\d+k|han\s+muc\s+chi\s+tieu|bao\s+cao\s+tai\s+chinh|phan\s+tich\s+bctc|ngan\s+sach\s+sinh\s+vien)\b/i;

// Explicit Screen Co-Pilot slash commands
const SCREEN_SLASH_REGEX = /^\/(?:screen|copilot|capture)(?:\s+([\s\S]*))?$/i;

// Explicit natural language screen-capture triggers
const SCREEN_NL_TRIGGER_PATTERNS: RegExp[] = [
  /\b(?:chup\s+man\s+hinh|chup\s+cua\s+so(?:\s+hien\s+tai|\s+vs\s*code|\s+kicad|\s+excel|\s+slide|\s+dang\s+mo)?)\b/i,
  /\b(?:mo|bat)\s+screen\s*co-?pilot\b/i,
  /\bscreen\s*co-?pilot\b/i,
  /\b(?:xem|soi|nhin)\s+cua\s+so\s+dang\s+lam\s+viec\b/i,
  /\b(?:chia\s+se|share)\s+(?:cua\s+so|man\s+hinh)(?:\s+(?:vs\s*code|kicad|excel|slide|terminal|code|mach|bang\s+tinh))?\b/i,
];

function inferWorkspaceHint(text: string): ScreenWorkspaceKind | undefined {
  const folded = foldVietnamese(text);
  if (/\b(?:vs\s*code|visual\s*studio|cursor|xcode|terminal|iterm|ide|code|build|stack\s*trace|bug)\b/.test(folded)) {
    return 'IDE_CODE';
  }
  if (/\b(?:kicad|easyeda|proteus|ltspice|mach|pcb|schematic|breadboard|esp32|stm32|arduino)\b/.test(folded)) {
    return 'EDA_CAD_CIRCUIT';
  }
  if (/\b(?:excel|google\s*sheets|sheets|numbers|bang\s+tinh|tradingview|fireant|chung\s+khoan|bieu\s+do)\b/.test(folded)) {
    return 'SPREADSHEET_FINANCE';
  }
  if (/\b(?:slide|keynote|powerpoint|bai\s+giang|pdf|notion|obsidian|chuong|dinh\s+ly)\b/.test(folded)) {
    return 'LECTURE_SLIDE_DOC';
  }
  return undefined;
}

/**
 * Ultra-fast (< 2ms, 0 AI tokens) Zero-Collision Intent Detector for Screen Co-Pilot.
 * Returns null for all emotional/STOP/PING/Phase 1–3/Day 46–47 commands.
 */
export function detectScreenCopilotIntent(
  userText: string,
  options?: ScreenCopilotIntentOptions
): ScreenCopilotIntentResult | null {
  const raw = (userText || '').trim();
  if (!raw) return null;

  // 1. Absolute persona / psychological / control guards
  const upperIntent = (options?.intentMode || '').toUpperCase();
  const upperPsych = (options?.psychState || '').toUpperCase();
  if (
    options?.personaMode === 'COMPANION_MIRROR' ||
    upperPsych === 'MASKED_SADNESS' ||
    upperIntent === 'STOP_SIGNAL' ||
    upperIntent === 'PING'
  ) {
    return null;
  }

  // 2. Explicit slash command check: ONLY /screen, /copilot, /capture may pass.
  // Every other slash command (/inspect, /physics, /plot, /chem, /ptable, /mol,
  // /pubmed, /ncbi, /gene, /bio, /dna, /ohm, /resistor, /filter, /pinout, /mcu,
  // /run, /js, /py, /sandbox, /algo, /repo, /paper, /arxiv, /s2, /scholar, /cite,
  // /cheatsheet, /formula, /saveformula, /flashcards, /quizme, /redteam, /ocr, etc.)
  // immediately returns null with 0 collision.
  if (raw.startsWith('/')) {
    const slashMatch = raw.match(SCREEN_SLASH_REGEX);
    if (!slashMatch) {
      return null;
    }
    const rest = (slashMatch[1] || '').trim();
    const workspaceHint = inferWorkspaceHint(rest);
    return {
      action: 'OPEN_CAPTURE_MODAL',
      prefilledPrompt: rest,
      ...(workspaceHint ? { preferredWorkspaceHint: workspaceHint } : {}),
    };
  }

  // 3. Casual emotional chit-chat & screen-fatigue guard
  const folded = foldVietnamese(raw);
  if (
    SCREEN_CASUAL_EMOTIONAL_GUARD.test(folded) ||
    isCasualEmotionalChitChat(raw)
  ) {
    return null;
  }

  // 4. Protect Finance / Budget / Quant queries when no explicit screen capture trigger
  if (FINANCE_BUDGET_GUARD.test(folded)) {
    return null;
  }

  // 5. Explicit natural language capture triggers
  const matchedNl = SCREEN_NL_TRIGGER_PATTERNS.some((rx) => rx.test(folded));
  if (!matchedNl) {
    return null;
  }

  const workspaceHint = inferWorkspaceHint(raw);
  // Keep user's full request as prefilledPrompt if it contains an action/question beyond just "mở screen copilot"
  const isPureOpenPhrase =
    /^(?:hay\s+|vui\s+long\s+)?(?:mo|bat)\s+screen\s*co-?pilot(?:\s+(?:giup\s+minh|di|nha|nhe))?[.!?]*$/i.test(
      folded
    );

  return {
    action: 'OPEN_CAPTURE_MODAL',
    prefilledPrompt: isPureOpenPhrase ? '' : raw,
    ...(workspaceHint ? { preferredWorkspaceHint: workspaceHint } : {}),
  };
}

/**
 * Computes conservative token savings estimate when TEXT_FIRST_TOKEN_SAVER skips image upload.
 */
function estimateVisionTokensSaved(width?: number, height?: number): number {
  const w = Math.max(320, Number(width || 1440));
  const h = Math.max(240, Number(height || 900));
  const megapixels = (w * h) / 1_000_000;
  // Typically 600..950 vision tokens saved for a 720p-1600px desktop window capture
  const est = Math.round(580 + Math.min(370, megapixels * 240));
  return Math.max(600, Math.min(950, est));
}

/**
 * Sanitizes and bounds ScreenCopilotCompactMeta strictly <= 1200 bytes UTF-8 JSON with 0 base64.
 */
export function sanitizeScreenCopilotMetaForStorage(
  raw: ScreenCopilotCompactMeta
): ScreenCopilotCompactMeta {
  const safeWindowLabel = sanitizeWindowLabel(stripBase64DataUrls(raw.windowLabel || ''));
  const safeResolution = stripBase64DataUrls(raw.resolutionLabel || '1440×900').slice(0, 24);

  const cleanActions = (raw.suggestedQuickActions || [])
    .slice(0, 3)
    .map((act, idx) => ({
      id: String(act.id || `act-${idx + 1}`).slice(0, 24),
      label: stripBase64DataUrls(String(act.label || '')).trim().slice(0, 40),
      prompt: stripBase64DataUrls(String(act.prompt || '')).trim().slice(0, 140),
    }))
    .filter((a) => a.label.length > 0 && a.prompt.length > 0);

  const buildCandidate = (
    maxActions: number,
    promptCap: number,
    labelCap: number
  ): ScreenCopilotCompactMeta => ({
    workspace: raw.workspace,
    captureMethod: raw.captureMethod,
    ...(safeWindowLabel ? { windowLabel: safeWindowLabel.slice(0, 64) } : {}),
    resolutionLabel: safeResolution,
    roiApplied: Boolean(raw.roiApplied),
    redactionCount: Math.max(0, Math.round(Number(raw.redactionCount || 0))),
    secretAlertMasked: Boolean(raw.secretAlertMasked),
    routingMode: raw.routingMode,
    estimatedTokensSaved: Math.max(0, Math.round(Number(raw.estimatedTokensSaved || 0))),
    ...(typeof raw.frameDeltaPct === 'number' && Number.isFinite(raw.frameDeltaPct)
      ? { frameDeltaPct: Number(raw.frameDeltaPct.toFixed(2)) }
      : {}),
    suggestedQuickActions: cleanActions.slice(0, maxActions).map((a) => ({
      id: a.id,
      label: a.label.slice(0, labelCap),
      prompt: a.prompt.slice(0, promptCap),
    })),
  });

  let candidate = buildCandidate(3, 140, 40);
  if (getUtf8ByteLength(JSON.stringify(candidate)) <= MAX_SCREEN_COPILOT_META_BYTES) {
    return candidate;
  }

  candidate = buildCandidate(3, 96, 36);
  if (getUtf8ByteLength(JSON.stringify(candidate)) <= MAX_SCREEN_COPILOT_META_BYTES) {
    return candidate;
  }

  candidate = buildCandidate(2, 80, 32);
  if (getUtf8ByteLength(JSON.stringify(candidate)) <= MAX_SCREEN_COPILOT_META_BYTES) {
    return candidate;
  }

  return buildCandidate(1, 64, 28);
}

/**
 * Builds the bounded `[SCREEN_COPILOT_CONTEXT: ...]` tag (strictly <= 950 chars)
 * and `ScreenCopilotCompactMeta` (strictly <= 1200 bytes UTF-8 JSON, 0 base64),
 * enforcing safe token-saving routing policies and Day 46–47 Vision pipeline coordination.
 */
export function buildScreenCopilotContext(
  input: ScreenCopilotContextInput
): ScreenCopilotContextOutput {
  const safeWindowLabel = sanitizeWindowLabel(input.windowLabel);
  const ocrRaw = stripBase64DataUrls(input.ocrText || '').trim();
  const ocrScan = scanTextForSecretLeaks(ocrRaw);
  const secretAlertMasked = Boolean(
    ocrScan.hasPotentialSecretLeak || input.secretAlertMaskedOverride
  );
  const maskedOcrText = ocrScan.maskedPreviewText.trim();
  const ocrConfidence = Math.max(0, Math.min(100, Math.round(Number(input.ocrConfidence ?? 0))));
  const ocrOk = typeof input.ocrOk === 'boolean' ? input.ocrOk : maskedOcrText.length > 0;

  const detection: ScreenWorkspaceDetection = detectWorkspaceAppContext({
    windowLabel: safeWindowLabel,
    ocrText: maskedOcrText,
    userPrompt: input.userPrompt,
  });

  const effectiveWorkspace: ScreenWorkspaceKind = input.workspace || detection.workspace;
  const recommendInspectorBridge =
    effectiveWorkspace === 'EDA_CAD_CIRCUIT' ||
    (effectiveWorkspace === 'SPREADSHEET_FINANCE' &&
      Boolean(input.recommendInspectorBridge || input.hasChartOrDiagram || detection.recommendInspectorBridge));

  const hasChartOrDiagram = Boolean(
    input.hasChartOrDiagram ||
      effectiveWorkspace === 'EDA_CAD_CIRCUIT' ||
      recommendInspectorBridge
  );

  const preferredSendMode: ScreenCopilotUserSendMode = input.preferredSendMode || 'AUTO';

  // Safe Vision Routing Policy:
  // 1) EDA_CAD_CIRCUIT, chart-heavy SPREADSHEET_FINANCE, or diagram slides ALWAYS lock HYBRID_OCR_PLUS_VISION.
  // 2) IDE_CODE with crisp text (ocrConfidence >= 78, >= 40 chars, no diagram) AND user chose TEXT_FIRST_TOKEN_SAVER
  //    allows TEXT_FIRST_TOKEN_SAVER (~600-950 vision tokens saved).
  // 3) If OCR failed/unavailable -> VISION_ONLY_FALLBACK.
  // 4) Otherwise -> HYBRID_OCR_PLUS_VISION.
  let routingMode: ScreenCopilotRoutingMode = 'HYBRID_OCR_PLUS_VISION';
  if (hasChartOrDiagram || preferredSendMode === 'HYBRID_OCR_PLUS_VISION') {
    routingMode = 'HYBRID_OCR_PLUS_VISION';
  } else if (
    effectiveWorkspace === 'IDE_CODE' &&
    preferredSendMode === 'TEXT_FIRST_TOKEN_SAVER' &&
    ocrOk &&
    ocrConfidence >= 78 &&
    maskedOcrText.length >= 40
  ) {
    routingMode = 'TEXT_FIRST_TOKEN_SAVER';
  } else if (!ocrOk || maskedOcrText.length < 12) {
    routingMode = 'VISION_ONLY_FALLBACK';
  } else {
    routingMode = 'HYBRID_OCR_PLUS_VISION';
  }

  const shouldIncludeRawImage = routingMode !== 'TEXT_FIRST_TOKEN_SAVER';
  const estimatedTokensSaved =
    routingMode === 'TEXT_FIRST_TOKEN_SAVER'
      ? estimateVisionTokensSaved(input.width, input.height)
      : 0;

  const width = Math.max(1, Math.round(Number(input.width || 1440)));
  const height = Math.max(1, Math.round(Number(input.height || 900)));
  const resolutionLabel = `${width}×${height}`;
  const roiApplied = Boolean(input.roiApplied);
  const redactionCount = Math.max(0, Math.round(Number(input.redactionCount || 0)));

  const workspaceDirectiveMap: Record<ScreenWorkspaceKind, string> = {
    IDE_CODE:
      'Chỉ rõ tên tệp/dòng/hàm bị lỗi, nguyên nhân gốc và đoạn sửa ngắn gọn chạy được ngay, không hỏi rườm rà.',
    EDA_CAD_CIRCUIT:
      'Chỉ rõ chân linh kiện/đường dây VCC-GND-GPIO, cảnh báo an toàn điện áp 3.3V/5V và giá trị R/C cần kiểm tra.',
    SPREADSHEET_FINANCE:
      'Chỉ rõ địa chỉ ô/công thức Excel chính xác hoặc nhận định số liệu/xu hướng rõ ràng theo 2 chiều.',
    LECTURE_SLIDE_DOC:
      'Tóm tắt trọng tâm từng bước dễ hiểu, chuẩn hóa công thức bằng KaTeX để lưu Sổ tay Lab.',
    GENERAL_WINDOW:
      'Phân tích thẳng trọng tâm nội dung hiển thị trên cửa sổ và đề xuất bước hành động ngắn gọn.',
  };

  const privacyFlags: string[] = [];
  if (roiApplied) privacyFlags.push('ROI_CROPPED');
  if (redactionCount > 0) privacyFlags.push(`PIXEL_REDACTED=${redactionCount}`);
  if (secretAlertMasked) privacyFlags.push('SECRET_PII_MASKED');
  if (privacyFlags.length === 0) privacyFlags.push('LOCAL_RAM_ONLY');

  const header = `[SCREEN_COPILOT_CONTEXT: WORKSPACE=${effectiveWorkspace} (${SCREEN_WORKSPACE_LABELS_VI[effectiveWorkspace]}) | METHOD=${input.captureMethod}${
    safeWindowLabel ? ` | WINDOW="${safeWindowLabel.replace(/"/g, "'")}"` : ''
  } | RES=${resolutionLabel} | PRIVACY=${privacyFlags.join(',')} | ROUTE=${routingMode} | RULE="${
    workspaceDirectiveMap[effectiveWorkspace]
  }"`;

  const footer = ']';
  let contextTag = `${header}${footer}`;

  if (maskedOcrText.length > 0) {
    const ocrPrefix = ' | OCR="';
    const ocrSuffix = '"]';
    const avail = MAX_SCREEN_COPILOT_CONTEXT_CHARS - header.length - ocrPrefix.length - ocrSuffix.length;
    if (avail > 32) {
      const cleanOneLine = maskedOcrText.replace(/"/g, "'").replace(/\s+/g, ' ').trim();
      const clipped =
        cleanOneLine.length <= avail
          ? cleanOneLine
          : `${cleanOneLine.slice(0, Math.max(10, avail - 3)).trim()}...`;
      contextTag = `${header}${ocrPrefix}${clipped}${ocrSuffix}`;
    }
  }

  if (contextTag.length > MAX_SCREEN_COPILOT_CONTEXT_CHARS) {
    contextTag = `${contextTag.slice(0, MAX_SCREEN_COPILOT_CONTEXT_CHARS - 4).trim()}...]`;
  }

  const subDomainMap: Record<ScreenWorkspaceKind, VisionSubDomain> = {
    IDE_CODE: 'STEM_CODE',
    EDA_CAD_CIRCUIT: 'STEM_ELECTRONICS',
    SPREADSHEET_FINANCE: 'FINANCE_QUANT',
    LECTURE_SLIDE_DOC: 'VISION_LAB',
    GENERAL_WINDOW: 'VISION_LAB',
  };

  // Build quick actions matching the effective workspace
  const workspaceQuickPrompts = detectWorkspaceAppContext({
    windowLabel:
      effectiveWorkspace === 'IDE_CODE'
        ? 'VS Code'
        : effectiveWorkspace === 'EDA_CAD_CIRCUIT'
        ? 'KiCad Schematic'
        : effectiveWorkspace === 'SPREADSHEET_FINANCE'
        ? 'Excel'
        : effectiveWorkspace === 'LECTURE_SLIDE_DOC'
        ? 'Keynote Slide'
        : '',
  }).quickPrompts;

  const compactMeta = sanitizeScreenCopilotMetaForStorage({
    workspace: effectiveWorkspace,
    captureMethod: input.captureMethod,
    ...(safeWindowLabel ? { windowLabel: safeWindowLabel } : {}),
    resolutionLabel,
    roiApplied,
    redactionCount,
    secretAlertMasked,
    routingMode,
    estimatedTokensSaved,
    ...(typeof input.frameDeltaPct === 'number' ? { frameDeltaPct: input.frameDeltaPct } : {}),
    suggestedQuickActions: workspaceQuickPrompts.slice(0, 3),
  });

  return {
    routingMode,
    shouldIncludeRawImage,
    estimatedTokensSaved,
    secretAlertMasked,
    detectedSecretKinds: ocrScan.detectedKinds,
    maskedOcrText,
    suggestedSubDomain: subDomainMap[effectiveWorkspace],
    shouldBridgeVisionInspector: recommendInspectorBridge,
    contextTag,
    compactMeta,
  };
}
