// components/MoleculeViewerCard.tsx — Tomorrow v4.32 (Day 36 — Phase 3 STEM Lab)
// Ember Monochrome 60fps Interactive 2D/3D SVG Molecule Viewer Card.
// Supports pointer-drag 360° 3D rotation, battery-safe requestAnimationFrame auto-spin,
// 2D <-> 3D toggle, zoom, reset angle, H visibility toggle, CPK element legend,
// KaTeX \ce{} formula, and 1-tap clean SVG copy.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import {
  Atom,
  Play,
  Pause,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Copy,
  Check,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import { copyToClipboard } from './RichMarkdownView';
import {
  buildMoleculeSvgString,
  fetchMoleculeStructure,
  getCpkColor,
  getLocalMoleculePreset,
  parseSmilesTo2DGraph,
  projectMoleculeView,
  type MoleculeStructure,
} from '../services/moleculeStructureService';
import type { MoleculeViewCompactMeta } from '../services/moleculeViewRouter';

export interface MoleculeViewerCardProps {
  seed?: MoleculeViewCompactMeta['moleculeSeed'];
  structure?: MoleculeStructure;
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

const SOURCE_LABELS: Record<MoleculeStructure['source'], string> = {
  LOCAL_3D_PRESET: '3D Cục bộ',
  LOCAL_SMILES_2D: 'SMILES 2D',
  PUBCHEM_3D: 'PubChem 3D',
  PUBCHEM_2D: 'PubChem 2D',
};

function formatChargeText(charge?: number): string {
  if (!charge) return '';
  if (charge === 1) return '+';
  if (charge === -1) return '-';
  return charge > 0 ? `${charge}+` : `${Math.abs(charge)}-`;
}

export const MoleculeViewerCard: React.FC<MoleculeViewerCardProps> = ({
  seed,
  structure: propStructure,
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
  const bondStroke = isDark ? '#A1A1AA' : '#52525B';

  // Resolve instant synchronous initial structure if preset or pure SMILES
  const syncInitial = useMemo<MoleculeStructure | null>(() => {
    if (propStructure) return propStructure;
    if (!seed) return null;
    if (seed.presetKey) {
      const p = getLocalMoleculePreset(seed.presetKey);
      if (p) return p;
    }
    if (seed.name && !seed.cid) {
      const p = getLocalMoleculePreset(seed.name);
      if (p) return p;
    }
    if (seed.smiles && !seed.cid && seed.preferredMode === '2d') {
      const parsed = parseSmilesTo2DGraph(seed.smiles, seed.name);
      if (parsed.ok && parsed.structure) return parsed.structure;
    }
    return null;
  }, [propStructure, seed]);

  const [loadedStructure, setLoadedStructure] = useState<MoleculeStructure | null>(syncInitial);
  const [loading, setLoading] = useState<boolean>(!syncInitial && Boolean(seed));
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'2d' | '3d'>(
    seed?.preferredMode ?? (syncInitial?.has3DCoords ? '3d' : '2d')
  );
  const [rotX, setRotX] = useState<number>(0.32);
  const [rotY, setRotY] = useState<number>(0.55);
  const [zoom, setZoom] = useState<number>(1);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [showHydrogens, setShowHydrogens] = useState<boolean>(true);
  const [copiedSvg, setCopiedSvg] = useState<boolean>(false);

  const draggingRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Sync structure when prop or seed changes
  useEffect(() => {
    let cancelled = false;
    if (propStructure) {
      setLoadedStructure(propStructure);
      setLoading(false);
      setLoadError(null);
      setViewMode(propStructure.has3DCoords ? (seed?.preferredMode ?? '3d') : '2d');
      setShowHydrogens(propStructure.has3DCoords);
      return;
    }
    if (syncInitial) {
      setLoadedStructure(syncInitial);
      setLoading(false);
      setLoadError(null);
      setViewMode(syncInitial.has3DCoords ? (seed?.preferredMode ?? '3d') : '2d');
      setShowHydrogens(syncInitial.has3DCoords);
      return;
    }
    if (!seed) {
      setLoadedStructure(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    fetchMoleculeStructure({
      query: seed.name,
      presetKey: seed.presetKey,
      cid: seed.cid,
      smiles: seed.smiles,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.structure) {
          setLoadedStructure(res.structure);
          const nextMode = res.structure.has3DCoords ? (seed.preferredMode ?? '3d') : '2d';
          setViewMode(nextMode);
          setShowHydrogens(nextMode === '3d');
        } else {
          setLoadError(res.error || 'Không thể tải cấu trúc phân tử.');
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('Lỗi kết nối khi tải cấu trúc phân tử.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [propStructure, syncInitial, seed?.name, seed?.presetKey, seed?.cid, seed?.smiles, seed?.preferredMode]);

  // Auto-spin 60fps loop with strict cleanup on unmount or 2D mode switch
  useEffect(() => {
    if (!autoSpin || viewMode !== '3d' || !loadedStructure?.has3DCoords) {
      return;
    }
    if (typeof requestAnimationFrame !== 'function') return;

    let rafId = 0;
    let lastTs = 0;
    const tick = (ts: number) => {
      if (lastTs > 0 && !draggingRef.current.active) {
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        setRotY((prev) => prev + dt * 0.85);
      }
      lastTs = ts;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [autoSpin, viewMode, loadedStructure?.has3DCoords]);

  const canvasW = inModal ? 460 : compact ? 280 : isDesktop ? 420 : 320;
  const canvasH = inModal ? 260 : compact ? 185 : 225;

  const effectiveMode: '2d' | '3d' =
    viewMode === '3d' && loadedStructure?.has3DCoords ? '3d' : '2d';

  const projection = useMemo(() => {
    if (!loadedStructure) return null;
    return projectMoleculeView(loadedStructure, {
      mode: effectiveMode,
      rotX,
      rotY,
      zoom,
      width: canvasW,
      height: canvasH,
      showHydrogens: effectiveMode === '3d' ? true : showHydrogens,
      themeMode: theme.mode,
    });
  }, [loadedStructure, effectiveMode, rotX, rotY, zoom, canvasW, canvasH, showHydrogens, theme.mode]);

  const handleCopySvg = async () => {
    if (!loadedStructure) return;
    const svgText = buildMoleculeSvgString(loadedStructure, {
      mode: effectiveMode,
      rotX,
      rotY,
      zoom,
      width: canvasW,
      height: canvasH,
      showHydrogens: effectiveMode === '3d' ? true : showHydrogens,
      themeMode: theme.mode,
    });
    const ok = await copyToClipboard(svgText);
    if (ok) {
      setCopiedSvg(true);
      setTimeout(() => setCopiedSvg(false), 1500);
    }
  };

  const handleResetView = () => {
    setRotX(0.32);
    setRotY(0.55);
    setZoom(1);
    setAutoSpin(false);
  };

  const handlePointerDown = (e: any) => {
    if (effectiveMode !== '3d') return;
    draggingRef.current = {
      active: true,
      lastX: e.clientX ?? 0,
      lastY: e.clientY ?? 0,
    };
    try {
      e.currentTarget?.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: any) => {
    if (!draggingRef.current.active || effectiveMode !== '3d') return;
    const x = e.clientX ?? draggingRef.current.lastX;
    const y = e.clientY ?? draggingRef.current.lastY;
    const dx = x - draggingRef.current.lastX;
    const dy = y - draggingRef.current.lastY;
    draggingRef.current.lastX = x;
    draggingRef.current.lastY = y;
    setRotY((prev) => prev + dx * 0.012);
    setRotX((prev) => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, prev + dy * 0.012)));
  };

  const handlePointerUp = (e: any) => {
    draggingRef.current.active = false;
    try {
      e.currentTarget?.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  };

  const hasCarbonAndH = Boolean(
    loadedStructure &&
      loadedStructure.atoms.some((a) => a.element === 'C') &&
      loadedStructure.atoms.some((a) => a.element === 'H')
  );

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
            {loadedStructure
              ? `PHÂN TỬ • ${SOURCE_LABELS[loadedStructure.source].toUpperCase()}`
              : 'CẤU TRÚC PHÂN TỬ 2D/3D'}
          </Text>
          {loadedStructure?.molecularWeight ? (
            <Text style={[styles.timingBadge, { color: textMuted, fontFamily: MONO_FONT }]}>
              {`${loadedStructure.molecularWeight} g/mol`}
            </Text>
          ) : null}
        </View>

        <View style={styles.headerActions}>
          {/* 2D <-> 3D Toggle */}
          {loadedStructure?.has3DCoords ? (
            <View style={[styles.modeSwitch, { backgroundColor: pillBg, borderColor: subtleBorder }]}>
              {(['2d', '3d'] as const).map((m) => {
                const active = effectiveMode === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setViewMode(m);
                      if (m === '2d') setAutoSpin(false);
                    }}
                    style={[
                      styles.modeBtn,
                      active && { backgroundColor: isDark ? '#3F3F46' : '#18181B' },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        { color: active ? '#FFFFFF' : textSecondary },
                      ]}
                    >
                      {m.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : loadedStructure ? (
            <View style={[styles.miniBadge, { backgroundColor: pillBg, borderColor: subtleBorder }]}>
              <Text style={[styles.miniBtnText, { color: textSecondary }]}>2D</Text>
            </View>
          ) : null}

          {/* 1-Tap Copy SVG */}
          {loadedStructure ? (
            <Pressable
              onPress={handleCopySvg}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: pillBg, borderColor: subtleBorder },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              {copiedSvg ? (
                <Check size={10} color={textPrimary} />
              ) : (
                <Copy size={10} color={textSecondary} />
              )}
              <Text style={[styles.miniBtnText, { color: copiedSvg ? textPrimary : textSecondary }]}>
                {copiedSvg ? '✓ Đã chép' : 'SVG'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Body */}
      <View style={[styles.bodyBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="small" color={textSecondary} />
            <Text style={[styles.stateText, { color: textSecondary }]}>
              Đang nạp tọa độ phân tử qua PubChem...
            </Text>
          </View>
        ) : loadError || !loadedStructure || !projection ? (
          <View style={styles.centerState}>
            <Text style={[styles.stateText, { color: textSecondary }]}>
              {loadError || 'Chưa có dữ liệu cấu trúc phân tử.'}
            </Text>
          </View>
        ) : (
          <>
            {/* Molecule Title & KaTeX Formula Row */}
            <View style={styles.titleRow}>
              <View style={styles.titleLeft}>
                <Text style={[styles.molName, { color: textPrimary }]} numberOfLines={1}>
                  {loadedStructure.name}
                </Text>
                {loadedStructure.iupacName && loadedStructure.iupacName !== loadedStructure.name ? (
                  <Text style={[styles.molSub, { color: textMuted }]} numberOfLines={1}>
                    {loadedStructure.iupacName}
                  </Text>
                ) : null}
              </View>
              {loadedStructure.formula ? (
                <MathFormulaView
                  latex={`\\ce{${loadedStructure.formula}}`}
                  displayMode={false}
                  theme={theme}
                  compact
                  showCopyButton={false}
                />
              ) : null}
            </View>

            {/* Interactive SVG Viewport */}
            <View
              style={[
                styles.svgStage,
                {
                  backgroundColor: isDark ? '#0D0D0F' : '#FAFAFB',
                  borderColor: subtleBorder,
                },
              ]}
            >
              {Platform.OS === 'web' ? (
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    cursor: effectiveMode === '3d' ? 'grab' : 'default',
                    touchAction: 'none',
                    userSelect: 'none',
                  }}
                >
                  <svg
                    viewBox={`0 0 ${projection.width} ${projection.height}`}
                    style={{ width: '100%', maxWidth: canvasW, height: canvasH, display: 'block' }}
                  >
                    {projection.drawList.map((item, idx) => {
                      if (item.kind === 'bond' && item.bond) {
                        const b = item.bond;
                        const dx = b.x2 - b.x1;
                        const dy = b.y2 - b.y1;
                        const len = Math.hypot(dx, dy) || 1;
                        const nx = (-dy / len) * 2.8;
                        const ny = (dx / len) * 2.8;
                        const opacity =
                          effectiveMode === '3d' ? 0.45 + 0.55 * b.depthFactor : 0.9;

                        if (b.order === 1) {
                          return (
                            <line
                              key={`b-${idx}`}
                              x1={b.x1}
                              y1={b.y1}
                              x2={b.x2}
                              y2={b.y2}
                              stroke={bondStroke}
                              strokeWidth={b.width}
                              strokeLinecap="round"
                              opacity={opacity}
                            />
                          );
                        }
                        if (b.order === 2) {
                          return (
                            <g key={`b-${idx}`} opacity={opacity}>
                              <line
                                x1={b.x1 + nx}
                                y1={b.y1 + ny}
                                x2={b.x2 + nx}
                                y2={b.y2 + ny}
                                stroke={bondStroke}
                                strokeWidth={b.width * 0.78}
                                strokeLinecap="round"
                              />
                              <line
                                x1={b.x1 - nx}
                                y1={b.y1 - ny}
                                x2={b.x2 - nx}
                                y2={b.y2 - ny}
                                stroke={bondStroke}
                                strokeWidth={b.width * 0.78}
                                strokeLinecap="round"
                              />
                            </g>
                          );
                        }
                        if (b.order === 3) {
                          return (
                            <g key={`b-${idx}`} opacity={opacity}>
                              <line
                                x1={b.x1}
                                y1={b.y1}
                                x2={b.x2}
                                y2={b.y2}
                                stroke={bondStroke}
                                strokeWidth={b.width * 0.72}
                                strokeLinecap="round"
                              />
                              <line
                                x1={b.x1 + nx * 1.4}
                                y1={b.y1 + ny * 1.4}
                                x2={b.x2 + nx * 1.4}
                                y2={b.y2 + ny * 1.4}
                                stroke={bondStroke}
                                strokeWidth={b.width * 0.72}
                                strokeLinecap="round"
                              />
                              <line
                                x1={b.x1 - nx * 1.4}
                                y1={b.y1 - ny * 1.4}
                                x2={b.x2 - nx * 1.4}
                                y2={b.y2 - ny * 1.4}
                                stroke={bondStroke}
                                strokeWidth={b.width * 0.72}
                                strokeLinecap="round"
                              />
                            </g>
                          );
                        }
                        // Aromatic bond (order === 4)
                        return (
                          <g key={`b-${idx}`} opacity={opacity}>
                            <line
                              x1={b.x1 + nx * 0.85}
                              y1={b.y1 + ny * 0.85}
                              x2={b.x2 + nx * 0.85}
                              y2={b.y2 + ny * 0.85}
                              stroke={bondStroke}
                              strokeWidth={b.width * 0.82}
                              strokeLinecap="round"
                            />
                            <line
                              x1={b.x1 - nx * 0.85}
                              y1={b.y1 - ny * 0.85}
                              x2={b.x2 - nx * 0.85}
                              y2={b.y2 - ny * 0.85}
                              stroke={bondStroke}
                              strokeWidth={b.width * 0.65}
                              strokeDasharray="3 3"
                              strokeLinecap="round"
                            />
                          </g>
                        );
                      }

                      if (item.kind === 'atom' && item.atom) {
                        const a = item.atom;
                        const label = `${a.element}${formatChargeText(a.charge)}`;
                        if (effectiveMode === '3d') {
                          const fontSize = Math.max(7.5, Math.min(11, a.radius * 0.92));
                          return (
                            <g key={`a-${a.id}`}>
                              <circle
                                cx={a.sx}
                                cy={a.sy}
                                r={a.radius}
                                fill={a.color}
                                stroke={a.strokeColor}
                                strokeWidth={1.15}
                              />
                              <circle
                                cx={a.sx - a.radius * 0.3}
                                cy={a.sy - a.radius * 0.3}
                                r={a.radius * 0.27}
                                fill="#FFFFFF"
                                opacity={0.28}
                              />
                              {a.showLabel ? (
                                <text
                                  x={a.sx}
                                  y={a.sy + fontSize * 0.35}
                                  textAnchor="middle"
                                  fontSize={fontSize}
                                  fontWeight="700"
                                  fill={a.textColor}
                                  fontFamily="ui-monospace, SFMono-Regular, Menlo, sans-serif"
                                >
                                  {label}
                                </text>
                              ) : null}
                            </g>
                          );
                        }
                        if (!a.showLabel) return null;
                        return (
                          <g key={`a-${a.id}`}>
                            <circle
                              cx={a.sx}
                              cy={a.sy}
                              r={Math.max(8, a.radius)}
                              fill={isDark ? '#0D0D0F' : '#FAFAFB'}
                            />
                            <text
                              x={a.sx}
                              y={a.sy + 4}
                              textAnchor="middle"
                              fontSize={11}
                              fontWeight="700"
                              fill={a.color}
                              fontFamily="ui-monospace, SFMono-Regular, Menlo, sans-serif"
                            >
                              {label}
                            </text>
                          </g>
                        );
                      }
                      return null;
                    })}
                  </svg>
                </div>
              ) : (
                <View style={styles.centerState}>
                  <Text style={[styles.stateText, { color: textSecondary, fontFamily: MONO_FONT }]}>
                    {`${loadedStructure.formula} • ${loadedStructure.atoms.length} nguyên tử • ${loadedStructure.bonds.length} liên kết`}
                  </Text>
                </View>
              )}

              {effectiveMode === '3d' && Platform.OS === 'web' ? (
                <Text style={[styles.dragHint, { color: textMuted }]}>
                  Kéo chuột để xoay 360°
                </Text>
              ) : null}
            </View>

            {/* Controls Toolbar + CPK Element Legend */}
            <View style={styles.controlsRow}>
              <View style={styles.ctrlGroup}>
                {effectiveMode === '3d' ? (
                  <Pressable
                    onPress={() => setAutoSpin((s) => !s)}
                    style={({ pressed }) => [
                      styles.miniBtn,
                      { backgroundColor: autoSpin ? (isDark ? '#3F3F46' : '#18181B') : pillBg, borderColor: subtleBorder },
                      pressed && { opacity: 0.72 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    {autoSpin ? (
                      <Pause size={10} color="#FFFFFF" />
                    ) : (
                      <Play size={10} color={textSecondary} />
                    )}
                    <Text style={[styles.miniBtnText, { color: autoSpin ? '#FFFFFF' : textSecondary }]}>
                      {autoSpin ? 'Dừng xoay' : 'Tự xoay'}
                    </Text>
                  </Pressable>
                ) : null}

                {effectiveMode === '2d' && hasCarbonAndH ? (
                  <Pressable
                    onPress={() => setShowHydrogens((v) => !v)}
                    style={({ pressed }) => [
                      styles.miniBtn,
                      { backgroundColor: pillBg, borderColor: subtleBorder },
                      pressed && { opacity: 0.72 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.miniBtnText, { color: textSecondary }]}>
                      {showHydrogens ? 'H: Hiện' : 'H: Ẩn'}
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    { backgroundColor: pillBg, borderColor: subtleBorder },
                    pressed && { opacity: 0.72 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                  accessibilityLabel="Thu nhỏ"
                >
                  <ZoomOut size={11} color={textSecondary} />
                </Pressable>

                <Pressable
                  onPress={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    { backgroundColor: pillBg, borderColor: subtleBorder },
                    pressed && { opacity: 0.72 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                  accessibilityLabel="Phóng to"
                >
                  <ZoomIn size={11} color={textSecondary} />
                </Pressable>

                <Pressable
                  onPress={handleResetView}
                  style={({ pressed }) => [
                    styles.miniBtn,
                    { backgroundColor: pillBg, borderColor: subtleBorder },
                    pressed && { opacity: 0.72 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <RotateCcw size={10} color={textSecondary} />
                  {!compact ? (
                    <Text style={[styles.miniBtnText, { color: textSecondary }]}>Đặt lại góc</Text>
                  ) : null}
                </Pressable>
              </View>

              {/* CPK Legend */}
              <View style={styles.legendRow}>
                {projection.visibleElements.map((el) => {
                  const cpk = getCpkColor(el, theme.mode);
                  return (
                    <View key={`leg-${el}`} style={styles.legendItem}>
                      <View
                        style={[
                          styles.legendDot,
                          { backgroundColor: cpk.fill, borderColor: cpk.stroke },
                        ]}
                      />
                      <Text style={[styles.legendText, { color: textSecondary, fontFamily: MONO_FONT }]}>
                        {el}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
        )}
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
  timingBadge: {
    fontSize: 10.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 1,
    gap: 1,
  },
  modeBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  modeBtnText: {
    fontSize: 10,
    fontWeight: '700',
  },
  miniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  iconBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
    gap: 8,
  },
  centerState: {
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stateText: {
    fontSize: 12,
    textAlign: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleLeft: {
    flex: 1,
    minWidth: 0,
  },
  molName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  molSub: {
    fontSize: 10.5,
  },
  svgStage: {
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  dragHint: {
    position: 'absolute',
    right: 8,
    bottom: 6,
    fontSize: 9.5,
    pointerEvents: 'none',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  ctrlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
  },
  legendText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
