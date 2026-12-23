# DREAMFALL 0.18.2 — multi-pass campaign audit (all 6 chapters)

Chris asked for a multi-pass audit of every campaign level after the
0.18.0 gate-bypass playtest: gate bypass, progression triggers, empty
sections, waypoint, spawns, Queen/bosses, soft-locks. 0.18.1 raised
divider gates to 16m + director catch-up. This pass hunted the same
class of oversight everywhere else. **Seven real defects found, all
fixed; containment now proven by BFS tests per section.**

## Defects found + fixed

1. **Dreamweave staircase bypassed every 16m gate** (`Game.ts`).
   Weave ramps stack: stand on a ramp (+1.4m), spawn the next ramp
   3.2m ahead at the higher feet height, jump on, repeat — matter
   regen (12/s) vs ramp cost (35) makes it indefinite. Airborne
   spawning after bounce pads made it easier. Fix: weaving is
   grounded-only and cannot stack on a weave solid. Max weave gain
   is now one ramp/wall from real ground/deck. Ch.5 crossing and
   cover use unaffected.
2. **Alice Mirror Step blinked through walls** (`Game.ts`). Blink
   distance shrank while line-of-sight was blocked, but stopped at
   1m and blinked anyway — straight through divider gates/castle
   walls. Fix: still blocked at minimum distance = no blink.
3. **Objective targets spent early / lost on death = soft-locks**
   (`Game.ts`, `map.ts`). Bell, seal crystals and echo statues
   counted hits in any phase; phase advance reset the counter while
   targets stayed shattered (need 3, 0 left). Death reset counters
   but never restored target meshes/colliders/solids or internal
   monument gates (bell gate, castle drawbridge). Fix: hits only
   count in their own phase (toast explains); section-enter/death
   restores all objective targets + internal gates — but entering
   the section AFTER the monument never re-closes the exit gate
   behind the player. `objectiveHit` exact-key only (the old
   any-visible fallback could hide a different section's target).
4. **Death respawn disagreed with director reset** (`Game.ts`).
   Player respawned at the dead phase's checkpoint (e.g. inside the
   castle) while the director reset to phase 0 (drawbridge). Fix:
   reset first, respawn at the section checkpoint it emits.
5. **Clear sections skipped trickle waves** (`director.ts`). Killing
   wave 0 before the trickle timer spawned waves 1–2 completed the
   section and silently skipped them — the empty-section class.
   Hall of Doors included. Fix: non-monument clear requires every
   placement wave spawned. Defend already did this.
6. **Alice cage charge wound during the Queen fight**
   (`director.ts`). Hold time accumulated pre-kill, contradicting
   the hint; finale could end the frame she fell. Fix: boss-gated
   charge only winds once the boss is dead.
7. **Validation gaps** (`levels.ts`). Waypoints, phase
   waypoints/checkpoints and collect pickups north of a closed
   divider gate were not rejected (spawns were). Now validated —
   all six chapters pass.

## Audit passes that came back clean

- **Closed-divider containment, every section, all 6 chapters**:
  new BFS test from each section checkpoint with its gate closed —
  zero reachable nodes north of the divider. (First run flagged
  flank-lane escapes; traced to the audit graph's bounce-volume
  edges linking through walls unchecked — graph fixed with a
  launch-arc segment check; real bounce apex is ~5.2m vs 16m wall.)
- **Internal monument containment (phase 0)**: castle gate holds
  the courtyard/great hall; bell gate holds the tower exit.
- **Movement budget vs walls**: jump apex ~1.6m, step-up 0.92m,
  bounce apex ~5.2m, grenade hop ~0.3m, one weave ramp +1.4m —
  all far under 16m dividers/side walls, 13m tower, 16m cliff,
  17m elder walls, 7–8m castle walls (no pad/weave route over).
- **Spawns**: existing audit (support/overlap/checkpoint
  standability/ring + placement reachability-or-LOS/pickups/
  transitions/full traversal) still green; spawn depenetration +
  patrol validation in Dummies; Queen summons land in the great
  hall and don't gate the cage charge; Queen/trickster teleports
  validate destination clearance.
- **Bosses**: Queen only spawns in Great Hall phase 2, boss-gated
  finale; Warden adds in finale arena; boss phase state resets on
  section enter/death.
- **Waypoint/HUD**: phase/section waypoint + progress label track
  the director; catch-up (0.18.1) remains the safety net if the
  player ever lands north of a divider.

## Tests

434/434 vitest (was 421 at 0.18.1; +13: 6 containment, internal
containment, objective reset, bell gate reset/reopen, exact-key,
boss-gate hold, death-reset checkpoint, trickle-wave gating).
Typecheck + game build clean. Portable EXE only, per Chris.

## Not done / owed

- Chris PC playtest verdict (0.18.1 + this build).
- Not pushed/deployed: Alice-files GitHub tap still owed; web
  remains 0.16.3 under the milestone rule.
- Honest limit: containment BFS models walk/jump/fall/ride/volume
  movement, not every physics frame; weave/blink fixes are
  code-reviewed + unit-adjacent, not playtested on device.
