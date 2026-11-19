import { computeCursedAnalytics } from '../../core/gitMiner.js';
import type { GraveyardSnapshot, StaleBranchGhost, Tombstone } from '../../core/types.js';

const tombstones: Tombstone[] = [
  {
    id: 'nxt-get-initial-props',
    symbolName: 'loadGetInitialProps',
    symbolKind: 'function',
    filePath: 'packages/next-server/shared/utils.ts',
    directory: 'packages/next-server',
    commitSha: '9a4f21c8e7b031d5',
    parentSha: '8c1e04b2a9d112f0',
    commitUrl: 'https://github.com/vercel/next.js/commit/9a4f21c8',
    author: 'Tim Neutkens',
    authorHandle: 'timneutkens',
    deletedAt: '2024-10-18T16:42:00Z',
    causeOfDeath: 'feat(app-router): retire legacy Pages getInitialProps hydration bridge (#61420)',
    linesDeleted: 86,
    complexityScore: 9,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#71204 — Community migration guide for custom _app loaders',
    formerImports: ['http', '../types/next-context'],
    code: `const http = require('http');

async function loadGetInitialProps(App, ctx) {
  if (!App.getInitialProps) {
    return {};
  }

  var message = 'App.getInitialProps must return a plain object';
  try {
    var props = await App.getInitialProps(ctx);
    if (ctx.res && (ctx.res.finished || ctx.res.writableEnded)) {
      return {};
    }
    if (!props || typeof props !== 'object') {
      throw new Error(message + ', received: ' + typeof props);
    }
    return props;
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { notFound: true };
    }
    throw err;
  }
}

module.exports = { loadGetInitialProps };`,
    precomputedResurrection: {
      summary: 'Modernized `loadGetInitialProps` to strict ESM TypeScript with typed App Router / Pages adapter context and safe `unknown` error narrowing.',
      targetPath: 'packages/next-server/shared/loadGetInitialProps.ts',
      resurrectedCode: `import type { IncomingMessage, ServerResponse } from 'node:http';

export interface LegacyPageContext {
  readonly req?: IncomingMessage;
  readonly res?: ServerResponse;
  readonly pathname: string;
  readonly query: Record<string, string | string[] | undefined>;
}

export interface LegacyAppComponent<TProps extends Record<string, unknown>> {
  getInitialProps?: (ctx: LegacyPageContext) => Promise<TProps> | TProps;
}

export async function loadGetInitialProps<TProps extends Record<string, unknown>>(
  App: LegacyAppComponent<TProps>,
  ctx: LegacyPageContext,
): Promise<Partial<TProps> & { notFound?: boolean }> {
  if (!App.getInitialProps) {
    return {};
  }

  const message = 'App.getInitialProps must return a plain object';
  try {
    const props = await App.getInitialProps(ctx);
    if (ctx.res && (ctx.res.writableEnded || ctx.res.destroyed)) {
      return {};
    }
    if (!props || typeof props !== 'object') {
      throw new TypeError(\`\${message}, received: \${typeof props}\`);
    }
    return props;
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: string }).code === 'ENOENT'
    ) {
      return { notFound: true };
    }
    throw err;
  }
}`,
      migrationNotes: [
        'Replaced CommonJS `require("http")` with type-only `node:http` import.',
        'Replaced deprecated `res.finished` check with `res.writableEnded || res.destroyed`.',
        'Preserved `ENOENT -> { notFound: true }` fallback and re-throw semantics verbatim.',
        'Added generic `<TProps>` inference so callers get full type safety at HEAD.',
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
    id: 'nxt-amp-optimizer',
    symbolName: 'AmpHtmlOptimizer',
    symbolKind: 'class',
    filePath: 'packages/next-amp/optimizer/AmpHtmlOptimizer.ts',
    directory: 'packages/next-amp',
    commitSha: '4d20f91a3b7c88e1',
    parentSha: '3b10d80f1a6e77c2',
    commitUrl: 'https://github.com/vercel/next.js/commit/4d20f91a',
    author: 'JJ Kasper',
    authorHandle: 'ijjk',
    deletedAt: '2025-02-11T19:15:00Z',
    causeOfDeath: 'chore(breaking): remove built-in AMP HTML optimizer pipeline (#68910)',
    linesDeleted: 312,
    complexityScore: 16,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#74011 — Newsroom publishers requesting standalone AMP export hook',
    formerImports: ['@ampproject/toolbox-optimizer', 'crypto'],
    code: `const AmpOptimizer = require('@ampproject/toolbox-optimizer');

class AmpHtmlOptimizer {
  constructor(options) {
    this.options = Object.assign({ verbose: false, autoAddMandatoryTags: true }, options);
    this.optimizer = AmpOptimizer.create(this.options);
  }

  async transformHtml(html, params) {
    if (!html || typeof html !== 'string') {
      throw new Error('AMP optimizer requires non-empty HTML string');
    }
    try {
      var optimized = await this.optimizer.transformHtml(html, params || {});
      return optimized.replace(/\\s+data-amp-legacy="true"/g, '');
    } catch (err) {
      if (this.options.fallbackOnError) {
        return html;
      }
      throw new Error('AMP transform failed: ' + err.message);
    }
  }
}

module.exports = AmpHtmlOptimizer;`,
    precomputedResurrection: {
      summary: 'Extracted `AmpHtmlOptimizer` into an injectable, zero-implicit-dependency TypeScript adapter compatible with Next 15 Route Handlers.',
      targetPath: 'packages/next-amp/optimizer/AmpHtmlOptimizer.ts',
      resurrectedCode: `export interface AmpOptimizerEngine {
  transformHtml(html: string, params?: Record<string, unknown>): Promise<string>;
}

export interface AmpHtmlOptimizerOptions {
  verbose?: boolean;
  autoAddMandatoryTags?: boolean;
  fallbackOnError?: boolean;
}

export class AmpHtmlOptimizer {
  private readonly options: Required<AmpHtmlOptimizerOptions>;
  private readonly optimizer: AmpOptimizerEngine;

  constructor(
    optimizer: AmpOptimizerEngine,
    options: AmpHtmlOptimizerOptions = {},
  ) {
    this.optimizer = optimizer;
    this.options = {
      verbose: options.verbose ?? false,
      autoAddMandatoryTags: options.autoAddMandatoryTags ?? true,
      fallbackOnError: options.fallbackOnError ?? false,
    };
  }

  async transformHtml(
    html: string,
    params: Record<string, unknown> = {},
  ): Promise<string> {
    if (!html || typeof html !== 'string') {
      throw new Error('AMP optimizer requires non-empty HTML string');
    }
    try {
      const optimized = await this.optimizer.transformHtml(html, params);
      return optimized.replace(/\\s+data-amp-legacy="true"/g, '');
    } catch (err: unknown) {
      if (this.options.fallbackOnError) {
        return html;
      }
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(\`AMP transform failed: \${reason}\`, { cause: err });
    }
  }
}`,
      migrationNotes: [
        'Removed removed package `@ampproject/toolbox-optimizer` hard import via constructor dependency injection (`AmpOptimizerEngine`), honoring safe-resurrection rules.',
        'Preserved `fallbackOnError` behavior and wrapped re-thrown error with ES2022 `{ cause: err }`.',
        'Replaced `Object.assign` and `var` with immutable typed defaults.',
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
    id: 'nxt-legacy-image',
    symbolName: 'LegacyImageLayoutEngine',
    symbolKind: 'component',
    filePath: 'packages/next-image/legacy/image-component.tsx',
    directory: 'packages/next-image',
    commitSha: '7e8b12c4d9a502f4',
    parentSha: '6a4c01b8e2f301a9',
    commitUrl: 'https://github.com/vercel/next.js/commit/7e8b12c4',
    author: 'Steven',
    authorHandle: 'styfle',
    deletedAt: '2024-06-04T14:22:00Z',
    causeOfDeath: 'feat(image): sunset next/legacy/image span-wrapper layout engine (#58214)',
    linesDeleted: 268,
    complexityScore: 14,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['react', '../shared/image-loader'],
    code: `export function LegacyImageLayoutEngine(props) {
  var layout = props.layout || 'intrinsic';
  var widthInt = parseInt(props.width, 10);
  var heightInt = parseInt(props.height, 10);

  if (layout !== 'fill' && (!widthInt || !heightInt)) {
    throw new Error('Image with src "' + props.src + '" must use numeric width and height.');
  }

  var wrapperStyle = layout === 'fill'
    ? { position: 'absolute', inset: 0, overflow: 'hidden' }
    : { display: 'inline-block', maxWidth: '100%', position: 'relative' };

  return {
    layout,
    aspectRatio: widthInt && heightInt ? widthInt / heightInt : null,
    wrapperStyle,
  };
}`,
  },
  {
    id: 'nxt-webpack4-dir',
    symbolName: 'webpack4-compat-mausoleum',
    symbolKind: 'directory',
    filePath: 'packages/next-webpack/webpack4/index.ts',
    directory: 'packages/next-webpack',
    commitSha: '2c90a5f11e4d90b3',
    parentSha: '1b80f4e00c3a88a2',
    commitUrl: 'https://github.com/vercel/next.js/commit/2c90a5f1',
    author: 'Tobias Koppers',
    authorHandle: 'sokra',
    deletedAt: '2023-04-12T10:05:00Z',
    causeOfDeath: 'The Great Purge: delete entire Webpack 4 compatibility layer & Node polyfill shims (#47812)',
    linesDeleted: 642,
    complexityScore: 28,
    language: 'typescript',
    referencedRecently: false,
    isDeletedDirectory: true,
    formerImports: ['webpack', './plugins/terser-legacy', './loaders/babel-compat'],
    code: `// Directory Mausoleum: packages/next-webpack/webpack4/* (14 files buried)
export function createWebpack4CompatConfig(baseConfig, options) {
  if (!baseConfig || !baseConfig.module) {
    throw new Error('Invalid base webpack configuration');
  }
  var nodeShims = options.isServer
    ? {}
    : { fs: 'empty', net: 'empty', tls: 'empty', dns: 'mock' };

  return Object.assign({}, baseConfig, {
    node: nodeShims,
    optimization: {
      minimize: !options.dev,
      splitChunks: { chunks: 'all', cacheGroups: { default: false } },
    },
  });
}`,
  },
  {
    id: 'nxt-node-polyfill-plugin',
    symbolName: 'NodePolyfillShimPlugin',
    symbolKind: 'class',
    filePath: 'packages/next-webpack/plugins/node-polyfill-shim.ts',
    directory: 'packages/next-webpack',
    commitSha: '2c90a5f11e4d90b3',
    parentSha: '1b80f4e00c3a88a2',
    commitUrl: 'https://github.com/vercel/next.js/commit/2c90a5f1',
    author: 'Tobias Koppers',
    authorHandle: 'sokra',
    deletedAt: '2023-04-12T10:05:00Z',
    causeOfDeath: 'The Great Purge: delete entire Webpack 4 compatibility layer & Node polyfill shims (#47812)',
    linesDeleted: 224,
    complexityScore: 11,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['webpack'],
    code: `export class NodePolyfillShimPlugin {
  constructor(polyfills) {
    this.polyfills = polyfills || ['buffer', 'process', 'stream'];
  }
  apply(compiler) {
    compiler.hooks.afterResolvers.tap('NodePolyfillShimPlugin', (c) => {
      if (!c.options.resolve) {
        throw new Error('Compiler resolve options unavailable');
      }
      c.options.resolve.fallback = Object.fromEntries(
        this.polyfills.map((mod) => [mod, false])
      );
    });
  }
}`,
  },
  {
    id: 'nxt-css-extract',
    symbolName: 'extractInlineCriticalCss',
    symbolKind: 'function',
    filePath: 'packages/next-server/render/critical-css.ts',
    directory: 'packages/next-server',
    commitSha: '6f3a89d22c1b44e0',
    parentSha: '5e2a78c11b0a33d9',
    commitUrl: 'https://github.com/vercel/next.js/commit/6f3a89d2',
    author: 'Shu Ding',
    authorHandle: 'shuding',
    deletedAt: '2025-07-02T21:10:00Z',
    causeOfDeath: 'refactor(render): drop experimental critters inline CSS extractor in favor of Turbopack chunks',
    linesDeleted: 148,
    complexityScore: 10,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#78102 — Inline critical CSS option for low-latency landing pages',
    formerImports: ['critters'],
    code: `export async function extractInlineCriticalCss(html, stylesheets) {
  if (!stylesheets || stylesheets.length === 0) {
    return html;
  }
  try {
    var inlineBlocks = stylesheets
      .filter((sheet) => sheet.sizeBytes < 32768)
      .map((sheet) => '<style data-critical="1">' + sheet.content + '</style>')
      .join('\\n');
    return html.replace('</head>', inlineBlocks + '\\n</head>');
  } catch (err) {
    throw new Error('Critical CSS extraction failed: ' + err.message);
  }
}`,
  },
  {
    id: 'nxt-router-events',
    symbolName: 'createRouterEventBus',
    symbolKind: 'function',
    filePath: 'packages/next-router/client/mitt-events.ts',
    directory: 'packages/next-router',
    commitSha: '8b7c44e19f02a3c1',
    parentSha: '7a6b33d08e91b2b0',
    commitUrl: 'https://github.com/vercel/next.js/commit/8b7c44e1',
    author: 'Wyatt Johnson',
    authorHandle: 'wyattjoh',
    deletedAt: '2024-11-29T13:00:00Z',
    causeOfDeath: 'feat(router): remove Pages Router mitt event emitter bridge from app-only bundle',
    linesDeleted: 94,
    complexityScore: 7,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#73555 — routeChangeStart hook parity in App Router',
    formerImports: [],
    code: `export function createRouterEventBus() {
  var all = Object.create(null);
  return {
    on(type, handler) {
      (all[type] || (all[type] = [])).push(handler);
    },
    off(type, handler) {
      if (all[type]) {
        all[type].splice(all[type].indexOf(handler) >>> 0, 1);
      }
    },
    emit(type, ...args) {
      (all[type] || []).slice().forEach((fn) => fn(...args));
    },
  };
}`,
  },
  {
    id: 'nxt-amp-validator',
    symbolName: 'validateAmpSignature',
    symbolKind: 'function',
    filePath: 'packages/next-amp/validator/validateAmp.ts',
    directory: 'packages/next-amp',
    commitSha: '4d20f91a3b7c88e1',
    parentSha: '3b10d80f1a6e77c2',
    commitUrl: 'https://github.com/vercel/next.js/commit/4d20f91a',
    author: 'JJ Kasper',
    authorHandle: 'ijjk',
    deletedAt: '2025-02-11T19:15:00Z',
    causeOfDeath: 'chore(breaking): remove built-in AMP HTML optimizer pipeline (#68910)',
    linesDeleted: 118,
    complexityScore: 8,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['amphtml-validator'],
    code: `export function validateAmpSignature(html) {
  var errors = [];
  if (!/<html[^>]*\\b(amp|⚡)\\b/i.test(html)) {
    errors.push('Missing mandatory <html amp> attribute');
  }
  if (!html.includes('https://cdn.ampproject.org/v0.js')) {
    errors.push('Missing AMP runtime script tag');
  }
  return { valid: errors.length === 0, errors };
}`,
  },
  {
    id: 'nxt-domain-locale',
    symbolName: 'detectDomainLocale',
    symbolKind: 'function',
    filePath: 'packages/next-router/i18n/detect-domain-locale.ts',
    directory: 'packages/next-router',
    commitSha: '1f9d02c87a6e51b2',
    parentSha: '0e8c91b76f5d40a1',
    commitUrl: 'https://github.com/vercel/next.js/commit/1f9d02c8',
    author: 'Tim Neutkens',
    authorHandle: 'timneutkens',
    deletedAt: '2024-02-20T09:48:00Z',
    causeOfDeath: 'refactor(i18n): remove legacy automatic domain-locale redirector',
    linesDeleted: 64,
    complexityScore: 6,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export function detectDomainLocale(domainItems, hostname, detectedLocale) {
  if (!domainItems || domainItems.length === 0) return undefined;
  var normalizedHost = (hostname || '').toLowerCase().split(':')[0];
  for (var i = 0; i < domainItems.length; i++) {
    var item = domainItems[i];
    if (item.domain.toLowerCase() === normalizedHost) {
      return item;
    }
    if (detectedLocale && item.defaultLocale.toLowerCase() === detectedLocale.toLowerCase()) {
      return item;
    }
  }
  return undefined;
}`,
  },
  {
    id: 'nxt-isr-manifest',
    symbolName: 'buildLegacyPrerenderManifest',
    symbolKind: 'function',
    filePath: 'packages/next-server/build/prerender-manifest.ts',
    directory: 'packages/next-server',
    commitSha: 'c4e711a8b3d209f5',
    parentSha: 'b3d60097a2c198e4',
    commitUrl: 'https://github.com/vercel/next.js/commit/c4e711a8',
    author: 'Wyatt Johnson',
    authorHandle: 'wyattjoh',
    deletedAt: '2023-11-08T18:30:00Z',
    causeOfDeath: 'feat(cache): migrate ISR v1 prerender manifest to incremental cache handler',
    linesDeleted: 215,
    complexityScore: 12,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['crypto', 'path'],
    code: `export function buildLegacyPrerenderManifest(routes, previewId) {
  if (!previewId) {
    throw new Error('Preview mode ID is required to seal prerender manifest');
  }
  var manifest = { version: 3, routes: {}, dynamicRoutes: {}, preview: { previewModeId: previewId } };
  for (var route of routes) {
    manifest.routes[route.path] = {
      initialRevalidateSeconds: route.revalidate || false,
      srcRoute: route.srcRoute || null,
      dataRoute: '/_next/data/' + route.buildId + route.path + '.json',
    };
  }
  return manifest;
}`,
  },
  {
    id: 'nxt-image-blur',
    symbolName: 'generateBase64BlurPlaceholder',
    symbolKind: 'function',
    filePath: 'packages/next-image/loaders/blur-placeholder.ts',
    directory: 'packages/next-image',
    commitSha: 'a12b34c5d6e789f0',
    parentSha: '901a23b4c5d678e9',
    commitUrl: 'https://github.com/vercel/next.js/commit/a12b34c5',
    author: 'Steven',
    authorHandle: 'styfle',
    deletedAt: '2025-09-14T11:20:00Z',
    causeOfDeath: 'perf(image): replace JS-side SVG blur placeholder generator with Rust SWC transform',
    linesDeleted: 78,
    complexityScore: 5,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export function generateBase64BlurPlaceholder(width, height, dominantHex) {
  if (width <= 0 || height <= 0) {
    throw new RangeError('Placeholder dimensions must be positive');
  }
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height + '">'
    + '<rect width="100%" height="100%" fill="' + (dominantHex || '#1E1B2E') + '"/>'
    + '</svg>';
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}`,
  },
  {
    id: 'nxt-middleware-v1',
    symbolName: 'runEdgeMiddlewareV1',
    symbolKind: 'function',
    filePath: 'packages/next-router/edge/middleware-v1.ts',
    directory: 'packages/next-router',
    commitSha: 'e5f612a98b7c30d4',
    parentSha: 'd4e501987a6b29c3',
    commitUrl: 'https://github.com/vercel/next.js/commit/e5f612a9',
    author: 'Shu Ding',
    authorHandle: 'shuding',
    deletedAt: '2023-07-19T15:40:00Z',
    causeOfDeath: 'breaking(edge): remove nested _middleware.ts runner in favor of single root middleware',
    linesDeleted: 184,
    complexityScore: 13,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#70988 — Composable nested middleware chains',
    formerImports: ['../shared/url-matcher'],
    code: `export async function runEdgeMiddlewareV1(chain, request, event) {
  for (var mw of chain) {
    try {
      var response = await mw.handler(request, event);
      if (response && response.headers.get('x-middleware-next') !== '1') {
        return response;
      }
    } catch (err) {
      throw new Error('Middleware "' + mw.name + '" threw: ' + err.message);
    }
  }
  return null;
}`,
  },
  {
    id: 'nxt-babel-preset',
    symbolName: 'resolveLegacyBabelPreset',
    symbolKind: 'function',
    filePath: 'packages/next-webpack/babel/legacy-preset.ts',
    directory: 'packages/next-webpack',
    commitSha: '5c88d7e10a4f22b9',
    parentSha: '4b77c6d09f3e11a8',
    commitUrl: 'https://github.com/vercel/next.js/commit/5c88d7e1',
    author: 'Tobias Koppers',
    authorHandle: 'sokra',
    deletedAt: '2022-09-28T08:12:00Z',
    causeOfDeath: 'chore(swc): bury legacy Babel IE11 preset auto-loader',
    linesDeleted: 132,
    complexityScore: 8,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['@babel/core'],
    code: `export function resolveLegacyBabelPreset(isServer, targets) {
  var browserTargets = targets || { ie: '11', chrome: '64' };
  return {
    presets: [
      ['@babel/preset-env', { targets: isServer ? { node: '12' } : browserTargets, modules: false }],
      ['@babel/preset-react', { runtime: 'classic' }],
    ],
  };
}`,
  },
  {
    id: 'nxt-static-export',
    symbolName: 'exportStaticPageWorker',
    symbolKind: 'function',
    filePath: 'packages/next-server/export/worker-legacy.ts',
    directory: 'packages/next-server',
    commitSha: '3a11b2c3d4e5f607',
    parentSha: '2900a1b2c3d4e5f6',
    commitUrl: 'https://github.com/vercel/next.js/commit/3a11b2c3',
    author: 'Tim Neutkens',
    authorHandle: 'timneutkens',
    deletedAt: '2026-01-23T17:05:00Z',
    causeOfDeath: 'refactor(export): retire legacy `next export` worker subprocess',
    linesDeleted: 162,
    complexityScore: 9,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['fs', 'path'],
    code: `export async function exportStaticPageWorker(pagePath, renderFn, outDir) {
  if (!pagePath.startsWith('/')) {
    throw new Error('Static export path must begin with "/"');
  }
  try {
    var html = await renderFn(pagePath);
    return {
      destination: outDir + (pagePath === '/' ? '/index.html' : pagePath + '.html'),
      byteLength: Buffer.byteLength(html, 'utf8'),
    };
  } catch (err) {
    throw new Error('Failed exporting ' + pagePath + ': ' + err.message);
  }
}`,
  },
];

const staleBranches: StaleBranchGhost[] = [
  {
    name: 'feat/experimental-amp-streaming',
    lastCommitDate: '2024-03-14T11:22:00Z',
    ageDays: 980,
    author: 'JJ Kasper',
    lastCommitMessage: 'wip: prototype streaming AMP fragments over edge runtime',
    aheadBy: 14,
  },
  {
    name: 'spike/nested-middleware-composition',
    lastCommitDate: '2024-08-09T18:05:00Z',
    ageDays: 832,
    author: 'Shu Ding',
    lastCommitMessage: 'draft: compose per-segment edge middleware hooks',
    aheadBy: 9,
  },
  {
    name: 'chore/webpack4-lts-backports',
    lastCommitDate: '2023-06-01T09:10:00Z',
    ageDays: 1267,
    author: 'Tobias Koppers',
    lastCommitMessage: 'backport security patch for webpack4 resolver cache',
    aheadBy: 5,
  },
  {
    name: 'experiment/legacy-image-wasm-blur',
    lastCommitDate: '2025-05-19T14:40:00Z',
    ageDays: 549,
    author: 'Steven',
    lastCommitMessage: 'bench: compare WASM blurhash vs SWC base64 placeholder',
    aheadBy: 7,
  },
];

export const nextLegacyCrypt: GraveyardSnapshot = {
  id: 'vercel/next-legacy-crypt',
  repoFullName: 'vercel/next-legacy-crypt',
  displayName: 'Next.js Legacy Crypt',
  subtitle: 'App Router & Turbopack Migration',
  description:
    'Iconic buried subsystems from the Pages Router, AMP optimizer, Webpack 4 compat layer, and legacy Image engine.',
  defaultBranch: 'canary',
  source: 'preindexed',
  minedAt: '2026-11-19T00:00:00Z',
  tombstones,
  staleBranches,
  analytics: computeCursedAnalytics(tombstones, staleBranches),
};
