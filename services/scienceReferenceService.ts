// services/scienceReferenceService.ts — Tomorrow v4.22 (Day 26)
// Zero-cost Science Reference Lookup Bridge (PubChem, Wikipedia, ArXiv) via existing /api/proxy (SCIENCE_STATIC)

import { fetchViaEdgeProxy } from './edgeProxyService';
import {
  VerifiedSourceItem,
  sanitizeVerifiedSources,
  scoreSourceAuthority,
} from './factVerificationService';

export type ScienceReferenceProvider = 'PUBCHEM' | 'ARXIV' | 'WIKIPEDIA';

export interface ScienceReferenceQueryMatch {
  matched: boolean;
  provider?: ScienceReferenceProvider;
  query?: string;
  fallbackEnQuery?: string;
  displayLabel?: string;
}

export interface ScienceReferenceBundle {
  ok: boolean;
  provider?: ScienceReferenceProvider;
  summaryBlock: string; // <= 900 chars
  sources: VerifiedSourceItem[];
  evidenceText: string;
}

function normalizeText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

const COMPOUND_VI_TO_EN: Array<{ aliases: string[]; enName: string; label: string }> = [
  { aliases: ['h2so4', 'axit sunfuric', 'acid sunfuric', 'sulfuric acid'], enName: 'sulfuric acid', label: 'H2SO4 (Sulfuric acid)' },
  { aliases: ['hcl', 'axit clohidric', 'axit clohydric', 'hydrochloric acid'], enName: 'hydrochloric acid', label: 'HCl (Hydrochloric acid)' },
  { aliases: ['hno3', 'axit nitric', 'nitric acid'], enName: 'nitric acid', label: 'HNO3 (Nitric acid)' },
  { aliases: ['naoh', 'natri hidroxit', 'natri hydroxit', 'xut', 'sodium hydroxide'], enName: 'sodium hydroxide', label: 'NaOH (Sodium hydroxide)' },
  { aliases: ['koh', 'kali hidroxit', 'potassium hydroxide'], enName: 'potassium hydroxide', label: 'KOH (Potassium hydroxide)' },
  { aliases: ['nacl', 'natri clorua', 'sodium chloride'], enName: 'sodium chloride', label: 'NaCl (Sodium chloride)' },
  { aliases: ['h2o2', 'oxy gia', 'hydrogen peroxide'], enName: 'hydrogen peroxide', label: 'H2O2 (Hydrogen peroxide)' },
  { aliases: ['h2o', 'nuoc tinh khiet', 'phan tu nuoc', 'water'], enName: 'water', label: 'H2O (Water)' },
  { aliases: ['co2', 'cacbon dioxit', 'carbon dioxide'], enName: 'carbon dioxide', label: 'CO2 (Carbon dioxide)' },
  { aliases: ['nh3', 'amoniac', 'ammonia'], enName: 'ammonia', label: 'NH3 (Ammonia)' },
  { aliases: ['ch4', 'metan', 'methane'], enName: 'methane', label: 'CH4 (Methane)' },
  { aliases: ['c2h5oh', 'c2h6o', 'etanol', 'ethanol', 'ruou etylic'], enName: 'ethanol', label: 'C2H5OH (Ethanol)' },
  { aliases: ['ch3oh', 'metanol', 'methanol'], enName: 'methanol', label: 'CH3OH (Methanol)' },
  { aliases: ['ch3cooh', 'axit axetic', 'acetic acid'], enName: 'acetic acid', label: 'CH3COOH (Acetic acid)' },
  { aliases: ['c6h12o6', 'glucozo', 'glucose'], enName: 'glucose', label: 'C6H12O6 (Glucose)' },
  { aliases: ['c12h22o11', 'saccarozo', 'sucrose'], enName: 'sucrose', label: 'C12H22O11 (Sucrose)' },
  { aliases: ['c6h6', 'benzen', 'benzene'], enName: 'benzene', label: 'C6H6 (Benzene)' },
  { aliases: ['caco3', 'canxi cacbonat', 'calcium carbonate'], enName: 'calcium carbonate', label: 'CaCO3 (Calcium carbonate)' },
  { aliases: ['nahco3', 'natri bicacbonat', 'baking soda', 'sodium bicarbonate'], enName: 'sodium bicarbonate', label: 'NaHCO3 (Sodium bicarbonate)' },
  { aliases: ['caffeine', 'cafein'], enName: 'caffeine', label: 'Caffeine' },
  { aliases: ['aspirin', 'axit axetylsalixylic'], enName: 'aspirin', label: 'Aspirin' },
  { aliases: ['paracetamol', 'acetaminophen'], enName: 'acetaminophen', label: 'Acetaminophen (Paracetamol)' },
  { aliases: ['vitamin c', 'axit ascorbic', 'ascorbic acid'], enName: 'ascorbic acid', label: 'Ascorbic acid (Vitamin C)' },
  { aliases: ['urea', 'ure'], enName: 'urea', label: 'Urea' },
  { aliases: ['acetone', 'axeton'], enName: 'acetone', label: 'Acetone' },
];

