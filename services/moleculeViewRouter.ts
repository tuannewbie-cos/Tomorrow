// services/moleculeViewRouter.ts — Tomorrow v4.32 (Day 36 — Phase 3 STEM Lab)
// Deterministic, 0-token (< 2ms) Intent Router for 118-Element Periodic Table & 2D/3D Molecule Viewer.
// Enforces Zero-Collision Guard against Companion/Empathy/STOP/PING, Finance (Days 22–25),
// Physics Plotter (Day 34), and Day 35 pure Chemistry calculations (balance, pH, molar mass, concentration, yield).

import {
  CATEGORY_LABELS_VI,
  PHASE_LABELS_VI,
  compareElementBonding,
  findElementByQuery,
  getElementByZ,
  type ElementBondComparison,
  type PeriodicElement,
} from './periodicTableService';
import {
  LOCAL_3D_MOLECULES,
  parseSmilesTo2DGraph,
  resolveLocalMoleculePresetKey,
  type MoleculeStructure,
} from './moleculeStructureService';

export interface MoleculeViewCompactMeta {
  kind: 'element' | 'element_compare' | 'molecule';
  elementZ?: number;
  compareZ?: [number, number];
  moleculeSeed?: {
    name: string;
    formula?: string;
    presetKey?: string;
    cid?: number;
    smiles?: string;
    preferredMode?: '2d' | '3d';
  };
}

export interface MoleculeViewRouterContext {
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
}

export interface MoleculeViewRouteResult {
  matched: true;
  trigger: 'command' | 'natural_language';
  pureDirectExec: boolean;
  meta: MoleculeViewCompactMeta;
  contextTag: string; // Guaranteed <= 900 chars
  directReply: string;
  tier1EngineTag: 'local_periodic_engine' | 'pubchem_3d_structure';
  element?: PeriodicElement;
  bondCompare?: ElementBondComparison;
  localStructure?: MoleculeStructure;
}

