// services/repoContextService.ts — Tomorrow v4.38 (Day 42)
// Pure-TypeScript Multi-File Code Ingestion, Secret Firewall, ASCII Tree, Import Graph,
// BM25 + 1-Hop Dependency Context Slicer, RAM LRU sessionRepoStore, and GitHub Proxy Client.

import { fetchHubEndpoint } from './edgeProxyService';
import { maskPiiLocally } from './piiMaskerService';

export interface RepoFileEntry {
  path: string;
  name: string;
  language: string;
  sizeBytes: number;
  lineCount: number;
  content: string;
  truncated: boolean;
  imports: string[];
}

export interface ProjectContextBundle {
  id: string;
  sourceKind: 'github' | 'local-files';
  name: string;
  repoUrl?: string;
  owner?: string;
  repo?: string;
  branch?: string;
  description?: string;
  primaryLanguage?: string;
  stars?: number;
  totalFilesIndexed: number;
  allPaths: string[];
  treeSummary: string;
  languageStats: Record<string, number>;
  files: RepoFileEntry[];
  skippedFiles: string[];
  redactedSecretsCount: number;
  loadedAt: string;
}

export interface CompactRepoSummaryCard {
  id: string;
  sourceKind: 'github' | 'local-files';
  name: string;
  repoUrl?: string;
  branch?: string;
  primaryLanguage?: string;
  stars?: number;
  totalFilesIndexed: number;
  loadedFilesCount: number;
  selectedFiles: string[];
  skippedSecretsCount: number;
  redactedSecretsCount: number;
  treePreviewLines: string[];
}

export interface RawLocalCodeEntry {
  path: string;
  content: string;
  sizeBytes?: number;
}

export interface SelectedRepoContextResult {
  formattedText: string;
  selectedFiles: string[];
  truncated: boolean;
  totalFilesInBundle: number;
}

export interface ParsedGitHubUrlClient {
  owner: string;
  repo: string;
  branch: string | null;
  mode: 'repo' | 'tree' | 'blob';
  subPath: string;
  targetFile: string | null;
  canonicalUrl: string;
  originalUrl: string;
}

interface GitHubProxySnapshotResponse {
  ok: boolean;
  repo?: {
    owner: string;
    repo: string;
    branch: string;
    url: string;
    description?: string;
    primaryLanguage?: string;
    stars?: number;
    topics?: string[];
    totalIndexedFiles?: number;
    truncatedTree?: boolean;
  };
  allPaths?: string[];
  treeSummary?: string;
  languageStats?: Record<string, number>;
  files?: Array<{
    path: string;
    language: string;
    sizeBytes: number;
    lineCount: number;
    content: string;
    truncated: boolean;
  }>;
  skippedCount?: number;
  via?: string;
  fetchedAt?: string;
  error?: string;
  reason?: string;
}

interface GitHubSingleFileProxyResponse {
  ok: boolean;
  owner?: string;
  repo?: string;
  branch?: string;
  path?: string;
  language?: string;
  sizeBytes?: number;
  lineCount?: number;
  content?: string;
  truncated?: boolean;
  fetchedAt?: string;
  error?: string;
  reason?: string;
}

// ==================== CONSTANTS & LANGUAGE MAP ====================

export const SUPPORTED_CODE_EXTENSIONS = [
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.cpp', '.cc', '.c', '.h', '.hpp',
  '.java', '.kt', '.go', '.rs', '.cs', '.php', '.rb', '.swift',
  '.html', '.css', '.scss', '.json', '.md',
  '.yaml', '.yml', '.toml', '.sql', '.sh', '.ino',
] as const;

export const SUPPORTED_CODE_FILENAMES = new Set(['dockerfile', 'makefile']);

const LANGUAGE_MAP: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.cpp': 'C++',
  '.cc': 'C++',
  '.cxx': 'C++',
  '.hpp': 'C++',
  '.c': 'C',
  '.h': 'C/C++',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.go': 'Go',
  '.rs': 'Rust',
  '.cs': 'C#',
  '.php': 'PHP',
  '.rb': 'Ruby',
  '.swift': 'Swift',
  '.html': 'HTML',
  '.css': 'CSS',
  '.scss': 'SCSS',
  '.json': 'JSON',
  '.md': 'Markdown',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.toml': 'TOML',
  '.sql': 'SQL',
  '.sh': 'Shell',
  '.ino': 'Arduino/C++',
};

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.expo',
  '.vercel',
  'out',
  'coverage',
  '__pycache__',
  '.pytest_cache',
  'venv',
  '.venv',
  'target',
  'vendor',
  'pods',
]);

const IGNORED_LOCK_AND_BINARY_EXACT = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'cargo.lock',
  'poetry.lock',
  '.ds_store',
]);

const IGNORED_BINARY_EXTS = new Set([
  '.map', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.svg',
  '.pdf', '.zip', '.tar', '.gz', '.tgz', '.7z', '.rar',
  '.wasm', '.ttf', '.otf', '.woff', '.woff2', '.eot',
  '.mp4', '.mov', '.mp3', '.wav', '.exe', '.dll', '.so', '.dylib', '.bin', '.pyc',
]);

const NON_SOURCE_GITHUB_SEGMENTS = new Set([
  'issues', 'pull', 'pulls', 'discussions', 'releases', 'actions',
  'wiki', 'commits', 'compare', 'projects', 'security', 'pulse',
  'graphs', 'network', 'stargazers', 'watchers', 'settings',
  'milestones', 'labels', 'sponsors', 'packages', 'deployments', 'tags', 'archive',
]);

const OWNER_REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const BRANCH_RE = /^[A-Za-z0-9._/-]{1,120}$/;

const MAX_LOCAL_FILES = 30;
const MAX_LOCAL_FILE_BYTES = 150 * 1024;
const MAX_FILE_CONTENT_CHARS = 16000;
const MAX_BUNDLE_TOTAL_CHARS = 500 * 1024;
const MAX_FOLDER_DEPTH = 5;
const MAX_RAM_REPO_SESSIONS = 12;
const GITHUB_L1_TTL_MS = 10 * 60 * 1000;

