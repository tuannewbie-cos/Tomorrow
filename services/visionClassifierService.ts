// services/visionClassifierService.ts — Tomorrow v4.42 (Day 46 — Phase 4 Vision Lab)
// 100% Local 6-Category Smart Image Classifier & Token-Saving Routing Policy (< 10ms, 0 AI tokens)
// Identifies homework/STEM, code/error screenshots, data tables/docs, charts/diagrams,
// handwritten notes, and general photos; auto-detects dark-mode IDE/Terminal for OCR inversion;
// guarantees accuracy-first routing (never strips raw image when visual inspection is required).

export type VisionImageCategory =
  | 'HOMEWORK_MATH_STEM'      // Đề bài Toán/Lý/Hóa/Sinh/Cơ học, câu hỏi trắc nghiệm/tự luận
  | 'CODE_ERROR_SCREENSHOT'   // Ảnh IDE, VS Code, Terminal, Stack Trace, lỗi biên dịch
  | 'DATA_TABLE_DOCUMENT'     // Bảng số liệu, BCTC, trang tài liệu/slide chữ dày
  | 'CHART_DIAGRAM_GRAPH'     // Biểu đồ chứng khoán, đồ thị hàm số, sơ đồ khối, mạch điện/breadboard
  | 'HANDWRITTEN_NOTE'        // Giấy viết tay, nháp bài tập, bảng phấn
  | 'GENERAL_PHOTO';          // Ảnh chụp đời thường, phong cảnh, vật thể chung

export type VisionRoutingMode =
  | 'TEXT_FIRST_TOKEN_SAVER'  // Gửi văn bản OCR sạch (đã mask PII), bỏ qua upload ảnh thô -> tiết kiệm 60-85% token Vision
  | 'HYBRID_OCR_PLUS_VISION'  // Gửi ảnh gốc tối ưu + neo văn bản OCR (bắt buộc cho biểu đồ/sơ đồ/viết tay/công thức phức tạp/OCR mờ)
  | 'VISION_ONLY_FALLBACK';   // Fallback thẳng về luồng Vision cũ nếu OCR offline/lỗi/không có chữ

export type VisionUserForcedMode = 'AUTO' | 'OCR_ONLY' | 'INCLUDE_IMAGE';

export type VisionSubDomain =
  | 'STEM_CODE'
  | 'STEM_MATH'
  | 'STEM_PHYSICS_MECHANICS'
  | 'STEM_ELECTRONICS'
  | 'STEM_CHEM_BIO'
  | 'FINANCE_QUANT'
  | 'VISION_LAB';

export interface VisualHeuristics {
  width: number;
  height: number;
  aspectRatio: number;
  darkPixelRatio: number;        // Tỷ lệ pixel tối (nhận diện ảnh IDE/Terminal dark mode để tự đảo màu cho OCR)
  nearWhiteRatio: number;        // Tỷ lệ nền trắng giấy/tài liệu
  highContrastEdgeRatio: number; // Mật độ biên tương phản cao (chữ/bảng/đường kẻ)
  colorSaturationMean: number;   // Độ bão hòa màu trung bình (cao -> ảnh chụp/biểu đồ màu; thấp -> tài liệu/giấy đề)
  horizontalLineScore: number;   // Dấu hiệu dòng kẻ bảng / trục tọa độ
}

export interface VisionClassificationResult {
  category: VisionImageCategory;
  categoryLabelVi: string;
  confidence: number; // 0..1
  suggestedSubDomain: VisionSubDomain;
  shouldInvertForOcr: boolean;   // true nếu ảnh nền tối chữ sáng (IDE/Terminal dark mode)
  needsVisualInspection: boolean; // true nếu là biểu đồ/mạch/sơ đồ/viết tay hoặc có dấu hiệu hình vẽ
  reasons: string[];
}

export interface VisionClassificationInput {
  heuristics?: Partial<VisualHeuristics> | null;
  userPrompt?: string;
  fileName?: string;
  ocrText?: string;
  ocrConfidence?: number; // 0..100
}

export interface VisionRoutingPolicyInput {
  classification: VisionClassificationResult;
  ocrConfidence: number; // 0..100
  cleanTextLength: number;
  hasDenseMathSymbols?: boolean;
  userForcedMode?: VisionUserForcedMode;
  ocrText?: string;
  userPrompt?: string;
  imageWidth?: number;
  imageHeight?: number;
  ocrOk?: boolean;
}

export interface VisionRoutingPolicyDecision {
  routingMode: VisionRoutingMode;
  estimatedTokensSaved: number;
  shouldIncludeRawImage: boolean;
  hasDiagramOrDenseMathGuard: boolean;
  needsLowConfidenceCrossCheck: boolean;
  reason: string;
}

export const VISION_CATEGORY_LABELS_VI: Record<VisionImageCategory, string> = {
  HOMEWORK_MATH_STEM: 'Đề bài STEM',
  CODE_ERROR_SCREENSHOT: 'Code & Lỗi',
  DATA_TABLE_DOCUMENT: 'Bảng số liệu & Tài liệu',
  CHART_DIAGRAM_GRAPH: 'Biểu đồ & Sơ đồ',
  HANDWRITTEN_NOTE: 'Ghi chú viết tay',
  GENERAL_PHOTO: 'Ảnh chụp chung',
};

