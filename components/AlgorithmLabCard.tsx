// components/AlgorithmLabCard.tsx — Tomorrow v4.37 (Day 41 — Phase 3 STEM Lab)
// Ember Monochrome Responsive Card (1–4 Split Screen) for:
// 1. Big-O Complexity HUD (KaTeX Pro + SVG Growth Curve + Hotspots)
// 2. Interactive 0-Token Debug Trace Stepper (Play/Pause/Step/Speed, Highlighted Code, Watch Vars, Array/Graph, Call Stack)
// 3. Data Structure & Mermaid Flowchart SVG Viewer (SVG | Mermaid toggle + Copy)

import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Polygon,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Pause,
  Play,
  RotateCcw,
  Terminal,
  ExternalLink,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import {
  ALGORITHM_CATALOG,
  analyzeCodeComplexity,
  buildDataStructureVisual,
  complexityClassToLatex,
  evaluateComplexityCurves,
  generateFlowchartMermaid,
  traceAlgorithmSteps,
  type ComplexityClass,
  type ComplexityReport,
  type DataStructureKind,
  type DataStructureVisualResult,
  type DiagramEdge,
  type DiagramNode,
  type FlowchartResult,
  type TraceInputSpec,
  type TracePresetId,
  type TraceResult,
} from '../services/algorithmLabService';
import type { AlgorithmLabCompactMeta } from '../services/algorithmLabRouter';
import type { SandboxLanguage } from '../services/liveCodeSandboxService';

export interface AlgorithmLabModalSeed {
  tab: 'bigo' | 'trace' | 'ds';
  code?: string;
  language?: string;
  presetId?: TracePresetId;
  dsKind?: DataStructureKind;
  dsInput?: string;
}

export interface AlgorithmLabCardProps {
  meta: AlgorithmLabCompactMeta;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  onOpenInAlgoLab?: (seed: AlgorithmLabModalSeed) => void;
  onRunInSandbox?: (language: SandboxLanguage, code: string) => void;
  onSaveToLab?: () => void;
}

