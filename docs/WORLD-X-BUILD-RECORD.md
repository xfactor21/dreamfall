## Current implementation status — Build 19 — 01.02

**Build 19 implementation is committed; release validation is pending.** WORLD.X and its Windows desktop shell are v0.1.18-dev. Changes are on `worldx-build19-release-gates` for CI and review before merge.

- **Per-material terrain:** five independent diffuse texture slots, project-local assets, independent UV tile scale, and normalized per-vertex paint weights are rendered by the editor and DREAMFALL runtime terrain shaders. Runtime export embeds the heightfield, blend weights and local texture assets; DREAMFALL builds its ground mesh from the authored heights and blends all five layers with UV rotation/offset support. Existing colour-palette fallback remains for untextured layers.
- **Navigation:** editor bake now uses gradient-magnitude slope checks, explicit mesh `navObstacle` blocking, step-safe directed edges, A* path generation, path smoothing, rectangular polygon adjacency and per-polygon neighbor links. DREAMFALL AI now uses a cached reverse-Dijkstra flow field shared by agents pursuing the same target cell instead of one BFS per bot, line-of-sight waypoint smoothing, short-range local crowd separation, and swept collision against static solids. Agents now hold position when the baked graph reports no route rather than reverting to direct wall-seeking movement. Current production scope is single-layer heightfield navigation; stacked multi-level surfaces, off-mesh links and reciprocal-velocity avoidance are not included.
- **Spatial audio:** runtime JSON embeds project-local terrain textures and audio clips (8 MB per file / 10 MB combined) as validated data URLs. WORLD.X can import the runtime file, preserve the heightfield, material layers, audio zones and mission graph, and re-export without duplicating base64 payloads in placement data. DREAMFALL's Campaign importer stores large runtime bundles in IndexedDB, avoiding localStorage quota limits. The game decodes audio locally and plays it through a spatial stereo panner, distance attenuation and the existing convolver reverb bus; listener pose updates each frame and zone transitions fade clips.
- **Mission / AI runtime:** WORLD.X runtime import feeds edited sections, geometry, spawn placements, navigation and audio zones into DREAMFALL's LinearDirector, Dummies and audio engine. Mission graph now executes sequential runtime-section nodes plus bound objective/encounter/trigger/checkpoint/cutscene/finish nodes as real LinearDirector sections. Bound encounters create enemy placements; cutscenes emit entry beats; trigger/checkpoint steps use bound world coordinates. Unbound nodes, branches and merged paths are rejected explicitly.
- **CI:** Build 19 Linux validation passed on run 206: WORLD.X + DREAMFALL unit tests, TypeScript typechecks and production builds. Windows NSIS/portable/ZIP packaging and packaged startup smoke-test are running on run 206; the artifact still needs inspection. Two follow-up changes (embedded-texture removal tests and degree-based audio-zone rotation) are queued for a final CI run.
- **Release gates:** validate the Build 19 CI, inspect the Windows artifact, verify the latest runtime JSON import with embedded terrain/audio, test navigation and mission execution in a real DREAMFALL session, and complete final data-preservation/security review. No production deployment is included.

## Build 18 — terrain layer blending, navigation and runtime integration — 01.02

- WORLD.X and the Windows desktop package are now v0.1.17-dev; Build 18 (dev).
- Terrain materials now support independent project-local texture references and UV tile scale. The terrain shader blends up to five diffuse layers using normalized per-vertex material weights, preserving vertex-color palette fallback for untextured layers.
- Navigation upgraded to A* with agent radius, agent height, slope and step-height constraints, no diagonal corner cutting, path smoothing, and a step-aware rectangular polygon bake. Export schema is now `worldx-navigation-grid/v3`.
- Added starter map generators (arena, linear shooter, stealth, boss arena, exploration hub), editable prop/blockout kits (cover, gothic gate, sci-fi control point, bridge, crate stack, lamp post), and versioned HUD layout JSON generators (arena shooter, tactical, objective, boss, minimal).
- DREAMFALL runtime interchange is versioned as `worldx-dreamfall-runtime/v1` and now includes the authored mission graph and audio-zone metadata. DREAMFALL's campaign builder accepts the authored chapter geometry, and the game imports the runtime JSON from the Campaign screen for the matching chapter. Sequential mission graph order is applied; branching graphs are rejected because the current DREAMFALL campaign director is linear.
- DREAMFALL's existing spatial audio engine now receives listener position every frame in solo and multiplayer. WORLD.X audio-zone reverb/decay metadata changes the runtime convolver while the player occupies an authored zone.
- Fixed asset-registry persistence so imported texture/audio/model assets are registered at import time and survive Save As and project backups; removed duplicate registry writes from the Electron handler. Added a regression test for terrain texture registry preservation.
- Build 18 has not yet passed CI. Windows packaging and hands-on runtime acceptance are pending. Imported custom audio file playback is not yet bundled into DREAMFALL; the runtime integration currently applies spatial listener and procedural reverb-zone behavior.