// ==================== SECRET FIREWALL & INLINE SCRUBBER ====================

export function isSensitiveSecretFile(filePath: string): boolean {
  const norm = String(filePath || '').replace(/\\/g, '/').trim();
  if (!norm) return true;
  const base = (norm.split('/').pop() || '').toLowerCase();
  if (!base) return true;
  if (base === '.env' || base.startsWith('.env.')) return true;
  if (
    base === 'id_rsa' ||
    base === 'id_ed25519' ||
    base === 'credentials.json' ||
    base === 'secrets.json' ||
    base === 'secrets.yaml' ||
    base === 'secrets.yml' ||
    base === 'training_results.json' ||
    /^service-account.*\.json$/i.test(base)
  ) {
    return true;
  }
  if (/\.(pem|key|p12|pfx)$/i.test(base)) return true;
  return false;
}

const INLINE_SECRET_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  /\bsk-proj-[A-Za-z0-9_-]{12,}\b/g,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bghp_[0-9A-Za-z]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
];

export function scrubInlineSecrets(content: string): { sanitized: string; redactedCount: number } {
  if (!content || typeof content !== 'string') {
    return { sanitized: '', redactedCount: 0 };
  }

  let sanitized = content;
  let redactedCount = 0;

  for (const pattern of INLINE_SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    sanitized = sanitized.replace(pattern, () => {
      redactedCount += 1;
      return '[REDACTED_SECRET]';
    });
  }

  // Secondary check using existing Day 29 piiMaskerService for any additional SECRET_KEY tokens
  // (only replaces <<PII_KEY_...>> placeholders so normal code identifiers/numbers stay untouched)
  try {
    const piiCheck = maskPiiLocally(sanitized, {
      enabled: true,
      maskEmails: false,
      rehydrateNonSecrets: false,
      customTerms: [],
    });
    const secretHits = piiCheck.countsByCategory.SECRET_KEY || 0;
    if (secretHits > 0) {
      let upgraded = piiCheck.maskedText;
      // Restore non-KEY tokens if any were tagged
      for (const [token, original] of Object.entries(piiCheck.tokenMap)) {
        if (token.startsWith('<<PII_KEY_')) {
          upgraded = upgraded.split(token).join('[REDACTED_SECRET]');
          redactedCount += 1;
        } else {
          upgraded = upgraded.split(token).join(original);
        }
      }
      sanitized = upgraded;
    }
  } catch {
    // Fallback gracefully to primary regex redaction
  }

  return { sanitized, redactedCount };
}

// ==================== CLIENT GITHUB URL PARSER ====================

export function parseGitHubUrlClient(
  rawInput: string,
  allowShorthand = false
): ParsedGitHubUrlClient | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let cleaned = rawInput.trim();
  if (!cleaned || cleaned.length > 1024) return null;
  if (/[\x00-\x1F\x7F]/.test(cleaned)) return null;
  if (cleaned.includes('\\') || /%2e/i.test(cleaned) || cleaned.includes('..')) return null;

  while (cleaned.length > 0 && /[),.\]"';:!?…]$/.test(cleaned) && !cleaned.endsWith('.git')) {
    cleaned = cleaned.slice(0, -1);
  }

  if (!/^https?:\/\//i.test(cleaned)) {
    if (!allowShorthand) return null;
    if (cleaned.includes('://') || cleaned.includes('@') || cleaned.startsWith('/')) return null;
    const parts = cleaned.replace(/\/+$/, '').split('/').filter(Boolean);
    if (parts.length !== 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    if (
      !OWNER_REPO_RE.test(owner) ||
      !OWNER_REPO_RE.test(repo) ||
      owner === '.' ||
      owner === '..' ||
      repo === '.' ||
      repo === '..'
    ) {
      return null;
    }
    return {
      owner,
      repo,
      branch: null,
      mode: 'repo',
      subPath: '',
      targetFile: null,
      canonicalUrl: `https://github.com/${owner}/${repo}`,
      originalUrl: `https://github.com/${owner}/${repo}`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'github.com') return null;

  const rawPath = parsed.pathname || '';
  if (rawPath.includes('..') || /%2e/i.test(rawPath) || rawPath.includes('\\')) return null;

  let decodedPath = rawPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (decodedPath.includes('..') || decodedPath.includes('\\')) return null;

  const segments = decodedPath.split('/').filter(Boolean);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');
  if (
    !OWNER_REPO_RE.test(owner) ||
    !OWNER_REPO_RE.test(repo) ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..'
  ) {
    return null;
  }

  const canonicalUrl = `https://github.com/${owner}/${repo}`;
  if (segments.length === 2) {
    return {
      owner,
      repo,
      branch: null,
      mode: 'repo',
      subPath: '',
      targetFile: null,
      canonicalUrl,
      originalUrl: canonicalUrl,
    };
  }

  const third = segments[2].toLowerCase();
  if (NON_SOURCE_GITHUB_SEGMENTS.has(third)) return null;

  if (third === 'tree') {
    if (segments.length < 4) return null;
    const branch = segments[3];
    if (!BRANCH_RE.test(branch)) return null;
    const subPath = segments.slice(4).join('/');
    return {
      owner,
      repo,
      branch,
      mode: 'tree',
      subPath,
      targetFile: null,
      canonicalUrl,
      originalUrl: parsed.toString(),
    };
  }

  if (third === 'blob') {
    if (segments.length < 5) return null;
    const branch = segments[3];
    if (!BRANCH_RE.test(branch)) return null;
    const targetFile = segments.slice(4).join('/');
    if (!targetFile || isSensitiveSecretFile(targetFile)) return null;
    return {
      owner,
      repo,
      branch,
      mode: 'blob',
      subPath: '',
      targetFile,
      canonicalUrl,
      originalUrl: parsed.toString(),
    };
  }

  return null;
}

export function extractGitHubRepoUrls(text: string): ParsedGitHubUrlClient[] {
  const raw = String(text || '');
  const matches = raw.match(/https?:\/\/[^\s<>"{}|\\^`]+/gi) || [];
  const results: ParsedGitHubUrlClient[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const parsed = parseGitHubUrlClient(m, false);
    if (parsed && !seen.has(parsed.originalUrl)) {
      seen.add(parsed.originalUrl);
      results.push(parsed);
    }
  }
  return results;
}

// ==================== PATH HELPERS, TREE & IMPORTS ====================

export function detectCodeLanguage(filePath: string): string {
  const norm = String(filePath || '').replace(/\\/g, '/').trim();
  const base = norm.split('/').pop() || '';
  const lower = base.toLowerCase();
  if (lower === 'dockerfile') return 'Dockerfile';
  if (lower === 'makefile') return 'Makefile';
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx <= 0) return 'Text';
  return LANGUAGE_MAP[lower.slice(dotIdx)] || 'Text';
}

export function isSupportedCodeFile(filePath: string): boolean {
  const norm = String(filePath || '').replace(/\\/g, '/').trim();
  const base = (norm.split('/').pop() || '').toLowerCase();
  if (!base) return false;
  if (isSensitiveSecretFile(norm)) return false;
  if (SUPPORTED_CODE_FILENAMES.has(base)) return true;
  if (base.endsWith('.min.js') || base.endsWith('.min.css')) return false;
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx <= 0) return false;
  const ext = base.slice(dotIdx);
  return (SUPPORTED_CODE_EXTENSIONS as readonly string[]).includes(ext);
}

export function shouldIgnoreLocalPath(filePath: string): boolean {
  const norm = String(filePath || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!norm) return true;
  const segments = norm.split('/').filter(Boolean);
  for (let i = 0; i < segments.length - 1; i += 1) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) return true;
  }
  const base = (segments[segments.length - 1] || '').toLowerCase();
  if (IGNORED_DIRS.has(base)) return true;
  if (IGNORED_LOCK_AND_BINARY_EXACT.has(base)) return true;
  if (base.endsWith('.min.js') || base.endsWith('.min.css')) return true;
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx > 0 && IGNORED_BINARY_EXTS.has(base.slice(dotIdx))) return true;
  return false;
}

