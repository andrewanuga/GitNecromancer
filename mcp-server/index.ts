#!/usr/bin/env node
import { lstatSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, relative, resolve, sep } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { classifyMonumentKind } from '../src/core/graveyardLayout';
import { resurrectTombstone } from '../src/core/resurrectionEngine';
import type { GraveyardSnapshot, Tombstone } from '../src/core/types';
import { getShowcaseCryptById, SHOWCASE_CRYPTS } from '../src/data/crypts/index';
import { mineLocalGitRepository } from './localGitMiner';

/**
 * Builds a working-tree path collision predicate for a local Git repository root.
 * Uses `lstatSync` so existing regular files, directories, and symlinks (including
 * dangling symlinks) or file-blocking-directory ancestors are detected without following symlinks.
 */
export function createWorkingTreeExistenceChecker(
  repoRootInput: string,
): (normalizedTargetPath: string) => boolean {
  const rootPath = resolve(repoRootInput);

  return (normalizedTargetPath: string): boolean => {
    const candidate = resolve(rootPath, normalizedTargetPath);
    const rel = relative(rootPath, candidate);
    if (!rel || rel.startsWith('..') || rel.includes(`..${sep}`)) {
      // Treat out-of-root resolution as blocked
      return true;
    }

    try {
      lstatSync(candidate);
      return true;
    } catch {
      // Target itself does not exist; verify no ancestor segment is an existing non-directory file
    }

    let current = dirname(candidate);
    while (current.length >= rootPath.length && current !== dirname(current)) {
      if (current === rootPath) break;
      try {
        const st = lstatSync(current);
        if (!st.isDirectory()) {
          return true;
        }
      } catch {
        // Missing intermediate directories will be created by git apply
      }
      current = dirname(current);
    }

    return false;
  };
}

function resolveSnapshotWithContext(args: {
  repoPath?: string;
  cryptId?: string;
  maxCommits?: number;
}): { snapshot: GraveyardSnapshot; localRepoRoot?: string } {
  if (args.cryptId) {
    const crypt = getShowcaseCryptById(args.cryptId);
    if (!crypt) {
      const available = SHOWCASE_CRYPTS.map((c) => c.id).join(', ');
      throw new Error(`Unknown cryptId "${args.cryptId}". Available showcase crypts: ${available}`);
    }
    return { snapshot: crypt };
  }

  if (args.repoPath) {
    const resolvedRoot = resolve(args.repoPath);
    return {
      snapshot: mineLocalGitRepository(resolvedRoot, args.maxCommits ?? 40),
      localRepoRoot: resolvedRoot,
    };
  }

  // Try current working directory git repo first; fall back to default showcase crypt
  try {
    const cwdRoot = resolve(process.cwd());
    const localSnap = mineLocalGitRepository(cwdRoot, args.maxCommits ?? 40);
    if (localSnap.tombstones.length > 0) {
      return { snapshot: localSnap, localRepoRoot: cwdRoot };
    }
  } catch {
    // Fall through to showcase crypt
  }

  const defaultCryptId = process.env.GIT_NECROMANCER_DEFAULT_CRYPT || SHOWCASE_CRYPTS[0].id;
  return { snapshot: getShowcaseCryptById(defaultCryptId) ?? SHOWCASE_CRYPTS[0] };
}

function resolveSnapshot(args: {
  repoPath?: string;
  cryptId?: string;
  maxCommits?: number;
}): GraveyardSnapshot {
  return resolveSnapshotWithContext(args).snapshot;
}

function findTombstone(
  snapshot: GraveyardSnapshot,
  symbol: string,
  commit?: string,
): Tombstone | undefined {
  const symLower = symbol.trim().toLowerCase();
  const commitLower = commit?.trim().toLowerCase();

  return snapshot.tombstones.find((t) => {
    const symbolMatches =
      t.symbolName.toLowerCase() === symLower ||
      t.id.toLowerCase() === symLower ||
      t.filePath.toLowerCase().endsWith(symLower) ||
      t.symbolName.toLowerCase().includes(symLower);

    if (!symbolMatches) return false;
    if (!commitLower) return true;
    return (
      t.commitSha.toLowerCase().startsWith(commitLower) ||
      t.id.toLowerCase() === commitLower
    );
  });
}

