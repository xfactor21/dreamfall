import {describe, expect, it} from 'vitest';
import * as THREE from 'three';
import {
  collectEnemyParts, animateEnemyParts, resetEnemyParts,
  classifyEnemyPart, getEnemySkin, disposeEnemySkin,
  ENEMY_CLIP_NAMES, type EnemyAnimPart,
} from './enemyRig';
import {proceduralEnemy, ENEMY_VISUALS} from '../assets/fallback';
import {Dummies} from '../bots/dummies';

const skinnedVisual = (enemyId: string) => {
  const visual = new THREE.Group();
  visual.add(proceduralEnemy(enemyId));
  const parts = collectEnemyParts(visual);
  return {visual, parts, rig: getEnemySkin(visual)!};
};
const part = (parts: EnemyAnimPart[], kind: string, name?: string) =>
  parts.find((p) => p.kind === kind && (!name || p.name === name))!;
const input = (over: Partial<Parameters<typeof animateEnemyParts>[1]> = {}) => ({
  speed: 0, phase: 0, t: 0, dt: 1 / 60, state: 'engage', ...over,
});

/** Full weight audit: finite, normalised, valid indices, <=2 influences.
 *  Plain accumulation (expect() per vertex times out at ~60k verts). */
function auditWeights(visual: THREE.Group, stride = 1) {
  let vertices = 0, smooth = 0, violations = 0;
  visual.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const pos = o.geometry.attributes.position!;
    const idx = o.geometry.attributes.skinIndex!;
    const wgt = o.geometry.attributes.skinWeight!;
    if (!idx || !wgt) { violations++; return; }
    const boneCount = o.skeleton.bones.length;
    for (let i = 0; i < pos.count; i += stride) {
      vertices++;
      let sum = 0, influences = 0;
      for (let k = 0; k < 4; k++) {
        const w = wgt.getComponent(i, k);
        if (!Number.isFinite(w)) violations++;
        sum += w;
        if (w > 0.001) {
          influences++;
          if (idx.getComponent(i, k) >= boneCount) violations++;
        }
      }
      if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) ||
          !Number.isFinite(pos.getZ(i))) violations++;
      if (Math.abs(sum - 1) > 0.001) violations++;
      if (influences < 1 || influences > 2) violations++;
      if (influences === 2) smooth++;
    }
  });
  expect(violations).toBe(0);
  return {vertices, smooth};
}

