import type { SymbolKind, Tombstone } from './types';

// ─── Shared diff-parsing utilities (used by localGitMiner, /api/mine, and gitMiner) ──────────

/**
 * Parses a raw `git show --unified=0` or `git log -p --unified=0` output into
 * an array of `DiffFileInput` objects ready for `analyzeCommitDiff`.
 * Extracted here so the identical implementation is not duplicated across
 * `localGitMiner.ts`, `mcp-server/index.ts`, and `src/app/api/mine/route.ts`.
 */
export function parseUnifiedGitDiff(rawDiff: string): DiffFileInput[] {
  const files: DiffFileInput[] = [];
  const chunks = rawDiff.split(/^diff --git /m).slice(1);

  for (const chunk of chunks) {
    const lines = chunk.split(/\r?\n/);
    const header = lines[0] ?? '';
    const pathMatch = header.match(/^a\/(.+?)\s+b\/(.+)$/);
    if (!pathMatch) continue;

    const oldPath = pathMatch[1];
    const newPath = pathMatch[2];

    let status: DiffFileInput['status'] = 'modified';
    if (chunk.includes('\ndeleted file mode ') || chunk.includes('\n+++ /dev/null')) {
      status = 'removed';
    } else if (chunk.includes('\nnew file mode ') || chunk.includes('\n--- /dev/null')) {
      status = 'added';
    } else if (chunk.includes('\nrename from ')) {
      status = 'renamed';
    }

    const hunkIdx = chunk.indexOf('\n@@ ');
    const patch = hunkIdx >= 0 ? chunk.slice(hunkIdx + 1) : '';
    let deletions = 0;
    let additions = 0;
    for (const line of patch.split(/\r?\n/)) {
      if (line.startsWith('-') && !line.startsWith('---')) deletions++;
      else if (line.startsWith('+') && !line.startsWith('+++')) additions++;
    }

    files.push({
      filename: status === 'removed' ? oldPath : newPath,
      previousFilename: oldPath !== newPath ? oldPath : undefined,
      status,
      deletions,
      additions,
      patch,
    });
  }

  return files;
}

/**
 * Tags the highest-LOC tombstone per deleted directory as `isDeletedDirectory = true`
 * so the layout engine renders it as a Mausoleum regardless of individual LOC.
 * Called after `analyzeCommitDiff` whenever 3+ files sharing a directory prefix are removed
 * in the same commit.
 */
export function tagDeletedDirectoryLeaders(
  files: DiffFileInput[],
  extracted: Tombstone[],
): void {
  const removedPaths = files.filter((f) => f.status === 'removed').map((f) => f.filename);
  if (removedPaths.length < 3) return;

  const dirCounts = new Map<string, number>();
  for (const p of removedPaths) {
    const parts = p.split('/');
    if (parts.length >= 2) {
      const dir = parts.slice(0, -1).join('/');
      dirCounts.set(dir, (dirCounts.get(dir) ?? 0) + 1);
    }
  }

  const deletedDirPrefixes: string[] = [];
  for (const [dir, count] of dirCounts) {
    if (count >= 3) deletedDirPrefixes.push(dir);
  }
  if (deletedDirPrefixes.length === 0) return;

  const dirLeader = new Map<string, Tombstone>();
  for (const t of extracted) {
    const tDir = t.filePath.split('/').slice(0, -1).join('/');
    for (const prefix of deletedDirPrefixes) {
      if (tDir === prefix || tDir.startsWith(prefix + '/')) {
        const existing = dirLeader.get(prefix);
        if (!existing || t.linesDeleted > existing.linesDeleted) {
          dirLeader.set(prefix, t);
        }
      }
    }
  }
  for (const leader of dirLeader.values()) {
    (leader as Tombstone & { isDeletedDirectory: boolean }).isDeletedDirectory = true;
  }
}

export interface DiffFileInput {
  filename: string;
  previousFilename?: string;
  status: 'added' | 'removed' | 'modified' | 'renamed';
  deletions: number;
  additions: number;
  patch?: string;
}

export interface CommitDiffInput {
  commitSha: string;
  parentSha?: string;
  commitUrl?: string;
  author: string;
  authorHandle?: string;
  date: string;
  message: string;
  files: DiffFileInput[];
}

export interface ExtractedSymbol {
  name: string;
  kind: SymbolKind;
  code: string;
  linesDeleted: number;
  complexityScore: number;
  formerImports: string[];
}

