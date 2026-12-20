// services/liveCodeRouter.ts — Tomorrow v4.36 (Day 40 — Phase 3 STEM Lab)
// Deterministic (< 2ms, 0-token) Explicit Live Code Sandbox Router (/js, /run, /sandbox)
// with Zero-Collision Exclusion Guard protecting Day 31-39 STEM tools, Finance & Companion Empathy.

import {
  classifyRunnableLanguage,
  runSandboxCode,
  type SandboxExecutionResult,
  type SandboxLanguage,
  type SandboxRunOptions,
} from './liveCodeSandboxService';

export interface LiveCodeRouterContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
  hasPhysicsMatch?: boolean;
  hasPlotMatch?: boolean;
  hasChemistryCalcMatch?: boolean;
  hasMoleculeViewMatch?: boolean;
  hasBioMatch?: boolean;
  hasElectronicsMatch?: boolean;
  hasMcuMatch?: boolean;
}

export interface LiveCodeEvidenceSource {
  source: string;
  tier: 1;
  category: 'LOCAL_CODE_SANDBOX';
  engineTag: 'local:live-code-sandbox';
  title: string;
}

export interface LiveCodeRouteDecision {
  shouldRun: boolean;
  openModal?: boolean;
  modalTab?: 'python' | 'javascript' | 'web';
  isExplicitCommand?: boolean;
  language?: SandboxLanguage;
  code?: string;
  reason?: string;
  evidenceSource?: LiveCodeEvidenceSource;
}

export interface LiveCodeExecutionOutput {
  decision: LiveCodeRouteDecision;
  result: SandboxExecutionResult;
  contextTag: string;
  directReply: string;
  evidenceSource: LiveCodeEvidenceSource;
}

export const LIVE_SANDBOX_EVIDENCE_SOURCE: LiveCodeEvidenceSource = {
  source: 'Live Code Sandbox (Local)',
  tier: 1,
  category: 'LOCAL_CODE_SANDBOX',
  engineTag: 'local:live-code-sandbox',
  title: 'Live Code Sandbox (Pyodide WASM / Isolated Iframe)',
};

// ============================================================================
// 1. EXPLICIT COMMAND DETECTION & ZERO-COLLISION FIREWALL
// ============================================================================

export function isExplicitLiveCodeCommand(text: string): boolean {
  return /^\s*\/(?:js|run|sandbox)\b/i.test(text || '');
}

const PROTECTED_OTHER_COMMANDS_REGEX =
  /^\s*\/(?:py|sympy|solve|unit|physics|phys|mech|plot|graph|balance|canbang|pubchem|chem|ptable|element|mol|molecule|smiles|pubmed|ncbi|gene|bio|dna|rna|ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics|mcu|pinout|wire|wiring|noiday|schematic|block|briefing|chart|budget|redteam)\b/i;

function extractFencedCode(body: string): { lang: string; code: string } | null {
  const match = (body || '').match(/```([a-zA-Z0-9_+-]*)\s*\n([\s\S]*?)```/);
  if (!match) return null;
  return {
    lang: (match[1] || '').trim(),
    code: (match[2] || '').trim(),
  };
}

