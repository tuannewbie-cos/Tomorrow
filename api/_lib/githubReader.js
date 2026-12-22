// api/_lib/githubReader.js — Tomorrow v4.38 (Day 42) GitHub Repo Context Reader
// Zero extra Vercel Serverless Function slots: mounted via /api/proxy?action=github & action=github_file
// Uses GitHub REST Tree API + raw.githubusercontent.com (0 REST quota for file bodies) with raw-fallback on 403/429.

import { isPrivateOrLocalHost } from './security.js';
import { safeUpstreamFetch } from './fetcher.js';

const OWNER_REPO_REGEX = /^[A-Za-z0-9._-]{1,100}$/;
const BRANCH_REGEX = /^[A-Za-z0-9._/-]{1,120}$/;

const NON_SOURCE_REPO_SEGMENTS = new Set([
  'issues',
  'pull',
  'pulls',
  'discussions',
  'releases',
  'actions',
  'wiki',
  'commits',
  'compare',
  'projects',
  'security',
  'pulse',
  'graphs',
  'network',
  'stargazers',
  'watchers',
  'settings',
  'milestones',
  'labels',
  'sponsors',
  'packages',
  'deployments',
  'tags',
  'archive',
]);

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

const IGNORED_EXACT_FILENAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'cargo.lock',
  'poetry.lock',
  '.env',
  'id_rsa',
  'id_ed25519',
  'credentials.json',
  'secrets.json',
  'secrets.yaml',
  'secrets.yml',
  'training_results.json',
  '.ds_store',
]);

const IGNORED_EXTENSIONS = new Set([
  '.map',
  '.pem',
  '.key',
  '.p12',
  '.pfx',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.7z',
  '.rar',
  '.wasm',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  '.eot',
  '.mp4',
  '.mov',
  '.avi',
  '.mp3',
  '.wav',
  '.ogg',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.class',
  '.pyc',
  '.o',
  '.a',
]);

const LANGUAGE_BY_EXT = {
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
  '.bash': 'Shell',
  '.zsh': 'Shell',
  '.ino': 'Arduino/C++',
  '.xml': 'XML',
  '.svg': 'SVG',
};

const RAW_FALLBACK_CANDIDATES = [
  'README.md',
  'package.json',
  'pyproject.toml',
  'requirements.txt',
  'Cargo.toml',
  'go.mod',
  'index.ts',
  'App.tsx',
  'main.py',
];

const MAX_INDEXED_PATHS = 500;
const MAX_TREE_LINES = 100;
const MAX_SINGLE_FILE_CHARS = 16000;
const MAX_TOTAL_PAYLOAD_CHARS = 120000;
const MAX_SINGLE_RAW_FILE_CHARS = 24000;
const DEFAULT_MAX_FILES = 10;
const HARD_MAX_FILES = 14;
const RAW_CONCURRENCY = 4;

export function detectLanguageFromPath(filePath) {
  const norm = String(filePath || '').trim();
  const base = norm.split('/').pop() || '';
  const lowerBase = base.toLowerCase();
  if (lowerBase === 'dockerfile') return 'Dockerfile';
  if (lowerBase === 'makefile') return 'Makefile';
  const dotIdx = lowerBase.lastIndexOf('.');
  if (dotIdx <= 0) return 'Text';
  const ext = lowerBase.slice(dotIdx);
  return LANGUAGE_BY_EXT[ext] || 'Text';
}

function hasPathTraversalOrControl(raw) {
  const str = String(raw || '');
  if (!str) return true;
  if (/[\x00-\x1F\x7F]/.test(str)) return true;
  if (str.includes('\\')) return true;
  if (/(^|\/)\.\.(\/|$)/.test(str) || str.includes('..')) return true;
  if (/%2e/i.test(str) || /%2f/i.test(str) || /%5c/i.test(str)) return true;
  return false;
}

