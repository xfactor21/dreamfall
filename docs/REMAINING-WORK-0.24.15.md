# DREAMFALL — Remaining work inventory for 0.24.15

Compiled Dec 25, 2026, read-only audit. No code changed by this inventory.

## Ground truth verified

- Local repo `~/workspace/game-concept/dreamfall`, branch `master`,
  HEAD `a3f4d58` = 0.24.14 (schematic SEC-1..4, 8:00 par, relics,
  signposts). `package.json` / `apps/game/package.json` /
  `apps/desktop/package.json` all `0.24.14`. Working tree clean at audit.
- **Remote discrepancy (flag, do not assume):** task brief said remote
  0.24.13, but local `origin/main` ref is `1b343b4` (0.18.0 snapshot)
  and there is no local `origin/master` ref. Either the remote moved
  under a ref this clone has not fetched, or 0.24.13/0.24.14 are
  local-only. First 0.24.15 step: `git fetch` + reconcile before push.
  Per default below: push when done, **no web deploy** (web stays
  0.16.3; pushes auto-trigger failing Vercel pnpm frozen-lockfile
  builds — known, ignore those failures, do not "fix" by relaxing
  pnpm minimum-release-age).
- Sources: `~/MEMORY.md`,
  `~/memory/topics/dreamworld-dream-engine-dreamfall.md`,
  `docs/SCHEMATIC-LEVELS-0.24.14.md`,
  `~/workspace/your_files/dreamfall-schematic-editor-dec25/SCHEMATIC-EDITOR-SPEC.md`
  + `schematic-maps.json` (6 chapters, seed docs 30–35 items /
  30 barriers / 12–14 route pts each, bounds −21..21 × −72..72,
  Ch.4 z −75..72), and code as cited per item.
- Editor Space `wonderland-blockout-editor` source at
  `~/workspace/ts-spaces/wonderland-blockout-editor/` already has
  `client/src/schematicData.ts` (175 KB) wired into `App.tsx`
  (overlay, panel, seed-to-new-test-map, mechanic/cycle/pace fields).
  Spec §5 items 1–6 appear landed; acceptance (Wonderland still
  59 items/35 walls, phone-width, no console errors) is **not**
  verified by this audit — see §3.

## Standing defaults (apply without asking)

- **Relic grant = SEC-2** (mid-chapter shrine, per schematic-maps.json
  `unlockable.grantPoint`), so SEC-3/4 can teach + require it. This
  supersedes 0.24.14's end-of-chapter grant as the 0.24.15 target;
  see §2.7 for migration care.
- Push when done (scoped to this build); **no web deploy**; EXE primary,
  APK for tablet; delete old APK download before fresh install;
  never deflate `resources.arsc` (store + align).
- **Dreamworld main FROZEN** (proper BUILD 0.12 live; Dec 25 rewrite
  shell incident). Nothing in this list touches Dreamworld.
- Testing mode: everything free, unlock by clicking; limited/purchasable
  pricing stays dormant behind its flag.
- Halo-exact controller everywhere incl. menus (0.24.11 mapping is
  canon; deployable walls/ramps stay removed).
- Roster exact: base = Mischief, Gearbound, Hex, xFactor, Wanderer,
  Rockfall, NeonKeys; extras unlockable (Dream Rookie, Dream Central
  Host, Starlight Singer, Wake Surfer, Burrow Scout, Nightmare Husk);
  limited Alice (Dark Mirror), Card Knight (Crimson Heart base +
  Shadow Spade alt), Chris. No Gilded Card Knight, no EGO skin.
- Chris's teapot model stays; no new teapot asset, no enemies in
  asset packs.
- No synthesized model audio: model maker makes sounds, zipped in kit
  with triggers. Ego synth WAVs are not a substitute. (Existing synth
  game SFX/music bed is separate and stays.)
- Kit standard: ask base-model-or-make-one first; one sheet, boxed
  poses, weapon multi-views + idle/aim, stats/specs, nothing cut off,
  production prompt with rig/animations baked; unique weapon per
  character; supplied kits implemented as current version, built on.
- Honest framing: stylised primitives + GLB kit, not AAA. A named
  defect is not fixed until Chris retests. Chris playtest of
  0.24.13/0.24.14 is still owed — every "done" below is code-done,
  not verdict-done.

Legend: **[DO-NOW]** = implementable without Chris input ·
**[NEEDS-CHRIS]** = his verdict/asset/device/account required ·
**[DESIGN-DEFAULT]** = proceed on stated default, flag in build notes
so he can overrule.

---

## 1. Release / repo hygiene

- [ ] **[DO-NOW]** Fetch + reconcile remote (see discrepancy above);
  confirm where 0.24.13 actually lives before pushing 0.24.15.
  Files: git only. Do not force-push over parallel history.
- [ ] **[DO-NOW]** Version bump 0.24.14 → 0.24.15 in root
  `package.json`, `apps/game/package.json`, `apps/desktop/package.json`,
  Android versionName/versionCode (hundredths pattern: 2415), and any
  in-menu version string (`apps/game/src/ui/App.tsx` footer).
