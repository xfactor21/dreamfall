# DREAMFALL 0.16.2 — Roster sections + signature upgrades

Chris lock (Dec 21): roster-image characters = **CORE FREE** playable.
Loadout + Store both show three sections:

1. **CORE FREE (9)** — Gremlin, Dream Rookie, Wanderer, Dream Central
   Host, **xFactor (centre, fully masked, no goggles, 1.06× taller)**,
   Keytar Dreamer, Starlight Singer, Wake Surfer, Burrow Scout.
   Owned from the first save; mergeSave grants them to every save.
2. **UNLOCKABLE / PURCHASABLE (4)** — Void Assassin (●1800),
   Clockwork Knight (●3000), Monolith Guardian (●2000),
   Nightmare Husk (●2200). Bought with in-game coins earned playing;
   no real money. Claim Everything promo still grants them.
3. **LIMITED TIME (3)** — Alice B, Card Knight, Chris. Claim free.

## Signature weapon upgrades (not crazy, personal)

3 tiers, pick 1 of 2 mods per tier, bought in order with coins,
switch owned mods free — your signature becomes *your* build:

| Tier | Cost | Choice A | Choice B |
|---|---|---|---|
| 1 | ●400 | Sharpened Dream +8% dmg | Swift Hands 7% faster |
| 2 | ●900 | Extended Dreamcell +25% mag | Steady Hand 25% tighter spread |
| 3 | ●1800 | Signature Surge +7% dmg | Rapid Dream 6% faster, +10% mag |

Bounded caps enforced in code + tests: damage ≤ +16%, fire-rate
≥ 0.87×, magazine ≤ +38%. Damage path and handling path are
different builds, neither strictly stronger. Applies only to the
equipped avatar's signature (slot [1]); secondary/melee/bots stock.
Choices persist per avatar in the save (`signatureUpgrades`),
validated sequentially on load. Effective stats show in Loadout
and apply in Game (damage, rate, mag, spread, projectile splash).

Future (not built): per-signature named mods, cosmetic glow tiers,
secondary-weapon mods — framework (`SIGNATURE_UPGRADE_TIERS` +
`applySignatureUpgrades`) extends without save changes.
