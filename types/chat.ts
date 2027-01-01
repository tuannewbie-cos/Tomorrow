import type { MorningBriefingPayload } from '../services/morningBriefingService';
import type { MarketChartHudPayload } from '../services/technicalIndicatorService';
import type {
  StudentBudgetState,
  StudentBudgetMessagePayload,
} from '../services/studentBudgetService';
import type { FactVerificationReport } from '../services/factVerificationService';
import type { KnowledgeGraphState } from '../services/knowledgeGraphService';
import type { RedTeamMessageMeta } from '../services/redTeamStrategyService';
import type {
  PiiPrivacySettings,
  PiiShieldMessageMeta,
} from '../services/piiMaskerService';
import type { PyodideMessageResult } from '../services/stemComputeBridge';
import type { PhysicsMessageMeta } from '../services/physicsMechanicsService';
import type { PhysicsPlotSpec } from '../services/physicsPlotterService';
import type { ChemistryMessageMeta } from '../services/chemistryEngineService';
import type { MoleculeViewCompactMeta } from '../services/moleculeViewRouter';
import type { BioRagCompactMeta } from '../services/biologyRouter';
import type { ElectronicsCalcResult } from '../services/electronicsCalculatorService';
import type { McuSchematicResult } from '../services/mcuPinoutService';
import type { AlgorithmLabCompactMeta } from '../services/algorithmLabRouter';
import type { CompactRepoSummaryCard } from '../services/repoContextService';
import type { PaperRagCompactMeta } from '../services/paperRagRouter';
import type { LabFormulaVaultState } from '../services/labFormulaNotebookService';
import type { LabNotebookCompactMeta } from '../services/labNotebookRouter';
import type { VisionOcrMessageMeta } from '../services/visionOcrRouter';
import type { VisionInspectorMessageMeta } from '../services/visionInspectorService';
import type { ScreenCopilotCompactMeta } from '../services/screenCopilotRouter';
import type { LocalFaceIdProfile } from '../services/localFaceIdService';

export interface EmotionData {
  emoji: string;
  label: string; // VD: "Đang tủi thân 🥺", "Đang tấu hài 😂", "Overthinking 🌀"
  level: number; // 1 -> 5
  color: string; // Accent color hex
  adviceTag?: string; // Tag nhắc nhở nhẹ nhàng
}

export interface WebSource {
  title: string;
  url: string;
  domain?: string;
  source?: string;
  snippet?: string;
  publishedAt?: string;
}

export interface QuotedSelection {
  text: string;
  messageId: string;
  paneId: string;
}

export interface ChatAttachmentMeta {
  kind: 'pdf' | 'url' | 'repo';
  name: string;
  pages?: number;
  wordCount?: number;
  url?: string;
  fileCount?: number;
  languages?: string[];
  repoBranch?: string;
}

export interface QuantMessageMeta {
  calculator: 'compound' | 'dca' | 'npv' | 'irr' | 'dcf' | 'loan' | 'currency';
  headline: string;
  verified: true;
}

export interface FinancialAnalysisMeta {
  entityLabel: string;
  healthScore: number | null;
  rating: string;
  verified: true;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  sender?: 'user' | 'ai'; // Tương thích ngược
  text: string;
  timestamp: number;
  imageUri?: string;
  imageBase64?: string;
  emotion?: EmotionData;
  memeId?: string;
  suggestedReplies?: string[];
  jarvisIntent?: string;
  sources?: WebSource[];
  searchQuery?: string;
  quotedText?: string;
  quotedMessageId?: string;
  attachmentMeta?: ChatAttachmentMeta;
  briefingPayload?: MorningBriefingPayload;
  chartPayload?: MarketChartHudPayload;
  quantMeta?: QuantMessageMeta;
  financialMeta?: FinancialAnalysisMeta;
  budgetSummary?: StudentBudgetMessagePayload;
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
}

export interface StudySubject {
  id: string;
  subject: string;
  level: 'strong' | 'weak' | 'learning';
  focusTopic?: string;
  updatedAt: string;
}

export interface FinanceGoal {
  id: string;
  goal: string;
  targetAmount?: string;
  horizon: 'short' | 'mid' | 'long';
  note?: string;
  updatedAt: string;
}

export interface MoodEntry {
  date: string;
  mood: string;
  note?: string;
}

/**
 * Structured Knowledge Vault (Schema Version 2 — Day 11)
 * Mở rộng lõi bộ nhớ thành Hồ sơ Tri thức Đa chiều cho sinh viên
 */
