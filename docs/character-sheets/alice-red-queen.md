# DREAMFALL — Alice + The Red Queen
### Character sheet · Ch.4 Wonderland finale · build 0.15.3 · planet.X

> **"Off with their heads"** — huge, furious, guards Alice personally.
> Counterplay, in one line: *use the cage bars as cover; wind the key between her volleys.*

![Alice close-up](alice-closeup.png)
![Red Queen close-up](red-queen-closeup.png)
![Alice in the cage](alice-cage.png)
![Red Queen and the cage](red-queen-cage.png)
![Cheshire HQ — the Queen's summoned add from Round 2](cheshire-hq.png)

---

## 0.15.3 redesign — Queen B × enemy family

Chris picked **concept B**: thorn-vine crown with glowing hearts, half
her porcelain face buried in red roses (one red eye visible), long
black waves, giant rose epaulettes, layered crimson/black petal gown
wrapped in spiralling thorn vines, elongated thorn right arm holding
**giant tailor scissors** (replaces the scepter-axe; boss clips/brain
unchanged). Enemy-family matching: glossy black + crimson, **neon-pink
glow** hem/waist rings and scissor edges (Teapot/Trickster/Knight),
gold heart trim, cyan dew-drop accents (Cheshire), heart motifs.
Clips: Idle/Walk/Attack/Hit/Death aliases + boss axe_chop (scissors),
scepter_volley, summon_off_with_heads, cage_tap. GLB 3.35 m, boss-scaled
in arena. Screenshots: `docs/screenshots-0.15.3/`.

---

## The fight in one paragraph

The Red Queen is **not one health bar with 66%/33% phases**. She is
**three health rounds**. Emptying the bar in Rounds 1–2 does not kill
her: she laughs, the crown cracks, **Alice's cage drops one notch**,
the bar **refills bigger**, and she gains new, stronger attacks. Only
emptying Round 3 kills her and opens the cage. On top of that, the
finale objective is double-gated: you must also **wind the Gearheart
Key in the cage ring for 20 s** (`bossGate` — charging alone never
wins). Source: `apps/game/src/bots/redQueen.ts`,
`apps/game/src/gameplay/queenHazards.ts`,
`apps/game/src/worlds/linear/{enemies,levels}.ts`.

---

## The Red Queen — stats

Placement (Great Hall, `levels.ts`): `{typeId:'red-queen', x:0, z:-70,
wave:2, health:900, boss:true}`, flanked by two Card Knights at
(±6, −62). Enemy type (`enemies.ts`): role **brute**, operator
**royal**, motion **hover** (0.3 m), scale **1.5×**, patrol 2,
speedMul 0.6, fireIntervalMul 1.2, damageMul 2.3, aggroMul 1.1,
preferred range 11 m.

| Round | Pool (× base 900) | Health | Adds cap | Her speedMul | Damage scaling | Breathing gap after each attack |
|---|---|---|---|---|---|---|
| **1 — The Court** | ×0.8 | **720** | 2 | 0.60 | ×1.00 | 1,600 ms |
| **2 — Paint the Roses** | ×1.0 | **900** | 3 | 0.72 | ×1.15 | 1,200 ms |
| **3 — Off With Her Head** | ×1.2 | **1,080** | 4 | 0.85 | ×1.30 | 850 ms |

**Total effective health: 2,700** across the three refills.

- **Round transition:** 3,600 ms, fully invulnerable
  (`transitionDamageMul: 0`), cooldowns cleared, 1,200 ms grace, then
  an opener summon announces the new round. Cage drops a notch.
- **Stagger / heart exposed:** 2,600 ms at **×2.5 damage taken** —
  earned by an axe stuck in the floor, an execution-dash crash into
  the throne, or interrupting the paint channel. A heart shot outside
  stagger is ×1.5; body shots ×1.0.
- **Attack selection:** range-banded, never the same attack twice in a
  row, 65% preference for the current round's new attacks so each
  refill visibly changes the fight. Cage attacks mostly answer you
  winding the key (25% chance otherwise) — she punishes the objective,
  she doesn't spam it.
- **Soft enrage:** after 150 s in one round, her breathing gap shrinks
  to ×0.7. Anti-camp pressure, never a hard fail.
- **Fairness rule (all hazards):** every damaging shape is drawn on
  the floor for its full telegraph *before* it can hurt; damage lands
  in one dodgeable pulse; jumping clears ground shapes; volleys are
  physical projectiles you strafe through — never hitscan. Cage bars
  block projectiles: the cage is cover.

### Difficulty scaling

| Difficulty | Telegraph | Cooldown | Damage | Adds cap |
|---|---|---|---|---|
| Rookie | ×1.35 | ×1.3 | ×0.7 | −1 |
| Standard | ×1.0 | ×1.0 | ×1.0 | ±0 |
| Nightmare | ×0.75 | ×0.8 | ×1.35 | +1 |

---

## Queen attack modes by round

Damage below is the base value at Standard; multiply by the round
scaling (×1.0 / ×1.15 / ×1.3) and difficulty. Attacks unlocked in an
earlier round stay in her kit for the rest of the fight.

### Round 1 — The Court (720 HP · adds cap 2)

| Attack | Telegraph | Range | Dmg | Tell | Counter |
|---|---|---|---|---|---|
| **Axe Chop** | 900 ms | 0–7 m | 26 | Axe rises overhead, laughing shake, red lane on floor | Sidestep the lane; blade sticks 1.2 s = heart exposed |
| **Scepter Volley** | 700 ms | 7–40 m | 12 | Scepter heart flares, 5-heart fan (7 from Round 2) | Strafe through the fan gaps; cage bars are cover |
| **Summon Ranks** | 800 ms | any | — | "OFF WITH THEIR HEADS!", arms up, summon ring | Capped adds; break formation, pop paint buckets |
| **Cage Swing** | 1,000 ms | any | 18 | Turns to cage, taps chain, cage shadow sweeps arena | Leave the swing shadow; winding pauses, never resets |

Adds in Round 1 are Card Knights only (cap 2).

### Round 2 — Paint the Roses (900 HP · adds cap 3) — new attacks

| Attack | Telegraph | Range | Dmg | Tell | Counter |
|---|---|---|---|---|---|
| **Thorn Lanes** | 1,100 ms | 5–40 m | 16 | Claws rake floor, 3 thorn lanes glow before erupting | Stand between lanes; lanes root 1 s if caught |
| **Rose Nova** | 1,200 ms | 0–13 m | 24 | Roses bloom at hem, expanding petal ring telegraph | Leave ring or jump the petal wave; punishes camping |
| **Shuffle Teleport** | 600 ms | 9 m+ | — | Card-shuffle riffle, she flips edge-on and vanishes | Reappears at mid-range flank, never point-blank; listen |
| **Paint Channel** | 900 ms | 10 m+ | heals 90 | Painters rush white roses; she channels, heart bright | Interrupt: heart hits or kill painters; heal never pays if hit |

From Round 2, summons mix in **one HQ Cheshire** (when room ≥ 2) with
the Card Knights. Scepter Volley grows to a 7-heart fan.

### Round 3 — Off With Her Head (1,080 HP · adds cap 4) — new attacks

| Attack | Telegraph | Range | Dmg | Tell | Counter |
|---|---|---|---|---|---|
| **Axe Combo** | 750 ms | 0–8 m | 30 | Chop, wrench, second cross-chop without pause | Dodge twice; only the second stick exposes the heart |
| **Execution Dash** | 1,000 ms | 8–30 m | 32 | Crown candles flare, long red dash lane across arena | Perpendicular dodge; she crashes into throne = stagger |
| **Guillotine Hearts** | 1,300 ms | any | 28 | Heart outlines mark drop zones, shadow shrinks | Keep moving; zones never cover whole arena / checker safe tiles |
| **Mirror Alice** | 900 ms | 8 m+ | 14* | Cracked mirror rises; shadow Alice steps out, cyan eye | Shoot the mirror, not Alice; *decoy shots do no real damage |
| **Cage Yank** | 1,100 ms | any | 20 | Grabs chain, cage ring flashes, chain drags across floor | Leave ring briefly; lock progress kept, Alice warns first |
| **Spiral Volley** | 800 ms | 7–40 m | 13 | Scepter spins; spiral heart stream with one safe gap | Rotate with the gap; do not back into thorn lanes |

14 attacks total across the fight (4 + 4 + 6). Cooldowns run
4.2–24 s (Mirror Alice longest, Axe Chop shortest).

---

## Alice — role, cage objective, lore

**Role:** the rescue objective and the emotional through-line of the
campaign — not a combatant. She never fights; she *warns* (Cage Yank:
"Alice warns first"), she is the cover, the clock, and the prize.

**The cage objective:**
- Cage anchor `QUEEN_CAGE_POS = (6.8, 0, −66.5)` — inside the arena,
  focal right of the ring (moved in 0.15.1 from beyond the wall at
  z −72.6, where nobody could see her). The Queen spawns at (0, −70)
  in front of it.
- The cage hangs at ground + 2.1 m on a 16-link chain. **Each cleared
  round drops it one notch (−0.85 m)**, with a gold/pink burst at the
  heart lock — progress you can *see*, not just a bar refilling.
- Win condition is double: **defeat all 3 rounds AND wind the
  Gearheart Key in the cage ring (20 s charge, pauses — never resets —
  when you step out)**. Charge alone never opens it (`bossGate`).
- On cage-open: cage lowers to the floor, door swings wide, Alice
  steps out and walks 3.4 m toward you over ~2.4 s. Hazards clear on
  death so nothing cheap-shots the rescue beat.
- Her bars block the Queen's heart projectiles — fighting *around*
  Alice is the intended cover play, and the Queen's cage attacks exist
  to punish camping there.

**Lore thread (levels.ts):** Ch.1 steal the Gearheart Key (the Queen
"has been locking dreamers in"; you steal her spare) → Ch.2 Alice's
voice hides in the Codefall signal ("the Queen keeps the key to—") →
Ch.3 the Mother Mushroom's spores reveal the Rabbit Hole → Ch.4
Wonderland: rescue Alice from the Red Queen. leXy on comms, EGO on
tactics. After the rescue, Ch.5 re-weaves Alice's cut thread — the
Queen's damage outlives her. Closing beat: *"Cage open. Alice, meet
the dreamer who stole a key, crossed four worlds, and never once was
late."*

**Design (0.15 redesign, `docs/WONDERLAND-CHARACTERS-0.15.md`):**
Alice B split-half kept — half blonde/blue, half black/black-red —
rounder younger head, bigger somber half-lidded eyes that read at cage
distance (one cyan), tear streaks removed (read as clown paint; one
glistening drop under the cyan eye remains), fewer/thicker/wavier hair
locks, bigger bows, fuller bell skirt. The Queen is her dark mirror:
gaunt porcelain heart-face on Alice's bone structure stretched, hollow
cheeks, heavy-lidded symmetric eyes, small sealed heart lips, **no
teeth, no blush** (0.14's grin/candles read clownish — Chris:
"atrocious"), thin heart-frame crown with silver spikes, near-black/
crimson gown with hearts down a black front panel. Anchors: American
McGee's *Alice*, Burton, and Chris's own concepts. The Mirror Alice
decoy is the same figure palette-swapped to shadow with **one cyan
eye — the tell that she isn't real**; her shots are cyan decoys that
do zero damage. Shoot the mirror, never Alice: the fight's thesis in
one mechanic.

---

## Honest design notes

- **Not AAA, and not pretending.** Both models are procedural Blender
  primitives with rigid bone weights — no sculpted skin, no cloth/hair
  simulation, no facial blendshapes, flat base colours in the GLB.
  Silhouette, palette and face read are the win; a hand-sculpted pass
  (or Chris-supplied GLBs, like the HQ Cheshire) is the next tier.
- **Alice in the cage is procedural-first.** `queenHazards.ts` tries
  `models/enemies/alice-mirror.glb` (scaled to 1.52 m) and keeps the
  procedural ~1.5 m figure on any load failure. Which one a given
  build shows depends on the GLB shipping in that build — verify live,
  don't assume from this sheet.
- **New Queen clips fall back.** Round-transition laugh, stagger,
  thorn cast, rose nova, shuffle, paint channel, axe combo, execution
  dash, guillotine, mirror summon and cage yank are authored clip
  names the brain requests; until each clip lands, playback falls back
  to existing clips. The *logic and telegraphs* are live regardless —
  the floor tells the truth even when the animation is borrowed.
- **Paint Channel heal is wired as an event, not yet as health.**
  The brain emits `heal-channel` (90) and Game toasts the interrupt;
  the hazard module notes the heal itself has no Dummies API yet. So
  today the channel is a pressure/interrupt beat with the roses
  reddening visual — treat the 90 as design intent until the heal
  lands in health.
- **Stale hint text:** the castle section hint in `levels.ts` still
  says "at 66% and 33% she summons her ranks" — that predates the
  3-round redesign (the Great Hall phase hint is correct). Copy fix
  owed; the fight itself is 3 rounds.
- **Numbers are Standard difficulty, placement base 900.** If a future
  placement changes base health, pools scale by 0.8/1.0/1.2 — the
  720/900/1,080 on this sheet follows the current placement.
- **Untested here:** this sheet is read from source + 0.15 screenshots,
  not from a fresh playtest. Spawn visibility, mobile readability of
  telegraphs, and whether Round 3's density is fair on a phone are
  Chris's retest calls.

---

*Sources: `apps/game/src/bots/redQueen.ts` · `apps/game/src/gameplay/queenHazards.ts` ·
`apps/game/src/worlds/linear/enemies.ts` · `apps/game/src/worlds/linear/levels.ts` ·
`docs/WONDERLAND-CHARACTERS-0.15.md` · screenshots `docs/screenshots-0.15/` (copied alongside).
No game code was edited for this sheet.*

**xFactor | planet.X** · https://planet-x.co
