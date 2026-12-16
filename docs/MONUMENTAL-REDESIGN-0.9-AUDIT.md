# DREAMFALL 0.9 Monumental Redesign — Implementation Audit

Date: 2026-12-16 · Version: **0.9.0** · Status: implemented, not pushed/deployed by this pass.

## What shipped

All six campaign chapters are now true linear A→B levels built around one
monumental main section. Each monument is a three-phase composite gate with
threshold/summit checkpoints; the validator enforces exactly one monument per
level, never opening the level, final-section only for Ch.4, and monument par
≥35% of level par (actual ≈47–51%).

| Chapter | Monument | Phases | Par |
|---|---|---|---:|
| Ch.1 Gearheart Run | Gearheart Clocktower | gear hall clear → gear-lift climb → bell chamber resonance ×3 | 315s |
| Ch.2 Codefall Run | Codefall Lake & Matrix Waterfall | code-lake collect → waterfall climb → summit pylon charge | 310s |
| Ch.3 Rootway | The Hollow Elder | root cathedral clear → canopy crossing → heart-spore defend 40s | 325s |
| Ch.4 Down the Rabbit Hole | The Red Queen's Castle (final ~40%) | drawbridge winch charge → courtyard clear → great-hall cage charge, phased Queen | 335s |
| Ch.5 Loom of Echoes | The Loom of Echoes | weave crossing collect → shuttle ride → echo statues destroy ×3 | 340s |
| Ch.6 The Black Door | The Black Door | shard climb → seal crystals destroy ×3 → threshold clear, phased Monolith Warden finale | 355s |

Ch.5 and Ch.6 are converted from arena-counter/boss-only trials to full linear
levels. Content data, campaign copy, pars, modes, goals, titles, and rewards
were reconciled to the linear design (Ch.5 reward 1400, Ch.6 reward 1800).

## Arena incorporation

Each BR arena now carries its monument redesigned for 12 combatants and a
shrinking ring, with platform contracts, volumes, and bot waypoint graphs:

- **Clock:** enterable tower, gear hall, lifts, bell chamber high ground.
- **Void:** centre code lake (hazard-or-hide), waterfall derez climb, spire.
- **Burrow:** hollow trunk around the Mother, twin spore-geyser lifts, canopy
  branch ring to the cap, root tunnels, pond hazard-or-hide.
- **Wonderland:** castle hall/courtyard, ramparts, turret balconies, tea-moat
  ring, secret west door, hedge cover, banners/stained glass.
- **Weave:** Loom centre-north, warp-curtain thread-saw divider with centre
  gap, shuttle route, thread bridges to spool decks, echo-statue cover, ghost
  replay.
- **Monolith:** Black Door, shard spiral, broken-ring mid tier, seam-beam lane,
  ember updraft, gravity-pulse column, summit perch.

Wonderland/Weave/Monolith no longer fall through to Burrow/Clock perimeter,
block dressing, prop scatter, or ambient dressing; each has its own perimeter,
cover dressing, scatter, particles, and monument solids.

## Enemies, characters, skins

- Roster is now 18 enemy types, three distinct types per chapter, all placed.
- New Ch.5 types: Thread Wraith (flyer), Echo Archer (sniper), Spool Golem
  (brute). New Ch.6 types: Shard Bat (flyer), Monolith Acolyte (rifleman),
  Husk Brute, plus the Monolith Warden boss variant (scale/asset override on
  the Husk Brute roster slot).
- New procedural meshes are rounder/sculpted with distinct silhouettes, named
  wing/orbit parts, weak-point glows, and per-type palettes. Existing enemy
  life pass: velocity-driven bob/bank/pitch, hit flinch, contact shadows,
  death dissolve (emissive burn, fade, shrink/sink) with clean respawn reset.
- Operators: rarity material finishes, beat-pulsing accent trim, named limbs,
  procedural gait/lean/aim pose, and preview poses from content. BR bots use
  the same gait animation. Alice received a hero pass: layered dress/apron,
  face/eyes/blush, hair strands, bow, arms/hands.
- Honest limit: this is procedural named-part animation, **not skeletal
  animation**, mocap, cloth simulation, or facial rigging. New Ch.5/Ch.6
  enemies are procedural-first; no GLBs exist for them yet, so the fallback
  mesh is the shipped visual.

## Graphics / IBL

