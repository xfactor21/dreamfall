import {describe, expect, it} from 'vitest';
import * as THREE from 'three';
import {OPERATORS, operatorById} from '@dreamfall/content';
import {
  operatorMesh, animateOperator, poseOperator, operatorFire, operatorHit,
  createOperatorPreview, updateOperatorPreview, setOperatorSkin,
  getOperatorAnimator, OPERATOR_BONE_NAMES,
} from './operatorMesh';
import {
  collectEnemyParts, animateEnemyParts, classifyEnemyPart,
} from './enemyRig';
import {proceduralEnemy} from '../assets/fallback';
import {mergeStaticMeshes} from '../assets/optimize';

const bone = (g: THREE.Group, name: string) =>
  g.getObjectByName(name) as THREE.Bone;
const worldPos = (o: THREE.Object3D) => {
  o.updateWorldMatrix(true, false);
  return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
};

describe('operator skeletal rig', () => {
  it('builds the full bone hierarchy for every operator', () => {
    for (const op of OPERATORS) {
      const g = operatorMesh(op);
      for (const name of OPERATOR_BONE_NAMES) {
        const b = bone(g, name);
        expect(b, `${op.id}:${name}`).toBeInstanceOf(THREE.Bone);
      }
      // hierarchy: elbow under shoulder under chest under spine/hips
      expect(bone(g, 'elbow-l').parent?.name).toBe('shoulder-l');
      expect(bone(g, 'knee-r').parent?.name).toBe('hip-r');
      expect(bone(g, 'head').parent?.name).toBe('neck');
      expect(bone(g, 'hips').parent).toBe(g);
    }
  });

  it('parts are SkinnedMeshes bound to the skeleton, merged by bone+material', () => {
    const g = operatorMesh(operatorById('ego'));
    let skinned = 0, meshes = 0, parts = 0;
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes++;
      if (o instanceof THREE.SkinnedMesh) {
        skinned++;
        parts += o.userData.partCount as number;
        expect(o.skeleton.bones).toHaveLength(OPERATOR_BONE_NAMES.length);
        expect(o.geometry.attributes.skinIndex).toBeDefined();
        expect(o.geometry.attributes.skinWeight).toBeDefined();
      }
    });
    expect(skinned).toBe(meshes); // every part skinned, no loose meshes
    expect(parts).toBeGreaterThan(meshes); // merging actually happened
    expect(meshes).toBeLessThanOrEqual(16); // draw-call budget per operator
    expect(g.getObjectByName('leg-l')).toBeInstanceOf(THREE.SkinnedMesh);
    expect(g.getObjectByName('arm-r')).toBeInstanceOf(THREE.SkinnedMesh);
  });

  it('rest pose stands ~1.9m+ at origin facing +Z (bounds unchanged)', () => {
    const box = new THREE.Box3().setFromObject(
      operatorMesh(operatorById('ego')));
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.max.y).toBeGreaterThan(1.9);
    expect(box.max.z).toBeGreaterThan(0.8); // weapon forward
  });

  it('ships idle/walk/run/aim/fire/hit/death/crouch/pose clips', () => {
    const g = operatorMesh(operatorById('ego'));
    const rig = g.userData.rig;
    for (const name of ['idle', 'walk', 'run', 'aim', 'fire', 'hit',
        'death', 'crouch', 'pose-stage', 'pose-guard', 'pose-scout',
        'pose-lurk']) {
      expect(rig.clips[name], name).toBeInstanceOf(THREE.AnimationClip);
      expect(rig.clips[name].tracks.length).toBeGreaterThan(2);
    }
    // additive layers are marked additive, locomotion/death are not
    expect(rig.clips.aim.blendMode).toBe(THREE.AdditiveAnimationBlendMode);
    expect(rig.clips.walk.blendMode).toBe(THREE.NormalAnimationBlendMode);
  });

  it('mixer advances joint rotation and blends by speed', () => {
    const g = operatorMesh(operatorById('ego'));
    const animator = getOperatorAnimator(g)!;
    const hipL = bone(g, 'hip-l');
    animateOperator(g, {speed: 0, phase: 0, t: 0, dt: 1 / 60});
    expect(animator.weights().idle).toBeGreaterThan(0.9);
    // walk: phase pins the gait cycle; opposite phases swing opposite
    animateOperator(g, {speed: 2.4, phase: 0, t: 0.1, dt: 1 / 60});
    const forward = hipL.rotation.x;
    animateOperator(g, {speed: 2.4, phase: Math.PI, t: 0.2, dt: 1 / 60});
    const back = hipL.rotation.x;
    expect(forward).toBeLessThan(-0.2); // left leg forward at phase 0
    expect(back).toBeGreaterThan(0.2);
    expect(animator.weights().walk).toBeGreaterThan(0.7);
    // run blend at sprint speed
    animateOperator(g, {speed: 5.2, phase: 0, t: 0.3, dt: 1 / 60});
    expect(animator.weights().run).toBeGreaterThan(0.8);
    expect(animator.weights().idle).toBeLessThan(0.05);
  });

  it('knee bends at the joint: shin follows knee, thigh does not', () => {
    const g = operatorMesh(operatorById('ego'));
    const ankleBefore = worldPos(bone(g, 'ankle-l'));
    bone(g, 'knee-l').rotation.x = 1.1; // flex knee
    const ankleAfter = worldPos(bone(g, 'ankle-l'));
    expect(ankleAfter.z).toBeLessThan(ankleBefore.z - 0.15); // heel kicks back
    expect(ankleAfter.y).toBeGreaterThan(ankleBefore.y + 0.1);
    // hip joint itself unmoved by knee flex
    expect(worldPos(bone(g, 'hip-l')).y).toBeCloseTo(0.9, 2);
  });

  it('aim/fire/hit additive layers move the weapon and chest', () => {
    const g = operatorMesh(operatorById('ego'));
    const weapon = bone(g, 'weapon');
    const chest = bone(g, 'chest');
    for (let i = 0; i < 30; i++)
      animateOperator(g, {speed: 0, phase: 0, t: i / 60, dt: 1 / 60,
        aiming: true});
    expect(getOperatorAnimator(g)!.weights().aim).toBeGreaterThan(0.9);
    expect(chest.rotation.y).toBeLessThan(-0.05); // bladed stance
    const zBefore = worldPos(weapon).z;
    operatorFire(g);
    animateOperator(g, {speed: 0, phase: 0, t: 0.55, dt: 0.05, aiming: true});
    expect(worldPos(weapon).z).toBeLessThan(zBefore - 0.02); // recoil
    operatorHit(g);
    animateOperator(g, {speed: 0, phase: 0, t: 0.65, dt: 0.09, aiming: true});
    expect(Math.abs(chest.rotation.y)).toBeGreaterThan(0.15); // flinch twist
  });

  it('death clip drops and sprawls the body, then revives clean', () => {
    const g = operatorMesh(operatorById('ego'));
    const hips = bone(g, 'hips');
    const headBefore = worldPos(bone(g, 'head'));
    for (let i = 0; i < 90; i++)
      animateOperator(g, {speed: 0, phase: 0, t: i / 60, dt: 1 / 60,
        dead: true});
    expect(getOperatorAnimator(g)!.weights().death).toBe(1);
    expect(hips.position.y).toBeLessThan(0.35);
    expect(hips.rotation.x).toBeLessThan(-1.2); // fallen backward
    expect(worldPos(bone(g, 'head')).y).toBeLessThan(headBefore.y - 1);
    for (let i = 0; i < 30; i++)
      animateOperator(g, {speed: 0, phase: 0, t: 2 + i / 60, dt: 1 / 60,
        dead: false});
    expect(hips.position.y).toBeGreaterThan(0.8); // back on its feet
  });

  it('preview poses + skin swap keep working on the rig', () => {
    const preview = createOperatorPreview('singer');
    for (let i = 0; i < 30; i++) updateOperatorPreview(preview, 1 / 60, i / 60);
    setOperatorSkin(preview, 'ego');
    expect(preview.userData.operatorId).toBe('ego');
    for (let i = 0; i < 30; i++) updateOperatorPreview(preview, 1 / 60, 1 + i / 60);
    const bare = operatorMesh(operatorById('rookie'));
    poseOperator(bare, 0);
    poseOperator(bare, 0.5);
    setOperatorSkin(bare, 'royal');
    expect(bare.userData.operatorId).toBe('royal');
    expect(bone(bare, 'chest')).toBeInstanceOf(THREE.Bone);
    animateOperator(bare, {speed: 3, phase: 1, t: 1, dt: 1 / 60});
  });
});

