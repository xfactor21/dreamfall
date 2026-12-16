# DREAMFALL 0.12.0 — Mad Hatter v3 shipped

Chris approved v3 Dec 16. Skinny green/black Hatter + March Hare
(Dormouse in teapot) replaces the pink brute at the same loader
filename `enemies/mad-hatter-brute.glb`.

- Authored GLB: `assets/authored/mad-hatter-brute.glb` (Blender v3,
  join-by-material optimized 218 → 40 meshes via
  `tools/optimize-hatter-glb.py`; hat/hare meshes kept separate so
  the game can hide them). `tools/generate-assets.mjs` copies the
  authored file instead of regenerating it — Vercel builds keep it.
- 8 clips in GLB: hop, skip_maniacal, dance, backbend, tea_sip,
  riddle, hat_throw, summon_hare. Runtime: AnimationMixer crossfades
  in `bots/dummies.ts`, decisions in pure `bots/hatter.ts` (+ tests).
- Behavior: skip locomotion; nonsense pause every 4–7s (dance heal,
  backbend dodge window, tea-sip heal interrupted by hits, riddle);
  boomerang hat projectile (hatless = faster, +25% damage taken);
  March Hare summoned at 66% HP, pours tea shots on a timer;
  riddle confusion inverts controls 2s unless the player hits the
  Hatter (headshot = pocket-watch weak point, breaks riddle).
- 252 tests pass, typecheck + audit pass, Vite build pass.

Honest limits: riddle cancel is "hit the Hatter", not a separate
question-card target; Hare is part of the Hatter rig (no independent
HP/AI movement, teapot shots only); no unbirthday cake bomb,
time-slow cone, tea slicks, clean-cup teleport, or voice lines yet;
GLB is 2.1MB / 40.5k tris (heavier than procedural enemies);
rigid skinning may crease at joints. Playtest verdict owed.
