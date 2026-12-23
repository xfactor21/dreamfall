import { describe, it, expect } from 'vitest';
import { SPECIAL_MOVES, specialForOperator, createSpecialState,
  castSpecial, specialReady, specialActive } from './specialMoves';

const BASE_FREE = ['gremlin','clock','void','xfactor-stock','wanderer',
  'mono','keytar']; // promo top 7

describe('special moves (base-free top 7 + unlockables)', () => {
  it('every base-free avatar has exactly one unique special', () => {
    for (const id of BASE_FREE) expect(specialForOperator(id),id).toBeDefined();
    expect(new Set(SPECIAL_MOVES.map(s => s.id)).size)
      .toBe(SPECIAL_MOVES.length);
    expect(new Set(SPECIAL_MOVES.map(s => s.operatorId)).size)
      .toBe(SPECIAL_MOVES.length);
  });
  it('none are imbalanced: bounded damage/cooldown, tell + counterplay', () => {
    for (const s of SPECIAL_MOVES) {
      expect(s.directDamage).toBeLessThanOrEqual(10);
      expect(s.cooldownSec).toBeGreaterThanOrEqual(16);
      expect(s.cooldownSec).toBeLessThanOrEqual(30);
      expect(s.durationSec).toBeLessThanOrEqual(4);
      expect(s.tell.length).toBeGreaterThan(0);
      expect(s.counterplay.length).toBeGreaterThan(0);
      expect(s.tradeoff.length).toBeGreaterThan(0);
    }
  });
  it('cooldown gates casts and active window expires', () => {
    const move = specialForOperator('gremlin')!;
    const s = castSpecial(move, createSpecialState(), 0)!;
    expect(specialActive(s, 1000)).toBe(true);
    expect(specialActive(s, 3000)).toBe(false);
    expect(castSpecial(move, s, 5000)).toBeNull();
    expect(specialReady(s, 20000)).toBe(true);
    expect(castSpecial(move, s, 20000)).not.toBeNull();
  });
});
