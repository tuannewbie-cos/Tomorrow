// components/ChemistryLabModal.tsx — Tomorrow v4.31 (Day 35 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Chemistry Lab & PubChem Lookup Modal (Cmd + K).
// 5 tabs: Equation Balancer, Molar Mass & % Composition, Concentration (C_M / C% / Dilution),
// Solution pH (Kw exact / weak / buffer + monochrome 0-14 ruler), and Yield + Live PubChem Lookup.

import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
  Linking,
} from 'react-native';
import {
  X,
  FlaskConical,
  ArrowUpRight,
  Search,
  Copy,
  Check,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import { copyToClipboard } from './RichMarkdownView';
import { ensureKatexStylesLoaded } from '../services/mathLatexService';
import {
  balanceChemicalEquation,
  calculateMolarMass,
  calculateConcentration,
  calculateSolutionPH,
  calculateReactionYield,
  formatChemNumber,
  roundChem,
} from '../services/chemistryEngineService';
import {
  fetchPubChemCompound,
  type PubChemCompoundResult,
} from '../services/pubchemService';

export interface ChemistryLabModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  onSendToChat?: (promptText: string) => void;
}

type ChemTabId = 'balance' | 'molar' | 'conc' | 'ph' | 'yield_pubchem';

const CHEM_TABS: Array<{ id: ChemTabId; label: string }> = [
  { id: 'balance', label: 'Cân bằng PT' },
  { id: 'molar', label: 'Khối lượng Mol' },
  { id: 'conc', label: 'Nồng độ' },
  { id: 'ph', label: 'Tính pH' },
  { id: 'yield_pubchem', label: 'Hiệu suất & PubChem' },
];

