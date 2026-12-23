# DREAMFALL 0.18.1 — gate-bypass / empty-level fix (Chris playtest Dec 22)

## Root cause
Chris reached the castle with the objective still reading
"65m · Find the way through the Hall of Doors" and no enemies/tasks
after section 1. Divider walls were 6.4m and energy gates 5.2m tall;
bounce pads launch at liftVel 15.5 (~12m apex), and jump stacks/ledges
reach 4.6m + jump. The player could fly/climb OVER every divider gate
into later sections while the LinearDirector still sat on section 0 —
later sections never entered, so their enemies, tasks and the Red
Queen never spawned. The "hidden lever" route was that bypass.

## Fixes
1. **Un-jumpable gates** (`worlds/linear/map.ts`): divider walls,
   gate posts, energy gate mesh+solid and side walls are now 16m
   tall. Glowing chevrons over each gate gap mark the intended route.
2. **Director catch-up** (`worlds/linear/director.ts`): if the player
   is ever north of the current section's divider line
   (`gateZBetween`), the director advances to the section the player
   is actually in, emitting section-complete/enter so its enemies and
   objective always spawn. No area can read empty again.
3. **Hall of Doors redesigned** (`levels.ts`, `missions.ts`): was a
   'reach' ring (kills optional, easy to miss/bypass); now a 3-wave
   clear — Card Knights → Neon Royal Teapot + knights → Cheshires +
   teapot (10 placements) — gate opens on clear, hint points at the
   chevron gate. Par 45→75s, chapter par 360→390s.
4. Monolith Warden finale +2 shard-bat adds (every section ≥4
   placements, asserted).

## Audit
- New tests: bypass catch-up spawns castle section; every section of
  every chapter ≥4 placements; hall is 3-wave clear.
- Full suite: **421/421 tests pass** (37 files), incl. BFS
  spawn/traversability audit all 6 chapters and full director
  playthrough sim per chapter.
- Typecheck clean; game build clean.
- Honest limit: not playtested on Chris's PC yet — his run is verdict.
