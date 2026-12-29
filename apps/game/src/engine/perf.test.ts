import {describe,it,expect,beforeAll} from 'vitest';
import * as THREE from 'three';
import {WORLDS,worldById,CAMPAIGN} from '@dreamfall/content';
import {buildWorld} from '../worlds/buildWorld';
import {buildLinearMap} from '../worlds/linear/map';
import {linearLevelByChapter} from '../worlds/linear/levels';
import {drawCensus} from '../worlds/fx';

/** Headless canvas stub: world builders draw procedural textures on
 *  document.createElement('canvas'); in Node we only need the calls to
 *  not throw — pixel content is irrelevant to draw-call counting. */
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

/** Draw-call budget (0.10 perf pass). Census = worst case: every
 *  visible mesh/line/points/sprite + one shadow draw per caster,
 *  before frustum culling. Measured 0.9.0 baselines (draws/total):
 *  arenas 439-956 / 603-1233, linear chapters 346-532 / 502-726.
 *  Budgets below lock in the batching win with headroom for content. */
describe('draw-call census (headless scene build)',()=>{
  it('arena worlds are batched under budget',()=>{
    for(const w of WORLDS){
      const built=buildWorld(w);
      const c=drawCensus(built.scene);
      console.log(`arena ${w.id}`,JSON.stringify(c),
        'batch',JSON.stringify(built.batchReport));
      expect(built.batchReport).toBeTruthy();
      expect(built.batchReport!.drawsAfter)
        .toBeLessThan(built.batchReport!.drawsBefore*0.45);
      expect(c.draws).toBeLessThanOrEqual(280);
      expect(c.total).toBeLessThanOrEqual(380);
      // hidden collider originals must still raycast (shooting contract)
      const hidden=built.colliders.filter(o=>!o.visible);
      expect(hidden.length).toBeGreaterThan(0);
      const p=new THREE.Vector3();
      hidden[0]!.getWorldPosition(p);
      const rc=new THREE.Raycaster(
        p.clone().add(new THREE.Vector3(0,30,0)),
        new THREE.Vector3(0,-1,0));
      expect(rc.intersectObjects(built.colliders,false).length)
        .toBeGreaterThan(0);
      // update() must survive batching (animated refs intact)
      expect(()=>built.update(0.016,1)).not.toThrow();
    }
  },60000);
  it('linear chapters are batched under budget (wired in map.ts)',()=>{
    for(let ch=1;ch<=6;ch++){
      const level=linearLevelByChapter(ch);
      expect(level).toBeTruthy();
      const built=buildLinearMap(worldById(CAMPAIGN[ch-1]!.arena),level!);
      const c=drawCensus(built.scene);
      console.log(`linear ch${ch} ${level!.id}`,JSON.stringify(c),
        'batch',JSON.stringify(built.batchReport));
      expect(built.batchReport).toBeTruthy();
      expect(built.batchReport!.drawsAfter)
        .toBeLessThan(built.batchReport!.drawsBefore*0.55);
      // 0.24.15 measured census (whole scene; distance culler hides
      // far groups in play): 410/242/317/373/317/330 after animated-
      // child merging + transparent batching (was 507/261/337/392/
      // 335/347). Ch.1 authored district + Ch.4 castle are the two
      // legitimately bigger scenes; budget = measured + ~5%.
      // 0.24.25: Ch.4 castle shell had already grown census to 515
      // at 0.24.24 (stale 390 budget failing pre-Tree-Path); the
      // Tree Path forest adds 44 (21 instanced draws + arch decor,
      // front-row shadows only) = 559 measured, budget 575.
      // 0.24.26 quality pass: thinned mid/back rows + interior,
      // castle scatter/lantern/landmark exclusions, near-detail
      // instanced geometry = 553 total / 404k tris (was 559/338k;
      // tris +19% spent on near canopy/trunk/stem smoothness,
      // draws down). Budget unchanged.
      expect(c.total).toBeLessThanOrEqual(
        ch===1?430:ch===4?575:365);
      expect(()=>built.update(0.016,1)).not.toThrow();
    }
  },60000);
});
