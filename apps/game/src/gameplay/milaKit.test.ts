import {describe,it,expect} from 'vitest';
import {MilaHitReactions,milaTwoHitAmount,tossPlush,stepPlush,
  PLUSH_IDS,plushBonkAmount} from './milaKit';
import {AVATARS,LIMITED_AVATARS,signatureWeaponForAvatar,
  signaturePowerForAvatar} from '@dreamfall/content';

describe('milaKit',()=>{
  it('limited roster: Mila right after Chris',()=>{
    const ids=LIMITED_AVATARS.map(a=>a.id);
    expect(ids).toContain('mila');
    expect(ids.indexOf('mila')).toBe(ids.indexOf('chris')+1);
    expect(AVATARS.find(a=>a.id==='mila')?.availability).toBe('limited');
  });
  it('signature Heart-X + giggle power resolve',()=>{
    expect(signatureWeaponForAvatar('mila').id).toBe('heart-x-finger-gun');
    expect(signaturePowerForAvatar('mila').name).toMatch(/Giggle/);
  });
  it('hit reactions: zero damage, never repeat back to back',()=>{
    let seed=0.13;
    const r=new MilaHitReactions(()=>{seed=(seed*7.13)%1;return seed});
    let prev='';
    for(let i=0;i<40;i++){
      const out=r.next();
      expect(out.damage).toBe(0);
      expect(out.line.text).not.toBe(prev);
      prev=out.line.text;
    }
  });
  it('two-hit amount lands exactly half pool after multipliers',()=>{
    // plain enemy 200 pool
    expect(milaTwoHitAmount(200)).toBe(100);
    // headshot x2 downstream
    expect(milaTwoHitAmount(200,{headshot:true})*2).toBe(100);
    // queen round pool 720, damageMul 0.6, headshot
    const amt=milaTwoHitAmount(720,{headshot:true,damageMul:0.6});
    expect(amt*2*0.6).toBeCloseTo(360);
    // stun x1.6
    expect(milaTwoHitAmount(300,{stunMul:1.6})*1.6).toBeCloseTo(150);
  });
  it('exactly 3 plushies, alive on landing, hunt + bonk autonomously',()=>{
    const plush=tossPlush({x:0,y:0,z:0},0);
    expect(plush).toHaveLength(3);
    expect(plush.map(p=>p.id)).toEqual([...PLUSH_IDS]);
    const foes=[{x:0,y:0,z:-14,alive:true}];
    let landed=0,bonks=0;
    for(let i=0;i<60*12;i++){
      const ev=stepPlush(plush,foes,1/60,()=>0);
      landed+=ev.filter(e=>e.type==='landed').length;
      bonks+=ev.filter(e=>e.type==='bonk').length;
      if(bonks>=3)break;
    }
    expect(landed).toBe(3);
    expect(bonks).toBeGreaterThanOrEqual(3);
    expect(plushBonkAmount(720)).toBe(180);
  });
  it('plush pop after lifetime',()=>{
    const plush=tossPlush({x:0,y:0,z:0},0);
    let pops=0;
    for(let i=0;i<60*20;i++)
      pops+=stepPlush(plush,[],1/60,()=>0)
        .filter(e=>e.type==='pop').length;
    expect(pops).toBe(3);
  });
});
