# WEAPONS 0.11 — Pass 7 roster + balance

9 weapons. Slots 1–4 unchanged (saves, store looks, bot ranges key off
them); five new weapons append as slots 5–9. Data:
`packages/content/src/data/weapons.json`, schema + pure balance helpers
in `packages/content/src/index.ts`, contract tests in
`packages/content/src/weapons.test.ts`.

## Roster

Burst DPS = perfect-connection damage rate inside a mag. Sustained =
across reload/vent. TTK = ideal vs a full 200 HP pool (100 health +
100 shield), first shot at t=0, everything connects at full damage;
excludes projectile travel, sword closing distance, beam ramp and
resonance. Trig/mag = trigger pulls per magazine.

| # | Weapon | Kind/class | Dmg/trig | Burst DPS | Sust. DPS | TTK 200 | Eff. range | Trig/mag | Reload | Move |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | PULSE RIFLE | hitscan/mid | 16 | 123 | 92 | 1.56s | 45m | 30 | 1.30s | 0.90 |
| 2 | SCATTERGUN | hitscan/close | 77 | 103 | 72 | 1.50s | 12m | 6 | 1.90s | 0.94 |
| 3 | KEYTAR BLASTER | hitscan/mid | 13 | 124 | 90 | 1.57s | 38m | 36 | 1.40s | 0.97 |
| 4 | MONOLITH LANCE | hitscan/long | 95 | 83 | 61 | 2.30s | 120m | 5 | 2.10s | 0.88 |
| 5 | GLITCH SMG | hitscan/close | 9 | 129 | 91 | 1.54s | 20m | 40 | 1.15s | 1.00 |
| 6 | ECHO BURST RIFLE | hitscan/long | 54 | 112 | 79 | 1.55s | 65m | 8 | 1.60s | 0.89 |
| 7 | COMET BAZOOKA | projectile/splash | 115 | 68 | 37 | 1.70s | 55m | 2 | 2.90s | 0.85 |
| 8 | NIGHTMARE SWORD | melee/melee | 58 | 94 | 94 | 1.86s | 2.6m | ∞ | — | 1.05 |
| 9 | PRISM BEAM | beam/mid | 5 | 100 | 64 | 1.95s | 34m | 60 | 1.70s vent | 0.91 |

Per-weapon identity / weakness (also `role`/`weakness` in the data):

- **Pulse Rifle** — baseline carbine. Weakness: low per-shot damage,
  nothing best-in-class.
- **Scattergun** — 7 pellets, best close TTK. Weakness: spread +
  falloff (×0.25 floor) gut it past ~15 m; 6 shells, slow cycle.
- **Keytar Blaster** — deep mag, `resonanceWindowMul 1.4` (widest
  on-beat window). Weakness: loose spread, short reach.
- **Monolith Lance** — 95/shot, pierce, scoped (`adsFov 44`), near-no
  falloff. Weakness: worst gun sustained DPS, 5 rounds, heavy.
- **Glitch SMG** — highest burst DPS, fastest gun to move with,
  quickest reload. Weakness: 9/round, wild spread, falloff cliff
  past 20 m (×0.35 floor).
- **Echo Burst Rifle** — 3×18 bursts, tight spread, 65 m reach,
  scoped (`adsFov 56`). Weakness: 8 bursts/mag, no panic auto,
  slow feet.
- **Comet Bazooka** — 26 m/s rocket, 4.2 m splash (70 max splash-only,
  115 direct), cluster/corner deleter. Weakness: 2 rounds, 2.9 s
  reload, slowest move, travel time you can dodge, `selfDmgMul 0.65`
  — your own splash hurts.
- **Nightmare Sword** — 100° arc, 2.6 m, 3.2 m dash-lunge
  (1.4 s cooldown), 18% lifesteal, no ammo/reload, fastest move.
  Weakness: useless past 2.6 m; closing distance is free damage
  for the other side.
- **Prism Beam** — 50 ms ticks ramping ×1.35 over 1 s on target.
  Weakness: no burst, hard 34 m cap, 1.7 s vent after 3 s, no
  headshot bonus.

## Balance contract (encoded in weapons.test.ts)

- **No dominance:** for every pair, each weapon beats the other on
  ≥1 of burst DPS, sustained DPS, damage/trigger, range, accuracy,
  triggers/mag, reload speed, mobility, headshot multiplier.
- **Every weapon has a weakness:** below the roster median on ≥2 of
  those axes.
- **DPS bands by range class** (burst / sustained): melee 80–115,
  close 90–140 / 65–100, mid 85–135 / 60–100, long 60–120 / 55–90,
  splash 50–90 / 25–60 (single-target; splash is the payoff).
- **No one-trigger kill** on 200 HP; ideal TTK clusters 1.50–1.95 s
  (lance 2.30 s is the range/pierce tax, partly refunded by a
  190-damage headshot).

## Schema additions (Weapon interface)

`kind` (`hitscan|projectile|melee|beam`), `rangeClass`, `role`,
`weakness`, `effectiveRangeM`, `maxRangeM` (hard cap),
`falloffStartM/EndM/MinMul`, `moveMul`, `kick`, `headshotMul`,
`adsFov?`, `resonanceWindowMul?`, and kind blocks `burst{count,
intervalMs}`, `projectile{speedMps,gravityMps2,splashRadiusM,
splashDmg,selfDmgMul,armMs}`, `melee{rangeM,arcDeg,lungeM,
lungeCooldownMs,lifestealMul}`, `beam{rampMs,rampMaxMul}`.
`rateMs` = ms between trigger pulls (burst starts / beam ticks /
swings). `mag` counts rounds (burst) or ticks (beam); sword
`mag 999, reloadMs 0` is the infinite-ammo sentinel.
Helpers: `weaponDamagePerTrigger`, `weaponTriggersPerMag`,
`weaponBurstDps`, `weaponSustainedDps`, `weaponTtkMs`,
`weaponDamageMulAtRange`.

