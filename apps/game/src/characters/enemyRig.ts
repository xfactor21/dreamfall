import * as THREE from 'three';
import {mergeGeometries, mergeVertices}
  from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Enemy skeletal skinning + clips (0.10 Passes 1-3).
 *
 *  Enemy GLBs ship 0 skins / 0 animations (see tools/glb-report.mjs)
 *  and the procedural fallbacks are loose named part meshes, so there
 *  is no authored skeleton to play. collectEnemyParts() therefore
 *  builds a real per-enemy skeleton at spawn:
 *
 *  Pass 1 — skinning. Every mesh is classified by name (leg/arm/head/
 *  tail/wing/rotor/orbit/gear/jaw/eye/...; unnamed meshes inherit a
 *  classified ancestor group name, e.g. fallback rotor blades).
 *  Classified meshes cluster into part groups (fallback limb() emits
 *  a cylinder + two joint spheres per segment; head/eye/wing/tail
 *  accessories cluster by proximity), each group gets a THREE.Bone at
 *  its anatomical pivot (legs/arms/tails at the top of their bounds,
 *  heads at the bottom/neck, wings at the inner edge), and bones form
 *  a hierarchy: torso -> limbs/head/wings/..., thigh -> shin -> paw,
 *  upper-arm -> forearm, head -> jaw/eyes. Unclassified meshes
 *  (lance, shield, teeth, pauldrons, claws...) attach to the nearest
 *  limb/head bone by bounds distance; core-body names and large
 *  meshes attach to the torso. Geometry is baked into visual-local
 *  space (cloned first — shared GLB masters are never mutated),
 *  given smooth skin weights (primary bone + strongest secondary
 *  bone near a joint: parent blend at the part pivot, child blend
 *  near child pivots, distance falloff, max 2 influences, normalised
 *  to sum 1), merged by material into SkinnedMeshes and bound to a
 *  THREE.Skeleton. Hit detection is unaffected: dummies raycast a
 *  separate capsule carrying userData.dummy, never the visual parts;
 *  merged meshes still record every source part name/kind/userData
 *  in userData.parts/partKinds/sourceUserData.
 *
 *  Pass 2 — clips. idle/walk/run/aim/fire/hit/death are authored per
 *  enemy from its bone names (gait phase by part index, sprawl by
 *  side) and blended in an AnimationMixer by speed/state, phase-
 *  pinned to the caller's gait phase like the operator rig. aim is
 *  an additive layer eased by the telegraph flag; fire/hit are
 *  additive layers weighted by the caller's decaying 0..1 amounts
 *  (pinned at their peak keyframe, matching the old overlay
 *  semantics); death is scrubbed by the caller's 0..1 progress.
 *  Special parts that must not deform (rotor/orbit/gear/eye/
 *  pendulum) plus wing/jaw/tail/tendril/fin keep procedural motion
 *  applied to their bones after the mixer, so they inherit torso/
 *  head motion while flapping/spinning/pulsing.
 *
 *  Pass 3 — audit/fallback. Non-finite geometry is dropped, weights
 *  are validated finite/summing to 1, rest bounds are preserved by
 *  construction (bind pose = baked geometry), a single unclassified
 *  mesh still gets a torso bone + clips, an empty visual returns no
 *  parts, and disposeEnemySkin() releases mixer/skeleton resources
 *  (geometry/material disposal stays with the owner, dummies.ts).
 *
 *  Honest scope: pivots/weights are inferred from part names and
 *  bounds, not painted on a sculpted mesh — joint deformation is a
 *  smooth 2-bone blend around approximated joints, and clips are
 *  hand-authored keyframes, not mocap. The public API
 *  (collectEnemyParts/animateEnemyParts/resetEnemyParts) is
 *  unchanged from the rigid-overlay era; EnemyAnimPart.o now points
 *  at the part's Bone instead of its mesh. */

export type EnemyPartKind =
  | 'torso' | 'wing' | 'rotor' | 'orbit' | 'paw' | 'leg' | 'arm' | 'head'
  | 'tail' | 'tendril' | 'gear' | 'jaw' | 'fin' | 'eye' | 'pendulum';

export interface EnemyAnimPart {
  /** The part's Bone for skinned enemies (mesh for legacy parts). */
  o: THREE.Object3D;
  kind: EnemyPartKind;
  /** -1 left / +1 right (from name or bounds centre x). */
  side: number;
  /** Encounter order within its kind — phases multi-leg gaits. */
  index: number;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  /** Representative source part name (e.g. 'thigh', 'wing-left'). */
  name?: string;
  /** Shared skin rig, present on every part of a skinned enemy. */
  rig?: EnemySkinRig;
}

const CLASSIFY: [RegExp, EnemyPartKind][] = [
  [/^wing-/, 'wing'],
  [/^rotor-(?!arm)/, 'rotor'], // rotor-arm is a support strut, not a rotor
  [/pendulum-bob/, 'pendulum'],
  [/^orbit-/, 'orbit'],
  [/^(paw|toe-claws|root-foot|foot|shoe)/, 'paw'],
  [/(leg|thigh|shin|greave)/, 'leg'],
  [/(upper-arm|forearm|branch-arm|lance-arm|shield-arm|bow-arm|draw-arm|(^|-)arm(-|$))/, 'arm'],
  [/^(head|hood|face|cap$|top-hat|helm$|mask|grin)/, 'head'],
  [/(^|-)face(-|$)/, 'head'], // void-face
  [/^jaw/, 'jaw'],
  [/(^|-)tail(-|$)/, 'tail'], // tail, glow-tail, thread-tail, tail-tip
  [/^tendril/, 'tendril'],
  [/(^chest-gear|^back-gear|^shoulder-gear)/, 'gear'], // not gear-shield
  [/(echo-fin|crest-fin|(^|-)fin(-|$))/, 'fin'],
  [/(eye|visor)/, 'eye'],
];
export function classifyEnemyPart(name: string): EnemyPartKind | undefined {
  // Sockets/lids/lashes frame the eye; they must not pulse with it.
  // Rotor support struts are body, not spinning rotors or arms.
  if (/(socket|lid|lashes|rotor-arm)/.test(name)) return undefined;
  for (const [re, kind] of CLASSIFY) if (re.test(name)) return kind;
  return undefined;
}

/** Pivot placement inside the part bounds, per kind. */
function pivotFor(kind: EnemyPartKind, box: THREE.Box3, side: number) {
  const c = box.getCenter(new THREE.Vector3());
  switch (kind) {
    case 'leg': case 'arm': case 'tail': case 'tendril': case 'fin':
      return new THREE.Vector3(c.x, box.max.y, c.z); // hip/shoulder/root
    case 'head': case 'jaw':
      return new THREE.Vector3(c.x, box.min.y, c.z); // neck
    case 'wing':
      return new THREE.Vector3(side < 0 ? box.max.x : box.min.x, c.y, c.z);
    default:
      return c; // rotor/orbit/gear/eye/paw/pendulum/torso spin or pulse in place
  }
}

const clamp = (v: number, a: number, b: number) =>
  Math.min(b, Math.max(a, v));
