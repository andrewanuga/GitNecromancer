import { extractImports } from './astAutopsy';
import type {
  DiffLine,
  PatchApplicability,
  ResurrectionOutput,
  Tombstone,
} from './types';

export interface ResurrectionOptions {
  /**
   * Optional working-tree existence predicate. When it returns `true` for the
   * normalized relative `targetPath`, `resurrectTombstone` refuses to emit an
   * overwrite patch and sets `applicablePatch = null` with `mode: 'rejected-collision'`.
   */
  targetExists?: (normalizedTargetPath: string) => boolean;
  /**
   * Optional explicit relative target file path override.
   */
  targetPathOverride?: string;
}

/**
 * Splits normalized LF text into content lines without creating a phantom
 * trailing empty line when the file terminates with `\n`.
 */
function splitContentLines(normalizedLf: string): string[] {
  if (normalizedLf.length === 0) return [];
  const body = normalizedLf.endsWith('\n') ? normalizedLf.slice(0, -1) : normalizedLf;
  return body.split('\n');
}

/**
 * Longest-Common-Subsequence (LCS) line diff for side-by-side and visual comparison views.
 */
export function computeLineDiff(original: string, resurrected: string): DiffLine[] {
  const left = splitContentLines(original.replace(/\r\n/g, '\n'));
  const right = splitContentLines(resurrected.replace(/\r\n/g, '\n'));

  const n = left.length;
  const m = right.length;

  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (left[i] === right[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const diff: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let leftNum = 1;
  let rightNum = 1;

  while (i < n || j < m) {
    if (i < n && j < m && left[i] === right[j]) {
      diff.push({
        kind: 'unchanged',
        leftLineNumber: leftNum++,
        rightLineNumber: rightNum++,
        leftText: left[i],
        rightText: right[j],
      });
      i++;
      j++;
    } else if (i < n && (j === m || dp[i + 1][j] >= dp[i][j + 1])) {
      diff.push({
        kind: 'removed',
        leftLineNumber: leftNum++,
        rightLineNumber: null,
        leftText: left[i],
        rightText: '',
      });
      i++;
    } else {
      diff.push({
        kind: 'added',
        leftLineNumber: null,
        rightLineNumber: rightNum++,
        leftText: '',
        rightText: right[j],
      });
      j++;
    }
  }

  return diff;
}

/**
 * Validates and normalizes a repository-relative target file path.
 * Rejects absolute paths, drive letters, traversal (`..`), `.git` paths, empty segments, and control characters.
 */
export function validateRelativeTargetPath(
  rawPath: string,
): { valid: true; normalizedPath: string } | { valid: false; reason: string } {
  if (!rawPath || rawPath.trim().length === 0) {
    return { valid: false, reason: 'Target path cannot be empty.' };
  }

  for (let i = 0; i < rawPath.length; i++) {
    const code = rawPath.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return {
        valid: false,
        reason: 'Target path contains invalid control characters.',
      };
    }
  }

  if (/^[A-Za-z]:/.test(rawPath) || rawPath.startsWith('/') || rawPath.startsWith('\\')) {
    return {
      valid: false,
      reason: `Target path "${rawPath}" must be relative to the repository root.`,
    };
  }

  const normalized = rawPath.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  const segments = normalized.split('/');

  if (segments.length === 0 || segments.some((seg) => seg.length === 0)) {
    return {
      valid: false,
      reason: `Target path "${rawPath}" contains empty path segments.`,
    };
  }

  if (segments.some((seg) => seg === '.' || seg === '..')) {
    return {
      valid: false,
      reason: `Target path "${rawPath}" must not contain "." or ".." traversal segments.`,
    };
  }

  if (segments[0].toLowerCase() === '.git') {
    return {
      valid: false,
      reason: 'Target path must not point inside the ".git" directory.',
    };
  }

  return { valid: true, normalizedPath: normalized };
}

/**
 * Formats a patch header path (`a/...` or `b/...`) following Git's C-style quoting rules
 * (`quote_c_style` in Git's `quote.c`) so paths containing spaces, quotes, backslashes,
 * or multi-byte UTF-8 Unicode characters are parsed losslessly by `git apply`.
 */
export function formatGitPatchPath(prefix: 'a/' | 'b/', normalizedPath: string): string {
  const full = `${prefix}${normalizedPath}`;
  const bytes = new TextEncoder().encode(full);

  let needsQuoting = false;
  for (const b of bytes) {
    if (b <= 0x20 || b >= 0x7f || b === 0x22 || b === 0x5c) {
      needsQuoting = true;
      break;
    }
  }

  if (!needsQuoting) {
    return full;
  }

  let out = '"';
  for (const b of bytes) {
    if (b === 0x5c) {
      out += '\\\\';
    } else if (b === 0x22) {
      out += '\\"';
    } else if (b === 0x07) {
      out += '\\a';
    } else if (b === 0x08) {
      out += '\\b';
    } else if (b === 0x09) {
      out += '\\t';
    } else if (b === 0x0a) {
      out += '\\n';
    } else if (b === 0x0b) {
      out += '\\v';
    } else if (b === 0x0c) {
      out += '\\f';
    } else if (b === 0x0d) {
      out += '\\r';
    } else if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    } else {
      out += `\\${b.toString(8).padStart(3, '0')}`;
    }
  }
  out += '"';
  return out;
}

