# DREAMFALL — Weapon Chart

*Dec 21, 2026. Stats from repo data (`packages/content/src/data/weapons.json`), balance basis docs/WEAPONS-0.15.md + WEAPONS-0.16.md. TTK = ideal, everything connects inside effective range vs 130 HP standard (light 70 / brute 400 / player 200). On-beat resonance ×1.5 not included.*

## How loadout works
- **[1] Signature weapon** — unique to your character, locked, first weapon you get for picking them. Bots use theirs too.
- **[2] Second weapon** — any shared-pool / unlocked weapon you equip in LOADOUT.
- **[3] Melee** — everyone always carries melee. Sword/force characters swing faster + stronger (see Melee).
- Skins change appearance only, never stats. Store prices are planned/struck-through — everything free for now.

## 1. Signature weapons — permanent roster + limited
Status: **in 0.16.0 build** (data in repo, push/live verification pending at chart time), except Wanderer = **proposed**.

| Character | Weapon | Kind | Dmg/trig | Fire rate | Burst DPS | TTK 130 | Eff. range | Mag | Reload | Identity / special |
|---|---|---|---|---|---|---|---|---|---|---|
| Gremlin — Chaos Spark | CHAOS SPARKLER | hitscan | 27 (9×3) | 3.85/s | 104 | 1.04s | 16m | 24 | 1.20s | Gremlin's signature: triple sparkler-spray pellets, stupid fast feet, pure gremlin chaos at close range. |
| xFactor | X-SHURIKEN LAUNCHER | projectile | 42 | 2.63/s | 111 | 1.14s | 42m | 12 | 1.40s | xFactor's signature: launches spinning glowing pink X shurikens, Dreamworld-style but badass — fast, flat, small splash. |
| Wanderer (proposed roster) | TWIN RETURN AXES | projectile (throwable) | 48 | 1.82/s | 87 | 0.55s* | 34m | 2 axes (return) | 0.90s catch | PROPOSED: twin thrown axes arc out and boomerang back, hit on return leg at 50% (24); subtle X inlay glows on catch. *2 throws kill standard. |
| Dream Rookie | DREAM POPPER | hitscan | 13 | 9.09/s | 118 | 0.99s | 36m | 28 | 1.10s | Dream Rookie's signature: friendly fast popper carbine, forgiving and quick on its feet. |
| Keytar Dreamer | KEYTAR BLASTER | hitscan | 12 | 10.53/s | 126 | 0.95s | 38m | 36 | 1.40s | Fast, deep-mag resonance hose; widest on-beat window in the roster. |
| Starlight Singer | STARLIGHT ARIA | beam | 5 | 25.00/s | 125 | 1.00s | 40m | 80 | 1.40s | Starlight Singer's signature: a held aria beam that swells louder the longer she holds the note. |
| Dream Central Host | CHANNEL ZAPPER | hitscan | 34 (17×2) | 2.78/s | 94 | 1.08s | 55m | 32 | 1.25s | Dream Central Host's signature: twin channel-zap bursts, studio-crisp at mid-long range. |
| Wake Surfer | WAKE CANNON | projectile | 44 | 2.00/s | 88 | 1.00s | 38m | 10 | 2.60s | Wake Surfer's signature: wake-wave shells with a big splash, fired on the move at full surf speed. |
| Burrow Scout | SPORE BURSTER | projectile | 40 | 2.17/s | 87 | 1.38s | 30m | 12 | 2.60s | Burrow Scout's signature: lobbed spore pods that burst into a friendly green splash cloud. |
| Void Assassin | VOID NEEDLE | hitscan | 34 | 2.94/s | 100 | 1.02s | 80m | 10 | 1.30s | Void Assassin's signature: silent piercing needle shots that thread through a whole line of dreamers. |
| Clockwork Knight | GEAR REPEATER | hitscan | 45 (15×3) | 2.17/s | 98 | 0.92s | 50m | 27 | 1.50s | Clockwork Knight's signature: brass gear-driven 3-round bursts, wound up and relentless. |
| Monolith Guardian | OBSIDIAN SHARDCASTER | hitscan | 58 | 1.79/s | 104 | 1.12s | 90m | 7 | 1.70s | Monolith Guardian's signature: huge obsidian shards, piercing, the last door slamming shut. |
| Nightmare Husk | DREAD TALON | beam | 6 | 20.00/s | 120 | 1.05s | 28m | 72 | 1.50s | Nightmare Husk's signature: a violet dread beam that ramps the longer it claws one target. |
| Alice B — Split Alice | MIRROR SHARD FAN | hitscan | 44 (11×4) | 2.78/s | 122 | 0.72s | 22m | 12 | 1.30s | Alice B's signature: fans of cracked-mirror shards, four at a time, split-heart close-range shred. |
| Card Knight — Crimson Heart | HEART LANCE | projectile | 55 | 1.92/s | 106 | 1.04s | 70m | 8 | 1.40s | Card Knight's signature: thrown crimson heart lances, fast and flat with a small heart-burst splash. |
| Chris — Creator | X MIC CANNON | hitscan | 36 (12×3) | 3.12/s | 112 | 0.96s | 26m | 18 | 1.35s | Chris's signature: X mic cannon — triple sonic X blasts straight off the stage, creator energy. |