export interface StructuredMemoryVault {
  schemaVersion: 2;
  pronouns?: string;        // VD: "t - m" | "bạn bè tự nhiên"
  favorites: string[];     // VD: ["Fan cứng Ronaldo", "Thích giao diện Dark Mode macOS"], tối đa 5
  activeProjects: string[];// VD: ["Đang phát triển siêu trợ lý Tomorrow (React Native + Vercel)"], tối đa 5
  habits: string[];        // VD: ["Làm việc tập trung", "Ghét chatbot hỏi vặn khi nhắn okk/sybau"], tối đa 5
  recentContext: string[]; // Kèm hậu tố (DD/MM), tối đa 5
  studySubjects: StudySubject[]; // Tối đa 6 môn học
  financeGoals: FinanceGoal[];   // Tối đa 5 mục tiêu tài chính
  moodHistory: MoodEntry[];      // Tối đa 5 mốc tâm lý theo ngày
  budgetTracker?: StudentBudgetState; // Ngày 25: Sổ chi tiêu sinh viên (lưu trong USER_MEMORY_PROFILE_V1)
  knowledgeGraph?: KnowledgeGraphState; // Ngày 27: Đồ thị Tri thức cá nhân cục bộ (lưu trong USER_MEMORY_PROFILE_V1)
  privacySettings?: PiiPrivacySettings; // Ngày 29: Cấu hình ẩn danh PII cục bộ (lưu trong USER_MEMORY_PROFILE_V1)
  labFormulaVault?: LabFormulaVaultState; // Ngày 44: Sổ tay công thức STEM & tiến độ SM-2 (0-token, tách biệt khỏi prompt memory)
  localFaceIdProfile?: LocalFaceIdProfile | null; // Ngày 51: Mẫu vector hình học 24D cục bộ (<=1400B, 0 ảnh, 0 bơm AI prompt, loại khỏi Backup mặc định)
  updatedAt: number;
}

export interface UserMemoryVault {
  schemaVersion?: number;
  pronouns?: string;        // VD: "t - m"
  favorites: string[];     // VD: ["Fan cứng Ronaldo", "Thích giao diện Dark Mode macOS"]
  activeProjects: string[];// VD: ["Đang phát triển siêu trợ lý Tomorrow (React Native + Vercel)"]
  habits: string[];        // VD: ["Hay code đêm", "Ghét chatbot hỏi vặn khi nhắn okk/sybau"]
  recentContext: string | string[]; // Tương thích cả chuỗi v3.8-v4.6 lẫn mảng v4.7
  studySubjects?: StudySubject[];
  financeGoals?: FinanceGoal[];
  moodHistory?: MoodEntry[];
  budgetTracker?: StudentBudgetState;
  knowledgeGraph?: KnowledgeGraphState;
  privacySettings?: PiiPrivacySettings;
  labFormulaVault?: LabFormulaVaultState;
  localFaceIdProfile?: LocalFaceIdProfile | null;
  updatedAt?: number;
}

export interface UserMemoryProfile {
  userName: string;
  currentProblem: string;
  moodTrend: string;
  interests: string[];
  lastActiveDate: string;
  summary: string;
  nickname: string;
  // Mở cổng kiến trúc Proto-Jarvis Core
  currentProject?: string; // Dự án đang làm
  habits?: string[];       // Thói quen sinh hoạt
  recentMood?: string;     // Tâm trạng gần đây
  vault?: StructuredMemoryVault | UserMemoryVault; // v4.7 Structured Knowledge Vault
  schemaVersion?: number;
  studySubjects?: StudySubject[];
  financeGoals?: FinanceGoal[];
  moodHistory?: MoodEntry[];
  budgetTracker?: StudentBudgetState;
  knowledgeGraph?: KnowledgeGraphState;
  privacySettings?: PiiPrivacySettings;
  labFormulaVault?: LabFormulaVaultState;
  localFaceIdProfile?: LocalFaceIdProfile | null;
}

export interface ChatSession {
  id: string;
  title: string; // Tự động lấy từ tin nhắn đầu tiên hoặc do AI đặt súc tích 3-5 từ
  updatedAt: number;
  messages: ChatMessage[];
  messageCount?: number;
  lastIntent?: string;
  notebookId?: string; // Sổ ghi chú mà phiên này trực thuộc (mặc định 'default-notebook')
  isPinned?: boolean;
  pinnedAt?: number;
}

export interface MemeItem {
  id: string;
  title: string;
  url: string;
  category: 'comfort' | 'funny' | 'shock' | 'relatable' | 'love' | 'exhausted' | 'chill' | 'crying';
  description: string;
  contextTrigger?: string;
  emotionTag?: string;
}
