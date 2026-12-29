import {describe,it,expect,beforeAll} from 'vitest';
import {WORLDS,worldById} from '@dreamfall/content';
import {makeDestructible,damageDestructible,explosionDamageAt,
  playerDamageAt,chainReaction,isExplosive,makePickup,collectPickups,
  pickupAvailable} from './physics';
import {bouncePadVolume,volumeEffects} from './monument';
import {buildWorld} from './buildWorld';
import {buildLinearMap} from './linear/map';
import {linearLevelByChapter} from './linear/levels';
import {geometryForChapter} from './linear/geometry';

/** Same headless canvas stub as engine/perf.test.ts (procedural
 *  textures only need to not throw in Node). */
function stubCanvas(){
  const gradient={addColorStop(){}};
  const ctx=new Proxy({} as Record<string,unknown>,{
    get:(t,p)=>{
      if(p in t)return t[p as string];
      if(p==='createLinearGradient'||p==='createRadialGradient')
        return ()=>gradient;
      if(p==='getImageData')
        return (_x:number,_y:number,w:number,h:number)=>
          ({data:new Uint8ClampedArray(Math.max(4,w*h*4)),width:w,height:h});
      if(p==='createImageData')
        return (w:number,h:number)=>
          ({data:new Uint8ClampedArray(Math.max(4,w*h*4)),width:w,height:h});
      if(p==='measureText')return ()=>({width:10});
      return ()=>undefined;
    },
    set:(t,p,v)=>{t[p as string]=v;return true},
  });
  const make=()=>({width:0,height:0,getContext:()=>ctx,style:{}});
  (globalThis as {document?:unknown}).document={
    createElement:(tag:string)=>tag==='canvas'?make():{},
  };
}
beforeAll(stubCanvas);

