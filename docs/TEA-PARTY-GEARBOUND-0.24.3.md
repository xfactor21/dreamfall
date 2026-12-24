# Tea Party table + Gearbound draft1 (Dec 24, 2026 — 0.24.3, local only)

## Tea Party (ch4-03, Chris pack Dec 24)

- New table GLB is **table-only** (chairs, candelabra, place settings;
  no cover cups, no river/ring). LOD1 integrated as
  `assets/authored/wonderland-tea-party.glb`, optimized meshopt +
  WebP ≤1024 (`tools/optimize-glb.sh`): 815,064 B source →
  390,056 B. Clips: `idle` (flame flicker, loops), `cups_rattle`,
  `table_shake`, `chair_tip` (one-shots on the wave-2 mad cutscene
  via `BuiltWorld.teaPartyMad()` from Game).
  - Note: LOD1 source counts 3,932 tris across shared meshes
    (~16,104 rendered tris after optimize joins instances), not
    23,664 as the pack analysis estimated. Bytes matched (815 KB).
- Giant cover cups split out of the previous GLB into
  `assets/authored/wonderland-tea-cups.glb` (55,592 B optimized;
  same transforms, baked by optimize join into one mesh). Cup cover
  solids unchanged. Placement: table `(7, 0.14, 7)` rotY π/2 scale 1;
  cups `(7, 0, 7)` rotY π/2. Table solid
  `solid(7,7,14.1,2.35,0,1.1,'cover')` — chairs at ends/sides are
  visual only (footprint incl. chairs is 16.8 × 4.5 m).
- Wave-2 teapot spawn moved `(4,8.5)` → `(5,10.3)` (levels.ts;
  spec `(4,10.3)` fails the spawn audit — pole solid at (3.6,11)
  inside the tier-2 audit radius 1.125 m — so x nudged +1).
- `mergeStaticMeshes` now exempts animation-target nodes + subtrees
  (loader passes clip target names) — previously only name-regex
  parts were exempt, so animated props could freeze at rest pose.
- Audio: 22 WAVs → MP3 in `apps/game/public/sfx/tea-party/`
  (316 KB total). `audio.teaPartyCue()` sampled player (variant
  cycling, spatial), `preloadTeaParty()` on Ch.4 section enter,
  defend-start/complete wired, rattle+bang+scrape at the mad
  cutscene, `teaPartyAmbience(dist)` proximity steam loop + sparse
  clink/stir while the Mad Tea Party section is active.
  **Voice slots have no files and are not wired.**

## Gearbound draft1 (Chris Dec 24)

- 55,000 tris, single fused mesh, **unrigged, unanimated, gun +
  shield baked in**, 2.04 m, +Z. Optimized LOD0 →
  `assets/authored/clock-preview.glb` (785,980 B), registered as
  `operatorPreview:clock-preview` (extras.operatorPreviews).
- **Preview only**: AssetPreview swaps `operator:clock` previews
  (menu / loadout / store / featured) to the draft and suppresses
  the companion weapon (fused gun — no double). An equipped skin
  model still wins over the draft. **Playable animated `clock.glb`
  is untouched** and remains the in-game model.
- Catchphrase bug fixed: table keyed by display name, Game passes
  operator ids — alias map added (`clock→gearbound`, `gremlin→
  mischief`, `void→hex`, `xfactor-stock→xfactor`, `mono→rockfall`,
  `keytar→neonkeys`, …) + Gearbound hurt line.

## Draft2 needs (before Gearbound can replace playable clock.glb)

1. Rig (skeleton + skin weights) matching the operator rig/clip set
   (Idle/Walk/Run/Jump/Weapon_Aim/Weapon_Fire/Weapon_Reload/Death…).
2. Animation clips exported with the model.
3. Weapon separated from the body (own node/mesh) so loadout weapon
   swaps and viewmodel/world weapon logic keep working; shield
   separable or at least its own node.
4. Keep 2.04 m / +Z / feet origin; LODs welcome.

## Manifest / gremlin drift

Regen (`node tools/generate-assets.mjs`) rewrites
`assets/models/operators/gremlin.glb` from the canonical
`.gz.b64.part*` (7,107,480 B) over the committed 1.8 MB file.
That unrelated churn was reverted after regen — committed
assets/models gremlin stays 1.8 MB, manifest entry stays
7,107,480 B (pre-existing drift, unchanged by 0.24.3). Public
served copy (gitignored) is the 7.1 MB canonical model, as before.