const smoothstep = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
/** Kinds driven procedurally on their bones (no clip tracks), so
 *  spin/flap/pulse motion is never fought by the mixer. */
const SPECIAL_KINDS = new Set<EnemyPartKind>([
  'wing', 'rotor', 'orbit', 'gear', 'eye', 'jaw', 'tail', 'tendril',
  'fin', 'pendulum',
]);
/** Kinds whose vertices stay rigid on their bone: blending a spinning
 *  rotor or pulsing eye toward the torso would visibly wobble it. */
const RIGID_KINDS = new Set<EnemyPartKind>([
  'rotor', 'orbit', 'gear', 'eye', 'pendulum',
]);
/** Unclassified core-body names that always belong to the torso bone,
 *  however close a limb/head bounds box happens to be. */
const TORSO_NAME =
  /(torso|belly|chest|cloak|robe|shell|body|trunk|canopy|shoulders|hips|abdomen|thorax|gown|cape|coat|stem|heart-(body|mass|lobe)|statue|spool|barrel|boiler|back-tank|spine-shard)/;

interface SourceMesh {
  mesh: THREE.Mesh;
  name: string;
  kind?: EnemyPartKind;
  geo: THREE.BufferGeometry; // baked into visual-local space, owned
  box: THREE.Box3;
  centre: THREE.Vector3;
  diag: number;
}
interface PartGroup {
  kind: EnemyPartKind;
  name: string;
  sources: SourceMesh[];
  box: THREE.Box3;
  centre: THREE.Vector3;
  diag: number;
  side: number;
  index: number;
  /** Limb chain rank: 0 upper, 1 lower (shin/forearm), 2 paw. */
  rank: number;
  family: 'leg' | 'arm' | undefined;
  pivot: THREE.Vector3;
  parent?: PartGroup; // undefined = torso bone
  children: PartGroup[];
  bone?: THREE.Bone;
  boneIndex: number;
}

function limbRank(kind: EnemyPartKind, name: string): number {
  if (kind === 'paw') return 2;
  if (/(shin|greave|leg-lower|forearm)/.test(name)) return 1;
  return 0;
}
const boxGap = (a: THREE.Box3, b: THREE.Box3) => {
  const dx = Math.max(0, Math.max(a.min.x - b.max.x, b.min.x - a.max.x));
  const dy = Math.max(0, Math.max(a.min.y - b.max.y, b.min.y - a.max.y));
  const dz = Math.max(0, Math.max(a.min.z - b.max.z, b.min.z - a.max.z));
  return Math.hypot(dx, dy, dz);
};

// ---------------------------------------------------------------------------
// Clips, authored per enemy from its bone set. Durations match the
// operator library; gait sign alternates by part index so multi-leg
// enemies phase like the old overlay (even index = left/forward).
// ---------------------------------------------------------------------------
export type EnemyClipName =
  | 'idle' | 'walk' | 'run' | 'aim' | 'fire' | 'hit' | 'death';
export const ENEMY_CLIP_NAMES: EnemyClipName[] = [
  'idle', 'walk', 'run', 'aim', 'fire', 'hit', 'death',
];
type Euler3 = [number, number, number];
const qTrack = (bone: string, times: number[], eulers: Euler3[]) => {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [x, y, z] of eulers) {
    q.setFromEuler(e.set(x, y, z));
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
};
const pTrack = (bone: string, times: number[], pts: [number, number, number][]) =>
  new THREE.VectorKeyframeTrack(`${bone}.position`, times, pts.flat());
const cyc = (dur: number) => [0, dur * 0.25, dur * 0.5, dur * 0.75, dur];

