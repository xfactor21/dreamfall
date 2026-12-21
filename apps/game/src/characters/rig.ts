import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Operator skeletal rig (0.10 Pass 1).
 *
 *  Real THREE.Bone hierarchy + THREE.Skeleton + SkinnedMesh parts +
 *  AnimationMixer clips with locomotion blending and additive
 *  aim/fire/hit/crouch/pose layers. Honest scope: skin weights are
 *  rigid (every vertex 100% on one bone — the stylized-parts look,
 *  like a puppet with ball joints), NOT smooth multi-bone weight
 *  painting over a sculpted mesh, and clips are hand-authored
 *  keyframes, not mocap. That is still a genuine skeletal pipeline:
 *  bones drive GPU skinning, clips blend in the mixer, and a future
 *  skinned GLB with the same bone names can reuse these clips.
 *
 *  Parts sharing a material are merged into one SkinnedMesh at build
 *  time (per-vertex skin weights already encode the bone), so an
 *  operator is ~10-14 draw calls instead of one per primitive.
 *  Named parts (leg-l, arm-r, boot-l/r, float-shard) stay separate
 *  so existing lookups keep working.
 *
 *  Conventions: origin at feet, faces +Z, hips rest y=0.92.
 *  Forward limb swing = negative rotation.x; knee flex = positive
 *  rotation.x; torso forward lean = positive rotation.x. */

export const OPERATOR_BONE_NAMES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'shoulder-l', 'elbow-l', 'wrist-l',
  'shoulder-r', 'elbow-r', 'wrist-r',
  'hip-l', 'knee-l', 'ankle-l',
  'hip-r', 'knee-r', 'ankle-r',
  'weapon',
] as const;
export type OperatorBoneName = typeof OPERATOR_BONE_NAMES[number];

export type OperatorClipName =
  | 'idle' | 'walk' | 'run' | 'aim' | 'fire' | 'hit' | 'death'
  | 'crouch' | 'pose-stage' | 'pose-guard' | 'pose-scout' | 'pose-lurk';

export interface OperatorRig {
  root: THREE.Bone;
  bones: Record<OperatorBoneName, THREE.Bone>;
  boneList: THREE.Bone[];
  skeleton: THREE.Skeleton;
  /** Rest-pose world (model-space) position of every bone. */
  rest: Record<OperatorBoneName, THREE.Vector3>;
  clips: Record<OperatorClipName, THREE.AnimationClip>;
}

/** Rest joint positions in model space (W = silhouette width scale). */
function jointPositions(W: number): Record<OperatorBoneName, [number, number, number]> {
  return {
    hips: [0, 0.92, 0],
    spine: [0, 1.1, 0],
    chest: [0, 1.38, 0],
    neck: [0, 1.66, 0],
    head: [0, 1.86, 0],
    'shoulder-l': [-0.48 * W, 1.52, 0],
    'elbow-l': [-0.54 * W, 1.26, 0.1],
    'wrist-l': [-0.3 * W, 1.04, 0.4],
    'shoulder-r': [0.48 * W, 1.52, 0],
    'elbow-r': [0.54 * W, 1.26, 0.08],
    'wrist-r': [0.28 * W, 1.06, 0.42],
    'hip-l': [-0.19 * W, 0.9, 0],
    'knee-l': [-0.19 * W, 0.5, 0.02],
    'ankle-l': [-0.19 * W, 0.15, 0],
    'hip-r': [0.19 * W, 0.9, 0],
    'knee-r': [0.19 * W, 0.5, 0.02],
    'ankle-r': [0.19 * W, 0.15, 0],
    weapon: [0.14, 1.28, 0.52],
  };
}
const PARENT: Partial<Record<OperatorBoneName, OperatorBoneName>> = {
  spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  'shoulder-l': 'chest', 'elbow-l': 'shoulder-l', 'wrist-l': 'elbow-l',
  'shoulder-r': 'chest', 'elbow-r': 'shoulder-r', 'wrist-r': 'elbow-r',
  'hip-l': 'hips', 'knee-l': 'hip-l', 'ankle-l': 'knee-l',
  'hip-r': 'hips', 'knee-r': 'hip-r', 'ankle-r': 'knee-r',
  weapon: 'chest',
};

