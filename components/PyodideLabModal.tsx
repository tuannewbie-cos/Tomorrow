// components/PyodideLabModal.tsx — Tomorrow v4.27 (Day 31 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Python WASM Scratchpad & Runtime Control Modal (Cmd + K).
// Lazy-loads Pyodide (SymPy + NumPy) on demand, supports self-test, manual RAM reclamation, and J.A.R.V.I.S. handoff.

import React, { useEffect, useState } from 'react';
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
  Play,
  Download,
  CheckCircle2,
  Trash2,
  ArrowUpRight,
  Terminal,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import {
  ensurePyodideReady,
  executePythonInPyodide,
  getPyodideMemoryTelemetry,
  getPyodideRamPolicy,
  getPyodideStatus,
  reclaimPyodideMemory,
  runPyodideSelfTest,
  subscribePyodideStatus,
  terminateRuntime,
  type PyodideExecResult,
  type PyodideMemoryTelemetry,
  type PyodideRuntimeState,
  type PyodideRuntimeStatus,
} from '../services/pyodideRuntimeService';

export interface PyodideLabModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  onSendToJarvis?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

interface CodePreset {
  id: string;
  label: string;
  code: string;
}

const LAB_PRESETS: CodePreset[] = [
  {
    id: 'solve',
    label: 'Giải PT SymPy',
    code: [
      'import sympy as sp',
      "x = sp.Symbol('x')",
      'eq = sp.Eq(x**2 - 5*x + 6, 0)',
      'sol = sp.solve(eq, x)',
      'print(f"Nghiệm: x = {sol}")',
      'sol',
    ].join('\n'),
  },
  {
    id: 'calculus',
    label: 'Đạo hàm & Tích phân',
    code: [
      'import sympy as sp',
      "x = sp.Symbol('x')",
      'd_expr = sp.diff(x**3 + 2*x, x)',
      'i_expr = sp.integrate(sp.sin(x), (x, 0, sp.pi))',
      'print(f"d/dx(x^3 + 2x) = {d_expr}")',
      'print(f"∫_0^π sin(x)dx = {i_expr}")',
      '__tomorrow_result__ = f"d/dx = {d_expr} | ∫ = {i_expr}"',
    ].join('\n'),
  },
  {
    id: 'matrix',
    label: 'Ma trận NumPy',
    code: [
      'import numpy as np',
      'A = np.array([[3, 1], [2, 4]], dtype=float)',
      'det_a = round(float(np.linalg.det(A)), 6)',
      'eigvals = np.round(np.linalg.eigvals(A), 6).tolist()',
      'print(f"det(A) = {det_a}")',
      'print(f"Trị riêng = {eigvals}")',
      '__tomorrow_result__ = f"det(A)={det_a}, eigvals={eigvals}"',
    ].join('\n'),
  },
];

function formatRuntimeStateLabel(state: PyodideRuntimeState): string {
  switch (state) {
    case 'IDLE':
      return 'Chưa nạp • 0 MB RAM';
    case 'LOADING_RUNTIME':
      return 'Đang nạp lõi Pyodide WASM...';
    case 'LOADING_PACKAGES':
      return 'Đang nạp gói SymPy & NumPy...';
    case 'READY':
      return 'Sẵn sàng';
    case 'BUSY':
      return 'Đang thực thi...';
    case 'ERROR':
      return 'Lỗi nạp / Offline';
    default:
      return state;
  }
}

