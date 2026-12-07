// components/KnowledgeGraphModal.tsx — Tomorrow v4.23 Personal Knowledge Graph SVG Explorer & Watchlist
// 100% Ember Monochrome Dark/Light Parity (DESIGN.md), 0-token, deterministic radial-cluster SVG layout

import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import Svg, { G, Line, Circle, Text as SvgText } from 'react-native-svg';
import {
  X,
  Network,
  Pin,
  PinOff,
  Trash2,
  Plus,
  ArrowUpRight,
  Sparkles,
  Radio,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import {
  KnowledgeGraphState,
  KnowledgeNode,
  KnowledgeNodeType,
  normalizeKnowledgeGraph,
  createStarterKnowledgeGraph,
  addManualKnowledgeNode,
  togglePinKnowledgeNode,
  removeOrMuteKnowledgeNode,
  getNodeNeighbors,
} from '../services/knowledgeGraphService';

export interface KnowledgeGraphModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  graph?: KnowledgeGraphState;
  onUpdateGraph: (nextGraph: KnowledgeGraphState) => void;
  onAskFromKnowledgeGraph?: (promptText: string) => void;
}

type ModalTab = 'graph' | 'watchlist';
type FilterType = 'ALL' | KnowledgeNodeType;
type AddTypeOption = 'AUTO' | KnowledgeNodeType;

const GROUP_SHORT_LABELS: Record<KnowledgeNodeType, string> = {
  TICKER: 'Cổ phiếu & Crypto',
  MACRO_ECONOMY: 'Kinh tế',
  TECH_DOMAIN: 'Công nghệ',
  SCIENCE_STEM: 'Khoa học',
};

const GROUP_BADGE_LABELS: Record<KnowledgeNodeType, string> = {
  TICKER: 'TICKER',
  MACRO_ECONOMY: 'KINH TẾ',
  TECH_DOMAIN: 'CÔNG NGHỆ',
  SCIENCE_STEM: 'STEM',
};

const RELATION_LABELS: Record<string, string> = {
  SECTOR_OF: 'thuộc ngành',
  AFFECTED_BY: 'chịu tác động bởi',
  CO_MENTIONED: 'cùng nhắc với',
  RELATED_TO: 'liên quan',
  WATCHING: 'theo dõi',
  STUDYING: 'đang học',
};

const SVG_WIDTH = 620;
const SVG_HEIGHT = 330;

interface PositionedNode {
  node: KnowledgeNode;
  x: number;
  y: number;
  r: number;
}

/**
 * Deterministic 4-quadrant radial-cluster layout (< 2ms, zero jitter):
 * - Top-Left: TICKER
 * - Top-Right: MACRO_ECONOMY
 * - Bottom-Left: TECH_DOMAIN
 * - Bottom-Right: SCIENCE_STEM
 */
function computeDeterministicGraphLayout(nodes: KnowledgeNode[]): PositionedNode[] {
  const centers: Record<KnowledgeNodeType, { cx: number; cy: number }> = {
    TICKER: { cx: SVG_WIDTH * 0.26, cy: SVG_HEIGHT * 0.28 },
    MACRO_ECONOMY: { cx: SVG_WIDTH * 0.74, cy: SVG_HEIGHT * 0.28 },
    TECH_DOMAIN: { cx: SVG_WIDTH * 0.26, cy: SVG_HEIGHT * 0.72 },
    SCIENCE_STEM: { cx: SVG_WIDTH * 0.74, cy: SVG_HEIGHT * 0.72 },
  };

  const buckets: Record<KnowledgeNodeType, KnowledgeNode[]> = {
    TICKER: [],
    MACRO_ECONOMY: [],
    TECH_DOMAIN: [],
    SCIENCE_STEM: [],
  };

  for (const n of nodes) {
    if (buckets[n.type]) {
      buckets[n.type].push(n);
    }
  }

  const positioned: PositionedNode[] = [];
  const types: KnowledgeNodeType[] = ['TICKER', 'MACRO_ECONOMY', 'TECH_DOMAIN', 'SCIENCE_STEM'];

  for (const type of types) {
    const group = [...buckets[type]]
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.weight - a.weight || a.id.localeCompare(b.id))
      .slice(0, 10);
    const { cx, cy } = centers[type];

    group.forEach((node, idx) => {
      const r = Math.round(9 + (Math.min(100, Math.max(1, node.weight)) / 100) * 10);
      if (idx === 0) {
        positioned.push({ node, x: cx, y: cy, r });
        return;
      }
      const ring = idx <= 5 ? 1 : 2;
      const ringIdx = ring === 1 ? idx - 1 : idx - 6;
      const ringCount = ring === 1 ? Math.min(5, group.length - 1) : Math.max(1, group.length - 6);
      const angleOffset = type === 'TICKER' ? -0.45 : type === 'MACRO_ECONOMY' ? 0.35 : type === 'TECH_DOMAIN' ? 0.7 : -0.8;
      const angle = angleOffset + (ringIdx / Math.max(1, ringCount)) * Math.PI * 2;
      const rx = ring === 1 ? 82 : 122;
      const ry = ring === 1 ? 48 : 66;
      const x = Math.max(36, Math.min(SVG_WIDTH - 36, Math.round(cx + Math.cos(angle) * rx)));
      const y = Math.max(28, Math.min(SVG_HEIGHT - 28, Math.round(cy + Math.sin(angle) * ry)));
      positioned.push({ node, x, y, r });
    });
  }

  return positioned;
}