export function buildOperatorRig(W = 1): OperatorRig {
  const joints = jointPositions(W);
  const bones = {} as Record<OperatorBoneName, THREE.Bone>;
  const rest = {} as Record<OperatorBoneName, THREE.Vector3>;
  for (const name of OPERATOR_BONE_NAMES) {
    const bone = new THREE.Bone();
    bone.name = name;
    rest[name] = new THREE.Vector3(...joints[name]);
    bones[name] = bone;
  }
  for (const name of OPERATOR_BONE_NAMES) {
    const parent = PARENT[name];
    if (parent) {
      bones[name].position.copy(rest[name]).sub(rest[parent]);
      bones[parent].add(bones[name]);
    } else {
      bones[name].position.copy(rest[name]); // hips root
    }
  }
  const boneList = OPERATOR_BONE_NAMES.map((n) => bones[n]);
  // Skeleton inverses are (re)calculated in RigPartBuilder.finalize,
  // once the root bone sits inside the operator group.
  const skeleton = new THREE.Skeleton(boneList);
  return {root: bones.hips, bones, boneList, skeleton, rest,
    clips: operatorClips()};
}

// ---------------------------------------------------------------------------
// Clips. Authored once, shared by every operator mixer (tracks bind by
// bone name). Additive clips are authored from rest and converted with
// AnimationUtils.makeClipAdditive so they layer over locomotion.
// ---------------------------------------------------------------------------
type Euler3 = [number, number, number];
const qTrack = (bone: OperatorBoneName, times: number[], eulers: Euler3[]) => {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [x, y, z] of eulers) {
    q.setFromEuler(e.set(x, y, z));
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
};
const pTrack = (bone: OperatorBoneName, times: number[],
    pts: [number, number, number][]) =>
  new THREE.VectorKeyframeTrack(`${bone}.position`, times, pts.flat());
/** Symmetric keyframe helper: values at cycle phases 0/.25/.5/.75/1. */
const cyc = (dur: number) => [0, dur * 0.25, dur * 0.5, dur * 0.75, dur];

