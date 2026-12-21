# DREAMFALL — Base Character Sheets (core free roster)

Dec 21, 2026. Nine core-free starter avatars, one detailed sheet each:
hero holding signature weapon, running, jumping, special move, victory
pose, plus dimensions/speed/HP, full weapon stats, special-move
effect/cooldown/counterplay, lore, and balance note — printed in-image.

Sheets: gremlin, dream-rookie, wanderer, dream-central-host, xfactor,
keytar-dreamer, starlight-singer, wake-surfer, burrow-scout (.png).
Zip delivery: `Base_Character_Sheets.zip` (workspace root of repo).

## Special moves (workshopped Dec 21, balanced set)
Code: `apps/game/src/gameplay/specialMoves.ts` (+ tests). Design data +
pure cooldown state landed; Game.ts wiring is the next build step
(Chris Dec 21: push only, no deploy/build this pass).

Balance rules: every special is telegraphed, has counterplay, deals
≤10 direct damage, lasts ≤4s, cooldown 16–30s, and trades power for
exposure/speed/firing-lockout.

| Avatar | Special | Effect | CD |
|---|---|---|---|
| Gremlin | Sparkler Vanish | Invisible 2.5s +15% speed, breaks on fire, sparkle/fizz tell | 20s |
| Dream Rookie | Second Wind | Air-dash/double-jump + 25 shield 3s | 16s |
| Wanderer | Axe Anchor | Teleport to thrown axe ≤20m, 0.4s vulnerable arrival | 18s |
| Dream Central Host | Channel Surf | Swap with static decoy ≤14m LOS, decoy 4s no dmg | 18s |
| xFactor | Encore Giant | 1.35× size 4s, +20% melee, −10% speed, bigger hitbox | 30s |
| Keytar Dreamer | Tempo Surge | 4s wider on-beat window, on-beat +12% move/fire | 24s |
| Starlight Singer | Aria Nova | Allies 8m +30 shield, enemies −20% speed 2s, 1s cast | 28s |
| Wake Surfer | Tidal Ride | Surf wave 3s, knockback +10 dmg, no signature fire | 22s |
| Burrow Scout | Burrow | Underground 3s visible mound, emerge spore-slow | 20s |

## Alice B model update (Dec 21)
New `AliceB_3D_better` import replaced the previous Alice: textured
(14–15 textures vs 0), 17,422 verts vs 10,028, 20 materials, same
35-node rig and same 12 animations (Idle/Run/Jump/MirrorStep_Attack/
ShardFan_Ranged/KeyTurn_Melee/SplitHeart_Power/Hurt/Victory/
Caged_Idle/Warn/Rescue) — drop-in compatible. Tradeoff: 4.5 MB vs
1.3 MB per GLB; bundle/GLB shrink remains backlog. Updated:
assets/authored/alice-b.glb + alice-mirror.glb (+ .gz.b64),
assets/models/operators/alice-b.glb, assets/models/enemies/
alice-mirror.glb, apps/game/public/models copies, ALICE_B_BIBLE.md,
alice-b-preview-dec21.png.