describe('enemy skeletal skinning (pass 1)', () => {
  it('builds a bone hierarchy + merged SkinnedMeshes for cog-sentry', () => {
    const visual = new THREE.Group();
    visual.add(proceduralEnemy('cog-sentry'));
    let sourceMeshes = 0;
    visual.traverse((o) => { if (o instanceof THREE.Mesh) sourceMeshes++; });
    const before = new THREE.Box3().setFromObject(visual);
    const parts = collectEnemyParts(visual);
    const rig = getEnemySkin(visual)!;
    expect(rig).toBeDefined();
    expect(rig.bones.length).toBeGreaterThan(10);
    expect(rig.root.name).toBe('eb-torso');
    expect(rig.root).toBeInstanceOf(THREE.Bone);
    // every rendered mesh is skinned + bound to the one skeleton
    let meshes = 0;
    visual.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        meshes++;
        expect(o).toBeInstanceOf(THREE.SkinnedMesh);
        expect((o as THREE.SkinnedMesh).skeleton).toBe(rig.skeleton);
        expect(o.userData.ownGeometry).toBe(true);
        expect(o.userData.parts.length).toBeGreaterThan(0);
      }
    });
    expect(meshes).toBe(rig.meshes.length);
    expect(meshes).toBeLessThan(sourceMeshes); // material merging cut draws
    expect(rig.stats.sourceMeshes).toBe(sourceMeshes);
    // hierarchy: shin inherits thigh, paw inherits shin, head/arms torso
    const thigh = part(parts, 'leg', 'thigh');
    const shin = part(parts, 'leg', 'shin');
    const paw = part(parts, 'paw', 'foot');
    expect(shin.o.parent).toBe(thigh.o);
    expect(paw.o.parent).toBe(shin.o);
    expect(part(parts, 'head').o.parent).toBe(rig.root);
    expect(part(parts, 'arm', 'lance-arm').o.parent).toBe(rig.root);
    expect(part(parts, 'eye').o.parent).toBe(part(parts, 'head').o);
    // rest bounds preserved (bind pose == baked geometry; baked AABB
    // is exact where the pre-skin rotated-box AABB overestimates)
    const after = new THREE.Box3().setFromObject(visual);
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(Math.abs(after.min[axis] - before.min[axis])).toBeLessThan(0.08);
      expect(Math.abs(after.max[axis] - before.max[axis])).toBeLessThan(0.08);
    }
    // source part names preserved for lookups/hit metadata
    const names = rig.meshes.flatMap((m) => m.userData.parts as string[]);
    expect(names).toContain('thigh');
    expect(names).toContain('lance-shaft'); // unclassified, attached to arm
    expect(names).toContain('torso');
  });

  it('smooth multi-bone weights near joints, normalised, max 2 influences', () => {
    const {visual, rig} = skinnedVisual('cog-sentry');
    const {vertices, smooth} = auditWeights(visual);
    expect(vertices).toBe(rig.stats.vertices);
    expect(smooth).toBeGreaterThan(100); // real joint blending, not rigid
    expect(rig.stats.smoothVertices).toBe(smooth);
  });

  it('classifies attachment guards correctly', () => {
    expect(classifyEnemyPart('rotor-arm')).toBeUndefined();
    expect(classifyEnemyPart('eye-socket')).toBeUndefined();
    expect(classifyEnemyPart('thread-tail')).toBe('tail');
    expect(classifyEnemyPart('void-face')).toBe('head');
    expect(classifyEnemyPart('gear-shield')).toBeUndefined();
    expect(classifyEnemyPart('rotor-lb')).toBe('rotor');
  });

  it('every archetype skins, merges and keeps valid weights', () => {
    const rows: string[] = [];
    for (const enemyId of Object.keys(ENEMY_VISUALS)) {
      const {visual, rig} = skinnedVisual(enemyId);
      expect(rig, enemyId).toBeDefined();
      expect(rig.bones.length, enemyId).toBeGreaterThan(1);
      expect(rig.stats.skinnedMeshes, enemyId)
        .toBeLessThan(rig.stats.sourceMeshes);
      expect(rig.stats.droppedMeshes, enemyId).toBe(0);
      const {smooth} = auditWeights(visual, 13);
      expect(smooth, enemyId).toBeGreaterThan(0);
      rows.push(`${enemyId}: ${rig.stats.sourceMeshes} meshes -> ` +
        `${rig.stats.skinnedMeshes} skinned, ${rig.stats.bones} bones, ` +
        `${rig.stats.vertices} verts, ${rig.stats.smoothVertices} smooth`);
    }
    console.info(rows.join('\n'));
  }, 20000); // loops every archetype (incl. cheshire-hq/teapot)

  it('shared GLB-master geometry is never mutated; collect is idempotent', () => {
    const visual = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.4, 1, 0.4);
    const snapshot = Float32Array.from(
      geo.attributes.position!.array as Float32Array);
    const leg = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    leg.name = 'thigh';
    leg.position.y = 0.5;
    leg.userData.sharedGeometry = true;
    visual.add(leg);
    const parts1 = collectEnemyParts(visual);
    expect(Array.from(geo.attributes.position!.array as Float32Array))
      .toEqual(Array.from(snapshot));
    const rig1 = getEnemySkin(visual);
    const parts2 = collectEnemyParts(visual);
    expect(parts2).toBe(parts1);
    expect(getEnemySkin(visual)).toBe(rig1);
  });
});

