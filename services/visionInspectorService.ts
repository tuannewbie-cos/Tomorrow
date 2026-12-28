// services/visionInspectorService.ts — Tomorrow v4.43 (Day 47 — Phase 4 Vision Lab)
// 100% Local Pre-Inspector & ROI Cropper for Specialized Technical Images (< 15ms, 0 AI tokens)
// Supports:
//   1. CIRCUIT_BREADBOARD — Component & safety checklist extraction, jumper color & grid heuristics
//   2. FINANCE_CHART      — Candlestick bullish/bearish ratio, sub-panel detection, ticker/TF/indicators + PII masking
//   3. MECHANICS_DIAGRAM  — Line-art & coordinate axes heuristics, physical quantities & diagram hint
// Safe fallback on Node.js (train_simulator.js) when DOM/Canvas is unavailable.

import {
  DEFAULT_PII_PRIVACY_SETTINGS,
  maskSensitiveData,
  type PiiMaskResult,
  type PiiPrivacySettings,
} from './piiMaskerService';

export type InspectorMode =
  | 'CIRCUIT_BREADBOARD'
  | 'FINANCE_CHART'
  | 'MECHANICS_DIAGRAM';

export interface NormalizedRoiRect {
  x: number;      // 0..1
  y: number;      // 0..1
  width: number;  // >= 0.05
  height: number; // >= 0.05
}

export interface InspectorImageQuality {
  sharpnessScore: number;      // 0..100 (Laplacian/Sobel edge variance on downscaled canvas)
  brightnessMean: number;      // 0..255
  isBlurry: boolean;           // true when sharpnessScore < 28
  isUnderexposed: boolean;     // true when brightnessMean < 42 (excluding dark-mode UI)
  isOverexposed: boolean;      // true when brightnessMean > 228
  advisory?: string;           // Short Vietnamese note suggesting a clearer photo
}

export interface InspectorFinding {
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  title: string;               // <= 72 chars
  detail: string;              // <= 180 chars
}

export interface InspectorQuickBridge {
  type:
    | 'ELECTRONICS_LAB'
    | 'MCU_PINOUT'
    | 'MARKET_CHART_HUD'
    | 'PHYSICS_LAB'
    | 'SAVE_FORMULA';
  label: string;
  payload?: string;
}

export interface VisionInspectorSignals {
  // Circuit signals
  breadboardGridScore?: number;
  jumperColorHints?: string[];
  detectedComponents?: string[];
  safetyChecklistFocus?: string[];
  // Finance chart signals
  bullishPixelRatio?: number;
  bearishPixelRatio?: number;
  hasSubPanelIndicator?: boolean;
  detectedTicker?: string;
  detectedTimeframe?: string;
  detectedIndicators?: string[];
  detectedPriceLevels?: string[];
  // Mechanics signals
  lineArtDensity?: number;
  hasCoordinateAxes?: boolean;
  detectedQuantities?: string[];
  diagramTypeHint?: string;
}

export interface VisionInspectorPrecheck {
  mode: InspectorMode;
  confidence: number;          // 0..1
  quality: InspectorImageQuality;
  piiRedactedCount: number;
  roiApplied: boolean;
  signals: VisionInspectorSignals;
  quickBridges: InspectorQuickBridge[];
}

export interface VisionInspectorMessageMeta {
  mode: InspectorMode;
  modeLabelVi: string;
  confidence: number;
  quality: InspectorImageQuality;
  piiRedactedCount: number;
  roiApplied: boolean;
  signals: VisionInspectorSignals;
  findings: InspectorFinding[];
  quickBridges: InspectorQuickBridge[];
}

export interface InspectorVisualAnalysisResult {
  quality: InspectorImageQuality;
  signals: Partial<VisionInspectorSignals>;
  isDarkModeUi: boolean;
}

export interface RunVisionInspectorPrecheckInput {
  mode: InspectorMode;
  confidence?: number;
  imageDataUrl?: string | null;
  ocrText?: string;
  userPrompt?: string;
  roiApplied?: boolean;
  privacySettings?: Partial<PiiPrivacySettings>;
  tokenMap?: Record<string, string>;
  qualityOverride?: Partial<InspectorImageQuality>;
  visualSignalsOverride?: Partial<VisionInspectorSignals>;
}

export interface RunVisionInspectorPrecheckOutput {
  precheck: VisionInspectorPrecheck;
  maskedOcrText: string;
  piiResult: PiiMaskResult;
  contextTag: string;
}

export const MAX_VISION_INSPECTOR_CONTEXT_TAG_CHARS = 950;
export const MAX_VISION_INSPECTOR_STORAGE_BYTES = 1400;

export const INSPECTOR_MODE_LABELS_VI: Record<InspectorMode, string> = {
  CIRCUIT_BREADBOARD: 'Mạch điện & Breadboard',
  FINANCE_CHART: 'Biểu đồ Kỹ thuật',
  MECHANICS_DIAGRAM: 'Sơ đồ Cơ học',
};

export const CIRCUIT_SAFETY_CHECKLIST: readonly string[] = [
  'Kiểm tra đoản mạch thanh nguồn (VCC-GND) và đảm bảo Common GND giữa các module',
  'Kiểm tra rãnh cách điện ở giữa breadboard (2 bên chân IC/ESP32 không nối thông nhau)',
  'Kiểm tra đúng phân cực linh kiện (chân dài/ngắn LED, cực +/- tụ hóa, rãnh khuyết IC)',
  'Kiểm tra điện trở hạn dòng nối tiếp cho LED (220Ω–1kΩ) tránh cháy LED/chân GPIO',
  'Kiểm tra xung đột mức điện áp logic 5V ↔ 3.3V (ESP32/STM32 không chịu 5V trên chân không 5V-FT)',
  'Kiểm tra lệch hàng chân cắm dây jumper (lỗi off-by-one trên lỗ breadboard)',
  'Kiểm tra điểm ngắt quãng giữa thanh nguồn (+/-) trên breadboard 830 lỗ',
];

const KNOWN_MARKET_TICKERS = new Set<string>([
  'VNINDEX', 'VN30', 'HNX', 'UPCOM',
  'FPT', 'VCB', 'HPG', 'MWG', 'SSI', 'VNM', 'TCB', 'MBB', 'ACB', 'BID', 'CTG',
  'VIC', 'VHM', 'VRE', 'MSN', 'GAS', 'PLX', 'SAB', 'STB', 'VPB', 'TPB', 'SHB',
  'DGC', 'DCM', 'DPM', 'GMD', 'VJC', 'PNJ', 'REE', 'KDH', 'NVL', 'PDR', 'DIG',
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'AVAX', 'LINK', 'TON', 'SUI',
  'NVDA', 'AAPL', 'TSLA', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'META', 'AMD', 'INTC',
  'SPY', 'QQQ', 'SPX', 'NDX', 'DXY', 'GOLD', 'XAUUSD', 'XAU', 'WTI', 'BRENT',
]);

