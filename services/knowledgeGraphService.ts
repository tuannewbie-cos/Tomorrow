/**
 * TOMORROW V4.23 — SERVICES/KNOWLEDGE_GRAPH_SERVICE.TS
 * ĐỘNG CƠ ĐỒ THỊ TRI THỨC CÁ NHÂN CỤC BỘ (LOCAL PERSONAL KNOWLEDGE GRAPH BUILDER — NGÀY 27)
 *
 * Vận hành 100% cục bộ bằng TypeScript thuần (< 3ms, 0 token AI, chạy trực tiếp trên Node để unit test):
 * 1. Từ điển thực thể 4 nhóm (TICKER, MACRO_ECONOMY, TECH_DOMAIN, SCIENCE_STEM) + rào chắn chống nhiễu tiếng Việt.
 * 2. Tri thức quan hệ nền (SEMANTIC_PRIOR_RELATIONS) & đồng xuất hiện (CO_MENTIONED).
 * 3. Cập nhật đồ thị có recency decay, tôn trọng muted: true, tự động cắt tỉa (<= 60 nodes, <= 120 edges, <= 12KB JSON).
 * 4. Bộ phân tích lệnh ngôn ngữ tự nhiên 0-token (PIN_ADD / UNTRACK / LIST_GRAPH).
 * 5. Bộ cắt lát ngữ cảnh [KNOWLEDGE_GRAPH_FOCUS: ...] <= 320 ký tự & chấm điểm độ liên quan tin tức.
 */

import { isCasualEmotionalChitChat } from './personaRouter';

export type KnowledgeNodeType =
  | 'TICKER'
  | 'MACRO_ECONOMY'
  | 'TECH_DOMAIN'
  | 'SCIENCE_STEM';

export type KnowledgeRelationType =
  | 'WATCHING'
  | 'STUDYING'
  | 'SECTOR_OF'
  | 'AFFECTED_BY'
  | 'CO_MENTIONED'
  | 'RELATED_TO';

export interface KnowledgeNode {
  id: string;
  label: string;
  type: KnowledgeNodeType;
  symbol?: string;
  mentions: number;
  weight: number;
  pinned: boolean;
  muted?: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  lastContext?: string;
}

export interface KnowledgeEdge {
  id: string;
  sourceId: string;
  targetId: string;
  relation: KnowledgeRelationType;
  strength: number;
  updatedAt: string;
}

export interface KnowledgeGraphState {
  schemaVersion: 1;
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  updatedAt: string;
}

export interface ExtractedKnowledgeEntity {
  id: string;
  label: string;
  type: KnowledgeNodeType;
  symbol?: string;
  matchedBy: 'explicit' | 'alias' | 'symbol';
}

export interface ExtractEntitiesOptions {
  explicitTickers?: string[];
  allowBareTickers?: boolean;
  domain?: string;
}

export interface IngestGraphInput {
  userText: string;
  explicitTickers?: string[];
  domain?: string;
  sourceTitle?: string;
  nowIso?: string;
  forceUnmute?: boolean;
  pinExtracted?: boolean;
}

export interface IngestGraphResult {
  graph: KnowledgeGraphState;
  changed: boolean;
  extracted: ExtractedKnowledgeEntity[];
}

export type KnowledgeGraphCommandAction = 'PIN_ADD' | 'UNTRACK' | 'LIST_GRAPH';

export interface KnowledgeGraphCommand {
  action: KnowledgeGraphCommandAction;
  rawTargets: string[];
  normalizedText: string;
}

export interface KnowledgeGraphSliceOptions {
  userText?: string;
  personaMode?: string;
  expertDomain?: string;
  intentMode?: string;
  maxChars?: number;
}

export interface NewsGraphRelevanceResult {
  score: number;
  matchedLabels: string[];
}

export const MAX_GRAPH_NODES = 60;
export const MAX_GRAPH_EDGES = 120;
export const MAX_GRAPH_JSON_CHARS = 12_000;

interface EntityCatalogEntry {
  id: string;
  label: string;
  type: KnowledgeNodeType;
  symbol?: string;
  /** Safe multi-word or distinctive aliases matched case-insensitively on accent-folded text */
  aliases: string[];
  /** Case-sensitive uppercase symbol tokens (require financial context if ambiguous) */
  symbolTokens?: string[];
  /** True when the short ticker collides with ordinary words or teencode */
  ambiguousSymbol?: boolean;
  /** Optional regex for special syntax like C++ */
  customRegex?: RegExp;
}

interface PriorRelationSpec {
  sourceId: string;
  targetId: string;
  relation: KnowledgeRelationType;
  baseStrength: number;
}

// =============================================================================
// 1. CHUẨN HÓA TIẾNG VIỆT & RÀO CHẮN CHỐNG NHIỄU
// =============================================================================

