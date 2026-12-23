# DREAMFALL 0.19.0 — Loadout, kits, power-ups, pipeline

## Was the 0.18.2 audit complete?
For campaign progression/soft-locks, yes. For gameplay feel, loadout
UX, roster presentation, sights and power-ups, no — Chris was right
to call that out. This is that audit + rebuild, 4 phases, audit
between each.

## Phase 1 — Loadout shell
Lower navbar in LOADOUT: CHARACTERS / WEAPONS / GRENADES / POWER.
One panel at a time, no endless scroll. Banner always states
"✓ EQUIPPED CHARACTER: X · skin: Y" and, when previewing someone
else, "👀 PREVIEWING Z — not equipped until CONFIRM EQUIP".
Hover no longer swaps the hero. Equip = one atomic update (old
buy+equip could overwrite itself) + green confirmation notice.
Characters: CORE FREE 9 (trailer/promo base) / UNLOCKABLE 4 /
LIMITED TIME 3 (Alice, Card Knight, Chris) — nothing else.
Skins/versions only inside the equipped character's panel:
regular Alice → Dark Mirror ghost; Crimson Heart knight →
Shadow Spade second knight (+Gilded). Both versions playable.
Play/BR select no longer contains a loadout picker — summary +
button to LOADOUT only.

## Phase 2 — Kits + power-ups from scratch
Old generic 6 abilities retired as the equip system. Every one of
16 characters has a signature weapon and ONE signature power [X]
(Gremlin Chaos Bloom, xFactor X Nova, Clock Time Dilate, Alice
Mirror Step Kit, Card Knight Heart Nova, Chris Mic Drop, …).
Campaign always uses your character's power. BR: choose any power
from characters you own (POWER tab), saved as brPowerId.
Alice Mirror Shard Fan: 5 shards (was 4), tighter spread
0.038→0.024, auto fan, 18 mag, gentler falloff — same DPS band,
actually connects. Sight rebuilt as an OPEN mirror ring with five
orbiting shards; nothing filled in the aim point. Generic rear
sight is now two posts with a clear centre.

## Phase 3 — Gameplay/visuals
Per-character tracer + impact colours, Alice mirror-crack cyan
burst + white spark on hit, HUD/power resolution wired
campaign-vs-BR, MeshoptDecoder in one shared GLTF loader factory
(all 4 loader sites).

## Phase 4 — Blender/tools + ship
Blender 4.2.9 headless was already installed:
~/workspace/tools/blender-4.2.9/blender (not on PATH). Best use:
authoring, join/decimate/LOD, baking, preview renders. Not blind
GLB round-trip compression (loses clips/extensions).
glTF Transform optimize (meshopt + WebP ≤1024, no tri loss) A/B'd
on copies, then applied to the 11 served GLBs over 1 MB:
Alice 7.9→1.18 MB, Dark Mirror 7.67→1.11, Queen 2.86→0.87,
xFactor 2.58→0.63, Spade Knight 1.8→0.31; served models
55→26 MB total. All animation clip counts verified unchanged,
validator clean. Pipeline script: tools/optimize-glb.sh.
gltfpack also trialled (Queen 2.8→0.53) — one compressor only,
glTF Transform chosen for structure/extension preservation.
KTX2/Basis is the next texture step (needs loader transcoder).

## Verification / honest limits
437/437 tests, typecheck clean. Not playtested on Chris's PC —
loadout feel, Alice fan, BR power choice are his verdict.
Not pushed/deployed; web stays 0.16.3, Alice-files GitHub tap owed.
Store still lists avatars/skins (discovery), loadout is equip home.
