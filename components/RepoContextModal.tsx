// components/RepoContextModal.tsx — Tomorrow v4.38 (Day 42)
// 0-Token Ember Monochrome Repo & Local Codebase Context Explorer Modal
// Tab 1: GitHub Repo URL loader (tree + language stats + file viewer + attach to session)
// Tab 2: Local Multi-File / Folder ingestion + Secret Firewall audit + RAM release

import React, { useState, useEffect, useRef } from 'react';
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
} from 'react-native';
import {
  X,
  FolderGit2,
  GitBranch,
  Upload,
  FolderOpen,
  ShieldCheck,
  Trash2,
  FileCode2,
  Check,
  Download,
} from 'lucide-react-native';
import type { ThemeColors } from '../constants/theme';
import {
  clearSessionRepoBundle,
  fetchGitHubRepoViaHub,
  fetchSingleGitHubFileViaHub,
  getSessionRepoBundle,
  ingestLocalCodeFiles,
  setSessionRepoBundle,
  SUPPORTED_CODE_EXTENSIONS,
  type ProjectContextBundle,
  type RepoFileEntry,
} from '../services/repoContextService';

export interface RepoContextModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  activeSessionId?: string;
  onAttachBundleToSession?: (bundle: ProjectContextBundle) => void;
  onClearSessionRepo?: () => void;
}

const CODE_ACCEPT_ATTR = SUPPORTED_CODE_EXTENSIONS.join(',');