function buildClips(): Record<OperatorClipName, THREE.AnimationClip> {
  // --- idle: breathing, weight shift, head scan, arm sway ---------------
  const idleT = [0, 1.2, 2.4];
  const idle = new THREE.AnimationClip('idle', 2.4, [
    pTrack('hips', idleT, [[0, 0.92, 0], [0.015, 0.928, 0], [0, 0.92, 0]]),
    qTrack('hips', idleT, [[0, 0, 0.012], [0, 0, -0.012], [0, 0, 0.012]]),
    qTrack('spine', idleT, [[0.03, 0, 0], [0.045, 0, 0], [0.03, 0, 0]]),
    qTrack('chest', idleT, [[0.02, 0.03, 0], [0.04, -0.03, 0], [0.02, 0.03, 0]]),
    qTrack('head', [0, 0.8, 1.6, 2.4],
      [[0, 0.14, 0], [0.02, -0.1, 0.02], [0, 0.05, -0.02], [0, 0.14, 0]]),
    qTrack('shoulder-l', idleT, [[0.04, 0, 0.05], [-0.02, 0, 0.08], [0.04, 0, 0.05]]),
    qTrack('shoulder-r', idleT, [[-0.02, 0, -0.08], [0.04, 0, -0.05], [-0.02, 0, -0.08]]),
    qTrack('elbow-l', idleT, [[-0.08, 0, 0], [-0.14, 0, 0], [-0.08, 0, 0]]),
    qTrack('elbow-r', idleT, [[-0.14, 0, 0], [-0.08, 0, 0], [-0.14, 0, 0]]),
    qTrack('hip-l', idleT, [[0.01, 0, 0.01], [-0.01, 0, 0.01], [0.01, 0, 0.01]]),
    qTrack('hip-r', idleT, [[-0.01, 0, -0.01], [0.01, 0, -0.01], [-0.01, 0, -0.01]]),
    qTrack('knee-l', idleT, [[0.03, 0, 0], [0.05, 0, 0], [0.03, 0, 0]]),
    qTrack('knee-r', idleT, [[0.05, 0, 0], [0.03, 0, 0], [0.05, 0, 0]]),
  ]);

  // --- walk / run: one gait cycle, left leg forward at t=0 --------------
  const gait = (name: string, dur: number, swing: number, knee: number,
      arm: number, lean: number, bob: number, elbow: number) => {
    const t = cyc(dur);
    return new THREE.AnimationClip(name, dur, [
      pTrack('hips', t, [
        [-0.03, 0.92 - bob * 0.4, 0], [0, 0.92 + bob, 0],
        [0.03, 0.92 - bob * 0.4, 0], [0, 0.92 + bob, 0],
        [-0.03, 0.92 - bob * 0.4, 0]]),
      qTrack('hips', t, [[0, -0.07, 0.03], [0, 0, 0], [0, 0.07, -0.03],
        [0, 0, 0], [0, -0.07, 0.03]]),
      qTrack('spine', t, [[lean, 0.04, 0], [lean, 0, 0], [lean, -0.04, 0],
        [lean, 0, 0], [lean, 0.04, 0]]),
      qTrack('chest', t, [[lean * 0.5, 0.09, 0], [lean * 0.5, 0, 0],
        [lean * 0.5, -0.09, 0], [lean * 0.5, 0, 0], [lean * 0.5, 0.09, 0]]),
      qTrack('head', t, [[-lean * 0.7, -0.04, 0], [-lean * 0.7, 0, 0],
        [-lean * 0.7, 0.04, 0], [-lean * 0.7, 0, 0], [-lean * 0.7, -0.04, 0]]),
      qTrack('hip-l', t, [[-swing, 0, 0], [0, 0, 0], [swing, 0, 0],
        [0, 0, 0], [-swing, 0, 0]]),
      qTrack('hip-r', t, [[swing, 0, 0], [0, 0, 0], [-swing, 0, 0],
        [0, 0, 0], [swing, 0, 0]]),
      // knee flexes hardest in swing-through (just after toe-off)
      qTrack('knee-l', t, [[0.12, 0, 0], [knee * 0.45, 0, 0], [0.18, 0, 0],
        [knee, 0, 0], [0.12, 0, 0]]),
      qTrack('knee-r', t, [[0.18, 0, 0], [knee, 0, 0], [0.12, 0, 0],
        [knee * 0.45, 0, 0], [0.18, 0, 0]]),
      qTrack('ankle-l', t, [[-0.18, 0, 0], [0.08, 0, 0], [0.38, 0, 0],
        [-0.28, 0, 0], [-0.18, 0, 0]]),
      qTrack('ankle-r', t, [[0.38, 0, 0], [-0.28, 0, 0], [-0.18, 0, 0],
        [0.08, 0, 0], [0.38, 0, 0]]),
      // arms counter-swing against the same-side leg
      qTrack('shoulder-l', t, [[arm, 0, 0.06], [0, 0, 0.06], [-arm, 0, 0.06],
        [0, 0, 0.06], [arm, 0, 0.06]]),
      qTrack('shoulder-r', t, [[-arm, 0, -0.06], [0, 0, -0.06], [arm, 0, -0.06],
        [0, 0, -0.06], [-arm, 0, -0.06]]),
      qTrack('elbow-l', t, [[elbow, 0, 0], [elbow - 0.18, 0, 0], [elbow, 0, 0],
        [elbow - 0.18, 0, 0], [elbow, 0, 0]]),
      qTrack('elbow-r', t, [[elbow, 0, 0], [elbow - 0.18, 0, 0], [elbow, 0, 0],
        [elbow - 0.18, 0, 0], [elbow, 0, 0]]),
    ]);
  };
  const walk = gait('walk', 0.8, 0.55, 0.75, 0.42, 0.07, 0.022, -0.28);
  const run = gait('run', 0.56, 0.85, 1.25, 0.68, 0.17, 0.045, -0.85);

  // --- additive layers (authored from rest, converted below) ------------
  const aim = new THREE.AnimationClip('aim', 1, [
    qTrack('chest', [0, 1], [[0, 0, 0], [0.07, -0.14, 0]]),
    qTrack('head', [0, 1], [[0, 0, 0], [0.05, 0.14, 0]]),
    qTrack('shoulder-l', [0, 1], [[0, 0, 0], [-0.34, 0.18, 0.1]]),
    qTrack('shoulder-r', [0, 1], [[0, 0, 0], [-0.2, -0.08, -0.12]]),
    qTrack('elbow-l', [0, 1], [[0, 0, 0], [-0.22, 0, 0]]),
    qTrack('elbow-r', [0, 1], [[0, 0, 0], [-0.1, 0, 0]]),
    qTrack('spine', [0, 1], [[0, 0, 0], [0.04, -0.05, 0]]),
  ]);
  const fire = new THREE.AnimationClip('fire', 0.22, [
    pTrack('weapon', [0, 0.05, 0.22],
      [[0.14, 1.28, 0.52], [0.14, 1.3, 0.44], [0.14, 1.28, 0.52]]),
    qTrack('weapon', [0, 0.05, 0.22],
      [[0, 0, 0], [-0.14, 0.03, 0], [0, 0, 0]]),
    qTrack('chest', [0, 0.05, 0.22], [[0, 0, 0], [-0.06, 0.05, 0], [0, 0, 0]]),
    qTrack('shoulder-r', [0, 0.05, 0.22], [[0, 0, 0], [0.1, 0, -0.04], [0, 0, 0]]),
    qTrack('head', [0, 0.05, 0.22], [[0, 0, 0], [-0.05, 0, 0], [0, 0, 0]]),
  ]);
  const hit = new THREE.AnimationClip('hit', 0.38, [
    pTrack('hips', [0, 0.09, 0.38],
      [[0, 0.92, 0], [0.03, 0.9, -0.07], [0, 0.92, 0]]),
    qTrack('chest', [0, 0.09, 0.38], [[0, 0, 0], [-0.2, 0.38, 0.1], [0, 0, 0]]),
    qTrack('head', [0, 0.09, 0.38], [[0, 0, 0], [-0.28, 0.32, 0.14], [0, 0, 0]]),
    qTrack('shoulder-l', [0, 0.09, 0.38], [[0, 0, 0], [0.3, 0, 0.45], [0, 0, 0]]),
    qTrack('shoulder-r', [0, 0.09, 0.38], [[0, 0, 0], [0.3, 0, -0.45], [0, 0, 0]]),
    qTrack('spine', [0, 0.09, 0.38], [[0, 0, 0], [-0.14, 0.16, 0], [0, 0, 0]]),
  ]);
  const crouch = new THREE.AnimationClip('crouch', 1, [
    pTrack('hips', [0, 1], [[0, 0.92, 0], [0, 0.58, -0.04]]),
    qTrack('hip-l', [0, 1], [[0, 0, 0], [-0.98, 0, 0.08]]),
    qTrack('hip-r', [0, 1], [[0, 0, 0], [-0.98, 0, -0.08]]),
    qTrack('knee-l', [0, 1], [[0, 0, 0], [1.3, 0, 0]]),
    qTrack('knee-r', [0, 1], [[0, 0, 0], [1.3, 0, 0]]),
    qTrack('ankle-l', [0, 1], [[0, 0, 0], [-0.38, 0, 0]]),
    qTrack('ankle-r', [0, 1], [[0, 0, 0], [-0.38, 0, 0]]),
    qTrack('spine', [0, 1], [[0, 0, 0], [0.3, 0, 0]]),
    qTrack('chest', [0, 1], [[0, 0, 0], [0.12, 0, 0]]),
    qTrack('head', [0, 1], [[0, 0, 0], [-0.18, 0, 0]]),
  ]);
  const pose = (name: string, dur: number,
      tracks: THREE.KeyframeTrack[]) =>
    new THREE.AnimationClip(name, dur, tracks);
  const stageT = [0, 0.65, 1.3];
  const stage = pose('pose-stage', 1.3, [
    qTrack('shoulder-l', stageT,
      [[-2.55, 0, 0.25], [-2.85, 0, 0.45], [-2.55, 0, 0.25]]),
    qTrack('elbow-l', stageT, [[-0.3, 0, 0], [-0.55, 0, 0], [-0.3, 0, 0]]),
    qTrack('shoulder-r', stageT,
      [[-0.55, 0, -0.5], [-0.3, 0, -0.85], [-0.55, 0, -0.5]]),
    qTrack('hips', stageT, [[0, 0, 0.07], [0, 0, -0.07], [0, 0, 0.07]]),
    pTrack('hips', stageT, [[0, 0.92, 0], [0, 0.95, 0], [0, 0.92, 0]]),
    qTrack('chest', stageT, [[-0.06, 0.22, 0], [-0.06, -0.1, 0], [-0.06, 0.22, 0]]),
    qTrack('head', stageT, [[-0.16, 0.1, 0.06], [-0.1, -0.12, -0.06], [-0.16, 0.1, 0.06]]),
    qTrack('knee-l', stageT, [[0.14, 0, 0], [0.3, 0, 0], [0.14, 0, 0]]),
    qTrack('knee-r', stageT, [[0.3, 0, 0], [0.14, 0, 0], [0.3, 0, 0]]),
  ]);
  const guard = pose('pose-guard', 2, [
    qTrack('chest', [0, 1, 2], [[0.08, -0.16, 0], [0.1, -0.12, 0], [0.08, -0.16, 0]]),
    qTrack('head', [0, 1, 2], [[0.04, 0.16, 0], [0.04, 0.1, 0], [0.04, 0.16, 0]]),
    qTrack('shoulder-l', [0, 2], [[-0.4, 0.2, 0.12], [-0.4, 0.2, 0.12]]),
    qTrack('shoulder-r', [0, 2], [[-0.26, -0.1, -0.14], [-0.26, -0.1, -0.14]]),
    qTrack('elbow-l', [0, 2], [[-0.28, 0, 0], [-0.28, 0, 0]]),
    pTrack('hips', [0, 1, 2], [[0, 0.86, 0], [0, 0.875, 0], [0, 0.86, 0]]),
    qTrack('hip-l', [0, 2], [[-0.16, 0, 0.14], [-0.16, 0, 0.14]]),
    qTrack('hip-r', [0, 2], [[0.14, 0, -0.14], [0.14, 0, -0.14]]),
    qTrack('knee-l', [0, 2], [[0.24, 0, 0], [0.24, 0, 0]]),
    qTrack('knee-r', [0, 2], [[0.2, 0, 0], [0.2, 0, 0]]),
  ]);
  const scout = pose('pose-scout', 2.6, [
    qTrack('spine', [0, 2.6], [[0.2, 0, 0], [0.2, 0, 0]]),
    qTrack('head', [0, 0.9, 1.7, 2.6],
      [[-0.06, 0.38, 0], [-0.02, -0.3, 0], [-0.08, 0.1, 0], [-0.06, 0.38, 0]]),
    qTrack('shoulder-l', [0, 2.6], [[-0.95, 0, 0.15], [-0.95, 0, 0.15]]),
    qTrack('elbow-l', [0, 2.6], [[-0.12, 0, 0], [-0.12, 0, 0]]),
    qTrack('shoulder-r', [0, 2.6], [[0.22, 0, -0.2], [0.22, 0, -0.2]]),
    pTrack('hips', [0, 2.6], [[0, 0.87, 0], [0, 0.87, 0]]),
    qTrack('hip-l', [0, 2.6], [[-0.38, 0, 0.05], [-0.38, 0, 0.05]]),
    qTrack('hip-r', [0, 2.6], [[0.32, 0, -0.05], [0.32, 0, -0.05]]),
    qTrack('knee-l', [0, 2.6], [[0.36, 0, 0], [0.36, 0, 0]]),
    qTrack('knee-r', [0, 2.6], [[0.14, 0, 0], [0.14, 0, 0]]),
  ]);
  const lurk = pose('pose-lurk', 2.2, [
    qTrack('spine', [0, 1.1, 2.2], [[0.34, 0, 0], [0.38, 0, 0], [0.34, 0, 0]]),
    qTrack('chest', [0, 2.2], [[0.14, 0.1, 0], [0.14, 0.1, 0]]),
    qTrack('head', [0, 1.1, 2.2], [[-0.22, 0.18, 0.08], [-0.18, -0.14, -0.05], [-0.22, 0.18, 0.08]]),
    qTrack('shoulder-l', [0, 2.2], [[-0.3, 0, 0.42], [-0.3, 0, 0.42]]),
    qTrack('shoulder-r', [0, 2.2], [[-0.3, 0, -0.42], [-0.3, 0, -0.42]]),
    qTrack('elbow-l', [0, 1.1, 2.2], [[-0.65, 0, 0], [-0.8, 0, 0], [-0.65, 0, 0]]),
    qTrack('elbow-r', [0, 1.1, 2.2], [[-0.8, 0, 0], [-0.65, 0, 0], [-0.8, 0, 0]]),
    pTrack('hips', [0, 2.2], [[0, 0.78, -0.03], [0, 0.78, -0.03]]),
    qTrack('hip-l', [0, 2.2], [[-0.42, 0, 0.1], [-0.42, 0, 0.1]]),
    qTrack('hip-r', [0, 2.2], [[-0.42, 0, -0.1], [-0.42, 0, -0.1]]),
    qTrack('knee-l', [0, 2.2], [[0.55, 0, 0], [0.55, 0, 0]]),
    qTrack('knee-r', [0, 2.2], [[0.55, 0, 0], [0.55, 0, 0]]),
  ]);

  // --- death: fall backward, sprawl, settle (clamped by the action) -----
  const death = new THREE.AnimationClip('death', 1.15, [
    pTrack('hips', [0, 0.32, 0.62, 1.15],
      [[0, 0.92, 0], [0, 0.62, -0.12], [0, 0.3, -0.3], [0, 0.24, -0.36]]),
    qTrack('hips', [0, 0.32, 0.62, 1.15],
      [[0, 0, 0], [-0.55, 0.06, 0.05], [-1.3, 0.08, 0.08], [-1.45, 0.08, 0.1]]),
    qTrack('spine', [0, 0.5, 1.15], [[0, 0, 0], [0.3, 0.1, 0], [0.22, 0.12, 0]]),
    qTrack('chest', [0, 0.5, 1.15], [[0, 0, 0], [0.24, -0.14, 0], [0.16, -0.16, 0]]),
    qTrack('head', [0, 0.5, 1.15], [[0, 0, 0], [0.42, 0.3, 0.2], [0.36, 0.34, 0.24]]),
    qTrack('shoulder-l', [0, 0.45, 1.15],
      [[0, 0, 0], [0.5, 0, 1.05], [0.42, 0, 0.95]]),
    qTrack('shoulder-r', [0, 0.45, 1.15],
      [[0, 0, 0], [0.35, 0, -0.85], [0.3, 0, -0.78]]),
    qTrack('elbow-l', [0, 1.15], [[0, 0, 0], [-0.4, 0, 0]]),
    qTrack('elbow-r', [0, 1.15], [[0, 0, 0], [-0.18, 0, 0]]),
    qTrack('hip-l', [0, 0.6, 1.15], [[0, 0, 0], [-0.3, 0, 0.16], [-0.22, 0, 0.2]]),
    qTrack('hip-r', [0, 0.6, 1.15], [[0, 0, 0], [0.12, 0, -0.1], [0.08, 0, -0.14]]),
    qTrack('knee-l', [0, 0.6, 1.15], [[0, 0, 0], [0.55, 0, 0], [0.42, 0, 0]]),
    qTrack('knee-r', [0, 0.6, 1.15], [[0, 0, 0], [0.28, 0, 0], [0.22, 0, 0]]),
    qTrack('ankle-l', [0, 1.15], [[0, 0, 0], [0.45, 0, 0]]),
    qTrack('ankle-r', [0, 1.15], [[0, 0, 0], [0.35, 0, 0]]),
  ]);

  for (const clip of [aim, fire, hit, crouch, stage, guard, scout, lurk])
    THREE.AnimationUtils.makeClipAdditive(clip);
  return {idle, walk, run, aim, fire, hit, death, crouch,
    'pose-stage': stage, 'pose-guard': guard,
    'pose-scout': scout, 'pose-lurk': lurk};
}
let sharedClips: Record<OperatorClipName, THREE.AnimationClip> | undefined;
/** Shared clip library (tracks bind by bone name, so one set serves
 *  every operator mixer; additive conversion happens exactly once). */
