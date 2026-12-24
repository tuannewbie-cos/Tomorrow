// components/LabFormulaNotebookModal.tsx — Tomorrow v4.40 (Day 44 — Phase 3 STEM Lab)
// Ember Monochrome 3-Tab Offline STEM Formula Cheatsheet & SM-2 Flashcards Modal.
// Opened exclusively via Cmd+K (no Header/Welcome/PromptBox clutter). Esc closes cleanly.

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  Search,
  Copy,
  Check,
  Pin,
  Trash2,
  ArrowUpRight,
  Download,
  RotateCcw,
  Plus,
  BookMarked,
  Layers,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import { copyToClipboard } from './RichMarkdownView';
import {
  LAB_DOMAINS,
  LAB_DOMAIN_META,
  applyFlashcardReviewToVault,
  deleteCustomLabFormula,
  exportLabCheatsheetMarkdown,
  getAllLabFormulaEntries,
  getDueFlashcards,
  getLabVaultStats,
  searchLabCheatsheet,
  togglePinLabFormula,
  upsertLabFormulaEntry,
  type LabFormulaDomain,
  type LabFormulaVaultState,
  type SrsRating,
} from '../services/labFormulaNotebookService';
import type { LabNotebookModalSeed } from './LabCheatsheetCard';

export interface LabFormulaNotebookModalProps {
  visible: boolean;
  onClose: () => void;
  vault: LabFormulaVaultState;
  onUpdateVault: (nextVault: LabFormulaVaultState) => void;
  onInsertFormulaToChat?: (promptText: string) => void;
  initialSeed?: LabNotebookModalSeed | null;
  theme?: ThemeColors;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

export const LabFormulaNotebookModal: React.FC<LabFormulaNotebookModalProps> = ({
  visible,
  onClose,
  vault,
  onUpdateVault,
  onInsertFormulaToChat,
  initialSeed,
  theme = DARK_THEME,
}) => {
  const isDark = theme.mode === 'dark';
  const cardBg = isDark ? '#141416' : '#FFFFFF';
  const surfaceBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const pillBg = isDark ? '#242429' : '#EBEBED';
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeText = isDark ? '#111113' : '#FFFFFF';

  const [activeTab, setActiveTab] = useState<'cheatsheet' | 'flashcards' | 'add'>('cheatsheet');
  const [domainFilter, setDomainFilter] = useState<LabFormulaDomain | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportedMd, setExportedMd] = useState(false);

