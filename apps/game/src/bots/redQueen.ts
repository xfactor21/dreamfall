/** Red Queen boss brain — 3 health ROUNDS (Chris direction Dec 16).
 *
 *  Not one bar with 66%/33% phases: emptying the bar does NOT kill her
 *  in rounds 1–2. She laughs, the crown cracks, Alice's cage drops one
 *  notch, the bar REFILLS bigger, and she gains new stronger attacks.
 *  Only emptying round 3 kills her and opens the cage.
 *  0.24.15 pack-v2 reconciliation: Chris's 4-cycle sheet (C1 volley/
 *  Heartrend, C2 snare/Glassstep, C3 Execution Dash/Mirror Court,
 *  C4 Meteor Card Rain/Phantom Heartrends) folds into the 3 health
 *  rounds — C4 is the round-3 enrage set. Weapon identity per Chris
 *  Dec 25: large staff + long twisted knife, NO scepter, no hat.
 *  Production model still needs-Chris (500k base GLB not integrated).
 *  Design: blender-wonderland-dec16/red-queen/BOSS-DESIGN.md
 *  Pure + unit-tested like hatter.ts; Dummies owns meshes/health,
 *  Game owns toasts/summons/hazard damage. No deploy gate change:
 *  this wires logic only, models still swap behind Chris's gate. */
export type QueenRound = 1 | 2 | 3;
export type QueenClip =
  | 'idle_sway' | 'glide' | 'knife_chop' | 'staff_volley'
  | 'summon_off_with_heads' | 'cage_tap' | 'hurt' | 'death_collapse'
  // New clips to author (brain falls back to existing clips until then):
  | 'round_transition_laugh' | 'stagger_heart_exposed' | 'thorn_cast'
  | 'rose_nova' | 'shuffle_teleport' | 'paint_channel' | 'knife_combo'
  | 'execution_dash' | 'guillotine_cast' | 'mirror_summon' | 'cage_yank';
export type QueenAttackId =
  | 'knife_chop' | 'staff_volley' | 'heartrend' | 'summon_ranks'
  | 'cage_swing' | 'thorn_lanes' | 'snare' | 'glassstep'
  | 'rose_nova' | 'shuffle_teleport' | 'paint_channel'
  | 'knife_combo' | 'execution_dash' | 'mirror_court'
  | 'guillotine_hearts' | 'mirror_alice' | 'cage_yank'
  | 'spiral_volley' | 'meteor_card_rain' | 'phantom_heartrends';
