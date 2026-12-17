// services/morningBriefingService.ts — Tomorrow v4.17 Parallel 0-Token Morning Briefing Aggregator
// Pure TypeScript (Node-compatible for train_simulator.js unit tests)

import {
  ChatSession,
  StructuredMemoryVault,
  UserMemoryProfile,
  UserMemoryVault,
} from '../types/chat';
import { isPlaceholderOrNoiseTitle } from '../storage/chatStorage';
import { DEFAULT_NOTEBOOK_ID } from '../storage/notebookStorage';
import { migrateAndNormalizeVault } from './memoryVaultService';
import { isSessionCompleted } from './proactiveGreetingService';
import { fetchHubEndpoint, fetchViaEdgeProxy } from './edgeProxyService';
import { fetchNewsRadar, NewsRadarItem } from './newsRadarService';
import { MarketApiResponse, MarketItem, normalizeStockSymbol, US_STOCK_SET, VN_STOCK_SET } from './marketTickerService';
import {
  getTopTrackedTickers,
  scoreNewsRelevanceAgainstGraph,
  type KnowledgeGraphState,
} from './knowledgeGraphService';
import { isCasualEmotionalChitChat } from './personaRouter';

export interface BriefingWeather {
  city: string;
  currentTempC: number;
  minTempC: number;
  maxTempC: number;
  rainProbPct: number;
  humidityPct?: number;
  conditionLabel: string;
  advice: string;
  status: 'ok' | 'fallback';
}

export interface BriefingNewsItem {
  title: string;
  source: string;
  url: string;
  category: 'tech' | 'economy' | 'world';
  publishedAt?: string;
  matchedGraphTopics?: string[];
}

export interface BriefingMarketItem {
  symbol: string;
  label: string;
  priceDisplay: string;
  changePct?: number | null;
  source: string;
  url?: string;
}

export interface BriefingTaskItem {
  kind: 'session' | 'project' | 'study' | 'finance';
  title: string;
  detail?: string;
  targetSessionId?: string;
  notebookId?: string;
}

export interface MorningBriefingPayload {
  id: string;
  generatedAt: string;
  dateLabel: string;
  greetingLine: string;
  weather: BriefingWeather;
  topNews: BriefingNewsItem[];
  marketWatch: BriefingMarketItem[];
  pendingItems: BriefingTaskItem[];
  partialWarnings?: string[];
}

export interface MorningBriefingFetchers {
  fetchWeather?: () => Promise<unknown>;
  fetchNews?: () => Promise<Array<Partial<NewsRadarItem> & { title?: string; url?: string; source?: string; category?: string; publishedAt?: string }>>;
  fetchMarket?: (symbols: string[]) => Promise<BriefingMarketItem[]>;
}

export interface FetchMorningBriefingOptions {
  sessions?: ChatSession[];
  memoryVault?: StructuredMemoryVault | UserMemoryVault | UserMemoryProfile | null;
  activeNotebookId?: string;
  forceRefresh?: boolean;
  now?: Date;
  fetchers?: MorningBriefingFetchers;
}

const HANOI_OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=21.0285&longitude=105.8542&current=temperature_2m,relative_humidity_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FHo_Chi_Minh&forecast_days=1';

const DEFAULT_WATCHLIST = ['BTC', 'USD/VND', 'FPT', 'Vàng'];
const BRIEFING_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SOURCE_TIMEOUT_MS = 4500;

interface BriefingCacheEntry {
  payload: MorningBriefingPayload;
  expiresAt: number;
}

const briefingL1Cache = new Map<string, BriefingCacheEntry>();

export function clearMorningBriefingCache(): void {
  briefingL1Cache.clear();
}

