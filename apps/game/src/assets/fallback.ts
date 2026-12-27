import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {AVATAR_SKINS, operatorById, weaponById, weaponLookById, worldById} from '@dreamfall/content';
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
  add(new THREE.CapsuleGeometry(0.042, 0.13, 4, 12), dark, 0, -0.13, 0.02, 0.25); // grip
  switch (w.id) {
    case 'scattergun':
      add(new THREE.CapsuleGeometry(0.09, 0.34, 5, 16), body, 0, 0.02, -0.08, Math.PI / 2);
      for (const sx of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 14), trim,
          sx * 0.055, 0.05, -0.48, Math.PI / 2);
        add(new THREE.TorusGeometry(0.05, 0.014, 8, 18), glow, sx * 0.055, 0.05, -0.69);
      }
      break;
    case 'keytar-blaster':
      add(new RoundedBoxGeometry(0.3, 0.09, 0.62, 3, 0.04), body, 0, 0, -0.05, 0, 0, 0.1);
      add(new THREE.BoxGeometry(0.09, 0.06, 0.5), dark, 0.1, 0.1, -0.48, -0.18, 0, 0.1);
      for (let i = 0; i < 9; i++)
        add(new THREE.BoxGeometry(0.2, 0.025, 0.045),
          i % 2 ? dark : mat('#f5f0ff', 0.4, 0.1), -0.01, 0.06, 0.18 - i * 0.055, 0, 0, 0.1);
      add(new THREE.SphereGeometry(0.045, 12, 10), glow, 0.13, 0.18, -0.77);
      break;
    case 'monolith-lance':
      add(new THREE.CapsuleGeometry(0.07, 0.58, 5, 16), body, 0, 0.02, -0.1, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.026, 0.034, 0.62, 12), trim, 0, 0.04, -0.72, Math.PI / 2);
      for (const sx of [-1, 1])
        add(new THREE.ConeGeometry(0.03, 0.34, 8), trim, sx * 0.07, 0.04, -1.12, -Math.PI / 2);
      add(new THREE.OctahedronGeometry(0.09), glow, 0, 0.04, -1.02).scale.set(0.8, 1.5, 0.8);
      break;
    case 'glitch-smg':
      add(new THREE.CapsuleGeometry(0.075, 0.3, 5, 14), body, 0, 0.02, -0.08, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.042, 0.042, 0.3, 14), dark, 0, 0.05, -0.5, Math.PI / 2);
      add(new THREE.BoxGeometry(0.05, 0.26, 0.07), dark, 0, -0.18, -0.22, 0.12);
      break;
    case 'echo-burst-rifle':
      add(new THREE.CapsuleGeometry(0.078, 0.44, 5, 16), body, 0, 0.02, -0.12, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 12), trim, 0, 0.05, -0.58, Math.PI / 2);
      for (let i = 0; i < 3; i++)
        add(new THREE.TorusGeometry(0.055, 0.014, 8, 18), glow, 0, 0.05, -0.62 - i * 0.07);
      break;
    case 'comet-bazooka':
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 20), body, 0, 0.06, -0.22, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.16, 0.11, 0.22, 20), trim, 0, 0.06, -0.78, Math.PI / 2);
      add(new THREE.ConeGeometry(0.07, 0.24, 14), glow, 0, 0.06, -0.72, -Math.PI / 2);
      break;
    case 'nightmare-sword':
      add(new THREE.BoxGeometry(0.018, 0.11, 0.95), trim, 0, 0.02, -0.62);
      add(new THREE.BoxGeometry(0.3, 0.045, 0.07), dark, 0, 0.02, -0.12, 0, 0, 0.12);
      add(new THREE.SphereGeometry(0.045, 14, 12), glow, 0, 0.02, -0.12);
      add(new THREE.CylinderGeometry(0.032, 0.036, 0.26, 12), dark, 0, 0.02, 0.05, Math.PI / 2);
      break;
    case 'prism-beam':
      add(new THREE.CapsuleGeometry(0.08, 0.4, 5, 16), body, 0, 0.02, -0.1, Math.PI / 2);
      for (let i = 0; i < 4; i++)
        add(new THREE.TorusGeometry(0.075 - i * 0.01, 0.016, 8, 20), trim, 0, 0.05, -0.42 - i * 0.11);
      add(new THREE.OctahedronGeometry(0.1), glow, 0, 0.05, -0.92).scale.set(0.75, 1.4, 0.75);
      break;
    default: // pulse-rifle
      add(new THREE.CapsuleGeometry(0.082, 0.4, 5, 16), body, 0, 0.02, -0.12, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 12), trim, 0, 0.05, -0.52, Math.PI / 2);
      add(new THREE.TorusGeometry(0.075, 0.02, 8, 20), glow, 0, 0.05, -0.68);
      add(new THREE.BoxGeometry(0.06, 0.09, 0.2), glow, 0, -0.04, -0.18);
  }
  return g;
}

export type EnemyMotion = 'ground' | 'hover' | 'fly';
export interface EnemyVisualSpec {
  motion: EnemyMotion;
  /** Visual hover offset above the bot's ground position (metres). */
  hover: number;
  bobAmp: number;
  /** Hit capsule centre height / radius / cylinder length (pre-scale). */
  hitY: number; hitRadius: number; hitLength: number;
  barY: number;
  muzzle: [number, number, number];
}
/** Per-archetype runtime visual contract — see docs/ENEMY-DESIGN-BETA6.md.
 *  Geometry heights match the GLBs (feet origin, flyers' bodies ~1.4 m up)
 *  so fallback -> GLB swap does not pop. */
export const ENEMY_VISUALS: Record<string, EnemyVisualSpec> = {
  'tick-drone':        {motion:'fly',   hover:0.42,bobAmp:0.13,hitY:1.42,hitRadius:0.5, hitLength:0.5, barY:2.45,muzzle:[0,1.46,0.62]},
  'cog-sentry':        {motion:'ground',hover:0,   bobAmp:0.03,hitY:1.35,hitRadius:0.42,hitLength:1.5, barY:2.85,muzzle:[0.58,1.52,1.45]},
  'pendulum-brute':    {motion:'ground',hover:0,   bobAmp:0.02,hitY:1.25,hitRadius:0.66,hitLength:1.2, barY:2.85,muzzle:[0,1.7,0.72]},
  'echo-wraith':       {motion:'hover', hover:0.22,bobAmp:0.1, hitY:1.5, hitRadius:0.44,hitLength:1.3, barY:2.85,muzzle:[0,1.66,0.55]},
  'void-eye':          {motion:'fly',   hover:0.55,bobAmp:0.12,hitY:1.52,hitRadius:0.48,hitLength:0.55,barY:2.6, muzzle:[0,1.21,1.05]},
  'code-stalker':      {motion:'ground',hover:0,   bobAmp:0.03,hitY:1.0, hitRadius:0.58,hitLength:0.8, barY:2.2, muzzle:[0,1.05,1.35]},
  'firefly-wisp':      {motion:'fly',   hover:0.4, bobAmp:0.14,hitY:1.48,hitRadius:0.44,hitLength:0.5, barY:2.5, muzzle:[0,1.55,0.85]},
  'spore-husk':        {motion:'ground',hover:0,   bobAmp:0.025,hitY:1.05,hitRadius:0.55,hitLength:1.1,barY:2.35,muzzle:[0,1.1,0.62]},
  'thorn-brute':       {motion:'ground',hover:0,   bobAmp:0.02,hitY:1.45,hitRadius:0.6, hitLength:1.7, barY:3.25,muzzle:[0,1.6,0.62]},
  // Authored Wonderland rigs: 0.15.2 Chris models — Crimson Heart
  // Knight 1.76 m, Neon Royal Teapot 1.01 m (brute tiers scale it),
  // Phantom Trickster 3.5 m (spawn scale 0.72), Cheshire HQ, Queen.
  'card-knight-sentry':{motion:'ground',hover:0.02,bobAmp:0.02,hitY:1.05,hitRadius:0.55,hitLength:1.0, barY:2.15,muzzle:[0.45,1.25,0.65]},
  'phantom-trickster': {motion:'hover', hover:0.1, bobAmp:0.07,hitY:1.76,hitRadius:0.72,hitLength:2.0, barY:3.75,muzzle:[0.85,2.3,0.8]},
  'cheshire-drone':    {motion:'fly',   hover:0.2, bobAmp:0.12,hitY:1.45,hitRadius:0.5, hitLength:0.7, barY:2.85,muzzle:[0,1.55,0.62]},
  // HQ twin: identical visual contract to stock (A/B is mesh-only).
  'cheshire-hq':       {motion:'fly',   hover:0.2, bobAmp:0.12,hitY:1.45,hitRadius:0.5, hitLength:0.7, barY:2.85,muzzle:[0,1.55,0.62]},
  'neon-royal-teapot': {motion:'hover', hover:0.05,bobAmp:0.05,hitY:0.6, hitRadius:0.58,hitLength:0.35,barY:1.3, muzzle:[0.3,0.72,0.55]},
  // 0.24.23 Chris Hatter (hat top 1.85m in game) + March Hare
  // (ear tips 2.05m, chained teapot flail floats at his left).
  'mad-hatter-brute':  {motion:'ground',hover:0,   bobAmp:0.05, hitY:0.95,hitRadius:0.5, hitLength:1.0, barY:2.1, muzzle:[0.3,1.3,0.5]},
  'march-hare':        {motion:'ground',hover:0,   bobAmp:0.09, hitY:1.05,hitRadius:0.48,hitLength:1.1, barY:2.3, muzzle:[0.6,1.15,0.5]},
  'queen-of-hearts-eye':{motion:'hover',hover:0.3, bobAmp:0.09,hitY:1.55,hitRadius:0.58,hitLength:1.1, barY:2.95,muzzle:[0,1.62,0.72]},
  'red-queen':         {motion:'hover', hover:0.15,bobAmp:0.05,hitY:1.9, hitRadius:0.62,hitLength:2.2, barY:4.3, muzzle:[0.65,2.3,0.75]},
  'alice-mirror':      {motion:'ground',hover:0,   bobAmp:0.02,hitY:1.3, hitRadius:0.42,hitLength:1.7, barY:3.3, muzzle:[0,1.6,0.5]},
  'dreamworld-wraith': {motion:'hover', hover:0.24,bobAmp:0.09,hitY:1.6, hitRadius:0.44,hitLength:1.5, barY:3.05,muzzle:[0.59,0.85,0.72]},
  // 0.9 Ch.5/Ch.6 roster — procedural-first (no GLB yet; fallback IS the mesh)
  'thread-wraith':     {motion:'fly',   hover:0.5, bobAmp:0.16,hitY:1.5, hitRadius:0.42,hitLength:0.7, barY:2.7, muzzle:[0,1.5,0.7]},
  'echo-archer':       {motion:'ground',hover:0,   bobAmp:0.02,hitY:1.35,hitRadius:0.42,hitLength:1.5, barY:2.9, muzzle:[0.5,1.55,0.9]},
  'spool-golem':       {motion:'ground',hover:0,   bobAmp:0.03,hitY:1.15,hitRadius:0.68,hitLength:1.1, barY:2.6, muzzle:[0,1.25,0.95]},
  'shard-bat':         {motion:'fly',   hover:0.55,bobAmp:0.17,hitY:1.5, hitRadius:0.44,hitLength:0.5, barY:2.55,muzzle:[0,1.42,0.66]},
  'monolith-acolyte':  {motion:'ground',hover:0,   bobAmp:0.03,hitY:1.35,hitRadius:0.44,hitLength:1.5, barY:2.9, muzzle:[0.42,1.45,0.95]},
  'husk-brute':        {motion:'ground',hover:0,   bobAmp:0.02,hitY:1.3, hitRadius:0.64,hitLength:1.4, barY:3.0, muzzle:[0,1.5,0.75]},
  'monolith-warden':   {motion:'hover', hover:0.25,bobAmp:0.07,hitY:1.45,hitRadius:0.66,hitLength:1.5, barY:3.3, muzzle:[0,1.65,0.85]},
};
export const enemyVisualSpec = (enemyId: string): EnemyVisualSpec =>
  ENEMY_VISUALS[enemyId] ?? {motion:'ground',hover:0,bobAmp:0.03,hitY:1.1,
    hitRadius:0.46,hitLength:1.15,barY:2.62,muzzle:[0.14,1.34,0.95]};