export interface QueenAttack {
  id: QueenAttackId; clip: QueenClip;
  /** Pack-v2 sheet name + cycle (C4 = round-3 enrage set). */
  name: string; cycle: 1|2|3|4;
  /** first round available */
  round: QueenRound; telegraphMs: number; durationMs: number;
  cooldownMs: number; /** preferred player distance band, metres */
  minRange: number; maxRange: number; damage: number;
  tell: string; counter: string;
}
export const QUEEN_ATTACKS: QueenAttack[] = [
  {id:'knife_chop',clip:'knife_chop',name:'Twisted Knife Chop',cycle:1,round:1,telegraphMs:900,durationMs:2540,
   cooldownMs:4200,minRange:0,maxRange:7,damage:26,
   tell:'Twisted knife rises overhead, laughing shake, red lane on floor',
   counter:'Sidestep the lane; blade sticks 1.2s = heart exposed'},
  {id:'staff_volley',clip:'staff_volley',name:'Staff Volley',cycle:1,round:1,telegraphMs:700,
   durationMs:2540,cooldownMs:5200,minRange:7,maxRange:40,damage:12,
   tell:'Staff heart flares, 5-heart fan (7 in round 2+)',
   counter:'Strafe through the fan gaps; cage bars are cover'},
  {id:'summon_ranks',clip:'summon_off_with_heads',name:'Off With Their Heads',cycle:1,round:1,
   telegraphMs:800,durationMs:3040,cooldownMs:16000,minRange:0,
   maxRange:99,damage:0,
   tell:'"OFF WITH THEIR HEADS!" arms up, summon ring',
   counter:'Capped adds; break formation, pop paint buckets'},
  {id:'cage_swing',clip:'cage_tap',name:'Cage Swing',cycle:1,round:1,telegraphMs:1000,
   durationMs:3040,cooldownMs:14000,minRange:0,maxRange:99,damage:18,
   tell:'Turns to cage, taps chain, cage shadow sweeps arena',
   counter:'Leave the swing shadow; winding pauses, never resets'},
  {id:'thorn_lanes',clip:'thorn_cast',name:'Thorn Lanes',cycle:2,round:2,telegraphMs:1100,
   durationMs:2600,cooldownMs:9000,minRange:5,maxRange:40,damage:16,
   tell:'Claws rake floor, 3 thorn lanes glow before erupting',
   counter:'Stand between lanes; lanes root 1s if caught'},
  {id:'rose_nova',clip:'rose_nova',name:'Rose Nova',cycle:2,round:2,telegraphMs:1200,
   durationMs:2400,cooldownMs:12000,minRange:0,maxRange:13,damage:24,
   tell:'Roses bloom at hem, expanding petal ring telegraph',
   counter:'Leave ring or jump the petal wave; punishes camping'},
  {id:'shuffle_teleport',clip:'shuffle_teleport',name:'Card Shuffle',cycle:2,round:2,
   telegraphMs:600,durationMs:1400,cooldownMs:10000,minRange:9,
   maxRange:99,damage:0,
   tell:'Card-shuffle riffle, she flips edge-on and vanishes',
   counter:'Reappears at mid-range flank, never point-blank; listen'},
  {id:'paint_channel',clip:'paint_channel',name:'Paint the Roses',cycle:2,round:2,telegraphMs:900,
   durationMs:4200,cooldownMs:20000,minRange:10,maxRange:99,damage:0,
   tell:'Painters rush white roses; she channels, heart bright',
   counter:'Interrupt: heart hits or kill painters; heal never pays if hit'},
  {id:'knife_combo',clip:'knife_combo',name:'Twisted Knife Combo',cycle:3,round:3,telegraphMs:750,
   durationMs:3400,cooldownMs:7000,minRange:0,maxRange:8,damage:30,
   tell:'Chop, wrench, second cross-chop without pause',
   counter:'Dodge twice; only the second stick exposes the heart'},
  {id:'execution_dash',clip:'execution_dash',name:'Execution Dash',cycle:3,round:3,telegraphMs:1000,
   durationMs:2200,cooldownMs:11000,minRange:8,maxRange:30,damage:32,
   tell:'Crown candles flare, long red dash lane across arena',
   counter:'Perpendicular dodge; she crashes into throne = stagger'},
  {id:'guillotine_hearts',clip:'guillotine_cast',name:'Guillotine Hearts',cycle:3,round:3,
   telegraphMs:1300,durationMs:3200,cooldownMs:13000,minRange:0,
   maxRange:99,damage:28,
   tell:'Heart outlines mark drop zones, shadow shrinks',
   counter:'Keep moving; zones never cover whole arena/checker safe tiles'},
  {id:'mirror_alice',clip:'mirror_summon',name:'Mirror Alice',cycle:3,round:3,telegraphMs:900,
   durationMs:3000,cooldownMs:24000,minRange:8,maxRange:99,damage:14,
   tell:'Cracked mirror rises; shadow Alice steps out, cyan eye',
   counter:'Shoot the mirror, not Alice; decoy shots do no real damage'},
  {id:'cage_yank',clip:'cage_yank',name:'Cage Yank',cycle:3,round:3,telegraphMs:1100,
   durationMs:3000,cooldownMs:18000,minRange:0,maxRange:99,damage:20,
   tell:'Grabs chain, cage ring flashes, chain drags across floor',
   counter:'Leave ring briefly; lock progress kept, Alice warns first'},
  {id:'spiral_volley',clip:'staff_volley',name:'Staff Spiral',cycle:3,round:3,telegraphMs:800,
   durationMs:3600,cooldownMs:9000,minRange:7,maxRange:40,damage:13,
   tell:'Staff spins; spiral heart stream with one safe gap',
   counter:'Rotate with the gap; do not back into thorn lanes'},
  {id:'heartrend',clip:'staff_volley',name:'Heartrend',cycle:1,round:1,
   telegraphMs:1000,durationMs:2600,cooldownMs:9500,minRange:6,
   maxRange:42,damage:20,
   tell:'Staff drags a glowing seam toward you; heart rips along it',
   counter:'Leave the seam line before it tears; jump does not clear it'},
  {id:'snare',clip:'thorn_cast',name:'Rose Snare',cycle:2,round:2,
   telegraphMs:950,durationMs:2800,cooldownMs:10500,minRange:4,
   maxRange:40,damage:14,
   tell:'Rose rings bloom at your feet and both flanks',
   counter:'Keep moving out of the rings; standing still roots you'},
  {id:'glassstep',clip:'shuffle_teleport',name:'Glassstep',cycle:2,round:2,
   telegraphMs:650,durationMs:1800,cooldownMs:11500,minRange:8,
   maxRange:99,damage:16,
   tell:'Mirror shards chime; she steps through glass to your flank',
   counter:'Turn to the chime; shard burst ring punishes point-blank'},
  {id:'mirror_court',clip:'mirror_summon',name:'Mirror Court',cycle:3,round:3,
   telegraphMs:1100,durationMs:3400,cooldownMs:17000,minRange:7,
   maxRange:99,damage:13,
   tell:'Four cracked mirrors rise; the court volleys in crossfire',
   counter:'Break line of sight on the cage; volleys are physical, strafe'},
  {id:'meteor_card_rain',clip:'guillotine_cast',name:'Meteor Card Rain',
   cycle:4,round:3,telegraphMs:1200,durationMs:3800,cooldownMs:15000,
   minRange:0,maxRange:99,damage:24,
   tell:'Burning cards rain in marked circles, denser each wave',
   counter:'Keep moving between circles; checker safe tiles stay safe'},
  {id:'phantom_heartrends',clip:'staff_volley',name:'Phantom Heartrends',
   cycle:4,round:3,telegraphMs:900,durationMs:3200,cooldownMs:13000,
   minRange:7,maxRange:42,damage:18,
   tell:'Ghost hearts hunt in a slow fan, bending toward you',
   counter:'Dash through the fan late; hearts turn slowly, cover eats them'},
];
export interface QueenEvent {
  type: 'attack' | 'summon' | 'round-transition' | 'round-start'
    | 'stagger' | 'cage-notch' | 'cage-open' | 'death' | 'heal-channel';
  attack?: QueenAttack; round: QueenRound;
  /** summon composition for Game to spawn (capped in brain) */
  adds?: {cardKnights: number; cheshire: number};
  amount?: number;
}
export interface QueenContext {
  engaged: boolean; distToPlayer: number; aliveAdds: number;
  /** player is winding the Gearheart Key in the cage ring */
  cageWinding?: boolean;
}
export const QUEEN = {
  /** pool size per round as multiple of placement base health */
  poolMul: [0.75, 0.9, 1.05] as const,
  transitionMs: 3600, staggerMs: 2600,
  heartExposedMul: 2.5, transitionDamageMul: 0,
  addsCap: [2, 3, 4] as const,
  paintHeal: 45, softEnrageMs: 150_000,
  difficulty: {
    rookie:    {telegraphMul: 1.35, cooldownMul: 1.3, damageMul: 0.7, addsCapBonus: -1},
    standard:  {telegraphMul: 1, cooldownMul: 1, damageMul: 1, addsCapBonus: 0},
    nightmare: {telegraphMul: 0.75, cooldownMul: 0.8, damageMul: 1.35, addsCapBonus: 1},
  },
} as const;
export type QueenDifficulty = keyof typeof QUEEN.difficulty;