## Build 17 — terrain texture and UV authoring — 01.02

- WORLD.X and the Windows desktop package are now v0.1.16-dev; Build 17 (dev).
- Added project-local PNG, JPEG and WebP texture import into the shared asset registry.
- Terrain heightfields now generate UVs and can load an attached project-relative texture while retaining the existing blended vertex-color material weights.
- Terrain inspector exposes UV tile scale, rotation and X/Y offsets; values and asset references are validated and persisted in the world document.
- Added texture path/MIME/UV validation tests and project asset import coverage. Build 17 has not yet been covered by CI; do not claim typecheck, Vite build or Windows packaging success until a fresh run passes.
- Current texture support is one base texture across the terrain; per-material texture blending, normal/roughness maps, splat-map texture layers and advanced shader controls remain future work.

## Build 16 — synchronized quad viewport — 01.02

- WORLD.X and the Windows desktop package are now v0.1.15-dev; Build 16 (dev).
- Added a four-pane viewport: Perspective, Top, Front and Side render simultaneously from the same scene.
- Clicking a pane focuses its camera for picking, terrain interaction and transform controls; panning the active camera synchronizes the other views around the same world target.
- The existing single-view presets remain available and switch out of quad mode. Added camera projection/orientation and resize tests.
- Build 16 has not yet been covered by CI; do not claim typecheck, browser build or Windows packaging success until a fresh run passes.

## Build 15 — baked walkable navigation polygons — 01.02

- WORLD.X and the Windows desktop package are now v0.1.14-dev; Build 15 (dev).
- Navigation export is now `worldx-navigation-grid/v2` and includes a rectangular polygon decomposition of contiguous walkable cells, with four world-space vertices and cell coverage per polygon.
- AI & Nav reports the baked polygon count and exports the walkability mask, polygons, path, agent radius, slope limit, dimensions and metrics as one JSON interchange document.
- Added tests that polygon cell coverage exactly matches the walkable grid and that every polygon is a quad. This is a coarse rectangular bake, not a production engine navmesh with full agent avoidance/path smoothing.
- CI run 175 on functional-code head b2aee8c passed: 13 desktop path/asset tests, 41 WORLD.X tests, TypeScript typecheck and Vite production build. Windows NSIS + portable + ZIP packaging succeeded and uploaded artifact 18459235320 (385,899,172 bytes). Downloaded and inspected the archive: all three distributables are present, and the ZIP contains a PE32+ x86-64 WORLD.X.exe plus resources/app.asar. This verifies package structure, not a hands-on Windows launch. Latest workflow sets cancel-in-progress=false and filters artifact uploads to .exe/.zip.

## Build 14 — project-local audio preview — 01.02

- WORLD.X and the Windows desktop package are now v0.1.13-dev; Build 14 (dev).
- Added native project-local audio import for MP3, WAV, OGG, FLAC and M4A assets.
- Audio zones can attach a registered audio file and preview/stop it locally; preview respects zone volume and loop settings. The audio asset remains project-relative and is preserved by Save As and backup.
- Reopening a project now resolves registered GLB and glTF assets from the project asset manifest, including external glTF dependencies, instead of attempting to reload only standalone GLB files.
- Added a desktop test for audio import and MIME registration. Spatial playback, transition triggers and reverb processing in the actual game runtime remain outstanding.
- Build 14 Linux CI run 167 passed on latest head 64dcab4: 13 desktop path/asset tests, 41 WORLD.X tests, TypeScript typecheck and Vite production build. The Windows NSIS + portable + ZIP job is running in run 167.
- Run 139 successfully built NSIS + portable + ZIP and uploaded a 548 MB bundle, but the artifact download connector could not retrieve that archive, so its contents were not inspected. The latest workflow filters uploads to distributable .exe and .zip files to reduce artifact size.

