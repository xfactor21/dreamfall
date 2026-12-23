# DREAMFALL — The Red Queen B
### Character file · Ch.4 Wonderland finale boss · new design (mock-up 1) · planet.X

> **"Paint them red. All of them. Starting with you."**
> Counterplay, in one line: *use Alice's cage bars as cover; wind the
> Gearheart Key between her volleys; punish the heart when it shows.*

![Red Queen B — mock-up 1, locked design](red-queen-b-mockup.webp)
![Red Queen B — mock-up 2, Trickster-family alt](red-queen-b-mockup2.webp)
![Red Queen B — mock-up 3, Teapot-family alt](red-queen-b-mockup3.webp)

**Design status:** Mock-up 1 is the locked direction (Chris, Dec 21):
Queen B's silhouette and face, rebuilt in the level's enemy-family
language — Card Knight crimson/gold, Teapot glossy porcelain red,
Trickster dark-sovereign thornwork, HQ Cheshire neon rim. Mock-ups 2
and 3 are kept as alternates only. This file defines the character;
the model rebuild ships separately. **No game code was edited for
this sheet** — numbers below are the shipped 0.15.1 brain
(`bots/redQueen.ts`, `gameplay/queenHazards.ts`) re-skinned onto the
new design, with renames noted where the new look changes the read.

---

## Identity / role

| Field | Value |
|---|---|
| Name | The Red Queen (design B — "the Rose Queen") |
| Role | Chapter 4 finale boss; Alice's jailer; three-round shield-wave fight |
| Arena | Red Queen's Castle, Great Hall; spawns (0, −70), Alice's cage (6.8, 0, −66.5) |
| Height | **2.10 m** in-game (player 1.8 m) — boss scale, reads over adds |
| Motion | Hover-glide 0.3 m; the gown hem never touches the floor |
| Preferred range | 11 m; speedMul 0.6 → 0.85 across rounds |
| Weak point | The heart — crown heart + scepter heart flare together; ×1.5 always, ×2.5 in stagger |
| Win gate | Defeat all 3 rounds **and** wind the Gearheart Key 20 s in the cage ring |
| Voice | Regal, furious, delighted; laughs on every round transition |

She is not a bigger Card Knight and not a Trickster with a crown. She
is the **source** the family copies: knights wear her crimson, the
teapot pours her roses, the Trickster learned thornwork at her court,
Cheshire grins because she permits it. Every enemy in the level is a
quotation of her; she is the original sentence.

---

## Visual breakdown — matching the enemy family

- **Silhouette:** tall bell gown, narrow waist, huge skirt volume —
  reads at arena distance and over a 4-add cap. Front, back and
  head studies in the mock-up are the build reference.
- **Rose half-mask:** layered red petals cover the left half of her
  face. The visible half: porcelain skin, heavy-lidded crimson eye,
  small sealed lips, **no teeth, no blush** (the 0.14 clown lesson
  stands). The mask is the design's signature — she literally wears
  the roses she makes everyone paint.
- **Thorn crown:** black thorn circlet with gold spikes and three
  glossy heart gems (one large center, two small), dangling heart
  charms on chains. Crown heart = weak-point read #1.
- **Hair:** long black waves with teal-blue sheen in the lengths —
  the one cool note in the palette, tying her to Cheshire's cyan and
  Alice's blue half.
- **Gown:** layered crimson petal panels with gold edge trim over a
  near-black underskirt; **black thorn vines spiral the skirt** with
  gold thorns; full sculpted roses at shoulder, hip and hem; heart
  brooches and a dangling heart charm at the waist. Thorn sleeves,
  porcelain-white hands with long nails — hands read clearly for
  cast tells.
- **Heart scepter:** black thorn ring around a large glossy faceted
  heart gem, roses at the collar, gold fittings, dangling heart
  charm. Weak-point read #2; every volley visibly charges here.
- **Family ties:** crimson/gold = Card Knight Crimson Heart; glossy
  porcelain red + roses = Neon Royal Teapot; black thornwork + dark
  sovereign trim = Phantom Trickster; neon pink/violet rim = HQ
  Cheshire and the level's lighting language.

### Palette