function buildEnemyClips(
    torso: THREE.Bone, torsoBase: THREE.Vector3, height: number,
    groups: PartGroup[]): Record<EnemyClipName, THREE.AnimationClip> {
  const tracks: Record<EnemyClipName, THREE.KeyframeTrack[]> = {
    idle: [], walk: [], run: [], aim: [], fire: [], hit: [], death: [],
  };
  const bobScale = clamp(height / 2, 0.6, 1.4);
  const tp = (dy: number, dz = 0): [number, number, number] =>
    [torsoBase.x, torsoBase.y + dy, torsoBase.z + dz];
  // torso: breathing / gait bob+lean / aim twist / recoil / flinch / slump
  const idleT = [0, 1.2, 2.4];
  tracks.idle.push(
    pTrack(torso.name, idleT, [tp(0), tp(0.012 * bobScale), tp(0)]),
    qTrack(torso.name, idleT,
      [[0.03, 0, 0.012], [0.045, 0, -0.012], [0.03, 0, 0.012]]));
  const gaitTorso = (dur: number, lean: number, bob: number) => {
    const t = cyc(dur);
    return [
      pTrack(torso.name, t, [tp(-bob * 0.4), tp(bob), tp(-bob * 0.4),
        tp(bob), tp(-bob * 0.4)]),
      qTrack(torso.name, t, [[lean, -0.06, 0.03], [lean, 0, 0],
        [lean, 0.06, -0.03], [lean, 0, 0], [lean, -0.06, 0.03]]),
    ];
  };
  tracks.walk.push(...gaitTorso(0.8, 0.07, 0.022 * bobScale));
  tracks.run.push(...gaitTorso(0.56, 0.16, 0.045 * bobScale));
  tracks.aim.push(
    qTrack(torso.name, [0, 1], [[0, 0, 0], [0.07, -0.12, 0]]));
  tracks.fire.push(qTrack(torso.name, [0, 0.05, 0.22],
    [[0, 0, 0], [-0.06, 0.05, 0], [0, 0, 0]]));
  tracks.hit.push(qTrack(torso.name, [0, 0.09, 0.38],
    [[0, 0, 0], [-0.16, 0.3, 0.1], [0, 0, 0]]));
  const drop = Math.min(0.3, height * 0.12);
  tracks.death.push(
    pTrack(torso.name, [0, 0.45, 1.15],
      [tp(0), tp(-drop * 0.55, -0.05), tp(-drop, -0.1)]),
    qTrack(torso.name, [0, 0.45, 1.15],
      [[0, 0, 0], [0.3, 0.08, 0.09], [0.38, 0.1, 0.12]]));

  for (const g of groups) {
    if (SPECIAL_KINDS.has(g.kind) || !g.bone) continue;
    const b = g.bone.name;
    const s = g.index % 2 ? -1 : 1; // even index leads the gait
    const side = g.side;
    if (g.kind === 'leg' && g.rank === 0) {
      tracks.idle.push(qTrack(b, idleT,
        [[0.015 * s, 0, 0.01 * side], [-0.015 * s, 0, 0.01 * side],
         [0.015 * s, 0, 0.01 * side]]));
      const swing = (dur: number, amp: number) => qTrack(b, cyc(dur),
        [[-s * amp, 0, 0.03 * side], [0, 0, 0.03 * side],
         [s * amp, 0, 0.03 * side], [0, 0, 0.03 * side],
         [-s * amp, 0, 0.03 * side]]);
      tracks.walk.push(swing(0.8, 0.55));
      tracks.run.push(swing(0.56, 0.85));
      tracks.aim.push(qTrack(b, [0, 1], [[0, 0, 0], [s * 0.08, 0, 0.05 * side]]));
      tracks.hit.push(qTrack(b, [0, 0.09, 0.38],
        [[0, 0, 0], [s * 0.2, 0, 0.12 * side], [0, 0, 0]]));
      tracks.death.push(qTrack(b, [0, 0.5, 1.15],
        [[0, 0, 0], [s * 0.42, 0, 0.3 * side], [s * 0.5, 0, 0.35 * side]]));
    } else if (g.kind === 'leg' && g.rank === 1) {
      // knee flex peaks in swing-through, phase-mirrored by gait sign
      const knee = (dur: number, amp: number) => qTrack(b, cyc(dur),
        s > 0
          ? [[0.12, 0, 0], [amp * 0.45, 0, 0], [0.18, 0, 0], [amp, 0, 0], [0.12, 0, 0]]
          : [[0.18, 0, 0], [amp, 0, 0], [0.12, 0, 0], [amp * 0.45, 0, 0], [0.18, 0, 0]]);
      tracks.idle.push(qTrack(b, idleT,
        [[0.04, 0, 0], [0.06, 0, 0], [0.04, 0, 0]]));
      tracks.walk.push(knee(0.8, 0.75));
      tracks.run.push(knee(0.56, 1.2));
      tracks.death.push(qTrack(b, [0, 0.6, 1.15],
        [[0, 0, 0], [0.5, 0, 0], [0.42, 0, 0]]));
    } else if (g.kind === 'paw') {
      const ankle = (dur: number) => qTrack(b, cyc(dur),
        s > 0
          ? [[-0.18, 0, 0], [0.08, 0, 0], [0.38, 0, 0], [-0.28, 0, 0], [-0.18, 0, 0]]
          : [[0.38, 0, 0], [-0.28, 0, 0], [-0.18, 0, 0], [0.08, 0, 0], [0.38, 0, 0]]);
      tracks.walk.push(ankle(0.8));
      tracks.run.push(ankle(0.56));
      tracks.death.push(qTrack(b, [0, 1.15], [[0, 0, 0], [0.4, 0, 0]]));
    } else if (g.kind === 'arm' && g.rank === 0) {
      tracks.idle.push(qTrack(b, idleT,
        [[0.04 * s, 0, 0.05 * side], [-0.02 * s, 0, 0.08 * side],
         [0.04 * s, 0, 0.05 * side]]));
      const swing = (dur: number, amp: number) => qTrack(b, cyc(dur),
        [[s * amp, 0, 0.06 * side], [0, 0, 0.06 * side],
         [-s * amp, 0, 0.06 * side], [0, 0, 0.06 * side],
         [s * amp, 0, 0.06 * side]]); // counter-swing vs same-side leg
      tracks.walk.push(swing(0.8, 0.45));
      tracks.run.push(swing(0.56, 0.68));
      tracks.aim.push(qTrack(b, [0, 1],
        [[0, 0, 0], [-0.55, 0, 0.12 * side]])); // raise to aim
      tracks.fire.push(qTrack(b, [0, 0.05, 0.22],
        [[0, 0, 0], [0.35, 0, -0.04 * side], [0, 0, 0]]));
      tracks.hit.push(qTrack(b, [0, 0.09, 0.38],
        [[0, 0, 0], [0.4, 0, 0.3 * side], [0, 0, 0]]));
      tracks.death.push(qTrack(b, [0, 0.5, 1.15],
        [[0, 0, 0], [0.6, 0, 0.48 * side], [0.7, 0, 0.55 * side]]));
    } else if (g.kind === 'arm' && g.rank === 1) {
      const elbow = (dur: number, amp: number) => qTrack(b, cyc(dur),
        [[amp, 0, 0], [amp - 0.18, 0, 0], [amp, 0, 0],
         [amp - 0.18, 0, 0], [amp, 0, 0]]);
      tracks.idle.push(qTrack(b, idleT,
        [[-0.1, 0, 0], [-0.16, 0, 0], [-0.1, 0, 0]]));
      tracks.walk.push(elbow(0.8, -0.28));
      tracks.run.push(elbow(0.56, -0.85));
      tracks.aim.push(qTrack(b, [0, 1], [[0, 0, 0], [-0.25, 0, 0]]));
      tracks.fire.push(qTrack(b, [0, 0.05, 0.22],
        [[0, 0, 0], [0.15, 0, 0], [0, 0, 0]]));
      tracks.hit.push(qTrack(b, [0, 0.09, 0.38],
        [[0, 0, 0], [0.3, 0, 0], [0, 0, 0]]));
      tracks.death.push(qTrack(b, [0, 1.15], [[0, 0, 0], [-0.4, 0, 0]]));
    } else if (g.kind === 'head') {
      tracks.idle.push(qTrack(b, [0, 0.8, 1.6, 2.4],
        [[0, 0.18, 0], [0.02, -0.14, 0.02], [0, 0.06, -0.02], [0, 0.18, 0]]));
      const headGait = (dur: number, pitch: number) => qTrack(b, cyc(dur),
        [[pitch, -0.04 * s, 0], [pitch, 0, 0], [pitch, 0.04 * s, 0],
         [pitch, 0, 0], [pitch, -0.04 * s, 0]]);
      tracks.walk.push(headGait(0.8, -0.06));
      tracks.run.push(headGait(0.56, -0.13));
      tracks.aim.push(qTrack(b, [0, 1], [[0, 0, 0], [0.04, 0.1, 0]]));
      tracks.fire.push(qTrack(b, [0, 0.05, 0.22],
        [[0, 0, 0], [-0.12, 0, 0], [0, 0, 0]]));
      tracks.hit.push(qTrack(b, [0, 0.09, 0.38],
        [[0, 0, 0], [-0.3, 0.25, 0.12], [0, 0, 0]]));
      tracks.death.push(qTrack(b, [0, 0.5, 1.15],
        [[0, 0, 0], [0.4, 0.26, 0.18], [0.45, 0.3, 0.22]]));
    }
  }
  const clips = {
    idle: new THREE.AnimationClip('idle', 2.4, tracks.idle),
    walk: new THREE.AnimationClip('walk', 0.8, tracks.walk),
    run: new THREE.AnimationClip('run', 0.56, tracks.run),
    aim: new THREE.AnimationClip('aim', 1, tracks.aim),
    fire: new THREE.AnimationClip('fire', 0.22, tracks.fire),
    hit: new THREE.AnimationClip('hit', 0.38, tracks.hit),
    death: new THREE.AnimationClip('death', 1.15, tracks.death),
  };
  for (const clip of [clips.aim, clips.fire, clips.hit])
    THREE.AnimationUtils.makeClipAdditive(clip);
  return clips;
}

export interface EnemyAnimInput {
  /** Measured ground speed m/s (drives gait amplitude). */
  speed: number;
  /** Gait phase radians (2π = one cycle), caller-advanced. */
  phase: number;
  t: number;
  dt: number;
  /** Combat state: patrol|engage|strafe|cover|retreat|dead. */
  state: string;
  /** Telegraphing / about to fire — arms raise, jaw opens, eyes flare. */
  aiming?: boolean;
  /** 0..1 hit-flinch amount (decays in the caller). */
  hit?: number;
  /** 0..1 fire-recoil amount (decays in the caller). */
  fire?: number;
  /** 0..1 death progress — parts sprawl as the body falls. */
  death?: number;
}

