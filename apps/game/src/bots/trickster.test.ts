import {describe,it,expect} from 'vitest';
import {TricksterBrain,TRICKSTER} from './trickster';

describe('Phantom Trickster brain (0.15.2 elite)',()=>{
  it('blinks on cooldown while engaged, never while idle',()=>{
    const b=new TricksterBrain();
    expect(b.update(99999,{engaged:false,dist:12,healthFrac:1})).toEqual([]);
    const ev=b.update(4600,{engaged:true,dist:12,healthFrac:1});
    expect(ev[0]?.type).toBe('blink');
    expect(ev[0]?.clip).toBe('Teleport');
    // cooldown resets: no immediate second blink at mid range
    expect(b.update(1000,{engaged:true,dist:12,healthFrac:1})).toEqual([]);
  });
  it('blinks away early when crowded',()=>{
    const b=new TricksterBrain();
    b.update(2100,{engaged:true,dist:12,healthFrac:1}); // 2.4s left
    const ev=b.update(16,{engaged:true,dist:3,healthFrac:1});
    expect(ev[0]?.type).toBe('blink');
  });
  it('picks cloak slash close, beam far, alternates mid',()=>{
    const b=new TricksterBrain();
    expect(b.pickAttack(3).attack).toBe('cloak_slash');
    expect(b.pickAttack(20).attack).toBe('scepter_beam');
    expect(b.pickAttack(20).damageMul).toBeGreaterThan(1.5);
    const mid=[b.pickAttack(10).attack,b.pickAttack(10).attack];
    expect(mid).toEqual(['teapot_pour','scepter_beam']);
    expect(TRICKSTER.attacks.teapot_pour.shots).toBe(3);
  });
  it('enrages under 35%: faster blink cycle + one taunt',()=>{
    const b=new TricksterBrain();
    const ev=b.update(3300,{engaged:true,dist:12,healthFrac:0.3});
    expect(ev.map(e=>e.type)).toEqual(['blink','taunt']);
    const ev2=b.update(99999,{engaged:true,dist:12,healthFrac:0.3});
    expect(ev2.map(e=>e.type)).toEqual(['blink']); // taunt once
  });
});