- [ ] **[DO-NOW]** Full gate before presenting: `pnpm typecheck`,
  `pnpm test` (vitest), `node tools/audit.mjs`,
  `node tools/validate-assets.mjs`, `node tools/mp-smoke.mjs`.
  Known pre-existing failure: Cheshire 11 vs 12 (§4) — fix it in
  0.24.15 so the suite is green, or explicitly re-pin with reason.
- [ ] **[DO-NOW]** Build EXE (`pnpm desktop:portable` /
  `desktop:build`) + APK; deliver both; note unsigned status.
  Web: do not deploy.
- [ ] **[NEEDS-CHRIS]** Playtest verdict on 0.24.13 Gearheart +
  0.24.14 schematic/relics (look, signpost legibility at phone size,
  par feel). Blocks calling any of §2 "done" in his terms.

## 2. Schematic geometry gap, per chapter

0.24.14 shipped the *data* layer: `SCHEMATIC_BY_CHAPTER` in
`apps/game/src/worlds/linear/schematic.ts`, attached in `levels.ts`,
validated by `validateLinearLevel`, pinned by `schematic.test.ts`,
signposted in `map.ts` (`buildLinearMap`, `schematic-landmark-SEC-n`
sprites ~line 1616), shown in `App.tsx` campaign cards/detail.
What it did **not** do: rebuild geometry to sheet bounds
(−21..21 × −72..72, four 42×36 m section bands, SEC centers
z +54/+18/−18/−54), re-section the director to exactly SEC-1..4,
build bespoke landmark meshes, or implement sheet verbs that were
only approximated. Per chapter:

### Ch.1 Gearheart Run — boss Tower Warden, relic Clockwork Grapple
- [ ] **[DESIGN-DEFAULT]** Bounds/sectioning: authored district
  (−92..68 × −106..68, 5 director sections: `gear-yard`,
  `gearheart-clocktower` monument [gear-hall/gear-lift-climb/
  bell-chamber], `warden-stairs`, `crooked-gearworks`,
  `clocktower-defense`) wins over sheet bounds — keep. Gap is
  presentational: SEC-2 and SEC-3 both map to phase
  `gear-lift-climb`, SEC-4 bell and Warden duel are sequential
  sections, and Crooked Gearworks + Clocktower Defense have no SEC.
  Default: keep overlay mapping, add signposts/HUD text naming the
  two extra sections as post-SEC-4 beats rather than re-sectioning.
  Files: `schematic.ts` (Ch.1 entry), `levels.ts` `CH1_GEARHEART_RUN`,
  `map.ts` signpost block.
- [ ] **[DO-NOW]** Bell-stun verb: sheet says "strike Great Bell 3×
  to stun Boss"; game has no stun system, hint says strikes "rattle
  him". Implement real stun: bell strikes set a flag the Warden
  reads (stagger window / reduced adds / exposed weak point).
  Files: `director.ts` (resonant phase completion),
  `apps/game/src/bots/dummies.ts` / enemy AI for `tower-warden`,
  `levels.ts` bell-chamber + warden-stairs hints; test in
  `linear.test.ts`.
- [ ] **[DO-NOW]** Landmark meshes: "Werdalrien Stairs", Checkpoint
  Shrines, Gearheart Key pickup are signpost/text only. Build
  bespoke low-poly meshes in `map.ts` `buildClocktowerMonument()`
  (line 616) + key pickup via existing `makePickup` in
  `worlds/physics.ts` path used by `map.ts`.
- [ ] **[NEEDS-CHRIS]** Whether Crooked Gearworks / Clocktower
  Defense (his authored additions) should get their own sheet/SEC
  numbering or stay unnumbered.

### Ch.2 Codefall Run — boss Null Brute, relic Glitch Dash
- [ ] **[DESIGN-DEFAULT]** Sectioning: `glyph-causeway`,
  monument `codefall-lake-waterfall` [code-lake/waterfall-climb],
  `null-gate`, `spire-overload` = 4 director sections but SEC-4
  order is Brute→overload (sheet compresses overload+Brute).
  Default: keep order, signpost Null Gate at SEC-4 (already).
  Bounds default (−20..20 × −76..62 in `levels.ts` validator
  fallback) vs sheet −21..21 × −72..72: default keep shipped
  bounds; do not move geometry for 1–4 m of sheet fidelity.
- [ ] **[DESIGN-DEFAULT]** Shards: need 5, 7 placed (sheet1 need +
  sheet2 count) — pinned in tests, keep unless Chris overrules.
  Files: `levels.ts` code-lake section, `schematic.ts` Ch.2 SEC-2.
