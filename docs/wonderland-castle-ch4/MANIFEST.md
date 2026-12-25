# Wonderland Red Queen Card Castle — CH4 v1 Review

Rebuilt from the attached Dark Castle Agent notes. The referenced original SPECS 05/05b and v3 prompt were not available; derived documents are explicitly marked.

**Axes:** +Y up, +Z front. **Placement anchor:** world `(0, 0, -56)`; GLB root is at that anchor.

| Asset | Export | GLB meshes | Triangles | Size |
|---|---|---:|---:|---:|
| exterior | `wonderland_exterior.glb` | 17 | 61,106 | 6.19 MB |
| hall | `wonderland_great_hall.glb` | 1 | 17,788 | 4.08 MB |
| causeway | `wonderland_causeway.glb` | 2 | 6,964 | 3.76 MB |

## LODs

| LOD | Triangles | Ratio to LOD0 |
|---|---:|---:|
| `exterior_LOD1` | 30,552 | 50.00% |
| `exterior_LOD2` | 9,164 | 15.00% |
| `hall_LOD1` | 8,894 | 50.00% |
| `hall_LOD2` | 2,642 | 14.85% |
| `causeway_LOD1` | 3,482 | 50.00% |
| `causeway_LOD2` | 1,002 | 14.39% |

## Layout and materials

- Four 3.25 m radius / 16 m towers at the supplied X/Z coordinates; walls top at 12 m; pointed front gate with five gold bars.
- 25×19 m checker courtyard, rampart walks at y=4.8 m, separate Great Hall with throne, rose window, chandeliers and Queen spawn; separate causeway / drawbridge / moat.
- Weathered #17101F stone, #09090D wrought iron, #4A0D18 oxblood, #8A6428 aged gold, jewel-dark glass and restrained emissive.

## Animations

- `wonderland_exterior.glb`: `gate_bars_retract` (1.00s), `gate_bars_drop` (1.00s), `suit_spire_rotate` (1.00s)
- `wonderland_causeway.glb`: `drawbridge_raise` (1.00s), `drawbridge_lower` (1.00s)

## QA and known issues

- Blender 5.3.1 imported and round-trip checked all 12 GLBs.
- Main GLB budgets pass: exterior <=80k tris, hall <=40k, causeway <=8k, and all GLB mesh counts <=35.
- Measured LOD1 and LOD2 triangle ratios are recorded per asset and pass <=50% / <=15%.
- The four stone PBR maps are embedded in textured GLBs; exporter emitted a multi-image sampler warning, so target-engine channel fidelity remains unverified.
- Transparent-front PNG has verified alpha; neutral-front PNG is fully opaque.
- Three.js and Godot runtime imports, clip playback, collision behavior, and gameplay were not tested.
- Visual/playtest approval remains with Chris; this is a review pack.

### Known issues

- Blender's glTF exporter warns that multiple image nodes feed the textured stone material; all four maps are embedded, but independent PBR channel fidelity in Three.js/Godot is not yet verified.
- The referenced original SPECS 05/05b and v3 prompt were unavailable; the included replacements are labeled as derived from the attached agent notes.
- No target-game import, runtime animation playback, collision validation, or playtest was performed.

See `glb-validation.json` for import counts, embedded image checks, socket lists, bounds and measured LOD ratios.
`specs/` and `prompts/` contain derived documents, not the missing original reference files.
