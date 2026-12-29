#!/usr/bin/env node
/**
 * DREAMFALL procedural GLB asset pipeline — zero dependencies.
 *
 * AAA-attempt procedural art (Dec 14 upgrade): builds real binary glTF
 * (.glb) files by hand (JSON + BIN chunks) from chamfered / lathed /
 * extruded / tube / cloth / displaced-rock geometry at higher segment
 * counts, with merged multi-part detail batches (rivets, rails, glyphs,
 * spikes — detail without a draw call per rivet), PBR materials
 * (metallic-roughness + KHR emissive-strength / clearcoat / sheen),
 * baked vertex-colour AO gradients (COLOR_0, ubyte) and procedural UVs
 * (TEXCOORD_0, ushort) on every part, and a named node hierarchy
 * (root > group > part, unique names) ready for a future rig.
 * It is still procedural primitives — no sculpted meshes, no embedded
 * textures, no skinning/animation. Swap 1:1 for hand-made Blender
 * exports by replacing the same filename (assets/models/README.md).
 *
 * Outputs (canonical 39 — counts.total stays 39 for the runtime/tests):
 *   assets/models/operators/<operatorId>.glb        (13, from content; xfactor-stock authored override)
 *   assets/models/weapons/<weaponId>.glb            (4 base weapons)
 *   assets/models/weapons/<lookId>.glb              (8 store looks)
 *   assets/models/enemies/<enemyId>.glb             (9 = 3 per world/level)
 *   assets/models/props/<propId>.glb                (6)
 * Supplemental (manifest.banners / .terrain / .extras, same swap rules):
 *   assets/models/props/banners/<bannerId>.glb      (6 store banners)
 *   assets/models/props/terrain/<terrainId>.glb     (6 terrain/asset props)
 *   operators/card-knight-limited.glb, operators/card-knight-spades.glb
 *     (0.18 skin model, extras.skinOperators), enemies/{cheshire-drone,
 *     cheshire-hq,neon-royal-teapot,mad-hatter-brute,queen-of-hearts-eye,
 *     card-knight-sentry,red-queen,alice-mirror,
 *     dreamworld-wraith}.glb                        (Wonderland/shared)
 *   assets/models/manifest.json                     (id -> path + stats)
 *   apps/game/src/assets/manifest.generated.ts      (typed runtime copy)
 *   apps/game/public/models/**                      (served copies, gitignored)
 *
 * Conventions (also in assets/models/README.md):
 *   operators/enemies/props/banners/terrain: origin at feet/base centre,
 *     +Y up, facing +Z, metres. Floaters hover above a ground origin.
 *   weapons: origin at grip, +Y up, muzzle toward -Z, metres.
 *
 * Usage: node tools/generate-assets.mjs [--no-public]
 */
import {mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync, existsSync,
  readdirSync, statSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODELS = join(ROOT, 'assets/models');
const PUBLIC_MODELS = join(ROOT, 'apps/game/public/models');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const OPERATORS = readJson('packages/content/src/data/operators.json');
const WEAPONS = readJson('packages/content/src/data/weapons.json');
const STORE = readJson('packages/content/src/data/store.json');
const LOOKS = STORE.weaponLooks;
const BANNERS = STORE.banners ?? [];
const WORLDS = readJson('packages/content/src/data/worlds.json');

/* ------------------------------------------------------------------ */
/* Geometry primitives: {positions, normals, indices} (non-indexed      */
/* verts are fine too; we emit indexed where shared verts are smooth). */
/* ------------------------------------------------------------------ */
const geo = (positions, normals, indices) => ({positions, normals, indices});

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Flat-shaded convex polyhedron from polygon faces (fan-triangulated).
 *  Winding is auto-oriented away from the shape centre, so callers only
 *  need the right vertices, not the right order. Centre defaults to the
 *  origin; pass `centre` for shapes built away from it. */
function polyGeo(faces, centre = [0, 0, 0]) {
  const P = [], N = [], I = [];
  for (const face of faces) {
    const cen = [0, 1, 2].map((a) => face.reduce((t, v) => t + v[a], 0) / face.length);
    let pts = face;
    let n = cross3(sub3(face[1], face[0]), sub3(face[2], face[0]));
    if (dot3(n, sub3(cen, centre)) < 0) { pts = [...face].reverse(); n = n.map((v) => -v); }
    const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    const base = P.length / 3;
    for (const v of pts) { P.push(...v); N.push(...n); }
    for (let i = 1; i < pts.length - 1; i++) I.push(base, base + i, base + i + 1);
  }
  return geo(P, N, I);
}

/** Chamfered box: every edge/corner cut by a bevel face that catches a
 *  highlight — the hard-surface read of a modelled prop, for 44 tris.
 *  `bevel` defaults to a size-proportional chamfer; pass 0 for sharp. */
function box(w = 1, h = 1, d = 1, bevel) {
  const x = w / 2, y = h / 2, z = d / 2;
  const c = Math.max(0, Math.min(
    bevel ?? (Math.min(w, h, d) < 0.035 ? 0
      : Math.min(0.09, 0.32 * Math.min(w, h, d))), 0.45 * Math.min(w, h, d)));
  if (c < 1e-4) return polyGeo([
    [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]],
    [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]],
    [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]],
    [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]],
    [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]],
    [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]],
  ]);
  const F = [];
  for (const s of [-1, 1]) {
    F.push([[s * x, -(y - c), -(z - c)], [s * x, y - c, -(z - c)],
      [s * x, y - c, z - c], [s * x, -(y - c), z - c]]);
    F.push([[-(x - c), s * y, -(z - c)], [x - c, s * y, -(z - c)],
      [x - c, s * y, z - c], [-(x - c), s * y, z - c]]);
    F.push([[-(x - c), -(y - c), s * z], [x - c, -(y - c), s * z],
      [x - c, y - c, s * z], [-(x - c), y - c, s * z]]);
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    F.push([[sx * x, sy * (y - c), -(z - c)], [sx * x, sy * (y - c), z - c],
      [sx * (x - c), sy * y, z - c], [sx * (x - c), sy * y, -(z - c)]]);
    for (const sz of [-1, 1]) {
      F.push([[sx * x, -(y - c), sz * (z - c)], [sx * x, y - c, sz * (z - c)],
        [sx * (x - c), y - c, sz * z], [sx * (x - c), -(y - c), sz * z]]);
      F.push([[-(x - c), sy * y, sz * (z - c)], [x - c, sy * y, sz * (z - c)],
        [x - c, sy * (y - c), sz * z], [-(x - c), sy * (y - c), sz * z]]);
      F.push([[sx * (x - c), sy * y, sz * z], [sx * x, sy * (y - c), sz * z],
        [sx * x, sy * y, sz * (z - c)]]);
    }
  }
  return polyGeo(F);
}

/** Tapered box (armour plates, stocks, receivers, crates): bottom
 *  footprint wb x db, top footprint wt x dt, height h, centred. */
function frustumBox(wb, db, wt, dt, h) {
  const b = [[-wb / 2, -h / 2, -db / 2], [wb / 2, -h / 2, -db / 2],
    [wb / 2, -h / 2, db / 2], [-wb / 2, -h / 2, db / 2]];
  const t = [[-wt / 2, h / 2, -dt / 2], [wt / 2, h / 2, -dt / 2],
    [wt / 2, h / 2, dt / 2], [-wt / 2, h / 2, dt / 2]];
  const F = [[...b], [...t]];
  for (let i = 0; i < 4; i++) F.push([b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i]]);
  return polyGeo(F);
}

/** Extrude a 2D polygon (XY) along Z, centred. Star-shaped polygons
 *  (gears, stars) fan-triangulate correctly from their centroid. */
function prismGeo(points, thick = 0.05) {
  const z = thick / 2;
  const front = points.map(([px, py]) => [px, py, z]);
  const back = points.map(([px, py]) => [px, py, -z]);
  const cen = [points.reduce((t, p) => t + p[0], 0) / points.length,
    points.reduce((t, p) => t + p[1], 0) / points.length, 0];
  const F = [];
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    F.push([front[i], front[j], back[j], back[i]]);
    F.push([cen.map((v, a) => a === 2 ? z : v), front[i], front[j]]);
    F.push([cen.map((v, a) => a === 2 ? -z : v), back[j], back[i]]);
  }
  return polyGeo(F, cen);
}

/** Real toothed gear (extruded outline), facing +Z. */
function gearGeo(r = 0.2, teeth = 9, thick = 0.05, depth = 0.16) {
  const pts = [], root = r * (1 - depth);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2, step = (Math.PI * 2) / teeth;
    for (const [f, rad] of [[0, root], [0.32, root], [0.45, r], [0.72, r], [0.85, root]])
      pts.push([Math.cos(a + step * f) * rad, Math.sin(a + step * f) * rad]);
  }
  return prismGeo(pts, thick);
}

function starGeo(r = 0.16, thick = 0.04, points = 5) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 ? r * 0.45 : r;
    pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  }
  return prismGeo(pts, thick);
}

/** Card-suit emblem as flattened merged geometry in the XY plane. */
function suitGeo(suit, size = 0.2) {
  const flat = (g, x, y, rz = 0, sx = 1, sy = 1) =>
    xform(g, [x, y, 0], [0, 0, rz], [sx, sy, 0.32]);
  const s = size;
  switch (suit) {
    case 'heart': return merge(
      flat(sphere(s * 0.42, 14, 10), -s * 0.36, s * 0.34),
      flat(sphere(s * 0.42, 14, 10), s * 0.36, s * 0.34),
      flat(cone(s * 0.78, s * 1.5, 18), 0, -s * 0.28, Math.PI));
    case 'diamond': return xform(octahedron(s), [0, 0, 0], [0, 0, 0], [0.68, 1.15, 0.3]);
    case 'club': return merge(
      flat(sphere(s * 0.44, 14, 10), 0, s * 0.52),
      flat(sphere(s * 0.44, 14, 10), -s * 0.46, -s * 0.08),
      flat(sphere(s * 0.44, 14, 10), s * 0.46, -s * 0.08),
      flat(cone(s * 0.3, s * 0.9, 12), 0, -s * 0.62, Math.PI));
    case 'star': return starGeo(s, s * 0.35);
    default: return merge( // spade: pointed crown, twin lobes, stem
      flat(cone(s * 0.66, s * 1.35, 18), 0, s * 0.32),
      flat(sphere(s * 0.44, 14, 10), -s * 0.38, -s * 0.3),
      flat(sphere(s * 0.44, 14, 10), s * 0.38, -s * 0.3),
      flat(cone(s * 0.3, s * 0.8, 12), 0, -s * 0.78, Math.PI));
  }
}

function sphere(r = 0.5, wSeg = 18, hSeg = 14, thetaLength = Math.PI) {
  // AAA-attempt tessellation, size-aware so rivet-sized spheres stay cheap.
  const capW = r < 0.06 ? 12 : 26, capH = r < 0.06 ? 8 : 18;
  wSeg = Math.min(capW, Math.max(10, Math.round(wSeg * 1.15)));
  hSeg = Math.min(capH, Math.max(7, Math.round(hSeg * 1.15)));
  const P = [], N = [], I = [];
  for (let iy = 0; iy <= hSeg; iy++) {
    const theta = (iy / hSeg) * thetaLength;
    for (let ix = 0; ix <= wSeg; ix++) {
      const phi = (ix / wSeg) * Math.PI * 2;
      const v = [-r * Math.cos(phi) * Math.sin(theta), r * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta)];
      P.push(...v);
      const l = Math.hypot(...v) || 1; N.push(v[0] / l, v[1] / l, v[2] / l);
    }
  }
  for (let iy = 0; iy < hSeg; iy++) for (let ix = 0; ix < wSeg; ix++) {
    const a = iy * (wSeg + 1) + ix, b = a + wSeg + 1;
    I.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return geo(P, N, I);
}

function cylinder(rTop = 0.5, rBot = 0.5, h = 1, seg = 18, capped = true) {
  // seg <= 4 is an intentional facet (diamond/crown points) — keep it.
  if (seg > 4) seg = Math.min(Math.max(rTop, rBot) < 0.04 ? 14 : 26,
    Math.max(10, Math.round(seg * 1.3)));
  const P = [], N = [], I = [], slope = (rBot - rTop) / h;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    P.push(rTop * s, h / 2, rTop * c, rBot * s, -h / 2, rBot * c);
    const nl = Math.hypot(s, slope, c);
    N.push(s / nl, slope / nl, c / nl, s / nl, slope / nl, c / nl);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2;
    I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  if (capped) for (const [r, y, ny] of [[rTop, h / 2, 1], [rBot, -h / 2, -1]]) {
    if (r <= 0) continue;
    const centre = P.length / 3;
    P.push(0, y, 0); N.push(0, ny, 0);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      P.push(r * Math.sin(a), y, r * Math.cos(a)); N.push(0, ny, 0);
    }
    for (let i = 0; i < seg; i++)
      ny > 0 ? I.push(centre, centre + 1 + i, centre + 1 + i + 1)
             : I.push(centre, centre + 1 + i + 1, centre + 1 + i);
  }
  return geo(P, N, I);
}
const cone = (r, h, seg = 20) => cylinder(0, r, h, seg);

function torus(R = 0.4, r = 0.1, tSeg = 10, rSeg = 24, arc = Math.PI * 2) {
  tSeg = Math.min(12, Math.max(8, Math.round(tSeg * 1.2)));
  rSeg = Math.min(R < 0.08 ? 20 : 28, Math.max(16, Math.round(rSeg * 1.1)));
  const P = [], N = [], I = [];
  for (let j = 0; j <= rSeg; j++) {
    const u = (j / rSeg) * arc;
    for (let i = 0; i <= tSeg; i++) {
      const v = (i / tSeg) * Math.PI * 2;
      const cx = R * Math.cos(u), cy = R * Math.sin(u);
      const p = [cx + r * Math.cos(v) * Math.cos(u),
        cy + r * Math.cos(v) * Math.sin(u), r * Math.sin(v)];
      P.push(...p);
      const n = [p[0] - cx, p[1] - cy, p[2]], l = Math.hypot(...n) || 1;
      N.push(n[0] / l, n[1] / l, n[2] / l);
    }
  }
  for (let j = 0; j < rSeg; j++) for (let i = 0; i < tSeg; i++) {
    const a = j * (tSeg + 1) + i, b = a + tSeg + 1;
    I.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return geo(P, N, I);
}

function octahedron(r = 0.5) {
  const v = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]];
  const faces = [[2, 4, 0], [2, 1, 4], [2, 5, 1], [2, 0, 5],
    [3, 0, 4], [3, 4, 1], [3, 1, 5], [3, 5, 0]];
  const P = [], N = [], I = [];
  for (const f of faces) {
    const [a, b, c] = f.map((i) => v[i]);
    const u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
    const base = P.length / 3;
    for (const p of [a, b, c]) { P.push(...p); N.push(...n); }
    I.push(base, base + 1, base + 2);
  }
  return geo(P, N, I);
}

function merge(...geos) {
  const P = [], N = [], I = [];
  for (const g of geos) {
    const base = P.length / 3;
    P.push(...g.positions); N.push(...g.normals);
    I.push(...g.indices.map((i) => i + base));
  }
  return geo(P, N, I);
}
const translate = (g, x, y, z) => geo(
  g.positions.map((v, i) => v + [x, y, z][i % 3]), [...g.normals], [...g.indices]);

/** Capsule along +Y: cylinder body of `len` + hemispherical caps. */
function capsule(r = 0.15, len = 0.5, seg = 14) {
  return merge(
    cylinder(r, r, len, seg, false),
    translate(sphere(r, seg, 6, Math.PI / 2), 0, len / 2, 0),
    translate(rotateGeo(sphere(r, seg, 6, Math.PI / 2), Math.PI, 0, 0), 0, -len / 2, 0),
  );
}

/** Scale -> rotate (XYZ Euler) -> translate a geometry (for batches). */
function xform(g, t = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const P = [], N = [];
  for (let i = 0; i < g.positions.length; i += 3) {
    const p = rot([g.positions[i] * s[0], g.positions[i + 1] * s[1],
      g.positions[i + 2] * s[2]], ...r);
    P.push(p[0] + t[0], p[1] + t[1], p[2] + t[2]);
    const n = rot([g.normals[i] / (s[0] || 1), g.normals[i + 1] / (s[1] || 1),
      g.normals[i + 2] / (s[2] || 1)], ...r);
    const l = Math.hypot(...n) || 1;
    N.push(n[0] / l, n[1] / l, n[2] / l);
  }
  return geo(P, N, [...g.indices]);
}

/** Add many small detail pieces as ONE named part (one draw call).
 *  items: [geometry, x,y,z, rx,ry,rz, sx,sy,sz] — trailing fields optional. */
function addBatch(m, material, name, items) {
  if (!items.length) return;
  const geos = items.map(([g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0,
    sx = 1, sy = sx, sz = sx]) => xform(g, [x, y, z], [rx, ry, rz], [sx, sy, sz]));
  m.add(merge(...geos), material, 0, 0, 0, 0, 0, 0, 1, 1, 1, name);
}

/** Surface of revolution from a [[radius, y], ...] profile (bottom->top).
 *  Turned-wood/brass silhouettes for posts, pads, stems, muzzles. */
function lathe(profile, seg = 30) {
  seg = Math.min(28, Math.max(16, seg));
  const P = [], N = [], I = [];
  const segN = profile.slice(1).map(([r1, y1], i) => {
    const [r0, y0] = profile[i], dr = r1 - r0, dy = y1 - y0;
    const l = Math.hypot(dy, dr) || 1;
    return [dy / l, -dr / l]; // (radial, y) outward normal
  });
  profile.forEach(([r, y], i) => {
    const a = segN[Math.max(0, i - 1)], b = segN[Math.min(segN.length - 1, i)];
    let nr = a[0] + b[0], ny = a[1] + b[1];
    const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2, s = Math.sin(t), c = Math.cos(t);
      P.push(r * s, y, r * c); N.push(nr * s, ny, nr * c);
    }
  });
  for (let i = 0; i < profile.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1;
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  for (const [idx, ny] of [[0, -1], [profile.length - 1, 1]]) {
    const [r, y] = profile[idx];
    if (r <= 0.001) continue;
    const centre = P.length / 3;
    P.push(0, y, 0); N.push(0, ny, 0);
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2;
      P.push(r * Math.sin(t), y, r * Math.cos(t)); N.push(0, ny, 0);
    }
    for (let j = 0; j < seg; j++)
      ny > 0 ? I.push(centre, centre + j + 1, centre + j + 2)
             : I.push(centre, centre + j + 2, centre + j + 1);
  }
  return geo(P, N, I);
}

/** Tube along a Catmull-Rom curve through `points` — cables, roots,
 *  vines, tails, ropes, antennae. End caps are small spheres. */
function tube(points, r = 0.02, seg = 8, samples = 22) {
  seg = Math.min(seg, 10);
  samples = Math.min(samples, seg <= 6 ? 64 : 32);
  const pts = [points[0], ...points, points[points.length - 1]];
  const curve = [];
  for (let i = 0; i < samples; i++) {
    const t = (i / (samples - 1)) * (points.length - 1);
    const k = Math.min(points.length - 2, Math.floor(t)), f = t - k;
    const [p0, p1, p2, p3] = [pts[k], pts[k + 1], pts[k + 2], pts[k + 3]];
    curve.push([0, 1, 2].map((a) => 0.5 * ((2 * p1[a]) +
      (-p0[a] + p2[a]) * f + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * f * f +
      (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * f * f * f)));
  }
  const P = [], N = [], I = [];
  let normal = [1, 0, 0];
  curve.forEach((p, i) => {
    const q = curve[Math.min(curve.length - 1, i + 1)];
    const o = curve[Math.max(0, i - 1)];
    let tan = sub3(q, o); const tl = Math.hypot(...tan) || 1;
    tan = tan.map((v) => v / tl);
    // parallel-transport-ish: keep previous normal perpendicular to tangent
    const d = dot3(normal, tan);
    normal = normal.map((v, a) => v - d * tan[a]);
    let nl = Math.hypot(...normal);
    if (nl < 1e-4) { normal = Math.abs(tan[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const d2 = dot3(normal, tan);
      normal = normal.map((v, a) => v - d2 * tan[a]); nl = Math.hypot(...normal) || 1; }
    normal = normal.map((v) => v / nl);
    const bin = cross3(tan, normal);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const dir = [0, 1, 2].map((k) => normal[k] * ca + bin[k] * sa);
      P.push(p[0] + dir[0] * r, p[1] + dir[1] * r, p[2] + dir[2] * r);
      N.push(...dir);
    }
  });
  for (let i = 0; i < curve.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1;
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  for (const [ring, flip] of [[0, true], [curve.length - 1, false]]) {
    const centre = P.length / 3, p = curve[ring];
    const q = curve[flip ? 1 : curve.length - 2];
    let tan = sub3(flip ? p : q, flip ? q : p);
    const tl = Math.hypot(...tan) || 1; tan = tan.map((v) => v / tl);
    P.push(...p); N.push(...tan);
    const base = ring * (seg + 1);
    for (let j = 0; j < seg; j++)
      flip ? I.push(centre, base + j + 1, base + j)
           : I.push(centre, base + j, base + j + 1);
  }
  return geo(P, N, I);
}

/** Draped cloth panel (banner / cape / train): subdivided grid with a
 *  sine drape that grows toward the hem. Needs a double-sided material. */
function clothPanel(w = 0.8, h = 1.1, segX = 18, segY = 14, amp = 0.05) {
  const P = [], N = [], I = [];
  const zAt = (x, y) => Math.sin((x / w + 0.5) * Math.PI * 3) * amp *
      (0.25 + 0.75 * (0.5 - y / h)) +
    Math.sin((y / h + 0.5) * Math.PI * 2) * amp * 0.35;
  for (let iy = 0; iy <= segY; iy++) for (let ix = 0; ix <= segX; ix++) {
    const x = -w / 2 + (ix / segX) * w, y = h / 2 - (iy / segY) * h;
    const e = 0.01;
    const dzdx = (zAt(x + e, y) - zAt(x - e, y)) / (2 * e);
    const dzdy = (zAt(x, y + e) - zAt(x, y - e)) / (2 * e);
    const n = [-dzdx, -dzdy, 1], l = Math.hypot(...n);
    P.push(x, y, zAt(x, y)); N.push(n[0] / l, n[1] / l, n[2] / l);
  }
  for (let iy = 0; iy < segY; iy++) for (let ix = 0; ix < segX; ix++) {
    const a = iy * (segX + 1) + ix, b = a + segX + 1;
    I.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return geo(P, N, I);
}

const hash3 = (x, y, z) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Displaced-sphere rock with smooth recomputed normals. */
function rockGeo(r = 0.4, seed = 1) {
  const g = sphere(r, 18, 13), P = [];
  for (let i = 0; i < g.positions.length; i += 3) {
    const [x, y, z] = g.positions.slice(i, i + 3);
    const l = Math.hypot(x, y, z) || 1;
    const n = 1 + 0.16 * Math.sin(x / r * 3.1 + seed * 1.7) *
      Math.cos(z / r * 2.6 - seed) + 0.1 * (hash3(
        Math.round(x / r * 4), Math.round(y / r * 4), Math.round(z / r * 4) + seed) - 0.5);
    P.push(x * n, y * n * 0.82, z * n);
    void l;
  }
  const N = new Array(P.length).fill(0);
  for (let i = 0; i < g.indices.length; i += 3) {
    const [a, b, c] = g.indices.slice(i, i + 3).map((k) => k * 3);
    const u = sub3(P.slice(b, b + 3), P.slice(a, a + 3));
    const v = sub3(P.slice(c, c + 3), P.slice(a, a + 3));
    const n = cross3(u, v);
    for (const k of [a, b, c]) { N[k] += n[0]; N[k + 1] += n[1]; N[k + 2] += n[2]; }
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
  }
  return geo(P, N, [...g.indices]);
}

/** Faceted crystal: tapered prism + pyramid tip, origin at its base. */
function crystalGeo(r = 0.2, h = 1, seg = 6) {
  const ring = (rad, y, rot = 0) => Array.from({length: seg}, (_, i) => {
    const a = (i / seg) * Math.PI * 2 + rot;
    return [Math.cos(a) * rad, y, Math.sin(a) * rad];
  });
  const bot = ring(r, 0), mid = ring(r * 0.8, h * 0.7, Math.PI / seg);
  const tip = [0, h, 0];
  const F = [[...bot]];
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    F.push([bot[i], bot[j], mid[j], mid[i]]);
    F.push([mid[i], mid[j], tip]);
  }
  return polyGeo(F, [0, h * 0.4, 0]);
}

/** Orient a +Y geometry so +Y runs a->b, centred on the midpoint
 *  (Rodrigues rotation from (0,1,0) to the a->b direction). */
function orientGeo(g, a, b) {
  const d = sub3(b, a), l = Math.hypot(...d) || 1;
  const dir = d.map((v) => v / l);
  const axis = cross3([0, 1, 0], dir);
  const al = Math.hypot(...axis);
  const mid = a.map((v, i) => (v + b[i]) / 2);
  const apply = (v) => {
    if (al < 1e-6) return dir[1] < 0 ? [v[0], -v[1], v[2]] : [...v];
    const k = axis.map((x) => x / al);
    const cos = dir[1], sin = al;
    const kxv = cross3(k, v), kdv = dot3(k, v);
    return v.map((x, i) => x * cos + kxv[i] * sin + k[i] * kdv * (1 - cos));
  };
  const P = [], N = [];
  for (let i = 0; i < g.positions.length; i += 3) {
    const q = apply(g.positions.slice(i, i + 3));
    P.push(q[0] + mid[0], q[1] + mid[1], q[2] + mid[2]);
    const n = apply(g.normals.slice(i, i + 3));
    const nl = Math.hypot(...n) || 1;
    N.push(n[0] / nl, n[1] / nl, n[2] / nl);
  }
  return geo(P, N, [...g.indices]);
}

/** Tapered limb a->b with sphere joints at both ends — the sculpted
 *  replacement for capsule-at-an-angle limbs. r0 at a, r1 at b. */
function limbGeo(a, b, r0 = 0.1, r1 = 0.08, seg = 12) {
  const len = Math.hypot(...sub3(b, a)) || 0.01;
  return merge(
    orientGeo(cylinder(r1, r0, len, seg, false), a, b),
    translate(sphere(r0, seg, 8), ...a),
    translate(sphere(r1, seg, 8), ...b));
}

/** Horizontal rotor: guard ring + 3 flattened blades + hub, one part so
 *  the runtime can spin it around Y. Centred on origin. */
function rotorGeo(r = 0.3) {
  const parts = [xform(torus(r, 0.028, 6, 20), [0, 0, 0], [Math.PI / 2, 0, 0]),
    sphere(0.055, 10, 8)];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    parts.push(xform(sphere(0.5, 10, 6),
      [Math.cos(a) * r * 0.55, 0, Math.sin(a) * r * 0.55],
      [0, -a, 0.35], [r * 1.05, 0.035, r * 0.34]));
  }
  return merge(...parts);
}

function rotateGeo(g, rx, ry, rz) {
  const P = [], N = [];
  for (let i = 0; i < g.positions.length; i += 3) {
    P.push(...rot(g.positions.slice(i, i + 3), rx, ry, rz));
    N.push(...rot(g.normals.slice(i, i + 3), rx, ry, rz));
  }
  return geo(P, N, [...g.indices]);
}
/** Three.js Euler 'XYZ' order: v' = Rx(Ry(Rz v)). */
function rot([x, y, z], rx = 0, ry = 0, rz = 0) {
  let c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rx); s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}

/* ------------------------------------------------------------------ */
/* Model builder: named parts + PBR materials -> GLB buffer.           */
/* ------------------------------------------------------------------ */
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
    .map(srgbToLinear);
}

