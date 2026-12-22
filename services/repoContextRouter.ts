// services/repoContextRouter.ts — Tomorrow v4.38 (Day 42)
// Zero-collision intent router for GitHub Repo & Local Multi-File Project Context Reader
// Strictly respects isCasualEmotionalChitChat firewall and all existing STEM/Finance slash commands.

import { isCasualEmotionalChitChat } from './personaRouter';
import {
  extractGitHubRepoUrls,
  parseGitHubUrlClient,
  selectRelevantRepoContext,
  type ParsedGitHubUrlClient,
  type ProjectContextBundle,
  type SelectedRepoContextResult,
} from './repoContextService';

export type RepoRouteKind =
  | 'NONE'
  | 'GITHUB_REPO_READER'
  | 'LOCAL_REPO_READER'
  | 'SESSION_REPO_FOLLOWUP';

export interface RepoRouteDecision {
  matched: boolean;
  route: RepoRouteKind;
  reason:
    | 'CASUAL_FIREWALL'
    | 'OTHER_COMMAND'
    | 'EXPLICIT_REPO_COMMAND'
    | 'EXPLICIT_GITHUB_URL'
    | 'ATTACHED_LOCAL_REPO'
    | 'SESSION_REPO_FOLLOWUP'
    | 'NO_SIGNAL';
  githubTarget?: ParsedGitHubUrlClient | null;
  cleanedQuery: string;
  alsoNeedsExternalWeb: boolean;
}

const OTHER_SLASH_COMMAND_REGEX =
  /^\/(py|sympy|solve|plot|graph|unit|physics|phys|mech|chem|balance|canbang|pubchem|ptable|element|mol|molecule|smiles|bio|pubmed|ncbi|gene|dna|rna|ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics|mcu|pinout|wire|wiring|noiday|schematic|block|js|run|sandbox|bigo|trace|ds|flow|algo|news|market|redteam|briefing)\b/i;

const EXPLICIT_REPO_COMMAND_REGEX = /^\/(repo|codebase|project)(?:\s+([\s\S]*))?$/i;

const EXTERNAL_WEB_COMPARE_REGEX =
  /\b(so sánh với web|so sanh voi web|đối chiếu thêm web|doi chieu them web|tìm thêm ngoài web|tim them ngoai web|tìm thêm trên mạng|tim tren mang|check thêm trên web|check them tren web)\b/i;

const SESSION_REPO_FOLLOWUP_REGEX =
  /\b(kiến trúc dự án|kien truc du an|cấu trúc dự án|cau truc du an|kiến trúc repo|kien truc repo|file\s+[a-z0-9_./-]+|tệp\s+[a-z0-9_./-]+|hàm\s+[a-z0-9_]+|function\s+[a-z0-9_]+|class\s+[a-z0-9_]+|bug ở đâu|bug o dau|lỗi ở đâu|loi o dau|luồng chạy|luong chay|luồng dữ liệu|luong du lieu|repo vừa rồi|repo vua roi|repo này|repo nay|repo trên|repo tren|codebase này|codebase nay|dự án này|du an nay|dự án trên|du an tren|dự án vừa rồi|du an vua roi|vẽ sơ đồ dự án|ve so do du an|sơ đồ kiến trúc|so do kien truc|soi bug|rà soát bảo mật|ra soat bao mat|review code|review dự án|review du an|phân tích file|phan tich file|tệp nào|file nào|file nao)\b/i;

function queryMentionsSessionFile(userText: string, sessionRepo: ProjectContextBundle): boolean {
  const lower = userText.toLowerCase();
  const candidates = sessionRepo.allPaths.slice(0, 120);
  for (const p of candidates) {
    const pLower = p.toLowerCase();
    const base = pLower.split('/').pop() || '';
    if (pLower.length >= 4 && lower.includes(pLower)) return true;
    if (base.length >= 5 && base.includes('.') && lower.includes(base)) return true;
  }
  return false;
}

/**
 * Routes GitHub repo URLs, /repo /codebase /project commands, attached local multi-file bundles,
 * and follow-up questions over an active RAM sessionRepoStore — with strict Emotional Firewall
 * and zero collision with STEM/Finance commands.
 */
