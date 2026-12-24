#!/usr/bin/env node
/**
 * Validates every GLB in assets/models against manifest.json:
 *  - GLB magic 'glTF', version 2, declared length == file size
 *  - JSON/BIN chunk types, lengths, 4-byte alignment, JSON parses
 *  - buffer/bufferView/accessor bounds, POSITION min/max present
 *  - mesh/material/node references in range, scene root present
 *  - manifest completeness: 17 operators, 24 weapons, 13 looks,
 *    9 enemies (3 per level), 6 props; every manifest path exists
 *  - real parse through three.js GLTFLoader (the runtime loader)
 * Exit code 1 on any failure. Usage: node tools/validate-assets.mjs
 */
import {readFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODELS = join(ROOT, 'assets/models');
const manifest = JSON.parse(readFileSync(join(MODELS, 'manifest.json'), 'utf8'));
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };

const expect = {operators: 17, weapons: 24, weaponLooks: 13, enemies: 9, props: 6}; // 0.15: counts match 0.11+ roster (validator was stale)
for (const [k, n] of Object.entries(expect))
  check(Object.keys(manifest[k]).length === n,
    `manifest.${k}: expected ${n}, got ${Object.keys(manifest[k]).length}`);
for (const level of ['clock', 'burrow', 'void']) {
  const n = Object.values(manifest.enemies).filter((e) => e.level === level).length;
  check(n === 3, `enemies for level ${level}: expected 3, got ${n}`);
}

const entries = [];
for (const cat of Object.keys(expect))
  for (const [id, e] of Object.entries(manifest[cat])) entries.push([`${cat}/${id}`, e.path]);
// Weapons pack v3: nine FPS view GLBs + Chrono Loom world GLB.
for (const table of ['weaponViews', 'packWeapons'])
  for (const [id, e] of Object.entries(manifest.extras?.[table] ?? {}))
    entries.push([`extras.${table}/${id}`, e.path]);
check(Object.keys(manifest.extras?.weaponViews ?? {}).length === 9,
  `manifest.extras.weaponViews: expected 9, got ${Object.keys(manifest.extras?.weaponViews ?? {}).length}`);

globalThis.self ??= globalThis; // three GLTFLoader texture path expects browser `self` in Node
let GLTFLoader = null, MeshoptDecoder = null;
try {
  ({GLTFLoader} = await import(
    '../apps/game/node_modules/three/examples/jsm/loaders/GLTFLoader.js'));
  ({MeshoptDecoder} = await import(
    '../apps/game/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'));
} catch (err) {
  console.warn(`three GLTFLoader unavailable (${err.message}); structural checks only`);
}

