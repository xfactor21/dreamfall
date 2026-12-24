import * as THREE from 'three';
import {createGltfLoader} from './gltfLoader';
import type {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as cloneSkinned} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {mergeStaticMeshes} from './optimize';
import {
  assetEntry, formatAssetId, parseAssetId, resolveAssetUrl,
  type AssetCategory, type AssetRef,
} from './manifest';
import {proceduralFallback} from './fallback';

/** Runtime GLB loader with procedural fallback.
 *
 *    const {group, source} = await assets.loadOperator('ego');
 *    scene.add(group); // source: 'glb' | 'fallback'
 *
 *  - GLBs are fetched from `<base>models/<path>` (public/models, synced by
 *    tools/generate-assets.mjs) and cached per asset id; every load returns
 *    a fresh clone (shared geometry/materials — dispose via disposeObject
 *    only when no other clone is alive, or just drop the group).
 *  - Any failure (404, offline, parse error, unknown id) resolves to the
 *    procedural fallback instead of rejecting, so menus/game never break
 *    on a missing model. Pass {fallback: false} to get the rejection.
 *  - Swap art by replacing the .glb file (same name) — no code change.
 *    See assets/models/README.md for scale/orientation conventions. */
export interface LoadedAsset {
  group: THREE.Group;
  source: 'glb' | 'fallback';
  ref: AssetRef;
  url?: string;
  error?: unknown;
  /** Animation clips baked into the GLB (empty for current generated
   *  GLBs — 0 skins/0 anims; populated automatically when a skinned
   *  export replaces a file). Also on group.userData.animations. */
  animations?: THREE.AnimationClip[];
}
export interface AssetLoaderOptions {
  /** Served root the manifest paths hang off. Default `<base>models/`. */
  baseUrl?: string;
  /** Injectable GLTF fetch/parse (tests, custom pipelines). */
  loadGltf?: (url: string) => Promise<THREE.Group>;
  onFallback?: (ref: AssetRef, error: unknown) => void;
  /** Merge static meshes by material for prop/banner/terrain clones
   *  (one draw call per material). Default true; named/animated and
   *  skinned meshes are never merged. */
  mergeStatic?: boolean;
}

export interface AssetLoader {
  load(ref: AssetRef, opts?: {fallback?: boolean}): Promise<LoadedAsset>;
  loadById(assetId: string, opts?: {fallback?: boolean}): Promise<LoadedAsset>;
  loadOperator(id: string): Promise<LoadedAsset>;
  /** Skin model override (0.18): 'card-knight-spades' | 'alice-mirror'. */
  loadSkin(id: string): Promise<LoadedAsset>;
  /** lookId (store look) wins over the base weapon model when given. */
  loadWeapon(weaponId: string, lookId?: string): Promise<LoadedAsset>;
  /** FPS viewmodel GLB (weapons pack; extras.weaponViews). */
  loadWeaponView(weaponId: string): Promise<LoadedAsset>;
  loadEnemy(id: string): Promise<LoadedAsset>;
  loadProp(id: string): Promise<LoadedAsset>;
  loadBanner(id: string): Promise<LoadedAsset>;
  loadTerrain(id: string): Promise<LoadedAsset>;
  preload(refs: AssetRef[]): Promise<LoadedAsset[]>;
  clearCache(): void;
}

export function createAssetLoader(options: AssetLoaderOptions = {}): AssetLoader {
  const cache = new Map<string, Promise<THREE.Group>>();
  let gltfLoader: GLTFLoader | undefined;
  const loadGltf = options.loadGltf ?? ((url: string) => {
    gltfLoader ??= createGltfLoader();
    return gltfLoader.loadAsync(url).then((gltf) => {
      const root = new THREE.Group();
      root.add(gltf.scene);
      root.userData.animations = gltf.animations;
      return root;
    });
  });

  const load = async (ref: AssetRef, opts: {fallback?: boolean} = {}): Promise<LoadedAsset> => {
    const url = resolveAssetUrl(ref, options.baseUrl);
    try {
      if (!url || !assetEntry(ref.category, ref.id))
        throw new Error(`unknown asset ${formatAssetId(ref)}`);
      const key = formatAssetId(ref);
      let pending = cache.get(key);
      if (!pending) {
        pending = loadGltf(url);
        cache.set(key, pending);
        // Don't cache failures forever: a later load may succeed (e.g.
        // after the public sync runs), so evict on rejection.
        pending.catch(() => { if (cache.get(key) === pending) cache.delete(key); });
      }
      const master = await pending;
      // SkeletonUtils.clone (not Object3D.clone) so skinned GLBs get
      // their own bone hierarchy bound to the cloned SkinnedMeshes.
      const group = cloneSkinned(master) as THREE.Group;
      group.name = key;
      const animations = (master.userData.animations ??
        []) as THREE.AnimationClip[];
      group.userData = {...group.userData, assetId: key, source: 'glb',
        animations};
      if ((options.mergeStatic ?? true) &&
          (ref.category === 'prop' || ref.category === 'banner' ||
           ref.category === 'terrain'))
        group.userData.mergeReport = mergeStaticMeshes(group);
      return {group, source: 'glb', ref, url, animations};
    } catch (error) {
      if (opts.fallback === false) throw error;
      options.onFallback?.(ref, error);
      const group = proceduralFallback(ref);
      group.userData = {...group.userData, assetId: formatAssetId(ref), source: 'fallback'};
      return {group, source: 'fallback', ref, url, error};
    }
  };

  const byCategory = (category: AssetCategory) => (id: string) => load({category, id});
  return {
    load,
    loadById: (assetId, opts) => {
      const ref = parseAssetId(assetId);
      return ref ? load(ref, opts)
        : load({category: 'prop', id: assetId}, opts); // unknown -> fallback path
    },
    loadOperator: byCategory('operator'),
    loadSkin: byCategory('skin'),
    loadWeapon: (weaponId, lookId) => lookId
      ? load({category: 'weaponLook', id: lookId})
      : load({category: 'weapon', id: weaponId}),
    loadWeaponView: byCategory('weaponView'),
    loadEnemy: byCategory('enemy'),
    loadProp: byCategory('prop'),
    loadBanner: byCategory('banner'),
    loadTerrain: byCategory('terrain'),
    preload: (refs) => Promise.all(refs.map((ref) => load(ref))),
    clearCache: () => cache.clear(),
  };
}

/** Shared default loader (base URL from Vite). */
export const assets: AssetLoader = createAssetLoader();

/** Uniformly scale a loaded group so its bounding-box height is `height`
 *  metres and its base sits on y=0 (operators/enemies/props convention).
 *  Returns the group for chaining. No-op on empty geometry. */
export function normalizeToHeight(group: THREE.Group, height: number): THREE.Group {
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  if (!size.y || !Number.isFinite(size.y)) return group;
  const s = height / size.y;
  group.scale.multiplyScalar(s);
  const scaled = new THREE.Box3().setFromObject(group);
  group.position.y -= scaled.min.y;
  return group;
}