- [ ] **[DO-NOW]** De-rez platform timing/teach: platforms exist
  (`CH2_MONUMENT_PLATFORMS` in `worlds/monument.ts`,
  `buildCodefallMonument()` map.ts:749); sheet wants climb "on the
  beat" + flicker gate requiring Glitch Dash after SEC-2 grant
  (§2.7). Add dash-gate volume + beat-synced flicker if not present;
  verify fall recovery (no soft-lock) in `linear.test.ts` BFS audit.

### Ch.3 Rootway — boss Mother Guardian, relic Spore Glide
- [ ] **[DESIGN-DEFAULT]** Sectioning: `fern-hollow`, monument
  `hollow-elder` [root-cathedral/canopy-crossing/heart-spore],
  `resonance-roots`, `mother-guardian`. SEC-2/3 fold into monument
  phases; root-cathedral clear precedes SEC-2. Default: keep.
- [ ] **[DO-NOW]** Canopy bridge + geyser geometry audit vs sheet:
  `CH3_SPIRAL_STEPS`/`CH3_GEYSERS` in `worlds/monument.ts`,
  `buildHollowElderMonument()` map.ts:847. Sheet SEC-3 wants
  bridge crossing *then* Heart-Spore defend with geysers as fast
  lane; verify bridges are traversable without glide pre-grant and
  glide-shortcut after SEC-2 grant. Spore-light count = 4 (pin).
- [ ] **[DO-NOW]** Mother Grove / Resonance Roots landmark meshes
  beyond signposts (same pattern as Ch.1).

### Ch.4 Down the Rabbit Hole — boss Red Queen, relic Cheshire Blink
- [ ] **[DESIGN-DEFAULT]** Authored v4 placement wins: 59 items,
  west wing, bounds −32..20 × −74..65 (`ch4-wonderland-placement.json`
  beside `levels.ts`; editor saved map 59 items/35 walls must never
  be overwritten). Sheet bounds/overlay are reference only.
- [ ] **[DO-NOW]** Hall of Doors riddle: currently wave-clear gated
  checkerboard nodes, not a logic puzzle (honest limit in 0.24.14
  doc). Implement actual door-riddle interaction (sequence/choice
  doors) in `director.ts` + `levels.ts` `hall-of-doors`, or keep
  and label honestly in HUD. Default if built: wrong door = wave
  ambush, right door opens gate; no soft-lock.
- [ ] **[DESIGN-DEFAULT]** Drawbridge winch sits in SEC-4 castle
  monument (`buildCastleMonument()` map.ts:969, phases
  drawbridge/courtyard/great-hall) though sheet lists it under
  SEC-3 tasks. Default: keep placement, fix task text mapping in
  `schematic.ts` Ch.4 SEC-3 so HUD doesn't promise winch in
  Mad Tea Party section.
- [ ] **[DO-NOW]** Castle shell follow-ups (0.24.12 doc): pack audio
  (gate/bridge/hall/courtyard WAVs + events.json) and COL proxies in
  Drive not wired; drawbridge clips ship undriven (rest pose =
  lowered); hall rear extends ~1.4 m past procedural north wall
  (possible rear-tower intersection); causeway visual deck wider
  than 7 m collision bridge; animated gate bars/suit crests lost
  until maker supplies. Files: `map.ts` castle block (~line 2023,
  2688), `apps/game/src/audio/engine.ts`. Audio: only wire pack
  audio if it is maker-supplied (it is, per castle doc) — no synth
  substitutes.
- [ ] **[NEEDS-CHRIS]** Castle look/gate readability/hall clipping
  playtest; whether schematic overlay implies any change to saved
  Wonderland (assumed: saved = canon).

### Ch.5 Loom of Echoes — boss Spool Golem, relic Echo Thread-Hook
- [ ] **[DESIGN-DEFAULT]** Sectioning: `atelier-gardens`, monument
  `loom-of-echoes` [weave-crossing/shuttle-ride], `echo-gallery`
  (statues), `loom-heart`. SEC-1 statues also recur in finale.
  Default: keep; ensure schematic task text matches actual order.
- [ ] **[DO-NOW]** Thread-bridge weave verb: crossing uses Anchor
  Shards (`CH5_MONUMENT_PLATFORMS`, `buildLoomMonument()` map.ts:1190);
  sheet wants woven bridges appearing + hook anchors after SEC-2.
  Verify bridge-appear animation/state + add hook-anchor points
  for §2.7 relic. Echo statue count = 3 in SEC-1 (pin in test).
- [ ] **[DO-NOW]** Shuttle ride: warp curtain + ride exist; verify
  guest/co-op replication of ride state (§6) and fall recovery.

### Ch.6 Black Door — boss Monolith Warden, relic Gravity Boots
- [ ] **[DESIGN-DEFAULT]** Sectioning: `shattered-approach`,
  monument `black-door-climb` [shard-climb/seal-crystals/threshold],
  `broken-ring`, `monolith-warden`. Boss `typeId:'husk-brute'` in
  `schematic.ts` — verify that is intentional (name Monolith Warden,
  husk-brute body) or give it a distinct type in `enemies.ts`.
