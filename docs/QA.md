
# QA gates
Now: `pnpm audit` (structure/content/sim-purity) + `pnpm test` (Vitest:
content counts, v5 weapon stats pinned, Resonance, deterministic step) +
typecheck + vite build. Next: Playwright flows + visual baselines (both
render backends), perf budget 60fps p95 mid laptop / ≥30 phone via scaler,
bundle/asset budgets, Khronos validation, device-matrix input tests incl.
switch-device-mid-match. Human playtest still owed — headless QA ≠ fun.
Phase 1 (Dec 14): audit PASS, Vitest 10/10 (incl. sprint/jump/dash/slide/
plaza/stairs-to-bridge/pad sim tests), tsc clean all 6 packages, vite build
OK (821 kB / 230 kB gzip, chunk-size warning noted), headless screenshots
in docs/screenshots/. Real-device perf + human playtest still owed.