export const KnowledgeGraphModal: React.FC<KnowledgeGraphModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  graph,
  onUpdateGraph,
  onAskFromKnowledgeGraph,
}) => {
  const isDark = themeMode === 'dark' || theme.mode === 'dark';

  const normalizedGraph = useMemo(() => normalizeKnowledgeGraph(graph), [graph]);
  const activeNodes = useMemo(
    () =>
      normalizedGraph.nodes
        .filter((n) => !n.muted)
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            b.weight - a.weight ||
            b.mentions - a.mentions
        ),
    [normalizedGraph.nodes]
  );

  const activeNodeIdSet = useMemo(() => new Set(activeNodes.map((n) => n.id)), [activeNodes]);
  const activeEdges = useMemo(
    () =>
      normalizedGraph.edges.filter(
        (e) => activeNodeIdSet.has(e.sourceId) && activeNodeIdSet.has(e.targetId)
      ),
    [normalizedGraph.edges, activeNodeIdSet]
  );

  const pinnedNodes = useMemo(() => activeNodes.filter((n) => n.pinned), [activeNodes]);

  const [activeTab, setActiveTab] = useState<ModalTab>('graph');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<FilterType>('ALL');
  const [addInput, setAddInput] = useState('');
  const [addType, setAddType] = useState<AddTypeOption>('AUTO');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setStatusNotice(null);
      if (activeNodes.length > 0 && (!selectedNodeId || !activeNodeIdSet.has(selectedNodeId))) {
        setSelectedNodeId(activeNodes[0].id);
      } else if (activeNodes.length === 0) {
        setSelectedNodeId(null);
      }
    }
  }, [visible, activeNodes, activeNodeIdSet, selectedNodeId]);

  // Hỗ trợ nhấn Esc để đóng nhanh trên Web/macOS
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onClose]);

  const colors = {
    overlay: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.36)',
    modalBg: isDark ? '#141416' : '#FFFFFF',
    surface: isDark ? '#1C1C1F' : '#F7F7F8',
    canvasBg: isDark ? '#111113' : '#FAFAFB',
    inputBg: isDark ? '#232327' : '#FFFFFF',
    border: isDark ? 'rgba(255, 255, 255, 0.10)' : '#E6E6EA',
    divider: isDark ? 'rgba(255, 255, 255, 0.07)' : '#ECECEF',
    gridLine: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(17, 17, 19, 0.07)',
    edgeStroke: isDark ? '#E4E4E7' : '#27272A',
    nodeFill: isDark ? '#27272A' : '#FFFFFF',
    nodeFillPinned: isDark ? '#F4F4F5' : '#111113',
    nodeFillSelected: isDark ? '#FFFFFF' : '#111113',
    nodeStroke: isDark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(17, 17, 19, 0.42)',
    nodeStrokeStrong: isDark ? '#F4F4F5' : '#111113',
    textPrimary: isDark ? '#F4F4F5' : '#111113',
    textSecondary: isDark ? '#A1A1AA' : '#52525B',
    textMuted: isDark ? '#71717A' : '#71717A',
    ctaBg: isDark ? '#F4F4F5' : '#111113',
    ctaText: isDark ? '#111113' : '#FFFFFF',
    hoverBg: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.05)',
    danger: isDark ? '#F87171' : '#B91C1C',
    monoFont: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'Courier',
  };

  const positionedNodes = useMemo(
    () => computeDeterministicGraphLayout(activeNodes),
    [activeNodes]
  );

  const posMap = useMemo(() => {
    const m = new Map<string, PositionedNode>();
    for (const p of positionedNodes) {
      m.set(p.node.id, p);
    }
    return m;
  }, [positionedNodes]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? activeNodes.find((n) => n.id === selectedNodeId) || null : null),
    [selectedNodeId, activeNodes]
  );

  const selectedNeighbors = useMemo(
    () => (selectedNode ? getNodeNeighbors(normalizedGraph, selectedNode.id) : []),
    [normalizedGraph, selectedNode]
  );

  const highlightedNodeIds = useMemo(() => {
    const s = new Set<string>();
    if (!selectedNode) return s;
    s.add(selectedNode.id);
    for (const nb of selectedNeighbors) {
      s.add(nb.node.id);
    }
    return s;
  }, [selectedNode, selectedNeighbors]);

  const filteredWatchlist = useMemo(() => {
    if (filterType === 'ALL') return activeNodes;
    return activeNodes.filter((n) => n.type === filterType);
  }, [activeNodes, filterType]);

  const handleLoadStarterGraph = () => {
    const starter = createStarterKnowledgeGraph();
    onUpdateGraph(starter);
    if (starter.nodes.length > 0) {
      setSelectedNodeId(starter.nodes[0].id);
    }
    setStatusNotice('✓ Đã nạp bộ mẫu khởi đầu (FPT, NVDA, BTC, Lãi suất Fed, AI / LLM).');
  };

  const handleAddNode = () => {
    const trimmed = addInput.trim();
    if (!trimmed) return;
    const res = addManualKnowledgeNode(normalizedGraph, trimmed, addType, true);
    if (res.node) {
      onUpdateGraph(res.graph);
      setSelectedNodeId(res.node.id);
      setAddInput('');
      setStatusNotice(`✓ Đã ghim "${res.node.label}" vào Đồ thị Tri thức & đồng bộ Báo cáo Sáng.`);
    }
  };

  const handleTogglePin = (nodeId: string) => {
    const next = togglePinKnowledgeNode(normalizedGraph, nodeId);
    onUpdateGraph(next);
  };

  const handleDeleteNode = (nodeId: string) => {
    const next = removeOrMuteKnowledgeNode(normalizedGraph, nodeId);
    onUpdateGraph(next);
    if (selectedNodeId === nodeId) {
      const nextActive = next.nodes.find((n) => !n.muted);
      setSelectedNodeId(nextActive ? nextActive.id : null);
    }
    setStatusNotice('✓ Đã bỏ theo dõi thực thể này (sẽ không tự động thêm lại).');
  };

  const handleAskForNode = (node: KnowledgeNode) => {
    if (!onAskFromKnowledgeGraph) return;
    const promptText =
      node.type === 'TICKER'
        ? `Cập nhật giá thực, biến động và tin tức mới nhất hôm nay về ${node.symbol || node.label}`
        : `Cập nhật tin tức, diễn biến và dữ liệu mới nhất hôm nay về ${node.label}`;
    onClose();
    onAskFromKnowledgeGraph(promptText);
  };

  const handleScanNewsForGraph = () => {
    if (!onAskFromKnowledgeGraph) return;
    const targets = (pinnedNodes.length > 0 ? pinnedNodes : activeNodes).slice(0, 5);
    if (targets.length === 0) return;
    const labels = targets.map((n) => n.label).join(', ');
    const promptText = `Quét và tổng hợp tin tức mới nhất hôm nay liên quan đến các chủ đề tôi đang ghim: ${labels}`;
    onClose();
    onAskFromKnowledgeGraph(promptText);
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlayWrapper}
      >
        <Pressable
          style={[
            styles.backdrop,
            { backgroundColor: colors.overlay },
            Platform.OS === 'web' &&
              ({
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
              } as any),
          ]}
          onPress={onClose}
        />

        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: colors.modalBg,
              borderColor: colors.border,
            },
            Platform.OS === 'web' &&
              ({
                animation: 'macosPalettePop 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
              } as any),
          ]}
        >
          {/* Header Modal */}
          <View style={[styles.header, { borderBottomColor: colors.divider }]}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.headerIconBox,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Network size={16} color={colors.textPrimary} />
              </View>
              <View style={styles.headerTitleCol}>
                <Text style={[styles.headerTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  Đồ thị Tri thức
                </Text>
                <Text style={[styles.headerSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                  {`${activeNodes.length} thực thể • ${activeEdges.length} liên kết • ${pinnedNodes.length} đang ghim`}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ hovered, pressed }: any) => [
                styles.closeBtn,
                { backgroundColor: hovered || pressed ? colors.hoverBg : 'transparent' },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* 2 Tab đơn sắc */}
          <View style={[styles.tabBar, { borderBottomColor: colors.divider }]}>
            {(
              [
                { key: 'graph' as ModalTab, label: 'Đồ thị liên kết' },
                { key: 'watchlist' as ModalTab, label: 'Danh mục theo dõi' },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={({ hovered }: any) => [
                    styles.tabBtn,
                    {
                      backgroundColor: isActive
                        ? colors.surface
                        : hovered
                        ? colors.hoverBg
                        : 'transparent',
                      borderColor: isActive ? colors.border : 'transparent',
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color: isActive ? colors.textPrimary : colors.textSecondary,
                        fontWeight: isActive ? '600' : '500',
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {statusNotice && (
            <View
              style={[
                styles.noticeBanner,
                { backgroundColor: colors.surface, borderBottomColor: colors.divider },
              ]}
            >
              <Text style={[styles.noticeText, { color: colors.textSecondary }]} numberOfLines={2}>
                {statusNotice}
              </Text>
            </View>
          )}

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {activeTab === 'graph' ? (
              activeNodes.length === 0 ? (
                <View
                  style={[
                    styles.emptyBox,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Network size={22} color={colors.textSecondary} />
                  <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                    Đồ thị Tri thức chưa có thực thể nào
                  </Text>
                  <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>
                    Tomorrow sẽ tự học ngầm các mã cổ phiếu, chủ đề kinh tế, công nghệ và môn học bạn
                    quan tâm — hoặc nạp nhanh bộ mẫu khởi đầu bên dưới.
                  </Text>
                  <Pressable
                    onPress={handleLoadStarterGraph}
                    style={({ hovered, pressed }: any) => [
                      styles.primaryCta,
                      {
                        backgroundColor: colors.ctaBg,
                        opacity: pressed ? 0.8 : hovered ? 0.92 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Sparkles size={14} color={colors.ctaText} />
                    <Text style={[styles.primaryCtaText, { color: colors.ctaText }]}>
                      + Nạp bộ mẫu khởi đầu (FPT, NVDA, BTC, Lãi suất Fed, AI/LLM)
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.graphTabWrap}>
                  {/* Interactive Deterministic Radial-Cluster SVG Canvas */}
                  <View
                    style={[
                      styles.svgCanvasCard,
                      { backgroundColor: colors.canvasBg, borderColor: colors.border },
                    ]}
                  >
                    <Svg
                      width="100%"
                      height={SVG_HEIGHT}
                      viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                    >
                      {/* 4-Quadrant hairlines */}
                      <Line
                        x1={SVG_WIDTH / 2}
                        y1={12}
                        x2={SVG_WIDTH / 2}
                        y2={SVG_HEIGHT - 12}
                        stroke={colors.gridLine}
                        strokeWidth={1}
                        strokeDasharray="3,4"
                      />
                      <Line
                        x1={12}
                        y1={SVG_HEIGHT / 2}
                        x2={SVG_WIDTH - 12}
                        y2={SVG_HEIGHT / 2}
                        stroke={colors.gridLine}
                        strokeWidth={1}
                        strokeDasharray="3,4"
                      />

                      {/* Quadrant Labels */}
                      <SvgText x={14} y={20} fill={colors.textMuted} fontSize={9.5} fontWeight="600">
                        CỔ PHIẾU & CRYPTO
                      </SvgText>
                      <SvgText
                        x={SVG_WIDTH - 14}
                        y={20}
                        textAnchor="end"
                        fill={colors.textMuted}
                        fontSize={9.5}
                        fontWeight="600"
                      >
                        KINH TẾ VĨ MÔ
                      </SvgText>
                      <SvgText
                        x={14}
                        y={SVG_HEIGHT - 10}
                        fill={colors.textMuted}
                        fontSize={9.5}
                        fontWeight="600"
                      >
                        CÔNG NGHỆ
                      </SvgText>
                      <SvgText
                        x={SVG_WIDTH - 14}
                        y={SVG_HEIGHT - 10}
                        textAnchor="end"
                        fill={colors.textMuted}
                        fontSize={9.5}
                        fontWeight="600"
                      >
                        KHOA HỌC / STEM
                      </SvgText>

                      {/* Monochrome Edges */}
                      {activeEdges.map((edge) => {
                        const src = posMap.get(edge.sourceId);
                        const tgt = posMap.get(edge.targetId);
                        if (!src || !tgt) return null;
                        const isRelatedToSelection =
                          !selectedNode ||
                          edge.sourceId === selectedNode.id ||
                          edge.targetId === selectedNode.id;
                        const baseOpacity = 0.14 + (Math.min(10, edge.strength) / 10) * 0.44;
                        const strokeOpacity = selectedNode
                          ? isRelatedToSelection
                            ? Math.min(0.88, baseOpacity + 0.3)
                            : 0.06
                          : baseOpacity;
                        const strokeWidth = isRelatedToSelection && selectedNode ? 1.6 : 1;

                        return (
                          <Line
                            key={edge.id}
                            x1={src.x}
                            y1={src.y}
                            x2={tgt.x}
                            y2={tgt.y}
                            stroke={colors.edgeStroke}
                            strokeOpacity={strokeOpacity}
                            strokeWidth={strokeWidth}
                          />
                        );
                      })}

                      {/* Interactive Nodes */}
                      {positionedNodes.map(({ node, x, y, r }) => {
                        const isSelected = selectedNode?.id === node.id;
                        const isHighlighted = !selectedNode || highlightedNodeIds.has(node.id);
                        const nodeOpacity = isHighlighted ? 1 : 0.28;
                        const fill = isSelected
                          ? colors.nodeFillSelected
                          : node.pinned
                          ? colors.nodeFillPinned
                          : colors.nodeFill;
                        const stroke =
                          isSelected || node.pinned
                            ? colors.nodeStrokeStrong
                            : colors.nodeStroke;
                        const shortLabel =
                          node.label.length > 15 ? `${node.label.slice(0, 14)}…` : node.label;

                        return (
                          <G
                            key={node.id}
                            opacity={nodeOpacity}
                            onPress={() => setSelectedNodeId(node.id)}
                          >
                            {/* Crisp double outer ring for pinned nodes */}
                            {node.pinned && (
                              <Circle
                                cx={x}
                                cy={y}
                                r={r + 4.5}
                                fill="none"
                                stroke={colors.nodeStrokeStrong}
                                strokeWidth={isSelected ? 1.6 : 1}
                                strokeOpacity={isSelected ? 0.95 : 0.55}
                              />
                            )}
                            <Circle
                              cx={x}
                              cy={y}
                              r={r}
                              fill={fill}
                              stroke={stroke}
                              strokeWidth={isSelected ? 2 : 1.2}
                            />
                            <SvgText
                              x={x}
                              y={y + r + 13}
                              textAnchor="middle"
                              fill={colors.textPrimary}
                              fontSize={isSelected ? 10.5 : 9.5}
                              fontWeight={isSelected || node.pinned ? '700' : '500'}
                            >
                              {shortLabel}
                            </SvgText>
                          </G>
                        );
                      })}
                    </Svg>
                  </View>

                  {/* Node Detail Bar */}
                  {selectedNode && (
                    <View
                      style={[
                        styles.detailCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <View style={styles.detailTopRow}>
                        <View style={styles.detailTitleGroup}>
                          <Text style={[styles.detailLabel, { color: colors.textPrimary }]}>
                            {selectedNode.label}
                          </Text>
                          <View
                            style={[
                              styles.typePill,
                              { borderColor: colors.border, backgroundColor: colors.modalBg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.typePillText,
                                { color: colors.textSecondary, fontFamily: colors.monoFont },
                              ]}
                            >
                              {GROUP_BADGE_LABELS[selectedNode.type]}
                            </Text>
                          </View>
                          <Text style={[styles.detailMeta, { color: colors.textMuted }]}>
                            {`${selectedNode.mentions} lần nhắc • Điểm ${selectedNode.weight}/100`}
                          </Text>
                        </View>

                        <View style={styles.detailActionsRow}>
                          <Pressable
                            onPress={() => handleTogglePin(selectedNode.id)}
                            style={({ hovered }: any) => [
                              styles.ghostBtn,
                              {
                                borderColor: colors.border,
                                backgroundColor: hovered ? colors.hoverBg : colors.modalBg,
                              },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            {selectedNode.pinned ? (
                              <PinOff size={13} color={colors.textPrimary} />
                            ) : (
                              <Pin size={13} color={colors.textPrimary} />
                            )}
                            <Text style={[styles.ghostBtnText, { color: colors.textPrimary }]}>
                              {selectedNode.pinned ? 'Bỏ ghim' : 'Ghim'}
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => handleDeleteNode(selectedNode.id)}
                            style={({ hovered }: any) => [
                              styles.ghostBtn,
                              {
                                borderColor: colors.border,
                                backgroundColor: hovered ? colors.hoverBg : colors.modalBg,
                              },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            <Trash2 size={13} color={colors.danger} />
                            <Text style={[styles.ghostBtnText, { color: colors.danger }]}>Xóa</Text>
                          </Pressable>
                        </View>
                      </View>

                      {/* 1-Hop Direct Links */}
                      {selectedNeighbors.length > 0 ? (
                        <View style={styles.neighborsRow}>
                          <Text style={[styles.neighborsTitle, { color: colors.textMuted }]}>
                            Liên kết trực tiếp:
                          </Text>
                          <View style={styles.neighborChipsWrap}>
                            {selectedNeighbors.slice(0, 6).map(({ node: nb, edge }) => (
                              <Pressable
                                key={edge.id}
                                onPress={() => setSelectedNodeId(nb.id)}
                                style={({ hovered }: any) => [
                                  styles.neighborChip,
                                  {
                                    borderColor: colors.border,
                                    backgroundColor: hovered ? colors.hoverBg : colors.modalBg,
                                  },
                                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                                ]}
                              >
                                <Text style={[styles.neighborChipText, { color: colors.textPrimary }]}>
                                  {`${nb.label}`}
                                </Text>
                                <Text style={[styles.neighborRelText, { color: colors.textMuted }]}>
                                  {`• ${RELATION_LABELS[edge.relation] || edge.relation}`}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      ) : (
                        <Text style={[styles.detailMeta, { color: colors.textMuted }]}>
                          Chưa có liên kết trực tiếp — các cuộc trò chuyện tiếp theo sẽ tự động nối cạnh.
                        </Text>
                      )}

                      {onAskFromKnowledgeGraph && (
                        <Pressable
                          onPress={() => handleAskForNode(selectedNode)}
                          style={({ hovered, pressed }: any) => [
                            styles.updateLiveBtn,
                            {
                              backgroundColor: colors.ctaBg,
                              opacity: pressed ? 0.8 : hovered ? 0.92 : 1,
                            },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text style={[styles.primaryCtaText, { color: colors.ctaText }]}>
                            Cập nhật tin & dữ liệu ↗
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>
              )
            ) : (
              /* TAB 2 — DANH MỤC THEO DÕI (TRACKED WATCHLIST) */
              <View style={styles.watchlistWrap}>
                {/* 1-line Quick Add Bar */}
                <View
                  style={[
                    styles.addBox,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.addInputRow}>
                    <TextInput
                      value={addInput}
                      onChangeText={setAddInput}
                      onSubmitEditing={handleAddNode}
                      placeholder="Nhập mã hoặc chủ đề (VD: FPT, Lãi suất Fed, C++)..."
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.addInput,
                        {
                          backgroundColor: colors.inputBg,
                          borderColor: colors.border,
                          color: colors.textPrimary,
                        },
                      ]}
                    />
                    <Pressable
                      onPress={handleAddNode}
                      style={({ hovered, pressed }: any) => [
                        styles.addBtn,
                        {
                          backgroundColor: colors.ctaBg,
                          opacity: pressed ? 0.8 : hovered ? 0.92 : 1,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Plus size={14} color={colors.ctaText} />
                      <Text style={[styles.addBtnText, { color: colors.ctaText }]}>Theo dõi</Text>
                    </Pressable>
                  </View>

                  {/* Quick Group Selector */}
                  <View style={styles.addTypeRow}>
                    {(
                      [
                        { key: 'AUTO' as AddTypeOption, label: 'Tự nhận diện' },
                        { key: 'TICKER' as AddTypeOption, label: 'Mã CP/Crypto' },
                        { key: 'MACRO_ECONOMY' as AddTypeOption, label: 'Kinh tế' },
                        { key: 'TECH_DOMAIN' as AddTypeOption, label: 'Công nghệ' },
                        { key: 'SCIENCE_STEM' as AddTypeOption, label: 'Khoa học' },
                      ] as const
                    ).map((opt) => {
                      const active = addType === opt.key;
                      return (
                        <Pressable
                          key={opt.key}
                          onPress={() => setAddType(opt.key)}
                          style={[
                            styles.miniChip,
                            {
                              borderColor: active ? colors.nodeStrokeStrong : colors.border,
                              backgroundColor: active ? colors.modalBg : 'transparent',
                            },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniChipText,
                              {
                                color: active ? colors.textPrimary : colors.textMuted,
                                fontWeight: active ? '600' : '500',
                              },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Filter Chips */}
                <View style={styles.filterRow}>
                  {(
                    [
                      { key: 'ALL' as FilterType, label: 'Tất cả' },
                      { key: 'TICKER' as FilterType, label: GROUP_SHORT_LABELS.TICKER },
                      { key: 'MACRO_ECONOMY' as FilterType, label: GROUP_SHORT_LABELS.MACRO_ECONOMY },
                      { key: 'TECH_DOMAIN' as FilterType, label: GROUP_SHORT_LABELS.TECH_DOMAIN },
                      { key: 'SCIENCE_STEM' as FilterType, label: GROUP_SHORT_LABELS.SCIENCE_STEM },
                    ] as const
                  ).map((f) => {
                    const isActive = filterType === f.key;
                    return (
                      <Pressable
                        key={f.key}
                        onPress={() => setFilterType(f.key)}
                        style={({ hovered }: any) => [
                          styles.filterChip,
                          {
                            backgroundColor: isActive
                              ? colors.ctaBg
                              : hovered
                              ? colors.hoverBg
                              : colors.surface,
                            borderColor: isActive ? colors.ctaBg : colors.border,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            { color: isActive ? colors.ctaText : colors.textSecondary },
                          ]}
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Watchlist Items */}
                {filteredWatchlist.length === 0 ? (
                  <View
                    style={[
                      styles.emptySmall,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>
                      Chưa có mục nào trong bộ lọc này.
                    </Text>
                    {activeNodes.length === 0 && (
                      <Pressable
                        onPress={handleLoadStarterGraph}
                        style={[styles.ghostBtn, { borderColor: colors.border, backgroundColor: colors.modalBg }]}
                      >
                        <Text style={[styles.ghostBtnText, { color: colors.textPrimary }]}>
                          + Nạp bộ mẫu khởi đầu
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ) : (
                  <View style={styles.listStack}>
                    {filteredWatchlist.map((node) => (
                      <View
                        key={node.id}
                        style={[
                          styles.listItem,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <Pressable
                          onPress={() => {
                            setSelectedNodeId(node.id);
                            setActiveTab('graph');
                          }}
                          style={styles.listItemMain}
                        >
                          <View style={styles.listItemTop}>
                            <Text style={[styles.listItemLabel, { color: colors.textPrimary }]}>
                              {node.label}
                            </Text>
                            <View
                              style={[
                                styles.typePill,
                                { borderColor: colors.border, backgroundColor: colors.modalBg },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.typePillText,
                                  { color: colors.textSecondary, fontFamily: colors.monoFont },
                                ]}
                              >
                                {GROUP_BADGE_LABELS[node.type]}
                              </Text>
                            </View>
                            {node.pinned && (
                              <Text
                                style={[
                                  styles.pinnedTag,
                                  { color: colors.textPrimary, fontFamily: colors.monoFont },
                                ]}
                              >
                                ★ GHIM
                              </Text>
                            )}
                          </View>
                          <Text style={[styles.listItemMeta, { color: colors.textMuted }]} numberOfLines={1}>
                            {`${node.mentions} lần nhắc • Điểm ${node.weight}/100${
                              node.lastContext ? ` • ${node.lastContext}` : ''
                            }`}
                          </Text>
                        </Pressable>

                        <View style={styles.listItemActions}>
                          <Pressable
                            onPress={() => handleTogglePin(node.id)}
                            hitSlop={6}
                            accessibilityLabel={node.pinned ? 'Bỏ ghim' : 'Ghim'}
                            style={({ hovered }: any) => [
                              styles.iconActionBtn,
                              {
                                borderColor: colors.border,
                                backgroundColor: hovered ? colors.hoverBg : colors.modalBg,
                              },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            {node.pinned ? (
                              <PinOff size={13} color={colors.textPrimary} />
                            ) : (
                              <Pin size={13} color={colors.textSecondary} />
                            )}
                          </Pressable>

                          <Pressable
                            onPress={() => handleDeleteNode(node.id)}
                            hitSlop={6}
                            accessibilityLabel="Xóa"
                            style={({ hovered }: any) => [
                              styles.iconActionBtn,
                              {
                                borderColor: colors.border,
                                backgroundColor: hovered ? colors.hoverBg : colors.modalBg,
                              },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            <Trash2 size={13} color={colors.danger} />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </ScrollView>

          {/* Footer Action: Quét tin theo đồ thị ↗ */}
          {activeNodes.length > 0 && onAskFromKnowledgeGraph && (
            <View style={[styles.footer, { borderTopColor: colors.divider }]}>
              <Text style={[styles.footerHint, { color: colors.textMuted }]} numberOfLines={1}>
                Các mục ghim sẽ tự động đồng bộ lên Báo cáo Sáng & News Radar
              </Text>
              <Pressable
                onPress={handleScanNewsForGraph}
                style={({ hovered, pressed }: any) => [
                  styles.scanBtn,
                  {
                    backgroundColor: colors.ctaBg,
                    opacity: pressed ? 0.8 : hovered ? 0.92 : 1,
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Radio size={13} color={colors.ctaText} />
                <Text style={[styles.scanBtnText, { color: colors.ctaText }]}>
                  Quét tin theo đồ thị ↗
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlayWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalCard: {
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  headerIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleCol: {
    flexShrink: 1,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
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
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 13,
  },
  noticeBanner: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  noticeText: {
    fontSize: 12,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 18,
    gap: 14,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptySmall: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 460,
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    marginTop: 4,
  },
  primaryCtaText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  graphTabWrap: {
    gap: 12,
  },
  svgCanvasCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    paddingVertical: 4,
  },
  detailCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  detailTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  detailTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flexShrink: 1,
  },
  detailLabel: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  detailMeta: {
    fontSize: 12,
  },
  typePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  detailActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  ghostBtnText: {
    fontSize: 12,
    fontWeight: '500',
  },
  neighborsRow: {
    gap: 6,
  },
  neighborsTitle: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  neighborChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  neighborChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  neighborChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  neighborRelText: {
    fontSize: 11,
  },
  updateLiveBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 2,
  },
  watchlistWrap: {
    gap: 12,
  },
  addBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  addInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addInput: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    fontSize: 13,
  },
  addBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  addTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  miniChipText: {
    fontSize: 11,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  listStack: {
    gap: 8,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  listItemMain: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  listItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  listItemLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  pinnedTag: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  listItemMeta: {
    fontSize: 11.5,
  },
  listItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerHint: {
    fontSize: 11.5,
    flex: 1,
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  scanBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
