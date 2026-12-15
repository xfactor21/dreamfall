# DREAMFALL — Graphics Research (Dec 14, 2026)

Research for the big upgrade (see `BIG-UPGRADE-PLAN-DEC14.md`): visible GLB
assets, premium look, phone-first perf. Current state (verified in repo):
`apps/game/src/engine/renderer.ts` = WebGL2 `WebGLRenderer`, ACES tone mapping
(exposure 1.28), PCFSoft shadows, pixel ratio capped 1.75, procedural geometry,
no authored GLB/KTX2 yet (`docs/KNOWN-ISSUES.md`). Recommendations below are
phased so nothing blocks P1–P4.

## 1. Renderer: WebGPU vs WebGL2 — decision

- Three.js `WebGPURenderer` (import from `three/webgpu`) uses WebGPU by
  default and **automatically falls back to a WebGL 2 backend**; `forceWebGL:true`
  exercises the fallback. It is still described as experimental, and custom
  `ShaderMaterial` / `onBeforeCompile` are **not supported** — custom shaders
  must be TSL node materials, which compile to WGSL (WebGPU) or GLSL (WebGL2).
  [threejs.org/manual/pages/webgpurenderer.html](https://threejs.org/manual/pages/webgpurenderer.html)
- Migration is not a one-line swap if a project has GLSL ShaderMaterials or
  EffectComposer passes: those need TSL / node post-processing rewrites.
  [codewithseb.com/blog/threejs-webgpu-renderer-migration-reality](https://www.codewithseb.com/blog/threejs-webgpu-renderer-migration-reality)
- WebGPU pays off when draw-call-bound, needing compute (particles/culling),
  or heavy post chains; simple scenes may see no gain / slightly higher
  overhead. Profile first (`renderer.info`, frame budget 16.7ms @60Hz).
  [utsubo.com/blog/threejs-best-practices-100-tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips) ·
  [makashif.com/blog/high-performance-3d-on-the-web](https://makashif.com/blog/high-performance-3d-on-the-web)

**DREAMFALL call:** Stay WebGL2 for the big upgrade (procedural + new GLB
assets, no custom GLSL debt yet, widest phone support, Chris's Moto G class
device unmeasured). Keep the renderer seam (`renderer.ts` only) so a later
WebGPURenderer+TSL swap is one file. Trigger to migrate: sustained draw-call
>~150–200 on phone, GPU particles, or compute culling need — measured, not
assumed. When migrating, write new effects in TSL from day one; never add new
raw GLSL ShaderMaterial now (it would be throwaway).

## 2. Asset pipeline: GLB + meshopt/Draco + KTX2

- `.glb` is the right default delivery format. Pick **either Draco or meshopt**
  for geometry, plus KTX2 for textures. Meshopt also compresses animation/morph
  data and decodes fast with a tiny decoder — prefer it for skinned operators/
  enemies; Draco can win on static bytes but needs a ~250KB WASM decoder.
  [invokfung.github.io/blog/2025/08/01/threejs_05_asset_pipeline](https://invokfung.github.io/blog/2025/08/01/threejs_05_asset_pipeline/) ·
  [calculator-toolbox.com/apps/learn/threejs/asset-compression](https://calculator-toolbox.com/apps/learn/threejs/asset-compression/) ·
  [blog.sergioja.com/en/optimize-3d-models-for-the-web-glb-draco-textures](https://blog.sergioja.com/en/optimize-3d-models-for-the-web-glb-draco-textures)
- KTX2/Basis is the big VRAM win: PNG/JPEG decode to raw RGBA (2048² = 16MB
  VRAM); KTX2 transcodes to ASTC/BC7/ETC2 and stays compressed (~1 byte/px or
  less, 4–8× smaller GPU memory). Use UASTC for normal/roughness, ETC1S for
  base color. WebP only shrinks download, not VRAM.
  [calculator-toolbox.com/apps/learn/threejs/asset-compression](https://calculator-toolbox.com/apps/learn/threejs/asset-compression/) ·
  [skillsdirectory.com/skills/nirholas-load-and-optimize-gltf](https://www.skillsdirectory.com/skills/nirholas-load-and-optimize-gltf)
- Toolchain: `gltf-transform inspect` first (find whether weight is textures or
  geometry), weld/simplify, then compress last; keep uncompressed originals.
  `gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress ktx2 --texture-size 2048`
  (1024 for phone props). KTX2 encode needs Khronos `ktx` CLI on PATH.
  [skillsdirectory.com/skills/nirholas-load-and-optimize-gltf](https://www.skillsdirectory.com/skills/nirholas-load-and-optimize-gltf) ·
  [blog.sergioja.com/en/optimize-3d-models-for-the-web-glb-draco-textures](https://blog.sergioja.com/en/optimize-3d-models-for-the-web-glb-draco-textures)
- Loader wiring (create once, reuse; dispose decoders when done loading):
  `GLTFLoader.setMeshoptDecoder(MeshoptDecoder)`, `setDRACOLoader(...)`,
  `setKTX2Loader(new KTX2Loader().setTranscoderPath(...).detectSupport(renderer))`.
  Copy decoder libs from the installed `three` package into `public/libs/`
  (version must match) rather than a random CDN.
  [calculator-toolbox.com/apps/learn/threejs/asset-compression](https://calculator-toolbox.com/apps/learn/threejs/asset-compression/)

**DREAMFALL budgets (proposed, verify on device):** operator/enemy GLB
≤1.5MB, weapon ≤600KB, arena kit 3–8MB total (matches existing plan doc);
textures ≤1024 (hero ≤2048), KTX2; meshopt default, Draco only if a static
kit is download-bound. Swap contract stays: same filename in
`assets/models/**`, origin feet/center, +Z forward, meters, procedural
fallback if missing — so Chris-modeled files drop in without code changes.

## 3. Draw calls, instancing, LOD, shadows

- Draw calls are the usual CPU bottleneck, not triangles; budget ~100/frame
  on mobile as a starting guardrail, measure with `renderer.info`.
  [utsubo.com/blog/threejs-best-practices-100-tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips) ·
  [masterallarts.com/learn/threejs-from-zero/09-performance-instancing-lod](https://masterallarts.com/learn/threejs-from-zero/09-performance-instancing-lod/)
- Many copies of few props (crates, gears, lanterns, shards): `InstancedMesh`
  (1 call, all-or-nothing culling — chunk by area for big arenas). Many
  different meshes sharing one material/atlas: `BatchedMesh` (per-instance
  culling + LOD via `setGeometryIdAt`). Merge static geometry that never moves.
  [3d-asset.com/guides/instancedmesh-vs-merged-geometry-vs-batchedmesh](https://www.3d-asset.com/guides/instancedmesh-vs-merged-geometry-vs-batchedmesh/) ·
  [folimesh.com/blog/threejs-forest-performance](https://folimesh.com/blog/threejs-forest-performance)
- LOD: each level ~3–4× lighter, same silhouette; `THREE.LOD` for hero props,
  chunked instancing/BatchedMesh for crowds. Shadows render the scene again:
  tight shadow camera around player, moderate map size, only near LODs cast.
  [folimesh.com/blog/threejs-forest-performance](https://folimesh.com/blog/threejs-forest-performance)
- Cap pixel ratio (≤2 desktop, lower tiers below native; current 1.75 cap is
  sane), dynamic resolution/quality scaler by sustained frame time, dispose
  geometries/materials/textures/render targets explicitly on swap/unload
  (preview turntable swaps already fixed for leaks — keep that discipline).
  [makashif.com/blog/high-performance-3d-on-the-web](https://makashif.com/blog/high-performance-3d-on-the-web)

## 4. Post-processing (bloom etc.) — tiered, optional

- Bloom is the highest-impact pass for DREAMFALL's neon/emissive look:
  `UnrealBloomPass(resolution, strength, radius, threshold)`; typical
  strength 0.6–0.9, radius 0.4–0.6, threshold 0.6–0.85 for neon (emissives
  >1.0 bloom under physical lighting). Cost ~1–2ms at 1080p desktop; half-res
  bloom cuts pixels 75% with little visible loss on phones.
  [invokfung.github.io/blog/2025/09/03/threejs_10_post_processing](https://invokfung.github.io/blog/2025/09/03/threejs_10_post_processing/) ·
  [digitalstrategyforce.com/journal/how-do-you-add-post-processing-effects-to-a-webgl-scene](https://digitalstrategyforce.com/journal/how-do-you-add-post-processing-effects-to-a-webgl-scene/) ·
  [masterallarts.com/learn/threejs-from-zero/07-post-processing](https://masterallarts.com/learn/threejs-from-zero/07-post-processing/)
- EffectComposer loses default MSAA (single-sample target) unless the target
  is created with `samples:4` on WebGL2; FXAA is cheap/mobile-safe, SMAA
  desktop. `pmndrs/postprocessing` composes effects into fewer passes
  (reported 2–4× faster) with MSAA support — evaluate before hand-rolling.
  [discourse.threejs.org/t/performance-of-different-antialiasing-techniques/56740](https://discourse.threejs.org/t/performance-of-different-antialiasing-techniques/56740) ·
  [invokfung.github.io/blog/2025/09/03/threejs_10_post_processing](https://invokfung.github.io/blog/2025/09/03/threejs_10_post_processing/)
- Mobile discipline: 0–1 post passes on phone (half-res bloom + OutputPass),
  full chain desktop; degraded tier = no composer, direct render. Bake AO
  instead of SSAO on mobile; skip DOF in gameplay.
  [digitalstrategyforce.com/journal/how-do-you-add-post-processing-effects-to-a-webgl-scene](https://digitalstrategyforce.com/journal/how-do-you-add-post-processing-effects-to-a-webgl-scene/)

**DREAMFALL call:** Add bloom behind quality tiers in P5 only, after GLB
assets land (emissive materials authored for it), A/B screenshots menu +
arena, phone fps gate. ACES + fog + emissive contrast may already carry the
look without composer cost — prove bloom earns its ms.

## 5. COD-style linear campaign → arena/BR map design

- Shooter spaces = sightlines (where fights happen), cover (how they play:
  full/half/soft, consistent heights), flow (how players move between fights).
  Break over-long sightlines; long lanes favor precision, short/broken favor
  close weapons — tune sightline length against TTK, not realism.
  [paxl.co/blog/fps-level-design-sightlines-cover](https://paxl.co/blog/fps-level-design-sightlines-cover) ·
  [gamedesign.gg/articles/map-design-for-pvp](https://gamedesign.gg/articles/map-design-for-pvp/)
- Multiplayer/BR arenas: three-lane or figure-eight loops (no dead ends,
  always a flank/retreat), center = strongest but most exposed, avoid
  >2 simultaneous threat angles, spawns with no direct enemy sightline and
  a beat to orient, objectives contestable from ≥2 directions.
  [paxl.co/blog/fps-level-design-sightlines-cover](https://paxl.co/blog/fps-level-design-sightlines-cover) ·
  [ibrinks.com/design-secrets-behind-successful-multiplayer-maps](https://ibrinks.com/design-secrets-behind-successful-multiplayer-maps/) ·
  [imersastudios.com/blog/tutorials/how-to-make-a-game-like-counter-strike](https://imersastudios.com/blog/tutorials/how-to-make-a-game-like-counter-strike/)
- Campaign→multiplayer reuse is standard COD practice (campaign locations
  rebuilt as MP maps; reactive/destructible set-pieces around objectives),
  but players call out literal recycling — the arena must read as a
  redesigned section (new routes/cover/spawns), not the campaign room with
  bots. That matches Chris's direction: finale set-piece becomes arena
  centerpiece with bigger surroundings.
  [callofduty.com Vanguard multiplayer behind-the-scenes](https://www.callofduty.com/content/atvi/callofduty/blog/web/en_gb/home/2021/09/vanguard-intel-behind-the-scenes.html)
- Greybox first, timings with a stopwatch (spawn→objective, rotation times),
  dress with the kit only after flow is fair — applies to each linear chapter
  (A→B sections, encounter arenas, checkpoints) and its BR derivative.

**DREAMFALL application:** Each chapter = linear sections (landmark-led,
"see the tower, go to the tower"), 3 distinct enemy types teaching one
mechanic each, finale set-piece; unlock arena = that set-piece rebuilt as
three-lane/loop BR space (operator-avatar bots fighting each other + player,
placement/win, kill feed); waves move to offline Practice. Bigger arenas
later via chunked instancing + LOD, not by scaling one room.

## 6. Checklist for P1/P5 implementation

1. GLTFLoader + meshopt + KTX2 wired once; decoders copied from installed three.
2. `gltf-transform inspect/optimize` script in `assets/pipeline/`; budgets above enforced in QA.
3. InstancedMesh/BatchedMesh for repeated props; merged static kits; LOD on hero props.
4. Quality tiers: pixel ratio, shadow map/camera, bloom on/off/half-res, particle counts.
5. `renderer.info` overlay in dev; phone fps p95 measured before claiming perf.
6. No new raw GLSL; TSL-ready materials so WebGPU migration stays open.
7. Visual audit: menu turntable + arena screenshots at phone + desktop sizes, every asset visible (no invisible/placeholder skins or guns).

## Sources

- https://threejs.org/manual/pages/webgpurenderer.html
- https://www.utsubo.com/blog/threejs-best-practices-100-tips
- https://makashif.com/blog/high-performance-3d-on-the-web
- https://www.codewithseb.com/blog/threejs-webgpu-renderer-migration-reality
- https://invokfung.github.io/blog/2025/08/01/threejs_05_asset_pipeline/
- https://calculator-toolbox.com/apps/learn/threejs/asset-compression/
- https://www.skillsdirectory.com/skills/nirholas-load-and-optimize-gltf
- https://blog.sergioja.com/en/optimize-3d-models-for-the-web-glb-draco-textures
- https://masterallarts.com/learn/threejs-from-zero/09-performance-instancing-lod/
- https://www.3d-asset.com/guides/instancedmesh-vs-merged-geometry-vs-batchedmesh/
- https://folimesh.com/blog/threejs-forest-performance
- https://invokfung.github.io/blog/2025/09/03/threejs_10_post_processing/
- https://digitalstrategyforce.com/journal/how-do-you-add-post-processing-effects-to-a-webgl-scene/
- https://masterallarts.com/learn/threejs-from-zero/07-post-processing/
- https://discourse.threejs.org/t/performance-of-different-antialiasing-techniques/56740
- https://paxl.co/blog/fps-level-design-sightlines-cover
- https://gamedesign.gg/articles/map-design-for-pvp/
- https://ibrinks.com/design-secrets-behind-successful-multiplayer-maps/
- https://imersastudios.com/blog/tutorials/how-to-make-a-game-like-counter-strike/
- https://www.callofduty.com/content/atvi/callofduty/blog/web/en_gb/home/2021/09/vanguard-intel-behind-the-scenes.html
