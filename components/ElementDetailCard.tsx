// components/ElementDetailCard.tsx — Tomorrow v4.32 (Day 36 — Phase 3 STEM Lab)
// Ember Monochrome 118-Element IUPAC Detail & Bond Comparison Card.
// Renders KaTeX electron configuration (Day 32 MathFormulaView), mini SVG Bohr shell diagram,
// technical periodic specs, and Δχ Pauling bond comparison.

import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { Atom, ArrowLeftRight, Sparkles } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import {
  CATEGORY_LABELS_VI,
  PHASE_LABELS_VI,
  compareElementBonding,
  getElementByZ,
  type PeriodicElement,
} from '../services/periodicTableService';

export interface ElementDetailCardProps {
  elementZ?: number;
  compareZ?: [number, number];
  element?: PeriodicElement;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  inModal?: boolean;
  onStartCompare?: (el: PeriodicElement) => void;
  onAskTomorrow?: (prompt: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const SHELL_LETTERS = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];

/**
 * Mini Bohr Electron Shell SVG Diagram (pure web <svg> with clean native fallback).
 */
const BohrShellDiagram: React.FC<{
  symbol: string;
  shells: number[];
  isDark: boolean;
  size?: number;
}> = ({ symbol, shells, isDark, size = 104 }) => {
  const cx = size / 2;
  const cy = size / 2;
  const ringCount = Math.max(1, shells.length);
  const innerR = 14;
  const maxR = size / 2 - 7;
  const stepR = ringCount > 1 ? (maxR - innerR) / ringCount : maxR - innerR;

  const ringStroke = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(17, 17, 19, 0.16)';
  const dotFill = isDark ? '#F4F4F5' : '#111113';
  const coreBg = isDark ? '#242429' : '#EBEBED';
  const coreStroke = isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(17, 17, 19, 0.22)';
  const coreText = isDark ? '#FFFFFF' : '#111113';

  if (Platform.OS !== 'web') {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: coreStroke,
          backgroundColor: coreBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: coreText, fontWeight: '700', fontSize: 14 }}>{symbol}</Text>
        <Text style={{ color: isDark ? '#A1A1AA' : '#52525B', fontSize: 9.5, fontFamily: MONO_FONT }}>
          {shells.join('-')}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {shells.map((eCount, sIdx) => {
          const r = innerR + (sIdx + 1) * stepR;
          const dots: React.ReactNode[] = [];
          const capped = Math.min(eCount, 32);
          for (let k = 0; k < capped; k++) {
            const angle = (2 * Math.PI * k) / capped - Math.PI / 2;
            const dx = cx + r * Math.cos(angle);
            const dy = cy + r * Math.sin(angle);
            dots.push(
              <circle
                key={`e-${sIdx}-${k}`}
                cx={dx.toFixed(2)}
                cy={dy.toFixed(2)}
                r={ringCount >= 6 ? 1.8 : 2.3}
                fill={dotFill}
              />
            );
          }
          return (
            <g key={`shell-${sIdx}`}>
              <circle cx={cx} cy={cy} r={r.toFixed(2)} fill="none" stroke={ringStroke} strokeWidth={1} />
              {dots}
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={11.5} fill={coreBg} stroke={coreStroke} strokeWidth={1.1} />
        <text
          x={cx}
          y={cy + 3.8}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="700"
          fill={coreText}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, sans-serif"
        >
          {symbol}
        </text>
      </svg>
    </View>
  );
};

export const ElementDetailCard: React.FC<ElementDetailCardProps> = ({
  elementZ,
  compareZ,
  element: propElement,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  inModal = false,
  onStartCompare,
  onAskTomorrow,
}) => {
  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const pillBg = isDark ? '#242429' : '#EBEBED';

  // Comparison mode
  if (compareZ && compareZ.length === 2) {
    const elA = getElementByZ(compareZ[0]);
    const elB = getElementByZ(compareZ[1]);
    if (!elA || !elB) return null;
    const cmp = compareElementBonding(elA.symbol, elB.symbol);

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
        <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
          <View style={styles.headerLeft}>
            <ArrowLeftRight size={12} color={textSecondary} />
            <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
              SO SÁNH LIÊN KẾT & ĐỘ ÂM ĐIỆN (PAULING)
            </Text>
          </View>
          {onAskTomorrow ? (
            <Pressable
              onPress={() =>
                onAskTomorrow(
                  `Giải thích chi tiết liên kết giữa ${elA.symbol} và ${elB.symbol} (Δχ = ${cmp.deltaElectronegativity ?? 'N/A'})`
                )
              }
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Sparkles size={10} color={textPrimary} />
              <Text style={[styles.miniBtnText, { color: textPrimary }]}>Hỏi Tomorrow ↗</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.bodyBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
          <View style={styles.compareRow}>
            {[elA, elB].map((el, idx) => (
              <View
                key={`cmp-${el.Z}-${idx}`}
                style={[styles.compareTile, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}
              >
                <View style={styles.tileTopRow}>
                  <Text style={[styles.zBadge, { color: textMuted, fontFamily: MONO_FONT }]}>
                    {`Z=${el.Z}`}
                  </Text>
                  <Text style={[styles.massSmall, { color: textMuted, fontFamily: MONO_FONT }]}>
                    {`${el.atomicMass} u`}
                  </Text>
                </View>
                <Text style={[styles.compareSymbol, { color: textPrimary }]}>{el.symbol}</Text>
                <Text style={[styles.compareName, { color: textSecondary }]} numberOfLines={1}>
                  {el.nameVi}
                </Text>
                <Text style={[styles.compareChi, { color: textPrimary, fontFamily: MONO_FONT }]}>
                  {`χ = ${el.electronegativity !== null ? el.electronegativity.toFixed(2) : 'N/A'}`}
                </Text>
              </View>
            ))}
          </View>

          <View style={[styles.deltaBanner, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
            <View style={styles.deltaTop}>
              <Text style={[styles.deltaLabel, { color: textMuted }]}>Hiệu độ âm điện Δχ</Text>
              <Text style={[styles.deltaValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                {cmp.deltaElectronegativity !== null ? cmp.deltaElectronegativity.toFixed(2) : 'N/A'}
              </Text>
            </View>
            <Text style={[styles.bondResultText, { color: textPrimary }]}>
              {cmp.classificationVi}
            </Text>
            <Text style={[styles.bondNoteText, { color: textSecondary }]}>
              {cmp.polarityNote}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // Single Element Mode
  const el = propElement || (elementZ ? getElementByZ(elementZ) : null);
  if (!el) return null;

  const shellLabel = el.shells
    .map((n, idx) => `${SHELL_LETTERS[idx] || `L${idx + 1}`}:${n}`)
    .join('  ');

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
      {/* Header Row */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          <Atom size={12} color={textSecondary} />
          <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
            {`BẢNG TUẦN HOÀN IUPAC • Z = ${el.Z}`}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {onStartCompare ? (
            <Pressable
              onPress={() => onStartCompare(el)}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <ArrowLeftRight size={10} color={textSecondary} />
              <Text style={[styles.miniBtnText, { color: textSecondary }]}>So sánh Δχ</Text>
            </Pressable>
          ) : null}

          {onAskTomorrow ? (
            <Pressable
              onPress={() =>
                onAskTomorrow(
                  `Phân tích tính chất hóa học đặc trưng và ứng dụng quan trọng của nguyên tố ${el.nameVi} (${el.symbol}, Z=${el.Z})`
                )
              }
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Sparkles size={10} color={textPrimary} />
              <Text style={[styles.miniBtnText, { color: textPrimary }]}>Hỏi Tomorrow ↗</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Main Content Body */}
      <View style={[styles.bodyBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
        <View style={styles.heroRow}>
          {/* Element Square Tile */}
          <View style={[styles.elementTile, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
            <View style={styles.tileTopRow}>
              <Text style={[styles.zBadge, { color: textPrimary, fontFamily: MONO_FONT }]}>
                {el.Z}
              </Text>
              <Text style={[styles.massSmall, { color: textMuted, fontFamily: MONO_FONT }]}>
                {el.atomicMass}
              </Text>
            </View>
            <Text style={[styles.bigSymbol, { color: textPrimary }]}>{el.symbol}</Text>
            <Text style={[styles.tileNameVi, { color: textPrimary }]} numberOfLines={1}>
              {el.nameVi}
            </Text>
            <Text style={[styles.tileNameEn, { color: textMuted }]} numberOfLines={1}>
              {el.nameEn}
            </Text>
          </View>

          {/* Electron Config + Category Info */}
          <View style={styles.heroMeta}>
            <View style={[styles.categoryPill, { backgroundColor: pillBg, borderColor: subtleBorder }]}>
              <Text style={[styles.categoryText, { color: textPrimary }]} numberOfLines={1}>
                {CATEGORY_LABELS_VI[el.category]}
              </Text>
            </View>

            <View style={styles.configBlock}>
              <Text style={[styles.metricLabel, { color: textMuted }]}>Cấu hình electron</Text>
              <MathFormulaView
                latex={el.electronConfigLatex}
                displayMode={false}
                theme={theme}
                compact={compact}
                showCopyButton={false}
              />
            </View>

            <Text style={[styles.shellText, { color: textSecondary, fontFamily: MONO_FONT }]} selectable>
              {`Lớp vỏ (${el.shells.length}): ${shellLabel}`}
            </Text>
          </View>

          {/* Mini SVG Bohr Shell Diagram */}
          {!compact ? (
            <View style={styles.bohrWrap}>
              <BohrShellDiagram symbol={el.symbol} shells={el.shells} isDark={isDark} size={96} />
            </View>
          ) : null}
        </View>

        {/* Compact Technical Specs Strip */}
        <View style={styles.specsGrid}>
          <View style={[styles.specCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Chu kỳ • Nhóm • Khối</Text>
            <Text style={[styles.specValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
              {`CK ${el.period} • N${el.group ?? 'f'} • ${el.block}`}
            </Text>
          </View>

          <View style={[styles.specCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Độ âm điện (Pauling)</Text>
            <Text style={[styles.specValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
              {el.electronegativity !== null ? el.electronegativity.toFixed(2) : '—'}
            </Text>
          </View>

          <View style={[styles.specCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Số oxi hóa</Text>
            <Text style={[styles.specValue, { color: textPrimary, fontFamily: MONO_FONT }]} numberOfLines={1}>
              {el.oxidationStates}
            </Text>
          </View>

          <View style={[styles.specCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
            <Text style={[styles.metricLabel, { color: textMuted }]}>Trạng thái STP</Text>
            <Text style={[styles.specValue, { color: textPrimary }]}>
              {PHASE_LABELS_VI[el.phaseAtSTP]}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  engineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  miniBtnText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  bodyBox: {
    margin: 8,
    padding: 10,
    borderRadius: 9,
    borderWidth: 1,
    gap: 10,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  elementTile: {
    width: 86,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
  },
  tileTopRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  zBadge: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  massSmall: {
    fontSize: 9.5,
  },
  bigSymbol: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginVertical: 1,
  },
  tileNameVi: {
    fontSize: 11,
    fontWeight: '600',
  },
  tileNameEn: {
    fontSize: 9.5,
  },
  heroMeta: {
    flex: 1,
    minWidth: 150,
    gap: 6,
  },
  categoryPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  categoryText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  configBlock: {
    gap: 2,
  },
  shellText: {
    fontSize: 10.5,
  },
  bohrWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  specsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  specCell: {
    flexGrow: 1,
    flexBasis: 115,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    gap: 2,
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  specValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  compareRow: {
    flexDirection: 'row',
    gap: 8,
  },
  compareTile: {
    flex: 1,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  compareSymbol: {
    fontSize: 24,
    fontWeight: '800',
  },
  compareName: {
    fontSize: 11,
    fontWeight: '600',
  },
  compareChi: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
  },
  deltaBanner: {
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  deltaTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  deltaLabel: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  deltaValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  bondResultText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bondNoteText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
});
