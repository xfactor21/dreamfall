# DREAMFALL 0.24.17 — Chris v0.05 integrated; Alice fan + castle held

Chris supplied three model kits Dec 26, 2026. Inspections were done
before this build and the decisions were fixed: integrate Chris
v0.05, integrate the Alice fan only if it attaches cleanly on the
current Alice body, do not integrate the castle. Outcome: Chris
v0.05 + new XMicCannon are in; the Alice fan/projectile and the
castle are held, with evidence below. Roster/limited status
(Chris/Alice limited), loadout, testing mode, co-op, Halo controls,
Wonderland 59-item placement canon and editor counts are untouched.
Web not deployed (stays 0.16.3). Dreamworld frozen/untouched.
Not AAA — stylised supplied models, Chris playtest is the verdict.

## Integrated: Chris v0.05 (better than v0.03)

Source `Chris-3d_v.05_5_wurj.zip`, LOD0 only (the game has no
operator LOD switching; LOD1 is morphless, so shipping it would
lose the face shapes for no runtime gain).

Better than the v0.03 it replaces:

- Pink X lenses are present and emissive — the signature ask that
  v0.03 lacked ("no glowing pink X lenses yet" was its top limit).
  Body/arm materials now carry `KHR_materials_emissive_strength`
  1.6 (added in the pipeline; cannon keeps its authored 2.2).
- 16 clips vs 14: adds `Code_Deploy` and `Music_Overdrive`.
  `Music_Overdrive` is wired to Chris's Mic Drop power
  (beat-blast) in `Game.ts` via `playClip`. `Code_Deploy` has no
  ability hook in the current roster (no deploy/code power), so it
  ships in the GLB unwired — wire it when a code power exists.
  `events.json` triggers (footstep/hit/muzzle_flash/fire/mag_out/
  mag_in/code_type/code_deploy/overdrive_charge/overdrive_blast)
  are documented here; the game has no clip-event audio system to
  consume them yet.
- Lighter: LOD0 41,252 tris vs v0.03's 48,944 (−7,692, −15.7%).
- Same socket contract: `WeaponSocket_R` + `WeaponSocket_Back`,
  verified in the optimized GLB and in a headless render (cannon
  in hand at Idle, two-handed grip at Weapon_Aim).
- Optimized like v0.03: meshopt + WebP, flatten/join/prune/palette
  OFF so sockets/morphs survive, no simplify. One deliberate
  difference: texture cap 2048 (not 1024) so the 2048 basecolor/
  emissive detail survives. 8.89 MB → 1,291,200 B shipped
  (v0.03 shipped 1,270,524 B — +20,676 B for the extra clips,
  lenses and texture detail, at fewer triangles).
- Height: kit authored 1.78 m; game normalization stays
  `AUTHORED_HEIGHT_M.chris = 1.70` (no silent drift; unit-tested).
  `prepareAuthoredGlb` scales to 1.70 m, feet at y=0 — verified
  bbox y 0..1.70 in render.
- Morphs: smile/grin/hurt/angry/shout. No blink (lenses cover the
  eyes) and no dead — grepped: no code assumes blink/dead morphs
  for Chris (blink references are Cheshire/Alice gameplay).
- XMicCannon swapped with the kit's new one: 11,580 tris vs
  11,100, O/X emblem, emissive strength 2.2, `MuzzleSocket` at the
  same transform. 889,332 B → 254,784 B shipped (was 245,392 B).
  It rides `WeaponSocket_R` in menu/loadout/avatar and is Chris's
  signature weapon; the FPS viewmodel stays the procedural builder
  (unchanged from before).
- No audio in the kit (no WAVs/voice slots) — existing game audio
  kept; pack-standard audio still owed by the model maker.

Known rough spots (maker README + render): hair is painted on the
generator shape, less layered than the art — the pink fringe reads
as a flat cap from some angles; shoulder joint lines show in
raised-arm poses (separate deltoid/arm meshes); hands half-curled
with little finger motion; watch face/screen are new props. Chris
verdict asks: hair fringe, shoulder seams, lens glow strength.