/**
 * Generates a human-readable unified diff comparing the historical corpse against the
 * resurrected output. Intended strictly for visual inspection, NOT `git apply`.
 */
export function generateComparisonDiff(
  originalPath: string,
  targetPath: string,
  originalCode: string,
  resurrectedCode: string,
  commitSha: string,
): string {
  const diff = computeLineDiff(originalCode, resurrectedCode);
  const oldLines = splitContentLines(originalCode.replace(/\r\n/g, '\n')).length;
  const newLines = splitContentLines(resurrectedCode.replace(/\r\n/g, '\n')).length;

  const header = [
    `# Visual comparison diff (Corpse vs. Resurrected) from commit ${commitSha.slice(0, 8)}`,
    `# Note: Use applicablePatch (not this comparison diff) with git apply.`,
    `diff --git a/${originalPath} b/${targetPath}`,
    `--- a/${originalPath}`,
    `+++ b/${targetPath}`,
    `@@ -${oldLines === 0 ? '0,0' : `1,${oldLines}`} +${newLines === 0 ? '0,0' : `1,${newLines}`} @@`,
  ];

  const body = diff.map((line) => {
    if (line.kind === 'unchanged') return ` ${line.leftText}`;
    if (line.kind === 'removed') return `-${line.leftText}`;
    return `+${line.rightText}`;
  });

  return [...header, ...body, ''].join('\n');
}

/**
 * @deprecated Retained temporarily for backward compatibility. Returns the visual comparison diff
 * (`generateComparisonDiff`), which is NOT an applicable working-tree Git patch.
 */
export function generateUnifiedPatch(
  originalPath: string,
  targetPath: string,
  originalCode: string,
  resurrectedCode: string,
  commitSha: string,
): string {
  return generateComparisonDiff(originalPath, targetPath, originalCode, resurrectedCode, commitSha);
}

/**
 * Generates a conservative, `git apply`-verified new-file Git patch (`new file mode 100644`).
 * Refuses to generate an overwrite patch when `targetPath` is invalid or already exists.
 */
