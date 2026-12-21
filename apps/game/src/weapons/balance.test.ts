import {describe,it,expect} from 'vitest';
import {WEAPONS,weaponBurstDps,weaponSustainedDps,
  weaponDamagePerTrigger,weaponTriggersPerMag,weaponTtkMs,
  weaponDamageMulAtRange,type Weapon} from '@dreamfall/content';

/** 0.15 balance contract (docs/WEAPONS-0.15.md). Damage is calibrated
 *  against the ACTUAL enemy HP tiers in worlds/linear/enemies.ts —
 *  light/rusher ~65-85 (tier 70), standard ~95-160 (tier 130),
 *  brute ~340-520 (tier 400) — plus the 200 HP player pool, not
 *  arbitrary numbers. Ideal TTK = everything connects at full damage
 *  inside effective range, first shot t=0; excludes spread misses,
 *  falloff, projectile travel, beam ramp, resonance (1.5x on-beat). */
const LIGHT=70,STANDARD=130,BRUTE=400,PLAYER=200;
const guns=WEAPONS.filter(w=>w.kind!=='melee');

describe('0.15 weapon balance vs enemy HP tiers',()=>{
  it('no gun one-triggers a standard enemy or the player pool',()=>{
    for(const w of WEAPONS){
      expect(weaponDamagePerTrigger(w),w.id).toBeLessThan(STANDARD);
      // Even a headshot cannot one-trigger a full player pool.
      expect(weaponDamagePerTrigger(w)*w.headshotMul,w.id)
        .toBeLessThan(PLAYER*1.05);
    }
  });
  it('only close/heavy identity weapons one-trigger a light enemy',()=>{
    const oneTrig=WEAPONS.filter(
      w=>weaponDamagePerTrigger(w)>=LIGHT).map(w=>w.id).sort();
    // Scattergun (all 7 pellets, point blank), lance, bazooka direct.
    expect(oneTrig).toEqual(
      ['comet-bazooka','monolith-lance','scattergun']);
  });
  it('standard TTK clusters 0.7-1.45s; autos ~1s, taxes are positional',()=>{
    for(const w of WEAPONS){
      const ttk=weaponTtkMs(w,STANDARD)/1000;
      expect(ttk,`${w.id} std TTK`).toBeGreaterThanOrEqual(0.7);
      expect(ttk,`${w.id} std TTK`).toBeLessThanOrEqual(1.45);
    }
    // The baseline autos land in a tight band — no strictly best hose.
    for(const id of['pulse-rifle','keytar-blaster','glitch-smg',
        'echo-burst-rifle']){
      const w=WEAPONS.find(x=>x.id===id)!;
      const ttk=weaponTtkMs(w,STANDARD)/1000;
      expect(ttk,id).toBeGreaterThanOrEqual(0.9);
      expect(ttk,id).toBeLessThanOrEqual(1.05);
    }
  });
  it('brute TTK: guns 3-5s, splash/beam tax capped, nobody melts <3s',()=>{
    for(const w of WEAPONS){
      const ttk=weaponTtkMs(w,BRUTE)/1000;
      expect(ttk,`${w.id} brute TTK`).toBeGreaterThanOrEqual(3.0);
      // Bazooka single-target is the documented splash tax (6.5s);
      // beam ramp (excluded here) pulls its real number down.
      expect(ttk,`${w.id} brute TTK`)
        .toBeLessThanOrEqual(w.id==='comet-bazooka'?6.6:5.1);
    }
  });
  it('one magazine kills at least a standard; most cover a brute',()=>{
    for(const w of guns){
      const magDmg=weaponDamagePerTrigger(w)*weaponTriggersPerMag(w);
      expect(magDmg,`${w.id} mag dmg`).toBeGreaterThanOrEqual(2*STANDARD);
    }
    // SMG mag is exactly one brute (40x10); bazooka/beam need a reload
    // or ramp — that is their documented weakness, bounded here.
    const magDmg=(id:string)=>{const w=WEAPONS.find(x=>x.id===id)!;
      return weaponDamagePerTrigger(w)*weaponTriggersPerMag(w)};
    expect(magDmg('glitch-smg')).toBe(BRUTE);
    expect(magDmg('comet-bazooka')).toBeGreaterThanOrEqual(300);
    expect(magDmg('prism-beam')).toBeGreaterThanOrEqual(340);
  });
  it('DPS bands: burst 80-130, sustained 50-100, spread of power bounded',()=>{
    for(const w of WEAPONS){
      expect(weaponBurstDps(w),`${w.id} burst`)
        .toBeGreaterThanOrEqual(80);
      expect(weaponBurstDps(w),`${w.id} burst`).toBeLessThanOrEqual(130);
      expect(weaponSustainedDps(w),`${w.id} sustained`)
        .toBeGreaterThanOrEqual(50);
      expect(weaponSustainedDps(w),`${w.id} sustained`)
        .toBeLessThanOrEqual(100);
    }
    const bursts=guns.map(weaponBurstDps);
    expect(Math.max(...bursts)/Math.min(...bursts)).toBeLessThan(1.6);
  });
  it('falloff: full damage through falloff start, floored, range-ordered',()=>{
    for(const w of WEAPONS){
      expect(weaponDamageMulAtRange(w,w.falloffStartM),w.id).toBe(1);
      if(w.maxRangeM>w.falloffEndM)
        expect(weaponDamageMulAtRange(w,w.falloffEndM),w.id)
          .toBeCloseTo(w.falloffMinMul);
      expect(weaponDamageMulAtRange(w,w.maxRangeM+1),w.id).toBe(0);
    }
    // At 25 m the scattergun is a shadow of itself; the lance is whole.
    const at=(id:string,d:number)=>weaponDamageMulAtRange(
      WEAPONS.find(w=>w.id===id)!,d);
    expect(at('scattergun',25)).toBeLessThanOrEqual(0.3);
    expect(at('glitch-smg',25)).toBeLessThan(0.75);
    expect(at('monolith-lance',25)).toBe(1);
    expect(at('echo-burst-rifle',25)).toBe(1);
  });
  it('no strictly dominant weapon (pairwise, 0.15 axes incl. tier TTKs)',()=>{
    const axes=(w:Weapon):Record<string,number>=>({
      burstDps:weaponBurstDps(w),sustainedDps:weaponSustainedDps(w),
      perTrigger:weaponDamagePerTrigger(w),range:w.effectiveRangeM,
      accuracy:1/(0.001+w.spread),
      triggersPerMag:Math.min(weaponTriggersPerMag(w),60),
      reloadSpeed:1/(100+w.reloadMs),mobility:w.moveMul,
      headshot:w.headshotMul,
      stdTtkSpeed:1/weaponTtkMs(w,STANDARD),
      bruteTtkSpeed:1/weaponTtkMs(w,BRUTE)});
    for(const a of WEAPONS)for(const b of WEAPONS){
      if(a===b)continue;
      const aa=axes(a),bb=axes(b);
      const wins=Object.keys(aa).filter(k=>aa[k]!>bb[k]!*1.001);
      expect(wins.length,`${a.id} vs ${b.id}`).toBeGreaterThan(0);
    }
  });
});
