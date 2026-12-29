# DREAMFALL 0.24.26 — Ch.4 visual quality pass

Chris Dec 27 screenshots: (1) Mushroom Arch stems circled —
crowded/pillar-like; (2) boss arena pink floor burying card
covers + croquet hoops, black poles in the arena. Code + tests +
screenshots attempted but blocked (SwiftShader capture
timeouts on shared CPU — see README); parent builds/pushes and
captures. Evidence folder:
`~/workspace/your_files/dreamfall-0.24.26-ch4-quality/`.

## Buried items — root cause + fixes

- **Arena floor:** the generic finale platform solid tops at
  y0.8, but its pink slab *visual* topped at 0.95. Every arena
  prop based at 0.8 (card covers, hoops, throne seat) was buried
  0.15 m; player feet (ground 0.8) sank into the pink. Ch.4 now
  gets a flush checker inlay, visual top **0.81**
  (`WONDERLAND_ARENA_FLOOR_TOP`), pink trim below it. Covers,
  hoops, throne seat, giant card and crown reseated on 0.81.
- **Dais:** old throne dais (top 0.7) sat wholly under the finale
  platform — invisible in procedural fallback. Now a throne step
  on the arena floor (top 1.16, step-up solid, z-69.2).
- **Black poles in arena:** generic terrain-based dressing landed
  inside the castle — geometry landmark pillars at (0,-56) and
  (0,-64), a route lantern, a schematic signpost, SEC-4 zone
  plate, instanced scatter/detail/studs. All now excluded from
  the castle footprint (`inCastle`); test-asserted no landmark/
  signpost in the arena.
- **Courtyard/hall:** card covers reseated on courtyard checker
  top (0.10), hall columns base 0.10.
- **Checker path:** tiles raised (bottom terrain+0.04, was +0.01
  — slope corners buried; no z-fighting) and deck-approach
  samples that floated ~1 m over terrain are skipped. Test
  asserts every tile bottom > terrain+0.005, top < terrain+0.5.
- **Tea river** visual channel narrowed/shifted east so it stops
  slicing through the banquet legs (covert volume unchanged).
- Pickups/covers/enemy anchors audited: pickup rig floats
  +0.85 m over its base, section/flank pickups terrain-based
  outside the castle, Queen/knights ground via physics solids
  (platform top 0.8) — no anchor moves.

## Density (crowding)

- Perimeter: front row 165 + colliders **unchanged** (no-gap
  wall); mid 126→104, back 106→86, back-row scale slimmed.
  Total 397→355.
- Interior forest 34→26 target (21 built incl. tunnel, was 31),
  separation 7.5→9 m, route clearance 6.5→7.5 m, anchor
  clearance 5→6 m, focal clearances around Mushroom Arch
  (11 m), Castle Vista Arch (10 m), west mushroom cluster (9 m).
- Canopy tunnel: 13→17 m spacing, ±7.5→±8.5 m offset, canopy
  r 3.1–4.0→2.7–3.4, raised to 10–13 m.
- Dress-section Wonderland: giant cards 6→4, rose bushes 6→4
  per section; instanced scatter 150→90 with castle/arch
  exclusion.

## Low-poly upgrade (instancing kept)

- Near (front/interior/tunnel) instances: detail-2 displaced
  canopy/hedge blobs, smooth shading (flatShading off);
  far rows keep detail-1 silhouettes. +3 instanced draws.
- Trunks: 7-seg straight cylinders → 12-seg (far 8) tapered,
  root-flared, gently bent, bark tint variation.
- Mushroom stems: cylinders → lathed waist/flare profile
  (18-seg near / 12 far), slimmer (sx 1.6→1.35), stem tints;
  caps: 14×8 hemisphere shells → lathed caps with rolled
  underside lip (24/16-seg).
- Mushroom Arch stems ~30% slimmer with waist curve, 28-seg;
  cap r5.4→5.0 raised, spots flattened 14×10. Castle Vista
  trunks slimmer 28-seg, canopy smooth. West cluster stems
  slimmer 24-seg, caps 28×16. Roses 7×6→10×8, ruins rounded
  boxes, hoops 8×24→12×36, lantern poles/lamps smoother.
- Materials: canopy/hedge roughness + lower emissive, cap
  roughness 0.65→0.55.

## Numbers

- Census (headless, whole Ch.4): **553 total draws** (was 559),
  **404k tris** (was 338k, +19% — spent on near geometry).
  Perf budget unchanged (575).
- Test: `boundary.test.ts` arena-props-on-floor + checker-tile
  clearance + no-arena-poles assertions added.

## Weak spots / honest limits

- Canopy is still displaced-blob stylized forest, not sculpted
  twisted branches; trunks bend but don't corkscrew.
- Giant finale card + throne seat sit behind the modeled hall
  back wall (z-74/-72.6) — reseated but only visible in
  procedural fallback.
- Front colliders still square AABBs (~0.5 m glancing stop).
- No after-screenshots captured (blocker above); shot-mode
  (`?shot=`) now suppresses HUD/loading for clean captures.
  Visual verdict owed from parent/Chris.