export function operatorClips(): Record<OperatorClipName, THREE.AnimationClip> {
  sharedClips ??= buildClips();
  return sharedClips;
}

// ---------------------------------------------------------------------------
// Part builder: collects primitives in model space, bakes transforms +
// rigid skin weights, merges by (bone, material) into SkinnedMeshes.
// ---------------------------------------------------------------------------
export interface RigPartHandle {
  name: string;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
}
interface PendingPart {
  bone: OperatorBoneName;
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  handle: RigPartHandle;
  quat?: THREE.Quaternion;
}
const KEEP_SEPARATE = /^(leg|arm|boot)-[lr]$|^float-shard$|^goggles-/;

export class RigPartBuilder {
  private parts: PendingPart[] = [];
  constructor(private rig: OperatorRig, private shadow = true) {}

  add(bone: OperatorBoneName, geo: THREE.BufferGeometry, mat: THREE.Material,
      x: number, y: number, z: number,
      rx = 0, ry = 0, rz = 0): RigPartHandle {
    const handle: RigPartHandle = {name: '',
      position: new THREE.Vector3(x, y, z),
      rotation: new THREE.Euler(rx, ry, rz),
      scale: new THREE.Vector3(1, 1, 1)};
    this.parts.push({bone, geo, mat, handle});
    return handle;
  }
  /** Capsule-style limb segment between two model-space points. */
  limb(bone: OperatorBoneName, geo: THREE.BufferGeometry, mat: THREE.Material,
      from: THREE.Vector3, to: THREE.Vector3, name = ''): RigPartHandle {
    const mid = from.clone().add(to).multiplyScalar(0.5);
    const dir = to.clone().sub(from).normalize();
    const quat = new THREE.Quaternion()
      .setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const handle: RigPartHandle = {name, position: mid,
      rotation: new THREE.Euler(), scale: new THREE.Vector3(1, 1, 1)};
    this.parts.push({bone, geo, mat, handle, quat});
    return handle;
  }