/** Shade a hex colour toward black (f<1) or white (f>1). */
function shadeHex(hex, f) {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)))));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

class Model {
  constructor(name, meta = {}) {
    this.name = name; this.meta = meta;
    this.parts = []; this.materials = new Map();
    this.currentGroup = 'body'; this.stats = null;
  }
  /** Subsequent add() calls land in this named group node. */
  group(name) { this.currentGroup = name; return this; }
  mat(name, color, {emissive = null, emissiveIntensity = 1, metallic = 0.35,
    roughness = 0.6, alpha = 1, clearcoat = 0, clearcoatRoughness = 0.25,
    sheen = null, sheenRoughness = 0.6, doubleSided = false} = {}) {
    if (!this.materials.has(name)) {
      const m = {name, pbrMetallicRoughness: {
        baseColorFactor: [...hexRgb(color), alpha],
        metallicFactor: metallic, roughnessFactor: roughness}};
      if (emissive) {
        // Spec-legal emissive >1 for bloom: factor stays <=1, strength in ext.
        m.emissiveFactor = hexRgb(emissive);
        if (emissiveIntensity !== 1) (m.extensions ??= {})
          .KHR_materials_emissive_strength = {emissiveStrength: emissiveIntensity};
      }
      if (clearcoat > 0) (m.extensions ??= {}).KHR_materials_clearcoat =
        {clearcoatFactor: clearcoat, clearcoatRoughnessFactor: clearcoatRoughness};
      if (sheen) (m.extensions ??= {}).KHR_materials_sheen =
        {sheenColorFactor: hexRgb(sheen), sheenRoughnessFactor: sheenRoughness};
      if (alpha < 1) m.alphaMode = 'BLEND';
      if (alpha < 1 || doubleSided) m.doubleSided = true;
      this.materials.set(name, m);
    }
    return name;
  }
  /** add(geometry, materialName, x,y,z, rx,ry,rz, sx,sy,sz, partName) */
  add(g, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0,
      sx = 1, sy = sx, sz = sx, name = '') {
    this.parts.push({g, material, t: [x, y, z], r: [rx, ry, rz], s: [sx, sy, sz],
      group: this.currentGroup,
      name: name || `part-${this.parts.length}`});
    return this;
  }
  toGlb() {
    const bin = [], bufferViews = [], accessors = [], meshes = [], nodes = [];
    let offset = 0;
    const pushView = (buf, target) => {
      const pad = (4 - (offset % 4)) % 4;
      if (pad) { bin.push(Buffer.alloc(pad)); offset += pad; }
      bufferViews.push({buffer: 0, byteOffset: offset, byteLength: buf.length,
        ...(target ? {target} : {})});
      bin.push(buf); offset += buf.length;
      return bufferViews.length - 1;
    };
    const matIndex = new Map([...this.materials.keys()].map((k, i) => [k, i]));
    const usedNames = new Map();
    const uniqueName = (name) => {
      const n = (usedNames.get(name) ?? 0) + 1;
      usedNames.set(name, n);
      return n === 1 ? name : `${name}-${n}`;
    };
    const groupNodes = new Map();
    const bounds = {min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity]};
    let triangles = 0, vertices = 0;
    for (const part of this.parts) {
      const {g, t, r, s} = part, nv = g.positions.length / 3;
      const pos = new Float32Array(g.positions.length);
      const nor = new Int8Array(g.normals.length); // NORMAL int8 normalized
      const col = new Uint8Array(nv * 3);   // COLOR_0 baked AO gradient
      const uv = new Uint16Array(nv * 2);   // TEXCOORD_0 procedural projection
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      let loY = Infinity, hiY = -Infinity;
      for (let i = 0; i < g.positions.length; i += 3) {
        loY = Math.min(loY, g.positions[i + 1]);
        hiY = Math.max(hiY, g.positions[i + 1]);
      }
      for (let i = 0; i < g.positions.length; i += 3) {
        const scaled = [g.positions[i] * s[0], g.positions[i + 1] * s[1],
          g.positions[i + 2] * s[2]];
        const p = rot(scaled, ...r).map((v, a) => v + t[a]);
        pos.set(p, i);
        for (let a = 0; a < 3; a++) {
          min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]);
          bounds.min[a] = Math.min(bounds.min[a], p[a]);
          bounds.max[a] = Math.max(bounds.max[a], p[a]);
        }
        const nScaled = [g.normals[i] / (s[0] || 1), g.normals[i + 1] / (s[1] || 1),
          g.normals[i + 2] / (s[2] || 1)];
        const n = rot(nScaled, ...r), l = Math.hypot(...n) || 1;
        const nn = n.map((v) => v / l);
        nor.set(nn.map((v) => Math.round(v * 127)), i);
        // Baked AO: up-facing + higher-in-part brighter, deterministic speckle.
        const vGrad = hiY > loY ? (g.positions[i + 1] - loY) / (hiY - loY) : 0.5;
        let ao = (0.9 + 0.1 * Math.max(0, nn[1]) - 0.07 * Math.max(0, -nn[1])) *
          (0.93 + 0.07 * vGrad) *
          (0.985 + 0.03 * hash3(p[0] * 23, p[1] * 23, p[2] * 23));
        ao = Math.max(0.76, Math.min(1, ao));
        const ci = (i / 3) * 3;
        col[ci] = col[ci + 1] = col[ci + 2] = Math.round(ao * 255);
        // Dominant-axis UV projection in part-local space (texture-ready).
        const ax = nn.map(Math.abs);
        const [u, v] = ax[0] >= ax[1] && ax[0] >= ax[2]
          ? [g.positions[i + 2], g.positions[i + 1]]
          : ax[1] >= ax[2] ? [g.positions[i], g.positions[i + 2]]
          : [g.positions[i], g.positions[i + 1]];
        const wrap = (w) => Math.round((((w * 1.6) % 1) + 1) % 1 * 65535);
        uv[(i / 3) * 2] = wrap(u); uv[(i / 3) * 2 + 1] = wrap(v);
      }
      triangles += g.indices.length / 3; vertices += nv;
      const use32 = nv > 65535;
      const idx = use32 ? new Uint32Array(g.indices) : new Uint16Array(g.indices);
      const posAcc = accessors.length;
      accessors.push({bufferView: pushView(Buffer.from(pos.buffer), 34962),
        componentType: 5126, count: nv, type: 'VEC3', min, max});
      accessors.push({bufferView: pushView(Buffer.from(nor.buffer), 34962),
        componentType: 5120, count: nv, type: 'VEC3', normalized: true});
      accessors.push({bufferView: pushView(Buffer.from(col.buffer), 34962),
        componentType: 5121, count: nv, type: 'VEC3', normalized: true});
      accessors.push({bufferView: pushView(Buffer.from(uv.buffer), 34962),
        componentType: 5123, count: nv, type: 'VEC2', normalized: true});
      accessors.push({bufferView: pushView(Buffer.from(idx.buffer), 34963),
        componentType: use32 ? 5125 : 5123, count: idx.length, type: 'SCALAR'});
      const partName = uniqueName(part.name);
      meshes.push({name: partName, primitives: [{attributes: {POSITION: posAcc,
        NORMAL: posAcc + 1, COLOR_0: posAcc + 2, TEXCOORD_0: posAcc + 3},
        indices: posAcc + 4, material: matIndex.get(part.material)}]});
      const nodeIdx = nodes.length;
      nodes.push({name: partName, mesh: meshes.length - 1});
      if (!groupNodes.has(part.group)) {
        groupNodes.set(part.group, nodes.length);
        nodes.push({name: `group-${part.group}`, children: []});
      }
      nodes[groupNodes.get(part.group)].children.push(nodeIdx);
    }
    this.stats = {triangles: Math.round(triangles), vertices,
      parts: this.parts.length, materials: this.materials.size,
      bounds: {min: bounds.min.map((v) => +v.toFixed(3)),
        max: bounds.max.map((v) => +v.toFixed(3)),
        size: bounds.max.map((v, a) => +(v - bounds.min[a]).toFixed(3))}};
    const binBuf = Buffer.concat(bin);
    const extensionsUsed = [...new Set([...this.materials.values()]
      .flatMap((m) => Object.keys(m.extensions ?? {})))];
    const rootIdx = nodes.length;
    const gltf = {
      asset: {version: '2.0', generator: 'dreamfall tools/generate-assets.mjs (AAA-attempt procedural)',
        copyright: 'planet.X — procedural, swap 1:1 (assets/models/README.md)'},
      scene: 0,
      scenes: [{name: this.name, nodes: [rootIdx]}],
      nodes: [...nodes, {name: `${this.name}-root`, children: [...groupNodes.values()],
        extras: {dreamfallId: this.name, units: 'metres', up: '+Y',
          ...this.meta, ...this.stats}}],
      meshes, materials: [...this.materials.values()], accessors, bufferViews,
      buffers: [{byteLength: binBuf.length}],
      ...(extensionsUsed.length ? {extensionsUsed} : {}),
    };
    const jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
    const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
    const binPad = (4 - (binBuf.length % 4)) % 4;
    const total = 12 + 8 + jsonBuf.length + jsonPad + 8 + binBuf.length + binPad;
    const out = Buffer.alloc(total);
    let o = 0;
    out.writeUInt32LE(0x46546c67, o); o += 4;          // 'glTF' magic
    out.writeUInt32LE(2, o); o += 4;                   // version
    out.writeUInt32LE(total, o); o += 4;
    out.writeUInt32LE(jsonBuf.length + jsonPad, o); o += 4;
    out.writeUInt32LE(0x4e4f534a, o); o += 4;          // 'JSON'
    jsonBuf.copy(out, o); o += jsonBuf.length;
    out.fill(0x20, o, o + jsonPad); o += jsonPad;
    out.writeUInt32LE(binBuf.length + binPad, o); o += 4;
    out.writeUInt32LE(0x004e4942, o); o += 4;          // 'BIN\0'
    binBuf.copy(out, o);
    return out;
  }
}

/* ------------------------------------------------------------------ */
/* Operators — mirrors operatorMesh.ts proportions/silhouettes.        */
/* Origin at feet, faces +Z, crown ~1.95 m (headgear above).           */
/* ------------------------------------------------------------------ */

/** Layered armour / pattern / cape detail over the base operator rig.
 *  Small pieces are merged batches (one node per material per zone). */
function addOperatorDetail(m, op, W, kind, gown) {
  const A = (...a) => m.add(...a);
  const pattern = op.skin?.pattern ?? 'plain';
  const backpackKind = !['knight', 'royal', 'keytar', 'surfer', 'host', 'mushroom']
    .includes(kind);

  if (!gown) {
    m.group('legs');
    const soles = [], toes = [], shins = [], knees = [], pouches = [], flaps = [];
    for (const sx of [-1, 1]) {
      soles.push([box(0.22, 0.04, 0.4), sx * 0.19 * W, 0.02, 0.06]);
      toes.push([frustumBox(0.2, 0.14, 0.15, 0.1, 0.11), sx * 0.19 * W, 0.075, 0.2]);
      if (kind !== 'knight' && kind !== 'royal')
        shins.push([frustumBox(0.21 * W, 0.09, 0.17 * W, 0.07, 0.44),
          sx * 0.19 * W, 0.52, 0.15]);
      knees.push([octahedron(0.095), sx * 0.19 * W, 0.86, 0.16, 0, 0, 0, 1, 1.25, 0.55]);
      pouches.push([box(0.16, 0.22, 0.11), sx * 0.35 * W, 0.7, 0.04, 0, 0, sx * 0.08]);
      flaps.push([box(0.17, 0.05, 0.12), sx * 0.35 * W, 0.82, 0.04, 0, 0, sx * 0.08]);
      A(torus(0.155 * W, 0.028, 8, 18), 'trim', sx * 0.19 * W, 0.24, 0,
        Math.PI / 2, 0, 0, 1, 1, 1, 'ankle-ring');
    }
    addBatch(m, 'rubber', 'boot-soles', soles);
    addBatch(m, 'trim', 'toe-caps', toes);
    addBatch(m, 'secondary-dark', 'shin-plates', shins);
    addBatch(m, 'accent', 'knee-pads', knees);
    addBatch(m, 'primary-dark', 'thigh-pouches', pouches);
    addBatch(m, 'trim', 'pouch-flaps', flaps);
  } else {
    m.group('gown');
    for (const [y, r] of [[0.22, 0.47], [0.48, 0.38], [0.74, 0.29]])
      A(torus(r, 0.03, 8, 26), 'trim', 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'skirt-tier');
    A(clothPanel(0.66, 1.05, 16, 12, 0.06), 'cape', 0, 0.56, -0.44, 0.16, 0, 0,
      1, 1, 1, 'gown-train');
    A(torus(0.3, 0.05, 8, 22), 'accent', 0, 1.02, 0, Math.PI / 2, 0, 0, 1, 0.85, 1, 'sash');
    for (const sx of [-1, 1])
      A(sphere(0.17, 14, 10), 'cape', sx * 0.42 * W, 1.58, 0, 0, 0, sx * 0.4,
        1.25, 0.6, 1, 'shoulder-drape');
  }

  m.group('torso');
  for (const sx of [-1, 1]) {
    A(frustumBox(0.3 * W, 0.1, 0.24 * W, 0.07, 0.4), 'primary-dark',
      sx * 0.17 * W, 1.38, 0.35 * W, -0.08, sx * -0.14, sx * 0.1, 1, 1, 1, 'pec-plate');
    A(box(0.07, 0.34, 0.2), 'dark', sx * 0.4 * W, 1.18, 0.08, 0, sx * 0.3, 0,
      1, 1, 1, 'side-vent');
    A(box(0.17, 0.2, 0.1), 'primary-dark', sx * 0.27 * W, 0.92, 0.34 * W,
      0, sx * -0.45, 0, 1, 1, 1, 'belt-pouch');
  }
  A(torus(0.34 * W, 0.05, 10, 24), 'trim', 0, 1.65, 0, Math.PI / 2, 0, 0,
    1, 0.82, 1, 'collar');
  A(box(0.17, 0.11, 0.05), 'trim', 0, 0.94, 0.44 * W, 0, 0, 0, 1, 1, 1, 'belt-buckle');
  A(octahedron(0.045), 'accent', 0, 0.94, 0.48 * W, 0, 0, 0, 1, 1, 0.5, 'buckle-gem');
  const rivets = [];
  for (const sx of [-1, 1]) for (const y of [1.08, 1.32, 1.56])
    rivets.push([octahedron(0.022), sx * 0.25 * W, y, 0.39 * W]);
  addBatch(m, 'trim', 'chest-rivets', rivets);

  m.group('arms');
  const fingers = [];
  for (const sx of [-1, 1]) {
    A(sphere(0.235 * W, 16, 12), 'secondary-dark', sx * 0.48 * W, 1.6, 0,
      0, 0, sx * -0.18, 1, 0.58, 1, 'pauldron-plate');
    A(torus(0.215 * W, 0.03, 8, 20), 'trim', sx * 0.48 * W, 1.52, 0,
      0, Math.PI / 2, 0, 1, 1, 1, 'pauldron-rim');
    A(sphere(0.095, 12, 10), 'trim', sx * 0.52 * W, 1.27, 0.0, 0, 0, 0, 1, 1, 1, 'elbow-pad');
    A(capsule(0.125, 0.3, 16), 'secondary-dark', sx * 0.37 * W, 1.09, 0.29,
      0.95, 0, sx * 0.3, 1, 1, 1, 'forearm-guard');
    A(torus(0.13, 0.024, 8, 18), 'accent', sx * 0.34 * W, 1.05, 0.36,
      0.95, 0, sx * 0.3, 1, 1, 1, 'wrist-band');
    for (let i = -1; i <= 1; i++)
      fingers.push([capsule(0.027, 0.085, 10), sx * 0.3 * W + i * 0.055, 0.98, 0.45,
        1.25, 0, i * 0.12]);
  }
  addBatch(m, 'dark', 'glove-fingers', fingers);

  m.group('head');
  A(cylinder(0.14, 0.16, 0.2, 16), 'dark', 0, 1.6, 0, 0, 0, 0, 1, 1, 1, 'neck');
  A(box(0.36, 0.15, 0.3), 'secondary-dark', 0, 1.63, 0.07, 0.1, 0, 0, 1, 1, 1, 'jaw-guard');
  A(box(0.52, 0.055, 0.07), 'dark', 0, 2.01, 0.26, -0.12, 0, 0, 1, 1, 1, 'brow-bar');
  for (const sx of [-1, 1]) {
    A(cylinder(0.095, 0.095, 0.08, 16), 'trim', sx * 0.33, 1.88, 0, 0, 0, Math.PI / 2,
      1, 1, 1, 'ear-pod');
    A(sphere(0.042, 10, 8), 'accent', sx * 0.38, 1.88, 0, 0, 0, 0, 1, 1, 1, 'ear-light');
  }

  if (backpackKind) {
    m.group('back');
    const vents = [];
    for (let i = 0; i < 3; i++)
      vents.push([box(0.26 * W, 0.035, 0.03), 0, 1.14 + i * 0.14, -0.53]);
    addBatch(m, 'dark', 'pack-vents', vents);
    for (const sx of [-1, 1]) {
      A(capsule(0.075, 0.34, 14), 'metal', sx * 0.3 * W, 1.32, -0.46,
        0, 0, 0, 1, 1, 1, 'pack-canister');
      A(torus(0.078, 0.02, 8, 16), 'accent', sx * 0.3 * W, 1.42, -0.46,
        Math.PI / 2, 0, 0, 1, 1, 1, 'canister-band');
    }
    A(tube([[0.2 * W, 1.5, -0.5], [0.42 * W, 1.32, -0.34], [0.4 * W, 1.08, -0.05],
      [0.3 * W, 0.96, 0.22]], 0.022, 8, 24), 'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'pack-cable');
  }

  if (['royal', 'knight', 'nightmare', 'mono', 'host'].includes(kind) ||
      op.id === 'card-knight-limited') {
    m.group('cape');
    A(clothPanel(0.8 * W, 1.22, 18, 14, 0.055), 'cape', 0, 1.0, -0.58, 0.1, 0, 0,
      1, 1, 1, 'cape');
    const hem = [];
    for (let i = 0; i < 7; i++)
      hem.push([octahedron(0.032), -0.33 * W + i * 0.11 * W, 0.42,
        -0.64 + Math.sin(i * 1.4) * 0.03, 0, 0, 0, 1, 1.5, 0.6]);
    addBatch(m, 'trim', 'cape-hem-gems', hem);
    for (const sx of [-1, 1])
      A(sphere(0.05, 10, 8), 'trim', sx * 0.3 * W, 1.6, 0.3, 0, 0, 0, 1, 1, 1, 'cape-clasp');
  }

  m.group('pattern');
  if (pattern === 'stripes') {
    [1.08, 1.24, 1.56].forEach((y, i) =>
      A(torus(0.415 * W, 0.026, 8, 26), i % 2 ? 'trim' : 'accent', 0, y, 0,
        Math.PI / 2, 0, 0, 1, 0.82, 1, 'torso-stripe'));
  } else if (pattern === 'code' || pattern === 'circuit') {
    const glyphs = [];
    for (let i = 0; i < 14; i++) {
      const sx = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      glyphs.push([box(0.035 + (i % 3) * 0.025, 0.028, 0.025),
        sx * (0.3 + (i % 3) * 0.05) * W, 1.52 - row * 0.11, 0.3 * W, 0, sx * -0.5, 0]);
    }
    addBatch(m, 'accent', 'code-glyphs', glyphs);
  } else if (pattern === 'rivets') {
    const studs = [];
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++)
      studs.push([octahedron(0.028), sx * 0.48 * W + (i - 2) * 0.07,
        1.68 - Math.abs(i - 2) * 0.03, 0.16]);
    addBatch(m, 'trim', 'pauldron-studs', studs);
  } else if (pattern === 'spots') {
    const spots = [];
    for (const [x, y, z] of [[-0.3, 1.45, 0.3], [0.26, 1.2, 0.34], [-0.2, 0.72, 0.18],
      [0.22, 0.5, 0.2], [0.44, 1.58, 0.14], [-0.44, 1.58, 0.14]])
      spots.push([octahedron(0.04), x * W, y, z, 0, 0, 0, 1, 1, 0.45]);
    addBatch(m, 'accent', 'glow-spots', spots);
  } else if (pattern === 'cracks') {
    const cracks = [], glowCracks = [];
    for (let i = 0; i < 7; i++) {
      const x = -0.24 + i * 0.08;
      cracks.push([box(0.025, 0.3 - (i % 3) * 0.06, 0.03), x * W,
        1.34 - (i % 2) * 0.12, 0.38 * W, 0, 0, (i % 2 ? 1 : -1) * 0.5]);
      glowCracks.push([box(0.012, 0.2, 0.02), x * W + 0.03, 1.3, 0.4 * W,
        0, 0, (i % 2 ? -1 : 1) * 0.6]);
    }
    addBatch(m, 'dark', 'shell-cracks', cracks);
    addBatch(m, 'accent', 'glow-cracks', glowCracks);
  } else if (pattern === 'keys') {
    const keys = [];
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++)
      keys.push([box(0.05, 0.16, 0.03), sx * 0.38 * W, 0.62 - i * 0.02,
        0.14 - i * 0.07, 0, sx * 0.4, 0]);
    addBatch(m, 'pale', 'side-keys', keys);
  } else if (pattern === 'sparkle') {
    const stars = [];
    for (const [x, y, z] of [[-0.52, 1.85, 0.2], [0.55, 1.65, 0.1], [-0.48, 1.25, 0.3],
      [0.5, 2.05, -0.1], [0, 2.2, 0.28]])
      stars.push([octahedron(0.045), x, y, z, 0, 0, 0, 0.6, 1.6, 0.6]);
    addBatch(m, 'accent', 'sparkles', stars);
  } else if (pattern === 'card') {
    A(suitGeo('heart', 0.11), 'accent', -0.48 * W, 1.66, 0.18, -0.3, -0.3, 0,
      1, 1, 1, 'pauldron-heart');
    A(suitGeo('diamond', 0.11), 'trim', 0.48 * W, 1.66, 0.18, -0.3, 0.3, 0,
      1, 1, 1, 'pauldron-diamond');
  } else {
    const seams = [];
    for (const sx of [-1, 1])
      seams.push([box(0.025, 0.5, 0.03), sx * 0.28 * W, 1.3, 0.36 * W, 0, sx * -0.35, 0]);
    addBatch(m, 'dark', 'torso-seams', seams);
  }

  if (op.id === 'card-knight-limited') {
    m.group('limited');
    // Back banner pole + mini cloth banner + full suit row on the cape.
    A(cylinder(0.022, 0.028, 1.55, 12), 'trim', -0.34, 1.68, -0.52, 0, 0, 0.06,
      1, 1, 1, 'banner-pole');
    A(octahedron(0.07), 'accent', -0.39, 2.54, -0.52, 0, 0, 0, 1, 1.6, 1, 'banner-finial');
    A(clothPanel(0.44, 0.62, 14, 10, 0.035), 'cape', -0.13, 2.14, -0.54, 0, 0, 0,
      1, 1, 1, 'back-banner');
    A(suitGeo('spade', 0.14), 'accent', -0.13, 2.18, -0.5, 0, 0, 0, 1, 1, 1, 'banner-spade');
    ['spade', 'heart', 'diamond', 'club'].forEach((suit, i) =>
      A(suitGeo(suit, 0.075), i % 2 ? 'trim' : 'accent',
        -0.27 + i * 0.18, 0.78, -0.68, 0.1, Math.PI, 0, 1, 1, 1, `cape-${suit}`));
  }

  m.group('held');
  if (kind === 'singer') {
    A(tube([[0.34, 1.9, 0.4], [0.52, 1.45, 0.5], [0.44, 0.8, 0.42], [0.6, 0.1, 0.55]],
      0.014, 8, 28), 'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'mic-cable');
    const tripod = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      tripod.push([cylinder(0.014, 0.014, 0.42, 8), 0.34 + Math.cos(a) * 0.14, 0.2,
        0.4 + Math.sin(a) * 0.14, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]);
    }
    addBatch(m, 'dark', 'mic-tripod', tripod);
    A(torus(0.16, 0.016, 8, 22), 'trim', 0.34, 1.98, 0.52, 0, 0, 0, 1, 1, 1, 'pop-filter');
  } else {
    const rail = [];
    for (let i = 0; i < 7; i++)
      rail.push([box(0.05, 0.03, 0.045), 0.14, 1.36, 0.24 + i * 0.09]);
    addBatch(m, 'dark', 'weapon-rail', rail);
    A(box(0.08, 0.16, 0.07), 'dark', 0.14, 1.12, 0.42, 0.3, 0, 0, 1, 1, 1, 'weapon-grip');
    A(box(0.08, 0.11, 0.22), 'secondary-dark', 0.14, 1.26, 0.08, 0, 0, 0,
      1, 1, 1, 'weapon-stock');
    A(torus(0.055, 0.016, 8, 18), 'accent', 0.14, 1.3, 1.05, 0, 0, 0, 1, 1, 1, 'muzzle-ring');
    A(box(0.04, 0.07, 0.09), 'dark', 0.14, 1.42, 0.52, 0, 0, 0, 1, 1, 1, 'weapon-sight');
  }
}