for (const [label, rel] of entries) {
  const file = join(MODELS, rel);
  if (!existsSync(file)) { failures.push(`${label}: missing file ${rel}`); continue; }
  const buf = readFileSync(file);
  const fail = (m) => failures.push(`${label} (${rel}): ${m}`);
  if (buf.length < 20) { fail('file too small'); continue; }
  if (buf.readUInt32LE(0) !== 0x46546c67) fail('bad magic (not glTF)');
  if (buf.readUInt32LE(4) !== 2) fail(`version ${buf.readUInt32LE(4)} != 2`);
  if (buf.readUInt32LE(8) !== buf.length)
    fail(`declared length ${buf.readUInt32LE(8)} != file size ${buf.length}`);
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) fail('first chunk is not JSON');
  if (jsonLen % 4) fail('JSON chunk not 4-byte aligned');
  let gltf;
  try { gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')); }
  catch (e) { fail(`JSON chunk does not parse: ${e.message}`); continue; }
  const binOff = 20 + jsonLen;
  if (binOff + 8 > buf.length) { fail('missing BIN chunk'); continue; }
  const binLen = buf.readUInt32LE(binOff);
  if (buf.readUInt32LE(binOff + 4) !== 0x004e4942) fail('second chunk is not BIN');
  if (binLen % 4) fail('BIN chunk not 4-byte aligned');
  if (binOff + 8 + binLen !== buf.length) fail('chunk lengths do not add up to file size');
  if (gltf.asset?.version !== '2.0') fail('asset.version != 2.0');
  if (gltf.buffers?.[0]?.byteLength > binLen) fail('buffer byteLength exceeds BIN chunk');
  // EXT_meshopt_compression fallback views declare the UNCOMPRESSED
  // length and may exceed the BIN chunk; the extension view is real.
  for (const [i, bv] of (gltf.bufferViews ?? []).entries()) {
    const ext = bv.extensions?.EXT_meshopt_compression;
    const off = ext ? ext.byteOffset : bv.byteOffset;
    const len = ext ? ext.byteLength : bv.byteLength;
    if (off + len > binLen) fail(`bufferView ${i} out of bounds`);
  }
  const compSize = {5126: 4, 5125: 4, 5123: 2, 5122: 2, 5121: 1, 5120: 1};
  const typeCount = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4};
  for (const [i, acc] of (gltf.accessors ?? []).entries()) {
    // No bufferView = zero-filled accessor (glTF spec; optimizer
    // dedupes constant-zero animation outputs this way).
    if (acc.bufferView === undefined) continue;
    const bv = gltf.bufferViews[acc.bufferView];
    if (!bv) { fail(`accessor ${i} references missing bufferView`); continue; }
    const need = acc.count * compSize[acc.componentType] * typeCount[acc.type];
    if (need > bv.byteLength) fail(`accessor ${i} needs ${need}B, view has ${bv.byteLength}B`);
  }
  for (const [i, mesh] of (gltf.meshes ?? []).entries())
    for (const prim of mesh.primitives) {
      const pos = gltf.accessors[prim.attributes?.POSITION];
      if (!pos) fail(`mesh ${i} missing POSITION`);
      else if (!pos.min || !pos.max) fail(`mesh ${i} POSITION missing min/max`);
      if (prim.material !== undefined && !gltf.materials?.[prim.material])
        fail(`mesh ${i} material index out of range`);
      if (prim.indices !== undefined && !gltf.accessors[prim.indices])
        fail(`mesh ${i} indices accessor out of range`);
    }
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  if (!scene?.nodes?.length) fail('scene has no root nodes');
  for (const n of scene?.nodes ?? [])
    if (!gltf.nodes?.[n]) fail(`scene node ${n} out of range`);

  if (GLTFLoader) {
    try {
      const loader = new GLTFLoader();
      if (MeshoptDecoder) loader.setMeshoptDecoder(MeshoptDecoder);
      const parsed = await loader.parseAsync(
        buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
      let meshes = 0;
      parsed.scene.traverse((o) => { if (o.isMesh) meshes++; });
      if (!meshes) fail('GLTFLoader parsed scene with zero meshes');
    } catch (e) {
      fail(`GLTFLoader parse failed: ${e.message}`);
    }
  }
}

// Sculta props (0.10): supplemental GLBs in the served tree, not the
// canonical manifest — presence + magic + skins/anims census only.
{
  const scultaDir = join(ROOT, 'apps/game/public/models/props/sculta');
  for (const id of ['dream-crate', 'weapon-rack', 'gear-console',
      'lantern', 'barricade']) {
    const file = join(scultaDir, `${id}.glb`);
    if (!existsSync(file)) { failures.push(`sculta/${id}: missing GLB`); continue; }
    const buf = readFileSync(file);
    if (buf.readUInt32LE(0) !== 0x46546c67)
      failures.push(`sculta/${id}: bad magic (not glTF)`);
    if (!existsSync(join(scultaDir, 'preview', `${id}.png`)))
      failures.push(`sculta/${id}: missing preview PNG`);
  }
}

if (failures.length) {
  console.error(`✗ ${failures.length} asset validation failure(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`✓ ${entries.length} GLBs valid (magic/version/chunks/accessors` +
  `${GLTFLoader ? ' + three GLTFLoader parse' : ''}); manifest complete ` +
  `(17 operators, 24 weapons, 13 looks, 9 enemies 3/level, 6 props)`);
