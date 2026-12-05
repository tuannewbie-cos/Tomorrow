import React, { useMemo, useState, useId, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  Linking,
} from 'react-native';
import { Search, Sparkles, ExternalLink, X } from 'lucide-react-native';
import { ThemeColors } from '../constants/theme';
import {
  buildSvgChartGeometry,
  formatChartPrice,
  type ChartRange,
  type MarketChartHudPayload,
} from '../services/technicalIndicatorService';

export interface MarketChartCardProps {
  payload: MarketChartHudPayload;
  theme: ThemeColors;
  compact?: boolean;
  isUpdating?: boolean;
  onSwitchRange?: (newRange: ChartRange) => void;
  onSwitchSymbol?: (newSymbol: string) => void;
  onAskJarvisTechnical?: (payload: MarketChartHudPayload) => void;
}

const RANGE_OPTIONS: Array<{ key: ChartRange; label: string }> = [
  { key: '1mo', label: '1M' },
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1y', label: '1Y' },
];

const QUICK_SYMBOL_CHIPS = ['FPT.VN', 'VCB.VN', '^VNINDEX', 'BTC', 'ETH', 'NVDA', 'GC=F'];

const ASSET_TYPE_BADGE: Record<MarketChartHudPayload['assetType'], string> = {
  vn_stock: 'VN',
  us_stock: 'US',
  crypto: 'CRYPTO',
  commodity: 'GOLD',
};

