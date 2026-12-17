// services/biologyRouter.ts — Tomorrow v4.33 (Day 37 — Phase 3 STEM Lab)
// Deterministic (< 2ms, 0-token) Biology, PubMed/NCBI & Molecular Genetics Intent Router.
// Enforces Zero-Collision Guard against Companion/Empathy/STOP/PING, Finance (Days 22–25),
// Physics/Plotter (Days 33–34), Chemistry Calculations (Day 35), and Periodic Table/2D-3D Molecules (Day 36).

import {
  analyzeDnaRnaSequence,
  computeHardyWeinberg,
  isValidNcbiId,
  normalizeBioSearchQuery,
  sanitizeBioQueryInput,
  type BioRagBundle,
  type DnaRnaAnalysisResult,
  type HardyWeinbergInput,
  type HardyWeinbergResult,
} from './biologyRagService';

// ============================================================================
// 1. COMPACT METADATA & ROUTER TYPES (STRICTLY <= 1200 BYTES IN CHAT_SESSIONS_V2)
// ============================================================================

export interface BioRagCompactMeta {
  mode: 'pubmed' | 'gene' | 'hybrid' | 'dna' | 'hardy_weinberg';
  query: string;
  mappedQuery?: string;
  isClinicalSafetyNote?: boolean;
  articles?: Array<{
    pmid: string;
    title: string;   // Truncated <= 90 chars
    year: string;
    journal: string; // Truncated <= 40 chars
    doi?: string;
  }>;
  gene?: {
    geneId: string;
    symbol: string;
    chromosome?: string;
    mapLocation?: string;
  };
  wiki?: {
    title: string;
    lang: 'vi' | 'en';
  };
  dnaSeed?: { sequence: string }; // Only stored when <= 320 nt
  hwSeed?: { p?: number; q?: number; AA?: number; Aa?: number; aa?: number };
}

export interface BiologyRouterContext {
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
}

export interface BiologyRouteResult {
  matched: true;
  trigger: 'command' | 'natural_language';
  mode: 'pubmed' | 'gene' | 'hybrid' | 'dna' | 'hardy_weinberg';
  pureLocalExec: boolean;
  query: string;
  mappedQuery: string;
  pmidOverride?: string;
  geneSymbol?: string;
  isClinicalSafetyNote: boolean;
  dnaResult?: DnaRnaAnalysisResult;
  hwResult?: HardyWeinbergResult;
  hwSeed?: HardyWeinbergInput;
  initialMeta: BioRagCompactMeta;
  directReply?: string;
}

// ============================================================================
// 2. HELPERS & ZERO-COLLISION GUARDS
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

const SOCIAL_OR_STOP_EXACT = new Set([
  'ok', 'okk', 'oke', 'okey', 'uk', 'uhm', 'um', 'u', 'hi', 'hello', 'yo', 'hey',
  'ping', 'test', 'sybau', 'thoi', 'bye', 'tam biet', 'ngu ngon', 'met qua',
  'nay met qua', 'buon qua', 'chan qua', 'cam on', 'thanks', 'tks',
]);

