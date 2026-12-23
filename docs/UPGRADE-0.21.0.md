# DREAMFALL 0.21.0 — Mischief kit avatar + Red Queen B2 build

Chris Dec 23: supplied Mischief_Kit (huge improvement, not quite done),
asked Queen wired + push + build APK/EXE.

## Mischief (gremlin)
- Supplied skinned/textured/animated GLB (57.5k tris, 67 joints,
  spray-can + spark-baton props, twin-tail hair chains, goggles bone,
  FX bones) installed as operator `gremlin`; old Blender body archived
  `assets/authored/archive/gremlin-blender-0.20.2-pre-2026-12-23.glb`.
  Full kit kept at `assets/authored/gremlin.glb` + bible
  `docs/MISCHIEF-KIT-BIBLE.md` + `assets/authored/mischief_events.json`.
- Served copy: EXTRA_MOCAP_A–E dropped, root-motion channels stripped
  from JUMP/DODGE_ROLL/HURT/SPRAY_BLASTER_ATTACK (physics owns motion),
  meshopt+WebP optimized 7.0MB -> 1.79MB, validator clean.
- Clip wiring: IDLE/RUN(walk fallback)/JUMP/HURT(hit+death)/
  SPRAY_BLASTER_ATTACK(gun) mapped in playerAvatar + unit test.
  GOGGLES_PULL_DOWN/GRAFFITI_TAG/SPARKLER_BURST/VICTORY/DODGE_ROLL
  present in GLB, not yet triggered by gameplay.
- Height target bbox 1.79m so body reads ~1.52m petite vs cast.

## Red Queen B2
- Already wired Dec 22 (24 clips, same rig); now built in.
  Served copy meshopt+WebP optimized 5.85MB -> 1.35MB, clips intact.
  Authored original unchanged at `assets/authored/red-queen.glb`.

## Verification / limits
444/444 vitest, typecheck clean, game build clean, models in dist.
SW cache bumped dreamfall-v7. Version 0.21.0 everywhere
(BUILD_VERSION was stale 0.19.0, Android was 0.18.0/180 -> 0.21.0/210).
Not playtested on Chris PC/tablet. Mischief props always in hands
(viewmodel weapon also shows); face is single painted expression per
kit bible; provenance of base sculpt is Chris to confirm.
Web not deployed (push only, deploy at milestone/on word).