const BALANCE_PRESETS: Array<{ label: string; eq: string }> = [
  { label: 'Fe₂(SO₄)₃ + NaOH', eq: 'Fe2(SO4)3 + NaOH -> Fe(OH)3 + Na2SO4' },
  { label: 'KMnO₄ + HCl', eq: 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O' },
  { label: 'Cu + HNO₃', eq: 'Cu + HNO3 -> Cu(NO3)2 + NO + H2O' },
  { label: 'Đốt cháy C₂H₅OH', eq: 'C2H5OH + O2 -> CO2 + H2O' },
];

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

function parseNum(raw: string): number | undefined {
  const s = (raw || '').trim().replace(/,/g, '.');
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export const ChemistryLabModal: React.FC<ChemistryLabModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  onSendToChat,
}) => {
  const [activeTab, setActiveTab] = useState<ChemTabId>('balance');

  // Tab 1: Equation Balancer
  const [eqInput, setEqInput] = useState('Fe2(SO4)3 + NaOH -> Fe(OH)3 + Na2SO4');

  // Tab 2: Molar Mass
  const [formulaInput, setFormulaInput] = useState('CuSO4.5H2O');
  const [massInput, setMassInput] = useState('24.97');

  // Tab 3: Concentration
  const [concSub, setConcSub] = useState<'molarity' | 'percent' | 'dilution'>('molarity');
  const [cmFormula, setCmFormula] = useState('NaOH');
  const [cmMassG, setCmMassG] = useState('4');
  const [cmVolMl, setCmVolMl] = useState('250');

  const [pctSoluteG, setPctSoluteG] = useState('20');
  const [pctSolutionG, setPctSolutionG] = useState('200');
  const [pctDensity, setPctDensity] = useState('1.1');
  const [pctFormula, setPctFormula] = useState('NaCl');

  const [dilC1, setDilC1] = useState('2');
  const [dilV1, setDilV1] = useState('50');
  const [dilC2, setDilC2] = useState('0.5');
  const [dilV2, setDilV2] = useState('');

  // Tab 4: pH
  const [phSub, setPhSub] = useState<'strong_acid' | 'strong_base' | 'weak_acid' | 'buffer'>('strong_acid');
  const [phSpecies, setPhSpecies] = useState('HCl');
  const [phConc, setPhConc] = useState('1e-8');
  const [phKa, setPhKa] = useState('1.8e-5');
  const [phBufPka, setPhBufPka] = useState('4.76');
  const [phBufAcid, setPhBufAcid] = useState('0.1');
  const [phBufBase, setPhBufBase] = useState('0.1');

  // Tab 5: Yield & PubChem
  const [yieldEq, setYieldEq] = useState('2H2 + O2 -> 2H2O');
  const [yieldR1Mol, setYieldR1Mol] = useState('3');
  const [yieldR2Mol, setYieldR2Mol] = useState('2');
  const [yieldPct, setYieldPct] = useState('80');

  const [pubchemQuery, setPubchemQuery] = useState('aspirin');
  const [pubchemLoading, setPubchemLoading] = useState(false);
  const [pubchemResult, setPubchemResult] = useState<PubChemCompoundResult | null>(null);
  const [copiedSmiles, setCopiedSmiles] = useState(false);

  useEffect(() => {
    if (visible && Platform.OS === 'web') {
      ensureKatexStylesLoaded();
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const isDark = themeMode === 'dark';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const cardBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const inputBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const activeTabBg = isDark ? '#F4F4F5' : '#111113';
  const activeTabText = isDark ? '#111113' : '#FFFFFF';
  const pillBg = isDark ? '#242429' : '#EBEBED';

  // Instant 0-token computations
  const balanceRes = useMemo(() => balanceChemicalEquation(eqInput), [eqInput]);
  const molarRes = useMemo(() => calculateMolarMass(formulaInput, parseNum(massInput)), [formulaInput, massInput]);
  const concRes = useMemo(() => {
    if (concSub === 'molarity') {
      return calculateConcentration({
        mode: 'molarity',
        formula: cmFormula.trim() || undefined,
        massGram: parseNum(cmMassG),
        volumeMl: parseNum(cmVolMl),
      });
    }
    if (concSub === 'percent') {
      return calculateConcentration({
        mode: 'percent',
        soluteMassG: parseNum(pctSoluteG),
        solutionMassG: parseNum(pctSolutionG),
        densityGPerMl: parseNum(pctDensity),
        formula: pctFormula.trim() || undefined,
      });
    }
    return calculateConcentration({
      mode: 'dilution',
      c1: parseNum(dilC1),
      v1: parseNum(dilV1),
      c2: parseNum(dilC2),
      v2: parseNum(dilV2),
      volumeUnit: 'mL',
    });
  }, [concSub, cmFormula, cmMassG, cmVolMl, pctSoluteG, pctSolutionG, pctDensity, pctFormula, dilC1, dilV1, dilC2, dilV2]);

  const phRes = useMemo(() => {
    if (phSub === 'buffer') {
      return calculateSolutionPH({
        mode: 'buffer',
        pKa: parseNum(phBufPka),
        acidConcM: parseNum(phBufAcid),
        conjugateBaseConcM: parseNum(phBufBase),
      });
    }
    if (phSub === 'weak_acid') {
      return calculateSolutionPH({
        mode: 'weak_acid',
        species: phSpecies.trim() || undefined,
        concentrationM: parseNum(phConc),
        ka: parseNum(phKa),
      });
    }
    return calculateSolutionPH({
      mode: phSub,
      species: phSpecies.trim() || undefined,
      concentrationM: parseNum(phConc),
    });
  }, [phSub, phSpecies, phConc, phKa, phBufPka, phBufAcid, phBufBase]);

  const yieldRes = useMemo(
    () =>
      calculateReactionYield({
        mode: 'limiting',
        equation: yieldEq,
        reactantAmounts: [
          { moles: parseNum(yieldR1Mol) },
          { moles: parseNum(yieldR2Mol) },
        ],
        yieldPercent: parseNum(yieldPct) ?? 100,
      }),
    [yieldEq, yieldR1Mol, yieldR2Mol, yieldPct]
  );

  const handleLookupPubChem = async () => {
    const q = pubchemQuery.trim();
    if (!q || pubchemLoading) return;
    setPubchemLoading(true);
    try {
      const res = await fetchPubChemCompound(q, { timeoutMs: 4000 });
      setPubchemResult(res);
    } finally {
      setPubchemLoading(false);
    }
  };

  const handleSendCurrentToChat = () => {
    if (!onSendToChat) return;
    let prompt = '';
    if (activeTab === 'balance') {
      prompt = `Cân bằng và giải thích ngắn bản chất phản ứng: ${eqInput.trim()}`;
    } else if (activeTab === 'molar') {
      prompt = `Tính khối lượng mol và thành phần phần trăm của ${formulaInput.trim()}${massInput.trim() ? ` (${massInput.trim()} g)` : ''}`;
    } else if (activeTab === 'conc') {
      if (concSub === 'dilution') {
        prompt = `Pha loãng dung dịch từ ${dilC1} M (${dilV1} mL) sang ${dilC2 || '?'} M (${dilV2 || '?'} mL) — giải thích nhanh các bước.`;
      } else if (concSub === 'molarity') {
        prompt = `Tính nồng độ mol C_M của ${cmMassG} g ${cmFormula} trong ${cmVolMl} mL dung dịch.`;
      } else {
        prompt = `Tính nồng độ phần trăm C% của ${pctSoluteG} g ${pctFormula} trong ${pctSolutionG} g dung dịch.`;
      }
    } else if (activeTab === 'ph') {
      if (phSub === 'buffer') {
        prompt = `Tính pH dung dịch đệm có pKa = ${phBufPka}, [HA] = ${phBufAcid} M và [A-] = ${phBufBase} M.`;
      } else if (phSub === 'weak_acid') {
        prompt = `Tính pH của dung dịch axit yếu ${phSpecies || 'CH3COOH'} ${phConc} M (Ka = ${phKa}).`;
      } else {
        prompt = `Tính pH của dung dịch ${phSpecies || (phSub === 'strong_acid' ? 'HCl' : 'NaOH')} ${phConc} M.`;
      }
    } else {
      if (pubchemResult && pubchemResult.ok) {
        prompt = `/pubchem ${pubchemQuery.trim()} — giải thích ngắn tính chất hóa học và ứng dụng chính.`;
      } else {
        prompt = `Cho phản ứng ${yieldEq} với ${yieldR1Mol} mol chất 1 và ${yieldR2Mol} mol chất 2, hiệu suất ${yieldPct}%. Xác định chất hết, chất dư và lượng sản phẩm.`;
      }
    }
    onClose();
    onSendToChat(prompt);
  };

  if (!visible) return null;

  const phClamped = Math.max(0, Math.min(14, phRes.ok ? phRes.pH : 7));
  const phPct = (phClamped / 14) * 100;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          style={[
            styles.backdrop,
            { backgroundColor: isDark ? 'rgba(0,0,0,0.72)' : 'rgba(15,23,42,0.38)' },
            Platform.OS === 'web' && ({ backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any),
          ]}
          onPress={onClose}
        />

        <View style={[styles.modalCard, { backgroundColor: modalBg, borderColor: borderCol }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleRow}>
              <View style={[styles.iconBox, { backgroundColor: pillBg }]}>
                <FlaskConical size={16} color={textPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: textPrimary }]} numberOfLines={1}>
                  Phòng Lab Hóa học & Tra cứu PubChem
                </Text>
                <Text style={[styles.subtitle, { color: textSecondary }]} numberOfLines={1}>
                  118 nguyên tố IUPAC • Cân bằng BigInt chính xác • Mol • Nồng độ • pH • PubChem
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: pillBg },
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={15} color={textPrimary} />
            </Pressable>
          </View>

          {/* 5 Tabs Bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.tabsWrap, { borderBottomColor: subtleBorder }]}
            contentContainerStyle={styles.tabsContent}
          >
            {CHEM_TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setActiveTab(t.id)}
                  style={({ pressed }) => [
                    styles.tabBtn,
                    {
                      backgroundColor: active ? activeTabBg : 'transparent',
                      borderColor: active ? activeTabBg : borderCol,
                    },
                    pressed && { opacity: 0.8 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.tabText, { color: active ? activeTabText : textSecondary }]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Tab Body */}
          <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            {/* TAB 1: EQUATION BALANCER */}
            {activeTab === 'balance' ? (
              <View style={styles.sectionGap}>
                <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                  Nhập phương trình hóa học (hỗ trợ ngoặc lồng & phương trình ion như Fe^2+ + MnO4^- + H^+)
                </Text>
                <TextInput
                  value={eqInput}
                  onChangeText={setEqInput}
                  placeholder="VD: KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O"
                  placeholderTextColor={textMuted}
                  style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]}
                />

                <View style={styles.presetRow}>
                  {BALANCE_PRESETS.map((p) => (
                    <Pressable
                      key={p.label}
                      onPress={() => setEqInput(p.eq)}
                      style={({ pressed }) => [
                        styles.presetChip,
                        { backgroundColor: pillBg, borderColor: subtleBorder },
                        pressed && { opacity: 0.72 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.presetText, { color: textPrimary }]}>{p.label}</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={[styles.resultBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  {balanceRes.ok ? (
                    <View style={styles.sectionGap}>
                      <MathFormulaView latex={balanceRes.balancedLatexCe} displayMode theme={theme} />
                      <View style={styles.checkRow}>
                        <CheckCircle2 size={13} color={textPrimary} />
                        <Text style={[styles.monoSmall, { color: textSecondary, fontFamily: MONO_FONT, flex: 1 }]} selectable>
                          {`✓ Bảo toàn (${balanceRes.executionMs}ms): ${balanceRes.conservationCheck
                            .map((c) => `${c.symbol}(${c.lhs}=${c.rhs})`)
                            .join(' • ')}${
                            balanceRes.chargeCheck
                              ? ` • q(${balanceRes.chargeCheck.lhs}=${balanceRes.chargeCheck.rhs})`
                              : ''
                          }`}
                        </Text>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.checkRow}>
                      <AlertCircle size={14} color={textSecondary} />
                      <Text style={[styles.errorText, { color: textSecondary }]}>{balanceRes.error}</Text>
                    </View>
                  )}
                </View>
              </View>
            ) : null}

            {/* TAB 2: MOLAR MASS */}
            {activeTab === 'molar' ? (
              <View style={styles.sectionGap}>
                <View style={styles.twoColRow}>
                  <View style={{ flex: 2 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>Công thức phân tử / muối ngậm nước / ion</Text>
                    <TextInput
                      value={formulaInput}
                      onChangeText={setFormulaInput}
                      placeholder="VD: Fe2(SO4)3, CuSO4.5H2O, SO4^2-"
                      placeholderTextColor={textMuted}
                      style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>Khối lượng m (g)</Text>
                    <TextInput
                      value={massInput}
                      onChangeText={setMassInput}
                      placeholder="Tùy chọn"
                      placeholderTextColor={textMuted}
                      style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]}
                    />
                  </View>
                </View>

                <View style={[styles.resultBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  {molarRes.ok ? (
                    <View style={styles.sectionGap}>
                      <MathFormulaView latex={molarRes.latexCe} displayMode theme={theme} />
                      <View style={styles.metricsRow}>
                        <View style={[styles.metricTile, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                          <Text style={[styles.tileLabel, { color: textMuted }]}>Khối lượng mol M</Text>
                          <Text style={[styles.tileVal, { color: textPrimary, fontFamily: MONO_FONT }]}>
                            {`${formatChemNumber(molarRes.molarMass, 3)} g/mol`}
                          </Text>
                        </View>
                        {molarRes.moles !== undefined ? (
                          <View style={[styles.metricTile, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                            <Text style={[styles.tileLabel, { color: textMuted }]}>Số mol n</Text>
                            <Text style={[styles.tileVal, { color: textPrimary, fontFamily: MONO_FONT }]}>
                              {`${formatChemNumber(molarRes.moles, 4)} mol`}
                            </Text>
                          </View>
                        ) : null}
                        {molarRes.volumeDkcL !== undefined ? (
                          <View style={[styles.metricTile, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                            <Text style={[styles.tileLabel, { color: textMuted }]}>V khí đkc (24.79)</Text>
                            <Text style={[styles.tileVal, { color: textPrimary, fontFamily: MONO_FONT }]}>
                              {`${formatChemNumber(molarRes.volumeDkcL, 3)} L`}
                            </Text>
                          </View>
                        ) : null}
                        {molarRes.volumeDktcL !== undefined ? (
                          <View style={[styles.metricTile, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                            <Text style={[styles.tileLabel, { color: textMuted }]}>V khí đktc (22.4)</Text>
                            <Text style={[styles.tileVal, { color: textPrimary, fontFamily: MONO_FONT }]}>
                              {`${formatChemNumber(molarRes.volumeDktcL, 3)} L`}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <View style={{ gap: 4 }}>
                        <Text style={[styles.tileLabel, { color: textSecondary }]}>Thành phần % theo khối lượng:</Text>
                        {molarRes.massComposition.map((c) => (
                          <View key={c.symbol} style={styles.compRow}>
                            <Text style={[styles.monoSmall, { color: textPrimary, fontFamily: MONO_FONT, width: 52 }]}>
                              {`${c.symbol} ×${c.count}`}
                            </Text>
                            <View style={[styles.barTrack, { backgroundColor: inputBg }]}>
                              <View
                                style={{
                                  width: `${Math.min(100, Math.max(2, c.percent))}%`,
                                  height: '100%',
                                  backgroundColor: textPrimary,
                                  borderRadius: 999,
                                }}
                              />
                            </View>
                            <Text style={[styles.monoSmall, { color: textSecondary, fontFamily: MONO_FONT, width: 56, textAlign: 'right' }]}>
                              {`${formatChemNumber(c.percent, 2)}%`}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : (
                    <Text style={[styles.errorText, { color: textSecondary }]}>{molarRes.error}</Text>
                  )}
                </View>
              </View>
            ) : null}

            {/* TAB 3: CONCENTRATION */}
            {activeTab === 'conc' ? (
              <View style={styles.sectionGap}>
                <View style={styles.subTabRow}>
                  {(
                    [
                      { id: 'molarity', label: 'Nồng độ mol (C_M)' },
                      { id: 'percent', label: 'Nồng độ % (C%)' },
                      { id: 'dilution', label: 'Pha loãng (C₁V₁=C₂V₂)' },
                    ] as const
                  ).map((st) => (
                    <Pressable
                      key={st.id}
                      onPress={() => setConcSub(st.id)}
                      style={[
                        styles.subTabBtn,
                        {
                          backgroundColor: concSub === st.id ? activeTabBg : pillBg,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.subTabText, { color: concSub === st.id ? activeTabText : textPrimary }]}>
                        {st.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {concSub === 'molarity' ? (
                  <View style={styles.threeColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Công thức</Text>
                      <TextInput value={cmFormula} onChangeText={setCmFormula} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Khối lượng m (g)</Text>
                      <TextInput value={cmMassG} onChangeText={setCmMassG} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Thể tích V (mL)</Text>
                      <TextInput value={cmVolMl} onChangeText={setCmVolMl} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                  </View>
                ) : concSub === 'percent' ? (
                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>m chất tan (g)</Text>
                      <TextInput value={pctSoluteG} onChangeText={setPctSoluteG} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>m dung dịch (g)</Text>
                      <TextInput value={pctSolutionG} onChangeText={setPctSolutionG} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>D (g/mL, tùy chọn)</Text>
                      <TextInput value={pctDensity} onChangeText={setPctDensity} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Công thức (đổi C_M)</Text>
                      <TextInput value={pctFormula} onChangeText={setPctFormula} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                  </View>
                ) : (
                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>C₁ (M)</Text>
                      <TextInput value={dilC1} onChangeText={setDilC1} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>V₁ (mL)</Text>
                      <TextInput value={dilV1} onChangeText={setDilV1} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>C₂ (M)</Text>
                      <TextInput value={dilC2} onChangeText={setDilC2} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>V₂ (mL, để trống để giải)</Text>
                      <TextInput value={dilV2} onChangeText={setDilV2} placeholder="?" placeholderTextColor={textMuted} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                  </View>
                )}

                <View style={[styles.resultBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  {concRes.ok ? (
                    <View style={styles.sectionGap}>
                      <Text style={[styles.bigResultText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                        {concRes.headline}
                      </Text>
                      {concRes.stepsLatex.map((tex, i) => (
                        <MathFormulaView key={`conc-${i}`} latex={tex} displayMode theme={theme} showCopyButton={false} />
                      ))}
                    </View>
                  ) : (
                    <Text style={[styles.errorText, { color: textSecondary }]}>{concRes.error}</Text>
                  )}
                </View>
              </View>
            ) : null}

            {/* TAB 4: SOLUTION pH */}
            {activeTab === 'ph' ? (
              <View style={styles.sectionGap}>
                <View style={styles.subTabRow}>
                  {(
                    [
                      { id: 'strong_acid', label: 'Axit mạnh (bù Kw)' },
                      { id: 'strong_base', label: 'Bazơ mạnh' },
                      { id: 'weak_acid', label: 'Axit yếu (Ka)' },
                      { id: 'buffer', label: 'Đệm (H-H)' },
                    ] as const
                  ).map((st) => (
                    <Pressable
                      key={st.id}
                      onPress={() => {
                        setPhSub(st.id);
                        if (st.id === 'strong_acid') setPhSpecies('HCl');
                        if (st.id === 'strong_base') setPhSpecies('NaOH');
                        if (st.id === 'weak_acid') {
                          setPhSpecies('CH3COOH');
                          setPhConc('0.1');
                        }
                      }}
                      style={[
                        styles.subTabBtn,
                        { backgroundColor: phSub === st.id ? activeTabBg : pillBg },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.subTabText, { color: phSub === st.id ? activeTabText : textPrimary }]}>
                        {st.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {phSub === 'buffer' ? (
                  <View style={styles.threeColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>pKₐ</Text>
                      <TextInput value={phBufPka} onChangeText={setPhBufPka} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>[HA] (M)</Text>
                      <TextInput value={phBufAcid} onChangeText={setPhBufAcid} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>[A⁻] (M)</Text>
                      <TextInput value={phBufBase} onChangeText={setPhBufBase} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                  </View>
                ) : (
                  <View style={styles.threeColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Chất (VD: HCl, H2SO4)</Text>
                      <TextInput value={phSpecies} onChangeText={setPhSpecies} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Nồng độ C (M)</Text>
                      <TextInput value={phConc} onChangeText={setPhConc} placeholder="1e-8 hoặc 0.1" placeholderTextColor={textMuted} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                    </View>
                    {phSub === 'weak_acid' ? (
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: textSecondary }]}>Hằng số Kₐ</Text>
                        <TextInput value={phKa} onChangeText={setPhKa} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                      </View>
                    ) : null}
                  </View>
                )}

                <View style={[styles.resultBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  {phRes.ok ? (
                    <View style={styles.sectionGap}>
                      <View style={styles.phHeadlineRow}>
                        <Text style={[styles.bigResultText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                          {`pH = ${roundChem(phRes.pH, 2).toFixed(2)}`}
                        </Text>
                        <View style={[styles.pillBadge, { backgroundColor: pillBg }]}>
                          <Text style={[styles.presetText, { color: textPrimary }]}>{phRes.classification}</Text>
                        </View>
                      </View>

                      {/* Monochrome pH Scale Ruler 0..14 */}
                      <View style={{ gap: 4 }}>
                        <View style={[styles.phRulerTrack, { backgroundColor: inputBg, borderColor: borderCol }]}>
                          <View
                            style={[
                              styles.phRulerMarker,
                              {
                                left: `${phPct}%` as any,
                                backgroundColor: textPrimary,
                              },
                            ]}
                          />
                        </View>
                        <View style={styles.phRulerTicks}>
                          <Text style={[styles.tickText, { color: textMuted, fontFamily: MONO_FONT }]}>0 (Axit)</Text>
                          <Text style={[styles.tickText, { color: textMuted, fontFamily: MONO_FONT }]}>7 (Trung tính)</Text>
                          <Text style={[styles.tickText, { color: textMuted, fontFamily: MONO_FONT }]}>14 (Bazơ)</Text>
                        </View>
                      </View>

                      {phRes.stepsLatex.map((tex, i) => (
                        <MathFormulaView key={`ph-${i}`} latex={tex} displayMode theme={theme} showCopyButton={false} />
                      ))}
                    </View>
                  ) : (
                    <Text style={[styles.errorText, { color: textSecondary }]}>{phRes.error}</Text>
                  )}
                </View>
              </View>
            ) : null}

            {/* TAB 5: REACTION YIELD & LIVE PUBCHEM */}
            {activeTab === 'yield_pubchem' ? (
              <View style={styles.sectionGap}>
                <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                  1. Hiệu suất & Chất hết / Chất dư (0-token)
                </Text>
                <TextInput
                  value={yieldEq}
                  onChangeText={setYieldEq}
                  placeholder="VD: 2H2 + O2 -> 2H2O"
                  placeholderTextColor={textMuted}
                  style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]}
                />
                <View style={styles.threeColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>n chất 1 (mol)</Text>
                    <TextInput value={yieldR1Mol} onChangeText={setYieldR1Mol} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>n chất 2 (mol)</Text>
                    <TextInput value={yieldR2Mol} onChangeText={setYieldR2Mol} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>Hiệu suất H (%)</Text>
                    <TextInput value={yieldPct} onChangeText={setYieldPct} style={[styles.input, { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT }]} />
                  </View>
                </View>

                <View style={[styles.resultBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  {yieldRes.ok ? (
                    <View style={styles.sectionGap}>
                      <Text style={[styles.monoSmall, { color: textPrimary, fontWeight: '700', fontFamily: MONO_FONT }]}>
                        {yieldRes.headline}
                      </Text>
                      {yieldRes.stepsLatex.slice(0, 3).map((tex, i) => (
                        <MathFormulaView key={`yld-${i}`} latex={tex} displayMode theme={theme} showCopyButton={false} />
                      ))}
                    </View>
                  ) : (
                    <Text style={[styles.errorText, { color: textSecondary }]}>{yieldRes.error}</Text>
                  )}
                </View>

                <View style={[styles.divider, { backgroundColor: subtleBorder }]} />

                <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                  2. Tra cứu PubChem trực tiếp (/api/proxy • SmartCache)
                </Text>
                <View style={styles.pubchemSearchRow}>
                  <TextInput
                    value={pubchemQuery}
                    onChangeText={setPubchemQuery}
                    onSubmitEditing={handleLookupPubChem}
                    placeholder="Tên Việt (rượu etylic, đá vôi), tên Anh (aspirin), công thức hoặc CID..."
                    placeholderTextColor={textMuted}
                    style={[
                      styles.input,
                      { flex: 1, backgroundColor: inputBg, borderColor: borderCol, color: textPrimary },
                    ]}
                  />
                  <Pressable
                    onPress={handleLookupPubChem}
                    disabled={pubchemLoading}
                    style={({ pressed }) => [
                      styles.lookupBtn,
                      { backgroundColor: activeTabBg },
                      pressed && { opacity: 0.78 },
                      Platform.OS === 'web' && ({ cursor: pubchemLoading ? 'wait' : 'pointer' } as any),
                    ]}
                  >
                    <Search size={14} color={activeTabText} />
                    <Text style={[styles.lookupBtnText, { color: activeTabText }]}>
                      {pubchemLoading ? 'Đang tra...' : 'Tra PubChem'}
                    </Text>
                  </Pressable>
                </View>

                {pubchemResult ? (
                  <View style={[styles.resultBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    {pubchemResult.ok ? (
                      <View style={styles.sectionGap}>
                        <View style={styles.phHeadlineRow}>
                          <Text style={[styles.monoSmall, { color: textPrimary, fontWeight: '700', fontFamily: MONO_FONT }]}>
                            {`${pubchemResult.resolvedQuery}${pubchemResult.cid ? ` • CID ${pubchemResult.cid}` : ''} • ${formatChemNumber(pubchemResult.molecularWeight, 2)} g/mol`}
                          </Text>
                          {pubchemResult.pubchemUrl ? (
                            <Pressable
                              onPress={() => {
                                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                                  window.open(pubchemResult.pubchemUrl, '_blank', 'noopener,noreferrer');
                                } else {
                                  Linking.openURL(pubchemResult.pubchemUrl!).catch(() => {});
                                }
                              }}
                              style={[styles.presetChip, { backgroundColor: pillBg, borderColor: subtleBorder, flexDirection: 'row', gap: 4, alignItems: 'center' }]}
                            >
                              <Text style={[styles.presetText, { color: textPrimary }]}>PubChem</Text>
                              <ExternalLink size={11} color={textPrimary} />
                            </Pressable>
                          ) : null}
                        </View>

                        {pubchemResult.latexCe ? (
                          <MathFormulaView latex={pubchemResult.latexCe} displayMode theme={theme} showCopyButton={false} />
                        ) : null}

                        {pubchemResult.iupacName ? (
                          <Text style={[styles.monoSmall, { color: textSecondary }]} selectable>
                            {`IUPAC: ${pubchemResult.iupacName}`}
                          </Text>
                        ) : null}

                        {pubchemResult.canonicalSmiles ? (
                          <View style={styles.smilesRow}>
                            <Text style={[styles.monoSmall, { color: textPrimary, fontFamily: MONO_FONT, flex: 1 }]} selectable>
                              {`SMILES: ${pubchemResult.canonicalSmiles}`}
                            </Text>
                            <Pressable
                              onPress={async () => {
                                const ok = await copyToClipboard(pubchemResult.canonicalSmiles || '');
                                if (ok) {
                                  setCopiedSmiles(true);
                                  setTimeout(() => setCopiedSmiles(false), 1500);
                                }
                              }}
                              style={[styles.presetChip, { backgroundColor: pillBg, borderColor: subtleBorder, flexDirection: 'row', gap: 4, alignItems: 'center' }]}
                            >
                              {copiedSmiles ? <Check size={11} color={textPrimary} /> : <Copy size={11} color={textSecondary} />}
                              <Text style={[styles.presetText, { color: textPrimary }]}>{copiedSmiles ? 'Đã chép' : 'Chép'}</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    ) : (
                      <Text style={[styles.errorText, { color: textSecondary }]}>{pubchemResult.error}</Text>
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          {/* Footer Action */}
          <View style={[styles.footer, { borderTopColor: subtleBorder }]}>
            <Text style={[styles.footerHint, { color: textMuted }]}>Esc để đóng • Tính cục bộ 0-token</Text>
            {onSendToChat ? (
              <Pressable
                onPress={handleSendCurrentToChat}
                style={({ pressed }) => [
                  styles.sendChatBtn,
                  { backgroundColor: activeTabBg },
                  pressed && { opacity: 0.8 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.sendChatText, { color: activeTabText }]}>Gửi vào khung chat</Text>
                <ArrowUpRight size={14} color={activeTabText} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  modalCard: {
    zIndex: 10,
    width: '100%',
    maxWidth: 680,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsWrap: {
    borderBottomWidth: 1,
    flexGrow: 0,
  },
  tabsContent: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
    flexDirection: 'row',
  },
  tabBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  bodyScroll: {
    flexGrow: 1,
  },
  bodyContent: {
    padding: 16,
  },
  sectionGap: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    marginBottom: 4,
  },
  input: {
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  presetText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  resultBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  monoSmall: {
    fontSize: 11.5,
    lineHeight: 17,
  },
  errorText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  twoColRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  threeColRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricTile: {
    flexGrow: 1,
    minWidth: 125,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  tileLabel: {
    fontSize: 10.5,
    marginBottom: 2,
  },
  tileVal: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  compRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  barTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  subTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subTabBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  subTabText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  bigResultText: {
    fontSize: 17,
    fontWeight: '700',
  },
  phHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  phRulerTrack: {
    height: 10,
    borderRadius: 999,
    borderWidth: 1,
    position: 'relative',
    justifyContent: 'center',
  },
  phRulerMarker: {
    position: 'absolute',
    width: 10,
    height: 14,
    borderRadius: 3,
    marginLeft: -5,
  },
  phRulerTicks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tickText: {
    fontSize: 10,
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  pubchemSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lookupBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lookupBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  smilesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  footerHint: {
    fontSize: 11.5,
  },
  sendChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  sendChatText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
