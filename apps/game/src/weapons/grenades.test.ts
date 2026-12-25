import {describe,it,expect} from 'vitest';
import {WEAPONS,AVATARS,signatureWeaponIdForAvatar} from '@dreamfall/content';
import {GRENADES,grenadeById,resolveGrenadeId,GRENADE_CARRY_MAX,
  freshCarry,tryThrow,tryGrenadePickup,cacheCarry,normalizeGrenadeSave,
  purchaseGrenadeItem,findGrenade,GRENADE_STORE_ITEMS,
  GRENADE_FIND_SPOTS,makeGrenadeBody,stepGrenade,throwVelocity,
  clusterBombletDef,bombletVelocities,steerVelocity,grenadeDamageAt,
  grenadeBoomDamage,hasUnlimitedAmmo,reserveCapFor,startReserveFor,
  ammoPickupRounds,applyAmmoPickup,reloadTransfer,AMMO_ECONOMY,
  type GrenadeBody,type GrenadeEvent} from './grenades';
import {SECONDARY_POOL,normalizeLoadout} from './loadout';

const env={groundY:()=>0,solids:[]};
function run(body:GrenadeBody,seconds=8,
    e:typeof env&{seekTarget?:{x:number;y:number;z:number}|null}=env){
  const events:GrenadeEvent[]=[];
  for(let t=0;t<seconds&&body.phase!=='done';t+=1/60)
    events.push(...stepGrenade(body,1/60,e));
  return events;
}
const booms=(ev:GrenadeEvent[])=>ev.filter(x=>x.type==='boom');

describe('0.17 grenade catalogue',()=>{
  it('9 types, unique ids/looks, sane balance bands',()=>{
    expect(GRENADES.length).toBe(9);
    expect(new Set(GRENADES.map(g=>g.id)).size).toBe(9);
    expect(new Set(GRENADES.map(g=>g.look.body)).size).toBe(9);
    for(const g of GRENADES){
      expect(g.dmg,g.id).toBeGreaterThanOrEqual(20);
      expect(g.dmg,g.id).toBeLessThanOrEqual(95);
      expect(g.radiusM,g.id).toBeGreaterThanOrEqual(2.5);
      expect(g.radiusM,g.id).toBeLessThanOrEqual(6);
      expect(g.selfDmgMul,g.id).toBeLessThan(0.5);
      expect(g.fuseMs,g.id).toBeGreaterThan(800);
    }
    // One grenade never one-shots a full 100hp standard from centre
    // except by design none do; two carried = the kill budget.
    expect(Math.max(...GRENADES.map(g=>g.dmg))).toBeLessThan(100);
    expect(grenadeById('dream-pop').coins).toBe(0);
  });
  it('menu aliases resolve to canonical types',()=>{
    expect(resolveGrenadeId('standard')).toBe('dream-pop');
    expect(resolveGrenadeId('triple-boom')).toBe('encore-triple');
    expect(resolveGrenadeId('bounce')).toBe('ricochet-rave');
    expect(resolveGrenadeId('gravity')).toBe('event-horizon');
    expect(resolveGrenadeId('freeze')).toBe('brainfreeze');
    expect(resolveGrenadeId('ember')).toBe('ember-bloom');
    expect(resolveGrenadeId('nope')).toBeNull();
    expect(grenadeById('gravity').behavior).toBe('gravity');
    expect(grenadeById(null).id).toBe('dream-pop');
  });
  it('every purchasable type has a price; find spots cover chapters',()=>{
    for(const item of GRENADE_STORE_ITEMS){
      expect(item.coins).toBeGreaterThanOrEqual(500);
      expect(item.coins).toBeLessThanOrEqual(1600);
    }
    const chapters=GRENADE_FIND_SPOTS.map(f=>f.chapter)
      .filter(c=>c!==null).sort();
    expect(chapters).toEqual([1,2,3,4,5,6]);
    for(const f of GRENADE_FIND_SPOTS)
      expect(grenadeById(f.grenadeId).findChapter).toBe(f.chapter);
  });
  it('damage falloff: full centre, 30% rim, 0 outside; triple escalates',()=>{
    const pop=grenadeById('dream-pop');
    expect(grenadeDamageAt(pop,0)).toBe(90);
    expect(grenadeDamageAt(pop,pop.radiusM)).toBeCloseTo(27);
    expect(grenadeDamageAt(pop,pop.radiusM+0.1)).toBe(0);
    const encore=grenadeById('encore-triple');
    expect([0,1,2].map(i=>grenadeBoomDamage(encore,i)))
      .toEqual([45,45,75]);
  });
});