export function detectRepoContextIntent(
  userText: string,
  options: {
    attachedRepo?: ProjectContextBundle | null;
    sessionRepo?: ProjectContextBundle | null;
  } = {}
): RepoRouteDecision {
  const trimmed = String(userText || '').trim();
  const alsoNeedsExternalWeb = EXTERNAL_WEB_COMPARE_REGEX.test(trimmed);

  // 1. Never collide with dedicated STEM / Finance slash commands
  if (OTHER_SLASH_COMMAND_REGEX.test(trimmed)) {
    return {
      matched: false,
      route: 'NONE',
      reason: 'OTHER_COMMAND',
      cleanedQuery: trimmed,
      alsoNeedsExternalWeb: false,
    };
  }

  // Check explicit /repo, /codebase, /project command
  const cmdMatch = trimmed.match(EXPLICIT_REPO_COMMAND_REGEX);
  const explicitGithubUrls = extractGitHubRepoUrls(trimmed);

  // 2. Emotional Chit-Chat Firewall (FIRST barrier when no new attachedRepo, no /repo, no explicit GitHub URL)
  if (
    !options.attachedRepo &&
    !cmdMatch &&
    explicitGithubUrls.length === 0 &&
    isCasualEmotionalChitChat(trimmed)
  ) {
    return {
      matched: false,
      route: 'NONE',
      reason: 'CASUAL_FIREWALL',
      cleanedQuery: trimmed,
      alsoNeedsExternalWeb: false,
    };
  }

  // 3A. Explicit slash commands: /repo <url | owner/repo> [question], /codebase [question], /project [question]
  if (cmdMatch) {
    const cmdName = cmdMatch[1].toLowerCase();
    const rest = (cmdMatch[2] || '').trim();

    if (cmdName === 'repo') {
      const tokens = rest.split(/\s+/).filter(Boolean);
      const firstToken = tokens[0] || '';
      const parsedTarget =
        parseGitHubUrlClient(firstToken, true) || explicitGithubUrls[0] || null;
      if (parsedTarget) {
        const remainingQuery =
          firstToken && parseGitHubUrlClient(firstToken, true)
            ? tokens.slice(1).join(' ').trim()
            : rest.replace(parsedTarget.originalUrl, '').trim();
        return {
          matched: true,
          route: 'GITHUB_REPO_READER',
          reason: 'EXPLICIT_REPO_COMMAND',
          githubTarget: parsedTarget,
          cleanedQuery:
            remainingQuery ||
            'Phân tích kiến trúc tổng thể, vai trò các file chính và những điểm cần lưu ý của repo này.',
          alsoNeedsExternalWeb,
        };
      }
    }

    // /codebase or /project (or /repo without new URL) when attachedRepo or sessionRepo exists
    if (options.attachedRepo) {
      return {
        matched: true,
        route: 'LOCAL_REPO_READER',
        reason: 'EXPLICIT_REPO_COMMAND',
        cleanedQuery:
          rest ||
          'Phân tích kiến trúc tổng thể, vai trò các file chính và những điểm cần cải thiện của dự án này.',
        alsoNeedsExternalWeb,
      };
    }
    if (options.sessionRepo) {
      return {
        matched: true,
        route: 'SESSION_REPO_FOLLOWUP',
        reason: 'EXPLICIT_REPO_COMMAND',
        cleanedQuery:
          rest || 'Tóm tắt kiến trúc và luồng xử lý chính của dự án đang nạp trong phiên này.',
        alsoNeedsExternalWeb,
      };
    }
  }

  // 3B. Explicit GitHub Repo / Tree / Blob URL pasted directly in prompt
  if (explicitGithubUrls.length > 0) {
    const target = explicitGithubUrls[0];
    const queryWithoutUrl = trimmed.replace(target.originalUrl, '').trim();
    return {
      matched: true,
      route: 'GITHUB_REPO_READER',
      reason: 'EXPLICIT_GITHUB_URL',
      githubTarget: target,
      cleanedQuery:
        queryWithoutUrl ||
        'Phân tích kiến trúc tổng thể, chức năng các file chính và luồng dữ liệu của repo GitHub này.',
      alsoNeedsExternalWeb,
    };
  }

  // 3C. Newly attached local code bundle on this turn
  if (options.attachedRepo) {
    return {
      matched: true,
      route: 'LOCAL_REPO_READER',
      reason: 'ATTACHED_LOCAL_REPO',
      cleanedQuery:
        trimmed ||
        'Phân tích kiến trúc tổng thể, vai trò các file chính và những điểm cần cải thiện của dự án này.',
      alsoNeedsExternalWeb,
    };
  }

  // 3D. Active sessionRepoStore follow-up
  if (options.sessionRepo && trimmed.length > 0) {
    const isFollowupPhrase = SESSION_REPO_FOLLOWUP_REGEX.test(trimmed);
    const mentionsFile = queryMentionsSessionFile(trimmed, options.sessionRepo);
    if (isFollowupPhrase || mentionsFile) {
      return {
        matched: true,
        route: 'SESSION_REPO_FOLLOWUP',
        reason: 'SESSION_REPO_FOLLOWUP',
        cleanedQuery: trimmed,
        alsoNeedsExternalWeb,
      };
    }
  }

  return {
    matched: false,
    route: 'NONE',
    reason: 'NO_SIGNAL',
    cleanedQuery: trimmed,
    alsoNeedsExternalWeb: false,
  };
}

/**
 * Formats the per-turn [REPO_CONTEXT: ...] block for LLM injection (0 words added to SYSTEM_INSTRUCTION).
 */
export function buildRepoPromptBlock(
  bundle: ProjectContextBundle,
  userQuery: string,
  maxChars = 14000
): {
  promptBlock: string;
  selection: SelectedRepoContextResult;
} {
  const directiveFooter =
    '\n\n[REPO_CONTEXT_RULE: Trả lời trọn vẹn trong ĐÚNG 1 bong bóng mạch lạc (mảng "replies" có đúng 1 phần tử), bám sát chính xác mã nguồn đã đọc ở trên. Trích dẫn đích danh tên file [path/file.ext] và tên hàm/dòng liên quan. Nếu cần vẽ sơ đồ kiến trúc/luồng dữ liệu thì dùng khối ```mermaid chuẩn Ngày 41. Tuyệt đối KHÔNG tự bịa file hay hàm không có trong cây thư mục.]';

  const contextBudget = Math.max(1800, maxChars - directiveFooter.length - 48);
  const selection = selectRelevantRepoContext(bundle, userQuery, contextBudget);

  const promptBlock = `[REPO_CONTEXT: source="${bundle.sourceKind}" | name="${bundle.name}" | filesLoaded=${bundle.files.length}/${bundle.totalFilesIndexed}]\n${selection.formattedText}${directiveFooter}`;

  return { promptBlock, selection };
}
