// services/visionOcrRouter.ts — Tomorrow v4.42 (Day 46 — Phase 4 Vision Lab)
// Bridges 6-Category Smart Image Classifier, Lazy Single-Worker Tesseract.js OCR,
// Local PII Masker, Token-Saving Hybrid Routing Policy, Quota Shield, and AI Service.
// - 0ms cost on non-image turns (COMPANION_MIRROR, STOP_SIGNAL, PING, Phase 1-3 commands)
// - Explicit 0-token `/ocr` command (`/ocr`, `/ocr vi`, `/ocr en`, `/ocr raw`)
// - PII-safe `[VISION_OCR_PREEXTRACT: ...]` context tag <= 1600 chars
// - Storage-safe `VisionOcrMessageMeta` <= 1200 bytes (NEVER duplicates base64 image)

import {
  classifyVisionImage,
  decideVisionRoutingPolicy,
  detectDenseMathOrDiagramReference,
  extractVisualHeuristicsFromDataUrl,
  type VisionClassificationResult,
  type VisionImageCategory,
  type VisionRoutingMode,
  type VisionSubDomain,
  type VisionUserForcedMode,
  type VisualHeuristics,
} from './visionClassifierService';
import {
  DEFAULT_OCR_LANGUAGES,
  runLocalOcr,
  setOcrRuntimeAdapterForTest,
  configureOcrRamPolicyForTest,
  getOcrMemoryTelemetry,
  terminateOcrWorker,
  notifyOcrVisibilityChange,
  cleanOcrText,
  preprocessImageForOcr,
  type LocalOcrResult,
  type TesseractRuntimeAdapter,
  type OcrRamPolicy,
  type OcrMemoryTelemetry,
} from './tesseractOcrService';

export {
  runLocalOcr,
  setOcrRuntimeAdapterForTest,
  configureOcrRamPolicyForTest,
  getOcrMemoryTelemetry,
  terminateOcrWorker,
  notifyOcrVisibilityChange,
  cleanOcrText,
  preprocessImageForOcr,
  type TesseractRuntimeAdapter,
  type OcrRamPolicy,
  type OcrMemoryTelemetry,
};
import {
  DEFAULT_PII_PRIVACY_SETTINGS,
  maskSensitiveData,
  type PiiMaskResult,
  type PiiPrivacySettings,
} from './piiMaskerService';
import { recordVisionTokensSaved } from './quotaShield';

export interface VisionOcrMessageMeta {
  category: VisionImageCategory;
  categoryLabelVi: string;
  routingMode: VisionRoutingMode;
  confidence: number; // 0..100
  charCount: number;
  estimatedTokensSaved: number;
  piiMaskedCount: number;
  durationMs: number;
  previewText: string; // <= 600 chars, PII-masked, 0 base64
  subDomain: VisionSubDomain;
  inverted?: boolean;
  isZeroTokenCommand?: boolean;
  canResendWithImage?: boolean;
  originalUserPrompt?: string; // <= 180 chars for 1-tap resend with image
}

export interface SlashOcrCommandMatch {
  matched: true;
  isStandaloneZeroToken: boolean;
  languages: string;
  rawMode: boolean;
  followUpQuestion: string;
}

export interface VisionOcrPipelineOptions {
  userText: string;
  imageDataUrl?: string | null;
  fileName?: string;
  heuristicsOverride?: Partial<VisualHeuristics> | null;
  userForcedMode?: VisionUserForcedMode;
  languagesOverride?: string;
  invertOverride?: boolean;
  privacySettings?: Partial<PiiPrivacySettings>;
  tokenMap?: Record<string, string>;
  signal?: AbortSignal;
  onProgress?: (percent: number, stageLabel: string) => void;
  recordQuota?: boolean;
}

export interface VisionOcrPipelineResult {
  matched: true;
  isZeroTokenSlashOcr: boolean;
  slashMatch: SlashOcrCommandMatch | null;
  heuristics: VisualHeuristics;
  classification: VisionClassificationResult;
  ocrResult: LocalOcrResult;
  routingMode: VisionRoutingMode;
  shouldIncludeRawImage: boolean;
  estimatedTokensSaved: number;
  needsLowConfidenceCrossCheck: boolean;
  maskedOcrText: string;
  piiResult: PiiMaskResult;
  contextTag: string; // <= 1600 chars
  compactMeta: VisionOcrMessageMeta; // <= 1200 bytes
  directReplyText?: string; // populated when isZeroTokenSlashOcr === true
}

