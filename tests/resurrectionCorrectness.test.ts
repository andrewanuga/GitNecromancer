import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import {
  createGitNecromancerServer,
  createWorkingTreeExistenceChecker,
} from '../mcp-server/index';
import {
  buildApplicableNewFilePatch,
  resurrectTombstone,
} from '../src/core/resurrectionEngine';
import type { Tombstone } from '../src/core/types';
import { SHOWCASE_CRYPTS } from '../src/data/crypts/index';

function runGit(cwd: string, args: string[]): string {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function withTempGitRepo<T>(fn: (repoDir: string) => T | Promise<T>): Promise<T> | T {
  const dir = mkdtempSync(join(tmpdir(), 'necromancer-wp0607-'));
  const cleanup = () => rmSync(dir, { recursive: true, force: true });

  try {
    runGit(dir, ['init', '-b', 'main']);
    runGit(dir, ['config', 'user.name', 'Test Runner']);
    runGit(dir, ['config', 'user.email', 'test@example.com']);
    runGit(dir, ['config', 'core.autocrlf', 'false']);
    writeFileSync(join(dir, 'README.md'), '# Baseline Repo\n', 'utf8');
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'src/unrelated.ts'), 'export const UNRELATED = 42;\n', 'utf8');
    runGit(dir, ['add', '.']);
    runGit(dir, ['commit', '-m', 'chore: initial commit']);

    const result = fn(dir);
    if (result instanceof Promise) {
      return result.finally(cleanup);
    }
    cleanup();
    return result;
  } catch (err) {
    cleanup();
    throw err;
  }
}

function makeTombstone(overrides: Partial<Tombstone> & Pick<Tombstone, 'symbolName' | 'code'>): Tombstone {
  return {
    id: overrides.id ?? `tomb-${overrides.symbolName}`,
    symbolName: overrides.symbolName,
    symbolKind: overrides.symbolKind ?? 'function',
    filePath: overrides.filePath ?? `src/legacy/${overrides.symbolName}.js`,
    directory: overrides.directory ?? 'src/legacy',
    commitSha: overrides.commitSha ?? 'a1b2c3d4e5f60718',
    author: overrides.author ?? 'Archivist',
    deletedAt: overrides.deletedAt ?? '2024-08-15T10:00:00Z',
    causeOfDeath: overrides.causeOfDeath ?? 'chore: remove legacy helper',
    linesDeleted: overrides.linesDeleted ?? overrides.code.split('\n').length,
    complexityScore: overrides.complexityScore ?? 2,
    code: overrides.code,
    formerImports: overrides.formerImports ?? [],
    language: overrides.language ?? 'javascript',
    referencedRecently: overrides.referencedRecently ?? false,
  };
}

/**
 * Transpiles resurrected ESM TypeScript to CommonJS for runtime execution & checks
 * that TypeScript emits zero syntax or constant-reassignment diagnostics.
 */
