// services/phase3AuditService.ts — Tomorrow v4.41 (Day 45 — Phase 3 STEM Lab Audit Engine)
// 100% Local Pure TypeScript 6-Domain STEM Lab & Pyodide RAM Audit Engine (< 20ms, 0 AI tokens, 0 network calls).
// Runs identically in Browser/WKWebView and Node.js (train_simulator.js).

import type {
  ChatSession,
  StructuredMemoryVault,
  UserMemoryProfile,
} from '../types/chat';
import {
  SYSTEM_INSTRUCTION,
  composeBoundedSystemContext,
  resolveCrossPhasePrimaryRoute,
} from './aiService';
import { IMMUTABLE_STORAGE_KEYS } from './backupService';
import {
  buildMemoryContextSlice,
  migrateAndNormalizeVault,
} from './memoryVaultService';
import {
  countRawSecretsInObject,
  maskPiiLocally,
  sanitizeForMemoryStorage,
} from './piiMaskerService';
import {
  getPyodideMemoryTelemetry,
  getPyodideRamPolicy,
  validatePythonCode,
  type PyodideMemoryTelemetry,
} from './pyodideRuntimeService';
import {
  convertPhysicalUnit,
  solveProjectileMotion,
} from './physicsMechanicsService';
import { analyzePhysicsPlotIntent } from './physicsPlotRouter';
import {
  balanceChemicalEquation,
  calculateMolarMass,
} from './chemistryEngineService';
import { getAllElements } from './periodicTableService';
import { analyzeDnaRnaSequence } from './biologyRagService';
import { analyzeBiologyIntent } from './biologyRouter';
import {
  solveFilterAndResonance,
  solveOhmLaw,
} from './electronicsCalculatorService';
import {
  MCU_BOARD_LIST,
  buildWiringSchematic,
} from './mcuPinoutService';
import {
  classifyRunnableLanguage,
  validateSandboxCode,
} from './liveCodeSandboxService';
import {
  analyzeCodeComplexity,
  generateFlowchartMermaid,
} from './algorithmLabService';
import { detectRepoContextIntent } from './repoContextRouter';
import { transpileChemistryLatex } from './mathLatexService';
import { analyzePaperRagIntent } from './paperRagRouter';
import {
  BUILTIN_STEM_CHEATSHEET,
  createInitialSrsState,
  getAllLabFormulaEntries,
  getDueFlashcards,
  normalizeLabFormulaVault,
  reviewFlashcardSM2,
} from './labFormulaNotebookService';
import { EXPECTED_IMMUTABLE_KEYS, DEFAULT_VERCEL_FUNCTION_SLOTS } from './phase2AuditService';

export type Phase3AuditStatus = 'PASS' | 'WARN' | 'FAIL';

export interface Phase3AuditCheck {
  id: string;
  pillar: 'STEM_6_DOMAINS' | 'PYODIDE_RAM' | 'ROUTING_SECURITY' | 'INFRA_STORAGE';
  domainLabel?: string;
  title: string;
  status: Phase3AuditStatus;
  metric: string;
  detail: string;
}

export interface Phase3AuditReport {
  version: 'v4.41';
  auditedAt: string;
  overallStatus: Phase3AuditStatus;
  score: number;             // 0 - 100
  passCount: number;
  warnCount: number;
  failCount: number;
  domainCoverage: {
    passed: number;
    total: 6;
    domains: Array<{ id: string; label: string; status: Phase3AuditStatus; summary: string }>;
  };
  pyodideRam: PyodideMemoryTelemetry;
  summary: {
    systemPromptWords: number;
    compoundContextCapChars: number;
    storageKeyCount: number;
    vercelFunctionSlots: number;
    memoryVaultBytes: number;
    sessionsBytes: number;
    builtinFormulaCount: number;
    customFormulaCount: number;
    dueFlashcardsCount: number;
  };
  checks: Phase3AuditCheck[];
}

export interface Phase3AuditSnapshot {
  sessions?: ChatSession[];
  memoryProfile?: UserMemoryProfile | null;
  memoryVault?: StructuredMemoryVault | null;
  storageKeys?: readonly string[];
  vercelFunctionSlots?: number;
  systemInstructionText?: string;
  now?: number;
}