describe('enemy clips + mixer blending (pass 2)', () => {
  it('ships idle/walk/run/aim/fire/hit/death clips', () => {
    const {rig} = skinnedVisual('cog-sentry');
    for (const name of ENEMY_CLIP_NAMES) {
      expect(rig.clips[name], name).toBeInstanceOf(THREE.AnimationClip);
      expect(rig.clips[name].tracks.length, name).toBeGreaterThan(2);
    }
    expect(rig.clips.aim.blendMode).toBe(THREE.AdditiveAnimationBlendMode);
    expect(rig.clips.hit.blendMode).toBe(THREE.AdditiveAnimationBlendMode);
    expect(rig.clips.walk.blendMode).toBe(THREE.NormalAnimationBlendMode);
    expect(rig.clips.death.blendMode).toBe(THREE.NormalAnimationBlendMode);
  });

  it('clip playback moves bones; blend follows speed and gait phase', () => {
    const {parts, rig} = skinnedVisual('cog-sentry');
    const leg = part(parts, 'leg', 'thigh');
    animateEnemyParts(parts, input({speed: 0, t: 0.5}));
    expect(rig.weights().idle).toBeGreaterThan(0.9);
    animateEnemyParts(parts, input({speed: 2.4, phase: Math.PI / 2}));
    const back = leg.o.rotation.x;
    animateEnemyParts(parts, input({speed: 2.4, phase: Math.PI * 1.5}));
    const forward = leg.o.rotation.x;
    expect(back).toBeGreaterThan(0.3);
    expect(forward).toBeLessThan(-0.3);
    expect(Math.abs(back - forward)).toBeGreaterThan(0.5);
    expect(rig.weights().walk).toBeGreaterThan(0.7);
    animateEnemyParts(parts, input({speed: 5.2, phase: 0}));
    expect(rig.weights().run).toBeGreaterThan(0.8);
    expect(rig.weights().idle).toBeLessThan(0.05);
    // opposite legs counter-phase (3-legged cog: legs 0 and 1 oppose)
    const legs = parts.filter((p) => p.kind === 'leg' && p.name === 'thigh');
    animateEnemyParts(parts, input({speed: 2.4, phase: Math.PI / 2}));
    expect(Math.sign(legs[0]!.o.rotation.x))
      .not.toBe(Math.sign(legs[1]!.o.rotation.x));
  });

  it('aim raises arms; fire/hit additive layers move arm and head', () => {
    const aimed = skinnedVisual('cog-sentry');
    const armA = part(aimed.parts, 'arm', 'lance-arm');
    for (let i = 0; i < 30; i++)
      animateEnemyParts(aimed.parts, input({t: i / 60, aiming: true}));
    expect(aimed.rig.weights().aim).toBeGreaterThan(0.9);
    expect(armA.o.rotation.x).toBeLessThan(-0.35); // raised to aim
    expect(part(aimed.parts, 'eye').o.scale.x).toBeGreaterThan(1.15);

    const fired = skinnedVisual('cog-sentry');
    animateEnemyParts(fired.parts, input({fire: 1}));
    expect(fired.rig.weights().fire).toBe(1);
    expect(part(fired.parts, 'arm', 'lance-arm').o.rotation.x)
      .toBeGreaterThan(0.2); // recoil

    const hitRig = skinnedVisual('cog-sentry');
    animateEnemyParts(hitRig.parts, input({hit: 1}));
    expect(hitRig.rig.weights().hit).toBe(1);
    expect(Math.abs(part(hitRig.parts, 'head').o.rotation.y))
      .toBeGreaterThan(0.12); // flinch snap
  });

  it('death pose sprawls and drops the torso; reset revives to rest', () => {
    const {parts, rig} = skinnedVisual('cog-sentry');
    const torso = part(parts, 'torso');
    const arm = part(parts, 'arm', 'lance-arm');
    animateEnemyParts(parts,
      input({state: 'dead', death: 1, t: 1}));
    expect(rig.weights().death).toBe(1);
    expect(rig.weights().idle).toBe(0);
    expect(Math.abs(arm.o.rotation.z - arm.baseRot.z)).toBeGreaterThan(0.3);
    expect(torso.o.position.y).toBeLessThan(torso.basePos.y - 0.1);
    resetEnemyParts(parts);
    expect(torso.o.position.y).toBeCloseTo(torso.basePos.y, 5);
    expect(arm.o.rotation.z).toBeCloseTo(arm.baseRot.z, 5);
    animateEnemyParts(parts, input({speed: 0, t: 2}));
    expect(rig.weights().death).toBe(0);
    expect(rig.weights().idle).toBeGreaterThan(0.9);
  });

  it('special parts still animate on their bones', () => {
    // rotor spin + orbit gear (tick-drone fallback rotor groups)
    const tick = skinnedVisual('tick-drone');
    const rotor = part(tick.parts, 'rotor');
    const orbit = part(tick.parts, 'orbit');
    animateEnemyParts(tick.parts, input({t: 0.1}));
    const rotorY = rotor.o.rotation.y;
    animateEnemyParts(tick.parts, input({t: 0.2}));
    expect(rotor.o.rotation.y).toBeGreaterThan(rotorY + 0.5);
    expect(Math.abs(orbit.o.rotation.y)).toBeGreaterThan(0);
    expect(part(tick.parts, 'leg').o.parent).toBe(tick.rig.root);

    // wing flap (firefly-wisp, rear wings clustered per side)
    const fly = skinnedVisual('firefly-wisp');
    const wings = fly.parts.filter((p) => p.kind === 'wing');
    expect(wings).toHaveLength(2);
    animateEnemyParts(fly.parts, input({t: 0.1, speed: 3}));
    const flap0 = wings[0]!.o.rotation.z;
    animateEnemyParts(fly.parts, input({t: 0.25, speed: 3}));
    expect(Math.abs(wings[0]!.o.rotation.z - flap0)).toBeGreaterThan(0.2);

    // gear spin (cog-sentry chest-gear)
    const cog = skinnedVisual('cog-sentry');
    const gear = part(cog.parts, 'gear');
    animateEnemyParts(cog.parts, input({t: 1}));
    expect(Math.abs(gear.o.rotation.z)).toBeGreaterThan(0.5);

    // jaw opens when aiming (code-stalker), tail sways
    const stalker = skinnedVisual('code-stalker');
    animateEnemyParts(stalker.parts, input({t: 0.3}));
    const jawClosed = part(stalker.parts, 'jaw').o.rotation.x;
    animateEnemyParts(stalker.parts, input({t: 0.3, aiming: true}));
    expect(part(stalker.parts, 'jaw').o.rotation.x)
      .toBeGreaterThan(jawClosed + 0.15);
    animateEnemyParts(stalker.parts, input({t: 0.1}));
    const tail0 = part(stalker.parts, 'tail').o.rotation.z;
    animateEnemyParts(stalker.parts, input({t: 0.6}));
    expect(Math.abs(part(stalker.parts, 'tail').o.rotation.z - tail0))
      .toBeGreaterThan(0.05);

    // tendrils + fins (echo-wraith), pendulum bob (pendulum-brute)
    const wraith = skinnedVisual('echo-wraith');
    animateEnemyParts(wraith.parts, input({t: 0.1}));
    const tendril0 = part(wraith.parts, 'tendril').o.rotation.z;
    animateEnemyParts(wraith.parts, input({t: 0.5}));
    expect(Math.abs(part(wraith.parts, 'tendril').o.rotation.z - tendril0))
      .toBeGreaterThan(0.05);
    expect(wraith.parts.some((p) => p.kind === 'fin')).toBe(true);
    const brute = skinnedVisual('pendulum-brute');
    animateEnemyParts(brute.parts, input({t: 0.1}));
    const bob0 = part(brute.parts, 'pendulum').o.rotation.z;
    animateEnemyParts(brute.parts, input({t: 0.7}));
    expect(Math.abs(part(brute.parts, 'pendulum').o.rotation.z - bob0))
      .toBeGreaterThan(0.1);
  });
});

