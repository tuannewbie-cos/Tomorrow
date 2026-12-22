// components/RepoContextCard.tsx — Tomorrow v4.38 (Day 42)
// Ember Monochrome Repo/Codebase Context HUD Card (collapsible tree & files, 3 1-tap actions)
// Strictly adheres to DESIGN.md: only rendered on turns with repoSummaryCard, responsive for 1..4 Split Panes.

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, ScrollView } from 'react-native';
import {
  GitBranch,
  FolderGit2,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Bug,
  FolderOpen,
} from 'lucide-react-native';
import type { ThemeColors } from '../constants/theme';
import type { CompactRepoSummaryCard } from '../services/repoContextService';

export interface RepoContextCardProps {
  card: CompactRepoSummaryCard;
  theme: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  onQuickPrompt?: (promptText: string) => void;
  onOpenRepoModal?: () => void;
}

export const RepoContextCard: React.FC<RepoContextCardProps> = ({
  card,
  theme,
  compact = false,
  isDesktop = true,
  onQuickPrompt,
  onOpenRepoModal,
}) => {
  const [expanded, setExpanded] = useState(false);
  const isDark = theme.mode === 'dark';

  const bgCard = isDark ? '#1A1A1E' : '#F8F8FA';
  const borderCol = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
  const surfaceInner = isDark ? '#121215' : '#FFFFFF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const pillBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
  const pillHoverBg = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.09)';

  const hasSecurityNote =
    (card.skippedSecretsCount || 0) > 0 || (card.redactedSecretsCount || 0) > 0;

  const securityLabel = (() => {
    const parts: string[] = [];
    if (card.skippedSecretsCount > 0) {
      parts.push(`đã chặn ${card.skippedSecretsCount} tệp nhạy cảm`);
    }
    if (card.redactedSecretsCount > 0) {
      parts.push(`đã ẩn ${card.redactedSecretsCount} khóa`);
    }
    return parts.join(' • ');
  })();

  const handleArchitectureSummary = () => {
    onQuickPrompt?.(
      `Tóm tắt kiến trúc tổng thể của dự án ${card.name}: vẽ sơ đồ luồng dữ liệu bằng Mermaid (flowchart TD), nêu vai trò từng file cốt lõi và các điểm phụ thuộc chính.`
    );
  };

  const handleAuditBugAndSecurity = () => {
    onQuickPrompt?.(
      `Soi bug, edge-case, lỗ hổng bảo mật và độ phức tạp Big-O cho từng file chính trong dự án ${card.name}. Trích dẫn đích danh [path/file] và đề xuất cách sửa cụ thể.`
    );
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: bgCard,
          borderColor: borderCol,
          maxWidth: isDesktop ? (compact ? '100%' : 760) : '94%',
        },
      ]}
    >
      {/* Header Row */}
      <View style={styles.headerRow}>
        <View style={styles.titleCluster}>
          <FolderGit2 size={15} color={textPrimary} strokeWidth={1.9} />
          <Text
            style={[styles.repoName, { color: textPrimary }]}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {card.sourceKind === 'github' ? card.name : card.name || 'Dự án cục bộ'}
          </Text>
          {card.branch ? (
            <View style={[styles.metaPill, { backgroundColor: pillBg }]}>
              <GitBranch size={11} color={textSecondary} strokeWidth={2} />
              <Text style={[styles.metaPillText, { color: textSecondary }]} numberOfLines={1}>
                {card.branch}
              </Text>
            </View>
          ) : null}
          {card.primaryLanguage ? (
            <View style={[styles.metaPill, { backgroundColor: pillBg }]}>
              <Text style={[styles.metaPillText, { color: textSecondary }]}>
                {card.primaryLanguage}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.readCountText, { color: textMuted }]}>
          Đã đọc {card.loadedFilesCount}/{card.totalFilesIndexed} file
        </Text>
      </View>

      {/* Subtle Security Guard Note (only when .env / inline secrets were shielded) */}
      {hasSecurityNote && (
        <View style={styles.securityRow}>
          <ShieldCheck size={12} color={textSecondary} strokeWidth={2} />
          <Text style={[styles.securityText, { color: textSecondary }]} numberOfLines={1}>
            Bảo mật cục bộ: {securityLabel}
          </Text>
        </View>
      )}

      {/* Collapsible Tree & Selected Files Toggle (Default Collapsed) */}
      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        style={({ hovered }: any) => [
          styles.collapseToggle,
          {
            backgroundColor: hovered ? pillHoverBg : pillBg,
            borderColor: borderCol,
          },
          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
        ]}
      >
        {expanded ? (
          <ChevronDown size={13} color={textSecondary} strokeWidth={2.2} />
        ) : (
          <ChevronRight size={13} color={textSecondary} strokeWidth={2.2} />
        )}
        <Text style={[styles.collapseToggleText, { color: textSecondary }]} numberOfLines={1}>
          Cây thư mục &amp; File đang đọc ({card.selectedFiles.length} file ưu tiên)
        </Text>
      </Pressable>

      {expanded && (
        <View
          style={[
            styles.expandedBody,
            { backgroundColor: surfaceInner, borderColor: borderCol },
          ]}
        >
          {card.selectedFiles.length > 0 && (
            <View style={styles.selectedFilesWrap}>
              {card.selectedFiles.map((fp) => (
                <View key={fp} style={[styles.fileChip, { backgroundColor: pillBg }]}>
                  <Text style={[styles.fileChipText, { color: textPrimary }]} numberOfLines={1}>
                    {fp}
                  </Text>
                </View>
              ))}
            </View>
          )}
          {card.treePreviewLines.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.treeScroll}
            >
              <Text
                selectable
                style={[styles.treeMonoText, { color: textSecondary }]}
              >
                {card.treePreviewLines.join('\n')}
              </Text>
            </ScrollView>
          )}
        </View>
      )}

      {/* 3 Compact 1-Tap Action Buttons */}
      <View style={styles.actionsRow}>
        <Pressable
          onPress={handleArchitectureSummary}
          style={({ hovered, pressed }: any) => [
            styles.actionBtn,
            {
              backgroundColor: hovered ? pillHoverBg : pillBg,
              borderColor: borderCol,
              opacity: pressed ? 0.72 : 1,
            },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <Sparkles size={12} color={textPrimary} strokeWidth={2} />
          <Text style={[styles.actionBtnText, { color: textPrimary }]}>
            {compact ? 'Kiến trúc' : '✦ Tóm tắt kiến trúc'}
          </Text>
        </Pressable>

        <Pressable
          onPress={handleAuditBugAndSecurity}
          style={({ hovered, pressed }: any) => [
            styles.actionBtn,
            {
              backgroundColor: hovered ? pillHoverBg : pillBg,
              borderColor: borderCol,
              opacity: pressed ? 0.72 : 1,
            },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <Bug size={12} color={textPrimary} strokeWidth={2} />
          <Text style={[styles.actionBtnText, { color: textPrimary }]}>
            {compact ? 'Soi bug' : '✦ Soi bug & bảo mật'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onOpenRepoModal?.()}
          style={({ hovered, pressed }: any) => [
            styles.actionBtn,
            {
              backgroundColor: hovered ? pillHoverBg : pillBg,
              borderColor: borderCol,
              opacity: pressed ? 0.72 : 1,
            },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <FolderOpen size={12} color={textSecondary} strokeWidth={2} />
          <Text style={[styles.actionBtnText, { color: textSecondary }]}>
            Trình duyệt file
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'flex-start',
    width: '100%',
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
  },
  repoName: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  metaPillText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  readCountText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  securityText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  collapseToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  collapseToggleText: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  expandedBody: {
    borderRadius: 9,
    borderWidth: 1,
    padding: 9,
    gap: 8,
  },
  selectedFilesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  fileChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: '100%',
  },
  fileChipText: {
    fontSize: 11.5,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'monospace',
  },
  treeScroll: {
    maxHeight: 190,
  },
  treeMonoText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'monospace',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