- [ ] **[DO-NOW]** "Untie the door seams" has no interaction —
  objective text + seam-crystal verbs in SEC-1/summit only.
  Implement seam-untie interaction at the door (hold/sequence,
  gravity-boots-gated reach points per sheet) in `director.ts` +
  `levels.ts` `monolith-warden` + `buildBlackDoorMonument()`
  map.ts:1324. Seam crystal count = 3 (pin).
- [ ] **[DO-NOW]** Gravity columns (`CH6_GRAVITY_COLUMNS` in
  `worlds/monument.ts`): verify rising-column ride + wall-run/
  gravity-flip sheet verb is either implemented or honestly
  downgraded in task text (currently jump-velocity relic only).

### 2.7 Relics: SEC-2 grant + real verbs (cross-chapter)
Current: granted on chapter completion (`save.relics` in
`apps/game/src/ui/save.ts`, derived via `ownedRelics()` in
`schematic.ts:190`), applied as movement modifiers by
`applyRelicMovement()` (`schematic.ts:206`, called in
`apps/game/src/gameplay/Game.ts:2257`): Grapple = air-dash lift 2.8,
Glitch Dash = cooldown 900 ms, Spore Glide = fall cap −2.2,
Cheshire Blink = dash speed 20.5, Thread-Hook = lift + pull to 18,
Gravity Boots = jump 9.9. No aiming, anchors, FX, or shrines.
- [ ] **[DESIGN-DEFAULT]** Move grant to SEC-2 shrine pickup per
  chapter (schematic-maps.json grant points: Ch.1 Clocktower Lift,
  Ch.2 Codefall Lake after shards, Ch.3 Hollow Elder ramp, Ch.4
  Mushroom Forest, Ch.5 Thread Bridges after first Anchor Shard,
  Ch.6 Gravity Climb base). Migration: keep `ownedRelics()`
  derivation from completed chapters so old saves keep relics;
  shrine grant writes `save.relics` immediately (persist mid-chapter
  death). Files: `schematic.ts`, `director.ts` (shrine objective),
  `map.ts` (shrine meshes/pickups per monument builder), `save.ts`,
  `App.tsx` (campaign detail text), `schematic.test.ts`.
- [ ] **[DO-NOW]** Teach + require beats in SEC-3/4 per JSON
  `requiredAfter` (pendulum gap/bell ropes; de-rez gaps/Brute dodge;
  canopy gaps/grove ring; Tea River flank/winch/Queen dodges;
  shuttle boarding/heart ring; climb/ring wall/seam points) —
  with anti-soft-lock: every required gate must have a slower
  no-relic route or re-grant shrine before it (co-op guests and
  chapter-skip testing mode must not hard-lock).
- [ ] **[DO-NOW]** Real targeted verbs vs modifiers: grapple/hook
  anchor targeting + pull, blink teleport (not just faster dash),
  glide updraft columns, dash i-frames/flicker gates, gravity
  wall-run. This is the big one — scope as its own phase with
  tests in `schematic.test.ts` + `linear.test.ts` traversability.
  Files: `Game.ts` movement/dash, `input/controls.ts` (Halo mapping
  must not break; relic verb rides dash/jump buttons), `map.ts`
  anchor placement, `worlds/physics.ts` volumes.
- [ ] **[DO-NOW]** Relic FX/audio: use existing synth SFX system for
  game-feel cues (allowed — not model audio); no new model kits.
- [ ] **[NEEDS-CHRIS]** Feel verdict per relic; whether end-of-chapter
  completion should *also* celebrate relic (now already owned).

### 2.8 Cross-chapter schematic polish
- [ ] **[DO-NOW]** Par 480 s is stars threshold only, no timer fail
  state — keep, but verify section pars sum to 480 per chapter in
  `levels.ts` + campaign.json stars; add validator check in
  `validateLinearLevel` if absent.
- [ ] **[DO-NOW]** BR arenas unchanged by sheets (sheet BR side =
  existing arena redesigns) — verify arena↔chapter correspondence
  still holds after any geometry change; `apps/game/src/bots/br.ts`.
- [ ] **[DO-NOW]** Signpost legibility: canvas sprites 7.2×1.8 m in
  `map.ts`; check at phone size, ensure no fight-lane blocking,
  depth/occlusion sane. Screenshot audit per chapter.

## 3. Editor simulation gap (`wonderland-blockout-editor`)

Spec §4 honest assessment stands: editor blocks out + annotates;
it does not simulate. §5 items appear landed in source
(`schematicData.ts`, overlay/panel/seed, `Item.mechanic`/`cycle`,
`RoutePt.y`/`paceTargetSec` in `App.tsx`); remaining:
- [ ] **[DO-NOW]** Acceptance verification (spec §5): saved
  Wonderland still 59 items/35 walls after edit + after seeding Ch.4
  copy; seeding each chapter creates distinct test map opening with
  4 named sections/route/boss/unlockable; overlay toggle does not
  dirty doc/`updatedAt`; panel correct for all 6; Check sheet
  schematic pass/warn; phone-width usable; no console errors;
  generator/test-maps/import-export/3D tour still work. Files:
  `~/workspace/ts-spaces/wonderland-blockout-editor/client/src/App.tsx`,
  `mapsData.ts`, `schematicData.ts`, `Tour3D.tsx`,
  `server/src/actions.ts` (`createMap`).
