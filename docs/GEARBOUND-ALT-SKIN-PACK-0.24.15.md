# Gearbound alt skin — sheet/prompt pack (0.24.15, verdict owed)

Status: **NOT wired selectable.** The Dec 24 alt-skin image is the only
asset in hand; there is no usable texture/model in the repo to ship as
a skin (checked manifest + assets: Gearbound = `operators/clock.glb`
base v3 only). Per kit standard and the owed verdict, this pack is the
honest deliverable until Chris approves the look and a maker kit lands.

## Sheet spec (one sheet, boxed poses, nothing cut off)
- Front / back / side / 3-4 hero poses of the alt suit, boxed.
- Gear Repeater multi-views (side/top/ADS) + idle/aim holding poses.
- Stats/specs block: base Gearbound v3 (2.04 m, LOD0 53k tris — alt
  must ship LOD1/LOD2, heaviest body in the roster), Time Dilate power
  unchanged, signature Gear Repeater unchanged (skin, not a new kit).
- Palette callouts + material notes (brass/patina vs base), transparent
  solid hero image separate from the sheet.
- Production prompt baked in: rig + clips (Idle/Walk/Run/Jump/Hit/
  Death/Attack + Melee_GearFist/Guard/Victory), WeaponSocket_R,
  LOD budgets, texture ≤1024 WebP, meshopt.
- Audio: maker makes sounds, zipped in kit with triggers (catchphrase
  slots, gear clanks, Dilate sting). No synthesized stand-ins.
- Sheets also filed in the Drive Characters/Gearbound folder.

## Decision needed from Chris
Approve / revise / drop the Dec 24 alt look. On approval: kit lands →
wire as `clock` alt skin (selectable inside Gearbound's panel only,
free in testing), same stats, sheets in Drive, manifest + tests updated.