## Build 13 — engine-neutral navigation grid export — 01.02

- WORLD.X and the Windows desktop package are now v0.1.12-dev; Build 13 (dev).
- Navigation analysis now returns a versioned `worldx-navigation-grid/v1` document with grid origin, cell size, dimensions, walkable mask, agent radius, slope limit, reachable path, distance and issue metrics.
- Added an EXPORT GRID action in AI & Nav so the analyzed grid can be consumed by an engine or further tooling.
- Added schema assertions to navigation tests. CI run 144 on Build 13 head 84c55ef passed: 12 desktop path/backup tests, 38 WORLD.X tests, TypeScript typecheck and Vite production build. Windows all-target packaging is queued; no artifact or hands-on runtime acceptance is confirmed.

## Build 12 — self-contained glTF dependency bundles — 01.02

- WORLD.X and the Windows desktop package are now v0.1.11-dev; Build 12 (dev).
- Persistent asset import now accepts both GLB and glTF. For glTF, it copies external buffer and image dependencies into a project-local bundle while preserving relative URI structure.
- Import rejects remote dependency URLs, path traversal, unsafe path segments and symlink escapes. Asset reads allow validated nested project-relative bundle paths.
- The asset registry records dependency URI, project-relative path and MIME type. The editor loads dependencies through a controlled LoadingManager URL map and revokes temporary blob URLs after parsing.
- Added Node tests for dependency bundle copy, nested paths, traversal/remote rejection and symlink escape. CI run 135 passed on functional-code head f32189f: 12 desktop path/dependency tests, 38 WORLD.X tests, TypeScript typecheck and Vite production build. Run 139 also passed Linux validation on latest head cddf368. Its Windows job is now building NSIS + portable + ZIP; no artifact or hands-on runtime acceptance is confirmed yet.

## Build 11 — grid reachability analysis — 01.02

- WORLD.X and the Windows desktop package are now v0.1.10-dev; Build 11 (dev).
- Added a grid-based walkability analyzer between Start and Finish markers with a selectable cell size.
- The analyzer treats visible barriers and cover as obstacles, samples terrain elevation/slope, uses diagonal-safe breadth-first path search, and reports path distance, reachable percentage, blocked cells and actionable issues.
- Added a cyan 3D path overlay in the AI & Nav panel with show/hide and clear controls. The UI labels this as grid analysis; it is not yet a baked engine navmesh.
- Added tests for open-path reachability, full-width barrier blocking and missing start/finish markers.
- Latest Linux CI on functional-code head 2eb3d57 passed: 9 desktop path/backup tests, 37 WORLD.X tests, TypeScript typecheck and Vite production build.
- Windows portable EXE packaging is queued against Build 10 while Build 11 version/documentation commits enter CI; no Build 11 artifact or hands-on runtime acceptance is confirmed yet.

## Build 10 — blended terrain material painting — 01.02

- WORLD.X and the Windows desktop package are now v0.1.9-dev; Build 10 (dev).
- Terrain material paint now stores normalized per-vertex blend weights instead of a single hard material index. The editor renders smoothly blended palette colors using those weights.
- The existing paint index remains as a backwards-compatible dominant-material field; legacy projects without blend weights initialize from their existing paint values.
- Terrain validation checks weight-map dimensions, palette alignment, finite/non-negative values and normalized sums.
- Added blend/falloff/repeated-paint tests and malformed-weight validation. Linux CI on functional-code head 2c4008a passed: 9 desktop path/backup tests, 33 WORLD.X tests, TypeScript typecheck and Vite production build.
- Windows portable/NSIS/ZIP packaging is running against Build 9 while Build 10 version/documentation commits enter CI; no Build 10 artifact or hands-on runtime acceptance is confirmed yet.