const ENEMY_PALETTES: Record<string, Palette & {cloth: string}> = {
  'tick-drone':        {body:'#4a3470',trim:'#c9973f',glow:'#22d3ee',cloth:'#2c1c4d'},
  'cog-sentry':        {body:'#4a3470',trim:'#c9973f',glow:'#ff2d95',cloth:'#2c1c4d'},
  'pendulum-brute':    {body:'#3d2a5e',trim:'#c9973f',glow:'#ffc440',cloth:'#241640'},
  'echo-wraith':       {body:'#3b2a6e',trim:'#a855f7',glow:'#22d3ee',cloth:'#241640'},
  'void-eye':          {body:'#2a1650',trim:'#a855f7',glow:'#ff2d95',cloth:'#1c0a3d'},
  'code-stalker':      {body:'#241640',trim:'#22d3ee',glow:'#ff2d95',cloth:'#160b33'},
  'firefly-wisp':      {body:'#245c3a',trim:'#ffc440',glow:'#78ffaa',cloth:'#12301e'},
  'spore-husk':        {body:'#e8dcc0',trim:'#2c8a5e',glow:'#78ffaa',cloth:'#8a6a3f'},
  'thorn-brute':       {body:'#4a3620',trim:'#2c8a5e',glow:'#78ffaa',cloth:'#2e2013'},
  'card-knight-sentry':{body:'#3a1a66',trim:'#ffc440',glow:'#b45cff',cloth:'#07070c'},
  'cheshire-drone':    {body:'#5e2a7a',trim:'#ff78dc',glow:'#22d3ee',cloth:'#3b1d5e'},
  'cheshire-hq':       {body:'#3a2a8a',trim:'#22d3ee',glow:'#ff2d95',cloth:'#241a5e'},
  'neon-royal-teapot': {body:'#7a1e4a',trim:'#ffc440',glow:'#ff2d95',cloth:'#4a0d2e'},
  'phantom-trickster': {body:'#14101f',trim:'#ffc440',glow:'#ff2d95',cloth:'#241640'},
  'mad-hatter-brute':  {body:'#3a2a5e',trim:'#ffc440',glow:'#ff2d95',cloth:'#241640'},
  'march-hare':        {body:'#5e1226',trim:'#f5f0ff',glow:'#ff2d95',cloth:'#2a0a1e'},
  'queen-of-hearts-eye':{body:'#5e1226',trim:'#ffc440',glow:'#ff3355',cloth:'#4a0d20'},
  'red-queen':         {body:'#8a0f2e',trim:'#ffc440',glow:'#ff2d95',cloth:'#14060f'},
  'alice-mirror':      {body:'#3a6ea8',trim:'#c8d2ff',glow:'#22d3ee',cloth:'#f5f0ff'},
  'dreamworld-wraith': {body:'#3b2a6e',trim:'#a855f7',glow:'#22d3ee',cloth:'#241640'},
  'thread-wraith':     {body:'#4a2c7a',trim:'#ff78dc',glow:'#22d3ee',cloth:'#2c1650'},
  'echo-archer':       {body:'#8a9ab8',trim:'#c8d2ff',glow:'#ff78dc',cloth:'#3a4a6e'},
  'spool-golem':       {body:'#6e4a2c',trim:'#ffc440',glow:'#ff2d95',cloth:'#3a2a18'},
  'shard-bat':         {body:'#1c1030',trim:'#ff2d5f',glow:'#ff7847',cloth:'#120826'},
  'monolith-acolyte':  {body:'#241640',trim:'#ff2d5f',glow:'#ff3355',cloth:'#160b33'},
  'husk-brute':        {body:'#3a2c3a',trim:'#ff7847',glow:'#ffc440',cloth:'#241a24'},
  'monolith-warden':   {body:'#150a33',trim:'#ff2d5f',glow:'#ffc440',cloth:'#0d0524'},
};

/** Distinct procedural enemy mesh per archetype (Beta 6 body plans, see
 *  docs/ENEMY-DESIGN-BETA6.md). This is the instant/offline/single-file
 *  visual; bots/dummies.ts swaps the GLB in async when it loads. Named
 *  wing-/rotor-/orbit-/paw- parts are animated by Dummies. */
