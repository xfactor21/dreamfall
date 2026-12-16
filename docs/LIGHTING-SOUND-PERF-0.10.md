# DREAMFALL 0.10 — Lighting / Sound / Performance (Passes 2–4)

Scope owned here: `engine/*`, `audio/*`, `worlds/buildWorld.ts`,
`worlds/monument.ts` (unchanged — pure logic, no meshes), `worlds/sky.ts`,
`worlds/fx.ts`, `tools/audit.mjs`. Not touched: characters/bots/assets,
`Game.ts`, version. Everything below either works with zero Game wiring
or lists the exact one-liner the parent adds at integration.

## Audit first (what 0.9.0 actually had)

- **Post**: MSAA HDR composer + UnrealBloom + vignette/saturation grade.
  No AO, no AA pass beyond MSAA, no per-chapter grade, fixed exposure.
- **Shadows**: one 2048 PCFSoft map in both builders. The quality
  scaler computed `shadowMapSize` per tier but Game never applied it.
- **Sound**: 120 BPM synth loop + flat one-shots. No pan, no distance,
  no reverb, no ducking, no ambience beyond the beat.
- **Draw calls** (headless census, worst case incl. shadow pass, before
  frustum culling — `engine/perf.test.ts`): arenas **439–956 draws /
  603–1233 total**, linear chapters **346–532 / 502–726**. The reported
  in-game 567–807 is the frustum-culled subset of the same census.
  Root cause: hundreds of small static meshes (perimeter, skyline,
  trim, props), each a draw + a shadow draw; loop-minted duplicate
  materials; edge LineSegments with per-call materials.

## Pass 4 — Performance (done first; it pays for Pass 2)

`worlds/fx.ts` gains a static batcher, wired into `buildWorld`:

- `dedupeMaterials(scene, exclude)` — loop-minted `std({color})`
  one-offs collapse to one material per identical render state
  (full prop key: colour/emissive/maps/roughness/blending/…).
- `batchStaticMeshes(scene, {exclude, hiddenOriginals, cellSize})` —
  merges static opaque meshes per (material, cast/receive shadow,
  indexed-ness, 64 m spatial cell) with transforms baked; edge
  LineSegments merge the same way. Cells keep frustum culling honest.
  Skipped by construction: transparent, shader materials, instanced,
  points/sprites, `userData.noBatch/monumentObjective/destructibleId`.
- **Colliders merge visually; originals stay in the graph hidden**
  (`visible=false` skips render + shadow map; Raycaster still hits
  them — verified in test). Raycast identity, monument objectives and
  AABB derivation are unchanged. Animated meshes (spinners, bobbers,
  pad rings, clock hands, beacons, moving platforms, pendulum, loom
  curtain, mono seam) are excluded.
- `makeDistanceCuller` in `buildWorld.update`: batched cells whose
  nearest point is past `fog.far` skip their draw (zero pop-in).
- `sky.ts`: glow/cloud sprites share one canvas texture per colour;
  clouds 14 → 10 (linear sprites 17 → 13).
- `drawCensus()` + budget assertions in `engine/perf.test.ts` lock
  the win in (arena ≤280 draws / ≤380 total worst-case).

### Measured (headless census, draws / total incl. shadow pass)

| Scene | 0.9.0 | 0.10 | Triangles |
|---|---|---|---|
| arena void | 487 / 614 | **208 / 231** | 79,540 (same) |
| arena burrow | 843 / 1084 | **225 / 288** | 159,183 (same) |
| arena clock | 956 / 1233 | **247 / 330** | 175,244 (same) |
| arena wonderland | 626 / 744 | **204 / 246** | 118,604 (same) |
| arena weave | 828 / 944 | **202 / 245** | 154,324 (same) |
| arena monolith | 439 / 603 | **139 / 155** | 69,122 (same) |
| linear ch1 | 464 / 642 | 161 / 206* | 151,804 (same) |
| linear ch2 | 346 / 502 | 147 / 195* | 85,276 (same) |
| linear ch3 | 451 / 665 | 171 / 240* | 116,506 (same) |
| linear ch4 | 532 / 726 | 217 / 279* | 167,406 (same) |
| linear ch5 | 528 / 717 | 178 / 235* | 150,478 (same) |
| linear ch6 | 369 / 530 | 171 / 233* | 89,848 (same) |

\* Linear numbers are a **simulation** in the test: `worlds/linear/map.ts`
is outside this pass's ownership and not wired yet. The simulation
merges everything except colliders (hidden-originals), so animated
meshes are merged too — real wiring must exclude them and will land
somewhat above these numbers, still far under the 250-draw budget
worst-case. **Parent wiring** (end of `buildLinearMap`, mirroring
buildWorld): collect animated refs (spinners + any arenaAnims-style
closures + beacons + platform rig + destructibles), then
`dedupeMaterials(scene, exclude)` +
`batchStaticMeshes(scene, {exclude, hiddenOriginals: colliders, cellSize: 64})`
+ `makeDistanceCuller(scene)` in update. Mark any other animated
mesh `userData.noBatch = true`. Destructible meshes must be excluded
(they toggle visibility) — they are also auto-skipped if they carry
`userData.destructibleId`.

Honest costs: merged geometry duplicates vertex data (non-indexed
groups stay non-indexed); build time rises slightly (merge at load,
measured test builds stay ~0.3 s/world in Node); 64 m cells cull
coarsely. No LOD system — distance culling is fog-bound only, and
particle counts are not tier-scaled (no tier reaches the builders).

## Pass 2 — Lighting / post (`engine/post.ts`, `engine/renderer.ts`)