// Metaphors / casual idioms mentioning biology words without scientific intent
const BIO_IDIOM_OR_EMPATHY_PATTERN =
  /(?:tinh\s+luoi\s+do\s+di\s+truyen|do\s+di\s+truyen\s+hay\s+sao|di\s+truyen\s+tu\s+(?:bo|me|ba|ong|ba)|mau\s+(?:nghe\s+si|kinh\s+doanh|chien|li|anh\s+hung|lạnh|lanh)|gen\s+(?:troi|dep\s+trai|xinh\s+gai|thong\s+minh\s+tu\s+bo)|phan\s+ung\s+hoa\s+hoc\s+voi|met\s+moi\s+qua|buon\s+qua|chan\s+doi|overthinking|:\(|T_T)/i;

const FINANCE_EXCLUSION_PATTERN =
  /(?:^\s*\/redteam\b|gia\s+vang|gia\s+xang|gia\s+dau|gia\s+bitcoin|gia\s+co\s+phieu|co\s+phieu\s+[a-z0-9]{2,5}|chung\s+khoan|vn-?index|lai\s+kep|tinh\s+p\/e|tinh\s+dcf|tinh\s+irr|tinh\s+npv|bao\s+cao\s+tai\s+chinh|chi\s+tieu|ngan\s+sach|ty\s+gia|usd\/vnd|btc|eth)/i;

const PHYSICS_PLOT_EXCLUSION_PATTERN =
  /(?:^\s*\/(?:plot|graph|physics|phys|mech|unit|py|sympy|solve)\b|ve\s+do\s+thi\s+(?:ham|y\s*=|f\(|sin|cos|parabol|nem\s+xien|song|dao\s+dong)|do\s+thi\s+ham\s+so|nem\s+xien|dao\s+dong\s+dieu\s+hoa|mat\s+phang\s+nghieng|momen\s+xoan)/i;

const DAY35_CHEM_CALC_EXCLUSION_PATTERN =
  /(?:^\s*\/(?:balance|canbang|chem|pubchem)\b|(?:can\s+bang|balance)\s+(?:phuong\s+trinh|pt|phan\s+ung|[a-z])|->|-->|=>|⇌|tinh\s+(?:ph|poh|khoi\s+luong\s+mol|phan\s+tu\s+khoi|nong\s+do|so\s+mol|hieu\s+suat|the\s+tich\s+khi)|khoi\s+luong\s+mol\s+cua|dung\s+dich\s+(?:hcl|naoh|h2so4|ch3cooh|nh3|koh|hno3)|pha\s+loang\s+dung\s+dich)/i;

const DAY36_PTABLE_MOL_EXCLUSION_PATTERN =
  /(?:^\s*\/(?:ptable|element|mol|molecule|smiles)\b|bang\s+tuan\s+hoan|cau\s+hinh\s+electron|so\s+sanh\s+do\s+am\s+dien|cau\s+truc\s+(?:2d|3d)\s+(?:cua\s+)?phan\s+tu|mo\s+hinh\s+3d\s+phan\s+tu)/i;

export function isExplicitBiologyCommand(text: string): boolean {
  return /^\s*\/(?:pubmed|ncbi|gene|bio|dna|rna)\b/i.test(text || '');
}

/**
 * Detects personal/family symptom, self-diagnosis, or medication dosage questions
 * to trigger a subtle academic disclaimer (never self-diagnose or prescribe).
 */
export function detectClinicalSafetyNote(text: string): boolean {
  const folded = foldVi(text);
  if (!folded || folded.length < 6) return false;

  const hasPersonalMedicalSubject =
    /(?:^|\b)(?:toi|minh|em|con\s+toi|con\s+em|bo\s+toi|me\s+toi|ong\s+toi|ba\s+toi|nguoi\s+nha|vo\s+toi|chong\s+toi|be\s+nha\s+minh|ban\s+than)\b/i.test(
      folded
    );
  const hasClinicalSymptomOrDrug =
    /(?:bi\s+sot|sot\s+\d|uong\s+thuoc\s+gi|uong\s+thuoc\s+nao|lieu\s+(?:thuoc|uong|dung)|ke\s+don|dau\s+bung\s+du\s+doi|ho\s+ra\s+mau|kho\s+tho|tuc\s+nguc|dau\s+nguc|dau\s+dau\s+du\s+doi|chong\s+mat|non\s+mua|tieu\s+chay|di\s+ung\s+thuoc|chan\s+doan\s+(?:giup|ho|cho)|toi\s+co\s+bi\s+benh|bi\s+benh\s+gi)/i.test(
      folded
    );
  const explicitDiagnosisAsk =
    /(?:chan\s+doan\s+(?:giup\s+toi|cho\s+toi|giup\s+minh|giup\s+em)|uong\s+thuoc\s+gi\b|nen\s+uong\s+thuoc\s+gi)/i.test(
      folded
    );

  return explicitDiagnosisAsk || (hasPersonalMedicalSubject && hasClinicalSymptomOrDrug);
}

// ============================================================================
// 3. COMPACT METADATA SANITIZER (<= 1200 BYTES) & CONTEXT TAG (<= 1100 CHARS)
// ============================================================================

export function sanitizeBioRagMetaForStorage(meta: BioRagCompactMeta): BioRagCompactMeta {
  const clean: BioRagCompactMeta = {
    mode: meta.mode,
    query: sanitizeBioQueryInput(meta.query || '').slice(0, 140),
  };

  if (meta.mappedQuery && meta.mappedQuery.trim()) {
    clean.mappedQuery = sanitizeBioQueryInput(meta.mappedQuery).slice(0, 140);
  }
  if (meta.isClinicalSafetyNote) {
    clean.isClinicalSafetyNote = true;
  }

  if (Array.isArray(meta.articles) && meta.articles.length > 0) {
    clean.articles = meta.articles
      .filter((a) => a && isValidNcbiId(a.pmid))
      .slice(0, 4)
      .map((a) => ({
        pmid: a.pmid.trim(),
        title: (a.title || '').replace(/\s+/g, ' ').trim().slice(0, 90),
        year: (a.year || '').slice(0, 10),
        journal: (a.journal || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        ...(a.doi ? { doi: a.doi.trim().slice(0, 60) } : {}),
      }));
  }

  if (meta.gene && isValidNcbiId(meta.gene.geneId)) {
    clean.gene = {
      geneId: meta.gene.geneId.trim(),
      symbol: (meta.gene.symbol || '').slice(0, 24),
      ...(meta.gene.chromosome ? { chromosome: meta.gene.chromosome.slice(0, 16) } : {}),
      ...(meta.gene.mapLocation ? { mapLocation: meta.gene.mapLocation.slice(0, 32) } : {}),
    };
  }

  if (meta.wiki && meta.wiki.title) {
    clean.wiki = {
      title: meta.wiki.title.replace(/\s+/g, ' ').trim().slice(0, 100),
      lang: meta.wiki.lang === 'en' ? 'en' : 'vi',
    };
  }

  if (meta.dnaSeed?.sequence && meta.dnaSeed.sequence.length <= 320) {
    clean.dnaSeed = { sequence: meta.dnaSeed.sequence.toUpperCase() };
  }

  if (meta.hwSeed) {
    const hw: NonNullable<BioRagCompactMeta['hwSeed']> = {};
    if (typeof meta.hwSeed.p === 'number' && Number.isFinite(meta.hwSeed.p)) hw.p = meta.hwSeed.p;
    if (typeof meta.hwSeed.q === 'number' && Number.isFinite(meta.hwSeed.q)) hw.q = meta.hwSeed.q;
    if (typeof meta.hwSeed.AA === 'number' && Number.isFinite(meta.hwSeed.AA)) hw.AA = meta.hwSeed.AA;
    if (typeof meta.hwSeed.Aa === 'number' && Number.isFinite(meta.hwSeed.Aa)) hw.Aa = meta.hwSeed.Aa;
    if (typeof meta.hwSeed.aa === 'number' && Number.isFinite(meta.hwSeed.aa)) hw.aa = meta.hwSeed.aa;
    if (Object.keys(hw).length > 0) clean.hwSeed = hw;
  }

  // Enforce strict <= 1200 byte serialized budget for CHAT_SESSIONS_V2
  if (JSON.stringify(clean).length > 1200 && clean.articles && clean.articles.length > 2) {
    clean.articles = clean.articles.slice(0, 2);
  }
  if (JSON.stringify(clean).length > 1200 && clean.articles) {
    clean.articles = clean.articles.map((a) => ({
      ...a,
      title: a.title.slice(0, 60),
      journal: a.journal.slice(0, 24),
      doi: undefined,
    }));
  }
  if (JSON.stringify(clean).length > 1200) {
    clean.query = clean.query.slice(0, 80);
    if (clean.mappedQuery) clean.mappedQuery = clean.mappedQuery.slice(0, 80);
  }

  return clean;
}

export function buildBioRagCompactMetaFromBundle(
  mode: BioRagCompactMeta['mode'],
  bundle: BioRagBundle,
  isClinicalSafetyNote = false
): BioRagCompactMeta {
  return sanitizeBioRagMetaForStorage({
    mode,
    query: bundle.query,
    mappedQuery: bundle.mappedQuery,
    ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    ...(bundle.articles.length > 0
      ? {
          articles: bundle.articles.slice(0, 4).map((a) => ({
            pmid: a.pmid,
            title: a.title.slice(0, 90),
            year: a.year,
            journal: a.journal.slice(0, 40),
            ...(a.doi ? { doi: a.doi } : {}),
          })),
        }
      : {}),
    ...(bundle.gene
      ? {
          gene: {
            geneId: bundle.gene.geneId,
            symbol: bundle.gene.symbol,
            chromosome: bundle.gene.chromosome,
            mapLocation: bundle.gene.mapLocation,
          },
        }
      : {}),
    ...(bundle.wiki
      ? {
          wiki: {
            title: bundle.wiki.title,
            lang: bundle.wiki.lang,
          },
        }
      : {}),
  });
}

/**
 * Builds the [BIOLOGY_RAG_CONTEXT: ...] prompt slice guaranteed strictly <= 1100 chars.
 * Must pass through Compound Context Cap (<= 4800 chars) in aiService.ts.
 */
export function buildBiologyRagContextTag(params: {
  mode: BioRagCompactMeta['mode'];
  bundle?: BioRagBundle;
  dnaResult?: DnaRnaAnalysisResult;
  hwResult?: HardyWeinbergResult;
  isClinicalSafetyNote?: boolean;
}): string {
  const { mode, bundle, dnaResult, hwResult, isClinicalSafetyNote } = params;
  const lines: string[] = [`[BIOLOGY_RAG_CONTEXT: mode=${mode}]`];

  if (mode === 'dna' && dnaResult?.ok) {
    lines.push(
      `- Loại: ${dnaResult.type} | Độ dài: ${dnaResult.length} nt | %GC: ${dnaResult.gcPercent}% | Đếm: A=${dnaResult.counts?.A}, ${dnaResult.type === 'DNA' ? 'T' : 'U'}=${dnaResult.counts?.T_or_U}, G=${dnaResult.counts?.G}, C=${dnaResult.counts?.C}`,
      `- Mạch bổ sung ngược (5'->3'): ${(dnaResult.reverseComplement || '').slice(0, 120)}`,
      `- mRNA: ${(dnaResult.mRnaSequence || '').slice(0, 120)}`,
      `- Protein (ORF): ${dnaResult.proteinShort || '(không có codon đủ)'} (${(dnaResult.proteinThreeLetter || '').slice(0, 100)})`,
      `- Tm ước tính: ${dnaResult.estimatedTmC} °C (${dnaResult.tmMethod})`
    );
  } else if (mode === 'hardy_weinberg' && hwResult?.ok) {
    lines.push(
      `- Tần số alen: p = ${hwResult.p}, q = ${hwResult.q}`,
      `- Tần số kiểu gen kỳ vọng: AA=${hwResult.expectedFrequencies?.AA}, Aa=${hwResult.expectedFrequencies?.Aa}, aa=${hwResult.expectedFrequencies?.aa}`
    );
    if (hwResult.observedCounts && hwResult.expectedCounts) {
      lines.push(
        `- Quan sát (N=${hwResult.totalIndividuals}): AA=${hwResult.observedCounts.AA}, Aa=${hwResult.observedCounts.Aa}, aa=${hwResult.observedCounts.aa}`,
        `- Kỳ vọng: AA=${hwResult.expectedCounts.AA}, Aa=${hwResult.expectedCounts.Aa}, aa=${hwResult.expectedCounts.aa} | χ²=${hwResult.chiSquare} (df=1, ${hwResult.isInEquilibrium ? 'đạt cân bằng' : 'lệch cân bằng'})`
      );
    }
  } else if (bundle) {
    if (bundle.gene) {
      const g = bundle.gene;
      lines.push(
        `- NCBI Gene: ${g.symbol} (GeneID: ${g.geneId}, ${g.organism}, Chr ${g.chromosome || 'N/A'}, vị trí ${g.mapLocation || 'N/A'}) — ${g.description}`,
        `- Tóm tắt Gene: ${g.summary.slice(0, 220)}`
      );
    }
    if (bundle.wiki) {
      lines.push(`- Wikipedia (${bundle.wiki.lang.toUpperCase()} — ${bundle.wiki.title}): ${bundle.wiki.extract.slice(0, 280)}`);
    }
    if (bundle.articles.length > 0) {
      lines.push('- PubMed thực tế:');
      for (const art of bundle.articles.slice(0, 3)) {
        const snippet = art.abstractSections?.[0]?.text?.slice(0, 110) || '';
        lines.push(`  • ${art.citationShort} — "${art.title.slice(0, 85)}"${snippet ? ` (${snippet})` : ''}`);
      }
    }
  }

  lines.push('- QUY TẮC: Chỉ trích dẫn đúng PMID/DOI/nguồn thật ở trên, TUYỆT ĐỐI không tự bịa PMID hay DOI.');
  if (isClinicalSafetyNote) {
    lines.push('- LƯU Ý Y KHOA: Chỉ cung cấp kiến thức học thuật tham khảo, khuyên đi khám bác sĩ chuyên khoa, TUYỆT ĐỐI không tự chẩn đoán hay kê đơn liều thuốc.');
  }

  return lines.join('\n').slice(0, 1100);
}

// ============================================================================
// 4. PARAMETER EXTRACTORS (DNA/RNA, HARDY-WEINBERG, GENE, PMID)
// ============================================================================

function extractHardyWeinbergParams(rawText: string): HardyWeinbergInput | null {
  const aaDom = rawText.match(/\bAA\s*[:=]\s*(\d+(?:\.\d+)?)/);
  const aaHet = rawText.match(/\bAa\s*[:=]\s*(\d+(?:\.\d+)?)/);
  const aaRec = rawText.match(/\baa\s*[:=]\s*(\d+(?:\.\d+)?)/);
  if (aaDom && aaHet && aaRec) {
    return {
      AA: Number(aaDom[1]),
      Aa: Number(aaHet[1]),
      aa: Number(aaRec[1]),
    };
  }

  const pMatch = rawText.match(/\bp\s*[:=]\s*(0?\.\d+|1(?:\.0+)?|0)\b/i);
  const qMatch = rawText.match(/\bq\s*[:=]\s*(0?\.\d+|1(?:\.0+)?|0)\b/i);
  if (pMatch || qMatch) {
    return {
      ...(pMatch ? { p: Number(pMatch[1]) } : {}),
      ...(qMatch ? { q: Number(qMatch[1]) } : {}),
    };
  }

  return null;
}

function extractDnaRnaSequenceFromText(rawText: string): string | null {
  // Match explicit nucleotide sequence token >= 6 chars (e.g., ATGGCC..., AUGGCC...)
  const matches = rawText.match(/\b[ATUGCatugc]{6,2000}\b/g);
  if (!matches || matches.length === 0) return null;
  // Filter out common English words made only of A/T/U/G/C (like "cat", "tag", "cut" — already <6 chars,
  // and check >= 6 chars that isn't a plain word like "cactus" or "attach" or "tact")
  const NON_SEQ_WORDS = new Set(['attach', 'cactus', 'caucus', 'august', 'autumn', 'actual', 'status', 'tautau']);
  for (const m of matches) {
    if (!NON_SEQ_WORDS.has(m.toLowerCase())) {
      return m.toUpperCase();
    }
  }
  return null;
}

function buildDnaDirectReply(res: DnaRnaAnalysisResult): string {
  if (!res.ok) {
    return `Không thể phân tích trình tự: ${res.error || 'Đầu vào không hợp lệ.'}`;
  }
  return [
    `Phân tích trình tự **${res.type}** (${res.length} nt) — cục bộ 0ms:`,
    `- Thành phần: **%GC = ${res.gcPercent}%** (A: ${res.counts?.A}, ${res.type === 'DNA' ? 'T' : 'U'}: ${res.counts?.T_or_U}, G: ${res.counts?.G}, C: ${res.counts?.C}) • $T_m \\approx ${res.estimatedTmC}\\,^\\circ\\text{C}$`,
    `- Mạch bổ sung ngược ($5' \\to 3'$): \`${(res.reverseComplement || '').slice(0, 72)}${(res.reverseComplement?.length || 0) > 72 ? '…' : ''}\``,
    `- Protein (ORF): \`${res.proteinShort || '(chưa đủ 1 codon)'}\`${res.proteinThreeLetter ? ` (${res.proteinThreeLetter.slice(0, 80)})` : ''}`,
  ].join('\n');
}

function buildHwDirectReply(res: HardyWeinbergResult): string {
  if (!res.ok) {
    return `Không thể tính Hardy-Weinberg: ${res.error || 'Thiếu tham số hợp lệ.'}`;
  }
  const lines = [
    `Kết quả cân bằng **Hardy–Weinberg** ($p + q = 1$, $p^2 + 2pq + q^2 = 1$):`,
    `- Tần số alen: $p = ${res.p}$, $q = ${res.q}$`,
    `- Tỷ lệ kiểu gen kỳ vọng: $AA = ${res.expectedFrequencies?.AA}$, $Aa = ${res.expectedFrequencies?.Aa}$, $aa = ${res.expectedFrequencies?.aa}$`,
  ];
  if (res.expectedCounts && typeof res.chiSquare === 'number') {
    lines.push(
      `- Kiểm định $\\chi^2 = ${res.chiSquare}$ ($df = 1$) → **${res.isInEquilibrium ? 'Phù hợp cân bằng Hardy–Weinberg' : 'Sai khác có ý nghĩa (lệch cân bằng)'}**`
    );
  }
  return lines.join('\n');
}

// ============================================================================
// 5. MAIN BIOLOGY ROUTER (< 2ms, 0-TOKEN)
// ============================================================================

const KNOWN_GENE_SYMBOLS = new Set([
  'BRCA1', 'BRCA2', 'TP53', 'INS', 'EGFR', 'KRAS', 'BRAF', 'APOE', 'CFTR', 'HBB',
  'ACE2', 'MYC', 'PTEN', 'AKT1', 'PIK3CA', 'VEGF', 'VEGFA', 'TNF', 'IL6', 'MTHFR',
  'FOXP2', 'SHH', 'PAX6', 'SRY', 'DMD', 'HTT', 'FMR1', 'RB1', 'APC', 'MLH1',
]);

const PUBMED_NL_TRIGGER =
  /(?:\bpubmed\b|\bncbi\b|\bpmid\b\s*[:#]?\s*\d{4,12}|(?:tim|tra\s+cuu)\s+(?:bai\s+bao|nghien\s+cuu)\s+(?:pubmed|y\s+sinh|sinh\s+hoc)|(?:bai\s+bao|nghien\s+cuu|bang\s+chung)\s+(?:khoa\s+hoc|y\s+sinh|lam\s+sang|nghien\s+cuu)\s+(?:ve|cua)\s+(?:vaccine|vac\s*xin|crispr|metformin|insulin|mrna|ung\s+thu|tieu\s+duong|gen|dna|rna|protein|mien\s+dich|te\s+bao|vi\s+khuan|virus|khang\s+the|khang\s+sinh|tim\s+mach|than\s+kinh|alzheimer|parkinson|covid|gan|than|phoi))/i;

const BIO_TOPIC_NL_TRIGGER =
  /(?:nguyen\s+phan|giam\s+phan|phien\s+ma(?:\s+nguoc)?|dich\s+ma|nhan\s+doi\s+(?:dna|adn)|chu\s+trinh\s+krebs|duong\s+phan|quang\s+hop|ty\s+the|ti\s+the|luc\s+lap|mang\s+te\s+bao|dot\s+bien\s+gen|khang\s+the|khang\s+nguyen|dai\s+thuc\s+bao|cau\s+than|dien\s+the\s+hoat\s+dong|khop\s+than\s+kinh|apoptosis|chet\s+te\s+bao\s+theo\s+chuong\s+trinh|crispr|vaccine\s+mrna|vac\s*xin\s+mrna|te\s+bao\s+goc|nhiem\s+sac\s+the|sinh\s+hoc\s+phan\s+tu|giai\s+phau\s+hoc|sinh\s+ly\s+hoc|he\s+mien\s+dich|ribosome|enzyme|protein|dna\s+polymerase|rna\s+polymerase|codon|anticodon)/i;

export function analyzeBiologyIntent(
  userText: string,
  ctx: BiologyRouterContext = {}
): BiologyRouteResult | null {
  const raw = (userText || '').trim();
  if (!raw || raw.length > 2600) return null;

  const isCommand = isExplicitBiologyCommand(raw);
  const folded = foldVi(raw);
  const isClinicalSafetyNote = detectClinicalSafetyNote(raw);

  // Zero-Collision Guard (non-commands)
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
      ctx.hasChemistryCalcMatch ||
      ctx.hasMoleculeViewMatch
    ) {
      return null;
    }
    if (SOCIAL_OR_STOP_EXACT.has(folded)) return null;
    if (BIO_IDIOM_OR_EMPATHY_PATTERN.test(folded)) return null;
    if (FINANCE_EXCLUSION_PATTERN.test(folded)) return null;
    if (PHYSICS_PLOT_EXCLUSION_PATTERN.test(folded)) return null;
    if (DAY35_CHEM_CALC_EXCLUSION_PATTERN.test(folded)) return null;
    if (DAY36_PTABLE_MOL_EXCLUSION_PATTERN.test(folded)) return null;
  }

  // ---- A. EXPLICIT SLASH COMMANDS ----

  // 1. /dna <seq> or /rna <seq>
  const dnaCmd = raw.match(/^\s*\/(?:dna|rna)\s+([\s\S]+)$/i);
  if (dnaCmd) {
    const seqInput = dnaCmd[1].trim();
    const dnaResult = analyzeDnaRnaSequence(seqInput);
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'dna',
      query: seqInput.slice(0, 80),
      ...(dnaResult.ok && dnaResult.sequence && dnaResult.sequence.length <= 320
        ? { dnaSeed: { sequence: dnaResult.sequence } }
        : {}),
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'command',
      mode: 'dna',
      pureLocalExec: true,
      query: seqInput.slice(0, 120),
      mappedQuery: seqInput.slice(0, 120),
      isClinicalSafetyNote,
      dnaResult,
      initialMeta: meta,
      directReply: buildDnaDirectReply(dnaResult),
    };
  }

  // 2. /gene <symbol>
  const geneCmd = raw.match(/^\s*\/gene\s+([A-Za-z0-9_-]{2,24})(?:\s+.*)?$/i);
  if (geneCmd) {
    const symbol = geneCmd[1].toUpperCase();
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'gene',
      query: symbol,
      mappedQuery: symbol,
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'command',
      mode: 'gene',
      pureLocalExec: false,
      query: symbol,
      mappedQuery: symbol,
      geneSymbol: symbol,
      isClinicalSafetyNote,
      initialMeta: meta,
    };
  }

  // 3. /pubmed <query|pmid> or /ncbi <query|pmid>
  const pubmedCmd = raw.match(/^\s*\/(?:pubmed|ncbi)\s+(.+)$/i);
  if (pubmedCmd) {
    const arg = sanitizeBioQueryInput(pubmedCmd[1]);
    const pmidMatch = arg.match(/^(?:pmid\s*[:#]?\s*)?(\d{4,12})$/i);
    const pmidOverride = pmidMatch && isValidNcbiId(pmidMatch[1]) ? pmidMatch[1] : undefined;
    const mapped = pmidOverride || normalizeBioSearchQuery(arg);
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'pubmed',
      query: arg,
      mappedQuery: mapped,
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'command',
      mode: 'pubmed',
      pureLocalExec: false,
      query: arg,
      mappedQuery: mapped,
      ...(pmidOverride ? { pmidOverride } : {}),
      isClinicalSafetyNote,
      initialMeta: meta,
    };
  }

  // 4. /bio <topic>
  const bioCmd = raw.match(/^\s*\/bio\s+(.+)$/i);
  if (bioCmd) {
    const arg = sanitizeBioQueryInput(bioCmd[1]);
    const mapped = normalizeBioSearchQuery(arg);
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'hybrid',
      query: arg,
      mappedQuery: mapped,
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'command',
      mode: 'hybrid',
      pureLocalExec: false,
      query: arg,
      mappedQuery: mapped,
      isClinicalSafetyNote,
      initialMeta: meta,
    };
  }

  // ---- B. HIGH-CONFIDENCE NATURAL LANGUAGE ----

  // B1. Hardy-Weinberg equilibrium / allele frequency
  if (/(?:hardy[\s-]*weinberg|tan\s+so\s+alen|can\s+bang\s+di\s+truyen\s+quan\s+the)/i.test(folded)) {
    const hwSeed = extractHardyWeinbergParams(raw) || undefined;
    const hwResult = hwSeed ? computeHardyWeinberg(hwSeed) : undefined;
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'hardy_weinberg',
      query: sanitizeBioQueryInput(raw),
      mappedQuery: 'Hardy-Weinberg equilibrium',
      ...(hwSeed ? { hwSeed } : {}),
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'natural_language',
      mode: 'hardy_weinberg',
      pureLocalExec: Boolean(hwResult?.ok),
      query: sanitizeBioQueryInput(raw),
      mappedQuery: 'Hardy-Weinberg equilibrium',
      isClinicalSafetyNote,
      ...(hwResult ? { hwResult } : {}),
      ...(hwSeed ? { hwSeed } : {}),
      initialMeta: meta,
      ...(hwResult?.ok ? { directReply: buildHwDirectReply(hwResult) } : {}),
    };
  }

  // B2. DNA / RNA sequence analysis in natural language
  if (
    /(?:trinh\s+tu\s+(?:dna|rna|adn|arn)|dich\s+ma\s+(?:trinh\s+tu|chuoi|doan|dna|rna)|mach\s+bo\s+sung(?:\s+nguoc)?|phan\s+tich\s+(?:dna|rna|chuoi\s+dna|chuoi\s+rna)|%\s*gc|ti\s+le\s+gc)/i.test(
      folded
    )
  ) {
    const seq = extractDnaRnaSequenceFromText(raw);
    if (seq) {
      const dnaResult = analyzeDnaRnaSequence(seq);
      const meta = sanitizeBioRagMetaForStorage({
        mode: 'dna',
        query: sanitizeBioQueryInput(raw),
        ...(dnaResult.ok && dnaResult.sequence && dnaResult.sequence.length <= 320
          ? { dnaSeed: { sequence: dnaResult.sequence } }
          : {}),
        ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
      });
      return {
        matched: true,
        trigger: 'natural_language',
        mode: 'dna',
        pureLocalExec: false,
        query: sanitizeBioQueryInput(raw),
        mappedQuery: 'DNA sequence translation',
        isClinicalSafetyNote,
        dnaResult,
        initialMeta: meta,
      };
    }
  }

  // B3. Direct PMID lookup ("PMID 31452104", "bài báo PMID: 25430774")
  const pmidNl = raw.match(/\bPMID\s*[:#]?\s*(\d{4,12})\b/i);
  if (pmidNl && isValidNcbiId(pmidNl[1])) {
    const pmid = pmidNl[1];
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'pubmed',
      query: `PMID ${pmid}`,
      mappedQuery: pmid,
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'natural_language',
      mode: 'pubmed',
      pureLocalExec: false,
      query: `PMID ${pmid}`,
      mappedQuery: pmid,
      pmidOverride: pmid,
      isClinicalSafetyNote,
      initialMeta: meta,
    };
  }

  // B4. NCBI Gene lookup ("gen BRCA1 nằm trên nhiễm sắc thể nào", "tra cứu gen TP53")
  const geneNl = raw.match(/\b(?:gen|gene)\s+([A-Z][A-Z0-9-]{1,12})\b/i);
  if (geneNl && geneNl[1]) {
    const symCandidate = geneNl[1].toUpperCase();
    const isLikelyGeneSymbol =
      KNOWN_GENE_SYMBOLS.has(symCandidate) ||
      (/^[A-Z][A-Z0-9]{2,9}$/.test(geneNl[1]) && !/^(DNA|RNA|ATP|ADP|NAD|PCR|HIV|COVID|WHO|CDC)$/i.test(symCandidate));
    if (isLikelyGeneSymbol) {
      const meta = sanitizeBioRagMetaForStorage({
        mode: 'gene',
        query: sanitizeBioQueryInput(raw),
        mappedQuery: symCandidate,
        ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
      });
      return {
        matched: true,
        trigger: 'natural_language',
        mode: 'gene',
        pureLocalExec: false,
        query: sanitizeBioQueryInput(raw),
        mappedQuery: symCandidate,
        geneSymbol: symCandidate,
        isClinicalSafetyNote,
        initialMeta: meta,
      };
    }
  }

  // B5. PubMed / biomedical literature natural language
  if (PUBMED_NL_TRIGGER.test(folded)) {
    const cleanQ = sanitizeBioQueryInput(raw);
    const mapped = normalizeBioSearchQuery(cleanQ);
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'pubmed',
      query: cleanQ,
      mappedQuery: mapped,
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'natural_language',
      mode: 'pubmed',
      pureLocalExec: false,
      query: cleanQ,
      mappedQuery: mapped,
      isClinicalSafetyNote,
      initialMeta: meta,
    };
  }

  // B6. Biology / Anatomy / Physiology / Molecular Biology hybrid RAG
  if (BIO_TOPIC_NL_TRIGGER.test(folded)) {
    const cleanQ = sanitizeBioQueryInput(raw);
    const mapped = normalizeBioSearchQuery(cleanQ);
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'hybrid',
      query: cleanQ,
      mappedQuery: mapped,
      ...(isClinicalSafetyNote ? { isClinicalSafetyNote: true } : {}),
    });
    return {
      matched: true,
      trigger: 'natural_language',
      mode: 'hybrid',
      pureLocalExec: false,
      query: cleanQ,
      mappedQuery: mapped,
      isClinicalSafetyNote,
      initialMeta: meta,
    };
  }

  // B7. Clinical safety fallback (e.g., "tôi bị sốt 39.5 độ uống thuốc gì") -> hybrid academic info + clinical safety note
  if (isClinicalSafetyNote) {
    const cleanQ = sanitizeBioQueryInput(raw);
    const mapped = normalizeBioSearchQuery(cleanQ);
    const meta = sanitizeBioRagMetaForStorage({
      mode: 'hybrid',
      query: cleanQ,
      mappedQuery: mapped,
      isClinicalSafetyNote: true,
    });
    return {
      matched: true,
      trigger: 'natural_language',
      mode: 'hybrid',
      pureLocalExec: false,
      query: cleanQ,
      mappedQuery: mapped,
      isClinicalSafetyNote: true,
      initialMeta: meta,
    };
  }

  return null;
}