Limited-time characters: **Alice B** (Mirror Shard Fan), **Card Knight** (Heart Lance), **Chris** (X Mic Cannon) — free, indefinite for now. EGO is an xFactor skin, inherits X-Shuriken Launcher. xFactor mask is full-time (no goggles); human characters pull black X-lens goggles down at match start, X in their unique color.

## 2. Standard shared pool — second weapon [2]
Status: **shipped** (0.15 loadout; 0.16 shared pool = Pulse, Scattergun, Monolith Lance, Glitch SMG, Echo Burst, Comet Bazooka, Prism Beam).

| Character | Weapon | Kind | Dmg/trig | Fire rate | Burst DPS | TTK 130 | Eff. range | Mag | Reload | Identity / special |
|---|---|---|---|---|---|---|---|---|---|---|
| Shared pool [2] | PULSE RIFLE | hitscan | 15 | 8.00/s | 120 | 1.00s | 45m | 30 | 1.30s | All-round mid-range carbine; the baseline every other weapon trades against. |
| Shared pool [2] | SCATTERGUN | hitscan | 70 (10×7) | 1.33/s | 93 | 0.75s | 12m | 6 | 1.90s | Point-blank delete button: 7 pellets, 70 damage a trigger inside 6 m — exactly one light enemy, if every pellet lands. |
| Shared pool [2] | MONOLITH LANCE | hitscan | 95 | 0.95/s | 90 | 1.05s | 120m | 5 | 2.10s | Long-range piercing rail: 95 a shot, scoped, shoots through a line of enemies. |
| Shared pool [2] | GLITCH SMG | hitscan | 10 | 12.50/s | 125 | 0.96s | 20m | 40 | 1.15s | Close-range bullet hose: near-top burst DPS, fastest gun to move with, quick reload. Secondary-only in the 0.15 loadout. |
| Shared pool [2] | ECHO BURST RIFLE | hitscan | 54 (18×3) | 2.17/s | 117 | 0.92s | 65m | 24 | 1.60s | Precision 3-round bursts: tight spread and long reach, 54 damage per trigger pull. |
| Shared pool [2] | COMET BAZOOKA | projectile | 115 | 0.71/s | 82 | 1.40s | 55m | 3 | 2.30s | Slow comet rocket with a 4.2 m splash: deletes clusters and corners, not duelists. 3-round mag so a primary bazooka can still work a brute down. |
| Shared pool [2] | PRISM BEAM | beam | 6 | 20.00/s | 120 | 1.05s | 34m | 60 | 1.70s | Sustained tracking beam that ramps up the longer it stays on one target. |

## 3. Melee — everyone, always [3]
Baseline **shipped**: Nightmare Sword — 60 dmg, 1.67 swings/s, 100 DPS, TTK130 1.20s, 2.6m arc 100°, dash-lunge 3.2m, lifesteal 18%, no reload, fastest move ×1.05.

