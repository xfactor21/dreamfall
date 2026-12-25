# DREAMFALL 0.24.9 — Chris Creator v0.03 hero-look

Chris chose v0.03 hero-look over v0.02 fixes (Dec 24, 2026) as the new
Chris. v0.02 archived in Drive (see inventory manifest).

## Integration
- Source: `Chris-Creator_v0.03_hero-look_Dec-24.zip` — LOD0 48,944 tris,
  1.70 m, 52-joint rig, 14 clips (Idle/Run/Jump_Start/Jump_Fall/Land/
  Crouch_Slide/Melee_Punch/Hurt/Death/Victory/Weapon_Idle/Weapon_Aim/
  Weapon_Fire/Weapon_Reload), WeaponSocket_R/Back, X Mic Cannon
  11,100 tris with MuzzleSocket.
- LOD0 shipped (hero detail; optimized 8.4 MB → 1.27 MB meshopt + WebP
  ≤1024, flatten/join/prune OFF so sockets survive — verified in GLB).
  Replaces `assets/authored/chris.glb` (+ `.gz.b64` for connector push);
  menu/loadout/store/avatar all render the authored GLB, so imagery
  updates automatically. Height stays 1.70 m (drop-in).
- X Mic Cannon in v0.03 is byte-identical to the already-integrated
  cannon after optimization — unchanged.
- Look: black hair, hot-pink top/front fringe, pink wayfarers worn on
  face, left earbud, spiked right wristband, X Factor tank, tattoos,
  jeans, white/pink sneakers.

## Honest limits (maker README + review)
- No glowing pink X lenses yet (signature ask), no coding traits beyond
  earbud/cannon, no darker alt, no Code_Deploy/Music_Overdrive clips.
- Face flatter than hero art, brows painted, glasses squarer/smaller,
  hair chunky cones, forearms bulky, earbud slightly floaty.
- No audio in pack (events.json sparse, no WAVs/voice slots) — pack
  standard audio still owed by model maker.
- Chris playtest is the verdict on grip/aim/likeness in game.

Web not deployed (milestone rule). EXE is the test build.

## xFactor B2 0.04 (same 0.24.9 build)
- Source `xFactor-3d_.04_Dec-24.zip`: B2 Stitched-In base, no strap,
  stitch seams, XX eyes, wide grin, 3 thigh stars, LOD0 45,540 tris,
  16 clips, all meshes skinned, WeaponSocket_R/Back + thigh/mask
  sockets, launcher 6,580 tris + shuriken 888, synth SFX pack.
- LOD0 optimized 8.0 MB → 1.29 MB (sockets preserved) as new base
  `xfactor-stock`; launcher/shuriken authored replaced; sampled
  launcher fire/reload/equip/impact/idle/inspect MP3s wired via pack
  audio (default set, synth fallback). Drive: .04 in Playable,
  xFactor-2 v.03 archived to Replaced (Alt v.03 skin still in game).
- Limits: no MaskOff/Half/Rage/voice, scripted stiff clips, launcher
  75% scale, finger clipping, synth SFX placeholder. Playtest verdict.
