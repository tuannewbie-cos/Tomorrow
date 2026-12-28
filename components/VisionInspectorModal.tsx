// components/VisionInspectorModal.tsx — Tomorrow v4.43 (Day 47 — Phase 4 Vision Lab)
// Interactive 0-Token Specialized Vision Inspector Studio & ROI Cropper Modal
// Strict Ember Monochrome Dark/Light (DESIGN.md), Esc to close, works cleanly in 1–4 tab Split Screen.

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
  Upload,
  Crop,
  RotateCcw,
  ArrowUpRight,
  ShieldCheck,
  ScanSearch,
  Eye,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode, DARK_THEME } from '../constants/theme';
import { compressImageForVision, cleanBase64 } from '../utils/imageOptimizer';
import { runLocalOcr } from '../services/tesseractOcrService';
import {
  CIRCUIT_SAFETY_CHECKLIST,
  cropImageRegionToDataUrl,
  normalizeRoiRect,
  runVisionInspectorPrecheck,
  type InspectorMode,
  type NormalizedRoiRect,
  type VisionInspectorPrecheck,
} from '../services/visionInspectorService';
import type { InspectorForcedOption } from '../services/visionInspectorRouter';

export interface VisionInspectorSubmitPayload {
  promptText: string;
  imageBase64: string;
  imageUri: string;
  forcedMode: InspectorForcedOption;
  roiApplied: boolean;
}

export interface VisionInspectorModalProps {
  visible: boolean;
  onClose: () => void;
  theme?: ThemeColors;
  themeMode?: ThemeMode;
  initialImageDataUrl?: string | null;
  initialPrompt?: string;
  initialMode?: InspectorForcedOption;
  onSubmitToJarvis?: (payload: VisionInspectorSubmitPayload) => void;
}

const MODE_OPTIONS: Array<{ id: InspectorForcedOption; label: string }> = [
  { id: 'AUTO', label: 'Tự động' },
  { id: 'CIRCUIT_BREADBOARD', label: 'Mạch & Breadboard' },
  { id: 'FINANCE_CHART', label: 'Biểu đồ Chứng khoán' },
  { id: 'MECHANICS_DIAGRAM', label: 'Sơ đồ Cơ học' },
];

const QUICK_PRESETS: Record<InspectorMode, string[]> = {
  CIRCUIT_BREADBOARD: [
    'Soi lỗi nối dây breadboard, kiểm tra ngắn mạch VCC-GND, phân cực LED và mức logic 3.3V/5V',
    'Liệt kê toàn bộ linh kiện nhìn thấy và chỉ từng bước sửa dây để mạch chạy đúng',
    'Kiểm tra rãnh giữa breadboard và điện trở hạn dòng có bị thiếu hoặc lệch hàng không',
  ],
  FINANCE_CHART: [
    'Phân tích cấu trúc xu hướng, hỗ trợ/kháng cự từ trục giá và lập kịch bản 2 chiều (Tăng/Giảm)',
    'Đọc các chỉ báo kỹ thuật thực sự có trên ảnh (MA/RSI/MACD/Vol) và chỉ rõ vùng vô hiệu',
    'Đánh giá rủi ro breakout giả / phân kỳ hiện tại trên biểu đồ này',
  ],
  MECHANICS_DIAGRAM: [
    'Phân tích giản đồ lực FBD đầy đủ, viết hệ phương trình cân bằng/chuyển động bằng KaTeX',
    'Đọc trục tọa độ, trích xuất các đại lượng trên hình và giải bài toán từng bước rõ ràng',
    'Kiểm tra xem còn thiếu dữ kiện hoặc lực ma sát/phản lực nào cần xác nhận trước khi tính',
  ],
};

