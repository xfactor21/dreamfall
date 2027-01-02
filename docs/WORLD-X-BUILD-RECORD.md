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