describe('enemy animation overlay', () => {
  it('classifies named parts across archetypes', () => {
    expect(classifyEnemyPart('wing-left')).toBe('wing');
    expect(classifyEnemyPart('rotor-lb')).toBe('rotor');
    expect(classifyEnemyPart('thigh-2')).toBe('leg');
    expect(classifyEnemyPart('upper-arm')).toBe('arm');
    expect(classifyEnemyPart('tendril-3')).toBe('tendril');
    expect(classifyEnemyPart('orbit-pendulum-bob')).toBe('pendulum');
    expect(classifyEnemyPart('chest-gear')).toBe('gear');
    expect(classifyEnemyPart('card-torso')).toBeUndefined();
  });

  it('collects and animates fallback enemy parts around pivots', () => {
    const visual = new THREE.Group();
    visual.add(proceduralEnemy('cog-sentry'));
    const parts = collectEnemyParts(visual);
    expect(parts.length).toBeGreaterThan(6);
    expect(parts.some((p) => p.kind === 'leg')).toBe(true);
    expect(parts.some((p) => p.kind === 'arm')).toBe(true);
    const leg = parts.find((p) => p.kind === 'leg')!;
    animateEnemyParts(parts, {speed: 3, phase: Math.PI / 2, t: 0, dt: 1 / 60,
      state: 'engage'});
    const r0 = leg.o.rotation.x;
    animateEnemyParts(parts, {speed: 3, phase: Math.PI * 1.5, t: 0.4, dt: 1 / 60,
      state: 'engage', aiming: true, hit: 1});
    expect(Math.abs(leg.o.rotation.x - r0)).toBeGreaterThan(0.3);
    // death sprawl differs from rest
    animateEnemyParts(parts, {speed: 0, phase: 0, t: 1, dt: 1 / 60,
      state: 'dead', death: 1});
    const arm = parts.find((p) => p.kind === 'arm')!;
    expect(Math.abs(arm.o.rotation.z - arm.baseRot.z)).toBeGreaterThan(0.3);
  });
});

