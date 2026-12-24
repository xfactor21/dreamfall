# xFactor Alt v.03 skin (Dec 24, 2026 — no new build)

Chris uploaded `xFactor-2_v.03` and directed: implement as ALT SKIN
for now, no new build. Version stays 0.22.0; web not deployed.

## Kit contents
- LOD0/1/2 GLBs (43k body tris + bag/chain/hair; LOD1/2 = 50%/25%),
  1.80 m, max 4 bone influences, hair as separate hideable mesh.
- 14 clips: Idle/Run/Jump_Start/Jump_Fall/Land/Crouch_Slide/
  Melee_Punch/Hurt/Death/Victory/Weapon_Idle/Weapon_Aim/
  Weapon_Fire/Weapon_Reload (30 fps, in place except Death).
- XShurikenLauncher.glb (5,924 tris, MuzzleSocket/ShurikenSpawn) +
  XShuriken.glb, sockets WeaponSocket_R/WeaponSocket_Back.
- Unity FBX (untested), .blend, textures, QA turnaround/clips,
  xfactor.js adapter + weaponLogic.js (stats match shipped launcher:
  47 dmg / 380 ms / mag 12 / reload 1400 ms / range 42 / splash 18).

## Integration
- Skin `xfactor-alt-v03` ("xFactor — Alt v.03", legendary, free)
  on avatar `xfactor-stock`; selectable only inside equipped
  xFactor's SKINS / VERSIONS panel (canon), store skins list too.
- LOD1 optimized meshopt + WebP ≤1024 (flatten/join/prune off,
  sockets preserved): 6.58 MB → 1.10 MB at
  `assets/authored/xfactor-alt.glb` (+ .gz.b64 for snapshot push),
  emitted to `operators/xfactor-alt.glb` as `skin:xfactor-alt`.
- Height 1.80 m (runtime-loader measured bounds
  [-0.620,0,-0.238]..[0.621,1.80,0.181]); loadout/store card thumb
  renders the skin GLB; signature X-Shuriken Launcher attaches to
  WeaponSocket_R (kit weapon included; shipped launcher kept —
  same model/stats as v.02 kit).
- Clip roles map natively (Idle/Run/Jump_Start/Hurt/Death/
  Weapon_Fire/Weapon_Aim) — no Unsorted fallbacks on this skin.

## Honest limits (kit README)
- Hand-keyed procedural clips, grip approximate, some finger
  clipping; launcher scaled 75% to fit arms; two bags (front+back
  per art); no IK/blendshapes; hood/mask not separate meshes;
  small dark creases near hood; pink X punch burst not built.
- Not playtested in DREAMFALL yet — Chris verdict owed next build.
