/**
 * TOMORROW V4.40 — SERVICES/LAB_NOTEBOOK_ROUTER.TS
 * BỘ ĐỊNH TUYẾN SỔ TAY CÔNG THỨC STEM & FLASHCARDS NGOẠI TUYẾN 0-TOKEN (NGÀY 44)
 *
 * Chạy < 2ms hoàn toàn cục bộ, 0 token AI cho 3 nhánh:
 * 1. /cheatsheet [môn | từ khóa], /formula <từ khóa> hoặc NL rõ ràng ("mở sổ tay công thức...", "xem cheatsheet...")
 * 2. /saveformula <tiêu đề> :: <công thức> [:: ghi chú]
 * 3. /flashcards [môn], /quizme [môn] hoặc NL rõ ràng ("ôn flashcard...", "luyện thẻ ghi nhớ...", "kiểm tra công thức cần ôn hôm nay")
 * 4. Nhánh tạo bộ Flashcards mới bằng AI ("tạo flashcard từ...", "biến phần vừa rồi thành thẻ ghi nhớ / cheatsheet") với [LAB_FLASHCARD_CONTEXT] <= 900 ký tự
 *
 * Bảo vệ tuyệt đối Zero-Collision Guard với tâm sự đời thường, Tài chính GĐ 2 và toàn bộ nhánh STEM Ngày 31–43.
 */

import {
  LAB_DOMAIN_META,
  foldVietnameseText,
  getAllLabFormulaEntries,
  getDueFlashcards,
  getLabVaultStats,
  inferLabDomainFromText,
  searchLabCheatsheet,
  upsertLabFormulaEntry,
  type LabFormulaDomain,
  type LabFormulaDraft,
  type LabFormulaEntry,
  type LabFormulaVaultState,
} from './labFormulaNotebookService';

export type LabNotebookRouteMode = 'cheatsheet' | 'save' | 'flashcards' | 'generate_ai';

export interface LabNotebookCompactItem {
  id: string;
  domain: LabFormulaDomain;
  title: string;        // <= 80 ký tự
  formula: string;      // <= 260 ký tự
  formulaKind: 'latex' | 'code' | 'text';
  variables?: string;   // <= 140 ký tự
  note?: string;        // <= 160 ký tự
  isBuiltin?: boolean;
}

export interface LabNotebookCompactMeta {
  mode: 'cheatsheet' | 'save' | 'flashcards';
  query?: string;
  domain?: LabFormulaDomain;
  totalMatches: number;
  dueCount: number;
  savedStatus?: 'created' | 'updated';
  items: LabNotebookCompactItem[];
}

export interface LabNotebookRouteMatch {
  mode: LabNotebookRouteMode;
  domain?: LabFormulaDomain;
  query: string;
  saveDraft?: LabFormulaDraft;
  isZeroToken: boolean;
}

export interface LabNotebookRouterOptions {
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
  hasBiologyMatch?: boolean;
  hasElectronicsMatch?: boolean;
  hasMcuMatch?: boolean;
  hasLiveCodeMatch?: boolean;
  hasAlgoLabMatch?: boolean;
  hasRepoMatch?: boolean;
  hasPaperMatch?: boolean;
}

export interface LabNotebookZeroTokenResult {
  replyText: string;
  meta: LabNotebookCompactMeta;
  updatedVault?: LabFormulaVaultState;
  savedEntry?: LabFormulaEntry;
  sessionTitle: string;
}

// Slash commands thuộc nhánh khác — tuyệt đối không can thiệp
const OTHER_DOMAIN_SLASH_REGEX =
  /^\/(?:redteam|physics|phys|mech|unit|plot|graph|chem|balance|canbang|pubchem|ptable|element|mol|molecule|smiles|pubmed|ncbi|gene|bio|dna|rna|ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics|pinout|mcu|wire|wiring|noiday|schematic|block|run|js|py|sympy|solve|sandbox|algo|bigo|trace|flow|ds|repo|paper|arxiv|s2|scholar|cite|budget|quant|chart|news|market|research)\b/i;

// URL của nhánh khác
const OTHER_DOMAIN_URL_REGEX =
  /https?:\/\/(?:www\.)?(?:github\.com|arxiv\.org|semanticscholar\.org)\//i;

