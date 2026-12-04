import {
  getCachedSnapshot,
  type MineGitHubOptions,
  parseGitHubRepoInput,
  saveCachedSnapshot,
} from './gitMiner';
import type { GraveyardSnapshot } from './types';

/**
 * Mines a GitHub repository through the same-origin `/api/mine` server endpoint
 * (using fast treeless server-side `git clone` with zero GitHub REST rate-limit cost,
 * plus automatic server REST fallback), eliminating browser CORS/extension `Failed to fetch` errors.
 */
export async function mineRepositoryViaServer(
  repoInput: string,
  options?: MineGitHubOptions,
): Promise<GraveyardSnapshot> {
  const parsed = parseGitHubRepoInput(repoInput);
  if (!parsed) {
    throw new Error('Invalid repository format. Use "owner/repo" or a full GitHub URL.');
  }

  const repoFullName = `${parsed.owner}/${parsed.repo}`;
  const maxCommits = options?.maxCommits ?? 60;

  if (!options?.bypassCache) {
    const cached = await getCachedSnapshot(repoFullName);
    if (
      cached &&
      cached.tombstones.length > 0 &&
      (cached.commitsScanned ?? 0) >= maxCommits
    ) {
      options?.onProgress?.(
        `Summoned ${repoFullName} (${cached.commitsScanned ?? maxCommits} commits) from local cache`,
        100,
      );
      return cached;
    }
  }

  options?.onProgress?.(`Cloning & scanning ${repoFullName} (${maxCommits} commits)…`, 24);

  let progressPct = 24;
  const progressTimer =
    typeof window !== 'undefined'
      ? window.setInterval(() => {
          progressPct = Math.min(88, progressPct + 9);
          options?.onProgress?.(`Running AST autopsy on ${repoFullName}…`, progressPct);
        }, 650)
      : null;

  try {
    const res = await fetch('/api/mine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repoInput: repoFullName,
        token: options?.token,
        maxCommits,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      snapshot?: GraveyardSnapshot;
      error?: string;
    };

    if (!res.ok || !payload.snapshot) {
      throw new Error(payload.error || `Failed to mine ${repoFullName} (HTTP ${res.status}).`);
    }

    await saveCachedSnapshot(payload.snapshot);
    options?.onProgress?.(
      `Exhumed ${payload.snapshot.tombstones.length} tombstones from ${repoFullName}`,
      100,
    );
    return payload.snapshot;
  } finally {
    if (progressTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(progressTimer);
    }
  }
}