export const RepoContextModal: React.FC<RepoContextModalProps> = ({
  visible,
  onClose,
  theme,
  activeSessionId,
  onAttachBundleToSession,
  onClearSessionRepo,
}) => {
  const isDark = theme.mode === 'dark';
  const [activeTab, setActiveTab] = useState<'github' | 'local'>('github');
  const [repoInput, setRepoInput] = useState('');
  const [isLoadingGithub, setIsLoadingGithub] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [previewBundle, setPreviewBundle] = useState<ProjectContextBundle | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [isDropActive, setIsDropActive] = useState(false);

  const multiFileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg('');
    setStatusNote('');
    const existing = activeSessionId ? getSessionRepoBundle(activeSessionId) : null;
    if (existing) {
      setPreviewBundle(existing);
      setActiveTab(existing.sourceKind === 'github' ? 'github' : 'local');
      if (existing.repoUrl) setRepoInput(existing.repoUrl);
      setSelectedFilePath(existing.files[0]?.path || null);
    }
  }, [visible, activeSessionId]);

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

  const bgModal = isDark ? '#16161A' : '#FFFFFF';
  const bgSurface = isDark ? '#1E1E24' : '#F6F6F8';
  const bgCode = isDark ? '#111114' : '#F2F2F5';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const primaryBtnBg = isDark ? '#F4F4F5' : '#111113';
  const primaryBtnText = isDark ? '#111113' : '#FFFFFF';

  const handleLoadGitHub = async () => {
    const trimmed = repoInput.trim();
    if (!trimmed) {
      setErrorMsg('Nhập đường dẫn https://github.com/owner/repo hoặc owner/repo.');
      return;
    }
    setIsLoadingGithub(true);
    setErrorMsg('');
    setStatusNote('');
    try {
      const res = await fetchGitHubRepoViaHub(trimmed, '', 10);
      if (!res.ok || !res.bundle) {
        setErrorMsg(res.error || 'Không thể tải cây thư mục GitHub.');
      } else {
        setPreviewBundle(res.bundle);
        setSelectedFilePath(res.bundle.files[0]?.path || null);
        setStatusNote(
          `Đã nạp ${res.bundle.files.length}/${res.bundle.totalFilesIndexed} file (0 token • ${res.via || 'github-tree-raw'}).`
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải GitHub Repo.');
    } finally {
      setIsLoadingGithub(false);
    }
  };

  const handlePreviewPath = async (filePath: string) => {
    setSelectedFilePath(filePath);
    if (!previewBundle) return;
    const alreadyLoaded = previewBundle.files.some((f) => f.path === filePath);
    if (alreadyLoaded) return;

    // Lazy-load single raw file for GitHub repo (0 REST quota)
    if (
      previewBundle.sourceKind === 'github' &&
      previewBundle.owner &&
      previewBundle.repo &&
      previewBundle.branch
    ) {
      setIsLoadingFile(true);
      setErrorMsg('');
      try {
        const res = await fetchSingleGitHubFileViaHub({
          owner: previewBundle.owner,
          repo: previewBundle.repo,
          branch: previewBundle.branch,
          path: filePath,
        });
        if (res.ok && res.entry) {
          const updatedBundle: ProjectContextBundle = {
            ...previewBundle,
            files: [...previewBundle.files, res.entry],
          };
          setPreviewBundle(updatedBundle);
          if (activeSessionId) {
            setSessionRepoBundle(activeSessionId, updatedBundle);
          }
        } else {
          setErrorMsg(res.error || `Không tải được ${filePath}`);
        }
      } finally {
        setIsLoadingFile(false);
      }
    }
  };

  const handleLocalInput = async (input: FileList | DataTransferItemList | null) => {
    if (!input || input.length === 0) return;
    setErrorMsg('');
    setStatusNote('');
    try {
      const bundle = await ingestLocalCodeFiles(input);
      if (bundle.files.length === 0) {
        setErrorMsg(
          bundle.skippedFiles.length > 0
            ? `Không có tệp mã nguồn hợp lệ nào (đã lọc/chặn ${bundle.skippedFiles.length} tệp).`
            : 'Không tìm thấy tệp mã nguồn hỗ trợ.'
        );
        setPreviewBundle(bundle);
        return;
      }
      setPreviewBundle(bundle);
      setSelectedFilePath(bundle.files[0]?.path || null);
      const blockedSecrets = bundle.skippedFiles.filter((s) => s.includes('bảo mật')).length;
      setStatusNote(
        `Đã đọc ${bundle.files.length} file cục bộ trên RAM (0 token)${
          blockedSecrets > 0 ? ` • đã chặn ${blockedSecrets} tệp nhạy cảm` : ''
        }.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đọc file cục bộ.');
    }
  };

  const handleAttachToCurrentSession = () => {
    if (!previewBundle || previewBundle.files.length === 0) return;
    if (activeSessionId) {
      setSessionRepoBundle(activeSessionId, previewBundle);
    }
    onAttachBundleToSession?.(previewBundle);
    onClose();
  };

  const handleReleaseRam = () => {
    if (activeSessionId) {
      clearSessionRepoBundle(activeSessionId);
    }
    setPreviewBundle(null);
    setSelectedFilePath(null);
    setStatusNote('Đã giải phóng RAM ngữ cảnh dự án cho phiên hiện tại.');
    onClearSessionRepo?.();
  };

  const activeFileEntry: RepoFileEntry | undefined = previewBundle?.files.find(
    (f) => f.path === selectedFilePath
  );
  const blockedSecretItems = (previewBundle?.skippedFiles || []).filter((s) =>
    s.includes('bảo mật')
  );
  const topLanguages = Object.entries(previewBundle?.languageStats || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.card, { backgroundColor: bgModal, borderColor: borderCol }]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: borderCol }]}>
            <View style={styles.headerTitleRow}>
              <FolderGit2 size={18} color={textPrimary} strokeWidth={2} />
              <Text style={[styles.headerTitle, { color: textPrimary }]}>
                Ngữ cảnh Dự án &amp; GitHub Repo (RAM • 0 token)
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
              hitSlop={8}
            >
              <X size={17} color={textSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          {/* 2 Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: borderCol }]}>
            <Pressable
              onPress={() => setActiveTab('github')}
              style={[
                styles.tabBtn,
                activeTab === 'github' && {
                  backgroundColor: bgSurface,
                  borderColor: borderCol,
                },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <GitBranch size={14} color={activeTab === 'github' ? textPrimary : textMuted} />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === 'github' ? textPrimary : textMuted },
                ]}
              >
                GitHub Repo
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('local')}
              style={[
                styles.tabBtn,
                activeTab === 'local' && {
                  backgroundColor: bgSurface,
                  borderColor: borderCol,
                },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <FolderOpen size={14} color={activeTab === 'local' ? textPrimary : textMuted} />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === 'local' ? textPrimary : textMuted },
                ]}
              >
                Dự án Cục bộ
              </Text>
            </Pressable>
          </View>

          {/* Hidden Web Inputs */}
          {Platform.OS === 'web' && (
            <>
              <input
                ref={multiFileInputRef}
                type="file"
                multiple
                accept={CODE_ACCEPT_ATTR}
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleLocalInput(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleLocalInput(e.target.files);
                  e.target.value = '';
                }}
              />
            </>
          )}

          {/* Body */}
          <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.bodyContent}>
            {activeTab === 'github' ? (
              <View style={styles.sectionBlock}>
                <Text style={[styles.label, { color: textSecondary }]}>
                  Dán link GitHub public (`https://github.com/owner/repo`, `/tree/...`, `/blob/...` hoặc `owner/repo`)
                </Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={repoInput}
                    onChangeText={setRepoInput}
                    placeholder="https://github.com/owner/repo"
                    placeholderTextColor={textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    onSubmitEditing={handleLoadGitHub}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: bgSurface,
                        borderColor: borderCol,
                        color: textPrimary,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={handleLoadGitHub}
                    disabled={isLoadingGithub}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: primaryBtnBg, opacity: isLoadingGithub ? 0.65 : 1 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    {isLoadingGithub ? (
                      <ActivityIndicator size="small" color={primaryBtnText} />
                    ) : (
                      <Download size={14} color={primaryBtnText} strokeWidth={2.2} />
                    )}
                    <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>
                      Tải cây thư mục (0 token)
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.sectionBlock}>
                <View style={styles.localBtnRow}>
                  <Pressable
                    onPress={() => multiFileInputRef.current?.click()}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: bgSurface, borderColor: borderCol },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Upload size={14} color={textPrimary} />
                    <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
                      Chọn nhiều file code
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => folderInputRef.current?.click()}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: bgSurface, borderColor: borderCol },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <FolderOpen size={14} color={textPrimary} />
                    <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
                      Chọn thư mục code
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleReleaseRam}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: bgSurface, borderColor: borderCol },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Trash2 size={14} color={textSecondary} />
                    <Text style={[styles.secondaryBtnText, { color: textSecondary }]}>
                      Giải phóng RAM dự án
                    </Text>
                  </Pressable>
                </View>

                {Platform.OS === 'web' && (
                  <View
                    {...({
                      onDragOver: (e: any) => {
                        e.preventDefault();
                        setIsDropActive(true);
                      },
                      onDragLeave: () => setIsDropActive(false),
                      onDrop: (e: any) => {
                        e.preventDefault();
                        setIsDropActive(false);
                        const items = e.dataTransfer?.items;
                        if (items && items.length > 0) {
                          void handleLocalInput(items);
                        } else if (e.dataTransfer?.files) {
                          void handleLocalInput(e.dataTransfer.files);
                        }
                      },
                    } as any)}
                    style={[
                      styles.dropZone,
                      {
                        backgroundColor: isDropActive ? bgCode : bgSurface,
                        borderColor: isDropActive ? textPrimary : borderCol,
                      },
                    ]}
                  >
                    <Text style={[styles.dropZoneText, { color: textSecondary }]}>
                      Kéo-thả nhiều file hoặc cả thư mục code vào đây (tự bỏ qua node_modules/.git &amp; tự chặn .env/khóa bí mật)
                    </Text>
                  </View>
                )}
              </View>
            )}

            {errorMsg ? (
              <Text style={[styles.errorText, { color: isDark ? '#F87171' : '#DC2626' }]}>
                {errorMsg}
              </Text>
            ) : null}

            {statusNote ? (
              <Text style={[styles.statusText, { color: textSecondary }]}>{statusNote}</Text>
            ) : null}

            {/* Loaded Bundle Inspector */}
            {previewBundle && (
              <View style={styles.inspectorWrap}>
                {/* Summary Stats */}
                <View style={[styles.statsBox, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                  <Text style={[styles.bundleTitle, { color: textPrimary }]}>
                    {previewBundle.name}
                    {previewBundle.branch ? ` @ ${previewBundle.branch}` : ''}
                    {previewBundle.stars ? ` • ★ ${previewBundle.stars}` : ''}
                  </Text>
                  <Text style={[styles.bundleMeta, { color: textSecondary }]}>
                    Đã nạp nội dung: {previewBundle.files.length}/{previewBundle.totalFilesIndexed} file
                    {previewBundle.redactedSecretsCount > 0
                      ? ` • Đã ẩn ${previewBundle.redactedSecretsCount} khóa nội tuyến`
                      : ''}
                  </Text>
                  {topLanguages.length > 0 && (
                    <View style={styles.langRow}>
                      {topLanguages.map(([lang, count]) => (
                        <View
                          key={lang}
                          style={[styles.langPill, { backgroundColor: bgCode, borderColor: borderCol }]}
                        >
                          <Text style={[styles.langPillText, { color: textSecondary }]}>
                            {lang} ({count})
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                {/* Blocked Secret Files Banner */}
                {blockedSecretItems.length > 0 && (
                  <View style={[styles.shieldBox, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                    <View style={styles.shieldHeader}>
                      <ShieldCheck size={14} color={textPrimary} />
                      <Text style={[styles.shieldTitle, { color: textPrimary }]}>
                        Tường lửa bảo mật đã tự chặn {blockedSecretItems.length} tệp (0 byte đọc vào RAM):
                      </Text>
                    </View>
                    <Text style={[styles.shieldList, { color: textSecondary }]}>
                      {blockedSecretItems.slice(0, 8).join(', ')}
                    </Text>
                  </View>
                )}

                {/* Tree & File Viewer Split */}
                <View style={styles.splitInspector}>
                  {/* File List */}
                  <View style={[styles.fileListPane, { backgroundColor: bgSurface, borderColor: borderCol }]}>
                    <Text style={[styles.paneHeader, { color: textMuted }]}>
                      TỆP TRONG DỰ ÁN ({previewBundle.allPaths.length})
                    </Text>
                    <ScrollView style={styles.fileListScroll}>
                      {previewBundle.allPaths.slice(0, 80).map((p) => {
                        const loaded = previewBundle.files.some((f) => f.path === p);
                        const active = selectedFilePath === p;
                        return (
                          <Pressable
                            key={p}
                            onPress={() => void handlePreviewPath(p)}
                            style={[
                              styles.fileRow,
                              active && { backgroundColor: bgCode },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            <FileCode2
                              size={12}
                              color={loaded ? textPrimary : textMuted}
                              strokeWidth={2}
                            />
                            <Text
                              style={[
                                styles.fileRowText,
                                { color: loaded ? textPrimary : textMuted },
                              ]}
                              numberOfLines={1}
                              ellipsizeMode="middle"
                            >
                              {p}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>

                  {/* File Preview or Tree */}
                  <View style={[styles.previewPane, { backgroundColor: bgCode, borderColor: borderCol }]}>
                    <Text style={[styles.paneHeader, { color: textMuted }]}>
                      {activeFileEntry
                        ? `${activeFileEntry.path} (${activeFileEntry.language} • ${activeFileEntry.lineCount} dòng)`
                        : 'CÂY THƯ MỤC ASCII'}
                    </Text>
                    {isLoadingFile ? (
                      <View style={styles.loadingWrap}>
                        <ActivityIndicator size="small" color={textPrimary} />
                        <Text style={[styles.loadingText, { color: textSecondary }]}>
                          Đang tải file raw...
                        </Text>
                      </View>
                    ) : (
                      <ScrollView style={styles.previewScroll}>
                        <Text selectable style={[styles.codePreviewText, { color: textPrimary }]}>
                          {activeFileEntry
                            ? activeFileEntry.content.slice(0, 5000)
                            : previewBundle.treeSummary}
                        </Text>
                      </ScrollView>
                    )}
                  </View>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer Action Row */}
          <View style={[styles.footer, { borderTopColor: borderCol }]}>
            <Text style={[styles.footerNote, { color: textMuted }]} numberOfLines={1}>
              Mã nguồn chỉ lưu trên RAM phiên chat (không ghi xuống AsyncStorage).
            </Text>
            <Pressable
              onPress={handleAttachToCurrentSession}
              disabled={!previewBundle || previewBundle.files.length === 0}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: primaryBtnBg,
                  opacity: !previewBundle || previewBundle.files.length === 0 ? 0.45 : 1,
                },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Check size={14} color={primaryBtnText} strokeWidth={2.4} />
              <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>
                Gắn vào phiên chat hiện tại
              </Text>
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
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 740,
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
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 8,
  },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
  },
  bodyScroll: {
    maxHeight: 460,
  },
  bodyContent: {
    padding: 18,
    gap: 12,
  },
  sectionBlock: {
    gap: 10,
  },
  label: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  inputRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  textInput: {
    flex: 1,
    minWidth: 220,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 10,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  localBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  dropZone: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 18,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  dropZoneText: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  statusText: {
    fontSize: 12.5,
  },
  inspectorWrap: {
    gap: 10,
  },
  statsBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  bundleTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  bundleMeta: {
    fontSize: 12,
  },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  langPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  langPillText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  shieldBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  shieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shieldTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  shieldList: {
    fontSize: 11.5,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'monospace',
  },
  splitInspector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  fileListPane: {
    flex: 1,
    minWidth: 210,
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
  },
  previewPane: {
    flex: 1.5,
    minWidth: 260,
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
  },
  paneHeader: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  fileListScroll: {
    maxHeight: 200,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 6,
  },
  fileRowText: {
    fontSize: 12,
    flex: 1,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'monospace',
  },
  previewScroll: {
    maxHeight: 200,
  },
  codePreviewText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'monospace',
  },
  loadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 20,
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    flexWrap: 'wrap',
  },
  footerNote: {
    fontSize: 11.5,
    flex: 1,
    minWidth: 180,
  },
});
