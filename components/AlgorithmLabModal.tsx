// components/AlgorithmLabModal.tsx — Tomorrow v4.37 (Day 41 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Algorithm & Complexity Lab Studio Modal (Cmd+K / /algo / CodeBlock O(n)).
// 3 Tabs:
// 1. Big-O & Flowchart (Static Analyzer + KaTeX + SVG Growth Curve + Mermaid Flowchart)
// 2. Debug Trace Từng Dòng (Offline 6 Presets 0ms + Live Python Pyodide WASM sys.settrace)
// 3. Cấu trúc Dữ liệu (Array / Linked List / Stack / Queue / BST / Min-Heap / Graph SVG + Mermaid)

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
  Activity,
  GitBranch,
  Play,
  Copy,
  Check,
  Sparkles,
  Layers,
  ShieldAlert,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import {
  ComplexityCurveSvg,
  DiagramGeometrySvg,
  TraceStepperView,
  type AlgorithmLabModalSeed,
} from './AlgorithmLabCard';
import {
  analyzeCodeComplexity,
  buildDataStructureVisual,
  buildPyodideTraceWrapper,
  complexityClassToLatex,
  generateFlowchartMermaid,
  parsePyodideTraceOutput,
  traceAlgorithmSteps,
  type DataStructureKind,
  type TraceInputSpec,
  type TracePresetId,
  type TraceResult,
} from '../services/algorithmLabService';
import { executePythonInPyodide } from '../services/pyodideRuntimeService';

export interface AlgorithmLabModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  initialSeed?: AlgorithmLabModalSeed | null;
  onSendToChat?: (promptText: string) => void;
}

type ModalTab = 'bigo' | 'trace' | 'ds';
type TraceMode = 'offline' | 'pyodide';

const MONO_FONT = Platform.select({
  web: "'SFMono-Regular', ui-monospace, Menlo, Monaco, Consolas, monospace",
  ios: 'Menlo',
  default: 'monospace',
});

const BIGO_PRESETS: ReadonlyArray<{ id: string; label: string; lang: string; code: string }> = [
  {
    id: 'bs',
    label: 'Binary Search O(log n)',
    lang: 'python',
    code: `def binary_search(arr, target):
    l, r = 0, len(arr) - 1
    while l <= r:
        mid = (l + r) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            l = mid + 1
        else:
            r = mid - 1
    return -1`,
  },
  {
    id: 'bubble',
    label: 'Bubble Sort O(n²)',
    lang: 'python',
    code: `def bubble_sort(arr):
    n = len(arr)
    for i in range(n - 1):
        for j in range(n - 1 - i):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
    return arr`,
  },
  {
    id: 'fib',
    label: 'Naive Fibonacci O(2ⁿ)',
    lang: 'python',
    code: `def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)`,
  },
];

const TRACE_PRESET_OPTIONS: ReadonlyArray<{ id: TracePresetId; label: string; defaultInput: string }> = [
  { id: 'binary_search', label: 'Binary Search', defaultInput: '[1, 3, 5, 7, 9, 11, 13] target=9' },
  { id: 'bubble_sort', label: 'Bubble Sort', defaultInput: '[5, 1, 4, 2, 8]' },
  { id: 'insertion_sort', label: 'Insertion Sort', defaultInput: '[7, 3, 5, 2, 6]' },
  { id: 'quick_sort', label: 'Quick Sort', defaultInput: '[5, 2, 9, 1, 6, 3]' },
  { id: 'bfs_graph', label: 'BFS Graph', defaultInput: 'A-B, A-C, B-D, B-E, C-F' },
  { id: 'dijkstra', label: 'Dijkstra', defaultInput: 'A-B:4, A-C:2, B-D:5, C-B:1, C-D:8, D-E:2' },
];

