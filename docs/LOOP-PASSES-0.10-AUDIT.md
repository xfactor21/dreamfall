# DREAMFALL 0.10.0 — loop passes audit (Dec 16, 2026)

Chris authorized: animation+models, lighting/post, sound, performance —
each audit + loop until premium pass, then push/deploy/exe.

## Pass verdicts
1. **Animation/models** — 18-bone skeleton, SkinnedMesh rigid weights,
   idle/walk/run/aim/fire/hit/crouch/death clips, enemy joint overlay,
   GLB census pipeline, 5 Sculta props. Detail: ANIMATION-MODELS-0.10.md.
   Premium bar for this stack: PASS. AAA bar: NOT YET (no sculpt,
   smooth weights, mocap, IK, ragdoll; enemies unskinned GLBs).
2. **Lighting/post** — tiered GTAO/FXAA/SMAA/CA/grain, chapter grades,
   dynamic exposure, shadow tiers. PASS with visual verification owed
   (constants conservative; Chris playtest/screenshots decide).
3. **Sound** — spatial pan/attenuation, chapter reverb/ambience/motifs,
   layered weapons, footsteps wired, ducking, boss stingers. PASS,
   hearing check owed. No HRTF.
4. **Performance** — static batching arenas + linear (wired), measured
   headless worst-case incl. shadow: arenas total 155–330 (was 603–1233),
   linear 196–311 (was 502–726), triangles identical. Budget tests lock
   it in. PASS (clock arena 330 total is the remaining hot spot).

## Verification
- Typecheck clean, 203/203 tests, tools/audit.mjs PASS, Vite build PASS,
  bundle contains 0.10.0, Sculta GLBs in dist.
- Honest: not AAA. Next jumps: authored sculpted/skinned models with
  smooth weights + mocap-style clips, navmesh, cutscenes, texture maps.
- Chris/daughter playtest is the verdict; defects not "fixed" until retest.
