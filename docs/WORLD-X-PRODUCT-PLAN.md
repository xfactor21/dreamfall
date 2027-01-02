## Build 19 — nav flow fields and embedded spatial audio — 01.02

- WORLD.X + desktop shell v0.1.18-dev · Build 19.
- Five per-material diffuse texture layers are independently textured and blended from normalized vertex weights in both the editor viewport and DREAMFALL runtime ground shader. Runtime JSON includes the authored heightfield, weights and bundled local texture layers; UV tile scale, rotation and offset are retained.
- Navigation adds explicit mesh obstacle flags, gradient-magnitude slope limits, directed polygon adjacency and a shared reverse-Dijkstra flow field with runtime line-of-sight waypoint smoothing for DREAMFALL bots. The editor still bakes a heightfield-derived grid/polygon graph, not a Recast/Detour navmesh; local crowd separation, swept static-solid collision, and safe no-route hold behavior are included; reciprocal-velocity obstacle avoidance and off-mesh links remain future work.
- Audio-zone runtime export now embeds project-local clips (8 MB each / 10 MB total) in validated data URLs. DREAMFALL plays the clips with stereo spatialization, distance rolloff, looping, fade transitions and the existing convolver reverb.
- Mission/AI execution compiles sequential runtime-section nodes and bound objective/encounter/trigger/checkpoint/cutscene/finish nodes into LinearDirector sections. DREAMFALL Dummies consume the shared navigation flow field. Unbound nodes and branching/merged paths are rejected explicitly.
- Build 19 CI is pending; Build 18 main CI passed Linux validation and Windows package smoke-test.

# WORLD.X — Game World Production Studio
Version: 0.1 planning baseline
Date: 01.02
Status: approved build programme; implementation begins on `worldx-editor-foundation-01`

## Current implementation status — Build 18 — 01.02

**Implementation is substantially complete; release validation is in progress.** Current workspace version: `v0.1.17-dev` (Build 18). Repository branch: `worldx-editor-foundation-01`; PR #1 targets `main`.

- **World authoring:** synchronized Perspective/Top/Front/Side views; terrain sculpting and per-material five-layer diffuse texture blending driven by vertex weights; project-local asset references and UV tile scale; themes, PBR materials, lighting, audio-zone authoring.
- **Navigation:** v4 ground-plane bake with walkable cells, directed step-safe edge mask, agent radius/height, slope and step limits, diagonal corner checks, A* route, path smoothing and rectangular world-space polygons. DREAMFALL enemy engage steering consumes the baked edge graph and replans around static authored obstacles.
- **Generators:** five editable map blockouts (arena, linear shooter, stealth, boss arena, hub), six 3D prop/blockout kits, and five HUD layout templates with an interactive preview and versioned JSON export.
- **DREAMFALL runtime:** versioned `worldx-dreamfall-runtime/v1` export includes authored level sections, geometry, mission graph, audio zones and optional navigation. Campaign import applies matching-chapter level/geometry, linear section order and navigation-aware enemy steering. Spatial listener updates run in solo and multiplayer; audio-zone reverb/decay drives the game convolver. Branching mission graphs are explicitly rejected by the current linear campaign director; non-section graph nodes are preserved but not independently executed. Custom imported audio clips remain project-local and are not yet bundled for game playback.
- **Asset pipeline:** GLB/glTF external dependencies are bundled project-locally and resolve on reopen; imported textures/audio/models are registered once; Save As and backups preserve asset bundles; project-relative path and symlink escape checks are covered by tests.
- **CI evidence:** latest fully completed validation run 281 passed desktop path tests, WORLD.X + DREAMFALL runtime/audio/AI tests, WORLD.X typecheck, game typecheck, WORLD.X production build and DREAMFALL production build. Windows package smoke-test is still running on that earlier head; latest v4 navigation/runtime hardening head is queued as run 284 and must pass before merge.
- **Release gates:** verify latest run 284 Windows NSIS + portable + ZIP package and packaged startup smoke test; inspect artifact; run final PR diff/security/data-preservation audit; merge PR #1 to main; then build and inspect the main-branch installer bundle. No production deployment is included.


## Product definition

WORLD.X is a standalone-first, engine-agnostic 3D world and level production environment. It is not a Dreamfall-only map editor and it is not a replacement game engine. Its job is to make the whole world-production loop coherent: block out space, shape terrain, assemble environments, manage/import assets, author gameplay, validate playability, and export a clean package to a target engine.