const TICKER_BLACKLIST = new Set<string>([
  'RSI', 'MACD', 'EMA', 'SMA', 'VWAP', 'VOL', 'BOLL', 'MA20', 'MA50', 'MA200',
  'STK', 'SDT', 'VND', 'USD', 'USDT', 'EUR', 'BUY', 'SELL', 'LONG', 'SHORT',
  'HIGH', 'LOW', 'OPEN', 'CLOSE', 'PII', 'BANK', 'PHONE', 'EMAIL', 'CARD',
  'TIME', 'DATE', 'UTC', 'GMT', 'API', 'APP', 'PRO', 'MAX', 'MIN', 'AVG',
  'FBD', 'VCC', 'GND', 'LED', 'GPIO', 'PWM', 'ADC', 'I2C', 'SPI', 'UART',
]);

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

/**
 * Builds normalized InspectorImageQuality object with advisory note when blurry/under/overexposed.
 */
export function buildInspectorImageQuality(params: {
  sharpnessScore: number;
  brightnessMean: number;
  isDarkModeUi?: boolean;
}): InspectorImageQuality {
  const sharpnessScore = Math.round(clamp(params.sharpnessScore, 0, 100));
  const brightnessMean = Math.round(clamp(params.brightnessMean, 0, 255));
  const isBlurry = sharpnessScore < 28;
  const isUnderexposed = !params.isDarkModeUi && brightnessMean < 42;
  const isOverexposed = brightnessMean > 228;

  let advisory: string | undefined;
  if (isBlurry) {
    advisory = 'Ảnh hơi mờ hoặc rung tay — nên chụp gần, rõ nét chân linh kiện / trục giá để soi chính xác hơn.';
  } else if (isOverexposed) {
    advisory = 'Ảnh bị lóa sáng — hãy giảm chói đèn hoặc nghiêng góc chụp để đọc rõ nhãn.';
  } else if (isUnderexposed) {
    advisory = 'Ảnh hơi tối — nên tăng sáng khu vực chụp để nhận diện đúng màu dây và ký hiệu.';
  }

  return {
    sharpnessScore,
    brightnessMean,
    isBlurry,
    isUnderexposed,
    isOverexposed,
    ...(advisory ? { advisory } : {}),
  };
}

/**
 * 100% Local Canvas 2D Visual Signal & Sharpness Analyzer (<= 192x192 temp canvas, < 10ms).
 * Safely returns neutral defaults on Node.js without DOM Canvas.
 */
export async function analyzeInspectorVisualSignals(
  imageDataUrl?: string | null,
  modeHint?: InspectorMode
): Promise<InspectorVisualAnalysisResult> {
  const neutralQuality = buildInspectorImageQuality({
    sharpnessScore: 76,
    brightnessMean: 138,
    isDarkModeUi: false,
  });

  const hasDomCanvas =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof Image !== 'undefined';

  if (!hasDomCanvas || !imageDataUrl || typeof imageDataUrl !== 'string') {
    return {
      quality: neutralQuality,
      signals: {},
      isDarkModeUi: false,
    };
  }

  return new Promise<InspectorVisualAnalysisResult>((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const origW = Math.max(1, img.naturalWidth || img.width || 640);
          const origH = Math.max(1, img.naturalHeight || img.height || 480);
          const maxSample = 192;
          const scale = Math.min(1, maxSample / Math.max(origW, origH));
          const sw = Math.max(12, Math.round(origW * scale));
          const sh = Math.max(12, Math.round(origH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = sw;
          canvas.height = sh;
          const ctx = canvas.getContext('2d', {
            willReadFrequently: true,
          } as any) as CanvasRenderingContext2D | null;

          if (!ctx) {
            return resolve({ quality: neutralQuality, signals: {}, isDarkModeUi: false });
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, sw, sh);
          ctx.drawImage(img, 0, 0, sw, sh);

          const data = ctx.getImageData(0, 0, sw, sh).data;
          const total = sw * sh;
          const luma = new Float32Array(total);

          let lumaSum = 0;
          let darkPixels = 0;
          let lightNeutralPixels = 0;

          // Circuit jumper color counters
          let redCount = 0;
          let blackCount = 0;
          let blueYellowCount = 0;
          let greenWireCount = 0;

          // Finance candle counters
          let bullishCount = 0;
          let bearishCount = 0;

          // Mechanics line-art counters
          let lineInkPixels = 0;

          for (let i = 0; i < total; i++) {
            const idx = i * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const y = 0.299 * r + 0.587 * g + 0.114 * b;
            luma[i] = y;
            lumaSum += y;

            if (y < 52) darkPixels++;
            if (y > 185 && Math.abs(r - g) < 22 && Math.abs(g - b) < 22) {
              lightNeutralPixels++;
            }

            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;

            // High-saturation jumper & candle pixels
            if (sat >= 0.42 && maxC >= 80) {
              if (r > g * 1.45 && r > b * 1.45) {
                redCount++;
                bearishCount++;
              } else if (g > r * 1.25 && g > b * 1.15) {
                greenWireCount++;
                bullishCount++;
              } else if (
                (b > r * 1.35 && b > g * 1.1) ||
                (r > 155 && g > 140 && b < 95)
              ) {
                blueYellowCount++;
              }
            } else if (y < 40) {
              blackCount++;
            }

            if (y < 110 && sat < 0.25) {
              lineInkPixels++;
            }
          }

          // Compute Laplacian / Sobel-lite gradient sharpness & axes/sub-panel detectors
          let lapSum = 0;
          let lapSqSum = 0;
          let lapCount = 0;
          let strongEdgeCount = 0;
          let periodicHoleTransitions = 0;
          let hasSubPanelDivider = false;
          let strongHorizontalLines = 0;
          let strongVerticalLines = 0;

          const colEdgeCounts = new Uint16Array(sw);

          for (let row = 1; row < sh - 1; row++) {
            const rowOff = row * sw;
            let rowEdgeHits = 0;
            let rowVerticalContrast = 0;
            let rowSmallToggle = 0;

            for (let col = 1; col < sw - 1; col++) {
              const i = rowOff + col;
              const center = luma[i];
              const lap =
                Math.abs(
                  4 * center -
                    luma[i - 1] -
                    luma[i + 1] -
                    luma[i - sw] -
                    luma[i + sw]
                );
              lapSum += lap;
              lapSqSum += lap * lap;
              lapCount++;

              if (lap > 36) strongEdgeCount++;

              const dx = Math.abs(center - luma[i - 1]);
              const dy = Math.abs(center - luma[i - sw]);
              if (dy > 26) {
                rowEdgeHits++;
                rowVerticalContrast += dy;
              }
              if (dx > 26) {
                colEdgeCounts[col]++;
                if (center > 140 || luma[i - 1] > 140) {
                  rowSmallToggle++;
                }
              }
            }

            if (rowEdgeHits >= sw * 0.45) {
              strongHorizontalLines++;
              if (row >= Math.floor(sh * 0.58) && row <= Math.floor(sh * 0.88)) {
                if (rowVerticalContrast / sw >= 14) {
                  hasSubPanelDivider = true;
                }
              }
            }
            if (rowSmallToggle >= 10 && rowSmallToggle <= sw * 0.55) {
              periodicHoleTransitions++;
            }
          }

          for (let col = 1; col < sw - 1; col++) {
            if (colEdgeCounts[col] >= sh * 0.42) {
              strongVerticalLines++;
            }
          }

          const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
          const lapVariance =
            lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;
          const lapStd = Math.sqrt(lapVariance);
          // Scale Laplacian std into an intuitive 0..100 sharpness score
          const sharpnessScore = clamp(Math.round(lapStd * 2.1 + (strongEdgeCount / total) * 65), 0, 100);
          const brightnessMean = lumaSum / total;
          const darkRatio = darkPixels / total;
          const isDarkModeUi =
            darkRatio >= 0.52 && (sharpnessScore >= 32 || modeHint === 'FINANCE_CHART');

          const quality = buildInspectorImageQuality({
            sharpnessScore,
            brightnessMean,
            isDarkModeUi,
          });

          const signals: Partial<VisionInspectorSignals> = {};

          if (!modeHint || modeHint === 'CIRCUIT_BREADBOARD') {
            const lightRatio = lightNeutralPixels / total;
            const gridRatio = periodicHoleTransitions / Math.max(1, sh - 2);
            signals.breadboardGridScore = Number(
              clamp(lightRatio * 0.55 + gridRatio * 0.65, 0, 1).toFixed(2)
            );
            const jumperHints: string[] = [];
            if (redCount / total >= 0.008) jumperHints.push('red:VCC?');
            if (blackCount / total >= 0.015 && darkRatio < 0.55) jumperHints.push('black:GND?');
            if (blueYellowCount / total >= 0.008) jumperHints.push('blue/yellow:SIG');
            if (greenWireCount / total >= 0.008) jumperHints.push('green:SIG');
            if (jumperHints.length > 0) {
              signals.jumperColorHints = jumperHints;
            }
          }

          if (!modeHint || modeHint === 'FINANCE_CHART') {
            signals.bullishPixelRatio = Number(clamp(bullishCount / total, 0, 1).toFixed(4));
            signals.bearishPixelRatio = Number(clamp(bearishCount / total, 0, 1).toFixed(4));
            signals.hasSubPanelIndicator = hasSubPanelDivider;
          }

          if (!modeHint || modeHint === 'MECHANICS_DIAGRAM') {
            signals.lineArtDensity = Number(
              clamp(lineInkPixels / total, 0, 1).toFixed(3)
            );
            signals.hasCoordinateAxes =
              strongHorizontalLines >= 1 && strongVerticalLines >= 1;
          }

          // Immediately release temporary canvas backing store
          canvas.width = 0;
          canvas.height = 0;

          resolve({ quality, signals, isDarkModeUi });
        } catch {
          resolve({ quality: neutralQuality, signals: {}, isDarkModeUi: false });
        }
      };
      img.onerror = () => resolve({ quality: neutralQuality, signals: {}, isDarkModeUi: false });
      img.src = imageDataUrl;
    } catch {
      resolve({ quality: neutralQuality, signals: {}, isDarkModeUi: false });
    }
  });
}

