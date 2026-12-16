// components/PeriodicMoleculeModal.tsx — Tomorrow v4.32 (Day 36 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Periodic Table (118 IUPAC elements) & 2D/3D Molecule Viewer Modal (Cmd + K).
// Closes cleanly on Esc, supports Light & Dark Mode parity, and links seamlessly from Day 35 ChemistryResultCard.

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
  Search,
  ArrowUpRight,
  ArrowLeftRight,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { ensureKatexStylesLoaded } from '../services/mathLatexService';
import {
  filterElements,
  getAllElements,
  getElementByZ,
  type ElementCategory,
  type PeriodicElement,
} from '../services/periodicTableService';
import {
  LOCAL_3D_MOLECULES,
  PRESET_QUICK_CHIPS,
  parseSmilesTo2DGraph,
  resolveLocalMoleculePresetKey,
  type MoleculeStructure,
} from '../services/moleculeStructureService';
import type { MoleculeViewCompactMeta } from '../services/moleculeViewRouter';
import { ElementDetailCard } from './ElementDetailCard';
import { MoleculeViewerCard } from './MoleculeViewerCard';

export type PeriodicModalTab = 'ptable' | 'molecule';

export interface PeriodicMoleculeModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  initialTab?: PeriodicModalTab;
  initialMoleculeSeed?: MoleculeViewCompactMeta['moleculeSeed'];
  onSendToChat?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

type CategoryFilterId =
  | 'all'
  | 'alkali_metal'
  | 'transition_metal'
  | 'reactive_nonmetal'
  | 'halogen'
  | 'noble_gas'
  | 'f_block';

const CATEGORY_FILTERS: ReadonlyArray<{ id: CategoryFilterId; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'alkali_metal', label: 'Kim loại kiềm' },
  { id: 'transition_metal', label: 'Chuyển tiếp' },
  { id: 'reactive_nonmetal', label: 'Phi kim' },
  { id: 'halogen', label: 'Halogen' },
  { id: 'noble_gas', label: 'Khí hiếm' },
  { id: 'f_block', label: 'Lanthanide/Actinide' },
];

function getCategoryAccentDot(cat: ElementCategory, isDark: boolean): string {
  switch (cat) {
    case 'alkali_metal':
      return isDark ? '#F59E0B' : '#D97706';
    case 'alkaline_earth':
      return isDark ? '#EAB308' : '#CA8A04';
    case 'transition_metal':
      return isDark ? '#A1A1AA' : '#52525B';
    case 'post_transition':
      return isDark ? '#71717A' : '#71717A';
    case 'metalloid':
      return isDark ? '#2DD4BF' : '#0D9488';
    case 'reactive_nonmetal':
      return isDark ? '#38BDF8' : '#0284C7';
    case 'halogen':
      return isDark ? '#34D399' : '#059669';
    case 'noble_gas':
      return isDark ? '#A78BFA' : '#7C3AED';
    case 'lanthanide':
      return isDark ? '#F472B6' : '#DB2777';
    case 'actinide':
      return isDark ? '#FB7185' : '#E11D48';
  }
}