export function buildAsciiDirectoryTree(paths: string[], maxLines = 80): string {
  if (!Array.isArray(paths) || paths.length === 0) return '(trống)';
  interface TreeNode {
    [key: string]: TreeNode | null;
  }
  const root: TreeNode = {};

  for (const p of paths) {
    const clean = String(p || '').replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = clean.split('/').filter(Boolean);
    let curr: TreeNode = root;
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (!(part in curr)) {
        curr[part] = i === parts.length - 1 ? null : {};
      } else if (i < parts.length - 1 && curr[part] === null) {
        curr[part] = {};
      }
      const next = curr[part];
      if (next !== null) {
        curr = next;
      }
    }
  }

  const lines: string[] = [];
  let truncated = false;

  function walk(node: TreeNode, prefix: string): void {
    if (lines.length >= maxLines) {
      truncated = true;
      return;
    }
    const entries = Object.entries(node).sort(([aName, aVal], [bName, bVal]) => {
      const aDir = aVal !== null;
      const bDir = bVal !== null;
      if (aDir !== bDir) return aDir ? -1 : 1;
      return aName.localeCompare(bName);
    });

    for (let i = 0; i < entries.length; i += 1) {
      if (lines.length >= maxLines) {
        truncated = true;
        return;
      }
      const [name, child] = entries[i];
      const isLast = i === entries.length - 1;
      const branchChar = isLast ? '└── ' : '├── ';
      const isDir = child !== null;
      lines.push(`${prefix}${branchChar}${name}${isDir ? '/' : ''}`);
      if (isDir) {
        walk(child, `${prefix}${isLast ? '    ' : '│   '}`);
      }
    }
  }

  walk(root, '');
  if (truncated) {
    lines.push(`... (+${Math.max(1, paths.length - lines.length)} tệp khác)`);
  }
  return lines.join('\n');
}

export function extractFileImports(content: string, language: string): string[] {
  if (!content || typeof content !== 'string') return [];
  const lang = String(language || '').toLowerCase();
  const imports = new Set<string>();

  if (
    lang.includes('typescript') ||
    lang.includes('javascript') ||
    lang === 'ts' ||
    lang === 'js'
  ) {
    // import ... from 'specifier' | export ... from 'specifier'
    const esmRe = /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"\n]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = esmRe.exec(content)) !== null) {
      if (m[1]) imports.add(m[1].trim());
    }
    // require('specifier') | import('specifier')
    const reqRe = /(?:require|import)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g;
    while ((m = reqRe.exec(content)) !== null) {
      if (m[1]) imports.add(m[1].trim());
    }
  } else if (lang.includes('python') || lang === 'py') {
    const fromRe = /^[ \t]*from[ \t]+([A-Za-z0-9_.]+)[ \t]+import\b/gm;
    let m: RegExpExecArray | null;
    while ((m = fromRe.exec(content)) !== null) {
      if (m[1]) imports.add(m[1].trim());
    }
    const impRe = /^[ \t]*import[ \t]+([A-Za-z0-9_., \t]+)/gm;
    while ((m = impRe.exec(content)) !== null) {
      const chunk = m[1].split('#')[0];
      for (const part of chunk.split(',')) {
        const clean = part.trim().split(/\s+as\s+/i)[0].trim();
        if (clean) imports.add(clean);
      }
    }
  } else if (lang.includes('c++') || lang === 'c' || lang === 'c/c++' || lang.includes('arduino')) {
    const incRe = /^\s*#\s*include\s*"([^"\n]+)"/gm;
    let m: RegExpExecArray | null;
    while ((m = incRe.exec(content)) !== null) {
      if (m[1]) imports.add(m[1].trim());
    }
  } else {
    // Generic fallback for Go/Rust/etc.
    const genRe = /(?:import|from)\s+['"]([^'"\n]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = genRe.exec(content)) !== null) {
      if (m[1]) imports.add(m[1].trim());
    }
  }

  return Array.from(imports).slice(0, 40);
}

// ==================== LOCAL INGESTION ====================

