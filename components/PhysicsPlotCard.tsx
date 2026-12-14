// components/PhysicsPlotCard.tsx — Tomorrow v4.30 (Day 34 — Phase 3 STEM Lab)
// Ember Monochrome 60fps Interactive SVG Plotter Card for Functions, Projectile, SHM & Waves.
// Zero heavy chart libraries, 0-token live parameter controls, 60fps crosshair scrubbing,
// requestAnimationFrame simulation with clean cancelAnimationFrame cleanup, and .SVG export.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import {
  Activity,
  Play,
  Pause,
  RotateCcw,
  Download,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import {
  buildStandaloneSvgMarkup,
  buildSvgPlotGeometry,
  evaluateShmAtTime,
  formatPlotNumber,
  samplePhysicsPlot,
  type PhysicsPlotSpec,
  type PlotSamplePoint,
} from '../services/physicsPlotterService';
import { PLOT_MODE_LABELS } from '../services/physicsPlotRouter';

export interface PhysicsPlotCardProps {
  spec: PhysicsPlotSpec;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  inStudio?: boolean;
  onOpenStudio?: (spec: PhysicsPlotSpec) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

export function triggerSvgDownload(svgMarkup: string, filenameBase: string): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  try {
    const safeName =
      (filenameBase || 'tomorrow-physics-plot')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'tomorrow-physics-plot';
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

interface CompactSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (next: number) => void;
  textPrimary: string;
  textMuted: string;
  accentColor: string;
  pillBg: string;
}

const CompactSlider: React.FC<CompactSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  onChange,
  textPrimary,
  textMuted,
  accentColor,
  pillBg,
}) => {
  return (
    <View style={styles.sliderItem}>
      <View style={styles.sliderHeader}>
        <Text style={[styles.sliderLabel, { color: textMuted }]}>{label}</Text>
        <Text style={[styles.sliderVal, { color: textPrimary, fontFamily: MONO_FONT }]}>
          {`${formatPlotNumber(value, 2)}${unit ? ` ${unit}` : ''}`}
        </Text>
      </View>
      {Platform.OS === 'web' ? (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(n);
          }}
          style={{
            width: '100%',
            height: 4,
            accentColor,
            cursor: 'pointer',
            margin: '2px 0',
          }}
        />
      ) : (
        <View style={styles.nativeStepRow}>
          <Pressable
            onPress={() => onChange(Math.max(min, Math.round((value - step) * 1000) / 1000))}
            style={[styles.nativeStepBtn, { backgroundColor: pillBg }]}
          >
            <Text style={{ color: textPrimary, fontSize: 12 }}>−</Text>
          </Pressable>
          <Pressable
            onPress={() => onChange(Math.min(max, Math.round((value + step) * 1000) / 1000))}
            style={[styles.nativeStepBtn, { backgroundColor: pillBg }]}
          >
            <Text style={{ color: textPrimary, fontSize: 12 }}>+</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

export const PhysicsPlotCard: React.FC<PhysicsPlotCardProps> = ({
  spec,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  inStudio = false,
  onOpenStudio,
}) => {
  const isDark = theme.mode === 'dark';

  // Local interactive copy of spec so user can scrub sliders with 0 tokens
  const [liveSpec, setLiveSpec] = useState<PhysicsPlotSpec>(spec);
  const [showControls, setShowControls] = useState<boolean>(!compact || inStudio);
  const [showKeyPoints, setShowKeyPoints] = useState<boolean>(true);
  const [showOptimal45, setShowOptimal45] = useState<boolean>(false);
  const [shmLayers, setShmLayers] = useState<{ x: boolean; v: boolean; a: boolean }>({
    x: true,
    v: false,
    a: false,
  });

  // Simulation animation state (PROJECTILE flight, SHM phase, WAVE propagation)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [simTime, setSimTime] = useState<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  // Crosshair state
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [exportedFlag, setExportedFlag] = useState<boolean>(false);

  // Sync liveSpec when parent spec prop changes (e.g. inside Studio Modal)
  useEffect(() => {
    setLiveSpec(spec);
    setSimTime(0);
    setIsPlaying(false);
  }, [spec]);

  // Mandatory requestAnimationFrame loop & cancelAnimationFrame cleanup
  useEffect(() => {
    if (!isPlaying || Platform.OS !== 'web' || typeof window === 'undefined') {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      setSimTime((prev) => {
        if (liveSpec.mode === 'PROJECTILE' && liveSpec.projectile) {
          const { v0, angleDeg, h0, g } = liveSpec.projectile;
          const v0y = v0 * Math.sin((angleDeg * Math.PI) / 180);
          const T = Math.max(0.2, (v0y + Math.sqrt(Math.max(0, v0y * v0y + 2 * g * h0))) / g);
          const next = prev + dt;
          return next > T ? 0 : next;
        }
        if (liveSpec.mode === 'SHM' && liveSpec.shm) {
          const T = (2 * Math.PI) / Math.max(0.1, liveSpec.shm.omega);
          const dur = Math.min(30, Math.max(2, liveSpec.shm.duration ?? 2.5 * T));
          const next = prev + dt;
          return next > dur ? 0 : next;
        }
        return prev + dt;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameRef.current = null;
    };
  }, [isPlaying, liveSpec.mode, liveSpec.projectile, liveSpec.shm]);

  const sampled = useMemo(
    () =>
      samplePhysicsPlot(liveSpec, {
        timeSec: liveSpec.mode === 'WAVE' ? simTime : 0,
        showOptimal45: liveSpec.mode === 'PROJECTILE' ? showOptimal45 : false,
        shmLayers: liveSpec.mode === 'SHM' ? shmLayers : undefined,
      }),
    [liveSpec, simTime, showOptimal45, shmLayers]
  );

  const svgWidth = 620;
  const svgHeight = compact ? 206 : 244;

  const geometry = useMemo(
    () =>
      buildSvgPlotGeometry(sampled, svgWidth, svgHeight, {
        top: 16,
        right: 18,
        bottom: 30,
        left: 44,
      }),
    [sampled, svgWidth, svgHeight]
  );

  const colors = useMemo(
    () => ({
      cardBg: isDark ? '#18181B' : '#F7F7F8',
      plotBg: isDark ? '#111113' : '#FFFFFF',
      border: isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7',
      subtleBorder: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF',
      grid: isDark ? 'rgba(255, 255, 255, 0.065)' : 'rgba(0, 0, 0, 0.065)',
      axis: isDark ? 'rgba(255, 255, 255, 0.30)' : 'rgba(0, 0, 0, 0.30)',
      textPrimary: isDark ? '#F4F4F5' : '#111113',
      textSecondary: isDark ? '#A1A1AA' : '#52525B',
      textMuted: '#71717A',
      pillBg: isDark ? '#242429' : '#EBEBED',
      activePillBg: isDark ? '#F4F4F5' : '#111113',
      activePillText: isDark ? '#111113' : '#FFFFFF',
      primaryStroke: isDark ? '#F4F4F5' : '#111113',
      emberAccent: isDark ? '#D97757' : '#C2593B',
      tertiaryStroke: isDark ? '#A1A1AA' : '#52525B',
      refStroke: isDark ? 'rgba(217, 119, 87, 0.65)' : 'rgba(194, 89, 59, 0.65)',
      crosshair: isDark ? 'rgba(244, 244, 245, 0.32)' : 'rgba(17, 17, 19, 0.28)',
    }),
    [isDark]
  );

  // Snap crosshair to nearest sample point on primary series
  const activeSnap = useMemo(() => {
    const primary = sampled.series[0];
    if (!primary || primary.points.length === 0) return null;

    let targetX = hoverX;
    if (targetX === null) {
      // During simulation playback for PROJECTILE or SHM, drive marker from simTime
      if (isPlaying && liveSpec.mode === 'PROJECTILE' && liveSpec.projectile) {
        const v0x =
          liveSpec.projectile.v0 * Math.cos((liveSpec.projectile.angleDeg * Math.PI) / 180);
        targetX = v0x * simTime;
      } else if (isPlaying && liveSpec.mode === 'SHM') {
        targetX = simTime;
      } else {
        return null;
      }
    }

    let bestPt: PlotSamplePoint = primary.points[0];
    let bestDist = Math.abs(bestPt.x - targetX);
    for (let i = 1; i < primary.points.length; i++) {
      const d = Math.abs(primary.points[i].x - targetX);
      if (d < bestDist) {
        bestDist = d;
        bestPt = primary.points[i];
      }
    }

    // Also lookup secondary function value if FUNCTION with >=2 series
    let secondVal: number | undefined;
    if (liveSpec.mode === 'FUNCTION' && sampled.series.length > 1) {
      const s2 = sampled.series[1];
      if (s2.points.length > 0) {
        let b2 = s2.points[0];
        let bd2 = Math.abs(b2.x - bestPt.x);
        for (let i = 1; i < s2.points.length; i++) {
          const d = Math.abs(s2.points[i].x - bestPt.x);
          if (d < bd2) {
            bd2 = d;
            b2 = s2.points[i];
          }
        }
        secondVal = b2.y;
      }
    }

    return {
      point: bestPt,
      sx: geometry.mapX(bestPt.x),
      sy: geometry.mapY(bestPt.y),
      secondVal,
    };
  }, [hoverX, isPlaying, simTime, sampled.series, liveSpec, geometry]);

  // HUD readout string
  const hudReadout = useMemo(() => {
    if (activeSnap) {
      const p = activeSnap.point;
      if (liveSpec.mode === 'FUNCTION') {
        const s2Part =
          activeSnap.secondVal !== undefined
            ? `  •  f₂(x) = ${formatPlotNumber(activeSnap.secondVal, 3)}`
            : '';
        return `x = ${formatPlotNumber(p.x, 3)}  •  f₁(x) = ${formatPlotNumber(p.y, 3)}${s2Part}`;
      }
      if (liveSpec.mode === 'PROJECTILE') {
        return `t = ${formatPlotNumber(p.t ?? 0, 2)} s  •  x = ${formatPlotNumber(p.x, 2)} m  •  y = ${formatPlotNumber(p.y, 2)} m  •  |v| = ${formatPlotNumber(p.speed ?? 0, 2)} m/s`;
      }
      if (liveSpec.mode === 'SHM' && liveSpec.shm) {
        const st = evaluateShmAtTime(liveSpec.shm, p.t ?? p.x);
        return `t = ${formatPlotNumber(st.t, 2)} s  •  x = ${formatPlotNumber(st.x, 2)}  •  v = ${formatPlotNumber(st.v, 2)}  •  a = ${formatPlotNumber(st.a, 2)}`;
      }
      if (liveSpec.mode === 'WAVE') {
        return `x = ${formatPlotNumber(p.x, 2)} m  •  y(x,t) = ${formatPlotNumber(p.y, 3)} m  •  t = ${formatPlotNumber(simTime, 2)} s`;
      }
    }
    return sampled.summaryMetrics.map((m) => `${m.label}: ${m.value}`).join('  •  ');
  }, [activeSnap, liveSpec, simTime, sampled.summaryMetrics]);

  const handleSvgPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const sx = ((e.clientX - rect.left) / rect.width) * svgWidth;
      setHoverX(geometry.unmapX(sx));
    },
    [geometry, svgWidth]
  );

  const handleSvgPointerLeave = useCallback(() => {
    setHoverX(null);
  }, []);

  const handleReset = useCallback(() => {
    setLiveSpec(spec);
    setShowOptimal45(false);
    setShowKeyPoints(true);
    setShmLayers({ x: true, v: false, a: false });
    setIsPlaying(false);
    setSimTime(0);
    setHoverX(null);
  }, [spec]);

  const handleExportSvg = useCallback(() => {
    const markup = buildStandaloneSvgMarkup(sampled, isDark ? 'dark' : 'light');
    const ok = triggerSvgDownload(markup, liveSpec.title);
    if (ok) {
      setExportedFlag(true);
      setTimeout(() => setExportedFlag(false), 1800);
    }
  }, [sampled, isDark, liveSpec.title]);

  const modeLabel = PLOT_MODE_LABELS[liveSpec.mode] || liveSpec.mode;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.cardBg,
          borderColor: colors.border,
          maxWidth: inStudio ? '100%' : compact ? '98%' : isDesktop ? 740 : '92%',
          width: inStudio ? '100%' : compact ? '96%' : undefined,
        },
      ]}
    >
      {/* 1. HEADER: INTERACTIVE PLOTTER • SVG + Mode Pill */}
      <View style={[styles.headerRow, { borderBottomColor: colors.subtleBorder }]}>
        <View style={styles.headerLeft}>
          <Activity size={12} color={colors.emberAccent} />
          <Text style={[styles.engineLabel, { color: colors.textSecondary }]} numberOfLines={1}>
            INTERACTIVE PLOTTER • SVG
          </Text>
          <View style={[styles.modeBadge, { backgroundColor: colors.pillBg }]}>
            <Text style={[styles.modeText, { color: colors.textPrimary }]} numberOfLines={1}>
              {modeLabel}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => setShowControls((v) => !v)}
          style={({ pressed }) => [
            styles.toggleCtrlBtn,
            { backgroundColor: colors.pillBg },
            pressed && { opacity: 0.72 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <SlidersHorizontal size={11} color={colors.textSecondary} />
          <Text style={[styles.toggleCtrlText, { color: colors.textSecondary }]}>
            {showControls ? 'Ẩn chỉnh' : 'Điều chỉnh'}
          </Text>
        </Pressable>
      </View>

      {/* 2. LATEX EQUATION (KaTeX Pro Day 32) */}
      {liveSpec.latexEquation ? (
        <View style={[styles.latexStrip, { borderBottomColor: colors.subtleBorder }]}>
          <MathFormulaView
            latex={liveSpec.latexEquation}
            displayMode={false}
            theme={theme}
            compact={compact}
          />
        </View>
      ) : null}

      {/* 3. LIVE CROSSHAIR / METRICS HUD BAR */}
      <View style={[styles.hudBar, { backgroundColor: colors.plotBg, borderBottomColor: colors.subtleBorder }]}>
        <Text
          style={[styles.hudText, { color: activeSnap ? colors.textPrimary : colors.textSecondary, fontFamily: MONO_FONT }]}
          numberOfLines={1}
        >
          {hudReadout || liveSpec.title}
        </Text>
      </View>

      {/* 4. 60FPS PURE <SVG> VIEWPORT */}
      <View style={[styles.svgWrap, { backgroundColor: colors.plotBg, borderBottomColor: colors.subtleBorder }]}>
        {Platform.OS === 'web' ? (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            style={{
              width: '100%',
              height: compact ? 186 : 228,
              display: 'block',
              touchAction: 'none',
              userSelect: 'none',
              cursor: 'crosshair',
            }}
            onPointerMove={handleSvgPointerMove}
            onMouseMove={handleSvgPointerMove}
            onPointerLeave={handleSvgPointerLeave}
            onMouseLeave={handleSvgPointerLeave}
          >
            {/* Vertical grid + X ticks */}
            {geometry.xTicks.map((tick, idx) => (
              <g key={`xt-${idx}`}>
                <line
                  x1={tick.pos}
                  y1={geometry.plotTop}
                  x2={tick.pos}
                  y2={geometry.plotBottom}
                  stroke={colors.grid}
                  strokeWidth="1"
                />
                <text
                  x={tick.pos}
                  y={geometry.plotBottom + 14}
                  fill={colors.textMuted}
                  fontSize="9.5"
                  textAnchor="middle"
                  fontFamily={MONO_FONT}
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* Horizontal grid + Y ticks */}
            {geometry.yTicks.map((tick, idx) => (
              <g key={`yt-${idx}`}>
                <line
                  x1={geometry.plotLeft}
                  y1={tick.pos}
                  x2={geometry.plotRight}
                  y2={tick.pos}
                  stroke={colors.grid}
                  strokeWidth="1"
                />
                <text
                  x={geometry.plotLeft - 6}
                  y={tick.pos + 3}
                  fill={colors.textMuted}
                  fontSize="9.5"
                  textAnchor="end"
                  fontFamily={MONO_FONT}
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* Origin axes Ox / Oy */}
            {geometry.originX !== null ? (
              <line
                x1={geometry.originX}
                y1={geometry.plotTop}
                x2={geometry.originX}
                y2={geometry.plotBottom}
                stroke={colors.axis}
                strokeWidth="1.35"
              />
            ) : null}
            {geometry.originY !== null ? (
              <line
                x1={geometry.plotLeft}
                y1={geometry.originY}
                x2={geometry.plotRight}
                y2={geometry.originY}
                stroke={colors.axis}
                strokeWidth="1.35"
              />
            ) : null}

            {/* Axis Labels */}
            <text
              x={geometry.plotRight}
              y={svgHeight - 3}
              fill={colors.textMuted}
              fontSize="9.5"
              textAnchor="end"
              fontFamily={MONO_FONT}
            >
              {liveSpec.xLabel}
            </text>
            <text
              x={geometry.plotLeft + 4}
              y={geometry.plotTop + 9}
              fill={colors.textMuted}
              fontSize="9.5"
              textAnchor="start"
              fontFamily={MONO_FONT}
            >
              {liveSpec.yLabel}
            </text>

            {/* Plotted Series Paths */}
            {geometry.series.map((ser) => {
              const stroke =
                ser.role === 'primary'
                  ? colors.primaryStroke
                  : ser.role === 'secondary'
                    ? colors.emberAccent
                    : ser.role === 'reference'
                      ? colors.refStroke
                      : colors.tertiaryStroke;
              const strokeWidth = ser.role === 'primary' ? '2.1' : ser.role === 'reference' ? '1.4' : '1.7';
              return (
                <g key={ser.id}>
                  {ser.pathSegments.map((segD, segIdx) => (
                    <path
                      key={`${ser.id}-seg-${segIdx}`}
                      d={segD}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={ser.dashed ? '6 4' : undefined}
                    />
                  ))}
                </g>
              );
            })}

            {/* Special Key Points (roots, extrema, peak, landing, nodes) */}
            {showKeyPoints
              ? geometry.keyPoints.map((kp, idx) => {
                  const fill =
                    kp.keyPoint.kind === 'peak' || kp.keyPoint.kind === 'extrema'
                      ? colors.emberAccent
                      : colors.primaryStroke;
                  return (
                    <g key={`kp-${idx}`}>
                      <circle
                        cx={kp.sx}
                        cy={kp.sy}
                        r={3.5}
                        fill={fill}
                        stroke={colors.plotBg}
                        strokeWidth="1.5"
                      >
                        <title>{kp.keyPoint.label}</title>
                      </circle>
                    </g>
                  );
                })
              : null}

            {/* Crosshair / Live Animated Particle */}
            {activeSnap ? (
              <g>
                <line
                  x1={activeSnap.sx}
                  y1={geometry.plotTop}
                  x2={activeSnap.sx}
                  y2={geometry.plotBottom}
                  stroke={colors.crosshair}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <line
                  x1={geometry.plotLeft}
                  y1={activeSnap.sy}
                  x2={geometry.plotRight}
                  y2={activeSnap.sy}
                  stroke={colors.crosshair}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activeSnap.sx}
                  cy={activeSnap.sy}
                  r={4.8}
                  fill={colors.emberAccent}
                  stroke={colors.plotBg}
                  strokeWidth="1.8"
                />
              </g>
            ) : null}
          </svg>
        ) : (
          <View style={styles.nativeFallback}>
            <Text style={[styles.nativeFallbackTitle, { color: colors.textPrimary }]}>
              {liveSpec.title}
            </Text>
            <Text style={[styles.nativeFallbackSub, { color: colors.textSecondary, fontFamily: MONO_FONT }]}>
              {sampled.summaryMetrics.map((m) => `${m.label}: ${m.value}`).join(' • ')}
            </Text>
          </View>
        )}
      </View>

      {/* 5. 0-TOKEN INTERACTIVE CONTROLS */}
      {showControls ? (
        <View style={[styles.controlsBox, { borderBottomColor: colors.subtleBorder }]}>
          {liveSpec.mode === 'FUNCTION' ? (
            <View style={styles.chipRow}>
              {(
                [
                  { label: '[-5, 5]', range: [-5, 5] as [number, number] },
                  { label: '[-10, 10]', range: [-10, 10] as [number, number] },
                  { label: '[-2π, 2π]', range: [-6.283, 6.283] as [number, number] },
                ]
              ).map((preset) => {
                const isActive =
                  liveSpec.xRange &&
                  Math.abs(liveSpec.xRange[0] - preset.range[0]) < 0.05 &&
                  Math.abs(liveSpec.xRange[1] - preset.range[1]) < 0.05;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() => setLiveSpec((prev) => ({ ...prev, xRange: preset.range }))}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: isActive ? colors.activePillBg : colors.pillBg,
                        borderColor: colors.border,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: isActive ? colors.activePillText : colors.textSecondary, fontFamily: MONO_FONT },
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => setShowKeyPoints((v) => !v)}
                style={[
                  styles.chipBtn,
                  {
                    backgroundColor: showKeyPoints ? colors.activePillBg : colors.pillBg,
                    borderColor: colors.border,
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: showKeyPoints ? colors.activePillText : colors.textSecondary },
                  ]}
                >
                  {showKeyPoints ? '● Nghiệm & Cực trị' : '○ Nghiệm & Cực trị'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {liveSpec.mode === 'PROJECTILE' && liveSpec.projectile ? (
            <View style={styles.controlsStack}>
              <View style={styles.sliderGrid}>
                <CompactSlider
                  label="Vận tốc v₀"
                  value={liveSpec.projectile.v0}
                  min={5}
                  max={60}
                  step={1}
                  unit="m/s"
                  onChange={(v0) =>
                    setLiveSpec((prev) => ({
                      ...prev,
                      projectile: { ...prev.projectile!, v0 },
                    }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
                <CompactSlider
                  label="Góc ném α"
                  value={liveSpec.projectile.angleDeg}
                  min={5}
                  max={85}
                  step={1}
                  unit="°"
                  onChange={(angleDeg) =>
                    setLiveSpec((prev) => ({
                      ...prev,
                      projectile: { ...prev.projectile!, angleDeg },
                    }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
                <CompactSlider
                  label="Độ cao h₀"
                  value={liveSpec.projectile.h0}
                  min={0}
                  max={40}
                  step={1}
                  unit="m"
                  onChange={(h0) =>
                    setLiveSpec((prev) => ({
                      ...prev,
                      projectile: { ...prev.projectile!, h0 },
                    }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
              </View>
              <View style={styles.chipRow}>
                <Pressable
                  onPress={() => setIsPlaying((p) => !p)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: colors.activePillBg, borderColor: colors.border },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  {isPlaying ? (
                    <Pause size={11} color={colors.activePillText} />
                  ) : (
                    <Play size={11} color={colors.activePillText} />
                  )}
                  <Text style={[styles.chipText, { color: colors.activePillText }]}>
                    {isPlaying ? 'Dừng bay' : 'Mô phỏng bay'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setShowOptimal45((v) => !v)}
                  style={[
                    styles.chipBtn,
                    {
                      backgroundColor: showOptimal45 ? colors.activePillBg : colors.pillBg,
                      borderColor: colors.border,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: showOptimal45 ? colors.activePillText : colors.textSecondary },
                    ]}
                  >
                    Quỹ đạo tối ưu 45°
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {liveSpec.mode === 'SHM' && liveSpec.shm ? (
            <View style={styles.controlsStack}>
              <View style={styles.sliderGrid}>
                <CompactSlider
                  label="Biên độ A"
                  value={liveSpec.shm.amplitude}
                  min={1}
                  max={15}
                  step={0.5}
                  onChange={(amplitude) =>
                    setLiveSpec((prev) => ({ ...prev, shm: { ...prev.shm!, amplitude } }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
                <CompactSlider
                  label="Tần số góc ω"
                  value={liveSpec.shm.omega}
                  min={0.5}
                  max={10}
                  step={0.25}
                  unit="rad/s"
                  onChange={(omega) =>
                    setLiveSpec((prev) => ({ ...prev, shm: { ...prev.shm!, omega } }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
                <CompactSlider
                  label="Pha φ"
                  value={liveSpec.shm.phiRad}
                  min={-3.14}
                  max={3.14}
                  step={0.15}
                  unit="rad"
                  onChange={(phiRad) =>
                    setLiveSpec((prev) => ({ ...prev, shm: { ...prev.shm!, phiRad } }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
                <CompactSlider
                  label="Tắt dần γ"
                  value={liveSpec.shm.damping ?? 0}
                  min={0}
                  max={0.8}
                  step={0.05}
                  onChange={(damping) =>
                    setLiveSpec((prev) => ({ ...prev, shm: { ...prev.shm!, damping } }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
              </View>
              <View style={styles.chipRow}>
                <Pressable
                  onPress={() => setIsPlaying((p) => !p)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: colors.activePillBg, borderColor: colors.border },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  {isPlaying ? (
                    <Pause size={11} color={colors.activePillText} />
                  ) : (
                    <Play size={11} color={colors.activePillText} />
                  )}
                  <Text style={[styles.chipText, { color: colors.activePillText }]}>
                    {isPlaying ? 'Dừng pha' : 'Chạy pha'}
                  </Text>
                </Pressable>
                {(['x', 'v', 'a'] as const).map((layer) => {
                  const active = shmLayers[layer];
                  return (
                    <Pressable
                      key={layer}
                      onPress={() =>
                        setShmLayers((prev) => ({ ...prev, [layer]: !prev[layer] }))
                      }
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: active ? colors.activePillBg : colors.pillBg,
                          borderColor: colors.border,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.activePillText : colors.textSecondary, fontFamily: MONO_FONT },
                        ]}
                      >
                        {`${layer}(t)`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {liveSpec.mode === 'WAVE' && liveSpec.wave ? (
            <View style={styles.controlsStack}>
              <View style={styles.sliderGrid}>
                <CompactSlider
                  label="Biên độ A"
                  value={liveSpec.wave.amplitude}
                  min={0.5}
                  max={6}
                  step={0.25}
                  unit="m"
                  onChange={(amplitude) =>
                    setLiveSpec((prev) => ({ ...prev, wave: { ...prev.wave!, amplitude } }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
                <CompactSlider
                  label="Bước sóng λ"
                  value={liveSpec.wave.wavelength}
                  min={1}
                  max={10}
                  step={0.5}
                  unit="m"
                  onChange={(wavelength) =>
                    setLiveSpec((prev) => ({ ...prev, wave: { ...prev.wave!, wavelength } }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
                <CompactSlider
                  label="Tần số f"
                  value={liveSpec.wave.frequency}
                  min={0.2}
                  max={4}
                  step={0.2}
                  unit="Hz"
                  onChange={(frequency) =>
                    setLiveSpec((prev) => ({ ...prev, wave: { ...prev.wave!, frequency } }))
                  }
                  textPrimary={colors.textPrimary}
                  textMuted={colors.textMuted}
                  accentColor={colors.emberAccent}
                  pillBg={colors.pillBg}
                />
              </View>
              <View style={styles.chipRow}>
                <Pressable
                  onPress={() => setIsPlaying((p) => !p)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: colors.activePillBg, borderColor: colors.border },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  {isPlaying ? (
                    <Pause size={11} color={colors.activePillText} />
                  ) : (
                    <Play size={11} color={colors.activePillText} />
                  )}
                  <Text style={[styles.chipText, { color: colors.activePillText }]}>
                    {isPlaying ? 'Dừng' : 'Phát sóng'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    setLiveSpec((prev) => ({
                      ...prev,
                      wave: { ...prev.wave!, standing: !prev.wave!.standing },
                    }))
                  }
                  style={[
                    styles.chipBtn,
                    {
                      backgroundColor: liveSpec.wave.standing ? colors.activePillBg : colors.pillBg,
                      borderColor: colors.border,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: liveSpec.wave.standing
                          ? colors.activePillText
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {liveSpec.wave.standing ? 'Chế độ: Sóng dừng' : 'Chế độ: Sóng truyền'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* 6. ULTRA-CLEAN FOOTER TOOLBAR: Đặt lại • Xuất .SVG • Mở Studio ↗ */}
      <View style={styles.footerRow}>
        <Pressable
          onPress={handleReset}
          style={({ pressed }) => [
            styles.footerBtn,
            pressed && { opacity: 0.7 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <RotateCcw size={11} color={colors.textSecondary} />
          <Text style={[styles.footerBtnText, { color: colors.textSecondary }]}>Đặt lại</Text>
        </Pressable>

        <Text style={[styles.footerDot, { color: colors.textMuted }]}>•</Text>

        <Pressable
          onPress={handleExportSvg}
          style={({ pressed }) => [
            styles.footerBtn,
            pressed && { opacity: 0.7 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <Download size={11} color={exportedFlag ? colors.emberAccent : colors.textSecondary} />
          <Text
            style={[
              styles.footerBtnText,
              { color: exportedFlag ? colors.emberAccent : colors.textSecondary },
            ]}
          >
            {exportedFlag ? 'Đã tải .SVG' : 'Xuất .SVG'}
          </Text>
        </Pressable>

        {!inStudio && onOpenStudio ? (
          <>
            <Text style={[styles.footerDot, { color: colors.textMuted }]}>•</Text>
            <Pressable
              onPress={() => onOpenStudio(liveSpec)}
              style={({ pressed }) => [
                styles.footerBtn,
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.footerBtnText, { color: colors.textPrimary, fontWeight: '600' }]}>
                Mở Studio
              </Text>
              <ExternalLink size={10.5} color={colors.textPrimary} />
            </Pressable>
          </>
        ) : null}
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
  modeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  modeText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  toggleCtrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  toggleCtrlText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  latexStrip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  hudBar: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderBottomWidth: 1,
  },
  hudText: {
    fontSize: 11,
    lineHeight: 15,
  },
  svgWrap: {
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  nativeFallback: {
    padding: 14,
    gap: 4,
  },
  nativeFallbackTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  nativeFallbackSub: {
    fontSize: 11.5,
  },
  controlsBox: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  controlsStack: {
    gap: 8,
  },
  sliderGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  sliderItem: {
    flexGrow: 1,
    minWidth: 120,
    gap: 2,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  sliderVal: {
    fontSize: 11,
    fontWeight: '600',
  },
  nativeStepRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  nativeStepBtn: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 8,
  },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  footerBtnText: {
    fontSize: 11,
    fontWeight: '500',
  },
  footerDot: {
    fontSize: 10,
  },
});
