# DREAMFALL 0.24.16 — Geometry rebuild to the schematic sheets

Chris, Dec 26: "rebuild all 6 level layouts to match the sheets".
He was right: 0.24.15 implemented SEC-1..4 tasks/flow/gates/relics/
bosses, but the footprints were still the old ~42 m wide straight
south→north corridors (bounds x ±20, route spine x −8..8), which is
what the editor showed. This build reshapes the geometry in game
code only. Editor sync, EXE/APK, Drive, Notion, board and push are
later coordinator phases — none done here. Web not deployed
(stays 0.16.3), Dreamworld untouched.

## How it is built

- New `apps/game/src/worlds/linear/geometry.ts` is the sheet
  geometry as data per chapter: shaped bounds, main route, flank
  routes, shaped walls (curve/ellipse/maze segments), elevated
  bridges, SEC zone plates, landmark beacons.
- `levels.ts` takes `route` + `bounds` from geometry.ts, so data,
  map, tests and evidence cannot drift. Section waypoints,
  checkpoints, placements, monument interiors, missions, secrets,
  relic shrines/anchors are unchanged anchors — routes/walls/
  terrain reshape around them.
- `map.ts` `buildGeometryLayer()` builds the layer: zone tint
  plates, walls (visual chord + trim + sampled square solids, so a
  diagonal wall's AABB never swallows the route), bridges (deck
  segments + trim + sampled platform solids + offset pillars),
  flank ribbons + midpoint pickups, landmark beacon pillars.
  Divider walls now span the full widened bounds; gate gaps sit at
  the new route's gate crossing (authored Ch.1/Ch.4 gaps kept).
- Terrain wing hills added for the widened chapters
  (`physics.ts` HILLS, x ±29-30), river/water/scatter/shadow/
  particles widened to bounds.
- `validateLinearLevel` now fails a straight corridor: route
  x-extent < 40 m or bounds width < 60 m is a validation issue.
- Evidence: `tools/layout-evidence.mjs` renders top-down SVG per
  chapter from the actual geometry/level data (+ layouts.json);
  `tools/layout-png.py` renders PNGs + contact sheet. Output in
  `~/workspace/your_files/dreamfall-0.24.16-layouts/`
  (north up, start at bottom, boss at top, like sheet 2).

## Per-chapter shape vs sheet

Counts from `geometryMetrics` (route length / x-extent / curvature
= sum of absolute heading changes; a straight corridor scores
~0 rad and ~8 m x-extent):

| Ch | Shape | Bounds | Route | X-extent | Curvature | Flanks | Walls | Bridges |
|---|---|---|---|---|---|---|---|---|
| 1 Gearheart | S-curve district | 160×174 | 374 m | 77 m | 27.9 | 3 | 14 | 1 (y3.2) |
| 2 Codefall | Lake basin | 72×136 | 312 m | 46 m | 34.0 | 3 | 61 | 2 (y2.6) |
| 3 Rootway | Loop | 72×136 | 238 m | 44 m | 23.5 | 4 | 73 | 2 (y8) |
| 4 Wonderland | Maze/flank | 66×139 | 283 m | 46 m | 20.2 | 3 | 12 | 2 (y2.6) |
| 5 Loom | Crossing bridges | 72×136 | 311 m | 54 m | 25.2 | 4 | 68 | 3 (y4) |
| 6 Black Door | Ring | 72×136 | 266 m | 51 m | 25.5 | 4 | 71 | 3 (y7.8) |

- **Ch.1 Gearheart (S-curve):** route now winds west across the
  Gear Yard, east to the portcullis gate (x23, z33), back west to
  the tower door, through Gear Lift → Pendulum Bridge → Bell
  Chamber (monument interior unchanged), Warden stairs, east
  Gearworks S, then Chris's exact north-rim approach. Curved
  district walls in the yard/Gearworks/warden stairs, east
  gear-bridge (y3.2) over the yard, west-wing loop flank through
  the authored shrines returning to the tower door, east yard
  loop, Gearworks south flank. Authored district bounds/wings/
  barriers/shrines kept as anchors.
- **Ch.2 Codefall (lake basin):** bounds widened 42→72 m. Route
  zigzags the Glyph Causeway, enters the basin through the west
  rim gap, crosses the lake (7 shards in/around it, need 5),
  climbs the de-rez waterfall platforms to the Summit Spire.
  Ellipse basin-rim wall (gaps: south entry, SW route entry,
  north climb, east/west bridge landings), east+west lake bridges
  (y2.6) as elevated flanks over the shore, east causeway and
  west shore loops, spire ring wall.
- **Ch.3 Rootway (loop):** Fern Hollow route swings east around
  the Elder ring wall to the east entry, spiral root ramp inside
  the trunk (unchanged), then east AND west canopy bridges
  (y8→0) form a full ring around the Hollow Elder back to the
  door checkpoint — the sheet loop. Root-ring ellipse wall with
  south-door/east-entry/north-exit gaps, Mother Grove ring wall,
  fern west loop, grove west approach (through the east gate,
  then west — divider walls stay sealed elsewhere).