const CODE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.mts',
  '.cts',
]);

/**
 * Deterministic FNV-1a 32-bit hash for stable tombstone IDs.
 */
export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function detectLanguage(filePath: string): Tombstone['language'] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.ts') || lower.endsWith('.tsx') || lower.endsWith('.mts') || lower.endsWith('.cts')) {
    return 'typescript';
  }
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) {
    return 'javascript';
  }
  if (lower.endsWith('.css') || lower.endsWith('.scss')) {
    return 'css';
  }
  if (lower.endsWith('.json')) {
    return 'json';
  }
  return 'other';
}

export function extractDirectory(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/');
  if (parts.length <= 1) return 'root';
  if (parts.length >= 3) {
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0];
}

/**
 * Normalizes source code into identifier/keyword tokens for similarity comparison
 * so renamed files or moved functions aren't falsely reported as deleted dead code.
 */
export function tokenizeForSimilarity(code: string): string[] {
  const withoutComments = code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ');
  const tokens = withoutComments.match(/[A-Za-z_$][A-Za-z0-9_$]*|\d+|[{}()[\];,.=<>!+-/*&|?:]+/g);
  return tokens ?? [];
}

/**
 * Computes multiset Jaccard similarity (0..1) between two code snippets.
 */
export function computeCodeSimilarity(a: string, b: string): number {
  const tokensA = tokenizeForSimilarity(a);
  const tokensB = tokenizeForSimilarity(b);
  if (tokensA.length === 0 && tokensB.length === 0) return 1;
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const countsA = new Map<string, number>();
  for (const t of tokensA) {
    countsA.set(t, (countsA.get(t) ?? 0) + 1);
  }
  const countsB = new Map<string, number>();
  for (const t of tokensB) {
    countsB.set(t, (countsB.get(t) ?? 0) + 1);
  }

  let intersection = 0;
  let union = 0;
  const allKeys = new Set([...countsA.keys(), ...countsB.keys()]);
  for (const key of allKeys) {
    const ca = countsA.get(key) ?? 0;
    const cb = countsB.get(key) ?? 0;
    intersection += Math.min(ca, cb);
    union += Math.max(ca, cb);
  }
  return union === 0 ? 0 : intersection / union;
}

/**
 * Computes cyclomatic complexity estimate (>= 1) for a TS/JS code block.
 */
export function computeComplexityScore(code: string): number {
  const stripped = code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');

  const branchRegex =
    /\b(?:if|else\s+if|for|while|switch|case|catch)\b|&&|\|\||\?\?|\?(?!\.)/g;
  const matches = stripped.match(branchRegex);
  return 1 + (matches ? matches.length : 0);
}

/**
 * Extracts import module specifiers from source text.
 */
export function extractImports(code: string): string[] {
  const imports = new Set<string>();
  const esmRegex = /import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const cjsRegex = /require\(\s*['"]([^'"]+)['"]\s*\)/g;

  let match: RegExpExecArray | null;
  while ((match = esmRegex.exec(code)) !== null) {
    imports.add(match[1]);
  }
  while ((match = cjsRegex.exec(code)) !== null) {
    imports.add(match[1]);
  }
  return Array.from(imports);
}

/**
 * Extracts a GitHub issue/PR reference string from a commit message, e.g. "#4412" or "closes #71204".
 * Returns a display string like "#4412 (referenced in commit)" or undefined if none found.
 */
export function extractReferencedIssue(commitMessage: string): string | undefined {
  const match = commitMessage.match(/#(\d{3,6})/);
  if (!match) return undefined;
  return `#${match[1]} (referenced in commit)`;
}

/**
 * Splits a unified diff patch into deleted lines (`-` excluding `---`) and added lines (`+` excluding `+++`).
 */
export function splitPatchLines(patch: string): { deletedLines: string[]; addedLines: string[] } {
  const deletedLines: string[] = [];
  const addedLines: string[] = [];

  for (const rawLine of patch.split(/\r?\n/)) {
    if (rawLine.startsWith('---') || rawLine.startsWith('+++') || rawLine.startsWith('@@')) {
      continue;
    }
    if (rawLine.startsWith('-')) {
      deletedLines.push(rawLine.slice(1));
    } else if (rawLine.startsWith('+')) {
      addedLines.push(rawLine.slice(1));
    }
  }
  return { deletedLines, addedLines };
}

function inferSymbolKind(name: string, keyword: string, body: string): SymbolKind {
  if (keyword === 'class') return 'class';
  if (keyword === 'interface') return 'interface';
  if (keyword === 'type') return 'type';
  if (/^use[A-Z]/.test(name)) return 'hook';
  if (/^[A-Z]/.test(name) && (/<[A-Za-z][^>]*>/.test(body) || /React\.|JSX\.Element|createElement/.test(body))) {
    return 'component';
  }
  return 'function';
}

/**
 * Brace-balanced structural AST extractor for TS/JS deleted source lines.
 * Extracts top-level functions, arrow functions, classes, hooks, React components, interfaces, and types.
 */
export function extractDeletedSymbols(deletedCode: string, filename: string): ExtractedSymbol[] {
  const lines = deletedCode.split(/\r?\n/);
  const formerImports = extractImports(deletedCode);
  const symbols: ExtractedSymbol[] = [];

  const declarationPatterns: Array<{ regex: RegExp; keyword: string }> = [
    {
      regex: /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*[<(]/,
      keyword: 'function',
    },
    {
      regex: /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/,
      keyword: 'class',
    },
    {
      regex: /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*(?::[^=]+)?=>/,
      keyword: 'function',
    },
    {
      regex: /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s+)?function\b/,
      keyword: 'function',
    },
    {
      regex: /^\s*(?:export\s+)?interface\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/,
      keyword: 'interface',
    },
    {
      regex: /^\s*(?:export\s+)?type\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:<[^>]+>)?\s*=/,
      keyword: 'type',
    },
  ];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let matchedName: string | null = null;
    let matchedKeyword = 'function';

    for (const pattern of declarationPatterns) {
      const m = line.match(pattern.regex);
      if (m) {
        matchedName = m[1];
        matchedKeyword = pattern.keyword;
        break;
      }
    }

    if (!matchedName) {
      i++;
      continue;
    }

    // Collect balanced brace block starting from line i
    const blockLines: string[] = [];
    let braceDepth = 0;
    let sawOpeningBrace = false;
    let j = i;

    while (j < lines.length) {
      const current = lines[j];
      blockLines.push(current);

      // Count braces outside string literals and comments
      const sanitized = current
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/, '')
        .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '');

      for (const ch of sanitized) {
        if (ch === '{') {
          braceDepth++;
          sawOpeningBrace = true;
        } else if (ch === '}') {
          braceDepth--;
        }
      }

      if (sawOpeningBrace && braceDepth <= 0) {
        j++;
        break;
      }

      // Single-line type alias or expression arrow function without braces
      if (!sawOpeningBrace && (matchedKeyword === 'type' || sanitized.trim().endsWith(';'))) {
        if (j > i || sanitized.includes(';')) {
          j++;
          break;
        }
      }

      // Safety cap for truncated diff hunks
      if (j - i >= 260) {
        j++;
        break;
      }
      j++;
    }

    const code = blockLines.join('\n').trim();
    const nonEmptyCount = blockLines.filter((l) => l.trim().length > 0).length;
    if (nonEmptyCount >= 2 || (matchedKeyword !== 'type' && code.length > 20)) {
      symbols.push({
        name: matchedName,
        kind: inferSymbolKind(matchedName, matchedKeyword, code),
        code,
        linesDeleted: Math.max(1, blockLines.length),
        complexityScore: computeComplexityScore(code),
        formerImports,
      });
    }

    i = Math.max(i + 1, j);
  }

  // Fallback for entire deleted file with no matched named declarations
  if (symbols.length === 0) {
    const trimmed = deletedCode.trim();
    const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
    if (trimmed.length > 0 && nonEmptyLines.length > 0) {
      const baseName = filename.split('/').pop()?.replace(/\.[^.]+$/, '') ?? filename;
      symbols.push({
        name: baseName,
        kind: 'module',
        code: trimmed,
        linesDeleted: Math.max(1, nonEmptyLines.length),
        complexityScore: computeComplexityScore(trimmed),
        formerImports,
      });
    }
  }

  return symbols;
}

