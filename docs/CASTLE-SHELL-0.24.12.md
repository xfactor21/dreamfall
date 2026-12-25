# DREAMFALL 0.24.12 — Dark-gothic castle shell

Chris supplied the Wonderland CH4 v1 castle pack Dec 25, 2026
(exterior/hall/causeway LOD1+LOD2, causeway LOD0, docs, .blend).
This is the dark-gothic treatment of the bright modeled castle:
near-black violet stone, oxblood, aged gold, jewel glass, suit
towers/crests, causeway closing the moat gap. It replaces the
procedural castle's visuals; gameplay stays procedural underneath.

## What shipped

- Full pack pulled from Chris's Drive folder
  (wonderland-castle-ch4-v1-review + lods): exterior LOD0
  (61,106 tris, gate_bars/suit_spire clips) / LOD1 (30,552) /
  LOD2 (9,164), hall LOD0 (17,788) / LOD1 (8,894) / LOD2
  (2,642), causeway LOD0 (6,964, drawbridge clips) / LOD2
  (1,002). Meshopt + WebP optimized: ~33 MB raw → 2.2 MB total.
  Suit-spire rotate clip loops; LOD0's own gate-bar group is
  hidden so the procedural retracting bars stay the one set.
- Placed at the pack anchor (0, -0.2, -56), +Z front; the -0.2
  drop puts its courtyard/hall floors on the physics ground.
  Gate lands at z≈-39..-40, hall front z≈-57.6, causeway spans
  z -40.4..-28 over the tea-moat — all matching the procedural
  layout it skins.
- THREE.LOD per piece: LOD0 <45 m, LOD1 <85 m, LOD2 beyond
  (causeway LOD0 <55 m, then LOD2).
- Visual shell only: procedural collision solids, gate solid,
  winch objective, moat volumes and the retracting gold gate
  bars remain authoritative. LOD1/LOD2 exterior geometry has no
  gate bars (verified: gate-zone verts are floor threshold only),
  so the doorway is open and the procedural bars retract in
  front of it exactly as before.
- Procedural castle hides only when exterior+hall both load;
  procedural bridge dressing hides when the causeway loads.
  Any load failure keeps the procedural castle untouched.
- Pack docs in `docs/wonderland-castle-ch4/`; source
  `assets/authored/Wonderland_Castle_CH4.blend` (+ .gz.b64 parts
  for the connector; `cat *.part* | base64 -d | gunzip`).

## Honest limits

- Pack audio (gate/bridge/hall/courtyard WAVs + events.json)
  and COL proxies exist in Drive, not wired — procedural
  collision/audio stay authoritative this pass.
- Drawbridge clips ship but rest pose is lowered, matching
  gameplay; clips are not driven.
- Hall rear extends ~1.4 m past the procedural north wall and
  will intersect rear towers — check visually in playtest.
- Causeway walkable width vs the 7 m procedural bridge solid:
  visual deck is wider (parapets/water); collision unchanged.
- Chris playtest owed: look, gate readability, hall clipping,
  rampart/courtyard alignment vs procedural solids.
