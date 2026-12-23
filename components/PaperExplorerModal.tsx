// components/PaperExplorerModal.tsx — Tomorrow v4.39 (Day 43 — Phase 3 STEM Lab)
// 0-Token Ember Monochrome ArXiv & Semantic Scholar Academic Explorer Modal (Cmd+K).
// Tab 1: Search ArXiv + Semantic Scholar (VI/EN mapping preview, domain pills, sort modes, up to 8 results)
// Tab 2: Direct ID / DOI Lookup & Instant BibTeX / APA / IEEE Citation Studio (+ Top References / Top Citations)

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Linking,
} from 'react-native';
import {
  X,
  Search,
  BookOpen,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Zap,
  Quote,
} from 'lucide-react-native';
import type { ThemeColors } from '../constants/theme';
import {
  fetchAcademicPaperDetail,
  formatPaperCitation,
  normalizeAcademicQuery,
  searchAcademicPapers,
  type AcademicPaper,
  type PaperCitationStyle,
  type PaperSortMode,
} from '../services/arxivSemanticScholarService';
import { formatCompactCitations } from './PaperEvidenceCard';

export interface PaperExplorerModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  onSendPaperToChat?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const CATEGORY_PILLS: ReadonlyArray<{ id: string; label: string }> = [
  { id: '', label: 'Tất cả' },
  { id: 'ai', label: 'AI / ML' },
  { id: 'physics', label: 'Vật lý' },
  { id: 'math', label: 'Toán' },
  { id: 'systems', label: 'Hệ thống' },
];

const SORT_OPTIONS: ReadonlyArray<{ id: PaperSortMode; label: string }> = [
  { id: 'relevance', label: 'Liên quan' },
  { id: 'recent', label: 'Mới nhất' },
  { id: 'citations', label: 'Trích dẫn cao' },
];

const CLASSIC_PAPER_PRESETS: ReadonlyArray<{ id: string; label: string }> = [
  { id: '1706.03762', label: 'Attention (1706.03762)' },
  { id: '2106.09685', label: 'LoRA (2106.09685)' },
  { id: '1512.03385', label: 'ResNet (1512.03385)' },
];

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

function openExternalUrl(url?: string): void {
  if (!url || !/^https:\/\//i.test(url)) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    Linking.openURL(url).catch(() => {});
  }
}

