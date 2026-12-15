# DREAMFALL — Known Issues (honest list)

**As of Dec 14, 2026, beta integration build** (`BETA-INTEGRATION-AUDIT.md`,
C1–C5 built Dec 14, 78/78 tests, `docs/C1-C5-AUDITS.md`). Nothing here is marketing copy: if it isn't listed as working in
the README, assume it doesn't work yet.

## Not in the game at all (by design / not yet)
- **No multiplayer.** No online play, matchmaking, accounts, cloud saves,
  or payments. `apps/server` is a placeholder and `packages/protocol` is
  wire-type seams for a future Colyseus authoritative server (Phase 4);
  hosting/cost is an open Chris decision. All opponents are offline.
- **No real-money store.** Store is FREE; wallet earn loop (campaign/waves/
  Dream Pass coins) is live, nothing is purchasable with real money.

## Visuals / audio — procedural, not authored assets
- **Procedural everything:** worlds, operators, weapons and props are
  generated geometry/materials in code (Three.js, WebGL2). No authored
  models, textures, or animation rigs; `assets/` is mostly placeholders.
  This is premium-stylized browser beta, not AAA/Halo fidelity — do not
  claim otherwise anywhere.
- **Audio is synthesized, not sampled:** WebAudio 120 BPM beat + SFX in
  code — no recorded stems/voice. Starts after a user gesture (PLAY).
- Screenshots in `docs/screenshots/` are headless SwiftShader renders —
  a real GPU will look smoother/brighter; they are not device captures.

## Performance / platform — unmeasured where it matters
- **Phone performance is unmeasured** on real devices. Quality scaler
  (pixel ratio + shadows by frame time) is live; expect variance.
- Bundle is code-split (three/react/game chunks).
- WebGL2 today; WebGPU/TSL renderer and Rapier physics are planned seams,
  not integrated. Physics/collision is the sim's own platform/block model.
- Gamepad support is code-complete but **untested on physical hardware**;
  touch gamepad layout/rearrange is untested by Chris on his phone.
- **Chris has not playtested** the beta (or v5) yet — feel, difficulty,
  par times and checkpoint placement are untuned by a human run *(C1 gate)*.

## Saves / robustness
- Save is local-only; export/import + corruption fallback are in pause
  settings. Clearing site data without an export wipes
  progress, unlocks and equips. Deep links (`?play=1&world=…`,
  `?campaign=1`) bypass arena gating for playtests only — exiting to the
  menu re-locks honestly; they are not a progression shortcut to ship.
- Campaign kill counter can re-count re-kills after death (P2, beta audit).
- Objective bearing glyph may render as a square in some fonts; comms
  lines rotate by objective index only (3 lines, 4 objectives) (P3).

## Repo / release state
- **Not pushed, not deployed.** No git remote / Vercel project is live for
  this repo yet; root `vercel.json` + `.gitignore` are repo-ready prep
  only. `apps/game/dist/` is generated output (gitignored) — the
  double-click play file is the separate inlined
  `../dreamfall-beta-play-local.zip`, also generated.
- Build version is in the menu footer; bug-report download + reduced
  flash/motion are in pause settings.

## Beta 0.3.0-beta.3 additions (Dec 14 evening)
- **Multiplayer is a private-room test**: client-reported movement with
  speed clamp; server shots not occluded by arena cover; server bots on
  the ground plane without arena collision. No public matchmaking,
  accounts or anti-cheat. Web deploy blocked (no git remote; connector
  inline-size limit) and the room server needs a persistent Node host
  for internet play — LAN works today. See
  `docs/MULTIPLAYER-PRIVATE-ROOM.md`.
- Campaign Ch.5–6 remain legacy trial/boss arenas, not linear missions.
- Enemy GLBs are mapped per type; in-game campaign enemies still render
  as operator shells (dedicated enemy meshes not yet swapped in).
- Hitscan + tracers (no simulated projectile travel).
- Touch camera fix + labels are code-complete, not yet device-verified
  on Chris's phone. Bloom is quality-scaler gated (off on low tier).