function buildOperator(op) {
  const m = new Model(`operator:${op.id}`, {category: 'operator', origin: 'feet', forward: '+Z'});
  const kind = op.skin?.kind ?? 'rookie';
  const bulky = op.skin?.silhouette === 'bulky', slim = op.skin?.silhouette === 'slim';
  const gown = op.skin?.silhouette === 'gown';
  const W = bulky ? 1.22 : slim ? 0.88 : 1;
  m.mat('primary', shadeHex(op.c1, 1.22), {metallic: 0.25, roughness: 0.52, clearcoat: 0.35,
    clearcoatRoughness: 0.35, sheen: op.accent, sheenRoughness: 0.7});
  m.mat('primary-dark', shadeHex(op.c1, 0.55), {metallic: 0.3, roughness: 0.58});
  m.mat('secondary', shadeHex(op.c2, 1.35), {metallic: 0.3, roughness: 0.55, clearcoat: 0.25});
  m.mat('secondary-dark', shadeHex(op.c2, 0.6), {metallic: 0.35, roughness: 0.6});
  m.mat('dark', '#1a1030', {metallic: 0.4, roughness: 0.5});
  m.mat('rubber', '#100c1c', {metallic: 0.05, roughness: 0.92});
  m.mat('metal', '#9aa3b8', {metallic: 0.92, roughness: 0.3});
  m.mat('trim', op.skin?.trim ?? op.accent, {metallic: 0.85, roughness: 0.28,
    clearcoat: 0.5, clearcoatRoughness: 0.2});
  m.mat('accent', op.accent, {emissive: op.accent, emissiveIntensity: 1.6,
    metallic: 0.2, roughness: 0.35, clearcoat: 0.6});
  m.mat('pale', '#e8e4ff', {metallic: 0.1, roughness: 0.42, clearcoat: 0.4});
  m.mat('cape', shadeHex(op.c1, 0.72), {metallic: 0.05, roughness: 0.85,
    sheen: op.accent, sheenRoughness: 0.55, doubleSided: true});
  const A = (...a) => m.add(...a);

  m.group('legs');
  if (gown) {
    A(cylinder(0.16, 0.52, 1.15, 20), 'primary', 0, 0.58, 0, 0, 0, 0, 1, 1, 1, 'gown');
    A(torus(0.5, 0.035, 8, 24), 'accent', 0, 0.06, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'gown-hem');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      A(octahedron(0.045), 'accent', Math.cos(a) * 0.44, 0.35, Math.sin(a) * 0.44,
        0, 0, 0, 1, 1, 1, 'gown-sparkle');
    }
  } else for (const sx of [-1, 1]) {
    A(capsule(0.14 * W, 0.52), 'secondary', sx * 0.19 * W, 0.48, 0, 0, 0, 0, 1, 1, 1, 'leg');
    A(capsule(0.105, 0.2, 14), 'dark', sx * 0.19 * W, 0.09, 0.07, Math.PI / 2, 0, 0, 1, 1, 0.78, 'boot');
    A(torus(0.155 * W, 0.04, 8, 20), 'accent', sx * 0.19 * W, 0.86, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'knee-band');
    if (kind === 'knight' || kind === 'royal')
      A(sphere(0.5, 12, 9), 'trim', sx * 0.19 * W, 0.52, 0.1, 0, 0, 0, 0.28, 0.46, 0.2, 'greave');
  }
  m.group('torso');
  A(capsule(0.4 * W, 0.62, 16), 'primary', 0, 1.22, 0, 0, 0, 0, 1, 1, 0.82, 'torso');
  A(cylinder(0.41 * W, 0.44 * W, 0.16, 16), 'dark', 0, 0.94, 0, 0, 0, 0, 1, 1, 1, 'belt');
  A(sphere(0.5, 16, 12), 'secondary', 0, 1.32, 0.22 * W, 0, 0, 0, 0.62 * W, 0.68, 0.34, 'chest-plate');
  const chest = op.skin?.chest ?? '✕', cz = 0.4 * W;
  if (chest === '✕' || chest === 'crack')
    for (const r of [Math.PI / 4, -Math.PI / 4])
      A(box(0.5, 0.085, 0.04), 'accent', 0, 1.36, cz, 0, 0, r, 1, 1, 1, 'chest-mark');
  else if (chest === 'gear') {
    A(gearGeo(0.24, 9, 0.055), 'trim', 0, 1.36, cz, 0, 0, 0, 1, 1, 1, 'chest-gear');
    A(cylinder(0.09, 0.09, 0.07, 18), 'dark', 0, 1.36, cz, Math.PI / 2, 0, 0,
      1, 1, 1, 'chest-gear-hub');
    A(octahedron(0.07), 'accent', 0, 1.36, cz + 0.05, 0, 0, 0, 1, 1, 1, 'chest-core');
  } else if (['spade', 'star', 'leaf'].includes(chest)) {
    if (chest === 'leaf') {
      A(octahedron(0.19), 'accent', 0, 1.38, cz, 0, 0, 0.5, 0.7, 1.3, 0.3, 'chest-mark');
      A(tube([[0, 1.12, cz], [0.05, 1.28, cz + 0.02], [0.02, 1.46, cz + 0.03]],
        0.018, 8, 16), 'trim', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'chest-stem');
    } else {
      A(suitGeo(chest, 0.19), 'accent', 0, 1.38, cz, 0, 0, 0, 1, 1, 1, 'chest-mark');
    }
  } else if (chest === 'keys')
    for (let i = 0; i < 5; i++)
      A(box(0.075, 0.3, 0.04), i % 2 ? 'dark' : 'pale', -0.18 + i * 0.09, 1.34, cz,
        0, 0, 0, 1, 1, 1, 'chest-key');
  else if (chest === 'wave' || chest === 'circuit')
    for (let i = 0; i < 3; i++)
      A(torus(0.16 - i * 0.035, 0.028, 6, 18, Math.PI), 'accent', 0, 1.24 + i * 0.13, cz,
        0, 0, 0, 1, 1, 1, 'chest-wave');
  else if (chest === 'bowtie') {
    for (const sx of [-1, 1])
      A(cone(0.09, 0.18, 4), 'accent', sx * 0.1, 1.52, cz, 0, 0, sx * Math.PI / 2,
        1, 1, 1, 'bowtie');
    A(sphere(0.05, 10, 10), 'trim', 0, 1.52, cz + 0.02, 0, 0, 0, 1, 1, 1, 'bowtie-knot');
  }
  m.group('arms');
  for (const sx of [-1, 1]) {
    A(sphere(0.21 * W, 14, 12), bulky ? 'trim' : 'secondary', sx * 0.48 * W, 1.52, 0,
      0, 0, 0, 1, 1, 1, 'shoulder');
    if (bulky) A(torus(0.2 * W, 0.045, 8, 16), 'accent', sx * 0.48 * W, 1.52, 0,
      0, Math.PI / 2, 0, 1, 1, 1, 'shoulder-ring');
    A(capsule(0.11, 0.42), 'primary', sx * 0.44 * W, 1.18, 0.14, 0.9, 0, sx * 0.35,
      1, 1, 1, 'arm');
    A(sphere(0.1, 10, 10), 'dark', sx * 0.3 * W, 1.02, 0.38, 0, 0, 0, 1, 1, 1, 'glove');
  }
  m.group('held');
  if (kind === 'singer') {
    A(cylinder(0.025, 0.025, 1.5, 8), 'dark', 0.34, 1.15, 0.4, 0, 0, 0, 1, 1, 1, 'mic-stand');
    A(sphere(0.11, 14, 12), 'accent', 0.34, 1.98, 0.4, 0, 0, 0, 1, 1, 1, 'mic');
    A(torus(0.13, 0.02, 8, 18), 'trim', 0.34, 1.98, 0.4, 0, 0, 0, 1, 1, 1, 'mic-ring');
  } else {
    A(capsule(0.075, 0.58, 14), 'dark', 0.14, 1.28, 0.52, Math.PI / 2, 0, 0, 0.85, 1, 1.15, 'held-weapon');
    A(box(0.1, 0.05, 0.2), 'accent', 0.14, 1.38, 0.44, 0, 0, 0, 1, 1, 1, 'weapon-cell');
    A(cylinder(0.03, 0.03, 0.24, 8), 'trim', 0.14, 1.3, 0.95, Math.PI / 2, 0, 0,
      1, 1, 1, 'weapon-barrel');
  }
  m.group('head');
  A(sphere(0.32, 20, 18), 'secondary', 0, 1.86, 0, 0, 0, 0, 1, 1, 1, 'head');
  if (['beanie', 'monolith', 'royal', 'nightmare'].includes(kind) || chest === '✕')
    for (const sx of [-1, 1]) for (const r of [Math.PI / 4, -Math.PI / 4])
      A(box(0.15, 0.035, 0.03), 'accent', sx * 0.13, 1.9, 0.29, 0, 0, r, 1, 1, 1, 'x-eye');
  else A(capsule(0.07, 0.3, 12), 'accent', 0, 1.9, kind === 'knight' ? 0.4 : 0.26,
      0, 0, Math.PI / 2, 1, 1, 0.72, 'visor');

  m.group('headgear');
  switch (kind) {
    case 'xfactor': // stock fallback: backwards pink cap + X crest
      A(sphere(0.35, 20, 12, Math.PI * 0.55), 'dark', 0, 1.94, 0, 0, 0, 0, 1, 1, 1, 'stock-cap');
      A(box(0.4, 0.05, 0.3), 'accent', 0, 2.04, -0.36, 0, 0, 0, 1, 1, 1, 'cap-brim-back');
      A(torus(0.345, 0.032, 8, 22), 'accent', 0, 2.0, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'cap-band');
      for (const r of [Math.PI / 4, -Math.PI / 4])
        A(box(0.22, 0.045, 0.03), 'accent', 0, 2.2, 0.3, 0, 0, r, 1, 1, 1, 'x-crest');
      break;
    case 'beanie':
      A(sphere(0.35, 20, 12, Math.PI * 0.55), 'dark', 0, 1.92, 0, 0, 0, 0, 1, 1, 1, 'beanie');
      for (let i = 0; i < 3; i++)
        A(torus(0.345 - i * 0.035, 0.032, 8, 22), i % 2 ? 'dark' : 'accent',
          0, 2.02 + i * 0.09, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'beanie-stripe');
      A(sphere(0.09, 12, 10), 'accent', 0, 2.32, 0, 0, 0, 0, 1, 1, 1, 'pom');
      break;
    case 'hood':
      A(cone(0.44, 0.85, 16), 'primary', 0, 2.05, -0.06, -0.18, 0, 0, 1, 1, 1, 'hood');
      A(box(0.34, 0.2, 0.08), 'dark', 0, 1.72, 0.27, 0, 0, 0, 1, 1, 1, 'mask');
      for (const sx of [-1, 1])
        A(cone(0.09, 0.55, 4), 'accent', sx * 0.34, 1.62, -0.34, 0.7, 0, sx * 0.5,
          1, 1, 1, 'echo-fin');
      break;
    case 'knight':
      A(cylinder(0.35, 0.38, 0.42, 16), 'trim', 0, 2.02, 0, 0, 0, 0, 1, 1, 1, 'helm');
      A(box(0.08, 0.34, 0.55), 'accent', 0, 2.36, -0.05, -0.2, 0, 0, 1, 1, 1, 'plume');
      A(cylinder(0.42, 0.42, 0.07, 20), 'trim', 0, 1.34, -0.46, Math.PI / 2, 0, 0,
        1, 1.15, 1, 'gear-shield');
      A(gearGeo(0.26, 10, 0.05), 'accent', 0, 1.34, -0.54, 0, Math.PI, 0, 1, 1, 1, 'shield-gear');
      break;
    case 'mushroom': {
      m.mat('cap', '#2c8a5e', {metallic: 0.05, roughness: 0.7});
      m.mat('satchel', '#8a6a3f', {metallic: 0.05, roughness: 0.8});
      A(sphere(0.52, 20, 12, Math.PI * 0.5), 'cap', 0, 1.98, 0, 0, 0, 0, 1, 1, 1, 'cap-hood');
      for (const a of [0.2, 0.85, 1.7, 2.6, 3.6, 4.8, 5.6])
        A(sphere(0.07, 10, 8), 'accent', Math.cos(a) * 0.36, 2.28, Math.sin(a) * 0.36,
          0, 0, 0, 1, 1, 1, 'cap-spot');
      A(box(0.36, 0.3, 0.16), 'satchel', 0.3, 1.05, -0.38, 0, 0, 0.2, 1, 1, 1, 'satchel');
      break;
    }
    case 'monolith':
      A(capsule(0.27, 0.34, 18), 'dark', 0, 2.08, -0.03, 0, 0, 0, 1, 1, 0.78, 'slab-helm');
      A(box(0.56, 0.08, 0.46), 'accent', 0, 2.42, -0.03, 0, 0, 0, 1, 1, 1, 'helm-crown');
      A(octahedron(0.16), 'accent', 0.42, 2.15, -0.2, 0, 0, 0, 1, 1.9, 1, 'float-shard');
      break;
    case 'keytar':
      A(sphere(0.5, 12, 9), 'accent', 0, 2.26, -0.04, -0.25, 0, 0, 0.14, 0.52, 0.58, 'mohawk');
      A(box(0.62, 0.34, 0.1), 'primary', 0.05, 1.3, -0.46, 0, 0, 0.65, 1, 1, 1, 'back-keytar');
      for (let i = 0; i < 6; i++)
        A(box(0.07, 0.2, 0.04), i % 2 ? 'dark' : 'pale',
          -0.16 + i * 0.085, 1.42 - i * 0.055, -0.53, 0, 0, 0.65, 1, 1, 1, 'keytar-key');
      A(box(0.09, 0.55, 0.08), 'secondary', 0.42, 1.62, -0.46, 0, 0, 0.65, 1, 1, 1, 'keytar-neck');
      break;
    case 'nightmare':
      for (const sx of [-1, 1])
        A(cone(0.09, 0.55, 8), 'dark', sx * 0.3, 2.28, 0, 0, 0, sx * -0.55, 1, 1, 1, 'horn');
      for (let i = 0; i < 3; i++)
        A(cone(0.13, 0.6 - i * 0.12, 4), 'primary', 0, 1.62 - i * 0.28, -0.44, 0.55, 0, 0,
          1, 1, 1, 'shell-fin');
      break;
    case 'royal':
      A(cylinder(0.36, 0.34, 0.3, 8), 'trim', 0, 2.12, 0, 0, 0, 0, 1, 1, 1, 'crown-helm');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        A(cone(0.06, 0.2, 4), 'accent', Math.cos(a) * 0.3, 2.36, Math.sin(a) * 0.3,
          0, 0, 0, 1, 1, 1, 'crown-point');
      }
      A(box(0.62, 0.88, 0.06), 'pale', 0, 1.32, -0.46, 0, 0, 0, 1, 1, 1, 'card-shield');
      A(suitGeo('spade', 0.2), 'accent', 0, 1.42, -0.53, 0, Math.PI, 0, 1, 1, 1, 'shield-spade');
      break;
    case 'singer':
      A(torus(0.33, 0.035, 8, 22), 'trim', 0, 2.08, 0, Math.PI / 2 - 0.25, 0, 0,
        1, 1, 1, 'circlet');
      A(octahedron(0.11), 'accent', 0, 2.24, 0.24, 0, 0, 0, 1, 1.5, 0.4, 'circlet-star');
      break;
    case 'surfer':
      A(cone(0.42, 0.7, 16), 'primary', 0, 2.02, -0.05, -0.15, 0, 0, 1, 1, 1, 'storm-hood');
      A(capsule(0.24, 0.85, 12), 'primary', 0, 1.42, -0.48, 0, 0, 0.35, 1, 1, 0.28, 'dream-board');
      A(box(0.07, 1.05, 0.04), 'accent', 0, 1.42, -0.56, 0, 0, 0.35, 1, 1, 1, 'board-stripe');
      break;
    case 'host':
      A(cylinder(0.42, 0.42, 0.05, 20), 'dark', 0, 2.12, 0, 0, 0, 0, 1, 1, 1, 'hat-brim');
      A(cylinder(0.27, 0.29, 0.42, 20), 'dark', 0, 2.34, 0, 0, 0, 0, 1, 1, 1, 'top-hat');
      A(cylinder(0.3, 0.3, 0.1, 20), 'accent', 0, 2.18, 0, 0, 0, 0, 1, 1, 1, 'hat-band');
      A(box(0.3, 0.4, 0.2), 'dark', 0, 1.3, -0.44, 0, 0, 0, 1, 1, 1, 'lantern-pack');
      A(sphere(0.13, 12, 10), 'accent', 0, 1.3, -0.56, 0, 0, 0, 1, 1, 1, 'lantern');
      break;
    default: // rookie cap
      A(sphere(0.35, 20, 12, Math.PI * 0.5), 'primary', 0, 1.94, 0, 0, 0, 0, 1, 1, 1, 'cap');
      A(box(0.4, 0.05, 0.3), 'accent', 0, 2.02, 0.36, 0, 0, 0, 1, 1, 1, 'cap-brim');
  }
  m.group('back');
  if (!['knight', 'royal', 'keytar', 'surfer', 'host', 'mushroom'].includes(kind)) {
    A(capsule(0.24 * W, 0.34, 16), 'dark', 0, 1.3, -0.44, 0, 0, 0, 1, 1, 0.55, 'backpack');
    A(box(0.3 * W, 0.4, 0.05), 'accent', 0, 1.3, -0.53, 0, 0, 0, 1, 1, 1, 'backpack-cell');
  }
  A(cylinder(0.016, 0.016, 0.42, 6), 'dark', 0.3 * W, 2.12, -0.08, 0, 0, -0.3,
    1, 1, 1, 'antenna');
  A(sphere(0.05, 10, 10), 'accent', 0.37 * W, 2.32, -0.08, 0, 0, 0, 1, 1, 1, 'antenna-tip');
  addOperatorDetail(m, op, W, kind, gown);
  return m;
}

/* ------------------------------------------------------------------ */
/* Weapons — origin at grip, muzzle -Z, +Y up. Palette/finish extras   */
/* come from content design (base) or store look palette.              */
/* ------------------------------------------------------------------ */

/** Weapon detail layer: rails, vents, screws, cables, controls and
 *  per-weapon furniture. Batches keep node count flat. Grip origin and
 *  muzzle -Z are untouched. */
function addWeaponDetail(m, weapon, finish) {
  const A = (...a) => m.add(...a);
  const id = weapon.id;
  const sideX = id === 'scattergun' ? 0.085 : id === 'keytar-blaster' ? 0.16 : 0.06;
  m.group('detail');

  if (id !== 'keytar-blaster') {
    const panels = [], lines = [], screws = [], vents = [];
    for (const sx of [-1, 1]) {
      panels.push([frustumBox(0.016, 0.36, 0.016, 0.3, 0.1), sx * sideX, 0.02, -0.1]);
      for (let i = 0; i < 3; i++)
        lines.push([box(0.01, 0.012, 0.3), sx * (sideX + 0.008), 0.055 - i * 0.035, -0.1]);
      for (const [y, z] of [[0.06, 0.04], [0.06, -0.24], [-0.02, 0.04], [-0.02, -0.24]])
        screws.push([octahedron(0.014), sx * (sideX + 0.01), y, z]);
      for (let i = 0; i < 4; i++)
        vents.push([box(0.01, 0.05, 0.018), sx * (sideX + 0.006), 0.03, -0.3 - i * 0.045]);
    }
    addBatch(m, 'body-dark', 'receiver-panels', panels);
    addBatch(m, 'dark', 'panel-lines', lines);
    addBatch(m, 'trim', 'panel-screws', screws);
    addBatch(m, 'dark', 'receiver-vents', vents);
    const rail = [];
    const railZ = id === 'monolith-lance' ? -0.05 : -0.16;
    for (let i = 0; i < 8; i++)
      rail.push([box(0.045, 0.022, 0.03), 0, 0.115, railZ - i * 0.05]);
    addBatch(m, 'dark', 'top-rail', rail);
    A(box(0.012, 0.045, 0.09), 'dark', sideX + 0.004, 0.045, 0.02, 0, 0, 0,
      1, 1, 1, 'ejection-port');
    A(sphere(0.016, 10, 8), 'glow', sideX + 0.012, 0.045, 0.02, 0, 0, 0, 1, 1, 1, 'port-light');
    A(tube([[sideX, -0.02, 0.12], [sideX + 0.03, -0.08, -0.08],
      [sideX, -0.03, -0.34]], 0.011, 8, 22), 'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'side-cable');
  }

  m.group('controls');
  const gripRibs = [];
  for (let i = 0; i < 4; i++)
    gripRibs.push([box(0.078, 0.014, 0.098), 0, -0.07 - i * 0.045, 0.035 + i * 0.012,
      0.25, 0, 0]);
  addBatch(m, 'rubber', 'grip-ribs', gripRibs);
  A(torus(0.05, 0.011, 8, 18, Math.PI), 'dark', 0, -0.045, -0.055, 0, Math.PI / 2,
    Math.PI, 1, 1, 1, 'trigger-guard');
  A(cylinder(0.013, 0.013, 0.07, 10), 'metal', sideX + 0.02, 0.0, 0.1, 0, 0, Math.PI / 2,
    1, 1, 1, 'charging-handle');
  A(sphere(0.024, 10, 8), 'trim', sideX + 0.055, 0.0, 0.1, 0, 0, 0, 1, 1, 1, 'charging-knob');
  for (const z of [0.22, -0.4])
    A(torus(0.028, 0.008, 6, 14), 'trim', 0, -0.09, z, 0, 0, 0, 1, 1, 1, 'sling-mount');

  m.group('furniture');
  if (id === 'pulse-rifle') {
    A(lathe([[0.052, -0.16], [0.06, -0.1], [0.055, 0.05], [0.062, 0.14], [0.045, 0.17]], 24),
      'body-dark', 0, 0.05, -0.46, Math.PI / 2, 0, 0, 1, 1, 1, 'handguard');
    const holes = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      holes.push([octahedron(0.016), Math.cos(a) * 0.058, 0.05 + Math.sin(a) * 0.058, -0.5]);
    }
    addBatch(m, 'dark', 'handguard-vents', holes);
    A(cylinder(0.045, 0.05, 0.1, 18), 'dark', 0, 0.05, -0.72, Math.PI / 2, 0, 0,
      1, 1, 1, 'muzzle-brake');
    const slots = [];
    for (let i = 0; i < 3; i++)
      slots.push([box(0.1, 0.02, 0.018), 0, 0.05, -0.7 - i * 0.03]);
    addBatch(m, 'glow', 'brake-slots', slots);
    A(box(0.05, 0.13, 0.06), 'dark', 0, -0.13, -0.44, 0.2, 0, 0, 1, 1, 1, 'foregrip');
    const magRibs = [];
    for (let i = 0; i < 3; i++)
      magRibs.push([box(0.058, 0.016, 0.08), 0, -0.1 - i * 0.05, -0.285 - i * 0.008, 0.15, 0, 0]);
    addBatch(m, 'body-dark', 'magazine-ribs', magRibs);
    A(box(0.075, 0.13, 0.03), 'rubber', 0, 0.0, 0.37, 0, 0, 0, 1, 1, 1, 'butt-pad');
  } else if (id === 'scattergun') {
    const pumpRibs = [];
    for (let i = 0; i < 5; i++)
      pumpRibs.push([box(0.16, 0.1, 0.02), 0, -0.05, -0.35 - i * 0.04]);
    addBatch(m, 'body-dark', 'pump-ribs', pumpRibs);
    const shieldHoles = [];
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1])
      shieldHoles.push([octahedron(0.015), sx * 0.085, 0.08, -0.34 - i * 0.07]);
    addBatch(m, 'dark', 'heat-shield-holes', shieldHoles);
    A(sphere(0.02, 10, 8), 'glow', 0, 0.13, -0.66, 0, 0, 0, 1, 1, 1, 'bead-sight');
    A(box(0.09, 0.15, 0.03), 'rubber', 0, -0.02, 0.4, -0.08, 0, 0, 1, 1, 1, 'butt-pad');
    for (const sx of [-1, 1])
      A(cylinder(0.055, 0.06, 0.09, 18), 'dark', sx * 0.055, 0.05, -0.71,
        Math.PI / 2, 0, 0, 1, 1, 1, 'choke');
  } else if (id === 'keytar-blaster') {
    for (const r of [0.07, 0.05, 0.032])
      A(torus(r, 0.009, 6, 24), 'trim', 0.13, 0.175, -0.78, -0.18, 0, 0,
        1, 1, 1, 'speaker-grille');
    const knobs = [], leds = [], frets = [];
    for (let i = 0; i < 4; i++) {
      knobs.push([cylinder(0.024, 0.028, 0.03, 14), -0.1 + i * 0.07, 0.07, 0.22]);
      leds.push([sphere(0.014, 8, 8), -0.12 + i * 0.08, 0.055, -0.3]);
    }
    for (let i = 0; i < 7; i++)
      frets.push([box(0.1, 0.012, 0.014), 0.1, 0.135 - i * 0.008, -0.3 - i * 0.055, -0.18, 0, 0.1]);
    addBatch(m, 'trim', 'control-knobs', knobs);
    addBatch(m, 'glow', 'stage-leds', leds);
    addBatch(m, 'trim', 'neck-frets', frets);
    A(torus(0.045, 0.014, 8, 20), 'glow', -0.17, 0.02, 0.12, 0, Math.PI / 2, 0,
      1, 1, 1, 'pitch-wheel');
    A(tube([[-0.14, 0.05, 0.24], [-0.24, -0.16, 0.05], [-0.18, -0.2, -0.3],
      [-0.1, -0.02, -0.44]], 0.013, 8, 30), 'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'strap');
  } else if (id === 'monolith-lance') {
    const coil = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, a = t * Math.PI * 8;
      coil.push([Math.cos(a) * 0.045, 0.04 + Math.sin(a) * 0.045, -0.48 - t * 0.44]);
    }
    A(tube(coil, 0.009, 6, 72), 'glow', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'resonance-coil');
    for (const sx of [-1, 1]) {
      A(octahedron(0.035), 'glow', sx * 0.085, 0.04, -1.3, 0, 0, 0, 0.7, 0.7, 1.8, 'prong-tip');
      A(cylinder(0.011, 0.013, 0.34, 10), 'dark', sx * 0.09, -0.16, -0.58,
        0.25, 0, sx * 0.45, 1, 1, 1, 'bipod-leg');
      A(sphere(0.02, 10, 8), 'trim', sx * 0.165, -0.31, -0.62, 0, 0, 0, 1, 1, 1, 'bipod-foot');
    }
    A(box(0.07, 0.05, 0.24), 'rubber', 0, 0.1, 0.34, 0, 0, 0, 1, 1, 1, 'cheek-rest');
    A(box(0.08, 0.14, 0.03), 'rubber', 0, 0.0, 0.52, 0, 0, 0, 1, 1, 1, 'butt-pad');
    A(cylinder(0.012, 0.012, 0.09, 10), 'metal', 0.07, 0.06, 0.08, 0.5, 0, -0.9,
      1, 1, 1, 'bolt-handle');
  }

  // Finish dressing mirrored / extended so looks read from both sides.
  m.group('finish');
  if (finish === 'neon') {
    for (const r of [Math.PI / 4, -Math.PI / 4])
      A(box(0.015, 0.16, 0.035), 'glow', -sideX, 0.02, -0.12, r, 0, 0, 1, 1, 1, 'x-engraving');
  } else if (finish === 'royal-card') {
    A(suitGeo('spade', 0.07), 'glow', -sideX, 0.02, -0.1, 0, -Math.PI / 2, 0,
      1, 1, 1, 'spade-inlay');
    A(suitGeo('heart', 0.055), 'trim', sideX, 0.02, 0.06, 0, Math.PI / 2, 0,
      1, 1, 1, 'heart-inlay');
  } else if (finish === 'mosswood') {
    m.mat('vine', '#3fae6a', {metallic: 0.05, roughness: 0.85});
    A(tube([[0.07, 0.08, 0.18], [0.1, -0.02, -0.1], [0.06, 0.1, -0.38],
      [0.09, 0.02, -0.62]], 0.012, 8, 30), 'vine', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'vine');
  } else if (finish === 'voidglass') {
    const shards = [];
    for (let i = 0; i < 5; i++)
      shards.push([octahedron(0.03), (i % 2 ? 1 : -1) * 0.07, 0.14 + (i % 3) * 0.04,
        -0.35 + i * 0.14, 0, i, 0, 0.7, 1.7, 0.7]);
    addBatch(m, 'glow', 'floating-shards', shards);
  }
}

