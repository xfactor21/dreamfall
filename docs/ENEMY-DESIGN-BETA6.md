# DREAMFALL — Enemy Design Bible (Beta 6 sculpt overhaul)

Chris's brief: *"design what each enemy is / supposed to look like, then create
the best possible — they shouldn't all look the same, flying enemies different,
not floating stock. Everything less blocky, more rounded / sculpted / real, not
Roblox/Minecraft, as realistic as possible."*

Honest ceiling: this is still **procedural geometry** (lathe / tube / capsule /
ellipsoid / torus / cloth / displaced rock, smooth normals, PBR + emissive,
baked vertex AO). There is no hand sculpt, no texture painting, no rig/skin.
What changed in Beta 6 is that every enemy now has its **own body plan** — no
shared humanoid template — and the runtime actually spawns these meshes
(distinct procedural fallback immediately, GLB swapped in async) instead of
operator shells. Flying/hovering enemies bob, bank, flap wings / spin rotors /
orbit parts at runtime; their ground position, hitbox and health bar are
per-archetype.

Silhouette rule: you should be able to name the enemy from its black shape
alone at 20 m. Materials rule: one hero material + one trim + one emissive
tell per enemy; the emissive is the weak-point / telegraph read.

## Campaign roster (12 types, 3 per chapter) + 2 shared extras

### Ch.1 — Clockwork Tower (brass, steam, gears)

| Campaign name | GLB id | Role / motion | What it IS |
|---|---|---|---|
| Gear Rusher | `tick-drone` | rusher · **FLY** | A clockwork beetle-drone: domed riveted shell, one huge lens eye, mandibles, four rotor pods on curved brass arms, tucked dangling legs, a gear ring spinning behind it. It doesn't walk at you — it *dives* at you. |
| Brass Lancer | `cog-sentry` | rifleman · ground | A tripod sentry turret: three digitigrade brass legs under a narrow lathed torso, a gear shield on one side and an over-long lance-cannon on the other, boiler + steam pipe on its back, slit-visor helm. Tall, thin, mechanical — never a person in a suit. |
| Tower Warden | `pendulum-brute` | brute · ground | A knuckle-walking clockwork ape: enormous round belly/chest, head sunk between shoulder boulders, forearms longer than its legs, one fist is a swinging pendulum bob on a chain, back gear. Slow because it is *heavy*. |

Materials: brushed brass trim (metallic, low roughness), dark iron body,
cyan/pink emissive cores, red eye tell.

### Ch.2 — Neon Void (living code, obsidian, glyphs)

| Campaign name | GLB id | Role / motion | What it IS |
|---|---|---|---|
| Glyph Stalker | `echo-wraith` | rusher · **HOVER** | A legless cloak-wraith: bell-shaped lathed cloak dissolving into tendrils, void-black hood with a single eye-slit, very long thin arms ending in claws, orbiting code-glyph shards. It glides sideways; there are no feet to read. |
| Code Sniper | `void-eye` | sniper · **FLY (high)** | A disembodied eyeball drone: glossy sclera, pink iris/pupil, heavy eyelid shells + lashes, orbit rings, and a long sniper barrel slung under the eye. The telegraph is the pupil dilating — one eye, one shot. |
| Null Brute | `code-stalker` | brute · ground (quadruped) | A deletion-beast on all fours: long horizontal body, low jawed head, spine shards, bladed tail, back tanks. A walking hole in the code; the only true quadruped in the game. |

Materials: obsidian/glass body (clearcoat), violet cloth, cyan + pink glyph
emissive, red eye tell.

### Ch.3 — Burrow Floor (mushroom, root, spore)

| Campaign name | GLB id | Role / motion | What it IS |
|---|---|---|---|
| Spore Runner | `firefly-wisp` | rusher · **FLY** | A giant firefly: segmented abdomen with a glowing tail lantern, compound eyes, antennae with light tips, six tucked legs and **four translucent wings that actually flap**. Zigzag flight, spore puffs. |
| Root Ambusher | `spore-husk` | ambusher · ground | A mushroom golem: squat lathed stem body under a huge spotted cap dome, face in shadow under the gills, stubby arms, root feet, glowing spore sacs on its back. Sits still under arches and looks like scenery — until it stands up. |
| Mother Guardian | `thorn-brute` | brute · ground | A tree ent: tapered trunk torso with bark ridges, branch arms with twig fingers, root legs, antler branches, canopy blobs, a glowing heart-seed in its chest. The grove's bodyguard, not a big man. |