describe('enemy skin fallback + dispose (pass 3)', () => {
  it('single unclassified mesh gets a torso bone and clips', () => {
    const visual = new THREE.Group();
    const blob = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
      new THREE.MeshStandardMaterial({color: '#ff2d95'}));
    blob.name = 'mystery-blob';
    blob.position.y = 1;
    visual.add(blob);
    const parts = collectEnemyParts(visual);
    const rig = getEnemySkin(visual)!;
    expect(rig.bones).toHaveLength(1);
    expect(rig.meshes[0]).toBeInstanceOf(THREE.SkinnedMesh);
    expect(parts).toHaveLength(1);
    expect(parts[0]!.kind).toBe('torso');
    animateEnemyParts(parts, input({state: 'dead', death: 1, t: 1}));
    expect(parts[0]!.o.position.y).toBeLessThan(parts[0]!.basePos.y);
    auditWeights(visual);
  });

  it('empty visual returns no parts and animates safely', () => {
    const visual = new THREE.Group();
    const parts = collectEnemyParts(visual);
    expect(parts).toEqual([]);
    expect(getEnemySkin(visual)).toBeUndefined();
    animateEnemyParts(parts, input());
    resetEnemyParts(parts);
    disposeEnemySkin(visual);
  });

  it('multi-material mesh stays a separate skinned mesh', () => {
    const visual = new THREE.Group();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.clearGroups();
    geo.addGroup(0, 18, 0);
    geo.addGroup(18, 18, 1);
    const mesh = new THREE.Mesh(geo, [
      new THREE.MeshStandardMaterial({color: '#ff2d95'}),
      new THREE.MeshStandardMaterial({color: '#22d3ee'}),
    ]);
    mesh.name = 'head';
    mesh.position.y = 1.5;
    visual.add(mesh);
    collectEnemyParts(visual);
    const rig = getEnemySkin(visual)!;
    expect(rig.meshes).toHaveLength(1);
    expect(Array.isArray(rig.meshes[0]!.material)).toBe(true);
    auditWeights(visual);
  });

  it('dispose releases the rig, is idempotent, animate becomes a no-op', () => {
    const {visual, parts, rig} = skinnedVisual('cog-sentry');
    animateEnemyParts(parts, input({speed: 3, phase: 1, t: 0.5}));
    disposeEnemySkin(visual);
    expect(rig.isDisposed).toBe(true);
    expect(getEnemySkin(visual)).toBeUndefined();
    const legRot = part(parts, 'leg', 'thigh').o.rotation.x;
    animateEnemyParts(parts, input({speed: 3, phase: 3, t: 1}));
    expect(part(parts, 'leg', 'thigh').o.rotation.x).toBe(legRot);
    disposeEnemySkin(visual);
    disposeEnemySkin(parts);
  });

  it('GLB-shaped input: baked identity parts, shared mats, boss scale', () => {
    // Mimic a GLB clone: geometry baked in model space, identity node
    // transforms, palette materials shared across parts, geometry
    // flagged shared with the cached master, parent group scaled.
    const body = new THREE.MeshStandardMaterial({color: '#4a3470'});
    const trim = new THREE.MeshStandardMaterial({color: '#c9973f'});
    const visual = new THREE.Group();
    const parent = new THREE.Group();
    parent.scale.setScalar(1.9);
    parent.position.set(3, 0, -2);
    parent.add(visual);
    const baked = (name: string, mat: THREE.Material,
        x: number, y: number, z: number, w = 0.24, h = 0.6) => {
      const geo = new THREE.BoxGeometry(w, h, w);
      geo.translate(x, y, z); // baked, like the GLB exporter
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.userData.sharedGeometry = true;
      visual.add(mesh);
      return mesh;
    };
    baked('torso', body, 0, 1.4, 0, 0.7, 0.9);
    baked('head', body, 0, 2.05, 0, 0.4, 0.45);
    baked('helm', trim, 0, 2.3, 0, 0.46, 0.3);
    baked('visor-slit', trim, 0, 2.05, 0.22, 0.3, 0.06);
    baked('thigh', body, -0.25, 0.75, 0);
    baked('shin', trim, -0.25, 0.3, 0, 0.18, 0.55);
    baked('foot', body, -0.25, 0.05, 0.08, 0.2, 0.1);
    baked('thigh-2', body, 0.25, 0.75, 0);
    baked('shin-2', trim, 0.25, 0.3, 0, 0.18, 0.55);
    baked('foot-2', body, 0.25, 0.05, 0.08, 0.2, 0.1);
    baked('lance-arm', body, 0.5, 1.55, 0.1, 0.2, 0.5);
    baked('lance-shaft', trim, 0.55, 1.5, 0.8, 0.07, 0.07);
    baked('shield-arm', body, -0.5, 1.55, 0.1, 0.2, 0.5);
    baked('gear-shield', trim, -0.62, 1.42, 0.36, 0.7, 0.7);
    baked('chest-gear', trim, 0, 1.42, 0.34, 0.4, 0.4);
    const parts = collectEnemyParts(visual);
    const rig = getEnemySkin(visual)!;
    expect(rig.stats.skinnedMeshes).toBe(2); // body + trim buckets
    const legs = parts.filter((p) => p.kind === 'leg' && p.name?.startsWith('thigh'));
    expect(legs).toHaveLength(2);
    const shins = parts.filter((p) => p.kind === 'leg' && p.name?.startsWith('shin'));
    expect(shins[0]!.o.parent).toBe(legs[0]!.o);
    expect(shins[1]!.o.parent).toBe(legs[1]!.o);
    // head+helm clustered into one head bone; visor eye rides it
    expect(parts.filter((p) => p.kind === 'head')).toHaveLength(1);
    expect(part(parts, 'eye').o.parent).toBe(part(parts, 'head').o);
    auditWeights(visual);
    // bind pose: bone matrices ~identity in visual space; walk moves them
    rig.skeleton.update();
    const rest = Float32Array.from(rig.skeleton.boneMatrices);
    animateEnemyParts(parts, input({speed: 3, phase: Math.PI / 2, t: 0.5}));
    parent.updateMatrixWorld(true);
    rig.skeleton.update();
    let moved = 0;
    for (let i = 0; i < rest.length; i++) {
      expect(Number.isFinite(rig.skeleton.boneMatrices[i]!)).toBe(true);
      if (Math.abs(rig.skeleton.boneMatrices[i]! - rest[i]!) > 0.05) moved++;
    }
    expect(moved).toBeGreaterThan(0);
  });

  it('dummies integration: hit capsule untouched, visual skinned', () => {
    const dummies = new Dummies(
      [{x: 0, z: 0, y: 0, patrol: 2, enemyId: 'cog-sentry'}],
      {respawn: false});
    const hit = dummies.hitMeshes[0]!;
    expect(hit.userData.dummy).toBeDefined();
    expect(dummies.isAlive(hit)).toBe(true);
    let skinned = 0, bones = 0;
    dummies.group.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) skinned++;
      if (o instanceof THREE.Bone) bones++;
    });
    expect(skinned).toBeGreaterThan(0);
    expect(bones).toBeGreaterThan(10);
    expect(dummies.damage(hit, 10, false)).toBe(false);
    const shots = dummies.update(1 / 60, 0.5,
      new THREE.Vector3(0, 1.6, 8), new THREE.PerspectiveCamera());
    expect(Array.isArray(shots)).toBe(true);
    dummies.dispose();
    expect(dummies.hitMeshes).toHaveLength(0);
  });

  it('dummies respawn resets the rig; materials stay per-dummy', () => {
    const dummies = new Dummies([
      {x: 0, z: 0, y: 0, patrol: 2, enemyId: 'cog-sentry', health: 10},
      {x: 6, z: 0, y: 0, patrol: 2, enemyId: 'cog-sentry'},
    ]);
    const matsOf = (root: THREE.Object3D) => {
      const mats = new Set<THREE.Material>();
      root.traverse((o) => {
        if (o instanceof THREE.SkinnedMesh)
          mats.add(o.material as THREE.Material);
      });
      return mats;
    };
    const groups = dummies.group.children;
    const matsA = matsOf(groups[0]!);
    const matsB = matsOf(groups[1]!);
    expect(matsA.size).toBeGreaterThan(0);
    for (const m of matsA) expect(matsB.has(m)).toBe(false);
    const hit = dummies.hitMeshes[0]!;
    expect(dummies.damage(hit, 50, false)).toBe(true); // kill
    expect(dummies.isAlive(hit)).toBe(false);
    const cam = new THREE.PerspectiveCamera();
    const player = new THREE.Vector3(0, 1.6, 20);
    dummies.update(1.3, 1, player, cam); // death sprawl mid-way
    dummies.update(1.4, 2.4, player, cam); // deadMs expires -> respawn
    expect(dummies.isAlive(hit)).toBe(true);
    dummies.update(1 / 60, 2.5, player, cam); // animates clean post-reset
    dummies.dispose();
  });
});

describe('sculpt detail layer (0.11 sculpt pass)', () => {
  it('displaces vertices, bakes vertex colour, physical materials', () => {
    const {visual} = skinnedVisual('cog-sentry');
    let meshes = 0, coloured = 0, physical = 0, varied = 0;
    visual.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      meshes++;
      const col = o.geometry.attributes.color;
      if (col) {
        coloured++;
        const seen = new Set<number>();
        for (let i = 0; i < col.count; i += 37)
          seen.add(Math.round(col.getX(i) * 50));
        if (seen.size > 3) varied++;
      }
      const m = o.material as THREE.MeshPhysicalMaterial;
      if (m.isMeshPhysicalMaterial && m.clearcoat > 0 &&
          m.vertexColors) physical++;
    });
    expect(meshes).toBeGreaterThan(0);
    expect(coloured).toBe(meshes);
    expect(physical).toBe(meshes);
    expect(varied).toBeGreaterThan(0);
  });
});