- [ ] **[NEEDS-CHRIS]** Phone retest of editor (mobile dots until
  category selected, no auto detail popups, scroll pan/pinch zoom,
  section move, route tool, 3D tour) — owed since Dec 24/25.
- [ ] **[DO-NOW]** Simulation gaps (explicitly out of scope for the
  schematic edit, still open): no floor/elevation model (item `y`
  cosmetic; sections/route/barriers flat), no moving/timed platform
  model (de-rez, pendulum, lift, shuttle, gravity columns,
  drawbridge, thread bridges = static + note), no traversal
  reachability validation (gap vs ability), no boss phase/trigger/
  meter logic, no structured task counters, pacing unmeasured
  (walk = route/6 m/s only). Smallest honest steps: mechanic/cycle
  fields (landed), pacing readout vs 480 s in Check sheet, route
  markers raised by `y` in Tour3D labelled "tour, not simulation".
- [ ] **[DO-NOW]** Catalog completeness: schematic enemies/props
  (brass-lancer, gear-rusher, sniper, stalker, bark/root husks,
  thread-wraith, shard-bat, acolyte, glyph-pylon, spore-geyser,
  gravity-column, seam-crystal, echo-statue, shuttle, unlockable
  pickups…) render + re-addable from asset browser; theme section/
  boss names = schematic canon without renaming saved Wonderland
  sections. Files: `mapsData.ts` THEMES/CATALOG.
- [ ] **[DO-NOW]** Export→game pipeline: editor JSON beside
  `levels.ts` is manual interpretation today (bounds metadata
  drifted from items twice: Ch.1 editor −17..17/−61..61 vs items,
  Ch.4 −20..20 vs west items). Closing gap = editor exporting
  sections/phases/placements in `levels.ts` schema with
  `validateLinearLevel` running on import. Files: editor
  `server/src/actions.ts` export, game `levels.ts`/`director.ts`.
  Default split stays: Chris blockouts → Ego wires verbs/balance.
- [ ] **[DESIGN-DEFAULT]** Boss phase counts for non-Queen bosses
  invented from task beats; enemy counts/waves are pacing estimates.
  Keep flagged as estimates in editor data until Chris confirms.

## 4. Cheshire 11 vs 12

- [ ] **[DO-NOW]** Pre-existing failing test: `linear.test.ts:95`
  expects 12 `cheshire-drone` placements in Ch.4, actual 11
  (`levels.ts` lines 421, 438–441, 454, 489, 491). Comment says
  "0.18.1 hall wave-2 cheshire" — a placement was lost in a later
  placement pass (likely v4 authored placement). Decide by design,
  not by making test pass blindly: Chris direction is Cheshire
  floating anytime to mix it up, HQ model everywhere
  (`cheshirePlacement()`/`CHESHIRE_ASSET_ID='cheshire-hq'` in
  `enemies.ts:218`). Default: restore 12th placement in hall-of-doors
  wave 2 at a non-gate-blocking spot, keep test at 12; if authored
  v4 intentionally has 11, re-pin test to 11 with comment citing v4.
  Verify spawn-order audit (`WONDERLAND_SPAWN_ORDER` in
  `enemies.ts:257`) and BFS traversability still pass.
- [ ] **[NEEDS-CHRIS]** Only if placement choice changes fight feel
  he authored — otherwise default above stands.

## 5. Red Queen attacks: 3 rounds in code vs 4-cycle pack v2

Code: `apps/game/src/bots/redQueen.ts` — `QueenRound = 1|2|3`,
14 attacks (R1 axe_chop/scepter_volley/summon_ranks/cage_swing;
R2 thorn_lanes/rose_nova/shuffle_teleport/paint_channel;
R3 axe_combo/execution_dash/guillotine_hearts/mirror_alice/
cage_yank/spiral_volley), hazards in
`apps/game/src/gameplay/queenHazards.ts`, clips fall back in
`bots/dummies.ts` (`resolveQueenClip`). Chris Dec 25 direction:
design 2 card-armor, no hat/scepter, large staff with long twisted
knife as first weapon, stronger powers each health round, elaborate
sheet: 2 attacks per health cycle, angrier/more unhinged each round;
pack v2 cycles: C1 volley/Heartrend, C2 snare/Glassstep,
C3 Execution Dash/Mirror Court, C4 Meteor Card Rain/Phantom
Heartrends. Supplied Queen base GLB is sculpt/rig base only
(500k tris, fused gray, needs decimation/armor/clips; second upload
byte-identical) — not production.
- [ ] **[DO-NOW]** Reconcile attack set: map pack v2 named attacks
  onto/into `QUEEN_ATTACKS` (Heartrend, snare, Glassstep,
  Mirror Court, Meteor Card Rain, Phantom Heartrends are not in
  code by those names; execution_dash exists). Decide 3 rounds
  (code + cage notches 0..3 + poolMul [0.75,0.9,1.05]) vs 4 cycles
  (pack) — **[DESIGN-DEFAULT]** keep 3 health rounds in game,
  fold C4 attacks into round 3 as enrage set, unless Chris says
  4 rounds. Update `redQueen.ts`, `queenHazards.ts` (hazard
  implementations per attack), `redQueen.test.ts`, editor
  `mapsData.ts` boss role text ("2 attacks/phase" currently).
