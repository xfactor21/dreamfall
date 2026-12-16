#!/usr/bin/env node
/** Sculta hard-surface props (0.10 Pass 1).
 *
 *  Authors 5 props in Sculta-Pipe (Z-up, metres, base at z=0, detail
 *  face toward -Y which exports to glTF +Z) and exports GLB + preview
 *  PNG to apps/game/public/models/props/sculta/.
 *
 *  Sculta (sculta-3d) is an external GPL tool: it is invoked via npx
 *  at authoring time only, never vendored or shipped — only its GLB
 *  output lands in the repo. If the tool/network is unavailable the
 *  script fails loudly per-prop and the previously exported GLBs
 *  stay in place (runtime also has procedural fallbacks for props).
 *
 *  Usage: node tools/asset-sculta-props.mjs [prop-id ...]
 *  Env:   SCULTA_BIN=/path/to/sculta  (skip npx) */
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync, writeFileSync,
  statSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'apps/game/public/models/props/sculta');
const PREVIEW = join(OUT, 'preview');
// Canonical copies: public/models is gitignored AND pruned by
// tools/generate-assets.mjs (non-manifest GLBs are deleted on sync),
// so the durable home is assets/models/props/sculta/. Parent: add
// props/sculta/*.glb to the generator keep-list / sync set.
const CANON = join(ROOT, 'assets/models/props/sculta');

// Shared planet.X palette. Sculta colours are sRGB and export
// linearised, so values are authored bright.
const M = {
  violet: 'mat("violet",(0.36,0.2,0.68),metallic=0.45,roughness=0.42)',
  dark: 'mat("dark",(0.14,0.1,0.3),metallic=0.55,roughness=0.5)',
  brass: 'mat("brass",(0.88,0.64,0.26),metallic=0.9,roughness=0.32)',
  pink: 'mat("pink-glow",(1.0,0.2,0.6),metallic=0.1,roughness=0.35,emissive=(1.0,0.16,0.55))',
  cyan: 'mat("cyan-glow",(0.15,0.85,0.95),metallic=0.1,roughness=0.35,emissive=(0.1,0.75,0.9))',
  pale: 'mat("pale",(0.9,0.88,1.0),metallic=0.2,roughness=0.5)',
};