export function normalizeVietnameseText(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyId(input: string): string {
  return normalizeVietnameseText(input)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const STOP_OR_PING_REGEX =
  /^(ok+|oke+|okay|uk|uhm+|ừ+|ờ+|vâng|dạ|rồi|xong|xong rồi|ok xong rồi|sybau|cook|cút|pp|bye+|bai+|ngủ ngon|ngu ngon|chào|hello|helo|hi+|hí+|yo+|ê+|alo|hú|ơi|thanks?|cảm ơn|cam on|tks|ty|kk+|haha+|hihi+|lmao|vl|bt|k|ko|khong|không|t|m|:\)|:3|<3|\.\.\.|!+|\?+)$/i;

const FINANCIAL_CONTEXT_REGEX =
  /\b(gia|co phieu|ma|chung khoan|p\/e|p\/b|roe|roa|eps|bieu do|chart|mua|ban|theo doi|bo theo doi|ngung theo doi|ghim|track|untrack|watch|watchlist|crypto|coin|bctc|bao cao tai chinh|ticker|vn-index|vnindex|hose|hnx|dau tu|thi truong|tang|giam|lai suat|fed|ty gia|vang|sjc|etf|dca|danh muc|phan tich|ky thuat|rsi|ma20|ma50|dinh gia|cap nhat|quet|tin tuc|tin|co tuc|von hoa|thanh khoan|margin|nasdaq|nyse|sp500|s&p)\b/i;

const TECH_AI_CONTEXT_REGEX =
  /\b(chip|llm|gpt|gemini|claude|agent|model|mo hinh|rag|gpu|cuda|nvidia|nvda|openai|anthropic|cong nghe|tri tue nhan tao|hoc may|machine learning|deep learning|training|inference|prompt|api|code|dev|software|startup|automation|ban dan|semiconductor|blackwell|fpt)\b/i;

const CASUAL_NOISE_PATTERNS = [
  /^(nay|hom nay|gio|bay gio)?\s*(t|tao|minh|em|anh|tui)\s+(met|buon|chan|doi|buon ngu|luoi|stress|cang)/i,
  /^(met qua|chan qua|buon qua|doi qua|ngu thoi|di ngu|ngu ngon|chao buoi sang|chao buoi toi)/i,
];

export function isNoiseOrCasualShortText(rawText: string): boolean {
  const trimmed = (rawText || '').trim();
  if (!trimmed || trimmed.length < 2) return true;
  if (isCasualEmotionalChitChat(trimmed)) return true;
  if (STOP_OR_PING_REGEX.test(trimmed)) return true;

  const norm = normalizeVietnameseText(trimmed);
  if (!norm || STOP_OR_PING_REGEX.test(norm)) return true;

  // Check if short casual/teencode chatter with zero finance/tech/stem cues
  if (norm.length <= 72 && CASUAL_NOISE_PATTERNS.some((re) => re.test(norm))) {
    const hasHardSignal =
      FINANCIAL_CONTEXT_REGEX.test(norm) ||
      /\b(python|typescript|javascript|react|expo|rust|docker|vercel|giai tich|tich phan|ma tran|luong tu|h2so4|dna|crispr|bitcoin|nvidia|fed|vnindex)\b/i.test(
        norm
      );
    if (!hasHardSignal) return true;
  }

  return false;
}

// =============================================================================
// 2. TỪ ĐIỂN THỰC THỂ 4 NHÓM (ENTITY_CATALOG) & QUAN HỆ NỀN (SEMANTIC_PRIOR_RELATIONS)
// =============================================================================

const ENTITY_CATALOG: EntityCatalogEntry[] = [
  // --- NHÓM 1: TICKER (VN Stocks, US Stocks & Indices, Crypto & Commodities) ---
  { id: 'ticker:FPT', label: 'FPT', type: 'TICKER', symbol: 'FPT', aliases: ['tap doan fpt', 'fpt corp', 'fpt retail'], symbolTokens: ['FPT'], ambiguousSymbol: false },
  { id: 'ticker:VCB', label: 'VCB', type: 'TICKER', symbol: 'VCB', aliases: ['vietcombank'], symbolTokens: ['VCB'], ambiguousSymbol: false },
  { id: 'ticker:HPG', label: 'HPG', type: 'TICKER', symbol: 'HPG', aliases: ['hoa phat', 'tap doan hoa phat'], symbolTokens: ['HPG'], ambiguousSymbol: false },
  { id: 'ticker:MWG', label: 'MWG', type: 'TICKER', symbol: 'MWG', aliases: ['the gioi di dong', 'bach hoa xanh'], symbolTokens: ['MWG'], ambiguousSymbol: false },
  { id: 'ticker:TCB', label: 'TCB', type: 'TICKER', symbol: 'TCB', aliases: ['techcombank'], symbolTokens: ['TCB'], ambiguousSymbol: false },
  { id: 'ticker:MBB', label: 'MBB', type: 'TICKER', symbol: 'MBB', aliases: ['mbbank', 'ngan hang quan doi'], symbolTokens: ['MBB'], ambiguousSymbol: false },
  { id: 'ticker:SSI', label: 'SSI', type: 'TICKER', symbol: 'SSI', aliases: ['chung khoan ssi'], symbolTokens: ['SSI'], ambiguousSymbol: true },
  { id: 'ticker:VNM', label: 'VNM', type: 'TICKER', symbol: 'VNM', aliases: ['vinamilk'], symbolTokens: ['VNM'], ambiguousSymbol: true },
  { id: 'ticker:VHM', label: 'VHM', type: 'TICKER', symbol: 'VHM', aliases: ['vinhomes'], symbolTokens: ['VHM'], ambiguousSymbol: true },
  { id: 'ticker:VIC', label: 'VIC', type: 'TICKER', symbol: 'VIC', aliases: ['vingroup'], symbolTokens: ['VIC'], ambiguousSymbol: true },
  { id: 'ticker:ACB', label: 'ACB', type: 'TICKER', symbol: 'ACB', aliases: ['ngan hang acb', 'ngan hang a chau'], symbolTokens: ['ACB'], ambiguousSymbol: true },
  { id: 'ticker:STB', label: 'STB', type: 'TICKER', symbol: 'STB', aliases: ['sacombank'], symbolTokens: ['STB'], ambiguousSymbol: true },
  { id: 'ticker:DGC', label: 'DGC', type: 'TICKER', symbol: 'DGC', aliases: ['hoa chat duc giang'], symbolTokens: ['DGC'], ambiguousSymbol: true },
  { id: 'ticker:PNJ', label: 'PNJ', type: 'TICKER', symbol: 'PNJ', aliases: ['vang bac da quy phu nhuan'], symbolTokens: ['PNJ'], ambiguousSymbol: true },
  { id: 'ticker:CTR', label: 'CTR', type: 'TICKER', symbol: 'CTR', aliases: ['viettel construction'], symbolTokens: ['CTR'], ambiguousSymbol: true },
  { id: 'ticker:VGI', label: 'VGI', type: 'TICKER', symbol: 'VGI', aliases: ['viettel global'], symbolTokens: ['VGI'], ambiguousSymbol: true },
  { id: 'ticker:BID', label: 'BID', type: 'TICKER', symbol: 'BID', aliases: ['bidv'], symbolTokens: ['BID'], ambiguousSymbol: true },
  { id: 'ticker:CTG', label: 'CTG', type: 'TICKER', symbol: 'CTG', aliases: ['vietinbank'], symbolTokens: ['CTG'], ambiguousSymbol: true },
  { id: 'ticker:MSN', label: 'MSN', type: 'TICKER', symbol: 'MSN', aliases: ['masan', 'tap doan masan'], symbolTokens: ['MSN'], ambiguousSymbol: true },
  { id: 'ticker:GAS', label: 'GAS', type: 'TICKER', symbol: 'GAS', aliases: ['pv gas', 'pvgas', 'tong cong ty khi'], symbolTokens: ['GAS'], ambiguousSymbol: true },
  { id: 'ticker:VNINDEX', label: 'VN-Index', type: 'TICKER', symbol: 'VNINDEX', aliases: ['vn-index', 'vnindex', 'vn index'], symbolTokens: ['VNINDEX'], ambiguousSymbol: false },

  // US Stocks & Indices
  { id: 'ticker:NVDA', label: 'NVDA', type: 'TICKER', symbol: 'NVDA', aliases: ['nvidia'], symbolTokens: ['NVDA'], ambiguousSymbol: false },
  { id: 'ticker:AAPL', label: 'AAPL', type: 'TICKER', symbol: 'AAPL', aliases: ['apple'], symbolTokens: ['AAPL'], ambiguousSymbol: false },
  { id: 'ticker:MSFT', label: 'MSFT', type: 'TICKER', symbol: 'MSFT', aliases: ['microsoft'], symbolTokens: ['MSFT'], ambiguousSymbol: false },
  { id: 'ticker:AMD', label: 'AMD', type: 'TICKER', symbol: 'AMD', aliases: ['advanced micro devices'], symbolTokens: ['AMD'], ambiguousSymbol: true },
  { id: 'ticker:TSLA', label: 'TSLA', type: 'TICKER', symbol: 'TSLA', aliases: ['tesla'], symbolTokens: ['TSLA'], ambiguousSymbol: false },
  { id: 'ticker:GOOGL', label: 'GOOGL', type: 'TICKER', symbol: 'GOOGL', aliases: ['alphabet', 'co phieu google'], symbolTokens: ['GOOGL', 'GOOG'], ambiguousSymbol: false },
  { id: 'ticker:META', label: 'META', type: 'TICKER', symbol: 'META', aliases: ['meta platforms'], symbolTokens: ['META'], ambiguousSymbol: true },
  { id: 'ticker:AMZN', label: 'AMZN', type: 'TICKER', symbol: 'AMZN', aliases: ['amazon'], symbolTokens: ['AMZN'], ambiguousSymbol: false },
  { id: 'ticker:TSM', label: 'TSM', type: 'TICKER', symbol: 'TSM', aliases: ['tsmc'], symbolTokens: ['TSM'], ambiguousSymbol: true },
  { id: 'ticker:INTC', label: 'INTC', type: 'TICKER', symbol: 'INTC', aliases: ['intel'], symbolTokens: ['INTC'], ambiguousSymbol: true },
  { id: 'ticker:SPY', label: 'SPY', type: 'TICKER', symbol: 'SPY', aliases: ['spdr s&p 500'], symbolTokens: ['SPY'], ambiguousSymbol: true },
  { id: 'ticker:QQQ', label: 'QQQ', type: 'TICKER', symbol: 'QQQ', aliases: ['invesco qqq', 'nasdaq 100'], symbolTokens: ['QQQ'], ambiguousSymbol: true },
  { id: 'ticker:SP500', label: 'S&P 500', type: 'TICKER', symbol: 'SP500', aliases: ['s&p 500', 's&p500', 'sp500'], symbolTokens: ['SP500'], ambiguousSymbol: false },

  // Crypto & Commodities
  { id: 'ticker:BTC', label: 'BTC', type: 'TICKER', symbol: 'BTC', aliases: ['bitcoin'], symbolTokens: ['BTC'], ambiguousSymbol: false },
  { id: 'ticker:ETH', label: 'ETH', type: 'TICKER', symbol: 'ETH', aliases: ['ethereum'], symbolTokens: ['ETH'], ambiguousSymbol: true },
  { id: 'ticker:SOL', label: 'SOL', type: 'TICKER', symbol: 'SOL', aliases: ['solana'], symbolTokens: ['SOL'], ambiguousSymbol: true },
  { id: 'ticker:BNB', label: 'BNB', type: 'TICKER', symbol: 'BNB', aliases: ['binance coin'], symbolTokens: ['BNB'], ambiguousSymbol: true },
  { id: 'ticker:XAU', label: 'Vàng / XAU', type: 'TICKER', symbol: 'XAU', aliases: ['vang sjc', 'xauusd', 'xau/usd', 'gia vang', 'vang the gioi', 'vang 9999'], symbolTokens: ['XAU'], ambiguousSymbol: true },

  // --- NHÓM 2: MACRO_ECONOMY ---
  {
    id: 'macro:fed-rates',
    label: 'Lãi suất Fed',
    type: 'MACRO_ECONOMY',
    aliases: ['lai suat fed', 'lai suat my', 'fomc', 'cuc du tru lien bang', 'fed'],
  },
  {
    id: 'macro:usd-vnd',
    label: 'Tỷ giá USD/VND',
    type: 'MACRO_ECONOMY',
    symbol: 'USD/VND',
    aliases: ['usd/vnd', 'ty gia usd', 'ty gia', 'dxy', 'dong do la my'],
  },
  {
    id: 'macro:inflation',
    label: 'Lạm phát',
    type: 'MACRO_ECONOMY',
    aliases: ['lam phat', 'cpi', 'pce', 'chi so gia tieu dung'],
  },
  {
    id: 'macro:monetary-policy',
    label: 'Chính sách tiền tệ',
    type: 'MACRO_ECONOMY',
    aliases: ['chinh sach tien te', 'sbv', 'ngan hang nha nuoc', 'tin dung', 'lai suat dieu hanh', 'nhnn'],
  },
  {
    id: 'macro:vn-stock-market',
    label: 'Chứng khoán VN',
    type: 'MACRO_ECONOMY',
    aliases: ['chung khoan vn', 'thi truong chung khoan', 'hose', 'vn-index', 'vnindex', 'san hose'],
  },
  {
    id: 'macro:gold-price',
    label: 'Giá vàng',
    type: 'MACRO_ECONOMY',
    aliases: ['gia vang', 'vang sjc', 'vang the gioi', 'vang mieng'],
  },
  {
    id: 'macro:etf-funds',
    label: 'ETF & Quỹ mở',
    type: 'MACRO_ECONOMY',
    aliases: ['etf', 'quy mo', 'chung chi quy', 'dca'],
  },
  {
    id: 'macro:real-estate',
    label: 'Bất động sản',
    type: 'MACRO_ECONOMY',
    aliases: ['bat dong san', 'bds', 'nha dat'],
  },
  {
    id: 'macro:financial-statements',
    label: 'Báo cáo Tài chính',
    type: 'MACRO_ECONOMY',
    aliases: ['bao cao tai chinh', 'bctc', 'dupont', 'dcf', 'bang can doi ke toan'],
  },

  // --- NHÓM 3: TECH_DOMAIN ---
  {
    id: 'tech:ai-llm',
    label: 'AI / LLM',
    type: 'TECH_DOMAIN',
    aliases: [
      'ai / llm',
      'ai/llm',
      'llm',
      'gpt',
      'gemini',
      'claude',
      'transformer',
      'ai agent',
      'rag',
      'fine-tune',
      'finetune',
      'tri tue nhan tao',
      'mo hinh ngon ngu',
    ],
  },
  {
    id: 'tech:semiconductors',
    label: 'Chip AI / Bán dẫn',
    type: 'TECH_DOMAIN',
    aliases: ['chip ai', 'ban dan', 'semiconductor', 'semiconductors', 'gpu', 'cuda', 'tsmc', 'blackwell'],
  },
  {
    id: 'tech:react-native-expo',
    label: 'React Native / Expo',
    type: 'TECH_DOMAIN',
    aliases: ['react native', 'expo', 'wkwebview', 'nativewind'],
  },
  {
    id: 'tech:typescript-js',
    label: 'TypeScript / JS',
    type: 'TECH_DOMAIN',
    aliases: ['typescript', 'javascript', 'node.js', 'nodejs'],
  },
  {
    id: 'tech:python',
    label: 'Python',
    type: 'TECH_DOMAIN',
    aliases: ['python', 'pytorch', 'pyodide'],
  },
  {
    id: 'tech:cpp',
    label: 'C / C++',
    type: 'TECH_DOMAIN',
    aliases: ['con tro', 'stl', 'cpp', 'c / c++'],
    customRegex: /(?:^|[\s,(/])c\+\+(?:$|[\s,)./!?])/i,
  },
  {
    id: 'tech:rust',
    label: 'Rust',
    type: 'TECH_DOMAIN',
    aliases: ['rust', 'cargo'],
  },
  {
    id: 'tech:cloud-devops',
    label: 'Cloud & DevOps',
    type: 'TECH_DOMAIN',
    aliases: ['vercel', 'docker', 'kubernetes', 'supabase', 'edge function', 'devops', 'cloud'],
  },
  {
    id: 'tech:cybersecurity',
    label: 'An ninh mạng',
    type: 'TECH_DOMAIN',
    aliases: ['cybersecurity', 'an ninh mang', 'ssrf', 'ma hoa', 'aes-gcm', 'bao mat mang'],
  },

  // --- NHÓM 4: SCIENCE_STEM ---
  {
    id: 'stem:calculus',
    label: 'Giải tích',
    type: 'SCIENCE_STEM',
    aliases: ['giai tich', 'tich phan', 'chuoi so', 'vi phan', 'dao ham'],
  },
  {
    id: 'stem:linear-algebra',
    label: 'Đại số tuyến tính',
    type: 'SCIENCE_STEM',
    aliases: ['dai so tuyen tinh', 'ma tran', 'eigenvalue', 'tri rieng', 'khong gian vector'],
  },
  {
    id: 'stem:probability-stats',
    label: 'Xác suất thống kê',
    type: 'SCIENCE_STEM',
    aliases: ['xac suat thong ke', 'xac suat', 'thong ke', 'phan phoi chuan', 'bayes'],
  },
  {
    id: 'stem:quantum-physics',
    label: 'Vật lý lượng tử',
    type: 'SCIENCE_STEM',
    aliases: ['vat ly luong tu', 'luong tu', 'planck', 'schrodinger', 'hieu ung quang dien'],
  },
  {
    id: 'stem:mechanics-electronics',
    label: 'Cơ học & Điện tử',
    type: 'SCIENCE_STEM',
    aliases: ['mach rlc', 'dinh luat ohm', 'mosfet', 'vi dieu khien', 'co hoc', 'dien tu'],
  },
  {
    id: 'stem:chemistry',
    label: 'Hóa học',
    type: 'SCIENCE_STEM',
    aliases: ['hoa hoc', 'h2so4', 'phan ung hoa hoc', 'hoa huu co', 'pubchem', 'khoi luong mol'],
  },
  {
    id: 'stem:biology-biomed',
    label: 'Sinh học / Y sinh',
    type: 'SCIENCE_STEM',
    aliases: ['sinh hoc', 'y sinh', 'dna', 'crispr', 'protein', 'pubmed'],
  },
];

const CATALOG_BY_ID = new Map<string, EntityCatalogEntry>();
const CATALOG_BY_SYMBOL = new Map<string, EntityCatalogEntry>();
for (const entry of ENTITY_CATALOG) {
  CATALOG_BY_ID.set(entry.id, entry);
  if (entry.symbol) {
    CATALOG_BY_SYMBOL.set(entry.symbol.toUpperCase(), entry);
  }
  if (entry.symbolTokens) {
    for (const sym of entry.symbolTokens) {
      CATALOG_BY_SYMBOL.set(sym.toUpperCase(), entry);
    }
  }
}

export const SEMANTIC_PRIOR_RELATIONS: PriorRelationSpec[] = [
  { sourceId: 'ticker:NVDA', targetId: 'tech:semiconductors', relation: 'SECTOR_OF', baseStrength: 5 },
  { sourceId: 'ticker:NVDA', targetId: 'tech:ai-llm', relation: 'RELATED_TO', baseStrength: 4 },
  { sourceId: 'ticker:AMD', targetId: 'tech:semiconductors', relation: 'SECTOR_OF', baseStrength: 5 },
  { sourceId: 'ticker:TSM', targetId: 'tech:semiconductors', relation: 'SECTOR_OF', baseStrength: 5 },
  { sourceId: 'ticker:FPT', targetId: 'tech:ai-llm', relation: 'SECTOR_OF', baseStrength: 4 },
  { sourceId: 'ticker:FPT', targetId: 'macro:vn-stock-market', relation: 'RELATED_TO', baseStrength: 4 },
  { sourceId: 'ticker:VCB', targetId: 'macro:monetary-policy', relation: 'AFFECTED_BY', baseStrength: 4 },
  { sourceId: 'ticker:TCB', targetId: 'macro:monetary-policy', relation: 'AFFECTED_BY', baseStrength: 4 },
  { sourceId: 'ticker:MBB', targetId: 'macro:monetary-policy', relation: 'AFFECTED_BY', baseStrength: 4 },
  { sourceId: 'ticker:BTC', targetId: 'macro:fed-rates', relation: 'AFFECTED_BY', baseStrength: 4 },
  { sourceId: 'ticker:ETH', targetId: 'macro:fed-rates', relation: 'AFFECTED_BY', baseStrength: 4 },
  { sourceId: 'ticker:XAU', targetId: 'macro:usd-vnd', relation: 'AFFECTED_BY', baseStrength: 4 },
  { sourceId: 'ticker:XAU', targetId: 'macro:inflation', relation: 'AFFECTED_BY', baseStrength: 4 },
  { sourceId: 'macro:fed-rates', targetId: 'macro:inflation', relation: 'AFFECTED_BY', baseStrength: 5 },
  { sourceId: 'macro:usd-vnd', targetId: 'macro:fed-rates', relation: 'AFFECTED_BY', baseStrength: 5 },
];

// =============================================================================
// 3. KHỞI TẠO & CHUẨN HÓA ĐỒ THỊ (createEmptyKnowledgeGraph / normalizeKnowledgeGraph)
// =============================================================================

export function createEmptyKnowledgeGraph(nowIso: string = new Date().toISOString()): KnowledgeGraphState {
  return {
    schemaVersion: 1,
    nodes: [],
    edges: [],
    updatedAt: nowIso,
  };
}

export function createStarterKnowledgeGraph(nowIso: string = new Date().toISOString()): KnowledgeGraphState {
  const starterIds = ['ticker:FPT', 'ticker:NVDA', 'ticker:BTC', 'macro:fed-rates', 'tech:ai-llm'];
  let graph = createEmptyKnowledgeGraph(nowIso);
  for (const id of starterIds) {
    const entry = CATALOG_BY_ID.get(id);
    if (!entry) continue;
    graph.nodes.push({
      id: entry.id,
      label: entry.label,
      type: entry.type,
      ...(entry.symbol ? { symbol: entry.symbol } : {}),
      mentions: 1,
      weight: 88,
      pinned: true,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      lastContext: 'Bộ mẫu khởi đầu',
    });
  }
  graph = wireSemanticPriorEdges(graph, starterIds, nowIso, true);
  return pruneKnowledgeGraph(graph, nowIso);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function computeNodeWeight(
  mentions: number,
  lastSeenAt: string,
  pinned: boolean,
  nowIso: string = new Date().toISOString()
): number {
  const nowMs = Date.parse(nowIso) || Date.now();
  const seenMs = Date.parse(lastSeenAt) || nowMs;
  const ageDays = Math.max(0, (nowMs - seenMs) / (24 * 60 * 60 * 1000));

  // Base score from mentions (saturating curve)
  const mentionScore = mentions <= 0 ? 18 : Math.min(72, 22 + Math.round(Math.log2(mentions + 1) * 18));
  // Mild recency decay: ~1.5 points per day inactive, capped at 35 points loss
  const decay = Math.min(35, Math.floor(ageDays * 1.5));
  let weight = clamp(mentionScore - decay, 5, 100);

  if (pinned) {
    weight = Math.max(85, Math.min(100, Math.max(weight + 15, 85 + Math.min(15, mentions * 2))));
  }
  return clamp(Math.round(weight), 1, 100);
}

// =============================================================================
// 4. BỘ TRÍCH XUẤT THỰC THỂ XÁC ĐỊNH CÓ RÀO CHẮN CHỐNG NHIỄU
// =============================================================================

function matchesAliasPhrase(normalizedText: string, alias: string): boolean {
  if (!alias || !normalizedText) return false;
  const escaped = escapeRegExp(alias);
  // Use non-alphanumeric boundary so Vietnamese accent-folded words & slashes (usd/vnd, s&p 500) match cleanly
  const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
  return regex.test(normalizedText);
}

function matchesTickerSymbol(
  rawText: string,
  normalizedText: string,
  symbol: string,
  ambiguous: boolean,
  hasFinancialContext: boolean,
  allowBareTickers: boolean
): boolean {
  const esc = escapeRegExp(symbol);
  // (a1) Cashtag $FPT or $NVDA always counts
  const cashtagRegex = new RegExp(`\\$${esc}(?:$|[^A-Za-z0-9])`, 'i');
  if (cashtagRegex.test(rawText)) return true;

  // (a2) Standalone uppercase symbol (case-sensitive on original text)
  const upperStandaloneRegex = new RegExp(`(?:^|[^A-Za-z0-9_])${esc}(?:$|[^A-Za-z0-9_])`);
  const hasUpperStandalone = upperStandaloneRegex.test(rawText);

  if (allowBareTickers) {
    const anyCaseRegex = new RegExp(`(?:^|[^a-z0-9])${esc.toLowerCase()}(?:$|[^a-z0-9])`, 'i');
    return hasUpperStandalone || anyCaseRegex.test(normalizedText);
  }

  if (ambiguous) {
    // Ambiguous 2-4 letter ticker MUST be uppercase standalone AND paired with financial context
    return hasUpperStandalone && hasFinancialContext;
  }

  // Distinct ticker (FPT, NVDA, VCB, HPG, BTC, AAPL, TSLA...):
  // Match uppercase standalone (e.g. "FPT", "NVDA") OR lowercase when financial context is present
  if (hasUpperStandalone) return true;
  if (hasFinancialContext) {
    const lowerWordRegex = new RegExp(`(?:^|[^a-z0-9])${esc.toLowerCase()}(?:$|[^a-z0-9])`, 'i');
    return lowerWordRegex.test(normalizedText);
  }
  return false;
}

export function extractKnowledgeEntities(
  text: string,
  options: ExtractEntitiesOptions = {}
): ExtractedKnowledgeEntity[] {
  const results: ExtractedKnowledgeEntity[] = [];
  const seenIds = new Set<string>();

  const pushEntity = (entity: ExtractedKnowledgeEntity) => {
    if (seenIds.has(entity.id)) return;
    seenIds.add(entity.id);
    results.push(entity);
  };

  // 1. Metadata có cấu trúc (explicitTickers từ Market Ticker / Chart Card / Financial Analyzer)
  if (Array.isArray(options.explicitTickers)) {
    for (const rawSym of options.explicitTickers) {
      if (!rawSym || typeof rawSym !== 'string') continue;
      const cleanSym = rawSym.trim().toUpperCase().replace(/^\$/, '').replace(/\.VN$/, '').replace(/^\^/, '');
      if (!cleanSym) continue;
      const catalogHit = CATALOG_BY_SYMBOL.get(cleanSym);
      if (catalogHit) {
        pushEntity({
          id: catalogHit.id,
          label: catalogHit.label,
          type: catalogHit.type,
          symbol: catalogHit.symbol,
          matchedBy: 'explicit',
        });
      } else if (/^[A-Z]{2,6}$/.test(cleanSym)) {
        pushEntity({
          id: `ticker:${cleanSym}`,
          label: cleanSym,
          type: 'TICKER',
          symbol: cleanSym,
          matchedBy: 'explicit',
        });
      }
    }
  }

  const rawText = (text || '').trim();
  if (!rawText) return results;

  // Rào chắn chống nhiễu xã giao / teencode / STOP_SIGNAL / PING
  if (!options.allowBareTickers && isNoiseOrCasualShortText(rawText)) {
    return results;
  }

  const normalized = normalizeVietnameseText(rawText);
  const hasFinancialContext =
    Boolean(options.allowBareTickers) ||
    options.domain === 'FINANCE_QUANT' ||
    FINANCIAL_CONTEXT_REGEX.test(normalized);

  // Check special case: Giải tích 1/2/3 specifically
  const calcNumberMatch = normalized.match(/\bgiai tich\s*([1-3])\b/i);
  if (calcNumberMatch) {
    const num = calcNumberMatch[1];
    pushEntity({
      id: `stem:giai-tich-${num}`,
      label: `Giải tích ${num}`,
      type: 'SCIENCE_STEM',
      matchedBy: 'alias',
    });
  }

  for (const entry of ENTITY_CATALOG) {
    if (seenIds.has(entry.id)) continue;

    // Avoid duplicate generic stem:calculus if specific stem:giai-tich-1/2/3 already extracted
    if (entry.id === 'stem:calculus' && calcNumberMatch) {
      continue;
    }

    // Check customRegex first (e.g. C++)
    if (entry.customRegex && entry.customRegex.test(rawText)) {
      pushEntity({
        id: entry.id,
        label: entry.label,
        type: entry.type,
        symbol: entry.symbol,
        matchedBy: 'alias',
      });
      continue;
    }

    // Check aliases
    let matchedAlias = false;
    for (const alias of entry.aliases) {
      // Extra guard for short 'fed' or 'mol' or 'rag' or 'rust' or 'cpi' or 'pce'
      if (alias === 'fed') {
        if (matchesAliasPhrase(normalized, 'fed')) {
          matchedAlias = true;
          break;
        }
        continue;
      }
      if (matchesAliasPhrase(normalized, alias)) {
        matchedAlias = true;
        break;
      }
    }

    if (matchedAlias) {
      pushEntity({
        id: entry.id,
        label: entry.label,
        type: entry.type,
        symbol: entry.symbol,
        matchedBy: 'alias',
      });
      continue;
    }

    // Special guard for standalone uppercase "AI" -> tech:ai-llm ONLY when paired with tech/AI context
    if (entry.id === 'tech:ai-llm') {
      const hasUpperAI = /(?:^|[^A-Za-z0-9_])AI(?:$|[^A-Za-z0-9_])/.test(rawText);
      if (hasUpperAI && TECH_AI_CONTEXT_REGEX.test(normalized)) {
        pushEntity({
          id: entry.id,
          label: entry.label,
          type: entry.type,
          matchedBy: 'alias',
        });
        continue;
      }
    }

    // Check TICKER symbols with Vietnamese trap & collision guard
    if (entry.type === 'TICKER' && Array.isArray(entry.symbolTokens)) {
      let matchedSymbol = false;
      for (const symToken of entry.symbolTokens) {
        if (
          matchesTickerSymbol(
            rawText,
            normalized,
            symToken,
            Boolean(entry.ambiguousSymbol),
            hasFinancialContext,
            Boolean(options.allowBareTickers)
          )
        ) {
          matchedSymbol = true;
          break;
        }
      }
      if (matchedSymbol) {
        pushEntity({
          id: entry.id,
          label: entry.label,
          type: entry.type,
          symbol: entry.symbol,
          matchedBy: 'symbol',
        });
      }
    }
  }

  return results;
}

// =============================================================================
// 5. CẬP NHẬT ĐỒ THỊ, NỐI CẠNH & CẮT TỈA TỰ ĐỘNG (ingestInteractionToGraph / pruneKnowledgeGraph)
// =============================================================================

function makeEdgeId(sourceId: string, relation: KnowledgeRelationType, targetId: string): string {
  return `${sourceId}__${relation}__${targetId}`;
}

function upsertEdge(
  edges: KnowledgeEdge[],
  sourceId: string,
  targetId: string,
  relation: KnowledgeRelationType,
  deltaStrength: number,
  nowIso: string
): void {
  if (!sourceId || !targetId || sourceId === targetId) return;
  // Canonical ordering for symmetric relations (CO_MENTIONED)
  let s = sourceId;
  let t = targetId;
  if (relation === 'CO_MENTIONED' && s > t) {
    s = targetId;
    t = sourceId;
  }
  const id = makeEdgeId(s, relation, t);
  const existing = edges.find((e) => e.id === id);
  if (existing) {
    existing.strength = clamp(existing.strength + deltaStrength, 1, 10);
    existing.updatedAt = nowIso;
  } else {
    edges.push({
      id,
      sourceId: s,
      targetId: t,
      relation,
      strength: clamp(deltaStrength, 1, 10),
      updatedAt: nowIso,
    });
  }
}

function wireSemanticPriorEdges(
  graph: KnowledgeGraphState,
  activeEntityIds: string[],
  nowIso: string,
  materializeTargetIfMissing: boolean = true
): KnowledgeGraphState {
  const nodes = graph.nodes.map((n) => ({ ...n }));
  const edges = graph.edges.map((e) => ({ ...e }));
  const nodeMap = new Map<string, KnowledgeNode>(nodes.map((n) => [n.id, n]));
  const activeSet = new Set(activeEntityIds);

  for (const prior of SEMANTIC_PRIOR_RELATIONS) {
    const srcNode = nodeMap.get(prior.sourceId);
    const tgtNode = nodeMap.get(prior.targetId);

    const srcActive = Boolean(srcNode && !srcNode.muted);
    const tgtActive = Boolean(tgtNode && !tgtNode.muted);

    if (srcActive && tgtActive) {
      upsertEdge(edges, prior.sourceId, prior.targetId, prior.relation, 1, nowIso);
      const edge = edges.find((e) => e.id === makeEdgeId(prior.sourceId, prior.relation, prior.targetId));
      if (edge && edge.strength < prior.baseStrength) {
        edge.strength = prior.baseStrength;
      }
      continue;
    }

    // If source was just mentioned/pinned and target doesn't exist yet (and is not muted), seed the prior target
    if (materializeTargetIfMissing && srcActive && activeSet.has(prior.sourceId) && !tgtNode) {
      const targetEntry = CATALOG_BY_ID.get(prior.targetId);
      if (targetEntry) {
        const seeded: KnowledgeNode = {
          id: targetEntry.id,
          label: targetEntry.label,
          type: targetEntry.type,
          ...(targetEntry.symbol ? { symbol: targetEntry.symbol } : {}),
          mentions: 0,
          weight: computeNodeWeight(0, nowIso, false, nowIso),
          pinned: false,
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
          lastContext: `Liên kết từ ${srcNode!.label}`.slice(0, 70),
        };
        nodes.push(seeded);
        nodeMap.set(seeded.id, seeded);
        upsertEdge(edges, prior.sourceId, prior.targetId, prior.relation, prior.baseStrength, nowIso);
      }
    }
  }

  return {
    schemaVersion: 1,
    nodes,
    edges,
    updatedAt: nowIso,
  };
}

export function pruneKnowledgeGraph(
  graph: KnowledgeGraphState,
  nowIso: string = new Date().toISOString()
): KnowledgeGraphState {
  const safeNodes: KnowledgeNode[] = Array.isArray(graph?.nodes)
    ? graph.nodes
        .filter((n) => n && typeof n.id === 'string' && typeof n.label === 'string')
        .map((n) => {
          const pinned = Boolean(n.pinned) && !n.muted;
          const mentions = Math.max(0, Math.floor(Number(n.mentions) || 0));
          const lastSeenAt = typeof n.lastSeenAt === 'string' && n.lastSeenAt ? n.lastSeenAt : nowIso;
          const firstSeenAt = typeof n.firstSeenAt === 'string' && n.firstSeenAt ? n.firstSeenAt : lastSeenAt;
          return {
            id: n.id,
            label: n.label.slice(0, 48),
            type: n.type,
            ...(n.symbol ? { symbol: n.symbol.slice(0, 16) } : {}),
            mentions,
            weight: n.muted ? 1 : computeNodeWeight(mentions, lastSeenAt, pinned, nowIso),
            pinned,
            ...(n.muted ? { muted: true } : {}),
            firstSeenAt,
            lastSeenAt,
            ...(n.lastContext ? { lastContext: n.lastContext.slice(0, 70) } : {}),
          };
        })
    : [];

  // Deduplicate nodes by id
  const dedupMap = new Map<string, KnowledgeNode>();
  for (const n of safeNodes) {
    const existing = dedupMap.get(n.id);
    if (!existing) {
      dedupMap.set(n.id, n);
    } else {
      const mergedPinned = existing.pinned || n.pinned;
      const mergedMuted = mergedPinned ? false : Boolean(existing.muted || n.muted);
      const mergedMentions = Math.max(existing.mentions, n.mentions);
      const mergedLastSeen = existing.lastSeenAt >= n.lastSeenAt ? existing.lastSeenAt : n.lastSeenAt;
      dedupMap.set(n.id, {
        ...existing,
        ...n,
        mentions: mergedMentions,
        pinned: mergedPinned,
        ...(mergedMuted ? { muted: true } : { muted: undefined }),
        lastSeenAt: mergedLastSeen,
        weight: mergedMuted ? 1 : computeNodeWeight(mergedMentions, mergedLastSeen, mergedPinned, nowIso),
      });
    }
  }

  const allNodes = Array.from(dedupMap.values());
  const pinnedNodes = allNodes
    .filter((n) => n.pinned && !n.muted)
    .sort((a, b) => b.weight - a.weight || b.lastSeenAt.localeCompare(a.lastSeenAt));
  const mutedNodes = allNodes
    .filter((n) => n.muted)
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  const regularNodes = allNodes
    .filter((n) => !n.pinned && !n.muted)
    .sort((a, b) => b.weight - a.weight || b.mentions - a.mentions || b.lastSeenAt.localeCompare(a.lastSeenAt));

  // Always preserve 100% pinned nodes (up to MAX_GRAPH_NODES)
  let keptNodes: KnowledgeNode[] = pinnedNodes.slice(0, MAX_GRAPH_NODES);
  const remainingSlots = Math.max(0, MAX_GRAPH_NODES - keptNodes.length);

  // Reserve small space for muted tombstones (up to 10) while prioritizing active regular nodes
  const mutedCap = Math.min(mutedNodes.length, Math.min(10, Math.max(0, remainingSlots - Math.min(regularNodes.length, remainingSlots - Math.min(mutedNodes.length, 6)))));
  const regularCap = Math.max(0, remainingSlots - mutedCap);
  keptNodes = [
    ...keptNodes,
    ...regularNodes.slice(0, regularCap),
    ...mutedNodes.slice(0, mutedCap),
  ].slice(0, MAX_GRAPH_NODES);

  const activeNodeIds = new Set(keptNodes.filter((n) => !n.muted).map((n) => n.id));

  const edgeDedup = new Map<string, KnowledgeEdge>();
  if (Array.isArray(graph?.edges)) {
    for (const rawEdge of graph.edges) {
      if (!rawEdge || !rawEdge.sourceId || !rawEdge.targetId || !rawEdge.relation) continue;
      if (rawEdge.sourceId === rawEdge.targetId) continue;
      if (!activeNodeIds.has(rawEdge.sourceId) || !activeNodeIds.has(rawEdge.targetId)) continue;
      const edgeId = rawEdge.id || makeEdgeId(rawEdge.sourceId, rawEdge.relation, rawEdge.targetId);
      const cleanEdge: KnowledgeEdge = {
        id: edgeId,
        sourceId: rawEdge.sourceId,
        targetId: rawEdge.targetId,
        relation: rawEdge.relation,
        strength: clamp(Math.round(Number(rawEdge.strength) || 1), 1, 10),
        updatedAt: typeof rawEdge.updatedAt === 'string' && rawEdge.updatedAt ? rawEdge.updatedAt : nowIso,
      };
      const prev = edgeDedup.get(edgeId);
      if (!prev || cleanEdge.strength > prev.strength) {
        edgeDedup.set(edgeId, cleanEdge);
      }
    }
  }

  let keptEdges = Array.from(edgeDedup.values())
    .sort((a, b) => b.strength - a.strength || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_GRAPH_EDGES);

  let result: KnowledgeGraphState = {
    schemaVersion: 1,
    nodes: keptNodes,
    edges: keptEdges,
    updatedAt: graph?.updatedAt || nowIso,
  };

  // Enforce JSON payload budget <= 12000 chars without dropping pinned nodes
  let serializedLen = JSON.stringify(result).length;
  if (serializedLen > MAX_GRAPH_JSON_CHARS) {
    // Step 1: Trim lastContext on unpinned nodes
    result = {
      ...result,
      nodes: result.nodes.map((n) => (n.pinned ? n : { ...n, lastContext: undefined })),
    };
    serializedLen = JSON.stringify(result).length;
  }
  while (serializedLen > MAX_GRAPH_JSON_CHARS && result.edges.length > 20) {
    result = {
      ...result,
      edges: result.edges.slice(0, Math.max(20, Math.floor(result.edges.length * 0.75))),
    };
    serializedLen = JSON.stringify(result).length;
  }
  while (serializedLen > MAX_GRAPH_JSON_CHARS && result.nodes.some((n) => !n.pinned)) {
    const idxToDrop = [...result.nodes].reverse().findIndex((n) => !n.pinned);
    if (idxToDrop < 0) break;
    const realIdx = result.nodes.length - 1 - idxToDrop;
    const droppedId = result.nodes[realIdx].id;
    result = {
      ...result,
      nodes: result.nodes.filter((_, idx) => idx !== realIdx),
      edges: result.edges.filter((e) => e.sourceId !== droppedId && e.targetId !== droppedId),
    };
    serializedLen = JSON.stringify(result).length;
  }

  return result;
}

export function normalizeKnowledgeGraph(
  raw: unknown,
  nowIso: string = new Date().toISOString()
): KnowledgeGraphState {
  if (!raw || typeof raw !== 'object') {
    return createEmptyKnowledgeGraph(nowIso);
  }
  const obj = raw as Partial<KnowledgeGraphState>;
  return pruneKnowledgeGraph(
    {
      schemaVersion: 1,
      nodes: Array.isArray(obj.nodes) ? obj.nodes : [],
      edges: Array.isArray(obj.edges) ? obj.edges : [],
      updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : nowIso,
    },
    nowIso
  );
}

export function ingestInteractionToGraph(
  graph: KnowledgeGraphState | undefined | null,
  input: IngestGraphInput
): IngestGraphResult {
  const nowIso = input.nowIso || new Date().toISOString();
  const base = normalizeKnowledgeGraph(graph, nowIso);
  const rawText = (input.userText || '').trim();
  const hasExplicit = Array.isArray(input.explicitTickers) && input.explicitTickers.length > 0;

  if (!hasExplicit && isNoiseOrCasualShortText(rawText)) {
    return { graph: base, changed: false, extracted: [] };
  }

  const extracted = extractKnowledgeEntities(rawText, {
    explicitTickers: input.explicitTickers,
    domain: input.domain,
  });

  if (extracted.length === 0) {
    return { graph: base, changed: false, extracted: [] };
  }

  const nodes = base.nodes.map((n) => ({ ...n }));
  const edges = base.edges.map((e) => ({ ...e }));
  const nodeMap = new Map<string, KnowledgeNode>(nodes.map((n) => [n.id, n]));
  const contextSnippet = (input.sourceTitle || rawText).replace(/\s+/g, ' ').trim().slice(0, 70);

  const touchedIds: string[] = [];
  let changed = false;

  for (const ent of extracted) {
    const existing = nodeMap.get(ent.id);
    if (existing) {
      // Respect muted: true unless user explicitly unmutes ("theo dõi lại...")
      if (existing.muted && !input.forceUnmute) {
        continue;
      }
      existing.muted = undefined;
      existing.mentions = existing.mentions + 1;
      existing.lastSeenAt = nowIso;
      if (input.pinExtracted) {
        existing.pinned = true;
      }
      if (contextSnippet) {
        existing.lastContext = contextSnippet;
      }
      existing.weight = computeNodeWeight(existing.mentions, existing.lastSeenAt, existing.pinned, nowIso);
      touchedIds.push(existing.id);
      changed = true;
    } else {
      const pinned = Boolean(input.pinExtracted);
      const newNode: KnowledgeNode = {
        id: ent.id,
        label: ent.label,
        type: ent.type,
        ...(ent.symbol ? { symbol: ent.symbol } : {}),
        mentions: 1,
        weight: computeNodeWeight(1, nowIso, pinned, nowIso),
        pinned,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        ...(contextSnippet ? { lastContext: contextSnippet } : {}),
      };
      nodes.push(newNode);
      nodeMap.set(newNode.id, newNode);
      touchedIds.push(newNode.id);
      changed = true;
    }
  }

  if (!changed) {
    return { graph: base, changed: false, extracted };
  }

  // Create/strengthen CO_MENTIONED edges among entities extracted in the same turn
  for (let i = 0; i < touchedIds.length; i++) {
    for (let j = i + 1; j < touchedIds.length; j++) {
      upsertEdge(edges, touchedIds[i], touchedIds[j], 'CO_MENTIONED', 1, nowIso);
    }
  }

  let updated: KnowledgeGraphState = {
    schemaVersion: 1,
    nodes,
    edges,
    updatedAt: nowIso,
  };

  // Wire SEMANTIC_PRIOR_RELATIONS (connecting both existing pairs and 1-hop prior targets)
  updated = wireSemanticPriorEdges(updated, touchedIds, nowIso, true);
  updated = pruneKnowledgeGraph(updated, nowIso);

  return {
    graph: updated,
    changed: true,
    extracted,
  };
}

// =============================================================================
// 6. THAO TÁC THỦ CÔNG & LỆNH NGÔN NGỮ TỰ NHIÊN CỤC BỘ (0 TOKEN AI)
// =============================================================================

function splitRawTargets(rawTail: string): string[] {
  const cleaned = rawTail
    .replace(/^(?:các\s+|cac\s+)?(?:mã|ma|cổ phiếu|co phieu|chủ đề|chu de|môn|mon|tài sản|tai san)\s+/i, '')
    .replace(/(?:^|\s)(?:giúp\s+(?:mình|tôi|t|em)|nhé|nha|đi|nào|vào danh sách|vào đồ thị|lên báo cáo sáng)(?=\s|[?!.,]|$)/gi, ' ')
    .replace(/[?!.]+$/g, '')
    .trim();

  if (!cleaned) return [];
  return cleaned
    .split(/(?:\s*[,;/+&]\s*|\s+(?:và|va|với|voi|and)\s+)/i)
    .map((s) =>
      s
        .replace(/^(?:mã|ma|cổ phiếu|co phieu|chủ đề|chu de|môn|mon)\s+/i, '')
        .trim()
    )
    .filter((s) => s.length >= 2 && s.length <= 48);
}

export function parseKnowledgeGraphCommand(userText: string): KnowledgeGraphCommand | null {
  const raw = (userText || '').trim();
  if (!raw || raw.length > 180) return null;
  const norm = normalizeVietnameseText(raw);

  // 1. LIST_GRAPH — kiểm tra trước để không nhầm với PIN_ADD ("đang theo dõi...")
  const listPatterns = [
    /\b(toi|minh|t|em)\s+dang\s+theo\s+doi\s+(nhung|cac)?\s*(ma|chu de|gi|nao)/i,
    /\bdang\s+theo\s+doi\s+(nhung\s+)?(ma|chu de|gi|nao)\b/i,
    /\b(xem|hien thi|liet ke|mo)\s+(do thi tri thuc|knowledge graph|danh sach dang theo doi|watchlist)\b/i,
    /\bdo thi tri thuc\s+(cua\s+(toi|minh|t))?\b/i,
    /\bdanh sach\s+(ma|chu de)?\s*dang theo doi\b/i,
  ];
  if (listPatterns.some((re) => re.test(norm))) {
    return {
      action: 'LIST_GRAPH',
      rawTargets: [],
      normalizedText: norm,
    };
  }

  // 2. UNTRACK — "bỏ theo dõi BTC", "ngừng theo dõi bất động sản", "untrack NVDA"
  const untrackMatch = raw.match(
    /^(?:hãy\s+|hay\s+|giúp\s+(?:mình|tôi)\s+)?(?:bỏ\s+theo\s+dõi|bo\s+theo\s+doi|ngừng\s+theo\s+dõi|ngung\s+theo\s+doi|hủy\s+theo\s+dõi|huy\s+theo\s+doi|xóa\s+theo\s+dõi|xoa\s+theo\s+doi|bỏ\s+ghim|bo\s+ghim|untrack|unpin)\s+(.+)$/i
  );
  if (untrackMatch && untrackMatch[1]) {
    const targets = splitRawTargets(untrackMatch[1]);
    if (targets.length > 0) {
      return {
        action: 'UNTRACK',
        rawTargets: targets,
        normalizedText: norm,
      };
    }
  }

  // 3. PIN_ADD — "theo dõi mã FPT, NVDA", "ghim chủ đề lãi suất Fed", "track BTC và Chip AI"
  const pinAddMatch = raw.match(
    /^(?:hãy\s+|hay\s+|giúp\s+(?:mình|tôi)\s+)?(?:theo\s+dõi\s+lại|theo\s+doi\s+lai|theo\s+dõi|theo\s+doi|ghim\s+chủ\s+đề|ghim\s+chu\s+de|ghim\s+mã|ghim\s+ma|ghim|track|pin|watch)\s+(.+)$/i
  );
  if (pinAddMatch && pinAddMatch[1]) {
    // Reject questions like "theo dõi giá vàng ở đâu?"
    if (/\b(o dau|nhu the nao|la gi|tai sao|co nen)\b/i.test(norm)) {
      return null;
    }
    const targets = splitRawTargets(pinAddMatch[1]);
    if (targets.length > 0) {
      return {
        action: 'PIN_ADD',
        rawTargets: targets,
        normalizedText: norm,
      };
    }
  }

  return null;
}

export function inferNodeTypeFromLabel(label: string): KnowledgeNodeType {
  const trimmed = (label || '').trim();
  const norm = normalizeVietnameseText(trimmed);
  if (/^\$?[A-Z]{2,5}$/.test(trimmed)) return 'TICKER';
  if (/\b(lai suat|fed|lam phat|cpi|ty gia|usd|vang|etf|bat dong san|bctc|chung khoan|kinh te|vi mo)\b/i.test(norm)) {
    return 'MACRO_ECONOMY';
  }
  if (/\b(ai|llm|chip|ban dan|react|expo|typescript|javascript|python|c\+\+|rust|docker|vercel|cloud|devops|an ninh mang|code)\b/i.test(norm)) {
    return 'TECH_DOMAIN';
  }
  return 'SCIENCE_STEM';
}

export function addManualKnowledgeNode(
  graph: KnowledgeGraphState | undefined | null,
  rawLabel: string,
  preferredType?: KnowledgeNodeType | 'AUTO',
  pin: boolean = true,
  nowIso: string = new Date().toISOString()
): { graph: KnowledgeGraphState; node: KnowledgeNode | null } {
  const base = normalizeKnowledgeGraph(graph, nowIso);
  const trimmed = (rawLabel || '').trim();
  if (!trimmed || trimmed.length < 2) {
    return { graph: base, node: null };
  }

  // Try catalog extraction first (allowBareTickers = true)
  const extracted = extractKnowledgeEntities(trimmed, { allowBareTickers: true });
  const nodes = base.nodes.map((n) => ({ ...n }));
  const edges = base.edges.map((e) => ({ ...e }));

  let targetId: string;
  let targetLabel: string;
  let targetType: KnowledgeNodeType;
  let targetSymbol: string | undefined;

  if (extracted.length > 0) {
    const first = extracted[0];
    targetId = first.id;
    targetLabel = first.label;
    targetType = preferredType && preferredType !== 'AUTO' ? preferredType : first.type;
    targetSymbol = first.symbol;
  } else {
    targetType =
      preferredType && preferredType !== 'AUTO' ? preferredType : inferNodeTypeFromLabel(trimmed);
    if (targetType === 'TICKER') {
      const sym = trimmed.replace(/^\$/, '').toUpperCase().replace(/[^A-Z0-9/-]/g, '').slice(0, 12);
      targetSymbol = sym;
      targetId = `ticker:${sym}`;
      targetLabel = sym;
    } else {
      const prefix =
        targetType === 'MACRO_ECONOMY'
          ? 'macro'
          : targetType === 'TECH_DOMAIN'
          ? 'tech'
          : 'stem';
      targetId = `${prefix}:${slugifyId(trimmed)}`;
      targetLabel = trimmed.slice(0, 44);
    }
  }

  const existingIdx = nodes.findIndex((n) => n.id === targetId);
  let savedNode: KnowledgeNode;
  if (existingIdx >= 0) {
    const existing = nodes[existingIdx];
    savedNode = {
      ...existing,
      type: targetType,
      muted: undefined,
      pinned: pin ? true : existing.pinned,
      mentions: Math.max(1, existing.mentions + 1),
      lastSeenAt: nowIso,
      weight: computeNodeWeight(Math.max(1, existing.mentions + 1), nowIso, pin ? true : existing.pinned, nowIso),
    };
    nodes[existingIdx] = savedNode;
  } else {
    savedNode = {
      id: targetId,
      label: targetLabel,
      type: targetType,
      ...(targetSymbol ? { symbol: targetSymbol } : {}),
      mentions: 1,
      weight: computeNodeWeight(1, nowIso, pin, nowIso),
      pinned: pin,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      lastContext: 'Thêm thủ công vào danh mục theo dõi',
    };
    nodes.push(savedNode);
  }

  let nextGraph: KnowledgeGraphState = {
    schemaVersion: 1,
    nodes,
    edges,
    updatedAt: nowIso,
  };
  nextGraph = wireSemanticPriorEdges(nextGraph, [savedNode.id], nowIso, true);
  nextGraph = pruneKnowledgeGraph(nextGraph, nowIso);
  return { graph: nextGraph, node: savedNode };
}

export function togglePinKnowledgeNode(
  graph: KnowledgeGraphState | undefined | null,
  nodeId: string,
  nowIso: string = new Date().toISOString()
): KnowledgeGraphState {
  const base = normalizeKnowledgeGraph(graph, nowIso);
  const nextNodes = base.nodes.map((n) => {
    if (n.id !== nodeId) return n;
    const nextPinned = !n.pinned;
    return {
      ...n,
      pinned: nextPinned,
      muted: undefined,
      lastSeenAt: nowIso,
      weight: computeNodeWeight(n.mentions, nowIso, nextPinned, nowIso),
    };
  });
  return pruneKnowledgeGraph({ ...base, nodes: nextNodes, updatedAt: nowIso }, nowIso);
}

export function removeOrMuteKnowledgeNode(
  graph: KnowledgeGraphState | undefined | null,
  nodeId: string,
  nowIso: string = new Date().toISOString()
): KnowledgeGraphState {
  const base = normalizeKnowledgeGraph(graph, nowIso);
  const isCatalogNode = CATALOG_BY_ID.has(nodeId);
  const nextNodes = isCatalogNode
    ? base.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              pinned: false,
              muted: true,
              weight: 1,
              lastSeenAt: nowIso,
            }
          : n
      )
    : base.nodes.filter((n) => n.id !== nodeId);

  const nextEdges = base.edges.filter((e) => e.sourceId !== nodeId && e.targetId !== nodeId);
  return pruneKnowledgeGraph(
    {
      ...base,
      nodes: nextNodes,
      edges: nextEdges,
      updatedAt: nowIso,
    },
    nowIso
  );
}