  /** Bake + merge + bind. Returns the SkinnedMeshes added to `group`. */
  finalize(group: THREE.Group): THREE.SkinnedMesh[] {
    group.add(this.rig.root);
    const boneIndex = new Map(OPERATOR_BONE_NAMES.map((n, i) => [n, i]));
    const groups = new Map<string, PendingPart[]>();
    for (const part of this.parts) {
      const key = KEEP_SEPARATE.test(part.handle.name)
        ? `named:${part.handle.name}`
        : part.mat.uuid; // skin weights carry the bone per-vertex
      const list = groups.get(key) ?? [];
      list.push(part);
      groups.set(key, list);
    }
    const meshes: THREE.SkinnedMesh[] = [];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const list of groups.values()) {
      const geos = list.map((part) => {
        let geo = part.geo;
        q.copy(part.quat ?? new THREE.Quaternion().setFromEuler(part.handle.rotation));
        m4.compose(part.handle.position, q, part.handle.scale);
        geo.applyMatrix4(m4);
        if (geo.index) geo = geo.toNonIndexed();
        for (const attr of Object.keys(geo.attributes))
          if (!['position', 'normal', 'uv'].includes(attr))
            geo.deleteAttribute(attr);
        if (!geo.attributes.uv) { // mergeGeometries needs matching attrs
          const n = geo.attributes.position!.count;
          geo.setAttribute('uv',
            new THREE.BufferAttribute(new Float32Array(n * 2), 2));
        }
        const n = geo.attributes.position!.count;
        const idx = new Uint16Array(n * 4);
        const wgt = new Float32Array(n * 4);
        const bi = boneIndex.get(part.bone)!;
        for (let i = 0; i < n; i++) { idx[i * 4] = bi; wgt[i * 4] = 1; }
        geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
        geo.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4));
        return geo;
      });
      const merged = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
      const first = list[0]!;
      const mesh = new THREE.SkinnedMesh(merged ?? geos[0]!, first.mat);
      mesh.name = first.handle.name || 'rig:merged';
      mesh.castShadow = this.shadow;
      mesh.frustumCulled = false; // skinned bounds move with the bones
      mesh.userData = {bone: list.length === 1 ? first.bone : 'multi',
        partCount: list.length};
      group.add(mesh);
      meshes.push(mesh);
    }
    group.updateMatrixWorld(true);
    this.rig.skeleton.calculateInverses();
    for (const mesh of meshes) mesh.bind(this.rig.skeleton);
    this.parts = [];
    return meshes;
  }
}

