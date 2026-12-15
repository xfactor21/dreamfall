import * as THREE from 'three';
import {operatorById, weaponById, weaponLookById, worldById} from '@dreamfall/content';
import {operatorMesh} from '../characters/operatorMesh';
import {assetEntry, type AssetRef} from './manifest';

/** Procedural fallbacks for every GLB asset: if a .glb is missing, fails to
 *  fetch/parse (offline, fresh clone before `node tools/generate-assets.mjs`,
 *  single-file build), the loader returns one of these instead of breaking
 *  the scene. Same conventions as the GLBs: operators/enemies/props origin
 *  at feet/base facing +Z; weapons origin at grip, muzzle -Z. Operators
 *  reuse the designed operatorMesh rig; the rest are compact silhouettes
 *  keyed to the same palettes the generator bakes into the GLBs. */

type Palette = {body: string; trim: string; glow: string};
const mat = (color: string, rough = 0.6, metal = 0.35) =>
  new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal});
const glowMat = (color: string) => new THREE.MeshStandardMaterial(
  {color, emissive: color, emissiveIntensity: 1.4, roughness: 0.4});

function builder(name: string) {
  const g = new THREE.Group(); g.name = name;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material,
    x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true; g.add(mesh); return mesh;
  };
  return {g, add};
}

export function proceduralWeapon(weaponId: string, palette?: Palette): THREE.Group {
  const w = weaponById(weaponId);
  const p = palette ?? w.design;
  const {g, add} = builder(`fallback-weapon:${weaponId}`);
  const body = mat(p.body, 0.45, 0.55), trim = mat(p.trim, 0.3, 0.8);
  const glow = glowMat(p.glow), dark = mat('#171226', 0.5, 0.5);
  add(new THREE.BoxGeometry(0.07, 0.2, 0.09), dark, 0, -0.13, 0.02, 0.25); // grip
  switch (w.id) {
    case 'scattergun':
      add(new THREE.BoxGeometry(0.16, 0.15, 0.44), body, 0, 0.02, -0.08);
      for (const sx of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 14), trim,
          sx * 0.055, 0.05, -0.48, Math.PI / 2);
        add(new THREE.TorusGeometry(0.05, 0.014, 8, 18), glow, sx * 0.055, 0.05, -0.69);
      }
      break;
    case 'keytar-blaster':
      add(new THREE.BoxGeometry(0.3, 0.09, 0.62), body, 0, 0, -0.05, 0, 0, 0.1);
      add(new THREE.BoxGeometry(0.09, 0.06, 0.5), dark, 0.1, 0.1, -0.48, -0.18, 0, 0.1);
      for (let i = 0; i < 9; i++)
        add(new THREE.BoxGeometry(0.2, 0.025, 0.045),
          i % 2 ? dark : mat('#f5f0ff', 0.4, 0.1), -0.01, 0.06, 0.18 - i * 0.055, 0, 0, 0.1);
      add(new THREE.SphereGeometry(0.045, 12, 10), glow, 0.13, 0.18, -0.77);
      break;
    case 'monolith-lance':
      add(new THREE.BoxGeometry(0.09, 0.13, 0.7), body, 0, 0.02, -0.1);
      add(new THREE.CylinderGeometry(0.026, 0.034, 0.62, 12), trim, 0, 0.04, -0.72, Math.PI / 2);
      for (const sx of [-1, 1])
        add(new THREE.ConeGeometry(0.03, 0.34, 8), trim, sx * 0.07, 0.04, -1.12, -Math.PI / 2);
      add(new THREE.OctahedronGeometry(0.09), glow, 0, 0.04, -1.02).scale.set(0.8, 1.5, 0.8);
      break;
    default: // pulse-rifle
      add(new THREE.BoxGeometry(0.11, 0.16, 0.52), body, 0, 0.02, -0.12);
      add(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 12), trim, 0, 0.05, -0.52, Math.PI / 2);
      add(new THREE.TorusGeometry(0.075, 0.02, 8, 20), glow, 0, 0.05, -0.68);
      add(new THREE.BoxGeometry(0.06, 0.09, 0.2), glow, 0, -0.04, -0.18);
  }
  return g;
}

export function proceduralEnemy(enemyId: string): THREE.Group {
  const entry = assetEntry('enemy', enemyId);
  const world = worldById(entry?.level ?? 'clock');
  const role = entry?.role ?? 'grunt';
  const {g, add} = builder(`fallback-enemy:${enemyId}`);
  const body = mat(world.block, 0.65), dark = mat('#14101f', 0.55);
  const trim = mat(world.trim[0]!, 0.35, 0.65), accent = glowMat(world.trim[1]!);
  const eye = glowMat('#ff3355');
  if (role === 'floater') {
    add(new THREE.SphereGeometry(0.34, 20, 16), body, 0, 1.35, 0);
    add(new THREE.TorusGeometry(0.48, 0.05, 8, 24), trim, 0, 1.35, 0, Math.PI / 2.4);
    add(new THREE.SphereGeometry(0.11, 14, 12), eye, 0, 1.38, 0.3);
    add(new THREE.ConeGeometry(0.09, 0.3, 8), dark, 0, 0.92, 0, Math.PI);
    return g;
  }
  const W = role === 'brute' ? 1.35 : 1;
  for (const sx of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.15 * W, 0.5, 4, 10), dark, sx * 0.2 * W, 0.46, 0);
    add(new THREE.SphereGeometry(0.24 * W, 14, 12), body, sx * 0.52 * W, 1.5, 0);
    add(new THREE.CapsuleGeometry(0.12 * W, 0.5, 4, 10), body,
      sx * 0.5 * W, 1.12, 0.16, 0.8, 0, sx * 0.3);
  }
  add(new THREE.CapsuleGeometry(0.42 * W, 0.6, 6, 16), body, 0, 1.2, 0).scale.z = 0.85;
  add(new THREE.SphereGeometry(0.3, 18, 16), dark, 0, 1.84, 0);
  for (const sx of [-1, 1])
    add(new THREE.SphereGeometry(0.045, 10, 8), eye, sx * 0.11, 1.88, 0.27);
  add(new THREE.OctahedronGeometry(0.11), accent, 0, 1.34, 0.38).scale.set(0.8, 1.4, 0.4);
  add(new THREE.TorusGeometry(0.2, 0.05, 8, 18), trim, 0, 1.32, -0.42);
  return g;
}

