import type {
  DistrictLayout,
  GraveyardLayoutResult,
  MonumentKind,
  MonumentLayout,
  Tombstone,
} from './types';

const OBELISK_LOC_THRESHOLD = 200;
const MAUSOLEUM_LOC_THRESHOLD = 450;

const CELL_PADDING = 44; // Guaranteed minimum separation between adjacent monuments
const MAX_JITTER = 11; // Strictly < CELL_PADDING / 2 -> guarantees zero AABB overlap
const DISTRICT_PADDING_X = 76;
const DISTRICT_PADDING_TOP = 132;
const DISTRICT_PADDING_BOTTOM = 64;
const DISTRICT_GAP_X = 148;
const DISTRICT_GAP_Y = 148;

/**
 * Deterministic 32-bit FNV-1a integer hash.
 */
function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Deterministic Mulberry32 PRNG (no Math.random() in layout!).
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Determines monument class strictly per `.kiro/specs/graveyard-visual-mapping.md`.
 */
export function classifyMonumentKind(tombstone: Tombstone): MonumentKind {
  if (tombstone.isDeletedDirectory || tombstone.linesDeleted >= MAUSOLEUM_LOC_THRESHOLD) {
    return 'mausoleum';
  }
  if (tombstone.linesDeleted >= OBELISK_LOC_THRESHOLD) {
    return 'obelisk';
  }
  return 'tombstone';
}

/**
 * Monotonic height mapping: greater linesDeleted ALWAYS yields >= monumentHeight.
 */
export function computeMonumentHeight(linesDeleted: number, kind: MonumentKind): number {
  const safeLoc = Math.max(1, linesDeleted);
  // Smooth log-linear scaling that is strictly monotonic in safeLoc
  const baseScale = 44 + Math.min(110, Math.round(Math.log2(safeLoc + 1) * 11 + safeLoc * 0.08));
  if (kind === 'mausoleum') {
    return Math.max(122, baseScale + 26);
  }
  if (kind === 'obelisk') {
    return Math.max(96, baseScale + 14);
  }
  return baseScale;
}

/**
 * Monotonic weathering score (0..1) mapped to months since deletion.
 */
export function computeWeathering(deletedAtIso: string, referenceDate: Date): number {
  const deletedMs = Date.parse(deletedAtIso);
  if (Number.isNaN(deletedMs)) return 0.35;
  const diffMs = Math.max(0, referenceDate.getTime() - deletedMs);
  const months = diffMs / (1000 * 60 * 60 * 24 * 30.4375);
  return Math.max(0, Math.min(1, months / 48));
}

export function formatDistrictName(directory: string): string {
  if (!directory || directory === 'root') return 'The Root Catacombs';
  const cleaned = directory.replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/');
  const leaf = parts[parts.length - 1] ?? cleaned;
  const titled = leaf
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return `${titled} Ward`;
}

function getFootprint(kind: MonumentKind): { width: number; height: number } {
  switch (kind) {
    case 'mausoleum':
      return { width: 214, height: 158 };
    case 'obelisk':
      return { width: 168, height: 164 };
    case 'tombstone':
    default:
      return { width: 168, height: 142 };
  }
}

/**
 * Checks whether two axis-aligned bounding boxes overlap (strict interior intersection).
 */
export function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Deterministic spatial clustering & zero-overlap layout engine.
 * Groups tombstones by directory into Graveyard Districts and packs monuments
 * on jittered grids where jitter is strictly bounded below half the cell padding,
 * mathematically guaranteeing zero AABB collisions for 1 to 500+ tombstones.
 */