export interface EnemySkinStats {
  sourceMeshes: number;
  skinnedMeshes: number;
  bones: number;
  vertices: number;
  /** Vertices with 2 bone influences (smooth joint blend). */
  smoothVertices: number;
  droppedMeshes: number;
}

/** One enemy's skeleton + merged SkinnedMeshes + clip mixer. */
export class EnemySkinRig {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<EnemyClipName, THREE.AnimationAction>();
  private aimW = 0;
  private deathW = 0;
  private disposed = false;
  constructor(
    readonly visual: THREE.Group,
    readonly root: THREE.Bone,
    readonly bones: THREE.Bone[],
    readonly skeleton: THREE.Skeleton,
    readonly meshes: THREE.SkinnedMesh[],
    readonly clips: Record<EnemyClipName, THREE.AnimationClip>,
    readonly parts: EnemyAnimPart[],
    readonly stats: EnemySkinStats,
  ) {
    this.mixer = new THREE.AnimationMixer(visual);
    for (const name of ENEMY_CLIP_NAMES) {
      const action = this.mixer.clipAction(clips[name]);
      action.enabled = true;
      action.setEffectiveWeight(0);
      // Locomotion/idle advance or phase-pin; additive + death layers
      // are pinned/scrubbed by update(), so their clocks stay frozen.
      if (name !== 'idle') action.setEffectiveTimeScale(0);
      action.setLoop(
        name === 'death' || name === 'fire' || name === 'hit'
          ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = true;
      action.play();
      this.actions.set(name, action);
    }
  }
  get isDisposed() { return this.disposed; }
  /** Current blend weights — debug/tests/HUD. */
  weights() {
    const w = (n: EnemyClipName) => this.actions.get(n)!.getEffectiveWeight();
    return {idle: w('idle'), walk: w('walk'), run: w('run'),
      aim: w('aim'), fire: w('fire'), hit: w('hit'), death: w('death')};
  }
  update(i: EnemyAnimInput) {
    if (this.disposed) return;
    const dt = clamp(i.dt, 0, 0.1);
    const speed = Math.abs(i.speed);
    const death = clamp(i.death ?? (i.state === 'dead' ? 1 : 0), 0, 1);
    this.deathW = death;
    const alive = 1 - death;
    const loco = smoothstep(0.2, 1.4, speed);
    const runFrac = smoothstep(3.0, 4.4, speed);
    const set = (n: EnemyClipName, weight: number, time?: number) => {
      const a = this.actions.get(n)!;
      a.setEffectiveWeight(weight);
      if (time !== undefined) a.time = time;
    };
    set('idle', (1 - loco) * alive);
    // Phase-pin gait clips to the caller's phase (offset so clip hip
    // swing matches the old overlay's sin(phase) convention).
    const frac = (((i.phase + Math.PI / 2) / (Math.PI * 2)) % 1 + 1) % 1;
    set('walk', loco * (1 - runFrac) * alive, frac * this.clips.walk.duration);
    set('run', loco * runFrac * alive, frac * this.clips.run.duration);
    this.aimW += (((i.aiming && death < 1) ? 1 : 0) - this.aimW) *
      Math.min(1, dt * 10);
    set('aim', this.aimW * alive, this.clips.aim.duration);
    // Caller decays hit/fire 1->0; weight by amount at the peak key.
    set('fire', clamp(i.fire ?? 0, 0, 1) * alive, 0.05);
    set('hit', clamp(i.hit ?? 0, 0, 1) * alive, 0.09);
    set('death', death, death * this.clips.death.duration);
    this.mixer.update(dt);
    animateSpecialParts(this.parts, i, death);
  }
  /** Rest pose + zeroed layers (respawn). */
  reset() {
    if (this.disposed) return;
    this.aimW = 0;
    this.deathW = 0;
    for (const a of this.actions.values()) {
      a.setEffectiveWeight(0);
      a.time = 0;
    }
    this.mixer.update(0); // zero weights -> original (rest) state
    for (const p of this.parts) {
      p.o.position.copy(p.basePos);
      p.o.rotation.copy(p.baseRot);
      p.o.scale.copy(p.baseScale);
    }
  }
  /** Release mixer + skeleton GPU resources. Geometry/material
   *  disposal stays with the owner (dummies traverse), because GLB
   *  master materials/geometries are shared. Idempotent. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.visual);
    this.skeleton.dispose();
  }
}

/** Procedural motion for special-kind bones, applied after the mixer
 *  (these bones carry no clip tracks). Formulas preserve the old
 *  rigid-overlay behaviour, now inheriting torso/head motion. */
function animateSpecialParts(
    parts: EnemyAnimPart[], i: EnemyAnimInput, death: number) {
  const gait = Math.min(1, Math.abs(i.speed) / 2.6);
  const hit = i.hit ?? 0, fire = i.fire ?? 0;
  const aim = i.aiming ? 1 : 0;
  const alive = 1 - death;
  for (const p of parts) {
    const o = p.o;
    switch (p.kind) {
      case 'wing':
        o.rotation.z = p.baseRot.z + p.side *
          (Math.sin(i.t * 17 + p.index) * (0.4 + gait * 0.3) * alive
            + death * 0.55); // flap, then droop on death
        break;
      case 'rotor':
        o.rotation.y += i.dt * 42 * alive;
        break;
      case 'orbit':
        o.rotation.y += i.dt * 1.6 * alive;
        o.position.y = p.basePos.y +
          Math.sin(i.t * 2.2 + p.index * 1.7) * 0.05 * alive;
        break;
      case 'pendulum':
        o.rotation.z = p.baseRot.z + Math.sin(i.t * 2.4) * 0.5 * alive;
        o.rotation.x = p.baseRot.x + Math.cos(i.t * 2.4) * 0.18 * alive;
        break;
      case 'gear':
        o.rotation.z = p.baseRot.z +
          i.t * (0.8 + gait * 1.6) * (p.index % 2 ? -1 : 1) * alive;
        break;
      case 'jaw':
        o.rotation.x = p.baseRot.x + (aim ? 0.32 + Math.sin(i.t * 14) * 0.08
          : Math.max(0, Math.sin(i.t * 2.6)) * 0.1) + death * 0.5;
        break;
      case 'tail':
        o.rotation.z = p.baseRot.z +
          Math.sin(i.t * 2.8 + p.index) * 0.3 * alive;
        o.rotation.x = p.baseRot.x +
          (Math.cos(i.t * 2.1) * 0.12 - gait * 0.15) * alive + death * 0.3;
        break;
      case 'tendril':
        o.rotation.z = p.baseRot.z +
          Math.sin(i.t * 3.1 + p.index * 1.05) * 0.28 * alive;
        o.rotation.x = p.baseRot.x +
          Math.cos(i.t * 2.6 + p.index * 0.9) * 0.18 * alive;
        break;
      case 'fin':
        o.rotation.z = p.baseRot.z +
          p.side * Math.sin(i.t * 6 + p.index * 1.3) * 0.18 * alive;
        break;
      case 'eye': {
        const pulse = (1 + aim * 0.35 + hit * 0.2 + fire * 0.1 +
          Math.sin(i.t * 4 + p.index) * 0.05) * (1 - death * 0.45);
        o.scale.copy(p.baseScale).multiplyScalar(Math.max(0.05, pulse));
        break;
      }
      default:
        break; // clip-driven kinds
    }
  }
}

/** Effective part name: the mesh's own, else nearest named ancestor
 *  below `visual` (fallback rotor groups carry the name, blades don't). */
function effectiveName(mesh: THREE.Mesh, visual: THREE.Group): string {
  if (mesh.name) return mesh.name;
  let o: THREE.Object3D | null = mesh.parent;
  while (o && o !== visual) {
    if (o.name) return o.name;
    o = o.parent;
  }
  return '';
}

function gatherSources(visual: THREE.Group):
    {sources: SourceMesh[]; dropped: number} {
  visual.updateMatrixWorld(true);
  const invVisual = new THREE.Matrix4().copy(visual.matrixWorld).invert();
  const sources: SourceMesh[] = [];
  let dropped = 0;
  const meshes: THREE.Mesh[] = [];
  visual.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
  for (const mesh of meshes) {
    if (!mesh.geometry?.attributes.position) { dropped++; continue; }
    const rel = new THREE.Matrix4()
      .multiplyMatrices(invVisual, mesh.matrixWorld);
    // Clone before baking: shared GLB master geometry is never mutated.
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(rel);
    // Indexed geometry stays indexed (weights are position-based, so
    // shared vertices blend consistently); buckets normalise mixed
    // indexed/non-indexed sets at merge time instead of tripling
    // every vertex up front.
    for (const attr of Object.keys(geo.attributes))
      if (!['position', 'normal', 'uv', 'color'].includes(attr))
        geo.deleteAttribute(attr);
    geo.morphAttributes = {};
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      const n = geo.attributes.position!.count;
      geo.setAttribute('uv',
        new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (!Array.isArray(mesh.material)) geo.clearGroups();
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const pos = geo.attributes.position!;
    let finite = Number.isFinite(box.min.x) && Number.isFinite(box.max.x);
    if (finite) { // sampled NaN guard over the baked positions
      const arr = pos.array as ArrayLike<number>;
      for (let k = 0; k < arr.length; k += 97)
        if (!Number.isFinite(arr[k]!)) { finite = false; break; }
    }
    if (!finite || pos.count === 0) { dropped++; geo.dispose(); continue; }
    const name = effectiveName(mesh, visual);
    sources.push({mesh, name, kind: classifyEnemyPart(name), geo, box,
      centre: box.getCenter(new THREE.Vector3()),
      diag: box.min.distanceTo(box.max)});
  }
  return {sources, dropped};
}

/** Cluster classified meshes into part groups. Head/eye/wing/tail
 *  accessories merge by proximity regardless of name (head+helm,
 *  sclera+iris+pupil, wing+rear wing, tail+tip); other kinds merge
 *  only same-name meshes whose centres are close (fallback limb
 *  cylinder + joint spheres), so same-name limbs on opposite sides
 *  stay separate bones. */
function clusterGroups(sources: SourceMesh[]): PartGroup[] {
  const PROXIMITY_KINDS = new Set<EnemyPartKind>(['head', 'eye', 'wing', 'tail']);
  const groups: PartGroup[] = [];
  for (const src of sources) {
    if (!src.kind) continue;
    let group = groups.find((g) => {
      if (g.kind !== src.kind) return false;
      if (PROXIMITY_KINDS.has(src.kind))
        return boxGap(g.box, src.box) < 0.09 ||
          g.centre.distanceTo(src.centre) < 0.45;
      return g.name === src.name &&
        g.centre.distanceTo(src.centre) < 0.45;
    });
    if (!group) {
      group = {kind: src.kind, name: src.name, sources: [],
        box: src.box.clone(), centre: src.centre.clone(), diag: src.diag,
        side: 1, index: 0, rank: limbRank(src.kind, src.name),
        family: src.kind === 'leg' || src.kind === 'paw' ? 'leg'
          : src.kind === 'arm' ? 'arm' : undefined,
        pivot: new THREE.Vector3(), children: [], boneIndex: -1};
      groups.push(group);
    }
    group.sources.push(src);
    group.box.union(src.box);
    group.centre = group.box.getCenter(new THREE.Vector3());
    group.diag = group.box.min.distanceTo(group.box.max);
  }
  // side + index in encounter order, counted per kind AND limb rank
  // so thigh/shin/paw of one leg share a gait phase (thigh, shin,
  // thigh, shin encounter order would otherwise phase every thigh
  // identically and mirror every knee).
  const counts = new Map<string, number>();
  for (const g of groups) {
    const key = `${g.kind}:${g.rank}`;
    const index = counts.get(key) ?? 0;
    g.index = index;
    counts.set(key, index + 1);
    g.side = g.name.includes('left') ? -1
      : g.name.includes('right') ? 1
      : g.centre.x < -0.02 ? -1 : g.centre.x > 0.02 ? 1
      : index % 2 ? 1 : -1;
    g.pivot = pivotFor(g.kind, g.box, g.side);
  }
  return groups;
}

/** Bone hierarchy: torso -> everything, with limb chains
 *  (thigh->shin->paw, upper-arm->forearm by nearest lower-rank
 *  same-family pivot) and head -> jaw/eye. Fins parent to the
 *  nearest arm/head when close (echo fins ride the forearms). */
function resolveParents(groups: PartGroup[]) {
  const head = groups.find((g) => g.kind === 'head');
  for (const g of groups) {
    if ((g.kind === 'jaw' || g.kind === 'eye') && head && g !== head) {
      g.parent = head;
    } else if (g.family && g.rank > 0) {
      let best: PartGroup | undefined;
      let bestDist = 0.9;
      for (const cand of groups) {
        if (cand.family !== g.family || cand.rank !== g.rank - 1) continue;
        const d = cand.pivot.distanceTo(g.pivot);
        if (d < bestDist) { bestDist = d; best = cand; }
      }
      g.parent = best;
    } else if (g.kind === 'fin') {
      let best: PartGroup | undefined;
      let bestScore = 0.3;
      for (const cand of groups) {
        if (cand.kind !== 'arm' && cand.kind !== 'head') continue;
        const score = boxGap(cand.box, g.box);
        if (score < bestScore) { bestScore = score; best = cand; }
      }
      g.parent = best;
    }
    if (g.parent) g.parent.children.push(g);
  }
}

/** Primary bone for an unclassified mesh: nearest limb/head group by
 *  bounds gap + centre distance, unless it is core body (name hint,
 *  large, or far from every group), which belongs to the torso. */
function assignUnclassified(
    src: SourceMesh, groups: PartGroup[], height: number):
    PartGroup | undefined {
  if (TORSO_NAME.test(src.name) || src.diag > 0.55 * height)
    return undefined;
  let best: PartGroup | undefined;
  let bestScore = 0.42;
  for (const g of groups) {
    if (!['leg', 'arm', 'paw', 'head', 'jaw', 'tail', 'tendril']
        .includes(g.kind)) continue;
    const score = boxGap(g.box, src.box) * 2 +
      g.centre.distanceTo(src.centre) * 0.35;
    if (score < bestScore) { bestScore = score; best = g; }
  }
  // Centreline meshes near a limb are usually body, not attachments
  // (shoulders/hips); head/jaw/tail attachments legitimately sit there.
  if (best && Math.abs(src.centre.x) < 0.16 &&
      !['head', 'jaw', 'tail'].includes(best.kind))
    return undefined;
  return best;
}

interface BlendCandidate {
  boneIndex: number;
  joint: THREE.Vector3;
  radius: number;
  maxWeight: number;
}
/** Secondary-bone candidates for vertices whose primary bone is
 *  `primary` (undefined = torso): parent blend at the part pivot,
 *  child blends near child pivots. Spinning/pulsing kinds are
 *  excluded both as primaries and as secondaries. */
function blendCandidates(
    primary: PartGroup | undefined, groups: PartGroup[],
    torsoIndex: number): BlendCandidate[] {
  const out: BlendCandidate[] = [];
  if (primary && RIGID_KINDS.has(primary.kind)) return out;
  if (primary) {
    out.push({
      boneIndex: primary.parent ? primary.parent.boneIndex : torsoIndex,
      joint: primary.pivot,
      radius: clamp(primary.diag * 0.55, 0.16, 0.42),
      maxWeight: 0.5,
    });
  }
  const children = primary ? primary.children
    : groups.filter((g) => !g.parent);
  for (const child of children) {
    if (RIGID_KINDS.has(child.kind)) continue;
    out.push({
      boneIndex: child.boneIndex,
      joint: child.pivot,
      radius: clamp(child.diag * 0.5, 0.15, 0.4),
      maxWeight: 0.45,
    });
  }
  return out;
}

/** Smooth 2-influence weights: primary bone + strongest secondary
 *  near a joint (distance falloff), normalised to sum 1. Returns the
 *  count of vertices that received a real second influence. */
function applySkinWeights(
    geo: THREE.BufferGeometry, primaryIndex: number,
    candidates: BlendCandidate[]): number {
  const pos = geo.attributes.position!;
  const n = pos.count;
  const idx = new Uint16Array(n * 4);
  const wgt = new Float32Array(n * 4);
  let smooth = 0;
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    let bestBone = -1;
    let bestW = 0;
    for (const c of candidates) {
      if (c.boneIndex === primaryIndex) continue;
      const d = v.distanceTo(c.joint);
      if (d >= c.radius) continue;
      const k = 1 - (d / c.radius) * (d / c.radius);
      const w = c.maxWeight * k * k;
      if (w > bestW) { bestW = w; bestBone = c.boneIndex; }
    }
    idx[i * 4] = primaryIndex;
    if (bestBone >= 0 && bestW > 0.01) {
      wgt[i * 4] = 1 - bestW;
      idx[i * 4 + 1] = bestBone;
      wgt[i * 4 + 1] = bestW;
      smooth++;
    } else {
      wgt[i * 4] = 1;
    }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4));
  return smooth;
}

/** Merge key: identical-looking standard materials merge even when
 *  they are distinct objects (GLB palette clones, fallback mat()
 *  calls); anything exotic merges only with itself. */
function materialKey(mat: THREE.Material): string {
  const m = mat as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial) return `uuid:${mat.uuid}`;
  return ['std', m.color.getHexString(), m.emissive.getHexString(),
    m.emissiveIntensity, m.roughness, m.metalness, m.transparent,
    m.opacity, m.side, m.flatShading, m.vertexColors,
    m.map?.uuid ?? '', m.emissiveMap?.uuid ?? '',
    m.alphaMap?.uuid ?? '', m.depthWrite].join('|');
}

