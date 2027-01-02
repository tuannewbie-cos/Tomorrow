// components/CameraSandboxModal.tsx — Tomorrow v4.46 (Day 50 — Phase 4 Vision Lab)
// Ember Monochrome Zero-Trust Camera Sandbox & On-Device MediaPipe Face Mesh 478 Studio.
// Strictly DESIGN.md Dark/Light monochrome (no neon colors):
// - Tab 1: Xem trước & Face Mesh 478 — 16:9 local <video> + flush <FaceMeshOverlayCanvas />,
//   Camera Sandbox start/shutter, "🕸️ Bật Face Mesh 478 / Tắt Mesh", 4 overlay modes
//   (Viền & Mống mắt | Lưới 478 | Điểm nút | Ẩn lưới), 1-tap Hardware Kill Switch (⌘⇧X),
//   compact RAM telemetry strip (Yaw/Pitch/Roll, EAR, MAR, Distance, Top 3 blendshapes, ms, GPU/CPU).
// - Tab 2: Trạng thái 478 Điểm & Cổng GĐ4 — WebGL2/WASM/Actual Delegate (GPU/CPU), Adaptive FPS
//   power-saving status, and 4 readiness rows for Days 51–54 (Local Face ID, 52 Blendshapes, EAR, MAR).
// - Tab 3: Tường lửa 0% Cloud — 4 real-time verification tiles (0 B Cloud, 0 B Disk, RAM frames,
//   Blocked leaks), Self-Test verifying raw media + 478 landmarks + invariantAnchors are blocked 100%,
//   and RAM-only Session Audit Log.

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Platform,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import {
  X,
  Camera,
  CameraOff,
  ShieldCheck,
  ShieldAlert,
  Square,
  Eye,
  EyeOff,
  FlipHorizontal2,
  RefreshCw,
  Trash2,
  Lock,
  Cpu,
  Network,
  Activity,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode, DARK_THEME } from '../constants/theme';
import {
  CAMERA_ZERO_TRUST_POLICY,
  cameraSandboxController,
  detectCameraCapability,
  type CameraPrivacyTelemetry,
  type LightingQuality,
  type ZeroCloudSelfTestResult,
} from '../services/cameraSandboxService';
import {
  FACE_MESH_POLICY,
  faceMeshController,
  type FaceMeshOverlayMode,
  type FaceMeshTelemetry,
} from '../services/faceMeshService';
import { microExpressionController } from '../services/microExpressionService';
import { FaceMeshOverlayCanvas } from './FaceMeshOverlayCanvas';
import { MicroExpressionTelemetryPanel } from './MicroExpressionTelemetryPanel';

export interface CameraSandboxModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenLocalFaceId?: () => void;
  focusFatigueSection?: boolean;
  theme?: ThemeColors;
  themeMode?: ThemeMode;
}

type StudioTab = 'PREVIEW_MESH' | 'MESH_PORT_STATUS' | 'ZERO_CLOUD_FIREWALL';

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const isHovered = (state: PressableStateCallbackType): boolean =>
  Boolean((state as WebPressableState).hovered);
const webCursor = (kind: 'pointer' | 'not-allowed' = 'pointer'): ViewStyle | false =>
  Platform.OS === 'web' && ({ cursor: kind } as unknown as ViewStyle);

const BATTERY_FPS_OPTIONS = [5, 10, 15] as const;

const OVERLAY_MODE_OPTIONS: ReadonlyArray<{
  mode: FaceMeshOverlayMode;
  label: string;
}> = [
  { mode: 'CONTOURS_IRIS', label: 'Viền & Mống mắt' },
  { mode: 'FULL_TESSELATION', label: 'Lưới 478' },
  { mode: 'LANDMARKS_DOTS', label: 'Điểm nút' },
  { mode: 'OFF', label: 'Ẩn lưới' },
];

function formatLightingLabelVi(quality?: LightingQuality): string {
  switch (quality) {
    case 'DARK':
      return 'Hơi tối';
    case 'OK':
      return 'Đủ sáng';
    case 'BRIGHT':
      return 'Sáng mạnh';
    case 'OVEREXPOSED':
      return 'Chói gắt';
    default:
      return 'Đang đo...';
  }
}

function formatDistanceHintVi(hint?: 'TOO_CLOSE' | 'OPTIMAL' | 'TOO_FAR'): string {
  switch (hint) {
    case 'TOO_CLOSE':
      return 'Quá gần';
    case 'TOO_FAR':
      return 'Hơi xa';
    case 'OPTIMAL':
      return 'Tối ưu';
    default:
      return '—';
  }
}

function formatAuditTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatSignedDeg(deg: number): string {
  const r = Math.round(deg);
  return r >= 0 ? `+${r}°` : `${r}°`;
}

