# DREAMFALL 0.19 — Expert 4-Phase Overhaul (Chris, Dec 22 2026)

Honest answer first: the 0.18.2 audit was thorough for campaign
progression/soft-locks, NOT for gameplay feel, loadout UX, roster
presentation, weapon sights, or power-ups. Those are this overhaul.

## Phase 1 — Loadout shell (no endless scroll, absolute equip)
- Lower navbar inside LOADOUT: CHARACTERS / WEAPONS / GRENADES / POWER.
  One panel at a time; page does not stack every section.
- Characters: three sections only — CORE FREE (trailer/promo base 9),
  UNLOCKABLE (4), LIMITED TIME (Alice, Card Knight, Chris).
- Preview ≠ equipped, said out loud: hero banner shows
  "EQUIPPED: X" vs "PREVIEWING: Y — not equipped" + one big
  CONFIRM EQUIP button. Equip shows a confirmation toast/banner and
  the equipped card locks with ✓ EQUIPPED. Hover no longer swaps hero
  silently (tap to preview).
- Skins appear ONLY after equipping that character, in that
  character's own panel: Alice (regular) → Dark Mirror ghost skin;
  Card Knight Crimson Heart → Shadow Spade (second knight Chris
  supplied) + Gilded. Both knights playable, both Alices playable.
- Remove loadout picker from Play/BR select screen; summary line only,
  pointing to LOADOUT tab.
- Fix buy+equip double-setState race.
Audit: typecheck, roster/skin tests, no-scroll panel test by inspection.

## Phase 2 — Character kits: signature weapon + signature power
- Every character: designed signature weapon (identity, tradeoff,
  open sight picture, unique hit effect) + ONE signature power [X].
- Alice Mirror Shard Fan rebuilt: stronger, open mirror-ring sight
  (nothing filled in the aim point), deranged dream effects —
  shards split/refract, mirror-crack hit feedback, echo afterimage.
- Power-ups from scratch: old generic 6 abilities retired as the
  equipped system. Campaign: your character's power, always.
  BR: choose any power from characters you own/unlocked.
Audit: balance tests (TTK/DPS bands, no one-trigger kills), sight test.

## Phase 3 — Gameplay + visuals of kits
- Implement signature powers in Game (damage/heal/slow/decoy/matter/
  beat families re-skinned per character with unique numbers/FX),
  HUD shows character power name, BR power choice wired from save.
- Weapon viewmodel emblems open-ring (no filled discs in ADS),
  per-character muzzle/hit glow colors.
Audit: full test suite, campaign/BR start paths.

## Phase 4 — Blender/tools pipeline + ship
- Blender 4.2.9 headless already installed:
  ~/workspace/tools/blender-4.2.9/blender (not on PATH).
  Use for authoring/join/decimate/LOD/renders, NOT blind GLB
  round-trip compression (loses clips/extensions — Hatter precedent).
- Install gltfpack + @gltf-transform/cli globally, A/B on copies
  (alice-b texture-bound, red-queen geometry, hatter named nodes),
  wire MeshoptDecoder into one shared loader before shipping any
  compressed GLB. Texture pass Alice ≤1024 WebP interim, KTX2 later.
- Version bump 0.19.0, full tests, portable EXE only, plain-words
  explanation. Not pushed/deployed without Chris (Alice tap owed).
