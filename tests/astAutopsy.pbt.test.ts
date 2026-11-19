import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyzeCommitDiff, extractDeletedSymbols } from '../src/core/astAutopsy.js';
import {
  resurrectTombstone,
  verifyErrorHandlingPreserved,
} from '../src/core/resurrectionEngine.js';
import { SHOWCASE_CRYPTS } from '../src/data/crypts/index.js';

const identArb = fc.stringMatching(/^[a-z][A-Za-z0-9]{3,16}$/);

describe('AST Autopsy & Safe Resurrection — fast-check Property-Based Tests', () => {
  it('filters out pure file moves and git renames (zero false-positive tombstones)', () => {
    fc.assert(
      fc.property(identArb, fc.integer({ min: 1, max: 99 }), (fnName, magicNum) => {
        const bodyLines = [
          `export function ${fnName}(input: number): number {`,
          `  if (input < 0) throw new RangeError('Negative');`,
          `  const scaled = input * ${magicNum};`,
          `  return scaled + 1;`,
          `}`,
        ];

        const removedPatch = ['@@ -1,5 +0,0 @@', ...bodyLines.map((l) => `-${l}`)].join('\n');
        const addedPatch = ['@@ -0,0 +1,5 @@', ...bodyLines.map((l) => `+${l}`)].join('\n');

        // Case A: File deleted in old path, identical code added in new path (pure move)
        const moveResult = analyzeCommitDiff({
          commitSha: '1234567890abcdef',
          author: 'Test Dev',
          date: '2025-05-01T12:00:00Z',
          message: 'refactor: move helper to new folder',
          files: [
            {
              filename: 'src/old/helper.ts',
              status: 'removed',
              deletions: bodyLines.length,
              additions: 0,
              patch: removedPatch,
            },
            {
              filename: 'src/new/helper.ts',
              status: 'added',
              deletions: 0,
              additions: bodyLines.length,
              patch: addedPatch,
            },
          ],
        });
        expect(moveResult).toHaveLength(0);

        // Case B: Git status === 'renamed'
        const renameResult = analyzeCommitDiff({
          commitSha: '1234567890abcdef',
          author: 'Test Dev',
          date: '2025-05-01T12:00:00Z',
          message: 'chore: rename module',
          files: [
            {
              filename: 'src/new/helper.ts',
              previousFilename: 'src/old/helper.ts',
              status: 'renamed',
              deletions: bodyLines.length,
              additions: bodyLines.length,
              patch: removedPatch,
            },
          ],
        });
        expect(renameResult).toHaveLength(0);
      }),
      { numRuns: 40 },
    );
  });

  it('extracts genuine deleted functions with valid positive metrics and deterministic IDs', () => {
    fc.assert(
      fc.property(identArb, fc.stringMatching(/^[0-9a-f]{10,20}$/), (fnName, sha) => {
        const code = [
          `export async function ${fnName}(val) {`,
          `  if (!val) {`,
          `    throw new Error('Missing value');`,
          `  }`,
          `  try {`,
          `    var out = String(val).trim();`,
          `    return out;`,
          `  } catch (err) {`,
          `    throw err;`,
          `  }`,
          `}`,
        ].join('\n');

        const symbols = extractDeletedSymbols(code, 'src/utils/legacy.ts');
        expect(symbols.length).toBeGreaterThanOrEqual(1);
        expect(symbols[0].name).toBe(fnName);
        expect(symbols[0].linesDeleted).toBeGreaterThanOrEqual(1);
        expect(symbols[0].complexityScore).toBeGreaterThanOrEqual(3); // if + catch + base

        const patch = ['@@ -1,11 +0,0 @@', ...code.split('\n').map((l) => `-${l}`)].join('\n');
        const commitInput = {
          commitSha: sha,
          author: 'Reaper',
          date: '2025-03-01T00:00:00Z',
          message: 'chore: delete legacy util',
          files: [
            {
              filename: 'src/utils/legacy.ts',
              status: 'removed' as const,
              deletions: 11,
              additions: 0,
              patch,
            },
          ],
        };

        const run1 = analyzeCommitDiff(commitInput);
        const run2 = analyzeCommitDiff(commitInput);
        expect(run1).toHaveLength(1);
        expect(run1[0].id).toBe(run2[0].id);
        expect(run1[0].linesDeleted).toBeGreaterThanOrEqual(1);
        expect(run1[0].complexityScore).toBeGreaterThanOrEqual(1);

        // Safe resurrection invariant: preserves try/catch/throw & emits valid unified patch
        const resurrected = resurrectTombstone(run1[0]);
        expect(verifyErrorHandlingPreserved(run1[0].code, resurrected.resurrectedCode)).toBe(true);
        expect(resurrected.safetyAudit.errorHandlingPreserved).toBe(true);
        expect(resurrected.unifiedPatch).toContain('diff --git ');
        expect(resurrected.unifiedPatch).toContain('@@ -1,');
      }),
      { numRuns: 35 },
    );
  });

  it('verifies all pre-indexed showcase crypt tombstones pass safe resurrection invariants', () => {
    for (const crypt of SHOWCASE_CRYPTS) {
      expect(crypt.tombstones.length).toBeGreaterThanOrEqual(8);
      for (const tomb of crypt.tombstones) {
        const res = resurrectTombstone(tomb);
        expect(res.safetyAudit.errorHandlingPreserved).toBe(true);
        expect(res.safetyAudit.noSpeculativeImports).toBe(true);
        expect(res.unifiedPatch).toContain('--- a/');
        expect(res.unifiedPatch).toContain('+++ b/');
        expect(res.sideBySideDiff.length).toBeGreaterThan(0);
      }
    }
  });
});
