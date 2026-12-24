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
  /** Menu/loadout/store preview model (0.24.3, e.g. 'clock-preview'). */
  loadOperatorPreview(id: string): Promise<LoadedAsset>;
  /** Skin model override (0.18): 'card-knight-spades' | 'alice-mirror'. */
  loadSkin(id: string): Promise<LoadedAsset>;
  /** lookId (store look) wins over the base weapon model when given. */
  loadWeapon(weaponId: string, lookId?: string): Promise<LoadedAsset>;
  /** FPS viewmodel GLB (weapons pack; extras.weaponViews). */
  loadWeaponView(weaponId: string): Promise<LoadedAsset>;
  /** Weapons-pack world GLB for a non-roster weapon (Chrono Loom). */
  loadPackWeapon(weaponId: string): Promise<LoadedAsset>;
  loadEnemy(id: string): Promise<LoadedAsset>;
  loadProp(id: string): Promise<LoadedAsset>;
  loadBanner(id: string): Promise<LoadedAsset>;
  loadTerrain(id: string): Promise<LoadedAsset>;
  preload(refs: AssetRef[]): Promise<LoadedAsset[]>;
  clearCache(): void;
}

/** Weapons-pack LOD switching (pack v3): world GLBs ship LOD0 (part_*
 *  children, animated) + LOD1 + LOD2 sibling nodes, ALL visible in the
 *  file. Wrap them in a THREE.LOD so exactly one level renders, picked
 *  by camera distance each frame (LOD0 < 18 m, LOD1 < 45 m, else
 *  LOD2). View GLBs carry LOD0 only and are left untouched. Returns
 *  true when a multi-LOD set was wrapped. Idempotent per clone. */
export const WEAPON_LOD_DISTANCES = [0, 18, 45] as const;
export function applyWeaponLods(group: THREE.Object3D): boolean {
  const levels: THREE.Object3D[] = [];
  group.traverse((o) => {
    const m = /^LOD([0-2])$/.exec(o.name);
    if (m && o.parent && !(o.parent instanceof THREE.LOD))
      levels[Number(m[1])] = o;
  });
  const present = levels.filter(Boolean);
  if (present.length < 2) {
    // Single level (view GLB): make sure it is the visible one.
    present.forEach((o) => { o.visible = true; });
    return false;
  }
  const parent = present[0]!.parent!;
  const lod = new THREE.LOD();
  lod.name = 'weapon-lod';
  parent.add(lod);
  present.forEach((node, i) => {
    node.visible = i === 0;
    lod.addLevel(node, WEAPON_LOD_DISTANCES[i] ?? 45);
  });
  return true;
}
/** Force a weapon LOD level (0/1/2) regardless of camera distance —
 *  for previews/tests; pass null to return to distance switching. */
export function setWeaponLodLevel(group: THREE.Object3D,
    level: number | null): boolean {
  let found = false;
  group.traverse((o) => {
    if (o instanceof THREE.LOD && o.name === 'weapon-lod') {
      found = true;
      o.autoUpdate = level === null;
      if (level !== null)
        o.levels.forEach((l, i) => { l.object.visible = i === level; });
    }
  });
  return found;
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
      if (ref.category === 'weapon' || ref.category === 'weaponView' ||
          ref.category === 'packWeapon')
        group.userData.weaponLod = applyWeaponLods(group);
      if ((options.mergeStatic ?? true) &&
          (ref.category === 'prop' || ref.category === 'banner' ||
           ref.category === 'terrain')) {
        // Animated nodes (clip targets + subtrees) never merge —
        // baking them would freeze the clip at its rest pose.
        const animatedNames = new Set<string>();
        for (const clip of animations)
          for (const track of clip.tracks) {
            const nodeName =
              THREE.PropertyBinding.parseTrackName(track.name).nodeName;
            if (nodeName) animatedNames.add(nodeName);
          }
        group.userData.mergeReport =
          mergeStaticMeshes(group, {animatedNames});
      }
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
    loadOperatorPreview: byCategory('operatorPreview'),
    loadSkin: byCategory('skin'),
    loadWeapon: (weaponId, lookId) => lookId
      ? load({category: 'weaponLook', id: lookId})
      : load({category: 'weapon', id: weaponId}),
    loadWeaponView: byCategory('weaponView'),
    loadPackWeapon: byCategory('packWeapon'),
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
