# DREAMFALL 0.17 — Campaign Maps / Missions / Environment (Task A)

Scope: campaign maps, missions, environment only. No UI/menu or weapons
files touched (concurrent workstreams own those); `Game.ts` got only
three small hooks (mission tracker reset, mission-target hit branch,
secret-cache toast + `pk.amount` for health/matter pads). Not built,
deployed, or pushed.

## What changed structurally

- **New pure module `apps/game/src/gameplay/missions.ts`** — single
  source of truth for the mission taxonomy (24 section missions, 18
  monument-phase missions, all titles unique), shootable puzzle
  targets, 12 secret paths, and `MissionTracker` (ordered/any-order
  target state). Imports nothing; `worlds/linear/*` and `Game.ts`
  both depend on it.
- **Director (`worlds/linear/director.ts`)**
  - New section kinds `destroy` (shoot N targets, any order) and
    `sequence` (shoot N targets in the taught order; Game rejects
    wrong-order hits without spending the target — no soft-lock).
  - **Wave gating fix:** a multi-wave `clear` section now completes
    only after *every* wave has trickled in and died. Killing wave 0
    fast previously skipped later waves entirely. Level validation
    now requires `trickleIntervalSec > 0` wherever wave>0 placements
    exist, so wave sections cannot stall.
  - HUD labels: `WAVE x / y · a / b DOWN`, `◆ SEQUENCE x / n`,
    `◆ TARGETS x / n`.
- **Levels (`worlds/linear/levels.ts`)** — mission variety per chapter
  (no two chapters share a mission-verb sequence), larger wave
  encounters, boss adds, par times raised where content grew
  (Ch1 315→350, Ch2 310→320, Ch3 325→350, Ch4 335→360, Ch5 340→360,
  Ch6 355→365).
- **Topology (`worlds/linear/topology.ts`)** —
  `campaignBranchTopology(level)`: spine nodes per section plus a
  branch/rejoin pair per secret path; branches rejoin the same
  section and never skip a divider gate.
- **Map kit (`worlds/linear/map.ts`)**, driven by missions data:
  - **Side doors:** the flank-lane partition wall is now segmented
    with a framed door gap in every non-monument section; gap
    position rotates by chapter/section (`wp.z + [-4.5,0,4.5]`).
  - **Puzzle doors:** secret entrances in Ch2/Ch4/Ch5 are filled with
    shootable cover (destructible contract) the player shreds — or
    vaults — to slip into the lane.
  - **Diagonal / vertical wall ledges:** three ascending steps
    hugging the side wall to a ledge platform (secret caches in
    Ch1/Ch3/Ch6 diagonal, Ch2/Ch4 vertical; finale overlook ledge
    with matter + barrel in every non-monument finale).
  - **Jump stack:** post-monument section (index 2) gets four
    ascending platforms (1.4→2.8→4.2→4.6 m) on the spine side of
    the partition — divergent vertical route over the partition into
    the lane or down onto the deck, matter pad on top.
  - **Puzzle targets:** pedestal + glowing orb per target; the next
    target in sequence is scaled up (1.45×) in-world, advancing on
    each valid hit via `objectiveHit('mission-target', …)`.
  - **Secret caches:** arch frame, one-time pickup
    (`respawnSec=99999`, id `secret-<id>`), guard interactable
    (barrel/crystal/cover rotating by chapter; barrel on ledges),
    glow-dot trail from entrance to cache.

## Design per level / section

Mission verb in **bold**; monument phases keep their bespoke
geometry/puzzles (unchanged interiors this pass).

### Ch.1 Gearheart Run (clock)
1. Gear Yard — **wave-elimination** "Three Tolls of the Yard Bell":
   3 waves / 9 enemies, trickle 18 s. Gear pillar, chain barrels,
   side door, bounce pad. Secret: side-door matter cache (east lane).
2. Gearheart Clocktower — **monument**: gear-lane sweeps → gear
   lift/pendulum bridge → bell strikes on the beat ×3.
3. Warden Stairs — **boss-duel**: Warden + rusher add wave; drop the
   gear pillar on it. Jump stack + diagonal secret ledge (health).
4. Clocktower Defense — **hold-ring** 45 s, enlarged to 9 across
   3 waves; diagonal finale ledge.

### Ch.2 Codefall Run (void)
1. Glyph Causeway — **sequence-puzzle** "Read the Glyphs Low to
   High": shoot 3 glyph pylons in rising-height order under stalker
   fire (+1 trickle stalker). Secret: puzzle-door ammo vault (west).
2. Codefall Lake & Matrix Waterfall — **monument**: covert shard
   collect → de-rez platform climb → summit pylon charge.
3. Null Gate — **boss-duel**: Null Brute + stalker reinforcements.
   Jump stack + vertical secret ledge (matter).
4. Spire Overload — **charge-ring** 25 s, enlarged to 7; diagonal
   finale ledge.

### Ch.3 Rootway (burrow)
1. Fern Hollow — **shard-collect** "Gather the Spore-Light": 4 of 6
   spore-light shards (one in the east flank lane), runner pressure.
   Secret: side-door health cache.
2. Hollow Elder — **monument**: root cathedral clear → spiral/geyser
   canopy crossing (shootable leaf cover) → heart-spore defend.
3. Resonance Roots — **resonant-kills** ×3 (full clear also works).
   Jump stack + diagonal secret ledge (matter).
4. Mother Guardian — **boss-duel** with runner waves (7 total);
   diagonal finale ledge.

### Ch.4 Wonderland
1. Hall of Doors — **reach-exit**: kills optional, reach the glowing
   door past Knights + Teapot. Secret: puzzle-door ammo vault.
2. Mushroom Forest — **wave-elimination** "Grins in Three Waves":
   3 waves / 9 (Cheshire waves + Knight stairs), trickle 20 s.
