# Phase 1 — feel/visuals arena (built Dec 14, 2026, awaiting Chris playtest)

**Honest label:** stylized greybox + visual pass, target dummies — NOT AAA,
NOT the v5 Arena Slayer bots, no multiplayer/accounts/payments. Nothing
deployed or pushed. v5 demo untouched and still the reference.

Run locally: `pnpm dev` (or serve `apps/game/dist` after `pnpm build`).
Deep link straight into the arena: `?play=1&world=clock`
(worlds: `clock` | `void` | `burrow`). Screenshots: `docs/screenshots/`
(`phase1-menu.png`, `phase1-arena.png`, `phase1-void.png`, headless
SwiftShader — real GPU will look smoother/brighter).

## What's built

**Arena — Clockwork Tower rebuilt as the Phase 1 arena**
- Layered layout from one contract (`PHASE1_PLATFORMS` in
  `packages/content`): central plaza (top 0.8) + clock tower, elevated ring
  bridges (top 4.8, run-under-able), 4 corner towers (top 6.2, canopies,
  banners, gears), 4 cardinal staircases, hop-steps. Sim collision and
  visuals read the same data — what you see is what you can stand on.
- Central clock tower: tiered housing, 4 clock faces with live hands
  (minute hand = one rev per 2 s bar at 120 BPM), spire + floating ✕ shard,
  flanking great gears, corner pipes, glowing windows, steam vents.
- Dressing: gradient sky + pink horizon glow, stars, ringed planet, fog,
  panelled perimeter wall with neon crown + gate pillars, distant dream-city
  silhouettes, floating/leaning gears, dressed v5 cover blocks, crates,
  boiler barrels, dream crystals, lamp posts, jump pads with beams/halo
  rings (pads now launch in sim). Procedural canvas textures (riveted
  plate, clock face, ✕ banners) — zero external assets.
- Lighting: ACES tone mapping, hemisphere + shadow-casting sun (2048 PCF
  soft), pink centre point light + cyan/violet accents, emissive trim in
  pink/violet/cyan + brass. Other worlds keep v5 layouts under the same
  sky/lighting/prop pass until Phase 2.
- Menu now sits over a live orbit of the arena with the equipped operator
  on a turntable.

**Movement feel (deterministic sim, `MOVE` tuning table in packages/sim)**
- Velocity capsule: walk 6.2 / sprint 9.1 / ADS 3.6 m/s, ground+air accel,
  friction, gravity, jump with coyote time + input buffer, slide (from
  speed, steerable, slide-jump keeps momentum), dash impulse (16 m/s,
  1.5 s cooldown, air-dash lift), step-up 0.85, AABB block/platform
  collision, jump pads, arena clamp.
- Camera: head-bob, landing dip, strafe roll, slide eye-drop + tilt,
  FOV kick (sprint +6, dash +9, slide +4, ADS zoom, Lance scope 44°).

**Weapons + feedback**
- 4 procedural viewmodels (Pulse Rifle / Scattergun / Keytar Blaster with
  piano keys / Monolith Lance with prongs + shard), operator-accent power
  cell, bob/sway/recoil spring/ADS centre/sprint tilt/reload dip, muzzle
  flash sprite + light, camera recoil kick.
- Hitscan with per-weapon rate/spread/pellets from v5 content, ammo +
  reload (infinite reserve for now), tracer pool, impact sparks,
  hitmarker (gold on Resonance beat, pink + bigger on kill, ✕ on headshot
  ×2), Resonance damage multiplier live.
- Target dummies (6 on clock): patrol-strafe, face player, health bars,
  hit flash, fall + respawn, telegraphed gentle return fire so
  shield/health/damage-direction HUD is real. Shield regen after 4 s.
  Death respawns at spawn. **These are dummies, not v5 bots.**

**HUD + input (all devices live at all times, prompts re-label)**
- Crosshair with speed spread, shield/HP bars, dash-ready + move state,
  weapon slots 1–4 + ammo, kills/deaths, 120 BPM Resonance indicator,
  hurt-direction arc, click-to-play (pointer lock) prompt, per-device
  prompt bar. Keyboard/mouse: WASD, Shift sprint, Alt dash, Ctrl/C slide,
  Space jump, LMB/RMB fire/ADS, 1–4 weapons, R reload. Gamepad: sticks,
  RT/LT, A jump, B slide, LB dash, RB weapon, L3 sprint (menus keep
  A select / B back / LB·RB tabs). Touch: floating stick (push far =
  sprint), drag look, FIRE/ADS/JUMP/DASH/SLIDE/WEAPON/WEAVE/ABILITY/RELOAD.

## Known limits (by design, this pass)
- No audio yet (Howler/Tone 120 BPM is next feel item), no abilities/
  grenade/melee/dreamweave implementation (buttons reserved), no waves/
  campaign gameplay (menu routes into the arena), dummies don't navigate
  or use cover, no aim assist, no remapping, no quality scaler (pixel
  ratio capped 1.75), bundle 821 kB / 230 kB gzip (Three+React, code-split
  later), client steps sim at 60 Hz (server authority 30 Hz is Phase 4),
  railings are visual only (you can fall off bridges — intended).
- Perf not yet measured on a real phone; headless screenshots only.

## Playtest questions for Chris (answer in any order, gut reactions fine)
1. First 10 seconds: does spawn → sprint → stairs/bridge read clearly, or
   do you get lost/stuck on geometry anywhere? Where exactly?
2. Sprint/dash/slide/jump: which feels best, which feels wrong? Is Alt-dash
   reachable, or should dash move (double-tap W / Shift-tap / mouse side
   button)? Is Ctrl-slide OK or do you want C only / toggle?
3. Gun feel per weapon (1–4): recoil, muzzle flash, tracer, hitmarker —
   too much, too little? Does the Keytar read as a keytar? Lance ADS zoom OK?
4. Resonance: can you feel/see the on-beat window (gold hitmarker, BPM
   indicator), or is it invisible without audio? Should the beat pulse be
   bigger / on the crosshair?
5. Arena: bridges + corner towers fun to fight from? Too open / too
   cluttered? Clock tower centrepiece — keep, bigger, or move it?
   Palette: pink/violet/cyan + brass balance right, or too dark anywhere?
6. Dummies: return-fire damage fair or annoying? Health (120) too tanky
   for the Pulse Rifle?
7. Input: try switching keyboard → controller → touch mid-match — prompts
   re-label correctly? Gamepad look speed / deadzone OK? Touch buttons
   big enough, stick sprint threshold OK?
8. Performance + device: what did you play on, any stutter/heat? Menu
   orbit backdrop — keep, or back to static?
9. Priority next: audio/beat, real bots + waves, abilities/dreamweave,
   second arena rebuild, or more movement tech (wall-run, mantle, double
   jump)?
