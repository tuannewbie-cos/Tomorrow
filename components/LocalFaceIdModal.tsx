// components/LocalFaceIdModal.tsx — Tomorrow v4.47 (Day 51 — Phase 4 Vision Lab Security)
// Ember Monochrome 3-Tab Local Face ID Enrollment, Live Verification & Zero-Cloud Shield Policy Modal.
// Opened strictly on demand via Cmd+K or quick link from CameraSandboxModal (0 persistent UI clutter).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import {
  X,
  Shield,
  ShieldCheck,
  Camera,
  CheckCircle2,
  Trash2,
  Lock,
  Eye,
  Sliders,
  AlertTriangle,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode, DARK_THEME } from '../constants/theme';
import {
  cameraSandboxController,
  type CameraPrivacyTelemetry,
} from '../services/cameraSandboxService';
import {
  faceMeshController,
  type FaceMeshRamSnapshot,
  type FaceMeshTelemetry,
} from '../services/faceMeshService';
import {
  EnrollmentCollector,
  extract16AnchorPointsFromLandmarks478,
  extractGeometricFaceDescriptor,
  localFaceIdEngine,
  serializeProfileForVault,
  type FaceIdPersistenceMode,
  type FaceIdPoseBucket,
  type FaceIdSensitivity,
  type FaceIdVerificationSnapshot,
  type LocalFaceIdProfile,
  type PrivacyShieldScope,
} from '../services/localFaceIdService';
import {
  saveLocalFaceIdProfileToVault,
  clearLocalFaceIdProfileFromVault,
} from '../services/memoryVaultService';

export interface LocalFaceIdModalProps {
  visible: boolean;
  onClose: () => void;
  onTriggerPreviewShield?: (seconds?: number) => void;
  onProfilePersisted?: (profile: LocalFaceIdProfile | null) => void;
  theme?: ThemeColors;
  themeMode?: ThemeMode;
}

type ModalTab = 'ENROLL' | 'LIVE_STATUS' | 'SHIELD_POLICY';

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const isHovered = (state: PressableStateCallbackType): boolean =>
  Boolean((state as WebPressableState).hovered);
const webCursor = (kind: 'pointer' | 'not-allowed' = 'pointer'): ViewStyle | false =>
  Platform.OS === 'web' && ({ cursor: kind } as unknown as ViewStyle);

const POSE_STEPS: ReadonlyArray<{
  bucket: FaceIdPoseBucket;
  stepNum: number;
  title: string;
  guidance: string;
}> = [
  {
    bucket: 'FRONT',
    stepNum: 1,
    title: '1. Nhìn thẳng',
    guidance: 'Giữ mặt nhìn thẳng vào webcam (|Yaw| ≤ 10°, |Pitch| ≤ 10°).',
  },
  {
    bucket: 'SLIGHT_LEFT',
    stepNum: 2,
    title: '2. Nghiêng trái nhẹ',
    guidance: 'Xoay đầu nhẹ sang trái khoảng 10°–22° để chịu tốt góc nhìn tab phụ.',
  },
  {
    bucket: 'SLIGHT_RIGHT',
    stepNum: 3,
    title: '3. Nghiêng phải nhẹ',
    guidance: 'Xoay đầu nhẹ sang phải khoảng 10°–22° để hoàn tất hồ sơ 3 góc.',
  },
];

const SENSITIVITY_OPTIONS: ReadonlyArray<{
  value: FaceIdSensitivity;
  label: string;
  thresholdLabel: string;
}> = [
  { value: 'RELAXED', label: 'Thoải mái', thresholdLabel: '78%' },
  { value: 'BALANCED', label: 'Cân bằng', thresholdLabel: '84%' },
  { value: 'STRICT', label: 'Nghiêm ngặt', thresholdLabel: '90%' },
];

function formatStatusLabelVi(status: FaceIdVerificationSnapshot['status']): string {
  switch (status) {
    case 'OWNER_VERIFIED':
      return '✓ Chủ nhân';
    case 'STRANGER_DETECTED':
      return '🔒 Người lạ';
    case 'SHOULDER_SURFING':
      return '⚠ Có người nhìn sau';
    case 'OWNER_AWAY':
      return '○ Vắng mặt';
    case 'SCANNING':
      return '◌ Đang quét cục bộ...';
    case 'PAUSED_OFF':
      return '○ Camera đang tắt / đóng màn trập';
    case 'UNENROLLED':
    default:
      return 'Chưa đăng ký';
  }
}

