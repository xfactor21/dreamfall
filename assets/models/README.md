# assets/models — GLB asset pipeline

Real binary glTF (`.glb`) models for every operator, weapon, store weapon
look, enemy and prop — generated procedurally today, swappable 1:1 for
hand-made art tomorrow. No code change needed to swap.

## Layout

| Folder | Files | Ids come from |
| --- | --- | --- |
| `operators/` | 12 × `<operatorId>.glb` | `packages/content/src/data/operators.json` |
| `weapons/` | 4 × `<weaponId>.glb` (base) + 8 × `<lookId>.glb` (store looks) | `weapons.json`, `store.json` weaponLooks |
| `enemies/` | 9 × `<enemyId>.glb` — 3 per level (clock / burrow / void) | `tools/generate-assets.mjs` ENEMIES |
| `props/` | 6 × `<propId>.glb` | `tools/generate-assets.mjs` PROPS |
| `manifest.json` | id → path map (`operators`/`weapons`/`weaponLooks`/`enemies`/`props` + flat `assets`) | generated |

Enemies: clock = `cog-sentry`, `pendulum-brute`, `tick-drone`;
burrow = `spore-husk`, `thorn-brute`, `firefly-wisp`;
void = `echo-wraith`, `code-stalker`, `void-eye` (grunt / brute / floater each).

## Regenerate / validate

```sh
node tools/generate-assets.mjs   # rebuild GLBs + manifest + public sync
node tools/validate-assets.mjs   # magic/chunks/accessors + three GLTFLoader parse
# or: pnpm assets:generate / pnpm assets:validate
```

Zero dependencies (hand-rolled glTF binary writer; palettes/silhouettes are
read from the content JSON, so recolouring an operator or look in content
and regenerating recolours its GLB). The generator also syncs served copies
to `apps/game/public/models/` (gitignored — regenerated, never commit) and
writes the typed runtime manifest `apps/game/src/assets/manifest.generated.ts`.

## Swapping in real art (Blender etc.)

1. Export glTF Binary (`.glb`), **Y-up**, metres.
2. Replace the file **with the same name** in this folder, e.g.
   `operators/ego.glb`. Keep the conventions below.
3. Re-run the public sync only: `node tools/generate-assets.mjs` would
   overwrite your file — instead copy it yourself:
   `cp assets/models/operators/ego.glb apps/game/public/models/operators/`
   (or re-run the generator after moving your file aside and back).
   Long-term: drop hand-made files in and treat the generator as
   placeholder-only for ids you haven't replaced.
4. Validate: `node tools/validate-assets.mjs`.

### Scale / orientation conventions

| Category | Origin | Up | Facing | Size |
| --- | --- | --- | --- | --- |
| operators | feet, centred | +Y | **+Z** (toward viewer in preview) | ~1.95 m to crown, headgear above |
| enemies | feet (floaters: ground below hover) | +Y | +Z | grunt ~1.9 m, brute ~2.2 m, floater body ~0.9–1.8 m up |
| props | base centre | +Y | +Z front (gear/crate face) | as modelled (jump pad Ø2 m, lantern 2.9 m) |
| weapons | **grip** (where the hand wraps) | +Y | muzzle **−Z** | rifle ~1.05 m, lance ~1.8 m |

These match the in-code rigs (`characters/operatorMesh.ts` faces +Z;
weapon viewmodel muzzle −Z), so a swapped model drops into existing
transforms. If your export faces −Z (Blender default character forward),
rotate 180° about Y on export or in Blender before exporting.

Materials: PBR metallic-roughness, emissive for glow parts. No textures in
the placeholders; textured swaps are fine (embed textures in the .glb).
Keep part names meaningful (`head`, `chest-mark`, `muzzle-ring`, …) if you
want code to find them later. Budgets: placeholders are 8–200 KB each;
keep swaps ≲1 MB, run gltfpack (quantization + meshopt) + KTX2 before
shipping big art (see `assets/pipeline/README.md`).

## Runtime

```ts
import {assets, AssetPreview} from '...'; // src/assets, src/ui/AssetPreview.tsx
const {group, source} = await assets.loadOperator('ego');       // 'glb' | 'fallback'
const look = await assets.loadWeapon('pulse-rifle', 'w-neonx'); // look wins
const foe  = await assets.loadEnemy('cog-sentry');
<AssetPreview assetId="operator:ego" />  // standalone rotating preview
```

`src/assets/loader.ts` (three `GLTFLoader`) caches per id, returns clones,
and **falls back to the procedural rig** (`src/assets/fallback.ts`,
operators reuse `operatorMesh`) on any fetch/parse failure — fresh clone
before generating, offline, or single-file build all still render.