| Swatch | Hex | Use |
|---|---|---|
| Rose Crimson | `#C8102E` | Gown panels, mask petals, roses |
| Deep Blood | `#7A0A1E` | Skirt shadow layers, underskirt shading |
| Thorn Black | `#14101C` | Vines, sleeves, underskirt, scepter ring |
| Court Gold | `#D9A441` | Trim, crown spikes, scepter fittings |
| Heart Gem | `#FF2E4D` | Crown/scepter hearts, volley projectiles |
| Porcelain | `#F4E9E4` | Skin, hands |
| Hair Teal-Sheen | `#14424E` | Hair lengths, cool counter-note |
| Neon Rim | `#FF2E88` | Rim light / telegraph pink (level language) |

---

## Personality / lore

The Queen does not rage because she is losing; she rages because the
world keeps failing to be red enough. Dreamers get locked in cages
"for their own protection" — Alice most of all, because Alice's split
design (half blue, half black) is an insult to a queen who permits
exactly one color. The rose mask covers the half of her face that
once looked like Alice. She will never say that. Cheshire knows. He
grins about it, which is why she summons him in Round 2 and pretends
it was her idea.

Lore thread (shipped): Ch.1 steal the Gearheart Key (her spare) →
Ch.2 Alice's voice in the Codefall signal → Ch.3 Rabbit Hole →
Ch.4 rescue. Her damage outlives her into Ch.5: the thorns stay in
the garden after the gardener is gone.

**Lines (voice direction):** courtly diction, sudden volume.
Round 1: *"A guest. How… unpainted."* Summon: *"OFF WITH THEIR
HEADS!"* Round 2: *"You scratched the roses. PAINT THEM BACK."*
Round 3: *"Enough. Off with HER head — and yours for watching."*
Stagger: a genuine, surprised laugh — she respects the hit.

---

## Health phases — three shield-wave rounds

Not one bar with 66%/33% phases. **Three health rounds.** Emptying
Rounds 1–2 does not kill her: she laughs, a crown heart cracks,
**Alice's cage drops one notch (−0.85 m)**, the bar refills bigger,
new attacks unlock. Only Round 3's empty bar kills her and opens the
cage. Pools kept from shipped 0.15.1 (placement base 900 ×
0.8/1.0/1.2) — the redesign changes her look, not her math; retuning
before Chris retests the new model would be guessing.

| Round | Name | HP pool | Adds cap | SpeedMul | Dmg scale | Breathing gap |
|---|---|---|---|---|---|---|
| **1** | The Court | **720** | 2 | 0.60 | ×1.00 | 1,600 ms |
| **2** | Paint the Roses | **900** | 3 | 0.72 | ×1.15 | 1,200 ms |
| **3** | Off With Her Head | **1,080** | 4 | 0.85 | ×1.30 | 850 ms |

**Total effective health: 2,700.** Visual phase read on the new
model: Round 1 pristine; Round 2 one crown heart cracked, mask
petals scorched at the edges, thorn vines thicker; Round 3 two
crown hearts cracked, mask half-shattered showing the hidden eye,
gown hem torn, scepter heart pulsing. The player should *see* the
round without reading the HUD.

- **Transition:** 3,600 ms, fully invulnerable, cooldowns cleared,
  1,200 ms grace, opener summon announces the round, cage drops.
- **Stagger / heart exposed:** 2,600 ms at **×2.5 damage taken** —
  earned by a stuck axe/scepter slam, execution-dash crash into the
  throne, or interrupting the paint channel. Crown + scepter hearts
  flare white-pink; mask petals open like a flower.
- **Soft enrage:** after 150 s in one round, breathing gap ×0.7.
  Anti-camp pressure, never a hard fail.
- **Difficulty scaling:** Rookie telegraph ×1.35 / cooldown ×1.3 /
  damage ×0.7 / adds −1 · Standard ×1.0 · Nightmare telegraph ×0.75
  / cooldown ×0.8 / damage ×1.35 / adds +1.

---

## Attacks by phase

Damage = base at Standard; multiply by round scale (×1.0/×1.15/×1.3)
and difficulty. Unlocked attacks stay in the kit. Cooldowns 4.2–24 s.
**Fairness rule:** every damaging shape is drawn on the floor for its
full telegraph before it can hurt; one dodgeable pulse; jumping
clears ground shapes; volleys are physical projectiles, never
hitscan; cage bars block projectiles — the cage is cover.

### Round 1 — The Court (720 HP · adds cap 2, Card Knights only)

