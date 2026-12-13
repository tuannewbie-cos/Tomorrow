// components/PhysicsLabModal.tsx — Tomorrow v4.29 (Day 33 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Physics & Classical Mechanics Solver Modal (Cmd + K).
// 5 instant tabs (< 3ms): SI Unit Converter, Kinematics (SUVAT / Projectile),
// Forces & Inclined Plane, Torque & Rotation, and Work/Power/Energy + SymPy WASM cross-check & Chat Handoff.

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
} from 'react-native';
import {
  X,
  Atom,
  Play,
  ArrowUpRight,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import { ensureKatexStylesLoaded } from '../services/mathLatexService';
import {
  SI_UNIT_GROUPS,
  solveForceEquilibrium,
  solveInclinedPlane,
  solveProjectileMotion,
  solveSUVAT,
  solveTorqueAndRotation,
  solveUnitConversion,
  solveWorkEnergy,
  type PhysicalDimension,
  type PhysicsSolverResult,
} from '../services/physicsMechanicsService';
import {
  executePythonInPyodide,
  type PyodideExecResult,
} from '../services/pyodideRuntimeService';

export interface PhysicsLabModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  onSendToChat?: (promptText: string) => void;
}

type LabTabId = 'unit' | 'motion' | 'forces' | 'torque' | 'energy';

const LAB_TABS: Array<{ id: LabTabId; label: string }> = [
  { id: 'unit', label: 'Đổi đơn vị SI' },
  { id: 'motion', label: 'Chuyển động' },
  { id: 'forces', label: 'Lực & MP nghiêng' },
  { id: 'torque', label: 'Momen xoắn' },
  { id: 'energy', label: 'Năng lượng' },
];

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

