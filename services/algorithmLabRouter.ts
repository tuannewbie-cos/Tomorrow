// services/algorithmLabRouter.ts — Tomorrow v4.37 (Day 41 — Phase 3 STEM Lab)
// Deterministic (< 2ms, 0-token) Algorithm & Complexity Lab Router
// Supports /bigo, /trace, /flow, /ds, /algo & high-confidence NL with strict Zero-Collision Exclusion Guards.
// Guarantees serialized ChatMessage metadata <= 1200 bytes (NEVER stores trace frames[] or SVG strings).

import {
  analyzeCodeComplexity,
  buildDataStructureVisual,
  generateFlowchartMermaid,
  lookupAlgorithmInCatalog,
  traceAlgorithmSteps,
  type ComplexityClass,
  type ComplexityReport,
  type DataStructureKind,
  type DataStructureVisualResult,
  type FlowchartResult,
  type TraceInputSpec,
  type TracePresetId,
  type TraceResult,
} from './algorithmLabService';

export type AlgorithmLabKind = 'bigo' | 'trace' | 'flowchart' | 'ds';

export interface AlgorithmLabRouterContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
  hasNewsOrMarketMatch?: boolean;
  hasPhysicsMatch?: boolean;
  hasPlotMatch?: boolean;
  hasChemistryCalcMatch?: boolean;
  hasMoleculeViewMatch?: boolean;
  hasBioMatch?: boolean;
  hasElectronicsMatch?: boolean;
  hasMcuMatch?: boolean;
  hasLiveSandboxMatch?: boolean;
}

export interface AlgorithmLabEvidenceSource {
  source: 'Local Algorithm & Complexity Lab';
  tier: 1;
  category: 'LOCAL_ALGO_LAB';
  engineTag: 'local:algorithm-lab';
  title: string;
}

export const ALGORITHM_LAB_EVIDENCE_SOURCE: AlgorithmLabEvidenceSource = {
  source: 'Local Algorithm & Complexity Lab',
  tier: 1,
  category: 'LOCAL_ALGO_LAB',
  engineTag: 'local:algorithm-lab',
  title: 'Local Algorithm & Complexity Lab',
};

/**
 * Compact persisted metadata saved inside ChatMessage.algorithmLabMeta.
 * Strictly capped <= 1200 bytes JSON (never includes frames[] or SVG markup).
 */
export interface AlgorithmLabCompactMeta {
  kind: AlgorithmLabKind;
  title: string;
  timeComplexity?: string;
  spaceComplexity?: string;
  dominantClass?: ComplexityClass;
  presetId?: TracePresetId;
  dsKind?: DataStructureKind;
  language?: string;
  inputSummary: string;
  mermaidPreview?: string; // <= 450 chars
  codePreview?: string; // <= 320 chars for 1-click re-hydration / opening in modal
}

export interface AlgorithmLabRunPayload {
  kind: AlgorithmLabKind;
  title: string;
  complexityReport?: ComplexityReport;
  flowchartResult?: FlowchartResult;
  dsResult?: DataStructureVisualResult;
  traceResult?: TraceResult;
  sourceCode?: string;
  language?: string;
}

export interface AlgorithmLabRouteDecision {
  shouldHandle: boolean;
  openModal?: boolean;
  modalTab?: 'bigo' | 'trace' | 'ds';
  isExplicitCommand?: boolean;
  pureLocalExec?: boolean;
  kind?: AlgorithmLabKind;
  payload?: AlgorithmLabRunPayload;
  compactMeta?: AlgorithmLabCompactMeta;
  contextTag?: string;
  directReply?: string;
  evidenceSource?: AlgorithmLabEvidenceSource;
  reason?: string;
}

// ============================================================================
// 1. EXCLUSION GUARDS (ZERO-COLLISION WITH DAY 1–40 & COMPANION EMPATHY)
// ============================================================================