function buildWeapon(weapon, palette, finish = 'standard', lookId = null) {
  const m = new Model(lookId ? `weapon-look:${lookId}` : `weapon:${weapon.id}`,
    {category: lookId ? 'weaponLook' : 'weapon', origin: 'grip', forward: '-Z'});
  const glass = finish === 'voidglass' || finish === 'storm-glass';
  m.mat('body', shadeHex(palette.body, 1.15), {metallic: glass ? 0.1 : 0.55, roughness: glass ? 0.15 : 0.42,
    alpha: glass ? 0.55 : 1, clearcoat: glass ? 1 : 0.55, clearcoatRoughness: 0.18});
  m.mat('body-dark', shadeHex(palette.body, 0.55), {metallic: 0.6, roughness: 0.5});
  m.mat('trim', palette.trim, {metallic: 0.92, roughness: 0.24, clearcoat: 0.5});
  m.mat('glow', palette.glow, {emissive: palette.glow, emissiveIntensity: 2.1,
    metallic: 0.15, roughness: 0.35, clearcoat: 0.6});
  m.mat('dark', '#171226', {metallic: 0.55, roughness: 0.48});
  m.mat('rubber', '#100c1c', {metallic: 0.05, roughness: 0.92});
  m.mat('metal', '#9aa3b8', {metallic: 0.92, roughness: 0.3});
  m.mat('pale', '#f5f0ff', {metallic: 0.1, roughness: 0.4, clearcoat: 0.4});
  const A = (...a) => m.add(...a);
  const grip = (x = 0, z = 0.02) => {
    A(capsule(0.042, 0.13, 12), 'dark', x, -0.13, z, 0.25, 0, 0, 0.9, 1, 1.15, 'grip');
    A(box(0.03, 0.1, 0.03), 'trim', x, -0.05, z - 0.07, 0, 0, 0, 1, 1, 1, 'trigger');
  };
  const gear = (x, y, z, r = 0.07) => {
    A(gearGeo(r * 1.3, 9, 0.032), 'trim', x, y, z, 0, Math.PI / 2, 0, 1, 1, 1, 'gear-charm');
    A(cylinder(r * 0.34, r * 0.34, 0.05, 14), 'dark', x, y, z, 0, 0, Math.PI / 2,
      1, 1, 1, 'gear-hub');
    A(octahedron(r * 0.3), 'glow', x + Math.sign(x || 1) * 0.03, y, z, 0, 0, 0,
      0.5, 1, 1, 'gear-gem');
  };

  m.group('body');
  switch (weapon.id) {
    case 'pulse-rifle':
      A(capsule(0.082, 0.4, 16), 'body', 0, 0.02, -0.12, Math.PI / 2, 0, 0, 0.78, 1, 1.05, 'receiver');
      A(box(0.09, 0.13, 0.24), 'body', 0, 0, 0.24, 0, 0, 0, 1, 1, 1, 'stock');
      A(cylinder(0.032, 0.032, 0.34, 12), 'trim', 0, 0.05, -0.52, Math.PI / 2, 0, 0,
        1, 1, 1, 'barrel');
      A(torus(0.075, 0.02, 8, 20), 'glow', 0, 0.05, -0.68, 0, 0, 0, 1, 1, 1, 'muzzle-ring');
      A(box(0.06, 0.09, 0.2), 'glow', 0, -0.04, -0.18, 0, 0, 0, 1, 1, 1, 'power-cell');
      A(box(0.05, 0.16, 0.07), 'dark', 0, -0.14, -0.28, 0.15, 0, 0, 1, 1, 1, 'magazine');
      A(box(0.04, 0.07, 0.1), 'dark', 0, 0.14, -0.2, 0, 0, 0, 1, 1, 1, 'sight');
      A(sphere(0.025, 10, 8), 'glow', 0, 0.17, -0.24, 0, 0, 0, 1, 1, 1, 'sight-dot');
      grip(); gear(0.075, 0.02, -0.05);
      break;
    case 'scattergun':
      A(capsule(0.09, 0.34, 16), 'body', 0, 0.02, -0.08, Math.PI / 2, 0, 0, 1, 0.92, 1.05, 'receiver');
      A(box(0.11, 0.14, 0.26), 'body', 0, -0.01, 0.26, -0.08, 0, 0, 1, 1, 1, 'stock');
      for (const sx of [-1, 1]) {
        A(cylinder(0.045, 0.045, 0.42, 14), 'trim', sx * 0.055, 0.05, -0.48,
          Math.PI / 2, 0, 0, 1, 1, 1, 'twin-barrel');
        A(torus(0.05, 0.014, 8, 18), 'glow', sx * 0.055, 0.05, -0.69, 0, 0, 0,
          1, 1, 1, 'muzzle-ring');
      }
      A(box(0.15, 0.09, 0.2), 'dark', 0, -0.05, -0.42, 0, 0, 0, 1, 1, 1, 'pump');
      for (let i = 0; i < 3; i++)
        A(cylinder(0.026, 0.026, 0.09, 10), 'glow', 0.09, -0.06 - i * 0.0, -0.02 + i * 0.09,
          0, 0, 0, 1, 1, 1, 'shell');
      grip(0, 0.08);
      break;
    case 'keytar-blaster':
      A(box(0.3, 0.09, 0.62), 'body', 0, 0, -0.05, 0, 0, 0.1, 1, 1, 1, 'keytar-body');
      A(box(0.09, 0.06, 0.5), 'dark', 0.1, 0.1, -0.48, -0.18, 0, 0.1, 1, 1, 1, 'neck');
      for (let i = 0; i < 9; i++)
        A(box(0.2, 0.025, 0.045), i % 2 ? 'dark' : 'pale', -0.01, 0.06, 0.18 - i * 0.055,
          0, 0, 0.1, 1, 1, 1, 'key');
      A(cylinder(0.11, 0.05, 0.12, 18), 'trim', 0.13, 0.16, -0.72, Math.PI / 2 - 0.18, 0, 0,
        1, 1, 1, 'speaker-muzzle');
      A(sphere(0.045, 12, 10), 'glow', 0.13, 0.18, -0.77, 0, 0, 0, 1, 1, 1, 'speaker-core');
      A(box(0.05, 0.05, 0.3), 'glow', -0.14, 0.03, -0.05, 0, 0, 0.1, 1, 1, 1, 'resonance-strip');
      grip(-0.05, 0.16);
      break;
    case 'monolith-lance':
      A(capsule(0.07, 0.58, 16), 'body', 0, 0.02, -0.1, Math.PI / 2, 0, 0, 0.78, 1, 1.02, 'receiver');
      A(box(0.08, 0.12, 0.3), 'body', 0, 0, 0.36, 0, 0, 0, 1, 1, 1, 'stock');
      A(cylinder(0.026, 0.034, 0.62, 12), 'trim', 0, 0.04, -0.72, Math.PI / 2, 0, 0,
        1, 1, 1, 'shaft');
      for (const sx of [-1, 1])
        A(cone(0.03, 0.34, 8), 'trim', sx * 0.07, 0.04, -1.12, -Math.PI / 2, 0, sx * 0.06,
          1, 1, 1, 'prong');
      A(octahedron(0.09), 'glow', 0, 0.04, -1.02, 0, 0, 0, 0.8, 1.5, 0.8, 'lance-shard');
      for (let i = 0; i < 3; i++)
        A(torus(0.06 - i * 0.008, 0.013, 8, 18), 'glow', 0, 0.04, -0.52 - i * 0.16,
          0, 0, 0, 1, 1, 1, 'resonance-ring');
      A(box(0.04, 0.09, 0.16), 'dark', 0, 0.15, -0.18, 0, 0, 0, 1, 1, 1, 'scope');
      A(cylinder(0.03, 0.03, 0.05, 12), 'glow', 0, 0.15, -0.27, Math.PI / 2, 0, 0,
        1, 1, 1, 'scope-lens');
      grip(0, 0.1);
      break;
    case 'glitch-smg':
      A(capsule(0.075, 0.3, 14), 'body', 0, 0.02, -0.08, Math.PI / 2, 0, 0, 0.8, 1, 1, 'receiver');
      A(cylinder(0.042, 0.042, 0.3, 14), 'dark', 0, 0.05, -0.5, Math.PI / 2, 0, 0, 1, 1, 1, 'suppressor');
      A(torus(0.045, 0.012, 8, 18), 'glow', 0, 0.05, -0.64, 0, 0, 0, 1, 1, 1, 'muzzle-ring');
      A(box(0.05, 0.26, 0.07), 'dark', 0, -0.18, -0.22, 0.12, 0, 0, 1, 1, 1, 'long-magazine');
      A(box(0.06, 0.08, 0.16), 'glow', 0, -0.03, -0.12, 0, 0, 0, 1, 1, 1, 'power-cell');
      A(box(0.07, 0.1, 0.18), 'body', 0, 0, 0.2, 0, 0, 0, 1, 1, 1, 'stock');
      grip(0, 0.06); gear(0.07, 0.02, -0.02, 0.055);
      break;
    case 'echo-burst-rifle':
      A(capsule(0.078, 0.44, 16), 'body', 0, 0.02, -0.12, Math.PI / 2, 0, 0, 0.78, 1, 1.02, 'receiver');
      A(box(0.085, 0.12, 0.26), 'body', 0, 0, 0.27, 0, 0, 0, 1, 1, 1, 'stock');
      A(cylinder(0.03, 0.03, 0.4, 12), 'trim', 0, 0.05, -0.58, Math.PI / 2, 0, 0, 1, 1, 1, 'barrel');
      for (let i = 0; i < 3; i++)
        A(torus(0.055, 0.014, 8, 18), 'glow', 0, 0.05, -0.62 - i * 0.07, 0, 0, 0, 1, 1, 1, 'echo-ring');
      for (const sx of [-1, 1])
        A(box(0.015, 0.12, 0.3), 'trim', sx * 0.07, 0.02, -0.3, 0, 0, sx * 0.2, 1, 1, 1, 'fin');
      A(box(0.045, 0.08, 0.2), 'dark', 0, 0.15, -0.16, 0, 0, 0, 1, 1, 1, 'scope');
      A(cylinder(0.028, 0.028, 0.05, 12), 'glow', 0, 0.15, -0.27, Math.PI / 2, 0, 0, 1, 1, 1, 'scope-lens');
      A(box(0.055, 0.18, 0.07), 'dark', 0, -0.15, -0.26, 0.15, 0, 0, 1, 1, 1, 'magazine');
      grip();
      break;
    case 'comet-bazooka':
      A(cylinder(0.11, 0.11, 0.95, 20), 'body', 0, 0.06, -0.22, Math.PI / 2, 0, 0, 1, 1, 1, 'launch-tube');
      A(cylinder(0.16, 0.11, 0.22, 20), 'trim', 0, 0.06, -0.78, Math.PI / 2, 0, 0, 1, 1, 1, 'muzzle-bell');
      A(cylinder(0.13, 0.16, 0.18, 20), 'dark', 0, 0.06, 0.32, Math.PI / 2, 0, 0, 1, 1, 1, 'backblast-cone');
      A(cone(0.07, 0.24, 14), 'glow', 0, 0.06, -0.72, -Math.PI / 2, 0, 0, 1, 1, 1, 'warhead');
      for (let i = 0; i < 3; i++)
        A(torus(0.115, 0.016, 8, 22), 'glow', 0, 0.06, -0.5 + i * 0.28, 0, 0, 0, 1, 1, 1, 'tube-ring');
      A(box(0.05, 0.09, 0.14), 'dark', 0, 0.22, -0.3, 0, 0, 0, 1, 1, 1, 'sight');
      A(sphere(0.028, 10, 8), 'glow', 0, 0.24, -0.36, 0, 0, 0, 1, 1, 1, 'sight-dot');
      grip(0, 0.05); grip(0, -0.42);
      break;
    case 'nightmare-sword':
      A(box(0.018, 0.11, 0.95), 'trim', 0, 0.02, -0.62, 0, 0, 0, 1, 1, 1, 'blade');
      A(cone(0.055, 0.3, 4), 'trim', 0, 0.02, -1.24, -Math.PI / 2, Math.PI / 4, 0, 0.35, 1, 1, 'blade-tip');
      A(box(0.01, 0.03, 0.9), 'glow', 0, 0.02, -0.62, 0, 0, 0, 1, 1, 1, 'blade-core');
      A(box(0.3, 0.045, 0.07), 'dark', 0, 0.02, -0.12, 0, 0, 0.12, 1, 1, 1, 'crossguard');
      for (const sx of [-1, 1])
        A(cone(0.03, 0.14, 8), 'trim', sx * 0.17, 0.02, -0.12, 0, 0, sx * -Math.PI / 2, 1, 1, 1, 'guard-claw');
      A(sphere(0.045, 14, 12), 'glow', 0, 0.02, -0.12, 0, 0, 0, 1, 1, 0.6, 'nightmare-eye');
      A(cylinder(0.032, 0.036, 0.26, 12), 'rubber', 0, 0.02, 0.05, Math.PI / 2, 0, 0, 1, 1, 1, 'hilt');
      A(octahedron(0.055), 'glow', 0, 0.02, 0.22, 0, 0, 0, 0.8, 0.8, 1.2, 'pommel-shard');
      break;
    case 'prism-beam':
      A(capsule(0.08, 0.4, 16), 'body', 0, 0.02, -0.1, Math.PI / 2, 0, 0, 0.8, 1, 1.02, 'receiver');
      A(box(0.085, 0.12, 0.24), 'body', 0, 0, 0.25, 0, 0, 0, 1, 1, 1, 'stock');
      for (let i = 0; i < 4; i++)
        A(torus(0.075 - i * 0.01, 0.016, 8, 20), 'trim', 0, 0.05, -0.42 - i * 0.11, 0, 0, 0, 1, 1, 1, 'coil-ring');
      A(octahedron(0.1), 'glow', 0, 0.05, -0.92, 0, 0, 0, 0.75, 1.4, 0.75, 'prism');
      A(cylinder(0.025, 0.025, 0.34, 10), 'dark', 0, 0.05, -0.58, Math.PI / 2, 0, 0, 1, 1, 1, 'emitter-rod');
      A(box(0.06, 0.14, 0.09), 'glow', 0, -0.12, -0.2, 0.1, 0, 0, 1, 1, 1, 'charge-cell');
      grip();
      break;
    default:
      A(box(0.1, 0.14, 0.6), 'body', 0, 0, -0.15, 0, 0, 0, 1, 1, 1, 'receiver');
      grip();
  }

  m.group('finish');
  /* Finish dressing so each of the 8 looks reads differently in 3D. */
  const sideX = weapon.id === 'scattergun' ? 0.085 : weapon.id === 'keytar-blaster' ? 0.16 : 0.06;
  if (finish === 'neon' || finish === 'royal-card') {
    if (finish === 'neon') for (const r of [Math.PI / 4, -Math.PI / 4])
      A(box(0.015, 0.16, 0.035), 'glow', sideX, 0.02, -0.12, r, 0, 0, 1, 1, 1, 'x-engraving');
    else {
      A(octahedron(0.07), 'glow', sideX, 0.02, -0.1, 0, 0, 0, 0.3, 1.25, 0.85, 'spade-inlay');
      A(box(0.015, 0.06, 0.025), 'glow', sideX, -0.08, -0.1, 0, 0, 0, 1, 1, 1, 'spade-stem');
    }
  } else if (finish === 'gilded' || finish === 'brasswork') {
    for (let i = 0; i < 4; i++)
      A(torus(0.085, 0.012, 8, 18), 'trim', 0, 0.03, -0.3 - i * 0.11, 0, 0, 0,
        1, 1, 1, 'inlay-band');
    if (finish === 'brasswork') { gear(0.07, 0.04, -0.55, 0.06); gear(-0.07, 0.04, -0.8, 0.05); }
  } else if (finish === 'stage' || finish === 'storm-glass') {
    for (let i = 0; i < 5; i++)
      A(sphere(0.028, 10, 8), 'glow', -0.12 + i * 0.06, 0.09, 0.14, 0, 0, 0, 1, 1, 1, 'stage-light');
    if (finish === 'storm-glass') for (let i = 0; i < 3; i++)
      A(torus(0.09 - i * 0.02, 0.014, 6, 18, Math.PI), 'glow', sideX, -0.02 + i * 0.045, -0.05,
        0, Math.PI / 2, 0, 1, 1, 1, 'wave-etch');
  } else if (finish === 'voidglass') {
    for (let i = 0; i < 4; i++)
      A(box(0.012, 0.02, 0.14), 'glow', sideX, 0.06 - i * 0.04, -0.2 + (i % 2) * 0.12,
        0, 0, 0, 1, 1, 1, 'code-etch');
    A(octahedron(0.05), 'glow', 0, 0.16, -0.05, 0, 0, 0, 1, 1.6, 1, 'void-shard');
  } else if (finish === 'mosswood') {
    m.mat('moss', '#2c8a5e', {metallic: 0.05, roughness: 0.85});
    for (let i = 0; i < 5; i++) {
      const z = -0.55 + i * 0.14, x = (i % 2 ? 1 : -1) * 0.05;
      A(cylinder(0.018, 0.026, 0.07, 8), 'pale', x, 0.13, z, 0, 0, x * 2, 1, 1, 1, 'spore-stem');
      A(sphere(0.05, 12, 8, Math.PI * 0.55), 'moss', x * 1.3, 0.17, z, 0, 0, 0, 1, 1, 1, 'spore-cap');
      A(sphere(0.018, 8, 8), 'glow', x * 1.3, 0.2, z, 0, 0, 0, 1, 1, 1, 'spore-glow');
    }
  }
  addWeaponDetail(m, weapon, finish);
  return m;
}

/* ------------------------------------------------------------------ */
/* Enemies — 3 per world/level: grunt, brute, floater. Origin at feet  */
/* (floaters hover: geometry sits ~0.9–1.6 m up, origin still ground). */
/* ------------------------------------------------------------------ */
/** Supplemental Wonderland / shared-Dreamworld enemies. Same feet-origin
 *  swap contract; kept out of the canonical 9 (manifest.extras). */
export const WONDERLAND_ENEMIES = [
  {id: 'cheshire-drone', level: 'wonderland', name: 'Cheshire Drone', role: 'floater', motion: 'fly',
    palette: {block: '#5e2a7a', trim: ['#ff78dc', '#22d3ee']}},
  {id: 'mad-hatter-brute', level: 'wonderland', name: 'Mad Hatter Brute', role: 'brute', motion: 'ground',
    palette: {block: '#3a2a5e', trim: ['#ffc440', '#ff2d95']}},
  // 0.24.23 Chris models: Mad Hatter + March Hare (500k-tri fused,
  // 52-joint skin, no clips; optimized ~80k/71k, procedural anim).
  {id: 'march-hare', level: 'wonderland', name: 'March Hare', role: 'brute', motion: 'ground',
    palette: {block: '#5e1226', trim: ['#f5f0ff', '#ff2d95']}},
  {id: 'queen-of-hearts-eye', level: 'wonderland', name: 'Queen of Hearts Eye', role: 'floater', motion: 'hover',
    palette: {block: '#5e1226', trim: ['#ffc440', '#ff3355']}},
  {id: 'card-knight-sentry', level: 'wonderland', name: 'Card Knight Sentry', role: 'grunt', motion: 'ground',
    palette: {block: '#4a2c5e', trim: ['#ffc440', '#ff2d95']}},
  {id: 'red-queen', level: 'wonderland', name: 'Red Queen', role: 'boss', motion: 'ground',
    palette: {block: '#7a0f2b', trim: ['#ffc440', '#ff2d4d']}},
  {id: 'alice-mirror', level: 'wonderland', name: 'Alice Mirror', role: 'prop', motion: 'ground',
    palette: {block: '#7ec8e3', trim: ['#ffffff', '#ff78dc']}},
  // Dec 16 comparison models: authored files at assets/authored/<id>.glb
  // win when present; until then the procedural build below is served.
  {id: 'cheshire-hq', level: 'wonderland', name: 'Cheshire HQ', role: 'floater', motion: 'fly',
    palette: {block: '#3a2a8a', trim: ['#22d3ee', '#ff2d95']}},
  {id: 'neon-royal-teapot', level: 'wonderland', name: 'Neon Royal Teapot', role: 'grunt', motion: 'hover',
    palette: {block: '#7a1e4a', trim: ['#ffc440', '#ff2d95']}},
  {id: 'phantom-trickster', level: 'wonderland', name: 'Phantom Trickster', role: 'elite', motion: 'hover',
    palette: {block: '#14101f', trim: ['#ff2d95', '#ffc440']}},
  {id: 'dreamworld-wraith', level: 'dreamworld', name: 'Dreamworld Wraith', role: 'grunt', motion: 'hover',
    palette: {block: '#3b2a6e', trim: ['#a855f7', '#22d3ee']}},
];

export const ENEMIES = [
  {id: 'cog-sentry', level: 'clock', name: 'Cog Sentry', role: 'grunt', motion: 'ground'},
  {id: 'pendulum-brute', level: 'clock', name: 'Pendulum Brute', role: 'brute', motion: 'ground'},
  {id: 'tick-drone', level: 'clock', name: 'Tick Drone', role: 'floater', motion: 'fly'},
  {id: 'spore-husk', level: 'burrow', name: 'Spore Husk', role: 'grunt', motion: 'ground'},
  {id: 'thorn-brute', level: 'burrow', name: 'Thorn Brute', role: 'brute', motion: 'ground'},
  {id: 'firefly-wisp', level: 'burrow', name: 'Firefly Wisp', role: 'floater', motion: 'fly'},
  {id: 'echo-wraith', level: 'void', name: 'Echo Wraith', role: 'grunt', motion: 'hover'},
  {id: 'code-stalker', level: 'void', name: 'Code Stalker', role: 'brute', motion: 'ground'},
  {id: 'void-eye', level: 'void', name: 'Void Eye', role: 'floater', motion: 'fly'},
];