export function createGitNecromancerServer(): McpServer {
  const server = new McpServer({
    name: 'git-necromancer',
    version: '1.0.0',
  });

  // Tool 1: list_tombstones
  server.tool(
    'list_tombstones',
    'List deleted files and AST-extracted dead symbols (tombstones, obelisks, mausoleums) from a local Git repository or pre-indexed showcase crypt.',
    {
      repoPath: z
        .string()
        .optional()
        .describe('Path to a local Git repository. Omit to inspect cwd or default showcase crypt.'),
      cryptId: z
        .string()
        .optional()
        .describe(
          'Pre-indexed showcase crypt ID (e.g. "vercel/next-legacy-crypt", "stripe/checkout-v2-catacombs", "tailwindlabs/jit-graveyard").',
        ),
      query: z
        .string()
        .optional()
        .describe('Optional substring filter matching symbol name, file path, author, or cause of death.'),
      directory: z.string().optional().describe('Optional directory/district prefix filter.'),
      maxCommits: z
        .number()
        .int()
        .min(1)
        .max(300)
        .optional()
        .describe('Maximum local git commits to scan (default 40, max 300).'),
    },
    async ({ repoPath, cryptId, query, directory, maxCommits }) => {
      const snapshot = resolveSnapshot({ repoPath, cryptId, maxCommits });
      let items = snapshot.tombstones;

      if (directory) {
        const dirLower = directory.toLowerCase();
        items = items.filter((t) => t.directory.toLowerCase().includes(dirLower));
      }

      if (query) {
        const q = query.toLowerCase();
        items = items.filter(
          (t) =>
            t.symbolName.toLowerCase().includes(q) ||
            t.filePath.toLowerCase().includes(q) ||
            t.author.toLowerCase().includes(q) ||
            t.causeOfDeath.toLowerCase().includes(q),
        );
      }

      const payload = {
        repository: snapshot.repoFullName,
        source: snapshot.source,
        totalMatches: items.length,
        analytics: {
          totalLinesBuried: snapshot.analytics.totalLinesBuried,
          staleBranchCount: snapshot.analytics.staleBranchCount,
          fogDensity: snapshot.analytics.fogDensity,
          mostLethalCommit: snapshot.analytics.mostLethalCommit,
        },
        tombstones: items.map((t) => ({
          id: t.id,
          symbolName: t.symbolName,
          symbolKind: t.symbolKind,
          monumentKind: classifyMonumentKind(t),
          filePath: t.filePath,
          directory: t.directory,
          commitSha: t.commitSha,
          author: t.author,
          deletedAt: t.deletedAt,
          linesDeleted: t.linesDeleted,
          complexityScore: t.complexityScore,
          referencedRecently: t.referencedRecently,
          causeOfDeath: t.causeOfDeath,
        })),
      };

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    },
  );

  // Tool 2: inspect_corpse
  server.tool(
    'inspect_corpse',
    'Perform a full autopsy on a buried symbol or deleted file, returning its cause-of-death commit epitaph, AST metrics, former imports, and exact deleted code.',
    {
      commit: z
        .string()
        .describe('Full or short Git commit SHA (or tombstone ID) where the symbol was buried.'),
      symbol: z.string().describe('Deleted symbol name (function, class, component, or module).'),
      repoPath: z.string().optional().describe('Optional local Git repository path.'),
      cryptId: z.string().optional().describe('Optional showcase crypt ID.'),
    },
    async ({ commit, symbol, repoPath, cryptId }) => {
      const snapshot = resolveSnapshot({ repoPath, cryptId });
      const tomb = findTombstone(snapshot, symbol, commit) ?? findTombstone(snapshot, symbol);

      if (!tomb) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `No tombstone found for symbol "${symbol}" at commit "${commit}" in ${snapshot.repoFullName}. Call list_tombstones first to view available corpses.`,
            },
          ],
        };
      }

      const autopsy = {
        repository: snapshot.repoFullName,
        id: tomb.id,
        symbolName: tomb.symbolName,
        symbolKind: tomb.symbolKind,
        monumentKind: classifyMonumentKind(tomb),
        filePath: tomb.filePath,
        directory: tomb.directory,
        commitSha: tomb.commitSha,
        parentSha: tomb.parentSha,
        author: tomb.author,
        deletedAt: tomb.deletedAt,
        causeOfDeath: tomb.causeOfDeath,
        linesDeleted: tomb.linesDeleted,
        complexityScore: tomb.complexityScore,
        formerImports: tomb.formerImports,
        referencedRecently: tomb.referencedRecently,
        referencedIssue: tomb.referencedIssue,
        deletedCode: tomb.code,
      };

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(autopsy, null, 2),
          },
        ],
      };
    },
  );

  // Tool 3: resurrect_symbol
  server.tool(
    'resurrect_symbol',
    'Resurrect a dead symbol from Git history into modernized, HEAD-compatible TypeScript following .kiro/steering/safe-resurrection-rules.md, returning code, migration notes, safety audit, and a unified .patch diff.',
    {
      symbol: z.string().describe('Name of the deleted symbol to resurrect.'),
      commit: z.string().optional().describe('Optional commit SHA to disambiguate matching symbols.'),
      targetHeadContext: z
        .string()
        .optional()
        .describe('Optional HEAD context: target TypeScript types, file path, or available module imports.'),
      repoPath: z.string().optional().describe('Optional local Git repository path.'),
      cryptId: z.string().optional().describe('Optional showcase crypt ID.'),
    },
    async ({ symbol, commit, targetHeadContext, repoPath, cryptId }) => {
      const { snapshot, localRepoRoot } = resolveSnapshotWithContext({ repoPath, cryptId });
      const tomb = findTombstone(snapshot, symbol, commit);

      if (!tomb) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Cannot resurrect "${symbol}": no matching corpse found in ${snapshot.repoFullName}.`,
            },
          ],
        };
      }

      const resurrection = resurrectTombstone(
        tomb,
        targetHeadContext,
        localRepoRoot
          ? { targetExists: createWorkingTreeExistenceChecker(localRepoRoot) }
          : undefined,
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                repository: snapshot.repoFullName,
                tombstoneId: resurrection.tombstoneId,
                symbolName: resurrection.symbolName,
                targetPath: resurrection.targetPath,
                summary: resurrection.summary,
                generatedBy: resurrection.generatedBy,
                safetyAudit: resurrection.safetyAudit,
                migrationNotes: resurrection.migrationNotes,
                resurrectedCode: resurrection.resurrectedCode,
                comparisonDiff: resurrection.comparisonDiff,
                applicablePatch: resurrection.applicablePatch,
                patchApplicability: resurrection.patchApplicability,
                unifiedPatch: resurrection.unifiedPatch,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  return server;
}

export interface HttpMcpServerHandle {
  server: Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

/**
 * Starts the GitNecromancer MCP server over Streamable HTTP transport (`POST/GET/DELETE /mcp`)
 * alongside a `GET /health` probe endpoint.
 */
export async function startHttpMcpServer(options?: {
  port?: number;
  host?: string;
}): Promise<HttpMcpServerHandle> {
  const host = options?.host ?? '127.0.0.1';
  const requestedPort = options?.port ?? Number(process.env.PORT || 3333);

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? `${host}:${requestedPort}`}`);

    if (reqUrl.pathname === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          server: 'git-necromancer',
          version: '1.0.0',
          transport: 'streamable-http',
          endpoint: '/mcp',
          tools: ['list_tombstones', 'inspect_corpse', 'resurrect_symbol'],
        }),
      );
      return;
    }

    if (reqUrl.pathname !== '/mcp') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found. Use /mcp for MCP Streamable HTTP or /health.' }));
      return;
    }

    const mcpServer = createGitNecromancerServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on('close', () => {
      void transport.close();
      void mcpServer.close();
    });

    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res);
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : 'Internal MCP server error',
            },
            id: null,
          }),
        );
      }
    }
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(requestedPort, host, () => {
      httpServer.off('error', reject);
      resolve();
    });
  });

  const addr = httpServer.address() as AddressInfo;
  const actualPort = addr.port;
  const url = `http://${host}:${actualPort}/mcp`;

  return {
    server: httpServer,
    port: actualPort,
    url,
    close: () =>
      new Promise<void>((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function parsePortArg(argv: string[]): number | undefined {
  const idx = argv.findIndex((a) => a === '--port' || a === '-p');
  if (idx >= 0 && argv[idx + 1]) {
    const parsed = Number(argv[idx + 1]);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535) {
      return parsed;
    }
  }
  return undefined;
}

// Only start transport when executed directly as CLI entry point
const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isMain) {
  const useHttp =
    process.argv.includes('--http') ||
    process.env.MCP_TRANSPORT?.toLowerCase() === 'http';

  if (useHttp) {
    const port = parsePortArg(process.argv);
    startHttpMcpServer({ port })
      .then((handle) => {
        console.error(`[git-necromancer-mcp] Streamable HTTP server listening at ${handle.url}`);
      })
      .catch((err) => {
        console.error('[git-necromancer-mcp] Fatal HTTP startup error:', err);
        process.exit(1);
      });
  } else {
    const server = createGitNecromancerServer();
    const transport = new StdioServerTransport();
    server.connect(transport).catch((err) => {
      console.error('[git-necromancer-mcp] Fatal startup error:', err);
      process.exit(1);
    });
  }
}
