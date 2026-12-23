/** Phantom Trickster Sovereign — Wonderland elite brain (0.15.2).
 *  Chris's model (giant top-hat body, teapot + scepter hands, orbiting
 *  cards) with clips Idle/Walk/Attack/Attack_Scepter/Attack_Cloak/
 *  Teleport/Taunt/Summon/Hit/Death. Pure + unit-tested like hatter.ts;
 *  Dummies owns meshes, blink repositioning, decoy ghosts and shots.
 *
 *  Behaviour: a ranged trickster, never a fair fight.
 *  - Blink: every ~7 s while engaged (or immediately when crowded /
 *    badly hurt) it vanishes (Teleport clip), leaves a fading decoy
 *    ghost where it stood, and reappears at a validated mid-range
 *    flank. The decoy fires harmless fake tracers so the player
 *    tracks the wrong hat for a beat.
 *  - Teapot Pour: 3-round tea-ball burst at mid range.
 *  - Scepter Beam: one heavy telegraphed bolt at long range.
 *  - Cloak Slash: if the player closes inside 4.5 m, a fan-out
 *    cloak slash punishes face-tanking, then it blinks away.
 *  - Taunt after a successful blink-away at low health; enrage
 *    (faster cycle) under 35% health. */
export type TricksterClip =
  | 'Idle' | 'Walk' | 'Attack' | 'Attack_Scepter' | 'Attack_Cloak'
  | 'Teleport' | 'Taunt' | 'Summon' | 'Hit' | 'Death';
export type TricksterAttackId = 'teapot_pour' | 'scepter_beam' | 'cloak_slash';
export interface TricksterEvent {
  type: 'blink' | 'attack' | 'taunt';
  attack?: TricksterAttackId;
  clip: TricksterClip;
  /** shots in this attack (burst count) */
  shots?: number;
  /** per-shot damage multiplier vs the bot difficulty base */
  damageMul?: number;
}
export const TRICKSTER = {
  blinkCooldownMs: 11000,
  blinkCrowdedRange: 5,
  enrageHealthFrac: 0.35,
  enrageCycleMul: 0.7,
  cloakRange: 4.5,
  beamRange: 16,
  decoyLifeMs: 2600,
  attacks: {
    teapot_pour: {clip: 'Attack' as TricksterClip, shots: 3, damageMul: 0.85},
    scepter_beam: {clip: 'Attack_Scepter' as TricksterClip, shots: 1, damageMul: 2.1},
    cloak_slash: {clip: 'Attack_Cloak' as TricksterClip, shots: 1, damageMul: 1.9},
  },
} as const;

export class TricksterBrain {
  clip: TricksterClip = 'Idle';
  private blinkInMs = 4500; // grace after spawn: let the player read it
  private attackSeq = 0;
  private tauntedLow = false;
  blinks = 0;
  reset() {
    this.clip = 'Idle'; this.blinkInMs = 4500;
    this.attackSeq = 0; this.tauntedLow = false; this.blinks = 0;
  }
  /** Pick the attack for this fire moment by range, alternating
   *  pour/beam at mid range so the rhythm never settles. */
  pickAttack(dist: number): TricksterEvent {
    const id: TricksterAttackId = dist <= TRICKSTER.cloakRange
      ? 'cloak_slash'
      : dist >= TRICKSTER.beamRange
        ? 'scepter_beam'
        : (this.attackSeq++ % 2 === 0 ? 'teapot_pour' : 'scepter_beam');
    const a = TRICKSTER.attacks[id];
    this.clip = a.clip;
    return {type: 'attack', attack: id, clip: a.clip,
      shots: a.shots, damageMul: a.damageMul};
  }
  /** Per-tick: returns a blink/taunt event when due. Dummies performs
   *  the actual reposition + decoy spawn on 'blink'. */
  update(dtMs: number, ctx: {engaged: boolean; dist: number;
      healthFrac: number}): TricksterEvent[] {
    if (!ctx.engaged) { this.clip = 'Idle'; return []; }
    const enraged = ctx.healthFrac <= TRICKSTER.enrageHealthFrac;
    this.blinkInMs -= dtMs / (enraged ? TRICKSTER.enrageCycleMul : 1);
    const crowded = ctx.dist <= TRICKSTER.blinkCrowdedRange;
    if (this.blinkInMs <= 0 || (crowded && this.blinkInMs <= 2500)) {
      this.blinks++;
      this.blinkInMs = TRICKSTER.blinkCooldownMs;
      this.clip = 'Teleport';
      const events: TricksterEvent[] = [{type: 'blink', clip: 'Teleport'}];
      if (enraged && !this.tauntedLow) {
        this.tauntedLow = true;
        events.push({type: 'taunt', clip: 'Taunt'});
      }
      return events;
    }
    return [];
  }
}