function buildEnemy(enemy, world) {
  const m = new Model(`enemy:${enemy.id}`, {category: 'enemy', origin: 'feet', forward: '+Z'});
  const [trimHex, accentHex] = world.trim;
  m.mat('body', shadeHex(world.block, 1.25), {metallic: 0.3, roughness: 0.52,
    clearcoat: 0.45, clearcoatRoughness: 0.3, sheen: accentHex, sheenRoughness: 0.7});
  m.mat('body-dark', shadeHex(world.block, 0.5), {metallic: 0.35, roughness: 0.62});
  m.mat('dark', '#14101f', {metallic: 0.4, roughness: 0.52});
  m.mat('rubber', '#0d0a16', {metallic: 0.05, roughness: 0.92});
  m.mat('metal', '#9aa3b8', {metallic: 0.92, roughness: 0.28});
  m.mat('bone', '#e8dcc0', {metallic: 0.05, roughness: 0.68});
  m.mat('pale', '#f5f0ff', {metallic: 0.08, roughness: 0.36, clearcoat: 0.65,
    clearcoatRoughness: 0.2});
  m.mat('trim', trimHex, {metallic: 0.88, roughness: 0.26, clearcoat: 0.55});
  m.mat('accent', accentHex, {emissive: accentHex, emissiveIntensity: 1.8,
    metallic: 0.2, roughness: 0.32, clearcoat: 0.65});
  m.mat('eye', '#ff3355', {emissive: '#ff3355', emissiveIntensity: 2.6, roughness: 0.25,
    clearcoat: 0.8});
  m.mat('cloth', shadeHex(world.block, 0.68), {metallic: 0.04, roughness: 0.9,
    sheen: accentHex, sheenRoughness: 0.5, doubleSided: true});
  m.mat('bark', '#4a3620', {metallic: 0.03, roughness: 0.94, sheen: '#78ffaa',
    sheenRoughness: 0.8});
  m.mat('stem', '#e8dcc0', {metallic: 0.04, roughness: 0.84, sheen: '#78ffaa'});
  m.mat('cap', '#2c8a5e', {metallic: 0.05, roughness: 0.66, clearcoat: 0.4,
    sheen: '#78ffaa', sheenRoughness: 0.55});
  m.mat('heart', '#c21847', {emissive: '#ff3355', emissiveIntensity: 0.5,
    metallic: 0.18, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.15});
  m.mat('glass', accentHex, {emissive: accentHex, emissiveIntensity: 0.55,
    metallic: 0.1, roughness: 0.12, alpha: 0.42, clearcoat: 1, doubleSided: true});
  m.mat('wing', accentHex, {emissive: accentHex, emissiveIntensity: 0.8,
    metallic: 0.05, roughness: 0.2, alpha: 0.38, clearcoat: 0.8, doubleSided: true});
  const A = (...a) => m.add(...a);
  /* Sculpt helpers — every body plan below is built from these rounded
   * forms (ellipsoids, tapered limbs with sphere joints, lathes, tubes,
   * torus rings). Boxes appear only where the thing IS flat (playing
   * card) or as tiny machined detail. Named wing-/rotor-/orbit-/paw-
   * parts are animated at runtime (bots/dummies.ts). */
  const ell = (mat, x, y, z, rx, ry, rz, name, rot = [0, 0, 0]) =>
    A(sphere(0.5, 14, 10), mat, x, y, z, ...rot, rx * 2, ry * 2, rz * 2, name);
  const limb = (mat, a, b, r0, r1, name) =>
    A(limbGeo(a, b, r0, r1), mat, 0, 0, 0, 0, 0, 0, 1, 1, 1, name);
  const tubeP = (mat, pts, r, name) =>
    A(tube(pts, r, 8, 20), mat, 0, 0, 0, 0, 0, 0, 1, 1, 1, name);
  const eyeBall = (x, y, z, r, iris = 'accent', name = 'eye') => {
    ell('pale', x, y, z, r, r, r * 0.72, `${name}-sclera`);
    ell(iris, x, y, z + r * 0.62, r * 0.52, r * 0.52, r * 0.3, `${name}-iris`);
    ell('dark', x, y, z + r * 0.82, r * 0.26, r * 0.3, r * 0.18, `${name}-pupil`);
    ell('pale', x + r * 0.3, y + r * 0.34, z + r * 0.86, r * 0.11, r * 0.11,
      r * 0.06, `${name}-glint`);
  };
  const clawHand = (mat, x, y, z, s = 1, spread = 0.09) => {
    ell(mat, x, y, z, 0.1 * s, 0.09 * s, 0.11 * s, 'claw-palm');
    const fingers = [];
    for (let i = -1; i <= 1; i++)
      fingers.push([cone(0.028 * s, 0.24 * s, 10), x + i * spread * s,
        y - 0.08 * s, z + 0.14 * s, Math.PI / 2.4, 0, i * -0.3]);
    addBatch(m, 'bone', 'claws', fingers);
  };
  const teeth = (x, y, z, n, w, s = 1, flip = false) => {
    const t = [];
    for (let i = 0; i < n; i++)
      t.push([cone(0.024 * s, 0.1 * s, 8), x - w / 2 + (i / (n - 1)) * w,
        y, z, flip ? 0 : Math.PI, 0, 0]);
    addBatch(m, 'bone', 'teeth', t);
  };
  const tendrils = (mat, cx, topY, cz, n, r, len, name = 'tendril') => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      const x0 = cx + Math.cos(a) * r, z0 = cz + Math.sin(a) * r;
      tubeP(mat, [[x0, topY, z0],
        [x0 + Math.cos(a) * 0.12, topY - len * 0.55, z0 + Math.sin(a) * 0.12],
        [x0 + Math.cos(a + 0.7) * 0.2, topY - len, z0 + Math.sin(a + 0.7) * 0.2]],
        0.045, `${name}-${i}`);
    }
  };
  const orbitShards = (mat, cy, r, n, s = 0.06) => {
    const shards = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      shards.push([octahedron(s), Math.cos(a) * r, cy + Math.sin(a * 2) * 0.14,
        Math.sin(a) * r * 0.8, 0, a, 0, 0.7, 1.9, 0.7]);
    }
    addBatch(m, mat, 'orbit-shards', shards);
  };

  m.group('body');
  switch (enemy.id) {
    case 'tick-drone': { // Gear Rusher — clockwork beetle drone, FLY
      ell('body', 0, 1.42, -0.05, 0.42, 0.34, 0.5, 'shell');
      ell('body-dark', 0, 1.58, -0.12, 0.36, 0.22, 0.42, 'shell-dome');
      for (const [y, r] of [[1.3, 0.4], [1.46, 0.43], [1.6, 0.36]])
        A(torus(r, 0.028, 8, 28), 'trim', 0, y, -0.06, Math.PI / 2, 0, 0,
          1, 1.12, 1, 'shell-band');
      eyeBall(0, 1.46, 0.38, 0.17, 'eye', 'main-eye');
      A(torus(0.2, 0.035, 8, 24), 'trim', 0, 1.46, 0.42, 0, 0, 0, 1, 1, 1, 'lens-ring');
      for (const sx of [-1, 1]) { // mandibles + side eyes
        tubeP('trim', [[sx * 0.16, 1.28, 0.42], [sx * 0.34, 1.2, 0.58],
          [sx * 0.3, 1.3, 0.74]], 0.035, 'mandible');
        ell('eye', sx * 0.3, 1.56, 0.3, 0.05, 0.05, 0.05, 'side-eye');
        // rotor arms curving out to spinning pods
        for (const sz of [-1, 1]) {
          tubeP('body-dark', [[sx * 0.3, 1.52, sz * 0.28],
            [sx * 0.62, 1.66, sz * 0.42], [sx * 0.78, 1.62, sz * 0.5]],
            0.04, 'rotor-arm');
          A(rotorGeo(0.3), 'trim', sx * 0.8, 1.68, sz * 0.52, 0, 0, 0,
            1, 1, 1, `rotor-${sx < 0 ? 'l' : 'r'}${sz < 0 ? 'b' : 'f'}`);
          ell('accent', sx * 0.8, 1.6, sz * 0.52, 0.055, 0.04, 0.055, 'rotor-light');
        }
        // tucked dangling legs
        for (let i = 0; i < 3; i++)
          limb('dark', [sx * 0.3, 1.18, 0.28 - i * 0.28],
            [sx * 0.48, 0.82, 0.34 - i * 0.3], 0.045, 0.025, 'dangle-leg');
      }
      A(gearGeo(0.34, 11, 0.06), 'accent', 0, 1.48, -0.62, 0, 0, 0, 1, 1, 1,
        'orbit-gear');
      A(cone(0.07, 0.34, 12), 'dark', 0, 1.02, -0.28, Math.PI / 1.25, 0, 0,
        1, 1, 1, 'stinger');
      tubeP('trim', [[0, 1.78, -0.2], [0.06, 2.02, -0.3], [0.16, 2.12, -0.36]],
        0.018, 'antenna');
      ell('accent', 0.17, 2.13, -0.37, 0.045, 0.045, 0.045, 'antenna-tip');
      break;
    }
    case 'cog-sentry': { // Brass Lancer — tripod sentry turret, ground
      for (let i = 0; i < 3; i++) { // digitigrade tripod legs
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        const hip = [Math.cos(a) * 0.26, 1.02, Math.sin(a) * 0.26];
        const knee = [Math.cos(a) * 0.52, 0.58, Math.sin(a) * 0.52];
        const foot = [Math.cos(a) * 0.44, 0.06, Math.sin(a) * 0.44];
        limb('body-dark', hip, knee, 0.1, 0.075, 'thigh');
        limb('trim', knee, foot, 0.065, 0.045, 'shin');
        ell('dark', foot[0], 0.05, foot[2] + 0.05, 0.11, 0.05, 0.17, 'foot');
        ell('accent', knee[0], knee[1], knee[2], 0.05, 0.05, 0.05, 'knee-light');
      }
      A(lathe([[0.3, 0], [0.38, 0.14], [0.3, 0.42], [0.34, 0.68], [0.24, 0.86],
        [0.13, 0.98]], 28), 'body', 0, 0.92, 0, 0, 0, 0, 1, 1, 0.88, 'torso');
      A(gearGeo(0.26, 10, 0.06), 'trim', 0, 1.42, 0.3, 0, 0, 0, 1, 1, 1, 'chest-gear');
      ell('accent', 0, 1.42, 0.37, 0.07, 0.07, 0.05, 'chest-core');
      ell('metal', -0.3, 1.5, -0.34, 0.17, 0.3, 0.17, 'boiler');
      tubeP('trim', [[-0.3, 1.8, -0.34], [-0.46, 2.0, -0.24], [-0.34, 2.14, -0.08]],
        0.03, 'steam-pipe');
      ell('accent', -0.33, 2.16, -0.06, 0.04, 0.04, 0.04, 'steam-tip');
      // head: domed helm, slit visor, crest fin
      ell('dark', 0, 2.02, 0.02, 0.21, 0.24, 0.22, 'head');
      A(lathe([[0.24, 0], [0.26, 0.1], [0.2, 0.26], [0.1, 0.38], [0.02, 0.44]], 24),
        'trim', 0, 2.08, 0, 0, 0, 0, 1, 1, 1, 'helm');
      ell('eye', 0, 2.04, 0.2, 0.15, 0.035, 0.05, 'visor-slit');
      ell('accent', 0, 2.42, -0.08, 0.035, 0.14, 0.24, 'crest-fin', [-0.25, 0, 0]);
      // lance arm (right) + gear shield (left)
      limb('body', [0.3, 1.66, 0.05], [0.52, 1.42, 0.3], 0.11, 0.09, 'lance-arm');
      ell('trim', 0.34, 1.72, 0.02, 0.19, 0.16, 0.19, 'pauldron');
      limb('metal', [0.52, 1.42, 0.3], [0.58, 1.5, 1.35], 0.045, 0.03, 'lance-shaft');
      A(cone(0.075, 0.42, 14), 'accent', 0.59, 1.51, 1.55, Math.PI / 2, 0, 0,
        1, 1, 1, 'lance-tip');
      A(torus(0.09, 0.02, 8, 20), 'trim', 0.58, 1.5, 1.28, 0, 0, 0, 1, 1, 1, 'lance-ring');
      limb('body', [-0.3, 1.66, 0.05], [-0.5, 1.4, 0.28], 0.11, 0.09, 'shield-arm');
      ell('trim', -0.34, 1.72, 0.02, 0.19, 0.16, 0.19, 'pauldron');
      A(gearGeo(0.42, 12, 0.07), 'trim', -0.56, 1.42, 0.36, 0.1, 0.35, 0,
        1, 1, 1, 'gear-shield');
      ell('accent', -0.58, 1.42, 0.44, 0.08, 0.08, 0.05, 'shield-core');
      break;
    }
    case 'pendulum-brute': { // Tower Warden — knuckle-walking clockwork ape
      ell('body', 0, 1.18, -0.05, 0.62, 0.58, 0.52, 'belly');
      ell('body-dark', 0, 1.62, 0.08, 0.58, 0.42, 0.46, 'chest');
      ell('body', 0, 0.72, -0.18, 0.5, 0.4, 0.44, 'hips');
      for (const sx of [-1, 1]) {
        ell('body-dark', sx * 0.62, 1.78, 0.05, 0.3, 0.3, 0.3, 'shoulder-boulder');
        A(gearGeo(0.2, 9, 0.06), 'trim', sx * 0.78, 1.86, 0.05, 0, Math.PI / 2, 0,
          1, 1, 1, 'shoulder-gear');
        // huge forearms, knuckles on the ground
        limb('body', [sx * 0.62, 1.7, 0.08], [sx * 0.82, 1.0, 0.22], 0.2, 0.17, 'upper-arm');
        limb('body-dark', [sx * 0.82, 1.0, 0.22], [sx * 0.86, 0.34, 0.4], 0.19, 0.22, 'forearm');
        ell('dark', sx * 0.86, 0.2, 0.48, 0.24, 0.18, 0.28, 'knuckle-fist');
        for (let i = -1; i <= 1; i++)
          ell('trim', sx * 0.86 + i * 0.13, 0.3, 0.68, 0.055, 0.055, 0.07, 'knuckle-stud');
        // short bent legs
        limb('body-dark', [sx * 0.34, 0.78, -0.12], [sx * 0.46, 0.44, 0.1], 0.19, 0.15, 'thigh');
        limb('dark', [sx * 0.46, 0.44, 0.1], [sx * 0.44, 0.13, -0.02], 0.14, 0.11, 'shin');
        ell('dark', sx * 0.44, 0.07, 0.12, 0.16, 0.07, 0.26, 'foot');
      }
      // sunk head, heavy brow, jaw + teeth
      ell('dark', 0, 1.92, 0.34, 0.27, 0.25, 0.26, 'head');
      ell('trim', 0, 2.06, 0.48, 0.28, 0.09, 0.14, 'brow-ridge');
      for (const sx of [-1, 1])
        ell('eye', sx * 0.11, 1.96, 0.56, 0.045, 0.045, 0.04, 'eye');
      ell('body-dark', 0, 1.74, 0.46, 0.22, 0.1, 0.16, 'jaw');
      teeth(0, 1.82, 0.58, 5, 0.26, 1.1);
      teeth(0, 1.72, 0.58, 5, 0.24, 0.9, true);
      A(lathe([[0.3, 0], [0.32, 0.1], [0.24, 0.3], [0.12, 0.42]], 22), 'trim',
        0, 2.08, 0.28, -0.15, 0, 0, 1, 1, 1, 'helm');
      // pendulum fist weapon on a chain (right side, named for swing)
      tubeP('metal', [[0.86, 0.42, 0.5], [1.05, 0.3, 0.72], [1.12, 0.44, 0.92]],
        0.028, 'pendulum-chain');
      ell('trim', 1.14, 0.52, 1.0, 0.24, 0.24, 0.1, 'orbit-pendulum-bob');
      A(cone(0.09, 0.36, 12), 'accent', 1.14, 0.2, 1.0, Math.PI, 0, 0, 1, 1, 1,
        'pendulum-blade');
      A(gearGeo(0.44, 12, 0.08), 'accent', 0, 1.5, -0.58, 0, Math.PI, 0, 1, 1, 1,
        'back-gear');
      ell('accent', 0, 1.28, 0.5, 0.11, 0.14, 0.06, 'belly-core');
      break;
    }
    case 'echo-wraith': { // Glyph Stalker — legless cloak wraith, HOVER
      A(lathe([[0.06, 0], [0.3, 0.28], [0.44, 0.72], [0.42, 1.12], [0.3, 1.44],
        [0.16, 1.62]], 30), 'cloth', 0, 0.42, -0.04, 0.06, 0, 0, 1, 1, 0.9, 'cloak');
      tendrils('cloth', 0, 0.72, -0.04, 7, 0.34, 0.42);
      ell('body', 0, 1.72, 0.06, 0.3, 0.34, 0.28, 'shoulders');
      // hood: lathed cowl over a void face
      A(lathe([[0.3, 0], [0.34, 0.16], [0.28, 0.42], [0.14, 0.62], [0.02, 0.72]], 26),
        'body', 0, 1.78, -0.04, -0.18, 0, 0, 1, 1, 1, 'hood');
      ell('dark', 0, 1.98, 0.16, 0.19, 0.24, 0.16, 'void-face');
      ell('eye', 0, 2.04, 0.3, 0.14, 0.032, 0.04, 'eye-slit');
      ell('accent', 0, 1.52, 0.34, 0.08, 0.13, 0.05, 'core');
      for (const sx of [-1, 1]) { // very long thin arms
        limb('cloth', [sx * 0.28, 1.76, 0.06], [sx * 0.56, 1.34, 0.2], 0.09, 0.06, 'upper-arm');
        limb('body-dark', [sx * 0.56, 1.34, 0.2], [sx * 0.62, 0.92, 0.42], 0.055, 0.04, 'forearm');
        clawHand('dark', sx * 0.63, 0.86, 0.48, 1.15);
        for (let i = 0; i < 2; i++) // echo fins sweeping back
          ell('accent', sx * (0.34 + i * 0.14), 1.62 - i * 0.28, -0.38,
            0.05, 0.3 - i * 0.07, 0.14, 'echo-fin', [0.7, 0, sx * 0.45]);
      }
      orbitShards('accent', 1.62, 0.66, 6, 0.055);
      A(torus(0.52, 0.02, 8, 36), 'trim', 0, 1.1, 0, Math.PI / 2.3, 0.3, 0,
        1, 1, 1, 'orbit-ring');
      break;
    }
    case 'void-eye': { // Code Sniper — eyeball drone, FLY high
      eyeBall(0, 1.52, 0.08, 0.42, 'eye', 'main-eye');
      // heavy eyelid shells top/bottom + lashes
      ell('body', 0, 1.78, 0.02, 0.44, 0.2, 0.4, 'upper-lid', [-0.35, 0, 0]);
      ell('body-dark', 0, 1.28, 0.02, 0.4, 0.16, 0.36, 'lower-lid', [0.3, 0, 0]);
      const lashes = [];
      for (let i = -2; i <= 2; i++)
        lashes.push([cone(0.022, 0.2, 8), i * 0.14, 1.92, 0.3, -0.6, 0, i * -0.3]);
      addBatch(m, 'dark', 'lashes', lashes);
      ell('body', 0, 1.52, -0.3, 0.34, 0.36, 0.26, 'eye-socket');
      for (const sx of [-1, 1]) { // fin wings + side sensor eyes
        ell('glass', sx * 0.58, 1.66, -0.18, 0.34, 0.045, 0.17,
          sx < 0 ? 'wing-left' : 'wing-right', [0, sx * -0.35, sx * 0.3]);
        ell('eye', sx * 0.42, 1.38, 0.22, 0.055, 0.055, 0.05, 'sensor-eye');
        tubeP('body-dark', [[sx * 0.2, 1.86, -0.2], [sx * 0.42, 2.08, -0.34]],
          0.022, 'antenna');
        ell('accent', sx * 0.44, 2.1, -0.35, 0.04, 0.04, 0.04, 'antenna-tip');
      }
      // sniper barrel slung under the eye
      limb('metal', [0, 1.16, -0.1], [0, 1.2, 0.85], 0.05, 0.035, 'sniper-barrel');
      A(cone(0.06, 0.3, 12), 'accent', 0, 1.21, 1.0, Math.PI / 2, 0, 0, 1, 1, 1,
        'muzzle');
      A(torus(0.085, 0.02, 8, 20), 'trim', 0, 1.2, 0.78, 0, 0, 0, 1, 1, 1, 'barrel-ring');
      ell('body-dark', 0, 1.08, -0.28, 0.16, 0.14, 0.24, 'receiver');
      A(torus(0.66, 0.032, 8, 40), 'accent', 0, 1.52, -0.05, Math.PI / 2.6, 0.3, 0,
        1, 1, 1, 'orbit-ring');
      A(torus(0.56, 0.024, 8, 40), 'trim', 0, 1.52, -0.05, Math.PI / 1.8, -0.4, 0,
        1, 1, 1, 'orbit-ring-2');
      orbitShards('accent', 1.52, 0.74, 4, 0.07);
      tendrils('body-dark', 0, 1.14, -0.3, 4, 0.2, 0.34, 'optic-nerve');
      break;
    }
    case 'code-stalker': { // Null Brute — quadruped deletion-beast
      ell('body', 0, 1.02, -0.18, 0.52, 0.46, 0.78, 'body');
      ell('body-dark', 0, 1.14, 0.34, 0.46, 0.42, 0.42, 'shoulders');
      ell('body', 0, 0.92, -0.78, 0.44, 0.4, 0.4, 'hips');
      // low head, long jaw
      ell('dark', 0, 1.06, 0.86, 0.3, 0.27, 0.36, 'head');
      ell('body-dark', 0, 0.9, 1.12, 0.24, 0.13, 0.3, 'jaw');
      ell('body-dark', 0, 1.2, 1.04, 0.26, 0.1, 0.24, 'brow');
      for (const sx of [-1, 1]) {
        ell('eye', sx * 0.15, 1.14, 1.14, 0.05, 0.05, 0.04, 'eye');
        A(cone(0.07, 0.52, 10), 'dark', sx * 0.26, 1.42, 0.68, -0.5, 0, sx * -0.4,
          1, 1, 1, 'horn');
        ell('accent', sx * 0.5, 1.06, 0.1, 0.04, 0.2, 0.3, 'code-strip', [0, 0, sx * 0.2]);
      }
      teeth(0, 0.98, 1.34, 6, 0.34, 1.2);
      teeth(0, 0.88, 1.34, 6, 0.32, 1, true);
      for (const sx of [-1, 1]) for (const sz of [0.42, -0.68]) {
        const front = sz > 0;
        limb('body-dark', [sx * 0.36, 0.92, sz], [sx * 0.48, 0.5, sz + (front ? 0.08 : -0.12)],
          0.17, 0.13, 'leg-upper');
        limb('dark', [sx * 0.48, 0.5, sz + (front ? 0.08 : -0.12)],
          [sx * 0.46, 0.1, sz + (front ? 0.16 : -0.04)], 0.12, 0.09, 'leg-lower');
        ell('dark', sx * 0.46, 0.07, sz + (front ? 0.26 : 0.06), 0.15, 0.07, 0.24, 'paw');
        const toeClaws = [];
        for (let i = -1; i <= 1; i++)
          toeClaws.push([cone(0.03, 0.18, 8), sx * 0.46 + i * 0.09, 0.06,
            sz + (front ? 0.48 : 0.28), Math.PI / 2.2, 0, 0]);
        addBatch(m, 'bone', 'toe-claws', toeClaws);
      }
      for (let i = 0; i < 5; i++) // spine shards
        ell('accent', 0, 1.48 - Math.abs(i - 2) * 0.06, 0.42 - i * 0.34,
          0.05, 0.3 - Math.abs(i - 2) * 0.045, 0.12, 'spine-shard', [0.55, 0, 0]);
      tubeP('body-dark', [[0, 1.0, -1.1], [0.24, 0.76, -1.5], [0.12, 0.44, -1.78],
        [-0.12, 0.3, -1.95]], 0.075, 'tail');
      ell('accent', -0.14, 0.3, -2.02, 0.05, 0.16, 0.2, 'tail-blade', [0.9, 0, 0.3]);
      for (const sx of [-1, 1])
        ell('metal', sx * 0.34, 1.34, -0.52, 0.13, 0.24, 0.13, 'back-tank', [0.25, 0, 0]);
      ell('accent', 0, 0.94, 0.62, 0.1, 0.13, 0.06, 'throat-core');
      break;
    }
    case 'firefly-wisp': { // Spore Runner — giant firefly, FLY, 4 wings
      ell('body', 0, 1.42, -0.18, 0.3, 0.3, 0.46, 'abdomen');
      for (const [z, r] of [[-0.02, 0.3], [-0.24, 0.31], [-0.46, 0.27]])
        A(torus(r, 0.026, 8, 26), 'trim', 0, 1.42, z, 0, 0, 0, 1, 1, 1, 'abdomen-ring');
      ell('accent', 0, 1.38, -0.66, 0.2, 0.2, 0.24, 'glow-tail');
      ell('body-dark', 0, 1.5, 0.3, 0.26, 0.26, 0.26, 'thorax');
      ell('dark', 0, 1.62, 0.62, 0.2, 0.19, 0.2, 'head');
      for (const sx of [-1, 1]) {
        ell('eye', sx * 0.12, 1.68, 0.76, 0.085, 0.1, 0.07, 'compound-eye');
        tubeP('dark', [[sx * 0.08, 1.78, 0.68], [sx * 0.2, 2.0, 0.8],
          [sx * 0.3, 2.08, 0.72]], 0.016, 'antenna');
        ell('accent', sx * 0.31, 2.09, 0.71, 0.04, 0.04, 0.04, 'antenna-light');
        // two wings per side, named for flap animation
        ell('wing', sx * 0.62, 1.78, 0.08, 0.52, 0.035, 0.24,
          sx < 0 ? 'wing-left' : 'wing-right', [0, sx * 0.3, sx * 0.42]);
        ell('wing', sx * 0.52, 1.66, -0.34, 0.42, 0.03, 0.2,
          sx < 0 ? 'wing-left-rear' : 'wing-right-rear', [0, sx * 0.55, sx * 0.3]);
        for (let i = 0; i < 3; i++)
          limb('dark', [sx * 0.2, 1.3, 0.42 - i * 0.3],
            [sx * 0.4, 0.94, 0.5 - i * 0.32], 0.035, 0.02, 'dangle-leg');
      }
      teeth(0, 1.52, 0.8, 4, 0.16, 0.7);
      break;
    }
    case 'spore-husk': { // Root Ambusher — mushroom golem
      A(lathe([[0.44, 0], [0.5, 0.2], [0.4, 0.62], [0.38, 1.0], [0.46, 1.24]],
        28), 'stem', 0, 0.06, 0, 0, 0, 0, 1, 1, 0.92, 'stem-body');
      ell('stem', 0, 0.82, 0.3, 0.34, 0.4, 0.2, 'belly');
      // huge cap dome + gills + spots
      A(sphere(0.78, 26, 16, Math.PI * 0.56), 'cap', 0, 1.34, 0.02, 0.1, 0, 0,
        1, 0.82, 1, 'cap');
      A(torus(0.62, 0.05, 8, 32), 'bone', 0, 1.36, 0.04, Math.PI / 2 + 0.1, 0, 0,
        1, 1, 1, 'gills');
      const spots = [];
      for (const [a, r] of [[0.3, 0.42], [1.5, 0.55], [2.7, 0.36], [3.9, 0.52],
          [5.1, 0.44], [5.9, 0.28]])
        spots.push([sphere(0.11, 12, 9), Math.cos(a) * r,
          1.86 - r * r * 0.55, 0.02 + Math.sin(a) * r, 0, 0, 0, 1, 0.5, 1]);
      addBatch(m, 'accent', 'cap-spots', spots);
      // face in the shadow under the cap
      ell('dark', 0, 1.14, 0.34, 0.24, 0.22, 0.18, 'face');
      for (const sx of [-1, 1])
        ell('eye', sx * 0.1, 1.2, 0.5, 0.045, 0.045, 0.04, 'eye');
      teeth(0, 1.04, 0.5, 5, 0.22, 0.9);
      for (const sx of [-1, 1]) { // stubby arms, root feet
        limb('stem', [sx * 0.4, 1.02, 0.08], [sx * 0.66, 0.72, 0.24], 0.13, 0.1, 'arm');
        clawHand('stem', sx * 0.7, 0.64, 0.32, 1.1);
        tubeP('bark', [[sx * 0.24, 0.3, 0.1], [sx * 0.48, 0.12, 0.3],
          [sx * 0.62, 0.1, 0.52]], 0.09, 'root-foot');
        tubeP('bark', [[sx * 0.3, 0.24, -0.14], [sx * 0.56, 0.1, -0.3],
          [sx * 0.72, 0.09, -0.42]], 0.075, 'root-foot');
        // spore sacs on the back
        ell('accent', sx * 0.3, 1.06, -0.4, 0.12, 0.14, 0.12, 'spore-sac');
        ell('cap', sx * 0.44, 0.78, -0.34, 0.1, 0.1, 0.1, 'spore-sac');
      }
      ell('accent', 0, 1.24, -0.44, 0.13, 0.15, 0.13, 'spore-sac');
      // baby mushrooms on shoulders
      for (const sx of [-1, 1]) {
        A(cylinder(0.045, 0.065, 0.22, 12), 'stem', sx * 0.48, 1.34, -0.1,
          0, 0, sx * -0.3, 1, 1, 1, 'baby-stem');
        A(sphere(0.15, 16, 10, Math.PI * 0.55), 'cap', sx * 0.54, 1.46, -0.1,
          0, 0, sx * -0.3, 1, 0.75, 1, 'baby-cap');
      }
      break;
    }
    case 'thorn-brute': { // Mother Guardian — tree ent
      A(lathe([[0.58, 0], [0.52, 0.4], [0.42, 1.0], [0.46, 1.5], [0.36, 1.92],
        [0.22, 2.12]], 26), 'bark', 0, 0.12, 0, 0, 0, 0, 1, 1, 0.9, 'trunk');
      for (let i = 0; i < 7; i++) { // bark ridges
        const a = (i / 7) * Math.PI * 2;
        tubeP('bark', [[Math.cos(a) * 0.5, 0.3, Math.sin(a) * 0.45],
          [Math.cos(a + 0.3) * 0.44, 1.1, Math.sin(a + 0.3) * 0.4],
          [Math.cos(a + 0.5) * 0.36, 1.85, Math.sin(a + 0.5) * 0.33]], 0.055, 'bark-ridge');
      }
      ell('accent', 0, 1.42, 0.42, 0.13, 0.18, 0.07, 'heart-seed');
      // face carved in the trunk
      ell('dark', 0, 1.98, 0.3, 0.24, 0.26, 0.18, 'face');
      for (const sx of [-1, 1])
        ell('eye', sx * 0.1, 2.06, 0.46, 0.045, 0.045, 0.04, 'eye');
      teeth(0, 1.86, 0.46, 5, 0.24, 1);
      for (const sx of [-1, 1]) {
        // branch arms with twig fingers
        tubeP('bark', [[sx * 0.4, 1.78, 0], [sx * 0.88, 1.56, 0.16],
          [sx * 1.08, 1.14, 0.36]], 0.13, 'branch-arm');
        for (let i = -1; i <= 1; i++)
          tubeP('bark', [[sx * 1.08, 1.14, 0.36],
            [sx * (1.14 + Math.abs(i) * 0.08), 0.92, 0.52 + i * 0.14],
            [sx * 1.1, 0.76, 0.66 + i * 0.18]], 0.04, 'twig-finger');
        ell('cap', sx * 0.72, 1.86, -0.08, 0.3, 0.22, 0.28, 'canopy-blob');
        // antler branches
        tubeP('bark', [[sx * 0.16, 2.24, 0], [sx * 0.42, 2.58, -0.06],
          [sx * 0.52, 2.86, -0.12]], 0.055, 'antler');
        tubeP('bark', [[sx * 0.36, 2.5, -0.04], [sx * 0.62, 2.66, 0.08]], 0.035, 'antler-tine');
        // root legs
        tubeP('bark', [[sx * 0.3, 0.5, 0.06], [sx * 0.52, 0.2, 0.3],
          [sx * 0.66, 0.15, 0.58]], 0.14, 'root-leg');
        tubeP('bark', [[sx * 0.34, 0.44, -0.2], [sx * 0.6, 0.16, -0.42],
          [sx * 0.78, 0.12, -0.58]], 0.11, 'root-leg');
        for (let i = 0; i < 3; i++)
          A(cone(0.045, 0.32, 10), 'accent', sx * (0.5 + i * 0.07), 1.66 - i * 0.24,
            -0.3, 0.65, 0, sx * 0.4, 1, 1, 1, 'shoulder-thorn');
      }
      ell('cap', 0, 2.52, -0.14, 0.52, 0.34, 0.46, 'canopy');
      ell('cap', -0.44, 2.34, 0.1, 0.34, 0.26, 0.3, 'canopy-blob');
      ell('cap', 0.46, 2.38, 0.06, 0.36, 0.27, 0.32, 'canopy-blob');
      const fruit = [];
      for (const [x, y, z] of [[-0.5, 2.3, 0.34], [0.3, 2.62, 0.3], [0.62, 2.24, 0.2],
          [-0.2, 2.44, 0.42], [0.05, 2.78, 0.05]])
        fruit.push([sphere(0.06, 12, 10), x, y, z]);
      addBatch(m, 'accent', 'glow-fruit', fruit);
      break;
    }
    case 'cheshire-drone':
    case 'cheshire-hq': { // floating Cheshire head, FLY — no torso (HQ = palette twin until authored GLB lands)
      ell('body', 0, 1.5, 0, 0.46, 0.4, 0.42, 'head');
      ell('body-dark', 0, 1.34, 0.3, 0.34, 0.24, 0.2, 'muzzle');
      for (const sx of [-1, 1]) {
        A(cone(0.15, 0.4, 14), 'body', sx * 0.32, 1.94, -0.04, 0, 0, sx * -0.32,
          1, 1, 1, 'ear');
        A(cone(0.08, 0.24, 12), 'accent', sx * 0.33, 1.92, 0.03, 0, 0, sx * -0.32,
          1, 1, 1, 'inner-ear');
        ell('accent', sx * 0.18, 1.66, 0.38, 0.09, 0.12, 0.06, 'eye');
        ell('dark', sx * 0.18, 1.66, 0.44, 0.03, 0.08, 0.03, 'pupil');
        // detached orbiting paws
        ell('body', sx * 0.66, 1.22, 0.24, 0.14, 0.11, 0.17,
          sx < 0 ? 'paw-left' : 'paw-right');
        const toes = [];
        for (let i = -1; i <= 1; i++)
          toes.push([cone(0.026, 0.14, 8), sx * 0.66 + i * 0.08, 1.18, 0.42,
            Math.PI / 2.3, 0, 0]);
        addBatch(m, 'bone', 'paw-claws', toes);
        ell('accent', sx * 0.66, 1.16, 0.34, 0.06, 0.04, 0.05, 'paw-pad');
      }
      // the grin — arrives before the cat does
      A(torus(0.27, 0.035, 8, 28, Math.PI), 'accent', 0, 1.44, 0.42, 0, 0, Math.PI,
        1, 0.75, 1, 'grin');
      teeth(0, 1.36, 0.46, 7, 0.4, 1.1);
      teeth(0, 1.28, 0.45, 7, 0.36, 0.85, true);
      ell('eye', 0, 1.52, 0.48, 0.055, 0.04, 0.04, 'nose');
      for (const [y, r] of [[1.72, 0.44], [1.5, 0.48], [1.28, 0.42]])
        A(torus(r, 0.032, 8, 30), 'trim', 0, y, -0.04, Math.PI / 2, 0, 0,
          1.05, 0.95, 1, 'stripe-ring');
      tubeP('body', [[0.24, 1.18, -0.32], [0.66, 1.0, -0.56], [0.84, 1.3, -0.76],
        [0.66, 1.58, -0.8]], 0.055, 'tail');
      ell('accent', 0.65, 1.64, -0.8, 0.07, 0.11, 0.07, 'tail-tip');
      orbitShards('trim', 1.5, 0.78, 5, 0.045);
      break;
    }
    case 'neon-royal-teapot': { // royal teapot, HOVER — spout is the muzzle
      A(lathe([[0.34,0],[0.58,0.18],[0.68,0.55],[0.6,0.95],[0.42,1.22],[0.3,1.32]],26),
        'body',0,0.42,0,0,0,0,1,1,0.92,'pot-body');
      A(lathe([[0.3,0],[0.36,0.1],[0.22,0.24],[0.08,0.32]],22),'trim',0,1.72,0,0,0,0,1,1,1,'lid');
      ell('accent',0,2.12,0,0.09,0.13,0.09,'lid-knob');
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
        A(cone(0.045,0.18,8),'trim',Math.cos(a)*0.3,1.98,Math.sin(a)*0.3,0,0,0,1,1,1,'crown-point');}
      tubeP('body',[[0.42,1.05,0.34],[0.72,1.28,0.58],[0.62,1.58,0.78]],0.13,'spout');
      ell('accent',0.62,1.62,0.8,0.07,0.07,0.07,'spout-glow');
      tubeP('trim',[[-0.5,1.35,-0.2],[-0.88,1.15,-0.34],[-0.52,0.82,-0.22]],0.07,'handle');
      for(const sx of[-1,1]){
        ell('eye',sx*0.2,1.32,0.52,0.055,0.075,0.04,'eye');
        limb('body-dark',[sx*0.34,0.55,0.1],[sx*0.42,0.14,0.16],0.11,0.09,'leg');
        ell('dark',sx*0.42,0.08,0.3,0.12,0.07,0.2,'shoe');
        limb('body',[sx*0.58,1.05,0.05],[sx*0.84,0.8,0.3],0.09,0.07,'arm');
      }
      A(torus(0.2,0.03,8,24,Math.PI),'accent',0,1.12,0.56,0,0,Math.PI,1,0.7,1,'grin');
      teeth(0,1.04,0.6,5,0.28,0.8);
      for(const [y,r] of [[0.72,0.66],[1.0,0.62]])
        A(torus(r,0.03,8,30),'trim',0,y,0,Math.PI/2,0,0,1,0.92,1,'pot-band');
      ell('heart',0,0.86,0.58,0.1,0.13,0.05,'chest-heart');
      break;
    }
    case 'mad-hatter-brute': { // teapot-belly brute, giant top hat
      ell('body', 0, 1.08, 0.02, 0.54, 0.52, 0.46, 'belly');
      ell('body-dark', 0, 1.52, 0.06, 0.48, 0.36, 0.4, 'chest');
      ell('cloth', 0, 0.62, -0.16, 0.5, 0.42, 0.42, 'coat-skirt');
      A(clothPanel(0.9, 1.3, 18, 14, 0.06), 'cloth', 0, 0.98, -0.56, 0.12, 0, 0,
        1, 1, 1, 'coat-tails');
      for (const sx of [-1, 1]) {
        limb('body-dark', [sx * 0.3, 0.66, 0], [sx * 0.36, 0.2, 0.04], 0.16, 0.12, 'leg');
        ell('dark', sx * 0.36, 0.08, 0.16, 0.15, 0.08, 0.27, 'shoe');
        ell('trim', sx * 0.36, 0.14, 0.38, 0.07, 0.05, 0.07, 'shoe-buckle');
        limb('body', [sx * 0.5, 1.62, 0.05], [sx * 0.78, 1.24, 0.24], 0.15, 0.12, 'arm');
        limb('body-dark', [sx * 0.78, 1.24, 0.24], [sx * 0.82, 0.92, 0.46], 0.11, 0.09, 'forearm');
        ell('pale', sx * 0.83, 0.86, 0.52, 0.11, 0.1, 0.12, 'hand');
        ell('trim', sx * 0.52, 1.72, 0.02, 0.2, 0.15, 0.2, 'pauldron');
      }
      // head + mad grin + bowtie
      ell('pale', 0, 1.98, 0.1, 0.27, 0.29, 0.26, 'head');
      for (const sx of [-1, 1]) {
        ell('eye', sx * 0.11, 2.06, 0.33, 0.045, 0.055, 0.04, 'eye');
        A(cone(0.1, 0.24, 12), 'accent', sx * 0.14, 1.68, 0.44, 0, 0, sx * Math.PI / 2,
          1, 1, 1, 'bowtie');
      }
      A(torus(0.17, 0.028, 8, 24, Math.PI), 'dark', 0, 1.94, 0.34, 0, 0, Math.PI,
        1, 0.7, 1, 'grin');
      teeth(0, 1.88, 0.37, 6, 0.26, 0.85);
      ell('accent', 0, 1.68, 0.46, 0.055, 0.055, 0.05, 'bowtie-knot');
      // giant top hat, tilted
      A(lathe([[0.56, 0], [0.58, 0.04], [0.4, 0.1], [0.34, 0.2]], 30), 'dark',
        0, 2.24, 0.04, 0.08, 0, 0.07, 1, 1, 1, 'hat-brim');
      A(lathe([[0.33, 0], [0.35, 0.3], [0.38, 0.62], [0.36, 0.72], [0.2, 0.78],
        [0.02, 0.8]], 30), 'body', 0, 2.3, 0.02, 0.08, 0, 0.07, 1, 1, 1, 'top-hat');
      A(cylinder(0.365, 0.35, 0.16, 30), 'accent', 0, 2.42, 0.03, 0.08, 0, 0.07,
        1, 1, 1, 'hat-band');
      A(box(0.2, 0.28, 0.025), 'pale', 0.32, 2.62, 0.24, 0, 0.5, -0.14, 1, 1, 1, 'hat-card');
      A(suitGeo('heart', 0.07), 'eye', 0.34, 2.64, 0.27, 0, 0.5, 0, 1, 1, 1, 'hat-card-heart');
      // teapot mortar on left shoulder, teacup in right hand
      ell('metal', -0.78, 1.94, 0.2, 0.3, 0.25, 0.3, 'teapot');
      A(cone(0.09, 0.44, 14), 'metal', -0.78, 2.14, 0.52, -0.95, 0, 0, 1, 1, 1, 'teapot-spout');
      ell('accent', -0.78, 2.32, 0.72, 0.05, 0.05, 0.05, 'teapot-muzzle-glow');
      A(torus(0.16, 0.032, 8, 22, Math.PI), 'trim', -0.78, 1.98, -0.14, 0, Math.PI / 2,
        -Math.PI / 2, 1, 1, 1, 'teapot-handle');
      A(lathe([[0.16, 0], [0.18, 0.05], [0.1, 0.12], [0.03, 0.16]], 20), 'trim',
        -0.78, 2.16, 0.2, 0, 0, 0, 1, 1, 1, 'teapot-lid');
      A(lathe([[0.05, 0], [0.1, 0.03], [0.11, 0.12]], 20), 'pale', 0.83, 0.96, 0.52,
        0, 0, 0, 1, 1, 1, 'teacup');
      A(torus(0.055, 0.014, 6, 18, Math.PI), 'pale', 0.95, 1.02, 0.52, 0, 0,
        -Math.PI / 2, 1, 1, 1, 'teacup-handle');
      break;
    }
    case 'queen-of-hearts-eye': { // The Red Queen — crowned heart, HOVER boss
      A(suitGeo('heart', 0.52), 'heart', 0, 1.52, 0, 0, 0, 0, 1, 1, 2.4, 'heart-body');
      ell('heart', 0, 1.36, -0.06, 0.44, 0.42, 0.3, 'heart-mass');
      eyeBall(0, 1.62, 0.34, 0.19, 'eye', 'queen-eye');
      ell('body-dark', 0, 1.86, 0.36, 0.22, 0.07, 0.1, 'angry-brow', [0, 0, 0.12]);
      // gown-cloak below the heart
      A(lathe([[0.08, 0], [0.34, 0.3], [0.48, 0.68], [0.4, 1.0], [0.24, 1.18]], 30),
        'cloth', 0, 0.3, -0.1, 0.05, 0, 0, 1, 1, 0.9, 'gown');
      tendrils('cloth', 0, 0.66, -0.1, 6, 0.36, 0.4);
      // crown
      A(lathe([[0.3, 0], [0.34, 0.12], [0.3, 0.26]], 24), 'trim', 0, 2.06, 0,
        0, 0, 0.06, 1, 1, 1, 'crown');
      const crownPoints = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        crownPoints.push([cone(0.06, 0.28, 10), Math.cos(a) * 0.29, 2.44,
          Math.sin(a) * 0.29, Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18]);
      }
      addBatch(m, 'accent', 'crown-points', crownPoints);
      A(suitGeo('heart', 0.12), 'heart', 0, 2.2, 0.32, 0, 0, 0, 1, 1, 1, 'crown-heart');
      for (const sx of [-1, 1]) { // sceptre arms
        limb('heart', [sx * 0.42, 1.6, 0.1], [sx * 0.74, 1.34, 0.34], 0.1, 0.075, 'arm');
        ell('pale', sx * 0.77, 1.3, 0.4, 0.1, 0.09, 0.11, 'hand');
        limb('trim', [sx * 0.77, 1.06, 0.4], [sx * 0.8, 1.72, 0.44], 0.03, 0.03, 'sceptre');
        A(suitGeo(sx < 0 ? 'spade' : 'heart', 0.11), sx < 0 ? 'dark' : 'eye',
          sx * 0.81, 1.86, 0.45, 0, 0, 0, 1, 1, 1, 'sceptre-top');
      }
      // orbiting playing cards
      const suits = ['spade', 'heart', 'diamond', 'club'];
      suits.forEach((suit, i) => {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const x = Math.cos(a) * 0.92, y = 1.52 + Math.sin(a) * 0.3, z = Math.sin(a) * 0.7;
        A(box(0.32, 0.46, 0.03), 'pale', x, y, z, 0, -a + Math.PI / 2, 0.15,
          1, 1, 1, 'orbit-card');
        A(suitGeo(suit, 0.1), i % 2 ? 'eye' : 'dark',
          x + Math.sin(-a + Math.PI / 2) * 0.035, y,
          z + Math.cos(-a + Math.PI / 2) * 0.035, 0, -a + Math.PI / 2, 0.15,
          1, 1, 1, `orbit-${suit}`);
      });
      A(torus(0.8, 0.028, 8, 40), 'trim', 0, 1.52, 0, Math.PI / 2.5, 0.3, 0,
        1, 1, 1, 'orbit-ring');
      break;
    }
    case 'card-knight-sentry': { // living playing card in armour
      // flat rounded card torso — flat IS the design, edges trimmed round
      A(box(0.72, 1.06, 0.09), 'pale', 0, 1.32, 0, 0, 0, 0, 1, 1, 1, 'card-torso');
      for (const [x, y, w, h] of [[0, 0.52, 0.74, 0.06], [0, -0.52, 0.74, 0.06],
          [-0.36, 0, 0.06, 1.06], [0.36, 0, 0.06, 1.06]])
        A(capsule(0.032, Math.max(w, h) - 0.06, 10), 'trim', x, 1.32 + y, 0.02,
          0, 0, w > h ? Math.PI / 2 : 0, 1, 1, 1, 'card-border');
      A(suitGeo('spade', 0.24), 'eye', 0, 1.48, 0.07, 0, 0, 0, 1, 1, 1, 'chest-spade');
      ['heart', 'diamond', 'club'].forEach((suit, i) =>
        A(suitGeo(suit, 0.08), i % 2 ? 'dark' : 'eye', -0.2 + i * 0.2, 1.02, 0.07,
          0, 0, 0, 1, 1, 1, `chest-${suit}`));
      ell('body-dark', 0, 0.74, 0, 0.34, 0.18, 0.2, 'hips');
      for (const sx of [-1, 1]) {
        limb('body', [sx * 0.18, 0.72, 0], [sx * 0.22, 0.38, 0.04], 0.11, 0.09, 'thigh');
        limb('trim', [sx * 0.22, 0.38, 0.04], [sx * 0.22, 0.1, 0], 0.085, 0.07, 'greave');
        ell('dark', sx * 0.22, 0.06, 0.12, 0.11, 0.06, 0.2, 'foot');
        ell('accent', sx * 0.22, 0.4, 0.14, 0.07, 0.08, 0.05, 'knee-gem');
        ell('trim', sx * 0.46, 1.78, 0, 0.21, 0.17, 0.21, 'pauldron');
        A(suitGeo(sx < 0 ? 'heart' : 'diamond', 0.09), 'eye', sx * 0.48, 1.82, 0.18,
          -0.3, sx * 0.3, 0, 1, 1, 1, 'pauldron-suit');
      }
      limb('body', [-0.46, 1.7, 0], [-0.64, 1.36, 0.26], 0.1, 0.085, 'shield-arm');
      limb('body', [0.46, 1.7, 0], [0.62, 1.42, 0.34], 0.1, 0.085, 'lance-arm');
      // card shield + lance with pennant
      A(box(0.58, 0.88, 0.06), 'pale', -0.7, 1.24, 0.44, 0.05, 0.35, 0, 1, 1, 1, 'card-shield');
      A(suitGeo('spade', 0.2), 'eye', -0.7, 1.36, 0.5, 0.05, 0.35, 0, 1, 1, 1, 'shield-spade');
      A(suitGeo('heart', 0.09), 'dark', -0.86, 0.94, 0.54, 0.05, 0.35, 0, 1, 1, 1, 'shield-heart');
      limb('metal', [0.62, 1.42, 0.34], [0.68, 1.56, 1.5], 0.035, 0.028, 'lance');
      A(cone(0.07, 0.38, 14), 'accent', 0.69, 1.57, 1.68, Math.PI / 2, 0, 0, 1, 1, 1, 'lance-tip');
      A(clothPanel(0.3, 0.52, 12, 10, 0.035), 'cloth', 0.6, 1.72, 1.0, 0.4, 0.2, 0,
        1, 1, 1, 'lance-pennant');
      // crested helm
      ell('dark', 0, 2.04, 0.02, 0.22, 0.24, 0.23, 'head');
      A(lathe([[0.26, 0], [0.28, 0.12], [0.22, 0.3], [0.1, 0.42]], 24), 'trim',
        0, 2.1, 0, 0, 0, 0, 1, 1, 1, 'helm');
      ell('eye', 0, 2.06, 0.22, 0.16, 0.035, 0.05, 'visor-slit');
      ell('accent', 0, 2.5, -0.06, 0.04, 0.16, 0.3, 'helm-crest', [-0.2, 0, 0]);
      A(clothPanel(0.72, 1.1, 16, 12, 0.05), 'cloth', 0, 1.24, -0.34, 0.12, 0, 0,
        1, 1, 1, 'cape');
      break;
    }
    case 'dreamworld-wraith': { // tall masked reaper, HOVER, lantern
      A(lathe([[0.05, 0], [0.26, 0.34], [0.4, 0.86], [0.38, 1.3], [0.27, 1.62],
        [0.15, 1.8]], 30), 'cloth', 0, 0.34, -0.05, 0.05, 0, 0, 1, 1, 0.9, 'cloak');
      tendrils('cloth', 0, 0.68, -0.05, 7, 0.3, 0.44);
      ell('body', 0, 1.88, 0.04, 0.28, 0.32, 0.26, 'shoulders');
      A(lathe([[0.3, 0], [0.34, 0.18], [0.27, 0.46], [0.13, 0.66], [0.02, 0.76]], 26),
        'body', 0, 1.96, -0.05, -0.16, 0, 0, 1, 1, 1, 'hood');
      // white mask, X eyes
      ell('pale', 0, 2.16, 0.18, 0.2, 0.26, 0.14, 'mask');
      for (const sx of [-1, 1]) for (const r of [Math.PI / 4, -Math.PI / 4])
        A(capsule(0.02, 0.11, 8), 'accent', sx * 0.09, 2.24, 0.31, 0, 0,
          r + Math.PI / 2, 1, 1, 0.6, 'x-eye');
      ell('dark', 0, 2.0, 0.31, 0.07, 0.018, 0.03, 'mask-mouth', [0, 0, 0.15]);
      for (const sx of [-1, 1]) {
        limb('cloth', [sx * 0.26, 1.92, 0.04], [sx * 0.52, 1.5, 0.18], 0.085, 0.06, 'upper-arm');
        limb('body-dark', [sx * 0.52, 1.5, 0.18], [sx * 0.58, 1.08, 0.4], 0.055, 0.04, 'forearm');
        clawHand('dark', sx * 0.59, 1.02, 0.46, 1.1);
        for (let i = 0; i < 2; i++)
          ell('accent', sx * (0.32 + i * 0.13), 1.78 - i * 0.3, -0.38,
            0.05, 0.32 - i * 0.07, 0.14, 'echo-fin', [0.7, 0, sx * 0.45]);
      }
      // lantern in the right claw
      A(torus(0.11, 0.018, 8, 20, Math.PI), 'trim', 0.59, 1.06, 0.52, 0, 0.3, 0,
        1, 1, 1, 'lantern-handle');
      A(lathe([[0.16, 0], [0.18, 0.06], [0.1, 0.14], [0.03, 0.18]], 18), 'dark',
        0.59, 0.94, 0.52, 0, 0, 0, 1, 1, 1, 'lantern-cap');
      ell('accent', 0.59, 0.8, 0.52, 0.12, 0.15, 0.12, 'lantern-glow');
      A(lathe([[0.14, 0], [0.16, 0.05], [0.08, 0.1]], 18), 'dark', 0.59, 0.6, 0.52,
        Math.PI, 0, 0, 1, 1, 1, 'lantern-base');
      orbitShards('accent', 1.86, 0.68, 6, 0.05);
      break;
    }
    default:
      ell('body', 0, 1.2, 0, 0.42, 0.55, 0.36, 'torso');
      ell('dark', 0, 1.95, 0, 0.28, 0.28, 0.28, 'head');
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* Props — origin at base centre, +Y up.                               */
/* ------------------------------------------------------------------ */
export const PROPS = [
  {id: 'void-crystal', name: 'Void Crystal'}, {id: 'burrow-mushroom', name: 'Burrow Mushroom'},
  {id: 'clock-gear', name: 'Clock Gear'}, {id: 'jump-pad', name: 'Jump Pad'},
  {id: 'dream-cell', name: 'Dream Cell Crate'}, {id: 'lantern-post', name: 'Lantern Post'},
];

