# Campaign audit vs Halo overhead references — Dec 14 evening

References Chris sent: Halo 2 **District** overhead, plus Coagulation,
Infinity, Rat Race, Danger Canyon overheads (Steam guide). We borrow
*layout language only* — no Halo geometry, names, or assets copied.

## What the references teach
| Principle | Halo example | DREAMFALL before | Fix this pass |
|---|---|---|---|
| Readable spine | District main street A→B | S-curve route + ribbon ✓ | kept, ribbon + overhead diagram |
| Loops rejoin ahead | District side alleys, Rat Race ring | topology.ts data only, **no geometry** | partition-wall flank lanes in every section, both ends open, cover + lane ribbon |
| Vertical connectors | District rooftops, Infinity decks | stairs/ramp decks in odd sections ✓ | branch lane beside decks, banner at rejoin |
| Symmetric flank choice | Coagulation/Infinity twin bases | single forced path | lane opposite waypoint = flank or spine choice |
| Landmark finale | Danger Canyon bridge | clocktower/spire/mushroom/cage ✓ | kept; arena = finale redesigned bigger |
| Overhead readability | all: map reads in 3 seconds | route diagram spine only | diagram now draws cyan loops; SVG overheads in docs/screenshots/overhead-ch1..4.svg |

## Findings (honest)
1. **Topology was prose/data, not geometry** — `districtTopology()` existed
   and was tested, but `map.ts` built a single corridor. Chris was right:
   it read as circled arena sections. FIXED: loop lanes are solid geometry.
2. **Banner/terrain GLBs existed but were unwired** — manifest note said
   "not yet wired into runtime loader tables." FIXED: `banner`/`terrain`
   are first-class loader categories, store cards show 3D thumbs, hover
   brings the rotating banner preview, and each campaign section places
   its themed terrain GLB in the flank lane + banner at the rejoin point
   (procedural fallback if a GLB fails — map never breaks).
3. Ch.5–6 remain legacy arena trials/boss — **not linear yet**, unchanged.
4. Enemy placements can sit in the new flank lane (by design — flank
   fights), but no placement is inside a partition wall (wall x=±11,
   placements checked against section data).
5. Gates still gate objectives via director; loop lanes never bypass a
   divider gate (lane ends before the gate wall, rejoin is same-section).

## Rebuild summary
- `worlds/linear/map.ts`: District loop/branch lanes (partition wall +
  trim, lane cover, cyan split/rejoin ribbon), terrain+banner GLB wiring.
- `assets/manifest.ts` + `loader.ts` + `fallback.ts`: banner/terrain
  categories end-to-end (59 GLBs total in manifest, 39 canonical + 20
  supplemental; extras stay nested/unwired by design).
- `ui/App.tsx`: banner CardThumbs + rotating preview; overhead route
  diagram draws loops.
- Overhead SVGs: `docs/screenshots/overhead-ch{1..4}.svg`.

Limits: procedural starter GLBs (swap contract), no navmesh (bots steer),
phone perf/playtest owed, exe unsigned. Not AAA — stylized premium attempt.
