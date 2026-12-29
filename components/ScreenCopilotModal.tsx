// components/ScreenCopilotModal.tsx — Tomorrow v4.44 (Day 48 — Phase 4 Vision Lab)
// Ember Monochrome Screen Co-Pilot Capture Studio (strictly DESIGN.md Dark/Light)
// - 100% RAM-only transient capture (0% background recording, 0% AsyncStorage image persistence)
// - Zero-Leak 1-Shot (auto track.stop() < 150ms) & Pinned Window (10-min idle watchdog + instant Stop)
// - Native macOS WKWebView Clipboard Fallback (Cmd+Ctrl+Shift+4 -> Cmd+V) + File Picker
// - Interactive Monochrome Canvas: ROI Cropper + Pixel-Level Privacy Redaction (#121212 REDACTED)
// - Automatic Secret/PII Leak Warning Strip + 4-Workspace Auto-Classifier + Day 47 Inspector Bridge

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import {
  X,
  Monitor,
  Pin,
  Square,
  Clipboard,
  Upload,
  Crop,
  EyeOff,
  RotateCcw,
  Undo2,
  ShieldAlert,
  ArrowUpRight,
  ScanSearch,
  RefreshCw,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode, DARK_THEME } from '../constants/theme';
import {
  SCREEN_WORKSPACE_LABELS_VI,
  detectScreenCaptureCapability,
  detectWorkspaceAppContext,
  detectWorkspaceAppContextFromFrame,
  renderProcessedScreenFrame,
  sanitizeNormalizedBox,
  scanTextForSecretLeaks,
  screenCopilotController,
  type NormalizedBox,
  type ScreenCaptureMethod,
  type ScreenCapturedFrame,
  type ScreenControllerState,
  type ScreenWorkspaceDetection,
  type ScreenWorkspaceKind,
  type SecretLeakScanResult,
} from '../services/screenCopilotService';
import type { ScreenCopilotUserSendMode } from '../services/screenCopilotRouter';
import { runLocalOcr } from '../services/tesseractOcrService';
import type { InspectorForcedOption } from '../services/visionInspectorRouter';

export interface ScreenCopilotSubmitPayload {
  promptText: string;
  imageBase64: string;
  imageDataUrl: string;
  workspace: ScreenWorkspaceKind;
  captureMethod: ScreenCaptureMethod;
  windowLabel?: string;
  width: number;
  height: number;
  roiApplied: boolean;
  redactionCount: number;
  secretAlertMasked: boolean;
  preferredSendMode: ScreenCopilotUserSendMode;
  hasChartOrDiagram: boolean;
  recommendInspectorBridge: boolean;
  frameDeltaPct?: number;
  preOcrText?: string;
  preOcrConfidence?: number;
}

export interface ScreenCopilotInspectorBridgePayload {
  imageDataUrl: string;
  prompt: string;
  mode: InspectorForcedOption;
}

export interface ScreenCopilotModalProps {
  visible: boolean;
  onClose: () => void;
  theme?: ThemeColors;
  themeMode?: ThemeMode;
  initialPrompt?: string;
  initialWorkspaceHint?: ScreenWorkspaceKind;
  onSubmitToTomorrow?: (payload: ScreenCopilotSubmitPayload) => void;
  onBridgeToVisionInspector?: (payload: ScreenCopilotInspectorBridgePayload) => void;
}

type CanvasToolMode = 'ROI' | 'REDACT';

const WORKSPACE_PILLS: Array<{ id: ScreenWorkspaceKind; label: string }> = [
  { id: 'IDE_CODE', label: 'VS Code / IDE' },
  { id: 'EDA_CAD_CIRCUIT', label: 'KiCad / Mạch' },
  { id: 'SPREADSHEET_FINANCE', label: 'Excel / Bảng tính' },
  { id: 'LECTURE_SLIDE_DOC', label: 'Bài giảng / Slide' },
  { id: 'GENERAL_WINDOW', label: 'Cửa sổ chung' },
];

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const isHovered = (state: PressableStateCallbackType): boolean =>
  Boolean((state as WebPressableState).hovered);
const webCursor = (kind: 'pointer' | 'not-allowed' = 'pointer'): ViewStyle | false =>
  Platform.OS === 'web' && ({ cursor: kind } as unknown as ViewStyle);