export const MAX_VISION_OCR_CONTEXT_TAG_CHARS = 1600;
export const MAX_VISION_OCR_META_BYTES = 1200;
export const MAX_VISION_OCR_PREVIEW_CHARS = 600;

/**
 * Parses explicit `/ocr` slash commands without colliding with any Phase 1–3 commands.
 * - `/ocr`, `/ocr vi`, `/ocr en`, `/ocr raw` -> standalone 0-token local OCR
 * - `/ocr <question>` -> runs OCR pipeline and passes clean text + follow-up question to AI
 */
export function parseSlashOcrCommand(userText: string): SlashOcrCommandMatch | null {
  const trimmed = (userText || '').trim();
  if (!/^\/ocr(?:\s|$)/i.test(trimmed)) {
    return null;
  }

  const rest = trimmed.replace(/^\/ocr\s*/i, '').trim();
  if (!rest) {
    return {
      matched: true,
      isStandaloneZeroToken: true,
      languages: DEFAULT_OCR_LANGUAGES,
      rawMode: false,
      followUpQuestion: '',
    };
  }

  const lowerRest = rest.toLowerCase();
  if (lowerRest === 'vi' || lowerRest === 'vie' || lowerRest === 'vie+eng') {
    return {
      matched: true,
      isStandaloneZeroToken: true,
      languages: 'vie+eng',
      rawMode: false,
      followUpQuestion: '',
    };
  }
  if (lowerRest === 'en' || lowerRest === 'eng') {
    return {
      matched: true,
      isStandaloneZeroToken: true,
      languages: 'eng',
      rawMode: false,
      followUpQuestion: '',
    };
  }
  if (lowerRest === 'raw') {
    return {
      matched: true,
      isStandaloneZeroToken: true,
      languages: DEFAULT_OCR_LANGUAGES,
      rawMode: true,
      followUpQuestion: '',
    };
  }

  // Support `/ocr vi <question>` or `/ocr en <question>`
  const langPrefixMatch = rest.match(/^(vi|vie|en|eng|raw)\s+(.+)$/i);
  if (langPrefixMatch) {
    const flag = langPrefixMatch[1].toLowerCase();
    const followUp = langPrefixMatch[2].trim();
    return {
      matched: true,
      isStandaloneZeroToken: false,
      languages: flag === 'en' || flag === 'eng' ? 'eng' : DEFAULT_OCR_LANGUAGES,
      rawMode: flag === 'raw',
      followUpQuestion: followUp,
    };
  }

  return {
    matched: true,
    isStandaloneZeroToken: false,
    languages: DEFAULT_OCR_LANGUAGES,
    rawMode: false,
    followUpQuestion: rest,
  };
}

/**
 * Checks if a turn should be completely immune to Day 46 Vision OCR (0ms cost).
 * Every non-image message (COMPANION_MIRROR, STOP_SIGNAL, PING, Phase 1-3 commands) returns false.
 */
export function shouldRunVisionOcrPipeline(
  imageDataUrl?: string | null
): boolean {
  return Boolean(imageDataUrl && typeof imageDataUrl === 'string' && imageDataUrl.trim().length > 20);
}

/**
 * Builds the bounded `[VISION_OCR_PREEXTRACT: ...]` tag (strictly <= 1600 chars)
 * for injection into PRIMARY_EVIDENCE inside composeBoundedSystemContext (<= 4800 chars).
 */