function normalizeVi(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  if (maxLen <= 3) return clean.slice(0, maxLen);
  return `${clean.slice(0, maxLen - 3).trimEnd()}...`;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}_TIMEOUT`)), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function formatDateLabelVN(date: Date): string {
  const vnDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const dayName = days[vnDate.getUTCDay()] || 'Hôm nay';
  const dd = String(vnDate.getUTCDate()).padStart(2, '0');
  const mo = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vnDate.getUTCFullYear();
  const hh = String(vnDate.getUTCHours()).padStart(2, '0');
  const mm = String(vnDate.getUTCMinutes()).padStart(2, '0');
  return `${dayName}, ${dd}/${mo}/${yyyy} • ${hh}:${mm}`;
}

function resolveGreetingLine(date: Date): string {
  const vnDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const hour = vnDate.getUTCHours();
  if (hour >= 5 && hour < 12) {
    return 'Chào buổi sáng — Bản tin tình báo đầu ngày đã sẵn sàng.';
  }
  if (hour >= 12 && hour < 18) {
    return 'Bản tin nhanh giữa ngày — Thời tiết, thị trường và ưu tiên chính.';
  }
  return 'Tổng hợp nhanh trong ngày — Tin nóng, thị trường và việc dang dở.';
}

const TRACKED_ASSET_RULES: Array<{ symbol: string; regex: RegExp }> = [
  { symbol: 'BTC', regex: /\b(btc|bitcoin)\b/i },
  { symbol: 'ETH', regex: /\b(eth|ethereum)\b/i },
  { symbol: 'SOL', regex: /\b(sol|solana)\b/i },
  { symbol: 'NVDA', regex: /\b(nvda|nvidia)\b/i },
  { symbol: 'AAPL', regex: /\b(aapl|apple)\b/i },
  { symbol: 'MSFT', regex: /\b(msft|microsoft)\b/i },
  { symbol: 'TSLA', regex: /\b(tsla|tesla)\b/i },
  { symbol: 'FPT', regex: /\b(fpt)\b/i },
  { symbol: 'VCB', regex: /\b(vcb|vietcombank)\b/i },
  { symbol: 'HPG', regex: /\b(hpg|hoa phat)\b/i },
  { symbol: 'MWG', regex: /\b(mwg|the gioi di dong)\b/i },
  { symbol: 'TCB', regex: /\b(tcb|techcombank)\b/i },
  { symbol: 'SSI', regex: /\b(ssi)\b/i },
  { symbol: 'VN-Index', regex: /\b(vn[-\s]?index|vnindex)\b/i },
  { symbol: 'USD/VND', regex: /\b(usd\/vnd|usd\s*vnd|ty gia usd|do la my)\b/i },
  { symbol: 'Vàng', regex: /\b(vang sjc|gia vang|vang 9999|xau|gold|mua vang|tich tru vang)\b/i },
];

/**
 * Pure function 1: Derives 3-4 prioritized market symbols from USER_MEMORY_PROFILE_V1,
 * filled with balanced Vietnam student/dev defaults (BTC, USD/VND, FPT, Vàng).
 */
export function deriveTrackedMarketSymbols(
  memoryVault?: StructuredMemoryVault | UserMemoryVault | UserMemoryProfile | null,
  maxCount: number = 4
): string[] {
  const limit = Math.max(3, Math.min(4, maxCount));
  const found: string[] = [];
  const pushUnique = (sym: string) => {
    if (!found.includes(sym) && found.length < limit) {
      found.push(sym);
    }
  };

  if (memoryVault) {
    const rawObj = memoryVault as unknown as Record<string, unknown>;
    const vaultSource =
      rawObj && typeof rawObj === 'object' && 'vault' in rawObj && rawObj.vault
        ? (rawObj.vault as StructuredMemoryVault | UserMemoryVault)
        : memoryVault;
    const normalized = migrateAndNormalizeVault(vaultSource as UserMemoryVault | UserMemoryProfile);

    // Ưu tiên số 1 (Ngày 27): Các mã cổ phiếu / crypto đang ghim & theo dõi nhiều nhất trong Knowledge Graph
    const graphTickers = getTopTrackedTickers(normalized.knowledgeGraph, 5);
    for (const node of graphTickers) {
      const symRaw = (node.symbol || node.label || '').toUpperCase().trim();
      if (!symRaw) continue;
      if (symRaw === 'XAU') pushUnique('Vàng');
      else if (symRaw === 'VNINDEX' || symRaw === 'VN-INDEX') pushUnique('VN-Index');
      else if (symRaw === 'USDVND' || symRaw === 'USD/VND') pushUnique('USD/VND');
      else pushUnique(symRaw);
    }

    const corpusParts: string[] = [];
    for (const fg of normalized.financeGoals || []) {
      if (fg?.goal) corpusParts.push(fg.goal);
      if (fg?.note) corpusParts.push(fg.note);
      if (fg?.targetAmount) corpusParts.push(fg.targetAmount);
    }
    for (const proj of normalized.activeProjects || []) {
      if (proj) corpusParts.push(proj);
    }
    for (const fav of normalized.favorites || []) {
      if (fav) corpusParts.push(fav);
    }
    for (const ctx of normalized.recentContext || []) {
      if (ctx) corpusParts.push(ctx);
    }
    if (Array.isArray(rawObj.notes)) {
      for (const n of rawObj.notes) {
        if (typeof n === 'string') corpusParts.push(n);
      }
    } else if (typeof rawObj.notes === 'string') {
      corpusParts.push(rawObj.notes);
    }

    const joined = normalizeVi(corpusParts.join(' | '));
    for (const rule of TRACKED_ASSET_RULES) {
      if (rule.regex.test(joined)) {
        pushUnique(rule.symbol);
      }
    }
  }

  for (const fallbackSym of DEFAULT_WATCHLIST) {
    pushUnique(fallbackSym);
  }

  return found.slice(0, limit);
}

function tokenizeForJaccard(text: string): Set<string> {
  const stopWords = new Set(['va', 'cua', 'cho', 'voi', 'tai', 'tu', 'den', 'sau', 'khi', 'la', 'co', 'mot', 'cac', 'nhung', 'the', 'and', 'for', 'with', 'from', 'that', 'this']);
  const tokens = normalizeVi(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function isValidBriefingNewsUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (trimmed.length > 260) return false;
  if (/news\.google\.com\/rss\/articles\//i.test(trimmed) && trimmed.length > 120) {
    return false;
  }
  return true;
}

function classifyBriefingNewsCategory(rawCategory?: string, title?: string, source?: string): 'tech' | 'economy' | 'world' {
  const cat = normalizeVi(rawCategory || '');
  const text = normalizeVi(`${title || ''} ${source || ''}`);

  if (
    cat === 'tech' ||
    /\b(ai|openai|anthropic|nvidia|apple|google|microsoft|chip|semiconductor|startup|hacker news|cong nghe|phan mem|llm|gpt|gemini|claude|agent|robot)\b/i.test(text)
  ) {
    return 'tech';
  }
  if (
    cat === 'finance' ||
    cat === 'economy' ||
    /\b(cafef|chung khoan|vn-index|vnindex|co phieu|lai suat|fed|lam phat|gdp|kinh te|tai chinh|ngan hang|ty gia|vang|bitcoin|btc|fpt|xuat khau|thi truong)\b/i.test(text)
  ) {
    return 'economy';
  }
  return 'world';
}

/**
 * Pure function 2: Deduplicates near-identical headlines (Jaccard >= 0.55),
 * filters invalid/bloated RSS URLs, and balances Tech / Economy / World news.
 */
export function selectTopBriefingNews(
  rawItems: Array<Partial<NewsRadarItem> & { title?: string; url?: string; source?: string; category?: string; publishedAt?: string }> = [],
  maxCount: number = 3,
  knowledgeGraph?: KnowledgeGraphState | null
): BriefingNewsItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || maxCount <= 0) {
    return [];
  }

  const deduped: Array<BriefingNewsItem & { tokens: Set<string>; graphScore: number; origIdx: number }> = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const cleanTitle = (raw?.title || '').replace(/\s+/g, ' ').trim();
    if (!cleanTitle || cleanTitle.length < 10) continue;
    if (!isValidBriefingNewsUrl(raw?.url)) continue;

    const tokens = tokenizeForJaccard(cleanTitle);
    if (tokens.size < 2) continue;

    const isDuplicate = deduped.some((existing) => jaccardSimilarity(existing.tokens, tokens) >= 0.55);
    if (isDuplicate) continue;

    const source = truncateText(raw?.source || raw?.domain || 'Tin tức', 32);
    const category = classifyBriefingNewsCategory(raw?.category, cleanTitle, source);
    const rel = knowledgeGraph
      ? scoreNewsRelevanceAgainstGraph({ title: cleanTitle, summary: raw?.summary }, knowledgeGraph)
      : { score: 0, matchedLabels: [] };

    deduped.push({
      title: truncateText(cleanTitle, 118),
      source,
      url: raw!.url!.trim(),
      category,
      publishedAt: raw?.publishedAt,
      ...(rel.matchedLabels.length > 0 ? { matchedGraphTopics: rel.matchedLabels.slice(0, 2) } : {}),
      tokens,
      graphScore: rel.score,
      origIdx: i,
    });
  }

  if (knowledgeGraph && deduped.some((d) => d.graphScore > 0)) {
    deduped.sort((a, b) => b.graphScore - a.graphScore || a.origIdx - b.origIdx);
  }

  if (deduped.length <= maxCount) {
    return deduped.map(({ tokens: _t, graphScore: _g, origIdx: _i, ...item }) => item);
  }

  // Balanced selection: pick 1 tech, 1 economy, 1 world (or next best tech/economy) first
  const selected: Array<BriefingNewsItem & { tokens: Set<string>; graphScore: number; origIdx: number }> = [];
  const usedUrls = new Set<string>();

  const pickByCategory = (cat: 'tech' | 'economy' | 'world') => {
    const match = deduped.find((it) => it.category === cat && !usedUrls.has(it.url));
    if (match && selected.length < maxCount) {
      selected.push(match);
      usedUrls.add(match.url);
    }
  };

  pickByCategory('tech');
  pickByCategory('economy');
  pickByCategory('world');

  // Fill remaining slots prioritizing tech & economy then remaining
  for (const item of deduped) {
    if (selected.length >= maxCount) break;
    if (!usedUrls.has(item.url)) {
      selected.push(item);
      usedUrls.add(item.url);
    }
  }

  return selected.slice(0, maxCount).map(({ tokens: _t, graphScore: _g, origIdx: _i, ...item }) => item);
}

/**
 * Pure function 3: Extracts up to 3 actionable pending tasks combining recent unfinished sessions
 * (filtering noise titles via isPlaceholderOrNoiseTitle) + weak/learning study subjects, active projects, finance goals.
 */
export function extractPendingBriefingTasks(
  sessions: ChatSession[] = [],
  memoryVault?: StructuredMemoryVault | UserMemoryVault | UserMemoryProfile | null,
  activeNotebookId: string = DEFAULT_NOTEBOOK_ID,
  maxCount: number = 3
): BriefingTaskItem[] {
  const tasks: BriefingTaskItem[] = [];
  const seenTitles = new Set<string>();

  const pushTask = (task: BriefingTaskItem) => {
    const normTitle = normalizeVi(task.title);
    if (!normTitle || seenTitles.has(normTitle) || tasks.length >= maxCount) return;
    seenTitles.add(normTitle);
    tasks.push({
      ...task,
      title: truncateText(task.title, 76),
      detail: task.detail ? truncateText(task.detail, 70) : undefined,
    });
  };

  // 1. Recent unfinished sessions (up to 2), prioritizing activeNotebookId
  const candidateSessions = (Array.isArray(sessions) ? sessions : [])
    .filter((s) => {
      if (!s || !s.id) return false;
      if (!Array.isArray(s.messages) || s.messages.length < 2) return false;
      if (isPlaceholderOrNoiseTitle(s.title)) return false;
      if (isSessionCompleted(s)) return false;
      return true;
    })
    .sort((a, b) => {
      const aActive = (a.notebookId || DEFAULT_NOTEBOOK_ID) === activeNotebookId ? 1 : 0;
      const bActive = (b.notebookId || DEFAULT_NOTEBOOK_ID) === activeNotebookId ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

  for (const sess of candidateSessions.slice(0, 2)) {
    const userMsgs = sess.messages.filter((m) => m.role === 'user' || m.sender === 'user');
    const lastUserText = userMsgs[userMsgs.length - 1]?.text || '';
    pushTask({
      kind: 'session',
      title: sess.title.trim(),
      detail: lastUserText ? `Đang dở: ${truncateText(lastUserText, 52)}` : 'Phiên làm việc gần đây',
      targetSessionId: sess.id,
      notebookId: sess.notebookId || DEFAULT_NOTEBOOK_ID,
    });
  }

  // 2. Structured Memory Vault signals: weak/learning studySubjects -> activeProjects -> financeGoals
  if (memoryVault && tasks.length < maxCount) {
    const rawObj = memoryVault as unknown as Record<string, unknown>;
    const vaultSource =
      rawObj && typeof rawObj === 'object' && 'vault' in rawObj && rawObj.vault
        ? (rawObj.vault as StructuredMemoryVault | UserMemoryVault)
        : memoryVault;
    const normalized = migrateAndNormalizeVault(vaultSource as UserMemoryVault | UserMemoryProfile);

    const prioritizedSubjects = [...(normalized.studySubjects || [])].sort((a, b) => {
      const rank = (lvl?: string) => (lvl === 'weak' ? 0 : lvl === 'learning' ? 1 : 2);
      return rank(a.level) - rank(b.level);
    });

    for (const subj of prioritizedSubjects) {
      if (tasks.length >= maxCount) break;
      if (subj.level === 'strong') continue;
      pushTask({
        kind: 'study',
        title: `Ôn ${subj.subject}${subj.focusTopic ? `: ${subj.focusTopic}` : ''}`,
        detail: subj.level === 'weak' ? 'Ưu tiên củng cố phần yếu' : 'Đang trong lộ trình học',
      });
    }

    for (const proj of normalized.activeProjects || []) {
      if (tasks.length >= maxCount) break;
      if (!proj || proj.trim().length < 4) continue;
      pushTask({
        kind: 'project',
        title: proj.trim(),
        detail: 'Dự án đang triển khai',
      });
    }

    for (const fg of normalized.financeGoals || []) {
      if (tasks.length >= maxCount) break;
      if (!fg?.goal) continue;
      pushTask({
        kind: 'finance',
        title: fg.goal,
        detail: fg.targetAmount ? `Mục tiêu: ${fg.targetAmount}` : 'Mục tiêu tài chính',
      });
    }
  }

  return tasks.slice(0, maxCount);
}

const WMO_LABELS_VI: Record<number, string> = {
  0: 'Trời quang',
  1: 'Quang mây nhẹ',
  2: 'Có mây rải rác',
  3: 'Nhiều mây',
  45: 'Có sương mù',
  48: 'Sương mù dày',
  51: 'Mưa phùn nhẹ',
  53: 'Mưa phùn vừa',
  55: 'Mưa phùn dày',
  56: 'Mưa phùn lạnh',
  57: 'Mưa phùn lạnh dày',
  61: 'Mưa rào nhẹ',
  63: 'Mưa vừa',
  65: 'Mưa to',
  66: 'Mưa lạnh nhẹ',
  67: 'Mưa lạnh to',
  71: 'Tuyết nhẹ',
  73: 'Tuyết vừa',
  75: 'Tuyết dày',
  80: 'Mưa rào nhẹ',
  81: 'Mưa rào vừa',
  82: 'Mưa rào lớn',
  95: 'Mưa dông',
  96: 'Mưa dông kèm mưa đá',
  99: 'Mưa dông mạnh',
};

/**
 * Pure function 4: Maps Open-Meteo JSON to BriefingWeather with Vietnamese WMO labels and 1 practical advice line.
 */
export function mapWmoCodeToBriefingWeather(
  openMeteoJson: unknown,
  city: string = 'Hà Nội'
): BriefingWeather {
  const fallback: BriefingWeather = {
    city,
    currentTempC: 0,
    minTempC: 0,
    maxTempC: 0,
    rainProbPct: 0,
    conditionLabel: 'Chưa có dữ liệu',
    advice: 'Nguồn thời tiết tạm gián đoạn — bấm làm mới để thử lại.',
    status: 'fallback',
  };

  if (!openMeteoJson || typeof openMeteoJson !== 'object') {
    return fallback;
  }

  const data = openMeteoJson as {
    current?: {
      temperature_2m?: number;
      relative_humidity_2m?: number;
      weather_code?: number;
    };
    daily?: {
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
    };
  };

  const currentTemp = Number(data.current?.temperature_2m);
  if (!Number.isFinite(currentTemp)) {
    return fallback;
  }

  const rawMin = Number(data.daily?.temperature_2m_min?.[0]);
  const rawMax = Number(data.daily?.temperature_2m_max?.[0]);
  const rawRain = Number(data.daily?.precipitation_probability_max?.[0]);
  const rawHumidity = Number(data.current?.relative_humidity_2m);
  const wmoCode = Number(data.current?.weather_code ?? data.daily?.weather_code?.[0] ?? 0);

  const currentTempC = Math.round(currentTemp);
  const minTempC = Number.isFinite(rawMin) ? Math.round(rawMin) : currentTempC;
  const maxTempC = Number.isFinite(rawMax) ? Math.round(rawMax) : currentTempC;
  const rainProbPct = Number.isFinite(rawRain) ? Math.max(0, Math.min(100, Math.round(rawRain))) : 0;
  const humidityPct = Number.isFinite(rawHumidity) ? Math.max(0, Math.min(100, Math.round(rawHumidity))) : undefined;

  const conditionLabel = WMO_LABELS_VI[wmoCode] || (rainProbPct >= 50 ? 'Có khả năng mưa' : 'Có mây');

  let advice = 'Thời tiết dễ chịu — thuận lợi cho lịch học và làm việc hôm nay.';
  if (wmoCode >= 95 || rainProbPct >= 70) {
    advice = 'Khả năng mưa cao — nhớ mang áo mưa hoặc ô khi ra ngoài.';
  } else if (rainProbPct >= 40 || (wmoCode >= 51 && wmoCode <= 82)) {
    advice = 'Có thể có mưa nhẹ trong ngày — nên mang theo ô gọn.';
  } else if (maxTempC >= 35) {
    advice = 'Trời nắng gắt — uống đủ nước và hạn chế ra ngoài giữa trưa.';
  } else if (currentTempC <= 16 || minTempC <= 14) {
    advice = 'Trời se lạnh — mặc thêm áo khoác mỏng khi ra ngoài sớm.';
  } else if (maxTempC >= 30) {
    advice = 'Trời ấm đến hơi nóng buổi trưa — chọn trang phục thoáng nhẹ.';
  }

  return {
    city,
    currentTempC,
    minTempC,
    maxTempC,
    rainProbPct,
    humidityPct,
    conditionLabel,
    advice,
    status: 'ok',
  };
}

function formatBriefingMarketPrice(item: MarketItem): string {
  if (!Number.isFinite(item.price)) return 'N/A';
  if (item.currency === 'VND') {
    return `${Math.round(item.price).toLocaleString('en-US')} ₫`;
  }
  if (item.currency === 'USD') {
    if (item.price >= 1000) {
      return `$${Math.round(item.price).toLocaleString('en-US')}`;
    }
    return `$${item.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (item.assetType === 'index') {
    return item.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return `${item.price.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${item.currency}`;
}

function matchMarketItemForTrackedSymbol(trackedSymbol: string, pool: MarketItem[]): MarketItem | null {
  const upper = trackedSymbol.toUpperCase();
  for (const item of pool) {
    const sym = (item.symbol || '').toUpperCase();
    const name = normalizeVi(item.name || '');

    if (upper === 'VÀNG' || upper === 'GOLD') {
      if (item.assetType === 'gold' || sym.includes('XAU') || sym.includes('SJC') || sym === 'GC=F' || name.includes('vang') || name.includes('gold')) {
        return item;
      }
    } else if (upper === 'USD/VND') {
      if (sym === 'USD/VND' || (item.assetType === 'fx' && sym.includes('USD') && sym.includes('VND'))) {
        return item;
      }
    } else if (upper === 'VN-INDEX') {
      if (sym.includes('VNINDEX') || sym === 'VN-INDEX') {
        return item;
      }
    } else {
      const bareSym = sym.replace(/\.VN$/, '').replace(/^\^/, '');
      if (bareSym === upper || sym === upper || sym === `${upper}.VN`) {
        return item;
      }
    }
  }
  return null;
}

async function fetchTrackedMarketItemsLive(
  trackedSymbols: string[],
  forceRefresh: boolean
): Promise<BriefingMarketItem[]> {
  const customStocks: string[] = [];
  const customCrypto: string[] = [];
  const cryptoKnown = new Set(['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'TON', 'DOGE', 'ADA', 'SUI', 'AVAX', 'LINK']);

  for (const sym of trackedSymbols) {
    const upper = sym.toUpperCase();
    if (upper === 'USD/VND' || upper === 'VÀNG' || upper === 'VN-INDEX') continue;
    if (cryptoKnown.has(upper)) {
      customCrypto.push(upper);
    } else if (VN_STOCK_SET.has(upper) || US_STOCK_SET.has(upper)) {
      const normalized = normalizeStockSymbol(upper);
      if (normalized) customStocks.push(normalized);
    }
  }

  const requests: Array<Promise<MarketItem[]>> = [
    fetchHubEndpoint<MarketApiResponse>('/api/market?category=overview', {
      method: 'GET',
      timeoutMs: SOURCE_TIMEOUT_MS,
      ttlMs: 60_000,
      bypassCache: forceRefresh,
    }).then((r) => (r.ok && r.data?.ok && Array.isArray(r.data.items) ? r.data.items : [])),
  ];

  if (customStocks.length > 0) {
    const params = new URLSearchParams({ category: 'stocks', symbols: customStocks.slice(0, 6).join(',') });
    requests.push(
      fetchHubEndpoint<MarketApiResponse>(`/api/market?${params.toString()}`, {
        method: 'GET',
        timeoutMs: SOURCE_TIMEOUT_MS,
        ttlMs: 60_000,
        bypassCache: forceRefresh,
      }).then((r) => (r.ok && r.data?.ok && Array.isArray(r.data.items) ? r.data.items : []))
    );
  }

  if (customCrypto.some((c) => c !== 'BTC')) {
    const params = new URLSearchParams({ category: 'crypto', symbols: customCrypto.slice(0, 6).join(',') });
    requests.push(
      fetchHubEndpoint<MarketApiResponse>(`/api/market?${params.toString()}`, {
        method: 'GET',
        timeoutMs: SOURCE_TIMEOUT_MS,
        ttlMs: 60_000,
        bypassCache: forceRefresh,
      }).then((r) => (r.ok && r.data?.ok && Array.isArray(r.data.items) ? r.data.items : []))
    );
  }

  const settled = await Promise.allSettled(requests);
  const pool: MarketItem[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      pool.push(...res.value);
    }
  }

  if (pool.length === 0) {
    throw new Error('MARKET_UNAVAILABLE');
  }

  const mapped: BriefingMarketItem[] = [];
  for (const tracked of trackedSymbols) {
    const match = matchMarketItemForTrackedSymbol(tracked, pool);
    if (match) {
      mapped.push({
        symbol: tracked,
        label: truncateText(match.name || tracked, 28),
        priceDisplay: formatBriefingMarketPrice(match),
        changePct:
          match.assetType === 'fx'
            ? null
            : Number.isFinite(match.changePercent)
            ? Number(match.changePercent.toFixed(2))
            : null,
        source: truncateText(match.source || 'Market', 24),
        url: match.sourceUrl,
      });
    }
  }

  // If tracked symbols had partial misses, fill from overview pool up to 4
  if (mapped.length < 3) {
    for (const item of pool) {
      if (mapped.length >= 4) break;
      const bareSym = (item.symbol || '').replace(/\.VN$/, '').replace(/^\^/, '');
      if (mapped.some((m) => m.symbol.toUpperCase() === bareSym.toUpperCase())) continue;
      mapped.push({
        symbol: bareSym || item.symbol,
        label: truncateText(item.name || bareSym, 28),
        priceDisplay: formatBriefingMarketPrice(item),
        changePct:
          item.assetType === 'fx'
            ? null
            : Number.isFinite(item.changePercent)
            ? Number(item.changePercent.toFixed(2))
            : null,
        source: truncateText(item.source || 'Market', 24),
        url: item.sourceUrl,
      });
    }
  }

  return mapped.slice(0, 4);
}

/**
 * Ensures stored briefingPayload stays clean and compact (<= 2.5KB) inside CHAT_SESSIONS_V2.
 */
export function compactBriefingForStorage(payload: MorningBriefingPayload): MorningBriefingPayload {
  const compact: MorningBriefingPayload = {
    id: payload.id,
    generatedAt: payload.generatedAt,
    dateLabel: truncateText(payload.dateLabel, 48),
    greetingLine: truncateText(payload.greetingLine, 96),
    weather: {
      city: truncateText(payload.weather.city || 'Hà Nội', 24),
      currentTempC: payload.weather.currentTempC,
      minTempC: payload.weather.minTempC,
      maxTempC: payload.weather.maxTempC,
      rainProbPct: payload.weather.rainProbPct,
      humidityPct: payload.weather.humidityPct,
      conditionLabel: truncateText(payload.weather.conditionLabel, 36),
      advice: truncateText(payload.weather.advice, 110),
      status: payload.weather.status,
    },
    topNews: (payload.topNews || []).slice(0, 3).map((n) => ({
      title: truncateText(n.title, 110),
      source: truncateText(n.source, 28),
      url: (n.url || '').slice(0, 220),
      category: n.category,
      publishedAt: n.publishedAt,
      ...(Array.isArray(n.matchedGraphTopics) && n.matchedGraphTopics.length > 0
        ? { matchedGraphTopics: n.matchedGraphTopics.slice(0, 2).map((t) => truncateText(t, 20)) }
        : {}),
    })),
    marketWatch: (payload.marketWatch || []).slice(0, 4).map((m) => ({
      symbol: truncateText(m.symbol, 16),
      label: truncateText(m.label, 24),
      priceDisplay: truncateText(m.priceDisplay, 24),
      changePct: m.changePct ?? null,
      source: truncateText(m.source, 24),
      url: m.url ? m.url.slice(0, 160) : undefined,
    })),
    pendingItems: (payload.pendingItems || []).slice(0, 3).map((t) => ({
      kind: t.kind,
      title: truncateText(t.title, 72),
      detail: t.detail ? truncateText(t.detail, 64) : undefined,
      targetSessionId: t.targetSessionId,
      notebookId: t.notebookId,
    })),
    partialWarnings: payload.partialWarnings && payload.partialWarnings.length > 0
      ? payload.partialWarnings.slice(0, 3).map((w) => truncateText(w, 80))
      : undefined,
  };

  return compact;
}

/**
 * Parallel 0-token Morning Briefing Orchestrator (Promise.allSettled, <= 4500ms per source, L1 10m cache).
 */
export async function fetchMorningBriefing(
  options: FetchMorningBriefingOptions = {}
): Promise<MorningBriefingPayload> {
  const {
    sessions = [],
    memoryVault = null,
    activeNotebookId = DEFAULT_NOTEBOOK_ID,
    forceRefresh = false,
    now = new Date(),
    fetchers,
  } = options;

  const cacheKey = activeNotebookId || DEFAULT_NOTEBOOK_ID;
  const freshPendingItems = extractPendingBriefingTasks(sessions, memoryVault, cacheKey, 3);

  // L1 RAM Cache (10 min TTL) — skipped when forceRefresh or custom test fetchers are supplied
  if (!forceRefresh && !fetchers) {
    const cached = briefingL1Cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return compactBriefingForStorage({
        ...cached.payload,
        pendingItems: freshPendingItems,
      });
    }
  }

  const trackedSymbols = deriveTrackedMarketSymbols(memoryVault, 4);

  const weatherPromise = withTimeout(
    fetchers?.fetchWeather
      ? fetchers.fetchWeather()
      : fetchViaEdgeProxy(HANOI_OPEN_METEO_URL, {
          profile: 'WEATHER',
          timeoutMs: SOURCE_TIMEOUT_MS,
          bypassCache: forceRefresh,
        }).then((res) => {
          if (!res.ok || !res.data) throw new Error(res.error || 'WEATHER_FAILED');
          return res.data;
        }),
    SOURCE_TIMEOUT_MS,
    'WEATHER'
  );

  const newsPromise = withTimeout(
    fetchers?.fetchNews
      ? fetchers.fetchNews()
      : fetchNewsRadar({ category: 'all', limit: 12, bypassCache: forceRefresh }).then((res) => {
          if (!res.ok || !Array.isArray(res.items) || res.items.length === 0) {
            throw new Error(res.error || 'NEWS_FAILED');
          }
          return res.items;
        }),
    SOURCE_TIMEOUT_MS,
    'NEWS'
  );

  const marketPromise = withTimeout(
    fetchers?.fetchMarket
      ? fetchers.fetchMarket(trackedSymbols)
      : fetchTrackedMarketItemsLive(trackedSymbols, forceRefresh),
    SOURCE_TIMEOUT_MS,
    'MARKET'
  );

  const [weatherRes, newsRes, marketRes] = await Promise.allSettled([
    weatherPromise,
    newsPromise,
    marketPromise,
  ]);

  const partialWarnings: string[] = [];

  let weather: BriefingWeather;
  if (weatherRes.status === 'fulfilled') {
    weather = mapWmoCodeToBriefingWeather(weatherRes.value, 'Hà Nội');
    if (weather.status === 'fallback') {
      partialWarnings.push('Thời tiết Hà Nội đang tạm gián đoạn.');
    }
  } else {
    weather = mapWmoCodeToBriefingWeather(null, 'Hà Nội');
    partialWarnings.push('Thời tiết Hà Nội đang tạm offline.');
  }

  const normalizedBriefingVault = memoryVault
    ? migrateAndNormalizeVault(
        (memoryVault as any)?.vault || memoryVault
      )
    : null;
  const briefingGraph = normalizedBriefingVault?.knowledgeGraph;

  let topNews: BriefingNewsItem[] = [];
  if (newsRes.status === 'fulfilled') {
    topNews = selectTopBriefingNews(newsRes.value, 3, briefingGraph);
    if (topNews.length === 0) {
      partialWarnings.push('Nguồn tin tức chưa trả về bài hợp lệ.');
    }
  } else {
    partialWarnings.push('Nguồn tin tức đang tạm offline.');
  }

  let marketWatch: BriefingMarketItem[] = [];
  if (marketRes.status === 'fulfilled' && Array.isArray(marketRes.value)) {
    marketWatch = marketRes.value.slice(0, 4);
    if (marketWatch.length === 0) {
      partialWarnings.push('Dữ liệu thị trường đang tạm gián đoạn.');
    }
  } else {
    partialWarnings.push('Nguồn thị trường đang tạm offline.');
  }

  const payload = compactBriefingForStorage({
    id: `briefing-${now.getTime()}`,
    generatedAt: now.toISOString(),
    dateLabel: formatDateLabelVN(now),
    greetingLine: resolveGreetingLine(now),
    weather,
    topNews,
    marketWatch,
    pendingItems: freshPendingItems,
    partialWarnings: partialWarnings.length > 0 ? partialWarnings : undefined,
  });

  if (!fetchers) {
    briefingL1Cache.set(cacheKey, {
      payload,
      expiresAt: Date.now() + BRIEFING_CACHE_TTL_MS,
    });
  }

  return payload;
}

const CODE_OR_BUILD_EXCLUSION_REGEX =
  /\b(viet code|code|component|react|typescript|javascript|python|css|html|api|implement|tao file|xay dung|thiet ke|refactor|debug|loi|fix|class|function|interface|schema)\b/i;

const BRIEFING_INTENT_REGEX =
  /\b(bao cao sang|ban tin sang|morning briefing|tom tat dau ngay|diem tin dau ngay|ban tin dau ngay|hom nay co gi dang chu y)\b/i;

/**
 * Recognizes natural morning briefing requests while rejecting coding/long complex prompts.
 */
export function isMorningBriefingIntent(text: string): boolean {
  const raw = (text || '').trim();
  if (!raw || raw.length > 90) return false;
  if (isCasualEmotionalChitChat(raw)) return false;
  const norm = normalizeVi(raw);
  if (!norm) return false;
  if (CODE_OR_BUILD_EXCLUSION_REGEX.test(norm)) return false;
  return BRIEFING_INTENT_REGEX.test(norm);
}

/**
 * Detects whether a follow-up question refers to a recently shown Morning Briefing HUD card.
 */
export function isBriefingFollowUpQuestion(text: string): boolean {
  if (isCasualEmotionalChitChat(text)) return false;
  const norm = normalizeVi(text);
  if (!norm) return false;
  return /\b(tin so [1-3]|tin [1-3]|bai [1-3]|muc [1-3]|ban tin tren|bao cao tren|bao cao sang|the tren|binh luan nhanh|nhan dinh|phan tich nhanh|thoi tiet|ao mua|mang o|troi mua|nhiet do|thi truong tren|viec dang do)\b/i.test(
    norm
  );
}

/**
 * Compresses all 4 Morning Briefing HUD blocks into a compact [MORNING_BRIEFING_CONTEXT: ...] tag (<= 900 chars).
 */
export function buildMorningBriefingContextTag(
  payload: MorningBriefingPayload,
  maxChars: number = 900
): string {
  const budget = Math.max(240, maxChars);
  const w = payload.weather;
  const weatherPart =
    w.status === 'ok'
      ? `Weather(${w.city}): ${w.currentTempC}C (${w.minTempC}-${w.maxTempC}C), ${w.conditionLabel}, mua ${w.rainProbPct}%. ${w.advice}`
      : `Weather(${w.city}): offline`;

  const marketPart =
    payload.marketWatch.length > 0
      ? `Market: ${payload.marketWatch
          .slice(0, 4)
          .map((m) => {
            const pct =
              typeof m.changePct === 'number'
                ? ` (${m.changePct >= 0 ? '+' : ''}${m.changePct.toFixed(2)}%)`
                : '';
            return `${m.symbol} ${m.priceDisplay}${pct}`;
          })
          .join(' | ')}`
      : 'Market: offline';

  const newsPart =
    payload.topNews.length > 0
      ? `News: ${payload.topNews
          .slice(0, 3)
          .map((n, idx) => `#${idx + 1} [${n.source}] ${truncateText(n.title, 78)}`)
          .join(' ; ')}`
      : 'News: offline';

  const tasksPart =
    payload.pendingItems.length > 0
      ? `Tasks: ${payload.pendingItems
          .slice(0, 3)
          .map((t) => truncateText(t.title, 48))
          .join(' ; ')}`
      : 'Tasks: none';

  const prefix = `[MORNING_BRIEFING_CONTEXT: ${payload.dateLabel} | `;
  const suffix = `]`;
  const innerBudget = Math.max(80, budget - prefix.length - suffix.length);
  const body = `${weatherPart} | ${marketPart} | ${newsPart} | ${tasksPart}`;

  if (body.length <= innerBudget) {
    return `${prefix}${body}${suffix}`;
  }
  return `${prefix}${body.slice(0, innerBudget - 3).trimEnd()}...${suffix}`;
}
