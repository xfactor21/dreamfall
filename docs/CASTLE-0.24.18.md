# DREAMFALL 0.24.18 — updated dark-gothic card castle wired in

Chris said wire it in (Dec 26, 2026). Source kit v0.3.0
(`Castle_3D_main_11_t48l.zip`, unpacked
`dreamfall-wonderland-pack/assets/card-castle/`): dark-gothic rework
of ch4-05b at the same anchor (0,0,-56), entrance +Z. It replaces
the 0.24.12 modeled shell under the same 8 asset ids; procedural
castle/collision/gate logic remains the fallback underneath.
Wonderland 59-item placement canon, teapot, roster/limited status,
testing mode, co-op and Halo controls untouched. Web not deployed
(stays 0.16.3). Dreamworld frozen/untouched. Not AAA — stylised
supplied models, Chris playtest is the verdict.

## What shipped

Optimized with glTF Transform: meshopt + WebP, texture cap 1024,
no simplify, flatten/join/prune/palette/instance OFF so nodes,
clips and sockets survive (147/110/55 exterior nodes, 45/39/28
hall, 16/9 causeway). Cap 1024 not 2048: the stone/roof maps are
tiled PBR (TEXCOORD repeats past [0,1]), not unique detail; 2048
cost +340 KB (+35%) on exterior LOD0 alone for no authored detail
gain. Causeway LOD1 (2,052 tris) is not shipped — the existing id
set has causeway LOD0 + LOD2 only, same as 0.24.12.

| Piece | Draw tris LOD0/1/2 | Raw kit → shipped | 0.24.12 shipped |
|---|---|---|---|
| Exterior | 60,642 / 27,340 / 2,622 | 5,116,364+2,345,096+289,684 → 1,001,412+689,432+127,012 | 716,300+574,596+172,756 |
| Hall | 19,509 / 9,693 / 2,305 | 2,498,540+1,137,180+217,228 → 433,120+367,152+91,328 | 219,260+161,840+98,332 |
| Causeway | 6,700 / — / 474 | 1,637,212+111,628 → 220,436+51,468 | 172,576+78,640 |
| **Total** | | **13,352,532 → 2,981,360** | **2,194,200** |

Net +787,160 B (+36%) over the 0.24.12 shell for the taller,
denser castle. Manifest triangle counts are lower (unique meshes
after dedup — chandeliers/banners share): exterior
60,534/27,232/2,622, hall 14,001/7,593/2,305, causeway 6,700/474;
unit-tested exactly. `.gz.b64` encoded copies regenerated for all
8; `tools/generate-assets.mjs` re-run (one unrelated regen artifact,
`assets/models/operators/gremlin.glb`, restored untouched).

Versus the two previous castles:

- **Integrated 0.24.12 shell** (replaced): exterior
  32.36×36.36 m, 17.2 m tall, 61,106/30,552/9,164 tris; hall
  29.29×17.13 m, 14.6 m; causeway carried unwired
  `drawbridge_raise/lower` clips. Only `suit_spire_rotate` was
  wired, LOD0 only, LOD switch [0,45,85], shell dropped −0.2.