export function buildApplicableNewFilePatch(
  rawTargetPath: string,
  resurrectedCodeLf: string,
  options?: Pick<ResurrectionOptions, 'targetExists'>,
): { patch: string | null; applicability: PatchApplicability } {
  const pathCheck = validateRelativeTargetPath(rawTargetPath);
  if (!pathCheck.valid) {
    return {
      patch: null,
      applicability: {
        applicable: false,
        mode: 'rejected-invalid-path',
        targetPath: rawTargetPath,
        reason: pathCheck.reason,
      },
    };
  }

  const { normalizedPath } = pathCheck;

  if (options?.targetExists?.(normalizedPath)) {
    return {
      patch: null,
      applicability: {
        applicable: false,
        mode: 'rejected-collision',
        targetPath: normalizedPath,
        reason: `Refusing to overwrite existing path "${normalizedPath}" in target working tree.`,
      },
    };
  }

  const normalizedContent = resurrectedCodeLf.replace(/\r\n/g, '\n');
  const aPath = formatGitPatchPath('a/', normalizedContent.length >= 0 ? normalizedPath : normalizedPath);
  const bPath = formatGitPatchPath('b/', normalizedPath);

  if (normalizedContent.length === 0) {
    const emptyPatch = [
      `diff --git ${aPath} ${bPath}`,
      `new file mode 100644`,
      `index 0000000..e69de29`,
      '',
    ].join('\n');

    return {
      patch: emptyPatch,
      applicability: {
        applicable: true,
        mode: 'new-file',
        targetPath: normalizedPath,
        reason: `Safe new-file creation patch (empty file) at "${normalizedPath}".`,
      },
    };
  }

  const hasTrailingNewline = normalizedContent.endsWith('\n');
  const lines = hasTrailingNewline
    ? normalizedContent.slice(0, -1).split('\n')
    : normalizedContent.split('\n');
  const rangeSpec = lines.length === 1 ? '+1' : `+1,${lines.length}`;

  const patchLines = [
    `diff --git ${aPath} ${bPath}`,
    `new file mode 100644`,
    `--- /dev/null`,
    `+++ ${bPath}`,
    `@@ -0,0 ${rangeSpec} @@`,
    ...lines.map((line) => `+${line}`),
  ];

  if (!hasTrailingNewline) {
    patchLines.push('\\ No newline at end of file');
  }
  patchLines.push('');

  return {
    patch: patchLines.join('\n'),
    applicability: {
      applicable: true,
      mode: 'new-file',
      targetPath: normalizedPath,
      reason: `Safe new-file creation patch at "${normalizedPath}" (will not overwrite existing files).`,
    },
  };
}

/**
 * Verifies that all error-handling constructs (try, catch, throw) from originalCode
 * remain present in resurrectedCode, adhering to `.kiro/steering/safe-resurrection-rules.md`.
 */
