# Linear Campaign + Battle Royale Bots (Task B, Dec 14)

Mode taxonomy — three distinct structures, do not blur them in copy:

| Mode | Structure | Code | Status |
|---|---|---|---|
| **Campaign (linear, COD-style)** | Authored A→B missions, gated sections, set-piece objectives, story beats, checkpoints | `apps/game/src/worlds/linear/` | **LIVE in Game.ts** (Dec 14 wiring pass): director drives Ch.1–3 on separate linear maps (`worlds/linear/map.ts`) |
| **Battle Royale (bot lobby)** | 11 player-avatar bots + player, bots fight each other, shrinking dream ring, kill feed, placements, last dreamer standing | `apps/game/src/bots/br.ts` | **LIVE in Game.ts**: Quick Play = BR, kill feed/placement/ring HUD, placement coins |
| **Practice — Arena Waves** | Escalating bot waves, best-wave PB. Reclassified from "Arena Slayer" headline to offline Practice | `gameplay/beta2.ts` `WAVE_MODE`/`MODE_TAXONOMY` | Live today (existing arena session) |

Honest labels: BR is **offline bots only — no multiplayer**. Linear levels
now run on **separate linear maps** (`worlds/linear/map.ts`): walled A→B
corridor, section rooms, gate arches that open on clear, finale landmark
(clocktower door / spire / Mother Mushroom) that the unlocked arena
redesigns bigger. Enemy types wear operator shells (`operatorId` in
`enemies.ts`) until dedicated enemy GLBs are swapped in. Ch.4–6 remain
legacy arena trials/boss — not linear yet. Deep links: `?play=1` BR,
`?practice=1` waves, `?campaign=1&chapter=N` campaign.

## Linear campaign design

- **Ch.1 Gearheart Run** (Clock, par 3:35): Gear Yard clear → Ring Bridge
  clear → Plaza Resonance (2 on-beat kills) → Tower Warden → **Clocktower
  Defense: hold the door ring 60s** vs 3 reinforcement waves from
  north/east/west, Warden finale. Point B = tower door, not a gate sprint.
  This supersedes the content `campaign.json` Ch.1 level (north-gate reach)
  once wired; that data stays live until the swap.
- **Ch.2 Codefall Run** (Void, par 2:50): Glyph Causeway → Monolith
  Crossfire (3 Resonance) → Null Brute gate → **Spire Overload**: stand in
  the ring 25s while stalkers/sniper try to push you out.
- **Ch.3 Rootway** (Burrow, par 3:00): Fern Hollow → **triggered root-arch
  ambush** → Shard Grove (collect 6 of 8) → Mother Guardian at the stem.
- Objective kinds: `clear · resonant · reach · defend · charge · collect`.
  Anti-soft-locks: resonant also completes on full clear; collect ships
  spares; defend/charge timers pause outside the ring, never reset;
  defend ends early if all waves are cleared; ambush sections cannot
  complete before their trigger.
- **3 distinct enemy types per level** (`enemies.ts`), distinct in
  behaviour via per-spawn tuning added to `bots/dummies.ts`
  (`speedMul/fireIntervalMul/damageMul/aggroMul/preferredRange`):
  Clock = Gear Rusher / Brass Lancer / Tower Warden;
  Void = Glyph Stalker / Code Sniper (27m, 2.4× dmg) / Null Brute;
  Burrow = Spore Runner / Root Ambusher / Mother Guardian.
  Each carries a tell + counterplay line for comms/HUD teaching.
- Story beats per section enter/complete (leXy comms, EGO tactics),
  checkpoint per section (Halo rule: death resets only the section).

## BR design

- Default lobby 12 (11 bots + player), one operator skin each (player's
  skin excluded), callsigns, fixed real weapon per bot with weapon-range
  behaviour (scatter 8m … lance 24m). Configurable 2–24 combatants.
- Bots target nearest opponent **including each other** (grudge bonus for
  last attacker, slight player bias), FSM patrol→engage→strafe→cover→
  retreat (shared `nextBotState`), shield+health 100/100 with player-mirrored
  shield regen, near-player burst damage (lance capped, never one-shots).
- Dream ring: 5 phases, 44m → 3.5m, dps 2 → 16, center shifts inside the
  old ring; bots rotate in, zone deaths credit "The Dream Ring".