## Build 9 — project Save As and backups — 01.02

- WORLD.X and the Windows desktop package are now v0.1.8-dev; Build 9 (dev).
- Added native Save As. When moving a project to a different folder, the desktop shell copies the project-local assets directory and manifest while preserving relative asset paths.
- Save As refuses to overwrite an existing destination assets directory, preventing silent asset collisions; symlink escapes are rejected.
- Added a self-contained Backup action. It saves the current document first, then creates a timestamped backup folder containing the project JSON and its assets.
- Added filesystem tests for asset copying, destination collisions, same-folder saves, symlink escapes and complete backups. Latest Linux CI on commit a85f1a9 passed: 9 desktop path/backup tests, 31 WORLD.X tests, TypeScript typecheck and Vite production build.
- Windows packaging is running against Build 8/Build 9 commits; no Build 9 artifact or hands-on runtime acceptance is confirmed yet.

## Build 8 — DREAMFALL schematic authoring — 01.02

- WORLD.X and the Windows desktop package are now v0.1.7-dev; Build 8 (dev).
- Added Chapter 4 schematic data to the Mission Graph: each runtime section exposes its authored task, landmarks and enemy flavour for editing.
- Added the Cheshire Blink unlockable/shrine to the scene and exposes its kind, effect, grant label, teach beat, required gates and no-relic fallback for editing.
- Added relic traversal anchors as selectable trigger entities; shrine and anchor transforms export back to the schematic/relic-anchor data.
- Added adapter tests covering task edits, landmark changes, unlockable instruction edits, shrine movement and relic-anchor movement.
- Latest Linux CI on commit 4d1200c passed: 31 WORLD.X tests, 4 desktop asset-path security tests, TypeScript typecheck and Vite production build.
- Windows portable/NSIS/ZIP packaging is being run against Build 7 while Build 8's versioned commits enter CI; no Build 8 Windows artifact or hands-on runtime acceptance is confirmed yet.

## Build 7 — DREAMFALL runtime geometry integration — 01.02

- WORLD.X and Windows desktop package versions are v0.1.6-dev; Build 7 (dev) is visible on the project hub and editor footer.
- Added editor controls for importing the real DREAMFALL Chapter 4 runtime and exporting edited runtime data separately from placement JSON.
- Runtime import now materializes mission sections, enemy spawns, wall barriers, bridge paths, flank routes, gameplay zones and landmarks as editable scene entities.
- Bridges render as editable 3D path meshes; flank routes render as selectable path lines. Runtime geometry transforms export back to their source geometry records while preserving unknown fields.
- Runtime export preserves the canonical Chapter 4 game route. Tests cover enemy spawn movement/deletion and bridge, flank, zone and landmark geometry round-trips.
- Latest Linux CI on commit c6e8c90 passed: 31 WORLD.X tests, 4 desktop asset-path security tests, TypeScript typecheck and Vite production build.
- Windows portable/NSIS/ZIP packaging is being validated by the new Windows CI job. A successful artifact and hands-on desktop/browser runtime QA are not yet claimed.

# WORLD.X — Build Record
Date: 01.02
Branch: `worldx-editor-foundation-01`
Base: `main @ 6c91d16269f320f0f5b980601f2fde1c1e652bcf`
Status: P0 foundation in progress; not merged; not deployed.

## Delivered in this slice
- Product definition, navigation, interaction model, canonical data model, phased build programme and competitor assessment in `docs/WORLD-X-PRODUCT-PLAN.md`.
- New isolated `apps/worldx` React + Three.js workspace and branded editor shell.
- Perspective viewport with orbit controls, grid/axes, selection, transform gizmo, numeric inspector, visibility/canon toggles, outliner/layers, primitive gameplay marker creation, delete, undo/redo, local save, JSON export and GLB/glTF import.
- Real Ch.4 Wonderland placement fixture copied from the game source; editor opens this map by default.
- Dreamfall placement adapter imports authored items and exports edits while preserving source-level route and unknown item/top-level fields; explicit deletions and new items are reflected in export.
- Adapter tests cover imported metadata, round-trip structure, edit/add/delete semantics.
- Windows Electron desktop shell and root commands: `pnpm worldx:dev`, `pnpm worldx:build`, `pnpm worldx:desktop:portable`.
- Workspace dependency importer added to `pnpm-lock.yaml`.

