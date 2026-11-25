import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyzeCommitDiff, type DiffFileInput } from '../src/core/astAutopsy';
import { computeCursedAnalytics, STALE_BRANCH_THRESHOLD_DAYS } from '../src/core/gitMiner';
import type { GraveyardSnapshot, StaleBranchGhost, Tombstone } from '../src/core/types';

function runGit(repoPath: string, args: string[]): string {
  return execFileSync('git', ['-C', repoPath, ...args], {
    encoding: 'utf8',
    maxBuffer: 24 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function parseUnifiedGitDiff(rawDiff: string): DiffFileInput[] {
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
 * Mines a local Git repository directly using the `git` CLI and AST autopsy engine.
 */
export function mineLocalGitRepository(repoPathInput: string, maxCommits = 40): GraveyardSnapshot {
  const repoPath = resolve(repoPathInput);
  if (!existsSync(repoPath)) {
    throw new Error(`Local repository path does not exist: ${repoPath}`);
  }

  // Verify valid git repo
  runGit(repoPath, ['rev-parse', '--is-inside-work-tree']);

  const capped = Math.min(300, Math.max(1, maxCommits));
  const rawLog = runGit(repoPath, [
    'log',
    `-n`,
    String(capped),
    '--pretty=format:%H%x1f%P%x1f%an%x1f%aI%x1f%s',
  ]);

  const commitRows = rawLog
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const tombstones: Tombstone[] = [];
  const seenIds = new Set<string>();

  for (const row of commitRows) {
    const [sha, parents, author, date, message] = row.split('\x1f');
    if (!sha) continue;
    const parentSha = parents?.split(' ')[0] || undefined;

    let rawDiff = '';
    try {
      rawDiff = runGit(repoPath, [
        'show',
        '--format=',
        '--find-renames=80%',
        '--unified=0',
        sha,
      ]);
    } catch {
      continue;
    }

    const files = parseUnifiedGitDiff(rawDiff);
    const extracted = analyzeCommitDiff({
      commitSha: sha,
      parentSha,
      author: author || 'Unknown',
      date: date || new Date().toISOString(),
      message: message || 'Commit deletion',
      files,
    });

    for (const item of extracted) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        tombstones.push(item);
      }
    }
  }

  // Inspect stale local branches
  const staleBranches: StaleBranchGhost[] = [];
  try {
    const headBranch = runGit(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    const rawBranches = runGit(repoPath, [
      'for-each-ref',
      '--format=%(refname:short)%x1f%(committerdate:iso-strict)%x1f%(authorname)%x1f%(subject)',
      'refs/heads/',
    ]);
    const now = Date.now();
    for (const line of rawBranches.split(/\r?\n/).filter(Boolean)) {
      const [name, dateIso, author, subject] = line.split('\x1f');
      if (!name || name === headBranch) continue;
      const ageDays = Math.floor((now - Date.parse(dateIso)) / 86_400_000);
      if (ageDays > STALE_BRANCH_THRESHOLD_DAYS) {
        staleBranches.push({
          name,
          lastCommitDate: dateIso,
          ageDays,
          author: author || 'Unknown',
          lastCommitMessage: subject || 'Abandoned branch',
        });
      }
    }
  } catch {
    // Non-fatal
  }

  const repoName = repoPath.split(/[\\/]/).pop() || 'local-repo';
  return {
    id: `local/${repoName}`,
    repoFullName: `local/${repoName}`,
    displayName: repoName,
    subtitle: 'Local Git Crypt',
    description: `Local Git archaeology snapshot mined from ${repoPath}`,
    defaultBranch: 'HEAD',
    source: 'local-git',
    minedAt: new Date().toISOString(),
    commitsScanned: commitRows.length,
    tombstones,
    staleBranches,
    analytics: computeCursedAnalytics(tombstones, staleBranches),
  };
}
