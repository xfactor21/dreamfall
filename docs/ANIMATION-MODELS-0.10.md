# Animation + Models — 0.10 Pass 1 audit

Plain words first: skeletal animation means a character has invisible
"bones" inside it (hips, spine, elbows, knees…) and the visible body
parts are attached to those bones. When a bone rotates, everything
attached to it moves around the joint — a shin swings around the knee,
not around its own middle. Before this pass, operators were loose parts
rotated around their own centres, so legs/arms swung like pendulums
pinned in the wrong place. That is fixed for operators. Enemies got a
jointed-parts overlay (below). This is a real step, not AAA yet — the
gap list at the bottom says exactly what remains.

## Operators — real skeleton (done)

- `apps/game/src/characters/rig.ts` — 18-bone `THREE.Bone` hierarchy
  (hips/spine/chest/neck/head, shoulder/elbow/wrist ×2, hip/knee/ankle
  ×2, weapon), `THREE.Skeleton`, parts as `SkinnedMesh` with rigid
  skin weights (each vertex 100% on one bone — puppet-style, honest
  scope; no smooth multi-bone weight painting over a sculpt).
- Segmented limbs: thigh+shin, upper-arm+forearm, so knees/elbows bend
  at the joint. Silhouettes/headgear/chest marks unchanged.
- Clips (hand-authored keyframes, shared across operators, bind by
  bone name): `idle`, `walk`, `run`, additive `aim`/`fire`/`hit`/
  `crouch`, preview poses `stage`/`guard`/`scout`/`lurk`, clamped
  `death` (fall back + sprawl + settle, revives clean).
- `OperatorAnimator`: idle/walk/run blend by ground speed, stride
  pinned to caller gait phase, additive layers eased, accent trim
  still pulses on the 120 BPM beat.
- Draw calls: parts merged by material at build (skin weights carry
  the bone per-vertex). **11–13 meshes per operator** (singer 7) from
  45–57 parts, vs 76–93 primitives in the operator GLBs.
- API compat kept: `operatorMesh`, `animateOperator` (new optional
  `dt`/`crouch`/`dead`/`pose`), `poseOperator`, preview trio,
  `setOperatorSkin`, `disposeObject`. New: `operatorFire`,
  `operatorHit`, `getOperatorAnimator`, `operatorClips`.
- Wired: BR bots (speed/aim/cover-crouch, fire recoil on shootMs
  reset, hit flinch on health drop, skeletal death instead of rigid
  group tip-over), menu/store preview (pose clips over idle).

## Enemies — jointed overlay (done, honestly not skeletal)

Enemy GLBs have **0 skins / 0 animations** (all 14; operators 13/13
too — see `node tools/asset-glb-report.mjs`). There is no skeleton to
play, so `characters/enemyRig.ts` classifies named parts
(leg/arm/head/jaw/tail/tendril/wing/rotor/orbit/gear/fin/eye/pendulum),
re-pivots each to its anatomical joint approximation (legs/arms/tails
pivot at the top of their bounds, heads at the neck, wings at the
inner edge), and drives them from gait phase + combat state:
counter-swing arms, alternating legs, aim raise on telegraph, jaw
chomp, gear spin, tail/tendril wave, eye flare, hit flinch, fire
recoil, death sprawl. Wired in `bots/dummies.ts` for both procedural
fallback and GLB bodies (geometry cloned before re-pivot; shared GLB
masters never mutated).

Limits: parts rotate rigidly, no vertex deformation, no hierarchy (a
shin does not inherit thigh rotation beyond shared phasing). The real
fix is re-exporting enemies skinned with the operator bone names —
the loader now preserves GLB animations and clones via
`SkeletonUtils`, so that swap needs no code change.

## GLB pipeline

- `tools/asset-glb-report.mjs` — census + structural validation of
  every served GLB (meshes/primitives/materials/skins/animations/
  triangles/bytes per category), `--json`, `--check` budgets
  (≤120 primitives, ≤1.5 MB per file). Current census: operators
  13 files / 1045 prims / 0 skins / 0 anims; enemies 14 / 458 / 0 / 0;
  weapons 12 / 456; props 25 / 297 (incl. 5 Sculta).
- `assets/optimize.ts` — `mergeStaticMeshes`: merges same-material
  static meshes (transforms baked, vertex colours preserved, skinned/
  named-animated meshes untouched). Loader applies it by default to
  prop/banner/terrain clones (one draw call per material).
