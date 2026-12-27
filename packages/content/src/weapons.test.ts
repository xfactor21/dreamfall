import {describe,it,expect} from 'vitest';
import {WEAPONS,weaponById,weaponIndexById,weaponBurstDps,
  weaponSustainedDps,weaponDamagePerTrigger,weaponTriggersPerMag,
  weaponTtkMs,weaponDamageMulAtRange,type Weapon} from './index';

/** 0.11 Pass 7 balance contract (docs/WEAPONS-0.11.md): 9 weapons, no
 *  weapon strictly better than another, every weapon carries a real
 *  weakness, DPS inside the band for its range class. If a stat tweak
 *  breaks these, the tweak — not the test — needs the argument. */
const axes=(w:Weapon):Record<string,number>=>({
  burstDps:weaponBurstDps(w),
  sustainedDps:weaponSustainedDps(w),
  perTrigger:weaponDamagePerTrigger(w),
  range:w.effectiveRangeM,
  accuracy:1/(0.001+w.spread),
  triggersPerMag:Math.min(weaponTriggersPerMag(w),60),
  reloadSpeed:1/(100+w.reloadMs),
  mobility:w.moveMul,
  headshot:w.headshotMul,
});
const median=(xs:number[])=>{
  const s=[...xs].sort((a,b)=>a-b);
  return s[Math.floor(s.length/2)]!;
};

