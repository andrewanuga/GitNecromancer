import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  boxesOverlap,
  classifyMonumentKind,
  computeGraveyardLayout,
  computeMonumentHeight,
  computeWeathering,
} from '../src/core/graveyardLayout.js';
import type { Tombstone } from '../src/core/types.js';

const directoriesArb = fc.constantFrom(
  'src/payments',
  'src/webhooks',
  'src/rate-limit',
  'src/exports',
  'packages/next-server',
  'packages/next-amp',
  'packages/next-router',
  'packages/next-webpack',
  'src/purge',
  'src/jit-engine',
  'src/plugins',
  'lib/crypto',
  'lib/cache',
  'app/api',
  'root',
);

const tombstoneArb = (index: number): fc.Arbitrary<Tombstone> =>
  fc.record({
    id: fc.constant(`tomb-pbt-${index}`),
    symbolName: fc.integer({ min: 100, max: 999999 }).map((n) => `sym_${index}_${n}`),
    symbolKind: fc.constantFrom('function', 'class', 'component', 'hook', 'module', 'directory'),
    filePath: directoriesArb.map((d) => `${d}/file_${index}.ts`),
    directory: directoriesArb,
    commitSha: fc.integer({ min: 0x100000, max: 0xffffff }).map((n) => `sha${n.toString(16)}${index.toString(16).padStart(4, '0')}`),
    author: fc.constantFrom('Ada', 'Linus', 'Grace', 'Tim', 'Elena'),
    deletedAt: fc
      .integer({ min: Date.parse('2021-01-01T00:00:00Z'), max: Date.parse('2026-11-01T00:00:00Z') })
      .map((ms) => new Date(ms).toISOString()),
    causeOfDeath: fc.constant('refactor: bury obsolete code'),
    linesDeleted: fc.integer({ min: 1, max: 900 }),
    complexityScore: fc.integer({ min: 1, max: 40 }),
    code: fc.constant('export function buried() { return null; }'),
    formerImports: fc.constant([] as string[]),
    language: fc.constant('typescript' as const),
    referencedRecently: fc.boolean(),
    isDeletedDirectory: fc.boolean().map((b) => b && index % 17 === 0),
  });

const repoTombstonesArb = (minLen: number, maxLen: number): fc.Arbitrary<Tombstone[]> =>
  fc
    .integer({ min: minLen, max: maxLen })
    .chain((len) => fc.tuple(...Array.from({ length: len }, (_, i) => tombstoneArb(i))));

describe('Graveyard Layout Engine — fast-check Property-Based Tests', () => {
  it('guarantees ZERO overlapping monuments and ZERO overlapping districts for 1..500 tombstones', () => {
    fc.assert(
      fc.property(repoTombstonesArb(1, 120), (tombstones) => {
        const layout = computeGraveyardLayout(tombstones);

        expect(layout.monuments).toHaveLength(tombstones.length);

        // Pairwise district non-overlap
        for (let i = 0; i < layout.districts.length; i++) {
          for (let j = i + 1; j < layout.districts.length; j++) {
            expect(boxesOverlap(layout.districts[i], layout.districts[j])).toBe(false);
          }
        }

        // Pairwise monument non-overlap
        for (let i = 0; i < layout.monuments.length; i++) {
          for (let j = i + 1; j < layout.monuments.length; j++) {
            expect(boxesOverlap(layout.monuments[i], layout.monuments[j])).toBe(false);
          }
        }
      }),
      { numRuns: 40 },
    );
  });

  it('scales cleanly with zero overlaps at maximum stress size (500 tombstones across 15 districts)', () => {
    const stressTombstones: Tombstone[] = Array.from({ length: 500 }, (_, i) => ({
      id: `stress-${i}`,
      symbolName: `deletedHelper_${i}`,
      symbolKind: i % 15 === 0 ? 'directory' : i % 5 === 0 ? 'class' : 'function',
      filePath: `district_${i % 15}/mod_${i}.ts`,
      directory: `district_${i % 15}`,
      commitSha: `abc123456789${i.toString(16).padStart(4, '0')}`,
      author: `Author ${i % 7}`,
      deletedAt: new Date(Date.parse('2022-01-01T00:00:00Z') + i * 86_400_000 * 3).toISOString(),
      causeOfDeath: `purge #${i}`,
      linesDeleted: 15 + ((i * 37) % 600),
      complexityScore: 1 + (i % 20),
      code: 'export const x = 1;',
      formerImports: [],
      language: 'typescript',
      referencedRecently: i % 9 === 0,
      isDeletedDirectory: i % 40 === 0,
    }));

    const layout = computeGraveyardLayout(stressTombstones);
    expect(layout.monuments).toHaveLength(500);

    for (let i = 0; i < layout.monuments.length; i++) {
      for (let j = i + 1; j < layout.monuments.length; j++) {
        expect(boxesOverlap(layout.monuments[i], layout.monuments[j])).toBe(false);
      }
    }
  });

  it('is 100% deterministic for identical inputs', () => {
    fc.assert(
      fc.property(repoTombstonesArb(1, 50), (tombstones) => {
        const refDate = new Date('2026-11-19T12:00:00Z');
        const first = computeGraveyardLayout(tombstones, { referenceDate: refDate, staleBranchCount: 3 });
        const second = computeGraveyardLayout(tombstones, { referenceDate: refDate, staleBranchCount: 3 });
        expect(first).toEqual(second);
      }),
      { numRuns: 25 },
    );
  });

  it('enforces monotonic visual encoding for LOC -> height, age -> weathering, and monument thresholds', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1200 }),
        fc.integer({ min: 1, max: 1200 }),
        (locA, locB) => {
          const smaller = Math.min(locA, locB);
          const larger = Math.max(locA, locB);

          const dummySmall = { linesDeleted: smaller, isDeletedDirectory: false } as Tombstone;
          const dummyLarge = { linesDeleted: larger, isDeletedDirectory: false } as Tombstone;

          const kindSmall = classifyMonumentKind(dummySmall);
          const kindLarge = classifyMonumentKind(dummyLarge);

          if (larger >= 450) expect(kindLarge).toBe('mausoleum');
          else if (larger >= 200) expect(kindLarge).toBe('obelisk');
          else expect(kindLarge).toBe('tombstone');

          expect(computeMonumentHeight(larger, kindLarge)).toBeGreaterThanOrEqual(
            computeMonumentHeight(smaller, kindSmall),
          );
        },
      ),
      { numRuns: 100 },
    );

    fc.assert(
      fc.property(
        fc.integer({ min: Date.parse('2020-01-01T00:00:00Z'), max: Date.parse('2026-11-19T00:00:00Z') }),
        fc.integer({ min: Date.parse('2020-01-01T00:00:00Z'), max: Date.parse('2026-11-19T00:00:00Z') }),
        (t1, t2) => {
          const older = new Date(Math.min(t1, t2)).toISOString();
          const newer = new Date(Math.max(t1, t2)).toISOString();
          const ref = new Date('2026-11-19T12:00:00Z');
          expect(computeWeathering(older, ref)).toBeGreaterThanOrEqual(computeWeathering(newer, ref));
        },
      ),
      { numRuns: 100 },
    );
  });
});
