import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Static-mesh merge for GLB props/banners/terrain (0.10 Pass 1).
 *
 *  Generated GLBs carry 24-93 meshes each; for a static prop every
 *  mesh sharing a material can be one draw call. Merging bakes each
 *  mesh's transform (relative to `root`) into cloned geometry and
 *  groups by material. SkinnedMeshes and multi-material meshes are
 *  never touched, and names matching `keepNamed` stay separate
 *  (animated parts, gameplay lookups). Original geometries are NOT
 *  disposed — clones may share geometry with a cached master.
 *
 *  Operators/enemies are deliberately not merged here: operators
 *  merge by (bone, material) in characters/rig.ts, enemies keep
 *  named parts for the animation overlay. */
const ANIMATED_NAME =
  /^(wing|rotor|orbit|paw|leg|arm|head|tail|tendril|jaw|fin)-|pendulum|gear|^(gate_bars|banner_|suit_spire_|chandelier_)/;
// 0.24.18 castle: LOD2 ships no clips, so the loader's clip-target
// exemption cannot protect its gate_bars/banner/suit/chandelier
// subtrees — the name exemption above keeps them unmerged so the
// LOD2 gate_bars node can still be moved by the gate state machine.

export interface MergeReport {before: number; after: number}

export function mergeStaticMeshes(root: THREE.Group,
    opts: {keepNamed?: RegExp;
      /** Node names targeted by the GLB's animation clips (loader
       *  passes these): those nodes AND their subtrees are exempt —
       *  merging would bake the rest pose and kill the clip (0.24.3
       *  tea-party cups_rattle/table_shake/chair_tip). */
      animatedNames?: ReadonlySet<string>} = {}): MergeReport {
  const keep = opts.keepNamed ?? ANIMATED_NAME;
  const animated = opts.animatedNames;
  root.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const byMaterial = new Map<string, THREE.Mesh[]>();
  let before = 0;
  const walk = (o: THREE.Object3D, inAnimated: boolean) => {
    const exempt = inAnimated || (animated?.has(o.name) ?? false);
    if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) {
      before++;
      if (!exempt && !Array.isArray(o.material) && !keep.test(o.name)) {
        const list = byMaterial.get(o.material.uuid) ?? [];
        list.push(o);
        byMaterial.set(o.material.uuid, list);
      }
    }
    for (const child of o.children) walk(child, exempt);
  };
  walk(root, false);
  let after = before;
  for (const meshes of byMaterial.values()) {
    if (meshes.length < 2) continue;
    const anyColor = meshes.some((m) => m.geometry.attributes.color);
    const geos = meshes.map((mesh) => {
      let geo = mesh.geometry.clone();
      const rel = new THREE.Matrix4()
        .multiplyMatrices(rootInverse, mesh.matrixWorld);
      geo.applyMatrix4(rel);
      if (geo.index) geo = geo.toNonIndexed();
      for (const attr of Object.keys(geo.attributes))
        if (!['position', 'normal', 'uv', 'color'].includes(attr))
          geo.deleteAttribute(attr);
      const n = geo.attributes.position!.count;
      if (!geo.attributes.uv)
        geo.setAttribute('uv',
          new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      if (anyColor && !geo.attributes.color) {
        const white = new Float32Array(n * 3).fill(1);
        geo.setAttribute('color', new THREE.BufferAttribute(white, 3));
      }
      if (!anyColor) geo.deleteAttribute('color');
      return geo;
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) continue; // attribute mismatch — leave meshes as-is
    const first = meshes[0]!;
    const mesh = new THREE.Mesh(merged, first.material);
    mesh.name = `merged:${first.name || 'static'}`;
    mesh.castShadow = meshes.some((m) => m.castShadow);
    mesh.receiveShadow = meshes.some((m) => m.receiveShadow);
    mesh.userData = {mergedCount: meshes.length};
    for (const m of meshes) m.removeFromParent();
    root.add(mesh);
    after -= meshes.length - 1;
  }
  return {before, after};
}
