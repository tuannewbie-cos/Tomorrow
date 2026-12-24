// components/ElectronicsCalcCard.tsx — Tomorrow v4.34 (Day 38 — Phase 3 STEM Lab)
// Ember Monochrome Local (< 2ms) Electronics & Circuit Result Card with lightweight SVG schematics & KaTeX Pro.

import React, { useState, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { Zap, Copy, Check, AlertTriangle } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  RESISTOR_COLOR_TABLE,
  formatEngValue,
  type ElectronicsCalcResult,
  type ElectronicsToolKind,
  type ResistorColorId,
} from '../services/electronicsCalculatorService';
import { MathFormulaView } from './MathFormulaView';

export interface ElectronicsCalcCardProps {
  result: ElectronicsCalcResult;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  inModal?: boolean;
  onSaveToLab?: () => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const TOOL_LABEL_MAP: Record<ElectronicsToolKind, string> = {
  OHM_LAW: 'ĐỊNH LUẬT OHM',
  VOLTAGE_DIVIDER: 'PHÂN ÁP',
  RC_RLC_FILTER: 'LỌC RC / CỘNG HƯỞNG RLC',
  LED_RESISTOR: 'HẠN DÒNG LED',
  RESISTOR_COLOR: 'VẠCH MÀU ĐIỆN TRỞ',
  CAPACITOR_CODE: 'MÃ TỤ ĐIỆN EIA',
};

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

export const ElectronicsCalcCard: React.FC<ElectronicsCalcCardProps> = ({
  result,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  inModal = false,
  onSaveToLab,
}) => {
  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const highlightBg = isDark ? '#242429' : '#EBEBED';
  const strokeMain = isDark ? '#E4E4E7' : '#18181B';
  const strokeMuted = isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(24, 24, 27, 0.25)';
  const resistorBodyFill = isDark ? '#27272A' : '#E4E4E7';

  const [copied, setCopied] = useState(false);
  const [savedLab, setSavedLab] = useState(false);

  const handleCopySummary = useCallback(async () => {
    const lines = [
      `${result.title}${result.subtitle ? ` (${result.subtitle})` : ''}`,
      ...result.metrics.map((m) => `- ${m.label}: ${m.value}${m.sub ? ` (${m.sub})` : ''}`),
      `Công thức: ${result.formulaLatex}`,
      result.summaryText,
    ];
    if (result.warnings && result.warnings.length > 0) {
      lines.push(`Lưu ý: ${result.warnings.join('; ')}`);
    }
    const ok = await copyText(lines.join('\n'));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  }, [result]);

  const renderSchematicSvg = () => {
    const visual = result.visual;
    if (!visual) return null;
    const svgH = compact ? 78 : 88;
    const w = 360;
    const h = 86;
    const params = visual.params || {};

    if (Platform.OS !== 'web') {
      return (
        <View style={[styles.nativeVisualBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <Text style={[styles.nativeVisualText, { color: textSecondary, fontFamily: MONO_FONT }]}>
            {visual.caption || Object.entries(params).map(([k, v]) => `${k}=${v}`).join(' • ')}
          </Text>
        </View>
      );
    }

    // 1. Resistor IEC Color Bands SVG
    if (visual.type === 'resistor_bands' && visual.bands && visual.bands.length >= 3) {
      const bands = visual.bands;
      const is5 = bands.length === 5;
      const bandPositions = is5 ? [116, 140, 164, 188, 224] : [122, 150, 178, 222];

      return (
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: svgH, display: 'block' }}>
            {/* Axial leads */}
            <line x1="28" y1="40" x2="94" y2="40" stroke={strokeMain} strokeWidth="2.4" strokeLinecap="round" />
            <line x1="266" y1="40" x2="332" y2="40" stroke={strokeMain} strokeWidth="2.4" strokeLinecap="round" />
            {/* Resistor body */}
            <rect
              x="94"
              y="20"
              width="172"
              height="40"
              rx="11"
              fill={resistorBodyFill}
              stroke={strokeMain}
              strokeWidth="1.2"
            />
            {/* True IEC 60062 Color Bands */}
            {bands.map((b, idx) => {
              const def = RESISTOR_COLOR_TABLE[b as ResistorColorId];
              const fillHex = def?.hex || '#71717A';
              const x = bandPositions[idx] ?? 120 + idx * 24;
              const isWhiteOrBlack = b === 'white' || b === 'black';
              return (
                <g key={`band-${idx}`}>
                  <rect
                    x={x}
                    y="20.6"
                    width={is5 ? 12 : 14}
                    height="38.8"
                    fill={fillHex}
                    stroke={isWhiteOrBlack ? strokeMuted : 'none'}
                    strokeWidth={isWhiteOrBlack ? '0.6' : '0'}
                  />
                  <text
                    x={x + (is5 ? 6 : 7)}
                    y="75"
                    fill={textMuted}
                    fontSize="8.5"
                    textAnchor="middle"
                    fontFamily={MONO_FONT}
                  >
                    {def?.viName || b}
                  </text>
                </g>
              );
            })}
          </svg>
        </View>
      );
    }

    // 2. Filter / Resonance Frequency Response Curve SVG
    if (visual.type === 'filter_bode') {
      const mode = visual.filterMode || 'RC_LPF';
      const markerLabel =
        visual.fcHz !== undefined
          ? `fc = ${formatEngValue(visual.fcHz, 'Hz')}`
          : visual.f0Hz !== undefined
            ? `f₀ = ${formatEngValue(visual.f0Hz, 'Hz')}`
            : '';

      // Compute clean normalized Bode/resonance polyline in [46..328] x [16..64]
      const pts: string[] = [];
      const xStart = 46;
      const xEnd = 326;
      const yTop = 18;
      const yBot = 66;
      const midX = (xStart + xEnd) / 2;

      for (let i = 0; i <= 48; i++) {
        const t = i / 48; // 0..1 spanning 4 decades centered on fc/f0
        const logRatio = (t - 0.5) * 4; // -2 .. +2 decades
        const r = Math.pow(10, logRatio);
        let normY = 0;

        if (mode === 'RC_LPF') {
          const mag = 1 / Math.sqrt(1 + r * r);
          const db = Math.max(-32, 20 * Math.log10(Math.max(mag, 1e-4)));
          normY = -db / 32; // 0 at 0dB, 1 at -32dB
        } else if (mode === 'RC_HPF') {
          const mag = r / Math.sqrt(1 + r * r);
          const db = Math.max(-32, 20 * Math.log10(Math.max(mag, 1e-4)));
          normY = -db / 32;
        } else {
          // RLC bandpass-like resonance response centered at r=1
          const q = Math.max(0.5, Math.min(8, visual.qFactor ?? 2.5));
          const mag = 1 / Math.sqrt(1 + Math.pow(q * (r - 1 / r), 2));
          const db = Math.max(-32, 20 * Math.log10(Math.max(mag, 1e-4)));
          normY = -db / 32;
        }

        const px = xStart + t * (xEnd - xStart);
        const py = yTop + normY * (yBot - yTop);
        pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
      }

      const markerY = mode === 'RC_LPF' || mode === 'RC_HPF' ? yTop + (3.01 / 32) * (yBot - yTop) : yTop;

      return (
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: svgH, display: 'block' }}>
            {/* Axes */}
            <line x1={xStart} y1={yTop - 4} x2={xStart} y2={yBot} stroke={strokeMuted} strokeWidth="1" />
            <line x1={xStart} y1={yBot} x2={xEnd + 6} y2={yBot} stroke={strokeMuted} strokeWidth="1" />
            {/* Cutoff / resonance dashed guide */}
            <line
              x1={midX}
              y1={yTop - 4}
              x2={midX}
              y2={yBot}
              stroke={strokeMuted}
              strokeWidth="1"
              strokeDasharray="3,3"
            />
            {/* Response curve */}
            <polyline
              points={pts.join(' ')}
              fill="none"
              stroke={strokeMain}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Highlight dot */}
            <circle cx={midX} cy={markerY} r="3.4" fill={strokeMain} />
            {/* Labels */}
            <text x="40" y={yTop + 4} fill={textMuted} fontSize="8.5" textAnchor="end" fontFamily={MONO_FONT}>
              0dB
            </text>
            <text x="40" y={yBot} fill={textMuted} fontSize="8.5" textAnchor="end" fontFamily={MONO_FONT}>
              -32
            </text>
            <text x={midX} y="79" fill={textPrimary} fontSize="9.5" textAnchor="middle" fontFamily={MONO_FONT}>
              {markerLabel}
            </text>
            <text x={xEnd} y="79" fill={textMuted} fontSize="8.5" textAnchor="end" fontFamily={MONO_FONT}>
              log(f) →
            </text>
          </svg>
        </View>
      );
    }

    // 3. Voltage Divider Schematic SVG
    if (visual.type === 'divider') {
      return (
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: svgH, display: 'block' }}>
            {/* Vin node */}
            <circle cx="52" cy="24" r="3" fill={strokeMain} />
            <text x="42" y="27" fill={textPrimary} fontSize="10" textAnchor="end" fontFamily={MONO_FONT}>
              {params.Vin || 'Vin'}
            </text>
            {/* Wire to R1 */}
            <line x1="55" y1="24" x2="96" y2="24" stroke={strokeMain} strokeWidth="1.3" />
            <rect x="96" y="16" width="54" height="16" rx="2" fill="none" stroke={strokeMain} strokeWidth="1.3" />
            <text x="123" y="27.5" fill={textPrimary} fontSize="9" textAnchor="middle" fontFamily={MONO_FONT}>
              R1
            </text>
            <text x="123" y="12" fill={textMuted} fontSize="8.5" textAnchor="middle" fontFamily={MONO_FONT}>
              {params.R1 || ''}
            </text>
            {/* Midpoint node */}
            <line x1="150" y1="24" x2="210" y2="24" stroke={strokeMain} strokeWidth="1.3" />
            <circle cx="182" cy="24" r="2.8" fill={strokeMain} />
            {/* Vout branch */}
            <line x1="210" y1="24" x2="262" y2="24" stroke={strokeMain} strokeWidth="1.3" />
            <circle cx="264" cy="24" r="3" fill="none" stroke={strokeMain} strokeWidth="1.3" />
            <text x="274" y="27.5" fill={textPrimary} fontSize="10" fontFamily={MONO_FONT}>
              Vout={params.Vout || '?'}
            </text>
            {/* R2 vertical down to GND */}
            <line x1="182" y1="27" x2="182" y2="38" stroke={strokeMain} strokeWidth="1.3" />
            <rect x="166" y="38" width="32" height="24" rx="2" fill="none" stroke={strokeMain} strokeWidth="1.3" />
            <text x="182" y="53" fill={textPrimary} fontSize="9" textAnchor="middle" fontFamily={MONO_FONT}>
              R2
            </text>
            <text x="206" y="53" fill={textMuted} fontSize="8.5" fontFamily={MONO_FONT}>
              {params.R2 || ''}{params.RL ? ` ‖ RL ${params.RL}` : ''}
            </text>
            <line x1="182" y1="62" x2="182" y2="73" stroke={strokeMain} strokeWidth="1.3" />
            <line x1="172" y1="73" x2="192" y2="73" stroke={strokeMain} strokeWidth="1.4" />
            <line x1="176" y1="77" x2="188" y2="77" stroke={strokeMain} strokeWidth="1.2" />
          </svg>
        </View>
      );
    }

    // 4. LED Current-Limiting Schematic SVG
    if (visual.type === 'led') {
      return (
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: svgH, display: 'block' }}>
            <circle cx="48" cy="46" r="3" fill={strokeMain} />
            <text x="48" y="34" fill={textPrimary} fontSize="9.5" textAnchor="middle" fontFamily={MONO_FONT}>
              Vs {params.Vs || ''}
            </text>
            <line x1="51" y1="46" x2="94" y2="46" stroke={strokeMain} strokeWidth="1.3" />
            {/* Resistor */}
            <rect x="94" y="37" width="60" height="18" rx="2" fill="none" stroke={strokeMain} strokeWidth="1.3" />
            <text x="124" y="49" fill={textPrimary} fontSize="9" textAnchor="middle" fontFamily={MONO_FONT}>
              {params.R || 'R'}
            </text>
            <line x1="154" y1="46" x2="206" y2="46" stroke={strokeMain} strokeWidth="1.3" />
            {/* LED symbol */}
            <polygon points="206,34 206,58 228,46" fill="none" stroke={strokeMain} strokeWidth="1.4" />
            <line x1="228" y1="34" x2="228" y2="58" stroke={strokeMain} strokeWidth="1.5" />
            {/* Light arrows */}
            <line x1="216" y1="28" x2="226" y2="18" stroke={strokeMain} strokeWidth="1.1" />
            <line x1="226" y1="30" x2="236" y2="20" stroke={strokeMain} strokeWidth="1.1" />
            <text x="218" y="74" fill={textMuted} fontSize="8.5" textAnchor="middle" fontFamily={MONO_FONT}>
              Vf {params.Vf || ''} • {params.If || ''}
            </text>
            {/* To GND */}
            <line x1="228" y1="46" x2="294" y2="46" stroke={strokeMain} strokeWidth="1.3" />
            <line x1="294" y1="46" x2="294" y2="62" stroke={strokeMain} strokeWidth="1.3" />
            <line x1="284" y1="62" x2="304" y2="62" stroke={strokeMain} strokeWidth="1.4" />
            <line x1="288" y1="66" x2="300" y2="66" stroke={strokeMain} strokeWidth="1.2" />
            <text x="310" y="65" fill={textMuted} fontSize="8.5" fontFamily={MONO_FONT}>
              GND
            </text>
          </svg>
        </View>
      );
    }

    // 5. Capacitor Schematic SVG
    if (visual.type === 'capacitor') {
      return (
        <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: svgH, display: 'block' }}>
            <line x1="56" y1="42" x2="162" y2="42" stroke={strokeMain} strokeWidth="1.6" />
            <line x1="162" y1="20" x2="162" y2="64" stroke={strokeMain} strokeWidth="2.4" />
            <line x1="176" y1="20" x2="176" y2="64" stroke={strokeMain} strokeWidth="2.4" />
            <line x1="176" y1="42" x2="282" y2="42" stroke={strokeMain} strokeWidth="1.6" />
            <text x="169" y="14" fill={textPrimary} fontSize="10" textAnchor="middle" fontFamily={MONO_FONT}>
              {params.Code || ''} → {params.C || ''}
            </text>
            <text x="169" y="79" fill={textMuted} fontSize="8.5" textAnchor="middle" fontFamily={MONO_FONT}>
              {[params.Tol, params.Vmax].filter(Boolean).join(' • ') || 'EIA Capacitor Code'}
            </text>
          </svg>
        </View>
      );
    }

    // 6. Ohm's Law Simple Loop SVG
    return (
      <View style={[styles.svgBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: svgH, display: 'block' }}>
          {/* Source circle */}
          <circle cx="88" cy="44" r="16" fill="none" stroke={strokeMain} strokeWidth="1.3" />
          <text x="88" y="47.5" fill={textPrimary} fontSize="9.5" textAnchor="middle" fontFamily={MONO_FONT}>
            V
          </text>
          <text x="58" y="47.5" fill={textPrimary} fontSize="9" textAnchor="end" fontFamily={MONO_FONT}>
            {params.V || ''}
          </text>
          {/* Loop wires */}
          <polyline
            points="88,28 88,16 254,16 254,28"
            fill="none"
            stroke={strokeMain}
            strokeWidth="1.3"
          />
          <polyline
            points="88,60 88,72 254,72 254,60"
            fill="none"
            stroke={strokeMain}
            strokeWidth="1.3"
          />
          {/* Current arrow label */}
          <text x="171" y="12" fill={textMuted} fontSize="8.5" textAnchor="middle" fontFamily={MONO_FONT}>
            I = {params.I || ''} →
          </text>
          {/* Resistor box */}
          <rect x="242" y="28" width="24" height="32" rx="2" fill="none" stroke={strokeMain} strokeWidth="1.3" />
          <text x="254" y="47" fill={textPrimary} fontSize="9" textAnchor="middle" fontFamily={MONO_FONT}>
            R
          </text>
          <text x="274" y="41" fill={textPrimary} fontSize="9" fontFamily={MONO_FONT}>
            {params.R || ''}
          </text>
          <text x="274" y="54" fill={textMuted} fontSize="8.5" fontFamily={MONO_FONT}>
            P = {params.P || ''}
          </text>
        </svg>
      </View>
    );
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: inModal ? '100%' : compact ? '98%' : isDesktop ? 740 : '92%',
          width: inModal ? '100%' : compact ? '96%' : undefined,
        },
      ]}
    >
      {/* Header Strip */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          <Zap size={12} color={textSecondary} />
          <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
            ELECTRONICS LAB • {TOOL_LABEL_MAP[result.kind] || result.kind}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onSaveToLab && result.ok ? (
            <Pressable
              onPress={() => {
                onSaveToLab();
                setSavedLab(true);
                setTimeout(() => setSavedLab(false), 1500);
              }}
              style={({ pressed }) => [
                styles.copyBtn,
                { borderColor: subtleBorder, backgroundColor: innerBg },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.copyBtnText, { color: savedLab ? textPrimary : textSecondary }]}>
                {savedLab ? '✓ Đã lưu' : '+ Sổ tay Lab'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={handleCopySummary}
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
            {result.title}
          </Text>
          {result.subtitle ? (
            <Text style={[styles.subtitleText, { color: textMuted }]} numberOfLines={2}>
              {result.subtitle}
            </Text>
          ) : null}
        </View>

        {/* Error state */}
        {!result.ok ? (
          <View style={[styles.warningBox, { backgroundColor: innerBg, borderColor: borderCol }]}>
            <AlertTriangle size={13} color={textSecondary} />
            <Text style={[styles.warningText, { color: textPrimary }]}>
              {result.error || result.summaryText}
            </Text>
          </View>
        ) : (
          <>
            {/* Lightweight SVG Schematic / Bode / Color Bands */}
            {renderSchematicSvg()}

            {/* 2-4 Metrics Grid */}
            <View style={styles.metricsGrid}>
              {result.metrics.slice(0, 4).map((m, idx) => (
                <View
                  key={`metric-${idx}-${m.label}`}
                  style={[
                    styles.metricTile,
                    {
                      backgroundColor: m.highlight ? highlightBg : innerBg,
                      borderColor: m.highlight ? borderCol : subtleBorder,
                      minWidth: compact ? '46%' : 148,
                    },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: textMuted }]} numberOfLines={1}>
                    {m.label}
                  </Text>
                  <Text
                    selectable
                    style={[
                      styles.metricValue,
                      { color: textPrimary, fontFamily: MONO_FONT },
                    ]}
                    numberOfLines={2}
                  >
                    {m.value}
                  </Text>
                  {m.sub ? (
                    <Text style={[styles.metricSub, { color: textSecondary }]} numberOfLines={2}>
                      {m.sub}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>

            {/* Formula Block via KaTeX Pro (Day 32) */}
            {result.formulaLatex ? (
              <View style={[styles.formulaWrap, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
                <MathFormulaView
                  latex={result.formulaLatex}
                  displayMode
                  theme={theme}
                  compact={compact}
                  showCopyButton={!compact}
                />
              </View>
            ) : null}

            {/* Warnings Strip */}
            {result.warnings && result.warnings.length > 0 ? (
              <View style={[styles.warningBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
                <AlertTriangle size={12} color={textSecondary} style={{ marginTop: 2 }} />
                <View style={{ flex: 1, gap: 3 }}>
                  {result.warnings.map((w, i) => (
                    <Text key={`warn-${i}`} style={[styles.warningText, { color: textSecondary }]}>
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  engineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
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
  svgBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  nativeVisualBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  nativeVisualText: {
    fontSize: 11.5,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricTile: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  metricValue: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  metricSub: {
    fontSize: 11,
    lineHeight: 15,
  },
  formulaWrap: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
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
    lineHeight: 16,
    flex: 1,
  },
});
