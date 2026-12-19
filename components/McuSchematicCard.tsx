// components/McuSchematicCard.tsx — Tomorrow v4.35 (Day 39 — Phase 3 STEM Lab)
// Ember Monochrome Local (< 1ms) Microcontroller Pinout, Auto-Wiring & Block Diagram SVG/Mermaid Card.

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { Cpu, Copy, Check, AlertTriangle } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  MCU_BOARD_CATALOG,
  PERIPHERAL_CATALOG,
  hydrateMcuSchematicResult,
  type McuPinSpec,
  type McuSchematicResult,
  type PinProtocolFilter,
} from '../services/mcuPinoutService';

export interface McuSchematicCardProps {
  result: McuSchematicResult;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  inModal?: boolean;
  pinSearchQuery?: string;
}

type CardViewTab = 'svg' | 'mermaid' | 'code';

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const FILTER_CHIPS: ReadonlyArray<{ id: PinProtocolFilter; label: string }> = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'I2C', label: 'I2C' },
  { id: 'SPI', label: 'SPI' },
  { id: 'UART', label: 'UART' },
  { id: 'PWM', label: 'PWM' },
  { id: 'ADC', label: 'ADC' },
  { id: 'CAUTION', label: 'Cảnh báo' },
];

async function copyText(text: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function pinMatchesFilterAndSearch(
  pin: McuPinSpec,
  filter: PinProtocolFilter,
  search: string
): boolean {
  const filterMatch = filter === 'ALL' || pin.tags.includes(filter);
  const q = (search || '').trim().toLowerCase();
  if (!q) return filterMatch;
  const hay = [
    pin.label,
    pin.gpio || '',
    ...pin.functions,
    ...pin.tags,
    pin.fiveVoltTolerant ? '5v ft five volt tolerant' : '',
    pin.caution || '',
  ]
    .join(' ')
    .toLowerCase();
  return filterMatch && hay.includes(q);
}

export const McuSchematicCard: React.FC<McuSchematicCardProps> = ({
  result,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  inModal = false,
  pinSearchQuery = '',
}) => {
  const hydrated = useMemo(() => hydrateMcuSchematicResult(result), [result]);

  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeText = isDark ? '#111113' : '#FFFFFF';
  const strokeMain = isDark ? '#E4E4E7' : '#18181B';
  const strokeDim = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(24, 24, 27, 0.22)';
  const boardFill = isDark ? '#1D1D21' : '#EFEFF2';
  const blockFill = isDark ? '#1E1E22' : '#F4F4F6';
  const warnBg = isDark ? '#232328' : '#EFEFF2';

  const [viewTab, setViewTab] = useState<CardViewTab>('svg');
  const [activeFilter, setActiveFilter] = useState<PinProtocolFilter>(
    hydrated.filterProtocol || 'ALL'
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveFilter(hydrated.filterProtocol || 'ALL');
  }, [hydrated.boardId, hydrated.filterProtocol]);

  useEffect(() => {
    if (viewTab === 'code' && !hydrated.starterCode) {
      setViewTab('svg');
    }
  }, [viewTab, hydrated.starterCode]);

  const hasMermaid = Boolean(hydrated.mermaidCode);
  const hasCode = Boolean(hydrated.starterCode);

  const handleCopy = useCallback(async () => {
    let payload = '';
    if (viewTab === 'mermaid' && hydrated.mermaidCode) {
      payload = hydrated.mermaidCode;
    } else if (viewTab === 'code' && hydrated.starterCode) {
      payload = hydrated.starterCode;
    } else if (hydrated.mode === 'WIRING' && hydrated.connections) {
      payload = [
        `${hydrated.title}`,
        ...hydrated.connections.map(
          (c) => `- ${c.mcuPin} -> ${c.peripheralPin}${c.note ? ` (${c.note})` : ''}`
        ),
        ...(hydrated.warnings ? [`Lưu ý: ${hydrated.warnings.join(' | ')}`] : []),
      ].join('\n');
    } else if (hydrated.mode === 'BLOCK' && hydrated.mermaidCode) {
      payload = hydrated.mermaidCode;
    } else {
      payload = [
        hydrated.title,
        hydrated.subtitle || '',
        hydrated.summaryText,
        ...(hydrated.quickSpecs || []).map((q) => `- ${q.label}: ${q.value}`),
      ]
        .filter(Boolean)
        .join('\n');
    }

    const ok = await copyText(payload);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  }, [viewTab, hydrated]);

  // ---------------------------------------------------------------------------
  // SVG RENDERER 1: TWO-COLUMN MICROCONTROLLER PINOUT BOARD
  // ---------------------------------------------------------------------------
  const renderPinoutSvg = () => {
    const board = hydrated.boardId ? MCU_BOARD_CATALOG[hydrated.boardId] : undefined;
    if (!board) return null;

    const leftPins = board.pins
      .filter((p) => p.side === 'left')
      .sort((a, b) => a.order - b.order);
    const rightPins = board.pins
      .filter((p) => p.side === 'right')
      .sort((a, b) => a.order - b.order);
    const rows = Math.max(leftPins.length, rightPins.length);
    const rowH = 19;
    const padTop = 18;
    const svgW = 540;
    const svgH = padTop * 2 + rows * rowH;
    const boardX = 186;
    const boardW = 168;
    const boardY = 10;
    const boardH = svgH - 20;

    const isFiltered = activeFilter !== 'ALL' || pinSearchQuery.trim().length > 0;

    if (Platform.OS !== 'web') {
      const matched = board.pins.filter((p) =>
        pinMatchesFilterAndSearch(p, activeFilter, pinSearchQuery)
      );
      return (
        <View style={[styles.nativeBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          {matched.slice(0, 12).map((p) => (
            <Text key={p.id} style={[styles.nativeLine, { color: textPrimary, fontFamily: MONO_FONT }]}>
              {p.label}{p.gpio ? ` (${p.gpio})` : ''} — {p.functions.join(', ')}
            </Text>
          ))}
        </View>
      );
    }

    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.svgScroll}>
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder, minWidth: compact ? 420 : 500 }]}>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            style={{ width: '100%', height: Math.min(360, svgH), display: 'block' }}
          >
            {/* Central MCU Board Body */}
            <rect
              x={boardX}
              y={boardY}
              width={boardW}
              height={boardH}
              rx="10"
              fill={boardFill}
              stroke={strokeMain}
              strokeWidth="1.2"
            />
            {/* USB Port notch */}
            <rect
              x={boardX + boardW / 2 - 22}
              y={boardY - 2}
              width="44"
              height="12"
              rx="2"
              fill={innerBg}
              stroke={strokeMain}
              strokeWidth="1"
            />
            {/* Inner IC Chip */}
            <rect
              x={boardX + 34}
              y={svgH / 2 - 36}
              width={boardW - 68}
              height="72"
              rx="5"
              fill={innerBg}
              stroke={strokeDim}
              strokeWidth="1"
            />
            <text
              x={boardX + boardW / 2}
              y={svgH / 2 - 12}
              fill={textPrimary}
              fontSize="10.5"
              fontWeight="700"
              textAnchor="middle"
              fontFamily={MONO_FONT}
            >
              {board.shortName}
            </text>
            <text
              x={boardX + boardW / 2}
              y={svgH / 2 + 4}
              fill={textSecondary}
              fontSize="8.8"
              textAnchor="middle"
              fontFamily={MONO_FONT}
            >
              {board.mcuChip}
            </text>
            <text
              x={boardX + boardW / 2}
              y={svgH / 2 + 20}
              fill={textPrimary}
              fontSize="9"
              fontWeight="700"
              textAnchor="middle"
              fontFamily={MONO_FONT}
            >
              LOGIC {board.logicVoltage}V
            </text>

            {/* Left Column Pins */}
            {leftPins.map((pin, idx) => {
              const cy = padTop + idx * rowH + rowH / 2;
              const matched = pinMatchesFilterAndSearch(pin, activeFilter, pinSearchQuery);
              const opacity = !isFiltered || matched ? 1 : 0.24;
              const isCaution = pin.tags.includes('CAUTION');
              const primaryFn = pin.functions[0] || '';
              const labelStr = `${pin.label}${pin.gpio && pin.gpio !== pin.label ? `/${pin.gpio}` : ''}`;

              return (
                <g key={pin.id} opacity={opacity}>
                  {/* Board Pad */}
                  <circle
                    cx={boardX + 10}
                    cy={cy}
                    r={matched && isFiltered ? 3.4 : 2.6}
                    fill={matched && isFiltered ? strokeMain : innerBg}
                    stroke={strokeMain}
                    strokeWidth="1.1"
                  />
                  {/* Trace */}
                  <line
                    x1={boardX - 24}
                    y1={cy}
                    x2={boardX + 7}
                    y2={cy}
                    stroke={matched && isFiltered ? strokeMain : strokeDim}
                    strokeWidth={matched && isFiltered ? '1.4' : '1'}
                  />
                  {/* Pin Label */}
                  <text
                    x={boardX - 29}
                    y={cy + 3.2}
                    fill={textPrimary}
                    fontSize="9.2"
                    fontWeight={matched && isFiltered ? '700' : '600'}
                    textAnchor="end"
                    fontFamily={MONO_FONT}
                  >
                    {isCaution ? '! ' : ''}
                    {labelStr}
                  </text>
                  {/* Primary Function */}
                  <text
                    x="12"
                    y={cy + 3}
                    fill={textMuted}
                    fontSize="8.2"
                    textAnchor="start"
                    fontFamily={MONO_FONT}
                  >
                    {primaryFn.slice(0, 14)}
                    {pin.fiveVoltTolerant && board.logicVoltage === 3.3 ? ' [5V]' : ''}
                  </text>
                </g>
              );
            })}

            {/* Right Column Pins */}
            {rightPins.map((pin, idx) => {
              const cy = padTop + idx * rowH + rowH / 2;
              const matched = pinMatchesFilterAndSearch(pin, activeFilter, pinSearchQuery);
              const opacity = !isFiltered || matched ? 1 : 0.24;
              const isCaution = pin.tags.includes('CAUTION');
              const primaryFn = pin.functions[0] || '';
              const labelStr = `${pin.label}${pin.gpio && pin.gpio !== pin.label ? `/${pin.gpio}` : ''}`;

              return (
                <g key={pin.id} opacity={opacity}>
                  {/* Board Pad */}
                  <circle
                    cx={boardX + boardW - 10}
                    cy={cy}
                    r={matched && isFiltered ? 3.4 : 2.6}
                    fill={matched && isFiltered ? strokeMain : innerBg}
                    stroke={strokeMain}
                    strokeWidth="1.1"
                  />
                  {/* Trace */}
                  <line
                    x1={boardX + boardW - 7}
                    y1={cy}
                    x2={boardX + boardW + 24}
                    y2={cy}
                    stroke={matched && isFiltered ? strokeMain : strokeDim}
                    strokeWidth={matched && isFiltered ? '1.4' : '1'}
                  />
                  {/* Pin Label */}
                  <text
                    x={boardX + boardW + 29}
                    y={cy + 3.2}
                    fill={textPrimary}
                    fontSize="9.2"
                    fontWeight={matched && isFiltered ? '700' : '600'}
                    textAnchor="start"
                    fontFamily={MONO_FONT}
                  >
                    {labelStr}
                    {isCaution ? ' !' : ''}
                  </text>
                  {/* Primary Function */}
                  <text
                    x={svgW - 10}
                    y={cy + 3}
                    fill={textMuted}
                    fontSize="8.2"
                    textAnchor="end"
                    fontFamily={MONO_FONT}
                  >
                    {pin.fiveVoltTolerant && board.logicVoltage === 3.3 ? '[5V] ' : ''}
                    {primaryFn.slice(0, 14)}
                  </text>
                </g>
              );
            })}
          </svg>
        </View>
      </ScrollView>
    );
  };

  // ---------------------------------------------------------------------------
  // SVG RENDERER 2: 2-BLOCK WIRING SCHEMATIC
  // ---------------------------------------------------------------------------
  const renderWiringSvg = () => {
    const connections = hydrated.connections || [];
    if (connections.length === 0) return null;

    const board = hydrated.boardId ? MCU_BOARD_CATALOG[hydrated.boardId] : undefined;
    const per = hydrated.peripheralId ? PERIPHERAL_CATALOG[hydrated.peripheralId] : undefined;
    const mcuLabel = board ? `${board.shortName} (${board.logicVoltage}V)` : 'Vi điều khiển';
    const perLabel = per ? per.shortName : 'Cảm biến / Ngoại vi';

    const rowH = 26;
    const headerH = 34;
    const svgW = 540;
    const svgH = headerH + connections.length * rowH + 18;
    const leftBoxX = 14;
    const leftBoxW = 172;
    const rightBoxX = 354;
    const rightBoxW = 172;

    if (Platform.OS !== 'web') {
      return (
        <View style={[styles.nativeBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          {connections.map((c, idx) => (
            <Text key={`nw-${idx}`} style={[styles.nativeLine, { color: textPrimary, fontFamily: MONO_FONT }]}>
              {c.mcuPin}  →  {c.peripheralPin}  [{c.signalType}]
            </Text>
          ))}
        </View>
      );
    }

    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.svgScroll}>
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder, minWidth: compact ? 420 : 480 }]}>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            style={{ width: '100%', height: Math.min(260, svgH), display: 'block' }}
          >
            {/* Left MCU Block */}
            <rect
              x={leftBoxX}
              y="10"
              width={leftBoxW}
              height={svgH - 20}
              rx="8"
              fill={boardFill}
              stroke={strokeMain}
              strokeWidth="1.2"
            />
            <text
              x={leftBoxX + leftBoxW / 2}
              y="28"
              fill={textPrimary}
              fontSize="9.8"
              fontWeight="700"
              textAnchor="middle"
              fontFamily={MONO_FONT}
            >
              {mcuLabel.slice(0, 22)}
            </text>
            <line
              x1={leftBoxX + 8}
              y1="35"
              x2={leftBoxX + leftBoxW - 8}
              y2="35"
              stroke={strokeDim}
              strokeWidth="0.9"
            />

            {/* Right Peripheral Block */}
            <rect
              x={rightBoxX}
              y="10"
              width={rightBoxW}
              height={svgH - 20}
              rx="8"
              fill={blockFill}
              stroke={strokeMain}
              strokeWidth="1.2"
            />
            <text
              x={rightBoxX + rightBoxW / 2}
              y="28"
              fill={textPrimary}
              fontSize="9.8"
              fontWeight="700"
              textAnchor="middle"
              fontFamily={MONO_FONT}
            >
              {perLabel.slice(0, 22)}
            </text>
            <line
              x1={rightBoxX + 8}
              y1="35"
              x2={rightBoxX + rightBoxW - 8}
              y2="35"
              stroke={strokeDim}
              strokeWidth="0.9"
            />

            {/* Connections */}
            {connections.map((conn, idx) => {
              const y = headerH + 14 + idx * rowH;
              const x1 = leftBoxX + leftBoxW;
              const x2 = rightBoxX;
              const midX = (x1 + x2) / 2;

              const strokeW =
                conn.signalType === 'POWER'
                  ? '2.2'
                  : conn.signalType === 'GND'
                    ? '1.6'
                    : conn.signalType === 'BUS'
                      ? '1.5'
                      : '1.2';
              const dashArray =
                conn.signalType === 'GND'
                  ? '5,3'
                  : conn.signalType === 'PWM'
                    ? '6,2,2,2'
                    : undefined;

              return (
                <g key={`wire-${idx}`}>
                  {/* MCU pin label */}
                  <text
                    x={x1 - 12}
                    y={y + 3.5}
                    fill={textPrimary}
                    fontSize="9"
                    fontWeight="600"
                    textAnchor="end"
                    fontFamily={MONO_FONT}
                  >
                    {conn.mcuPin.slice(0, 20)}
                  </text>
                  <circle cx={x1} cy={y} r="3" fill={strokeMain} />

                  {/* Wire line */}
                  <path
                    d={`M ${x1 + 3} ${y} C ${midX - 18} ${y}, ${midX + 18} ${y}, ${x2 - 3} ${y}`}
                    fill="none"
                    stroke={strokeMain}
                    strokeWidth={strokeW}
                    strokeDasharray={dashArray}
                  />
                  {/* Signal pill in center */}
                  <rect
                    x={midX - 24}
                    y={y - 7.5}
                    width="48"
                    height="15"
                    rx="4"
                    fill={innerBg}
                    stroke={strokeDim}
                    strokeWidth="0.8"
                  />
                  <text
                    x={midX}
                    y={y + 3}
                    fill={textSecondary}
                    fontSize="7.8"
                    fontWeight="700"
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                  >
                    {conn.signalType}
                  </text>

                  {/* Peripheral pin label */}
                  <circle cx={x2} cy={y} r="3" fill={strokeMain} />
                  <text
                    x={x2 + 12}
                    y={y + 3.5}
                    fill={textPrimary}
                    fontSize="9"
                    fontWeight="600"
                    textAnchor="start"
                    fontFamily={MONO_FONT}
                  >
                    {conn.peripheralPin.slice(0, 20)}
                  </text>
                </g>
              );
            })}
          </svg>
        </View>
      </ScrollView>
    );
  };

  // ---------------------------------------------------------------------------
  // SVG RENDERER 3: SYSTEM BLOCK DIAGRAM
  // ---------------------------------------------------------------------------
  const renderBlockSvg = () => {
    const stages = hydrated.blockStages || [];
    if (stages.length === 0) return null;

    if (Platform.OS !== 'web') {
      return (
        <View style={[styles.nativeBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <Text style={[styles.nativeLine, { color: textPrimary, fontFamily: MONO_FONT }]}>
            {stages.map((s) => s.label).join(' → ')}
          </Text>
        </View>
      );
    }

    const boxW = 122;
    const boxH = 54;
    const gap = 28;
    const padX = 16;
    const svgW = Math.max(420, padX * 2 + stages.length * boxW + (stages.length - 1) * gap);
    const svgH = 92;

    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.svgScroll}>
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder, minWidth: compact ? 380 : 460 }]}>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            style={{ width: '100%', height: 94, display: 'block' }}
          >
            {stages.map((st, idx) => {
              const x = padX + idx * (boxW + gap);
              const y = 19;
              const isLast = idx === stages.length - 1;
              const arrowStart = x + boxW;
              const arrowEnd = x + boxW + gap - 4;
              const midY = y + boxH / 2;

              return (
                <g key={`blk-${st.id}-${idx}`}>
                  <rect
                    x={x}
                    y={y}
                    width={boxW}
                    height={boxH}
                    rx="8"
                    fill={blockFill}
                    stroke={strokeMain}
                    strokeWidth="1.2"
                  />
                  <text
                    x={x + boxW / 2}
                    y={st.detail ? y + 23 : y + 31}
                    fill={textPrimary}
                    fontSize="9.4"
                    fontWeight="700"
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                  >
                    {st.label.slice(0, 18)}
                  </text>
                  {st.detail ? (
                    <text
                      x={x + boxW / 2}
                      y={y + 39}
                      fill={textMuted}
                      fontSize="7.8"
                      textAnchor="middle"
                      fontFamily={MONO_FONT}
                    >
                      {st.detail.slice(0, 21)}
                    </text>
                  ) : null}

                  {!isLast ? (
                    <g>
                      <line
                        x1={arrowStart}
                        y1={midY}
                        x2={arrowEnd}
                        y2={midY}
                        stroke={strokeMain}
                        strokeWidth="1.3"
                      />
                      <polygon
                        points={`${arrowEnd},${midY - 3.5} ${arrowEnd + 5},${midY} ${arrowEnd},${midY + 3.5}`}
                        fill={strokeMain}
                      />
                    </g>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </View>
      </ScrollView>
    );
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: inModal ? '100%' : compact ? '98%' : isDesktop ? 750 : '92%',
          width: inModal ? '100%' : compact ? '96%' : undefined,
        },
      ]}
    >
      {/* Top Header Strip */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          <Cpu size={12} color={textSecondary} />
          <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
            HARDWARE LAB • {hydrated.mode}
          </Text>
        </View>

        <View style={styles.headerRight}>
          {/* Mode Switch Tabs */}
          <View style={[styles.tabStrip, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
            <Pressable
              onPress={() => setViewTab('svg')}
              style={[
                styles.tabBtn,
                viewTab === 'svg' && { backgroundColor: activeBg },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.tabText, { color: viewTab === 'svg' ? activeText : textSecondary }]}>
                Sơ đồ SVG
              </Text>
            </Pressable>
            {hasMermaid ? (
              <Pressable
                onPress={() => setViewTab('mermaid')}
                style={[
                  styles.tabBtn,
                  viewTab === 'mermaid' && { backgroundColor: activeBg },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.tabText, { color: viewTab === 'mermaid' ? activeText : textSecondary }]}>
                  Mermaid
                </Text>
              </Pressable>
            ) : null}
            {hasCode ? (
              <Pressable
                onPress={() => setViewTab('code')}
                style={[
                  styles.tabBtn,
                  viewTab === 'code' && { backgroundColor: activeBg },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.tabText, { color: viewTab === 'code' ? activeText : textSecondary }]}>
                  Code mẫu
                </Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={handleCopy}
            style={({ pressed }) => [
              styles.copyBtn,
              { borderColor: subtleBorder, backgroundColor: innerBg },
              pressed && { opacity: 0.72 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            {copied ? <Check size={11} color={textPrimary} /> : <Copy size={11} color={textSecondary} />}
            <Text style={[styles.copyBtnText, { color: copied ? textPrimary : textSecondary }]}>
              {copied ? 'Đã chép' : 'Sao chép'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.contentStack}>
        {/* Title & Subtitle */}
        <View style={styles.titleBlock}>
          <Text style={[styles.titleText, { color: textPrimary }]} numberOfLines={2}>
            {hydrated.title}
          </Text>
          {hydrated.subtitle ? (
            <Text style={[styles.subtitleText, { color: textMuted }]} numberOfLines={2}>
              {hydrated.subtitle}
            </Text>
          ) : null}
        </View>

        {!hydrated.ok ? (
          <View style={[styles.warningBox, { backgroundColor: warnBg, borderColor: borderCol }]}>
            <AlertTriangle size={13} color={textPrimary} />
            <Text style={[styles.warningText, { color: textPrimary }]}>
              {hydrated.error || hydrated.summaryText}
            </Text>
          </View>
        ) : (
          <>
            {/* Tab 1: SVG View */}
            {viewTab === 'svg' ? (
              <>
                {/* Protocol Filter Chips for PINOUT mode (0-token) */}
                {hydrated.mode === 'PINOUT' ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {FILTER_CHIPS.map((chip) => {
                      const isActive = activeFilter === chip.id;
                      return (
                        <Pressable
                          key={chip.id}
                          onPress={() => setActiveFilter(chip.id)}
                          style={[
                            styles.filterChip,
                            {
                              backgroundColor: isActive ? activeBg : innerBg,
                              borderColor: isActive ? activeBg : subtleBorder,
                            },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              { color: isActive ? activeText : textSecondary },
                            ]}
                          >
                            {chip.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}

                {/* Render matching SVG diagram */}
                {hydrated.mode === 'PINOUT' ? renderPinoutSvg() : null}
                {hydrated.mode === 'WIRING' ? renderWiringSvg() : null}
                {hydrated.mode === 'BLOCK' ? renderBlockSvg() : null}

                {/* Compact Wiring Table */}
                {hydrated.mode === 'WIRING' && hydrated.connections && hydrated.connections.length > 0 ? (
                  <View style={[styles.tableBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
                    <View style={[styles.tableHeader, { borderBottomColor: subtleBorder }]}>
                      <Text style={[styles.th, { color: textMuted, flex: 1.2 }]}>Chân MCU</Text>
                      <Text style={[styles.th, { color: textMuted, flex: 1 }]}>Chân Ngoại vi</Text>
                      <Text style={[styles.th, { color: textMuted, flex: 1.3 }]}>Ghi chú</Text>
                    </View>
                    {hydrated.connections.map((c, idx) => (
                      <View
                        key={`row-${idx}`}
                        style={[
                          styles.tableRow,
                          idx < hydrated.connections!.length - 1 && { borderBottomWidth: 1, borderBottomColor: subtleBorder },
                        ]}
                      >
                        <Text
                          selectable
                          style={[styles.td, { color: textPrimary, fontFamily: MONO_FONT, flex: 1.2, fontWeight: '600' }]}
                        >
                          {c.mcuPin}
                        </Text>
                        <Text
                          selectable
                          style={[styles.td, { color: textPrimary, fontFamily: MONO_FONT, flex: 1 }]}
                        >
                          → {c.peripheralPin}
                        </Text>
                        <Text style={[styles.td, { color: textSecondary, flex: 1.3 }]}>
                          {c.note || c.signalType}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* Quick Specs Grid for PINOUT */}
                {hydrated.mode === 'PINOUT' && hydrated.quickSpecs && hydrated.quickSpecs.length > 0 ? (
                  <View style={styles.specsGrid}>
                    {hydrated.quickSpecs.slice(0, 4).map((q, idx) => (
                      <View
                        key={`spec-${idx}`}
                        style={[
                          styles.specTile,
                          {
                            backgroundColor: innerBg,
                            borderColor: subtleBorder,
                            minWidth: compact ? '46%' : 148,
                          },
                        ]}
                      >
                        <Text style={[styles.specLabel, { color: textMuted }]} numberOfLines={1}>
                          {q.label}
                        </Text>
                        <Text
                          selectable
                          style={[styles.specValue, { color: textPrimary, fontFamily: MONO_FONT }]}
                          numberOfLines={2}
                        >
                          {q.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}

            {/* Tab 2: Mermaid Source View */}
            {viewTab === 'mermaid' && hydrated.mermaidCode ? (
              <ScrollView
                horizontal
                style={[styles.codeBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}
              >
                <Text selectable style={[styles.codeText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                  {hydrated.mermaidCode}
                </Text>
              </ScrollView>
            ) : null}

            {/* Tab 3: Starter Code View */}
            {viewTab === 'code' && hydrated.starterCode ? (
              <ScrollView
                horizontal
                style={[styles.codeBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}
              >
                <Text selectable style={[styles.codeText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                  {hydrated.starterCode}
                </Text>
              </ScrollView>
            ) : null}

            {/* Hardware Safety Warning Strip (High-Contrast Monochrome) */}
            {hydrated.warnings && hydrated.warnings.length > 0 ? (
              <View style={[styles.warningBox, { backgroundColor: warnBg, borderColor: borderCol }]}>
                <AlertTriangle size={13} color={textPrimary} style={{ marginTop: 2 }} />
                <View style={{ flex: 1, gap: 4 }}>
                  {hydrated.warnings.map((w, i) => (
                    <Text key={`w-${i}`} style={[styles.warningText, { color: textPrimary }]}>
                      {w}
                    </Text>
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  engineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  tabStrip: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  tabBtn: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tabText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  copyBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  contentStack: {
    padding: 12,
    gap: 10,
  },
  titleBlock: {
    gap: 2,
  },
  titleText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitleText: {
    fontSize: 12,
    fontWeight: '500',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  svgScroll: {
    width: '100%',
  },
  svgBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 6,
    width: '100%',
    overflow: 'hidden',
  },
  nativeBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  nativeLine: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  tableBox: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    gap: 8,
  },
  th: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 8,
    alignItems: 'center',
  },
  td: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  specsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  specTile: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  specLabel: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  specValue: {
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
  },
  codeBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    maxHeight: 260,
  },
  codeText: {
    fontSize: 11.5,
    lineHeight: 18,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  warningText: {
    fontSize: 11.5,
    lineHeight: 16.5,
    fontWeight: '500',
  },
});