export const PaperExplorerModal: React.FC<PaperExplorerModalProps> = ({
  visible,
  onClose,
  theme,
  onSendPaperToChat,
}) => {
  const isDark = theme.mode === 'dark';
  const [activeTab, setActiveTab] = useState<'search' | 'lookup'>('search');

  // Tab 1 — Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSort, setSelectedSort] = useState<PaperSortMode>('relevance');
  const [searchResults, setSearchResults] = useState<AcademicPaper[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [s2RateLimited, setS2RateLimited] = useState(false);
  const [expandedAbstracts, setExpandedAbstracts] = useState<Record<string, boolean>>({});
  const [rowCiteStyle, setRowCiteStyle] = useState<Record<string, PaperCitationStyle>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tab 2 — ID / DOI Lookup & Citation Studio state
  const [lookupInput, setLookupInput] = useState('');
  const [lookupPaper, setLookupPaper] = useState<AcademicPaper | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupS2RateLimited, setLookupS2RateLimited] = useState(false);
  const [lookupCiteStyle, setLookupCiteStyle] = useState<PaperCitationStyle>('bibtex');

  // Quick close on Escape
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

  const queryMapping = useMemo(() => normalizeAcademicQuery(searchQuery), [searchQuery]);

  const bgModal = isDark ? '#16161A' : '#FFFFFF';
  const bgSurface = isDark ? '#1E1E24' : '#F6F6F8';
  const bgCode = isDark ? '#111114' : '#F2F2F5';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
  const subtleBorder = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const primaryBtnBg = isDark ? '#F4F4F5' : '#111113';
  const primaryBtnText = isDark ? '#111113' : '#FFFFFF';
  const pillBg = isDark ? '#242429' : '#EBEBED';

  const runSearch = useCallback(
    async (overrideCategory?: string, overrideSort?: PaperSortMode) => {
      const q = searchQuery.trim();
      if (!q) {
        setSearchError('Nhập từ khóa tiếng Việt hoặc tiếng Anh để tìm bài báo trên ArXiv & Semantic Scholar.');
        return;
      }
      setIsSearching(true);
      setSearchError('');
      setS2RateLimited(false);
      try {
        const res = await searchAcademicPapers(q, {
          limit: 8,
          category: overrideCategory !== undefined ? overrideCategory : selectedCategory,
          sort: overrideSort !== undefined ? overrideSort : selectedSort,
          timeoutMs: 6500,
        });
        if (!res.ok) {
          setSearchError(res.error || 'Không thể tải danh sách bài báo.');
          setSearchResults([]);
        } else {
          setSearchResults(res.papers);
          setS2RateLimited(Boolean(res.s2RateLimited));
          if (res.papers.length === 0) {
            setSearchError('Không tìm thấy bài báo nào khớp từ khóa này. Thử bỏ bộ lọc lĩnh vực hoặc rút gọn từ khóa.');
          }
        }
      } catch (err: unknown) {
        setSearchError(err instanceof Error ? err.message : 'Lỗi kết nối ArXiv / Semantic Scholar.');
      } finally {
        setIsSearching(false);
      }
    },
    [searchQuery, selectedCategory, selectedSort]
  );

  const runLookup = useCallback(async (overrideId?: string) => {
    const target = (overrideId !== undefined ? overrideId : lookupInput).trim();
    if (!target) {
      setLookupError('Dán arXiv ID (VD: 1706.03762), đường dẫn arxiv.org hoặc DOI.');
      return;
    }
    if (overrideId !== undefined) {
      setLookupInput(overrideId);
    }
    setIsLookingUp(true);
    setLookupError('');
    setLookupS2RateLimited(false);
    try {
      const res = await fetchAcademicPaperDetail(target, { timeoutMs: 6500 });
      if (!res.ok || !res.paper) {
        setLookupError(res.error || 'Không tìm thấy bài báo theo mã đã nhập.');
        setLookupPaper(null);
      } else {
        setLookupPaper(res.paper);
        setLookupS2RateLimited(Boolean(res.s2RateLimited));
      }
    } catch (err: unknown) {
      setLookupError(err instanceof Error ? err.message : 'Lỗi tra cứu bài báo.');
    } finally {
      setIsLookingUp(false);
    }
  }, [lookupInput]);

  const handleCopyWithFeedback = useCallback(async (key: string, text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
      }, 1500);
    }
  }, []);

  const handleSendToChat = useCallback(
    (paper: AcademicPaper) => {
      if (!onSendPaperToChat) return;
      const refId = paper.arxivId
        ? paper.arxivId
        : paper.doi
        ? `DOI:${paper.doi}`
        : `"${paper.title}"`;
      onClose();
      onSendPaperToChat(
        `/paper ${refId} giải thích chi tiết kiến trúc, toán học và đóng góp chính`
      );
    },
    [onClose, onSendPaperToChat]
  );

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          style={[
            styles.backdrop,
            { backgroundColor: isDark ? 'rgba(0,0,0,0.72)' : 'rgba(15,23,42,0.38)' },
          ]}
          onPress={onClose}
        />

        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: bgModal,
              borderColor: borderCol,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerLeft}>
              <BookOpen size={17} color={textPrimary} />
              <View>
                <Text style={[styles.headerTitle, { color: textPrimary }]}>
                  Tra cứu Paper ArXiv & Semantic Scholar
                </Text>
                <Text style={[styles.headerSubtitle, { color: textMuted }]}>
                  0-token AI • Khử trùng lặp chéo nguồn • Trích dẫn BibTeX / APA / IEEE
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: bgSurface, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <X size={16} color={textSecondary} />
            </Pressable>
          </View>

          {/* Tabs */}
          <View style={[styles.tabsBar, { borderBottomColor: subtleBorder }]}>
            <Pressable
              onPress={() => setActiveTab('search')}
              style={[
                styles.tabBtn,
                activeTab === 'search' && { backgroundColor: primaryBtnBg },
              ]}
            >
              <Search size={13} color={activeTab === 'search' ? primaryBtnText : textSecondary} />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === 'search' ? primaryBtnText : textSecondary },
                ]}
              >
                Tìm kiếm ArXiv + S2
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('lookup')}
              style={[
                styles.tabBtn,
                activeTab === 'lookup' && { backgroundColor: primaryBtnBg },
              ]}
            >
              <Quote size={13} color={activeTab === 'lookup' ? primaryBtnText : textSecondary} />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === 'lookup' ? primaryBtnText : textSecondary },
                ]}
              >
                Tra ID / DOI & Trích dẫn nhanh
              </Text>
            </Pressable>
          </View>

          {/* TAB 1: SEARCH */}
          {activeTab === 'search' ? (
            <View style={styles.tabBody}>
              {/* Search bar */}
              <View style={styles.searchRow}>
                <View style={[styles.inputBox, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                  <Search size={15} color={textMuted} />
                  <TextInput
                    style={[
                      styles.textInput,
                      { color: textPrimary },
                      Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                    ]}
                    placeholder="VD: cơ chế chú ý, FlashAttention, quantum error correction..."
                    placeholderTextColor={textMuted}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    onSubmitEditing={() => runSearch()}
                    returnKeyType="search"
                  />
                </View>
                <Pressable
                  onPress={() => runSearch()}
                  disabled={isSearching}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: primaryBtnBg, opacity: pressed || isSearching ? 0.78 : 1 },
                  ]}
                >
                  {isSearching ? (
                    <ActivityIndicator size="small" color={primaryBtnText} />
                  ) : (
                    <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>Tìm</Text>
                  )}
                </Pressable>
              </View>

              {/* Mapped Vietnamese -> English badge */}
              {queryMapping.wasTranslated && queryMapping.mappedQuery ? (
                <View style={styles.mappedRow}>
                  <Text style={[styles.mappedLabel, { color: textMuted }]}>
                    Ánh xạ học thuật EN:
                  </Text>
                  <View style={[styles.mappedPill, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                    <Text style={[styles.mappedText, { color: textPrimary }]} numberOfLines={1}>
                      {queryMapping.mappedQuery}
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Category pills + Sort selector */}
              <View style={styles.filtersRow}>
                <View style={styles.pillsGroup}>
                  {CATEGORY_PILLS.map((cat) => {
                    const active = selectedCategory === cat.id;
                    return (
                      <Pressable
                        key={cat.id || 'all'}
                        onPress={() => {
                          setSelectedCategory(cat.id);
                          if (searchQuery.trim()) runSearch(cat.id, selectedSort);
                        }}
                        style={[
                          styles.filterPill,
                          {
                            backgroundColor: active ? primaryBtnBg : pillBg,
                            borderColor: active ? primaryBtnBg : borderCol,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            { color: active ? primaryBtnText : textSecondary },
                          ]}
                        >
                          {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.sortGroup, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                  {SORT_OPTIONS.map((opt) => {
                    const active = selectedSort === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => {
                          setSelectedSort(opt.id);
                          if (searchQuery.trim()) runSearch(selectedCategory, opt.id);
                        }}
                        style={[
                          styles.sortTab,
                          active && { backgroundColor: primaryBtnBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sortTabText,
                            { color: active ? primaryBtnText : textSecondary },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {s2RateLimited ? (
                <Text style={[styles.subtleNotice, { color: textMuted }]}>
                  Semantic Scholar tạm bận • Đang hiển thị nguồn trực tiếp từ ArXiv
                </Text>
              ) : null}

              {searchError ? (
                <Text style={[styles.errorText, { color: isDark ? '#FCA5A5' : '#DC2626' }]}>
                  {searchError}
                </Text>
              ) : null}

              {/* Results list */}
              <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollContent}>
                {searchResults.length === 0 && !isSearching && !searchError ? (
                  <View style={[styles.emptyBox, { backgroundColor: bgSurface, borderColor: subtleBorder }]}>
                    <BookOpen size={22} color={textMuted} />
                    <Text style={[styles.emptyText, { color: textSecondary }]}>
                      Nhập từ khóa nghiên cứu (tiếng Việt hoặc tiếng Anh) để tra cứu tối đa 8 bài báo mới nhất và trích dẫn cao từ ArXiv + Semantic Scholar mà không tốn token AI.
                    </Text>
                  </View>
                ) : null}

                {searchResults.map((paper, idx) => {
                  const isAbsOpen = Boolean(expandedAbstracts[paper.id]);
                  const styleChoice: PaperCitationStyle = rowCiteStyle[paper.id] || 'bibtex';
                  const copyKey = `search-${paper.id}`;
                  const isCopied = copiedKey === copyKey;
                  const citeBadge = formatCompactCitations(paper.citationCount);

                  return (
                    <View
                      key={`${paper.id}-${idx}`}
                      style={[styles.resultCard, { backgroundColor: bgSurface, borderColor: borderCol }]}
                    >
                      <Text style={[styles.resultTitle, { color: textPrimary }]}>
                        {idx + 1}. {paper.title}
                      </Text>

                      <View style={styles.metaRow}>
                        <Text style={[styles.authorsText, { color: textSecondary }]} numberOfLines={1}>
                          {paper.authors.slice(0, 4).join(', ')}
                          {paper.authors.length > 4 ? ' et al.' : ''}
                        </Text>
                        <View style={styles.badgesWrap}>
                          {paper.year ? (
                            <View style={[styles.smallPill, { backgroundColor: pillBg }]}>
                              <Text style={[styles.smallPillText, { color: textSecondary }]}>
                                {paper.year}
                              </Text>
                            </View>
                          ) : null}
                          {paper.venue ? (
                            <View style={[styles.smallPill, { backgroundColor: pillBg }]}>
                              <Text style={[styles.smallPillText, { color: textSecondary }]} numberOfLines={1}>
                                {paper.venue}
                              </Text>
                            </View>
                          ) : null}
                          {citeBadge ? (
                            <View style={[styles.smallPill, styles.citeRowPill, { backgroundColor: pillBg }]}>
                              <Zap size={10} color={textPrimary} />
                              <Text style={[styles.smallPillText, { color: textPrimary }]}>
                                {citeBadge}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      {paper.tldr ? (
                        <Text style={[styles.tldrText, { color: textSecondary }]}>
                          TLDR: {paper.tldr}
                        </Text>
                      ) : null}

                      {isAbsOpen && paper.abstract ? (
                        <Text style={[styles.abstractText, { color: textSecondary }]}>
                          {paper.abstract}
                        </Text>
                      ) : null}

                      <View style={styles.resultActions}>
                        <Pressable
                          onPress={() =>
                            setExpandedAbstracts((prev) => ({ ...prev, [paper.id]: !prev[paper.id] }))
                          }
                          style={[styles.chipBtn, { borderColor: borderCol }]}
                        >
                          {isAbsOpen ? (
                            <ChevronUp size={12} color={textPrimary} />
                          ) : (
                            <ChevronDown size={12} color={textPrimary} />
                          )}
                          <Text style={[styles.chipBtnText, { color: textPrimary }]}>
                            {isAbsOpen ? 'Ẩn Abstract' : 'Abstract'}
                          </Text>
                        </Pressable>

                        <View style={[styles.citeMiniBar, { backgroundColor: pillBg, borderColor: borderCol }]}>
                          {(['bibtex', 'apa', 'ieee'] as PaperCitationStyle[]).map((st) => {
                            const sel = styleChoice === st;
                            return (
                              <Pressable
                                key={st}
                                onPress={() =>
                                  setRowCiteStyle((prev) => ({ ...prev, [paper.id]: st }))
                                }
                                style={[styles.citeMiniTab, sel && { backgroundColor: primaryBtnBg }]}
                              >
                                <Text
                                  style={[
                                    styles.citeMiniText,
                                    { color: sel ? primaryBtnText : textSecondary },
                                  ]}
                                >
                                  {st === 'bibtex' ? 'BibTeX' : st.toUpperCase()}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        <Pressable
                          onPress={() =>
                            handleCopyWithFeedback(copyKey, formatPaperCitation(paper, styleChoice))
                          }
                          style={[styles.chipBtn, { borderColor: borderCol }]}
                        >
                          {isCopied ? (
                            <Check size={12} color={textPrimary} />
                          ) : (
                            <Copy size={12} color={textSecondary} />
                          )}
                          <Text style={[styles.chipBtnText, { color: textPrimary }]}>
                            {isCopied ? '✓ Đã chép' : 'Copy'}
                          </Text>
                        </Pressable>

                        {paper.absUrl ? (
                          <Pressable
                            onPress={() => openExternalUrl(paper.absUrl)}
                            style={[styles.chipBtn, { borderColor: borderCol }]}
                          >
                            <Text style={[styles.monoLink, { color: textSecondary }]}>ArXiv ↗</Text>
                          </Pressable>
                        ) : null}

                        {paper.pdfUrl ? (
                          <Pressable
                            onPress={() => openExternalUrl(paper.pdfUrl)}
                            style={[styles.chipBtn, { borderColor: borderCol }]}
                          >
                            <Text style={[styles.monoLink, { color: textSecondary }]}>PDF ↗</Text>
                          </Pressable>
                        ) : null}

                        {paper.s2Url ? (
                          <Pressable
                            onPress={() => openExternalUrl(paper.s2Url)}
                            style={[styles.chipBtn, { borderColor: borderCol }]}
                          >
                            <Text style={[styles.monoLink, { color: textSecondary }]}>S2 ↗</Text>
                          </Pressable>
                        ) : null}

                        {onSendPaperToChat ? (
                          <Pressable
                            onPress={() => handleSendToChat(paper)}
                            style={[
                              styles.sendChatBtn,
                              { backgroundColor: primaryBtnBg },
                            ]}
                          >
                            <Sparkles size={12} color={primaryBtnText} />
                            <Text style={[styles.sendChatText, { color: primaryBtnText }]}>
                              Đưa vào chat để giải thích sâu
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : (
            /* TAB 2: DIRECT ID / DOI LOOKUP & CITATION STUDIO */
            <View style={styles.tabBody}>
              <View style={styles.searchRow}>
                <View style={[styles.inputBox, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                  <Quote size={15} color={textMuted} />
                  <TextInput
                    style={[
                      styles.textInput,
                      { color: textPrimary },
                      Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                    ]}
                    placeholder="Dán arXiv ID (1706.03762), URL arxiv.org, hoặc DOI (10.xxxx/...)"
                    placeholderTextColor={textMuted}
                    value={lookupInput}
                    onChangeText={setLookupInput}
                    onSubmitEditing={() => runLookup()}
                    returnKeyType="search"
                  />
                </View>
                <Pressable
                  onPress={() => runLookup()}
                  disabled={isLookingUp}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: primaryBtnBg, opacity: pressed || isLookingUp ? 0.78 : 1 },
                  ]}
                >
                  {isLookingUp ? (
                    <ActivityIndicator size="small" color={primaryBtnText} />
                  ) : (
                    <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>Tra cứu</Text>
                  )}
                </Pressable>
              </View>

              {/* 3 Classic One-Tap Preset Chips */}
              <View style={styles.presetsRow}>
                <Text style={[styles.presetsLabel, { color: textMuted }]}>Mẫu nhanh:</Text>
                {CLASSIC_PAPER_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.id}
                    onPress={() => runLookup(preset.id)}
                    style={({ pressed }) => [
                      styles.presetChip,
                      {
                        backgroundColor: pillBg,
                        borderColor: borderCol,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.presetChipText, { color: textPrimary }]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {lookupS2RateLimited ? (
                <Text style={[styles.subtleNotice, { color: textMuted }]}>
                  Semantic Scholar tạm bận • Đang hiển thị nguồn trực tiếp từ ArXiv
                </Text>
              ) : null}

              {lookupError ? (
                <Text style={[styles.errorText, { color: isDark ? '#FCA5A5' : '#DC2626' }]}>
                  {lookupError}
                </Text>
              ) : null}

              <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollContent}>
                {!lookupPaper && !isLookingUp && !lookupError ? (
                  <View style={[styles.emptyBox, { backgroundColor: bgSurface, borderColor: subtleBorder }]}>
                    <Quote size={22} color={textMuted} />
                    <Text style={[styles.emptyText, { color: textSecondary }]}>
                      Chọn nhanh 1 bài báo kinh điển ở trên hoặc dán arXiv ID / DOI để xem chi tiết, Top References / Citations và lấy trích dẫn BibTeX / APA / IEEE tức thì (0-token).
                    </Text>
                  </View>
                ) : null}

                {lookupPaper ? (
                  <View style={[styles.resultCard, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                    <Text style={[styles.detailTitle, { color: textPrimary }]}>
                      {lookupPaper.title}
                    </Text>
                    <Text style={[styles.authorsText, { color: textSecondary }]}>
                      {lookupPaper.authors.join(', ')}
                    </Text>

                    <View style={styles.badgesWrap}>
                      {lookupPaper.arxivId ? (
                        <View style={[styles.smallPill, { backgroundColor: pillBg }]}>
                          <Text style={[styles.smallPillText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                            arXiv:{lookupPaper.arxivId}
                          </Text>
                        </View>
                      ) : null}
                      {lookupPaper.year ? (
                        <View style={[styles.smallPill, { backgroundColor: pillBg }]}>
                          <Text style={[styles.smallPillText, { color: textSecondary }]}>
                            {lookupPaper.year}
                          </Text>
                        </View>
                      ) : null}
                      {lookupPaper.venue ? (
                        <View style={[styles.smallPill, { backgroundColor: pillBg }]}>
                          <Text style={[styles.smallPillText, { color: textSecondary }]}>
                            {lookupPaper.venue}
                          </Text>
                        </View>
                      ) : null}
                      {typeof lookupPaper.citationCount === 'number' ? (
                        <View style={[styles.smallPill, styles.citeRowPill, { backgroundColor: pillBg }]}>
                          <Zap size={10} color={textPrimary} />
                          <Text style={[styles.smallPillText, { color: textPrimary }]}>
                            {formatCompactCitations(lookupPaper.citationCount)} trích dẫn
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {lookupPaper.tldr ? (
                      <Text style={[styles.tldrText, { color: textSecondary }]}>
                        TLDR: {lookupPaper.tldr}
                      </Text>
                    ) : null}

                    {lookupPaper.abstract ? (
                      <Text style={[styles.abstractText, { color: textSecondary }]}>
                        {lookupPaper.abstract}
                      </Text>
                    ) : null}

                    {/* Links + Send to chat */}
                    <View style={styles.resultActions}>
                      {lookupPaper.absUrl ? (
                        <Pressable
                          onPress={() => openExternalUrl(lookupPaper.absUrl)}
                          style={[styles.chipBtn, { borderColor: borderCol }]}
                        >
                          <Text style={[styles.monoLink, { color: textSecondary }]}>ArXiv ↗</Text>
                        </Pressable>
                      ) : null}
                      {lookupPaper.pdfUrl ? (
                        <Pressable
                          onPress={() => openExternalUrl(lookupPaper.pdfUrl)}
                          style={[styles.chipBtn, { borderColor: borderCol }]}
                        >
                          <Text style={[styles.monoLink, { color: textSecondary }]}>PDF ↗</Text>
                        </Pressable>
                      ) : null}
                      {lookupPaper.s2Url ? (
                        <Pressable
                          onPress={() => openExternalUrl(lookupPaper.s2Url)}
                          style={[styles.chipBtn, { borderColor: borderCol }]}
                        >
                          <Text style={[styles.monoLink, { color: textSecondary }]}>S2 ↗</Text>
                        </Pressable>
                      ) : null}
                      {onSendPaperToChat ? (
                        <Pressable
                          onPress={() => handleSendToChat(lookupPaper)}
                          style={[styles.sendChatBtn, { backgroundColor: primaryBtnBg }]}
                        >
                          <Sparkles size={12} color={primaryBtnText} />
                          <Text style={[styles.sendChatText, { color: primaryBtnText }]}>
                            Đưa vào chat để giải thích sâu
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>

                    {/* Instant Citation Preview & Copy Block */}
                    <View style={[styles.citeStudioBox, { backgroundColor: bgCode, borderColor: borderCol }]}>
                      <View style={styles.citeStudioHeader}>
                        <View style={[styles.citeMiniBar, { backgroundColor: pillBg, borderColor: borderCol }]}>
                          {(['bibtex', 'apa', 'ieee'] as PaperCitationStyle[]).map((st) => {
                            const sel = lookupCiteStyle === st;
                            return (
                              <Pressable
                                key={st}
                                onPress={() => setLookupCiteStyle(st)}
                                style={[styles.citeMiniTab, sel && { backgroundColor: primaryBtnBg }]}
                              >
                                <Text
                                  style={[
                                    styles.citeMiniText,
                                    { color: sel ? primaryBtnText : textSecondary },
                                  ]}
                                >
                                  {st === 'bibtex' ? 'BibTeX' : st.toUpperCase()}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        <Pressable
                          onPress={() =>
                            handleCopyWithFeedback(
                              'lookup-cite',
                              formatPaperCitation(lookupPaper, lookupCiteStyle)
                            )
                          }
                          style={[styles.chipBtn, { borderColor: borderCol }]}
                        >
                          {copiedKey === 'lookup-cite' ? (
                            <Check size={12} color={textPrimary} />
                          ) : (
                            <Copy size={12} color={textSecondary} />
                          )}
                          <Text style={[styles.chipBtnText, { color: textPrimary }]}>
                            {copiedKey === 'lookup-cite' ? '✓ Đã chép' : 'Copy trích dẫn'}
                          </Text>
                        </Pressable>
                      </View>

                      <Text selectable style={[styles.citeCodeText, { color: textPrimary }]}>
                        {formatPaperCitation(lookupPaper, lookupCiteStyle)}
                      </Text>
                    </View>

                    {/* Top References & Top Citations (Semantic Scholar Graph) */}
                    {lookupPaper.topReferences && lookupPaper.topReferences.length > 0 ? (
                      <View style={[styles.graphSection, { borderTopColor: subtleBorder }]}>
                        <Text style={[styles.graphHeading, { color: textPrimary }]}>
                          Top References ({lookupPaper.topReferences.length})
                        </Text>
                        {lookupPaper.topReferences.map((ref, rIdx) => (
                          <Text key={`ref-${rIdx}`} style={[styles.graphItem, { color: textSecondary }]}>
                            • {ref.title}
                            {ref.year ? ` (${ref.year})` : ''}
                            {typeof ref.citationCount === 'number'
                              ? ` • ⚡ ${formatCompactCitations(ref.citationCount)}`
                              : ''}
                          </Text>
                        ))}
                      </View>
                    ) : null}

                    {lookupPaper.topCitations && lookupPaper.topCitations.length > 0 ? (
                      <View style={[styles.graphSection, { borderTopColor: subtleBorder }]}>
                        <Text style={[styles.graphHeading, { color: textPrimary }]}>
                          Top Citations ({lookupPaper.topCitations.length})
                        </Text>
                        {lookupPaper.topCitations.map((cit, cIdx) => (
                          <Text key={`cit-${cIdx}`} style={[styles.graphItem, { color: textSecondary }]}>
                            • {cit.title}
                            {cit.year ? ` (${cit.year})` : ''}
                            {typeof cit.citationCount === 'number'
                              ? ` • ⚡ ${formatCompactCitations(cit.citationCount)}`
                              : ''}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </ScrollView>
            </View>
          )}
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
    right: 0,
    bottom: 0,
    left: 0,
  },
  modalCard: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  headerSubtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  tabText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  tabBody: {
    flex: 1,
    padding: 16,
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 40,
  },
  textInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  primaryBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  mappedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  mappedLabel: {
    fontSize: 11.5,
  },
  mappedPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    maxWidth: '75%',
  },
  mappedText: {
    fontSize: 11.5,
    fontFamily: MONO_FONT,
  },
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  sortGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  sortTab: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  sortTabText: {
    fontSize: 11,
    fontWeight: '600',
  },
  presetsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetsLabel: {
    fontSize: 12,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '500',
    fontFamily: MONO_FONT,
  },
  subtleNotice: {
    fontSize: 11.5,
    fontStyle: 'italic',
  },
  errorText: {
    fontSize: 12.5,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 12,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  resultCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  resultTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 19,
  },
  detailTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  authorsText: {
    fontSize: 12,
    flexShrink: 1,
  },
  badgesWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  smallPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  citeRowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  smallPillText: {
    fontSize: 11,
    fontWeight: '500',
  },
  tldrText: {
    fontSize: 12,
    lineHeight: 17,
  },
  abstractText: {
    fontSize: 12,
    lineHeight: 18,
  },
  resultActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  chipBtnText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  monoLink: {
    fontSize: 11.5,
    fontWeight: '500',
    fontFamily: MONO_FONT,
  },
  citeMiniBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  citeMiniTab: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
  },
  citeMiniText: {
    fontSize: 10.5,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  sendChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
  },
  sendChatText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  citeStudioBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  citeStudioHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  citeCodeText: {
    fontSize: 11.5,
    lineHeight: 17,
    fontFamily: MONO_FONT,
  },
  graphSection: {
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 4,
  },
  graphHeading: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  graphItem: {
    fontSize: 12,
    lineHeight: 17,
  },
});