export function applyKnowledgeGraphCommand(
  graph: KnowledgeGraphState | undefined | null,
  command: KnowledgeGraphCommand,
  nowIso: string = new Date().toISOString()
): { nextGraph: KnowledgeGraphState; replyText: string; changed: boolean; affectedLabels: string[] } {
  let nextGraph = normalizeKnowledgeGraph(graph, nowIso);

  if (command.action === 'PIN_ADD') {
    const addedLabels: string[] = [];
    for (const rawTarget of command.rawTargets) {
      const extracted = extractKnowledgeEntities(rawTarget, { allowBareTickers: true });
      if (extracted.length > 0) {
        for (const ent of extracted) {
          const res = addManualKnowledgeNode(nextGraph, ent.symbol || ent.label, ent.type, true, nowIso);
          nextGraph = res.graph;
          if (res.node && !addedLabels.includes(res.node.label)) {
            addedLabels.push(res.node.label);
          }
        }
      } else {
        const res = addManualKnowledgeNode(nextGraph, rawTarget, 'AUTO', true, nowIso);
        nextGraph = res.graph;
        if (res.node && !addedLabels.includes(res.node.label)) {
          addedLabels.push(res.node.label);
        }
      }
    }

    const activeCount = nextGraph.nodes.filter((n) => !n.muted).length;
    const replyText =
      addedLabels.length > 0
        ? `Đã ghim vào Đồ thị Tri thức & đồng bộ Báo cáo Sáng: **${addedLabels.join(', ')}** *(tổng ${activeCount} thực thể đang theo dõi • 0-token cục bộ)*.`
        : 'Chưa nhận diện được mã hoặc chủ đề hợp lệ để ghim. Thử kiểu: `theo dõi mã FPT, NVDA` hoặc `ghim chủ đề lãi suất Fed`.';

    return {
      nextGraph,
      replyText,
      changed: addedLabels.length > 0,
      affectedLabels: addedLabels,
    };
  }

  if (command.action === 'UNTRACK') {
    const removedLabels: string[] = [];
    for (const rawTarget of command.rawTargets) {
      const extracted = extractKnowledgeEntities(rawTarget, { allowBareTickers: true });
      const normTarget = normalizeVietnameseText(rawTarget);
      const candidateIds = new Set<string>(extracted.map((e) => e.id));

      // Also match existing node by label or symbol
      for (const n of nextGraph.nodes) {
        if (n.muted) continue;
        if (
          normalizeVietnameseText(n.label) === normTarget ||
          (n.symbol && normalizeVietnameseText(n.symbol) === normTarget)
        ) {
          candidateIds.add(n.id);
        }
      }

      for (const cid of candidateIds) {
        const found = nextGraph.nodes.find((n) => n.id === cid && !n.muted);
        if (found) {
          nextGraph = removeOrMuteKnowledgeNode(nextGraph, cid, nowIso);
          if (!removedLabels.includes(found.label)) {
            removedLabels.push(found.label);
          }
        } else if (CATALOG_BY_ID.has(cid)) {
          // Even if not yet present, record muted tombstone so it won't auto-add
          const entry = CATALOG_BY_ID.get(cid)!;
          nextGraph = pruneKnowledgeGraph(
            {
              ...nextGraph,
              nodes: [
                ...nextGraph.nodes.filter((n) => n.id !== cid),
                {
                  id: entry.id,
                  label: entry.label,
                  type: entry.type,
                  ...(entry.symbol ? { symbol: entry.symbol } : {}),
                  mentions: 0,
                  weight: 1,
                  pinned: false,
                  muted: true,
                  firstSeenAt: nowIso,
                  lastSeenAt: nowIso,
                },
              ],
              updatedAt: nowIso,
            },
            nowIso
          );
          if (!removedLabels.includes(entry.label)) {
            removedLabels.push(entry.label);
          }
        }
      }
    }

    const replyText =
      removedLabels.length > 0
        ? `Đã ngừng theo dõi: **${removedLabels.join(', ')}** *(sẽ không tự động thêm lại trừ khi bạn ra lệnh "theo dõi lại...")*.`
        : 'Không tìm thấy mã hoặc chủ đề tương ứng trong Đồ thị Tri thức hiện tại.';

    return {
      nextGraph,
      replyText,
      changed: removedLabels.length > 0,
      affectedLabels: removedLabels,
    };
  }

  // LIST_GRAPH (0-token local summary)
  const activeNodes = nextGraph.nodes
    .filter((n) => !n.muted)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.weight - a.weight || b.mentions - a.mentions);

  if (activeNodes.length === 0) {
    return {
      nextGraph,
      replyText:
        'Đồ thị Tri thức của bạn hiện đang trống. Bạn có thể gõ `theo dõi mã FPT, NVDA` hoặc bấm **Cmd + K → Đồ thị Tri thức** để nạp bộ mẫu khởi đầu.',
      changed: false,
      affectedLabels: [],
    };
  }

  const groupLabels: Record<KnowledgeNodeType, string> = {
    TICKER: 'Cổ phiếu & Tài sản',
    MACRO_ECONOMY: 'Kinh tế Vĩ mô',
    TECH_DOMAIN: 'Công nghệ',
    SCIENCE_STEM: 'Khoa học & Học thuật',
  };

  const lines: string[] = [
    `**Đồ thị Tri thức hiện tại** (${activeNodes.length} thực thể • ${nextGraph.edges.length} liên kết • ${activeNodes.filter((n) => n.pinned).length} đang ghim):`,
    '',
  ];

  const groups: KnowledgeNodeType[] = ['TICKER', 'MACRO_ECONOMY', 'TECH_DOMAIN', 'SCIENCE_STEM'];
  for (const g of groups) {
    const items = activeNodes.filter((n) => n.type === g).slice(0, 8);
    if (items.length === 0) continue;
    const formatted = items
      .map((n) => {
        const neighbors = getNodeNeighbors(nextGraph, n.id)
          .slice(0, 1)
          .map((nb) => nb.node.label);
        const pinTag = n.pinned ? ' ★' : '';
        const linkTag = neighbors.length > 0 ? ` → ${neighbors[0]}` : '';
        return `**${n.label}**${pinTag} (${n.mentions}x${linkTag})`;
      })
      .join(' · ');
    lines.push(`- **${groupLabels[g]}:** ${formatted}`);
  }

  lines.push('', '*Mở trực quan đồ thị SVG bằng `Cmd + K` → Đồ thị Tri thức.*');

  return {
    nextGraph,
    replyText: lines.join('\n'),
    changed: false,
    affectedLabels: activeNodes.map((n) => n.label),
  };
}

