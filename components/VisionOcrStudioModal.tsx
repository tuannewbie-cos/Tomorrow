// components/VisionOcrStudioModal.tsx — Tomorrow v4.42 (Day 46 — Phase 4 Vision Lab)
// 100% Local 0-Token Vision OCR & 6-Category Classifier Studio Modal
// Strict Ember Monochrome Dark/Light (DESIGN.md), maxWidth: 720, Esc to close, RAM Worker Control.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  Image,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  Eye,
  Upload,
  Copy,
  Check,
  Trash2,
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode, DARK_THEME } from '../constants/theme';
import { compressImageForVision } from '../utils/imageOptimizer';
import { copyToClipboard } from './RichMarkdownView';
import {
  getOcrMemoryTelemetry,
  terminateOcrWorker,
  type OcrMemoryTelemetry,
} from '../services/tesseractOcrService';
import {
  runVisionOcrPipeline,
  type VisionOcrPipelineResult,
} from '../services/visionOcrRouter';

export interface VisionOcrStudioModalProps {
  visible: boolean;
  onClose: () => void;
  theme?: ThemeColors;
  themeMode?: ThemeMode;
  onSendToJarvis?: (promptText: string, ocrMeta?: VisionOcrPipelineResult) => void;
}

export const VisionOcrStudioModal: React.FC<VisionOcrStudioModalProps> = ({
  visible,
  onClose,
  theme = DARK_THEME,
  onSendToJarvis,
}) => {
  const isDark = theme.mode === 'dark';
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [languages, setLanguages] = useState<'vie+eng' | 'eng'>('vie+eng');
  const [autoInvertDark, setAutoInvertDark] = useState<boolean>(true);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [progressStage, setProgressStage] = useState<string>('');
  const [result, setResult] = useState<VisionOcrPipelineResult | null>(null);
  const [editableText, setEditableText] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<OcrMemoryTelemetry>(() => getOcrMemoryTelemetry());

  const fileInputRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const refreshTelemetry = useCallback(() => {
    setTelemetry(getOcrMemoryTelemetry());
  }, []);

  const executeScan = useCallback(
    async (
      targetDataUrl: string,
      targetFileName: string,
      lang: 'vie+eng' | 'eng',
      useAutoInvert: boolean
    ) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsScanning(true);
      setProgressPct(4);
      setProgressStage('Đang phân tích hình ảnh cục bộ...');
      setResult(null);

      try {
        const res = await runVisionOcrPipeline({
          userText: '/ocr',
          imageDataUrl: targetDataUrl,
          fileName: targetFileName,
          languagesOverride: lang,
          invertOverride: useAutoInvert ? undefined : false,
          signal: controller.signal,
          recordQuota: true,
          onProgress: (pct, label) => {
            setProgressPct(Math.max(0, Math.min(100, Math.round(pct))));
            setProgressStage(label);
          },
        });
        if (!controller.signal.aborted && res) {
          setResult(res);
          setEditableText(res.maskedOcrText || '');
          setProgressPct(100);
          setProgressStage('Hoàn tất quét cục bộ (0-token)');
        }
      } catch {
        // graceful fallback handled inside pipeline
      } finally {
        if (!controller.signal.aborted) {
          setIsScanning(false);
        }
        refreshTelemetry();
      }
    },
    [refreshTelemetry]
  );

  const loadImageFile = useCallback(
    async (file: File) => {
      if (!file || !file.type.startsWith('image/')) return;
      try {
        const compressed = await compressImageForVision(file, 1400, 0.9);
        const url = compressed.dataUrl || `data:${compressed.mimeType};base64,${compressed.base64}`;
        setImageDataUrl(url);
        setFileName(file.name || 'pasted-image.png');
        await executeScan(url, file.name || 'pasted-image.png', languages, autoInvertDark);
      } catch {
        // fallback reader
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const url = String(ev.target?.result || '');
          if (url.startsWith('data:image/')) {
            setImageDataUrl(url);
            setFileName(file.name || 'image.png');
            await executeScan(url, file.name || 'image.png', languages, autoInvertDark);
          }
        };
        reader.readAsDataURL(file);
      }
    },
    [executeScan, languages, autoInvertDark]
  );

  // Esc to close + Cmd+V paste image while modal is visible
  useEffect(() => {
    if (!visible) return;
    refreshTelemetry();
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) {
            e.preventDefault();
            void loadImageFile(f);
            break;
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('paste', handlePaste);
    };
  }, [visible, onClose, loadImageFile, refreshTelemetry]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleReleaseRam = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsScanning(false);
    await terminateOcrWorker('manual');
    refreshTelemetry();
  };

  const handleCopyText = async () => {
    if (!editableText.trim()) return;
    const ok = await copyToClipboard(editableText.trim());
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleSendToJarvis = () => {
    const clean = editableText.trim();
    if (!clean) return;
    const catLabel = result?.classification?.categoryLabelVi || 'Vision OCR';
    const prompt = `[Trích xuất OCR cục bộ — ${catLabel}]\n${clean}\n\nHãy phân tích và giải quyết chi tiết nội dung trên giúp mình.`;
    onClose();
    onSendToJarvis?.(prompt, result || undefined);
  };

  // Ember Monochrome surface tokens
  const backdropBg = isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.42)';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const panelBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';
  const activeBtnBg = isDark ? '#F4F4F5' : '#111113';
  const activeBtnFg = isDark ? '#0B0B0D' : '#FFFFFF';

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: backdropBg }]}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.modalCard,
            {
              backgroundColor: modalBg,
              borderColor: borderCol,
            },
          ]}
        >
          {/* Hidden local image input */}
          {Platform.OS === 'web' && (
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e: any) => {
                const file = e.target?.files?.[0];
                if (file) void loadImageFile(file);
                if (e.target) e.target.value = '';
              }}
            />
          )}

          {/* Header */}
          <View style={[styles.header, { borderBottomColor: borderCol }]}>
            <View style={styles.headerTitleGroup}>
              <Eye size={17} color={primaryText} strokeWidth={2} />
              <View>
                <Text style={[styles.title, { color: primaryText }]}>
                  Vision Lab — Quét OCR & Phân loại Ảnh (0-Token)
                </Text>
                <Text style={[styles.subtitle, { color: secondaryText }]}>
                  100% cục bộ trên RAM • Tự động đảo màu nền tối • Lọc PII trước khi gửi AI
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                { borderColor: borderCol },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
              hitSlop={8}
            >
              <X size={15} color={secondaryText} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Controls Row */}
            <View style={styles.controlsRow}>
              <View style={styles.controlGroup}>
                <Text style={[styles.controlLabel, { color: secondaryText }]}>Ngôn ngữ:</Text>
                {(['vie+eng', 'eng'] as const).map((langOpt) => {
                  const selected = languages === langOpt;
                  return (
                    <Pressable
                      key={langOpt}
                      onPress={() => {
                        setLanguages(langOpt);
                        if (imageDataUrl) {
                          void executeScan(imageDataUrl, fileName, langOpt, autoInvertDark);
                        }
                      }}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: selected ? activeBtnBg : panelBg,
                          borderColor: selected ? activeBtnBg : borderCol,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipBtnText,
                          { color: selected ? activeBtnFg : primaryText },
                        ]}
                      >
                        {langOpt === 'vie+eng' ? 'Việt + Anh' : 'Chỉ Anh'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => {
                  const next = !autoInvertDark;
                  setAutoInvertDark(next);
                  if (imageDataUrl) {
                    void executeScan(imageDataUrl, fileName, languages, next);
                  }
                }}
                style={[
                  styles.chipBtn,
                  {
                    backgroundColor: autoInvertDark ? activeBtnBg : panelBg,
                    borderColor: autoInvertDark ? activeBtnBg : borderCol,
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text
                  style={[
                    styles.chipBtnText,
                    { color: autoInvertDark ? activeBtnFg : primaryText },
                  ]}
                >
                  Đảo màu nền tối: {autoInvertDark ? 'Bật' : 'Tắt'}
                </Text>
              </Pressable>
            </View>

            {/* Drop / Paste / File Picker Zone */}
            <View
              {...(Platform.OS === 'web'
                ? ({
                    onDragOver: (e: any) => {
                      e.preventDefault();
                      setIsDragOver(true);
                    },
                    onDragLeave: () => setIsDragOver(false),
                    onDrop: (e: any) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      const f = e.dataTransfer?.files?.[0];
                      if (f) void loadImageFile(f);
                    },
                  } as any)
                : {})}
              style={[
                styles.dropZone,
                {
                  backgroundColor: panelBg,
                  borderColor: isDragOver ? primaryText : borderCol,
                },
              ]}
            >
              {imageDataUrl ? (
                <View style={styles.previewRow}>
                  <Image
                    source={{ uri: imageDataUrl }}
                    style={styles.previewThumb}
                    resizeMode="contain"
                  />
                  <View style={styles.previewInfo}>
                    <Text style={[styles.fileNameText, { color: primaryText }]} numberOfLines={1}>
                      {fileName || 'Ảnh trên RAM'}
                    </Text>
                    <View style={styles.previewActions}>
                      <Pressable
                        onPress={() => fileInputRef.current?.click?.()}
                        style={[
                          styles.smallBtn,
                          { borderColor: borderCol },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Upload size={12} color={primaryText} />
                        <Text style={[styles.smallBtnText, { color: primaryText }]}>Đổi ảnh</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          void executeScan(imageDataUrl, fileName, languages, autoInvertDark)
                        }
                        style={[
                          styles.smallBtn,
                          { borderColor: borderCol },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <RefreshCw size={12} color={primaryText} />
                        <Text style={[styles.smallBtnText, { color: primaryText }]}>Quét lại</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => fileInputRef.current?.click?.()}
                  style={[
                    styles.dropEmptyInner,
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Upload size={20} color={secondaryText} strokeWidth={1.8} />
                  <Text style={[styles.dropTitle, { color: primaryText }]}>
                    Dán ảnh (Cmd + V), kéo-thả hoặc bấm chọn tệp ảnh
                  </Text>
                  <Text style={[styles.dropSub, { color: secondaryText }]}>
                    Chỉ đọc trên RAM cục bộ — 0 tải lên cloud cho tới khi bạn bấm Gửi
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Progress Bar */}
            {isScanning && (
              <View style={[styles.progressCard, { backgroundColor: panelBg, borderColor: borderCol }]}>
                <View style={styles.progressHeader}>
                  <Text style={[styles.progressLabel, { color: primaryText }]} numberOfLines={1}>
                    {progressStage || 'Đang quét OCR cục bộ...'}
                  </Text>
                  <Text style={[styles.progressPct, { color: secondaryText }]}>
                    {progressPct}%
                  </Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: borderCol }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.max(4, progressPct)}%` as any,
                        backgroundColor: primaryText,
                      },
                    ]}
                  />
                </View>
              </View>
            )}

            {/* 6-Category Classification & Metrics Summary */}
            {result && (
              <View style={[styles.statsGrid, { backgroundColor: panelBg, borderColor: borderCol }]}>
                <View style={styles.statCell}>
                  <Text style={[styles.statLabel, { color: secondaryText }]}>Phân loại 6 nhóm</Text>
                  <Text style={[styles.statValue, { color: primaryText }]}>
                    {result.classification.categoryLabelVi}
                  </Text>
                </View>
                <View style={styles.statCell}>
                  <Text style={[styles.statLabel, { color: secondaryText }]}>Độ tin cậy OCR</Text>
                  <Text style={[styles.statValue, { color: primaryText }]}>
                    {result.ocrResult.confidence}% ({result.ocrResult.durationMs}ms)
                  </Text>
                </View>
                <View style={styles.statCell}>
                  <Text style={[styles.statLabel, { color: secondaryText }]}>Nhánh chuyên môn</Text>
                  <Text style={[styles.statValue, { color: primaryText }]}>
                    {result.classification.suggestedSubDomain}
                  </Text>
                </View>
                <View style={styles.statCell}>
                  <Text style={[styles.statLabel, { color: secondaryText }]}>Tiết kiệm Vision</Text>
                  <Text style={[styles.statValue, { color: primaryText }]}>
                    {result.estimatedTokensSaved > 0
                      ? `~${result.estimatedTokensSaved} token`
                      : 'Giữ Hybrid Vision'}
                  </Text>
                </View>
                {result.piiResult.totalMasked > 0 && (
                  <View style={[styles.piiRow, { borderTopColor: borderCol }]}>
                    <ShieldCheck size={13} color={primaryText} />
                    <Text style={[styles.piiText, { color: primaryText }]}>
                      PII Shield đã che {result.piiResult.totalMasked} mục nhạy cảm:{' '}
                      {result.piiResult.redactionSummary.join(', ')}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* Editable OCR Text Area */}
            <View style={styles.editorSection}>
              <View style={styles.editorHeader}>
                <Text style={[styles.editorLabel, { color: secondaryText }]}>
                  Văn bản OCR đã trích xuất (có thể chỉnh sửa tay trước khi gửi)
                </Text>
                <Text style={[styles.editorCount, { color: secondaryText }]}>
                  {editableText.length} ký tự
                </Text>
              </View>
              <TextInput
                multiline
                value={editableText}
                onChangeText={setEditableText}
                placeholder="Kết quả OCR sẽ hiện tại đây sau khi dán hoặc chọn ảnh..."
                placeholderTextColor={secondaryText}
                style={[
                  styles.editorInput,
                  {
                    backgroundColor: panelBg,
                    borderColor: borderCol,
                    color: primaryText,
                  },
                ]}
              />
            </View>
          </ScrollView>

          {/* Footer: RAM Worker Telemetry + Final 2 Actions */}
          <View style={[styles.footer, { borderTopColor: borderCol }]}>
            <View style={styles.ramRow}>
              <Text style={[styles.ramText, { color: secondaryText }]} numberOfLines={1}>
                OCR Worker: {telemetry.state} • {telemetry.estimatedHeapMb} MB RAM
                {telemetry.totalRuns > 0 ? ` • ${telemetry.totalRuns} lượt` : ''}
              </Text>
              <Pressable
                onPress={handleReleaseRam}
                style={[
                  styles.ramReleaseBtn,
                  { borderColor: borderCol, backgroundColor: panelBg },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Trash2 size={12} color={primaryText} />
                <Text style={[styles.ramReleaseText, { color: primaryText }]}>
                  Giải phóng RAM OCR (0 MB)
                </Text>
              </Pressable>
            </View>

            <View style={styles.finalActions}>
              <Pressable
                onPress={handleCopyText}
                disabled={!editableText.trim()}
                style={[
                  styles.secondaryActionBtn,
                  {
                    borderColor: borderCol,
                    opacity: editableText.trim() ? 1 : 0.45,
                  },
                  Platform.OS === 'web' && ({ cursor: editableText.trim() ? 'pointer' : 'default' } as any),
                ]}
              >
                {copied ? <Check size={14} color={primaryText} /> : <Copy size={14} color={primaryText} />}
                <Text style={[styles.secondaryActionText, { color: primaryText }]}>
                  {copied ? 'Đã sao chép' : 'Sao chép văn bản'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleSendToJarvis}
                disabled={!editableText.trim()}
                style={[
                  styles.primaryActionBtn,
                  {
                    backgroundColor: activeBtnBg,
                    opacity: editableText.trim() ? 1 : 0.45,
                  },
                  Platform.OS === 'web' && ({ cursor: editableText.trim() ? 'pointer' : 'default' } as any),
                ]}
              >
                <Text style={[styles.primaryActionText, { color: activeBtnFg }]}>
                  Gửi J.A.R.V.I.S. xử lý
                </Text>
                <ArrowUpRight size={14} color={activeBtnFg} />
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '90%',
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
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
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
  scrollBody: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  controlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dropZone: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 14,
  },
  dropEmptyInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 6,
  },
  dropTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  dropSub: {
    fontSize: 12,
    textAlign: 'center',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewThumb: {
    width: 84,
    height: 64,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  previewInfo: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  fileNameText: {
    fontSize: 13,
    fontWeight: '600',
  },
  previewActions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  smallBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  progressCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  progressPct: {
    fontSize: 12,
    fontWeight: '600',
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
  statsGrid: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCell: {
    minWidth: 130,
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  statValue: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  piiRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  piiText: {
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1,
  },
  editorSection: {
    gap: 6,
  },
  editorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  editorLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  editorCount: {
    fontSize: 11.5,
  },
  editorInput: {
    minHeight: 130,
    maxHeight: 220,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    fontSize: 13,
    lineHeight: 19,
    textAlignVertical: 'top',
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  ramRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ramText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  ramReleaseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  ramReleaseText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  finalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  primaryActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

export default VisionOcrStudioModal;