export const SCULTA_PROPS = {
  'dream-crate': `
body = box(0.88,0.88,0.82) | bevel(all,0.035) | ${M.violet} | move(0,0,0.45)
lid = box(0.96,0.96,0.13) | bevel(all,0.03) | ${M.dark} | move(0,0,0.925)
lid_trim = box(0.7,0.7,0.045) | bevel(all,0.02) | ${M.pink} | move(0,0,1.0)
post_fl = box(0.11,0.11,0.9) | bevel(all,0.02) | ${M.brass} | move(-0.42,-0.42,0.45)
post_fr = box(0.11,0.11,0.9) | bevel(all,0.02) | ${M.brass} | move(0.42,-0.42,0.45)
post_bl = box(0.11,0.11,0.9) | bevel(all,0.02) | ${M.brass} | move(-0.42,0.42,0.45)
post_br = box(0.11,0.11,0.9) | bevel(all,0.02) | ${M.brass} | move(0.42,0.42,0.45)
brace_a = box(1.02,0.05,0.13) | bevel(all,0.015) | ${M.dark} | rot(0,38,0) | move(0,-0.455,0.45)
brace_b = box(1.02,0.05,0.13) | bevel(all,0.015) | ${M.dark} | rot(0,-38,0) | move(0,-0.455,0.45)
core = icosphere(0.13,subdiv=1) | ${M.cyan} | move(0,-0.47,0.45)
core_ring = torus(0.19,0.028,segs=28) | ${M.brass} | rot(90,0,0) | move(0,-0.46,0.45)
`,
  'weapon-rack': `
base = box(1.5,0.5,0.1) | bevel(all,0.025) | ${M.dark} | move(0,0,0.05)
post_l = box(0.1,0.42,1.55) | bevel(all,0.02) | ${M.violet} | move(-0.68,0,0.85)
post_r = box(0.1,0.42,1.55) | bevel(all,0.02) | ${M.violet} | move(0.68,0,0.85)
back = box(1.3,0.05,1.25) | bevel(all,0.015) | ${M.dark} | move(0,0.19,0.92)
top_bar = cyl(0.04,1.46,segs=20,axis=x) | ${M.brass} | move(0,-0.08,1.58)
mid_bar = cyl(0.032,1.36,segs=20,axis=x) | ${M.brass} | move(0,-0.1,0.95)
shelf = box(1.36,0.4,0.06) | bevel(all,0.015) | ${M.violet} | move(0,-0.02,0.34)
peg_a = cyl(0.028,0.42,segs=14,axis=y) | ${M.cyan} | move(-0.42,-0.12,1.3)
peg_b = cyl(0.028,0.42,segs=14,axis=y) | ${M.cyan} | move(0,-0.12,1.3)
peg_c = cyl(0.028,0.42,segs=14,axis=y) | ${M.cyan} | move(0.42,-0.12,1.3)
crest = icosphere(0.11,subdiv=1) | ${M.pink} | move(0,-0.08,1.7)
crest_ring = torus(0.17,0.025,segs=28) | ${M.brass} | rot(90,0,0) | move(0,-0.08,1.7)
`,
  'gear-console': `
pedestal = loft([(0,[(-0.42,-0.3),(0.42,-0.3),(0.42,0.3),(-0.42,0.3)]),(0.78,[(-0.34,-0.24),(0.34,-0.24),(0.34,0.24),(-0.34,0.24)])]) | bevel(all,0.02) | ${M.violet}
plinth = box(0.98,0.72,0.1) | bevel(all,0.025) | ${M.dark} | move(0,0,0.05)
desk = box(0.92,0.62,0.09) | bevel(all,0.025) | ${M.dark} | rot(-24,0,0) | move(0,-0.02,0.87)
screen = box(0.72,0.42,0.035) | bevel(all,0.012) | ${M.cyan} | rot(-24,0,0) | move(0,-0.045,0.915)
screen_bar = box(0.72,0.07,0.04) | ${M.pink} | rot(-24,0,0) | move(0,-0.155,0.83)
gear_front = gear(12,m=0.055,h=0.07,bore=0.09) | ${M.brass} | rot(90,0,0) | move(0,-0.3,0.44)
gear_hub = cyl(0.075,0.1,segs=20,axis=y) | ${M.pink} | move(0,-0.32,0.44)
pipe_l = cyl(0.045,0.8,segs=16) | ${M.brass} | move(-0.47,0.12,0.45)
pipe_r = cyl(0.045,0.8,segs=16) | ${M.brass} | move(0.47,0.12,0.45)
button_a = sphere(0.045,segs=16) | ${M.pink} | move(-0.26,-0.24,0.8)
button_b = sphere(0.045,segs=16) | ${M.cyan} | move(0,-0.24,0.8)
button_c = sphere(0.045,segs=16) | ${M.brass} | move(0.26,-0.24,0.8)
`,
  'lantern': `
base = cyl(0.24,0.1,segs=24) | ${M.dark} | move(0,0,0.05)
base_trim = torus(0.22,0.03,segs=28) | ${M.brass} | move(0,0,0.11)
post = cyl(0.045,1.05,segs=16) | ${M.violet} | move(0,0,0.62)
collar = torus(0.09,0.028,segs=20) | ${M.brass} | move(0,0,1.12)
cage_floor = box(0.42,0.42,0.05) | bevel(all,0.015) | ${M.dark} | move(0,0,1.18)
core = cyl(0.11,0.34,segs=20) | ${M.cyan} | move(0,0,1.39)
core_cap = sphere(0.11,segs=18) | ${M.pink} | move(0,0,1.56)
cage_a = box(0.045,0.045,0.44) | ${M.brass} | move(-0.19,-0.19,1.4)
cage_b = box(0.045,0.045,0.44) | ${M.brass} | move(0.19,-0.19,1.4)
cage_c = box(0.045,0.045,0.44) | ${M.brass} | move(-0.19,0.19,1.4)
cage_d = box(0.045,0.045,0.44) | ${M.brass} | move(0.19,0.19,1.4)
roof = cone(0.36,0.03,0.3,segs=4) | ${M.violet} | rot(0,0,45) | move(0,0,1.76)
finial = sphere(0.055,segs=14) | ${M.pink} | move(0,0,1.95)
ring = torus(0.09,0.02,segs=20) | ${M.brass} | rot(90,0,0) | move(0,0,2.06)
`,
  'barricade': `
foot_l = box(0.24,0.85,0.09) | bevel(all,0.02) | ${M.dark} | move(-0.72,0,0.045)
foot_r = box(0.24,0.85,0.09) | bevel(all,0.02) | ${M.dark} | move(0.72,0,0.045)
panel = box(1.7,0.07,0.78) | bevel(all,0.025) | ${M.violet} | rot(-13,0,0) | move(0,0.02,0.62)
stripe_a = box(0.24,0.03,0.6) | ${M.pink} | rot(-13,0,24) | move(-0.52,-0.045,0.62)
stripe_b = box(0.24,0.03,0.6) | ${M.pale} | rot(-13,0,24) | move(0,-0.045,0.62)
stripe_c = box(0.24,0.03,0.6) | ${M.pink} | rot(-13,0,24) | move(0.52,-0.045,0.62)
top_rail = cyl(0.045,1.78,segs=18,axis=x) | ${M.brass} | move(0,0.11,1.04)
strut_l = box(0.07,0.07,0.95) | ${M.dark} | rot(32,0,0) | move(-0.72,0.18,0.48)
strut_r = box(0.07,0.07,0.95) | ${M.dark} | rot(32,0,0) | move(0.72,0.18,0.48)
leg_l = box(0.09,0.09,0.34) | ${M.dark} | move(-0.72,-0.08,0.22)
leg_r = box(0.09,0.09,0.34) | ${M.dark} | move(0.72,-0.08,0.22)
beacon_l = sphere(0.06,segs=14) | ${M.cyan} | move(-0.86,0.11,1.04)
beacon_r = sphere(0.06,segs=14) | ${M.cyan} | move(0.86,0.11,1.04)
`,
};

