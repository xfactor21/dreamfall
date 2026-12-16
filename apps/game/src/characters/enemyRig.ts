import * as THREE from 'three';

/** Enemy animation overlay (0.10 Pass 1).
 *
 *  Enemy GLBs ship 0 skins / 0 animations (see tools/glb-report.mjs),
 *  so there is no skeleton to play. Instead every named part is
 *  classified (leg/arm/head/tail/wing/rotor/orbit/gear/jaw/...) and
 *  re-pivoted to its anatomical joint approximation — legs/arms/tails
 *  pivot at the TOP of their bounds (hip/shoulder/root), heads at the
 *  BOTTOM (neck), wings at the inner edge — then driven by gait
 *  phase, combat state, telegraph, hit and fire reactions.
 *
 *  Honest scope: this is a jointed part overlay, not skeletal
 *  skinning. Parts rotate rigidly around approximated pivots; there
 *  is no vertex deformation and no hierarchy (a shin does not inherit
 *  thigh rotation unless both are classified and phased). It reads
 *  as articulated locomotion in game, but the real fix for enemies
 *  is re-exporting them skinned with the operator bone names — the
 *  loader now preserves GLB animations + SkeletonUtils cloning so
 *  that swap needs no code change. */

export type EnemyPartKind =
  | 'wing' | 'rotor' | 'orbit' | 'paw' | 'leg' | 'arm' | 'head'
  | 'tail' | 'tendril' | 'gear' | 'jaw' | 'fin' | 'eye' | 'pendulum';

export interface EnemyAnimPart {
  o: THREE.Object3D;
  kind: EnemyPartKind;
  /** -1 left / +1 right (from name or bounds centre x). */
  side: number;
  /** Encounter order within its kind — phases multi-leg gaits. */
  index: number;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
}

const CLASSIFY: [RegExp, EnemyPartKind][] = [
  [/^wing-/, 'wing'],
  [/^rotor-/, 'rotor'],
  [/pendulum-bob/, 'pendulum'],
  [/^orbit-/, 'orbit'],
  [/^(paw|toe-claws|root-foot|foot|shoe)/, 'paw'],
  [/(leg|thigh|shin|greave)/, 'leg'],
  [/(upper-arm|forearm|branch-arm|lance-arm|shield-arm|^arm)/, 'arm'],
  [/^(head|hood|face|cap$|top-hat|helm$|mask|grin)/, 'head'],
  [/^jaw/, 'jaw'],
  [/^(tail|glow-tail)/, 'tail'],
  [/^tendril/, 'tendril'],
  [/(^chest-gear|^back-gear|^shoulder-gear)/, 'gear'], // not gear-shield
  [/(echo-fin|crest-fin|fin)/, 'fin'],
  [/(eye|visor)/, 'eye'],
];
export function classifyEnemyPart(name: string): EnemyPartKind | undefined {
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
      return c; // rotor/orbit/gear/eye/paw/pendulum spin or pulse in place
  }
}

/** Collect + re-pivot named parts. GLB parts carry baked geometry with
 *  an identity node transform; fallback parts carry position/rotation/
 *  scale. Both are normalised so rotating the node rotates around the
 *  anatomical pivot with zero visual change at rest. Geometry is
 *  cloned before translation so shared GLB masters are never mutated
 *  (marked userData.ownGeometry for the owner's dispose path). */
export function collectEnemyParts(visual: THREE.Group): EnemyAnimPart[] {
  const parts: EnemyAnimPart[] = [];
  const counts = new Map<EnemyPartKind, number>();
  visual.traverse((o) => {
    const kind = classifyEnemyPart(o.name);
    if (!kind || !(o instanceof THREE.Mesh)) return;
    o.geometry = o.geometry.clone();
    o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox!;
    if (!Number.isFinite(box.min.x)) return;
    const centre = box.getCenter(new THREE.Vector3());
    const side = o.name.includes('left') ? -1
      : o.name.includes('right') ? 1
      : centre.x < -0.02 ? -1 : centre.x > 0.02 ? 1
      : (counts.get(kind) ?? 0) % 2 ? 1 : -1;
    const pivot = pivotFor(kind, box, side);
    o.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
    // move the node to where the pivot was, honouring its own
    // rotation/scale (fallback ellipsoids) — identity for GLBs
    const offset = pivot.clone()
      .multiply(o.scale).applyEuler(o.rotation);
    o.position.add(offset);
    o.userData.ownGeometry = true;
    const index = counts.get(kind) ?? 0;
    counts.set(kind, index + 1);
    parts.push({o, kind, side, index,
      basePos: o.position.clone(), baseRot: o.rotation.clone(),
      baseScale: o.scale.clone()});
  });
  return parts;
}

export function resetEnemyParts(parts: EnemyAnimPart[]) {
  for (const p of parts) {
    p.o.position.copy(p.basePos);
    p.o.rotation.copy(p.baseRot);
    p.o.scale.copy(p.baseScale);
  }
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

export function animateEnemyParts(parts: EnemyAnimPart[], i: EnemyAnimInput) {
  const gait = Math.min(1, i.speed / 2.6);
  const hit = i.hit ?? 0, fire = i.fire ?? 0, death = i.death ?? 0;
  const aim = i.aiming ? 1 : 0;
  for (const p of parts) {
    const o = p.o;
    const alt = p.index % 2 ? -1 : 1; // alternating limbs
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
        // swing around the hip pivot; dangle legs trail with speed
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
        // counter-swing while moving, raise to aim, recoil on fire,
        // sprawl on hit/death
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
    }
  }
}
