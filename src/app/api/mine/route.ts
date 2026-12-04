import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import dns from 'node:dns';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { NextResponse } from 'next/server';

dns.setDefaultResultOrder('ipv4first');
import { analyzeCommitDiff, type CommitDiffInput, type DiffFileInput } from '@/core/astAutopsy';
import {
  computeCursedAnalytics,
  MAX_COMMIT_SCAN_DEPTH,
  parseGitHubRepoInput,
  STALE_BRANCH_THRESHOLD_DAYS,
} from '@/core/gitMiner';
import type { GraveyardSnapshot, StaleBranchGhost, Tombstone } from '@/core/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);
const SAFE_SEGMENT_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const MAX_TOMBSTONES_PER_SNAPSHOT = 500;
const COMMIT_SENTINEL = '___GN_COMMIT___';

interface MineRequestBody {
  repoInput?: string;
  token?: string;
  maxCommits?: number;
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

function tagDeletedDirectoryLeaders(files: DiffFileInput[], extracted: Tombstone[]): void {
  const removedPaths = files.filter((f) => f.status === 'removed').map((f) => f.filename);
  if (removedPaths.length < 3) return;

  const dirCounts = new Map<string, number>();
  for (const p of removedPaths) {
    const parts = p.split('/');
    if (parts.length >= 2) {
      const dir = parts.slice(0, -1).join('/');
      dirCounts.set(dir, (dirCounts.get(dir) ?? 0) + 1);
    }
  }

  const deletedDirPrefixes: string[] = [];
  for (const [dir, count] of dirCounts) {
    if (count >= 3) deletedDirPrefixes.push(dir);
  }
  if (deletedDirPrefixes.length === 0) return;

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

/**
 * Primary fast path: shallow bare `git clone` + single-pass `git log -p` on the server.
 * Consumes 0 GitHub REST API rate-limit requests and avoids all browser CORS / adblock issues.
 */
async function mineViaServerGitClone(
  owner: string,
  repo: string,
  maxCommits: number,
  token?: string,
): Promise<GraveyardSnapshot> {
  const repoFullName = `${owner}/${repo}`;
  const tmpRoot = mkdtempSync(join(tmpdir(), `gn-${randomUUID().slice(0, 8)}-`));
  const bareDir = join(tmpRoot, 'repo.git');

  const gitEnv: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: 'echo',
    GCM_INTERACTIVE: 'never',
  };

  const authArgs: string[] = [];
  if (token?.trim()) {
    const basic = Buffer.from(`x-access-token:${token.trim()}`, 'utf8').toString('base64');
    authArgs.push('-c', `http.https://github.com/.extraheader=AUTHORIZATION: basic ${basic}`);
  }

  try {
    await execFileAsync(
      'git',
      [
        ...authArgs,
        '-c',
        'credential.helper=',
        'clone',
        '--bare',
        '--single-branch',
        '--filter=blob:limit=128k',
        `--depth=${maxCommits + 1}`,
        `https://github.com/${owner}/${repo}.git`,
        bareDir,
      ],
      {
        env: gitEnv,
        timeout: 90_000,
        maxBuffer: 32 * 1024 * 1024,
      },
    );

    let defaultBranch = 'main';
    try {
      const { stdout: headRef } = await execFileAsync(
        'git',
        ['-C', bareDir, 'symbolic-ref', '--short', 'HEAD'],
        { env: gitEnv, timeout: 5_000 },
      );
      if (headRef.trim()) defaultBranch = headRef.trim();
    } catch {
      // Keep fallback 'main'
    }

    const { stdout: rawLog } = await execFileAsync(
      'git',
      [
        '--no-lazy-fetch',
        '-C',
        bareDir,
        'log',
        'HEAD',
        '-n',
        String(maxCommits),
        '-p',
        '--no-renames',
        '--unified=0',
        `--pretty=format:${COMMIT_SENTINEL}%H%x1f%P%x1f%an%x1f%aI%x1f%s`,
        '--',
        '*.ts',
        '*.tsx',
        '*.js',
        '*.jsx',
        '*.mjs',
        '*.cjs',
        '*.mts',
        '*.cts',
        '*.py',
        '*.go',
        '*.rs',
      ],
      {
        env: { ...gitEnv, GIT_NO_LAZY_FETCH: '1' },
        timeout: 30_000,
        maxBuffer: 64 * 1024 * 1024,
      },
    );

    const blocks = rawLog.split(COMMIT_SENTINEL).slice(1);
    const dedupedMap = new Map<string, Tombstone>();
    let commitsScanned = 0;

    for (const block of blocks) {
      const newlineIdx = block.indexOf('\n');
      const metaLine = (newlineIdx >= 0 ? block.slice(0, newlineIdx) : block).trim();
      const diffBody = newlineIdx >= 0 ? block.slice(newlineIdx + 1) : '';
      const [sha, parents, author, date, message] = metaLine.split('\x1f');
      if (!sha) continue;
      commitsScanned++;

      if (!diffBody.includes('diff --git ')) continue;
      const files = parseUnifiedGitDiff(diffBody);
      const parentSha = parents?.split(' ')[0] || undefined;

      const extracted = analyzeCommitDiff({
        commitSha: sha,
        parentSha,
        commitUrl: `https://github.com/${repoFullName}/commit/${sha}`,
        author: author || 'Unknown',
        date: date || new Date().toISOString(),
        message: message || 'Commit deletion',
        files,
      });

      tagDeletedDirectoryLeaders(files, extracted);

      for (const t of extracted) {
        if (!dedupedMap.has(t.id)) {
          dedupedMap.set(t.id, t);
        }
      }
    }

    // Stale remote branches inside the bare clone
    const staleBranches: StaleBranchGhost[] = [];
    try {
      const { stdout: rawBranches } = await execFileAsync(
        'git',
        [
          '-C',
          bareDir,
          'for-each-ref',
          '--format=%(refname:short)%x1f%(committerdate:iso-strict)%x1f%(authorname)%x1f%(subject)',
          'refs/heads/',
        ],
        { env: gitEnv, timeout: 6_000, maxBuffer: 4 * 1024 * 1024 },
      );
      const now = Date.now();
      for (const line of rawBranches.split(/\r?\n/).filter(Boolean)) {
        const [name, dateIso, author, subject] = line.split('\x1f');
        if (!name || name === defaultBranch) continue;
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

    const tombstones = Array.from(dedupedMap.values()).slice(0, MAX_TOMBSTONES_PER_SNAPSHOT);
    const analytics = computeCursedAnalytics(tombstones, staleBranches);

    return {
      id: repoFullName.toLowerCase(),
      repoFullName,
      displayName: repo,
      subtitle: `Live Exhumed (${commitsScanned} commits)`,
      description: `Live Git archaeology snapshot of ${repoFullName}.`,
      defaultBranch,
      source: 'github-live',
      minedAt: new Date().toISOString(),
      commitsScanned,
      tombstones,
      staleBranches,
      analytics,
    };
  } finally {
    try {
      rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  }
}

/**
 * Fallback server-side GitHub REST API miner for serverless environments without `git` binary.
 */
async function mineViaServerRestApi(
  owner: string,
  repo: string,
  maxCommits: number,
  token?: string,
): Promise<GraveyardSnapshot> {
  const repoFullName = `${owner}/${repo}`;
  const effectiveToken = token?.trim() || process.env.GITHUB_TOKEN?.trim();
  const cappedCommits = effectiveToken ? maxCommits : Math.min(maxCommits, 30);

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GitNecromancer/1.0',
  };
  if (effectiveToken) {
    headers.Authorization = `Bearer ${effectiveToken}`;
  }

  const ghFetch = async <T>(url: string): Promise<T> => {
    const res = await fetch(url, { headers, cache: 'no-store' });
    if (res.status === 403 || res.status === 429) {
      const remaining = res.headers.get('x-ratelimit-remaining');
      if (remaining === '0' || res.status === 429) {
        throw new Error(
          'GitHub API rate limit reached (60 req/hr without token). Add a GitHub Personal Access Token to continue scanning.',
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

  const repoMeta = await ghFetch<{
    full_name: string;
    description: string | null;
    default_branch: string;
  }>(`https://api.github.com/repos/${owner}/${repo}`);

  type GhCommitItem = {
    sha: string;
    html_url: string;
    parents: Array<{ sha: string }>;
    commit: { message: string; author: { name: string; date: string } };
    author: { login: string } | null;
  };

  const commits: GhCommitItem[] = [];
  const totalPages = Math.ceil(cappedCommits / 100);
  for (let page = 1; page <= totalPages; page++) {
    const remaining = cappedCommits - commits.length;
    if (remaining <= 0) break;
    const perPage = Math.min(100, remaining);
    const pageItems = await ghFetch<GhCommitItem[]>(
      `https://api.github.com/repos/${owner}/${repo}/commits?per_page=${perPage}&page=${page}`,
    );
    commits.push(...pageItems);
    if (pageItems.length < perPage) break;
  }

  const targetCommits = commits.slice(0, cappedCommits);
  const dedupedMap = new Map<string, Tombstone>();
  const batchSize = effectiveToken ? 6 : 3;

  for (let i = 0; i < targetCommits.length; i += batchSize) {
    const batch = targetCommits.slice(i, i + batchSize);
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
          }>(`https://api.github.com/repos/${owner}/${repo}/commits/${c.sha}`);
        } catch {
          return null;
        }
      }),
    );

    for (const detail of details) {
      if (!detail?.files) continue;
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
      tagDeletedDirectoryLeaders(files, extracted);
      for (const t of extracted) {
        if (!dedupedMap.has(t.id)) dedupedMap.set(t.id, t);
      }
    }
  }

  const tombstones = Array.from(dedupedMap.values()).slice(0, MAX_TOMBSTONES_PER_SNAPSHOT);
  const staleBranches: StaleBranchGhost[] = [];
  const analytics = computeCursedAnalytics(tombstones, staleBranches);

  return {
    id: repoFullName.toLowerCase(),
    repoFullName: repoMeta.full_name,
    displayName: repo,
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
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as MineRequestBody;
    const rawRepo = body.repoInput?.trim() ?? '';
    const parsed = parseGitHubRepoInput(rawRepo);

    if (
      !parsed ||
      !SAFE_SEGMENT_RE.test(parsed.owner) ||
      !SAFE_SEGMENT_RE.test(parsed.repo) ||
      parsed.owner === '.' ||
      parsed.owner === '..' ||
      parsed.repo === '.' ||
      parsed.repo === '..' ||
      parsed.owner.startsWith('-') ||
      parsed.repo.startsWith('-')
    ) {
      return NextResponse.json(
        { error: 'Invalid repository format. Use "owner/repo" or a full GitHub URL.' },
        { status: 400 },
      );
    }

    const maxCommits = Math.min(
      MAX_COMMIT_SCAN_DEPTH,
      Math.max(5, Number(body.maxCommits) || 60),
    );
    const token = body.token?.trim() || undefined;

    let snapshot: GraveyardSnapshot;
    try {
      snapshot = await mineViaServerGitClone(parsed.owner, parsed.repo, maxCommits, token);
    } catch (gitErr: unknown) {
      const stderr =
        gitErr && typeof gitErr === 'object' && 'stderr' in gitErr
          ? String((gitErr as { stderr?: unknown }).stderr ?? '')
          : gitErr instanceof Error
            ? gitErr.message
            : '';

      if (
        /repository .* not found|authentication failed|could not read username|terminal prompts disabled/i.test(
          stderr,
        )
      ) {
        return NextResponse.json(
          {
            error: `Repository "${parsed.owner}/${parsed.repo}" was not found or is private. Check the owner/repo spelling or attach a GitHub token for private access.`,
          },
          { status: 404 },
        );
      }

      // If `git` CLI is unavailable in the runtime, fall back to server-side GitHub REST API
      snapshot = await mineViaServerRestApi(parsed.owner, parsed.repo, maxCommits, token);
    }

    if (snapshot.tombstones.length === 0) {
      return NextResponse.json(
        {
          error: `No substantial code deletions were detected in the last ${snapshot.commitsScanned ?? maxCommits} commits of ${snapshot.repoFullName}. Try increasing commit scan depth (e.g. 200 commits) or testing a repository with deleted functions.`,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({ snapshot });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Failed to mine GitHub repository.';
    const safeMsg = rawMsg.replace(/basic\s+[A-Za-z0-9+/=]+/gi, '[REDACTED]');
    return NextResponse.json({ error: safeMsg }, { status: 500 });
  }
}
