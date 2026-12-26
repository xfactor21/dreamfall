# DREAMFALL 0.24.19 — new Red Queen wired in

Chris said wire it in (Dec 26, 2026). Source kit v0.01 initial
(`queen_3d_new_good_v1_1_b59j.zip`): LOD0 53,999 tris / 15.9 MB,
Heartrend separate 7,999 tris, 2.10 m feet-origin +Z, 64 joints,
sockets WeaponSocket_L / CastSocket_R / HeartCore / CapeRoot /
WingSocket_L/R, 8 clips. Canon check vs Chris's images: crescent
Heartrend, both shoulder fans, glass cape, emissive heart-core,
lace/heels — model matches. It replaces the shipped 0.18 queen
(101,600 tris, 24 clips, older look, bounds y 0.25..2.138) and is
genuinely better than the 500k-tri fused base it was derived from.
Pack-v2 brain/attacks untouched. Web not deployed (stays 0.16.3).
Dreamworld frozen/untouched. Not AAA — stylised supplied model,
Chris playtest is the verdict.

## What shipped

- **Heartrend merged** under `WeaponSocket_L` at identity transform
  (per kit README) by direct GLB surgery: weapon bufferViews/
  accessors/images/textures/material/mesh appended with index
  offsets, node reparented under the socket. Verified in a headless
  three.js render: socket world pos moves idle
  (0.547, 1.197, 0.257) → heartrend_arc hit frame
  (−0.409, 1.439, 0.672) and the weapon tracks it at a constant
  0.0199 m offset (meshopt dequantize) in every pose. Contact sheet:
  `your_files/dreamfall-0.24.19-queen/contact-sheet.png`
  (front/side/back/face + arc/volley hit-frame poses).
- **Optimized** glTF Transform: meshopt + WebP cap 1024, no
  simplify, flatten/join/prune/palette/instance OFF so all 73 nodes,
  8 clips and 6 sockets survive. Raw merged 20,107,332 B →
  **shipped 1,546,920 B, 61,998 tris** (53,999 body + 7,999
  Heartrend), 42,438 verts, 2 parts, 2 materials. Versus old queen:
  −39,602 tris (−39%), +365,528 B (+31%) — the byte growth is the
  second 1024 PBR set (Heartrend) + denser authored textures; the
  old 8-material kit compressed harder. glTF validate: no errors
  (empty-node warnings are the sockets).
- Installed at `assets/authored/red-queen.glb`,
  `assets/models/enemies/red-queen.glb`,
  `apps/game/public/models/enemies/red-queen.glb` (identical md5),
  `.gz.b64` copies regenerated for authored + models,
  `tools/generate-assets.mjs` re-run (gremlin regen artifact
  restored). Manifest bounds now body-measured
  x −0.733..0.719 / y 0..2.10 / z −0.610..0.398; the generator's
  measured-bounds guard learned the socket-weapon case (raw bounds
  read Heartrend local space y −1.19..1.21).
- **LOD1/LOD2 not shipped** — the enemy path has no per-enemy LOD
  switch; LOD0 only, same as every other authored enemy.

## Clip mapping (brain untouched, old names kept as fallbacks)

| Brain clip | 0.24.19 clip | Fallback chain after |
|---|---|---|
| idle_sway | idle_regal (5.0 s loop) | Idle |
| glide / shuffle_teleport / execution_dash | glide (2.0 s loop) | Shuffle/Glide/Walk |
| knife_chop / knife_combo / guillotine_cast | heartrend_arc (1.8 s, hit f36) | Slam/Combo/Guillotine |
| staff_volley / rose_nova | royal_decree_volley (1.6 s, hit f31) | HeartVolley/RoseNova |
| thorn_cast / cage_tap / cage_yank | thorn_snare_slam (1.8 s, hit f35) | ThornCast/CageTap/CageYank |
| summon / mirror_summon / paint_channel / round_transition_laugh | idle_enraged (3.0 s loop) | Summon/MirrorSummon/PaintChannel/TransitionLaugh |
| hurt / stagger_heart_exposed | stagger (1.2 s) | Hit/Stagger |
| death_collapse | death_kneel (3.2 s) | Death |

Rig roles: idle=idle_regal, move=glide, attack=heartrend_arc >
royal_decree_volley > thorn_snare_slam > idle_enraged,
hurt=stagger, death=death_kneel. No Intro clip in the kit — she
starts on idle_regal (old `Intro` check no-ops). No State_R2/R3 or
dmg_r2/r3 nodes — damage-state traverse no-ops safely; round
changes read through idle_enraged fallbacks only.

## Hover / hit dims

`fallback.ts` red-queen hover 0.15 **kept**: old model floated
0.25 m above origin before hover; new model is feet-origin
(render bbox y −0.002..2.411 incl. weapon), so 0.15 is now true
glide clearance (×1.9 boss scale ≈ 0.29 m) — matches her glide
motion. hitY 1.9 / hitLength 2.2 / barY 4.3 / muzzle
[0.65, 2.3, 0.75] kept: authored height 2.10 m ≈ old 2.138 m top,
so boss-scale dims still land. Playtest may still want barY/muzzle
nudged — evidence first.

## Known defects (kit README + render, honest)

- death_kneel cape train stretches into a flat slab dipping
  0.26 m below floor (kit-declared; hover 0.15×1.9 ≈ 0.29 m mostly
  masks it at boss scale, unproven in game).
- Cloth clipping on slam/slash; weapon ragged edges near hand and
  lower shaft; idle_enraged reads only slightly different from
  idle_regal.
- No blendshapes, no R2/R3 forms or wings, no Glassstep / Meteor
  Rain / Phantom Echo / teleport / dash / levitate / victory clips,
  no audio or voice slots. Those brain attacks play the
  best-effort fallbacks above.
- Face at close range is painted-detail, not sculpted features;
  hair is a shell. Reads well at boss distance, soft in close-up.
- Weapon tip reaches 2.41 m — taller than the body; camera framing
  in tight castle spaces untested.

## Playtest asks for Chris

1. Boss fight Ch.4: does she read as *the* Queen at boss scale —
   silhouette, heart-core, cape, fans?
2. Heartrend grip through knife_chop/combo: seated in hand, or
   floating/clipping?
3. Death: cape slab below floor visible, or masked by hover?
4. Round 2/3: enraged idle enough to sell the transition without
   State_R forms/laugh?
5. Glide hover height: regal float or feet-dragging/too high?