describe('carry max 2 + store/save data hooks',()=>{
  it('throw/pickup/cache respect the cap',()=>{
    let c=freshCarry('dream-pop');
    expect(c.count).toBe(GRENADE_CARRY_MAX);
    expect(tryGrenadePickup(c)).toBeNull(); // full: pad stays
    c=tryThrow(c)!;c=tryThrow(c)!;
    expect(c.count).toBe(0);
    expect(tryThrow(c)).toBeNull();
    c=tryGrenadePickup(c)!;
    expect(c.count).toBe(1);
    expect(cacheCarry('gravity')).toEqual(
      {typeId:'event-horizon',count:2});
  });
  it('normalize repairs junk and canonicalises aliases',()=>{
    expect(normalizeGrenadeSave(null).equipped).toBe('dream-pop');
    const s=normalizeGrenadeSave({owned:['bounce','junk','bounce'],
      equipped:'bounce',found:['freeze']});
    expect(s.owned).toEqual(['dream-pop','ricochet-rave','brainfreeze']);
    expect(s.equipped).toBe('ricochet-rave');
    expect(s.found).toEqual(['brainfreeze']);
    // Equipped but not owned falls back.
    expect(normalizeGrenadeSave({owned:[],equipped:'event-horizon'})
      .equipped).toBe('dream-pop');
  });
  it('purchase: testing-free unlock by clicking, price dormant',()=>{
    const s=normalizeGrenadeSave(null);
    // Planned price stays in data; charged cost is 0 while testing.
    expect(GRENADE_STORE_ITEMS.find(i=>i.id==='ricochet-rave')?.coins)
      .toBe(600);
    const poor=purchaseGrenadeItem(0,s,'ricochet-rave');
    expect(poor).toMatchObject({ok:true,reason:'bought',coins:0});
    const bought=purchaseGrenadeItem(1000,s,'bounce'); // alias ok
    expect(bought.ok).toBe(true);
    expect(bought.coins).toBe(1000); // nothing deducted
    expect(bought.save.equipped).toBe('ricochet-rave');
    expect(purchaseGrenadeItem(9999,bought.save,'ricochet-rave').reason)
      .toBe('already-owned');
    expect(purchaseGrenadeItem(9999,s,'nope').reason)
      .toBe('unknown-item');
  });
  it('find: first find unlocks + equips, repeat find just equips',()=>{
    const s=normalizeGrenadeSave(null);
    const first=findGrenade(s,'encore-triple');
    expect(first.firstFind).toBe(true);
    expect(first.save.equipped).toBe('encore-triple');
    expect(first.save.found).toContain('encore-triple');
    expect(findGrenade(first.save,'encore-triple').firstFind).toBe(false);
  });
  it('loadout carries the grenade; unowned pick falls back',()=>{
    expect(normalizeLoadout({secondaryId:'pulse-rifle',
      grenadeId:'gravity'},'xfactor-stock').grenadeId)
      .toBe('event-horizon');
    expect(normalizeLoadout({grenadeId:'event-horizon'},
      'xfactor-stock',['dream-pop']).grenadeId).toBe('dream-pop');
    expect(normalizeLoadout(null).grenadeId).toBe('dream-pop');
  });
});

