# DREAMFALL 0.21.1 — Chris playtest fixes (Dec 23)

1. **Giant hat (Phantom Trickster)** disappeared/reappeared off-map,
   too hard: blink ring was 8–14 m any angle, solids-only check — it
   landed behind gates/out of sight and sniped from nowhere. Now blink
   candidates must stay within 18 m of spawn (its section), have
   line-of-sight to the player, land 8–11 m. Blink cooldown 7 s → 11 s,
   health 680 → 420, damage mul 1.5 → 1.15, slower fire.
2. **Queen round 2 wall**: dying reset the whole fight to round 1 at
   the checkpoint. Highest round reached now persists across death
   respawn (restart at that round, cage notches kept). Pools softened:
   base 900 → 650, pool mul [0.8,1.0,1.2] → [0.75,0.9,1.05]
   (488/585/683), damage mul 2.3 → 1.6, paint heal 90 → 45.
3. **Character (signature) weapon damage sucked vs secondary**: 12
   signatures buffed (dmg up; pellet signatures tighter spread +
   longer full-damage falloff: Chaos Sparkler, Mirror Shard Fan,
   X Mic Cannon). All inside existing balance-test bands.
4. **Weapon imagery missing in loadout**: loadout cards had no images
   at all. Signature, every secondary card, and melee now show the
   real weapon-model thumbnail (CardThumb, same as store cards).
5. **Multiplayer localhost:8932** (screenshot): stale loopback server
   save overrode production; on phone that points at the phone.
   Loopback/same-origin saves are now ignored off-dev, empty address =
   https://dreamfall-mp.onrender.com, and remote connect timeout
   6 s → 65 s so Render free-tier wake (~50 s) can finish. Server
   verified live Dec 23 (/health ok after ~14 s wake).

Version 0.21.1 everywhere, Android 211, SW cache dreamfall-v8.
Web not deployed (push only, milestone rule).
