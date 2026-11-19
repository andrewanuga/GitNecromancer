import { computeCursedAnalytics } from '../../core/gitMiner.js';
import type { GraveyardSnapshot, StaleBranchGhost, Tombstone } from '../../core/types.js';

const tombstones: Tombstone[] = [
  {
    id: 'str-token-bucket',
    symbolName: 'TokenBucketRateLimiter',
    symbolKind: 'class',
    filePath: 'src/rate-limit/tokenBucket.ts',
    directory: 'src/rate-limit',
    commitSha: 'f19c82a4e0b317d6',
    parentSha: 'e08b7193d9a206c5',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/f19c82a4',
    author: 'Elena Rostova',
    authorHandle: 'erostova',
    deletedAt: '2025-04-08T15:30:00Z',
    causeOfDeath: 'refactor(edge): move per-merchant token bucket rate limiter to Envoy sidecar',
    linesDeleted: 156,
    complexityScore: 11,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#4412 — Need in-process rate limiter for local CLI webhook replay',
    formerImports: [],
    code: `class TokenBucketRateLimiter {
  constructor(capacity, refillPerSecond) {
    if (capacity <= 0 || refillPerSecond <= 0) {
      throw new RangeError('Capacity and refill rate must be positive numbers');
    }
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.buckets = new Map();
  }

  consume(merchantKey, cost) {
    var tokensNeeded = cost || 1;
    var now = Date.now();
    var state = this.buckets.get(merchantKey) || { tokens: this.capacity, lastRefill: now };
    var elapsedSec = (now - state.lastRefill) / 1000;
    state.tokens = Math.min(this.capacity, state.tokens + elapsedSec * this.refillPerSecond);
    state.lastRefill = now;

    if (state.tokens < tokensNeeded) {
      this.buckets.set(merchantKey, state);
      return { allowed: false, retryAfterMs: Math.ceil(((tokensNeeded - state.tokens) / this.refillPerSecond) * 1000) };
    }
    state.tokens -= tokensNeeded;
    this.buckets.set(merchantKey, state);
    return { allowed: true, remaining: Math.floor(state.tokens) };
  }
}

module.exports = { TokenBucketRateLimiter };`,
    precomputedResurrection: {
      summary: 'Resurrected `TokenBucketRateLimiter` with strict TypeScript generics, bounded LRU eviction to prevent memory leaks, and injectable clock for deterministic unit tests.',
      targetPath: 'src/resurrected/rate-limit/tokenBucket.ts',
      resurrectedCode: `export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterMs: number;
}

interface BucketState {
  tokens: number;
  lastRefill: number;
}

export interface TokenBucketOptions {
  capacity: number;
  refillPerSecond: number;
  maxTrackedKeys?: number;
  now?: () => number;
}

export class TokenBucketRateLimiter {
  private readonly capacity: number;
  private readonly refillPerSecond: number;
  private readonly maxTrackedKeys: number;
  private readonly now: () => number;
  private readonly buckets = new Map<string, BucketState>();

  constructor(options: TokenBucketOptions) {
    if (options.capacity <= 0 || options.refillPerSecond <= 0) {
      throw new RangeError('Capacity and refill rate must be positive numbers');
    }
    this.capacity = options.capacity;
    this.refillPerSecond = options.refillPerSecond;
    this.maxTrackedKeys = options.maxTrackedKeys ?? 10_000;
    this.now = options.now ?? Date.now;
  }

  consume(merchantKey: string, cost = 1): RateLimitDecision {
    if (cost <= 0) {
      throw new RangeError('Token consumption cost must be positive');
    }
    const timestamp = this.now();
    const existing = this.buckets.get(merchantKey);
    const state: BucketState = existing ?? {
      tokens: this.capacity,
      lastRefill: timestamp,
    };

    const elapsedSec = Math.max(0, (timestamp - state.lastRefill) / 1000);
    state.tokens = Math.min(this.capacity, state.tokens + elapsedSec * this.refillPerSecond);
    state.lastRefill = timestamp;

    // Refresh insertion order for bounded eviction
    this.buckets.delete(merchantKey);
    if (this.buckets.size >= this.maxTrackedKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }

    if (state.tokens < cost) {
      this.buckets.set(merchantKey, state);
      const deficit = cost - state.tokens;
      return {
        allowed: false,
        remaining: Math.floor(state.tokens),
        retryAfterMs: Math.ceil((deficit / this.refillPerSecond) * 1000),
      };
    }

    state.tokens -= cost;
    this.buckets.set(merchantKey, state);
    return {
      allowed: true,
      remaining: Math.floor(state.tokens),
      retryAfterMs: 0,
    };
  }
}`,
      migrationNotes: [
        'Converted CommonJS class export to strict TypeScript ES module.',
        'Preserved `RangeError` guard on constructor parameters and added cost validation.',
        'Added bounded `maxTrackedKeys` LRU cap and injectable `now()` clock for deterministic testing.',
        'Unified return shape (`RateLimitDecision`) so callers never branch on optional fields.',
      ],
      safetyAudit: {
        errorHandlingPreserved: true,
        noSpeculativeImports: true,
        typesModernized: true,
        steeringDoc: '.kiro/steering/safe-resurrection-rules.md',
      },
      generatedBy: 'kiro-mcp-precomputed',
    },
  },
  {
    id: 'str-csv-payout',
    symbolName: 'serializePayoutCsv',
    symbolKind: 'function',
    filePath: 'src/exports/csvPayoutSerializer.ts',
    directory: 'src/exports',
    commitSha: 'a84e31d7b2c590f1',
    parentSha: '973d20c6a1b489e0',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/a84e31d7',
    author: 'Marcus Vance',
    authorHandle: 'mvance',
    deletedAt: '2025-01-17T10:45:00Z',
    causeOfDeath: 'chore(reporting): remove legacy CSV payout serializer after Parquet warehouse migration',
    linesDeleted: 92,
    complexityScore: 9,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#4890 — Accounting dashboard needs RFC-4180 CSV export with formula neutralization',
    formerImports: [],
    code: `function escapeCell(value) {
  var str = value == null ? '' : String(value);
  if (/^[=+\\-@]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\\n\\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export function serializePayoutCsv(rows) {
  if (!Array.isArray(rows)) {
    throw new TypeError('Payout rows must be an array');
  }
  var headers = ['payout_id', 'currency', 'amount_minor', 'status', 'arrival_date'];
  var lines = [headers.join(',')];
  for (var row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(','));
  }
  return lines.join('\\r\\n') + '\\r\\n';
}`,
    precomputedResurrection: {
      summary: 'Modernized `serializePayoutCsv` with typed `PayoutRecord` schema while preserving CSV formula-injection neutralization (`=`, `+`, `-`, `@`).',
      targetPath: 'src/resurrected/exports/csvPayoutSerializer.ts',
      resurrectedCode: `export interface PayoutRecord {
  readonly payout_id: string;
  readonly currency: string;
  readonly amount_minor: number;
  readonly status: 'paid' | 'pending' | 'in_transit' | 'canceled' | 'failed';
  readonly arrival_date: string;
}

const PAYOUT_HEADERS: ReadonlyArray<keyof PayoutRecord> = [
  'payout_id',
  'currency',
  'amount_minor',
  'status',
  'arrival_date',
];

function escapeCsvCell(value: unknown): string {
  let str = value == null ? '' : String(value);
  // Neutralize spreadsheet formula injection (OWASP CSV guidance)
  if (/^[=+\\-@]/.test(str)) {
    str = \`'\${str}\`;
  }
  if (/[",\\n\\r]/.test(str)) {
    return \`"\${str.replace(/"/g, '""')}"\`;
  }
  return str;
}

export function serializePayoutCsv(rows: ReadonlyArray<PayoutRecord>): string {
  if (!Array.isArray(rows)) {
    throw new TypeError('Payout rows must be an array');
  }
  const lines: string[] = [PAYOUT_HEADERS.join(',')];
  for (const row of rows) {
    lines.push(PAYOUT_HEADERS.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return \`\${lines.join('\\r\\n')}\\r\\n\`;
}`,
      migrationNotes: [
        'Added strict `PayoutRecord` interface and `ReadonlyArray` inputs.',
        'Preserved `TypeError` runtime guard and OWASP spreadsheet formula neutralization.',
        'Eliminated all `var` declarations in favor of `const`/`let`.',
      ],
      safetyAudit: {
        errorHandlingPreserved: true,
        noSpeculativeImports: true,
        typesModernized: true,
        steeringDoc: '.kiro/steering/safe-resurrection-rules.md',
      },
      generatedBy: 'kiro-mcp-precomputed',
    },
  },
  {
    id: 'str-3ds1-mausoleum',
    symbolName: '3ds1-redirect-mausoleum',
    symbolKind: 'directory',
    filePath: 'src/payments/3ds1/redirectFlow.ts',
    directory: 'src/payments',
    commitSha: '9c11d4f8a0b234e5',
    parentSha: '8b00c3e79f1234d4',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/9c11d4f8',
    author: 'Elena Rostova',
    authorHandle: 'erostova',
    deletedAt: '2023-10-15T12:00:00Z',
    causeOfDeath: 'The Great Purge: sunset 3D Secure 1.0 directory after Visa/Mastercard EOL (#3120)',
    linesDeleted: 518,
    complexityScore: 24,
    language: 'typescript',
    referencedRecently: false,
    isDeletedDirectory: true,
    formerImports: ['crypto', '../session/store'],
    code: `// Directory Mausoleum: src/payments/3ds1/* (9 files buried)
export async function initiateThreeDS1Redirect(intent, returnUrl) {
  if (!intent || !intent.acsUrl || !intent.paReq) {
    throw new Error('Incomplete 3DS1 challenge payload from issuer ACS');
  }
  var formFields = {
    PaReq: intent.paReq,
    TermUrl: returnUrl,
    MD: intent.merchantData,
  };
  return { method: 'POST', action: intent.acsUrl, fields: formFields };
}`,
  },
  {
    id: 'str-xml-webhook',
    symbolName: 'parseLegacyXmlWebhook',
    symbolKind: 'function',
    filePath: 'src/webhooks/xmlEventParser.ts',
    directory: 'src/webhooks',
    commitSha: 'd302f1a8c4e910b7',
    parentSha: 'c201e097b3d809a6',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/d302f1a8',
    author: 'Priya Nair',
    authorHandle: 'pnair',
    deletedAt: '2024-05-22T09:15:00Z',
    causeOfDeath: 'security(webhooks): drop SOAP/XML webhook parser to eliminate XXE attack surface',
    linesDeleted: 238,
    complexityScore: 15,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['crypto'],
    code: `export function parseLegacyXmlWebhook(rawXml, expectedSignature) {
  if (!rawXml || rawXml.includes('<!DOCTYPE') || rawXml.includes('<!ENTITY')) {
    throw new Error('Blocked unsafe XML DOCTYPE/ENTITY declaration');
  }
  if (!expectedSignature) {
    throw new Error('Missing HMAC webhook signature');
  }
  var eventType = (rawXml.match(/<EventType>([^<]+)<\\/EventType>/) || [])[1];
  var chargeId = (rawXml.match(/<ChargeId>([^<]+)<\\/ChargeId>/) || [])[1];
  if (!eventType || !chargeId) {
    throw new Error('Malformed XML webhook envelope');
  }
  return { eventType, chargeId };
}`,
  },
  {
    id: 'str-idempotency-lock',
    symbolName: 'acquireIdempotencyLock',
    symbolKind: 'function',
    filePath: 'src/payments/idempotencyLock.ts',
    directory: 'src/payments',
    commitSha: 'b44a90c12d3e45f6',
    parentSha: 'a3398fb01c2d34e5',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/b44a90c1',
    author: 'Elena Rostova',
    authorHandle: 'erostova',
    deletedAt: '2025-08-19T20:10:00Z',
    causeOfDeath: 'refactor(payments): replace Redis Lua idempotency lock with Postgres advisory locks',
    linesDeleted: 208,
    complexityScore: 13,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#5109 — Edge worker needs lightweight idempotency guard',
    formerImports: ['crypto'],
    code: `export async function acquireIdempotencyLock(store, key, ttlSeconds) {
  if (!key || key.length > 255) {
    throw new Error('Idempotency-Key must be 1..255 characters');
  }
  try {
    var acquired = await store.setIfNotExists('idem:' + key, 'LOCKED', ttlSeconds || 86400);
    if (!acquired) {
      return { locked: false, existingResponse: await store.get('idem:res:' + key) };
    }
    return { locked: true, existingResponse: null };
  } catch (err) {
    throw new Error('Idempotency store unavailable: ' + err.message);
  }
}`,
  },
  {
    id: 'str-currency-round',
    symbolName: 'bankersRoundMinorUnit',
    symbolKind: 'function',
    filePath: 'src/payments/currencyRounding.ts',
    directory: 'src/payments',
    commitSha: '77e2c1a90b8d43f2',
    parentSha: '66d1b0989a7c32e1',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/77e2c1a9',
    author: 'Marcus Vance',
    authorHandle: 'mvance',
    deletedAt: '2024-09-03T16:50:00Z',
    causeOfDeath: 'refactor(fx): delegate half-to-even rounding to Rust ledger service',
    linesDeleted: 74,
    complexityScore: 6,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export function bankersRoundMinorUnit(amount) {
  if (!Number.isFinite(amount)) {
    throw new RangeError('Currency amount must be finite');
  }
  var floor = Math.floor(amount);
  var diff = amount - floor;
  if (Math.abs(diff - 0.5) < 1e-12) {
    return floor % 2 === 0 ? floor : floor + 1;
  }
  return Math.round(amount);
}`,
  },
  {
    id: 'str-retry-backoff',
    symbolName: 'computeWebhookRetryDelay',
    symbolKind: 'function',
    filePath: 'src/webhooks/retrySchedule.ts',
    directory: 'src/webhooks',
    commitSha: '31b8d4e92a1c60f8',
    parentSha: '20a7c3d8190b59e7',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/31b8d4e9',
    author: 'Priya Nair',
    authorHandle: 'pnair',
    deletedAt: '2023-08-27T11:33:00Z',
    causeOfDeath: 'chore(webhooks): replace custom jittered retry schedule with Temporal workflow backoff',
    linesDeleted: 62,
    complexityScore: 5,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export function computeWebhookRetryDelay(attempt, baseMs, maxMs) {
  if (attempt < 0) throw new RangeError('Attempt must be non-negative');
  var exp = Math.min(maxMs || 3600000, (baseMs || 1000) * Math.pow(2, attempt));
  var jitter = Math.floor(exp * 0.25 * Math.random());
  return exp + jitter;
}`,
  },
  {
    id: 'str-sliding-window',
    symbolName: 'SlidingWindowQuotaCounter',
    symbolKind: 'class',
    filePath: 'src/rate-limit/slidingWindow.ts',
    directory: 'src/rate-limit',
    commitSha: 'f19c82a4e0b317d6',
    parentSha: 'e08b7193d9a206c5',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/f19c82a4',
    author: 'Elena Rostova',
    authorHandle: 'erostova',
    deletedAt: '2025-04-08T15:30:00Z',
    causeOfDeath: 'refactor(edge): move per-merchant token bucket rate limiter to Envoy sidecar',
    linesDeleted: 124,
    complexityScore: 8,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export class SlidingWindowQuotaCounter {
  constructor(windowMs, limit) {
    this.windowMs = windowMs;
    this.limit = limit;
    this.hits = new Map();
  }
  record(key) {
    var now = Date.now();
    var cutoff = now - this.windowMs;
    var list = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    if (list.length >= this.limit) return false;
    list.push(now);
    this.hits.set(key, list);
    return true;
  }
}`,
  },
  {
    id: 'str-pdf-invoice',
    symbolName: 'renderLegacyHtmlInvoice',
    symbolKind: 'function',
    filePath: 'src/exports/htmlInvoiceRenderer.ts',
    directory: 'src/exports',
    commitSha: '55a1f8c23b90e4d1',
    parentSha: '4490e7b12a89d3c0',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/55a1f8c2',
    author: 'Marcus Vance',
    authorHandle: 'mvance',
    deletedAt: '2022-11-30T14:20:00Z',
    causeOfDeath: 'chore(billing): retire Puppeteer HTML invoice renderer in favor of Typst PDF service',
    linesDeleted: 244,
    complexityScore: 12,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export function renderLegacyHtmlInvoice(invoice) {
  if (!invoice || !invoice.number) {
    throw new Error('Invoice number is mandatory for rendering');
  }
  var total = (invoice.amountDue / 100).toFixed(2);
  return '<article class="invoice"><h1>Invoice #' + invoice.number + '</h1>'
    + '<p>Total Due: ' + invoice.currency.toUpperCase() + ' ' + total + '</p></article>';
}`,
  },
  {
    id: 'str-hmac-v0',
    symbolName: 'verifyWebhookSignatureV0',
    symbolKind: 'function',
    filePath: 'src/webhooks/hmacV0.ts',
    directory: 'src/webhooks',
    commitSha: 'e901a2b3c4d5e6f7',
    parentSha: 'd89091a2b3c4d5e6',
    commitUrl: 'https://github.com/stripe/checkout-v2/commit/e901a2b3',
    author: 'Priya Nair',
    authorHandle: 'pnair',
    deletedAt: '2024-01-11T08:05:00Z',
    causeOfDeath: 'security(webhooks): sunset SHA-1 v0 signature header verification',
    linesDeleted: 88,
    complexityScore: 7,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['crypto'],
    code: `const crypto = require('crypto');
export function verifyWebhookSignatureV0(payload, headerSig, secret) {
  var expected = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  var a = Buffer.from(expected, 'hex');
  var b = Buffer.from(headerSig || '', 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}`,
  },
];

