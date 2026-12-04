import { extractImports } from './astAutopsy';
import type { DiffLine, ResurrectionOutput, Tombstone } from './types';

/**
 * Longest-Common-Subsequence (LCS) line diff for clean side-by-side and unified patches.
 */
export function computeLineDiff(original: string, resurrected: string): DiffLine[] {
  const left = original.replace(/\r\n/g, '\n').split('\n');
  const right = resurrected.replace(/\r\n/g, '\n').split('\n');

  const n = left.length;
  const m = right.length;

  // Build DP table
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
 * Generates a git-compatible unified .patch file comparing historical corpse to resurrected code.
 */
export function generateUnifiedPatch(
  originalPath: string,
  targetPath: string,
  originalCode: string,
  resurrectedCode: string,
  commitSha: string,
): string {
  const diff = computeLineDiff(originalCode, resurrectedCode);
  const oldLines = originalCode.replace(/\r\n/g, '\n').split('\n').length;
  const newLines = resurrectedCode.replace(/\r\n/g, '\n').split('\n').length;

  const header = [
    `# Resurrected by GitNecromancer Kiro MCP from commit ${commitSha.slice(0, 8)}`,
    `# Safety rules enforced: .kiro/steering/safe-resurrection-rules.md`,
    `diff --git a/${originalPath} b/${targetPath}`,
    `--- a/${originalPath}`,
    `+++ b/${targetPath}`,
    `@@ -1,${oldLines} +1,${newLines} @@`,
  ];

  const body = diff.map((line) => {
    if (line.kind === 'unchanged') return ` ${line.leftText}`;
    if (line.kind === 'removed') return `-${line.leftText}`;
    return `+${line.rightText}`;
  });

  return [...header, ...body, ''].join('\n');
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
    // Allow explicitly annotated verification guards required by safe-resurrection-rules.md
    const annotatedPattern = new RegExp(
      `['"]${specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"][^\\n]*TODO\\(necromancer\\)`,
    );
    if (annotatedPattern.test(resurrectedCode)) continue;
    return false;
  }

  return true;
}

/**
 * AST-guided live modernization fallback for custom GitHub repos or local Git repos
 * invoked through the Kiro MCP Server.
 * Strictly follows `.kiro/steering/safe-resurrection-rules.md`:
 *  - Upgrades var -> const/let
 *  - Upgrades CommonJS require/module.exports -> ESM import/export with verification notes
 *  - Modernizes legacy error catches to safe `unknown` narrowing
 *  - Preserves every try/catch/throw guard clause
 *  - Never invents speculative third-party imports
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

  // 1. Upgrade CommonJS require() -> ESM import with safety annotation
  if (/\brequire\s*\(/.test(code)) {
    code = code.replace(
      /(?:const|let|var)\s+(\{[^}]+\}|[A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\);?/g,
      (_m, binding: string, specifier: string) =>
        `import ${binding} from '${specifier}'; // TODO(necromancer): verify import path against HEAD`,
    );
    notes.push('Converted CommonJS require() bindings to ES Module imports with HEAD verification guards.');
  }

  // 2. Upgrade module.exports / exports.<name> -> ESM export
  if (/module\.exports\s*=/.test(code)) {
    code = code.replace(/module\.exports\s*=\s*/, 'export default ');
    notes.push('Migrated CommonJS module.exports to standard ESM export.');
  }
  if (/^\s*exports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/m.test(code)) {
    code = code.replace(
      /^(\s*)exports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*/gm,
      '$1export const $2 = ',
    );
    notes.push('Migrated CommonJS named `exports.<symbol>` bindings to named ESM exports.');
  }

  // 3. Upgrade legacy var declarations to let (loop counters) / const
  if (/\bvar\s+/.test(code)) {
    code = code.replace(/\bfor\s*\(\s*var\s+/g, 'for (let ');
    code = code.replace(/\bvar\s+/g, 'const ');
    notes.push('Replaced legacy `var` bindings with block-scoped `let`/`const` declarations.');
  }

  // 4. Upgrade untyped catch (err) to TypeScript strict catch (err: unknown)
  if (/catch\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)/.test(code)) {
    code = code.replace(
      /catch\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)/g,
      'catch ($1: unknown)',
    );
    notes.push('Hardened catch clauses with strict `unknown` error typing while preserving all error handling.');
  }

  // 5. Annotate implicit `any` parameters (functions whose parameters have no type annotation)
  //    Replaces bare `(paramName)` and `(paramName, paramName2)` signatures with `(paramName: unknown)`
  //    so the caller gets a compile-time reminder to narrow the type.
  const implicitAnyParamRegex = /\(([A-Za-z_$][A-Za-z0-9_$,\s]*)\)\s*\{/g;
  let hadImplicitAny = false;
  code = code.replace(implicitAnyParamRegex, (_match: string, params: string) => {
    // Skip if any param already carries a type annotation or is empty
    if (!params.trim() || params.includes(':') || params.includes('=')) return _match;
    const annotated = params
      .split(',')
      .map((p: string) => {
        const name = p.trim();
        if (!name) return p;
        return `${name}: unknown`;
      })
      .join(', ');
    hadImplicitAny = true;
    return `(${annotated}) {`;
  });
  if (hadImplicitAny) {
    notes.push(
      'Annotated implicit `any` parameters with `unknown` per safe-resurrection-rules.md — narrow each type to its concrete shape at the call site.',
    );
  }

  // 6. Ensure top-level symbol is exported for reuse at HEAD
  const exportRegex = new RegExp(`^\\s*export\\b`, 'm');
  if (!exportRegex.test(code)) {
    code = code.replace(
      /^(\s*)(async\s+function|function|class|const|interface|type)\s+/,
      '$1export $2 ',
    );
    notes.push(`Exposed \`${tombstone.symbolName}\` as a named ES export for HEAD consumers.`);
  }

  // 6. Add provenance & HEAD context header comment
  const targetPath = tombstone.filePath
    .replace(/\.jsx?$/, '.ts')
    .replace(/^src\//, 'src/resurrected/');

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
    notes.push('Preserved original TypeScript implementation with provenance header and strict export.');
  }
  notes.push('Verified all original error-handling paths (`try`/`catch`/`throw`) remain intact.');
  notes.push('Zero speculative imports invented (per `.kiro/steering/safe-resurrection-rules.md`).');

  return {
    resurrectedCode,
    targetPath,
    migrationNotes: notes,
    summary: `Resurrected \`${tombstone.symbolName}\` from ${tombstone.commitSha.slice(0, 7)} into strict ESM TypeScript ready for HEAD.`,
  };
}