function propMaterials(m) {
  m.mat('dark', '#1a1030', {metallic: 0.4, roughness: 0.52});
  m.mat('rubber', '#100c1c', {metallic: 0.05, roughness: 0.92});
  m.mat('metal', '#9aa3b8', {metallic: 0.92, roughness: 0.3});
  m.mat('bone', '#e8dcc0', {metallic: 0.05, roughness: 0.72});
  m.mat('trim', '#c9973f', {metallic: 0.9, roughness: 0.26, clearcoat: 0.5});
  for (const [name, hex] of [['pink', '#ff2d95'], ['cyan', '#22d3ee'],
      ['gold', '#ffc440'], ['green', '#78ffaa']])
    m.mat(name, hex, {emissive: hex, emissiveIntensity: 1.7, metallic: 0.15,
      roughness: 0.35, clearcoat: 0.6});
}

function buildProp(prop) {
  const m = new Model(`prop:${prop.id}`, {category: 'prop', origin: 'base', forward: '+Z'});
  propMaterials(m);
  const A = (...a) => m.add(...a);
  m.group('body');
  switch (prop.id) {
    case 'void-crystal': {
      m.mat('crystal', '#6d3aa8', {metallic: 0.15, roughness: 0.18, alpha: 0.88,
        clearcoat: 1, clearcoatRoughness: 0.1, emissive: '#6d3aa8',
        emissiveIntensity: 0.35});
      A(rockGeo(0.62, 3), 'dark', 0, 0.36, 0, 0, 0.4, 0, 1.15, 0.55, 1.15, 'base-rock');
      A(crystalGeo(0.34, 1.85, 6), 'crystal', 0, 0.18, 0, 0, 0.3, 0.06, 1, 1, 1, 'main-shard');
      A(crystalGeo(0.22, 1.15, 6), 'crystal', 0.44, 0.12, 0.2, 0, 0, -0.32, 1, 1, 1, 'side-shard');
      A(crystalGeo(0.17, 0.95, 6), 'cyan', -0.42, 0.1, -0.14, 0, 0, 0.38, 1, 1, 1, 'glow-shard');
      const shards = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        shards.push([crystalGeo(0.07, 0.34 + (i % 3) * 0.1, 5),
          Math.cos(a) * 0.58, 0.07, Math.sin(a) * 0.58, Math.sin(a) * 0.35, a,
          -Math.cos(a) * 0.35]);
      }
      m.group('detail');
      addBatch(m, 'crystal', 'base-shards', shards);
      A(torus(0.52, 0.022, 8, 36), 'cyan', 0, 1.05, 0, Math.PI / 2.25, 0.3, 0,
        1, 1, 1, 'orbit-ring');
      A(torus(0.78, 0.018, 6, 40), 'pink', 0, 0.03, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'rune-ring');
      const glyphs = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        glyphs.push([box(0.05, 0.015, 0.11), Math.cos(a) * 0.78, 0.04,
          Math.sin(a) * 0.78, 0, -a, 0]);
      }
      addBatch(m, 'cyan', 'rune-glyphs', glyphs);
      break;
    }
    case 'burrow-mushroom': {
      m.mat('stem', '#e8dcc0', {metallic: 0.05, roughness: 0.82, sheen: '#78ffaa'});
      m.mat('cap', '#2c8a5e', {metallic: 0.05, roughness: 0.68, clearcoat: 0.35,
        sheen: '#78ffaa', sheenRoughness: 0.6});
      A(lathe([[0.36, 0], [0.3, 0.18], [0.21, 0.55], [0.2, 0.9], [0.27, 1.08]], 28),
        'stem', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'stem');
      A(sphere(0.88, 24, 14, Math.PI * 0.52), 'cap', 0, 1.06, 0, 0, 0, 0, 1, 0.78, 1, 'cap');
      A(torus(0.72, 0.045, 8, 30), 'bone', 0, 1.08, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'gills');
      const spots = [];
      for (const a of [0.3, 1.4, 2.5, 3.7, 4.8, 5.7])
        spots.push([sphere(0.11, 10, 8), Math.cos(a) * 0.58, 1.44, Math.sin(a) * 0.58,
          0, 0, 0, 1, 0.55, 1]);
      m.group('detail');
      addBatch(m, 'green', 'cap-spots', spots);
      const babyStems = [], babyCaps = [], grass = [], orbs = [];
      for (let i = 0; i < 5; i++) {
        const a = i * 1.35 + 0.5, r = 0.72 + (i % 2) * 0.22;
        const x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.24 + (i % 3) * 0.09;
        babyStems.push([cylinder(0.045, 0.07, h, 12), x, h / 2, z]);
        babyCaps.push([sphere(0.15, 14, 9, Math.PI * 0.55), x, h, z, 0, 0, 0, 1, 0.75, 1]);
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + hash3(i, 2, 3) * 0.3;
        const r = 0.55 + hash3(i, 5, 1) * 0.55;
        const gh = 0.34 + hash3(i, 7, 7) * 0.2;
        grass.push([cone(0.035, gh, 6),
          Math.cos(a) * r, gh / 2 + 0.02, Math.sin(a) * r, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]);
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.1;
        orbs.push([sphere(0.045, 10, 8), Math.cos(a) * 0.62, 0.55 + (i % 3) * 0.3,
          Math.sin(a) * 0.62]);
      }
      addBatch(m, 'stem', 'baby-stems', babyStems);
      addBatch(m, 'cap', 'baby-caps', babyCaps);
      addBatch(m, 'cap', 'grass-blades', grass);
      addBatch(m, 'green', 'spore-orbs', orbs);
      A(rockGeo(0.3, 7), 'dark', -0.62, 0.2, 0.42, 0, 1.2, 0, 1, 0.6, 1, 'base-rock');
      break;
    }
    case 'clock-gear': {
      A(gearGeo(0.82, 12, 0.17, 0.14), 'trim', 0, 0.95, 0, 0, 0, 0, 1, 1, 1, 'gear');
      A(gearGeo(0.46, 10, 0.12, 0.15), 'metal', 0.62, 0.52, -0.22, 0, 0, 0.4, 1, 1, 1, 'side-gear');
      const spokes = [];
      for (let i = 0; i < 4; i++)
        spokes.push([box(1.28, 0.1, 0.1), 0, 0.95, 0.02, 0, 0, (i / 4) * Math.PI]);
      m.group('detail');
      addBatch(m, 'trim', 'spokes', spokes);
      A(lathe([[0.24, -0.16], [0.27, -0.08], [0.2, 0.02], [0.24, 0.12], [0.16, 0.18]], 24),
        'dark', 0, 0.95, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'hub');
      A(octahedron(0.13), 'gold', 0, 0.95, 0.2, 0, 0, 0, 1, 1, 0.55, 'hub-gem');
      const rivets = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        rivets.push([octahedron(0.035), Math.cos(a) * 0.62, 0.95 + Math.sin(a) * 0.62, 0.11]);
      }
      addBatch(m, 'dark', 'rim-rivets', rivets);
      for (const sx of [-1, 1])
        A(box(0.12, 0.62, 0.3), 'dark', sx * 0.42, 0.35, -0.05, 0, 0, sx * 0.18,
          1, 1, 1, 'stand-leg');
      A(box(1.15, 0.1, 0.52), 'dark', 0, 0.05, -0.05, 0, 0, 0, 1, 1, 1, 'stand-base');
      A(box(1.2, 0.04, 0.56), 'trim', 0, 0.12, -0.05, 0, 0, 0, 1, 1, 1, 'stand-trim');
      break;
    }
    case 'jump-pad': {
      A(lathe([[1.0, 0], [1.02, 0.06], [0.92, 0.14], [0.8, 0.2], [0.62, 0.22]], 40),
        'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'pad-base');
      A(torus(0.78, 0.05, 10, 40), 'cyan', 0, 0.21, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'pad-ring');
      A(cylinder(0.55, 0.6, 0.07, 36), 'cyan', 0, 0.2, 0, 0, 0, 0, 1, 1, 1, 'pad-core');
      m.group('detail');
      for (const r of [Math.PI / 4, -Math.PI / 4])
        A(box(0.62, 0.035, 0.11), 'pink', 0, 0.25, 0, 0, r, 0, 1, 1, 1, 'pad-x');
      const chevrons = [], lights = [], vents = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        chevrons.push([cone(0.09, 0.26, 4), Math.cos(a) * 0.68, 0.32, Math.sin(a) * 0.68,
          0, -a, 0]);
        lights.push([sphere(0.045, 10, 8), Math.cos(a + 0.39) * 0.94, 0.12,
          Math.sin(a + 0.39) * 0.94]);
        vents.push([box(0.16, 0.05, 0.03), Math.cos(a) * 0.99, 0.07,
          Math.sin(a) * 0.99, 0, -a + Math.PI / 2, 0]);
      }
      addBatch(m, 'pink', 'pad-chevrons', chevrons);
      addBatch(m, 'gold', 'pad-lights', lights);
      addBatch(m, 'rubber', 'pad-vents', vents);
      A(torus(0.34, 0.025, 8, 30), 'pink', 0, 0.26, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'core-ring');
      break;
    }
    case 'dream-cell': {
      m.mat('crate', '#3b3554', {metallic: 0.35, roughness: 0.55, clearcoat: 0.35});
      m.mat('crate-dark', '#241d3d', {metallic: 0.4, roughness: 0.6});
      A(box(1.0, 0.1, 1.0), 'dark', 0, 0.05, 0, 0, 0, 0, 1, 1, 1, 'plinth');
      A(frustumBox(0.84, 0.84, 0.76, 0.76, 0.78), 'crate', 0, 0.49, 0, 0, 0, 0,
        1, 1, 1, 'crate');
      const posts = [], rivets = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        posts.push([box(0.1, 0.84, 0.1), sx * 0.39, 0.5, sz * 0.39]);
        for (const y of [0.22, 0.5, 0.78])
          rivets.push([octahedron(0.028), sx * 0.43, y, sz * 0.43]);
      }
      m.group('detail');
      addBatch(m, 'trim', 'corner-posts', posts);
      addBatch(m, 'dark', 'crate-rivets', rivets);
      A(box(0.88, 0.09, 0.88), 'trim', 0, 0.92, 0, 0, 0, 0, 1, 1, 1, 'lid-rim');
      A(box(0.7, 0.07, 0.7), 'crate-dark', 0, 0.99, 0, 0, Math.PI / 4, 0, 1, 1, 1, 'lid-plate');
      for (const sz of [-1, 1]) for (const r of [Math.PI / 4, -Math.PI / 4])
        A(box(0.46, 0.085, 0.04), 'pink', 0, 0.5, sz * 0.43, 0, 0, r, 1, 1, 1, 'x-mark');
      for (const sx of [-1, 1]) {
        A(torus(0.13, 0.025, 8, 20, Math.PI), 'metal', sx * 0.46, 0.55, 0,
          0, Math.PI / 2, -Math.PI / 2, 1, 1, 1, 'side-handle');
        A(box(0.04, 0.3, 0.5), 'crate-dark', sx * 0.42, 0.5, 0, 0, 0, 0, 1, 1, 1, 'side-panel');
      }
      A(crystalGeo(0.13, 0.42, 6), 'cyan', 0, 1.0, 0, 0, 0.4, 0, 1, 1, 1, 'cell-shard');
      A(torus(0.24, 0.02, 8, 26), 'pink', 0, 1.22, 0, Math.PI / 2.4, 0.3, 0,
        1, 1, 1, 'shard-ring');
      break;
    }
    case 'lantern-post': {
      m.mat('glass', '#ffc440', {emissive: '#ffc440', emissiveIntensity: 1.5,
        alpha: 0.72, metallic: 0.05, roughness: 0.15, clearcoat: 1});
      A(lathe([[0.34, 0], [0.36, 0.07], [0.24, 0.16], [0.12, 0.3], [0.07, 0.55],
        [0.055, 1.2], [0.075, 1.62], [0.055, 2.05], [0.09, 2.18]], 26),
        'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'post');
      for (const y of [0.62, 1.24, 1.86])
        A(torus(0.085, 0.022, 8, 20), 'trim', 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'post-ring');
      m.group('lantern');
      const cage = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        cage.push([box(0.045, 0.46, 0.045), sx * 0.17, 2.42, sz * 0.17]);
      addBatch(m, 'dark', 'lantern-cage', cage);
      A(box(0.42, 0.05, 0.42), 'dark', 0, 2.2, 0, 0, 0, 0, 1, 1, 1, 'lantern-base');
      A(sphere(0.16, 20, 16), 'glass', 0, 2.42, 0, 0, 0, 0, 1, 1.2, 1, 'lantern-glass');
      A(octahedron(0.07), 'gold', 0, 2.42, 0, 0, 0, 0, 1, 1.6, 1, 'lantern-flame');
      A(lathe([[0.34, 0], [0.3, 0.06], [0.16, 0.2], [0.05, 0.3]], 4),
        'trim', 0, 2.65, 0, 0, Math.PI / 4, 0, 1, 1, 1, 'lantern-roof');
      A(octahedron(0.055), 'pink', 0, 3.02, 0, 0, 0, 0, 1, 1.5, 1, 'finial');
      m.group('detail');
      A(cylinder(0.025, 0.025, 0.62, 12), 'dark', 0.31, 1.98, 0, 0, 0, Math.PI / 2,
        1, 1, 1, 'sign-arm');
      A(box(0.44, 0.3, 0.04), 'dark', 0.42, 1.74, 0, 0, 0, 0, 1, 1, 1, 'hanging-sign');
      for (const r of [Math.PI / 4, -Math.PI / 4])
        A(box(0.26, 0.045, 0.025), 'pink', 0.42, 1.74, 0.035, 0, 0, r, 1, 1, 1, 'sign-x');
      for (const x of [0.28, 0.56])
        A(cylinder(0.01, 0.01, 0.14, 8), 'metal', x, 1.94, 0, 0, 0, 0, 1, 1, 1, 'sign-chain');
      A(sphere(0.09, 14, 12), 'glass', -0.34, 1.86, 0, 0, 0, 0, 1, 1.15, 1, 'side-lantern');
      A(cylinder(0.02, 0.02, 0.4, 10), 'dark', -0.18, 2.02, 0, 0, 0, Math.PI / 2.3,
        1, 1, 1, 'side-arm');
      break;
    }
    default:
      A(box(0.6, 0.6, 0.6), 'dark', 0, 0.3, 0, 0, 0, 0, 1, 1, 1, 'crate');
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* Banners — store banners as standing GLB props (pole + draped cloth  */
/* + emblem). Origin at base centre, +Z front, ~2.85 m tall.           */
/* ------------------------------------------------------------------ */
const BANNER_CLOTH = {
  'bn-x': '#3b1d5e', 'bn-void': '#141038', 'bn-burrow': '#123324',
  'bn-clock': '#3d2810', 'bn-royal': '#4a1030', 'bn-wake': '#0f3448',
};
function buildBanner(banner) {
  const clothHex = BANNER_CLOTH[banner.id] ?? '#2c1a4e';
  const m = new Model(`banner:${banner.id}`, {category: 'banner', origin: 'base', forward: '+Z'});
  propMaterials(m);
  m.mat('cloth', clothHex, {metallic: 0.05, roughness: 0.86, sheen: banner.accent,
    sheenRoughness: 0.5, doubleSided: true});
  m.mat('cloth-dark', shadeHex(clothHex, 0.6), {metallic: 0.05, roughness: 0.9,
    doubleSided: true});
  m.mat('accent', banner.accent, {emissive: banner.accent, emissiveIntensity: 1.5,
    metallic: 0.15, roughness: 0.35, clearcoat: 0.6});
  const A = (...a) => m.add(...a);
  m.group('stand');
  A(lathe([[0.38, 0], [0.4, 0.06], [0.26, 0.14], [0.13, 0.26], [0.09, 0.4]], 26),
    'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'base');
  A(cylinder(0.035, 0.045, 2.55, 16), 'dark', 0, 1.45, -0.06, 0, 0, 0, 1, 1, 1, 'pole');
  A(cylinder(0.028, 0.028, 1.16, 14), 'trim', 0, 2.54, 0, 0, 0, Math.PI / 2, 1, 1, 1, 'crossbar');
  for (const sx of [-1, 1]) {
    A(sphere(0.055, 12, 10), 'trim', sx * 0.6, 2.54, 0, 0, 0, 0, 1, 1, 1, 'crossbar-cap');
    A(tube([[sx * 0.56, 2.52, -0.02], [sx * 0.34, 2.3, -0.08], [0, 2.18, -0.06]],
      0.012, 8, 18), 'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'guy-rope');
  }
  A(octahedron(0.075), 'accent', 0, 2.82, -0.06, 0, 0, 0, 1, 1.7, 1, 'finial');
  A(torus(0.07, 0.02, 8, 18), 'trim', 0, 0.52, -0.06, Math.PI / 2, 0, 0, 1, 1, 1, 'pole-ring');
  m.group('cloth');
  A(cylinder(0.055, 0.055, 0.96, 16), 'cloth-dark', 0, 2.5, 0, 0, 0, Math.PI / 2,
    1, 1, 1, 'cloth-sleeve');
  A(clothPanel(0.94, 1.38, 20, 16, 0.045), 'cloth', 0, 1.78, 0.01, 0, 0, 0,
    1, 1, 1, 'banner-cloth');
  const border = [];
  for (const [x, y, w, h] of [[0, 2.42, 0.9, 0.045], [0, 1.14, 0.9, 0.045],
      [-0.44, 1.78, 0.045, 1.32], [0.44, 1.78, 0.045, 1.32]])
    border.push([box(w, h, 0.02), x, y, 0.065]);
  addBatch(m, 'trim', 'cloth-border', border);
  const tassels = [];
  for (let i = 0; i < 9; i++)
    tassels.push([cone(0.032, 0.14, 8), -0.4 + i * 0.1, 1.02,
      0.03 + Math.sin(i * 1.2) * 0.03, Math.PI, 0, 0]);
  addBatch(m, 'trim', 'tassels', tassels);
  m.group('emblem');
  const ez = 0.1, ey = 1.88;
  switch (banner.id) {
    case 'bn-void':
      A(sphere(0.21, 22, 16), 'accent', 0, ey + 0.08, ez, 0, 0, 0, 1, 1, 0.45, 'planet');
      A(torus(0.34, 0.028, 8, 32), 'trim', 0, ey + 0.08, ez, Math.PI / 2.3, 0, -0.25,
        1, 1, 1, 'planet-ring');
      { const grid = [];
        for (let i = 0; i < 4; i++)
          grid.push([box(0.62 - i * 0.08, 0.018, 0.02), 0, ey - 0.34 - i * 0.09, ez]);
        addBatch(m, 'accent', 'grid-horizon', grid); }
      break;
    case 'bn-burrow':
      A(cylinder(0.09, 0.14, 0.34, 14), 'bone', 0, ey - 0.28, ez, 0, 0, 0, 1, 1, 0.5, 'mushroom-stem');
      A(sphere(0.34, 22, 12, Math.PI * 0.55), 'accent', 0, ey - 0.08, ez, 0, 0, 0,
        1, 0.8, 0.45, 'mushroom-cap');
      { const spots = [];
        for (const [x, y] of [[-0.16, 0.08], [0.05, 0.16], [0.2, 0.02]])
          spots.push([sphere(0.05, 10, 8), x, ey + y, ez + 0.1, 0, 0, 0, 1, 1, 0.5]);
        addBatch(m, 'bone', 'cap-spots', spots); }
      break;
    case 'bn-clock':
      A(gearGeo(0.32, 11, 0.05), 'trim', 0, ey, ez, 0, 0, 0, 1, 1, 1, 'gear-emblem');
      A(octahedron(0.1), 'accent', 0, ey, ez + 0.05, 0, 0, 0, 1, 1, 0.6, 'gear-core');
      A(gearGeo(0.17, 9, 0.04), 'accent', 0.3, ey - 0.34, ez, 0, 0, 0.4, 1, 1, 1, 'small-gear');
      break;
    case 'bn-royal':
      A(suitGeo('spade', 0.27), 'accent', 0, ey - 0.02, ez, 0, 0, 0, 1, 1, 1, 'spade-emblem');
      { const points = [];
        for (let i = -2; i <= 2; i++)
          points.push([cone(0.045, 0.16, 4), i * 0.13, ey + 0.44, ez]);
        addBatch(m, 'trim', 'crown-points', points); }
      A(box(0.62, 0.07, 0.03), 'trim', 0, ey + 0.34, ez, 0, 0, 0, 1, 1, 1, 'crown-band');
      break;
    case 'bn-wake':
      for (let i = 0; i < 3; i++)
        A(torus(0.3 - i * 0.07, 0.03, 8, 26, Math.PI), 'accent', 0, ey - 0.3 + i * 0.17, ez,
          0, 0, 0, 1, 1, 1, 'wave-emblem');
      A(sphere(0.13, 18, 14), 'gold', 0, ey + 0.34, ez, 0, 0, 0, 1, 1, 0.45, 'sun');
      break;
    default: // bn-x
      for (const r of [Math.PI / 4, -Math.PI / 4])
        A(box(0.72, 0.13, 0.04), 'accent', 0, ey, ez, 0, 0, r, 1, 1, 1, 'x-emblem');
      A(torus(0.42, 0.03, 8, 36), 'trim', 0, ey, ez - 0.02, 0, 0, 0, 1, 1, 1, 'x-ring');
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* Terrain / asset props — arena dressing at architectural scale.      */
/* Origin at base centre, +Z front.                                    */
/* ------------------------------------------------------------------ */
export const TERRAIN_PROPS = [
  {id: 'void-monolith', name: 'Void Monolith', world: 'void'},
  {id: 'void-crystal-cluster', name: 'Void Crystal Cluster', world: 'void'},
  {id: 'burrow-root-arch', name: 'Burrow Root Arch', world: 'burrow'},
  {id: 'burrow-canopy-mushroom', name: 'Burrow Canopy Mushroom', world: 'burrow'},
  {id: 'clock-brass-pillar', name: 'Clock Brass Pillar', world: 'clock'},
  {id: 'clock-gear-arch', name: 'Clock Gear Arch', world: 'clock'},
  {id: 'dream-gate', name: 'Dream Gate', world: 'void'},
  {id: 'chaos-coin', name: 'Chaos Coin', world: 'clock'},
];

function buildTerrain(prop, world) {
  const m = new Model(`terrain:${prop.id}`, {category: 'terrain', origin: 'base', forward: '+Z'});
  propMaterials(m);
  const [trimHex, accentHex] = world.trim;
  m.mat('body', world.block, {metallic: 0.3, roughness: 0.58, clearcoat: 0.3});
  m.mat('body-dark', shadeHex(world.block, 0.5), {metallic: 0.35, roughness: 0.64});
  m.mat('accent', accentHex, {emissive: accentHex, emissiveIntensity: 1.6,
    metallic: 0.15, roughness: 0.35, clearcoat: 0.6});
  m.mat('world-trim', trimHex, {metallic: 0.8, roughness: 0.3, clearcoat: 0.5});
  m.mat('bark', '#4a3620', {metallic: 0.05, roughness: 0.9, sheen: '#78ffaa'});
  m.mat('leaf', '#2c8a5e', {metallic: 0.05, roughness: 0.8, sheen: '#78ffaa',
    doubleSided: true});
  m.mat('crystal', '#6d3aa8', {metallic: 0.15, roughness: 0.18, alpha: 0.9,
    clearcoat: 1, emissive: '#6d3aa8', emissiveIntensity: 0.4});
  const A = (...a) => m.add(...a);
  m.group('body');
  switch (prop.id) {
    case 'void-monolith': {
      A(frustumBox(1.25, 0.62, 0.92, 0.46, 3.5), 'body', 0, 1.79, 0, 0, 0, 0.03,
        1, 1, 1, 'slab');
      A(box(1.7, 0.28, 1.15), 'body-dark', 0, 0.14, 0, 0, 0.12, 0, 1, 1, 1, 'plinth');
      m.group('detail');
      const glyphs = [], edges = [];
      for (let i = 0; i < 12; i++)
        glyphs.push([box(0.09 + (i % 3) * 0.07, 0.045, 0.03),
          -0.28 + (i % 3) * 0.28, 3.05 - Math.floor(i / 3) * 0.42, 0.3 - Math.floor(i / 3) * 0.02]);
      for (const sx of [-1, 1])
        edges.push([box(0.05, 3.3, 0.05), sx * 0.52, 1.78, 0.26, 0, 0, sx * -0.045]);
      addBatch(m, 'accent', 'code-glyphs', glyphs);
      addBatch(m, 'world-trim', 'edge-trim', edges);
      A(octahedron(0.2), 'accent', 0, 3.78, 0, 0, 0.4, 0, 0.8, 1.7, 0.8, 'apex-shard');
      const rocks = [], shards = [];
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + 0.4;
        rocks.push([rockGeo(0.34, i + 2), Math.cos(a) * 0.95, 0.27, Math.sin(a) * 0.7,
          0, a, 0, 1, 0.6, 1]);
        shards.push([octahedron(0.09), Math.cos(a * 2) * 0.85, 1.4 + i * 0.42,
          Math.sin(a * 2) * 0.55, 0, a, 0, 0.7, 1.9, 0.7]);
      }
      addBatch(m, 'dark', 'base-rocks', rocks);
      addBatch(m, 'accent', 'floating-shards', shards);
      break;
    }
    case 'void-crystal-cluster': {
      A(rockGeo(0.95, 5), 'dark', 0, 0.45, 0, 0, 0.7, 0, 1.25, 0.42, 1.25, 'base-rock');
      const crystals = [
        [0.42, 2.5, 0, 0, 0.05], [0.3, 1.8, 0.62, 0.3, -0.3], [0.26, 1.45, -0.6, -0.2, 0.36],
        [0.2, 1.1, 0.35, -0.55, -0.18], [0.17, 0.9, -0.4, 0.5, 0.22]];
      crystals.forEach(([r, h, x, z, tilt], i) =>
        A(crystalGeo(r, h, 6), i % 2 ? 'cyan' : 'crystal', x, 0.12, z, 0, i * 0.7, tilt,
          1, 1, 1, 'crystal'));
      m.group('detail');
      const small = [];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        small.push([crystalGeo(0.09, 0.45 + (i % 3) * 0.16, 5),
          Math.cos(a) * 1.0, 0.08, Math.sin(a) * 1.0, Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4]);
      }
      addBatch(m, 'crystal', 'small-crystals', small);
      A(torus(1.25, 0.025, 8, 44), 'pink', 0, 0.04, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'rune-ring');
      A(torus(0.85, 0.03, 8, 38), 'cyan', 0, 1.5, 0, Math.PI / 2.3, 0.4, 0, 1, 1, 1, 'orbit-ring');
      break;
    }
    case 'burrow-root-arch': {
      for (const sx of [-1, 1]) {
        A(tube([[sx * 1.55, 0.2, 0], [sx * 1.45, 1.1, 0.08], [sx * 1.15, 2.2, -0.05],
          [sx * 0.55, 2.95, 0], [0, 3.15, 0]], 0.21, 12, 36), 'bark', 0, 0, 0, 0, 0, 0,
          1, 1, 1, 'root-leg');
        A(tube([[sx * 1.55, 0.25, 0.3], [sx * 1.9, 0.18, 0.75], [sx * 2.15, 0.12, 1.1]],
          0.11, 10, 20), 'bark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'root-foot');
        A(tube([[sx * 1.4, 1.5, 0.16], [sx * 1.05, 2.35, 0.3], [sx * 0.4, 3.0, 0.22]],
          0.045, 8, 26), 'leaf', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'vine');
      }
      m.group('detail');
      const leaves = [], mushrooms = [], caps = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 13) * Math.PI;
        leaves.push([octahedron(0.16), Math.cos(a) * 1.35, 2.55 + Math.sin(a) * 0.72,
          (hash3(i, 3, 9) - 0.5) * 0.5, 0, i, 0.6, 1, 1.7, 0.35]);
      }
      for (let i = 0; i < 6; i++) {
        const sx = i % 2 ? 1 : -1, x = sx * (1.25 + (i % 3) * 0.28), z = 0.45 - (i % 3) * 0.3;
        mushrooms.push([cylinder(0.05, 0.075, 0.3, 12), x, 0.15, z]);
        caps.push([sphere(0.17, 14, 9, Math.PI * 0.55), x, 0.3, z, 0, 0, 0, 1, 0.75, 1]);
      }
      addBatch(m, 'leaf', 'canopy-leaves', leaves);
      addBatch(m, 'bone', 'mushroom-stems', mushrooms);
      addBatch(m, 'leaf', 'mushroom-caps', caps);
      A(cylinder(0.012, 0.012, 0.5, 8), 'dark', 0, 2.88, 0, 0, 0, 0, 1, 1, 1, 'lantern-chain');
      A(sphere(0.17, 16, 12), 'gold', 0, 2.5, 0, 0, 0, 0, 1, 1.15, 1, 'hanging-lantern');
      A(cone(0.24, 0.18, 8), 'bark', 0, 2.72, 0, 0, 0, 0, 1, 1, 1, 'lantern-cap');
      break;
    }
    case 'burrow-canopy-mushroom': {
      m.mat('stem', '#e8dcc0', {metallic: 0.05, roughness: 0.82, sheen: '#78ffaa'});
      A(lathe([[0.62, 0], [0.5, 0.35], [0.34, 1.1], [0.32, 1.85], [0.46, 2.2]], 30),
        'stem', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'stem');
      A(sphere(1.55, 28, 16, Math.PI * 0.52), 'leaf', 0, 2.14, 0, 0, 0, 0, 1, 0.72, 1, 'canopy-cap');
      A(torus(1.28, 0.07, 8, 36), 'bone', 0, 2.18, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'gills');
      m.group('detail');
      const spots = [], grass = [], orbs = [], roots = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 0.85, r = 0.55 + (i % 3) * 0.34;
        spots.push([sphere(0.17, 12, 9), Math.cos(a) * r, 3.06 - r * 0.28,
          Math.sin(a) * r, 0, 0, 0, 1, 0.5, 1]);
      }
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + hash3(i, 1, 4) * 0.25;
        const r = 0.8 + hash3(i, 6, 2) * 0.8;
        const gh = 0.5 + hash3(i, 8, 8) * 0.3;
        grass.push([cone(0.05, gh, 6),
          Math.cos(a) * r, gh / 2 + 0.02, Math.sin(a) * r, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]);
      }
      for (let i = 0; i < 8; i++) {
        const a = i * 0.9;
        orbs.push([sphere(0.06, 10, 8), Math.cos(a) * 1.05, 0.8 + (i % 4) * 0.45,
          Math.sin(a) * 1.05]);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        roots.push([tube([[Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4],
          [Math.cos(a) * 0.85, 0.18, Math.sin(a) * 0.85],
          [Math.cos(a) * 1.25, 0.09, Math.sin(a) * 1.25]], 0.09, 8, 18), 0, 0, 0]);
      }
      addBatch(m, 'green', 'cap-spots', spots);
      addBatch(m, 'leaf', 'grass-blades', grass);
      addBatch(m, 'green', 'spore-orbs', orbs);
      addBatch(m, 'bark', 'root-flares', roots);
      break;
    }
    case 'clock-brass-pillar': {
      A(lathe([[0.78, 0], [0.82, 0.12], [0.6, 0.3], [0.46, 0.55], [0.42, 1.4],
        [0.46, 2.2], [0.58, 2.55], [0.66, 2.78], [0.5, 2.95]], 32),
        'body', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'pillar');
      for (const y of [0.62, 1.45, 2.28])
        A(torus(0.47, 0.045, 10, 30), 'world-trim', 0, y, 0, Math.PI / 2, 0, 0,
          1, 1, 1, 'pillar-ring');
      m.group('detail');
      A(gearGeo(0.44, 11, 0.09), 'world-trim', 0, 3.28, 0.1, 0, 0, 0, 1, 1, 1, 'capital-gear');
      A(octahedron(0.13), 'accent', 0, 3.28, 0.2, 0, 0, 0, 1, 1, 0.6, 'gear-core');
      const rivets = [], flutes = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        rivets.push([octahedron(0.04), Math.cos(a) * 0.72, 0.2, Math.sin(a) * 0.72]);
        flutes.push([box(0.045, 1.55, 0.045), Math.cos(a) * 0.45, 1.45, Math.sin(a) * 0.45,
          0, -a, 0]);
      }
      addBatch(m, 'world-trim', 'base-rivets', rivets);
      addBatch(m, 'body-dark', 'pillar-flutes', flutes);
      A(tube([[0.5, 0.25, 0.25], [0.66, 1.1, 0.32], [0.58, 2.0, 0.28], [0.42, 2.7, 0.2]],
        0.045, 10, 30), 'world-trim', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'side-pipe');
      A(cylinder(0.09, 0.09, 0.22, 16), 'metal', 0.62, 1.55, 0.3, 0, 0, Math.PI / 2,
        1, 1, 1, 'valve');
      A(gearGeo(0.14, 8, 0.04), 'accent', 0.76, 1.55, 0.3, 0, Math.PI / 2, 0,
        1, 1, 1, 'valve-wheel');
      break;
    }
    case 'clock-gear-arch': {
      for (const sx of [-1, 1]) {
        A(lathe([[0.52, 0], [0.55, 0.1], [0.38, 0.32], [0.32, 1.2], [0.36, 2.1],
          [0.46, 2.45]], 26), 'body', sx * 1.35, 0, 0, 0, 0, 0, 1, 1, 1, 'arch-pillar');
        A(gearGeo(0.34, 10, 0.08), 'world-trim', sx * 1.35, 1.55, 0.36, 0, 0, sx * 0.3,
          1, 1, 1, 'pillar-gear');
      }
      A(box(3.3, 0.42, 0.62), 'body', 0, 2.66, 0, 0, 0, 0, 1, 1, 1, 'arch-beam');
      A(box(3.42, 0.1, 0.7), 'world-trim', 0, 2.92, 0, 0, 0, 0, 1, 1, 1, 'beam-trim');
      m.group('detail');
      A(gearGeo(0.68, 13, 0.13), 'world-trim', 0, 3.42, 0, 0, 0, 0, 1, 1, 1, 'crown-gear');
      A(octahedron(0.17), 'accent', 0, 3.42, 0.12, 0, 0, 0, 1, 1, 0.6, 'crown-core');
      for (const sx of [-1, 1])
        A(gearGeo(0.3, 9, 0.08), 'metal', sx * 0.95, 3.18, -0.05, 0, 0, sx * 0.5,
          1, 1, 1, 'side-gear');
      const rivets = [];
      for (let i = 0; i < 9; i++)
        rivets.push([octahedron(0.04), -1.45 + i * 0.36, 2.66, 0.34]);
      addBatch(m, 'accent', 'beam-rivets', rivets);
      A(cylinder(0.014, 0.014, 0.55, 8), 'dark', 0, 2.18, 0, 0, 0, 0, 1, 1, 1, 'lantern-chain');
      A(sphere(0.19, 16, 12), 'gold', 0, 1.78, 0, 0, 0, 0, 1, 1.15, 1, 'hanging-lantern');
      A(cone(0.27, 0.2, 8), 'dark', 0, 2.02, 0, 0, 0, 0, 1, 1, 1, 'lantern-cap');
      break;
    }
    case 'dream-gate': {
      m.mat('portal', accentHex, {emissive: accentHex, emissiveIntensity: 1.1,
        alpha: 0.42, metallic: 0.05, roughness: 0.12, clearcoat: 1, doubleSided: true});
      for (const sx of [-1, 1]) {
        A(frustumBox(0.62, 0.7, 0.44, 0.52, 3.1), 'body', sx * 1.25, 1.58, 0,
          0, 0, sx * -0.04, 1, 1, 1, 'gate-pillar');
        A(crystalGeo(0.16, 0.72, 6), 'crystal', sx * 1.25, 3.08, 0, 0, 0.4, sx * 0.12,
          1, 1, 1, 'pillar-crystal');
        A(box(0.9, 0.22, 1.0), 'body-dark', sx * 1.25, 0.11, 0, 0, 0, 0, 1, 1, 1, 'pillar-base');
      }
      A(torus(1.25, 0.14, 12, 40, Math.PI), 'body', 0, 3.05, 0, 0, 0, 0, 1, 1, 1, 'gate-arch');
      A(torus(1.08, 0.045, 8, 40, Math.PI), 'accent', 0, 3.05, 0.1, 0, 0, 0, 1, 1, 1, 'arch-glow');
      m.group('detail');
      A(cylinder(1.02, 1.02, 0.045, 40), 'portal', 0, 1.82, -0.04, Math.PI / 2, 0, 0,
        1, 1, 1.35, 'portal-disc');
      A(torus(0.72, 0.03, 8, 36), 'pink', 0, 1.82, 0.04, 0, 0, 0, 1, 1.35, 1, 'portal-ring');
      for (const r of [Math.PI / 4, -Math.PI / 4])
        A(box(0.85, 0.1, 0.035), 'pink', 0, 1.82, 0.07, 0, 0, r, 1, 1, 1, 'portal-x');
      const steps = [], glyphs = [];
      for (let i = 0; i < 3; i++)
        steps.push([box(2.5 - i * 0.4, 0.13, 0.55), 0, 0.065 + i * 0.12, 0.72 - i * 0.24]);
      for (const sx of [-1, 1]) for (let i = 0; i < 5; i++)
        glyphs.push([box(0.16 - (i % 2) * 0.05, 0.04, 0.03), sx * 1.25,
          0.75 + i * 0.48, 0.34]);
      addBatch(m, 'body-dark', 'gate-steps', steps);
      addBatch(m, 'accent', 'pillar-glyphs', glyphs);
      break;
    }
    case 'chaos-coin': {
      A(lathe([[0.42, 0], [0.44, 0.06], [0.3, 0.14], [0.16, 0.26]], 26),
        'dark', 0, 0, 0, 0, 0, 0, 1, 1, 1, 'coin-stand');
      A(cylinder(0.035, 0.045, 0.42, 14), 'trim', 0, 0.42, -0.08, 0.18, 0, 0,
        1, 1, 1, 'coin-post');
      m.group('coin');
      A(cylinder(0.52, 0.52, 0.09, 40), 'trim', 0, 1.05, 0, Math.PI / 2, 0, 0,
        1, 1, 1, 'coin-disc');
      A(torus(0.52, 0.045, 10, 44), 'gold', 0, 1.05, 0, 0, 0, 0, 1, 1, 1, 'coin-rim');
      A(torus(0.4, 0.025, 8, 38), 'gold', 0, 1.05, 0.055, 0, 0, 0, 1, 1, 1, 'coin-ring');
      A(torus(0.4, 0.025, 8, 38), 'gold', 0, 1.05, -0.055, 0, 0, 0, 1, 1, 1, 'coin-ring');
      for (const sz of [-1, 1]) for (const r of [Math.PI / 4, -Math.PI / 4])
        A(box(0.62, 0.11, 0.035), 'pink', 0, 1.05, sz * 0.06, 0, 0, r, 1, 1, 1, 'coin-x');
      const studs = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        studs.push([octahedron(0.04), Math.cos(a) * 0.52, 1.05 + Math.sin(a) * 0.52, 0]);
      }
      m.group('detail');
      addBatch(m, 'gold', 'rim-studs', studs);
      A(torus(0.68, 0.02, 8, 40), 'cyan', 0, 0.04, 0, Math.PI / 2, 0, 0, 1, 1, 1, 'rune-ring');
      break;
    }
    default:
      A(rockGeo(0.6, 1), 'dark', 0, 0.3, 0, 0, 0, 0, 1, 0.7, 1, 'rock');
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* Emit everything + manifest + generated TS + public sync.            */
/* ------------------------------------------------------------------ */
function main() {
  const syncPublic = !process.argv.includes('--no-public');
  // 0.24.22 Mila media: voice MP3s + face-plate JPGs ride git as .b64 text
  // (snapshot push is UTF-8 only) and decode into public/ at build time so
  // git-based web deploys include them.
  if (syncPublic) {
    const mediaDir = join(ROOT, 'assets/authored/mila-media');
    if (existsSync(mediaDir)) for (const name of readdirSync(mediaDir)) {
      const m = name.match(/^(voice|face)--(.+)\.b64$/);
      if (!m) continue;
      const dest = join(ROOT, 'apps/game/public',
        m[1] === 'voice' ? 'voice/mila' : 'brand/mila-faces', m[2]);
      mkdirSync(dirname(dest), {recursive: true});
      writeFileSync(dest, Buffer.from(
        readFileSync(join(mediaDir, name), 'utf8'), 'base64'));
    }
    // 0.24.28 castle bridge-thud MP3s: same text-only push constraint;
    // .mp3.gz.b64 sits alongside in public/sfx/card-castle/ and decodes
    // over the .mp3 at build time (encoded form canonical, like GLBs).
    const sfxDir = join(ROOT, 'apps/game/public/sfx/card-castle');
    if (existsSync(sfxDir)) for (const name of readdirSync(sfxDir)) {
      if (!name.endsWith('.mp3.gz.b64')) continue;
      writeFileSync(join(sfxDir, name.slice(0, -'.gz.b64'.length)),
        gunzipSync(Buffer.from(
          readFileSync(join(sfxDir, name), 'utf8'), 'base64')));
    }
  }
  const manifest = {
    version: 2,
    generatedBy: 'tools/generate-assets.mjs',
    quality: 'AAA-attempt procedural (chamfered/lathed/extruded/cloth/tube ' +
      'geometry, PBR + emissive-strength/clearcoat/sheen, vertex-colour AO, ' +
      'procedural UVs, named group hierarchy; no sculpt/textures/rig)',
    note: 'Paths are relative to assets/models/ (source) and served from models/ ' +
      'under the app base URL. Replace a .glb with a same-named export to swap ' +
      'art — see README.md. Canonical tables (operators/weapons/weaponLooks/' +
      'enemies/props) are the 39 runtime assets; banners/terrain/extras are ' +
      'supplemental GLBs with the same swap contract, not yet wired into the ' +
      'runtime loader tables. counts.total is the canonical 39; ' +
      'counts.grandTotal includes supplemental.',
    operators: {}, weapons: {}, weaponLooks: {}, enemies: {}, props: {},
    banners: {}, terrain: {},
    extras: {limitedOperators: {}, wonderlandEnemies: {}, skinOperators: {}, weaponViews: {}, packWeapons: {}, wonderlandProps: {}, operatorPreviews: {}, milaProps: {}},
    assets: {},
  };
  const written = [];
  const emit = (category, id, model, meta = {}, assetKey = null) => {
    const rel = `${category}/${id}.glb`;
    mkdirSync(join(MODELS, category), {recursive: true});
    const buf = model.toGlb();
    writeFileSync(join(MODELS, rel), buf);
    written.push({id, rel, bytes: buf.length, ...model.stats});
    if (assetKey) manifest.assets[assetKey] = rel;
    return {...meta, path: rel, url: `models/${rel}`, bytes: buf.length,
      triangles: model.stats.triangles, vertices: model.stats.vertices,
      parts: model.stats.parts, materials: model.stats.materials,
      bounds: model.stats.bounds};
  };

  /* Authored (Blender) override: assets/authored/<id>.glb (or .glb.b64,
   * binary can't ride the GitHub connector push) wins over the procedural
   * build and is never regenerated away — Mad Hatter v3, Wonderland rigs,
   * xfactor-stock operator, cheshire-hq, neon-royal-teapot. Returns the
   * manifest entry, or null when no authored file exists yet (caller
   * falls back to the procedural emit, so code paths work pre-model). */
  const emitAuthored = (category, id, meta, assetKey) => {
    const authored = join(ROOT, 'assets/authored', `${id}.glb`);
    const authoredB64 = `${authored}.b64`;
    const authoredGzB64 = `${authored}.gz.b64`;
    // 0.18: Alice kits' .gz.b64 exceed the GitHub connector's request-body
    // limit (HTTP 413 at ~7.8 MB), so they ship split as
    // .gz.b64.part1/.part2/.part3 and are concatenated here. Parts win
    // over a whole .gz.b64 so a stale committed whole file can't shadow.
    const gzParts = [];
    for (let i = 1; existsSync(`${authoredGzB64}.part${i}`); i++)
      gzParts.push(`${authoredGzB64}.part${i}`);
    if (!existsSync(authored) && !existsSync(authoredB64)
        && !existsSync(authoredGzB64) && !gzParts.length) return null;
    const rel = `${category}/${id}.glb`;
    mkdirSync(join(MODELS, category), {recursive: true});
    // Encoded forms are canonical when present: binary .glb can't ride
    // connector snapshot pushes, so a stale committed .glb must not shadow
    // a newer .b64 / .gz.b64 (gz for models too large to push raw b64).
    const buf = gzParts.length
      ? gunzipSync(Buffer.from(
          gzParts.map((p) => readFileSync(p, 'utf8')).join(''), 'base64'))
      : existsSync(authoredGzB64)
      ? gunzipSync(Buffer.from(readFileSync(authoredGzB64, 'utf8'), 'base64'))
      : existsSync(authoredB64)
        ? Buffer.from(readFileSync(authoredB64, 'utf8'), 'base64')
        : readFileSync(authored);
    writeFileSync(join(MODELS, rel), buf);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString());
    let triangles = 0, vertices = 0;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    // Bounds through node transforms: meshopt-quantized GLBs store
    // POSITION in int16 space and carry the dequantize scale/offset on
    // the mesh node — raw accessor min/max would read ±32767.
    const nodeOfMesh = new Map();
    for (const node of gltf.nodes ?? [])
      if (node.mesh !== undefined && !nodeOfMesh.has(node.mesh))
        nodeOfMesh.set(node.mesh, node);
    const xform = (node, p) => {
      const s = node?.scale ?? [1, 1, 1], t = node?.translation ?? [0, 0, 0];
      const q = node?.rotation ?? [0, 0, 0, 1];
      const [x, y, z] = [p[0] * s[0], p[1] * s[1], p[2] * s[2]];
      const [qx, qy, qz, qw] = q;
      const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z;
      const iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
      return [ix * qw + iw * -qx + iy * -qz - iz * -qy + t[0],
        iy * qw + iw * -qy + iz * -qx - ix * -qz + t[1],
        iz * qw + iw * -qz + ix * -qy - iy * -qx + t[2]];
    };
    (gltf.meshes ?? []).forEach((mesh, meshIdx) => {
      const node = nodeOfMesh.get(meshIdx);
      for (const prim of mesh.primitives) {
        const acc = gltf.accessors[prim.attributes.POSITION];
        vertices += acc.count;
        triangles += (prim.indices !== undefined
          ? gltf.accessors[prim.indices].count : acc.count) / 3;
        // Normalized quantized POSITION: accessor min/max are raw ints;
        // the shader divides by the type max before the node transform.
        const normDiv = acc.normalized
          ? ({5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[acc.componentType] ?? 1)
          : 1;
        if (acc.min && acc.max)
          for (const cx of [acc.min[0] / normDiv, acc.max[0] / normDiv])
            for (const cy of [acc.min[1] / normDiv, acc.max[1] / normDiv])
              for (const cz of [acc.min[2] / normDiv, acc.max[2] / normDiv]) {
                const p = xform(node, [cx, cy, cz]);
                for (let i = 0; i < 3; i++) {
                  min[i] = Math.min(min[i], p[i]);
                  max[i] = Math.max(max[i], p[i]);
                }
              }
      }
    });
    // Meshopt-quantized SKINNED kits: dequantize lives in the inverse
    // bind matrices, so accessor bounds stay int16-absurd. Use bounds
    // measured through the runtime three.js loader (Dec 24 kits).
    const MEASURED_BOUNDS = {
      // 0.24.17 Chris v0.05: bind bbox x -0.386..0.358 / z -0.197..0.191
      // at authored 1.78m, scaled to the 1.70m game normalization.
      chris: {min: [-0.369, 0, -0.188], max: [0.342, 1.70, 0.183]},
      clock: {min: [-0.54, 0, -0.40], max: [0.54, 2.04, 0.43]}, // Gearbound v3
      'xfactor-stock': {min: [-0.686, 0, -0.20], max: [0.686, 1.80, 0.20]}, // B2 0.04
      'xfactor-alt': {min: [-0.620, 0, -0.238], max: [0.621, 1.80, 0.181]},
      // 0.24.19 new queen body (kit v0.01 LOD0 accessor bounds,
      // feet origin, 2.10m; Heartrend extends past this in poses).
      'red-queen': {min: [-0.733, 0, -0.610], max: [0.719, 2.10, 0.398]},
      // 0.24.23 normalized 1.0-tall kits, scaled in dummies.ts to
      // kit canon (hat top 1.85m / ear tips 2.05m).
      'mad-hatter-brute': {min: [-0.207, 0, -0.205], max: [0.212, 1, 0.204]},
      'march-hare': {min: [-0.329, 0, -0.129], max: [0.323, 1, 0.131]},
      // 0.24.27 Mischief kit v6 meshopt-quantized; body bounds from
      // the unquantized kit (1.707m incl. twin-tails, feet origin).
      gremlin: {min: [-0.636, 0, -0.202], max: [0.637, 1.707, 0.673]},
    };
    const absurd = !Number.isFinite(min[0])
      || max.some((v, i) => v - min[i] > 50)
      || min.some((v, i) => v === -1 && max[i] === 1) // quantized axis
      // 0.24.19 queen: Heartrend merged under WeaponSocket_L, so raw
      // bounds read the weapon's local space (y -1.19..1.21), not the
      // body. Measured body bounds win when a socket weapon dips low.
      || (MEASURED_BOUNDS[id] && min[1] < -0.5);
    const bounds = absurd && MEASURED_BOUNDS[id]
      ? {...MEASURED_BOUNDS[id],
        size: MEASURED_BOUNDS[id].max.map(
          (v, i) => v - MEASURED_BOUNDS[id].min[i])}
      : Number.isFinite(min[0])
        ? {min, max, size: max.map((v, i) => v - min[i])}
        : {min: [0, 0, 0], max: [0, 3.44, 0]};
    written.push({id, rel, bytes: buf.length, triangles, vertices,
      parts: gltf.meshes?.length ?? 0,
      materials: gltf.materials?.length ?? 0, bounds});
    if (assetKey) manifest.assets[assetKey] = rel;
    return {...meta, path: rel, url: `models/${rel}`, bytes: buf.length,
      triangles, vertices, parts: gltf.meshes?.length ?? 0,
      materials: gltf.materials?.length ?? 0, bounds, authored: true,
      animations: (gltf.animations ?? []).map((a) => a.name)};
  };

  for (const op of OPERATORS) {
    const meta = {name: op.name, kind: op.skin?.kind,
      origin: 'feet', forward: '+Z'};
    manifest.operators[op.id] =
      emitAuthored('operators', op.id, meta, `operator:${op.id}`) ??
      emit('operators', op.id, buildOperator(op), meta, `operator:${op.id}`);
  }
  for (const w of WEAPONS)
    manifest.weapons[w.id] =
      emitAuthored('weapons', w.id, {name: w.name, finish: 'standard',
        origin: 'grip', forward: '-Z'}, `weapon:${w.id}`) ??
      emit('weapons', w.id, buildWeapon(w, w.design),
        {name: w.name, finish: 'standard', origin: 'grip', forward: '-Z'},
        `weapon:${w.id}`);
  for (const look of LOOKS) {
    const w = WEAPONS.find((x) => x.id === look.weaponId);
    if (!w) throw new Error(`weapon look ${look.id} references unknown weapon ${look.weaponId}`);
    manifest.weaponLooks[look.id] = emit('weapons', look.id,
      buildWeapon(w, look.palette, look.finish, look.id),
      {name: look.name, weaponId: look.weaponId, finish: look.finish,
        origin: 'grip', forward: '-Z'}, `weaponLook:${look.id}`);
  }
  for (const enemy of ENEMIES) {
    const world = WORLDS.find((x) => x.id === enemy.level);
    manifest.enemies[enemy.id] = emit('enemies', enemy.id, buildEnemy(enemy, world),
      {name: enemy.name, level: enemy.level, role: enemy.role, motion: enemy.motion,
        origin: 'feet', forward: '+Z'}, `enemy:${enemy.id}`);
  }
  for (const prop of PROPS)
    manifest.props[prop.id] = emit('props', prop.id, buildProp(prop),
      {name: prop.name, origin: 'base', forward: '+Z'}, `prop:${prop.id}`);

  /* Supplemental: banners + terrain/asset props + Wonderland/shared set. */
  for (const banner of BANNERS)
    manifest.banners[banner.id] = emit('props/banners', banner.id, buildBanner(banner),
      {name: banner.name, rarity: banner.rarity, origin: 'base', forward: '+Z'},
      `banner:${banner.id}`);
  for (const prop of TERRAIN_PROPS) {
    const world = WORLDS.find((x) => x.id === prop.world) ?? WORLDS[0];
    manifest.terrain[prop.id] = emit('props/terrain', prop.id, buildTerrain(prop, world),
      {name: prop.name, world: prop.world, origin: 'base', forward: '+Z'},
      `terrain:${prop.id}`);
  }
  const royal = OPERATORS.find((o) => o.id === 'royal');
  // 0.20: Gilded/Heart knight removed (Chris Xed them) — no limited
  // operator extra is generated; Shadow Spade is the knight.
  // 0.18 skin models: authored GLBs worn by an avatar skin, resolved
  // at runtime via manifest TABLES.skin (assets/manifest.ts).
  const spades = {...royal, id: 'card-knight-spades',
    name: 'Card Knight — Shadow Spade', c1: '#3a1a66', c2: '#07070c',
    accent: '#b45cff',
    skin: {...royal.skin, trim: '#b45cff', pattern: 'spade-shadow'}};
  manifest.extras.skinOperators[spades.id] =
    emitAuthored('operators', spades.id,
      {name: spades.name, kind: 'royal', origin: 'feet', forward: '+Z'},
      `skin:${spades.id}`) ??
    emit('operators', spades.id, buildOperator(spades),
      {name: spades.name, kind: 'royal', origin: 'feet', forward: '+Z'},
      `skin:${spades.id}`);
  // 0.24 Chris: Hearts incorporated — Crimson Heart base skin GLB.
  const hearts = emitAuthored('operators', 'card-knight-hearts',
    {name: 'Card Knight — Crimson Heart', kind: 'royal',
     origin: 'feet', forward: '+Z'}, 'skin:card-knight-hearts');
  if (hearts) manifest.extras.skinOperators['card-knight-hearts'] = hearts;
  // Dec 24 weapons pack v3 (nine) + limited v4 (Chrono/Void/Crown,
  // 0.24.4): FPS view GLBs (authored only), served beside the world
  // models; runtime via extras.weaponViews. All eleven are roster
  // weapons now, so world GLBs ride the weapons table above
  // (authored override) — no packWeapons extra needed.
  for (const id of ['pulse-rifle', 'scattergun', 'monolith-lance',
      'glitch-smg', 'echo-burst-rifle', 'comet-bazooka',
      'prism-beam', 'nightmare-sword', 'chrono-loom',
      'void-aquarium', 'crown-of-teeth']) {
    const view = emitAuthored('weapons', `${id}-view`,
      {name: `${id} viewmodel`, origin: 'grip', forward: '-Z'},
      `weaponView:${id}`);
    if (view) manifest.extras.weaponViews[id] = view;
  }
  // Dec 24: xFactor-2 v.03 alt skin (authored only; no procedural twin).
  // 0.24.22 Spunky Mila (Chris v4 kit): exactly 3 autonomous plush
  // GLBs, runtime via prop table (manifest.ts merges extras.milaProps).
  for (const id of ['mila-plush-cat', 'mila-plush-bear', 'mila-plush-star']) {
    const plush = emitAuthored('props', id,
      {name: id, origin: 'base', forward: '+Z'}, `prop:${id}`);
    if (plush) manifest.extras.milaProps[id] = plush;
  }
  const xfAlt = emitAuthored('operators', 'xfactor-alt',
    {name: 'xFactor — Alt v.03', kind: 'xfactor-stock', origin: 'feet',
      forward: '+Z'}, 'skin:xfactor-alt');
  if (xfAlt) manifest.extras.skinOperators['xfactor-alt'] = xfAlt;
  // Dec 24 Wonderland asset pack 0.1.3 (Chris): mushroom/castle/cage
  // LOD1 authored props, runtime via terrain table (manifest.ts).
  for (const id of ['wonderland-mushroom', 'wonderland-castle',
      'wonderland-cage', 'wonderland-gate',
      'wonderland-tea-party', 'wonderland-tea-cups',
      // 0.24.12 dark-gothic castle shell (Chris Dec 25): exterior/
      // hall LOD1+LOD2 fused static, causeway LOD0 (drawbridge
      // clips) + LOD2; anchor (0,0,-56), +Z front.
      'wonderland-castle-exterior-lod0', 'wonderland-castle-exterior',
      'wonderland-castle-exterior-lod2', 'wonderland-castle-hall-lod0',
      'wonderland-castle-hall', 'wonderland-castle-hall-lod2',
      'wonderland-castle-causeway', 'wonderland-castle-causeway-lod2',
      // 0.24.28 castle pack v0.4.0 final pass: same 8 shell ids
      // re-exported (lifted stone, cloth banners, heart pulse)
      // plus animated drawbridge LOD0/1/2 (lower/raise clips).
      'wonderland-castle-drawbridge-lod0',
      'wonderland-castle-drawbridge',
      'wonderland-castle-drawbridge-lod2']) {
    const prop = emitAuthored('props/terrain', id,
      {name: id, origin: 'base', forward: '-Z'}, `terrain:${id}`);
    if (prop) manifest.extras.wonderlandProps[id] = prop;
  }
  // 0.24.10 Gearbound v3 (Chris Dec 24): rigged 16-clip kit with
  // separated Gear Repeater replaces playable clock.glb outright;
  // draft1 fused preview retired (docs/GEARBOUND-V3-0.24.10.md).
  for (const enemy of WONDERLAND_ENEMIES) {
    const meta = {name: enemy.name, level: enemy.level, role: enemy.role,
      motion: enemy.motion, origin: 'feet', forward: '+Z'};
    manifest.extras.wonderlandEnemies[enemy.id] =
      emitAuthored('enemies', enemy.id, meta, `enemy:${enemy.id}`) ??
      emit('enemies', enemy.id, buildEnemy(enemy, enemy.palette), meta,
        `enemy:${enemy.id}`);
  }

  const canonical = Object.keys(manifest.operators).length +
    Object.keys(manifest.weapons).length + Object.keys(manifest.weaponLooks).length +
    Object.keys(manifest.enemies).length + Object.keys(manifest.props).length;
  manifest.counts = {operators: Object.keys(manifest.operators).length,
    weapons: Object.keys(manifest.weapons).length,
    weaponLooks: Object.keys(manifest.weaponLooks).length,
    enemies: Object.keys(manifest.enemies).length,
    props: Object.keys(manifest.props).length,
    banners: Object.keys(manifest.banners).length,
    terrain: Object.keys(manifest.terrain).length,
    extras: Object.keys(manifest.extras.limitedOperators).length +
      Object.keys(manifest.extras.wonderlandEnemies).length +
      Object.keys(manifest.extras.skinOperators).length +
      Object.keys(manifest.extras.weaponViews).length +
      Object.keys(manifest.extras.packWeapons).length +
      Object.keys(manifest.extras.wonderlandProps).length +
      Object.keys(manifest.extras.operatorPreviews).length,
    total: canonical, grandTotal: written.length};
  writeFileSync(join(MODELS, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  const tsDir = join(ROOT, 'apps/game/src/assets');
  mkdirSync(tsDir, {recursive: true});
  writeFileSync(join(tsDir, 'manifest.generated.ts'),
    `// GENERATED by tools/generate-assets.mjs — do not edit by hand.\n` +
    `// Regenerate: node tools/generate-assets.mjs\n` +
    `export const ASSET_MANIFEST = ${JSON.stringify(manifest, null, 2)} as const;\n` +
    `export type AssetManifest = typeof ASSET_MANIFEST;\n`);

  if (syncPublic) {
    // Copy every generated GLB; prune only stale .glb files (never wipe
    // the whole tree — a hand-dropped swap or README must survive).
    const keep = new Set(written.map((w) => w.rel));
    // Sculta-authored props (tools/asset-sculta-props.mjs) are canonical
    // in assets/models/props/sculta — keep + sync them, never prune.
    const scultaDir = join(MODELS, 'props/sculta');
    if (existsSync(scultaDir)) for (const n of readdirSync(scultaDir))
      if (n.endsWith('.glb')) keep.add(`props/sculta/${n}`);
    const prune = (dir, prefix = '') => {
      if (!existsSync(dir)) return;
      for (const name of readdirSync(dir)) {
        const rel = prefix ? `${prefix}/${name}` : name;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) prune(full, rel);
        else if (name.endsWith('.glb') && !keep.has(rel)) rmSync(full);
      }
    };
    prune(PUBLIC_MODELS);
    for (const {rel} of written) {
      mkdirSync(join(PUBLIC_MODELS, dirname(rel)), {recursive: true});
      copyFileSync(join(MODELS, rel), join(PUBLIC_MODELS, rel));
    }
    for (const rel of keep) if (rel.startsWith('props/sculta/')) {
      mkdirSync(join(PUBLIC_MODELS, dirname(rel)), {recursive: true});
      copyFileSync(join(MODELS, rel), join(PUBLIC_MODELS, rel));
    }
    copyFileSync(join(MODELS, 'manifest.json'), join(PUBLIC_MODELS, 'manifest.json'));
  }
  const totalKb = Math.round(written.reduce((a, w) => a + w.bytes, 0) / 1024);
  const totalTris = written.reduce((a, w) => a + w.triangles, 0);
  console.log(`generated ${written.length} GLBs (${totalKb} KiB, ${totalTris} tris) ` +
    `canonical=${manifest.counts.total} operators=${manifest.counts.operators} ` +
    `weapons=${manifest.counts.weapons} looks=${manifest.counts.weaponLooks} ` +
    `enemies=${manifest.counts.enemies} props=${manifest.counts.props} ` +
    `banners=${manifest.counts.banners} terrain=${manifest.counts.terrain} ` +
    `extras=${manifest.counts.extras}${syncPublic ? ' + public sync' : ''}`);
  for (const w of written)
    console.log(`  ${w.rel}  ${w.bytes}B  ${w.triangles} tris  ${w.parts} parts  ` +
      `bounds y ${w.bounds.min[1]}..${w.bounds.max[1]}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