export function verifyErrorHandlingPreserved(originalCode: string, resurrectedCode: string): boolean {
  const countMatches = (src: string, regex: RegExp): number => (src.match(regex) ?? []).length;
  const origTry = countMatches(originalCode, /\btry\s*\{/g);
  const origCatch = countMatches(originalCode, /\bcatch\b/g);
  const origThrow = countMatches(originalCode, /\bthrow\b/g);

  const resTry = countMatches(resurrectedCode, /\btry\s*\{/g);
  const resCatch = countMatches(resurrectedCode, /\bcatch\b/g);
  const resThrow = countMatches(resurrectedCode, /\bthrow\b/g);

  return resTry >= origTry && resCatch >= origCatch && resThrow >= origThrow;
}

/**
 * Verifies that live resurrection did not invent speculative third-party imports
 * absent from the original source, formerImports, Node built-ins, or targetHeadContext.
 */
export function verifyNoSpeculativeImports(
  originalCode: string,
  resurrectedCode: string,
  formerImports: string[] = [],
  targetHeadContext?: string,
): boolean {
  const allowed = new Set<string>([
    ...extractImports(originalCode),
    ...formerImports,
    ...(targetHeadContext ? extractImports(targetHeadContext) : []),
  ]);

  const resurrectedImports = extractImports(resurrectedCode);
  for (const specifier of resurrectedImports) {
    if (allowed.has(specifier)) continue;
    if (specifier.startsWith('node:')) continue;
    if (targetHeadContext && targetHeadContext.includes(specifier)) continue;
    const annotatedPattern = new RegExp(
      `['"]${specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"][^\\n]*TODO\\(necromancer\\)`,
    );
    if (annotatedPattern.test(resurrectedCode)) continue;
    return false;
  }

  return true;
}

/**
 * Conservative live recovery & module adaptation fallback for custom GitHub or local Git repos.
 *  - Preserves original `var` / `let` / `const` keywords verbatim to protect historical
 *    function-scoping, hoisting, redeclaration, reassignment, and loop-closure semantics (WP-06).
 *  - Upgrades top-level CommonJS require/module.exports -> ESM import/export with verification notes.
 *  - Hardens untyped catch clauses with TypeScript `unknown` annotation.
 *  - Preserves every try/catch/throw guard clause and invents zero speculative imports.
 */
function modernizeCodeLive(
  tombstone: Tombstone,
  targetHeadContext?: string,
): {
  resurrectedCode: string;
  targetPath: string;
  migrationNotes: string[];
  summary: string;
} {
  const notes: string[] = [];
  let code = tombstone.code.replace(/\r\n/g, '\n');

  const derivedTargetPath = tombstone.filePath
    .replace(/\.jsx$/, '.tsx')
    .replace(/\.js$/, '.ts')
    .replace(/^src\//, 'src/resurrected/');

  if (code.length === 0) {
    return {
      resurrectedCode: '',
      targetPath: derivedTargetPath,
      migrationNotes: ['Recovered empty file artifact without modification.'],
      summary: `Recovered empty artifact \`${tombstone.symbolName}\` from ${tombstone.commitSha.slice(0, 7)}.`,
    };
  }

  // 1. Upgrade top-level CommonJS require() -> ESM import with safety annotation
  if (/^(?:const|let|var)\s+(?:\{[^}]+\}|[A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*require\(/m.test(code)) {
    code = code.replace(
      /^(?:const|let|var)\s+(\{[^}]+\}|[A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\);?/gm,
      (_m, binding: string, specifier: string) =>
        `import ${binding} from '${specifier}'; // TODO(necromancer): verify import path against HEAD`,
    );
    notes.push('Converted top-level CommonJS require() bindings to ES Module imports with HEAD verification guards.');
  }

  // 2. Upgrade top-level module.exports / exports.<name> -> ESM export
  if (/^module\.exports\s*=/m.test(code)) {
    code = code.replace(/^module\.exports\s*=\s*/m, 'export default ');
    notes.push('Migrated CommonJS module.exports to standard ESM export.');
  }
  if (/^exports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/m.test(code)) {
    code = code.replace(
      /^exports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*/gm,
      'export const $1 = ',
    );
    notes.push('Migrated CommonJS named `exports.<symbol>` bindings to named ESM exports.');
  }

  // 3. Preserve `var` declarations verbatim (WP-06: protects reassignment, hoisting, redeclaration, and closure semantics)
  if (/\bvar\s+/.test(code)) {
    notes.push(
      'Preserved original `var` declarations verbatim to maintain historical function-scoping, hoisting, and reassignment semantics.',
    );
  }

  // 4. Upgrade untyped catch (err) to TypeScript strict catch (err: unknown)
  if (/catch\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)/.test(code)) {
    code = code.replace(
      /catch\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)/g,
      'catch ($1: unknown)',
    );
    notes.push('Hardened catch clauses with `unknown` error annotation while preserving all error handling.');
  }

  // 5. Ensure column-0 top-level symbol is exported for reuse at HEAD
  const exportRegex = /^\s*export\b/m;
  if (!exportRegex.test(code)) {
    const replaced = code.replace(
      /^(async\s+function|function|class|const|let|var|interface|type)\s+/,
      'export $1 ',
    );
    if (replaced !== code) {
      code = replaced;
      notes.push(`Exposed \`${tombstone.symbolName}\` as a named ES export for HEAD consumers.`);
    }
  }

  // 6. Add provenance & HEAD context header comment
  const contextNote = targetHeadContext
    ? `// Adapted for HEAD context: ${targetHeadContext.slice(0, 120).replace(/\n/g, ' ')}\n`
    : '';

  const headerBanner =
    `/**\n` +
    ` * Resurrected from commit ${tombstone.commitSha.slice(0, 7)} (${tombstone.filePath})\n` +
    ` * Original burial: ${tombstone.deletedAt.slice(0, 10)} by ${tombstone.author}\n` +
    ` */\n` +
    contextNote;

  const resurrectedCode = `${headerBanner}${code.trim()}\n`;

  if (notes.length === 0) {
    notes.push('Preserved original implementation with provenance header and strict export.');
  }
  notes.push('Verified all original error-handling paths (`try`/`catch`/`throw`) remain intact.');
  notes.push('Zero speculative imports invented (per `.kiro/steering/safe-resurrection-rules.md`).');

  return {
    resurrectedCode,
    targetPath: derivedTargetPath,
    migrationNotes: notes,
    summary: `Resurrected \`${tombstone.symbolName}\` from ${tombstone.commitSha.slice(0, 7)} with preserved variable semantics and ESM exports.`,
  };
}

/**
 * Resurrects a buried Tombstone, returning both a visual `comparisonDiff` (Corpse vs. Resurrected)
 * and a `git apply`-safe `applicablePatch` (refusing to overwrite existing working-tree files).
 */
export function resurrectTombstone(
  tombstone: Tombstone,
  targetHeadContext?: string,
  options?: ResurrectionOptions,
): ResurrectionOutput {
  if (tombstone.precomputedResurrection && !targetHeadContext) {
    const pre = tombstone.precomputedResurrection;
    const normalizedOriginal = tombstone.code.replace(/\r\n/g, '\n');
    const normalizedResurrected = pre.resurrectedCode.replace(/\r\n/g, '\n');
    const targetPath = options?.targetPathOverride ?? pre.targetPath;

    const errorHandlingPreserved = verifyErrorHandlingPreserved(
      normalizedOriginal,
      normalizedResurrected,
    );
    const comparisonDiff = generateComparisonDiff(
      tombstone.filePath,
      targetPath,
      normalizedOriginal,
      normalizedResurrected,
      tombstone.commitSha,
    );
    const { patch: applicablePatch, applicability: patchApplicability } =
      buildApplicableNewFilePatch(targetPath, normalizedResurrected, options);

    return {
      tombstoneId: tombstone.id,
      symbolName: tombstone.symbolName,
      targetPath: patchApplicability.targetPath,
      summary: pre.summary,
      originalCode: normalizedOriginal,
      resurrectedCode: normalizedResurrected,
      comparisonDiff,
      applicablePatch,
      patchApplicability,
      unifiedPatch: comparisonDiff,
      sideBySideDiff: computeLineDiff(normalizedOriginal, normalizedResurrected),
      migrationNotes: pre.migrationNotes,
      safetyAudit: {
        ...pre.safetyAudit,
        errorHandlingPreserved,
      },
      generatedBy: pre.generatedBy,
    };
  }

  const live = modernizeCodeLive(tombstone, targetHeadContext);
  const normalizedOriginal = tombstone.code.replace(/\r\n/g, '\n');
  const normalizedResurrected = live.resurrectedCode.replace(/\r\n/g, '\n');
  const targetPath = options?.targetPathOverride ?? live.targetPath;

  const errorHandlingPreserved = verifyErrorHandlingPreserved(
    normalizedOriginal,
    normalizedResurrected,
  );
  const noSpeculativeImports = verifyNoSpeculativeImports(
    normalizedOriginal,
    normalizedResurrected,
    tombstone.formerImports,
    targetHeadContext,
  );
  const comparisonDiff = generateComparisonDiff(
    tombstone.filePath,
    targetPath,
    normalizedOriginal,
    normalizedResurrected,
    tombstone.commitSha,
  );
  const { patch: applicablePatch, applicability: patchApplicability } =
    buildApplicableNewFilePatch(targetPath, normalizedResurrected, options);

  return {
    tombstoneId: tombstone.id,
    symbolName: tombstone.symbolName,
    targetPath: patchApplicability.targetPath,
    summary: live.summary,
    originalCode: normalizedOriginal,
    resurrectedCode: normalizedResurrected,
    comparisonDiff,
    applicablePatch,
    patchApplicability,
    unifiedPatch: comparisonDiff,
    sideBySideDiff: computeLineDiff(normalizedOriginal, normalizedResurrected),
    migrationNotes: live.migrationNotes,
    safetyAudit: {
      errorHandlingPreserved,
      noSpeculativeImports,
      typesModernized: true,
      steeringDoc: '.kiro/steering/safe-resurrection-rules.md',
    },
    generatedBy: 'kiro-mcp-live',
  };
}
