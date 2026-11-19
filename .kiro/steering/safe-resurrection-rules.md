# Steering: Safe Dead-Code Resurrection Rules

When resurrecting deleted code via the GitNecromancer MCP server or Resurrection Studio, adhere strictly to these production safety rules:

1. **Never Silently Drop Error Handling**:
   - Every `try`/`catch`, `throw`, guard clause, and null/undefined check present in the original dead code MUST be preserved (or strengthened with typed error narrowing such as `error instanceof Error`).
2. **Never Invent Non-Existent Imports**:
   - Do not fabricate third-party packages or internal module paths that are not present in `targetHeadContext` or standard runtime APIs.
   - When a former import cannot be verified against HEAD, preserve its signature as a typed dependency interface or annotate the line with `// TODO(necromancer): verify import path against HEAD`.
3. **Modernize Idioms Safely**:
   - Upgrade `var` -> `const`/`let`, CommonJS `require()`/`module.exports` -> ES module `import`/`export`, callback wrappers -> `async`/`await` where behaviorally equivalent, and implicit `any` parameters -> explicit TypeScript interfaces or `unknown`.
4. **Emit Verifiable Unified Patches**:
   - Every resurrection output MUST include a clean unified diff (`.patch`) comparing the historical corpse against the resurrected module, plus explicit migration notes listing every behavioral or type adjustment.