DREAMFALL is the first integration target and a demanding real-world proving ground. The editor must preserve existing authored placement, level semantics, enemy counts, mission structure, canon flags, and metre-based coordinates unless an explicit edit changes them.

## Evidence from DREAMFALL (repository + project records)

The current repository is materially newer than the older beta notes: main is `6c91d16269f320f0f5b980601f2fde1c1e652bcf`, package version `0.24.28`, and the repo already contains a Vite/TypeScript/Three.js/React game client, Electron desktop shell, asset pipelines, GLB assets, six campaign levels, linear map geometry, placement JSON, schematic/task data, and tests. The game itself has a desktop package; WORLD.X should be a separate workspace app, not a second editor bolted into the player UI.

Key source contracts:
- `apps/game/src/worlds/linear/levels.ts`: level/section semantics, bounds, routes, mission kinds, phases, checkpoints, enemy placements, schematic mapping.
- `apps/game/src/worlds/linear/schematic.ts`: SEC-1..4 tasks, landmarks, bosses, unlockables, relic grants and traversal requirements.
- `apps/game/src/worlds/linear/ch4-wonderland-placement.json`: authored metre-based layout with typed items, layers, canon flags, section IDs, route points, enemies, zones, cover, secrets and asset subtypes.
- `apps/game/src/worlds/linear/geometry.ts` and `map.ts`: procedural world footprint and rendered geometry/props/physics.
- `apps/game/src/assets/loader.ts`, `manifest.ts`, `optimize.ts`, `tools/validate-assets.mjs`: existing GLB loading, manifest and optimization/validation pipeline.
- `apps/desktop`: Electron wrapper and Windows packaging precedent.

Important design constraint: placement JSON is not the whole rendered map. The game also derives geometry and gameplay systems procedurally in TypeScript. WORLD.X therefore needs a versioned canonical scene document plus import/export adapters; it must not pretend that changing a visual marker automatically changes every game runtime system.

The Dreamworld product bible describes a mobile-first, short-session, directed rail-shooter with fair/readable encounters, authored pacing, and no open-world or procedural-level-generation requirement for that game. WORLD.X is a broader product, but the Dreamfall adapter must respect the game's authored route and pacing rather than force an open-world workflow.

## Competitive research and product decisions

| Tool | Proven strength | Gap/opportunity for WORLD.X |
|---|---|---|
| Unreal Engine 5 | Broad integrated world-building stack: terrain, foliage, modeling, PCG, World Partition/Data Layers, visual scripting and navigation | Powerful but broad and engine-centric; WORLD.X should make common world-authoring tasks more discoverable and provide an engine-neutral project model. |
| Unity | Mature terrain, ProBuilder, foliage, navigation and visual scripting ecosystem | Strong within Unity; WORLD.X differentiates with standalone authoring and portable canonical scene data. |
| TrenchBroom | Fast spatial editing, 3D + up to three 2D views, brush/face editing, snapping, undo/redo, linked groups, issue browser and engine launch hooks | Brush-centric workflow; WORLD.X needs entity/asset/terrain/gameplay authoring and native modern mesh workflows. |
| Godot GridMap | Reusable mesh-library placement with collision/navigation support | Grid-oriented modular assembly; WORLD.X should include freeform placement, terrain, gameplay logic and richer asset pipeline. |
| Houdini | Procedural tools for terrain, landscapes, vegetation, automation and reusable technical-art workflows | Deep procedural power with a steeper technical-art orientation; WORLD.X should expose procedural tools as approachable recipes first, graphs later. |
| Gaea | Node-based terrain generation, erosion/simulation, tiled builds, regions, mesh and map exports | Specialist terrain generator, not full mission/encounter/world editor; integrate/export terrain rather than recreate every geological solver immediately. |
| World Creator | Real-time terrain sculpting, erosion, materials, scattering, layers/nodes, project history and engine/DCC bridges | Specialist landscape tool; WORLD.X should deliver playable world context and gameplay-aware placement alongside terrain. |
| O3DE | Entity/prefab level authoring, component separation between editor/runtime, asset pipeline and modular engine | Full engine stack; WORLD.X should remain a focused standalone authoring product with adapters, not become a full runtime engine. |

### Research conclusions

