# Weapons pack v1 Batch A (Dec 24, 2026 — no new build)

Chris uploaded `weapons_3D-3x_v1_0` (dreamfall-weapons-pack-v1 1.0.0)
with the weapon sheet open; implemented as the current models for
Batch A. Version stays 0.22.0; web not deployed; no EXE/APK.

## Pack contents (verified)
- Pulse Rifle, Scattergun, Monolith Lance — each: world GLB
  (LOD0/1/2 sibling nodes), view GLB, FBX source, 1K PBR textures,
  flash sprite, weapon_<slug>.json (stats/VFX/sockets), previews.
- Clips: equip/fire/reload/inspect/ads_in/ads_out/idle
  (+ pump scattergun, charge lance), timed to sheet fire/reload.
- Sockets: socket_grip_r (origin), socket_grip_l, socket_muzzle,
  socket_eject, socket_sight; vfx_muzzle_flash hidden at scale 0.001.
- Pack QA: Godot/Three load, sight line, muzzle ≤4 mm — PASS.
  Hands on Chris model / in-game LOD+clips / perf: NOT TESTED there.

## Integration
- LOD1/LOD2 stripped (LOD0 only — all three would draw); pack +Z
  forward pre-rotated to game muzzle -Z via wrapper node (clips
  animate the inner root, so recoil/ADS mirror correctly); grip
  origin kept. Optimized meshopt + WebP ≤1024, flatten/join/instance/
  palette off: ~2.7 MB → ~470 KB each. Prune ate the empty socket
  nodes, so named sockets were re-added from the pack JSON.
- World models: `assets/authored/<id>.glb` authored overrides
  (loadout/store/menu imagery renders the actual GLBs).
- View models: `assets/authored/<id>-view.glb`, served via manifest
  `extras.weaponViews`, loader `assets.loadWeaponView(id)`.
  WeaponView async-swaps the authored view GLB over the procedural
  builder for stock pulse/scatter/lance (store look keeps procedural
  palette build; any load failure keeps procedural). Gloves added at
  grip sockets (pack ships no hands).
- Animation/VFX wiring: equip+idle on swap, fire clip + pack
  vfx_muzzle_flash (scale ×1000 for pack flash duration) on kick,
  reload clip on reload start; muzzle Object3D at socket_muzzle;
  ADS height from socket_sight; Game muzzle sprite uses pack flash
  colour (pulse #28ebff / scatter #ff8c19 / lance #a055ff).
- Specs table: `WEAPON_PACK_SPECS` in weapons/viewmodel.ts.

## Verification
- Runtime three.js loader: all 6 GLBs parse, bounds muzzle -Z
  (pulse z -0.59..0.27, scatter -0.59..0.24, lance -1.00..0.35),
  sockets at pack positions mirrored, clips present.
- Typecheck clean; full suite 447/447; audit PASS.
- validate-assets: only pre-existing operators/gremlin failure
  (accessor/bufferView mismatch, flagged Dec 24 alt-skin pass).

## Honest limits / owed
- Not playtested: grip/hand alignment, ADS sight picture, clip feel,
  flash scale, phone perf — Chris verdict next build.
- LOD switching not implemented (LOD0 only; LOD1/2 in pack source).
- Charge/rail-glow emissive ramps, shell eject, tracer/beam visuals
  remain game-data only (pack JSON), not new runtime systems.
- Remaining batches: B Glitch SMG / Echo Burst Rifle / Comet
  Bazooka, C Prism Beam / Nightmare Sword (+ proposed unlockables).
