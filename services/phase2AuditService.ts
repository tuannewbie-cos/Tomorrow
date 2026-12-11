// services/phase2AuditService.ts — Tomorrow v4.26 (Day 30 — Phase 2 Finance & Intel Audit Engine)
// 100% Local Pure TypeScript Audit Engine (< 15ms, 0 AI tokens, runs identically in Browser & Node).
// Evaluates 6 architectural pillars (12 quantitative checks) and produces a PII-free JSON report.

import type {
  ChatSession,
  StructuredMemoryVault,
  UserMemoryProfile,
} from '../types/chat';
import {
  SYSTEM_INSTRUCTION,
  composeBoundedPhase2Context,
  resolvePhase2PrimaryRoute,
} from './aiService';
import { IMMUTABLE_STORAGE_KEYS } from './backupService';
import { migrateAndNormalizeVault } from './memoryVaultService';
import {
  countRawSecretsInObject,
  maskPiiLocally,
  sanitizeForMemoryStorage,
} from './piiMaskerService';
import {
  SMART_CACHE_DEFAULT_MAX_BYTES,
  SMART_CACHE_DEFAULT_MAX_ENTRIES,
  getSmartCacheSnapshot,
} from './smartCacheService';
import { verifyAssistantResponse } from './factVerificationService';
import { normalizeKnowledgeGraph } from './knowledgeGraphService';
import { normalizeStudentBudgetState } from './studentBudgetService';

export type AuditCheckStatus = 'PASS' | 'WARN' | 'FAIL';

export type AuditPillar =
  | 'ARCHITECTURE'
  | 'STORAGE_BACKUP'
  | 'ROUTING'
  | 'PRIVACY_SECURITY'
  | 'CACHE_PERF'
  | 'FACT_INTEGRITY';

export interface AuditCheckItem {
  id: string;
  pillar: AuditPillar;
  title: string;
  status: AuditCheckStatus;
  metric: string;
  detail: string;
}

export interface Phase2AuditSummary {
  systemPromptWords: number;
  storageKeyCount: number;
  memoryVaultBytes: number;
  sessionsBytes: number;
  trackedGraphNodes: number;
  budgetTxCount: number;
  cacheHitRatePct: number;
  cacheEntries: number;
  vercelFunctionSlots: number;
}

export interface Phase2AuditReport {
  version: 'v4.26';
  auditedAt: string;
  overallStatus: AuditCheckStatus;
  score: number;
  passCount: number;
  warnCount: number;
  failCount: number;
  checks: AuditCheckItem[];
  summary: Phase2AuditSummary;
}

export interface Phase2AuditSnapshot {
  sessions?: ChatSession[];
  memoryProfile?: UserMemoryProfile | null;
  memoryVault?: StructuredMemoryVault | null;
  storageKeys?: readonly string[];
  /** Number of active serverless functions in ./api/ (excluding ./api/_lib). Default 5 (proxy, search, news, market, research). */
  vercelFunctionSlots?: number;
  systemInstructionText?: string;
}

export const EXPECTED_IMMUTABLE_KEYS: readonly string[] = [
  'CHAT_SESSIONS_V2',
  'USER_MEMORY_PROFILE_V1',
  'TOMORROW_THEME_MODE',
  'TOMORROW_QUOTA_STATS_V1',
  'TOMORROW_NOTEBOOKS_V1',
];

export const DEFAULT_VERCEL_FUNCTION_SLOTS = 5; // proxy.js, search.js, news.js, market.js, research.js
export const MAX_RECOMMENDED_VERCEL_SLOTS = 6;
export const VAULT_WARN_BYTES = 48 * 1024;
export const VAULT_FAIL_BYTES = 96 * 1024;
export const GRAPH_MAX_BYTES = 12 * 1024;

function measureUtf8Bytes(value: unknown): number {
  try {
    const str = typeof value === 'string' ? value : JSON.stringify(value ?? null);
    if (!str) return 0;
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length;
    }
    return str.length * 2;
  } catch {
    return 0;
  }
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/**
 * Runs a comprehensive 6-pillar Phase 2 system audit locally (< 15ms, 0 AI tokens).
 */