export function buildProjectBundleFromRawEntries(
  rawEntries: RawLocalCodeEntry[],
  options: { name?: string; sourceKind?: 'github' | 'local-files' } = {}
): ProjectContextBundle {
  const skippedFiles: string[] = [];
  const files: RepoFileEntry[] = [];
  const allPaths: string[] = [];
  const languageStats: Record<string, number> = {};
  let totalChars = 0;
  let redactedSecretsCount = 0;

  for (const raw of rawEntries || []) {
    const normalizedPath = String(raw?.path || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .trim();
    if (!normalizedPath) continue;

    // 1. Secret Firewall: 0 bytes read into bundle.files
    if (isSensitiveSecretFile(normalizedPath)) {
      skippedFiles.push(`${normalizedPath} [bị chặn bảo mật]`);
      continue;
    }

    // 2. Ignore heavy dirs, lockfiles, binaries
    if (shouldIgnoreLocalPath(normalizedPath)) {
      skippedFiles.push(normalizedPath);
      continue;
    }

    if (!isSupportedCodeFile(normalizedPath)) {
      skippedFiles.push(normalizedPath);
      continue;
    }

    const declaredSize =
      typeof raw.sizeBytes === 'number' && raw.sizeBytes >= 0
        ? raw.sizeBytes
        : (raw.content || '').length;

    if (declaredSize > MAX_LOCAL_FILE_BYTES) {
      skippedFiles.push(`${normalizedPath} [vượt quá 150KB]`);
      continue;
    }

    if (files.length >= MAX_LOCAL_FILES) {
      skippedFiles.push(`${normalizedPath} [vượt giới hạn ${MAX_LOCAL_FILES} file]`);
      continue;
    }

    const rawText = String(raw.content || '');
    const scrubbed = scrubInlineSecrets(rawText);
    redactedSecretsCount += scrubbed.redactedCount;

    const remainingTotal = MAX_BUNDLE_TOTAL_CHARS - totalChars;
    if (remainingTotal <= 0) {
      skippedFiles.push(`${normalizedPath} [vượt trần RAM 500KB]`);
      continue;
    }

    const allowedChars = Math.min(MAX_FILE_CONTENT_CHARS, remainingTotal);
    const truncated = scrubbed.sanitized.length > allowedChars;
    const clipped = truncated ? scrubbed.sanitized.slice(0, allowedChars) : scrubbed.sanitized;
    totalChars += clipped.length;

    const language = detectCodeLanguage(normalizedPath);
    const name = normalizedPath.split('/').pop() || normalizedPath;
    const lineCount = clipped ? clipped.split('\n').length : 0;
    const imports = extractFileImports(clipped, language);

    files.push({
      path: normalizedPath,
      name,
      language,
      sizeBytes: declaredSize,
      lineCount,
      content: clipped,
      truncated,
      imports,
    });
    allPaths.push(normalizedPath);
    languageStats[language] = (languageStats[language] || 0) + 1;
  }

  const primaryLanguage =
    Object.entries(languageStats).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Text';
  const bundleName =
    options.name?.trim() || `Dự án cục bộ (${files.length} file)`;

  return {
    id: `repo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    sourceKind: options.sourceKind || 'local-files',
    name: bundleName,
    primaryLanguage,
    totalFilesIndexed: allPaths.length,
    allPaths: allPaths.slice(0, 500),
    treeSummary: buildAsciiDirectoryTree(allPaths, 80),
    languageStats,
    files,
    skippedFiles,
    redactedSecretsCount,
    loadedAt: new Date().toISOString(),
  };
}

interface WebKitFileEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (success: (f: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (success: (entries: WebKitFileEntryLike[]) => void, error?: (err: unknown) => void) => void;
  };
}

interface DataTransferItemWithEntry {
  kind?: string;
  webkitGetAsEntry?: () => WebKitFileEntryLike | null;
  getAsFile?: () => File | null;
}

async function readAllDirectoryEntries(entry: WebKitFileEntryLike): Promise<WebKitFileEntryLike[]> {
  if (!entry.createReader) return [];
  const reader = entry.createReader();
  const collected: WebKitFileEntryLike[] = [];
  while (true) {
    const batch = await new Promise<WebKitFileEntryLike[]>((resolve) => {
      reader.readEntries(
        (items) => resolve(items || []),
        () => resolve([])
      );
    });
    if (!batch.length) break;
    collected.push(...batch);
  }
  return collected;
}

async function collectFilesFromWebKitEntry(
  entry: WebKitFileEntryLike,
  prefixPath: string,
  depth: number,
  outFiles: Array<{ path: string; file: File }>,
  skipped: string[]
): Promise<void> {
  if (!entry || depth > MAX_FOLDER_DEPTH) return;
  const relPath = prefixPath ? `${prefixPath}/${entry.name}` : entry.name;

  if (entry.isDirectory) {
    if (IGNORED_DIRS.has(entry.name.toLowerCase())) {
      return;
    }
    const children = await readAllDirectoryEntries(entry);
    for (const child of children) {
      if (outFiles.length >= MAX_LOCAL_FILES + 20) break;
      await collectFilesFromWebKitEntry(child, relPath, depth + 1, outFiles, skipped);
    }
    return;
  }

  if (entry.isFile && entry.file) {
    // Check secret firewall BEFORE reading any bytes!
    if (isSensitiveSecretFile(relPath)) {
      skipped.push(`${relPath} [bị chặn bảo mật]`);
      return;
    }
    if (shouldIgnoreLocalPath(relPath) || !isSupportedCodeFile(relPath)) {
      skipped.push(relPath);
      return;
    }
    const fileObj = await new Promise<File | null>((resolve) => {
      entry.file!(
        (f) => resolve(f),
        () => resolve(null)
      );
    });
    if (fileObj) {
      outFiles.push({ path: relPath, file: fileObj });
    }
  }
}

async function readFileAsUtf8Text(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return await file.text();
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read local file'));
    reader.readAsText(file);
  });
}

/**
 * Ingests multiple local code files (from <input multiple> / webkitdirectory) or dragged folder entries
 * via DataTransferItem.webkitGetAsEntry() (recursive up to depth 5, skipping node_modules/.git/dist and secrets BEFORE reading bytes).
 */
export async function ingestLocalCodeFiles(
  input: FileList | File[] | DataTransferItemList | ArrayLike<DataTransferItemWithEntry>
): Promise<ProjectContextBundle> {
  const candidates: Array<{ path: string; file: File }> = [];
  const preSkipped: string[] = [];

  const isDataTransferItems =
    input &&
    typeof (input as ArrayLike<DataTransferItemWithEntry>).length === 'number' &&
    (input as ArrayLike<DataTransferItemWithEntry>).length > 0 &&
    typeof (input as ArrayLike<DataTransferItemWithEntry>)[0]?.webkitGetAsEntry === 'function';

  if (isDataTransferItems) {
    const list = input as ArrayLike<DataTransferItemWithEntry>;
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
      if (entry) {
        await collectFilesFromWebKitEntry(entry, '', 0, candidates, preSkipped);
      } else if (item.getAsFile) {
        const f = item.getAsFile();
        if (f) {
          const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
          candidates.push({ path: rel, file: f });
        }
      }
    }
  } else {
    const arr = Array.from(input as ArrayLike<File>);
    for (const f of arr) {
      if (!f) continue;
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      candidates.push({ path: rel, file: f });
    }
  }

  const rawEntries: RawLocalCodeEntry[] = [];
  const extraSkipped: string[] = [...preSkipped];
  let acceptedCount = 0;

  for (const cand of candidates) {
    const cleanPath = cand.path.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!cleanPath) continue;

    // Secret firewall BEFORE reading file bytes
    if (isSensitiveSecretFile(cleanPath)) {
      extraSkipped.push(`${cleanPath} [bị chặn bảo mật]`);
      continue;
    }
    if (shouldIgnoreLocalPath(cleanPath) || !isSupportedCodeFile(cleanPath)) {
      extraSkipped.push(cleanPath);
      continue;
    }
    if (cand.file.size > MAX_LOCAL_FILE_BYTES) {
      extraSkipped.push(`${cleanPath} [vượt quá 150KB]`);
      continue;
    }
    if (acceptedCount >= MAX_LOCAL_FILES) {
      extraSkipped.push(`${cleanPath} [vượt giới hạn ${MAX_LOCAL_FILES} file]`);
      continue;
    }

    try {
      const text = await readFileAsUtf8Text(cand.file);
      rawEntries.push({
        path: cleanPath,
        content: text,
        sizeBytes: cand.file.size,
      });
      acceptedCount += 1;
    } catch {
      extraSkipped.push(`${cleanPath} [lỗi đọc file]`);
    }
  }

  const bundle = buildProjectBundleFromRawEntries(rawEntries, {
    sourceKind: 'local-files',
  });

  // Merge pre-skipped secret / ignored files without duplicating
  const mergedSkipped = Array.from(new Set([...extraSkipped, ...bundle.skippedFiles]));
  return {
    ...bundle,
    skippedFiles: mergedSkipped,
  };
}

// ==================== BM25 + 1-HOP DEPENDENCY CONTEXT SLICER ====================

function foldVietnameseAccents(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function tokenizeCodeAndProse(text: string): string[] {
  const splitCamel = String(text || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  const folded = foldVietnameseAccents(splitCamel).toLowerCase();
  const rawTokens = folded
    .replace(/[^a-z0-9_./-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const tokens: string[] = [];
  for (const tok of rawTokens) {
    if (tok.length >= 2) tokens.push(tok);
    // Split snake_case, kebab-case, and paths into sub-identifiers
    if (/[_./-]/.test(tok)) {
      const parts = tok.split(/[_./-]+/).filter((p) => p.length >= 2);
      for (const p of parts) {
        if (p !== tok) tokens.push(p);
      }
    }
  }
  return tokens;
}

const OVERVIEW_QUERY_REGEX =
  /\b(tóm tắt kiến trúc|tom tat kien truc|kiến trúc tổng thể|kien truc tong the|dự án này làm gì|du an nay lam gi|repo này làm gì|repo nay lam gi|review toàn bộ|review toan bo|tổng quan|tong quan|overview|architecture|cấu trúc dự án|cau truc du an|vẽ sơ đồ dự án|ve so do du an|giải thích dự án|giai thich du an)\b/i;

function resolveImportToBundlePath(
  importerPath: string,
  importSpec: string,
  allFilePaths: string[]
): string | null {
  const spec = String(importSpec || '').trim();
  if (!spec) return null;

  const pathSet = new Set(allFilePaths);
  const lowerMap = new Map<string, string>();
  for (const p of allFilePaths) {
    lowerMap.set(p.toLowerCase(), p);
  }

  const tryMatchCandidate = (baseCandidate: string): string | null => {
    const clean = baseCandidate.replace(/^\/+/, '');
    if (pathSet.has(clean)) return clean;
    const directLower = lowerMap.get(clean.toLowerCase());
    if (directLower) return directLower;

    const exts = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.h', '.hpp', '.c', '.cpp', '.json'];
    for (const ext of exts) {
      const withExt = `${clean}${ext}`;
      if (pathSet.has(withExt)) return withExt;
      const lowerExt = lowerMap.get(withExt.toLowerCase());
      if (lowerExt) return lowerExt;
    }
    for (const idx of ['/index.ts', '/index.tsx', '/index.js', '/index.jsx', '/__init__.py']) {
      const withIdx = `${clean}${idx}`;
      if (pathSet.has(withIdx)) return withIdx;
      const lowerIdx = lowerMap.get(withIdx.toLowerCase());
      if (lowerIdx) return lowerIdx;
    }
    return null;
  };

  // Relative JS/TS/C++ imports: ./foo, ../bar
  if (spec.startsWith('./') || spec.startsWith('../')) {
    const importerParts = importerPath.replace(/\\/g, '/').split('/').slice(0, -1);
    const specParts = spec.replace(/\\/g, '/').split('/');
    const stack = [...importerParts];
    for (const part of specParts) {
      if (!part || part === '.') continue;
      if (part === '..') {
        stack.pop();
      } else {
        stack.push(part);
      }
    }
    return tryMatchCandidate(stack.join('/'));
  }

  // Alias imports (@/foo/bar or ~/foo/bar)
  if (spec.startsWith('@/') || spec.startsWith('~/')) {
    const stripped = spec.slice(2);
    return tryMatchCandidate(stripped) || tryMatchCandidate(`src/${stripped}`);
  }

  // Python dotted module imports (e.g. utils.token_helper or .token_helper)
  if (spec.includes('.') && !spec.includes('/')) {
    const dotPath = spec.replace(/^\.+/, '').replace(/\./g, '/');
    const matched = tryMatchCandidate(dotPath) || tryMatchCandidate(`src/${dotPath}`);
    if (matched) return matched;
  }

  // Direct relative filename match (C/C++ #include "helper.h" or sibling Python import)
  const importerDir = importerPath.split('/').slice(0, -1).join('/');
  if (importerDir) {
    const siblingMatch = tryMatchCandidate(`${importerDir}/${spec}`);
    if (siblingMatch) return siblingMatch;
  }
  return tryMatchCandidate(spec);
}

/**
 * Selects the highest-signal files from a ProjectContextBundle using 4 combined signals:
 * 1) Explicit path/filename mention (+100)
 * 2) BM25 Okapi (k1=1.5, b=0.75) + code identifier tokenization (camelCase/snake_case/VN accent-folding)
 * 3) 1-Hop Dependency Boost (+35% score propagation along resolved local imports)
 * 4) Architecture Anchor (README, manifest, entrypoints when query asks for overview/architecture)
 * Strictly capped at maxChars (default 14000).
 */
export function selectRelevantRepoContext(
  bundle: ProjectContextBundle,
  userQuery: string,
  maxChars = 14000
): SelectedRepoContextResult {
  const safeMax = Math.max(2000, Math.min(14000, maxChars));
  const files = Array.isArray(bundle?.files) ? bundle.files : [];
  const allFilePaths = files.map((f) => f.path);

  const sourceLabel =
    bundle.sourceKind === 'github'
      ? `GitHub Repo (${bundle.repoUrl || bundle.name}${bundle.branch ? ` @ ${bundle.branch}` : ''})`
      : 'Dự án cục bộ (đọc trên RAM)';
  const langSummary = Object.entries(bundle.languageStats || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([lang, count]) => `${lang}: ${count}`)
    .join(', ');

  const treeText = (bundle.treeSummary || buildAsciiDirectoryTree(bundle.allPaths || [], 80)).slice(
    0,
    1800
  );

  const headerLines = [
    `# DỰ ÁN: ${bundle.name}`,
    `- Nguồn: ${sourceLabel}`,
    `- Ngôn ngữ chính: ${bundle.primaryLanguage || 'N/A'}${langSummary ? ` (${langSummary})` : ''}`,
    `- Tổng số file đã lập chỉ mục: ${bundle.totalFilesIndexed} (đang giữ nội dung: ${files.length} file)`,
  ];
  if (bundle.description) {
    headerLines.push(`- Mô tả: ${bundle.description}`);
  }
  if (bundle.redactedSecretsCount > 0 || (bundle.skippedFiles && bundle.skippedFiles.some((s) => s.includes('bảo mật')))) {
    const blockedCount = (bundle.skippedFiles || []).filter((s) => s.includes('bảo mật')).length;
    headerLines.push(
      `- Bảo mật: đã chặn ${blockedCount} tệp nhạy cảm và ẩn ${bundle.redactedSecretsCount} khóa nội tuyến`
    );
  }
  headerLines.push('', '## Cây thư mục', '```text', treeText, '```', '');

  const headerBlock = headerLines.join('\n');

  if (files.length === 0) {
    const clipped = headerBlock.slice(0, safeMax);
    return {
      formattedText: clipped,
      selectedFiles: [],
      truncated: headerBlock.length > safeMax,
      totalFilesInBundle: 0,
    };
  }

  const queryLower = foldVietnameseAccents(String(userQuery || '')).toLowerCase();
  const queryTokens = Array.from(new Set(tokenizeCodeAndProse(userQuery || '')));
  const isOverviewQuery = OVERVIEW_QUERY_REGEX.test(userQuery || '') || queryTokens.length === 0;

  // Build BM25 document frequency & term frequency maps
  const docTokensList = files.map((f) => {
    const pathTokens = tokenizeCodeAndProse(f.path);
    const bodyTokens = tokenizeCodeAndProse(f.content.slice(0, 12000));
    // Weight path tokens 3x by repeating
    return [...pathTokens, ...pathTokens, ...pathTokens, ...bodyTokens];
  });

  const N = files.length;
  const avgDocLen =
    docTokensList.reduce((acc, toks) => acc + toks.length, 0) / Math.max(1, N);

  const df = new Map<string, number>();
  const tfList = docTokensList.map((toks) => {
    const tf = new Map<string, number>();
    for (const t of toks) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    for (const uniqueTerm of tf.keys()) {
      df.set(uniqueTerm, (df.get(uniqueTerm) || 0) + 1);
    }
    return tf;
  });

  const k1 = 1.5;
  const b = 0.75;
  const baseScores = new Map<string, number>();

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const pathLower = foldVietnameseAccents(file.path).toLowerCase();
    const nameLower = foldVietnameseAccents(file.name).toLowerCase();
    const stemLower = nameLower.replace(/\.[^.]+$/, '');
    let score = 0;

    // Signal 1: Explicit filename / path mention (+100)
    if (
      (pathLower.length >= 3 && queryLower.includes(pathLower)) ||
      (nameLower.length >= 3 && queryLower.includes(nameLower)) ||
      (stemLower.length >= 4 && new RegExp(`\\b${stemLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(queryLower))
    ) {
      score += 100;
    }

    // Signal 2: BM25 + Code Identifier Tokenization
    const tf = tfList[i];
    const docLen = docTokensList[i].length;
    let bm25 = 0;
    for (const qt of queryTokens) {
      const freq = tf.get(qt) || 0;
      if (freq > 0) {
        const docFreq = df.get(qt) || 0;
        const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
        const num = freq * (k1 + 1);
        const denom = freq + k1 * (1 - b + b * (docLen / Math.max(1, avgDocLen)));
        bm25 += idf * (num / denom);
      }
    }
    score += bm25 * 14;

    // Signal 4: Architecture Anchor
    const baseName = file.name.toLowerCase();
    const depth = file.path.split('/').length - 1;
    const isReadme = baseName === 'readme.md' || baseName === 'readme.txt';
    const isManifest =
      baseName === 'package.json' ||
      baseName === 'pyproject.toml' ||
      baseName === 'cargo.toml' ||
      baseName === 'go.mod' ||
      baseName === 'tsconfig.json' ||
      baseName === 'requirements.txt';
    const isEntrypoint =
      /^(app|index|main|server|cli|root)\.(ts|tsx|js|jsx|py|go|rs|java|cpp|c)$/.test(baseName);

    if (isOverviewQuery) {
      if (isReadme) score += depth === 0 ? 75 : 30;
      if (isManifest) score += depth === 0 ? 60 : 25;
      if (isEntrypoint) score += depth <= 1 ? 50 : 20;
    } else {
      if (isReadme && depth === 0) score += 6;
      if (isManifest && depth === 0) score += 4;
    }

    baseScores.set(file.path, score);
  }

  // Signal 3: 1-Hop Dependency Boost (+35% of strong importer's score)
  const finalScores = new Map<string, number>(baseScores);
  for (const file of files) {
    const importerScore = baseScores.get(file.path) || 0;
    if (importerScore < 12) continue;
    for (const spec of file.imports || []) {
      const targetPath = resolveImportToBundlePath(file.path, spec, allFilePaths);
      if (targetPath && targetPath !== file.path) {
        const prev = finalScores.get(targetPath) || 0;
        const boost = importerScore * 0.35;
        finalScores.set(targetPath, prev + boost);
      }
    }
  }

  const rankedFiles = [...files].sort((a, b) => {
    const diff = (finalScores.get(b.path) || 0) - (finalScores.get(a.path) || 0);
    if (Math.abs(diff) > 0.001) return diff;
    return a.path.localeCompare(b.path);
  });

  // Pack selected files strictly within safeMax
  const sections: string[] = [headerBlock];
  let currentLength = headerBlock.length;
  const selectedFiles: string[] = [];
  let truncated = false;

  for (const file of rankedFiles) {
    const fileHeader = `### [FILE: ${file.path}] (${file.language} • ${file.lineCount} dòng)\n`;
    const remaining = safeMax - currentLength;
    if (remaining < fileHeader.length + 140) {
      truncated = true;
      break;
    }

    const bodyBudget = remaining - fileHeader.length - 4;
    let body = file.content;
    if (body.length > bodyBudget) {
      body = `${body.slice(0, Math.max(80, bodyBudget - 24)).trimEnd()}\n... [đã cắt bớt]`;
      truncated = true;
    }

    const block = `${fileHeader}${body}\n\n`;
    if (currentLength + block.length > safeMax) {
      truncated = true;
      break;
    }

    sections.push(block);
    currentLength += block.length;
    selectedFiles.push(file.path);
  }

  if (selectedFiles.length < files.length) {
    truncated = true;
  }

  let formattedText = sections.join('').trim();
  if (formattedText.length > safeMax) {
    formattedText = formattedText.slice(0, safeMax);
    truncated = true;
  }

  return {
    formattedText,
    selectedFiles,
    truncated,
    totalFilesInBundle: files.length,
  };
}

// ==================== COMPACT SUMMARY CARD (<= 1.5KB FOR CHAT_SESSIONS_V2) ====================

export function buildCompactRepoSummaryCard(
  bundle: ProjectContextBundle,
  selectedFiles?: string[]
): CompactRepoSummaryCard {
  const skippedSecretsCount = (bundle.skippedFiles || []).filter((s) =>
    s.includes('bảo mật')
  ).length;
  const treeLines = (bundle.treeSummary || '')
    .split('\n')
    .filter(Boolean)
    .slice(0, 25)
    .map((line) => line.slice(0, 68));
  const picked = (
    selectedFiles && selectedFiles.length > 0
      ? selectedFiles
      : bundle.files.map((f) => f.path)
  ).slice(0, 12);

  const card: CompactRepoSummaryCard = {
    id: bundle.id,
    sourceKind: bundle.sourceKind,
    name: bundle.name.slice(0, 80),
    ...(bundle.repoUrl ? { repoUrl: bundle.repoUrl.slice(0, 180) } : {}),
    ...(bundle.branch ? { branch: bundle.branch.slice(0, 48) } : {}),
    ...(bundle.primaryLanguage ? { primaryLanguage: bundle.primaryLanguage.slice(0, 32) } : {}),
    ...(typeof bundle.stars === 'number' && bundle.stars > 0 ? { stars: bundle.stars } : {}),
    totalFilesIndexed: bundle.totalFilesIndexed,
    loadedFilesCount: bundle.files.length,
    selectedFiles: picked,
    skippedSecretsCount,
    redactedSecretsCount: bundle.redactedSecretsCount || 0,
    treePreviewLines: treeLines,
  };

  // Hard cap <= 1500 bytes (NEVER stores raw code)
  while (JSON.stringify(card).length > 1480 && card.treePreviewLines.length > 4) {
    card.treePreviewLines.pop();
  }
  while (JSON.stringify(card).length > 1480 && card.selectedFiles.length > 3) {
    card.selectedFiles.pop();
  }

  return card;
}

// ==================== RAM-ONLY LRU SESSION REPO STORE ====================

const sessionRepoStore = new Map<string, ProjectContextBundle>();

export function setSessionRepoBundle(sessionId: string, bundle: ProjectContextBundle): void {
  const sid = String(sessionId || '').trim();
  if (!sid || !bundle) return;
  sessionRepoStore.delete(sid);
  if (sessionRepoStore.size >= MAX_RAM_REPO_SESSIONS) {
    const oldest = sessionRepoStore.keys().next().value;
    if (oldest !== undefined) {
      sessionRepoStore.delete(oldest);
    }
  }
  sessionRepoStore.set(sid, bundle);
}

export function getSessionRepoBundle(sessionId?: string): ProjectContextBundle | null {
  const sid = String(sessionId || '').trim();
  if (!sid) return null;
  const bundle = sessionRepoStore.get(sid);
  if (!bundle) return null;
  // Refresh LRU recency
  sessionRepoStore.delete(sid);
  sessionRepoStore.set(sid, bundle);
  return bundle;
}

export function clearSessionRepoBundle(sessionId?: string): void {
  if (!sessionId) {
    sessionRepoStore.clear();
    return;
  }
  sessionRepoStore.delete(String(sessionId).trim());
}

export function getSessionRepoStoreStats(): { sessions: number; totalFiles: number } {
  let totalFiles = 0;
  for (const b of sessionRepoStore.values()) {
    totalFiles += b.files.length;
  }
  return { sessions: sessionRepoStore.size, totalFiles };
}

// ==================== GITHUB PROXY HUB CLIENT ====================

export async function fetchGitHubRepoViaHub(
  rawUrl: string,
  query?: string,
  maxFiles = 10
): Promise<{ ok: boolean; bundle?: ProjectContextBundle; error?: string; via?: string }> {
  const parsed = parseGitHubUrlClient(rawUrl, true);
  if (!parsed) {
    return {
      ok: false,
      error: 'Đường dẫn GitHub không hợp lệ hoặc không phải mã nguồn repo công khai.',
    };
  }

  const params = new URLSearchParams();
  params.set('action', 'github');
  params.set('url', parsed.originalUrl);
  if (query && query.trim()) {
    params.set('q', query.trim().slice(0, 160));
  }
  params.set('maxFiles', String(Math.max(1, Math.min(14, maxFiles))));

  const res = await fetchHubEndpoint<GitHubProxySnapshotResponse>(
    `/api/proxy?${params.toString()}`,
    {
      method: 'GET',
      timeoutMs: 9000,
      ttlMs: GITHUB_L1_TTL_MS,
      namespace: 'url_reader',
    }
  );

  if (!res.ok || !res.data || !res.data.ok || !res.data.repo) {
    return {
      ok: false,
      error: res.data?.reason || res.error || 'Không thể tải kho lưu trữ GitHub qua Proxy Hub.',
    };
  }

  const payload = res.data;
  const repoMeta = payload.repo!;
  const skippedFiles: string[] = [];
  let redactedSecretsCount = 0;

  const files: RepoFileEntry[] = [];
  for (const f of payload.files || []) {
    if (isSensitiveSecretFile(f.path)) {
      skippedFiles.push(`${f.path} [bị chặn bảo mật]`);
      continue;
    }
    const scrubbed = scrubInlineSecrets(f.content || '');
    redactedSecretsCount += scrubbed.redactedCount;
    const lang = f.language || detectCodeLanguage(f.path);
    files.push({
      path: f.path,
      name: f.path.split('/').pop() || f.path,
      language: lang,
      sizeBytes: f.sizeBytes || scrubbed.sanitized.length,
      lineCount: scrubbed.sanitized ? scrubbed.sanitized.split('\n').length : 0,
      content: scrubbed.sanitized,
      truncated: Boolean(f.truncated),
      imports: extractFileImports(scrubbed.sanitized, lang),
    });
  }

  const allPaths = Array.isArray(payload.allPaths) && payload.allPaths.length > 0
    ? payload.allPaths.slice(0, 500)
    : files.map((f) => f.path);

  const bundle: ProjectContextBundle = {
    id: `gh_${repoMeta.owner}_${repoMeta.repo}_${Date.now()}`,
    sourceKind: 'github',
    name: `${repoMeta.owner}/${repoMeta.repo}`,
    repoUrl: repoMeta.url || parsed.canonicalUrl,
    owner: repoMeta.owner,
    repo: repoMeta.repo,
    branch: repoMeta.branch,
    description: repoMeta.description || '',
    primaryLanguage: repoMeta.primaryLanguage || 'Text',
    stars: repoMeta.stars || 0,
    totalFilesIndexed: repoMeta.totalIndexedFiles || allPaths.length,
    allPaths,
    treeSummary: payload.treeSummary || buildAsciiDirectoryTree(allPaths, 80),
    languageStats: payload.languageStats || {},
    files,
    skippedFiles,
    redactedSecretsCount,
    loadedAt: payload.fetchedAt || new Date().toISOString(),
  };

  return {
    ok: true,
    bundle,
    via: payload.via || 'github-tree-raw',
  };
}

export async function fetchSingleGitHubFileViaHub(params: {
  owner: string;
  repo: string;
  branch: string;
  path: string;
}): Promise<{ ok: boolean; entry?: RepoFileEntry; error?: string }> {
  if (isSensitiveSecretFile(params.path)) {
    return { ok: false, error: 'Tệp nhạy cảm bị chặn bởi tường lửa bảo mật.' };
  }
  const qs = new URLSearchParams({
    action: 'github_file',
    owner: params.owner,
    repo: params.repo,
    branch: params.branch,
    path: params.path,
  });

  const res = await fetchHubEndpoint<GitHubSingleFileProxyResponse>(
    `/api/proxy?${qs.toString()}`,
    {
      method: 'GET',
      timeoutMs: 6500,
      ttlMs: GITHUB_L1_TTL_MS,
      namespace: 'url_reader',
    }
  );

  if (!res.ok || !res.data || !res.data.ok || typeof res.data.content !== 'string') {
    return {
      ok: false,
      error: res.data?.reason || res.error || 'Không đọc được tệp raw từ GitHub.',
    };
  }

  const scrubbed = scrubInlineSecrets(res.data.content);
  const lang = res.data.language || detectCodeLanguage(params.path);
  return {
    ok: true,
    entry: {
      path: params.path,
      name: params.path.split('/').pop() || params.path,
      language: lang,
      sizeBytes: res.data.sizeBytes || scrubbed.sanitized.length,
      lineCount: scrubbed.sanitized ? scrubbed.sanitized.split('\n').length : 0,
      content: scrubbed.sanitized,
      truncated: Boolean(res.data.truncated),
      imports: extractFileImports(scrubbed.sanitized, lang),
    },
  };
}
