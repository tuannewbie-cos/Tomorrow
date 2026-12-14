// components/PhysicsPlotStudioModal.tsx — Tomorrow v4.30 (Day 34 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Interactive Physics & Function Plot Studio Modal (Cmd + K).
// 4 instant tabs (< 3ms): Hàm số, Ném xiên, Dao động (SHM), Sóng cơ,
// with 2-3 presets per tab, live embedded PhysicsPlotCard preview, .SVG export & Chat Handoff.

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
import { X, Activity, Download, ArrowUpRight } from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { ensureKatexStylesLoaded } from '../services/mathLatexService';
import {
  buildPlotSpecFromPhysicsSeed,
  buildStandaloneSvgMarkup,
  compileSafeMathExpression,
  expressionToSimpleLatex,
  formatPlotNumber,
  samplePhysicsPlot,
  sanitizePlotSpecForStorage,
  type PhysicsPlotMode,
  type PhysicsPlotSpec,
} from '../services/physicsPlotterService';
import { PhysicsPlotCard, triggerSvgDownload } from './PhysicsPlotCard';

export interface PhysicsPlotStudioModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  initialSpec?: PhysicsPlotSpec | null;
  onSendToChat?: (promptText: string) => void;
}

const STUDIO_TABS: Array<{ id: PhysicsPlotMode; label: string }> = [
  { id: 'FUNCTION', label: 'Hàm số' },
  { id: 'PROJECTILE', label: 'Ném xiên' },
  { id: 'SHM', label: 'Dao động (SHM)' },
  { id: 'WAVE', label: 'Sóng cơ' },
];

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

function parseNum(raw: string, fallback: number): number {
  const n = Number((raw || '').trim().replace(/,/g, '.'));
  return Number.isFinite(n) ? n : fallback;
}

