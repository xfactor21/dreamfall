# Campaign topology — Halo "District" pattern (Dec 14)

Top-down reference incorporated: readable main spine A→B, branching
side paths and loops that rejoin ahead, vertical connectors, landmark
finale. Applied in `apps/game/src/worlds/linear/topology.ts`
(`districtTopology`, mirrored per chapter) as the layout contract for
Ch.1–4 and future levels:

- Spine: 5 beats south→north, strictly decreasing z (linear, no
  backtracking through cleared gates).
- Loops in sections 1/3/5: flank/retreat rings rejoining ahead.
- Branch decks in 2/4: stairs up, ramp/bridge down (verticality with
  two routes, never a dead end).
- River branch (section 3): covert low route vs loud bank route.
- Finale landmark north = the small original the unlocked BR arena
  redesigns bigger (COD campaign-section → multiplayer map pattern).

Map geometry (walls/gates/platforms in `worlds/linear/map.ts`) should
be audited against this topology each build; geometry wiring of the
new loop walls is the next map pass — topology + tests land now so
layout intent is code, not just prose.
