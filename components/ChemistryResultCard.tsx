// components/ChemistryResultCard.tsx — Tomorrow v4.31 (Day 35 — Phase 3 STEM Lab)
// Ember Monochrome Chemistry Engine & PubChem card rendered under assistant bubbles.
// Uses Day 32 MathFormulaView (KaTeX Pro + \ce / \pu) and supports 2–4 tab Split Screen smoothly.

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, Linking } from 'react-native';
import {
  FlaskConical,
  Atom,
  Copy,
  Check,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { copyToClipboard } from './RichMarkdownView';
import { MathFormulaView } from './MathFormulaView';
import {
  formatChemNumber,
  type ChemistryMessageMeta,
} from '../services/chemistryEngineService';

export interface ChemistryResultCardProps {
  result: ChemistryMessageMeta;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  onOpenMoleculeView?: (seed: {
    name: string;
    formula?: string;
    cid?: number;
    smiles?: string;
    preferredMode?: '2d' | '3d';
  }) => void;
  onSaveToLab?: () => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

export const ChemistryResultCard: React.FC<ChemistryResultCardProps> = ({
  result,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  onOpenMoleculeView,
  onSaveToLab,
}) => {
  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [copiedCe, setCopiedCe] = useState(false);
  const [copiedSmiles, setCopiedSmiles] = useState(false);
  const [savedLab, setSavedLab] = useState(false);

  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const pillBg = isDark ? '#242429' : '#EBEBED';

  const headerTitle =
    result.source === 'PUBCHEM_API'
      ? `PUBCHEM${result.cid ? ` • CID ${result.cid}` : ''}`
      : result.source === 'LOCAL_FALLBACK'
        ? 'PHÒNG LAB HÓA • CỤC BỘ'
        : 'PHÒNG LAB HÓA HỌC • CỤC BỘ';

  const timingLabel = result.fromCache
    ? 'Cache'
    : `${Math.max(0, Math.round(result.executionMs || 0))}ms`;

  const handleCopyCe = async () => {
    const payload = result.latexCe || result.balancedText || result.formula || result.headline;
    if (!payload) return;
    const ok = await copyToClipboard(payload);
    if (ok) {
      setCopiedCe(true);
      setTimeout(() => setCopiedCe(false), 1600);
    }
  };

  const handleCopySmiles = async () => {
    if (!result.canonicalSmiles) return;
    const ok = await copyToClipboard(result.canonicalSmiles);
    if (ok) {
      setCopiedSmiles(true);
      setTimeout(() => setCopiedSmiles(false), 1600);
    }
  };

  const handleOpenPubChem = () => {
    if (!result.pubchemUrl) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(result.pubchemUrl, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(result.pubchemUrl).catch(() => {});
    }
  };

  // Monochrome opacity ramp for elemental composition bar segments
  const barShades = isDark
    ? ['#F4F4F5', '#A1A1AA', '#71717A', '#52525B', '#3F3F46', '#27272A']
    : ['#111113', '#3F3F46', '#71717A', '#A1A1AA', '#D4D4D8', '#E4E4E7'];

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: compact ? '98%' : isDesktop ? 740 : '92%',
          width: compact ? '96%' : undefined,
        },
      ]}
    >
      {/* Header Row */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          <FlaskConical size={12} color={textSecondary} />
          <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
            {headerTitle}
          </Text>
          <Text style={[styles.timingBadge, { color: textMuted, fontFamily: MONO_FONT }]}>
            {timingLabel}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {onSaveToLab ? (
            <Pressable
              onPress={() => {
                onSaveToLab();
                setSavedLab(true);
                setTimeout(() => setSavedLab(false), 1500);
              }}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.miniBtnText, { color: savedLab ? textPrimary : textSecondary }]}>
                {savedLab ? '✓ Đã lưu' : '+ Sổ tay Lab'}
              </Text>
            </Pressable>
          ) : null}

          {result.latexCe ? (
            <Pressable
              onPress={handleCopyCe}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              {copiedCe ? (
                <Check size={11} color={textPrimary} />
              ) : (
                <Copy size={11} color={textSecondary} />
              )}
              <Text style={[styles.miniBtnText, { color: copiedCe ? textPrimary : textSecondary }]}>
                {copiedCe ? 'Đã chép' : 'Chép \\ce'}
              </Text>
            </Pressable>
          ) : null}

          {result.task === 'pubchem' && (result.cid || result.canonicalSmiles) && onOpenMoleculeView ? (
            <Pressable
              onPress={() =>
                onOpenMoleculeView({
                  name: result.iupacName || result.formula || result.headline,
                  formula: result.formula,
                  cid: result.cid,
                  smiles: result.canonicalSmiles,
                  preferredMode: '3d',
                })
              }
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Atom size={10} color={textPrimary} />
              <Text style={[styles.miniBtnText, { color: textPrimary }]}>Xem cấu trúc 2D/3D</Text>
            </Pressable>
          ) : null}

          {result.pubchemUrl ? (
            <Pressable
              onPress={handleOpenPubChem}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.miniBtnText, { color: textPrimary }]}>Mở PubChem</Text>
              <ExternalLink size={10} color={textPrimary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Main Content Body */}
      <View style={[styles.bodyBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
        {/* Mode 1: Chemical Equation Balancer */}
        {result.task === 'balance' ? (
          <View style={styles.sectionGap}>
            {result.latexCe ? (
              <MathFormulaView
                latex={result.latexCe}
                displayMode
                label="Phương trình cân bằng"
                theme={theme}
                compact={compact}
                showCopyButton={false}
              />
            ) : (
              <Text style={[styles.primaryValue, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                {result.balancedText || result.headline}
              </Text>
            )}

            {result.conservationSummary ? (
              <View style={[styles.conservationRow, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <CheckCircle2 size={12} color={textSecondary} />
                <Text
                  style={[styles.conservationText, { color: textSecondary, fontFamily: MONO_FONT }]}
                  selectable
                >
                  {`✓ Bảo toàn: ${result.conservationSummary}`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Mode 2: Molar Mass & Composition */}
        {result.task === 'molar_mass' ? (
          <View style={styles.sectionGap}>
            {result.latexCe ? (
              <MathFormulaView
                latex={result.latexCe}
                displayMode
                label="Công thức phân tử"
                theme={theme}
                compact={compact}
                showCopyButton={false}
              />
            ) : null}

            <View style={styles.metricsGrid}>
              <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <Text style={[styles.metricLabel, { color: textMuted }]}>Khối lượng mol M</Text>
                <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                  {`${formatChemNumber(result.molarMass ?? 0, 2)} g/mol`}
                </Text>
              </View>

              {result.moles !== undefined ? (
                <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>
                    {`Số mol (${formatChemNumber(result.massGram ?? 0, 2)} g)`}
                  </Text>
                  <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                    {`${formatChemNumber(result.moles, 4)} mol`}
                  </Text>
                </View>
              ) : null}

              {result.volumeDkcL !== undefined ? (
                <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>V khí đkc (24.79 L/mol)</Text>
                  <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                    {`${formatChemNumber(result.volumeDkcL, 3)} L`}
                  </Text>
                </View>
              ) : null}

              {result.volumeDktcL !== undefined ? (
                <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>V khí đktc (22.4 L/mol)</Text>
                  <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                    {`${formatChemNumber(result.volumeDktcL, 3)} L`}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Monochrome elemental mass % bar */}
            {result.composition && result.composition.length > 0 ? (
              <View style={styles.compSection}>
                <View style={[styles.compBarTrack, { backgroundColor: surfaceBg }]}>
                  {result.composition.map((item, idx) => (
                    <View
                      key={`bar-${item.symbol}-${idx}`}
                      style={{
                        flex: Math.max(1, item.percent),
                        height: 6,
                        backgroundColor: barShades[idx % barShades.length],
                      }}
                    />
                  ))}
                </View>
                <View style={styles.compLegendRow}>
                  {result.composition.map((item, idx) => (
                    <View key={`leg-${item.symbol}-${idx}`} style={styles.compLegendItem}>
                      <View
                        style={[
                          styles.compDot,
                          { backgroundColor: barShades[idx % barShades.length] },
                        ]}
                      />
                      <Text style={[styles.compLegendText, { color: textSecondary, fontFamily: MONO_FONT }]}>
                        {`${item.symbol}${item.count > 1 ? item.count : ''} ${formatChemNumber(item.percent, 2)}%`}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Mode 3: Concentration / pH / Yield */}
        {(result.task === 'concentration' || result.task === 'ph' || result.task === 'yield') ? (
          <View style={styles.sectionGap}>
            {result.latexCe ? (
              <MathFormulaView
                latex={result.latexCe}
                displayMode
                theme={theme}
                compact={compact}
                showCopyButton={false}
              />
            ) : null}

            <View style={[styles.primaryMetricBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
              <Text style={[styles.metricLabel, { color: textMuted }]}>
                {result.primaryMetricLabel || 'Kết quả chính'}
              </Text>
              <Text style={[styles.primaryBigValue, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                {result.primaryMetricValue || result.headline}
              </Text>
            </View>

            {result.secondaryMetrics && result.secondaryMetrics.length > 0 ? (
              <View style={styles.metricsGrid}>
                {result.secondaryMetrics.map((m, idx) => (
                  <View
                    key={`sec-${idx}`}
                    style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}
                  >
                    <Text style={[styles.metricLabel, { color: textMuted }]} numberOfLines={1}>
                      {m.label}
                    </Text>
                    <Text
                      style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}
                      numberOfLines={1}
                      selectable
                    >
                      {m.value}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Mode 4: PubChem Compound */}
        {result.task === 'pubchem' ? (
          <View style={styles.sectionGap}>
            {result.latexCe ? (
              <MathFormulaView
                latex={result.latexCe}
                displayMode
                label="Công thức phân tử"
                theme={theme}
                compact={compact}
                showCopyButton={false}
              />
            ) : null}

            <View style={styles.metricsGrid}>
              <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <Text style={[styles.metricLabel, { color: textMuted }]}>Khối lượng phân tử</Text>
                <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                  {`${formatChemNumber(result.molarMass ?? 0, 2)} g/mol`}
                </Text>
              </View>

              {result.xLogP !== undefined ? (
                <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>XLogP</Text>
                  <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                    {formatChemNumber(result.xLogP, 2)}
                  </Text>
                </View>
              ) : null}

              {result.tpsa !== undefined ? (
                <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>TPSA</Text>
                  <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                    {`${formatChemNumber(result.tpsa, 1)} Å²`}
                  </Text>
                </View>
              ) : null}

              {(result.hBondDonors !== undefined || result.hBondAcceptors !== undefined) ? (
                <View style={[styles.metricCell, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>H-Bond D / A</Text>
                  <Text style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                    {`${result.hBondDonors ?? 0} / ${result.hBondAcceptors ?? 0}`}
                  </Text>
                </View>
              ) : null}
            </View>

            {result.iupacName ? (
              <View style={[styles.infoRow, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <Text style={[styles.metricLabel, { color: textMuted }]}>Tên IUPAC</Text>
                <Text style={[styles.infoText, { color: textPrimary }]} selectable>
                  {result.iupacName}
                </Text>
              </View>
            ) : null}

            {result.canonicalSmiles ? (
              <View style={[styles.smilesBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <View style={styles.smilesHeader}>
                  <Text style={[styles.metricLabel, { color: textMuted }]}>Canonical SMILES</Text>
                  <Pressable
                    onPress={handleCopySmiles}
                    style={({ pressed }) => [
                      styles.miniBtn,
                      { backgroundColor: pillBg, borderColor: subtleBorder },
                      pressed && { opacity: 0.72 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    {copiedSmiles ? (
                      <Check size={10} color={textPrimary} />
                    ) : (
                      <Copy size={10} color={textSecondary} />
                    )}
                    <Text style={[styles.miniBtnText, { color: copiedSmiles ? textPrimary : textSecondary }]}>
                      {copiedSmiles ? 'Đã chép' : 'Chép SMILES'}
                    </Text>
                  </Pressable>
                </View>
                <Text style={[styles.smilesText, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                  {result.canonicalSmiles}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Collapsible Steps Drawer (default collapsed) */}
      {result.stepsLatex && result.stepsLatex.length > 0 ? (
        <View style={styles.drawerWrap}>
          <Pressable
            onPress={() => setStepsExpanded((prev) => !prev)}
            style={({ pressed }) => [
              styles.drawerToggle,
              pressed && { opacity: 0.72 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            {stepsExpanded ? (
              <ChevronDown size={13} color={textSecondary} />
            ) : (
              <ChevronRight size={13} color={textSecondary} />
            )}
            <Text style={[styles.drawerToggleText, { color: textSecondary }]}>
              {stepsExpanded ? 'Ẩn bước tính' : 'Xem bước tính ▸'}
            </Text>
          </Pressable>

          {stepsExpanded ? (
            <View style={[styles.drawerContent, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
              {result.stepsLatex.map((stepTex, idx) => (
                <MathFormulaView
                  key={`chem-step-${idx}`}
                  latex={stepTex}
                  displayMode
                  theme={theme}
                  compact={compact}
                  showCopyButton={false}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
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
  timingBadge: {
    fontSize: 10.5,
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
    padding: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  sectionGap: {
    gap: 8,
  },
  primaryValue: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  primaryMetricBox: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  primaryBigValue: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  conservationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
  conservationText: {
    fontSize: 11,
    flex: 1,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricCell: {
    flexGrow: 1,
    minWidth: 112,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  metricLabel: {
    fontSize: 10.5,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  compSection: {
    gap: 6,
    marginTop: 2,
  },
  compBarTrack: {
    flexDirection: 'row',
    borderRadius: 999,
    overflow: 'hidden',
    height: 6,
  },
  compLegendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  compLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  compDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  compLegendText: {
    fontSize: 11,
  },
  infoRow: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  infoText: {
    fontSize: 12,
    lineHeight: 17,
  },
  smilesBox: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  smilesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  smilesText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  drawerWrap: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  drawerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  drawerToggleText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  drawerContent: {
    marginTop: 4,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
  },
});