1. Do not compete with Unreal/Houdini/Gaea on every advanced system in v1. Win on a coherent, approachable workflow spanning level layout, asset library, gameplay authoring and validation.
2. Adopt proven editor ergonomics: persistent scene hierarchy, context-sensitive inspector, transform gizmos, snapping, multi-view/orthographic modes, command search, unlimited undo/redo, layers, isolation, grouping and autosave/recovery.
3. Terrain should be non-destructive and layered. Begin with sculpt/paint and rule-based scatter; later add node graphs and tiled streaming.
4. Asset import must be explicit and robust: source file, preview, scale/origin, materials, texture dependencies, collision, LOD, licensing/provenance, optimized runtime derivative and validation report. The first desktop slice now copies self-contained GLB files into a project-relative assets folder and records them in assets/worldx-assets.json; dependency bundles, thumbnails, conditioning and complete validation remain open.
5. Gameplay is a first-class layer, not metadata hidden in a generic object inspector: routes, sections, objectives, waves, enemies, patrols, spawn volumes, triggers, checkpoints, boss gates and mission graphs.
6. Validation should be continuous and actionable: broken references, out-of-bounds placement, unreachable objectives, navmesh holes, missing collision, overlap/occlusion, excessive draw calls/triangles, texture budgets and target-platform constraints.

Research references:
- TrenchBroom manual: https://trenchbroom.github.io/manual/latest/
- Unreal PCG + World Partition: https://dev.epicgames.com/documentation/unreal-engine/using-pcg-with-world-partition-in-unreal-engine
- Gaea feature overview: https://docs.gaea.app/using/features.html
- Houdini game development: https://www.sidefx.com/industries/games/
- Houdini terrain: https://www.sidefx.com/products/houdini/world-building/terrain/
- World Creator features: https://www.bitethebytes.com/products/world-creator/features
- O3DE level authoring: https://www.docs.o3de.org/docs/learning-guide/tutorials/environments/create-a-level/
- O3DE editor: https://docs.o3de.org/docs/welcome-guide/tours/editor-tour/
- Godot GridMap: https://docs.godotengine.org/en/stable/classes/class_gridmap.html

## Product experience and navigation

### Landing / project hub
- Brand: WORLD.X with planet.X visual language — dark graphite surfaces, hot pink/violet/cyan spectral accents, precise X-glyph motif, clean typography and restrained glass/metal details.
- Primary action: Open Project. Secondary: New World, Import World, Recent Projects.
- Project cards show preview, name, engine target, modified date, world count and health state; no decorative metrics without data.
- New Project wizard: blank world, template, or import existing game; choose metres/units, target profile and asset root.

### Editor shell
- Top bar: project/world breadcrumb, save state, undo/redo, playtest, validate, export, command search.
- Left rail: World, Terrain, Build, Assets, Gameplay, AI & Navigation, Materials, Lighting, Audio, Validation.
- Centre: real-time 3D viewport with perspective and orthographic layouts, gizmos, snapping, selection, measurement, bookmarks and camera presets.
- Left dock: scene hierarchy, collections/layers, filters and visibility/lock.
- Right dock: context inspector with Transform, Mesh, Materials, Collision, Gameplay, Tags and Metadata tabs.
- Bottom dock: asset tray, timeline/mission graph, console and validation results; collapsible and workspace-specific.
- Workspace presets: Layout, Environment Art, Gameplay, Lighting, Review.

### Core interaction model
- Select / move / rotate / scale; world/local axes; numeric transform entry; pivot/origin controls.
- Multi-select, duplicate, group, parent, lock, hide, isolate, align, distribute, snap to grid/surface/vertex.
- Undo/redo as command transactions; non-destructive edits; autosave checkpoints and recoverable crash journals.
- Drag asset from library to viewport; click-to-place and brush/scatter modes; replacement that preserves references and authored metadata.
- Command palette and contextual right-click actions; consistent keyboard shortcuts with remapping.
- Every tool supports a visible preview, clear commit/cancel, and an undoable result.

## Canonical project model

WORLD.X owns a versioned, engine-neutral scene graph. A project contains worlds; worlds contain collections/layers and entities; entities may reference reusable asset definitions and carry typed components. Gameplay objects are explicit component types. Coordinates are metres, right-handed, Y-up; adapters convert source-engine conventions.

Minimum entity fields: stable id, name, kind, transform, parent/collection, asset reference, visibility/lock, tags, bounds, provenance, and typed components. File references are relative to the project root. Unknown fields must round-trip unchanged. Migration is explicit and tested.