/** Build (or return the existing) enemy skin rig for `visual` and
 *  return its animatable parts. Replaces the visual's loose part
 *  meshes with a torso-rooted Bone hierarchy + material-merged
 *  SkinnedMeshes in place. Idempotent while the rig is attached;
 *  a stale rig (GLB swap removed its meshes) is disposed and rebuilt.
 *  An empty / mesh-less visual returns []. */
export function collectEnemyParts(visual: THREE.Group): EnemyAnimPart[] {
  const existing = visual.userData.enemySkin as EnemySkinRig | undefined;
  if (existing && !existing.isDisposed &&
      existing.root.parent === visual &&
      existing.meshes.every((m) => m.parent === visual))
    return existing.parts;
  if (existing) {
    existing.dispose();
    delete visual.userData.enemySkin;
  }
  const {sources, dropped} = gatherSources(visual);
  if (sources.length === 0) return [];

  const overall = new THREE.Box3();
  for (const s of sources) overall.union(s.box);
  const size = overall.getSize(new THREE.Vector3());
  const height = Math.max(0.1, size.y);
  const groups = clusterGroups(sources);
  resolveParents(groups);

  // --- bones -------------------------------------------------------------
  const torsoPivot = new THREE.Vector3(
    (overall.min.x + overall.max.x) / 2,
    overall.min.y + height * 0.45,
    (overall.min.z + overall.max.z) / 2);
  const torso = new THREE.Bone();
  torso.name = 'eb-torso';
  torso.position.copy(torsoPivot);
  torso.userData = {kind: 'torso', partName: 'torso'};
  const bones: THREE.Bone[] = [torso];
  const torsoIndex = 0;
  for (const g of groups) {
    const bone = new THREE.Bone();
    bone.name = `eb-${g.kind}-${g.rank}-${g.index}`;
    bone.userData = {kind: g.kind, partName: g.name, side: g.side,
      index: g.index};
    g.bone = bone;
    g.boneIndex = bones.length;
    bones.push(bone);
  }
  for (const g of groups) {
    const parentBone = g.parent?.bone ?? torso;
    const parentPivot = g.parent?.pivot ?? torsoPivot;
    g.bone!.position.copy(g.pivot).sub(parentPivot);
    parentBone.add(g.bone!);
  }

  // --- weights -----------------------------------------------------------
  const groupOf = new Map<SourceMesh, PartGroup | undefined>();
  for (const g of groups) for (const s of g.sources) groupOf.set(s, g);
  for (const src of sources) {
    const primary = groupOf.get(src) ??
      assignUnclassified(src, groups, height);
    const primaryIndex = primary ? primary.boneIndex : torsoIndex;
    applySkinWeights(src.geo, primaryIndex,
      blendCandidates(primary, groups, torsoIndex));
  }


  // --- sculpt detail layer (0.11 sculpt pass) ---------------------------
  // Hand-sculpted condition audit: primitives/GLB parts read as perfect
  // machined shapes. Deterministic fbm displacement along normals +
  // vertex-colour variation breaks that perfection like a sculptor's
  // clay pass; physical clearcoat/sheen materials replace flat standard.
  // Honest limit: this is procedural sculpting, not authored sculpt —
  // no retopology, no baked normal/AO maps, no painted detail.
  const hash3=(x:number,y:number,z:number)=>{
    let h=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;
    return h-Math.floor(h)};
  const noise3=(x:number,y:number,z:number)=>{
    const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z);
    const xf=x-xi,yf=y-yi,zf=z-zi;
    const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf),w=zf*zf*(3-2*zf);
    const L=(a:number,b:number,t:number)=>a+(b-a)*t;
    return L(L(L(hash3(xi,yi,zi),hash3(xi+1,yi,zi),u),
      L(hash3(xi,yi+1,zi),hash3(xi+1,yi+1,zi),u),v),
      L(L(hash3(xi,yi,zi+1),hash3(xi+1,yi,zi+1),u),
      L(hash3(xi,yi+1,zi+1),hash3(xi+1,yi+1,zi+1),u),v),w)};
  const fbm=(x:number,y:number,z:number)=>
    noise3(x,y,z)*0.55+noise3(x*2.3,y*2.3,z*2.3)*0.3+
    noise3(x*5.1,y*5.1,z*5.1)*0.15;
  const sculptDetail=(geo:THREE.BufferGeometry)=>{
    const pos=geo.attributes.position!;
    if(!geo.attributes.normal)geo.computeVertexNormals();
    const nor=geo.attributes.normal!;
    const colors=new Float32Array(pos.count*3);
    geo.computeBoundingBox();
    const bb=geo.boundingBox!;
    const hgt=Math.max(0.001,bb.max.y-bb.min.y);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const n=fbm(x*3.1+7,y*3.1,z*3.1)-0.5;
      const amp=0.014; // ~1.4cm clay undulation at enemy scale
      pos.setXYZ(i,x+nor.getX(i)*n*amp,y+nor.getY(i)*n*amp,
        z+nor.getZ(i)*n*amp);
      // baked-ish variation: height AO + noise tint (multiply colour)
      const ao=0.78+0.22*((y-bb.min.y)/hgt);
      const tint=0.88+fbm(x*6,y*6+3,z*6)*0.24;
      const c=Math.min(1.08,ao*tint);
      colors[i*3]=c;colors[i*3+1]=c*(0.97+hash3(i,1,2)*0.05);
      colors[i*3+2]=c*(0.97+hash3(i,3,4)*0.05);
    }
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    geo.computeVertexNormals();
  };
  const sculptMaterial=(mat:THREE.Material):THREE.Material=>{
    if(!(mat instanceof THREE.MeshStandardMaterial))return mat;
    const phys=new THREE.MeshPhysicalMaterial({
      color:mat.color,roughness:Math.max(0.28,mat.roughness*0.85),
      metalness:mat.metalness,emissive:mat.emissive,
      emissiveIntensity:mat.emissiveIntensity,
      transparent:mat.transparent,opacity:mat.opacity,
      clearcoat:0.38,clearcoatRoughness:0.42,
      sheen:0.35,sheenRoughness:0.6,
      sheenColor:new THREE.Color('#c9a8ff'),
      vertexColors:true,map:mat.map??undefined,
      normalMap:mat.normalMap??undefined,
      side:mat.side});
    phys.name=mat.name;
    return phys;
  };

  // --- merge by material into SkinnedMeshes ------------------------------
  interface MergeBucket {
    mat: THREE.Material | THREE.Material[];
    geos: THREE.BufferGeometry[];
    names: string[];
    kinds: string[];
    userData: Record<string, unknown>[];
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
  }
  const buckets = new Map<string, MergeBucket>();
  for (const src of sources) {
    const mat = src.mesh.material;
    const key = Array.isArray(mat)
      ? `multi:${src.mesh.uuid}` // material-array meshes stay separate
      : materialKey(mat);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {mat, geos: [], names: [], kinds: [], userData: [],
        castShadow: false, receiveShadow: false, renderOrder: 0};
      buckets.set(key, bucket);
    }
    bucket.geos.push(src.geo);
    bucket.names.push(src.name);
    bucket.kinds.push(src.kind ?? 'body');
    bucket.userData.push({...src.mesh.userData});
    bucket.castShadow ||= src.mesh.castShadow;
    bucket.receiveShadow ||= src.mesh.receiveShadow;
    bucket.renderOrder = Math.max(bucket.renderOrder, src.mesh.renderOrder);
  }
  const meshes: THREE.SkinnedMesh[] = [];
  let meshSeq = 0;
  for (const bucket of buckets.values()) {
    // mergeGeometries needs a uniform attribute set per bucket
    for (const geo of bucket.geos) sculptDetail(geo);
    if (!Array.isArray(bucket.mat))
      bucket.mat = sculptMaterial(bucket.mat);
    const needColor = true;
    for (const geo of bucket.geos) {
      if (needColor && !geo.attributes.color) {
        const n = geo.attributes.position!.count;
        const white = new Float32Array(n * 3).fill(1);
        geo.setAttribute('color', new THREE.BufferAttribute(white, 3));
      } else if (!needColor && geo.attributes.color) {
        geo.deleteAttribute('color');
      }
    }
    // mergeGeometries needs uniform indexed-ness: index the
    // non-indexed geometries (polyhedra) when possible — coincident
    // vertices carry identical position-based weights — else expand
    // the indexed ones in this bucket only.
    if (bucket.geos.length > 1 &&
        bucket.geos.some((g) => g.index) &&
        bucket.geos.some((g) => !g.index)) {
      bucket.geos = bucket.geos.map((g) => g.index ? g : mergeVertices(g));
      if (bucket.geos.some((g) => !g.index))
        bucket.geos = bucket.geos.map((g) =>
          g.index ? g.toNonIndexed() : g);
    }
    const merged = bucket.geos.length === 1 ? bucket.geos[0]!
      : mergeGeometries(bucket.geos, false);
    const geo = merged ?? bucket.geos[0]!;
    if (!merged && bucket.geos.length > 1)
      for (const extra of bucket.geos.slice(1)) extra.dispose();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.SkinnedMesh(geo, bucket.mat);
    mesh.name = bucket.names.length === 1 && bucket.names[0]
      ? bucket.names[0] : `enemy-skin-${meshSeq}`;
    meshSeq++;
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.renderOrder = bucket.renderOrder;
    mesh.frustumCulled = false; // skinned bounds move with the bones
    mesh.userData = {
      ownGeometry: true,
      enemySkin: true,
      parts: bucket.names,
      partKinds: bucket.kinds,
      sourceUserData: bucket.userData,
    };
    meshes.push(mesh);
  }

  // --- swap visual contents, bind ---------------------------------------
  const originalGeos = new Set<THREE.BufferGeometry>();
  for (const src of sources)
    if (!src.mesh.userData.sharedGeometry)
      originalGeos.add(src.mesh.geometry);
  for (const child of [...visual.children]) {
    let hasMesh = child instanceof THREE.Mesh;
    if (!hasMesh) child.traverse((o) => { if (o instanceof THREE.Mesh) hasMesh = true; });
    if (hasMesh) visual.remove(child);
  }
  visual.add(torso);
  for (const mesh of meshes) visual.add(mesh);
  visual.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  for (const mesh of meshes) mesh.bind(skeleton);
  // Baked clones replaced the originals; free owned source geometry
  // (shared GLB master geometry is flagged and left alone). Materials
  // are reused by the merged meshes / cloned by the owner's
  // refreshMats, so they are not disposed here.
  for (const geo of originalGeos) geo.dispose();

  // --- parts + clips + rig ------------------------------------------------
  const parts: EnemyAnimPart[] = [{
    o: torso, kind: 'torso', side: 1, index: 0, name: 'torso',
    basePos: torso.position.clone(), baseRot: torso.rotation.clone(),
    baseScale: torso.scale.clone(),
  }];
  for (const g of groups) {
    parts.push({
      o: g.bone!, kind: g.kind, side: g.side, index: g.index, name: g.name,
      basePos: g.bone!.position.clone(),
      baseRot: g.bone!.rotation.clone(),
      baseScale: g.bone!.scale.clone(),
    });
  }
  const clips = buildEnemyClips(torso, torsoPivot, height, groups);
  // Final vertex stats from the merged geometries (post index
  // normalisation), so they describe what the GPU actually skins.
  let vertices = 0;
  let smoothVertices = 0;
  for (const mesh of meshes) {
    const wgt = mesh.geometry.attributes.skinWeight!;
    vertices += wgt.count;
    for (let i = 0; i < wgt.count; i++)
      if (wgt.getComponent(i, 1) > 0.01) smoothVertices++;
  }
  const rig = new EnemySkinRig(visual, torso, bones, skeleton, meshes,
    clips, parts, {
      sourceMeshes: sources.length,
      skinnedMeshes: meshes.length,
      bones: bones.length,
      vertices,
      smoothVertices,
      droppedMeshes: dropped,
    });
  for (const p of parts) p.rig = rig;
  visual.userData.enemySkin = rig;
  return parts;
}