export const DEFAULT_VISUAL_HEURISTICS: VisualHeuristics = {
  width: 1024,
  height: 768,
  aspectRatio: 1024 / 768,
  darkPixelRatio: 0.15,
  nearWhiteRatio: 0.55,
  highContrastEdgeRatio: 0.08,
  colorSaturationMean: 0.12,
  horizontalLineScore: 0.08,
};

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function foldVietnamese(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeVisualHeuristics(raw?: Partial<VisualHeuristics> | null): VisualHeuristics {
  const width = Math.max(1, Math.round(raw?.width ?? DEFAULT_VISUAL_HEURISTICS.width));
  const height = Math.max(1, Math.round(raw?.height ?? DEFAULT_VISUAL_HEURISTICS.height));
  return {
    width,
    height,
    aspectRatio: Number((raw?.aspectRatio ?? width / height).toFixed(3)),
    darkPixelRatio: clamp(raw?.darkPixelRatio ?? DEFAULT_VISUAL_HEURISTICS.darkPixelRatio, 0, 1),
    nearWhiteRatio: clamp(raw?.nearWhiteRatio ?? DEFAULT_VISUAL_HEURISTICS.nearWhiteRatio, 0, 1),
    highContrastEdgeRatio: clamp(
      raw?.highContrastEdgeRatio ?? DEFAULT_VISUAL_HEURISTICS.highContrastEdgeRatio,
      0,
      1
    ),
    colorSaturationMean: clamp(
      raw?.colorSaturationMean ?? DEFAULT_VISUAL_HEURISTICS.colorSaturationMean,
      0,
      1
    ),
    horizontalLineScore: clamp(
      raw?.horizontalLineScore ?? DEFAULT_VISUAL_HEURISTICS.horizontalLineScore,
      0,
      1
    ),
  };
}

/**
 * Lightweight Canvas visual analyzer (<= 160x160 temp canvas, < 5ms in browser/WKWebView).
 * Safely returns DEFAULT_VISUAL_HEURISTICS on Node.js / environments without DOM Canvas.
 */
export async function extractVisualHeuristicsFromDataUrl(
  dataUrl: string
): Promise<VisualHeuristics> {
  const hasDomCanvas =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof Image !== 'undefined';

  if (!hasDomCanvas || !dataUrl || typeof dataUrl !== 'string') {
    return { ...DEFAULT_VISUAL_HEURISTICS };
  }

  return new Promise<VisualHeuristics>((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const origW = Math.max(1, img.naturalWidth || img.width || 1024);
          const origH = Math.max(1, img.naturalHeight || img.height || 768);
          const maxSample = 160;
          const scale = Math.min(1, maxSample / Math.max(origW, origH));
          const sw = Math.max(8, Math.round(origW * scale));
          const sh = Math.max(8, Math.round(origH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = sw;
          canvas.height = sh;
          const ctx = canvas.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D | null;
          if (!ctx) {
            return resolve(normalizeVisualHeuristics({ width: origW, height: origH }));
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, sw, sh);
          ctx.drawImage(img, 0, 0, sw, sh);

          const imgData = ctx.getImageData(0, 0, sw, sh).data;
          const totalPixels = sw * sh;
          const luma = new Float32Array(totalPixels);

          let darkCount = 0;
          let nearWhiteCount = 0;
          let satSum = 0;

          for (let i = 0; i < totalPixels; i++) {
            const idx = i * 4;
            const r = imgData[idx];
            const g = imgData[idx + 1];
            const b = imgData[idx + 2];
            const y = 0.299 * r + 0.587 * g + 0.114 * b;
            luma[i] = y;
            if (y < 72) darkCount++;
            if (y > 215) nearWhiteCount++;

            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
            satSum += sat;
          }

          let highContrastEdges = 0;
          let horizontalLineRows = 0;

          for (let row = 0; row < sh; row++) {
            const rowOffset = row * sw;
            let rowVerticalDiffSum = 0;
            let rowSameToneRun = 0;
            let rowMaxRun = 0;

            for (let col = 0; col < sw; col++) {
              const idx = rowOffset + col;
              const cur = luma[idx];
              if (col + 1 < sw) {
                const dx = Math.abs(cur - luma[idx + 1]);
                if (dx > 42) {
                  highContrastEdges++;
                  rowSameToneRun = 0;
                } else {
                  rowSameToneRun++;
                  if (rowSameToneRun > rowMaxRun) rowMaxRun = rowSameToneRun;
                }
              }
              if (row + 1 < sh) {
                const dy = Math.abs(cur - luma[idx + sw]);
                if (dy > 42) highContrastEdges++;
                rowVerticalDiffSum += dy;
              }
            }

            const avgVerticalDiff = rowVerticalDiffSum / sw;
            if (rowMaxRun >= sw * 0.45 && avgVerticalDiff >= 16) {
              horizontalLineRows++;
            }
          }

          const darkPixelRatio = Number((darkCount / totalPixels).toFixed(4));
          const nearWhiteRatio = Number((nearWhiteCount / totalPixels).toFixed(4));
          const highContrastEdgeRatio = Number(
            clamp(highContrastEdges / (totalPixels * 2), 0, 1).toFixed(4)
          );
          const colorSaturationMean = Number((satSum / totalPixels).toFixed(4));
          const horizontalLineScore = Number(
            clamp(horizontalLineRows / Math.max(1, sh * 0.28), 0, 1).toFixed(4)
          );

          // Free temporary canvas backing store immediately
          canvas.width = 0;
          canvas.height = 0;

          resolve(
            normalizeVisualHeuristics({
              width: origW,
              height: origH,
              aspectRatio: origW / origH,
              darkPixelRatio,
              nearWhiteRatio,
              highContrastEdgeRatio,
              colorSaturationMean,
              horizontalLineScore,
            })
          );
        } catch {
          resolve({ ...DEFAULT_VISUAL_HEURISTICS });
        }
      };
      img.onerror = () => resolve({ ...DEFAULT_VISUAL_HEURISTICS });
      img.src = dataUrl;
    } catch {
      resolve({ ...DEFAULT_VISUAL_HEURISTICS });
    }
  });
}