| Attack | Telegraph | Range | Dmg | Tell (new design) | Counter |
|---|---|---|---|---|---|
| **Scepter Slam** (was Axe Chop) | 900 ms | 0–7 m | 26 | Scepter raised overhead, heart flares, red lane on floor | Sidestep; scepter sticks in floor 1.2 s = heart exposed |
| **Heart Volley** | 700 ms | 7–40 m | 12 | Scepter heart flares, 5-heart fan (7 from R2) | Strafe the gaps; cage bars are cover |
| **Summon Ranks** | 800 ms | any | — | "OFF WITH THEIR HEADS!", arms up, summon ring | Capped adds; break formation first |
| **Cage Swing** | 1,000 ms | any | 18 | Turns to cage, taps chain with scepter, cage shadow sweeps | Leave the shadow; winding pauses, never resets |

### Round 2 — Paint the Roses (900 HP · adds cap 3, +1 HQ Cheshire)

| Attack | Telegraph | Range | Dmg | Tell (new design) | Counter |
|---|---|---|---|---|---|
| **Thorn Lanes** | 1,100 ms | 5–40 m | 16 | Thorn vines rake the floor, 3 lanes glow, then erupt | Stand between lanes; caught = rooted 1 s |
| **Rose Nova** | 1,200 ms | 0–13 m | 24 | Hem roses bloom open, expanding petal ring | Leave ring or jump the wave; punishes camping |
| **Shuffle Teleport** | 600 ms | 9 m+ | — | Card-shuffle riffle; she flips edge-on, petal burst | Reappears mid-range flank, never point-blank; listen |
| **Paint Channel** | 900 ms | 10 m+ | heals 90* | Painters rush white roses; she channels, hearts bright | Interrupt via heart hits / kill painters |

### Round 3 — Off With Her Head (1,080 HP · adds cap 4)

| Attack | Telegraph | Range | Dmg | Tell (new design) | Counter |
|---|---|---|---|---|---|
| **Scepter Combo** (was Axe Combo) | 750 ms | 0–8 m | 30 | Slam, wrench free, second cross-slam, no pause | Dodge twice; only 2nd stick exposes heart |
| **Execution Dash** | 1,000 ms | 8–30 m | 32 | Crown hearts flare, long red dash lane, gown streams | Perpendicular dodge; throne crash = stagger |
| **Guillotine Hearts** | 1,300 ms | any | 28 | Heart outlines mark drop zones, shadows shrink | Keep moving; checker safe tiles always exist |
| **Mirror Alice** | 900 ms | 8 m+ | 14† | Cracked mirror rises; shadow Alice, one cyan eye | Shoot the mirror, not Alice; †decoy shots = 0 real dmg |
| **Cage Yank** | 1,100 ms | any | 20 | Grabs chain, cage ring flashes, chain drags floor | Leave ring briefly; Alice warns first |
| **Spiral Volley** | 800 ms | 7–40 m | 13 | Scepter spins overhead, spiral heart stream, one gap | Rotate with the gap; mind thorn lanes |

14 attacks total (4 + 4 + 6). *Paint Channel heal is design intent —
shipped brain emits the event; heal-in-health wiring still owed
(see honest notes).

---

## Routines / AI state machine

```
DORMANT ──player crosses hall threshold──▶ INTRO (laugh, cage rattle)
INTRO ──▶ COMBAT LOOP ◀──────────────────────────────┐
            │  pick attack (range-banded,             │
            │  never same twice, 65% new-attack bias) │
            ▼                                          │
          TELEGRAPH ──▶ EXECUTE ──▶ BREATHE (gap) ─────┘
            │
   HP pool empty (R1/R2) ──▶ TRANSITION (invuln 3.6 s, cage notch,
            │                  crown heart cracks, opener summon)
            └──────────────▶ COMBAT LOOP (next round)
   stagger trigger ──▶ STAGGER (2.6 s, ×2.5 taken) ──▶ COMBAT LOOP
   HP pool empty (R3) ──▶ DEATH ──▶ cage opens, hazards clear
```

- **Idle/patrol:** before aggro she hover-glides a slow court circuit
  between throne and cage, scepter tapping the floor; adds stand at
  attention. She does not chase through the door — the hall is hers.
- **Aggro:** player enters the Great Hall ring or damages her/adds.
  Preferred range 11 m: she strafes to hold it, closes only for
  slam/combo bands, teleports (R2+) instead of walking through adds.
- **Attack selection:** range-banded table per round, never the same
  attack twice consecutively, 65% preference for the current round's
  new attacks so each refill visibly changes the fight. Cage attacks
  mostly answer key-winding (25% otherwise) — she punishes the
  objective, she doesn't spam it.
