# Spec: Git Autopsy Engine (`src/core/gitMiner.ts` & `src/core/astAutopsy.ts`)

## Overview
The Git Autopsy Engine extracts deleted files, functions, classes, hooks, and modules from Git history while distinguishing genuine dead-code burials from routine file renames or code moves.

## Requirements

### 1. Commit & Diff Ingestion (`gitMiner.ts`)
- **FR-01A**: Support instant offline loading of 3 pre-indexed JSON showcase crypts without hitting GitHub API rate limits.
- **FR-01B**: Support live GitHub repository mining via REST API (`GET /repos/:owner/:repo/commits`, `GET /repos/:owner/:repo/commits/:sha`, `GET /repos/:owner/:repo/branches`) with optional user Personal Access Token (`Authorization: Bearer <token>`).
- **FR-01C**: Cap live commit traversal to 300 commits via paginated GitHub REST API requests (up to 3 pages × 100 commits; default 200 in Studio UI and authenticated scans, configurable 5–300 with presets `30 / 100 / 150 / 200 / 300`) and cache mined `GraveyardSnapshot` objects in IndexedDB (`git-necromancer-crypts-v1`).
- **FR-01D**: Identify Stale Branch Ghosts (non-default branches whose latest commit is older than 60 days) and compute repository-wide Cursed Grounds analytics:
  - Total Lines Buried
  - Most Lethal Commit ("The Great Purge")
  - Top Grim Reaper (author with highest cumulative deleted LOC)
  - Cursed Grounds (directories ranked by deletion churn)

### 2. Symbol-Level AST Autopsy (`astAutopsy.ts`)
- **AST-01 (Symbol Extraction)**: Extract named top-level and exported symbols from deleted diff blocks (`-` lines):
  - `function foo(...)` / `export async function foo(...)`
  - `class Bar ...` / `export class Bar ...`
  - `const baz = (...) =>` / `const baz = function(...)`
  - `interface Qux` / `type Quux = ...`
- **AST-02 (Rename & Move Filtering)**:
  - Filter out Git `status === 'renamed'` files when similarity >= 80%.
  - Cross-compare deleted symbol bodies against added (`+`) blocks within the same commit using normalized token Jaccard similarity. If similarity >= 0.85, classify the symbol as moved/renamed rather than dead code and exclude it from the graveyard.
- **AST-03 (Metrics & Complexity)**:
  - Compute `linesDeleted` (positive integer >= 1) for every extracted tombstone.
  - Compute `complexityScore` (>= 1) by counting control-flow branch points (`if`, `else if`, `for`, `while`, `switch`, `case`, `catch`, `&&`, `||`, `??`, ternary `?`).
  - Extract `formerImports` and `exports` to inform Kiro MCP resurrection.

## Correctness Invariants (Verified via `fast-check`)
1. **No False-Positive Renames**: If a commit contains identical code in a deleted file and an added file (pure file move), `analyzeCommitDiff` MUST emit 0 dead symbols for that pair.
2. **Positive Metric Bounds**: Every emitted `Tombstone` MUST satisfy `linesDeleted >= 1` and `complexityScore >= 1`.
3. **Deterministic IDs**: Identical `(commitSha, filePath, symbolName)` inputs MUST produce identical tombstone IDs.