/**
 * Normalizes an ROI rectangle strictly into [0, 1] bounds with width/height >= 0.05.
 */
export function normalizeRoiRect(rect: Partial<NormalizedRoiRect> | null | undefined): NormalizedRoiRect {
  const rawX = Number(rect?.x ?? 0);
  const rawY = Number(rect?.y ?? 0);
  const rawW = Number(rect?.width ?? 1);
  const rawH = Number(rect?.height ?? 1);

  const x = clamp(Number.isFinite(rawX) ? rawX : 0, 0, 0.95);
  const y = clamp(Number.isFinite(rawY) ? rawY : 0, 0, 0.95);
  const maxW = Math.max(0.05, 1 - x);
  const maxH = Math.max(0.05, 1 - y);
  const width = clamp(Number.isFinite(rawW) ? rawW : 1, 0.05, maxW);
  const height = clamp(Number.isFinite(rawH) ? rawH : 1, 0.05, maxH);

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(Math.min(width, 1 - x).toFixed(4)),
    height: Number(Math.min(height, 1 - y).toFixed(4)),
  };
}

/**
 * Crops a normalized ROI region on Canvas 2D with max edge 1024px & JPEG 0.86 quality.
 * Falls back safely to the original imageDataUrl on Node or when Canvas is unavailable.
 */
export async function cropImageRegionToDataUrl(
  imageDataUrl: string,
  roi: NormalizedRoiRect
): Promise<string> {
  if (!imageDataUrl || typeof imageDataUrl !== 'string') return '';
  const norm = normalizeRoiRect(roi);

  const hasDomCanvas =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof Image !== 'undefined';

  if (!hasDomCanvas) {
    return imageDataUrl;
  }

  return new Promise<string>((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const origW = Math.max(1, img.naturalWidth || img.width);
          const origH = Math.max(1, img.naturalHeight || img.height);
          const sx = Math.round(norm.x * origW);
          const sy = Math.round(norm.y * origH);
          const sw = Math.max(8, Math.round(norm.width * origW));
          const sh = Math.max(8, Math.round(norm.height * origH));

          const maxEdge = 1024;
          const longest = Math.max(sw, sh);
          // Upscale slightly if small crop so fine pins/text stay legible, cap at 1024px
          const targetScale = longest > maxEdge ? maxEdge / longest : Math.min(1.8, maxEdge / longest);
          const dw = Math.max(16, Math.round(sw * targetScale));
          const dh = Math.max(16, Math.round(sh * targetScale));

          const canvas = document.createElement('canvas');
          canvas.width = dw;
          canvas.height = dh;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(imageDataUrl);

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, dw, dh);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

          const out = canvas.toDataURL('image/jpeg', 0.86);
          canvas.width = 0;
          canvas.height = 0;

          if (out && out.startsWith('data:image/') && out.length > 200) {
            resolve(out);
          } else {
            resolve(imageDataUrl);
          }
        } catch {
          resolve(imageDataUrl);
        }
      };
      img.onerror = () => resolve(imageDataUrl);
      img.src = imageDataUrl;
    } catch {
      resolve(imageDataUrl);
    }
  });
}

// ============================================================================
// DOMAIN-SPECIFIC OCR SIGNAL EXTRACTORS (100% LOCAL, POST-PII-MASKED)
// ============================================================================

