# DREAMFALL 0.24.22 — Demo mode + Spunky Mila (Dec 27, 2026)

## Demo mode (autonomous player)
- Turn on before a level: PLAY menu **DEMO MODE** tile, or `?demo=1`.
- During a level: pause menu tile, **T** toggle/resume, **Y** speed 1x/2x/4x,
  **V** camera follow/cinematic, or the on-screen DEMO badge buttons (touch).
- Any real input (move/look/fire/jump/…) instantly takes over; T or RESUME
  hands control back to the pilot.
- Pilot (`gameplay/demoPilot.ts`, 8 tests): follows chapter route/waypoints to
  the current objective, boss-first/nearest-LOS targeting, aim/fire, kite +
  strafe, holds defend/charge/untie rings, collects pickups, shoots
  destroy/sequence objectives, rings bells only on the beat, grenades
  clusters, uses ability when surrounded, reloads, sprints/dashes long
  stretches, jumps ledges. Stuck (no goal progress 4s) escalates
  strafe+jump → backtrack to route → teleport-to-route last resort, logged.
- God mode while demo drives (campaign/co-op/BR/practice). MP arena health is
  server-authoritative, so demo there pilots but can still be killed.
- Demo runs pay nothing: no coins/stars/unlocks/relic; completion is marked
  as a demo run. HUD badge shows DEMO + speed + current action/objective.

## Spunky Mila (limited, beside Chris)
- Model authority: Chris's `SpunkyMila_build_v4_11_a0oh.zip` LOD0 (same rig +
  15 clips as v2, plus `MilaFace` plate; expressions are face-plate texture
  swaps — rest/blink/wink/giggling/laugh/happy_grin/surprised/determined/
  smug_smirk/tongue_out/sleepy, auto-blink). Head-surgery GLB not used
  (rougher stopgap). Skipping locomotion via `skip` clip.
- LOADOUT/STORE → LIMITED TIME, right after Chris, free, equip confirmation.
- God mode: no damage/death/stun/knockback/confusion; hits trigger giggle
  voice lines (01–05), tickle clip, giggling expression, "💗 That tickles!".
- Heart-X finger gun: 2-hit kills incl. bosses (kit rule overrides damage to
  half the target pool, multiplier-proof; raw weapon stats stay balanced).
- Exactly 3 autonomous plushies (pink X-eye cat, bear, black star) auto-toss
  at level start and on ability [X] Giggle Shockwave; they land, come alive,
  hunt, bonk for quarter-pool, decoy aggro, pop after 14s.
- Unlimited ammo + grenades. Voice lines 06–11 wired (ability/kill/victory).
- MP arena: health/damage server-authoritative — god/2-hit apply in
  campaign/co-op/BR/practice, not against server HP.

## Honest limits
- Not AAA. Demo pilot is route/objective-aware, not a human; weird geometry
  can still need the teleport recovery. Screenshot capture crashed in this
  headless environment (WebGL readback) — loadout verified via DOM, gameplay
  via unit tests; Chris playtest is the verdict.
- Binary assets (GLB/MP3/JPG) ship in EXE/APK/web builds; GitHub snapshot
  push carries `.glb.gz.b64` text forms, voice/face binaries ride local builds.
