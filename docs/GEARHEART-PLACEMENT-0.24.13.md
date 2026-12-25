# DREAMFALL 0.24.13 — Chris Ch.1 Gearheart placement (interpreted, built on)

Source: `ch1-gearheart-placement.json` (editorVersion 6, 4 sections,
11 barriers, 12 route points, 30 items incl. 23 checkpoints), exact
copy in `apps/game/src/worlds/linear/ch1-gearheart-placement.json`,
audit test in `linear.test.ts`.

## What Chris appears to be designing

Not a corridor: a clockwork **city district** around the tower —
a broad south yard, tall east and west wings, a centre-east block,
checkpoint shrines ringing the whole map, barrier lines carving
lanes, and a drawn route that sweeps the **north rim** from the
north-east corner (53.4,-102) west to a Queen-guarded exit
(-3.4,-70), with card cover, a grenade cache, a phase trigger and
a far north-west bounce-mushroom secret.

## Built on

- **Exact authored geometry**: all 4 district plates (centre-east
  17,-19 30x24; south 1,44 92x40; east 48,-19 32x100; west
  -53,-10 22x134), all 11 barriers at exact centres/footprints/
  rotations, all 23 checkpoint shrines (ring + totem + rotating
  health/ammo/coin/matter pickup), exact card cover (-9,-62,25° /
  7,-62,-25°), grenade cache (-1,-58), phase-trigger ring (2,-80),
  cutscene arch (-13,-71), bounce mushroom (-89,-82).
- **Core-crossing barrier lines** (through the monument) are
  step-over gear rails (0.5 m) so the tower climb stays
  traversable; outer lines are full walls. Rotated walls/cards use
  segmented solids so AABBs never swallow nearby spawns.
- **New section 4 — The Crooked Gearworks**: after the Warden, an
  east side gate (x21.5,z-36) opens into the east wing; three
  waves among the shrines, then the **exact authored north-rim
  route** west to the door. Finale defend ring moves to the
  authored exit (-3,-72), finish (-3,-70).
- **Red Queen item (-1,-70, scale 1.6) = effigy/foreshadow**, not
  a boss spawn — canon Queen fight stays Ch.4. Beats name her
  shadow; phase ring + arch dress the approach.
- **Optional loops**: west/east lower wings are explorable loot
  loops (shrines, destructible gear pillars, cover) sealed so
  they cannot bypass section gating (dividers span the city;
  east-lower seal z-30, west seal z-58). NW secret: bounce pad
  (-84,-52) over the west seal to the mushroom enclave + coin
  cache, bounce back — isolated, no finale bypass.
- Bounds built-on extent x -92..68, z -106..68 (editor bounds
  were stale vs its own items); terrain/fog/shadow/scatter
  generalized to authored bounds. Par 425 s, campaign goal 5.

Audit: typecheck, Ch.1 spawn/progression + containment audits,
director completable sim, missions/beta2 tests, `tools/audit.mjs`,
mp-smoke. EXE + APK rebuilt, pushed, no web deploy (web 0.16.3).
Chris playtest owed: district scale/readability, Gearworks
difficulty, north-rim length, effigy read, secret bounce.