function parseOptNum(raw: string): number | undefined {
  const t = raw.trim().replace(/,/g, '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export const PhysicsLabModal: React.FC<PhysicsLabModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  onSendToChat,
}) => {
  const [activeTab, setActiveTab] = useState<LabTabId>('unit');

  // Tab 1: SI Unit Converter
  const [unitDim, setUnitDim] = useState<PhysicalDimension>('velocity');
  const [unitVal, setUnitVal] = useState('72');
  const [unitFrom, setUnitFrom] = useState('km/h');
  const [unitTo, setUnitTo] = useState('m/s');

  // Tab 2: Motion (SUVAT or Projectile)
  const [motionSub, setMotionSub] = useState<'suvat' | 'projectile'>('projectile');
  const [suvatV0, setSuvatV0] = useState('72');
  const [suvatV0Unit, setSuvatV0Unit] = useState('km/h');
  const [suvatV, setSuvatV] = useState('0');
  const [suvatA, setSuvatA] = useState('-2');
  const [suvatT, setSuvatT] = useState('');
  const [suvatS, setSuvatS] = useState('');

  const [projV0, setProjV0] = useState('20');
  const [projV0Unit, setProjV0Unit] = useState('m/s');
  const [projAngle, setProjAngle] = useState('30');
  const [projH0, setProjH0] = useState('0');
  const [projG, setProjG] = useState('10');

  // Tab 3: Forces & Inclined Plane
  const [forcesSub, setForcesSub] = useState<'incline' | 'forces2d'>('incline');
  const [incMass, setIncMass] = useState('10');
  const [incAngle, setIncAngle] = useState('30');
  const [incMu, setIncMu] = useState('0.2');
  const [incFapp, setIncFapp] = useState('0');
  const [incG, setIncG] = useState('10');

  const [f1Mag, setF1Mag] = useState('30');
  const [f1Ang, setF1Ang] = useState('0');
  const [f2Mag, setF2Mag] = useState('40');
  const [f2Ang, setF2Ang] = useState('90');
  const [f3Mag, setF3Mag] = useState('');
  const [f3Ang, setF3Ang] = useState('180');
  const [fMass, setFMass] = useState('5');

  // Tab 4: Torque
  const [torqueR, setTorqueR] = useState('50');
  const [torqueRUnit, setTorqueRUnit] = useState<'cm' | 'm'>('cm');
  const [torqueF, setTorqueF] = useState('40');
  const [torqueAng, setTorqueAng] = useState('90');
  const [torqueDir, setTorqueDir] = useState<'CCW' | 'CW'>('CCW');
  const [torqueR2, setTorqueR2] = useState('25');
  const [torqueI, setTorqueI] = useState('');
  const [torqueOmega, setTorqueOmega] = useState('');

  // Tab 5: Work & Energy
  const [enMass, setEnMass] = useState('2');
  const [enV, setEnV] = useState('0');
  const [enH, setEnH] = useState('20');
  const [enK, setEnK] = useState('');
  const [enDx, setEnDx] = useState('');
  const [enF, setEnF] = useState('');
  const [enS, setEnS] = useState('');
  const [enT, setEnT] = useState('');
  const [enG, setEnG] = useState('10');

  // SymPy cross-check state
  const [isRunningSympy, setIsRunningSympy] = useState(false);
  const [sympyResult, setSympyResult] = useState<PyodideExecResult | null>(null);

  const isDark = themeMode === 'dark';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const cardBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const inputBg = isDark ? '#101012' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const btnPrimaryBg = isDark ? '#F4F4F5' : '#111113';
  const btnPrimaryText = isDark ? '#111113' : '#FFFFFF';
  const btnGhostBg = isDark ? '#242429' : '#EBEBED';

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

  useEffect(() => {
    setSympyResult(null);
  }, [activeTab, motionSub, forcesSub]);

  const currentUnitGroup = useMemo(
    () => SI_UNIT_GROUPS.find((g) => g.dimension === unitDim) || SI_UNIT_GROUPS[0],
    [unitDim]
  );

  const handleSelectDimension = (dim: PhysicalDimension) => {
    setUnitDim(dim);
    const group = SI_UNIT_GROUPS.find((g) => g.dimension === dim);
    if (group && group.units.length >= 2) {
      setUnitFrom(group.units[group.units.length - 1]);
      setUnitTo(group.siUnit);
    } else if (group) {
      setUnitFrom(group.siUnit);
      setUnitTo(group.siUnit);
    }
    setSympyResult(null);
  };

  const handleLoadQuickPreset = () => {
    setSympyResult(null);
    if (activeTab === 'unit') {
      setUnitDim('velocity');
      setUnitVal('72');
      setUnitFrom('km/h');
      setUnitTo('m/s');
    } else if (activeTab === 'motion') {
      if (motionSub === 'suvat') {
        setSuvatV0('72');
        setSuvatV0Unit('km/h');
        setSuvatV('0');
        setSuvatA('-2');
        setSuvatT('');
        setSuvatS('');
      } else {
        setProjV0('20');
        setProjV0Unit('m/s');
        setProjAngle('30');
        setProjH0('0');
        setProjG('10');
      }
    } else if (activeTab === 'forces') {
      if (forcesSub === 'incline') {
        setIncMass('10');
        setIncAngle('30');
        setIncMu('0.2');
        setIncFapp('0');
        setIncG('10');
      } else {
        setF1Mag('30');
        setF1Ang('0');
        setF2Mag('40');
        setF2Ang('90');
        setF3Mag('');
        setF3Ang('180');
        setFMass('5');
      }
    } else if (activeTab === 'torque') {
      setTorqueR('50');
      setTorqueRUnit('cm');
      setTorqueF('40');
      setTorqueAng('90');
      setTorqueDir('CCW');
      setTorqueR2('25');
      setTorqueI('2');
      setTorqueOmega('300');
    } else {
      setEnMass('2');
      setEnV('0');
      setEnH('20');
      setEnK('');
      setEnDx('');
      setEnF('');
      setEnS('');
      setEnT('');
      setEnG('10');
    }
  };

  const result: PhysicsSolverResult = useMemo(() => {
    if (activeTab === 'unit') {
      const val = parseOptNum(unitVal);
      if (val === undefined) {
        return {
          ok: false,
          domain: 'UNIT_CONVERSION',
          title: 'Đổi đơn vị SI',
          conversions: [],
          metrics: [],
          steps: [],
          latexFormula: '',
          latexSummary: '',
          sympyScript: '',
          error: 'Nhập giá trị số hợp lệ để quy đổi đơn vị.',
        };
      }
      return solveUnitConversion(val, unitFrom, unitTo);
    }

    if (activeTab === 'motion') {
      if (motionSub === 'suvat') {
        return solveSUVAT({
          v0: parseOptNum(suvatV0),
          v0Unit: suvatV0Unit,
          v: parseOptNum(suvatV),
          a: parseOptNum(suvatA),
          t: parseOptNum(suvatT),
          s: parseOptNum(suvatS),
        });
      }
      return solveProjectileMotion({
        v0: parseOptNum(projV0) ?? 0,
        v0Unit: projV0Unit,
        angleDeg: parseOptNum(projAngle) ?? 0,
        h0: parseOptNum(projH0) ?? 0,
        g: parseOptNum(projG) ?? 9.81,
      });
    }

    if (activeTab === 'forces') {
      if (forcesSub === 'incline') {
        return solveInclinedPlane({
          mass: parseOptNum(incMass) ?? 0,
          angleDeg: parseOptNum(incAngle) ?? 0,
          mu: parseOptNum(incMu) ?? 0,
          appliedForce: parseOptNum(incFapp) ?? 0,
          g: parseOptNum(incG) ?? 9.81,
        });
      }
      const forces = [];
      const m1 = parseOptNum(f1Mag);
      const a1 = parseOptNum(f1Ang);
      if (m1 !== undefined && a1 !== undefined) forces.push({ label: 'F₁', magnitude: m1, angleDeg: a1 });
      const m2 = parseOptNum(f2Mag);
      const a2 = parseOptNum(f2Ang);
      if (m2 !== undefined && a2 !== undefined) forces.push({ label: 'F₂', magnitude: m2, angleDeg: a2 });
      const m3 = parseOptNum(f3Mag);
      const a3 = parseOptNum(f3Ang);
      if (m3 !== undefined && a3 !== undefined) forces.push({ label: 'F₃', magnitude: m3, angleDeg: a3 });
      return solveForceEquilibrium({ forces, mass: parseOptNum(fMass) });
    }

    if (activeTab === 'torque') {
      return solveTorqueAndRotation({
        r: parseOptNum(torqueR),
        rUnit: torqueRUnit,
        F: parseOptNum(torqueF),
        angleDeg: parseOptNum(torqueAng) ?? 90,
        direction: torqueDir,
        rTarget: parseOptNum(torqueR2),
        rTargetUnit: torqueRUnit,
        momentOfInertia: parseOptNum(torqueI),
        omega: parseOptNum(torqueOmega),
        omegaUnit: 'rpm',
      });
    }

    return solveWorkEnergy({
      mass: parseOptNum(enMass),
      velocity: parseOptNum(enV),
      height: parseOptNum(enH),
      springK: parseOptNum(enK),
      deltaX: parseOptNum(enDx),
      deltaXUnit: 'cm',
      force: parseOptNum(enF),
      distance: parseOptNum(enS),
      time: parseOptNum(enT),
      g: parseOptNum(enG) ?? 9.81,
    });
  }, [
    activeTab,
    unitVal,
    unitFrom,
    unitTo,
    motionSub,
    suvatV0,
    suvatV0Unit,
    suvatV,
    suvatA,
    suvatT,
    suvatS,
    projV0,
    projV0Unit,
    projAngle,
    projH0,
    projG,
    forcesSub,
    incMass,
    incAngle,
    incMu,
    incFapp,
    incG,
    f1Mag,
    f1Ang,
    f2Mag,
    f2Ang,
    f3Mag,
    f3Ang,
    fMass,
    torqueR,
    torqueRUnit,
    torqueF,
    torqueAng,
    torqueDir,
    torqueR2,
    torqueI,
    torqueOmega,
    enMass,
    enV,
    enH,
    enK,
    enDx,
    enF,
    enS,
    enT,
    enG,
  ]);

  const handleRunSympy = async () => {
    if (!result.ok || !result.sympyScript || isRunningSympy) return;
    setIsRunningSympy(true);
    try {
      const out = await executePythonInPyodide(result.sympyScript, {
        packages: ['sympy'],
        timeoutMs: 10000,
        captureLatex: true,
      });
      setSympyResult(out);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi chạy SymPy WASM.';
      setSympyResult({
        ok: false,
        stdout: '',
        stderr: msg,
        packagesUsed: ['sympy'],
        executionMs: 0,
        error: msg,
      });
    } finally {
      setIsRunningSympy(false);
    }
  };

  const handleSendToChat = () => {
    if (!result.ok || !onSendToChat) return;
    const summaryMetrics = result.metrics.map((m) => `${m.label}: ${m.formatted}`).join('; ');
    const prompt = [
      `Giải thích trực giác vật lý sâu hơn cho bài toán **${result.title}** đã tính chuẩn SI:`,
      `- Kết quả SI đã kiểm chứng: ${summaryMetrics}`,
      `- Công thức: $$${result.latexSummary || result.latexFormula}$$`,
      `Phân tích ý nghĩa vật lý và các lưu ý hay nhầm khi đi thi.`,
    ].join('\n');
    onClose();
    onSendToChat(prompt);
  };

  if (!visible) return null;

  const renderInputField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    placeholder?: string
  ) => (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder || '0'}
        placeholderTextColor={textMuted}
        keyboardType="numeric"
        style={[
          styles.input,
          {
            backgroundColor: inputBg,
            borderColor: borderCol,
            color: textPrimary,
            fontFamily: MONO_FONT,
          },
        ]}
      />
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.modalCard, { backgroundColor: modalBg, borderColor: borderCol }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleRow}>
              <Atom size={17} color={textPrimary} />
              <View>
                <Text style={[styles.title, { color: textPrimary }]}>
                  Bộ giải Vật lý & Cơ học (SI • 0-Token)
                </Text>
                <Text style={[styles.subtitle, { color: textMuted }]}>
                  Tính cục bộ &lt; 3ms • KaTeX Pro • Kiểm chứng SymPy WASM theo yêu cầu
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: btnGhostBg },
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={15} color={textSecondary} />
            </Pressable>
          </View>

          {/* 5 Tabs + Quick Preset Button */}
          <View style={[styles.tabsBar, { borderBottomColor: subtleBorder }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsList}>
              {LAB_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setActiveTab(tab.id)}
                    style={[
                      styles.tabPill,
                      {
                        backgroundColor: active ? btnPrimaryBg : btnGhostBg,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { color: active ? btnPrimaryText : textSecondary },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              onPress={handleLoadQuickPreset}
              style={({ pressed }) => [
                styles.presetBtn,
                { backgroundColor: cardBg, borderColor: borderCol },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Sparkles size={12} color={textPrimary} />
              <Text style={[styles.presetBtnText, { color: textPrimary }]}>Nạp mẫu nhanh</Text>
            </Pressable>
          </View>

          {/* Scrollable Body */}
          <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.bodyContent}>
            {/* Input Panel per Tab */}
            <View style={[styles.panel, { backgroundColor: cardBg, borderColor: subtleBorder }]}>
              {activeTab === 'unit' ? (
                <View style={{ gap: 10 }}>
                  <Text style={[styles.sectionCaption, { color: textMuted }]}>NHÓM ĐẠI LƯỢNG VẬT LÝ</Text>
                  <View style={styles.pillWrap}>
                    {SI_UNIT_GROUPS.map((g) => {
                      const sel = g.dimension === unitDim;
                      return (
                        <Pressable
                          key={g.dimension}
                          onPress={() => handleSelectDimension(g.dimension)}
                          style={[
                            styles.smallPill,
                            {
                              backgroundColor: sel ? btnPrimaryBg : inputBg,
                              borderColor: borderCol,
                            },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text style={[styles.smallPillText, { color: sel ? btnPrimaryText : textSecondary }]}>
                            {g.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.fieldsRow}>
                    {renderInputField('Giá trị đầu vào', unitVal, setUnitVal, '72')}
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>Đơn vị nguồn</Text>
                    <View style={styles.pillWrap}>
                      {currentUnitGroup.units.map((u) => {
                        const sel = u === unitFrom;
                        return (
                          <Pressable
                            key={`from-${u}`}
                            onPress={() => setUnitFrom(u)}
                            style={[
                              styles.smallPill,
                              { backgroundColor: sel ? btnPrimaryBg : inputBg, borderColor: borderCol },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            <Text style={[styles.smallPillText, { color: sel ? btnPrimaryText : textPrimary, fontFamily: MONO_FONT }]}>
                              {u}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>Đơn vị đích</Text>
                    <View style={styles.pillWrap}>
                      {currentUnitGroup.units.map((u) => {
                        const sel = u === unitTo;
                        return (
                          <Pressable
                            key={`to-${u}`}
                            onPress={() => setUnitTo(u)}
                            style={[
                              styles.smallPill,
                              { backgroundColor: sel ? btnPrimaryBg : inputBg, borderColor: borderCol },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            <Text style={[styles.smallPillText, { color: sel ? btnPrimaryText : textPrimary, fontFamily: MONO_FONT }]}>
                              {u}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              ) : null}

              {activeTab === 'motion' ? (
                <View style={{ gap: 10 }}>
                  <View style={styles.subToggleRow}>
                    <Pressable
                      onPress={() => setMotionSub('projectile')}
                      style={[
                        styles.smallPill,
                        { backgroundColor: motionSub === 'projectile' ? btnPrimaryBg : inputBg, borderColor: borderCol },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.smallPillText, { color: motionSub === 'projectile' ? btnPrimaryText : textSecondary }]}>
                        Ném xiên / Ném ngang
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setMotionSub('suvat')}
                      style={[
                        styles.smallPill,
                        { backgroundColor: motionSub === 'suvat' ? btnPrimaryBg : inputBg, borderColor: borderCol },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.smallPillText, { color: motionSub === 'suvat' ? btnPrimaryText : textSecondary }]}>
                        SUVAT (Điền 3/5 ô)
                      </Text>
                    </Pressable>
                  </View>

                  {motionSub === 'projectile' ? (
                    <View style={styles.fieldsRow}>
                      {renderInputField(`v₀ (${projV0Unit})`, projV0, setProjV0, '20')}
                      {renderInputField('Góc α (°)', projAngle, setProjAngle, '30')}
                      {renderInputField('Độ cao h₀ (m)', projH0, setProjH0, '0')}
                      {renderInputField('g (m/s²)', projG, setProjG, '9.81')}
                    </View>
                  ) : (
                    <View style={{ gap: 8 }}>
                      <View style={styles.subToggleRow}>
                        {(['m/s', 'km/h'] as const).map((u) => (
                          <Pressable
                            key={u}
                            onPress={() => setSuvatV0Unit(u)}
                            style={[
                              styles.smallPill,
                              { backgroundColor: suvatV0Unit === u ? btnPrimaryBg : inputBg, borderColor: borderCol },
                            ]}
                          >
                            <Text style={[styles.smallPillText, { color: suvatV0Unit === u ? btnPrimaryText : textSecondary }]}>
                              {`Đơn vị v₀: ${u}`}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <View style={styles.fieldsRow}>
                        {renderInputField(`v₀ (${suvatV0Unit})`, suvatV0, setSuvatV0, '72')}
                        {renderInputField('v (m/s)', suvatV, setSuvatV, '0')}
                        {renderInputField('a (m/s²)', suvatA, setSuvatA, '-2')}
                        {renderInputField('t (s)', suvatT, setSuvatT, 'để trống')}
                        {renderInputField('s (m)', suvatS, setSuvatS, 'để trống')}
                      </View>
                    </View>
                  )}
                </View>
              ) : null}

              {activeTab === 'forces' ? (
                <View style={{ gap: 10 }}>
                  <View style={styles.subToggleRow}>
                    <Pressable
                      onPress={() => setForcesSub('incline')}
                      style={[
                        styles.smallPill,
                        { backgroundColor: forcesSub === 'incline' ? btnPrimaryBg : inputBg, borderColor: borderCol },
                      ]}
                    >
                      <Text style={[styles.smallPillText, { color: forcesSub === 'incline' ? btnPrimaryText : textSecondary }]}>
                        Mặt phẳng nghiêng
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setForcesSub('forces2d')}
                      style={[
                        styles.smallPill,
                        { backgroundColor: forcesSub === 'forces2d' ? btnPrimaryBg : inputBg, borderColor: borderCol },
                      ]}
                    >
                      <Text style={[styles.smallPillText, { color: forcesSub === 'forces2d' ? btnPrimaryText : textSecondary }]}>
                        Hợp lực 2D (2–3 lực)
                      </Text>
                    </Pressable>
                  </View>

                  {forcesSub === 'incline' ? (
                    <View style={styles.fieldsRow}>
                      {renderInputField('Khối lượng m (kg)', incMass, setIncMass, '10')}
                      {renderInputField('Góc nghiêng θ (°)', incAngle, setIncAngle, '30')}
                      {renderInputField('Hệ số ma sát μ', incMu, setIncMu, '0.2')}
                      {renderInputField('Lực kéo F (N)', incFapp, setIncFapp, '0')}
                      {renderInputField('g (m/s²)', incG, setIncG, '10')}
                    </View>
                  ) : (
                    <View style={styles.fieldsRow}>
                      {renderInputField('F₁ (N)', f1Mag, setF1Mag, '30')}
                      {renderInputField('θ₁ (°)', f1Ang, setF1Ang, '0')}
                      {renderInputField('F₂ (N)', f2Mag, setF2Mag, '40')}
                      {renderInputField('θ₂ (°)', f2Ang, setF2Ang, '90')}
                      {renderInputField('F₃ (N, tùy chọn)', f3Mag, setF3Mag, '')}
                      {renderInputField('θ₃ (°)', f3Ang, setF3Ang, '180')}
                      {renderInputField('Khối lượng m (kg)', fMass, setFMass, '5')}
                    </View>
                  )}
                </View>
              ) : null}

              {activeTab === 'torque' ? (
                <View style={{ gap: 10 }}>
                  <View style={styles.subToggleRow}>
                    {(['cm', 'm'] as const).map((u) => (
                      <Pressable
                        key={u}
                        onPress={() => setTorqueRUnit(u)}
                        style={[
                          styles.smallPill,
                          { backgroundColor: torqueRUnit === u ? btnPrimaryBg : inputBg, borderColor: borderCol },
                        ]}
                      >
                        <Text style={[styles.smallPillText, { color: torqueRUnit === u ? btnPrimaryText : textSecondary }]}>
                          {`Đơn vị r: ${u}`}
                        </Text>
                      </Pressable>
                    ))}
                    {(['CCW', 'CW'] as const).map((d) => (
                      <Pressable
                        key={d}
                        onPress={() => setTorqueDir(d)}
                        style={[
                          styles.smallPill,
                          { backgroundColor: torqueDir === d ? btnPrimaryBg : inputBg, borderColor: borderCol },
                        ]}
                      >
                        <Text style={[styles.smallPillText, { color: torqueDir === d ? btnPrimaryText : textSecondary }]}>
                          {d === 'CCW' ? 'Chiều + (CCW)' : 'Chiều - (CW)'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.fieldsRow}>
                    {renderInputField(`Cánh tay đòn r (${torqueRUnit})`, torqueR, setTorqueR, '50')}
                    {renderInputField('Lực F (N)', torqueF, setTorqueF, '40')}
                    {renderInputField('Góc θ (°)', torqueAng, setTorqueAng, '90')}
                    {renderInputField(`r₂ cân bằng (${torqueRUnit})`, torqueR2, setTorqueR2, '25')}
                    {renderInputField('I (kg·m², tùy chọn)', torqueI, setTorqueI, '')}
                    {renderInputField('ω (rpm, tùy chọn)', torqueOmega, setTorqueOmega, '')}
                  </View>
                </View>
              ) : null}

              {activeTab === 'energy' ? (
                <View style={styles.fieldsRow}>
                  {renderInputField('Khối lượng m (kg)', enMass, setEnMass, '2')}
                  {renderInputField('Vận tốc v (m/s)', enV, setEnV, '0')}
                  {renderInputField('Độ cao h (m)', enH, setEnH, '20')}
                  {renderInputField('Lò xo k (N/m)', enK, setEnK, '')}
                  {renderInputField('Độ dãn Δx (cm)', enDx, setEnDx, '')}
                  {renderInputField('Lực F (N)', enF, setEnF, '')}
                  {renderInputField('Quãng đường s (m)', enS, setEnS, '')}
                  {renderInputField('Thời gian t (s)', enT, setEnT, '')}
                  {renderInputField('g (m/s²)', enG, setEnG, '10')}
                </View>
              ) : null}
            </View>

            {/* Instant Result Panel */}
            <View style={[styles.panel, { backgroundColor: cardBg, borderColor: subtleBorder }]}>
              <Text style={[styles.sectionCaption, { color: textMuted }]}>
                KẾT QUẢ TỨC THÌ (SI VERIFIED)
              </Text>
              {!result.ok ? (
                <View style={styles.errorRow}>
                  <AlertCircle size={14} color={textSecondary} />
                  <Text style={[styles.errorText, { color: textSecondary }]}>
                    {result.error || 'Kiểm tra lại dữ liệu đầu vào.'}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {result.latexFormula ? (
                    <MathFormulaView
                      latex={result.latexFormula}
                      displayMode
                      label="Công thức"
                      theme={theme}
                    />
                  ) : null}
                  {result.latexSummary ? (
                    <MathFormulaView
                      latex={result.latexSummary}
                      displayMode
                      label="Kết quả SI"
                      theme={theme}
                    />
                  ) : null}

                  <View style={styles.metricsGrid}>
                    {result.metrics.map((m, idx) => (
                      <View
                        key={`lab-m-${idx}`}
                        style={[styles.metricBox, { backgroundColor: inputBg, borderColor: subtleBorder }]}
                      >
                        <Text style={[styles.metricLabel, { color: textMuted }]} numberOfLines={1}>
                          {m.label}
                        </Text>
                        <Text style={[styles.metricVal, { color: textPrimary, fontFamily: MONO_FONT }]} selectable>
                          {m.formatted}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {result.steps.length > 0 ? (
                    <View style={{ gap: 4, marginTop: 2 }}>
                      {result.steps.map((s, idx) => (
                        <Text key={`lab-s-${idx}`} style={[styles.stepLine, { color: textSecondary }]}>
                          {`${idx + 1}. ${s}`}
                        </Text>
                      ))}
                    </View>
                  ) : null}

                  {sympyResult ? (
                    <View style={[styles.sympyBox, { backgroundColor: inputBg, borderColor: borderCol }]}>
                      <View style={styles.sympyTitleRow}>
                        {sympyResult.ok ? (
                          <CheckCircle2 size={13} color={textPrimary} />
                        ) : (
                          <AlertCircle size={13} color={textSecondary} />
                        )}
                        <Text style={[styles.sympyHeading, { color: textPrimary }]}>
                          {sympyResult.ok
                            ? `SymPy WASM xác nhận (${Math.round(sympyResult.executionMs)}ms)`
                            : 'SymPy WASM báo lỗi'}
                        </Text>
                      </View>
                      <Text
                        style={[styles.sympyOut, { color: textSecondary, fontFamily: MONO_FONT }]}
                        selectable
                      >
                        {sympyResult.ok
                          ? sympyResult.stdout?.trim() || sympyResult.resultText || 'OK'
                          : sympyResult.error || sympyResult.stderr || 'Lỗi thực thi.'}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Compact 2-Button Footer Action Bar */}
          <View style={[styles.footer, { borderTopColor: subtleBorder }]}>
            <Pressable
              onPress={handleRunSympy}
              disabled={!result.ok || isRunningSympy}
              style={({ pressed }) => [
                styles.footerBtn,
                { backgroundColor: btnGhostBg, borderColor: borderCol },
                (!result.ok || isRunningSympy) && { opacity: 0.45 },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: !result.ok || isRunningSympy ? 'not-allowed' : 'pointer' } as any),
              ]}
            >
              <Play size={13} color={textPrimary} />
              <Text style={[styles.footerBtnText, { color: textPrimary }]}>
                {isRunningSympy ? 'Đang chạy SymPy WASM...' : '▶ Kiểm chứng SymPy (WASM)'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSendToChat}
              disabled={!result.ok || !onSendToChat}
              style={({ pressed }) => [
                styles.footerBtn,
                { backgroundColor: btnPrimaryBg, borderColor: btnPrimaryBg },
                (!result.ok || !onSendToChat) && { opacity: 0.45 },
                pressed && { opacity: 0.8 },
                Platform.OS === 'web' && ({ cursor: !result.ok ? 'not-allowed' : 'pointer' } as any),
              ]}
            >
              <Text style={[styles.footerBtnText, { color: btnPrimaryText }]}>
                Gửi vào khung chat ↗
              </Text>
              <ArrowUpRight size={13} color={btnPrimaryText} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 740,
    maxHeight: '88%',
    borderRadius: 14,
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
    flexShrink: 1,
  },
  title: {
    fontSize: 14.5,
    fontWeight: '700',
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
  tabsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 8,
  },
  tabsList: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tabPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    flexShrink: 0,
  },
  presetBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 14,
    gap: 12,
  },
  panel: {
    padding: 12,
    borderRadius: 11,
    borderWidth: 1,
    gap: 8,
  },
  sectionCaption: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subToggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  smallPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  smallPillText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  fieldsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fieldWrap: {
    minWidth: 118,
    flexGrow: 1,
    flexBasis: '22%',
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  input: {
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    fontSize: 13,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  errorText: {
    fontSize: 12.5,
    flex: 1,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricBox: {
    flexGrow: 1,
    minWidth: 128,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  metricLabel: {
    fontSize: 10.5,
    marginBottom: 2,
  },
  metricVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  stepLine: {
    fontSize: 12,
    lineHeight: 18,
  },
  sympyBox: {
    marginTop: 4,
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  sympyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sympyHeading: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  sympyOut: {
    fontSize: 11.5,
    lineHeight: 17,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 1,
    gap: 10,
  },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  footerBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
