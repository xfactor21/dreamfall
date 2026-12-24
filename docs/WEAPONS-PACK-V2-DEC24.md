# Weapons pack v2 (Dec 24, 2026 — 0.24.1, web not deployed)

Chris uploaded FBX source + weapon_<slug>.json (pack_version 2.0.0) for
Pulse Rifle, Scattergun, Monolith Lance, Glitch SMG, Echo Burst,
Comet Bazooka. Integrated as the current world + view models for all
six (Batch B lands; Batch A re-sourced from the same FBX pipeline).

## Conversion
- No GLBs in the upload: FBX (binary 7400, embedded PBR textures,
  LOD0 only, clips equip/fire/reload/inspect/ads_in/ads_out/idle
  + pump scattergun / charge lance) converted with FBX2glTF 0.9.7
  (bake30), wrapped in `dreamfall-forward` (pack +Z -> game muzzle
  -Z, grip origin), optimized meshopt + WebP <=1024, simplify off,
  flatten/join/instance/palette off. Prune ate the empty socket
  nodes; sockets re-added from the pack JSON under the wrapper.
- Result ~395-550 KB each, 11.1-14.8k tris. World and view share the
  same GLB (as Batch A): `assets/authored/<id>.glb` +
  `<id>-view.glb`, each with `.gz.b64` for the connector push.
  Echo Burst maps to game id `echo-burst-rifle`.
- Runtime three.js loader verified all six: bounds muzzle -Z at the
  JSON socket_muzzle (pulse -0.586, scatter -0.589, lance -1.000,
  glitch -0.391, echo -0.574, comet -0.648), sockets at pack
  positions mirrored, clip durations match the JSON (fire cycle =
  1/rate, reload/equip sheet times).

## Wiring
- `WEAPON_PACK_SPECS` gains glitch-smg / echo-burst-rifle /
  comet-bazooka (sight/muzzle/grip/flash from pack JSON: glitch
  #f028e6 40ms, echo #2df5d7 60ms, comet #d750ff 140ms). Existing
  Batch A specs unchanged — v2 JSON sockets identical.
- `tools/generate-assets.mjs` weaponViews list extended; manifest
  regenerated (extras.weaponViews now six).
- Version 0.24.0 -> 0.24.1. Web NOT deployed (milestone-only rule);
  no EXE/APK built this pass.

## Honest limits / owed
- Not playtested: grip/hand alignment, ADS sight picture (comet
  sight is offset x+0.15 in pack data; runtime ADS uses sightY
  only), clip feel, flash scale, phone perf — Chris verdict.
- LOD1/LOD2 not in the FBX source (LOD0 only); LOD switching still
  not implemented.
- Remaining Batch C: Prism Beam / Nightmare Sword.
