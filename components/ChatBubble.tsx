import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, Pressable, useWindowDimensions, Platform, Linking } from 'react-native';
import { ChatMessage } from '../types/chat';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { Globe, ExternalLink } from 'lucide-react-native';
import {
  RichMarkdownView,
  copyToClipboard,
  formatCodeForDisplay,
  normalizeMarkdownFences,
  resolveChatLinkColor,
  normalizeMarkdownTable,
  computeTableColumnWidths,
} from './RichMarkdownView';
import { MorningBriefingCard } from './MorningBriefingCard';
import { MarketChartCard } from './MarketChartCard';
import { StudentBudgetCard } from './StudentBudgetCard';
import { FactVerificationBadge } from './FactVerificationBadge';
import { RedTeamStrategyCard } from './RedTeamStrategyCard';
import { PiiShieldNotice } from './PiiShieldNotice';
import { PyodideResultCard } from './PyodideResultCard';
import { PhysicsResultCard } from './PhysicsResultCard';
import { PhysicsPlotCard } from './PhysicsPlotCard';
import { ChemistryResultCard } from './ChemistryResultCard';
import { MoleculeViewerCard } from './MoleculeViewerCard';
import { ElementDetailCard } from './ElementDetailCard';
import { BioEvidenceCard } from './BioEvidenceCard';
import { BioDnaCard } from './BioDnaCard';
import { ElectronicsCalcCard } from './ElectronicsCalcCard';
import { McuSchematicCard } from './McuSchematicCard';
import { AlgorithmLabCard, type AlgorithmLabModalSeed } from './AlgorithmLabCard';
import { RepoContextCard } from './RepoContextCard';
import { PaperEvidenceCard } from './PaperEvidenceCard';
import { LabCheatsheetCard, type LabNotebookModalSeed } from './LabCheatsheetCard';
import { VisionOcrCard } from './VisionOcrCard';
import type { VisionOcrMessageMeta } from '../services/visionOcrRouter';
import { VisionInspectorCard } from './VisionInspectorCard';
import { ScreenCopilotCard } from './ScreenCopilotCard';
import { SensitiveContentMask } from './PrivacyShieldOverlay';
import { classifySensitiveMessage } from '../services/privacyShieldPolicyService';
import type { ScreenWorkspaceKind } from '../services/screenCopilotService';
import type {
  InspectorQuickBridge,
  VisionInspectorMessageMeta,
} from '../services/visionInspectorService';
import {
  extractSaveableFormulaFromMessage,
  inferLabDomainFromText,
  LAB_DOMAIN_META,
  type LabFormulaDraft,
  type SrsRating,
} from '../services/labFormulaNotebookService';
import type { MorningBriefingPayload } from '../services/morningBriefingService';
import type { ChartRange, MarketChartHudPayload } from '../services/technicalIndicatorService';
import type { RedTeamMessageMeta } from '../services/redTeamStrategyService';
import type { PhysicsPlotSpec } from '../services/physicsPlotterService';
import type { MoleculeViewCompactMeta } from '../services/moleculeViewRouter';
import type { SandboxLanguage } from '../services/liveCodeSandboxService';
export {
  formatCodeForDisplay,
  normalizeMarkdownFences,
  resolveChatLinkColor,
  normalizeMarkdownTable,
  computeTableColumnWidths,
};

