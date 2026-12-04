import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import {
  analyzeCommitDiff,
  parseUnifiedGitDiff,
  tagDeletedDirectoryLeaders,
} from '../src/core/astAutopsy';
import { computeCursedAnalytics, STALE_BRANCH_THRESHOLD_DAYS } from '../src/core/gitMiner';
import type { GraveyardSnapshot, StaleBranchGhost, Tombstone } from '../src/core/types';

const execFileAsync = promisify(execFile);

async function runGit(repoPath: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', ['-C', repoPath, ...args], {
    encoding: 'utf8',
    maxBuffer: 24 * 1024 * 1024,
  });
  return stdout;
}

/**
 * Mines a local Git repository directly using the `git` CLI and AST autopsy engine.
 * Runs fully asynchronously — does not block the Node event loop during `git show` calls.
 */
export async function mineLocalGitRepository(
  repoPathInput: string,
  maxCommits = 40,
): Promise<GraveyardSnapshot> {
  const repoPath = resolve(repoPathInput);
  if (!existsSync(repoPath)) {
    throw new Error(`Local repository path does not exist: ${repoPath}`);
  }

  // Verify valid git repo
  await runGit(repoPath, ['rev-parse', '--is-inside-work-tree']);

  const capped = Math.min(300, Math.max(1, maxCommits));
  const rawLog = await runGit(repoPath, [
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
      rawDiff = await runGit(repoPath, [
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

    tagDeletedDirectoryLeaders(files, extracted);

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
    const headBranch = (
      await runGit(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD'])
    ).trim();
    const rawBranches = await runGit(repoPath, [
      'for-each-ref',
      '--format=%(refname:short)%x1f%(committerdate:iso-strict)%x1f%(authorname)%x1f%(subject)',
      'refs/heads/',
    ]);
    const now = Date.now();
    for (const line of rawBranches.split(/\r?\n/).filter(Boolean)) {
      const [name, dateIso, branchAuthor, subject] = line.split('\x1f');
      if (!name || name === headBranch) continue;
      const ageDays = Math.floor((now - Date.parse(dateIso)) / 86_400_000);
      if (ageDays > STALE_BRANCH_THRESHOLD_DAYS) {
        staleBranches.push({
          name,
          lastCommitDate: dateIso,
          ageDays,
          author: branchAuthor || 'Unknown',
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
