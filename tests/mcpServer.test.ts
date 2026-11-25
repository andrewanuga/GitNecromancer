import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGitNecromancerServer, startHttpMcpServer } from '../mcp-server/index';

describe('Kiro MCP Server (git-necromancer) Protocol Integration', () => {
  let client: Client;
  const server = createGitNecromancerServer();

  beforeAll(async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'kiro-test-client', version: '1.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  });

  afterAll(async () => {
    await client.close();
    await server.close();
  });

  it('registers the exact 3 MCP tools defined in .kiro/specs/mcp-resurrection-protocol.md', async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(['inspect_corpse', 'list_tombstones', 'resurrect_symbol']);
  });

  it('lists tombstones from a showcase crypt with query filtering and accepts maxCommits up to 300', async () => {
    const result = await client.callTool({
      name: 'list_tombstones',
      arguments: {
        cryptId: 'stripe/checkout-v2-catacombs',
        query: 'TokenBucket',
        maxCommits: 300,
      },
    });

    const content = result.content as Array<{ type: string; text: string }>;
    const parsed = JSON.parse(content[0].text);
    expect(parsed.repository).toBe('stripe/checkout-v2-catacombs');
    expect(parsed.totalMatches).toBe(1);
    expect(parsed.tombstones[0].symbolName).toBe('TokenBucketRateLimiter');
  });

  it('inspects a buried corpse and returns full autopsy metadata + source code', async () => {
    const result = await client.callTool({
      name: 'inspect_corpse',
      arguments: {
        cryptId: 'vercel/next-legacy-crypt',
        commit: '9a4f21c8',
        symbol: 'loadGetInitialProps',
      },
    });

    const content = result.content as Array<{ type: string; text: string }>;
    const parsed = JSON.parse(content[0].text);
    expect(parsed.symbolName).toBe('loadGetInitialProps');
    expect(parsed.causeOfDeath).toContain('getInitialProps');
    expect(parsed.deletedCode).toContain('async function loadGetInitialProps');
  });

  it('resurrects a dead symbol with safe-resurrection audit and git unified patch', async () => {
    const result = await client.callTool({
      name: 'resurrect_symbol',
      arguments: {
        cryptId: 'stripe/checkout-v2-catacombs',
        symbol: 'TokenBucketRateLimiter',
      },
    });

    const content = result.content as Array<{ type: string; text: string }>;
    const parsed = JSON.parse(content[0].text);
    expect(parsed.symbolName).toBe('TokenBucketRateLimiter');
    expect(parsed.safetyAudit.errorHandlingPreserved).toBe(true);
    expect(parsed.safetyAudit.noSpeculativeImports).toBe(true);
    expect(resurrectedCodeCheck(parsed.resurrectedCode)).toBe(true);
    expect(parsed.unifiedPatch).toContain('diff --git a/src/rate-limit/tokenBucket.ts');
  });

  it('serves the MCP protocol over Streamable HTTP (/mcp) and exposes GET /health', async () => {
    const httpHandle = await startHttpMcpServer({ port: 0, host: '127.0.0.1' });
    const httpClient = new Client({ name: 'kiro-http-test-client', version: '1.0.0' });

    try {
      const healthRes = await fetch(`http://127.0.0.1:${httpHandle.port}/health`);
      expect(healthRes.status).toBe(200);
      const healthJson = (await healthRes.json()) as { status: string; tools: string[] };
      expect(healthJson.status).toBe('ok');
      expect(healthJson.tools).toEqual(['list_tombstones', 'inspect_corpse', 'resurrect_symbol']);

      const transport = new StreamableHTTPClientTransport(new URL(httpHandle.url));
      await httpClient.connect(transport);

      const { tools } = await httpClient.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        'inspect_corpse',
        'list_tombstones',
        'resurrect_symbol',
      ]);

      const res = await httpClient.callTool({
        name: 'resurrect_symbol',
        arguments: {
          cryptId: 'stripe/checkout-v2-catacombs',
          symbol: 'TokenBucketRateLimiter',
        },
      });
      const content = res.content as Array<{ type: string; text: string }>;
      const parsed = JSON.parse(content[0].text);
      expect(parsed.symbolName).toBe('TokenBucketRateLimiter');
      expect(parsed.safetyAudit.errorHandlingPreserved).toBe(true);
    } finally {
      await httpClient.close();
      await httpHandle.close();
    }
  });
});

function resurrectedCodeCheck(code: string): boolean {
  return code.includes('export class TokenBucketRateLimiter');
}
