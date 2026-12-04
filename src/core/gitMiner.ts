import { analyzeCommitDiff, type CommitDiffInput, type DiffFileInput } from './astAutopsy';
import { classifyMonumentKind, formatDistrictName } from './graveyardLayout';
import type {
  CursedAnalytics,
  CursedDistrictStat,
  GraveyardSnapshot,
  GrimReaperStat,
  LethalCommitSummary,
  StaleBranchGhost,
  Tombstone,
} from './types';

const IDB_NAME = 'git-necromancer-crypts-v1';
const IDB_STORE = 'snapshots';

/**
 * Computes Cursed Grounds analytics from a list of tombstones and stale branches.
 */
export function computeCursedAnalytics(
  tombstones: Tombstone[],
  staleBranches: StaleBranchGhost[],
): CursedAnalytics {
  let totalLinesBuried = 0;
  let totalObelisks = 0;
  let totalMausoleums = 0;

  const byCommit = new Map<string, LethalCommitSummary>();
  const byAuthor = new Map<string, GrimReaperStat>();
  const byDir = new Map<string, { linesDeleted: number; tombstoneCount: number }>();

  let earliest: string | null = null;
  let latest: string | null = null;

  for (const t of tombstones) {
    totalLinesBuried += t.linesDeleted;
    const kind = classifyMonumentKind(t);
    if (kind === 'obelisk') totalObelisks++;
    if (kind === 'mausoleum') totalMausoleums++;

    if (!earliest || t.deletedAt < earliest) earliest = t.deletedAt;
    if (!latest || t.deletedAt > latest) latest = t.deletedAt;

    // Commit aggregation ("The Great Purge")
    const commitAgg = byCommit.get(t.commitSha);
    if (commitAgg) {
      commitAgg.linesDeleted += t.linesDeleted;
      commitAgg.tombstoneCount += 1;
    } else {
      byCommit.set(t.commitSha, {
        commitSha: t.commitSha,
        message: t.causeOfDeath,
        author: t.author,
        date: t.deletedAt,
        linesDeleted: t.linesDeleted,
        tombstoneCount: 1,
      });
    }

    // Author aggregation ("Top Grim Reaper")
    const authorAgg = byAuthor.get(t.author);
    if (authorAgg) {
      authorAgg.linesDeleted += t.linesDeleted;
      authorAgg.tombstoneCount += 1;
    } else {
      byAuthor.set(t.author, {
        author: t.author,
        linesDeleted: t.linesDeleted,
        tombstoneCount: 1,
      });
    }

    // Directory aggregation ("Cursed Grounds")
    const dir = t.directory || 'root';
    const dirAgg = byDir.get(dir);
    if (dirAgg) {
      dirAgg.linesDeleted += t.linesDeleted;
      dirAgg.tombstoneCount += 1;
    } else {
      byDir.set(dir, { linesDeleted: t.linesDeleted, tombstoneCount: 1 });
    }
  }

  let mostLethalCommit: LethalCommitSummary | null = null;
  for (const summary of byCommit.values()) {
    if (!mostLethalCommit || summary.linesDeleted > mostLethalCommit.linesDeleted) {
      mostLethalCommit = summary;
    }
  }

  const topGrimReapers = Array.from(byAuthor.values()).sort(
    (a, b) => b.linesDeleted - a.linesDeleted,
  );

  const rawDirs = Array.from(byDir.entries()).sort(([, a], [, b]) => b.linesDeleted - a.linesDeleted);
  const maxDirLoc = Math.max(1, rawDirs[0]?.[1].linesDeleted ?? 1);
  const cursedDistricts: CursedDistrictStat[] = rawDirs.map(([directory, stat]) => ({
    directory,
    displayName: formatDistrictName(directory),
    linesDeleted: stat.linesDeleted,
    tombstoneCount: stat.tombstoneCount,
    cursedScore: Math.min(1, stat.linesDeleted / maxDirLoc),
  }));

  const fogDensity = Math.max(0.15, Math.min(0.85, 0.15 + staleBranches.length * 0.08));

  return {
    totalLinesBuried,
    totalTombstones: tombstones.length,
    totalObelisks,
    totalMausoleums,
    mostLethalCommit,
    topGrimReapers,
    cursedDistricts,
    staleBranchCount: staleBranches.length,
    fogDensity,
    earliestDeletion: earliest,
    latestDeletion: latest,
  };
}

/**
 * Parses a GitHub repository input such as `vercel/next.js` or `https://github.com/vercel/next.js`.
 */
export function parseGitHubRepoInput(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim().replace(/\.git$/, '').replace(/\/+$/, '');
  const urlMatch = trimmed.match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }
  const slugMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slugMatch) {
    return { owner: slugMatch[1], repo: slugMatch[2] };
  }
  return null;
}

