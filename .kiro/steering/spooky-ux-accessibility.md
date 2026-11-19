# Steering: Spooky UX & Accessibility Guidelines

## Visual Identity (Costume Contest Standard)
- **Midnight Crypt Theme (Default)**:
  - Canvas & deep background: `#090710` (Midnight Crypt)
  - Elevated stone panels & tombstones: `#1E1B2E` (Slate Tombstone)
  - Active selection & spectral aura: `#8B5CF6` (Spectral Violet)
  - Resurrected code & additions: `#2DD4BF` (Ectoplasm Teal)
  - Deleted code & cursed grounds: `#F43F5E` (Blood Crimson)
- **Typography Discipline**:
  - Reserve gothic display serif (`Cinzel` / `Cinzel Decorative`) strictly for headings, district plaques, and engraved monument titles.
  - Keep all source code, diffs, commit SHAs, file paths, and terminal commands in `JetBrains Mono`.
  - Keep all controls, epitaph prose, and analytics labels in `Inter`.

## Accessibility & Reduced Motion Rules
1. **Daylight / Reduced Motion Mode**:
   - Must always be reachable via a prominent one-click toggle in the top header.
   - When active:
     - Freeze all animated fog drift, floating fireflies, lantern flicker, and spectral pulse animations.
     - Switch surfaces and canvas to high-contrast Daylight Archive palette (WCAG AAA contrast >= 7:1 for body and code text).
   - Respect `prefers-reduced-motion: reduce` on initial load.
2. **Audio Ethics**:
   - Ambient wind/chime soundscape MUST default to OFF (muted) on load and only activate on explicit user click.
3. **Keyboard & Focus**:
   - Interactive controls, tombstones search, and Autopsy Drawer MUST support `Escape` to close and visible focus rings (`#8B5CF6` or high-contrast ink).
