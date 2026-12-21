# Alice B — Character Bible
DREAMFALL · Ch.4 Wonderland · "She's still in there. Both of her."

## 1. Who she is
The split-half Alice: rescue objective of the Wonderland chapter and the campaign's emotional through-line. Cage prisoner and lore voice, not a combatant in the shipped fight. The Red Queen is her dark mirror and jailer.
The blonde half is who she was. The black half is what the cage is making. The bleeding heart is a progress bar: rescue her before the seam finishes.

**Personality:** brave the way caged things are brave, quietly and mostly for other people. She warns you, talks you through the fight and never begs. The small smile is a performance so you don't panic.

**Voice:** young, soft, storybook cadence gone tired. Calm under fire; fear only in warnings. Mirror Alice: same voice, formant-shifted, half a second early.

## 2. Story beats
- Ch.1: you steal the Gearheart Key's spare; her pendant carries the same symbol.
- Ch.2: her voice hides in the Codefall signal: "the Queen keeps the key to—"
- Ch.4: cage rescue.
- Ch.5: her cut thread is re-woven. Freeing her doesn't un-sew her. "Cage open. Alice, meet the dreamer who stole a key, crossed four worlds, and never once was late."

## 3. Visual rules (do not break)
- The centre seam is a hard colour split, never a gradient, and it is stitched.
- Her right (viewer's left): blonde, powder blue, white apron, outline heart.
- Her left: black hair, near-black dress, black apron, bleeding solid heart.
- Bows cross over: black on blonde, crimson on black.
- Key choker, black tights, strapped Mary Janes.
- Cracked gold hand mirror, red in the fractures. Held out, never looked into.
- Somber half-lidded eyes, one cyan accent, porcelain cracks. No tears, blush or teeth.
- Tattered hem, longer and more shredded on the dark side, red ribbon scraps.

| Colour | Hex | Use |
|---|---|---|
| Powder blue | #7FA8C9 | storybook dress |
| Apron white | #E8E2D6 | apron, sash |
| Pale blonde | #E3C98F | hair |
| Near-black | #17141C | dark half |
| Crimson | #B3122E | bow, stitching, heart |
| Mirror gold | #A67C2E | mirror, key |
| Cyan | #4FE3FF | shadow eye |
| Void navy | #0B1026 | background |

## 4. Shipped gameplay
- Cage hangs at ground + 2.1 m on a 16-link chain; its bars block the Queen's heart projectiles.
- Each of 3 Queen rounds cleared drops the cage 0.85 m.
- Win needs all 3 rounds AND a 20 s key wind in the cage ring (pauses, never resets).
- Alice warns before Cage Yank. On rescue she steps out, walks to you, and hazards clear.
- Round 3: Mirror Alice steps out of the mirror; decoy shots do no real damage. Shoot the mirror, never Alice.

## 5. Playable kit (PROPOSAL, not shipped)
| Ability | Effect | Clip |
|---|---|---|
| Mirror Step | blink to a flank, leave a fading decoy | MirrorStep_Attack |
| Shard Fan | shards stick, each reflects one projectile | ShardFan_Ranged |
| Key Turn | melee slash; winds locks at double speed | KeyTurn_Melee |
| Split Heart | storybook heal/wind vs dark damage + bleed | SplitHeart_Power |
| Ult: Both of Her | shadow twin fights 10 s from the other flank | use alice_b_mirror.glb |

## 6. Model and rig
- About 33k triangles, 33 joints, glTF PBR with embedded textures. Y-up, faces +Z, about 1.47 units tall, origin at the feet.
- Textures: woven-cloth albedo + normal maps (blue, dark, apron, dark apron), strand-pattern hair maps, a painted 1024x1280 face (eyes, lashes, brows, cracks), vertex-colour hem grime. All also in `textures/`.
- Joints: root, hips, spine, chest, neck, head; upperarm/forearm/hand, thigh/shin/foot, hair1/hair2 (.R/.L); skirt0–7; mirror, key, shards.
- Morph targets on the Face mesh: blink, smile.
- Hair and skirt motion is baked into the clips; there is no runtime physics.
- Key and shards are scaled near zero except in the clips that use them.

## 7. Clips
| Clip | Seconds | Loop | Notes |
|---|---|---|---|
| Idle | 4.0 | yes | |
| Run | 0.72 | yes | in place |
| Jump | 1.4 | no | includes height; disable root Y if physics drives it |
| MirrorStep_Attack | 1.5 | no | vanishes at about 0.5 s, ends 0.34 units forward |
| ShardFan_Ranged | 1.3 | no | release about 0.6 s |
| KeyTurn_Melee | 1.4 | no | turn about 0.5–0.85 s |
| SplitHeart_Power | 2.2 | no | |
| Hurt | 0.8 | no | |
| Victory | 3.0 | hold last frame | |
| Caged_Idle | 5.0 | yes | mirror hidden, hands on bars |
| Warn | 1.2 | no | pair with a voice line |
| Rescue | 4.0 | no | root motion 1.0 units along +Z |

MirrorStep ends forward of the start: move the character by 0.34 units when it finishes, or it snaps back.

## 8. Mirror Alice
Same mesh and rig with a shadow palette, one glowing cyan eye, fixed smile, extra head tilt, and looping clips running slightly ahead.

## 9. Engine import
- three.js: GLTFLoader + AnimationMixer.
- Godot 4: import the GLB; set loop mode on Idle, Run and Caged_Idle.
- Unity: needs a glTF importer such as glTFast; use a Generic rig.

## 10. Quality tier: read this
This build is a procedural, stylized, textured model. It does NOT match the painted concept (strand-level hair, fabric tears, skin detail). That needs a sculpt or an image-to-3D mesh, which is what section 11 is for. Known limits: no UV unwrap by an artist, no LODs, no collision mesh, Mirror Alice grin is a raised closed smile (concept shows a wide grin).

**Source differences:** the sheet shows a mostly cream apron; the rundown says white/black, and the model follows the rundown. The concept's shadow has two cyan eyes; the shipped rule is one, and the model uses one.

## 11. High-fidelity route (rig and clips stay the same)
1. Make the mesh from `reference/` (front, back, side, details). Image-to-3D generators (Meshy, Tripo, Hunyuan3D) or a sculptor; ask for an A-pose, one mesh, 100k+ triangles.
2. Clean up: mirror-correct the split palette, fix hands and face, remove the shadow self, bake PBR textures.
3. Run `blender/transfer_rig_to_hires.py`: it scales the mesh onto the kit proxy, copies skin weights, parents it to the kit skeleton and exports a GLB with all 12 clips.
4. Alternative without Blender: `alice_b_rig_animations.glb` is skeleton + clips only; retarget it in your tool of choice using the bone names in section 6.
5. Check: seam stays hard, hearts readable at thumbnail size, mirror attaches to `mirror`, props scale correctly, skirt bones deform without leg clipping.