export const CameraSandboxModal: React.FC<CameraSandboxModalProps> = ({
  visible,
  onClose,
  onOpenLocalFaceId,
  focusFatigueSection = false,
  theme = DARK_THEME,
}) => {
  const isDark = theme.mode === 'dark';

  const [activeTab, setActiveTab] = useState<StudioTab>('PREVIEW_MESH');
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const fatigueSectionYRef = useRef<number>(0);
  const [telemetry, setTelemetry] = useState<CameraPrivacyTelemetry>(() =>
    cameraSandboxController.getTelemetry()
  );
  const [meshTelemetry, setMeshTelemetry] = useState<FaceMeshTelemetry>(() =>
    faceMeshController.getTelemetry()
  );
  const [capability, setCapability] = useState(() => detectCameraCapability());
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(undefined);
  const [showHud, setShowHud] = useState<boolean>(true);
  const [selfTestResult, setSelfTestResult] = useState<ZeroCloudSelfTestResult | null>(null);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [isStartingMesh, setIsStartingMesh] = useState<boolean>(false);
  const [meshNotice, setMeshNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Subscribe to singleton controllers telemetry
  useEffect(() => {
    const unsubCam = cameraSandboxController.subscribeTelemetry((next) => {
      setTelemetry(next);
    });
    const unsubMesh = faceMeshController.subscribeTelemetry((next) => {
      setMeshTelemetry(next);
    });
    return () => {
      unsubCam();
      unsubMesh();
    };
  }, []);

  // Re-probe environment capability and available devices when modal opens
  useEffect(() => {
    if (!visible) return;
    setCapability(detectCameraCapability());
    setMeshNotice(null);
    cameraSandboxController.refreshDevices().catch(() => {});
    if (focusFatigueSection) {
      setActiveTab('PREVIEW_MESH');
      const timer = setTimeout(() => {
        if (scrollViewRef.current) {
          if (fatigueSectionYRef.current > 0) {
            scrollViewRef.current.scrollTo({
              y: Math.max(0, fatigueSectionYRef.current - 12),
              animated: true,
            });
          } else {
            scrollViewRef.current.scrollToEnd({ animated: true });
          }
        }
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [visible, focusFatigueSection]);

  // Close modal on Escape key
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onClose]);

  // Bind live local MediaStream directly to HTML <video> element on Web & share with FaceMeshController
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const videoEl = videoRef.current;
    if (!videoEl) {
      faceMeshController.bindLocalVideoElement(null);
      return;
    }

    if (visible && activeTab === 'PREVIEW_MESH' && telemetry.state === 'LIVE_LOCAL') {
      const stream = cameraSandboxController.getActiveMediaStream();
      if (stream) {
        if ((videoEl as unknown as { srcObject: unknown }).srcObject !== stream) {
          (videoEl as unknown as { srcObject: unknown }).srcObject = stream;
        }
        videoEl.play().catch(() => {});
        faceMeshController.bindLocalVideoElement(videoEl);
      }
    } else {
      faceMeshController.bindLocalVideoElement(null);
      try {
        videoEl.pause();
        (videoEl as unknown as { srcObject: unknown }).srcObject = null;
      } catch {
        // ignore
      }
    }

    return () => {
      faceMeshController.bindLocalVideoElement(null);
    };
  }, [visible, telemetry.state, telemetry.activeDeviceId, activeTab]);

  const isCameraActive =
    telemetry.state === 'LIVE_LOCAL' ||
    telemetry.state === 'PAUSED_SHUTTER' ||
    telemetry.state === 'REQUESTING_PERMISSION';

  const isMeshRunning =
    meshTelemetry.state === 'LOADING_MODEL' ||
    meshTelemetry.state === 'TRACKING_GPU' ||
    meshTelemetry.state === 'TRACKING_CPU' ||
    meshTelemetry.state === 'NO_FACE' ||
    meshTelemetry.state === 'PAUSED_SHUTTER';

  const handleStartCamera = useCallback(async () => {
    if (isStarting) return;
    setIsStarting(true);
    setMeshNotice(null);
    try {
      await cameraSandboxController.startCamera({
        userInitiated: true,
        deviceId: selectedDeviceId,
        targetFps: telemetry.targetFps,
        mirrored: telemetry.mirrored,
      });
    } finally {
      setIsStarting(false);
    }
  }, [isStarting, selectedDeviceId, telemetry.targetFps, telemetry.mirrored]);

  const handleToggleFaceMesh = useCallback(async () => {
    setMeshNotice(null);
    if (isMeshRunning) {
      faceMeshController.disposeFaceMesh('user_disabled');
      return;
    }
    if (telemetry.state !== 'LIVE_LOCAL' && telemetry.state !== 'PAUSED_SHUTTER') {
      setMeshNotice('Hãy bấm "Bật Camera Cục bộ (RAM)" trước khi kích hoạt Face Mesh 478.');
      return;
    }
    if (isStartingMesh) return;
    setIsStartingMesh(true);
    try {
      const res = await faceMeshController.enableFaceMesh({
        userInitiated: true,
        overlayMode: meshTelemetry.overlayMode,
        targetFps: telemetry.targetFps,
      });
      if (!res.ok && res.errorMessageVi) {
        setMeshNotice(res.errorMessageVi);
      }
    } finally {
      setIsStartingMesh(false);
    }
  }, [isMeshRunning, isStartingMesh, telemetry.state, telemetry.targetFps, meshTelemetry.overlayMode]);

  const handleToggleShutter = useCallback(() => {
    if (telemetry.state === 'LIVE_LOCAL') {
      cameraSandboxController.pauseShutter();
    } else if (telemetry.state === 'PAUSED_SHUTTER') {
      cameraSandboxController.resumeShutter();
    }
  }, [telemetry.state]);

  const handleKillHardware = useCallback(() => {
    setMeshNotice(null);
    microExpressionController.wipeMicroExpressionRam('hardware_kill_switch');
    faceMeshController.disposeFaceMesh('hardware_kill_switch');
    cameraSandboxController.killCamera('hardware_kill_switch');
  }, []);

  const handleCloseAndStop = useCallback(() => {
    setMeshNotice(null);
    microExpressionController.wipeMicroExpressionRam('modal_close_stop');
    faceMeshController.disposeFaceMesh('modal_close_stop');
    cameraSandboxController.killCamera('modal_close_stop');
    onClose();
  }, [onClose]);

  const handleRecheckCapability = useCallback(() => {
    setCapability(detectCameraCapability());
    cameraSandboxController.refreshDevices().catch(() => {});
    if (telemetry.state === 'ERROR') {
      cameraSandboxController.killCamera('device_error');
    }
  }, [telemetry.state]);

  const handleRunSelfTest = useCallback(() => {
    const res = cameraSandboxController.runZeroCloudSelfTest();
    setSelfTestResult(res);
  }, []);

  const handleSelectFps = useCallback((fpsVal: number) => {
    cameraSandboxController.setTargetFps(fpsVal);
    faceMeshController.setTargetFps(fpsVal);
  }, []);

  const handleSelectDevice = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      if (telemetry.state === 'LIVE_LOCAL' || telemetry.state === 'PAUSED_SHUTTER') {
        await cameraSandboxController.switchDevice(deviceId);
      }
    },
    [telemetry.state]
  );

  const recentAuditEntries = useMemo(() => {
    return [...telemetry.auditLog].reverse().slice(0, 20);
  }, [telemetry.auditLog]);

  // Ember Monochrome surface tokens
  const surfaceBg = isDark ? '#171717' : '#FFFFFF';
  const cardBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const subtleBg = isDark ? '#242429' : '#EFEFF1';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E5E5EA';
  const strongBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(9, 9, 11, 0.16)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const primaryBtnBg = isDark ? '#F4F4F5' : '#111113';
  const primaryBtnText = isDark ? '#111113' : '#FFFFFF';
  const killBtnBg = isDark ? '#991B1B' : '#DC2626';
  const killBtnText = '#FFFFFF';

  const meshSummary = meshTelemetry.latestSummary;
  const top3Blendshapes = meshSummary?.topBlendshapes.slice(0, 3) || [];

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          Platform.OS === 'web'
            ? ({ backdropFilter: 'blur(6px)' } as unknown as ViewStyle)
            : undefined,
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: surfaceBg,
              borderColor: strongBorder,
            },
            Platform.OS === 'web'
              ? ({
                  boxShadow: isDark
                    ? '0 24px 64px rgba(0,0,0,0.65)'
                    : '0 24px 64px rgba(0,0,0,0.16)',
                } as unknown as ViewStyle)
              : undefined,
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: borderCol }]}>
            <View style={styles.headerTitleGroup}>
              <View
                style={[
                  styles.headerIconBox,
                  { backgroundColor: subtleBg, borderColor: borderCol },
                ]}
              >
                <Camera size={16} color={textPrimary} strokeWidth={1.9} />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: textPrimary }]}>
                  Camera Sandbox & Face Mesh 478
                </Text>
                <Text style={[styles.headerSub, { color: textSecondary }]}>
                  Zero-Trust RAM-Only • MediaPipe Cục bộ • 0% Cloud • 0% Disk
                </Text>
              </View>
            </View>

            <View style={styles.headerRight}>
              {isCameraActive && (
                <Pressable
                  onPress={handleCloseAndStop}
                  style={(state) => [
                    styles.headerStopCloseBtn,
                    {
                      backgroundColor:
                        state.pressed || isHovered(state) ? subtleBg : cardBg,
                      borderColor: strongBorder,
                    },
                    webCursor(),
                  ]}
                >
                  <Square size={9} color={textPrimary} fill={textPrimary} />
                  <Text style={[styles.headerStopCloseText, { color: textPrimary }]}>
                    Đóng & Ngắt
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={onClose}
                accessibilityLabel="Đóng Camera Sandbox"
                style={(state) => [
                  styles.closeBtn,
                  {
                    backgroundColor:
                      state.pressed || isHovered(state) ? subtleBg : 'transparent',
                  },
                  webCursor(),
                ]}
              >
                <X size={18} color={textSecondary} />
              </Pressable>
            </View>
          </View>

          {/* 3 Compact Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: borderCol, backgroundColor: cardBg }]}>
            <Pressable
              onPress={() => setActiveTab('PREVIEW_MESH')}
              style={(state) => [
                styles.tabBtn,
                activeTab === 'PREVIEW_MESH' && {
                  backgroundColor: surfaceBg,
                  borderColor: strongBorder,
                },
                activeTab !== 'PREVIEW_MESH' &&
                  isHovered(state) && { backgroundColor: subtleBg },
                webCursor(),
              ]}
            >
              <Camera
                size={13.5}
                color={activeTab === 'PREVIEW_MESH' ? textPrimary : textSecondary}
              />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: activeTab === 'PREVIEW_MESH' ? textPrimary : textSecondary,
                    fontWeight: activeTab === 'PREVIEW_MESH' ? '700' : '500',
                  },
                ]}
              >
                Xem trước & Face Mesh 478
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('MESH_PORT_STATUS')}
              style={(state) => [
                styles.tabBtn,
                activeTab === 'MESH_PORT_STATUS' && {
                  backgroundColor: surfaceBg,
                  borderColor: strongBorder,
                },
                activeTab !== 'MESH_PORT_STATUS' &&
                  isHovered(state) && { backgroundColor: subtleBg },
                webCursor(),
              ]}
            >
              <Network
                size={13.5}
                color={activeTab === 'MESH_PORT_STATUS' ? textPrimary : textSecondary}
              />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: activeTab === 'MESH_PORT_STATUS' ? textPrimary : textSecondary,
                    fontWeight: activeTab === 'MESH_PORT_STATUS' ? '700' : '500',
                  },
                ]}
              >
                Trạng thái 478 Điểm & Cổng GĐ4
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('ZERO_CLOUD_FIREWALL')}
              style={(state) => [
                styles.tabBtn,
                activeTab === 'ZERO_CLOUD_FIREWALL' && {
                  backgroundColor: surfaceBg,
                  borderColor: strongBorder,
                },
                activeTab !== 'ZERO_CLOUD_FIREWALL' &&
                  isHovered(state) && { backgroundColor: subtleBg },
                webCursor(),
              ]}
            >
              <ShieldCheck
                size={13.5}
                color={activeTab === 'ZERO_CLOUD_FIREWALL' ? textPrimary : textSecondary}
              />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: activeTab === 'ZERO_CLOUD_FIREWALL' ? textPrimary : textSecondary,
                    fontWeight: activeTab === 'ZERO_CLOUD_FIREWALL' ? '700' : '500',
                  },
                ]}
              >
                Tường lửa 0% Cloud
              </Text>
            </Pressable>
          </View>

          {/* Body */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {activeTab === 'PREVIEW_MESH' ? (
              <View style={styles.tabSection}>
                {/* Commitment Strip */}
                <View style={[styles.commitmentBar, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <Lock size={13} color={textPrimary} />
                  <Text style={[styles.commitmentText, { color: textPrimary }]}>
                    100% SUY LUẬN CỤC BỘ TRÊN RAM • 0 B tải lên mây • 0 B lưu đĩa • Audio: TẮT
                  </Text>
                </View>

                {/* 16:9 Preview Stage with flush FaceMeshOverlayCanvas */}
                <View
                  style={[
                    styles.viewport,
                    {
                      backgroundColor: isDark ? '#0D0D0F' : '#141416',
                      borderColor: strongBorder,
                    },
                  ]}
                >
                  {telemetry.state === 'LIVE_LOCAL' ? (
                    <View style={styles.liveVideoContainer}>
                      {Platform.OS === 'web' ? (
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            transform: telemetry.mirrored ? 'scaleX(-1)' : 'none',
                            display: 'block',
                          }}
                        />
                      ) : (
                        <View style={styles.stageCenter}>
                          <Camera size={28} color="#E4E4E7" />
                          <Text style={styles.stageHintLight}>
                            Luồng Camera cục bộ đang hoạt động trên RAM
                          </Text>
                        </View>
                      )}

                      {/* Flush 60fps Ember Monochrome 478-Point Face Mesh Overlay */}
                      <FaceMeshOverlayCanvas
                        active={isMeshRunning}
                        mirrored={telemetry.mirrored}
                        overlayMode={meshTelemetry.overlayMode}
                        telemetry={meshTelemetry}
                      />

                      {/* Compact Top Monochrome HUD Overlay */}
                      {showHud && (
                        <View style={styles.hudOverlay} pointerEvents="none">
                          <View style={styles.hudRow}>
                            <View style={styles.hudPill}>
                              <Text style={styles.hudText}>
                                {telemetry.resolutionLabel} •{' '}
                                {telemetry.latestMetrics
                                  ? `${telemetry.latestMetrics.measuredFps} FPS`
                                  : `${telemetry.targetFps} FPS`}
                              </Text>
                            </View>
                            <View style={styles.hudPill}>
                              <Text style={styles.hudText}>
                                Ánh sáng: {formatLightingLabelVi(telemetry.latestMetrics?.lightingQuality)} • Cloud: 0 B
                              </Text>
                            </View>
                          </View>
                        </View>
                      )}

                      {meshTelemetry.state === 'LOADING_MODEL' && (
                        <View style={styles.meshLoadingPill} pointerEvents="none">
                          <Text style={styles.hudText}>
                            Đang nạp MediaPipe WASM & Face Mesh 478 cục bộ...
                          </Text>
                        </View>
                      )}
                    </View>
                  ) : telemetry.state === 'PAUSED_SHUTTER' ? (
                    <View style={[styles.shutterCurtain, { backgroundColor: isDark ? '#141416' : '#18181B' }]}>
                      <CameraOff size={32} color="#E4E4E7" strokeWidth={1.6} />
                      <Text style={styles.shutterTitle}>Màn trập riêng tư đang đóng</Text>
                      <Text style={styles.shutterSub}>
                        Tạm dừng đọc khung hình (track.enabled = false) • Toàn bộ tọa độ Face Mesh & đệm RAM đã xóa về 0
                      </Text>
                    </View>
                  ) : telemetry.state === 'REQUESTING_PERMISSION' ? (
                    <View style={styles.stageCenter}>
                      <Camera size={28} color="#E4E4E7" strokeWidth={1.6} />
                      <Text style={styles.shutterTitle}>Đang xin quyền Camera cục bộ...</Text>
                      <Text style={styles.shutterSub}>
                        Chỉ yêu cầu luồng video (Audio đã khóa TẮT). Bạn có thể ngắt bất cứ lúc nào.
                      </Text>
                    </View>
                  ) : telemetry.state === 'ERROR' || !capability.supported ? (
                    <View style={styles.stageCenter}>
                      <ShieldAlert size={28} color="#F4F4F5" strokeWidth={1.7} />
                      <Text style={styles.shutterTitle}>
                        {telemetry.state === 'ERROR'
                          ? `Không thể bật Camera (${telemetry.lastErrorCode || 'ERROR'})`
                          : 'Môi trường chưa sẵn sàng WebRTC Camera'}
                      </Text>
                      <Text style={styles.shutterSub}>
                        {telemetry.lastErrorMessageVi || capability.guidanceVi}
                      </Text>
                      <Pressable
                        onPress={handleRecheckCapability}
                        style={(state) => [
                          styles.stageSecondaryBtn,
                          (state.pressed || isHovered(state)) && { opacity: 0.85 },
                          webCursor(),
                        ]}
                      >
                        <RefreshCw size={13} color="#111113" />
                        <Text style={styles.stageSecondaryBtnText}>Thử kiểm tra lại</Text>
                      </Pressable>
                    </View>
                  ) : (
                    /* OFF State */
                    <View style={styles.stageCenter}>
                      <View style={styles.offIconBadge}>
                        <Camera size={24} color="#F4F4F5" strokeWidth={1.7} />
                      </View>
                      <Text style={styles.shutterTitle}>Camera & Face Mesh 478 đang TẮT</Text>
                      <Text style={styles.shutterSub}>
                        Kiến trúc Zero-Trust: Camera và MediaPipe không bao giờ tự bật ngầm.
                        Bật Camera Cục bộ trước, sau đó kích hoạt Face Mesh 478 để phân tích 100% trên RAM.
                      </Text>

                      {telemetry.availableDevices.length > 1 && (
                        <View style={styles.devicePickerWrap}>
                          {telemetry.availableDevices.map((dev) => {
                            const active =
                              (selectedDeviceId || telemetry.availableDevices[0]?.deviceId) ===
                              dev.deviceId;
                            return (
                              <Pressable
                                key={dev.deviceId}
                                onPress={() => handleSelectDevice(dev.deviceId)}
                                style={[
                                  styles.deviceChip,
                                  {
                                    backgroundColor: active
                                      ? '#F4F4F5'
                                      : 'rgba(255,255,255,0.08)',
                                    borderColor: active
                                      ? '#F4F4F5'
                                      : 'rgba(255,255,255,0.18)',
                                  },
                                  webCursor(),
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.deviceChipText,
                                    { color: active ? '#111113' : '#E4E4E7' },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {dev.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}

                      <Pressable
                        onPress={handleStartCamera}
                        disabled={isStarting}
                        style={(state) => [
                          styles.stagePrimaryBtn,
                          (state.pressed || isHovered(state)) && { opacity: 0.9 },
                          webCursor(isStarting ? 'not-allowed' : 'pointer'),
                        ]}
                      >
                        <Camera size={15} color="#111113" strokeWidth={2.1} />
                        <Text style={styles.stagePrimaryBtnText}>
                          {isStarting ? 'Đang khởi động...' : 'Bật Camera Cục bộ (RAM)'}
                        </Text>
                      </Pressable>

                      <View style={styles.readinessRow}>
                        <View style={styles.readinessChip}>
                          <Cpu size={11} color="#D4D4D8" />
                          <Text style={styles.readinessText}>
                            WebGL2: {capability.webgl2Ready ? 'Sẵn sàng (GPU)' : 'CPU Fallback'}
                          </Text>
                        </View>
                        <View style={styles.readinessChip}>
                          <Cpu size={11} color="#D4D4D8" />
                          <Text style={styles.readinessText}>
                            WASM: {capability.wasmReady ? 'Sẵn sàng' : 'Chưa hỗ trợ'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                </View>

                {/* Compact RAM Telemetry Strip (ONLY visible when Face Mesh is running) */}
                {isMeshRunning && (
                  <View
                    style={[
                      styles.meshTelemetryStrip,
                      { backgroundColor: cardBg, borderColor: strongBorder },
                    ]}
                  >
                    <View style={styles.telemetryCell}>
                      <Text style={[styles.telemetryLabel, { color: textMuted }]}>Tư thế đầu</Text>
                      <Text style={[styles.telemetryVal, { color: textPrimary }]}>
                        {meshSummary?.faceDetected
                          ? `Y ${formatSignedDeg(meshSummary.headPose.yawDeg)} · P ${formatSignedDeg(
                              meshSummary.headPose.pitchDeg
                            )} · R ${formatSignedDeg(meshSummary.headPose.rollDeg)}`
                          : meshTelemetry.state === 'LOADING_MODEL'
                          ? 'Đang nạp...'
                          : 'Không thấy mặt'}
                      </Text>
                    </View>

                    <View style={styles.telemetryCell}>
                      <Text style={[styles.telemetryLabel, { color: textMuted }]}>EAR Mắt / MAR Môi</Text>
                      <Text style={[styles.telemetryVal, { color: textPrimary }]}>
                        {meshSummary?.faceDetected
                          ? `EAR ${meshSummary.eyeAspectRatio.avg.toFixed(2)}${
                              meshSummary.eyeAspectRatio.eyesClosed ? ' (Nhắm)' : ''
                            } · MAR ${meshSummary.mouthAspectRatio.toFixed(2)}`
                          : '—'}
                      </Text>
                    </View>

                    <View style={styles.telemetryCell}>
                      <Text style={[styles.telemetryLabel, { color: textMuted }]}>Khoảng cách & Độ trễ</Text>
                      <Text style={[styles.telemetryVal, { color: textPrimary }]}>
                        {meshSummary?.faceDetected
                          ? `${formatDistanceHintVi(meshSummary.distanceHint)} · ${meshTelemetry.avgInferenceMs.toFixed(
                              0
                            )}ms (${meshTelemetry.delegate})`
                          : `${meshTelemetry.effectiveFps} FPS (${meshTelemetry.delegate})`}
                      </Text>
                    </View>

                    <View style={[styles.telemetryCell, { flexBasis: '100%' }]}>
                      <Text style={[styles.telemetryLabel, { color: textMuted }]}>
                        Top 3 cơ mặt trên RAM (0% Cloud)
                      </Text>
                      <Text style={[styles.telemetryVal, { color: textSecondary }]} numberOfLines={1}>
                        {top3Blendshapes.length > 0
                          ? top3Blendshapes
                              .map((b) => `${b.name}: ${Math.round(b.score * 100)}%`)
                              .join('  •  ')
                          : 'Đang theo dõi 52 chỉ số cơ mặt cục bộ...'}
                      </Text>
                    </View>
                  </View>
                )}

                {meshNotice && (
                  <View
                    style={[
                      styles.noticeBox,
                      { backgroundColor: cardBg, borderColor: strongBorder },
                    ]}
                  >
                    <Text style={[styles.noticeText, { color: textPrimary }]}>{meshNotice}</Text>
                  </View>
                )}

                {/* Hardware & Face Mesh Controls */}
                <View style={[styles.controlsBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={styles.controlsMainRow}>
                    {telemetry.state === 'OFF' || telemetry.state === 'ERROR' ? (
                      <Pressable
                        onPress={handleStartCamera}
                        disabled={!capability.supported || isStarting}
                        style={(state) => [
                          styles.actionBtn,
                          {
                            backgroundColor: primaryBtnBg,
                            opacity:
                              !capability.supported || isStarting
                                ? 0.45
                                : state.pressed || isHovered(state)
                                ? 0.88
                                : 1,
                          },
                          webCursor(!capability.supported || isStarting ? 'not-allowed' : 'pointer'),
                        ]}
                      >
                        <Camera size={14} color={primaryBtnText} />
                        <Text style={[styles.actionBtnText, { color: primaryBtnText }]}>
                          Bật Camera
                        </Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={handleToggleShutter}
                        disabled={telemetry.state === 'REQUESTING_PERMISSION'}
                        style={(state) => [
                          styles.actionBtn,
                          {
                            backgroundColor:
                              state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                            borderWidth: 1,
                            borderColor: strongBorder,
                          },
                          webCursor(),
                        ]}
                      >
                        {telemetry.state === 'PAUSED_SHUTTER' ? (
                          <Eye size={14} color={textPrimary} />
                        ) : (
                          <EyeOff size={14} color={textPrimary} />
                        )}
                        <Text style={[styles.actionBtnText, { color: textPrimary }]}>
                          {telemetry.state === 'PAUSED_SHUTTER' ? 'Mở màn trập' : 'Che màn trập'}
                        </Text>
                      </Pressable>
                    )}

                    {/* Toggle Face Mesh 478 Button */}
                    <Pressable
                      onPress={handleToggleFaceMesh}
                      disabled={isStartingMesh}
                      style={(state) => [
                        styles.actionBtn,
                        {
                          backgroundColor: isMeshRunning ? primaryBtnBg : surfaceBg,
                          borderWidth: 1,
                          borderColor: isMeshRunning ? primaryBtnBg : strongBorder,
                          opacity:
                            isStartingMesh
                              ? 0.55
                              : state.pressed || isHovered(state)
                              ? 0.88
                              : 1,
                        },
                        webCursor(isStartingMesh ? 'not-allowed' : 'pointer'),
                      ]}
                    >
                      <Network
                        size={14}
                        color={isMeshRunning ? primaryBtnText : textPrimary}
                      />
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: isMeshRunning ? primaryBtnText : textPrimary },
                        ]}
                      >
                        {isStartingMesh
                          ? 'Đang nạp...'
                          : isMeshRunning
                          ? 'Tắt Mesh'
                          : '🕸️ Bật Face Mesh 478'}
                      </Text>
                    </Pressable>

                    {/* Red Hard Kill Switch */}
                    <Pressable
                      onPress={handleKillHardware}
                      disabled={!isCameraActive && !isMeshRunning}
                      style={(state) => [
                        styles.killActionBtn,
                        {
                          backgroundColor:
                            isCameraActive || isMeshRunning ? killBtnBg : subtleBg,
                          opacity:
                            !isCameraActive && !isMeshRunning
                              ? 0.45
                              : state.pressed || isHovered(state)
                              ? 0.88
                              : 1,
                        },
                        webCursor(isCameraActive || isMeshRunning ? 'pointer' : 'not-allowed'),
                      ]}
                    >
                      <Square
                        size={10}
                        color={isCameraActive || isMeshRunning ? killBtnText : textMuted}
                        fill={isCameraActive || isMeshRunning ? killBtnText : textMuted}
                      />
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: isCameraActive || isMeshRunning ? killBtnText : textMuted },
                        ]}
                      >
                        ■ Ngắt cứng (⌘⇧X)
                      </Text>
                    </Pressable>
                  </View>

                  {/* 4 Overlay Mode Picker Row */}
                  <View style={[styles.controlsSubRow, { borderTopColor: borderCol }]}>
                    <View style={styles.fpsGroup}>
                      <Text style={[styles.controlLabel, { color: textSecondary }]}>
                        Kiểu lưới:
                      </Text>
                      {OVERLAY_MODE_OPTIONS.map((opt) => {
                        const selected = meshTelemetry.overlayMode === opt.mode;
                        return (
                          <Pressable
                            key={opt.mode}
                            onPress={() => faceMeshController.setOverlayMode(opt.mode)}
                            style={[
                              styles.miniToggle,
                              {
                                backgroundColor: selected ? primaryBtnBg : surfaceBg,
                                borderColor: selected ? primaryBtnBg : borderCol,
                              },
                              webCursor(),
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniToggleText,
                                { color: selected ? primaryBtnText : textPrimary },
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Secondary Controls: FPS Cap + Mirror + HUD */}
                  <View style={[styles.controlsSubRow, { borderTopColor: borderCol }]}>
                    <View style={styles.fpsGroup}>
                      <Text style={[styles.controlLabel, { color: textSecondary }]}>
                        Giới hạn FPS:
                      </Text>
                      {BATTERY_FPS_OPTIONS.map((fpsVal) => {
                        const selected = telemetry.targetFps === fpsVal;
                        return (
                          <Pressable
                            key={fpsVal}
                            onPress={() => handleSelectFps(fpsVal)}
                            style={[
                              styles.miniToggle,
                              {
                                backgroundColor: selected ? primaryBtnBg : surfaceBg,
                                borderColor: selected ? primaryBtnBg : borderCol,
                              },
                              webCursor(),
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniToggleText,
                                { color: selected ? primaryBtnText : textPrimary },
                              ]}
                            >
                              {fpsVal}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.rightToggles}>
                      <Pressable
                        onPress={() => cameraSandboxController.setMirrored(!telemetry.mirrored)}
                        style={[
                          styles.miniToggle,
                          {
                            backgroundColor: telemetry.mirrored ? subtleBg : surfaceBg,
                            borderColor: telemetry.mirrored ? strongBorder : borderCol,
                          },
                          webCursor(),
                        ]}
                      >
                        <FlipHorizontal2 size={12} color={textPrimary} />
                        <Text style={[styles.miniToggleText, { color: textPrimary }]}>
                          Lật gương
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setShowHud((prev) => !prev)}
                        style={[
                          styles.miniToggle,
                          {
                            backgroundColor: showHud ? subtleBg : surfaceBg,
                            borderColor: showHud ? strongBorder : borderCol,
                          },
                          webCursor(),
                        ]}
                      >
                        <Text style={[styles.miniToggleText, { color: textPrimary }]}>
                          HUD: {showHud ? 'Hiện' : 'Ẩn'}
                        </Text>
                      </Pressable>

                      {onOpenLocalFaceId && (
                        <Pressable
                          onPress={() => {
                            onClose();
                            onOpenLocalFaceId();
                          }}
                          style={[
                            styles.miniToggle,
                            {
                              backgroundColor: surfaceBg,
                              borderColor: strongBorder,
                            },
                            webCursor(),
                          ]}
                        >
                          <Text style={[styles.miniToggleText, { color: textPrimary }]}>
                            Local Face ID ↗
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>

                {/* Micro-Expression, Adaptive EAR/PERCLOS Fatigue & Posture Telemetry (Day 52 • RAM-only) */}
                <View
                  onLayout={(e) => {
                    fatigueSectionYRef.current = e.nativeEvent.layout.y;
                  }}
                >
                  <MicroExpressionTelemetryPanel
                    theme={theme}
                    highlighted={focusFatigueSection}
                  />
                </View>

                <Text style={[styles.footnote, { color: textMuted }]}>
                  MediaPipe tải 1 chiều tệp WASM & face_landmarker.task (cache cục bộ) khi bạn bấm bật • 100% suy luận chạy trên GPU/CPU máy bạn • Tự hạ 5 FPS sau 5s không thấy mặt để tiết kiệm pin.
                </Text>
              </View>
            ) : activeTab === 'MESH_PORT_STATUS' ? (
              /* TAB 2: TRẠNG THÁI 478 ĐIỂM & CỔNG GĐ4 */
              <View style={styles.tabSection}>
                <View style={styles.statsGrid}>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>WebGL2 / WASM</Text>
                    <Text style={[styles.statValueSmall, { color: textPrimary }]}>
                      {capability.webgl2Ready ? 'WebGL2 ✓' : 'CPU Only'} ·{' '}
                      {capability.wasmReady ? 'WASM ✓' : 'WASM ✕'}
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Delegate thực tế</Text>
                    <Text style={[styles.statValueSmall, { color: textPrimary }]}>
                      {meshTelemetry.delegate} ({meshTelemetry.state})
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Nhịp suy luận (Adaptive FPS)</Text>
                    <Text style={[styles.statValueSmall, { color: textPrimary }]}>
                      {meshTelemetry.effectiveFps}/{meshTelemetry.targetFps} FPS
                      {meshTelemetry.autoThrottled ? ' (Tiết kiệm pin)' : ''}
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Độ trễ TB / Số khung</Text>
                    <Text style={[styles.statValueSmall, { color: textPrimary }]}>
                      {meshTelemetry.avgInferenceMs.toFixed(1)} ms · {meshTelemetry.totalFramesInferred} khung
                    </Text>
                  </View>
                </View>

                {/* Adaptive Power-Save Policy Card */}
                <View style={[styles.selfTestCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={styles.portRowHeader}>
                    <Activity size={14} color={textPrimary} />
                    <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                      Điều tốc Tiết kiệm Pin & Đơn luồng Sandbox
                    </Text>
                  </View>
                  <Text style={[styles.sectionDesc, { color: textSecondary }]}>
                    Gắn vào duy nhất 1 luồng Camera Sandbox (maxConcurrentStreams ={' '}
                    {CAMERA_ZERO_TRUST_POLICY.maxConcurrentStreams}). Tự hạ về{' '}
                    {FACE_MESH_POLICY.throttledNoFaceFps} FPS sau{' '}
                    {Math.round(FACE_MESH_POLICY.noFaceThrottleAfterMs / 1000)}s không thấy mặt, hoặc{' '}
                    {FACE_MESH_POLICY.throttledSlowCpuFps} FPS nếu độ trễ CPU vượt{' '}
                    {FACE_MESH_POLICY.slowInferenceThresholdMs}ms.
                    {meshTelemetry.throttleReason
                      ? ` Trạng thái hiện tại: ${meshTelemetry.throttleReason}.`
                      : ''}
                  </Text>
                </View>

                {/* 4 Readiness Rows for Days 51–54 */}
                <View style={[styles.auditLogCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={[styles.auditLogHeader, { borderBottomColor: borderCol }]}>
                    <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                      Cổng Dữ liệu RAM cho Giai đoạn 4 (Ngày 51 – Ngày 54)
                    </Text>
                  </View>

                  <View style={styles.auditList}>
                    <View style={[styles.portRow, { borderBottomColor: borderCol }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.portTitle, { color: textPrimary }]}>
                          Ngày 51: Local Face ID (16 neo hình học RAM)
                        </Text>
                        <Text style={[styles.portSub, { color: textSecondary }]}>
                          extractInvariantFaceAnchors • Bất biến co giãn & tịnh tiến theo IOD (#33–#263)
                        </Text>
                      </View>
                      {onOpenLocalFaceId ? (
                        <Pressable
                          onPress={() => {
                            onClose();
                            onOpenLocalFaceId();
                          }}
                          style={[styles.auditEventPill, { backgroundColor: subtleBg }, webCursor()]}
                        >
                          <Text style={[styles.auditEventText, { color: textPrimary }]}>
                            Local Face ID ↗
                          </Text>
                        </Pressable>
                      ) : (
                        <View style={[styles.auditEventPill, { backgroundColor: subtleBg }]}>
                          <Text style={[styles.auditEventText, { color: textPrimary }]}>
                            {meshSummary?.faceDetected
                              ? `${meshSummary.invariantAnchorCount}/16 SẴN SÀNG`
                              : 'CỔNG SẴN SÀNG'}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={[styles.portRow, { borderBottomColor: borderCol }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.portTitle, { color: textPrimary }]}>
                          Ngày 52: Biểu cảm Vi mô & Mỏi mắt (52 Blendshapes + EAR/PERCLOS)
                        </Text>
                        <Text style={[styles.portSub, { color: textSecondary }]}>
                          microExpressionService • 7 biểu cảm + Hysteresis + EAR cá nhân + PERCLOS 60s + Ngáp & Tư thế (RAM-only)
                        </Text>
                      </View>
                      <View style={[styles.auditEventPill, { backgroundColor: subtleBg }]}>
                        <Text style={[styles.auditEventText, { color: textPrimary }]}>
                          {meshSummary?.faceDetected ? 'ĐANG HOẠT ĐỘNG' : 'ĐÃ KÍCH HOẠT'}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.portRow, { borderBottomColor: borderCol }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.portTitle, { color: textPrimary }]}>
                          Ngày 53: EAR Mỏi mắt & Tư thế
                        </Text>
                        <Text style={[styles.portSub, { color: textSecondary }]}>
                          computeEyeAspectRatio (ngưỡng nhắm &lt; 0.20) + Euler Head Pose (Yaw/Pitch/Roll)
                        </Text>
                      </View>
                      <View style={[styles.auditEventPill, { backgroundColor: subtleBg }]}>
                        <Text style={[styles.auditEventText, { color: textPrimary }]}>
                          {meshSummary?.faceDetected
                            ? `EAR ${meshSummary.eyeAspectRatio.avg.toFixed(2)}`
                            : 'CỔNG SẴN SÀNG'}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.portRow, { borderBottomColor: 'transparent' }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.portTitle, { color: textPrimary }]}>
                          Ngày 54: MAR Khẩu hình Môi
                        </Text>
                        <Text style={[styles.portSub, { color: textSecondary }]}>
                          computeMouthMetrics (MAR & độ mở môi dọc #13–#14 trên RAM cục bộ)
                        </Text>
                      </View>
                      <View style={[styles.auditEventPill, { backgroundColor: subtleBg }]}>
                        <Text style={[styles.auditEventText, { color: textPrimary }]}>
                          {meshSummary?.faceDetected
                            ? `MAR ${meshSummary.mouthAspectRatio.toFixed(2)}`
                            : 'CỔNG SẴN SÀNG'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            ) : (
              /* TAB 3: TƯỜNG LỬA 0% CLOUD */
              <View style={styles.tabSection}>
                <View style={styles.statsGrid}>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>
                      Video & Mesh gửi lên mây
                    </Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.bytesSentToCloud + meshTelemetry.bytesSentToCloud} B
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>
                      Tọa độ 478 lưu ổ đĩa
                    </Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.bytesPersistedToDisk + meshTelemetry.bytesPersistedToDisk} B
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>
                      Khung hình RAM cục bộ
                    </Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.totalFramesProcessedLocally}
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Lượt chặn rò rỉ</Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.blockedUploadAttempts}
                    </Text>
                  </View>
                </View>

                {/* Zero-Cloud Media & Biometric 478 Firewall Self-Test */}
                <View style={[styles.selfTestCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={styles.selfTestHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                        Tường lửa Chống Rò rỉ Khung hình & 478 Điểm Nút (0% Cloud)
                      </Text>
                      <Text style={[styles.sectionDesc, { color: textSecondary }]}>
                        Kiểm chứng trực tiếp rằng cả khung hình thô (data:image/jpeg, Uint8ClampedArray),
                        mảng 478 điểm nút khuôn mặt và 16 invariantAnchors đều bị assertZeroCloudCameraPayload
                        chặn 100%.
                      </Text>
                    </View>
                    <Pressable
                      onPress={handleRunSelfTest}
                      style={(state) => [
                        styles.selfTestBtn,
                        {
                          backgroundColor: primaryBtnBg,
                          opacity: state.pressed || isHovered(state) ? 0.88 : 1,
                        },
                        webCursor(),
                      ]}
                    >
                      <ShieldCheck size={14} color={primaryBtnText} />
                      <Text style={[styles.selfTestBtnText, { color: primaryBtnText }]}>
                        🛡️ Tự kiểm tra Tường lửa 0% Cloud
                      </Text>
                    </Pressable>
                  </View>

                  {selfTestResult && (
                    <View
                      style={[
                        styles.selfTestResultBox,
                        { backgroundColor: surfaceBg, borderColor: strongBorder },
                      ]}
                    >
                      <Text style={[styles.selfTestBadge, { color: textPrimary }]}>
                        {selfTestResult.passed ? '[ĐÃ CHẶN 100%]' : '[CẢNH BÁO]'} •{' '}
                        {formatAuditTime(selfTestResult.testedAt)}
                      </Text>
                      <Text style={[styles.selfTestDetail, { color: textSecondary }]}>
                        Trường bị chặn: {selfTestResult.blockedFields.join(', ')} • Cloud: 0 B • Disk: 0 B
                      </Text>
                    </View>
                  )}
                </View>

                {/* Session RAM Audit Log */}
                <View style={[styles.auditLogCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={[styles.auditLogHeader, { borderBottomColor: borderCol }]}>
                    <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                      Nhật ký phiên trên RAM ({recentAuditEntries.length}/20 gần nhất)
                    </Text>
                    <Pressable
                      onPress={() => cameraSandboxController.clearAuditLog()}
                      style={(state) => [
                        styles.clearLogBtn,
                        {
                          backgroundColor:
                            state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                          borderColor: borderCol,
                        },
                        webCursor(),
                      ]}
                    >
                      <Trash2 size={12} color={textSecondary} />
                      <Text style={[styles.clearLogText, { color: textSecondary }]}>
                        Xóa nhật ký RAM
                      </Text>
                    </Pressable>
                  </View>

                  {recentAuditEntries.length === 0 ? (
                    <Text style={[styles.emptyAuditText, { color: textMuted }]}>
                      Chưa có sự kiện nào trong phiên RAM hiện tại. Toàn bộ nhật ký và tọa độ Face Mesh
                      chỉ nằm tạm trên RAM, tuyệt đối không ghi xuống AsyncStorage hay ổ đĩa.
                    </Text>
                  ) : (
                    <View style={styles.auditList}>
                      {recentAuditEntries.map((entry) => (
                        <View
                          key={entry.id}
                          style={[styles.auditRow, { borderBottomColor: borderCol }]}
                        >
                          <Text style={[styles.auditTime, { color: textMuted }]}>
                            {formatAuditTime(entry.timestampMs)}
                          </Text>
                          <View style={[styles.auditEventPill, { backgroundColor: subtleBg }]}>
                            <Text style={[styles.auditEventText, { color: textPrimary }]}>
                              {entry.event}
                            </Text>
                          </View>
                          <Text style={[styles.auditDetailText, { color: textSecondary }]}>
                            {entry.detail}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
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
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '92%',
    borderRadius: 18,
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
    gap: 11,
    flex: 1,
  },
  headerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerStopCloseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  headerStopCloseText: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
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
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabText: {
    fontSize: 12.5,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 16,
  },
  tabSection: {
    gap: 11,
  },
  commitmentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  commitmentText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.15,
    flex: 1,
  },
  viewport: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  liveVideoContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  hudOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 10,
    zIndex: 10,
  },
  hudRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  hudPill: {
    backgroundColor: 'rgba(17, 17, 19, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  hudText: {
    color: '#F4F4F5',
    fontSize: 11,
    fontWeight: '600',
  },
  meshLoadingPill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(17, 17, 19, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    zIndex: 12,
  },
  meshTelemetryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
  telemetryCell: {
    flex: 1,
    minWidth: 170,
    gap: 2,
  },
  telemetryLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  telemetryVal: {
    fontSize: 12,
    fontWeight: '600',
  },
  noticeBox: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  shutterCurtain: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  stageCenter: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    gap: 10,
  },
  offIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterTitle: {
    color: '#F4F4F5',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  shutterSub: {
    color: '#A1A1AA',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 480,
  },
  stageHintLight: {
    color: '#E4E4E7',
    fontSize: 13,
    fontWeight: '500',
  },
  devicePickerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    maxWidth: 480,
  },
  deviceChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 220,
  },
  deviceChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  stagePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F4F4F5',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 2,
  },
  stagePrimaryBtnText: {
    color: '#111113',
    fontSize: 13.5,
    fontWeight: '700',
  },
  stageSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F4F4F5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    marginTop: 4,
  },
  stageSecondaryBtnText: {
    color: '#111113',
    fontSize: 12.5,
    fontWeight: '700',
  },
  readinessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  readinessChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  readinessText: {
    color: '#D4D4D8',
    fontSize: 11,
    fontWeight: '600',
  },
  controlsBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  controlsMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    flex: 1,
    minWidth: 145,
  },
  killActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    flex: 1.1,
    minWidth: 165,
  },
  actionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  controlsSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 9,
    borderTopWidth: 1,
    gap: 8,
    flexWrap: 'wrap',
  },
  fpsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  rightToggles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginRight: 2,
  },
  miniToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniToggleText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  footnote: {
    fontSize: 11.5,
    lineHeight: 16,
    textAlign: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statTile: {
    flex: 1,
    minWidth: 150,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  statValueSmall: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  selfTestCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  portRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  selfTestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  sectionDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  selfTestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 9,
  },
  selfTestBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  selfTestResultBox: {
    borderRadius: 9,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  selfTestBadge: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  selfTestDetail: {
    fontSize: 11.5,
  },
  auditLogCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  auditLogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  clearLogBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  clearLogText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  emptyAuditText: {
    fontSize: 12,
    padding: 14,
    lineHeight: 18,
  },
  auditList: {
    paddingHorizontal: 14,
  },
  portRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    flexWrap: 'wrap',
  },
  portTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  portSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    flexWrap: 'wrap',
  },
  auditTime: {
    fontSize: 11.5,
    fontWeight: '600',
    minWidth: 58,
  },
  auditEventPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  auditEventText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  auditDetailText: {
    fontSize: 12,
    flex: 1,
    minWidth: 180,
  },
});
