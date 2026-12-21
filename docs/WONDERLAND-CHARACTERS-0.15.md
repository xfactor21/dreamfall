# Wonderland characters — 0.15 Phase D

Chris playtest 0.14.0: Red Queen "atrocious", Alice blocky / not the
Alice we made. Both redesigned in Blender (scripts:
`assets/pipeline/build_red_queen.py`, `build_alice_mirror.py` —
rerun with `QUICK=1` / `FACE=1` env for preview renders; full run
exports the GLB next to the script).

## Design choices

Research anchors: American McGee's *Alice / Madness Returns* (Queen as
Alice's dark mirror — gaunt puppet body, heart motif exaggerated into
tyranny; Alice's blue dress + apron kept but tattered/gothic), Burton
(heart lips, oversized collar), and Chris's own concepts
(`blender-wonderland-dec16/red-queen-concepts/`): Alice B split-half,
cutscene Queen holding caged Alice.

### Red Queen v4 — sinister, not clownish
The 0.14 model failed on the face: huge toothy grin, blush discs,
asymmetric cartoon eyes, birthday-candle crown, ivory card-panel.
v4: gaunt porcelain heart-face (Alice's bone structure stretched —
she is Alice's dark mirror), hollow cheeks, heavy-lidded symmetric
eyes with small red irises, stern arched brows, long straight nose,
**small sealed heart lips, no teeth, no blush**. Crown is now a thin
elegant heart frame with silver spikes + heart drops (candles gone).
Gown near-black/crimson with hearts down a black front panel
(cutscene), ivory card-panel and corset inset removed, roses cut to
black accents. Hair clumps thicker/smoother, collar smaller.
Geometry rounder throughout (20-seg spheres, 12-vert tubes, gentler
decimation). Same rig + clip names (`idle_sway`, `glide`, `axe_chop`,
`scepter_volley`, `summon_off_with_heads`, `cage_tap`, `hurt`,
`death_collapse`) — no code changes needed for playback.
Enemy type now points at `red-queen` asset directly (was
`queen-of-hearts-eye`, swapped only for bosses in dummies).

### Alice v4 — Alice B, not-so-smiley in the cage
Split half blonde/blue + half black/black-red kept (concept B), but:
rounder younger head (wider cheeks/jaw, shorter chin), bigger somber
half-lidded eyes that read at cage distance (one cyan), smaller nose,
**tear streaks + mascara smudge removed** (read as clown paint; one
glistening drop under the cyan eye remains), hair locks fewer/thicker/
wavier (no planks), bigger bows, fuller bell skirt, rounder puff
sleeves. Shadow double: **grin removed entirely**, dimmer slit eyes,
more transparent, pushed further back — a presence, not a sticker.
Same rig + clips (`cage_idle_somber`, `walk_somber`, `mirror_raise`,
`eye_flare`, `reach_bars`, `hurt`, `rescue_drop`).

### Cheshire — HQ everywhere
Chris's `Cheshire_HQ_9_4il0.glb` is THE Cheshire: enemy assetId is
`cheshire-hq`, stock/HQ A/B split and floating labels removed
(`enemies.ts`), and `cheshire-drone.glb` is a byte copy of the HQ
file so legacy references (operator shell, BR cycle, fallback) also
render HQ. Queen summons go through the same path.

### Teapot — second enemy, growing
`WONDERLAND_SPAWN_ORDER` + `teapotPlacement(x,z,wave,tier)` in
`enemies.ts`: Card Knights first, teapot second, Cheshire floating
mixed in anytime. Tiers scale mesh + health (1.0/160 → 1.35/260 →
1.7/400 toward the castle). Placement coordinates belong to
levels.ts — see the Phase D report for the exact additions needed.

## Honest limits vs AAA
Still procedural Blender primitives with rigid bone weights — no
sculpted skin, no cloth/hair simulation, no facial blendshapes,
flat base colours in GLB (procedural variation is render-only).
Silhouette, palette and face read are the win here; a hand-sculpted
pass (or Chris-supplied GLBs like Cheshire/teapot) is the next tier.