interface ChatBubbleProps {
  message: ChatMessage;
  paneId?: string;
  onPressImage?: (uri: string) => void;
  isDesktop?: boolean;
  theme?: ThemeColors;
  compact?: boolean;
  isSplitMode?: boolean;
  onRefreshBriefing?: (messageId: string) => void;
  onDeepReadUrl?: (url: string, title: string) => void;
  onOpenSession?: (sessionId: string) => void;
  onAskJarvisCommentary?: (payload: MorningBriefingPayload) => void;
  isRefreshingBriefing?: boolean;
  onSwitchChartRange?: (messageId: string, newRange: ChartRange) => void;
  onSwitchChartSymbol?: (messageId: string, newSymbol: string) => void;
  onAskJarvisTechnical?: (payload: MarketChartHudPayload) => void;
  isUpdatingChart?: boolean;
  onOpenBudgetModal?: () => void;
  onUndoBudgetTransactions?: (messageId: string, txIds: string[]) => void;
  onReverifyMessage?: (messageId: string) => void;
  forceExpandFactCheck?: boolean;
  onTightenRedTeamKillCriteria?: (meta: RedTeamMessageMeta) => void;
  onReverseRedTeam?: (meta: RedTeamMessageMeta) => void;
  onOpenPrivacyCache?: () => void;
  onOpenPlotStudio?: (spec: PhysicsPlotSpec) => void;
  onOpenMoleculeView?: (seed: NonNullable<MoleculeViewCompactMeta['moleculeSeed']>) => void;
  onOpenCodeInLab?: (language: SandboxLanguage, code: string) => void;
  onFixCodeWithJarvis?: (debugPrompt: string) => void;
  onOpenAlgorithmLab?: (seed: AlgorithmLabModalSeed) => void;
  onSendRepoQuickPrompt?: (promptText: string) => void;
  onOpenRepoContextModal?: () => void;
  onExplainPaperDeeply?: (promptText: string) => void;
  onSaveFormulaToLab?: (draft: LabFormulaDraft) => void;
  onOpenLabNotebookModal?: (seed?: LabNotebookModalSeed) => void;
  onRateLabFlashcard?: (entryId: string, rating: SrsRating) => void;
  onResendVisionWithImage?: (meta: VisionOcrMessageMeta) => void;
  onPushVisionToLab?: (meta: VisionOcrMessageMeta) => void;
  onTriggerVisionInspectorBridge?: (
    bridge: InspectorQuickBridge,
    meta: VisionInspectorMessageMeta
  ) => void;
  onOpenVisionInspectorRedTeam?: (meta: VisionInspectorMessageMeta) => void;
  onOpenVisionInspectorPhysicsPlot?: (meta: VisionInspectorMessageMeta) => void;
  onOpenVisionInspectorPhysicsLab?: (meta: VisionInspectorMessageMeta) => void;
  onRecaptureScreenCopilot?: (workspace: ScreenWorkspaceKind) => void;
  onQuickPromptScreenCopilot?: (prompt: string) => void;
  shouldMaskSensitive?: boolean;
}

const QUANT_CALCULATOR_LABELS: Record<string, string> = {
  compound: 'Lãi kép',
  dca: 'DCA',
  npv: 'NPV',
  irr: 'IRR',
  dcf: 'DCF',
  loan: 'Lãi vay',
  currency: 'Quy đổi tiền tệ',
};