export class RedQueenBrain {
  round: QueenRound = 1;
  clip: QueenClip = 'idle_sway';
  state: 'active' | 'transition' | 'staggered' | 'dead' = 'active';
  private clipMs = 0;
  private cooldowns = new Map<QueenAttackId, number>();
  private lastAttack: QueenAttackId | null = null;
  private attackInMs = 1800; // grace after intro/transition
  private roundMs = 0;
  cageNotches = 0; // 0..3, one per round cleared
  constructor(
    private baseHealth = 520,
    private difficulty: QueenDifficulty = 'standard',
    private rng: () => number = Math.random,
  ) {}
  poolHealth(round: QueenRound = this.round): number {
    return Math.round(this.baseHealth * QUEEN.poolMul[round - 1]!);
  }
  get invulnerable() { return this.state === 'transition' || this.state === 'dead'; }
  /** Damage multiplier now: transition = immune, stagger = heart open. */
  damageMul(heartShot: boolean): number {
    if (this.invulnerable) return QUEEN.transitionDamageMul;
    if (this.state === 'staggered') return QUEEN.heartExposedMul;
    return heartShot ? 1.5 : 1;
  }
  speedMul(): number {
    if (this.state !== 'active') return 0;
    return [0.6, 0.72, 0.85][this.round - 1]!;
  }
  attacksAvailable(): QueenAttack[] {
    return QUEEN_ATTACKS.filter(a => a.round <= this.round);
  }
  /** Bar emptied. Rounds 1–2: refill + transition, NOT death. */
  onHealthDepleted(): QueenEvent[] {
    if (this.state === 'dead') return [];
    this.cageNotches = Math.min(3, this.cageNotches + 1);
    if (this.round === 3) {
      this.state = 'dead'; this.clip = 'death_collapse'; this.clipMs = 0;
      return [{type:'cage-notch',round:3},
              {type:'death',round:3},{type:'cage-open',round:3}];
    }
    this.round = (this.round + 1) as QueenRound;
    this.state = 'transition'; this.clip = 'round_transition_laugh';
    this.clipMs = 0; this.roundMs = 0; this.cooldowns.clear();
    this.lastAttack = null;
    return [{type:'cage-notch',round:this.round},
            {type:'round-transition',round:this.round,
             amount:this.poolHealth()}];
  }
  /** Axe stuck / dash crash / paint interrupt opens the heart. */
  stagger(): QueenEvent[] {
    if (this.state !== 'active') return [];
    this.state = 'staggered'; this.clip = 'stagger_heart_exposed';
    this.clipMs = 0;
    return [{type:'stagger',round:this.round}];
  }
  /** Death-respawn persistence (Chris Dec 23: dying in round 2 reset
   *  the whole fight to round 1 at the checkpoint — unwinnable loop).
   *  Restart at the highest round reached, full pool for that round. */
  startAtRound(round: QueenRound) {
    this.reset();
    this.round = round;
    this.cageNotches = round - 1;
  }
  reset() {
    this.round = 1; this.state = 'active'; this.clip = 'idle_sway';
    this.clipMs = 0; this.cooldowns.clear(); this.lastAttack = null;
    this.attackInMs = 1800; this.roundMs = 0; this.cageNotches = 0;
  }
  update(dtMs: number, ctx: QueenContext): QueenEvent[] {
    const events: QueenEvent[] = [];
    this.clipMs += dtMs;
    for (const [id, ms] of this.cooldowns)
      this.cooldowns.set(id, Math.max(0, ms - dtMs));
    if (this.state === 'dead') return events;
    if (this.state === 'transition') {
      if (this.clipMs >= QUEEN.transitionMs) {
        this.state = 'active'; this.clip = 'glide'; this.clipMs = 0;
        this.attackInMs = 1200;
        events.push({type:'round-start',round:this.round});
        // Round opener summon, capped — the new round announces itself.
        const adds = this.summonComposition(ctx.aliveAdds);
        if (adds) events.push({type:'summon',round:this.round,adds});
      }
      return events;
    }
    if (this.state === 'staggered') {
      if (this.clipMs >= QUEEN.staggerMs) {
        this.state = 'active'; this.clip = 'glide'; this.clipMs = 0;
        this.attackInMs = 900;
      }
      return events;
    }
    this.clip = ctx.engaged ? 'glide' : 'idle_sway';
    if (!ctx.engaged) return events;
    this.roundMs += dtMs;
    this.attackInMs -= dtMs;
    if (this.attackInMs > 0) return events;
    const attack = this.pickAttack(ctx);
    if (!attack) { this.attackInMs = 400; return events; }
    const diff = QUEEN.difficulty[this.difficulty];
    this.lastAttack = attack.id;
    this.clip = attack.clip; this.clipMs = 0;
    this.cooldowns.set(attack.id, attack.cooldownMs * diff.cooldownMul);
    // Next decision after this attack + a breathing gap that shrinks
    // per round and under soft-enrage (anti-camp, never a hard fail).
    const enrage = this.roundMs > QUEEN.softEnrageMs ? 0.7 : 1;
    this.attackInMs = attack.durationMs +
      [1600, 1200, 850][this.round - 1]! * enrage;
    events.push({type:'attack',round:this.round,attack:{
      ...attack,
      telegraphMs: Math.round(attack.telegraphMs * diff.telegraphMul),
      damage: Math.round(attack.damage * diff.damageMul *
        [1, 1.15, 1.3][this.round - 1]!),
    }});
    if (attack.id === 'summon_ranks') {
      const adds = this.summonComposition(ctx.aliveAdds);
      if (adds) events.push({type:'summon',round:this.round,adds});
    }
    if (attack.id === 'paint_channel')
      events.push({type:'heal-channel',round:this.round,
                   amount:QUEEN.paintHeal});
    return events;
  }
  private summonComposition(aliveAdds: number) {
    const cap = Math.max(0, QUEEN.addsCap[this.round - 1]! +
      QUEEN.difficulty[this.difficulty].addsCapBonus);
    const room = cap - aliveAdds;
    if (room <= 0) return null;
    const cheshire = this.round >= 2 && room >= 2 ? 1 : 0;
    return {cardKnights: room - cheshire, cheshire};
  }
  private pickAttack(ctx: QueenContext): QueenAttack | null {
    const ready = this.attacksAvailable().filter(a =>
      (this.cooldowns.get(a.id) ?? 0) <= 0 &&
      ctx.distToPlayer >= a.minRange && ctx.distToPlayer <= a.maxRange &&
      a.id !== this.lastAttack &&
      (a.id !== 'summon_ranks' ||
        this.summonComposition(ctx.aliveAdds) !== null) &&
      // Cage attacks answer winding; don't spam them otherwise.
      ((a.id !== 'cage_swing' && a.id !== 'cage_yank') ||
        ctx.cageWinding || this.rng() < 0.25));
    if (!ready.length) return null;
    // Prefer the newest round's attacks so each refill visibly changes
    // the fight; older attacks remain as connective tissue.
    const fresh = ready.filter(a => a.round === this.round);
    const pool = fresh.length && this.rng() < 0.65 ? fresh : ready;
    return pool[Math.floor(this.rng() * pool.length)]!;
  }
}
