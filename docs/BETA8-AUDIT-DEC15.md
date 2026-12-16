# DREAMFALL 0.8.0-beta.8 — audit (Dec 15, 2026)

Chris playtest feedback build. 6 phases, audit between each.

## Done
- **P1 Mobile controls (Fortnite-style research):** left fixed joystick + d-pad
  removed. Large lower-left touchpad (42%×58%, ~10% opacity, dynamic origin,
  swipe/hold any direction incl. left/back, far push = sprint). Swipe
  anywhere else = camera (clamped, sensitivity 1.9). Big 104px fire button
  lower-right, jump/ADS face buttons, small reload/weapon/ability/dash/
  slide/wall/ramp/grenade. Hold 3s rearrange kept.
- **P2 HUD:** BR top-left only 👥 left / 🎯 kills / ♥ health / pause — no
  mission card, no FPS/clutter. Campaign: small auto-fade (4.5s) objective
  popup on new objective + top-center tracker pill (bearing, 0/3-style
  progress, distance). No full-screen mission card.
- **P3 Arenas 3→6:** Wonderland Court (castle centre indoor, 4 door gaps,
  corner turrets, throne + Alice cage inside, mushroom/tea-party/checkerboard
  outside), Dreamweaver Atelier (loom towers, thread curtain, echo rings),
  Nightmare Monolith (monolith door, shards). All 6 on Play page, each
  campaign chapter unlocks its arena. Screenshot-verified Play page shows 6.
- **P4 Campaign:** ~2-min levels kept (future 10–15 noted in plan).
  Watchtower/clocktower finale is clock-theme only in code; other finales
  distinct (void spire, burrow mushroom, wonderland castle). Ch.4 now leads
  INTO castle walls/turrets/doorway, Alice cage + Red Queen throne inside.
- **P5 Visual pass 1 (world):** rounded organic caps on all cover blocks,
  castle/loom/monolith landmarks, checkerboard court, tea sets.
- **P6 Visual pass 2 (operator/weapon):** collar torus, hip spheres, belt
  pouches, back glow spine; weapon barrel rings, cheek rest, finger grooves.
  Screenshots docs/screenshots/beta8-*.png (Electron/SwiftShader).

## QA
- Vitest 141/141 (12 files), typecheck clean, Vite build clean.
- Version 0.8.0 / BUILD_VERSION 0.8.0-beta.8, SW cache dreamfall-v4.

## Honest limits / playtest owed
- Procedural/stylized, NOT AAA. Phone touch feel unproven until Chris +
  daughter retest (touchpad/camera/fire). Ch.5/6 campaign still arena-trial/
  boss format in new arenas, not full linear levels. Exe unsigned, Linux
  cross-build (default Electron icon in exe shell). Wonderland arena still
  shares some Burrow hedge dressing outside castle.