- Kill feed (killer/victim/weapon/placement), placement locked on death
  (player included), win = last combatant standing; bots finish the match
  after player death for spectating. Seeded RNG = deterministic tests/replays.
- `BrMatch` is pure logic; `BrBots` is the Three wrapper with a
  Dummies-shaped interface (`group/hitMeshes/damage/isAlive/aliveCount/
  positions/update/dispose`, plus `setDecoy/setSlowFactor/setPlayerDead`,
  `lastEvents`, `lastPlayerZoneDps`).

## Integration notes (Game.ts — WIRED Dec 14; kept as wiring record)

Menu/store UI was being edited concurrently, so Game.ts wiring is left as
this contained diff for whoever lands it next. Both modules were built to
drop into the existing closure with minimal surgery:

**Linear (per chapter 1–3):**
1. `const level=linearLevelByChapter(chapterId)`; build world with
   `buildWorld(world,{campaignLevel:toCampaignLevel(level)})` — existing
   A/B gates, route ribbon and beacons render unchanged.
2. `const director=new LinearDirector(level)`; on session start apply
   `director.start()` events: `section-enter` → spawn
   `placementsToSpawns(ev.placements)` into a fresh `Dummies({respawn:false})`,
   reset per-section counters, set checkpoint, show `ev.beats` as comms,
   `built.setObjective(sectionIndex)`.
3. Per frame: `director.update({dtSec,playerPos:player.pos,
   alive:dummies.aliveCount,totalSpawned, resonantKills,shardsCollected})`
   and apply events (`triggered`/`reinforcements` → append spawns — note:
   reinforcements need either a second Dummies group or a Dummies
   `addSpawns()`; simplest is one extra group merged into hitMeshes/
   aliveCount accounting), `section-complete` beats, `level-complete` →
   existing `onCampaignComplete`.
4. HUD: `director.progressLabel(...)`, section label/hint/waypoint from
   `director.section`. Death → `director.resetSection()` + respawn at
   `director.checkpoint` (replaces the current objective-index logic).
5. Collect sections: spawn shard meshes at `section.pickups` (Ch.3 code
   exists for `shardPositions()`; point it at pickups + count).
6. Chapters 4–6 keep current arena-trial/boss flow until authored linear
   versions exist — do not claim all 6 are linear.

**BR (arena session kind):**
1. Replace arena `Dummies` with `new BrBots({difficulty,
   playerOperatorId:opts.operatorId,playerName:'xFactor'})` when mode is
   BR; Practice keeps the wave `Dummies` path (`arenaWave` unchanged).
2. Shooting/abilities already speak hitMeshes/damage/positions — BR
   hitMeshes carry `userData.brId`; route `dummies.damage/isAlive` calls
   to the active enemy system (small adapter or union type).
3. Per frame `br.update(dt,elapsed,playerEye,camera)` returns shots:
   `targetId==='player'` shots go through the existing cover-raycast +
   shield/health application (use `shot.from/to/damage`); bot-target
   shots are tracer-only (already resolved). Apply
   `br.lastPlayerZoneDps*dt` as zone damage; on player death call
   `br.setPlayerDead(killerId)` instead of respawning, show placement +
   `match.standings()`; render `br.lastEvents` kill feed / zone phase /
   win in HUD. Zone ring visual: torus at `match.zone.center/radius`
   (new dressing, not in this task).
4. Rewards: placement-based coins are a save/UI decision — not invented here.

## Limits (state these, don't paper over)

- No navmesh/obstacle avoidance anywhere (bots slide/leash; BR bots are
  ground-plane y=0, no bridge pathing on Clock).
- Linear maps are walled corridors with gate arches + raycast cover;
  player is clamped to the corridor. Gates are translucent energy walls
  that open per section; hard movement-blocking per gate is not enforced
  (director gates objectives/spawns/checkpoints).
- BR: no loot drops, no downed/revive, fixed bot weapons, hit-chance aim.
- Nothing here is playtested; pars/tuning are first-pass numbers.

## Live wiring audit (Dec 14)
- QA: audit PASS, 114/114 tests, typecheck 6/6, Vite build PASS.
- Headless smoke (swiftshader): BR HUD `12 ALIVE · RING 44m`, linear
  Ch.1 `OBJECTIVE 1/5 · Clear the Gear Yard · 0/3 DOWN`, Practice
  `WAVE 1` — screenshots `docs/screenshots/live-*-dec14.png`.
- Not playtested by Chris yet; pars/tuning first-pass.
