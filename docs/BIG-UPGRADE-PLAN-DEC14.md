# DREAMFALL Big Upgrade — Chris feedback Dec 14, 2026

## What Chris asked (interpreted)
1. Assets must be **visible**: skins/guns/enemies as proper 3D assets (GLB), swap-ready folders so Chris can model elsewhere and drop files in.
2. Menu at ~58–60% zoom feel, **no scrolling on entry page**, smaller layout OK. Store split into categories.
3. Campaign ≠ arena with tasks. **Linear A→B COD-style levels**, distinct maps, styled as arena they unlock. Arena = redesigned section of campaign (e.g. clocktower finale → arena centerpiece, bigger surroundings). Bigger arenas eventually.
4. Quick Play = **battle royale**: bots are player avatars (operator skins), fight each other + player, placement/win. Waves = offline Practice mode.
5. Campaign enemies distinct, **3 enemy types per level**, story-driven. Ongoing story, intro/mid/exit cutscenes later as images (Dreamworld style).
6. Rotating gun/animated skin previews, engaging menu.
7. Premium graphics research/best practices. Full Notion update.

## Story spine
The Dream is collapsing into the Wake. EGO (tactics) + leXy (comms) guide X through layers: Clock (time), Void (code), Burrow (life). Each chapter: linear push, finale set-piece, arena unlock = that set-piece rebuilt for BR. Nightmare Monolith is corrupting each layer's heart (Gearheart, Codefall Spire, Mother Mushroom).

- Ch1 Gearheart Run (Clock): South Gate → Gear Forest → Aqueduct → Clocktower defense vs Dream Minions (Gear Grunt, Steam Skitter, Bell Wraith). Unlock Clock arena.
- Ch2 Beat Drop (Void): Data Causeway → Code Rivers → Server Monoliths → Codefall Spire. Enemies: Glitch Imp, Firewall Knight, Null Sniper. Unlock Void.
- Ch3 Shard Run (Burrow): Root Gate → Lantern Hollow → Pond → Mother Mushroom. Enemies: Spore Husk, Root Brute, Firefly Stinger. Unlock Burrow.
- Ch4-6 escalate/remix, boss Nightmare Monolith.

## 5-phase plan (audit gate each)
- P1 Assets: GLB pipeline, manifest, loader+fallback, rotating previews, visible in store/operators.
- P2 Menu: compact no-scroll, store categories, preview stage.
- P3 Linear campaign: sectioned A→B levels, objectives/story beats, 3 enemy types/level, finale→arena mapping.
- P4 BR bots: player-avatar bots fighting each other, placement, kill feed; waves→Practice.
- P5 Graphics/polish: renderer quality (ACES, shadows, fog, post), perf scaler, screenshots, full audit, repackage play+source zips, Notion.

## Asset swap contract
Replace any `.glb` in `assets/models/**` keeping filename; origin at feet/center, +Z forward, meters. Manifest `assets/models/manifest.json` maps id→path. Runtime falls back to procedural if missing.

## Audit Dec14
P1 GLB 39 files + loader/preview wired store/operators. P2 compact no-scroll + store categories. P3/P4 linear+BR **wired live into Game.ts** Dec 14: Quick Play=BR bot lobby, Practice=waves, Ch.1–3 director on separate linear maps (docs/LINEAR-AND-BR.md). Build PASS, audit PASS. Notion DREAMFALL page updated+verified. Honest: procedural GLBs are starter assets, swap 1:1; no multiplayer; phone perf/playtest owed.