## Verification status
- GitHub branch and commits verified.
- Source files and fixture present on branch.
- Automated tests, typecheck, Vite build, Electron packaging and runtime interaction have NOT yet been executed in this environment. Do not treat this foundation slice as QA-passed or release-ready.
- No Dreamfall game runtime files changed. No production deployment made.

## Known limitations in this first slice
- Imported Dreamfall items are currently represented as editor primitives/markers; the full rendered game environment and GLB asset binding are not yet reconstructed from runtime TypeScript map generation.
- The editor has a working perspective viewport but not yet the planned orthographic multi-view, terrain sculpting, material authoring, navigation bake, mission graph or advanced asset pipeline.
- GLB import is viewport-level; production conditioning, persistent asset copying, thumbnail generation, collision/LOD pipeline and project-relative asset management remain P2.
- Current save action uses browser local storage; project-folder open/save and desktop filesystem bridge remain to be implemented.
- Source adapter round-trips placement JSON, not the full `levels.ts` / `schematic.ts` campaign semantics yet. That is a P1 adapter task.
- Image-to-3D requires a vetted provider integration and explicit approval for any paid generation credits.

## Next
1. Run install, tests, typecheck, build and desktop packaging; fix all compile/runtime failures.
2. Add actual DREAMFALL level semantics (sections, route, missions, enemy waves, boss and relic data) to the adapter and inspector.
3. Replace placeholder primitives with asset-backed preview and project asset registry.
4. Build top-down/orthographic authoring, snapping and spline editing.
5. Add persistence through desktop filesystem APIs, recovery journal and safe project-folder operations.

## Follow-on foundation work — 01.02
- Added branded project hub with New World, Open Project File, Import World/Map and a DREAMFALL sample entry.
- Added a secure Electron preload bridge and native project open/save dialogs; renderer remains context-isolated with Node integration disabled.
- Added local autosave recovery for browser sessions.
- Imported the five authored Wonderland sections as editable translucent world volumes; checkpoint and cutscene types now have explicit marker identities.
- Added a cyan authored-route preview, transform snapping, viewport drag-and-drop for 3D files, and expanded adapter tests.
- Added CI workflow definition for adapter tests, editor typecheck and Vite build. GitHub has not reported a workflow run for this branch, so CI is currently unverified.

## Updated QA blockers
- No local build could be executed in the current environment because the runtime cannot resolve GitHub for repository checkout. GitHub Actions also has not produced a run record. Therefore the code is pushed but compile/test status remains unverified.
- The section and route previews are read-only route data and basic section volumes; route spline editing and section-specific gameplay metadata editing are not complete.
- Imported GLB models can be previewed in the current session, but the model file is not yet copied into a persistent project asset folder or reloaded from disk when reopening a project. Asset registry and project-relative asset management are still required.
- The native desktop bridge currently supports project JSON open/save only. Asset folder management, project creation wizard, autosave journal, backups and recovery are not yet complete.
- The landing page's recent-project entry is a sample fixture, not a dynamic project index.


## Validation milestone — 01.02
- Added a live WORLD.X validation panel with checks for document schema, duplicate entity IDs, unresolved section references, start/finish marker presence and empty asset paths.
- Corrected section validation to resolve section IDs against the imported section-volume entities rather than treating sections as ordinary gameplay entities.
- The validation panel is a first structural pass only. It does not yet validate bounds, route continuity, mission graph completeness, asset existence, collision, navigation, overlaps or runtime reachability.