function extractCircuitSignals(
  maskedOcrText: string,
  userPrompt: string
): Pick<VisionInspectorSignals, 'detectedComponents' | 'safetyChecklistFocus'> & {
  detectedBoardPayload?: string;
} {
  const combined = `${maskedOcrText || ''}\n${userPrompt || ''}`;
  const found: string[] = [];
  const seen = new Set<string>();
  const addComp = (label: string) => {
    const key = label.toLowerCase();
    if (!seen.has(key) && found.length < 10) {
      seen.add(key);
      found.push(label);
    }
  };

  let detectedBoardPayload: string | undefined;

  const boardMatchers: Array<{ rx: RegExp; label: string; payload: string }> = [
    { rx: /\bESP32\b/i, label: 'ESP32', payload: 'esp32' },
    { rx: /\b(?:ESP8266|NodeMCU)\b/i, label: 'ESP8266', payload: 'esp8266' },
    { rx: /\bSTM32\b/i, label: 'STM32', payload: 'stm32' },
    { rx: /\bArduino\s*Nano\b/i, label: 'Arduino Nano', payload: 'arduino_nano' },
    { rx: /\bArduino(?:\s*Uno)?\b|\bUno\s*R3\b/i, label: 'Arduino Uno', payload: 'arduino_uno' },
  ];
  for (const bm of boardMatchers) {
    if (bm.rx.test(combined)) {
      addComp(bm.label);
      if (!detectedBoardPayload) detectedBoardPayload = bm.payload;
    }
  }

  const componentMatchers: Array<{ rx: RegExp; label: string }> = [
    { rx: /\bLED\b/i, label: 'LED' },
    { rx: /\b(?:NE555|LM555|IC\s*555|555\s*timer)\b/i, label: 'NE555' },
    { rx: /\bLM7805\b|\b7805\b/i, label: 'LM7805' },
    { rx: /\bL298N\b/i, label: 'L298N' },
    { rx: /\bDHT22\b/i, label: 'DHT22' },
    { rx: /\bDHT11\b/i, label: 'DHT11' },
    { rx: /\bHC-?SR04\b/i, label: 'HC-SR04' },
    { rx: /\b(?:OLED|SSD1306)\b/i, label: 'OLED SSD1306' },
    { rx: /\bMPU6050\b/i, label: 'MPU6050' },
    { rx: /\bRC522\b/i, label: 'RFID RC522' },
    { rx: /\b(?:Servo|SG90)\b/i, label: 'Servo SG90' },
    { rx: /\b(?:MOSFET|IRFZ44N|2N2222|BC547|NPN|PNP|Transistor)\b/i, label: 'Transistor/MOSFET' },
    { rx: /\b(?:Diode|1N4007|1N4148)\b/i, label: 'Diode' },
  ];
  for (const cm of componentMatchers) {
    if (cm.rx.test(combined)) addComp(cm.label);
  }

  // Resistor values (e.g., R1 220Ω, 220 ohm, 1kΩ, 10k, 4.7k)
  const resMatches = combined.match(
    /(?:R\d+\s*[=:]?\s*)?\b\d+(?:\.\d+)?\s*(?:kΩ|MΩ|Ω|ohm|kohm|k\b(?=\s*(?:ohm|Ω|resistor|trở|tro)))/gi
  );
  if (resMatches) {
    for (const r of resMatches.slice(0, 3)) {
      addComp(r.trim().replace(/\s+/g, ' '));
    }
  }
  const simpleRMatches = combined.match(/\bR\d+\s*[=:]?\s*\d+(?:\.\d+)?\s*(?:k|M|Ω|ohm)?\b/gi);
  if (simpleRMatches) {
    for (const r of simpleRMatches.slice(0, 2)) {
      addComp(r.trim().replace(/\s+/g, ' '));
    }
  }

  // Voltage rails & key pins
  const railMatches = combined.match(/\b(?:3\.3V|3V3|5V|12V|VCC|VDD|GND|SDA|SCL|TX|RX|GPIO\d*)\b/gi);
  if (railMatches) {
    for (const rail of railMatches) {
      addComp(rail.toUpperCase());
    }
  }

  // Prioritize 3-5 safety checklist items relevant to detected components
  const focus: string[] = [];
  const pushFocus = (idx: number) => {
    const item = CIRCUIT_SAFETY_CHECKLIST[idx];
    if (item && !focus.includes(item) && focus.length < 5) {
      focus.push(item);
    }
  };

  pushFocus(0); // Always check VCC-GND short & Common GND
  if (/\bLED\b/i.test(combined)) {
    pushFocus(2); // Polarity
    pushFocus(3); // Current-limiting resistor
  }
  if (/\b(?:ESP32|ESP8266|STM32|3\.3V|3V3)\b/i.test(combined) && /\b5V\b/i.test(combined)) {
    pushFocus(4); // 5V <-> 3.3V logic conflict
  }
  if (/\b(?:breadboard|cắm dây|cam day|nối dây|noi day|IC|ESP32|NE555)\b/i.test(combined)) {
    pushFocus(1); // Breadboard center gap
    pushFocus(5); // Off-by-one jumper row
  }
  if (focus.length < 3) {
    pushFocus(2);
    pushFocus(5);
    pushFocus(6);
  }

  return {
    detectedComponents: found,
    safetyChecklistFocus: focus.slice(0, 5),
    detectedBoardPayload,
  };
}

function extractFinanceChartSignals(
  maskedOcrText: string,
  userPrompt: string
): Pick<
  VisionInspectorSignals,
  'detectedTicker' | 'detectedTimeframe' | 'detectedIndicators' | 'detectedPriceLevels'