const WIKIPEDIA_SCIENCE_TOPICS: Array<{ aliases: string[]; viTitle: string; enTitle: string }> = [
  { aliases: ['hang so planck', 'planck constant', 'hang so h'], viTitle: 'Hằng số Planck', enTitle: 'Planck constant' },
  { aliases: ['toc do anh sang', 'van toc anh sang', 'speed of light'], viTitle: 'Tốc độ ánh sáng', enTitle: 'Speed of light' },
  { aliases: ['hang so avogadro', 'so avogadro', 'avogadro constant'], viTitle: 'Hằng số Avogadro', enTitle: 'Avogadro constant' },
  { aliases: ['hang so boltzmann', 'boltzmann constant'], viTitle: 'Hằng số Boltzmann', enTitle: 'Boltzmann constant' },
  { aliases: ['hang so hap dan', 'gravitational constant'], viTitle: 'Hằng số hấp dẫn', enTitle: 'Gravitational constant' },
  { aliases: ['dinh luat faraday', 'faraday law', 'cam ung dien tu faraday'], viTitle: 'Định luật cảm ứng Faraday', enTitle: "Faraday's law of induction" },
  { aliases: ['dinh luat ohm', 'ohm law'], viTitle: 'Định luật Ohm', enTitle: "Ohm's law" },
  { aliases: ['dinh luat coulomb', 'coulomb law'], viTitle: 'Định luật Coulomb', enTitle: "Coulomb's law" },
  { aliases: ['ban kinh trai dat', 'khoi luong trai dat', 'earth radius'], viTitle: 'Trái Đất', enTitle: 'Earth' },
  { aliases: ['crispr', 'crispr cas9', 'crispr-cas9'], viTitle: 'CRISPR', enTitle: 'CRISPR' },
  { aliases: ['hieu ung quang dien', 'photoelectric effect'], viTitle: 'Hiệu ứng quang điện', enTitle: 'Photoelectric effect' },
  { aliases: ['phuong trinh schrodinger', 'schrodinger equation'], viTitle: 'Phương trình Schrödinger', enTitle: 'Schrödinger equation' },
  { aliases: ['nguyen ly bat dinh', 'heisenberg uncertainty'], viTitle: 'Nguyên lý bất định Heisenberg', enTitle: 'Uncertainty principle' },
  { aliases: ['dinh luat nhiet dong luc hoc', 'thermodynamics'], viTitle: 'Nhiệt động lực học', enTitle: 'Thermodynamics' },
  { aliases: ['lo den', 'black hole'], viTitle: 'Hố đen', enTitle: 'Black hole' },
];

const EXCLUSION_CODE_OR_PURE_MATH_REGEX =
  /\b(fix loi|debug|bug|typescript|javascript|react|useeffect|pointer|con tro|c\+\+|python|giai phuong trinh|tich phan|dao ham|ma tran nghich dao|bat dang thuc|he phuong trinh)\b/i;

const ARXIV_TRIGGER_REGEX =
  /\b(arxiv|paper|bai bao khoa hoc|bai bao nghien cuu|preprint|nghien cuu goc|cong trinh nghien cuu)\b/i;

const CHEM_CONTEXT_REGEX =
  /\b(khoi luong mol|phan tu khoi|cong thuc phan tu|cong thuc hoa hoc|iupac|pubchem|tinh chat hoa hoc|hop chat|mol|axit|acid|bazo|muoi|chat hoa hoc)\b/i;

const WIKI_SCIENCE_TRIGGER_REGEX =
  /\b(hang so|dinh luat|hieu ung|nguyen ly|toc do anh sang|ban kinh|khoi luong trai dat|nhiet do soi|nhiet do nong chay|so nguyen tu|crispr|quang dien|schrodinger|heisenberg|faraday|avogadro|boltzmann|planck)\b/i;

function matchAliasBoundary(normText: string, alias: string): boolean {
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
  return re.test(normText);
}

