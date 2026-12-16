#!/usr/bin/env node
/** GLB pipeline report + structural validation (0.10 Pass 1).
 *
 *  Scans every .glb under apps/game/public/models (the served tree)
 *  and reports meshes / nodes / materials / skins / animations /
 *  triangles / bytes per file and per category. This is the tool
 *  that makes the honest state visible: generated operator/enemy
 *  GLBs currently have 0 skins and 0 animations, so runtime
 *  animation is the procedural rig (characters/rig.ts) and the
 *  enemy part overlay (characters/enemyRig.ts) until skinned
 *  exports replace the files.
 *
 *  Usage:
 *    node tools/asset-glb-report.mjs           # human report
 *    node tools/asset-glb-report.mjs --json    # machine report
 *    node tools/asset-glb-report.mjs --check   # exit 1 on malformed
 *                                              # GLB or budget breach
 *  Budgets (--check): <=120 meshes/file (draw-call guard),
 *  <=1.5 MB/file. Skins/animations are reported, not required —
 *  requiring them today would fail every generated file. */
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {dirname, join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODELS = join(ROOT, 'apps/game/public/models');
const json = process.argv.includes('--json');
const check = process.argv.includes('--check');

function* glbs(dir) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* glbs(path);
    else if (name.endsWith('.glb')) yield path;
  }
}

export function inspectGlb(buf, label) {
  const fail = (m) => { throw new Error(`${label}: ${m}`); };
  if (buf.length < 20) fail('file too small');
  if (buf.readUInt32LE(0) !== 0x46546c67) fail('bad magic (not glTF)');
  if (buf.readUInt32LE(4) !== 2) fail(`version ${buf.readUInt32LE(4)} != 2`);
  if (buf.readUInt32LE(8) !== buf.length)
    fail(`declared length ${buf.readUInt32LE(8)} != file size ${buf.length}`);
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) fail('first chunk is not JSON');
  let gltf;
  try {
    gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  } catch (e) { fail(`JSON chunk does not parse: ${e.message}`); }
  let triangles = 0;
  for (const mesh of gltf.meshes ?? [])
    for (const prim of mesh.primitives) {
      const idx = prim.indices !== undefined
        ? gltf.accessors[prim.indices]?.count
        : gltf.accessors[prim.attributes?.POSITION]?.count;
      triangles += Math.floor((idx ?? 0) / 3);
    }
  // draw calls if loaded as-is: one per primitive
  const primitives = (gltf.meshes ?? [])
    .reduce((n, m) => n + m.primitives.length, 0);
  return {
    meshes: gltf.meshes?.length ?? 0,
    primitives,
    nodes: gltf.nodes?.length ?? 0,
    materials: gltf.materials?.length ?? 0,
    skins: gltf.skins?.length ?? 0,
    animations: gltf.animations?.length ?? 0,
    animationNames: (gltf.animations ?? []).map((a) => a.name ?? '?'),
    joints: (gltf.skins ?? []).reduce((n, s) => n + s.joints.length, 0),
    triangles,
    bytes: buf.length,
  };
}

const rows = [];
const failures = [];
for (const file of glbs(MODELS)) {
  const rel = relative(MODELS, file);
  const category = rel.split('/')[0];
  try {
    const info = inspectGlb(readFileSync(file), rel);
    rows.push({path: rel, category, ...info});
    if (check) {
      if (info.primitives > 120)
        failures.push(`${rel}: ${info.primitives} primitives > 120 budget`);
      if (info.bytes > 1_500_000)
        failures.push(`${rel}: ${info.bytes} bytes > 1.5MB budget`);
    }
  } catch (e) {
    failures.push(e.message);
  }
}

const byCategory = {};
for (const r of rows) {
  const c = byCategory[r.category] ??= {files: 0, meshes: 0, primitives: 0,
    skins: 0, animations: 0, triangles: 0, bytes: 0, maxPrimitives: 0};
  c.files++; c.meshes += r.meshes; c.primitives += r.primitives;
  c.skins += r.skins; c.animations += r.animations;
  c.triangles += r.triangles; c.bytes += r.bytes;
  c.maxPrimitives = Math.max(c.maxPrimitives, r.primitives);
}

if (json) {
  console.log(JSON.stringify({rows, byCategory, failures}, null, 2));
} else {
  console.log('GLB report — apps/game/public/models');
  console.log('category      files meshes prims skins anims   tris    bytes  maxPrim');
  for (const [name, c] of Object.entries(byCategory))
    console.log(
      `${name.padEnd(13)} ${String(c.files).padStart(5)} ` +
      `${String(c.meshes).padStart(6)} ${String(c.primitives).padStart(5)} ` +
      `${String(c.skins).padStart(5)} ${String(c.animations).padStart(5)} ` +
      `${String(c.triangles).padStart(7)} ${String(c.bytes).padStart(8)} ` +
      `${String(c.maxPrimitives).padStart(7)}`);
  const unskinned = rows.filter((r) =>
    (r.category === 'operators' || r.category === 'enemies') && !r.skins);
  if (unskinned.length)
    console.log(`\n⚠ ${unskinned.length} operator/enemy GLBs have 0 skins / ` +
      `0 animations — runtime animation is procedural ` +
      `(characters/rig.ts + enemyRig.ts) until skinned exports land.`);
  const heavy = rows.filter((r) => r.primitives > 40)
    .sort((a, b) => b.primitives - a.primitives);
  if (heavy.length) {
    console.log('\nHeaviest primitive counts (draw calls as-is):');
    for (const r of heavy.slice(0, 10))
      console.log(`  ${r.path}: ${r.primitives} prims, ${r.materials} mats, ` +
        `${r.triangles} tris, ${(r.bytes / 1024).toFixed(0)}KB`);
  }
}
if (failures.length) {
  console.error(`\n✗ ${failures.length} failure(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
if (check && !json) console.log('\n✓ all GLBs structurally valid, within budget');