## Held: Alice MirrorShardFan + projectile (attach not clean)

Source `AliceB_production_kit_v7_10_2gh3.zip`, `weapon/` only.
The fan itself is good: 5,116 tris (current authored fan 3,660),
`GripSocket` y−0.176, `MuzzleSocket` at origin, `ShardSpawn1-5`,
projectile 144 tris, emissive cyan/crimson trim. Optimized it is
38,248 B (projectile 6,052 B). It is still held because it cannot
attach cleanly on the current Alice body:

- Current `alice-b.glb` has no `WeaponSocket_R` (verified in the
  GLB node list), so `attachSignatureWeapon` no-ops for Alice.
- Her right hand already holds a baked mirror prop (visible in
  the headless render) — attaching the fan to `hand.R` would
  double-weapon her and fight the ShardFan_Ranged clip.
- The authored fan GLB is not what the player sees in FPS anyway:
  `mirror-shard-fan` has no pack view spec, so the viewmodel is
  the procedural orbit-shard builder. Swapping the authored file
  alone would change nothing visible — a silent no-op swap.

Clean path when Chris wants it: Alice body re-export with
`WeaponSocket_R` and the baked mirror removed (or made hideable
like the cage), then fan attach + a `mirror-shard-fan-view` pack
spec for FPS. Until then the current fan (3,660 tris, orbit
shards) stays. Chris verdict ask: fan look itself (QA sheet in
`~/workspace/your_files/dreamfall-0.24.17-models/`).

## Held: Alice v7 body / DarkMirror (regression, not integrated)

Per the fixed decision: vertex-color only, no textures, no
hearts/stitching/cyan eye/morphs, fused mirror, pose QA
unverified. Send-back list for the maker: textured body with the
split hair/bows, heart + stitching detail, cyan eye, blink/smile
morphs (current body has them), separated mirror/fan with
`WeaponSocket_R`, pose/clip QA sheet. Current Alice (35,872 tris,
12 clips) stays.

## Held: Castle ch4-05b (Chris creative call)

Not integrated: a distinct tall bright 36.4 m castle vs the
integrated dark-gothic 18 m shell (0.24.12 exterior/hall/causeway
LODs over procedural collision/gate). Swapping would conflict
with the great-hall interior, collision, drawbridge clips and
colorway, and would re-open the Ch.4 layout geometry rebuilt in
0.24.16. It is a look choice, not a drop-in: Chris picks dark
current vs bright tall (preview in the models folder), and if
bright wins it needs its own hall/collision/colorway pass.

## Verification

- glTF validator on optimized Chris: 0 errors (info only: meshopt
  extension + empty socket nodes, expected).
- Headless Chromium renders (three.js + MeshoptDecoder, same
  loader path as the game): Chris Idle + cannon in hand, Chris
  Weapon_Aim two-handed grip, Alice current body (baked mirror
  evidence), fan + cannon alone. Contact sheet in
  `~/workspace/your_files/dreamfall-0.24.17-models/`.
- Typecheck, Vitest, `tools/audit.mjs`, mp-smoke: see build
  report / commit. Tests updated: Chris 16 clips in the asset
  manifest, v0.05 clip-role mapping (Code_Deploy/Music_Overdrive
  never hijack gait/gun roles), 1.70 m normalization locked.
- Binary push pattern followed: `assets/authored/chris.glb` +
  `x-mic-cannon.glb` each with `.gz.b64` (connector is UTF-8
  only); `tools/generate-assets.mjs` regenerated the manifest and
  public sync (127 GLBs, counts unchanged: operators 17, weapons
  27, extras 38). One unrelated regen artifact
  (`assets/models/operators/gremlin.glb`) was restored to HEAD.

## Remains / owed

- Chris playtest verdict: hair fringe, shoulder seams, lens glow,
  cannon grip/aim in game; fan look; castle look choice.
- Pack audio for Chris (maker), Code_Deploy hook (needs a code
  power), Alice body re-export per send-back list above.
- EXE/APK are the test builds; web stays 0.16.3 (milestone rule).