const ChatBubbleBase: React.FC<ChatBubbleProps> = ({
  message,
  paneId = 'pane-1',
  onPressImage,
  isDesktop: propIsDesktop,
  theme = DARK_THEME,
  compact = false,
  isSplitMode = false,
  onRefreshBriefing,
  onDeepReadUrl,
  onOpenSession,
  onAskJarvisCommentary,
  isRefreshingBriefing = false,
  onSwitchChartRange,
  onSwitchChartSymbol,
  onAskJarvisTechnical,
  isUpdatingChart = false,
  onOpenBudgetModal,
  onUndoBudgetTransactions,
  onReverifyMessage,
  forceExpandFactCheck = false,
  onTightenRedTeamKillCriteria,
  onReverseRedTeam,
  onOpenPrivacyCache,
  onOpenPlotStudio,
  onOpenMoleculeView,
  onOpenCodeInLab,
  onFixCodeWithJarvis,
  onOpenAlgorithmLab,
  onSendRepoQuickPrompt,
  onOpenRepoContextModal,
  onExplainPaperDeeply,
  onSaveFormulaToLab,
  onOpenLabNotebookModal,
  onRateLabFlashcard,
  onResendVisionWithImage,
  onPushVisionToLab,
  onTriggerVisionInspectorBridge,
  onOpenVisionInspectorRedTeam,
  onOpenVisionInspectorPhysicsPlot,
  onOpenVisionInspectorPhysicsLab,
  onRecaptureScreenCopilot,
  onQuickPromptScreenCopilot,
  shouldMaskSensitive = false,
}) => {
  const { width } = useWindowDimensions();
  const isDesktop = propIsDesktop ?? width >= 768;
  const isAI = message.role === 'model' || message.sender === 'ai';

  const [bubbleCopied, setBubbleCopied] = useState(false);

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  const bubbleBg = isAI ? theme.bubbleAI : theme.bubbleUser;
  const textColor = isAI ? (theme.mode === 'dark' ? '#F4F4F5' : '#111113') : theme.textUser;
  const borderColor = isAI ? theme.borderAI : 'transparent';
  const timestampColor = isAI ? theme.textMuted : 'rgba(255, 255, 255, 0.8)';

  // 1. Kiểm tra nhanh & Tiền chuẩn hóa nội dung bằng normalizeMarkdownFences
  const safeText = typeof message.text === 'string' ? message.text : (message.text ? JSON.stringify(message.text, null, 2) : '');
  const rawMessageText = safeText === '[object Object]' ? '' : safeText;
  const messageText = normalizeMarkdownFences(rawMessageText);
  const normalizedText = messageText.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');
  const hasCodeBlock = /```/.test(normalizedText);
  const hasTable = /\|.*\|/.test(normalizedText);
  const hasMathBlock = /\$\$|\\\[/.test(normalizedText);
  const hasRichBlock = hasCodeBlock || hasTable || hasMathBlock || /^#{1,6}\s|\\\(|\$/m.test(normalizedText);

  // 2. Tính toán Dual-Width Bubble:
  // - Khi isSplitMode === true: mở rộng AI lên 95% (98% khi có khối code/bảng) và User 85%
  // - Khi bình thường: AI tối đa 760px (92% mobile) khi có rich block, hoặc 75%/85%
  let bubbleMaxWidth: any;
  if (isSplitMode) {
    if (isAI) {
      bubbleMaxWidth = hasRichBlock ? '98%' : '95%';
    } else {
      bubbleMaxWidth = '85%';
    }
  } else {
    bubbleMaxWidth = hasRichBlock
      ? (isDesktop ? 760 : '92%')
      : (isDesktop ? '75%' : '85%');
  }

  // Ép bong bóng chứa Code Block, Bảng, Morning Briefing HUD, Market Chart HUD hoặc Student Budget HUD mở rộng đúng tỷ lệ
  const hasBriefingCard = Boolean(isAI && message.briefingPayload);
  const hasChartCard = Boolean(isAI && message.chartPayload);
  const hasBudgetCard = Boolean(isAI && message.budgetSummary);
  const hasRedTeamCard = Boolean(isAI && message.redTeamMeta);
  const hasRepoCard = Boolean(isAI && message.repoSummaryCard);
  const hasPaperCard = Boolean(isAI && message.paperRagMeta && message.paperRagMeta.papers.length > 0);
  const hasLabNotebookCard = Boolean(isAI && message.labNotebookMeta);
  const isCodeOrTable = isAI && (hasCodeBlock || hasTable || hasBriefingCard || hasChartCard || hasBudgetCard || hasRedTeamCard || hasRepoCard || hasPaperCard || hasLabNotebookCard);
  const codeTableBubbleStyle = isCodeOrTable
    ? hasTable
      ? {
          width: compact ? ('96%' as any) : ('92%' as any),
          maxWidth: compact ? ('98%' as any) : 760,
          minWidth: 0,
          alignSelf: 'flex-start' as const,
          ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box' } as any) : {}),
        }
      : {
          width: compact ? ('96%' as any) : (hasBriefingCard || hasChartCard || hasBudgetCard || hasRedTeamCard ? ('92%' as any) : ('88%' as any)),
          maxWidth: compact ? ('98%' as any) : 740,
          minWidth: compact ? 240 : 320,
          alignSelf: 'flex-start' as const,
        }
    : {
        maxWidth: bubbleMaxWidth,
      };

  const getDomainName = (url: string, sourceName?: string): string => {
    if (sourceName && !['Google News', 'Web Search', 'Google Grounding'].includes(sourceName)) {
      return sourceName;
    }
    try {
      const cleanUrl = url.replace(/^https?:\/\//i, '');
      const domain = cleanUrl.split('/')[0].replace(/^www\./i, '');
      return domain || sourceName || 'Nguồn web';
    } catch {
      return sourceName || 'Nguồn web';
    }
  };

  const handleOpenUrl = (url?: string) => {
    if (!url) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch((err) => console.warn('Không thể mở liên kết:', err));
    }
  };

  // Nút Quick Copy toàn bộ phản hồi của bong bóng
  const handleCopyBubble = async () => {
    if (!messageText) return;
    const ok = await copyToClipboard(messageText);
    if (ok) {
      setBubbleCopied(true);
      setTimeout(() => setBubbleCopied(false), 2000);
    }
  };

  const sensitivityInfo = shouldMaskSensitive ? classifySensitiveMessage(message) : null;
  const maskThisBubble = Boolean(shouldMaskSensitive && sensitivityInfo?.isSensitive);

  const bubbleElement = (
    <View style={[styles.container, isAI ? styles.containerAI : styles.containerUser]}>
      {/* Khung bong bóng chat thích ứng kép (Dual-Width Bubble) phong cách Messenger & J.A.R.V.I.S HUD */}
      <View
        {...(Platform.OS === 'web'
          ? ({
              dataSet: {
                tomorrowBubble: 'true',
                messageId: message.id,
                messageRole: message.role,
                paneId,
              },
            } as any)
          : {})}
        style={[
          styles.bubble,
          {
            backgroundColor: bubbleBg,
            borderColor: borderColor,
            borderWidth: isAI ? 1 : 0,
            paddingHorizontal: compact ? 12 : (hasRichBlock ? 18 : 16),
            paddingVertical: compact ? 9 : (hasRichBlock ? 12 : 10),
            shadowOpacity: theme.mode === 'light' ? 0.05 : 0.12,
          },
          Platform.OS === 'web' && ({ userSelect: 'text', WebkitUserSelect: 'text' } as any),
          codeTableBubbleStyle,
          isAI ? styles.bubbleAI : styles.bubbleUser,
        ]}
      >
        {/* Thẻ đính kèm tài liệu PDF/URL siêu gọn của User (nếu có) */}
        {!isAI && !!message.attachmentMeta && (
          <View style={styles.quotedSnippetBlock}>
            <Text style={styles.quotedSnippetText} numberOfLines={1}>
              {message.attachmentMeta.kind === 'pdf'
                ? `📄 ${message.attachmentMeta.name}${message.attachmentMeta.pages ? ` • ${message.attachmentMeta.pages} trang` : ''}`
                : message.attachmentMeta.kind === 'repo'
                ? `⌘ ${message.attachmentMeta.name}${message.attachmentMeta.fileCount ? ` • ${message.attachmentMeta.fileCount} file` : ''}`
                : `🔗 ${message.attachmentMeta.name}`}
            </Text>
          </View>
        )}

        {/* Trích dẫn bôi đen đính kèm của User (nếu có) */}
        {!isAI && !!message.quotedText && (
          <View style={styles.quotedSnippetBlock}>
            <Text style={styles.quotedSnippetText} numberOfLines={2}>
              ↳ "{message.quotedText}"
            </Text>
          </View>
        )}

        {/* Ảnh đính kèm */}
        {message.imageUri && (
          <Pressable
            style={Platform.OS === 'web' ? { cursor: 'pointer' as any } : undefined}
            onPress={() => onPressImage && onPressImage(message.imageUri || '')}
          >
            <Image
              source={{ uri: message.imageUri }}
              style={styles.messageImage}
              resizeMode="cover"
            />
          </Pressable>
        )}

        {/* Thẻ Báo cáo Sáng Morning Briefing HUD (0-token, Ember Monochrome) */}
        {hasBriefingCard && message.briefingPayload ? (
          <MorningBriefingCard
            payload={message.briefingPayload}
            theme={theme}
            compact={compact}
            isRefreshing={isRefreshingBriefing}
            onRefreshBriefing={
              onRefreshBriefing ? () => onRefreshBriefing(message.id) : undefined
            }
            onDeepReadUrl={onDeepReadUrl}
            onOpenSession={onOpenSession}
            onAskJarvisCommentary={onAskJarvisCommentary}
          />
        ) : null}

        {/* Thẻ Biểu đồ Thị trường HUD Tương tác SVG (Ngày 24 — 0-token, Ember Monochrome) */}
        {hasChartCard && message.chartPayload ? (
          <View style={messageText ? { marginBottom: 10 } : undefined}>
            <MarketChartCard
              payload={message.chartPayload}
              theme={theme}
              compact={compact}
              isUpdating={isUpdatingChart}
              onSwitchRange={
                onSwitchChartRange
                  ? (newRange) => onSwitchChartRange(message.id, newRange)
                  : undefined
              }
              onSwitchSymbol={
                onSwitchChartSymbol
                  ? (newSymbol) => onSwitchChartSymbol(message.id, newSymbol)
                  : undefined
              }
              onAskJarvisTechnical={onAskJarvisTechnical}
            />
          </View>
        ) : null}

        {/* Thẻ Biên lai Chi tiêu Sinh viên HUD (Ngày 25 — 0-token, Ember Monochrome) */}
        {hasBudgetCard && message.budgetSummary ? (
          <View style={messageText ? { marginBottom: 10 } : undefined}>
            <StudentBudgetCard
              payload={message.budgetSummary}
              theme={theme}
              compact={compact}
              onOpenBudgetModal={onOpenBudgetModal}
              onUndoLogged={
                onUndoBudgetTransactions
                  ? (txIds) => onUndoBudgetTransactions(message.id, txIds)
                  : undefined
              }
            />
          </View>
        ) : null}

        {/* Dòng xác thực đơn sắc siêu mảnh cho Quant Engine cục bộ (Ngày 22) */}
        {isAI && !hasBriefingCard && message.quantMeta?.verified ? (
          <Text
            style={[
              styles.quantVerifiedLine,
              { color: theme.textMuted },
            ]}
            numberOfLines={1}
          >
            {`✓ Đã tính cục bộ • Quant Engine (${QUANT_CALCULATOR_LABELS[message.quantMeta.calculator] || message.quantMeta.calculator})`}
          </Text>
        ) : null}

        {/* Dòng xác thực đơn sắc siêu mảnh cho Financial Statement Analyzer cục bộ (Ngày 23) */}
        {isAI && !hasBriefingCard && !message.quantMeta?.verified && message.financialMeta?.verified ? (
          <Text
            style={[
              styles.quantVerifiedLine,
              { color: theme.textMuted },
            ]}
            numberOfLines={1}
          >
            ✓ Đã kiểm toán cục bộ • Financial Statement Analyzer
          </Text>
        ) : null}

        {/* Thẻ Ma trận Phản biện Chiến lược Ember Monochrome (Ngày 28 — chỉ hiện khi có redTeamMeta) */}
        {hasRedTeamCard && !hasBriefingCard && message.redTeamMeta ? (
          <RedTeamStrategyCard
            meta={message.redTeamMeta}
            theme={theme}
            compact={compact}
            onTightenKillCriteria={onTightenRedTeamKillCriteria}
            onReverseRedTeam={onReverseRedTeam}
          />
        ) : null}

        {/* Nội dung tin nhắn Rich Markdown (Code Blocks, Data Tables, Math, Headings, Links, Lists) */}
        {messageText && !hasBriefingCard ? (
          <RichMarkdownView
            content={messageText}
            theme={theme}
            defaultTextColor={textColor}
            onOpenUrl={handleOpenUrl}
            compact={compact}
            isUser={!isAI}
            onOpenCodeInLab={onOpenCodeInLab}
            onFixCodeWithJarvis={onFixCodeWithJarvis}
            onAnalyzeCodeComplexity={
              onOpenAlgorithmLab
                ? (language, code) => onOpenAlgorithmLab({ tab: 'bigo', language, code })
                : undefined
            }
            onSaveFormulaLatex={
              isAI && onSaveFormulaToLab
                ? (latex) => {
                    const domain = inferLabDomainFromText(`${latex} ${messageText}`);
                    const extracted = extractSaveableFormulaFromMessage({
                      text: messageText,
                    });
                    onSaveFormulaToLab({
                      domain,
                      title:
                        extracted?.title && extracted.formula === latex
                          ? extracted.title
                          : `Công thức ${LAB_DOMAIN_META[domain].shortLabel}`,
                      formula: latex,
                      formulaKind: 'latex',
                      note: extracted?.note,
                      tags: [LAB_DOMAIN_META[domain].shortLabel.toLowerCase(), 'katex'],
                      sourceLabel: 'Chat',
                    });
                  }
                : undefined
            }
          />
        ) : null}

        {/* Thẻ kiểm chứng sự thật & độ tin cậy nguồn đơn sắc Ember (Ngày 26 — chỉ hiện khi có factVerification) */}
        {isAI && !hasBriefingCard && message.factVerification ? (
          <FactVerificationBadge
            report={message.factVerification}
            theme={theme}
            compact={compact}
            forceExpanded={forceExpandFactCheck}
            onOpenUrl={handleOpenUrl}
            onReverifyLive={
              onReverifyMessage ? () => onReverifyMessage(message.id) : undefined
            }
          />
        ) : null}

        {/* Footer của bong bóng: Nút Sao chép toàn bộ câu trả lời + Dấu thời gian */}
        <View style={styles.bubbleFooter}>
          {isAI && (messageText.length > 120 || hasRichBlock) && (
            <Pressable
              style={({ pressed }) => [
                styles.copyBubbleBtn,
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer', transition: 'all 0.15s ease' } as any),
              ]}
              onPress={handleCopyBubble}
              hitSlop={6}
            >
              <Text
                style={[
                  styles.copyBubbleText,
                  { color: bubbleCopied ? '#10B981' : theme.textMuted },
                  bubbleCopied && { fontWeight: '700' },
                ]}
              >
                {bubbleCopied ? '✓ Đã chép' : '📋 Sao chép'}
              </Text>
            </Pressable>
          )}

          <Text style={[styles.timestamp, { color: timestampColor }]}>
            {formatTime(message.timestamp)}
          </Text>
        </View>
      </View>

      {/* Thẻ kết quả thực thi Pyodide WASM đơn sắc Ember (Ngày 31 — chỉ hiện khi có pyodideResult) */}
      {isAI && message.pyodideResult ? (
        <PyodideResultCard
          result={message.pyodideResult}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onSaveToLab={
            onSaveFormulaToLab
              ? () => {
                  const draft = extractSaveableFormulaFromMessage({
                    text: messageText,
                    pyodideResult: message.pyodideResult,
                  });
                  if (draft) onSaveFormulaToLab(draft);
                }
              : undefined
          }
        />
      ) : null}

      {/* Thẻ kết quả Vật lý & Cơ học SI đơn sắc Ember (Ngày 33 — chỉ hiện khi có physicsMeta) */}
      {isAI && message.physicsMeta ? (
        <PhysicsResultCard
          meta={message.physicsMeta}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
        />
      ) : null}

      {/* Thẻ Đồ thị Vật lý & Hàm số Tương tác SVG đơn sắc Ember (Ngày 34 — chỉ hiện khi có physicsPlotMeta) */}
      {isAI && message.physicsPlotMeta ? (
        <PhysicsPlotCard
          spec={message.physicsPlotMeta}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onOpenStudio={onOpenPlotStudio}
        />
      ) : null}

      {/* Thẻ Phòng Lab Hóa học & PubChem đơn sắc Ember (Ngày 35 — chỉ hiện khi có chemistryResult) */}
      {isAI && message.chemistryResult ? (
        <ChemistryResultCard
          result={message.chemistryResult}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onOpenMoleculeView={onOpenMoleculeView}
          onSaveToLab={
            onSaveFormulaToLab
              ? () => {
                  const draft = extractSaveableFormulaFromMessage({
                    text: messageText,
                    chemistryResult: message.chemistryResult,
                  });
                  if (draft) onSaveFormulaToLab(draft);
                }
              : undefined
          }
        />
      ) : null}

      {/* Thẻ Bảng Tuần Hoàn / Nguyên tố & Phân tử 2D/3D tương tác (Ngày 36 — chỉ hiện khi có moleculeViewMeta) */}
      {isAI && message.moleculeViewMeta ? (
        message.moleculeViewMeta.kind === 'molecule' && message.moleculeViewMeta.moleculeSeed ? (
          <MoleculeViewerCard
            seed={message.moleculeViewMeta.moleculeSeed}
            theme={theme}
            compact={compact}
            isDesktop={isDesktop}
          />
        ) : (
          <ElementDetailCard
            elementZ={message.moleculeViewMeta.elementZ}
            compareZ={message.moleculeViewMeta.compareZ}
            theme={theme}
            compact={compact}
            isDesktop={isDesktop}
          />
        )
      ) : null}

      {/* Thẻ Dẫn chứng PubMed/NCBI/Wikipedia & Công cụ DNA/Hardy-Weinberg (Ngày 37 — chỉ hiện khi có bioRagMeta) */}
      {isAI && message.bioRagMeta ? (
        message.bioRagMeta.mode === 'dna' || message.bioRagMeta.mode === 'hardy_weinberg' ? (
          <BioDnaCard
            mode={message.bioRagMeta.mode}
            dnaSeed={message.bioRagMeta.dnaSeed}
            hwSeed={message.bioRagMeta.hwSeed}
            isClinicalSafetyNote={message.bioRagMeta.isClinicalSafetyNote}
            theme={theme}
            compact={compact}
            isDesktop={isDesktop}
          />
        ) : (
          <BioEvidenceCard
            meta={message.bioRagMeta}
            theme={theme}
            compact={compact}
            isDesktop={isDesktop}
          />
        )
      ) : null}

      {/* Thẻ Điện tử & Tính mạch cục bộ (Ngày 38 — chỉ hiện khi có electronicsResult) */}
      {isAI && message.electronicsResult ? (
        <ElectronicsCalcCard
          result={message.electronicsResult}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onSaveToLab={
            onSaveFormulaToLab
              ? () => {
                  const draft = extractSaveableFormulaFromMessage({
                    text: messageText,
                    electronicsResult: message.electronicsResult,
                  });
                  if (draft) onSaveFormulaToLab(draft);
                }
              : undefined
          }
        />
      ) : null}

      {/* Thẻ Kho Pinout MCU & Sơ đồ Nối dây SVG/Mermaid (Ngày 39 — chỉ hiện khi có mcuSchematicResult) */}
      {isAI && message.mcuSchematicResult ? (
        <McuSchematicCard
          result={message.mcuSchematicResult}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
        />
      ) : null}

      {/* Thẻ Algorithm & Complexity Lab: Big-O HUD / Debug Trace / DS & Flowchart SVG (Ngày 41) */}
      {isAI && message.algorithmLabMeta ? (
        <AlgorithmLabCard
          meta={message.algorithmLabMeta}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onOpenInAlgoLab={onOpenAlgorithmLab}
          onRunInSandbox={onOpenCodeInLab}
          onSaveToLab={
            onSaveFormulaToLab
              ? () => {
                  const draft = extractSaveableFormulaFromMessage({
                    text: messageText,
                    algorithmLabMeta: message.algorithmLabMeta,
                  });
                  if (draft) onSaveFormulaToLab(draft);
                }
              : undefined
          }
        />
      ) : null}

      {/* Thẻ Ngữ cảnh GitHub Repo / Dự án cục bộ (Ngày 42 — chỉ hiện trên lượt đọc repo/codebase) */}
      {isAI && message.repoSummaryCard ? (
        <RepoContextCard
          card={message.repoSummaryCard}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onQuickPrompt={onSendRepoQuickPrompt}
          onOpenRepoModal={onOpenRepoContextModal}
        />
      ) : null}

      {/* Thẻ Bài báo Khoa học ArXiv & Semantic Scholar (Ngày 43 — chỉ hiện khi có paperRagMeta) */}
      {isAI && message.paperRagMeta && message.paperRagMeta.papers.length > 0 ? (
        <PaperEvidenceCard
          meta={message.paperRagMeta}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onExplainPaperDeeply={onExplainPaperDeeply}
          onSaveToLab={
            onSaveFormulaToLab
              ? () => {
                  const draft = extractSaveableFormulaFromMessage({
                    text: messageText,
                    paperRagMeta: message.paperRagMeta,
                  });
                  if (draft) onSaveFormulaToLab(draft);
                }
              : undefined
          }
        />
      ) : null}

      {/* Thẻ Sổ tay Công thức STEM & Ôn Flashcards Ngoại tuyến (Ngày 44 — 0-token) */}
      {isAI && message.labNotebookMeta ? (
        <LabCheatsheetCard
          meta={message.labNotebookMeta}
          theme={theme}
          compact={compact}
          isDesktop={isDesktop}
          onOpenLabNotebookModal={onOpenLabNotebookModal}
          onRateFlashcard={onRateLabFlashcard}
        />
      ) : null}

      {/* Thẻ Vision OCR & Phân loại 6 nhóm đơn sắc thu gọn (Ngày 46 — chỉ hiện khi có visionOcrMeta) */}
      {isAI && message.visionOcrMeta ? (
        <VisionOcrCard
          meta={message.visionOcrMeta}
          theme={theme}
          compact={compact}
          onResendWithOriginalImage={onResendVisionWithImage}
          onPushToLabOrSandbox={onPushVisionToLab}
        />
      ) : null}

      {/* Thẻ Soi Ảnh Chuyên ngành Ember Monochrome (Ngày 47 — chỉ hiện khi có visionInspector) */}
      {isAI && message.visionInspector ? (
        <VisionInspectorCard
          meta={message.visionInspector}
          theme={theme}
          compact={compact}
          onTriggerBridge={onTriggerVisionInspectorBridge}
          onOpenRedTeam={onOpenVisionInspectorRedTeam}
          onOpenPhysicsPlot={onOpenVisionInspectorPhysicsPlot}
          onOpenPhysicsLab={onOpenVisionInspectorPhysicsLab}
        />
      ) : null}

      {/* Thẻ Screen Co-Pilot Capture Ember Monochrome (Ngày 48 — chỉ hiện khi có screenCopilotMeta) */}
      {isAI && message.screenCopilotMeta ? (
        <ScreenCopilotCard
          meta={message.screenCopilotMeta}
          theme={theme}
          compact={compact}
          onRecaptureNextStep={onRecaptureScreenCopilot}
          onSelectQuickPrompt={onQuickPromptScreenCopilot}
        />
      ) : null}

      {/* Thanh thông báo ẩn danh PII siêu mảnh đơn sắc Ember (Ngày 29 — chỉ hiện khi lượt chat có ẩn danh PII) */}
      {message.piiShield && message.piiShield.totalMasked > 0 ? (
        <PiiShieldNotice
          piiShield={message.piiShield}
          theme={theme}
          compact={compact}
          onOpenPrivacyModal={onOpenPrivacyCache}
        />
      ) : null}

      {/* Danh sách các thẻ Nguồn trích dẫn (Source Pills) khi có tra cứu Web */}
      {isAI && message.sources && message.sources.length > 0 && (
        <View style={[styles.sourcesContainer, { maxWidth: isDesktop ? 760 : '90%' }]}>
          <Text style={[styles.sourcesHeader, { color: theme.textMuted }]}>
            Nguồn trích dẫn ({message.sources.length})
          </Text>
          <View style={styles.sourcesList}>
            {message.sources.slice(0, 4).map((src, idx) => {
              const domain = getDomainName(src.url, src.source);
              return (
                <Pressable
                  key={`src-${idx}-${src.url}`}
                  onPress={() => handleOpenUrl(src.url)}
                  style={({ hovered }: any) => [
                    styles.sourcePill,
                    {
                      backgroundColor: theme.mode === 'light' ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.07)',
                      borderColor: theme.mode === 'light' ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.12)',
                    },
                    hovered && {
                      backgroundColor: theme.mode === 'light' ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.14)',
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Globe
                    size={12}
                    color={theme.mode === 'light' ? '#2563eb' : '#60a5fa'}
                    style={{ marginRight: 5 }}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.sourceTitle,
                      { color: theme.mode === 'light' ? '#1e293b' : '#f1f5f9', maxWidth: isDesktop ? 180 : 130 },
                    ]}
                  >
                    {src.title || domain}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.sourceDomain, { color: theme.textMuted }]}
                  >
                    • {domain}
                  </Text>
                  <ExternalLink
                    size={10}
                    color={theme.textMuted}
                    style={{ marginLeft: 4, opacity: 0.7 }}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );

  if (maskThisBubble) {
    return (
      <SensitiveContentMask
        active={true}
        reasonLabel={sensitivityInfo?.primaryReason}
        theme={theme}
      >
        {bubbleElement}
      </SensitiveContentMask>
    );
  }

  return bubbleElement;
};

export const ChatBubble = React.memo(ChatBubbleBase, (prevProps, nextProps) => {
  return (
    prevProps.message.id === nextProps.message.id &&
    prevProps.message.text === nextProps.message.text &&
    prevProps.message.timestamp === nextProps.message.timestamp &&
    prevProps.message.role === nextProps.message.role &&
    prevProps.message.imageUri === nextProps.message.imageUri &&
    prevProps.message.imageBase64 === nextProps.message.imageBase64 &&
    prevProps.message.quotedText === nextProps.message.quotedText &&
    prevProps.message.briefingPayload === nextProps.message.briefingPayload &&
    prevProps.message.chartPayload === nextProps.message.chartPayload &&
    prevProps.message.budgetSummary === nextProps.message.budgetSummary &&
    prevProps.message.quantMeta === nextProps.message.quantMeta &&
    prevProps.message.financialMeta === nextProps.message.financialMeta &&
    prevProps.message.factVerification === nextProps.message.factVerification &&
    prevProps.message.redTeamMeta === nextProps.message.redTeamMeta &&
    prevProps.message.piiShield === nextProps.message.piiShield &&
    prevProps.message.pyodideResult === nextProps.message.pyodideResult &&
    prevProps.message.physicsMeta === nextProps.message.physicsMeta &&
    prevProps.message.physicsPlotMeta === nextProps.message.physicsPlotMeta &&
    prevProps.message.chemistryResult === nextProps.message.chemistryResult &&
    prevProps.message.moleculeViewMeta === nextProps.message.moleculeViewMeta &&
    prevProps.message.bioRagMeta === nextProps.message.bioRagMeta &&
    prevProps.message.electronicsResult === nextProps.message.electronicsResult &&
    prevProps.message.mcuSchematicResult === nextProps.message.mcuSchematicResult &&
    prevProps.message.algorithmLabMeta === nextProps.message.algorithmLabMeta &&
    prevProps.message.repoSummaryCard === nextProps.message.repoSummaryCard &&
    prevProps.message.paperRagMeta === nextProps.message.paperRagMeta &&
    prevProps.message.labNotebookMeta === nextProps.message.labNotebookMeta &&
    prevProps.message.visionOcrMeta === nextProps.message.visionOcrMeta &&
    prevProps.message.visionInspector === nextProps.message.visionInspector &&
    prevProps.message.screenCopilotMeta === nextProps.message.screenCopilotMeta &&
    prevProps.forceExpandFactCheck === nextProps.forceExpandFactCheck &&
    prevProps.isRefreshingBriefing === nextProps.isRefreshingBriefing &&
    prevProps.isUpdatingChart === nextProps.isUpdatingChart &&
    prevProps.paneId === nextProps.paneId &&
    prevProps.isDesktop === nextProps.isDesktop &&
    prevProps.compact === nextProps.compact &&
    prevProps.isSplitMode === nextProps.isSplitMode &&
    prevProps.shouldMaskSensitive === nextProps.shouldMaskSensitive &&
    prevProps.theme?.mode === nextProps.theme?.mode
  );
});

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
    paddingHorizontal: 4,
    width: '100%',
  },
  containerAI: {
    alignItems: 'flex-start',
  },
  containerUser: {
    alignItems: 'flex-end',
  },
  bubble: {
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  bubbleAI: {
    borderTopLeftRadius: 4,
  },
  bubbleUser: {
    borderTopRightRadius: 4,
  },
  quotedSnippetBlock: {
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(255, 255, 255, 0.45)',
    paddingLeft: 8,
    marginBottom: 6,
  },
  quotedSnippetText: {
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255, 255, 255, 0.85)',
    fontStyle: 'italic',
  },
  messageImage: {
    width: 260,
    height: 195,
    borderRadius: 14,
    marginBottom: 8,
  },
  bubbleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 5,
    gap: 8,
  },
  copyBubbleBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  copyBubbleText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  timestamp: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  sourcesContainer: {
    marginTop: 6,
    marginLeft: 4,
  },
  sourcesHeader: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  sourcesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  sourceTitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  sourceDomain: {
    fontSize: 11,
    marginLeft: 3,
  },
  quantVerifiedLine: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.1,
    marginBottom: 6,
  },
});
