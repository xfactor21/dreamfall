# DREAMFALL 0.24.25 — Ch.4 Wonderland Tree Path

Chris Dec 27: full authority to reshape Ch.4 (Down the Rabbit Hole)
interior + boundary; other chapters untouched behaviorally. Built
from the boundary pitch (`dreamfall-boundary-pitch-dec27`, Ch.4 +
shared system). Evidence/screenshots:
`~/workspace/your_files/dreamfall-0.24.25-ch4-treepath/`.

## Boundary (replaces the checker slab rectangle, Ch.4 only)

- **3 staggered rows** of twisted trees, card-suit topiary hedges,
  giant mushrooms and rose thickets walk the bounds rectangle
  (66×139 m) with jittered spacing/rotation/lean/scale — no straight
  line reads from any angle. North of the moat line (z<-34) the mix
  graduates to **castle-garden ruins + hedges**, handing off to the
  Queen's grounds/moat instead of stopping at a line.
- **Collision you can see:** front-row props carry real overlapping
  `SolidBox` colliders (3.3 m wide, max centre gap 2.86 m, 16 m tall
  — the divider standard, so bounce pads can't clear the forest or
  slip around divider ends). Sampled every 0.25 m around the whole
  edge at ground and bounce-apex height in `boundary.test.ts`: no
  gaps, corners included.
- **Soft pushback:** inside 2.5 m of the edge line, steering
  acceleration (smoothstep to 17 m/s² at the line) guides the player
  back toward the path, with a ground glow band that brightens on
  approach and a foliage-rustle cue (`audio.wonderlandSfx('rustle')`,
  throttled, intensity-scaled). Suppressed on the north edge inside
  the castle footprint so the boss arena never shoves the player.
- **Clamp failsafe:** `built.bounds` for Ch.4 is now 6 m outside the
  edge line (was ~0.4 m — the invisible wall felt before touching
  the slab). Normal play hits visible forest first. Other chapters
  keep the tight clamp + slab (regression-tested on Ch.3).
- The Chris v4 west barrier slab (-34,73) is replaced by the forest
  front row on the same containment line. Hall of Doors gate,
  divider gates, castle interior/hall walls: untouched.
- **Perf guardrails:** everything instanced (one draw per part type,
  shadow split). Front row casts shadows; mid/back rows are
  shadow-off silhouettes. Skyline boxes become distant tree cones.

## Interior reshape (anchors/placements unmoved)

- **Checker path:** instanced alternating cream/violet tiles along
  the route (2-wide) and flanks (1-wide) — the readable trail
  through the forest. Ground checker calmed (bigger cells, lower
  contrast) so the path pops and the floor reads as forest floor.
- **Interior forest:** clearance-placed trees/mushrooms/hedges as
  real cover + flank-loop anchors (route ≥6.5 m, anchors ≥5 m,
  gates/walls/castle/banquet/moat/decks excluded by construction),
  plus **canopy-tunnel trees** astride the route every ~13 m.
- **Monumental focals:** Giant Mushroom Arch astride the route into
  the Tea Party (4.5,25); Castle Vista Arch (twisted trees + rose
  garland) framing gate/drawbridge/castle at (0,-18.5); west-wing
  giant mushroom cluster north of the z6 divider.
- **Widened combat spaces (geometry.ts):** hall cross-wall mouth
  +2 m, hall inner wall moved/shortened (start funnel), tea cross
  mouth +2 m, tea SE wall eased east, west flank wall shortened to
  open its entry. New **east tea forest loop** flank around the maze
  wall, rejoining at (24,14) before the z6 divider (no gate bypass).
- **Boss arena:** finale card covers eased ±3.6→±5.2 m so the cage
  ring centre is a real fighting lane.
- **Pickups:** +3 flank rewards (hall east coin, tea west ammo,
  wing south health) on top of the existing flank-midpoint pickups.
- **Placements:** all 59 canon items and every enemy placement
  anchor unmoved (spawn audit green); only blockers/cover above
  moved, as documented here.

## Weak spots / honest limits

- Front colliders are square AABBs behind round trunks/hedges: at
  glancing angles the stop can read ~0.5 m before the visible trunk
  surface on hedge/rose props (canopy overhead justifies the height,
  not the footprint). Playtest feel call.
- Pushback is acceleration-only: a full sprint still reaches the
  trees and bumps (by design — visible bump, not invisible wall).
  Strength is a tuning knob (`TREE_PATH.pushbackAccel`).
- Canopy is instanced icosahedron blobs, not sculpted twisted
  branches; trunks lean but don't corkscrew. Reads as stylized
  forest, not concept-art forest.
- Interior trees are cover, not destructibles (no gold weak-band,
  so they never confuse with shootable mushrooms).
- East strip beyond the tea maze is a loop lane, not a full second
  route; divider walls still split it per section (by design).
