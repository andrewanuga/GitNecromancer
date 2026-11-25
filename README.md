# GitNecromancer

**Interactive Codebase Graveyard & Kiro MCP Dead-Code Resurrection Studio**  
*Built for Kiroween 2026 — Costume Contest*

GitNecromancer turns any Git repository into a haunting, interactive gothic graveyard where deleted functions, classes, and modules appear as searchable tombstones, obelisks, and mausoleums—complete with commit "Cause of Death" epitaphs, Cursed Grounds analytics, a timeline scrubber (*Rewind the Century*), and a real **Kiro MCP Server** that resurrects buried code into clean, HEAD-compatible TypeScript.

---

## Key Features

- **Interactive Haunted Graveyard Canvas (`src/ui/GraveyardCanvas.tsx`)**: Smooth pan & cursor-centered zoom, viewport culling for 60 FPS up to 500+ monuments, floating lantern spotlight, drifting spectral fog, ambient fireflies, and interactive minimap.
- **Data-Driven Gothic Visual Encoding (`src/core/graveyardLayout.ts`)**:
  - **Monument Class & Height** = Lines of code deleted (`<200` Tombstone, `200–449` Obelisk, `450+` or deleted directory Mausoleum).
  - **Moss & Cracks (Weathering)** = Months since deletion.
  - **Spectral Violet Aura** = Referenced in recent issues or commits.
  - **Spectral Fog Density** = Number of abandoned Stale Branch Ghosts.
  - **Cursed Ground Underglow** = Directory deletion churn intensity.
- **Zero-Rate-Limit Showcase Crypts + Live GitHub Mining (`src/core/gitMiner.ts`)**: Ships with 3 pre-indexed showcase repositories (`vercel/next-legacy-crypt`, `stripe/checkout-v2-catacombs`, `tailwindlabs/jit-graveyard`) plus live public GitHub repo ingestion with optional PAT support and IndexedDB caching.
- **AST Autopsy & Move Filtering (`src/core/astAutopsy.ts`)**: Distinguishes genuinely deleted symbols from routine file renames or intra-commit moves using token Jaccard similarity and brace-balanced symbol extraction.
- **One-Click Kiro MCP Resurrection (`mcp-server/index.ts` & `src/ui/AutopsyDrawer.tsx`)**: Side-by-side *Corpse vs. Resurrected* diff viewer, downloadable `.patch` file, and a live Node.js MCP server exposing `list_tombstones`, `inspect_corpse`, and `resurrect_symbol`.
- **Daylight Archive / Reduced Motion Mode**: One-click WCAG AAA high-contrast toggle that freezes particles/fog and respects `prefers-reduced-motion`, plus an optional procedural Web Audio soundscape (strictly off by default).

---

## Tech Stack

- **Web Studio**: Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Lucide React, HTML5 Canvas 2D
- **Kiro MCP Server**: Node.js, `@modelcontextprotocol/sdk`, Zod, local `git` CLI mining
- **Verification**: Vitest + `fast-check` Property-Based Testing

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Launch the Next.js Web Studio
npm run dev
# Open http://localhost:3000

# 3. Run the fast-check PBT & Kiro MCP test suite
npm test

# 4. Run the standalone Kiro MCP Server (stdio or Streamable HTTP)
npm run mcp
# Or Streamable HTTP transport on http://127.0.0.1:3333/mcp
npm run mcp:http
```

---

## Kiro Integration (`.kiro/`)

This repository commits its complete `.kiro/` configuration:

- **Specs**: `.kiro/specs/git-autopsy-engine.md`, `.kiro/specs/graveyard-visual-mapping.md`, `.kiro/specs/mcp-resurrection-protocol.md`
- **Steering**: `.kiro/steering/spooky-ux-accessibility.md`, `.kiro/steering/safe-resurrection-rules.md`
- **Agent Hook**: `.kiro/hooks/test-on-core-edit.kiro.hook` (auto-runs PBT & MCP tests on core edits)
- **MCP Server Config**: `.kiro/settings/mcp.json`

### Example Kiro IDE Prompt
> *"Use `git-necromancer` to list tombstones in `stripe/checkout-v2-catacombs`, inspect the buried `TokenBucketRateLimiter`, and resurrect it cleanly for HEAD."*

---

## License

MIT License — see [LICENSE](./LICENSE).