- `assets/loader.ts` — `SkeletonUtils.clone` (skinned GLBs get their
  own bone hierarchy), `LoadedAsset.animations` exposed.
- `tools/validate-assets.mjs` — also checks the 5 Sculta GLBs +
  preview PNGs exist and parse.

## Sculta props (done, preview-checked)

`tools/asset-sculta-props.mjs` authors 5 hard-surface props in
Sculta-Pipe and exports via `npx -y sculta-3d@0.4.7` (external GPL
tool, authoring-time only, never vendored; only GLB output ships):
dream-crate (7 meshes), weapon-rack (8), gear-console (11), lantern
(11), barricade (7) — 500–2744 tris, 23–67 KB, base at y=0, detail
face +Z, planet.X violet/pink/cyan/brass. Preview PNGs were visually
checked (quad view) and iterated once (console desk gap, rack crest,
barricade legs/stripes). Registered in `assets/manifest.ts` as
`SCULTA_PROPS` + `scultaPropUrl()` — supplemental, canonical counts
untouched, **nothing places them in worlds yet** (placement is a
worlds pass).

Durability warning: `apps/game/public/models/` is gitignored and
`tools/generate-assets.mjs` prunes non-manifest GLBs on sync, so the
script also writes canonical copies to `assets/models/props/sculta/`.
Parent integration must add `props/sculta/*.glb` to the generator
keep-list/sync set or the next regen deletes the served copies.

## Tests

- `characters/rig.test.ts` (12): bone hierarchy for all 12 operators,
  SkinnedMesh binding + merge budget, rest bounds, clip library +
  additive marking, speed blending + phase-pinned swing direction,
  knee-joint bend, aim/fire/hit layers, death + revive, preview/pose/
  skin-swap, enemy classification + overlay motion, static merge.
- `assets/assets.test.ts`: + Sculta manifest registration.
- Relevant suites green: rig + assets + bots + br (50 tests).
  Full suite: 192 passed; the only failures are the concurrent
  engine pass's `engine/perf.test.ts` (not this pass).
- Typecheck: clean for this pass's files (same engine-pass error
  aside). `node tools/validate-assets.mjs` ✓,
  `node tools/asset-glb-report.mjs --check` ✓.

## Honest AAA gap (what this pass does NOT close)

1. **No sculpted/skinned character meshes.** Operators are still
   stylized primitives with rigid weights — joints will show gaps/
   overlaps at extreme bends, no muscle/skin deformation, no facial
   animation, fingers are mittens. AAA needs sculpted meshes with
   smooth weight painting (Blender/Mixamo-class pipeline) — the bone
   names + clip library here are the contract that export should use.
2. **Clips are hand-authored keyframes, not mocap.** No IK (feet are
   phase-synced, not planted — some foot skating on slopes/turns),
   no root-motion, no turn-in-place, no strafe/backpedal sets, no
   upper/lower-body split beyond additive aim. Death is one canned
   fall, not ragdoll.
3. **Enemies are not skinned at all** (overlay above). Their GLBs
   also carry 24–41 primitives each with no LODs.
4. **No LODs / impostors anywhere**; operator GLBs (76–93 prims,
   ~550 KB) are still heavier than the procedural rig and are not
   what BR/preview render — decide whether GLB operators replace the
   procedural rig (needs skinning first) or get retired.
5. **MP remotes are not animated** (`Game.ts` never called
   `animateOperator` — pre-existing; parent: one call per remote with
   speed from position delta + `dead: !st.alive`).
6. Sculta props are unplaced; no collision/placement data yet.

## Parent integration checklist

- [ ] Version bump (parent-owned) + build/deploy per standing rule.
- [ ] Generator keep-list for `props/sculta/*.glb` (above).
- [ ] MP remote `animateOperator` call in `Game.ts` (above).
- [ ] Optional `package.json` scripts: `assets:report`,
      `assets:sculta` (file not in this pass's ownership).
- [ ] `BrBots.dispose()` could reuse `disposeObject` for skeleton/
      mixer cleanup (left untouched — animation-calls-only scope).
- [ ] Chris playtest: BR bot gait/death, preview poses, enemy
      articulation — verdict owed before calling any of it fixed.