describe('interactable kinds (Pass 5 pure logic)',()=>{
  it('defaults per kind: explosives chain, cover/switch deal no AoE',()=>{
    const barrel=makeDestructible('b',0,0,undefined,{kind:'barrel'});
    const crystal=makeDestructible('c',0,0,undefined,{kind:'crystal'});
    const cover=makeDestructible('v',0,0,undefined,{kind:'cover'});
    const sw=makeDestructible('s',0,0,undefined,{kind:'switch'});
    const pillar=makeDestructible('p',0,0);
    expect(isExplosive(barrel)&&isExplosive(crystal)).toBe(true);
    expect(isExplosive(cover)||isExplosive(sw)||isExplosive(pillar))
      .toBe(false);
    expect(barrel.effect).toBe('explode');
    expect(cover.effect).toBe('remove-cover');
    expect(sw.effect).toBe('trigger');
    expect(pillar.kind).toBe('pillar'); // legacy default unchanged
    expect(pillar.hp).toBe(70);
    expect(explosionDamageAt(cover,0)).toBe(0);
    expect(explosionDamageAt(sw,0)).toBe(0);
  });
  it('explosion falloff tapers to 25% at edge, player takes a share',()=>{
    const barrel=makeDestructible('b',0,0,undefined,{kind:'barrel'});
    expect(explosionDamageAt(barrel,0)).toBe(120);
    expect(explosionDamageAt(barrel,barrel.fallRadius)).toBe(30);
    expect(explosionDamageAt(barrel,barrel.fallRadius+0.1)).toBe(0);
    expect(playerDamageAt(barrel,0)).toBe(66); // 120 * 0.55
    expect(playerDamageAt(barrel,barrel.fallRadius+1)).toBe(0);
    const cover=makeDestructible('v',0,0,undefined,{kind:'cover'});
    expect(playerDamageAt(cover,0)).toBe(0);
  });
  it('chain: BFS through explosives + links, pillars/cover immune',()=>{
    const a=makeDestructible('a',0,0,undefined,{kind:'barrel'});
    const b=makeDestructible('b',4,0,undefined,{kind:'barrel'});
    const c=makeDestructible('c',9,0,undefined,{kind:'crystal'});
    const far=makeDestructible('far',30,0,undefined,{kind:'barrel'});
    const pillar=makeDestructible('p',2,0); // beside the blast
    const cover=makeDestructible('v',3,0,undefined,{kind:'cover'});
    const all=[a,b,c,far,pillar,cover];
    damageDestructible(a,999);
    // b in a's radius, c in b's radius (5m), far/pillar/cover never
    expect(chainReaction(all,'a').map(d=>d.id)).toEqual(['b','c']);
    // already-fallen explosives don't re-chain
    damageDestructible(b,999);
    expect(chainReaction(all,'a').map(d=>d.id)).toEqual([]);
    // switch fires its link at any distance, then that blast chains
    const hanging=makeDestructible('h',50,0,undefined,{kind:'hanging'});
    const sw=makeDestructible('s',0,20,undefined,
      {kind:'switch',linkedId:'h'});
    expect(chainReaction([sw,hanging],'s').map(d=>d.id)).toEqual(['h']);
    expect(chainReaction(all,'missing')).toEqual([]);
  });
  it('pickups: collect in radius, height gate, respawn timer',()=>{
    const health=makePickup('h','health',0,0,0);
    const coin=makePickup('c','coin',10,3,0); // on a deck
    const all=[health,coin];
    expect(collectPickups(all,{x:0.5,y:0,z:0},10).map(p=>p.id))
      .toEqual(['h']);
    expect(collectPickups(all,{x:0,y:0,z:0},11)).toEqual([]); // taken
    expect(pickupAvailable(health,10+health.respawnSec)).toBe(true);
    expect(collectPickups(all,{x:0,y:0,z:0},10+health.respawnSec)
      .map(p=>p.id)).toEqual(['h']);
    // deck coin doesn't trigger from the ground underneath
    expect(collectPickups(all,{x:10,y:0,z:0},50)).toEqual([]);
    expect(collectPickups(all,{x:10,y:3,z:0},50).map(p=>p.id))
      .toEqual(['c']);
  });
  it('bounce pad volume grants lift through volumeEffects',()=>{
    const v=bouncePadVolume('pad',5,5,0,14);
    const on=volumeEffects([v],{x:5,y:0,z:5},1.6,0);
    expect(on.liftVel).toBe(14);
    expect(on.activeIds).toContain('pad');
    const off=volumeEffects([v],{x:12,y:0,z:5},1.6,0);
    expect(off.liftVel).toBe(0);
    // apex from liftVel 14 vs gravity 23 clears cover, not 6m walls
    expect(14*14/(2*23)).toBeGreaterThan(3.5);
    expect(14*14/(2*23)).toBeLessThan(6);
  });
});

