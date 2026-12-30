import { ChatMessage, EmotionData, UserMemoryProfile, WebSource, UserMemoryVault, StructuredMemoryVault, ChatSession, QuantMessageMeta, FinancialAnalysisMeta } from '../types/chat';
import {
  maskPiiLocally,
  maskMessagesForApi,
  rehydratePiiReply,
  sanitizeForMemoryStorage,
  normalizePrivacySettings,
  buildPiiShieldDirective,
  buildPiiShieldMeta,
  recordSessionPiiMask,
  type PiiCategory,
  type PiiMaskResult,
  type PiiPrivacySettings,
  type PiiShieldMessageMeta,
} from './piiMaskerService';
import { Notebook } from '../storage/notebookStorage';
import { JarvisIntent, ConversationState } from '../types/jarvis';
import {
  isPlaceholderOrNoiseTitle,
  getVaultFromProfile,
  updateProfileWithVault,
  DEFAULT_USER_MEMORY_VAULT,
} from '../storage/chatStorage';
import {
  migrateAndNormalizeVault,
  mergeMemoryIntoVault,
  buildMemoryContextSlice,
  loadStructuredVault,
  saveStructuredVault,
  loadKnowledgeGraph,
  saveKnowledgeGraph,
  loadLabFormulaVault,
  saveLabFormulaVault,
  recordKnowledgeGraphFromInteraction,
  DEFAULT_STRUCTURED_VAULT,
} from './memoryVaultService';
import {
  parseKnowledgeGraphCommand,
  applyKnowledgeGraphCommand,
  ingestInteractionToGraph,
  buildKnowledgeGraphSlice,
  extractKnowledgeEntities,
  getTopTrackedTickers,
  getTopTrackedTopics,
  scoreNewsRelevanceAgainstGraph,
  type KnowledgeGraphState,
} from './knowledgeGraphService';
import {
  buildSemanticRecallContext,
  searchLocalSemanticRecall,
  hasTemporalRecallCue,
  tokenizeForRecall,
  CONCEPT_KEYWORD_GRAPH,
  RecallChunk,
  RecallSearchResult,
  SemanticRecallOptions,
  SemanticRecallContextOptions,
} from './semanticRecallService';
import {
  performSmartWebSearch,
  shouldTriggerWebSearch,
  resolveTemporalSearchQuery,
  classifyWebIntelTopic,
  resolveReferenceFromHistory,
  matchQuotedTextToSource,
  MatchedQuoteContext,
  WebIntelTopic,
  ReferenceResolution,
} from './webSearchService';
import {
  KeystrokeTelemetry,
  MicroPsychProfile,
  analyzeMicroPsychology,
  PsychState,
} from './microPsychProfiler';

import {
  resolveDualPersona,
  DualPersonaResolution,
  getDomainPlaybook,
  PersonaMode,
  DryWitLevel,
  DOMAIN_PLAYBOOKS,
  ExpertDomain,
  OutputFormatIntent,
  detectOutputFormatIntent,
  getWebFormatDirective,
  isCasualEmotionalChitChat,
} from './personaRouter';
import {
  buildMorningBriefingContextTag,
  isBriefingFollowUpQuestion,
  isMorningBriefingIntent,
} from './morningBriefingService';
import { detectChartCardIntent } from './marketChartService';
import { detectAndParseStudentBudget } from './studentBudgetService';
import {
  selectDynamicFewShot,
  FewShotCluster,
  FewShotExample,
  GOLDEN_FEW_SHOT_EXAMPLES,
  getFewShotBankStats,
  formatFewShotBlock,
  SelectFewShotParams,
} from './fewShotBank';
import {
  buildChronoContext,
  VIETNAMESE_WEEKDAYS,
  CircadianPeriod,
  ChronoGapType,
  ChronoContext,
} from './chronoService';
import {
  ParsedPdfDocument,
  selectRelevantPdfContext,
} from './pdfReaderService';
import {
  SessionDocument,
  DeepUrlDocument,
  extractExplicitUrls,
  detectDeepReaderRouting,
  fetchDeepUrlViaHub,
  saveSessionDocument,
  getSessionDocuments,
  clearSessionDocuments,
  buildDeepReaderPromptSlice,
} from './deepReaderService';
import {
  buildCompactRepoSummaryCard,
  fetchGitHubRepoViaHub,
  getSessionRepoBundle,
  setSessionRepoBundle,
  type CompactRepoSummaryCard,
  type ProjectContextBundle,
} from './repoContextService';
import {
  buildRepoPromptBlock,
  detectRepoContextIntent,
} from './repoContextRouter';
import {
  fetchAcademicPaperDetail,
  searchAcademicPapers,
  type AcademicPaper,
} from './arxivSemanticScholarService';
import {
  analyzePaperRagIntent,
  buildPaperCitationDirectReply,
  buildPaperRagCompactMeta,
  buildPaperRagContextTag,
  isAcademicPaperUrlOrId,
  isExplicitPaperCommand,
  type PaperRagCompactMeta,
  type PaperRagRouteResult,
} from './paperRagRouter';
import {
  analyzeLabNotebookIntent,
  buildLabFlashcardAiContextTag,
  executeZeroTokenLabNotebookRoute,
  type LabNotebookCompactMeta,
  type LabNotebookRouteMatch,
} from './labNotebookRouter';
import {
  runLocalQuantPipeline,
  detectAndParseQuantQuery,
  buildQuantPromptSlice,
  QuantPipelineResult,
} from './quantIntentRouter';
import {
  analyzeFinancialStatement,
  FinancialAnalysisResult,
  FinancialStatementInput,
} from './financialStatementService';
import {
  detectFinancialAnalysisIntent,
  buildFinancialAnalysisContextTag,
  parseFinancialMetricsFromText,
  extractStatementFromPdfDoc,
} from './financialStatementParser';
import { fetchHubEndpoint } from './edgeProxyService';
import { MarketApiResponse, normalizeStockSymbol } from './marketTickerService';
import {
  VerificationScope,
  SourceTrustTier,
  VerificationLevel,
  VerificationBasis,
  VerifiedSourceItem,
  FactVerificationWarning,
  FactVerificationReport,
  RawSourceInput,
  classifyVerificationScope,
  scoreSourceAuthority,
  sanitizeVerifiedSources,
  extractNumericClaims,
  verifyAssistantResponse,
  buildFactVerificationDirective,
  isCleanSourceUrl,
} from './factVerificationService';
import {
  ScienceReferenceProvider,
  ScienceReferenceQueryMatch,
  ScienceReferenceBundle,
  detectScienceReferenceQuery,
  fetchScienceReference,
  parseArxivAtomXml,
} from './scienceReferenceService';
import {
  RedTeamDomain,
  RedTeamTriggerMode,
  CognitiveBiasCode,
  CognitiveBiasFlag,
  RedTeamScenarioRow,
  RedTeamStressTest,
  RedTeamIntentResult,
  RedTeamMessageMeta,
  RedTeamOptions,
  RedTeamEvidenceBundle,
  detectRedTeamIntent,
  detectCognitiveBiases,
  extractCapitalAndLeverage,
  runLocalRedTeamStressTest,
  gatherRedTeamRealEvidence,
  buildRedTeamContextSlice,
  extractRedTeamMessageMeta,
  computeRecoveryNeededPct,
} from './redTeamStrategyService';
import {
  analyzeStemComputeIntent,
  runStemCompute,
  type PyodideMessageResult,
  type StemComputeRunOutput,
} from './stemComputeBridge';
import {
  executePythonInPyodide,
  getPyodideStatus,
} from './pyodideRuntimeService';
import {
  analyzePhysicsIntent,
  type PhysicsIntentMatch,
} from './physicsIntentRouter';
import type { PhysicsMessageMeta } from './physicsMechanicsService';
import {
  buildPlotSpecFromPhysicsSeed,
  sanitizePlotSpecForStorage,
  type PhysicsPlotSpec,
} from './physicsPlotterService';
import {
  analyzePhysicsPlotIntent,
  type PhysicsPlotIntentMatch,
} from './physicsPlotRouter';
import {
  analyzeChemistryIntent,
  runLocalChemistryTask,
  type ChemistryMessageMeta,
} from './chemistryEngineService';
import {
  fetchPubChemCompound,
  buildPubChemMessageBundle,
} from './pubchemService';
import {
  analyzeMoleculeViewIntent,
  type MoleculeViewCompactMeta,
  type MoleculeViewRouteResult,
} from './moleculeViewRouter';
import {
  runBiologyRagQuery,
  type BioRagBundle,
} from './biologyRagService';
import {
  analyzeBiologyIntent,
  buildBioRagCompactMetaFromBundle,
  buildBiologyRagContextTag,
  isExplicitBiologyCommand,
  type BioRagCompactMeta,
  type BiologyRouteResult,
} from './biologyRouter';
import type { ElectronicsCalcResult } from './electronicsCalculatorService';
import {
  isExplicitElectronicsCommand,
  routeElectronicsQuery,
  type ElectronicsRouteDecision,
} from './electronicsRouter';
import type { McuSchematicResult } from './mcuPinoutService';
import {
  isExplicitMcuCommand,
  routeMcuQuery,
  type McuRouteDecision,
} from './mcuRouter';
import {
  isExplicitLiveCodeCommand,
  routeLiveCodeQuery,
  executeLiveCodeRoute,
  type LiveCodeExecutionOutput,
} from './liveCodeRouter';
import {
  ALGORITHM_LAB_EVIDENCE_SOURCE,
  analyzeAlgorithmLabIntent,
  isExplicitAlgorithmLabCommand,
  type AlgorithmLabCompactMeta,
  type AlgorithmLabRouteDecision,
} from './algorithmLabRouter';
import {
  parseSlashOcrCommand,
  runVisionOcrPipeline,
  shouldRunVisionOcrPipeline,
  setOcrRuntimeAdapterForTest as setVisionOcrRuntimeAdapterForTest,
  terminateOcrWorker as terminateVisionOcrWorker,
  type VisionOcrMessageMeta,
  type VisionOcrPipelineResult,
} from './visionOcrRouter';
export { setVisionOcrRuntimeAdapterForTest, terminateVisionOcrWorker };
import type { VisionUserForcedMode } from './visionClassifierService';
import {
  INSPECTOR_MODE_LABELS_VI,
  parseInspectorFindingsFromReply,
  runVisionInspectorPrecheck,
  sanitizeInspectorMetadataForStorage,
  type VisionInspectorMessageMeta,
  type VisionInspectorPrecheck,
} from './visionInspectorService';
import {
  routeVisionInspector,
  type InspectorForcedOption,
  type RouteVisionInspectorResult,
} from './visionInspectorRouter';
import type {
  ScreenCaptureMethod,
  ScreenWorkspaceKind,
} from './screenCopilotService';
import {
  buildScreenCopilotContext,
  sanitizeScreenCopilotMetaForStorage,
  type ScreenCopilotCompactMeta,
  type ScreenCopilotUserSendMode,
} from './screenCopilotRouter';
import { cameraSandboxController } from './cameraSandboxService';
import {
  detectCameraSandboxIntent,
  CAMERA_KILL_LOCAL_REPLY,
  CAMERA_OPEN_LOCAL_REPLY,
} from './cameraSandboxRouter';

export interface VisionInspectorRequestOptions {
  forcedMode?: InspectorForcedOption;
  roiApplied?: boolean;
}

export interface ScreenCopilotRequestOptions {
  workspace: ScreenWorkspaceKind;
  captureMethod: ScreenCaptureMethod;
  windowLabel?: string;
  width?: number;
  height?: number;
  roiApplied?: boolean;
  redactionCount?: number;
  secretAlertMasked?: boolean;
  preferredSendMode?: ScreenCopilotUserSendMode;
  hasChartOrDiagram?: boolean;
  recommendInspectorBridge?: boolean;
  frameDeltaPct?: number;
  preOcrText?: string;
  preOcrConfidence?: number;
}

export type Phase2ContextPriority =
  | 'CRITICAL_LOCAL_COMPUTE'
  | 'PRIMARY_EVIDENCE'
  | 'VERIFICATION_DIRECTIVE'
  | 'PERSONAL_MEMORY';

export interface Phase2ContextBlock {
  id?: string;
  priority?: Phase2ContextPriority;
  content: string;
}

const PHASE2_PRIORITY_RANK: Record<Phase2ContextPriority, number> = {
  CRITICAL_LOCAL_COMPUTE: 1,
  PRIMARY_EVIDENCE: 2,
  VERIFICATION_DIRECTIVE: 3,
  PERSONAL_MEMORY: 4,
};

function inferPhase2BlockPriority(content: string): Phase2ContextPriority {
  const upper = (content || '').toUpperCase();
  if (
    upper.includes('[QUANT_CALC_RESULT') ||
    upper.includes('[QUANT_ENGINE_RESULT') ||
    upper.includes('[FINANCIAL_ANALYSIS_RESULT') ||
    upper.includes('[STUDENT_BUDGET_RESULT') ||
    upper.includes('[STUDENT_BUDGET_CONTEXT') ||
    upper.includes('[RED_TEAM_STRATEGY_CONTEXT') ||
    upper.includes('[PYODIDE_STEM_RESULT') ||
    upper.includes('[PHYSICS_SOLVER_RESULT') ||
    upper.includes('[PHYSICS_PLOT_SPEC') ||
    upper.includes('[CHEM_LAB_RESULT') ||
    upper.includes('[CHEMISTRY_LAB_RESULT') ||
    upper.includes('[MOLECULE_PTABLE_CONTEXT') ||
    upper.includes('[ELECTRONICS_CIRCUIT_RESULT') ||
    upper.includes('[MCU_SCHEMATIC_RESULT') ||
    upper.includes('[ALGORITHM_LAB_RESULT') ||
    upper.includes('[LIVE_SANDBOX_RESULT')
  ) {
    return 'CRITICAL_LOCAL_COMPUTE';
  }
  if (
    upper.includes('[FACT_VERIFICATION') ||
    upper.includes('[FACT_GUARD') ||
    upper.includes('[VERIFY_RULE') ||
    upper.includes('VERIFICATION_DIRECTIVE')
  ) {
    return 'VERIFICATION_DIRECTIVE';
  }
  if (
    upper.includes('[MEMORY_SLICE') ||
    upper.includes('[MEMORY_VAULT') ||
    upper.includes('[KNOWLEDGE_GRAPH_SLICE') ||
    upper.includes('[KNOWLEDGE_GRAPH_FOCUS') ||
    upper.includes('[SEMANTIC_RECALL') ||
    upper.includes('[RECALL_MEMORY')
  ) {
    return 'PERSONAL_MEMORY';
  }
  return 'PRIMARY_EVIDENCE';
}

/**
 * Day 30 Compound Context Budget Cap (pure function, < 1ms):
 * Orders Phase 2 context blocks by strict priority:
 * 1. CRITICAL_LOCAL_COMPUTE (never truncated/corrupted when within budget)
 * 2. PRIMARY_EVIDENCE
 * 3. VERIFICATION_DIRECTIVE (<= 220 chars)
 * 4. PERSONAL_MEMORY (trimmed/omitted first when total approaches maxTotalChars)
 * Guarantees output length <= maxTotalChars (default 4800).
 */
export function composeBoundedPhase2Context(
  blocks: Array<Phase2ContextBlock | string>,
  maxTotalChars: number = 4800
): string {
  const budget = Math.max(400, Math.floor(maxTotalChars || 4800));
  const normalized: Array<{ priority: Phase2ContextPriority; content: string; order: number }> = [];

  (blocks || []).forEach((item, idx) => {
    const rawContent = typeof item === 'string' ? item : item?.content || '';
    const trimmed = rawContent.trim();
    if (!trimmed) return;
    const priority =
      typeof item === 'string'
        ? inferPhase2BlockPriority(trimmed)
        : item.priority || inferPhase2BlockPriority(trimmed);
    normalized.push({ priority, content: trimmed, order: idx });
  });

  if (normalized.length === 0) return '';

  // Sort strictly by priority tier (preserving relative order inside each tier)
  normalized.sort((a, b) => {
    const rankDiff = PHASE2_PRIORITY_RANK[a.priority] - PHASE2_PRIORITY_RANK[b.priority];
    return rankDiff !== 0 ? rankDiff : a.order - b.order;
  });

  const criticalBlocks = normalized.filter((b) => b.priority === 'CRITICAL_LOCAL_COMPUTE');
  const evidenceBlocks = normalized.filter((b) => b.priority === 'PRIMARY_EVIDENCE');
  const verifyBlocks = normalized.filter((b) => b.priority === 'VERIFICATION_DIRECTIVE');
  const memoryBlocks = normalized.filter((b) => b.priority === 'PERSONAL_MEMORY');

  const selected: string[] = [];
  let usedChars = 0;

  const appendText = (text: string): void => {
    const sep = selected.length > 0 ? 2 : 0;
    selected.push(text);
    usedChars += sep + text.length;
  };

  // Tier 1: CRITICAL_LOCAL_COMPUTE — highest priority, never corrupt numbers
  for (const b of criticalBlocks) {
    const sep = selected.length > 0 ? 2 : 0;
    if (usedChars + sep + b.content.length <= budget) {
      appendText(b.content);
    } else {
      const avail = budget - usedChars - sep;
      if (avail > 80) {
        appendText(`${b.content.slice(0, avail - 3).trim()}...`);
      }
    }
  }

  // Reserve small space for Tier 3 VERIFICATION_DIRECTIVE (<= 220 chars per directive) if present
  const verifyPrepared = verifyBlocks.map((b) =>
    b.content.length > 220 ? `${b.content.slice(0, 217).trim()}...` : b.content
  );
  const verifyReserve = verifyPrepared.reduce((acc, s) => acc + s.length + 2, 0);

  // Tier 2: PRIMARY_EVIDENCE — uses remaining budget (keeping verifyReserve safe if space permits)
  const evidenceCap =
    usedChars + verifyReserve < budget ? budget - verifyReserve : budget;

  for (const b of evidenceBlocks) {
    const sep = selected.length > 0 ? 2 : 0;
    const avail = evidenceCap - usedChars - sep;
    if (avail <= 40) break;
    if (b.content.length <= avail) {
      appendText(b.content);
    } else {
      appendText(`${b.content.slice(0, avail - 3).trim()}...`);
    }
  }

  // Tier 3: VERIFICATION_DIRECTIVE (<= 220 chars)
  for (const vText of verifyPrepared) {
    const sep = selected.length > 0 ? 2 : 0;
    const avail = budget - usedChars - sep;
    if (avail <= 24) break;
    if (vText.length <= avail) {
      appendText(vText);
    } else {
      appendText(`${vText.slice(0, avail - 3).trim()}...`);
    }
  }

  // Tier 4: PERSONAL_MEMORY — trimmed/omitted first when total approaches budget
  for (const b of memoryBlocks) {
    const sep = selected.length > 0 ? 2 : 0;
    const avail = budget - usedChars - sep;
    if (avail < 60) break;
    if (b.content.length <= avail) {
      appendText(b.content);
    } else {
      appendText(`${b.content.slice(0, avail - 3).trim()}...`);
    }
  }

  const combined = selected.join('\n\n');
  return combined.length <= budget ? combined : combined.slice(0, budget);
}

/**
 * Day 45 Alias: Generalized Compound Context Budget Cap across Phase 2 + Phase 3 (<= 4800 chars).
 */
export const composeBoundedSystemContext = composeBoundedPhase2Context;

export type CrossPhasePrimaryRoute =
  | 'FAST_COMPANION_PSYCH'
  | 'LAB_NOTEBOOK'
  | 'PAPER_RAG'
  | 'GITHUB_REPO'
  | 'ALGORITHM_LAB'
  | 'LIVE_CODE_SANDBOX'
  | 'MCU_PINOUT'
  | 'ELECTRONICS_CALC'
  | 'BIOLOGY_LAB'
  | 'MOLECULE_PTABLE'
  | 'CHEMISTRY_LAB'
  | 'PHYSICS_PLOT'
  | 'PHYSICS_SOLVER'
  | 'PYODIDE_STEM'
  | 'DEEP_URL_READER'
  | 'KNOWLEDGE_GRAPH_CMD'
  | 'STUDENT_BUDGET'
  | 'MORNING_BRIEFING'
  | 'INTERACTIVE_CHART'
  | 'QUANT_CALCULATOR'
  | 'FINANCIAL_ANALYZER'
  | 'RED_TEAM_STRATEGY'
  | 'CONCEPT_OR_GENERAL';

export interface CrossPhaseRouteResolution {
  route: CrossPhasePrimaryRoute;
  tier: 'TIER_0_PSYCH' | 'TIER_1_SLASH' | 'TIER_2_URL' | 'TIER_3_NATURAL';
  phase: 'PHASE_1' | 'PHASE_2' | 'PHASE_3';
  intentMode: ReflexDirective['intentMode'];
  psychState: PsychState;
  bypassedFinanceAndStem: boolean;
}

/**
 * Day 45 Zero-Collision Cross-Phase Routing Matrix (Phase 1 -> Phase 2 -> Phase 3, < 2ms, 0-token):
 * Tier 0: Psychological protection & fast companion reflex (STOP_SIGNAL / PING / MASKED_SADNESS / Casual).
 * Tier 1: Explicit slash commands (exact prefix match, 0 ambiguity).
 * Tier 2: Specialized URLs (GitHub Repo -> ArXiv/S2 Paper -> Deep URL Reader).
 * Tier 3: Natural language strictly separating Finance (Phase 2) vs 6 STEM Domains (Phase 3).
 */
export function resolveCrossPhasePrimaryRoute(userText: string): CrossPhaseRouteResolution {
  const cleanText = (userText || '').trim();
  const directive = buildLocalReflexDirective(cleanText, [], false);
  const psychState = directive.psych?.psychState || 'NEUTRAL_CASUAL';
  const hasExplicitSlash = /^\/[a-z0-9_-]+/i.test(cleanText);

  // TIER 0: Psychological protection & fast companion reflex (bypass 100% Finance & 6 STEM domains)
  if (
    !hasExplicitSlash &&
    (directive.intentMode === 'STOP_SIGNAL' ||
      directive.intentMode === 'PING' ||
      psychState === 'MASKED_SADNESS' ||
      isCasualEmotionalChitChat(cleanText))
  ) {
    return {
      route: 'FAST_COMPANION_PSYCH',
      tier: 'TIER_0_PSYCH',
      phase: 'PHASE_1',
      intentMode: directive.intentMode,
      psychState,
      bypassedFinanceAndStem: true,
    };
  }

  // TIER 1: Explicit Slash Commands (exact prefix priority)
  if (hasExplicitSlash) {
    if (/^\/(?:cheatsheet|formula|saveformula|flashcards?|quizme)(?:\s|$)/i.test(cleanText)) {
      return { route: 'LAB_NOTEBOOK', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:paper|arxiv|s2|scholar|cite)(?:\s|$)/i.test(cleanText)) {
      return { route: 'PAPER_RAG', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/repo(?:\s|$)/i.test(cleanText)) {
      return { route: 'GITHUB_REPO', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:algo|bigo|trace|flow|ds)(?:\s|$)/i.test(cleanText)) {
      return { route: 'ALGORITHM_LAB', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:run|js|sandbox)(?:\s|$)/i.test(cleanText)) {
      return { route: 'LIVE_CODE_SANDBOX', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:pinout|mcu|wire|wiring|noiday|schematic|block)(?:\s|$)/i.test(cleanText)) {
      return { route: 'MCU_PINOUT', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:ohm|resistor|filter|divider|phanap|rc|rlc|led|vachmau|cap|tu|circuit|electronics)(?:\s|$)/i.test(cleanText)) {
      return { route: 'ELECTRONICS_CALC', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:pubmed|ncbi|gene|bio|dna|rna)(?:\s|$)/i.test(cleanText)) {
      return { route: 'BIOLOGY_LAB', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:ptable|mol|molecule|element|smiles)(?:\s|$)/i.test(cleanText)) {
      return { route: 'MOLECULE_PTABLE', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:chem|balance|canbang|pubchem)(?:\s|$)/i.test(cleanText)) {
      return { route: 'CHEMISTRY_LAB', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:plot|graph)(?:\s|$)/i.test(cleanText)) {
      return { route: 'PHYSICS_PLOT', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:physics|phys|mech|unit)(?:\s|$)/i.test(cleanText)) {
      return { route: 'PHYSICS_SOLVER', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/(?:py|sympy|solve)(?:\s|$)/i.test(cleanText)) {
      return { route: 'PYODIDE_STEM', tier: 'TIER_1_SLASH', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
    if (/^\/redteam(?:\s|$)/i.test(cleanText)) {
      return { route: 'RED_TEAM_STRATEGY', tier: 'TIER_1_SLASH', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
    }
  }

  // TIER 2: Specialized URL Detection
  const repoDecision = detectRepoContextIntent(cleanText, { attachedRepo: null, sessionRepo: null });
  if (repoDecision.matched && repoDecision.route === 'GITHUB_REPO_READER') {
    return { route: 'GITHUB_REPO', tier: 'TIER_2_URL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  if (/https?:\/\/(?:(?:www\.|export\.)?arxiv\.org\/|(?:www\.)?semanticscholar\.org\/paper\/)/i.test(cleanText)) {
    return { route: 'PAPER_RAG', tier: 'TIER_2_URL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  if (/https?:\/\/[^\s]+/i.test(cleanText)) {
    return { route: 'DEEP_URL_READER', tier: 'TIER_2_URL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }

  // TIER 3: Natural Language — Strict Separation between Finance (Phase 2) & 6 STEM Domains (Phase 3)
  if (parseKnowledgeGraphCommand(cleanText)) {
    return { route: 'KNOWLEDGE_GRAPH_CMD', tier: 'TIER_3_NATURAL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  if (detectAndParseStudentBudget(cleanText)) {
    return { route: 'STUDENT_BUDGET', tier: 'TIER_3_NATURAL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  if (isMorningBriefingIntent(cleanText)) {
    return { route: 'MORNING_BRIEFING', tier: 'TIER_3_NATURAL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  if (detectChartCardIntent(cleanText)) {
    return { route: 'INTERACTIVE_CHART', tier: 'TIER_3_NATURAL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  if (detectAndParseQuantQuery(cleanText)) {
    return { route: 'QUANT_CALCULATOR', tier: 'TIER_3_NATURAL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  if (detectFinancialAnalysisIntent({ userText: cleanText, attachedPdfDoc: null, hasSessionPdf: false }).shouldAnalyze) {
    return { route: 'FINANCIAL_ANALYZER', tier: 'TIER_3_NATURAL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }

  // Phase 3 STEM Natural Language Routers (checked in strict non-overlapping priority)
  const labMatch = analyzeLabNotebookIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (labMatch) {
    return { route: 'LAB_NOTEBOOK', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const paperMatch = analyzePaperRagIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (paperMatch) {
    return { route: 'PAPER_RAG', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const algoMatch = analyzeAlgorithmLabIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (algoMatch && algoMatch.shouldHandle) {
    return { route: 'ALGORITHM_LAB', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const mcuMatch = routeMcuQuery(cleanText, { intentMode: directive.intentMode, psychState });
  if (mcuMatch && mcuMatch.shouldRun) {
    return { route: 'MCU_PINOUT', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const elecMatch = routeElectronicsQuery(cleanText, { intentMode: directive.intentMode, psychState });
  if (elecMatch && elecMatch.shouldRun) {
    return { route: 'ELECTRONICS_CALC', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const bioMatch = analyzeBiologyIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (bioMatch) {
    return { route: 'BIOLOGY_LAB', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const molMatch = analyzeMoleculeViewIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (molMatch && molMatch.matched) {
    return { route: 'MOLECULE_PTABLE', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const chemMatch = analyzeChemistryIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (chemMatch && chemMatch.shouldRun) {
    return { route: 'CHEMISTRY_LAB', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const plotMatch = analyzePhysicsPlotIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (plotMatch) {
    return { route: 'PHYSICS_PLOT', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const physMatch = analyzePhysicsIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (physMatch) {
    return { route: 'PHYSICS_SOLVER', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }
  const pyMatch = analyzeStemComputeIntent(cleanText, { intentMode: directive.intentMode, psychState });
  if (pyMatch && pyMatch.shouldRun) {
    return { route: 'PYODIDE_STEM', tier: 'TIER_3_NATURAL', phase: 'PHASE_3', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }

  // Phase 2 Red-Team Strategy NL (checked after dedicated STEM/Finance tools)
  if (
    detectRedTeamIntent(cleanText, {
      psychMode: directive.intentMode,
      hasMaskedSadness: false,
      isBudgetEntry: false,
      isPureQuantCalc: false,
    }).shouldActivate
  ) {
    return { route: 'RED_TEAM_STRATEGY', tier: 'TIER_3_NATURAL', phase: 'PHASE_2', intentMode: 'EXPERT_JARVIS', psychState, bypassedFinanceAndStem: false };
  }

  return {
    route: 'CONCEPT_OR_GENERAL',
    tier: 'TIER_3_NATURAL',
    phase: 'PHASE_1',
    intentMode: directive.intentMode,
    psychState,
    bypassedFinanceAndStem: false,
  };
}

export type Phase2PrimaryRoute =
  | 'FAST_COMPANION_PSYCH'
  | 'KNOWLEDGE_GRAPH_CMD'
  | 'STUDENT_BUDGET'
  | 'MORNING_BRIEFING'
  | 'INTERACTIVE_CHART'
  | 'QUANT_CALCULATOR'
  | 'FINANCIAL_ANALYZER'
  | 'RED_TEAM_STRATEGY'
  | 'CONCEPT_OR_GENERAL';

export interface Phase2RouteAuditResult {
  route: Phase2PrimaryRoute;
  intentMode: ReflexDirective['intentMode'];
  psychState: PsychState;
  verificationScope: VerificationScope;
  triggers: {
    fastPsychBypass: boolean;
    knowledgeGraphCmd: boolean;
    studentBudget: boolean;
    morningBriefing: boolean;
    interactiveChart: boolean;
    quantCalculator: boolean;
    financialAnalyzer: boolean;
    redTeamStrategy: boolean;
  };
}

/**
 * Day 30 Zero-Collision Routing Audit Matrix (< 2ms, 0-token):
 * Deterministic precedence order across all Phase 1 & Phase 2 modules.
 */
export function resolvePhase2PrimaryRoute(userText: string): Phase2RouteAuditResult {
  const cleanText = (userText || '').trim();
  const directive = buildLocalReflexDirective(cleanText, [], false);
  const psychState = directive.psych?.psychState || 'NEUTRAL_CASUAL';

  const fastPsychBypass =
    directive.intentMode === 'STOP_SIGNAL' ||
    directive.intentMode === 'PING' ||
    psychState === 'MASKED_SADNESS' ||
    isCasualEmotionalChitChat(cleanText);

  if (fastPsychBypass) {
    const verificationScope = classifyVerificationScope({
      userMessage: cleanText,
      personaMode: 'COMPANION_MIRROR',
      expertDomain: 'GENERAL',
      intentMode: directive.intentMode,
      hasLocalFinanceEngine: false,
      hasLiveMarketData: false,
      hasPdfContext: false,
      hasWebResearch: false,
      hasScienceContext: false,
    });
    return {
      route: 'FAST_COMPANION_PSYCH',
      intentMode: directive.intentMode,
      psychState,
      verificationScope: psychState === 'MASKED_SADNESS' ? 'SKIP' : verificationScope,
      triggers: {
        fastPsychBypass: true,
        knowledgeGraphCmd: false,
        studentBudget: false,
        morningBriefing: false,
        interactiveChart: false,
        quantCalculator: false,
        financialAnalyzer: false,
        redTeamStrategy: false,
      },
    };
  }

  const kgCmd = Boolean(parseKnowledgeGraphCommand(cleanText));
  const budgetMatch = !kgCmd && Boolean(detectAndParseStudentBudget(cleanText));
  const briefingMatch = !kgCmd && !budgetMatch && isMorningBriefingIntent(cleanText);
  const chartMatch = !kgCmd && !budgetMatch && !briefingMatch && Boolean(detectChartCardIntent(cleanText));
  const quantMatch =
    !kgCmd &&
    !budgetMatch &&
    !briefingMatch &&
    !chartMatch &&
    Boolean(detectAndParseQuantQuery(cleanText));
  const finMatch =
    !kgCmd &&
    !budgetMatch &&
    !briefingMatch &&
    !chartMatch &&
    !quantMatch &&
    detectFinancialAnalysisIntent({ userText: cleanText, attachedPdfDoc: null, hasSessionPdf: false }).shouldAnalyze;
  const redTeamMatch =
    !kgCmd &&
    !budgetMatch &&
    !briefingMatch &&
    !chartMatch &&
    !quantMatch &&
    !finMatch &&
    detectRedTeamIntent(cleanText, {
      psychMode: directive.intentMode,
      hasMaskedSadness: false,
      isBudgetEntry: budgetMatch,
      isPureQuantCalc: quantMatch,
    }).shouldActivate;

  let route: Phase2PrimaryRoute = 'CONCEPT_OR_GENERAL';
  if (kgCmd) route = 'KNOWLEDGE_GRAPH_CMD';
  else if (budgetMatch) route = 'STUDENT_BUDGET';
  else if (briefingMatch) route = 'MORNING_BRIEFING';
  else if (chartMatch) route = 'INTERACTIVE_CHART';
  else if (quantMatch) route = 'QUANT_CALCULATOR';
  else if (finMatch) route = 'FINANCIAL_ANALYZER';
  else if (redTeamMatch) route = 'RED_TEAM_STRATEGY';

  const hasLocalFinanceEngine = quantMatch || finMatch || chartMatch || budgetMatch || redTeamMatch;
  const verificationScope = classifyVerificationScope({
    userMessage: cleanText,
    personaMode: hasLocalFinanceEngine ? 'JARVIS_LAB' : directive.dualPersona?.persona || 'COMPANION_MIRROR',
    expertDomain: hasLocalFinanceEngine ? 'FINANCE_QUANT' : directive.domain,
    intentMode: hasLocalFinanceEngine ? 'EXPERT_JARVIS' : directive.intentMode,
    hasLocalFinanceEngine,
    hasLiveMarketData: false,
    hasPdfContext: false,
    hasWebResearch: false,
    hasScienceContext: false,
  });

  return {
    route,
    intentMode: directive.intentMode,
    psychState,
    verificationScope,
    triggers: {
      fastPsychBypass: false,
      knowledgeGraphCmd: kgCmd,
      studentBudget: budgetMatch,
      morningBriefing: briefingMatch,
      interactiveChart: chartMatch,
      quantCalculator: quantMatch,
      financialAnalyzer: finMatch,
      redTeamStrategy: redTeamMatch,
    },
  };
}

export {
  isPlaceholderOrNoiseTitle,
  getVaultFromProfile,
  mergeMemoryIntoVault,
  updateProfileWithVault,
  migrateAndNormalizeVault,
  buildMemoryContextSlice,
  loadStructuredVault,
  saveStructuredVault,
  loadKnowledgeGraph,
  saveKnowledgeGraph,
  recordKnowledgeGraphFromInteraction,
  parseKnowledgeGraphCommand,
  applyKnowledgeGraphCommand,
  ingestInteractionToGraph,
  buildKnowledgeGraphSlice,
  extractKnowledgeEntities,
  getTopTrackedTickers,
  getTopTrackedTopics,
  scoreNewsRelevanceAgainstGraph,
  StructuredMemoryVault,
  DEFAULT_STRUCTURED_VAULT,
  KeystrokeTelemetry,
  MicroPsychProfile,
  analyzeMicroPsychology,
  resolveDualPersona,
  DualPersonaResolution,
  getDomainPlaybook,
  PersonaMode,
  DryWitLevel,
  DOMAIN_PLAYBOOKS,
  ExpertDomain,
  isCasualEmotionalChitChat,
  WebIntelTopic,
  ReferenceResolution,
  MatchedQuoteContext,
  classifyWebIntelTopic,
  resolveReferenceFromHistory,
  matchQuotedTextToSource,
  shouldTriggerWebSearch,
  performSmartWebSearch,
  resolveTemporalSearchQuery,
  OutputFormatIntent,
  detectOutputFormatIntent,
  getWebFormatDirective,
  buildSemanticRecallContext,
  searchLocalSemanticRecall,
  hasTemporalRecallCue,
  tokenizeForRecall,
  CONCEPT_KEYWORD_GRAPH,
  selectDynamicFewShot,
  FewShotCluster,
  FewShotExample,
  GOLDEN_FEW_SHOT_EXAMPLES,
  getFewShotBankStats,
  formatFewShotBlock,
  SelectFewShotParams,
  buildChronoContext,
  VIETNAMESE_WEEKDAYS,
  CircadianPeriod,
  ChronoGapType,
  ChronoContext,
  ParsedPdfDocument,
  selectRelevantPdfContext,
  SessionDocument,
  DeepUrlDocument,
  extractExplicitUrls,
  detectDeepReaderRouting,
  fetchDeepUrlViaHub,
  saveSessionDocument,
  getSessionDocuments,
  clearSessionDocuments,
  runLocalQuantPipeline,
  detectAndParseQuantQuery,
  buildQuantPromptSlice,
  buildDeepReaderPromptSlice,
  analyzeFinancialStatement,
  detectFinancialAnalysisIntent,
  buildFinancialAnalysisContextTag,
  parseFinancialMetricsFromText,
  extractStatementFromPdfDoc,
  VerificationScope,
  SourceTrustTier,
  VerificationLevel,
  VerificationBasis,
  VerifiedSourceItem,
  FactVerificationWarning,
  FactVerificationReport,
  classifyVerificationScope,
  scoreSourceAuthority,
  sanitizeVerifiedSources,
  extractNumericClaims,
  verifyAssistantResponse,
  buildFactVerificationDirective,
  isCleanSourceUrl,
  ScienceReferenceProvider,
  ScienceReferenceQueryMatch,
  ScienceReferenceBundle,
  detectScienceReferenceQuery,
  fetchScienceReference,
  parseArxivAtomXml,
  detectRedTeamIntent,
  detectCognitiveBiases,
  extractCapitalAndLeverage,
  runLocalRedTeamStressTest,
  gatherRedTeamRealEvidence,
  buildRedTeamContextSlice,
  extractRedTeamMessageMeta,
  computeRecoveryNeededPct,
};
import { recordApiUsage, setOpenAICircuitBreakerState } from './quotaShield';

// Cấu hình OpenAI API (Bộ não chính siêu tốc gpt-4o-mini)
const OPENAI_API_KEY = process.env.EXPO_PUBLIC_OPENAI_API_KEY || '';
// Biến trạng thái ngắt mạch (Silent Circuit Breaker): Nếu key OpenAI hết hạn/hết credit trong phiên thì chuyển hẳn sang Gemini
let isOpenAIUnavailable = false;
let lastOpenAI429At: number | null = null;
const OPENAI_429_COOLDOWN_MS = 10 * 60 * 1000; // 10 phút tự động reset 429 rate limit

// CỔNG ĐIỀU PHỐI ĐỒNG THỜI (CONCURRENCY GATE): Tối đa 2 request AI song song
// Tránh 4 tab Split Screen bắn cùng lúc làm quá tải RPM/TPM của OpenAI/Gemini
export const MAX_CONCURRENT_AI_REQUESTS = 2;
let activeAIRequestsCount = 0;
const aiRequestQueue: Array<() => void> = [];

export async function acquireAISlot(): Promise<void> {
  if (activeAIRequestsCount < MAX_CONCURRENT_AI_REQUESTS) {
    activeAIRequestsCount++;
    return;
  }
  return new Promise<void>((resolve) => {
    aiRequestQueue.push(resolve);
  });
}

export function releaseAISlot(): void {
  activeAIRequestsCount = Math.max(0, activeAIRequestsCount - 1);
  if (aiRequestQueue.length > 0 && activeAIRequestsCount < MAX_CONCURRENT_AI_REQUESTS) {
    activeAIRequestsCount++;
    const nextResolve = aiRequestQueue.shift();
    if (nextResolve) {
      // Jitter 150ms - 300ms chống chọi burst thundering herd
      const jitterMs = 150 + Math.floor(Math.random() * 150);
      setTimeout(() => {
        nextResolve();
      }, jitterMs);
    }
  }
}

export function getActiveAIRequestsCount(): number {
  return activeAIRequestsCount;
}

export function getAIQueueLength(): number {
  return aiRequestQueue.length;
}

// Trạng thái theo dõi chu kỳ nghỉ/thức (Wake / Idle tracking)
let lastActivityAt: number = Date.now();
let needsFreshConnection: boolean = false;

export function notifyAppActive(): void {
  const now = Date.now();
  const idleMs = now - lastActivityAt;
  lastActivityAt = now;
  if (idleMs > 90_000) {
    needsFreshConnection = true;
  }
  // Tự động kiểm tra reset rate-limit 429 nếu đã qua 10 phút
  if (isOpenAIUnavailable && lastOpenAI429At && now - lastOpenAI429At > OPENAI_429_COOLDOWN_MS) {
    isOpenAIUnavailable = false;
    lastOpenAI429At = null;
    setOpenAICircuitBreakerState(false).catch(() => {});
    console.info('[AI Router]: Đã hết thời gian cooldown 429 của OpenAI, tự động kích hoạt lại kết nối.');
  }
}

export function setNeedsFreshConnection(val: boolean = true): void {
  needsFreshConnection = val;
}

export function getNeedsFreshConnection(): boolean {
  return needsFreshConnection;
}

// Khởi tạo listener trên Web/WebView để phát hiện wake-up
if (typeof window !== 'undefined') {
  try {
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        notifyAppActive();
        needsFreshConnection = true;
      }
    });
    window.addEventListener('focus', () => {
      notifyAppActive();
    });
    window.addEventListener('online', () => {
      notifyAppActive();
      needsFreshConnection = true;
    });
  } catch (_) {}
}

export class UserAbortError extends Error {
  constructor(message: string = 'User cancelled request') {
    super(message);
    this.name = 'UserAbortError';
  }
}

/**
 * Helper fetch bảo vệ chống stale TCP keep-alive socket sau khi nghỉ/ngủ (macOS WebView / Web)
 * - Tự động nới +5000ms timeout khi vừa tỉnh dậy (needsFreshConnection)
 * - Tự động thử lại âm thầm đúng 1 lần sau 350ms với AbortController mới tinh nếu gặp lỗi mạng/socket chết
 * - Tôn trọng externalSignal (AbortSignal từ người dùng bấm nút Dừng / nhấn Esc)
 */
export async function fetchWithWakeRetry(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response> {
  notifyAppActive();

  if (externalSignal?.aborted) {
    throw new UserAbortError();
  }

  const isFresh = needsFreshConnection;
  const effectiveTimeout = isFresh ? timeoutMs + 5000 : timeoutMs;

  const isNetworkOrTimeoutError = (err: any): boolean => {
    if (!err) return false;
    if (err instanceof UserAbortError || err?.name === 'UserAbortError' || externalSignal?.aborted) {
      return false;
    }
    const name = err.name || '';
    const msg = String(err.message || err).toLowerCase();
    return (
      name === 'AbortError' ||
      err.code === 20 ||
      msg.includes('abort') ||
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('load failed') ||
      msg.includes('network request failed') ||
      msg.includes('timeout') ||
      err instanceof TypeError
    );
  };

  const doFetch = async (currentTimeout: number): Promise<Response> => {
    if (externalSignal?.aborted) {
      throw new UserAbortError();
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), currentTimeout);

    const onExternalAbort = () => {
      controller.abort();
    };

    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const mergedHeaders = {
        ...(options.headers || {}),
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      };

      const res = await fetch(url, {
        ...options,
        headers: mergedHeaders,
        cache: 'no-store',
        keepalive: false,
        signal: controller.signal,
      });
      return res;
    } catch (fetchErr: any) {
      if (externalSignal?.aborted) {
        throw new UserAbortError();
      }
      throw fetchErr;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  };

  try {
    const res = await doFetch(effectiveTimeout);
    if (res.ok) {
      needsFreshConnection = false;
      lastActivityAt = Date.now();
    }
    return res;
  } catch (err: any) {
    if (err instanceof UserAbortError || err?.name === 'UserAbortError' || externalSignal?.aborted) {
      throw new UserAbortError();
    }
    if (isNetworkOrTimeoutError(err)) {
      console.warn(`[fetchWithWakeRetry] Lần gọi 1 gặp lỗi mạng/timeout (${err.message || err}), đang tự động thử lại êm sau 350ms...`);
      await new Promise((r) => setTimeout(r, 350));
      if (externalSignal?.aborted) {
        throw new UserAbortError();
      }
      const retryTimeout = effectiveTimeout;
      const retryRes = await doFetch(retryTimeout);
      if (retryRes.ok) {
        needsFreshConnection = false;
        lastActivityAt = Date.now();
      }
      return retryRes;
    }
    throw err;
  }
}

export function getOpenAICircuitBreakerStatus(): boolean {
  return isOpenAIUnavailable;
}

export function resetOpenAICircuitBreaker(): void {
  isOpenAIUnavailable = false;
  lastOpenAI429At = null;
  setOpenAICircuitBreakerState(false).catch(() => {});
}

// Cấu hình Gemini API Keys (Chuỗi dự phòng ngầm miễn phí xoay vòng)
const PRIMARY_GEMINI_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
const BACKUP_GEMINI_KEYS: string[] = [
  process.env.EXPO_PUBLIC_GEMINI_KEY_BACKUP_1 || '',
  process.env.EXPO_PUBLIC_GEMINI_KEY_BACKUP_2 || '',
].filter((k) => k.length > 5);

const ALL_GEMINI_KEYS = [PRIMARY_GEMINI_KEY, ...BACKUP_GEMINI_KEYS].filter((k) => k.length > 5);

/**
 * 1. KHAI BÁO DANH SÁCH MODEL XOAY VÒNG MIỄN PHÍ TRÊN GOOGLE GENERATIVE LANGUAGE API (v1beta)
 * Đảm bảo chỉ dùng các model chính thức, hợp lệ và đang hoạt động 100% (HTTP 200),
 * loại bỏ hoàn toàn các model đã bị Google deprecate trả về 404:
 * - gemini-3.8-flash, gemini-3.5-flash, gemini-3.5-flash-lite, gemini-flash-lite-latest, gemini-flash-latest
 */
export const FREE_MODEL_CHAIN: string[] = [
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
];

/**
 * Chuỗi ưu tiên Model Flash thông minh nhất dành riêng cho STEM (Vật lý/Hóa/Điện tử/Code) & Vision Lab
 * Ưu tiên các model Flash mạnh nhất trước rồi mới rơi xuống Flash-Lite
 */
export const SMART_FLASH_MODEL_CHAIN: string[] = [
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
];

/**
 * Chuỗi xoay vòng Model hỗ trợ Đa phương thức (Multimodal Vision):
 * Tuyệt đối không chứa các model chỉ nhận text thuần (như Gemma cũ).
 */
export const VISION_MODEL_CHAIN: string[] = [
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
];

// Timeout 8.5 giây cho mỗi lần gọi để chống treo vô định
const TIMEOUT_MS = 8500;

export interface AIResponsePayload {
  replies: string[];
  session_title?: string;
  sessionTitle?: string;
  should_update_title?: boolean;
  shouldUpdateTitle?: boolean;
  conversation_state?: ConversationState | string;
  conversationState?: string;
  memory_note?: string;
  memoryNote?: string;
  jarvis_intent?: JarvisIntent;
  sources?: WebSource[];
  searchQuery?: string;
  isWebSearched?: boolean;
  isCancelled?: boolean;
  quantMeta?: QuantMessageMeta;
  financialMeta?: FinancialAnalysisMeta;
  factVerification?: FactVerificationReport;
  redTeamMeta?: RedTeamMessageMeta;
  piiShield?: PiiShieldMessageMeta;
  pyodideResult?: PyodideMessageResult;
  physicsMeta?: PhysicsMessageMeta;
  physicsPlotMeta?: PhysicsPlotSpec;
  chemistryResult?: ChemistryMessageMeta;
  moleculeViewMeta?: MoleculeViewCompactMeta;
  bioRagMeta?: BioRagCompactMeta;
  electronicsResult?: ElectronicsCalcResult;
  mcuSchematicResult?: McuSchematicResult;
  algorithmLabMeta?: AlgorithmLabCompactMeta;
  repoSummaryCard?: CompactRepoSummaryCard;
  paperRagMeta?: PaperRagCompactMeta;
  labNotebookMeta?: LabNotebookCompactMeta;
  visionOcrMeta?: VisionOcrMessageMeta;
  visionInspector?: VisionInspectorMessageMeta;
  screenCopilotMeta?: ScreenCopilotCompactMeta;
  openCameraSandboxModal?: boolean;
  // Các trường tương thích ngược nếu module cũ có tham chiếu
  reply?: string;
  emotion?: EmotionData;
  memeId?: string;
  suggestedReplies?: string[];
  memoryUpdate?: Partial<UserMemoryProfile>;
}

export interface UserStyleAnalysis {
  isCapitalized: boolean;
  hasShorthand: boolean;
  wordCount: number;
  detectedShorthands: string[];
  detectedPronoun: string;
  isClosingSignal: boolean;
  styleHint: string;
}

/**
 * Cầu nối Ngữ cảnh Lượt Đầu Tiên (First-Turn Proactive Bridge — Day 14):
 * Chỉ tiêm thẻ [PROACTIVE_GREETING: ...] khi:
 * - history.length === 0 (lượt đầu của phiên mới; xử lý an toàn trường hợp recentChats vừa append userMsg hiện tại)
 * - intentMode !== 'STOP_SIGNAL' và intentMode !== 'PING'
 * - proactiveContextTag không rỗng (cắt an toàn <= 180 ký tự)
 */
export function buildProactiveBridgeTag(params: {
  proactiveContextTag?: string;
  history?: ChatMessage[];
  userText?: string;
  intentMode?: string;
}): string {
  const { proactiveContextTag, history = [], userText = '', intentMode } = params;
  if (!proactiveContextTag || !proactiveContextTag.trim()) return '';
  if (intentMode === 'STOP_SIGNAL' || intentMode === 'PING') return '';

  // Xác định lịch sử trước lượt hiện tại
  let priorHistory = Array.isArray(history) ? [...history] : [];
  if (priorHistory.length === 1) {
    const onlyMsg = priorHistory[0];
    const isUser = onlyMsg && (onlyMsg.role === 'user' || onlyMsg.sender === 'user');
    if (isUser && userText.trim() && (onlyMsg.text || '').trim() === userText.trim()) {
      priorHistory = [];
    }
  }

  if (priorHistory.length > 0) return '';

  const cleanTag = proactiveContextTag.replace(/\s+/g, ' ').trim().slice(0, 180);
  if (!cleanTag) return '';
  return `[PROACTIVE_GREETING: ${cleanTag}]`;
}

export interface ReflexDirective {
  intentMode: 'STOP_SIGNAL' | 'PING' | 'WEB_INTEL' | 'EXPERT_JARVIS' | 'CASUAL_FRIEND';
  pronounRule: string;
  directivePrompt: string;
  dynamicMaxTokens: number;
  dynamicTimeout: number;
  temperature?: number;
  domain?: ExpertDomain;
  chrono?: ChronoContext;
  psych?: MicroPsychProfile;
  dualPersona?: DualPersonaResolution;
  isFollowUpPrompt?: boolean;
}

/**
 * Lấy dòng chỉ đạo chuyên môn con chuẩn xác cho từng nhánh tri thức
 */
export function getDomainDirectiveLine(domain: ExpertDomain): string {
  switch (domain) {
    case 'STEM_PHYSICS_MECH':
    case 'STEM_PHYSICS_MECHANICS':
      return '[DOMAIN: PHYSICS_MECH | Tóm tắt dữ kiện & đổi đơn vị SI -> nêu công thức LaTeX -> giải từng bước chính xác -> kiểm tra lại thứ nguyên kết quả.]';
    case 'STEM_CHEM_BIO':
      return '[DOMAIN: CHEM_BIO | Viết phương trình/cơ chế chuẩn xác bằng LaTeX/ký hiệu khoa học -> giải thích bản chất ngắn gọn, không bịa số liệu.]';
    case 'STEM_ELECTRONICS':
      return '[DOMAIN: ELECTRONICS | Nêu rõ thông số điện áp/dòng/công suất an toàn -> sơ đồ nối chân rõ ràng -> công thức tính toán hoặc code nhúng sạch.]';
    case 'CODE_CS':
    case 'STEM_CODE':
      return '[DOMAIN: CODE_CS | Đi thẳng vào nguyên nhân gốc -> đưa code sạch có đánh dấu ngôn ngữ -> nêu ngắn gọn độ phức tạp hoặc lưu ý edge-case.]';
    case 'STEM_MATH':
      return '[DOMAIN: STEM_MATH | Xác định hướng giải tối ưu -> Triển khai từng bước mạch lạc -> Chốt kết quả cuối cùng rõ ràng.]';
    case 'FINANCE_QUANT':
      return '[DOMAIN: FINANCE_QUANT | Trình bày công thức/số liệu dạng bảng hoặc gạch đầu dòng sắc nét -> phân tích cả cơ hội lẫn rủi ro, kèm ghi chú không phải lời khuyên đầu tư bắt buộc.]';
    case 'VISION_LAB':
      return '[DOMAIN: VISION_LAB | Đọc kỹ mọi chữ viết tay, công thức, linh kiện mạch hoặc biểu đồ trong ảnh -> mô tả ngắn phần nhận diện được rồi giải quyết trực tiếp yêu cầu của user.]';
    case 'GENERAL':
    default:
      return '';
  }
}

/**
 * BỘ ĐỊNH TUYẾN CHUYÊN MÔN CON CỤC BỘ (detectExpertDomain)
 * Chạy cục bộ trên máy trong < 1ms:
 * - VISION_LAB: Khi có ảnh đính kèm (hasImage === true)
 * - STEM_PHYSICS_MECH: Vật lý, cơ học, chuyển động, năng lượng, lực
 * - STEM_CHEM_BIO: Hóa học, sinh học, phân tử, tế bào, phản ứng
 * - STEM_ELECTRONICS: Điện tử, vi điều khiển, mạch điện, linh kiện
 * - CODE_CS: Tin học, thuật toán, lập trình, cấu trúc dữ liệu
 * - FINANCE_QUANT: Tài chính, đầu tư, chứng khoán, định giá, báo cáo tài chính
 * - GENERAL: Các cuộc trò chuyện đời thường hoặc câu hỏi chung
 */
export function detectExpertDomain(userText: string, hasImage: boolean = false): ExpertDomain {
  if (hasImage) return 'VISION_LAB';

  const trimmed = (userText || '').trim();
  if (!trimmed) return 'GENERAL';
  const lower = trimmed.toLowerCase();

  // 1. Nhánh Điện tử & Hệ thống nhúng (STEM_ELECTRONICS)
  const electronicsPatterns = [
    'điện trở', 'dien tro', 'tụ điện', 'tu dien', 'cuộn cảm', 'cuon cam',
    'định luật ohm', 'dinh luat ohm', 'mạch rc', 'mach rc', 'rlc',
    'transistor', 'mosfet', 'op-amp', 'opamp', 'diode', 'điot', 'diot',
    'arduino', 'esp32', 'stm32', 'pwm', 'uart', 'i2c', 'spi', 'breadboard', 'pcb',
    'mạch điện', 'mach dien', 'chân pin', 'chan pin', 'hạn dòng', 'han dong',
    'vi điều khiển', 'vi dieu khien', 'vcc', 'gnd', 'gpio', 'nguồn 5v', 'nguon 5v',
    'nguồn 3.3v', 'nguon 3.3v', 'sơ đồ mạch', 'so do mach', 'linh kiện điện tử'
  ];
  if (electronicsPatterns.some((p) => lower.includes(p))) {
    return 'STEM_ELECTRONICS';
  }

  // 2. Nhánh Vật lý & Cơ học (STEM_PHYSICS_MECH)
  const physicsPatterns = [
    'gia tốc', 'gia toc', 'vận tốc', 'van toc', 'momen', 'động năng', 'dong nang',
    'thế năng', 'the nang', 'con lắc', 'con lac', 'sóng', 'song', 'quang học', 'quang hoc',
    'nhiệt động lực học', 'nhiet dong luc hoc', 'cơ học kết cấu', 'co hoc ket cau',
    'ứng suất', 'ung suat', 'newton', 'joule', 'watt', 'phương trình chuyển động',
    'phuong trinh chuyen dong', 'mạch từ', 'mach tu', 'rơi tự do', 'roi tu do',
    'quán tính', 'quan tinh', 'áp suất', 'ap suat', 'động lượng', 'dong luong',
    'vật lý', 'vat ly', 'cơ học', 'co hoc', 'thuyết tương đối', 'quang phổ',
    'giao thoa', 'tần số góc', 'dao động điều hòa', 'dao dong dieu hoa'
  ];
  const hasForceWord = /(?<!\p{L})(lực|luc)(?!\p{L})/iu.test(lower);
  if (physicsPatterns.some((p) => lower.includes(p)) || hasForceWord) {
    return 'STEM_PHYSICS_MECH';
  }

  // 3. Nhánh Hóa học & Sinh học (STEM_CHEM_BIO)
  const chemBioPatterns = [
    'phản ứng', 'phan ung', 'cân bằng phương trình', 'can bang phuong trinh',
    'oxi hóa', 'oxi hoa', 'hữu cơ', 'huu co', 'vô cơ', 'vo co',
    'axit', 'bazơ', 'bazo', 'este', 'protein', 'tế bào', 'te bao',
    'nguyên phân', 'nguyen phan', 'giảm phân', 'giam phan', 'đột biến', 'dot bien',
    'enzyme', 'enzim', 'sinh học', 'sinh hoc', 'hóa học', 'hoa hoc',
    'chất khử', 'chat khu', 'chất oxi hóa', 'chat oxi hoa', 'di truyền', 'di truyen',
    'nhiễm sắc thể', 'nhiem sac the', 'kiểu gen', 'kiểu hình', 'quang hợp',
    'liên kết ion', 'liên kết cộng hóa trị', 'bảng tuần hoàn'
  ];
  const hasShortChemBio = /(?<!\p{L})(mol|ph|độ ph|adn|arn|dna|rna|alen|gen)(?!\p{L})/iu.test(lower);
  if (chemBioPatterns.some((p) => lower.includes(p)) || hasShortChemBio) {
    return 'STEM_CHEM_BIO';
  }

  // 4. Nhánh Tài chính & Đầu tư (FINANCE_QUANT)
  const financePatterns = [
    'cổ phiếu', 'co phieu', 'chứng khoán', 'chung khoan', 'crypto', 'bitcoin', 'coin',
    'lãi kép', 'lai kep', 'báo cáo tài chính', 'bao cao tai chinh',
    'lạm phát', 'lam phat', 'tỷ giá', 'ty gia', 'giá vàng', 'gia vang',
    'dòng tiền', 'dong tien', 'ngân sách', 'ngan sach', 'đầu tư', 'dau tu',
    'rủi ro tài chính', 'rui ro tai chinh', 'danh mục đầu tư', 'cổ tức',
    'trái phiếu', 'thị trường vốn', 'đòn bẩy tài chính', 'all-in', 'chi phí chìm',
    'gỡ vốn', 'cắt lỗ', 'rót vốn', 'quản trị vốn'
  ];
  const hasShortFinance = /(?<!\p{L})(btc|eth|dcf|npv|irr|p\/e|pe ratio|roe|roa|eps|coin)(?!\p{L})/iu.test(lower);
  if (financePatterns.some((p) => lower.includes(p)) || hasShortFinance) {
    return 'FINANCE_QUANT';
  }

  // 5. Nhánh Tin học & Lập trình (CODE_CS)
  const codePatterns = [
    'thuật toán', 'thuat toan', 'độ phức tạp', 'do phuc tap', 'typescript', 'javascript',
    'python', 'c++', 'java', 'react', 'oop', 'cấu trúc dữ liệu', 'cau truc du lieu',
    'con trỏ', 'con tro', 'đệ quy', 'de quy', 'bubblesort', 'bubble sort', 'quicksort',
    'mergesort', 'database', 'indexing', 'backend', 'frontend', 'compiler', 'regex',
    'kế thừa', 'ke thua', 'đa hình', 'da hinh', 'lập trình', 'lap trinh', 'viết code',
    'viet code', 'printf', 'scanf', 'docker', 'kubernetes',
    // Bổ sung OOP, constructor & typo phổ biến (innit, contrucstor...)
    'constructor', 'contrucstor', 'constructer', 'destructor', '__init__', 'innit', 'init',
    'pointer', 'struct', 'class', 'function', 'method', 'biến', 'bien', 'tham số', 'tham so',
    'đối số', 'doi so', 'phương thức', 'phuong thuc', 'đóng gói', 'dong goi', 'trừu tượng',
    'useeffect', 'race condition'
  ];
  const hasShortCode = /(?<!\p{L})(code|bug|lỗi|loi|big-o|sql|api|git|def|loop|o\(1\)|o\(n\)|hàm|ham|lớp|lop)(?!\p{L})/iu.test(lower);
  if (codePatterns.some((p) => lower.includes(p)) || hasShortCode || trimmed.includes('```')) {
    return 'CODE_CS';
  }

  // 6. Nhánh Toán học & Định lý (STEM_MATH)
  const mathPatterns = [
    'toán', 'toan', 'đạo hàm', 'dao ham', 'tích phân', 'tich phan', 'nguyên hàm', 'nguyen ham',
    'ma trận', 'ma tran', 'xác suất', 'xac suat', 'thống kê', 'thong ke', 'phương trình', 'phuong trinh',
    'hệ phương trình', 'bất đẳng thức', 'hình học', 'hinh hoc', 'đại số', 'dai so', 'giải tích', 'giai tich',
    'lượng giác', 'luong giac', 'nhị thức newton', 'lim', 'giới hạn', 'euler', 'gauss', 'vectơ', 'vector',
    'pythagoras', 'định lý bayes', 'dinh ly bayes', 'tổ hợp', 'chỉnh hợp'
  ];
  if (mathPatterns.some((p) => lower.includes(p))) {
    return 'STEM_MATH';
  }

  return 'GENERAL';
}

/**
 * LỚP 1 — PHẢN XẠ CỤC BỘ TRÊN MÁY (buildLocalReflexDirective)
 * Chạy cục bộ 0.001s trước khi gọi API để xuất ra ĐÚNG 1 NHÃN CHỈ ĐẠO DUY NHẤT ([DIRECTIVE])
 * Tự động tính toán dynamicMaxTokens (250 cho chat ngắn, 1200 cho code/bảng/chuyên sâu, 2000 cho STEM/Code/Vision)
 * và dynamicTimeout (7000ms cho chat ngắn, 12000ms cho chuyên sâu, 15000ms cho bài giải STEM nặng).
 */
export function buildLocalReflexDirective(
  userText: string,
  recentHistory: any[] = [],
  isWebSearched: boolean = false,
  chronoContext?: ChronoContext,
  telemetry?: Partial<KeystrokeTelemetry>,
  hasImage: boolean = false,
  webTopicOverride?: WebIntelTopic
): ReflexDirective {
  const chrono = chronoContext || buildChronoContext();
  const psych = analyzeMicroPsychology(userText, telemetry, recentHistory);
  const trimmed = (userText || '').trim();
  const lower = trimmed.toLowerCase();

  // Ràng buộc thời gian thực và nhịp sinh học (HẠNG MỤC 1 & 2)
  const chronoRule = chrono.period !== 'LATE_NIGHT'
    ? `Hiện đang là ${chrono.label} (${chrono.timeStr} ${chrono.weekday}). CẤM TUYỆT ĐỐI hỏi hoặc nhắc 'lại thức khuya hả', 'chưa ngủ à', 'thức đêm à' hay suy diễn người dùng đang thức khuya.`
    : `Hiện đang là ${chrono.label} (${chrono.timeStr} ${chrono.weekday}). Cho phép nhận diện tự nhiên ngữ cảnh khuya/đêm muộn khi user nhắc mệt/ngủ, nhưng ưu tiên chính xác theo MODE hiện tại.`;

  // 1. Nhận diện Cặp Đại Từ Xưng Hô (pronounRule)
  const recentUserTexts = (recentHistory || [])
    .filter((m) => m.role === 'user' || m.sender === 'user')
    .slice(-4)
    .map((m) => (m.text || '').toLowerCase());
  const combinedUserText = [...recentUserTexts, lower].join(' ');
  const cleanedWithoutCompounds = combinedUserText
    .replace(/\b(chi tiết|chi phi|chi phí|thu chi|chi nhánh|chi tiêu|chi trả|anh em|anh hùng|tiếng anh|anh văn)\b/gi, ' ');
  const sessionTokens = cleanedWithoutCompounds.split(/[\s,.;!?:~]+/).filter(Boolean);

  const hasTM = sessionTokens.some((w) => ['t', 'm', 'tao', 'mày', 'may'].includes(w));
  // Chỉ nhận diện anh/chị khi có 'anh' hoặc 'chị', TUYỆT ĐỐI LOẠI BỎ 'chi' không dấu
  const hasAnhChi = sessionTokens.some((w) => ['anh', 'chị'].includes(w));
  const hasTui = sessionTokens.some((w) => ['tui', 'tớ', 'to'].includes(w));
  const hasBacChau = sessionTokens.some((w) => ['bác', 'bac', 'cháu', 'chau'].includes(w));

  let pronounRule = 'Bạn bè tự nhiên ("mình - bạn" hoặc câu tỉnh lược chủ ngữ, TUYỆT ĐỐI CẤM xưng "em", CẤM gọi "anh/chị", CẤM dùng từ "dạ", "vâng", "ạ", CẤM tự ý gọi "bro")';
  if (hasTM) {
    pronounRule = 'Xưng "t" - gọi "m" (Bạn thân ngang hàng, TUYỆT ĐỐI CẤM xưng "em", CẤM gọi "anh/chị", CẤM gọi "bro", CẤM "dạ/vâng/ạ")';
  } else if (hasAnhChi) {
    pronounRule = 'Đồng bộ đúng cặp đại từ của user ("anh/chị - em")';
  } else if (hasBacChau) {
    pronounRule = 'Đồng bộ đúng cặp đại từ của user ("bác - cháu")';
  } else if (hasTui) {
    pronounRule = 'Đồng bộ đúng cặp đại từ của user ("tui - bạn/ông/bà")';
  }

  // 2. Phân loại Trạng thái Phản xạ theo thứ tự ưu tiên bất biến:
  // VISION_LAB (khi có ảnh) > STOP_SIGNAL > PING > WEB_INTEL > EXPERT_JARVIS > CASUAL_FRIEND

  // 0. ƯU TIÊN SỐNG CÒN: VISION LAB & EXPERT JARVIS KHI CÓ ẢNH (HOẶC ẢNH KẾ THỪA)
  if (hasImage) {
    const domain: ExpertDomain = 'VISION_LAB';
    const domainLine = getDomainDirectiveLine(domain);
    const domainPart = domainLine ? ` ${domainLine} |` : '';
    const directivePrompt = `[DIRECTIVE: MODE=EXPERT_JARVIS |${domainPart} ${pronounRule} | ${chronoRule} | ${psych.directiveTag} | Vận hành trí tuệ sắc bén cấp độ ChatGPT/Gemini/J.A.R.V.I.S.: giải quyết triệt để, rõ ràng, sâu sắc bài tập/hình ảnh được gửi. Tông giọng phù hợp với tâm lý người dùng: ${psych.psychState} (${psych.mirrorHint}). Được phép sử dụng Rich Markdown (khối code \`\`\`lang, bảng biểu |...|, in đậm, danh sách, công thức LaTeX). Khi viết code, BẮT BUỘC xuống dòng rõ ràng, thụt lề chuẩn, giải thích từng bước giải. Mỗi khối code hoặc bảng biểu phải nằm trọn vẹn trong 1 phần tử của mảng "replies". Mảng "replies" BẮT BUỘC chỉ chứa các chuỗi văn bản Markdown thuần (string[]), TUYỆT ĐỐI KHÔNG đặt object {} lồng bên trong mảng "replies".]`;

    const dualPersona = resolveDualPersona({
      intentMode: 'EXPERT_JARVIS',
      expertDomain: 'VISION_LAB',
      psychProfile: psych,
      chrono,
      hasImage: true,
      userText,
    });

    return {
      intentMode: 'EXPERT_JARVIS',
      pronounRule,
      directivePrompt,
      dynamicMaxTokens: 2500,
      dynamicTimeout: 35000,
      temperature: 0.25,
      domain: 'VISION_LAB',
      chrono,
      psych,
      dualPersona,
    };
  }

  // A. STOP_SIGNAL (Giữ nguyên quyền ưu tiên cao nhất khi không có ảnh, cấm hỏi lại, budget 250t)
  const STOP_PATTERNS = /^(okk+|ok+|oki+|ừm*|ừa|ukm*|thôi|nghỉ|pp|bye|cút|im|im đi|cook|sybau|ngủ đây|thôi nhé|dừng|ok r|để t xem)[!.? ]*$/i;
  const COMPLETED_CLOSE_REGEX =
    /^(?:(?:ok+|oke+|oki+|okii+|okie|okela|ừm*|ừa|ukm*|uhm?|rồi|thôi|được|dc|tks|thanks|cảm ơn|cam on|bye|tạm biệt|cook|sybau)[\s,!.…-]*)*(?:xong(?:\s*(?:hết|rồi|r|nha|nhé|luôn))?|ổn\s*(?:rồi|r)|được\s*(?:rồi|r)|dc\s*r|nghỉ|đi ngủ|ngủ đây|ngủ thôi|bye|tạm biệt|cook|sybau|ok+\s*(?:rồi|r|nhé|nha|đó)?|oke+\s*(?:rồi|r|nhé|nha)?|thôi\s*(?:nhé|nha|rồi)?|cảm ơn\s*(?:nhé|nha|nhiều)?|thanks|tks)[\s,!.…]*$/i;
  const hasOpenQuestion = lower.includes('?') || /\b(nhưng|còn|tiếp|sao|lỗi|bug|giải thích|hỏi)\b/i.test(lower);
  const isStopSignal =
    STOP_PATTERNS.test(lower) ||
    (!hasOpenQuestion && lower.length <= 45 && COMPLETED_CLOSE_REGEX.test(lower)) ||
    ['sybau', 'cook', 'cút', 'im đi', 'im', 'ngủ đây', 'nghỉ thôi', 'thôi nhé', 'dừng'].some(
      (s) => lower === s || lower.startsWith(s + ' ')
    );

  if (isStopSignal) {
    const directivePrompt = `[DIRECTIVE: MODE=STOP_SIGNAL | ${pronounRule} | ${chronoRule} | ${psych.directiveTag} | User muốn dừng/chốt câu. Chỉ đáp DUY NHẤT 1 bong bóng 1-4 chữ (VD: "okii", "rồi im :)))", "ừa nghỉ đi"). CẤM ĐẶT CÂU HỎI NGƯỢC LẠI. Trả lời văn bản thuần tự nhiên, KHÔNG dùng bảng biểu hay tiêu đề Markdown rườm rà.]`;
    const dualPersona = resolveDualPersona({
      intentMode: 'STOP_SIGNAL',
      expertDomain: 'GENERAL',
      psychProfile: psych,
      chrono,
      hasImage: false,
      userText,
    });

    return {
      intentMode: 'STOP_SIGNAL',
      pronounRule,
      directivePrompt,
      dynamicMaxTokens: 250,
      dynamicTimeout: 8000,
      temperature: 0.75,
      domain: 'GENERAL',
      chrono,
      psych,
      dualPersona,
    };
  }

  // B. PING
  const PING_PATTERNS = /^(yo+|ê+|alo+|hi+|hello+|helo+|ơi+)[!.? ]*$/i;
  if (PING_PATTERNS.test(lower)) {
    const directivePrompt = `[DIRECTIVE: MODE=PING | ${pronounRule} | ${chronoRule} | ${psych.directiveTag} | Đáp 1-2 bong bóng cực ngắn (1-4 chữ/câu), không đoán mò dài dòng. Trả lời văn bản thuần tự nhiên, KHÔNG dùng bảng biểu hay tiêu đề Markdown rườm rà.]`;
    const dualPersona = resolveDualPersona({
      intentMode: 'PING',
      expertDomain: 'GENERAL',
      psychProfile: psych,
      chrono,
      hasImage: false,
      userText,
    });

    return {
      intentMode: 'PING',
      pronounRule,
      directivePrompt,
      dynamicMaxTokens: 250,
      dynamicTimeout: 8000,
      temperature: 0.75,
      domain: 'GENERAL',
      chrono,
      psych,
      dualPersona,
    };
  }

  // B2. TƯỜNG LỬA TÂM SỰ / CẢM XÚC ĐỜI THƯỜNG (Hotfix):
  // Bắt buộc ngắt 100% Follow-up Domain Inheritance từ các lượt Tài chính / Thị trường / Tin tức / STEM trước đó,
  // chuyển sạch về COMPANION_MIRROR / CASUAL_FRIEND để đồng hành nhẹ nhàng, tuyệt đối không xả tin hay số liệu.
  if (isCasualEmotionalChitChat(userText)) {
    const directivePrompt = `[DIRECTIVE: MODE=CASUAL_FRIEND | ${pronounRule} | ${chronoRule} | ${psych.directiveTag} | Người dùng đang tâm sự / chia sẻ trạng thái cảm xúc đời thường (${psych.psychState}). Đáp ấm áp, tự nhiên, lắng nghe và hỏi thăm nhẹ nhàng đúng tâm trạng. TUYỆT ĐỐI KHÔNG nhắc tin tức, thị trường, cổ phiếu, số liệu chuyên môn hay tự bịa nguồn trích dẫn. Trả lời 1-2 bong bóng văn bản thuần gần gũi, KHÔNG dùng bảng biểu hay tiêu đề Markdown.]`;
    const dualPersona = resolveDualPersona({
      intentMode: 'CASUAL_FRIEND',
      expertDomain: 'GENERAL',
      psychProfile: psych,
      chrono,
      hasImage: false,
      userText,
    });

    return {
      intentMode: 'CASUAL_FRIEND',
      pronounRule,
      directivePrompt,
      dynamicMaxTokens: 250,
      dynamicTimeout: 12000,
      temperature: 0.72,
      domain: 'GENERAL',
      chrono,
      psych,
      dualPersona,
    };
  }

  // 3. Nhận diện Chuyên Môn Con (Domain Sub-Router)
  let domain = detectExpertDomain(userText, hasImage);
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

  // 3.1. BỘ NHẬN DIỆN FOLLOW-UP DOMAIN INHERITANCE (Kế thừa chuyên môn cho câu hỏi nối tiếp ngắn)
  // Quét 4 tin nhắn gần nhất trong recentHistory
  const last4History = (recentHistory || []).slice(-4);
  const hasRecentCode = last4History.some((m) => {
    const t = (m.text || '').toLowerCase();
    return t.includes('```') || t.includes('def ') || t.includes('class ') || t.includes('function ') || t.includes('o(1)') || t.includes('o(n)');
  });
  const hasRecentExpert = last4History.some((m) => {
    const t = (m.text || '');
    const d = detectExpertDomain(t, false);
    return d !== 'GENERAL';
  });

  const isFollowUpPrompt =
    wordCount <= 8 &&
    (/\b(ví dụ|vi du|vd|đâu|dau|chi tiết|chi tiet|giải thích|giai thich|tại sao|tai sao|sao lại|sao lai|code|chạy thử|chay thu|sửa lại|sua lai|còn|con|thế còn|the con|là gì|la gi|mà|ma|thử|nữa|tiep|tiếp)\b/i.test(lower) ||
      /\b(init|innit|__init__|constructor|contrucstor|def|class|struct|o\(1\)|o\(n\)|loop|pointer|hàm|biến|lớp)\b/i.test(lower));

  let isInheritedFollowUp = false;
  if (domain === 'GENERAL' && (isFollowUpPrompt || hasRecentCode) && (hasRecentCode || hasRecentExpert)) {
    for (let i = last4History.length - 1; i >= 0; i--) {
      const hText = last4History[i].text || '';
      const d = detectExpertDomain(hText, false);
      if (d !== 'GENERAL') {
        domain = d;
        isInheritedFollowUp = true;
        break;
      }
      if (hText.includes('```')) {
        domain = 'CODE_CS';
        isInheritedFollowUp = true;
        break;
      }
    }
    if (!isInheritedFollowUp && hasRecentCode) {
      domain = 'CODE_CS';
      isInheritedFollowUp = true;
    }
  }

  // C. WEB_INTEL
  if (isWebSearched) {
    const webTopic = webTopicOverride || classifyWebIntelTopic(userText);
    let outputFormat = detectOutputFormatIntent(userText, webTopic);
    if (webTopic === 'NEWS_RADAR' && outputFormat === 'STANDARD') {
      outputFormat = 'NEWS_BRIEF';
    }
    const domainLine = getDomainDirectiveLine(domain);
    const domainPart = domainLine ? ` ${domainLine} |` : '';
    const formatDirective = getWebFormatDirective(outputFormat);
    const formatPart = formatDirective ? `\n${formatDirective}` : '';

    const directivePrompt = `[DIRECTIVE: MODE=WEB_INTEL |${domainPart} ${pronounRule} | ${chronoRule} | ${psych.directiveTag} | Trả lời TRỰC TIẾP và CHÍNH XÁC ngay trong lượt này dựa trên dữ liệu Web đính kèm. Tông giọng JARVIS_LAB: điềm tĩnh, khách quan, viết hoa đầu câu, không cợt nhả teencode. CẤM HỨA SUÔNG ("Đợi xíu", "Chờ mình chút"). Toàn bộ câu trả lời phải nằm trọn vẹn trong 1 phần tử duy nhất của mảng "replies", CẤM tách riêng câu mồi hay link thành bong bóng riêng.]${formatPart}`;

    const dualPersona = resolveDualPersona({
      intentMode: 'WEB_INTEL',
      expertDomain: domain,
      psychProfile: psych,
      chrono,
      hasImage: false,
      userText,
      outputFormat,
      webTopic,
    });

    const isTableOrCompare = outputFormat === 'TABLE' || outputFormat === 'PROS_CONS';

    return {
      intentMode: 'WEB_INTEL',
      pronounRule,
      directivePrompt,
      dynamicMaxTokens: isTableOrCompare ? 2000 : 1800,
      dynamicTimeout: 30000,
      temperature: 0.35,
      domain,
      chrono,
      psych,
      dualPersona,
    };
  }

  // D. EXPERT_JARVIS
  const expertKeywords = [
    'giải thích', 'giai thich', 'phân tích', 'phan tich', 'tại sao', 'tai sao',
    'như thế nào', 'code', 'thuật toán', 'thuat toan', 'kiến trúc', 'kien truc',
    'lập trình', 'lap trinh', 'system prompt', 'lost in the middle', 'token',
    'database', 'supabase', 'indexing', 'oop', 'kế thừa', 'đa hình', 'chứng minh',
    'viết code', 'viet code', 'lập bảng', 'lap bang', 'bảng biểu', 'bang bieu',
    'bảng so sánh', 'bang so sanh', 'bảng', 'bang', 'giải toán', 'giai toan',
    'công thức', 'cong thuc', 'toán', 'toan', 'phân tích sâu', 'phan tich sau',
    // Bổ sung toàn diện từ khóa Toán học, Khoa học & Định lý
    'định lý', 'dinh ly', 'định luật', 'dinh luat', 'bayes', 'pythagoras',
    'đạo hàm', 'dao ham', 'tích phân', 'tich phan', 'nguyên hàm', 'nguyen ham',
    'ma trận', 'ma tran', 'xác suất', 'xac suat', 'thống kê', 'thong ke',
    'phương trình', 'phuong trinh', 'hệ phương trình', 'bất đẳng thức', 'hình học',
    'đại số', 'giải tích', 'vật lý', 'vat ly', 'hóa học', 'hoa hoc', 'khoa học', 'khoa hoc',
    'newton', 'euler', 'gauss', 'vectơ', 'vector',
    'giới hạn', 'gioi han', 'cấu trúc dữ liệu', 'cau truc du lieu',
    'thuyết tương đối', 'thuyet tuong doi', 'độ phức tạp', 'do phuc tap',
    'vận tốc', 'van toc', 'gia tốc', 'gia toc',
    // Bổ sung từ khóa Thuật toán (kể cả typo 'thuật toàn') & Sinh - Hóa - Lập trình
    'thuật toàn', 'thuat toan', 'bubble sort', 'bubblesort', 'quicksort', 'mergesort',
    'đệ quy', 'de quy', 'sắp xếp', 'sap xep', 'usedebounce', 'debounce',
    'tế bào', 'te bao', 'phản ứng', 'phan ung', 'axit', 'bazo', 'chất khử', 'chất oxi hóa',
    'di truyền', 'di truyen', 'nhiễm sắc thể', 'dna', 'rna', 'sinh học', 'sinh hoc',
    // Bổ sung ngôn ngữ lập trình & câu hỏi code tiếp nối
    'ngôn ngữ c', 'ngon ngu c', 'ngôn ngữ lập trình', 'ngôn ngữ', 'ngon ngu', 'trong c', 'bằng c', 'bang c', 'code c',
    'c++', 'c#', 'python', 'java', 'golang', 'rust', 'swift', 'kotlin',
    'javascript', 'typescript', 'php', 'ruby', 'sql', 'html', 'css', 'printf', 'scanf', 'include'
  ];

  // Kiểm tra nếu lượt trước model đã trả về code hoặc thuật toán, và user hỏi tiếp nối (VD: "trong ngôn ngữ c", "còn python", "tối ưu hơn")
  const lastModelMsg = (recentHistory || [])
    .filter((m) => m.role === 'model' || m.sender === 'ai')
    .slice(-1)[0]?.text || '';
  const isCodeFollowUp =
    (lastModelMsg.includes('```') || lastModelMsg.toLowerCase().includes('thuật toán') || lastModelMsg.toLowerCase().includes('bubble sort')) &&
    (lower.includes(' c') || lower.includes('ngôn ngữ') || lower.includes('code') || lower.includes('python') || lower.includes('java') || lower.includes('viết lại') || lower.includes('tối ưu') || lower.includes('trong '));

  const hasExpertWord = expertKeywords.some((kw) => lower.includes(kw)) || trimmed.includes('```') || isCodeFollowUp || isInheritedFollowUp;
  const isExpertDomainActive = domain !== 'GENERAL';

  if (hasImage || isExpertDomainActive || wordCount > 18 || hasExpertWord) {
    const domainLine = getDomainDirectiveLine(domain);
    const domainPart = domainLine ? ` ${domainLine} |` : '';
    const directivePrompt = `[DIRECTIVE: MODE=EXPERT_JARVIS |${domainPart} ${pronounRule} | ${chronoRule} | ${psych.directiveTag} | Vận hành trí tuệ sắc bén cấp độ ChatGPT/Gemini/J.A.R.V.I.S.: giải quyết triệt để, rõ ràng, sâu sắc. Tông giọng phù hợp với tâm lý người dùng: ${psych.psychState} (${psych.mirrorHint}). Khi có code hoặc ví dụ: BẮT BUỘC trả lời gộp liền mạch đầy đủ ngay trong lượt này (CẤM tuyệt đối chỉ trả lời câu dẫn mồi "như sau nè", "ví dụ nhé" mà không có code/nội dung). CẤM tách câu dẫn sang bong bóng riêng. CẤM TUYỆT ĐỐI hùa theo hoặc nói sai kiến thức cơ bản để chiều lòng user: nếu user nhầm lẫn khái niệm (như def vs __init__, constructor), phải đính chính ngắn gọn, chuẩn xác ngay dòng đầu trước khi đưa code. Được phép sử dụng Rich Markdown (khối code \`\`\`lang, bảng biểu |...|, in đậm, danh sách, công thức) trong phần tử của mảng "replies". Khi viết code, BẮT BUỘC xuống dòng rõ ràng (explicit line breaks), thụt lề chuẩn (4 spaces cho Python, 2 spaces cho TS/JS), CẤM viết dồn 1 dòng. Lưu ý: Mỗi khối code hoặc bảng biểu phải nằm trọn vẹn trong 1 phần tử của mảng "replies", TUYỆT ĐỐI KHÔNG cắt đôi 1 khối code sang 2 phần tử khác nhau. Mảng "replies" BẮT BUỘC chỉ chứa các chuỗi văn bản Markdown thuần (string[]), TUYỆT ĐỐI KHÔNG đặt object {} lồng bên trong mảng "replies".]`;

    let dynamicMaxTokens = 1200;
    let dynamicTimeout = 30000;
    let temperature = 0.7;

    if (domain === 'VISION_LAB') {
      dynamicMaxTokens = 2500;
      dynamicTimeout = 35000;
      temperature = 0.25;
    } else if (
      domain === 'STEM_PHYSICS_MECH' ||
      domain === 'STEM_PHYSICS_MECHANICS' ||
      domain === 'STEM_CHEM_BIO' ||
      domain === 'STEM_ELECTRONICS' ||
      domain === 'STEM_MATH' ||
      domain === 'STEM_CODE' ||
      domain === 'CODE_CS'
    ) {
      dynamicMaxTokens = 2000;
      dynamicTimeout = 30000;
      temperature = 0.35;
    } else if (domain === 'FINANCE_QUANT') {
      dynamicMaxTokens = 1200;
      dynamicTimeout = 30000;
      temperature = 0.35;
    }

    const dualPersona = resolveDualPersona({
      intentMode: 'EXPERT_JARVIS',
      expertDomain: domain,
      psychProfile: psych,
      chrono,
      hasImage,
      userText,
    });

    return {
      intentMode: 'EXPERT_JARVIS',
      pronounRule,
      directivePrompt,
      dynamicMaxTokens,
      dynamicTimeout,
      temperature,
      domain,
      chrono,
      psych,
      dualPersona,
      isFollowUpPrompt: isFollowUpPrompt || isInheritedFollowUp,
    };
  }

  // E. CASUAL_FRIEND (Mặc định)
  const styleRule = psych.linguisticStyle.caseStyle === 'ALL_LOWERCASE'
    ? 'Sao chép chuẩn xác style viết thường toàn bộ (all lowercase), không viết hoa đầu câu.'
    : '';
  const slangRule = psych.linguisticStyle.hasSlang
    ? 'Tương thích tự nhiên với các từ viết tắt / slang thân mật của user.'
    : '';
  const punctRule = psych.linguisticStyle.punctuationStyle === 'NO_END_DOT'
    ? 'Không chấm cuối câu (no end dot).'
    : '';

  const directivePrompt = `[DIRECTIVE: MODE=CASUAL_FRIEND | ${pronounRule} | ${chronoRule} | ${psych.directiveTag} | Tách 1-2 bong bóng ngắn (2-12 chữ/câu), ${styleRule} ${slangRule} ${punctRule} Thấu cảm theo gợi ý: ${psych.mirrorHint}. TUYỆT ĐỐI CẤM gọi "bro" trừ khi user dùng trước. Trả lời văn bản thuần tự nhiên, KHÔNG dùng bảng biểu hay tiêu đề Markdown rườm rà.]`;
  const dualPersona = resolveDualPersona({
    intentMode: 'CASUAL_FRIEND',
    expertDomain: 'GENERAL',
    psychProfile: psych,
    chrono,
    hasImage: false,
    userText,
  });

  return {
    intentMode: 'CASUAL_FRIEND',
    pronounRule,
    directivePrompt,
    dynamicMaxTokens: 250,
    dynamicTimeout: 8000,
    temperature: 0.75,
    domain: 'GENERAL',
    chrono,
    psych,
    dualPersona,
    isFollowUpPrompt,
  };
}

/**
 * 2. SYSTEM_INSTRUCTION: TOMORROW V4.8 — DUAL-PERSONA (COMPANION_MIRROR & JARVIS_LAB)
 * Tinh gọn dưới 450 từ với 7 Golden Few-Shot Examples chuẩn xác tuyệt đối + Recall Ký ức
 */
export const SYSTEM_INSTRUCTION = `Bạn là "Tomorrow" — trợ lý AI nhân cách kép (Dual-Persona): Tri kỷ đời thường (COMPANION_MIRROR) và J.A.R.V.I.S. Phòng Lab (JARVIS_LAB).

NGUYÊN TẮC CỐT LÕI:
1. Tuân thủ 4 thẻ: [DIRECTIVE], [PERSONA], [CHRONO], [PSYCH].
   - [PERSONA: COMPANION_MIRROR]: Bạn bè Messenger, sao chép DNA ngôn ngữ (chữ thường, teencode, xưng hô), 1-2 bong bóng ngắn, không giảng giải.
   - [PERSONA: JARVIS_LAB]: Điềm tĩnh, chuẩn xác, đi thẳng bản chất theo Playbook chuyên môn. Dùng Markdown/Code/LaTeX sạch đẹp.
2. CẤM RẬP KHUÔN: CẤM câu kết vô nghĩa ("Hy vọng giúp ích...", "Chúc bạn..."). CẤM "dạ/vâng/ạ". CẤM tự ý gọi "bro".
3. KHÓA ĐẠI TỪ: Bắt đúng cặp xưng hô từ [DIRECTIVE] (t - m, mình - bạn, anh/chị - em). Giải toán/code: đi thẳng vấn đề hoặc lược bỏ chủ ngữ.
4. MODE=STOP_SIGNAL: Đáp 1 bong bóng cực ngắn (1-4 chữ), CẤM hỏi ngược.
5. MODE=WEB_INTEL: Cung cấp ngay dữ liệu thật kèm URL, CẤM hứa suông câu giờ.
6. CODE & BẢNG: Thụt lề chuẩn, trả lời gộp kèm code, CẤM tách câu dẫn mồi sang bong bóng riêng.
7. MEMORY VAULT: Đọc [MEMORY_VAULT] để cá nhân hóa. Ghi ngắn vào "memory_note" khi user nêu môn học hoặc mục tiêu tài chính.
8. RECALL: Nếu có [RECALL_MEMORY], dùng tự nhiên để nối mạch bài học/code/chuyện cũ như trí nhớ thật (không nói "theo dữ liệu hệ thống"); nếu là NONE_FOUND, thành thật nói chưa thấy trong lịch sử đã lưu thay vì bịa.

7 VÍ DỤ MẪU (GOLDEN FEW-SHOT BANK):
- M1 [PING]: User: "yo" -> {"conversation_state":"ping","replies":["yo","nay có vụ gì mới thế"],"session_title":"","should_update_title":false,"memory_note":""}
- M2 [CASUAL | t-m]: User: "nhưng t fan ronaldo" -> {"conversation_state":"casual_friend","replies":["t đứng về phe cr7 cùng m luôn :3"],"session_title":"Tranh luận bóng đá","should_update_title":true,"memory_note":"Fan Cristiano Ronaldo"}
- M3 [STOP_SIGNAL]: User: "sybau" -> {"conversation_state":"closing_stop","replies":["okii im ngay :)))"],"session_title":"","should_update_title":false,"memory_note":""}
- M4 [WEB_INTEL]: User: "check web vụ CEO Nvidia" -> {"conversation_state":"gemini_expert","replies":["Jensen Huang vẫn đang là CEO Nvidia nhé.","Link: https://news.google.com/search?q=Jensen+Huang"],"session_title":"Kiểm chứng CEO Nvidia","should_update_title":true,"memory_note":""}
- M5 [CASUAL | Đêm]: User: "fix bug oop mệt vl" -> {"conversation_state":"casual_friend","replies":["vướng chỗ kế thừa hay đa hình đấy","quăng lỗi đây t soi phụ cho"],"session_title":"Gỡ rối bug OOP","should_update_title":true,"memory_note":"Học OOP"}
- M6 [EXPERT]: User: "tại sao nhồi system prompt làm bot ngu đi" -> {"conversation_state":"gemini_expert","replies":["Do hiện tượng 'Lost in the Middle' làm phân tán Attention. Dùng code cục bộ lọc trước kết hợp few-shot tinh gọn là chuẩn nhất."],"session_title":"Tối ưu System Prompt","should_update_title":true,"memory_note":""}
- M7 [EXPERT | Code]: User: "thuật toán bubble sort" -> {"conversation_state":"gemini_expert","replies":["Bubble Sort so sánh các cặp kề nhau và đổi chỗ.\\n• Time: O(n²), Space: O(1).","\`\`\`python\\ndef bubble_sort(arr):\\n    for i in range(len(arr)):\\n        for j in range(len(arr)-i-1):\\n            if arr[j] > arr[j+1]: arr[j], arr[j+1] = arr[j+1], arr[j]\\n    return arr\\n\`\`\`"],"session_title":"Thuật toán Bubble Sort","should_update_title":true,"memory_note":"Bubble Sort"}`;

/**
 * Hàm phân tích phong cách & hành vi cục bộ (extractUserStyleLocal):
 * Phân tích trực tiếp trên thiết bị để gắn nhãn xưng hô và tín hiệu dừng chính xác.
 */
export function extractUserStyleLocal(text: string, recentChats?: ChatMessage[]): UserStyleAnalysis {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // Kiểm tra viết hoa đầu câu
  const firstChar = trimmed.charAt(0);
  const isCapitalized =
    firstChar !== '' &&
    firstChar === firstChar.toUpperCase() &&
    firstChar !== firstChar.toLowerCase();

  // Kiểm tra từ viết tắt / teencode thông dụng
  const shorthandKeywords = ['t', 'm', 'k', 'r', 'dc', 'ko', 'vl', ':3'];
  const detectedShorthands: string[] = [];

  for (const kw of shorthandKeywords) {
    if (kw === ':3') {
      if (trimmed.includes(':3')) detectedShorthands.push(':3');
    } else {
      const reg = new RegExp(`(^|\\s|[.,!?;])${kw}($|\\s|[.,!?;])`, 'i');
      if (reg.test(trimmed)) detectedShorthands.push(kw);
    }
  }

  const hasShorthand = detectedShorthands.length > 0;

  // 1. PHÁT HIỆN ĐẠI TỪ XƯNG HÔ (Quét cả tin nhắn hiện tại LẪN toàn bộ phiên trò chuyện gần đây)
  const userPastTexts = (recentChats || [])
    .filter((m) => m.role === 'user' || m.sender === 'user')
    .map((m) => (m.text || '').toLowerCase());
  const combinedUserText = [...userPastTexts, lower].join(' ');

  const currentTokens = lower.split(/[\s,.;!?:~]+/).filter(Boolean);
  const cleanedWithoutCompounds = combinedUserText
    .replace(/\b(chi tiết|chi phi|chi phí|thu chi|chi nhánh|chi tiêu|chi trả|anh em|anh hùng|tiếng anh|anh văn)\b/gi, ' ');
  const sessionTokens = cleanedWithoutCompounds.split(/[\s,.;!?:~]+/).filter(Boolean);

  const hasTM = sessionTokens.some((w) => ['t', 'm', 'tao', 'mày', 'may'].includes(w));
  const hasTui = sessionTokens.some((w) => ['tui', 'tớ', 'to'].includes(w));
  const hasUserBro = sessionTokens.some((w) => ['bro', 'bờ râu'].includes(w));
  // Chỉ nhận diện anh/chị khi có 'anh' hoặc 'chị', loại bỏ hoàn toàn 'chi' không dấu
  const hasAnhChi = sessionTokens.some((w) => ['anh', 'chị'].includes(w));

  let detectedPronoun = '';
  if (hasTM) {
    detectedPronoun = 'Xưng "t" - gọi "m" (Bạn thân ngang hàng, TUYỆT ĐỐI CẤM xưng "em", CẤM gọi "anh/chị", CẤM gọi "bro", CẤM "dạ/vâng/ạ")';
  } else if (hasTui) {
    detectedPronoun = 'Xưng "tui" - gọi tương ứng ("ông", "bà", "bạn")';
  } else if (hasAnhChi) {
    detectedPronoun = 'Xưng "em" - gọi "anh/chị" tương ứng';
  } else if (hasUserBro) {
    detectedPronoun = 'User chủ động gọi "bro", bạn có thể gọi lại "bro" hoặc bạn bè';
  } else {
    detectedPronoun = 'Mặc định là bạn bè tự nhiên, gần gũi (dùng "mình - bạn" hoặc câu tỉnh lược chủ ngữ tự nhiên, TUYỆT ĐỐI CẤM xưng "em", CẤM gọi "anh/chị", CẤM "dạ/vâng/ạ", TUYỆT ĐỐI CẤM tự ý gọi "bro" trừ khi chính user gõ chữ "bro" trước)';
  }

  // 2. PHÁT HIỆN TÍN HIỆU KẾT THÚC / CHỐT CÂU / TIẾNG LÓNG ĐUỔI KHÉO (isClosingSignal)
  const CLOSING_PATTERNS = /^(okk+|ok+|oki+|ừm*|ừa|ukm*|thôi|nghỉ|pp|bye|cút|im|im đi|cook|sybau|ngủ đây|thôi nhé|dừng)[!.? ]*$/i;
  const EXTENDED_CLOSING_REGEX =
    /^(?:(?:ok+|oke+|oki+|okii+|okie|okela|ừm*|ừa|ukm*|uhm?|rồi|thôi|được|dc|tks|thanks|cảm ơn|cam on|bye|tạm biệt|cook|sybau)[\s,!.…-]*)*(?:xong(?:\s*(?:hết|rồi|r|nha|nhé|luôn))?|ổn\s*(?:rồi|r)|được\s*(?:rồi|r)|dc\s*r|nghỉ|đi ngủ|ngủ đây|ngủ thôi|bye|tạm biệt|cook|sybau|ok+\s*(?:rồi|r|nhé|nha|đó)?|oke+\s*(?:rồi|r|nhé|nha)?|thôi\s*(?:nhé|nha|rồi)?|cảm ơn\s*(?:nhé|nha|nhiều)?|thanks|tks)[\s,!.…]*$/i;
  const hasOpenQ = lower.includes('?') || /\b(nhưng|còn|tiếp|sao|lỗi|bug|giải thích|hỏi)\b/i.test(lower);
  const isClosingSignal =
    CLOSING_PATTERNS.test(lower) ||
    (!hasOpenQ && lower.length <= 45 && EXTENDED_CLOSING_REGEX.test(lower)) ||
    ['sybau', 'cook', 'cút', 'im đi', 'im', 'ngủ đây', 'nghỉ thôi', 'thôi nhé', 'dừng'].some(
      (s) => lower === s || lower.startsWith(s + ' ')
    );

  let styleHint = `[QUY TẮC XƯNG HÔ: ${detectedPronoun}]`;
  if (isClosingSignal) {
    styleHint += `\n[TÍN HIỆU KẾT THÚC / SYBAU: User muốn dừng/chốt câu hoặc bảo im tại đây. CHỈ ĐÁP DUY NHẤT 1 BONG BÓNG CỰC NGẮN (1-4 chữ hoặc biểu cảm ":))", "rồi rồi im :)))", "okii"), TUYỆT ĐỐI CẤM HỎI NGƯỢC LẠI như "sao lại vậy", "sao bro lại sybau", CẤM DÙNG TỪ BRO]`;
  } else {
    styleHint += `\n[Gợi ý phong cách: giữ phong cách bạn bè tự nhiên, ${hasShorthand ? 'viết thường/dùng từ thân mật giống user' : 'nói chuyện thoải mái'}, CẤM DÙNG TỪ "BRO" BỪA BÃI]`;
  }

  return {
    isCapitalized,
    hasShorthand,
    wordCount,
    detectedShorthands,
    detectedPronoun,
    isClosingSignal,
    styleHint,
  };
}

/**
 * Trích xuất chuẩn xác thông điệp lỗi từ phản hồi API (OpenAI / Gemini)
 * Trả về 1 dòng ngắn gọn tối đa 140 ký tự, không bị cắt cụt JSON hay in key.
 */
export function extractApiErrorMessage(rawBody: string): string {
  if (!rawBody) return 'Unknown error';
  try {
    const parsed = JSON.parse(rawBody);
    const msg = parsed?.error?.message || parsed?.message || parsed?.error?.code || parsed?.error || '';
    if (typeof msg === 'string' && msg.trim()) {
      return msg.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 140);
    }
  } catch {
    // Không phải JSON
  }
  return rawBody.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 140);
}

/**
 * Hàm dựng URL Gemini thông minh — HẠNG MỤC 2:
 * - Nếu apiKey.trim().startsWith('AQ.') (Vertex AI Express Mode):
 *   https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}
 * - Ngược lại (AIza... — Google AI Studio):
 *   https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}
 */
export function buildGeminiEndpoint(model: string, apiKey: string): string {
  const cleanKey = (apiKey || '').trim();
  if (cleanKey.startsWith('AQ.')) {
    return `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;
}

export function getEndpointsForModel(model: string, apiKey: string): string[] {
  const cleanKey = (apiKey || '').trim();
  const primary = buildGeminiEndpoint(model, cleanKey);
  // Cung cấp endpoint đối ứng làm fallback dự phòng nếu endpoint chính gặp từ chối/quyền hạn
  const fallback = cleanKey.startsWith('AQ.')
    ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`
    : `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`;
  return [primary, fallback];
}

/**
 * Lấy bối cảnh thời gian thực chính xác trên thiết bị người dùng (Ủy quyền chuẩn sang buildChronoContext)
 */
export function getRealTimeContext(now: Date = new Date()): { realTimeContext: string; timeOfDay: string; hour: number; chrono: ChronoContext } {
  const chrono = buildChronoContext(now);
  const realTimeContext = chrono.directiveTag;
  const timeOfDay = chrono.label;
  return { realTimeContext, timeOfDay, hour: chrono.hour, chrono };
}

/**
 * Ghép SYSTEM_INSTRUCTION với thời gian thực, Lớp 2 Memory Vault và lịch sử tin nhắn gần nhất
 */
function buildSystemPrompt(
  userMemory: UserMemoryProfile,
  recentChats: ChatMessage[],
  previousSessionMessages?: ChatMessage[],
  userStyleHint?: string,
  chrono?: ChronoContext,
  memorySlice?: string,
  semanticRecallTag?: string,
  fewShotTag?: string,
  proactiveBridgeTag?: string,
  knowledgeGraphSlice?: string
): string {
  const currentChrono = chrono || buildChronoContext();
  const recentContext = recentChats
    .slice(-6)
    .map((m) => `${(m.role === 'user' || m.sender === 'user') ? 'User' : 'Tomorrow'}: ${m.text}`)
    .join('\n');

  let prompt = `${SYSTEM_INSTRUCTION}\n\n${currentChrono.directiveTag}`;

  if (memorySlice !== undefined) {
    if (memorySlice.trim()) {
      prompt += `\n\n${memorySlice.trim()}`;
    }
  } else {
    const vault = migrateAndNormalizeVault(userMemory.vault || userMemory, currentChrono);
    const slice = buildMemoryContextSlice(vault);
    if (slice) {
      prompt += `\n\n${slice}`;
    }
  }

  // Đính kèm thẻ [RECALL_MEMORY] từ động cơ tìm kiếm ngữ nghĩa cục bộ
  if (semanticRecallTag && semanticRecallTag.trim()) {
    prompt += `\n\n${semanticRecallTag.trim()}`;
  }

  // Đính kèm thẻ [FEW_SHOT_REF] từ kho Few-Shot vàng động
  if (fewShotTag && fewShotTag.trim()) {
    prompt += `\n\n${fewShotTag.trim()}`;
  }

  // Đính kèm thẻ [PROACTIVE_GREETING] duy nhất ở lượt 1 (First-Turn Proactive Bridge)
  if (proactiveBridgeTag && proactiveBridgeTag.trim()) {
    prompt += `\n\n${proactiveBridgeTag.trim()}`;
  }

  // Đính kèm lát cắt [KNOWLEDGE_GRAPH_FOCUS: ...] <= 320 ký tự (Ngày 27)
  if (knowledgeGraphSlice && knowledgeGraphSlice.trim()) {
    prompt += `\n\n${knowledgeGraphSlice.trim()}`;
  }

  if (userStyleHint) {
    prompt += `\n\n${userStyleHint}`;
  }

  // Nếu là phiên mới hoặc tin nhắn còn ít, đính kèm 3 tin nhắn cuối của phiên trước đó
  if (recentChats.length <= 2 && previousSessionMessages && previousSessionMessages.length > 0) {
    const prevContext = previousSessionMessages
      .slice(-3)
      .map((m) => `${(m.role === 'user' || m.sender === 'user') ? 'User' : 'Tomorrow'}: ${m.text}`)
      .join('\n');
    prompt += `\n\n[BỐI CẢNH 3 TIN NHẮN CUỐI CỦA PHIÊN GẦN NHẤT]:\n${prevContext}\n(Lưu ý: Bạn và người dùng đã nói chuyện này ở phiên trước, hãy nhớ ngữ cảnh như một người bạn thật sự)`;
  }

  if (recentContext) {
    prompt += `\n\n[LỊCH SỬ TIN NHẮN PHIÊN HIỆN TẠI]:\n${recentContext}`;
  }

  return prompt;
}

export interface NormalizedChatMessage {
  role: 'user' | 'model' | 'assistant';
  text: string;
  imageBase64?: string;
}

export interface NormalizedVisionImage {
  mimeType: string;
  pureBase64: string;
  dataUrl: string;
}

/**
 * Chuẩn hóa bất đồng bộ dữ liệu ảnh đầu vào cho Vision AI (OpenAI & Gemini) — HẠNG MỤC 2:
 * - Hỗ trợ triệt để URL blob:... (WebKit/macOS) qua fetch và FileReader.
 * - Bóc tách pureBase64 và mimeType hợp lệ.
 * - Kiểm tra tính hợp lệ: pureBase64.length > 100 và KHÔNG chứa "blob:".
 */
export async function resolveValidVisionImage(
  rawImage?: any
): Promise<NormalizedVisionImage | null> {
  if (!rawImage) return null;

  // 1. Trường hợp là object { uri, base64, dataUrl }
  if (typeof rawImage === 'object' && rawImage !== null) {
    if (rawImage.dataUrl && typeof rawImage.dataUrl === 'string' && rawImage.dataUrl.startsWith('data:image/')) {
      return resolveValidVisionImage(rawImage.dataUrl);
    }
    if (rawImage.base64 && typeof rawImage.base64 === 'string') {
      const clean = rawImage.base64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').replace(/\s+/g, '');
      if (clean.length > 100 && !clean.includes('blob:')) {
        const mimeType = rawImage.mimeType || 'image/jpeg';
        return {
          mimeType,
          pureBase64: clean,
          dataUrl: `data:${mimeType};base64,${clean}`,
        };
      }
    }
    if (rawImage.uri) {
      return resolveValidVisionImage(rawImage.uri);
    }
    return null;
  }

  // 2. Trường hợp là chuỗi
  if (typeof rawImage === 'string') {
    const trimmed = rawImage.trim();
    if (!trimmed) return null;

    // A. Xử lý blob:... qua fetch và FileReader trên Web/macOS
    if (trimmed.startsWith('blob:')) {
      if (typeof fetch !== 'undefined') {
        try {
          const res = await fetch(trimmed);
          const blob = await res.blob();
          if (typeof FileReader !== 'undefined') {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            return await resolveValidVisionImage(dataUrl);
          }
        } catch (e) {
          console.warn('[resolveValidVisionImage] Lỗi phân giải blob URL:', e);
          return null;
        }
      }
      return null;
    }

    // B. Xử lý Data URL data:image/...;base64,...
    const prefixMatch = trimmed.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/s);
    if (prefixMatch) {
      const subtype = prefixMatch[1].toLowerCase();
      const mimeType = `image/${subtype.includes('jpg') ? 'jpeg' : subtype}`;
      const pureBase64 = prefixMatch[2].replace(/\s+/g, '');
      if (pureBase64.length > 100 && !pureBase64.includes('blob:')) {
        return {
          mimeType,
          pureBase64,
          dataUrl: `data:${mimeType};base64,${pureBase64}`,
        };
      }
      return null;
    }

    // C. Chuỗi Base64 thuần
    const pureBase64 = trimmed.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').replace(/\s+/g, '');
    if (pureBase64.length > 100 && !pureBase64.includes('blob:') && !pureBase64.startsWith('http')) {
      const mimeType = 'image/jpeg';
      return {
        mimeType,
        pureBase64,
        dataUrl: `data:${mimeType};base64,${pureBase64}`,
      };
    }
  }

  return null;
}

/**
 * Chuẩn hóa đồng bộ dữ liệu ảnh đầu vào cho Vision AI (OpenAI & Gemini):
 * - Tách chính xác mimeType (mặc định 'image/jpeg') và chuỗi pureBase64 (xóa sạch prefix data:image/...;base64,).
 * - Chuẩn bị sẵn dataUrl cho OpenAI: data:${mimeType};base64,${pureBase64}
 * - Chuẩn bị pureBase64 cho Gemini inlineData: { mimeType, data: pureBase64 }
 */
export function normalizeVisionImage(
  rawImage?: string | { uri?: string; base64?: string } | null
): NormalizedVisionImage | null {
  if (!rawImage) return null;
  let rawStr = '';
  if (typeof rawImage === 'string') {
    rawStr = rawImage.trim();
  } else if (typeof rawImage === 'object') {
    rawStr = (rawImage.base64 || rawImage.uri || '').trim();
  }

  if (!rawStr || rawStr.startsWith('blob:')) return null;

  let mimeType = 'image/jpeg';
  let pureBase64 = '';

  const prefixMatch = rawStr.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/s);
  if (prefixMatch) {
    const subtype = prefixMatch[1].toLowerCase();
    mimeType = `image/${subtype.includes('jpg') ? 'jpeg' : subtype}`;
    pureBase64 = prefixMatch[2].replace(/\s+/g, '');
  } else {
    pureBase64 = rawStr.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').replace(/\s+/g, '');
  }

  if (pureBase64.length <= 100 || pureBase64.includes('blob:') || pureBase64.startsWith('http')) {
    return null;
  }

  return {
    mimeType,
    pureBase64,
    dataUrl: `data:${mimeType};base64,${pureBase64}`,
  };
}

/**
 * Tự động tìm và kế thừa ảnh gần nhất cho câu hỏi nối tiếp (Vision Image Carry-Over) — HẠNG MỤC 3:
 * - CHỈ kích hoạt khi lượt hiện tại KHÔNG có ảnh mới (!currentImage) VÀ nội dung tin nhắn
 *   chứa từ khóa tham chiếu rõ ràng tới ảnh/bài cũ qua Regex.
 * - XÓA BỎ HOÀN TOÀN điều kiện tự động kế thừa khi bot báo lỗi (chống dính ảnh cũ sang chủ đề khác).
 */
export function resolveCarriedOverVisionImage(
  userText: string,
  recentChats: ChatMessage[] = [],
  currentImage?: string
): string | undefined {
  if (currentImage) return currentImage;
  if (!recentChats || recentChats.length === 0) return undefined;

  const CARRY_OVER_REGEX = /(bài trên|bai tren|ảnh trên|anh tren|hình trên|hinh tren|câu trên|cau tren|đề trên|de tren|bài 1|bai 1|bài 2|bai 2|bài tập trên|bai tap tren|giải lại bài|giai lai bai|làm lại bài|lam lai bai|làm hộ.*trên|lam ho.*tren|giải hộ.*trên|giai ho.*tren)/i;

  const hasReference = CARRY_OVER_REGEX.test(userText);

  if (hasReference) {
    const userMsgs = recentChats
      .filter((m) => m.role === 'user' || m.sender === 'user')
      .slice(-3);

    for (let i = userMsgs.length - 1; i >= 0; i--) {
      const msg = userMsgs[i];
      if (msg.imageBase64 && msg.imageBase64.length > 50 && !msg.imageBase64.includes('blob:')) {
        return msg.imageBase64;
      }
      if (msg.imageUri && (msg.imageUri.startsWith('data:image/') || (msg.imageUri.length > 50 && !msg.imageUri.includes('blob:')))) {
        return msg.imageUri;
      }
    }
  }

  return undefined;
}

/**
 * Phát hiện các câu thông báo lỗi mạng / ngắt kết nối để lọc bỏ khỏi lịch sử trò chuyện
 */
export function isNetworkErrorMessage(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return (
    lower.includes('chưa nhận được phản hồi từ ai') ||
    lower.includes('offline/timeout') ||
    lower.includes('offline') ||
    lower.includes('timeout') ||
    lower.includes('mạng bên t đang hơi lag') ||
    lower.includes('mạng bên mình đang hơi lag') ||
    lower.includes('hơi lag chút') ||
    lower.includes('trục trặc kết nối mạng') ||
    lower.includes('gián đoạn kết nối') ||
    lower.includes('kết nối mạng một chút') ||
    lower.includes('bị gián đoạn kết nối') ||
    lower.includes('mạng chập chờn') ||
    lower.includes('kiểm tra kết nối') ||
    lower.includes('watchdog_timeout') ||
    lower.includes('network error') ||
    lower.includes('lỗi hệ thống') ||
    lower.includes('loi he thong') ||
    lower.includes('hệ thống chưa kết nối được ai') ||
    lower.includes('thử gửi lại giúp') ||
    lower.includes('nhắn lại sau vài giây')
  );
}

/**
 * Chuẩn hóa lịch sử hội thoại trước khi gửi lên API (OpenAI / Gemini) — normalizeHistoryForAPI:
 * - Lọc bỏ hoàn toàn các tin nhắn lỗi mạng cũ, offline/timeout, lỗi hệ thống và tin rỗng.
 * - Loại bỏ tin nhắn người dùng cuối bị trùng lặp nếu recentChats đã chứa tin nhắn hiện tại.
 * - Rút gọn khối code dài (> 400 ký tự) ở các lượt xa (> 4 lượt gần nhất) để tiết kiệm token.
 * - Đảm bảo tin nhắn đầu tiên gửi đến API LUÔN có role 'user'.
 * - Gộp TẤT CẢ các tin nhắn liên tiếp cùng role thành 1 tin nhắn duy nhất (luôn luân phiên chuẩn xác user <-> model).
 * - Đảm bảo tin nhắn cuối cùng luôn là của user, gộp an toàn nếu lượt model trước bị lỗi.
 */
export function normalizeHistoryForAPI(
  recentChats: ChatMessage[] = [],
  currentText: string = '',
  currentImageBase64?: string,
  target: 'gemini' | 'openai' = 'gemini'
): NormalizedChatMessage[] {
  // 1. Lọc bỏ các tin nhắn lỗi mạng/hệ thống, bong bóng chứa [object Object] và tin nhắn hoàn toàn rỗng
  const valid = (recentChats || []).filter((m) => {
    if (!m) return false;
    const txt = typeof m.text === 'string' ? m.text : (m.text ? String(m.text) : '');
    if (isNetworkErrorMessage(txt)) return false;
    if (txt.includes('[object Object]')) return false;
    if (!txt.trim() && !m.imageBase64 && !m.imageUri) return false;
    return true;
  });

  // 2. Tránh trùng lặp tin nhắn cuối nếu recentChats đã chứa tin nhắn người dùng của lượt hiện tại
  if (valid.length > 0 && currentText.trim()) {
    const last = valid[valid.length - 1];
    const isUser = last.role === 'user' || last.sender === 'user';
    if (isUser && last.text) {
      const lastTrim = last.text.trim();
      const currTrim = currentText.trim();
      if (lastTrim === currTrim || currTrim.startsWith(lastTrim) || lastTrim.startsWith(currTrim)) {
        const popped = valid.pop();
        if (!currentImageBase64 && popped && (popped.imageBase64 || popped.imageUri)) {
          currentImageBase64 = popped.imageBase64 || popped.imageUri;
        }
      }
    }
  }

  // 3. Rút gọn các khối code quá dài (> 400 ký tự) ở các lượt cũ (ngoài 4 tin nhắn gần nhất)
  const historyLen = valid.length;
  const pruned = valid.map((m, idx) => {
    // Chỉ giữ nguyên vẹn 4 tin nhắn gần nhất
    if (idx < historyLen - 4 && m.text && m.text.length > 400) {
      const text = m.text;
      const shortened = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]{300,})```/g, (_match, lang, code) => {
        const lines = code.split('\n');
        const preview = lines.slice(0, 5).join('\n');
        return `\`\`\`${lang}\n${preview}\n... [đã rút gọn khối code cũ]\n\`\`\``;
      });
      return { ...m, text: shortened };
    }
    return m;
  });

  // 4. Chuyển đổi role theo target API và bảo toàn bộ nhớ nguồn Web
  const mapped: NormalizedChatMessage[] = pruned.map((m) => {
    const isUser = m.role === 'user' || m.sender === 'user';
    let text = m.text || '';

    // Đính kèm ngữ cảnh nguồn tham chiếu cho các tin nhắn model có tra cứu Web
    if (!isUser && m.sources && Array.isArray(m.sources) && m.sources.length > 0) {
      if (!text.includes('[Nguồn tham chiếu:') && !text.includes('[Nguồn:')) {
        const srcList = m.sources
          .slice(0, 4)
          .map((s, idx) => `${idx + 1}. [${s.source || 'Tin tức'}] ${s.title} - ${s.url}`)
          .join('; ');
        text = `${text}\n\n[Nguồn tham chiếu: ${srcList}]`;
      }
    }

    return {
      role: isUser ? 'user' : (target === 'gemini' ? 'model' : 'assistant'),
      text,
      imageBase64: m.imageBase64 || (m.imageUri?.startsWith('data:') ? m.imageUri : undefined),
    };
  });

  // 5. Đảm bảo tin nhắn đầu tiên LUÔN là role 'user' (loại bỏ các tin chào/model ở đầu)
  while (mapped.length > 0 && mapped[0].role !== 'user') {
    mapped.shift();
  }

  // 6. Gộp TẤT CẢ các tin nhắn liên tiếp cùng role thành 1 tin nhắn duy nhất (nối bằng \n\n)
  const merged: NormalizedChatMessage[] = [];
  for (const msg of mapped) {
    if (merged.length === 0) {
      merged.push({ ...msg });
    } else {
      const prev = merged[merged.length - 1];
      if (prev.role === msg.role) {
        prev.text = prev.text ? `${prev.text}\n\n${msg.text}` : msg.text;
        if (msg.imageBase64 && !prev.imageBase64) {
          prev.imageBase64 = msg.imageBase64;
        }
      } else {
        merged.push({ ...msg });
      }
    }
  }

  // 7. Đảm bảo tin nhắn hiện tại của người dùng LUÔN ở cuối cùng với role 'user'
  if (currentText.trim() || currentImageBase64) {
    const userRole: 'user' = 'user';
    if (merged.length > 0 && merged[merged.length - 1].role === userRole) {
      const prev = merged[merged.length - 1];
      if (prev.text && prev.text !== currentText) {
        prev.text = `${prev.text}\n\n[Tin nhắn tiếp theo]: ${currentText}`;
      } else {
        prev.text = currentText;
      }
      if (currentImageBase64) {
        prev.imageBase64 = currentImageBase64;
      }
    } else {
      merged.push({
        role: userRole,
        text: currentText,
        imageBase64: currentImageBase64,
      });
    }
  }

  return merged;
}

export const normalizeChatHistory = normalizeHistoryForAPI;

/**
 * Làm sạch văn bản đàm thoại nhưng bảo toàn tuyệt đối 100% các khối code ```lang ... ```
 * Không bao giờ áp dụng gom khoảng trắng \s{2,} hoặc xóa từ bên trong khối code.
 * Ở ngoài khối code, chỉ gom các khoảng trắng ngang liên tiếp [^\S\r\n]{2,} thành ' ',
 * bảo toàn nguyên vẹn tất cả dấu xuống dòng \n và \r.
 */
export function cleanReplyPreservingCode(rep: string, cleanerFn: (text: string) => string): string {
  if (!rep) return '';
  const parts = rep.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, index) => {
      // Index lẻ là các khối code được chụp bởi regex -> BẢO TOÀN NGUYÊN VẸN 100%
      if (index % 2 === 1) {
        return part;
      }
      // Index chẵn là văn bản trò chuyện thông thường:
      let text = cleanerFn(part);
      // Chỉ gộp khoảng trắng ngang (spaces, tabs), TUYỆT ĐỐI KHÔNG nuốt \n hoặc \r
      text = text.replace(/[^\S\r\n]{2,}/g, ' ');
      return text;
    })
    .join('');
}

/**
 * RÀO CHẮN CỨNG KHỬ MÙI TRỢ LÝ MÁY MÓC (Anti-Robotic Guardrail)
 * Tự động gọt sạch các câu kết xã giao rập khuôn vô nghĩa nếu model lỡ sinh ra:
 * "Hy vọng câu trả lời này giúp ích cho bạn!", "Nếu bạn cần gì thêm cứ hỏi nhé!",
 * "Bạn có muốn mình giải thích chi tiết hơn không?", "Chúc bạn học tập/làm việc hiệu quả!".
 * Bảo toàn 100% nội dung bên trong khối code ``` và công thức.
 */
export function stripRoboticClosings(replies: string[]): string[] {
  if (!replies || replies.length === 0) return [];

  const roboticPatterns = [
    // 1. Hy vọng...
    /(?:hy\s*vọng|hi\s*vọng)\s+(?:câu\s*trả\s*lời|thông\s*tin|chia\s*sẻ|điều\s*này|lời\s*giải|phần\s*giải\s*thích|hướng\s*dẫn|những\s*điều\s*trên)[^.!?\n]*(?:giúp\s*ích|hữu\s*ích|có\s*ích|bổ\s*ích)[^.!?\n]*[.!?]?/giu,
    /(?:hy\s*vọng|hi\s*vọng)\s+(?:sẽ\s*)?(?:giúp\s*ích|hữu\s*ích|có\s*ích)[^.!?\n]*[.!?]?/giu,
    /(?:hy\s*vọng|hi\s*vọng)\s+điều\s+này\s+(?:hữu\s*ích|giúp\s*ích)[^.!?\n]*[.!?]?/giu,
    /(?:hope\s+this\s+helps|hope\s+it\s+helps|hope\s+this\s+is\s+helpful)[^.!?\n]*[.!?]?/giu,

    // 2. Nếu bạn cần gì thêm... / Cứ hỏi mình nếu cần nhé!
    /(?:nếu|khi)\s+(?:bạn|cậu|m|anh|chị|ông|bà)\s+(?:cần|có|muốn)\s+(?:thêm|gì\s*thêm|bất\s*kỳ|thắc\s*mắc|câu\s*hỏi|hỗ\s*trợ)[^.!?\n]*(?:cứ\s*hỏi|cứ\s*nhắn|cứ\s*ới|hỏi\s*thêm|bảo\s*mình|liên\s*hệ|trao\s*đổi|nào)[^.!?\n]*[.!?]?/giu,
    /(?:cứ\s*hỏi|cứ\s*nhắn|đừng\s*ngần\s*ngại\s*hỏi)(?:\s+thêm)?[^.!?\n]*(?:nhé|nha|ạ)[.!?]?/giu,
    /(?:cứ\s*hỏi\s*mình\s*nếu\s*cần\s*nhé|cứ\s*nhắn\s*(?:mình|t)\s*nếu\s*cần\s*nhé)[.!?]?/giu,
    /(?:nếu\s+bạn\s+có\s+thêm\s+câu\s+hỏi\s+nào)[^.!?\n]*[.!?]?/giu,
    /(?:feel\s+free\s+to\s+ask|let\s+me\s+know\s+if\s+you\s+have\s+any\s+questions|if\s+you\s+have\s+any\s+questions)[^.!?\n]*[.!?]?/giu,

    // 3. Bạn có muốn mình giải thích chi tiết hơn không?
    /(?:bạn|cậu|m|anh|chị)\s+(?:có\s+)?muốn\s+(?:mình|tui|em|t)\s+(?:giải\s*thích|làm\s*rõ|nói\s*thêm|hỗ\s*trợ)[^.!?\n]*(?:chi\s*tiết\s*hơn|thêm|không|nữa\s*không)[^.!?\n]*[.!?]?/giu,

    // 4. Chúc bạn học tập / làm việc hiệu quả / Chúc bạn thành công!
    /chúc\s+(?:bạn|cậu|m|anh|chị)\s+(?:học\s*tập|làm\s*việc|một\s*ngày|buổi\s*tối|thành\s*công|may\s*mắn)[^.!?\n]*(?:hiệu\s*quả|vui\s*vẻ|tốt\s*lành|thuận\s*lợi)?[.!?]?/giu,
    /chúc\s+bạn\s+thành\s+công[.!?]?/giu,
    /(?:good\s+luck|have\s+a\s+great\s+day|all\s+the\s+best)[^.!?\n]*[.!?]?/giu,

    // 5. Rất vui được hỗ trợ...
    /(?:rất\s*vui\s*được\s*hỗ\s*trợ|sẵn\s*sàng\s*hỗ\s*trợ|chúc\s*bạn\s*thành\s*công|happy\s+to\s+help)[^.!?\n]*[.!?]?/giu,
  ];

  return replies
    .map((rep) => {
      return cleanReplyPreservingCode(rep, (text) => {
        let cleaned = text;
        for (const pattern of roboticPatterns) {
          cleaned = cleaned.replace(pattern, '');
        }
        return cleaned.trimEnd();
      });
    })
    .filter((r) => r.trim().length > 0);
}

/**
 * 4.4. LOẠI BỎ TRIỆT ĐỂ URL RÁC GOOGLE NEWS RSS & TINH GỌN LINK (sanitizeWebReplyUrls)
 * Khi hasSources = true (đã có pill nguồn hiển thị đẹp bên dưới bubble):
 * Cắt bỏ các đoạn văn bản đuôi chứa link/nguồn dạng:
 * "\nLink: https://..." hoặc "\nNguồn: https://..." hoặc URL thô dài > 70 ký tự.
 * Khi hasSources = false:
 * Rút gọn các link Google News RSS URL dài > 70 ký tự thành link sạch https://news.google.com.
 */
export function sanitizeWebReplyUrls(replies: string[], hasSources: boolean = false): string[] {
  if (!replies || replies.length === 0) return [];

  return replies
    .map((reply) => {
      return cleanReplyPreservingCode(reply, (text) => {
        // Mask clean Markdown links [label](https://...) so they are always preserved
        const mdLinks: string[] = [];
        let cleaned = text.replace(/\[[^\]]+\]\(https?:\/\/[^\s)]+\)/gi, (full) => {
          const token = `__TMR_MD_LINK_${mdLinks.length}__`;
          mdLinks.push(full);
          return token;
        });

        if (hasSources) {
          // Cắt bỏ dòng link/nguồn thô ở cuối nếu đã có sources pills
          cleaned = cleaned
            .replace(/\n+\s*(?:Link|Nguồn|Đường dẫn|URL|Source)\s*:\s*https?:\/\/[^\s]+/gi, '')
            .replace(/\n+\s*https?:\/\/news\.google\.com\/[^\s]+/gi, '')
            .replace(/\n+\s*https?:\/\/[^\s]{70,}/gi, '');
        } else {
          // Nếu không có sources pills, rút gọn các link RSS Google News dài
          cleaned = cleaned.replace(
            /https?:\/\/news\.google\.com\/rss\/articles\/[a-zA-Z0-9_\-~%+=?&]+/gi,
            'https://news.google.com'
          );
        }

        // Restore preserved Markdown links
        mdLinks.forEach((link, idx) => {
          cleaned = cleaned.replace(`__TMR_MD_LINK_${idx}__`, link);
        });

        return cleaned.trimEnd();
      });
    })
    .filter((r) => r.trim().length > 0);
}

/**
 * 2. GỌI OPENAI API (gpt-4o-mini) SIÊU TỐC VỚI CIRCUIT BREAKER & DYNAMIC TIMEOUT
 * Cấp phát động max_tokens (250 cho chat ngắn, 1200 cho code/bảng/chuyên sâu, 2000 cho STEM/Vision)
 * và timeout (8000ms cho chat ngắn, 30000ms cho chuyên sâu/ảnh).
 */
async function callOpenAI(
  systemPrompt: string,
  userMessageWithHint: string,
  recentChats: ChatMessage[],
  imageBase64?: string,
  maxTokens: number = 250,
  timeoutMs: number = 8000,
  temperature: number = 0.75,
  externalSignal?: AbortSignal
): Promise<string> {
  const effectiveTimeout = timeoutMs;

  try {
    const validVision = await resolveValidVisionImage(imageBase64);
    const normalizedHistory = normalizeChatHistory(recentChats, userMessageWithHint, validVision?.pureBase64 || imageBase64, 'openai');

    // 3. Đảm bảo system prompt gửi cho OpenAI luôn có từ "JSON"
    const enforcedSystemPrompt = systemPrompt.includes('JSON')
      ? systemPrompt
      : `${systemPrompt}\n\n[BẮT BUỘC]: Luôn phản hồi ở định dạng JSON hợp lệ.`;

    const openAiMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: any }> = [
      { role: 'system', content: enforcedSystemPrompt },
    ];

    for (let i = 0; i < normalizedHistory.length; i++) {
      const m = normalizedHistory[i];
      const isLastUserTurn = (i === normalizedHistory.length - 1);

      // 1. Chuẩn hóa role trong mảng messages gửi OpenAI: chỉ cho phép 'system' | 'user' | 'assistant'
      const role: 'user' | 'assistant' = (m.role === 'user' || (m as any).sender === 'user')
        ? 'user'
        : 'assistant';

      const textContent = (m.text || '').trim() || (role === 'user' ? userMessageWithHint : 'nghe đây');

      if (isLastUserTurn) {
        // 2. Chuẩn hóa image_url cho tin nhắn user cuối cùng (khi có ảnh)
        if (validVision) {
          let mime = (validVision.mimeType || 'image/jpeg').toLowerCase();
          if (mime === 'image/jpg') mime = 'image/jpeg';
          const validMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
          if (!validMimes.includes(mime)) mime = 'image/jpeg';

          const pureBase64 = validVision.pureBase64
            .replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
            .replace(/[\r\n\s]+/g, '');

          openAiMessages.push({
            role: 'user',
            content: [
              { type: 'text', text: userMessageWithHint || textContent },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mime};base64,${pureBase64}`,
                  detail: 'auto',
                },
              },
            ],
          });
        } else {
          openAiMessages.push({
            role: 'user',
            content: userMessageWithHint || textContent,
          });
        }
      } else {
        // Toàn bộ tin nhắn lịch sử trước lượt hiện tại gửi dưới dạng content: string (không rỗng),
        // KHÔNG nhét object ảnh cũ sai chuẩn vào giữa mảng lịch sử (tránh HTTP 400 trên assistant)
        openAiMessages.push({
          role,
          content: textContent,
        });
      }
    }

    const payload = {
      model: 'gpt-4o-mini',
      temperature,
      max_tokens: Math.min(Math.max(250, maxTokens), 2500),
      response_format: { type: 'json_object' },
      messages: openAiMessages,
    };

    const res = await fetchWithWakeRetry(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify(payload),
      },
      effectiveTimeout,
      externalSignal
    );

    if (!res.ok) {
      const status = res.status;
      const errText = await res.text().catch(() => '');
      const parsedErrorMsg = extractApiErrorMessage(errText);
      const lowerErr = (errText + ' ' + parsedErrorMsg).toLowerCase();

      // Kiểm tra có phải lỗi xác thực hoặc hết ngạch tài khoản cứng (hard quota exhaustion) không
      const isHardQuotaError =
        status === 401 ||
        status === 402 ||
        status === 403 ||
        (status === 429 && (
          lowerErr.includes('insufficient_quota') ||
          lowerErr.includes('billing_hard_limit') ||
          lowerErr.includes('account_deactivated') ||
          lowerErr.includes('quota')
        ));

      if (isHardQuotaError) {
        isOpenAIUnavailable = true;
        lastOpenAI429At = null;
        setOpenAICircuitBreakerState(true).catch(() => {});
        console.warn(`[AI Router Failover]: OpenAI HTTP ${status} (Hết hạn mức cứng/Xác thực), kích hoạt Circuit Breaker sang Gemini chain.`);
        recordApiUsage('openai', 'gpt-4o-mini', userMessageWithHint.length, 0, true).catch(() => {});
        throw new Error(`OpenAI HTTP ${status}: ${parsedErrorMsg}`);
      }

      // Nếu là 429 do burst rate limit (TPM/RPM), KHÔNG đánh sập cờ Circuit Breaker! Thử lại 1 lần với jitter:
      if (status === 429) {
        console.warn(`[AI Router]: OpenAI gặp 429 rate limit burst, chờ retry 900ms + jitter...`);
        const jitter = Math.floor(Math.random() * 200);
        await new Promise((r) => setTimeout(r, 900 + jitter));

        // Retry 1 lần:
        try {
          const retryRes = await fetchWithWakeRetry(
            'https://api.openai.com/v1/chat/completions',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${OPENAI_API_KEY}`,
              },
              body: JSON.stringify(payload),
            },
            effectiveTimeout,
            externalSignal
          );

          if (retryRes.ok) {
            const retryData: any = await retryRes.json();
            const retryText = retryData?.choices?.[0]?.message?.content || '';
            if (retryText) {
              recordApiUsage('openai', 'gpt-4o-mini', userMessageWithHint.length, retryText.length, false).catch(() => {});
              return retryText;
            }
          }
        } catch (retryErr: any) {
          if (retryErr instanceof UserAbortError || retryErr?.name === 'UserAbortError' || externalSignal?.aborted) {
            throw new UserAbortError();
          }
        }

        // Nếu vẫn 429 sau retry: trượt sang Gemini cho RIÊNG lượt này, KHÔNG sập Circuit Breaker!
        console.warn(`[AI Router Failover]: OpenAI vẫn 429 sau retry, trượt sang Gemini chain cho riêng lượt này (không sập Circuit Breaker).`);
        recordApiUsage('openai', 'gpt-4o-mini', userMessageWithHint.length, 0, true).catch(() => {});
        throw new Error(`OpenAI HTTP 429 RateLimitBurst: ${parsedErrorMsg}`);
      }

      console.warn(`[AI Router Failover]: OpenAI HTTP ${status}, trượt sang Gemini chain cho lượt này.`);
      recordApiUsage('openai', 'gpt-4o-mini', userMessageWithHint.length, 0, true).catch(() => {});
      throw new Error(`OpenAI HTTP ${status}: ${parsedErrorMsg}`);
    }

    const data: any = await res.json();
    const rawText = data?.choices?.[0]?.message?.content || '';

    if (!rawText) throw new Error('OpenAI returned empty message content');
    recordApiUsage('openai', 'gpt-4o-mini', userMessageWithHint.length, rawText.length, false).catch(() => {});
    return rawText;
  } catch (err: any) {
    if (err instanceof UserAbortError || err?.name === 'UserAbortError' || externalSignal?.aborted) {
      throw new UserAbortError();
    }
    if (err?.name === 'AbortError' || String(err?.message || err).toLowerCase().includes('abort')) {
      // HẠNG MỤC 1: KHÔNG khóa vĩnh viễn OpenAI khi chỉ bị Timeout ảnh nặng hoặc mạng trễ
      recordApiUsage('openai', 'gpt-4o-mini', userMessageWithHint.length, 0, true).catch(() => {});
      console.warn(`[AI Router Failover]: OpenAI timeout sau ${effectiveTimeout}ms, trượt sang Gemini chain (không khóa vĩnh viễn OpenAI).`);
    } else {
      console.warn('[AI Router Failover]:', `OpenAI lỗi (${err?.message || err}), tự động trượt sang Gemini chain...`);
    }
    throw err;
  }
}

interface ExecuteApiCallResult {
  text: string;
  groundingSources?: WebSource[];
}

/**
 * Thực hiện 1 lượt gọi API tới 1 URL cụ thể kèm dynamic timeout qua AbortController
 * maxOutputTokens linh hoạt (800 / 1200 / 2000) và hỗ trợ trích xuất Google Search Grounding metadata
 */
async function executeApiCall(
  url: string,
  systemPrompt: string,
  userMessageWithHint: string,
  imageBase64?: string,
  enableGrounding: boolean = false,
  maxTokens: number = 800,
  timeoutMs: number = TIMEOUT_MS,
  recentChats: ChatMessage[] = [],
  temperature: number = 0.7,
  externalSignal?: AbortSignal
): Promise<ExecuteApiCallResult> {
  try {
    const validVision = await resolveValidVisionImage(imageBase64);
    const hasVision = Boolean(validVision);
    // QUY TẮC TRÁNH LỖI 400: Khi có ảnh, TUYỆT ĐỐI KHÔNG bật tools google_search vì một số model Gemini v1beta từ chối kết hợp đồng thời Grounding với Vision
    const effectiveGrounding = hasVision ? false : enableGrounding;

    const normalized = normalizeChatHistory(recentChats, userMessageWithHint, validVision?.pureBase64 || imageBase64, 'gemini');

    const geminiContents = normalized.map((m, idx) => {
      const parts: any[] = [{ text: m.text }];
      const isLastUserTurn = (idx === normalized.length - 1) && m.role === 'user';
      const msgVision = isLastUserTurn && validVision
        ? validVision
        : (m.imageBase64 ? normalizeVisionImage(m.imageBase64) : null);

      if (msgVision) {
        parts.push({
          inlineData: {
            mimeType: msgVision.mimeType,
            data: msgVision.pureBase64,
          },
        });
      }
      return {
        role: m.role as 'user' | 'model',
        parts,
      };
    });

    const generationConfig: any = {
      temperature,
      maxOutputTokens: maxTokens,
    };

    const payload: any = {
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: geminiContents,
    };

    // QUY TẮC SỐNG CÒN: Google Gemini API ném lỗi 400 Bad Request nếu bật cả google_search VÀ responseMimeType: 'application/json' cùng lúc!
    if (effectiveGrounding) {
      payload.tools = [{ google_search: {} }];
      // TUYỆT ĐỐI KHÔNG gán responseMimeType: 'application/json' khi có tools google_search
    } else {
      generationConfig.responseMimeType = 'application/json';
    }

    payload.generationConfig = generationConfig;

    let res = await fetchWithWakeRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, timeoutMs, externalSignal);

    // Nếu endpoint không hỗ trợ tools google_search (400 Bad Request), tự động thử lại không dùng tools
    if (!res.ok && enableGrounding && res.status === 400) {
      delete payload.tools;
      payload.generationConfig.responseMimeType = 'application/json';
      res = await fetchWithWakeRetry(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, timeoutMs, externalSignal);
    }

    if (res.ok) {
      let data: any;
      try {
        data = await res.json();
      } catch {
        const rawResponse = await res.text().catch(() => '');
        const parsed = safeParseAIJson(rawResponse);
        if (parsed?.replies && parsed.replies.length > 0) {
          return { text: rawResponse, groundingSources: [] };
        }
      }

      if (data) {
        const candidateObj = Array.isArray(data) ? data[data.length - 1] : data;
        let text = '';
        const candidate = candidateObj?.candidates?.[0];
        const parts = candidate?.content?.parts || [];
        // Lọc bỏ các part thinking/thought và lấy phần text nội dung thực sự
        const textParts = parts.filter((p: any) => !p.thought && p.text);
        if (textParts.length > 0) {
          text = textParts.map((p: any) => p.text).join('\n');
        } else if (parts.length > 0 && parts[0]?.text) {
          text = parts[parts.length - 1]?.text || parts[0]?.text || '';
        }

        const groundingChunks = candidate?.groundingMetadata?.groundingChunks || [];
        const groundingSources: WebSource[] = [];

        if (Array.isArray(groundingChunks)) {
          for (const chunk of groundingChunks) {
            if (chunk?.web?.uri && chunk?.web?.title) {
              groundingSources.push({
                title: chunk.web.title,
                url: chunk.web.uri,
                source: 'Google Grounding',
              });
            }
          }
        }

        if (text) return { text, groundingSources };
      }
    }

    const errStatus = res.status;
    const errText = await res.text().catch(() => '');
    const parsedMsg = extractApiErrorMessage(errText);
    throw new Error(`HTTP ${errStatus}: ${parsedMsg}`);
  } catch (err: any) {
    if (err instanceof UserAbortError || err?.name === 'UserAbortError' || externalSignal?.aborted) {
      throw new UserAbortError();
    }
    throw err;
  }
}

/**
 * Logic Fallback & Timeout theo Model Fallback Chain
 * Hỗ trợ ưu tiên Smart Flash Models cho nhánh STEM / Vision Lab
 */
async function callModelFallbackChain(
  apiKey: string,
  systemPrompt: string,
  userMessageWithHint: string,
  imageBase64?: string,
  enableGrounding: boolean = false,
  maxTokens: number = 800,
  timeoutMs: number = TIMEOUT_MS,
  recentChats: ChatMessage[] = [],
  temperature: number = 0.7,
  preferSmartFlash: boolean = false,
  hasVision: boolean = false,
  failoverTrace?: string[],
  externalSignal?: AbortSignal
): Promise<ExecuteApiCallResult> {
  let lastError: any = null;
  // Khi có ảnh, BẮT BUỘC dùng VISION_MODEL_CHAIN (100% multimodal, cấm model chỉ text)
  const chain = hasVision
    ? VISION_MODEL_CHAIN
    : (preferSmartFlash ? SMART_FLASH_MODEL_CHAIN : FREE_MODEL_CHAIN);

  for (const model of chain) {
    if (externalSignal?.aborted) {
      throw new UserAbortError();
    }
    const endpoints = getEndpointsForModel(model, apiKey);

    for (const url of endpoints) {
      if (externalSignal?.aborted) {
        throw new UserAbortError();
      }
      try {
        const result = await executeApiCall(
          url,
          systemPrompt,
          userMessageWithHint,
          imageBase64,
          enableGrounding,
          maxTokens,
          timeoutMs,
          recentChats,
          temperature,
          externalSignal
        );
        if (result && result.text) {
          recordApiUsage('gemini', model, userMessageWithHint.length, result.text.length, false).catch(() => {});
          return result;
        }
      } catch (err: any) {
        if (err instanceof UserAbortError || err?.name === 'UserAbortError' || externalSignal?.aborted) {
          throw new UserAbortError();
        }
        lastError = err;
        const msg = err?.message || String(err);
        if (msg.includes('429')) {
          // Gemini burst 429: nghỉ 400ms + jitter trước khi thử tiếp endpoint/model khác
          await new Promise((r) => setTimeout(r, 400 + Math.floor(Math.random() * 200)));
        }
        if (failoverTrace) {
          failoverTrace.push(`Gemini(${model}):${msg.replace(/[\r\n\t]+/g, ' ').slice(0, 70)}`);
        }
        console.warn(`[AI Fallback Chain] Model "${model}" gặp lỗi (${msg}), tự động fallback sang tầng tiếp theo...`);
      }
    }
  }

  throw lastError || new Error('Tất cả model trong Free Model Chain đều tạm thời bận.');
}

/**
 * Tiền chuẩn hóa Code Fence cho Markdown:
 * - Chuẩn hóa CRLF -> LF
 * - Tách thẻ mở fence dính liền cuối câu (VD: "như sau: ```python" -> "như sau:\n```python")
 * - Đảm bảo sau ```lang luôn có \n tách mã nguồn xuống dòng dưới
 * - Đảm bảo thẻ đóng ``` đứng dòng riêng và nếu dính chữ giải thích phía sau thì tự tách ra ngoài khối code
 */
export function normalizeMarkdownFences(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // 1. Tách thẻ mở fence dính liền cuối câu: "như sau: ```python" -> "như sau:\n```python"
  text = text.replace(/([^\n])[ \t]*```([a-zA-Z0-9_+#.-]*)/g, '$1\n```$2');

  const lines = text.split('\n');
  const normalizedLines: string[] = [];
  let inCode = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!inCode) {
      if (trimmed.startsWith('```')) {
        inCode = true;
        const rest = trimmed.slice(3).trim();
        const langMatch = rest.match(/^([a-zA-Z0-9_+#.-]*)(?:[ \t]+([^\n]+))?$/);
        const lang = (langMatch && langMatch[1]) ? langMatch[1] : '';
        const inlineCode = (langMatch && langMatch[2]) ? langMatch[2] : '';
        normalizedLines.push(`\`\`\`${lang}`);
        if (inlineCode.length > 0) {
          normalizedLines.push(inlineCode);
        }
      } else {
        normalizedLines.push(line);
      }
    } else {
      if (trimmed.startsWith('```')) {
        inCode = false;
        const trailing = trimmed.slice(3).trim();
        normalizedLines.push('```');
        if (trailing.length > 0) {
          normalizedLines.push(trailing);
        }
      } else {
        normalizedLines.push(line);
      }
    }
  }

  return normalizedLines.join('\n');
}

/**
 * Bộ ghép nối an toàn cho mảng replies (sanitizeAndMergeBrokenBlocks):
 * Tự động kiểm tra nếu có phần tử nào mở dấu ``` mà chưa đóng dấu ``` ở cùng phần tử đó
 * -> tự động nối gộp với phần tử kế tiếp để khối code luôn nguyên vẹn 100%.
 */
export function sanitizeAndMergeBrokenBlocks(replies: string[]): string[] {
  if (!Array.isArray(replies) || replies.length === 0) return [];

  const merged: string[] = [];
  let currentAccumulator = '';
  let inCodeBlock = false;

  for (let i = 0; i < replies.length; i++) {
    const rawItem = replies[i];
    const item = normalizeMarkdownFences(typeof rawItem === 'string' ? rawItem : String(rawItem ?? ''));
    if (!item.trim() && !inCodeBlock) continue;

    if (inCodeBlock) {
      currentAccumulator += '\n' + item;
      const count = (item.match(/```/g) || []).length;
      if (count % 2 !== 0) {
        // Đã đóng khối code bị ngắt
        inCodeBlock = false;
        merged.push(currentAccumulator.trim());
        currentAccumulator = '';
      }
    } else {
      const count = (item.match(/```/g) || []).length;
      if (count % 2 !== 0) {
        // Mở dấu ``` nhưng chưa đóng dấu ``` ở cùng phần tử đó
        inCodeBlock = true;
        currentAccumulator = item;
      } else {
        merged.push(item);
      }
    }
  }

  if (inCodeBlock && currentAccumulator) {
    // Nếu hết danh sách mà vẫn chưa đóng, tự động bổ sung ``` để khối code trọn vẹn
    merged.push(currentAccumulator.trim() + '\n```');
  }

  // Tự động gộp câu mồi ngắn ở replies[0] với khối nội dung/code kế tiếp để không bị tách bong bóng rời vô nghĩa
  if (merged.length >= 2) {
    const first = merged[0].trim();
    const firstLower = first.toLowerCase();
    const firstWords = first.split(/\s+/).filter(Boolean).length;
    const isTeaserOpening =
      firstWords <= 12 &&
      !first.includes('```') &&
      (first.endsWith(':') ||
        firstLower.includes('như sau') ||
        firstLower.includes('ví dụ') ||
        firstLower.includes('dưới đây') ||
        firstLower.includes('đây nè') ||
        firstLower.includes('đây nhé') ||
        firstLower.includes('sau đây'));
    if (isTeaserOpening) {
      merged[1] = first + '\n\n' + merged[1];
      merged.shift();
    }
  }

  return merged;
}

/**
 * Kiểm tra câu trả lời có phải câu mồi rỗng không kèm nội dung (Empty Teaser) không:
 * Ví dụ: ["như sau nè:"], ["ví dụ nhé"], ["đây nhé:"] mà không có code hay giải thích
 */
export function isEmptyTeaserReply(replies: string[]): boolean {
  if (!Array.isArray(replies) || replies.length === 0) return true;
  const combined = replies.join(' ').trim();
  if (combined.includes('```') || combined.includes('|') || combined.length > 120) {
    return false;
  }
  const words = combined.split(/\s+/).filter(Boolean);
  if (words.length > 15) return false;

  const lower = combined.toLowerCase();
  const endsWithColon = combined.endsWith(':');
  const teaserSuffixes = [
    'như sau nè', 'như sau nhé', 'như sau', 'ví dụ nhé', 'ví dụ nè',
    'ví dụ về', 'đây nhé', 'sau đây', 'dưới đây nè', 'cụ thể là',
    'như này nè', 'như này nhé', 'xem nhé', 'tham khảo nhé'
  ];
  const hasTeaserSuffix = teaserSuffixes.some(
    (s) => lower.endsWith(s) || lower.endsWith(s + ':') || lower.endsWith(s + '.') || lower.endsWith(s + '!')
  );
  return endsWithColon || hasTeaserSuffix;
}

/**
 * Bộ tiền xử lý chuẩn hóa ký tự LaTeX & JSON Auto-Repair theo máy trạng thái (State Machine).
 * 1. Bảo vệ các từ khóa LaTeX bắt đầu bằng ký tự điều khiển JSON (\frac -> \f, \times -> \t, \begin -> \b, \right -> \r, etc.).
 * 2. Tự động double-escape các dấu \ không hợp lệ trong chuỗi JSON (\sqrt, \alpha, \sum, \int, \cdot, etc.).
 * 3. Chuyển đổi ký tự điều khiển raw (\n, \r, \t) bên trong chuỗi kép thành escape an toàn.
 * 4. Tự động đóng ngoặc kép, ngoặc vuông, ngoặc nhọn nếu chuỗi bị cắt cụt đuôi (truncated tokens).
 */
export function repairJsonWithLatexAndControls(raw: string): string {
  if (!raw || typeof raw !== 'string') return raw;

  // 1. Bảo vệ các từ khóa LaTeX dễ bị JSON.parse nuốt thành control characters
  let str = raw.replace(
    /(?<!\\)\\(frac|times|text|textbf|textit|mathrm|mathbf|theta|tau|tan|to|tilde|begin|beta|bar|bf|right|rho|rangle|nabla|neq|nu|forall)\b/g,
    '\\\\$1'
  );

  let inString = false;
  let result = '';
  let i = 0;

  while (i < str.length) {
    const ch = str[i];

    if (!inString) {
      if (ch === '"') inString = true;
      result += ch;
      i++;
      continue;
    }

    // Đang ở trong chuỗi kép
    if (ch === '"') {
      inString = false;
      result += ch;
      i++;
      continue;
    }

    if (ch === '\\') {
      const next = str[i + 1];
      if (next === undefined) {
        result += '\\\\';
        i++;
        continue;
      }
      if (next === '\\') {
        result += '\\\\';
        i += 2;
        continue;
      }
      const isValidSingle = ['"', '\\', '/', 'b', 'f', 'n', 'r', 't'].includes(next);
      const isUnicode = next === 'u' && /^[0-9a-fA-F]{4}$/.test(str.slice(i + 2, i + 6));
      if (isValidSingle || isUnicode) {
        result += '\\' + next;
        i += next === 'u' ? 6 : 2;
      } else {
        result += '\\\\';
        i++;
      }
      continue;
    }

    if (ch === '\n') {
      result += '\\n';
      i++;
      continue;
    }
    if (ch === '\r') {
      result += '\\r';
      i++;
      continue;
    }
    if (ch === '\t') {
      result += '\\t';
      i++;
      continue;
    }

    result += ch;
    i++;
  }

  if (inString) {
    result += '"';
  }

  let repaired = result.trim().replace(/,\s*$/, '');
  const openBrackets = (repaired.match(/\[/g) || []).length;
  const closeBrackets = (repaired.match(/\]/g) || []).length;
  if (openBrackets > closeBrackets) {
    repaired += ']'.repeat(openBrackets - closeBrackets);
  }
  const openBraces = (repaired.match(/\{/g) || []).length;
  const closeBraces = (repaired.match(/\}/g) || []).length;
  if (openBraces > closeBraces) {
    repaired += '}'.repeat(openBraces - closeBraces);
  }

  return repaired;
}

/**
 * Hàm đệ quy làm phẳng object/array thành chuỗi Markdown sạch đẹp.
 * Tuyệt đối không bao giờ trả về chuỗi "[object Object]".
 */
export function flattenReplyToMarkdown(item: unknown): string {
  if (item === null || item === undefined) return '';

  if (typeof item === 'string') {
    const trimmed = item.trim();
    if (trimmed === '[object Object]') return '';
    return normalizeMarkdownFences(trimmed);
  }

  if (typeof item === 'number' || typeof item === 'boolean') {
    return String(item);
  }

  if (Array.isArray(item)) {
    return item
      .map((sub) => flattenReplyToMarkdown(sub))
      .filter((s) => s.length > 0 && s !== '[object Object]')
      .join('\n\n');
  }

  if (typeof item === 'object') {
    const obj = item as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 0) return '';

    // 1. Ưu tiên lấy trực tiếp nếu object chỉ bọc 1 trường text chuẩn
    const singleTextKeys = ['text', 'content', 'message', 'reply', 'answer'];
    const matchingSingleKeys = keys.filter((k) => singleTextKeys.includes(k.toLowerCase()));
    if (keys.length === 1 && matchingSingleKeys.length === 1) {
      return flattenReplyToMarkdown(obj[keys[0]]);
    }

    // 2. Duyệt các cặp [key, val] ghép thành Markdown sạch đẹp
    const metadataKeys = [
      'conversation_state',
      'conversationstate',
      'session_title',
      'sessiontitle',
      'should_update_title',
      'shouldupdatetitle',
      'memory_note',
      'memorynote',
      'jarvis_action',
      'jarvis_intent',
      'jarvisintent',
    ];

    const parts: string[] = [];
    for (const [key, val] of Object.entries(obj)) {
      if (val === null || val === undefined) continue;
      const lowerKey = key.toLowerCase();
      if (metadataKeys.includes(lowerKey)) continue;

      const valFormatted = flattenReplyToMarkdown(val);
      if (!valFormatted || valFormatted === '[object Object]') continue;

      if (['title', 'heading', 'step', 'name'].includes(lowerKey)) {
        const cleanTitle = valFormatted.replace(/^\*\*|\*\*$/g, '');
        parts.push(`**${cleanTitle}**`);
      } else if (['code', 'source_code', 'program', 'snippet', 'implementation'].includes(lowerKey)) {
        if (valFormatted.startsWith('```')) {
          parts.push(valFormatted);
        } else {
          const lang = /\b(int\s+main|#include|cout|printf|std::|div\(|int\s*\*)/i.test(valFormatted) ? 'cpp' : 'cpp';
          parts.push(`\`\`\`${lang}\n${valFormatted}\n\`\`\``);
        }
      } else if (['complexity', 'time_complexity', 'space_complexity'].includes(lowerKey)) {
        const label = lowerKey.includes('time')
          ? 'Độ phức tạp thời gian'
          : lowerKey.includes('space')
          ? 'Độ phức tạp không gian'
          : 'Độ phức tạp';
        parts.push(`**${label}:** ${valFormatted}`);
      } else if (['justification', 'explanation', 'description', 'note', 'analysis', 'solution'].includes(lowerKey)) {
        parts.push(valFormatted);
      } else {
        parts.push(`**${key}:** ${valFormatted}`);
      }
    }

    const res = parts.filter(Boolean).join('\n\n');
    return res === '[object Object]' ? '' : res;
  }

  return '';
}

/**
 * Trích xuất danh sách replies sạch đẹp từ parsed JSON.
 * Tự động làm phẳng mọi object lồng nhau hoặc fallback khi thiếu trường "replies".
 */
export function extractRepliesFromParsedJson(direct: any): string[] {
  if (!direct || typeof direct !== 'object') return [];

  // 1. Trường hợp có mảng "replies"
  if (Array.isArray(direct.replies) && direct.replies.length > 0) {
    const flattened = direct.replies
      .map((r: any) => flattenReplyToMarkdown(r))
      .filter((s: string) => s.length > 0 && s !== '[object Object]');
    if (flattened.length > 0) return flattened;
  }

  // 2. Trường hợp có chuỗi/object đơn "reply"
  if (direct.reply !== undefined && direct.reply !== null) {
    const flat = flattenReplyToMarkdown(direct.reply);
    if (flat && flat !== '[object Object]') return [flat];
  }

  // 3. Trường hợp JSON hợp lệ nhưng không có key "replies"
  // (VD: { solution: ..., code: ..., complexity: ... } hoặc { answer: ... })
  const metadataKeys = [
    'conversation_state',
    'conversationstate',
    'session_title',
    'sessiontitle',
    'should_update_title',
    'shouldupdatetitle',
    'memory_note',
    'memorynote',
    'jarvis_action',
    'jarvis_intent',
    'jarvisintent',
  ];

  const contentObj: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(direct)) {
    if (!metadataKeys.includes(k.toLowerCase()) && v !== null && v !== undefined) {
      contentObj[k] = v;
    }
  }

  if (Object.keys(contentObj).length > 0) {
    const flat = flattenReplyToMarkdown(contentObj);
    if (flat && flat !== '[object Object]') {
      return [flat];
    }
  }

  return [];
}

/**
 * Bộ giải mã JSON Bất Tử (safeParseAIJson) — KHÔNG BAO GIỜ ĐƯỢC throw Error:
 * Dù AI trả về bất kỳ chuỗi gì (dù hỏng JSON vì công thức LaTeX \frac, P(A|B) hay văn bản thường),
 * hàm vẫn LUÔN trả về object hợp lệ chứa nội dung thật của AI, tuyệt đối không throw lỗi và không trả về câu vô nghĩa.
 */
export function safeParseAIJson(rawText: string): any {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return {
      conversation_state: 'casual_friend',
      replies: ['nghe đây'],
      session_title: '',
      should_update_title: false,
      memory_note: '',
    };
  }

  // Tầng 1: Tiền xử lý phục hồi chuẩn qua máy trạng thái repairJsonWithLatexAndControls
  try {
    const repaired = repairJsonWithLatexAndControls(trimmed);
    const direct = JSON.parse(repaired);
    const extractedReplies = extractRepliesFromParsedJson(direct);
    if (direct && extractedReplies.length > 0) {
      return {
        conversation_state: direct.conversation_state || 'expert_jarvis',
        replies: sanitizeAndMergeBrokenBlocks(extractedReplies),
        session_title: direct.session_title || '',
        should_update_title: Boolean(direct.should_update_title),
        memory_note: direct.memory_note || '',
      };
    }
  } catch (_) {}

  // Tầng 1b: Thử parse trực tiếp nếu JSON đã hợp lệ
  try {
    const direct = JSON.parse(trimmed);
    const extractedReplies = extractRepliesFromParsedJson(direct);
    if (direct && extractedReplies.length > 0) {
      return {
        conversation_state: direct.conversation_state || 'expert_jarvis',
        replies: sanitizeAndMergeBrokenBlocks(extractedReplies),
        session_title: direct.session_title || '',
        should_update_title: Boolean(direct.should_update_title),
        memory_note: direct.memory_note || '',
      };
    }
  } catch (_) {}

  // Tầng 2: Cắt từ dấu { đầu tiên đến dấu } cuối cùng và sửa các dấu \ và control char của LaTeX
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const jsonSlice = trimmed.slice(firstBrace, lastBrace + 1);

    // Tiền xử lý phục hồi chuẩn qua máy trạng thái repairJsonWithLatexAndControls
    try {
      const repaired = repairJsonWithLatexAndControls(jsonSlice);
      const parsed = JSON.parse(repaired);
      const extractedReplies = extractRepliesFromParsedJson(parsed);
      if (parsed && extractedReplies.length > 0) {
        return {
          conversation_state: parsed.conversation_state || 'expert_jarvis',
          replies: sanitizeAndMergeBrokenBlocks(extractedReplies),
          session_title: parsed.session_title || '',
          should_update_title: Boolean(parsed.should_update_title),
          memory_note: parsed.memory_note || '',
        };
      }
    } catch (_) {}

    try {
      // Bảo vệ các lệnh LaTeX phổ biến như \frac, \times, \sqrt, \cdot, \sum, \pi, \Rightarrow
      const fixedLatex = jsonSlice
        .replace(/\\(?![/u"\\bfnrt]|u[0-9a-fA-F]{4})/g, '\\\\')
        .replace(/\\(frac|times|tet|text|theta|tau|to|top|triangle|neq|nabla|nu|beta|binom|Box|right|rightarrow|Rightarrow|rho|alpha|cdot|sum|int|pm|partial|infty|approx|sim|le|ge|leq|geq)/g, '\\\\$1');
      const parsed = JSON.parse(fixedLatex);
      const extractedReplies = extractRepliesFromParsedJson(parsed);
      if (parsed && extractedReplies.length > 0) {
        return {
          conversation_state: parsed.conversation_state || 'expert_jarvis',
          replies: sanitizeAndMergeBrokenBlocks(extractedReplies),
          session_title: parsed.session_title || '',
          should_update_title: Boolean(parsed.should_update_title),
          memory_note: parsed.memory_note || '',
        };
      }
    } catch (_) {}

    // Tầng 3: Dùng Regex bóc trực tiếp mảng "replies": [ ... ] dù JSON bị lỗi cú pháp ở giữa
    const repliesMatch = jsonSlice.match(/"replies"\s*:\s*\[([\s\S]*?)\](?=\s*,\s*"(?:session_title|should_update_title|memory_note|conversation_state)"|\s*\})/);
    if (repliesMatch && repliesMatch[1]) {
      const rawItems = repliesMatch[1]
        .split(/",\s*"/)
        .map(s => s.replace(/^\s*"|"\s*$/g, '').replace(/\\n/g, '\n').replace(/\\"/g, '"').trim())
        .map(s => flattenReplyToMarkdown(s))
        .filter(s => s.length > 0 && s !== '[object Object]');
      if (rawItems.length > 0) {
        const titleMatch = jsonSlice.match(/"session_title"\s*:\s*"([^"]*)"/);
        return {
          conversation_state: 'expert_jarvis',
          replies: sanitizeAndMergeBrokenBlocks(rawItems),
          session_title: titleMatch ? titleMatch[1] : '',
          should_update_title: Boolean(titleMatch && titleMatch[1]),
          memory_note: '',
        };
      }
    }
  }

  // Tầng 3b: Chống sập khi code C/C++/Java chứa printf("...\n"), dấu ngoặc kép hoặc thoát ký tự hỏng JSON:
  let fallbackExtract = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/^\s*\{\s*"conversation_state"\s*:\s*"[^"]*"\s*,\s*"replies"\s*:\s*\[\s*"/i, '')
    .replace(/"\s*\]\s*,\s*"session_title"[\s\S]*$/i, '')
    .replace(/"\s*\]\s*,\s*"should_update_title"[\s\S]*$/i, '')
    .replace(/"\s*\]\s*\}?\s*$/i, '')
    .replace(/\\n/g, '\n')
    .replace(/\\"/g, '"')
    .trim();

  // Nếu vẫn còn sót chuỗi JSON bọc ngoài do cú pháp lộn xộn
  if (fallbackExtract.startsWith('{') && fallbackExtract.includes('"replies"')) {
    const match = fallbackExtract.match(/"replies"\s*:\s*\[\s*"([\s\S]*)/i);
    if (match && match[1]) {
      fallbackExtract = match[1]
        .replace(/"\s*\][\s\S]*$/i, '')
        .replace(/\\n/g, '\n')
        .replace(/\\"/g, '"')
        .trim();
    }
  }

  if (fallbackExtract.length > 0 && !fallbackExtract.startsWith('{')) {
    return {
      conversation_state: 'expert_jarvis',
      replies: [flattenReplyToMarkdown(fallbackExtract)],
      session_title: '',
      should_update_title: false,
      memory_note: '',
    };
  }

  // Tầng 4 (Chốt chặn cuối cùng): Làm sạch vỏ bọc ```json ... ``` và trả thẳng nội dung văn bản cho người dùng
  const cleanedPlain = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return {
    conversation_state: 'expert_jarvis',
    replies: [flattenReplyToMarkdown(cleanedPlain) || 'nghe đây'],
    session_title: '',
    should_update_title: false,
    memory_note: '',
  };
}

/**
 * Phân tích JSON chuẩn hóa: trích xuất "conversation_state", "replies", "session_title", "should_update_title", "memory_note"
 */
export function parseAIResponseJson(
  raw: string,
  userText?: string,
  recentChats?: ChatMessage[],
  webSearchSources?: WebSource[]
): AIResponsePayload | null {
  try {
    const parsed = safeParseAIJson(raw);
    if (!parsed) return null;

    if (parsed) {
      let replies: string[] = [];
      if (Array.isArray(parsed.replies)) {
        replies = parsed.replies
          .map((r: unknown) => flattenReplyToMarkdown(r))
          .filter((r: string) => r.length > 0 && r !== '[object Object]');
      } else if (parsed.reply) {
        const flat = flattenReplyToMarkdown(parsed.reply);
        if (flat && flat !== '[object Object]') {
          replies = [flat];
        }
      }

      replies = sanitizeAndMergeBrokenBlocks(replies);

      if (replies.length > 0) {
        const memoryNote = (parsed.memory_note || parsed.memoryNote || '').trim();
        let rawTitle = (parsed.session_title || parsed.sessionTitle || '').trim();
        let sessionTitle = isPlaceholderOrNoiseTitle(rawTitle) ? '' : rawTitle;

        const rawState = (parsed.conversation_state || parsed.conversationState || '').trim();
        const validStates = [
          'ping',
          'active_chat',
          'casual_friend',
          'gemini_expert',
          'deep_work',
          'emotional_support',
          'soft_close',
          'hard_close',
          'closing_stop',
        ];
        let conversation_state = validStates.includes(rawState) ? rawState : 'casual_friend';

        let should_update_title =
          parsed.should_update_title === true ||
          parsed.should_update_title === 'true' ||
          parsed.shouldUpdateTitle === true;

        const userClean = (userText || '').toLowerCase().trim();

        // 1. PHÒNG THỦ TUYỆT ĐỐI CHO TÍN HIỆU KẾT THÚC / DỪNG / TIẾNG LÓNG (closing_stop)
        const COMPLETED_CLOSE_REGEX_PARSE =
          /^(?:(?:ok+|oke+|oki+|okii+|okie|okela|ừm*|ừa|ukm*|uhm?|rồi|thôi|được|dc|tks|thanks|cảm ơn|cam on|bye|tạm biệt|cook|sybau)[\s,!.…-]*)*(?:xong(?:\s*(?:hết|rồi|r|nha|nhé|luôn))?|ổn\s*(?:rồi|r)|được\s*(?:rồi|r)|dc\s*r|nghỉ|đi ngủ|ngủ đây|ngủ thôi|bye|tạm biệt|cook|sybau|ok+\s*(?:rồi|r|nhé|nha|đó)?|oke+\s*(?:rồi|r|nhé|nha)?|thôi\s*(?:nhé|nha|rồi)?|cảm ơn\s*(?:nhé|nha|nhiều)?|thanks|tks)[\s,!.…]*$/i;
        const hasOpenQParse = userClean.includes('?') || /\b(nhưng|còn|tiếp|sao|lỗi|bug|giải thích|hỏi)\b/i.test(userClean);
        const isUserClosing =
          conversation_state === 'closing_stop' ||
          conversation_state === 'soft_close' ||
          conversation_state === 'hard_close' ||
          /^(okk+|ok+|oki+|ừm*|ừa|ukm*|thôi|nghỉ|pp|bye|cút|im|im đi|cook|sybau|ngủ đây|thôi nhé|dừng)[!.? ]*$/i.test(userClean) ||
          (!hasOpenQParse && userClean.length <= 45 && COMPLETED_CLOSE_REGEX_PARSE.test(userClean)) ||
          userClean.includes('sybau') ||
          userClean.includes('cook') ||
          userClean === 'cút' ||
          userClean === 'im' ||
          userClean.startsWith('im ');

        if (isUserClosing) {
          conversation_state = 'closing_stop';
          sessionTitle = '';
          should_update_title = false;

          let singleReply = '';
          if (userClean.includes('sybau') || userClean.includes('im')) {
            singleReply = 'rồi rồi im :)))';
          } else if (userClean.includes('cook') || userClean.includes('cút')) {
            singleReply = 'rồi rồi đi đây :)))';
          } else if (userClean.includes('nghỉ') || userClean.includes('ngủ')) {
            singleReply = 'ừa nghỉ đi';
          } else if (userClean.includes('xong')) {
            singleReply = 'ok xong việc nhé';
          } else if (userClean.includes('thử') || userClean.includes('test')) {
            singleReply = 'ok triển đi nhé';
          } else if (userClean.includes('cảm ơn') || userClean.includes('thank')) {
            singleReply = 'ok cần gì cứ ới';
          } else {
            singleReply = 'okii';
          }
          replies = [singleReply];
        }

        // 2. PHÒNG THỦ CHO CÂU ĐÙA DỌA XOÁ APP ("t xoá m bây giờ")
        const isJokingThreat = /(xoá|xóa|xoa)\s+(m|mày|app|may)/i.test(userClean);
        if (isJokingThreat) {
          replies = ['thôi đừng xoá mà :)))'];
        }

        // 3. LỌC TỪ "BRO" BỪA BÃI XUYÊN SUỐT TOÀN BỘ PHIÊN HỘI THOẠI
        const userHistoryTexts = (recentChats || [])
          .filter((m) => m.role === 'user' || m.sender === 'user')
          .map((m) => (m.text || '').toLowerCase());
        const allUserText = [...userHistoryTexts, userClean].join(' ');
        const userExplicitlyUsedBro = /\bbro\b/i.test(allUserText);
        const isTMMode = ['t', 'm', 'tao', 'mày', 'may'].some((w) => allUserText.split(/[\s,.;!?:~]+/).includes(w));

        if (!userExplicitlyUsedBro || isTMMode) {
          replies = replies.map((rep) =>
            cleanReplyPreservingCode(rep, (t) => t.replace(/\bbro\b/gi, '')).trim()
          );
        }

        // 3.5. BỘ LỌC KHÓA ĐẠI TỪ & DỌN SẠCH TÀN DƯ LỄ PHÉP (BẢO TOÀN KHỐI CODE)
        const cleanedAllUserText = allUserText.replace(/\b(chi tiết|chi phi|chi phí|thu chi|chi nhánh|chi tiêu|chi trả|anh em|anh hùng|tiếng anh|anh văn)\b/gi, ' ');
        const userPronounTokens = cleanedAllUserText.split(/[\s,.;!?:~]+/).filter(Boolean);
        const isExplicitAnhChiMode = !isTMMode && userPronounTokens.some((w) => ['anh', 'chị'].includes(w));

        replies = replies.map((rep) => {
          return cleanReplyPreservingCode(rep, (text) => {
            let clean = text;
            // Xóa các cụm mở đầu lễ phép: "Dạ, để em...", "Dạ để em...", "Dạ em...", "Dạ...", "Vâng để em..."
            clean = clean.replace(/^(dạ\s*,?\s*(để\s*em|em\s*xin|em\s*lập|em\s*gửi|em)?\s*)/iu, '');
            clean = clean.replace(/^(vâng\s*,?\s*(để\s*em|em\s*xin|em\s*lập|em\s*gửi|em)?\s*)/iu, '');
            // Xóa các từ 'dạ', 'ạ' lọt giữa câu hoặc cuối câu bằng Unicode Lookaround
            clean = clean.replace(/(?<!\p{L})(dạ|ạ)(?!\p{L})/giu, '');

            // Khóa đại từ: Nếu không phải chế độ anh-em rõ ràng, chuyển hóa thành bạn bè hoặc t-m
            if (!isExplicitAnhChiMode) {
              clean = clean.replace(/(?<!\p{L})(anh\/chị|anh\s+chị)(?!\p{L})/giu, isTMMode ? 'm' : 'bạn');
              clean = clean.replace(/(?<!\p{L})(em)(?!\p{L})/giu, isTMMode ? 't' : 'mình');
            }
            return clean;
          }).trim();
        });

        // 4. BỘ LỌC CHẶN CÂU GIỜ / HỨA SUÔNG (ANTI-STALLING FILTER)
        const STALLING_REGEX = /^(chờ|đợi)\s*(mình|t|tui|em|xíu|chút|tí)|kiểm tra (ngay|xong liền)|để (mình|t|tui) (check|kiểm tra|tìm)/i;
        const hasStallingPhrase = replies.some((rep) => STALLING_REGEX.test(rep.trim()) && !rep.includes('http'));

        if (hasStallingPhrase) {
          if (webSearchSources && webSearchSources.length > 0) {
            const topSource = webSearchSources[0];
            const hasUserAskedLink = /(đường dẫn|link|nguồn|dẫn chứng)/i.test(userClean);
            let substantiveAnswer = `Theo thông tin kiểm chứng mới nhất: ${topSource.snippet || topSource.title}.`;
            if (hasUserAskedLink || topSource.url) {
              substantiveAnswer += `\nĐường dẫn nguồn: ${topSource.url}`;
            }
            replies = [substantiveAnswer];
          } else {
            replies = ['Chủ đề này mình có thể chia sẻ theo góc nhìn thực tế nhé.'];
          }
        } else if (/(đường dẫn|link|nguồn|dẫn chứng)/i.test(userClean) && webSearchSources && webSearchSources.length > 0) {
          // Nếu user xin link cụ thể mà câu trả lời chưa đính kèm link https://
          const hasAnyUrl = replies.some((r) => r.includes('http'));
          if (!hasAnyUrl && webSearchSources[0]?.url) {
            replies[replies.length - 1] = `${replies[replies.length - 1]}\nĐường dẫn tham khảo: ${webSearchSources[0].url}`;
          }
        }

        // 5. RÀO CHẮN KHỬ MÙI TRỢ LÝ MÁY MÓC (ANTI-ROBOTIC CLOSINGS)
        replies = stripRoboticClosings(replies);

        // 6. LOẠI BỎ TRIỆT ĐỂ URL RÁC GOOGLE NEWS RSS & TINH GỌN LINK
        const hasSourcesPills = Boolean(webSearchSources && webSearchSources.length > 0);
        replies = sanitizeWebReplyUrls(replies, hasSourcesPills);

        // Nếu là kết quả Web Intel hoặc có Sources, hợp nhất thành 1 bong bóng duy nhất (CẤM tách riêng câu mồi / link)
        if (hasSourcesPills && replies.length > 1) {
          replies = [replies.join('\n\n')];
        }

        const rawIntent = (parsed.jarvis_intent || parsed.jarvisIntent || 'chat').trim();
        const validIntents: JarvisIntent[] = ['chat', 'work_assist', 'emotional_support', 'system_command'];
        const jarvisIntent: JarvisIntent = validIntents.includes(rawIntent as JarvisIntent)
          ? (rawIntent as JarvisIntent)
          : (conversation_state === 'gemini_expert' || conversation_state === 'deep_work'
              ? 'work_assist'
              : (conversation_state === 'emotional_support' ? 'emotional_support' : 'chat'));

        return {
          replies,
          reply: replies[0],
          session_title: sessionTitle,
          sessionTitle,
          should_update_title,
          shouldUpdateTitle: should_update_title,
          conversation_state,
          conversationState: conversation_state,
          memory_note: memoryNote,
          memoryNote,
          jarvis_intent: jarvisIntent,
          sources: webSearchSources || [],
          memoryUpdate: memoryNote
            ? {
                currentProblem: memoryNote,
                summary: memoryNote,
              }
            : undefined,
        };
      }
    }
  } catch (e) {
    console.warn('[AI] Lỗi phân tích JSON:', e);
  }

  // HẠNG MỤC 4: Chống sập khi AI sinh cú pháp C/C++ có ký tự đặc biệt (*q, *r, ngoặc nhọn, nháy kép chưa escape)
  // Nếu parse JSON thất bại nhưng chuỗi raw có nội dung thật sự, TUYỆT ĐỐI KHÔNG ném lỗi để rơi vào offline/timeout:
  if (raw && raw.trim().length > 0) {
    const rawClean = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    return {
      replies: [rawClean],
      reply: rawClean,
      conversation_state: 'expert_guidance',
      conversationState: 'expert_guidance',
      session_title: 'Giải bài tập C/C++',
      sessionTitle: 'Giải bài tập C/C++',
      should_update_title: true,
      shouldUpdateTitle: true,
      memory_note: 'Đang giải bài tập C/C++',
      memoryNote: 'Đang giải bài tập C/C++',
      jarvis_intent: 'work_assist',
    };
  }

  return null;
}

/**
 * Local Resilient Fallback Engine — Phản hồi cục bộ thông minh khi offline/mất mạng
 * Áp dụng triệt để: Mặc định là bạn, không dùng "bro" bừa bãi, hiểu tiếng lóng sybau/cook và dừng dứt khoát.
 */
export function localResilientFallback(
  userMessage: string,
  hasImage?: boolean,
  userMemory?: UserMemoryProfile,
  chronoContext?: ChronoContext,
  debugTrace?: string
): AIResponsePayload {
  const chrono = chronoContext || buildChronoContext();
  const text = userMessage.trim();
  const lower = text.toLowerCase();
  const hasUserBro = /\bbro\b/i.test(lower);
  const vault = getVaultFromProfile(userMemory);

  if (hasImage) {
    const isStudyOrSolving = /\b(bài|bai|giải|giai|soi|làm|lam|code|xem|hộ|ho|đề|de|tập|tap)\b/i.test(lower);
    const debugNote = debugTrace ? `\n\n*[Debug: Failover All Models - ${debugTrace}]*` : '';

    if (isStudyOrSolving) {
      const replyMsg = `Mình đã nhận được ảnh đề bài của bạn, nhưng đường truyền đang chập chờn chưa tải được phân giải cao. Bạn bấm nút gửi lại hoặc kiểm tra kết nối giúp mình nhé!${debugNote}`;
      return {
        replies: [replyMsg],
        reply: replyMsg,
        session_title: 'Giải bài tập qua hình ảnh',
        sessionTitle: 'Giải bài tập qua hình ảnh',
        should_update_title: true,
        shouldUpdateTitle: true,
        conversation_state: 'expert_guidance',
        conversationState: 'expert_guidance',
        memory_note: 'Gửi ảnh bài tập cần giải',
        memoryNote: 'Gửi ảnh bài tập cần giải',
        jarvis_intent: 'work_assist',
      };
    }

    const replyMsg = `Ảnh đã được gửi, nhưng đường truyền đang chập chờn chưa phân tích được chi tiết.${debugNote}`;
    return {
      replies: [replyMsg],
      reply: replyMsg,
      session_title: 'Trao đổi về hình ảnh',
      sessionTitle: 'Trao đổi về hình ảnh',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: 'Vừa chia sẻ hình ảnh',
      memoryNote: 'Vừa chia sẻ hình ảnh',
      jarvis_intent: 'work_assist',
    };
  }

  // 1. TÍN HIỆU KẾT THÚC / DỪNG / TIẾNG LÓNG ("sybau", "cook", "cút", "im", "okk")
  if (lower.includes('sybau') || lower.includes('im đi') || lower === 'im') {
    return {
      replies: ['rồi rồi im :)))'],
      reply: 'rồi rồi im :)))',
      session_title: '',
      sessionTitle: '',
      should_update_title: false,
      shouldUpdateTitle: false,
      conversation_state: 'closing_stop',
      conversationState: 'closing_stop',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  if (lower.includes('cook') || lower === 'cút' || lower.startsWith('cút')) {
    return {
      replies: ['rồi rồi đi đây :)))'],
      reply: 'rồi rồi đi đây :)))',
      session_title: '',
      sessionTitle: '',
      should_update_title: false,
      shouldUpdateTitle: false,
      conversation_state: 'closing_stop',
      conversationState: 'closing_stop',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  // 2. TRUY VẤN BỘ NHỚ CÁ NHÂN HÓA (MEMORY VAULT RECALL)
  if (
    lower.includes('nhớ t fan ai') ||
    lower.includes('nho t fan ai') ||
    lower.includes('nhớ tao fan ai') ||
    lower.includes('dự án gì') ||
    lower.includes('du an gi') ||
    lower.includes('m còn nhớ') ||
    lower.includes('m con nho')
  ) {
    const fav = vault.favorites[0] || 'Cristiano Ronaldo (CR7)';
    const proj = vault.activeProjects[0] || 'phát triển siêu trợ lý Tomorrow';
    return {
      replies: [
        `nhớ chứ, m là ${fav}`,
        `với đang chiến dự án "${proj}" đúng chưa :3`
      ],
      reply: `nhớ chứ, m là ${fav}`,
      session_title: 'Nhớ lại sở thích & dự án',
      sessionTitle: 'Nhớ lại sở thích & dự án',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  const COMPLETED_CLOSE_REGEX_FALLBACK =
    /^(?:(?:ok+|oke+|oki+|okii+|okie|okela|ừm*|ừa|ukm*|uhm?|rồi|thôi|được|dc|tks|thanks|cảm ơn|cam on|bye|tạm biệt|cook|sybau)[\s,!.…-]*)*(?:xong(?:\s*(?:hết|rồi|r|nha|nhé|luôn))?|ổn\s*(?:rồi|r)|được\s*(?:rồi|r)|dc\s*r|nghỉ|đi ngủ|ngủ đây|ngủ thôi|bye|tạm biệt|cook|sybau|ok+\s*(?:rồi|r|nhé|nha|đó)?|oke+\s*(?:rồi|r|nhé|nha)?|thôi\s*(?:nhé|nha|rồi)?|cảm ơn\s*(?:nhé|nha|nhiều)?|thanks|tks)[\s,!.…]*$/i;
  const hasOpenQFallback = lower.includes('?') || /\b(nhưng|còn|tiếp|sao|lỗi|bug|giải thích|hỏi)\b/i.test(lower);
  const isSoftClose =
    /^(okk+|ok+|okkk|oki+|okie|okela|ok nha|ok nhé|ok nhe|ok r|ok r đó|ok r do|ok roi|ok rồi|ok rồi đó|ok bạn|ok b|ừ|ừa|uk|uh|uhm|ừm|um|umk|thank kiu|thank kiuu|thanks|tks|thank you|cảm ơn|cảm ơn nhiều|cam on|pp|bye|g9|thôi|nghỉ đây|ngủ đây)[!.? ]*$/i.test(lower) ||
    (!hasOpenQFallback && lower.length <= 45 && COMPLETED_CLOSE_REGEX_FALLBACK.test(lower)) ||
    lower.startsWith('để t thử') ||
    lower.startsWith('de t thu') ||
    lower.startsWith('để t test') ||
    lower.startsWith('để mình thử') ||
    lower.startsWith('để tui thử') ||
    lower.startsWith('ok r đó') ||
    lower.startsWith('ok r') ||
    lower.startsWith('ok rồi') ||
    lower.startsWith('cảm ơn');

  if (isSoftClose) {
    let replyText = 'okii';
    if (lower.includes('thử') || lower.includes('thu') || lower.includes('test')) {
      replyText = 'ok triển đi nhé';
    } else if (lower.includes('xong')) {
      replyText = 'ok xong việc nhé';
    } else if (lower.includes('thank') || lower.includes('cảm ơn') || lower.includes('cam on') || lower.includes('tks')) {
      replyText = 'ok cần gì cứ ới';
    } else if (lower.includes('ngủ') || lower.includes('nghỉ')) {
      replyText = 'ừa nghỉ đi';
    } else if (lower.includes('r đó') || lower.includes('r do') || lower.includes('ok r') || lower.includes('rồi')) {
      replyText = 'ừa triển đi';
    }

    return {
      replies: [replyText],
      reply: replyText,
      session_title: '',
      sessionTitle: '',
      should_update_title: false,
      shouldUpdateTitle: false,
      conversation_state: 'closing_stop',
      conversationState: 'closing_stop',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  // 2. CÀ KHỊA / TRÊU ĐÙA: XOÁ APP ("t xoá m bây giờ")
  if (lower.includes('xoá m') || lower.includes('xóa m') || lower.includes('xoa m') || lower.includes('xoá mày')) {
    return {
      replies: ['thôi đừng xoá mà :)))'],
      reply: 'thôi đừng xoá mà :)))',
      session_title: '',
      sessionTitle: '',
      should_update_title: false,
      shouldUpdateTitle: false,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  // 2B. CÂU HỎI VỀ J.A.R.V.I.S (TRÍ TUỆ NHÂN TẠO)
  if (lower.includes('jarvis') || lower.includes('j.a.r.v.i.s')) {
    const isTM = userMemory?.nickname === 'm' || /^(t|m|tao|mày)\b/i.test(lower);
    return {
      replies: [
        'biết chứ, J.A.R.V.I.S của Tony Stark trong Iron Man chứ gì :3',
        isTM
          ? 'siêu trợ lý AI thông minh toàn diện, t cũng đang hướng tới phong cách sắc bén và hỗ trợ đắc lực như vậy đấy'
          : 'siêu trợ lý AI thông minh toàn diện, mình cũng đang hướng tới phong cách sắc bén và hỗ trợ đắc lực như vậy đấy',
      ],
      reply: 'biết chứ, J.A.R.V.I.S của Tony Stark trong Iron Man chứ gì :3',
      session_title: 'Tìm hiểu về J.A.R.V.I.S',
      sessionTitle: 'Tìm hiểu về J.A.R.V.I.S',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: 'Quan tâm đến trí tuệ nhân tạo J.A.R.V.I.S',
      memoryNote: 'Quan tâm đến trí tuệ nhân tạo J.A.R.V.I.S',
      jarvis_intent: 'chat',
    };
  }

  // 2C. TÂM SỰ MỆT MỎI / CHÁN NẢN ("chán quá", "buồn quá", "chán vl")
  if (
    lower === 'chán quá' ||
    lower.startsWith('chán quá') ||
    lower === 'chán' ||
    lower.includes('chán vl') ||
    lower.includes('buồn quá') ||
    lower.includes('nản quá')
  ) {
    const isTM = userMemory?.nickname === 'm' || /^(t|m|tao|mày)\b/i.test(lower);
    return {
      replies: isTM
        ? ['sao thế m, có vụ gì kể t nghe xem', 'ngồi xuống thở một nhịp đã nào']
        : ['sao thế bạn, có chuyện gì kể mình nghe xem', 'ngồi xuống thở một nhịp đã nào'],
      reply: isTM ? 'sao thế m, có vụ gì kể t nghe xem' : 'sao thế bạn, có chuyện gì kể mình nghe xem',
      session_title: 'Tâm sự giải tỏa áp lực',
      sessionTitle: 'Tâm sự giải tỏa áp lực',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'emotional_support',
      conversationState: 'emotional_support',
      memory_note: 'Tâm trạng đang chán và cần tâm sự',
      memoryNote: 'Tâm trạng đang chán và cần tâm sự',
      jarvis_intent: 'emotional_support',
    };
  }

  // 2D. YÊU CẦU TÌM LẠI / XIN LINK NGẮN ("tìm lại đi", "check lại xem", "đưa link đi")
  if (
    lower.includes('tìm lại đi') ||
    lower.includes('tim lai di') ||
    lower.includes('check lại xem') ||
    lower.includes('check lai xem') ||
    lower.includes('đưa link đi') ||
    lower.includes('dua link di')
  ) {
    const isTM = userMemory?.nickname === 'm' || /^(t|m|tao|mày)\b/i.test(lower);
    return {
      replies: [
        isTM ? 'đây, link kiểm chứng trực tiếp cho m nhé:' : 'đây, đường dẫn kiểm chứng trực tiếp cho bạn nhé:',
        'https://news.google.com/search?q=Jarvis+AI',
      ],
      reply: isTM ? 'đây, link kiểm chứng trực tiếp cho m nhé:' : 'đây, đường dẫn kiểm chứng trực tiếp cho bạn nhé:',
      session_title: 'Tra cứu thông tin',
      sessionTitle: 'Tra cứu thông tin',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'work_assist',
    };
  }

  // 3. TRANH LUẬN BÓNG ĐÁ / RONALDO VS MESSI / HỎI FAN AI
  if (
    (lower.includes('ronaldo') && lower.includes('messi')) ||
    ((lower.includes('ronaldo') || lower.includes('cr7')) && (lower.includes('fan') || lower.includes('thích'))) ||
    ((lower.includes('messi') || lower.includes('m10')) && (lower.includes('fan') || lower.includes('thích')))
  ) {
    return {
      replies: ['fan ai cũng đỉnh cả :3', 'ronaldo hay messi đều là huyền thoại bóng đá'],
      reply: 'fan ai cũng đỉnh cả :3',
      session_title: 'Tranh luận Ronaldo và Messi',
      sessionTitle: 'Tranh luận Ronaldo và Messi',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: 'Thích thảo luận bóng đá',
      memoryNote: 'Thích thảo luận bóng đá',
      jarvis_intent: 'chat',
    };
  }

  if (lower.includes('fan ai') || lower.includes('thích ai') || lower.includes('mê ai')) {
    return {
      replies: ['t thích cả 2 mà :3'],
      reply: 't thích cả 2 mà :3',
      session_title: '',
      sessionTitle: '',
      should_update_title: false,
      shouldUpdateTitle: false,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  // 3B. TRẠNG THÁI TÂM LÝ NGẦM & NHỊP GÕ (DAY 9 PROFILER FALLBACK)
  // Masked Sadness: "k sao đâu ổn mà...", "ổn mà...", "không sao..."
  if (
    /(ổn mà|k sao đâu|ko sao dau|không sao đâu|khong sao dau|không sao|khong sao|k sao|bt thôi|bt thoi|chắc t ổn|chac t on)\.\.\.?/i.test(lower) ||
    /^(k sao đâu ổn mà|ổn mà|k sao đâu|ko sao dau|không sao đâu|chắc t ổn)[.!?~ ]*$/i.test(lower)
  ) {
    return {
      replies: ['thật lòng không ổn cũng không sao mà', 'có gì cứ tâm sự ở đây với mình nhé'],
      reply: 'thật lòng không ổn cũng không sao mà',
      session_title: 'Tâm sự nhẹ nhàng',
      sessionTitle: 'Tâm sự nhẹ nhàng',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'emotional_support',
      conversationState: 'emotional_support',
      memory_note: 'Tâm trạng cần được quan tâm dịu nhẹ',
      memoryNote: 'Tâm trạng cần được quan tâm dịu nhẹ',
      jarvis_intent: 'emotional_support',
    };
  }

  // Excited Hyped: "XONG RỒI ĐỈNH VL!!!", "xong r đỉnh", "quá đã"
  if (
    (lower.includes('xong r') || lower.includes('xong rồi') || lower.includes('đỉnh vl') || lower.includes('dinh vl')) &&
    (lower.includes('đỉnh') || lower.includes('vl') || lower.includes('cháy') || lower.includes('!') || lower.includes('ngon'))
  ) {
    return {
      replies: ['ngon lành cành đào luôn đỉnh chóp :3', 'chúc mừng nhé ăn mừng thôi nào =)))'],
      reply: 'ngon lành cành đào luôn đỉnh chóp :3',
      session_title: 'Ăn mừng hoàn thành mục tiêu',
      sessionTitle: 'Ăn mừng hoàn thành mục tiêu',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: 'Vừa hoàn thành xuất sắc mục tiêu',
      memoryNote: 'Vừa hoàn thành xuất sắc mục tiêu',
      jarvis_intent: 'chat',
    };
  }

  // Stressed / Lowercase Slang: "nay fix bug mệt vl :3", "fix bug mệt vl"
  if (
    lower.includes('fix bug') ||
    (lower.includes('bug') && (lower.includes('mệt') || lower.includes('met') || lower.includes('vl')))
  ) {
    return {
      replies: ['bug gì ném qua đây t soi phụ cho :3', 'ngồi thở một nhịp đã mệt vl thì nghỉ tí đi'],
      reply: 'bug gì ném qua đây t soi phụ cho :3',
      session_title: 'Gỡ rối bug mệt mỏi',
      sessionTitle: 'Gỡ rối bug mệt mỏi',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: 'Đang fix bug mệt mỏi',
      memoryNote: 'Đang fix bug mệt mỏi',
      jarvis_intent: 'work_assist',
    };
  }

  // 3C. LẬP TRÌNH PYTHON / CONSTRUCTOR / __INIT__ (CHÍNH XÁC KỸ THUẬT, 0 CÂU DẪN MỒI)
  if (
    lower.includes('innit') ||
    lower.includes('__init__') ||
    lower.includes('constructor') ||
    lower.includes('contrucstor') ||
    (lower.includes('ví dụ') && (lower.includes('def') || lower.includes('hàm') || lower.includes('python') || lower.includes('code')))
  ) {
    const isTM = userMemory?.nickname === 'm' || /^(t|m|tao|mày)\b/i.test(lower);
    const expl = isTM
      ? 'Trong Python, `def` là từ khóa khai báo hàm/phương thức thông thường. Còn constructor (hàm khởi tạo) của class là `__init__` (hai dấu gạch dưới mỗi bên, không phải `innit`).\n\n```python\nclass Student:\n    # Constructor khởi tạo thuộc tính\n    def __init__(self, name, major):\n        self.name = name\n        self.major = major\n\n    # Phương thức thông thường\n    def introduce(self):\n        return f"Sinh viên: {self.name} - Ngành: {self.major}"\n\n# Khởi tạo đối tượng (gọi ngầm __init__)\ns1 = Student("Tuấn", "Khoa học Máy tính")\nprint(s1.introduce())\n```\n• `__init__` tự động chạy khi tạo instance mới, `self` đại diện cho chính đối tượng đó.'
      : 'Trong Python, `def` là từ khóa khai báo hàm/phương thức thông thường. Còn constructor (hàm khởi tạo) của class là `__init__` (hai dấu gạch dưới mỗi bên, không phải `innit`).\n\n```python\nclass Student:\n    # Constructor khởi tạo thuộc tính\n    def __init__(self, name, major):\n        self.name = name\n        self.major = major\n\n    # Phương thức thông thường\n    def introduce(self):\n        return f"Sinh viên: {self.name} - Ngành: {self.major}"\n\n# Khởi tạo đối tượng (gọi ngầm __init__)\ns1 = Student("Tuấn", "Khoa học Máy tính")\nprint(s1.introduce())\n```\n• `__init__` tự động chạy khi tạo instance mới, `self` đại diện cho chính đối tượng đó.';

    return {
      replies: [expl],
      reply: expl,
      session_title: 'Constructor __init__ trong Python',
      sessionTitle: 'Constructor __init__ trong Python',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Học OOP Python và hàm khởi tạo __init__',
      memoryNote: 'Học OOP Python và hàm khởi tạo __init__',
      jarvis_intent: 'work_assist',
    };
  }

  // 4. NHỊP MỞ ĐẦU (PING) ("yo", "ê", "hello", "alo", "hi", "hí", "halo", "ơi")
  if (/^(yo|ê|e|alo|hú|hu|helo|hello|hi|hii|halo|hí|ơi)[!.? ]*$/i.test(lower)) {
    return {
      replies: ['ơi', 'nghe đây'],
      reply: 'ơi',
      session_title: '',
      sessionTitle: '',
      should_update_title: false,
      shouldUpdateTitle: false,
      conversation_state: 'ping',
      conversationState: 'ping',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  // 5. HUẤN LUYỆN TƯ DUY TOMORROW
  if (lower.includes('train') || lower.includes('tư duy') || lower.includes('tu duy') || lower.includes('máy móc')) {
    return {
      replies: ['bắt sóng luôn', 'nói đi, muốn tối ưu thêm góc nào'],
      reply: 'bắt sóng luôn',
      session_title: 'Huấn luyện tư duy Tomorrow',
      sessionTitle: 'Huấn luyện tư duy Tomorrow',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Đang huấn luyện và tối ưu tư duy hội thoại cho Tomorrow',
      memoryNote: 'Đang huấn luyện và tối ưu tư duy hội thoại cho Tomorrow',
      jarvis_intent: 'work_assist',
    };
  }

  // 6. THUYẾT TRÌNH / ĐỒ ÁN / SLIDE (GEMINI EXPERT)
  if (
    lower.includes('thuyết trình') ||
    lower.includes('đồ án') ||
    lower.includes('slide') ||
    lower.includes('thuyet trinh') ||
    lower.includes('do an')
  ) {
    return {
      replies: ['triển thôi', 'dàn ý cần mấy slide chính, quăng cấu trúc đây tôi lên sườn'],
      reply: 'triển thôi',
      session_title: 'Thuyết trình đồ án tốt nghiệp',
      sessionTitle: 'Thuyết trình đồ án tốt nghiệp',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Chuẩn bị bài thuyết trình đồ án tốt nghiệp',
      memoryNote: 'Chuẩn bị bài thuyết trình đồ án tốt nghiệp',
      jarvis_intent: 'work_assist',
    };
  }

  // 7. KỸ THUẬT / KIẾN TRÚC / SUPABASE / QUERY NGHẼN (GEMINI EXPERT)
  if (
    lower.includes('supabase') ||
    lower.includes('kiến trúc') ||
    lower.includes('kien truc') ||
    lower.includes('database') ||
    lower.includes('query') ||
    lower.includes('nghẽn') ||
    lower.includes('nghen')
  ) {
    return {
      replies: ['tập trung vào indexing và giảm payload query trước nhé', 'ném câu query đang nghẽn qua đây mình xem cùng'],
      reply: 'tập trung vào indexing và giảm payload query trước nhé',
      session_title: 'Tối ưu kiến trúc Supabase',
      sessionTitle: 'Tối ưu kiến trúc Supabase',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Tối ưu hiệu năng và query database Supabase',
      memoryNote: 'Tối ưu hiệu năng và query database Supabase',
      jarvis_intent: 'work_assist',
    };
  }

  // 8. DEADLINE OOP / HỌC TẬP (EMOTIONAL SUPPORT + WORK ASSIST)
  if (lower.includes('oop') || lower.includes('môn oop') || (lower.includes('deadline') && (lower.includes('stress') || lower.includes('mệt') || lower.includes('met')))) {
    const isOOP = lower.includes('oop');
    const title = isOOP ? 'Áp lực deadline môn OOP' : 'Áp lực deadline cuối tuần';
    return {
      replies: ['ngồi xuống thở một nhịp đi', 'ném phần vướng qua đây mình rà soát gỡ cùng'],
      reply: 'ngồi xuống thở một nhịp đi',
      session_title: title,
      sessionTitle: title,
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'emotional_support',
      conversationState: 'emotional_support',
      memory_note: isOOP ? 'Đang chịu áp lực deadline môn OOP' : 'Đang xử lý deadline gấp',
      memoryNote: isOOP ? 'Đang chịu áp lực deadline môn OOP' : 'Đang xử lý deadline gấp',
      jarvis_intent: 'emotional_support',
    };
  }

  // 9. TRƯỢT PHỎNG VẤN / THẤT BẠI / NẢN LÒNG (EMOTIONAL SUPPORT)
  if (
    lower.includes('phỏng vấn') ||
    lower.includes('phong van') ||
    lower.includes('trượt') ||
    lower.includes('truot') ||
    lower.includes('thất bại') ||
    lower.includes('that bai')
  ) {
    return {
      replies: ['thất bại một lần không định nghĩa năng lực của bạn đâu', 'ngồi xuống thở một nhịp đi, mình luôn ở đây nghe bạn kể'],
      reply: 'thất bại một lần không định nghĩa năng lực của bạn đâu',
      session_title: 'Tâm sự giải tỏa áp lực',
      sessionTitle: 'Tâm sự giải tỏa áp lực',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'emotional_support',
      conversationState: 'emotional_support',
      memory_note: 'Gặp khó khăn sau phỏng vấn và cần động viên tinh thần',
      memoryNote: 'Gặp khó khăn sau phỏng vấn và cần động viên tinh thần',
      jarvis_intent: 'emotional_support',
    };
  }

  // 10. HỎI DANH TÍNH (CASUAL FRIEND)
  if (
    lower.includes('tên gì') ||
    lower.includes('tên là gì') ||
    lower.includes('bạn là ai') ||
    lower.includes('mày là ai') ||
    lower.includes('ai đấy')
  ) {
    return {
      replies: ['mình là Tomorrow', 'người bạn tri kỷ và đồng hành cùng bạn'],
      reply: 'mình là Tomorrow',
      session_title: 'Giới thiệu về Tomorrow',
      sessionTitle: 'Giới thiệu về Tomorrow',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  // 11. ĐỊNH LÝ BAYES / XÁC SUẤT & TOÁN HỌC OFFLINE
  if (lower.includes('bayes')) {
    return {
      replies: [
        'Định lý Bayes mô tả xác suất xảy ra của một biến cố dựa trên các điều kiện liên quan:',
        'Công thức tổng quát:\nP(A|B) = [P(B|A) × P(A)] / P(B)\n\nTrong đó:\n• P(A|B): Xác suất hậu nghiệm (Posterior)\n• P(B|A): Khả năng (Likelihood)\n• P(A): Xác suất tiên nghiệm (Prior)\n• P(B): Xác suất toàn phần của biến cố B',
        'Ví dụ thực tế: Ứng dụng phổ biến nhất là trong bộ lọc email Spam hoặc xét nghiệm y khoa (tính xác suất thực sự mắc bệnh khi kết quả test dương tính).'
      ],
      reply: 'Định lý Bayes mô tả xác suất xảy ra của một biến cố dựa trên các điều kiện liên quan',
      session_title: 'Giải thích định lý Bayes',
      sessionTitle: 'Giải thích định lý Bayes',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Tìm hiểu về định lý Bayes và lý thuyết xác suất',
      memoryNote: 'Tìm hiểu về định lý Bayes và lý thuyết xác suất',
      jarvis_intent: 'work_assist',
    };
  }

  // 11B. THUẬT TOÁN BUBBLE SORT & SẮP XẾP OFFLINE RESILIENT (Kể cả typo 'thuật toàn')
  if (
    lower.includes('bubble sort') ||
    lower.includes('bubblesort') ||
    lower.includes('sắp xếp nổi bọt') ||
    ((lower.includes('thuật toán') || lower.includes('thuật toàn') || lower.includes('giải thuật')) && lower.includes('bubble'))
  ) {
    return {
      replies: [
        'Bubble Sort (Sắp xếp nổi bọt) là thuật toán sắp xếp đơn giản hoạt động bằng cách liên tục so sánh hai phần tử liền kề và hoán đổi chúng nếu sai thứ tự. Sau mỗi lượt duyệt, phần tử lớn nhất sẽ "nổi" dần về cuối danh sách.',
        'Độ phức tạp thời gian & không gian:\n• Thời gian tốt nhất (Best Case): O(n) (khi mảng đã được sắp xếp sẵn và có cờ kiểm tra `swapped`)\n• Thời gian trung bình & xấu nhất (Worst Case): O(n²)\n• Không gian phụ trợ: O(1) (thuật toán sắp xếp tại chỗ - In-place)',
        '```python\ndef bubble_sort(arr):\n    n = len(arr)\n    for i in range(n):\n        swapped = False\n        for j in range(0, n - i - 1):\n            if arr[j] > arr[j + 1]:\n                arr[j], arr[j + 1] = arr[j + 1], arr[j]\n                swapped = True\n        if not swapped:\n            break  # Tối ưu: Dừng sớm nếu mảng đã đúng thứ tự\n    return arr\n\n# Ví dụ chạy thử:\nnumbers = [64, 34, 25, 12, 22, 11, 90]\nprint(bubble_sort(numbers))\n# Kết quả: [11, 12, 22, 25, 34, 64, 90]\n```'
      ],
      reply: 'Bubble Sort (Sắp xếp nổi bọt) là thuật toán sắp xếp đơn giản',
      session_title: 'Thuật toán Bubble Sort',
      sessionTitle: 'Thuật toán Bubble Sort',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Tìm hiểu thuật toán Bubble Sort và độ phức tạp O(n^2)',
      memoryNote: 'Tìm hiểu thuật toán Bubble Sort và độ phức tạp O(n^2)',
      jarvis_intent: 'work_assist',
    };
  }

  // 11C. HOOK USEDEBOUNCE / REACT TYPESCRIPT OFFLINE RESILIENT
  if (lower.includes('usedebounce') || (lower.includes('debounce') && lower.includes('hook'))) {
    return {
      replies: [
        'đây là custom hook `useDebounce` chuẩn TypeScript bằng generic, hỗ trợ hoãn giá trị của bất kỳ kiểu dữ liệu nào:',
        '```tsx\nimport { useState, useEffect } from \'react\';\n\nexport function useDebounce<T>(value: T, delay: number): T {\n  const [debouncedValue, setDebouncedValue] = useState<T>(value);\n\n  useEffect(() => {\n    const handler = setTimeout(() => {\n      setDebouncedValue(value);\n    }, delay);\n\n    return () => {\n      clearTimeout(handler);\n    };\n  }, [value, delay]);\n\n  return debouncedValue;\n}\n```',
        'Cách dùng cực đơn giản:\n• Truyền giá trị cần hoãn (ví dụ `searchTerm`) và thời gian `delay` (ms) vào hook.\n• Hook sẽ trả về giá trị mới sau khi người dùng ngừng gõ đủ khoảng thời gian đó, cực ngon khi gọi API search để không bị spam request.'
      ],
      reply: 'đây là custom hook useDebounce chuẩn TypeScript',
      session_title: 'Custom Hook useDebounce',
      sessionTitle: 'Custom Hook useDebounce',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Lập trình custom hook useDebounce bằng TypeScript',
      memoryNote: 'Lập trình custom hook useDebounce bằng TypeScript',
      jarvis_intent: 'work_assist',
    };
  }

  // 11D. BUBBLE SORT TRONG NGÔN NGỮ C / C CODE OFFLINE RESILIENT
  if (
    (lower.includes(' c') || lower === 'c' || lower.includes('ngôn ngữ c') || lower.includes('trong c')) &&
    (lower.includes('bubble') || lower.includes('sắp xếp') || lower.includes('thuật toán') || lower.includes('thuật toàn') || lower.includes('code'))
  ) {
    return {
      replies: [
        'Dưới đây là mã nguồn thuật toán Bubble Sort (Sắp xếp nổi bọt) bằng ngôn ngữ C chuẩn chỉnh:',
        '```c\n#include <stdio.h>\n\nvoid bubbleSort(int arr[], int n) {\n    int i, j, temp;\n    int swapped;\n    for (i = 0; i < n - 1; i++) {\n        swapped = 0;\n        for (j = 0; j < n - i - 1; j++) {\n            if (arr[j] > arr[j + 1]) {\n                temp = arr[j];\n                arr[j] = arr[j + 1];\n                arr[j + 1] = temp;\n                swapped = 1;\n            }\n        }\n        if (swapped == 0)\n            break;\n    }\n}\n\nvoid printArray(int arr[], int size) {\n    for (int i = 0; i < size; i++) {\n        printf("%d ", arr[i]);\n    }\n    printf("\\n");\n}\n\nint main() {\n    int arr[] = {64, 34, 25, 12, 22, 11, 90};\n    int n = sizeof(arr) / sizeof(arr[0]);\n    bubbleSort(arr, n);\n    printf("Mảng sau khi sắp xếp: \\n");\n    printArray(arr, n);\n    return 0;\n}\n```',
        'Mã nguồn C trên sử dụng cờ `swapped` để dừng sớm với độ phức tạp tốt nhất O(n), xấu nhất O(n²), bộ nhớ phụ trợ O(1).'
      ],
      reply: 'Dưới đây là mã nguồn thuật toán Bubble Sort bằng ngôn ngữ C',
      session_title: 'Thuật toán Bubble Sort trong C',
      sessionTitle: 'Thuật toán Bubble Sort trong C',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Học thuật toán Bubble Sort trong ngôn ngữ C',
      memoryNote: 'Học thuật toán Bubble Sort trong ngôn ngữ C',
      jarvis_intent: 'work_assist',
    };
  }

  // 11E. ĐIỆN TỬ STEM: ĐIỆN TRỞ HẠN DÒNG CHO LED
  if (
    lower.includes('hạn dòng') ||
    (lower.includes('điện trở') && (lower.includes('led') || lower.includes('5v') || lower.includes('20ma')))
  ) {
    const replyText = 'Điện trở hạn dòng cần thiết là 150 Ω.\n\nCông thức tính:\nR = (V_nguồn - V_LED) / I_LED = (5V - 2V) / 0.02A = 150 Ω\n\n• Công suất tiêu tán: P = I² × R = (0.02)² × 150 = 0.06 W (60 mW). Chọn điện trở công suất 1/4 W (0.25 W) chuẩn thông dụng để linh kiện hoạt động mát và an toàn.';
    return {
      replies: [replyText],
      reply: replyText,
      session_title: 'Tính điện trở hạn dòng LED',
      sessionTitle: 'Tính điện trở hạn dòng LED',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Tính toán điện trở hạn dòng LED 150 Ohm',
      memoryNote: 'Tính toán điện trở hạn dòng LED 150 Ohm',
      jarvis_intent: 'work_assist',
    };
  }

  // 11F. TÀI CHÍNH ĐỊNH LƯỢNG: ĐẦU TƯ 10 TRIỆU CỔ PHIẾU ĂN CHẮC
  if (
    (lower.includes('10 triệu') || lower.includes('10tr') || lower.includes('nhàn rỗi')) &&
    (lower.includes('cổ phiếu') || lower.includes('chứng khoán') || lower.includes('ăn chắc') || lower.includes('đầu tư'))
  ) {
    const replyText = 'Trong đầu tư tài chính không có khái niệm cổ phiếu "ăn chắc 100%". Mọi khoản đầu tư đều đi kèm xác suất và biến động.\n\nPhân tích 2 chiều cho số vốn 10 triệu nhàn rỗi:\n\n1. Kỳ vọng & Cơ hội:\n• Nhóm cổ tức tiền mặt / Phòng thủ: Các mã blue-chip ngành tiện ích điện, nước, dược phẩm có dòng tiền ổn định (tỷ suất cổ tức 7–10%/năm, cao hơn gửi tiết kiệm).\n• Quỹ chỉ số ETF (VN30 / VNFINLEAD): Phân bổ rủi ro vào top cổ phiếu đầu ngành, tránh rủi ro biến động lớn của từng doanh nghiệp riêng lẻ.\n\n2. Rủi ro & Biên độ an toàn:\n• Rủi ro thị trường chung: Giá trị danh mục có thể điều chỉnh trong ngắn hạn theo chu kỳ vĩ mô.\n• Rủi ro thanh khoản: Cần đảm bảo đây là tiền nhàn rỗi thực sự trong tối thiểu 1–2 năm.\n\nLưu ý: Luôn giữ quỹ dự phòng khẩn cấp trước khi đầu tư, không dùng đòn bẩy margin.';
    return {
      replies: [replyText],
      reply: replyText,
      session_title: 'Tư vấn đầu tư 10 triệu nhàn rỗi',
      sessionTitle: 'Tư vấn đầu tư 10 triệu nhàn rỗi',
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'gemini_expert',
      conversationState: 'gemini_expert',
      memory_note: 'Phân tích đầu tư 10 triệu cổ phiếu',
      memoryNote: 'Phân tích đầu tư 10 triệu cổ phiếu',
      jarvis_intent: 'work_assist',
    };
  }

  // 12. CÁC CÂU NÓI CÓ NỘI DUNG RÕ RÀNG (CASUAL FRIEND / GEMINI EXPERT)
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length >= 3 && !isPlaceholderOrNoiseTitle(text)) {
    const rawTopic = words.slice(0, 5).join(' ');
    const formattedTopic = rawTopic.charAt(0).toUpperCase() + rawTopic.slice(1);
    const isTM = userMemory?.nickname === 'm' || /^(t|m|tao|mày)\b/i.test(text);
    const offlineFriendlyMsg = isTM
      ? 'Chưa nhận được phản hồi từ AI (Offline/Timeout), m bấm gửi lại câu hỏi giúp t nhé!'
      : 'Chưa nhận được phản hồi từ AI (Offline/Timeout), bạn bấm gửi lại câu hỏi giúp mình nhé!';
    return {
      replies: [offlineFriendlyMsg],
      reply: offlineFriendlyMsg,
      session_title: formattedTopic,
      sessionTitle: formattedTopic,
      should_update_title: true,
      shouldUpdateTitle: true,
      conversation_state: 'casual_friend',
      conversationState: 'casual_friend',
      memory_note: '',
      memoryNote: '',
      jarvis_intent: 'chat',
    };
  }

  // MẶC ĐỊNH
  const isTM = userMemory?.nickname === 'm' || /^(t|m|tao|mày)\b/i.test(text);
  const debugNote = debugTrace ? `\n\n*[Debug: Failover All Models - ${debugTrace}]*` : '';
  const defaultOfflineMsg = (isTM
    ? 'Hệ thống chưa kết nối được AI (Offline/Timeout), m nhắn lại sau vài giây nhé!'
    : 'Hệ thống chưa kết nối được AI (Offline/Timeout), bạn nhắn lại sau vài giây nhé!') + debugNote;
  return {
    replies: [defaultOfflineMsg],
    reply: defaultOfflineMsg,
    session_title: '',
    sessionTitle: '',
    should_update_title: false,
    shouldUpdateTitle: false,
    conversation_state: 'casual_friend',
    conversationState: 'casual_friend',
    memory_note: '',
    memoryNote: '',
    jarvis_intent: 'chat',
  };
}

/**
 * Gửi tin nhắn chính tới Tomorrow qua Model Fallback Chain:
 * - Ưu tiên 1: OpenAI gpt-4o-mini siêu tốc dưới 0.5s.
 * - Ưu tiên 2: Chuỗi 3 tầng Gemini xoay vòng miễn phí.
 * - Ưu tiên 3: Local Resilient Fallback Engine chạy offline.
 */
async function doSendMessageToTomorrow(
  userText: string,
  userMemory: UserMemoryProfile,
  recentChats: ChatMessage[] = [],
  imageBase64?: string,
  previousSessionMessages?: ChatMessage[],
  forceWebSearch: boolean = false,
  onSearchStatusChange?: (isSearching: boolean) => void,
  customNow?: Date,
  telemetry?: Partial<KeystrokeTelemetry>,
  currentSessionId?: string,
  activeNotebookId?: string,
  sessions?: ChatSession[],
  notebooks?: Notebook[],
  externalSignal?: AbortSignal,
  proactiveContextTag?: string,
  quotedSelection?: { text: string; messageId: string },
  attachedPdf?: ParsedPdfDocument | null,
  briefingContextTag?: string,
  precomputedFinancialResult?: FinancialAnalysisResult | null,
  chartContextTag?: string,
  budgetContextTag?: string,
  redTeamOptions?: RedTeamOptions,
  onStatusTextChange?: (statusText: string | undefined) => void,
  attachedRepo?: ProjectContextBundle | null,
  visionOcrMode?: VisionUserForcedMode,
  visionInspectorOptions?: VisionInspectorRequestOptions,
  screenCopilotOptions?: ScreenCopilotRequestOptions
): Promise<AIResponsePayload> {
  if (externalSignal?.aborted) {
    return {
      replies: [],
      reply: '',
      session_title: '',
      should_update_title: false,
      conversation_state: 'casual_friend',
      memory_note: '',
      jarvis_intent: 'chat',
      isCancelled: true,
    };
  }
  try {
    const lastMsg = recentChats && recentChats.length > 0 ? recentChats[recentChats.length - 1] : undefined;
    const lastTimestamp = lastMsg?.timestamp;
    const chrono = buildChronoContext(customNow, lastTimestamp);
    const userStyle = extractUserStyleLocal(userText, recentChats);
    const initialVault = migrateAndNormalizeVault(userMemory.vault || userMemory, chrono);

    // 0-PII. LỚP ẨN DANH DỮ LIỆU NHẠY CẢM CỤC BỘ (Ngày 29 — < 2ms, 0 token AI, RAM-only tokenMap)
    const privacySettings: PiiPrivacySettings = normalizePrivacySettings(
      initialVault.privacySettings || userMemory?.privacySettings
    );
    let piiTokenMap: Record<string, string> = {};
    const piiCountsByCategory: Partial<Record<PiiCategory, number>> = {};
    let piiTotalMasked = 0;
    const absorbPiiResult = (res: {
      hadPii: boolean;
      totalMasked: number;
      countsByCategory: Partial<Record<PiiCategory, number>>;
      tokenMap: Record<string, string>;
    }) => {
      piiTokenMap = res.tokenMap;
      if (!res.hadPii || res.totalMasked <= 0) return;
      piiTotalMasked += res.totalMasked;
      for (const [k, v] of Object.entries(res.countsByCategory || {})) {
        const cat = k as PiiCategory;
        if (typeof v === 'number' && v > 0) {
          piiCountsByCategory[cat] = (piiCountsByCategory[cat] || 0) + v;
        }
      }
    };

    const userMaskResult = maskPiiLocally(userText, privacySettings, piiTokenMap);
    absorbPiiResult(userMaskResult);
    const safeUserText = userMaskResult.maskedText;

    const historyMaskResult = maskMessagesForApi(recentChats, privacySettings, piiTokenMap);
    absorbPiiResult(historyMaskResult);
    const safeRecentChats = historyMaskResult.maskedMessages;

    const safePreviousSessionMessages =
      Array.isArray(previousSessionMessages) && previousSessionMessages.length > 0
        ? maskMessagesForApi(previousSessionMessages, privacySettings, piiTokenMap).maskedMessages
        : previousSessionMessages;

    // 0-KG. XỬ LÝ LỆNH ĐỒ THỊ TRI THỨC TƯỜNG MINH CỤC BỘ (< 3ms, 0 TOKEN AI — Ngày 27)
    if (
      !attachedPdf &&
      !imageBase64 &&
      !quotedSelection?.text &&
      !forceWebSearch &&
      !precomputedFinancialResult
    ) {
      const kgCommand = parseKnowledgeGraphCommand(userText);
      if (kgCommand) {
        const cmdResult = applyKnowledgeGraphCommand(initialVault.knowledgeGraph, kgCommand);
        let memoryUpdate: UserMemoryProfile | undefined;
        if (cmdResult.changed) {
          saveKnowledgeGraph(cmdResult.nextGraph).catch(() => {});
          memoryUpdate = updateProfileWithVault(userMemory, {
            ...initialVault,
            knowledgeGraph: cmdResult.nextGraph,
            updatedAt: Date.now(),
          });
        }
        return {
          replies: [cmdResult.replyText],
          reply: cmdResult.replyText,
          session_title:
            kgCommand.action === 'LIST_GRAPH'
              ? 'Đồ thị Tri thức cá nhân'
              : 'Cập nhật danh mục theo dõi',
          should_update_title: recentChats.length === 0,
          conversation_state: 'expert_guidance',
          memory_note: '',
          jarvis_intent: 'system_command',
          memoryUpdate,
        };
      }
    }

    // 0-CAM. XỬ LÝ LỆNH CAMERA SANDBOX ZERO-TRUST CỤC BỘ (< 2ms, 0 TOKEN AI — Ngày 49)
    // Khóa bảo vệ AI Payload: tuyệt đối KHÔNG đọc hay đính kèm bất kỳ khung hình camera nào.
    if (
      !attachedPdf &&
      !imageBase64 &&
      !quotedSelection?.text &&
      !forceWebSearch &&
      !precomputedFinancialResult &&
      !screenCopilotOptions
    ) {
      const camIntent = detectCameraSandboxIntent(userText);
      if (camIntent?.action === 'KILL_CAMERA_IMMEDIATELY') {
        cameraSandboxController.killCamera('user_command');
        return {
          replies: [CAMERA_KILL_LOCAL_REPLY],
          reply: CAMERA_KILL_LOCAL_REPLY,
          session_title: 'Camera Sandbox • Đã ngắt',
          should_update_title: recentChats.length === 0,
          conversation_state: 'expert_guidance',
          memory_note: '',
          jarvis_intent: 'system_command',
        };
      }
      if (camIntent?.action === 'OPEN_CAMERA_MODAL') {
        // Tuyệt đối KHÔNG tự bật phần cứng camera từ lệnh chat — chỉ trả tín hiệu mở Studio ở trạng thái OFF
        return {
          replies: [CAMERA_OPEN_LOCAL_REPLY],
          reply: CAMERA_OPEN_LOCAL_REPLY,
          session_title: 'Camera Sandbox Cục bộ',
          should_update_title: recentChats.length === 0,
          conversation_state: 'expert_guidance',
          memory_note: '',
          jarvis_intent: 'system_command',
          openCameraSandboxModal: true,
        };
      }
    }

    // 0A. KHỚP ĐOẠN BÔI ĐEN VỚI NGUỒN BÀI GỐC (v4.13.1 Quoted Selection Matcher)
    const sourceMessage = quotedSelection?.messageId
      ? recentChats.find((m) => m.id === quotedSelection.messageId)
      : undefined;
    const quotedMatch =
      quotedSelection && quotedSelection.text
        ? matchQuotedTextToSource(quotedSelection.text, sourceMessage)
        : undefined;
    const isAskLinkIntent = Boolean(
      quotedMatch &&
        /\b(link|đường dẫn|duong dan|nguồn|nguon|trích dẫn|trich dan|bài gốc|bai goc|url|ở đâu|o dau|báo nào|bao nao)\b/i.test(
          userText
        )
    );
    const shouldSearchForQuote = Boolean(
      quotedMatch && (isAskLinkIntent || quotedMatch.matchedSource)
    );

    // 0A-REPO. GITHUB REPO & MULTI-FILE CODE CONTEXT READER (Ngày 42 — v4.38, ưu tiên cao hơn Day 20 r.jina.ai & Day 19 Web Researcher)
    const effectiveSessionId = currentSessionId || 'default-session';
    const existingSessionRepo = getSessionRepoBundle(effectiveSessionId);
    const repoRoute = detectRepoContextIntent(userText, {
      attachedRepo,
      sessionRepo: existingSessionRepo,
    });

    let activeRepoBundle: ProjectContextBundle | null = null;
    let repoPromptBlock = '';
    let resolvedRepoSummaryCard: CompactRepoSummaryCard | undefined = undefined;
    let repoWebSources: WebSource[] = [];
    let isRepoContextTurn = false;
    let repoLoadErrorNote = '';

    if (repoRoute.matched) {
      if (repoRoute.route === 'GITHUB_REPO_READER' && repoRoute.githubTarget) {
        try {
          if (onStatusTextChange) {
            onStatusTextChange('⌘ Đang đọc cấu trúc & mã nguồn repo GitHub...');
          }
          if (onSearchStatusChange) onSearchStatusChange(true);
          const fetchedRepo = await fetchGitHubRepoViaHub(
            repoRoute.githubTarget.originalUrl,
            repoRoute.cleanedQuery,
            10
          );
          if (fetchedRepo.ok && fetchedRepo.bundle) {
            activeRepoBundle = fetchedRepo.bundle;
            setSessionRepoBundle(effectiveSessionId, activeRepoBundle);
          } else {
            repoLoadErrorNote = fetchedRepo.error || 'Không thể tải cấu trúc repo GitHub này (có thể là repo private hoặc vượt giới hạn).';
          }
        } catch (err: any) {
          repoLoadErrorNote = err?.message || 'Lỗi kết nối khi đọc repo GitHub.';
        } finally {
          if (onSearchStatusChange) onSearchStatusChange(false);
          if (onStatusTextChange) onStatusTextChange(undefined);
        }
      } else if (attachedRepo) {
        activeRepoBundle = attachedRepo;
        setSessionRepoBundle(effectiveSessionId, attachedRepo);
      } else if (existingSessionRepo) {
        activeRepoBundle = existingSessionRepo;
      }

      if (activeRepoBundle) {
        const builtRepo = buildRepoPromptBlock(activeRepoBundle, repoRoute.cleanedQuery, 14000);
        repoPromptBlock = builtRepo.promptBlock;
        resolvedRepoSummaryCard = buildCompactRepoSummaryCard(
          activeRepoBundle,
          builtRepo.selection.selectedFiles
        );
        if (activeRepoBundle.repoUrl) {
          repoWebSources.push({
            title: `GitHub: ${activeRepoBundle.name}`,
            url: activeRepoBundle.repoUrl,
            domain: 'github.com',
            source: 'GitHub',
            snippet:
              activeRepoBundle.description ||
              `${activeRepoBundle.primaryLanguage || 'Code'} • ${activeRepoBundle.totalFilesIndexed} tệp đã lập chỉ mục`,
          });
        }
        isRepoContextTurn = true;
      } else if (repoLoadErrorNote) {
        repoPromptBlock = `[REPO_CONTEXT: status="FETCH_ERROR" | target="${repoRoute.githubTarget?.canonicalUrl || 'github'}"]\nKhông đọc được repo GitHub: ${repoLoadErrorNote}. Hãy thông báo ngắn gọn, trung thực cho người dùng (gợi ý kiểm tra repo có public không hoặc kéo-thả thư mục code cục bộ vào khung chat), tuyệt đối KHÔNG bịa mã nguồn.`;
        isRepoContextTurn = true;
      }
    }

    // 0B. DEEP URL & LOCAL PDF READER (v4.16 — ưu tiên định tuyến thẳng DEEP_READER, tránh đụng Autonomous Researcher Ngày 19)
    if (attachedPdf) {
      saveSessionDocument(effectiveSessionId, {
        kind: 'pdf',
        id: attachedPdf.id,
        doc: attachedPdf,
      });
    }

    const isExplicitPaperCmd = isExplicitPaperCommand(userText);
    const isExplicitLabNotebookCmd = /^\/(?:cheatsheet|formula|saveformula|flashcards?|quizme)\b/i.test(
      (userText || '').trim()
    );
    if (isExplicitLabNotebookCmd) {
      const directLabMatch = analyzeLabNotebookIntent(userText, {
        personaMode: 'JARVIS_LAB',
      });
      if (directLabMatch && directLabMatch.isZeroToken) {
        const currentLabVault = initialVault.labFormulaVault || (await loadLabFormulaVault());
        const zeroRes = executeZeroTokenLabNotebookRoute(
          directLabMatch,
          currentLabVault,
          effectiveSessionId,
          customNow ? customNow.getTime() : Date.now()
        );
        if (zeroRes.updatedVault) {
          await saveLabFormulaVault(zeroRes.updatedVault);
        }
        return {
          replies: [zeroRes.replyText],
          reply: zeroRes.replyText,
          session_title: zeroRes.sessionTitle,
          should_update_title: recentChats.length === 0,
          conversation_state: 'expert_guidance',
          memory_note: '',
          jarvis_intent: 'system_command',
          labNotebookMeta: zeroRes.meta,
        };
      }
    }
    const hasDirectAcademicPaperTarget = !isRepoContextTurn && !attachedPdf && isAcademicPaperUrlOrId(userText);

    const deepRoute =
      isRepoContextTurn || isExplicitPaperCmd || isExplicitLabNotebookCmd || hasDirectAcademicPaperTarget
        ? {
            route: 'NONE' as const,
            explicitUrls: [] as string[],
            sessionDocs: [] as SessionDocument[],
            alsoNeedsExternalWeb: false,
          }
        : detectDeepReaderRouting({
            userText,
            attachedPdf,
            sessionId: effectiveSessionId,
            hasQuotedSelection: Boolean(quotedSelection?.text),
          });

    let deepReaderSlice: { formattedContext: string; sources: WebSource[]; includedPages: number[] } = {
      formattedContext: '',
      sources: [],
      includedPages: [],
    };
    let isDeepReaderTurn = false;

    if (deepRoute.route === 'DEEP_READER') {
      const newlyFetchedUrls: DeepUrlDocument[] = [];
      if (deepRoute.explicitUrls.length > 0) {
        try {
          if (onSearchStatusChange) onSearchStatusChange(true);
          const fetchedResults = await Promise.all(
            deepRoute.explicitUrls.map((u) => fetchDeepUrlViaHub(u))
          );
          for (const item of fetchedResults) {
            if (item) {
              newlyFetchedUrls.push(item);
              saveSessionDocument(effectiveSessionId, item);
            }
          }
        } catch (e: any) {
          console.warn('[DeepReader] Lỗi đọc sâu URL:', e?.message || e);
        } finally {
          if (onSearchStatusChange) onSearchStatusChange(false);
        }
      }

      const activeDocs: SessionDocument[] = [];
      if (attachedPdf) {
        activeDocs.push({ kind: 'pdf', id: attachedPdf.id, doc: attachedPdf });
      }
      if (newlyFetchedUrls.length > 0) {
        activeDocs.push(...newlyFetchedUrls);
      }
      if (activeDocs.length === 0) {
        activeDocs.push(...getSessionDocuments(effectiveSessionId));
      }

      if (activeDocs.length > 0) {
        deepReaderSlice = buildDeepReaderPromptSlice(activeDocs, userText, 15000);
        if (deepReaderSlice.formattedContext) {
          const docMaskResult = maskPiiLocally(
            deepReaderSlice.formattedContext,
            privacySettings,
            piiTokenMap
          );
          absorbPiiResult(docMaskResult);
          deepReaderSlice = {
            ...deepReaderSlice,
            formattedContext: docMaskResult.maskedText,
          };
          isDeepReaderTurn = true;
        }
      }
    }

    // 0C. CẦU NỐI NGỮ CẢNH BÁO CÁO SÁNG (Ngày 21 — Morning Briefing Context Bridge)
    let effectiveBriefingTag = (briefingContextTag || '').trim().slice(0, 900);
    let recentBriefingSources: WebSource[] = [];
    if (!effectiveBriefingTag && Array.isArray(recentChats) && recentChats.length > 0) {
      // Kiểm tra 2 lượt gần nhất (tối đa 4 tin nhắn cuối) xem có thẻ briefingPayload không
      const recentWindow = recentChats.slice(-5);
      const recentBriefingMsg = [...recentWindow].reverse().find((m) => Boolean(m?.briefingPayload));
      if (recentBriefingMsg?.briefingPayload && isBriefingFollowUpQuestion(userText)) {
        effectiveBriefingTag = buildMorningBriefingContextTag(recentBriefingMsg.briefingPayload, 900);
        recentBriefingSources = (recentBriefingMsg.briefingPayload.topNews || [])
          .filter((n) => n?.url)
          .map((n) => ({ title: n.title, url: n.url, source: n.source }));
      }
    }
    const hasBriefingContext = Boolean(effectiveBriefingTag);
    const effectiveChartTag = (chartContextTag || '').trim().slice(0, 900);
    const hasChartContext = Boolean(effectiveChartTag);
    const effectiveBudgetTag = (budgetContextTag || '').trim().slice(0, 900);
    const hasBudgetContext = Boolean(effectiveBudgetTag);

    // 0-FAST-PSYCH. RÀO CHẮN TỐC ĐỘ & ĐỒNG CẢM (Ngày 30 + Hotfix Emotional Chit-Chat):
    // STOP_SIGNAL / PING / MASKED_SADNESS / isCasualEmotionalChitChat
    // Đi thẳng luồng tâm lý nhanh, bỏ qua 100% Web Search, News Radar, Market Ticker, Morning Briefing,
    // Knowledge Graph Focus, Quant, BCTC, Chart, Red-Team, STEM/Bio RAG & Fact Verification (0ms thừa)
    const isEmotionalChitChatTurn = Boolean(
      !redTeamOptions?.forceRedTeam &&
        !attachedPdf &&
        !attachedRepo &&
        !isRepoContextTurn &&
        !precomputedFinancialResult &&
        !forceWebSearch &&
        !quotedSelection?.text &&
        !imageBase64 &&
        isCasualEmotionalChitChat(userText)
    );
    const earlyLocalCheck =
      !redTeamOptions?.forceRedTeam &&
      !attachedPdf &&
      !attachedRepo &&
      !isRepoContextTurn &&
      !precomputedFinancialResult &&
      !forceWebSearch &&
      !quotedSelection?.text &&
      !imageBase64
        ? buildLocalReflexDirective(userText, recentChats, false, chrono, telemetry, false)
        : null;
    const isEarlyFastPsychBypass = Boolean(
      isEmotionalChitChatTurn ||
        (earlyLocalCheck &&
          (earlyLocalCheck.intentMode === 'STOP_SIGNAL' ||
            earlyLocalCheck.intentMode === 'PING' ||
            earlyLocalCheck.psych?.psychState === 'MASKED_SADNESS'))
    );

    // 0D. ĐỘNG CƠ TÀI CHÍNH ĐỊNH LƯỢNG CỤC BỘ (Ngày 22 — Quant Calculator Engine 0-Hallucination)
    // Chạy trước Web Search (bỏ qua nếu đang đọc PDF/URL, Briefing, Chart HUD, Student Budget, precomputed Financial, Fast Psych Bypass hoặc câu quá ngắn)
    let quantPipelineResult: QuantPipelineResult | null = null;
    if (
      !isEarlyFastPsychBypass &&
      !redTeamOptions?.forceRedTeam &&
      !precomputedFinancialResult &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !attachedPdf &&
      !hasBriefingContext &&
      !hasChartContext &&
      !hasBudgetContext &&
      userText.trim().length >= 8
    ) {
      try {
        quantPipelineResult = await runLocalQuantPipeline(userText);
      } catch (e: any) {
        console.warn('[QuantEngine] Lỗi bộ định tuyến định lượng cục bộ:', e?.message || e);
      }
    }
    const hasQuantContext = Boolean(quantPipelineResult && quantPipelineResult.matched);

    // 0E. ĐỘNG CƠ PHÂN TÍCH BÁO CÁO TÀI CHÍNH CỤC BỘ (Ngày 23 — Financial Statement Analyzer < 3ms, 0-token)
    let financialResult: FinancialAnalysisResult | null = precomputedFinancialResult ?? null;
    let financialAnalysisTag = '';
    let financialMeta: FinancialAnalysisMeta | undefined = undefined;
    let financialSources: WebSource[] = [];

    if (!isEarlyFastPsychBypass && !redTeamOptions?.forceRedTeam && !financialResult && !hasQuantContext && !hasBriefingContext && !hasChartContext && !hasBudgetContext) {
      try {
        const sessionHasPdf = getSessionDocuments(effectiveSessionId).some((d) => d.kind === 'pdf');
        const finIntent = detectFinancialAnalysisIntent({
          userText,
          attachedPdfDoc: attachedPdf,
          hasSessionPdf: sessionHasPdf,
        });
        if (finIntent.shouldAnalyze && finIntent.input) {
          let enrichedInput: FinancialStatementInput = { ...finIntent.input };
          if (finIntent.needsLiveSharePrice && finIntent.ticker) {
            try {
              const normSym = normalizeStockSymbol(finIntent.ticker) || finIntent.ticker;
              const liveRes = await fetchHubEndpoint<MarketApiResponse>(
                `/api/market?category=stocks&symbols=${encodeURIComponent(normSym)}`,
                { method: 'GET', timeoutMs: 3500, ttlMs: 60_000 }
              );
              const quote = liveRes.ok && liveRes.data?.ok ? liveRes.data.items?.[0] : undefined;
              if (quote && typeof quote.price === 'number' && Number.isFinite(quote.price) && quote.price > 0) {
                enrichedInput = { ...enrichedInput, sharePrice: quote.price };
                if (quote.sourceUrl) {
                  financialSources = [
                    {
                      title: `${quote.symbol} — ${quote.source}`,
                      url: quote.sourceUrl,
                      source: quote.source,
                    },
                  ];
                }
              }
            } catch {
              // Ignore live share price errors smoothly — never block local statement analysis
            }
          }
          financialResult = analyzeFinancialStatement(enrichedInput);
        }
      } catch (e: any) {
        console.warn('[FinancialAnalyzer] Lỗi bộ phân tích BCTC cục bộ:', e?.message || e);
      }
    }

    const hasFinancialAnalysis = Boolean(financialResult);
    if (financialResult) {
      financialAnalysisTag = buildFinancialAnalysisContextTag(financialResult, 1500);
      const inp = financialResult.normalizedInput;
      const entityLabel = [inp.ticker, inp.companyName].filter(Boolean).join(' - ') || 'BCTC';
      financialMeta = {
        entityLabel,
        healthScore: financialResult.healthScore,
        rating: financialResult.rating,
        verified: true,
      };
    }

    // 0. TRA CỨU WEB THỜI GIAN THỰC (Nếu cần hoặc người dùng ép buộc; bỏ qua nếu DEEP_READER, Quant Engine, Financial Analyzer hoặc Morning Briefing đã xử lý trọn vẹn)
    let webSearchContext: any = { searched: false, query: '', formattedContext: '', sources: [] };
    const asksLatestNewsCompare =
      /\b(tin tức mới|tin tuc moi|so sánh thị trường|so sanh thi truong|diễn biến mới nhất|dien bien moi nhat)\b/i.test(
        userText
      );
    const preRedTeamCheck =
      !isEarlyFastPsychBypass &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn
        ? detectRedTeamIntent(userText, {
            forceRedTeam: redTeamOptions?.forceRedTeam,
            forcedDomain: redTeamOptions?.forcedDomain,
            isBudgetEntry: hasBudgetContext,
            isPureQuantCalc: hasQuantContext,
          })
        : null;
    const likelyRedTeamTurn = Boolean(redTeamOptions?.forceRedTeam || preRedTeamCheck?.shouldActivate);

    // 0E-PHYS. ĐỘNG CƠ ĐỔI ĐƠN VỊ SI & GIẢI VẬT LÝ – CƠ HỌC CỤC BỘ (Ngày 33 — v4.29, < 3ms, 0 MB RAM Pyodide)
    let physicsMatch: PhysicsIntentMatch | null = null;
    let hasPhysicsContext = false;
    let physicsSympyNote = '';
    const isExplicitPhysicsCommand = /^\s*\/(?:unit|physics|phys|mech)\b/i.test(userText);
    const isExplicitStemCommand = /^\s*\/(?:py|sympy|solve)\b/i.test(userText);
    const isExplicitChemCommand = /^\s*\/(?:balance|canbang|pubchem|chem)\b/i.test(userText);
    const isExplicitMoleculeCommand = /^\s*\/(?:ptable|element|mol|molecule|smiles)\b/i.test(userText);
    const isExplicitBioCommand = isExplicitBiologyCommand(userText);
    const isExplicitElecCommand = isExplicitElectronicsCommand(userText);
    const isExplicitMcuCmd = isExplicitMcuCommand(userText);
    const isExplicitLiveCodeCmd = isExplicitLiveCodeCommand(userText);
    const isExplicitAlgoLabCmd = isExplicitAlgorithmLabCommand(userText);
    if (
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      !isEarlyFastPsychBypass &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      physicsMatch = analyzePhysicsIntent(userText, {
        personaMode: isExplicitPhysicsCommand ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
      });
      if (physicsMatch && physicsMatch.result.ok) {
        hasPhysicsContext = true;
        // Giữ nguyên nạp lười Pyodide (0 MB RAM): chỉ kiểm chứng chéo SymPy khi người dùng bật --sympy VÀ runtime đã READY
        if (
          physicsMatch.requestSympyCrossCheck &&
          physicsMatch.result.sympyScript &&
          getPyodideStatus().state === 'READY'
        ) {
          try {
            const pyCheck = await executePythonInPyodide(physicsMatch.result.sympyScript, {
              packages: ['sympy'],
              timeoutMs: 6000,
              captureLatex: true,
            });
            if (pyCheck.ok && (pyCheck.stdout || pyCheck.resultText)) {
              physicsSympyNote = `\n[SYMPY_CROSS_CHECK: ${(pyCheck.stdout || pyCheck.resultText || '').trim().slice(0, 200)}]`;
            }
          } catch {
            // Bỏ qua an toàn nếu SymPy cross-check lỗi, giữ nguyên kết quả SI TS chuẩn
          }
        }
      }
    }

    // 0E-PLOT. ĐỘNG CƠ ĐỒ THỊ VẬT LÝ & HÀM SỐ TƯƠNG TÁC SVG (Ngày 34 — v4.30, < 3ms, 0 MB RAM Pyodide)
    let physicsPlotMatch: PhysicsPlotIntentMatch | null = null;
    let resolvedPhysicsPlotMeta: PhysicsPlotSpec | undefined = undefined;
    let hasPhysicsPlotContext = false;
    const isExplicitPlotCommand = /^\s*\/(?:plot|graph)\b/i.test(userText);

    // Liên thông 2 chiều với Ngày 33: tự sinh đồ thị quỹ đạo tương tác khi giải Ném xiên
    if (hasPhysicsContext && physicsMatch?.result?.plotSeed?.kind === 'projectile') {
      const handoffSpec = buildPlotSpecFromPhysicsSeed(physicsMatch.result.plotSeed);
      if (handoffSpec) {
        resolvedPhysicsPlotMeta = sanitizePlotSpecForStorage(handoffSpec);
      }
    } else if (
      !hasPhysicsContext &&
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      !isEarlyFastPsychBypass &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      physicsPlotMatch = analyzePhysicsPlotIntent(userText, {
        personaMode: isExplicitPlotCommand ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasChartMatch: hasChartContext,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
      });
      if (physicsPlotMatch && physicsPlotMatch.sampled.ok) {
        hasPhysicsPlotContext = true;
        resolvedPhysicsPlotMeta = sanitizePlotSpecForStorage(physicsPlotMatch.spec);
      }
    }

    // 0E-CHEM. ĐỘNG CƠ HÓA HỌC CỤC BỘ & CẦU NỐI PUBCHEM PUG-REST (Ngày 35 — v4.31, < 5ms, 0 MB RAM Pyodide)
    let resolvedChemistryMeta: ChemistryMessageMeta | undefined = undefined;
    let chemistryContextTag = '';
    let hasChemistryContext = false;
    let chemistryPubChemSources: WebSource[] = [];

    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !isExplicitStemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      !isEarlyFastPsychBypass &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      const chemIntent = analyzeChemistryIntent(userText, {
        personaMode: isExplicitChemCommand ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
      });

      if (chemIntent.shouldRun) {
        let chemDirectReply = '';
        try {
          onStatusTextChange?.(
            chemIntent.task === 'pubchem'
              ? '⚗️ PubChem • Đang tra cứu...'
              : '⚗️ Phòng Lab Hóa • Đang tính toán...'
          );
          if (chemIntent.task === 'pubchem' && chemIntent.pubchemQuery) {
            const pcRes = await fetchPubChemCompound(chemIntent.pubchemQuery, { timeoutMs: 4000 });
            if (pcRes.ok) {
              const bundle = buildPubChemMessageBundle(pcRes);
              resolvedChemistryMeta = bundle.meta;
              chemistryContextTag = bundle.contextTag;
              chemDirectReply = bundle.directReply;
              hasChemistryContext = true;
              if (pcRes.pubchemUrl) {
                chemistryPubChemSources = [
                  {
                    title: `PubChem — ${pcRes.resolvedQuery}${pcRes.cid ? ` (CID ${pcRes.cid})` : ''}`,
                    url: pcRes.pubchemUrl,
                    domain: 'pubchem.ncbi.nlm.nih.gov',
                    source: 'PubChem (NCBI)',
                  },
                ];
              }
            }
          } else {
            const localChem = runLocalChemistryTask(chemIntent);
            if (localChem.ok && localChem.meta && localChem.contextTag) {
              resolvedChemistryMeta = localChem.meta;
              chemistryContextTag = localChem.contextTag;
              chemDirectReply = localChem.directReply || '';
              hasChemistryContext = true;
            }
          }
        } catch (chemErr: any) {
          console.warn('[ChemistryLab] Fallback sang AI chính:', chemErr?.message || chemErr);
        } finally {
          onStatusTextChange?.(undefined);
        }

        // Lộ trình 0-token cho lệnh tường minh thuần túy (/balance, /canbang, /pubchem, /chem)
        if (chemIntent.pureDirectExec && hasChemistryContext && resolvedChemistryMeta && chemDirectReply) {
          const directSources: RawSourceInput[] = [
            {
              engineTag: 'local_chem_engine',
              title: 'Động cơ Hóa học Cục bộ',
            },
            ...chemistryPubChemSources,
          ];
          const directVerification = verifyAssistantResponse({
            scope: 'SCIENCE',
            userMessage: userText,
            assistantText: chemDirectReply,
            evidenceText: chemistryContextTag,
            sources: directSources,
            basisHint: resolvedChemistryMeta.source === 'PUBCHEM_API' ? 'SCIENCE_REFERENCE' : 'LOCAL_COMPUTE',
            now: customNow,
          });

          return {
            replies: [chemDirectReply],
            reply: chemDirectReply,
            session_title:
              chemIntent.task === 'pubchem' ? 'Tra cứu PubChem' : 'Phòng Lab Hóa học',
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            chemistryResult: resolvedChemistryMeta,
            sources: chemistryPubChemSources.length > 0 ? chemistryPubChemSources : undefined,
            factVerification: directVerification,
          };
        }
      }
    }

    // 0E-MOL. BẢNG TUẦN HOÀN 118 NGUYÊN TỐ & CẤU TRÚC PHÂN TỬ 2D/3D (Ngày 36 — v4.32, < 2ms, 0 MB RAM Pyodide)
    let moleculeViewMatch: MoleculeViewRouteResult | null = null;
    let resolvedMoleculeViewMeta: MoleculeViewCompactMeta | undefined = undefined;
    let moleculeContextTag = '';
    let hasMoleculeViewContext = false;

    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      !isEarlyFastPsychBypass &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      moleculeViewMatch = analyzeMoleculeViewIntent(userText, {
        personaMode: isExplicitMoleculeCommand ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
      });

      if (moleculeViewMatch) {
        resolvedMoleculeViewMeta = moleculeViewMatch.meta;
        moleculeContextTag = moleculeViewMatch.contextTag;
        hasMoleculeViewContext = true;

        // Lộ trình 0-token cho lệnh tường minh (/ptable, /element, /mol, /molecule, /smiles)
        if (moleculeViewMatch.pureDirectExec && moleculeViewMatch.directReply) {
          const directMolSources: RawSourceInput[] = [
            {
              engineTag: moleculeViewMatch.tier1EngineTag,
              title:
                moleculeViewMatch.tier1EngineTag === 'pubchem_3d_structure'
                  ? 'Cấu trúc Phân tử 3D (PubChem / Cục bộ)'
                  : 'Bảng Tuần Hoàn 118 Nguyên Tố (IUPAC)',
            },
          ];
          const directVerification = verifyAssistantResponse({
            scope: 'SCIENCE',
            userMessage: userText,
            assistantText: moleculeViewMatch.directReply,
            evidenceText: moleculeContextTag,
            sources: directMolSources,
            basisHint: 'LOCAL_COMPUTE',
            now: customNow,
          });

          return {
            replies: [moleculeViewMatch.directReply],
            reply: moleculeViewMatch.directReply,
            session_title:
              moleculeViewMatch.meta.kind === 'molecule'
                ? 'Cấu trúc Phân tử 2D/3D'
                : 'Bảng Tuần Hoàn 118 Nguyên Tố',
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            moleculeViewMeta: resolvedMoleculeViewMeta,
            factVerification: directVerification,
          };
        }
      }
    }

    // 0E-BIO. ĐỘNG CƠ PUBMED / NCBI E-UTILITIES, WIKIPEDIA SCIENCE RAG & SINH HỌC PHÂN TỬ (Ngày 37 — v4.33)
    let bioRouteMatch: BiologyRouteResult | null = null;
    let bioRagBundle: BioRagBundle | null = null;
    let resolvedBioRagMeta: BioRagCompactMeta | undefined = undefined;
    let bioContextTag = '';
    let hasBioRagContext = false;
    let bioWebSources: WebSource[] = [];

    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      !isEarlyFastPsychBypass &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      bioRouteMatch = analyzeBiologyIntent(userText, {
        personaMode: isExplicitBioCommand ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
        hasMoleculeViewMatch: hasMoleculeViewContext,
      });

      if (bioRouteMatch) {
        if (bioRouteMatch.mode === 'dna' || bioRouteMatch.mode === 'hardy_weinberg') {
          resolvedBioRagMeta = bioRouteMatch.initialMeta;
          bioContextTag = buildBiologyRagContextTag({
            mode: bioRouteMatch.mode,
            dnaResult: bioRouteMatch.dnaResult,
            hwResult: bioRouteMatch.hwResult,
            isClinicalSafetyNote: bioRouteMatch.isClinicalSafetyNote,
          });
          hasBioRagContext = true;

          // Fast-path 0-token cho lệnh cục bộ (/dna, /rna, Hardy-Weinberg có tham số rõ)
          if (bioRouteMatch.pureLocalExec && bioRouteMatch.directReply) {
            const directBioSources: RawSourceInput[] = [
              {
                engineTag: 'local:biology-engine',
                title: 'Động cơ Sinh học Phân tử & Di truyền (Cục bộ)',
              },
            ];
            const directVerification = verifyAssistantResponse({
              scope: 'SCIENCE',
              userMessage: userText,
              assistantText: bioRouteMatch.directReply,
              evidenceText: bioContextTag,
              sources: directBioSources,
              basisHint: 'LOCAL_COMPUTE',
              now: customNow,
            });

            return {
              replies: [bioRouteMatch.directReply],
              reply: bioRouteMatch.directReply,
              session_title:
                bioRouteMatch.mode === 'dna'
                  ? 'Phân tích DNA / RNA'
                  : 'Cân bằng Hardy–Weinberg',
              should_update_title: recentChats.length === 0,
              conversation_state: 'expert_guidance',
              memory_note: '',
              jarvis_intent: 'system_command',
              bioRagMeta: resolvedBioRagMeta,
              factVerification: directVerification,
            };
          }
        } else {
          // PubMed / NCBI Gene / Hybrid Wikipedia Science RAG qua /api/proxy (SCIENCE_STATIC)
          try {
            onStatusTextChange?.('🧬 PubMed / NCBI • Đang tra cứu nguồn sinh học...');
            bioRagBundle = await runBiologyRagQuery(bioRouteMatch.query, {
              mode: bioRouteMatch.mode,
              maxResults: bioRouteMatch.mode === 'pubmed' ? 4 : 3,
              pmidOverride: bioRouteMatch.pmidOverride,
              geneSymbol: bioRouteMatch.geneSymbol,
              timeoutMs: 4500,
            });
          } catch (bioErr: any) {
            console.warn('[BiologyRAG] Lỗi tra cứu PubMed/NCBI:', bioErr?.message || bioErr);
          } finally {
            onStatusTextChange?.(undefined);
          }

          if (bioRagBundle && bioRagBundle.ok) {
            resolvedBioRagMeta = buildBioRagCompactMetaFromBundle(
              bioRouteMatch.mode,
              bioRagBundle,
              bioRouteMatch.isClinicalSafetyNote
            );
            bioContextTag = buildBiologyRagContextTag({
              mode: bioRouteMatch.mode,
              bundle: bioRagBundle,
              isClinicalSafetyNote: bioRouteMatch.isClinicalSafetyNote,
            });
            hasBioRagContext = true;

            const webSrcList: WebSource[] = [];
            if (bioRagBundle.gene) {
              webSrcList.push({
                title: `NCBI Gene — ${bioRagBundle.gene.symbol} (${bioRagBundle.gene.organism})`,
                url: bioRagBundle.gene.url,
                domain: 'ncbi.nlm.nih.gov',
                source: 'NCBI Gene',
                snippet: bioRagBundle.gene.description,
              });
            }
            for (const art of bioRagBundle.articles.slice(0, 4)) {
              webSrcList.push({
                title: `PubMed PMID:${art.pmid} — ${art.title}`,
                url: art.url,
                domain: 'pubmed.ncbi.nlm.nih.gov',
                source: art.journal || 'PubMed',
                snippet: art.abstractSections?.[0]?.text?.slice(0, 220) || art.citationShort,
              });
            }
            if (bioRagBundle.wiki) {
              webSrcList.push({
                title: `Wikipedia (${bioRagBundle.wiki.lang.toUpperCase()}) — ${bioRagBundle.wiki.title}`,
                url: bioRagBundle.wiki.url,
                domain: `${bioRagBundle.wiki.lang}.wikipedia.org`,
                source: 'Wikipedia',
                snippet: bioRagBundle.wiki.extract.slice(0, 220),
              });
            }
            bioWebSources = webSrcList;
          } else if (bioRouteMatch.isClinicalSafetyNote) {
            // Preserve clinical safety note even when offline
            resolvedBioRagMeta = bioRouteMatch.initialMeta;
            bioContextTag = buildBiologyRagContextTag({
              mode: bioRouteMatch.mode,
              isClinicalSafetyNote: true,
            });
            hasBioRagContext = true;
          }
        }
      }
    }

    // 0E-ELEC. ĐỘNG CƠ ĐIỆN TỬ & TÍNH MẠCH CỤC BỘ (Ngày 38 — v4.34, < 2ms, 0-token cho lệnh tường minh thuần)
    let electronicsDecision: ElectronicsRouteDecision | null = null;
    let resolvedElectronicsResult: ElectronicsCalcResult | undefined = undefined;
    let electronicsContextTag = '';
    let hasElectronicsContext = false;

    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      (!isEarlyFastPsychBypass || isExplicitElecCommand) &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      electronicsDecision = routeElectronicsQuery(userText, {
        personaMode: isExplicitElecCommand ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
        hasMoleculeViewMatch: hasMoleculeViewContext,
        hasBioMatch: hasBioRagContext,
      });

      if (electronicsDecision.shouldRun && electronicsDecision.compactMeta && electronicsDecision.contextTag) {
        onStatusTextChange?.('⚡ Electronics Lab • Đang tính mạch...');
        resolvedElectronicsResult = electronicsDecision.compactMeta;
        electronicsContextTag = electronicsDecision.contextTag;
        hasElectronicsContext = true;
        onStatusTextChange?.(undefined);

        // Chế độ 0-token tức thì cho lệnh tường minh thuần (/ohm, /divider, /filter, /rlc, /led, /resistor, /cap)
        if (electronicsDecision.pureLocalExec && electronicsDecision.directReply) {
          const directElecSources: RawSourceInput[] = [
            {
              engineTag: 'local:electronics-calculator',
              category: 'LOCAL_ELECTRONICS_CALC',
              title: 'Electronics Circuit Engine (Local)',
              tier: 1,
            },
          ];
          const directVerification = verifyAssistantResponse({
            scope: 'SCIENCE',
            userMessage: userText,
            assistantText: electronicsDecision.directReply,
            evidenceText: electronicsContextTag,
            sources: directElecSources,
            basisHint: 'LOCAL_COMPUTE',
            now: customNow,
          });

          return {
            replies: [electronicsDecision.directReply],
            reply: electronicsDecision.directReply,
            session_title: resolvedElectronicsResult.title.slice(0, 42) || 'Phòng Lab Điện tử',
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            electronicsResult: resolvedElectronicsResult,
            factVerification: directVerification,
          };
        }
      }
    }

    // 0E-MCU. KHO PINOUT VI ĐIỀU KHIỂN, NỐI DÂY CẢM BIẾN & SƠ ĐỒ SVG/MERMAID CỤC BỘ (Ngày 39 — v4.35, < 2ms, 0-token cho lệnh tường minh thuần)
    let mcuDecision: McuRouteDecision | null = null;
    let resolvedMcuResult: McuSchematicResult | undefined = undefined;
    let mcuContextTag = '';
    let hasMcuContext = false;

    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !hasElectronicsContext &&
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      (!isEarlyFastPsychBypass || isExplicitMcuCmd) &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      mcuDecision = routeMcuQuery(userText, {
        personaMode: isExplicitMcuCmd ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
        hasMoleculeViewMatch: hasMoleculeViewContext,
        hasBioMatch: hasBioRagContext,
        hasElectronicsMatch: hasElectronicsContext,
      });

      if (mcuDecision.shouldRun && mcuDecision.compactMeta && mcuDecision.contextTag) {
        onStatusTextChange?.('🔌 Hardware Lab • Đang dựng sơ đồ chân & nối dây...');
        resolvedMcuResult = mcuDecision.compactMeta;
        mcuContextTag = mcuDecision.contextTag;
        hasMcuContext = true;
        onStatusTextChange?.(undefined);

        // Chế độ 0-token tức thì cho lệnh tường minh thuần (/pinout, /wire, /wiring, /noiday, /schematic, /block)
        if (mcuDecision.pureLocalExec && mcuDecision.directReply) {
          const directMcuSources: RawSourceInput[] = [
            {
              engineTag: 'local:mcu-pinout',
              category: 'LOCAL_MCU_PINOUT',
              title: 'MCU Pinout & Schematic Atlas (Local)',
              tier: 1,
            },
          ];
          const directVerification = verifyAssistantResponse({
            scope: 'SCIENCE',
            userMessage: userText,
            assistantText: mcuDecision.directReply,
            evidenceText: mcuContextTag,
            sources: directMcuSources,
            basisHint: 'LOCAL_COMPUTE',
            now: customNow,
          });

          return {
            replies: [mcuDecision.directReply],
            reply: mcuDecision.directReply,
            session_title: resolvedMcuResult.title.slice(0, 42) || 'Hardware Lab MCU',
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            mcuSchematicResult: resolvedMcuResult,
            factVerification: directVerification,
          };
        }
      }
    }

    // 0E-SANDBOX. ĐỘNG CƠ LIVE CODE SANDBOX KÉP (/js, /run, /sandbox — Ngày 40 — v4.36, RAM-only, 0 AsyncStorage bloat)
    let liveCodeOutput: LiveCodeExecutionOutput | null = null;
    let liveSandboxContextTag = '';
    let hasLiveSandboxContext = false;
    if (
      isExplicitLiveCodeCmd &&
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !hasElectronicsContext &&
      !hasMcuContext &&
      !attachedPdf &&
      !imageBase64
    ) {
      const liveDecision = routeLiveCodeQuery(userText, {
        personaMode: 'JARVIS_LAB',
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
        hasMoleculeViewMatch: hasMoleculeViewContext,
        hasBioMatch: hasBioRagContext,
        hasElectronicsMatch: hasElectronicsContext,
        hasMcuMatch: hasMcuContext,
      });
      if (liveDecision.shouldRun && !liveDecision.openModal) {
        try {
          onStatusTextChange?.('▶ Live Code Sandbox • Đang thực thi cục bộ...');
          liveCodeOutput = await executeLiveCodeRoute(liveDecision);
          if (liveCodeOutput?.contextTag) {
            liveSandboxContextTag = liveCodeOutput.contextTag;
            hasLiveSandboxContext = true;
          }
        } catch (sbErr: any) {
          console.warn('[LiveCodeSandbox] Lỗi thực thi cục bộ:', sbErr?.message || sbErr);
        } finally {
          onStatusTextChange?.(undefined);
        }
      }
    }

    // 0E-ALGO. PHÒNG LAB THUẬT TOÁN & ĐỘ PHỨC TẠP BIG-O / TRACE / MERMAID / DS (Ngày 41 — v4.37, < 5ms, 0-token lệnh tường minh)
    let algoLabDecision: AlgorithmLabRouteDecision | null = null;
    let resolvedAlgoLabMeta: AlgorithmLabCompactMeta | undefined = undefined;
    let algoLabContextTag = '';
    let hasAlgoLabContext = false;
    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !hasElectronicsContext &&
      !hasMcuContext &&
      !hasLiveSandboxContext &&
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      (!isEarlyFastPsychBypass || isExplicitAlgoLabCmd) &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      algoLabDecision = analyzeAlgorithmLabIntent(userText, {
        personaMode: isExplicitAlgoLabCmd ? 'JARVIS_LAB' : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
        hasMoleculeViewMatch: hasMoleculeViewContext,
        hasBioMatch: hasBioRagContext,
        hasElectronicsMatch: hasElectronicsContext,
        hasMcuMatch: hasMcuContext,
        hasLiveSandboxMatch: hasLiveSandboxContext,
      });

      if (algoLabDecision.shouldHandle && !algoLabDecision.openModal && algoLabDecision.compactMeta && algoLabDecision.contextTag) {
        onStatusTextChange?.('⚡ Algorithm Lab • Đang phân tích Big-O / Trace / Sơ đồ...');
        resolvedAlgoLabMeta = algoLabDecision.compactMeta;
        algoLabContextTag = algoLabDecision.contextTag;
        hasAlgoLabContext = true;
        onStatusTextChange?.(undefined);

        if (algoLabDecision.pureLocalExec && algoLabDecision.directReply) {
          const directVerification = verifyAssistantResponse({
            scope: 'SCIENCE',
            userMessage: userText,
            assistantText: algoLabDecision.directReply,
            evidenceText: algoLabContextTag,
            sources: [ALGORITHM_LAB_EVIDENCE_SOURCE],
            basisHint: 'LOCAL_COMPUTE',
            now: customNow,
          });

          return {
            replies: [algoLabDecision.directReply],
            reply: algoLabDecision.directReply,
            session_title: resolvedAlgoLabMeta.title.slice(0, 42) || 'Algorithm & Complexity Lab',
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            algorithmLabMeta: resolvedAlgoLabMeta,
            factVerification: directVerification,
          };
        }
      }
    }

    // 0E-PAPER. ĐỘNG CƠ RAG BÀI BÁO KHOA HỌC ARXIV & SEMANTIC SCHOLAR (Ngày 43 — v4.39, 0 slot Vercel mới)
    let paperRouteMatch: PaperRagRouteResult | null = null;
    let resolvedPaperRagMeta: PaperRagCompactMeta | undefined = undefined;
    let paperContextTag = '';
    let paperEvidenceText = '';
    let hasPaperRagContext = false;
    let paperWebSources: WebSource[] = [];

    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !hasElectronicsContext &&
      !hasMcuContext &&
      !hasLiveSandboxContext &&
      !hasAlgoLabContext &&
      !isExplicitStemCommand &&
      !isExplicitChemCommand &&
      !isExplicitMoleculeCommand &&
      !isExplicitBioCommand &&
      !isExplicitElecCommand &&
      !isExplicitMcuCmd &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      (!isEarlyFastPsychBypass || isExplicitPaperCmd || hasDirectAcademicPaperTarget) &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      paperRouteMatch = analyzePaperRagIntent(userText, {
        personaMode:
          isExplicitPaperCmd || hasDirectAcademicPaperTarget
            ? 'JARVIS_LAB'
            : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
        hasMoleculeViewMatch: hasMoleculeViewContext,
        hasBiologyMatch: hasBioRagContext,
        hasElectronicsMatch: hasElectronicsContext,
        hasMcuMatch: hasMcuContext,
        hasLiveCodeMatch: hasLiveSandboxContext,
        hasAlgoLabMatch: hasAlgoLabContext,
        hasRepoMatch: isRepoContextTurn,
      });

      if (paperRouteMatch) {
        let fetchedPapers: AcademicPaper[] = [];
        let s2RateLimited = false;

        try {
          onStatusTextChange?.('📚 ArXiv & Semantic Scholar • Đang tra cứu bài báo...');
          if (paperRouteMatch.identifier?.primaryId) {
            const detailRes = await fetchAcademicPaperDetail(paperRouteMatch.identifier.primaryId, {
              timeoutMs: 6500,
            });
            if (detailRes.ok && detailRes.paper) {
              fetchedPapers = [detailRes.paper];
            }
            s2RateLimited = Boolean(detailRes.s2RateLimited);
          } else {
            const searchRes = await searchAcademicPapers(paperRouteMatch.mappedQuery, {
              limit: 5,
              sort: paperRouteMatch.sort,
              source: paperRouteMatch.sourcePreference,
              timeoutMs: 6500,
            });
            if (searchRes.ok && searchRes.papers.length > 0) {
              fetchedPapers = searchRes.papers;
            }
            s2RateLimited = Boolean(searchRes.s2RateLimited);
          }
        } catch (paperErr: any) {
          console.warn('[PaperRAG] Lỗi tra cứu ArXiv/Semantic Scholar:', paperErr?.message || paperErr);
        } finally {
          onStatusTextChange?.(undefined);
        }

        resolvedPaperRagMeta = buildPaperRagCompactMeta({
          mode: paperRouteMatch.mode,
          query: paperRouteMatch.query,
          mappedQuery: paperRouteMatch.mappedQuery,
          explainMode: paperRouteMatch.explainMode,
          s2RateLimited,
          papers: fetchedPapers,
        });

        paperContextTag = buildPaperRagContextTag({
          mode: paperRouteMatch.mode,
          query: paperRouteMatch.query,
          mappedQuery: paperRouteMatch.mappedQuery,
          explainMode: paperRouteMatch.explainMode,
          s2RateLimited,
          papers: fetchedPapers,
        });
        hasPaperRagContext = true;

        const srcList: WebSource[] = [];
        const evidenceChunks: string[] = [];
        for (const p of fetchedPapers.slice(0, 3)) {
          if (p.absUrl) {
            srcList.push({
              title: p.arxivId ? `arXiv:${p.arxivId} — ${p.title}` : p.title,
              url: p.absUrl,
              domain: 'arxiv.org',
              source: 'arXiv',
              snippet: (p.tldr || p.abstract || '').slice(0, 220),
            });
          } else if (p.doi) {
            srcList.push({
              title: `DOI:${p.doi} — ${p.title}`,
              url: `https://doi.org/${p.doi}`,
              domain: 'doi.org',
              source: p.venue || 'DOI',
              snippet: (p.tldr || p.abstract || '').slice(0, 220),
            });
          } else if (p.s2Url) {
            srcList.push({
              title: p.title,
              url: p.s2Url,
              domain: 'semanticscholar.org',
              source: 'Semantic Scholar',
              snippet: (p.tldr || p.abstract || '').slice(0, 220),
            });
          }
          evidenceChunks.push(
            `${p.title} (${p.year ?? ''}) ${p.arxivId ? `arXiv:${p.arxivId}` : ''} ${
              typeof p.citationCount === 'number' ? `citations=${p.citationCount}` : ''
            } ${p.tldr || ''} ${p.abstract.slice(0, 600)}`
          );
        }
        paperWebSources = srcList;
        paperEvidenceText = evidenceChunks.join('\n').slice(0, 2500);

        // Fast-path 0-token cho /cite hoặc yêu cầu chỉ xuất trích dẫn BibTeX/APA/IEEE
        if (paperRouteMatch.explainMode === 'cite_only' && fetchedPapers.length > 0) {
          const directCiteReply = buildPaperCitationDirectReply(fetchedPapers, paperRouteMatch.query);
          const directVerification = verifyAssistantResponse({
            scope: 'SCIENCE',
            userMessage: userText,
            assistantText: directCiteReply,
            evidenceText: `${paperContextTag}\n${paperEvidenceText}`,
            sources: paperWebSources,
            basisHint: 'SCIENCE_REFERENCE',
            now: customNow,
          });

          return {
            replies: [directCiteReply],
            reply: directCiteReply,
            session_title: `Trích dẫn: ${fetchedPapers[0].title.slice(0, 32)}`,
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            paperRagMeta: resolvedPaperRagMeta,
            sources: paperWebSources,
            factVerification: directVerification,
          };
        }
      }
    }

    // 0E-LAB-NOTEBOOK. SỔ TAY CÔNG THỨC STEM & FLASHCARDS NGOẠI TUYẾN 0-TOKEN (Ngày 44 — v4.40)
    let labNotebookRouteMatch: LabNotebookRouteMatch | null = null;
    let labFlashcardAiContextTag = '';
    let hasLabFlashcardAiContext = false;
    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !hasElectronicsContext &&
      !hasMcuContext &&
      !hasLiveSandboxContext &&
      !hasAlgoLabContext &&
      !hasPaperRagContext &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      labNotebookRouteMatch = analyzeLabNotebookIntent(userText, {
        personaMode: isExplicitLabNotebookCmd
          ? 'JARVIS_LAB'
          : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
        hasPhysicsMatch: hasPhysicsContext,
        hasPlotMatch: hasPhysicsPlotContext,
        hasChemistryCalcMatch: hasChemistryContext,
        hasMoleculeViewMatch: hasMoleculeViewContext,
        hasBiologyMatch: hasBioRagContext,
        hasElectronicsMatch: hasElectronicsContext,
        hasMcuMatch: hasMcuContext,
        hasLiveCodeMatch: hasLiveSandboxContext,
        hasAlgoLabMatch: hasAlgoLabContext,
        hasRepoMatch: isRepoContextTurn,
        hasPaperMatch: hasPaperRagContext,
      });

      if (labNotebookRouteMatch && labNotebookRouteMatch.isZeroToken) {
        const currentLabVault = initialVault.labFormulaVault || (await loadLabFormulaVault());
        const zeroRes = executeZeroTokenLabNotebookRoute(
          labNotebookRouteMatch,
          currentLabVault,
          effectiveSessionId,
          customNow ? customNow.getTime() : Date.now()
        );
        if (zeroRes.updatedVault) {
          await saveLabFormulaVault(zeroRes.updatedVault);
        }
        return {
          replies: [zeroRes.replyText],
          reply: zeroRes.replyText,
          session_title: zeroRes.sessionTitle,
          should_update_title: recentChats.length === 0,
          conversation_state: 'expert_guidance',
          memory_note: '',
          jarvis_intent: 'system_command',
          labNotebookMeta: zeroRes.meta,
        };
      }

      if (labNotebookRouteMatch && labNotebookRouteMatch.mode === 'generate_ai') {
        const lastAiTurn = [...recentChats]
          .reverse()
          .find((m) => m.role === 'model' || m.sender === 'ai');
        labFlashcardAiContextTag = buildLabFlashcardAiContextTag(
          labNotebookRouteMatch,
          lastAiTurn?.text?.slice(0, 260)
        );
        hasLabFlashcardAiContext = Boolean(labFlashcardAiContextTag);
      }
    }

    // 0E-STEM. CẦU NỐI PHÒNG LAB STEM PYODIDE WASM (Ngày 31 — v4.27, nạp lười 0 MB RAM khi chưa dùng)
    let stemComputeOutput: StemComputeRunOutput | null = null;
    let hasPyodideContext = false;
    const hasHighConfMathCue =
      /(?:giải\s+(?:phương\s+trình|phuong\s+trinh|pt)|tìm\s+[a-zA-Z]\s+biết|đạo\s+hàm|dao\s+ham|tích\s+phân|tich\s+phan|nguyên\s+hàm|nguyen\s+ham|rút\s+gọn|rut\s+gon|khai\s+triển|khai\s+trien|ma\s+trận|ma\s+tran|\blim\b|```(?:python|py)\b)/i.test(
        userText
      );
    if (
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !hasElectronicsContext &&
      !hasMcuContext &&
      !hasLiveSandboxContext &&
      !hasAlgoLabContext &&
      !hasPaperRagContext &&
      !isExplicitLiveCodeCmd &&
      !isExplicitAlgoLabCmd &&
      !isExplicitPaperCmd &&
      !hasDirectAcademicPaperTarget &&
      !isEarlyFastPsychBypass &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasBudgetContext &&
      !hasChartContext &&
      !hasBriefingContext &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !likelyRedTeamTurn &&
      !attachedPdf &&
      !imageBase64
    ) {
      const stemIntent = analyzeStemComputeIntent(userText, {
        personaMode:
          isExplicitStemCommand || hasHighConfMathCue
            ? 'JARVIS_LAB'
            : earlyLocalCheck?.dualPersona?.persona,
        psychState: earlyLocalCheck?.psych?.psychState,
        intentMode: earlyLocalCheck?.intentMode,
        hasQuantMatch: hasQuantContext,
        hasFinancialMatch: hasFinancialAnalysis,
        hasBudgetMatch: hasBudgetContext,
        hasRedTeamMatch: likelyRedTeamTurn,
      });

      if (stemIntent.shouldRun) {
        try {
          onStatusTextChange?.('🧪 Pyodide WASM • Đang tính toán...');
          stemComputeOutput = await runStemCompute(stemIntent);
          if (stemComputeOutput?.execResult.ok && stemComputeOutput.contextTag) {
            hasPyodideContext = true;
          }
        } catch (pyErr: any) {
          console.warn('[PyodideSTEM] Fallback sang AI chính:', pyErr?.message || pyErr);
        } finally {
          onStatusTextChange?.(undefined);
        }

        // Fast-path 0-token cho lệnh /py thuần túy (tiết kiệm tối đa quota sinh viên)
        if (stemIntent.pureDirectExec && stemComputeOutput) {
          const meta = stemComputeOutput.messageMeta;
          const directReply = meta.ok
            ? meta.resultText
              ? `Đã chạy cục bộ bằng Pyodide WASM (${meta.executionMs}ms):\n\n\`${meta.resultText}\``
              : `Đã thực thi hoàn tất trên Pyodide WASM (${meta.executionMs}ms).`
            : meta.blockedReason
              ? `Sandbox Guard đã chặn đoạn mã trước khi thực thi: ${meta.blockedReason}`
              : meta.timedOut
                ? meta.error || 'Quá thời gian thực thi — Worker đã được ngắt an toàn.'
                : `Không thể thực thi mã Python cục bộ: ${meta.error || 'Lỗi không xác định.'}`;

          const directVerification = meta.ok
            ? verifyAssistantResponse({
                scope: 'SCIENCE',
                userMessage: userText,
                assistantText: directReply,
                evidenceText: stemComputeOutput.contextTag,
                sources: [stemComputeOutput.evidenceSource],
                basisHint: 'LOCAL_COMPUTE',
                now: customNow,
              })
            : undefined;

          return {
            replies: [directReply],
            reply: directReply,
            session_title: 'Phòng Lab Python WASM',
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            pyodideResult: meta,
            factVerification: directVerification,
          };
        }
      }
    }

    const shouldSkipExternalWeb =
      isEarlyFastPsychBypass ||
      (likelyRedTeamTurn && !forceWebSearch) ||
      (hasPhysicsContext && !forceWebSearch) ||
      (hasPhysicsPlotContext && !forceWebSearch) ||
      (hasChemistryContext && !forceWebSearch) ||
      (hasMoleculeViewContext && !forceWebSearch) ||
      (hasBioRagContext && !forceWebSearch) ||
      (hasElectronicsContext && !forceWebSearch) ||
      (hasMcuContext && !forceWebSearch) ||
      (hasLiveSandboxContext && !forceWebSearch) ||
      (hasAlgoLabContext && !forceWebSearch) ||
      (hasPaperRagContext && !forceWebSearch) ||
      (hasPyodideContext && !forceWebSearch) ||
      (isDeepReaderTurn && !deepRoute.alsoNeedsExternalWeb && !forceWebSearch) ||
      (isRepoContextTurn && !repoRoute.alsoNeedsExternalWeb && !forceWebSearch) ||
      (hasQuantContext && !forceWebSearch) ||
      (hasChartContext && !forceWebSearch) ||
      (hasBudgetContext && !forceWebSearch) ||
      (hasFinancialAnalysis && !forceWebSearch && !asksLatestNewsCompare);
    const needsWebSearch =
      !shouldSkipExternalWeb &&
      (shouldTriggerWebSearch(userText, forceWebSearch, hasBriefingContext, hasQuantContext) || shouldSearchForQuote);

    if (needsWebSearch) {
      try {
        if (onSearchStatusChange) onSearchStatusChange(true);
        webSearchContext = await performSmartWebSearch(
          safeUserText,
          safeRecentChats,
          forceWebSearch,
          chrono,
          quotedMatch,
          false,
          initialVault.knowledgeGraph
        );
      } catch (e: any) {
        console.warn('[AI Service] Tra cứu web gặp sự cố:', e?.message || e);
      } finally {
        if (onSearchStatusChange) onSearchStatusChange(false);
      }
    }

    // Gắn nguồn GitHub Repo vào webSearchContext.sources để thẻ nguồn & TextSelectionPopover hoạt động
    if (repoWebSources.length > 0) {
      const existingList = Array.isArray(webSearchContext.sources) ? webSearchContext.sources : [];
      const mergedRepoSources = [
        ...repoWebSources,
        ...existingList.filter((s: any) => s?.url && !repoWebSources.some((r) => r.url === s.url)),
      ].slice(0, 6);
      webSearchContext = {
        ...webSearchContext,
        searched: true,
        topic: webSearchContext.topic || 'GITHUB_REPO',
        sources: mergedRepoSources,
      };
    }

    // Gắn nguồn URL đã đọc sâu vào webSearchContext.sources để hiển thị NGUỒN TRÍCH DẪN & hỗ trợ Text Selection
    if (deepReaderSlice.sources.length > 0) {
      const existingList = Array.isArray(webSearchContext.sources) ? webSearchContext.sources : [];
      const mergedSources = [
        ...deepReaderSlice.sources,
        ...existingList.filter((s: any) => s?.url && !deepReaderSlice.sources.some((d) => d.url === s.url)),
      ].slice(0, 6);
      webSearchContext = {
        ...webSearchContext,
        searched: true,
        topic: webSearchContext.topic || 'URL_READER',
        sources: mergedSources,
      };
    }

    // Đảm bảo matchedSource đứng đầu mảng sources nếu đã khớp chuẩn từ tin nhắn gốc
    if (recentBriefingSources.length > 0 && (!webSearchContext.sources || webSearchContext.sources.length === 0)) {
      webSearchContext = {
        ...webSearchContext,
        sources: recentBriefingSources.slice(0, 3),
      };
    }

    if (quotedMatch?.matchedSource?.url) {
      const topMatched = {
        title: quotedMatch.matchedSource.title,
        url: quotedMatch.matchedSource.url,
        domain: quotedMatch.matchedSource.domain,
        source: quotedMatch.matchedSource.source,
        snippet: quotedMatch.quotedText,
      };
      const existingList = Array.isArray(webSearchContext.sources) ? webSearchContext.sources : [];
      const deduped = [
        topMatched,
        ...existingList.filter((s: any) => s?.url && s.url !== topMatched.url),
      ].slice(0, 4);
      webSearchContext = {
        ...webSearchContext,
        searched: true,
        sources: deduped,
      };
    }

    // LỚP 1 — PHẢN XẠ CỤC BỘ TRÊN MÁY: XUẤT ĐÚNG 1 NHÃN CHỈ ĐẠO DUY NHẤT
    // HẠNG MỤC 2: Tự động kế thừa ảnh từ 2 tin nhắn gần nhất nếu câu hỏi mang tính tham chiếu hoặc lượt trước lỗi
    const effectiveImageBase64 = imageBase64 || resolveCarriedOverVisionImage(userText, recentChats, imageBase64);
    const hasImage = Boolean(effectiveImageBase64);

    // 0-VISION-OCR (Ngày 46 — Phase 4 Vision Lab):
    // Miễn nhiễm 100% với tin nhắn không có ảnh (0ms overhead cho COMPANION_MIRROR, STOP_SIGNAL, PING, lệnh GĐ 1-3).
    // Nếu người dùng gõ `/ocr` tường minh mà chưa đính ảnh -> nhắc gọn 0-token.
    const slashOcrCheck = parseSlashOcrCommand(userText);
    if (slashOcrCheck && !hasImage) {
      const hintReply =
        'Lệnh `/ocr` cần ảnh đính kèm (bấm nút `+` → `📎 Tệp`, dán `Cmd+V` hoặc kéo-thả ảnh vào khung chat), hoặc mở `Cmd+K` → **👁️ Vision Lab — Quét OCR & Phân loại Ảnh (0-Token)** để quét ngay trên máy.';
      return {
        replies: [hintReply],
        reply: hintReply,
        session_title: 'Vision OCR cục bộ',
        should_update_title: recentChats.length === 0,
        conversation_state: 'expert_guidance',
        memory_note: '',
        jarvis_intent: 'system_command',
      };
    }

    let visionOcrPipelineResult: VisionOcrPipelineResult | null = null;
    let visionOcrContextTag = '';
    let resolvedVisionOcrMeta: VisionOcrMessageMeta | undefined = undefined;
    let visionPayloadImageBase64: string | undefined = effectiveImageBase64;

    if (hasImage && shouldRunVisionOcrPipeline(effectiveImageBase64)) {
      const effectiveOcrForcedMode: VisionUserForcedMode =
        visionOcrMode ||
        (screenCopilotOptions?.preferredSendMode === 'TEXT_FIRST_TOKEN_SAVER'
          ? 'OCR_ONLY'
          : screenCopilotOptions?.preferredSendMode === 'HYBRID_OCR_PLUS_VISION'
          ? 'INCLUDE_IMAGE'
          : 'AUTO');
      const shouldAutoInvertForDarkIde =
        screenCopilotOptions?.workspace === 'IDE_CODE' ? true : undefined;
      try {
        visionOcrPipelineResult = await runVisionOcrPipeline({
          userText,
          imageDataUrl: effectiveImageBase64,
          userForcedMode: effectiveOcrForcedMode,
          invertOverride: shouldAutoInvertForDarkIde,
          privacySettings,
          tokenMap: piiTokenMap,
          signal: externalSignal,
          onProgress: (pct) => {
            if (onStatusTextChange) {
              onStatusTextChange(`👁️ Vision OCR đang đọc ảnh... (${Math.round(pct)}%)`);
            }
          },
        });
      } catch (ocrErr: any) {
        console.warn('[VisionOCR] Lỗi pipeline cục bộ, fallback về Vision gốc:', ocrErr?.message || ocrErr);
      } finally {
        if (onStatusTextChange) {
          onStatusTextChange(undefined);
        }
      }

      if (visionOcrPipelineResult) {
        absorbPiiResult(visionOcrPipelineResult.piiResult);
        resolvedVisionOcrMeta = visionOcrPipelineResult.compactMeta;
        visionOcrContextTag = visionOcrPipelineResult.contextTag;

        // Lệnh tường minh `/ocr` (0-token AI): trả thẳng kết quả cục bộ không gọi OpenAI/Gemini
        if (visionOcrPipelineResult.isZeroTokenSlashOcr) {
          const directReply = visionOcrPipelineResult.directReplyText || 'Đã hoàn tất quét OCR cục bộ.';
          const zeroPiiMeta =
            visionOcrPipelineResult.piiResult.hadPii
              ? buildPiiShieldMeta(visionOcrPipelineResult.piiResult)
              : undefined;
          return {
            replies: [directReply],
            reply: directReply,
            session_title: `OCR • ${visionOcrPipelineResult.classification.categoryLabelVi}`,
            should_update_title: recentChats.length === 0,
            conversation_state: 'expert_guidance',
            memory_note: '',
            jarvis_intent: 'system_command',
            visionOcrMeta: resolvedVisionOcrMeta,
            piiShield: zeroPiiMeta,
          };
        }

        // Khi TEXT_FIRST_TOKEN_SAVER được chốt an toàn: bỏ đính base64 ảnh thô lên cloud cho lượt này
        visionPayloadImageBase64 = visionOcrPipelineResult.shouldIncludeRawImage
          ? effectiveImageBase64
          : undefined;
      }
    }

    const hasVisionOcrContext = Boolean(visionOcrContextTag);

    // 0E-VI. CHẾ ĐỘ SOI ẢNH CHUYÊN NGÀNH (VISION INSPECTOR — Ngày 47 — v4.43)
    // Nhận diện Mạch Breadboard / Biểu đồ Chứng khoán / Sơ đồ Cơ học (< 15ms, 0 token AI ở pha tiền soi)
    // Bảo toàn 100% Token-Saver Ngày 46 cho ảnh Code/Bảng chữ rõ nét & miễn nhiễm hoàn toàn chat đời thường.
    let visionInspectorRoute: RouteVisionInspectorResult | null = null;
    let visionInspectorPrecheck: VisionInspectorPrecheck | null = null;
    let visionInspectorContextTag = '';

    if (hasImage) {
      const autoBridgeInspectorMode: InspectorForcedOption =
        visionInspectorOptions?.forcedMode && visionInspectorOptions.forcedMode !== 'AUTO'
          ? visionInspectorOptions.forcedMode
          : screenCopilotOptions?.workspace === 'EDA_CAD_CIRCUIT'
          ? 'CIRCUIT_BREADBOARD'
          : screenCopilotOptions?.workspace === 'SPREADSHEET_FINANCE' &&
            (screenCopilotOptions.recommendInspectorBridge || screenCopilotOptions.hasChartOrDiagram)
          ? 'FINANCE_CHART'
          : 'AUTO';

      visionInspectorRoute = routeVisionInspector({
        userText,
        hasImage: true,
        ocrPrepass: visionOcrPipelineResult
          ? {
              cleanText: visionOcrPipelineResult.maskedOcrText,
              confidence: visionOcrPipelineResult.ocrResult.confidence,
              classification: visionOcrPipelineResult.classification,
            }
          : null,
        forcedInspectorMode: autoBridgeInspectorMode,
        personaMode: isEarlyFastPsychBypass ? 'COMPANION_MIRROR' : undefined,
      });

      if (visionInspectorRoute.shouldRun && visionInspectorRoute.mode) {
        // Khóa cứng chính sách Vision: luôn giữ ảnh gốc (hoặc ảnh ROI crop cận cảnh) gửi cho AI
        visionPayloadImageBase64 = effectiveImageBase64;
        if (resolvedVisionOcrMeta) {
          resolvedVisionOcrMeta = {
            ...resolvedVisionOcrMeta,
            routingMode: 'HYBRID_OCR_PLUS_VISION',
            canResendWithImage: false,
          };
        }
        if (onStatusTextChange && visionInspectorRoute.statusLabel) {
          onStatusTextChange(visionInspectorRoute.statusLabel);
        }
        try {
          const precheckOut = await runVisionInspectorPrecheck({
            mode: visionInspectorRoute.mode,
            confidence: visionInspectorRoute.confidence,
            imageDataUrl: effectiveImageBase64,
            ocrText: visionOcrPipelineResult?.ocrResult?.ok ? visionOcrPipelineResult.ocrResult.text : '',
            userPrompt: userText,
            roiApplied: Boolean(visionInspectorOptions?.roiApplied),
            privacySettings,
            tokenMap: piiTokenMap,
          });
          absorbPiiResult(precheckOut.piiResult);
          visionInspectorPrecheck = precheckOut.precheck;
          visionInspectorContextTag = precheckOut.contextTag;
        } catch (inspErr: any) {
          console.warn('[VisionInspector] Lỗi tiền soi cục bộ:', inspErr?.message || inspErr);
        }
      }
    }

    const hasVisionInspectorContext = Boolean(visionInspectorPrecheck && visionInspectorContextTag);

    // 0E-SC. SCREEN CO-PILOT CAPTURE BRIDGE (Ngày 48 — v4.44)
    let screenCopilotContextTag = '';
    let resolvedScreenCopilotMeta: ScreenCopilotCompactMeta | undefined = undefined;
    let screenCopilotSubDomain: ExpertDomain | undefined = undefined;

    if (screenCopilotOptions) {
      const combinedOcrText =
        visionOcrPipelineResult?.maskedOcrText ||
        screenCopilotOptions.preOcrText ||
        '';
      const combinedOcrConf =
        visionOcrPipelineResult?.ocrResult?.ok
          ? visionOcrPipelineResult.ocrResult.confidence
          : screenCopilotOptions.preOcrConfidence ?? 0;

      const scOut = buildScreenCopilotContext({
        workspace: screenCopilotOptions.workspace,
        captureMethod: screenCopilotOptions.captureMethod,
        windowLabel: screenCopilotOptions.windowLabel,
        width: screenCopilotOptions.width,
        height: screenCopilotOptions.height,
        roiApplied: screenCopilotOptions.roiApplied,
        redactionCount: screenCopilotOptions.redactionCount,
        ocrText: combinedOcrText,
        ocrConfidence: combinedOcrConf,
        ocrOk: Boolean(visionOcrPipelineResult?.ocrResult?.ok || combinedOcrText.length > 0),
        hasChartOrDiagram: Boolean(
          screenCopilotOptions.hasChartOrDiagram || hasVisionInspectorContext
        ),
        recommendInspectorBridge: Boolean(
          screenCopilotOptions.recommendInspectorBridge || hasVisionInspectorContext
        ),
        userPrompt: userText,
        preferredSendMode: screenCopilotOptions.preferredSendMode,
        frameDeltaPct: screenCopilotOptions.frameDeltaPct,
        secretAlertMaskedOverride: screenCopilotOptions.secretAlertMasked,
      });

      screenCopilotContextTag = scOut.contextTag;
      resolvedScreenCopilotMeta = sanitizeScreenCopilotMetaForStorage(scOut.compactMeta);
      screenCopilotSubDomain = scOut.suggestedSubDomain;

      if (!scOut.shouldIncludeRawImage && !hasVisionInspectorContext) {
        visionPayloadImageBase64 = undefined;
      } else if (effectiveImageBase64) {
        visionPayloadImageBase64 = effectiveImageBase64;
      }
    }

    const hasScreenCopilotContext = Boolean(screenCopilotContextTag && resolvedScreenCopilotMeta);
    const hasImageForModel = Boolean(visionPayloadImageBase64);

    const directive = buildLocalReflexDirective(
      userText,
      recentChats,
      needsWebSearch || webSearchContext.searched,
      chrono,
      telemetry,
      hasImage,
      webSearchContext.topic
    );

    // Liên thông subDomain chuyên môn từ bộ phân loại ảnh 6 nhóm (STEM_CODE, FINANCE_QUANT, STEM_PHYSICS_MECHANICS...)
    if (visionOcrPipelineResult?.classification?.suggestedSubDomain) {
      directive.domain = visionOcrPipelineResult.classification.suggestedSubDomain;
    }

    // Ưu tiên nạp đúng expertDomain, temperature <= 0.25 và maxTokens = 2000 cho Vision Inspector Ngày 47
    if (hasVisionInspectorContext && visionInspectorRoute?.expertDomain) {
      directive.domain = visionInspectorRoute.expertDomain;
      directive.intentMode = 'EXPERT_JARVIS';
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens ?? 2000, 2000);
    } else if (hasScreenCopilotContext && screenCopilotSubDomain) {
      directive.domain = screenCopilotSubDomain;
      directive.intentMode = 'EXPERT_JARVIS';
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens ?? 1800, 1800);
    }

    // 0E-RT. ĐỘNG CƠ PHẢN BIỆN CHIẾN LƯỢC (RED-TEAM STRATEGY MODE — Ngày 28 — v4.24)
    const redTeamIntent = detectRedTeamIntent(userText, {
      forceRedTeam: redTeamOptions?.forceRedTeam,
      forcedDomain: redTeamOptions?.forcedDomain,
      psychMode: directive.intentMode,
      hasMaskedSadness: directive.psych?.psychState === 'MASKED_SADNESS',
      isBudgetEntry: hasBudgetContext,
      isPureQuantCalc: hasQuantContext,
    });
    const redTeamActive = Boolean(
      redTeamIntent.shouldActivate &&
        (redTeamOptions?.forceRedTeam ||
          (!isDeepReaderTurn && !isRepoContextTurn && !hasQuantContext && !hasFinancialAnalysis && !hasBudgetContext && !hasChartContext && !hasBriefingContext))
    );
    let redTeamEvidence: RedTeamEvidenceBundle | null = null;
    let redTeamContextSlice = '';

    if (redTeamActive) {
      directive.intentMode = 'EXPERT_JARVIS';
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 2000);
      directive.dynamicTimeout = Math.max(directive.dynamicTimeout || 25000, 32000);
      directive.temperature = Math.min(directive.temperature ?? 0.3, 0.3);
      if (
        redTeamIntent.domain === 'INVESTMENT_ALLOCATION' ||
        redTeamIntent.domain === 'PERSONAL_FINANCE_BUDGET'
      ) {
        directive.domain = 'FINANCE_QUANT';
      }
      try {
        redTeamEvidence = await gatherRedTeamRealEvidence(redTeamIntent, safeUserText, {
          memoryVault: initialVault,
          sessionId: effectiveSessionId,
          capitalVndOverride: redTeamOptions?.capitalVnd,
          leverageOverride: redTeamOptions?.leverageMultiple,
        });
        redTeamContextSlice = buildRedTeamContextSlice(redTeamIntent, redTeamEvidence, 2200);
      } catch (rtErr: any) {
        console.warn('[RedTeam] Lỗi thu thập bằng chứng đa nguồn:', rtErr?.message || rtErr);
      }
    }

    if (quotedMatch) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1600);
      if (directive.intentMode === 'CASUAL_FRIEND' && (quotedMatch.matchedSource || directive.domain !== 'GENERAL')) {
        directive.intentMode = 'EXPERT_JARVIS';
      }
    }

    const isNewsRadarLive = Boolean(
      webSearchContext.searched &&
        typeof webSearchContext.formattedContext === 'string' &&
        webSearchContext.formattedContext.includes('[NEWS_RADAR_LIVE')
    );

    const isLiveMarketData = Boolean(
      webSearchContext.searched &&
        (webSearchContext.isLiveMarket ||
          (typeof webSearchContext.formattedContext === 'string' &&
            webSearchContext.formattedContext.includes('[LIVE_MARKET_DATA:')))
    );

    const isDeepResearchDossier = Boolean(
      webSearchContext.searched &&
        (webSearchContext.isDeepResearch ||
          webSearchContext.topic === 'DEEP_RESEARCH' ||
          (typeof webSearchContext.formattedContext === 'string' &&
            webSearchContext.formattedContext.includes('[AUTONOMOUS_RESEARCH_DOSSIER:')))
    );

    if (isRepoContextTurn) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 2000);
      directive.dynamicTimeout = Math.max(directive.dynamicTimeout || 25000, 32000);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'CODE_CS';
    } else if (isDeepReaderTurn) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 2000);
      directive.dynamicTimeout = Math.max(directive.dynamicTimeout || 25000, 32000);
      directive.temperature = Math.min(directive.temperature ?? 0.3, hasFinancialAnalysis ? 0.25 : 0.3);
      directive.intentMode = 'WEB_INTEL';
      if (hasFinancialAnalysis) {
        directive.domain = 'FINANCE_QUANT';
      }
    } else if (hasFinancialAnalysis) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 2000);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'FINANCE_QUANT';
    } else if (isLiveMarketData) {
      directive.dynamicMaxTokens = 1600;
      directive.temperature = 0.25;
      if (directive.intentMode !== 'WEB_INTEL') {
        directive.intentMode = 'WEB_INTEL';
      }
    } else if (isDeepResearchDossier) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 2400);
      directive.dynamicTimeout = 35000;
      directive.temperature = 0.25;
      if (directive.intentMode !== 'WEB_INTEL') {
        directive.intentMode = 'WEB_INTEL';
      }
    } else if (hasChartContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1400);
      directive.temperature = Math.min(directive.temperature ?? 0.3, 0.3);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'FINANCE_QUANT';
    } else if (hasBriefingContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1400);
      directive.temperature = Math.min(directive.temperature ?? 0.35, 0.35);
      directive.intentMode = 'EXPERT_JARVIS';
    } else if (hasQuantContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1600);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'FINANCE_QUANT';
    } else if (hasPhysicsContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1800);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'STEM_PHYSICS_MECH';
    } else if (hasPhysicsPlotContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1600);
      directive.temperature = Math.min(directive.temperature ?? 0.3, 0.3);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain =
        physicsPlotMatch?.mode === 'FUNCTION' ? 'STEM_MATH' : 'STEM_PHYSICS_MECH';
    } else if (hasChemistryContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1700);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'STEM_CHEM_BIO';
    } else if (hasElectronicsContext || hasMcuContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1700);
      directive.temperature = Math.min(directive.temperature ?? 0.3, 0.3);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'STEM_ELECTRONICS';
    } else if (hasLiveSandboxContext || hasAlgoLabContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1700);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      directive.domain = 'CODE_CS';
    } else if (hasPaperRagContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 2000);
      directive.dynamicTimeout = Math.max(directive.dynamicTimeout || 25000, 32000);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      if (!directive.domain || directive.domain === 'GENERAL') {
        directive.domain = 'CODE_CS';
      }
    } else if (hasPyodideContext) {
      directive.dynamicMaxTokens = Math.max(directive.dynamicMaxTokens, 1800);
      directive.temperature = Math.min(directive.temperature ?? 0.25, 0.25);
      directive.intentMode = 'EXPERT_JARVIS';
      if (!directive.domain || directive.domain === 'GENERAL') {
        directive.domain = 'STEM_MATH';
      }
    }

    const dualPersona = isRepoContextTurn
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: 'CODE_CS',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : redTeamActive
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain:
            redTeamIntent.domain === 'INVESTMENT_ALLOCATION' ||
            redTeamIntent.domain === 'PERSONAL_FINANCE_BUDGET'
              ? 'FINANCE_QUANT'
              : directive.domain || 'GENERAL',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : isDeepReaderTurn
      ? resolveDualPersona({
          intentMode: 'WEB_INTEL',
          expertDomain: hasFinancialAnalysis ? 'FINANCE_QUANT' : directive.domain || 'GENERAL',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
          outputFormat:
            hasFinancialAnalysis
              ? 'TABLE'
              : directive.dualPersona?.outputFormat && directive.dualPersona.outputFormat !== 'STANDARD'
              ? directive.dualPersona.outputFormat
              : 'DEEP_CITE',
          webTopic: 'URL_READER',
        })
      : hasFinancialAnalysis
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: 'FINANCE_QUANT',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
          outputFormat: 'TABLE',
        })
      : hasChartContext
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: 'FINANCE_QUANT',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : hasBriefingContext
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: directive.domain || 'GENERAL',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : hasPhysicsContext
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: 'STEM_PHYSICS_MECH',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : hasPhysicsPlotContext
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain:
            physicsPlotMatch?.mode === 'FUNCTION' ? 'STEM_MATH' : 'STEM_PHYSICS_MECH',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : hasChemistryContext
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: 'STEM_CHEM_BIO',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : hasPaperRagContext
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: directive.domain || 'CODE_CS',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
        })
      : hasQuantContext
      ? resolveDualPersona({
          intentMode: 'EXPERT_JARVIS',
          expertDomain: 'FINANCE_QUANT',
          psychProfile: directive.psych,
          chrono,
          hasImage,
          userText,
          outputFormat: 'TABLE',
        })
      : quotedMatch && directive.dualPersona?.persona !== 'JARVIS_LAB'
        ? resolveDualPersona({
            intentMode: quotedMatch.matchedSource ? 'WEB_INTEL' : 'EXPERT_JARVIS',
            expertDomain: directive.domain || 'GENERAL',
            psychProfile: directive.psych,
            chrono,
            hasImage,
            userText,
            outputFormat: isAskLinkIntent ? 'DEEP_CITE' : undefined,
            webTopic: webSearchContext.topic,
          })
        : isLiveMarketData
        ? resolveDualPersona({
            intentMode: 'WEB_INTEL',
            expertDomain: 'FINANCE_QUANT',
            psychProfile: directive.psych,
            chrono,
            hasImage,
            userText,
            outputFormat: 'TABLE',
            webTopic: 'MARKET_FINANCE',
          })
        : isDeepResearchDossier
        ? resolveDualPersona({
            intentMode: 'WEB_INTEL',
            expertDomain: directive.domain || 'GENERAL',
            psychProfile: directive.psych,
            chrono,
            hasImage,
            userText,
            outputFormat:
              directive.dualPersona?.outputFormat && directive.dualPersona.outputFormat !== 'STANDARD'
                ? directive.dualPersona.outputFormat
                : 'DEEP_CITE',
            webTopic: 'DEEP_RESEARCH',
          })
        : hasVisionInspectorContext && visionInspectorRoute?.expertDomain
        ? resolveDualPersona({
            intentMode: 'EXPERT_JARVIS',
            expertDomain: visionInspectorRoute.expertDomain,
            psychProfile: directive.psych,
            chrono,
            hasImage: true,
            userText,
          })
        : hasVisionOcrContext && visionOcrPipelineResult
        ? resolveDualPersona({
            intentMode: 'EXPERT_JARVIS',
            expertDomain: visionOcrPipelineResult.classification.suggestedSubDomain || 'VISION_LAB',
            psychProfile: directive.psych,
            chrono,
            hasImage: true,
            userText,
          })
        : directive.dualPersona ||
          resolveDualPersona({
            intentMode: directive.intentMode,
            expertDomain: directive.domain || 'GENERAL',
            psychProfile: directive.psych,
            chrono,
            hasImage,
            userText,
            outputFormat: isNewsRadarLive ? 'NEWS_BRIEF' : undefined,
            webTopic: webSearchContext.topic,
          });

    const psychTag = directive.psych?.directiveTag ? `${directive.psych.directiveTag}\n\n` : '';
    const personaTag = `${dualPersona.personaDirectiveTag}\n\n`;
    const playbookTag = dualPersona.domainPlaybook ? `${dualPersona.domainPlaybook}\n\n` : '';

    // 0F. LỚP KIỂM CHỨNG SỰ THẬT & CẦU NỐI TRA CỨU KHOA HỌC 0-PHÍ (Ngày 26 — v4.22)
    const hasRedTeamFinanceOrEvidence = Boolean(
      redTeamActive &&
        (redTeamIntent.domain === 'INVESTMENT_ALLOCATION' ||
          redTeamIntent.domain === 'PERSONAL_FINANCE_BUDGET' ||
          Boolean(redTeamEvidence?.stressTest?.capitalVnd) ||
          Boolean(redTeamEvidence && redTeamEvidence.sources.length > 0))
    );
    const hasLocalFinanceEngine = Boolean(
      hasQuantContext || hasFinancialAnalysis || hasChartContext || hasBudgetContext || hasRedTeamFinanceOrEvidence
    );
    let verificationScope: VerificationScope = isEarlyFastPsychBypass
      ? 'SKIP'
      : classifyVerificationScope({
          userMessage: userText,
          personaMode: dualPersona.persona,
          expertDomain: directive.domain,
          intentMode: directive.intentMode,
          hasLocalFinanceEngine,
          hasLiveMarketData: isLiveMarketData || Boolean(redTeamEvidence && redTeamEvidence.marketSnapshots.length > 0),
          hasPdfContext: isDeepReaderTurn,
          hasWebResearch: Boolean(webSearchContext.searched) || Boolean(redTeamEvidence && redTeamEvidence.sources.length > 0),
          hasScienceContext: hasPyodideContext || hasPhysicsContext || hasPhysicsPlotContext || hasChemistryContext || hasMoleculeViewContext || hasBioRagContext || hasElectronicsContext || hasMcuContext || hasLiveSandboxContext || hasAlgoLabContext || hasPaperRagContext,
          hasLocalStemEngine: hasPyodideContext || hasPhysicsContext || hasPhysicsPlotContext || hasChemistryContext || hasMoleculeViewContext || hasElectronicsContext || hasMcuContext || hasLiveSandboxContext || hasAlgoLabContext || Boolean(hasBioRagContext && (bioRouteMatch?.mode === 'dna' || bioRouteMatch?.mode === 'hardy_weinberg')),
        });

    let scienceRefBundle: ScienceReferenceBundle = {
      ok: false,
      summaryBlock: '',
      sources: [],
      evidenceText: '',
    };
    const shouldFetchScienceRef =
      (verificationScope === 'SCIENCE' || verificationScope === 'HYBRID') &&
      !isDeepReaderTurn &&
      !isRepoContextTurn &&
      !hasQuantContext &&
      !hasFinancialAnalysis &&
      !hasPhysicsContext &&
      !hasPhysicsPlotContext &&
      !hasChemistryContext &&
      !hasMoleculeViewContext &&
      !hasBioRagContext &&
      !hasElectronicsContext &&
      !hasMcuContext &&
      !hasLiveSandboxContext &&
      !hasAlgoLabContext &&
      !hasPaperRagContext &&
      !hasPyodideContext &&
      (!webSearchContext.searched || forceWebSearch);

    if (shouldFetchScienceRef) {
      try {
        scienceRefBundle = await fetchScienceReference(safeUserText, { timeoutMs: 3500 });
      } catch (e: any) {
        console.warn('[ScienceRef] Lỗi tra cứu khoa học qua /api/proxy:', e?.message || e);
      }
    }

    if (scienceRefBundle.ok) {
      verificationScope = classifyVerificationScope({
        userMessage: userText,
        personaMode: dualPersona.persona,
        expertDomain: directive.domain,
        intentMode: directive.intentMode,
        hasLocalFinanceEngine,
        hasLiveMarketData: isLiveMarketData,
        hasPdfContext: isDeepReaderTurn,
        hasWebResearch: Boolean(webSearchContext.searched),
        hasScienceContext: true,
      });
    }

    // Gom EvidenceBundle từ toàn bộ các bộ máy đã chạy trong lượt (Ngày 8–26)
    const verificationEvidenceParts: string[] = [];
    const verificationRawSources: RawSourceInput[] = [];

    if (hasQuantContext && quantPipelineResult) {
      if (quantPipelineResult.promptSlice) verificationEvidenceParts.push(quantPipelineResult.promptSlice);
      verificationRawSources.push({
        engineTag: 'local:quant-calculator',
        title: `Quant Engine (${quantPipelineResult.quantMeta?.headline || 'Tính toán cục bộ'})`,
      });
      if (Array.isArray(quantPipelineResult.sources)) {
        verificationRawSources.push(...quantPipelineResult.sources);
      }
    }
    if (hasFinancialAnalysis && financialAnalysisTag) {
      verificationEvidenceParts.push(financialAnalysisTag);
      verificationRawSources.push({
        engineTag: 'local:financial-analyzer',
        title: `Financial Statement Analyzer (${financialMeta?.entityLabel || 'BCTC'})`,
      });
      if (financialSources.length > 0) {
        verificationRawSources.push(...financialSources);
      }
    }
    if (hasChartContext && effectiveChartTag) {
      verificationEvidenceParts.push(effectiveChartTag);
      verificationRawSources.push({
        engineTag: 'local:chart-indicators',
        title: 'Technical Indicator Engine (MA20/MA50/RSI14)',
      });
    }
    if (hasBudgetContext && effectiveBudgetTag) {
      verificationEvidenceParts.push(effectiveBudgetTag);
      verificationRawSources.push({
        engineTag: 'local:student-budget',
        title: 'Student Budget Tracker (Cục bộ)',
      });
    }
    if (isDeepReaderTurn && deepReaderSlice.formattedContext) {
      verificationEvidenceParts.push(deepReaderSlice.formattedContext.slice(0, 4000));
      if (attachedPdf || getSessionDocuments(effectiveSessionId).some((d) => d.kind === 'pdf')) {
        verificationRawSources.push({
          engineTag: 'local:pdf-reader',
          title: attachedPdf ? `PDF: ${attachedPdf.fileName}` : 'Tài liệu PDF cục bộ (pdf.js)',
        });
      }
      if (deepReaderSlice.sources.length > 0) {
        verificationRawSources.push(...deepReaderSlice.sources);
      }
    }
    if (hasBriefingContext && effectiveBriefingTag) {
      verificationEvidenceParts.push(effectiveBriefingTag);
      if (recentBriefingSources.length > 0) {
        verificationRawSources.push(...recentBriefingSources);
      }
    }
    if (webSearchContext.searched && webSearchContext.formattedContext) {
      verificationEvidenceParts.push(String(webSearchContext.formattedContext).slice(0, 4000));
      if (Array.isArray(webSearchContext.sources) && webSearchContext.sources.length > 0) {
        verificationRawSources.push(...webSearchContext.sources);
      }
    }
    if (redTeamActive && redTeamEvidence) {
      if (redTeamContextSlice) {
        verificationEvidenceParts.push(redTeamContextSlice);
      }
      verificationRawSources.push({
        engineTag: 'local:red-team-stress-test',
        title: 'Red-Team Stress-Test Engine (Cục bộ)',
      });
      if (redTeamEvidence.sources.length > 0) {
        verificationRawSources.push(...redTeamEvidence.sources);
      }
    }
    if (scienceRefBundle.ok) {
      if (scienceRefBundle.evidenceText) {
        verificationEvidenceParts.push(scienceRefBundle.evidenceText);
      }
      if (scienceRefBundle.sources.length > 0) {
        verificationRawSources.push(...scienceRefBundle.sources);
      }
    }

    if (hasPhysicsContext && physicsMatch) {
      verificationEvidenceParts.push(physicsMatch.contextTag);
      verificationRawSources.push(physicsMatch.evidenceSource);
    }

    if (hasPhysicsPlotContext && physicsPlotMatch) {
      verificationEvidenceParts.push(physicsPlotMatch.contextTag);
      verificationRawSources.push(physicsPlotMatch.evidenceSource);
    }

    if (hasChemistryContext && chemistryContextTag) {
      verificationEvidenceParts.push(chemistryContextTag);
      verificationRawSources.push({
        engineTag: 'local_chem_engine',
        title: 'Động cơ Hóa học Cục bộ',
      });
      if (chemistryPubChemSources.length > 0) {
        verificationRawSources.push(...chemistryPubChemSources);
      }
    }

    if (hasMoleculeViewContext && moleculeContextTag && moleculeViewMatch) {
      verificationEvidenceParts.push(moleculeContextTag);
      verificationRawSources.push({
        engineTag: moleculeViewMatch.tier1EngineTag,
        title:
          moleculeViewMatch.tier1EngineTag === 'pubchem_3d_structure'
            ? 'Cấu trúc Phân tử 3D (PubChem / Cục bộ)'
            : 'Bảng Tuần Hoàn 118 Nguyên Tố (IUPAC)',
      });
    }

    if (hasBioRagContext && bioContextTag) {
      verificationEvidenceParts.push(bioContextTag);
      if (bioRouteMatch?.mode === 'dna' || bioRouteMatch?.mode === 'hardy_weinberg') {
        verificationRawSources.push({
          engineTag: 'local:biology-engine',
          title: 'Động cơ Sinh học Phân tử & Di truyền (Cục bộ)',
        });
      }
      if (bioRagBundle && bioRagBundle.sources.length > 0) {
        verificationRawSources.push(...bioRagBundle.sources);
      }
      if (bioRagBundle?.evidenceText) {
        verificationEvidenceParts.push(bioRagBundle.evidenceText);
      }
    }

    if (hasElectronicsContext && electronicsContextTag) {
      verificationEvidenceParts.push(electronicsContextTag);
      verificationRawSources.push({
        engineTag: 'local:electronics-calculator',
        category: 'LOCAL_ELECTRONICS_CALC',
        title: 'Electronics Circuit Engine (Local)',
        tier: 1,
      });
    }

    if (hasMcuContext && mcuContextTag) {
      verificationEvidenceParts.push(mcuContextTag);
      verificationRawSources.push({
        engineTag: 'local:mcu-pinout',
        category: 'LOCAL_MCU_PINOUT',
        title: 'MCU Pinout & Schematic Atlas (Local)',
        tier: 1,
      });
    }

    if (hasLiveSandboxContext && liveSandboxContextTag && liveCodeOutput) {
      verificationEvidenceParts.push(liveSandboxContextTag);
      verificationRawSources.push(liveCodeOutput.evidenceSource);
    }

    if (hasAlgoLabContext && algoLabContextTag) {
      verificationEvidenceParts.push(algoLabContextTag);
      verificationRawSources.push(ALGORITHM_LAB_EVIDENCE_SOURCE);
    }

    if (hasPaperRagContext && paperContextTag) {
      verificationEvidenceParts.push(paperContextTag);
      if (paperEvidenceText) {
        verificationEvidenceParts.push(paperEvidenceText);
      }
      if (paperWebSources.length > 0) {
        verificationRawSources.push(...paperWebSources);
      }
    }

    if (hasPyodideContext && stemComputeOutput) {
      verificationEvidenceParts.push(stemComputeOutput.contextTag);
      verificationRawSources.push(stemComputeOutput.evidenceSource);
    }

    const preBasisHint: VerificationBasis =
      hasLocalFinanceEngine || hasPyodideContext || hasLiveSandboxContext || hasAlgoLabContext || hasPhysicsContext || hasPhysicsPlotContext || hasChemistryContext || hasMoleculeViewContext || hasElectronicsContext || hasMcuContext || (hasBioRagContext && (bioRouteMatch?.mode === 'dna' || bioRouteMatch?.mode === 'hardy_weinberg'))
        ? resolvedChemistryMeta?.source === 'PUBCHEM_API'
          ? 'SCIENCE_REFERENCE'
          : 'LOCAL_COMPUTE'
        : isDeepReaderTurn && (attachedPdf || getSessionDocuments(effectiveSessionId).some((d) => d.kind === 'pdf'))
          ? 'PDF_DOCUMENT'
          : scienceRefBundle.ok || (hasBioRagContext && Boolean(bioRagBundle?.ok)) || (hasPaperRagContext && paperWebSources.length > 0)
            ? 'SCIENCE_REFERENCE'
            : verificationRawSources.length > 0
              ? 'LIVE_SOURCE'
              : 'MODEL_ONLY';

    const factVerificationDirective = buildFactVerificationDirective(verificationScope, preBasisHint);
    const sciencePrefix =
      scienceRefBundle.ok && scienceRefBundle.summaryBlock
        ? `${scienceRefBundle.summaryBlock}\n\n`
        : '';

    // Bơm thẻ [QUOTED_SELECTION: ...] <= 680 ký tự theo lượt khi có đoạn bôi đen
    let quotedSelectionTag = '';
    if (quotedMatch && quotedMatch.quotedText) {
      const intentLabel = isAskLinkIntent ? 'LINK_CITE' : 'DEEP_EXPLAIN';
      const srcTitle = (quotedMatch.matchedSource?.title || webSearchContext.sources?.[0]?.title || '')
        .replace(/"/g, "'")
        .slice(0, 120);
      const srcUrl = (quotedMatch.matchedSource?.url || webSearchContext.sources?.[0]?.url || '').slice(0, 180);
      const srcName = (quotedMatch.matchedSource?.source || webSearchContext.sources?.[0]?.source || 'Nguồn gốc')
        .replace(/"/g, "'")
        .slice(0, 40);
      const prefix = `[QUOTED_SELECTION: excerpt="`;
      const suffix = `" | matchedSourceTitle="${srcTitle}" | matchedSourceUrl="${srcUrl}" | intent="${intentLabel}"]`;
      const maxExcerptLen = Math.max(40, 680 - prefix.length - suffix.length);
      const maskedQuoteExcerpt = maskPiiLocally(quotedMatch.quotedText, privacySettings, piiTokenMap);
      absorbPiiResult(maskedQuoteExcerpt);
      const safeExcerpt = maskedQuoteExcerpt.maskedText
        .replace(/[\r\n]+/g, ' ')
        .replace(/"/g, "'")
        .slice(0, maxExcerptLen);
      quotedSelectionTag = `${prefix}${safeExcerpt}${suffix}`;

      if (isAskLinkIntent && srcUrl) {
        const isLongRss = srcUrl.includes('news.google.com/rss/articles/') || srcUrl.length > 95;
        const linkHint = isLongRss
          ? `[${srcName} — Xem bài gốc](${srcUrl})`
          : `[${srcName} — ${srcTitle.slice(0, 60) || 'Xem bài gốc'}](${srcUrl})`;
        quotedSelectionTag += `\n[QUOTE_RULE: Trả lời gọn trong 1 bong bóng tập trung đúng đoạn trích dẫn trên, kèm liên kết Markdown sạch: ${linkHint} và KHÔNG xả URL thô dài.]`;
      } else {
        quotedSelectionTag += `\n[QUOTE_RULE: Tập trung trả lời/giải thích sâu trực tiếp vào đoạn [QUOTED_SELECTION] trên trong 1 bong bóng mạch lạc.]`;
      }
    }

    const quotePrefix = quotedSelectionTag ? `${quotedSelectionTag}\n\n` : '';
    const briefingPrefix = effectiveBriefingTag
      ? `${effectiveBriefingTag}\n[BRIEFING_RULE: Trả lời ngắn gọn, sắc bén theo đúng dữ liệu trong [MORNING_BRIEFING_CONTEXT] (tối đa 3 gạch đầu dòng nếu là nhận định tổng hợp), tuyệt đối không bịa thêm số liệu.]\n\n`
      : '';
    const quantPrefix =
      hasQuantContext && quantPipelineResult?.promptSlice
        ? `${quantPipelineResult.promptSlice}\n[QUANT_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Giữ chính xác tuyệt đối mọi con số trong [QUANT_ENGINE_RESULT].]\n\n`
        : '';
    const financialPrefix =
      hasFinancialAnalysis && financialAnalysisTag
        ? `${financialAnalysisTag}\n[FINANCIAL_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Bắt buộc giữ nguyên chính xác 100% các con số trong [FINANCIAL_ANALYSIS_RESULT].]\n\n`
        : '';
    const chartPrefix =
      hasChartContext && effectiveChartTag
        ? `${effectiveChartTag}\n[CHART_HUD_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Phân tích kỹ thuật 2 chiều (cơ hội & rủi ro) gồm đúng 3 gạch đầu dòng sắc gọn (Xu hướng MA, Động lượng RSI, Quản trị rủi ro) bám chính xác 100% số liệu trong [MARKET_CHART_HUD]; không bịa số, không phán chắc thắng.]\n\n`
        : '';
    const budgetPrefix =
      hasBudgetContext && effectiveBudgetTag
        ? `${effectiveBudgetTag}\n[BUDGET_RULE: Trả lời ngắn gọn, tự nhiên trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Bám chính xác 100% từng con số trong [STUDENT_BUDGET_CONTEXT], khen hoặc nhắc khéo nhịp tiêu đúng trọng tâm, tuyệt đối không bịa thêm số liệu.]\n\n`
        : '';
    const redTeamPrefix =
      redTeamActive && redTeamContextSlice
        ? `${redTeamContextSlice}\n[RED_TEAM_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Giữ chính xác tuyệt đối số liệu trong LOCAL_STRESS_TEST & REAL_DATA, tuân thủ đúng 5 tiêu đề Markdown ### 1..5.]\n\n`
        : '';
    const physicsPrefix =
      hasPhysicsContext && physicsMatch?.contextTag
        ? `${physicsMatch.contextTag}${physicsSympyNote}\n[PHYSICS_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Giữ nguyên chính xác 100% các giá trị SI đã tính trong [PHYSICS_SOLVER_RESULT], giải thích trực giác vật lý ngắn gọn sắc sảo theo phong cách JARVIS_LAB, và trình bày công thức bằng LaTeX ($$...$$, \\pu{...}).]\n\n`
        : '';
    const physicsPlotPrefix =
      hasPhysicsPlotContext && physicsPlotMatch?.contextTag
        ? `${physicsPlotMatch.contextTag}\n[PHYSICS_PLOT_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Đồ thị SVG tương tác đã được gắn trực tiếp bên dưới; hãy bám chính xác phương trình & đặc trưng trong [PHYSICS_PLOT_SPEC] để giải thích ngắn gọn trực giác toán-vật lý bằng LaTeX.]\n\n`
        : '';
    const chemistryPrefix =
      hasChemistryContext && chemistryContextTag
        ? `${chemistryContextTag}\n[CHEM_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Giữ nguyên chính xác 100% hệ số cân bằng, khối lượng mol, pH, nồng độ, hiệu suất hoặc thông số PubChem trong [CHEM_LAB_RESULT], trình bày phương trình bằng LaTeX \\ce{...} gọn sắc.]\n\n`
        : '';
    const moleculePrefix =
      hasMoleculeViewContext && moleculeContextTag
        ? `${moleculeContextTag}\n[MOLECULE_PTABLE_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Thẻ tương tác nguyên tố/phân tử 2D-3D đã gắn ngay bên dưới; bám chính xác 100% số hiệu Z, cấu hình electron, Δχ hoặc cấu trúc phân tử trong [MOLECULE_PTABLE_CONTEXT] bằng LaTeX gọn sắc.]\n\n`
        : '';
    const bioRagPrefix =
      hasBioRagContext && bioContextTag
        ? `${bioContextTag}\n[BIO_RAG_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Thẻ dẫn chứng sinh học/DNA đã gắn ngay bên dưới; chỉ trích dẫn đúng các PMID, DOI, NCBI Gene hoặc Wikipedia thật có trong [BIOLOGY_RAG_CONTEXT], TUYỆT ĐỐI không tự bịa PMID hay DOI.]\n\n`
        : '';
    const electronicsPrefix =
      hasElectronicsContext && electronicsContextTag
        ? `${electronicsContextTag}\n[ELECTRONICS_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Giữ nguyên chính xác 100% mọi thông số điện tử đã tính cục bộ trong [ELECTRONICS_CIRCUIT_RESULT], trình bày công thức KaTeX ngắn gọn và lưu ý chọn giá trị chuẩn E24 / mức công suất an toàn.]\n\n`
        : '';
    const mcuPrefix =
      hasMcuContext && mcuContextTag
        ? `${mcuContextTag}\n[MCU_HARDWARE_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Thẻ sơ đồ chân/nối dây SVG & Mermaid đã gắn sẵn bên dưới; giữ nguyên chính xác 100% mọi số chân GPIO/I2C/SPI/UART và cảnh báo mức điện áp logic 3.3V/5V từ [MCU_SCHEMATIC_RESULT], tuyệt đối không bịa số chân.]\n\n`
        : '';
    const liveSandboxPrefix =
      hasLiveSandboxContext && liveSandboxContextTag
        ? `${liveSandboxContextTag}\n[LIVE_SANDBOX_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Giữ nguyên chính xác 100% kết quả thực thi thật (stdout/returnValue/lỗi) trong [LIVE_SANDBOX_RESULT], giải thích ngắn gọn hoặc chỉ nguyên nhân lỗi nếu ok=false.]\n\n`
        : '';
    const algoLabPrefix =
      hasAlgoLabContext && algoLabContextTag
        ? `${algoLabContextTag}\n[ALGO_LAB_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Thẻ trực quan hóa Algorithm Lab đã gắn sẵn bên dưới; giữ nguyên chính xác kết quả Big-O, hotspots, số bước trace hoặc cấu trúc dữ liệu trong [ALGORITHM_LAB_RESULT], kèm gợi ý tối ưu ngắn gọn.]\n\n`
        : '';
    const paperRagPrefix =
      hasPaperRagContext && paperContextTag
        ? `${paperContextTag}\n[PAPER_RAG_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Thẻ bài báo khoa học ArXiv/Semantic Scholar (kèm Abstract, BibTeX/APA/IEEE & link PDF) đã gắn ngay bên dưới; chỉ trích dẫn đúng arXiv ID, DOI, tác giả, năm, số trích dẫn và nội dung thật có trong [ACADEMIC_PAPER_RAG_CONTEXT].]\n\n`
        : '';
    const labFlashcardPrefix =
      hasLabFlashcardAiContext && labFlashcardAiContextTag
        ? `${labFlashcardAiContextTag}\n[LAB_FLASHCARD_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Dùng công thức bọc chuẩn $$...$$ hoặc \\ce{...} để người dùng bấm "Lưu Lab" 1 chạm ngay trên từng công thức.]\n\n`
        : '';
    const pyodidePrefix =
      hasPyodideContext && stemComputeOutput?.contextTag
        ? `${stemComputeOutput.contextTag}\n[PYODIDE_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Trình bày lời giải từng bước mạch lạc khớp 100% với kết quả đã kiểm chứng trong [PYODIDE_STEM_RESULT].]\n\n`
        : '';
    const visionOcrPrefix =
      hasVisionOcrContext && visionOcrContextTag
        ? `${visionOcrContextTag}\n${
            visionOcrPipelineResult?.needsLowConfidenceCrossCheck
              ? '[VISION_OCR_RULE: Độ tin cậy OCR thấp (< 70%); BẮT BUỘC đối chiếu trực tiếp với ảnh gốc thay vì tin mù văn bản OCR. Trả lời mạch lạc trong 1 bong bóng.]\n\n'
              : '[VISION_OCR_RULE: Dùng văn bản đã trích xuất trong [VISION_OCR_PREEXTRACT] (kèm ảnh gốc nếu có) để giải quyết chính xác yêu cầu trong 1 bong bóng mạch lạc.]\n\n'
          }`
        : '';
    const visionInspectorPrefix =
      hasVisionInspectorContext && visionInspectorContextTag
        ? `${visionInspectorContextTag}\n[VISION_INSPECTOR_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng sạch sẽ (mảng "replies" có đúng 1 phần tử). Bám sát cấu trúc chuyên ngành trong [VISION_INSPECTOR_PRECHECK], gắn thẻ [CRITICAL]/[WARNING]/[INFO] rõ ràng cho các phát hiện chính, tuyệt đối không bịa số liệu hay chân cắm không nhìn rõ.]\n\n`
        : '';

    const screenCopilotPrefix =
      hasScreenCopilotContext && screenCopilotContextTag
        ? `${screenCopilotContextTag}\n\n`
        : '';

    let finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${screenCopilotPrefix}${visionInspectorPrefix}${visionOcrPrefix}${redTeamPrefix}${physicsPrefix}${physicsPlotPrefix}${chemistryPrefix}${moleculePrefix}${bioRagPrefix}${electronicsPrefix}${mcuPrefix}${liveSandboxPrefix}${algoLabPrefix}${paperRagPrefix}${labFlashcardPrefix}${pyodidePrefix}${briefingPrefix}${quantPrefix}${financialPrefix}${chartPrefix}${budgetPrefix}${sciencePrefix}${quotePrefix}${safeUserText}\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}`;
    if (isRepoContextTurn && repoPromptBlock) {
      const extraWebBlock =
        webSearchContext.searched && webSearchContext.formattedContext
          ? `\n\n${webSearchContext.formattedContext}`
          : '';
      finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${quotePrefix}${repoPromptBlock}${extraWebBlock}\n\n[CÂU HỎI / TIN NHẮN CỦA NGƯỜI DÙNG]:\n${safeUserText}\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}`;
    } else if (isDeepReaderTurn && deepReaderSlice.formattedContext) {
      const extraWebBlock =
        webSearchContext.searched && webSearchContext.formattedContext
          ? `\n\n${webSearchContext.formattedContext}`
          : '';
      finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${financialPrefix}${quotePrefix}${deepReaderSlice.formattedContext}${extraWebBlock}\n\n[CÂU HỎI / TIN NHẮN CỦA NGƯỜI DÙNG]:\n${safeUserText}\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}`;
    } else if (webSearchContext.searched && webSearchContext.formattedContext) {
      if (isLiveMarketData) {
        finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${quotePrefix}${webSearchContext.formattedContext}\n\n[CÂU HỎI / TIN NHẮN CỦA NGƯỜI DÙNG]:\n${safeUserText}\n\n[QUY TẮC BẮT BUỘC KHI CÓ DỮ LIỆU THỊ TRƯỜNG THỰC]:\n- Dùng chính xác số liệu trong [LIVE_MARKET_DATA] ở trên để trả lời trọn vẹn trong 1 bong bóng duy nhất (mảng "replies" có đúng 1 phần tử).\n- Trình bày bảng Markdown gọn sắc (Mã/Tài sản | Giá hiện tại | Biến động | Nguồn) và ghi rõ giờ cập nhật GMT+7.\n- Nếu có EXACT_FX_CONVERSION đã tính sẵn, bắt buộc dùng đúng con số đó.\n- Nếu có SJC_FEED_UNAVAILABLE, ghi rõ chỉ có giá vàng thế giới & mức quy đổi tham khảo, CẤM tự bịa giá SJC.\n- KHÔNG xả link URL thô dài vì cụm Nguồn trích dẫn đã gắn tự động bên dưới.\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}`;
      } else if (isDeepResearchDossier) {
        finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${quotePrefix}${webSearchContext.formattedContext}\n\n[CÂU HỎI / TIN NHẮN CỦA NGƯỜI DÙNG]:\n${safeUserText}\n\n[QUY TẮC BẮT BUỘC KHI CÓ HỒ SƠ NGHIÊN CỨU SÂU]:\n- Tổng hợp đa nguồn từ [AUTONOMOUS_RESEARCH_DOSSIER] và [DEEP_PAGE_EXCERPTS] ở trên thành 1 báo cáo mạch lạc trong ĐÚNG 1 bong bóng duy nhất (mảng "replies" có đúng 1 phần tử).\n- Cấu trúc gợi ý rõ ràng: Tóm tắt cốt lõi -> Phân tích đa chiều / Đối chiếu bằng chứng (dùng bảng Markdown nếu là so sánh) -> Rủi ro / Điểm cần lưu ý.\n- Gắn trích dẫn số [1], [2], [3]... khớp đúng chỉ số trong [RANKED_SOURCES]; CẤM bịa số liệu hoặc trích dẫn ngoài hồ sơ, CẤM xả URL thô dài.\n- CẤM câu mở đầu/kết thúc rập khuôn kiểu "chờ mình chút" hay "hy vọng giúp ích".\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}`;
      } else if (isNewsRadarLive) {
        finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${quotePrefix}${webSearchContext.formattedContext}\n\n[CÂU HỎI / TIN NHẮN CỦA NGƯỜI DÙNG]:\n${safeUserText}\n\n[QUY TẮC BẮT BUỘC KHI CÓ DỮ LIỆU NEWS RADAR LIVE]:\n- Chỉ dùng sự kiện từ [NEWS_RADAR_LIVE] ở trên để trả lời trọn vẹn trong 1 bong bóng duy nhất (mảng "replies" có đúng 1 phần tử).\n- Trình bày dạng danh sách đánh số 1., 2., 3.... với **tiêu đề in đậm** + 1-2 dòng tóm tắt sắc gọn + [Tên báo • độ mới].\n- KHÔNG xả link URL thô vào nội dung vì cụm Nguồn trích dẫn đã gắn tự động bên dưới.\n- CẤM hứa hẹn câu giờ kiểu 'chờ mình chút', CẤM bịa thêm sự kiện.\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}`;
      } else {
        finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${quotePrefix}${webSearchContext.formattedContext}\n\n[CÂU HỎI / TIN NHẮN CỦA NGƯỜI DÙNG]:\n${safeUserText}\n\n[QUY TẮC BẮT BUỘC KHI CÓ DỮ LIỆU TÌM KIẾM WEB THỜI GIAN THỰC]:\n- Bắt buộc dùng sự kiện, số liệu, ngày tháng từ [DỮ LIỆU WEB THỜI GIAN THỰC] ở trên để trả lời chính xác tuyệt đối, KHÔNG dùng dữ liệu quá khứ.\n- TUYỆT ĐỐI CẤM hứa hẹn câu giờ kiểu 'chờ mình chút', 'để mình tìm' vì dữ liệu đã được cung cấp sẵn ngay ở trên.\n- Nếu người dùng có yêu cầu xin link/đường dẫn: Hãy chèn trực tiếp Markdown link gọn ([Tên nguồn — Tiêu đề](https://...)) từ kết quả tìm kiếm vào câu trả lời.\n- Vẫn giữ nguyên xưng hô và cá tính bạn bè như đã chỉ định, trả lời súc tích, sắc bén, tự nhiên.\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}`;
      }
    }

    let currentVault = initialVault;

    // 0G. TỰ ĐỘNG HỌC NGẦM ĐỒ THỊ TRI THỨC & BƠM LÁT CẮT [KNOWLEDGE_GRAPH_FOCUS] <= 320 KÝ TỰ (Ngày 27)
    let knowledgeGraphChanged = false;
    const shouldLearnIntoGraph =
      !isEmotionalChitChatTurn &&
      directive.intentMode !== 'STOP_SIGNAL' &&
      directive.intentMode !== 'PING' &&
      dualPersona.persona !== 'COMPANION_MIRROR' &&
      (dualPersona.persona === 'JARVIS_LAB' ||
        directive.domain === 'FINANCE_QUANT' ||
        directive.domain === 'CODE_CS' ||
        Boolean(directive.domain && directive.domain.startsWith('STEM_')) ||
        Boolean(webSearchContext.searched) ||
        isDeepReaderTurn ||
        isRepoContextTurn ||
        hasFinancialAnalysis ||
        hasChartContext ||
        redTeamActive ||
        Boolean(attachedPdf));

    if (shouldLearnIntoGraph) {
      try {
        const explicitTickers: string[] = [];
        if (financialResult?.normalizedInput?.ticker) {
          explicitTickers.push(financialResult.normalizedInput.ticker);
        }
        if (redTeamActive && redTeamIntent.extractedTickers.length > 0) {
          for (const sym of redTeamIntent.extractedTickers) {
            if (!explicitTickers.includes(sym)) explicitTickers.push(sym);
          }
        }
        const sanitizedKgUserText = sanitizeForMemoryStorage(userText);
        const ingested = ingestInteractionToGraph(currentVault.knowledgeGraph, {
          userText: sanitizedKgUserText,
          explicitTickers: explicitTickers.length > 0 ? explicitTickers : undefined,
          domain: directive.domain,
          sourceTitle: attachedPdf?.fileName ? sanitizeForMemoryStorage(attachedPdf.fileName) : undefined,
        });
        if (ingested.changed) {
          knowledgeGraphChanged = true;
          currentVault = {
            ...currentVault,
            knowledgeGraph: ingested.graph,
            updatedAt: Date.now(),
          };
          // Lưu nền bất đồng bộ, tuyệt đối không chặn hay làm lỗi luồng chat chính
          recordKnowledgeGraphFromInteraction({
            userText: sanitizedKgUserText,
            explicitTickers: explicitTickers.length > 0 ? explicitTickers : undefined,
            domain: directive.domain,
            sourceTitle: attachedPdf?.fileName ? sanitizeForMemoryStorage(attachedPdf.fileName) : undefined,
          }).catch(() => {});
        }
      } catch {
        // Never interrupt chat pipeline on graph ingestion errors
      }
    }

    const knowledgeGraphSlice =
      isEmotionalChitChatTurn || isEarlyFastPsychBypass || dualPersona.persona === 'COMPANION_MIRROR'
        ? ''
        : buildKnowledgeGraphSlice(currentVault.knowledgeGraph, {
            userText,
            personaMode: dualPersona.persona,
            expertDomain: webSearchContext.topic === 'NEWS_RADAR'
              ? 'NEWS_RADAR'
              : isDeepResearchDossier
              ? 'RESEARCH'
              : directive.domain,
            intentMode: directive.intentMode,
            maxChars: 320,
          });

    const memorySlice = buildMemoryContextSlice(currentVault, {
      persona: dualPersona.persona,
      intentMode: directive.intentMode,
      domain: directive.domain,
      userText,
    });

    // TRUY HỒI NGỮ NGHĨA CỤC BỘ (Semantic Recall Context)
    // Bỏ qua khi STOP_SIGNAL hoặc PING để giữ độ trễ tối thiểu
    const semanticRecallTag =
      (directive.intentMode === 'STOP_SIGNAL' || directive.intentMode === 'PING')
        ? ''
        : buildSemanticRecallContext({
            userText,
            intentMode: directive.intentMode,
            expertDomain: directive.domain,
            currentSessionId,
            activeNotebookId,
            sessions,
            notebooks,
            memoryVault: currentVault,
          });

    if (semanticRecallTag && semanticRecallTag.trim()) {
      finalUserMessage += `\n\n${semanticRecallTag.trim()}`;
    }

    // CHỌN LỌC DYNAMIC FEW-SHOT VÀNG ĐỘNG (Tiết kiệm Token & <= 520 ký tự)
    // Bỏ qua khi STOP_SIGNAL hoặc PING để giữ độ trễ tối thiểu (0 token thừa, phản hồi < 0.5s)
    const dynamicFewShotTag =
      (directive.intentMode === 'STOP_SIGNAL' || directive.intentMode === 'PING')
        ? ''
        : selectDynamicFewShot({
            intentMode: directive.intentMode,
            persona: dualPersona.persona,
            expertDomain: directive.domain,
            psychState: directive.psych?.psychState,
            webTopic: webSearchContext.topic,
            userText,
          });

    if (dynamicFewShotTag && dynamicFewShotTag.trim()) {
      finalUserMessage += `\n\n${dynamicFewShotTag.trim()}`;
    }

    // CẦU NỐI NGỮ CẢNH LƯỢT ĐẦU TIÊN (First-Turn Proactive Bridge — Day 14)
    // Chỉ tiêm khi lượt 1 (history rỗng) và không phải STOP_SIGNAL / PING
    const proactiveBridgeTag = buildProactiveBridgeTag({
      proactiveContextTag,
      history: recentChats,
      userText,
      intentMode: directive.intentMode,
    });

    if (proactiveBridgeTag) {
      finalUserMessage += `\n\n${proactiveBridgeTag}`;
    }

    if (knowledgeGraphSlice) {
      finalUserMessage += `\n\n${knowledgeGraphSlice}`;
    }

    if (sciencePrefix && !finalUserMessage.includes('[SCIENCE_REFERENCE:')) {
      finalUserMessage += `\n\n${sciencePrefix.trim()}`;
    }

    if (factVerificationDirective) {
      finalUserMessage += `\n\n${factVerificationDirective}`;
    }

    // Ngày 30: Kiểm soát Trần Ngữ cảnh Tổng hợp (Compound Context Budget Cap <= 4800 ký tự)
    // Khi nhiều lớp Giai đoạn 2 kích hoạt đồng thời (VD: PDF + BCTC + Red-Team + Verify + KG + Recall),
    // nén theo đúng 4 tầng ưu tiên cứng để bảo vệ 100% số liệu cục bộ và chi phí token.
    const activePhase2LayerCount =
      (hasQuantContext ? 1 : 0) +
      (hasFinancialAnalysis ? 1 : 0) +
      (hasBudgetContext ? 1 : 0) +
      (redTeamActive ? 1 : 0) +
      (hasPhysicsContext ? 1 : 0) +
      (hasPhysicsPlotContext ? 1 : 0) +
      (hasChemistryContext ? 1 : 0) +
      (hasMoleculeViewContext ? 1 : 0) +
      (hasBioRagContext ? 1 : 0) +
      (hasElectronicsContext ? 1 : 0) +
      (hasMcuContext ? 1 : 0) +
      (hasLiveSandboxContext ? 1 : 0) +
      (hasAlgoLabContext ? 1 : 0) +
      (hasPaperRagContext ? 1 : 0) +
      (labFlashcardPrefix ? 1 : 0) +
      (isRepoContextTurn ? 1 : 0) +
      (hasPyodideContext ? 1 : 0) +
      (hasVisionOcrContext ? 1 : 0) +
      (hasVisionInspectorContext ? 1 : 0) +
      (isDeepReaderTurn ? 1 : 0) +
      (webSearchContext.searched ? 1 : 0) +
      (scienceRefBundle.ok ? 1 : 0) +
      (knowledgeGraphSlice ? 1 : 0) +
      (semanticRecallTag ? 1 : 0);

    if (activePhase2LayerCount >= 3 && finalUserMessage.length > 5600) {
      const boundedCompoundBlock = composeBoundedPhase2Context(
        [
          ...(physicsPrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: physicsPrefix }] : []),
          ...(physicsPlotPrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: physicsPlotPrefix }] : []),
          ...(chemistryPrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: chemistryPrefix }] : []),
          ...(moleculePrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: moleculePrefix }] : []),
          ...(bioRagPrefix
            ? [
                {
                  priority:
                    bioRouteMatch?.mode === 'dna' || bioRouteMatch?.mode === 'hardy_weinberg'
                      ? ('CRITICAL_LOCAL_COMPUTE' as const)
                      : ('PRIMARY_EVIDENCE' as const),
                  content: bioRagPrefix,
                },
              ]
            : []),
          ...(electronicsPrefix
            ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: electronicsPrefix }]
            : []),
          ...(mcuPrefix
            ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: mcuPrefix }]
            : []),
          ...(liveSandboxPrefix
            ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: liveSandboxPrefix }]
            : []),
          ...(algoLabPrefix
            ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: algoLabPrefix }]
            : []),
          ...(paperRagPrefix
            ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: paperRagPrefix }]
            : []),
          ...(isRepoContextTurn && repoPromptBlock
            ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: repoPromptBlock }]
            : []),
          ...(labFlashcardPrefix
            ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: labFlashcardPrefix }]
            : []),
          ...(pyodidePrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: pyodidePrefix }] : []),
          ...(screenCopilotPrefix ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: screenCopilotPrefix }] : []),
          ...(visionInspectorPrefix ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: visionInspectorPrefix }] : []),
          ...(visionOcrPrefix ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: visionOcrPrefix }] : []),
          ...(quantPrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: quantPrefix }] : []),
          ...(financialPrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: financialPrefix }] : []),
          ...(budgetPrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: budgetPrefix }] : []),
          ...(redTeamPrefix ? [{ priority: 'CRITICAL_LOCAL_COMPUTE' as const, content: redTeamPrefix }] : []),
          ...(isDeepReaderTurn && deepReaderSlice.formattedContext
            ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: deepReaderSlice.formattedContext }]
            : []),
          ...(webSearchContext.searched && webSearchContext.formattedContext
            ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: String(webSearchContext.formattedContext) }]
            : []),
          ...(briefingPrefix ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: briefingPrefix }] : []),
          ...(chartPrefix ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: chartPrefix }] : []),
          ...(sciencePrefix ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: sciencePrefix }] : []),
          ...(quotePrefix ? [{ priority: 'PRIMARY_EVIDENCE' as const, content: quotePrefix }] : []),
          ...(factVerificationDirective
            ? [{ priority: 'VERIFICATION_DIRECTIVE' as const, content: factVerificationDirective }]
            : []),
          ...(knowledgeGraphSlice ? [{ priority: 'PERSONAL_MEMORY' as const, content: knowledgeGraphSlice }] : []),
          ...(semanticRecallTag ? [{ priority: 'PERSONAL_MEMORY' as const, content: semanticRecallTag }] : []),
        ],
        4800
      );
      const tailParts = [dynamicFewShotTag, proactiveBridgeTag].filter((s) => Boolean(s && s.trim()));
      finalUserMessage = `${chrono.directiveTag}\n${psychTag}${personaTag}${playbookTag}${boundedCompoundBlock}\n\n[CÂU HỎI / TIN NHẮN CỦA NGƯỜI DÙNG]:\n${safeUserText}\n\n${directive.directivePrompt}\n\n${userStyle.styleHint}${tailParts.length > 0 ? `\n\n${tailParts.join('\n\n')}` : ''}`;
    }

    // Tổng hợp kết quả PII Shield cho lượt gọi (0 chứa giá trị thật) & bơm thẻ ngắn khi hadPii === true
    const piiAggregateResult: PiiMaskResult = {
      maskedText: safeUserText,
      hadPii: piiTotalMasked > 0,
      totalMasked: piiTotalMasked,
      countsByCategory: piiCountsByCategory,
      redactionSummary: Object.entries(piiCountsByCategory)
        .filter(([, count]) => typeof count === 'number' && count > 0)
        .map(([cat, count]) => {
          const labels: Record<PiiCategory, string> = {
            SECRET_KEY: 'API Key / Secret',
            PASSWORD: 'Mật khẩu / PIN',
            PAYMENT_CARD: 'Thẻ thanh toán',
            BANK_ACCOUNT: 'STK ngân hàng',
            NATIONAL_ID: 'CCCD / CMND / MST',
            VN_PHONE: 'SĐT',
            EMAIL: 'Email',
            CUSTOM_TERM: 'Từ khóa riêng',
          };
          return `${labels[cat as PiiCategory] || cat} (${count})`;
        }),
      tokenMap: piiTokenMap,
    };

    if (piiAggregateResult.hadPii) {
      finalUserMessage += `\n\n${buildPiiShieldDirective()}`;
      recordSessionPiiMask(piiAggregateResult);
    }

    const piiShieldMeta = buildPiiShieldMeta(piiAggregateResult);
    const applyPiiPostProcessing = (targetPayload: AIResponsePayload) => {
      if (piiAggregateResult.hadPii && Array.isArray(targetPayload.replies)) {
        targetPayload.replies = targetPayload.replies.map((r) =>
          typeof r === 'string' ? rehydratePiiReply(r, piiTokenMap, privacySettings) : r
        );
        if (typeof targetPayload.reply === 'string') {
          targetPayload.reply = rehydratePiiReply(targetPayload.reply, piiTokenMap, privacySettings);
        }
      }
      if (piiShieldMeta) {
        targetPayload.piiShield = piiShieldMeta;
      }
    };

    const attachRedTeamMetadata = (targetPayload: AIResponsePayload) => {
      if (!redTeamActive || !redTeamEvidence) return;
      const combinedReply = (targetPayload.replies || []).join('\n').trim();
      targetPayload.redTeamMeta = extractRedTeamMessageMeta(
        combinedReply,
        redTeamIntent,
        redTeamEvidence
      );
      if (redTeamEvidence.sources.length > 0) {
        const existing = Array.isArray(targetPayload.sources) ? targetPayload.sources : [];
        const seen = new Set(existing.map((s) => (s?.url || '').toLowerCase().replace(/\/+$/, '')));
        const merged = [...existing];
        for (const s of redTeamEvidence.sources) {
          const k = (s.url || '').toLowerCase().replace(/\/+$/, '');
          if (k && !seen.has(k)) {
            seen.add(k);
            merged.push(s);
          }
        }
        targetPayload.sources = merged.slice(0, 6);
      }
    };

    const attachVisionInspectorMetadata = (targetPayload: AIResponsePayload) => {
      if (!visionInspectorPrecheck) return;
      const assistantCombinedText = (targetPayload.replies || []).join('\n').trim();
      const parsedFindings = parseInspectorFindingsFromReply(
        assistantCombinedText,
        visionInspectorPrecheck
      );
      targetPayload.visionInspector = sanitizeInspectorMetadataForStorage({
        mode: visionInspectorPrecheck.mode,
        modeLabelVi: INSPECTOR_MODE_LABELS_VI[visionInspectorPrecheck.mode],
        confidence: visionInspectorPrecheck.confidence,
        quality: visionInspectorPrecheck.quality,
        piiRedactedCount: visionInspectorPrecheck.piiRedactedCount,
        roiApplied: visionInspectorPrecheck.roiApplied,
        signals: visionInspectorPrecheck.signals,
        findings: parsedFindings,
        quickBridges: visionInspectorPrecheck.quickBridges,
      });
    };

    const attachFactVerificationReport = (
      targetPayload: AIResponsePayload,
      extraSources: RawSourceInput[] = []
    ) => {
      const hasInspectorLowClarity = Boolean(
        visionInspectorPrecheck &&
          (visionInspectorPrecheck.quality.isBlurry ||
            visionInspectorPrecheck.quality.isUnderexposed ||
            visionInspectorPrecheck.quality.isOverexposed)
      );
      const effectiveScope: VerificationScope =
        verificationScope !== 'SKIP'
          ? verificationScope
          : hasInspectorLowClarity && visionInspectorPrecheck
          ? visionInspectorPrecheck.mode === 'FINANCE_CHART'
            ? 'FINANCE'
            : 'SCIENCE'
          : 'SKIP';

      if (effectiveScope === 'SKIP') {
        targetPayload.factVerification = undefined;
        return;
      }
      const assistantCombinedText = (targetPayload.replies || []).join('\n').trim();
      const mergedRawSources: RawSourceInput[] = [
        ...verificationRawSources,
        ...extraSources,
        ...(Array.isArray(targetPayload.sources) ? targetPayload.sources : []),
      ];
      const report = verifyAssistantResponse({
        scope: effectiveScope,
        userMessage: userText,
        assistantText: assistantCombinedText,
        evidenceText: verificationEvidenceParts.join('\n'),
        sources: mergedRawSources,
        basisHint: preBasisHint,
        visionLowClarity: hasInspectorLowClarity,
        visionClarityAdvisory: visionInspectorPrecheck?.quality?.advisory,
        now: customNow,
      });
      targetPayload.factVerification = report;

      // Đồng bộ nguồn sạch có URL vào parsed.sources để Bôi đen "✦ Hỏi Tomorrow" khớp chính xác link gốc
      const verifiedWebSources: WebSource[] = report.sources
        .filter((s) => Boolean(s.url && isCleanSourceUrl(s.url)))
        .map((s) => ({
          title: s.title,
          url: s.url!,
          domain: s.domain,
          source: s.domain,
        }));
      if (verifiedWebSources.length > 0) {
        const existingClean = (Array.isArray(targetPayload.sources) ? targetPayload.sources : []).filter(
          (s) => Boolean(s?.url && isCleanSourceUrl(s.url))
        );
        const seenUrls = new Set(existingClean.map((s) => s.url.toLowerCase().replace(/\/+$/, '')));
        const combined = [...existingClean];
        for (const vs of verifiedWebSources) {
          const k = vs.url.toLowerCase().replace(/\/+$/, '');
          if (!seenUrls.has(k)) {
            seenUrls.add(k);
            combined.push(vs);
          }
        }
        targetPayload.sources = combined.slice(0, isLiveMarketData ? 6 : 5);
      }
    };

    const systemPrompt = buildSystemPrompt(
      userMemory,
      safeRecentChats,
      safePreviousSessionMessages,
      userStyle.styleHint,
      chrono,
      memorySlice,
      semanticRecallTag,
      dynamicFewShotTag,
      proactiveBridgeTag,
      knowledgeGraphSlice
    );

    const ensureKnowledgeGraphSyncOnPayload = (targetPayload: AIResponsePayload) => {
      if (!knowledgeGraphChanged) return;
      if (targetPayload.memoryUpdate?.vault) {
        const mergedVault = migrateAndNormalizeVault(targetPayload.memoryUpdate.vault, chrono);
        targetPayload.memoryUpdate = updateProfileWithVault(userMemory, {
          ...mergedVault,
          knowledgeGraph: currentVault.knowledgeGraph,
        });
      } else {
        targetPayload.memoryUpdate = updateProfileWithVault(userMemory, currentVault);
      }
    };

    const attachPsychStateMemory = (targetPayload: AIResponsePayload) => {
      const strongStates: PsychState[] = [
        'STRESSED_OVERWHELMED',
        'LOW_DOWN_DEFLATED',
        'MASKED_SADNESS',
        'EXCITED_HYPED',
      ];
      if (directive.psych && strongStates.includes(directive.psych.psychState)) {
        const stateLabels: Record<string, string> = {
          STRESSED_OVERWHELMED: 'Áp lực / quá tải',
          LOW_DOWN_DEFLATED: 'Tâm trạng tụt mood / chán nản',
          MASKED_SADNESS: 'Nỗi buồn ngầm cần sẻ chia',
          EXCITED_HYPED: 'Hào hứng phấn khích',
        };
        const psychNote = stateLabels[directive.psych.psychState];
        if (psychNote) {
          const baseVault = targetPayload.memoryUpdate?.vault
            ? migrateAndNormalizeVault(targetPayload.memoryUpdate.vault, chrono)
            : currentVault;
          const updatedVault = mergeMemoryIntoVault(baseVault, { memory_note: psychNote, userMessage: sanitizeForMemoryStorage(userText) }, chrono, directive.psych);
          targetPayload.memoryUpdate = updateProfileWithVault(userMemory, updatedVault);
        }
      }
    };

    // =========================================================================
    // HẠNG MỤC 3: HYBRID AI ROUTER (Primary OpenAI -> 3 Tầng Gemini Free Chain)
    // Cấp phát Token Động & Dynamic Timeout: 250 tokens / 8s cho chat ngắn;
    // 1200 tokens / 30s cho code/bảng/finance; 2000 tokens / 30s cho STEM/Vision.
    // =========================================================================
    const failoverTrace: string[] = [];

    // 1. BỘ NÃO CHÍNH SIÊU TỐC: OPENAI (gpt-4o-mini, dynamic tokens/timeout, silent circuit breaker)
    if (OPENAI_API_KEY && !isOpenAIUnavailable) {
      try {
        const openAiRaw = await callOpenAI(
          systemPrompt,
          finalUserMessage,
          safeRecentChats,
          visionPayloadImageBase64,
          directive.dynamicMaxTokens,
          directive.dynamicTimeout,
          directive.temperature ?? 0.75,
          externalSignal
        );
        let parsed = parseAIResponseJson(openAiRaw, safeUserText, safeRecentChats, webSearchContext.sources);
        if (
          parsed &&
          parsed.replies &&
          isEmptyTeaserReply(parsed.replies) &&
          (directive.intentMode === 'EXPERT_JARVIS' || directive.domain === 'CODE_CS' || directive.isFollowUpPrompt)
        ) {
          try {
            const forcedMsg = `${finalUserMessage}\n\n[CẢNH BÁO BẮT BUỘC]: Trả lời trực tiếp bằng ví dụ/code đầy đủ ngay trong mảng replies[0], CẤM chỉ nói câu dẫn mồi.`;
            const retryRaw = await callOpenAI(
              systemPrompt,
              forcedMsg,
              safeRecentChats,
              visionPayloadImageBase64,
              directive.dynamicMaxTokens,
              directive.dynamicTimeout,
              0.25,
              externalSignal
            );
            const retryParsed = parseAIResponseJson(retryRaw, safeUserText, safeRecentChats, webSearchContext.sources);
            if (retryParsed && retryParsed.replies && !isEmptyTeaserReply(retryParsed.replies)) {
              parsed = retryParsed;
            }
          } catch (retryErr: any) {
            if (retryErr instanceof UserAbortError || retryErr?.name === 'UserAbortError' || externalSignal?.aborted) {
              throw new UserAbortError();
            }
          }
        }
        if (parsed && parsed.replies && parsed.replies.length > 0) {
          const rawNote = parsed.memory_note || (parsed as any).memoryNote || '';
          const rawUpdate = (parsed as any).memory_update;
          if (rawNote || rawUpdate) {
            let noteToSave = sanitizeForMemoryStorage(rawNote);
            if (chrono.period !== 'LATE_NIGHT' && (noteToSave.toLowerCase().includes('thức khuya') || noteToSave.toLowerCase().includes('thức đêm'))) {
              noteToSave = '';
              parsed.memory_note = '';
              parsed.memoryNote = '';
            }
            const updatedVault = mergeMemoryIntoVault(
              currentVault,
              {
                memory_note: noteToSave,
                memory_update: rawUpdate,
                userMessage: sanitizeForMemoryStorage(userText),
              },
              chrono,
              directive.psych
            );
            parsed.memoryUpdate = updateProfileWithVault(userMemory, updatedVault);
          }
          attachPsychStateMemory(parsed);
          ensureKnowledgeGraphSyncOnPayload(parsed);
          if (quantPipelineResult?.quantMeta) {
            parsed.quantMeta = quantPipelineResult.quantMeta;
          }
          if (financialMeta) {
            parsed.financialMeta = financialMeta;
          }
          if (stemComputeOutput?.messageMeta) {
            parsed.pyodideResult = stemComputeOutput.messageMeta;
          }
          if (hasPhysicsContext && physicsMatch?.messageMeta) {
            parsed.physicsMeta = physicsMatch.messageMeta;
          }
          if (resolvedPhysicsPlotMeta) {
            parsed.physicsPlotMeta = resolvedPhysicsPlotMeta;
          }
          if (resolvedChemistryMeta) {
            parsed.chemistryResult = resolvedChemistryMeta;
          }
          if (resolvedMoleculeViewMeta) {
            parsed.moleculeViewMeta = resolvedMoleculeViewMeta;
          }
          if (resolvedBioRagMeta) {
            parsed.bioRagMeta = resolvedBioRagMeta;
          }
          if (resolvedElectronicsResult) {
            parsed.electronicsResult = resolvedElectronicsResult;
          }
          if (resolvedMcuResult) {
            parsed.mcuSchematicResult = resolvedMcuResult;
          }
          if (resolvedAlgoLabMeta) {
            parsed.algorithmLabMeta = resolvedAlgoLabMeta;
          }
          if (resolvedRepoSummaryCard) {
            parsed.repoSummaryCard = resolvedRepoSummaryCard;
          }
          if (resolvedPaperRagMeta) {
            parsed.paperRagMeta = resolvedPaperRagMeta;
          }
          if (resolvedVisionOcrMeta) {
            parsed.visionOcrMeta = resolvedVisionOcrMeta;
          }
          if (resolvedScreenCopilotMeta) {
            parsed.screenCopilotMeta = resolvedScreenCopilotMeta;
          }
          if (isEmotionalChitChatTurn) {
            parsed.sources = [];
          } else if (webSearchContext.searched) {
            parsed.sources = webSearchContext.sources;
            parsed.searchQuery = webSearchContext.query;
            parsed.isWebSearched = true;
          } else if (paperWebSources.length > 0) {
            parsed.sources = paperWebSources;
          } else if (bioWebSources.length > 0) {
            parsed.sources = bioWebSources;
          } else if (chemistryPubChemSources.length > 0) {
            parsed.sources = chemistryPubChemSources;
          } else if (quantPipelineResult?.sources && quantPipelineResult.sources.length > 0) {
            parsed.sources = quantPipelineResult.sources;
          } else if (financialSources.length > 0) {
            parsed.sources = financialSources;
          }
          attachRedTeamMetadata(parsed);
          attachVisionInspectorMetadata(parsed);
          attachFactVerificationReport(parsed);
          applyPiiPostProcessing(parsed);
          return parsed;
        }
      } catch (err: any) {
        if (err instanceof UserAbortError || err?.name === 'UserAbortError' || externalSignal?.aborted) {
          throw new UserAbortError();
        }
        const errMsg = err?.message || String(err);
        const cleanMsg = extractApiErrorMessage(errMsg);
        failoverTrace.push(`OpenAI:${cleanMsg.slice(0, 60)}`);
        console.warn('[AI Router Failover]:', `OpenAI gặp sự cố (${errMsg}), tự động chuyển ngầm sang Gemini`);
      }
    }

    // 2. CHUỖI DỰ PHÒNG NGẦM: GEMINI MODEL FALLBACK CHAIN (MIỄN PHÍ 3 TẦNG)
    const preferSmartFlash = Boolean(
      directive.domain?.startsWith('STEM_') || directive.domain === 'VISION_LAB'
    );
    for (let keyIdx = 0; keyIdx < ALL_GEMINI_KEYS.length; keyIdx++) {
      if (externalSignal?.aborted) {
        throw new UserAbortError();
      }
      const key = ALL_GEMINI_KEYS[keyIdx];
      try {
        const rawRes = await callModelFallbackChain(
          key,
          systemPrompt,
          finalUserMessage,
          visionPayloadImageBase64,
          webSearchContext.searched && !isLiveMarketData,
          directive.dynamicMaxTokens,
          directive.dynamicTimeout,
          safeRecentChats,
          directive.temperature ?? 0.7,
          preferSmartFlash,
          hasImageForModel,
          failoverTrace,
          externalSignal
        );
        let parsed = parseAIResponseJson(rawRes.text, safeUserText, safeRecentChats, webSearchContext.sources);
        if (
          parsed &&
          parsed.replies &&
          isEmptyTeaserReply(parsed.replies) &&
          (directive.intentMode === 'EXPERT_JARVIS' || directive.domain === 'CODE_CS' || directive.isFollowUpPrompt)
        ) {
          try {
            const forcedMsg = `${finalUserMessage}\n\n[CẢNH BÁO BẮT BUỘC]: Trả lời trực tiếp bằng ví dụ/code đầy đủ ngay trong mảng replies[0], CẤM chỉ nói câu dẫn mồi.`;
            const retryRes = await callModelFallbackChain(
              key,
              systemPrompt,
              forcedMsg,
              visionPayloadImageBase64,
              webSearchContext.searched && !isLiveMarketData,
              directive.dynamicMaxTokens,
              directive.dynamicTimeout,
              safeRecentChats,
              0.25,
              preferSmartFlash,
              hasImageForModel,
              failoverTrace,
              externalSignal
            );
            const retryParsed = parseAIResponseJson(retryRes.text, safeUserText, safeRecentChats, webSearchContext.sources);
            if (retryParsed && retryParsed.replies && !isEmptyTeaserReply(retryParsed.replies)) {
              parsed = retryParsed;
            }
          } catch (retryErr: any) {
            if (retryErr instanceof UserAbortError || retryErr?.name === 'UserAbortError' || externalSignal?.aborted) {
              throw new UserAbortError();
            }
          }
        }
        if (parsed && parsed.replies && parsed.replies.length > 0) {
          const rawNote = parsed.memory_note || (parsed as any).memoryNote || '';
          const rawUpdate = (parsed as any).memory_update;
          if (rawNote || rawUpdate) {
            let noteToSave = sanitizeForMemoryStorage(rawNote);
            if (chrono.period !== 'LATE_NIGHT' && (noteToSave.toLowerCase().includes('thức khuya') || noteToSave.toLowerCase().includes('thức đêm'))) {
              noteToSave = '';
              parsed.memory_note = '';
              parsed.memoryNote = '';
            }
            const updatedVault = mergeMemoryIntoVault(
              currentVault,
              {
                memory_note: noteToSave,
                memory_update: rawUpdate,
                userMessage: sanitizeForMemoryStorage(userText),
              },
              chrono,
              directive.psych
            );
            parsed.memoryUpdate = updateProfileWithVault(userMemory, updatedVault);
          }
          attachPsychStateMemory(parsed);
          ensureKnowledgeGraphSyncOnPayload(parsed);
          if (quantPipelineResult?.quantMeta) {
            parsed.quantMeta = quantPipelineResult.quantMeta;
          }
          if (financialMeta) {
            parsed.financialMeta = financialMeta;
          }
          if (stemComputeOutput?.messageMeta) {
            parsed.pyodideResult = stemComputeOutput.messageMeta;
          }
          if (hasPhysicsContext && physicsMatch?.messageMeta) {
            parsed.physicsMeta = physicsMatch.messageMeta;
          }
          if (resolvedPhysicsPlotMeta) {
            parsed.physicsPlotMeta = resolvedPhysicsPlotMeta;
          }
          if (resolvedChemistryMeta) {
            parsed.chemistryResult = resolvedChemistryMeta;
          }
          if (resolvedMoleculeViewMeta) {
            parsed.moleculeViewMeta = resolvedMoleculeViewMeta;
          }
          if (resolvedBioRagMeta) {
            parsed.bioRagMeta = resolvedBioRagMeta;
          }
          if (resolvedElectronicsResult) {
            parsed.electronicsResult = resolvedElectronicsResult;
          }
          if (resolvedMcuResult) {
            parsed.mcuSchematicResult = resolvedMcuResult;
          }
          if (resolvedAlgoLabMeta) {
            parsed.algorithmLabMeta = resolvedAlgoLabMeta;
          }
          if (resolvedRepoSummaryCard) {
            parsed.repoSummaryCard = resolvedRepoSummaryCard;
          }
          if (resolvedPaperRagMeta) {
            parsed.paperRagMeta = resolvedPaperRagMeta;
          }
          if (resolvedVisionOcrMeta) {
            parsed.visionOcrMeta = resolvedVisionOcrMeta;
          }
          if (resolvedScreenCopilotMeta) {
            parsed.screenCopilotMeta = resolvedScreenCopilotMeta;
          }
          if (isEmotionalChitChatTurn) {
            parsed.sources = [];
          } else if (webSearchContext.searched) {
            const allSources = [...(webSearchContext.sources || [])];
            if (rawRes.groundingSources && rawRes.groundingSources.length > 0) {
              allSources.push(...rawRes.groundingSources);
            }
            parsed.sources = allSources.slice(0, isLiveMarketData ? 6 : 4);
            parsed.searchQuery = webSearchContext.query;
            parsed.isWebSearched = true;
          } else if (paperWebSources.length > 0) {
            parsed.sources = paperWebSources;
          } else if (bioWebSources.length > 0) {
            parsed.sources = bioWebSources;
          } else if (chemistryPubChemSources.length > 0) {
            parsed.sources = chemistryPubChemSources;
          } else if (quantPipelineResult?.sources && quantPipelineResult.sources.length > 0) {
            parsed.sources = quantPipelineResult.sources;
          } else if (financialSources.length > 0) {
            parsed.sources = financialSources;
          }
          attachRedTeamMetadata(parsed);
          attachVisionInspectorMetadata(parsed);
          attachFactVerificationReport(parsed, rawRes.groundingSources || []);
          applyPiiPostProcessing(parsed);
          return parsed;
        }
      } catch (err: any) {
        if (err instanceof UserAbortError || err?.name === 'UserAbortError' || externalSignal?.aborted) {
          throw new UserAbortError();
        }
        const errMsg = err?.message || String(err);
        const cleanMsg = extractApiErrorMessage(errMsg);
        failoverTrace.push(`Key#${keyIdx + 1}:${cleanMsg.slice(0, 60)}`);
        console.warn('[AI Router Failover]:', `API Key #${keyIdx + 1} lỗi (${errMsg}), thử key tiếp theo...`);
      }
    }

    // 3. CHỐNG SẬP TỨC THÌ: Local Resilient Fallback Engine chạy cục bộ
    if (externalSignal?.aborted) {
      throw new UserAbortError();
    }
    console.error('[Vision/AI Failover Trace]:', failoverTrace);
    const debugCode = failoverTrace.map((t) => t.replace(/https?:\/\/[^\s]+/g, '').replace(/[{}"]/g, '')).join(' | ').slice(0, 150);
    console.warn('[AI Router Failover]:', 'Toàn bộ API Cloud đã cạn hoặc quá tải, kích hoạt Local Resilient Fallback Engine');
    const fallbackRes = localResilientFallback(safeUserText, !!effectiveImageBase64, userMemory, chrono, debugCode);
    const fallbackNote = fallbackRes.memory_note || (fallbackRes as any).memoryNote || '';
    const fallbackUpdate = (fallbackRes as any).memory_update;
    if (fallbackNote || fallbackUpdate) {
      let noteToSave = sanitizeForMemoryStorage(fallbackNote);
      if (chrono.period !== 'LATE_NIGHT' && (noteToSave.toLowerCase().includes('thức khuya') || noteToSave.toLowerCase().includes('thức đêm'))) {
        noteToSave = '';
        fallbackRes.memory_note = '';
        fallbackRes.memoryNote = '';
      }
      const updatedVault = mergeMemoryIntoVault(
        currentVault,
        {
          memory_note: noteToSave,
          memory_update: fallbackUpdate,
          userMessage: sanitizeForMemoryStorage(userText),
        },
        chrono,
        directive.psych
      );
      fallbackRes.memoryUpdate = updateProfileWithVault(userMemory, updatedVault);
    }
    attachPsychStateMemory(fallbackRes);
    if (webSearchContext.searched) {
      fallbackRes.sources = webSearchContext.sources;
      fallbackRes.searchQuery = webSearchContext.query;
      fallbackRes.isWebSearched = true;
      if (webSearchContext.sources.length > 0 && webSearchContext.sources[0].snippet) {
        const top = webSearchContext.sources[0];
        const linkPart = top.url ? `\nĐường dẫn tham khảo: ${top.url}` : '';
        fallbackRes.replies = [
          `Theo thông tin kiểm chứng mới nhất: ${top.snippet.slice(0, 220)}...${linkPart}`,
        ];
      }
    }
    if (stemComputeOutput?.messageMeta) {
      fallbackRes.pyodideResult = stemComputeOutput.messageMeta;
    }
    if (hasPhysicsContext && physicsMatch?.messageMeta) {
      fallbackRes.physicsMeta = physicsMatch.messageMeta;
    }
    if (resolvedPhysicsPlotMeta) {
      fallbackRes.physicsPlotMeta = resolvedPhysicsPlotMeta;
    }
    if (resolvedChemistryMeta) {
      fallbackRes.chemistryResult = resolvedChemistryMeta;
    }
    if (resolvedMoleculeViewMeta) {
      fallbackRes.moleculeViewMeta = resolvedMoleculeViewMeta;
    }
    if (resolvedBioRagMeta) {
      fallbackRes.bioRagMeta = resolvedBioRagMeta;
    }
    if (resolvedElectronicsResult) {
      fallbackRes.electronicsResult = resolvedElectronicsResult;
    }
    if (resolvedMcuResult) {
      fallbackRes.mcuSchematicResult = resolvedMcuResult;
    }
    if (resolvedAlgoLabMeta) {
      fallbackRes.algorithmLabMeta = resolvedAlgoLabMeta;
    }
    if (resolvedRepoSummaryCard) {
      fallbackRes.repoSummaryCard = resolvedRepoSummaryCard;
    }
    if (resolvedPaperRagMeta) {
      fallbackRes.paperRagMeta = resolvedPaperRagMeta;
    }
    if (resolvedVisionOcrMeta) {
      fallbackRes.visionOcrMeta = resolvedVisionOcrMeta;
    }
    if (resolvedScreenCopilotMeta) {
      fallbackRes.screenCopilotMeta = resolvedScreenCopilotMeta;
    }
    if (paperWebSources.length > 0 && (!fallbackRes.sources || fallbackRes.sources.length === 0)) {
      fallbackRes.sources = paperWebSources;
    }
    if (bioWebSources.length > 0 && (!fallbackRes.sources || fallbackRes.sources.length === 0)) {
      fallbackRes.sources = bioWebSources;
    }
    attachRedTeamMetadata(fallbackRes);
    attachVisionInspectorMetadata(fallbackRes);
    attachFactVerificationReport(fallbackRes);
    applyPiiPostProcessing(fallbackRes);
    return fallbackRes;
  } catch (error: any) {
    if (error instanceof UserAbortError || error?.name === 'UserAbortError' || externalSignal?.aborted) {
      console.log('[AI Router]: Lệnh đã được người dùng chủ động ngắt.');
      return {
        replies: [],
        reply: '',
        session_title: '',
        should_update_title: false,
        conversation_state: 'casual_friend',
        memory_note: '',
        jarvis_intent: 'chat',
        isCancelled: true,
      };
    }
    const errMsg = error?.message || 'Unknown error';
    console.error('[AI Error Detail]:', errMsg);
    const isTM = userMemory?.nickname === 'm' || /^(t|m|tao|mày)\b/i.test(userText);
    const errorDisplay = isTM
      ? `Lỗi hệ thống (${errMsg}) — m thử gửi lại giúp t nhé!`
      : `Lỗi hệ thống (${errMsg}) — bạn thử gửi lại giúp mình nhé!`;
    return {
      replies: [errorDisplay],
      reply: errorDisplay,
      session_title: '',
      should_update_title: false,
      conversation_state: 'casual_friend',
      memory_note: '',
      jarvis_intent: 'chat',
    };
  }
}

export async function sendMessageToTomorrow(
  userText: string,
  userMemory: UserMemoryProfile,
  recentChats: ChatMessage[] = [],
  imageBase64?: string,
  previousSessionMessages?: ChatMessage[],
  forceWebSearch: boolean = false,
  onSearchStatusChange?: (isSearching: boolean) => void,
  customNow?: Date,
  telemetry?: Partial<KeystrokeTelemetry>,
  currentSessionId?: string,
  activeNotebookId?: string,
  sessions?: ChatSession[],
  notebooks?: Notebook[],
  externalSignal?: AbortSignal,
  proactiveContextTag?: string,
  quotedSelection?: { text: string; messageId: string },
  attachedPdf?: ParsedPdfDocument | null,
  briefingContextTag?: string,
  precomputedFinancialResult?: FinancialAnalysisResult | null,
  chartContextTag?: string,
  budgetContextTag?: string,
  redTeamOptions?: RedTeamOptions,
  onStatusTextChange?: (statusText: string | undefined) => void,
  attachedRepo?: ProjectContextBundle | null,
  visionOcrMode?: VisionUserForcedMode,
  visionInspectorOptions?: VisionInspectorRequestOptions,
  screenCopilotOptions?: ScreenCopilotRequestOptions
): Promise<AIResponsePayload> {
  if (externalSignal?.aborted) {
    return {
      replies: [],
      reply: '',
      session_title: '',
      should_update_title: false,
      conversation_state: 'casual_friend',
      memory_note: '',
      jarvis_intent: 'chat',
      isCancelled: true,
    };
  }
  await acquireAISlot();
  try {
    return await doSendMessageToTomorrow(
      userText,
      userMemory,
      recentChats,
      imageBase64,
      previousSessionMessages,
      forceWebSearch,
      onSearchStatusChange,
      customNow,
      telemetry,
      currentSessionId,
      activeNotebookId,
      sessions,
      notebooks,
      externalSignal,
      proactiveContextTag,
      quotedSelection,
      attachedPdf,
      briefingContextTag,
      precomputedFinancialResult,
      chartContextTag,
      budgetContextTag,
      redTeamOptions,
      onStatusTextChange,
      attachedRepo,
      visionOcrMode,
      visionInspectorOptions,
      screenCopilotOptions
    );
  } finally {
    releaseAISlot();
  }
}

// Giữ lại alias để tương thích ngược tuyệt đối
export const sendMessageToSoulMate = sendMessageToTomorrow;
export const sendMessageToAI = sendMessageToTomorrow;
export const getAIResponse = sendMessageToTomorrow;

/**
 * Sinh câu chào mở app tinh tế, đồng bộ thời gian thực, chuẩn bạn thân thông minh
 */
export function getColdGreetingText(userMemory: UserMemoryProfile, hasChatHistory: boolean, now: Date = new Date()): string {
  const chrono = buildChronoContext(now);

  const timeGreeting =
    chrono.period === 'EARLY_MORNING' ? 'Sáng sớm tinh mơ!' :
    chrono.period === 'MORNING' ? 'Chào buổi sáng!' :
    chrono.period === 'NOON' ? 'Buổi trưa năng lượng!' :
    chrono.period === 'AFTERNOON' ? 'Buổi chiều hiệu quả!' :
    chrono.period === 'EVENING' ? 'Buổi tối thảnh thơi!' : 'Đêm đã khuya rồi!';

  if (!hasChatHistory) {
    const project = userMemory.currentProject ? ` Tiếp tục dự án ${userMemory.currentProject} chứ?` : '';
    return `${timeGreeting}${project || ' Cần mình hỗ trợ việc gì hay chỉ tâm sự xả hơi?'}`;
  }

  const problem = userMemory.currentProblem?.toLowerCase() || '';
  if (problem.includes('deadline') || problem.includes('bug')) {
    return `${timeGreeting} Vụ bug và deadline hôm trước xử lý êm chưa?`;
  }
  if (problem.includes('oop') || problem.includes('thi')) {
    return `${timeGreeting} Môn OOP và bài vở hôm nay tiến triển thế nào rồi?`;
  }
  if (problem.includes('buồn') || problem.includes('chán') || problem.includes('áp lực')) {
    return `${timeGreeting} Tâm trạng hôm nay đã khá hơn chút nào chưa?`;
  }

  const name = userMemory.nickname || userMemory.userName;
  return `${timeGreeting} ${name ? name + ' ơi, ' : ''}hôm nay có ý tưởng gì mới không?`.trim();
}
