import {describe, it, expect} from 'vitest';
import {RedQueenBrain, QUEEN, QUEEN_ATTACKS} from './redQueen';

const ctx = {engaged: true, distToPlayer: 12, aliveAdds: 0};

describe('Red Queen 3-round boss brain', () => {
  it('emptying bar refills rounds 1-2, only round 3 dies + cage opens', () => {
    const b = new RedQueenBrain(520, 'standard', () => 0);
    expect(b.poolHealth()).toBe(390); // 0.21.1 softer pools
    let ev = b.onHealthDepleted();
    expect(b.round).toBe(2); expect(b.state).toBe('transition');
    expect(b.invulnerable).toBe(true); expect(b.damageMul(true)).toBe(0);
    expect(ev.some(e => e.type === 'round-transition' && e.amount === 468))
      .toBe(true);
    b.update(QUEEN.transitionMs + 1, ctx);
    expect(b.state).toBe('active');
    ev = b.onHealthDepleted();
    expect(b.round).toBe(3); expect(b.poolHealth()).toBe(546);
    b.update(QUEEN.transitionMs + 1, ctx);
    ev = b.onHealthDepleted();
    expect(b.state).toBe('dead'); expect(b.cageNotches).toBe(3);
    expect(ev.map(e => e.type)).toContain('cage-open');
    expect(b.onHealthDepleted()).toEqual([]);
  });
  it('each round unlocks stronger new attacks, never repeats back-to-back', () => {
    const b = new RedQueenBrain(520, 'standard', () => 0.1);
    expect(b.attacksAvailable().every(a => a.round === 1)).toBe(true);
    b.onHealthDepleted(); b.update(QUEEN.transitionMs + 1, ctx);
    expect(b.attacksAvailable().some(a => a.id === 'thorn_lanes')).toBe(true);
    expect(b.attacksAvailable().some(a => a.id === 'execution_dash'))
      .toBe(false);
    b.onHealthDepleted(); b.update(QUEEN.transitionMs + 1, ctx);
    expect(b.attacksAvailable()).toHaveLength(QUEEN_ATTACKS.length);
    const ids: string[] = [];
    for (let i = 0; i < 60 && ids.length < 8; i++)
      for (const e of b.update(1000, {...ctx, distToPlayer: 6}))
        if (e.type === 'attack') ids.push(e.attack!.id);
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
  });
  it('summons are capped per round and include Cheshire from round 2', () => {
    const b = new RedQueenBrain(520, 'standard', () => 0);
    b.onHealthDepleted();
    const ev = b.update(QUEEN.transitionMs + 1, ctx);
    const summon = ev.find(e => e.type === 'summon');
    expect(summon?.adds).toEqual({cardKnights: 2, cheshire: 1});
    const b2 = new RedQueenBrain(520, 'standard', () => 0);
    b2.onHealthDepleted();
    const ev2 = b2.update(QUEEN.transitionMs + 1, {...ctx, aliveAdds: 3});
    expect(ev2.some(e => e.type === 'summon')).toBe(false);
  });
  it('stagger exposes heart x2.5; difficulty scales telegraphs', () => {
    const b = new RedQueenBrain(520, 'rookie', () => 0);
    expect(b.damageMul(true)).toBe(1.5);
    b.stagger(); expect(b.damageMul(false)).toBe(QUEEN.heartExposedMul);
    expect(b.speedMul()).toBe(0);
    b.update(QUEEN.staggerMs + 1, ctx); expect(b.state).toBe('active');
    let attack;
    for (let i = 0; i < 20 && !attack; i++)
      attack = b.update(1000, ctx).find(e => e.type === 'attack')?.attack;
    const base = QUEEN_ATTACKS.find(a => a.id === attack!.id)!;
    expect(attack!.telegraphMs).toBeGreaterThan(base.telegraphMs);
  });
});