// ---------------------------------------------------------------------------
// Animator: locomotion blend (idle/walk/run by speed) + additive layers.
// ---------------------------------------------------------------------------
export interface OperatorAnimInput {
  /** Ground speed m/s; drives idle/walk/run blend + stride rate. */
  speed?: number;
  /** Caller gait phase (radians, 2π = one cycle) for stride sync. */
  phase?: number;
  /** Seconds clock for accent pulse / pose dt estimation. */
  t?: number;
  aiming?: boolean;
  /** 0..1 crouch/cover amount. */
  crouch?: number;
  dead?: boolean;
  /** Preview pose name from content (hero|stage|guard|scout|lurk|crouch). */
  pose?: string;
}
const smoothstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const POSE_CLIPS: Record<string, OperatorClipName> = {
  stage: 'pose-stage', guard: 'pose-guard',
  scout: 'pose-scout', lurk: 'pose-lurk',
};

export class OperatorAnimator {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<OperatorClipName, THREE.AnimationAction>();
  private aimW = 0;
  private crouchW = 0;
  private poseW = 0;
  private poseName = '';
  private dead = false;
  private deathW = 0;
  lastT: number | undefined;

  constructor(private group: THREE.Group, private rig: OperatorRig) {
    this.mixer = new THREE.AnimationMixer(group);
    for (const name of Object.keys(rig.clips) as OperatorClipName[]) {
      const action = this.mixer.clipAction(rig.clips[name]);
      action.enabled = true;
      this.actions.set(name, action);
    }
    for (const name of ['idle', 'walk', 'run'] as const) {
      const a = this.actions.get(name)!;
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.play();
    }
    for (const name of ['aim', 'crouch'] as const) {
      const a = this.actions.get(name)!;
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.setEffectiveWeight(0);
      a.play();
    }
    for (const name of ['fire', 'hit'] as const) {
      const a = this.actions.get(name)!;
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = false;
    }
    const death = this.actions.get('death')!;
    death.setLoop(THREE.LoopOnce, 1);
    death.clampWhenFinished = true;
    death.setEffectiveWeight(0);
  }

