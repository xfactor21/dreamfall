# DREAMFALL 0.11.0 — seven-pass build audit (Dec 16, 2026)

Chris: skin enemies (3 passes), environment/terrain/interactables
(3 passes), weapons full pass — audit + loop each, expert mode.

## Passes 1–3 — enemy skinning
- Per-enemy skeleton from classified parts (torso→limbs/head,
  thigh→shin→paw, head→jaw/eye), SkinnedMesh merged by material,
  smooth 2-bone weights near joints (normalized, tested sum-to-1).
- Clips idle/walk/run/aim/fire/hit/death per enemy bone names,
  AnimationMixer blending, gait phase-pinned; wings/rotors/orbits/
  gears/eyes/jaws keep procedural bone motion.
- Audit: 21 archetypes 19–74 meshes → 5–9 skinned meshes, 5–22
  bones, rest bounds preserved, dispose/idempotent, GLB-shaped
  input verified. 17 new tests.
- Honest: pivots/weights inferred, not painted; clips authored,
  not mocap; deformation needs Chris's eye in playtest.

## Passes 4–6 — environment / terrain / interactables
- Instanced themed ground scatter + rocks + path studs + skyline
  ring in all 6 arenas and 6 linear chapters; Sculta props placed
  (5/arena, 3/chapter) with procedural fallback, solid cover.
- Interactables: explosive barrels/crystals with chain reactions,
  shootable cover, hanging crates, linked switches, destructible
  mushroom pillars (existing), pickups (health/ammo/coin/matter,
  respawn), bounce pads wired to lift volumes (arena pads were
  visual-only before). Chained AoE + player risk + pickups wired
  in Game.ts.
- Audit loops fixed perf (ch4 339→under budget), placement in
  solids, missing cover. Census: arenas 161–269 draws, linear
  totals 208–322 — inside budgets. Sculta async loads add
  ~10–25 draws in browser, not in census.

## Pass 7 — weapons (detail: WEAPONS-0.11.md)
- Roster 4 → 9: Glitch SMG, Echo Burst Rifle, Comet Bazooka
  (projectile splash, self-damage), Nightmare Sword (melee arc,
  dash-lunge, lifesteal), Prism Beam (ramp, hard range cap).
- Balance contract tests: no dominance pair, every weapon weak
  on ≥2 axes, DPS bands per range class, TTK cluster 1.50–1.95s.
- Game.ts wiring: projectile sim + splash, melee arc/lunge/
  lifesteal, burst queue, beam ramp, falloff, headshot mul,
  pierce, moveMul, ADS FOV, keys 1–9, bot pool hitscan/beam only.
- 5 store looks + 10 weapon/look GLBs generated; manifest parity.

## Honest AAA audit
Premium for this stack, not AAA: no sculpted models, painted
weights, mocap, IK/ragdoll, navmesh, cutscenes; balance analytic
not playtested; MP projectile is client-visual (server hitscan
story owed); BR bots don't use pickups/pads/new weapon kinds.
Chris/daughter playtest is the verdict.

## Sculpt pass (Chris condition: hand-sculpted AAA art quality)
Iterated toward the bar: deterministic fbm vertex displacement
(~1.4cm clay undulation) + baked vertex-colour AO/tint variation on
every skinned enemy mesh, MeshPhysicalMaterial clearcoat/sheen
replacing flat standard materials, weapon viewmodel clearcoat/steel,
distinct fallback silhouettes for all 9 weapons, generated GLB
detail (coils, fins, warhead, guard claws, prism).
Plainly: this is procedural sculpting, NOT true hand-sculpted AAA.
Remaining gap vs hand-sculpted: no authored sculpt/retopology, no
baked normal/AO/cavity maps, no hand-painted textures, weights
inferred not painted, clips authored not mocap. Closing that gap
needs an artist pipeline (Blender/ZBrush sculpt → bake → GLB swap,
which the loader already supports 1:1 by filename).
