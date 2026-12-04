export type MonumentKind = 'tombstone' | 'obelisk' | 'mausoleum';

export type SymbolKind =
  | 'function'
  | 'class'
  | 'component'
  | 'hook'
  | 'module'
  | 'directory'
  | 'interface'
  | 'type';

export interface ResurrectionArtifact {
  summary: string;
  targetPath: string;
  resurrectedCode: string;
  migrationNotes: string[];
  safetyAudit: {
    errorHandlingPreserved: boolean;
    noSpeculativeImports: boolean;
    typesModernized: boolean;
    steeringDoc: string;
  };
  generatedBy: 'kiro-mcp-precomputed' | 'kiro-mcp-live';
}

export interface Tombstone {
  id: string;
  symbolName: string;
  symbolKind: SymbolKind;
  filePath: string;
  directory: string;
  commitSha: string;
  parentSha?: string;
  commitUrl?: string;
  author: string;
  authorHandle?: string;
  deletedAt: string; // ISO-8601 date string
  causeOfDeath: string; // Commit message
  linesDeleted: number;
  complexityScore: number;
  code: string;
  formerImports: string[];
  language: 'typescript' | 'javascript' | 'css' | 'json' | 'other';
  referencedRecently: boolean; // Drives spectral glow
  referencedIssue?: string;
  isDeletedDirectory?: boolean;
  precomputedResurrection?: ResurrectionArtifact;
}

export interface StaleBranchGhost {
  name: string;
  lastCommitDate: string;
  ageDays: number;
  author: string;
  lastCommitMessage: string;
  aheadBy?: number;
}

export interface LethalCommitSummary {
  commitSha: string;
  message: string;
  author: string;
  date: string;
  linesDeleted: number;
  tombstoneCount: number;
}

export interface GrimReaperStat {
  author: string;
  linesDeleted: number;
  tombstoneCount: number;
}

export interface CursedDistrictStat {
  directory: string;
  displayName: string;
  linesDeleted: number;
  tombstoneCount: number;
  cursedScore: number; // 0..1 normalized churn intensity
}

export interface CursedAnalytics {
  totalLinesBuried: number;
  totalTombstones: number;
  totalObelisks: number;
  totalMausoleums: number;
  mostLethalCommit: LethalCommitSummary | null;
  topGrimReapers: GrimReaperStat[];
  cursedDistricts: CursedDistrictStat[];
  staleBranchCount: number;
  fogDensity: number; // 0.15..0.85
  earliestDeletion: string | null;
  latestDeletion: string | null;
}

export interface GraveyardSnapshot {
  id: string;
  repoFullName: string; // owner/repo
  displayName: string;
  subtitle: string;
  description: string;
  defaultBranch: string;
  source: 'preindexed' | 'github-live' | 'local-git';
  minedAt: string;
  commitsScanned?: number;
  tombstones: Tombstone[];
  staleBranches: StaleBranchGhost[];
  analytics: CursedAnalytics;
}

export interface MonumentLayout {
  tombstone: Tombstone;
  monumentKind: MonumentKind;
  districtId: string;
  x: number; // Top-left X of collision AABB
  y: number; // Top-left Y of collision AABB
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  monumentHeight: number; // Visual vertical elevation (scales monotonically with LOC)
  weathering: number; // 0..1 mapped to age since deletion
  mossSeeds: number[]; // Deterministic moss patch positions
  crackSeed: number;
  tiltAngle: number; // Subtle deterministic stone tilt in radians
}

export interface DistrictLayout {
  id: string;
  directory: string;
  displayName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  cursedIntensity: number; // 0..1
  linesDeleted: number;
  tombstoneCount: number;
}

export interface GraveyardLayoutResult {
  districts: DistrictLayout[];
  monuments: MonumentLayout[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
  fogDensity: number;
}

export interface DiffLine {
  kind: 'unchanged' | 'removed' | 'added';
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftText: string;
  rightText: string;
}

export type PatchApplicabilityMode =
  | 'new-file'
  | 'rejected-collision'
  | 'rejected-invalid-path';

export interface PatchApplicability {
  applicable: boolean;
  mode: PatchApplicabilityMode;
  targetPath: string;
  reason: string;
}

export interface ResurrectionOutput {
  tombstoneId: string;
  symbolName: string;
  targetPath: string;
  summary: string;
  originalCode: string;
  resurrectedCode: string;
  /**
   * Human-readable unified diff comparing the historical corpse (`a/<originalPath>`)
   * against the resurrected output (`b/<targetPath>`). For visual review only — not for `git apply`.
   */
  comparisonDiff: string;
  /**
   * Real Git unified patch suitable for `git apply --check` and `git apply` against a target
   * working tree, or `null` when safe patch generation is refused (e.g. target path collision).
   */
  applicablePatch: string | null;
  /**
   * Structured explanation of whether `applicablePatch` can be safely applied and why.
   */
  patchApplicability: PatchApplicability;
  /**
   * @deprecated Visual comparison diff retained temporarily for backward compatibility.
   * Use `comparisonDiff` for human inspection and `applicablePatch` for `git apply`.
   */
  unifiedPatch: string;
  sideBySideDiff: DiffLine[];
  migrationNotes: string[];
  safetyAudit: {
    errorHandlingPreserved: boolean;
    noSpeculativeImports: boolean;
    typesModernized: boolean;
    steeringDoc: string;
  };
  generatedBy: 'kiro-mcp-precomputed' | 'kiro-mcp-live';
}
