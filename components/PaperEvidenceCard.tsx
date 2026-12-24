// components/PaperEvidenceCard.tsx — Tomorrow v4.39 (Day 43 — Phase 3 STEM Lab)
// Ember Monochrome ArXiv & Semantic Scholar Academic Paper Evidence Card.
// Renders up to 3 papers with TLDR, lazy 0-token Abstract expansion (RAM LRU / /api/proxy),
// 1-tap BibTeX / APA / IEEE citation switcher & copy, canonical ArXiv/PDF/S2/DOI links,
// 1-tap deep explanation follow-up, and subtle S2 429 fallback notice. Responsive for 2–4 Split Panes.

import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Linking,
  ActivityIndicator,
} from 'react-native';
import {
  BookOpen,
  Copy,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Zap,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  fetchAcademicPaperDetail,
  formatPaperCitation,
  getCachedAcademicPaper,
  type AcademicPaper,
  type PaperCitationStyle,
} from '../services/arxivSemanticScholarService';
import type { PaperRagCompactMeta } from '../services/paperRagRouter';

export interface PaperEvidenceCardProps {
  meta: PaperRagCompactMeta;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  onExplainPaperDeeply?: (promptText: string) => void;
  onSaveToLab?: () => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

async function copyToClipboard(text: string): Promise<boolean> {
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

function openExternalSafeUrl(url?: string): void {
  if (!url || !/^https:\/\//i.test(url)) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    Linking.openURL(url).catch(() => {});
  }
}

export function formatCompactCitations(count?: number): string {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return '';
  if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

function formatAuthorsLine(authors: string[]): string {
  if (!authors || authors.length === 0) return 'Tác giả chưa rõ';
  if (authors.length <= 3) return authors.join(', ');
  return `${authors.slice(0, 3).join(', ')} et al.`;
}

export const PaperEvidenceCard: React.FC<PaperEvidenceCardProps> = ({
  meta,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  onExplainPaperDeeply,
  onSaveToLab,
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
  const activeTabBg = isDark ? '#F4F4F5' : '#111113';
  const activeTabText = isDark ? '#111113' : '#FFFFFF';

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [loadedPapers, setLoadedPapers] = useState<Record<string, AcademicPaper>>({});
  const [loadingId, setLoadingId] = useState<Record<string, boolean>>({});
  const [citeStyleById, setCiteStyleById] = useState<Record<string, PaperCitationStyle>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedLab, setSavedLab] = useState(false);

  const papers: AcademicPaper[] = useMemo(() => {
    return (meta.papers || []).slice(0, 3).map((item) => {
      const lookupKey = item.arxivId || item.doi || item.id;
      const cached = loadedPapers[item.id] || getCachedAcademicPaper(lookupKey);
      if (cached) {
        return {
          ...cached,
          citationCount: cached.citationCount ?? item.citationCount,
          tldr: cached.tldr || item.tldr,
          absUrl: cached.absUrl || item.absUrl,
          pdfUrl: cached.pdfUrl || item.pdfUrl,
          s2Url: cached.s2Url || item.s2Url,
        };
      }
      return {
        id: item.id,
        arxivId: item.arxivId,
        doi: item.doi,
        title: item.title,
        authors: item.authors || [],
        year: item.year,
        venue: item.venue,
        categories: item.venue && /^[a-z-]+\.[A-Za-z-]+$/.test(item.venue) ? [item.venue] : [],
        abstract: '',
        tldr: item.tldr,
        citationCount: item.citationCount,
        absUrl: item.absUrl,
        pdfUrl: item.pdfUrl,
        s2Url: item.s2Url,
        sources: item.arxivId ? ['arxiv'] : ['semantic_scholar'],
      };
    });
  }, [meta.papers, loadedPapers]);

  const handleToggleAbstract = useCallback(
    async (paper: AcademicPaper) => {
      const key = paper.id;
      const isOpen = Boolean(expandedIds[key]);
      if (isOpen) {
        setExpandedIds((prev) => ({ ...prev, [key]: false }));
        return;
      }

      setExpandedIds((prev) => ({ ...prev, [key]: true }));

      const existing = loadedPapers[key] || getCachedAcademicPaper(paper.arxivId || paper.doi || paper.id) || paper;
      if (existing.abstract && existing.abstract.trim().length > 0) {
        return;
      }

      const fetchTarget = paper.arxivId || (paper.doi ? `DOI:${paper.doi}` : paper.s2PaperId || paper.id);
      if (!fetchTarget) return;

      setLoadingId((prev) => ({ ...prev, [key]: true }));
      try {
        const res = await fetchAcademicPaperDetail(fetchTarget, { timeoutMs: 5000 });
        if (res.ok && res.paper) {
          setLoadedPapers((prev) => ({ ...prev, [key]: res.paper! }));
        }
      } finally {
        setLoadingId((prev) => ({ ...prev, [key]: false }));
      }
    },
    [expandedIds, loadedPapers]
  );

  const handleCopyCitation = useCallback(
    async (paper: AcademicPaper) => {
      const style: PaperCitationStyle = citeStyleById[paper.id] || 'bibtex';
      const formatted = formatPaperCitation(paper, style);
      const ok = await copyToClipboard(formatted);
      if (ok) {
        setCopiedId(paper.id);
        setTimeout(() => {
          setCopiedId((cur) => (cur === paper.id ? null : cur));
        }, 1500);
      }
    },
    [citeStyleById]
  );

  const handleExplainDeep = useCallback(
    (paper: AcademicPaper) => {
      if (!onExplainPaperDeeply) return;
      const refId = paper.arxivId
        ? `arXiv:${paper.arxivId}`
        : paper.doi
        ? `DOI:${paper.doi}`
        : `"${paper.title}"`;
      onExplainPaperDeeply(
        `/paper ${refId} giải thích sâu kiến trúc, công thức toán học cốt lõi, đóng góp thực nghiệm và giới hạn cần lưu ý`
      );
    },
    [onExplainPaperDeeply]
  );

  if (papers.length === 0) return null;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: compact ? '100%' : isDesktop ? 740 : '96%',
          padding: compact ? 10 : 12,
        },
      ]}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <BookOpen size={14} color={textSecondary} />
          <Text style={[styles.headerTitle, { color: textPrimary }]} numberOfLines={1}>
            ArXiv & Semantic Scholar ({papers.length})
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {meta.s2RateLimited ? (
            <Text style={[styles.rateLimitNote, { color: textMuted }]} numberOfLines={1}>
              Semantic Scholar tạm bận • Đang hiển thị nguồn trực tiếp từ ArXiv
            </Text>
          ) : null}
          {onSaveToLab ? (
            <Pressable
              onPress={() => {
                onSaveToLab();
                setSavedLab(true);
                setTimeout(() => setSavedLab(false), 1500);
              }}
              style={({ pressed }) => [
                styles.linkChip,
                { borderColor: borderCol, backgroundColor: innerBg, opacity: pressed ? 0.75 : 1 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.linkChipText, { color: savedLab ? textPrimary : textSecondary }]}>
                {savedLab ? '✓ Đã lưu' : '+ Sổ tay Lab'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Paper Items */}
      {papers.map((paper, idx) => {
        const isExpanded = Boolean(expandedIds[paper.id]);
        const isLoadingAbs = Boolean(loadingId[paper.id]);
        const activeStyle: PaperCitationStyle = citeStyleById[paper.id] || 'bibtex';
        const isCopied = copiedId === paper.id;
        const citeLabel = formatCompactCitations(paper.citationCount);
        const doiUrl = paper.doi ? `https://doi.org/${paper.doi}` : undefined;

        return (
          <View
            key={`${paper.id}-${idx}`}
            style={[
              styles.paperBox,
              {
                backgroundColor: innerBg,
                borderColor: subtleBorder,
                padding: compact ? 9 : 11,
              },
            ]}
          >
            {/* Title */}
            <Text style={[styles.paperTitle, { color: textPrimary, fontSize: compact ? 13 : 13.5 }]}>
              {paper.title}
            </Text>

            {/* Authors + Meta Chips */}
            <View style={styles.metaRow}>
              <Text style={[styles.authorsText, { color: textSecondary }]} numberOfLines={1}>
                {formatAuthorsLine(paper.authors)}
              </Text>
              <View style={styles.badgesWrap}>
                {paper.year ? (
                  <View style={[styles.pill, { backgroundColor: pillBg }]}>
                    <Text style={[styles.pillText, { color: textSecondary }]}>{paper.year}</Text>
                  </View>
                ) : null}
                {paper.venue ? (
                  <View style={[styles.pill, { backgroundColor: pillBg }]}>
                    <Text style={[styles.pillText, { color: textSecondary }]} numberOfLines={1}>
                      {paper.venue}
                    </Text>
                  </View>
                ) : null}
                {citeLabel ? (
                  <View style={[styles.pill, styles.citePill, { backgroundColor: pillBg }]}>
                    <Zap size={10} color={textPrimary} />
                    <Text style={[styles.pillText, { color: textPrimary }]}>
                      {citeLabel} trích dẫn
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* TLDR 1-line summary (Semantic Scholar) */}
            {paper.tldr ? (
              <Text
                style={[styles.tldrText, { color: textSecondary }]}
                numberOfLines={compact ? 2 : 3}
              >
                TLDR: {paper.tldr}
              </Text>
            ) : null}

            {/* Collapsible Abstract */}
            {isExpanded ? (
              <View style={[styles.abstractBox, { borderTopColor: subtleBorder }]}>
                {isLoadingAbs ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={textSecondary} />
                    <Text style={[styles.loadingText, { color: textMuted }]}>
                      Đang tải Abstract (0-token)...
                    </Text>
                  </View>
                ) : paper.abstract ? (
                  <Text style={[styles.abstractText, { color: textSecondary }]}>
                    {paper.abstract}
                  </Text>
                ) : (
                  <Text style={[styles.abstractText, { color: textMuted }]}>
                    Chưa có bản tóm tắt Abstract từ nguồn API. Bạn có thể mở trực tiếp liên kết bài báo bên dưới.
                  </Text>
                )}
              </View>
            ) : null}

            {/* Action Bar 1: Abstract toggle + External links */}
            <View style={styles.actionsRow}>
              <Pressable
                onPress={() => handleToggleAbstract(paper)}
                style={({ pressed }) => [
                  styles.actionChip,
                  {
                    backgroundColor: pillBg,
                    borderColor: borderCol,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                {isExpanded ? (
                  <ChevronUp size={12} color={textPrimary} />
                ) : (
                  <ChevronDown size={12} color={textPrimary} />
                )}
                <Text style={[styles.actionChipText, { color: textPrimary }]}>
                  {isExpanded ? 'Thu gọn Abstract' : 'Abstract'}
                </Text>
              </Pressable>

              {paper.absUrl ? (
                <Pressable
                  onPress={() => openExternalSafeUrl(paper.absUrl)}
                  style={({ pressed }) => [
                    styles.linkChip,
                    { borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[styles.linkChipText, { color: textSecondary }]}>ArXiv ↗</Text>
                </Pressable>
              ) : null}

              {paper.pdfUrl ? (
                <Pressable
                  onPress={() => openExternalSafeUrl(paper.pdfUrl)}
                  style={({ pressed }) => [
                    styles.linkChip,
                    { borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[styles.linkChipText, { color: textSecondary }]}>PDF ↗</Text>
                </Pressable>
              ) : null}

              {paper.s2Url ? (
                <Pressable
                  onPress={() => openExternalSafeUrl(paper.s2Url)}
                  style={({ pressed }) => [
                    styles.linkChip,
                    { borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[styles.linkChipText, { color: textSecondary }]}>S2 ↗</Text>
                </Pressable>
              ) : null}

              {doiUrl && !paper.absUrl ? (
                <Pressable
                  onPress={() => openExternalSafeUrl(doiUrl)}
                  style={({ pressed }) => [
                    styles.linkChip,
                    { borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <ExternalLink size={10} color={textSecondary} />
                  <Text style={[styles.linkChipText, { color: textSecondary }]}>DOI ↗</Text>
                </Pressable>
              ) : null}
            </View>

            {/* Action Bar 2: 1-tap Citation Switcher (BibTeX | APA | IEEE) + Copy + Deep Explain */}
            <View style={[styles.footerRow, { borderTopColor: subtleBorder }]}>
              <View style={styles.citeGroup}>
                <View style={[styles.citeSwitcher, { backgroundColor: pillBg, borderColor: borderCol }]}>
                  {(['bibtex', 'apa', 'ieee'] as PaperCitationStyle[]).map((st) => {
                    const selected = activeStyle === st;
                    return (
                      <Pressable
                        key={st}
                        onPress={() =>
                          setCiteStyleById((prev) => ({ ...prev, [paper.id]: st }))
                        }
                        style={[
                          styles.citeTab,
                          selected && { backgroundColor: activeTabBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.citeTabText,
                            { color: selected ? activeTabText : textSecondary },
                          ]}
                        >
                          {st === 'bibtex' ? 'BibTeX' : st.toUpperCase()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() => handleCopyCitation(paper)}
                  style={({ pressed }) => [
                    styles.copyBtn,
                    {
                      backgroundColor: pillBg,
                      borderColor: borderCol,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  {isCopied ? (
                    <Check size={12} color={textPrimary} />
                  ) : (
                    <Copy size={12} color={textSecondary} />
                  )}
                  <Text style={[styles.copyBtnText, { color: textPrimary }]}>
                    {isCopied ? '✓ Đã chép' : 'Copy trích dẫn'}
                  </Text>
                </Pressable>
              </View>

              {onExplainPaperDeeply ? (
                <Pressable
                  onPress={() => handleExplainDeep(paper)}
                  style={({ pressed }) => [
                    styles.explainBtn,
                    {
                      borderColor: borderCol,
                      backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Sparkles size={12} color={textPrimary} />
                  <Text style={[styles.explainBtnText, { color: textPrimary }]}>
                    ✦ Giải thích sâu paper này
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  headerTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  rateLimitNote: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  paperBox: {
    borderRadius: 10,
    borderWidth: 1,
    gap: 7,
  },
  paperTitle: {
    fontWeight: '600',
    lineHeight: 19,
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
  pill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  citePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '500',
  },
  tldrText: {
    fontSize: 12,
    lineHeight: 17,
  },
  abstractBox: {
    borderTopWidth: 1,
    paddingTop: 7,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 12,
  },
  abstractText: {
    fontSize: 12,
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  linkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  linkChipText: {
    fontSize: 11.5,
    fontWeight: '500',
    fontFamily: MONO_FONT,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 8,
  },
  citeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  citeSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  citeTab: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  citeTabText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  copyBtnText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  explainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  explainBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
