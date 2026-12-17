// components/BioDnaCard.tsx — Tomorrow v4.33 (Day 37 — Phase 3 STEM Lab)
// Ember Monochrome Local 0ms Molecular Biology (DNA/RNA/Protein/Tm) & Hardy-Weinberg Genetics Card.

import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { Dna, Copy, Check, Info } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  analyzeDnaRnaSequence,
  computeHardyWeinberg,
  type DnaRnaAnalysisResult,
  type HardyWeinbergInput,
  type HardyWeinbergResult,
} from '../services/biologyRagService';

export interface BioDnaCardProps {
  mode: 'dna' | 'hardy_weinberg';
  dnaSeed?: { sequence: string };
  dnaResult?: DnaRnaAnalysisResult;
  hwSeed?: HardyWeinbergInput;
  hwResult?: HardyWeinbergResult;
  isClinicalSafetyNote?: boolean;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  inModal?: boolean;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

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

export const BioDnaCard: React.FC<BioDnaCardProps> = ({
  mode,
  dnaSeed,
  dnaResult: propDnaResult,
  hwSeed,
  hwResult: propHwResult,
  isClinicalSafetyNote = false,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  inModal = false,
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
  const barTrack = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const barFill = isDark ? '#F4F4F5' : '#111113';

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = useCallback(async (key: string, value: string) => {
    if (!value) return;
    const ok = await copyText(value);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500);
    }
  }, []);

  const dna = useMemo<DnaRnaAnalysisResult | undefined>(() => {
    if (mode !== 'dna') return undefined;
    if (propDnaResult) return propDnaResult;
    if (dnaSeed?.sequence) return analyzeDnaRnaSequence(dnaSeed.sequence);
    return undefined;
  }, [mode, propDnaResult, dnaSeed]);

  const hw = useMemo<HardyWeinbergResult | undefined>(() => {
    if (mode !== 'hardy_weinberg') return undefined;
    if (propHwResult) return propHwResult;
    if (hwSeed) return computeHardyWeinberg(hwSeed);
    return undefined;
  }, [mode, propHwResult, hwSeed]);

  if (mode === 'dna') {
    if (!dna) return null;
    if (!dna.ok) {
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
              <Dna size={12} color={textSecondary} />
              <Text style={[styles.engineLabel, { color: textSecondary }]}>
                PHÂN TÍCH DNA / RNA (0MS CỤC BỘ)
              </Text>
            </View>
          </View>
          <View style={styles.contentStack}>
            <Text style={[styles.errorText, { color: textSecondary }]}>{dna.error}</Text>
          </View>
        </View>
      );
    }

    const tuLabel = dna.type === 'DNA' ? 'T' : 'U';
    const gcPct = Math.max(0, Math.min(100, dna.gcPercent ?? 0));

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
            <Dna size={12} color={textSecondary} />
            <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
              PHÂN TÍCH {dna.type} & DỊCH MÃ PROTEIN (0MS CỤC BỘ)
            </Text>
          </View>
          <View style={[styles.tagPill, { backgroundColor: pillBg }]}>
            <Text style={[styles.tagText, { color: textPrimary, fontFamily: MONO_FONT }]}>
              {dna.length} nt
            </Text>
          </View>
        </View>

        <View style={styles.contentStack}>
          {/* Top Metrics Strip */}
          <View style={styles.metricsRow}>
            <View style={[styles.metricTile, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.metricLabel, { color: textMuted }]}>TỶ LỆ %GC</Text>
                <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                  {dna.gcPercent}%
                </Text>
              </View>
              <View style={[styles.gcTrack, { backgroundColor: barTrack }]}>
                <View style={[styles.gcFill, { width: `${gcPct}%`, backgroundColor: barFill }]} />
              </View>
            </View>