- [ ] **[DO-NOW]** Weapon identity: scepter_volley/spiral_volley
  assume scepter; Chris direction is staff + twisted knife, no
  scepter. Rename/re-skin volley origin to staff, add knife melee
  as first weapon; clip fallbacks in `dummies.ts` updated.
  Never call her leXy (audio standard).
- [ ] **[NEEDS-CHRIS]** Production Queen model/kit (decimated,
  armored card-armor design 2, rigged, clips, maker audio in kit)
  — base GLB not production; do not synth her voice/SFX as kit
  audio. Interim: current in-game Queen stays.
- [ ] **[DO-NOW]** Verify cage/Alice: cage drops notch per round,
  only final round kills/opens; Alice caged floating, noticeable,
  not interactable (Dreamworld foreshadow is separate/frozen —
  DREAMFALL cage behaviour per current build). Guest replication
  of Queen hazards: see §6.

## 6. Card Knight glyph

Memory: Crimson Heart base + Shadow Spade alt, 2.70 m, hearts
recolor but glyph still spade-shaped. Code: enemy
`card-knight` → asset `card-knight-sentry` (`enemies.ts:95`),
playable `royal` → `card-knight-sentry` (`bots/dummies.ts:180`),
scale `2.70/1.76` (`dummies.ts:460`), manifest has
`card-knight-hearts` ("Card Knight — Crimson Heart"),
`card-knight-spades`, `card-knight-sentry` GLBs; procedural
fallback `operatorMesh.ts` 'royal' case draws octahedron "spade"
chest glyph regardless of suit; `App.tsx:916` copy says Crimson
Heart base / Shadow Spade alt.
- [ ] **[DO-NOW]** Audit which GLB each surface loads (menu/loadout/
  store preview, playable avatar, enemy sentry, BR bot) and whether
  Crimson Heart mesh actually shows a heart glyph or recolored
  spade. Files: `assets/manifest.generated.ts`,
  `characters/playerAvatar.ts`, `ui/AssetPreview.tsx`, `dummies.ts`.
- [ ] **[DO-NOW]** Fix procedural fallback: suit-aware chest glyph
  (heart shape for Crimson Heart, spade for Shadow Spade) in
  `operatorMesh.ts` 'royal' case; test in `playerAvatar.test.ts` /
  `enemySkin.test.ts` as applicable.
- [ ] **[NEEDS-CHRIS]** If GLB itself has spade glyph on heart suit:
  corrected model/kit from maker (sheets in Drive folders too);
  do not hand-edit his model silently. Interim recolor stays,
  labelled honestly.
- [ ] **[DO-NOW]** Confirm no Gilded Card Knight remnants
  (`save.ts` migration maps `card-knight-gilded`/`card-knight-spades`
  to defaults — keep migration, ensure store/loadout never lists
  gilded; `campaign.test.ts:61` pins this).

## 7. Limited weapons (Chrono Loom / Void Aquarium / Crown of Teeth)

Shipped 0.24.4 (`docs/LIMITED-WEAPONS-V4-0.24.4.md`): roster 27,
`limited:true`, unlock 2400 coins, equippable [2], effects in
`Game.ts` (thread-snap, sting field, bite/lifesteal). Open:
- [ ] **[DO-NOW]** Unimplemented sheet verbs: Chrono three-crit spool
  refund/stitch spacing; Void soft-pull/projectile-eat/alt-detonate
  (no alt-fire input exists — adding one must respect Halo mapping,
  D-pad ▼ ability-alt is the candidate); Crown kill-stack tooth
  reveal/royal-drop hold/execute-below-25% (needs enemy HP readback
  in `Game.ts`/bots). Inspect/alt/royal_drop clips ship unused
  (no inspect/alt input). Files: `Game.ts`, `weapons/loadout.ts`,
  `weapons/viewmodel.ts`, `input/controls.ts`, `balance.test.ts`.
- [ ] **[DESIGN-DEFAULT]** Limited rotation/expiry not enforced;
  unlock permanent once bought, no countdown. Default: keep
  permanent during testing (everything free/unlock-by-click);
  rotation is end-state pricing design, dormant.