## Remaining phase status — 01.02
- P0: editor foundation and placement adapter exist, but P0 is not release-gated until tests, typecheck, production build, desktop package and runtime smoke tests are executed successfully.
- P1: partially implemented (placement editing, section volumes, gameplay marker primitives, export and basic structural validation). Orthographic multi-view, route spline editing, full semantic gameplay forms, semantic diff and comprehensive round-trip proof remain open.
- P2: incomplete. GLB/glTF viewport preview exists, but persistent project asset registry, copied project-relative assets, dependency tracking, thumbnailing, conditioning and image-to-3D adapter are not delivered.
- P3: incomplete. Terrain sculpt/paint, procedural scatter, materials, water, lighting authoring, weather/audio zones and streaming/LOD workflows remain open.
- P4: incomplete. Mission graph, encounter/wave authoring, AI behavior tools, navmesh and reachability analysis remain open.
- P5: incomplete. Recovery journal, project-folder management, performance profiling, accessibility audit, docs/tutorials, reproducible Windows package and release QA remain open.
- P6: incomplete. DREAMFALL procedural geometry and runtime gameplay integration have not been reconciled; placement JSON export alone is not a complete game-level integration.

## Current release gate
- Latest code change: `14244ffd7b0096c68098f9db6025576f040ed482` (live validation panel + section-reference correction).
- GitHub Actions reports no workflow run for this commit.
- Compilation, tests, typecheck, Vite production build, Electron packaging and runtime smoke tests remain unverified. No production deployment or PR merge should occur until these gates are green.


## Route authoring milestone — 01.02
- Added a dedicated AI & Nav route-authoring panel for DREAMFALL placement projects.
- Route waypoints can now be edited in X/Z metres, assigned to section IDs, appended and removed (with a two-waypoint minimum).
- The cyan viewport route preview refreshes from the edited route document.
- Export uses the edited route stored in the canonical source payload; unrelated top-level placement metadata and item records remain preserved.
- Added adapter coverage for edited waypoint round-tripping and source metadata preservation.
- Still not verified by an executed test/build workflow. The feature is committed to the branch, but compile/test/runtime status remains unverified.


## Persistent GLB asset registry milestone — 01.02
- Added a native desktop GLB import action that copies selected self-contained .glb files into the current project's assets/ directory.
- Added assets/worldx-assets.json registry entries with stable IDs, relative paths, MIME type, file size and import timestamp.
- Added a constrained preload bridge for asset import and readback. The main process rejects paths outside the current project directory.
- Project reopen now reads registered GLB files and reconstructs their scene objects in the viewport.
- The browser-only path remains session preview; persistent project asset storage is currently a desktop capability.
- External .gltf dependency bundles are not yet supported by the persistent importer; the native asset registry currently accepts self-contained GLB.
- These changes are committed but not yet verified by a successful CI/build or hands-on Windows runtime test.


## Gameplay metadata authoring milestone — 01.02
- Added a contextual Gameplay inspector for entity subtype and mission ID metadata.
- Enemy fields include wave ID, behaviour and health; objective fields include objective type and target count; trigger fields include action and target ID; checkpoint and cutscene entities expose their corresponding semantic fields.
- Fields write into the entity source metadata so the DREAMFALL adapter can preserve and export the authored values.
- This is an initial semantic layer, not a complete mission graph, encounter editor or fully typed runtime adapter. Validation and integration tests remain required.


## Route refinement milestone — 01.02
- Added ordered waypoint reordering (up/down) to the route authoring panel.
- Expanded structural validation with minimum waypoint count, unresolved route-section references and zero-length adjacent segment checks.
- Route editing now supports X/Z, section assignment, append, delete and reorder; route export remains source-preserving.


## Viewport camera presets — 01.02
- Added perspective camera presets for Perspective, Top, Front and Side, with an active-state indicator in the viewport toolbar.
- These presets reposition the perspective camera; true orthographic projection and simultaneous multi-view layouts remain open.


## Terrain sculpt foundation — 01.02
- Added a versioned project terrain document with width/depth/resolution and persisted height samples.
- Added pure non-destructive heightfield operations for raise, lower, flatten and smooth brushes with radial falloff.
- Added a Three.js heightfield surface and a Terrain inspector with brush mode, radius and strength controls.
- Clicking the terrain surface applies an undoable sculpt operation; terrain data is included in WORLD.X project JSON.
- This is the first terrain authoring slice. Paint/material layers, erosion, scatter, tiled terrain, collision and export conditioning remain open.
- Automated terrain unit tests were added; CI verification is pending.


