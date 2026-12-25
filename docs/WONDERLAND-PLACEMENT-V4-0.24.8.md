# DREAMFALL 0.24.8 — Chris Wonderland placement v4 (exact, built on)

Source: `ch4-wonderland-placement_20_qbnj.json` (editorVersion 4, 59 items,
5 sections, 9 barriers), exact copy in
`apps/game/src/worlds/linear/ch4-wonderland-placement.json`, audit test in
`linear.test.ts`. Diffed against the previous placement (15,483 bytes);
route/checkpoints/enemy canon unchanged. Changed/added, integrated exact:

- **Hall gate** (12,40) -> **(-26,37) w9**: GLB + flank/gate solids moved to
  the west passage into the Mushroom wing; opens on hall clear.
- **Medium teapot** (-25,42) -> **(-29,63)**: tier-2 (420 HP) at the west
  wing south entry.
- **Mushrooms** -> **(-3,50), (-25,42), (4,58)** destructibles.
- **Tea table** (7,7) 14x2.5 -> **(-3,5) 4x36.5 rot180**: long north-south
  banquet along the tea river. Built on as three GLB segments end-to-end
  (centre carries idle/mad-turn clips), exact-footprint cover solid,
  procedural fallback same footprint. Giant teapot (-2,-3) hovers over the
  north stretch; defend ring/Hatter stay east bank; teacup cover exact
  (2,10)/(12,4) plus an east-bank pair.
- **Special assets v4**: giant cards ♠(-15,20,-12°) ♥(15,-4,10°)
  ♦(-15,-42,8°) ♣(15,-60,-8°) as standing cover cards; March Hare anchor
  (3,-17.5,wave1) and cutscene triggers tea (7,-14) / castle (0,-28) —
  already built on (Hatter summon + tea/castle cinematics), no duplicate
  Hare spawn.
- **West barrier** -> **(-34,73) 1x136** authored outer wall + **new
  section** (-27,30) 14x54 west-wing zone tint. Built on: bounds perimeter
  stays so the offset segment never opens a hole; editor bounds
  (-20..20) are stale vs its own west items, game bounds -32..20/-74..65
  remain the playable extent.

Audit: typecheck, targeted linear/enemies tests, full spawn/progression
audit (built maps), `tools/audit.mjs`, mp-smoke. EXE portable rebuilt,
pushed, no web deploy. Two-device / Chris playtest still owed.