// --- Pattern Banks ---

const CODE_OCR_PATTERNS: RegExp[] = [
  /\b(?:TypeError|SyntaxError|ReferenceError|RangeError|ValueError|KeyError|IndexError|AttributeError|NullPointerException|Segmentation\s*fault)\b/i,
  /\b(?:Traceback|Exception|UnhandledPromiseRejection|ERR_[A-Z0-9_]+|npm\s+ERR!?|TS\d{4}:|ENOENT|ECONNREFUSED)\b/i,
  /\b(?:const|let|var|function|import|export|interface|async|await|return)\s+[A-Za-z_$]/,
  /\b(?:def\s+[A-Za-z_]\w*\s*\(|class\s+[A-Za-z_]\w*|#include\s*<|int\s+main\s*\(|std::|printf\s*\(|console\.(?:log|error|warn)\s*\()/,
  /\bat\s+(?:line\s+\d+|[\w.$<>]+\s*\([^)]+:\d+:\d+\))/i,
  /=>|\{\s*\n|\}\s*;?/,
];

const HOMEWORK_STEM_OCR_PATTERNS: RegExp[] = [
  /(?:^|\n|\s)(?:Câu|Cau|Bài|Bai|Question|Problem|Ex)\s*\d+\s*[:.)]/i,
  /(?:^|\n|\s)(?:Cho|Tính|Tinh|Tìm\s+[xyz]|Tim\s+[xyz]|Chứng\s+minh|Chung\s+minh|Giải\s+phương\s+trình|Giai\s+phuong\s+trinh|Xác\s+định|Xac\s+dinh|Đáp\s+án|Dap\s+an)\b/i,
  /(?:^|\n|\s)[ABCD]\.\s+\S+/,
  /\b(?:\d+(?:[.,]\d+)?\s*(?:m\/s2?|km\/h|mol|M\b|Ω|ohm|kΩ|MΩ|kHz|MHz|Hz|mA|μA|uA|mV|V\b|kJ|J\b|N\b|Pa|atm|pH\b|°C|K\b|g\/mol))\b/i,
  /\b(?:sin|cos|tan|log|ln|lim|dx|dy|H2SO4|NaOH|HCl|Fe2O3|CaCO3|CO2|mol\/l)\b/,
];

const DATA_TABLE_OCR_PATTERNS: RegExp[] = [
  /\b(?:P\/E|P\/B|ROE|ROA|EPS|BVPS|EBITDA|VNĐ|VND|USD|EUR|LNST|Doanh\s*thu|Lợi\s*nhuận|Loi\s*nhuan|Tổng\s*tài\s*sản|Vốn\s*chủ|BCTC|CĐKT|KQKD)\b/i,
  /\b(?:Q[1-4]|Quý\s*[1-4]|FY\d{2,4}|202[0-9]|201[89])\b/i,
  /\d+(?:[.,]\d+)?\s*(?:%|tỷ|ty|triệu|trieu|nghìn|nghin|ngàn|ngan)\b/i,
  /\|[^|\n]+\|[^|\n]+\|/,
];

const CHART_DIAGRAM_OCR_PATTERNS: RegExp[] = [
  /\b(?:MA\d{1,3}|EMA\d{1,3}|RSI\b|MACD|BOLL|VWAP|OHLC|VN-?Index|VN30|S&P\s*500|NASDAQ|Candlestick)\b/i,
  /\b(?:O\(x\)|Oxy|Ox\b|Oy\b|Oz\b|trục\s+hoành|trục\s+tung|đồ\s+thị|do\s+thi)\b/i,
  /\b(?:VCC|VDD|GND|GPIO\d*|ESP32|ESP8266|Arduino|STM32|MOSFET|OPAMP|SDA|SCL|MOSI|MISO|TX|RX|PWM|ADC|R[1-9]\b|C[1-9]\b|L[1-9]\b|U[1-9]\b|Q[1-9]\b)\b/,
  /\b(?:flowchart|block\s+diagram|sơ\s+đồ\s+khối|so\s+do\s+khoi|mạch\s+điện|mach\s+dien|breadboard)\b/i,
];