            <View style={[styles.metricTile, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
              <Text style={[styles.metricLabel, { color: textMuted }]}>NHIỆT ĐỘ NÓNG CHẢY Tm (ƯỚC TÍNH)</Text>
              <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                {dna.estimatedTmC} °C
              </Text>
              <Text style={[styles.metricSub, { color: textMuted }]} numberOfLines={1}>
                {dna.tmMethod}
              </Text>
            </View>
          </View>

          {/* Nucleotide counts */}
          <View style={[styles.countsStrip, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
            {[
              { k: 'A', v: dna.counts?.A ?? 0 },
              { k: tuLabel, v: dna.counts?.T_or_U ?? 0 },
              { k: 'G', v: dna.counts?.G ?? 0 },
              { k: 'C', v: dna.counts?.C ?? 0 },
            ].map((item) => (
              <View key={item.k} style={styles.countCell}>
                <Text style={[styles.countBase, { color: textMuted, fontFamily: MONO_FONT }]}>
                  {item.k}
                </Text>
                <Text style={[styles.countVal, { color: textPrimary, fontFamily: MONO_FONT }]}>
                  {item.v}
                </Text>
              </View>
            ))}
          </View>

          {/* Sequence Blocks with 1-tap copy */}
          {[
            {
              key: 'revcomp',
              label: "MẠCH BỔ SUNG NGƯỢC (5' → 3')",
              value: dna.reverseComplement || '',
            },
            {
              key: 'mrna',
              label: "mRNA (TỪ MẠCH MÃ HÓA 5' → 3')",
              value: dna.mRnaSequence || '',
            },
            {
              key: 'protein',
              label: `CHUỖI PROTEIN (ORF${dna.stoppedAtCodon ? ` • Dừng tại ${dna.stoppedAtCodon}` : ''})`,
              value: dna.proteinShort || '(Chưa đủ 1 codon hợp lệ)',
              extra: dna.proteinThreeLetter,
            },
          ].map((blk) => {
            const isCopied = copiedKey === blk.key;
            return (
              <View
                key={blk.key}
                style={[styles.seqBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>{blk.label}</Text>
                  <Pressable
                    onPress={() => handleCopy(blk.key, blk.value)}
                    style={({ pressed }) => [
                      styles.copyBtn,
                      { borderColor: subtleBorder },
                      pressed && { opacity: 0.7 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    {isCopied ? (
                      <Check size={10} color={textPrimary} />
                    ) : (
                      <Copy size={10} color={textSecondary} />
                    )}
                    <Text style={[styles.copyBtnText, { color: isCopied ? textPrimary : textSecondary }]}>
                      {isCopied ? '✓ Đã chép' : 'Sao chép'}
                    </Text>
                  </Pressable>
                </View>
                <Text
                  selectable
                  style={[styles.monoSeq, { color: textPrimary, fontFamily: MONO_FONT }]}
                >
                  {blk.value}
                </Text>
                {blk.extra ? (
                  <Text
                    selectable
                    style={[styles.monoSub, { color: textSecondary, fontFamily: MONO_FONT }]}
                  >
                    {blk.extra}
                  </Text>
                ) : null}
              </View>
            );
          })}

          {isClinicalSafetyNote ? (
            <View style={[styles.clinicalRow, { borderTopColor: subtleBorder }]}>
              <Info size={12} color={textSecondary} />
              <Text style={[styles.clinicalText, { color: textSecondary }]}>
                Thông tin học thuật tham khảo — không thay thế chẩn đoán hay tư vấn y khoa trực tiếp.
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  // Hardy-Weinberg Card
  if (!hw) return null;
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
          <Dna size={12} color={textSecondary} />
          <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
            DI TRUYỀN QUẦN THỂ • HARDY–WEINBERG (0MS)
          </Text>
        </View>
        {hw.ok && typeof hw.chiSquare === 'number' ? (
          <View style={[styles.tagPill, { backgroundColor: pillBg }]}>
            <Text style={[styles.tagText, { color: textPrimary, fontFamily: MONO_FONT }]}>
              χ² = {hw.chiSquare} (df=1)
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.contentStack}>
        {!hw.ok ? (
          <Text style={[styles.errorText, { color: textSecondary }]}>{hw.error}</Text>
        ) : (
          <>
            <View style={styles.metricsRow}>
              <View style={[styles.metricTile, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
                <Text style={[styles.metricLabel, { color: textMuted }]}>TẦN SỐ ALEN TRỘI (p)</Text>
                <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                  {hw.p}
                </Text>
              </View>
              <View style={[styles.metricTile, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
                <Text style={[styles.metricLabel, { color: textMuted }]}>TẦN SỐ ALEN LẶN (q)</Text>
                <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                  {hw.q}
                </Text>
              </View>
            </View>

            {/* Genotype Frequency / Count Table */}
            <View style={[styles.tableBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
              <View style={[styles.tableRow, { borderBottomColor: subtleBorder, borderBottomWidth: 1 }]}>
                <Text style={[styles.tableHead, { color: textMuted }]}>Kiểu gen</Text>
                <Text style={[styles.tableHead, { color: textMuted }]}>Tần số kỳ vọng</Text>
                {hw.observedCounts ? (
                  <>
                    <Text style={[styles.tableHead, { color: textMuted }]}>Quan sát</Text>
                    <Text style={[styles.tableHead, { color: textMuted }]}>Kỳ vọng</Text>
                  </>
                ) : null}
              </View>
              {(
                [
                  { key: 'AA', formula: 'p²', freq: hw.expectedFrequencies?.AA, obs: hw.observedCounts?.AA, exp: hw.expectedCounts?.AA },
                  { key: 'Aa', formula: '2pq', freq: hw.expectedFrequencies?.Aa, obs: hw.observedCounts?.Aa, exp: hw.expectedCounts?.Aa },
                  { key: 'aa', formula: 'q²', freq: hw.expectedFrequencies?.aa, obs: hw.observedCounts?.aa, exp: hw.expectedCounts?.aa },
                ] as const
              ).map((r) => (
                <View key={r.key} style={styles.tableRow}>
                  <Text style={[styles.tableCell, { color: textPrimary, fontFamily: MONO_FONT }]}>
                    {r.key} ({r.formula})
                  </Text>
                  <Text style={[styles.tableCell, { color: textPrimary, fontFamily: MONO_FONT }]}>
                    {r.freq} ({((r.freq ?? 0) * 100).toFixed(1)}%)
                  </Text>
                  {hw.observedCounts ? (
                    <>
                      <Text style={[styles.tableCell, { color: textSecondary, fontFamily: MONO_FONT }]}>
                        {r.obs}
                      </Text>
                      <Text style={[styles.tableCell, { color: textSecondary, fontFamily: MONO_FONT }]}>
                        {r.exp}
                      </Text>
                    </>
                  ) : null}
                </View>
              ))}
            </View>

            {typeof hw.chiSquare === 'number' ? (
              <Text style={[styles.metricSub, { color: textSecondary }]}>
                Kiểm định Chi-bình phương (N = {hw.totalIndividuals}, df = 1, α = 0.05, ngưỡng 3.841):{' '}
                {hw.isInEquilibrium
                  ? 'Quần thể phù hợp cân bằng Hardy–Weinberg.'
                  : 'Sai khác có ý nghĩa thống kê (quần thể lệch cân bằng).'}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    marginTop: 8,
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
    flexShrink: 1,
  },
  engineLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  tagPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  contentStack: {
    padding: 10,
    gap: 8,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricTile: {
    flex: 1,
    minWidth: 140,
    borderWidth: 1,
    borderRadius: 9,
    padding: 9,
    gap: 5,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  metricLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  metricSub: {
    fontSize: 11,
    lineHeight: 15,
  },
  gcTrack: {
    height: 5,
    borderRadius: 99,
    overflow: 'hidden',
  },
  gcFill: {
    height: '100%',
    borderRadius: 99,
  },
  countsStrip: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  countCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  countBase: {
    fontSize: 10,
    fontWeight: '600',
  },
  countVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  seqBox: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 9,
    gap: 5,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    borderWidth: 1,
  },
  copyBtnText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  monoSeq: {
    fontSize: 12,
    lineHeight: 18,
  },
  monoSub: {
    fontSize: 11,
    lineHeight: 16,
  },
  tableBox: {
    borderWidth: 1,
    borderRadius: 9,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  tableHead: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '600',
  },
  tableCell: {
    flex: 1,
    fontSize: 12,
  },
  errorText: {
    fontSize: 12.2,
    lineHeight: 17,
  },
  clinicalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 7,
    marginTop: 2,
  },
  clinicalText: {
    fontSize: 11.2,
    lineHeight: 16,
    flex: 1,
  },
});
