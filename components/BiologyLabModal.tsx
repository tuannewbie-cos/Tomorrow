// components/BiologyLabModal.tsx — Tomorrow v4.33 (Day 37 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Biology, PubMed/NCBI Science RAG & Offline DNA/Hardy-Weinberg Lab Modal (Cmd + K).
// Closes cleanly on Esc, supports Light & Dark Mode parity, and zero AI tokens until user sends to chat.

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { X, Dna, Search, ArrowUpRight, FlaskConical } from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import {
  analyzeDnaRnaSequence,
  computeHardyWeinberg,
  getBioQueryMappingHint,
  runBiologyRagQuery,
  fetchBioWikiSummary,
  type BioRagBundle,
} from '../services/biologyRagService';
import { BioEvidenceCard } from './BioEvidenceCard';
import { BioDnaCard } from './BioDnaCard';

export type BiologyModalTab = 'pubmed_rag' | 'molecular_tools';
type RagSourceFilter = 'all' | 'pubmed' | 'gene' | 'wiki';
type MolecularSubTool = 'dna' | 'hardy_weinberg';

export interface BiologyLabModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  initialTab?: BiologyModalTab;
  onSendToChat?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const QUICK_BIO_CHIPS: ReadonlyArray<{ label: string; query: string; filter: RagSourceFilter }> = [
  { label: 'CRISPR-Cas9', query: 'CRISPR-Cas9', filter: 'all' },
  { label: 'BRCA1', query: 'BRCA1', filter: 'gene' },
  { label: 'Chu trình Krebs', query: 'Chu trình Krebs', filter: 'all' },
  { label: 'mRNA vaccine', query: 'mRNA vaccine', filter: 'pubmed' },
  { label: 'Insulin', query: 'Insulin', filter: 'all' },
  { label: 'Cầu thận', query: 'Cầu thận', filter: 'all' },
];

const SAMPLE_DNA_SEQUENCE = 'ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG';

