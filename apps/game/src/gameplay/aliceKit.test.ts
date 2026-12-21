import {describe,it,expect} from 'vitest';
import {OPERATORS,operatorById} from '@dreamfall/content';
import {ALICE_KIT,ALICE_OPERATOR_ID,createAliceKit,castAliceKit,
  aliceNextAbility,aliceKitReady,aliceDamageMul,aliceRegenPerSec}
  from './aliceKit';

describe('Alice B legendary operator',()=>{
  it('is a legendary, free-for-now operator',()=>{
    const alice=operatorById(ALICE_OPERATOR_ID);
    expect(alice.id).toBe('alice-b');
    expect(alice.rarity).toBe('legendary');
    expect(alice.coins).toBe(0);expect(alice.usd).toBe('FREE');
    expect(alice.skin.kind).toBe('alice');
    expect(OPERATORS.filter(o=>o.id==='alice-b')).toHaveLength(1);
  });
  it('kit cycles sheet order and gates the ult behind 4 basics',()=>{
    let s=createAliceKit();let now=0;const cast:string[]=[];
    for(let i=0;i<6;i++){
      const r=castAliceKit(s,now)!;cast.push(r.ability.id);s=r.state;
      now=s.cooldownUntilMs;
    }
    expect(cast).toEqual(['mirror-step','shard-fan','key-turn',
      'split-heart','both-of-her','mirror-step']);
    expect(ALICE_KIT).toHaveLength(5);
  });
  it('cooldown blocks casts without advancing the cycle',()=>{
    const s=createAliceKit();
    const r=castAliceKit(s,0)!;
    expect(aliceKitReady(r.state,1000)).toBe(false);
    expect(castAliceKit(r.state,1000)).toBeNull();
    expect(aliceNextAbility(r.state).id).toBe('shard-fan');
  });
  it('split heart toggles stance tradeoffs',()=>{
    let s=createAliceKit();
    expect(aliceRegenPerSec(s)).toBeGreaterThan(0);
    expect(aliceDamageMul(s)).toBe(1);
    let now=0;
    for(let i=0;i<4;i++){const r=castAliceKit(s,now)!;s=r.state;
      now=s.cooldownUntilMs;}
    expect(s.stance).toBe('dark');
    expect(aliceDamageMul(s)).toBeGreaterThan(1);
    expect(aliceRegenPerSec(s)).toBe(0);
  });
});
