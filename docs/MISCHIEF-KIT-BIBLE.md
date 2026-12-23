# MISCHIEF — CHAOS SPARK · Dreamfall Core Free Avatar
*"If it ain't loud, it ain't Mischief."*

| | |
|---|---|
| Role | Chaos / Skirmisher |
| Height | 145 cm (GLB is in metres, Y-up, +Z forward, feet at origin) |
| Weapons | Spray-Spark Blaster (`spray_can`, left hand) · Spark Baton (`spark_baton`, right hand) |
| Trait | Second-Wind Chaos |

## Deliverables
| File | What |
|---|---|
| `mischief_chaos_spark.glb` | Skinned, textured, animated game model (Khronos glTF-Validator: 0 errors, 0 warnings) |
| `viewer.html` | three.js viewer. Serve the folder (`python -m http.server`) and open it |
| `mischief_events.json` | Animation events (footsteps, spray start/stop, tag pop, etc.) at 30 fps |
| `Mischief_CharacterSheet.png` | Renders of the delivered model |

## Technical Summary
- **Source:** the supplied 500k-tri sculpt (rigged on a Mixamo-style 52-joint skeleton). Welded, decimated to **57,496 tris** for the character (+ 2.1k props, 5.8k FX) with Blender 5.0, re-UV'd, and a **2048 tangent-space normal map + AO baked from the 500k sculpt**.
- **Skeleton:** 67 joints: `root` + Mixamo 52 (Hips→fingers) + 6 twin-tail hair-chain bones + `goggles` + 2 prop sockets + 3 FX bones. Max 4 influences/vertex.
- **Meshes (12 character + 2 props + 3 FX):** body, hoodie, shorts, gear (pouches/straps/knee-pad), socks, sneakers, gloves, goggles_mesh, hair_L, hair_R, spray_can, spark_baton, fx_spray_mesh, fx_spark_mesh, fx_tag_mesh.
- **Materials (17):** M_Body, M_Hoodie, M_Shorts, M_Gear, M_Socks, M_Sneakers, M_Gloves, M_Goggles, M_Hair, M_Can, M_Can_Label, M_Can_Cap, M_Baton, M_Baton_Tip, M_FX_Pink/Cyan/Gold.
- **Textures (2048², JPEG q92, shared by all character materials):** base colour (AO lightly baked in), normal, ORM (R=AO, G=roughness, B=metal), emissive (neon paint, lenses, sole).
- **Size:** ~7 MB.

## Palette
Hot Pink `#FF2E9A` · Cyan Spark `#00E5FF` (hair uses a slightly deeper `#00B8FF`) · Ink Black `#0B0E1A` · Off-White `#FFFFFF` · Violet `#684CFF` (lenses) · Spark Gold `#FFC857` · Charcoal `#2A2F45`.

## Costume Read
Pink (character-right, −X) / cyan (character-left, +X) split twin-tails · violet digital-X goggles on forehead · oversized black hoodie, big pink X front/back, "X CHAOS" back print, paint splatter and drips, striped cuffs · fraying black shorts with utility pouches and thigh strap · mismatched pink/cyan striped socks with black X, black knee pad on right leg · chunky black/white/pink sneakers with cyan sole · fingerless gloves.

## Skeleton Notes
```
root
└ Hips → Spine → Spine1 → Spine2 → Neck → Head → goggles, hair_R_1..4, hair_L_1..4
                                   ├ LeftShoulder → LeftArm → LeftForeArm → LeftHand → fingers, socket_L, fx_spray
                                   └ RightShoulder → RightArm → RightForeArm → RightHand → fingers, socket_R, fx_spark
  ├ LeftUpLeg → LeftLeg → LeftFoot → LeftToeBase
  └ RightUpLeg → RightLeg → RightFoot → RightToeBase
root → fx_tag
```
- Rest pose is **T-pose**. All 10 gameplay clips start from a relaxed pose with fingers curled around the props.
- **Hair chains** (`hair_R_*`, `hair_L_*`) are skinned only on the twin-tails; drive them with spring physics at runtime or use the baked sway in IDLE/RUN.
- **`goggles`** slides the goggles from forehead to eyes (GOGGLES_PULL_DOWN). Drive it yourself for "Focus (goggles on)".
- **FX bones** are scale-driven (rest scale 0). Animate scale 0→1 to show spray cloud / spark burst / graffiti X.

## Animation Set (30 fps)
| Clip | Dur | Loop | Notes |
|---|---|---|---|
| IDLE | 2.0 s | ✔ | Breathing, hair sway |
| RUN | 0.8 s | ✔ | In place |
| JUMP | 1.2 s | | Root Y baked |
| GOGGLES_PULL_DOWN | 1.5 s | | Hand to goggles, lower, hold, release |
| SPRAY_BLASTER_ATTACK | 1.0 s | | Spray cloud via `fx_spray` |
| SPARKLER_BURST | 1.3 s | | Spark burst via `fx_spark` |
| GRAFFITI_TAG | 2.5 s | | Crouch, sweep, X pops via `fx_tag` |
| DODGE_ROLL | 0.9 s | | Root rotation baked (360° pitch) |
| HURT | 0.7 s | | Flinch |
| VICTORY | 3.0 s | | Hop, baton up, sparks |
| EXTRA_MOCAP_A–E | 0.8–12.1 s | | **Baked mocap that came with the supplied rig** (fight stances, kneel, knocked-down, etc.); unmodified, FX hidden |

Root motion for JUMP / DODGE_ROLL / HURT / SPRAY_BLASTER_ATTACK is on `root`. Strip `root` position/rotation tracks if physics moves the character.

## Engine Notes
```js
// three.js
const g = await new GLTFLoader().loadAsync('mischief_chaos_spark.glb');
const mixer = new THREE.AnimationMixer(g.scene);
mixer.clipAction(THREE.AnimationClip.findByName(g.animations,'RUN')).play();
```
Unity (glTFast) / Godot 4 / Unreal (glTF importer) load it directly. The Mixamo-style bone names also let you retarget Humanoid animation libraries. Material emissive uses `KHR_materials_emissive_strength` on FX/props.

## Honest Limitations
- **Textures are generated, not hand-painted.** Colours, X marks, splatter, stripes and face decals were painted procedurally from region masks on the sculpt; baked sculpt detail supplies depth. Hand-painting in Substance/Blender would add fine fabric wear, pouch hardware and hair strand colour breakup.
- **Facial expressions** (smirk/laugh/focus/surprised) are **not** shipped: the face is a single painted expression, no morph targets. Goggles-down covers "Focus".
- Eyes/mouth/brows are painted into the skin texture.
- Hair is a single decimated sculpt (24.8k tris for both tails). Strand tips are slightly blunted by decimation.
- Region segmentation (skin vs hair, goggles, sock stripes) is rule-based; expect a few stray texel edges at boundaries.
- Provenance/licensing of the supplied base sculpt is on you to confirm before shipping.