export const PeriodicMoleculeModal: React.FC<PeriodicMoleculeModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  initialTab = 'ptable',
  initialMoleculeSeed,
  onSendToChat,
}) => {
  const isDark = themeMode === 'dark';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const surfaceBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const pillBg = isDark ? '#242429' : '#EBEBED';
  const activePillBg = isDark ? '#F4F4F5' : '#111113';
  const activePillText = isDark ? '#111113' : '#FFFFFF';

  const [activeTab, setActiveTab] = useState<PeriodicModalTab>(initialTab);

  // Tab 1: Periodic Table state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterId>('all');
  const [selectedZ, setSelectedZ] = useState<number>(26); // Fe default
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [compareSecondZ, setCompareSecondZ] = useState<number | null>(null);

  // Tab 2: Molecule Viewer state
  const [molInput, setMolInput] = useState('caffeine');
  const [activeMolSeed, setActiveMolSeed] = useState<MoleculeViewCompactMeta['moleculeSeed']>({
    name: LOCAL_3D_MOLECULES.caffeine.name,
    formula: LOCAL_3D_MOLECULES.caffeine.formula,
    presetKey: 'caffeine',
    cid: LOCAL_3D_MOLECULES.caffeine.cid,
    smiles: LOCAL_3D_MOLECULES.caffeine.smiles,
    preferredMode: '3d',
  });
  const [activeMolStructure, setActiveMolStructure] = useState<MoleculeStructure | undefined>(
    LOCAL_3D_MOLECULES.caffeine
  );
  const [molInputError, setMolInputError] = useState<string | null>(null);

  // Sync external initial tab / seed when modal opens
  useEffect(() => {
    if (!visible) return;
    ensureKatexStylesLoaded();
    if (initialMoleculeSeed) {
      setActiveTab('molecule');
      setActiveMolSeed(initialMoleculeSeed);
      const preset = initialMoleculeSeed.presetKey
        ? LOCAL_3D_MOLECULES[initialMoleculeSeed.presetKey]
        : initialMoleculeSeed.name
          ? LOCAL_3D_MOLECULES[resolveLocalMoleculePresetKey(initialMoleculeSeed.name) || '']
          : undefined;
      setActiveMolStructure(preset);
      setMolInput(initialMoleculeSeed.name || initialMoleculeSeed.smiles || '');
      setMolInputError(null);
    } else {
      setActiveTab(initialTab);
    }
  }, [visible, initialTab, initialMoleculeSeed]);

  // Close cleanly on Esc (Web/macOS)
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

  const allElements = useMemo(() => getAllElements(), []);
  const gridMap = useMemo(() => {
    const m = new Map<string, PeriodicElement>();
    for (const el of allElements) {
      m.set(`${el.gridRow}:${el.gridCol}`, el);
    }
    return m;
  }, [allElements]);

  const matchedZSet = useMemo(() => {
    const filtered = filterElements({
      search: searchQuery,
      category: categoryFilter,
    });
    return new Set<number>(filtered.map((e) => e.Z));
  }, [searchQuery, categoryFilter]);

  const hasActiveFilter = Boolean(searchQuery.trim() || categoryFilter !== 'all');

  const handleElementPress = (el: PeriodicElement) => {
    if (compareMode) {
      if (el.Z === selectedZ) {
        setCompareMode(false);
        setCompareSecondZ(null);
      } else {
        setCompareSecondZ(el.Z);
      }
    } else {
      setSelectedZ(el.Z);
      setCompareSecondZ(null);
    }
  };

  const handleSelectPresetChip = (key: string) => {
    const st = LOCAL_3D_MOLECULES[key];
    if (!st) return;
    setMolInput(key);
    setMolInputError(null);
    setActiveMolStructure(st);
    setActiveMolSeed({
      name: st.name,
      formula: st.formula,
      presetKey: key,
      cid: st.cid,
      smiles: st.smiles,
      preferredMode: '3d',
    });
  };

  const handleLoadMoleculeInput = () => {
    const raw = molInput.trim();
    if (!raw) {
      setMolInputError('Vui lòng nhập tên chất hoặc chuỗi SMILES.');
      return;
    }
    setMolInputError(null);

    // 1. Check local 3D preset first (0ms)
    const presetKey = resolveLocalMoleculePresetKey(raw);
    if (presetKey) {
      handleSelectPresetChip(presetKey);
      return;
    }

    // 2. Detect explicit SMILES syntax (contains bond/ring/branch symbols & no spaces)
    const looksLikeSmiles =
      !/\s/.test(raw) &&
      (/[=#()\[\]@]/.test(raw) || /^[BCNOPSFbcnops1-9.\-+\\/=#()\[\]%]+$/.test(raw));
    if (looksLikeSmiles) {
      const parsed = parseSmilesTo2DGraph(raw);
      if (parsed.ok && parsed.structure) {
        setActiveMolStructure(parsed.structure);
        setActiveMolSeed({
          name: parsed.structure.name,
          formula: parsed.structure.formula,
          smiles: raw,
          preferredMode: '2d',
        });
        return;
      }
    }

    // 3. Otherwise let MoleculeViewerCard load 3D/2D via PubChem /api/proxy
    setActiveMolStructure(undefined);
    setActiveMolSeed({
      name: raw,
      preferredMode: '3d',
    });
  };

  const handleSendMoleculeToChat = () => {
    if (!onSendToChat || !activeMolSeed) return;
    const cmd = activeMolSeed.smiles && activeMolSeed.preferredMode === '2d' && !activeMolSeed.presetKey && !activeMolSeed.cid
      ? `/smiles ${activeMolSeed.smiles}`
      : `/mol ${activeMolSeed.presetKey || activeMolSeed.name}`;
    onClose();
    onSendToChat(cmd);
  };

  const selectedElement = getElementByZ(selectedZ);

  if (!visible) return null;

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
            styles.modalBox,
            {
              backgroundColor: modalBg,
              borderColor: borderCol,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerLeft}>
              <Atom size={16} color={textPrimary} />
              <Text style={[styles.headerTitle, { color: textPrimary }]} numberOfLines={1}>
                Bảng Tuần Hoàn 118 Nguyên Tố & Cấu Trúc Phân Tử 2D/3D
              </Text>
              <View style={[styles.zeroTokenBadge, { backgroundColor: pillBg, borderColor: subtleBorder }]}>
                <Text style={[styles.zeroTokenText, { color: textSecondary, fontFamily: MONO_FONT }]}>
                  0-token
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: surfaceBg, borderColor: subtleBorder },
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
              accessibilityLabel="Đóng"
            >
              <X size={15} color={textSecondary} />
            </Pressable>
          </View>

          {/* 2-Tab Switcher */}
          <View style={[styles.tabBar, { borderBottomColor: subtleBorder, backgroundColor: surfaceBg }]}>
            {(
              [
                { id: 'ptable' as const, label: 'Bảng Tuần Hoàn 118 Nguyên Tố' },
                { id: 'molecule' as const, label: 'Cấu Trúc Phân Tử 2D/3D (SMILES & PubChem)' },
              ]
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setActiveTab(t.id)}
                  style={[
                    styles.tabBtn,
                    active && {
                      backgroundColor: activePillBg,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { color: active ? activePillText : textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Body Content */}
          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {activeTab === 'ptable' ? (
              <View style={styles.sectionGap}>
                {/* Search + Filter Row */}
                <View style={styles.filterToolbar}>
                  <View style={[styles.searchBox, { backgroundColor: innerBg, borderColor: borderCol }]}>
                    <Search size={13} color={textMuted} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Tìm Fe, 26, Sắt, Vàng, Gold..."
                      placeholderTextColor={textMuted}
                      style={[styles.searchInput, { color: textPrimary }]}
                    />
                    {searchQuery ? (
                      <Pressable onPress={() => setSearchQuery('')} hitSlop={6}>
                        <X size={12} color={textMuted} />
                      </Pressable>
                    ) : null}
                  </View>

                  <Pressable
                    onPress={() => {
                      if (compareMode) {
                        setCompareMode(false);
                        setCompareSecondZ(null);
                      } else {
                        setCompareMode(true);
                        setCompareSecondZ(null);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.compareToggle,
                      {
                        backgroundColor: compareMode ? activePillBg : pillBg,
                        borderColor: subtleBorder,
                      },
                      pressed && { opacity: 0.75 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <ArrowLeftRight size={12} color={compareMode ? activePillText : textSecondary} />
                    <Text
                      style={[
                        styles.compareToggleText,
                        { color: compareMode ? activePillText : textPrimary },
                      ]}
                    >
                      {compareMode
                        ? compareSecondZ
                          ? 'Đang so sánh 2 nguyên tố'
                          : 'Chọn nguyên tố thứ 2...'
                        : 'So sánh liên kết (Δχ)'}
                    </Text>
                  </Pressable>
                </View>

                {/* Category Filter Chips */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {CATEGORY_FILTERS.map((f) => {
                    const active = categoryFilter === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => setCategoryFilter(f.id)}
                        style={[
                          styles.filterChip,
                          {
                            backgroundColor: active ? activePillBg : pillBg,
                            borderColor: subtleBorder,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            { color: active ? activePillText : textSecondary },
                          ]}
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* 18-Column × 7-Period + Lanthanide/Actinide IUPAC Grid */}
                <ScrollView horizontal showsHorizontalScrollIndicator>
                  <View style={[styles.gridWrap, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
                    {/* Main 7 Periods */}
                    {[1, 2, 3, 4, 5, 6, 7].map((row) => (
                      <View key={`p-row-${row}`} style={styles.gridRow}>
                        {Array.from({ length: 18 }, (_, i) => i + 1).map((col) => {
                          // Placeholder marker for 57-71 & 89-103 in col 3
                          if (row === 6 && col === 3) {
                            return (
                              <View
                                key={`cell-${row}-${col}`}
                                style={[styles.fBlockMarker, { borderColor: subtleBorder }]}
                              >
                                <Text style={[styles.fMarkerText, { color: textMuted, fontFamily: MONO_FONT }]}>
                                  57–71
                                </Text>
                              </View>
                            );
                          }
                          if (row === 7 && col === 3) {
                            return (
                              <View
                                key={`cell-${row}-${col}`}
                                style={[styles.fBlockMarker, { borderColor: subtleBorder }]}
                              >
                                <Text style={[styles.fMarkerText, { color: textMuted, fontFamily: MONO_FONT }]}>
                                  89–103
                                </Text>
                              </View>
                            );
                          }

                          const el = gridMap.get(`${row}:${col}`);
                          if (!el) {
                            return <View key={`empty-${row}-${col}`} style={styles.emptyCell} />;
                          }

                          const isSelected = el.Z === selectedZ || el.Z === compareSecondZ;
                          const isMatched = !hasActiveFilter || matchedZSet.has(el.Z);
                          const dotColor = getCategoryAccentDot(el.category, isDark);

                          return (
                            <Pressable
                              key={`el-${el.Z}`}
                              onPress={() => handleElementPress(el)}
                              style={[
                                styles.elCell,
                                {
                                  backgroundColor: isSelected ? activePillBg : surfaceBg,
                                  borderColor: isSelected ? activePillBg : subtleBorder,
                                  opacity: isMatched ? 1 : 0.22,
                                },
                                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                              ]}
                            >
                              <View style={styles.cellTop}>
                                <Text
                                  style={[
                                    styles.cellZ,
                                    {
                                      color: isSelected ? activePillText : textMuted,
                                      fontFamily: MONO_FONT,
                                    },
                                  ]}
                                >
                                  {el.Z}
                                </Text>
                                <View
                                  style={[
                                    styles.catDot,
                                    { backgroundColor: isSelected ? activePillText : dotColor },
                                  ]}
                                />
                              </View>
                              <Text
                                style={[
                                  styles.cellSym,
                                  { color: isSelected ? activePillText : textPrimary },
                                ]}
                              >
                                {el.symbol}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ))}

                    {/* Spacer before f-block */}
                    <View style={{ height: 8 }} />

                    {/* Row 8: Lanthanides (57–71) & Row 9: Actinides (89–103) */}
                    {[
                      { row: 8, label: 'La–Lu' },
                      { row: 9, label: 'Ac–Lr' },
                    ].map(({ row, label }) => (
                      <View key={`f-row-${row}`} style={styles.gridRow}>
                        <View style={styles.fRowLabelCell}>
                          <Text style={[styles.fMarkerText, { color: textMuted, fontFamily: MONO_FONT }]}>
                            {label}
                          </Text>
                        </View>
                        {Array.from({ length: 16 }, (_, i) => i + 3).map((col) => {
                          const el = gridMap.get(`${row}:${col}`);
                          if (!el) {
                            return <View key={`f-empty-${row}-${col}`} style={styles.emptyCell} />;
                          }
                          const isSelected = el.Z === selectedZ || el.Z === compareSecondZ;
                          const isMatched = !hasActiveFilter || matchedZSet.has(el.Z);
                          const dotColor = getCategoryAccentDot(el.category, isDark);

                          return (
                            <Pressable
                              key={`el-${el.Z}`}
                              onPress={() => handleElementPress(el)}
                              style={[
                                styles.elCell,
                                {
                                  backgroundColor: isSelected ? activePillBg : surfaceBg,
                                  borderColor: isSelected ? activePillBg : subtleBorder,
                                  opacity: isMatched ? 1 : 0.22,
                                },
                                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                              ]}
                            >
                              <View style={styles.cellTop}>
                                <Text
                                  style={[
                                    styles.cellZ,
                                    {
                                      color: isSelected ? activePillText : textMuted,
                                      fontFamily: MONO_FONT,
                                    },
                                  ]}
                                >
                                  {el.Z}
                                </Text>
                                <View
                                  style={[
                                    styles.catDot,
                                    { backgroundColor: isSelected ? activePillText : dotColor },
                                  ]}
                                />
                              </View>
                              <Text
                                style={[
                                  styles.cellSym,
                                  { color: isSelected ? activePillText : textPrimary },
                                ]}
                              >
                                {el.symbol}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </ScrollView>

                {/* Selected Element Detail or 2-Element Bond Comparison */}
                {compareMode && compareSecondZ !== null ? (
                  <ElementDetailCard
                    compareZ={[selectedZ, compareSecondZ]}
                    theme={theme}
                    inModal
                    onAskTomorrow={
                      onSendToChat
                        ? (prompt) => {
                            onClose();
                            onSendToChat(prompt);
                          }
                        : undefined
                    }
                  />
                ) : selectedElement ? (
                  <ElementDetailCard
                    element={selectedElement}
                    theme={theme}
                    inModal
                    onStartCompare={() => {
                      setCompareMode(true);
                      setCompareSecondZ(null);
                    }}
                    onAskTomorrow={
                      onSendToChat
                        ? (prompt) => {
                            onClose();
                            onSendToChat(prompt);
                          }
                        : undefined
                    }
                  />
                ) : null}
              </View>
            ) : (
              /* TAB 2: 2D/3D MOLECULE VIEWER (SMILES & PUBCHEM) */
              <View style={styles.sectionGap}>
                {/* 6 Instant 0ms Preset Chips */}
                <View style={styles.chipRow}>
                  {PRESET_QUICK_CHIPS.map((chip) => {
                    const active = activeMolSeed?.presetKey === chip.key;
                    return (
                      <Pressable
                        key={chip.key}
                        onPress={() => handleSelectPresetChip(chip.key)}
                        style={[
                          styles.filterChip,
                          {
                            backgroundColor: active ? activePillBg : pillBg,
                            borderColor: subtleBorder,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            { color: active ? activePillText : textPrimary },
                          ]}
                        >
                          {chip.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Compound Name or SMILES Input Bar */}
                <View style={styles.molSearchRow}>
                  <View style={[styles.searchBox, { flex: 1, backgroundColor: innerBg, borderColor: borderCol }]}>
                    <Search size={13} color={textMuted} />
                    <TextInput
                      value={molInput}
                      onChangeText={setMolInput}
                      onSubmitEditing={handleLoadMoleculeInput}
                      placeholder="Tên hợp chất (glucose, dopamine, paracetamol) hoặc SMILES (CC(=O)O, c1ccccc1O)..."
                      placeholderTextColor={textMuted}
                      style={[styles.searchInput, { color: textPrimary }]}
                    />
                  </View>

                  <Pressable
                    onPress={handleLoadMoleculeInput}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      { backgroundColor: activePillBg },
                      pressed && { opacity: 0.8 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: activePillText }]}>
                      Hiển thị
                    </Text>
                  </Pressable>
                </View>

                {molInputError ? (
                  <Text style={[styles.errorText, { color: '#EF4444' }]}>{molInputError}</Text>
                ) : null}

                {/* Interactive Molecule Viewer Card */}
                <MoleculeViewerCard
                  seed={activeMolSeed}
                  structure={activeMolStructure}
                  theme={theme}
                  inModal
                />

                {/* Send to Chat Button */}
                {onSendToChat ? (
                  <View style={styles.footerActions}>
                    <Pressable
                      onPress={handleSendMoleculeToChat}
                      style={({ pressed }) => [
                        styles.sendChatBtn,
                        { backgroundColor: pillBg, borderColor: borderCol },
                        pressed && { opacity: 0.75 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.sendChatText, { color: textPrimary }]}>
                        Gửi vào khung chat
                      </Text>
                      <ArrowUpRight size={13} color={textPrimary} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>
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
  modalBox: {
    width: '100%',
    maxWidth: 880,
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  zeroTokenBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
  },
  zeroTokenText: {
    fontSize: 10,
    fontWeight: '600',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    padding: 6,
    gap: 6,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  scrollBody: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 12,
  },
  sectionGap: {
    gap: 10,
  },
  filterToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  searchBox: {
    flex: 1,
    minWidth: 200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  compareToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
  },
  compareToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  gridWrap: {
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'center',
  },
  elCell: {
    width: 42,
    height: 42,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 3,
    justifyContent: 'space-between',
  },
  emptyCell: {
    width: 42,
    height: 42,
  },
  fBlockMarker: {
    width: 42,
    height: 42,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fRowLabelCell: {
    width: 87, // spans cols 1..2 + gap
    height: 42,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 6,
  },
  fMarkerText: {
    fontSize: 9.5,
    fontWeight: '600',
  },
  cellTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cellZ: {
    fontSize: 8.5,
    fontWeight: '600',
  },
  catDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  cellSym: {
    fontSize: 13.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  molSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  errorText: {
    fontSize: 12,
  },
  footerActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 2,
  },
  sendChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  sendChatText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