export const ScreenCopilotModal: React.FC<ScreenCopilotModalProps> = ({
  visible,
  onClose,
  theme = DARK_THEME,
  initialPrompt,
  initialWorkspaceHint,
  onSubmitToTomorrow,
  onBridgeToVisionInspector,
}) => {
  const isDark = theme.mode === 'dark';

  const capability = useMemo(() => detectScreenCaptureCapability(), []);

  const [controllerState, setControllerState] = useState<ScreenControllerState>(() =>
    screenCopilotController.getState()
  );
  const [capturedFrame, setCapturedFrame] = useState<ScreenCapturedFrame | null>(null);
  const [detection, setDetection] = useState<ScreenWorkspaceDetection | null>(null);
  const [workspace, setWorkspace] = useState<ScreenWorkspaceKind>(
    initialWorkspaceHint || 'GENERAL_WINDOW'
  );
  const [sendMode, setSendMode] = useState<ScreenCopilotUserSendMode>('AUTO');
  const [toolMode, setToolMode] = useState<CanvasToolMode>('ROI');
  const [roiBox, setRoiBox] = useState<NormalizedBox | null>(null);
  const [redactionBoxes, setRedactionBoxes] = useState<NormalizedBox[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [draftBox, setDraftBox] = useState<NormalizedBox | null>(null);

  const [preOcrText, setPreOcrText] = useState<string>('');
  const [preOcrConfidence, setPreOcrConfidence] = useState<number>(0);
  const [isScanningOcr, setIsScanningOcr] = useState<boolean>(false);
  const [secretScan, setSecretScan] = useState<SecretLeakScanResult>({
    hasPotentialSecretLeak: false,
    detectedKinds: [],
    maskedPreviewText: '',
  });

  const [questionText, setQuestionText] = useState<string>(initialPrompt || '');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Subscribe to singleton controller state
  useEffect(() => {
    const unsub = screenCopilotController.subscribe((st) => {
      setControllerState(st);
    });
    return unsub;
  }, []);

  // Safe close handler: stops any pinned MediaStream so 0 track leaks on modal exit
  const handleSafeClose = useCallback(() => {
    screenCopilotController.stopPinnedWindow('modal_close');
    onClose();
  }, [onClose]);

  // Sync seed prompt / workspace when modal opens
  useEffect(() => {
    if (!visible) return;
    setStatusNotice(null);
    if (typeof initialPrompt === 'string') {
      setQuestionText(initialPrompt);
    }
    if (initialWorkspaceHint) {
      setWorkspace(initialWorkspaceHint);
    }
  }, [visible, initialPrompt, initialWorkspaceHint]);

  const analyzeCapturedFrame = useCallback(
    async (frame: ScreenCapturedFrame, promptHint: string) => {
      setCapturedFrame(frame);
      setRoiBox(null);
      setRedactionBoxes([]);
      setPreOcrText('');
      setPreOcrConfidence(0);

      const labelScan = scanTextForSecretLeaks(frame.windowLabel || '');
      setSecretScan(labelScan);

      const { detection: det } = await detectWorkspaceAppContextFromFrame(frame, {
        userPrompt: promptHint,
      });
      setDetection(det);
      if (initialWorkspaceHint && det.workspace === 'GENERAL_WINDOW') {
        setWorkspace(initialWorkspaceHint);
      } else {
        setWorkspace(det.workspace);
      }

      if (frame.isLikelyUnchanged && typeof frame.frameDeltaPct === 'number') {
        setStatusNotice(
          `Khung hình gần như chưa thay đổi (Δ ${frame.frameDeltaPct}%) — bạn có thể cập nhật cửa sổ trước khi chụp lại để tiết kiệm Quota.`
        );
      } else {
        setStatusNotice(null);
      }
    },
    [initialWorkspaceHint]
  );

  // Trigger 1-Shot capture (auto track.stop() in finally)
  const handleCaptureOneShot = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    setStatusNotice(null);
    try {
      const frame = await screenCopilotController.captureOneShot();
      await analyzeCapturedFrame(frame, questionText);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/AbortError|NotAllowedError|cancel/i.test(msg)) {
        setStatusNotice(
          `Không thể mở getDisplayMedia (${msg.slice(0, 80)}). Hãy dùng nhánh dán Clipboard (Cmd+Ctrl+Shift+4 → Cmd+V).`
        );
      } else {
        setStatusNotice('Đã hủy chọn cửa sổ — bạn vẫn có thể dán ảnh chụp màn hình bằng Cmd+V.');
      }
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing, analyzeCapturedFrame, questionText]);

  // Trigger Pinned Window start or instant re-snap
  const handlePinnedWindowAction = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    setStatusNotice(null);
    try {
      const frame = controllerState.hasPinnedStream
        ? await screenCopilotController.snapFromPinnedWindow()
        : await screenCopilotController.startPinnedWindow();
      await analyzeCapturedFrame(frame, questionText);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusNotice(
        /AbortError|NotAllowedError|cancel/i.test(msg)
          ? 'Đã hủy ghim cửa sổ — luồng đã giải phóng sạch.'
          : `Chưa thể ghim cửa sổ (${msg.slice(0, 80)}). Hãy thử dán ảnh bằng Cmd+V.`
      );
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing, controllerState.hasPinnedStream, analyzeCapturedFrame, questionText]);

  const handleStopPinnedNow = useCallback(() => {
    screenCopilotController.stopPinnedWindow('manual_stop_btn');
    setStatusNotice('Đã ngắt chia sẻ cửa sổ ngay lập tức (0 track hoạt động).');
  }, []);

  // Import image from File or Blob (Clipboard Fallback)
  const importImageBlob = useCallback(
    async (blob: Blob, label?: string) => {
      try {
        setStatusNotice(null);
        const frame = await screenCopilotController.importFromClipboardBlob(blob, {
          windowLabel: label || 'Clipboard Screenshot',
        });
        await analyzeCapturedFrame(frame, questionText);
      } catch {
        setStatusNotice('Không thể đọc ảnh chụp màn hình này — vui lòng thử lại.');
      }
    },
    [analyzeCapturedFrame, questionText]
  );

  // Explicit Clipboard Read Button
  const handleReadClipboardButton = useCallback(async () => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
    try {
      const clip = navigator.clipboard as Clipboard & {
        read?: () => Promise<Array<{ types: string[]; getType: (t: string) => Promise<Blob> }>>;
      };
      if (clip && typeof clip.read === 'function') {
        const items = await clip.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            await importImageBlob(blob, 'Clipboard Screenshot');
            return;
          }
        }
        setStatusNotice('Clipboard hiện chưa có ảnh. Hãy nhấn Cmd+Ctrl+Shift+4 để chụp vùng rồi bấm Cmd+V.');
        return;
      }
      setStatusNotice('Hãy nhấn Cmd+V trực tiếp trong khung này sau khi chụp bằng Cmd+Ctrl+Shift+4.');
    } catch {
      setStatusNotice('Hãy nhấn Cmd+V trực tiếp trong khung này để dán ảnh từ Clipboard.');
    }
  }, [importImageBlob]);

  // Esc to close (with zero-leak stop) + Cmd+V paste listener while modal is open
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleSafeClose();
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            void importImageBlob(file, file.name || 'Clipboard Screenshot');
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
  }, [visible, handleSafeClose, importImageBlob]);

  // Optional 0-Token Pre-OCR + Secret Leak Scan
  const handleRunLocalPreOcr = useCallback(async () => {
    if (!capturedFrame || isScanningOcr) return;
    setIsScanningOcr(true);
    setStatusNotice(null);
    try {
      const processed = await renderProcessedScreenFrame(capturedFrame.dataUrl, {
        roiBox,
        redactionBoxes,
      });
      const ocr = await runLocalOcr(processed.dataUrl, {
        languages: 'vie+eng',
        shouldInvert: workspace === 'IDE_CODE',
      });
      const rawText = ocr.ok ? ocr.text : '';
      const scan = scanTextForSecretLeaks(rawText);
      setSecretScan(scan);
      setPreOcrText(scan.maskedPreviewText);
      setPreOcrConfidence(ocr.ok ? Math.round(ocr.confidence) : 0);

      const refined = detectWorkspaceAppContext({
        windowLabel: capturedFrame.windowLabel,
        ocrText: scan.maskedPreviewText,
        userPrompt: questionText,
      });
      setDetection(refined);
      if (refined.workspace !== 'GENERAL_WINDOW') {
        setWorkspace(refined.workspace);
      }
    } catch {
      setStatusNotice('Không thể quét OCR cục bộ lúc này — vẫn có thể gửi trực tiếp ảnh đã xử lý.');
    } finally {
      setIsScanningOcr(false);
    }
  }, [capturedFrame, isScanningOcr, roiBox, redactionBoxes, workspace, questionText]);

  // Interactive Pointer Dragging for ROI / Redaction Boxes
  const getRelativePoint = (e: { clientX: number; clientY: number }): { x: number; y: number } | null => {
    const el = stageRef.current;
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x: rx, y: ry };
  };

  const handleStageMouseDown = (e: { clientX: number; clientY: number }) => {
    if (!capturedFrame) return;
    const pt = getRelativePoint(e);
    if (!pt) return;
    setDragStart(pt);
    setDraftBox(sanitizeNormalizedBox({ x: pt.x, y: pt.y, w: 0.02, h: 0.02 }));
  };

  const handleStageMouseMove = (e: { clientX: number; clientY: number }) => {
    if (!dragStart) return;
    const pt = getRelativePoint(e);
    if (!pt) return;
    const x = Math.min(dragStart.x, pt.x);
    const y = Math.min(dragStart.y, pt.y);
    const w = Math.abs(pt.x - dragStart.x);
    const h = Math.abs(pt.y - dragStart.y);
    setDraftBox(sanitizeNormalizedBox({ x, y, w, h }));
  };

  const handleStageMouseUp = () => {
    if (!dragStart || !draftBox) {
      setDragStart(null);
      setDraftBox(null);
      return;
    }
    if (draftBox.w >= 0.025 && draftBox.h >= 0.025) {
      if (toolMode === 'ROI') {
        setRoiBox(draftBox);
      } else {
        setRedactionBoxes((prev) => [...prev, draftBox]);
      }
    }
    setDragStart(null);
    setDraftBox(null);
  };

  const activeQuickPrompts = useMemo(() => {
    if (detection && detection.workspace === workspace) {
      return detection.quickPrompts;
    }
    return detectWorkspaceAppContext({
      windowLabel:
        workspace === 'IDE_CODE'
          ? 'VS Code'
          : workspace === 'EDA_CAD_CIRCUIT'
          ? 'KiCad Schematic'
          : workspace === 'SPREADSHEET_FINANCE'
          ? 'Excel'
          : workspace === 'LECTURE_SLIDE_DOC'
          ? 'Keynote Slide'
          : '',
    }).quickPrompts;
  }, [detection, workspace]);

  const canUseTokenSaverOcrOnly =
    workspace === 'IDE_CODE' &&
    preOcrConfidence >= 78 &&
    preOcrText.trim().length >= 40;

  useEffect(() => {
    if (sendMode === 'TEXT_FIRST_TOKEN_SAVER' && !canUseTokenSaverOcrOnly) {
      setSendMode('AUTO');
    }
  }, [sendMode, canUseTokenSaverOcrOnly]);

  const showInspectorBridgeBtn =
    workspace === 'EDA_CAD_CIRCUIT' || workspace === 'SPREADSHEET_FINANCE';

  // Submit processed image (with pixel redactions + ROI applied on local Canvas) into active chat pane
  const handleSubmit = async () => {
    if (!capturedFrame || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const processed = await renderProcessedScreenFrame(capturedFrame.dataUrl, {
        roiBox,
        redactionBoxes,
      });
      const fallbackPrompt =
        activeQuickPrompts[0]?.prompt ||
        'Phân tích cửa sổ màn hình đang làm việc này và hướng dẫn bước tiếp theo ngắn gọn.';
      const finalPrompt = questionText.trim() || fallbackPrompt;
      const recommendBridge =
        workspace === 'EDA_CAD_CIRCUIT' ||
        (workspace === 'SPREADSHEET_FINANCE' && Boolean(detection?.recommendInspectorBridge));

      screenCopilotController.stopPinnedWindow('submitted');
      onSubmitToTomorrow?.({
        promptText: finalPrompt,
        imageBase64: processed.base64,
        imageDataUrl: processed.dataUrl,
        workspace,
        captureMethod: capturedFrame.method,
        windowLabel: capturedFrame.windowLabel,
        width: processed.width,
        height: processed.height,
        roiApplied: processed.roiApplied,
        redactionCount: processed.redactionCount,
        secretAlertMasked: secretScan.hasPotentialSecretLeak,
        preferredSendMode: sendMode,
        hasChartOrDiagram: recommendBridge,
        recommendInspectorBridge: recommendBridge,
        frameDeltaPct: capturedFrame.frameDeltaPct,
        preOcrText: preOcrText || undefined,
        preOcrConfidence: preOcrConfidence || undefined,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  // Bridge directly into Day 47 VisionInspectorModal
  const handleOpenInspectorBridge = async () => {
    if (!capturedFrame || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const processed = await renderProcessedScreenFrame(capturedFrame.dataUrl, {
        roiBox,
        redactionBoxes,
      });
      const mode: InspectorForcedOption =
        workspace === 'EDA_CAD_CIRCUIT' ? 'CIRCUIT_BREADBOARD' : 'FINANCE_CHART';
      screenCopilotController.stopPinnedWindow('inspector_bridge');
      onBridgeToVisionInspector?.({
        imageDataUrl: processed.dataUrl,
        prompt: questionText.trim() || activeQuickPrompts[0]?.prompt || '',
        mode,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!visible) return null;

  // Ember Monochrome palette tokens (strictly DESIGN.md)
  const backdropBg = isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(17, 17, 19, 0.45)';
  const modalBg = isDark ? '#111113' : '#FAFAFA';
  const cardBg = isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.025)';
  const subtleBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(0, 0, 0, 0.11)';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';
  const invertedBg = isDark ? '#F4F4F5' : '#111113';
  const invertedText = isDark ? '#111113' : '#FAFAFA';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleSafeClose}>
      <View style={[styles.backdrop, { backgroundColor: backdropBg }]}>
        <View
          style={[
            styles.modalCard,
            { backgroundColor: modalBg, borderColor: borderCol },
          ]}
        >
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
            <View style={styles.headerTitleGroup}>
              <Monitor size={16} color={primaryText} strokeWidth={1.9} />
              <Text style={[styles.modalTitle, { color: primaryText }]}>
                Screen Co-Pilot Capture
              </Text>
              <View style={[styles.badge, { backgroundColor: subtleBg, borderColor: borderCol }]}>
                <Text style={[styles.badgeText, { color: secondaryText }]}>
                  v4.44 • Local Canvas
                </Text>
              </View>
            </View>
            <Pressable
              onPress={handleSafeClose}
              style={(state) => [
                styles.closeBtn,
                isHovered(state) && { backgroundColor: subtleBg },
                webCursor('pointer'),
              ]}
            >
              <X size={16} color={secondaryText} />
            </Pressable>
          </View>

          {/* Privacy Status Bar */}
          <View
            style={[
              styles.privacyBar,
              { backgroundColor: cardBg, borderBottomColor: borderCol },
            ]}
          >
            <Text style={[styles.privacyText, { color: secondaryText }]}>
              ● RAM cục bộ • 0% ghi nền • Không lưu ảnh thô
            </Text>
            {controllerState.hasPinnedStream ? (
              <View style={styles.pinnedLiveGroup}>
                <Text style={[styles.pinnedLabel, { color: primaryText }]} numberOfLines={1}>
                  Đang ghim: {controllerState.windowLabel || 'Cửa sổ'}
                </Text>
                <Pressable
                  onPress={handleStopPinnedNow}
                  style={(state) => [
                    styles.stopPinnedBtn,
                    {
                      borderColor: primaryText,
                      backgroundColor: isHovered(state) ? subtleBg : 'transparent',
                    },
                    webCursor('pointer'),
                  ]}
                >
                  <Square size={10} color={primaryText} fill={primaryText} style={{ marginRight: 4 }} />
                  <Text style={[styles.stopPinnedText, { color: primaryText }]}>
                    Ngắt chia sẻ ngay
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Quick Capture Controls */}
            <View style={styles.captureActionsRow}>
              {!capability.supported ? (
                <Pressable
                  onPress={handleReadClipboardButton}
                  style={(state) => [
                    styles.primaryActionBtn,
                    { backgroundColor: invertedBg, opacity: isHovered(state) ? 0.9 : 1 },
                    webCursor('pointer'),
                  ]}
                >
                  <Clipboard size={14} color={invertedText} style={{ marginRight: 6 }} />
                  <Text style={[styles.primaryActionText, { color: invertedText }]}>
                    Dán ảnh từ Clipboard (Cmd+V)
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={handleCaptureOneShot}
                disabled={isCapturing || !capability.supported}
                style={(state) => [
                  capability.supported ? styles.primaryActionBtn : styles.secondaryActionBtn,
                  capability.supported
                    ? { backgroundColor: invertedBg, opacity: isCapturing ? 0.6 : isHovered(state) ? 0.9 : 1 }
                    : {
                        borderColor: borderCol,
                        backgroundColor: isHovered(state) ? subtleBg : 'transparent',
                        opacity: 0.5,
                      },
                  webCursor(capability.supported ? 'pointer' : 'not-allowed'),
                ]}
              >
                <Monitor
                  size={14}
                  color={capability.supported ? invertedText : secondaryText}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    capability.supported ? styles.primaryActionText : styles.secondaryActionText,
                    { color: capability.supported ? invertedText : secondaryText },
                  ]}
                >
                  Chụp 1 cửa sổ (1-Shot • Tự ngắt)
                </Text>
              </Pressable>

              {capability.supported ? (
                <Pressable
                  onPress={handlePinnedWindowAction}
                  disabled={isCapturing}
                  style={(state) => [
                    styles.secondaryActionBtn,
                    {
                      borderColor: borderCol,
                      backgroundColor: isHovered(state) ? subtleBg : 'transparent',
                    },
                    webCursor('pointer'),
                  ]}
                >
                  {controllerState.hasPinnedStream ? (
                    <RefreshCw size={13} color={primaryText} style={{ marginRight: 6 }} />
                  ) : (
                    <Pin size={13} color={primaryText} style={{ marginRight: 6 }} />
                  )}
                  <Text style={[styles.secondaryActionText, { color: primaryText }]}>
                    {controllerState.hasPinnedStream
                      ? 'Chụp lại từ cửa sổ đã ghim'
                      : 'Ghim cửa sổ (Chụp lại nhiều lần)'}
                  </Text>
                </Pressable>
              ) : null}

              {capability.supported ? (
                <Pressable
                  onPress={handleReadClipboardButton}
                  style={(state) => [
                    styles.secondaryActionBtn,
                    {
                      borderColor: borderCol,
                      backgroundColor: isHovered(state) ? subtleBg : 'transparent',
                    },
                    webCursor('pointer'),
                  ]}
                >
                  <Clipboard size={13} color={primaryText} style={{ marginRight: 6 }} />
                  <Text style={[styles.secondaryActionText, { color: primaryText }]}>
                    Dán ảnh từ Clipboard (Cmd+V)
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => fileInputRef.current?.click()}
                style={(state) => [
                  styles.secondaryActionBtn,
                  {
                    borderColor: borderCol,
                    backgroundColor: isHovered(state) ? subtleBg : 'transparent',
                  },
                  webCursor('pointer'),
                ]}
              >
                <Upload size={13} color={secondaryText} style={{ marginRight: 6 }} />
                <Text style={[styles.secondaryActionText, { color: secondaryText }]}>
                  Chọn ảnh chụp màn hình
                </Text>
              </Pressable>

              {Platform.OS === 'web' ? (
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(ev) => {
                    const file = ev.target.files?.[0];
                    if (file) {
                      void importImageBlob(file, file.name);
                    }
                    ev.target.value = '';
                  }}
                />
              ) : null}
            </View>

            <Text style={[styles.macHintText, { color: secondaryText }]}>
              Mẹo macOS: nhấn Cmd+Ctrl+Shift+4 chụp vùng rồi bấm Dán (Cmd+V) ngay tại đây.
              {!capability.supported && capability.reason ? ` • ${capability.reason}` : ''}
            </Text>

            {statusNotice ? (
              <View style={[styles.noticeStrip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
                <Text style={[styles.noticeText, { color: primaryText }]}>{statusNotice}</Text>
              </View>
            ) : null}

            {/* Interactive Preview Stage with ROI + Privacy Redaction Tools */}
            {capturedFrame ? (
              <View style={[styles.previewCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                <View style={[styles.toolBar, { borderBottomColor: borderCol }]}>
                  <View style={styles.toolModeGroup}>
                    <Pressable
                      onPress={() => setToolMode('ROI')}
                      style={[
                        styles.toolBtn,
                        {
                          borderColor: toolMode === 'ROI' ? primaryText : borderCol,
                          backgroundColor: toolMode === 'ROI' ? subtleBg : 'transparent',
                        },
                        webCursor('pointer'),
                      ]}
                    >
                      <Crop size={12} color={primaryText} style={{ marginRight: 5 }} />
                      <Text style={[styles.toolBtnText, { color: primaryText }]}>
                        ✂️ Khoanh vùng ROI
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setToolMode('REDACT')}
                      style={[
                        styles.toolBtn,
                        {
                          borderColor: toolMode === 'REDACT' ? primaryText : borderCol,
                          backgroundColor: toolMode === 'REDACT' ? subtleBg : 'transparent',
                        },
                        webCursor('pointer'),
                      ]}
                    >
                      <EyeOff size={12} color={primaryText} style={{ marginRight: 5 }} />
                      <Text style={[styles.toolBtnText, { color: primaryText }]}>
                        ⬛ Che vùng nhạy cảm
                        {redactionBoxes.length > 0 ? ` (Đã che ${redactionBoxes.length} vùng)` : ''}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.toolActionGroup}>
                    {roiBox ? (
                      <Pressable
                        onPress={() => setRoiBox(null)}
                        style={[
                          styles.miniBtn,
                          { borderColor: borderCol },
                          webCursor('pointer'),
                        ]}
                      >
                        <RotateCcw size={11} color={secondaryText} style={{ marginRight: 4 }} />
                        <Text style={[styles.miniBtnText, { color: secondaryText }]}>
                          Đặt lại ROI
                        </Text>
                      </Pressable>
                    ) : null}

                    {redactionBoxes.length > 0 ? (
                      <Pressable
                        onPress={() => setRedactionBoxes((prev) => prev.slice(0, -1))}
                        style={[
                          styles.miniBtn,
                          { borderColor: borderCol },
                          webCursor('pointer'),
                        ]}
                      >
                        <Undo2 size={11} color={secondaryText} style={{ marginRight: 4 }} />
                        <Text style={[styles.miniBtnText, { color: secondaryText }]}>
                          Hoàn tác vùng che
                        </Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      onPress={handleRunLocalPreOcr}
                      disabled={isScanningOcr}
                      style={[
                        styles.miniBtn,
                        { borderColor: borderCol },
                        webCursor('pointer'),
                      ]}
                    >
                      <ScanSearch size={11} color={primaryText} style={{ marginRight: 4 }} />
                      <Text style={[styles.miniBtnText, { color: primaryText }]}>
                        {isScanningOcr ? 'Đang quét OCR...' : 'Quét OCR & Secret (0-token)'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {/* Interactive Stage */}
                <View style={styles.stageWrapper}>
                  {Platform.OS === 'web' ? (
                    <div
                      ref={stageRef}
                      onMouseDown={handleStageMouseDown}
                      onMouseMove={handleStageMouseMove}
                      onMouseUp={handleStageMouseUp}
                      onMouseLeave={handleStageMouseUp}
                      style={{
                        position: 'relative',
                        width: '100%',
                        maxHeight: 340,
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        overflow: 'hidden',
                        userSelect: 'none',
                        cursor: 'crosshair',
                        backgroundColor: '#0A0A0B',
                        borderRadius: 8,
                      }}
                    >
                      <img
                        src={capturedFrame.dataUrl}
                        alt="Screen Co-Pilot Preview"
                        draggable={false}
                        style={{
                          width: '100%',
                          maxHeight: 340,
                          objectFit: 'contain',
                          display: 'block',
                          pointerEvents: 'none',
                        }}
                      />

                      {/* Permanent Redaction Overlays Preview */}
                      {redactionBoxes.map((box, idx) => (
                        <div
                          key={`redact-${idx}`}
                          style={{
                            position: 'absolute',
                            left: `${box.x * 100}%`,
                            top: `${box.y * 100}%`,
                            width: `${box.w * 100}%`,
                            height: `${box.h * 100}%`,
                            backgroundColor: '#121212',
                            border: '1px solid rgba(255,255,255,0.28)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'rgba(255,255,255,0.58)',
                            fontSize: 10,
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            letterSpacing: 0.8,
                            pointerEvents: 'none',
                          }}
                        >
                          REDACTED
                        </div>
                      ))}

                      {/* ROI Overlay */}
                      {roiBox ? (
                        <div
                          style={{
                            position: 'absolute',
                            left: `${roiBox.x * 100}%`,
                            top: `${roiBox.y * 100}%`,
                            width: `${roiBox.w * 100}%`,
                            height: `${roiBox.h * 100}%`,
                            border: '1.5px dashed #F4F4F5',
                            backgroundColor: 'rgba(255,255,255,0.06)',
                            boxShadow: '0 0 0 9999px rgba(0,0,0,0.42)',
                            pointerEvents: 'none',
                          }}
                        />
                      ) : null}

                      {/* Active Drag Preview */}
                      {draftBox ? (
                        <div
                          style={{
                            position: 'absolute',
                            left: `${draftBox.x * 100}%`,
                            top: `${draftBox.y * 100}%`,
                            width: `${draftBox.w * 100}%`,
                            height: `${draftBox.h * 100}%`,
                            border:
                              toolMode === 'ROI'
                                ? '1.5px solid #FFFFFF'
                                : '1px solid rgba(255,255,255,0.45)',
                            backgroundColor:
                              toolMode === 'ROI'
                                ? 'rgba(255,255,255,0.10)'
                                : 'rgba(18,18,18,0.88)',
                            pointerEvents: 'none',
                          }}
                        />
                      ) : null}
                    </div>
                  ) : (
                    <Image
                      source={{ uri: capturedFrame.dataUrl }}
                      style={styles.nativePreviewImg}
                      resizeMode="contain"
                    />
                  )}
                </View>

                <View style={styles.metaBar}>
                  <Text style={[styles.metaBarText, { color: secondaryText }]}>
                    {capturedFrame.width}×{capturedFrame.height} •{' '}
                    {capturedFrame.windowLabel || 'Khung hình cục bộ'}
                    {roiBox ? ' • Đã chọn ROI' : ''}
                    {redactionBoxes.length > 0 ? ` • Đã che ${redactionBoxes.length} vùng` : ''}
                    {preOcrConfidence > 0 ? ` • OCR ${preOcrConfidence}%` : ''}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={[styles.emptyStage, { backgroundColor: cardBg, borderColor: borderCol }]}>
                <Monitor size={24} color={secondaryText} strokeWidth={1.6} />
                <Text style={[styles.emptyTitle, { color: primaryText }]}>
                  Chưa có khung hình nào trên RAM
                </Text>
                <Text style={[styles.emptySub, { color: secondaryText }]}>
                  Chọn chụp 1 cửa sổ (tự ngắt ngay sau 1 khung hình), ghim cửa sổ để chụp nhiều bước, hoặc nhấn Cmd+V để dán ảnh chụp vùng.
                </Text>
              </View>
            )}

            {/* Secret/PII Leak Warning Strip */}
            {secretScan.hasPotentialSecretLeak ? (
              <View
                style={[
                  styles.secretWarningBar,
                  { backgroundColor: subtleBg, borderColor: primaryText },
                ]}
              >
                <ShieldAlert size={14} color={primaryText} style={{ marginRight: 8 }} />
                <Text style={[styles.secretWarningText, { color: primaryText }]}>
                  △ Phát hiện chuỗi nhạy cảm (.env / Key / PII:{' '}
                  {secretScan.detectedKinds.slice(0, 4).join(', ')}) — văn bản OCR đã tự che; khuyên dùng công cụ ⬛ Che vùng nhạy cảm trên ảnh trước khi gửi.
                </Text>
              </View>
            ) : null}

            {/* Workspace Classification Pills */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: secondaryText }]}>
                KHÔNG GIAN LÀM VIỆC
                {detection
                  ? ` • Tự nhận diện: ${SCREEN_WORKSPACE_LABELS_VI[detection.workspace]} (${detection.confidence}%)`
                  : ''}
              </Text>
              <View style={styles.pillRow}>
                {WORKSPACE_PILLS.map((pill) => {
                  const active = workspace === pill.id;
                  return (
                    <Pressable
                      key={pill.id}
                      onPress={() => setWorkspace(pill.id)}
                      style={[
                        styles.pillBtn,
                        {
                          borderColor: active ? primaryText : borderCol,
                          backgroundColor: active ? invertedBg : 'transparent',
                        },
                        webCursor('pointer'),
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          { color: active ? invertedText : primaryText },
                        ]}
                      >
                        {pill.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Send Mode Toggle */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: secondaryText }]}>
                CHẾ ĐỘ GỬI VISION
              </Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { id: 'AUTO', label: 'Tự động (Khuyên dùng)', disabled: false },
                    { id: 'HYBRID_OCR_PLUS_VISION', label: 'Giữ ảnh gốc (Hybrid)', disabled: false },
                    {
                      id: 'TEXT_FIRST_TOKEN_SAVER',
                      label: 'Chỉ gửi OCR (Tiết kiệm Token)',
                      disabled: !canUseTokenSaverOcrOnly,
                    },
                  ] as const
                ).map((opt) => {
                  const active = sendMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      disabled={opt.disabled}
                      onPress={() => setSendMode(opt.id)}
                      style={[
                        styles.pillBtn,
                        {
                          borderColor: active ? primaryText : borderCol,
                          backgroundColor: active ? subtleBg : 'transparent',
                          opacity: opt.disabled ? 0.42 : 1,
                        },
                        webCursor(opt.disabled ? 'not-allowed' : 'pointer'),
                      ]}
                    >
                      <Text style={[styles.pillText, { color: primaryText }]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 1-Tap Workspace Quick Prompts */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: secondaryText }]}>
                GỢI Ý NHANH THEO WORKSPACE
              </Text>
              <View style={styles.pillRow}>
                {activeQuickPrompts.map((qp) => (
                  <Pressable
                    key={qp.id}
                    onPress={() => setQuestionText(qp.prompt)}
                    style={(state) => [
                      styles.quickPromptChip,
                      {
                        borderColor: borderCol,
                        backgroundColor: isHovered(state) ? subtleBg : cardBg,
                      },
                      webCursor('pointer'),
                    ]}
                  >
                    <Text style={[styles.quickPromptText, { color: primaryText }]}>
                      {qp.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Question Input */}
            <View style={styles.sectionBlock}>
              <TextInput
                value={questionText}
                onChangeText={setQuestionText}
                placeholder="Nhập câu hỏi về cửa sổ đang chụp (để trống sẽ tự dùng gợi ý phù hợp)..."
                placeholderTextColor={secondaryText}
                multiline
                style={[
                  styles.questionInput,
                  {
                    color: primaryText,
                    backgroundColor: cardBg,
                    borderColor: borderCol,
                  },
                ]}
              />
            </View>
          </ScrollView>

          {/* Footer Action Row */}
          <View style={[styles.footerRow, { borderTopColor: borderCol }]}>
            {showInspectorBridgeBtn && onBridgeToVisionInspector ? (
              <Pressable
                onPress={handleOpenInspectorBridge}
                disabled={!capturedFrame || isSubmitting}
                style={(state) => [
                  styles.secondaryActionBtn,
                  {
                    borderColor: borderCol,
                    backgroundColor: isHovered(state) ? subtleBg : 'transparent',
                    opacity: !capturedFrame || isSubmitting ? 0.45 : 1,
                  },
                  webCursor(!capturedFrame ? 'not-allowed' : 'pointer'),
                ]}
              >
                <Text style={[styles.secondaryActionText, { color: primaryText }]}>
                  Mở Studio Soi Mạch/Biểu đồ ↗
                </Text>
              </Pressable>
            ) : (
              <View />
            )}

            <Pressable
              onPress={handleSubmit}
              disabled={!capturedFrame || isSubmitting}
              style={(state) => [
                styles.submitBtn,
                {
                  backgroundColor: invertedBg,
                  opacity: !capturedFrame || isSubmitting ? 0.45 : isHovered(state) ? 0.9 : 1,
                },
                webCursor(!capturedFrame ? 'not-allowed' : 'pointer'),
              ]}
            >
              <Text style={[styles.submitBtnText, { color: invertedText }]}>
                {isSubmitting ? 'Đang xử lý cục bộ...' : 'Gửi cho Tomorrow ↗'}
              </Text>
              <ArrowUpRight size={14} color={invertedText} style={{ marginLeft: 4 }} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 780,
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  badge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
  },
  privacyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  privacyText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  pinnedLiveGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinnedLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    maxWidth: 200,
  },
  stopPinnedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stopPinnedText: {
    fontSize: 11,
    fontWeight: '600',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  captureActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  primaryActionText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '500',
  },
  macHintText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  noticeStrip: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 17,
  },
  previewCard: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  toolBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolModeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  toolActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  toolBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  miniBtnText: {
    fontSize: 11,
    fontWeight: '500',
  },
  stageWrapper: {
    padding: 10,
  },
  nativePreviewImg: {
    width: '100%',
    height: 240,
    borderRadius: 8,
  },
  metaBar: {
    paddingHorizontal: 12,
    paddingBottom: 9,
  },
  metaBarText: {
    fontSize: 11,
  },
  emptyStage: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 460,
    lineHeight: 17,
  },
  secretWarningBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  secretWarningText: {
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  sectionBlock: {
    gap: 6,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pillBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '500',
  },
  quickPromptChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quickPromptText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  questionInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 62,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