export function runPhase2SystemAudit(
  snapshot: Phase2AuditSnapshot = {}
): Phase2AuditReport {
  const auditedAt = new Date().toISOString();
  const checks: AuditCheckItem[] = [];

  const sessions: ChatSession[] = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
  const rawMemorySource = snapshot.memoryProfile || snapshot.memoryVault || null;
  const normalizedVault: StructuredMemoryVault = snapshot.memoryVault
    ? migrateAndNormalizeVault(snapshot.memoryVault)
    : migrateAndNormalizeVault(snapshot.memoryProfile || null);

  const systemText = snapshot.systemInstructionText ?? SYSTEM_INSTRUCTION ?? '';
  const systemPromptWords = systemText.trim().split(/\s+/).filter(Boolean).length;

  const activeStorageKeys =
    Array.isArray(snapshot.storageKeys) && snapshot.storageKeys.length > 0
      ? snapshot.storageKeys
      : IMMUTABLE_STORAGE_KEYS;

  const vercelFunctionSlots =
    typeof snapshot.vercelFunctionSlots === 'number' && snapshot.vercelFunctionSlots > 0
      ? snapshot.vercelFunctionSlots
      : DEFAULT_VERCEL_FUNCTION_SLOTS;

  const memoryVaultBytes = measureUtf8Bytes(rawMemorySource ?? normalizedVault);
  const sessionsBytes = measureUtf8Bytes(sessions);
  const graphState = normalizeKnowledgeGraph(normalizedVault.knowledgeGraph);
  const graphBytes = measureUtf8Bytes(graphState);
  const trackedGraphNodes = graphState.nodes.filter((n) => !n.muted).length;
  const budgetState = normalizeStudentBudgetState(normalizedVault.budgetTracker);
  const budgetTxCount = budgetState ? budgetState.transactions.length : 0;

  // =========================================================================
  // PILLAR 1: ARCHITECTURE (3 checks)
  // =========================================================================
  checks.push({
    id: 'arch-prompt-budget',
    pillar: 'ARCHITECTURE',
    title: 'Ngân sách SYSTEM_INSTRUCTION',
    status: systemPromptWords > 0 && systemPromptWords < 450 ? 'PASS' : 'FAIL',
    metric: `${systemPromptWords}/450 từ`,
    detail:
      systemPromptWords < 450
        ? 'Giữ nguyên ngưỡng tinh gọn < 450 từ, chống Lost in the Middle.'
        : 'Vượt ngưỡng 450 từ — cần rút gọn SYSTEM_INSTRUCTION ngay.',
  });

  const keysMatchExact =
    activeStorageKeys.length === EXPECTED_IMMUTABLE_KEYS.length &&
    EXPECTED_IMMUTABLE_KEYS.every((k) => activeStorageKeys.includes(k));
  checks.push({
    id: 'arch-storage-keys',
    pillar: 'ARCHITECTURE',
    title: '5 khóa AsyncStorage bất biến',
    status: keysMatchExact ? 'PASS' : 'FAIL',
    metric: `${activeStorageKeys.length}/5 khóa`,
    detail: keysMatchExact
      ? 'Đủ đúng 5 khóa cốt lõi, 0 khóa rác phát sinh xuyên suốt GĐ 2.'
      : 'Phát hiện lệch danh sách 5 khóa AsyncStorage chuẩn.',
  });

  const slotsStatus: AuditCheckStatus =
    vercelFunctionSlots <= MAX_RECOMMENDED_VERCEL_SLOTS
      ? 'PASS'
      : vercelFunctionSlots <= 10
        ? 'WARN'
        : 'FAIL';
  checks.push({
    id: 'arch-vercel-slots',
    pillar: 'ARCHITECTURE',
    title: 'Hạn mức Vercel Serverless Functions',
    status: slotsStatus,
    metric: `${vercelFunctionSlots}/12 slots`,
    detail:
      slotsStatus === 'PASS'
        ? 'Trong ngưỡng an toàn Vercel Hobby (<= 6 slots), sẵn sàng cho GĐ 3.'
        : 'Số lượng serverless function đang cao, cân nhắc gộp action.',
  });

  // =========================================================================
  // PILLAR 2: STORAGE_BACKUP (3 checks)
  // =========================================================================
  const vaultSizeStatus: AuditCheckStatus =
    memoryVaultBytes > VAULT_FAIL_BYTES || graphBytes > GRAPH_MAX_BYTES * 2
      ? 'FAIL'
      : memoryVaultBytes > VAULT_WARN_BYTES || graphBytes > GRAPH_MAX_BYTES
        ? 'WARN'
        : 'PASS';
  checks.push({
    id: 'storage-vault-size',
    pillar: 'STORAGE_BACKUP',
    title: 'Dung lượng Memory Vault & Knowledge Graph',
    status: vaultSizeStatus,
    metric: `Vault ${formatKb(memoryVaultBytes)} • Graph ${formatKb(graphBytes)}`,
    detail:
      vaultSizeStatus === 'PASS'
        ? `Vault <= 48 KB và Graph (${trackedGraphNodes} nút) <= 12 KB.`
        : 'Dung lượng Vault hoặc Knowledge Graph vượt ngưỡng khuyến nghị.',
  });

  let oversizedMetaCount = 0;
  let inspectedMetaCount = 0;
  for (const sess of sessions) {
    for (const msg of sess.messages || []) {
      if (msg.redTeamMeta) {
        inspectedMetaCount += 1;
        if (measureUtf8Bytes(msg.redTeamMeta) > 2048) oversizedMetaCount += 1;
      }
      if (msg.briefingPayload) {
        inspectedMetaCount += 1;
        if (measureUtf8Bytes(msg.briefingPayload) > 4096) oversizedMetaCount += 1;
      }
      if (msg.chartPayload) {
        inspectedMetaCount += 1;
        if (measureUtf8Bytes(msg.chartPayload) > 8192) oversizedMetaCount += 1;
      }
      if (msg.pyodideResult) {
        inspectedMetaCount += 1;
        if (measureUtf8Bytes(msg.pyodideResult) > 8192) oversizedMetaCount += 1;
      }
    }
  }
  const sessionsMetaStatus: AuditCheckStatus =
    oversizedMetaCount === 0 ? 'PASS' : oversizedMetaCount <= 2 ? 'WARN' : 'FAIL';
  checks.push({
    id: 'storage-sessions-meta',
    pillar: 'STORAGE_BACKUP',
    title: 'Độ gọn Metadata trong CHAT_SESSIONS_V2',
    status: sessionsMetaStatus,
    metric: `${sessions.length} phiên • ${formatKb(sessionsBytes)}`,
    detail:
      oversizedMetaCount === 0
        ? `Đã kiểm tra ${inspectedMetaCount} thẻ HUD/RedTeam metadata — 0 bản ghi phình kích thước.`
        : `Phát hiện ${oversizedMetaCount} metadata vượt ngưỡng khuyến nghị.`,
  });

  const schemaIntegrityOk =
    normalizedVault.schemaVersion === 2 &&
    Array.isArray(normalizedVault.studySubjects) &&
    Array.isArray(normalizedVault.financeGoals) &&
    Array.isArray(graphState.nodes) &&
    Array.isArray(graphState.edges) &&
    (normalizedVault.budgetTracker === undefined || budgetState !== undefined);
  checks.push({
    id: 'storage-vault-schema',
    pillar: 'STORAGE_BACKUP',
    title: 'Toàn vẹn Schema Vault Giai đoạn 2',
    status: schemaIntegrityOk ? 'PASS' : 'FAIL',
    metric: `${normalizedVault.studySubjects.length} môn • ${budgetTxCount} GD • ${trackedGraphNodes} nút`,
    detail: schemaIntegrityOk
      ? 'studySubjects, financeGoals, budgetTracker, knowledgeGraph & privacySettings hợp lệ.'
      : 'Phát hiện lỗi cấu trúc trong USER_MEMORY_PROFILE_V1.',
  });

  // =========================================================================
  // PILLAR 3: ROUTING (1 comprehensive 6-probe check)
  // =========================================================================
  const routingProbes: Array<{ label: string; text: string; expected: string }> = [
    { label: 'MaskedSadness', text: 'ổn mà... k sao đâu :)', expected: 'FAST_COMPANION_PSYCH' },
    { label: 'Budget', text: 'sáng ăn phở 35k, cà phê 25k', expected: 'STUDENT_BUDGET' },
    { label: 'Quant', text: 'Mỗi tháng góp 2tr lãi 10%/năm trong 5 năm', expected: 'QUANT_CALCULATOR' },
    {
      label: 'BCTC',
      text: 'doanh thu 12.500 tỷ, LNST 1.800 tỷ, VCSH 10.000 tỷ, vốn hóa 27.000 tỷ',
      expected: 'FINANCIAL_ANALYZER',
    },
    { label: 'RedTeam', text: '/redteam vay margin mua cổ phiếu tăng nóng', expected: 'RED_TEAM_STRATEGY' },
    { label: 'Concept', text: 'RSI là gì?', expected: 'CONCEPT_OR_GENERAL' },
  ];

  let routingPassed = 0;
  const routingMismatches: string[] = [];
  for (const probe of routingProbes) {
    const res = resolvePhase2PrimaryRoute(probe.text);
    const extraOk =
      probe.label === 'MaskedSadness' ? res.verificationScope === 'SKIP' && !res.triggers.redTeamStrategy : true;
    if (res.route === probe.expected && extraOk) {
      routingPassed += 1;
    } else {
      routingMismatches.push(`${probe.label}->${res.route}`);
    }
  }
  checks.push({
    id: 'routing-zero-collision',
    pillar: 'ROUTING',
    title: 'Ma trận Phân tuyến Không Xung đột (6 mẫu)',
    status: routingPassed === routingProbes.length ? 'PASS' : 'FAIL',
    metric: `${routingPassed}/${routingProbes.length} đúng đích`,
    detail:
      routingPassed === routingProbes.length
        ? '6/6 nhóm (Tâm lý ẩn, Budget, Quant, BCTC, Red-Team, Khái niệm) định tuyến độc lập 0 xung đột.'
        : `Lệch tuyến: ${routingMismatches.join(', ')}`,
  });

  // =========================================================================
  // PILLAR 4: PRIVACY_SECURITY (2 checks)
  // =========================================================================
  const syntheticPiiSample =
    'SĐT 0912.345.678 khóa sk-test1234567890abcdef123456 vốn 15.000.000đ mã FPT P/E 14.5';
  const piiProbe = maskPiiLocally(syntheticPiiSample, {
    enabled: true,
    maskEmails: true,
    rehydrateNonSecrets: true,
    customTerms: [],
  });
  const piiSelfTestOk =
    piiProbe.hadPii &&
    !piiProbe.maskedText.includes('0912.345.678') &&
    !piiProbe.maskedText.includes('sk-test1234567890abcdef123456') &&
    piiProbe.maskedText.includes('15.000.000đ') &&
    piiProbe.maskedText.includes('FPT') &&
    piiProbe.maskedText.includes('P/E 14.5');
  checks.push({
    id: 'privacy-pii-self-test',
    pillar: 'PRIVACY_SECURITY',
    title: 'Tự kiểm thử Lớp Ẩn danh PII cục bộ',
    status: piiSelfTestOk ? 'PASS' : 'FAIL',
    metric: piiSelfTestOk ? 'Che 2/2 • Giữ 3/3 số liệu' : 'Lỗi bộ lọc',
    detail: piiSelfTestOk
      ? 'Che chuẩn SĐT + API key giả lập, bảo toàn 100% 15.000.000đ, FPT & P/E 14.5.'
      : 'Phát hiện sai sót trong bộ che PII hoặc cắt nhầm số liệu tài chính.',
  });

  const leakedSecretCount = countRawSecretsInObject(rawMemorySource ?? normalizedVault);
  checks.push({
    id: 'privacy-vault-clean',
    pillar: 'PRIVACY_SECURITY',
    title: 'Quét rò rỉ Secret trong USER_MEMORY_PROFILE_V1',
    status: leakedSecretCount === 0 ? 'PASS' : 'FAIL',
    metric: `${leakedSecretCount} chuỗi bí mật thô`,
    detail:
      leakedSecretCount === 0
        ? '0 API key, mật khẩu hay số thẻ thô tồn tại trong hồ sơ trí nhớ.'
        : `Phát hiện ${leakedSecretCount} chuỗi nghi nhạy cảm trong Vault — nên làm sạch hoặc lưu lại Vault.`,
  });

  // =========================================================================
  // PILLAR 5: CACHE_PERF (1 check)
  // =========================================================================
  const cacheSnap = getSmartCacheSnapshot();
  const maxCacheKb = Math.round(SMART_CACHE_DEFAULT_MAX_BYTES / 1024);
  const cacheBoundsOk =
    cacheSnap.totalEntries <= SMART_CACHE_DEFAULT_MAX_ENTRIES &&
    cacheSnap.estimatedKb <= maxCacheKb;
  checks.push({
    id: 'cache-swr-bounds',
    pillar: 'CACHE_PERF',
    title: 'Smart Cache SWR & Giới hạn RAM LRU',
    status: cacheBoundsOk ? 'PASS' : 'WARN',
    metric: `${cacheSnap.totalEntries}/${SMART_CACHE_DEFAULT_MAX_ENTRIES} mục • Hit ${cacheSnap.hitRatePercent}%`,
    detail: `RAM ~${cacheSnap.estimatedKb} KB / ${maxCacheKb} KB • Stale fallback: ${cacheSnap.staleFallbacks} • Tiết kiệm ${cacheSnap.networkSaved} lượt mạng.`,
  });

  // =========================================================================
  // PILLAR 6: FACT_INTEGRITY (2 checks)
  // =========================================================================
  const sampleEvidence =
    '[FINANCIAL_ANALYSIS_RESULT: FPT | Doanh thu 12.500 tỷ | LNST 1.800 tỷ | ROE 18% | P/E 15]';
  const matchCheck = verifyAssistantResponse({
    scope: 'FINANCE',
    userMessage: 'Phân tích BCTC FPT',
    assistantText: 'FPT đạt doanh thu 12.500 tỷ, LNST 1.800 tỷ, ROE 18% và P/E 15.',
    evidenceText: sampleEvidence,
    sources: [{ engineTag: 'local:financial-analyzer', title: 'Financial Statement Analyzer' }],
    basisHint: 'LOCAL_COMPUTE',
  });
  const driftCheck = verifyAssistantResponse({
    scope: 'FINANCE',
    userMessage: 'Phân tích BCTC FPT',
    assistantText: 'FPT đạt doanh thu 12.500 tỷ nhưng ROE tới 42% và P/E 31.',
    evidenceText: sampleEvidence,
    sources: [{ engineTag: 'local:financial-analyzer', title: 'Financial Statement Analyzer' }],
    basisHint: 'LOCAL_COMPUTE',
  });
  const factSelfTestOk =
    matchCheck.level === 'VERIFIED_HIGH' &&
    driftCheck.warnings.some((w) => w.code === 'NUMERIC_MISMATCH');
  checks.push({
    id: 'fact-verify-self-test',
    pillar: 'FACT_INTEGRITY',
    title: 'Kiểm chứng Số liệu & Bắt Lệch (Fact Layer)',
    status: factSelfTestOk ? 'PASS' : 'FAIL',
    metric: factSelfTestOk ? 'Match HIGH • Drift Caught' : 'Lỗi hậu kiểm',
    detail: factSelfTestOk
      ? 'Xác nhận VERIFIED_HIGH khi khớp số liệu cục bộ và bắt chuẩn NUMERIC_MISMATCH khi lệch.'
      : 'Bộ đối khớp số liệu hoạt động chưa chuẩn xác.',
  });

  const oversizedPdf = `[DEEP_READER_CONTEXT: ${'BCTC chi tiết '.repeat(350)}]`;
  const oversizedMemory = `[MEMORY_SLICE: ${'Ghi chú cá nhân '.repeat(120)}]`;
  const criticalQuant = '[QUANT_CALC_RESULT: FV=154.874.142 VND | IRR=14.25% | ROE=18.0%]';
  const boundedOut = composeBoundedPhase2Context(
    [
      { priority: 'PERSONAL_MEMORY', content: oversizedMemory },
      { priority: 'PRIMARY_EVIDENCE', content: oversizedPdf },
      {
        priority: 'VERIFICATION_DIRECTIVE',
        content: '[FACT_VERIFICATION: Giữ đúng 100% số liệu cục bộ, cấm tự bịa.]',
      },
      { priority: 'CRITICAL_LOCAL_COMPUTE', content: criticalQuant },
    ],
    4800
  );
  const compoundBudgetOk =
    boundedOut.length <= 4800 &&
    boundedOut.includes('154.874.142 VND') &&
    boundedOut.includes('IRR=14.25%') &&
    boundedOut.includes('ROE=18.0%');
  checks.push({
    id: 'fact-compound-budget',
    pillar: 'FACT_INTEGRITY',
    title: 'Trần Ngữ cảnh Tổng hợp (<= 4800 ký tự)',
    status: compoundBudgetOk ? 'PASS' : 'FAIL',
    metric: `${boundedOut.length}/4800 ký tự`,
    detail: compoundBudgetOk
      ? 'Ưu tiên tuyệt đối CRITICAL_LOCAL_COMPUTE, cắt gọn ngữ cảnh phụ đúng trần 4800 ký tự.'
      : 'Trần ngữ cảnh tổng hợp vượt 4800 ký tự hoặc làm mất số liệu cục bộ.',
  });

  // =========================================================================
  // SCORING & SUMMARY
  // =========================================================================
  const passCount = checks.filter((c) => c.status === 'PASS').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;
  const failCount = checks.filter((c) => c.status === 'FAIL').length;

  const rawScore =
    checks.length > 0
      ? Math.round(((passCount * 1 + warnCount * 0.6) / checks.length) * 100)
      : 0;
  const score = Math.max(0, Math.min(100, rawScore));

  const overallStatus: AuditCheckStatus =
    failCount > 0 ? 'FAIL' : warnCount > 0 ? 'WARN' : 'PASS';

  return {
    version: 'v4.26',
    auditedAt,
    overallStatus,
    score,
    passCount,
    warnCount,
    failCount,
    checks,
    summary: {
      systemPromptWords,
      storageKeyCount: activeStorageKeys.length,
      memoryVaultBytes,
      sessionsBytes,
      trackedGraphNodes,
      budgetTxCount,
      cacheHitRatePct: cacheSnap.hitRatePercent,
      cacheEntries: cacheSnap.totalEntries,
      vercelFunctionSlots,
    },
  };
}

/**
 * Exports a strictly sanitized, PII-free & secret-free Phase 2 audit JSON string.
 * Contains 0 private chat messages, 0 PII, 0 API keys.
 */
export function buildSafeAuditExportJson(report: Phase2AuditReport): string {
  const safePayload = {
    app: 'Tomorrow',
    milestone: 'Day 30 — Phase 2 Finance & Intel Audit',
    version: report.version,
    auditedAt: report.auditedAt,
    overallStatus: report.overallStatus,
    score: report.score,
    passCount: report.passCount,
    warnCount: report.warnCount,
    failCount: report.failCount,
    summary: { ...report.summary },
    checks: (report.checks || []).map((c) => ({
      id: c.id,
      pillar: c.pillar,
      title: sanitizeForMemoryStorage(c.title),
      status: c.status,
      metric: sanitizeForMemoryStorage(c.metric),
      detail: sanitizeForMemoryStorage(c.detail),
    })),
  };

  return JSON.stringify(safePayload, null, 2);
}