> {
  const combined = `${maskedOcrText || ''}\n${userPrompt || ''}`;
  // Strip PII placeholders before ticker/number extraction
  const withoutPiiTokens = combined.replace(/<<PII_[A-Z]+_\d+>>/g, ' ');

  // 1. Detect Ticker (prefer known VN/US/Crypto or exchange-suffixed patterns like FPT.VN / BTCUSDT)
  let detectedTicker: string | undefined;

  // Pattern A: Explicit exchange/pair suffix (FPT.VN, BTCUSDT, ETHUSD, XAUUSD)
  const suffixMatch = withoutPiiTokens.match(
    /\b([A-Z]{2,6})(?:\.VN|USDT|USD|\/USD|\/USDT)\b/
  );
  if (suffixMatch) {
    const base = suffixMatch[1].toUpperCase();
    if (base === 'XAU') {
      detectedTicker = 'XAUUSD';
    } else if (!TICKER_BLACKLIST.has(base)) {
      detectedTicker = base;
    }
  }

  // Pattern B: Known market tickers list
  if (!detectedTicker) {
    const tokens = withoutPiiTokens.toUpperCase().match(/\b[A-Z0-9]{2,8}\b/g) || [];
    for (const tok of tokens) {
      const normalizedTok = tok === 'VN-INDEX' ? 'VNINDEX' : tok;
      if (KNOWN_MARKET_TICKERS.has(normalizedTok) && !TICKER_BLACKLIST.has(normalizedTok)) {
        detectedTicker = normalizedTok;
        break;
      }
    }
  }

  // Pattern C: Generic 3-5 uppercase ticker standing right before timeframe or HOSE/HNX/NASDAQ
  if (!detectedTicker) {
    const ctxMatch = withoutPiiTokens.match(
      /\b([A-Z]{3,5})\s+(?:1m|5m|15m|30m|1H|4H|1D|1W|1M|HOSE|HNX|NASDAQ|NYSE|BINANCE)\b/
    );
    if (ctxMatch && !TICKER_BLACKLIST.has(ctxMatch[1])) {
      detectedTicker = ctxMatch[1];
    }
  }

  // 2. Detect Timeframe
  let detectedTimeframe: string | undefined;
  const tfMatch = withoutPiiTokens.match(
    /\b(1m|3m|5m|15m|30m|45m|1H|2H|4H|6H|12H|1D|3D|1W|1M)\b/
  );
  if (tfMatch) {
    detectedTimeframe = tfMatch[1];
  } else if (/\bkhung\s*(?:ngày|ngay|daily)\b/i.test(withoutPiiTokens)) {
    detectedTimeframe = '1D';
  } else if (/\bkhung\s*(?:tuần|tuan|weekly)\b/i.test(withoutPiiTokens)) {
    detectedTimeframe = '1W';
  } else if (/\bkhung\s*(?:4h|4\s*giờ|4\s*gio)\b/i.test(withoutPiiTokens)) {
    detectedTimeframe = '4H';
  } else if (/\bkhung\s*(?:1h|1\s*giờ|1\s*gio)\b/i.test(withoutPiiTokens)) {
    detectedTimeframe = '1H';
  }

  // 3. Detect Indicators
  const indicators: string[] = [];
  const addInd = (name: string) => {
    if (!indicators.includes(name) && indicators.length < 7) {
      indicators.push(name);
    }
  };
  const maMatches = withoutPiiTokens.match(/\b(?:SMA|EMA|MA)\s*(?:5|9|10|20|50|100|200)\b/gi);
  if (maMatches) {
    for (const m of maMatches) {
      addInd(m.toUpperCase().replace(/\s+/g, ''));
    }
  } else if (/\bEMA\b/i.test(withoutPiiTokens)) {
    addInd('EMA');
  }
  if (/\bRSI(?:\s*\(\d+\))?\b/i.test(withoutPiiTokens)) addInd('RSI');
  if (/\bMACD\b/i.test(withoutPiiTokens)) addInd('MACD');
  if (/\b(?:BOLL|Bollinger|BB)\b/i.test(withoutPiiTokens)) addInd('BB');
  if (/\b(?:VOL|Volume|Khối\s*lượng|Khoi\s*luong)\b/i.test(withoutPiiTokens)) addInd('VOL');
  if (/\bVWAP\b/i.test(withoutPiiTokens)) addInd('VWAP');

  // 4. Detect up to 4 axis price levels from masked OCR text (skip indicator params like RSI(14))
  const cleanedForPrices = (maskedOcrText || '')
    .replace(/<<PII_[A-Z]+_\d+>>/g, ' ')
    .replace(/\b(?:RSI|MA|EMA|SMA|MACD|BB)\s*\([^)]*\)/gi, ' ')
    .replace(/\b(?:MA|EMA|SMA)\d{1,3}\b/gi, ' ')
    .replace(/\b(?:1m|5m|15m|30m|1H|4H|1D|1W|1M)\b/g, ' ');

  const priceCandidates =
    cleanedForPrices.match(/\b\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\b|\b\d{2,6}\.\d{1,2}\b/g) || [];
  const detectedPriceLevels: string[] = [];
  for (const p of priceCandidates) {
    const cleanP = p.trim();
    if (!detectedPriceLevels.includes(cleanP)) {
      detectedPriceLevels.push(cleanP);
    }
    if (detectedPriceLevels.length >= 4) break;
  }

  return {
    ...(detectedTicker ? { detectedTicker } : {}),
    ...(detectedTimeframe ? { detectedTimeframe } : {}),
    detectedIndicators: indicators,
    detectedPriceLevels,
  };
}

function extractMechanicsSignals(
  maskedOcrText: string,
  userPrompt: string
): Pick<VisionInspectorSignals, 'detectedQuantities' | 'diagramTypeHint'> {
  const combined = `${maskedOcrText || ''}\n${userPrompt || ''}`;
  const folded = foldVietnamese(combined);

  const quantities: string[] = [];
  const seen = new Set<string>();
  const addQty = (q: string) => {
    const norm = q.trim().replace(/\s+/g, '');
    if (norm && !seen.has(norm.toLowerCase()) && quantities.length < 8) {
      seen.add(norm.toLowerCase());
      quantities.push(q.trim());
    }
  };

  // Explicit variable=value patterns (m=5kg, mu=0.2, g=10 m/s^2, alpha=30deg, v0=20m/s, F=50N, k=100N/m)
  const varPatterns: RegExp[] = [
    /\b(m\d?\s*=\s*\d+(?:[.,]\d+)?\s*(?:kg|g|tấn|tan)?)\b/gi,
    /\b(v[0x y]?\s*=\s*\d+(?:[.,]\d+)?\s*(?:m\/s|km\/h)?)\b/gi,
    /\b(g\s*=\s*\d+(?:[.,]\d+)?\s*(?:m\/s\^?2|m\/s²)?)\b/gi,
    /\b((?:mu|μ)\s*=\s*\d+(?:[.,]\d+)?)\b/gi,
    /\b((?:alpha|theta|phi|α|θ|φ)\s*=\s*\d+(?:[.,]\d+)?\s*(?:°|deg|độ|do|rad)?)\b/gi,
    /\b([FPTN]\d?\s*=\s*\d+(?:[.,]\d+)?\s*(?:kN|N|Pa|kPa|atm))\b/g,
    /\b(M\d?\s*=\s*\d+(?:[.,]\d+)?\s*(?:kN\.?m|N\.?m|Nm))\b/g,
    /\b(k\s*=\s*\d+(?:[.,]\d+)?\s*(?:N\/m|N\/cm))\b/gi,
    /\b([LhR]\d?\s*=\s*\d+(?:[.,]\d+)?\s*(?:m|cm|mm))\b/g,
  ];

  for (const rx of varPatterns) {
    let m: RegExpExecArray | null;
    while ((m = rx.exec(combined)) !== null) {
      addQty(m[1]);
    }
  }

  // Natural Vietnamese angle expression: "góc 30 độ" / "nghiêng 30°"
  const angleViMatch = combined.match(/(?:góc|goc|nghiêng|nghieng)\s*(?:α|α=|alpha=?)?\s*(\d+(?:[.,]\d+)?)\s*(?:°|độ|do|deg)/i);
  if (angleViMatch && !quantities.some((q) => /alpha|theta|°|deg|độ/i.test(q))) {
    addQty(`alpha=${angleViMatch[1]}deg`);
  }

  // Classify diagramTypeHint
  let diagramTypeHint = 'GENERAL_MECHANICS';
  if (
    /\b(?:momen|moment|dam|thanh cung|goi tua|gối tựa|ngam|ngàm|phan luc goi|can bang vat ran)\b/.test(
      folded
    )
  ) {
    diagramTypeHint = 'BEAM_MOMENT';
  } else if (
    /\b(?:do thi v-t|do thi x-t|do thi a-t|v\(t\)|x\(t\)|a\(t\)|do thi van toc|do thi li do|dao dong dieu hoa|nem xien|quy dao)\b/.test(
      folded
    )
  ) {
    diagramTypeHint = 'MOTION_GRAPH';
  } else if (
    /\b(?:chu trinh|p-v|t-s|carnot|dang nhiet|dang ap|dang tich|nhiet dong luc)\b/.test(folded)
  ) {
    diagramTypeHint = 'THERMO_CYCLE';
  } else if (
    /\b(?:fbd|gian do luc|mat phang nghieng|rong roc|lo xo|ma sat|phan tich luc|vector luc|can bang luc|he vat)\b/.test(
      folded
    )
  ) {
    diagramTypeHint = 'FBD_FORCES';
  }

  return {
    detectedQuantities: quantities,
    diagramTypeHint,
  };
}

