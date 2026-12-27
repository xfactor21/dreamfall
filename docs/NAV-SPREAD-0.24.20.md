# DREAMFALL 0.24.20 — enemy spread, HUD radar + 3D arrow, big simple tasks, audio fixes

Chris Dec 26, 2026: spread enemies out / even feeling, fix audio or
other issues, task text bigger and simpler, corner HUD showing
immediate surroundings + direction of nearby enemies, graphical 3D
physics-based arrow pointing to the destination when a task requires
it. Web not deployed (stays 0.16.3). Dreamworld frozen. Not AAA —
Chris playtest is the verdict.

## Enemy redistribution (all 6 chapters)

65 of 175 placements (37%) moved outward from the route spine into
flank lanes, loop wings and bridge decks (13 deck spawns at exact
geometry.ts bridge heights); ≥2 moved in every one of the 25
sections. Counts per section/wave/type identical to 0.24.19
(snapshot-pinned in `redistribution.test.ts`) — difficulty unchanged,
pacing kept by retaining spine presence per wave. Flank share
(|x|≥18) 11% → 35%; mean |x| roughly doubled in Ch.2/3/5/6
(0% flank before). Bosses/set-pieces unmoved: Queen (0,-70), Hatter,
all 6 teapots, 12 Cheshires, tea party thinned at 5, Wonderland 59
canon items untouched. Interior sections (clocktower, castle) spread
only within their walls — honest limit. Mushroom-forest wave 1 is now
an east-flank intercept wave; cathedral ambushers hold the Elder
ground loop — both worth a playtest look for aggro timing.

## HUD: big simple task text

`gameplay/hudNav.ts` `simplifyTask()` (pure, tested): strips
monument/place prefixes, plain verbs (defeat→beat, shatter→break,
gather→get), "— 3 times"→"×3", caps ~42 chars. Tracker shows the
simple label at 21px (19 mobile, wraps, no ellipsis) with
progress + distance secondary; mission popup title 24px. Examples:
"Hit the bell on the beat ×3", "Shoot MOON → KEY → GRIN in order",
"Beat the Red Queen". Full label/hint unchanged underneath.
Weak point: tail-drop can lose a secondary instruction; the popup
hint still carries it.

## HUD: corner radar

Top-right SVG (132px desktop / 104px mobile), 40m range,
player-centred, facing-up (up = where you look; sign convention
unit-tested ahead/right/behind/left + agreement with bearingRad).
Red dots = nearby enemies, bigger pink = boss, gold diamond =
objective (rim-clamped + pulsing when beyond range), facing cone +
centre triangle. Campaign/practice only — BR/MP enemies aren't in
the local dummy list, so no false "all clear". Co-op guests don't
see each other on radar yet.

## 3D physics objective arrow

Hot-pink shaft + gold cone floating ahead/above the player, pointing
horizontally at the waypoint; gold pulsing ring + beam at the
destination. Spring-damper physics (pure `stepArrowPhysics`,
substepped): position lag/overshoot, shortest-wrap yaw spring,
bank-into-turns roll, hover bob, beat pulse; reduced-motion calms
it. Visible in campaign when >6m from target, hidden in
cinematic/finished/menu. Renders through walls deliberately (nav
aid) — may read x-ray in dense interiors; size/height need Chris's
eyes.

## Audio fixes (engine.ts, 8 new tests, 45/45)

- Crossfade pause-timer could silence ALL music on A→B→A flips
  within 2.7s (battle↔calm, menu↔game) while suppressing synth
  fallback. Fixed + stale play() generation guard.
- Scheduler burst on tab return (every missed 16th fired at once):
  resync clamp.
- stop()→start() left beat loop dead and tea/castle loops resuming
  outside their sections; visibility handler paused only one deck
  and could resume into a suspended context. All fixed.
- Menu Dreamworld 105s cap re-armed by every click/key (never
  rotated); failed-track paths could dead-end into silence;
  Wonderland voice busy-windows under-measured real files by
  0.2–1.4s (lines cut each other off) — now ffprobe-measured;
  sample refetch spam + loop node leaks fixed.
- App.tsx: music mode asserted on first gesture only (every click
  was clearing Wonderland adaptive music + forcing two crossfades).
- No track choices/gains changed. All referenced audio files exist
  (219 weapon-pack MP3s exact). Crossfade/ducking still unverified
  by ear — device listen owed.

## Playtest asks for Chris

1. Radar: readable at phone size? Enemy dots match where they are?
2. Arrow: size/height/bank feel — helpful or distracting/x-ray?
3. Task text: big/simple enough at a glance?
4. Enemy spread: wings feel alive, clear sections findable (radar
   helps), any spawn that feels unfair/stuck?
5. Music: battle↔calm flips, menu rotation, voice lines not cut.