export function proceduralEnemy(enemyId: string): THREE.Group {
  const entry = assetEntry('enemy', enemyId);
  const world = worldById(entry?.level ?? 'clock');
  const p = ENEMY_PALETTES[enemyId] ??
    {body: world.block, trim: world.trim[0]!, glow: world.trim[1]!, cloth: world.block};
  const {g, add} = builder(`fallback-enemy:${enemyId}`);
  const body = mat(p.body, 0.55, 0.35), bodyDark = mat('#1d1433', 0.62, 0.35);
  const dark = mat('#14101f', 0.55, 0.4), trim = mat(p.trim, 0.3, 0.85);
  const accent = glowMat(p.glow), eye = glowMat('#ff3355');
  const bone = mat('#e8dcc0', 0.7, 0.05), pale = mat('#f5f0ff', 0.38, 0.1);
  const cloth = mat(p.cloth, 0.9, 0.04), bark = mat('#4a3620', 0.94, 0.03);
  const capM = mat('#2c8a5e', 0.68, 0.05), heartM = glowMat('#c21847');
  const wingM = new THREE.MeshStandardMaterial({color: p.glow, emissive: p.glow,
    emissiveIntensity: 0.7, roughness: 0.2, transparent: true, opacity: 0.38,
    side: THREE.DoubleSide, depthWrite: false});
  const ell = (m: THREE.Material, x: number, y: number, z: number,
      rx: number, ry: number, rz: number, name = '', rxr = 0, ryr = 0, rzr = 0) => {
    const mesh = add(new THREE.SphereGeometry(0.5, 20, 15), m, x, y, z, rxr, ryr, rzr);
    mesh.scale.set(rx * 2, ry * 2, rz * 2); mesh.name = name; return mesh;
  };
  const limb = (m: THREE.Material, a: number[], b: number[], r0: number,
      r1: number, name = '') => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const mesh = add(new THREE.CylinderGeometry(r1, r0, len, 14), m,
      (a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2, (a[2]! + b[2]!) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      vb.sub(va).normalize());
    mesh.name = name;
    ell(m, a[0]!, a[1]!, a[2]!, r0, r0, r0, name);
    ell(m, b[0]!, b[1]!, b[2]!, r1, r1, r1, name);
    return mesh;
  };
  const tubeP = (m: THREE.Material, pts: number[][], r: number, name = '') => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((q) => new THREE.Vector3(...q)));
    const mesh = add(new THREE.TubeGeometry(curve, 20, r, 9), m, 0, 0, 0);
    mesh.name = name; return mesh;
  };
  const lathe = (m: THREE.Material, profile: [number, number][], x: number,
      y: number, z: number, name = '', sz = 1) => {
    const mesh = add(new THREE.LatheGeometry(
      profile.map(([r, h]) => new THREE.Vector2(r, h)), 26), m, x, y, z);
    mesh.scale.z = sz; mesh.name = name; return mesh;
  };
  const eyeBall = (x: number, y: number, z: number, r: number, iris = accent) => {
    ell(pale, x, y, z, r, r, r * 0.72, 'eye-sclera');
    ell(iris, x, y, z + r * 0.62, r * 0.52, r * 0.52, r * 0.3, 'eye-iris');
    ell(dark, x, y, z + r * 0.82, r * 0.26, r * 0.3, r * 0.18, 'eye-pupil');
  };
  const claw = (m: THREE.Material, x: number, y: number, z: number, s = 1) => {
    ell(m, x, y, z, 0.1 * s, 0.09 * s, 0.11 * s, 'claw-palm');
    for (let i = -1; i <= 1; i++)
      add(new THREE.ConeGeometry(0.028 * s, 0.24 * s, 10), bone,
        x + i * 0.09 * s, y - 0.08 * s, z + 0.14 * s, Math.PI / 2.4, 0, i * -0.3);
  };
  const teeth = (x: number, y: number, z: number, n: number, w: number,
      s = 1, flip = false) => {
    for (let i = 0; i < n; i++)
      add(new THREE.ConeGeometry(0.024 * s, 0.1 * s, 8), bone,
        x - w / 2 + (i / (n - 1)) * w, y, z, flip ? 0 : Math.PI);
  };
  const tendrils = (m: THREE.Material, cy: number, r: number, n: number,
      len: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      tubeP(m, [[Math.cos(a) * r, cy, Math.sin(a) * r],
        [Math.cos(a) * (r + 0.12), cy - len * 0.55, Math.sin(a) * (r + 0.12)],
        [Math.cos(a + 0.7) * (r + 0.2), cy - len, Math.sin(a + 0.7) * (r + 0.2)]],
        0.045, `tendril-${i}`);
    }
  };
  const orbitShards = (m: THREE.Material, cy: number, r: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const s = add(new THREE.OctahedronGeometry(0.06), m,
        Math.cos(a) * r, cy + Math.sin(a * 2) * 0.14, Math.sin(a) * r * 0.8);
      s.scale.set(0.7, 1.9, 0.7); s.name = 'orbit-shard';
    }
  };
  const rotor = (x: number, y: number, z: number, name: string) => {
    const grp = new THREE.Group(); grp.position.set(x, y, z); grp.name = name;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.028, 8, 26), trim);
    ring.rotation.x = Math.PI / 2; ring.castShadow = true; grp.add(ring);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), trim);
      const a = (i / 3) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.165, 0, Math.sin(a) * 0.165);
      blade.scale.set(0.32, 0.035, 0.1); blade.rotation.y = -a; grp.add(blade);
    }
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), accent));
    g.add(grp); return grp;
  };

  switch (enemyId) {
    case 'tick-drone': {
      ell(body, 0, 1.42, -0.05, 0.42, 0.34, 0.5, 'shell');
      ell(bodyDark, 0, 1.58, -0.12, 0.36, 0.22, 0.42, 'shell-dome');
      eyeBall(0, 1.46, 0.38, 0.17, eye);
      for (const sx of [-1, 1]) {
        tubeP(trim, [[sx*0.16,1.28,0.42],[sx*0.34,1.2,0.58],[sx*0.3,1.3,0.74]], 0.035, 'mandible');
        for (const sz of [-1, 1]) {
          tubeP(bodyDark, [[sx*0.3,1.52,sz*0.28],[sx*0.62,1.66,sz*0.42],[sx*0.78,1.62,sz*0.5]], 0.04, 'rotor-arm');
          rotor(sx * 0.8, 1.68, sz * 0.52, `rotor-${sx < 0 ? 'l' : 'r'}${sz < 0 ? 'b' : 'f'}`);
        }
        for (let i = 0; i < 3; i++)
          limb(dark, [sx*0.3,1.18,0.28-i*0.28], [sx*0.48,0.82,0.34-i*0.3], 0.045, 0.025, 'dangle-leg');
      }
      const gear = add(new THREE.TorusGeometry(0.34, 0.07, 10, 26), accent, 0, 1.48, -0.62);
      gear.name = 'orbit-gear';
      add(new THREE.ConeGeometry(0.07, 0.34, 12), dark, 0, 1.02, -0.28, Math.PI / 1.25);
      break;
    }
    case 'cog-sentry': {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        const hip = [Math.cos(a)*0.26, 1.02, Math.sin(a)*0.26];
        const knee = [Math.cos(a)*0.52, 0.58, Math.sin(a)*0.52];
        const foot = [Math.cos(a)*0.44, 0.06, Math.sin(a)*0.44];
        limb(bodyDark, hip, knee, 0.1, 0.075, 'thigh');
        limb(trim, knee, foot, 0.065, 0.045, 'shin');
        ell(dark, foot[0]!, 0.05, foot[2]! + 0.05, 0.11, 0.05, 0.17, 'foot');
      }
      lathe(body, [[0.3,0],[0.38,0.14],[0.3,0.42],[0.34,0.68],[0.24,0.86],[0.13,0.98]], 0, 0.92, 0, 'torso', 0.88);
      ell(accent, 0, 1.42, 0.37, 0.07, 0.07, 0.05, 'chest-core');
      ell(trim, 0, 1.42, 0.28, 0.26, 0.26, 0.06, 'chest-gear');
      ell(dark, 0, 2.02, 0.02, 0.21, 0.24, 0.22, 'head');
      lathe(trim, [[0.24,0],[0.26,0.1],[0.2,0.26],[0.1,0.38],[0.02,0.44]], 0, 2.08, 0, 'helm');
      ell(eye, 0, 2.04, 0.2, 0.15, 0.035, 0.05, 'visor-slit');
      limb(body, [0.3,1.66,0.05], [0.52,1.42,0.3], 0.11, 0.09, 'lance-arm');
      limb(trim, [0.52,1.42,0.3], [0.58,1.5,1.35], 0.045, 0.03, 'lance-shaft');
      add(new THREE.ConeGeometry(0.075, 0.42, 14), accent, 0.59, 1.51, 1.55, Math.PI / 2);
      limb(body, [-0.3,1.66,0.05], [-0.5,1.4,0.28], 0.11, 0.09, 'shield-arm');
      ell(trim, -0.56, 1.42, 0.36, 0.42, 0.42, 0.07, 'gear-shield', 0.1, 0.35);
      ell(accent, -0.58, 1.42, 0.44, 0.08, 0.08, 0.05, 'shield-core');
      break;
    }
    case 'pendulum-brute': {
      ell(body, 0, 1.18, -0.05, 0.62, 0.58, 0.52, 'belly');
      ell(bodyDark, 0, 1.62, 0.08, 0.58, 0.42, 0.46, 'chest');
      for (const sx of [-1, 1]) {
        ell(bodyDark, sx*0.62, 1.78, 0.05, 0.3, 0.3, 0.3, 'shoulder-boulder');
        limb(body, [sx*0.62,1.7,0.08], [sx*0.82,1.0,0.22], 0.2, 0.17, 'upper-arm');
        limb(bodyDark, [sx*0.82,1.0,0.22], [sx*0.86,0.34,0.4], 0.19, 0.22, 'forearm');
        ell(dark, sx*0.86, 0.2, 0.48, 0.24, 0.18, 0.28, 'knuckle-fist');
        limb(bodyDark, [sx*0.34,0.78,-0.12], [sx*0.46,0.44,0.1], 0.19, 0.15, 'thigh');
        limb(dark, [sx*0.46,0.44,0.1], [sx*0.44,0.1,-0.02], 0.14, 0.11, 'shin');
        ell(dark, sx*0.44, 0.07, 0.12, 0.16, 0.07, 0.26, 'foot');
      }
      ell(dark, 0, 1.92, 0.34, 0.27, 0.25, 0.26, 'head');
      ell(trim, 0, 2.06, 0.48, 0.28, 0.09, 0.14, 'brow-ridge');
      for (const sx of [-1, 1]) ell(eye, sx*0.11, 1.96, 0.56, 0.045, 0.045, 0.04, 'eye');
      teeth(0, 1.82, 0.58, 5, 0.26, 1.1); teeth(0, 1.72, 0.58, 5, 0.24, 0.9, true);
      ell(trim, 1.14, 0.52, 1.0, 0.24, 0.24, 0.1, 'orbit-pendulum-bob');
      add(new THREE.ConeGeometry(0.09, 0.36, 12), accent, 1.14, 0.2, 1.0, Math.PI);
      ell(accent, 0, 1.5, -0.58, 0.44, 0.44, 0.08, 'back-gear');
      break;
    }
    case 'echo-wraith': case 'dreamworld-wraith': {
      const dw = enemyId === 'dreamworld-wraith';
      lathe(cloth, [[0.06,0],[0.3,0.28],[0.44,0.72],[0.42,1.12],[0.3,1.44],[0.16,1.62]],
        0, dw ? 0.5 : 0.42, -0.04, 'cloak', 0.9);
      tendrils(cloth, 0.72, 0.34, 7, 0.42);
      const hy = dw ? 2.16 : 1.98;
      ell(body, 0, hy - 0.26, 0.05, 0.29, 0.33, 0.27, 'shoulders');
      lathe(body, [[0.3,0],[0.34,0.16],[0.28,0.42],[0.14,0.62],[0.02,0.72]], 0, hy - 0.2, -0.04, 'hood');
      if (dw) {
        ell(pale, 0, hy, 0.18, 0.2, 0.26, 0.14, 'mask');
        for (const sx of [-1, 1]) ell(accent, sx*0.09, hy + 0.08, 0.31, 0.07, 0.02, 0.03, 'x-eye', 0, 0, sx * 0.7);
      } else {
        ell(dark, 0, hy, 0.16, 0.19, 0.24, 0.16, 'void-face');
        ell(eye, 0, hy + 0.06, 0.3, 0.14, 0.032, 0.04, 'eye-slit');
      }
      for (const sx of [-1, 1]) {
        limb(cloth, [sx*0.28,hy-0.22,0.06], [sx*0.56,hy-0.64,0.2], 0.09, 0.06, 'upper-arm');
        limb(bodyDark, [sx*0.56,hy-0.64,0.2], [sx*0.62,hy-1.06,0.42], 0.055, 0.04, 'forearm');
        claw(dark, sx*0.63, hy - 1.12, 0.48, 1.15);
        ell(accent, sx*0.4, hy - 0.4, -0.38, 0.05, 0.3, 0.14, 'echo-fin', 0.7, 0, sx * 0.45);
      }
      if (dw) ell(accent, 0.59, 0.8, 0.52, 0.12, 0.15, 0.12, 'lantern-glow');
      orbitShards(accent, hy - 0.36, 0.66, 6);
      break;
    }
    case 'void-eye': {
      eyeBall(0, 1.52, 0.08, 0.42, eye);
      ell(body, 0, 1.78, 0.02, 0.44, 0.2, 0.4, 'upper-lid', -0.35);
      ell(bodyDark, 0, 1.28, 0.02, 0.4, 0.16, 0.36, 'lower-lid', 0.3);
      ell(body, 0, 1.52, -0.3, 0.34, 0.36, 0.26, 'eye-socket');
      for (const sx of [-1, 1]) {
        ell(wingM, sx*0.58, 1.66, -0.18, 0.34, 0.045, 0.17,
          sx < 0 ? 'wing-left' : 'wing-right', 0, sx * -0.35, sx * 0.3);
        ell(eye, sx*0.42, 1.38, 0.22, 0.055, 0.055, 0.05, 'sensor-eye');
      }
      limb(trim, [0,1.16,-0.1], [0,1.2,0.85], 0.05, 0.035, 'sniper-barrel');
      add(new THREE.ConeGeometry(0.06, 0.3, 12), accent, 0, 1.21, 1.0, Math.PI / 2);
      const ring = add(new THREE.TorusGeometry(0.66, 0.032, 8, 36), accent, 0, 1.52, -0.05, Math.PI / 2.6, 0.3);
      ring.name = 'orbit-ring';
      orbitShards(accent, 1.52, 0.74, 4);
      break;
    }
    case 'code-stalker': {
      ell(body, 0, 1.02, -0.18, 0.52, 0.46, 0.78, 'body');
      ell(bodyDark, 0, 1.14, 0.34, 0.46, 0.42, 0.42, 'shoulders');
      ell(dark, 0, 1.06, 0.86, 0.3, 0.27, 0.36, 'head');
      ell(bodyDark, 0, 0.9, 1.12, 0.24, 0.13, 0.3, 'jaw');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.15, 1.14, 1.14, 0.05, 0.05, 0.04, 'eye');
        add(new THREE.ConeGeometry(0.07, 0.52, 10), dark, sx*0.26, 1.42, 0.68, -0.5, 0, sx * -0.4);
      }
      teeth(0, 0.98, 1.34, 6, 0.34, 1.2); teeth(0, 0.88, 1.34, 6, 0.32, 1, true);
      for (const sx of [-1, 1]) for (const sz of [0.42, -0.68]) {
        limb(bodyDark, [sx*0.36,0.92,sz], [sx*0.48,0.5,sz], 0.17, 0.13, 'leg-upper');
        limb(dark, [sx*0.48,0.5,sz], [sx*0.46,0.1,sz + 0.08], 0.12, 0.09, 'leg-lower');
        ell(dark, sx*0.46, 0.07, sz + 0.18, 0.15, 0.07, 0.24, 'paw');
      }
      for (let i = 0; i < 5; i++)
        ell(accent, 0, 1.48 - Math.abs(i-2)*0.06, 0.42 - i*0.34, 0.05,
          0.3 - Math.abs(i-2)*0.045, 0.12, 'spine-shard', 0.55);
      tubeP(bodyDark, [[0,1.0,-1.1],[0.24,0.76,-1.5],[0.12,0.44,-1.78],[-0.12,0.3,-1.95]], 0.075, 'tail');
      ell(accent, -0.14, 0.3, -2.02, 0.05, 0.16, 0.2, 'tail-blade', 0.9, 0, 0.3);
      break;
    }
    case 'firefly-wisp': {
      ell(body, 0, 1.42, -0.18, 0.3, 0.3, 0.46, 'abdomen');
      ell(accent, 0, 1.38, -0.66, 0.2, 0.2, 0.24, 'glow-tail');
      ell(bodyDark, 0, 1.5, 0.3, 0.26, 0.26, 0.26, 'thorax');
      ell(dark, 0, 1.62, 0.62, 0.2, 0.19, 0.2, 'head');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.12, 1.68, 0.76, 0.085, 0.1, 0.07, 'compound-eye');
        tubeP(dark, [[sx*0.08,1.78,0.68],[sx*0.2,2.0,0.8],[sx*0.3,2.08,0.72]], 0.016, 'antenna');
        ell(accent, sx*0.31, 2.09, 0.71, 0.04, 0.04, 0.04, 'antenna-light');
        ell(wingM, sx*0.62, 1.78, 0.08, 0.52, 0.035, 0.24,
          sx < 0 ? 'wing-left' : 'wing-right', 0, sx * 0.3, sx * 0.42);
        ell(wingM, sx*0.52, 1.66, -0.34, 0.42, 0.03, 0.2,
          sx < 0 ? 'wing-left-rear' : 'wing-right-rear', 0, sx * 0.55, sx * 0.3);
        for (let i = 0; i < 3; i++)
          limb(dark, [sx*0.2,1.3,0.42-i*0.3], [sx*0.4,0.94,0.5-i*0.32], 0.035, 0.02, 'dangle-leg');
      }
      break;
    }
    case 'spore-husk': {
      lathe(bone, [[0.44,0],[0.5,0.2],[0.4,0.62],[0.38,1.0],[0.46,1.24]], 0, 0.06, 0, 'stem-body', 0.92);
      const capMesh = add(new THREE.SphereGeometry(0.78, 26, 16, 0, Math.PI*2, 0, Math.PI*0.56),
        capM, 0, 1.34, 0.02, 0.1);
      capMesh.scale.y = 0.82; capMesh.name = 'cap';
      for (const [a, r] of [[0.3,0.42],[1.5,0.55],[2.7,0.36],[3.9,0.52],[5.1,0.44]] as const)
        ell(accent, Math.cos(a)*r, 1.86 - r*r*0.55, 0.02 + Math.sin(a)*r, 0.11, 0.055, 0.11, 'cap-spot');
      ell(dark, 0, 1.14, 0.34, 0.24, 0.22, 0.18, 'face');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.1, 1.2, 0.5, 0.045, 0.045, 0.04, 'eye');
        limb(bone, [sx*0.4,1.02,0.08], [sx*0.66,0.72,0.24], 0.13, 0.1, 'arm');
        claw(bone, sx*0.7, 0.64, 0.32, 1.1);
        tubeP(bark, [[sx*0.24,0.3,0.1],[sx*0.48,0.12,0.3],[sx*0.62,0.05,0.52]], 0.09, 'root-foot');
        ell(accent, sx*0.3, 1.06, -0.4, 0.12, 0.14, 0.12, 'spore-sac');
      }
      teeth(0, 1.04, 0.5, 5, 0.22, 0.9);
      break;
    }
    case 'thorn-brute': {
      lathe(bark, [[0.58,0],[0.52,0.4],[0.42,1.0],[0.46,1.5],[0.36,1.92],[0.22,2.12]],
        0, 0.12, 0, 'trunk', 0.9);
      ell(accent, 0, 1.42, 0.42, 0.13, 0.18, 0.07, 'heart-seed');
      ell(dark, 0, 1.98, 0.3, 0.24, 0.26, 0.18, 'face');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.1, 2.06, 0.46, 0.045, 0.045, 0.04, 'eye');
        tubeP(bark, [[sx*0.4,1.78,0],[sx*0.88,1.56,0.16],[sx*1.08,1.14,0.36]], 0.13, 'branch-arm');
        for (let i = -1; i <= 1; i++)
          tubeP(bark, [[sx*1.08,1.14,0.36],[sx*1.14,0.92,0.52+i*0.14],[sx*1.1,0.76,0.66+i*0.18]], 0.04, 'twig-finger');
        tubeP(bark, [[sx*0.16,2.24,0],[sx*0.42,2.58,-0.06],[sx*0.52,2.86,-0.12]], 0.055, 'antler');
        tubeP(bark, [[sx*0.3,0.5,0.06],[sx*0.52,0.2,0.3],[sx*0.66,0.06,0.58]], 0.14, 'root-leg');
        ell(capM, sx*0.72, 1.86, -0.08, 0.3, 0.22, 0.28, 'canopy-blob');
      }
      teeth(0, 1.86, 0.46, 5, 0.24, 1);
      ell(capM, 0, 2.52, -0.14, 0.52, 0.34, 0.46, 'canopy');
      ell(capM, -0.44, 2.34, 0.1, 0.34, 0.26, 0.3, 'canopy-blob');
      ell(capM, 0.46, 2.38, 0.06, 0.36, 0.27, 0.32, 'canopy-blob');
      break;
    }
    case 'cheshire-drone':
    case 'cheshire-hq': { // HQ fallback = stock grin body, HQ palette
      ell(body, 0, 1.5, 0, 0.46, 0.4, 0.42, 'head');
      ell(bodyDark, 0, 1.34, 0.3, 0.34, 0.24, 0.2, 'muzzle');
      for (const sx of [-1, 1]) {
        add(new THREE.ConeGeometry(0.15, 0.4, 14), body, sx*0.32, 1.94, -0.04, 0, 0, sx * -0.32);
        add(new THREE.ConeGeometry(0.08, 0.24, 12), accent, sx*0.33, 1.92, 0.03, 0, 0, sx * -0.32);
        ell(accent, sx*0.18, 1.66, 0.38, 0.09, 0.12, 0.06, 'eye');
        ell(dark, sx*0.18, 1.66, 0.44, 0.03, 0.08, 0.03, 'pupil');
        ell(body, sx*0.66, 1.22, 0.24, 0.14, 0.11, 0.17, sx < 0 ? 'paw-left' : 'paw-right');
        ell(accent, sx*0.66, 1.16, 0.34, 0.06, 0.04, 0.05, 'paw-pad');
      }
      const grin = add(new THREE.TorusGeometry(0.27, 0.035, 8, 28, Math.PI),
        accent, 0, 1.44, 0.42, 0, 0, Math.PI);
      grin.scale.y = 0.75; grin.name = 'grin';
      teeth(0, 1.36, 0.46, 7, 0.4, 1.1); teeth(0, 1.28, 0.45, 7, 0.36, 0.85, true);
      for (const [y, r] of [[1.72,0.44],[1.5,0.48],[1.28,0.42]] as const) {
        const band = add(new THREE.TorusGeometry(r, 0.032, 8, 30), trim, 0, y, -0.04, Math.PI / 2);
        band.scale.set(1.05, 0.95, 1);
      }
      tubeP(body, [[0.24,1.18,-0.32],[0.66,1.0,-0.56],[0.84,1.3,-0.76],[0.66,1.58,-0.8]], 0.055, 'tail');
      ell(accent, 0.65, 1.64, -0.8, 0.07, 0.11, 0.07, 'tail-tip');
      break;
    }
    case 'neon-royal-teapot': {
      // Royal teapot fallback: lathed pot, spout = muzzle, crown lid,
      // stub legs, neon steam curls. Authored GLB replaces 1:1.
      lathe(body, [[0.34,0],[0.58,0.18],[0.68,0.55],[0.6,0.95],[0.42,1.22],[0.3,1.32]],
        0, 0.42, 0, 'pot-body', 0.92);
      lathe(trim, [[0.3,0],[0.36,0.1],[0.22,0.24],[0.08,0.32]], 0, 1.72, 0, 'lid');
      ell(accent, 0, 2.12, 0, 0.09, 0.13, 0.09, 'lid-knob');
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
        add(new THREE.ConeGeometry(0.045,0.18,8),trim,
          Math.cos(a)*0.3,1.98,Math.sin(a)*0.3);}
      // spout (front-right, muzzle) + handle (back-left)
      tubeP(body, [[0.42,1.05,0.34],[0.72,1.28,0.58],[0.62,1.58,0.78]], 0.13, 'spout');
      ell(accent, 0.62, 1.62, 0.8, 0.07, 0.07, 0.07, 'spout-glow');
      tubeP(trim, [[-0.5,1.35,-0.2],[-0.88,1.15,-0.34],[-0.52,0.82,-0.22]], 0.07, 'handle');
      for(const sx of[-1,1]){
        ell(eye, sx*0.2, 1.32, 0.52, 0.055, 0.075, 0.04, 'eye');
        limb(bodyDark, [sx*0.34,0.55,0.1], [sx*0.42,0.14,0.16], 0.11, 0.09, 'leg');
        ell(dark, sx*0.42, 0.08, 0.3, 0.12, 0.07, 0.2, 'shoe');
        limb(body, [sx*0.58,1.05,0.05], [sx*0.84,0.8,0.3], 0.09, 0.07, 'arm');
      }
      const grin=add(new THREE.TorusGeometry(0.2,0.03,8,24,Math.PI),
        accent, 0, 1.12, 0.56, 0, 0, Math.PI);
      grin.scale.y=0.7; grin.name='grin';
      teeth(0, 1.04, 0.6, 5, 0.28, 0.8);
      for(const [y,r] of [[0.72,0.66],[1.0,0.62]] as const)
        add(new THREE.TorusGeometry(r,0.03,8,30),trim,0,y,0,Math.PI/2)
          .scale.set(1,0.92,1);
      ell(heartM, 0, 0.86, 0.58, 0.1, 0.13, 0.05, 'chest-heart');
      break;
    }
    case 'mad-hatter-brute': {
      ell(body, 0, 1.08, 0.02, 0.54, 0.52, 0.46, 'belly');
      ell(bodyDark, 0, 1.52, 0.06, 0.48, 0.36, 0.4, 'chest');
      ell(cloth, 0, 0.62, -0.16, 0.5, 0.42, 0.42, 'coat-skirt');
      for (const sx of [-1, 1]) {
        limb(bodyDark, [sx*0.3,0.66,0], [sx*0.36,0.2,0.04], 0.16, 0.12, 'leg');
        ell(dark, sx*0.36, 0.08, 0.16, 0.15, 0.08, 0.27, 'shoe');
        limb(body, [sx*0.5,1.62,0.05], [sx*0.78,1.24,0.24], 0.15, 0.12, 'arm');
        limb(bodyDark, [sx*0.78,1.24,0.24], [sx*0.82,0.92,0.46], 0.11, 0.09, 'forearm');
        ell(pale, sx*0.83, 0.86, 0.52, 0.11, 0.1, 0.12, 'hand');
        ell(eye, sx*0.11, 2.06, 0.33, 0.045, 0.055, 0.04, 'eye');
        add(new THREE.ConeGeometry(0.1, 0.24, 12), accent, sx*0.14, 1.68, 0.44, 0, 0, sx * Math.PI / 2);
      }
      ell(pale, 0, 1.98, 0.1, 0.27, 0.29, 0.26, 'head');
      teeth(0, 1.88, 0.37, 6, 0.26, 0.85);
      lathe(dark, [[0.56,0],[0.58,0.04],[0.4,0.1],[0.34,0.2]], 0, 2.24, 0.04, 'hat-brim');
      lathe(body, [[0.33,0],[0.35,0.3],[0.38,0.62],[0.36,0.72],[0.2,0.78],[0.02,0.8]], 0, 2.3, 0.02, 'top-hat');
      add(new THREE.CylinderGeometry(0.365, 0.35, 0.16, 26), accent, 0, 2.42, 0.03);
      ell(trim, -0.78, 1.94, 0.2, 0.3, 0.25, 0.3, 'teapot');
      add(new THREE.ConeGeometry(0.09, 0.44, 14), trim, -0.78, 2.14, 0.52, -0.95);
      ell(accent, -0.78, 2.32, 0.72, 0.05, 0.05, 0.05, 'teapot-muzzle-glow');
      break;
    }
    case 'queen-of-hearts-eye': {
      ell(heartM, 0, 1.52, 0, 0.52, 0.55, 0.3, 'heart-body');
      ell(heartM, -0.24, 1.82, 0, 0.28, 0.28, 0.26, 'heart-lobe');
      ell(heartM, 0.24, 1.82, 0, 0.28, 0.28, 0.26, 'heart-lobe');
      add(new THREE.ConeGeometry(0.34, 0.7, 20), heartM, 0, 1.08, 0, Math.PI);
      eyeBall(0, 1.62, 0.34, 0.19, eye);
      lathe(cloth, [[0.08,0],[0.34,0.3],[0.48,0.68],[0.4,1.0],[0.24,1.18]], 0, 0.3, -0.1, 'gown', 0.9);
      tendrils(cloth, 0.66, 0.36, 6, 0.4);
      lathe(trim, [[0.3,0],[0.34,0.12],[0.3,0.26]], 0, 2.06, 0, 'crown');
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        add(new THREE.ConeGeometry(0.06, 0.28, 10), accent,
          Math.cos(a)*0.29, 2.44, Math.sin(a)*0.29, Math.sin(a)*0.18, 0, -Math.cos(a)*0.18);
      }
      for (const sx of [-1, 1]) {
        limb(heartM, [sx*0.42,1.6,0.1], [sx*0.74,1.34,0.34], 0.1, 0.075, 'arm');
        ell(pale, sx*0.77, 1.3, 0.4, 0.1, 0.09, 0.11, 'hand');
        limb(trim, [sx*0.77,1.06,0.4], [sx*0.8,1.72,0.44], 0.03, 0.03, 'sceptre');
        ell(sx < 0 ? dark : eye, sx*0.81, 1.86, 0.45, 0.09, 0.12, 0.05, 'sceptre-top');
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const card = add(new RoundedBoxGeometry(0.32, 0.46, 0.03, 2, 0.015), pale,
          Math.cos(a)*0.92, 1.52 + Math.sin(a)*0.3, Math.sin(a)*0.7, 0, -a + Math.PI/2, 0.15);
        card.name = 'orbit-card';
      }
      const ring = add(new THREE.TorusGeometry(0.8, 0.028, 8, 36), trim, 0, 1.52, 0, Math.PI / 2.5, 0.3);
      ring.name = 'orbit-ring';
      break;
    }
    case 'red-queen': {
      // Authored-rig fallback silhouette: crimson gown, porcelain face,
      // black swept hair, heart crown, scepter-axe (GLB is 4.01 m tall).
      lathe(cloth, [[0.72,0],[0.62,0.5],[0.42,1.3],[0.34,1.95],[0.42,2.3],[0.26,2.52]],
        0, 0.02, -0.08, 'gown', 0.92);
      lathe(body, [[0.3,0],[0.36,0.34],[0.26,0.66],[0.16,0.86]], 0, 2.18, 0.02, 'corset', 0.9);
      ell(heartM, 0, 2.52, 0.34, 0.13, 0.17, 0.07, 'chest-heart');
      ell(heartM, 0, 2.14, 0.36, 0.1, 0.13, 0.06, 'belt-heart');
      ell(pale, 0, 3.12, 0.06, 0.21, 0.3, 0.22, 'head');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.08, 3.18, 0.26, 0.035, 0.05, 0.03, 'eye');
        ell(dark, sx*0.3, 3.3, -0.12, 0.2, 0.42, 0.26, 'hair-wing', 0.2, 0, sx * -0.35);
        ell(pale, sx*0.34, 2.86, -0.05, 0.07, 0.3, 0.16, 'collar-point', -0.15, 0, sx * -0.5);
        limb(body, [sx*0.3,2.72,0.06], [sx*0.62,2.3,0.3], 0.09, 0.07, 'arm');
        claw(pale, sx*0.66, 2.22, 0.38, 0.9);
      }
      teeth(0, 2.98, 0.27, 5, 0.18, 0.8);
      ell(dark, 0, 3.48, -0.14, 0.3, 0.3, 0.28, 'hair-crown');
      const crownRing = add(new THREE.TorusGeometry(0.26, 0.035, 8, 28), trim,
        0, 3.82, -0.02, 0.25);
      crownRing.name = 'heart-crown';
      ell(heartM, 0, 3.82, 0.02, 0.12, 0.15, 0.05, 'crown-heart');
      for (let i = 0; i < 5; i++) {
        const a = (i / 4 - 0.5) * Math.PI * 0.9;
        add(new THREE.ConeGeometry(0.035, 0.2, 8), accent,
          Math.sin(a)*0.28, 4.02 + Math.cos(a)*0.1, -0.04, 0, 0, -a * 0.5);
      }
      limb(trim, [0.66,1.7,0.42], [0.72,2.85,0.5], 0.035, 0.03, 'scepter-axe-shaft');
      ell(heartM, 0.73, 2.95, 0.52, 0.11, 0.14, 0.06, 'scepter-heart');
      add(new THREE.ConeGeometry(0.16, 0.5, 12), trim, 0.88, 2.62, 0.5, 0, 0, -1.9);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        ell(heartM, Math.cos(a)*0.62, 0.22, Math.sin(a)*0.56, 0.09, 0.09, 0.09, 'hem-rose');
      }
      orbitShards(accent, 2.4, 0.85, 5);
      break;
    }
    case 'alice-mirror': {
      // Mirror Alice prop/decoy fallback: blue dress, white apron, split
      // blonde/black hair, cracked mirror frame behind her (GLB 3.11 m
      // incl. cage/mirror; body ~1.85 m).
      const frame = add(new THREE.TorusGeometry(0.78, 0.07, 10, 36), trim,
        0, 1.72, -0.42);
      frame.scale.y = 1.35; frame.name = 'mirror-frame';
      const glass = add(new THREE.CircleGeometry(0.74, 32),
        new THREE.MeshStandardMaterial({color: '#9fd8ff', roughness: 0.12,
          metalness: 0.6, transparent: true, opacity: 0.4,
          emissive: '#22d3ee', emissiveIntensity: 0.35, side: THREE.DoubleSide}),
        0, 1.72, -0.44);
      glass.scale.y = 1.35; glass.name = 'mirror-glass';
      lathe(body, [[0.52,0],[0.46,0.3],[0.28,0.72],[0.24,1.02],[0.3,1.24],[0.18,1.4]],
        0, 0.04, 0, 'dress', 0.9);
      ell(cloth, 0, 0.82, 0.3, 0.26, 0.42, 0.1, 'apron', 0.12);
      ell(cloth, 0, 1.32, 0.24, 0.2, 0.16, 0.08, 'apron-bib');
      ell(heartM, 0, 0.95, 0.42, 0.06, 0.08, 0.03, 'apron-heart');
      for (const sx of [-1, 1]) {
        limb(body, [sx*0.26,1.34,0.04], [sx*0.46,0.98,0.24], 0.08, 0.06, 'arm');
        ell(pale, sx*0.48, 0.92, 0.3, 0.07, 0.07, 0.08, 'hand');
        ell(dark, sx*0.16, 0.06, 0.14, 0.1, 0.06, 0.2, 'shoe');
      }
      ell(pale, 0, 1.66, 0.04, 0.2, 0.24, 0.2, 'head');
      ell(accent, 0.08, 1.7, 0.22, 0.035, 0.045, 0.03, 'cyan-eye');
      ell(dark, -0.08, 1.7, 0.22, 0.035, 0.045, 0.03, 'eye');
      ell(mat('#e8c96a', 0.8, 0.05), -0.17, 1.58, -0.04, 0.13, 0.34, 0.18, 'hair-blonde');
      ell(dark, 0.17, 1.58, -0.04, 0.13, 0.34, 0.18, 'hair-black');
      ell(mat('#e8c96a', 0.8, 0.05), -0.08, 1.86, 0.02, 0.13, 0.12, 0.17, 'hair-top');
      ell(dark, 0.09, 1.86, 0.02, 0.13, 0.12, 0.17, 'hair-top');
      break;
    }
    case 'card-knight-sentry': {
      add(new RoundedBoxGeometry(0.72, 1.06, 0.09, 3, 0.04), pale, 0, 1.32, 0)
        .name = 'card-torso';
      ell(eye, 0, 1.48, 0.07, 0.18, 0.24, 0.05, 'chest-spade');
      ell(bodyDark, 0, 0.74, 0, 0.34, 0.18, 0.2, 'hips');
      for (const sx of [-1, 1]) {
        limb(body, [sx*0.18,0.72,0], [sx*0.22,0.38,0.04], 0.11, 0.09, 'thigh');
        limb(trim, [sx*0.22,0.38,0.04], [sx*0.22,0.1,0], 0.085, 0.07, 'greave');
        ell(dark, sx*0.22, 0.06, 0.12, 0.11, 0.06, 0.2, 'foot');
        ell(trim, sx*0.46, 1.78, 0, 0.21, 0.17, 0.21, 'pauldron');
      }
      limb(body, [-0.46,1.7,0], [-0.64,1.36,0.26], 0.1, 0.085, 'shield-arm');
      limb(body, [0.46,1.7,0], [0.62,1.42,0.34], 0.1, 0.085, 'lance-arm');
      add(new RoundedBoxGeometry(0.58, 0.88, 0.06, 3, 0.03), pale, -0.7, 1.24, 0.44, 0.05, 0.35)
        .name = 'card-shield';
      ell(eye, -0.7, 1.36, 0.5, 0.15, 0.2, 0.04, 'shield-spade', 0.05, 0.35);
      limb(trim, [0.62,1.42,0.34], [0.68,1.56,1.5], 0.035, 0.028, 'lance');
      add(new THREE.ConeGeometry(0.07, 0.38, 14), accent, 0.69, 1.57, 1.68, Math.PI / 2);
      ell(dark, 0, 2.04, 0.02, 0.22, 0.24, 0.23, 'head');
      lathe(trim, [[0.26,0],[0.28,0.12],[0.22,0.3],[0.1,0.42]], 0, 2.1, 0, 'helm');
      ell(eye, 0, 2.06, 0.22, 0.16, 0.035, 0.05, 'visor-slit');
      ell(accent, 0, 2.5, -0.06, 0.04, 0.16, 0.3, 'helm-crest', -0.2);
      break;
    }

    case 'thread-wraith': {
      // ribbon body: stacked ellipsoid segments along a sine, thread tails
      for (let i = 0; i < 6; i++) {
        const t = i / 5, y = 1.95 - t * 0.95, x = Math.sin(t * 5.2) * 0.22;
        ell(i % 2 ? cloth : body, x, y, -0.05 - t * 0.2,
          0.3 - t * 0.13, 0.17, 0.2 - t * 0.06, 'ribbon-segment');
      }
      ell(body, 0, 2.02, 0.12, 0.24, 0.26, 0.24, 'head');
      ell(dark, 0, 1.98, 0.3, 0.16, 0.2, 0.12, 'void-face');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.08, 2.04, 0.4, 0.04, 0.06, 0.03, 'eye');
        ell(wingM, sx*0.58, 1.86, -0.12, 0.42, 0.035, 0.2,
          sx < 0 ? 'wing-left' : 'wing-right', 0, sx * 0.35, sx * 0.38);
        limb(cloth, [sx*0.24,1.78,0.08], [sx*0.52,1.42,0.34], 0.07, 0.045, 'arm');
        // scissor claws — it cuts woven structures
        add(new THREE.ConeGeometry(0.035, 0.34, 10), trim,
          sx*0.56, 1.34, 0.52, Math.PI / 2.3, 0, sx * 0.35);
        add(new THREE.ConeGeometry(0.035, 0.34, 10), trim,
          sx*0.5, 1.3, 0.54, Math.PI / 2.3, 0, sx * -0.3);
        tubeP(accent, [[sx*0.12,1.05,-0.3],[sx*0.34,0.72,-0.5],[sx*0.2,0.42,-0.62]], 0.022, 'thread-tail');
      }
      orbitShards(accent, 1.62, 0.62, 5);
      break;
    }
    case 'echo-archer': {
      // frosted-glass statue that wakes: plinth feet, drawn bow
      const glass = new THREE.MeshStandardMaterial({color: p.body,
        roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.82,
        emissive: p.glow, emissiveIntensity: 0.22, envMapIntensity: 1.1});
      lathe(glass, [[0.42,0],[0.36,0.16],[0.26,0.5],[0.3,0.92],[0.24,1.3],[0.14,1.52]],
        0, 0.08, 0, 'statue-body', 0.88);
      ell(glass, 0, 1.86, 0.04, 0.22, 0.26, 0.23, 'head');
      ell(dark, 0, 1.84, 0.22, 0.15, 0.18, 0.09, 'face-shadow');
      for (const sx of [-1, 1]) ell(eye, sx*0.08, 1.9, 0.3, 0.035, 0.05, 0.03, 'eye');
      add(new THREE.TorusGeometry(0.24, 0.035, 8, 22), accent, 0, 2.12, 0, Math.PI / 2 - 0.3);
      ell(accent, 0, 2.3, 0.1, 0.05, 0.13, 0.05, 'circlet-star');
      // bow arm extended, draw arm back — the telegraph silhouette
      limb(glass, [-0.26,1.56,0.06], [-0.52,1.52,0.62], 0.09, 0.07, 'bow-arm');
      limb(glass, [0.26,1.56,0.06], [0.44,1.5,-0.3], 0.09, 0.07, 'draw-arm');
      const bow = add(new THREE.TorusGeometry(0.62, 0.035, 8, 26, Math.PI * 1.15),
        trim, -0.52, 1.52, 0.72, 0, 0.2, Math.PI * 0.92);
      bow.name = 'echo-bow';
      limb(accent, [-0.52,2.08,0.66], [-0.52,0.96,0.66], 0.012, 0.012, 'bowstring');
      limb(accent, [-0.5,1.52,0.68], [0.4,1.5,-0.26], 0.016, 0.016, 'echo-arrow');
      add(new THREE.ConeGeometry(0.045, 0.18, 10), eye, -0.5, 1.52, 0.82, Math.PI / 2);
      for (let i = 0; i < 4; i++)
        ell(accent, Math.cos(i*1.7)*0.34, 0.5 + i*0.3, Math.sin(i*1.7)*0.3,
          0.04, 0.04, 0.04, 'echo-mote');
      break;
    }
    case 'spool-golem': {
      // rolling spool: two flanged discs + wound glowing thread barrel
      for (const sx of [-1, 1]) {
        const flange = add(new THREE.CylinderGeometry(0.78, 0.78, 0.16, 26),
          body, sx*0.52, 0.82, 0, 0, 0, Math.PI / 2);
        flange.name = 'spool-flange';
        const rim = add(new THREE.TorusGeometry(0.78, 0.06, 8, 30), trim,
          sx*0.6, 0.82, 0, 0, Math.PI / 2);
        rim.name = 'flange-rim';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ell(dark, sx*0.62, 0.82 + Math.cos(a)*0.52, Math.sin(a)*0.52,
            0.07, 0.07, 0.07, 'flange-bolt');
        }
        limb(bodyDark, [sx*0.6,1.3,0.1], [sx*0.92,0.9,0.4], 0.15, 0.12, 'arm');
        ell(dark, sx*0.95, 0.8, 0.48, 0.16, 0.14, 0.18, 'fist');
      }
      const barrel = add(new THREE.CylinderGeometry(0.58, 0.58, 0.92, 24),
        cloth, 0, 0.82, 0, 0, 0, Math.PI / 2);
      barrel.name = 'thread-barrel';
      for (let i = 0; i < 7; i++)
        add(new THREE.TorusGeometry(0.59, 0.035, 8, 28),
          i % 2 ? accent : trim, -0.36 + i*0.12, 0.82, 0, 0, Math.PI / 2);
      ell(accent, 0, 0.82, 0.6, 0.16, 0.16, 0.1, 'thread-core');
      ell(bodyDark, 0, 1.78, 0.06, 0.3, 0.28, 0.3, 'head');
      for (const sx of [-1, 1]) ell(eye, sx*0.12, 1.84, 0.32, 0.05, 0.05, 0.04, 'eye');
      teeth(0, 1.66, 0.34, 5, 0.28, 1.1);
      tubeP(accent, [[0.3,1.5,-0.4],[0.7,1.2,-0.8],[0.5,0.7,-1.1]], 0.03, 'loose-thread');
      break;
    }
    case 'shard-bat': {
      ell(body, 0, 1.46, 0, 0.3, 0.32, 0.42, 'body');
      ell(bodyDark, 0, 1.58, 0.34, 0.22, 0.22, 0.24, 'head');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.1, 1.64, 0.54, 0.045, 0.055, 0.04, 'ember-eye');
        add(new THREE.ConeGeometry(0.07, 0.34, 10), body,
          sx*0.16, 1.88, 0.28, -0.2, 0, sx * -0.35);
        // obsidian shard wings: three fanned blades per side
        for (let i = 0; i < 3; i++) {
          const blade = ell(i === 1 ? trim : body, sx*(0.52 + i*0.3),
            1.62 - i*0.1, -0.08 - i*0.12, 0.34 - i*0.05, 0.03, 0.16,
            sx < 0 ? 'wing-left' : 'wing-right', 0, sx * (0.25 + i*0.22),
            sx * (0.3 - i*0.16));
          blade.name = sx < 0 ? 'wing-left' : 'wing-right';
        }
        limb(dark, [sx*0.14,1.2,0.1], [sx*0.24,0.92,0.2], 0.04, 0.025, 'dangle-leg');
      }
      teeth(0, 1.5, 0.56, 5, 0.2, 0.9);
      ell(accent, 0, 1.4, -0.48, 0.06, 0.2, 0.14, 'tail-shard', 0.8);
      break;
    }
    case 'monolith-acolyte': {
      lathe(cloth, [[0.5,0],[0.44,0.3],[0.34,0.8],[0.36,1.2],[0.26,1.5],[0.15,1.66]],
        0, 0.04, -0.02, 'robe', 0.9);
      tendrils(cloth, 0.4, 0.4, 6, 0.34);
      ell(body, 0, 1.62, 0.04, 0.3, 0.3, 0.27, 'shoulders');
      lathe(body, [[0.28,0],[0.32,0.18],[0.24,0.44],[0.1,0.64],[0.02,0.72]],
        0, 1.72, -0.04, 'hood');
      ell(dark, 0, 1.92, 0.14, 0.18, 0.23, 0.15, 'void-face');
      // seam-red vertical eye slit — the telegraph read
      ell(eye, 0, 1.94, 0.28, 0.035, 0.13, 0.04, 'seam-eye');
      ell(accent, 0, 1.42, 0.34, 0.05, 0.2, 0.04, 'seam-sigil');
      for (const sx of [-1, 1]) {
        limb(cloth, [sx*0.28,1.56,0.06], [sx*0.5,1.24,0.3], 0.09, 0.065, 'arm');
        ell(pale, sx*0.52, 1.2, 0.36, 0.08, 0.08, 0.09, 'hand');
        ell(body, sx*0.34, 1.78, -0.3, 0.06, 0.3, 0.16, 'shard-fin', 0.6, 0, sx*0.4);
      }
      limb(trim, [0.42,1.1,0.36], [0.46,1.44,1.3], 0.04, 0.03, 'seam-rifle');
      add(new THREE.ConeGeometry(0.055, 0.26, 12), eye, 0.46, 1.46, 1.42, Math.PI / 2);
      orbitShards(eye, 1.7, 0.58, 4);
      break;
    }
    case 'husk-brute': case 'monolith-warden': {
      const warden = enemyId === 'monolith-warden';
      ell(body, 0, 1.14, -0.04, 0.6, 0.56, 0.5, 'shell-belly');
      ell(bodyDark, 0, 1.58, 0.06, 0.56, 0.42, 0.44, 'shell-chest');
      // ember core glowing through the cracked seams (weak point)
      ell(accent, 0, 1.34, 0.46, 0.17, 0.22, 0.09, 'ember-core');
      for (const [x, y, rz] of [[-0.3,1.5,0.7],[0.3,1.52,-0.7],[-0.2,1.14,0.4],[0.24,1.12,-0.5]] as const)
        add(new THREE.BoxGeometry(0.05, 0.42, 0.04), eye, x, y, 0.48, 0, 0, rz);
      for (const sx of [-1, 1]) {
        ell(bodyDark, sx*0.6, 1.74, 0.04, 0.3, 0.3, 0.3, 'shoulder-shell');
        for (let i = 0; i < 3; i++)
          add(new THREE.ConeGeometry(0.07, 0.4 - i*0.08, 8), body,
            sx*(0.52 + i*0.14), 2.0 - i*0.06, -0.06, -0.3, 0, sx * -0.4);
        limb(body, [sx*0.6,1.66,0.08], [sx*0.84,1.0,0.24], 0.2, 0.17, 'upper-arm');
        limb(bodyDark, [sx*0.84,1.0,0.24], [sx*0.88,0.36,0.42], 0.19, 0.22, 'forearm');
        ell(dark, sx*0.88, 0.22, 0.5, 0.24, 0.18, 0.28, 'knuckle-fist');
        limb(bodyDark, [sx*0.33,0.74,-0.1], [sx*0.45,0.42,0.1], 0.19, 0.15, 'thigh');
        limb(dark, [sx*0.45,0.42,0.1], [sx*0.43,0.1,-0.02], 0.14, 0.11, 'shin');
        ell(dark, sx*0.43, 0.07, 0.12, 0.16, 0.07, 0.26, 'foot');
        ell(eye, sx*0.11, 1.94, 0.54, 0.05, 0.05, 0.04, 'eye');
      }
      ell(dark, 0, 1.9, 0.32, 0.27, 0.25, 0.26, 'head');
      ell(body, 0, 2.04, 0.44, 0.28, 0.09, 0.14, 'brow-shell');
      teeth(0, 1.8, 0.56, 5, 0.26, 1.1); teeth(0, 1.7, 0.56, 5, 0.24, 0.9, true);
      if (warden) {
        // the lock worn as a crown + floating door-shard halo
        lathe(trim, [[0.34,0],[0.38,0.14],[0.32,0.3]], 0, 2.12, 0.1, 'lock-crown');
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          add(new THREE.ConeGeometry(0.06, 0.34, 8), accent,
            Math.cos(a)*0.33, 2.58, 0.1 + Math.sin(a)*0.33,
            Math.sin(a)*0.2, 0, -Math.cos(a)*0.2);
        }
        ell(accent, 0, 2.32, 0.44, 0.09, 0.13, 0.06, 'keyhole-gem');
        const halo = add(new THREE.TorusGeometry(0.95, 0.04, 8, 40), eye,
          0, 1.6, -0.15, Math.PI / 2.4, 0.3);
        halo.name = 'orbit-halo';
        orbitShards(eye, 1.7, 1.05, 6);
        lathe(cloth, [[0.1,0],[0.4,0.34],[0.56,0.8],[0.44,1.2],[0.26,1.44]],
          0, 0.24, -0.34, 'void-cloak', 0.9);
      }
      break;
    }
    case 'phantom-trickster': { // fallback: hat-body + card cloak cone
      lathe(cloth, [[0.08,0],[0.55,0.3],[0.72,0.9],[0.55,1.5],[0.34,1.8]], 0, 0.05, -0.05, 'card-cloak', 0.9);
      add(new THREE.CylinderGeometry(1.05, 1.14, 0.09, 26), dark, 0, 1.92, 0);
      lathe(dark, [[0.62,0],[0.66,0.5],[0.6,1.1],[0.5,1.45],[0.05,1.55]], 0, 1.95, 0, 'top-hat-body');
      for (const sx of [-1, 1]) {
        ell(eye, sx*0.24, 2.75, 0.55, 0.07, 0.11, 0.05, 'eye');
        ell(bone, sx*1.05, 1.7, 0.35, 0.16, 0.14, 0.18, 'glove-hand');
      }
      teeth(0, 2.35, 0.62, 7, 0.42, 1.1);
      ell(accent, 1.05, 2.15, 0.5, 0.09, 0.13, 0.09, 'scepter-crystal');
      ell(body, -1.05, 1.95, 0.45, 0.26, 0.22, 0.26, 'teapot-hand');
      break;
    }
    default: {
      ell(body, 0, 1.2, 0, 0.42, 0.55, 0.36, 'torso');
      ell(dark, 0, 1.95, 0, 0.28, 0.28, 0.28, 'head');
      for (const sx of [-1, 1]) ell(eye, sx*0.11, 1.99, 0.26, 0.045, 0.045, 0.04, 'eye');
    }
  }
  g.userData = {enemyId, motion: enemyVisualSpec(enemyId).motion};
  return g;
}