export const PyodideLabModal: React.FC<PyodideLabModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  onSendToJarvis,
}) => {
  const [status, setStatus] = useState<PyodideRuntimeStatus>(() => getPyodideStatus());
  const [telemetry, setTelemetry] = useState<PyodideMemoryTelemetry>(() => getPyodideMemoryTelemetry());
  const [code, setCode] = useState<string>(LAB_PRESETS[0].code);
  const [lastResult, setLastResult] = useState<PyodideExecResult | null>(null);
  const [actionBusy, setActionBusy] = useState<boolean>(false);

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
    if (!visible) return;
    setStatus(getPyodideStatus());
    setTelemetry(getPyodideMemoryTelemetry());
    const unsub = subscribePyodideStatus((next) => {
      setStatus(next);
      setTelemetry(getPyodideMemoryTelemetry());
    });
    return unsub;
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

  const isLoading =
    actionBusy ||
    status.state === 'LOADING_RUNTIME' ||
    status.state === 'LOADING_PACKAGES' ||
    status.state === 'BUSY';

  const handleWarmup = async () => {
    if (isLoading) return;
    setActionBusy(true);
    try {
      await ensurePyodideReady(['sympy', 'numpy']);
    } catch {
      // Status listener already reflects lastError cleanly
    } finally {
      setActionBusy(false);
    }
  };

  const handleSelfTest = async () => {
    if (isLoading) return;
    setActionBusy(true);
    try {
      const res = await runPyodideSelfTest();
      setLastResult(res);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSoftGc = async () => {
    if (isLoading || status.state === 'IDLE') return;
    setActionBusy(true);
    try {
      const nextTel = await reclaimPyodideMemory('soft_gc', 'manual');
      setTelemetry(nextTel);
    } finally {
      setActionBusy(false);
    }
  };

  const handleReleaseRam = () => {
    terminateRuntime();
    setTelemetry(getPyodideMemoryTelemetry());
    setLastResult(null);
  };

  const handleRunLocal = async () => {
    if (isLoading) return;
    setActionBusy(true);
    try {
      const res = await executePythonInPyodide(code, {
        packages: ['sympy', 'numpy'],
        timeoutMs: 8000,
        captureLatex: true,
      });
      setLastResult(res);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendToJarvis = () => {
    if (!onSendToJarvis) return;
    const trimmedCode = code.trim();
    if (!trimmedCode) return;

    const resultSnippet = lastResult?.ok
      ? `\n\nKết quả chạy cục bộ trên Pyodide WASM (${lastResult.executionMs}ms):\n- Kết quả: ${lastResult.resultText || '(không có)'}${lastResult.latex ? `\n- LaTeX: ${lastResult.latex}` : ''}${lastResult.stdout ? `\n- Output:\n${lastResult.stdout.slice(0, 600)}` : ''}`
      : lastResult?.error
        ? `\n\nLỗi khi chạy thử trên Pyodide WASM: ${lastResult.error}`
        : '';

    const handoffPrompt = `Giải thích chi tiết từng bước đoạn mã Python STEM này và kiểm chứng kết quả giúp mình:\n\n\`\`\`python\n${trimmedCode}\n\`\`\`${resultSnippet}`;
    onClose();
    onSendToJarvis(handoffPrompt);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: modalBg,
              borderColor: borderCol,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleGroup}>
              <Terminal size={17} color={textPrimary} />
              <View>
                <Text style={[styles.title, { color: textPrimary }]}>
                  Phòng Lab Python WASM
                </Text>
                <Text style={[styles.subtitle, { color: textSecondary }]}>
                  {`Pyodide v${status.pyodideVersion} • SymPy & NumPy • 100% Cục bộ (0-token)`}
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
              <X size={16} color={textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Runtime Status Bar */}
            <View style={[styles.statusCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <View style={styles.statusGrid}>
                <View style={styles.statusCell}>
                  <Text style={[styles.statLabel, { color: textMuted }]}>TRẠNG THÁI</Text>
                  <Text style={[styles.statValue, { color: textPrimary }]} numberOfLines={1}>
                    {formatRuntimeStateLabel(status.state)}
                  </Text>
                </View>
                <View style={styles.statusCell}>
                  <Text style={[styles.statLabel, { color: textMuted }]}>GÓI ĐÃ NẠP</Text>
                  <Text style={[styles.statValue, { color: textPrimary, fontFamily: MONO_FONT }]} numberOfLines={1}>
                    {status.loadedPackages.length > 0 ? status.loadedPackages.join(', ') : '—'}
                  </Text>
                </View>
                <View style={styles.statusCell}>
                  <Text style={[styles.statLabel, { color: textMuted }]}>LƯỢT / TỐC ĐỘ</Text>
                  <Text style={[styles.statValue, { color: textPrimary, fontFamily: MONO_FONT }]}>
                    {`${status.totalExecutions} lượt • ${status.lastExecutionMs !== null ? `${status.lastExecutionMs}ms` : '—'}`}
                  </Text>
                </View>
              </View>

              {/* Compact RAM Telemetry Line (Day 45) */}
              <Text style={[styles.ramTelemetryLine, { color: textSecondary, fontFamily: MONO_FONT }]} numberOfLines={1}>
                {`RAM ~${telemetry.estimatedHeapMb} MB (đỉnh ${telemetry.peakHeapMb} MB) • Tái chế ${telemetry.runsSinceRecycle}/${getPyodideRamPolicy().maxRunsBeforeRecycle} lượt (${telemetry.recycleCount}x) • GC ${telemetry.gcCount}x`}
              </Text>

              {status.lastError ? (
                <Text style={[styles.statusErrText, { color: textSecondary }]}>
                  {`Cảnh báo: ${status.lastError}`}
                </Text>
              ) : null}

              {/* Quick Control Buttons */}
              <View style={styles.controlRow}>
                <Pressable
                  onPress={handleWarmup}
                  disabled={isLoading}
                  style={({ pressed }) => [
                    styles.ctrlBtn,
                    { backgroundColor: btnGhostBg, borderColor: borderCol, opacity: isLoading ? 0.55 : pressed ? 0.78 : 1 },
                    Platform.OS === 'web' && ({ cursor: isLoading ? 'default' : 'pointer' } as any),
                  ]}
                >
                  <Download size={13} color={textPrimary} />
                  <Text style={[styles.ctrlBtnText, { color: textPrimary }]}>
                    Nạp Pyodide + SymPy/NumPy
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleSelfTest}
                  disabled={isLoading}
                  style={({ pressed }) => [
                    styles.ctrlBtn,
                    { backgroundColor: btnGhostBg, borderColor: borderCol, opacity: isLoading ? 0.55 : pressed ? 0.78 : 1 },
                    Platform.OS === 'web' && ({ cursor: isLoading ? 'default' : 'pointer' } as any),
                  ]}
                >
                  <CheckCircle2 size={13} color={textPrimary} />
                  <Text style={[styles.ctrlBtnText, { color: textPrimary }]}>
                    Chạy Self-Test
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleSoftGc}
                  disabled={isLoading || status.state === 'IDLE'}
                  style={({ pressed }) => [
                    styles.ctrlBtn,
                    {
                      backgroundColor: 'transparent',
                      borderColor: borderCol,
                      opacity: isLoading || status.state === 'IDLE' ? 0.45 : pressed ? 0.72 : 1,
                    },
                    Platform.OS === 'web' && ({ cursor: status.state === 'IDLE' ? 'default' : 'pointer' } as any),
                  ]}
                >
                  <RefreshCw size={13} color={textSecondary} />
                  <Text style={[styles.ctrlBtnText, { color: textSecondary }]}>
                    GC mềm
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleReleaseRam}
                  disabled={status.state === 'IDLE'}
                  style={({ pressed }) => [
                    styles.ctrlBtn,
                    {
                      backgroundColor: 'transparent',
                      borderColor: borderCol,
                      opacity: status.state === 'IDLE' ? 0.45 : pressed ? 0.72 : 1,
                    },
                    Platform.OS === 'web' && ({ cursor: status.state === 'IDLE' ? 'default' : 'pointer' } as any),
                  ]}
                >
                  <Trash2 size={13} color={textSecondary} />
                  <Text style={[styles.ctrlBtnText, { color: textSecondary }]}>
                    Giải phóng RAM
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Local Python Scratchpad */}
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: textSecondary }]}>
                SCRATCHPAD PYTHON CỤC BỘ
              </Text>
              <View style={styles.presetRow}>
                {LAB_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.id}
                    onPress={() => setCode(preset.code)}
                    style={({ pressed }) => [
                      styles.presetChip,
                      {
                        backgroundColor: cardBg,
                        borderColor: borderCol,
                        opacity: pressed ? 0.75 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.presetChipText, { color: textPrimary }]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <TextInput
              value={code}
              onChangeText={setCode}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              placeholder="Nhập mã Python (sympy, numpy, math)..."
              placeholderTextColor={textMuted}
              style={[
                styles.codeInput,
                {
                  backgroundColor: inputBg,
                  borderColor: borderCol,
                  color: textPrimary,
                  fontFamily: MONO_FONT,
                },
              ]}
            />

            {/* Run & Handoff Action Row */}
            <View style={styles.actionRow}>
              <Pressable
                onPress={handleRunLocal}
                disabled={isLoading || !code.trim()}
                style={({ pressed }) => [
                  styles.runBtn,
                  {
                    backgroundColor: btnPrimaryBg,
                    opacity: isLoading || !code.trim() ? 0.55 : pressed ? 0.82 : 1,
                  },
                  Platform.OS === 'web' && ({ cursor: isLoading ? 'default' : 'pointer' } as any),
                ]}
              >
                <Play size={13} color={btnPrimaryText} />
                <Text style={[styles.runBtnText, { color: btnPrimaryText }]}>
                  {isLoading ? 'Đang chạy...' : '▶ Chạy cục bộ (0 token)'}
                </Text>
              </Pressable>

              {onSendToJarvis ? (
                <Pressable
                  onPress={handleSendToJarvis}
                  disabled={!code.trim()}
                  style={({ pressed }) => [
                    styles.handoffBtn,
                    {
                      backgroundColor: btnGhostBg,
                      borderColor: borderCol,
                      opacity: !code.trim() ? 0.5 : pressed ? 0.8 : 1,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.handoffBtnText, { color: textPrimary }]}>
                    Gửi sang J.A.R.V.I.S. giải thích
                  </Text>
                  <ArrowUpRight size={14} color={textPrimary} />
                </Pressable>
              ) : null}
            </View>

            {/* Execution Output Panel */}
            {lastResult ? (
              <View style={[styles.outputCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                <View style={styles.outputHeader}>
                  <Text style={[styles.statLabel, { color: textSecondary }]}>
                    {lastResult.ok ? 'KẾT QUẢ THỰC THI' : 'CẢNH BÁO / LỖI'}
                  </Text>
                  <Text style={[styles.statLabel, { color: textMuted, fontFamily: MONO_FONT }]}>
                    {`${lastResult.executionMs}ms`}
                  </Text>
                </View>

                {!lastResult.ok ? (
                  <View style={styles.errRow}>
                    <ShieldAlert size={14} color={textPrimary} />
                    <Text style={[styles.outputMono, { color: textSecondary, fontFamily: MONO_FONT, flex: 1 }]}>
                      {lastResult.blockedReason || lastResult.error || 'Lỗi không xác định.'}
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 6 }}>
                    {lastResult.resultText ? (
                      <Text
                        style={[styles.outputResultMain, { color: textPrimary, fontFamily: MONO_FONT }]}
                        selectable
                      >
                        {lastResult.resultText}
                      </Text>
                    ) : null}
                    {lastResult.latex ? (
                      <MathFormulaView
                        latex={lastResult.latex}
                        displayMode
                        label="SymPy"
                        theme={theme}
                      />
                    ) : null}
                    {lastResult.stdout ? (
                      <View style={[styles.stdoutBox, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                        <Text style={[styles.statLabel, { color: textMuted, marginBottom: 3 }]}>STDOUT</Text>
                        <Text
                          style={[styles.outputMono, { color: textSecondary, fontFamily: MONO_FONT }]}
                          selectable
                        >
                          {lastResult.stdout}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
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
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    width: '100%',
  },
  bodyContent: {
    padding: 18,
    gap: 14,
  },
  statusCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    gap: 11,
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statusCell: {
    flex: 1,
    minWidth: 150,
    gap: 2,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusErrText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  ramTelemetryLine: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  controlRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  ctrlBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.45,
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
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  codeInput: {
    minHeight: 140,
    maxHeight: 240,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    lineHeight: 19,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  runBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
  },
  runBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  handoffBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  handoffBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  outputCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  outputHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  outputResultMain: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  outputMono: {
    fontSize: 12,
    lineHeight: 17,
  },
  stdoutBox: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 9,
  },
  errRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
});