describe('throw physics + fuse state machine',()=>{
  it('dream pop bounces then booms once on fuse',()=>{
    const def=grenadeById('dream-pop');
    const vel=throwVelocity({x:0,y:0.25,z:-1},def,{x:0,y:0,z:0});
    expect(Math.hypot(vel.x,vel.z)).toBeGreaterThan(14);
    const ev=run(makeGrenadeBody(def,{x:0,y:1.6,z:0},vel));
    expect(booms(ev).length).toBe(1);
    expect(ev.some(e=>e.type==='bounce')).toBe(true);
  });
  it('ricochet rave booms on every hard bounce, capped at 4',()=>{
    const def=grenadeById('ricochet-rave');
    const ev=run(makeGrenadeBody(def,{x:0,y:6,z:0},{x:3,y:0,z:0}));
    expect(booms(ev).length).toBe(4);
    expect(booms(ev).map(b=>b.type==='boom'?b.boomIndex:-1))
      .toEqual([0,1,2,3]);
  });
  it('encore triple-booms with hops between',()=>{
    const def=grenadeById('encore-triple');
    const body=makeGrenadeBody(def,{x:0,y:1,z:0},{x:2,y:2,z:0});
    const ev=run(body);
    expect(booms(ev).length).toBe(3);
    expect(body.phase).toBe('done');
  });
  it('decoy deploys on landing, booms after its show',()=>{
    const def=grenadeById('hype-decoy');
    const ev=run(makeGrenadeBody(def,{x:0,y:1.6,z:0},{x:0,y:1,z:-6}));
    const kinds=ev.map(e=>e.type);
    expect(kinds.indexOf('deploy')).toBeGreaterThanOrEqual(0);
    expect(kinds.indexOf('deploy')).toBeLessThan(kinds.indexOf('boom'));
    expect(booms(ev).length).toBe(1);
  });
  it('gravity well opens on fuse, implodes after phaseMs',()=>{
    const def=grenadeById('event-horizon');
    const body=makeGrenadeBody(def,{x:0,y:1.6,z:0},{x:0,y:2,z:-5});
    let deployedAt=-1,boomAt=-1;
    for(let t=0;t<8&&body.phase!=='done';t+=1/60){
      for(const e of stepGrenade(body,1/60,env)){
        if(e.type==='deploy')deployedAt=t;
        if(e.type==='boom')boomAt=t;
      }
    }
    expect(deployedAt).toBeGreaterThan(1.1);
    expect(boomAt-deployedAt).toBeGreaterThan(1.4);
    expect(boomAt-deployedAt).toBeLessThan(1.9);
  });
  it('cluster splits into 6 bomblets that boom on their own fuses',()=>{
    const def=grenadeById('confetti-cluster');
    const ev=run(makeGrenadeBody(def,{x:0,y:2,z:0},{x:0,y:3,z:-4}));
    expect(ev.filter(e=>e.type==='split').length).toBe(1);
    expect(booms(ev).length).toBe(0);
    const vels=bombletVelocities(6,()=>0.5);
    expect(vels.length).toBe(6);
    const bDef=clusterBombletDef(def);
    expect(bDef.dmg).toBe(24);
    expect(booms(run(makeGrenadeBody(bDef,{x:0,y:1,z:0},vels[0]!,true)))
      .length).toBe(1);
  });
  it('seeker homes and proximity-booms before its fuse',()=>{
    const def=grenadeById('stalker-spark');
    const body=makeGrenadeBody(def,{x:0,y:1.6,z:0},{x:0,y:2,z:-12});
    const ev=run(body,3.2,{...env,seekTarget:{x:3,y:1.6,z:-14}});
    expect(booms(ev).length).toBe(1);
    expect(body.ageMs).toBeLessThan(def.fuseMs);
    const steered=steerVelocity({x:0,y:0,z:-13},{x:0,y:0,z:0},
      {x:10,y:0,z:0},0.1,2.6,13);
    expect(steered.x).toBeGreaterThan(0); // turning toward target
    expect(Math.hypot(steered.x,steered.y,steered.z)).toBeCloseTo(13);
  });
  it('walls bounce the grenade back (bank shots are real)',()=>{
    const def=grenadeById('dream-pop');
    const body=makeGrenadeBody(def,{x:0,y:1.6,z:0},{x:10,y:1,z:0});
    const solids=[{minX:3,maxX:3.6,minZ:-4,maxZ:4,bottom:0,top:4}];
    let bounced=false;
    for(let t=0;t<1&&body.phase!=='done';t+=1/60){
      stepGrenade(body,1/60,{groundY:()=>0,solids});
      if(body.vel.x<0)bounced=true;
    }
    expect(bounced).toBe(true);
    expect(body.pos.x).toBeLessThan(3);
  });
  it('freeze + ember carry their effects as data',()=>{
    expect(grenadeById('brainfreeze').slow)
      .toEqual({factor:0.35,durationMs:3200});
    expect(grenadeById('ember-bloom').burn?.durationMs).toBe(3000);
  });
});