// =============================================================================
// 7. TRUY VẤN HÀNG XÓM 1-HOP, CẮT LÁT NGỮ CẢNH & CÁ NHÂN HÓA BRIEFING / NEWS
// =============================================================================

export function getNodeNeighbors(
  graph: KnowledgeGraphState | undefined | null,
  nodeId: string
): Array<{ node: KnowledgeNode; edge: KnowledgeEdge }> {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) return [];
  const activeMap = new Map<string, KnowledgeNode>(
    graph.nodes.filter((n) => !n.muted).map((n) => [n.id, n])
  );
  const out: Array<{ node: KnowledgeNode; edge: KnowledgeEdge }> = [];
  const seen = new Set<string>();

  for (const edge of graph.edges) {
    let otherId: string | null = null;
    if (edge.sourceId === nodeId) otherId = edge.targetId;
    else if (edge.targetId === nodeId) otherId = edge.sourceId;
    if (!otherId || seen.has(otherId)) continue;
    const otherNode = activeMap.get(otherId);
    if (!otherNode) continue;
    seen.add(otherId);
    out.push({ node: otherNode, edge });
  }

  return out.sort(
    (a, b) => b.edge.strength - a.edge.strength || b.node.weight - a.node.weight
  );
}

export function getTopTrackedTickers(
  graph: KnowledgeGraphState | undefined | null,
  limit: number = 6
): KnowledgeNode[] {
  if (!graph || !Array.isArray(graph.nodes) || limit <= 0) return [];
  return graph.nodes
    .filter((n) => !n.muted && n.type === 'TICKER')
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.weight - a.weight ||
        b.mentions - a.mentions ||
        b.lastSeenAt.localeCompare(a.lastSeenAt)
    )
    .slice(0, limit);
}

