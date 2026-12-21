# WEAPONS 0.15 — Loadout (2 guns + melee) + damage recalibration

Chris playtest 0.14.0: *"There shouldn't be 7-9 guns available in game,
there should be ability to select 2 (one primary, one secondary) plus
melee. Weapon damage arbitrary, needs recalibration."*

## Loadout

Pre-mission select on the Play tab (`ui/LoadoutSelect.tsx`, persisted in
save `loadout`): **1 primary + 1 secondary + Nightmare Sword melee
(always carried)**. In game only those three exist:

- Keys **1 / 2 / 3** = primary / secondary / melee. Legacy direct slots
  4–9 are ignored (that gun is not carried). RB/View and touch WEAPON
  cycle the same three; melee action (R3/D-pad) equips the sword.
- You spawn holding your primary. An equipped store look skins its
  weapon when in hand; it no longer decides your spawn weapon.
- HUD shows exactly 3 slots. `switchWeapon` hard-rejects any index
  outside the loadout (`weapons/loadout.ts`, tested).

Pools (every gun reachable in ≥1 slot; same gun never in both):

| Slot | Pool |
|---|---|
| Primary [1] | Pulse Rifle, Scattergun, Keytar Blaster, Monolith Lance, Echo Burst Rifle, Comet Bazooka, Prism Beam |
| Secondary [2] | Glitch SMG, Scattergun, Keytar Blaster, Pulse Rifle |
| Melee [3] | Nightmare Sword (always) |

Lance/burst/bazooka/beam are primary-only (heavy/specialist); SMG is
secondary-only (backup hose, not a mission gun). Pulse/keytar/scatter
work as either role.

## Recalibration basis

Damage is now set against the **actual enemy HP tiers** in
`worlds/linear/enemies.ts`, not round numbers in isolation:

- **Light / rusher ≈ 70 HP** (archetypes 65–85)
- **Standard ≈ 130 HP** (95–160)
- **Brute ≈ 400 HP** (340–520)
- **Player pool 200 HP** (100 health + 100 shield)

Rules the numbers were solved against (all encoded in
`apps/game/src/weapons/balance.test.ts`):

1. **No gun one-triggers a standard** (max per-trigger 115 < 130), and
   no headshot one-triggers a full player pool (lance 95×2=190 < 200).
2. **Only identity weapons one-trigger a light**: scattergun (all 7
   pellets point-blank = exactly 70), lance, bazooka direct hit.
3. **Standard TTK clusters 0.75–1.40 s**; the four autos land
   0.95–1.03 s — no strictly best hose. Scattergun's 0.75 s needs
   every pellet inside 6 m; past ~10 m falloff pushes it past the autos.
4. **Brute TTK 3.1–4.2 s** for direct-fire guns; nobody melts a brute
   under 3 s. Bazooka single-target (6.50 s) is the documented splash
   tax — its payoff is multi-target 75-damage splash, and the loadout
   answer is pairing it with a brute-capable secondary. Beam 5.00 s
   excludes its ×1.35 ramp (real ≈ 4.3 s on target).
5. **Magazines mean something**: every gun's mag kills ≥2 standards;
   SMG mag is exactly one brute (40×10=400), pulse/keytar/burst/scatter
   mags cover a brute, bazooka (345) and beam (360) need reload/ramp.
6. **No strictly dominant weapon**: pairwise, each weapon beats every
   other on ≥1 of burst/sustained DPS, per-trigger damage, range,
   accuracy, mag, reload, mobility, headshot, standard/brute TTK speed.

What changed from 0.14 (and why): pulse 16→15 dmg / 130→125 ms
(5 shots light, 9 standard); scatter pellet 11→10 (70/trigger exactly,
was 77 — overkill past the light tier); keytar 13→12 / 105→95 ms;
lance cycle 1150→1050 ms (95 kept: 2 body shots = 190, never a
2-shot player kill); SMG 9→10 / 70→80 ms (mag = exactly 400);
burst cycle 480→460 ms; **bazooka mag 2→3, cycle 1700→1400 ms,
reload 2900→2300 ms, splash 70→75** (brute TTK was 8.0 s — a dead
primary pick once you only carry 2 guns; now 6.5 s single-target with
real splash value); sword 58→60 / 620→600 ms (2 swings light,
3 standard); **beam tick 5→6** (mag 300→360, brute TTK 5.65→5.00 s
pre-ramp).

## Balance table