describe('weapon roster (0.11 Pass 7)',()=>{
  it('28 weapons: 9 shared, 16 signatures + Mila, 3 limited',()=>{
    expect(WEAPONS.slice(0,9).map(w=>w.id)).toEqual([
      'pulse-rifle','scattergun','keytar-blaster','monolith-lance',
      'glitch-smg','echo-burst-rifle','comet-bazooka',
      'nightmare-sword','prism-beam']);
    expect(WEAPONS.length).toBe(28);
    expect(WEAPONS.filter(w=>w.limited).map(w=>w.id)).toEqual(
      ['chrono-loom','void-aquarium','crown-of-teeth']);
    expect(new Set(WEAPONS.map(w=>w.design.silhouette)).size)
      .toBe(WEAPONS.length);
    // 16 signature weapons (keytar-blaster is NeonKeys'),
    // one per avatar, each naming its avatar.
    const sigs=WEAPONS.filter(w=>w.signatureFor);
    expect(sigs.length).toBe(17);
    expect(new Set(sigs.map(w=>w.signatureFor)).size).toBe(17);
    for(const w of WEAPONS){
      expect(weaponById(w.id)).toBe(w);
      expect(WEAPONS[weaponIndexById(w.id)]).toBe(w);
      expect(w.role.length).toBeGreaterThan(20);
      expect(w.weakness.length).toBeGreaterThan(20);
    }
  });
  it('kind-specific blocks match kind, and only that kind',()=>{
    for(const w of WEAPONS){
      expect(!!w.projectile,w.id).toBe(w.kind==='projectile');
      expect(!!w.melee,w.id).toBe(w.kind==='melee');
      expect(!!w.beam,w.id).toBe(w.kind==='beam');
      if(w.burst)expect(w.kind).toBe('hitscan');
    }
    const baz=weaponById('comet-bazooka');
    expect(baz.projectile!.speedMps).toBeLessThan(35); // dodgeable
    expect(baz.projectile!.selfDmgMul).toBeGreaterThan(0.5);
    // 0.15 loadout era (docs/WEAPONS-0.15.md): mag 3 / 2.3 s reload —
    // with only 2 guns carried, mag 2 made a primary bazooka a dead
    // pick vs brutes (8.0 s TTK). Still the smallest mag + slowest
    // reload of any gun, and 115 dmg never one-rockets a standard.
    expect(baz.mag).toBeLessThanOrEqual(3);
    expect(baz.reloadMs).toBeGreaterThanOrEqual(2000);
    const sword=weaponById('nightmare-sword');
    expect(sword.melee!.rangeM).toBeLessThan(3);
    expect(sword.reloadMs).toBe(0);
    expect(sword.maxRangeM).toBe(sword.melee!.rangeM);
  });
  it('no dominance: every pair, each weapon beats the other somewhere',()=>{
    for(const a of WEAPONS)for(const b of WEAPONS){
      if(a===b)continue;
      const aa=axes(a),bb=axes(b);
      const wins=Object.keys(aa).filter(k=>aa[k]!>bb[k]!*1.001);
      expect(wins.length,`${a.id} vs ${b.id}`).toBeGreaterThan(0);
    }
  });
  it('every weapon is below the roster median on >=2 axes (a weakness)',()=>{
    const all=WEAPONS.map(axes);
    const keys=Object.keys(all[0]!);
    const med=Object.fromEntries(keys.map(k=>[k,median(all.map(a=>a[k]!))]));
    for(const w of WEAPONS){
      const below=keys.filter(k=>axes(w)[k]!<med[k]!);
      expect(below.length,`${w.id} below-median: ${below}`).toBeGreaterThanOrEqual(2);
    }
  });
  it('burst + sustained DPS inside the band for the range class',()=>{
    const burstBand:Record<string,[number,number]>={
      melee:[80,115],close:[90,140],mid:[85,135],long:[60,120],
      splash:[50,90]};
    const sustBand:Record<string,[number,number]>={
      melee:[80,115],close:[65,100],mid:[60,100],long:[55,90],
      splash:[25,60]};
    for(const w of WEAPONS){
      const [blo,bhi]=burstBand[w.rangeClass]!;
      const [slo,shi]=sustBand[w.rangeClass]!;
      expect(weaponBurstDps(w),`${w.id} burst`).toBeGreaterThanOrEqual(blo);
      expect(weaponBurstDps(w),`${w.id} burst`).toBeLessThanOrEqual(bhi);
      expect(weaponSustainedDps(w),`${w.id} sustained`)
        .toBeGreaterThanOrEqual(slo);
      expect(weaponSustainedDps(w),`${w.id} sustained`)
        .toBeLessThanOrEqual(shi);
    }
  });
  it('ideal TTK vs 200 HP clusters; only the lance is slow (range tax)',()=>{
    for(const w of WEAPONS){
      const ttk=weaponTtkMs(w,200);
      expect(ttk,w.id).toBeGreaterThanOrEqual(1400);
      expect(ttk,w.id).toBeLessThanOrEqual(w.id==='monolith-lance'?2400:2000);
    }
    // No one-trigger kill on a full 200 HP pool, resonance aside.
    for(const w of WEAPONS)
      expect(weaponDamagePerTrigger(w),w.id).toBeLessThan(200);
  });
  it('falloff: full inside, floor outside, hard caps for beam/melee',()=>{
    const pulse=weaponById('pulse-rifle');
    expect(weaponDamageMulAtRange(pulse,10)).toBe(1);
    expect(weaponDamageMulAtRange(pulse,55)).toBeCloseTo(0.55);
    expect(weaponDamageMulAtRange(pulse,41.5)).toBeCloseTo(0.775);
    expect(weaponDamageMulAtRange(pulse,500)).toBe(0);
    const sword=weaponById('nightmare-sword');
    expect(weaponDamageMulAtRange(sword,2.6)).toBe(1);
    expect(weaponDamageMulAtRange(sword,2.7)).toBe(0);
    const beam=weaponById('prism-beam');
    expect(weaponDamageMulAtRange(beam,34)).toBeCloseTo(0.6);
    expect(weaponDamageMulAtRange(beam,35)).toBe(0);
    // Close weapons really do fall off harder than long ones.
    expect(weaponById('scattergun').falloffMinMul)
      .toBeLessThan(weaponById('monolith-lance').falloffMinMul);
  });
  it('mobility ordering: sword fastest, bazooka slowest',()=>{
    const byMove=[...WEAPONS].sort((a,b)=>b.moveMul-a.moveMul);
    expect(byMove[0]!.id).toBe('nightmare-sword');
    expect(byMove[byMove.length-1]!.id).toBe('comet-bazooka');
  });
});
