# DREAMFALL 0.9 — Monumental Redesign

**Phase 1 deliverable: audit + design. No code changed.**
Baseline audited: repo `0.8.0` / `BUILD_VERSION 0.8.0-beta.8`, live at
dreamfall.vercel.app. Sources read: `worlds/linear/{levels,enemies,map,director}.ts`,
`worlds/{buildWorld,physics,sky}.ts`, `engine/{renderer,post}.ts`,
`characters/operatorMesh.ts`, `bots/{dummies,br}.ts`, `gameplay/{Game,beta2,campaign}.ts`,
`packages/content` (worlds/campaign/operators JSON), `assets/` GLB tree,
`docs/BETA8-AUDIT-DEC15.md`.

**Chris's direction (playtest):** every campaign level gets ONE monumental
standout section — the Wonderland castle is the model. It may sit mid-level,
but it is the level's main section and its harder progression gate. The BR
arena then incorporates that same monument, redesigned for battle royale.
His two worked examples are adopted verbatim as the Ch.1/Ch.2 designs below
(gear clocktower mid-level; digital code lake + rivers + Matrix waterfall
climb, with the arena getting the waterfall side, floating platforms, high
ground, and a lake that is hazard-or-hide).

---

## 1. Audit — what actually exists today

### 1.1 Campaign: 6 chapters, but only 4 are levels

| Ch | Title | Format in code | Theme / arena unlocked | Par |
|----|-------|----------------|------------------------|-----|
| 1 | Gearheart Run | Linear A→B, 5 sections, ~135 m | clock / Clockwork Tower | 265 s |
| 2 | Codefall Run | Linear A→B, 5 sections | void / Neon Void | 260 s |
| 3 | Rootway | Linear A→B, 5 sections | burrow / Burrow Floor | 270 s |
| 4 | Down the Rabbit Hole | Linear A→B, 5 sections, castle finale | wonderland / Wonderland Court | 285 s |
| 5 | Dreamweaver Trial | **Arena trial** (weave 6 structures) in the Weave arena | weave / Dreamweaver Atelier | 180 s |
| 6 | The Nightmare Monolith | **Boss fight** in the Monolith arena | monolith / Nightmare Monolith | 240 s |

Honest headline: **Ch.5 and Ch.6 are not campaign levels.** `linearLevelByChapter`
returns nothing for them, so `Game.ts` falls back to `buildWorld` (the arena)
plus a goal counter (`beta2.ts chapterGoalProgress`). They have no route, no
sections, no story beats in-level, no enemy roster of their own. Any
"monument in every level" plan must first convert Ch.5/6 to true linear
levels, or the monument would be a decoration inside an arena trial.

The four linear levels are structurally sound and genuinely A→B:
`validateLinearLevel` enforces ≥115 m route, ≥16 m section spacing,
strictly-north waypoints, ≥3 elevations, collect spares, exactly 3 enemy
types per level, all placed. Section kinds: `clear / resonant / reach /
defend / charge / collect`, run by a pure tested director. Story beats
(leXy comms, EGO tactics) on every section; the Alice thread runs Ch.1→4
and then stops — Ch.5/6 have no beats because they have no sections.