export function computeGraveyardLayout(
  tombstones: Tombstone[],
  options?: {
    referenceDate?: Date;
    staleBranchCount?: number;
  },
): GraveyardLayoutResult {
  const referenceDate = options?.referenceDate ?? new Date('2026-11-19T12:00:00Z');
  const staleBranchCount = options?.staleBranchCount ?? 0;
  const fogDensity = Math.max(0.15, Math.min(0.85, 0.15 + staleBranchCount * 0.08));

  if (tombstones.length === 0) {
    return {
      districts: [],
      monuments: [],
      bounds: { minX: -200, minY: -200, maxX: 200, maxY: 200, width: 400, height: 400 },
      fogDensity,
    };
  }

  // Group deterministically by directory
  const districtGroups = new Map<string, Tombstone[]>();
  for (const t of tombstones) {
    const dir = t.directory || 'root';
    const list = districtGroups.get(dir);
    if (list) {
      list.push(t);
    } else {
      districtGroups.set(dir, [t]);
    }
  }

  // Sort districts deterministically: highest churn first, then lexicographical directory name
  const sortedEntries = Array.from(districtGroups.entries()).sort(([dirA, listA], [dirB, listB]) => {
    const locA = listA.reduce((acc, item) => acc + item.linesDeleted, 0);
    const locB = listB.reduce((acc, item) => acc + item.linesDeleted, 0);
    if (locB !== locA) return locB - locA;
    return dirA.localeCompare(dirB);
  });

  const maxDistrictLoc = Math.max(
    1,
    ...sortedEntries.map(([, list]) => list.reduce((acc, item) => acc + item.linesDeleted, 0)),
  );

  // Precompute each district's internal cell grid & dimensions
  interface LocalDistrictPlan {
    id: string;
    directory: string;
    displayName: string;
    width: number;
    height: number;
    linesDeleted: number;
    cursedIntensity: number;
    localMonuments: Array<{
      tombstone: Tombstone;
      monumentKind: MonumentKind;
      localX: number;
      localY: number;
      width: number;
      height: number;
      monumentHeight: number;
      weathering: number;
      mossSeeds: number[];
      crackSeed: number;
      tiltAngle: number;
    }>;
  }

  const plans: LocalDistrictPlan[] = sortedEntries.map(([directory, items]) => {
    // Deterministic internal ordering: mausoleums/obelisks first, then oldest, then ID
    const ordered = [...items].sort((a, b) => {
      if (b.linesDeleted !== a.linesDeleted) return b.linesDeleted - a.linesDeleted;
      if (a.deletedAt !== b.deletedAt) return a.deletedAt.localeCompare(b.deletedAt);
      return a.id.localeCompare(b.id);
    });

    const cols = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(ordered.length * 1.35))));
    const rows = Math.ceil(ordered.length / cols);

    // Uniform cell stride large enough for the biggest monument in this district + guaranteed padding
    let maxFootW = 168;
    let maxFootH = 142;
    for (const item of ordered) {
      const fp = getFootprint(classifyMonumentKind(item));
      if (fp.width > maxFootW) maxFootW = fp.width;
      if (fp.height > maxFootH) maxFootH = fp.height;
    }

    const cellW = maxFootW + CELL_PADDING;
    const cellH = maxFootH + CELL_PADDING;

    const localMonuments = ordered.map((tombstone, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const kind = classifyMonumentKind(tombstone);
      const fp = getFootprint(kind);
      const rng = mulberry32(hashString(`${directory}::${tombstone.id}::${idx}`));

      // Center within cell, then apply strictly bounded organic jitter (< CELL_PADDING / 2)
      const jitterX = (rng() * 2 - 1) * MAX_JITTER;
      const jitterY = (rng() * 2 - 1) * MAX_JITTER;
      const baseCellX = DISTRICT_PADDING_X + col * cellW;
      const baseCellY = DISTRICT_PADDING_TOP + row * cellH;

      const localX = Math.round(baseCellX + (cellW - fp.width) / 2 + jitterX);
      const localY = Math.round(baseCellY + (cellH - fp.height) / 2 + jitterY);

      const monumentHeight = computeMonumentHeight(tombstone.linesDeleted, kind);
      const weathering = computeWeathering(tombstone.deletedAt, referenceDate);
      const mossSeeds = [rng(), rng(), rng(), rng(), rng()];
      const crackSeed = rng();
      const tiltAngle = kind === 'tombstone' ? (rng() - 0.5) * 0.07 : 0;

      return {
        tombstone,
        monumentKind: kind,
        localX,
        localY,
        width: fp.width,
        height: fp.height,
        monumentHeight,
        weathering,
        mossSeeds,
        crackSeed,
        tiltAngle,
      };
    });

    const width = DISTRICT_PADDING_X * 2 + cols * cellW;
    const height = DISTRICT_PADDING_TOP + rows * cellH + DISTRICT_PADDING_BOTTOM;
    const linesDeleted = ordered.reduce((acc, t) => acc + t.linesDeleted, 0);

    return {
      id: `district-${hashString(directory).toString(16)}`,
      directory,
      displayName: formatDistrictName(directory),
      width,
      height,
      linesDeleted,
      cursedIntensity: Math.min(1, linesDeleted / maxDistrictLoc),
      localMonuments,
    };
  });

  // Pack districts onto a clean non-overlapping macro-grid (shelf/row layout)
  const districtsPerRow = Math.max(1, Math.ceil(Math.sqrt(plans.length * 1.15)));
  const districts: DistrictLayout[] = [];
  const monuments: MonumentLayout[] = [];

  let cursorY = 0;
  for (let rowStart = 0; rowStart < plans.length; rowStart += districtsPerRow) {
    const rowSlice = plans.slice(rowStart, rowStart + districtsPerRow);
    const totalRowWidth =
      rowSlice.reduce((sum, p) => sum + p.width, 0) +
      Math.max(0, rowSlice.length - 1) * DISTRICT_GAP_X;
    let cursorX = -Math.round(totalRowWidth / 2);
    let maxRowHeight = 0;

    for (const plan of rowSlice) {
      const distX = cursorX;
      const distY = cursorY;

      districts.push({
        id: plan.id,
        directory: plan.directory,
        displayName: plan.displayName,
        x: distX,
        y: distY,
        width: plan.width,
        height: plan.height,
        cursedIntensity: plan.cursedIntensity,
        linesDeleted: plan.linesDeleted,
        tombstoneCount: plan.localMonuments.length,
      });

      for (const lm of plan.localMonuments) {
        const worldX = distX + lm.localX;
        const worldY = distY + lm.localY;
        monuments.push({
          tombstone: lm.tombstone,
          monumentKind: lm.monumentKind,
          districtId: plan.id,
          x: worldX,
          y: worldY,
          width: lm.width,
          height: lm.height,
          centerX: worldX + lm.width / 2,
          centerY: worldY + lm.height / 2,
          monumentHeight: lm.monumentHeight,
          weathering: lm.weathering,
          mossSeeds: lm.mossSeeds,
          crackSeed: lm.crackSeed,
          tiltAngle: lm.tiltAngle,
        });
      }

      cursorX += plan.width + DISTRICT_GAP_X;
      if (plan.height > maxRowHeight) {
        maxRowHeight = plan.height;
      }
    }

    cursorY += maxRowHeight + DISTRICT_GAP_Y;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const d of districts) {
    minX = Math.min(minX, d.x);
    minY = Math.min(minY, d.y);
    maxX = Math.max(maxX, d.x + d.width);
    maxY = Math.max(maxY, d.y + d.height);
  }

  const pad = 120;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  return {
    districts,
    monuments,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
    fogDensity,
  };
}