DREAMFALL adapter v1 must round-trip:
- level id/title/theme/bounds/start/finish/route;
- section IDs, ordering, kinds, waypoints, checkpoints, gates, par times, story beats;
- enemy placements, type IDs, waves, trickle timing and spawn transforms;
- objective/task schematic mapping, boss, unlockable and relic grant semantics;
- placement item IDs/types/layers/subtypes/section IDs/canon flags/rotation/dimensions;
- asset references and stable IDs.

No silent lossy export. Unsupported source features appear in a compatibility report and remain preserved in adapter metadata.

## Build programme

### P0 — Foundation + first vertical slice (current)
- Separate `apps/worldx` workspace application; keep game player, game engine and WORLD.X editor boundaries clean.
- Branded project hub and editor shell.
- Three.js viewport with orbit/pan/zoom, grid, axes, selectable objects, transform inspector, primitive placement and GLB/glTF import.
- Scene graph, selection, undo/redo, dirty state, local project save/open, JSON import/export.
- First DREAMFALL placement importer for the Ch.4 Wonderland placement schema; preserve unknown fields and canon flags.
- Automated schema and round-trip tests; no edits to game runtime files in this phase.

### P1 — Real map authoring
- Top-down/orthographic editing, route spline editor, sections/gates/waypoints/checkpoints, placement handles, multi-select and snapping.
- Gameplay palette: enemy/spawn/wave, objective, trigger, pickup, secret, boss, cover, zone and mission marker.
- Inspector forms backed by the canonical typed schema; validation of bounds, duplicate IDs, orphan section references and mission completeness.
- Export to DREAMFALL placement JSON with semantic diff and no-loss round-trip proof.

### P2 — Asset management + world assembly
- Asset browser with thumbnails, tags, search, collections, dependency tracking and duplicate detection.
- Import GLB/glTF first; add OBJ/FBX/USD/USDZ/STL/PLY through vetted import adapters where licensing and runtime dependencies allow.
- Asset conditioning: origin/scale, material/texture checks, mesh stats, collision proxy, LOD audit, texture compression and optimization queue.
- Image-to-3D provider adapter: reference image → generated mesh → retopology/cleanup → UV/PBR → collision/LOD → GLB preview. Clearly label generated geometry as draft until QA passes. Provider credits/API costs require explicit approval before use.

### P3 — Environment production
- Layered terrain sculpt/paint, material masks, foliage/prop scatter, spline roads/rivers, water, modular architecture, lighting, sky, fog, weather and audio zones.
- Procedural recipes with deterministic seeds, editable parameters and bake/preview distinction.
- Streaming/chunking, instancing, LOD and occlusion tools.

### P4 — Gameplay + AI/navigation
- Visual mission graph, encounter/wave authoring, patrol spline/waypoint authoring, behavior presets, spawn budgets and boss phases.
- Navmesh bake/preview, cover/LOS analysis, traversal connectivity and reachability tests.
- Runtime preview harness and target-specific export adapters.

### P5 — Production readiness
- Performance profiler and budgets; asset validation; broken-reference checks; project recovery; accessibility; keyboard remapping; docs/tutorials.
- Windows standalone packaging first; macOS/Linux after validation. Optional web preview, not a dependency.
- Plugin/adapter SDK, version migration, extension points and reproducible builds.

### P6 — DREAMFALL production integration
- Use a copied/imported project fixture first; never overwrite live game content on import.
- Reconcile authored JSON with procedural TypeScript geometry and runtime gameplay hooks.
- Export a reviewed semantic diff; run Dreamfall QA, typecheck, asset validation, build and playtest.
- Push only after the editor milestone is green; production deployment is a separate milestone and only when the plan's release gate is met.

## Release gates / definition of done

- No data loss on import/edit/export; stable IDs and unknown-field preservation.
- All editor operations undoable; save/reopen retains exact authored state.
- Viewport remains interactive with representative Dreamfall asset and map fixture.
- Tests cover schema, serialization, migration, adapter round-trip, selection and commands.
- Accessibility: keyboard-first navigation, visible focus, high contrast labels, scalable panels.
- Windows package opens a project without requiring a browser or network.
- Performance measured on real project fixtures; publish actual metrics, not guessed targets.
- Production deployment only after build, QA, smoke test, package test and project-specific playtest sign-off.

## Non-goals for first release

- Replacing Blender as a full modelling/rigging DCC.
- Replacing Unreal/Unity/Godot runtime engines.
- Recreating Houdini's entire procedural graph system or Gaea's geological simulation suite.
- Guaranteeing production-ready 3D geometry from a single image without human cleanup.
- Silent mutation of existing Dreamfall source data.