function foldVi(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isExplicitAlgorithmLabCommand(text: string): boolean {
  return /^\s*\/(?:bigo|trace|flow|ds|algo)\b/i.test(text || '');
}

const OTHER_PROTECTED_COMMANDS_REGEX =
  /^\s*\/(?:py|sympy|solve|unit|physics|phys|mech|plot|graph|balance|canbang|pubchem|chem|ptable|element|mol|molecule|smiles|pubmed|ncbi|gene|bio|dna|rna|ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics|mcu|pinout|wire|wiring|noiday|schematic|block|js|run|sandbox|briefing|chart|budget|redteam)\b/i;

const EMOTIONAL_OR_CASUAL_NOISE_REGEX =
  /(?:dau oc.*roi nhu to vo|roi nhu to vo|theo doi lich hoc|buon qua|met qua|chan qua|stress|ap luc|co don|tu ky|kiet suc|chia tay|khoc|ngu ngon|an com chua|:\(|T_T|😭|😢)/i;

const FINANCE_OR_OTHER_STEM_NL_REGEX =
  /(?:\b(?:co phieu|chung khoan|vn-?index|vnindex|gia vang|sjc|bitcoin|btc|eth|crypto|lai suat|dau tu|chi \d+\s*k|tiet kiem|ngan sach|bctc|dcf|npv|irr|pubmed|pmid|ncbi|hardy[\s-]*weinberg|bang tuan hoan|pubchem|smiles|can bang phuong trinh|khoi luong mol|tinh ph\b|nem xien|suvat|dinh luat ohm|vach mau dien tro|pinout|esp32|arduino|stm32)\b)/i;

// ============================================================================
// 2. INPUT PARSERS FOR /trace, /ds, /bigo, /flow
// ============================================================================

function extractFencedCodeBlock(text: string): { lang: string; code: string } | null {
  const match = (text || '').match(/```([a-zA-Z0-9_+-]*)\s*\n([\s\S]*?)```/);
  if (!match) return null;
  return {
    lang: (match[1] || '').trim(),
    code: (match[2] || '').trim(),
  };
}

function resolveTracePreset(text: string): TracePresetId | null {
  const f = foldVi(text);
  if (/(?:binary[\s_-]*search|tim kiem nhi phan|nhi phan|bsearch)/.test(f)) return 'binary_search';
  if (/(?:bubble[\s_-]*sort|noi bot)/.test(f)) return 'bubble_sort';
  if (/(?:insertion[\s_-]*sort|sap xep chen)/.test(f)) return 'insertion_sort';
  if (/(?:quick[\s_-]*sort|quicksort|sap xep nhanh|qsort)/.test(f)) return 'quick_sort';
  if (/(?:\bbfs\b|breadth[\s_-]*first|chieu rong)/.test(f)) return 'bfs_graph';
  if (/(?:dijkstra|duong di ngan nhat)/.test(f)) return 'dijkstra';
  return null;
}

function parseTraceInputFromText(text: string): TraceInputSpec {
  const spec: TraceInputSpec = {};
  const arrMatch = text.match(/\[([^\]]+)\]/);
  if (arrMatch) {
    const nums = arrMatch[1]
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (nums.length > 0) spec.array = nums.slice(0, 12);
  }
  const targetMatch = text.match(/(?:target|tim|find|x|k)\s*[=:]?\s*(-?\d+(?:\.\d+)?)/i);
  if (targetMatch) {
    spec.target = Number(targetMatch[1]);
  }
  const startMatch = text.match(/(?:start|tu|from)\s*[=:]?\s*([A-Za-z0-9_]+)/i);
  if (startMatch) {
    spec.startNode = startMatch[1].toUpperCase();
  }
  if (/[A-Za-z0-9_]+\s*(?:->|-)\s*[A-Za-z0-9_]+/.test(text)) {
    const edgeParts = text.match(/[A-Za-z0-9_]+\s*(?:->|-)\s*[A-Za-z0-9_]+(?:\s*[:=]\s*\d+(?:\.\d+)?)?/g);
    if (edgeParts && edgeParts.length >= 2) {
      spec.graphEdges = edgeParts.join(', ');
    }
  }
  return spec;
}

function resolveDsKind(text: string): DataStructureKind | null {
  const f = foldVi(text);
  if (/\b(?:bst|binary[\s_-]*search[\s_-]*tree|cay nhi phan tim kiem|cay bst)\b/.test(f)) return 'bst';
  if (/\b(?:min[\s_-]*heap|max[\s_-]*heap|heap|cay dong)\b/.test(f)) return 'heap';
  if (/\b(?:linked[\s_-]*list|danh sach lien ket|dslk)\b/.test(f)) return 'linked_list';
  if (/\b(?:stack|ngan xep)\b/.test(f)) return 'stack';
  if (/\b(?:queue|hang doi)\b/.test(f)) return 'queue';
  if (/\b(?:graph|do thi)\b/.test(f)) return 'graph';
  if (/\b(?:array|mang)\b/.test(f)) return 'array';
  return null;
}

function stripDsKeywordsForInput(raw: string): string {
  return (raw || '')
    .replace(/^\s*\/(?:ds|algo)\b/i, '')
    .replace(
      /\b(?:bst|binary[\s_-]*search[\s_-]*tree|min[\s_-]*heap|max[\s_-]*heap|heap|linked[\s_-]*list|stack|queue|graph|array|ve|cay|danh sach lien ket|ngan xep|hang doi|do thi|mang|truc quan|mo phong|voi|gom|du lieu)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================================
// 3. COMPACT METADATA SERIALIZER (HARD CAP <= 1200 BYTES) & CONTEXT TAG
// ============================================================================

function byteLengthUtf8(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return unescape(encodeURIComponent(str)).length;
}

export function serializeAlgorithmLabMeta(
  payload: AlgorithmLabRunPayload
): AlgorithmLabCompactMeta {
  let mermaidPreview: string | undefined;
  if (payload.flowchartResult?.mermaidCode) {
    mermaidPreview = payload.flowchartResult.mermaidCode.slice(0, 450);
  } else if (payload.dsResult?.mermaidCode) {
    mermaidPreview = payload.dsResult.mermaidCode.slice(0, 450);
  }

  let inputSummary = '';
  let timeComplexity: string | undefined;
  let spaceComplexity: string | undefined;
  let dominantClass: ComplexityClass | undefined;
  let presetId: TracePresetId | undefined;
  let dsKind: DataStructureKind | undefined;

  if (payload.kind === 'bigo' && payload.complexityReport) {
    timeComplexity = payload.complexityReport.timeWorst;
    spaceComplexity = payload.complexityReport.spaceAux;
    dominantClass = payload.complexityReport.dominantClass;
    inputSummary = payload.complexityReport.summaryText.slice(0, 180);
  } else if (payload.kind === 'trace' && payload.traceResult) {
    presetId = payload.traceResult.presetId;
    inputSummary = payload.traceResult.inputSummary.slice(0, 140);
    const cat = lookupAlgorithmInCatalog(payload.traceResult.presetId);
    if (cat) {
      timeComplexity = cat.timeWorst;
      spaceComplexity = cat.spaceAux;
      dominantClass = cat.dominantClass;
    }
  } else if (payload.kind === 'ds' && payload.dsResult) {
    dsKind = payload.dsResult.kind;
    inputSummary = payload.dsResult.inputSummary.slice(0, 140);
    timeComplexity = payload.dsResult.complexityNotes.search;
    spaceComplexity = payload.dsResult.complexityNotes.space;
  } else if (payload.kind === 'flowchart' && payload.flowchartResult) {
    inputSummary = `${payload.flowchartResult.nodes.length} nút • ${payload.flowchartResult.edges.length} nhánh`;
  }

  const meta: AlgorithmLabCompactMeta = {
    kind: payload.kind,
    title: payload.title.slice(0, 88),
    timeComplexity,
    spaceComplexity,
    dominantClass,
    presetId,
    dsKind,
    language: payload.language,
    inputSummary,
    mermaidPreview,
    codePreview: payload.sourceCode ? payload.sourceCode.slice(0, 320) : undefined,
  };

  // Enforce strict <= 1200 bytes budget for AsyncStorage CHAT_SESSIONS_V2
  if (byteLengthUtf8(JSON.stringify(meta)) > 1200 && meta.codePreview) {
    meta.codePreview = meta.codePreview.slice(0, 160);
  }
  if (byteLengthUtf8(JSON.stringify(meta)) > 1200 && meta.mermaidPreview) {
    meta.mermaidPreview = meta.mermaidPreview.slice(0, 220);
  }
  if (byteLengthUtf8(JSON.stringify(meta)) > 1200) {
    delete meta.codePreview;
  }
  if (byteLengthUtf8(JSON.stringify(meta)) > 1200 && meta.mermaidPreview) {
    meta.mermaidPreview = meta.mermaidPreview.slice(0, 100);
  }
  if (byteLengthUtf8(JSON.stringify(meta)) > 1200) {
    meta.inputSummary = meta.inputSummary.slice(0, 80);
  }

  return meta;
}

export function buildAlgorithmContextTag(payload: AlgorithmLabRunPayload): string {
  const parts: string[] = [`kind=${payload.kind}`, `title="${payload.title}"`];

  if (payload.complexityReport) {
    const r = payload.complexityReport;
    parts.push(`lang=${r.language}`);
    parts.push(`timeBest=${r.timeBest}`);
    parts.push(`timeWorst=${r.timeWorst}`);
    parts.push(`space=${r.spaceAux}`);
    parts.push(`class=${r.dominantClass}`);
    if (r.recurrenceLatex) parts.push(`recurrence="${r.recurrenceLatex}"`);
    if (r.hotspots.length > 0) {
      parts.push(
        `hotspots=[${r.hotspots
          .slice(0, 3)
          .map((h) => `L${h.line}:${h.contribution}`)
          .join('; ')}]`
      );
    }
  } else if (payload.traceResult) {
    const t = payload.traceResult;
    parts.push(`preset=${t.presetId}`);
    parts.push(`input="${t.inputSummary}"`);
    parts.push(`steps=${t.totalSteps}`);
    parts.push(`summary="${t.finalSummary}"`);
  } else if (payload.dsResult) {
    const d = payload.dsResult;
    parts.push(`ds=${d.kind}`);
    parts.push(`input="${d.inputSummary}"`);
    parts.push(`nodes=${d.nodes.length}`);
    parts.push(
      `ops="access:${d.complexityNotes.access}, search:${d.complexityNotes.search}, insert:${d.complexityNotes.insert}, delete:${d.complexityNotes.delete}"`
    );
  } else if (payload.flowchartResult) {
    const f = payload.flowchartResult;
    parts.push(`lang=${f.language}`);
    parts.push(`nodes=${f.nodes.length}`);
    parts.push(`edges=${f.edges.length}`);
  }

  parts.push(
    'RULE: Giữ nguyên chính xác kết quả phân tích Big-O, số bước trace và cấu trúc từ Algorithm Lab cục bộ trên.'
  );

  const tag = `[ALGORITHM_LAB_RESULT: ${parts.join(' | ')}]`;
  if (tag.length <= 1100) return tag;
  return `${tag.slice(0, 1094)}...]`;
}

function buildDirectLocalReply(payload: AlgorithmLabRunPayload): string {
  if (payload.kind === 'bigo' && payload.complexityReport) {
    const r = payload.complexityReport;
    const lines = [
      `⚡ **${payload.title}** *(phân tích tĩnh cục bộ 0-token)*`,
      '',
      `- **Time Complexity:** Best $${r.timeBest}$ • Avg $${r.timeAverage}$ • Worst $${r.timeWorst}$`,
      `- **Space Auxiliary:** $${r.spaceAux}$`,
    ];
    if (r.recurrenceLatex) {
      lines.push(`- **Hệ thức truy hồi:** $${r.recurrenceLatex}$`);
    }
    if (r.optimizationHints.length > 0) {
      lines.push('', `> 💡 ${r.optimizationHints[0]}`);
    }
    return lines.join('\n');
  }

  if (payload.kind === 'trace' && payload.traceResult) {
    const t = payload.traceResult;
    return `⚡ **Debug Trace: ${t.algorithmName}** *(chạy cục bộ 0-token • ${t.totalSteps} bước)*\n\n${t.finalSummary} Dùng thanh Stepper bên dưới để tua từng dòng lệnh & xem giá trị biến.`;
  }

  if (payload.kind === 'ds' && payload.dsResult) {
    const d = payload.dsResult;
    return `⚡ **${d.title}** *(trực quan hóa cục bộ 0-token)*\n\nĐầu vào: \`${d.inputSummary}\` • Search: \`${d.complexityNotes.search}\` • Insert: \`${d.complexityNotes.insert}\` • Space: \`${d.complexityNotes.space}\`.`;
  }

  if (payload.kind === 'flowchart' && payload.flowchartResult) {
    const f = payload.flowchartResult;
    return `⚡ **${f.title}** *(lưu đồ cục bộ 0-token)*\n\nĐã dựng **${f.nodes.length} nút** & **${f.edges.length} nhánh** Mermaid \`flowchart TD\`. Bấm chuyển **Sơ đồ SVG | Mã Mermaid** ngay bên dưới.`;
  }

  return `⚡ **${payload.title}**`;
}

// ============================================================================
// 4. MAIN ROUTER: analyzeAlgorithmLabIntent (< 2ms, 0-TOKEN)
// ============================================================================

export function analyzeAlgorithmLabIntent(
  userMessage: string,
  context: AlgorithmLabRouterContext = {}
): AlgorithmLabRouteDecision {
  const raw = (userMessage || '').trim();
  if (!raw) {
    return { shouldHandle: false, reason: 'EMPTY_INPUT' };
  }

  // 1) Never collide with Day 31–40 explicit commands
  if (OTHER_PROTECTED_COMMANDS_REGEX.test(raw)) {
    return { shouldHandle: false, reason: 'OTHER_COMMAND_PROTECTED' };
  }

  // 2) Exclusion Guard: Companion / Empathy / Stop / Ping / Finance
  if (
    context.personaMode === 'COMPANION_MIRROR' ||
    context.psychState === 'MASKED_SADNESS' ||
    context.intentMode === 'STOP_SIGNAL' ||
    context.intentMode === 'PING'
  ) {
    return { shouldHandle: false, reason: 'COMPANION_OR_STOP_GUARD' };
  }

  const explicit = isExplicitAlgorithmLabCommand(raw);

  if (!explicit) {
    if (
      context.hasQuantMatch ||
      context.hasFinancialMatch ||
      context.hasBudgetMatch ||
      context.hasRedTeamMatch ||
      context.hasNewsOrMarketMatch ||
      context.hasPhysicsMatch ||
      context.hasPlotMatch ||
      context.hasChemistryCalcMatch ||
      context.hasMoleculeViewMatch ||
      context.hasBioMatch ||
      context.hasElectronicsMatch ||
      context.hasMcuMatch ||
      context.hasLiveSandboxMatch
    ) {
      return { shouldHandle: false, reason: 'UPSTREAM_TOOL_OWNED' };
    }

    const folded = foldVi(raw);
    if (EMOTIONAL_OR_CASUAL_NOISE_REGEX.test(folded)) {
      return { shouldHandle: false, reason: 'EMOTIONAL_OR_CASUAL_GUARD' };
    }
    if (FINANCE_OR_OTHER_STEM_NL_REGEX.test(folded) && !/```/.test(raw)) {
      return { shouldHandle: false, reason: 'FINANCE_OR_OTHER_STEM_GUARD' };
    }
  }

  const makeOutput = (
    payload: AlgorithmLabRunPayload,
    isExplicitCommand: boolean,
    pureLocalExec: boolean
  ): AlgorithmLabRouteDecision => ({
    shouldHandle: true,
    isExplicitCommand,
    pureLocalExec,
    kind: payload.kind,
    payload,
    compactMeta: serializeAlgorithmLabMeta(payload),
    contextTag: buildAlgorithmContextTag(payload),
    directReply: pureLocalExec ? buildDirectLocalReply(payload) : undefined,
    evidenceSource: ALGORITHM_LAB_EVIDENCE_SOURCE,
  });

  // --- MODE A: EXPLICIT COMMANDS (/algo, /bigo, /trace, /flow, /ds) ---
  if (explicit) {
    const cmdMatch = raw.match(/^\s*\/(bigo|trace|flow|ds|algo)\b\s*([\s\S]*)$/i);
    if (!cmdMatch) return { shouldHandle: false, reason: 'MALFORMED_CMD' };

    const cmd = cmdMatch[1].toLowerCase();
    const body = (cmdMatch[2] || '').trim();

    // /algo (empty) -> open 0-token modal directly
    if (cmd === 'algo' && !body) {
      return {
        shouldHandle: true,
        openModal: true,
        modalTab: 'bigo',
        isExplicitCommand: true,
        reason: 'OPEN_ALGO_LAB_MODAL',
      };
    }

    // /algo <args> -> auto-classify into trace / ds / bigo
    if (cmd === 'algo' && body) {
      const dsKind = resolveDsKind(body);
      if (dsKind && !/```/.test(body)) {
        const visual = buildDataStructureVisual(dsKind, stripDsKeywordsForInput(body));
        return makeOutput(
          { kind: 'ds', title: visual.title, dsResult: visual },
          true,
          true
        );
      }
      const preset = resolveTracePreset(body);
      if (preset && !/```/.test(body)) {
        const tr = traceAlgorithmSteps(preset, parseTraceInputFromText(body));
        return makeOutput(
          { kind: 'trace', title: `Trace: ${tr.algorithmName}`, traceResult: tr, language: 'python' },
          true,
          true
        );
      }
      const fenced = extractFencedCodeBlock(body);
      const cat = !fenced ? lookupAlgorithmInCatalog(body) : null;
      const code = fenced ? fenced.code : cat ? cat.sampleCode : body;
      const lang = fenced ? fenced.lang : cat?.sampleLanguage;
      const rep = analyzeCodeComplexity(code, lang);
      return makeOutput(
        {
          kind: 'bigo',
          title: cat ? `Big-O: ${cat.name}` : `Phân tích Big-O (${rep.dominantClass})`,
          complexityReport: rep,
          sourceCode: code,
          language: rep.language,
        },
        true,
        true
      );
    }

    if (cmd === 'bigo') {
      if (!body) {
        return { shouldHandle: true, openModal: true, modalTab: 'bigo', isExplicitCommand: true };
      }
      const fenced = extractFencedCodeBlock(body);
      const cat = !fenced ? lookupAlgorithmInCatalog(body) : null;
      if (cat && !fenced && body.split('\n').length === 1 && body.length < 70) {
        const rep: ComplexityReport = {
          ok: true,
          language: cat.sampleLanguage,
          timeBest: cat.timeBest,
          timeAverage: cat.timeAverage,
          timeWorst: cat.timeWorst,
          spaceAux: cat.spaceAux,
          dominantClass: cat.dominantClass,
          hotspots: [],
          optimizationHints: [cat.summary],
          confidence: 'HIGH',
          summaryText: `${cat.name}: Time Worst ${cat.dominantClass}, Space ${cat.spaceAux}.`,
        };
        return makeOutput(
          {
            kind: 'bigo',
            title: `Big-O: ${cat.name}`,
            complexityReport: rep,
            sourceCode: cat.sampleCode,
            language: cat.sampleLanguage,
          },
          true,
          true
        );
      }
      const code = fenced ? fenced.code : body;
      const rep = analyzeCodeComplexity(code, fenced?.lang);
      return makeOutput(
        {
          kind: 'bigo',
          title: `Phân tích Big-O (${rep.dominantClass})`,
          complexityReport: rep,
          sourceCode: code,
          language: rep.language,
        },
        true,
        true
      );
    }

    if (cmd === 'trace') {
      if (!body) {
        return { shouldHandle: true, openModal: true, modalTab: 'trace', isExplicitCommand: true };
      }
      const preset = resolveTracePreset(body) || 'binary_search';
      const spec = parseTraceInputFromText(body);
      const tr = traceAlgorithmSteps(preset, spec);
      return makeOutput(
        {
          kind: 'trace',
          title: `Debug Trace: ${tr.algorithmName}`,
          traceResult: tr,
          sourceCode: tr.codeLines.join('\n'),
          language: 'python',
        },
        true,
        true
      );
    }

    if (cmd === 'flow') {
      if (!body) {
        return { shouldHandle: true, openModal: true, modalTab: 'bigo', isExplicitCommand: true };
      }
      const fenced = extractFencedCodeBlock(body);
      const cat = !fenced ? lookupAlgorithmInCatalog(body) : null;
      const code = fenced ? fenced.code : cat ? cat.sampleCode : body;
      const flow = generateFlowchartMermaid(code, fenced?.lang || cat?.sampleLanguage);
      return makeOutput(
        {
          kind: 'flowchart',
          title: cat ? `Lưu đồ: ${cat.name}` : flow.title,
          flowchartResult: flow,
          sourceCode: code,
          language: flow.language,
        },
        true,
        true
      );
    }

    if (cmd === 'ds') {
      if (!body) {
        return { shouldHandle: true, openModal: true, modalTab: 'ds', isExplicitCommand: true };
      }
      const dsKind = resolveDsKind(body) || 'bst';
      const dataPart = stripDsKeywordsForInput(body);
      const visual = buildDataStructureVisual(dsKind, dataPart);
      return makeOutput(
        {
          kind: 'ds',
          title: visual.title,
          dsResult: visual,
        },
        true,
        true
      );
    }
  }

  // --- MODE B: HIGH-CONFIDENCE NATURAL LANGUAGE ---
  const folded = foldVi(raw);
  const fenced = extractFencedCodeBlock(raw);

  // B1: Message contains a fenced code block + clear Big-O or Flowchart request
  if (fenced && fenced.code.length >= 8) {
    if (/(?:ve luu do|luu do|flowchart|mermaid|so do khoi thuat toan)/.test(folded)) {
      const flow = generateFlowchartMermaid(fenced.code, fenced.lang);
      return makeOutput(
        {
          kind: 'flowchart',
          title: flow.title,
          flowchartResult: flow,
          sourceCode: fenced.code,
          language: flow.language,
        },
        false,
        false
      );
    }
    if (/(?:big[\s-]*o|do phuc tap|time complexity|space complexity|phan tich do phuc tap|tinh big)/.test(folded)) {
      const rep = analyzeCodeComplexity(fenced.code, fenced.lang);
      return makeOutput(
        {
          kind: 'bigo',
          title: `Phân tích Big-O (${rep.dominantClass})`,
          complexityReport: rep,
          sourceCode: fenced.code,
          language: rep.language,
        },
        false,
        false
      );
    }
  }

  // B2: Explicit NL request to trace / simulate a specific algorithm
  if (/(?:trace tung buoc|chay tay|mo phong|debug trace|trace thuat toan|step by step)/.test(folded)) {
    const preset = resolveTracePreset(raw);
    if (preset) {
      const tr = traceAlgorithmSteps(preset, parseTraceInputFromText(raw));
      return makeOutput(
        {
          kind: 'trace',
          title: `Debug Trace: ${tr.algorithmName}`,
          traceResult: tr,
          sourceCode: tr.codeLines.join('\n'),
          language: 'python',
        },
        false,
        false
      );
    }
  }

  // B3: Explicit NL request to draw a Data Structure (BST, Heap, Linked List, Stack, Queue, Graph)
  if (/(?:ve cay|ve cau truc|ve do thi|truc quan hoa|minh hoa cay|ve bst|ve heap|ve linked list)/.test(folded)) {
    const dsKind = resolveDsKind(raw);
    if (dsKind) {
      const dataPart = stripDsKeywordsForInput(raw);
      const visual = buildDataStructureVisual(dsKind, dataPart);
      return makeOutput(
        {
          kind: 'ds',
          title: visual.title,
          dsResult: visual,
        },
        false,
        false
      );
    }
  }

  // B4: Explicit NL request for flowchart of a named algorithm
  if (/(?:ve luu do thuat toan|luu do thuat toan|flowchart thuat toan|mermaid thuat toan)/.test(folded)) {
    const cat = lookupAlgorithmInCatalog(raw);
    if (cat) {
      const flow = generateFlowchartMermaid(cat.sampleCode, cat.sampleLanguage);
      return makeOutput(
        {
          kind: 'flowchart',
          title: `Lưu đồ: ${cat.name}`,
          flowchartResult: flow,
          sourceCode: cat.sampleCode,
          language: flow.language,
        },
        false,
        false
      );
    }
  }

  return { shouldHandle: false, reason: 'NO_HIGH_CONF_ALGO_INTENT' };
}