Ideal = everything connects at full damage inside effective range,
first shot t=0. Excludes spread misses, falloff, projectile travel,
beam ramp, resonance (on-beat ×1.5). Trig/mag = trigger pulls per mag.

| Weapon | Kind/class | Dmg/trig | Fire rate | Burst DPS | Sust. DPS | TTK 70 | TTK 130 | TTK 200 | TTK 400 | Eff. range | Falloff | Trig/mag | Reload | Move |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PULSE RIFLE | hitscan/mid | 15 | 8.00/s | 120 | 89 | 0.50 | 1.00 | 1.63 | 3.25 | 45m | 28→55m ×0.55 | 30 | 1.30s | 0.9 |
| SCATTERGUN | hitscan/close | 70 (10×7) | 1.33/s | 93 | 66 | 0.00 | 0.75 | 1.50 | 3.75 | 12m | 6→18m ×0.25 | 6 | 1.90s | 0.94 |
| KEYTAR BLASTER | hitscan/mid | 12 | 10.53/s | 126 | 90 | 0.47 | 0.95 | 1.52 | 3.13 | 38m | 22→48m ×0.5 | 36 | 1.40s | 0.97 |
| MONOLITH LANCE | hitscan/long | 95 | 0.95/s | 90 | 65 | 0.00 | 1.05 | 2.10 | 4.20 | 120m | 90→160m ×0.85 | 5 | 2.10s | 0.88 |
| GLITCH SMG | hitscan/close | 10 | 12.50/s | 125 | 92 | 0.48 | 0.96 | 1.52 | 3.12 | 20m | 12→30m ×0.35 | 40 | 1.15s | 1 |
| ECHO BURST RIFLE | hitscan/long | 54 (18×3) | 2.17/s | 117 | 82 | 0.57 | 1.03 | 1.49 | 3.33 | 65m | 40→80m ×0.6 | 8 | 1.60s | 0.89 |
| COMET BAZOOKA | projectile/splash | 115 | 0.71/s | 82 | 53 | 0.00 | 1.40 | 1.40 | 6.50 | 55m | 55→110m ×1 | 3 | 2.30s | 0.85 |
| NIGHTMARE SWORD | melee/melee | 60 | 1.67/s | 100 | 100 | 0.60 | 1.20 | 1.80 | 3.60 | 2.6m | — | ∞ | — | 1.05 |
| PRISM BEAM | beam/mid | 6 | 20.00/s | 120 | 77 | 0.55 | 1.05 | 1.65 | 5.00 | 34m | 20→34m ×0.6 | 60 | 1.70s vent | 0.91 |

Range falloff reading: full damage to falloff-start, linear to the
floor multiplier at falloff-end, floor held to max range (beam/melee
hard-cap at max range). At 25 m: scattergun ×0.25, SMG ≈×0.62,
keytar ≈×0.94, pulse/burst/lance ×1 — range choice is the counterplay
the loadout pick is about.

## Tutorial prompts (same phase)

Chris: *"Random in-game test only scrolls through a couple things
(like shooting the ring of a mushroom) at times when not needed —
only pop up when relevant."*

The old env prompt was a priority chain evaluated every frame:
near any destructible stem (<17 m) → "SHOOT THE GLOWING STEM", near
any cover → "HIDE", regardless of enemies — so it cycled between them
constantly. Now (`gameplay/prompts.ts` PromptGate):

- **Status prompts** (in cover/river, submerged, gravity pulse, seam
  beam…) are live state: shown while true, hidden when over.
- **Tutorial prompts** (shoot the stem, tuck behind cover) show
  **once ever** (persisted in save `seenPrompts`), only when relevant
  — stem needs a destructible near **and a live enemy within 30 m**
  for the drop to matter; cover needs cover near, not already in it,
  and an enemy within 30 m — for ≤6 s, dismissible with ✕.
- No rotation: one prompt at a time, status wins the slot without
  consuming a tutorial, walking away mid-tip doesn't burn its one
  showing.

## Honest limits

- Balance is analytic (perfect connection in effective range), not
  playtested; spread/falloff/travel/ramp/resonance move real TTK.
  Bazooka/sword value is positional and under-reads in DPS.
- Bots still draw from the full roster (their loadout is not the
  player's); MP sends roster weaponIndex as before.
- Controls copy in input/ still says "1–9 weapons" (input/ owned by
  another phase; keys 4–9 now simply do nothing in game).
- Tutorial once-ever has no reset UI yet (clearing save resets it).
