// components/PiiShieldNotice.tsx — Tomorrow v4.25 (Day 29)
// Ultra-slim Ember Monochrome PII redaction notice (renders ONLY when PII was masked on that turn)

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { ChevronDown, ChevronUp, Settings2 } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import type { PiiShieldMessageMeta } from '../services/piiMaskerService';

export interface PiiShieldNoticeProps {
  piiShield?: PiiShieldMessageMeta;
  theme?: ThemeColors;
  compact?: boolean;
  onOpenPrivacyModal?: () => void;
}

export const PiiShieldNotice: React.FC<PiiShieldNoticeProps> = React.memo(
  ({ piiShield, theme = DARK_THEME, compact = false, onOpenPrivacyModal }) => {
    const [expanded, setExpanded] = useState(false);

    if (!piiShield || !piiShield.totalMasked || piiShield.totalMasked <= 0) {
      return null;
    }

    const isDark = theme.mode === 'dark';
    const borderColor = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.09)';
    const bgColor = isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.025)';
    const textColor = isDark ? '#D4D4D8' : '#27272A';
    const mutedColor = isDark ? '#8E8E93' : '#6B7280';
    const chipBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)';
    const dividerColor = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.07)';

    const summaryItems = Array.isArray(piiShield.summary) ? piiShield.summary : [];

    return (
      <View
        style={[
          styles.wrapper,
          {
            backgroundColor: bgColor,
            borderColor,
            maxWidth: compact ? '96%' : 620,
          },
        ]}
      >
        <View style={styles.topRow}>
          <Pressable
            onPress={() => setExpanded((prev) => !prev)}
            style={({ pressed }) => [
              styles.summaryToggle,
              pressed && { opacity: 0.72 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Text style={[styles.summaryText, { color: textColor }]} numberOfLines={1}>
              {`🛡️ Đã ẩn danh cục bộ ${piiShield.totalMasked} trường nhạy cảm trước khi gửi API`}
            </Text>
            {summaryItems.length > 0 &&
              (expanded ? (
                <ChevronUp size={13} color={mutedColor} />
              ) : (
                <ChevronDown size={13} color={mutedColor} />
              ))}
          </Pressable>

          {onOpenPrivacyModal && (
            <Pressable
              onPress={onOpenPrivacyModal}
              hitSlop={6}
              style={({ pressed }) => [
                styles.settingsBtn,
                {
                  borderColor,
                  backgroundColor: chipBg,
                },
                pressed && { opacity: 0.75 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Settings2 size={11} color={textColor} />
              <Text style={[styles.settingsText, { color: textColor }]}>Cấu hình</Text>
            </Pressable>
          )}
        </View>

        {expanded && summaryItems.length > 0 && (
          <View style={[styles.detailRow, { borderTopColor: dividerColor }]}>
            {summaryItems.map((label, idx) => (
              <View
                key={`pii-tag-${idx}-${label}`}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: chipBg,
                    borderColor,
                  },
                ]}
              >
                <Text style={[styles.tagText, { color: mutedColor }]}>{label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  summaryText: {
    fontSize: 11.5,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  settingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  settingsText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  detailRow: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
});