## CI test coverage update — 01.02
- Expanded the WORLD.X CI test command from the placement adapter file alone to the full apps/worldx/src test directory, so terrain and future editor unit tests are included automatically.


## Build 2 — 01.02
- Version identity is now explicit in both the project hub and editor footer: v0.1.1-dev · Build 2 (dev), following the 01 Welcome build-number standard.
- GitHub Actions run 37 passed on commit 48de40c: dependency install, the full WORLD.X Vitest source suite, WORLD.X TypeScript typecheck and Vite production build all completed successfully.
- The CI run validates the route editor, terrain foundation, desktop asset-registry code as included at that commit, and all tests then present. It does not validate Electron packaging or hands-on desktop/browser runtime behaviour.
- Follow-up version-label commits c3fc6f9 and 64ff3c4 are pushed to the same branch after run 37; their own CI run is pending.
- Current PR remains open/draft and unmerged. No production deployment has been made.


## Desktop asset path hardening — 01.02
- Extracted project asset path handling into a small desktop security module.
- Persistent asset reads now accept only a single project-relative GLB filename under assets/, resolve real filesystem paths, reject symlink escapes outside the project root, and require a regular file.
- Asset import now verifies that the project assets/ directory resolves inside the selected project folder before copying or writing the registry.
- Added four Node tests covering directory creation, valid project-relative reads, invalid path rejection and symlink escape rejection. The exact test file was executed locally with Node: 4/4 passed.
- The CI workflow now includes the desktop path-security test command. No new GitHub Actions run has yet reported for the commits containing this test step; do not treat it as CI-verified.


## Orthographic viewport milestone — 01.02
- Added dedicated perspective and orthographic camera construction/resizing helpers.
- Perspective remains the default view. Top, Front and Side now use actual THREE.OrthographicCamera projection, not perspective-camera repositioning.
- Camera switching rebuilds OrbitControls and TransformControls against the active camera, preserving the current orbit target and selected object.
- Added viewport camera tests for projection type, axis orientation and resize/frustum behaviour.
- Multi-view split layouts, camera bookmarks and viewport workspace persistence remain open.
- The new camera tests are included in the WORLD.X Vitest suite but have not yet been executed by a GitHub Actions run for the latest commits.


## Build 3 — project integrity and recovery — 01.02
- Bumped the app and Windows desktop package to v0.1.2-dev; Build 3 (dev) is visible on the hub and editor footer.
- Added a project document validator for schema, required document fields, entity IDs/kinds/transforms, typed metadata, terrain dimensions/sample counts and route coordinate integrity.
- Project open/import, save and both export paths now reject invalid documents with an actionable first validation issue.
- Added unit coverage for valid blank and Wonderland projects, unsupported schema, duplicate IDs, non-finite transforms, malformed terrain and malformed route points.
- Browser autosave now runs after unsaved editor changes. The Electron desktop shell writes a project-adjacent recovery journal, prompts before restoring a newer recovery, and clears the journal after a successful save.
- Desktop Save now writes back to the currently opened project file; first save still uses the native Save dialog. Starting a new world clears the active project path.
- Recovery and validation code are pushed, but the latest GitHub Actions run still needs to execute against these commits. No desktop package or hands-on runtime verification is claimed.


## Editor navigation lifecycle fix — 01.02
- The Three.js viewport now mounts when the user enters the editor and fully disposes when returning to the project hub.
- Scene synchronization and terrain rendering are keyed to editor-screen activation, so the initial Home screen no longer prevents viewport initialization.
- This fixes a structural lifecycle defect found during code review. Browser runtime verification is still pending.


## Build 4 — project hub and asset browser — 01.02
- App and Windows desktop package versions are v0.1.3-dev; Build 4 (dev) is visible in the hub and editor footer.
- Desktop project hub now lists the 12 most recently opened/saved local projects and can reopen them directly; the list is persisted in Electron userData.
- Assets panel now reads the validated project-local GLB manifest, displays registered assets and places a selected asset into the active world.
- Desktop asset listing revalidates every manifest path against the project root and ignores missing, malformed or symlink-escaping files.
- Recent project indexing and asset browser code are pushed; latest GitHub Actions/TypeScript/build verification has not yet run for these commits.
- Remaining asset work includes thumbnails, search/collections, replacement, dependency bundles, reference repair and asset provenance.