describe('static merge (GLB pipeline)', () => {
  it('merges same-material meshes, keeps animated names separate', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({color: '#ff2d95'});
    const other = new THREE.MeshStandardMaterial({color: '#22d3ee'});
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      m.position.x = i * 2;
      m.name = `panel-${i}`;
      root.add(m);
    }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), mat);
    wing.name = 'wing-left';
    root.add(wing);
    root.add(new THREE.Mesh(new THREE.SphereGeometry(1), other));
    const report = mergeStaticMeshes(root);
    expect(report.before).toBe(7);
    expect(report.after).toBe(3); // merged panels + wing + sphere
    expect(root.getObjectByName('wing-left')).toBeDefined();
    const box = new THREE.Box3().setFromObject(root);
    expect(box.max.x).toBeGreaterThan(8); // transforms baked, not lost
  });
  it('exempts animation-target nodes and their subtrees (0.24.3)', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({color: '#ff2d95'});
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      m.position.x = i * 2; m.name = `panel-${i}`; root.add(m);
    }
    // Animated parent (table_set) with a same-material child mesh:
    // neither may merge, or the clip freezes at rest pose.
    const tableSet = new THREE.Group(); tableSet.name = 'table_set';
    const top = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 2), mat);
    top.name = 'cloth_top'; tableSet.add(top);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3), mat);
    cup.name = 'setcup1'; cup.position.y = 0.3; tableSet.add(cup);
    root.add(tableSet);
    const report = mergeStaticMeshes(root,
      {animatedNames: new Set(['table_set', 'setcup1'])});
    expect(report.before).toBe(5);
    expect(report.after).toBe(3); // merged panels + cloth_top + setcup1
    expect(root.getObjectByName('table_set')).toBeDefined();
    expect(root.getObjectByName('cloth_top')).toBeDefined();
    expect(root.getObjectByName('setcup1')).toBeDefined();
  });
});
