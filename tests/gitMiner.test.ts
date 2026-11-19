import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_COMMIT_SCAN_DEPTH, mineGitHubRepository } from '../src/core/gitMiner.js';

describe('GitHub Live Miner — 300-Commit Pagination', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('paginates across 3 pages (100 commits/page) up to 300 commits', async () => {
    expect(MAX_COMMIT_SCAN_DEPTH).toBe(300);

    const requestedCommitPages: number[] = [];

    const mockFetch = vi.fn(async (url: string) => {
      if (url.endsWith('/repos/acme/crypt')) {
        return new Response(
          JSON.stringify({
            full_name: 'acme/crypt',
            description: 'Test repo',
            default_branch: 'main',
          }),
          { status: 200 },
        );
      }

      const pageMatch = url.match(/\/commits\?per_page=(\d+)&page=(\d+)/);
      if (pageMatch) {
        const perPage = Number(pageMatch[1]);
        const page = Number(pageMatch[2]);
        requestedCommitPages.push(page);

        const batch = Array.from({ length: perPage }, (_, idx) => {
          const n = (page - 1) * 100 + idx;
          const sha = `a${n.toString(16).padStart(11, '0')}`;
          return {
            sha,
            html_url: `https://github.com/acme/crypt/commit/${sha}`,
            parents: [],
            commit: {
              message: `chore: delete legacy helper ${n}`,
              author: { name: 'Reaper', date: '2025-06-01T00:00:00Z' },
            },
            author: { login: 'reaper' },
          };
        });
        return new Response(JSON.stringify(batch), { status: 200 });
      }

      if (url.includes('/branches?')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }

      const detailMatch = url.match(/\/commits\/([0-9a-f]+)$/);
      if (detailMatch) {
        const sha = detailMatch[1];
        const isFirst = sha === 'a00000000000';
        return new Response(
          JSON.stringify({
            sha,
            html_url: `https://github.com/acme/crypt/commit/${sha}`,
            parents: [],
            commit: {
              message: `chore: remove obsolete fn ${sha}`,
              author: { name: 'Reaper', date: '2025-06-01T00:00:00Z' },
            },
            author: { login: 'reaper' },
            files: isFirst
              ? [
                  {
                    filename: 'src/utils/buried.ts',
                    status: 'removed',
                    deletions: 5,
                    additions: 0,
                    patch: [
                      '@@ -1,5 +0,0 @@',
                      '-export function buriedHelper(x: number) {',
                      '-  if (x < 0) throw new Error("bad");',
                      '-  return x * 2;',
                      '-}',
                    ].join('\n'),
                  },
                ]
              : [],
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', mockFetch);

    const snapshot = await mineGitHubRepository('acme/crypt', {
      token: 'ghp_test_token',
      maxCommits: 300,
      bypassCache: true,
    });

    expect(requestedCommitPages).toEqual([1, 2, 3]);
    expect(snapshot.commitsScanned).toBe(300);
    expect(snapshot.tombstones).toHaveLength(1);
    expect(snapshot.tombstones[0].symbolName).toBe('buriedHelper');
  });
});