const DS_OPTIONS: ReadonlyArray<{ id: DataStructureKind; label: string; defaultInput: string }> = [
  { id: 'array', label: 'Array', defaultInput: '4, 12, 7, 19, 3, 8' },
  { id: 'linked_list', label: 'Linked List', defaultInput: '10, 20, 30, 40' },
  { id: 'stack', label: 'Stack', defaultInput: '12, 25, 38, 49' },
  { id: 'queue', label: 'Queue', defaultInput: 'A, B, C, D, E' },
  { id: 'bst', label: 'BST', defaultInput: '8, 3, 10, 1, 6, 14' },
  { id: 'heap', label: 'Min-Heap', defaultInput: '15, 10, 8, 12, 20, 5, 3' },
  { id: 'graph', label: 'Graph', defaultInput: 'A-B:4, A-C:2, B-D:5, C-D:1, C-E:3' },
];

const DEFAULT_PYODIDE_TRACE_CODE = `arr = [4, 1, 3, 2]
total = 0
for i in range(len(arr)):
    total += arr[i]
    print(f"i={i}, total={total}")`;

function parseUserTraceInput(raw: string): TraceInputSpec {
  const spec: TraceInputSpec = {};
  const arrM = raw.match(/\[([^\]]+)\]/);
  if (arrM) {
    const nums = arrM[1]
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (nums.length > 0) spec.array = nums;
  } else if (/^\s*-?\d+(?:\s*,\s*-?\d+)+\s*$/.test(raw)) {
    spec.array = raw.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
  }
  const tgtM = raw.match(/(?:target|x|k)\s*[=:]?\s*(-?\d+(?:\.\d+)?)/i);
  if (tgtM) spec.target = Number(tgtM[1]);
  if (/[A-Za-z0-9_]+\s*(?:->|-)\s*[A-Za-z0-9_]+/.test(raw)) {
    spec.graphEdges = raw;
  }
  return spec;
}

