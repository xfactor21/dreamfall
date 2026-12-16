import {describe, it, expect} from 'vitest';
import {HatterBrain, HATTER} from './hatter';

const brain = () => new HatterBrain(() => 0); // nonsense at min delay

describe('Mad Hatter brain', () => {
  it('skips when engaged, hops on patrol, pauses for nonsense', () => {
    const b = brain();
    b.update(16, 1, false); expect(b.clip).toBe('hop');
    b.update(16, 1, true); expect(b.clip).toBe('skip_maniacal');
    const ev = b.update(HATTER.nonsenseMinMs, 1, true);
    expect(ev.some((e) => e.type === 'nonsense')).toBe(true);
    expect(b.pausing).toBe(true);
    expect(b.speedMul()).toBe(0);
  });
  it('cycles dance/backbend/tea/riddle; dance and sip heal on completion', () => {
    const b = brain();
    const kinds: string[] = [];
    let heals = 0;
    for (let i = 0; i < 400 && kinds.length < 4; i++) {
      for (const e of b.update(500, 1, true)) {
        if (e.type === 'nonsense') kinds.push(e.kind!);
        if (e.type === 'heal') heals += e.amount!;
        if (e.type === 'riddle-start') b.onHit(false); // cancel to move on
      }
    }
    expect(kinds).toEqual(['dance', 'backbend', 'tea_sip', 'riddle']);
    expect(heals).toBe(HATTER.danceHeal + HATTER.sipHeal);
  });
  it('backbend dodges body shots; hatless takes +25% and moves faster', () => {
    const b = brain();
    b.update(HATTER.nonsenseMinMs, 1, true); // dance
    b.update(HATTER.pauseMs.dance + 1, 1, true);
    b.update(HATTER.nonsenseMinMs, 1, true); // backbend
    expect(b.clip).toBe('backbend');
    expect(b.damageMul(false)).toBe(HATTER.backbendDamageMul);
    expect(b.damageMul(true)).toBe(1);
    b.update(HATTER.pauseMs.backbend + 1, 1, true);
    expect(b.tryHatThrow()[0]?.type).toBe('hat-thrown');
    expect(b.hatless).toBe(true);
    expect(b.damageMul(false)).toBe(HATTER.hatlessDamageMul);
    b.hatCaught();
    expect(b.damageMul(false)).toBe(1);
  });
  it('riddle confuses if ignored, cancels on hit, watch-shot on headshot', () => {
    const b = brain();
    // burn through dance/backbend/tea to reach riddle
    for (let i = 0; i < 60 && !b.riddleActive; i++) b.update(500, 1, true);
    expect(b.riddleActive).toBe(true);
    const ev = b.update(HATTER.pauseMs.riddle + 1, 1, true);
    expect(ev.some((e) => e.type === 'riddle-confusion')).toBe(true);

    const b2 = brain();
    for (let i = 0; i < 60 && !b2.riddleActive; i++) b2.update(500, 1, true);
    expect(b2.onHit(true)[0]?.type).toBe('watch-shot');
    expect(b2.riddleActive).toBe(false);
  });
  it('summons March Hare once at 66% and Hare pours tea on a timer', () => {
    const b = brain();
    expect(b.update(16, 0.8, true).some((e) => e.type === 'summon-hare'))
      .toBe(false);
    expect(b.update(16, 0.66, true).some((e) => e.type === 'summon-hare'))
      .toBe(true);
    expect(b.update(16, 0.5, true).some((e) => e.type === 'summon-hare'))
      .toBe(false);
    let tea = 0;
    for (let i = 0; i < 20; i++)
      tea += b.update(500, 0.5, true).filter((e) => e.type === 'hare-tea').length;
    expect(tea).toBeGreaterThan(0);
  });
  it('tea-sip heal is interrupted by a hit', () => {
    const b = brain();
    for (let i = 0; i < 60 && b.clip !== 'tea_sip'; i++) b.update(500, 1, true);
    expect(b.clip).toBe('tea_sip');
    b.onHit(false);
    expect(b.clip).toBe('skip_maniacal');
  });
});