export function getEnemySkin(
    visual: THREE.Group): EnemySkinRig | undefined {
  const rig = visual.userData.enemySkin as EnemySkinRig | undefined;
  return rig && !rig.isDisposed ? rig : undefined;
}

/** Release mixer/skeleton resources for a visual (or its parts).
 *  Call before the owner disposes merged geometry/materials, e.g.
 *  on GLB swap and wave teardown. Safe to call repeatedly. */
export function disposeEnemySkin(
    target: THREE.Group | EnemyAnimPart[]) {
  const rig = Array.isArray(target)
    ? target.find((p) => p.rig)?.rig
    : target.userData.enemySkin as EnemySkinRig | undefined;
  if (!rig) return;
  rig.dispose();
  if (rig.visual.userData.enemySkin === rig)
    delete rig.visual.userData.enemySkin;
}

export function resetEnemyParts(parts: EnemyAnimPart[]) {
  const rig = parts.find((p) => p.rig)?.rig;
  if (rig) { rig.reset(); return; }
  for (const p of parts) {
    p.o.position.copy(p.basePos);
    p.o.rotation.copy(p.baseRot);
    p.o.scale.copy(p.baseScale);
  }
}

export function animateEnemyParts(parts: EnemyAnimPart[], i: EnemyAnimInput) {
  const rig = parts.find((p) => p.rig)?.rig;
  if (rig) { rig.update(i); return; }
  animateRigidParts(parts, i); // legacy/manually-built parts fallback
}