describe('arena interactables + dressing (headless build)',()=>{
  it('clock arena: kinds, chain pair, pickups, pads, sculta, scatter',()=>{
    const built=buildWorld(worldById('clock'));
    const kinds=new Set(built.destructibles!.map(d=>d.kind));
    expect(kinds).toEqual(new Set(['barrel','crystal','cover','switch']));
    expect(built.destructibles!.filter(d=>d.kind==='barrel').length)
      .toBeGreaterThanOrEqual(3);
    // every interactable is shootable through the collider contract
    const tagged=built.colliders.filter(o=>o.userData.destructibleId);
    expect(tagged.length).toBeGreaterThanOrEqual(
      built.destructibles!.length);
    // chain pair: a barrel with a partner inside chainRadius
    const barrels=built.destructibles!.filter(d=>d.kind==='barrel');
    const pair=barrels.find(b=>barrels.some(o=>o!==b
      &&Math.hypot(o.x-b.x,o.z-b.z)<=b.chainRadius))!;
    expect(pair).toBeTruthy();
    const solidsBefore=built.solids!.filter(s=>s.id).length;
    const res=built.damageDestructible!(pair.id,999)!;
    expect(res.result).toBe('fallen');
    expect(res.kind).toBe('barrel');
    expect(res.chained.length).toBeGreaterThanOrEqual(1);
    expect(res.chained[0]!.kind).toBe('barrel');
    // source + chained solids are gone (no invisible walls)
    expect(built.solids!.some(s=>s.id===pair.id)).toBe(false);
    expect(built.solids!.some(s=>s.id===res.chained[0]!.id)).toBe(false);
    expect(built.solids!.filter(s=>s.id).length)
      .toBeLessThan(solidsBefore);
    // switch is linked to the crystal
    const sw=built.destructibles!.find(d=>d.kind==='switch');
    if(sw){
      const res2=built.damageDestructible!(sw.id,999)!;
      expect(res2.chained.map(c=>c.kind)).toContain('crystal');
    }
    // pickups + collect hook
    expect(built.pickups!.length).toBe(8);
    const p0=built.pickups![0]!;
    expect(built.collectPickups!({x:p0.x,y:p0.y,z:p0.z},5)
      .map(p=>p.id)).toContain(p0.id);
    // authored jump pads now have lift volumes
    expect(built.bouncePads!.length).toBe(3);
    expect(built.volumes!.filter(v=>v.kind==='lift'
      &&v.id.startsWith('arena-bounce')).length).toBe(3);
    // Pass 4 dressing audit
    expect(built.dressing!.scatter).toBeGreaterThan(400);
    expect(built.dressing!.skyline).toBe(44);
    expect(built.dressing!.sculta.length).toBe(5);
    expect(()=>built.update(0.016,1)).not.toThrow();
  },60000);
  it('every arena: pickups/pads clear of ground solids, 7 interactables',()=>{
    const inside=(x:number,z:number,s:{minX:number;maxX:number;
      minZ:number;maxZ:number})=>x>s.minX&&x<s.maxX&&z>s.minZ&&z<s.maxZ;
    for(const w of WORLDS){
      const built=buildWorld(w);
      expect(built.destructibles!.length,w.id).toBe(7);
      expect(built.pickups!.length,w.id).toBe(8);
      expect(built.dressing!.sculta.length,w.id).toBe(5);
      for(const p of built.pickups!)
        for(const s of built.solids!)
          if(s.bottom<1&&s.top>p.y+0.9)
            expect(inside(p.x,p.z,s),`${w.id} ${p.id} buried`)
              .toBe(false);
    }
  },120000);
});