Materials: matte bark/stem (high roughness, sheen), green cap, bone teeth/
gills, green/gold spore emissive.

### Ch.4 — Wonderland (cards, hearts, tea)

| Campaign name | GLB id | Role / motion | What it IS |
|---|---|---|---|
| Card Knight | `card-knight-sentry` | rifleman · ground | A living playing card in armour: flat rounded card slab for a torso (flat is the point — it *is* a card), suit pips, round pauldrons, crested helm, card shield, lance with pennant, thin capsule limbs. |
| Cheshire Drone | `cheshire-drone` | rusher · **FLY** | A floating Cheshire head: round striped cat head, ears, huge grin of teeth that arrives before the body does, detached paws orbiting it, curled striped tail. No torso at all. |
| The Red Queen | `queen-of-hearts-eye` | brute/boss · **HOVER** | A crowned heart: glossy heart body with a single furious eye, gold crown, orbiting playing cards, gown-cloak tendrils below, sceptre arms. She doesn't walk — she *presides*, hovering over the court. |

Materials: porcelain card (clearcoat), crimson heart (clearcoat + emissive),
gold trim, pink/red emissive.

### Shared extras (practice / legacy waves / future chapters)

| GLB id | Motion | What it IS |
|---|---|---|
| `mad-hatter-brute` | ground | Teapot-belly brute in a giant top hat: round belly, coat tails, bowtie, a teapot mortar on one shoulder, teacup in hand. Comic bulk, distinct from every other brute (ape / beast / ent / hatter). |
| `dreamworld-wraith` | **HOVER** | Tall reaper-wraith: white X-eyed mask under a hood, long bell cloak + tendrils, one long arm carrying a glowing lantern, orbit shards. Taller and stiller than the Echo Wraith; mask + lantern are the tell. |

## Runtime contract (bots/dummies.ts + assets/fallback.ts)

- `DummySpawn.enemyId` (from `worlds/linear/enemies.ts` `assetId`) selects the
  mesh. Legacy/practice spawns without one are mapped from their old operator
  shell to a themed enemy — **Dummies never wear operator skins any more**.
  BR bots stay operator avatars on purpose (they are player-avatar bots).
- Spawn is instant with the distinct procedural fallback mesh; the GLB
  (`models/enemies/<id>.glb`, canonical + Wonderland extras) swaps in async
  when it loads. Offline / single-file builds keep the fallback — still
  distinct per enemy, never a stock floater.
- Motion kinds: `ground` (walk bob/lean), `hover` (low bob + bank, cloak
  tendrils), `fly` (higher hover, stronger bob/bank, wing flap / rotor spin /
  orbit parts animated by node name: `wing-*`, `rotor-*`, `orbit-*`, `paw-*`).
  Visual hover is a subgroup offset — the bot's ground position, physics and
  leash are unchanged. Flyers skip ground-solid collision (they pass over
  cover); hoverers still collide.
- Per-archetype hit capsule, health-bar height and telegraph/muzzle point
  (`enemyVisualSpec` in fallback.ts), so a firefly is not shot at human
  chest height and the Queen's bar floats above her crown.

## World / operator / weapon sculpt rules (same pass)

- No raw `BoxGeometry` bodies: world `box()` helpers use rounded boxes
  (radius ∝ smallest dimension), generator `box()` chamfer deepened; cover,
  walls, decks, crates read as cast/machined/organic masses, not Minecraft.
- Operators: lathed torso, capsule limbs with sphere joints, capsule boots,
  ellipsoid chest plate, rounded backpack/helm/mohawk/keytar — same
  silhouettes and names, sculpted forms.
- Weapons/viewmodel: capsule receivers/shrouds, rounded mags/grips/stocks,
  glove hands on the viewmodel.
- Trees/mushrooms/crystals/gears: lathed stems/trunks, displaced-blob
  canopies, torus gear rims with bevelled extrusion, crystal clusters on
  displaced rock. Facets remain only where the material *is* faceted
  (crystal, card, monolith) — deliberate, not default.
