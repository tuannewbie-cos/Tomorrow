// services/pubchemService.ts — Tomorrow v4.31 (Day 35 — Phase 3 STEM Lab)
// Free PubChem PUG-REST Client routed 100% through existing /api/proxy (SCIENCE_STATIC + SmartCache SWR)
// Zero new Vercel Serverless Function slots. Includes 50+ Vietnamese-to-PubChem compound dictionary & local offline fallback.

import { fetchViaEdgeProxy } from './edgeProxyService';
import {
  calculateMolarMass,
  formatFormulaToLatexCe,
  parseChemicalFormula,
  roundChem,
  sanitizeChemistryMetaForStorage,
  buildChemistryContextTag,
  type ChemistryMessageMeta,
} from './chemistryEngineService';

export interface PubChemCompoundResult {
  ok: boolean;
  query: string;
  resolvedQuery: string;
  source: 'PUBCHEM_API' | 'LOCAL_FALLBACK';
  cid?: number;
  molecularFormula: string;
  latexCe: string;
  molecularWeight: number;
  exactMass?: number;
  iupacName?: string;
  canonicalSmiles?: string;
  xLogP?: number;
  tpsa?: number;
  hBondDonors?: number;
  hBondAcceptors?: number;
  charge?: number;
  pubchemUrl?: string;
  structureImage2DUrl?: string;
  fromCache?: boolean;
  executionMs: number;
  error?: string;
}

/**
 * Dictionary mapping 50+ Vietnamese chemical names (accent-folded) to standard PubChem English names.
 */
export const VI_CHEM_NAME_MAP: Readonly<Record<string, string>> = Object.freeze({
  'axit sunfuric': 'sulfuric acid',
  'acid sunfuric': 'sulfuric acid',
  'axit clohidric': 'hydrochloric acid',
  'axit clohydric': 'hydrochloric acid',
  'acid clohidric': 'hydrochloric acid',
  'axit nitric': 'nitric acid',
  'acid nitric': 'nitric acid',
  'axit axetic': 'acetic acid',
  'acid axetic': 'acetic acid',
  'giam an': 'acetic acid',
  'axit photphoric': 'phosphoric acid',
  'axit fomic': 'formic acid',
  'axit citric': 'citric acid',
  'axit oxalic': 'oxalic acid',
  'axit cacbonic': 'carbonic acid',
  'axit benzoic': 'benzoic acid',
  'axit lactic': 'lactic acid',
  'axit salicylic': 'salicylic acid',
  'axit axetylsalixylic': 'aspirin',
  'natri hidroxit': 'sodium hydroxide',
  'natri hydroxit': 'sodium hydroxide',
  'xut': 'sodium hydroxide',
  'xut an da': 'sodium hydroxide',
  'kali hidroxit': 'potassium hydroxide',
  'kali hydroxit': 'potassium hydroxide',
  'canxi hidroxit': 'calcium hydroxide',
  'nuoc voi trong': 'calcium hydroxide',
  'voi toi': 'calcium hydroxide',
  'amoniac': 'ammonia',
  'ancol etylic': 'ethanol',
  'ruou etylic': 'ethanol',
  'etanol': 'ethanol',
  'con etylic': 'ethanol',
  'metanol': 'methanol',
  'ancol metylic': 'methanol',
  'glucozo': 'glucose',
  'duong nho': 'glucose',
  'fructozo': 'fructose',
  'saccarozo': 'sucrose',
  'duong mia': 'sucrose',
  'mantoz': 'maltose',
  'mantozo': 'maltose',
  'benzen': 'benzene',
  'toluen': 'toluene',
  'phenol': 'phenol',
  'anilin': 'aniline',
  'stiren': 'styrene',
  'metan': 'methane',
  'etan': 'ethane',
  'propan': 'propane',
  'butan': 'butane',
  'etilen': 'ethylene',
  'axetilen': 'acetylene',
  'axeton': 'acetone',
  'fomandehit': 'formaldehyde',
  'andehit fomic': 'formaldehyde',
  'andehit axetic': 'acetaldehyde',
  'glixerol': 'glycerol',
  'glixerin': 'glycerol',
  'ure': 'urea',
  'caffein': 'caffeine',
  'cafein': 'caffeine',
  'aspirin': 'aspirin',
  'paracetamol': 'acetaminophen',
  'vitamin c': 'ascorbic acid',
  'axit ascorbic': 'ascorbic acid',
  'nuoc oxy gia': 'hydrogen peroxide',
  'oxy gia': 'hydrogen peroxide',
  'muoi an': 'sodium chloride',
  'natri clorua': 'sodium chloride',
  'da voi': 'calcium carbonate',
  'canxi cacbonat': 'calcium carbonate',
  'voi song': 'calcium oxide',
  'canxi oxit': 'calcium oxide',
  'thuoc tim': 'potassium permanganate',
  'kali pemanganat': 'potassium permanganate',
  'baking soda': 'sodium bicarbonate',
  'natri bicacbonat': 'sodium bicarbonate',
  'natri hidrocacbonat': 'sodium bicarbonate',
  'soda': 'sodium carbonate',
  'natri cacbonat': 'sodium carbonate',
  'dong sunfat': 'copper(II) sulfate',
  'dong(ii) sunfat': 'copper(II) sulfate',
  'sat(iii) oxit': 'iron(III) oxide',
  'sat(ii) sunfat': 'iron(II) sulfate',
  'bac nitrat': 'silver nitrate',
  'bari sunfat': 'barium sulfate',
  'nhom oxit': 'aluminum oxide',
  'khi cacbonic': 'carbon dioxide',
  'cacbon dioxit': 'carbon dioxide',
  'cacbon oxit': 'carbon monoxide',
  'luu huynh dioxit': 'sulfur dioxide',
  'nuoc': 'water',
});

