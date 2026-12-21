# UPGRADE 0.17 — Grenades + ammo economy (Task B)

Grenades are real throwables now (they were input-only before: [G] /
D-pad ▼ / touch GRENADE existed, Game never consumed them, and the
keyboard edge never even entered `pressed`). Carry **max 2** of your
equipped type. **Signature [1] = unlimited reserve** (mag + reload
still apply); **secondary [2] = finite reserve** refilled by ammo
pickups; melee unlimited. A dry secondary auto-swaps to the
signature — running dry is a reason to swap, never a soft-lock.

Code: `apps/game/src/weapons/grenades.ts` (pure catalogue + physics +
economy, no THREE), Game.ts throw/explosion/pads, loadout `grenadeId`,
save `grenades{owned,equipped,found}`. Tests:
`weapons/grenades.test.ts` (22).

## Grenade types (brainstormed past triple-boom / multi-bounce)

Damage = centre of ONE boom, linear falloff to 30% at the rim, cover
(LOS) blocks it, self-damage is a reduced fraction + knockback hop.
No single boom one-shots a full 100 HP standard; 2 carried is the
kill budget. Types are permanent unlocks: buy with coins **or** find
the chapter cache (first find unlocks + equips + refills).

| Type | Behaviour | Dmg | Radius | Fuse/phase | Coins | Find | Look |
|---|---|---|---|---|---|---|---|
| **DREAM POP** `dream-pop` | frag, bounces, booms | 90 | 5.2m | 1.7s | free | — | hot-pink orb, white X band |
| **RICOCHET RAVE** `ricochet-rave` | **booms on EVERY hard bounce ×4** (bank shots) | 40×4 | 3.6m | 4.2s cap | 600 | Ch.1 cache | cyan disc, ring flash/bounce |
| **HYPE DECOY** `hype-decoy` | lands → inflatable xFactor hologram draws fire 5.2s → booms | 60 | 4.6m | deploy on land | 750 | Ch.4 cache | violet capsule + hologram |
| **ENCORE** `encore-triple` | **triple-boom**: boom, hop, boom, hop, big finish | 45/45/**75** | 4.4m | 1.5s + 0.65s hops | 900 | Ch.5 cache | gold bell, rising ring |
| **BRAINFREEZE** `brainfreeze` | small boom, enemies caught crawl at 35% for 3.2s | 30 | 5.6m | 1.4s | 900 | Ch.2 cache | pale ice shard, frost burst |
| **CONFETTI CANNON** `confetti-cluster` | splits into 6 bomblets, own fuses | 24×6 | 2.7m ea | 1.2s / impact | 1200 | Ch.3 cache | orange star shell |
| **EVENT HORIZON** `event-horizon` | gravity well pulls room together 1.6s → implodes | 75 | 5.5m (pull 7.5m) | 1.3s + 1.6s well | 1400 | Ch.6 cache | black core, violet ring |
| **EMBER BLOOM** `ember-bloom` | boom + floor burns 3s (14 dps zone denial) | 35 | 3.8m | 1.1s | 800 | store | ember-orange bloom + burn disc |
| **STALKER SPARK** `stalker-spark` | seeker: homes nearest enemy, proximity boom, dodgeable turn rate | 85 | 3.4m | 3.4s cap | 1600 | arena centre cache / store | red dart, blinking eye-light |

Menu terminology: the loadout/store UI calls the equipped type a
"grenade mod" (`save.grenadeMod`, ui/grenadeMods.ts presentation over
this catalogue). Menu ids (`standard`, `triple-boom`, `bounce`,
`gravity`, `freeze`, `ember`) resolve via `GRENADE_ID_ALIASES`.
There is deliberately **no second universal-mod layer** — the type
*is* the mod slot, so menu and gameplay can't drift.

## Ammo economy (secondary only)

Reserve/start/pickup are in magazines (`AMMO_ECONOMY` in
grenades.ts). Reload transfers `min(needed, reserve)` — partial last
mags fire. Ammo pads feed the **secondary reserve** (not the held
mag); signature needs nothing.

| Secondary | Mag | Start reserve | Reserve cap | Ammo pickup |
|---|---|---|---|---|
| Pulse Rifle | 30 | 60 | 180 | +60 |
| Scattergun | 6 | 12 | 36 | +6 |
| Monolith Lance | 5 | 10 | 20 | +5 |
| Glitch SMG | 40 | 80 | 240 | +80 |
| Echo Burst Rifle | 24 | 48 | 144 | +48 |
| Comet Bazooka | 3 | 3 | 12 | +3 |
| Prism Beam | 60 | 120 | 300 | +120 |

Restock rules: new section checkpoint = +1 grenade (cap 2) and
reserve topped to at least start level; death/respawn (campaign,
practice) = full grenades + reserve floor. BR: pads only, no refill.

## Pickups in maps

Game spawns fallback pads itself (clear-spot search, never embedded
in a wall), so this works before any map places a pad:

- **Campaign:** grenade pad + ammo pad by each section checkpoint
  (move with the checkpoint, respawn 30s/25s); one **cache pad** by
  the chapter's first checkpoint granting that chapter's type
  (respawn 60s, backtrackable).
- **Arena/BR/practice:** grenade pads on both flanks, ammo pad south,
  **Stalker Spark cache** contested near centre.
- Full carry/reserve = pad stays put + toast (Game pads only; map
  pads are consumed by worlds on collect, so those toast instead).

**Maps-agent contract:** add `'grenade'` / `'grenade-cache'` to
worlds `PickupKind` (specs `GRENADE_PICKUP_SPEC`/`GRENADE_CACHE_SPEC`
in grenades.ts: radius 1.7/1.9, respawn 30/60s) and Game honours
them; optional `grenadeId` on the pickup state picks the cache type
(default: chapter type / Stalker Spark). Authored cache spots:
`GRENADE_FIND_SPOTS` (Ch.1 gear hall alcove, Ch.2 frozen-code pocket,
Ch.3 under spore canopy, Ch.4 tea-party table, Ch.5 echo balcony,
Ch.6 before the Warden door).

## HUD / save / store hooks (data only; UI agent renders)

- `HudState`: `reserveAmmo:number|null` (null = ∞, signature/melee),
  `grenades`, `grenadeMax`, `grenadeId`, `grenadeName`.
- `GameOptions`: `grenadeId?` (canonical or menu alias; defaults to
  `loadout.grenadeId`), `onGrenadeFound?(id)` — **App still needs to
  wire `onGrenadeFound`** to `findGrenade(save.grenades,id)` +
  persist, or cache unlocks won't survive the session (in-session
  equip/refill already works).
- Save: `save.grenades{owned,equipped,found}` merged defensively;
  `loadout.grenadeId` and legacy `save.grenadeMod` kept in sync.
- Store: `GRENADE_STORE_ITEMS` + pure `purchaseGrenadeItem(coins,
  save, id)` (buy = equip; insufficient/already-owned are safe).

## Honest limits

- **Multiplayer:** grenades disabled with a toast — not in the wire
  protocol yet; faking local-only booms would lie. Needs a protocol
  event + server damage.
- **Bots** don't throw grenades and still have infinite ammo.
- **Freeze slow is global** (radius-gated: only triggers if someone
  is caught) — Dummies/BrBots expose one slow factor, no per-bot
  slow. Composes correctly with ability dilate (stronger wins).
- **Decoy** shares the one decoy slot with the ability echo
  (last cast wins, expiry only clears its own).
- Grenade AoE cracks destructibles (barrels/crystals/cover) but the
  barrel **chain-AoE** application rockets do is not duplicated.
- Grenade pad icon shows the type equipped at session start; after a
  cache swap the pad still grants the (new) equipped type.
- Seeker homes through walls (explode LOS check still protects);
  gravity pull is horizontal-only, bosses resist at 25%.
- Not playtested in a live run by this task — physics/balance are
  unit-tested (22 tests), feel (throw arc, fuse lengths, pad spots)
  needs Chris's hands.
