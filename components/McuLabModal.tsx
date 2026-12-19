// components/McuLabModal.tsx — Tomorrow v4.35 (Day 39 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Microcontroller Pinout, Sensor Auto-Wiring & Mermaid Block Diagram Lab (Cmd + K).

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
} from 'react-native';
import { X, Cpu, Search, ArrowUpRight } from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import {
  BLOCK_DIAGRAM_PRESETS,
  MCU_BOARD_CATALOG,
  MCU_BOARD_LIST,
  PERIPHERAL_CATALOG,
  PERIPHERAL_LIST,
  buildBlockDiagramSchematic,
  buildWiringSchematic,
  lookupBoardPinout,
  type BlockStageItem,
  type McuBoardId,
  type McuSchematicResult,
  type PeripheralId,
} from '../services/mcuPinoutService';
import { McuSchematicCard } from './McuSchematicCard';

export type McuModalTab = 'pinout' | 'wiring' | 'block';

export interface McuLabModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  initialTab?: McuModalTab;
  onSendToChat?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const MODAL_TABS: ReadonlyArray<{ id: McuModalTab; label: string }> = [
  { id: 'pinout', label: 'Pinout Bo mạch' },
  { id: 'wiring', label: 'Ghép nối Cảm biến' },
  { id: 'block', label: 'Sơ đồ khối Mermaid' },
];