// IndexedDB snapshot cache (browser-only, safely no-ops in Node/SSR)
async function openSnapshotDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedSnapshot(repoFullName: string): Promise<GraveyardSnapshot | null> {
  const db = await openSnapshotDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(repoFullName.toLowerCase());
      req.onsuccess = () => resolve((req.result as GraveyardSnapshot | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCachedSnapshot(snapshot: GraveyardSnapshot): Promise<void> {
  const db = await openSnapshotDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ ...snapshot, id: snapshot.repoFullName.toLowerCase() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface MineGitHubOptions {
  token?: string;
  maxCommits?: number;
  bypassCache?: boolean;
  onProgress?: (status: string, percent: number) => void;
}

/**
 * Mines live GitHub commit history via REST API, runs AST autopsy on deleted code,
 * detects stale branch ghosts, and caches the snapshot in IndexedDB.
 */
export const MAX_COMMIT_SCAN_DEPTH = 300;
export const DEFAULT_AUTHENTICATED_COMMIT_DEPTH = 200;
export const STALE_BRANCH_THRESHOLD_DAYS = 60;
const MAX_TOMBSTONES_PER_SNAPSHOT = 500;

export async function mineGitHubRepository(
  repoInput: string,
  options?: MineGitHubOptions,
): Promise<GraveyardSnapshot> {
  const parsed = parseGitHubRepoInput(repoInput);
  if (!parsed) {
    throw new Error('Invalid repository format. Use "owner/repo" or a full GitHub URL.');
  }

  const repoFullName = `${parsed.owner}/${parsed.repo}`;
  const maxCommits = Math.min(
    MAX_COMMIT_SCAN_DEPTH,
    Math.max(5, options?.maxCommits ?? (options?.token ? DEFAULT_AUTHENTICATED_COMMIT_DEPTH : 18)),
  );

  if (!options?.bypassCache) {
    const cached = await getCachedSnapshot(repoFullName);
    if (
      cached &&
      cached.tombstones.length > 0 &&
      (cached.commitsScanned ?? 0) >= maxCommits
    ) {
      options?.onProgress?.(
        `Summoned ${repoFullName} (${cached.commitsScanned ?? maxCommits} commits) from local crypt cache`,
        100,
      );
      return cached;
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (options?.token?.trim()) {
    headers.Authorization = `Bearer ${options.token.trim()}`;
  }

  const ghFetch = async <T>(url: string): Promise<T> => {
    const res = await fetch(url, { headers });
    if (res.status === 403) {
      const remaining = res.headers.get('x-ratelimit-remaining');
      if (remaining === '0') {
        throw new Error(
          'GitHub API rate limit reached (60 req/hr unauthenticated). Add a GitHub Personal Access Token to scan up to 300 commits, or explore the 3 pre-indexed showcase crypts.',
        );
      }
    }
    if (res.status === 404) {
      throw new Error(`Repository "${repoFullName}" was not found or is private.`);
    }
    if (!res.ok) {
      throw new Error(`GitHub API error (${res.status}): ${res.statusText}`);
    }
    return (await res.json()) as T;
  };

  options?.onProgress?.(`Opening gates of ${repoFullName}...`, 8);

  const repoMeta = await ghFetch<{
    full_name: string;
    description: string | null;
    default_branch: string;
  }>(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`);

  // Paginate GitHub commits API (100 per page, up to 3 pages = 300 commits)
  type GhCommitItem = {
    sha: string;
    html_url: string;
    parents: Array<{ sha: string }>;
    commit: {
      message: string;
      author: { name: string; date: string };
    };
    author: { login: string } | null;
  };

  const commits: GhCommitItem[] = [];
  const totalPages = Math.ceil(maxCommits / 100);
  for (let page = 1; page <= totalPages; page++) {
    const remaining = maxCommits - commits.length;
    if (remaining <= 0) break;
    const perPage = Math.min(100, remaining);
    options?.onProgress?.(
      `Scanning commit ledger (page ${page}/${totalPages}, up to ${maxCommits} commits)...`,
      12 + Math.round((page / totalPages) * 14),
    );
    const pageItems = await ghFetch<GhCommitItem[]>(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits?per_page=${perPage}&page=${page}`,
    );
    commits.push(...pageItems);
    if (pageItems.length < perPage) {
      break;
    }
  }

  // Fetch branches to discover Stale Branch Ghosts
  options?.onProgress?.('Detecting stale branch ghosts...', 34);
  const staleBranches: StaleBranchGhost[] = [];
  try {
    const branches = await ghFetch<
      Array<{ name: string; commit: { sha: string; url: string } }>
    >(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/branches?per_page=15`);

    const nonDefault = branches.filter((b) => b.name !== repoMeta.default_branch).slice(0, 6);
    const now = Date.now();
    for (const branch of nonDefault) {
      try {
        const bCommit = await ghFetch<{
          commit: { message: string; author: { name: string; date: string } };
        }>(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits/${branch.commit.sha}`);
        const ageDays = Math.floor((now - Date.parse(bCommit.commit.author.date)) / 86_400_000);
        if (ageDays > STALE_BRANCH_THRESHOLD_DAYS) {
          staleBranches.push({
            name: branch.name,
            lastCommitDate: bCommit.commit.author.date,
            ageDays,
            author: bCommit.commit.author.name,
            lastCommitMessage: bCommit.commit.message.split('\n')[0] ?? 'Abandoned branch',
          });
        }
      } catch {
        // Ignore individual branch lookup failure to conserve rate limit
      }
    }
  } catch {
    // Non-fatal
  }

  // Inspect commits in small concurrent batches (slightly larger concurrency with PAT)
  const targetCommits = commits.slice(0, maxCommits);
  const allTombstones: Tombstone[] = [];
  const batchSize = options?.token ? 8 : 4;

  for (let i = 0; i < targetCommits.length; i += batchSize) {
    const batch = targetCommits.slice(i, i + batchSize);
    const progress = 40 + Math.round(((i + batch.length) / Math.max(1, targetCommits.length)) * 55);
    options?.onProgress?.(
      `Exhuming diffs (${Math.min(i + batch.length, targetCommits.length)}/${targetCommits.length} commits)...`,
      progress,
    );

    const details = await Promise.all(
      batch.map(async (c) => {
        try {
          return await ghFetch<{
            sha: string;
            html_url: string;
            parents: Array<{ sha: string }>;
            commit: { message: string; author: { name: string; date: string } };
            author: { login: string } | null;
            files?: Array<{
              filename: string;
              previous_filename?: string;
              status: string;
              deletions: number;
              additions: number;
              patch?: string;
            }>;
          }>(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits/${c.sha}`);
        } catch {
          return null;
        }
      }),
    );

    for (const detail of details) {
      if (!detail || !detail.files) continue;
      const files: DiffFileInput[] = detail.files.map((f) => ({
        filename: f.filename,
        previousFilename: f.previous_filename,
        status:
          f.status === 'removed' || f.status === 'added' || f.status === 'renamed'
            ? f.status
            : 'modified',
        deletions: f.deletions,
        additions: f.additions,
        patch: f.patch,
      }));

      // Detect deleted directories: when multiple files sharing a common path prefix are
      // all removed in the same commit, mark the heaviest resulting tombstone as a mausoleum.
      const removedPaths = detail.files
        .filter((f) => f.status === 'removed')
        .map((f) => f.filename);
      const deletedDirPrefixes = new Set<string>();
      if (removedPaths.length >= 3) {
        const dirCounts = new Map<string, number>();
        for (const p of removedPaths) {
          const parts = p.split('/');
          if (parts.length >= 2) {
            const dir = parts.slice(0, -1).join('/');
            dirCounts.set(dir, (dirCounts.get(dir) ?? 0) + 1);
          }
        }
        for (const [dir, count] of dirCounts) {
          if (count >= 3) deletedDirPrefixes.add(dir);
        }
      }

      const diffInput: CommitDiffInput = {
        commitSha: detail.sha,
        parentSha: detail.parents?.[0]?.sha,
        commitUrl: detail.html_url,
        author: detail.commit.author.name,
        authorHandle: detail.author?.login,
        date: detail.commit.author.date,
        message: detail.commit.message.split('\n')[0] ?? 'Commit deletion',
        files,
      };

      const extracted = analyzeCommitDiff(diffInput);

      // Tag the highest-LOC tombstone per deleted directory as isDeletedDirectory
      // so the layout engine renders it as a mausoleum regardless of individual LOC.
      if (deletedDirPrefixes.size > 0) {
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

      allTombstones.push(...extracted);
    }
  }

  // Deduplicate by ID and cap at 500 (matching our PBT zero-overlap layout bound)
  const dedupedMap = new Map<string, Tombstone>();
  for (const t of allTombstones) {
    if (!dedupedMap.has(t.id)) {
      dedupedMap.set(t.id, t);
    }
  }
  const tombstones = Array.from(dedupedMap.values()).slice(0, MAX_TOMBSTONES_PER_SNAPSHOT);

  if (tombstones.length === 0) {
    throw new Error(
      `No substantial code deletions were detected in the last ${targetCommits.length} commits of ${repoFullName}. Try increasing commit depth (up to 300 with a GitHub PAT) or explore a showcase crypt.`,
    );
  }

  const analytics = computeCursedAnalytics(tombstones, staleBranches);
  const snapshot: GraveyardSnapshot = {
    id: repoFullName.toLowerCase(),
    repoFullName: repoMeta.full_name,
    displayName: parsed.repo,
    subtitle: `Live Exhumed (${targetCommits.length} commits)`,
    description: repoMeta.description || `Live Git archaeology snapshot of ${repoMeta.full_name}.`,
    defaultBranch: repoMeta.default_branch,
    source: 'github-live',
    minedAt: new Date().toISOString(),
    commitsScanned: targetCommits.length,
    tombstones,
    staleBranches,
    analytics,
  };

  await saveCachedSnapshot(snapshot);
  options?.onProgress?.(`Exhumed ${tombstones.length} tombstones from ${repoFullName}`, 100);
  return snapshot;
}
