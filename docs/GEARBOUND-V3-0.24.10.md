# DREAMFALL 0.24.10 — Gearbound v3 playable

Chris Dec 24, 2026: "wire this guy in for now, the best I've got" —
Gearbound v3 replaces the draft1 fused preview AND the old playable
clock.glb. No more preview swap: menu/loadout/store/avatar all render
the real playable model.

## Integration
- Source: `Gearbound-12.24-v3-lod0.glb` (+ FBX) and
  `GearRepeater-12.24-v3.glb`, hero/poses renders.
- Body: 52,968 tris, 2.04 m, feet origin, +Z, 35-joint rig, all
  7 meshes skinned, 16 clips (Idle/Run/Jump_Start/Jump_Fall/
  Jump_Land/Crouch_Slide/Melee_GearFist/Hurt/Death/Victory/
  Weapon_Idle/Weapon_Aim/Weapon_Fire/Weapon_Reload/Guard/
  SecondHandStep), WeaponSocket_R/Back + grip_l_target, back shield
  and cape/plume/gear nodes rigged.
- Optimized 5.72 MB → 1.27 MB (meshopt + WebP ≤1024, flatten/join/
  prune OFF so sockets/skinning survive — verified in GLB) as
  `assets/authored/clock.glb` (+ `.gz.b64` connector form).
- Gear Repeater separated: 16,588 tris, grip origin, muzzle +Z
  (signature-kit socket contract, same as X Mic Cannon), clips
  Fire/Reload/Idle, drum/gear/key/needle parts. Optimized
  2.36 MB → 602 KB as `assets/authored/gear-repeater.glb`
  (+ `.gz.b64`). Attach via WeaponSocket_R at zero transform;
  signature weapon for clock unchanged in content.
- Draft1 preview retired: AssetPreview fused-preview swap removed,
  `operatorPreview:clock-preview` extra dropped (extras 31 → 30),
  clock-preview authored/model files deleted (Drive archive).
- Clip roles map cleanly (Idle/Run/Jump_Start/Hurt/Death/
  Weapon_Fire/Weapon_Aim); no Walk clip — walk role falls back to
  Run at reduced timescale, same as other kits.

## Honest limits
- LOD0 only supplied (no LOD1/LOD2); 53k tris is the heaviest
  playable body — watch perf on low-end.
- No audio pack / events.json / voice slots in this drop; existing
  Gearbound catchphrases + gear weapon synth audio unchanged.
- Melee_GearFist/Guard/Victory/SecondHandStep clips ship in the GLB
  but only role clips are driven by PlayerAvatar today.
- FPS viewmodel stays the procedural gear-repeater view; the v3
  GLB is the world/signature/preview weapon.
- Grip/aim/cape behaviour verdict is Chris's playtest.

Web not deployed (milestone rule). EXE is the test build.
