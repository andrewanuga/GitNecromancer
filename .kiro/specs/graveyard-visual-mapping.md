# Spec: Graveyard Visual Mapping (`src/core/graveyardLayout.ts` & `src/ui/GraveyardCanvas.tsx`)

## Overview
In GitNecromancer, the gothic graveyard is the spatial information architecture. Every visual property of a monument or district encodes a concrete repository metric.

## Visual-to-Data Encoding Contract (FR-03)

| Repository Metric | Visual Encoding | Formula / Threshold |
|---|---|---|
| Directory Path | Graveyard District | Grouped by top-level/meaningful directory (e.g., `src/payments`, `packages/next/server`). Surrounded by wrought-iron fence & district plaque. |
| Lines of Code Deleted (`linesDeleted`) | Monument Class & Height | `< 200 LOC` -> `tombstone`; `200..449 LOC` -> `obelisk`; `>= 450 LOC` or deleted directory -> `mausoleum`. Height increases monotonically with `linesDeleted`. |
| Age Since Deletion (months) | Stone Weathering (`0.0..1.0`) | `weathering = clamp(monthsSinceDeletion / 48, 0, 1)`. Controls moss patch count and crack line intensity. |
| Referenced in Recent Issues/Commits | Spectral Glow (`spectralGlow`) | Triggers animated Spectral Violet (`#8B5CF6`) aura & rising soul wisps. |
| Abandoned / Stale Branch Count | Global Fog Density (`fogDensity`) | `fogDensity = clamp(0.15 + staleBranches.length * 0.08, 0.15, 0.85)`. |
| Directory Deletion Churn | Cursed Ground Heatmap | High-churn districts emit subtle Blood Crimson (`#F43F5E`) soil underglow. |

## Spatial Layout & Packing Algorithm (`graveyardLayout.ts`)
1. **Determinism**: Uses a deterministic FNV-1a hash + Mulberry32 PRNG seeded solely by tombstone IDs and district names. No `Math.random()` is permitted in layout computation.
2. **Zero-Overlap Guarantee**:
   - Each monument has an explicit bounding box `(x, y, width, height)` in world space plus a minimum clearance margin (`MIN_CLEARANCE = 18px`).
   - Within each district, monuments are placed on an organic jittered grid where jitter is strictly bounded to `< MIN_CLEARANCE / 2`, guaranteeing strict AABB non-intersection.
   - Districts themselves are packed onto a non-overlapping macro-grid with generous cobblestone avenues (`DISTRICT_GAP = 140px`) between them.
3. **Performance**:
   - Canvas renderer performs frustum/viewport culling so only visible districts and monuments are drawn per frame, sustaining 60 FPS up to 500+ tombstones.

## Correctness Invariants (Verified via `fast-check`)
1. **Zero Overlaps (1–500 Tombstones)**: For any arbitrary list of 1 to 500 tombstones across any number of directories, no two placed monument bounding boxes `(x, y, width, height)` may intersect.
2. **Bit-for-Bit Determinism**: Calling `computeGraveyardLayout(tombstones, referenceDate)` twice with identical inputs returns deeply equal coordinates and dimensions.
3. **Monotonic Visual Encoding**:
   - If `a.linesDeleted > b.linesDeleted`, then `layout(a).monumentHeight >= layout(b).monumentHeight`.
   - If `a` is deleted earlier than `b` (older), then `layout(a).weathering >= layout(b).weathering`.
   - `linesDeleted >= 200` MUST never render as a plain `tombstone` (must be `obelisk` or `mausoleum`).
