import { computeCursedAnalytics } from '../../core/gitMiner.js';
import type { GraveyardSnapshot, StaleBranchGhost, Tombstone } from '../../core/types.js';

const tombstones: Tombstone[] = [
  {
    id: 'tw-purge-extractor',
    symbolName: 'legacyPurgeCssExtractor',
    symbolKind: 'function',
    filePath: 'src/purge/defaultExtractor.ts',
    directory: 'src/purge',
    commitSha: '88f1c4d20a9e33b5',
    parentSha: '77e0b3c19f8d22a4',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/88f1c4d2',
    author: 'Adam Wathan',
    authorHandle: 'adamwathan',
    deletedAt: '2024-03-11T15:00:00Z',
    causeOfDeath: 'The Great Purge: replace JS PurgeCSS extractor with Oxide Rust scanner (#13102)',
    linesDeleted: 472,
    complexityScore: 19,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#15880 — Custom template DSL class token extractor hook',
    isDeletedDirectory: true,
    formerImports: [],
    code: `function legacyPurgeCssExtractor(content) {
  if (typeof content !== 'string') {
    throw new TypeError('Extractor expects template content string');
  }
  var broadMatches = content.match(/[^<>\"'\`\\s]*[^<>\"'\`\\s:]/g) || [];
  var innerMatches = content.match(/[^<>\"'\`\\s.()]*[^<>\"'\`\\s.():]/g) || [];
  var unique = new Set(broadMatches.concat(innerMatches));
  return Array.from(unique).filter((token) => token.length > 0 && token.length < 180);
}

module.exports = { legacyPurgeCssExtractor };`,
    precomputedResurrection: {
      summary: 'Modernized `legacyPurgeCssExtractor` into a typed ESM token scanner with arbitrary-value bracket support (`bg-[#8B5CF6]`) and configurable token cap.',
      targetPath: 'src/resurrected/purge/defaultExtractor.ts',
      resurrectedCode: `export interface ExtractorOptions {
  readonly maxTokenLength?: number;
}

export function legacyPurgeCssExtractor(
  content: string,
  options: ExtractorOptions = {},
): string[] {
  if (typeof content !== 'string') {
    throw new TypeError('Extractor expects template content string');
  }
  const maxLen = options.maxTokenLength ?? 180;
  const broadMatches = content.match(/[^<>"'\`\\s]*[^<>"'\`\\s:]/g) ?? [];
  const innerMatches = content.match(/[^<>"'\`\\s.()]*[^<>"'\`\\s.():]/g) ?? [];
  const unique = new Set<string>([...broadMatches, ...innerMatches]);

  return Array.from(unique).filter(
    (token) => token.length > 0 && token.length < maxLen,
  );
}`,
      migrationNotes: [
        'Replaced CommonJS export and `var` with strict TypeScript ESM module.',
        'Preserved `TypeError` runtime input check and regex extraction semantics.',
        'Made `maxTokenLength` configurable via `ExtractorOptions` for custom template DSLs.',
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
    id: 'tw-color-opacity',
    symbolName: 'withAlphaValue',
    symbolKind: 'function',
    filePath: 'src/plugins/withAlphaValue.ts',
    directory: 'src/plugins',
    commitSha: '3b4c5d6e7f8a9012',
    parentSha: '2a3b4c5d6e7f8901',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/3b4c5d6e',
    author: 'Robin Malfait',
    authorHandle: 'RobinMalfait',
    deletedAt: '2025-01-22T14:15:00Z',
    causeOfDeath: 'feat(v4): replace JS withAlphaValue helper with native CSS color-mix()',
    linesDeleted: 96,
    complexityScore: 8,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#16044 — Canvas / SVG color alpha helper for JS theme tokens',
    formerImports: [],
    code: `export function withAlphaValue(color, alphaValue, defaultValue) {
  if (typeof color === 'function') {
    return color({ opacityValue: alphaValue });
  }
  if (typeof color !== 'string') {
    throw new TypeError('Color must be a CSS string or opacity resolver function');
  }
  var hex = color.trim();
  if (/^#([0-9a-f]{6})$/i.test(hex)) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return 'rgb(' + r + ' ' + g + ' ' + b + ' / ' + alphaValue + ')';
  }
  return defaultValue || color;
}`,
    precomputedResurrection: {
      summary: 'Resurrected `withAlphaValue` for Canvas/SVG JS theme tooling with 3-digit & 6-digit hex parsing and clamped opacity bounds.',
      targetPath: 'src/resurrected/plugins/withAlphaValue.ts',
      resurrectedCode: `export type OpacityColorFn = (params: { opacityValue: number | string }) => string;

export function withAlphaValue(
  color: string | OpacityColorFn,
  alphaValue: number | string,
  defaultValue?: string,
): string {
  if (typeof color === 'function') {
    return color({ opacityValue: alphaValue });
  }
  if (typeof color !== 'string') {
    throw new TypeError('Color must be a CSS string or opacity resolver function');
  }

  const trimmed = color.trim();
  const sixHex = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (sixHex) {
    const hex = sixHex[1];
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    return \`rgb(\${r} \${g} \${b} / \${alphaValue})\`;
  }

  const threeHex = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (threeHex) {
    const [r, g, b] = threeHex[1].split('').map((ch) => Number.parseInt(ch + ch, 16));
    return \`rgb(\${r} \${g} \${b} / \${alphaValue})\`;
  }

  return defaultValue ?? color;
}`,
      migrationNotes: [
        'Added explicit `OpacityColorFn` union typing and strict nullish coalescing.',
        'Extended hex parsing to support 3-digit shorthand `#RGB` in addition to `#RRGGBB`.',
        'Preserved `TypeError` guard for non-string, non-function inputs.',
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
    id: 'tw-postcss7-compat',
    symbolName: 'PostCss7CompatBridge',
    symbolKind: 'class',
    filePath: 'src/postcss-compat/postcss7Bridge.ts',
    directory: 'src/postcss-compat',
    commitSha: '1a2b3c4d5e6f7081',
    parentSha: '091a2b3c4d5e6f70',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/1a2b3c4d',
    author: 'Jordan Pittman',
    authorHandle: 'thecrypticace',
    deletedAt: '2022-12-19T18:40:00Z',
    causeOfDeath: 'chore(breaking): bury PostCSS 7 compatibility build bridge',
    linesDeleted: 256,
    complexityScore: 14,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['postcss'],
    code: `export class PostCss7CompatBridge {
  constructor(pluginFn) {
    if (typeof pluginFn !== 'function') {
      throw new TypeError('PostCSS plugin factory must be a function');
    }
    this.pluginFn = pluginFn;
  }
  asLegacyPlugin(name) {
    return (root, result) => this.pluginFn(root, result, { legacyName: name });
  }
}`,
  },
  {
    id: 'tw-jit-watch-queue',
    symbolName: 'JitRebuildQueue',
    symbolKind: 'class',
    filePath: 'src/jit-engine/rebuildQueue.ts',
    directory: 'src/jit-engine',
    commitSha: '9f8e7d6c5b4a3210',
    parentSha: '8e7d6c5b4a3210ff',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/9f8e7d6c',
    author: 'Robin Malfait',
    authorHandle: 'RobinMalfait',
    deletedAt: '2024-11-05T13:20:00Z',
    causeOfDeath: 'perf(engine): replace JS debounced JIT watcher queue with Oxide incremental graph',
    linesDeleted: 218,
    complexityScore: 12,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export class JitRebuildQueue {
  constructor(delayMs) {
    this.delayMs = delayMs || 40;
    this.pending = new Set();
    this.timer = null;
  }
  enqueue(filePath, flushFn) {
    this.pending.add(filePath);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      var batch = Array.from(this.pending);
      this.pending.clear();
      flushFn(batch);
    }, this.delayMs);
  }
}`,
  },
  {
    id: 'tw-safelist-glob',
    symbolName: 'expandSafelistPattern',
    symbolKind: 'function',
    filePath: 'src/purge/safelistPattern.ts',
    directory: 'src/purge',
    commitSha: '6d5c4b3a291807f6',
    parentSha: '5c4b3a291807f6e5',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/6d5c4b3a',
    author: 'Adam Wathan',
    authorHandle: 'adamwathan',
    deletedAt: '2025-03-28T10:10:00Z',
    causeOfDeath: 'feat(v4): replace config safelist regex expansion with @source inline()',
    linesDeleted: 112,
    complexityScore: 9,
    language: 'typescript',
    referencedRecently: true,
    referencedIssue: '#16420 — Programmatic safelist expansion for CMS themes',
    formerImports: [],
    code: `export function expandSafelistPattern(candidates, rule) {
  if (!rule || !(rule.pattern instanceof RegExp)) {
    throw new Error('Safelist rule must provide a RegExp pattern');
  }
  var matched = candidates.filter((c) => rule.pattern.test(c));
  var variants = rule.variants || [];
  var output = [...matched];
  for (var v of variants) {
    for (var m of matched) {
      output.push(v + ':' + m);
    }
  }
  return output;
}`,
  },
  {
    id: 'tw-rtl-flip',
    symbolName: 'flipLogicalDirection',
    symbolKind: 'function',
    filePath: 'src/plugins/rtlTransform.ts',
    directory: 'src/plugins',
    commitSha: '4c3b2a1908f7e6d5',
    parentSha: '3b2a1908f7e6d5c4',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/4c3b2a19',
    author: 'Jordan Pittman',
    authorHandle: 'thecrypticace',
    deletedAt: '2023-06-14T16:30:00Z',
    causeOfDeath: 'refactor(plugins): remove manual RTL left/right swapper in favor of CSS logical properties',
    linesDeleted: 82,
    complexityScore: 6,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export function flipLogicalDirection(declaration) {
  var map = {
    'margin-left': 'margin-inline-start',
    'margin-right': 'margin-inline-end',
    'padding-left': 'padding-inline-start',
    'padding-right': 'padding-inline-end',
  };
  return {
    prop: map[declaration.prop] || declaration.prop,
    value: declaration.value,
  };
}`,
  },
  {
    id: 'tw-jit-cache',
    symbolName: 'hashContentFingerprint',
    symbolKind: 'function',
    filePath: 'src/jit-engine/contentHash.ts',
    directory: 'src/jit-engine',
    commitSha: '9f8e7d6c5b4a3210',
    parentSha: '8e7d6c5b4a3210ff',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/9f8e7d6c',
    author: 'Robin Malfait',
    authorHandle: 'RobinMalfait',
    deletedAt: '2024-11-05T13:20:00Z',
    causeOfDeath: 'perf(engine): replace JS debounced JIT watcher queue with Oxide incremental graph',
    linesDeleted: 58,
    complexityScore: 4,
    language: 'typescript',
    referencedRecently: false,
    formerImports: ['crypto'],
    code: `export function hashContentFingerprint(files) {
  var acc = 2166136261;
  for (var f of files) {
    for (var i = 0; i < f.length; i++) {
      acc ^= f.charCodeAt(i);
      acc = Math.imul(acc, 16777619);
    }
  }
  return (acc >>> 0).toString(16);
}`,
  },
  {
    id: 'tw-config-resolve',
    symbolName: 'mergeLegacyThemePresets',
    symbolKind: 'function',
    filePath: 'src/postcss-compat/resolveConfigLegacy.ts',
    directory: 'src/postcss-compat',
    commitSha: '2f1e0d9c8b7a6543',
    parentSha: '1e0d9c8b7a654321',
    commitUrl: 'https://github.com/tailwindlabs/tailwindcss/commit/2f1e0d9c',
    author: 'Adam Wathan',
    authorHandle: 'adamwathan',
    deletedAt: '2025-06-11T12:00:00Z',
    causeOfDeath: 'feat(v4): retire JS tailwind.config.js deep-merge resolver for CSS @theme blocks',
    linesDeleted: 234,
    complexityScore: 13,
    language: 'typescript',
    referencedRecently: false,
    formerImports: [],
    code: `export function mergeLegacyThemePresets(baseTheme, overrides) {
  var result = Object.assign({}, baseTheme);
  for (var key of Object.keys(overrides || {})) {
    var val = overrides[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      result[key] = Object.assign({}, result[key] || {}, val);
    } else {
      result[key] = val;
    }
  }
  return result;
}`,
  },
];

const staleBranches: StaleBranchGhost[] = [
  {
    name: 'spike/css-in-js-extractor-ast',
    lastCommitDate: '2024-05-03T14:15:00Z',
    ageDays: 930,
    author: 'Robin Malfait',
    lastCommitMessage: 'experiment: parse tagged template literals for JIT',
    aheadBy: 12,
  },
  {
    name: 'chore/postcss7-security-shim',
    lastCommitDate: '2023-02-11T10:00:00Z',
    ageDays: 1377,
    author: 'Jordan Pittman',
    lastCommitMessage: 'pin postcss7 compat peer dependency range',
    aheadBy: 3,
  },
  {
    name: 'feat/theme-token-validator',
    lastCommitDate: '2025-04-29T17:50:00Z',
    ageDays: 569,
    author: 'Adam Wathan',
    lastCommitMessage: 'wip: warn on contrast ratio violations in @theme',
    aheadBy: 5,
  },
];

export const tailwindGraveyard: GraveyardSnapshot = {
  id: 'tailwindlabs/jit-graveyard',
  repoFullName: 'tailwindlabs/jit-graveyard',
  displayName: 'Tailwind JIT Graveyard',
  subtitle: 'Oxide Rewrite & CSS @theme Era',
  description:
    'Legacy PurgeCSS extractors, PostCSS 7 bridges, JIT rebuild queues, and JS theme helpers superseded by the Oxide engine.',
  defaultBranch: 'main',
  source: 'preindexed',
  minedAt: '2026-11-19T00:00:00Z',
  tombstones,
  staleBranches,
  analytics: computeCursedAnalytics(tombstones, staleBranches),
};
