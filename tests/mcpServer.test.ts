import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGitNecromancerServer } from '../mcp-server/index.js';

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
    expect(parsed.resurrectedCode).toContain('export class TokenBucketRateLimiter');
    expect(parsed.unifiedPatch).toContain('diff --git a/src/rate-limit/tokenBucket.ts');
  });
});