- **Ch.4 Wonderland (maze/flank):** canon west wing + Hall →
  Mushroom Forest → Tea Party → castle flow kept; east maze wing
  added (bounds maxX 20→34): hall maze walls + east balcony
  bridge (y2.6) + hall east maze loop, tea maze walls + teacup-
  cover east bridge (y2.2), Tea River west flank behind the
  banquet/teacup cover, castle east outer exploration loop
  (cage still through the drawbridge gate). Route flanks east
  through the tea section behind teacup cover.
- **Ch.5 Loom (crossing bridges):** two woven thread bridges
  cross in an X over the Anchor Shards chasm (A NW→SE deck y3.2,
  B NE→SW deck y4.0 over A at the crossing), chasm rim ellipse,
  route weaves west entry → crossing → east dock → Shuttle Rail
  → Loom-Heart, Echo Gallery east bridge (y3.2), cathedral ring
  wall. Trench floor + side steps remain the no-relic fallback.
- **Ch.6 Black Door (ring):** Shattered Approach zigzag, gravity
  climb with east+west shard bridges (y7.8) flanking the columns,
  Broken Ring as a real ellipse arena: route takes the east arc
  bridge, west flank arc closes the loop around the ring deck,
  ring wall with south entry + NW exit gaps, Black Door ring
  wall + east ring approach. Gravity columns/stairs remain the
  no-relic fallback.

Multiple routes per section: every chapter has 3-4 named flanks
plus the pre-existing flank lane/secret/jump-stack kit; flanks
rejoin on the main route or at a section checkpoint and cross a
divider line only inside that gate's gap (pinned by test), so no
flank bypasses a closed gate. Verticality: bridges at y2.2-8,
existing lifts/ramps/climbs/pendulum/shuttle/gravity columns
unchanged, landmark beacons visible across the widened footprint.

## Canon-preservation log

- **Wonderland: exactly 59 items** in
  `ch4-wonderland-placement.json` (test-pinned), unchanged file.
  Tea table (−3,5, 4×36.5, rot180), door gate (−26,37), west
  barrier, mushrooms, cards, hare/cutscene anchors all exact.
  No new teapot: level teapot placements still 6 (hall 2, forest
  1, tea 2, castle 1), Chris's model/placements untouched.
  Geometry walls clear every canon item centre by >1.2 m (test).
  Canon items that block a sheet shape, routed around not moved:
  the 36.5 m banquet table (x−3) blocks a straight west-east tea
  crossing — route flanks east behind teacup cover, west flank
  runs west of the table; the west-wing section (−27,30) and
  castle walls (x±14.5) keep the castle approach axial — east
  outer lane loops outside the walls and returns, cage entry
  stays through the drawbridge gate.
- **Gearheart anchors:** authored placement file unchanged
  (30 items, 23 checkpoint shrines, 11 barriers, 4 sections);
  every authored north-rim route point is still in the level
  route (test); district bounds −92..68 × −106..68 unchanged;
  geometry walls clear every authored item centre by >1.2 m.
  The authored west barrier (x−42) forces the west-wing loop to
  enter south of its end — logged, not moved.
- All 0.24.15 systems preserved: SEC-1..4 tasks/gates, relic
  shrine SEC-2 grant+teach+required traversal+no-relic fallback,
  bosses incl. Queen pack-v2, co-op sync, Halo controls, testing
  mode, roster. No code deleted to fix problems; pnpm
  minimum-release-age untouched.

## Tests

New `geometry.test.ts` (6 tests): shape assertions per chapter
(bounds ≥66 m, route x-extent ≥44 m, curvature ≥8 rad, route
≥200 m, flanks/walls/bridges present — a straight corridor
fails), route continuity + waypoint-on-route + gate crossings in
order, flank rejoin/loop + gate-gap-only crossings, shape
signatures (Elder loop closure, Broken Ring enclosure, thread
bridge X crossing with vertical separation, lake shards inside
basin rim, maze walls both sides, Gearheart S sign flips),
canon preservation (59 items, anchors, wall clearance), anchor
clearance (walls never bury spawns/checkpoints/shrines/pickups).
Built-map traversability + closed-divider containment remain the
`linear.test.ts` audit graph over the real solids.

## Honest limits

- Stylised primitives + GLB kit, not AAA; bridges/walls are
  shaped blockout geometry with trim, not bespoke modeled sets.
- Section anchors/monument interiors did not move, so the
  monument cores (tower, falls cliff, Elder trunk, castle, loom,
  door face) keep their 0.24.15 interiors; the sheet shape is
  carried by footprint, route, walls, bridges and flanks around
  them. Ch.4 castle approach and Ch.1 tower climb remain axial
  inside their canon/monument shells.
- Route ribbon follows the new route; enemy placements were not
  redistributed into the new wings (flanks hold pickups/cover,
  fights stay at the anchors). Wing combat density is a
  playtest-driven follow-up, not claimed here.
- Chris playtest verdict owed: shape read in-game, flank/bridge
  feel, phone legibility. Code/test/evidence completion only.
- Editor still shows the old corridor seeds until the
  coordinator's editor-sync phase seeds these layouts.