const MONO_FONT = Platform.select({
  web: "'SFMono-Regular', ui-monospace, Menlo, Monaco, Consolas, monospace",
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

function parseTraceSpecFromSummary(summary: string): TraceInputSpec {
  const spec: TraceInputSpec = {};
  const arrM = (summary || '').match(/\[([^\]]+)\]/);
  if (arrM) {
    const nums = arrM[1]
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (nums.length > 0) spec.array = nums;
  }
  const tgtM = (summary || '').match(/target\s*=\s*(-?\d+(?:\.\d+)?)/i);
  if (tgtM) spec.target = Number(tgtM[1]);
  const stM = (summary || '').match(/start\s*=\s*([A-Za-z0-9_]+)/i);
  if (stM) spec.startNode = stM[1];
  return spec;
}

export const ComplexityCurveSvg: React.FC<{
  dominantClass: ComplexityClass;
  isDark: boolean;
  width?: number;
  height?: number;
}> = ({ dominantClass, isDark, width = 340, height = 144 }) => {
  const curves = useMemo(() => evaluateComplexityCurves(24), []);
  const padL = 28;
  const padR = 54;
  const padT = 14;
  const padB = 22;
  const plotW = Math.max(120, width - padL - padR);
  const plotH = Math.max(60, height - padT - padB);

  const axisColor = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(24,24,27,0.22)';
  const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(24,24,27,0.07)';
  const dimStroke = isDark ? 'rgba(255,255,255,0.24)' : 'rgba(24,24,27,0.22)';
  const activeStroke = isDark ? '#F4F4F5' : '#111113';
  const mutedText = isDark ? '#A1A1AA' : '#52525B';

  const normalizedDominant: ComplexityClass =
    dominantClass === 'O(n^3)' ? 'O(n^2)' : dominantClass;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {/* Subtle horizontal grid */}
      {[0.25, 0.5, 0.75].map((ratio) => {
        const y = padT + plotH * (1 - ratio);
        return (
          <Line
            key={`g-${ratio}`}
            x1={padL}
            y1={y}
            x2={padL + plotW}
            y2={y}
            stroke={gridColor}
            strokeWidth={1}
          />
        );
      })}
      {/* Axes */}
      <Line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={axisColor} strokeWidth={1.2} />
      <Line
        x1={padL}
        y1={padT + plotH}
        x2={padL + plotW}
        y2={padT + plotH}
        stroke={axisColor}
        strokeWidth={1.2}
      />

      {curves.map((series) => {
        const isActive = series.id === normalizedDominant;
        const pts = series.points;
        const maxN = pts[pts.length - 1]?.n || 24;
        const d = pts
          .map((p, idx) => {
            const x = padL + ((p.n - 1) / Math.max(1, maxN - 1)) * plotW;
            const y = padT + (1 - p.normalized) * plotH;
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ');
        const last = pts[pts.length - 1];
        const endX = padL + plotW + 5;
        const endY = Math.max(padT + 8, Math.min(padT + plotH - 2, padT + (1 - last.normalized) * plotH + 3));

        return (
          <G key={series.id}>
            <Path
              d={d}
              fill="none"
              stroke={isActive ? activeStroke : dimStroke}
              strokeWidth={isActive ? 2.4 : 1.1}
              strokeDasharray={isActive ? undefined : '3,3'}
            />
            {isActive ? (
              <SvgText
                x={endX}
                y={endY}
                fill={activeStroke}
                fontSize={10}
                fontWeight="700"
              >
                {dominantClass === 'O(n^3)' ? 'O(n³)' : series.label}
              </SvgText>
            ) : null}
          </G>
        );
      })}

      <SvgText x={padL + plotW / 2} y={height - 5} fill={mutedText} fontSize={9.5} textAnchor="middle">
        Kích thước đầu vào n →
      </SvgText>
      <SvgText x={10} y={padT + 8} fill={mutedText} fontSize={9}>
        Ops
      </SvgText>
    </Svg>
  );
};

export const DiagramGeometrySvg: React.FC<{
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  width: number;
  height: number;
  isDark: boolean;
}> = ({ nodes, edges, width, height, isDark }) => {
  const strokeMain = isDark ? '#E4E4E7' : '#18181B';
  const edgeColor = isDark ? 'rgba(255,255,255,0.42)' : 'rgba(24,24,27,0.42)';
  const nodeFill = isDark ? '#1D1D22' : '#FFFFFF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textMuted = isDark ? '#A1A1AA' : '#52525B';

  const nodeMap = useMemo(() => {
    const map = new Map<string, DiagramNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {/* Edges */}
      {edges.map((e, idx) => {
        const a = nodeMap.get(e.from);
        const b = nodeMap.get(e.to);
        if (!a || !b) return null;
        const isBackEdge = e.dashed && a.y > b.y;

        if (isBackEdge) {
          const curveX = Math.max(a.x + a.width / 2, b.x + b.width / 2) + 26;
          const d = `M ${a.x + a.width / 2} ${a.y} Q ${curveX} ${(a.y + b.y) / 2} ${b.x + b.width / 2} ${b.y}`;
          return (
            <G key={`edge-${idx}`}>
              <Path d={d} fill="none" stroke={edgeColor} strokeWidth={1.3} strokeDasharray="4,3" />
              {e.label ? (
                <SvgText
                  x={curveX - 2}
                  y={(a.y + b.y) / 2}
                  fill={textMuted}
                  fontSize={9}
                  textAnchor="middle"
                >
                  {e.label}
                </SvgText>
              ) : null}
            </G>
          );
        }

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const rStart = a.shape === 'circle' ? a.width / 2 : Math.min(a.width, a.height) / 2;
        const rEnd = b.shape === 'circle' ? b.width / 2 : Math.min(b.width, b.height) / 2;
        const x1 = a.x + (dx / dist) * rStart;
        const y1 = a.y + (dy / dist) * rStart;
        const x2 = b.x - (dx / dist) * rEnd;
        const y2 = b.y - (dy / dist) * rEnd;

        // Small arrowhead
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const arrowLen = 6;
        const ax1 = x2 - arrowLen * Math.cos(angle - Math.PI / 6);
        const ay1 = y2 - arrowLen * Math.sin(angle - Math.PI / 6);
        const ax2 = x2 - arrowLen * Math.cos(angle + Math.PI / 6);
        const ay2 = y2 - arrowLen * Math.sin(angle + Math.PI / 6);

        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2;

        return (
          <G key={`edge-${idx}`}>
            <Line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={edgeColor}
              strokeWidth={1.35}
              strokeDasharray={e.dashed ? '4,3' : undefined}
            />
            <Polygon
              points={`${x2},${y2} ${ax1},${ay1} ${ax2},${ay2}`}
              fill={edgeColor}
            />
            {e.label ? (
              <G>
                <Rect
                  x={midX - 14}
                  y={midY - 8}
                  width={28}
                  height={14}
                  rx={4}
                  fill={isDark ? '#141417' : '#F4F4F5'}
                />
                <SvgText
                  x={midX}
                  y={midY + 2}
                  fill={textPrimary}
                  fontSize={9.5}
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {e.label}
                </SvgText>
              </G>
            ) : null}
          </G>
        );
      })}

      {/* Nodes */}
      {nodes.map((n) => {
        const left = n.x - n.width / 2;
        const top = n.y - n.height / 2;
        return (
          <G key={n.id}>
            {n.shape === 'circle' ? (
              <Circle
                cx={n.x}
                cy={n.y}
                r={n.width / 2}
                fill={nodeFill}
                stroke={strokeMain}
                strokeWidth={1.6}
              />
            ) : n.shape === 'diamond' ? (
              <Polygon
                points={`${n.x},${top} ${left + n.width},${n.y} ${n.x},${top + n.height} ${left},${n.y}`}
                fill={nodeFill}
                stroke={strokeMain}
                strokeWidth={1.5}
              />
            ) : (
              <Rect
                x={left}
                y={top}
                width={n.width}
                height={n.height}
                rx={n.shape === 'round' ? n.height / 2 : 7}
                fill={nodeFill}
                stroke={strokeMain}
                strokeWidth={1.4}
              />
            )}
            <SvgText
              x={n.x}
              y={n.y + 4}
              fill={textPrimary}
              fontSize={n.shape === 'circle' ? 12 : 10.5}
              fontWeight="600"
              textAnchor="middle"
            >
              {n.label}
            </SvgText>
            {n.sublabel ? (
              <SvgText
                x={n.x}
                y={top - 5}
                fill={textMuted}
                fontSize={9}
                fontWeight="600"
                textAnchor="middle"
              >
                {n.sublabel}
              </SvgText>
            ) : null}
          </G>
        );
      })}
    </Svg>
  );
};

export const TraceStepperView: React.FC<{
  trace: TraceResult;
  theme: ThemeColors;
  compact?: boolean;
}> = ({ trace, theme, compact = false }) => {
  const isDark = theme.mode === 'dark';
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);

  useEffect(() => {
    setStepIdx(0);
    setIsPlaying(false);
  }, [trace]);

  useEffect(() => {
    if (!isPlaying) return;
    if (stepIdx >= trace.frames.length - 1) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = speed === 2 ? 320 : speed === 0.5 ? 1250 : 680;
    const timer = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= trace.frames.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPlaying, speed, stepIdx, trace.frames.length]);

  const frame = trace.frames[Math.min(stepIdx, Math.max(0, trace.frames.length - 1))];
  if (!frame) return null;

  const innerBg = isDark ? '#111114' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255,255,255,0.09)' : '#E4E4E7';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeText = isDark ? '#111113' : '#FFFFFF';

  const maxBarVal = frame.arrayState
    ? Math.max(1, ...frame.arrayState.map((v) => Math.abs(v)))
    : 1;

  const progressPct =
    trace.frames.length > 1
      ? Math.round((stepIdx / (trace.frames.length - 1)) * 100)
      : 100;

  return (
    <View style={{ gap: 8 }}>
      {/* Control Bar */}
      <View style={[styles.stepperControls, { borderColor: borderCol, backgroundColor: innerBg }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Pressable
            onPress={() => {
              setIsPlaying(false);
              setStepIdx((p) => Math.max(0, p - 1));
            }}
            style={[styles.ctrlBtn, { borderColor: borderCol }]}
          >
            <ChevronLeft size={14} color={textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => {
              if (stepIdx >= trace.frames.length - 1) setStepIdx(0);
              setIsPlaying((p) => !p);
            }}
            style={[styles.ctrlBtn, { backgroundColor: activeBg, borderColor: activeBg }]}
          >
            {isPlaying ? (
              <Pause size={13} color={activeText} />
            ) : (
              <Play size={13} color={activeText} />
            )}
          </Pressable>
          <Pressable
            onPress={() => {
              setIsPlaying(false);
              setStepIdx((p) => Math.min(trace.frames.length - 1, p + 1));
            }}
            style={[styles.ctrlBtn, { borderColor: borderCol }]}
          >
            <ChevronRight size={14} color={textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => {
              setIsPlaying(false);
              setStepIdx(0);
            }}
            style={[styles.ctrlBtn, { borderColor: borderCol }]}
          >
            <RotateCcw size={13} color={textSecondary} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Pressable
            onPress={() => setSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 2 : 0.5))}
            style={[styles.speedBadge, { borderColor: borderCol }]}
          >
            <Text style={[styles.speedText, { color: textPrimary }]}>{speed}×</Text>
          </Pressable>
          <Text style={[styles.stepCounter, { color: textSecondary }]}>
            Bước {stepIdx + 1}/{trace.frames.length}
          </Text>
        </View>
      </View>

      {/* Progress Track */}
      <View style={[styles.progressTrack, { backgroundColor: borderCol }]}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${progressPct}%` as any,
              backgroundColor: activeBg,
            },
          ]}
        />
      </View>

      {/* Step Note */}
      <Text style={[styles.noteText, { color: textPrimary }]}>{frame.note}</Text>

      {/* Array Visualization (Ember Monochrome Bars) */}
      {frame.arrayState && frame.arrayState.length > 0 ? (
        <View style={[styles.visualBox, { backgroundColor: innerBg, borderColor: borderCol }]}>
          <View style={styles.barsRow}>
            {frame.arrayState.map((val, idx) => {
              const isFound = frame.foundIndex === idx;
              const isSwapped = frame.swappedIndices?.includes(idx);
              const isHighlight = frame.highlightIndices?.includes(idx);
              const isSorted = frame.sortedIndices?.includes(idx);
              const barH = Math.max(18, Math.round((Math.abs(val) / maxBarVal) * 58));

              const bg = isFound
                ? activeBg
                : isSwapped
                  ? isDark
                    ? '#D4D4D8'
                    : '#27272A'
                  : isHighlight
                    ? isDark
                      ? '#71717A'
                      : '#52525B'
                    : isSorted
                      ? isDark
                        ? 'rgba(255,255,255,0.22)'
                        : 'rgba(24,24,27,0.18)'
                      : isDark
                        ? 'rgba(255,255,255,0.09)'
                        : 'rgba(24,24,27,0.08)';
              const labelCol = isFound || isSwapped || isHighlight ? activeText : textPrimary;

              return (
                <View key={`bar-${idx}`} style={styles.barCol}>
                  <View
                    style={[
                      styles.barRect,
                      {
                        height: barH,
                        backgroundColor: bg,
                        borderColor: isHighlight || isSwapped || isFound ? activeBg : borderCol,
                      },
                    ]}
                  >
                    <Text style={[styles.barValText, { color: labelCol }]} numberOfLines={1}>
                      {val}
                    </Text>
                  </View>
                  <Text style={[styles.barIdxText, { color: textSecondary }]}>{idx}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Graph Visualization (BFS / Dijkstra) */}
      {trace.graphNodes && trace.graphEdges ? (
        <View style={[styles.visualBox, { backgroundColor: innerBg, borderColor: borderCol, alignItems: 'center' }]}>
          <Svg width={380} height={210} viewBox="0 0 380 210">
            {trace.graphEdges.map((e, idx) => {
              const a = trace.graphNodes!.find((n) => n.id === e.from);
              const b = trace.graphNodes!.find((n) => n.id === e.to);
              if (!a || !b) return null;
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              return (
                <G key={`ge-${idx}`}>
                  <Line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={isDark ? 'rgba(255,255,255,0.28)' : 'rgba(24,24,27,0.28)'}
                    strokeWidth={1.4}
                  />
                  {e.weight !== undefined ? (
                    <SvgText x={mx} y={my - 4} fill={textSecondary} fontSize={10} textAnchor="middle">
                      {e.weight}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}
            {trace.graphNodes.map((n) => {
              const isActive = frame.graphActiveNode === n.id;
              const isVisited = frame.graphVisited?.includes(n.id);
              const fill = isActive
                ? activeBg
                : isVisited
                  ? isDark
                    ? '#3F3F46'
                    : '#D4D4D8'
                  : innerBg;
              const txtCol = isActive ? activeText : textPrimary;
              return (
                <G key={n.id}>
                  <Circle
                    cx={n.x}
                    cy={n.y}
                    r={17}
                    fill={fill}
                    stroke={isActive || isVisited ? activeBg : borderCol}
                    strokeWidth={isActive ? 2 : 1.4}
                  />
                  <SvgText
                    x={n.x}
                    y={n.y + 4}
                    fill={txtCol}
                    fontSize={11.5}
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {n.id}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        </View>
      ) : null}

      {/* Watch Variables + Call Stack */}
      <View style={styles.watchRow}>
        {Object.entries(frame.variables).map(([k, v]) => (
          <View key={k} style={[styles.watchChip, { backgroundColor: innerBg, borderColor: borderCol }]}>
            <Text style={[styles.watchKey, { color: textSecondary }]}>{k}:</Text>
            <Text style={[styles.watchVal, { color: textPrimary }]} numberOfLines={1}>
              {v}
            </Text>
          </View>
        ))}
      </View>

      {frame.callStack && frame.callStack.length > 0 ? (
        <View style={[styles.callStackRow, { borderColor: borderCol, backgroundColor: innerBg }]}>
          <Text style={[styles.watchKey, { color: textSecondary }]}>Call Stack:</Text>
          <Text style={[styles.watchVal, { color: textPrimary }]} numberOfLines={1}>
            {frame.callStack.join(' → ')}
          </Text>
        </View>
      ) : null}

      {/* Monospace Code Viewer with Active Line Highlight */}
      <ScrollView
        horizontal
        style={[styles.codeBox, { backgroundColor: innerBg, borderColor: borderCol }]}
      >
        <View style={{ paddingVertical: 6, minWidth: '100%' }}>
          {trace.codeLines.map((line, i) => {
            const lineNo = i + 1;
            const isActive = frame.activeLine === lineNo;
            return (
              <View
                key={`cl-${lineNo}`}
                style={[
                  styles.codeLineRow,
                  isActive && {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.09)',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.codeLineNum,
                    { color: isActive ? textPrimary : textSecondary, fontWeight: isActive ? '700' : '400' },
                  ]}
                >
                  {isActive ? '▸' : ' '}
                  {String(lineNo).padStart(2, ' ')}
                </Text>
                <Text
                  style={[
                    styles.codeLineText,
                    {
                      color: textPrimary,
                      fontSize: compact ? 11 : 12,
                      fontWeight: isActive ? '600' : '400',
                    },
                  ]}
                >
                  {line || ' '}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};

export const AlgorithmLabCard: React.FC<AlgorithmLabCardProps> = ({
  meta,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  onOpenInAlgoLab,
  onRunInSandbox,
  onSaveToLab,
}) => {
  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111114' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255,255,255,0.09)' : '#E4E4E7';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeText = isDark ? '#111113' : '#FFFFFF';

  const [diagramMode, setDiagramMode] = useState<'svg' | 'mermaid'>('svg');
  const [copied, setCopied] = useState(false);
  const [savedLab, setSavedLab] = useState(false);

  // Re-hydrate heavy visual data deterministically on RAM (< 1ms) from compact metadata
  const hydrated = useMemo(() => {
    let report: ComplexityReport | null = null;
    let trace: TraceResult | null = null;
    let dsVisual: DataStructureVisualResult | null = null;
    let flowchart: FlowchartResult | null = null;

    if (meta.kind === 'bigo') {
      if (meta.codePreview && meta.codePreview.trim().length > 3) {
        report = analyzeCodeComplexity(meta.codePreview, meta.language);
      } else {
        const cls: ComplexityClass = meta.dominantClass || 'O(n)';
        report = {
          ok: true,
          language: meta.language || 'python',
          timeBest: meta.timeComplexity || complexityClassToLatex(cls),
          timeAverage: meta.timeComplexity || complexityClassToLatex(cls),
          timeWorst: meta.timeComplexity || complexityClassToLatex(cls),
          spaceAux: meta.spaceComplexity || 'O(1)',
          dominantClass: cls,
          hotspots: [],
          optimizationHints: [],
          confidence: 'HIGH',
          summaryText: meta.inputSummary,
        };
      }
    } else if (meta.kind === 'trace') {
      const presetId: TracePresetId = meta.presetId || 'binary_search';
      trace = traceAlgorithmSteps(presetId, parseTraceSpecFromSummary(meta.inputSummary));
    } else if (meta.kind === 'ds') {
      const dsKind: DataStructureKind = meta.dsKind || 'bst';
      dsVisual = buildDataStructureVisual(dsKind, meta.inputSummary);
    } else if (meta.kind === 'flowchart') {
      const srcCode =
        meta.codePreview ||
        ALGORITHM_CATALOG.find((a) => meta.title.toLowerCase().includes(a.id.replace(/_/g, ' ')))
          ?.sampleCode ||
        ALGORITHM_CATALOG[0].sampleCode;
      flowchart = generateFlowchartMermaid(srcCode, meta.language);
    }

    return { report, trace, dsVisual, flowchart };
  }, [meta]);

  const mermaidText =
    hydrated.flowchart?.mermaidCode ||
    hydrated.dsVisual?.mermaidCode ||
    meta.mermaidPreview ||
    '';

  const runnableCode = useMemo(() => {
    if (meta.codePreview) return meta.codePreview;
    if (hydrated.trace) return hydrated.trace.codeLines.join('\n');
    return '';
  }, [meta.codePreview, hydrated.trace]);

  const sandboxLang: SandboxLanguage | null = useMemo(() => {
    const l = (meta.language || 'python').toLowerCase();
    if (l === 'python' || l === 'py') return 'python';
    if (l === 'javascript' || l === 'js') return 'javascript';
    return null;
  }, [meta.language]);

  const handleCopyMermaid = async () => {
    if (!mermaidText) return;
    const ok = await copyText(mermaidText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: compact ? '98%' : isDesktop ? 740 : '96%',
        },
      ]}
    >
      {/* Header */}
      <View style={[styles.headerRow, { borderBottomColor: borderCol }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
          <Activity size={14} color={textPrimary} />
          <Text style={[styles.headerTitle, { color: textPrimary }]} numberOfLines={1}>
            {meta.title}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onSaveToLab ? (
            <Pressable
              onPress={() => {
                onSaveToLab();
                setSavedLab(true);
                setTimeout(() => setSavedLab(false), 1500);
              }}
              style={({ pressed }) => [
                styles.pillBadge,
                { borderColor: borderCol, backgroundColor: innerBg },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.pillText, { color: savedLab ? textPrimary : textSecondary }]}>
                {savedLab ? '✓ Đã lưu' : '+ Sổ tay Lab'}
              </Text>
            </Pressable>
          ) : null}
          <View style={[styles.pillBadge, { borderColor: borderCol, backgroundColor: innerBg }]}>
            <Text style={[styles.pillText, { color: textSecondary }]}>
              {meta.kind === 'bigo'
                ? meta.dominantClass || 'Big-O'
                : meta.kind === 'trace'
                  ? 'Debug Trace'
                  : meta.kind === 'ds'
                    ? (meta.dsKind || 'DS').toUpperCase()
                    : 'Flowchart'}
            </Text>
          </View>
        </View>
      </View>

      {/* BODY: MODE 1 — BIG-O COMPLEXITY HUD */}
      {meta.kind === 'bigo' && hydrated.report ? (
        <View style={styles.body}>
          <View style={styles.hudGrid}>
            {[
              { label: 'Time Best', latex: hydrated.report.timeBest },
              { label: 'Time Worst', latex: hydrated.report.timeWorst },
              { label: 'Space Aux', latex: hydrated.report.spaceAux },
              { label: 'Class', latex: complexityClassToLatex(hydrated.report.dominantClass) },
            ].map((tile) => (
              <View
                key={tile.label}
                style={[styles.hudTile, { backgroundColor: innerBg, borderColor: borderCol }]}
              >
                <Text style={[styles.hudLabel, { color: textSecondary }]}>{tile.label}</Text>
                <MathFormulaView
                  latex={tile.latex}
                  displayMode={false}
                  theme={theme}
                  compact={compact}
                  textColor={textPrimary}
                />
              </View>
            ))}
          </View>

          {hydrated.report.recurrenceLatex ? (
            <View style={[styles.recurrenceBox, { backgroundColor: innerBg, borderColor: borderCol }]}>
              <Text style={[styles.hudLabel, { color: textSecondary, marginBottom: 2 }]}>
                Hệ thức truy hồi
              </Text>
              <MathFormulaView
                latex={hydrated.report.recurrenceLatex}
                displayMode={false}
                theme={theme}
                compact={compact}
                textColor={textPrimary}
              />
            </View>
          ) : null}

          <View style={[styles.visualBox, { backgroundColor: innerBg, borderColor: borderCol, alignItems: 'center' }]}>
            <ComplexityCurveSvg
              dominantClass={hydrated.report.dominantClass}
              isDark={isDark}
              width={compact ? 280 : 360}
              height={138}
            />
          </View>

          {hydrated.report.hotspots.length > 0 ? (
            <View style={{ gap: 4 }}>
              <Text style={[styles.sectionCaption, { color: textSecondary }]}>
                Điểm trọng yếu (Hotspots)
              </Text>
              {hydrated.report.hotspots.slice(0, 4).map((h) => (
                <View
                  key={`hs-${h.line}`}
                  style={[styles.hotspotRow, { backgroundColor: innerBg, borderColor: borderCol }]}
                >
                  <Text style={[styles.hotspotLine, { color: textPrimary }]}>L{h.line}</Text>
                  <Text style={[styles.hotspotDesc, { color: textSecondary }]} numberOfLines={2}>
                    {h.contribution}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {hydrated.report.optimizationHints.length > 0 ? (
            <View style={[styles.hintBox, { backgroundColor: innerBg, borderColor: borderCol }]}>
              <Text style={[styles.hintText, { color: textSecondary }]}>
                💡 {hydrated.report.optimizationHints[0]}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* BODY: MODE 2 — INTERACTIVE DEBUG TRACE STEPPER */}
      {meta.kind === 'trace' && hydrated.trace ? (
        <View style={styles.body}>
          <TraceStepperView trace={hydrated.trace} theme={theme} compact={compact} />
        </View>
      ) : null}

      {/* BODY: MODE 3 — DATA STRUCTURE OR MERMAID FLOWCHART */}
      {(meta.kind === 'ds' && hydrated.dsVisual) ||
      (meta.kind === 'flowchart' && hydrated.flowchart) ? (
        <View style={styles.body}>
          <View style={styles.toggleHeader}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['svg', 'mermaid'] as const).map((tab) => {
                const active = diagramMode === tab;
                return (
                  <Pressable
                    key={tab}
                    onPress={() => setDiagramMode(tab)}
                    style={[
                      styles.togglePill,
                      {
                        backgroundColor: active ? activeBg : innerBg,
                        borderColor: active ? activeBg : borderCol,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.toggleText,
                        { color: active ? activeText : textSecondary },
                      ]}
                    >
                      {tab === 'svg' ? 'Sơ đồ SVG' : 'Mã Mermaid'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={handleCopyMermaid}
              style={[styles.togglePill, { backgroundColor: innerBg, borderColor: borderCol, flexDirection: 'row', alignItems: 'center', gap: 4 }]}
            >
              {copied ? <Check size={12} color="#10B981" /> : <Copy size={12} color={textSecondary} />}
              <Text style={[styles.toggleText, { color: copied ? '#10B981' : textSecondary }]}>
                {copied ? 'Đã chép' : 'Copy Mermaid'}
              </Text>
            </Pressable>
          </View>

          {diagramMode === 'svg' ? (
            <ScrollView
              horizontal
              style={[styles.visualBox, { backgroundColor: innerBg, borderColor: borderCol }]}
              contentContainerStyle={{ padding: 6, alignItems: 'center', justifyContent: 'center' }}
            >
              <DiagramGeometrySvg
                nodes={(hydrated.dsVisual || hydrated.flowchart)!.nodes}
                edges={(hydrated.dsVisual || hydrated.flowchart)!.edges}
                width={(hydrated.dsVisual || hydrated.flowchart)!.width}
                height={(hydrated.dsVisual || hydrated.flowchart)!.height}
                isDark={isDark}
              />
            </ScrollView>
          ) : (
            <ScrollView
              horizontal
              style={[styles.codeBox, { backgroundColor: innerBg, borderColor: borderCol }]}
            >
              <Text style={[styles.mermaidCodeText, { color: textPrimary }]}>{mermaidText}</Text>
            </ScrollView>
          )}

          {hydrated.dsVisual ? (
            <View style={styles.dsOpsRow}>
              {[
                ['Access', hydrated.dsVisual.complexityNotes.access],
                ['Search', hydrated.dsVisual.complexityNotes.search],
                ['Insert', hydrated.dsVisual.complexityNotes.insert],
                ['Delete', hydrated.dsVisual.complexityNotes.delete],
              ].map(([label, val]) => (
                <View key={label} style={[styles.dsOpPill, { backgroundColor: innerBg, borderColor: borderCol }]}>
                  <Text style={[styles.hudLabel, { color: textSecondary }]}>{label}</Text>
                  <Text style={[styles.dsOpVal, { color: textPrimary }]}>{val}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Footer Actions */}
      <View style={[styles.footerRow, { borderTopColor: borderCol }]}>
        {onOpenInAlgoLab ? (
          <Pressable
            onPress={() =>
              onOpenInAlgoLab({
                tab: meta.kind === 'trace' ? 'trace' : meta.kind === 'ds' ? 'ds' : 'bigo',
                code: runnableCode || undefined,
                language: meta.language,
                presetId: meta.presetId,
                dsKind: meta.dsKind,
                dsInput: meta.kind === 'ds' ? meta.inputSummary : undefined,
              })
            }
            style={({ pressed }) => [
              styles.footerBtn,
              { backgroundColor: innerBg, borderColor: borderCol },
              pressed && { opacity: 0.75 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <ExternalLink size={12} color={textPrimary} />
            <Text style={[styles.footerBtnText, { color: textPrimary }]}>
              Mở trong Algorithm Lab
            </Text>
          </Pressable>
        ) : null}

        {onRunInSandbox && runnableCode && sandboxLang ? (
          <Pressable
            onPress={() => onRunInSandbox(sandboxLang, runnableCode)}
            style={({ pressed }) => [
              styles.footerBtn,
              { backgroundColor: innerBg, borderColor: borderCol },
              pressed && { opacity: 0.75 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Terminal size={12} color={textPrimary} />
            <Text style={[styles.footerBtnText, { color: textPrimary }]}>
              ▶ Chạy trong Sandbox
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 8,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  pillBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 10.5,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  body: {
    padding: 12,
    gap: 10,
  },
  hudGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  hudTile: {
    flexGrow: 1,
    minWidth: 100,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    gap: 2,
  },
  hudLabel: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  recurrenceBox: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  visualBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
  },
  sectionCaption: {
    fontSize: 11,
    fontWeight: '600',
  },
  hotspotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  hotspotLine: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: MONO_FONT,
    minWidth: 28,
  },
  hotspotDesc: {
    fontSize: 11.5,
    flex: 1,
  },
  hintBox: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  hintText: {
    fontSize: 11.5,
    lineHeight: 17,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  ctrlBtn: {
    width: 28,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  speedText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  stepCounter: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    minHeight: 78,
    paddingTop: 4,
  },
  barCol: {
    alignItems: 'center',
    gap: 3,
    minWidth: 28,
  },
  barRect: {
    minWidth: 26,
    paddingHorizontal: 5,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 3,
  },
  barValText: {
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  barIdxText: {
    fontSize: 9.5,
    fontFamily: MONO_FONT,
  },
  watchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  watchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  watchKey: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  watchVal: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  callStackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  codeBox: {
    borderRadius: 9,
    borderWidth: 1,
    maxHeight: 220,
  },
  codeLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  codeLineNum: {
    width: 30,
    fontSize: 10.5,
    fontFamily: MONO_FONT,
  },
  codeLineText: {
    fontFamily: MONO_FONT,
    lineHeight: 17,
  },
  toggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  togglePill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  toggleText: {
    fontSize: 11,
    fontWeight: '600',
  },
  mermaidCodeText: {
    fontFamily: MONO_FONT,
    fontSize: 11.5,
    lineHeight: 17,
    padding: 10,
  },
  dsOpsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dsOpPill: {
    flexGrow: 1,
    minWidth: 74,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  dsOpVal: {
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  footerBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