IBL is implemented with the existing Three version: an equirect canvas
environment generated from each world's sky gradient plus accent light blobs,
assigned through `scene.environment` / `scene.environmentIntensity` (Three's
internal PMREM conversion). Also present: generated PBR normal/roughness maps,
soft round-sprite particles, glyph water shader with ripples/foam, light
shafts, geometry/material caches, ACES tone mapping, PCF-soft shadows, HDR
MSAA composer, UnrealBloom, and grade/vignette post.

Honest limits: no global illumination, volumetrics beyond fake shafts, ray
tracing, LOD/occlusion system beyond frustum/quality scaling, KTX2/Draco asset
compression, or baked lightmaps. Textures are procedural canvas work. The
target remains **premium stylized indie, not AAA**.

## Boss phases and objective wiring

- Boss phase framework: phase 2 at 66%, phase 3 at 33%, crossed-threshold
  detection unit-tested.
- Red Queen and Monolith Warden summon ranks once per crossed threshold;
  nova/enrage generalized to any campaign boss placement; `setBossPhase`
  flares monument visuals (castle/door seam read).
- Shootable monument objectives are generic and single-counted by key: bell
  (on-beat, chamber-only), seal crystals, echo statues, and leaf cover
  (cover removal only, does not inflate destroy counts). Destroyed objectives
  hide their mesh and remove collider/solid.
- Gravity-pulse volumes lift the player while active and report idle state for
  prompts; BR bots ride gravity columns with simple upward drift. Environmental
  prompts cover gravity, seam beam, thread-saw curtain, spore geysers, and tea
  moat.

## Verification

- `./node_modules/.bin/vitest run` — **13 files, 169 tests passed**.
- `apps/game`: `../../node_modules/.bin/tsc -p tsconfig.json --noEmit` — clean.
- `apps/game`: `../../node_modules/.bin/vite build` — passed
  (index JS 696.37 kB / gzip 222.91 kB; three chunk 576.45 kB / gzip
  147.88 kB; CSS 29.60 kB / gzip 6.98 kB).
- `node tools/audit.mjs` — **AUDIT PASS**.
- Screenshots: `docs/screenshots-0.9/` (one per monument, canvas captures via
  the `?shot=` deep link) plus `stats.json` renderer stats.

Renderer stats from the screenshot pass (854×480 headless SwiftShader,
monument framing): 567–807 draw calls and 153k–237k triangles depending on
chapter. That is **above** the design doc's ≤250 campaign draw-call budget;
geometry/material caching exists, but static dressing is not merged/instanced
enough yet. This is the clearest remaining performance debt and should be
measured on real hardware before any frame-rate claim. No phone/desktop FPS
claim is made here.

## Known limits / playtest risks

- No push/deploy in this pass; parent handles approval/deploy.
- Chris + daughter playtest is still the verdict: monument traversal feel,
  divider-gate bypasses, enemy ground support on decks/canopy/summit, shuttle
  carry timing, gravity-column steering, and boss-summon reachability need
  hands-on confirmation.
- Some monument state is visual-first: Ch.3 root bridge/heart bloom are present
  before the defend completes; Ch.4 drawbridge deck is present while the winch
  charges and gate bars are visual; Ch.6 door halves part visually while their
  solids stay put (centre gap remains the route). Director gates still enforce
  progression order.
- Ch.5 chasm crossing is build-assisted rather than strictly forced; anchor
  pillars/trench escape avoid soft-locks at the cost of a hard gate.
- Draw calls exceed budget (above). Asset compression/lazy loading and dynamic
  resolution beyond the existing quality scaler remain future work.
- No skeletal animation, navmesh, rigid-body physics, cutscenes, VO, or
  netcode improvements are claimed.

## AAA assessment

Not AAA, and not close in production terms: no mocap/skeletal rigs, no
photogrammetry or sculpted high-poly assets, no GI/volumetrics, no cinematic
cutscenes/VO, no navmesh AI, and draw calls above the project's own budget.
What 0.9 does deliver is a coherent premium-stylized-indie step: six linear
levels each built around a traversable monument with a distinct verb, the same
monuments redesigned as BR arenas with bot waypoint graphs, distinct enemy
rosters per chapter, IBL/PBR/water/soft-particle graphics, and honest
checkpointed progression. The next quality jump is playtest-driven traversal
polish plus draw-call reduction, not more feature surface.