function compileAndExecuteModule(tsSource: string): {
  diagnostics: string[];
  exports: Record<string, unknown>;
} {
  // Check semantic binding errors in an isolated single-file TS program with minimal core lib types
  const minimalLib = [
    'interface Boolean {}',
    'interface Function {}',
    'interface CallableFunction extends Function {}',
    'interface NewableFunction extends Function {}',
    'interface IArguments {}',
    'interface Number {}',
    'interface Object {}',
    'interface RegExp {}',
    'interface String {}',
    'interface Array<T> { length: number; push(...items: T[]): number; [n: number]: T; }',
  ].join('\n');
  const sf = ts.createSourceFile('resurrected.ts', tsSource, ts.ScriptTarget.ES2022, true);
  const libSf = ts.createSourceFile('lib.d.ts', minimalLib, ts.ScriptTarget.ES2022, true);
  const host: ts.CompilerHost = {
    getSourceFile: (fileName) =>
      fileName === 'resurrected.ts' ? sf : fileName === 'lib.d.ts' ? libSf : undefined,
    writeFile: () => {},
    getDefaultLibFileName: () => 'lib.d.ts',
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: (f) => f,
    getCurrentDirectory: () => '',
    getNewLine: () => '\n',
    fileExists: (f) => f === 'resurrected.ts' || f === 'lib.d.ts',
    readFile: (f) =>
      f === 'resurrected.ts' ? tsSource : f === 'lib.d.ts' ? minimalLib : undefined,
  };
  const program = ts.createProgram(
    ['resurrected.ts'],
    {
      noEmit: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      strict: false,
    },
    host,
  );
  const diagnostics = [
    ...program.getSyntacticDiagnostics(sf),
    ...program.getSemanticDiagnostics(sf),
  ].map((d) => `TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);

  const transpiled = ts.transpileModule(tsSource, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
    reportDiagnostics: true,
  });

  const cjsExports: Record<string, unknown> = {};
  const sandbox = {
    exports: cjsExports,
    module: { exports: cjsExports },
    require: (id: string) => {
      throw new Error(`Unexpected runtime require(${id})`);
    },
  };
  vm.runInNewContext(transpiled.outputText, sandbox);

  return {
    diagnostics,
    exports: (sandbox.module.exports as Record<string, unknown>) ?? cjsExports,
  };
}

describe('WP-06 — Conservative Variable & Scoping Preservation', () => {
  it('preserves reassigned var bindings (+=, ++, --, =) with zero TS2588 constant-assignment errors', () => {
    const tomb = makeTombstone({
      symbolName: 'computeRunningChecksum',
      code: [
        'function computeRunningChecksum(values) {',
        '  var total = 0;',
        '  var steps = 0;',
        '  for (var i = 0; i < values.length; i++) {',
        '    total += values[i];',
        '    steps++;',
        '  }',
        '  if (steps > 2) {',
        '    steps--;',
        '    total = total * 2;',
        '  }',
        '  return { total: total, steps: steps };',
        '}',
      ].join('\n'),
    });

    const res = resurrectTombstone(tomb);
    expect(res.resurrectedCode).toContain('var total = 0;');
    expect(res.resurrectedCode).toContain('for (var i = 0;');

    const { diagnostics, exports } = compileAndExecuteModule(res.resurrectedCode);
    expect(diagnostics).toEqual([]);

    const fn = exports.computeRunningChecksum as (v: number[]) => { total: number; steps: number };
    expect(fn([3, 5, 7])).toEqual({ total: 30, steps: 2 });
  });

  it('preserves function-scoped var hoisting across nested conditional and try blocks', () => {
    const tomb = makeTombstone({
      symbolName: 'resolveHoistedToken',
      code: [
        'function resolveHoistedToken(flag) {',
        '  try {',
        '    if (flag) {',
        '      var hoistedResult = "from-inner-block";',
        '    }',
        '  } catch (err) {',
        '    throw err;',
        '  }',
        '  return hoistedResult || "default-token";',
        '}',
      ].join('\n'),
    });

    const res = resurrectTombstone(tomb);
    const { diagnostics, exports } = compileAndExecuteModule(res.resurrectedCode);
    expect(diagnostics).toEqual([]);

    const fn = exports.resolveHoistedToken as (flag: boolean) => string;
    expect(fn(true)).toBe('from-inner-block');
    expect(fn(false)).toBe('default-token');
  });

  it('preserves var redeclarations within the same function scope without SyntaxError/TS2451', () => {
    const tomb = makeTombstone({
      symbolName: 'selectChannel',
      code: [
        'function selectChannel(override) {',
        '  var channel = "primary";',
        '  if (override) {',
        '    var channel = "secondary";',
        '  }',
        '  return channel;',
        '}',
      ].join('\n'),
    });

    const res = resurrectTombstone(tomb);
    const { diagnostics, exports } = compileAndExecuteModule(res.resurrectedCode);
    expect(diagnostics).toEqual([]);

    const fn = exports.selectChannel as (override: boolean) => string;
    expect(fn(false)).toBe('primary');
    expect(fn(true)).toBe('secondary');
  });

  it('preserves historical closure-captured loop var behavior without altering runtime semantics', () => {
    const tomb = makeTombstone({
      symbolName: 'buildDeferredReaders',
      code: [
        'function buildDeferredReaders() {',
        '  var readers = [];',
        '  for (var i = 0; i < 3; i++) {',
        '    readers.push(function () {',
        '      return i;',
        '    });',
        '  }',
        '  return [readers[0](), readers[1](), readers[2]()];',
        '}',
      ].join('\n'),
    });

    const res = resurrectTombstone(tomb);
    const { diagnostics, exports } = compileAndExecuteModule(res.resurrectedCode);
    expect(diagnostics).toEqual([]);

    const fn = exports.buildDeferredReaders as () => number[];
    // Historical `var` shares a single function-scoped binding -> [3, 3, 3]
    expect(fn()).toEqual([3, 3, 3]);
  });

  it('does not convert indented lazy require() inside a function body into invalid nested ESM import', () => {
    const tomb = makeTombstone({
      symbolName: 'lazyLoadDriver',
      code: [
        'function lazyLoadDriver(useFallback) {',
        '  if (useFallback) {',
        "    var pkg = require('legacy-driver');",
        '    return pkg;',
        '  }',
        '  return null;',
        '}',
      ].join('\n'),
    });

    const res = resurrectTombstone(tomb);
    expect(res.resurrectedCode).toContain("var pkg = require('legacy-driver');");
    expect(res.resurrectedCode).not.toMatch(/^\s+import\s+/m);
  });
});

describe('WP-07 — Dual Diff Output & Real git apply Integration', () => {
  it('separates comparisonDiff from applicablePatch and applies byte-for-byte via git apply', () =>
    withTempGitRepo((repoDir) => {
      const tomb = makeTombstone({
        symbolName: 'parseWebhookSignature',
        filePath: 'src/webhooks/signature.ts',
        language: 'typescript',
        code: [
          'export function parseWebhookSignature(header: string): string[] {',
          '  if (!header) throw new Error("Missing signature header");',
          '  return header.split(",").map((part) => part.trim());',
          '}',
        ].join('\n'),
      });

      const res = resurrectTombstone(tomb, undefined, {
        targetExists: createWorkingTreeExistenceChecker(repoDir),
      });

      // 1. Visual comparison diff compares historical corpse against resurrected output
      expect(res.comparisonDiff).toContain('--- a/src/webhooks/signature.ts');
      expect(res.comparisonDiff).toContain('+++ b/src/resurrected/webhooks/signature.ts');

      // 2. Applicable patch is a true new-file creation patch
      expect(res.patchApplicability.applicable).toBe(true);
      expect(res.patchApplicability.mode).toBe('new-file');
      expect(res.applicablePatch).not.toBeNull();
      expect(res.applicablePatch).toContain('new file mode 100644');
      expect(res.applicablePatch).toContain('--- /dev/null');
      expect(res.applicablePatch).toContain('+++ b/src/resurrected/webhooks/signature.ts');

      // 3. Validate and apply in real temporary Git repository
      const patchPath = join(repoDir, 'resurrection.patch');
      writeFileSync(patchPath, res.applicablePatch!, 'utf8');

      runGit(repoDir, ['apply', '--check', patchPath]);
      runGit(repoDir, ['apply', patchPath]);

      const writtenBytes = readFileSync(join(repoDir, res.targetPath));
      const expectedBytes = Buffer.from(res.resurrectedCode, 'utf8');
      expect(Buffer.compare(writtenBytes, expectedBytes)).toBe(0);

      // 4. Unrelated working-tree files remain untouched
      expect(readFileSync(join(repoDir, 'src/unrelated.ts'), 'utf8')).toBe(
        'export const UNRELATED = 42;\n',
      );
    }));

  it('refuses to overwrite an existing target file (both at generation time and via git apply defense-in-depth)', () =>
    withTempGitRepo((repoDir) => {
      const collidingRelPath = 'src/resurrected/legacy/existingUtil.ts';
      mkdirSync(join(repoDir, 'src/resurrected/legacy'), { recursive: true });
      const originalUserContent = 'export const USER_LIVE_CODE = "must-not-be-overwritten";\n';
      writeFileSync(join(repoDir, collidingRelPath), originalUserContent, 'utf8');
      runGit(repoDir, ['add', collidingRelPath]);
      runGit(repoDir, ['commit', '-m', 'feat: add live file at colliding path']);

      const tomb = makeTombstone({
        symbolName: 'existingUtil',
        filePath: 'src/legacy/existingUtil.js',
        code: 'function existingUtil() { return "old"; }',
      });

      // Layer 1: Generation-time collision refusal when targetExists is supplied
      const checkedRes = resurrectTombstone(tomb, undefined, {
        targetExists: createWorkingTreeExistenceChecker(repoDir),
      });
      expect(checkedRes.applicablePatch).toBeNull();
      expect(checkedRes.patchApplicability.applicable).toBe(false);
      expect(checkedRes.patchApplicability.mode).toBe('rejected-collision');
      expect(checkedRes.patchApplicability.reason).toContain('Refusing to overwrite');
      // Visual comparison remains available for human inspection
      expect(checkedRes.comparisonDiff).toContain('existingUtil');

      // Layer 2: Even an offline-generated patch is rejected by `git apply` without overwriting
      const offlineRes = resurrectTombstone(tomb);
      expect(offlineRes.applicablePatch).not.toBeNull();
      const patchPath = join(repoDir, 'offline-collision.patch');
      writeFileSync(patchPath, offlineRes.applicablePatch!, 'utf8');

      expect(() => runGit(repoDir, ['apply', '--check', patchPath])).toThrow();
      expect(() => runGit(repoDir, ['apply', patchPath])).toThrow();
      expect(readFileSync(join(repoDir, collidingRelPath), 'utf8')).toBe(originalUserContent);
    }));

  it('rejects collision via MCP resurrect_symbol when target file already exists in local repo', () =>
    withTempGitRepo(async (repoDir) => {
      // Commit 1: add legacy helper
      mkdirSync(join(repoDir, 'src/legacy'), { recursive: true });
      writeFileSync(
        join(repoDir, 'src/legacy/rateGate.ts'),
        [
          'export function rateGate(limit: number): boolean {',
          '  if (limit <= 0) return false;',
          '  return true;',
          '}',
          '',
        ].join('\n'),
        'utf8',
      );
      runGit(repoDir, ['add', '.']);
      runGit(repoDir, ['commit', '-m', 'feat: add rateGate']);

      // Commit 2: delete legacy helper AND create a file at the resurrection target path
      rmSync(join(repoDir, 'src/legacy/rateGate.ts'));
      mkdirSync(join(repoDir, 'src/resurrected/legacy'), { recursive: true });
      writeFileSync(
        join(repoDir, 'src/resurrected/legacy/rateGate.ts'),
        'export const ALREADY_OCCUPIED = true;\n',
        'utf8',
      );
      runGit(repoDir, ['add', '-A']);
      runGit(repoDir, ['commit', '-m', 'chore: remove old rateGate']);

      const server = createGitNecromancerServer();
      const client = new Client({ name: 'wp07-mcp-collision-test', version: '1.0.0' });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

      try {
        const res = await client.callTool({
          name: 'resurrect_symbol',
          arguments: {
            repoPath: repoDir,
            symbol: 'rateGate',
          },
        });
        const parsed = JSON.parse((res.content as Array<{ text: string }>)[0].text);
        expect(parsed.applicablePatch).toBeNull();
        expect(parsed.patchApplicability.applicable).toBe(false);
        expect(parsed.patchApplicability.mode).toBe('rejected-collision');
        expect(typeof parsed.comparisonDiff).toBe('string');
      } finally {
        await client.close();
        await server.close();
      }
    }));

  it('handles target paths with spaces, Unicode filenames, and Unicode source content byte-for-byte', () =>
    withTempGitRepo((repoDir) => {
      const unicodeRelPath = 'src/archive café/legacy helper_λ.ts';
      const unicodeCode = [
        '// Historical résumé — naïve parser for ⚰️ glyphs & λ-calculus',
        'export function formatGlyphLabel(name: string): string {',
        '  return `Glyph «${name}» — café Δ`;',
        '}',
      ].join('\n');

      const res = resurrectTombstone(
        makeTombstone({
          symbolName: 'formatGlyphLabel',
          filePath: 'src/old/glyph.ts',
          language: 'typescript',
          code: unicodeCode,
        }),
        undefined,
        {
          targetPathOverride: unicodeRelPath,
          targetExists: createWorkingTreeExistenceChecker(repoDir),
        },
      );

      expect(res.applicablePatch).not.toBeNull();
      const patchPath = join(repoDir, 'unicode-spaces.patch');
      writeFileSync(patchPath, res.applicablePatch!, 'utf8');

      runGit(repoDir, ['apply', '--check', patchPath]);
      runGit(repoDir, ['apply', patchPath]);

      const actual = readFileSync(join(repoDir, unicodeRelPath));
      const expected = Buffer.from(res.resurrectedCode, 'utf8');
      expect(Buffer.compare(actual, expected)).toBe(0);
    }));

  it('handles empty files, no-trailing-newline content, and 1,200-line large sources via git apply', () =>
    withTempGitRepo((repoDir) => {
      // Case A: Empty 0-byte file
      const emptyBuilt = buildApplicableNewFilePatch('src/empty/zero.ts', '');
      expect(emptyBuilt.applicability.applicable).toBe(true);
      const emptyPatchPath = join(repoDir, 'empty.patch');
      writeFileSync(emptyPatchPath, emptyBuilt.patch!, 'utf8');
      runGit(repoDir, ['apply', '--check', emptyPatchPath]);
      runGit(repoDir, ['apply', emptyPatchPath]);
      expect(readFileSync(join(repoDir, 'src/empty/zero.ts')).length).toBe(0);

      // Case B: Content WITHOUT trailing newline
      const noLfContent = 'export const NO_TRAILING_LF = 123;';
      const noLfBuilt = buildApplicableNewFilePatch('src/no-lf/const.ts', noLfContent);
      expect(noLfBuilt.patch).toContain('\\ No newline at end of file');
      const noLfPatchPath = join(repoDir, 'nolf.patch');
      writeFileSync(noLfPatchPath, noLfBuilt.patch!, 'utf8');
      runGit(repoDir, ['apply', '--check', noLfPatchPath]);
      runGit(repoDir, ['apply', noLfPatchPath]);
      expect(
        Buffer.compare(
          readFileSync(join(repoDir, 'src/no-lf/const.ts')),
          Buffer.from(noLfContent, 'utf8'),
        ),
      ).toBe(0);

      // Case C: Large 1,200-line source file
      const largeContent =
        Array.from({ length: 1200 }, (_, idx) => `export const ITEM_${idx} = ${idx};`).join('\n') +
        '\n';
      const largeBuilt = buildApplicableNewFilePatch('src/large/table.ts', largeContent);
      const largePatchPath = join(repoDir, 'large.patch');
      writeFileSync(largePatchPath, largeBuilt.patch!, 'utf8');
      runGit(repoDir, ['apply', '--check', largePatchPath]);
      runGit(repoDir, ['apply', largePatchPath]);
      expect(
        Buffer.compare(
          readFileSync(join(repoDir, 'src/large/table.ts')),
          Buffer.from(largeContent, 'utf8'),
        ),
      ).toBe(0);
    }));

  it('rejects traversal, absolute, .git, and control-character target paths safely', () => {
    for (const unsafePath of [
      '',
      '../escape.ts',
      'src/../../escape.ts',
      '/etc/passwd',
      'C:/Windows/win.ini',
      '.git/hooks/pre-commit',
      'src/bad\ninjected.ts',
    ]) {
      const built = buildApplicableNewFilePatch(unsafePath, 'export const X = 1;\n');
      expect(built.patch).toBeNull();
      expect(built.applicability.applicable).toBe(false);
      expect(built.applicability.mode).toBe('rejected-invalid-path');
    }
  });

  it('verifies every pre-indexed showcase crypt tombstone produces a git-applicable patch', () =>
    withTempGitRepo((repoDir) => {
      for (const crypt of SHOWCASE_CRYPTS) {
        for (const tomb of crypt.tombstones) {
          // Give each showcase tombstone an isolated namespace so 30+ patches apply cleanly in one repo
          const uniqueTarget = `resurrected/${crypt.id}/${tomb.id}/${tomb.symbolName}.ts`;
          const res = resurrectTombstone(tomb, undefined, {
            targetPathOverride: uniqueTarget,
            targetExists: createWorkingTreeExistenceChecker(repoDir),
          });
          expect(res.applicablePatch).not.toBeNull();
          const patchFile = join(repoDir, `${tomb.id}.patch`);
          writeFileSync(patchFile, res.applicablePatch!, 'utf8');
          runGit(repoDir, ['apply', '--check', patchFile]);
          runGit(repoDir, ['apply', patchFile]);

          const diskBytes = readFileSync(join(repoDir, uniqueTarget));
          expect(Buffer.compare(diskBytes, Buffer.from(res.resurrectedCode, 'utf8'))).toBe(0);
        }
      }
    }));
});