export const PHASE3_COMPOUND_CONTEXT_CAP_CHARS = 4800;
const VAULT_WARN_BYTES = 72 * 1024;
const VAULT_FAIL_BYTES = 160 * 1024;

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
 * Runs a comprehensive 4-pillar, 12-check Phase 3 STEM Lab & Pyodide RAM audit (< 20ms, 0 AI tokens, 0 network calls).
 */
export function runPhase3StemLabAudit(
  snapshot: Phase3AuditSnapshot = {}
): Phase3AuditReport {
  const nowMs = typeof snapshot.now === 'number' ? snapshot.now : Date.now();
  const auditedAt = new Date(nowMs).toISOString();
  const checks: Phase3AuditCheck[] = [];
  const domains: Array<{ id: string; label: string; status: Phase3AuditStatus; summary: string }> = [];

  const sessions: ChatSession[] = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
  const rawMemorySource = snapshot.memoryProfile || snapshot.memoryVault || null;
  const normalizedVault: StructuredMemoryVault = snapshot.memoryVault
    ? migrateAndNormalizeVault(snapshot.memoryVault)
    : migrateAndNormalizeVault(snapshot.memoryProfile || null);

  const labVault = normalizeLabFormulaVault(normalizedVault.labFormulaVault);
  const dueFlashcards = getDueFlashcards(getAllLabFormulaEntries(labVault), 'all', nowMs);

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
  const pyodideRam = getPyodideMemoryTelemetry();
  const ramPolicy = getPyodideRamPolicy();

  // =========================================================================
  // PILLAR 1: STEM_6_DOMAINS (6 executable local probes)
  // =========================================================================

  // Domain 1: Vật lý & Cơ học (Days 33–34)
  const unitConv = convertPhysicalUnit(72, 'km/h', 'm/s');
  const proj = solveProjectileMotion({ v0: 20, angleDeg: 45, g: 10 });
  const plotProbe = analyzePhysicsPlotIntent('/plot y = sin(x)');
  const physicsOk =
    unitConv.ok &&
    typeof unitConv.value === 'number' &&
    Math.abs(unitConv.value - 20) < 1e-4 &&
    proj.ok &&
    Boolean(proj.plotSeed) &&
    Boolean(plotProbe);
  const physicsSummary = physicsOk
    ? 'SI 72 km/h = 20 m/s • Ném xiên + plotSeed & Đồ thị SVG sẵn sàng'
    : 'Lỗi bộ giải Vật lý / đổi đơn vị SI hoặc Plotter';
  domains.push({
    id: 'physics_mech',
    label: 'Vật lý & Cơ học',
    status: physicsOk ? 'PASS' : 'FAIL',
    summary: physicsSummary,
  });
  checks.push({
    id: 'stem-domain-physics',
    pillar: 'STEM_6_DOMAINS',
    domainLabel: 'Vật lý & Cơ học',
    title: 'Môn 1 — Vật lý, Đổi đơn vị SI & Đồ thị SVG (Ngày 33–34)',
    status: physicsOk ? 'PASS' : 'FAIL',
    metric: physicsOk ? 'SI=20m/s • Plot OK' : 'Lỗi kiểm thử',
    detail: physicsSummary,
  });

  // Domain 2: Hóa học & Bảng tuần hoàn (Days 35–36)
  const h2o = calculateMolarMass('H2O');
  const nacl = calculateMolarMass('NaCl');
  const bal = balanceChemicalEquation('Fe + O2 -> Fe2O3');
  const ptableCount = getAllElements().length;
  const chemOk =
    h2o.ok &&
    Math.abs((h2o.molarMass || 0) - 18.015) < 0.05 &&
    nacl.ok &&
    Math.abs((nacl.molarMass || 0) - 58.44) < 0.1 &&
    bal.ok &&
    ptableCount === 118;
  const chemSummary = chemOk
    ? `M(H2O)=${h2o.molarMass?.toFixed(3)} • M(NaCl)=${nacl.molarMass?.toFixed(2)} • Cân bằng BigInt & ${ptableCount} nguyên tố`
    : 'Lỗi động cơ Hóa học / Bảng tuần hoàn 118 nguyên tố';
  domains.push({
    id: 'chemistry',
    label: 'Hóa học & Bảng tuần hoàn',
    status: chemOk ? 'PASS' : 'FAIL',
    summary: chemSummary,
  });
  checks.push({
    id: 'stem-domain-chemistry',
    pillar: 'STEM_6_DOMAINS',
    domainLabel: 'Hóa học',
    title: 'Môn 2 — Cân bằng PTHH, Mol & Bảng Tuần Hoàn 118 (Ngày 35–36)',
    status: chemOk ? 'PASS' : 'FAIL',
    metric: chemOk ? `H2O=${h2o.molarMass?.toFixed(3)} • 118 NT` : 'Lỗi kiểm thử',
    detail: chemSummary,
  });

  // Domain 3: Sinh học & Di truyền (Day 37)
  const dna = analyzeDnaRnaSequence('ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG');
  const pubmedRoute = analyzeBiologyIntent('/pubmed CRISPR Cas9 gene editing');
  const bioOk =
    dna.ok &&
    typeof dna.gcPercent === 'number' &&
    dna.gcPercent > 40 &&
    Boolean(dna.mRnaSequence) &&
    Boolean(pubmedRoute);
  const bioSummary = bioOk
    ? `DNA→mRNA/Protein cục bộ (GC=${dna.gcPercent?.toFixed(1)}%) & Router PubMed/NCBI sẵn sàng`
    : 'Lỗi công cụ DNA/RNA cục bộ hoặc Router PubMed/NCBI';
  domains.push({
    id: 'biology',
    label: 'Sinh học & PubMed',
    status: bioOk ? 'PASS' : 'FAIL',
    summary: bioSummary,
  });
  checks.push({
    id: 'stem-domain-biology',
    pillar: 'STEM_6_DOMAINS',
    domainLabel: 'Sinh học',
    title: 'Môn 3 — Sinh học Phân tử DNA/RNA & Router PubMed/NCBI (Ngày 37)',
    status: bioOk ? 'PASS' : 'FAIL',
    metric: bioOk ? `GC=${dna.gcPercent?.toFixed(1)}% • PubMed OK` : 'Lỗi kiểm thử',
    detail: bioSummary,
  });

  // Domain 4: Điện tử & Vi điều khiển MCU (Days 38–39)
  const ohm = solveOhmLaw({ V: 12, R: '1k' });
  const rc = solveFilterAndResonance({ mode: 'RC_LPF', R: '10k', C: '100n' });
  const mcuWiring = buildWiringSchematic('esp32_devkit', 'hc_sr04');
  const hasVoltageWarn =
    Boolean(mcuWiring.ok) &&
    Array.isArray(mcuWiring.warnings) &&
    mcuWiring.warnings.some((w) => /3\.3V|5V|phân áp/i.test(w));
  const elecOk =
    ohm.ok &&
    rc.ok &&
    MCU_BOARD_LIST.length === 5 &&
    hasVoltageWarn;
  const elecSummary = elecOk
    ? `Ohm/RC cục bộ + ${MCU_BOARD_LIST.length} bo mạch MCU + Cảnh báo áp 3.3V/5V hoạt động chuẩn`
    : 'Lỗi tính mạch điện tử hoặc cảnh báo 3.3V/5V MCU';
  domains.push({
    id: 'electronics_mcu',
    label: 'Điện tử & MCU',
    status: elecOk ? 'PASS' : 'FAIL',
    summary: elecSummary,
  });
  checks.push({
    id: 'stem-domain-electronics',
    pillar: 'STEM_6_DOMAINS',
    domainLabel: 'Điện tử & MCU',
    title: 'Môn 4 — Tính Mạch Ohm/RC/RLC & 5 Bo mạch MCU 3.3V/5V (Ngày 38–39)',
    status: elecOk ? 'PASS' : 'FAIL',
    metric: elecOk ? 'Ohm/RC • 5 MCU • 3.3V Guard' : 'Lỗi kiểm thử',
    detail: elecSummary,
  });

  // Domain 5: Tin học, Live Sandbox, Thuật toán & GitHub Repo (Days 40–42)
  const pyRunnable = classifyRunnableLanguage('python') === 'python';
  const jsRunnable = classifyRunnableLanguage('js') === 'javascript';
  const iframeGuardBlocks = !validateSandboxCode('javascript', 'window.parent.postMessage("x","*")').safe;
  const bigO = analyzeCodeComplexity('for i in range(n):\n    for j in range(n):\n        s += i * j', 'python');
  const flowMermaid = generateFlowchartMermaid('def f(n):\n    if n > 0:\n        return n\n    return 0', 'python');
  const repoProbe = detectRepoContextIntent('https://github.com/facebook/react giải thích kiến trúc');
  const csOk =
    pyRunnable &&
    jsRunnable &&
    iframeGuardBlocks &&
    bigO.ok &&
    bigO.timeWorst === 'O(n^2)' &&
    flowMermaid.ok &&
    flowMermaid.mermaidCode.includes('flowchart') &&
    repoProbe.matched &&
    repoProbe.route === 'GITHUB_REPO_READER';
  const csSummary = csOk
    ? 'Sandbox Py/JS + Tường lửa iframe + Big-O O(n²)/Mermaid + GitHub Repo Router sẵn sàng'
    : 'Lỗi Live Sandbox, Big-O/Mermaid hoặc GitHub Repo Router';
  domains.push({
    id: 'code_algo_repo',
    label: 'Code, Algo & Repo',
    status: csOk ? 'PASS' : 'FAIL',
    summary: csSummary,
  });
  checks.push({
    id: 'stem-domain-code',
    pillar: 'STEM_6_DOMAINS',
    domainLabel: 'Code / Algo / Repo',
    title: 'Môn 5 — Live Sandbox, Big-O/Mermaid & GitHub Repo Reader (Ngày 40–42)',
    status: csOk ? 'PASS' : 'FAIL',
    metric: csOk ? 'Sandbox • O(n²) • Repo OK' : 'Lỗi kiểm thử',
    detail: csSummary,
  });

  // Domain 6: Toán học, KaTeX, Paper RAG & Sổ tay Lab (Days 32, 43–44)
  const chemTex = transpileChemistryLatex('\\ce{H2SO4 + 2NaOH -> Na2SO4 + 2H2O}');
  const paperProbe = analyzePaperRagIntent('/arxiv 2303.08774');
  const sm2Sample = reviewFlashcardSM2(createInitialSrsState(nowMs), 'good', nowMs);
  const mathLabOk =
    !chemTex.includes('\\ce{') &&
    chemTex.includes('SO') &&
    Boolean(paperProbe) &&
    BUILTIN_STEM_CHEATSHEET.length >= 30 &&
    sm2Sample.intervalDays === 1 &&
    sm2Sample.easeFactor >= 1.3;
  const mathLabSummary = mathLabOk
    ? `KaTeX/\\ce + Router ArXiv/S2 + ${BUILTIN_STEM_CHEATSHEET.length} công thức cốt lõi & SM-2 chuẩn`
    : 'Lỗi KaTeX/\\ce, Paper RAG router hoặc Sổ tay Lab SM-2';
  domains.push({
    id: 'math_paper_lab',
    label: 'Toán, Paper & Sổ tay Lab',
    status: mathLabOk ? 'PASS' : 'FAIL',
    summary: mathLabSummary,
  });
  checks.push({
    id: 'stem-domain-math-lab',
    pillar: 'STEM_6_DOMAINS',
    domainLabel: 'Toán / Paper / Lab',
    title: 'Môn 6 — KaTeX Pro, ArXiv/S2 RAG & Sổ tay 30 Công thức SM-2 (Ngày 32, 43–44)',
    status: mathLabOk ? 'PASS' : 'FAIL',
    metric: mathLabOk ? `${BUILTIN_STEM_CHEATSHEET.length} CT • SM-2 • Paper OK` : 'Lỗi kiểm thử',
    detail: mathLabSummary,
  });

  // =========================================================================
  // PILLAR 2: PYODIDE_RAM (2 checks)
  // =========================================================================
  const policyValid =
    ramPolicy.idleTtlMs > 0 &&
    ramPolicy.idleTtlMs <= 300_000 &&
    ramPolicy.hiddenTabTtlMs > 0 &&
    ramPolicy.hiddenTabTtlMs <= 180_000 &&
    ramPolicy.softHeapLimitMb <= 280 &&
    ramPolicy.maxRunsBeforeRecycle <= 30 &&
    ramPolicy.gcEveryNRuns >= 1;

  let ramStatus: Phase3AuditStatus = 'PASS';
  if (!policyValid || pyodideRam.estimatedHeapMb > ramPolicy.softHeapLimitMb) {
    ramStatus = 'FAIL';
  } else if (
    pyodideRam.state !== 'IDLE' &&
    pyodideRam.estimatedHeapMb >= ramPolicy.softHeapLimitMb * 0.85
  ) {
    ramStatus = 'WARN';
  }

  checks.push({
    id: 'pyodide-ram-policy',
    pillar: 'PYODIDE_RAM',
    title: 'Chính sách RAM Pyodide WASM & Ngưỡng Heap WKWebView',
    status: ramStatus,
    metric:
      pyodideRam.state === 'IDLE'
        ? `IDLE • 0 MB / ${ramPolicy.softHeapLimitMb} MB`
        : `${pyodideRam.state} • ~${pyodideRam.estimatedHeapMb} MB / ${ramPolicy.softHeapLimitMb} MB`,
    detail: `Single-Worker lock • Idle TTL ${Math.round(ramPolicy.idleTtlMs / 1000)}s / Ẩn tab ${Math.round(ramPolicy.hiddenTabTtlMs / 1000)}s • GC mỗi ${ramPolicy.gcEveryNRuns} lượt • Tái chế sau ${ramPolicy.maxRunsBeforeRecycle} lượt.`,
  });

  const pyBlocksOs = !validatePythonCode('import os\nos.system("id")').safe;
  const pyBlocksSubproc = !validatePythonCode('import subprocess\nsubprocess.run(["ls"])').safe;
  const pyBlocksJs = !validatePythonCode('import js\njs.alert(1)').safe;
  const webBlocksParent = !validateSandboxCode('javascript', 'window.parent.location').safe;
  const webBlocksCookie = !validateSandboxCode('javascript', 'console.log(document.cookie)').safe;
  const webBlocksFetch = !validateSandboxCode('javascript', 'fetch("https://evil.example")').safe;
  const guardsOk =
    pyBlocksOs &&
    pyBlocksSubproc &&
    pyBlocksJs &&
    webBlocksParent &&
    webBlocksCookie &&
    webBlocksFetch;

  checks.push({
    id: 'pyodide-sandbox-guards',
    pillar: 'PYODIDE_RAM',
    title: 'Tường lửa Sandbox Python WASM & Live Iframe',
    status: guardsOk ? 'PASS' : 'FAIL',
    metric: guardsOk ? 'Chặn 6/6 mẫu thoát sandbox' : 'Lọt mẫu nguy hiểm',
    detail: guardsOk
      ? 'validatePythonCode chặn 100% os/subprocess/js; validateSandboxCode chặn 100% window.parent/document.cookie/fetch.'
      : 'Phát hiện lỗ hổng trong validatePythonCode hoặc validateSandboxCode.',
  });

  // =========================================================================
  // PILLAR 3: ROUTING_SECURITY (2 checks)
  // =========================================================================
  const routeProbes: Array<{ label: string; input: string; expected: string }> = [
    { label: 'MaskedSadness', input: 'ổn mà... k sao đâu :)', expected: 'FAST_COMPANION_PSYCH' },
    { label: 'StopSignal', input: 'okk', expected: 'FAST_COMPANION_PSYCH' },
    { label: 'Budget', input: 'sáng ăn phở 35k, cà phê 25k', expected: 'STUDENT_BUDGET' },
    { label: 'RedTeam', input: '/redteam vay margin mua cổ phiếu', expected: 'RED_TEAM_STRATEGY' },
    { label: 'Cheatsheet', input: '/cheatsheet vật lý', expected: 'LAB_NOTEBOOK' },
    { label: 'Paper', input: '/paper attention is all you need', expected: 'PAPER_RAG' },
    { label: 'Repo', input: '/repo https://github.com/facebook/react', expected: 'GITHUB_REPO' },
    { label: 'LiveRun', input: '/run print(2 + 2)', expected: 'LIVE_CODE_SANDBOX' },
    { label: 'Ohm', input: '/ohm V=12V R=1k', expected: 'ELECTRONICS_CALC' },
    { label: 'PubMed', input: '/pubmed CRISPR Cas9', expected: 'BIOLOGY_LAB' },
    { label: 'Chem', input: '/chem Fe + O2 -> Fe2O3', expected: 'CHEMISTRY_LAB' },
    { label: 'Plot', input: '/plot y = sin(x)', expected: 'PHYSICS_PLOT' },
  ];

  let routePassCount = 0;
  const routeFailures: string[] = [];
  for (const probe of routeProbes) {
    const res = resolveCrossPhasePrimaryRoute(probe.input);
    if (res.route === probe.expected) {
      routePassCount += 1;
    } else {
      routeFailures.push(`${probe.label}->${res.route}`);
    }
  }
  const routingOk = routePassCount === routeProbes.length;
  checks.push({
    id: 'routing-3phase-matrix',
    pillar: 'ROUTING_SECURITY',
    title: 'Ma trận Phân tuyến 3 Giai đoạn Không Xung đột',
    status: routingOk ? 'PASS' : 'FAIL',
    metric: `${routePassCount}/${routeProbes.length} đúng đích`,
    detail: routingOk
      ? '0 xung đột xuyên suốt GĐ 1 (tâm lý/buồn ẩn), GĐ 2 (Tài chính/Red-Team) và GĐ 3 (6 môn STEM).'
      : `Lệch tuyến: ${routeFailures.join(', ')}`,
  });

  const piiMixedSample =
    'SĐT 0912.345.678 token ghp_AbCdEfGhIjKlMnOpQrStUvWxYz123456 key sk-test1234567890abcdef123456 vốn 15.000.000đ mạch ESP32 10kΩ mã 2303.08774 chất \\ce{H2O}';
  const piiMaskRes = maskPiiLocally(piiMixedSample, {
    enabled: true,
    maskEmails: true,
    rehydrateNonSecrets: true,
    customTerms: [],
  });
  const piiSelfTestOk =
    piiMaskRes.hadPii &&
    !piiMaskRes.maskedText.includes('0912.345.678') &&
    !piiMaskRes.maskedText.includes('ghp_AbCdEfGhIjKlMnOpQrStUvWxYz123456') &&
    !piiMaskRes.maskedText.includes('sk-test1234567890abcdef123456') &&
    piiMaskRes.maskedText.includes('15.000.000đ') &&
    piiMaskRes.maskedText.includes('ESP32') &&
    piiMaskRes.maskedText.includes('10kΩ') &&
    piiMaskRes.maskedText.includes('2303.08774') &&
    piiMaskRes.maskedText.includes('\\ce{H2O}');
  const leakedSecretsCount = countRawSecretsInObject(rawMemorySource ?? normalizedVault);
  const securityOk = piiSelfTestOk && leakedSecretsCount === 0;

  checks.push({
    id: 'security-pii-and-vault',
    pillar: 'ROUTING_SECURITY',
    title: 'Bảo mật PII GĐ 1–3 & Quét rò rỉ Secret trong Vault',
    status: securityOk ? 'PASS' : 'FAIL',
    metric: securityOk ? 'Che 3/3 • Giữ 5/5 STEM/Fin • 0 rò rỉ' : `Rò rỉ=${leakedSecretsCount}`,
    detail: securityOk
      ? 'Che chuẩn SĐT + GitHub token + API key; bảo toàn 15.000.000đ, ESP32, 10kΩ, 2303.08774, \\ce{H2O}; 0 secret thô trong USER_MEMORY_PROFILE_V1.'
      : 'Phát hiện lỗi che PII hoặc tồn tại chuỗi bí mật thô trong hồ sơ trí nhớ.',
  });

  // =========================================================================
  // PILLAR 4: INFRA_STORAGE (2 checks)
  // =========================================================================
  const keysExact5 =
    activeStorageKeys.length === EXPECTED_IMMUTABLE_KEYS.length &&
    EXPECTED_IMMUTABLE_KEYS.every((k) => activeStorageKeys.includes(k));
  const promptBudgetOk = systemPromptWords > 0 && systemPromptWords < 450;
  const slotsOk = vercelFunctionSlots <= 6;

  const compoundTest = composeBoundedSystemContext(
    [
      { priority: 'CRITICAL_LOCAL_COMPUTE', content: '[PYODIDE_STEM_RESULT: roots=[2,3] | det=10]' },
      { priority: 'PRIMARY_EVIDENCE', content: `[ACADEMIC_PAPER_RAG_CONTEXT: ${'paper abstract '.repeat(260)}]` },
      { priority: 'VERIFICATION_DIRECTIVE', content: '[FACT_GUARD: Giữ đúng số liệu cục bộ.]' },
      { priority: 'PERSONAL_MEMORY', content: `[MEMORY_SLICE: ${'memory note '.repeat(240)}]` },
    ],
    PHASE3_COMPOUND_CONTEXT_CAP_CHARS
  );
  const compoundCapOk =
    compoundTest.length <= PHASE3_COMPOUND_CONTEXT_CAP_CHARS &&
    compoundTest.includes('roots=[2,3]');
  const infraOk = keysExact5 && promptBudgetOk && slotsOk && compoundCapOk;

  checks.push({
    id: 'infra-budget-and-locks',
    pillar: 'INFRA_STORAGE',
    title: 'Khóa Hạ tầng: Prompt < 450 từ, Cap 4800c, 5 Keys & Slots',
    status: infraOk ? 'PASS' : 'FAIL',
    metric: `${systemPromptWords}/450 từ • ${activeStorageKeys.length} keys • ${vercelFunctionSlots}/12 slots`,
    detail: infraOk
      ? `SYSTEM_INSTRUCTION=${systemPromptWords} từ (<450), Compound Cap=${compoundTest.length}/${PHASE3_COMPOUND_CONTEXT_CAP_CHARS}c, đúng 5 khóa AsyncStorage & ${vercelFunctionSlots}/12 Vercel functions.`
      : 'Phát hiện vi phạm ngưỡng SYSTEM_INSTRUCTION, Compound Cap, khóa AsyncStorage hoặc Vercel slots.',
  });

  // Check labFormulaVault isolation from buildMemoryContextSlice & 0 Sandbox srcDoc/logs in CHAT_SESSIONS_V2
  const vaultWithProbeFormula: StructuredMemoryVault = {
    ...normalizedVault,
    labFormulaVault: {
      ...labVault,
      entries: [
        ...labVault.entries,
        {
          id: 'probe-isolation-only',
          domain: 'physics_mech',
          title: 'PROBE_ISOLATION_FORMULA_SENTINEL',
          formula: 'F = m a',
          formulaKind: 'latex',
          tags: ['probe'],
          createdAt: nowMs,
          updatedAt: nowMs,
          srs: createInitialSrsState(nowMs),
        },
      ],
    },
  };
  const memSlice = buildMemoryContextSlice(vaultWithProbeFormula, {
    persona: 'JARVIS_LAB',
    domain: 'STEM_PHYSICS_MECHANICS',
    intentMode: 'EXPERT_JARVIS',
  });
  const labIsolatedOk = !memSlice.includes('PROBE_ISOLATION_FORMULA_SENTINEL');

  let leakedSandboxFields = 0;
  for (const sess of sessions) {
    for (const msg of sess.messages || []) {
      const anyMsg = msg as unknown as Record<string, unknown>;
      if ('srcDoc' in anyMsg && anyMsg.srcDoc) leakedSandboxFields += 1;
      if ('sandboxLogs' in anyMsg && anyMsg.sandboxLogs) leakedSandboxFields += 1;
      if (anyMsg.liveSandboxResult && typeof anyMsg.liveSandboxResult === 'object') {
        const sb = anyMsg.liveSandboxResult as Record<string, unknown>;
        if (sb.srcDoc || sb.logs) leakedSandboxFields += 1;
      }
    }
  }

  let storageStatus: Phase3AuditStatus = 'PASS';
  if (!labIsolatedOk || leakedSandboxFields > 0 || memoryVaultBytes > VAULT_FAIL_BYTES) {
    storageStatus = 'FAIL';
  } else if (memoryVaultBytes > VAULT_WARN_BYTES) {
    storageStatus = 'WARN';
  }

  checks.push({
    id: 'storage-lab-isolation-hygiene',
    pillar: 'INFRA_STORAGE',
    title: 'Cách ly Sổ tay Lab (0 Token) & Chống Phình AsyncStorage',
    status: storageStatus,
    metric: `Vault ${formatKb(memoryVaultBytes)} • Chat ${formatKb(sessionsBytes)}`,
    detail:
      storageStatus === 'PASS'
        ? `labFormulaVault (${labVault.entries.length} tùy chỉnh) tách biệt 100% khỏi buildMemoryContextSlice; 0 srcDoc/raw logs Sandbox trong ${sessions.length} phiên chat.`
        : `Cảnh báo lưu trữ: labIsolated=${labIsolatedOk}, sandboxLeaks=${leakedSandboxFields}, vault=${formatKb(memoryVaultBytes)}.`,
  });

  // =========================================================================
  // SCORING & REPORT ASSEMBLY
  // =========================================================================
  const passCount = checks.filter((c) => c.status === 'PASS').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;
  const failCount = checks.filter((c) => c.status === 'FAIL').length;
  const domainsPassed = domains.filter((d) => d.status === 'PASS').length;

  const rawScore =
    checks.length > 0
      ? Math.round(((passCount * 1 + warnCount * 0.6) / checks.length) * 100)
      : 0;
  const score = Math.max(0, Math.min(100, rawScore));

  const overallStatus: Phase3AuditStatus =
    failCount > 0 ? 'FAIL' : warnCount > 0 ? 'WARN' : 'PASS';

  return {
    version: 'v4.41',
    auditedAt,
    overallStatus,
    score,
    passCount,
    warnCount,
    failCount,
    domainCoverage: {
      passed: domainsPassed,
      total: 6,
      domains,
    },
    pyodideRam,
    summary: {
      systemPromptWords,
      compoundContextCapChars: PHASE3_COMPOUND_CONTEXT_CAP_CHARS,
      storageKeyCount: activeStorageKeys.length,
      vercelFunctionSlots,
      memoryVaultBytes,
      sessionsBytes,
      builtinFormulaCount: BUILTIN_STEM_CHEATSHEET.length,
      customFormulaCount: labVault.entries.length,
      dueFlashcardsCount: dueFlashcards.length,
    },
    checks,
  };
}

