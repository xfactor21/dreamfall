# Alice / Card Knights / Shared Dreamworld Assets

## Alice in Wonderland FPS campaign (linear, COD-style)
**Ch. Wonderland — Down the Rabbit Hole** (bonus chapter, unlocks Wonderland arena = Mad Tea Party table redesigned as BR arena).
Sections A→B: Rabbit Hole drop → Hall of Doors (key hunt) → Mushroom Forest (grow/shrink gates) → Mad Tea Party (defend table) → Queen's Croquet Court finale (Queen of Hearts Eye boss, Card Knight waves).
3 enemy types: Cheshire Drone (teleport blink, grin tell), Mad Hatter Brute (teapot mortar), Card Knight Sentry (shield wall, suit ranks ♠♥♦♣). Story: leXy as Cheshire comms, EGO as White Rabbit tactics ("late, late").
GLBs: `assets/models/enemies/{cheshire-drone,mad-hatter-brute,queen-of-hearts-eye,card-knight-sentry}.glb`

## Card Knights limited skins (concept)
Limited operator set, suit-themed, FREE in beta / planned limited drop later (no pay-to-win):
- ♠ Ace of Spades Knight, ♥ Queen of Hearts Knight, ♦ Diamond Duelist, ♣ Club Warden, 🃏 Joker Wild (secret).
Starter GLB: `assets/models/operators/card-knight-limited.glb` (gold recolor, swap 1:1). Each: distinct helm crest, shield emblem, banner, weapon look (suit inlay), finisher card-flourish.

## Dreamworld reusable / shared assets
`assets/models/**` is the shared library for DREAMFALL + future Dreamworld scaffold/installable PWA: same GLB swap contract (origin feet, +Z forward, meters, same filename). Dreamworld Wraith GLB included. Future Dreamworld repo imports manifest.json paths; no code coupling. Installable: Vite PWA manifest + service worker in Dreamworld scaffold phase.