- [ ] **[NEEDS-CHRIS]** Playtest: grip/ADS alignment (Void sight
  y=0.214 high), Crown swing feel vs Nightmare Sword, sting-field
  strength, thread payoff, pack audio mix (synthetic draft,
  unauditioned), phone perf.
- [ ] **[DO-NOW]** Weapons v3 bundle (9 core + Prism/Sword/Chrono,
  3 skins each) audit remains: traps fixed (+Z→−Z), LOD toggling;
  verify no bundle build scripts were/will be run; manifest counts
  (27 weapons/16 looks/75 canonical) still validate.

## 8. Co-op gaps

Shipped 0.24.7 (`docs/CAMPAIGN-COOP-LAN-0.24.7.md`): host-authoritative,
server relay + positions, 10 Hz world snapshots, guests puppet
enemies + send intents, up to 4 humans, drop-in at checkpoint,
host migration, no friendly fire, no bots in co-op. Automated
two-client PASS Dec 24 (arena + campaign ch4). Open:
- [ ] **[DO-NOW]** Queen hazards/nova + Hatter riddle toasts are
  host-simulated; hazard damage to guests not relayed. Relay via
  coop payload. Files: `gameplay/queenHazards.ts`, `Game.ts`,
  `net/mp.ts` (`sendCoop`, CoopPayload), `apps/server/src/index.ts`
  coop case (~line 154), `apps/server/src/room.ts`.
- [ ] **[DO-NOW]** Guest destructible AoE flat-amount approx;
  guest grenade/ability/projectile intents audit; relic movement
  is local-only (`applyRelicMovement` MP authority untouched) —
  verify guest relic dash/glide doesn't desync host enemy targeting
  or checkpoint logic; SEC-2 shrine grant in co-op: per-client or
  party-wide? **[DESIGN-DEFAULT]** party-wide grant, each client
  saves locally (matches finish-rewards model).
- [ ] **[DO-NOW]** Cinematics per-client; guest in cutscene falls
  behind (checkpoint teleport catches up) — verify no soft-lock
  when host triggers section change during guest cinematic;
  `gameplay/cinematics.ts`.
- [ ] **[DO-NOW]** Host migration depth: director continues from
  replicated state — audit monument phase/counters/Queen round
  survive migration; test in `net/mp.test.ts`, `server room.test.ts`,
  `tools/mp-smoke.mjs`.
- [ ] **[NEEDS-CHRIS]** Two-real-devices playtest (owed since
  0.24.7); NAT not blocker per automated test, real devices still
  the verdict.

## 9. Gearbound alt skin + character kits

- [ ] **[NEEDS-CHRIS]** Gearbound alt skin image shown Dec 24 —
  verdict owed. Do not wire alt until he approves; base Gearbound
  v3 playable (`docs/GEARBOUND-V3-0.24.10.md`, `assets/authored/clock.glb`,
  Gear Repeater signature). If approved: kit standard applies
  (sheet + specs + prompt + transparent solid image + maker audio
  in one zip; sheets also in Drive).
- [ ] **[DO-NOW]** Gearbound limits: LOD0 only (53k tris, heaviest
  body — perf watch §10), no Walk clip (Run at reduced timescale),
  Melee_GearFist/Guard/Victory/SecondHandStep clips undriven,
  FPS viewmodel procedural, no audio pack in drop (existing
  catchphrases/synth unchanged — do not synth kit audio).
  Files: `characters/playerAvatar.ts`, `ui/AssetPreview.tsx:52`,
  `assets/assets.test.ts:86`.
- [ ] **[NEEDS-CHRIS]** Other owed verdicts blocking kit work:
  Chris v0.03 (pink fringe/glasses/earbud; missing X lens glow/
  audio), xFactor .04 B2 integrated (mask/strap canon: no satchel,
  intact clothes, black/pink leg ninja-star Xs), Mischief kit,
  Alice/Dark Mirror. Supplied kits = current version; build on,
  don't replace.
- [ ] **[DO-NOW]** Roster/loadout audit vs exact roster (above):
  base 7 owned every save (`ui/save.ts:113`), skins after equipping
  base, LOADOUT lower navbar Characters/Weapons/Grenade mods/Power,
  one panel, absolute equip confirmation. Files: `ui/App.tsx`,
  `ui/LoadoutSelect.tsx`, `gameplay/campaign.ts`, `specialMoves.ts`.

## 10. Performance

- [ ] **[DO-NOW]** No FPS claim exists; phone/tablet perf unmeasured
  on real devices. Draw calls were 567–807 in monument framing at
  0.9 (budget ≤250) — re-measure per chapter/monument now.
  Levers in code: `batchStaticMeshes` + `makeDistanceCuller`
  (`worlds/fx.ts:697,807`), quality scaler + pixel-ratio caps
  (`engine/renderer.ts`, `engine/post.ts`, `engine/perf.test.ts`),
  LOD wraps (castle, weapons, Gearbound LOD0-only exception),
  signpost sprites + point lights per section in `map.ts`
  (one PointLight per section — audit light count).