describe('ammo economy: signature unlimited, secondary finite',()=>{
  it('every avatar signature + melee is unlimited',()=>{
    for(const a of AVATARS){
      const w=WEAPONS.find(x=>x.id===signatureWeaponIdForAvatar(a.id))!;
      expect(hasUnlimitedAmmo(w),a.id).toBe(true);
      expect(reserveCapFor(w)).toBeNull();
      expect(startReserveFor(w)).toBeNull();
    }
    const sword=WEAPONS.find(w=>w.id==='nightmare-sword')!;
    expect(hasUnlimitedAmmo(sword)).toBe(true);
  });
  it('every gun secondary has a finite reserve, start and pickup',()=>{
    for(const id of SECONDARY_POOL){
      const w=WEAPONS.find(x=>x.id===id)!;
      if(w.kind==='melee'){ // Crown of Teeth: limited melee, unlimited
        expect(hasUnlimitedAmmo(w),id).toBe(true);continue}
      expect(hasUnlimitedAmmo(w),id).toBe(false);
      expect(AMMO_ECONOMY[id],id).toBeDefined();
      expect(reserveCapFor(w),id).toBeGreaterThan(startReserveFor(w)!);
      expect(startReserveFor(w),id).toBeGreaterThanOrEqual(w.mag);
      expect(ammoPickupRounds(w),id).toBeGreaterThanOrEqual(w.mag);
    }
    const bazooka=WEAPONS.find(w=>w.id==='comet-bazooka')!;
    expect(startReserveFor(bazooka)).toBe(3);
    expect(reserveCapFor(bazooka)).toBe(12);
    expect(ammoPickupRounds(bazooka)).toBe(3);
    const smg=WEAPONS.find(w=>w.id==='glitch-smg')!;
    expect(startReserveFor(smg)).toBe(80);
    expect(reserveCapFor(smg)).toBe(240);
  });
  it('reload transfer: full, partial last rounds, never negative',()=>{
    expect(reloadTransfer(0,80,40)).toEqual({mag:40,reserve:40,moved:40});
    expect(reloadTransfer(5,10,40)).toEqual({mag:15,reserve:0,moved:10});
    expect(reloadTransfer(40,80,40).moved).toBe(0);
    expect(reloadTransfer(0,0,40)).toEqual({mag:0,reserve:0,moved:0});
  });
  it('ammo pickup caps at reserve max and reports taken',()=>{
    const smg=WEAPONS.find(w=>w.id==='glitch-smg')!;
    expect(applyAmmoPickup(0,smg)).toEqual({reserve:80,taken:80});
    expect(applyAmmoPickup(230,smg)).toEqual({reserve:240,taken:10});
    expect(applyAmmoPickup(240,smg).taken).toBe(0);
    const sig=WEAPONS.find(w=>w.id==='x-shuriken-launcher')!;
    expect(applyAmmoPickup(0,sig).taken).toBe(0); // unlimited: no-op
  });
});