- Follow-up: the Project Assets panel now filters by filename and can replace the selected mesh's GLB asset reference, or place a new instance when no mesh is selected.


## Build 5 — terrain material painting — 01.02
- App and Windows desktop package versions are v0.1.4-dev; Build 5 (dev) is visible on the hub and editor footer.
- Heightfield documents now persist a material palette and per-sample paint indices alongside terrain heights.
- Terrain viewport uses vertex colors to render Slate, Grass, Rock, Sand and Ice surface assignments.
- Terrain panel adds a material-paint mode, palette selection and paint-specific strength controls while retaining raise/lower/flatten/smooth sculpt brushes.
- Added tests for material palette creation, brush-radius painting and preservation of height data; project validation now checks paint sample count and material-index integrity.
- This is an initial vertex-paint layer. Multiple blended material weights, texture authoring, UV/tiling, terrain chunking and export conditioning remain open.


## Build 6 — mission and environment authoring — 01.02
- App and Windows desktop package versions are v0.1.5-dev; Build 6 (dev) is visible in the hub and editor footer.
- Added a persisted typed mission graph with Start, Objective, Encounter, Trigger, Checkpoint, Cutscene and Finish nodes; node/entity binding, explicit connections, labels, selection and node deletion.
- Mission graph validation checks node IDs/types/titles, bound entity references, duplicate links and missing/self-linked edges.
- Expanded enemy authoring with behavior presets, health, detection radius, attack range, movement speed, aggression, wave spawn count/delay and patrol route reference.
- Expanded objective and trigger authoring with typed action selectors and target references.
- Added environment theme presets that update viewport atmosphere, fog, grid, ground and key/ambient lighting.
- Added PBR-style material authoring for mesh entities: base color, roughness, metalness, emissive color/intensity and opacity; presets include metal, stone, wood, ceramic, neon and glass.
- Added real point, spot and directional scene lights with intensity, color, range, spot angle/penumbra and shadow settings.
- Added audio-zone metadata authoring for ambience, volume, reverb, enter/exit cues and looping. This is data-only; audio playback integration remains open.
- Added a functional Build tool panel for blockout objects, gameplay markers and terrain creation. Navigation is horizontally scrollable on narrow viewports.
- Project validation now checks material, lighting, audio and gameplay numeric ranges.
- These are authored editor systems; DREAMFALL runtime mapping and playtesting remain unverified. Latest CI/desktop packaging is still required.


## Build 19 — final runtime round-trip hardening

- WORLD.X runtime JSON import now validates the runtime envelope, imports the placement document, restores the authored terrain (including embedded base/per-layer texture data), audio zones, mission graph and navigation result, and keeps embedded assets out of duplicate placement/source payloads.
- Runtime export embeds project-local terrain/audio assets, enforces 8 MB per asset, 10 MB combined source assets and a 20 MB complete runtime JSON ceiling, validates the payload, and runs the same DREAMFALL runtime compiler before download.
- DREAMFALL Campaign runtime import persists bundles in IndexedDB, not localStorage, so the 20 MB import limit is not defeated by localStorage quota.
- Runtime terrain sampling is bilinear for both height and normalized material weights; the game ground mesh uses the authored heightfield and a five-layer material shader with UV scale, rotation and offset.
- Audio-zone runtime rotation is degrees; WORLD.X converts to/from its internal radians. Embedded audio is previewable after runtime import.
- Tests cover terrain sampling/weights, runtime terrain validation/application, editor runtime terrain/audio/mission round-trip, embedded texture clearing/replacement, audio rotation conversion, audio bundle validation, mission graph execution/rejection and AI navigation.
- Build 19 Linux CI passed on functional head `31e9c6a9` before the final texture-lifecycle/rotation/export-size follow-ups. A fresh CI run on the latest branch head is the release gate; Windows packaging from the prior run is still in progress.