export const PhysicsPlotStudioModal: React.FC<PhysicsPlotStudioModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  initialSpec,
  onSendToChat,
}) => {
  const [activeTab, setActiveTab] = useState<PhysicsPlotMode>('FUNCTION');
  const [exported, setExported] = useState(false);

  // Tab 1: FUNCTION
  const [fnExpr1, setFnExpr1] = useState('sin(x)');
  const [fnExpr2, setFnExpr2] = useState('cos(x)');
  const [fnXMin, setFnXMin] = useState('-6.28');
  const [fnXMax, setFnXMax] = useState('6.28');

  // Tab 2: PROJECTILE
  const [projV0, setProjV0] = useState('25');
  const [projAngle, setProjAngle] = useState('45');
  const [projH0, setProjH0] = useState('0');
  const [projG, setProjG] = useState('9.81');

  // Tab 3: SHM
  const [shmA, setShmA] = useState('5');
  const [shmOmega, setShmOmega] = useState('2');
  const [shmPhi, setShmPhi] = useState('0');
  const [shmGamma, setShmGamma] = useState('0');

  // Tab 4: WAVE
  const [waveA, setWaveA] = useState('2');
  const [waveLambda, setWaveLambda] = useState('4');
  const [waveFreq, setWaveFreq] = useState('1.5');
  const [waveStanding, setWaveStanding] = useState(false);

  const isDark = themeMode === 'dark';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const cardBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const inputBg = isDark ? '#101012' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const btnPrimaryBg = isDark ? '#F4F4F5' : '#111113';
  const btnPrimaryText = isDark ? '#111113' : '#FFFFFF';
  const btnGhostBg = isDark ? '#242429' : '#EBEBED';
  const emberAccent = isDark ? '#D97757' : '#C2593B';

  useEffect(() => {
    if (visible && Platform.OS === 'web') {
      ensureKatexStylesLoaded();
    }
  }, [visible]);

  // Hydrate initialSpec when opened via "Mở Studio ↗" from a chat card
  useEffect(() => {
    if (!visible || !initialSpec) return;
    setActiveTab(initialSpec.mode);
    if (initialSpec.mode === 'FUNCTION' && initialSpec.expressions) {
      setFnExpr1(initialSpec.expressions[0]?.expr || 'sin(x)');
      setFnExpr2(initialSpec.expressions[1]?.expr || '');
      setFnXMin(String(initialSpec.xRange?.[0] ?? -10));
      setFnXMax(String(initialSpec.xRange?.[1] ?? 10));
    } else if (initialSpec.mode === 'PROJECTILE' && initialSpec.projectile) {
      setProjV0(String(initialSpec.projectile.v0));
      setProjAngle(String(initialSpec.projectile.angleDeg));
      setProjH0(String(initialSpec.projectile.h0));
      setProjG(String(initialSpec.projectile.g));
    } else if (initialSpec.mode === 'SHM' && initialSpec.shm) {
      setShmA(String(initialSpec.shm.amplitude));
      setShmOmega(String(initialSpec.shm.omega));
      setShmPhi(String(initialSpec.shm.phiRad));
      setShmGamma(String(initialSpec.shm.damping ?? 0));
    } else if (initialSpec.mode === 'WAVE' && initialSpec.wave) {
      setWaveA(String(initialSpec.wave.amplitude));
      setWaveLambda(String(initialSpec.wave.wavelength));
      setWaveFreq(String(initialSpec.wave.frequency));
      setWaveStanding(Boolean(initialSpec.wave.standing));
    }
  }, [visible, initialSpec]);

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

  const { previewSpec, exprError } = useMemo((): {
    previewSpec: PhysicsPlotSpec | null;
    exprError: string | null;
  } => {
    if (activeTab === 'FUNCTION') {
      const e1 = fnExpr1.trim();
      const e2 = fnExpr2.trim();
      if (!e1) return { previewSpec: null, exprError: 'Nhập biểu thức f₁(x) để vẽ đồ thị.' };
      const c1 = compileSafeMathExpression(e1);
      if (!c1.ok) return { previewSpec: null, exprError: c1.message };
      const exprs: Array<{ expr: string; label?: string }> = [{ expr: c1.normalized, label: `f₁(x)` }];
      if (e2) {
        const c2 = compileSafeMathExpression(e2);
        if (!c2.ok) return { previewSpec: null, exprError: `f₂(x): ${c2.message}` };
        exprs.push({ expr: c2.normalized, label: `f₂(x)` });
      }
      const lo = parseNum(fnXMin, -10);
      const hi = parseNum(fnXMax, 10);
      const xRange: [number, number] = hi > lo ? [lo, hi] : [-10, 10];
      const latexEquation =
        exprs.length === 1
          ? `y = ${expressionToSimpleLatex(exprs[0].expr)}`
          : `f_1(x) = ${expressionToSimpleLatex(exprs[0].expr)}, \\quad f_2(x) = ${expressionToSimpleLatex(exprs[1].expr)}`;
      return {
        exprError: null,
        previewSpec: sanitizePlotSpecForStorage({
          mode: 'FUNCTION',
          title:
            exprs.length === 1
              ? `Đồ thị y = ${exprs[0].expr}`
              : `Đồ thị ${exprs[0].expr} & ${exprs[1].expr}`,
          xLabel: 'x',
          yLabel: 'y',
          latexEquation,
          expressions: exprs,
          xRange,
        }),
      };
    }

    if (activeTab === 'PROJECTILE') {
      const v0 = Math.max(1, parseNum(projV0, 25));
      const angleDeg = Math.max(0, Math.min(89, parseNum(projAngle, 45)));
      const h0 = Math.max(0, parseNum(projH0, 0));
      const g = Math.max(0.1, parseNum(projG, 9.81));
      return {
        exprError: null,
        previewSpec: buildPlotSpecFromPhysicsSeed({
          kind: 'projectile',
          params: { v0, angleDeg, h0, g },
        }),
      };
    }

    if (activeTab === 'SHM') {
      const amplitude = Math.max(0.1, parseNum(shmA, 5));
      const omega = Math.max(0.1, parseNum(shmOmega, 2));
      const phiRad = parseNum(shmPhi, 0);
      const damping = Math.max(0, parseNum(shmGamma, 0));
      const dampStr = damping > 0 ? `e^{-${formatPlotNumber(damping, 2)}t}` : '';
      const phiStr =
        Math.abs(phiRad) < 1e-6
          ? ''
          : phiRad > 0
            ? ` + ${formatPlotNumber(phiRad, 2)}`
            : ` - ${formatPlotNumber(Math.abs(phiRad), 2)}`;
      return {
        exprError: null,
        previewSpec: sanitizePlotSpecForStorage({
          mode: 'SHM',
          title: damping > 0 ? 'Dao động tắt dần x(t)' : 'Dao động điều hòa x(t)',
          xLabel: 't (s)',
          yLabel: 'x',
          latexEquation: `x(t) = ${formatPlotNumber(amplitude, 2)}${dampStr}\\cos(${formatPlotNumber(omega, 2)}t${phiStr})`,
          shm: { amplitude, omega, phiRad, ...(damping > 0 ? { damping } : {}) },
        }),
      };
    }

    // WAVE
    const amplitude = Math.max(0.1, parseNum(waveA, 2));
    const wavelength = Math.max(0.2, parseNum(waveLambda, 4));
    const frequency = Math.max(0.1, parseNum(waveFreq, 1.5));
    const k = (2 * Math.PI) / wavelength;
    const omega = 2 * Math.PI * frequency;
    return {
      exprError: null,
      previewSpec: sanitizePlotSpecForStorage({
        mode: 'WAVE',
        title: waveStanding ? 'Mô phỏng Sóng dừng y(x, t)' : 'Mô phỏng Sóng cơ truyền y(x, t)',
        xLabel: 'x (m)',
        yLabel: 'y (m)',
        latexEquation: waveStanding
          ? `y(x,t) = ${formatPlotNumber(2 * amplitude, 2)}\\sin(${formatPlotNumber(k, 2)}x)\\cos(${formatPlotNumber(omega, 2)}t)`
          : `y(x,t) = ${formatPlotNumber(amplitude, 2)}\\sin(${formatPlotNumber(k, 2)}x - ${formatPlotNumber(omega, 2)}t)`,
        wave: { amplitude, wavelength, frequency, standing: waveStanding },
      }),
    };
  }, [
    activeTab,
    fnExpr1,
    fnExpr2,
    fnXMin,
    fnXMax,
    projV0,
    projAngle,
    projH0,
    projG,
    shmA,
    shmOmega,
    shmPhi,
    shmGamma,
    waveA,
    waveLambda,
    waveFreq,
    waveStanding,
  ]);

  const handleExportSvg = () => {
    if (!previewSpec) return;
    const sampled = samplePhysicsPlot(previewSpec);
    if (!sampled.ok) return;
    const markup = buildStandaloneSvgMarkup(sampled, isDark ? 'dark' : 'light');
    if (triggerSvgDownload(markup, previewSpec.title)) {
      setExported(true);
      setTimeout(() => setExported(false), 1800);
    }
  };

  const handleSendToChat = () => {
    if (!previewSpec || !onSendToChat) return;
    let prompt = '';
    if (previewSpec.mode === 'FUNCTION' && previewSpec.expressions) {
      const exprText = previewSpec.expressions.map((e) => e.expr).join(', ');
      const r = previewSpec.xRange || [-10, 10];
      prompt = `/plot ${exprText} [${formatPlotNumber(r[0], 2)}, ${formatPlotNumber(r[1], 2)}]`;
    } else if (previewSpec.mode === 'PROJECTILE' && previewSpec.projectile) {
      const { v0, angleDeg, h0, g } = previewSpec.projectile;
      prompt = `/plot projectile v0=${v0} angle=${angleDeg} h0=${h0} g=${g}`;
    } else if (previewSpec.mode === 'SHM' && previewSpec.shm) {
      const { amplitude, omega, phiRad, damping } = previewSpec.shm;
      prompt = `/plot shm A=${amplitude} omega=${omega} phi=${phiRad}${damping ? ` damping=${damping}` : ''}`;
    } else if (previewSpec.mode === 'WAVE' && previewSpec.wave) {
      const { amplitude, wavelength, frequency, standing } = previewSpec.wave;
      prompt = `/plot wave A=${amplitude} lambda=${wavelength} f=${frequency}${standing ? ' standing' : ''}`;
    }
    if (prompt) {
      onClose();
      onSendToChat(prompt);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.modalCard, { backgroundColor: modalBg, borderColor: borderCol }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleGroup}>
              <Activity size={16} color={emberAccent} />
              <Text style={[styles.headerTitle, { color: textPrimary }]}>
                Studio Đồ thị Vật lý & Hàm số (0-Token • SVG)
              </Text>
            </View>
            <Pressable
              onPress={onClose}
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

          {/* 4 Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: subtleBorder }]}>
            {STUDIO_TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setActiveTab(t.id)}
                  style={[
                    styles.tabBtn,
                    {
                      backgroundColor: active ? btnPrimaryBg : 'transparent',
                      borderColor: active ? btnPrimaryBg : borderCol,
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
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Body */}
          <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.bodyContent}>
            {/* Tab-specific inputs & quick presets */}
            <View style={[styles.formCard, { backgroundColor: cardBg, borderColor: subtleBorder }]}>
              {activeTab === 'FUNCTION' ? (
                <>
                  <View style={styles.presetRow}>
                    <Text style={[styles.presetLabel, { color: textMuted }]}>Mẫu nhanh:</Text>
                    {[
                      { label: 'sin(x) & cos(x)', e1: 'sin(x)', e2: 'cos(x)', lo: '-6.28', hi: '6.28' },
                      { label: 'x^2 - 4x + 3', e1: 'x^2 - 4x + 3', e2: '', lo: '-2', hi: '6' },
                      { label: '1/x (Tiệm cận)', e1: '1/x', e2: '', lo: '-5', hi: '5' },
                    ].map((p) => (
                      <Pressable
                        key={p.label}
                        onPress={() => {
                          setFnExpr1(p.e1);
                          setFnExpr2(p.e2);
                          setFnXMin(p.lo);
                          setFnXMax(p.hi);
                        }}
                        style={[
                          styles.presetChip,
                          { backgroundColor: btnGhostBg },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.presetChipText, { color: textPrimary }]}>{p.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.fieldRow}>
                    <View style={[styles.fieldCol, { flex: 2 }]}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Hàm f₁(x)</Text>
                      <TextInput
                        value={fnExpr1}
                        onChangeText={setFnExpr1}
                        placeholder="VD: sin(x), x^3 - 3x"
                        placeholderTextColor={textMuted}
                        style={[
                          styles.input,
                          { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                        ]}
                      />
                    </View>
                    <View style={[styles.fieldCol, { flex: 2 }]}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Hàm f₂(x) (tùy chọn)</Text>
                      <TextInput
                        value={fnExpr2}
                        onChangeText={setFnExpr2}
                        placeholder="VD: cos(x)"
                        placeholderTextColor={textMuted}
                        style={[
                          styles.input,
                          { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                        ]}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>xMin</Text>
                      <TextInput
                        value={fnXMin}
                        onChangeText={setFnXMin}
                        style={[
                          styles.input,
                          { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                        ]}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>xMax</Text>
                      <TextInput
                        value={fnXMax}
                        onChangeText={setFnXMax}
                        style={[
                          styles.input,
                          { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                        ]}
                      />
                    </View>
                  </View>
                </>
              ) : null}

              {activeTab === 'PROJECTILE' ? (
                <>
                  <View style={styles.presetRow}>
                    <Text style={[styles.presetLabel, { color: textMuted }]}>Mẫu nhanh:</Text>
                    {[
                      { label: '45° tầm xa cực đại', v0: '25', a: '45', h0: '0', g: '9.81' },
                      { label: 'Ném ngang h=20m', v0: '15', a: '0', h0: '20', g: '10' },
                      { label: 'Ném xiên 30° g=10', v0: '20', a: '30', h0: '0', g: '10' },
                    ].map((p) => (
                      <Pressable
                        key={p.label}
                        onPress={() => {
                          setProjV0(p.v0);
                          setProjAngle(p.a);
                          setProjH0(p.h0);
                          setProjG(p.g);
                        }}
                        style={[
                          styles.presetChip,
                          { backgroundColor: btnGhostBg },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.presetChipText, { color: textPrimary }]}>{p.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.fieldRow}>
                    {[
                      { label: 'v₀ (m/s)', val: projV0, set: setProjV0 },
                      { label: 'Góc α (°)', val: projAngle, set: setProjAngle },
                      { label: 'Độ cao h₀ (m)', val: projH0, set: setProjH0 },
                      { label: 'g (m/s²)', val: projG, set: setProjG },
                    ].map((f) => (
                      <View key={f.label} style={styles.fieldCol}>
                        <Text style={[styles.fieldLabel, { color: textSecondary }]}>{f.label}</Text>
                        <TextInput
                          value={f.val}
                          onChangeText={f.set}
                          style={[
                            styles.input,
                            { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                          ]}
                        />
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {activeTab === 'SHM' ? (
                <>
                  <View style={styles.presetRow}>
                    <Text style={[styles.presetLabel, { color: textMuted }]}>Mẫu nhanh:</Text>
                    {[
                      { label: 'Điều hòa chuẩn', a: '5', w: '2', p: '0', d: '0' },
                      { label: 'Dao động tắt dần', a: '6', w: '3', p: '0', d: '0.2' },
                    ].map((p) => (
                      <Pressable
                        key={p.label}
                        onPress={() => {
                          setShmA(p.a);
                          setShmOmega(p.w);
                          setShmPhi(p.p);
                          setShmGamma(p.d);
                        }}
                        style={[
                          styles.presetChip,
                          { backgroundColor: btnGhostBg },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.presetChipText, { color: textPrimary }]}>{p.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.fieldRow}>
                    {[
                      { label: 'Biên độ A', val: shmA, set: setShmA },
                      { label: 'ω (rad/s)', val: shmOmega, set: setShmOmega },
                      { label: 'Pha φ (rad)', val: shmPhi, set: setShmPhi },
                      { label: 'Tắt dần γ', val: shmGamma, set: setShmGamma },
                    ].map((f) => (
                      <View key={f.label} style={styles.fieldCol}>
                        <Text style={[styles.fieldLabel, { color: textSecondary }]}>{f.label}</Text>
                        <TextInput
                          value={f.val}
                          onChangeText={f.set}
                          style={[
                            styles.input,
                            { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                          ]}
                        />
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {activeTab === 'WAVE' ? (
                <>
                  <View style={styles.presetRow}>
                    <Text style={[styles.presetLabel, { color: textMuted }]}>Mẫu nhanh:</Text>
                    {[
                      { label: 'Sóng hình sin', a: '2', l: '4', f: '1.5', st: false },
                      { label: 'Sóng dừng giao thoa', a: '1.5', l: '4', f: '1.5', st: true },
                    ].map((p) => (
                      <Pressable
                        key={p.label}
                        onPress={() => {
                          setWaveA(p.a);
                          setWaveLambda(p.l);
                          setWaveFreq(p.f);
                          setWaveStanding(p.st);
                        }}
                        style={[
                          styles.presetChip,
                          { backgroundColor: btnGhostBg },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.presetChipText, { color: textPrimary }]}>{p.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.fieldRow}>
                    {[
                      { label: 'Biên độ A (m)', val: waveA, set: setWaveA },
                      { label: 'Bước sóng λ (m)', val: waveLambda, set: setWaveLambda },
                      { label: 'Tần số f (Hz)', val: waveFreq, set: setWaveFreq },
                    ].map((f) => (
                      <View key={f.label} style={styles.fieldCol}>
                        <Text style={[styles.fieldLabel, { color: textSecondary }]}>{f.label}</Text>
                        <TextInput
                          value={f.val}
                          onChangeText={f.set}
                          style={[
                            styles.input,
                            { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                          ]}
                        />
                      </View>
                    ))}
                    <View style={styles.fieldCol}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>Chế độ</Text>
                      <Pressable
                        onPress={() => setWaveStanding((s) => !s)}
                        style={[
                          styles.modeToggleBtn,
                          { backgroundColor: waveStanding ? btnPrimaryBg : btnGhostBg, borderColor: borderCol },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={{
                            color: waveStanding ? btnPrimaryText : textPrimary,
                            fontSize: 12,
                            fontWeight: '600',
                          }}
                        >
                          {waveStanding ? 'Sóng dừng' : 'Sóng truyền'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                </>
              ) : null}

              {exprError ? (
                <Text style={[styles.errorText, { color: emberAccent }]}>{exprError}</Text>
              ) : null}
            </View>

            {/* Live Interactive SVG Preview */}
            {previewSpec ? (
              <PhysicsPlotCard spec={previewSpec} theme={theme} inStudio />
            ) : null}
          </ScrollView>

          {/* Bottom 2-button action bar */}
          <View style={[styles.footer, { borderTopColor: subtleBorder }]}>
            <Pressable
              onPress={handleExportSvg}
              disabled={!previewSpec}
              style={({ pressed }) => [
                styles.footerBtnGhost,
                { backgroundColor: btnGhostBg, borderColor: borderCol, opacity: !previewSpec ? 0.5 : pressed ? 0.75 : 1 },
                Platform.OS === 'web' && ({ cursor: previewSpec ? 'pointer' : 'not-allowed' } as any),
              ]}
            >
              <Download size={13} color={textPrimary} />
              <Text style={[styles.footerBtnGhostText, { color: textPrimary }]}>
                {exported ? 'Đã tải .SVG' : 'Xuất ảnh .SVG'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSendToChat}
              disabled={!previewSpec || !onSendToChat}
              style={({ pressed }) => [
                styles.footerBtnPrimary,
                { backgroundColor: btnPrimaryBg, opacity: !previewSpec ? 0.5 : pressed ? 0.8 : 1 },
                Platform.OS === 'web' && ({ cursor: previewSpec ? 'pointer' : 'not-allowed' } as any),
              ]}
            >
              <Text style={[styles.footerBtnPrimaryText, { color: btnPrimaryText }]}>
                Chèn vào khung chat
              </Text>
              <ArrowUpRight size={14} color={btnPrimaryText} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 740,
    maxHeight: '90%',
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
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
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
    flexGrow: 0,
  },
  bodyContent: {
    padding: 14,
    gap: 10,
  },
  formCard: {
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
    gap: 10,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  presetChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  fieldRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fieldCol: {
    flex: 1,
    minWidth: 96,
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 7,
    fontSize: 12.5,
  },
  modeToggleBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 7,
    alignItems: 'center',
  },
  errorText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  footerBtnGhost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  footerBtnGhostText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  footerBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  footerBtnPrimaryText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
