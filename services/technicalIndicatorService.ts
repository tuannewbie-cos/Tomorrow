// services/technicalIndicatorService.ts — Tomorrow v4.20 Local Technical Indicator & SVG Geometry Engine
// Pure TypeScript (< 2ms, 0 AI tokens, Node-testable, zero storage/UI dependencies)

export type ChartRange = '1mo' | '3mo' | '6mo' | '1y';
export type ChartAssetType = 'vn_stock' | 'us_stock' | 'crypto' | 'commodity';
export type ChartCurrency = 'VND' | 'USD' | 'PTS';

export interface RawOhlcvCandle {
  t: number; // Unix timestamp (ms)
  o?: number;
  h?: number;
  l?: number;
  c: number;
  v?: number;
}

export interface CompactChartPoint {
  t: number; // Unix timestamp (ms)
  c: number; // Close
  h?: number; // High
  l?: number; // Low
  v?: number; // Volume
  ma20?: number | null;
  ma50?: number | null;
  rsi14?: number | null;
}

export interface TechnicalSummary {
  latestMa20: number | null;
  latestMa50: number | null;
  latestRsi14: number | null;
  rsiZone: 'OVERBOUGHT' | 'OVERSOLD' | 'NEUTRAL' | 'UNKNOWN';
  trendSignal: 'BULLISH_STACK' | 'ABOVE_MA20' | 'BELOW_MA20' | 'BEARISH_STACK' | 'NEUTRAL';
  trendLabel: string;
  maCrossEvent: 'GOLDEN_CROSS' | 'DEATH_CROSS' | null;
  periodHigh: number;
  periodLow: number;
  drawdownFromHighPct: number; // <= 0
}

export interface MarketChartSource {
  title: string;
  url: string;
  domain: string;
}

export interface MarketChartHudPayload {
  symbol: string;
  displayName: string;
  assetType: ChartAssetType;
  currency: ChartCurrency;
  range: ChartRange;
  currentPrice: number;
  change: number;
  changePercent: number;
  points: CompactChartPoint[]; // <= 90 points, JSON < 6KB
  summary: TechnicalSummary;
  source: MarketChartSource;
  fetchedAt: string;
}

export interface RawMarketChartInput {
  symbol: string;
  displayName?: string;
  assetType?: ChartAssetType;
  currency?: ChartCurrency;
  range?: ChartRange;
  currentPrice?: number;
  previousClose?: number;
  change?: number;
  changePercent?: number;
  candles: RawOhlcvCandle[];
  source?: Partial<MarketChartSource>;
  fetchedAt?: string;
}

export interface SvgPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface SvgChartCoord {
  x: number;
  y: number;
  rsiY: number | null;
  index: number;
}

export interface SvgYTicksItem {
  value: number;
  y: number;
}

export interface SvgChartGeometry {
  width: number;
  height: number;
  rsiHeight: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
  pricePath: string;
  areaPath: string;
  ma20Path: string;
  ma50Path: string;
  rsiPath: string;
  rsi70Y: number;
  rsi30Y: number;
  minValue: number;
  maxValue: number;
  coords: SvgChartCoord[];
  yTicks: SvgYTicksItem[];
}

const RANGE_WINDOW_DAYS: Record<ChartRange, number> = {
  '1mo': 31,
  '3mo': 92,
  '6mo': 184,
  '1y': 366,
};

const MAX_STORAGE_POINTS = 90;
const MAX_PAYLOAD_BYTES = 6000;