export function getTopTrackedTopics(
  graph: KnowledgeGraphState | undefined | null,
  limit: number = 8
): KnowledgeNode[] {
  if (!graph || !Array.isArray(graph.nodes) || limit <= 0) return [];
  return graph.nodes
    .filter((n) => !n.muted)
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.weight - a.weight ||
        b.mentions - a.mentions ||
        b.lastSeenAt.localeCompare(a.lastSeenAt)
    )
    .slice(0, limit);
}

export function buildKnowledgeGraphSlice(
  graph: KnowledgeGraphState | undefined | null,
  options: KnowledgeGraphSliceOptions = {}
): string {
  const {
    userText = '',
    personaMode = 'COMPANION_MIRROR',
    expertDomain = 'GENERAL',
    intentMode,
    maxChars = 320,
  } = options;

  if (!graph || !Array.isArray(graph.nodes)) return '';
  if (intentMode === 'STOP_SIGNAL' || intentMode === 'PING') return '';
  if (userText && (isCasualEmotionalChitChat(userText) || isNoiseOrCasualShortText(userText))) return '';

  const activeNodes = graph.nodes.filter((n) => !n.muted);
  if (activeNodes.length === 0) return '';

  // Companion Mirror returns "" unless user explicitly queries their watchlist/graph
  const isExplicitGraphAsk = Boolean(
    userText && parseKnowledgeGraphCommand(userText)?.action === 'LIST_GRAPH'
  );
  const isJarvisRelevantDomain =
    personaMode === 'JARVIS_LAB' ||
    expertDomain === 'FINANCE_QUANT' ||
    expertDomain === 'NEWS_RADAR' ||
    expertDomain === 'RESEARCH' ||
    expertDomain === 'CODE_CS' ||
    (typeof expertDomain === 'string' && expertDomain.startsWith('STEM_'));

  if (personaMode === 'COMPANION_MIRROR' && !isExplicitGraphAsk) {
    return '';
  }
  if (!isJarvisRelevantDomain && !isExplicitGraphAsk) {
    return '';
  }

  // Score candidate nodes: direct match in current turn > 1-hop neighbor of direct match > pinned > weight
  const turnEntities = userText ? extractKnowledgeEntities(userText, { domain: expertDomain }) : [];
  const directIds = new Set(turnEntities.map((e) => e.id));
  const neighborIds = new Set<string>();
  for (const did of directIds) {
    for (const nb of getNodeNeighbors(graph, did)) {
      neighborIds.add(nb.node.id);
    }
  }

  const ranked = [...activeNodes]
    .map((node) => {
      let score = node.weight;
      if (directIds.has(node.id)) score += 120;
      else if (neighborIds.has(node.id)) score += 60;
      if (node.pinned) score += 45;
      if (expertDomain === 'FINANCE_QUANT' && (node.type === 'TICKER' || node.type === 'MACRO_ECONOMY')) {
        score += 20;
      } else if (
        typeof expertDomain === 'string' &&
        (expertDomain.startsWith('STEM_') || expertDomain === 'CODE_CS') &&
        (node.type === 'TECH_DOMAIN' || node.type === 'SCIENCE_STEM')
      ) {
        score += 20;
      }
      return { node, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((item) => item.node);

  if (ranked.length === 0) return '';

  const primary = ranked.filter((n) => n.pinned || directIds.has(n.id)).slice(0, 3);
  const secondary = ranked.filter((n) => !primary.some((p) => p.id === n.id)).slice(0, 3);

  const formatNodeWithLink = (n: KnowledgeNode): string => {
    const pinSuffix = n.pinned ? ' (ghim)' : '';
    const topNb = getNodeNeighbors(graph, n.id)[0];
    if (topNb && topNb.edge.relation !== 'CO_MENTIONED') {
      return `${n.label}${pinSuffix} -> ${topNb.node.label}`;
    }
    return `${n.label}${pinSuffix}`;
  };

  const segments: string[] = [];
  if (primary.length > 0) {
    segments.push(`Đang theo dõi chính: ${primary.map(formatNodeWithLink).join(', ')}`);
  }
  if (secondary.length > 0) {
    segments.push(`Chủ đề gần đây: ${secondary.map((n) => n.label).join(', ')}`);
  }

  if (segments.length === 0) return '';

  const safeBudget = Math.max(80, maxChars);
  let slice = `[KNOWLEDGE_GRAPH_FOCUS: ${segments.join('; ')}]`;
  if (slice.length > safeBudget) {
    slice = `${slice.slice(0, safeBudget - 4).trimEnd()}...]`;
  }
  return slice;
}

export function scoreNewsRelevanceAgainstGraph(
  item: { title: string; summary?: string },
  graph: KnowledgeGraphState | undefined | null
): NewsGraphRelevanceResult {
  if (!graph || !Array.isArray(graph.nodes) || !item || !item.title) {
    return { score: 0, matchedLabels: [] };
  }

  const activeNodes = graph.nodes.filter((n) => !n.muted);
  if (activeNodes.length === 0) {
    return { score: 0, matchedLabels: [] };
  }

  const rawCombined = `${item.title} ${item.summary || ''}`.trim();
  const normTitle = normalizeVietnameseText(item.title);
  const normCombined = normalizeVietnameseText(rawCombined);

  const extractedFromNews = extractKnowledgeEntities(rawCombined, { domain: 'FINANCE_QUANT' });
  const extractedIdSet = new Set(extractedFromNews.map((e) => e.id));

  let totalScore = 0;
  const matchedLabels: string[] = [];
  const matchedNodeIds = new Set<string>();

  for (const node of activeNodes) {
    let matched = extractedIdSet.has(node.id);
    let inTitle = false;

    if (!matched) {
      const normLabel = normalizeVietnameseText(node.label);
      if (normLabel.length >= 3 && matchesAliasPhrase(normCombined, normLabel)) {
        matched = true;
        inTitle = matchesAliasPhrase(normTitle, normLabel);
      } else if (node.symbol && node.symbol.length >= 2) {
        const entry = CATALOG_BY_ID.get(node.id);
        if (
          matchesTickerSymbol(
            rawCombined,
            normCombined,
            node.symbol,
            Boolean(entry?.ambiguousSymbol),
            true,
            false
          )
        ) {
          matched = true;
          inTitle = matchesAliasPhrase(normTitle, node.symbol.toLowerCase());
        }
      } else {
        const entry = CATALOG_BY_ID.get(node.id);
        if (entry) {
          for (const alias of entry.aliases) {
            if (matchesAliasPhrase(normCombined, alias)) {
              matched = true;
              inTitle = matchesAliasPhrase(normTitle, alias);
              break;
            }
          }
        }
      }
    } else {
      const normLabel = normalizeVietnameseText(node.label);
      const entry = CATALOG_BY_ID.get(node.id);
      inTitle =
        (normLabel.length >= 2 && matchesAliasPhrase(normTitle, normLabel)) ||
        Boolean(entry?.aliases.some((a) => matchesAliasPhrase(normTitle, a)));
    }

    if (matched) {
      matchedNodeIds.add(node.id);
      if (!matchedLabels.includes(node.label)) {
        matchedLabels.push(node.label);
      }
      const weightBonus = Math.round(node.weight / 10); // 1..10
      const pinBonus = node.pinned ? 14 : 4;
      const titleBonus = inTitle ? 6 : 2;
      totalScore += pinBonus + weightBonus + titleBonus;
    }
  }

  // Mild 1-hop neighbor boost if a news entity directly links to a tracked pinned node
  for (const newsEntId of extractedIdSet) {
    if (matchedNodeIds.has(newsEntId)) continue;
    for (const prior of SEMANTIC_PRIOR_RELATIONS) {
      if (prior.sourceId === newsEntId || prior.targetId === newsEntId) {
        const otherId = prior.sourceId === newsEntId ? prior.targetId : prior.sourceId;
        const trackedOther = activeNodes.find((n) => n.id === otherId);
        if (trackedOther && !matchedNodeIds.has(trackedOther.id)) {
          totalScore += trackedOther.pinned ? 6 : 3;
          if (!matchedLabels.includes(trackedOther.label)) {
            matchedLabels.push(trackedOther.label);
          }
        }
      }
    }
  }

  return {
    score: totalScore,
    matchedLabels: matchedLabels.slice(0, 3),
  };
}

export function mergeKnowledgeGraphs(
  current: KnowledgeGraphState | undefined | null,
  incoming: KnowledgeGraphState | undefined | null,
  nowIso: string = new Date().toISOString()
): KnowledgeGraphState {
  const cur = normalizeKnowledgeGraph(current, nowIso);
  const inc = normalizeKnowledgeGraph(incoming, nowIso);
  return pruneKnowledgeGraph(
    {
      schemaVersion: 1,
      nodes: [...cur.nodes, ...inc.nodes],
      edges: [...cur.edges, ...inc.edges],
      updatedAt: cur.updatedAt >= inc.updatedAt ? cur.updatedAt : inc.updatedAt,
    },
    nowIso
  );
}
