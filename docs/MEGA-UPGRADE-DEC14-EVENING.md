# DREAMFALL Mega Upgrade — Chris playtest feedback Dec 14, 17:29 CST

Chris's verdict on the mega build: menu assets still not visible enough,
campaign still reads as circled arena maps (Ch.2/Ch.3 missing their arena
look), missions need a unique ongoing storyline (save Alice from the Red
Queen in Wonderland), no stairs / hard tasks, walking through walls and
objects (player + enemies/bots), needs a huge design overhaul on par with
Dreamworld, terrain hills/rivers for elevation + covert attacks,
environmental actions (hide by an item, shoot a mushroom stem so it falls
on an enemy), touch camera didn't work, controls unknown (detailed map in
pause + label under every button).

## Phase set A — gameplay / story / usability (audit + screenshots after)
- **A1 Menu**: 3D preview ON every operator/weapon card (shared-renderer
  thumbnails, no WebGL-context flood), selecting/hovering brings a large
  animated rotating preview stage (drag to orbit), two-column no-scroll
  menu, campaign route diagrams, full controls map (menu + pause),
  label under every touch button.
- **A2 True linear maps**: Ch.1–3 rebuilt as ~135 m winding A→B routes
  (S-curve divider walls with offset gates, section spacing ~26 m),
  themed to match their arenas (Clock brass/gears, Void code/monoliths,
  Burrow mushrooms/roots), stairs + ramps to elevated platforms in every
  chapter, terrain hills, a river crossing per chapter (wade covert or
  bridge). Ch.4 = Wonderland linear (below). BR stays arena, same themes.
- **A3 Story missions**: ongoing Alice thread — Ch.1 steal the Gearheart
  Key, Ch.2 Alice's voice in the Codefall signal, Ch.3 Mother Mushroom
  spores reveal the Rabbit Hole, **Ch.4 Wonderland: rescue Alice from the
  Red Queen** (Hall of Doors → Mushroom Forest → Mad Tea Party → Queen's
  Croquet Court finale, free the cage). Unique objective mix per chapter
  (reach/traversal, resonant, collect, defend, charge, ambush, finale),
  leXy/EGO comms beats on every section enter/complete.
- **A4 Collision/physics + environmental actions**: one shared solid-box
  physics core (`worlds/physics.ts`) — player, campaign enemies and BR
  bots all resolve against walls/props/terrain (no more through-wall),
  line-of-sight checks for enemy fire, destructible mushroom/tree/gear
  pillars (shoot the stem, cap falls, AoE damage), cover/hide prompt +
  real damage reduction when tucked behind cover, river covert bonus.
- **A5 Touch + controls**: fix touch camera (device detection on any
  touch, canvas drag-look fallback, HUD layers no longer eat look drags,
  multi-touch stick+look+fire), controls map in pause + menu, labels
  under stick/D-pad too. Audit A + screenshots.

## Phase set B — graphics + physics only (final audit after)
- **B1 Light/sky**: gradient sky dome + stars + ringed planet + drifting
  clouds, tuned fog, hemisphere/sun/fill rig, ACES, soft shadows,
  tiered bloom post (half-res, quality-scaler gated, direct-render
  fallback).
- **B2 Materials/terrain/water**: canvas-textured themed surfaces
  (riveted plate, code glyphs, moss/root, checkerboard), displaced
  terrain mesh with vertex colour, animated river water.
- **B3 Characters/weapons/enemies**: rim/glow accents, animated preview
  poses, muzzle flash + light, telegraphs, hit bursts.
- **B4 Particles/props**: ambient motes/fireflies/code rain, impact
  particle pool, denser instanced prop scatter, lanterns.
- **B5 Physics feel + performance**: slope speed, landing, destructible
  fall physics + debris, tracer travel, quality scaler (pixel ratio /
  shadows / bloom), final audit, screenshots, repackage play+source
  zips, rebuild portable Electron exe (unsigned).

Honest limits stay: procedural art (GLB swap contract unchanged), offline
bots only — no multiplayer, not AAA, phone perf unmeasured on device.
pnpm minimumReleaseAge policy untouched; no new dependencies.

## Addendum — private-room multiplayer (added Dec 14 17:41 CST)
Integrated without breaking A/B: zero-dependency Node room server
(`apps/server`, http+WS one port), pure tested room logic (bot fill,
server health/kills/respawn, shot resolution, token rejoin), client
lobby in PLAY (create/join by 6-letter code, server address, player
list), remote avatars + scoreboard/kill feed in-game, exe + website
share the protocol. Two-client smoke PASS. Deploy: Vercel web blocked
(no git remote + connector inline-size limit); room server needs a
persistent Node host for internet, LAN works today. Full steps:
`docs/MULTIPLAYER-PRIVATE-ROOM.md`.
