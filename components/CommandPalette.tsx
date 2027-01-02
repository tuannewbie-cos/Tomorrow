import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  type TextInputInstance,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  Search,
  SquarePen,
  Menu,
  Sun,
  Moon,
  MessageSquare,
  Clock,
  SearchX,
  CornerDownLeft,
  Columns2,
  RefreshCw,
  Brain,
  FolderPlus,
  Download,
  Upload,
  CheckCircle2,
  Radio,
  TrendingUp,
  Microscope,
  FileText,
  Calculator,
  BarChart3,
  Activity,
  Wallet,
  ShieldCheck,
  Shield,
  Network,
  Swords,
  FlaskConical,
  Sigma,
  Atom,
  Dna,
  Zap,
  Cpu,
  Code2,
  FolderGit2,
  BookOpen,
  BookMarked,
  Eye,
  Monitor,
  Camera,
} from 'lucide-react-native';
import { ChatSession, UserMemoryProfile } from '../types/chat';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { isPlaceholderOrNoiseTitle } from '../storage/chatStorage';
import { Notebook, formatRelativeTime } from '../storage/notebookStorage';
import { searchLocalSemanticRecall } from '../services/semanticRecallService';
import { getQuotaSummarySync, resetOpenAICircuitBreaker } from '../services/quotaShield';
import { resetOpenAICircuitBreaker as resetAiBreaker } from '../services/aiService';
import {
  buildBackupBundle,
  triggerJsonDownload,
  CURRENT_APP_VERSION,
} from '../services/backupService';
import {
  cameraSandboxController,
  type CameraSandboxState,
} from '../services/cameraSandboxService';

export interface CommandPaletteProps {
  visible: boolean;
  onClose: () => void;
  sessions: ChatSession[];
  notebooks?: Notebook[];
  activeNotebookId?: string;
  userMemory?: UserMemoryProfile;
  onSelectSession: (sessionId: string, targetNotebookId?: string) => void;
  onCreateNewSession: () => void;
  onNewChat?: () => void;
  onCreateNewNotebook?: () => void;
  onToggleSidebar: () => void;
  onToggleTheme: () => void;
  onToggleSplitPanes?: () => void;
  onOpenMemoryVault?: () => void;
  onOpenBackupRestore?: () => void;
  onTriggerNewsRadar?: () => void;
  onTriggerMarketTicker?: () => void;
  onTriggerDeepResearch?: () => void;
  onTriggerPdfReader?: () => void;
  onTriggerMorningBriefing?: () => void;
  onOpenQuantCalculator?: () => void;
  onOpenFinancialAnalyzer?: () => void;
  onTriggerMarketChart?: () => void;
  onOpenStudentBudget?: () => void;
  onTriggerFactCheck?: () => void;
  onOpenKnowledgeGraph?: () => void;
  onOpenRedTeam?: () => void;
  onOpenPrivacyCache?: () => void;
  onOpenPhase2Audit?: () => void;
  onOpenPyodideLab?: () => void;
  onOpenMathLatexStudio?: () => void;
  onOpenPhysicsLab?: () => void;
  onOpenPhysicsPlotStudio?: () => void;
  onOpenChemistryLab?: () => void;
  onOpenPeriodicMolecule?: () => void;
  onOpenBiologyLab?: () => void;
  onOpenElectronicsLab?: () => void;
  onOpenMcuLab?: () => void;
  onOpenLiveCodeSandbox?: () => void;
  onOpenAlgorithmLab?: () => void;
  onOpenRepoContext?: () => void;
  onOpenPaperExplorer?: () => void;
  onOpenLabFormulaNotebook?: () => void;
  onOpenPhase3Audit?: () => void;
  onOpenVisionOcrStudio?: () => void;
  onOpenVisionInspector?: () => void;
  onOpenScreenCopilot?: () => void;
  onOpenCameraSandbox?: () => void;
  onOpenLocalFaceId?: () => void;
  onOpenMicroExpressionFatigue?: () => void;
  isSplitPanes?: boolean;
  theme: ThemeColors;
  themeMode: ThemeMode;
}

export type PaletteItemType = 'action' | 'session' | 'recall';

export interface PaletteItem {
  id: string;
  type: PaletteItemType;
  title: string;
  subtitle?: string;
  snippet?: string;
  badge?: string;
  subBadge?: string;
  notebookName?: string;
  iconType:
    | 'new_chat'
    | 'toggle_sidebar'
    | 'toggle_theme'
    | 'session'
    | 'split_panes'
    | 'reset_circuit_breaker'
    | 'memory_vault'
    | 'new_notebook'
    | 'export_backup'
    | 'import_backup'
    | 'news_radar'
    | 'market_ticker'
    | 'deep_research'
    | 'pdf_reader'
    | 'morning_briefing'
    | 'quant_calculator'
    | 'financial_analyzer'
    | 'market_chart'
    | 'student_budget'
    | 'fact_check'
    | 'knowledge_graph'
    | 'red_team'
    | 'privacy_cache'
    | 'phase2_audit'
    | 'pyodide_lab'
    | 'math_latex_studio'
    | 'physics_lab'
    | 'physics_plot_studio'
    | 'chemistry_lab'
    | 'periodic_molecule'
    | 'biology_lab'
    | 'electronics_lab'
    | 'mcu_lab'
    | 'live_code_sandbox'
    | 'algorithm_lab'
    | 'repo_context'
    | 'paper_explorer'
    | 'lab_formula_notebook'
    | 'phase3_audit'
    | 'vision_ocr_studio'
    | 'vision_inspector'
    | 'screen_copilot'
    | 'camera_sandbox'
    | 'face_mesh'
    | 'local_face_id'
    | 'micro_expression'
    | 'recall_turn';
  sessionId?: string;
  notebookId?: string;
  action?: () => void;
  group: 'actions' | 'stem_lab' | 'recent' | 'search' | 'recall';
}

function formatSessionTitle(rawTitle?: string): string {
  if (isPlaceholderOrNoiseTitle(rawTitle)) {
    return 'Trò chuyện ngắn';
  }
  return rawTitle?.trim() || 'Cuộc trò chuyện mới';
}

