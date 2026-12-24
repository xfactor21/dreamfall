# DREAMFALL 0.22.0 — Chris / xFactor / Red Queen character kits (Dec 24)

Chris uploaded three kits and directed: implement as the CURRENT
characters, weapon models included. **Standard (Chris, Dec 24):
creating the unique weapon at the same time as the character is
perfect — continue that for every character kit.**

## Kits received
- `Chris-3D_v.01` — Chris LOD0/1/2 (44k/22k/11k tris, 1.70 m, 52-joint
  rig, 14 clips: Idle/Run/Jump_Start/Jump_Fall/Land/Crouch_Slide/
  Melee_Punch/Hurt/Death/Victory/Weapon_Idle/Weapon_Aim/Weapon_Fire/
  Weapon_Reload), XMicCannon.glb (11.1k tris, MuzzleSocket), FBX +
  .blend source, textures, events.json, QA sheet.
- `xFactor_3D_v.02` — xFactor LOD0/1/2 (46k/24k/13k tris, 1.80 m,
  52-joint rig, 5 clips: Death_Kneel/Death_Fall/Unsorted_Step/Move/
  Gesture), XShurikenLauncher.glb (5.9k tris, MuzzleSocket),
  XShuriken.glb projectile (888 tris), .blend + build scripts, QA.
- `Red_Queen_B_Kit` v1.2 — Red_Queen_B.glb (2.10 m, 32 joints,
  24 clips) + LOD1/2, bible, manifests, previews, textures.
  Byte-identical to the already-integrated authored Queen, so she
  was already current; this build re-optimizes her file.

## Integration
- LOD1 chosen for Chris/xFactor (mobile/tablet balance), optimized
  meshopt + WebP ≤1024, sockets preserved (prune/flatten/join off):
  Chris 8.04 MB → 1.03 MB, xFactor 5.53 MB → 0.79 MB,
  X Mic Cannon 855 KB → 245 KB, Launcher 408 KB → 98 KB,
  Red Queen 5.85 MB → 1.18 MB. Stale `red-queen.glb.gz.b64` removed
  (encoded forms shadow the .glb in generate-assets).
- Authored overrides replaced: `assets/authored/chris.glb`,
  `xfactor-stock.glb`, `x-mic-cannon.glb`, `x-shuriken-launcher.glb`,
  `red-queen.glb`; `x-shuriken.glb` kept as authored source.
  Loadout/store thumbnails render these GLBs, so imagery updates
  automatically.
- Heights: Chris 1.70 m, xFactor 1.80 m (kit-native; was 1.90/1.96).
- Signature weapon GLB attaches to `WeaponSocket_R` at zero
  transform in menu preview + in-game avatar (kit contract).
- Clip mapping: Chris Weapon_Aim/Weapon_Fire/Jump_Start wired;
  xFactor falls back to Unsorted_* (never idles on Death) until
  idle/run/jump/weapon clips are authored.
- generate-assets: manifest bounds now dequantize normalized
  POSITION + node transforms; measured bounds for quantized skinned
  kits (Chris/xFactor/Queen, verified via three.js loader).

## Honest limits
- xFactor kit has no idle/run/jump/land/slide/melee/hurt/victory/
  weapon clips, no blendshapes/IK/FBX; launcher not posed in hands
  by the kit — socket attach is zero-transform, Chris playtest is
  the verdict on grip/aim read.
- Chris kit: auto-decimated topology, projected textures (tattoo
  smear/seams), round sunglasses, no AO, procedural clips, likeness
  not yet Chris-approved (per kit README).
- FPS viewmodels remain the tuned procedural builders; kit weapon
  GLBs are current in loadout/store/menu/avatar. X shuriken
  projectile in flight remains the procedural spinning X.
- Queen LOD1/2 have no animations; main GLB is the shipped one.

Version 0.22.0 everywhere, Android 220, SW cache dreamfall-v9.
Web not deployed (push only, milestone rule).
