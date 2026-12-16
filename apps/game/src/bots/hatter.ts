/** Mad Hatter v3 behavior brain (0.12.0) — pure, unit-tested.
 *
 *  Nonsense is the mechanic (design: blender-pilot-dec16/
 *  MAD-HATTER-V3-DESIGN.md): skip locomotion, a nonsense pause every
 *  4–7s (dance buff / backbend dodge / tea-sip heal / riddle),
 *  boomerang hat throw (hatless = faster, +25% damage taken),
 *  March Hare summon at 66% HP, riddle confusion that hitting the
 *  Hatter cancels (shoot-the-question-card, approximated), and a
 *  pocket-watch weak point: headshots during the riddle ("watch
 *  shot") end it and stutter time in the player's favour.
 *  Dummies.ts owns meshes/projectiles; this owns decisions. */
export type HatterClip = 'skip_maniacal' | 'hop' | 'dance' | 'backbend' |
  'tea_sip' | 'riddle' | 'hat_throw' | 'summon_hare';
export type NonsenseKind = 'dance' | 'backbend' | 'tea_sip' | 'riddle';
export interface HatterEvent {
  type: 'nonsense' | 'hat-thrown' | 'hat-caught' | 'summon-hare' |
    'riddle-start' | 'riddle-cancelled' | 'riddle-confusion' |
    'watch-shot' | 'heal' | 'hare-tea';
  kind?: NonsenseKind;
  amount?: number;
}
export const HATTER = {
  nonsenseMinMs: 4000, nonsenseMaxMs: 7000,
  pauseMs: {dance: 2040, backbend: 2040, tea_sip: 2040, riddle: 3000},
  hatThrowMs: 2540, summonMs: 2540,
  hatlessSpeedMul: 1.35, hatlessDamageMul: 1.25,
  backbendDamageMul: 0.25, // dodge window: most shots pass over
  danceHeal: 18, sipHeal: 26,
  summonAtFrac: 0.66, riddleConfusionMs: 2000,
  hareTeaIntervalMs: 2600,
} as const;
const NONSENSE: NonsenseKind[] = ['dance', 'backbend', 'tea_sip', 'riddle'];

export class HatterBrain {
  clip: HatterClip = 'skip_maniacal';
  private clipMs = 0;
  private nonsenseInMs: number;
  private nonsenseSeq = 0;
  hatless = false;
  hareSummoned = false;
  private hareTeaMs = HATTER.hareTeaIntervalMs;
  riddleActive = false;
  private riddleMs = 0;
  /** Deterministic-ish rng injected for tests. */
  constructor(private rng: () => number = Math.random) {
    this.nonsenseInMs = this.nextNonsenseDelay();
  }
  private nextNonsenseDelay() {
    return HATTER.nonsenseMinMs +
      this.rng() * (HATTER.nonsenseMaxMs - HATTER.nonsenseMinMs);
  }
  get pausing() {
    return this.clip === 'dance' || this.clip === 'backbend' ||
      this.clip === 'tea_sip' || this.clip === 'riddle' ||
      this.clip === 'summon_hare' || this.clip === 'hat_throw';
  }
  /** Damage multiplier for a hit landing right now. */
  damageMul(headshot: boolean): number {
    let mul = this.hatless ? HATTER.hatlessDamageMul : 1;
    if (this.clip === 'backbend' && !headshot)
      mul *= HATTER.backbendDamageMul;
    return mul;
  }
  speedMul(): number {
    if (this.pausing) return 0;
    return this.hatless ? HATTER.hatlessSpeedMul : 1.15; // skips, never walks
  }
  /** A hit landed. Returns events (riddle cancel / watch shot / sip
   *  interrupt). Tea-sip heal only pays out uninterrupted (update). */
  onHit(headshot: boolean): HatterEvent[] {
    const events: HatterEvent[] = [];
    if (this.riddleActive) {
      this.riddleActive = false;
      this.clip = 'skip_maniacal'; this.clipMs = 0;
      events.push({type: headshot ? 'watch-shot' : 'riddle-cancelled'});
    } else if (this.clip === 'tea_sip') {
      this.clip = 'skip_maniacal'; this.clipMs = 0; // scald interrupt
    }
    return events;
  }
  /** Start a hat throw if the hat is on and not mid-pause. */
  tryHatThrow(): HatterEvent[] {
    if (this.hatless || this.pausing) return [];
    this.clip = 'hat_throw'; this.clipMs = 0; this.hatless = true;
    return [{type: 'hat-thrown'}];
  }
  hatCaught(): HatterEvent[] {
    if (!this.hatless) return [];
    this.hatless = false;
    if (this.clip === 'hat_throw') { this.clip = 'skip_maniacal'; this.clipMs = 0; }
    return [{type: 'hat-caught'}];
  }
  reset() {
    this.clip = 'skip_maniacal'; this.clipMs = 0; this.hatless = false;
    this.hareSummoned = false; this.riddleActive = false;
    this.nonsenseInMs = this.nextNonsenseDelay();
    this.hareTeaMs = HATTER.hareTeaIntervalMs;
  }
  update(dtMs: number, healthFrac: number, engaged: boolean): HatterEvent[] {
    const events: HatterEvent[] = [];
    this.clipMs += dtMs;
    // March Hare summon at 66% — once, interrupts whatever nonsense.
    if (engaged && !this.hareSummoned && healthFrac <= HATTER.summonAtFrac &&
        healthFrac > 0) {
      this.hareSummoned = true;
      this.riddleActive = false;
      this.clip = 'summon_hare'; this.clipMs = 0;
      events.push({type: 'summon-hare'});
      return events;
    }
    if (this.hareSummoned && engaged) {
      this.hareTeaMs -= dtMs;
      if (this.hareTeaMs <= 0) {
        this.hareTeaMs = HATTER.hareTeaIntervalMs;
        events.push({type: 'hare-tea'});
      }
    }
    if (this.riddleActive) {
      this.riddleMs -= dtMs;
      if (this.riddleMs <= 0) {
        this.riddleActive = false;
        this.clip = 'skip_maniacal'; this.clipMs = 0;
        events.push({type: 'riddle-confusion',
          amount: HATTER.riddleConfusionMs});
      }
      return events;
    }
    if (this.pausing) {
      const dur = this.clip === 'hat_throw' ? HATTER.hatThrowMs
        : this.clip === 'summon_hare' ? HATTER.summonMs
        : HATTER.pauseMs[this.clip as NonsenseKind];
      if (this.clipMs >= dur) {
        if (this.clip === 'dance')
          events.push({type: 'heal', amount: HATTER.danceHeal});
        if (this.clip === 'tea_sip')
          events.push({type: 'heal', amount: HATTER.sipHeal});
        this.clip = 'skip_maniacal'; this.clipMs = 0;
      }
      return events;
    }
    this.clip = engaged ? 'skip_maniacal' : 'hop';
    if (engaged) {
      this.nonsenseInMs -= dtMs;
      if (this.nonsenseInMs <= 0) {
        this.nonsenseInMs = this.nextNonsenseDelay();
        const kind = NONSENSE[this.nonsenseSeq++ % NONSENSE.length]!;
        this.clip = kind; this.clipMs = 0;
        events.push({type: 'nonsense', kind});
        if (kind === 'riddle') {
          this.riddleActive = true;
          this.riddleMs = HATTER.pauseMs.riddle;
          events.push({type: 'riddle-start'});
        }
      }
    }
    return events;
  }
}