export function isSensitiveRepoFileName(filePath) {
  const clean = String(filePath || '').replace(/\\/g, '/').trim();
  const base = (clean.split('/').pop() || '').toLowerCase();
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

/**
 * Validates that a relative repository file path is completely safe to fetch from raw.githubusercontent.com.
 */
export function isSafeRepoFilePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const trimmed = filePath.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\')) return false;
  if (hasPathTraversalOrControl(trimmed)) return false;

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return false;
  }
  if (decoded.startsWith('/') || hasPathTraversalOrControl(decoded)) return false;
  if (isSensitiveRepoFileName(decoded)) return false;

  const segments = decoded.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return false;
  return true;
}

/**
 * Determines whether a repo path should be skipped (heavy dirs, lock files, binaries, media, secrets).
 */
export function shouldIgnoreRepoPath(filePath, options = {}) {
  if (!filePath || typeof filePath !== 'string') return true;
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!normalized) return true;
  if (hasPathTraversalOrControl(normalized)) return true;

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) return true;

  // Check directory segments
  for (let i = 0; i < segments.length - 1; i += 1) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) {
      return true;
    }
  }

  const base = segments[segments.length - 1];
  const lowerBase = base.toLowerCase();

  if (IGNORED_DIRS.has(lowerBase)) return true;
  if (isSensitiveRepoFileName(normalized)) return true;
  if (IGNORED_EXACT_FILENAMES.has(lowerBase)) return true;
  if (lowerBase.endsWith('.min.js') || lowerBase.endsWith('.min.css')) return true;

  const dotIdx = lowerBase.lastIndexOf('.');
  if (dotIdx > 0) {
    const ext = lowerBase.slice(dotIdx);
    if (ext === '.svg') {
      const allowTargetSvg = Boolean(options.allowTargetSvg);
      const sizeBytes = typeof options.sizeBytes === 'number' ? options.sizeBytes : 0;
      if (allowTargetSvg && sizeBytes <= 15 * 1024) {
        return false;
      }
      return true;
    }
    if (IGNORED_EXTENSIONS.has(ext)) return true;
  }

  return false;
}

/**
 * Parses public GitHub repository URLs (root, /tree/<branch>[/<subPath>], /blob/<branch>/<filePath>)
 * and optional shorthand <owner>/<repo> ONLY when allowShorthand === true.
 * Rejects non-source pages (/issues, /pull, /discussions, /releases, /actions, /wiki, /commits, /compare),
 * private/local IPs, credentials, and path traversal payloads.
 */