export function proceduralProp(propId: string): THREE.Group {
  const {g, add} = builder(`fallback-prop:${propId}`);
  const dark = mat('#1a1030', 0.55), trim = mat('#c9973f', 0.3, 0.8);
  switch (propId) {
    case 'alice-mirror': // Mirror Alice prop (GLB in extras.wonderlandEnemies)
      return proceduralEnemy('alice-mirror');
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
      add(new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.09), mat('#3b3554', 0.6), 0, 0.4, 0);
      for (const r of [Math.PI / 4, -Math.PI / 4])
        add(new THREE.BoxGeometry(0.42, 0.08, 0.04), glowMat('#ff2d95'), 0, 0.42, 0.42, 0, 0, r);
  }
  return g;
}

const AVATAR_SKIN_BY_MODEL: Record<string, {id: string; avatarId: string}> =
  Object.fromEntries(AVATAR_SKINS.filter((s) => s.model)
    .map((s) => [s.model!.split(':')[1]!, s]));
/** Fallback group for any manifest asset (fresh group per call). */
export function proceduralFallback(ref: AssetRef): THREE.Group {
  switch (ref.category) {
    case 'operator': return operatorMesh(operatorById(ref.id));
    case 'operatorPreview':
      // Preview draft missing: show the playable operator rig instead
      // ('clock-preview' -> 'clock').
      return operatorMesh(operatorById(ref.id.replace(/-preview$/, '')));
    case 'weapon':
    case 'packWeapon':
    case 'weaponView': return proceduralWeapon(ref.id);
    case 'weaponLook': {
      const look = weaponLookById(ref.id);
      return look ? proceduralWeapon(look.weaponId, look.palette)
        : proceduralWeapon('pulse-rifle');
    }
    case 'enemy': return proceduralEnemy(ref.id);
    case 'skin': {
      // Palette/design fallback for a skin GLB (dark Alice / spades).
      const sk = AVATAR_SKIN_BY_MODEL[ref.id];
      return sk ? operatorMesh(operatorById(sk.avatarId), {skinId: sk.id})
        : proceduralEnemy(ref.id);
    }
    case 'prop': return proceduralProp(ref.id);
    case 'banner': {
      const {g,add}=builder(`fallback-banner:${ref.id}`);
      add(new THREE.CylinderGeometry(0.05,0.07,3.2,10),mat('#1a1030',0.5,0.6),0,1.6,0);
      add(new THREE.BoxGeometry(1.5,0.12,0.12),mat('#c9973f',0.3,0.85),0,3.15,0);
      add(new RoundedBoxGeometry(1.35,2.0,0.05,2,0.025),glowMat('#ff2d95'),0,2.05,0);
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