  triggerFire() {
    if (this.dead) return;
    const a = this.actions.get('fire')!;
    a.reset(); a.setEffectiveWeight(1); a.play();
  }
  triggerHit() {
    if (this.dead) return;
    const a = this.actions.get('hit')!;
    a.reset(); a.setEffectiveWeight(1); a.play();
  }
  get isDead() { return this.dead; }
  /** Current blend weights — debug/tests/HUD. */
  weights() {
    const w = (n: OperatorClipName) => this.actions.get(n)!.getEffectiveWeight();
    return {idle: w('idle'), walk: w('walk'), run: w('run'),
      aim: this.aimW, crouch: this.crouchW, death: this.deathW,
      pose: this.poseW, poseName: this.poseName};
  }

  update(dt: number, input: OperatorAnimInput = {}) {
    dt = Math.min(Math.max(dt, 0), 0.1);
    const speed = Math.abs(input.speed ?? 0);
    // death latch + revive
    if (input.dead && !this.dead) {
      this.dead = true;
      const d = this.actions.get('death')!;
      d.reset(); d.play();
    } else if (!input.dead && this.dead) {
      this.dead = false;
      const d = this.actions.get('death')!;
      d.stop(); d.setEffectiveWeight(0);
      this.deathW = 0;
    }
    this.deathW += ((this.dead ? 1 : 0) - this.deathW) * Math.min(1, dt * 7);
    if (this.dead && this.deathW > 0.999) this.deathW = 1;

    // locomotion blend by speed
    const loco = smoothstep(0.2, 1.4, speed);
    const runFrac = smoothstep(3.0, 4.4, speed);
    const alive = 1 - this.deathW;
    this.actions.get('idle')!.setEffectiveWeight((1 - loco) * alive);
    this.actions.get('walk')!.setEffectiveWeight(loco * (1 - runFrac) * alive);
    this.actions.get('run')!.setEffectiveWeight(loco * runFrac * alive);
    this.actions.get('death')!.setEffectiveWeight(this.deathW);
    // stride rate follows ground speed (no foot skating by construction
    // of the blend; exact foot-lock would need IK — documented gap)
    this.actions.get('walk')!.setEffectiveTimeScale(
      input.phase !== undefined ? 0 : Math.min(1.7, Math.max(0.6, speed / 2.2)));
    this.actions.get('run')!.setEffectiveTimeScale(
      input.phase !== undefined ? 0 : Math.min(1.5, Math.max(0.8, speed / 4.6)));

    // additive layers ease toward targets
    const ease = Math.min(1, dt * 10);
    this.aimW += (((input.aiming && !this.dead) ? 1 : 0) - this.aimW) * ease;
    this.crouchW += ((Math.min(1, Math.max(0, input.crouch ?? 0)) *
      (this.dead ? 0 : 1)) - this.crouchW) * ease;
    this.actions.get('aim')!.setEffectiveWeight(this.aimW);
    this.actions.get('crouch')!.setEffectiveWeight(this.crouchW);

    // preview pose layer
    const wantPose = input.pose && POSE_CLIPS[input.pose] ? input.pose : '';
    if (wantPose !== this.poseName) {
      if (this.poseName) {
        const old = this.actions.get(POSE_CLIPS[this.poseName]!)!;
        old.setEffectiveWeight(0); old.stop();
      }
      this.poseName = wantPose;
      this.poseW = 0;
      if (wantPose) {
        const a = this.actions.get(POSE_CLIPS[wantPose]!)!;
        a.setLoop(THREE.LoopRepeat, Infinity);
        a.reset(); a.play();
      }
    }
    if (this.poseName) {
      this.poseW += (1 - this.poseW) * Math.min(1, dt * 6);
      this.actions.get(POSE_CLIPS[this.poseName]!)!
        .setEffectiveWeight(this.poseW * alive);
    }

    this.mixer.update(dt);
    // stride sync: pin gait cycle to the caller's phase, then re-apply
    if (input.phase !== undefined && speed > 0.05 && !this.dead) {
      const frac = ((input.phase / (Math.PI * 2)) % 1 + 1) % 1;
      this.actions.get('walk')!.time = frac * this.rig.clips.walk.duration;
      this.actions.get('run')!.time = frac * this.rig.clips.run.duration;
      this.mixer.update(0);
    }
    // accent trim breathes on the 120 BPM beat (0.5 s period)
    const accent = this.group.userData.accentMat as
      THREE.MeshStandardMaterial | undefined;
    if (accent && input.t !== undefined) {
      const beat = 1 - Math.abs(((input.t % 0.5) / 0.5) * 2 - 1);
      accent.emissiveIntensity = 1.05 + beat * 0.55;
    }
    if (input.t !== undefined) this.lastT = input.t;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.group);
  }
}

/** Get (or lazily create) the animator for an operator group. Returns
 *  undefined for non-rigged groups (e.g. a GLB operator swap-in with
 *  no rig userData) so callers can fall back gracefully. */
export function getOperatorAnimator(
    group: THREE.Group): OperatorAnimator | undefined {
  const existing = group.userData.animator as OperatorAnimator | undefined;
  if (existing) return existing;
  const rig = group.userData.rig as OperatorRig | undefined;
  if (!rig) return undefined;
  const animator = new OperatorAnimator(group, rig);
  group.userData.animator = animator;
  return animator;
}