- [ ] **[DO-NOW]** Bundle/GLB shrink backlog (since 0.16.3):
  meshopt + WebP ≤1024 pattern; check largest GLBs (Gearbound
  1.27 MB optimized, castle 2.2 MB total, limited weapons
  611–862 KB). `tools/asset-glb-report.mjs`, `tools/optimize-glb.sh`.
- [ ] **[NEEDS-CHRIS]** Tablet/mobile retest is perf verdict
  (Moto G Power class); touch Low/Medium start by cores/memory
  must hold. APK: delete old download before fresh install.
- [ ] **[DO-NOW]** Leak/LOS/weave-collision backlog items from
  0.16.3 — verify which still reproduce before fixing; do not
  delete code to fix problems (standing rule).

## 11. LAN / Render

- [ ] **[DO-NOW]** Render production server must run current build
  for co-op relay; older server ignores coop messages (arena still
  works). Deploy `apps/server` to Render (`dreamfall-mp.onrender.com`,
  baked default in `net/mp.ts:265,326`) after push — this is server
  deploy, not web deploy; still confirm scope with Chris if Render
  dashboard action needs his account. Free tier spins down (50 s+
  wake) — client wake UX/health check (`mpHealthUrl`) must say so
  honestly. Railway rejected ($5/mo) — do not revisit without him.
- [ ] **[DO-NOW]** LAN: exe embeds server (`apps/desktop/src/mp-server.cjs`
  via `tools/build-desktop-server.mjs`, port 8932, discovery UDP
  8933 `apps/server/src/discovery.ts`, client `net/lan.ts`).
  UDP reply unverified in sandbox (loopback blocked;
  `MP_SMOKE_STRICT_LAN=1` on real PC). Rebuild embedded server
  whenever `apps/server` changes — stale bundle = silent co-op fail.
- [ ] **[NEEDS-CHRIS]** Real-PC LAN test: Windows Firewall Private
  prompt, guest Wi-Fi/AP isolation fallback (`ws://<host-ip>:8932`),
  browser friend via `http://<host-ip>:8932`. Browsers cannot scan.
- [ ] **[DO-NOW]** Version handshake: discovery reply carries version
  (test fixtures still say 0.24.7 — update fixtures + ensure
  mismatch message is honest, not a hang). Files:
  `server/src/discovery.test.ts`, `net/lan.test.ts`.

## 12. Drive / Notion / board

- [ ] **[DO-NOW]** Drive asset library (Dec 24–25): Levels (per-level
  assets + map template) / Characters (playable/enemies/side/bosses)
  / Weapons / Grenades, 49 folders, 38 locked files ~821 MB,
  replaced → Archive, manifest tracking; character/asset sheets in
  Drive folders too (18 loose sheets uploaded Dec 25). For 0.24.15:
  upload EXE/APK + any new kits/sheets, rotate replaced to Archive,
  update manifest. Locked files stay locked.
- [ ] **[DO-NOW]** Notion: DREAMFALL pages + Character Kit Standard +
  Audio Standard already logged; log 0.24.15 build/remaining-work
  in place (fix what exists, thin folders, content on leaf pages;
  "Ongoing Life Information" updated in place, never appended;
  no credential values in Notion).
- [ ] **[DO-NOW]** Shared Build Board (Space `shared-build-board`):
  update Done/Blocked/Next for DREAMFALL card(s); claim before
  posting; Ghost may also update — check for duplicates/conflicts
  before writing. Prompt Ghost only if his lane stalls; do not
  relay stale Ghost info as progress.
- [ ] **[NEEDS-CHRIS]** Anything requiring his Drive/Notion account
  taps, uploads he must approve, or paid storage — name the exact
  tap up front; money tight, paid is never the easy default.

## 13. Explicitly not in 0.24.15 unless Chris directs

- Dreamworld anything (frozen; parity port only when he says).
- Web deploy / Vercel promotion (milestones only, his word).
- End-state pricing/rotation enforcement (testing free stands).
- New teapot asset, enemies in asset packs, synth model audio,
  Gilded Card Knight / EGO skin revival, deployable walls/ramps.
- Slapjam #4 (Dec 29–31) is separate; do not let it silently eat
  DREAMFALL scope — reminders already set Dec 28/29.

## Suggested 0.24.15 order

1. Repo reconcile + Cheshire fix + green gate (§1, §4).
2. SEC-2 relic grant + teach/require + anti-soft-lock (§2.7),
   bell-stun, seam-untie, door riddle (§2) — the schematic verbs.
3. Queen attack reconciliation + staff/knife identity (§5),
   Card Knight glyph audit/fallback (§6).
4. Co-op hazard relay + migration audit (§8); Render server deploy
   + LAN bundle rebuild (§11).
5. Perf measurement pass (§10); editor acceptance (§3).
6. Version bump, EXE+APK, push (no web deploy), Drive/Notion/board
   (§12), present with honest limits + playtest asks (§1, §9).
