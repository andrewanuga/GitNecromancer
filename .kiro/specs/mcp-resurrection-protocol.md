# Spec: Kiro MCP Resurrection Protocol (`mcp-server/index.ts`)

## Overview
The GitNecromancer MCP Server turns Kiro IDE/CLI into an interactive dead-code archaeologist. It runs over standard MCP `stdio` transport (default) or Streamable HTTP (`--http`, `/mcp` + `/health`) and works against both local Git repositories and bundled showcase crypts.

## Registered MCP Tools

### 1. `list_tombstones`
Lists deleted files and AST-extracted dead symbols from a repository or showcase crypt.
- **Input Schema**:
  - `repoPath?: string` — Absolute or relative path to a local Git repository (defaults to `process.cwd()` if `cryptId` omitted).
  - `cryptId?: string` — Optional pre-indexed showcase crypt ID (`vercel/next-legacy-crypt`, `stripe/checkout-v2-catacombs`, `tailwindlabs/jit-graveyard`).
  - `query?: string` — Optional substring filter matching symbol name, file path, author, or commit message.
  - `directory?: string` — Optional directory/district prefix filter.
  - `maxCommits?: number` — Commit scan depth for local git repos (default `40`, max `300`).
- **Output**: Structured JSON + readable Markdown table containing tombstone IDs, symbol names, monument classes, commit SHAs, authors, dates, LOC lost, and causes of death.

### 2. `inspect_corpse`
Retrieves the complete autopsy report for a specific dead symbol or deleted file.
- **Input Schema**:
  - `commit: string` — Full or short Git commit SHA (or tombstone ID).
  - `symbol: string` — Deleted symbol name or file basename.
  - `repoPath?: string` — Optional local Git repo path.
  - `cryptId?: string` — Optional showcase crypt ID.
- **Output**: Full epitaph metadata, cause-of-death commit message, AST complexity score, former imports, and the exact syntax-preserved deleted source code.

### 3. `resurrect_symbol`
Generates a modernized, HEAD-compatible TypeScript resurrection of the deleted symbol, enforcing `.kiro/steering/safe-resurrection-rules.md`.
- **Input Schema**:
  - `symbol: string` — Name of the deleted symbol to resurrect.
  - `commit?: string` — Optional commit SHA to disambiguate symbols with identical names.
  - `targetHeadContext?: string` — Optional description or snippet of current HEAD types, target file path, or available imports.
  - `repoPath?: string` — Optional local Git repo path.
  - `cryptId?: string` — Optional showcase crypt ID.
- **Output**:
  - `resurrectedCode`: Modernized TypeScript/ESM source code.
  - `unifiedPatch`: Standard git-compatible unified `.patch` diff.
  - `migrationNotes`: Bullet list of modernized constructs and verified safety checks.
  - `safetyAudit`: Explicit confirmation that error handling was preserved and no speculative imports were invented.