- **Summons:** opener summon each round + Summon Ranks on cooldown,
  hard caps 2/3/4 alive. R1 Card Knights; R2+ mix one HQ Cheshire
  when room ≥ 2 (Chris's cat, the only Cheshire); R3 adds Trickster
  pressure via arena placement, not summon — she doesn't summon
  equals.
- **Stagger:** three earned triggers (stuck slam, throne crash,
  paint interrupt). No stagger from raw DPS — the heart is a reward
  for playing the tells, not a meter.
- **Enrage:** soft only — 150 s/round shrinks breathing gap ×0.7.
  No hard timer, no one-shot escalation.
- **Pause-safe:** all boss timers, telegraphs, projectiles and cage
  charge freeze while paused; no damage, no round progression, no
  win can resolve during pause (0.15.1 fix — she cannot die while
  you are in the menu).
- **Death:** hazards clear instantly, adds despawn in petal bursts,
  cage lowers, door opens, Alice walks 3.4 m to the player over
  ~2.4 s. Nothing cheap-shots the rescue beat.

---

## Arena / cage interaction

- Cage anchor (6.8, 0, −66.5), inside the arena, focal right of the
  ring; hangs ground + 2.1 m on a 16-link chain; **each cleared
  round drops it −0.85 m** with a gold/pink burst at the heart lock.
- Double gate: 3 rounds **and** 20 s Gearheart Key wind in the cage
  ring (pauses, never resets, when you step out). Charging alone
  never opens it.
- Cage bars block her heart projectiles — fighting around Alice is
  intended cover play; Cage Swing/Yank exist to punish camping there.
- Alice warns before Cage Yank. She is cover, clock and prize —
  never a combatant, never a hostage-health bar.

---

## Animation / voice notes

Clips the brain requests: idle hover, court glide, scepter slam +
stuck-wrench, volley cast, summon (arms up), cage tap/yank, thorn
cast, rose nova bloom, shuffle flip, paint channel, combo, execution
dash, guillotine cast, mirror summon, transition laugh, stagger
(mask opens), death (petals + thorn collapse). Until each clip
lands, playback falls back to existing clips — **the floor telegraph
always tells the truth even when the animation is borrowed.**
Gown: rigid skirt with hem sway bones only; no cloth sim. Hair:
2–3 rigid locks. Mask petals: static, except stagger/transition
open-close if budget allows.

Voice: regal contralto, courtly diction, sudden fortissimo on
summons. Laugh is musical, never clownish. No teeth in the model, so
no snarling reads — menace is in the stillness between lines.

---

## Model-build notes (Blender procedural tier, honest)

- Build to mock-up 1: bell gown (lathe + petal panel shells), thorn
  vines as beveled curves spiraling the skirt, roses as instanced
  spiral-petal primitives (shoulder/hip/hem, ~9 hero roses, rest
  texture/flat), thorn crown torus + spike cones + heart gems
  (extruded heart spline, glossy), rose half-mask (petal shells over
  left face), scepter (cylinder + thorn ring torus + heart gem).
- Materials: flat base colours in GLB, gloss via roughness contrast
  (gems/porcelain smooth, gown matte, thorns semi-gloss) — no
  sculpted skin, no cloth/hair sim, no facial blendshapes. Silhouette,
  palette and the mask read are the win at this tier.
- Rig: rigid bone weights, hover root, scepter parented to hand;
  skirt hem sway bones; crown/mask rigid to head.
- Ship encoded `.glb.gz.b64` canonical (generator prefers encoded
  over stale .glb), scale to 2.10 m, verify in-arena screenshot vs
  1.8 m player and vs Card Knight/Teapot/Trickster/Cheshire lineup.
- Next tier if Chris wants it: hand-sculpted pass or Chris-supplied
  GLB (like HQ Cheshire). Mock-up is AI concept art — proportions
  (waist, hands, rose density) will simplify in procedural build;
  judge the screenshot, not the mock-up.

## Honest notes

- Numbers are shipped 0.15.1 Standard-difficulty values, not a fresh
  playtest of the new model; mobile telegraph readability is Chris's
  retest call.
- Paint Channel heal (90) is emitted as an event; health wiring owed.
- Castle section hint text ("at 66% and 33%…") predates 3-round
  design; copy fix owed.
- Mock-ups 2/3 kept as alternates; if Chris flips direction, this
  file's visuals section swaps, mechanics stand.

*Sources: `bots/redQueen.ts` · `gameplay/queenHazards.ts` ·
`worlds/linear/{enemies,levels}.ts` · mock-ups copied alongside.
No game code edited for this sheet.*

**xFactor | planet.X** · https://planet-x.co