function formatShortDate(tsMs: number): string {
  const d = new Date(tsMs);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function formatAxisPrice(value: number, currency: MarketChartHudPayload['currency']): string {
  if (!Number.isFinite(value)) return '—';
  if (currency === 'VND') {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
    return `${Math.round(value)}`;
  }
  if (Math.abs(value) >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  if (Math.abs(value) >= 100) return value.toFixed(0);
  if (Math.abs(value) >= 1) return value.toFixed(2);
  return value.toFixed(4);
}

function formatUpdatedClock(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const MarketChartCard: React.FC<MarketChartCardProps> = ({
  payload,
  theme,
  compact = false,
  isUpdating = false,
  onSwitchRange,
  onSwitchSymbol,
  onAskJarvisTechnical,
}) => {
  const isDark = theme.mode === 'dark';
  const rawUid = useId();
  const gradientId = useMemo(
    () => `tmr-chart-fill-${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [rawUid]
  );

  const [showMa20, setShowMa20] = useState(true);
  const [showMa50, setShowMa50] = useState(true);
  const [showRsi, setShowRsi] = useState(true);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [isSymbolPickerOpen, setIsSymbolPickerOpen] = useState(false);
  const [symbolInput, setSymbolInput] = useState('');

  const colors = useMemo(
    () => ({
      cardBg: isDark ? '#1A1A1D' : '#FFFFFF',
      tileBg: isDark ? '#222226' : '#F7F7F8',
      chartBg: isDark ? '#141417' : '#FAFAFB',
      border: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E6E6EA',
      divider: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF',
      gridLine: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)',
      textPrimary: isDark ? '#F4F4F5' : '#111113',
      textSecondary: isDark ? '#A1A1AA' : '#52525B',
      textMuted: isDark ? '#71717A' : '#71717A',
      positive: isDark ? '#6EE7B7' : '#15803D',
      positiveBg: isDark ? 'rgba(110, 231, 183, 0.10)' : 'rgba(21, 128, 61, 0.08)',
      negative: isDark ? '#FCA5A5' : '#B91C1C',
      negativeBg: isDark ? 'rgba(252, 165, 165, 0.10)' : 'rgba(185, 28, 28, 0.08)',
      activePillBg: isDark ? '#2E2E34' : '#18181B',
      activePillText: isDark ? '#FFFFFF' : '#FFFFFF',
      inactivePillBg: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.04)',
      hoverBg: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.05)',
      priceStroke: isDark ? '#F4F4F5' : '#18181B',
      priceGradTop: isDark ? 'rgba(244, 244, 245, 0.16)' : 'rgba(24, 24, 27, 0.11)',
      priceGradBottom: isDark ? 'rgba(244, 244, 245, 0.00)' : 'rgba(24, 24, 27, 0.00)',
      ma20Stroke: isDark ? '#D97757' : '#C2593B',
      ma50Stroke: isDark ? '#8E8E98' : '#71717A',
      rsiStroke: isDark ? '#D4D4D8' : '#3F3F46',
      rsiBandFill: isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.03)',
      rsiRefLine: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.16)',
      crosshair: isDark ? 'rgba(244, 244, 245, 0.35)' : 'rgba(24, 24, 27, 0.30)',
      monoFont: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'Courier',
    }),
    [isDark]
  );

  const svgWidth = 640;
  const priceHeight = 220;
  const rsiHeight = 68;

  const geometry = useMemo(
    () =>
      buildSvgChartGeometry(
        payload.points,
        svgWidth,
        priceHeight,
        { top: 14, right: 56, bottom: 18, left: 10 },
        rsiHeight
      ),
    [payload.points]
  );

  const safePoints = payload.points || [];
  const activeIdx =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < safePoints.length
      ? hoverIndex
      : safePoints.length > 0
      ? safePoints.length - 1
      : -1;
  const activePoint = activeIdx >= 0 ? safePoints[activeIdx] : null;
  const activeCoord =
    activeIdx >= 0 && activeIdx < geometry.coords.length ? geometry.coords[activeIdx] : null;

  const handleSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
      if (geometry.coords.length === 0) return;
      const svgEl = e.currentTarget;
      const rect = svgEl.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const relX = ((e.clientX - rect.left) / rect.width) * svgWidth;
      const clampedX = Math.max(geometry.plotLeft, Math.min(geometry.plotRight, relX));
      const span = Math.max(1, geometry.plotRight - geometry.plotLeft);
      const frac = (clampedX - geometry.plotLeft) / span;
      const idx = Math.round(frac * (geometry.coords.length - 1));
      const bounded = Math.max(0, Math.min(geometry.coords.length - 1, idx));
      setHoverIndex((prev) => (prev === bounded ? prev : bounded));
    },
    [geometry.coords.length, geometry.plotLeft, geometry.plotRight]
  );

  const handleSvgPointerLeave = useCallback(() => {
    setHoverIndex(null);
  }, []);

  const handleSubmitCustomSymbol = useCallback(() => {
    const trimmed = symbolInput.trim().toUpperCase();
    if (!trimmed) return;
    setIsSymbolPickerOpen(false);
    setSymbolInput('');
    onSwitchSymbol?.(trimmed);
  }, [symbolInput, onSwitchSymbol]);

  const handlePickChipSymbol = useCallback(
    (sym: string) => {
      setIsSymbolPickerOpen(false);
      setSymbolInput('');
      if (sym !== payload.symbol) {
        onSwitchSymbol?.(sym);
      }
    },
    [onSwitchSymbol, payload.symbol]
  );

  const openExternalUrl = (url?: string) => {
    if (!url) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch(() => {});
    }
  };

  const isPositive = payload.changePercent >= 0;
  const changeSign = isPositive ? '+' : '';
  const { summary } = payload;

  const rsiZoneText =
    summary.rsiZone === 'OVERBOUGHT'
      ? 'Quá mua'
      : summary.rsiZone === 'OVERSOLD'
      ? 'Quá bán'
      : summary.rsiZone === 'NEUTRAL'
      ? 'Trung tính'
      : 'Chưa đủ phiên';

  const crossTag =
    summary.maCrossEvent === 'GOLDEN_CROSS'
      ? 'Golden Cross'
      : summary.maCrossEvent === 'DEATH_CROSS'
      ? 'Death Cross'
      : null;

  const updatedClock = formatUpdatedClock(payload.fetchedAt);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.cardBg,
          borderColor: colors.border,
          padding: compact ? 11 : 15,
          opacity: isUpdating ? 0.72 : 1,
        },
      ]}
    >
      {/* 1. HEADER HUD (2 dòng gọn) */}
      <View style={[styles.headerSection, { borderBottomColor: colors.divider }]}>
        {/* Dòng trên: MARKET TELEMETRY • HUD + Asset badge | Range 1M/3M/6M/1Y + Switch symbol */}
        <View style={styles.headerTopRow}>
          <View style={styles.hudTagGroup}>
            <Text
              style={[
                styles.hudLabel,
                { color: colors.textMuted, fontFamily: colors.monoFont },
              ]}
              numberOfLines={1}
            >
              MARKET TELEMETRY • HUD
            </Text>
            <View
              style={[
                styles.assetBadge,
                { backgroundColor: colors.inactivePillBg, borderColor: colors.border },
              ]}
            >
              <Text
                style={[
                  styles.assetBadgeText,
                  { color: colors.textSecondary, fontFamily: colors.monoFont },
                ]}
              >
                {ASSET_TYPE_BADGE[payload.assetType] || 'MKT'}
              </Text>
            </View>
          </View>

          <View style={styles.headerControls}>
            <View style={styles.rangeGroup}>
              {RANGE_OPTIONS.map((opt) => {
                const active = payload.range === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    disabled={isUpdating}
                    onPress={() => {
                      if (!active) onSwitchRange?.(opt.key);
                    }}
                    style={({ hovered }: any) => [
                      styles.rangePill,
                      {
                        backgroundColor: active
                          ? colors.activePillBg
                          : hovered
                          ? colors.hoverBg
                          : 'transparent',
                      },
                      Platform.OS === 'web' && ({ cursor: isUpdating ? 'default' : 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.rangePillText,
                        {
                          color: active ? colors.activePillText : colors.textSecondary,
                          fontFamily: colors.monoFont,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {onSwitchSymbol && (
              <Pressable
                onPress={() => setIsSymbolPickerOpen((v) => !v)}
                hitSlop={6}
                accessibilityLabel="Chuyển mã tài sản"
                style={({ hovered }: any) => [
                  styles.symbolToggleBtn,
                  {
                    backgroundColor: isSymbolPickerOpen || hovered ? colors.hoverBg : 'transparent',
                    borderColor: isSymbolPickerOpen ? colors.border : 'transparent',
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                {isSymbolPickerOpen ? (
                  <X size={13} color={colors.textPrimary} />
                ) : (
                  <Search size={13} color={colors.textSecondary} />
                )}
              </Pressable>
            )}
          </View>
        </View>

        {/* Thanh chọn mã inline khi bấm ⌕ (0 token AI) */}
        {isSymbolPickerOpen && (
          <View
            style={[
              styles.symbolPickerPanel,
              { backgroundColor: colors.tileBg, borderColor: colors.border },
            ]}
          >
            <View style={styles.symbolChipsRow}>
              {QUICK_SYMBOL_CHIPS.map((sym) => {
                const isCurrent = sym === payload.symbol;
                return (
                  <Pressable
                    key={sym}
                    onPress={() => handlePickChipSymbol(sym)}
                    style={({ hovered }: any) => [
                      styles.symbolChip,
                      {
                        backgroundColor: isCurrent
                          ? colors.activePillBg
                          : hovered
                          ? colors.hoverBg
                          : colors.cardBg,
                        borderColor: colors.border,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.symbolChipText,
                        {
                          color: isCurrent ? colors.activePillText : colors.textPrimary,
                          fontFamily: colors.monoFont,
                        },
                      ]}
                    >
                      {sym}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.symbolInputRow}>
              <TextInput
                value={symbolInput}
                onChangeText={setSymbolInput}
                placeholder="Gõ mã bất kỳ (VD: HPG, TSLA, SOL) rồi nhấn Enter..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                returnKeyType="go"
                onSubmitEditing={handleSubmitCustomSymbol}
                style={[
                  styles.symbolTextInput,
                  {
                    color: colors.textPrimary,
                    backgroundColor: colors.cardBg,
                    borderColor: colors.border,
                  },
                  Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                ]}
              />
              <Pressable
                onPress={handleSubmitCustomSymbol}
                style={({ hovered }: any) => [
                  styles.symbolGoBtn,
                  {
                    backgroundColor: hovered ? colors.activePillBg : colors.cardBg,
                    borderColor: colors.border,
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text
                  style={[
                    styles.symbolGoBtnText,
                    { color: colors.textPrimary, fontFamily: colors.monoFont },
                  ]}
                >
                  Tải
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Dòng dưới: Tên mã + Giá hiện tại + % biến động */}
        <View style={styles.priceHeaderRow}>
          <View style={styles.titleBlock}>
            <Text style={[styles.displayName, { color: colors.textPrimary }]} numberOfLines={1}>
              {payload.displayName}
            </Text>
            <Text
              style={[
                styles.symbolCode,
                { color: colors.textMuted, fontFamily: colors.monoFont },
              ]}
            >
              {payload.symbol}
            </Text>
          </View>

          <View style={styles.priceBlock}>
            <Text
              style={[
                styles.currentPrice,
                {
                  color: colors.textPrimary,
                  fontSize: compact ? 16 : 19,
                  fontVariant: ['tabular-nums'],
                },
              ]}
            >
              {formatChartPrice(payload.currentPrice, payload.currency)}
            </Text>
            <View
              style={[
                styles.changeBadge,
                { backgroundColor: isPositive ? colors.positiveBg : colors.negativeBg },
              ]}
            >
              <Text
                style={[
                  styles.changeBadgeText,
                  {
                    color: isPositive ? colors.positive : colors.negative,
                    fontVariant: ['tabular-nums'],
                  },
                ]}
              >
                {`${changeSign}${payload.changePercent.toFixed(2)}%`}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* 2. THANH ĐIỀU KHIỂN LỚP CHỈ BÁO & CROSSHAIR READOUT */}
      <View style={styles.toolbarRow}>
        <View style={styles.indicatorToggleGroup}>
          <Pressable
            onPress={() => setShowMa20((v) => !v)}
            style={[
              styles.indicatorPill,
              {
                backgroundColor: showMa20 ? colors.inactivePillBg : 'transparent',
                borderColor: showMa20 ? colors.ma20Stroke : colors.border,
                opacity: showMa20 ? 1 : 0.55,
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <View style={[styles.legendDot, { backgroundColor: colors.ma20Stroke }]} />
            <Text
              style={[
                styles.indicatorPillText,
                { color: colors.textPrimary, fontFamily: colors.monoFont },
              ]}
            >
              MA20
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowMa50((v) => !v)}
            style={[
              styles.indicatorPill,
              {
                backgroundColor: showMa50 ? colors.inactivePillBg : 'transparent',
                borderColor: showMa50 ? colors.ma50Stroke : colors.border,
                opacity: showMa50 ? 1 : 0.55,
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <View style={[styles.legendDash, { backgroundColor: colors.ma50Stroke }]} />
            <Text
              style={[
                styles.indicatorPillText,
                { color: colors.textPrimary, fontFamily: colors.monoFont },
              ]}
            >
              MA50
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowRsi((v) => !v)}
            style={[
              styles.indicatorPill,
              {
                backgroundColor: showRsi ? colors.inactivePillBg : 'transparent',
                borderColor: showRsi ? colors.rsiStroke : colors.border,
                opacity: showRsi ? 1 : 0.55,
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Text
              style={[
                styles.indicatorPillText,
                { color: colors.textPrimary, fontFamily: colors.monoFont },
              ]}
            >
              RSI(14)
            </Text>
          </Pressable>
        </View>

        {/* Crosshair Readout (60fps live update on hover/drag) */}
        {activePoint && (
          <Text
            style={[
              styles.readoutText,
              {
                color: colors.textSecondary,
                fontFamily: colors.monoFont,
                fontVariant: ['tabular-nums'],
              },
            ]}
            numberOfLines={1}
          >
            {`${formatShortDate(activePoint.t)} · ${formatChartPrice(activePoint.c, payload.currency)}${
              showMa20 && activePoint.ma20 != null
                ? ` · MA20 ${formatAxisPrice(activePoint.ma20, payload.currency)}`
                : ''
            }${
              showRsi && activePoint.rsi14 != null ? ` · RSI ${activePoint.rsi14.toFixed(1)}` : ''
            }`}
          </Text>
        )}
      </View>

      {/* 3. KHUNG BIỂU ĐỒ GIÁ SVG TƯƠNG TÁC + 4. KHUNG PHỤ RSI(14) */}
      <View
        style={[
          styles.chartContainer,
          { backgroundColor: colors.chartBg, borderColor: colors.border },
        ]}
      >
        {Platform.OS === 'web' ? (
          <View style={styles.svgWrapper}>
            <svg
              viewBox={`0 0 ${svgWidth} ${priceHeight}`}
              style={{
                width: '100%',
                height: compact ? 156 : 196,
                display: 'block',
                touchAction: 'none',
                userSelect: 'none',
                cursor: 'crosshair',
              }}
              onPointerMove={handleSvgPointerMove}
              onMouseMove={handleSvgPointerMove}
              onPointerLeave={handleSvgPointerLeave}
              onMouseLeave={handleSvgPointerLeave}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colors.priceGradTop} />
                  <stop offset="100%" stopColor={colors.priceGradBottom} />
                </linearGradient>
              </defs>

              {/* Lưới ngang & nhãn trục Y */}
              {geometry.yTicks.map((tick, idx) => (
                <g key={`ytick-${idx}`}>
                  <line
                    x1={geometry.plotLeft}
                    y1={tick.y}
                    x2={geometry.plotRight}
                    y2={tick.y}
                    stroke={colors.gridLine}
                    strokeWidth="1"
                  />
                  <text
                    x={geometry.plotRight + 6}
                    y={tick.y + 3.5}
                    fill={colors.textMuted}
                    fontSize="10"
                    fontFamily={colors.monoFont}
                  >
                    {formatAxisPrice(tick.value, payload.currency)}
                  </text>
                </g>
              ))}

              {/* Dải gradient fill nhẹ bên dưới đường giá */}
              {geometry.areaPath ? (
                <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
              ) : null}

              {/* Đường MA50 (nét đứt trung tính) */}
              {showMa50 && geometry.ma50Path ? (
                <path
                  d={geometry.ma50Path}
                  fill="none"
                  stroke={colors.ma50Stroke}
                  strokeWidth="1.25"
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                />
              ) : null}

              {/* Đường MA20 (sắc ấm trầm Ember accent) */}
              {showMa20 && geometry.ma20Path ? (
                <path
                  d={geometry.ma20Path}
                  fill="none"
                  stroke={colors.ma20Stroke}
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              ) : null}

              {/* Đường giá chính sắc nét */}
              {geometry.pricePath ? (
                <path
                  d={geometry.pricePath}
                  fill="none"
                  stroke={colors.priceStroke}
                  strokeWidth="1.85"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* Đường gióng dọc Crosshair + Chấm sáng tại điểm đóng cửa */}
              {hoverIndex !== null && activeCoord ? (
                <g>
                  <line
                    x1={activeCoord.x}
                    y1={geometry.plotTop}
                    x2={activeCoord.x}
                    y2={geometry.plotBottom}
                    stroke={colors.crosshair}
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.y}
                    r="4"
                    fill={colors.priceStroke}
                    stroke={colors.chartBg}
                    strokeWidth="1.8"
                  />
                </g>
              ) : activeCoord ? (
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r="3"
                  fill={colors.priceStroke}
                />
              ) : null}
            </svg>

            {/* Khung phụ RSI(14) đồng bộ crosshair dọc */}
            {showRsi && (
              <View style={[styles.rsiDivider, { borderTopColor: colors.divider }]}>
                <svg
                  viewBox={`0 0 ${svgWidth} ${rsiHeight}`}
                  style={{
                    width: '100%',
                    height: compact ? 52 : 62,
                    display: 'block',
                    touchAction: 'none',
                    userSelect: 'none',
                    cursor: 'crosshair',
                  }}
                  onPointerMove={handleSvgPointerMove}
                  onMouseMove={handleSvgPointerMove}
                  onPointerLeave={handleSvgPointerLeave}
                  onMouseLeave={handleSvgPointerLeave}
                >
                  {/* Vùng tô siêu nhẹ 30-70 */}
                  <rect
                    x={geometry.plotLeft}
                    y={geometry.rsi70Y}
                    width={Math.max(1, geometry.plotRight - geometry.plotLeft)}
                    height={Math.max(1, geometry.rsi30Y - geometry.rsi70Y)}
                    fill={colors.rsiBandFill}
                  />
                  {/* Đường tham chiếu 70 & 30 */}
                  <line
                    x1={geometry.plotLeft}
                    y1={geometry.rsi70Y}
                    x2={geometry.plotRight}
                    y2={geometry.rsi70Y}
                    stroke={colors.rsiRefLine}
                    strokeWidth="0.9"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={geometry.plotRight + 6}
                    y={geometry.rsi70Y + 3}
                    fill={colors.textMuted}
                    fontSize="9"
                    fontFamily={colors.monoFont}
                  >
                    70
                  </text>
                  <line
                    x1={geometry.plotLeft}
                    y1={geometry.rsi30Y}
                    x2={geometry.plotRight}
                    y2={geometry.rsi30Y}
                    stroke={colors.rsiRefLine}
                    strokeWidth="0.9"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={geometry.plotRight + 6}
                    y={geometry.rsi30Y + 3}
                    fill={colors.textMuted}
                    fontSize="9"
                    fontFamily={colors.monoFont}
                  >
                    30
                  </text>

                  {/* Đường RSI(14) */}
                  {geometry.rsiPath ? (
                    <path
                      d={geometry.rsiPath}
                      fill="none"
                      stroke={colors.rsiStroke}
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}

                  {/* Đồng bộ Crosshair dọc trên RSI */}
                  {hoverIndex !== null && activeCoord ? (
                    <g>
                      <line
                        x1={activeCoord.x}
                        y1={4}
                        x2={activeCoord.x}
                        y2={rsiHeight - 4}
                        stroke={colors.crosshair}
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      {activeCoord.rsiY !== null ? (
                        <circle
                          cx={activeCoord.x}
                          cy={activeCoord.rsiY}
                          r="3.2"
                          fill={colors.rsiStroke}
                          stroke={colors.chartBg}
                          strokeWidth="1.4"
                        />
                      ) : null}
                    </g>
                  ) : null}
                </svg>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.nativeFallbackBox}>
            <Text style={[styles.nativeFallbackText, { color: colors.textSecondary }]}>
              {`${payload.symbol} (${payload.range}) • ${safePoints.length} phiên • Đóng cửa: ${formatChartPrice(
                payload.currentPrice,
                payload.currency
              )}`}
            </Text>
          </View>
        )}
      </View>

      {/* 5. DẢI 4 Ô THÔNG SỐ HUD (Responsive 4 cột trên tab rộng, 2x2 trên Split Screen) */}
      <View style={styles.metricsGrid}>
        <View
          style={[
            styles.metricTile,
            compact ? styles.metricTileCompact : styles.metricTileWide,
            { backgroundColor: colors.tileBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>ĐỈNH / ĐÁY KỲ</Text>
          <Text
            style={[
              styles.metricValue,
              { color: colors.textPrimary, fontVariant: ['tabular-nums'] },
            ]}
            numberOfLines={1}
          >
            {`${formatAxisPrice(summary.periodHigh, payload.currency)} / ${formatAxisPrice(
              summary.periodLow,
              payload.currency
            )}`}
          </Text>
          <Text
            style={[
              styles.metricSub,
              { color: colors.textSecondary, fontVariant: ['tabular-nums'] },
            ]}
            numberOfLines={1}
          >
            {`Cách đỉnh ${summary.drawdownFromHighPct.toFixed(1)}%`}
          </Text>
        </View>

        <View
          style={[
            styles.metricTile,
            compact ? styles.metricTileCompact : styles.metricTileWide,
            { backgroundColor: colors.tileBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>MA20 / MA50</Text>
          <Text
            style={[
              styles.metricValue,
              { color: colors.textPrimary, fontVariant: ['tabular-nums'] },
            ]}
            numberOfLines={1}
          >
            {`${summary.latestMa20 !== null ? formatAxisPrice(summary.latestMa20, payload.currency) : '—'} / ${
              summary.latestMa50 !== null ? formatAxisPrice(summary.latestMa50, payload.currency) : '—'
            }`}
          </Text>
          <Text style={[styles.metricSub, { color: colors.textSecondary }]} numberOfLines={1}>
            Đường trung bình trượt
          </Text>
        </View>

        <View
          style={[
            styles.metricTile,
            compact ? styles.metricTileCompact : styles.metricTileWide,
            { backgroundColor: colors.tileBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>XU HƯỚNG</Text>
          <Text style={[styles.metricValue, { color: colors.textPrimary }]} numberOfLines={1}>
            {summary.trendLabel}
          </Text>
          <Text style={[styles.metricSub, { color: colors.textSecondary }]} numberOfLines={1}>
            {crossTag || `Khung ${payload.range.toUpperCase()}`}
          </Text>
        </View>

        <View
          style={[
            styles.metricTile,
            compact ? styles.metricTileCompact : styles.metricTileWide,
            { backgroundColor: colors.tileBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>RSI(14)</Text>
          <Text
            style={[
              styles.metricValue,
              {
                color:
                  summary.rsiZone === 'OVERBOUGHT'
                    ? colors.negative
                    : summary.rsiZone === 'OVERSOLD'
                    ? colors.positive
                    : colors.textPrimary,
                fontVariant: ['tabular-nums'],
              },
            ]}
            numberOfLines={1}
          >
            {summary.latestRsi14 !== null ? summary.latestRsi14.toFixed(1) : '—'}
          </Text>
          <Text style={[styles.metricSub, { color: colors.textSecondary }]} numberOfLines={1}>
            {rsiZoneText}
          </Text>
        </View>
      </View>

      {/* 6. FOOTER THẺ (1 dòng tối giản: Nguồn + giờ cập nhật | ✦ J.A.R.V.I.S. phân tích kỹ thuật) */}
      <View style={[styles.footerRow, { borderTopColor: colors.divider }]}>
        <Pressable
          onPress={() => openExternalUrl(payload.source?.url)}
          style={({ hovered }: any) => [
            styles.sourceLinkBtn,
            { opacity: hovered ? 1 : 0.8 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <Text style={[styles.sourceText, { color: colors.textMuted }]} numberOfLines={1}>
            {`${payload.source?.title || 'Market Data'}${updatedClock ? ` • ${updatedClock}` : ''}`}
          </Text>
          <ExternalLink size={10} color={colors.textMuted} />
        </Pressable>

        {onAskJarvisTechnical && (
          <Pressable
            onPress={() => onAskJarvisTechnical(payload)}
            style={({ hovered, pressed }: any) => [
              styles.jarvisBtn,
              {
                backgroundColor: hovered || pressed ? colors.hoverBg : 'transparent',
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Sparkles size={12} color={colors.textPrimary} />
            <Text style={[styles.jarvisBtnText, { color: colors.textPrimary }]}>
              J.A.R.V.I.S. phân tích kỹ thuật
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    width: '100%',
  },
  headerSection: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  hudTagGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  hudLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  assetBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
  },
  assetBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rangeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  rangePill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  rangePillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  symbolToggleBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  symbolPickerPanel: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
    gap: 7,
  },
  symbolChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  symbolChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  symbolChipText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  symbolInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  symbolTextInput: {
    flex: 1,
    height: 30,
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 9,
    fontSize: 12,
  },
  symbolGoBtn: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbolGoBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  priceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  titleBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexShrink: 1,
  },
  displayName: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  symbolCode: {
    fontSize: 11,
    fontWeight: '600',
  },
  priceBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  currentPrice: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  changeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  changeBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 8,
    flexWrap: 'wrap',
  },
  indicatorToggleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  indicatorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendDash: {
    width: 8,
    height: 2,
    borderRadius: 1,
  },
  indicatorPillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  readoutText: {
    fontSize: 10.5,
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'right',
  },
  chartContainer: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  svgWrapper: {
    width: '100%',
  },
  rsiDivider: {
    borderTopWidth: 1,
  },
  nativeFallbackBox: {
    padding: 12,
  },
  nativeFallbackText: {
    fontSize: 12,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 9,
  },
  metricTile: {
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 2,
  },
  metricTileWide: {
    flexBasis: '23%',
    flexGrow: 1,
    minWidth: 118,
  },
  metricTileCompact: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 100,
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  metricSub: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    flexWrap: 'wrap',
  },
  sourceLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  sourceText: {
    fontSize: 11,
    fontWeight: '500',
  },
  jarvisBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  jarvisBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