export function roundNum(value: number, decimals: number = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function roundCompactPrice(value: number, currency: ChartCurrency): number {
  if (!Number.isFinite(value)) return 0;
  if (currency === 'VND') return Math.round(value);
  if (Math.abs(value) >= 100) return roundNum(value, 2);
  if (Math.abs(value) >= 1) return roundNum(value, 2);
  return roundNum(value, 4);
}

/**
 * Simple Moving Average (SMA).
 * Returns null for the first (period - 1) indices and accurately rounded values thereafter.
 */
export function calculateSMA(values: number[], period: number): (number | null)[] {
  if (!Array.isArray(values) || values.length === 0) return [];
  const p = Math.floor(period);
  if (!Number.isFinite(p) || p <= 0) {
    return values.map(() => null);
  }

  const out: (number | null)[] = new Array(values.length).fill(null);
  let runningSum = 0;
  let validCount = 0;

  for (let i = 0; i < values.length; i += 1) {
    const val = values[i];
    if (Number.isFinite(val)) {
      runningSum += val;
      validCount += 1;
    }

    if (i >= p) {
      const leaving = values[i - p];
      if (Number.isFinite(leaving)) {
        runningSum -= leaving;
        validCount -= 1;
      }
    }

    if (i >= p - 1 && validCount === p) {
      out[i] = roundNum(runningSum / p, 4);
    }
  }

  return out;
}

/**
 * Exponential Moving Average (EMA).
 * Seeds at index (period - 1) using the first SMA, then applies k = 2 / (period + 1).
 */
export function calculateEMA(values: number[], period: number): (number | null)[] {
  if (!Array.isArray(values) || values.length === 0) return [];
  const p = Math.floor(period);
  if (!Number.isFinite(p) || p <= 0 || values.length < p) {
    return values.map(() => null);
  }

  const out: (number | null)[] = new Array(values.length).fill(null);
  const k = 2 / (p + 1);

  let initialSum = 0;
  for (let i = 0; i < p; i += 1) {
    if (!Number.isFinite(values[i])) {
      return out;
    }
    initialSum += values[i];
  }

  let prevEma = initialSum / p;
  out[p - 1] = roundNum(prevEma, 4);

  for (let i = p; i < values.length; i += 1) {
    const val = values[i];
    if (!Number.isFinite(val)) {
      out[i] = null;
      continue;
    }
    prevEma = val * k + prevEma * (1 - k);
    out[i] = roundNum(prevEma, 4);
  }

  return out;
}

/**
 * Relative Strength Index (RSI) using Wilder's Smoothing.
 * Edge cases:
 * - avgGain === 0 && avgLoss === 0 -> 50
 * - avgLoss === 0 -> 100
 * - avgGain === 0 -> 0
 * Always clamped to [0, 100].
 */
export function calculateRSI(closes: number[], period: number = 14): (number | null)[] {
  if (!Array.isArray(closes) || closes.length === 0) return [];
  const p = Math.floor(period);
  if (!Number.isFinite(p) || p <= 0 || closes.length <= p) {
    return closes.map(() => null);
  }

  const out: (number | null)[] = new Array(closes.length).fill(null);

  let sumGain = 0;
  let sumLoss = 0;
  for (let i = 1; i <= p; i += 1) {
    const curr = closes[i];
    const prev = closes[i - 1];
    if (!Number.isFinite(curr) || !Number.isFinite(prev)) {
      return out;
    }
    const delta = curr - prev;
    if (delta > 0) sumGain += delta;
    else if (delta < 0) sumLoss += -delta;
  }

  let avgGain = sumGain / p;
  let avgLoss = sumLoss / p;

  const computeRsiValue = (ag: number, al: number): number => {
    if (ag === 0 && al === 0) return 50;
    if (al === 0) return 100;
    if (ag === 0) return 0;
    const rs = ag / al;
    const rsi = 100 - 100 / (1 + rs);
    return roundNum(Math.max(0, Math.min(100, rsi)), 2);
  };

  out[p] = computeRsiValue(avgGain, avgLoss);

  for (let i = p + 1; i < closes.length; i += 1) {
    const curr = closes[i];
    const prev = closes[i - 1];
    if (!Number.isFinite(curr) || !Number.isFinite(prev)) {
      out[i] = null;
      continue;
    }
    const delta = curr - prev;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;

    avgGain = (avgGain * (p - 1) + gain) / p;
    avgLoss = (avgLoss * (p - 1) + loss) / p;
    out[i] = computeRsiValue(avgGain, avgLoss);
  }

  return out;
}

export function classifyRsiZone(rsi: number | null | undefined): TechnicalSummary['rsiZone'] {
  if (typeof rsi !== 'number' || !Number.isFinite(rsi)) return 'UNKNOWN';
  if (rsi >= 70) return 'OVERBOUGHT';
  if (rsi <= 30) return 'OVERSOLD';
  return 'NEUTRAL';
}

function downsamplePointsPreservingExtrema(
  points: CompactChartPoint[],
  maxPoints: number
): CompactChartPoint[] {
  if (points.length <= maxPoints) return points;
  if (maxPoints <= 2) return [points[0], points[points.length - 1]];

  let maxIdx = 0;
  let minIdx = 0;
  for (let i = 1; i < points.length; i += 1) {
    const hi = points[i].h ?? points[i].c;
    const lo = points[i].l ?? points[i].c;
    if (hi > (points[maxIdx].h ?? points[maxIdx].c)) maxIdx = i;
    if (lo < (points[minIdx].l ?? points[minIdx].c)) minIdx = i;
  }

  const keepSet = new Set<number>([0, points.length - 1, maxIdx, minIdx]);
  const remainingSlots = maxPoints - keepSet.size;

  if (remainingSlots > 0) {
    const step = (points.length - 1) / (remainingSlots + 1);
    for (let k = 1; k <= remainingSlots; k += 1) {
      let candidate = Math.round(k * step);
      candidate = Math.max(1, Math.min(points.length - 2, candidate));
      while (keepSet.has(candidate) && candidate < points.length - 2) {
        candidate += 1;
      }
      keepSet.add(candidate);
    }
  }

  const sortedIndices = Array.from(keepSet).sort((a, b) => a - b);
  return sortedIndices.slice(0, maxPoints).map((idx) => points[idx]);
}

function detectRecentMaCross(
  ma20Series: (number | null)[],
  ma50Series: (number | null)[],
  lookback: number = 6
): 'GOLDEN_CROSS' | 'DEATH_CROSS' | null {
  const len = Math.min(ma20Series.length, ma50Series.length);
  if (len < 2) return null;
  const start = Math.max(1, len - lookback);
  for (let i = len - 1; i >= start; i -= 1) {
    const curr20 = ma20Series[i];
    const curr50 = ma50Series[i];
    const prev20 = ma20Series[i - 1];
    const prev50 = ma50Series[i - 1];
    if (curr20 === null || curr50 === null || prev20 === null || prev50 === null) continue;
    if (prev20 <= prev50 && curr20 > curr50) return 'GOLDEN_CROSS';
    if (prev20 >= prev50 && curr20 < curr50) return 'DEATH_CROSS';
  }
  return null;
}

/**
 * Computes SMA(20), SMA(50), RSI(14) over the full warm-up candle history, slices to the requested range,
 * compresses to <= 90 points (< 6KB JSON), and produces a complete MarketChartHudPayload.
 */
export function buildChartHudPayload(raw: RawMarketChartInput): MarketChartHudPayload {
  const currency: ChartCurrency = raw.currency || 'USD';
  const assetType: ChartAssetType = raw.assetType || 'us_stock';
  const range: ChartRange = raw.range || '3mo';
  const symbol = (raw.symbol || 'UNKNOWN').trim();
  const displayName = (raw.displayName || symbol).trim();

  // Deduplicate & sort valid candles ascending by timestamp
  const byTs = new Map<number, RawOhlcvCandle>();
  for (const candle of raw.candles || []) {
    if (!candle || !Number.isFinite(candle.t) || !Number.isFinite(candle.c) || candle.c <= 0) {
      continue;
    }
    const tsMs = candle.t < 1e12 ? Math.round(candle.t * 1000) : Math.round(candle.t);
    byTs.set(tsMs, { ...candle, t: tsMs });
  }

  const sortedCandles = Array.from(byTs.values()).sort((a, b) => a.t - b.t);
  const closes = sortedCandles.map((c) => c.c);

  const sma20Series = calculateSMA(closes, 20);
  const sma50Series = calculateSMA(closes, 50);
  const rsi14Series = calculateRSI(closes, 14);

  const fullPoints: CompactChartPoint[] = sortedCandles.map((candle, i) => {
    const cVal = roundCompactPrice(candle.c, currency);
    const pt: CompactChartPoint = { t: candle.t, c: cVal };
    if (typeof candle.h === 'number' && Number.isFinite(candle.h) && candle.h > 0) {
      const hVal = roundCompactPrice(candle.h, currency);
      if (hVal !== cVal) pt.h = hVal;
    }
    if (typeof candle.l === 'number' && Number.isFinite(candle.l) && candle.l > 0) {
      const lVal = roundCompactPrice(candle.l, currency);
      if (lVal !== cVal) pt.l = lVal;
    }
    if (typeof candle.v === 'number' && Number.isFinite(candle.v) && candle.v > 0) {
      pt.v = Math.round(candle.v);
    }
    if (sma20Series[i] !== null) {
      pt.ma20 = roundCompactPrice(sma20Series[i] as number, currency);
    }
    if (sma50Series[i] !== null) {
      pt.ma50 = roundCompactPrice(sma50Series[i] as number, currency);
    }
    if (rsi14Series[i] !== null) {
      pt.rsi14 = roundNum(rsi14Series[i] as number, 1);
    }
    return pt;
  });

  // Window slice according to requested display range while keeping warm-up indicators intact
  let windowedPoints = fullPoints;
  if (fullPoints.length > 2) {
    const lastTs = fullPoints[fullPoints.length - 1].t;
    const cutoffTs = lastTs - RANGE_WINDOW_DAYS[range] * 86_400_000;
    const sliced = fullPoints.filter((pt) => pt.t >= cutoffTs);
    if (sliced.length >= 2) {
      windowedPoints = sliced;
    } else {
      const fallbackCount = range === '1mo' ? 24 : range === '3mo' ? 66 : 90;
      windowedPoints = fullPoints.slice(-Math.min(fullPoints.length, fallbackCount));
    }
  }

  let compactPoints = downsamplePointsPreservingExtrema(windowedPoints, MAX_STORAGE_POINTS);

  const lastCandle = sortedCandles[sortedCandles.length - 1];
  const prevCandle = sortedCandles.length >= 2 ? sortedCandles[sortedCandles.length - 2] : lastCandle;

  const currentPrice =
    typeof raw.currentPrice === 'number' && Number.isFinite(raw.currentPrice) && raw.currentPrice > 0
      ? roundCompactPrice(raw.currentPrice, currency)
      : lastCandle
      ? roundCompactPrice(lastCandle.c, currency)
      : 0;

  const prevClose =
    typeof raw.previousClose === 'number' && Number.isFinite(raw.previousClose) && raw.previousClose > 0
      ? raw.previousClose
      : prevCandle
      ? prevCandle.c
      : currentPrice;

  const change =
    typeof raw.change === 'number' && Number.isFinite(raw.change)
      ? roundCompactPrice(raw.change, currency)
      : roundCompactPrice(currentPrice - prevClose, currency);

  const changePercent =
    typeof raw.changePercent === 'number' && Number.isFinite(raw.changePercent)
      ? roundNum(raw.changePercent, 2)
      : prevClose > 0
      ? roundNum(((currentPrice - prevClose) / prevClose) * 100, 2)
      : 0;

  const latestMa20Raw = sma20Series.length > 0 ? sma20Series[sma20Series.length - 1] : null;
  const latestMa50Raw = sma50Series.length > 0 ? sma50Series[sma50Series.length - 1] : null;
  const latestRsi14 = rsi14Series.length > 0 ? rsi14Series[rsi14Series.length - 1] : null;

  const latestMa20 = latestMa20Raw !== null ? roundCompactPrice(latestMa20Raw, currency) : null;
  const latestMa50 = latestMa50Raw !== null ? roundCompactPrice(latestMa50Raw, currency) : null;
  const rsiZone = classifyRsiZone(latestRsi14);

  let trendSignal: TechnicalSummary['trendSignal'] = 'NEUTRAL';
  let trendLabel = 'Trung tính';
  if (latestMa20 !== null && latestMa50 !== null) {
    if (currentPrice > latestMa20 && latestMa20 > latestMa50) {
      trendSignal = 'BULLISH_STACK';
      trendLabel = 'Trên MA20 & MA50';
    } else if (currentPrice < latestMa20 && latestMa20 < latestMa50) {
      trendSignal = 'BEARISH_STACK';
      trendLabel = 'Dưới MA20 & MA50';
    } else if (currentPrice >= latestMa20) {
      trendSignal = 'ABOVE_MA20';
      trendLabel = 'Trên MA20';
    } else {
      trendSignal = 'BELOW_MA20';
      trendLabel = 'Dưới MA20';
    }
  } else if (latestMa20 !== null) {
    if (currentPrice >= latestMa20) {
      trendSignal = 'ABOVE_MA20';
      trendLabel = 'Trên MA20';
    } else {
      trendSignal = 'BELOW_MA20';
      trendLabel = 'Dưới MA20';
    }
  }

  const maCrossEvent = detectRecentMaCross(sma20Series, sma50Series, 6);

  let periodHigh = currentPrice;
  let periodLow = currentPrice;
  if (windowedPoints.length > 0) {
    periodHigh = -Infinity;
    periodLow = Infinity;
    for (const pt of windowedPoints) {
      const hi = pt.h ?? pt.c;
      const lo = pt.l ?? pt.c;
      if (hi > periodHigh) periodHigh = hi;
      if (lo < periodLow) periodLow = lo;
    }
    if (!Number.isFinite(periodHigh)) periodHigh = currentPrice;
    if (!Number.isFinite(periodLow)) periodLow = currentPrice;
  }

  const drawdownFromHighPct =
    periodHigh > 0 ? Math.min(0, roundNum(((currentPrice - periodHigh) / periodHigh) * 100, 2)) : 0;

  const source: MarketChartSource = {
    title: raw.source?.title || 'Market Telemetry',
    url: raw.source?.url || 'https://finance.yahoo.com',
    domain: raw.source?.domain || 'finance.yahoo.com',
  };

  const payload: MarketChartHudPayload = {
    symbol,
    displayName,
    assetType,
    currency,
    range,
    currentPrice,
    change,
    changePercent,
    points: compactPoints,
    summary: {
      latestMa20,
      latestMa50,
      latestRsi14,
      rsiZone,
      trendSignal,
      trendLabel,
      maCrossEvent,
      periodHigh: roundCompactPrice(periodHigh, currency),
      periodLow: roundCompactPrice(periodLow, currency),
      drawdownFromHighPct,
    },
    source,
    fetchedAt: raw.fetchedAt || new Date().toISOString(),
  };

  // Storage safety guard: guarantee serialized JSON strictly < 6KB for CHAT_SESSIONS_V2
  if (JSON.stringify(payload).length > MAX_PAYLOAD_BYTES) {
    payload.points = payload.points.map(({ v: _omitV, ...rest }) => rest);
  }
  if (JSON.stringify(payload).length > MAX_PAYLOAD_BYTES && payload.points.length > 72) {
    payload.points = downsamplePointsPreservingExtrema(payload.points, 72);
  }
  if (JSON.stringify(payload).length > MAX_PAYLOAD_BYTES && payload.points.length > 56) {
    payload.points = downsamplePointsPreservingExtrema(payload.points, 56);
  }

  return payload;
}

function safeCoord(n: number, fallback: number = 0): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n * 10) / 10;
}

