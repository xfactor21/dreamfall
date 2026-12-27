# DREAMFALL 0.24.23 — Mad Hatter + March Hare (Chris models, Dec 27, 2026)

Chris uploaded `MadHatrer_3D_12_0ozn.zip` + `Hare_3D_13_cwbm.zip`
("not animated yet, probably better than what you've got").

## Model verdict
- Both: 500,000 tris fused single mesh, 52-joint skin, **zero clips**,
  normalized 1.0 tall, PBR textures. Hatter zip: skinned `base.glb`
  (no textures) + textured unskinned variants — grafted PBR material
  onto the skinned geometry (identical verts/UVs). Hare PBR variant
  was already skinned+textured.
- Optimized (gltf-transform simplify+meshopt+WebP 1024):
  Hatter ~79.8k tris / 1.79 MB, Hare ~71.5k tris / 1.68 MB.
  Simplifier floor is skin-weight bound; still heavy vs Queen 54k,
  acceptable for a one-off duo.
- Look vs kit 2C: dark magenta/violet gothic, Hatter teal hair,
  heart hat badge, checkered waistcoat; Hare white/red ears, red
  coat, chained teapot flail floating at his side (fused into the
  mesh — cannot swing independently). No cane (hat boomerang stays
  the Hatter's ranged verb). Voice: never leXy (unchanged).
- Old Hatter v3 (40.5k, 8 authored clips, hare meshes baked in) is
  retired from the game; brain/decisions unchanged.

## Wiring
- Hatter replaces `mad-hatter-brute` asset; scaled to hat top
  1.85 m (kit canon). HatterBrain unchanged: nonsense pauses
  (dance/backbend/tea-sip/riddle), hat boomerang, riddle confusion,
  watch-shot. Summon-hare event no longer toggles meshes or fires
  phantom tea shots — the Hare is real now.
- March Hare: new enemy type + asset, duo placement wave 0 at the
  Mad Tea Party table (11,9) guarding the Hatter; ear tips 2.05 m,
  body-centre offset corrected for the floating teapot. Health 300,
  fast panic-hop brute, preferred range 7.
- Procedural animation (`animateDuo` in bots/dummies.ts): skip-hop
  bob/lean/squash, dance spin, backbend dodge lean, tea-sip tilt,
  riddle sway, hat-throw lunge, summon crouch-rise; Hare panic-hop
  + teapot-slam lunge on fire. Hit flash/flinch + death tip/dissolve
  from the shared dummy path. Co-op guest puppets animate too.
- Placement count 175 -> 176 (redistribution snapshot updated);
  route/tasks/Queen untouched.

## Honest limits
- No authored clips: limbs don't articulate — whole-body transforms
  only. Rig is present for a future animation pass.
- Hat is fused: boomerang throw spawns a proxy hat while the real
  hat stays on his head.
- Teapot flail is fused/floating; slam reads via body lunge.
- ~150k tris for the duo; phone perf untested. Chris playtest owed.
