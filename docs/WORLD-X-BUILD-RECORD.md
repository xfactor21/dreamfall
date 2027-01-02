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