const DIAGRAM_OR_VISUAL_REF_REGEX =
  /(?:như\s*hình\s*(?:vẽ|bên|dưới|trên)|hình\s*vẽ\s*(?:bên|dưới|sau)|mạch\s*điện\s*(?:như\s*)?hình|sơ\s*đồ\s*(?:bên|dưới|mạch|khối)|đồ\s*thị\s*(?:bên|dưới|hàm)|nhu\s*hinh\s*(?:ve|ben|duoi)|hinh\s*ve|mach\s*dien\s*hinh|so\s*do\s*ben|as\s+shown\s+in\s+(?:the\s+)?(?:figure|diagram|circuit|graph)|see\s+figure|breadboard|oscilloscope)/i;

const DENSE_MATH_SYMBOL_REGEX =
  /(?:∫|∑|∏|√|∂|∇|∞|≤|≥|≠|≈|±|×|÷|\\frac|\\int|\\sum|\\sqrt|\\begin\{(?:matrix|pmatrix|bmatrix|cases)\}|d[xy]\/d[xy]|lim_|∑|∏)/;

const BROKEN_FORMULA_ARTIFACT_REGEX =
  /(?:\b[a-zA-Z]\s*\/\s*[a-zA-Z0-9]+\s*[\+\-]\s*[a-zA-Z0-9]+\s*\/\s*[a-zA-Z0-9]+|\[\s*\d+\s+\d+\s*\n\s*\d+\s+\d+\s*\]|(?:[^\w\s.,:;!?()[\]{}'"`+\-*/=%&|<> Vietnamese\u00C0-\u1EF9]){3,})/;

/**
 * Detects whether the OCR text or prompt contains visual diagram references
 * or dense/nested mathematical notation that requires raw image inspection.
 */
export function detectDenseMathOrDiagramReference(
  ocrText: string = '',
  userPrompt: string = ''
): boolean {
  const combined = `${ocrText || ''}\n${userPrompt || ''}`;
  if (DIAGRAM_OR_VISUAL_REF_REGEX.test(combined)) {
    return true;
  }

  const mathMatches = (ocrText || '').match(
    /(?:∫|∑|∏|√|∂|∇|∞|≤|≥|≠|≈|\\frac|\\int|\\sum|\\sqrt|\\begin\{)/g
  );
  if (mathMatches && mathMatches.length >= 2) {
    return true;
  }

  if (DENSE_MATH_SYMBOL_REGEX.test(ocrText || '') && (ocrText || '').length < 220) {
    return true;
  }

  // Matrix-like multi-line bracket numbers or corrupted math OCR glyphs
  if (/\[\s*-?\d+(?:\s+-?\d+){1,}\s*\n\s*-?\d+(?:\s+-?\d+){1,}\s*\]/.test(ocrText || '')) {
    return true;
  }

  // Excessive garbled non-alphanumeric symbol density indicates broken formula OCR
  const compact = (ocrText || '').replace(/\s+/g, '');
  if (compact.length >= 20) {
    const weirdGlyphs = (compact.match(/[§¶†‡¤¦¬¯±²³µ¶·¸¹º»¼½¾¿˜ˆˇ˘˙˚˛˜˝]/g) || []).length;
    if (weirdGlyphs >= 3) return true;
  }

  return false;
}

/**
 * Infers the specialized Tomorrow Persona sub-domain from image category, OCR text, and user prompt.
 */
export function inferVisionSubDomain(
  category: VisionImageCategory,
  ocrText: string = '',
  userPrompt: string = ''
): VisionSubDomain {
  const combined = `${ocrText || ''}\n${userPrompt || ''}`;
  const folded = foldVietnamese(combined);

  if (category === 'CODE_ERROR_SCREENSHOT') {
    return 'STEM_CODE';
  }

  // Electronics cues (MCU, breadboard, circuits, Ohm, capacitor, resistor)
  if (
    /\b(?:esp32|esp8266|arduino|stm32|gpio|vcc|gnd|breadboard|mosfet|transistor|resistor|capacitor|inductor|diode|led|mach dien|dien tro|tu dien|cuon cam|dinh luat ohm|phan ap|bo mach|schematic|pcb)\b/i.test(
      folded
    ) ||
    /\b\d+(?:\.\d+)?\s*(?:k?Ω|MΩ|mA|μA|uF|nF|pF|mH|kHz|MHz)\b/i.test(combined)
  ) {
    return 'STEM_ELECTRONICS';
  }

  // Finance / Quant cues
  if (
    /\b(?:bctc|bao cao tai chinh|p\/e|p\/b|roe|roa|eps|bvps|ebitda|doanh thu|loi nhuan|chung khoan|co phieu|vn-?index|rsi|macd|ma20|ma50|nen nhat|candlestick|lai kep|npv|irr|dcf|ty gia|usd\/vnd|btc|bitcoin|eth|crypto)\b/i.test(
      folded
    )
  ) {
    return 'FINANCE_QUANT';
  }

  // Code cues even inside homework or document
  if (
    /\b(?:typeerror|syntaxerror|referenceerror|traceback|python|typescript|javascript|c\+\+|#include|int main|def\s+\w+|npm err|big-?o|thuat toan|code|debug|stack trace)\b/i.test(
      folded
    )
  ) {
    return 'STEM_CODE';
  }

  // Chemistry / Biology cues
  if (
    /\b(?:hoa hoc|phuong trinh hoa hoc|can bang|mol|nong do|axit|bazo|muoi|ph\s*=|h2so4|naoh|hcl|caco3|nh3|sinh hoc|dna|rna|gen|nhiem sac the|hardy[\s-]*weinberg|te bao|quang hop|enzyme|protein|atp)\b/i.test(
      folded
    )
  ) {
    return 'STEM_CHEM_BIO';
  }

  // Physics / Mechanics cues
  if (
    /\b(?:vat ly|co hoc|van toc|gia toc|nem xien|nem ngang|mat phang nghieng|ma sat|dong nang|the nang|co nang|momen|luc hap dan|dao dong dieu hoa|con lac|song co|buoc song|tan so|nhiet hoc|dien truong|tu truong|quang hoc|m\/s|m\/s2|newton)\b/i.test(
      folded
    )
  ) {
    return 'STEM_PHYSICS_MECHANICS';
  }

  // Math cues
  if (
    /\b(?:toan|phuong trinh|bat phuong trinh|he phuong trinh|dao ham|tich phan|nguyen ham|gioi han|ma tran|dinh thuc|xac suat|thong ke|hinh hoc|tam giac|duong tron|vector|logarit|ham so|tim x|chung minh)\b/i.test(
      folded
    ) ||
    category === 'HOMEWORK_MATH_STEM'
  ) {
    return 'STEM_MATH';
  }

  return 'VISION_LAB';
}

/**
 * 2-Phase Local Smart Image Classifier (< 5ms, 0 AI tokens):
 * - Phase A (Pre-OCR): VisualHeuristics + userPrompt + fileName
 * - Phase B (Post-OCR): Refined using extracted OCR text & OCR confidence
 */
export function classifyVisionImage(
  input: VisionClassificationInput
): VisionClassificationResult {
  const heuristics = normalizeVisualHeuristics(input.heuristics);
  const promptRaw = (input.userPrompt || '').trim();
  const promptFolded = foldVietnamese(promptRaw);
  const fileNameFolded = foldVietnamese(input.fileName || '');
  const ocrRaw = (input.ocrText || '').trim();
  const ocrFolded = foldVietnamese(ocrRaw);
  const hasOcr = ocrRaw.length > 0;
  const ocrConfidence =
    typeof input.ocrConfidence === 'number' && Number.isFinite(input.ocrConfidence)
      ? clamp(input.ocrConfidence, 0, 100)
      : -1;

  const scores: Record<VisionImageCategory, number> = {
    HOMEWORK_MATH_STEM: 0,
    CODE_ERROR_SCREENSHOT: 0,
    DATA_TABLE_DOCUMENT: 0,
    CHART_DIAGRAM_GRAPH: 0,
    HANDWRITTEN_NOTE: 0,
    GENERAL_PHOTO: 0,
  };
  const reasons: string[] = [];

  // Dark-mode IDE / Terminal inversion flag
  const shouldInvertForOcr =
    heuristics.darkPixelRatio >= 0.58 && heuristics.highContrastEdgeRatio >= 0.06;
  if (shouldInvertForOcr) {
    reasons.push(
      `Nền tối tương phản cao (dark=${Math.round(heuristics.darkPixelRatio * 100)}%, edge=${Math.round(heuristics.highContrastEdgeRatio * 100)}%) -> bật đảo màu OCR`
    );
  }

  // =========================================================================
  // PHASE A: PRE-OCR (Visual Heuristics + Prompt + FileName)
  // =========================================================================

  // Prompt & filename cues
  const promptAndFile = `${promptFolded} ${fileNameFolded}`.trim();

  if (
    /\b(?:loi code|fix bug|debug|stack trace|traceback|terminal|vscode|vs code|ide|console|compile|bien dich|syntaxerror|typeerror|error screenshot)\b/.test(
      promptAndFile
    )
  ) {
    scores.CODE_ERROR_SCREENSHOT += 4.2;
    reasons.push('Prompt/tên tệp chỉ rõ ảnh code/lỗi');
  }

  if (
    /\b(?:giai bai|bai tap|cau 1|cau 2|de thi|de bai|trac nghiem|tu luan|homework|toan|vat ly|hoa hoc|sinh hoc|co hoc|phuong trinh|tich phan|dao ham)\b/.test(
      promptAndFile
    )
  ) {
    scores.HOMEWORK_MATH_STEM += 3.6;
    reasons.push('Prompt/tên tệp chỉ đề bài học tập STEM');
  }

  if (
    /\b(?:bang so|bang so lieu|bctc|bao cao tai chinh|bang can doi|slide|tai lieu|hoa don|invoice|table|bang thong ke|doanh thu|loi nhuan)\b/.test(
      promptAndFile
    )
  ) {
    scores.DATA_TABLE_DOCUMENT += 3.8;
    reasons.push('Prompt/tên tệp chỉ bảng số liệu/tài liệu');
  }

  if (
    /\b(?:bieu do|nen|candlestick|chung khoan|do thi|so do|mach dien|breadboard|schematic|pinout|chart|diagram|graph|plot|rsi|macd|ma20)\b/.test(
      promptAndFile
    )
  ) {
    scores.CHART_DIAGRAM_GRAPH += 4.5;
    reasons.push('Prompt/tên tệp chỉ biểu đồ/đồ thị/sơ đồ mạch');
  }

  if (
    /\b(?:viet tay|giay nhap|nhap bai|bang phan|vo ghi|handwrit|note viet tay|chu viet tay|chup vo)\b/.test(
      promptAndFile
    )
  ) {
    scores.HANDWRITTEN_NOTE += 4.6;
    reasons.push('Prompt/tên tệp chỉ giấy viết tay/nháp');
  }

  if (
    /\b(?:anh chup|phong canh|canh dep|mon an|du lich|selfie|con gi|cay gi|hoa gi|o dau|vat the|ngoai troi|photo)\b/.test(
      promptAndFile
    )
  ) {
    scores.GENERAL_PHOTO += 3.5;
    reasons.push('Prompt/tên tệp chỉ ảnh chụp đời thường');
  }

  // Visual heuristic signals
  if (shouldInvertForOcr && heuristics.colorSaturationMean < 0.35) {
    scores.CODE_ERROR_SCREENSHOT += 2.6;
  } else if (shouldInvertForOcr && heuristics.colorSaturationMean >= 0.35) {
    // Dark theme stock chart / candlestick chart
    scores.CHART_DIAGRAM_GRAPH += 2.2;
    scores.CODE_ERROR_SCREENSHOT += 1.0;
  }

  if (heuristics.nearWhiteRatio >= 0.5 && heuristics.colorSaturationMean <= 0.16) {
    scores.HOMEWORK_MATH_STEM += 1.2;
    scores.DATA_TABLE_DOCUMENT += 1.3;
    if (heuristics.horizontalLineScore >= 0.32) {
      scores.DATA_TABLE_DOCUMENT += 1.8;
      reasons.push('Phát hiện mật độ dòng kẻ bảng/trục cao trên nền sáng');
    }
  }

  if (heuristics.horizontalLineScore >= 0.35 && heuristics.colorSaturationMean >= 0.22) {
    scores.CHART_DIAGRAM_GRAPH += 2.4;
    reasons.push('Độ bão hòa màu và mật độ trục/đường kẻ phù hợp biểu đồ/sơ đồ');
  }

  if (
    heuristics.colorSaturationMean >= 0.34 &&
    heuristics.nearWhiteRatio < 0.35 &&
    heuristics.darkPixelRatio < 0.58 &&
    heuristics.horizontalLineScore < 0.3
  ) {
    scores.GENERAL_PHOTO += 3.0;
    reasons.push('Độ bão hòa màu tự nhiên cao, ít cấu trúc văn bản/bảng');
  }

  // Notebook / paper texture (off-white, low saturation, medium edges)
  if (
    heuristics.nearWhiteRatio >= 0.25 &&
    heuristics.nearWhiteRatio < 0.65 &&
    heuristics.colorSaturationMean < 0.2 &&
    heuristics.highContrastEdgeRatio >= 0.04 &&
    heuristics.highContrastEdgeRatio <= 0.18
  ) {
    scores.HANDWRITTEN_NOTE += 1.0;
  }

  // =========================================================================
  // PHASE B: POST-OCR (Refine with actual extracted text & confidence)
  // =========================================================================
  let codeHits = 0;
  let homeworkHits = 0;
  let tableHits = 0;
  let chartHits = 0;

  if (hasOcr) {
    for (const rx of CODE_OCR_PATTERNS) {
      if (rx.test(ocrRaw)) codeHits++;
    }
    if (codeHits > 0) {
      scores.CODE_ERROR_SCREENSHOT += codeHits * 2.4;
      reasons.push(`OCR khớp ${codeHits} dấu hiệu mã nguồn / stack trace`);
    }

    for (const rx of HOMEWORK_STEM_OCR_PATTERNS) {
      if (rx.test(ocrRaw)) homeworkHits++;
    }
    if (homeworkHits > 0) {
      scores.HOMEWORK_MATH_STEM += homeworkHits * 2.2;
      reasons.push(`OCR khớp ${homeworkHits} dấu hiệu đề bài / đơn vị STEM`);
    }

    for (const rx of DATA_TABLE_OCR_PATTERNS) {
      if (rx.test(ocrRaw)) tableHits++;
    }
    const numericTokens = (ocrRaw.match(/\b\d+(?:[.,]\d+)?%?\b/g) || []).length;
    const multiColumnLines = ocrRaw
      .split('\n')
      .filter((line) => /\S+\s{2,}\S+|\S+\t\S+|\|[^|]+\|/.test(line)).length;

    if (tableHits > 0 || (numericTokens >= 8 && multiColumnLines >= 2)) {
      const tableBonus = tableHits * 2.1 + (multiColumnLines >= 2 ? 2.0 : 0) + (numericTokens >= 10 ? 1.4 : 0);
      scores.DATA_TABLE_DOCUMENT += tableBonus;
      reasons.push(`OCR phát hiện cấu trúc bảng số liệu / BCTC (${numericTokens} số, ${multiColumnLines} dòng nhiều cột)`);
    }

    if (ocrRaw.length >= 220 && heuristics.nearWhiteRatio >= 0.45 && codeHits === 0 && homeworkHits === 0) {
      scores.DATA_TABLE_DOCUMENT += 2.2;
      reasons.push('Văn bản dài (>= 220 ký tự) trên nền sáng tài liệu');
    }

    for (const rx of CHART_DIAGRAM_OCR_PATTERNS) {
      if (rx.test(ocrRaw)) chartHits++;
    }
    if (chartHits > 0) {
      // Sparse text + chart/component labels is a very strong CHART_DIAGRAM_GRAPH signal
      const sparseBoost = ocrRaw.length < 180 ? 2.0 : 1.0;
      scores.CHART_DIAGRAM_GRAPH += chartHits * 2.4 + sparseBoost;
      reasons.push(`OCR khớp ${chartHits} nhãn trục / chỉ báo / linh kiện sơ đồ`);
    }

    // Handwritten note signature: low OCR confidence (< 58%) with paper/notebook visual structure
    if (
      ocrConfidence >= 0 &&
      ocrConfidence < 58 &&
      heuristics.colorSaturationMean < 0.28 &&
      heuristics.highContrastEdgeRatio >= 0.04 &&
      chartHits === 0 &&
      codeHits === 0
    ) {
      scores.HANDWRITTEN_NOTE += 4.2;
      reasons.push(`Độ tin cậy OCR thấp (${Math.round(ocrConfidence)}%) trên nền giấy/vở -> dấu hiệu chữ viết tay`);
    }
  } else if (ocrConfidence === 0) {
    // OCR returned nothing on a colorful photo -> likely GENERAL_PHOTO or CHART_DIAGRAM_GRAPH
    if (heuristics.colorSaturationMean >= 0.28 && heuristics.horizontalLineScore < 0.3) {
      scores.GENERAL_PHOTO += 2.8;
    } else if (heuristics.horizontalLineScore >= 0.3) {
      scores.CHART_DIAGRAM_GRAPH += 2.0;
    }
  }

  // Pick winning category
  const orderedCategories: VisionImageCategory[] = [
    'CHART_DIAGRAM_GRAPH',
    'CODE_ERROR_SCREENSHOT',
    'HANDWRITTEN_NOTE',
    'HOMEWORK_MATH_STEM',
    'DATA_TABLE_DOCUMENT',
    'GENERAL_PHOTO',
  ];

  let bestCategory: VisionImageCategory = 'GENERAL_PHOTO';
  let bestScore = -1;
  let secondScore = 0;

  for (const cat of orderedCategories) {
    const s = scores[cat];
    if (s > bestScore) {
      secondScore = bestScore;
      bestScore = s;
      bestCategory = cat;
    } else if (s > secondScore) {
      secondScore = s;
    }
  }

  // If no strong signal at all, fallback smartly based on visual surface
  if (bestScore <= 0.5) {
    if (shouldInvertForOcr) {
      bestCategory = 'CODE_ERROR_SCREENSHOT';
      bestScore = 1.5;
    } else if (heuristics.nearWhiteRatio >= 0.5 && heuristics.colorSaturationMean < 0.18) {
      bestCategory = 'DATA_TABLE_DOCUMENT';
      bestScore = 1.2;
    } else {
      bestCategory = 'GENERAL_PHOTO';
      bestScore = 1.2;
    }
  }

  const margin = Math.max(0, bestScore - Math.max(0, secondScore));
  const confidence = Number(
    clamp(0.45 + Math.min(0.42, bestScore * 0.06) + Math.min(0.11, margin * 0.04), 0.35, 0.98).toFixed(2)
  );

  const hasDiagramRef = detectDenseMathOrDiagramReference(ocrRaw, promptRaw);
  const needsVisualInspection =
    bestCategory === 'CHART_DIAGRAM_GRAPH' ||
    bestCategory === 'HANDWRITTEN_NOTE' ||
    bestCategory === 'GENERAL_PHOTO' ||
    hasDiagramRef;

  if (hasDiagramRef && bestCategory === 'HOMEWORK_MATH_STEM') {
    reasons.push('Phát hiện dấu hiệu hình vẽ / công thức phức tạp -> giữ ảnh gốc để đối chiếu');
  }

  const suggestedSubDomain = inferVisionSubDomain(bestCategory, ocrRaw, promptRaw);

  return {
    category: bestCategory,
    categoryLabelVi: VISION_CATEGORY_LABELS_VI[bestCategory],
    confidence,
    suggestedSubDomain,
    shouldInvertForOcr,
    needsVisualInspection,
    reasons: reasons.slice(0, 5),
  };
}

/**
 * Estimates Vision token savings transparently from image dimensions vs clean OCR text tokens.
 * Typical 1024px Vision image costs ~550–1100 tokens across OpenAI/Gemini; OCR text uses ~ceil(chars / 3.5).
 */
export function estimateVisionTokensSaved(
  cleanTextLength: number,
  imageWidth: number = 1024,
  imageHeight: number = 768
): number {
  const pixels = Math.max(1, imageWidth) * Math.max(1, imageHeight);
  // Map resolution to realistic 550..1100 vision token cost
  const resolutionFactor = clamp(pixels / (1024 * 1024), 0.2, 1.0);
  const baseImageTokens = Math.round(550 + resolutionFactor * 550);
  const ocrTextTokens = Math.ceil(Math.max(0, cleanTextLength) / 3.5);
  return Math.max(0, baseImageTokens - ocrTextTokens);
}

const TOKEN_SAVER_ELIGIBLE_CATEGORIES = new Set<VisionImageCategory>([
  'CODE_ERROR_SCREENSHOT',
  'DATA_TABLE_DOCUMENT',
  'HOMEWORK_MATH_STEM',
]);

/**
 * Decides the safe Vision routing policy (never sacrifices accuracy for token savings).
 */
export function decideVisionRoutingPolicy(
  params: VisionRoutingPolicyInput
): VisionRoutingPolicyDecision {
  const {
    classification,
    ocrConfidence,
    cleanTextLength,
    userForcedMode = 'AUTO',
    ocrText = '',
    userPrompt = '',
    imageWidth = 1024,
    imageHeight = 768,
    ocrOk = true,
  } = params;

  const hasDiagramOrDenseMathGuard = Boolean(
    params.hasDenseMathSymbols ||
      classification.needsVisualInspection ||
      detectDenseMathOrDiagramReference(ocrText, userPrompt)
  );

  // 1. If OCR failed or extracted zero text -> safe fallback to classic Vision-only
  if (!ocrOk || cleanTextLength <= 0) {
    return {
      routingMode: 'VISION_ONLY_FALLBACK',
      estimatedTokensSaved: 0,
      shouldIncludeRawImage: true,
      hasDiagramOrDenseMathGuard,
      needsLowConfidenceCrossCheck: false,
      reason: !ocrOk
        ? 'OCR cục bộ không khả dụng/timeout -> fallback thẳng về luồng Vision gốc'
        : 'Không trích xuất được chữ rõ ràng từ ảnh -> giữ nguyên luồng Vision gốc',
    };
  }

  // 2. Explicit user override: INCLUDE_IMAGE
  if (userForcedMode === 'INCLUDE_IMAGE') {
    return {
      routingMode: 'HYBRID_OCR_PLUS_VISION',
      estimatedTokensSaved: 0,
      shouldIncludeRawImage: true,
      hasDiagramOrDenseMathGuard,
      needsLowConfidenceCrossCheck: ocrConfidence < 70,
      reason: 'Người dùng chọn chế độ Kèm ảnh gốc (Hybrid OCR + Vision)',
    };
  }

  // 3. Explicit user override: OCR_ONLY (requires at least 20 clean chars)
  if (userForcedMode === 'OCR_ONLY' && cleanTextLength >= 20) {
    const saved = estimateVisionTokensSaved(cleanTextLength, imageWidth, imageHeight);
    return {
      routingMode: 'TEXT_FIRST_TOKEN_SAVER',
      estimatedTokensSaved: saved,
      shouldIncludeRawImage: false,
      hasDiagramOrDenseMathGuard,
      needsLowConfidenceCrossCheck: false,
      reason: 'Người dùng chọn chế độ Chỉ gửi văn bản OCR (tiết kiệm token Vision)',
    };
  }

  // 4. AUTO mode — strict accuracy-first safety criteria
  const eligibleCategory = TOKEN_SAVER_ELIGIBLE_CATEGORIES.has(classification.category);
  const meetsConfidence = ocrConfidence >= 72;
  const meetsLength = cleanTextLength >= 60;

  if (eligibleCategory && !hasDiagramOrDenseMathGuard && meetsConfidence && meetsLength) {
    const saved = estimateVisionTokensSaved(cleanTextLength, imageWidth, imageHeight);
    return {
      routingMode: 'TEXT_FIRST_TOKEN_SAVER',
      estimatedTokensSaved: saved,
      shouldIncludeRawImage: false,
      hasDiagramOrDenseMathGuard: false,
      needsLowConfidenceCrossCheck: false,
      reason: `${classification.categoryLabelVi} sạch chữ (conf=${Math.round(ocrConfidence)}%, ${cleanTextLength} ký tự, không có hình vẽ) -> kích hoạt TEXT_FIRST_TOKEN_SAVER`,
    };
  }

  // 5. All other cases (diagrams, charts, handwritten, photos, dense math, or low OCR confidence) -> keep raw image
  const reasons: string[] = [];
  if (!eligibleCategory) reasons.push(`loại ảnh ${classification.category}`);
  if (hasDiagramOrDenseMathGuard) reasons.push('cần quan sát hình vẽ/sơ đồ/công thức phức tạp');
  if (!meetsConfidence) reasons.push(`độ tin cậy OCR ${Math.round(ocrConfidence)}% < 72%`);
  if (!meetsLength) reasons.push(`văn bản ngắn (${cleanTextLength} < 60 ký tự)`);

  return {
    routingMode: 'HYBRID_OCR_PLUS_VISION',
    estimatedTokensSaved: 0,
    shouldIncludeRawImage: true,
    hasDiagramOrDenseMathGuard,
    needsLowConfidenceCrossCheck: ocrConfidence < 70,
    reason: `Giữ ảnh gốc Hybrid Vision (${reasons.join('; ')})`,
  };
}