// Câu than thở / tâm sự đời thường — miễn nhiễm tuyệt đối với NL
const EMOTIONAL_VENT_REGEX =
  /(?:dau\s+dau\s+qua|met\s+qua|buon\s+qua|chan\s+(?:hoc|qua|doi)|quen\s+het\s+kien\s+thuc|nan\s+qua|ap\s+luc\s+qua|stress\s+qua|kho\s+nho\s+qua|hoc\s+khong\s+vao|khoc|huhu|hic\b|:\(|:'\(|T_T|;-;)/i;

// Tín hiệu Tài chính / Ngân sách / Red-Team — miễn nhiễm tuyệt đối với NL
const FINANCE_OR_REDTEAM_REGEX =
  /(?:lai\s+kep|tinh\s+npv|tinh\s+irr|dinh\s+gia\s+dcf|bao\s+cao\s+tai\s+chinh|chi\s+tieu\s+sinh\s+vien|ngan\s+sach\s+thang|phan\s+bien\s+chien\s+luoc|red[\s-]?team|vnindex|co\s+phieu|bitcoin|ty\s+gia)/i;

function utf8ByteLength(str: string): number {
  if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') {
    return Buffer.byteLength(str, 'utf8');
  }
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return str.length * 2;
}

function clamp(text: string | undefined, max: number): string | undefined {
  if (!text) return undefined;
  const clean = text.trim();
  if (!clean) return undefined;
  return clean.length > max ? `${clean.slice(0, Math.max(1, max - 1)).trim()}…` : clean;
}

/**
 * Tách chuyên mục STEM từ cụm từ ngắn tiếng Việt/Anh.
 */
export function parseLabDomainFromToken(rawInput: string): {
  domain?: LabFormulaDomain;
  remainder: string;
} {
  const clean = (rawInput || '').trim();
  if (!clean) return { remainder: '' };

  const folded = foldVietnameseText(clean);

  const domainPatterns: Array<{ domain: LabFormulaDomain; exact: RegExp; prefix: RegExp }> = [
    {
      domain: 'physics_mech',
      exact: /^(?:vat\s*ly|vat\s*li|ly|co\s*hoc|ly\s*\/?\s*co|physics|mech|mechanics)$/,
      prefix: /^(?:mon\s+)?(?:vat\s*ly|vat\s*li|co\s*hoc|physics|mech)\b\s*/i,
    },
    {
      domain: 'chemistry',
      exact: /^(?:hoa\s*hoc|hoa|chem|chemistry)$/,
      prefix: /^(?:mon\s+)?(?:hoa\s*hoc|hoa|chemistry|chem)\b\s*/i,
    },
    {
      domain: 'biology',
      exact: /^(?:sinh\s*hoc|sinh|bio|biology)$/,
      prefix: /^(?:mon\s+)?(?:sinh\s*hoc|sinh|biology|bio)\b\s*/i,
    },
    {
      domain: 'electronics',
      exact: /^(?:dien\s*tu|mach\s*dien|mach|electronics|circuit)$/,
      prefix: /^(?:mon\s+)?(?:dien\s*tu|mach\s*dien|electronics|circuit)\b\s*/i,
    },
    {
      domain: 'code_algo',
      exact: /^(?:thuat\s*toan|giai\s*thuat|code|algo|algorithm|cs|ctdl)$/,
      prefix: /^(?:mon\s+)?(?:thuat\s*toan|giai\s*thuat|algorithm|algo)\b\s*/i,
    },
    {
      domain: 'math_general',
      exact: /^(?:toan\s*hoc|toan\s*dai\s*cuong|toan|math|mathematics|giai\s*tich)$/,
      prefix: /^(?:mon\s+)?(?:toan\s*dai\s*cuong|toan\s*hoc|toan|mathematics|math)\b\s*/i,
    },
  ];

  for (const pat of domainPatterns) {
    if (pat.exact.test(folded)) {
      return { domain: pat.domain, remainder: '' };
    }
  }

  for (const pat of domainPatterns) {
    const m = folded.match(pat.prefix);
    if (m) {
      const rem = folded.slice(m[0].length).trim();
      return { domain: pat.domain, remainder: rem };
    }
  }

  return { remainder: clean };
}

function parseSaveFormulaDraft(rawArg: string): LabFormulaDraft | null {
  const body = (rawArg || '').trim();
  if (!body) return null;

  const parts = body
    .split('::')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) return null;

  let title = '';
  let formula = '';
  let note: string | undefined;

  if (parts.length === 1) {
    formula = parts[0];
    title = formula.replace(/\\[a-zA-Z]+/g, '').replace(/[{}$]/g, '').trim().slice(0, 64) || 'Công thức đã lưu';
  } else if (parts.length === 2) {
    title = parts[0];
    formula = parts[1];
  } else {
    title = parts[0];
    formula = parts[1];
    note = parts.slice(2).join(' — ');
  }

  const cleanFormula = formula
    .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
    .replace(/^\$([\s\S]*)\$$/, '$1')
    .trim();

  if (!cleanFormula) return null;

  const looksLikeCode =
    /(?:^|\n)\s*(?:def\s+|function\s+|const\s+|let\s+|for\s*\(|while\s*\(|if\s*\(|return\s+)|\/\/|=>|<<|>>/.test(
      cleanFormula
    );
  const formulaKind: 'latex' | 'code' | 'text' = looksLikeCode ? 'code' : 'latex';
  const domain = inferLabDomainFromText(`${title} ${cleanFormula} ${note || ''}`);

  return {
    domain,
    title: title.slice(0, 90),
    formula: cleanFormula.slice(0, 480),
    formulaKind,
    ...(note ? { note: note.slice(0, 280) } : {}),
    tags: [LAB_DOMAIN_META[domain].shortLabel.toLowerCase(), 'saved'],
    sourceLabel: 'Chat',
  };
}

/**
 * Bộ định tuyến 0-xung đột cho Sổ tay Công thức STEM & Flashcards (< 2ms).
 */
export function analyzeLabNotebookIntent(
  userText: string,
  options: LabNotebookRouterOptions = {}
): LabNotebookRouteMatch | null {
  const raw = (userText || '').trim();
  if (!raw || raw.length > 900) return null;

  // 1. Tường lửa tín hiệu hệ thống & xung đột nhánh chuyên ngành
  if (
    options.intentMode === 'STOP_SIGNAL' ||
    options.intentMode === 'PING' ||
    options.hasQuantMatch ||
    options.hasFinancialMatch ||
    options.hasBudgetMatch ||
    options.hasRedTeamMatch ||
    options.hasPhysicsMatch ||
    options.hasPlotMatch ||
    options.hasChemistryCalcMatch ||
    options.hasMoleculeViewMatch ||
    options.hasBiologyMatch ||
    options.hasElectronicsMatch ||
    options.hasMcuMatch ||
    options.hasLiveCodeMatch ||
    options.hasAlgoLabMatch ||
    options.hasRepoMatch ||
    options.hasPaperMatch
  ) {
    return null;
  }

  // Chặn mọi slash command hoặc URL thuộc nhánh khác
  if (OTHER_DOMAIN_SLASH_REGEX.test(raw) || OTHER_DOMAIN_URL_REGEX.test(raw)) {
    return null;
  }

  // ==================== SLASH COMMANDS TƯỜNG MINH (ƯU TIÊN CAO) ====================

  // A. /saveformula <tiêu đề> :: <công thức> [:: ghi chú]
  const saveCmd = raw.match(/^\/saveformula\b\s*([\s\S]*)$/i);
  if (saveCmd) {
    const draft = parseSaveFormulaDraft(saveCmd[1]);
    if (!draft) return null;
    return {
      mode: 'save',
      domain: draft.domain,
      query: draft.title,
      saveDraft: draft,
      isZeroToken: true,
    };
  }

  // B. /cheatsheet [môn | từ khóa] hoặc /formula <từ khóa>
  const cheatsheetCmd = raw.match(/^\/(?:cheatsheet|formula)\b\s*([\s\S]*)$/i);
  if (cheatsheetCmd) {
    const arg = (cheatsheetCmd[1] || '').trim();
    const isFormulaCmd = /^\/formula\b/i.test(raw);
    if (isFormulaCmd && !arg) {
      return {
        mode: 'cheatsheet',
        query: '',
        isZeroToken: true,
      };
    }
    const parsed = parseLabDomainFromToken(arg);
    return {
      mode: 'cheatsheet',
      ...(parsed.domain ? { domain: parsed.domain } : {}),
      query: parsed.domain ? parsed.remainder : arg,
      isZeroToken: true,
    };
  }

  // C. /flashcards [môn] hoặc /quizme [môn]
  const flashcardCmd = raw.match(/^\/(?:flashcards?|quizme)\b\s*([\s\S]*)$/i);
  if (flashcardCmd) {
    const arg = (flashcardCmd[1] || '').trim();
    const parsed = parseLabDomainFromToken(arg);
    return {
      mode: 'flashcards',
      ...(parsed.domain ? { domain: parsed.domain } : {}),
      query: parsed.domain ? parsed.remainder : arg,
      isZeroToken: true,
    };
  }

  // ==================== TƯỜNG LỬA TÂM LÝ / ĐỜI THƯỜNG CHO NGÔN NGỮ TỰ NHIÊN ====================
  if (
    options.personaMode === 'COMPANION_MIRROR' ||
    options.psychState === 'MASKED_SADNESS' ||
    options.psychState === 'STRESSED_OVERWHELMED'
  ) {
    return null;
  }

  const folded = foldVietnameseText(raw);
  if (EMOTIONAL_VENT_REGEX.test(folded) || FINANCE_OR_REDTEAM_REGEX.test(folded)) {
    return null;
  }

  // ==================== NGÔN NGỮ TỰ NHIÊN RÕ RÀNG ====================

  // D. Tạo bộ Flashcards / Cheatsheet bằng AI từ bài học / đoạn trên
  const genAiMatch = folded.match(
    /(?:tao\s+(?:bo\s+)?(?:flashcards?|the\s+ghi\s+nho)|bien\s+(?:phan|doan|bai)\s+(?:vua\s+roi|tren|nay)\s+thanh\s+(?:the\s+ghi\s+nho|flashcards?|cheatsheet))/i
  );
  if (genAiMatch) {
    const afterTopic = folded
      .replace(/^.*?(?:tu|ve|cho)\s+/i, '')
      .replace(/(?:thanh\s+(?:the\s+ghi\s+nho|flashcards?|cheatsheet)).*$/i, '')
      .trim();
    const parsed = parseLabDomainFromToken(afterTopic);
    return {
      mode: 'generate_ai',
      ...(parsed.domain ? { domain: parsed.domain } : {}),
      query: raw.slice(0, 180),
      isZeroToken: false,
    };
  }

  // E. Ôn tập Flashcards ngoại tuyến (0-token)
  const flashNlMatch = folded.match(
    /^(?:hay\s+|cho\s+(?:minh|toi|t)\s+)?(?:on(?:\s+tap)?\s+flashcards?|luyen\s+the\s+ghi\s+nho|kiem\s+tra\s+cong\s+thuc\s+can\s+on(?:\s+hom\s+nay)?)\b\s*(.*)$/i
  );
  if (flashNlMatch) {
    const tail = (flashNlMatch[1] || '')
      .replace(/^(?:mon|ve|phan|chu\s+de)\s+/i, '')
      .replace(/\s*(?:hom\s+nay|di|nhe|nha)$/i, '')
      .trim();
    const parsed = parseLabDomainFromToken(tail);
    return {
      mode: 'flashcards',
      ...(parsed.domain ? { domain: parsed.domain } : {}),
      query: parsed.domain ? parsed.remainder : tail,
      isZeroToken: true,
    };
  }

  // F. Tra cứu Cheatsheet ngoại tuyến (0-token)
  const cheatNlMatch = folded.match(
    /^(?:hay\s+|cho\s+(?:minh|toi|t)\s+)?(?:mo\s+so\s+tay\s+cong\s+thuc|xem\s+cheatsheet|tra\s+nhanh\s+cong\s+thuc|so\s+tay\s+cong\s+thuc)\b\s*(.*)$/i
  );
  if (cheatNlMatch) {
    const tail = (cheatNlMatch[1] || '')
      .replace(/\s+trong\s+so\s+tay.*$/i, '')
      .replace(/^(?:mon|ve|phan|chu\s+de)\s+/i, '')
      .replace(/\s*(?:di|nhe|nha|giup\s+minh)$/i, '')
      .trim();
    const parsed = parseLabDomainFromToken(tail);
    return {
      mode: 'cheatsheet',
      ...(parsed.domain ? { domain: parsed.domain } : {}),
      query: parsed.domain ? parsed.remainder : tail,
      isZeroToken: true,
    };
  }

  return null;
}

/**
 * Đóng gói metadata gọn LabNotebookCompactMeta luôn <= 1200 byte JSON UTF-8.
 */
export function buildLabNotebookCompactMeta(params: {
  mode: 'cheatsheet' | 'save' | 'flashcards';
  query?: string;
  domain?: LabFormulaDomain;
  totalMatches: number;
  dueCount: number;
  savedStatus?: 'created' | 'updated';
  entries: readonly LabFormulaEntry[];
}): LabNotebookCompactMeta {
  const baseEntries = params.entries.slice(0, 4);

  const buildPayload = (
    maxItems: number,
    formulaMax: number,
    varsMax: number,
    noteMax: number
  ): LabNotebookCompactMeta => ({
    mode: params.mode,
    ...(params.query ? { query: clamp(params.query, 64) } : {}),
    ...(params.domain ? { domain: params.domain } : {}),
    totalMatches: params.totalMatches,
    dueCount: params.dueCount,
    ...(params.savedStatus ? { savedStatus: params.savedStatus } : {}),
    items: baseEntries.slice(0, maxItems).map((e) => ({
      id: e.id.slice(0, 48),
      domain: e.domain,
      title: clamp(e.title, 80) || 'Công thức',
      formula: clamp(e.formula, formulaMax) || '',
      formulaKind: e.formulaKind,
      ...(varsMax > 0 && e.variables ? { variables: clamp(e.variables, varsMax) } : {}),
      ...(noteMax > 0 && e.note ? { note: clamp(e.note, noteMax) } : {}),
      ...(e.isBuiltin ? { isBuiltin: true } : {}),
    })),
  });

  // Thử nén theo bậc để luôn đảm bảo JSON <= 1200 bytes
  const tiers: Array<[number, number, number, number]> = [
    [4, 240, 110, 120],
    [4, 180, 70, 80],
    [3, 180, 70, 80],
    [3, 140, 0, 70],
    [2, 160, 0, 60],
    [1, 180, 0, 60],
  ];

  for (const [maxItems, fMax, vMax, nMax] of tiers) {
    const candidate = buildPayload(maxItems, fMax, vMax, nMax);
    if (utf8ByteLength(JSON.stringify(candidate)) <= 1200) {
      return candidate;
    }
  }

  return buildPayload(1, 120, 0, 0);
}

/**
 * Đóng gói ngữ cảnh AI cho nhánh tạo bộ Flashcards mới (<= 900 ký tự).
 */
export function buildLabFlashcardAiContextTag(
  match: LabNotebookRouteMatch,
  recentTopicHint?: string
): string {
  const domainHint = match.domain
    ? LAB_DOMAIN_META[match.domain].label
    : 'STEM tổng hợp';
  const cleanHint = (recentTopicHint || '').replace(/\s+/g, ' ').trim().slice(0, 260);
  const tag = `[LAB_FLASHCARD_CONTEXT: Người dùng muốn tạo bộ Flashcards/Cheatsheet STEM (${domainHint}). Xuất 3–5 công thức/khái niệm cốt lõi rõ ràng: mỗi mục có tiêu đề đậm ngắn gọn, công thức bọc chuẩn $$...$$ hoặc \\ce{...}, dòng chú giải biến & đơn vị SI (1 dòng), và mẹo nhớ mặt sau Flashcard (1 câu) để người dùng lưu bằng 1 chạm vào Sổ tay Lab.${
    cleanHint ? ` Chủ đề gần nhất: ${cleanHint}` : ''
  }]`;
  return tag.length > 900 ? `${tag.slice(0, 895)}...]` : tag;
}

/**
 * Thực thi 0-token cục bộ cho 3 nhánh: cheatsheet / save / flashcards (< 5ms).
 */
export function executeZeroTokenLabNotebookRoute(
  match: LabNotebookRouteMatch,
  vault: LabFormulaVaultState | undefined | null,
  sessionId?: string,
  now: number = Date.now()
): LabNotebookZeroTokenResult {
  // 1. Nhánh lưu công thức 0-token
  if (match.mode === 'save' && match.saveDraft) {
    const { status, entry, vault: nextVault } = upsertLabFormulaEntry(
      vault,
      {
        ...match.saveDraft,
        ...(sessionId ? { sourceSessionId: sessionId } : {}),
      },
      now
    );
    const allEntries = getAllLabFormulaEntries(nextVault);
    const stats = getLabVaultStats(allEntries, now);
    const meta = buildLabNotebookCompactMeta({
      mode: 'save',
      query: entry.title,
      domain: entry.domain,
      totalMatches: 1,
      dueCount: stats.dueCount,
      savedStatus: status,
      entries: [entry],
    });
    const verb = status === 'created' ? 'Đã lưu công thức mới' : 'Đã cập nhật công thức';
    return {
      replyText: `${verb} **${entry.title}** vào Sổ tay Lab (${LAB_DOMAIN_META[entry.domain].label}) • 0-token cục bộ.`,
      meta,
      updatedVault: nextVault,
      savedEntry: entry,
      sessionTitle: `Lưu Lab: ${entry.title.slice(0, 32)}`,
    };
  }

  const allEntries = getAllLabFormulaEntries(vault);
  const stats = getLabVaultStats(allEntries, now);

  // 2. Nhánh ôn tập Flashcards 0-token
  if (match.mode === 'flashcards') {
    const dueQueue = getDueFlashcards(allEntries, match.domain || 'all', now);
    const pool =
      dueQueue.length > 0
        ? dueQueue
        : searchLabCheatsheet(allEntries, match.query, match.domain || 'all');
    const domainName = match.domain ? LAB_DOMAIN_META[match.domain].label : '6 môn STEM';
    const meta = buildLabNotebookCompactMeta({
      mode: 'flashcards',
      query: match.query || undefined,
      domain: match.domain,
      totalMatches: pool.length,
      dueCount: dueQueue.length,
      entries: pool.slice(0, 4),
    });

    const replyText =
      dueQueue.length > 0
        ? `Phiên ôn **Flashcards SM-2 (${domainName})** sẵn sàng: hiện có **${dueQueue.length} thẻ đến hạn** (ngoại tuyến • 0-token). Lật thẻ mẫu bên dưới hoặc mở Sổ tay Lab để luyện toàn bộ.`
        : `Tuyệt vời — hiện không có thẻ quá hạn ở **${domainName}**. Bạn vẫn có thể ôn nhanh **${pool.length} thẻ** bên dưới hoặc mở Sổ tay Lab.`;

    return {
      replyText,
      meta,
      sessionTitle: `Flashcards: ${domainName}`.slice(0, 38),
    };
  }

  // 3. Nhánh tra cứu Cheatsheet ngoại tuyến 0-token
  const matches = searchLabCheatsheet(allEntries, match.query, match.domain || 'all');
  const domainLabel = match.domain ? LAB_DOMAIN_META[match.domain].label : 'Sổ tay Lab STEM';
  const meta = buildLabNotebookCompactMeta({
    mode: 'cheatsheet',
    query: match.query || undefined,
    domain: match.domain,
    totalMatches: matches.length,
    dueCount: stats.dueCount,
    entries: matches.slice(0, 4),
  });

  const replyText =
    matches.length > 0
      ? `Tìm thấy **${matches.length} công thức** trong **${domainLabel}**${
          match.query ? ` cho "${match.query}"` : ''
        } (ngoại tuyến • 0-token).`
      : `Không tìm thấy công thức khớp "${match.query}" trong ${domainLabel}. Bạn có thể bấm mở Sổ tay Lab bên dưới để thêm công thức mới hoặc dùng \`/saveformula Tiêu đề :: Công thức\`.`;

  return {
    replyText,
    meta,
    sessionTitle: match.query
      ? `Cheatsheet: ${match.query.slice(0, 26)}`
      : `Cheatsheet ${domainLabel}`.slice(0, 38),
  };
}