export function buildVisionOcrContextTag(params: {
  category: VisionImageCategory;
  routingMode: VisionRoutingMode;
  confidence: number;
  subDomain: VisionSubDomain;
  maskedText: string;
  needsLowConfidenceCrossCheck?: boolean;
  maxChars?: number;
}): string {
  const maxChars = Math.min(
    MAX_VISION_OCR_CONTEXT_TAG_CHARS,
    Math.max(240, params.maxChars ?? MAX_VISION_OCR_CONTEXT_TAG_CHARS)
  );
  const confInt = Math.max(0, Math.min(100, Math.round(params.confidence || 0)));
  const crossCheckSuffix =
    params.needsLowConfidenceCrossCheck && params.routingMode === 'HYBRID_OCR_PLUS_VISION'
      ? ' | NOTE="OCR_LOW_CONF: Đối chiếu lại trực tiếp từ ảnh gốc, không tin mù chữ OCR."'
      : '';

  const header = `[VISION_OCR_PREEXTRACT: CAT=${params.category} | MODE=${params.routingMode} | CONF=${confInt}% | DOMAIN=${params.subDomain}${crossCheckSuffix} | TEXT="`;
  const footer = '"]';
  const availableForText = Math.max(40, maxChars - header.length - footer.length);

  const sanitizedText = (params.maskedText || '')
    .replace(/"/g, "'")
    .replace(/\r\n/g, '\n')
    .trim();

  const clippedText =
    sanitizedText.length <= availableForText
      ? sanitizedText
      : `${sanitizedText.slice(0, Math.max(10, availableForText - 3)).trim()}...`;

  const tag = `${header}${clippedText}${footer}`;
  return tag.length <= maxChars ? tag : tag.slice(0, maxChars);
}

function getUtf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return Buffer.byteLength(str, 'utf8');
}

/**
 * Builds compact storage-safe metadata for CHAT_SESSIONS_V2:
 * - Strictly <= 1200 bytes UTF-8 JSON
 * - NEVER stores base64 / data:image URIs
 * - previewText <= 600 chars (already PII-masked)
 */
export function buildCompactVisionOcrMeta(params: {
  category: VisionImageCategory;
  categoryLabelVi: string;
  routingMode: VisionRoutingMode;
  confidence: number;
  charCount: number;
  estimatedTokensSaved: number;
  piiMaskedCount: number;
  durationMs: number;
  previewText: string;
  subDomain: VisionSubDomain;
  inverted?: boolean;
  isZeroTokenCommand?: boolean;
  originalUserPrompt?: string;
}): VisionOcrMessageMeta {
  // Scrub any accidental data:image base64 strings just in case
  const safePreviewRaw = (params.previewText || '')
    .replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g, '[IMAGE_OMITTED]')
    .trim();
  let previewLimit = MAX_VISION_OCR_PREVIEW_CHARS;
  const safePromptRaw = (params.originalUserPrompt || '')
    .replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g, '')
    .trim()
    .slice(0, 140);

  const makeMeta = (limit: number, promptLimit: number): VisionOcrMessageMeta => ({
    category: params.category,
    categoryLabelVi: params.categoryLabelVi,
    routingMode: params.routingMode,
    confidence: Math.max(0, Math.min(100, Math.round(params.confidence || 0))),
    charCount: Math.max(0, Math.round(params.charCount || 0)),
    estimatedTokensSaved: Math.max(0, Math.round(params.estimatedTokensSaved || 0)),
    piiMaskedCount: Math.max(0, Math.round(params.piiMaskedCount || 0)),
    durationMs: Math.max(0, Math.round(params.durationMs || 0)),
    previewText:
      safePreviewRaw.length <= limit
        ? safePreviewRaw
        : `${safePreviewRaw.slice(0, Math.max(10, limit - 3)).trim()}...`,
    subDomain: params.subDomain,
    inverted: Boolean(params.inverted),
    isZeroTokenCommand: Boolean(params.isZeroTokenCommand),
    canResendWithImage: params.routingMode === 'TEXT_FIRST_TOKEN_SAVER',
    ...(safePromptRaw && promptLimit > 0
      ? { originalUserPrompt: safePromptRaw.slice(0, promptLimit) }
      : {}),
  });

  let promptLimit = 140;
  let meta = makeMeta(previewLimit, promptLimit);
  while (getUtf8ByteLength(JSON.stringify(meta)) > MAX_VISION_OCR_META_BYTES && previewLimit > 40) {
    previewLimit = Math.max(40, previewLimit - 60);
    if (previewLimit < 240) promptLimit = 60;
    meta = makeMeta(previewLimit, promptLimit);
  }
  if (getUtf8ByteLength(JSON.stringify(meta)) > MAX_VISION_OCR_META_BYTES) {
    meta = makeMeta(40, 0);
  }
  return meta;
}