/**
 * Pure SVG geometry builder for price, area, MA20, MA50, and RSI(14) paths.
 * Strictly guards against NaN / Infinity including single-point and completely flat series (min === max).
 */
export function buildSvgChartGeometry(
  points: CompactChartPoint[],
  width: number = 640,
  height: number = 220,
  padding: SvgPadding = { top: 14, right: 58, bottom: 20, left: 10 },
  rsiHeight: number = 68
): SvgChartGeometry {
  const safeW = Number.isFinite(width) && width > 40 ? width : 640;
  const safeH = Number.isFinite(height) && height > 40 ? height : 220;
  const safeRsiH = Number.isFinite(rsiHeight) && rsiHeight > 24 ? rsiHeight : 68;

  const plotLeft = Math.max(0, padding.left);
  const plotRight = Math.max(plotLeft + 20, safeW - padding.right);
  const plotTop = Math.max(0, padding.top);
  const plotBottom = Math.max(plotTop + 20, safeH - padding.bottom);
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  const rsiPadTop = 8;
  const rsiPadBottom = 8;
  const rsiPlotH = Math.max(10, safeRsiH - rsiPadTop - rsiPadBottom);
  const mapRsiY = (val: number): number => {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(val) ? val : 50));
    return safeCoord(rsiPadTop + ((100 - clamped) / 100) * rsiPlotH, safeRsiH / 2);
  };

  const rsi70Y = mapRsiY(70);
  const rsi30Y = mapRsiY(30);

  if (!Array.isArray(points) || points.length === 0) {
    return {
      width: safeW,
      height: safeH,
      rsiHeight: safeRsiH,
      plotLeft,
      plotRight,
      plotTop,
      plotBottom,
      pricePath: '',
      areaPath: '',
      ma20Path: '',
      ma50Path: '',
      rsiPath: '',
      rsi70Y,
      rsi30Y,
      minValue: 0,
      maxValue: 0,
      coords: [],
      yTicks: [],
    };
  }

  let rawMin = Infinity;
  let rawMax = -Infinity;
  for (const pt of points) {
    const candidates = [pt.c, pt.ma20, pt.ma50];
    for (const v of candidates) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < rawMin) rawMin = v;
        if (v > rawMax) rawMax = v;
      }
    }
  }

  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    rawMin = 0;
    rawMax = 100;
  }

  let minValue = rawMin;
  let maxValue = rawMax;
  const rawSpan = rawMax - rawMin;

  if (rawSpan < 1e-9) {
    // Completely flat price series: expand by +/-1% (or +/-1 if 0) to center a clean horizontal line
    const virtualPad = Math.abs(rawMax) > 0 ? Math.abs(rawMax) * 0.01 : 1;
    minValue = rawMin - virtualPad;
    maxValue = rawMax + virtualPad;
  } else {
    const headroom = rawSpan * 0.07;
    minValue = rawMin - headroom;
    maxValue = rawMax + headroom;
  }

  const span = Math.max(maxValue - minValue, 1e-9);
  const mapY = (val: number): number => {
    const safeVal = Number.isFinite(val) ? val : (minValue + maxValue) / 2;
    const ratio = (safeVal - minValue) / span;
    return safeCoord(plotBottom - ratio * plotHeight, (plotTop + plotBottom) / 2);
  };

  const count = points.length;
  const mapX = (idx: number): number => {
    if (count <= 1) return safeCoord(plotLeft + plotWidth / 2, plotLeft);
    return safeCoord(plotLeft + (idx / (count - 1)) * plotWidth, plotLeft);
  };

  const coords: SvgChartCoord[] = [];
  const priceSegments: string[] = [];
  const ma20Segments: string[] = [];
  const ma50Segments: string[] = [];
  const rsiSegments: string[] = [];

  let ma20Active = false;
  let ma50Active = false;
  let rsiActive = false;

  for (let i = 0; i < count; i += 1) {
    const pt = points[i];
    const x = mapX(i);
    const y = mapY(pt.c);
    const rsiY = typeof pt.rsi14 === 'number' && Number.isFinite(pt.rsi14) ? mapRsiY(pt.rsi14) : null;

    coords.push({ x, y, rsiY, index: i });
    priceSegments.push(`${i === 0 ? 'M' : 'L'} ${x} ${y}`);

    if (typeof pt.ma20 === 'number' && Number.isFinite(pt.ma20)) {
      const my = mapY(pt.ma20);
      ma20Segments.push(`${ma20Active ? 'L' : 'M'} ${x} ${my}`);
      ma20Active = true;
    } else {
      ma20Active = false;
    }

    if (typeof pt.ma50 === 'number' && Number.isFinite(pt.ma50)) {
      const my = mapY(pt.ma50);
      ma50Segments.push(`${ma50Active ? 'L' : 'M'} ${x} ${my}`);
      ma50Active = true;
    } else {
      ma50Active = false;
    }

    if (rsiY !== null) {
      rsiSegments.push(`${rsiActive ? 'L' : 'M'} ${x} ${rsiY}`);
      rsiActive = true;
    } else {
      rsiActive = false;
    }
  }

  let pricePath = priceSegments.join(' ');
  let areaPath = '';
  if (count === 1) {
    const y0 = coords[0].y;
    const xLeft = safeCoord(plotLeft, 0);
    const xRight = safeCoord(plotRight, safeW);
    pricePath = `M ${xLeft} ${y0} L ${xRight} ${y0}`;
    areaPath = `${pricePath} L ${xRight} ${safeCoord(plotBottom)} L ${xLeft} ${safeCoord(plotBottom)} Z`;
  } else {
    const firstX = coords[0].x;
    const lastX = coords[coords.length - 1].x;
    areaPath = `${pricePath} L ${lastX} ${safeCoord(plotBottom)} L ${firstX} ${safeCoord(plotBottom)} Z`;
  }

  const tickCount = 4;
  const yTicks: SvgYTicksItem[] = [];
  for (let i = 0; i < tickCount; i += 1) {
    const frac = i / (tickCount - 1);
    const value = maxValue - frac * (maxValue - minValue);
    const y = safeCoord(plotTop + frac * plotHeight, plotTop);
    yTicks.push({ value, y });
  }

  return {
    width: safeW,
    height: safeH,
    rsiHeight: safeRsiH,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    pricePath,
    areaPath,
    ma20Path: ma20Segments.join(' '),
    ma50Path: ma50Segments.join(' '),
    rsiPath: rsiSegments.join(' '),
    rsi70Y,
    rsi30Y,
    minValue,
    maxValue,
    coords,
    yTicks,
  };
}