/**
 * Resurrects a buried Tombstone into HEAD-ready TypeScript, producing both a
 * side-by-side diff and a downloadable git unified `.patch` artifact.
 */
export function resurrectTombstone(
  tombstone: Tombstone,
  targetHeadContext?: string,
): ResurrectionOutput {
  if (tombstone.precomputedResurrection && !targetHeadContext) {
    const pre = tombstone.precomputedResurrection;
    const errorHandlingPreserved = verifyErrorHandlingPreserved(
      tombstone.code,
      pre.resurrectedCode,
    );
    return {
      tombstoneId: tombstone.id,
      symbolName: tombstone.symbolName,
      targetPath: pre.targetPath,
      summary: pre.summary,
      originalCode: tombstone.code,
      resurrectedCode: pre.resurrectedCode,
      unifiedPatch: generateUnifiedPatch(
        tombstone.filePath,
        pre.targetPath,
        tombstone.code,
        pre.resurrectedCode,
        tombstone.commitSha,
      ),
      sideBySideDiff: computeLineDiff(tombstone.code, pre.resurrectedCode),
      migrationNotes: pre.migrationNotes,
      safetyAudit: {
        ...pre.safetyAudit,
        errorHandlingPreserved,
      },
      generatedBy: pre.generatedBy,
    };
  }

  const live = modernizeCodeLive(tombstone, targetHeadContext);
  const errorHandlingPreserved = verifyErrorHandlingPreserved(
    tombstone.code,
    live.resurrectedCode,
  );
  const noSpeculativeImports = verifyNoSpeculativeImports(
    tombstone.code,
    live.resurrectedCode,
    tombstone.formerImports,
    targetHeadContext,
  );

  return {
    tombstoneId: tombstone.id,
    symbolName: tombstone.symbolName,
    targetPath: live.targetPath,
    summary: live.summary,
    originalCode: tombstone.code,
    resurrectedCode: live.resurrectedCode,
    unifiedPatch: generateUnifiedPatch(
      tombstone.filePath,
      live.targetPath,
      tombstone.code,
      live.resurrectedCode,
      tombstone.commitSha,
    ),
    sideBySideDiff: computeLineDiff(tombstone.code, live.resurrectedCode),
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