/**
 * Detects whether a user query should call PubChem, ArXiv, or Wikipedia for empirical science verification.
 * Skips pure math homework, code debugging, and casual conversation.
 */
export function detectScienceReferenceQuery(userMessage: string): ScienceReferenceQueryMatch {
  const raw = (userMessage || '').trim();
  if (raw.length < 3) return { matched: false };

  const norm = normalizeText(raw);

  // Exclude code debugging and pure algebra/calculus exercises unless explicitly requesting arxiv/pubchem
  if (EXCLUSION_CODE_OR_PURE_MATH_REGEX.test(norm) && !/\b(arxiv|pubchem)\b/i.test(norm)) {
    return { matched: false };
  }

  // 1. ARXIV research paper intent
  if (ARXIV_TRIGGER_REGEX.test(norm)) {
    const cleanedArxiv = raw
      .replace(/\b(tìm|tim|tra cứu|tra cuu|tóm tắt|tom tat|cho mình|cho t|giải thích|giai thich|về|ve|bài báo khoa học|bai bao khoa hoc|bài báo nghiên cứu|bai bao nghien cuu|bài báo|bai bao|nghiên cứu|nghien cuu|paper|preprint|trên|tren|từ|tu|arxiv)\b/gi, ' ')
      .replace(/[?"'“”‘’():,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleanedArxiv.length >= 3) {
      return {
        matched: true,
        provider: 'ARXIV',
        query: cleanedArxiv.slice(0, 120),
        displayLabel: `ArXiv: ${cleanedArxiv.slice(0, 60)}`,
      };
    }
  }

  // 2. PUBCHEM chemistry compound lookup
  const hasChemContext = CHEM_CONTEXT_REGEX.test(norm);
  for (const compound of COMPOUND_VI_TO_EN) {
    if (compound.aliases.some((alias) => matchAliasBoundary(norm, alias))) {
      // Allow direct formula/compound match if formula has digits (e.g. H2SO4, NaOH, C6H12O6) or chem context is present
      const hasFormulaOrContext =
        hasChemContext ||
        /\b(h2so4|hcl|hno3|naoh|koh|nacl|co2|nh3|ch4|c2h5oh|ch3cooh|c6h12o6|c12h22o11|c6h6|caco3|nahco3|h2o2|ethanol|caffeine|glucose|aspirin|ammonia|benzene|acetaminophen|paracetamol)\b/i.test(
          norm
        );
      if (hasFormulaOrContext) {
        return {
          matched: true,
          provider: 'PUBCHEM',
          query: compound.enName,
          displayLabel: compound.label,
        };
      }
    }
  }

  // Generic PubChem extraction if user explicitly asks for molar mass / molecular formula of a named compound
  if (hasChemContext) {
    const genericChem = raw.match(
      /(?:khối lượng mol|khoi luong mol|phân tử khối|phan tu khoi|công thức phân tử|cong thuc phan tu|iupac)(?:\s+của|\s+cua|\s+của chất|\s*:)?\s*([A-Za-z0-9][A-Za-z0-9\s-]{1,32})/i
    );
    if (genericChem && genericChem[1]) {
      const candidate = genericChem[1]
        .replace(/\b(là|la|bao nhiêu|bao nhieu|bằng|bang|và|va|nhé|nha)\b.*$/i, '')
        .trim();
      if (candidate.length >= 2) {
        return {
          matched: true,
          provider: 'PUBCHEM',
          query: candidate,
          displayLabel: candidate,
        };
      }
    }
  }

  // 3. WIKIPEDIA scientific constants / laws / encyclopedic definitions
  for (const topic of WIKIPEDIA_SCIENCE_TOPICS) {
    if (topic.aliases.some((alias) => matchAliasBoundary(norm, alias))) {
      return {
        matched: true,
        provider: 'WIKIPEDIA',
        query: topic.viTitle,
        fallbackEnQuery: topic.enTitle,
        displayLabel: topic.viTitle,
      };
    }
  }

  if (WIKI_SCIENCE_TRIGGER_REGEX.test(norm)) {
    const cleanedWiki = raw
      .replace(/\b(là gì|la gi|bao nhiêu|bao nhieu|bằng bao nhiêu|bang bao nhieu|giá trị|gia tri|của|cua|cho biết|cho biet|giải thích|giai thich|tra cứu|tra cuu)\b/gi, ' ')
      .replace(/[?"'“”‘’():,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedWiki.length >= 3 && cleanedWiki.length <= 70) {
      return {
        matched: true,
        provider: 'WIKIPEDIA',
        query: cleanedWiki,
        fallbackEnQuery: cleanedWiki,
        displayLabel: cleanedWiki,
      };
    }
  }

  return { matched: false };
}

function decodeXmlEntities(str: string): string {
  return (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Lightweight regex/string XML parser for ArXiv Atom responses (zero external dependencies).
 */
export function parseArxivAtomXml(xmlText: string): Array<{
  id: string;
  url: string;
  title: string;
  summary: string;
  published: string;
  authors: string[];
}> {
  if (!xmlText || typeof xmlText !== 'string') return [];
  const entries: Array<{
    id: string;
    url: string;
    title: string;
    summary: string;
    published: string;
    authors: string[];
  }> = [];

  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(xmlText)) !== null && entries.length < 2) {
    const block = match[1];
    const rawId = (block.match(/<id>([\s\S]*?)<\/id>/i)?.[1] || '').trim();
    const rawTitle = decodeXmlEntities(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
    const rawSummary = decodeXmlEntities(block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] || '');
    const rawPublished = (block.match(/<published>([\s\S]*?)<\/published>/i)?.[1] || '').trim().slice(0, 10);

    const authors: string[] = [];
    const authorRegex = /<author>\s*<name>([\s\S]*?)<\/name>/gi;
    let am: RegExpExecArray | null;
    while ((am = authorRegex.exec(block)) !== null && authors.length < 3) {
      const name = decodeXmlEntities(am[1]);
      if (name) authors.push(name);
    }

    const safeUrl = rawId.replace(/^http:\/\//i, 'https://');
    if (rawTitle && safeUrl) {
      entries.push({
        id: safeUrl,
        url: safeUrl,
        title: rawTitle,
        summary: rawSummary.slice(0, 260),
        published: rawPublished,
        authors,
      });
    }
  }

  return entries;
}

interface PubChemPropertyResponse {
  PropertyTable?: {
    Properties?: Array<{
      CID?: number;
      MolecularFormula?: string;
      MolecularWeight?: string | number;
      IUPACName?: string;
    }>;
  };
}

interface WikipediaSummaryResponse {
  title?: string;
  description?: string;
  extract?: string;
  content_urls?: {
    desktop?: {
      page?: string;
    };
  };
}

const EMPTY_BUNDLE: ScienceReferenceBundle = {
  ok: false,
  summaryBlock: '',
  sources: [],
  evidenceText: '',
};

/**
 * Queries free open science APIs (PubChem, Wikipedia REST, ArXiv Atom) via /api/proxy (SCIENCE_STATIC).
 * Gracefully degrades to EMPTY_BUNDLE on timeout or offline state without breaking chat flow.
 */
export async function fetchScienceReference(
  userMessage: string,
  options: { timeoutMs?: number } = {}
): Promise<ScienceReferenceBundle> {
  const detected = detectScienceReferenceQuery(userMessage);
  if (!detected.matched || !detected.provider || !detected.query) {
    return EMPTY_BUNDLE;
  }

  const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 3500;
  const nowIso = new Date().toISOString();

  try {
    if (detected.provider === 'PUBCHEM') {
      const encoded = encodeURIComponent(detected.query);
      const targetUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encoded}/property/MolecularFormula,MolecularWeight,IUPACName/JSON`;
      const res = await fetchViaEdgeProxy<PubChemPropertyResponse>(targetUrl, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'json',
        timeoutMs,
      });

      const prop = res.ok ? res.data?.PropertyTable?.Properties?.[0] : undefined;
      if (!prop) return EMPTY_BUNDLE;

      const formula = prop.MolecularFormula || 'N/A';
      const weight = prop.MolecularWeight !== undefined ? `${prop.MolecularWeight} g/mol` : 'N/A';
      const iupac = prop.IUPACName || detected.query;
      const compoundUrl = prop.CID
        ? `https://pubchem.ncbi.nlm.nih.gov/compound/${prop.CID}`
        : `https://pubchem.ncbi.nlm.nih.gov/compound/${encoded}`;

      const evidenceText = `PubChem Compound (${detected.displayLabel || detected.query}): MolecularFormula = ${formula}; MolecularWeight = ${weight}; IUPACName = ${iupac}; CID = ${prop.CID ?? 'N/A'}.`;
      const summaryBlock = `[SCIENCE_REFERENCE: provider=PUBCHEM]\n- Hợp chất: ${detected.displayLabel || detected.query}\n- Công thức phân tử: ${formula}\n- Khối lượng mol: ${weight}\n- Tên IUPAC: ${iupac}\n- Nguồn: PubChem (${compoundUrl})`.slice(0, 900);

      const scored = scoreSourceAuthority(compoundUrl);
      const sources = sanitizeVerifiedSources(
        [
          {
            id: `pubchem-${prop.CID || detected.query}`,
            title: `PubChem — ${detected.displayLabel || detected.query}`,
            domain: scored.domain,
            url: compoundUrl,
            tier: scored.tier,
            score: scored.score,
            fetchedAt: res.meta?.fetchedAt || nowIso,
          },
        ],
        nowIso
      );

      return {
        ok: true,
        provider: 'PUBCHEM',
        summaryBlock,
        sources,
        evidenceText,
      };
    }

    if (detected.provider === 'WIKIPEDIA') {
      const viSlug = encodeURIComponent(detected.query.replace(/\s+/g, '_'));
      const viUrl = `https://vi.wikipedia.org/api/rest_v1/page/summary/${viSlug}`;
      let res = await fetchViaEdgeProxy<WikipediaSummaryResponse>(viUrl, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'json',
        timeoutMs,
      });
      let usedLang = 'vi';

      if (!res.ok || !res.data?.extract) {
        const enQuery = (detected.fallbackEnQuery || detected.query).replace(/\s+/g, '_');
        const enUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(enQuery)}`;
        res = await fetchViaEdgeProxy<WikipediaSummaryResponse>(enUrl, {
          profile: 'SCIENCE_STATIC',
          category: 'science',
          format: 'json',
          timeoutMs,
        });
        usedLang = 'en';
      }

      if (!res.ok || !res.data?.extract) return EMPTY_BUNDLE;

      const title = res.data.title || detected.query;
      const extract = res.data.extract.replace(/\s+/g, ' ').trim().slice(0, 650);
      const pageUrl =
        res.data.content_urls?.desktop?.page ||
        `https://${usedLang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;

      const evidenceText = `Wikipedia (${title}): ${extract}`;
      const summaryBlock = `[SCIENCE_REFERENCE: provider=WIKIPEDIA_${usedLang.toUpperCase()}]\n- Chủ đề: ${title}\n- Tóm tắt chuẩn: ${extract}\n- Nguồn: ${pageUrl}`.slice(0, 900);

      const scored = scoreSourceAuthority(pageUrl);
      const sources = sanitizeVerifiedSources(
        [
          {
            id: `wiki-${usedLang}-${title.toLowerCase().slice(0, 32)}`,
            title: `Wikipedia — ${title}`,
            domain: scored.domain,
            url: pageUrl,
            tier: scored.tier,
            score: scored.score,
            fetchedAt: res.meta?.fetchedAt || nowIso,
          },
        ],
        nowIso
      );

      return {
        ok: true,
        provider: 'WIKIPEDIA',
        summaryBlock,
        sources,
        evidenceText,
      };
    }

    if (detected.provider === 'ARXIV') {
      const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(detected.query)}&max_results=2`;
      const res = await fetchViaEdgeProxy<string>(arxivUrl, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'text',
        timeoutMs,
      });

      if (!res.ok || typeof res.data !== 'string') return EMPTY_BUNDLE;
      const entries = parseArxivAtomXml(res.data);
      if (entries.length === 0) return EMPTY_BUNDLE;

      const lines = entries.map((e, i) => {
        const authorText = e.authors.length > 0 ? ` (${e.authors.join(', ')})` : '';
        return `${i + 1}. ${e.title}${authorText} [${e.published || 'ArXiv'}]: ${e.summary}`;
      });
      const evidenceText = lines.join('\n');
      const summaryBlock = `[SCIENCE_REFERENCE: provider=ARXIV]\n${lines.join('\n')}`.slice(0, 900);

      const sources = sanitizeVerifiedSources(
        entries.map((e, idx) => {
          const scored = scoreSourceAuthority(e.url);
          return {
            id: `arxiv-${idx + 1}`,
            title: `ArXiv — ${e.title.slice(0, 80)}`,
            domain: scored.domain,
            url: e.url,
            tier: scored.tier,
            score: scored.score,
            fetchedAt: res.meta?.fetchedAt || nowIso,
          };
        }),
        nowIso
      );

      return {
        ok: true,
        provider: 'ARXIV',
        summaryBlock,
        sources,
        evidenceText,
      };
    }
  } catch {
    return EMPTY_BUNDLE;
  }

  return EMPTY_BUNDLE;
}
