
# Migration from v5 single file
Ported as data/spec: operators/worlds(blocks,pads,palettes)/weapons/abilities
(+cooldowns)/campaign(+briefing lines)/store catalog & prices, menu grammar,
tuning (120 BPM, Resonance), save keys dreamfall-demo-v2 +
dreamfall-settings-v3 (importer in ui/save.ts).
Rewritten, not ported: renderer (primitive placeholder scene from data),
characters (tinted primitive + ✕), viewmodel, bots (seam only), audio (seam
only), menu backdrop (live Three scene behind React shell).
Stayed behind: vendored old Three, inline-everything, local economy mock
(FREE-claim loop kept as UX spec). v5 QA 34 checks → seed for Playwright E2E.
