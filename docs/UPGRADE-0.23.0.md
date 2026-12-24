# DREAMFALL 0.23.0 — Chris Wonderland placement + asset pack 0.1.3 (Dec 24)

Chris exported his Wonderland blockout (`ch4-wonderland-placement.json`)
and said "lets give this a little try", then uploaded
`Wondeland_3D_Assets-.1.3` — "Put these beautiful little assets in
there". One combined playtest build.

## His placement, implemented
- Start offset east (6,62), Hall of Doors shifted south/east, door
  gate waypoint (12,40), checkpoint (6,56).
- NEW west wing (bounds minX -32): Mushroom Forest moved west,
  checkpoint (-20,56), medium teapot (-25,42), two still-guard Card
  Knights (-28,36)/(-22,36), random-grenade-mod secret cache
  (-26,32, one-time ammo cache + arch), destructible mushrooms at
  his coords, deck waypoint (-22,24).
- Tea Party pulled north: table (7,7),
  tea-river covert strip, Hatter (7,5), GIANT teapot (-2,-3,
  tier-3 body / 420 HP), checkpoint (0,21).
- His barriers are real walls with energy gates at the route gaps:
  hall divider z36 (west passage), z6 west barrier (east passage),
  castle-road z-20 (centre gap). Castle/cage/Queen unchanged.
- Route = his exported route. A few spawns nudged metres to clear
  generic cover solids (spawn-in-solid audit).

## Asset pack 0.1.3 integrated (LOD1, textures capped 1024 JPEG)
- Teapot (738->455 KB) replaces enemy GLB; idle/charge clips wired,
  feet offset corrected, tier scales unchanged.
- Mushroom (282->192 KB) replaces procedural destructible stem/cap;
  fall pivot, weak-band collider, 70 HP solid preserved.
- Castle (1.57 MB->970 KB) at (0,-56) replaces procedural
  walls/turrets/hall wall; moat/drawbridge/hedges/cards + all
  solids/gate logic preserved; procedural returns on load failure.
- Cage (437->265 KB) replaces procedural cage in queenHazards;
  sway + open clips, lift/notch/Alice logic preserved.

- Hall of Doors gate (pack 0.1.4, 546->309 KB) at Chris placement
  (12,40): wall + gate solids until hall clears, idle/open clips.
- Tea Party set (pack 0.1.5, 745->498 KB) at Chris table (7,7),
  rotated east-west: table/chairs/hats/4 cover cups replace the
  procedural tea set, idle clip plays, cup cover solids sit at the
  model cup positions. Model river/defend-ring hidden — Chris west
  tea-river covert strip + wave-clear objective stay authoritative.
  NOTE: pack 0.1.4 zip was the Hall gate, not a drawbridge;
  drawbridge/moat/winch remain the existing procedural logic.

## Verification
Typecheck clean; linear/missions/assets/enemies suites pass incl.
spawn/traversability/containment audits on the new bounds;
449/449 tests, AUDIT PASS; validate-assets clean except pre-existing gremlin accessor issue. Chris playtest is the verdict on
west-wing flow, giant teapot read, castle/cage alignment.
Version 0.23.0, Android 230, SW dreamfall-v10. Web not deployed.

## Adaptive Wonderland music + voices + menu rotation (Dec 24)
- Chris tracks loudnorm -16 LUFS -> public/music/wonderland-battle-1/2
  (energetic), wonderland-calm-1/2 (slow), menu-dreamworld.mp3.
- LEVEL_MUSIC registry + dual-deck 2.5s crossfade in audio engine;
  adaptiveMusicState: battle when BR/boss/live enemies <30m, calm when
  alone/puzzling after 6s quiet (hysteresis). Game drives it 2x/sec in
  Ch.4 + Wonderland BR (battle whole match). Future levels: add tracks
  + one LEVEL_MUSIC entry.
- Menu rotation: DREAMFALL theme <-> Dreamworld song alternating on
  menu returns; Dreamworld capped 105s then fades back to theme.
- Wonderland voices public/voice/wonderland/: Alice help/thanks,
  Hatter tea/riddle, Cheshire grin/vanish, Card Knight halt/paint,
  triggered on section enter/complete/ambush/reinforcements, cooldown
  + ducking. Female boss voice is the RED QUEEN, never leXy.
- Synth SFX: teapot whistle, mushroom bounce, cup clink, card flutter,
  cage rattle, door creak at section beats.
- Menu fits screen width: shell/panel/topbar capped 100dvw, grids
  shrink, verified scrollWidth==390 at 390px viewport.
- 454/454 tests, AUDIT PASS, typecheck clean. EXE built (portable).
- Audio standard: bouncy pitch-variant SFX (never-repeat picker),
  mushroom tree-fall (creak/whoosh/thud/cap boing), bridge-lowering
  (chain ratchet/wood groan/thunk/splash), bounce + tea splash,
  per-weapon-family reload foley, distinct grenade throw/boom flavour
  for all 9 grenades, character catchphrase slots (ability/kill/
  victory/hurt, synth motif + intended lines, recorded drop-in later).