export function parseGitHubRepoUrl(rawInput, allowShorthand = false) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let cleaned = rawInput.trim();
  if (!cleaned || cleaned.length > 1024) return null;
  if (/[\x00-\x1F\x7F]/.test(cleaned)) return null;
  if (cleaned.includes('\\') || /%2e/i.test(cleaned) || cleaned.includes('..')) return null;

  // Strip trailing punctuation when extracted from prose
  while (cleaned.length > 0 && /[),.\]"';:!?…]$/.test(cleaned) && !cleaned.endsWith('.git')) {
    cleaned = cleaned.slice(0, -1);
  }

  // Optional shorthand owner/repo (strictly only when allowShorthand === true)
  if (!/^https?:\/\//i.test(cleaned)) {
    if (!allowShorthand) return null;
    if (cleaned.includes('://') || cleaned.includes('@') || cleaned.startsWith('/')) return null;
    const parts = cleaned.replace(/\/+$/, '').split('/').filter(Boolean);
    if (parts.length !== 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    if (
      !OWNER_REPO_REGEX.test(owner) ||
      !OWNER_REPO_REGEX.test(repo) ||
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

  let urlObj;
  try {
    urlObj = new URL(cleaned);
  } catch {
    return null;
  }

  if (urlObj.protocol !== 'https:' && urlObj.protocol !== 'http:') return null;
  if (urlObj.username || urlObj.password) return null;

  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
  if (isPrivateOrLocalHost(host) || host !== 'github.com') return null;

  const rawPathname = urlObj.pathname || '';
  if (hasPathTraversalOrControl(rawPathname)) return null;

  let decodedPathname = rawPathname;
  try {
    decodedPathname = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  if (hasPathTraversalOrControl(decodedPathname)) return null;

  const segments = decodedPathname.split('/').filter(Boolean);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  if (
    !OWNER_REPO_REGEX.test(owner) ||
    !OWNER_REPO_REGEX.test(repo) ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..'
  ) {
    return null;
  }

  const canonicalUrl = `https://github.com/${owner}/${repo}`;

  // Root repo URL: https://github.com/<owner>/<repo>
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
  if (NON_SOURCE_REPO_SEGMENTS.has(third)) {
    return null;
  }

  if (third === 'tree') {
    if (segments.length < 4) return null;
    const branch = segments[3];
    if (!BRANCH_REGEX.test(branch)) return null;
    const subPath = segments.slice(4).join('/');
    if (subPath && hasPathTraversalOrControl(subPath)) return null;
    return {
      owner,
      repo,
      branch,
      mode: 'tree',
      subPath,
      targetFile: null,
      canonicalUrl,
      originalUrl: urlObj.toString(),
    };
  }

  if (third === 'blob') {
    if (segments.length < 5) return null;
    const branch = segments[3];
    if (!BRANCH_REGEX.test(branch)) return null;
    const targetFile = segments.slice(4).join('/');
    if (!isSafeRepoFilePath(targetFile)) return null;
    return {
      owner,
      repo,
      branch,
      mode: 'blob',
      subPath: '',
      targetFile,
      canonicalUrl,
      originalUrl: urlObj.toString(),
    };
  }

  // Reject any other unrecognized GitHub route (let Day 20 Deep URL reader handle it)
  return null;
}

function buildCompactAsciiTree(paths, maxLines = MAX_TREE_LINES) {
  if (!Array.isArray(paths) || paths.length === 0) return '(trống)';
  const root = {};

  for (const p of paths) {
    const parts = String(p).split('/').filter(Boolean);
    let node = root;
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (!node[part]) {
        node[part] = i === parts.length - 1 ? null : {};
      } else if (i < parts.length - 1 && node[part] === null) {
        node[part] = {};
      }
      if (node[part] !== null) {
        node = node[part];
      }
    }
  }

  const lines = [];
  let truncated = false;

  function render(node, prefix) {
    if (lines.length >= maxLines) {
      truncated = true;
      return;
    }
    const entries = Object.entries(node).sort(([aName, aVal], [bName, bVal]) => {
      const aIsDir = aVal !== null;
      const bIsDir = bVal !== null;
      if (aIsDir !== bIsDir) return aIsDir ? -1 : 1;
      return aName.localeCompare(bName);
    });

    for (let i = 0; i < entries.length; i += 1) {
      if (lines.length >= maxLines) {
        truncated = true;
        return;
      }
      const [name, child] = entries[i];
      const isLast = i === entries.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const isDir = child !== null;
      lines.push(`${prefix}${connector}${name}${isDir ? '/' : ''}`);
      if (isDir) {
        render(child, `${prefix}${isLast ? '    ' : '│   '}`);
      }
    }
  }

  render(root, '');
  if (truncated) {
    lines.push(`... (+${Math.max(1, paths.length - lines.length)} mục khác)`);
  }
  return lines.join('\n');
}

function tokenizeSimple(text) {
  return String(text || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9_\u00c0-\u024f\u1e00-\u1eff]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function scoreRepoFileForFetch(filePath, targetFile, queryTokens) {
  const lower = filePath.toLowerCase();
  const base = lower.split('/').pop() || lower;
  const depth = filePath.split('/').length - 1;
  let score = 0;

  if (targetFile && lower === targetFile.toLowerCase()) {
    return 10000;
  }

  // README & manifests
  if (base === 'readme.md' || base === 'readme.rst' || base === 'readme.txt') {
    score += depth === 0 ? 140 : 60;
  }
  if (
    base === 'package.json' ||
    base === 'tsconfig.json' ||
    base === 'pyproject.toml' ||
    base === 'requirements.txt' ||
    base === 'cargo.toml' ||
    base === 'go.mod' ||
    base === 'cmakelists.txt'
  ) {
    score += depth === 0 ? 115 : 55;
  }

  // Entrypoints
  if (
    /^(app|index|main|server|cli|lib|root)\.(ts|tsx|js|jsx|py|go|rs|java|cpp|c)$/.test(base)
  ) {
    score += depth <= 1 ? 85 : 40;
  }

  // Prefer source folders over tests/docs
  if (lower.startsWith('src/') || lower.startsWith('app/') || lower.startsWith('lib/') || lower.startsWith('services/') || lower.startsWith('api/')) {
    score += 20;
  }
  if (lower.includes('test') || lower.includes('spec') || lower.includes('__tests__')) {
    score -= 15;
  }

  // Query keyword matching
  if (queryTokens.length > 0) {
    const pathTokens = new Set(tokenizeSimple(filePath));
    for (const qt of queryTokens) {
      if (lower.includes(qt)) score += 45;
      if (pathTokens.has(qt)) score += 35;
    }
  }

  // Slight preference for shallower files
  score -= depth * 4;
  return score;
}

function buildGitHubHeaders(accept = 'application/vnd.github+json') {
  const headers = {
    Accept: accept,
    'User-Agent': 'Tomorrow-JARVIS-Reader',
  };
  const token = typeof process !== 'undefined' && process.env ? process.env.GITHUB_TOKEN : '';
  if (token && typeof token === 'string' && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

function encodeRawPath(filePath) {
  return String(filePath)
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const runners = [];
  const count = Math.min(limit, items.length);
  for (let i = 0; i < count; i += 1) {
    runners.push(next());
  }
  await Promise.all(runners);
  return results;
}

/**
 * Fetches a single file from raw.githubusercontent.com with strict path safety and <= 24000 char cap.
 */
export async function fetchSingleGitHubRawFile({ owner, repo, branch, path: filePath, timeoutMs = 4000 }) {
  const cleanOwner = String(owner || '').trim();
  const cleanRepo = String(repo || '').trim().replace(/\.git$/i, '');
  const cleanBranch = String(branch || '').trim();
  const cleanPath = String(filePath || '').trim().replace(/^\/+/, '');

  if (
    !OWNER_REPO_REGEX.test(cleanOwner) ||
    !OWNER_REPO_REGEX.test(cleanRepo) ||
    !BRANCH_REGEX.test(cleanBranch) ||
    !isSafeRepoFilePath(cleanPath)
  ) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_GITHUB_FILE_PARAMS',
      reason: 'Invalid owner, repo, branch, or unsafe file path',
    };
  }

  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}/${encodeURIComponent(cleanBranch)}/${encodeRawPath(cleanPath)}`;

  try {
    const res = await safeUpstreamFetch(rawUrl, {
      timeoutMs: Math.min(Math.max(timeoutMs, 1000), 6000),
      maxBytes: 400000,
      retries: 0,
      headers: {
        Accept: 'text/plain, */*;q=0.8',
        'User-Agent': 'Tomorrow-JARVIS-Reader',
      },
    });

    if (!res.ok) {
      return {
        ok: false,
        status: res.status || 404,
        error: 'RAW_FILE_NOT_FOUND',
        reason: `GitHub raw returned HTTP ${res.status}`,
      };
    }

    const fullText = String(res.text || '');
    const truncated = fullText.length > MAX_SINGLE_RAW_FILE_CHARS;
    const content = truncated ? fullText.slice(0, MAX_SINGLE_RAW_FILE_CHARS) : fullText;
    const lineCount = content ? content.split('\n').length : 0;

    return {
      ok: true,
      owner: cleanOwner,
      repo: cleanRepo,
      branch: cleanBranch,
      path: cleanPath,
      language: detectLanguageFromPath(cleanPath),
      sizeBytes: res.byteLength || Buffer.byteLength(fullText, 'utf8'),
      lineCount,
      content,
      truncated,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: 'RAW_FETCH_FAILED',
      reason: err?.message || 'Failed to fetch raw GitHub file',
    };
  }
}

async function fetchRawFallbackSnapshot(parsed, deadlineMs, maxFiles) {
  const branchesToTry = parsed.branch ? [parsed.branch] : ['main', 'master'];
  const candidatePaths = [];
  if (parsed.targetFile && isSafeRepoFilePath(parsed.targetFile)) {
    candidatePaths.push(parsed.targetFile);
  }
  for (const c of RAW_FALLBACK_CANDIDATES) {
    if (!candidatePaths.includes(c)) candidatePaths.push(c);
  }

  for (const candidateBranch of branchesToTry) {
    if (Date.now() >= deadlineMs - 400) break;
    const loadedFiles = [];
    let totalChars = 0;

    const results = await runWithConcurrency(
      candidatePaths.slice(0, maxFiles),
      RAW_CONCURRENCY,
      async (filePath) => {
        const remaining = deadlineMs - Date.now();
        if (remaining < 400) return null;
        const rawRes = await fetchSingleGitHubRawFile({
          owner: parsed.owner,
          repo: parsed.repo,
          branch: candidateBranch,
          path: filePath,
          timeoutMs: Math.min(remaining, 2500),
        });
        if (!rawRes.ok) return null;
        return rawRes;
      }
    );

    for (const item of results) {
      if (!item || !item.ok) continue;
      if (totalChars >= MAX_TOTAL_PAYLOAD_CHARS) break;
      const budget = Math.min(MAX_SINGLE_FILE_CHARS, MAX_TOTAL_PAYLOAD_CHARS - totalChars);
      const clipped = item.content.length > budget ? item.content.slice(0, budget) : item.content;
      const truncated = item.truncated || item.content.length > budget;
      totalChars += clipped.length;
      loadedFiles.push({
        path: item.path,
        language: item.language,
        sizeBytes: item.sizeBytes,
        lineCount: clipped ? clipped.split('\n').length : 0,
        content: clipped,
        truncated,
      });
    }

    if (loadedFiles.length > 0) {
      const allPaths = loadedFiles.map((f) => f.path);
      const languageStats = {};
      for (const f of loadedFiles) {
        languageStats[f.language] = (languageStats[f.language] || 0) + 1;
      }
      const primaryLanguage =
        Object.entries(languageStats).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Text';

      return {
        ok: true,
        repo: {
          owner: parsed.owner,
          repo: parsed.repo,
          branch: candidateBranch,
          url: parsed.canonicalUrl,
          description: '',
          primaryLanguage,
          stars: 0,
          topics: [],
          totalIndexedFiles: allPaths.length,
          truncatedTree: false,
        },
        allPaths,
        treeSummary: buildCompactAsciiTree(allPaths, MAX_TREE_LINES),
        languageStats,
        files: loadedFiles,
        skippedCount: 0,
        via: 'raw-fallback',
        fetchedAt: new Date().toISOString(),
      };
    }
  }

  return null;
}

/**
 * Fetches GitHub repo metadata, recursive tree (up to 500 clean files), and top-scored source files
 * from raw.githubusercontent.com within a strict 7000ms budget.
 */
export async function fetchGitHubRepoSnapshot(rawUrl, options = {}) {
  const allowShorthand = Boolean(options.allowShorthand);
  const parsed = parseGitHubRepoUrl(rawUrl, allowShorthand);
  if (!parsed) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_GITHUB_REPO_URL',
      reason: 'URL is not a valid public GitHub repository, tree, or blob path',
    };
  }

  const maxFiles = Math.max(
    1,
    Math.min(
      HARD_MAX_FILES,
      typeof options.maxFiles === 'number' && Number.isFinite(options.maxFiles)
        ? Math.floor(options.maxFiles)
        : DEFAULT_MAX_FILES
    )
  );
  const totalBudgetMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 1000
      ? Math.min(options.timeoutMs, 7000)
      : 7000;
  const deadlineMs = Date.now() + totalBudgetMs;
  const queryTokens = tokenizeSimple(options.query || '');

  // Step 1: Repo Metadata
  const metaUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
  let meta = null;
  let rateLimited = false;

  try {
    const metaRes = await safeUpstreamFetch(metaUrl, {
      timeoutMs: Math.min(3000, Math.max(1000, deadlineMs - Date.now())),
      maxBytes: 500000,
      retries: 0,
      headers: buildGitHubHeaders(),
    });

    if (metaRes.ok) {
      meta = metaRes.json();
    } else if (metaRes.status === 403 || metaRes.status === 429) {
      rateLimited = true;
    } else if (metaRes.status === 404) {
      return {
        ok: false,
        status: 404,
        error: 'REPO_NOT_FOUND',
        reason: `GitHub repository ${parsed.owner}/${parsed.repo} not found or is private`,
      };
    }
  } catch {
    rateLimited = true;
  }

  const resolvedBranch = parsed.branch || meta?.default_branch || 'main';

  // Step 2: Recursive Git Tree
  let treeItems = null;
  let truncatedTree = false;

  if (!rateLimited && Date.now() < deadlineMs - 1000) {
    const treeUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/git/trees/${encodeURIComponent(resolvedBranch)}?recursive=1`;
    try {
      const treeRes = await safeUpstreamFetch(treeUrl, {
        timeoutMs: Math.min(3500, Math.max(1000, deadlineMs - Date.now())),
        maxBytes: 2500000,
        retries: 0,
        headers: buildGitHubHeaders(),
      });

      if (treeRes.ok) {
        const treeJson = treeRes.json();
        if (Array.isArray(treeJson?.tree)) {
          treeItems = treeJson.tree;
          truncatedTree = Boolean(treeJson.truncated);
        }
      } else if (treeRes.status === 403 || treeRes.status === 429) {
        rateLimited = true;
      }
    } catch {
      rateLimited = true;
    }
  }

  // Fallback when GitHub REST API hits 403/429 rate-limit or tree unavailable
  if (rateLimited || !Array.isArray(treeItems)) {
    const rawFallback = await fetchRawFallbackSnapshot(
      { ...parsed, branch: parsed.branch || meta?.default_branch || null },
      deadlineMs,
      maxFiles
    );
    if (rawFallback) {
      if (meta) {
        rawFallback.repo.description = typeof meta.description === 'string' ? meta.description : '';
        rawFallback.repo.stars = typeof meta.stargazers_count === 'number' ? meta.stargazers_count : 0;
        rawFallback.repo.primaryLanguage = meta.language || rawFallback.repo.primaryLanguage;
        rawFallback.repo.topics = Array.isArray(meta.topics) ? meta.topics.slice(0, 8) : [];
      }
      return rawFallback;
    }

    return {
      ok: false,
      status: rateLimited ? 429 : 502,
      error: rateLimited ? 'GITHUB_RATE_LIMITED' : 'GITHUB_TREE_UNAVAILABLE',
      reason: 'Unable to read GitHub repository tree or raw fallback files',
    };
  }

  // Filter tree items cleanly
  const subPathPrefix = parsed.mode === 'tree' && parsed.subPath ? `${parsed.subPath.replace(/\/+$/, '')}/` : '';
  const cleanEntries = [];
  let skippedCount = 0;

  for (const item of treeItems) {
    if (!item || item.type !== 'blob' || typeof item.path !== 'string') continue;
    const p = item.path.replace(/^\/+/, '');
    if (subPathPrefix && !p.startsWith(subPathPrefix)) continue;

    const isTargetSvg = Boolean(parsed.targetFile && p === parsed.targetFile && p.toLowerCase().endsWith('.svg'));
    if (shouldIgnoreRepoPath(p, { allowTargetSvg: isTargetSvg, sizeBytes: item.size || 0 })) {
      skippedCount += 1;
      continue;
    }
    if (!isSafeRepoFilePath(p)) {
      skippedCount += 1;
      continue;
    }
    cleanEntries.push({
      path: p,
      size: typeof item.size === 'number' ? item.size : 0,
    });
    if (cleanEntries.length >= MAX_INDEXED_PATHS) {
      truncatedTree = true;
      break;
    }
  }

  // Ensure targetFile is present even if tree was truncated
  if (parsed.targetFile && !cleanEntries.some((e) => e.path === parsed.targetFile)) {
    cleanEntries.unshift({ path: parsed.targetFile, size: 0 });
  }

  const allPaths = cleanEntries.map((e) => e.path);
  const languageStats = {};
  for (const p of allPaths) {
    const lang = detectLanguageFromPath(p);
    languageStats[lang] = (languageStats[lang] || 0) + 1;
  }

  const treeSummary = buildCompactAsciiTree(allPaths, MAX_TREE_LINES);

  // Step 3: Score & fetch top N files from raw.githubusercontent.com (0 REST API quota)
  const ranked = cleanEntries
    .map((entry) => ({
      ...entry,
      score: scoreRepoFileForFetch(entry.path, parsed.targetFile, queryTokens),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxFiles);

  const fetchedRaw = await runWithConcurrency(ranked, RAW_CONCURRENCY, async (entry) => {
    const remaining = deadlineMs - Date.now();
    if (remaining < 350) return null;
    const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/${encodeURIComponent(resolvedBranch)}/${encodeRawPath(entry.path)}`;
    try {
      const res = await safeUpstreamFetch(rawUrl, {
        timeoutMs: Math.min(remaining, 3200),
        maxBytes: 350000,
        retries: 0,
        headers: {
          Accept: 'text/plain, */*;q=0.8',
          'User-Agent': 'Tomorrow-JARVIS-Reader',
        },
      });
      if (!res.ok) return null;
      return {
        path: entry.path,
        text: String(res.text || ''),
        byteLength: res.byteLength || entry.size || 0,
      };
    } catch {
      return null;
    }
  });

  const files = [];
  let totalPayloadChars = 0;

  for (const item of fetchedRaw) {
    if (!item) continue;
    if (totalPayloadChars >= MAX_TOTAL_PAYLOAD_CHARS) break;
    const allowed = Math.min(MAX_SINGLE_FILE_CHARS, MAX_TOTAL_PAYLOAD_CHARS - totalPayloadChars);
    if (allowed <= 0) break;
    const truncated = item.text.length > allowed;
    const content = truncated ? item.text.slice(0, allowed) : item.text;
    totalPayloadChars += content.length;

    files.push({
      path: item.path,
      language: detectLanguageFromPath(item.path),
      sizeBytes: item.byteLength || Buffer.byteLength(item.text, 'utf8'),
      lineCount: content ? content.split('\n').length : 0,
      content,
      truncated,
    });
  }

  const primaryLanguage =
    (typeof meta?.language === 'string' && meta.language) ||
    Object.entries(languageStats).sort((a, b) => b[1] - a[1])[0]?.[0] ||
    'Text';

  return {
    ok: true,
    repo: {
      owner: parsed.owner,
      repo: parsed.repo,
      branch: resolvedBranch,
      url: parsed.canonicalUrl,
      description: typeof meta?.description === 'string' ? meta.description.slice(0, 300) : '',
      primaryLanguage,
      stars: typeof meta?.stargazers_count === 'number' ? meta.stargazers_count : 0,
      topics: Array.isArray(meta?.topics) ? meta.topics.slice(0, 8) : [],
      totalIndexedFiles: allPaths.length,
      truncatedTree,
    },
    allPaths,
    treeSummary,
    languageStats,
    files,
    skippedCount,
    via: 'github-tree-raw',
    fetchedAt: new Date().toISOString(),
  };
}