const staleBranches: StaleBranchGhost[] = [
  {
    name: 'feat/sepa-instant-fallback-v1',
    lastCommitDate: '2024-06-18T12:00:00Z',
    ageDays: 884,
    author: 'Elena Rostova',
    lastCommitMessage: 'wip: fallback to SEPA classic on instant timeout',
    aheadBy: 11,
  },
  {
    name: 'spike/graphql-webhook-subscriptions',
    lastCommitDate: '2023-12-04T19:45:00Z',
    ageDays: 1081,
    author: 'Priya Nair',
    lastCommitMessage: 'draft: prototype webhook field filtering',
    aheadBy: 6,
  },
  {
    name: 'chore/csv-streaming-gzip',
    lastCommitDate: '2025-02-22T10:15:00Z',
    ageDays: 635,
    author: 'Marcus Vance',
    lastCommitMessage: 'perf: stream gzipped payout csv chunks',
    aheadBy: 4,
  },
  {
    name: 'exp/adaptive-rate-limit-ml',
    lastCommitDate: '2025-07-07T16:20:00Z',
    ageDays: 500,
    author: 'Elena Rostova',
    lastCommitMessage: 'test: EWMA burst allowance tuning',
    aheadBy: 8,
  },
  {
    name: 'legacy/3ds1-audit-logs',
    lastCommitDate: '2023-10-20T08:30:00Z',
    ageDays: 1126,
    author: 'Marcus Vance',
    lastCommitMessage: 'archive 3DS1 compliance evidence exporter',
    aheadBy: 2,
  },
];

export const stripeCatacombs: GraveyardSnapshot = {
  id: 'stripe/checkout-v2-catacombs',
  repoFullName: 'stripe/checkout-v2-catacombs',
  displayName: 'Checkout v2 Catacombs',
  subtitle: 'Payments & Rate-Limiting Refactors',
  description:
    'Buried payment utilities including the Token Bucket rate limiter, 3DS1 mausoleum, CSV payout serializer, and XML webhook parser.',
  defaultBranch: 'main',
  source: 'preindexed',
  minedAt: '2026-11-19T00:00:00Z',
  tombstones,
  staleBranches,
  analytics: computeCursedAnalytics(tombstones, staleBranches),
};