/**
 * Formats a clean 0-token Markdown reply for standalone `/ocr` commands.
 */
export function buildZeroTokenSlashOcrReply(params: {
  classification: VisionClassificationResult;
  ocrResult: LocalOcrResult;
  maskedText: string;
  piiMaskedCount: number;
  rawMode?: boolean;
}): string {
  const { classification, ocrResult, maskedText, piiMaskedCount, rawMode } = params;
  if (!ocrResult.ok || !maskedText) {
    return `Chưa đọc được chữ rõ ràng bằng OCR cục bộ (${ocrResult.fallbackReason || 'không phát hiện văn bản'}). Bạn có thể gửi trực tiếp ảnh kèm câu hỏi để J.A.R.V.I.S. phân tích bằng Vision gốc.`;
  }

  if (rawMode) {
    return maskedText;
  }

  const headerLine = `**Vision OCR cục bộ (0-token)** — ${classification.categoryLabelVi} • Độ tin cậy **${ocrResult.confidence}%** • ${ocrResult.durationMs}ms${piiMaskedCount > 0 ? ` • Đã che ${piiMaskedCount} mục PII` : ''}`;

  if (classification.category === 'CODE_ERROR_SCREENSHOT') {
    return `${headerLine}\n\n\`\`\`\n${maskedText}\n\`\`\``;
  }

  return `${headerLine}\n\n${maskedText}`;
}

/**
 * Full Day 46 Local Vision OCR Pipeline:
 * 1. Immediate 0ms bypass if no image attached.
 * 2. Phase A Visual Classification + dark-mode inversion check.
 * 3. Single-Worker Tesseract.js Local OCR (with progress & AbortSignal).
 * 4. Phase B Classification refined with extracted OCR text.
 * 5. Mandatory PII Masking via `maskSensitiveData` (piiMaskerService).
 * 6. Accuracy-first Vision Routing Policy + Quota token savings tracking.
 */