- **Bright tall castle held in 0.24.17**: 36.4 m bright colorway,
  held as a creative call against the dark shell. This kit is that
  tall silhouette reworked dark-gothic (near-black violet stone
  #17101F/#21162B, oxblood roofs, antique gold), so the height now
  reads as the Red Queen's castle instead of fighting it.
- **This kit**: exterior 35.98×39.98 m, 31.3 m to the suit spires,
  curtain walls 27 m/h12, towers r3.25/h16 at (±13,−40)/(±13,−70);
  hall 26.0×12.88 m, 12.16 m; causeway x±3.5, z−40.4..−35.5 deck,
  chains to z−27.8. Floors authored y0.02 (courtyard) / y0.04
  (hall), so the LOD group now sits at y=0, not −0.2.

## Wiring

- **LOD distances** [0,25,60] exterior+hall (kit manifest; LOD2 is
  2.6k/2.3k tris so the far switch is cheap). Causeway keeps
  [0,55] — LOD0 is only 6.7k tris and the chains read at range.
- **Per-LOD mixers**: LOD0+1 both run `suit_spire_rotate` +
  `banner_sway_P` loops (exterior) and `chandelier_sway_P` (hall),
  so crossing the 25 m swap never pops a sway phase. LOD2 ships
  no clips.
- **Gate bars: modeled wins.** The kit bars sit in every exterior
  LOD at the exact gate solid (z−40, y0..5, 4.4 m wide), so the
  procedural gold bars hide when the exterior loads and remain
  only as the no-GLB fallback. `gate_bars_retract` plays one-shot
  clamped on both LOD0+1 when the drawbridge phase completes
  (phase≥1, the same trigger that removes the gate solid);
  `gate_bars_drop` plays on section reset (`resetObjectives`,
  internal-gate restore only — entering the next section does not
  drop bars behind the player). Loading after the phase already
  completed snaps to the retracted pose. LOD2's clipless
  `gate_bars` node is lerped by the same state machine (kept
  unmerged by a name exemption in `assets/optimize.ts`), so the
  gate state still reads past 60 m. No double bars in any state.
- **Collision**: procedural base kept. COL solids adopted only
  where the mismatch was obvious — side walls (x±12.1..13.5,
  z−66.75..−43.11, h12; the modeled face is 1.6 m inside the
  procedural solid), causeway parapets (x±3.35, z−38..−35.5,
  top 1.1), and hall-front spans reshaped to COL (x3.4..12.1) so
  the modeled 6.8 m doorway has no invisible strips. The rampart
  walkway strip shifted inward (centre x±12.8) so its 1 m lane
  stays clear of the new side solid; turret-stair flank route
  preserved. Hall column solids relocate onto the modeled columns
  (x±7, `CASTLE_HALL_COLUMN_SOLIDS`) only when the hall shell
  loads — fallback keeps its own columns/solids paired. Canon
  spawns never move: cage (6.8,−66.5), Queen (0,−70), hall knights
  (±6,−62) and rampart knights (±6,−38.1) all clear every adopted
  solid (unit-tested + spawn/traversability audit).
- **Double geometry**: procedural courtyard checker hides with the
  exterior; hall floor/beams/chandeliers/columns/dais/throne-card
  hide with the hall. Hedge lanes, card cover, winch and the
  hall/courtyard point lights stay (gameplay + dark-crush relief).
  Everything hideable is marked `noBatch`: the static batcher was
  baking the procedural castle into merged groups, so the 0.24.12
  shell's hide-originals step hid nothing — the purple procedural
  castle stayed merged-visible inside the modeled shell. (Same
  pattern likely affects the tea-table procedural hide; flagged,
  not fixed here.)
- **Audio** (tea-party pattern): 13 of the kit's 44 WAVs converted
  to MP3 (96 kbps) in `public/sfx/card-castle/` — gate-unlock,
  gate-open, chain-rattle, bridge-groan (×3 variants each) fire at
  the courtyard phase trigger at the gate/bridge, synth
  `bridge-lower` kept as the not-yet-decoded fallback; hall
  ambience loop fades by distance inside the great hall
  (z<−57). Kit `events.json` sub-timings (unlock 0 s, open/chain
  0.2 s) collapse to the single phase trigger — no clip-event
  audio system exists yet. The other 31 WAVs (slam/clang/steps/
  bell/thunder/torch/war-horn/wind/hall-door/chandelier) are held
  unwired in the kit; voice slots are empty (slot-only).

## Weak points / risks (honest)

- **31.3 m spires** tower over 12 m walls / 16 m towers; the suit
  crests sit at y25.15. Silhouette is dramatic but may read
  top-heavy from the winch ring — Chris verdict ask. Shadow camera
  span (54 m) and fog (55–190 m) already cover it.
- **Causeway has no drawbridge clip** (kit ships none; the old
  shell's raise/lower clips were never wired either). The deck is
  static-down through the winch phase; only the gate bars move.
  Bridge-groan audio sells a motion that does not happen.
- **LOD2 has no clips**: suit spires, banners and chandeliers
  freeze past 60 m (gate bars still lerp). At that range the
  castle is mostly silhouette; acceptable, not invisible.
- **Dark crush risk**: near-black stone (#17101F) + oxblood roofs
  in a violet-fog chapter, and a 12 m hall interior. Procedural
  hall/courtyard point lights were deliberately kept, but the
  hall may still read murky on the tablet — first playtest check.
  No material/light changes were made blind.
- Queen grounds on the procedural dais top (0.7), 0.2 m under the
  modeled dais step top (0.9, her `queen_spawn` socket height) —
  slight foot sink on the steps. Dais COL was not adopted (cage/
  Queen proximity); revisit only if it reads in playtest.
- Modeled turrets bulge to x±16.25, past the procedural south/
  side solids (x±14.5): the turret flanks are walk-in by ~1.7 m
  at the corners. Turret COL squares were not adopted (they would
  swallow the rampart/stair flank route); containment still holds
  — no route into the courtyard opens.
- Turret stairs + rampart strip solids remain invisible geometry
  under the modeled shell (pre-existing since 0.24.12; the kit
  has no stairs). The flank route works, it just has no visible
  steps. Maker ask: stair/rampart geometry in a future kit.
- Manifest bounds for exterior LOD0/1 report y −5.94..31.3: the
  generator ignores parent transforms (suit-spire children), so
  the min is an artifact. Bounds drive no terrain runtime logic.
- Hall ambience is gated by player z, not a true zone volume;
  standing in the doorway (z −57..−58) starts the loop early.
  Gate-drop has no sampled slam (reset has no audio hook).

## Verification

- glTF Transform validate: all 8 optimized GLBs, no errors
  (info only: empty socket nodes, meshopt extension).
- `tools/validate-assets.mjs`: 86 GLBs valid incl. three.js
  GLTFLoader parse; manifest complete.
- Typecheck clean: game, server, content, protocol, sim, ui-kit
  (pnpm not on PATH in this VM; ran the same `tsc -p` per package).
- Vitest full suite: 509/509 passed (42 files), including the
  spawn/traversability + containment audits with the adopted COL
  solids, and new castle assertions (manifest clips/tris, audio
  cue table, column-solid canon clearance, doorway gap). Linear
  suite re-run after the `noBatch` fix.
- `tools/audit.mjs`: AUDIT PASS. `tools/mp-smoke.mjs`: MP SMOKE
  PASS (LAN discovery unverified in this VM, as before).
- No EXE/APK build, no push, no deploy, no Drive/Notion in this
  pass — parent/coordinator next. Chris playtest still owed:
  spire silhouette, hall dark-crush, gate retract/drop feel,
  sampled gate audio levels, LOD swap at 25/60 m.