Tier contract (Game's frame-time scaler picks the tier, so expensive
effects are self-protecting — blow the budget, drop a tier, effect off):

| Tier | Stack |
|---|---|
| low | direct render, no composer (unchanged) |
| medium | bloom 0.34 + grade + FXAA |
| high | bloom 0.55 + grade + GTAO half-res/8 samples/blend 0.75 + FXAA + CA 0.0012 |
| ultra | bloom 0.72 + grade + GTAO ¾-res/16/blend 0.9 + SMAA + CA 0.0022 + grain 0.035 |

- **GTAO** (`DreamGtaoPass`): contact-shadow AO, tier-scaled
  resolution (blend upscales). Transparent meshes, sprites and
  `userData.noAO` (light shafts) are hidden during its G-buffer render
  so volumes/glow don't write fake depth — stock GTAOPass only hides
  Points/Lines. Cost honesty: GTAO re-renders the scene for
  normals/depth, so high/ultra add roughly one culled scene pass of
  draws; the batching above is what makes that affordable.
- **AA**: FXAA medium/high, SMAA ultra, both after OutputPass (LDR),
  on top of existing MSAA target. 
- **Chapter colour grade**: tint/saturation/contrast/lift/vignette/
  exposure per chapter (brass clock, cyan void, green burrow, rose
  wonderland, violet weave, ember monolith), **auto-inferred from
  scene fog colour** (both builders use distinct fog per theme) —
  zero wiring. `post.setChapterGrade(chapterId|worldId)` overrides.
- **Dynamic exposure**: 16×4 luminance probe of the graded buffer
  every 45 frames (high/ultra), servo clamped [0.82, 1.28], ~1.4 s
  time constant. Failure disables probing silently.
- **Shadow tiers**: `applyShadowTier(scene, tier)` called from
  `post.setTier` — medium 1024, high 2048, ultra 4096 desktop /
  2048 coarse-pointer; normalBias tightens with resolution. This is
  the first time the scaler's shadow size actually reaches a light.
- **God rays**: `lightShaft` shader upgraded — animated dust streaks,
  source-bright core that bloom picks up, ground-pool fade, shared
  clock (no per-shaft update wiring; prunes disposed shafts). No
  screen-space radial-blur god-ray pass (needs sun screen position
  wiring; shafts + bloom carry the look).
- Fallback unchanged: any composer/pass failure → direct render.

Not visually verified in this pass (no browser in the subagent):
GTAO strength/radius, grade tints, CA/grain subtlety and exposure
target need a screenshot pass by the parent/Chris. Values are
conservative; all are single constants (`TIER_POST`, `CHAPTER_GRADES`).

## Pass 3 — Sound (`audio/engine.ts`)

Works today with existing calls; positional layer needs Game wiring:

- **Spatial**: `spatialize(listener, source)` pure math (equal-power
  pan from bearing, inverse-distance attenuation, ref 4 m, audible
  cue floor, silence past ~110 m) + `audio.setListener(x,y,z,yaw)`,
  `audio.playAt(kind, pos, opts)`, optional `pos` on
  fire/hit/kill/bossNova/bossStinger/enemyShoot/enemyGrowl/footstep.
  Stereo pan only — no HRTF/elevation (honest limit).
- **Reverb**: generated stereo IR convolver (seeded decaying noise,
  `impulseData` pure/tested); tail/wet per chapter (burrow 1.6 s dry
  → monolith 4.2 s). SFX send amounts per voice.
- **Ducking**: music bus ducks under kill/checkpoint/bossNova/
  bossStinger (`duckGainAt` envelope, tested); SFX/ambient untouched.
- **Chapter ambience**: looping filtered-noise bed (filter/gain per
  chapter, slow swell LFO) + scheduler motifs — clock escapement
  ticks + bell partial, code blips, forest chirps, music-box plucks,
  loom shuttle clicks, ember rumble/crackle. Defaults to clock;
  `audio.setChapter(chapterId)` switches bed + IR + motif.
- **Layered SFX**: fire = transient + body + tail + sub, voiced by
  weapon id (lance deep, scatter wide, rapid bright) with detune
  variance; hit/kill/ability/weave gain noise layers + reverb;
  checkpoint arpeggio follows chapter root. New: `enemyShoot`,
  `enemyGrowl` (detuned saw cluster + formant bandpass), `footstep`
  by surface (metal/stone/moss/wood/code/glass, alternating stride
  pan), `bossStinger(phase)` minor cluster + sub drop.
- All methods remain no-op-safe without AudioContext (tests cover).

**Parent wiring for full effect** (Game.ts/App.tsx, not done here):
`audio.setChapter(chapterId)` on session start; `audio.setListener`
per frame from player pos/yaw; pass positions to kill/bossNova;
`audio.footstep(surface)` on stride timer; `enemyShoot/enemyGrowl`
from dummy/bot fire + aggro; `bossStinger(phase)` where
`bossPhasesCrossed` fires; `post.setChapterGrade(chapterId)` optional
(fog inference already covers it).

## Verification

- `engine/perf.test.ts` — census budgets, hidden-collider raycast,
  update-after-batch, linear simulation (triangles identical).
- `engine/post.test.ts` — grades, fog inference, tier contract,
  exposure servo, half-float decode, shadow tiers.
- `audio/audio.test.ts` — beat math (existing) + spatialize,
  impulse decay/determinism, ducking, chapter profiles, API safety.
- `tools/audit.mjs` — structural checks for all of the above.
- Typecheck + full test suite: see parent report for the run.