/**
 * Exports a strictly sanitized, PII-free & secret-free Day 45 Phase 3 STEM Lab audit JSON string.
 * Contains 0 private chat messages, 0 PII, 0 API keys.
 */
export function buildSafePhase3AuditExportJson(report: Phase3AuditReport): string {
  const safePayload = {
    app: 'Tomorrow',
    milestone: 'Day 45 — Phase 3 6-Domain STEM Lab Audit & Pyodide RAM Optimization',
    version: report.version,
    auditedAt: report.auditedAt,
    overallStatus: report.overallStatus,
    score: report.score,
    passCount: report.passCount,
    warnCount: report.warnCount,
    failCount: report.failCount,
    domainCoverage: {
      passed: report.domainCoverage.passed,
      total: report.domainCoverage.total,
      domains: (report.domainCoverage.domains || []).map((d) => ({
        id: d.id,
        label: sanitizeForMemoryStorage(d.label),
        status: d.status,
        summary: sanitizeForMemoryStorage(d.summary),
      })),
    },
    pyodideRam: { ...report.pyodideRam },
    summary: { ...report.summary },
    checks: (report.checks || []).map((c) => ({
      id: c.id,
      pillar: c.pillar,
      ...(c.domainLabel ? { domainLabel: sanitizeForMemoryStorage(c.domainLabel) } : {}),
      title: sanitizeForMemoryStorage(c.title),
      status: c.status,
      metric: sanitizeForMemoryStorage(c.metric),
      detail: sanitizeForMemoryStorage(c.detail),
    })),
  };

  return JSON.stringify(safePayload, null, 2);
}