function buildQuickBridges(
  mode: InspectorMode,
  signals: VisionInspectorSignals,
  boardPayload?: string
): InspectorQuickBridge[] {
  const bridges: InspectorQuickBridge[] = [];

  if (mode === 'CIRCUIT_BREADBOARD') {
    bridges.push({
      type: 'ELECTRONICS_LAB',
      label: '⚡ Mở Electronics Lab',
      payload: '/led',
    });
    if (boardPayload) {
      bridges.push({
        type: 'MCU_PINOUT',
        label: `🔌 Tra Pinout ${boardPayload.toUpperCase().replace('_', ' ')}`,
        payload: boardPayload,
      });
    }
  } else if (mode === 'FINANCE_CHART') {
    if (signals.detectedTicker) {
      bridges.push({
        type: 'MARKET_CHART_HUD',
        label: `📈 Đối chiếu Biểu đồ Thực (${signals.detectedTicker})`,
        payload: signals.detectedTicker,
      });
    }
  } else if (mode === 'MECHANICS_DIAGRAM') {
    bridges.push({
      type: 'PHYSICS_LAB',
      label:
        signals.diagramTypeHint === 'MOTION_GRAPH'
          ? '📐 Mở Đồ thị Vật lý'
          : '🧪 Mở Giải Cơ học SI',
      payload: signals.diagramTypeHint === 'MOTION_GRAPH' ? '/plot' : '/physics',
    });
  }

  return bridges.slice(0, 2);
}

/**
 * Runs complete 100% local Vision Inspector precheck (< 15ms, 0 AI tokens):
 * 1. Mandatory PII masking of OCR text via Day 29 piiMaskerService
 * 2. Local Canvas 2D sharpness + domain visual heuristics (safe Node fallback)
 * 3. Domain signal extraction (Circuit / Finance Chart / Mechanics)
 * 4. Quick bridge generation + bounded context tag (<= 950 chars)
 */
export async function runVisionInspectorPrecheck(
  input: RunVisionInspectorPrecheckInput
): Promise<RunVisionInspectorPrecheckOutput> {
  const effectivePrivacy: PiiPrivacySettings = {
    ...DEFAULT_PII_PRIVACY_SETTINGS,
    ...(input.privacySettings || {}),
    enabled: input.privacySettings?.enabled !== undefined ? input.privacySettings.enabled : true,
  };

  // Mandatory PII masking on OCR text BEFORE any signal extraction or prompt injection
  const piiResult = maskSensitiveData(input.ocrText || '', effectivePrivacy, input.tokenMap);
  const maskedOcrText = piiResult.maskedText;

  // Visual analysis on Canvas 2D (or neutral fallback on Node)
  const visual = await analyzeInspectorVisualSignals(input.imageDataUrl, input.mode);

  const mergedQuality = input.qualityOverride
    ? buildInspectorImageQuality({
        sharpnessScore: input.qualityOverride.sharpnessScore ?? visual.quality.sharpnessScore,
        brightnessMean: input.qualityOverride.brightnessMean ?? visual.quality.brightnessMean,
        isDarkModeUi:
          input.qualityOverride.isUnderexposed === false ? true : visual.isDarkModeUi,
      })
    : visual.quality;

  if (input.qualityOverride?.isBlurry !== undefined) {
    mergedQuality.isBlurry = input.qualityOverride.isBlurry;
  }
  if (input.qualityOverride?.advisory) {
    mergedQuality.advisory = input.qualityOverride.advisory;
  }

  let domainSignals: VisionInspectorSignals = {
    ...visual.signals,
    ...(input.visualSignalsOverride || {}),
  };
  let detectedBoardPayload: string | undefined;

  if (input.mode === 'CIRCUIT_BREADBOARD') {
    const circuit = extractCircuitSignals(maskedOcrText, input.userPrompt || '');
    domainSignals = {
      ...domainSignals,
      detectedComponents: circuit.detectedComponents,
      safetyChecklistFocus: circuit.safetyChecklistFocus,
    };
    detectedBoardPayload = circuit.detectedBoardPayload;
  } else if (input.mode === 'FINANCE_CHART') {
    const fin = extractFinanceChartSignals(maskedOcrText, input.userPrompt || '');
    domainSignals = {
      ...domainSignals,
      ...fin,
    };
  } else if (input.mode === 'MECHANICS_DIAGRAM') {
    const mech = extractMechanicsSignals(maskedOcrText, input.userPrompt || '');
    domainSignals = {
      ...domainSignals,
      ...mech,
    };
  }

  const quickBridges = buildQuickBridges(input.mode, domainSignals, detectedBoardPayload);

  const precheck: VisionInspectorPrecheck = {
    mode: input.mode,
    confidence: Number(clamp(input.confidence ?? 0.86, 0.4, 0.99).toFixed(2)),
    quality: mergedQuality,
    piiRedactedCount: piiResult.totalMasked,
    roiApplied: Boolean(input.roiApplied),
    signals: domainSignals,
    quickBridges,
  };

  const contextTag = buildVisionInspectorContextTag(precheck);

  return {
    precheck,
    maskedOcrText,
    piiResult,
    contextTag,
  };
}

/**
 * Generates bounded `[VISION_INSPECTOR_PRECHECK | MODE=...]` context tag strictly <= 950 chars.
 * Guides J.A.R.V.I.S. to produce structured, hallucination-resistant analysis per domain.
 */
