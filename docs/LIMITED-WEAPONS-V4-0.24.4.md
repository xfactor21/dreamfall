# Limited weapons v4 (Dec 24, 2026 — 0.24.4)

Chris's three limited-time weapon zips (Chrono Loom, Void Aquarium,
Crown of Teeth, pack v4.0.0) integrated as playable roster weapons.
Bundle scripts were NOT run (zips contain none — GLB/FBX/WAV/JSON/
textures/previews only; FBX sources not used).

## Roster / store / loadout
- Roster 24 -> 27. All three carry `limited:true` in weapons.json
  and a legendary LIMITED store look (w-chrono / w-aquarium /
  w-crown, 2400 coins / $12.99 list, FREE claim like other looks).
- Equippable as second weapon [2] via SECONDARY_POOL — Crown of
  Teeth is melee kind, so the pool now admits limited melee; the
  always-carried Nightmare Sword stays slot [3].
- LOCKED until unlocked (Chris): special ⏳ LIMITED WEAPONS section
  at the top of STORE -> WEAPONS (unlock = ●2400 coins, records
  weapon + look id in owned, equips [2]); LOADOUT gets its own
  ⏳ LIMITED WEAPONS row with 🔒 LOCKED cards (disabled) until
  unlocked; normalizeLoadout with ownedIds strips a locked pick
  (save merge + every App path passes owned; in-game trusted).
  Inspect cards show 🔒 UNLOCK + EQUIP. Claim-everything unlocks
  all three. Limited looks no longer free-claim in WEAPON LOOKS.
- Ammo: Chrono/Void heavy economy (4 mags cap, 2 start, 1 pickup);
  Crown unlimited (melee).

## Balance (sheet -> game, enemy HP tiers light 70 / standard 130 /
## brute 400 / player 200; balance.test.ts bands enforced)
Sheet stats verbatim would break the bands (Chrono 86 dmg @1.58 s =
54 burst DPS, 6.3 s brute TTK; Void 34 dmg/3-mag; Crown 78
one-triggers a light). Adapted, identity kept:
- Chrono Loom: 69 dmg, 850 ms, mag 6, reload 2.4 s, ADS, headshot
  x2 (sheet crit ratio), 95 m. Burst 81 / sustained 55 DPS.
- Void Aquarium: 50 dmg pod @625 ms, mag 10, reload 2.6 s, splash
  4 m. Burst 80 / sustained 57 DPS before sting field.
- Crown of Teeth: 68 dmg, 800 ms, 3.2 m / 125° arc, tiny lunge,
  5% lifesteal. Burst 85 DPS before third-swing bite (+34).
Fire clips play sped up (Chrono x1.86, Void x2.6) so the authored
cycle matches the balance rate.

## Unique effects (Game.ts)
- Chrono: first enemy hit anchors a thread (stitch cue, 4 s);
  second hit on same enemy snaps it — +30 crossing damage, slow
  (0.65x, 0.9 s), tracer sewn to anchor, rewind cue. No teleport:
  bot sim owns positions, teleporting the mesh would desync.
  Three-crit spool refund / stitch spacing not implemented.
- Void: jellyfish pod projectile (bell + tentacles); impact blooms
  a sting field 18 dps / 4 m / 5 s, max 2 active, slows enemies
  inside (0.75x), no self-damage (sheet soft-pull / projectile-eat
  / alt-detonate not implemented — no alt-fire input exists).
- Crown: connected-swing counter; every 3rd connected swing is a
  full bite (+34 dmg, shockwave burst, execute + bell cues);
  whiffing resets. Kill-stack tooth reveal / royal-drop hold /
  execute-below-25% not implemented (no enemy HP readback).

## Assets / audio / animation
- View + world GLBs wrapped dreamfall-forward (+Z -> muzzle -Z),
  meshopt + WebP <=1024, sockets/clips loader-verified; world LOD
  0/1/2 via existing THREE.LOD wrap. View 611-682 KB, world
  792-862 KB; LOD0 13.9-14.8k tris. Chrono v3 replaced by v4;
  its v3 skin textures/audio sets removed (v4 = default only).
- Manifest regenerated: 27 weapons, 16 looks, 11 weapon views,
  canonical total 75, extras 31 (Chrono world now roster, no
  packWeapons entry). validate-assets: 86 GLBs valid.
- Audio: 33 WAV cues -> 96 kbps mono MP3 under
  public/weapons/audio/<id>/default/ (PACK_DEFAULT_ONLY — every
  finish resolves there; limited looks show the authored GLB).
  Fire/reload/equip sampled; Crown cycles swing1/2/3; effect cues
  wired (stitch/rewind, bloom/tentacle, execute/bell). Unique
  synth fallback voices chrono/aquarium/crown. Equip cue now plays
  on weapon switch for pack weapons.
- Animations baked: equip/fire/reload/inspect/ads/idle + rewind /
  alt_fire / swing1-3+royal_drop+execute. Kick plays fire/swings;
  reload clip on reload. Inspect/alt/royal_drop clips ship unused
  (no inspect/alt input yet).
- Procedural fallback builders for all three (distinct silhouettes)
  if a GLB ever fails to load.

## Honest limits / owed
- Not playtested: grip/ADS alignment (Void sight y=0.214 high),
  Crown swing feel vs sword, sting-field strength, thread payoff,
  sample mix, phone perf — Chris verdict.
- Audio is the pack's synthetic draft, unauditioned.
- Limited rotation/expiry not enforced yet — unlock is permanent
  once bought; no countdown/rotation timer.