export async function runVisionOcrPipeline(
  options: VisionOcrPipelineOptions
): Promise<VisionOcrPipelineResult | null> {
  const {
    userText,
    imageDataUrl,
    fileName,
    heuristicsOverride,
    userForcedMode = 'AUTO',
    languagesOverride,
    invertOverride,
    privacySettings,
    tokenMap,
    signal,
    onProgress,
    recordQuota = true,
  } = options;

  // Absolute 0ms immunity for non-image turns
  if (!shouldRunVisionOcrPipeline(imageDataUrl)) {
    return null;
  }

  const slashMatch = parseSlashOcrCommand(userText);
  const effectivePrompt = slashMatch ? slashMatch.followUpQuestion : userText;
  const languages = languagesOverride || slashMatch?.languages || DEFAULT_OCR_LANGUAGES;

  // Phase A: Visual Heuristics + Pre-OCR classification
  onProgress?.(2, '👁️ Vision OCR đang phân tích ảnh... (2%)');
  const extractedHeuristics = heuristicsOverride
    ? { ...(await extractVisualHeuristicsFromDataUrl(imageDataUrl!)), ...heuristicsOverride }
    : await extractVisualHeuristicsFromDataUrl(imageDataUrl!);

  const phaseA = classifyVisionImage({
    heuristics: extractedHeuristics,
    userPrompt: effectivePrompt,
    fileName,
  });

  const shouldInvert =
    typeof invertOverride === 'boolean' ? invertOverride : phaseA.shouldInvertForOcr;

  // Step 2: Run single-worker Tesseract.js local OCR
  const ocrResult = await runLocalOcr(imageDataUrl!, {
    languages,
    shouldInvert,
    signal,
    onProgress: (pct, stage) => {
      onProgress?.(pct, `👁️ Vision OCR đang đọc ảnh... (${Math.round(pct)}%) — ${stage}`);
    },
  });

  // Phase B: Refine classification with actual OCR text & confidence
  const classification = classifyVisionImage({
    heuristics: extractedHeuristics,
    userPrompt: effectivePrompt,
    fileName,
    ocrText: ocrResult.ok ? ocrResult.text : '',
    ocrConfidence: ocrResult.ok ? ocrResult.confidence : 0,
  });

  // Step 3: Mandatory PII Masking before any context tag or cloud upload
  const effectivePrivacy: PiiPrivacySettings = {
    ...DEFAULT_PII_PRIVACY_SETTINGS,
    ...(privacySettings || {}),
    enabled: privacySettings?.enabled !== undefined ? privacySettings.enabled : true,
  };
  const piiResult = maskSensitiveData(
    ocrResult.ok ? ocrResult.text : '',
    effectivePrivacy,
    tokenMap
  );
  const maskedOcrText = piiResult.maskedText;

  // Step 4: Routing policy decision
  const hasDenseMathSymbols = detectDenseMathOrDiagramReference(maskedOcrText, effectivePrompt);
  const policy = decideVisionRoutingPolicy({
    classification,
    ocrConfidence: ocrResult.ok ? ocrResult.confidence : 0,
    cleanTextLength: maskedOcrText.length,
    hasDenseMathSymbols,
    userForcedMode: slashMatch?.isStandaloneZeroToken ? 'OCR_ONLY' : userForcedMode,
    ocrText: maskedOcrText,
    userPrompt: effectivePrompt,
    imageWidth: extractedHeuristics.width,
    imageHeight: extractedHeuristics.height,
    ocrOk: ocrResult.ok,
  });

  const isZeroTokenSlashOcr = Boolean(slashMatch?.isStandaloneZeroToken);
  const effectiveTokensSaved = isZeroTokenSlashOcr
    ? Math.max(policy.estimatedTokensSaved, ocrResult.ok ? 650 : 0)
    : policy.estimatedTokensSaved;

  // Record token savings into TOMORROW_QUOTA_STATS_V1 (0 new AsyncStorage keys)
  if (recordQuota && effectiveTokensSaved > 0) {
    try {
      await recordVisionTokensSaved(effectiveTokensSaved);
    } catch {
      // ignore storage errors
    }
  }

  const contextTag =
    ocrResult.ok && maskedOcrText.length > 0
      ? buildVisionOcrContextTag({
          category: classification.category,
          routingMode: policy.routingMode,
          confidence: ocrResult.confidence,
          subDomain: classification.suggestedSubDomain,
          maskedText: maskedOcrText,
          needsLowConfidenceCrossCheck: policy.needsLowConfidenceCrossCheck,
        })
      : '';

  const compactMeta = buildCompactVisionOcrMeta({
    category: classification.category,
    categoryLabelVi: classification.categoryLabelVi,
    routingMode: isZeroTokenSlashOcr ? 'TEXT_FIRST_TOKEN_SAVER' : policy.routingMode,
    confidence: ocrResult.ok ? ocrResult.confidence : 0,
    charCount: maskedOcrText.length,
    estimatedTokensSaved: effectiveTokensSaved,
    piiMaskedCount: piiResult.totalMasked,
    durationMs: ocrResult.durationMs,
    previewText: maskedOcrText,
    subDomain: classification.suggestedSubDomain,
    inverted: ocrResult.inverted,
    isZeroTokenCommand: isZeroTokenSlashOcr,
    originalUserPrompt: effectivePrompt || 'Hãy phân tích nội dung trong ảnh này giúp mình',
  });

  const directReplyText = isZeroTokenSlashOcr
    ? buildZeroTokenSlashOcrReply({
        classification,
        ocrResult,
        maskedText: maskedOcrText,
        piiMaskedCount: piiResult.totalMasked,
        rawMode: slashMatch?.rawMode,
      })
    : undefined;

  return {
    matched: true,
    isZeroTokenSlashOcr,
    slashMatch,
    heuristics: extractedHeuristics,
    classification,
    ocrResult,
    routingMode: isZeroTokenSlashOcr ? 'TEXT_FIRST_TOKEN_SAVER' : policy.routingMode,
    shouldIncludeRawImage: isZeroTokenSlashOcr ? false : policy.shouldIncludeRawImage,
    estimatedTokensSaved: effectiveTokensSaved,
    needsLowConfidenceCrossCheck: policy.needsLowConfidenceCrossCheck,
    maskedOcrText,
    piiResult,
    contextTag,
    compactMeta,
    directReplyText,
  };
}