describe('linear interactables + dressing (headless build)',()=>{
  it('ch1: all kinds, switch drops hanging, pads, pickups, dressing',()=>{
    const level=linearLevelByChapter(1)!;
    const built=buildLinearMap(worldById('clock'),level);
    const kinds=new Set(built.destructibles!.map(d=>d.kind));
    expect(kinds).toEqual(new Set(
      ['pillar','barrel','crystal','cover','hanging','switch']));
    // hanging crate hangs over the flank lane with a solid overhead
    const hanging=built.destructibles!.find(d=>d.kind==='hanging')!;
    expect(hanging.y).toBeGreaterThan(2.5);
    expect(built.solids!.some(s=>s.id===hanging.id)).toBe(true);
    const sw=built.destructibles!.find(d=>d.linkedId===hanging.id)!;
    const res=built.damageDestructible!(sw.id,999)!;
    expect(res.result).toBe('fallen');
    expect(res.chained.map(c=>c.id)).toContain(hanging.id);
    expect(built.solids!.some(s=>s.id===hanging.id)).toBe(false);
    // barrel pair chains in section 0
    const barrels=built.destructibles!.filter(d=>d.kind==='barrel');
    // section-0 chain pair + 0.17 secret-ledge guard + finale-ledge barrel
    expect(barrels.length).toBe(4);
    const res2=built.damageDestructible!(barrels[0]!.id,999)!;
    expect(res2.chained.map(c=>c.id)).toContain(barrels[1]!.id);
    // cover removal: solid gone, no AoE
    const cover=built.destructibles!.find(d=>d.kind==='cover')!;
    expect(cover.fallDamage).toBe(0);
    built.damageDestructible!(cover.id,999);
    expect(built.solids!.some(s=>s.id===cover.id)).toBe(false);
    // pickups: generic 10 (2/non-monument section + 0.17 caches)
    // + Ch.1 authored district (0.24.13): 23 checkpoint-shrine
    // pickups + authored caches = 37, + 0.24.16 flank-midpoint
    // pickups (one per geometry flank). Placement is canon.
    expect(built.pickups!.length)
      .toBe(37+geometryForChapter(1).flanks.length);
    expect(built.pickups!.filter(pk=>pk.id.startsWith('ch1-shrine-')))
      .toHaveLength(23);
    // 2 generic flank pads + 3 authored NW-secret bounce mushrooms
    expect(built.bouncePads!.length).toBe(5);
    expect(built.volumes!.filter(v=>v.id.includes('bounce')).length)
      .toBe(5);
    expect(built.dressing!.scatter).toBeGreaterThan(250);
    expect(built.dressing!.skyline).toBe(48);
    // 4 non-monument sections in Ch.1 (incl. Crooked Gearworks)
    expect(built.dressing!.sculta).toEqual(
      ['barricade','dream-crate','lantern','barricade']);
    // fall animations advance without throwing (hanging drop + blast)
    for(let i=0;i<40;i++)built.update(0.016,1+i*0.016);
  },60000);
  it('every chapter gets the full interactable rotation',()=>{
    for(let ch=1;ch<=6;ch++){
      const level=linearLevelByChapter(ch)!;
      const built=buildLinearMap(worldById(level.worldId),level);
      const kinds=new Set(built.destructibles!.map(d=>d.kind));
      for(const k of ['pillar','barrel','crystal','cover','hanging',
        'switch'] as const)
        expect(kinds.has(k),`ch${ch} missing ${k}`).toBe(true);
      // base rotation + 0.24.16 one pickup per geometry flank
      // (+3 Ch.4 Tree Path edge pickups, 0.24.25)
      expect(built.pickups!.length,`ch${ch} pickups`)
        .toBe((ch===1?37:10)+geometryForChapter(ch).flanks.length
          +(ch===4?3:0));
      expect(built.bouncePads!.length,`ch${ch} pads`).toBe(ch===1?5:2);
      expect(built.dressing!.sculta.length,`ch${ch} sculta`).toBe(ch===1?4:3);
      // no interactable solid blocks the route spine at ground level
      const routeDist=(x:number,z:number)=>{
        let best=Infinity;
        for(let i=0;i<level.route.length-1;i++){
          const a=level.route[i]!,b=level.route[i+1]!;
          const dx=b.x-a.x,dz=b.z-a.z;
          const t=Math.max(0,Math.min(1,
            ((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
          best=Math.min(best,Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t)));
        }
        return best;
      };
      for(const d of built.destructibles!){
        if(d.kind==='pillar'||d.kind==='hanging')continue;
        expect(routeDist(d.x,d.z),`ch${ch} ${d.id} on route`)
          .toBeGreaterThan(2.5);
      }
      // pickups + bounce pads never buried in a ground solid
      const inside=(x:number,z:number,s:{minX:number;maxX:number;
        minZ:number;maxZ:number})=>x>s.minX&&x<s.maxX&&z>s.minZ&&z<s.maxZ;
      for(const p of built.pickups!)
        for(const s of built.solids!)
          if(s.bottom<1&&s.top>p.y+0.9&&s.bottom<p.y+1)
            expect(inside(p.x,p.z,s),`ch${ch} ${p.id} buried`)
              .toBe(false);
      for(const pad of built.bouncePads!)
        for(const s of built.solids!)
          if(s.bottom<1&&s.top>pad.y+0.9)
            expect(inside(pad.x,pad.z,s),`ch${ch} pad buried`)
              .toBe(false);
    }
  },120000);
});