function foldVi(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================================
// 1. ZERO-COLLISION EXCLUSION GUARD
// ============================================================================

const SOCIAL_OR_STOP_EXACT = new Set([
  'ok', 'okk', 'oke', 'okey', 'uk', 'uhm', 'um', 'ừ', 'ừm', 'ờ', 'hi', 'hello', 'yo', 'hey',
  'ping', 'test', 'sybau', 'thôi', 'thoi', 'bye', 'tạm biệt', 'tam biet', 'ngủ ngon', 'ngu ngon',
]);

const IDIOM_OR_EMPATHY_PATTERN =
  /(?:phan ung hoa hoc voi (?:crush|ai|ban|em|anh|nguoi)|khong co phan ung hoa hoc|khong khi cang qua|nong do drama|tinh cam.*hoa hoc|bo tay|met moi qua|buon qua|chan doi|overthinking|:\(|T_T)/i;

const FINANCE_EXCLUSION_PATTERN =
  /(?:gia vang|gia xang|gia dau|gia bitcoin|btc|eth|vn-?index|co phieu|chung khoan|lai kep|tinh\s+p\/e|tinh\s+dcf|tinh\s+irr|tinh\s+npv|bao cao tai chinh|chi tieu|ngan sach|ty gia|usd\/vnd)/i;

const PHYSICS_PLOT_EXCLUSION_PATTERN =
  /(?:^\s*\/(?:plot|graph|physics|phys|mech|unit|py|sympy|solve)\b|ve do thi\s+(?:ham|y\s*=|f\(|sin|cos|parabol|nem xien|song|dao dong)|do thi ham so|nem xien|dao dong dieu hoa)/i;

// Yield 100% to Day 35 Chemistry Engine for pure equation balancing, pH, molar mass, concentration, yield
const DAY35_CHEM_CALC_EXCLUSION_PATTERN =
  /(?:^\s*\/(?:balance|canbang|chem|pubchem)\b|(?:can bang|balance)\s+(?:phuong trinh|pt|phan ung|[A-Z])|->|-->|=>|⇌|tinh\s+(?:ph|poh|khoi luong mol|phan tu khoi|nong do|so mol|hieu suat|the tich khi)|khoi luong mol\s+cua|dung dich\s+(?:hcl|naoh|h2so4|ch3cooh|nh3|koh|hno3)|pha loang\s+dung dich)/i;

function isExplicitDay36Command(text: string): boolean {
  return /^\s*\/(?:ptable|element|mol|molecule|smiles)\b/i.test(text || '');
}

/**
 * Compacts MoleculeViewCompactMeta to strictly <= 1200 bytes JSON for CHAT_SESSIONS_V2 storage.
 * Never persists raw 3D coordinate arrays or heavy PubChem JSON payloads.
 */
export function sanitizeMoleculeViewMetaForStorage(
  meta: MoleculeViewCompactMeta
): MoleculeViewCompactMeta {
  const clean: MoleculeViewCompactMeta = {
    kind: meta.kind,
  };
  if (typeof meta.elementZ === 'number' && meta.elementZ >= 1 && meta.elementZ <= 118) {
    clean.elementZ = Math.floor(meta.elementZ);
  }
  if (
    Array.isArray(meta.compareZ) &&
    meta.compareZ.length === 2 &&
    meta.compareZ.every((z) => typeof z === 'number' && z >= 1 && z <= 118)
  ) {
    clean.compareZ = [Math.floor(meta.compareZ[0]), Math.floor(meta.compareZ[1])];
  }
  if (meta.moleculeSeed) {
    clean.moleculeSeed = {
      name: (meta.moleculeSeed.name || '').slice(0, 120),
      formula: meta.moleculeSeed.formula ? meta.moleculeSeed.formula.slice(0, 64) : undefined,
      presetKey: meta.moleculeSeed.presetKey ? meta.moleculeSeed.presetKey.slice(0, 48) : undefined,
      cid:
        typeof meta.moleculeSeed.cid === 'number' && Number.isFinite(meta.moleculeSeed.cid)
          ? Math.floor(meta.moleculeSeed.cid)
          : undefined,
      smiles: meta.moleculeSeed.smiles ? meta.moleculeSeed.smiles.slice(0, 256) : undefined,
      preferredMode: meta.moleculeSeed.preferredMode === '2d' ? '2d' : meta.moleculeSeed.preferredMode === '3d' ? '3d' : undefined,
    };
  }

  // Enforce strict <= 1200 bytes budget
  if (JSON.stringify(clean).length > 1200 && clean.moleculeSeed?.smiles) {
    clean.moleculeSeed.smiles = clean.moleculeSeed.smiles.slice(0, 128);
  }
  return clean;
}

export function buildMoleculePtableContextTag(params: {
  meta: MoleculeViewCompactMeta;
  element?: PeriodicElement;
  bondCompare?: ElementBondComparison;
  localStructure?: MoleculeStructure;
}): string {
  const { meta, element, bondCompare, localStructure } = params;
  const lines: string[] = [`[MOLECULE_PTABLE_CONTEXT: kind=${meta.kind}]`];

  if (meta.kind === 'element' && element) {
    lines.push(
      `- Nguyên tố: ${element.symbol} (Z=${element.Z}) — ${element.nameVi} / ${element.nameEn}`,
      `- Nguyên tử khối: ${element.atomicMass} u | Chu kỳ ${element.period} • Nhóm ${element.group ?? 'f-block'} • Khối ${element.block}`,
      `- Phân loại: ${CATEGORY_LABELS_VI[element.category]} | Trạng thái STP: ${PHASE_LABELS_VI[element.phaseAtSTP]}`,
      `- Cấu hình electron: ${element.electronConfig} (LaTeX: $${element.electronConfigLatex}$)`,
      `- Phân bố lớp vỏ Bohr: [${element.shells.join(', ')}] (tổng = ${element.Z})`,
      `- Độ âm điện Pauling: ${element.electronegativity !== null ? element.electronegativity : 'Chưa xác định'} | Số oxi hóa: ${element.oxidationStates}`
    );
  } else if (meta.kind === 'element_compare' && bondCompare?.elementA && bondCompare.elementB) {
    const a = bondCompare.elementA;
    const b = bondCompare.elementB;
    lines.push(
      `- So sánh: ${a.symbol} (Z=${a.Z}, χ=${a.electronegativity ?? 'N/A'}) vs ${b.symbol} (Z=${b.Z}, χ=${b.electronegativity ?? 'N/A'})`,
      `- Hiệu độ âm điện Δχ = ${bondCompare.deltaElectronegativity !== null ? bondCompare.deltaElectronegativity.toFixed(2) : 'N/A'}`,
      `- Phân loại liên kết: ${bondCompare.classificationVi}`,
      `- Nhận xét phân cực: ${bondCompare.polarityNote}`
    );
  } else if (meta.kind === 'molecule' && meta.moleculeSeed) {
    const seed = meta.moleculeSeed;
    lines.push(
      `- Phân tử: ${seed.name}${seed.formula ? ` (${seed.formula})` : ''}`,
      `- Chế độ hiển thị: ${(seed.preferredMode || (localStructure?.has3DCoords ? '3d' : '2d')).toUpperCase()}`
    );
    if (localStructure) {
      lines.push(
        `- Nguồn dữ liệu: ${localStructure.source} | Số nguyên tử: ${localStructure.atoms.length} | Số liên kết: ${localStructure.bonds.length}`
      );
      if (localStructure.molecularWeight) {
        lines.push(`- Khối lượng mol: ${localStructure.molecularWeight} g/mol`);
      }
      if (localStructure.iupacName) {
        lines.push(`- Tên IUPAC: ${localStructure.iupacName}`);
      }
    }
    if (seed.cid) lines.push(`- PubChem CID: ${seed.cid}`);
    if (seed.smiles) lines.push(`- SMILES: ${seed.smiles}`);
  }

  return lines.join('\n').slice(0, 900);
}

function buildElementDirectReply(el: PeriodicElement): string {
  return [
    `Thông tin nguyên tố **${el.nameVi} (${el.symbol})** — Z = ${el.Z}:`,
    `- Nguyên tử khối: **${el.atomicMass} u** • Chu kỳ ${el.period}, Nhóm ${el.group ?? 'f-block'} (khối \`${el.block}\`)`,
    `- Cấu hình electron: $${el.electronConfigLatex}$`,
    `- Phân bố lớp vỏ: \`${el.shells.join(' – ')}\` • Độ âm điện Pauling: **${el.electronegativity ?? 'N/A'}** • Số oxi hóa: \`${el.oxidationStates}\``,
  ].join('\n');
}

function buildCompareDirectReply(cmp: ElementBondComparison): string {
  if (!cmp.elementA || !cmp.elementB) return cmp.summary;
  const a = cmp.elementA;
  const b = cmp.elementB;
  const dStr = cmp.deltaElectronegativity !== null ? cmp.deltaElectronegativity.toFixed(2) : 'N/A';
  return [
    `Đối chiếu liên kết giữa **${a.nameVi} (${a.symbol})** và **${b.nameVi} (${b.symbol})**:`,
    `- Độ âm điện Pauling: $\\chi(\\text{${a.symbol}}) = ${a.electronegativity ?? '\\text{N/A}'}$, $\\chi(\\text{${b.symbol}}) = ${b.electronegativity ?? '\\text{N/A}'}$`,
    `- Hiệu độ âm điện: $\\Delta\\chi = ${dStr}$ → **${cmp.classificationVi}**`,
    `- ${cmp.polarityNote}`,
  ].join('\n');
}

function buildMoleculeDirectReply(
  meta: MoleculeViewCompactMeta,
  localStructure?: MoleculeStructure
): string {
  const seed = meta.moleculeSeed!;
  const formulaLatex = seed.formula ? `$\\ce{${seed.formula}}$` : '';
  const modeLabel = (seed.preferredMode || (localStructure?.has3DCoords ? '3d' : '2d')).toUpperCase();
  const lines = [
    `Cấu trúc phân tử **${seed.name}**${formulaLatex ? ` (${formulaLatex})` : ''} — chế độ **${modeLabel}**:`,
  ];
  if (localStructure?.molecularWeight) {
    lines.push(`- Khối lượng mol: **${localStructure.molecularWeight} g/mol** (${localStructure.atoms.length} nguyên tử, ${localStructure.bonds.length} liên kết)`);
  }
  if (seed.smiles) {
    lines.push(`- SMILES: \`${seed.smiles}\``);
  }
  lines.push('- Kéo trực tiếp trên thẻ bên dưới để xoay 360° hoặc chuyển đổi 2D/3D.');
  return lines.join('\n');
}

function buildElementResult(
  el: PeriodicElement,
  trigger: 'command' | 'natural_language'
): MoleculeViewRouteResult {
  const meta = sanitizeMoleculeViewMetaForStorage({
    kind: 'element',
    elementZ: el.Z,
  });
  return {
    matched: true,
    trigger,
    pureDirectExec: trigger === 'command',
    meta,
    contextTag: buildMoleculePtableContextTag({ meta, element: el }),
    directReply: buildElementDirectReply(el),
    tier1EngineTag: 'local_periodic_engine',
    element: el,
  };
}

function buildCompareResult(
  elA: PeriodicElement,
  elB: PeriodicElement,
  trigger: 'command' | 'natural_language'
): MoleculeViewRouteResult {
  const cmp = compareElementBonding(elA.symbol, elB.symbol);
  const meta = sanitizeMoleculeViewMetaForStorage({
    kind: 'element_compare',
    compareZ: [elA.Z, elB.Z],
  });
  return {
    matched: true,
    trigger,
    pureDirectExec: trigger === 'command',
    meta,
    contextTag: buildMoleculePtableContextTag({ meta, bondCompare: cmp }),
    directReply: buildCompareDirectReply(cmp),
    tier1EngineTag: 'local_periodic_engine',
    bondCompare: cmp,
  };
}

function buildMoleculeResultFromQuery(
  rawQuery: string,
  trigger: 'command' | 'natural_language',
  preferredMode?: '2d' | '3d',
  explicitSmiles?: string
): MoleculeViewRouteResult | null {
  if (explicitSmiles) {
    const parsed = parseSmilesTo2DGraph(explicitSmiles);
    if (!parsed.ok || !parsed.structure) return null;
    const st = parsed.structure;
    const meta = sanitizeMoleculeViewMetaForStorage({
      kind: 'molecule',
      moleculeSeed: {
        name: st.name,
        formula: st.formula,
        smiles: st.smiles,
        preferredMode: '2d',
      },
    });
    return {
      matched: true,
      trigger,
      pureDirectExec: trigger === 'command',
      meta,
      contextTag: buildMoleculePtableContextTag({ meta, localStructure: st }),
      directReply: buildMoleculeDirectReply(meta, st),
      tier1EngineTag: 'local_periodic_engine',
      localStructure: st,
    };
  }

  const cleaned = (rawQuery || '')
    .trim()
    .replace(/^(?:cua|của|phan tu|phân tử|chat|chất|hop chat|hợp chất)\s+/i, '')
    .replace(/[?!.,;:"'“”‘’]+$/g, '')
    .trim();
  if (!cleaned) return null;

  const presetKey = resolveLocalMoleculePresetKey(cleaned);
  if (presetKey) {
    const st = LOCAL_3D_MOLECULES[presetKey];
    const mode: '2d' | '3d' = preferredMode || '3d';
    const meta = sanitizeMoleculeViewMetaForStorage({
      kind: 'molecule',
      moleculeSeed: {
        name: st.name,
        formula: st.formula,
        presetKey,
        cid: st.cid,
        smiles: st.smiles,
        preferredMode: mode,
      },
    });
    return {
      matched: true,
      trigger,
      pureDirectExec: trigger === 'command',
      meta,
      contextTag: buildMoleculePtableContextTag({ meta, localStructure: st }),
      directReply: buildMoleculeDirectReply(meta, st),
      tier1EngineTag: 'pubchem_3d_structure',
      localStructure: st,
    };
  }

  // Fallback: compound to be loaded via PubChem 3D/2D proxy in MoleculeViewerCard
  const meta = sanitizeMoleculeViewMetaForStorage({
    kind: 'molecule',
    moleculeSeed: {
      name: cleaned,
      preferredMode: preferredMode || '3d',
    },
  });
  return {
    matched: true,
    trigger,
    pureDirectExec: trigger === 'command',
    meta,
    contextTag: buildMoleculePtableContextTag({ meta }),
    directReply: buildMoleculeDirectReply(meta),
    tier1EngineTag: 'pubchem_3d_structure',
  };
}

// ============================================================================
// 2. MAIN ROUTER FUNCTION (< 2ms, 0 TOKEN)
// ============================================================================

export function analyzeMoleculeViewIntent(
  userText: string,
  ctx: MoleculeViewRouterContext = {}
): MoleculeViewRouteResult | null {
  const raw = (userText || '').trim();
  if (!raw || raw.length > 500) return null;

  const isCommand = isExplicitDay36Command(raw);
  const folded = foldVi(raw);

  // Zero-Collision Guard for non-commands
  if (!isCommand) {
    if (
      ctx.personaMode === 'COMPANION_MIRROR' ||
      ctx.psychState === 'MASKED_SADNESS' ||
      ctx.intentMode === 'STOP_SIGNAL' ||
      ctx.intentMode === 'PING' ||
      ctx.hasQuantMatch ||
      ctx.hasFinancialMatch ||
      ctx.hasBudgetMatch ||
      ctx.hasRedTeamMatch ||
      ctx.hasPhysicsMatch ||
      ctx.hasPlotMatch ||
      ctx.hasChemistryCalcMatch
    ) {
      return null;
    }
    if (SOCIAL_OR_STOP_EXACT.has(folded)) return null;
    if (IDIOM_OR_EMPATHY_PATTERN.test(folded)) return null;
    if (FINANCE_EXCLUSION_PATTERN.test(folded)) return null;
    if (PHYSICS_PLOT_EXCLUSION_PATTERN.test(folded)) return null;
    if (DAY35_CHEM_CALC_EXCLUSION_PATTERN.test(folded)) return null;
  }

  // ---- A. EXPLICIT COMMANDS ----
  // 1. /ptable [query] or /element <query> [query2]
  const ptableCmd = raw.match(/^\s*\/(?:ptable|element)\b(?:\s+(.+))?$/i);
  if (ptableCmd) {
    const arg = (ptableCmd[1] || '').trim();
    if (!arg) {
      // Default to Hydrogen or Carbon when invoked bare so user immediately gets an interactive card
      const h = getElementByZ(1)!;
      return buildElementResult(h, 'command');
    }
    // Check two-element compare: "/element Na Cl" or "/ptable Na vs Cl" or "/element Na và Cl"
    const pairMatch = arg.match(/^([^\s,]+)\s*(?:vs\.?|và|va|voi|với|[-–,&])\s*([^\s,]+)$/i) ||
      arg.match(/^([A-Za-z]{1,2}|\d{1,3})\s+([A-Za-z]{1,2}|\d{1,3})$/);
    if (pairMatch) {
      const elA = findElementByQuery(pairMatch[1]);
      const elB = findElementByQuery(pairMatch[2]);
      if (elA && elB) {
        return buildCompareResult(elA, elB, 'command');
      }
    }
    const singleEl = findElementByQuery(arg);
    if (singleEl) {
      return buildElementResult(singleEl, 'command');
    }
    return null;
  }

  // 2. /smiles <smiles>
  const smilesCmd = raw.match(/^\s*\/smiles\s+(\S+)(?:\s+.*)?$/i);
  if (smilesCmd) {
    return buildMoleculeResultFromQuery(smilesCmd[1], 'command', '2d', smilesCmd[1]);
  }

  // 3. /mol <query> or /molecule <query>
  const molCmd = raw.match(/^\s*\/(?:mol|molecule)\s+(.+)$/i);
  if (molCmd) {
    const arg = molCmd[1].trim();
    const want2d = /\b2d\b/i.test(arg);
    const cleanedArg = arg.replace(/\b(?:2d|3d)\b/gi, '').trim();
    return buildMoleculeResultFromQuery(cleanedArg || arg, 'command', want2d ? '2d' : '3d');
  }

  // ---- B. HIGH-CONFIDENCE NATURAL LANGUAGE ----

  // B1. Compare electronegativity / bonding of 2 elements
  // e.g. "so sánh độ âm điện của Na và Cl", "so sánh liên kết giữa C và H"
  const compareNl = folded.match(
    /(?:so sanh\s+(?:do am dien|lien ket|tinh chat)(?:\s+(?:cua|giua))?|do am dien\s+giua|lien ket\s+giua)\s+([a-z0-9\s]{1,20}?)\s+(?:va|voi|vs|&|-)\s+([a-z0-9\s]{1,20}?)(?:\s+(?:la gi|nhu the nao|thuoc loai nao|trong bang tuan hoan))?$/i
  );
  if (compareNl) {
    const elA = findElementByQuery(compareNl[1].trim());
    const elB = findElementByQuery(compareNl[2].trim());
    if (elA && elB) {
      return buildCompareResult(elA, elB, 'natural_language');
    }
  }

  // B2. Electron configuration / Bohr shell / Periodic table element info / Atomic number Z
  // e.g. "cấu hình electron của Cu", "thông tin nguyên tố sắt trong bảng tuần hoàn",
  // "nguyên tố số hiệu 79 là gì", "vẽ mô hình lớp vỏ electron của Clo"
  const elemPatterns: RegExp[] = [
    /(?:cau hinh\s+(?:electron|e)|phan bo\s+(?:lop vo|vo)\s+electron|mo hinh\s+(?:bohr|lop vo\s+electron|nguyen tu))\s+(?:cua\s+)?(?:nguyen to\s+)?([a-z0-9\s]{1,24}?)(?:\s+(?:la gi|nhu the nao|trong bang tuan hoan))?$/i,
    /(?:thong tin|tra cuu|xem|tim)\s+nguyen to\s+([a-z0-9\s]{1,24}?)(?:\s+(?:trong bang tuan hoan|la gi))?$/i,
    /nguyen to\s+(?:co\s+)?(?:so hieu(?:\s+nguyen tu)?|z)\s*(?:=|la|:)?\s*(\d{1,3})\b/i,
    /(?:do am dien|so oxi hoa|chu ky|nhom)\s+(?:cua\s+)?nguyen to\s+([a-z0-9\s]{1,24}?)(?:\s+la gi)?$/i,
  ];
  for (const pat of elemPatterns) {
    const m = folded.match(pat);
    if (m && m[1]) {
      const candidate = m[1].trim().replace(/\s+(la gi|trong bang tuan hoan|nhu the nao)$/i, '').trim();
      const el = findElementByQuery(candidate);
      if (el) {
        return buildElementResult(el, 'natural_language');
      }
    }
  }

  // B3. Natural language SMILES drawing: "vẽ cấu trúc SMILES CCO"
  const smilesNl = raw.match(/(?:vẽ|ve|hiển thị|hien thi|render|xem)\s+(?:cấu trúc|cau truc|phân tử|phan tu)?\s*smiles\s+([^\s,;]+)/i);
  if (smilesNl && smilesNl[1]) {
    return buildMoleculeResultFromQuery(smilesNl[1], 'natural_language', '2d', smilesNl[1]);
  }

  // B4. Natural language 2D/3D Molecule Structure:
  // e.g. "vẽ cấu trúc phân tử caffeine", "hiển thị cấu trúc 3D của benzen",
  // "mô hình 3D phân tử aspirin", "vẽ cấu trúc 3D phân tử aspirin"
  const molNl = folded.match(
    /(?:ve|hien thi|xem|mo phong|dung|tao)?\s*(?:cau truc|mo hinh)\s*(?:(2d|3d)\s+)?(?:cua\s+)?(?:phan tu\s+)?(?:(2d|3d)\s+)?(?:cua\s+)?([a-z0-9\s\-]{2,36})$/i
  );
  if (molNl) {
    const modeToken = (molNl[1] || molNl[2] || '').toLowerCase();
    const target = (molNl[3] || '')
      .replace(/^(?:phan tu|hop chat|chat|cua)\s+/i, '')
      .replace(/\s+(?:o dang|dang|che do)\s+(?:2d|3d)$/i, '')
      .trim();
    // Ensure we don't accidentally match non-chemistry phrases like "cấu trúc dữ liệu" or "mô hình kinh doanh"
    const NON_MOLECULE_TARGETS = /(?:du lieu|thu muc|code|du an|kinh doanh|tai chinh|mang|he thong|de tai|bai luan|ngon ngu|cau truc cau|lop vo|nguyen tu|bohr)/i;
    if (target && !NON_MOLECULE_TARGETS.test(target)) {
      const hasMoleculeCue =
        /(?:phan tu|3d|2d)/.test(folded) || Boolean(resolveLocalMoleculePresetKey(target));
      if (hasMoleculeCue) {
        const preferredMode: '2d' | '3d' = modeToken === '2d' ? '2d' : '3d';
        return buildMoleculeResultFromQuery(target, 'natural_language', preferredMode);
      }
    }
  }

  return null;
}