3. Mad Tea Party — **hold-ring** 40 s vs the Hatter, enlarged to 10.
   Jump stack over the river bank + vertical secret ledge (health).
4. Red Queen's Castle — **monument**: drawbridge winch/covert
   tea-moat → courtyard formation → boss-gated cage ring.

### Ch.5 Loom of Echoes (weave)
1. Atelier Gardens — **destroy-targets** "Silence the Garden
   Statues": shatter 3 echo statues any order under wraith fire.
   Secret: side-door matter cache.
2. Loom of Echoes — **monument**: Dreamweave anchor-shard crossing →
   shuttle ride → echo statues.
3. Echo Gallery — **wave-elimination**: 3 waves / 8 incl. a second
   Spool Golem, trickle 18 s. Jump stack + puzzle-door ammo vault.
4. Loom-Heart — **hold-ring** 35 s; diagonal finale ledge.

### Ch.6 Black Door (monolith)
1. Shattered Approach — **sequence-puzzle** "Untie the Seam Low to
   High": 3 seam crystals in rising order, bat pressure. Secret:
   diagonal ledge health cache.
2. Black Door climb — **monument**: gravity-shard climb → seal
   crystals → threshold clear.
3. Broken Ring — **boss-duel**: Husk Brute + shard-bat adds. Jump
   stack + side-door matter cache.
4. Monolith Warden — **boss-duel** (phased); diagonal finale ledge.

## Secret paths (12, two per chapter)

| Chapter | Section | Entrance | Cache |
|---|---|---|---|
| Ch1 | Gear Yard | side door | Gearheart Matter Cache (+100 matter) |
| Ch1 | Warden Stairs | diagonal ledge | Warden's Rest Cache (+100 health) |
| Ch2 | Glyph Causeway | puzzle door | Codefall Ammo Vault |
| Ch2 | Null Gate | vertical ledge | Null Matter Cache (+100) |
| Ch3 | Fern Hollow | side door | Fernheart Cache (+100 health) |
| Ch3 | Resonance Roots | diagonal ledge | Resonance Matter Cache (+100) |
| Ch4 | Hall of Doors | puzzle door | Card Guard Ammo Vault |
| Ch4 | Mad Tea Party | vertical ledge | Hatter's Reserve Cache (+100 health) |
| Ch5 | Atelier Gardens | side door | Atelier Matter Cache (+100) |
| Ch5 | Echo Gallery | puzzle door | Echo Gallery Ammo Vault |
| Ch6 | Shattered Approach | diagonal ledge | Shattered Approach Cache (+100 health) |
| Ch6 | Broken Ring | side door | Broken Ring Matter Cache (+100) |

All rewards/entrances sit inside their section's zone (south of its
divider gate) — validated in tests; secrets never bypass gating.

## Destructible / utilizable environment

Every chapter fields all six interactable kinds (pillar, barrel,
crystal, cover, hanging, switch) plus bounce pads; 0.17 adds puzzle
doors (shootable cover), secret guard interactables, ledge barrels,
jump-stack/finale matter pads, and shootable mission targets.
Existing chain reactions, linked switches, hanging-crate drops and
pillar-cap AoE are unchanged and still tested.

## Honest limits (simulated vs playable)

- **Playable in code, not playtested:** all geometry registers real
  solids/pickups/destructibles and passes the headless
  spawn/traversability audit, but nobody has run it in the live
  game this pass. Step heights (≤1.4 m), door gaps and ledge
  reachability are audit-modelled (walk/step/jump graph), not
  felt. Chris's playtest is the verdict, especially jump-stack and
  wall-ledge feel on touch/controller.
- **"Unlockables" are one-time caches**, not persistent unlocks:
  discovery toast + consumable grant only. No save/UI changes were
  made (owned by concurrent workstreams), so secrets do not persist
  across runs or unlock skins/weapons. Wiring `secretByPickupId`
  into the save is the follow-up.
- **Puzzle doors can be vaulted** (single-height shootable cover)
  as well as shredded — intentional utilizable choice, not a hard
  lock.
- **Monument interiors unchanged:** side doors/ledges/jump stacks
  are in non-monument sections; monuments keep their existing
  divergent routes (covert water, geysers, moat, shuttle, gravity).
- **Sequence readability** relies on the scaled-up next orb + hint
  text + wrong-order toast naming the next target; no numbered
  markers or audio cue yet.
- Wave trickle is time-based (existing director contract): a very
  fast clear still waits for the last wave to spawn before the
  section completes — by design (no skipped waves), pars raised to
  match.
- Fern Hollow collect shards reuse the dream-shard meshes/toast
  ("DREAM SHARD x / 4"); themed spore-light visuals are future work.

## Tests

- `gameplay/missions.test.ts` (new, 8 tests): mission coverage/
  uniqueness vs real level data, wave-elimination size/waves,
  target counts/order/zone, director wave gating, sequence/destroy
  completion, tracker wrong-order rejection, secret zone/topology,
  built-map kit for Ch2+Ch5 (targets, caches standable, puzzle door
  destructible, side door walkable, jump/finale pads, all six
  interactable kinds).
- `worlds/linear/linear.test.ts` (35 tests): updated for new kinds,
  Cheshire count, and director flows completing openers via their
  real new rules; full 6-map spawn/traversability/completability
  audit passes with the new geometry and spawns.
- `worlds/interactables.test.ts`: counts updated (barrels 2→4 in
  Ch1; pickups 6→10, Ch4 9).
- Adjacent suites run: campaign, physics, enemies, monument —
  pass. `tsc -p apps/game/tsconfig.json --noEmit` clean.
  (pnpm not on PATH in this VM; used `node_modules/.bin/tsc` +
  `npx vitest` directly.)