function scultaCmd() {
  if (process.env.SCULTA_BIN) return [process.env.SCULTA_BIN, []];
  return ['npx', ['-y', 'sculta-3d@0.4.7']];
}

function inspectGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('bad GLB magic');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  let tris = 0;
  for (const mesh of gltf.meshes ?? [])
    for (const prim of mesh.primitives)
      tris += Math.floor((gltf.accessors[prim.indices ??
        prim.attributes.POSITION]?.count ?? 0) / 3);
  return {meshes: gltf.meshes?.length ?? 0,
    materials: gltf.materials?.length ?? 0, tris, bytes: buf.length};
}

const only = process.argv.slice(2);
const ids = Object.keys(SCULTA_PROPS)
  .filter((id) => !only.length || only.includes(id));
mkdirSync(PREVIEW, {recursive: true});
mkdirSync(join(CANON, 'preview'), {recursive: true});
const [cmd, prefix] = scultaCmd();
let failures = 0;
for (const id of ids) {
  const src = join(tmpdir(), `dreamfall-${id}.sculta`);
  writeFileSync(src, SCULTA_PROPS[id]);
  const glb = join(OUT, `${id}.glb`);
  const png = join(PREVIEW, `${id}.png`);
  try {
    const out = execFileSync(cmd,
      [...prefix, 'eval', '--scene', '--json', '--out', glb,
       '--render', png, '--size', '640', src],
      {encoding: 'utf8', timeout: 180_000});
    const report = JSON.parse(out.trim().split('\n').at(-1));
    copyFileSync(glb, join(CANON, `${id}.glb`));
    copyFileSync(png, join(CANON, 'preview', `${id}.png`));
    const info = inspectGlb(glb);
    const pngBytes = statSync(png).size;
    console.log(`✓ ${id}: ${info.meshes} meshes, ${info.materials} mats, ` +
      `${info.tris} tris, ${(info.bytes / 1024).toFixed(1)}KB GLB, ` +
      `preview ${(pngBytes / 1024).toFixed(0)}KB` +
      (report.warnings?.length ? ` warnings=${report.warnings.length}` : ''));
  } catch (e) {
    failures++;
    console.error(`✗ ${id}: ${e.stdout ?? ''} ${e.stderr ?? ''} ${e.message}`);
  }
}
if (failures) {
  console.error(`${failures} prop(s) failed — previous GLBs left in place`);
  process.exit(1);
}
console.log(`Sculta props exported to ${OUT}`);