async function copyToClip(text: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export const AlgorithmLabModal: React.FC<AlgorithmLabModalProps> = ({
  visible,
  onClose,
  theme,
  initialSeed,
  onSendToChat,
}) => {
  const isDark = theme.mode === 'dark';
  const overlayBg = 'rgba(0, 0, 0, 0.65)';
  const modalBg = isDark ? '#141417' : '#FBFBFB';
  const surfaceBg = isDark ? '#1B1B1F' : '#F4F4F5';
  const innerBg = isDark ? '#111114' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255,255,255,0.1)' : '#E4E4E7';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeText = isDark ? '#111113' : '#FFFFFF';

  const [activeTab, setActiveTab] = useState<ModalTab>('bigo');

  // Tab 1: Big-O & Flowchart
  const [codeInput, setCodeInput] = useState(BIGO_PRESETS[0].code);
  const [langChoice, setLangChoice] = useState<string>('auto');
  const [flowView, setFlowView] = useState<'svg' | 'mermaid'>('svg');
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  // Tab 2: Trace
  const [traceMode, setTraceMode] = useState<TraceMode>('offline');
  const [tracePreset, setTracePreset] = useState<TracePresetId>('binary_search');
  const [traceInputText, setTraceInputText] = useState(TRACE_PRESET_OPTIONS[0].defaultInput);
  const [pyTraceCode, setPyTraceCode] = useState(DEFAULT_PYODIDE_TRACE_CODE);
  const [pyTraceResult, setPyTraceResult] = useState<TraceResult | null>(null);
  const [pyTraceStdout, setPyTraceStdout] = useState('');
  const [pyTraceError, setPyTraceError] = useState<string | null>(null);
  const [pyTraceRunning, setPyTraceRunning] = useState(false);

  // Tab 3: Data Structure
  const [dsKind, setDsKind] = useState<DataStructureKind>('bst');
  const [dsInput, setDsInput] = useState('8, 3, 10, 1, 6, 14');
  const [dsView, setDsView] = useState<'svg' | 'mermaid'>('svg');

  // Apply initial seed when opened from CodeBlock O(n) / Card / /algo
  useEffect(() => {
    if (!visible || !initialSeed) return;
    if (initialSeed.tab) setActiveTab(initialSeed.tab);
    if (initialSeed.code) setCodeInput(initialSeed.code);
    if (initialSeed.language) setLangChoice(initialSeed.language);
    if (initialSeed.presetId) {
      setTracePreset(initialSeed.presetId);
      const found = TRACE_PRESET_OPTIONS.find((o) => o.id === initialSeed.presetId);
      if (found) setTraceInputText(found.defaultInput);
    }
    if (initialSeed.dsKind) {
      setDsKind(initialSeed.dsKind);
      if (initialSeed.dsInput) {
        setDsInput(initialSeed.dsInput);
      } else {
        const found = DS_OPTIONS.find((o) => o.id === initialSeed.dsKind);
        if (found) setDsInput(found.defaultInput);
      }
    }
  }, [visible, initialSeed]);

  // Escape to close on Web/macOS
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const complexityReport = useMemo(
    () => analyzeCodeComplexity(codeInput, langChoice === 'auto' ? undefined : langChoice),
    [codeInput, langChoice]
  );

  const flowchartResult = useMemo(
    () => generateFlowchartMermaid(codeInput, langChoice === 'auto' ? undefined : langChoice),
    [codeInput, langChoice]
  );

  const offlineTrace = useMemo(
    () => traceAlgorithmSteps(tracePreset, parseUserTraceInput(traceInputText)),
    [tracePreset, traceInputText]
  );

  const dsVisual = useMemo(() => buildDataStructureVisual(dsKind, dsInput), [dsKind, dsInput]);

  const handleRunPyodideTrace = async () => {
    setPyTraceError(null);
    setPyTraceStdout('');
    const wrapped = buildPyodideTraceWrapper(pyTraceCode, 80);
    if (!wrapped.ok || !wrapped.wrappedCode || !wrapped.codeLines) {
      setPyTraceError(wrapped.blockedReason || 'Mã Python không hợp lệ.');
      setPyTraceResult(null);
      return;
    }

    setPyTraceRunning(true);
    try {
      const execRes = await executePythonInPyodide(wrapped.wrappedCode, {
        packages: [],
        timeoutMs: 10000,
        captureLatex: false,
      });
      if (!execRes.ok) {
        setPyTraceError(execRes.blockedReason || execRes.error || execRes.stderr || 'Lỗi thực thi Pyodide.');
        setPyTraceResult(null);
        return;
      }
      setPyTraceStdout(execRes.stdout || '');
      const parsed = parsePyodideTraceOutput(execRes.resultText, wrapped.codeLines, execRes.stdout);
      if (!parsed.ok || parsed.frames.length === 0) {
        setPyTraceError(parsed.error || 'Không ghi nhận được bước thực thi nào.');
        setPyTraceResult(null);
        return;
      }
      setPyTraceResult({
        ok: true,
        presetId: 'binary_search',
        algorithmName: 'Python Live Trace (Pyodide sys.settrace)',
        language: 'python',
        inputSummary: `${parsed.frames.length} bước thực thi`,
        codeLines: parsed.codeLines,
        frames: parsed.frames,
        totalSteps: parsed.frames.length,
        truncated: parsed.truncated,
        finalSummary: `Đã ghi nhận ${parsed.frames.length} bước thực thi thực tế qua Pyodide WASM.`,
      });
    } catch (err: unknown) {
      setPyTraceError(err instanceof Error ? err.message : 'Lỗi kết nối Pyodide WASM.');
      setPyTraceResult(null);
    } finally {
      setPyTraceRunning(false);
    }
  };

  const handleCopy = async (text: string) => {
    const ok = await copyToClip(text);
    if (ok) {
      setCopiedMermaid(true);
      setTimeout(() => setCopiedMermaid(false), 1800);
    }
  };

  const handleAskJarvisOptimize = () => {
    if (!onSendToChat) return;
    const summary =
      activeTab === 'bigo'
        ? `Hãy tối ưu đoạn mã ${complexityReport.language} sau (Algorithm Lab đo Time Worst ${complexityReport.dominantClass}, Space ${complexityReport.spaceAux}) và giải thích rõ cách hạ độ phức tạp:\n\n\`\`\`${complexityReport.language}\n${codeInput.slice(0, 1200)}\n\`\`\``
        : activeTab === 'trace'
          ? `Hãy phân tích ưu nhược điểm và các ca biên (edge cases) của thuật toán ${offlineTrace.algorithmName} với dữ liệu ${offlineTrace.inputSummary}.`
          : `Hãy so sánh hiệu năng và ứng dụng thực tế của cấu trúc dữ liệu ${dsVisual.title} (Search ${dsVisual.complexityNotes.search}, Insert ${dsVisual.complexityNotes.insert}).`;
    onClose();
    onSendToChat(summary);
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: overlayBg }]}>
        <View style={[styles.modalCard, { backgroundColor: modalBg, borderColor: borderCol }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: borderCol }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Activity size={17} color={textPrimary} />
              <View>
                <Text style={[styles.title, { color: textPrimary }]}>
                  Algorithm & Complexity Lab
                </Text>
                <Text style={[styles.subtitle, { color: textSecondary }]}>
                  Phân tích Big-O • Lưu đồ Mermaid • Debug Trace • Cấu trúc Dữ liệu (0-token)
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { borderColor: borderCol, backgroundColor: surfaceBg }]}
              hitSlop={8}
            >
              <X size={16} color={textPrimary} />
            </Pressable>
          </View>

          {/* 3 Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: borderCol }]}>
            {[
              { id: 'bigo' as const, label: 'Big-O & Flowchart', Icon: GitBranch },
              { id: 'trace' as const, label: 'Debug Trace Từng Dòng', Icon: Play },
              { id: 'ds' as const, label: 'Cấu trúc Dữ liệu (DS)', Icon: Layers },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setActiveTab(id)}
                  style={[
                    styles.tabBtn,
                    {
                      backgroundColor: active ? activeBg : 'transparent',
                      borderColor: active ? activeBg : borderCol,
                    },
                  ]}
                >
                  <Icon size={13} color={active ? activeText : textSecondary} />
                  <Text
                    style={[
                      styles.tabText,
                      { color: active ? activeText : textSecondary },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Body */}
          <ScrollView style={styles.scrollBody} contentContainerStyle={{ padding: 14, gap: 12 }}>
            {/* TAB 1: BIG-O & FLOWCHART */}
            {activeTab === 'bigo' ? (
              <View style={{ gap: 12 }}>
                <View style={styles.rowWrap}>
                  {['auto', 'python', 'javascript', 'cpp', 'java'].map((lang) => {
                    const active = langChoice === lang;
                    return (
                      <Pressable
                        key={lang}
                        onPress={() => setLangChoice(lang)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? activeBg : surfaceBg,
                            borderColor: active ? activeBg : borderCol,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: active ? activeText : textSecondary }]}>
                          {lang === 'auto' ? 'Auto' : lang.toUpperCase()}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <View style={{ width: 8 }} />
                  {BIGO_PRESETS.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setCodeInput(p.code);
                        setLangChoice(p.lang);
                      }}
                      style={[styles.chip, { backgroundColor: innerBg, borderColor: borderCol }]}
                    >
                      <Text style={[styles.chipText, { color: textPrimary }]}>{p.label}</Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={codeInput}
                  onChangeText={setCodeInput}
                  multiline
                  placeholder="Dán mã nguồn Python, JavaScript/TypeScript, C/C++ hoặc Java để phân tích Big-O & dựng Flowchart..."
                  placeholderTextColor={textSecondary}
                  style={[
                    styles.codeEditor,
                    { backgroundColor: innerBg, borderColor: borderCol, color: textPrimary },
                  ]}
                />

                {complexityReport.ok ? (
                  <>
                    <View style={styles.hudGrid}>
                      {[
                        { label: 'Time Best', latex: complexityReport.timeBest },
                        { label: 'Time Worst', latex: complexityReport.timeWorst },
                        { label: 'Space Aux', latex: complexityReport.spaceAux },
                        { label: 'Class', latex: complexityClassToLatex(complexityReport.dominantClass) },
                      ].map((t) => (
                        <View
                          key={t.label}
                          style={[styles.hudTile, { backgroundColor: surfaceBg, borderColor: borderCol }]}
                        >
                          <Text style={[styles.hudLabel, { color: textSecondary }]}>{t.label}</Text>
                          <MathFormulaView
                            latex={t.latex}
                            displayMode={false}
                            theme={theme}
                            textColor={textPrimary}
                          />
                        </View>
                      ))}
                    </View>

                    <View style={styles.twoCol}>
                      <View style={[styles.panel, { backgroundColor: surfaceBg, borderColor: borderCol, alignItems: 'center' }]}>
                        <Text style={[styles.panelTitle, { color: textPrimary, alignSelf: 'flex-start' }]}>
                          Đường cong tăng trưởng Big-O
                        </Text>
                        <ComplexityCurveSvg
                          dominantClass={complexityReport.dominantClass}
                          isDark={isDark}
                          width={340}
                          height={150}
                        />
                      </View>

                      <View style={[styles.panel, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                        <Text style={[styles.panelTitle, { color: textPrimary }]}>
                          Hotspots & Gợi ý tối ưu
                        </Text>
                        {complexityReport.recurrenceLatex ? (
                          <MathFormulaView
                            latex={complexityReport.recurrenceLatex}
                            displayMode={false}
                            theme={theme}
                            textColor={textPrimary}
                          />
                        ) : null}
                        {complexityReport.hotspots.map((h) => (
                          <Text key={`mh-${h.line}`} style={[styles.smallText, { color: textSecondary }]}>
                            • <Text style={{ color: textPrimary, fontFamily: MONO_FONT }}>L{h.line}:</Text> {h.contribution}
                          </Text>
                        ))}
                        {complexityReport.optimizationHints.map((hint, idx) => (
                          <Text key={`hi-${idx}`} style={[styles.smallText, { color: textPrimary }]}>
                            💡 {hint}
                          </Text>
                        ))}
                      </View>
                    </View>

                    {/* Flowchart SVG / Mermaid */}
                    <View style={[styles.panel, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                      <View style={styles.panelHeaderRow}>
                        <Text style={[styles.panelTitle, { color: textPrimary }]}>
                          {flowchartResult.title} ({flowchartResult.nodes.length} nút)
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          {(['svg', 'mermaid'] as const).map((m) => (
                            <Pressable
                              key={m}
                              onPress={() => setFlowView(m)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: flowView === m ? activeBg : innerBg,
                                  borderColor: flowView === m ? activeBg : borderCol,
                                },
                              ]}
                            >
                              <Text style={[styles.chipText, { color: flowView === m ? activeText : textSecondary }]}>
                                {m === 'svg' ? 'Sơ đồ SVG' : 'Mã Mermaid'}
                              </Text>
                            </Pressable>
                          ))}
                          <Pressable
                            onPress={() => handleCopy(flowchartResult.mermaidCode)}
                            style={[styles.chip, { backgroundColor: innerBg, borderColor: borderCol, flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                          >
                            {copiedMermaid ? <Check size={12} color="#10B981" /> : <Copy size={12} color={textSecondary} />}
                            <Text style={[styles.chipText, { color: copiedMermaid ? '#10B981' : textSecondary }]}>
                              {copiedMermaid ? 'Đã chép' : 'Copy'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>

                      {flowView === 'svg' ? (
                        <ScrollView horizontal style={[styles.diagramWrap, { backgroundColor: innerBg, borderColor: borderCol }]}>
                          <DiagramGeometrySvg
                            nodes={flowchartResult.nodes}
                            edges={flowchartResult.edges}
                            width={flowchartResult.width}
                            height={flowchartResult.height}
                            isDark={isDark}
                          />
                        </ScrollView>
                      ) : (
                        <ScrollView horizontal style={[styles.diagramWrap, { backgroundColor: innerBg, borderColor: borderCol }]}>
                          <Text style={[styles.mermaidText, { color: textPrimary }]}>
                            {flowchartResult.mermaidCode}
                          </Text>
                        </ScrollView>
                      )}
                    </View>
                  </>
                ) : null}
              </View>
            ) : null}

            {/* TAB 2: DEBUG TRACE TỪNG DÒNG */}
            {activeTab === 'trace' ? (
              <View style={{ gap: 12 }}>
                <View style={styles.rowWrap}>
                  {[
                    { id: 'offline' as const, label: 'Mô phỏng Chuẩn (0ms Offline)' },
                    { id: 'pyodide' as const, label: 'Python Live Trace (Pyodide WASM)' },
                  ].map((m) => (
                    <Pressable
                      key={m.id}
                      onPress={() => setTraceMode(m.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: traceMode === m.id ? activeBg : surfaceBg,
                          borderColor: traceMode === m.id ? activeBg : borderCol,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: traceMode === m.id ? activeText : textSecondary }]}>
                        {m.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {traceMode === 'offline' ? (
                  <View style={{ gap: 10 }}>
                    <View style={styles.rowWrap}>
                      {TRACE_PRESET_OPTIONS.map((opt) => {
                        const active = tracePreset === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            onPress={() => {
                              setTracePreset(opt.id);
                              setTraceInputText(opt.defaultInput);
                            }}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? activeBg : surfaceBg,
                                borderColor: active ? activeBg : borderCol,
                              },
                            ]}
                          >
                            <Text style={[styles.chipText, { color: active ? activeText : textSecondary }]}>
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <TextInput
                      value={traceInputText}
                      onChangeText={setTraceInputText}
                      placeholder="Nhập mảng/target (VD: [1,3,5,7,9] target=7) hoặc cạnh đồ thị (VD: A-B:4, A-C:2)..."
                      placeholderTextColor={textSecondary}
                      style={[
                        styles.singleInput,
                        { backgroundColor: innerBg, borderColor: borderCol, color: textPrimary },
                      ]}
                    />

                    <TraceStepperView trace={offlineTrace} theme={theme} />
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    <TextInput
                      value={pyTraceCode}
                      onChangeText={setPyTraceCode}
                      multiline
                      placeholder="Nhập mã Python sạch để trace từng dòng qua sys.settrace (tối đa 80 bước)..."
                      placeholderTextColor={textSecondary}
                      style={[
                        styles.codeEditor,
                        { backgroundColor: innerBg, borderColor: borderCol, color: textPrimary },
                      ]}
                    />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Pressable
                        onPress={handleRunPyodideTrace}
                        disabled={pyTraceRunning}
                        style={[
                          styles.primaryBtn,
                          { backgroundColor: activeBg, opacity: pyTraceRunning ? 0.65 : 1 },
                        ]}
                      >
                        <Play size={13} color={activeText} />
                        <Text style={[styles.primaryBtnText, { color: activeText }]}>
                          {pyTraceRunning ? 'Đang chạy Pyodide sys.settrace...' : 'Chạy Python Live Trace'}
                        </Text>
                      </Pressable>
                      <Text style={[styles.smallText, { color: textSecondary }]}>
                        Giới hạn an toàn: ≤ 80 bước • Sandbox Guard bảo vệ
                      </Text>
                    </View>

                    {pyTraceError ? (
                      <View style={[styles.errorBox, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                        <ShieldAlert size={14} color={textPrimary} />
                        <Text style={[styles.smallText, { color: textPrimary, flex: 1 }]}>
                          {pyTraceError}
                        </Text>
                      </View>
                    ) : null}

                    {pyTraceResult ? (
                      <TraceStepperView trace={pyTraceResult} theme={theme} />
                    ) : null}

                    {pyTraceStdout ? (
                      <View style={[styles.panel, { backgroundColor: innerBg, borderColor: borderCol }]}>
                        <Text style={[styles.hudLabel, { color: textSecondary }]}>Stdout</Text>
                        <Text style={[styles.mermaidText, { color: textPrimary, padding: 0 }]}>
                          {pyTraceStdout}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            ) : null}

            {/* TAB 3: DATA STRUCTURE VISUALIZER */}
            {activeTab === 'ds' ? (
              <View style={{ gap: 12 }}>
                <View style={styles.rowWrap}>
                  {DS_OPTIONS.map((opt) => {
                    const active = dsKind === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => {
                          setDsKind(opt.id);
                          setDsInput(opt.defaultInput);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? activeBg : surfaceBg,
                            borderColor: active ? activeBg : borderCol,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: active ? activeText : textSecondary }]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={dsInput}
                  onChangeText={setDsInput}
                  placeholder="Nhập danh sách giá trị (VD: 8, 3, 10, 1, 6, 14) hoặc cạnh đồ thị (VD: A-B:4, A-C:2)..."
                  placeholderTextColor={textSecondary}
                  style={[
                    styles.singleInput,
                    { backgroundColor: innerBg, borderColor: borderCol, color: textPrimary },
                  ]}
                />

                <View style={[styles.panel, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                  <View style={styles.panelHeaderRow}>
                    <Text style={[styles.panelTitle, { color: textPrimary }]}>{dsVisual.title}</Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {(['svg', 'mermaid'] as const).map((m) => (
                        <Pressable
                          key={m}
                          onPress={() => setDsView(m)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: dsView === m ? activeBg : innerBg,
                              borderColor: dsView === m ? activeBg : borderCol,
                            },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: dsView === m ? activeText : textSecondary }]}>
                            {m === 'svg' ? 'Sơ đồ SVG' : 'Mã Mermaid'}
                          </Text>
                        </Pressable>
                      ))}
                      <Pressable
                        onPress={() => handleCopy(dsVisual.mermaidCode)}
                        style={[styles.chip, { backgroundColor: innerBg, borderColor: borderCol, flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                      >
                        {copiedMermaid ? <Check size={12} color="#10B981" /> : <Copy size={12} color={textSecondary} />}
                        <Text style={[styles.chipText, { color: copiedMermaid ? '#10B981' : textSecondary }]}>
                          {copiedMermaid ? 'Đã chép' : 'Copy'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  {dsView === 'svg' ? (
                    <ScrollView horizontal style={[styles.diagramWrap, { backgroundColor: innerBg, borderColor: borderCol }]}>
                      <DiagramGeometrySvg
                        nodes={dsVisual.nodes}
                        edges={dsVisual.edges}
                        width={dsVisual.width}
                        height={dsVisual.height}
                        isDark={isDark}
                      />
                    </ScrollView>
                  ) : (
                    <ScrollView horizontal style={[styles.diagramWrap, { backgroundColor: innerBg, borderColor: borderCol }]}>
                      <Text style={[styles.mermaidText, { color: textPrimary }]}>
                        {dsVisual.mermaidCode}
                      </Text>
                    </ScrollView>
                  )}

                  {/* Complexity Operations Table */}
                  <View style={styles.hudGrid}>
                    {[
                      ['Access', dsVisual.complexityNotes.access],
                      ['Search', dsVisual.complexityNotes.search],
                      ['Insert', dsVisual.complexityNotes.insert],
                      ['Delete', dsVisual.complexityNotes.delete],
                      ['Space', dsVisual.complexityNotes.space],
                    ].map(([k, v]) => (
                      <View
                        key={k}
                        style={[styles.hudTile, { backgroundColor: innerBg, borderColor: borderCol }]}
                      >
                        <Text style={[styles.hudLabel, { color: textSecondary }]}>{k}</Text>
                        <Text style={[styles.monoVal, { color: textPrimary }]}>{v}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* Footer Handoff */}
          <View style={[styles.footer, { borderTopColor: borderCol }]}>
            <Text style={[styles.smallText, { color: textSecondary }]}>
              Offline 100% • 0-token cục bộ
            </Text>
            {onSendToChat ? (
              <Pressable
                onPress={handleAskJarvisOptimize}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: activeBg },
                  pressed && { opacity: 0.8 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Sparkles size={13} color={activeText} />
                <Text style={[styles.primaryBtnText, { color: activeText }]}>
                  ✦ Nhờ J.A.R.V.I.S. tối ưu thuật toán ↗
                </Text>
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
  modalCard: {
    width: '100%',
    maxWidth: 860,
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
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  scrollBody: {
    flex: 1,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  codeEditor: {
    minHeight: 116,
    maxHeight: 200,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    fontFamily: MONO_FONT,
    fontSize: 12.5,
    lineHeight: 18,
    textAlignVertical: 'top',
  },
  singleInput: {
    height: 38,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontFamily: MONO_FONT,
    fontSize: 12.5,
  },
  hudGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  hudTile: {
    flexGrow: 1,
    minWidth: 110,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
  },
  hudLabel: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  monoVal: {
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  twoCol: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  panel: {
    flexGrow: 1,
    flexBasis: 340,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  panelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  panelTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  diagramWrap: {
    borderRadius: 9,
    borderWidth: 1,
    padding: 8,
  },
  mermaidText: {
    fontFamily: MONO_FONT,
    fontSize: 11.5,
    lineHeight: 17,
    padding: 6,
  },
  smallText: {
    fontSize: 11.5,
    lineHeight: 17,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 9,
    borderWidth: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  primaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