Sword/force characters get a faster, stronger melee identity — **proposed variants** (balanced: +DPS paid with shorter arc/no lifesteal or stamina):

| Character | Melee | Dmg | Swing rate | DPS | TTK130 | Range/arc | Special | Status |
|---|---|---|---|---|---|---|---|---|
| Everyone else | Nightmare Sword | 60 | 1.67/s | 100 | 1.20s | 2.6m / 100° | Lunge + lifesteal 18% | Shipped |
| Clockwork Knight | Gearblade | 66 | 1.85/s | 122 | 0.54s* | 2.7m / 90° | Third swing winds up ×1.5 | Proposed |
| Card Knight | Heartbrand | 64 | 1.90/s | 122 | 0.53s* | 2.8m / 95° | Heart-burst splash 12 on kill | Proposed |
| Void Assassin | Void Fang | 58 | 2.10/s | 122 | 0.95s | 2.4m / 80° | Backstab ×1.8, no lifesteal | Proposed |
| Alice B | Mirror Edge | 56 | 2.00/s | 112 | 0.50s* | 2.5m / 90° | Shard spray 4×6 on third swing | Proposed |
| Wanderer | Axe Chop | 62 | 1.75/s | 109 | 0.57s* | 2.6m / 95° | Same axes, melee when not thrown | Proposed |
| xFactor | X-Fang | 60 | 1.80/s | 108 | 0.56s* | 2.6m / 100° | Pink X slash trail, lunge kept | Proposed |

*2 swings kill a 130 standard only for 65+ dmg variants after first-swing timing; table TTK counts swings needed minus first at t=0 — verify in balance tests before shipping. Melee never one-swings a standard or player.

## 4. Unlockable / purchasable
**Weapon looks (cosmetic, shipped in store data, free-for-now):** 13 looks — Pulse Rifle — Neon X (epic, 900 coins planned), Scattergun — Gilded Dream (legendary, 1600 coins planned), Keytar Blaster — Encore (legendary, 1800 coins planned), Pulse Rifle — Voidglass (rare, 700 coins planned), Monolith Lance — Royal Card (legendary, 1900 coins planned), Keytar Blaster — Wake Rider (epic, 1500 coins planned), Scattergun — Burrow Bloom (rare, 800 coins planned), Monolith Lance — Gearheart (epic, 1400 coins planned), Glitch SMG — Static Bloom (rare, 700 coins planned), Echo Burst — Triple Moon (epic, 900 coins planned), Comet Bazooka — Ember Tail (legendary, 1600 coins planned), Nightmare Sword — Red Queen (legendary, 1600 coins planned), Prism Beam — Aurora (epic, 900 coins planned). Cosmetic only, same fair damage.

**Proposed unlockable second-pool weapons** (earn by chapter/coins, never pay-to-win; stats inside 0.15 bands):

| Weapon | Kind | Dmg/trig | Fire rate | Burst DPS | TTK130 | Eff. range | Mag | Reload | Unlock | Special |
|---|---|---|---|---|---|---|---|---|---|---|
| RIFT REPEATER | hitscan | 21 | 4.55/s | 96 | 0.88s | 48m | 18 | 1.45s | Chapter 3 clear | Shots leave 0.4s rift echoes (visual) |
| THORN VOLLEY | projectile | 34 | 2.50/s | 85 | 1.20s | 36m | 10 | 1.60s | 1,500 coins | Thorn splash 14, sticks briefly |
| STATIC MAW | hitscan | 8×6=48 | 1.67/s | 80 | 1.20s | 14m | 5 | 1.80s | Chapter 5 clear | Electric scatter, chain tick 6 |
| AURORA LANCE | beam | 7/tick | 20/s | 140 ramp | ~0.85s | 38m | 50 | 1.90s vent | 2,400 coins | Beam ramp ×1.25, hard range cap |

## Balance rules (enforced/proposed)
No gun one-triggers a 130 standard; no headshot one-triggers 200 player; standard TTK ~0.7–1.45s; brute TTK 3–5.1s; burst DPS 80–130 for shipped signatures/standards; every weapon beats every other on ≥1 axis. Proposed rows must pass balance.test.ts bands before shipping.