export const McuLabModal: React.FC<McuLabModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  initialTab = 'pinout',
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
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeText = isDark ? '#111113' : '#FFFFFF';

  const [activeTab, setActiveTab] = useState<McuModalTab>(initialTab);

  // Tab 1: Pinout
  const [selectedBoardId, setSelectedBoardId] = useState<McuBoardId>('esp32_devkit');
  const [pinSearch, setPinSearch] = useState('');

  // Tab 2: Wiring
  const [wireBoardId, setWireBoardId] = useState<McuBoardId>('esp32_devkit');
  const [wirePeripheralId, setWirePeripheralId] = useState<PeripheralId>('oled_ssd1306');

  // Tab 3: Block Diagram
  const [selectedPresetId, setSelectedPresetId] = useState<string>(BLOCK_DIAGRAM_PRESETS[0].id);
  const [blockTitleInput, setBlockTitleInput] = useState<string>(BLOCK_DIAGRAM_PRESETS[0].title);
  const [blockChainInput, setBlockChainInput] = useState<string>(
    BLOCK_DIAGRAM_PRESETS[0].stages.map((s) => s.label).join(' -> ')
  );

  useEffect(() => {
    if (!visible) return;
    setActiveTab(initialTab);
  }, [visible, initialTab]);

  // Esc key handler on Web / macOS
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

  const handleSelectBlockPreset = useCallback((presetId: string) => {
    const preset = BLOCK_DIAGRAM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setBlockTitleInput(preset.title);
    setBlockChainInput(preset.stages.map((s) => s.label).join(' -> '));
  }, []);

  // Instant (< 2ms) local result computation
  const activeResult: McuSchematicResult = useMemo(() => {
    if (activeTab === 'pinout') {
      return lookupBoardPinout(selectedBoardId, 'ALL');
    }
    if (activeTab === 'wiring') {
      return buildWiringSchematic(wireBoardId, wirePeripheralId);
    }

    // Block tab
    const preset = BLOCK_DIAGRAM_PRESETS.find(
      (p) =>
        p.id === selectedPresetId &&
        p.stages.map((s) => s.label).join(' -> ') === blockChainInput.trim()
    );
    if (preset) {
      return buildBlockDiagramSchematic(blockTitleInput || preset.title, preset.stages);
    }

    const parts = blockChainInput
      .split(/\s*(?:->|→|=>)\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const stages: BlockStageItem[] = parts.slice(0, 6).map((label, idx) => ({
      id: `B${idx + 1}`,
      label,
    }));
    return buildBlockDiagramSchematic(
      blockTitleInput.trim() || 'Sơ đồ khối Hệ thống Nhúng',
      stages
    );
  }, [
    activeTab,
    selectedBoardId,
    wireBoardId,
    wirePeripheralId,
    selectedPresetId,
    blockTitleInput,
    blockChainInput,
  ]);

  const handleSendToJarvis = useCallback(() => {
    if (!onSendToChat) return;
    let prompt = '';
    if (activeTab === 'pinout') {
      const board = MCU_BOARD_CATALOG[selectedBoardId];
      prompt = `Giải thích chi tiết sơ đồ chân ${board.name}, các bus I2C/SPI/UART/PWM/ADC và những bẫy phần cứng cần tránh khi thiết kế mạch thực tế.`;
    } else if (activeTab === 'wiring') {
      const board = MCU_BOARD_CATALOG[wireBoardId];
      const per = PERIPHERAL_CATALOG[wirePeripheralId];
      prompt = `Hướng dẫn nối dây ${board.shortName} với ${per.name}, giải thích an toàn mức điện áp 3.3V/5V và viết code hoàn chỉnh sẵn sàng nạp.`;
    } else {
      prompt = `Phân tích kiến trúc sơ đồ khối "${blockTitleInput.trim() || 'Hệ thống nhúng'}" (${blockChainInput.trim()}), gợi ý giao thức truyền giữa từng khối và code khung khởi tạo.`;
    }
    onClose();
    onSendToChat(prompt);
  }, [
    activeTab,
    selectedBoardId,
    wireBoardId,
    wirePeripheralId,
    blockTitleInput,
    blockChainInput,
    onClose,
    onSendToChat,
  ]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.modalShell,
            { backgroundColor: modalBg, borderColor: borderCol },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconBadge, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <Cpu size={15} color={textPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: textPrimary }]} numberOfLines={1}>
                  Kho Pinout MCU & Sơ đồ Nối dây
                </Text>
                <Text style={[styles.modalSubtitle, { color: textMuted }]} numberOfLines={1}>
                  5 bo mạch • 8 cảm biến • Bảo vệ mức logic 3.3V/5V • Xuất SVG & Mermaid (0-token)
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

          {/* 3 Main Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: subtleBorder, backgroundColor: surfaceBg }]}>
            {MODAL_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={[
                    styles.tabPill,
                    {
                      backgroundColor: isActive ? activeBg : 'transparent',
                      borderColor: isActive ? activeBg : 'transparent',
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.tabPillText,
                      { color: isActive ? activeText : textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Scrollable Body */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* TAB 1 CONTROLS: PINOUT */}
            {activeTab === 'pinout' ? (
              <View style={styles.controlBlock}>
                <Text style={[styles.sectionLabel, { color: textMuted }]}>CHỌN BO MẠCH VI ĐIỀU KHIỂN</Text>
                <View style={styles.chipWrap}>
                  {MCU_BOARD_LIST.map((b) => {
                    const isSelected = b.id === selectedBoardId;
                    return (
                      <Pressable
                        key={b.id}
                        onPress={() => setSelectedBoardId(b.id)}
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: isSelected ? activeBg : surfaceBg,
                            borderColor: isSelected ? activeBg : subtleBorder,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            { color: isSelected ? activeText : textPrimary },
                          ]}
                        >
                          {b.shortName} ({b.logicVoltage}V)
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.searchBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                  <Search size={14} color={textMuted} />
                  <TextInput
                    value={pinSearch}
                    onChangeText={setPinSearch}
                    placeholder="Tìm nhanh chân/giao thức (VD: SDA, PWM, ADC, GPIO21, 5V)..."
                    placeholderTextColor={textMuted}
                    style={[styles.searchInput, { color: textPrimary, fontFamily: MONO_FONT }]}
                  />
                  {pinSearch.length > 0 ? (
                    <Pressable onPress={() => setPinSearch('')}>
                      <X size={13} color={textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* TAB 2 CONTROLS: WIRING */}
            {activeTab === 'wiring' ? (
              <View style={styles.controlBlock}>
                <Text style={[styles.sectionLabel, { color: textMuted }]}>1. BO MẠCH VI ĐIỀU KHIỂN</Text>
                <View style={styles.chipWrap}>
                  {MCU_BOARD_LIST.map((b) => {
                    const isSelected = b.id === wireBoardId;
                    return (
                      <Pressable
                        key={b.id}
                        onPress={() => setWireBoardId(b.id)}
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: isSelected ? activeBg : surfaceBg,
                            borderColor: isSelected ? activeBg : subtleBorder,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            { color: isSelected ? activeText : textPrimary },
                          ]}
                        >
                          {b.shortName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.sectionLabel, { color: textMuted, marginTop: 4 }]}>
                  2. CẢM BIẾN / NGOẠI VI ĐỒ ÁN
                </Text>
                <View style={styles.chipWrap}>
                  {PERIPHERAL_LIST.map((p) => {
                    const isSelected = p.id === wirePeripheralId;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => setWirePeripheralId(p.id)}
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: isSelected ? activeBg : surfaceBg,
                            borderColor: isSelected ? activeBg : subtleBorder,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            { color: isSelected ? activeText : textPrimary },
                          ]}
                        >
                          {p.shortName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* TAB 3 CONTROLS: BLOCK DIAGRAM MERMAID */}
            {activeTab === 'block' ? (
              <View style={styles.controlBlock}>
                <Text style={[styles.sectionLabel, { color: textMuted }]}>4 MẪU ĐỒ ÁN CÓ SẴN</Text>
                <View style={styles.chipWrap}>
                  {BLOCK_DIAGRAM_PRESETS.map((pr) => {
                    const isSelected = pr.id === selectedPresetId;
                    return (
                      <Pressable
                        key={pr.id}
                        onPress={() => handleSelectBlockPreset(pr.id)}
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: isSelected ? activeBg : surfaceBg,
                            borderColor: isSelected ? activeBg : subtleBorder,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            { color: isSelected ? activeText : textPrimary },
                          ]}
                        >
                          {pr.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.sectionLabel, { color: textMuted, marginTop: 4 }]}>
                  TÊN SƠ ĐỒ & CHUỖI KHỐI (DẠNG A -&gt; B -&gt; C -&gt; D)
                </Text>
                <TextInput
                  value={blockTitleInput}
                  onChangeText={setBlockTitleInput}
                  placeholder="Tên sơ đồ khối..."
                  placeholderTextColor={textMuted}
                  style={[
                    styles.textField,
                    { backgroundColor: innerBg, borderColor: borderCol, color: textPrimary },
                  ]}
                />
                <TextInput
                  value={blockChainInput}
                  onChangeText={setBlockChainInput}
                  placeholder="VD: Cảm biến DHT22 -> ESP32 -> MQTT -> App"
                  placeholderTextColor={textMuted}
                  style={[
                    styles.textField,
                    {
                      backgroundColor: innerBg,
                      borderColor: borderCol,
                      color: textPrimary,
                      fontFamily: MONO_FONT,
                    },
                  ]}
                />
              </View>
            ) : null}

            {/* Live Schematic Preview Card */}
            <McuSchematicCard
              result={activeResult}
              theme={theme}
              inModal
              isDesktop
              pinSearchQuery={activeTab === 'pinout' ? pinSearch : ''}
            />
          </ScrollView>

          {/* Footer Action */}
          {onSendToChat ? (
            <View style={[styles.footer, { borderTopColor: subtleBorder, backgroundColor: surfaceBg }]}>
              <Pressable
                onPress={handleSendToJarvis}
                style={({ pressed }) => [
                  styles.sendBtn,
                  { backgroundColor: activeBg },
                  pressed && { opacity: 0.85 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.sendBtnText, { color: activeText }]}>
                  Gửi sang J.A.R.V.I.S. viết code &amp; giải thích
                </Text>
                <ArrowUpRight size={14} color={activeText} />
              </Pressable>
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalShell: {
    width: '100%',
    maxWidth: 780,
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
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  modalSubtitle: {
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
    flexWrap: 'wrap',
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  tabPillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  bodyScroll: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
    gap: 12,
  },
  controlBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  choiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  choiceChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  textField: {
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  sendBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
