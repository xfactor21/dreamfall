# Testing free unlock (Dec 24, 2026 — 0.24.5)

Chris: end-state limited/pricing stays as designed, but right now for
testing EVERYTHING is free and unlocks by clicking.

- One flag: `TESTING_ALL_FREE_UNLOCK=true` in
  `packages/content/src/index.ts`; `effectiveCoinCost(planned)` = 0
  while on. Flip it to false and all pricing/gating return exactly
  as designed — no other code change.
- Planned prices stay in data, dormant: unlockable avatars, priced
  skins, limited weapons ●2400, grenade types, signature tiers
  ●400/900/1800.
- Free-by-click surfaces: avatars (Loadout + Store), skins (Loadout +
  Store), limited weapons (Store LIMITED section, weapon detail,
  inspect grid, AND Loadout limited row — locked card now clicks to
  unlock free + equip [2]), grenade mods (Loadout + Store picker),
  signature enhancement tiers (in order, Loadout).
- Unlock still records ownership in save.owned / grenades.owned on
  click (not pre-owned), so the click flow is what gets tested.
  Limited loadout enforcement (normalizeLoadout owned gate) unchanged.
- CLAIM EVERYTHING now also claims all grenade types.
- Coins are never deducted while the flag is on; labels read
  "🔓 UNLOCK FREE + EQUIP" / "FREE (testing)".
