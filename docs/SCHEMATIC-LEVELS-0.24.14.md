# DREAMFALL 0.24.14 — Schematic levels (Chris's design sheets → game)

Source: two sheets Chris uploaded Dec 25, 2026 — isometric
campaign/BR schematic + top-down editor blockouts (SEC-1..SEC-4,
bounds −21..21 × −72..72, 8-minute pace, tasks, unlockable, boss
per chapter). Canon lives in code now:
`apps/game/src/worlds/linear/schematic.ts` (overlay + relic
effects), attached to every level in `levels.ts`, validated by
`validateLinearLevel`, pinned by `schematic.test.ts`, signposted
in-world by `map.ts` (`schematic-landmark-SEC-n`), shown on the
campaign cards/detail in `App.tsx`.

**Headline:** the shipped game already implemented most sheet
verbs (bell strikes, glyph sequence, covert lake + de-rez climb,
spiral trunk + geysers, drawbridge winch, shuttle ride, gravity
columns). 0.24.14 aligns the missing layer: **par 480s (8:00) on
all six chapters** (level + section pars + campaign.json stars),
the **SEC-1..4 flow/tasks/landmarks/boss/unlockable** as data +
menu + in-world signs, and **unlockables as real permanent
movement relics** granted on chapter completion (`save.relics`,
derived from completed chapters so old saves migrate).

## Per chapter: sheet → game

### Ch.1 Gearheart Run (Clockwork Tower) — boss Tower Warden, unlock Clockwork Grapple
- SEC-1 Gear Yard → `gear-yard` (3 waves, portcullis winds open;
  Brass Lancers & Gear Rushers). ✔ real
- SEC-2 Clocktower Lift → monument phase `gear-lift-climb`
  (gear lift ride). ✔ real
- SEC-3 Pendulum Bridge → same phase (pendulum bridge crossing
  is the second half of that ride). ✔ real, one director phase
- SEC-4 Bell Chamber → phase `bell-chamber` (strike Great Bell
  3× on the beat). ✔ real; the Tower Warden duel is the next
  director section (`warden-stairs`) — sheet task 3/4 compress
  bell + Warden + Gearheart Key into SEC-4, game plays them in
  sequence. Bell does not literally stun the Warden (no stun
  system); hint now says the strikes rattle him.
- **Conflict resolved:** sheet bounds −21..21×−72..72 vs Chris's
  authored Ch.1 district (bounds −92..68×−106..68, 5 director
  sections incl. Crooked Gearworks + Clocktower Defense).
  Authored placement wins, untouched. SEC overlay maps onto it.

### Ch.2 Codefall Run (Neon Void) — boss Null Brute, unlock Glitch Dash
- SEC-1 Glyph Causeway → `glyph-causeway` sequence Low→Mid→High ✔
- SEC-2 Codefall Lake → monument phase `code-lake` ✔
- SEC-3 De-Rez Waterfall Climb → phase `waterfall-climb`
  (flickering de-rez platforms, Matrix Waterfall of Code) ✔
- SEC-4 Summit Spire → `spire-overload`; Null Brute duel is
  `null-gate` immediately before it (sheet task 4 compresses
  overload + Brute; game orders Brute → overload). Null Gate
  landmark signposted at SEC-4.
- **Shard conflict resolved:** sheet 1 task says collect **5**,
  sheet 2 task says **3** with **7** Signal Shards on the map.
  Picked: **need 5, 7 placed** (sheet-1 need, sheet-2 count,
  2 spare = existing anti-soft-lock rule). Pinned in tests.

### Ch.3 Rootway (Burrow Floor) — boss Mother Guardian, unlock Spore Glide
- SEC-1 Fern Hollow → `fern-hollow` harvest 4 Spore-Light ✔
- SEC-2 Hollow Elder → phase `canopy-crossing` (spiral root
  ramp inside the Hollow Elder; root-cathedral clear precedes) ✔
- SEC-3 Canopy Bridges → phase `heart-spore` (defend Heart-Spore
  from Root Ambusher Husks after crossing branch bridges;
  spore geyser launch pads are the fast lane up) ✔
- SEC-4 Mother Grove → `mother-guardian`; Resonance Roots wake
  (`resonance-roots`) is the approach section before her ✔

### Ch.4 Down the Rabbit Hole (Wonderland) — boss Red Queen, unlock Cheshire Blink
- SEC-1 Hall of Doors → `hall-of-doors`; objective text now
  reads "Solve the door riddle — clear the checkerboard hall"
  (checkerboard door nodes). The riddle is wave-clear gated,
  not a logic puzzle — honest limit.