export const BiologyLabModal: React.FC<BiologyLabModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  initialTab = 'pubmed_rag',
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

  const [activeTab, setActiveTab] = useState<BiologyModalTab>(initialTab);

  // Tab 1: PubMed / NCBI Gene / Wikipedia RAG state
  const [searchInput, setSearchInput] = useState('');
  const [sourceFilter, setSourceFilter] = useState<RagSourceFilter>('all');
  const [ragLoading, setRagLoading] = useState(false);
  const [ragBundle, setRagBundle] = useState<BioRagBundle | null>(null);

  // Tab 2: Molecular & Genetics offline tools state
  const [molTool, setMolTool] = useState<MolecularSubTool>('dna');
  const [dnaInput, setDnaInput] = useState(SAMPLE_DNA_SEQUENCE);
  const [hwMode, setHwMode] = useState<'counts' | 'freq'>('counts');
  const [hwAA, setHwAA] = useState('49');
  const [hwAa, setHwAa] = useState('42');
  const [hwaa, setHwaa] = useState('9');
  const [hwP, setHwP] = useState('0.7');

  useEffect(() => {
    if (!visible) return;
    setActiveTab(initialTab);
  }, [visible, initialTab]);

  // Esc key handler (Web / macOS)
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

  const mappingHint = useMemo(() => getBioQueryMappingHint(searchInput), [searchInput]);

  const handleRunSearch = useCallback(
    async (overrideQuery?: string, overrideFilter?: RagSourceFilter) => {
      const q = (overrideQuery ?? searchInput).trim();
      const filter = overrideFilter ?? sourceFilter;
      if (!q) return;

      setRagLoading(true);
      try {
        if (filter === 'wiki') {
          const mapped = getBioQueryMappingHint(q).mapped;
          const wiki = await fetchBioWikiSummary(q, mapped, { timeoutMs: 4500 });
          setRagBundle({
            ok: Boolean(wiki),
            query: q,
            mappedQuery: mapped,
            articles: [],
            ...(wiki ? { wiki } : {}),
            sources: [],
            evidenceText: wiki ? wiki.extract : '',
            ...(!wiki ? { warning: `Không tìm thấy bài Wikipedia Science cho "${q}".` } : {}),
          });
        } else {
          const mode = filter === 'pubmed' ? 'pubmed' : filter === 'gene' ? 'gene' : 'hybrid';
          const pmidMatch = q.match(/^(?:pmid\s*[:#]?\s*)?(\d{4,12})$/i);
          const bundle = await runBiologyRagQuery(q, {
            mode,
            maxResults: 4,
            ...(pmidMatch ? { pmidOverride: pmidMatch[1] } : {}),
            ...(mode === 'gene' ? { geneSymbol: q } : {}),
            timeoutMs: 4500,
          });
          setRagBundle(bundle);
        }
      } finally {
        setRagLoading(false);
      }
    },
    [searchInput, sourceFilter]
  );

  // Live 0ms offline computations for Tab 2
  const dnaAnalysis = useMemo(() => analyzeDnaRnaSequence(dnaInput), [dnaInput]);

  const hwAnalysis = useMemo(() => {
    if (hwMode === 'counts') {
      return computeHardyWeinberg({
        AA: Number(hwAA),
        Aa: Number(hwAa),
        aa: Number(hwaa),
      });
    }
    return computeHardyWeinberg({ p: Number(hwP) });
  }, [hwMode, hwAA, hwAa, hwaa, hwP]);

  const handleSendMolecularToChat = useCallback(() => {
    if (!onSendToChat) return;
    if (molTool === 'dna' && dnaInput.trim()) {
      const clean = dnaInput.replace(/^>.*$/gm, '').replace(/\s+/g, '').slice(0, 320);
      onClose();
      onSendToChat(`/dna ${clean}`);
    } else if (molTool === 'hardy_weinberg') {
      onClose();
      if (hwMode === 'counts') {
        onSendToChat(`Tính cân bằng Hardy-Weinberg với AA=${hwAA}, Aa=${hwAa}, aa=${hwaa}`);
      } else {
        onSendToChat(`Tính cân bằng Hardy-Weinberg với p=${hwP}`);
      }
    }
  }, [molTool, dnaInput, hwMode, hwAA, hwAa, hwaa, hwP, onClose, onSendToChat]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.modalContainer,
            {
              backgroundColor: modalBg,
              borderColor: borderCol,
            },
          ]}
        >
          {/* Modal Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleGroup}>
              <View style={[styles.iconBadge, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <Dna size={15} color={textPrimary} />
              </View>
              <View>
                <Text style={[styles.title, { color: textPrimary }]}>
                  Phòng Lab Sinh học, PubMed / NCBI & DNA
                </Text>
                <Text style={[styles.subtitle, { color: textMuted }]}>
                  0-token • Tra cứu PubMed / NCBI Gene / Wikipedia Science & Công cụ Phân tử Offline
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
            >
              <X size={15} color={textSecondary} />
            </Pressable>
          </View>

          {/* 2 Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: subtleBorder }]}>
            {(
              [
                { id: 'pubmed_rag', label: 'PubMed, NCBI Gene & Wikipedia' },
                { id: 'molecular_tools', label: 'Phân tử & Di truyền (0ms Offline)' },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setActiveTab(t.id)}
                  style={({ pressed }) => [
                    styles.tabBtn,
                    {
                      backgroundColor: active ? activePillBg : 'transparent',
                      borderColor: active ? activePillBg : subtleBorder,
                    },
                    pressed && { opacity: 0.78 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.tabBtnText,
                      { color: active ? activePillText : textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {activeTab === 'pubmed_rag' ? (
              <View style={styles.tabStack}>
                {/* Search input */}
                <View style={[styles.searchRow, { backgroundColor: innerBg, borderColor: borderCol }]}>
                  <Search size={15} color={textMuted} />
                  <TextInput
                    value={searchInput}
                    onChangeText={setSearchInput}
                    placeholder="Nhập tiếng Việt/Anh, tên gen (BRCA1) hoặc PMID (VD: nguyên phân, CRISPR)..."
                    placeholderTextColor={textMuted}
                    onSubmitEditing={() => handleRunSearch()}
                    style={[
                      styles.searchInput,
                      { color: textPrimary },
                      Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                    ]}
                  />
                  <Pressable
                    onPress={() => handleRunSearch()}
                    disabled={ragLoading || !searchInput.trim()}
                    style={({ pressed }) => [
                      styles.runBtn,
                      {
                        backgroundColor: activePillBg,
                        opacity: ragLoading || !searchInput.trim() ? 0.45 : pressed ? 0.8 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    {ragLoading ? (
                      <ActivityIndicator size="small" color={activePillText} />
                    ) : (
                      <Text style={[styles.runBtnText, { color: activePillText }]}>Tra cứu</Text>
                    )}
                  </Pressable>
                </View>

                {/* Subtle VI -> EN term mapping hint */}
                {mappingHint.didMap ? (
                  <Text style={[styles.mappingHint, { color: textMuted }]}>
                    Ánh xạ PubMed: {mappingHint.matchedPairs.map((p) => `${p.vi} → ${p.en}`).join(' • ')}
                  </Text>
                ) : null}

                {/* Source Filter Pills */}
                <View style={styles.chipRow}>
                  {(
                    [
                      { id: 'all', label: 'Tất cả' },
                      { id: 'pubmed', label: 'PubMed' },
                      { id: 'gene', label: 'NCBI Gene' },
                      { id: 'wiki', label: 'Wikipedia' },
                    ] as const
                  ).map((f) => {
                    const active = sourceFilter === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => setSourceFilter(f.id)}
                        style={({ pressed }) => [
                          styles.filterPill,
                          {
                            backgroundColor: active ? activePillBg : pillBg,
                          },
                          pressed && { opacity: 0.75 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            { color: active ? activePillText : textSecondary },
                          ]}
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* 6 Quick Lookup Chips */}
                <View style={styles.quickBlock}>
                  <Text style={[styles.sectionMicroLabel, { color: textMuted }]}>
                    TRA CỨU NHANH
                  </Text>
                  <View style={styles.chipRow}>
                    {QUICK_BIO_CHIPS.map((chip) => (
                      <Pressable
                        key={chip.label}
                        onPress={() => {
                          setSearchInput(chip.query);
                          setSourceFilter(chip.filter);
                          handleRunSearch(chip.query, chip.filter);
                        }}
                        style={({ pressed }) => [
                          styles.quickChip,
                          { backgroundColor: surfaceBg, borderColor: subtleBorder },
                          pressed && { opacity: 0.72 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.quickChipText, { color: textPrimary }]}>
                          {chip.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* Results */}
                {ragBundle ? (
                  ragBundle.ok ? (
                    <BioEvidenceCard
                      bundle={ragBundle}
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
                  ) : (
                    <View style={[styles.emptyBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                      <Text style={[styles.emptyText, { color: textSecondary }]}>
                        {ragBundle.warning || 'Không tìm thấy kết quả phù hợp.'}
                      </Text>
                    </View>
                  )
                ) : (
                  <View style={[styles.emptyBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                    <Text style={[styles.emptyText, { color: textMuted }]}>
                      Chọn nhanh 1 chủ đề hoặc gõ từ khóa sinh học / tên gen / số PMID để tra cứu trực tiếp qua /api/proxy (0 token AI).
                    </Text>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.tabStack}>
                {/* Sub-mode switcher: DNA/RNA vs Hardy-Weinberg */}
                <View style={styles.rowBetween}>
                  <View style={styles.chipRow}>
                    {(
                      [
                        { id: 'dna', label: 'DNA / RNA & Protein' },
                        { id: 'hardy_weinberg', label: 'Hardy–Weinberg (p, q, χ²)' },
                      ] as const
                    ).map((sub) => {
                      const active = molTool === sub.id;
                      return (
                        <Pressable
                          key={sub.id}
                          onPress={() => setMolTool(sub.id)}
                          style={({ pressed }) => [
                            styles.filterPill,
                            { backgroundColor: active ? activePillBg : pillBg },
                            pressed && { opacity: 0.75 },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterPillText,
                              { color: active ? activePillText : textSecondary },
                            ]}
                          >
                            {sub.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {onSendToChat ? (
                    <Pressable
                      onPress={handleSendMolecularToChat}
                      style={({ pressed }) => [
                        styles.sendChatBtn,
                        { backgroundColor: pillBg, borderColor: subtleBorder },
                        pressed && { opacity: 0.72 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.sendChatText, { color: textPrimary }]}>
                        Gửi vào khung chat
                      </Text>
                      <ArrowUpRight size={12} color={textPrimary} />
                    </Pressable>
                  ) : null}
                </View>

                {molTool === 'dna' ? (
                  <View style={styles.tabStack}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.sectionMicroLabel, { color: textMuted }]}>
                        TRÌNH TỰ DNA / RNA HOẶC FASTA (TỐI ĐA 2000 NT)
                      </Text>
                      <Pressable
                        onPress={() => setDnaInput(SAMPLE_DNA_SEQUENCE)}
                        style={({ pressed }) => [
                          styles.sampleLink,
                          pressed && { opacity: 0.7 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <FlaskConical size={11} color={textSecondary} />
                        <Text style={[styles.sampleLinkText, { color: textSecondary }]}>
                          Mẫu ORF chuẩn
                        </Text>
                      </Pressable>
                    </View>
                    <TextInput
                      value={dnaInput}
                      onChangeText={setDnaInput}
                      multiline
                      numberOfLines={3}
                      placeholder="Dán chuỗi DNA (A/T/G/C), RNA (A/U/G/C) hoặc định dạng >FASTA..."
                      placeholderTextColor={textMuted}
                      style={[
                        styles.dnaTextArea,
                        {
                          backgroundColor: innerBg,
                          borderColor: borderCol,
                          color: textPrimary,
                          fontFamily: MONO_FONT,
                        },
                        Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                      ]}
                    />
                    <BioDnaCard mode="dna" dnaResult={dnaAnalysis} theme={theme} inModal />
                  </View>
                ) : (
                  <View style={styles.tabStack}>
                    <View style={styles.chipRow}>
                      {(
                        [
                          { id: 'counts', label: 'Số cá thể quan sát (AA, Aa, aa)' },
                          { id: 'freq', label: 'Tần số alen (p)' },
                        ] as const
                      ).map((m) => {
                        const active = hwMode === m.id;
                        return (
                          <Pressable
                            key={m.id}
                            onPress={() => setHwMode(m.id)}
                            style={({ pressed }) => [
                              styles.quickChip,
                              {
                                backgroundColor: active ? activePillBg : surfaceBg,
                                borderColor: active ? activePillBg : subtleBorder,
                              },
                              pressed && { opacity: 0.75 },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            <Text
                              style={[
                                styles.quickChipText,
                                { color: active ? activePillText : textSecondary },
                              ]}
                            >
                              {m.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {hwMode === 'counts' ? (
                      <View style={styles.hwInputRow}>
                        {[
                          { label: 'AA (đồng hợp trội)', val: hwAA, set: setHwAA },
                          { label: 'Aa (dị hợp)', val: hwAa, set: setHwAa },
                          { label: 'aa (đồng hợp lặn)', val: hwaa, set: setHwaa },
                        ].map((field) => (
                          <View key={field.label} style={styles.hwField}>
                            <Text style={[styles.sectionMicroLabel, { color: textMuted }]}>
                              {field.label}
                            </Text>
                            <TextInput
                              value={field.val}
                              onChangeText={field.set}
                              keyboardType="numeric"
                              style={[
                                styles.hwInput,
                                {
                                  backgroundColor: innerBg,
                                  borderColor: borderCol,
                                  color: textPrimary,
                                  fontFamily: MONO_FONT,
                                },
                                Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                              ]}
                            />
                          </View>
                        ))}
                      </View>
                    ) : (
                      <View style={styles.hwField}>
                        <Text style={[styles.sectionMicroLabel, { color: textMuted }]}>
                          Tần số alen trội p (0 → 1)
                        </Text>
                        <TextInput
                          value={hwP}
                          onChangeText={setHwP}
                          keyboardType="decimal-pad"
                          style={[
                            styles.hwInput,
                            {
                              backgroundColor: innerBg,
                              borderColor: borderCol,
                              color: textPrimary,
                              fontFamily: MONO_FONT,
                              maxWidth: 200,
                            },
                            Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                          ]}
                        />
                      </View>
                    )}

                    <BioDnaCard mode="hardy_weinberg" hwResult={hwAnalysis} theme={theme} inModal />
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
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
  modalContainer: {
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
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 11.5,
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
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabBtnText: {
    fontSize: 12.2,
    fontWeight: '600',
  },
  scrollBody: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 18,
  },
  tabStack: {
    gap: 12,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingLeft: 11,
    paddingRight: 5,
    paddingVertical: 5,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 5,
  },
  runBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 7,
    minWidth: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  runBtnText: {
    fontSize: 12.2,
    fontWeight: '600',
  },
  mappingHint: {
    fontSize: 11.2,
    marginTop: -6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  filterPillText: {
    fontSize: 11.8,
    fontWeight: '600',
  },
  quickBlock: {
    gap: 6,
  },
  sectionMicroLabel: {
    fontSize: 10.2,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 7,
    borderWidth: 1,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
  },
  emptyText: {
    fontSize: 12.4,
    lineHeight: 18,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sendChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
  sendChatText: {
    fontSize: 11.8,
    fontWeight: '600',
  },
  sampleLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sampleLinkText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  dnaTextArea: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    fontSize: 12.5,
    minHeight: 74,
    textAlignVertical: 'top',
  },
  hwInputRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  hwField: {
    flex: 1,
    minWidth: 130,
    gap: 5,
  },
  hwInput: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
  },
});