/** Pre-skinning rigid overlay, retained only for part lists that did
 *  not come from collectEnemyParts (no rig attached). */
function animateRigidParts(parts: EnemyAnimPart[], i: EnemyAnimInput) {
  const gait = Math.min(1, Math.abs(i.speed) / 2.6);
  const hit = i.hit ?? 0, fire = i.fire ?? 0, death = i.death ?? 0;
  const aim = i.aiming ? 1 : 0;
  for (const p of parts) {
    const o = p.o;
    const alt = p.index % 2 ? -1 : 1;
    const swing = Math.sin(i.phase + (alt < 0 ? Math.PI : 0));
    switch (p.kind) {
      case 'wing':
        o.rotation.z = p.baseRot.z +
          p.side * Math.sin(i.t * 17 + p.index) * (0.4 + gait * 0.3);
        break;
      case 'rotor':
        o.rotation.y += i.dt * 42;
        break;
      case 'orbit':
        o.rotation.y += i.dt * 1.6;
        o.position.y = p.basePos.y + Math.sin(i.t * 2.2 + p.index * 1.7) * 0.05;
        break;
      case 'pendulum':
        o.rotation.z = p.baseRot.z + Math.sin(i.t * 2.4) * 0.5;
        o.rotation.x = p.baseRot.x + Math.cos(i.t * 2.4) * 0.18;
        break;
      case 'gear':
        o.rotation.z = p.baseRot.z + i.t * (0.8 + gait * 1.6) * alt;
        break;
      case 'leg':
        o.rotation.x = p.baseRot.x + swing * 0.55 * gait
          + hit * 0.2 * alt + death * 0.5 * alt;
        o.rotation.z = p.baseRot.z + death * 0.35 * p.side;
        break;
      case 'paw':
        o.position.y = p.basePos.y +
          Math.max(0, Math.sin(i.phase + (alt < 0 ? Math.PI : 0) + 0.6)) *
          0.09 * gait;
        o.rotation.x = p.baseRot.x + swing * 0.3 * gait;
        break;
      case 'arm':
        o.rotation.x = p.baseRot.x - swing * 0.45 * gait * (1 - aim)
          - aim * 0.55 + fire * 0.35 + hit * 0.4 + death * 0.7;
        o.rotation.z = p.baseRot.z + p.side *
          (aim * 0.12 + hit * 0.3 + death * 0.55);
        break;
      case 'head':
        o.rotation.x = p.baseRot.x + Math.sin(i.t * 1.9 + p.index) * 0.05
          - gait * 0.08 - hit * 0.3 - fire * 0.12 + death * 0.45;
        o.rotation.y = p.baseRot.y +
          Math.sin(i.t * 0.7 + p.index * 2.1) * (i.state === 'patrol' ? 0.22 : 0.06)
          + hit * 0.25;
        break;
      case 'jaw':
        o.rotation.x = p.baseRot.x + (aim ? 0.32 + Math.sin(i.t * 14) * 0.08
          : Math.max(0, Math.sin(i.t * 2.6)) * 0.1) + death * 0.5;
        break;
      case 'tail':
        o.rotation.z = p.baseRot.z + Math.sin(i.t * 2.8 + p.index) * 0.3;
        o.rotation.x = p.baseRot.x + Math.cos(i.t * 2.1) * 0.12 - gait * 0.15;
        break;
      case 'tendril':
        o.rotation.z = p.baseRot.z +
          Math.sin(i.t * 3.1 + p.index * 1.05) * 0.28;
        o.rotation.x = p.baseRot.x +
          Math.cos(i.t * 2.6 + p.index * 0.9) * 0.18;
        break;
      case 'fin':
        o.rotation.z = p.baseRot.z +
          p.side * Math.sin(i.t * 6 + p.index * 1.3) * 0.18;
        break;
      case 'eye': {
        const pulse = 1 + aim * 0.35 + hit * 0.2 +
          Math.sin(i.t * 4 + p.index) * 0.05;
        o.scale.copy(p.baseScale).multiplyScalar(pulse);
        break;
      }
      case 'torso':
        break;
    }
  }
}