  // Flashcards SM-2 state
  const [flashDomain, setFlashDomain] = useState<LabFormulaDomain | 'all'>('all');
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewAllMode, setReviewAllMode] = useState(false);
  const [reviewAllIndex, setReviewAllIndex] = useState(0);
  const [sessionReviewed, setSessionReviewed] = useState(0);

  // Tab 3: Quick Add Form state
  const [newDomain, setNewDomain] = useState<LabFormulaDomain>('physics_mech');
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<'latex' | 'code' | 'text'>('latex');
  const [newFormula, setNewFormula] = useState('');
  const [newVariables, setNewVariables] = useState('');
  const [newNote, setNewNote] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Sync seed when modal opens
  useEffect(() => {
    if (!visible) return;
    if (initialSeed?.tab) setActiveTab(initialSeed.tab);
    else setActiveTab('cheatsheet');
    if (initialSeed?.domain) {
      setDomainFilter(initialSeed.domain);
      setFlashDomain(initialSeed.domain);
    } else {
      setDomainFilter('all');
      setFlashDomain('all');
    }
    setSearchQuery(initialSeed?.query || '');
    setIsFlipped(false);
    setReviewAllMode(false);
    setReviewAllIndex(0);
    setSessionReviewed(0);
    setSaveFeedback(null);
  }, [visible, initialSeed]);

  const allEntries = useMemo(() => getAllLabFormulaEntries(vault), [vault]);
  const stats = useMemo(() => getLabVaultStats(allEntries), [allEntries]);

  const filteredEntries = useMemo(
    () => searchLabCheatsheet(allEntries, searchQuery, domainFilter, onlyCustom, onlyPinned),
    [allEntries, searchQuery, domainFilter, onlyCustom, onlyPinned]
  );

  const dueQueue = useMemo(
    () => getDueFlashcards(allEntries, flashDomain),
    [allEntries, flashDomain]
  );

  const allDomainCards = useMemo(
    () => searchLabCheatsheet(allEntries, '', flashDomain),
    [allEntries, flashDomain]
  );

  const activeFlashcard = useMemo(() => {
    if (reviewAllMode) {
      if (allDomainCards.length === 0) return null;
      return allDomainCards[reviewAllIndex % allDomainCards.length] || null;
    }
    return dueQueue[0] || null;
  }, [reviewAllMode, allDomainCards, reviewAllIndex, dueQueue]);

  const handleRateCurrentCard = useCallback(
    (rating: SrsRating) => {
      if (!activeFlashcard) return;
      const { vault: nextVault } = applyFlashcardReviewToVault(vault, activeFlashcard.id, rating);
      onUpdateVault(nextVault);
      setIsFlipped(false);
      setSessionReviewed((c) => c + 1);
      if (reviewAllMode) {
        setReviewAllIndex((idx) => idx + 1);
      }
    },
    [activeFlashcard, vault, onUpdateVault, reviewAllMode]
  );

  // Keyboard shortcuts on Web: Esc to close; Space to reveal & 1/2/3/4 to rate in Flashcards tab
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (activeTab !== 'flashcards' || !activeFlashcard) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (isFlipped && e.key === '1') {
        e.preventDefault();
        handleRateCurrentCard('again');
      } else if (isFlipped && e.key === '2') {
        e.preventDefault();
        handleRateCurrentCard('hard');
      } else if (isFlipped && e.key === '3') {
        e.preventDefault();
        handleRateCurrentCard('good');
      } else if (isFlipped && e.key === '4') {
        e.preventDefault();
        handleRateCurrentCard('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, activeTab, activeFlashcard, isFlipped, handleRateCurrentCard, onClose]);

  const handleCopyEntry = async (id: string, formula: string) => {
    const ok = await copyToClipboard(formula);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    }
  };

  const handleExportMarkdown = async () => {
    const md = exportLabCheatsheetMarkdown(
      filteredEntries,
      domainFilter === 'all'
        ? 'Sổ tay Công thức STEM — Tomorrow Lab'
        : `Cheatsheet ${LAB_DOMAIN_META[domainFilter].label} — Tomorrow Lab`
    );
    const ok = await copyToClipboard(md);
    if (ok) {
      setExportedMd(true);
      setTimeout(() => setExportedMd(false), 1800);
    }
  };

  const handleTogglePin = (entryId: string) => {
    const nextVault = togglePinLabFormula(vault, entryId);
    onUpdateVault(nextVault);
  };

  const handleDeleteCustom = (entryId: string) => {
    const nextVault = deleteCustomLabFormula(vault, entryId);
    onUpdateVault(nextVault);
  };

  const handleSendToChat = (entryTitle: string, formula: string, kind: 'latex' | 'code' | 'text') => {
    if (!onInsertFormulaToChat) return;
    const formatted =
      kind === 'latex'
        ? `Giải thích sâu và cho ví dụ áp dụng công thức **${entryTitle}**:\n$$${formula}$$`
        : `Giải thích chi tiết và cho ví dụ áp dụng **${entryTitle}**:\n\`\`\`\n${formula}\n\`\`\``;
    onClose();
    onInsertFormulaToChat(formatted);
  };

  const handleSaveNewFormula = () => {
    const cleanTitle = newTitle.trim();
    const cleanFormula = newFormula.trim();
    if (!cleanTitle || !cleanFormula) {
      setSaveFeedback('Vui lòng nhập đầy đủ Tiêu đề và Công thức.');
      return;
    }
    const { status, vault: nextVault } = upsertLabFormulaEntry(vault, {
      domain: newDomain,
      title: cleanTitle,
      formula: cleanFormula,
      formulaKind: newKind,
      variables: newVariables.trim() || undefined,
      note: newNote.trim() || undefined,
      tags: [LAB_DOMAIN_META[newDomain].shortLabel.toLowerCase(), 'custom'],
      sourceLabel: 'Manual',
    });
    onUpdateVault(nextVault);
    setSaveFeedback(
      status === 'created'
        ? '✓ Đã lưu công thức mới vào Sổ tay Lab!'
        : '✓ Đã cập nhật công thức sẵn có (khử trùng lặp).'
    );
    setNewTitle('');
    setNewFormula('');
    setNewVariables('');
    setNewNote('');
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.modalShell,
            { backgroundColor: cardBg, borderColor: borderCol },
            Platform.OS === 'web' &&
              ({
                boxShadow: isDark
                  ? '0 24px 64px rgba(0, 0, 0, 0.72)'
                  : '0 20px 52px rgba(15, 23, 42, 0.18)',
              } as any),
          ]}
        >
          {/* Modal Header */}
          <View style={[styles.modalHeader, { borderBottomColor: subtleBorder }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              <BookMarked size={17} color={textPrimary} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.modalTitle, { color: textPrimary }]} numberOfLines={1}>
                  Sổ tay Công thức STEM & Flashcards
                </Text>
                <Text style={[styles.modalSub, { color: textMuted }]} numberOfLines={1}>
                  {`${stats.total} công thức (${stats.customCount} cá nhân • ${stats.builtinCount} cốt lõi) • Cần ôn: ${stats.dueCount} • Ngoại tuyến 0-token`}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: surfaceBg, borderColor: subtleBorder, opacity: pressed ? 0.7 : 1 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={16} color={textSecondary} />
            </Pressable>
          </View>

          {/* 3 Main Tabs */}
          <View style={[styles.tabRow, { borderBottomColor: subtleBorder }]}>
            {(
              [
                { id: 'cheatsheet', label: `Cheatsheet (${stats.total})` },
                { id: 'flashcards', label: `Ôn Flashcards (${stats.dueCount})` },
                { id: 'add', label: '+ Thêm công thức' },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    setActiveTab(t.id);
                    setIsFlipped(false);
                  }}
                  style={[
                    styles.tabBtn,
                    {
                      backgroundColor: active ? activeBg : 'transparent',
                      borderColor: active ? activeBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.tabBtnText,
                      { color: active ? activeText : textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* ==================== TAB 1: CHEATSHEET NGOẠI TUYẾN ==================== */}
          {activeTab === 'cheatsheet' ? (
            <View style={styles.tabBody}>
              {/* Search & Export Toolbar */}
              <View style={styles.toolbarRow}>
                <View style={[styles.searchBox, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                  <Search size={14} color={textMuted} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Tìm công thức (hỗ trợ tiếng Việt không dấu: nem xien, rc, hardy...)"
                    placeholderTextColor={textMuted}
                    style={[
                      styles.searchInput,
                      { color: textPrimary },
                      Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                    ]}
                  />
                  {searchQuery ? (
                    <Pressable onPress={() => setSearchQuery('')} hitSlop={6}>
                      <X size={13} color={textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                <Pressable
                  onPress={handleExportMarkdown}
                  style={({ pressed }) => [
                    styles.exportBtn,
                    { backgroundColor: surfaceBg, borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  {exportedMd ? (
                    <Check size={13} color={textPrimary} />
                  ) : (
                    <Download size={13} color={textSecondary} />
                  )}
                  <Text style={[styles.exportBtnText, { color: exportedMd ? textPrimary : textSecondary }]}>
                    {exportedMd ? 'Đã copy MD' : 'Xuất Markdown'}
                  </Text>
                </Pressable>
              </View>

              {/* Domain + Quick Filter Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterPillsRow}
              >
                <Pressable
                  onPress={() => setDomainFilter('all')}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: domainFilter === 'all' ? activeBg : surfaceBg,
                      borderColor: domainFilter === 'all' ? activeBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      { color: domainFilter === 'all' ? activeText : textSecondary },
                    ]}
                  >
                    Tất cả
                  </Text>
                </Pressable>

                {LAB_DOMAINS.map((d) => {
                  const active = domainFilter === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setDomainFilter(d)}
                      style={[
                        styles.filterPill,
                        {
                          backgroundColor: active ? activeBg : surfaceBg,
                          borderColor: active ? activeBg : subtleBorder,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: active ? activeText : textSecondary },
                        ]}
                      >
                        {LAB_DOMAIN_META[d].shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}

                <View style={[styles.pillDivider, { backgroundColor: subtleBorder }]} />

                <Pressable
                  onPress={() => setOnlyCustom((v) => !v)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: onlyCustom ? activeBg : surfaceBg,
                      borderColor: onlyCustom ? activeBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.filterPillText, { color: onlyCustom ? activeText : textSecondary }]}>
                    Của tôi ({stats.customCount})
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setOnlyPinned((v) => !v)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: onlyPinned ? activeBg : surfaceBg,
                      borderColor: onlyPinned ? activeBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.filterPillText, { color: onlyPinned ? activeText : textSecondary }]}>
                    Đã ghim
                  </Text>
                </Pressable>
              </ScrollView>

              {/* Formula List */}
              <ScrollView style={styles.listScroll} contentContainerStyle={{ gap: 10, paddingBottom: 18 }}>
                {filteredEntries.length === 0 ? (
                  <View style={[styles.emptyBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                    <Text style={[styles.emptyTitle, { color: textPrimary }]}>
                      Không có công thức phù hợp bộ lọc hiện tại
                    </Text>
                    <Text style={[styles.emptySub, { color: textMuted }]}>
                      Thử xóa từ khóa tìm kiếm hoặc chuyển sang tab "+ Thêm công thức" để lưu công thức mới.
                    </Text>
                  </View>
                ) : (
                  filteredEntries.map((entry) => {
                    const isCopied = copiedId === entry.id;
                    return (
                      <View
                        key={entry.id}
                        style={[styles.formulaCard, { backgroundColor: surfaceBg, borderColor: borderCol }]}
                      >
                        <View style={styles.formulaCardHeader}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                            <View style={[styles.badge, { backgroundColor: pillBg }]}>
                              <Text style={[styles.badgeText, { color: textSecondary }]}>
                                {LAB_DOMAIN_META[entry.domain].shortLabel}
                              </Text>
                            </View>
                            <Text style={[styles.entryTitle, { color: textPrimary }]} numberOfLines={2}>
                              {entry.title}
                            </Text>
                            {!entry.isBuiltin ? (
                              <View style={[styles.badge, { backgroundColor: pillBg }]}>
                                <Text style={[styles.badgeText, { color: textPrimary }]}>Của tôi</Text>
                              </View>
                            ) : null}
                          </View>

                          <View style={styles.entryActions}>
                            <Pressable
                              onPress={() => handleCopyEntry(entry.id, entry.formula)}
                              style={[styles.iconBtn, { backgroundColor: innerBg, borderColor: subtleBorder }]}
                            >
                              {isCopied ? (
                                <Check size={12} color={textPrimary} />
                              ) : (
                                <Copy size={12} color={textSecondary} />
                              )}
                              <Text style={[styles.iconBtnText, { color: isCopied ? textPrimary : textSecondary }]}>
                                {isCopied ? 'Đã chép' : 'Copy TeX'}
                              </Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleTogglePin(entry.id)}
                              style={[
                                styles.iconBtn,
                                {
                                  backgroundColor: entry.pinned ? activeBg : innerBg,
                                  borderColor: entry.pinned ? activeBg : subtleBorder,
                                },
                              ]}
                            >
                              <Pin size={12} color={entry.pinned ? activeText : textSecondary} />
                              <Text
                                style={[
                                  styles.iconBtnText,
                                  { color: entry.pinned ? activeText : textSecondary },
                                ]}
                              >
                                {entry.pinned ? 'Đã ghim' : 'Ghim'}
                              </Text>
                            </Pressable>

                            {!entry.isBuiltin ? (
                              <Pressable
                                onPress={() => handleDeleteCustom(entry.id)}
                                style={[styles.iconBtn, { backgroundColor: innerBg, borderColor: subtleBorder }]}
                              >
                                <Trash2 size={12} color={textMuted} />
                              </Pressable>
                            ) : null}

                            {onInsertFormulaToChat ? (
                              <Pressable
                                onPress={() =>
                                  handleSendToChat(entry.title, entry.formula, entry.formulaKind)
                                }
                                style={[styles.iconBtn, { backgroundColor: innerBg, borderColor: borderCol }]}
                              >
                                <Text style={[styles.iconBtnText, { color: textPrimary }]}>
                                  Đưa vào chat
                                </Text>
                                <ArrowUpRight size={12} color={textPrimary} />
                              </Pressable>
                            ) : null}
                          </View>
                        </View>

                        {entry.formulaKind === 'latex' ? (
                          <MathFormulaView
                            latex={entry.formula}
                            displayMode
                            theme={theme}
                            showCopyButton={false}
                          />
                        ) : (
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={[styles.codeBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}
                          >
                            <Text
                              style={[styles.codeText, { color: textPrimary, fontFamily: MONO_FONT }]}
                              selectable
                            >
                              {entry.formula}
                            </Text>
                          </ScrollView>
                        )}

                        {entry.variables ? (
                          <Text style={[styles.entryMeta, { color: textSecondary }]}>
                            Biến & SI: {entry.variables}
                          </Text>
                        ) : null}
                        {entry.note ? (
                          <Text style={[styles.entryNote, { color: textMuted }]}>
                            Mẹo nhớ: {entry.note}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </View>
          ) : null}

          {/* ==================== TAB 2: ÔN TẬP FLASHCARDS SM-2 ==================== */}
          {activeTab === 'flashcards' ? (
            <View style={styles.tabBody}>
              {/* Domain selector + Stats */}
              <View style={styles.flashTopBar}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterPillsRow}
                >
                  <Pressable
                    onPress={() => {
                      setFlashDomain('all');
                      setIsFlipped(false);
                      setReviewAllIndex(0);
                    }}
                    style={[
                      styles.filterPill,
                      {
                        backgroundColor: flashDomain === 'all' ? activeBg : surfaceBg,
                        borderColor: flashDomain === 'all' ? activeBg : subtleBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        { color: flashDomain === 'all' ? activeText : textSecondary },
                      ]}
                    >
                      Tất cả ({stats.dueCount})
                    </Text>
                  </Pressable>

                  {LAB_DOMAINS.map((d) => {
                    const active = flashDomain === d;
                    const domDue = stats.byDomain[d]?.due ?? 0;
                    return (
                      <Pressable
                        key={d}
                        onPress={() => {
                          setFlashDomain(d);
                          setIsFlipped(false);
                          setReviewAllIndex(0);
                        }}
                        style={[
                          styles.filterPill,
                          {
                            backgroundColor: active ? activeBg : surfaceBg,
                            borderColor: active ? activeBg : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            { color: active ? activeText : textSecondary },
                          ]}
                        >
                          {`${LAB_DOMAIN_META[d].shortLabel} (${domDue})`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.flashStatsRow}>
                  <Text style={[styles.flashStatText, { color: textSecondary }]}>
                    {`Cần ôn: ${dueQueue.length} • Đã thuộc: ${stats.masteredCount}${
                      sessionReviewed > 0 ? ` • Phiên này: ${sessionReviewed}` : ''
                    }`}
                  </Text>
                </View>
              </View>

              {/* Active Card or Completed State */}
              {activeFlashcard ? (
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 8 }}>
                  <View
                    style={[
                      styles.flashCardStage,
                      { backgroundColor: surfaceBg, borderColor: borderCol },
                    ]}
                  >
                    <View style={styles.flashStageTop}>
                      <View style={[styles.badge, { backgroundColor: pillBg }]}>
                        <Text style={[styles.badgeText, { color: textSecondary }]}>
                          {LAB_DOMAIN_META[activeFlashcard.domain].label}
                        </Text>
                      </View>
                      <Text style={[styles.srsMeta, { color: textMuted, fontFamily: MONO_FONT }]}>
                        {`Rep ${activeFlashcard.srs.repetitions} • EF ${activeFlashcard.srs.easeFactor.toFixed(2)} • ${
                          activeFlashcard.srs.intervalDays > 0
                            ? `${activeFlashcard.srs.intervalDays}d`
                            : 'Mới'
                        }`}
                      </Text>
                    </View>

                    {/* Front */}
                    <View style={styles.flashFrontBlock}>
                      <Text style={[styles.flashPromptLabel, { color: textMuted }]}>
                        HÃY NHỚ LẠI CÔNG THỨC
                      </Text>
                      <Text style={[styles.flashCardTitle, { color: textPrimary }]}>
                        {activeFlashcard.title}
                      </Text>
                      {activeFlashcard.tags.length > 0 ? (
                        <Text style={[styles.flashTagsLine, { color: textMuted }]}>
                          Gợi ý: {activeFlashcard.tags.slice(0, 4).join(' • ')}
                        </Text>
                      ) : null}
                    </View>

                    {/* Reveal / Back */}
                    {!isFlipped ? (
                      <View style={styles.flashRevealWrap}>
                        <Pressable
                          onPress={() => setIsFlipped(true)}
                          style={({ pressed }) => [
                            styles.primaryBtn,
                            { backgroundColor: activeBg, opacity: pressed ? 0.85 : 1 },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text style={[styles.primaryBtnText, { color: activeText }]}>
                            Hiện đáp án (Space)
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <View style={[styles.flashBackBlock, { borderTopColor: subtleBorder }]}>
                        {activeFlashcard.formulaKind === 'latex' ? (
                          <MathFormulaView
                            latex={activeFlashcard.formula}
                            displayMode
                            theme={theme}
                          />
                        ) : (
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={[styles.codeBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}
                          >
                            <Text
                              style={[styles.codeText, { color: textPrimary, fontFamily: MONO_FONT }]}
                              selectable
                            >
                              {activeFlashcard.formula}
                            </Text>
                          </ScrollView>
                        )}

                        {activeFlashcard.variables ? (
                          <Text style={[styles.entryMeta, { color: textSecondary }]}>
                            Biến & SI: {activeFlashcard.variables}
                          </Text>
                        ) : null}
                        {activeFlashcard.note ? (
                          <Text style={[styles.entryNote, { color: textMuted }]}>
                            Mẹo nhớ: {activeFlashcard.note}
                          </Text>
                        ) : null}

                        {/* 4 SM-2 Buttons with 1-4 shortcuts */}
                        <View style={styles.sm2ButtonsRow}>
                          {(
                            [
                              { id: 'again', key: '1', label: 'Quên • 10p' },
                              { id: 'hard', key: '2', label: 'Khó' },
                              { id: 'good', key: '3', label: 'Nhớ tốt' },
                              { id: 'easy', key: '4', label: 'Dễ' },
                            ] as Array<{ id: SrsRating; key: string; label: string }>
                          ).map((btn) => (
                            <Pressable
                              key={btn.id}
                              onPress={() => handleRateCurrentCard(btn.id)}
                              style={({ pressed }) => [
                                styles.sm2Btn,
                                {
                                  backgroundColor: btn.id === 'good' ? activeBg : innerBg,
                                  borderColor: btn.id === 'good' ? activeBg : borderCol,
                                  opacity: pressed ? 0.78 : 1,
                                },
                                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                              ]}
                            >
                              <Text
                                style={[
                                  styles.sm2BtnKey,
                                  {
                                    color: btn.id === 'good' ? activeText : textMuted,
                                    fontFamily: MONO_FONT,
                                  },
                                ]}
                              >
                                {btn.key}
                              </Text>
                              <Text
                                style={[
                                  styles.sm2BtnLabel,
                                  { color: btn.id === 'good' ? activeText : textPrimary },
                                ]}
                              >
                                {btn.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                </ScrollView>
              ) : (
                <View style={[styles.emptyBox, { backgroundColor: surfaceBg, borderColor: subtleBorder, marginTop: 24 }]}>
                  <Layers size={22} color={textPrimary} />
                  <Text style={[styles.emptyTitle, { color: textPrimary }]}>
                    Đã hoàn thành toàn bộ thẻ đến hạn!
                  </Text>
                  <Text style={[styles.emptySub, { color: textMuted }]}>
                    Tiến độ SM-2 đã được lưu cục bộ trong USER_MEMORY_PROFILE_V1. Bạn vẫn có thể ôn luyện lại toàn bộ bộ thẻ.
                  </Text>
                  <Pressable
                    onPress={() => {
                      setReviewAllMode(true);
                      setReviewAllIndex(0);
                      setIsFlipped(false);
                    }}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      { backgroundColor: activeBg, marginTop: 6, opacity: pressed ? 0.85 : 1 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <RotateCcw size={13} color={activeText} />
                    <Text style={[styles.primaryBtnText, { color: activeText }]}>
                      Ôn lại toàn bộ bộ thẻ ({allDomainCards.length})
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}

          {/* ==================== TAB 3: THÊM NHANH CÔNG THỨC / FLASHCARD ==================== */}
          {activeTab === 'add' ? (
            <ScrollView style={styles.tabBody} contentContainerStyle={{ gap: 10, paddingBottom: 20 }}>
              <Text style={[styles.fieldLabel, { color: textSecondary }]}>Chuyên mục STEM</Text>
              <View style={styles.domainGrid}>
                {LAB_DOMAINS.map((d) => {
                  const active = newDomain === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setNewDomain(d)}
                      style={[
                        styles.filterPill,
                        {
                          backgroundColor: active ? activeBg : surfaceBg,
                          borderColor: active ? activeBg : subtleBorder,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: active ? activeText : textSecondary },
                        ]}
                      >
                        {LAB_DOMAIN_META[d].label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.formRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>Tiêu đề công thức</Text>
                  <TextInput
                    value={newTitle}
                    onChangeText={setNewTitle}
                    placeholder="VD: Định luật Faraday cảm ứng điện từ"
                    placeholderTextColor={textMuted}
                    style={[
                      styles.textInput,
                      { backgroundColor: surfaceBg, borderColor: borderCol, color: textPrimary },
                      Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                    ]}
                  />
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>Định dạng</Text>
                  <View style={{ flexDirection: 'row', gap: 5 }}>
                    {(
                      [
                        { id: 'latex', label: 'LaTeX / \\ce' },
                        { id: 'code', label: 'Code' },
                        { id: 'text', label: 'Văn bản' },
                      ] as const
                    ).map((k) => (
                      <Pressable
                        key={k.id}
                        onPress={() => setNewKind(k.id)}
                        style={[
                          styles.kindPill,
                          {
                            backgroundColor: newKind === k.id ? activeBg : surfaceBg,
                            borderColor: newKind === k.id ? activeBg : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            { color: newKind === k.id ? activeText : textSecondary },
                          ]}
                        >
                          {k.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                Công thức (hỗ trợ LaTeX & \ce{'{...}'})
              </Text>
              <TextInput
                value={newFormula}
                onChangeText={setNewFormula}
                multiline
                numberOfLines={3}
                placeholder="VD: \mathcal{E} = -N\frac{d\Phi_B}{dt} hoặc \ce{2H2 + O2 -> 2H2O}"
                placeholderTextColor={textMuted}
                style={[
                  styles.textArea,
                  {
                    backgroundColor: surfaceBg,
                    borderColor: borderCol,
                    color: textPrimary,
                    fontFamily: MONO_FONT,
                  },
                  Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                ]}
              />

              {/* Real-time 0-token Preview */}
              {newFormula.trim().length > 0 ? (
                <View style={[styles.previewBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.previewCaption, { color: textMuted }]}>
                    XEM TRƯỚC THỜI GIAN THỰC (0-TOKEN)
                  </Text>
                  {newKind === 'latex' ? (
                    <MathFormulaView
                      latex={newFormula.trim()}
                      displayMode
                      theme={theme}
                      showCopyButton={false}
                    />
                  ) : (
                    <Text style={[styles.codeText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                      {newFormula}
                    </Text>
                  )}
                </View>
              ) : null}

              <Text style={[styles.fieldLabel, { color: textSecondary }]}>Biến số & Đơn vị SI (tùy chọn)</Text>
              <TextInput
                value={newVariables}
                onChangeText={setNewVariables}
                placeholder="VD: Φ_B: từ thông (Wb), N: số vòng dây, t: thời gian (s)"
                placeholderTextColor={textMuted}
                style={[
                  styles.textInput,
                  { backgroundColor: surfaceBg, borderColor: borderCol, color: textPrimary },
                  Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                ]}
              />

              <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                Ghi chú / Mặt sau Flashcard (tùy chọn)
              </Text>
              <TextInput
                value={newNote}
                onChangeText={setNewNote}
                multiline
                numberOfLines={2}
                placeholder="Mẹo nhớ hoặc điều kiện áp dụng..."
                placeholderTextColor={textMuted}
                style={[
                  styles.textArea,
                  { backgroundColor: surfaceBg, borderColor: borderCol, color: textPrimary },
                  Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                ]}
              />

              {saveFeedback ? (
                <Text style={[styles.feedbackLine, { color: textPrimary }]}>{saveFeedback}</Text>
              ) : null}

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 4 }}>
                <Pressable
                  onPress={handleSaveNewFormula}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: activeBg, opacity: pressed ? 0.85 : 1 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Plus size={14} color={activeText} />
                  <Text style={[styles.primaryBtnText, { color: activeText }]}>
                    Lưu vào Sổ tay Lab
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          ) : null}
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
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  modalShell: {
    width: '100%',
    maxWidth: 780,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  tabBody: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    minHeight: 380,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
  },
  exportBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 10,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  pillDivider: {
    width: 1,
    height: 18,
    marginHorizontal: 2,
  },
  listScroll: {
    flex: 1,
  },
  formulaCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  formulaCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  entryTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  entryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  iconBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  codeBox: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginVertical: 4,
  },
  codeText: {
    fontSize: 12.5,
    lineHeight: 19,
  },
  entryMeta: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  entryNote: {
    fontSize: 12,
    lineHeight: 17,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 460,
  },
  flashTopBar: {
    gap: 4,
    marginBottom: 8,
  },
  flashStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flashStatText: {
    fontSize: 12,
    fontWeight: '500',
  },
  flashCardStage: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  flashStageTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  srsMeta: {
    fontSize: 11,
  },
  flashFrontBlock: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  flashPromptLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  flashCardTitle: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  flashTagsLine: {
    fontSize: 12,
  },
  flashRevealWrap: {
    alignItems: 'center',
    paddingTop: 6,
  },
  flashBackBlock: {
    borderTopWidth: 1,
    paddingTop: 14,
    gap: 8,
  },
  sm2ButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  sm2Btn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 9,
    borderWidth: 1,
    gap: 2,
  },
  sm2BtnKey: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  sm2BtnLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  domainGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'flex-end',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  textInput: {
    height: 38,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 11,
    fontSize: 13,
  },
  textArea: {
    minHeight: 68,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  kindPill: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  previewCaption: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  feedbackLine: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