function isCodeFile(filename: string): boolean {
  const lower = filename.toLowerCase();
  for (const ext of CODE_EXTENSIONS) {
    if (lower.endsWith(ext)) return true;
  }
  return false;
}

/**
 * Analyzes a commit's file diffs to extract genuine dead-code tombstones while
 * filtering out pure file renames and intra-commit code moves.
 */
export function analyzeCommitDiff(commit: CommitDiffInput): Tombstone[] {
  const tombstones: Tombstone[] = [];

  // Collect all added code blocks across the commit for move/rename cross-checking
  const commitAddedBlocks: string[] = [];
  for (const file of commit.files) {
    if (!file.patch) continue;
    const { addedLines } = splitPatchLines(file.patch);
    if (addedLines.length > 0) {
      commitAddedBlocks.push(addedLines.join('\n'));
    }
  }
  const combinedAddedCode = commitAddedBlocks.join('\n');

  for (const file of commit.files) {
    // AST-02: Pure file renames are never dead code
    if (file.status === 'renamed') {
      continue;
    }

    // Only inspect removed files or modified files with meaningful deletions
    if (file.status !== 'removed' && file.deletions < 5) {
      continue;
    }

    if (!isCodeFile(file.filename) && file.status !== 'removed') {
      continue;
    }

    if (!file.patch) {
      if (file.status === 'removed' && file.deletions > 0) {
        const baseName = file.filename.split('/').pop()?.replace(/\.[^.]+$/, '') ?? file.filename;
        const id = `tomb-${fnv1aHash(`${commit.commitSha}:${file.filename}:${baseName}`)}`;
        tombstones.push({
          id,
          symbolName: baseName,
          symbolKind: 'module',
          filePath: file.filename,
          directory: extractDirectory(file.filename),
          commitSha: commit.commitSha,
          parentSha: commit.parentSha,
          commitUrl: commit.commitUrl,
          author: commit.author,
          authorHandle: commit.authorHandle,
          deletedAt: commit.date,
          causeOfDeath: commit.message,
          linesDeleted: Math.max(1, file.deletions),
          complexityScore: 1,
          code: `// File deleted in ${commit.commitSha.slice(0, 7)} (${file.deletions} lines buried)\n// Full patch truncated by remote host`,
          formerImports: [],
          language: detectLanguage(file.filename),
          referencedRecently: /revert|deprecat|legacy|issue|#|fix/i.test(commit.message),
          referencedIssue: extractReferencedIssue(commit.message),
        });
      }
      continue;
    }

    const { deletedLines } = splitPatchLines(file.patch);
    if (deletedLines.length === 0) continue;

    const deletedCode = deletedLines.join('\n');

    // AST-02: Check if the entire deleted file was moved to another file in this same commit
    const isFileMove = commitAddedBlocks.some(
      (addedBlock) => computeCodeSimilarity(deletedCode, addedBlock) >= 0.85,
    );
    if (isFileMove) {
      continue;
    }

    const extracted = extractDeletedSymbols(deletedCode, file.filename);
    const seenNames = new Set<string>();

    for (const sym of extracted) {
      // AST-02: Filter out individual symbols moved elsewhere in the same commit
      if (
        combinedAddedCode.length > 0 &&
        computeCodeSimilarity(sym.code, combinedAddedCode) >= 0.85
      ) {
        continue;
      }

      // Deduplicate identical symbol names within the same file/commit
      let uniqueName = sym.name;
      if (seenNames.has(uniqueName)) {
        continue;
      }
      seenNames.add(uniqueName);

      const id = `tomb-${fnv1aHash(`${commit.commitSha}:${file.filename}:${uniqueName}`)}`;
      const linesDeleted = Math.max(1, sym.linesDeleted);

      tombstones.push({
        id,
        symbolName: uniqueName,
        symbolKind: sym.kind,
        filePath: file.filename,
        directory: extractDirectory(file.filename),
        commitSha: commit.commitSha,
        parentSha: commit.parentSha,
        commitUrl: commit.commitUrl,
        author: commit.author,
        authorHandle: commit.authorHandle,
        deletedAt: commit.date,
        causeOfDeath: commit.message,
        linesDeleted,
        complexityScore: Math.max(1, sym.complexityScore),
        code: sym.code,
        formerImports: sym.formerImports,
        language: detectLanguage(file.filename),
        referencedRecently: /revert|deprecat|legacy|todo|fixme|#\d+/i.test(commit.message),
        referencedIssue: extractReferencedIssue(commit.message),
      });
    }
  }

  return tombstones;
}