**The sameness problem Chris is reacting to:** all four levels are the same
skeleton re-skinned — 5 sections on the same ~135 m corridor
(`LINEAR_BOUNDS x ±20.4, z 60 → −74`), same waypoint rhythm
(z ≈ 36 / 12 / −14 / −40 / −64), same deck heights (2.6 m, 3.4 m), one
river crossing at a theme-fixed z, one destructible pillar per section,
finale landmark at Point B that you fight *in front of*, not *inside*
(only Wonderland's castle is entered, and only for the final section).
The finale landmarks (clocktower, spire, Mother Mushroom) are backdrop
props ~15–18 m tall behind a defense ring. Nothing in Ch.1–3 is a place
you remember; Wonderland's castle is, which is exactly why it became the
template.

### 1.2 Arenas: 6 worlds, uneven depth

All six arenas are radius-46 discs with 11 v5 cover blocks, 3 jump pads,
seeded prop scatter, themed perimeter + distant landscape, ambient
particles, sky dome/stars/ringed planet.

| Arena | Landmark | Playable structure today | Depth |
|-------|----------|--------------------------|-------|
| Clockwork Tower | Clock tower (18 m) centre | Plaza, ring bridges (4.8 m), 4 corner towers (6.2 m), cardinal stairs — the only arena with a real platform contract (`PHASE1_PLATFORMS`) | **Deepest** |
| Neon Void | Codefall Spire at north edge (z −30) | Flat disc + code rivers (visual, walkable) + cover blocks. No elevation system | Shallow |
| Burrow Floor | Mother Mushroom at north edge | Flat disc + pond, root arches, mounds. No elevation system | Shallow |
| Wonderland Court | Red Queen Castle centre | Castle walls with 4 door gaps, corner turrets, throne + cage inside, tea gardens/checkerboard outside. Interior fight exists; turrets/roofs not reachable | Medium — the model |
| Dreamweaver Atelier | Loom of Echoes at north edge | Two spool towers + thread curtain backdrop, echo rings. Falls through to burrow hedge perimeter + clock prop scatter in code | Thin |
| Nightmare Monolith | Monolith Door at north edge | Door slab + pylons + obsidian blobs. Same fall-through dressing as Weave | Thin |

Code-level cause: `buildWorld.ts` branches `isClock / isVoid / isBurrow
(burrow‖wonderland)`; Weave and Monolith were bolted on in beta.8 as
landmark vignettes and inherit the burrow hedge ring and clock crates.
`platformsFor()` returns platforms **only for clock** — five of six arenas
have no designed verticality, so BR in them is a flat-disc fight around
cover blocks while the landmark watches from the edge. BR itself
(`bots/br.ts`): 11 player-avatar bots + player, shrinking ring
(46→32→20→12→7→3.5 m), kill feed, bots collide and respect line-of-sight
against arena solids; no loot, fixed bot weapons, hit-chance aim.

### 1.3 Enemies: distinct on paper, static in motion

12 campaign enemy types, exactly 3 per linear level, each with its own GLB
(shared Dreamworld set, `assets/models/enemies/*.glb`, ~190–365 KB each),
role, and tuning (speed/fire/damage/aggro/preferred range):

| Level | Rusher | Mid | Brute | Flyers |
|-------|--------|-----|-------|--------|
| Ch.1 Clock | Gear Rusher (tick-drone) | Brass Lancer (cog-sentry) | Tower Warden (pendulum-brute) | Rusher flies |
| Ch.2 Void | Glyph Stalker (echo-wraith, hover) | Code Sniper (void-eye) | Null Brute (code-stalker) | Sniper flies |
| Ch.3 Burrow | Spore Runner (firefly-wisp) | Root Ambusher (spore-husk) | Mother Guardian (thorn-brute) | Runner flies |
| Ch.4 Wonderland | Cheshire Drone | Card Knight | Red Queen (hover) | Drone flies |
| Ch.5 Weave | — none — | — none — | — none — | — |
| Ch.6 Monolith | — generic boss dummy — | — | — | — |

Silhouettes are genuinely distinct (tripod, eyeball, firefly, floating
grin, hovering Queen). But **there is no skeletal animation anywhere in
the game** — no `AnimationMixer`, no skinned meshes. Motion is procedural
subgroup animation in `dummies.ts`: hover bob, banking, and named-part
animation (`wing-*`, `rotor-*`, `orbit-*`, `paw-*`). Ground enemies glide;
nothing has a gait, an aim pose, a hit reaction, or a death animation
beyond removal. AI is strafe/cover/retreat heuristics over AABB collision
(`physics.ts` SolidBox + `segmentBlocked` LOS) — no navmesh, no
pathfinding, no squad behaviour. That is fine for corridor fights and a
real constraint for monument interiors (see §3.1).

### 1.4 Visual systems & graphics pipeline

What exists, fairly credited — this is well above a greybox:

- **Renderer:** WebGL2, ACES filmic tone mapping, sRGB output, PCF-soft
  shadows (single 2048² directional), pixel-ratio cap 1.75 touch / 2
  desktop, anisotropy ≤8, context-loss recovery.
- **Post:** HDR MSAA composer (HalfFloat, 2–4 samples), UnrealBloom
  (half-res, tiered strength), custom grade shader (vignette +
  saturation), OutputPass; low tier bypasses the composer entirely.
- **Quality scaler:** frame-time driven, 4 tiers, hysteresis
  (`beta2.ts qualityScaler`): pixel ratio 1→1.75, shadows off/1024/2048.
- **Worlds:** procedural canvas textures (256² plate/code/moss/bark/
  checker/card), rounded-box + lathe + displaced-blob sculpt pass (no raw
  Minecraft blocks), vertex-coloured terrain with Gaussian hills, river
  channel with covert-wade rule, destructible pillars (shoot stem, cap
  falls, AoE), sky shader dome + 2 star layers + ringed planet, ambient
  Points particles per theme, emissive trim everywhere feeding bloom.
- **Characters:** 12 operators, each a designed procedural silhouette
  (`operatorMesh.ts`: lathed torso, capsule limbs, per-kind headgear/back
  piece) **and** a GLB in `assets/models/operators/` (~530–650 KB each);
  GLB loader with procedural fallback so nothing ever breaks on a missing
  model. 4 weapons + 8 weapon looks, procedural viewmodel with muzzle
  flash sprite + point light, tracer/impact pools.
- **Lighting rig:** hemisphere + 1 shadow directional + centre point +
  2 accent points (+ Alice's cage light). No environment map / IBL.

Where it falls short of "premium", concretely:

1. **No environment lighting.** Metals (brass, obsidian) have nothing to
   reflect; `metalness 0.9` brass lit only by 3 point lights reads flat
   brown. This is the single cheapest big win available (§4).
2. **Textures are 256² albedo only.** No normal maps, no roughness maps,
   no detail maps. At arm's length every surface is smooth-shaded colour;
   the plate/code/moss patterns repeat visibly (repeat 14–22× on ground).
3. **Draw calls / geometry churn.** Only 3 `InstancedMesh` uses in the
   whole game (grass, windows, linear scatter). Every `box()`/`cyl()`
   mints a new `RoundedBoxGeometry`/`CylinderGeometry` and often a new
   material (`glow()` per call). A dressed arena is several hundred
   meshes; each also casts shadows into a 2048² map stretched over a
   92 m disc (≈4.5 cm/texel — soft blobs, not contact shadows).
4. **Particles are square `PointsMaterial` points** — no soft round
   sprite, no size attenuation control per-particle, no GPU simulation.
   Ambient motes are fine; impacts/explosions/weather will look cheap.
5. **Water is a scrolling translucent plane** (river) / emissive disc
   (pond). No reflection, refraction, foam, or shoreline blend. The
   Ch.2 code lake design (§2.2) needs a real water shader to land.
6. **No LOD, no occlusion, no texture/geometry compression.** GLBs are
   uncompressed (~16 MB served from `public/models`), no Draco/meshopt,
   no KTX2. First-load and memory on phones pay for that.
7. **Animation gap** (§1.3) applies to operators too: BR bots and menu
   previews bob/turntable; in-game operators have no run cycle, aim, or
   hit/death read. Skins differ by silhouette + palette only — no
   material finishes, no emissive behaviour, no trails, no beat-reactive
   trim (in a game whose core verb is firing on the 120 BPM beat).

### 1.5 Honest AAA gap audit

DREAMFALL is a stylized indie FPS built by one developer + AI on
Three.js. It is **not AAA and this redesign will not make it AAA** —
saying otherwise is how the Dec 14 "AAA overhaul" framing burned trust.
The gaps, by dimension:

| Dimension | AAA bar | DREAMFALL today | Reachable in 0.9? |
|-----------|---------|-----------------|-------------------|
| Character animation | Skeletal rigs, mocap-grade locomotion, IK, facial | Procedural bob/bank, named-part flaps | **Partly** — procedural gait/aim/hit/death rig (§4.4); not mocap |
| Enemy AI | Navmesh, cover system, squad tactics, perception model | Strafe/cover heuristics, LOS vs AABBs | **Partly** — waypoint graphs inside monuments; no general navmesh |
| Level scale/density | km-scale, thousands of unique props, set-piece scripting | 135 m corridors, seeded scatter, 5 sections | **Partly** — monuments add density/verticality; still corridor-scale |
| Lighting | GI, volumetrics, reflection probes, dynamic time | 1 dir + 3 point, no IBL, no volumetrics | **Partly** — IBL + fake volumetrics + tighter shadows (§4.1) |
| Materials | 2–4K PBR sets, decals, weathering | 256² procedural albedo | **Partly** — generated normal/roughness + detail blending (§4.2) |
| Physics/destruction | Rigid bodies, fracturing, cloth, fluids | AABB solids, falling pillar caps | **No** — scripted monument hazards instead |
| Cinematics/voice | Mo-cap cutscenes, full VO | Text story beats (leXy/EGO) | **No** — better in-world staging of beats |
| Content volume | 10–30 h campaign | ~22 min campaign par, 6 arenas, BR vs bots | **Partly** — monuments + Ch.5/6 conversion ≈ 35–45 min |
| Netcode | Dedicated servers, rollback, anti-cheat | Private-room server exists; BR is offline bots | **No** (out of scope) |
| Polish/QA | Hundreds of staff-years | 141 tests, screenshot audits, Chris playtests | Process is good; keep it |

**The honest target for 0.9 is "premium stylized indie"** — the tier
where silhouette, colour, light, motion, and one memorable place per
level carry the game, and nothing on screen looks like a placeholder.
Every monument below is designed to that bar, with mobile performance
as a hard constraint, not an afterthought.

---

## 2. The monumental redesign — one monument per level

### 2.0 Design rules (all six)

1. **One monument per level, entered, not admired.** The route goes
   *through* it (interior, climb, or crossing). It is visible from
   Point A as a skyline promise and dominates its section's sightlines.
2. **Main section, harder gate.** The monument replaces/merges the
   current middle sections (typically sections 2–3, z ≈ +20 → −20) and
   becomes the longest, hardest stretch: a composite gate (traverse +
   fight + mechanic) that cannot be skipped, with its own checkpoint at
   the threshold and one at the summit/exit. Failing inside resets to
   the threshold, never to the level start.
3. **New verb per monument.** Each monument teaches/exercises one
   traversal or combat verb the corridor doesn't: moving platforms,
   waterfall climb, spore lifts, drawbridge/courtyard, thread bridges,
   gravity shards. The verb returns in the arena version.
4. **Arena = monument redesigned for BR.** Same silhouette and verb,
   re-laid for 12 combatants and a shrinking ring: monument at/near
   centre (not the north edge), multiple entries, high ground that is
   strong but exposed, a hazard-or-hide feature, and ring phases that
   force fights *through* it late-game. Arena geometry gets a platform
   contract like Clock's `PHASE1_PLATFORMS` for every world.
5. **Length honesty.** A monument adds ~90–150 s of par per level
   (level par ≈ 6–7 min; full campaign ≈ 40 min). Shorter family
   playtest builds stay possible via section select / checkpoint starts
   — decision for Chris, flagged in §6.
6. **Budget:** monument ≤ ~35% of level draw calls; every monument
   feature must degrade by quality tier (particles, reflections,
   shadow casters) without changing collision or gates.

### 2.1 Ch.1 Gearheart Run — **The Gearheart Clocktower** (Chris's example)

- **Placement:** mid-level. Gear Yard (S1) now ends at the tower's south
  door instead of a stair bridge; the tower interior is S2–S3; you exit
  north onto the aqueduct/plaza (S4), Warden stairs + door defense
  remain the finale — but the door you defend is now the tower's north
  gate, so the monument bookends the level.
- **The place:** a working clocktower you climb from inside: ground-floor
  gear hall (great gears turning as moving cover), a vertical shaft
  where two counter-rotating gear platforms are the lift, pendulum
  bridge across the shaft, bell chamber at the top with the clock face
  as a glowing window wall.
- **Gameplay gate (harder):** *Wind the tower.* Three-stage composite:
  (a) clear the gear hall while gear teeth periodically sweep lanes as
  timed hazards; (b) ride/climb the gear lift + pendulum bridge under
  Lancer fire from balconies — falling drops you to the hall floor
  (damage + re-climb, not death); (c) bell chamber: strike the bell
  **on the beat** 3× (Resonance verb, shooting the bell) while Gear
  Rushers swarm the rafters — each strike visibly advances the clock
  hands and opens the north gate one third. Off-beat strikes clang and
  spawn nothing; no soft-lock (bell always shootable).
- **Mechanics introduced:** kinematic moving platforms (gear lift,
  pendulum) that carry the player; timed lane hazards; shootable
  objective with beat timing.
- **Arena adaptation (Clockwork Tower):** the centre tower becomes
  enterable — 4 ground doors into the gear hall, gear lift to the
  existing ring bridges, bell chamber as exposed high ground (best
  sightlines, no cover, bell clang = audio tell when someone's up
  there), pendulum sweeping the plaza. Corner towers stay. Ring phase
  4 (12 m) centres on the tower so endgame is a vertical fight.
- **Enemy roster:** keep 3 types; monument adds **elite variants** —
  balcony Lancers (stationary, longer telegraph, more HP) and rafter
  Rushers. Flyer already present (Gear Rusher). Warden stays finale.
- **Visual premium:** brass gets IBL reflections (§4.1); god-ray cones
  through the clock-face window; steam vent particles in the hall;
  gear teeth with worn-edge emissive; bell with radial brushed-metal
  normal map; dust motes in light shafts.

### 2.2 Ch.2 Codefall Run — **The Codefall Lake & Matrix Waterfall** (Chris's example)

- **Placement:** mid-level, replacing Monolith Crossfire + Shard River.
  Causeway (S1) descends to a basin: a **digital code lake** fed by
  three glyph rivers, and at its north shore a cliff face of falling
  code — the **Matrix waterfall** — which is the only way up to the
  Null Gate plateau (S4) and Spire (S5).
- **The place:** lake surface is living code (scrolling glyphs, ripple
  rings where shots land); rivers run *into* it from side channels;
  the waterfall is a 25 m curtain of falling glyphs with floating
  data-shard platforms embedded in it, server monoliths flanking.
- **Gameplay gate (harder):** *Cross and climb.* (a) Lake crossing:
  wade/swim the lake — submerged = covert (enemy LOS broken, the
  existing river rule grown up) but a **code-integrity drain** ticks
  while fully under, and surfacing splashes glyphs that ping your
  position; or take the exposed riverbank causeways under Sniper fire.
  Signal shards (existing collect verb) are scattered in the lake so
  the covert route is also the rewarding one. (b) Waterfall climb:
  ascend floating platforms inside the falls while Code Snipers
  (flyers) reposition between ledges and Glyph Stalkers hover-harass;
  platforms periodically **de-rez** (flicker warning, then vanish for
  2 s) on the beat — climb on the rhythm or fall to the lake (which
  catches you: the lake is the safety net, integrity drain is the cost).
  (c) Summit pylon: hold-charge 15 s to part the falls and open the
  Null Gate path.
- **Mechanics introduced:** water volume (submerge/covert/drain),
  de-rezzing platforms on the beat, fall-catch basin, splash pings.
- **Arena adaptation (Neon Void):** per Chris — waterfall becomes the
  arena's **north side wall** (climbable face), floating platforms
  stair up it to a high-ground ledge with the best loot sightline and
  zero cover; **code lake at centre** as hazard-or-hide (submerge to
  break a fight / ambush from, integrity drain stops camping; late
  ring phases make the lake the final circle's edge, so endgame fights
  happen in/around it); rivers become rotation lanes from the lake to
  the perimeter. Spire moves from backdrop to a summit structure above
  the falls.
- **Enemy roster:** keep 3; Snipers become true flyers with ledge
  repositioning (waypoint hops), Stalkers gain a lake-skimming variant.
  Null Brute stays S4. Flyer present (Code Sniper).
- **Visual premium:** custom code-water shader (glyph scroll + fresnel
  + ripple rings + shore foam glyphs); waterfall as layered scrolling
  glyph curtains with additive falloff + mist particles at the base;
  wet-look obsidian (low roughness + IBL); caustic glyph light
  projected on the basin walls (fake: scrolling emissive texture).

### 2.3 Ch.3 Rootway — **The Hollow Elder** (giant hollow tree)

- **Placement:** mid-level, replacing Ambush Stairs + Shard Grove. The
  trail reaches a tree so large the route goes *through* its hollow
  trunk and out into its canopy; Mother Mushroom finale unchanged.
- **The place:** root cathedral interior — spiral root ramp up the
  inside of the trunk, glowing heartwood, spore geysers venting from
  floor cracks, branch bridges in the canopy with the forest floor far
  below, firefly light everywhere.
- **Gameplay gate (harder):** *Wake the Elder.* (a) Interior climb:
  spiral ramp ambushed by Root Ambushers in hollow knots (their
  existing hold-still behaviour finally gets architecture built for
  it); spore geysers are lift pads — ride them between ramp levels,
  mistimed rides drop you a level. (b) Canopy: branch-bridge crossing
  under Spore Runner (flyer) harassment; bridges are narrow, cover is
  leaf blobs that can be shot away (destructible cover). (c) Heart
  chamber: defend the Elder's heart-spore 40 s (existing defend verb)
  — success makes the canopy bloom and drops a root bridge north.
- **Mechanics introduced:** spore-geyser lifts (vertical pads with
  timing), destructible soft cover, interior spiral traversal.
- **Arena adaptation (Burrow Floor):** Mother Mushroom moves to centre
  and becomes climbable — stem spiral + spore geysers to the cap top
  (high ground under the gill-glow), hollow root tunnels under the
  arena as rotation routes, pond upgraded to hazard-or-hide (submerge
  covert, spore drain), canopy branch ring at mid-height connecting
  root arches. Ring endgame centres on the Mother.
- **Enemy roster:** keep 3; Ambushers get knot-perch placements,
  Runners get canopy flock spawns. Flyer present (Spore Runner).
- **Visual premium:** bark normal/roughness maps; volumetric-feel light
  shafts (additive cones) through canopy gaps; spore particle system
  (soft sprites, §4.3); heartwood emissive pulse on the beat; leaf
  canopy with two-sided translucency fake (emissive backlight).

### 2.4 Ch.4 Down the Rabbit Hole — **The Red Queen's Castle** (the model, completed)

- **Placement:** the castle already is the finale; 0.9 makes it the
  **main section** — final ~40% of the level, entered earlier. Croquet
  Court (S4) becomes the castle approach: tea-moat, drawbridge gate,
  courtyard fight, great hall, then Alice's cage + Red Queen (S5)
  inside, with a turret climb as an optional flank/loot route.
- **The place:** checkerboard-and-roses castle with card-suit banners,
  hedge maze fragments in the courtyard, throne hall with the cage
  centre-stage (as now) but reached through architecture instead of a
  doorway glow.
- **Gameplay gate (harder):** *Storm the castle.* (a) Drawbridge:
  charge-hold the winch ring while Card Knights volley from the
  ramparts — or swim the tea-moat covert (Ch.2 water rule, tea
  variant: slower, no drain, Cheshire Drones patrol it). (b) Courtyard:
  formation fight — Knights in shield ranks that only break to
  Resonance kills or flanking via the hedge lanes (existing counterplay,
  finally staged). (c) Great hall: free-Alice charge as today, but the
  Red Queen gains **phases**: at 66%/33% she summons card-rank waves
  and the cage ring shrinks / throne torches flare — a boss gate, not
  a timer with adds.
- **Mechanics introduced:** boss phases, formation AI staging, moat
  variant of water, optional vertical flank with reward.
- **Arena adaptation (Wonderland Court):** castle already central —
  complete it: reachable ramparts + turret tops (stairs inside turrets),
  courtyard with hedge cover, tea-moat ring around the castle
  (hazard-or-hide, drone-patrolled in BR as ambient hazard? No — BR
  stays player-vs-bot; moat is covert + slow), secret door (Hatter's
  riddle door) as a rotation shortcut that clangs when used. Endgame
  ring centres on the great hall.
- **Enemy roster:** keep 3; Knights get formation placements + rampart
  volley variant; Queen gets phases. Flyer present (Cheshire Drone).
- **Visual premium:** checkerboard marble with roughness variation
  (polished vs matte squares); rose hedges with instanced blooms;
  stained-glass card-suit windows (emissive + light cones); throne
  hall banners with cloth-wave vertex shader; Alice gets the character
  pass (§4.4) — she is the emotional payoff and currently a lathe dress
  with capsule arms.

### 2.5 Ch.5 Dreamweaver Trial → **The Loom of Echoes** (new linear level)

- **Placement:** Ch.5 becomes a true linear level: Atelier Gardens (S1,
  teach Dreamweave wall/ramp under light fire) → **the Loom** (S2–S3,
  monument) → Echo Gallery (S4) → Loom-heart finale (S5, defend the
  weave while Alice's thread is re-spun — story: the Queen cut Alice's
  thread; Ch.5 re-weaves it; sets up Ch.6).
- **The place:** a loom the size of a cathedral: two spool towers,
  thousands of glowing warp threads as a curtain wall, a shuttle the
  size of a bus sliding across on a thread rail, echo statues of past
  dreamers frozen mid-pose.
- **Gameplay gate (harder):** *Weave the crossing.* The chasm before
  the Loom-heart has no bridge — the player must **Dreamweave** it
  (Q wall / E ramp, existing verb, now load-bearing): weave 3 anchor
  spans while Thread Wraiths harass, ride the shuttle platform across
  the warp curtain (timed, thread-saw hazards where warp threads
  vibrate), then hold the heart ring while echo statues periodically
  **replay** — ghost copies that mimic the player's position from 3 s
  ago and must be shot to disperse (they block the ring). This is the
  one level where building is the gate, which is what Ch.5 always
  wanted to be.
- **Mechanics introduced:** build-to-progress gates, shuttle moving
  platform, echo-replay blockers, thread hazards.
- **Arena adaptation (Dreamweaver Atelier):** Loom at centre, warp
  curtain as a semi-transparent divider (see-through, shoot-through
  gaps, blocks movement except at shuttle crossing), thread bridges
  radiating to spool-tower high grounds, echo statues as cover that
  occasionally replays a ghost (visual only in BR — no fake players),
  shuttle as a moving rotation route across the middle. Proper weave
  dressing replaces the burrow/clock fall-through.
- **Enemy roster (new, 3 types):** **Thread Wraith** (flyer — ribbon
  body, strafes in sine waves, cuts woven structures: prioritise or
  lose your bridge), **Echo Archer** (sniper — statue that wakes,
  long telegraph, re-freezes between shots), **Spool Golem** (brute —
  rolling spool body, charges lanes). New GLBs or procedural-first
  with fallback, per existing pipeline.
- **Visual premium:** thread curtain as instanced line/ribbon shader
  with travelling pulse; spool wood + glowing thread materials; echo
  statues in frosted-glass material (transmission fake); garden
  thread-flowers instanced.

### 2.6 Ch.6 The Nightmare Monolith → **The Black Door** (new linear level)

- **Placement:** Ch.6 becomes linear: Shattered Approach (S1) →
  **the Monolith climb** (S2–S3, monument) → Threshold (S4) → boss
  (S5). Story: the Queen was a jailer; the Door is the lock itself —
  Alice's thread (Ch.5) is the key that doesn't turn, it *unties*.
- **The place:** a black monolith door 40 m tall in a broken ring of
  floating shards; void stairs spiralling up its face; nightmare
  embers falling upward; the door seam leaks red light that widens as
  you climb.
- **Gameplay gate (harder):** *Climb the Door.* (a) Shard ascent:
  floating shard platforms with **gravity pulses** — every 8 s (on a
  musical bar) gravity flips sign for 1.5 s on marked shards; telegraphed
  by ember direction. Fall = catch-net of shards below, climb again.
  (b) Ring guardians: Shard Bats (flyers) + Acolytes on the broken
  ring; destroying 3 seal-crystals (destructible objectives) cracks
  the seam wider. (c) Threshold boss: the Monolith Warden — multi-phase
  (seam-light beam sweeps, shard-rain zones, summon waves), fought on
  the ring with the door as backdrop and hazard (seam beam). Campaign
  ends with the Door untying, not exploding.
- **Mechanics introduced:** gravity-pulse platforms, seal-crystal
  objectives, phased boss with arena hazards (builds on Ch.4 phases).
- **Arena adaptation (Nightmare Monolith):** Monolith at centre,
  climbable shard spiral to a summit perch (exposed, best sightline),
  broken-ring platforms as mid tier, door seam as a periodic beam
  hazard across one lane (telegraphed, rotates by ring phase), ember
  updraft pads. Proper monolith dressing replaces fall-through.
- **Enemy roster (new, 3 types):** **Shard Bat** (flyer — fast, fragile,
  dives), **Monolith Acolyte** (rifleman — obsidian robe, seam-red
  telegraph), **Husk Brute** (brute — cracked shell, ember core weak
  point) + **Monolith Warden** boss. Nightmare Husk operator skin
  finally gets its home level.
- **Visual premium:** obsidian with IBL + red seam emissive; ember
  particle system (upward drift, soft sprites); shard platforms with
  edge-glow fresnel; door seam volumetric cone; sky event — planet
  eclipsed by the Door silhouette from Point A.

### 2.7 Summary table

| Ch | Monument | Placement | Gate verb | Arena incorporation | Flyer |
|----|----------|-----------|-----------|---------------------|-------|
| 1 | Gearheart Clocktower | Mid (S2–3), interior climb | Gear lift + pendulum + bell on-beat ×3 | Enterable tower, lift to bridges, bell high ground, pendulum plaza | Gear Rusher |
| 2 | Codefall Lake + Matrix Waterfall | Mid (S2–3), basin + cliff | Covert lake crossing + de-rez waterfall climb | Waterfall side wall, floating platforms, centre lake hazard-or-hide | Code Sniper |
| 3 | The Hollow Elder | Mid (S2–3), trunk interior + canopy | Spore-geyser lifts + heart defend | Climbable Mother centre, cap high ground, root tunnels, pond hide | Spore Runner |
| 4 | Red Queen's Castle | Final 40% (S4–5), storming | Drawbridge charge + formation break + phased Queen | Ramparts/turrets reachable, moat ring, secret door | Cheshire Drone |
| 5 | Loom of Echoes | Mid (S2–3) of new linear level | Dreamweave the crossing + shuttle + echo blockers | Centre Loom, warp curtain divider, thread bridges, shuttle route | Thread Wraith (new) |
| 6 | The Black Door | Mid (S2–3) of new linear level | Gravity-pulse shard climb + seal crystals + phased boss | Centre Monolith, shard spiral, seam-beam hazard | Shard Bat (new) |

---

## 3. Systems the monuments require (shared framework first)

Building six monuments on today's systems would mean six bespoke hacks.
These shared pieces come first (Phase 1 of §5):

1. **Kinematic moving platforms.** `SolidBox` gains velocity; player/bot
   grounding inherits platform motion (carry). Gear lift, pendulum,
   shuttle, de-rez platforms, gravity shards are all this one system
   with different motion curves. Pure-TS, unit-tested like `physics.ts`.
2. **Hazard & water volumes.** Axis-aligned volumes with effects:
   damage-over-time, knockback (pendulum/gear sweep), covert+slow+drain
   (lake/moat/pond), lift (spore geyser/updraft). One `Volume` type,
   director- and BR-aware.
3. **Composite monument gate in the director.** New section kind
   `monument` with ordered sub-objectives (traverse / clear / charge /
   resonant / collect / destroy) reusing existing kinds as phases, so
   HUD, checkpoints, and story beats work unchanged. Validator updated:
   monument section required per level, 3–4 enemy types (elite variants
   don't count as types), monument checkpoint at threshold + exit.
4. **Arena platform contracts for all 6 worlds.** Generalise
   `PHASE1_PLATFORMS`: every arena declares platforms/ramps/stairs/
   volumes in content, shared by collision, visuals, and BR bot
   grounding. Bots get a **waypoint graph** per arena + monument
   interior (nodes at doors, lifts, bridges) — without it, BR bots
   cannot use vertical monuments and will hug walls. Same graph serves
   campaign enemy placement inside monuments.
5. **Boss phase framework.** HP-threshold phases with summons/hazards/
   ring changes, shared by Red Queen and Monolith Warden.
6. **Map bounds:** monument bands may widen locally (x ±26) or go
   vertical within ±20.4; bounds become per-level data, validator
   updated. Terrain themes extended: `weave` and `monolith` get real
   `TerrainTheme` entries (today they don't exist).

---

## 4. Premium upgrades — characters, skins, graphics engine

### 4.1 Lighting
- **IBL:** generate a PMREM environment per world from its sky gradient
  (cheap, no HDR files) and set `scene.environment` with per-material
  `envMapIntensity`. Brass/obsidian/marble immediately read as materials.
- **Shadow tightening:** directional shadow camera follows the player
  (snapped, ~60 m box in campaign, arena-centred in BR) instead of
  covering 108 m; 2048² then gives ~3 cm/texel. Add fake contact
  shadows (blob discs) under characters/enemies for grounding on low tier.
- **Fake volumetrics:** additive light-shaft cones at monument windows/
  canopy gaps/seam; height-fog tint in the grade shader per world.
- **Emissive discipline:** trim emissive intensities normalised so bloom
  threshold separates "glow" from "lit surface" (today everything blooms
  a little, so nothing blooms a lot).

### 4.2 Materials & textures
- **Generated PBR sets:** extend the canvas-texture pipeline to emit
  normal + roughness maps from the same procedural drawings (plate
  seams → normal grooves; code glyphs → emissive + roughness variation;
  bark/moss → bump). Still zero external assets, still tiny.
- **Terrain blending:** vertex-colour blend of two ground materials +
  detail noise map to kill visible tiling at repeat 14–22×.
- **Water shader** (lake/rivers/moat/pond): scrolling glyph/normal
  layers, fresnel, depth-fade shoreline, ripple rings from shots/
  movement, foam glyphs at edges. One shader, per-world uniforms.
- **Decals:** cheap projected-quad decals for scorch, suit emblems,
  glyph graffiti, rose petals — density without geometry.

### 4.3 Particles & post
- **Soft particle system:** custom shader points (round sprite, per-
  particle size/alpha/rotation), one pooled system for impacts, steam,
  spores, embers, mist, splash glyphs. Tier-scaled counts.
- **Post additions (tier-gated):** subtle chromatic aberration +
  film grain in the existing grade pass (nearly free), beat-pulse
  vignette (the grade already knows the BPM — make the frame breathe
  on the beat, stronger on Resonance kills), optional DOF only on
  ultra/desktop. Selective bloom via emissive discipline (§4.1) rather
  than a second render pass.
- **Sky:** per-world sky events (eclipse for Ch.6, aurora threads for
  Weave, clockwork constellation for Ch.1) in the existing sky shader.

### 4.4 Characters, skins, enemies, weapons
- **Procedural animation rig:** named-part hierarchy for operators and
  enemies (hips/spine/head/arms/legs or body-plan equivalents) driven
  by code: run gait (leg swing + bob + lean), aim pose (upper body
  tracks target), hit flinch, death dissolve (emissive burn + particle
  burst — on-brand for a dream), flyer wing/rotor already exists and
  gets banking/pitch from velocity. No skeletal assets needed; works
  for GLB swaps if parts are named, procedural fallback otherwise.
- **Skins premium:** material finishes per rarity (matte → metallic →
  iridescent fresnel for legendary), emissive trim that pulses on the
  beat, idle preview poses actually posed (content already declares
  `previewPose`), weapon-look finishes matching (8 looks exist),
  death/ spawn effects tinted per operator accent. Alice + Red Queen
  get hero treatment (face detail, hair cards, gown cloth-wave shader).
- **Enemies:** elite variant materials (trim colour + scale + crown/
  finial part), telegraph readability pass (consistent colour language:
  pink = incoming damage, gold = objective, cyan = friendly/route),
  weak-point glow (Husk core, Warden gear-heart, Queen crown).
- **Viewmodel:** sway/bob/reload/draw animation, beat-reactive accent
  light, hands/gloves per operator kind so first-person reads as *your*
  skin.

### 4.5 Performance (mobile is the constraint)
- **Draw-call budget:** ≤250 calls in campaign, ≤300 in BR at high tier.
  Achieved by geometry/material caching in `box()/cyl()/glow()`,
  instancing scatter/props/threads/blooms, merging static monument
  dressing per material. This is the enabling work for monument density.
- **Asset compression:** Draco or meshopt for GLBs, KTX2/Basis for any
  baked textures; lazy-load per-level enemy/operator sets (today
  ~16 MB of models sit in `public/`). Target: ≤6 MB initial, ≤2 MB
  per level incremental.
- **Dynamic resolution:** extend the quality scaler to step pixel ratio
  continuously (not just 4 tiers) to hold frame time; monument
  interiors get occlusion by construction (rooms/portals cull via
  frustum + manual visibility sets).
- **Frame targets (acceptance, §5):** 60 fps desktop high; ≥30 fps
  sustained on Chris's phone class (Moto G Power) at medium, no
  thermal cliff over a 7-minute level; load-to-play ≤5 s on repeat visit.

---

## 5. Six-phase build plan (audit between phases, per house rule)

**Phase 1 — Monument framework + engine foundations.**
Moving platforms, hazard/water volumes, composite `monument` director
kind, validator updates, arena platform contracts + waypoint graphs,
geometry/material caching + instancing pass, IBL environments.
*Acceptance:* unit tests for platform carry, volumes, composite gates;
draw calls measured and ≤ budget in existing levels (no visual
regression in screenshots); brass/obsidian visibly reflective in
before/after shots; typecheck + full test suite green.

**Phase 2 — Ch.1 Clocktower + Ch.2 Codefall Lake/Waterfall (+ arenas).**
Chris's two examples first, as the proof of the pattern. Clock arena
tower enterable; Void arena waterfall side + centre lake.
*Acceptance:* both levels completable start→finish with monument gate
unskippable (validator + playtest), checkpoints at threshold/exit,
fall-recovery never soft-locks or kills unfairly; BR bots demonstrably
use lift/waterfall/lake (waypoint graph test + observed match);
screenshots vs. this doc; par times updated; Chris playtest verdict
before Phase 3 builds on the pattern.

**Phase 3 — Ch.3 Hollow Elder + Ch.4 Castle completion (+ arenas).**
Spore lifts, destructible soft cover, boss-phase framework, Queen
phases, Burrow/Wonderland arena redesigns.
*Acceptance:* as Phase 2, plus Queen fight has 3 readable phases;
Alice hero pass screenshot-approved; moat/lake/pond share one water
system (no per-level forks).

**Phase 4 — Ch.5 Loom + Ch.6 Black Door as linear levels (+ arenas).**
New terrain themes, 6 new enemy types (+ Warden boss), build-to-progress
gates, gravity pulses, story beats completing the Alice arc; Weave/
Monolith arenas get real dressing + monument layouts.
*Acceptance:* campaign is 6 linear levels, validator enforces monument
per level; Ch.5/6 unlock flow unchanged for existing saves; new enemies
distinct in silhouette/motion/counterplay (screenshot sheet); full
campaign completable in one sitting (~40 min par).

**Phase 5 — Characters / skins / enemies / weapons premium pass.**
Procedural animation rig (gait/aim/flinch/death), skin finishes +
beat-reactive trim, elite variants, telegraph language, viewmodel
animation + gloves.
*Acceptance:* no gliding ground enemies in captured footage; every
operator distinguishable at 20 m by silhouette + trim; death/spawn
effects read as dream-dissolve; menu/store previews posed; performance
targets still met with 12 combatants animated.

**Phase 6 — Graphics pass + polish + ship audit.**
PBR texture sets, terrain blending, water shader final, soft particles,
post additions, sky events, asset compression + lazy loading, dynamic
resolution; full screenshot audit of all 6 levels + 6 arenas vs. this
doc; version bump 0.9.0, deploy on Chris's word.
*Acceptance:* frame targets (§4.5) measured on phone + desktop;
initial load ≤6 MB; honest limits list updated (what still isn't
premium and why); Chris + daughter playtest — the verdict that counts.

---

## 6. Decisions for Chris (flagged, not blocking Phase 1)

1. **Level length:** monuments push par to ~6–7 min/level. Keep, or
   trim corridor sections so total stays ~4–5 min? (Family playtest
   length vs. "main section" weight.)
2. **Ch.5/6 conversion** changes their identity from trial/boss to full
   levels — the weave-trial and boss survive inside as monument/finale,
   but confirm that's wanted vs. keeping them as bonus modes.
3. **Lake integrity drain** (Ch.2/BR): hazard-or-hide needs a cost to
   prevent camping; drain rate is a feel call for playtest.
4. **Alice arc ending** (Ch.5 thread re-weave → Ch.6 Door untying) is
   proposed story, not canon until Chris says so.

## 7. What this doc deliberately does not promise

No AAA claim. No skeletal animation, navmesh, rigid-body physics,
cutscenes, VO, or netcode work. No new monetisation. Every monument is
buildable from the existing stack (Three.js primitives + GLB pipeline +
pure-TS physics/director) plus the §3 framework — that constraint is
what makes the plan shippable by this team, and the §1.5 table is the
honest price of it.
