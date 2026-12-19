// services/mcuRouter.ts — Tomorrow v4.35 (Day 39 — Phase 3 STEM Lab)
// Deterministic (< 2ms, 0-token) Microcontroller Pinout, Auto-Wiring & Block Diagram Router
// with Zero-Collision Exclusion Guard protecting Day 38 Electronics, Day 37 Bio, Day 35-36 Chem, Finance & Empathy.

import {
  BLOCK_DIAGRAM_PRESETS,
  MCU_BOARD_CATALOG,
  buildBlockDiagramSchematic,
  buildWiringSchematic,
  lookupBoardPinout,
  resolveBlockPreset,
  resolveBoardId,
  resolvePeripheralId,
  resolveProtocolFilter,
  sanitizeMcuMetadataForStorage,
  type BlockStageItem,
  type McuBoardId,
  type McuCardMode,
  type McuSchematicResult,
  type PeripheralId,
} from './mcuPinoutService';

export interface McuRouterContext {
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
}

export interface McuEvidenceSource {
  source: string;
  tier: 1;
  category: 'LOCAL_MCU_PINOUT';
  engineTag: 'local:mcu-pinout';
  title: string;
}

export interface McuRouteDecision {
  shouldRun: boolean;
  reason?: string;
  isExplicitCommand?: boolean;
  pureLocalExec?: boolean;
  mode?: McuCardMode;
  result?: McuSchematicResult;
  contextTag?: string;
  compactMeta?: McuSchematicResult;
  directReply?: string;
  evidenceSource?: McuEvidenceSource;
}

const MCU_EVIDENCE_SOURCE: McuEvidenceSource = {
  source: 'MCU Pinout & Schematic Atlas (Local)',
  tier: 1,
  category: 'LOCAL_MCU_PINOUT',
  engineTag: 'local:mcu-pinout',
  title: 'MCU Pinout & Schematic Atlas (Local)',
};

// ============================================================================
// 1. HELPERS & ZERO-COLLISION EXCLUSION GUARDS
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

export function isExplicitMcuCommand(text: string): boolean {
  return /^\s*\/(?:pinout|wire|wiring|noiday|schematic|block)\b/i.test(text || '');
}

const DAY38_ELECTRONICS_CMD_PATTERN =
  /^\s*\/(?:ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics)\b/i;

const OTHER_EXPLICIT_COMMAND_PATTERN =
  /^\s*\/(?:py|sympy|solve|unit|physics|phys|mech|plot|graph|balance|canbang|pubchem|chem|ptable|element|mol|molecule|smiles|pubmed|ncbi|gene|bio|dna|rna|briefing|chart|budget|redteam)\b/i;

const FINANCE_OR_OTHER_STEM_PATTERN =
  /(?:\b(?:co phieu|chung khoan|vn-?index|vnindex|gia\s+fpt|gia\s+vang|sjc|bitcoin|btc|eth|crypto|lai suat|dau tu|chi\s+\d+\s*k|tiet kiem|ngan sach|bctc|dcf|npv|irr|pubmed|pmid|ncbi|hardy[\s-]*weinberg|bang tuan hoan|pubchem|smiles|can bang phuong trinh|khoi luong mol|tinh\s+ph\b|nem xien|suvat|con lac|mat phang nghieng)\b|\b[atgc]{8,}\b)/i;

const PURE_ELECTRONICS_CALC_PATTERN =
  /(?:dinh luat ohm|tinh tro han dong|tro han dong|han dong cho led|vach mau dien tro|ma mau dien tro|giai ma dien tro|mach phan ap|loc rc|tan so cat|cong huong rlc|ma tu dien|tu gom \d{3})/i;