function formatSessionDate(timestamp?: number): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');

  if (isToday) {
    return `Hôm nay, ${hours}:${minutes}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return `Hôm qua, ${hours}:${minutes}`;
  }

  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  return `${day}/${month} ${hours}:${minutes}`;
}

function extractSnippet(fullText: string, keyword: string, maxLength: number = 75): string {
  const clean = fullText.replace(/[\r\n]+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(keyword.toLowerCase());
  if (idx === -1) {
    return clean.length > maxLength ? `${clean.slice(0, maxLength)}...` : clean;
  }
  const start = Math.max(0, idx - 22);
  const end = Math.min(clean.length, idx + keyword.length + 45);
  let snippet = clean.slice(start, end);
  if (start > 0) snippet = '...' + snippet;
  if (end < clean.length) snippet = snippet + '...';
  return snippet;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  visible,
  onClose,
  sessions,
  notebooks,
  activeNotebookId,
  userMemory,
  onSelectSession,
  onCreateNewSession,
  onNewChat,
  onCreateNewNotebook,
  onToggleSidebar,
  onToggleTheme,
  onToggleSplitPanes,
  onOpenMemoryVault,
  onOpenBackupRestore,
  onTriggerNewsRadar,
  onTriggerMarketTicker,
  onTriggerDeepResearch,
  onTriggerPdfReader,
  onTriggerMorningBriefing,
  onOpenQuantCalculator,
  onOpenFinancialAnalyzer,
  onTriggerMarketChart,
  onOpenStudentBudget,
  onTriggerFactCheck,
  onOpenKnowledgeGraph,
  onOpenRedTeam,
  onOpenPrivacyCache,
  onOpenPhase2Audit,
  onOpenPyodideLab,
  onOpenMathLatexStudio,
  onOpenPhysicsLab,
  onOpenPhysicsPlotStudio,
  onOpenChemistryLab,
  onOpenPeriodicMolecule,
  onOpenBiologyLab,
  onOpenElectronicsLab,
  onOpenMcuLab,
  onOpenLiveCodeSandbox,
  onOpenAlgorithmLab,
  onOpenRepoContext,
  onOpenPaperExplorer,
  onOpenLabFormulaNotebook,
  onOpenPhase3Audit,
  onOpenVisionOcrStudio,
  onOpenVisionInspector,
  onOpenScreenCopilot,
  onOpenCameraSandbox,
  onOpenLocalFaceId,
  onOpenMicroExpressionFatigue,
  isSplitPanes = false,
  theme,
  themeMode,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [quotaSummary, setQuotaSummary] = useState(getQuotaSummarySync());
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [cameraSandboxState, setCameraSandboxState] = useState<CameraSandboxState>(() =>
    cameraSandboxController.getTelemetry().state
  );
  const inputRef = useRef<TextInputInstance>(null);

  // Đồng bộ trạng thái Camera Sandbox khi mở Command Palette
  useEffect(() => {
    if (!visible) return;
    setCameraSandboxState(cameraSandboxController.getTelemetry().state);
    return cameraSandboxController.subscribeTelemetry((t) => {
      setCameraSandboxState(t.state);
    });
  }, [visible]);

  // Focus ô tìm kiếm khi mở Modal và đồng bộ Quota Shield
  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      setDebouncedSearchQuery('');
      setSelectedIndex(0);
      setBackupNotice(null);
      setQuotaSummary(getQuotaSummarySync());
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  // Debounce tìm kiếm ngữ nghĩa 80ms trên RAM
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
    }, 80);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Hành động tạo cuộc trò chuyện mới: gọi onNewChat / onCreateNewSession và đóng bảng lệnh ngay
  const handleTriggerNewChat = useCallback(() => {
    if (typeof onNewChat === 'function') {
      onNewChat();
    } else if (typeof onCreateNewSession === 'function') {
      onCreateNewSession();
    }
    onClose();
  }, [onNewChat, onCreateNewSession, onClose]);

  // Nhóm Thao Tác Nhanh (⌘N, ⌘B, Đổi theme, Quota Reset, Sổ ghi chú)
  const quickActions: PaletteItem[] = useMemo(
    () => [
      {
        id: 'act-new-chat',
        type: 'action',
        title: 'Cuộc trò chuyện mới (⌘N)',
        subtitle: 'Bắt đầu một phiên trò chuyện mới sạch trên cửa sổ đang hoạt động',
        badge: '⌘N',
        iconType: 'new_chat',
        group: 'actions',
        action: handleTriggerNewChat,
      },
      {
        id: 'act-new-notebook',
        type: 'action',
        title: '📁 Tạo Sổ ghi chú mới',
        subtitle: 'Tạo sổ ghi chú mới để gom nhóm các phiên trò chuyện theo chủ đề',
        badge: 'Notebook',
        iconType: 'new_notebook',
        group: 'actions',
        action: () => {
          onClose();
          onCreateNewNotebook?.();
        },
      },
      {
        id: 'act-toggle-sidebar',
        type: 'action',
        title: 'Đóng/Mở Sidebar',
        subtitle: 'Thu gọn hoặc mở rộng thanh lịch sử bên trái',
        badge: '⌘B',
        iconType: 'toggle_sidebar',
        group: 'actions',
        action: () => {
          onToggleSidebar();
          onClose();
        },
      },
      {
        id: 'act-toggle-theme',
        type: 'action',
        title: themeMode === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối',
        subtitle:
          themeMode === 'dark'
            ? 'Bật tông màu trắng nhẹ nhàng'
            : 'Bật tông màu đen sâu bảo vệ mắt',
        badge: '⌘R',
        iconType: 'toggle_theme',
        group: 'actions',
        action: () => {
          onClose();
          setTimeout(() => {
            onToggleTheme();
          }, 40);
        },
      },
      {
        id: 'act-toggle-split',
        type: 'action',
        title: isSplitPanes ? 'Gộp cửa sổ trò chuyện (Toàn màn hình)' : 'Chia đôi cửa sổ trò chuyện (Split Panes)',
        subtitle: isSplitPanes
          ? 'Đóng chế độ chia đôi, trở về 1 cửa sổ chính'
          : 'Mở 2 cửa sổ chat song song kiểu VS Code',
        badge: '⌘↑',
        iconType: 'split_panes',
        group: 'actions',
        action: () => {
          onToggleSplitPanes?.();
          onClose();
        },
      },
      {
        id: 'act-memory-vault',
        type: 'action',
        title: '🧠 Hồ sơ Trí nhớ (Memory Vault)',
        subtitle: 'Xem & quản lý môn học, mục tiêu tài chính, sở thích và dự án',
        badge: 'Vault',
        iconType: 'memory_vault',
        group: 'actions',
        action: () => {
          onClose();
          onOpenMemoryVault?.();
        },
      },
      {
        id: 'act-reset-openai',
        type: 'action',
        title: 'Reset cờ OpenAI (Thử kết nối lại)',
        subtitle: 'Khôi phục kết nối gpt-4o-mini sau khi ngắt mạch Circuit Breaker',
        badge: 'API',
        iconType: 'reset_circuit_breaker',
        group: 'actions',
        action: async () => {
          await resetOpenAICircuitBreaker();
          resetAiBreaker();
          setQuotaSummary(getQuotaSummarySync());
          onClose();
        },
      },
      {
        id: 'act-export-backup',
        type: 'action',
        title: '💾 Xuất bản sao lưu JSON (Export Backup)',
        subtitle: 'Tải toàn bộ lịch sử chat, sổ ghi chú và trí nhớ ra tệp .json',
        badge: 'JSON',
        iconType: 'export_backup',
        group: 'actions',
        action: async () => {
          const bundle = await buildBackupBundle(CURRENT_APP_VERSION);
          const { ok, filename } = triggerJsonDownload(bundle);
          const sessCount = bundle.data.CHAT_SESSIONS_V2.length;
          const nbCount = bundle.data.TOMORROW_NOTEBOOKS_V1.length;
          setBackupNotice(
            ok
              ? `Đã xuất ${filename} (${sessCount} đoạn chat, ${nbCount} sổ)`
              : `Đã tạo gói sao lưu ${filename} (${sessCount} đoạn chat, ${nbCount} sổ)`
          );
        },
      },
      {
        id: 'act-morning-briefing',
        type: 'action',
        title: '☀️ Báo cáo Sáng J.A.R.V.I.S. (Morning Briefing HUD)',
        subtitle: 'Tổng hợp song song 0-token: Thời tiết Hà Nội, 3 tin nóng, thị trường & việc dang dở',
        badge: 'HUD',
        iconType: 'morning_briefing',
        group: 'actions',
        action: () => {
          onClose();
          onTriggerMorningBriefing?.();
        },
      },
      {
        id: 'act-quant-calculator',
        type: 'action',
        title: '🧮 Máy tính Tài chính Định lượng (Quant Engine)',
        subtitle: 'Lãi kép, DCA, NPV, IRR, DCF, Lãi vay 3 chế độ & Quy đổi tiền tệ thực (0-token)',
        badge: 'Quant',
        iconType: 'quant_calculator',
        group: 'actions',
        action: () => {
          onClose();
          onOpenQuantCalculator?.();
        },
      },
      {
        id: 'act-financial-analyzer',
        type: 'action',
        title: '📊 Phân tích Báo cáo Tài chính (Financial Analyzer)',
        subtitle: 'Định giá P/E, P/B, sinh lời ROE/ROA, phân rã DuPont, đòn bẩy & dòng tiền (0-token)',
        badge: 'BCTC',
        iconType: 'financial_analyzer',
        group: 'actions',
        action: () => {
          onClose();
          onOpenFinancialAnalyzer?.();
        },
      },
      {
        id: 'act-market-chart',
        type: 'action',
        title: '📈 Biểu đồ Thị trường HUD (MA / RSI SVG)',
        subtitle: 'Biểu đồ SVG tương tác kèm MA20, MA50 & RSI(14) tính cục bộ (0-token)',
        badge: 'Chart',
        iconType: 'market_chart',
        group: 'actions',
        action: () => {
          onClose();
          onTriggerMarketChart?.();
        },
      },
      {
        id: 'act-student-budget',
        type: 'action',
        title: '💸 Quản lý Chi tiêu Sinh viên (Budget Tracker)',
        subtitle: 'Ghi thu-chi tiếng Việt tự nhiên, hạn mức tháng & cảnh báo nhịp tiêu cục bộ (0-token)',
        badge: 'Budget',
        iconType: 'student_budget',
        group: 'actions',
        action: () => {
          onClose();
          onOpenStudentBudget?.();
        },
      },
      {
        id: 'act-fact-check',
        type: 'action',
        title: '🛡️ Kiểm chứng Nguồn & Độ tin cậy (Fact Check)',
        subtitle: 'Xem nhanh trạng thái kiểm chứng phiên hiện tại hoặc đối chiếu số liệu từ nguồn thực',
        badge: 'Verify',
        iconType: 'fact_check',
        group: 'actions',
        action: () => {
          onClose();
          onTriggerFactCheck?.();
        },
      },
      {
        id: 'act-knowledge-graph',
        type: 'action',
        title: '🕸️ Đồ thị Tri thức & Theo dõi (Knowledge Graph)',
        subtitle: 'Xem bản đồ liên kết thực thể SVG, quản lý mã/chủ đề ghim & đồng bộ Báo cáo Sáng (0-token)',
        badge: 'Graph',
        iconType: 'knowledge_graph',
        group: 'actions',
        action: () => {
          onClose();
          onOpenKnowledgeGraph?.();
        },
      },
      {
        id: 'act-red-team',
        type: 'action',
        title: '⚔️ Phản biện Chiến lược (Red-Team Mode)',
        subtitle: 'Mổ xẻ rủi ro 2 chiều, bắt thiên kiến & chạy Stress-Test định lượng cục bộ (0-token preview)',
        badge: 'Red-Team',
        iconType: 'red_team',
        group: 'actions',
        action: () => {
          onClose();
          onOpenRedTeam?.();
        },
      },
      {
        id: 'act-privacy-cache',
        type: 'action',
        title: '🛡️ Smart Cache & Bảo mật PII (Privacy Shield)',
        subtitle: 'Quản lý ẩn danh cục bộ SĐT/STK/API Key (0-token) & giám sát bộ đệm SWR Tin tức/Thị trường',
        badge: 'Shield',
        iconType: 'privacy_cache',
        group: 'actions',
        action: () => {
          onClose();
          onOpenPrivacyCache?.();
        },
      },
      {
        id: 'act-phase2-audit',
        type: 'action',
        title: '✅ Kiểm toán Hệ thống — Mốc 30 Ngày (Phase 2 Audit)',
        subtitle: 'Tổng kiểm thử 6 trụ cột GĐ 2 (0-token), ping /api/proxy Health, xuất báo cáo JSON & sao lưu',
        badge: 'Audit',
        iconType: 'phase2_audit',
        group: 'actions',
        action: () => {
          onClose();
          onOpenPhase2Audit?.();
        },
      },
      {
        id: 'act-news-radar',
        type: 'action',
        title: '📡 Quét Tin tức Thế giới & VN (News Radar)',
        subtitle: 'Tổng hợp nhanh điểm tin Thế giới, Công nghệ & Việt Nam theo thời gian thực',
        badge: 'News',
        iconType: 'news_radar',
        group: 'actions',
        action: () => {
          onClose();
          onTriggerNewsRadar?.();
        },
      },
      {
        id: 'act-market-ticker',
        type: 'action',
        title: '📈 Quét Thị trường Thực (Live Market Ticker)',
        subtitle: 'Cập nhật nhanh Chứng khoán VN/Mỹ, Crypto, Tỷ giá USD/VND và Giá vàng',
        badge: 'Market',
        iconType: 'market_ticker',
        group: 'actions',
        action: () => {
          onClose();
          onTriggerMarketTicker?.();
        },
      },
      {
        id: 'act-deep-research',
        type: 'action',
        title: '🔬 Nghiên cứu Sâu Tự động (Deep Research)',
        subtitle: 'Phân rã đa bước (multi-hop), đọc sâu đa nguồn & đối chiếu trích dẫn',
        badge: 'Research',
        iconType: 'deep_research',
        group: 'actions',
        action: () => {
          onClose();
          onTriggerDeepResearch?.();
        },
      },
      {
        id: 'act-pdf-reader',
        type: 'action',
        title: '📄 Đọc tài liệu PDF cục bộ (pdf.js)',
        subtitle: 'Tách chữ 100% cục bộ trên máy, trích xuất trang liên quan bằng BM25',
        badge: 'PDF',
        iconType: 'pdf_reader',
        group: 'actions',
        action: () => {
          onClose();
          onTriggerPdfReader?.();
        },
      },
      {
        id: 'act-import-backup',
        type: 'action',
        title: '📥 Khôi phục dữ liệu từ JSON (Import Backup)',
        subtitle: 'Xem trước, kiểm tra checksum và gộp/khôi phục dữ liệu từ tệp .json',
        badge: 'JSON',
        iconType: 'import_backup',
        group: 'actions',
        action: () => {
          onClose();
          onOpenBackupRestore?.();
        },
      },
      {
        id: 'act-pyodide-lab',
        type: 'action',
        title: '🧪 Phòng Lab Python WASM (Pyodide • SymPy & NumPy)',
        subtitle: 'Chạy Python, SymPy & NumPy cục bộ bằng WebAssembly (0-token, nạp lười 0 MB RAM)',
        badge: 'STEM Lab',
        iconType: 'pyodide_lab',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenPyodideLab?.();
        },
      },
      {
        id: 'act-math-latex-studio',
        type: 'action',
        title: '∑ Trình xem & Kiểm thử Công thức (KaTeX Pro • Toán/Lý/Hóa)',
        subtitle: 'Xem trước LaTeX, ma trận, tích phân, phương trình hóa học \\ce & đơn vị SI (0-token)',
        badge: 'KaTeX',
        iconType: 'math_latex_studio',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenMathLatexStudio?.();
        },
      },
      {
        id: 'act-physics-lab',
        type: 'action',
        title: '⚙️ Bộ giải Vật lý & Cơ học (SI • Chuyển động • Lực • Momen • Năng lượng)',
        subtitle: 'Đổi đơn vị SI, SUVAT, ném xiên, mặt phẳng nghiêng, momen xoắn & cơ năng (0-token)',
        badge: 'Physics',
        iconType: 'physics_lab',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenPhysicsLab?.();
        },
      },
      {
        id: 'act-physics-plot-studio',
        type: 'action',
        title: '📈 Đồ thị Vật lý & Hàm số Tương tác (Hàm số • Ném xiên • Dao động • Sóng)',
        subtitle: 'Vẽ đồ thị SVG 60fps 0-token: hàm số, quỹ đạo ném xiên, dao động điều hòa & sóng cơ',
        badge: 'Plot SVG',
        iconType: 'physics_plot_studio',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenPhysicsPlotStudio?.();
        },
      },
      {
        id: 'act-chemistry-lab',
        type: 'action',
        title: '⚗️ Phòng Lab Hóa học & Tra cứu PubChem (Cân bằng • Mol • pH)',
        subtitle: 'Cân bằng PT BigInt, khối lượng mol 118 nguyên tố, nồng độ, pH bù Kw, hiệu suất & PubChem',
        badge: 'Chem Lab',
        iconType: 'chemistry_lab',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenChemistryLab?.();
        },
      },
      {
        id: 'act-periodic-molecule',
        type: 'action',
        title: '⚛ Bảng Tuần Hoàn 118 Nguyên Tố & Cấu Trúc Phân Tử 2D/3D',
        subtitle: 'Tra cứu 118 nguyên tố IUPAC, cấu hình electron, lớp vỏ Bohr, so sánh Δχ & mô hình 2D/3D (SMILES/PubChem)',
        badge: '2D/3D Lab',
        iconType: 'periodic_molecule',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenPeriodicMolecule?.();
        },
      },
      {
        id: 'act-biology-lab',
        type: 'action',
        title: '🧬 Sinh học, PubMed / NCBI & Phân tích DNA',
        subtitle: 'Tra cứu PubMed / NCBI Gene / Wikipedia Science (0-token) & Phân tích DNA/RNA, Protein, Hardy–Weinberg offline',
        badge: 'Bio Lab',
        iconType: 'biology_lab',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenBiologyLab?.();
        },
      },
      {
        id: 'act-electronics-lab',
        type: 'action',
        title: '⚡ Phòng Lab Điện tử & Tính Mạch (Ohm • LED • RC/RLC • Mã màu)',
        subtitle: 'Tính cục bộ 0-token: Định luật Ohm, Phân áp có tải, Lọc RC/RLC, LED chuẩn E24, Vạch màu điện trở & Mã tụ EIA',
        badge: 'Circuit Lab',
        iconType: 'electronics_lab',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenElectronicsLab?.();
        },
      },
      {
        id: 'act-mcu-lab',
        type: 'action',
        title: '🔌 Kho Pinout MCU & Sơ đồ Nối dây (Uno • ESP32 • STM32 • Mermaid)',
        subtitle: 'Tra cứu chân 5 bo mạch, ghép nối 8 cảm biến kèm cảnh báo 3.3V/5V & xuất SVG/Mermaid (0-token)',
        badge: 'MCU Lab',
        iconType: 'mcu_lab',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenMcuLab?.();
        },
      },
      {
        id: 'act-live-code-sandbox',
        type: 'action',
        title: '▶ Live Code Sandbox (Python / JS / HTML)',
        subtitle: 'Chạy thử 0-token cục bộ: Python Pyodide WASM, JavaScript Sandbox & Web Preview HTML/CSS/JS cách ly CSP',
        badge: 'Sandbox',
        iconType: 'live_code_sandbox',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenLiveCodeSandbox?.();
        },
      },
      {
        id: 'act-algorithm-lab',
        type: 'action',
        title: '⚡ Algorithm & Complexity Lab (Big-O • Trace • DS)',
        subtitle: 'Phân tích Big-O tĩnh, lưu đồ Mermaid/SVG, Debug Trace từng dòng (Offline + Pyodide) & trực quan hóa CTDL (0-token)',
        badge: 'Algo Lab',
        iconType: 'algorithm_lab',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenAlgorithmLab?.();
        },
      },
      {
        id: 'act-repo-context',
        type: 'action',
        title: '📂 Đọc Repo GitHub / Nhiều file Code (Project Context)',
        subtitle: 'Tải cây thư mục & mã nguồn GitHub (0-token preview) hoặc nạp thư mục code cục bộ có tường lửa bảo mật .env',
        badge: 'Repo Lab',
        iconType: 'repo_context',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenRepoContext?.();
        },
      },
      {
        id: 'act-paper-explorer',
        type: 'action',
        title: '📚 Tra cứu Paper ArXiv & Semantic Scholar (0-token)',
        subtitle: 'Tìm bài báo khoa học chéo nguồn, đọc Abstract, Top References/Citations và xuất trích dẫn BibTeX / APA / IEEE tức thì',
        badge: 'Paper RAG',
        iconType: 'paper_explorer',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenPaperExplorer?.();
        },
      },
      {
        id: 'act-lab-formula-notebook',
        type: 'action',
        title: '🗂️ Sổ tay Công thức STEM & Ôn Flashcards (Ngoại tuyến • 0-token)',
        subtitle: 'Cheatsheet 6 môn STEM ngoại tuyến, ôn tập Spaced Repetition SM-2 & lưu công thức KaTeX 1 chạm',
        badge: 'Cheatsheet',
        iconType: 'lab_formula_notebook',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenLabFormulaNotebook?.();
        },
      },
      {
        id: 'act-phase3-audit',
        type: 'action',
        title: '🧪 Kiểm toán Phòng Lab STEM — Mốc 45 Ngày (Phase 3 Audit & RAM)',
        subtitle: 'Tổng kiểm thử 6 môn STEM (0-token), quản lý RAM Pyodide WASM (GC/Idle), xuất JSON & sao lưu Mốc 45',
        badge: 'Audit M45',
        iconType: 'phase3_audit',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenPhase3Audit?.();
        },
      },
      {
        id: 'act-vision-ocr-studio',
        type: 'action',
        title: '👁️ Vision Lab — Quét OCR & Phân loại Ảnh (0-Token)',
        subtitle: 'Quét Tesseract.js cục bộ trên RAM, phân loại 6 nhóm, đảo màu nền tối IDE/Terminal, che PII & tiết kiệm token',
        badge: 'Vision OCR',
        iconType: 'vision_ocr_studio',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenVisionOcrStudio?.();
        },
      },
      {
        id: 'act-vision-inspector',
        type: 'action',
        title: '🔬 Soi Ảnh Chuyên ngành (Mạch Breadboard • Biểu đồ • Cơ học)',
        subtitle: 'Khoanh vùng ROI 0-token, kiểm tra nối dây breadboard/linh kiện, biểu đồ chứng khoán 2 chiều & sơ đồ lực FBD',
        badge: 'Inspector',
        iconType: 'vision_inspector',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenVisionInspector?.();
        },
      },
      {
        id: 'act-screen-copilot',
        type: 'action',
        title: '🖥️ Screen Co-Pilot Capture (Chụp cửa sổ VS Code / KiCad / Excel • RAM cục bộ)',
        subtitle: 'Chụp 1-Shot tự ngắt hoặc dán Clipboard, khoanh ROI, che vùng nhạy cảm, cảnh báo lộ .env/Key & soi đa workspace',
        badge: 'Co-Pilot',
        iconType: 'screen_copilot',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenScreenCopilot?.();
        },
      },
      {
        id: 'act-camera-sandbox',
        type: 'action',
        title: '📷 Camera Sandbox Cục bộ (Zero-Trust • 0% Cloud)',
        subtitle:
          cameraSandboxState === 'LIVE_LOCAL' || cameraSandboxState === 'PAUSED_SHUTTER'
            ? 'Đang bật • Quản lý / Ngắt ngay • RAM cục bộ 100%, 0% tải video lên mây'
            : 'Luồng webcam 100% trên RAM, công tắc ngắt vật lý 1 chạm (⌘⇧X), màn trập riêng tư & tường lửa 0% Cloud',
        badge:
          cameraSandboxState === 'LIVE_LOCAL' || cameraSandboxState === 'PAUSED_SHUTTER'
            ? 'Đang bật'
            : 'Zero-Trust',
        iconType: 'camera_sandbox',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenCameraSandbox?.();
        },
      },
      {
        id: 'act-face-mesh',
        type: 'action',
        title: '🕸️ Face Mesh 478 Cục bộ (MediaPipe • 0% Cloud)',
        subtitle:
          'Lưới khuôn mặt 478 điểm + 52 cơ mặt trên RAM cục bộ, HUD Ember Monochrome, EAR/MAR & tư thế đầu (chỉ bật khi bạn bấm)',
        badge: 'Mesh 478',
        iconType: 'face_mesh',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenCameraSandbox?.();
        },
      },
      {
        id: 'act-local-face-id',
        type: 'action',
        title: '🛡️ Nhận diện Chủ nhân cục bộ (Local Face ID • 0% Cloud)',
        subtitle:
          'Xác thực hình học 24D bất biến (0 ảnh lưu đĩa), chống nhìn trộm & tự động che nội dung nhạy cảm (⌘⇧L)',
        badge: 'Face ID',
        iconType: 'local_face_id',
        group: 'stem_lab',
        action: () => {
          onClose();
          onOpenLocalFaceId?.();
        },
      },
      {
        id: 'act-micro-expression-fatigue',
        type: 'action',
        title: '👁️ Biểu cảm & Mỏi mắt (52 Blendshapes • RAM-only)',
        subtitle:
          '7 biểu cảm vi mô, EAR cá nhân, PERCLOS 60s, ngáp & tư thế 100% trên RAM (không tự bật webcam)',
        badge: 'Mỏi mắt',
        iconType: 'micro_expression',
        group: 'stem_lab',
        action: () => {
          onClose();
          if (onOpenMicroExpressionFatigue) {
            onOpenMicroExpressionFatigue();
          } else {
            onOpenCameraSandbox?.();
          }
        },
      },
    ],
    [themeMode, isSplitPanes, cameraSandboxState, handleTriggerNewChat, onCreateNewNotebook, onToggleSidebar, onToggleTheme, onToggleSplitPanes, onOpenMemoryVault, onOpenBackupRestore, onTriggerMorningBriefing, onOpenQuantCalculator, onOpenFinancialAnalyzer, onTriggerMarketChart, onOpenStudentBudget, onTriggerFactCheck, onOpenKnowledgeGraph, onOpenRedTeam, onOpenPrivacyCache, onOpenPhase2Audit, onOpenPyodideLab, onOpenMathLatexStudio, onOpenPhysicsLab, onOpenPhysicsPlotStudio, onOpenChemistryLab, onOpenPeriodicMolecule, onOpenBiologyLab, onOpenElectronicsLab, onOpenMcuLab, onOpenLiveCodeSandbox, onOpenAlgorithmLab, onOpenRepoContext, onOpenPaperExplorer, onOpenLabFormulaNotebook, onOpenPhase3Audit, onOpenVisionOcrStudio, onOpenVisionInspector, onOpenScreenCopilot, onOpenCameraSandbox, onOpenLocalFaceId, onOpenMicroExpressionFatigue, onTriggerNewsRadar, onTriggerMarketTicker, onTriggerDeepResearch, onTriggerPdfReader, onClose]
  );

  // Nhóm Các Phiên Gần Đây (hiển thị khi chưa tìm kiếm)
  const recentItems: PaletteItem[] = useMemo(() => {
    return sessions.slice(0, 6).map((sess) => {
      const formattedTitle = formatSessionTitle(sess.title);
      const dateStr = formatSessionDate(sess.updatedAt);
      const msgCount = (sess.messages || []).length;
      const lastMsg =
        sess.messages && sess.messages.length > 0
          ? sess.messages[sess.messages.length - 1].text
          : undefined;
      const subtitle = lastMsg
        ? lastMsg.length > 55
          ? `${lastMsg.replace(/[\r\n]+/g, ' ').slice(0, 55)}...`
          : lastMsg.replace(/[\r\n]+/g, ' ')
        : `${msgCount} tin nhắn • ${dateStr}`;

      const matchedNb = notebooks?.find((n) => n.id === (sess.notebookId || 'default-notebook'));
      const notebookName = matchedNb ? matchedNb.name : undefined;

      return {
        id: `sess-${sess.id}`,
        type: 'session',
        title: formattedTitle,
        subtitle,
        badge: dateStr,
        notebookName,
        iconType: 'session',
        sessionId: sess.id,
        group: 'recent',
        action: () => {
          onSelectSession(sess.id);
          onClose();
        },
      };
    });
  }, [sessions, notebooks, onSelectSession, onClose]);

  // Tìm kiếm thông minh: Lọc theo tiêu đề và nội dung tin nhắn bên trong phiên
  const searchResults: PaletteItem[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const matchedActions: PaletteItem[] = [];
    if (
      'tạo cuộc trò chuyện mới new chat'.includes(q) ||
      'tạo mới'.includes(q) ||
      'new'.includes(q)
    ) {
      matchedActions.push(quickActions[0]);
    }
    if (
      'tạo sổ ghi chú mới notebook folder sổ thư mục gom nhóm'.includes(q) ||
      'sổ'.includes(q) ||
      'notebook'.includes(q) ||
      'folder'.includes(q)
    ) {
      const nbAction = quickActions.find((a) => a.id === 'act-new-notebook');
      if (nbAction && !matchedActions.includes(nbAction)) {
        matchedActions.push(nbAction);
      }
    }
    if (
      'đóng mở sidebar menu thanh bên'.includes(q) ||
      'sidebar'.includes(q) ||
      'menu'.includes(q)
    ) {
      matchedActions.push(quickActions[2]);
    }
    if (
      'đổi giao diện sáng tối theme dark light mode màu nền'.includes(q) ||
      'theme'.includes(q) ||
      'dark'.includes(q) ||
      'light'.includes(q) ||
      'sáng'.includes(q) ||
      'tối'.includes(q)
    ) {
      matchedActions.push(quickActions[3]);
    }
    if (
      'chia đôi gộp cửa sổ song song split panes pane màn hình'.includes(q) ||
      'split'.includes(q) ||
      'pane'.includes(q) ||
      'chia'.includes(q) ||
      'song song'.includes(q)
    ) {
      matchedActions.push(quickActions[4]);
    }
    if (
      'hồ sơ trí nhớ memory vault môn học tài chính kiến thức tri thức học tập'.includes(q) ||
      'memory'.includes(q) ||
      'trí nhớ'.includes(q) ||
      'vault'.includes(q) ||
      'môn học'.includes(q) ||
      'tài chính'.includes(q) ||
      'học tập'.includes(q)
    ) {
      const memoryAction = quickActions.find((a) => a.id === 'act-memory-vault');
      if (memoryAction && !matchedActions.includes(memoryAction)) {
        matchedActions.push(memoryAction);
      }
    }
    if (
      'xuất bản sao lưu json export backup tải xuống'.includes(q) ||
      'backup'.includes(q) ||
      'sao lưu'.includes(q) ||
      'export'.includes(q) ||
      'xuất'.includes(q) ||
      'json'.includes(q)
    ) {
      const exportAction = quickActions.find((a) => a.id === 'act-export-backup');
      if (exportAction && !matchedActions.includes(exportAction)) {
        matchedActions.push(exportAction);
      }
    }
    if (
      'khôi phục dữ liệu từ json import backup restore nạp'.includes(q) ||
      'import'.includes(q) ||
      'khôi phục'.includes(q) ||
      'restore'.includes(q) ||
      'nạp'.includes(q) ||
      'json'.includes(q)
    ) {
      const importAction = quickActions.find((a) => a.id === 'act-import-backup');
      if (importAction && !matchedActions.includes(importAction)) {
        matchedActions.push(importAction);
      }
    }
    if (
      'quét tin tức thế giới vn news radar báo điểm tin'.includes(q) ||
      'news'.includes(q) ||
      'tin tức'.includes(q) ||
      'radar'.includes(q) ||
      'thế giới'.includes(q) ||
      'báo'.includes(q) ||
      'điểm tin'.includes(q)
    ) {
      const newsAction = quickActions.find((a) => a.id === 'act-news-radar');
      if (newsAction && !matchedActions.includes(newsAction)) {
        matchedActions.push(newsAction);
      }
    }
    if (
      'quét thị trường thực live market ticker chứng khoán cổ phiếu crypto btc vàng tỷ giá usd'.includes(q) ||
      'market'.includes(q) ||
      'thi truong'.includes(q) ||
      'thị trường'.includes(q) ||
      'chung khoan'.includes(q) ||
      'chứng khoán'.includes(q) ||
      'co phieu'.includes(q) ||
      'cổ phiếu'.includes(q) ||
      'crypto'.includes(q) ||
      'btc'.includes(q) ||
      'vang'.includes(q) ||
      'vàng'.includes(q) ||
      'ty gia'.includes(q) ||
      'tỷ giá'.includes(q) ||
      'usd'.includes(q)
    ) {
      const marketAction = quickActions.find((a) => a.id === 'act-market-ticker');
      if (marketAction && !matchedActions.includes(marketAction)) {
        matchedActions.push(marketAction);
      }
    }
    if (
      'nghiên cứu sâu tự động deep research tổng hợp đa nguồn phân tích chuyên sâu multi-hop'.includes(q) ||
      'research'.includes(q) ||
      'deep research'.includes(q) ||
      'nghiên cứu'.includes(q) ||
      'nghien cuu'.includes(q) ||
      'đa nguồn'.includes(q) ||
      'da nguon'.includes(q) ||
      'báo cáo'.includes(q)
    ) {
      const researchAction = quickActions.find((a) => a.id === 'act-deep-research');
      if (researchAction && !matchedActions.includes(researchAction)) {
        matchedActions.push(researchAction);
      }
    }
    if (
      'phân tích báo cáo tài chính financial analyzer statement bctc dupont roe roa pe pb định giá bảng cân đối'.includes(q) ||
      'bctc'.includes(q) ||
      'bao cao tai chinh'.includes(q) ||
      'báo cáo tài chính'.includes(q) ||
      'financial'.includes(q) ||
      'analyzer'.includes(q) ||
      'dupont'.includes(q) ||
      'roe'.includes(q) ||
      'roa'.includes(q) ||
      'dinh gia'.includes(q)
    ) {
      const finAction = quickActions.find((a) => a.id === 'act-financial-analyzer');
      if (finAction && !matchedActions.includes(finAction)) {
        matchedActions.push(finAction);
      }
    }
    if (
      'biểu đồ thị trường hud ma rsi svg đồ thị kỹ thuật chart ma20 ma50 nến'.includes(q) ||
      'chart'.includes(q) ||
      'bieu do'.includes(q) ||
      'biểu đồ'.includes(q) ||
      'do thi'.includes(q) ||
      'đồ thị'.includes(q) ||
      'rsi'.includes(q) ||
      'ma20'.includes(q) ||
      'ma50'.includes(q) ||
      'ky thuat'.includes(q) ||
      'kỹ thuật'.includes(q)
    ) {
      const chartAction = quickActions.find((a) => a.id === 'act-market-chart');
      if (chartAction && !matchedActions.includes(chartAction)) {
        matchedActions.push(chartAction);
      }
    }
    if (
      'quản lý chi tiêu sinh viên budget tracker ngân sách tiền thu chi sổ chi tiêu hạn mức'.includes(q) ||
      'budget'.includes(q) ||
      'chi tiêu'.includes(q) ||
      'chi tieu'.includes(q) ||
      'ngân sách'.includes(q) ||
      'ngan sach'.includes(q) ||
      'tiền'.includes(q) ||
      'tien'.includes(q) ||
      'thu chi'.includes(q) ||
      'sổ chi tiêu'.includes(q) ||
      'so chi tieu'.includes(q)
    ) {
      const budgetAction = quickActions.find((a) => a.id === 'act-student-budget');
      if (budgetAction && !matchedActions.includes(budgetAction)) {
        matchedActions.push(budgetAction);
      }
    }
    if (
      'kiểm chứng nguồn độ tin cậy fact check verify đối chiếu trích dẫn pubchem arxiv'.includes(q) ||
      'fact'.includes(q) ||
      'verify'.includes(q) ||
      'kiem chung'.includes(q) ||
      'kiểm chứng'.includes(q) ||
      'tin cay'.includes(q) ||
      'tin cậy'.includes(q) ||
      'nguon'.includes(q) ||
      'nguồn'.includes(q) ||
      'pubchem'.includes(q) ||
      'arxiv'.includes(q)
    ) {
      const factAction = quickActions.find((a) => a.id === 'act-fact-check');
      if (factAction && !matchedActions.includes(factAction)) {
        matchedActions.push(factAction);
      }
    }
    if (
      'đồ thị tri thức theo dõi knowledge graph watchlist ghim liên kết thực thể'.includes(q) ||
      'graph'.includes(q) ||
      'knowledge'.includes(q) ||
      'do thi tri thuc'.includes(q) ||
      'đồ thị tri thức'.includes(q) ||
      'tri thuc'.includes(q) ||
      'tri thức'.includes(q) ||
      'theo doi'.includes(q) ||
      'theo dõi'.includes(q) ||
      'watchlist'.includes(q) ||
      'ghim'.includes(q)
    ) {
      const kgAction = quickActions.find((a) => a.id === 'act-knowledge-graph');
      if (kgAction && !matchedActions.includes(kgAction)) {
        matchedActions.push(kgAction);
      }
    }
    if (
      'phản biện chiến lược red-team red team stress test thiên kiến fomo rủi ro quyết định'.includes(q) ||
      'redteam'.includes(q) ||
      'red-team'.includes(q) ||
      'red team'.includes(q) ||
      'phan bien'.includes(q) ||
      'phản biện'.includes(q) ||
      'stress'.includes(q) ||
      'chien luoc'.includes(q) ||
      'chiến lược'.includes(q) ||
      'fomo'.includes(q)
    ) {
      const rtAction = quickActions.find((a) => a.id === 'act-red-team');
      if (rtAction && !matchedActions.includes(rtAction)) {
        matchedActions.push(rtAction);
      }
    }
    if (
      'smart cache bảo mật pii ẩn danh privacy shield bộ đệm swr lru'.includes(q) ||
      'pii'.includes(q) ||
      'bảo mật'.includes(q) ||
      'bao mat'.includes(q) ||
      'ẩn danh'.includes(q) ||
      'an danh'.includes(q) ||
      'privacy'.includes(q) ||
      'shield'.includes(q) ||
      'cache'.includes(q) ||
      'bộ đệm'.includes(q) ||
      'bo dem'.includes(q)
    ) {
      const pcAction = quickActions.find((a) => a.id === 'act-privacy-cache');
      if (pcAction && !matchedActions.includes(pcAction)) {
        matchedActions.push(pcAction);
      }
    }
    if (
      'kiểm toán hệ thống mốc 30 ngày phase 2 audit tổng duyệt giai đoạn 2 v4.26'.includes(q) ||
      'audit'.includes(q) ||
      'kiểm toán'.includes(q) ||
      'kiem toan'.includes(q) ||
      'mốc 30'.includes(q) ||
      'moc 30'.includes(q) ||
      'phase 2'.includes(q) ||
      'phase2'.includes(q) ||
      'giai đoạn 2'.includes(q) ||
      'giai doan 2'.includes(q) ||
      'tổng duyệt'.includes(q) ||
      'tong duyet'.includes(q)
    ) {
      const auditAction = quickActions.find((a) => a.id === 'act-phase2-audit');
      if (auditAction && !matchedActions.includes(auditAction)) {
        matchedActions.push(auditAction);
      }
    }

    if (
      'phòng lab python wasm pyodide sympy numpy stem giai phuong trinh dao ham tich phan ma tran'.includes(q) ||
      'pyodide'.includes(q) ||
      'python'.includes(q) ||
      'wasm'.includes(q) ||
      'sympy'.includes(q) ||
      'numpy'.includes(q) ||
      'stem'.includes(q) ||
      'phòng lab'.includes(q) ||
      'phong lab'.includes(q) ||
      'lab'.includes(q)
    ) {
      const pyAction = quickActions.find((a) => a.id === 'act-pyodide-lab');
      if (pyAction && !matchedActions.includes(pyAction)) {
        matchedActions.push(pyAction);
      }
    }

    if (
      'trình xem kiểm thử công thức latex katex toán lý hóa học ma trận tích phân stem math ce pu'.includes(q) ||
      'latex'.includes(q) ||
      'katex'.includes(q) ||
      'toán'.includes(q) ||
      'toan'.includes(q) ||
      'công thức'.includes(q) ||
      'cong thuc'.includes(q) ||
      'hóa học'.includes(q) ||
      'hoa hoc'.includes(q) ||
      'ma trận'.includes(q) ||
      'ma tran'.includes(q) ||
      'tích phân'.includes(q) ||
      'tich phan'.includes(q) ||
      'stem'.includes(q) ||
      'math'.includes(q)
    ) {
      const mathAction = quickActions.find((a) => a.id === 'act-math-latex-studio');
      if (mathAction && !matchedActions.includes(mathAction)) {
        matchedActions.push(mathAction);
      }
    }

    if (
      'bộ giải vật lý cơ học si đơn vị chuyển động ném xiên lực mặt phẳng nghiêng momen động năng thế năng physics mechanics stem'.includes(q) ||
      'vật lý'.includes(q) ||
      'vat ly'.includes(q) ||
      'cơ học'.includes(q) ||
      'co hoc'.includes(q) ||
      'physics'.includes(q) ||
      'mechanics'.includes(q) ||
      'đơn vị'.includes(q) ||
      'don vi'.includes(q) ||
      'ném xiên'.includes(q) ||
      'nem xien'.includes(q) ||
      'momen'.includes(q) ||
      'lực'.includes(q) ||
      'luc'.includes(q) ||
      'động năng'.includes(q) ||
      'dong nang'.includes(q) ||
      'thế năng'.includes(q) ||
      'the nang'.includes(q) ||
      q === 'si' ||
      'stem'.includes(q)
    ) {
      const physAction = quickActions.find((a) => a.id === 'act-physics-lab');
      if (physAction && !matchedActions.includes(physAction)) {
        matchedActions.push(physAction);
      }
    }

    if (
      'đồ thị vật lý hàm số tương tác quỹ đạo ném xiên dao động sóng svg plot graph stem'.includes(q) ||
      'đồ thị'.includes(q) ||
      'do thi'.includes(q) ||
      'plot'.includes(q) ||
      'graph'.includes(q) ||
      'hàm số'.includes(q) ||
      'ham so'.includes(q) ||
      'quỹ đạo'.includes(q) ||
      'quy dao'.includes(q) ||
      'ném xiên'.includes(q) ||
      'nem xien'.includes(q) ||
      'dao động'.includes(q) ||
      'dao dong'.includes(q) ||
      'sóng'.includes(q) ||
      'song'.includes(q) ||
      'svg'.includes(q) ||
      'vật lý'.includes(q) ||
      'vat ly'.includes(q) ||
      'stem'.includes(q)
    ) {
      const plotAction = quickActions.find((a) => a.id === 'act-physics-plot-studio');
      if (plotAction && !matchedActions.includes(plotAction)) {
        matchedActions.push(plotAction);
      }
    }

    if (
      'phòng lab hóa học tra cứu pubchem cân bằng phương trình khối lượng mol nồng độ ph hiệu suất chem chemistry stem'.includes(q) ||
      'hóa'.includes(q) ||
      'hoa'.includes(q) ||
      'chem'.includes(q) ||
      'chemistry'.includes(q) ||
      'pubchem'.includes(q) ||
      'cân bằng'.includes(q) ||
      'can bang'.includes(q) ||
      'mol'.includes(q) ||
      q === 'ph' ||
      'nồng độ'.includes(q) ||
      'nong do'.includes(q) ||
      'hiệu suất'.includes(q) ||
      'hieu suat'.includes(q) ||
      'stem'.includes(q)
    ) {
      const chemAction = quickActions.find((a) => a.id === 'act-chemistry-lab');
      if (chemAction && !matchedActions.includes(chemAction)) {
        matchedActions.push(chemAction);
      }
    }

    if (
      'bảng tuần hoàn bang tuan hoan periodic ptable nguyên tố nguyen to phân tử phan tu molecule 3d 2d smiles hóa học hoa hoc stem'.includes(q) ||
      'bảng tuần hoàn'.includes(q) ||
      'bang tuan hoan'.includes(q) ||
      'periodic'.includes(q) ||
      'ptable'.includes(q) ||
      'nguyên tố'.includes(q) ||
      'nguyen to'.includes(q) ||
      'phân tử'.includes(q) ||
      'phan tu'.includes(q) ||
      'molecule'.includes(q) ||
      'smiles'.includes(q) ||
      q === '3d' ||
      q === '2d' ||
      'hóa học'.includes(q) ||
      'hoa hoc'.includes(q) ||
      'stem'.includes(q)
    ) {
      const ptableAction = quickActions.find((a) => a.id === 'act-periodic-molecule');
      if (ptableAction && !matchedActions.includes(ptableAction)) {
        matchedActions.push(ptableAction);
      }
    }

    if (
      'sinh học sinh hoc biology pubmed ncbi pmid gene gen dna rna protein di truyền di truyen giải phẫu giai phau sinh lý sinh ly y sinh stem'.includes(q) ||
      'sinh học'.includes(q) ||
      'sinh hoc'.includes(q) ||
      'biology'.includes(q) ||
      'pubmed'.includes(q) ||
      'ncbi'.includes(q) ||
      'pmid'.includes(q) ||
      'gene'.includes(q) ||
      q === 'gen' ||
      q === 'dna' ||
      q === 'rna' ||
      'protein'.includes(q) ||
      'di truyền'.includes(q) ||
      'di truyen'.includes(q) ||
      'giải phẫu'.includes(q) ||
      'giai phau'.includes(q) ||
      'sinh lý'.includes(q) ||
      'sinh ly'.includes(q) ||
      'y sinh'.includes(q) ||
      'stem'.includes(q)
    ) {
      const bioAction = quickActions.find((a) => a.id === 'act-biology-lab');
      if (bioAction && !matchedActions.includes(bioAction)) {
        matchedActions.push(bioAction);
      }
    }
    if (
      'dien tu'.includes(q) ||
      'điện tử'.includes(q) ||
      'electronics'.includes(q) ||
      'circuit'.includes(q) ||
      'mach'.includes(q) ||
      'mạch'.includes(q) ||
      q === 'ohm' ||
      q === 'led' ||
      'phan ap'.includes(q) ||
      'phân áp'.includes(q) ||
      q === 'rc' ||
      q === 'rlc' ||
      'vach mau'.includes(q) ||
      'vạch màu'.includes(q) ||
      'dien tro'.includes(q) ||
      'điện trở'.includes(q) ||
      'tu dien'.includes(q) ||
      'tụ điện'.includes(q) ||
      q === '104' ||
      'stem'.includes(q)
    ) {
      const elecAction = quickActions.find((a) => a.id === 'act-electronics-lab');
      if (elecAction && !matchedActions.includes(elecAction)) {
        matchedActions.push(elecAction);
      }
    }

    if (
      'pinout'.includes(q) ||
      'mcu'.includes(q) ||
      'vi dieu khien'.includes(q) ||
      'vi điều khiển'.includes(q) ||
      'arduino'.includes(q) ||
      'uno'.includes(q) ||
      'nano'.includes(q) ||
      'esp32'.includes(q) ||
      'esp8266'.includes(q) ||
      'nodemcu'.includes(q) ||
      'stm32'.includes(q) ||
      'blue pill'.includes(q) ||
      'so do'.includes(q) ||
      'sơ đồ'.includes(q) ||
      'noi day'.includes(q) ||
      'nối dây'.includes(q) ||
      'wiring'.includes(q) ||
      'schematic'.includes(q) ||
      'mermaid'.includes(q) ||
      'cam bien'.includes(q) ||
      'cảm biến'.includes(q) ||
      'oled'.includes(q) ||
      'dht'.includes(q) ||
      'hcsr04'.includes(q) ||
      'mpu6050'.includes(q) ||
      'rc522'.includes(q) ||
      'l298n'.includes(q) ||
      'servo'.includes(q) ||
      'stem'.includes(q)
    ) {
      const mcuAction = quickActions.find((a) => a.id === 'act-mcu-lab');
      if (mcuAction && !matchedActions.includes(mcuAction)) {
        matchedActions.push(mcuAction);
      }
    }

    if (
      'code'.includes(q) ||
      'sandbox'.includes(q) ||
      'run'.includes(q) ||
      'python'.includes(q) ||
      'javascript'.includes(q) ||
      q === 'js' ||
      'html'.includes(q) ||
      'css'.includes(q) ||
      'svg'.includes(q) ||
      'chay thu'.includes(q) ||
      'chạy thử'.includes(q) ||
      'live code'.includes(q) ||
      'stem'.includes(q)
    ) {
      const sbAction = quickActions.find((a) => a.id === 'act-live-code-sandbox');
      if (sbAction && !matchedActions.includes(sbAction)) {
        matchedActions.push(sbAction);
      }
    }

    if (
      'algo'.includes(q) ||
      'bigo'.includes(q) ||
      'big-o'.includes(q) ||
      'complexity'.includes(q) ||
      'trace'.includes(q) ||
      'debug'.includes(q) ||
      'flowchart'.includes(q) ||
      'mermaid'.includes(q) ||
      'bst'.includes(q) ||
      'heap'.includes(q) ||
      'graph'.includes(q) ||
      'sort'.includes(q) ||
      'thuat toan'.includes(q) ||
      'thuật toán'.includes(q) ||
      'do phuc tap'.includes(q) ||
      'độ phức tạp'.includes(q) ||
      'stem'.includes(q)
    ) {
      const algoAction = quickActions.find((a) => a.id === 'act-algorithm-lab');
      if (algoAction && !matchedActions.includes(algoAction)) {
        matchedActions.push(algoAction);
      }
    }

    if (
      'repo'.includes(q) ||
      'github'.includes(q) ||
      'codebase'.includes(q) ||
      'project'.includes(q) ||
      'du an'.includes(q) ||
      'dự án'.includes(q) ||
      'thu muc'.includes(q) ||
      'thư mục'.includes(q) ||
      'git'.includes(q) ||
      'stem'.includes(q)
    ) {
      const repoAction = quickActions.find((a) => a.id === 'act-repo-context');
      if (repoAction && !matchedActions.includes(repoAction)) {
        matchedActions.push(repoAction);
      }
    }

    if (
      'arxiv'.includes(q) ||
      'paper'.includes(q) ||
      'semantic'.includes(q) ||
      'scholar'.includes(q) ||
      's2'.includes(q) ||
      'doi'.includes(q) ||
      'bibtex'.includes(q) ||
      'apa'.includes(q) ||
      'ieee'.includes(q) ||
      'trich dan'.includes(q) ||
      'trích dẫn'.includes(q) ||
      'bai bao'.includes(q) ||
      'bài báo'.includes(q) ||
      'nghien cuu'.includes(q) ||
      'nghiên cứu'.includes(q) ||
      'stem'.includes(q)
    ) {
      const paperAction = quickActions.find((a) => a.id === 'act-paper-explorer');
      if (paperAction && !matchedActions.includes(paperAction)) {
        matchedActions.push(paperAction);
      }
    }

    if (
      'cheatsheet'.includes(q) ||
      'công thức'.includes(q) ||
      'cong thuc'.includes(q) ||
      'sổ tay'.includes(q) ||
      'so tay'.includes(q) ||
      'flashcard'.includes(q) ||
      'flashcards'.includes(q) ||
      'ôn tập'.includes(q) ||
      'on tap'.includes(q) ||
      'stem'.includes(q) ||
      'formula'.includes(q) ||
      'lab'.includes(q)
    ) {
      const labNotebookAction = quickActions.find((a) => a.id === 'act-lab-formula-notebook');
      if (labNotebookAction && !matchedActions.includes(labNotebookAction)) {
        matchedActions.push(labNotebookAction);
      }
    }

    if (
      'kiểm toán phòng lab stem mốc 45 ngày phase 3 audit ram pyodide giai đoạn 3 v4.41'.includes(q) ||
      'audit'.includes(q) ||
      'kiểm toán'.includes(q) ||
      'kiem toan'.includes(q) ||
      'phase 3'.includes(q) ||
      'phase3'.includes(q) ||
      'mốc 45'.includes(q) ||
      'moc 45'.includes(q) ||
      'stem'.includes(q) ||
      'ram'.includes(q) ||
      'pyodide'.includes(q)
    ) {
      const phase3AuditAction = quickActions.find((a) => a.id === 'act-phase3-audit');
      if (phase3AuditAction && !matchedActions.includes(phase3AuditAction)) {
        matchedActions.push(phase3AuditAction);
      }
    }

    if (
      'vision lab quét ocr phân loại ảnh bài tập tesseract quet anh bai tap 0-token'.includes(q) ||
      'ocr'.includes(q) ||
      'vision'.includes(q) ||
      'ảnh'.includes(q) ||
      'anh'.includes(q) ||
      'bài tập'.includes(q) ||
      'bai tap'.includes(q) ||
      'tesseract'.includes(q) ||
      'quét'.includes(q) ||
      'quet'.includes(q)
    ) {
      const visionOcrAction = quickActions.find((a) => a.id === 'act-vision-ocr-studio');
      if (visionOcrAction && !matchedActions.includes(visionOcrAction)) {
        matchedActions.push(visionOcrAction);
      }
    }

    if (
      'soi anh soi ảnh inspector circuit breadboard mach dien mạch điện linh kien linh kiện bieu do biểu đồ chung khoan chứng khoán nen nến co hoc cơ học fbd roi zoom'.includes(
        q
      ) ||
      'soi anh'.includes(q) ||
      'soi ảnh'.includes(q) ||
      'inspector'.includes(q) ||
      'circuit'.includes(q) ||
      'breadboard'.includes(q) ||
      'mach dien'.includes(q) ||
      'mạch điện'.includes(q) ||
      'linh kien'.includes(q) ||
      'linh kiện'.includes(q) ||
      'bieu do'.includes(q) ||
      'biểu đồ'.includes(q) ||
      'chung khoan'.includes(q) ||
      'chứng khoán'.includes(q) ||
      'nen'.includes(q) ||
      'nến'.includes(q) ||
      'co hoc'.includes(q) ||
      'cơ học'.includes(q) ||
      'fbd'.includes(q) ||
      'roi'.includes(q) ||
      'zoom'.includes(q)
    ) {
      const visionInspectorAction = quickActions.find((a) => a.id === 'act-vision-inspector');
      if (visionInspectorAction && !matchedActions.includes(visionInspectorAction)) {
        matchedActions.push(visionInspectorAction);
      }
    }
    if (
      'screen copilot capture chup man hinh chụp màn hình cua so cửa sổ vs code kicad excel slide bai giang bài giảng share'.includes(q) ||
      'screen'.includes(q) ||
      'copilot'.includes(q) ||
      'capture'.includes(q) ||
      'chụp màn hình'.includes(q) ||
      'chup man hinh'.includes(q) ||
      'cửa sổ'.includes(q) ||
      'cua so'.includes(q) ||
      'vs code'.includes(q) ||
      'kicad'.includes(q) ||
      'excel'.includes(q) ||
      'slide'.includes(q) ||
      'bài giảng'.includes(q) ||
      'bai giang'.includes(q) ||
      'share'.includes(q)
    ) {
      const screenCopilotAction = quickActions.find((a) => a.id === 'act-screen-copilot');
      if (screenCopilotAction && !matchedActions.includes(screenCopilotAction)) {
        matchedActions.push(screenCopilotAction);
      }
    }
    if (
      'camera cam webcam sandbox zero-trust zero trust 0% cloud man trap màn trập ngat cam ngắt cam cuc bo cục bộ ram'.includes(q) ||
      'camera'.includes(q) ||
      'webcam'.includes(q) ||
      'cam'.includes(q) ||
      'zero-trust'.includes(q) ||
      'màn trập'.includes(q) ||
      'man trap'.includes(q) ||
      'kill-cam'.includes(q)
    ) {
      const cameraSandboxAction = quickActions.find((a) => a.id === 'act-camera-sandbox');
      if (cameraSandboxAction && !matchedActions.includes(cameraSandboxAction)) {
        matchedActions.push(cameraSandboxAction);
      }
    }
    if (
      'face mesh facemesh face-mesh mediapipe 478 luoi mat lưới mặt khuon mat khuôn mặt blendshape ear mar iris mong mat mống mắt'.includes(q) ||
      'facemesh'.includes(q) ||
      'face-mesh'.includes(q) ||
      'mesh'.includes(q) ||
      'mediapipe'.includes(q) ||
      '478'.includes(q) ||
      'mống mắt'.includes(q) ||
      'lưới mặt'.includes(q) ||
      'khuôn mặt'.includes(q)
    ) {
      const faceMeshAction = quickActions.find((a) => a.id === 'act-face-mesh');
      if (faceMeshAction && !matchedActions.includes(faceMeshAction)) {
        matchedActions.push(faceMeshAction);
      }
    }
    if (
      'local face id faceid nhan dien chu nhan nhận diện chủ nhân man che màn che privacy shield khoa rieng tu khóa riêng tư shoulder surfing nhin trom nhìn trộm'.includes(q) ||
      'face id'.includes(q) ||
      'faceid'.includes(q) ||
      'local face'.includes(q) ||
      'chủ nhân'.includes(q) ||
      'chu nhan'.includes(q) ||
      'màn che'.includes(q) ||
      'man che'.includes(q) ||
      'privacy shield'.includes(q) ||
      'khóa riêng tư'.includes(q)
    ) {
      const localFaceIdAction = quickActions.find((a) => a.id === 'act-local-face-id');
      if (localFaceIdAction && !matchedActions.includes(localFaceIdAction)) {
        matchedActions.push(localFaceIdAction);
      }
    }
    if (
      'fatigue expression moodcam moi mat mỏi mắt bieu cam biểu cảm perclos ngap ngáp tu the tư thế blendshape ear 20-20-20 buon ngu buồn ngủ cang thang căng thẳng'.includes(q) ||
      'fatigue'.includes(q) ||
      'expression'.includes(q) ||
      'moodcam'.includes(q) ||
      'mỏi mắt'.includes(q) ||
      'moi mat'.includes(q) ||
      'biểu cảm'.includes(q) ||
      'bieu cam'.includes(q) ||
      'perclos'.includes(q) ||
      'tư thế'.includes(q) ||
      'tu the'.includes(q)
    ) {
      const fatigueAction = quickActions.find((a) => a.id === 'act-micro-expression-fatigue');
      if (fatigueAction && !matchedActions.includes(fatigueAction)) {
        matchedActions.push(fatigueAction);
      }
    }

    const matchedSessions: PaletteItem[] = [];

    for (const sess of sessions) {
      if (matchedSessions.length >= 8) break;

      const formattedTitle = formatSessionTitle(sess.title);
      const titleMatches =
        formattedTitle.toLowerCase().includes(q) ||
        (sess.title || '').toLowerCase().includes(q);

      let matchingMsgText: string | undefined;
      if (sess.messages && sess.messages.length > 0) {
        for (const msg of sess.messages) {
          if (msg.text && msg.text.toLowerCase().includes(q)) {
            matchingMsgText = msg.text;
            break;
          }
        }
      }

      const matchedNb = notebooks?.find((n) => n.id === (sess.notebookId || 'default-notebook'));
      const notebookName = matchedNb ? matchedNb.name : undefined;
      const nbMatches = Boolean(notebookName && notebookName.toLowerCase().includes(q));

      if (titleMatches || matchingMsgText || nbMatches) {
        const dateStr = formatSessionDate(sess.updatedAt);
        const snippet = matchingMsgText
          ? extractSnippet(matchingMsgText, q)
          : sess.messages && sess.messages.length > 0
          ? extractSnippet(sess.messages[sess.messages.length - 1].text, q)
          : undefined;

        matchedSessions.push({
          id: `sess-${sess.id}`,
          type: 'session',
          title: formattedTitle,
          subtitle: snippet,
          snippet,
          badge: dateStr,
          notebookName,
          iconType: 'session',
          sessionId: sess.id,
          group: 'search',
          action: () => {
            onSelectSession(sess.id);
            onClose();
          },
        });
      }
    }

    return [...matchedActions, ...matchedSessions].slice(0, 8);
  }, [searchQuery, sessions, notebooks, quickActions, onSelectSession, onClose]);

  // Nhóm Kết Quả Truy Hồi Ngữ Nghĩa Cục Bộ (BM25 + Concept Graph, debounce 80ms)
  const recallItems: PaletteItem[] = useMemo(() => {
    if (debouncedSearchQuery.length < 2) return [];

    const recallResults = searchLocalSemanticRecall(debouncedSearchQuery, {
      sessions,
      memoryVault: userMemory?.vault || userMemory,
      notebooks,
      activeNotebookId,
      limit: 5,
    });

    return recallResults.map((r) => {
      const c = r.chunk;
      const isVault = c.sourceType === 'memory_vault';
      const relTime = formatRelativeTime(c.timestamp);
      const subBadge = isVault
        ? '🧠 Memory Vault'
        : `${c.notebookName || 'Ghi chú chung'} • ${relTime}`;

      return {
        id: `recall-${c.id}`,
        type: 'recall' as PaletteItemType,
        title: c.sessionTitle,
        subtitle: c.snippet,
        snippet: c.snippet,
        subBadge,
        notebookName: c.notebookName,
        iconType: (isVault ? 'memory_vault' : 'recall_turn') as PaletteItem['iconType'],
        sessionId: c.sessionId,
        notebookId: c.notebookId,
        group: 'recall' as const,
        action: () => {
          onClose();
          if (isVault) {
            onOpenMemoryVault?.();
          } else if (c.sessionId) {
            onSelectSession(c.sessionId, c.notebookId);
          }
        },
      };
    });
  }, [debouncedSearchQuery, sessions, userMemory, notebooks, activeNotebookId, onSelectSession, onOpenMemoryVault, onClose]);

  // Danh sách hiển thị theo trạng thái tìm kiếm
  const displayList: PaletteItem[] = useMemo(() => {
    if (searchQuery.trim() === '') {
      return [...quickActions, ...recentItems];
    }
    return [...searchResults, ...recallItems];
  }, [searchQuery, quickActions, recentItems, searchResults, recallItems]);

  // Reset lựa chọn khi thay đổi truy vấn tìm kiếm
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  // Xử lý điều hướng bàn phím: ArrowUp, ArrowDown, Enter, Escape
  const handleKeyDown = (e: any) => {
    const key = e.key || e.nativeEvent?.key;

    if (key === 'ArrowDown') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.nativeEvent?.preventDefault === 'function') {
        e.nativeEvent.preventDefault();
      }
      setSelectedIndex((prev) =>
        displayList.length > 0 ? (prev + 1) % displayList.length : 0
      );
    } else if (key === 'ArrowUp') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.nativeEvent?.preventDefault === 'function') {
        e.nativeEvent.preventDefault();
      }
      setSelectedIndex((prev) =>
        displayList.length > 0
          ? (prev - 1 + displayList.length) % displayList.length
          : 0
      );
    } else if (key === 'Enter') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.nativeEvent?.preventDefault === 'function') {
        e.nativeEvent.preventDefault();
      }
      if (displayList[selectedIndex]?.action) {
        displayList[selectedIndex].action!();
      }
    } else if (key === 'Escape') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.nativeEvent?.preventDefault === 'function') {
        e.nativeEvent.preventDefault();
      }
      onClose();
    }
  };

  const renderIcon = (item: PaletteItem, isSelected: boolean) => {
    const activeColor = theme.mode === 'dark' ? '#60A5FA' : '#2563EB';
    switch (item.iconType) {
      case 'new_chat':
        return <SquarePen size={16} color={isSelected ? activeColor : '#3B82F6'} />;
      case 'toggle_sidebar':
        return <Menu size={16} color={isSelected ? activeColor : '#8B5CF6'} />;
      case 'toggle_theme':
        return themeMode === 'dark' ? (
          <Sun size={16} color={isSelected ? activeColor : '#F59E0B'} />
        ) : (
          <Moon size={16} color={isSelected ? activeColor : '#6366F1'} />
        );
      case 'split_panes':
        return <Columns2 size={16} color={isSelected ? activeColor : '#10B981'} />;
      case 'reset_circuit_breaker':
        return <RefreshCw size={15} color={isSelected ? activeColor : '#EC4899'} />;
      case 'memory_vault':
        return <Brain size={16} color={isSelected ? activeColor : '#A855F7'} />;
      case 'new_notebook':
        return <FolderPlus size={16} color={isSelected ? activeColor : '#F59E0B'} />;
      case 'export_backup':
        return <Download size={16} color={isSelected ? activeColor : '#10B981'} />;
      case 'import_backup':
        return <Upload size={16} color={isSelected ? activeColor : '#3B82F6'} />;
      case 'news_radar':
        return <Radio size={16} color={isSelected ? activeColor : '#0EA5E9'} />;
      case 'market_ticker':
        return <TrendingUp size={16} color={isSelected ? activeColor : '#10B981'} />;
      case 'deep_research':
        return <Microscope size={16} color={isSelected ? activeColor : '#8B5CF6'} />;
      case 'pdf_reader':
        return <FileText size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'morning_briefing':
        return <Sun size={16} color={isSelected ? activeColor : '#F59E0B'} />;
      case 'quant_calculator':
        return <Calculator size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'financial_analyzer':
        return <BarChart3 size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'market_chart':
        return <Activity size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'student_budget':
        return <Wallet size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'fact_check':
        return <ShieldCheck size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'knowledge_graph':
        return <Network size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'red_team':
        return <Swords size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'privacy_cache':
        return <Shield size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'phase2_audit':
        return <CheckCircle2 size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'pyodide_lab':
        return <FlaskConical size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'math_latex_studio':
        return <Sigma size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'physics_lab':
        return <Atom size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'physics_plot_studio':
        return <Activity size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'chemistry_lab':
        return <FlaskConical size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'periodic_molecule':
        return <Atom size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'biology_lab':
        return <Dna size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'electronics_lab':
        return <Zap size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'mcu_lab':
        return <Cpu size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'live_code_sandbox':
        return <Code2 size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'algorithm_lab':
        return <Activity size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'repo_context':
        return <FolderGit2 size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'paper_explorer':
        return <BookOpen size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'lab_formula_notebook':
        return <BookMarked size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'phase3_audit':
        return <FlaskConical size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'vision_ocr_studio':
        return <Eye size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'vision_inspector':
        return <Microscope size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'screen_copilot':
        return <Monitor size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'camera_sandbox':
        return <Camera size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'face_mesh':
        return <Network size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'local_face_id':
        return <ShieldCheck size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'micro_expression':
        return <Eye size={16} color={isSelected ? activeColor : theme.textPrimary} />;
      case 'recall_turn':
        return <Clock size={15} color={isSelected ? activeColor : theme.textSecondary} />;
      case 'session':
      default:
        return (
          <MessageSquare
            size={15}
            color={isSelected ? activeColor : theme.textSecondary}
          />
        );
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlayWrapper}>
        {/* Nền mờ Backdrop (bấm ra ngoài để đóng) */}
        <Pressable
          style={[
            styles.backdrop,
            {
              backgroundColor:
                theme.mode === 'dark'
                  ? 'rgba(0, 0, 0, 0.70)'
                  : 'rgba(15, 23, 42, 0.35)',
            },
            Platform.OS === 'web' &&
              ({
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
              } as any),
          ]}
          onPress={onClose}
        />

        {/* Khung Command Palette nổi phong cách Spotlight macOS */}
        <View
          style={[
            styles.paletteCard,
            {
              backgroundColor: theme.mode === 'dark' ? '#161922' : '#FFFFFF',
              borderColor:
                theme.mode === 'dark'
                  ? 'rgba(255, 255, 255, 0.12)'
                  : 'rgba(0, 0, 0, 0.08)',
              shadowColor: '#000',
              shadowOpacity: theme.mode === 'dark' ? 0.6 : 0.2,
            },
            Platform.OS === 'web' && ({
              animation: 'macosPalettePop 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
            } as any),
          ]}
        >
          {/* 1. Ô tìm kiếm tự động focus */}
          <View
            style={[
              styles.searchBar,
              { borderBottomColor: theme.borderSubtle },
            ]}
          >
            <Search size={18} color={theme.textSecondary} />
            <TextInput
              ref={inputRef}
              style={[
                styles.searchInput,
                { color: theme.inputText },
                Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
              ]}
              placeholder="Tìm lịch sử chat hoặc gõ lệnh nhanh (Cmd+K)..."
              placeholderTextColor={theme.placeholderText}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onKeyPress={handleKeyDown}
              {...(Platform.OS === 'web' ? { onKeyDown: handleKeyDown } : {})}
              autoFocus
            />
            <Pressable
              style={[
                styles.escBadge,
                {
                  backgroundColor:
                    theme.mode === 'dark'
                      ? 'rgba(255, 255, 255, 0.08)'
                      : 'rgba(0, 0, 0, 0.06)',
                  borderColor: theme.borderSubtle,
                },
                Platform.OS === 'web' && { cursor: 'pointer' as any },
              ]}
              onPress={onClose}
              hitSlop={6}
            >
              <Text style={[styles.escText, { color: theme.textMuted }]}>
                ESC
              </Text>
            </Pressable>
          </View>

          {/* 2. Danh sách kết quả & Thao tác nhanh */}
          {backupNotice && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginHorizontal: 12,
                marginTop: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor:
                  theme.mode === 'dark'
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'rgba(16, 185, 129, 0.10)',
                borderWidth: 1,
                borderColor: 'rgba(16, 185, 129, 0.35)',
              }}
            >
              <CheckCircle2 size={15} color="#10B981" />
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '600',
                  color: theme.mode === 'dark' ? '#6EE7B7' : '#047857',
                  flex: 1,
                }}
              >
                {backupNotice}
              </Text>
            </View>
          )}
          <ScrollView
            style={[styles.listScroll, { paddingBottom: 10 }]}
            contentContainerStyle={{ paddingBottom: 10 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {displayList.length === 0 ? (
              <View style={styles.emptyContainer}>
                <SearchX size={32} color={theme.textMuted} />
                <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                  Không tìm thấy kết quả nào
                </Text>
                <Text
                  style={[styles.emptySubtitle, { color: theme.textSecondary }]}
                >
                  Không có cuộc trò chuyện hoặc lệnh nào khớp với "{searchQuery}"
                </Text>
              </View>
            ) : (
              displayList.map((item, index) => {
                const isSelected = index === selectedIndex;
                const isFirstOfGroup =
                  index === 0 || displayList[index - 1].group !== item.group;
                const groupTitle =
                  item.group === 'actions'
                    ? 'THAO TÁC NHANH'
                    : item.group === 'stem_lab'
                    ? 'PHÒNG LAB STEM'
                    : item.group === 'recent'
                    ? 'GẦN ĐÂY'
                    : item.group === 'recall'
                    ? 'TRÍ NHỚ & NỘI DUNG CŨ'
                    : `KẾT QUẢ TÌM KIẾM (${searchResults.length})`;

                return (
                  <React.Fragment key={item.id}>
                    {isFirstOfGroup && (
                      <View style={styles.groupHeader}>
                        <Text
                          style={[
                            styles.groupHeaderText,
                            { color: theme.textMuted },
                          ]}
                        >
                          {groupTitle}
                        </Text>
                      </View>
                    )}
                    <Pressable
                      style={({ pressed }) => [
                        styles.itemRow,
                        isSelected && {
                          backgroundColor:
                            theme.mode === 'dark'
                              ? 'rgba(59, 130, 246, 0.16)'
                              : 'rgba(37, 99, 235, 0.08)',
                          borderColor:
                            theme.mode === 'dark'
                              ? 'rgba(96, 165, 250, 0.35)'
                              : 'rgba(37, 99, 235, 0.25)',
                        },
                        !isSelected && {
                          borderColor: 'transparent',
                        },
                        pressed && { opacity: 0.85 },
                        Platform.OS === 'web' && ({
                          cursor: 'pointer',
                          transition: 'background-color 0.1s ease',
                        } as any),
                      ]}
                      onPress={() => item.action?.()}
                      onPointerEnter={() => setSelectedIndex(index)}
                    >
                      <View
                        style={[
                          styles.itemIconBox,
                          {
                            backgroundColor:
                              theme.mode === 'dark'
                                ? 'rgba(255, 255, 255, 0.05)'
                                : 'rgba(0, 0, 0, 0.04)',
                          },
                        ]}
                      >
                        {renderIcon(item, isSelected)}
                      </View>

                      <View style={styles.itemTextBox}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text
                            style={[
                              styles.itemTitle,
                              {
                                color: isSelected
                                  ? theme.mode === 'dark'
                                    ? '#93C5FD'
                                    : '#2563EB'
                                  : theme.textPrimary,
                                flexShrink: 1,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {item.title}
                          </Text>
                          {item.subBadge ? (
                            <View
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 1.5,
                                borderRadius: 4,
                                backgroundColor:
                                  theme.mode === 'dark'
                                    ? 'rgba(255, 255, 255, 0.08)'
                                    : 'rgba(0, 0, 0, 0.05)',
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  color: theme.textMuted,
                                  fontWeight: '500',
                                }}
                                numberOfLines={1}
                              >
                                {item.subBadge}
                              </Text>
                            </View>
                          ) : item.notebookName ? (
                            <View
                              style={{
                                paddingHorizontal: 5,
                                paddingVertical: 1,
                                borderRadius: 4,
                                backgroundColor:
                                  theme.mode === 'dark'
                                    ? 'rgba(255, 255, 255, 0.08)'
                                    : 'rgba(0, 0, 0, 0.05)',
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  color: theme.textMuted,
                                  fontWeight: '500',
                                }}
                                numberOfLines={1}
                              >
                                📁 {item.notebookName}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        {item.subtitle && (
                          <Text
                            style={[
                              styles.itemSubtitle,
                              { color: theme.textSecondary },
                            ]}
                            numberOfLines={1}
                          >
                            {item.subtitle}
                          </Text>
                        )}
                      </View>

                      {item.badge && (
                        <View
                          style={[
                            styles.itemBadge,
                            {
                              backgroundColor:
                                theme.mode === 'dark'
                                  ? 'rgba(255, 255, 255, 0.06)'
                                  : 'rgba(0, 0, 0, 0.05)',
                              borderColor: theme.borderSubtle,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.itemBadgeText,
                              { color: theme.textMuted },
                            ]}
                          >
                            {item.badge}
                          </Text>
                        </View>
                      )}

                      {isSelected && (
                        <CornerDownLeft
                          size={14}
                          color={theme.mode === 'dark' ? '#60A5FA' : '#2563EB'}
                          style={{ marginLeft: 6 }}
                        />
                      )}
                    </Pressable>
                  </React.Fragment>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlayWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: Platform.OS === 'web' ? 70 : 40,
    paddingHorizontal: 16,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  paletteCard: {
    zIndex: 10,
    width: '100%',
    maxWidth: 600,
    borderRadius: 16,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 16 },
    shadowRadius: 28,
    elevation: 20,
    overflow: 'hidden',
  },
  searchBar: {
    height: 56,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 15.5,
    paddingHorizontal: 12,
    fontFamily:
      Platform.OS === 'web'
        ? "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif"
        : undefined,
  },
  escBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  escText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  listScroll: {
    maxHeight: 380,
    paddingVertical: 6,
  },
  groupHeader: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  groupHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: 8,
    marginVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  itemIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTextBox: {
    flex: 1,
    marginLeft: 10,
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  itemSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  itemBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    marginLeft: 8,
  },
  itemBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12.5,
    marginTop: 4,
    textAlign: 'center',
  },
});