- SEC-2 Mushroom Forest → `mushroom-forest` (west wing, teacup
  cover, Tea River flank) ✔
- SEC-3 Mad Tea Party → `mad-tea-party` defend; drawbridge
  winch/moat is the first phase of SEC-4's castle monument —
  sheet puts winch in SEC-3 task list, game plays it at the
  castle threshold. Documented, not moved (authored v4
  placement: 59 items, west wing bounds minX −32 win over
  sheet bounds).
- SEC-4 Red Queen Castle → `red-queen-castle` monument
  (drawbridge → courtyard → phased Red Queen + Alice's Cage) ✔

### Ch.5 Loom of Echoes (Dreamweaver Atelier) — boss Spool Golem, unlock Echo Thread-Hook
- SEC-1 Atelier Gardens → `atelier-gardens` silence Echo
  Statues (destroy targets) ✔ (more statues block the heart
  deck in the monument finale phase)
- SEC-2 Thread Bridges → phase `weave-crossing` (Anchor Shards) ✔
- SEC-3 Shuttle Rail → phase `shuttle-ride` (warp curtain) ✔
- SEC-4 Loom-Heart → `loom-heart` defend re-spin; Spool Golem
  fights in Echo Gallery + heart defense wave ✔

### Ch.6 Black Door (Nightmare Monolith) — boss Monolith Warden, unlock Gravity Boots
- SEC-1 Shattered Approach → `shattered-approach` shatter 3
  Seam Crystals (sequence Low→Mid→High) ✔
- SEC-2 Gravity Climb → phase `shard-climb` (gravity-pulse
  columns/shards up the monolith face; seal crystals at summit) ✔
- SEC-3 Broken Ring → `broken-ring` (shard bats & acolytes,
  Husk Brute) ✔
- SEC-4 The Black Door → `monolith-warden` phased boss;
  "untie the door seams" is the objective text + seam-crystal
  verbs in SEC-1/summit. No separate untie interaction — limit.

## Unlockables (real effects, v1)
Granted permanently on chapter completion, shown on campaign
detail + completion overlay, applied to the local player after
each sim step (`applyRelicMovement`, unit-tested; MP authority
untouched):
- Clockwork Grapple — air-dash pulls upward (lift 2.8).
- Glitch Dash — dash cooldown 1500→900ms.
- Spore Glide — hold jump while falling: fall capped −2.2.
- Cheshire Blink — dash speed 16→20.5 (farther blink-dash).
- Echo Thread-Hook — air-dash lift + forward pull to 18.
- Gravity Boots — jump velocity 8.6→9.9.
Honest limit: these are movement modifiers, **not** targeted
grapple/hook/teleport tools with aiming, anchors or FX. That is
the next pass if Chris wants the full verbs.

## Honest limits / not changed
- Director sectioning still differs from SEC-1..4 where authored
  content exists (Ch.1 five sections; monuments fold two SECs
  into phases). The overlay maps, it does not re-section.
- Landmarks: most already existed as geometry; 0.24.14 adds
  glowing SEC signposts naming section + landmarks. No new
  bespoke landmark meshes (e.g. no literal "Werdalrien Stairs"
  build — name signposted at the lift/bridge stretch).
- Par 480s is a target/stars threshold, not a timer fail state.
- BR arenas unchanged (sheets' BR side = existing arena redesigns).
- Pre-existing test failure left visible: Cheshire placements
  12 expected vs 11 actual (linear.test.ts) — untouched.

## Are maps this cool/complex within reach? Editor vs Ego builds
Yes — evidence is this codebase: every sheet verb above already
runs (moving lifts/bridges/platforms, covert water, sequence/
destroy targets, phased bosses, gravity volumes) on a pure,
tested director + data-driven levels. The gap to the sheets'
*look* is art density (isometric sheet = concept art; in-game is
procedural + GLB kit), not systems.
Editor: Chris's blockout editor is good enough for **placement**
(Ch.1/Ch.4 authored districts shipped from its exports, exact
JSON beside levels.ts) and section/task authoring could ride the
same JSON. It is not yet a full level builder: gates, phases,
enemy waves, boss scripting, moving-platform timing and
validation live in code (levels.ts/director.ts/map.ts), and the
editor bounds metadata already drifted from its own items twice.
Best split: Chris blockouts/placement in editor → Ego wires
verbs/phases/balance + validation. Closing the gap = editor
exporting sections/phases/placements in the levels.ts schema
with the validator running on import.