const EMOTIONAL_METAPHOR_PATTERN =
  /(?:mat ket noi voi moi nguoi|khong ket noi duoc voi ai|co don qua|buon qua|met qua|chan qua|stress|ap luc|khoc|tu ky|kiet suc|:\(|T_T|😭|😢)/i;

const LONG_EXPLAIN_OR_CODE_ASK_PATTERN =
  /(?:giai thich|tai sao|vi sao|so sanh|phan tich|viet code|code day du|full code|huong dan chi tiet|tutorial|why|explain|compare|write code)/i;

// ============================================================================
// 2. STAGE PARSER FOR /block & NATURAL BLOCK DIAGRAMS
// ============================================================================

function parseBlockStagesFromText(rawBody: string): {
  title: string;
  stages: BlockStageItem[];
} | null {
  const cleaned = (rawBody || '').trim();
  if (!cleaned) return null;

  // Check arrow-delimited chain first: "A -> B -> C -> D" or "A → B → C"
  if (/(?:->|→|=>)/.test(cleaned)) {
    let title = 'Sơ đồ khối Hệ thống Nhúng';
    let chainPart = cleaned;
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx > 0 && colonIdx < 48 && !/(?:->|→|=>)/.test(cleaned.slice(0, colonIdx))) {
      title = cleaned.slice(0, colonIdx).trim();
      chainPart = cleaned.slice(colonIdx + 1).trim();
    }

    const parts = chainPart
      .split(/\s*(?:->|→|=>)\s*/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (parts.length >= 2) {
      const stages: BlockStageItem[] = parts.slice(0, 6).map((label, idx) => ({
        id: `B${idx + 1}`,
        label: label.slice(0, 38),
      }));
      return {
        title: title === 'Sơ đồ khối Hệ thống Nhúng' ? `Sơ đồ khối: ${stages[0].label} → ${stages[stages.length - 1].label}` : title,
        stages,
      };
    }
  }

  // Otherwise match one of the 4 built-in embedded presets
  const preset = resolveBlockPreset(cleaned);
  if (preset) {
    return { title: preset.title, stages: preset.stages };
  }

  return null;
}

// ============================================================================
// 3. CONTEXT TAG (<= 1100 CHARS) & DIRECT 0-TOKEN LOCAL REPLY
// ============================================================================

export function buildMcuContextTag(result: McuSchematicResult): string {
  const parts: string[] = [
    `mode=${result.mode}`,
    `title="${result.title}"`,
  ];

  if (result.boardId && MCU_BOARD_CATALOG[result.boardId]) {
    const b = MCU_BOARD_CATALOG[result.boardId];
    parts.push(`board=${b.shortName} (Logic ${b.logicVoltage}V, I2C: ${b.busSummary.i2c}, SPI: ${b.busSummary.spi})`);
  }

  if (result.connections && result.connections.length > 0) {
    const mapStr = result.connections
      .map((c) => `${c.mcuPin}->${c.peripheralPin}${c.note ? `(${c.note})` : ''}`)
      .join('; ');
    parts.push(`WIRING: ${mapStr}`);
  } else if (result.blockStages && result.blockStages.length > 0) {
    parts.push(`BLOCKS: ${result.blockStages.map((s) => s.label).join(' -> ')}`);
  } else {
    parts.push(`SUMMARY: ${result.summaryText}`);
  }

  if (result.warnings && result.warnings.length > 0) {
    parts.push(`SAFETY: ${result.warnings.slice(0, 2).join(' | ')}`);
  }

  parts.push(
    'RULE: Giữ nguyên chính xác 100% số chân GPIO/I2C/SPI/UART và cảnh báo mức logic 3.3V/5V đã xác thực từ datasheet cục bộ trên, tuyệt đối không bịa số chân.'
  );

  const tag = `[MCU_SCHEMATIC_RESULT: ${parts.join(' | ')}]`;
  if (tag.length <= 1100) return tag;
  return `${tag.slice(0, 1094)}...]`;
}

function buildDirectLocalReply(result: McuSchematicResult): string {
  if (!result.ok) {
    return `🔌 **${result.title}** — ${result.error || result.summaryText}`;
  }

  const lines: string[] = [
    `🔌 **${result.title}** *(tra cứu cục bộ 0-token)*`,
    '',
    result.summaryText,
  ];

  if (result.mode === 'WIRING' && result.connections && result.connections.length > 0) {
    lines.push('', '| Chân MCU | Chân Ngoại vi | Ghi chú |', '| :--- | :--- | :--- |');
    for (const c of result.connections) {
      lines.push(`| \`${c.mcuPin}\` | \`${c.peripheralPin}\` | ${c.note || c.signalType} |`);
    }
  } else if (result.mode === 'PINOUT' && result.quickSpecs && result.quickSpecs.length > 0) {
    lines.push('');
    for (const spec of result.quickSpecs) {
      lines.push(`- **${spec.label}:** ${spec.value}`);
    }
  } else if (result.mode === 'BLOCK' && result.blockStages && result.blockStages.length > 0) {
    lines.push(
      '',
      result.blockStages.map((s, i) => `${i + 1}. **${s.label}**${s.detail ? ` — ${s.detail}` : ''}`).join('\n')
    );
  }

  if (result.warnings && result.warnings.length > 0) {
    lines.push('', ...result.warnings.slice(0, 2).map((w) => `> ⚠️ ${w}`));
  }

  return lines.join('\n');
}

// ============================================================================
// 4. MAIN ROUTER: routeMcuQuery
// ============================================================================

export function routeMcuQuery(
  userText: string,
  context: McuRouterContext = {}
): McuRouteDecision {
  const raw = (userText || '').trim();
  if (!raw || raw.length > 2000) {
    return { shouldRun: false, reason: 'EMPTY_OR_TOO_LONG' };
  }

  // Hard exclusion for Day 38 Electronics commands & other slash commands
  if (DAY38_ELECTRONICS_CMD_PATTERN.test(raw)) {
    return { shouldRun: false, reason: 'DAY38_ELECTRONICS_CMD_PROTECTED' };
  }

  const explicit = isExplicitMcuCommand(raw);
  if (!explicit && OTHER_EXPLICIT_COMMAND_PATTERN.test(raw)) {
    return { shouldRun: false, reason: 'OTHER_EXPLICIT_COMMAND' };
  }

  if (!explicit) {
    if (
      context.personaMode === 'COMPANION_MIRROR' ||
      context.psychState === 'MASKED_SADNESS' ||
      context.intentMode === 'STOP_SIGNAL' ||
      context.intentMode === 'PING'
    ) {
      return { shouldRun: false, reason: 'COMPANION_OR_STOP_GUARD' };
    }

    if (
      context.hasQuantMatch ||
      context.hasFinancialMatch ||
      context.hasBudgetMatch ||
      context.hasRedTeamMatch ||
      context.hasPhysicsMatch ||
      context.hasPlotMatch ||
      context.hasChemistryCalcMatch ||
      context.hasMoleculeViewMatch ||
      context.hasBioMatch ||
      context.hasElectronicsMatch
    ) {
      return { shouldRun: false, reason: 'UPSTREAM_TOOL_OWNED' };
    }

    const folded = foldVi(raw);

    if (EMOTIONAL_METAPHOR_PATTERN.test(folded)) {
      return { shouldRun: false, reason: 'EMOTIONAL_METAPHOR_GUARD' };
    }

    if (FINANCE_OR_OTHER_STEM_PATTERN.test(folded)) {
      return { shouldRun: false, reason: 'FINANCE_OR_OTHER_STEM_GUARD' };
    }

    // Protect Day 38 pure circuit calculations unless user explicitly names an MCU board or sensor
    const maybeBoard = resolveBoardId(raw);
    const maybePeripheral = resolvePeripheralId(raw);
    if (PURE_ELECTRONICS_CALC_PATTERN.test(folded) && !maybeBoard && !maybePeripheral) {
      return { shouldRun: false, reason: 'DAY38_PURE_CIRCUIT_CALC_PROTECTED' };
    }
  }

  let result: McuSchematicResult | null = null;

  // --- MODE 1: EXPLICIT SLASH COMMANDS ---
  if (explicit) {
    const cmdMatch = raw.match(
      /^\s*\/(pinout|wire|wiring|noiday|schematic|block)\b\s*([\s\S]*)$/i
    );
    if (!cmdMatch) return { shouldRun: false, reason: 'MALFORMED_CMD' };

    const cmd = cmdMatch[1].toLowerCase();
    const body = (cmdMatch[2] || '').trim();

    if (cmd === 'pinout') {
      const boardId: McuBoardId = resolveBoardId(body) || 'esp32_devkit';
      const filter = resolveProtocolFilter(body);
      result = lookupBoardPinout(boardId, filter);
    } else if (cmd === 'wire' || cmd === 'wiring' || cmd === 'noiday' || cmd === 'schematic') {
      const boardId: McuBoardId | null = resolveBoardId(body);
      const peripheralId: PeripheralId | null = resolvePeripheralId(body);
      if (boardId && peripheralId) {
        result = buildWiringSchematic(boardId, peripheralId);
      } else if (boardId && !peripheralId) {
        result = lookupBoardPinout(boardId, resolveProtocolFilter(body));
      } else if (!boardId && peripheralId) {
        result = buildWiringSchematic('esp32_devkit', peripheralId);
      } else {
        result = buildWiringSchematic('esp32_devkit', 'oled_ssd1306');
      }
    } else if (cmd === 'block') {
      const parsed = parseBlockStagesFromText(body);
      if (parsed) {
        result = buildBlockDiagramSchematic(parsed.title, parsed.stages);
      } else {
        const def = BLOCK_DIAGRAM_PRESETS[0];
        result = buildBlockDiagramSchematic(def.title, def.stages);
      }
    }

    if (!result || !result.ok) {
      return { shouldRun: false, reason: 'UNPARSEABLE_MCU_CMD' };
    }

    const foldedBody = foldVi(body);
    const asksLongExplain = LONG_EXPLAIN_OR_CODE_ASK_PATTERN.test(foldedBody) || body.length > 140;
    const pureLocalExec = !asksLongExplain;
    const compactMeta = sanitizeMcuMetadataForStorage(result);

    return {
      shouldRun: true,
      isExplicitCommand: true,
      pureLocalExec,
      mode: result.mode,
      result,
      contextTag: buildMcuContextTag(result),
      compactMeta,
      directReply: pureLocalExec ? buildDirectLocalReply(result) : undefined,
      evidenceSource: MCU_EVIDENCE_SOURCE,
    };
  }

  // --- MODE 2: HIGH-CONFIDENCE NATURAL LANGUAGE ---
  const folded = foldVi(raw);
  const boardId = resolveBoardId(raw);
  const peripheralId = resolvePeripheralId(raw);

  // 2A. System Block Diagram NL ("vẽ sơ đồ khối hệ thống trạm thời tiết esp32", "sơ đồ khối robot tránh vật cản arduino")
  const hasBlockCue =
    /(?:so do khoi|block diagram|kien truc he thong|luong xu ly he thong)/i.test(folded);
  if (hasBlockCue) {
    const parsed = parseBlockStagesFromText(raw);
    if (parsed) {
      result = buildBlockDiagramSchematic(parsed.title, parsed.stages);
    }
  }

  // 2B. Wiring MCU + Peripheral NL ("nối esp32 với oled", "cách nối cảm biến siêu âm hc-sr04 với esp32", "điều khiển động cơ l298n bằng arduino uno")
  const hasWiringCue =
    /(?:noi day|so do noi|cach noi|ket noi|\bnoi\b|ghep noi|dau noi|wire|wiring|schematic|dieu khien|giao tiep|cam vao|mac voi)/i.test(
      folded
    );
  if (!result && boardId && peripheralId && (hasWiringCue || /\b(?:voi|va|bang|with|\+)\b/.test(folded))) {
    result = buildWiringSchematic(boardId, peripheralId);
  }

  // 2C. Pinout Lookup NL ("pinout esp32", "sơ đồ chân arduino uno", "chân i2c của esp32", "stm32 blue pill chân nào chịu được 5V", "chân nào của esp32 không nên dùng")
  const hasPinoutCue =
    /(?:pinout|so do chan|bang chan|\bchan\b|\bgpio\b|\bi2c\b|\bspi\b|\buart\b|\bpwm\b|\badc\b|strapping|chiu duoc 5v|khong nen dung|input[\s-]*only)/i.test(
      folded
    );
  if (!result && boardId && hasPinoutCue) {
    const filter = resolveProtocolFilter(raw);
    result = lookupBoardPinout(boardId, filter);
  }

  if (!result || !result.ok) {
    return { shouldRun: false, reason: 'NO_HIGH_CONF_MCU_MATCH' };
  }

  const compactMeta = sanitizeMcuMetadataForStorage(result);
  return {
    shouldRun: true,
    isExplicitCommand: false,
    pureLocalExec: false,
    mode: result.mode,
    result,
    contextTag: buildMcuContextTag(result),
    compactMeta,
    evidenceSource: MCU_EVIDENCE_SOURCE,
  };
}