export function formatChartPrice(
  value: number | null | undefined,
  currency: ChartCurrency = 'USD'
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (currency === 'VND') {
    return `${Math.round(value).toLocaleString('en-US')} ₫`;
  }
  if (currency === 'PTS') {
    return `${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (Math.abs(value) >= 100) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (Math.abs(value) >= 1) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`;
  }
  return `$${value.toFixed(4)}`;
}

/**
 * Formats a compact [MARKET_CHART_HUD: ...] context tag (strictly <= maxChars, default 900)
 * for per-turn AI technical commentary without adding a single word to SYSTEM_INSTRUCTION.
 */
export function buildTechnicalChartContextTag(
  payload: MarketChartHudPayload,
  maxChars: number = 900
): string {
  const { summary } = payload;
  const sign = payload.changePercent >= 0 ? '+' : '';
  const rsiZoneVi =
    summary.rsiZone === 'OVERBOUGHT'
      ? 'Quá mua'
      : summary.rsiZone === 'OVERSOLD'
      ? 'Quá bán'
      : summary.rsiZone === 'NEUTRAL'
      ? 'Trung tính'
      : 'Chưa đủ dữ liệu';

  const parts: string[] = [
    `symbol=${payload.symbol}`,
    `name=${payload.displayName}`,
    `range=${payload.range}`,
    `price=${formatChartPrice(payload.currentPrice, payload.currency)} (${sign}${payload.changePercent}%)`,
    `highLow=${formatChartPrice(summary.periodHigh, payload.currency)}/${formatChartPrice(summary.periodLow, payload.currency)} (drawdown=${summary.drawdownFromHighPct}%)`,
    `MA20=${formatChartPrice(summary.latestMa20, payload.currency)}`,
    `MA50=${formatChartPrice(summary.latestMa50, payload.currency)}`,
    `RSI14=${summary.latestRsi14 !== null ? `${summary.latestRsi14} (${rsiZoneVi})` : 'N/A'}`,
    `trend=${summary.trendLabel}`,
  ];

  if (summary.maCrossEvent) {
    parts.push(`cross=${summary.maCrossEvent}`);
  }
  parts.push(`source=${payload.source.title}`);
  parts.push(`fetchedAt=${payload.fetchedAt}`);

  const prefix = '[MARKET_CHART_HUD: ';
  const suffix = ']';
  const maxBody = Math.max(40, maxChars - prefix.length - suffix.length);
  let body = parts.join(' | ');
  if (body.length > maxBody) {
    body = `${body.slice(0, maxBody - 1)}…`;
  }
  return `${prefix}${body}${suffix}`;
}