export const VisionInspectorModal: React.FC<VisionInspectorModalProps> = ({
  visible,
  onClose,
  theme = DARK_THEME,
  initialImageDataUrl,
  initialPrompt,
  initialMode = 'AUTO',
  onSubmitToJarvis,
}) => {
  const isDark = theme.mode === 'dark';

  const [selectedMode, setSelectedMode] = useState<InspectorForcedOption>(initialMode);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(initialImageDataUrl || null);
  const [fileName, setFileName] = useState<string>('');
  const [roiRect, setRoiRect] = useState<NormalizedRoiRect | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [precheck, setPrecheck] = useState<VisionInspectorPrecheck | null>(null);
  const [ocrPreview, setOcrPreview] = useState<string>('');
  const [isScanningOcr, setIsScanningOcr] = useState<boolean>(false);
  const [questionText, setQuestionText] = useState<string>(initialPrompt || '');
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const fileInputRef = useRef<any>(null);
  const imageStageRef = useRef<any>(null);

  const effectiveMode: InspectorMode =
    selectedMode === 'AUTO' ? 'CIRCUIT_BREADBOARD' : selectedMode;

  const runLocalPrecheck = useCallback(
    async (
      targetUrl: string | null,
      modeOpt: InspectorForcedOption,
      ocrText: string,
      promptStr: string,
      hasRoi: boolean
    ) => {
      if (!targetUrl) {
        setPrecheck(null);
        return;
      }
      const resolvedMode: InspectorMode =
        modeOpt === 'AUTO' ? 'CIRCUIT_BREADBOARD' : modeOpt;
      try {
        const out = await runVisionInspectorPrecheck({
          mode: resolvedMode,
          imageDataUrl: targetUrl,
          ocrText,
          userPrompt: promptStr,
          roiApplied: hasRoi,
        });
        setPrecheck(out.precheck);
        if (out.maskedOcrText) {
          setOcrPreview(out.maskedOcrText);
        }
      } catch {
        // graceful fallback
      }
    },
    []
  );

  // Sync initial props whenever modal opens
  useEffect(() => {
    if (!visible) return;
    if (initialMode) setSelectedMode(initialMode);
    if (initialPrompt !== undefined) setQuestionText(initialPrompt);
    if (initialImageDataUrl) {
      setImageDataUrl(initialImageDataUrl);
      setFileName('Ảnh đang chờ từ PromptBox');
      setRoiRect(null);
      void runLocalPrecheck(
        initialImageDataUrl,
        initialMode || 'AUTO',
        '',
        initialPrompt || '',
        false
      );
    }
  }, [visible, initialImageDataUrl, initialPrompt, initialMode, runLocalPrecheck]);

  // Re-run fast local precheck (< 15ms) when mode or ROI changes
  useEffect(() => {
    if (!visible || !imageDataUrl) return;
    void runLocalPrecheck(imageDataUrl, selectedMode, ocrPreview, questionText, Boolean(roiRect));
  }, [visible, imageDataUrl, selectedMode, roiRect, runLocalPrecheck]);

  const loadImageFile = useCallback(
    async (file: File) => {
      if (!file || !file.type.startsWith('image/')) return;
      try {
        const opt = await compressImageForVision(file, 1400, 0.9);
        const url = opt.dataUrl || `data:${opt.mimeType};base64,${opt.base64}`;
        setImageDataUrl(url);
        setFileName(file.name || 'pasted-image.png');
        setRoiRect(null);
        setOcrPreview('');
        await runLocalPrecheck(url, selectedMode, '', questionText, false);
      } catch {
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const url = String(ev.target?.result || '');
          if (url.startsWith('data:image/')) {
            setImageDataUrl(url);
            setFileName(file.name || 'image.png');
            setRoiRect(null);
            setOcrPreview('');
            await runLocalPrecheck(url, selectedMode, '', questionText, false);
          }
        };
        reader.readAsDataURL(file);
      }
    },
    [selectedMode, questionText, runLocalPrecheck]
  );

  // Esc to close + Cmd+V paste image while modal is open
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const onPaste = (e: ClipboardEvent) => {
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
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('paste', onPaste);
    };
  }, [visible, onClose, loadImageFile]);

  const handleQuickLocalOcr = async () => {
    if (!imageDataUrl || isScanningOcr) return;
    setIsScanningOcr(true);
    try {
      const targetUrl = roiRect ? await cropImageRegionToDataUrl(imageDataUrl, roiRect) : imageDataUrl;
      const ocr = await runLocalOcr(targetUrl, { languages: 'vie+eng' });
      const text = ocr.ok ? ocr.text : '';
      await runLocalPrecheck(imageDataUrl, selectedMode, text, questionText, Boolean(roiRect));
    } catch {
      // ignore
    } finally {
      setIsScanningOcr(false);
    }
  };

  // Web interactive pointer drag ROI cropper
  const getRelativePoint = (e: any): { x: number; y: number } | null => {
    const el = imageStageRef.current;
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x: rx, y: ry };
  };

  const handlePointerDown = (e: any) => {
    if (!imageDataUrl) return;
    const pt = getRelativePoint(e);
    if (!pt) return;
    setDragStart(pt);
    setRoiRect(normalizeRoiRect({ x: pt.x, y: pt.y, width: 0.05, height: 0.05 }));
  };

  const handlePointerMove = (e: any) => {
    if (!dragStart) return;
    const pt = getRelativePoint(e);
    if (!pt) return;
    const x = Math.min(dragStart.x, pt.x);
    const y = Math.min(dragStart.y, pt.y);
    const width = Math.abs(pt.x - dragStart.x);
    const height = Math.abs(pt.y - dragStart.y);
    setRoiRect(normalizeRoiRect({ x, y, width, height }));
  };

  const handlePointerUp = () => {
    if (!dragStart) return;
    setDragStart(null);
    if (roiRect && roiRect.width <= 0.06 && roiRect.height <= 0.06) {
      setRoiRect(null);
    }
  };

  const handleSubmit = async () => {
    if (!imageDataUrl || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const hasRoi = Boolean(roiRect);
      const finalDataUrl = roiRect
        ? await cropImageRegionToDataUrl(imageDataUrl, roiRect)
        : imageDataUrl;
      const finalBase64 = cleanBase64(finalDataUrl);
      const defaultPrompt = QUICK_PRESETS[effectiveMode][0];
      const finalPrompt = questionText.trim() || defaultPrompt;

      onClose();
      onSubmitToJarvis?.({
        promptText: finalPrompt,
        imageBase64: finalBase64,
        imageUri: finalDataUrl,
        forcedMode: selectedMode,
        roiApplied: hasRoi,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!visible) return null;

  const backdropBg = isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.42)';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const panelBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeFg = isDark ? '#0B0B0D' : '#FFFFFF';
  const emberBorder = isDark ? '#E8733A' : '#C84B11';

  const activePresets = QUICK_PRESETS[effectiveMode];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: backdropBg }]}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[styles.modalCard, { backgroundColor: modalBg, borderColor: borderCol }]}
        >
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
              <ScanSearch size={17} color={primaryText} strokeWidth={2} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: primaryText }]}>
                  Soi Ảnh Chuyên ngành — Circuit • Chart • Mechanics
                </Text>
                <Text style={[styles.subtitle, { color: secondaryText }]}>
                  Khoanh vùng ROI 0-token • Tiền phân tích cục bộ &lt; 15ms • Khóa giữ ảnh gốc Hybrid Vision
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
            {/* 4-Mode Selector Bar */}
            <View style={styles.modeRow}>
              {MODE_OPTIONS.map((opt) => {
                const selected = selectedMode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => setSelectedMode(opt.id)}
                    style={[
                      styles.modeBtn,
                      {
                        backgroundColor: selected ? activeBg : panelBg,
                        borderColor: selected ? activeBg : borderCol,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        { color: selected ? activeFg : primaryText },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Interactive Image Stage & 0-Token ROI Cropper */}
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
                styles.stageContainer,
                {
                  backgroundColor: panelBg,
                  borderColor: isDragOver ? primaryText : borderCol,
                },
              ]}
            >
              {imageDataUrl ? (
                <View style={{ gap: 8 }}>
                  <View style={styles.stageToolbar}>
                    <Text style={[styles.stageHint, { color: secondaryText }]} numberOfLines={1}>
                      {roiRect
                        ? `Vùng ROI: ${Math.round(roiRect.width * 100)}% × ${Math.round(roiRect.height * 100)}%`
                        : 'Kéo chuột trực tiếp trên ảnh để khoanh vùng soi cận cảnh (ROI)'}
                    </Text>
                    <View style={styles.stageToolsRight}>
                      {roiRect && (
                        <Pressable
                          onPress={() => setRoiRect(null)}
                          style={[
                            styles.smallBtn,
                            { borderColor: borderCol },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <RotateCcw size={11} color={primaryText} />
                          <Text style={[styles.smallBtnText, { color: primaryText }]}>
                            Đặt lại toàn cảnh
                          </Text>
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => fileInputRef.current?.click?.()}
                        style={[
                          styles.smallBtn,
                          { borderColor: borderCol },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Upload size={11} color={primaryText} />
                        <Text style={[styles.smallBtnText, { color: primaryText }]}>Đổi ảnh</Text>
                      </Pressable>
                      <Pressable
                        onPress={handleQuickLocalOcr}
                        disabled={isScanningOcr}
                        style={[
                          styles.smallBtn,
                          { borderColor: borderCol, opacity: isScanningOcr ? 0.55 : 1 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Eye size={11} color={primaryText} />
                        <Text style={[styles.smallBtnText, { color: primaryText }]}>
                          {isScanningOcr ? 'Đang quét OCR...' : 'Tiền quét OCR'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  {Platform.OS === 'web' ? (
                    <div
                      ref={imageStageRef}
                      onMouseDown={handlePointerDown}
                      onMouseMove={handlePointerMove}
                      onMouseUp={handlePointerUp}
                      onMouseLeave={handlePointerUp}
                      style={{
                        position: 'relative',
                        width: '100%',
                        maxHeight: 290,
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        overflow: 'hidden',
                        borderRadius: 10,
                        backgroundColor: isDark ? '#0D0D0F' : '#ECECEF',
                        cursor: 'crosshair',
                        userSelect: 'none',
                      }}
                    >
                      <img
                        src={imageDataUrl}
                        alt={fileName || 'Vision Inspector preview'}
                        draggable={false}
                        style={{
                          maxWidth: '100%',
                          maxHeight: 290,
                          width: '100%',
                          height: 'auto',
                          objectFit: 'contain',
                          display: 'block',
                          pointerEvents: 'none',
                        }}
                      />
                      {roiRect && (
                        <div
                          style={{
                            position: 'absolute',
                            left: `${roiRect.x * 100}%`,
                            top: `${roiRect.y * 100}%`,
                            width: `${roiRect.width * 100}%`,
                            height: `${roiRect.height * 100}%`,
                            border: `2px solid ${emberBorder}`,
                            backgroundColor: 'rgba(232, 115, 58, 0.14)',
                            boxSizing: 'border-box',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                    </div>
                  ) : (
                    <Image
                      source={{ uri: imageDataUrl }}
                      style={{ width: '100%', height: 220, borderRadius: 10 }}
                      resizeMode="contain"
                    />
                  )}
                </View>
              ) : (
                <Pressable
                  onPress={() => fileInputRef.current?.click?.()}
                  style={[
                    styles.dropEmptyInner,
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Crop size={22} color={secondaryText} strokeWidth={1.8} />
                  <Text style={[styles.dropTitle, { color: primaryText }]}>
                    Dán ảnh (Cmd + V), kéo-thả hoặc chọn ảnh Mạch / Biểu đồ / Cơ học
                  </Text>
                  <Text style={[styles.dropSub, { color: secondaryText }]}>
                    Xử lý 100% cục bộ trên RAM — kéo chuột khoanh vùng cận cảnh trước khi gửi AI
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Local Precheck Summary Block (< 15ms, 0-Token) */}
            {precheck && (
              <View style={[styles.precheckBox, { backgroundColor: panelBg, borderColor: borderCol }]}>
                <View style={styles.precheckHeader}>
                  <Text style={[styles.sectionTitle, { color: primaryText }]}>
                    Tiền phân tích Cục bộ (0-Token)
                  </Text>
                  <Text style={[styles.metricBadge, { color: secondaryText }]}>
                    Độ nét: {precheck.quality.sharpnessScore}% • Sáng: {precheck.quality.brightnessMean}
                    {precheck.quality.isBlurry ? ' • ⚠ Mờ' : ''}
                  </Text>
                </View>

                {precheck.piiRedactedCount > 0 && (
                  <View style={styles.piiNotice}>
                    <ShieldCheck size={13} color={primaryText} />
                    <Text style={[styles.piiText, { color: primaryText }]}>
                      Đã tự động che {precheck.piiRedactedCount} mục PII nhạy cảm trong văn bản OCR
                    </Text>
                  </View>
                )}

                {precheck.mode === 'CIRCUIT_BREADBOARD' && (
                  <Text style={[styles.precheckLine, { color: secondaryText }]}>
                    Checklist ưu tiên:{' '}
                    {(precheck.signals.safetyChecklistFocus || CIRCUIT_SAFETY_CHECKLIST.slice(0, 3))
                      .slice(0, 3)
                      .join(' • ')}
                  </Text>
                )}
                {precheck.mode === 'FINANCE_CHART' && (
                  <Text style={[styles.precheckLine, { color: secondaryText }]}>
                    Tín hiệu nến: Xanh {Math.round((precheck.signals.bullishPixelRatio || 0) * 100)}% / Đỏ{' '}
                    {Math.round((precheck.signals.bearishPixelRatio || 0) * 100)}%
                    {precheck.signals.hasSubPanelIndicator ? ' • Phát hiện khung chỉ báo phụ (Vol/RSI/MACD)' : ''}
                    {precheck.signals.detectedTicker ? ` • Mã: ${precheck.signals.detectedTicker}` : ''}
                  </Text>
                )}
                {precheck.mode === 'MECHANICS_DIAGRAM' && (
                  <Text style={[styles.precheckLine, { color: secondaryText }]}>
                    Mật độ nét kỹ thuật: {Math.round((precheck.signals.lineArtDensity || 0) * 100)}%
                    {precheck.signals.hasCoordinateAxes ? ' • Có hệ trục tọa độ' : ''}
                    {precheck.signals.diagramTypeHint ? ` • Dạng: ${precheck.signals.diagramTypeHint}` : ''}
                  </Text>
                )}

                {ocrPreview ? (
                  <Text style={[styles.ocrSnippet, { color: primaryText, borderColor: borderCol }]} numberOfLines={3}>
                    OCR (đã che PII): {ocrPreview}
                  </Text>
                ) : null}
              </View>
            )}

            {/* 3 Quick Presets adapted to active tab */}
            <View style={{ gap: 6 }}>
              <Text style={[styles.sectionTitle, { color: secondaryText }]}>
                Câu hỏi soi nhanh theo chuyên ngành
              </Text>
              <View style={styles.presetsColumn}>
                {activePresets.map((preset, idx) => (
                  <Pressable
                    key={`preset-${idx}`}
                    onPress={() => setQuestionText(preset)}
                    style={[
                      styles.presetPill,
                      {
                        backgroundColor: panelBg,
                        borderColor: questionText === preset ? primaryText : borderCol,
                      },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.presetText, { color: primaryText }]} numberOfLines={2}>
                      {preset}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* 1-Line Custom Question Input */}
            <TextInput
              value={questionText}
              onChangeText={setQuestionText}
              placeholder="Hoặc nhập câu hỏi soi cụ thể của bạn (tùy chọn)..."
              placeholderTextColor={secondaryText}
              style={[
                styles.questionInput,
                {
                  backgroundColor: panelBg,
                  borderColor: borderCol,
                  color: primaryText,
                },
              ]}
            />
          </ScrollView>

          {/* Footer Submit Button */}
          <View style={[styles.footer, { borderTopColor: borderCol }]}>
            <Text style={[styles.footerMeta, { color: secondaryText }]} numberOfLines={1}>
              {roiRect ? 'Sẽ gửi ảnh cắt cận cảnh ROI + Hybrid Vision' : 'Sẽ gửi toàn cảnh ảnh gốc + Hybrid Vision'}
            </Text>
            <Pressable
              onPress={handleSubmit}
              disabled={!imageDataUrl || isSubmitting}
              style={[
                styles.submitBtn,
                {
                  backgroundColor: activeBg,
                  opacity: imageDataUrl && !isSubmitting ? 1 : 0.45,
                },
                Platform.OS === 'web' && ({ cursor: imageDataUrl ? 'pointer' : 'default' } as any),
              ]}
            >
              <Text style={[styles.submitBtnText, { color: activeFg }]}>
                🔬 Gửi sang J.A.R.V.I.S. Soi Chuyên sâu
              </Text>
              <ArrowUpRight size={14} color={activeFg} />
            </Pressable>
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
    maxWidth: 780,
    maxHeight: '92%',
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
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  modeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stageContainer: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 12,
  },
  stageToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stageHint: {
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1,
    minWidth: 160,
  },
  stageToolsRight: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  smallBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dropEmptyInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 22,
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
  precheckBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 11,
    gap: 6,
  },
  precheckHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricBadge: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  piiNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  piiText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  precheckLine: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  ocrSnippet: {
    fontSize: 11.5,
    lineHeight: 16,
    borderTopWidth: 1,
    paddingTop: 6,
  },
  presetsColumn: {
    gap: 6,
  },
  presetPill: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  questionInput: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerMeta: {
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1,
    minWidth: 140,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  submitBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});

export default VisionInspectorModal;