export function buildVisionInspectorContextTag(
  precheck: VisionInspectorPrecheck,
  maxChars: number = MAX_VISION_INSPECTOR_CONTEXT_TAG_CHARS
): string {
  const cap = Math.min(MAX_VISION_INSPECTOR_CONTEXT_TAG_CHARS, Math.max(260, maxChars));
  const q = precheck.quality;
  const sig = precheck.signals || {};

  const qualityBit = `SHARP=${q.sharpnessScore}${q.isBlurry ? '(BLURRY!)' : ''}${precheck.roiApplied ? ' | ROI=ZOOM' : ''}${precheck.piiRedactedCount > 0 ? ` | PII_REDACTED=${precheck.piiRedactedCount}` : ''}`;

  let signalLine = '';
  let protocolLine = '';

  if (precheck.mode === 'CIRCUIT_BREADBOARD') {
    const comps = (sig.detectedComponents || []).slice(0, 6).join(', ') || 'chưa rõ từ OCR';
    const wires = (sig.jumperColorHints || []).join(', ');
    const checks = (sig.safetyChecklistFocus || []).slice(0, 3).join('; ');
    signalLine = `COMP=[${comps}]${wires ? ` | WIRES=[${wires}]` : ''}${checks ? ` | CHECK=[${checks}]` : ''}`;
    protocolLine =
      'FORMAT: (1) Linh kiện & nguồn thấy rõ; (2) Lỗi nối dây/nguy cơ chập cháy gắn nhãn [CRITICAL]/[WARNING]/[INFO] (ưu tiên ngắn mạch, phân cực, trở hạn dòng, Common GND, 5V↔3.3V); (3) Chi tiết mờ/khuất không đoán bừa; (4) Bước sửa từng chân cắm.';
  } else if (precheck.mode === 'FINANCE_CHART') {
    const indStr = (sig.detectedIndicators || []).slice(0, 5).join(', ') || 'chưa rõ';
    const priceStr = (sig.detectedPriceLevels || []).slice(0, 4).join(', ');
    signalLine = `TICKER=${sig.detectedTicker || 'UNKNOWN'} | TF=${sig.detectedTimeframe || 'UNKNOWN'} | IND=[${indStr}]${priceStr ? ` | LEVELS=[${priceStr}]` : ''}${sig.hasSubPanelIndicator ? ' | SUBPANEL=YES' : ''}`;
    protocolLine =
      'FORMAT: (1) Cấu trúc xu hướng & Hỗ trợ/Kháng cự đọc từ trục giá; (2) Chỉ báo THẬT thấy trên ảnh (CẤM bịa số RSI/MA nếu không có); (3) Kịch bản 2 chiều (Tăng+vô hiệu / Giảm+rủi ro) gắn [CRITICAL]/[WARNING]/[INFO]; (4) Lưu ý phân tích kỹ thuật học thuật, không phải khuyến nghị đầu tư.';
  } else {
    const qtyStr = (sig.detectedQuantities || []).slice(0, 6).join(', ') || 'chưa rõ từ OCR';
    signalLine = `TYPE=${sig.diagramTypeHint || 'GENERAL_MECHANICS'} | QTY=[${qtyStr}]${sig.hasCoordinateAxes ? ' | AXES=YES' : ''}`;
    protocolLine =
      'FORMAT: (1) Hệ vật, hệ trục & vector lực/đại lượng thấy rõ; (2) Hệ phương trình cân bằng/chuyển động chuẩn KaTeX ($$...$$); (3) Dữ kiện mờ/thiếu cần xác nhận gắn [WARNING]/[INFO]; (4) Kết quả & nhận xét vật lý.';
  }

  const blurRule = q.isBlurry
    ? ' BLUR_GUARD: Ảnh mờ — chỉ báo điều thấy chắc chắn, ghi rõ phần cần chụp lại.'
    : '';

  const raw = `[VISION_INSPECTOR_PRECHECK | MODE=${precheck.mode} | ${qualityBit} | ${signalLine} | ${protocolLine}${blurRule}]`;
  if (raw.length <= cap) return raw;

  // Trim signalLine first so protocolLine stays intact
  const overflow = raw.length - cap + 4;
  const trimmedSignal =
    signalLine.length > overflow + 24
      ? `${signalLine.slice(0, signalLine.length - overflow - 3).trim()}...`
      : signalLine.slice(0, 60);

  const rebuilt = `[VISION_INSPECTOR_PRECHECK | MODE=${precheck.mode} | ${qualityBit} | ${trimmedSignal} | ${protocolLine}${blurRule}]`;
  return rebuilt.length <= cap ? rebuilt : `${rebuilt.slice(0, cap - 1)}]`;
}

/**
 * Extracts up to 6 structured InspectorFinding items from J.A.R.V.I.S. reply text.
 * Prioritizes CRITICAL -> WARNING -> INFO.
 */
export function parseInspectorFindingsFromReply(
  replyText: string,
  precheck?: VisionInspectorPrecheck | null
): InspectorFinding[] {
  const cleanReply = stripBase64DataUrls(replyText || '').trim();
  const findings: InspectorFinding[] = [];
  const seenTitles = new Set<string>();

  const pushFinding = (
    severity: InspectorFinding['severity'],
    rawTitle: string,
    rawDetail: string
  ) => {
    const title = rawTitle
      .replace(/\*\*/g, '')
      .replace(/^[-*•\d.)\s]+/, '')
      .trim()
      .slice(0, 72);
    const detail = rawDetail
      .replace(/\*\*/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);
    if (!title) return;
    const key = title.toLowerCase();
    if (seenTitles.has(key)) return;
    seenTitles.add(key);
    findings.push({
      severity,
      title,
      detail: detail || title,
    });
  };

  if (cleanReply) {
    const lines = cleanReply.split(/\r?\n/);

    // Pass 1: Explicit [CRITICAL] / [WARNING] / [INFO] tags
    for (const line of lines) {
      const tagMatch = line.match(
        /\[(CRITICAL|WARNING|INFO)\]\s*[:\-–—]?\s*(.+)$/i
      );
      if (!tagMatch) continue;
      const sev = tagMatch[1].toUpperCase() as InspectorFinding['severity'];
      const body = tagMatch[2].trim();
      const splitIdx = body.search(/[:–—]| - /);
      if (splitIdx > 2 && splitIdx <= 68) {
        pushFinding(sev, body.slice(0, splitIdx), body.slice(splitIdx + 1).replace(/^[-–—:\s]+/, ''));
      } else {
        const firstSentenceEnd = body.indexOf('. ');
        if (firstSentenceEnd > 6 && firstSentenceEnd <= 70) {
          pushFinding(sev, body.slice(0, firstSentenceEnd), body.slice(firstSentenceEnd + 2));
        } else {
          pushFinding(sev, body.slice(0, 68), body);
        }
      }
    }

    // Pass 2: If fewer than 2 explicit tags, infer from structured bullet items
    if (findings.length < 2) {
      for (const line of lines) {
        if (findings.length >= 6) break;
        const bulletMatch = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/);
        if (!bulletMatch) continue;
        const body = bulletMatch[1].trim();
        if (body.length < 12) continue;
        const lower = foldVietnamese(body);

        let sev: InspectorFinding['severity'] = 'INFO';
        if (
          /\b(?:nguy hiem|ngan mach|doan mach|chap chay|chay led|chay ic|qua ap|5v.*3\.3v|critical|vo hieu|cat lo|stop loss)\b/.test(
            lower
          )
        ) {
          sev = 'CRITICAL';
        } else if (
          /\b(?:canh bao|luu y|thieu tro|nguoc cuc|lech hang|mo|khuat|can xac nhan|rui ro|khang cu|warning|kiem tra lai)\b/.test(
            lower
          )
        ) {
          sev = 'WARNING';
        }

        const colonIdx = body.indexOf(':');
        if (colonIdx > 3 && colonIdx <= 68) {
          pushFinding(sev, body.slice(0, colonIdx), body.slice(colonIdx + 1));
        } else {
          pushFinding(sev, body.slice(0, 68), body);
        }
      }
    }
  }

  // Add blur advisory as WARNING if present and not already reflected
  if (precheck?.quality?.isBlurry && findings.length < 6) {
    pushFinding(
      'WARNING',
      'Ảnh chụp có dấu hiệu mờ',
      precheck.quality.advisory || 'Độ nét thấp — cần đối chiếu lại chi tiết trực tiếp.'
    );
  }

  const order: Record<InspectorFinding['severity'], number> = {
    CRITICAL: 0,
    WARNING: 1,
    INFO: 2,
  };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  return findings.slice(0, 6);
}

