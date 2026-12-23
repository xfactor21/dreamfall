# DREAMFALL 0.20.2 — Hex/weapons polish + all-character upgrade pass

Sheets: `~/workspace/your_files/dreamfall-polish-0202/`
(01 base 7, 02 unlockable+Chris, 03 weapons). Includes 0.20.1.

## Hex + weapons (0.20.1, carried in)
Hex brighter violet, glowing X eyes/chest, pauldrons, strap+vials,
split coat/scarf glow tips, twin big daggers, back daggers.
13 small/flat weapons thickened/brightened (Void Needle, Nightmare
Sword, Monolith Lance, Glitch SMG, Prism Beam, Obsidian, Dread Talon,
Starlight Aria, Channel Zapper, Mirror Fan, Axes, Chaos Sparkler,
Dream Popper); sheet camera side-profile.

## All characters (0.20.2)
Every Blender character (base 7, unlockable 6, Chris; Alice/Dark
Mirror + Shadow Spade supplied models unchanged) got an upgrade pass
in `tools/blender-redesign-020.py: upgrade()`: shoulder pauldrons +
studs, knee guards, boot glow, wrist bands, belt+buckle, chest trim V,
plus tailored signature extras — Mischief star clips/shoe wings/
antenna, Gearbound pipes/steam/gauge, xFactor hood rim/belt chain,
Wanderer lantern/boot cuffs, Rockfall crystals/core, NeonKeys zipper/
orb ring/headphones, Rookie vest/pouches/cap X, Host buttons/feather/
cane, Singer necklace/pendant/hair stars, Surfer chest X/fin/gauge,
Burrow cap rim/scarf/lantern, Nightmare core/tail/elbow spikes,
Chris neckline/pendant/mic/cuffs.

## Verification / limits
443/443 vitest (run at 0.20.1 state; character GLB swap only after),
game build clean, served GLBs meshopt-optimized. Stylised primitives,
not promo-poster detail; BR bots still procedural rig. Not playtested
on Chris PC, not pushed/deployed (web 0.16.3, Alice tap owed).