function stripOptionalInlineBackticks(code: string): string {
  const trimmed = (code || '').trim();
  if (trimmed.startsWith('`') && trimmed.endsWith('`') && !trimmed.startsWith('```') && trimmed.length >= 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

// ============================================================================
// 2. MAIN ROUTER (< 2ms, 0-TOKEN)
// ============================================================================

export function routeLiveCodeQuery(
  userText: string,
  context: LiveCodeRouterContext = {}
): LiveCodeRouteDecision {
  const raw = (userText || '').trim();
  if (!raw) {
    return { shouldRun: false, reason: 'EMPTY_INPUT' };
  }

  // Zero-collision guard for Day 31–39 STEM & Finance slash commands
  if (PROTECTED_OTHER_COMMANDS_REGEX.test(raw)) {
    return { shouldRun: false, reason: 'OTHER_EXPLICIT_COMMAND_PROTECTED' };
  }

  // Exclusion guard: never fire on casual / emotional / stop / ping turns
  if (
    !isExplicitLiveCodeCommand(raw) ||
    context.personaMode === 'COMPANION_MIRROR' ||
    context.psychState === 'MASKED_SADNESS' ||
    context.intentMode === 'STOP_SIGNAL' ||
    context.intentMode === 'PING'
  ) {
    if (!isExplicitLiveCodeCommand(raw)) {
      return { shouldRun: false, reason: 'NOT_EXPLICIT_SANDBOX_COMMAND' };
    }
    // Even if user explicitly typed a slash command, respect STOP/PING/MASKED_SADNESS guards when passed explicitly
    if (
      context.personaMode === 'COMPANION_MIRROR' ||
      context.psychState === 'MASKED_SADNESS' ||
      context.intentMode === 'STOP_SIGNAL' ||
      context.intentMode === 'PING'
    ) {
      return { shouldRun: false, reason: 'COMPANION_OR_STOP_GUARD' };
    }
  }

  // 1) /sandbox -> open 0-token LiveCodeSandboxModal directly
  const sandboxMatch = raw.match(/^\s*\/sandbox(?:\s+(python|py|js|javascript|html|css|svg|web))?\s*$/i);
  if (sandboxMatch) {
    const arg = (sandboxMatch[1] || '').toLowerCase();
    const modalTab: 'python' | 'javascript' | 'web' =
      arg === 'py' || arg === 'python'
        ? 'python'
        : arg === 'html' || arg === 'css' || arg === 'svg' || arg === 'web'
          ? 'web'
          : 'javascript';
    return {
      shouldRun: true,
      openModal: true,
      modalTab,
      isExplicitCommand: true,
      reason: 'OPEN_SANDBOX_MODAL',
    };
  }

  // 2) /js <code> -> immediate JS sandbox execution
  const jsMatch = raw.match(/^\s*\/js\b\s*([\s\S]+)$/i);
  if (jsMatch) {
    const body = (jsMatch[1] || '').trim();
    const fenced = extractFencedCode(body);
    const code = fenced ? fenced.code : stripOptionalInlineBackticks(body);
    if (!code) {
      return { shouldRun: false, reason: 'EMPTY_JS_CODE' };
    }
    return {
      shouldRun: true,
      isExplicitCommand: true,
      language: 'javascript',
      code,
      evidenceSource: LIVE_SANDBOX_EVIDENCE_SOURCE,
    };
  }

  // 3) /run <lang> <code> OR /run ```lang ... ```
  const runMatch = raw.match(/^\s*\/run\b\s*([\s\S]+)$/i);
  if (runMatch) {
    const body = (runMatch[1] || '').trim();
    const fenced = extractFencedCode(body);
    if (fenced) {
      const lang = classifyRunnableLanguage(fenced.lang, fenced.code);
      if (!lang || !fenced.code) {
        return { shouldRun: false, reason: 'UNSUPPORTED_RUN_LANGUAGE' };
      }
      return {
        shouldRun: true,
        isExplicitCommand: true,
        language: lang,
        code: fenced.code,
        evidenceSource: LIVE_SANDBOX_EVIDENCE_SOURCE,
      };
    }

    const tokenMatch = body.match(/^([a-zA-Z0-9_+-]+)\s+([\s\S]+)$/);
    if (tokenMatch) {
      const rawLang = tokenMatch[1];
      const code = stripOptionalInlineBackticks(tokenMatch[2]);
      const lang = classifyRunnableLanguage(rawLang, code);
      if (!lang || !code) {
        return { shouldRun: false, reason: 'UNSUPPORTED_RUN_LANGUAGE' };
      }
      return {
        shouldRun: true,
        isExplicitCommand: true,
        language: lang,
        code,
        evidenceSource: LIVE_SANDBOX_EVIDENCE_SOURCE,
      };
    }
  }

  return { shouldRun: false, reason: 'UNPARSEABLE_SANDBOX_CMD' };
}

// ============================================================================
// 3. COMPACT CONTEXT TAG (<= 1000 CHARS) & RUN HELPER
// ============================================================================

export function buildLiveSandboxContextTag(result: SandboxExecutionResult): string {
  const parts: string[] = [
    `lang=${result.language}`,
    `engine=${result.engine}`,
    `ok=${result.ok}`,
    `ms=${result.executionMs}`,
  ];

  if (result.timedOut) {
    parts.push('timedOut=true');
  }
  if (result.blockedReason) {
    parts.push(`blocked="${result.blockedReason.slice(0, 160)}"`);
  }
  if (result.returnValue) {
    parts.push(`return="${result.returnValue.replace(/\s+/g, ' ').slice(0, 180)}"`);
  }
  if (result.stdout && result.stdout.trim()) {
    parts.push(`stdout="${result.stdout.replace(/\s+/g, ' ').trim().slice(0, 280)}"`);
  }
  if (result.stderr && result.stderr.trim()) {
    parts.push(`stderr="${result.stderr.replace(/\s+/g, ' ').trim().slice(0, 220)}"`);
  } else if (result.error && !result.blockedReason) {
    parts.push(`error="${result.error.replace(/\s+/g, ' ').slice(0, 200)}"`);
  }
  if (result.hasVisualPreview) {
    parts.push('visualPreview=ready');
  }
  parts.push(
    'RULE: Giữ nguyên chính xác kết quả thực thi thật từ Sandbox trên, không tự bịa output khác.'
  );

  const tag = `[LIVE_SANDBOX_RESULT: ${parts.join(' | ')}]`;
  if (tag.length <= 1000) return tag;
  return `${tag.slice(0, 994)}...]`;
}

export function buildDirectSandboxReply(
  language: SandboxLanguage,
  code: string,
  result: SandboxExecutionResult
): string {
  const engineLabel = result.engine === 'PYODIDE_WASM' ? 'Pyodide WASM' : 'Isolated JS/Web Sandbox';
  if (!result.ok) {
    const reason = result.blockedReason || result.error || result.stderr || 'Lỗi thực thi không xác định.';
    return `▶ **Live Code Sandbox (${language.toUpperCase()} • ${engineLabel})**\n\n> ⚠️ ${reason}\n\n\`\`\`${language}\n${code}\n\`\`\``;
  }

  if (result.hasVisualPreview) {
    return `▶ **Live Code Sandbox (${language.toUpperCase()} • ${engineLabel} • ${result.executionMs}ms)**\n\nĐã kiểm duyệt an toàn CSP & sẵn sàng xem trước trực tiếp — bấm **▶ Chạy thử** trên khối mã bên dưới để mở khung Preview:\n\n\`\`\`${language}\n${code}\n\`\`\``;
  }

  const outputLines: string[] = [];
  if (result.stdout.trim()) {
    outputLines.push(result.stdout.trim());
  }
  if (result.returnValue && result.returnValue.trim() && !result.stdout.includes(result.returnValue.trim())) {
    outputLines.push(`=> ${result.returnValue.trim()}`);
  }
  const outputBlock =
    outputLines.length > 0
      ? `\`\`\`text\n${outputLines.join('\n').slice(0, 1200)}\n\`\`\``
      : '*(Thực thi hoàn tất, không có dòng log nào in ra)*';

  return `▶ **Live Code Sandbox (${language.toUpperCase()} • ${engineLabel} • ${result.executionMs}ms)**\n\n${outputBlock}`;
}

export async function executeLiveCodeRoute(
  decision: LiveCodeRouteDecision,
  options: SandboxRunOptions = {}
): Promise<LiveCodeExecutionOutput | null> {
  if (!decision.shouldRun || decision.openModal || !decision.language || !decision.code) {
    return null;
  }

  const result = await runSandboxCode(decision.language, decision.code, options);
  const contextTag = buildLiveSandboxContextTag(result);
  const directReply = buildDirectSandboxReply(decision.language, decision.code, result);

  return {
    decision,
    result,
    contextTag,
    directReply,
    evidenceSource: decision.evidenceSource || LIVE_SANDBOX_EVIDENCE_SOURCE,
  };
}