/**
 * Sanitizes VisionInspectorMessageMeta for safe persistence in CHAT_SESSIONS_V2:
 * - Strictly <= 1400 bytes UTF-8 JSON
 * - NEVER contains any `data:image/` or base64 payload
 */
export function sanitizeInspectorMetadataForStorage(
  meta: VisionInspectorMessageMeta
): VisionInspectorMessageMeta {
  const cleanSignals = (
    maxListItems: number,
    includeChecklist: boolean
  ): VisionInspectorSignals => {
    const s = meta.signals || {};
    const out: VisionInspectorSignals = {};
    if (typeof s.breadboardGridScore === 'number') out.breadboardGridScore = s.breadboardGridScore;
    if (Array.isArray(s.jumperColorHints) && s.jumperColorHints.length > 0) {
      out.jumperColorHints = s.jumperColorHints.slice(0, maxListItems).map((x) => stripBase64DataUrls(String(x)).slice(0, 24));
    }
    if (Array.isArray(s.detectedComponents) && s.detectedComponents.length > 0) {
      out.detectedComponents = s.detectedComponents.slice(0, maxListItems).map((x) => stripBase64DataUrls(String(x)).slice(0, 28));
    }
    if (includeChecklist && Array.isArray(s.safetyChecklistFocus) && s.safetyChecklistFocus.length > 0) {
      out.safetyChecklistFocus = s.safetyChecklistFocus.slice(0, 2).map((x) => stripBase64DataUrls(String(x)).slice(0, 64));
    }
    if (typeof s.bullishPixelRatio === 'number') out.bullishPixelRatio = s.bullishPixelRatio;
    if (typeof s.bearishPixelRatio === 'number') out.bearishPixelRatio = s.bearishPixelRatio;
    if (typeof s.hasSubPanelIndicator === 'boolean') out.hasSubPanelIndicator = s.hasSubPanelIndicator;
    if (s.detectedTicker) out.detectedTicker = stripBase64DataUrls(String(s.detectedTicker)).slice(0, 16);
    if (s.detectedTimeframe) out.detectedTimeframe = stripBase64DataUrls(String(s.detectedTimeframe)).slice(0, 10);
    if (Array.isArray(s.detectedIndicators) && s.detectedIndicators.length > 0) {
      out.detectedIndicators = s.detectedIndicators.slice(0, maxListItems).map((x) => stripBase64DataUrls(String(x)).slice(0, 16));
    }
    if (Array.isArray(s.detectedPriceLevels) && s.detectedPriceLevels.length > 0) {
      out.detectedPriceLevels = s.detectedPriceLevels.slice(0, Math.min(4, maxListItems)).map((x) => stripBase64DataUrls(String(x)).slice(0, 18));
    }
    if (typeof s.lineArtDensity === 'number') out.lineArtDensity = s.lineArtDensity;
    if (typeof s.hasCoordinateAxes === 'boolean') out.hasCoordinateAxes = s.hasCoordinateAxes;
    if (Array.isArray(s.detectedQuantities) && s.detectedQuantities.length > 0) {
      out.detectedQuantities = s.detectedQuantities.slice(0, maxListItems).map((x) => stripBase64DataUrls(String(x)).slice(0, 24));
    }
    if (s.diagramTypeHint) out.diagramTypeHint = stripBase64DataUrls(String(s.diagramTypeHint)).slice(0, 28);
    return out;
  };

  const buildCandidate = (
    maxFindings: number,
    maxDetailChars: number,
    maxListItems: number,
    includeAdvisory: boolean,
    includeChecklist: boolean
  ): VisionInspectorMessageMeta => ({
    mode: meta.mode,
    modeLabelVi: INSPECTOR_MODE_LABELS_VI[meta.mode] || stripBase64DataUrls(meta.modeLabelVi || '').slice(0, 32),
    confidence: Number(clamp(meta.confidence ?? 0.85, 0, 1).toFixed(2)),
    quality: {
      sharpnessScore: Math.round(clamp(meta.quality?.sharpnessScore ?? 75, 0, 100)),
      brightnessMean: Math.round(clamp(meta.quality?.brightnessMean ?? 135, 0, 255)),
      isBlurry: Boolean(meta.quality?.isBlurry),
      isUnderexposed: Boolean(meta.quality?.isUnderexposed),
      isOverexposed: Boolean(meta.quality?.isOverexposed),
      ...(includeAdvisory && meta.quality?.advisory
        ? { advisory: stripBase64DataUrls(meta.quality.advisory).slice(0, 110) }
        : {}),
    },
    piiRedactedCount: Math.max(0, Math.round(meta.piiRedactedCount || 0)),
    roiApplied: Boolean(meta.roiApplied),
    signals: cleanSignals(maxListItems, includeChecklist),
    findings: (meta.findings || []).slice(0, maxFindings).map((f) => ({
      severity: f.severity,
      title: stripBase64DataUrls(f.title || '').slice(0, 64),
      detail: stripBase64DataUrls(f.detail || '').slice(0, maxDetailChars),
    })),
    quickBridges: (meta.quickBridges || []).slice(0, 2).map((b) => ({
      type: b.type,
      label: stripBase64DataUrls(b.label || '').slice(0, 44),
      ...(b.payload ? { payload: stripBase64DataUrls(b.payload).slice(0, 24) } : {}),
    })),
  });

  // Progressive tightening to guarantee <= 1400 bytes UTF-8 JSON
  const tiers: Array<[number, number, number, boolean, boolean]> = [
    [6, 140, 6, true, false],
    [4, 110, 5, true, false],
    [3, 85, 4, true, false],
    [2, 65, 3, false, false],
    [1, 45, 2, false, false],
  ];

  for (const [mf, md, ml, adv, chk] of tiers) {
    const candidate = buildCandidate(mf, md, ml, adv, chk);
    if (getUtf8ByteLength(JSON.stringify(candidate)) <= MAX_VISION_INSPECTOR_STORAGE_BYTES) {
      return candidate;
    }
  }

  return buildCandidate(0, 0, 2, false, false);
}