function formatLivenessVi(flag: FaceIdVerificationSnapshot['livenessFlag']): string {
  switch (flag) {
    case 'OK':
      return 'Đạt (Có chuyển động tự nhiên)';
    case 'STATIC_FRAME_SUSPECTED':
      return 'Cảnh báo: Nghi khung hình tĩnh';
    default:
      return 'Đang thu thập 25 khung...';
  }
}

export const LocalFaceIdModal: React.FC<LocalFaceIdModalProps> = ({
  visible,
  onClose,
  onTriggerPreviewShield,
  onProfilePersisted,
  theme = DARK_THEME,
}) => {
  const isDark = theme.mode === 'dark';

  const [activeTab, setActiveTab] = useState<ModalTab>('ENROLL');
  const [camTelemetry, setCamTelemetry] = useState<CameraPrivacyTelemetry>(() =>
    cameraSandboxController.getTelemetry()
  );
  const [meshTelemetry, setMeshTelemetry] = useState<FaceMeshTelemetry>(() =>
    faceMeshController.getTelemetry()
  );
  const [faceSnapshot, setFaceSnapshot] = useState<FaceIdVerificationSnapshot>(() =>
    localFaceIdEngine.getSnapshot()
  );
  const [profile, setProfile] = useState<LocalFaceIdProfile | null>(() =>
    localFaceIdEngine.getProfile()
  );

  // Enrollment state
  const collectorRef = useRef<EnrollmentCollector>(new EnrollmentCollector(3));
  const [poseCounts, setPoseCounts] = useState<Record<FaceIdPoseBucket, number>>({
    FRONT: 0,
    SLIGHT_LEFT: 0,
    SLIGHT_RIGHT: 0,
  });
  const [activePoseStep, setActivePoseStep] = useState<FaceIdPoseBucket>('FRONT');
  const [persistenceMode, setPersistenceMode] = useState<FaceIdPersistenceMode>('DEVICE_VAULT');
  const [isActivatingCam, setIsActivatingCam] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [latestMeshSnap, setLatestMeshSnap] = useState<FaceMeshRamSnapshot | null>(() =>
    faceMeshController.getLatestRamSnapshot()
  );
  const lastAutoCaptureTsRef = useRef<number>(0);

  // Subscribe to controllers
  useEffect(() => {
    const unsubCam = cameraSandboxController.subscribeTelemetry(setCamTelemetry);
    const unsubMesh = faceMeshController.subscribeTelemetry(setMeshTelemetry);
    const unsubFace = localFaceIdEngine.subscribeSnapshot(setFaceSnapshot);
    const unsubProfile = localFaceIdEngine.subscribeProfile((next) => {
      setProfile(next);
      if (next) {
        setPersistenceMode(next.persistenceMode);
      }
    });
    return () => {
      unsubCam();
      unsubMesh();
      unsubFace();
      unsubProfile();
    };
  }, []);

  // Subscribe to RAM FaceMesh snapshots only while modal is open on ENROLL tab
  useEffect(() => {
    if (!visible) return;
    const unsub = faceMeshController.subscribeFaceMeshSnapshot(
      'day51-enroll-modal-preview',
      (snap) => {
        setLatestMeshSnap(snap);
        if (activeTab !== 'ENROLL' || !snap || !snap.summary.faceDetected) return;

        // Gentle auto-capture every 700ms when user holds target pose steadily
        const now = Date.now();
        if (now - lastAutoCaptureTsRef.current < 700) return;

        const anchors16 = extract16AnchorPointsFromLandmarks478(snap.landmarks);
        const ext = extractGeometricFaceDescriptor(anchors16, {
          headPose: snap.summary.headPose,
          lightingQuality: cameraSandboxController.getTelemetry().latestMetrics?.lightingQuality,
          forEnrollment: true,
        });

        if (ext.valid && ext.poseBucket === activePoseStep) {
          const curCount = collectorRef.current.getCounts()[activePoseStep];
          if (curCount < 3) {
            const res = collectorRef.current.addSample(ext, activePoseStep);
            if (res.accepted) {
              lastAutoCaptureTsRef.current = now;
              setPoseCounts({ ...res.counts });
              if (res.counts[activePoseStep] >= 3) {
                if (activePoseStep === 'FRONT' && res.counts.SLIGHT_LEFT === 0) {
                  setActivePoseStep('SLIGHT_LEFT');
                } else if (activePoseStep === 'SLIGHT_LEFT' && res.counts.SLIGHT_RIGHT === 0) {
                  setActivePoseStep('SLIGHT_RIGHT');
                }
              }
            }
          }
        }
      }
    );
    return unsub;
  }, [visible, activeTab, activePoseStep]);

  // Close on Escape
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [visible, onClose]);

  const isCameraLive = camTelemetry.state === 'LIVE_LOCAL';
  const isMeshReady =
    meshTelemetry.state === 'TRACKING_GPU' ||
    meshTelemetry.state === 'TRACKING_CPU' ||
    meshTelemetry.state === 'NO_FACE';

  const handleStartCameraForEnroll = useCallback(async () => {
    if (isActivatingCam) return;
    setIsActivatingCam(true);
    setNotice(null);
    try {
      const camState = cameraSandboxController.getTelemetry().state;
      if (camState !== 'LIVE_LOCAL') {
        const camRes = await cameraSandboxController.startCamera({ userInitiated: true });
        if (!camRes.ok) {
          setNotice(camRes.errorMessageVi || 'Không thể bật Camera cục bộ.');
          return;
        }
      }
      const meshRes = await faceMeshController.enableFaceMesh({ userInitiated: true });
      if (!meshRes.ok) {
        setNotice(meshRes.errorMessageVi || 'Không thể bật Face Mesh 478 cục bộ.');
      } else {
        setNotice('Camera cục bộ & Face Mesh 478 đã sẵn sàng (100% RAM, 0% Cloud).');
      }
    } finally {
      setIsActivatingCam(false);
    }
  }, [isActivatingCam]);

  const handleCaptureCurrentPose = useCallback(() => {
    setNotice(null);
    const snap = faceMeshController.getLatestRamSnapshot();
    if (!snap || !snap.summary.faceDetected) {
      setNotice('Chưa thấy khuôn mặt trong khung hình. Hãy nhìn vào webcam và thử lại.');
      return;
    }
    const anchors16 = extract16AnchorPointsFromLandmarks478(snap.landmarks);
    const ext = extractGeometricFaceDescriptor(anchors16, {
      headPose: snap.summary.headPose,
      lightingQuality: cameraSandboxController.getTelemetry().latestMetrics?.lightingQuality,
      forEnrollment: true,
    });
    if (!ext.valid) {
      const msg =
        ext.rejectReason === 'EXTREME_HEAD_POSE'
          ? 'Góc xoay đầu quá lớn (|Yaw| > 26° hoặc |Pitch| > 22°). Hãy quay nhẹ lại.'
          : ext.rejectReason === 'POOR_LIGHTING'
          ? 'Ánh sáng quá tối hoặc bị chói gắt. Hãy điều chỉnh ánh sáng trước khi lấy mẫu.'
          : ext.rejectReason === 'IOD_TOO_SMALL'
          ? 'Khoảng cách quá xa webcam. Hãy ngồi gần hơn một chút.'
          : 'Không đủ 16 điểm neo khuôn mặt để trích xuất vector.';
      setNotice(msg);
      return;
    }

    const res = collectorRef.current.addSample(ext, activePoseStep);
    if (res.accepted) {
      setPoseCounts({ ...res.counts });
      setNotice(`Đã lấy mẫu góc ${activePoseStep} (${res.counts[activePoseStep]}/3 • 0 ảnh).`);
      if (activePoseStep === 'FRONT' && res.counts.SLIGHT_LEFT === 0) {
        setActivePoseStep('SLIGHT_LEFT');
      } else if (activePoseStep === 'SLIGHT_LEFT' && res.counts.SLIGHT_RIGHT === 0) {
        setActivePoseStep('SLIGHT_RIGHT');
      }
    }
  }, [activePoseStep]);

  const canSaveProfile =
    poseCounts.FRONT >= 1 && poseCounts.SLIGHT_LEFT >= 1 && poseCounts.SLIGHT_RIGHT >= 1;

  const handleSaveProfile = useCallback(async () => {
    setNotice(null);
    if (!canSaveProfile) {
      setNotice('Vui lòng lấy tối thiểu 1 mẫu cho cả 3 góc (Nhìn thẳng, Trái nhẹ, Phải nhẹ).');
      return;
    }
    try {
      const built = collectorRef.current.buildProfile({
        ownerLabel: 'Chủ nhân',
        persistenceMode,
        shieldConfig: profile?.shieldConfig,
      });
      const { byteLength, profile: cleanProfile } = serializeProfileForVault(built);
      localFaceIdEngine.loadProfile(cleanProfile, { emitEnrolledAudit: true });
      await saveLocalFaceIdProfileToVault(cleanProfile);
      onProfilePersisted?.(cleanProfile);
      setNotice(
        persistenceMode === 'DEVICE_VAULT'
          ? `Đã lưu Hồ sơ Face ID 24D (${byteLength} bytes, 0 ảnh) vào USER_MEMORY_PROFILE_V1.`
          : `Đã kích hoạt Hồ sơ Face ID 24D trên RAM phiên này (${byteLength} bytes, không ghi đĩa).`
      );
      setActiveTab('LIVE_STATUS');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không thể lưu hồ sơ Face ID.');
    }
  }, [canSaveProfile, persistenceMode, profile?.shieldConfig, onProfilePersisted]);

  const handleWipeProfile = useCallback(async () => {
    collectorRef.current.reset();
    setPoseCounts({ FRONT: 0, SLIGHT_LEFT: 0, SLIGHT_RIGHT: 0 });
    localFaceIdEngine.wipeProfile();
    await clearLocalFaceIdProfileFromVault();
    onProfilePersisted?.(null);
    setNotice('Đã xóa sạch mẫu khuôn mặt khỏi RAM và USER_MEMORY_PROFILE_V1.');
  }, [onProfilePersisted]);

  const handleUpdateShieldConfig = useCallback(
    async (patch: Partial<LocalFaceIdProfile['shieldConfig']>) => {
      const updated = localFaceIdEngine.updateShieldConfig(patch);
      if (updated && updated.persistenceMode === 'DEVICE_VAULT') {
        await saveLocalFaceIdProfileToVault(updated);
        onProfilePersisted?.(updated);
      }
    },
    [onProfilePersisted]
  );

  const profileByteSize = useMemo(() => {
    if (!profile) return 0;
    try {
      return serializeProfileForVault(profile).byteLength;
    } catch {
      return 0;
    }
  }, [profile]);

  if (!visible) return null;

  // Ember Monochrome Palette
  const surfaceBg = isDark ? '#171717' : '#FFFFFF';
  const cardBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const subtleBg = isDark ? '#242429' : '#EFEFF1';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E5E5EA';
  const strongBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(9, 9, 11, 0.16)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const primaryBtnBg = isDark ? '#F4F4F5' : '#111113';
  const primaryBtnText = isDark ? '#111113' : '#FFFFFF';

  const shieldConfig = profile?.shieldConfig || localFaceIdEngine.getShieldConfig();
  const matchPct = Math.round(faceSnapshot.matchScore * 100);
  const thresholdPct = Math.round(faceSnapshot.effectiveThreshold * 100);
  const livePose = latestMeshSnap?.summary?.headPose;
  const lighting = camTelemetry.latestMetrics?.lightingQuality;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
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
            { backgroundColor: surfaceBg, borderColor: strongBorder },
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
              <View style={[styles.headerIconBox, { backgroundColor: subtleBg, borderColor: borderCol }]}>
                <Shield size={16} color={textPrimary} strokeWidth={1.9} />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: textPrimary }]}>
                  Nhận diện Chủ nhân cục bộ (Local Face ID)
                </Text>
                <Text style={[styles.headerSub, { color: textSecondary }]}>
                  24D Hình học Bất biến • 0% Cloud • 0 byte ảnh lưu đĩa • Phím khóa ⌘⇧L
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              accessibilityLabel="Đóng Local Face ID"
              style={(state) => [
                styles.closeBtn,
                { backgroundColor: state.pressed || isHovered(state) ? subtleBg : 'transparent' },
                webCursor(),
              ]}
            >
              <X size={18} color={textSecondary} />
            </Pressable>
          </View>

          {/* 3 Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: borderCol, backgroundColor: cardBg }]}>
            {(
              [
                { key: 'ENROLL', label: 'Đăng ký Chủ nhân (3 góc)', icon: Camera },
                { key: 'LIVE_STATUS', label: 'Trạng thái & Kiểm thử', icon: Eye },
                { key: 'SHIELD_POLICY', label: 'Chính sách & Zero-Cloud', icon: Sliders },
              ] as const
            ).map((t) => {
              const IconComp = t.icon;
              const active = activeTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setActiveTab(t.key)}
                  style={(state) => [
                    styles.tabBtn,
                    active && { backgroundColor: surfaceBg, borderColor: strongBorder },
                    !active && isHovered(state) && { backgroundColor: subtleBg },
                    webCursor(),
                  ]}
                >
                  <IconComp size={13.5} color={active ? textPrimary : textSecondary} />
                  <Text
                    style={[
                      styles.tabText,
                      {
                        color: active ? textPrimary : textSecondary,
                        fontWeight: active ? '700' : '500',
                      },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {notice && (
              <View style={[styles.noticeBox, { backgroundColor: cardBg, borderColor: strongBorder }]}>
                <Text style={[styles.noticeText, { color: textPrimary }]}>{notice}</Text>
              </View>
            )}

            {/* TAB 1: ĐĂNG KÝ CHỦ NHÂN (3 GÓC) */}
            {activeTab === 'ENROLL' && (
              <View style={styles.sectionStack}>
                {!isCameraLive || !isMeshReady ? (
                  <View style={[styles.card, { backgroundColor: cardBg, borderColor: strongBorder }]}>
                    <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                      Camera cục bộ đang TẮT (Zero-Trust)
                    </Text>
                    <Text style={[styles.sectionDesc, { color: textSecondary }]}>
                      Tomorrow không bao giờ tự bật webcam ngầm. Bấm nút bên dưới để mở luồng Camera Sandbox + Face Mesh 478 duy nhất trên RAM rồi đăng ký 3 góc khuôn mặt.
                    </Text>
                    <Pressable
                      onPress={handleStartCameraForEnroll}
                      disabled={isActivatingCam}
                      style={(state) => [
                        styles.primaryBtn,
                        {
                          backgroundColor: primaryBtnBg,
                          opacity: isActivatingCam ? 0.55 : state.pressed || isHovered(state) ? 0.88 : 1,
                        },
                        webCursor(isActivatingCam ? 'not-allowed' : 'pointer'),
                      ]}
                    >
                      <Camera size={14} color={primaryBtnText} />
                      <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>
                        {isActivatingCam ? 'Đang khởi động...' : 'Bật Camera Cục bộ để Đăng ký'}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={[styles.card, { backgroundColor: cardBg, borderColor: strongBorder }]}>
                    <View style={styles.liveMetaRow}>
                      <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                        Phản hồi góc đầu thời gian thực (RAM)
                      </Text>
                      <Text style={[styles.monoBadge, { color: textSecondary, backgroundColor: subtleBg }]}>
                        {livePose
                          ? `Yaw ${Math.round(livePose.yawDeg)}° · Pitch ${Math.round(livePose.pitchDeg)}°`
                          : 'Đang chờ khuôn mặt...'}
                        {lighting ? ` · Ánh sáng: ${lighting}` : ''}
                      </Text>
                    </View>

                    <View style={styles.stepsGrid}>
                      {POSE_STEPS.map((step) => {
                        const count = poseCounts[step.bucket];
                        const isCurrent = activePoseStep === step.bucket;
                        const done = count >= 1;
                        return (
                          <Pressable
                            key={step.bucket}
                            onPress={() => setActivePoseStep(step.bucket)}
                            style={[
                              styles.stepTile,
                              {
                                backgroundColor: isCurrent ? subtleBg : surfaceBg,
                                borderColor: isCurrent ? strongBorder : borderCol,
                              },
                              webCursor(),
                            ]}
                          >
                            <View style={styles.stepHeader}>
                              <Text style={[styles.stepTitle, { color: textPrimary }]}>
                                {step.title}
                              </Text>
                              {done && <CheckCircle2 size={14} color={textPrimary} />}
                            </View>
                            <Text style={[styles.stepDesc, { color: textSecondary }]}>
                              {step.guidance}
                            </Text>
                            <Text style={[styles.stepCount, { color: textMuted }]}>
                              Mẫu hình học: {count}/3 (0 ảnh)
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.rowActions}>
                      <Pressable
                        onPress={handleCaptureCurrentPose}
                        style={(state) => [
                          styles.primaryBtn,
                          {
                            backgroundColor: primaryBtnBg,
                            opacity: state.pressed || isHovered(state) ? 0.88 : 1,
                          },
                          webCursor(),
                        ]}
                      >
                        <Camera size={14} color={primaryBtnText} />
                        <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>
                          Chụp mẫu góc này
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          collectorRef.current.reset();
                          setPoseCounts({ FRONT: 0, SLIGHT_LEFT: 0, SLIGHT_RIGHT: 0 });
                          setActivePoseStep('FRONT');
                          setNotice('Đã đặt lại bộ đệm lấy mẫu tạm trên RAM.');
                        }}
                        style={(state) => [
                          styles.secondaryBtn,
                          {
                            backgroundColor: state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                            borderColor: borderCol,
                          },
                          webCursor(),
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
                          Lấy mẫu lại
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {/* Storage Mode Selector */}
                <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                    Chế độ lưu mẫu vector 24D (0 ảnh)
                  </Text>
                  <View style={styles.choiceRow}>
                    <Pressable
                      onPress={() => setPersistenceMode('DEVICE_VAULT')}
                      style={[
                        styles.choiceCard,
                        {
                          backgroundColor: persistenceMode === 'DEVICE_VAULT' ? subtleBg : surfaceBg,
                          borderColor: persistenceMode === 'DEVICE_VAULT' ? strongBorder : borderCol,
                        },
                        webCursor(),
                      ]}
                    >
                      <Text style={[styles.choiceTitle, { color: textPrimary }]}>
                        Lưu cục bộ trên thiết bị (DEVICE_VAULT)
                      </Text>
                      <Text style={[styles.choiceSub, { color: textSecondary }]}>
                        Lưu ~0.6 KB số thực trong USER_MEMORY_PROFILE_V1, tự động loại khỏi AI Prompt & Backup.
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setPersistenceMode('RAM_ONLY')}
                      style={[
                        styles.choiceCard,
                        {
                          backgroundColor: persistenceMode === 'RAM_ONLY' ? subtleBg : surfaceBg,
                          borderColor: persistenceMode === 'RAM_ONLY' ? strongBorder : borderCol,
                        },
                        webCursor(),
                      ]}
                    >
                      <Text style={[styles.choiceTitle, { color: textPrimary }]}>
                        Chỉ lưu trên RAM phiên này (RAM_ONLY)
                      </Text>
                      <Text style={[styles.choiceSub, { color: textSecondary }]}>
                        0 bytes ghi xuống bộ nhớ thiết bị; tự xóa sạch ngay khi đóng Tomorrow.
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.rowActions}>
                    <Pressable
                      onPress={handleSaveProfile}
                      disabled={!canSaveProfile}
                      style={(state) => [
                        styles.primaryBtn,
                        {
                          backgroundColor: primaryBtnBg,
                          opacity: !canSaveProfile ? 0.45 : state.pressed || isHovered(state) ? 0.88 : 1,
                        },
                        webCursor(!canSaveProfile ? 'not-allowed' : 'pointer'),
                      ]}
                    >
                      <ShieldCheck size={14} color={primaryBtnText} />
                      <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>
                        Lưu Hồ sơ Face ID (0 ảnh)
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={handleWipeProfile}
                      style={(state) => [
                        styles.secondaryBtn,
                        {
                          backgroundColor: state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                          borderColor: strongBorder,
                        },
                        webCursor(),
                      ]}
                    >
                      <Trash2 size={14} color={textPrimary} />
                      <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
                        Xóa Mẫu Khuôn mặt
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            )}

            {/* TAB 2: TRẠNG THÁI & KIỂM THỬ TRỰC TIẾP */}
            {activeTab === 'LIVE_STATUS' && (
              <View style={styles.sectionStack}>
                <View style={styles.statsGrid}>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Trạng thái xác thực</Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {formatStatusLabelVi(faceSnapshot.status)}
                    </Text>
                  </View>

                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>
                      Số khuôn mặt / Liveness
                    </Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {faceSnapshot.faceCount} mặt · {formatLivenessVi(faceSnapshot.livenessFlag)}
                    </Text>
                  </View>
                </View>

                {/* Match Score Progress Bar */}
                <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={styles.liveMetaRow}>
                    <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                      Điểm khớp hình học 24D (Match Score)
                    </Text>
                    <Text style={[styles.monoBadge, { color: textPrimary, backgroundColor: subtleBg }]}>
                      {matchPct}% / Ngưỡng {thresholdPct}%
                    </Text>
                  </View>

                  <View style={[styles.scoreTrack, { backgroundColor: subtleBg }]}>
                    <View
                      style={[
                        styles.scoreFill,
                        {
                          width: `${Math.min(100, Math.max(0, matchPct))}%`,
                          backgroundColor: textPrimary,
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.thresholdMarker,
                        {
                          left: `${Math.min(100, Math.max(0, thresholdPct))}%`,
                          backgroundColor: textSecondary,
                        },
                      ]}
                    />
                  </View>

                  {faceSnapshot.livenessFlag === 'STATIC_FRAME_SUSPECTED' && (
                    <View style={[styles.warnStrip, { backgroundColor: subtleBg, borderColor: strongBorder }]}>
                      <AlertTriangle size={13.5} color={textPrimary} />
                      <Text style={[styles.warnText, { color: textPrimary }]}>
                        Phát hiện 25 khung hình đóng băng liên tiếp (nghi ảnh tĩnh). Mức Nghiêm ngặt sẽ nâng ngưỡng +5%.
                      </Text>
                    </View>
                  )}

                  {/* Sensitivity Picker */}
                  <Text style={[styles.subHeading, { color: textSecondary }]}>
                    Độ nhạy đối chiếu sinh trắc cục bộ:
                  </Text>
                  <View style={styles.segmentRow}>
                    {SENSITIVITY_OPTIONS.map((opt) => {
                      const active = shieldConfig.sensitivity === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => handleUpdateShieldConfig({ sensitivity: opt.value })}
                          style={[
                            styles.segmentBtn,
                            {
                              backgroundColor: active ? primaryBtnBg : surfaceBg,
                              borderColor: active ? primaryBtnBg : borderCol,
                            },
                            webCursor(),
                          ]}
                        >
                          <Text
                            style={[
                              styles.segmentBtnText,
                              { color: active ? primaryBtnText : textPrimary },
                            ]}
                          >
                            {opt.label} ({opt.thresholdLabel})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.rowActions}>
                    <Pressable
                      onPress={() => {
                        onClose();
                        onTriggerPreviewShield?.(5);
                      }}
                      style={(state) => [
                        styles.primaryBtn,
                        {
                          backgroundColor: primaryBtnBg,
                          opacity: state.pressed || isHovered(state) ? 0.88 : 1,
                        },
                        webCursor(),
                      ]}
                    >
                      <Shield size={14} color={primaryBtnText} />
                      <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>
                        Thử kích hoạt Màn che (5s)
                      </Text>
                    </Pressable>

                    {faceSnapshot.shieldActive && (
                      <Pressable
                        onPress={() => localFaceIdEngine.grantOwnerManualOverride(60_000)}
                        style={(state) => [
                          styles.secondaryBtn,
                          {
                            backgroundColor: state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                            borderColor: strongBorder,
                          },
                          webCursor(),
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
                          Gỡ che tạm 60s
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            )}

            {/* TAB 3: CHÍNH SÁCH MÀN CHE & MINH BẠCH ZERO-CLOUD */}
            {activeTab === 'SHIELD_POLICY' && (
              <View style={styles.sectionStack}>
                <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                    Phạm vi Màn che tự động (Auto Privacy Shield)
                  </Text>
                  <View style={styles.choiceRow}>
                    {(
                      [
                        {
                          value: 'SENSITIVE_ONLY' as PrivacyShieldScope,
                          title: 'Chỉ che nội dung nhạy cảm (SENSITIVE_ONLY)',
                          sub: 'Tự làm mờ thẻ Tài chính, Ngân sách, PII, Báo cáo Sáng, Tâm sự & khóa Memory Vault; không làm phiền câu hỏi STEM.',
                        },
                        {
                          value: 'FULL_WORKSPACE' as PrivacyShieldScope,
                          title: 'Che toàn bộ không gian làm việc (FULL_WORKSPACE)',
                          sub: 'Phủ lớp kính mờ Ember Monochrome lên toàn bộ khung chat & Sidebar khi phát hiện người lạ / nhìn trộm.',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = shieldConfig.scope === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => handleUpdateShieldConfig({ scope: opt.value })}
                          style={[
                            styles.choiceCard,
                            {
                              backgroundColor: active ? subtleBg : surfaceBg,
                              borderColor: active ? strongBorder : borderCol,
                            },
                            webCursor(),
                          ]}
                        >
                          <Text style={[styles.choiceTitle, { color: textPrimary }]}>
                            {opt.title}
                          </Text>
                          <Text style={[styles.choiceSub, { color: textSecondary }]}>
                            {opt.sub}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Policy Toggles */}
                  <View style={styles.toggleList}>
                    {[
                      {
                        label: 'Kích hoạt Màn che tự động theo Local Face ID',
                        value: shieldConfig.enabled,
                        onToggle: () => handleUpdateShieldConfig({ enabled: !shieldConfig.enabled }),
                      },
                      {
                        label: 'Cảnh báo có người thứ 2 sau lưng (Shoulder-Surfing Guard)',
                        value: shieldConfig.enableShoulderSurfingGuard,
                        onToggle: () =>
                          handleUpdateShieldConfig({
                            enableShoulderSurfingGuard: !shieldConfig.enableShoulderSurfingGuard,
                          }),
                      },
                      {
                        label: `Tự che khi rời bàn (${shieldConfig.awayTimeoutSec}s vắng mặt)`,
                        value: shieldConfig.enableAwayAutoLock,
                        onToggle: () =>
                          handleUpdateShieldConfig({
                            enableAwayAutoLock: !shieldConfig.enableAwayAutoLock,
                          }),
                      },
                      {
                        label: 'Chống ảnh tĩnh 25 khung (Static Liveness Check)',
                        value: shieldConfig.enableStaticLivenessCheck,
                        onToggle: () =>
                          handleUpdateShieldConfig({
                            enableStaticLivenessCheck: !shieldConfig.enableStaticLivenessCheck,
                          }),
                      },
                    ].map((row) => (
                      <Pressable
                        key={row.label}
                        onPress={row.onToggle}
                        style={[styles.toggleRow, { borderBottomColor: borderCol }, webCursor()]}
                      >
                        <Text style={[styles.toggleLabel, { color: textPrimary }]}>
                          {row.label}
                        </Text>
                        <View
                          style={[
                            styles.togglePill,
                            {
                              backgroundColor: row.value ? primaryBtnBg : subtleBg,
                              borderColor: row.value ? primaryBtnBg : borderCol,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.togglePillText,
                              { color: row.value ? primaryBtnText : textSecondary },
                            ]}
                          >
                            {row.value ? 'BẬT' : 'TẮT'}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* Monochrome Zero-Cloud Certificate */}
                <View style={[styles.card, { backgroundColor: cardBg, borderColor: strongBorder }]}>
                  <View style={styles.liveMetaRow}>
                    <Lock size={14} color={textPrimary} />
                    <Text style={[styles.sectionTitle, { color: textPrimary, flex: 1 }]}>
                      Chứng nhận Minh bạch Zero-Cloud & Zero-Image
                    </Text>
                  </View>
                  <View style={styles.certGrid}>
                    <View style={[styles.certCell, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                      <Text style={[styles.statLabel, { color: textSecondary }]}>Ảnh lưu đĩa</Text>
                      <Text style={[styles.certValue, { color: textPrimary }]}>0 bytes</Text>
                    </View>
                    <View style={[styles.certCell, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                      <Text style={[styles.statLabel, { color: textSecondary }]}>Gửi lên mây</Text>
                      <Text style={[styles.certValue, { color: textPrimary }]}>0 bytes</Text>
                    </View>
                    <View style={[styles.certCell, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                      <Text style={[styles.statLabel, { color: textSecondary }]}>Kích thước mẫu</Text>
                      <Text style={[styles.certValue, { color: textPrimary }]}>
                        {profileByteSize > 0 ? `${(profileByteSize / 1024).toFixed(2)} KB` : '~0.6 KB (vector 1D)'}
                      </Text>
                    </View>
                    <View style={[styles.certCell, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
                      <Text style={[styles.statLabel, { color: textSecondary }]}>Backup JSON</Text>
                      <Text style={[styles.certValue, { color: textPrimary }]}>Tự động loại trừ</Text>
                    </View>
                  </View>
                  <Text style={[styles.footnote, { color: textMuted }]}>
                    Ảnh lưu đĩa: 0 bytes • Gửi lên mây: 0 bytes • Kích thước mẫu: ~0.6 KB (vector 1 chiều) • Tự động loại trừ khỏi Backup JSON & AI Prompt.
                  </Text>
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
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 720,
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
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabText: {
    fontSize: 12,
  },
  bodyScroll: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
    gap: 12,
  },
  sectionStack: {
    gap: 12,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  sectionDesc: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  subHeading: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  liveMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  monoBadge: {
    fontSize: 11.5,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stepsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  stepTile: {
    flex: 1,
    minWidth: 180,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  stepDesc: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  stepCount: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  choiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choiceCard: {
    flex: 1,
    minWidth: 240,
    borderRadius: 10,
    borderWidth: 1,
    padding: 11,
    gap: 4,
  },
  choiceTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  choiceSub: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  rowActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statTile: {
    flex: 1,
    minWidth: 220,
    borderRadius: 11,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  statValue: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  scoreTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
  },
  scoreFill: {
    height: '100%',
    borderRadius: 999,
  },
  thresholdMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
  },
  warnStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  warnText: {
    fontSize: 11.5,
    flex: 1,
  },
  segmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    minWidth: 130,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  segmentBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  toggleList: {
    marginTop: 4,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  toggleLabel: {
    fontSize: 12.5,
    flex: 1,
  },
  togglePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 48,
    alignItems: 'center',
  },
  togglePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  certGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  certCell: {
    flex: 1,
    minWidth: 140,
    borderRadius: 9,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  certValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
  },
  noticeBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
