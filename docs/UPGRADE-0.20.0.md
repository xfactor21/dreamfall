# DREAMFALL 0.20.0 — character + weapon redesign

Chris verdict on 0.19 visuals: every gun looked the same, characters were
the same body recoloured, supplied models were miniature. This build is
the redesign/sculpt pass.

## Roster (corrected)

- **Base/free = exactly the promo top 7**, in promo order: Mischief,
  Gearbound, Hex, xFactor, Wanderer, Rockfall, NeonKeys. (Ids kept:
  gremlin/clock/void/xfactor-stock/wanderer/mono/keytar.)
- **Unlockable (coins):** Dream Rookie, Dream Central Host, Starlight
  Singer, Wake Surfer, Burrow Scout, Nightmare Husk.
- **Limited:** Alice (Dark Mirror version after equipping her),
  Card Knight — Shadow Spade, Chris.
- **Removed (Xed by Chris):** Card Knight Heart/Crimson, Card Knight
  Gilded, EGO skin. Saves migrate: equipped/owned removed skins fall
  back to the avatar default; EGO equip becomes xFactor.

## Characters — new Blender bodies

`tools/blender-redesign-020.py` (headless Blender 4.2.9) sculpts a
distinct body per character — different height, bulk, proportions,
outfit and signature prop, not one body recoloured:

- Mischief 1.52m petite, pink/cyan twin-tails, oversized hoodie, spray
  can + sparks. Gearbound 2.04m brass gear-knight, chest/shoulder/knee
  gears, boiler. Hex 1.84m slim hooded assassin, scarf tails, dagger.
  xFactor 1.96m striped hoodie, XX stitched mask, crossbody, cargos.
  Wanderer 1.88m long coat, beard, goggles, crossed back axes.
  Rockfall 2.20m stone titan, slab helm, glowing X cracks, maul fists.
  NeonKeys 1.80m galaxy jacket, headphones, keytar held across body.
- Unlockables likewise distinct: rookie cap/backpack cell, host top
  hat/tailcoat/lantern/remote, singer gown/mic-stand, surfer board/
  wake tank, burrow mushroom cap/spore pods, nightmare horns/claws/
  spine fins. Chris: pink spikes, X tank, tattoo bands, jeans.
- Every body exports with Idle/Walk/Run/Jump/Hit/Death/Attack clips
  (joint-empty animation) and is wired as the authored body for menu
  hero + player (`AUTHORED_OPERATORS` = all 16). Procedural rig remains
  the load fallback and BR bot body.
- Alice/Dark Mirror keep their authored models, scaled up to 1.68m.

## Shadow Spade knight (supplied zip)

`CardKnight-2_spades_3D_2_owte.zip` implemented both ways:

- **Playable:** the Card Knight IS the Shadow Spade now (base/default,
  no Heart/Gilded versions), scaled 1.76m → **1.90m** to match the cast.
- **Enemy:** `card-knight-sentry` now uses the same supplied Spade model
  (Blade Slash attack clip, violet palette), scaled to 1.90m in game.
  Crimson Heart sentry is gone.

## Weapons — all 24 distinct, twice

- **GLB models** (menu/store): one Blender build per weapon matching its
  name — keytar keyboard, spray can, triple void needles, gear train,
  mushroom spore pod, open mirror ring with orbiting shards (nothing
  filled where you aim), remote zapper with antenna, twin axes, mic
  cannon, spade lance, etc. Authored GLBs win over the procedural
  generator (`emitAuthored` for weapons).
- **First-person viewmodels** (`weapons/viewmodel.ts`): generic receiver
  deleted; 24 per-weapon builders, open-centre sights only, muzzles at
  the real emitter, distinctness fingerprint test.

## Pipeline

Blender → `assets/authored/*.glb` → `node tools/generate-assets.mjs`
(syncs `apps/game/public/models`) → `tools/optimize-glb.sh` (meshopt)
on served copies. Contact sheets in
`~/workspace/your_files/dreamfall-redesign-020/`.

## Honest limits

- Stylised sculpted primitives, not promo-poster detail — silhouettes,
  proportions and props now read per character; fine surface detail
  (fabric, faces, texture painting) is the next art pass.
- BR bots still use the procedural rig (animated, palette-correct)
  rather than the new GLBs; menu/player/enemy-knight use authored.
- Not playtested on Chris's PC — loadout look, scale feel and Alice/
  knight heights are his verdict. Not pushed/deployed; web stays
  0.16.3, Alice-files GitHub tap still owed.