export function proceduralProp(propId: string): THREE.Group {
  const {g, add} = builder(`fallback-prop:${propId}`);
  const dark = mat('#1a1030', 0.55), trim = mat('#c9973f', 0.3, 0.8);
  switch (propId) {
    case 'void-crystal':
      add(new THREE.CylinderGeometry(0.55, 0.7, 0.25, 8), dark, 0, 0.12, 0);
      add(new THREE.OctahedronGeometry(0.42), mat('#6d3aa8', 0.25, 0.2), 0, 1.05, 0)
        .scale.set(0.75, 2.1, 0.75);
      add(new THREE.OctahedronGeometry(0.2), glowMat('#22d3ee'), -0.4, 0.55, -0.12, 0, 0, 0.4)
        .scale.set(0.7, 1.8, 0.7);
      break;
    case 'burrow-mushroom':
      add(new THREE.CylinderGeometry(0.2, 0.34, 1.1, 14), mat('#e8dcc0', 0.85, 0.05), 0, 0.55, 0);
      add(new THREE.SphereGeometry(0.85, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
        mat('#2c8a5e', 0.75, 0.05), 0, 1.08, 0).scale.y = 0.75;
      for (const a of [0.3, 2.5, 4.8])
        add(new THREE.SphereGeometry(0.11, 10, 8), glowMat('#78ffaa'),
          Math.cos(a) * 0.58, 1.42, Math.sin(a) * 0.58).scale.y = 0.6;
      break;
    case 'clock-gear':
      add(new THREE.TorusGeometry(0.62, 0.14, 10, 28), trim, 0, 0.85, 0);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        add(new THREE.BoxGeometry(0.16, 0.22, 0.16), trim,
          Math.cos(a) * 0.8, 0.85 + Math.sin(a) * 0.8, 0, 0, 0, a + Math.PI / 2);
      }
      break;
    case 'jump-pad':
      add(new THREE.CylinderGeometry(0.85, 1.0, 0.18, 24), dark, 0, 0.09, 0);
      add(new THREE.TorusGeometry(0.78, 0.05, 8, 32), glowMat('#22d3ee'),
        0, 0.19, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 24), glowMat('#22d3ee'), 0, 0.19, 0);
      break;
    case 'lantern-post':
      add(new THREE.CylinderGeometry(0.045, 0.06, 2.1, 10), dark, 0, 1.15, 0);
      add(new THREE.SphereGeometry(0.14, 16, 12), glowMat('#ffc440'), 0, 2.42, 0);
      add(new THREE.ConeGeometry(0.3, 0.24, 4), trim, 0, 2.75, 0, 0, Math.PI / 4);
      break;
    default: // dream-cell crate
      add(new THREE.BoxGeometry(0.8, 0.8, 0.8), mat('#3b3554', 0.6), 0, 0.4, 0);
      for (const r of [Math.PI / 4, -Math.PI / 4])
        add(new THREE.BoxGeometry(0.42, 0.08, 0.04), glowMat('#ff2d95'), 0, 0.42, 0.42, 0, 0, r);
  }
  return g;
}

/** Fallback group for any manifest asset (fresh group per call). */
export function proceduralFallback(ref: AssetRef): THREE.Group {
  switch (ref.category) {
    case 'operator': return operatorMesh(operatorById(ref.id));
    case 'weapon': return proceduralWeapon(ref.id);
    case 'weaponLook': {
      const look = weaponLookById(ref.id);
      return look ? proceduralWeapon(look.weaponId, look.palette)
        : proceduralWeapon('pulse-rifle');
    }
    case 'enemy': return proceduralEnemy(ref.id);
    case 'prop': return proceduralProp(ref.id);
    case 'banner': {
      const {g,add}=builder(`fallback-banner:${ref.id}`);
      add(new THREE.CylinderGeometry(0.05,0.07,3.2,10),mat('#1a1030',0.5,0.6),0,1.6,0);
      add(new THREE.BoxGeometry(1.5,0.12,0.12),mat('#c9973f',0.3,0.85),0,3.15,0);
      add(new THREE.BoxGeometry(1.35,2.0,0.05),glowMat('#ff2d95'),0,2.05,0);
      add(new THREE.OctahedronGeometry(0.28),glowMat('#22d3ee'),0,2.1,0.08).scale.z=0.35;
      return g;
    }
    case 'terrain': {
      const {g,add}=builder(`fallback-${ref.category}:${ref.id}`);
      add(new THREE.CylinderGeometry(0.8,1.1,0.35,10),mat('#241640',0.7),0,0.17,0);
      add(new THREE.OctahedronGeometry(0.75),mat('#6d3aa8',0.35,0.4),0,1.25,0).scale.set(0.8,1.7,0.8);
      add(new THREE.TorusGeometry(0.55,0.07,8,24),glowMat('#ff2d95'),0,1.3,0,Math.PI/2.4);
      return g;
    }
  }
}