## Game.ts integration needed (parent — Pass 7 could not edit Game.ts)

Current `shoot()` supports only hitscan pellets/spread/dmg/rate/mag/
reload/auto; `pierce`/`ads`/`keytar` data fields are not read there
(ADS FOV is an id check). Until the wiring below lands, the new
weapons fire as plain hitscan: SMG is already correct, beam is a
correct-but-tracer-spammy tick gun, burst fires 1 of 3 rounds,
bazooka is an instant 115-damage shot with no splash, and the sword
is a 58-damage hitscan with infinite range — **do not ship before
the melee/projectile branches land.**

1. **Weapon-next sentinel (breaks key 5 + pad/touch cycle today):**
   `InputManager` now sends `WEAPON_NEXT` (99) for cycle; slots are
   0–8. In Game.ts: `import {WEAPON_NEXT} from '../input/InputManager'`
   and change `weapon===4` → `weapon===WEAPON_NEXT`.
2. **Fire dispatch** at the top of `shoot()` after ammo/cooldown
   bookkeeping (skip ammo decrement + reload for melee):
   `audio.fire({weapon:w.id})` (once per trigger — burst voice
   schedules its 3 pops, beam voice is per-tick, sword = swing,
   bazooka = launch), `weaponView.kick(w.kick)` instead of the id
   ternary, recoil pitch ∝ `w.kick`.
3. **Hitscan/beam:** `raycaster.far=w.maxRangeM`; damage ×
   `weaponDamageMulAtRange(w,hit.distance)`; headshot: downstream
   (`dummies.damage`/`br.damage`) hard-doubles, so pass
   `amt*(headshot?w.headshotMul/2:1)`. Pierce (lance): iterate all
   living-enemy hits instead of first-hit-wins. Beam: track
   on-target time, multiply tick damage by
   `1+(w.beam.rampMaxMul-1)*min(1,onTargetMs/w.beam.rampMs)`, reset
   on miss/switch; suppress per-tick tracer/spark spam (one
   continuous beam mesh or tracer every ~4 ticks).
4. **Burst:** on trigger, queue `w.burst.count` shots at
   `w.burst.intervalMs` (decrement ammo per round, spread per round,
   cancel queue on weapon switch). `rateMs` already gates the next
   burst.
5. **Projectile:** spawn `{pos:muzzle, vel:dir*w.projectile.speedMps,
   ageMs:0}`; per frame integrate `vel.y-=w.projectile.gravityMps2*dt`,
   raycast the segment vs colliders + enemy meshes; on impact (only
   if `ageMs>=w.projectile.armMs`, else pass through) or
   `maxRangeM` travelled: `audio.explosion(point)`, splash every
   enemy within `splashRadiusM` for
   `splashDmg*(1-dist/splashRadiusM)` (direct-hit target takes
   `w.dmg` total instead), shooter takes
   `splash* selfDmgMul` by the same falloff. Splash damage by
   position: `dummies.damageAt` exists; BR needs the nova pattern
   (enemyPositions + nearest alive hitMesh → damageEnemy).
   MP: `mp.sendShot` currently sends hitscan dir+damage — server
   needs a projectile message or accept client-resolved splash.
6. **Melee:** on swing, `weaponView.kick(w.kick)` plays the sweep;
   lunge: if off cooldown, add aim-forward velocity for `lungeM`;
   hit check: enemies within `melee.rangeM` and `melee.arcDeg/2` of
   camera forward (use enemyPositions), `damageEnemy(hit,w.dmg,
   false)`, heal `dealt*melee.lifestealMul` (cap 100), `audio.
   meleeHit(pos)` on connect. HUD ammo for sword should read ∞
   (App.tsx), reload key is a no-op.
7. **Mobility/FOV/resonance:** multiply player move speed by
   `w.moveMul` (sim step or Game-side), ADS FOV `w.adsFov??64`,
   resonance window × `w.resonanceWindowMul??1`.
8. **Bots (bots/ was out of scope):** BR bots draw from the full
   roster — a sword/bazooka bot currently shoots hitscan at range
   (`WEAPON_RANGE` has no entries for the new five, damage capped
   46). Either exclude `kind!=='hitscan'` from the bot pool or give
   bots projectile/melee behaviour + ranges (smg 9, burst 20,
   bazooka 22, sword 2, beam 16 suggested).
9. **Store/assets (out of scope):** the five new weapons have no
   store looks yet (`content.test.ts` pins the pending list) and no
   GLBs in the asset manifest (`assets.test.ts` weapon-id parity
   will fail until manifest entries or a procedural-only exemption
   land). `sim.test.ts` pins `WEAPONS` length 4 → 9.
   `weaponLookById`/`looksForWeapon`/`createWeaponPreview` already
   work for the new ids (preview renders the procedural viewmodel).

## Honest limits

- Balance is analytic (perfect aim, full connection), not playtested;
  spread/falloff make real TTK range-dependent in ways the table
  only brackets. Bazooka/sword value is positional and won't show
  in DPS.
- Viewmodels are procedural silhouettes, not sculpted GLBs; sword
  swing is a viewmodel sweep, no third-person animation.
- Audio voices are synth one-shots; beam has no continuous loop
  (per-tick hum), bazooka has no in-flight whistle.