function normalizeViKey(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface NormalizedPubChemQuery {
  kind: 'cid' | 'formula' | 'name';
  rawQuery: string;
  resolvedQuery: string;
  cid?: number;
}

/**
 * Normalizes a Vietnamese name, English/IUPAC name, chemical formula, or CID into a clean PubChem query.
 */
export function normalizePubChemQuery(rawQuery: string): NormalizedPubChemQuery {
  const cleaned = (rawQuery || '').trim().replace(/[?"'“”‘’]+/g, '').trim();
  const cidMatch = cleaned.match(/^(?:cid\s*:?\s*)?(\d{1,10})$/i);
  if (cidMatch) {
    const cid = parseInt(cidMatch[1], 10);
    return { kind: 'cid', rawQuery: cleaned, resolvedQuery: String(cid), cid };
  }

  const key = normalizeViKey(cleaned);
  if (VI_CHEM_NAME_MAP[key]) {
    return { kind: 'name', rawQuery: cleaned, resolvedQuery: VI_CHEM_NAME_MAP[key] };
  }

  // Check if a known formula maps directly via formula parser
  const formulaCheck = parseChemicalFormula(cleaned);
  if (formulaCheck.ok && /\d/.test(cleaned)) {
    return { kind: 'formula', rawQuery: cleaned, resolvedQuery: formulaCheck.formula };
  }

  return { kind: 'name', rawQuery: cleaned, resolvedQuery: cleaned };
}

export interface RawPubChemPropertyEntry {
  CID?: number;
  MolecularFormula?: string;
  MolecularWeight?: string | number;
  ExactMass?: string | number;
  IUPACName?: string;
  CanonicalSMILES?: string;
  ConnectivitySMILES?: string;
  IsomericSMILES?: string;
  XLogP?: number | string;
  TPSA?: number | string;
  HBondDonorCount?: number | string;
  HBondAcceptorCount?: number | string;
  Charge?: number | string;
}

export interface RawPubChemPropertyPayload {
  PropertyTable?: {
    Properties?: RawPubChemPropertyEntry[];
  };
}

interface RawPubChemCidListPayload {
  IdentifierList?: {
    CID?: number[];
  };
}

const PUBCHEM_PROPS =
  'MolecularFormula,MolecularWeight,ExactMass,IUPACName,CanonicalSMILES,ConnectivitySMILES,XLogP,TPSA,HBondDonorCount,HBondAcceptorCount,Charge';

function toOptNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

/**
 * Safely parses a PubChem PUG-REST property JSON payload into normalized PubChemCompoundResult.
 */
export function parsePubChemPropertyPayload(
  payload: unknown,
  query: string,
  resolvedQuery: string,
  options: { fromCache?: boolean; executionMs?: number } = {}
): PubChemCompoundResult {
  const execMs = Math.max(0, Math.round(options.executionMs ?? 0));
  const data = payload as RawPubChemPropertyPayload | null | undefined;
  const prop = data?.PropertyTable?.Properties?.[0];

  if (!prop || (!prop.MolecularFormula && !prop.CID)) {
    return {
      ok: false,
      query,
      resolvedQuery,
      source: 'PUBCHEM_API',
      molecularFormula: '',
      latexCe: '',
      molecularWeight: 0,
      executionMs: execMs,
      error: 'Không tìm thấy hợp chất phù hợp trên PubChem.',
    };
  }

  const cid = typeof prop.CID === 'number' && Number.isFinite(prop.CID) ? prop.CID : undefined;
  const formula = (prop.MolecularFormula || '').trim();
  const mw = toOptNumber(prop.MolecularWeight) ?? 0;
  const exactMass = toOptNumber(prop.ExactMass);
  const canonicalSmiles = (
    prop.CanonicalSMILES ||
    prop.ConnectivitySMILES ||
    prop.IsomericSMILES ||
    ''
  ).trim() || undefined;

  return {
    ok: true,
    query,
    resolvedQuery,
    source: 'PUBCHEM_API',
    cid,
    molecularFormula: formula,
    latexCe: formula ? formatFormulaToLatexCe(formula) : '',
    molecularWeight: roundChem(mw, 4),
    exactMass: exactMass !== undefined ? roundChem(exactMass, 4) : undefined,
    iupacName: prop.IUPACName ? String(prop.IUPACName).trim() : undefined,
    canonicalSmiles,
    xLogP: toOptNumber(prop.XLogP),
    tpsa: toOptNumber(prop.TPSA),
    hBondDonors: toOptNumber(prop.HBondDonorCount),
    hBondAcceptors: toOptNumber(prop.HBondAcceptorCount),
    charge: toOptNumber(prop.Charge),
    pubchemUrl: cid ? `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}` : undefined,
    structureImage2DUrl: cid
      ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/PNG?image_size=300x300`
      : undefined,
    fromCache: options.fromCache,
    executionMs: execMs,
  };
}

/**
 * Fetches compound properties from PubChem PUG-REST via existing /api/proxy (SCIENCE_STATIC, SmartCache SWR).
 * Gracefully degrades to LOCAL_FALLBACK molar mass when offline/timeout if query is a valid chemical formula.
 */
export async function fetchPubChemCompound(
  rawQuery: string,
  options: { timeoutMs?: number; bypassCache?: boolean } = {}
): Promise<PubChemCompoundResult> {
  const t0 = Date.now();
  const norm = normalizePubChemQuery(rawQuery);
  const timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 4000;

  if (!norm.resolvedQuery) {
    return {
      ok: false,
      query: rawQuery,
      resolvedQuery: '',
      source: 'PUBCHEM_API',
      molecularFormula: '',
      latexCe: '',
      molecularWeight: 0,
      executionMs: Math.max(0, Date.now() - t0),
      error: 'Vui lòng nhập tên chất, công thức hóa học hoặc mã CID.',
    };
  }

  const buildLocalFallback = (errMsg?: string): PubChemCompoundResult => {
    const localCalc = calculateMolarMass(norm.rawQuery);
    if (localCalc.ok) {
      return {
        ok: true,
        query: norm.rawQuery,
        resolvedQuery: norm.resolvedQuery,
        source: 'LOCAL_FALLBACK',
        molecularFormula: localCalc.formula,
        latexCe: localCalc.latexCe,
        molecularWeight: localCalc.molarMass,
        charge: localCalc.charge,
        executionMs: Math.max(0, Date.now() - t0),
        error: errMsg ? `PubChem tạm gián đoạn (${errMsg}) — đã tính khối lượng mol cục bộ.` : undefined,
      };
    }
    return {
      ok: false,
      query: norm.rawQuery,
      resolvedQuery: norm.resolvedQuery,
      source: 'PUBCHEM_API',
      molecularFormula: '',
      latexCe: '',
      molecularWeight: 0,
      executionMs: Math.max(0, Date.now() - t0),
      error: errMsg || 'Không thể kết nối PubChem hoặc không tìm thấy hợp chất.',
    };
  };

  try {
    // 1. Direct CID lookup
    if (norm.kind === 'cid' && norm.cid) {
      const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${norm.cid}/property/${PUBCHEM_PROPS}/JSON`;
      const res = await fetchViaEdgeProxy<RawPubChemPropertyPayload>(url, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'json',
        timeoutMs,
        bypassCache: options.bypassCache,
      });
      if (res.ok && res.data) {
        const parsed = parsePubChemPropertyPayload(res.data, norm.rawQuery, norm.resolvedQuery, {
          fromCache: res.fromL1Cache || res.meta?.cached,
          executionMs: Date.now() - t0,
        });
        if (parsed.ok) return parsed;
      }
      return buildLocalFallback(res.error);
    }

    // 2. Name lookup first (works for names AND many common formulas like H2SO4, C6H12O6)
    const encoded = encodeURIComponent(norm.resolvedQuery);
    const nameUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encoded}/property/${PUBCHEM_PROPS}/JSON`;
    const nameRes = await fetchViaEdgeProxy<RawPubChemPropertyPayload>(nameUrl, {
      profile: 'SCIENCE_STATIC',
      category: 'science',
      format: 'json',
      timeoutMs,
      bypassCache: options.bypassCache,
    });

    if (nameRes.ok && nameRes.data) {
      const parsed = parsePubChemPropertyPayload(nameRes.data, norm.rawQuery, norm.resolvedQuery, {
        fromCache: nameRes.fromL1Cache || nameRes.meta?.cached,
        executionMs: Date.now() - t0,
      });
      if (parsed.ok) return parsed;
    }

    // 3. Fallback to fastformula -> CID -> properties when /name/ returns 404 for a valid formula
    const formulaParsed = parseChemicalFormula(norm.rawQuery);
    if (formulaParsed.ok) {
      const formulaClean = norm.rawQuery.replace(/[^A-Za-z0-9]/g, '');
      const ffUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/fastformula/${encodeURIComponent(formulaClean)}/cids/JSON`;
      const cidRes = await fetchViaEdgeProxy<RawPubChemCidListPayload>(ffUrl, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'json',
        timeoutMs,
        bypassCache: options.bypassCache,
      });
      const firstCid = cidRes.ok ? cidRes.data?.IdentifierList?.CID?.[0] : undefined;
      if (typeof firstCid === 'number' && Number.isFinite(firstCid)) {
        const cidUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${firstCid}/property/${PUBCHEM_PROPS}/JSON`;
        const propRes = await fetchViaEdgeProxy<RawPubChemPropertyPayload>(cidUrl, {
          profile: 'SCIENCE_STATIC',
          category: 'science',
          format: 'json',
          timeoutMs,
          bypassCache: options.bypassCache,
        });
        if (propRes.ok && propRes.data) {
          const parsed = parsePubChemPropertyPayload(propRes.data, norm.rawQuery, norm.resolvedQuery, {
            fromCache: propRes.fromL1Cache || propRes.meta?.cached,
            executionMs: Date.now() - t0,
          });
          if (parsed.ok) return parsed;
        }
      }
    }

    return buildLocalFallback(nameRes.error);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi mạng PubChem';
    return buildLocalFallback(message);
  }
}

/**
 * Converts PubChemCompoundResult into compact ChemistryMessageMeta + contextTag + direct 0-token reply.
 */
export function buildPubChemMessageBundle(res: PubChemCompoundResult): {
  meta: ChemistryMessageMeta;
  contextTag: string;
  directReply: string;
} {
  const headline = res.cid
    ? `${res.resolvedQuery} (${res.molecularFormula} • ${res.molecularWeight} g/mol)`
    : `${res.molecularFormula} • ${res.molecularWeight} g/mol`;

  const meta = sanitizeChemistryMetaForStorage({
    task: 'pubchem',
    source: res.source,
    headline,
    latexCe: res.latexCe,
    formula: res.molecularFormula,
    molarMass: res.molecularWeight,
    cid: res.cid,
    iupacName: res.iupacName,
    canonicalSmiles: res.canonicalSmiles,
    xLogP: res.xLogP,
    tpsa: res.tpsa,
    hBondDonors: res.hBondDonors,
    hBondAcceptors: res.hBondAcceptors,
    pubchemUrl: res.pubchemUrl,
    structureImage2DUrl: res.structureImage2DUrl,
    fromCache: res.fromCache,
    executionMs: res.executionMs,
  });

  const contextTag = buildChemistryContextTag(meta);

  const lines: string[] = [
    res.source === 'PUBCHEM_API'
      ? `Dữ liệu PubChem cho **${res.resolvedQuery}**${res.cid ? ` (CID ${res.cid})` : ''}:`
      : `Không thể kết nối PubChem — đã tính cục bộ cho **${res.molecularFormula}**:`,
    `- Công thức phân tử: $${res.latexCe}$`,
    `- Khối lượng mol: **${res.molecularWeight} g/mol**`,
  ];
  if (res.iupacName) lines.push(`- Tên IUPAC: \`${res.iupacName}\``);
  if (res.canonicalSmiles) lines.push(`- Canonical SMILES: \`${res.canonicalSmiles}\``);

  return {
    meta,
    contextTag,
    directReply: lines.join('\n'),
  };
}
