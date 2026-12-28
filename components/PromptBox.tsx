import React, { useState, useRef, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react';
import {
  View,
  TextInput,
  type TextInputInstance,
  StyleSheet,
  Pressable,
  Image,
  Text,
  Alert,
  Platform,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Plus, X, Paperclip, ArrowUp, FileText, Square } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { QuotedSelection } from '../types/chat';
import { KeystrokeTelemetry } from '../services/microPsychProfiler';
import { ParsedPdfDocument } from '../services/pdfReaderService';
import {
  isSensitiveSecretFile,
  isSupportedCodeFile,
  SUPPORTED_CODE_EXTENSIONS,
  type ProjectContextBundle,
} from '../services/repoContextService';
import { compressImageForVision, cleanBase64 } from '../utils/imageOptimizer';
import type { VisionUserForcedMode } from '../services/visionClassifierService';
import type { InspectorForcedOption } from '../services/visionInspectorRouter';

export { KeystrokeTelemetry, QuotedSelection, ParsedPdfDocument };

export interface PendingPdfState {
  status: 'parsing' | 'ready' | 'error';
  fileName: string;
  progressText?: string;
  doc?: ParsedPdfDocument;
  error?: string;
}

export interface PendingRepoState {
  status: 'parsing' | 'ready' | 'error';
  fileCount?: number;
  bundle?: ProjectContextBundle;
  error?: string;
}

export interface AttachedFileInfo {
  name: string;
  sizeKB: number;
  content?: string;
  base64?: string;
  mimeType?: string;
  ext?: string;
  type: 'text' | 'image' | 'pdf' | 'other';
}

export interface PromptBoxProps {
  onSendMessage: (
    text: string,
    imageBase64?: string,
    imageUri?: string,
    forceWebSearch?: boolean,
    telemetry?: KeystrokeTelemetry,
    quotedSelection?: QuotedSelection | null,
    visionOcrMode?: VisionUserForcedMode,
    visionInspectorMode?: InspectorForcedOption
  ) => void;
  onOpenVisionInspectorWithPendingImage?: (
    imageDataUrl: string,
    currentText: string,
    inspectorMode: InspectorForcedOption
  ) => void;
  quotedSelection?: QuotedSelection | null;
  onClearQuote?: () => void;
  pendingPdf?: PendingPdfState | null;
  onSelectPdfFile?: (file: File) => void;
  onClearPdf?: () => void;
  pendingRepo?: PendingRepoState | null;
  onSelectCodeFiles?: (files: FileList | File[]) => void;
  onClearRepo?: () => void;
  isLoading?: boolean;
  isGenerating?: boolean;
  onStopGeneration?: () => void;
  disabled?: boolean;
  isTomorrowTyping?: boolean;
  theme?: ThemeColors;
  isSplitMode?: boolean;
  isDenseSplit?: boolean;
  placeholder?: string;
  isCentered?: boolean;
  maxWidth?: number;
}

export interface PromptBoxRef {
  focus: () => void;
  clear?: () => void;
  reset?: () => void;
  setInputText?: (text: string) => void;
  setSelectedImage?: (image: { uri: string; base64?: string; sizeKB?: number } | null) => void;
  openPdfPicker?: () => void;
}

// Inject CSS Web chuyên biệt cho Lucian #452 1 hàng ngang (Online • v4.9.4)
let isWebStylesInjected = false;
function ensureWebStylesInjected() {
  if (Platform.OS !== 'web' || isWebStylesInjected || typeof document === 'undefined') return;
  isWebStylesInjected = true;

  const styleEl = document.createElement('style');
  styleEl.id = 'tomorrow-promptbox-lucian452';
  styleEl.textContent = `
    @property --tmr-glow-a {
      syntax: '<angle>';
      inherits: false;
      initial-value: 0deg;
    }

    @keyframes tmr-glow-spin {
      to {
        --tmr-glow-a: 360deg;
      }
    }

    .tmr-prompt-container {
      position: relative;
      overflow: visible;
      border-radius: 28px;
      transition: box-shadow 0.25s ease, border-color 0.25s ease;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .tmr-prompt-glow {
      position: absolute;
      inset: -1.5px;
      border-radius: 29.5px;
      padding: 1.5px;
      pointer-events: none;
      background: conic-gradient(from var(--tmr-glow-a, 0deg), transparent 0 58%, var(--tmr-accent-2, #2F8FE0) 76%, var(--tmr-accent, #6A57F2) 88%, transparent 100%);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
      opacity: 0;
      animation: tmr-glow-spin 3.6s linear infinite;
      animation-play-state: paused;
      transition: opacity 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
      z-index: 2;
    }

    .tmr-prompt-glow.is-gen {
      opacity: 1;
      animation-play-state: running;
    }

    .tmr-prompt-row {
      display: flex;
      align-items: flex-end;
      gap: 10px;
      width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }

    .tmr-prompt-textarea-wrap {
      flex: 1;
      min-width: 0;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: center;
    }

    .tmr-prompt-textarea {
      box-sizing: border-box !important;
      flex: 1 !important;
      min-width: 0 !important;
      width: 100% !important;
      font-size: 15px !important;
      line-height: 24px !important;
      padding: 5px 2px !important;
      height: 34px;
      max-height: 106px;
      transition: height 0.28s cubic-bezier(0.3, 1.2, 0.5, 1);
      scrollbar-width: none;
      border: none !important;
      outline: none !important;
      resize: none !important;
      background: transparent !important;
    }

    .tmr-prompt-textarea::-webkit-scrollbar {
      display: none;
    }

    .tmr-prompt-fly {
      position: absolute;
      pointer-events: none;
      white-space: pre-wrap;
      word-break: break-word;
      font-family: inherit;
      line-height: 24px;
      font-size: 15px;
      z-index: 10;
    }

    /* Vỏ nút + và animation xoay dấu + sang x thuần GPU */
    .tmr-add {
      transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease, transform 110ms cubic-bezier(0.2, 0.8, 0.2, 1);
      will-change: transform;
    }

    .tmr-add:active {
      transform: scale(0.93);
    }

    .tmr-add svg {
      transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
      will-change: transform;
      display: block;
    }

    .tmr-add.is-open svg {
      transform: rotate(45deg);
    }

    /* Popover đính kèm Keep-Mounted 0 layout reflow */
    .tmr-attach-pop {
      position: absolute;
      bottom: calc(100% + 10px);
      left: 0;
      min-width: 120px;
      border-radius: 16px;
      padding: 4px;
      border-width: 1px;
      border-style: solid;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transform-origin: bottom left;
      transform: translate3d(0, 6px, 0) scale(0.95);
      transition: opacity 140ms ease, transform 190ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 190ms;
      will-change: opacity, transform;
      z-index: 60;
    }

    .tmr-attach-pop.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
      transform: translate3d(0, 0, 0) scale(1);
      transition: opacity 140ms ease, transform 190ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0s;
    }

    .tmr-action-btn-bump {
      transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, opacity 0.2s ease;
    }

    .tmr-action-btn-bump:active {
      transform: scale(0.92);
    }

    .tmr-prompt-sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    @media (prefers-reduced-motion: reduce) {
      .tmr-prompt-glow {
        animation: none !important;
      }
      .tmr-prompt-textarea {
        transition: none !important;
      }
      .tmr-action-btn-bump {
        transition: none !important;
      }
      .tmr-add, .tmr-add svg, .tmr-attach-pop {
        transition: none !important;
      }
    }
  `;
  document.head.appendChild(styleEl);
}

export const PromptBox = forwardRef<PromptBoxRef, PromptBoxProps>(({
  onSendMessage,
  onOpenVisionInspectorWithPendingImage,
  quotedSelection = null,
  onClearQuote,
  pendingPdf = null,
  onSelectPdfFile,
  onClearPdf,
  pendingRepo = null,
  onSelectCodeFiles,
  onClearRepo,
  isLoading = false,
  isGenerating: propIsGenerating,
  onStopGeneration,
  disabled = false,
  isTomorrowTyping = false,
  theme = DARK_THEME,
  isSplitMode = false,
  isDenseSplit = false,
  placeholder = 'Nhắn cho Tomorrow...',
  isCentered = false,
  maxWidth,
}, ref) => {
  const { width } = useWindowDimensions();

  // Đảm bảo CSS Web Lucian #452 được nạp 1 lần duy nhất
  useEffect(() => {
    ensureWebStylesInjected();
  }, []);

  const isGenerating = typeof propIsGenerating === 'boolean' ? propIsGenerating : (isLoading || isTomorrowTyping);

  const containerRef = useRef<any>(null);
  const attachWrapperRef = useRef<any>(null);
  const textInputRef = useRef<TextInputInstance>(null);
  const textareaDOMRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<any>(null);
  const actionButtonRef = useRef<any>(null);

  const lastSendTimestampRef = useRef<number>(0);
  const typingStartTimeRef = useRef<number | null>(null);
  const backspaceCountRef = useRef<number>(0);
  const totalKeystrokesRef = useRef<number>(0);
  const recentSendTimestampsRef = useRef<number[]>([]);
  const prevReadyToSendRef = useRef<boolean>(false);

  const [inputText, setInputText] = useState('');
  const [inputHeight, setInputHeight] = useState(34);
  const [selectedImage, setSelectedImage] = useState<{ uri: string; base64?: string; sizeKB?: number } | null>(null);
  const [visionOcrMode, setVisionOcrMode] = useState<VisionUserForcedMode>('AUTO');
  const [visionInspectorMode, setVisionInspectorMode] = useState<InspectorForcedOption>('AUTO');
  const [attachedFile, setAttachedFile] = useState<AttachedFileInfo | null>(null);
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState<boolean>(false);

  // Bộ token màu Lucian #452 đồng bộ theo theme
  const isDark = theme.mode === 'dark';
  const tokens = isDark
    ? {
        bg: '#1E1F26',
        text: '#F4F0E8',
        sub: 'rgba(244, 240, 232, 0.68)',
        placeholder: 'rgba(244, 240, 232, 0.42)',
        border: 'rgba(255, 255, 255, 0.16)',
        borderSubtle: 'rgba(255, 255, 255, 0.08)',
        focusRing: 'rgba(255, 255, 255, 0.30)',
        boxShadow: '0 18px 38px -22px rgba(0,0,0,0.72), 0 2px 6px -3px rgba(0,0,0,0.45)',
        sendActiveBg: '#F4F0E8',
        sendActiveFg: '#0B0C12',
        sendDisabledBg: '#252632',
        sendDisabledFg: 'rgba(244, 240, 232, 0.42)',
        accent: '#B7A4FF',
        accent2: '#7DB4FF',
      }
    : {
        bg: '#FFFFFF',
        text: '#16151B',
        sub: '#57535F',
        placeholder: '#8E8A97',
        border: 'rgba(22, 21, 27, 0.17)',
        borderSubtle: 'rgba(22, 21, 27, 0.10)',
        focusRing: 'rgba(22, 21, 27, 0.30)',
        boxShadow: '0 18px 38px -22px rgba(40,30,80,0.30), 0 2px 6px -3px rgba(40,30,80,0.14)',
        sendActiveBg: '#16151B',
        sendActiveFg: '#FFFFFF',
        sendDisabledBg: '#EAE7E1',
        sendDisabledFg: '#8E8A97',
        accent: '#6A57F2',
        accent2: '#2F8FE0',
      };

  // Điều chỉnh chiều cao DOM thực tế trên Web (tự giãn từ 34px đến tối đa 106px ~ 4 dòng)
  const adjustWebTextareaHeight = useCallback(() => {
    if (Platform.OS !== 'web' || !textInputRef.current) return;
    const el = ((textInputRef.current as any)?._node || (textInputRef.current as any)) as HTMLTextAreaElement | null;
    if (el && typeof el.style === 'object') {
      textareaDOMRef.current = el;
      try {
        el.rows = 1;
        el.style.height = '34px';
        const scrollH = el.scrollHeight || 34;
        const nextHeight = Math.min(106, Math.max(34, scrollH));
        el.style.height = `${nextHeight}px`;
        el.style.overflowY = scrollH > 106 ? 'auto' : 'hidden';
        setInputHeight(nextHeight);
      } catch {
        // Safe fallback
      }
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      adjustWebTextareaHeight();
    }
  }, [inputText, isSplitMode, isDenseSplit, adjustWebTextareaHeight]);

  // Đóng popover đính kèm bằng pointerdown trên Web (bỏ qua vùng wrapper nút + và popover)
  useEffect(() => {
    if (Platform.OS !== 'web' || !isAttachMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const wrapper = attachWrapperRef.current as HTMLElement | null;
      const target = e.target as Node | null;
      if (wrapper && target && wrapper.contains(target)) {
        return;
      }
      setIsAttachMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isAttachMenuOpen]);

  // Spring bump animation trên nút tròn khi chuyển sang trạng thái sẵn sàng gửi
  const hasReadyPdf = Boolean(pendingPdf && pendingPdf.status === 'ready' && pendingPdf.doc);
  const hasReadyRepo = Boolean(pendingRepo && pendingRepo.status === 'ready' && pendingRepo.bundle);
  const hasContentToSend =
    inputText.trim().length > 0 ||
    Boolean(selectedImage) ||
    Boolean(attachedFile) ||
    hasReadyPdf ||
    hasReadyRepo;
  const isReadyToSend = hasContentToSend && !isGenerating;

  useEffect(() => {
    if (Platform.OS !== 'web' || !actionButtonRef.current) return;
    const el = ((actionButtonRef.current as any)?._node || actionButtonRef.current as any) as HTMLElement | null;
    if (!el || typeof el.animate !== 'function') return;

    if (!prevReadyToSendRef.current && isReadyToSend) {
      try {
        el.animate(
          [
            { transform: 'scale(0.86)' },
            { transform: 'scale(1.06)' },
            { transform: 'scale(1)' },
          ],
          {
            duration: 300,
            easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            fill: 'none',
          }
        );
      } catch {
        // Safe fallback
      }
    }
    prevReadyToSendRef.current = isReadyToSend;
  }, [isReadyToSend]);

  useImperativeHandle(ref, () => ({
    focus: () => {
      if (Platform.OS === 'web' && textareaDOMRef.current) {
        try {
          textareaDOMRef.current.focus({ preventScroll: true });
          return;
        } catch {
          // fallback
        }
      }
      textInputRef.current?.focus();
    },
    clear: () => {
      setInputText('');
      setSelectedImage(null);
      setAttachedFile(null);
      setIsAttachMenuOpen(false);
      setInputHeight(34);
      typingStartTimeRef.current = null;
      backspaceCountRef.current = 0;
      totalKeystrokesRef.current = 0;
      if (Platform.OS === 'web' && textareaDOMRef.current) {
        textareaDOMRef.current.rows = 1;
        textareaDOMRef.current.style.height = '34px';
        textareaDOMRef.current.style.overflowY = 'hidden';
      }
    },
    reset: () => {
      setInputText('');
      setSelectedImage(null);
      setAttachedFile(null);
      setIsAttachMenuOpen(false);
      setInputHeight(34);
      typingStartTimeRef.current = null;
      backspaceCountRef.current = 0;
      totalKeystrokesRef.current = 0;
      if (Platform.OS === 'web' && textareaDOMRef.current) {
        textareaDOMRef.current.rows = 1;
        textareaDOMRef.current.style.height = '34px';
        textareaDOMRef.current.style.overflowY = 'hidden';
      }
    },
    setInputText: (text: string) => {
      setInputText(text);
      if (Platform.OS === 'web') {
        setTimeout(adjustWebTextareaHeight, 10);
      }
    },
    setSelectedImage: (img: { uri: string; base64?: string; sizeKB?: number } | null) => {
      setSelectedImage(img);
    },
    openPdfPicker: () => {
      if (Platform.OS === 'web' && fileInputRef.current) {
        fileInputRef.current.click();
      }
    },
  }));

  // Chọn ảnh trên Mobile Native
  const handlePickImageNative = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Cần cấp quyền',
          'Vui lòng cấp quyền truy cập thư viện ảnh để gửi hình ảnh cho Tomorrow.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.82,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        try {
          const opt = await compressImageForVision(asset.base64 || asset.uri);
          setSelectedImage({
            uri: opt.dataUrl || `data:${opt.mimeType};base64,${opt.base64}`,
            base64: opt.base64,
            sizeKB: opt.sizeKB,
          });
        } catch {
          const rawBase64 = asset.base64 ? cleanBase64(asset.base64) : undefined;
          const uri = rawBase64 ? `data:image/jpeg;base64,${rawBase64}` : asset.uri;
          setSelectedImage({
            uri,
            base64: rawBase64,
          });
        }
      }
    } catch (err) {
      console.error('[Picker Native] Lỗi chọn ảnh:', err);
    }
  };

  // Kích hoạt chọn tệp
  const handleOpenFilePicker = (e?: any) => {
    if (e && typeof e.stopPropagation === 'function') {
      e.stopPropagation();
    }
    setIsAttachMenuOpen(false);

    if (Platform.OS === 'web') {
      if (fileInputRef.current) {
        fileInputRef.current.click();
      }
    } else {
      handlePickImageNative();
    }
  };

  // Xử lý tệp (1 hoặc nhiều tệp) được chọn trên Web qua thẻ <input type="file" multiple />
  const handleFileInputChange = async (e: any) => {
    const fileList: FileList | undefined = e.target?.files;
    if (!fileList || fileList.length === 0) return;

    const filesArr = Array.from(fileList);
    const firstFile = filesArr[0];
    const fileName: string = firstFile.name || 'file';
    const fileSizeKB = Math.round(firstFile.size / 1024);
    const fileExt = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() : '';

    try {
      const isSingleImage = filesArr.length === 1 && firstFile.type.startsWith('image/');
      const isSinglePdf =
        filesArr.length === 1 && (firstFile.type === 'application/pdf' || fileExt === 'pdf');
      const isCodeBatch =
        filesArr.length > 1 ||
        (!isSingleImage &&
          !isSinglePdf &&
          (isSupportedCodeFile(fileName) || isSensitiveSecretFile(fileName)));

      if (isCodeBatch && typeof onSelectCodeFiles === 'function') {
        onSelectCodeFiles(filesArr);
      } else if (isSingleImage) {
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const rawResult = (ev.target?.result as string) || '';
          try {
            const opt = await compressImageForVision(rawResult);
            setSelectedImage({
              uri: opt.dataUrl || `data:${opt.mimeType};base64,${opt.base64}`,
              base64: opt.base64,
              sizeKB: opt.sizeKB,
            });
          } catch {
            const rawBase64 = cleanBase64(rawResult);
            setSelectedImage({
              uri: rawResult,
              base64: rawBase64,
              sizeKB: fileSizeKB,
            });
          }
        };
        reader.readAsDataURL(firstFile);
      } else if (isSinglePdf) {
        if (typeof onSelectPdfFile === 'function') {
          onSelectPdfFile(firstFile);
        } else {
          const reader = new FileReader();
          reader.onload = (ev) => {
            const rawResult = (ev.target?.result as string) || '';
            const base64Data = cleanBase64(rawResult);
            setAttachedFile({
              name: fileName,
              sizeKB: fileSizeKB,
              base64: base64Data,
              mimeType: 'application/pdf',
              type: 'pdf',
            });
          };
          reader.readAsDataURL(firstFile);
        }
      } else {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const textContent = (ev.target?.result as string) || '';
          setAttachedFile({
            name: fileName,
            sizeKB: fileSizeKB,
            content: textContent,
            ext: fileExt,
            type: 'text',
          });
        };
        reader.readAsText(firstFile);
      }
    } catch (err) {
      console.error('[PromptBox] Lỗi tải tệp:', err);
    } finally {
      if (e.target) {
        e.target.value = '';
      }
    }
  };

  // Hiệu ứng chữ bay lên mờ dần khi gửi (flyTextAnimation) đồng bộ tọa độ hàng ngang 1 dòng
  const triggerFlyTextAnimation = (textToFly: string) => {
    if (Platform.OS !== 'web' || !textareaDOMRef.current || !textToFly.trim()) return;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      const textarea = textareaDOMRef.current;
      const taRect = textarea.getBoundingClientRect();
      const box = ((containerRef.current as any)?._node || containerRef.current || textarea.parentElement) as HTMLElement;
      const boxRect = box?.getBoundingClientRect?.() || taRect;

      const left = taRect.left - boxRect.left + 2;
      const top = taRect.top - boxRect.top + 5;
      const width = Math.max(10, taRect.width - 4);

      const flyEl = document.createElement('div');
      flyEl.className = 'tmr-prompt-fly';
      flyEl.textContent = textToFly;
      flyEl.style.position = 'absolute';
      flyEl.style.left = `${left}px`;
      flyEl.style.top = `${top}px`;
      flyEl.style.width = `${width}px`;
      flyEl.style.color = tokens.text;
      flyEl.style.font = window.getComputedStyle(textarea).font;
      flyEl.style.lineHeight = '24px';
      flyEl.style.fontSize = window.getComputedStyle(textarea).fontSize || '15px';

      box.appendChild(flyEl);

      const anim = flyEl.animate(
        [
          { opacity: '1', transform: 'none', filter: 'blur(0px)' },
          { opacity: '0', transform: 'translateY(-22px) scale(0.97)', filter: 'blur(3px)' },
        ],
        {
          duration: 420,
          easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)',
          fill: 'forwards',
        }
      );

      anim.onfinish = () => {
        flyEl.remove();
      };
    } catch {
      // Safe fallback
    }
  };

  const handleSend = () => {
    const now = Date.now();
    if (now - lastSendTimestampRef.current < 200) return;
    const trimmed = inputText.trim();
    const isPdfReady = Boolean(pendingPdf && pendingPdf.status === 'ready' && pendingPdf.doc);
    const isRepoReady = Boolean(pendingRepo && pendingRepo.status === 'ready' && pendingRepo.bundle);
    if (!trimmed && !selectedImage && !attachedFile && !isPdfReady && !isRepoReady) return;
    if (isGenerating) return;

    lastSendTimestampRef.current = now;

    // Đo lường nhịp gõ KeystrokeTelemetry cục bộ 100%
    recentSendTimestampsRef.current = recentSendTimestampsRef.current.filter((t) => now - t <= 12000);
    recentSendTimestampsRef.current.push(now);
    const burstCount = recentSendTimestampsRef.current.length;

    const typingDurationMs = typingStartTimeRef.current
      ? Math.max(100, now - typingStartTimeRef.current)
      : 1200;
    const charsPerSecond = typingDurationMs > 0
      ? Number(((trimmed.length / (typingDurationMs / 1000))).toFixed(1))
      : 4.0;
    const totalKeys = Math.max(1, totalKeystrokesRef.current);
    const backspaceRatio = Number((backspaceCountRef.current / totalKeys).toFixed(3));

    const telemetry: KeystrokeTelemetry = {
      typingDurationMs,
      charsPerSecond,
      backspaceCount: backspaceCountRef.current,
      backspaceRatio,
      burstCount,
    };

    // Bắt buộc lưu payload trước khi reset state
    const imagePayload = selectedImage;
    const filePayload = attachedFile;

    let effectiveBase64 = imagePayload?.base64 || (imagePayload?.uri?.startsWith('data:image') ? cleanBase64(imagePayload.uri) : undefined);
    let effectiveUri = imagePayload?.uri?.startsWith('data:image')
      ? imagePayload.uri
      : (effectiveBase64 ? `data:image/jpeg;base64,${effectiveBase64}` : imagePayload?.uri);

    if (!effectiveBase64 && filePayload && filePayload.type === 'pdf' && filePayload.base64) {
      effectiveBase64 = filePayload.base64;
      effectiveUri = `data:application/pdf;base64,${filePayload.base64}`;
    }

    let effectiveText = trimmed;
    if (isRepoReady && !trimmed) {
      effectiveText =
        'Phân tích kiến trúc tổng thể, vai trò các file chính và những điểm cần cải thiện của dự án này.';
    } else if (isPdfReady && !trimmed) {
      effectiveText = 'Tóm tắt các luận điểm cốt lõi và số liệu quan trọng nhất của tài liệu này.';
    } else if (filePayload) {
      if (filePayload.type === 'text' && filePayload.content) {
        const fileBlock = `[Tệp đính kèm: ${filePayload.name}]\n\`\`\`${filePayload.ext || ''}\n${filePayload.content}\n\`\`\`\n\n`;
        effectiveText = fileBlock + (trimmed || 'Hãy phân tích nội dung tệp đính kèm này giúp mình.');
      } else if (filePayload.type === 'pdf') {
        const fileBlock = `[Tệp PDF đính kèm: ${filePayload.name} (~${filePayload.sizeKB} KB)]\n\n`;
        effectiveText = fileBlock + (trimmed || 'Hãy phân tích nội dung tệp PDF này giúp mình.');
      }
    } else if (imagePayload && (!trimmed || trimmed === 'Hãy phân tích nội dung trong ảnh này giúp mình')) {
      effectiveText = 'Hãy phân tích nội dung trong ảnh này giúp mình';
    }

    // Chạy hiệu ứng chữ bay mờ dần trên Web
    if (trimmed) {
      triggerFlyTextAnimation(trimmed);
    }

    const activeQuote = quotedSelection || null;
    const activeVisionMode: VisionUserForcedMode | undefined = imagePayload ? visionOcrMode : undefined;
    const activeInspectorMode: InspectorForcedOption | undefined =
      imagePayload && visionInspectorMode !== 'AUTO' ? visionInspectorMode : undefined;
    onSendMessage(
      effectiveText,
      effectiveBase64,
      effectiveUri,
      false,
      telemetry,
      activeQuote,
      activeVisionMode,
      activeInspectorMode
    );
    if (activeQuote && onClearQuote) {
      onClearQuote();
    }

    setInputText('');
    setInputHeight(34);
    setSelectedImage(null);
    setVisionOcrMode('AUTO');
    setVisionInspectorMode('AUTO');
    setAttachedFile(null);
    setIsAttachMenuOpen(false);

    if (Platform.OS === 'web' && textareaDOMRef.current) {
      textareaDOMRef.current.rows = 1;
      textareaDOMRef.current.style.height = '34px';
      textareaDOMRef.current.style.overflowY = 'hidden';
    }

    typingStartTimeRef.current = null;
    backspaceCountRef.current = 0;
    totalKeystrokesRef.current = 0;
  };

  const handleActionClick = () => {
    if (isGenerating) {
      if (typeof onStopGeneration === 'function') {
        onStopGeneration();
      }
      return;
    }
    handleSend();
  };

  const handleTextChange = (text: string) => {
    setInputText(text);
    if (!text.trim()) {
      setInputHeight(34);
      typingStartTimeRef.current = null;
      backspaceCountRef.current = 0;
      totalKeystrokesRef.current = 0;
    } else {
      if (typingStartTimeRef.current === null) {
        typingStartTimeRef.current = Date.now();
      }
      totalKeystrokesRef.current++;
    }
  };

  const handleKeyPress = (e: any) => {
    const nativeEvent = e.nativeEvent || e;
    const key = nativeEvent.key;
    const isShift = nativeEvent.shiftKey;
    const isComposing = (nativeEvent as any).isComposing === true;

    if (key === 'Backspace') {
      backspaceCountRef.current++;
      if (inputText.length === 0 && quotedSelection && onClearQuote) {
        onClearQuote();
        return;
      }
    }

    if (key === 'Escape') {
      if (isAttachMenuOpen) {
        setIsAttachMenuOpen(false);
        return;
      }
      if (quotedSelection && onClearQuote && !isGenerating) {
        onClearQuote();
        return;
      }
      if (isGenerating && typeof onStopGeneration === 'function') {
        onStopGeneration();
        return;
      }
    }

    if (key === 'Enter') {
      if (!isShift && !isComposing) {
        if (typeof e.preventDefault === 'function') {
          e.preventDefault();
        }
        if (typeof nativeEvent.preventDefault === 'function') {
          nativeEvent.preventDefault();
        }
        const trimmed = inputText.trim();
        if ((trimmed || selectedImage || attachedFile) && !isGenerating) {
          handleSend();
        }
      }
    }
  };

  const handlePaste = async (e: any) => {
    if (Platform.OS !== 'web') return;
    const clipboardData = e.clipboardData || (window as any).clipboardData;
    if (!clipboardData) return;

    const items = clipboardData.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.indexOf('image') !== -1) {
        const file = item.getAsFile();
        if (file) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          const reader = new FileReader();
          reader.onload = async (ev) => {
            const rawResult = (ev.target?.result as string) || '';
            try {
              const opt = await compressImageForVision(rawResult);
              setSelectedImage({
                uri: opt.dataUrl || `data:${opt.mimeType};base64,${opt.base64}`,
                base64: opt.base64,
                sizeKB: opt.sizeKB,
              });
            } catch {
              const rawBase64 = cleanBase64(rawResult);
              setSelectedImage({
                uri: rawResult,
                base64: rawBase64,
                sizeKB: Math.round(file.size / 1024),
              });
            }
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    }
  };

  const handleContainerClick = (e: any) => {
    // Chỉ focus khi bấm vào vùng đệm rỗng của hộp Prompt Box
    const targetTag = e?.target?.tagName?.toLowerCase();
    if (targetTag !== 'button' && targetTag !== 'svg' && targetTag !== 'path' && targetTag !== 'input' && targetTag !== 'textarea') {
      if (Platform.OS === 'web' && textareaDOMRef.current) {
        try {
          textareaDOMRef.current.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      } else {
        textInputRef.current?.focus();
      }
    }
  };

  return (
    <View
      style={[
        styles.wrapper,
        isCentered
          ? { paddingBottom: 0, paddingTop: 0, paddingHorizontal: 0 }
          : isDenseSplit
          ? { paddingHorizontal: 6, paddingBottom: 6 }
          : {},
      ]}
    >
      {/* Hidden Web File Input (supports single image/PDF or multiple code files) */}
      {Platform.OS === 'web' && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          accept={`image/*,.pdf,application/pdf,.txt,.csv,${SUPPORTED_CODE_EXTENSIONS.join(',')}`}
          onChange={handleFileInputChange}
        />
      )}

      {/* Hộp Prompt Box 1 hàng ngang thẳng tâm Lucian #452 (Online • v4.9.4) */}
      <View
        ref={containerRef}
        style={[
          styles.boxContainer,
          {
            backgroundColor: tokens.bg,
            borderColor: tokens.border,
            ...(isDark
              ? {
                  shadowColor: '#000000',
                  shadowOffset: { width: 0, height: 18 },
                  shadowOpacity: 0.72,
                  shadowRadius: 22,
                }
              : {
                  shadowColor: '#281E50',
                  shadowOffset: { width: 0, height: 18 },
                  shadowOpacity: 0.28,
                  shadowRadius: 24,
                }),
          },
          Platform.OS === 'web' && ({
            boxShadow: tokens.boxShadow,
            ['--tmr-accent' as any]: tokens.accent,
            ['--tmr-accent-2' as any]: tokens.accent2,
          } as any),
          isDenseSplit && {
            paddingVertical: 9,
            paddingHorizontal: 10,
          },
          isCentered && {
            maxWidth: isDenseSplit ? '100%' : (maxWidth || 760),
          },
          !isCentered && maxWidth ? { maxWidth } : {},
          isSplitMode ? { maxWidth: '100%' } : {},
        ]}
        {...(Platform.OS === 'web' ? { className: 'tmr-prompt-container', onClick: handleContainerClick } : {})}
      >
        {/* Viền xoay Conic Glow Spin khi đang sinh phản hồi */}
        {Platform.OS === 'web' && (
          <div
            className={`tmr-prompt-glow ${isGenerating ? 'is-gen' : ''}`}
            aria-hidden="true"
          />
        )}

        {/* HÀNG PREVIEW ẢNH & TỆP ĐÍNH KÈM (Nếu có) */}
        {(selectedImage || attachedFile) && (
          <View style={styles.previewContainer}>
            {/* Preview ảnh đính kèm (Vision Lab) */}
            {selectedImage && (
              <View
                style={[
                  styles.imagePreviewContainer,
                  { backgroundColor: isDark ? '#262833' : '#F3F4F6', borderColor: tokens.borderSubtle },
                ]}
              >
                <Image source={{ uri: selectedImage.uri }} style={styles.imagePreview} />
                <View style={styles.imageLabelBox}>
                  <Text style={[styles.imagePreviewLabel, { color: tokens.text }]} numberOfLines={1}>
                    {selectedImage.sizeKB ? `${selectedImage.sizeKB} KB • Vision Lab` : 'Ảnh gửi kèm'}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 3 }}>
                    <Pressable
                      onPress={() => {
                        setVisionOcrMode((prev) =>
                          prev === 'AUTO'
                            ? 'OCR_ONLY'
                            : prev === 'OCR_ONLY'
                            ? 'INCLUDE_IMAGE'
                            : 'AUTO'
                        );
                      }}
                      style={[
                        {
                          alignSelf: 'flex-start',
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)',
                          backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                      hitSlop={4}
                    >
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: '600',
                          color: tokens.sub,
                        }}
                        numberOfLines={1}
                      >
                        {visionOcrMode === 'AUTO'
                          ? 'Tự động (OCR thông minh)'
                          : visionOcrMode === 'OCR_ONLY'
                          ? 'Chỉ gửi OCR (tiết kiệm)'
                          : 'Kèm ảnh gốc'}
                      </Text>
                    </Pressable>

                    {/* Chip chuyển chế độ Soi Chuyên ngành (Ngày 47 — chỉ hiện khi có ảnh đính kèm) */}
                    <Pressable
                      onPress={() => {
                        setVisionInspectorMode((prev) =>
                          prev === 'AUTO'
                            ? 'CIRCUIT_BREADBOARD'
                            : prev === 'CIRCUIT_BREADBOARD'
                            ? 'FINANCE_CHART'
                            : prev === 'FINANCE_CHART'
                            ? 'MECHANICS_DIAGRAM'
                            : 'AUTO'
                        );
                      }}
                      style={[
                        {
                          alignSelf: 'flex-start',
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderColor:
                            visionInspectorMode !== 'AUTO'
                              ? isDark
                                ? 'rgba(255,255,255,0.42)'
                                : 'rgba(0,0,0,0.42)'
                              : isDark
                              ? 'rgba(255,255,255,0.16)'
                              : 'rgba(0,0,0,0.14)',
                          backgroundColor:
                            visionInspectorMode !== 'AUTO'
                              ? isDark
                                ? 'rgba(255,255,255,0.14)'
                                : 'rgba(0,0,0,0.09)'
                              : isDark
                              ? 'rgba(255,255,255,0.06)'
                              : 'rgba(0,0,0,0.04)',
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                      hitSlop={4}
                    >
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: '600',
                          color: visionInspectorMode !== 'AUTO' ? tokens.text : tokens.sub,
                        }}
                        numberOfLines={1}
                      >
                        {visionInspectorMode === 'AUTO'
                          ? 'Tự động'
                          : visionInspectorMode === 'CIRCUIT_BREADBOARD'
                          ? 'Soi Mạch'
                          : visionInspectorMode === 'FINANCE_CHART'
                          ? 'Soi Biểu đồ'
                          : 'Soi Cơ học'}
                      </Text>
                    </Pressable>

                    {onOpenVisionInspectorWithPendingImage && (
                      <Pressable
                        onPress={() => {
                          const dataUrl =
                            selectedImage.uri && selectedImage.uri.startsWith('data:image/')
                              ? selectedImage.uri
                              : `data:image/jpeg;base64,${selectedImage.base64}`;
                          onOpenVisionInspectorWithPendingImage(
                            dataUrl,
                            inputText,
                            visionInspectorMode
                          );
                        }}
                        style={[
                          {
                            alignSelf: 'flex-start',
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)',
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                        hitSlop={4}
                      >
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: '600',
                            color: tokens.text,
                          }}
                          numberOfLines={1}
                        >
                          Khoanh vùng
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
                <Pressable
                  style={[
                    styles.removeImageBtn,
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                  onPress={() => {
                    setSelectedImage(null);
                    setVisionOcrMode('AUTO');
                    setVisionInspectorMode('AUTO');
                  }}
                  hitSlop={6}
                >
                  <X size={12} color="#FFFFFF" strokeWidth={2.5} />
                </Pressable>
              </View>
            )}

            {/* Preview tệp văn bản / code / pdf đính kèm */}
            {attachedFile && (
              <View
                style={[
                  styles.filePreviewContainer,
                  { backgroundColor: isDark ? '#262833' : '#F3F4F6', borderColor: tokens.borderSubtle },
                ]}
              >
                <View
                  style={[
                    styles.filePreviewIconBox,
                    { backgroundColor: isDark ? 'rgba(125, 180, 255, 0.18)' : 'rgba(47, 143, 224, 0.12)' },
                  ]}
                >
                  <FileText size={15} color={tokens.accent2} strokeWidth={2} />
                </View>
                <Text style={[styles.filePreviewLabel, { color: tokens.text }]} numberOfLines={1}>
                  {attachedFile.name} ({attachedFile.sizeKB} KB)
                </Text>
                <Pressable
                  style={[
                    styles.removeFileBtn,
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                  onPress={() => setAttachedFile(null)}
                  hitSlop={6}
                >
                  <X size={12} color="#FFFFFF" strokeWidth={2.5} />
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* HÀNG CHIP DỰ ÁN CODE CỤC BỘ ĐANG CHỜ GỬI (CHỈ HIỆN KHI ĐÍNH KÈM CODE) */}
        {pendingRepo && (
          <View
            style={[
              styles.quoteChipRow,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                borderColor: tokens.borderSubtle,
              },
            ]}
          >
            <Text
              style={[styles.quoteChipText, { color: tokens.text }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {(() => {
                if (pendingRepo.status === 'parsing') {
                  return '⌘ Đang đọc tệp mã nguồn cục bộ...';
                }
                if (pendingRepo.status === 'error') {
                  return `⌘ Dự án cục bộ — ${pendingRepo.error || 'Không có file code hợp lệ'}`;
                }
                const b = pendingRepo.bundle;
                if (!b) return '⌘ Dự án cục bộ';
                const topLangs = Object.entries(b.languageStats || {})
                  .sort((x, y) => y[1] - x[1])
                  .slice(0, 3)
                  .map(([lang]) =>
                    lang === 'TypeScript'
                      ? 'TS'
                      : lang === 'JavaScript'
                      ? 'JS'
                      : lang === 'Python'
                      ? 'Py'
                      : lang
                  )
                  .join(', ');
                const blockedSecrets = (b.skippedFiles || []).filter((s) =>
                  s.includes('bảo mật')
                ).length;
                const langPart = topLangs ? ` (${topLangs})` : '';
                const secPart = blockedSecrets > 0 ? ` • đã chặn ${blockedSecrets} tệp nhạy cảm` : '';
                return `⌘ Dự án cục bộ • ${b.files.length} file${langPart}${secPart}`;
              })()}
            </Text>
            <Pressable
              onPress={() => onClearRepo?.()}
              hitSlop={6}
              aria-label="Gỡ dự án cục bộ"
              style={({ pressed }) => [
                styles.quoteChipClearBtn,
                pressed && { opacity: 0.6 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={13} color={tokens.sub} strokeWidth={2.2} />
            </Pressable>
          </View>
        )}

        {/* HÀNG CHIP TỆP PDF ĐANG ĐỌC / SẴN SÀNG (CHỈ HIỆN KHI ĐÍNH KÈM PDF) */}
        {pendingPdf && (
          <View
            style={[
              styles.quoteChipRow,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                borderColor: tokens.borderSubtle,
              },
            ]}
          >
            <Text
              style={[styles.quoteChipText, { color: tokens.text }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {pendingPdf.status === 'parsing'
                ? `📄 Đang đọc ${pendingPdf.fileName}${pendingPdf.progressText ? ` (${pendingPdf.progressText})` : '...'}`
                : pendingPdf.status === 'error'
                ? `📄 ${pendingPdf.fileName} — ${pendingPdf.error || 'Lỗi đọc PDF'}`
                : pendingPdf.doc?.isLikelyScanned
                ? `📄 ${pendingPdf.doc.fileName} • ${pendingPdf.doc.totalPages} trang • PDF dạng ảnh scan — nên chụp dán Cmd+V`
                : `📄 ${pendingPdf.doc?.fileName || pendingPdf.fileName} • ${pendingPdf.doc?.totalPages || 0} trang`}
            </Text>
            <Pressable
              onPress={() => onClearPdf?.()}
              hitSlop={6}
              aria-label="Gỡ tệp PDF"
              style={({ pressed }) => [
                styles.quoteChipClearBtn,
                pressed && { opacity: 0.6 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={13} color={tokens.sub} strokeWidth={2.2} />
            </Pressable>
          </View>
        )}

        {/* HÀNG QUOTE CHIP KHI BÔI ĐEN TỪ BONG BÓNG CHAT ("✦ Hỏi Tomorrow") */}
        {quotedSelection && (
          <View
            style={[
              styles.quoteChipRow,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)',
                borderColor: tokens.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.quoteChipIcon, { color: tokens.sub }]}>↳</Text>
            <Text
              style={[styles.quoteChipText, { color: tokens.text }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {quotedSelection.text.length > 120
                ? `${quotedSelection.text.slice(0, 117).trim()}...`
                : quotedSelection.text}
            </Text>
            <Pressable
              onPress={() => onClearQuote?.()}
              hitSlop={6}
              aria-label="Gỡ đoạn trích dẫn"
              style={({ pressed }) => [
                styles.quoteChipClearBtn,
                pressed && { opacity: 0.6 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={13} color={tokens.sub} strokeWidth={2.2} />
            </Pressable>
          </View>
        )}

        {/* HÀNG NHẬP LIỆU CHÍNH (1 HÀNG NGANG THẲNG TÂM: [+] — Ô NHẬP — [↑]) */}
        <View
          style={styles.promptRow}
          {...(Platform.OS === 'web' ? { className: 'tmr-prompt-row' } : {})}
        >
          {/* TRÁI: Nút tròn dấu + (34x34px) kèm Keep-Mounted Popover */}
          {Platform.OS === 'web' ? (
            <div
              ref={attachWrapperRef}
              className="tmr-plus-container"
              style={{
                position: 'relative',
                width: 34,
                height: 34,
                flexShrink: 0,
                zIndex: 50,
              }}
            >
              {/* Popover đính kèm Keep-Mounted ép ẩn tuyệt đối bằng inline style thuần DOM Web */}
              <div
                role="menu"
                aria-hidden={!isAttachMenuOpen}
                style={{
                  position: 'absolute',
                  bottom: 'calc(100% + 10px)',
                  left: 0,
                  zIndex: 60,
                  minWidth: 124,
                  borderRadius: 16,
                  padding: 4,
                  border: `1px solid ${tokens.border}`,
                  backgroundColor: isDark ? '#232530' : '#FFFFFF',
                  boxShadow: isDark
                    ? '0 10px 25px -5px rgba(0,0,0,0.6), 0 4px 10px -2px rgba(0,0,0,0.4)'
                    : '0 10px 25px -5px rgba(0,0,0,0.15), 0 4px 10px -2px rgba(0,0,0,0.08)',
                  opacity: isAttachMenuOpen ? 1 : 0,
                  visibility: isAttachMenuOpen ? 'visible' : 'hidden',
                  pointerEvents: isAttachMenuOpen ? 'auto' : 'none',
                  transformOrigin: 'bottom left',
                  transform: isAttachMenuOpen
                    ? 'translate3d(0, 0, 0) scale(1)'
                    : 'translate3d(0, 6px, 0) scale(0.95)',
                  transition: isAttachMenuOpen
                    ? 'opacity 140ms ease, transform 190ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0s'
                    : 'opacity 140ms ease, transform 190ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 190ms',
                  willChange: 'opacity, transform',
                  boxSizing: 'border-box',
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={isAttachMenuOpen ? 0 : -1}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 12,
                    border: 'none',
                    background: 'transparent',
                    color: tokens.text,
                    fontSize: 14,
                    fontWeight: 600,
                    letterSpacing: -0.2,
                    cursor: 'pointer',
                    fontFamily:
                      "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif",
                    transition: 'background-color 0.12s ease',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = isDark
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(0,0,0,0.05)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsAttachMenuOpen(false);
                    if (fileInputRef.current) {
                      fileInputRef.current.click();
                    }
                  }}
                >
                  <Paperclip size={15} color={tokens.text} strokeWidth={2} />
                  <span>Tệp</span>
                </button>
              </div>

              <Pressable
                style={({ pressed }) => [
                  styles.plusButton,
                  {
                    borderColor: tokens.borderSubtle,
                    backgroundColor: isAttachMenuOpen
                      ? isDark
                        ? 'rgba(255,255,255,0.12)'
                        : 'rgba(0,0,0,0.08)'
                      : 'transparent',
                  },
                  pressed && { transform: [{ scale: 0.93 }] },
                  {
                    cursor: 'pointer',
                  } as any,
                ]}
                onPress={(e) => {
                  if (e && typeof (e as any).stopPropagation === 'function') {
                    (e as any).stopPropagation();
                  }
                  setIsAttachMenuOpen((prev) => !prev);
                }}
                disabled={isGenerating}
                hitSlop={6}
                aria-label="Đính kèm tệp"
                {...({ className: `tmr-add ${isAttachMenuOpen ? 'is-open' : ''}` } as any)}
              >
                <Plus
                  size={16}
                  color={isAttachMenuOpen ? tokens.text : tokens.sub}
                  strokeWidth={2}
                />
              </Pressable>
            </div>
          ) : (
            <View style={styles.plusContainer}>
              {isAttachMenuOpen && (
                <View
                  style={[
                    styles.attachPopover,
                    {
                      backgroundColor: isDark ? '#232530' : '#FFFFFF',
                      borderColor: tokens.border,
                    },
                  ]}
                >
                  <Pressable
                    style={styles.attachMenuItem}
                    onPress={() => {
                      setIsAttachMenuOpen(false);
                      handlePickImageNative();
                    }}
                  >
                    <Paperclip size={15} color={tokens.text} strokeWidth={2} />
                    <Text style={[styles.attachMenuText, { color: tokens.text }]}>Tệp</Text>
                  </Pressable>
                </View>
              )}

              <Pressable
                style={({ pressed }) => [
                  styles.plusButton,
                  {
                    borderColor: tokens.borderSubtle,
                    backgroundColor: isAttachMenuOpen
                      ? isDark
                        ? 'rgba(255,255,255,0.12)'
                        : 'rgba(0,0,0,0.08)'
                      : 'transparent',
                  },
                  pressed && { transform: [{ scale: 0.93 }] },
                ]}
                onPress={() => setIsAttachMenuOpen((prev) => !prev)}
                disabled={isGenerating}
                hitSlop={6}
                aria-label="Đính kèm tệp"
              >
                <Plus
                  size={16}
                  color={isAttachMenuOpen ? tokens.text : tokens.sub}
                  strokeWidth={2}
                  style={{ transform: [{ rotate: isAttachMenuOpen ? '45deg' : '0deg' }] }}
                />
              </Pressable>
            </View>
          )}

          {/* GIỮA: Ô NHẬP TEXTAREA THẲNG TÂM TUYỆT ĐỐI (34px KHỞI TẠO, TỰ GIÃN TỐI ĐA 106px) */}
          <View
            style={styles.textareaWrapper}
            {...(Platform.OS === 'web' ? { className: 'tmr-prompt-textarea-wrap' } : {})}
          >
            <TextInput
              ref={textInputRef}
              rows={1}
              style={[
                styles.textareaInput,
                {
                  color: tokens.text,
                  fontSize: isDenseSplit ? 13.5 : isSplitMode ? 14.5 : 15.5,
                  fontWeight: '500',
                  ...(Platform.OS !== 'web' ? { height: Math.min(106, Math.max(34, inputHeight)) } : {}),
                },
                Platform.OS === 'web' &&
                  ({
                    outlineStyle: 'none',
                    boxSizing: 'border-box',
                    resize: 'none',
                  } as any),
              ]}
              placeholder={placeholder}
              placeholderTextColor={tokens.placeholder}
              value={inputText}
              onChangeText={handleTextChange}
              onKeyPress={handleKeyPress}
              {...(Platform.OS === 'web'
                ? {
                    className: 'tmr-prompt-textarea',
                    onKeyDown: handleKeyPress,
                    onPaste: handlePaste,
                  }
                : {})}
              multiline
              maxLength={4000}
              editable={!disabled}
            />
          </View>

          {/* PHẢI: NÚT TRÒN GỬI / DỪNG BIẾN HÌNH (34x34px) */}
          <Pressable
            ref={actionButtonRef}
            style={({ pressed }) => [
              styles.actionButton,
              isGenerating
                ? {
                    backgroundColor: tokens.sendActiveBg,
                    opacity: 1,
                  }
                : isReadyToSend
                ? {
                    backgroundColor: tokens.sendActiveBg,
                    opacity: 1,
                  }
                : {
                    backgroundColor: tokens.sendDisabledBg,
                    opacity: 0.75,
                  },
              pressed && { transform: [{ scale: 0.92 }] },
              Platform.OS === 'web' && ({
                cursor: isGenerating || isReadyToSend ? 'pointer' : 'default',
              } as any),
            ]}
            onPress={handleActionClick}
            disabled={!isGenerating && !isReadyToSend}
            hitSlop={6}
            aria-label={isGenerating ? 'Dừng tạo phản hồi' : 'Gửi tin nhắn'}
            aria-disabled={!isGenerating && !isReadyToSend}
            {...(Platform.OS === 'web' ? { className: 'tmr-action-btn-bump' } : {})}
          >
            {isGenerating ? (
              <Square
                size={11}
                color={tokens.sendActiveFg}
                fill={tokens.sendActiveFg}
                style={{ borderRadius: 2 }}
              />
            ) : (
              <ArrowUp
                size={18}
                color={isReadyToSend ? tokens.sendActiveFg : tokens.sendDisabledFg}
                strokeWidth={2.3}
              />
            )}
          </Pressable>
        </View>

        {/* Trực quan ẩn hỗ trợ Accessibility */}
        {Platform.OS === 'web' && (
          <p className="tmr-prompt-sr-only" role="status">
            {isGenerating ? 'Đang tạo câu trả lời...' : 'Sẵn sàng nhập tin nhắn.'}
          </p>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 4,
    backgroundColor: 'transparent',
    ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box' } as any) : {}),
  },
  boxContainer: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    borderRadius: 28,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    position: 'relative',
    overflow: 'visible',
    ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box' } as any) : {}),
  },
  previewContainer: {
    width: '100%',
    marginBottom: 6,
    gap: 6,
  },
  promptRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    width: '100%',
    gap: 10,
    minHeight: 34,
  },
  plusContainer: {
    position: 'relative',
    width: 34,
    height: 34,
    flexShrink: 0,
    zIndex: 50,
  },
  plusButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachPopover: {
    position: 'absolute',
    bottom: 44,
    left: 0,
    minWidth: 120,
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 14,
    zIndex: 100,
  },
  attachMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  attachMenuText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
    fontFamily:
      Platform.OS === 'web'
        ? "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif"
        : undefined,
  },
  textareaWrapper: {
    flex: 1,
    minWidth: 0,
    minHeight: 34,
    justifyContent: 'center',
    position: 'relative',
  },
  textareaInput: {
    flex: 1,
    width: '100%',
    minHeight: 34,
    maxHeight: 106,
    lineHeight: 24,
    fontSize: 15.5,
    fontWeight: '500',
    letterSpacing: -0.15,
    paddingTop: 5,
    paddingBottom: 5,
    paddingHorizontal: 2,
    margin: 0,
    fontFamily:
      Platform.OS === 'web'
        ? "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif"
        : undefined,
  },
  actionButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  imagePreviewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 5,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    width: '100%',
  },
  imagePreview: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  imageLabelBox: {
    flex: 1,
  },
  imagePreviewLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  removeImageBtn: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  filePreviewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    width: '100%',
  },
  filePreviewIconBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filePreviewLabel: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  removeFileBtn: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 4,
    width: '100%',
  },
  quoteChipIcon: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 0,
  },
  quoteChipText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 17,
  },
  quoteChipClearBtn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
