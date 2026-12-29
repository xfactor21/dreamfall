import {describe,it,expect,beforeAll} from 'vitest';
import {worldById} from '@dreamfall/content';
import {treePathPlan,treePathPushback,interiorForest,maxFrontGap,
  TREE_PATH} from './boundary';
import {geometryForChapter,distToPolyline} from './geometry';
import {LINEAR_LEVELS} from './levels';
import {buildLinearMap,WONDERLAND_ARENA_FLOOR_TOP} from './map';
import {terrainHeight} from '../physics';
import * as THREE from 'three';
import {circleBlocked} from '../physics';
import {gateZBetween} from './topology';

/** 0.24.25 Wonderland Tree Path: perimeter coverage with no gaps,
 *  clamp demoted to a 6 m failsafe, soft pushback band, interior
 *  forest clearance, and slab regression for the other chapters. */
const B=geometryForChapter(4).bounds;
const plan=treePathPlan(B);

describe('Tree Path perimeter plan',()=>{
  it('3 staggered rows, thinned back rows, all five kinds present',()=>{
    // 0.24.26: front 165 unchanged (collider wall), mid 126→~104,
    // back 106→86 (Chris: crowded). Total 397→~355.
    const rows=[0,1,2].map(r=>plan.props.filter(p=>p.row===r).length);
    expect(rows[0]).toBeGreaterThan(140);
    expect(rows[1]).toBeGreaterThan(95);
    expect(rows[1]).toBeLessThan(115);
    expect(rows[2]).toBeGreaterThan(75);
    expect(rows[2]).toBeLessThan(95);
    expect(plan.props.length).toBeGreaterThan(330);
    expect(plan.props.length).toBeLessThan(380); // tablet budget
    for(const kind of['tree','hedge','mushroom','rose','ruin'] as const)
      expect(plan.props.some(p=>p.kind===kind),kind).toBe(true);
    // Rows are staggered: no mid/back prop sits on a front prop.
    for(const p of plan.props.filter(p=>p.row>0))
      expect(plan.front.some(f=>
        Math.hypot(f.x-p.x,f.z-p.z)<1.2)).toBe(false);
  });

  it('front colliders overlap: no gap a capsule can slip through',()=>{
    expect(maxFrontGap(plan)).toBeLessThan(TREE_PATH.colliderSize);
    // Sample the whole edge line every 0.25 m: a player capsule
    // (r 0.42) on the line is blocked at ground AND at bounce
    // apex height (~11 m), on every side including corners.
    const sides:[number,number,number,number][]=[
      [B.minX,B.maxZ,B.maxX,B.maxZ],[B.maxX,B.maxZ,B.maxX,B.minZ],
      [B.maxX,B.minZ,B.minX,B.minZ],[B.minX,B.minZ,B.minX,B.maxZ]];
    for(const [ax,az,bx,bz] of sides){
      const len=Math.hypot(bx-ax,bz-az);
      for(let d=0;d<=len;d+=0.25){
        const x=ax+(bx-ax)*d/len,z=az+(bz-az)*d/len;
        expect(circleBlocked({x,z},0.42,0,plan.colliders),
          `gap at (${x.toFixed(1)},${z.toFixed(1)})`).toBe(true);
        expect(circleBlocked({x,z},0.42,11,plan.colliders),
          `bounce gap at (${x.toFixed(1)},${z.toFixed(1)})`).toBe(true);
      }
    }
    // Collider height matches the 16 m divider standard.
    for(const c of plan.colliders){
      expect(c.top).toBe(16);
      expect(c.maxX-c.minX).toBeCloseTo(TREE_PATH.colliderSize,5);
    }
  });

  it('castle-garden graduation: ruins/hedges at the north end',()=>{
    const north=plan.front.filter(p=>p.z<B.minZ+2);
    expect(north.length).toBeGreaterThan(15);
    expect(north.every(p=>p.castleZone)).toBe(true);
    expect(north.some(p=>p.kind==='ruin')).toBe(true);
    expect(north.some(p=>p.kind==='hedge')).toBe(true);
    expect(north.some(p=>p.kind==='rose')).toBe(false);
    // Front hedges carry card suits (topiary read).
    const hedges=plan.front.filter(p=>p.kind==='hedge');
    expect(hedges.some(p=>p.suit==='heart')).toBe(true);
    expect(hedges.some(p=>p.suit==='spade')).toBe(true);
  });

  it('clamp failsafe sits ~6 m outside the edge line',()=>{
    expect(plan.clamp).toEqual({minX:B.minX-6,maxX:B.maxX+6,
      minZ:B.minZ-6,maxZ:B.maxZ+6});
    // Front colliders are well inside the clamp: normal play hits
    // visible forest long before the invisible failsafe.
    for(const c of plan.colliders){
      expect(c.minX).toBeGreaterThan(plan.clamp.minX);
      expect(c.maxX).toBeLessThan(plan.clamp.maxX);
      expect(c.minZ).toBeGreaterThan(plan.clamp.minZ);
      expect(c.maxZ).toBeLessThan(plan.clamp.maxZ);
    }
  });

  it('soft pushback: zero outside band, inward, firmer at edge',()=>{
    const centre=treePathPushback(B,0,0);
    expect(centre).toEqual({ax:0,az:0,intensity:0});
    // Just inside the 2.5 m band on the west edge: gentle.
    const gentle=treePathPushback(B,B.minX+2.4,0);
    expect(gentle.ax).toBeGreaterThan(0);
    expect(gentle.intensity).toBeLessThan(0.05);
    // At the edge line: full strength eastward.
    const firm=treePathPushback(B,B.minX,0);
    expect(firm.intensity).toBe(1);
    expect(firm.ax).toBe(TREE_PATH.pushbackAccel);
    // East/south edges push the other way; corners sum.
    expect(treePathPushback(B,B.maxX,0).ax).toBeLessThan(0);
    expect(treePathPushback(B,0,B.maxZ).az).toBeLessThan(0);
    const corner=treePathPushback(B,B.minX,B.maxZ);
    expect(corner.ax).toBeGreaterThan(0);
    expect(corner.az).toBeLessThan(0);
    // Boss arena: north edge inside the castle never shoves.
    expect(treePathPushback(B,0,-72).intensity).toBe(0);
    expect(treePathPushback(B,0,-70.5).az).toBe(0);
    // North edge outside the castle still guides.
    expect(treePathPushback(B,-24,-73.5).az).toBeGreaterThan(0);
  });

  it('interior forest clears route, anchors, gates and castle',()=>{
    const geo=geometryForChapter(4);
    const level=LINEAR_LEVELS[3]!;
    const anchors:{x:number;z:number}[]=[level.start.spawn,level.finish];
    for(const s of level.sections){
      anchors.push(s.checkpoint,s.waypoint);
      for(const pl of s.placements)anchors.push(pl);
    }
    const trees=interiorForest({route:geo.route,
      flanks:geo.flanks.map(f=>f.points),
      bridges:geo.bridges.map(br=>br.points),walls:geo.walls,
      anchors,gateZs:[36,6,-20],bounds:B});
    expect(trees.length).toBeGreaterThanOrEqual(20); // 0.24.26 thinned
    expect(trees.length).toBeLessThanOrEqual(26);
    for(const t of trees){
      expect(distToPolyline(t.x,t.z,geo.route)).toBeGreaterThanOrEqual(7.5);
      expect(anchors.every(a=>Math.hypot(t.x-a.x,t.z-a.z)>=6)).toBe(true);
      // focal arches breathe
      expect(Math.hypot(t.x-4.5,t.z-25)).toBeGreaterThanOrEqual(11);
      expect(Math.hypot(t.x,t.z+18.5)).toBeGreaterThanOrEqual(10);
      expect([36,6,-20].every(gz=>Math.abs(t.z-gz)>=3)).toBe(true);
      expect(t.z<-36&&t.x>-17&&t.x<17).toBe(false);
    }
  });
});

function stubCanvas(){
  const gradient={addColorStop(){}};
  const ctx=new Proxy({} as Record<string,unknown>,{
    get:(t,p)=>{ if(p in t)return t[p as string];
      if(p==='createLinearGradient'||p==='createRadialGradient')
        return ()=>gradient;
      if(p==='getImageData')return (_x:number,_y:number,w:number,h:number)=>
        ({data:new Uint8ClampedArray(Math.max(4,w*h*4)),width:w,height:h});
      if(p==='createImageData')return (w:number,h:number)=>
        ({data:new Uint8ClampedArray(Math.max(4,w*h*4)),width:w,height:h});
      if(p==='measureText')return ()=>({width:10});
      return ()=>undefined; },
    set:(t,p,v)=>{t[p as string]=v;return true}});
  const make=()=>({width:0,height:0,getContext:()=>ctx,style:{}});
  (globalThis as {document?:unknown}).document={
    createElement:(tag:string)=>tag==='canvas'?make():{}};
}
beforeAll(stubCanvas);

describe('Tree Path built map (Ch.4) vs slab chapters',()=>{
  it('Ch.4: forest boundary, 6 m clamp, no slab perimeter',()=>{
    const level=LINEAR_LEVELS[3]!;
    const built=buildLinearMap(worldById(level.worldId),level);
    expect(built.boundary).toBeDefined();
    expect(built.boundary!.stats.props).toBe(plan.props.length);
    expect(built.boundary!.stats.colliders).toBe(plan.colliders.length);
    expect(built.boundary!.stats.interiorTrees).toBeGreaterThanOrEqual(18); // 0.24.26: 31→21
    expect(built.boundary!.stats.interiorTrees).toBeLessThanOrEqual(26);
    expect(built.bounds).toMatchObject({minX:B.minX-6,maxX:B.maxX+6,
      zMin:B.minZ-6,zMax:B.maxZ+6});
    const solids=built.solids!;
    // No slab segments (1.4 x 8.2 x ~16) and no v4 west barrier.
    expect(solids.some(s=>Math.abs((s.maxX-s.minX)-1.4)<0.01
      &&Math.abs((s.maxZ-s.minZ)-8.2)<0.01&&s.top>15)).toBe(false);
    expect(solids.some(s=>(s.maxZ-s.minZ)>100
      &&s.minX<-33)).toBe(false);
    // Front colliders are in the built solids.
    for(const c of plan.colliders.slice(0,8))
      expect(solids).toContainEqual(expect.objectContaining(
        {minX:c.minX,maxX:c.maxX,minZ:c.minZ,maxZ:c.maxZ,top:16}));
    // Hall of Doors + castle interior walls stay: divider walls,
    // castle side walls and hall front wall solids still exist.
    expect(solids.some(s=>Math.abs(s.minZ-35.35)<0.2&&s.top>=16))
      .toBe(true); // hall divider z36
    expect(solids.some(s=>Math.abs((s.maxZ-s.minZ)-34)<0.1
      &&s.top>=12)).toBe(true); // castle side wall
    expect(solids.some(s=>Math.abs(s.minZ+58.6)<0.2&&s.top>=8))
      .toBe(true); // great-hall front wall
    // Pushback + glow hooks work through the built world.
    expect(built.boundary!.pushbackAt(B.minX,0).intensity).toBe(1);
    expect(()=>built.boundary!.setGlow(0.8)).not.toThrow();
    expect(()=>built.update(0.016,1)).not.toThrow();
    // Every placement keeps clear of the forest colliders.
    for(const s of level.sections)for(const pl of s.placements){
      expect(circleBlocked(pl,0.42,pl.y??0,plan.colliders),
        `${pl.typeId} (${pl.x},${pl.z}) in forest`).toBe(false);
    }
    void gateZBetween;
  },90000);

  it('0.24.26: arena props sit ON the floor, checker tiles clear terrain',()=>{
    const level=LINEAR_LEVELS[3]!;
    const built=buildLinearMap(worldById(level.worldId),level);
    built.scene.updateMatrixWorld(true);
    const byName=(name:string)=>{
      const out:THREE.Object3D[]=[];
      built.scene.traverse(o=>{if(o.name===name)out.push(o)});
      return out;
    };
    const minY=(o:THREE.Object3D)=>
      new THREE.Box3().setFromObject(o).min.y;
    // Floor inlay top is the contract surface.
    const floor=byName('ch4-arena-floor');
    expect(floor.length).toBe(1);
    expect(new THREE.Box3().setFromObject(floor[0]!).max.y)
      .toBeCloseTo(WONDERLAND_ARENA_FLOOR_TOP,2);
    // Every named arena prop bases at/above floor top - epsilon
    // (hoops/covers were buried 0.15 m under the old pink slab;
    // rotation.z on covers dips a corner ~0.05, hence 0.06 eps).
    for(const name of['ch4-arena-card-cover','ch4-arena-hoop',
        'ch4-arena-throne-seat','ch4-arena-giant-card',
        'ch4-arena-dais-step']){
      const objs=byName(name);
      expect(objs.length,name).toBeGreaterThan(0);
      for(const o of objs)
        expect(minY(o),name).toBeGreaterThanOrEqual(
          WONDERLAND_ARENA_FLOOR_TOP-0.06);
    }
    // Checker path tiles: bottom above terrain (no z-fight, no
    // slope burial), top within a step of it.
    const tiles=byName('treepath-checker-path')
      .filter(o=>(o as THREE.InstancedMesh).isInstancedMesh) as
      THREE.InstancedMesh[];
    expect(tiles.length).toBeGreaterThan(0);
    const m4=new THREE.Matrix4(),pos=new THREE.Vector3(),
      quat=new THREE.Quaternion(),scl=new THREE.Vector3();
    let checked=0;
    for(const inst of tiles)for(let i=0;i<inst.count;i++){
      inst.getMatrixAt(i,m4);m4.decompose(pos,quat,scl);
      const ground=terrainHeight('wonderland',pos.x,pos.z);
      expect(pos.y-scl.y/2).toBeGreaterThan(ground+0.005);
      // route-height tiles (deck approaches, cy<=1.2) may sit
      // above local terrain; never a floating slab though.
      expect(pos.y+scl.y/2).toBeLessThan(ground+0.5);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
    // No generic landmark pole / signpost stands in the arena.
    const poles:string[]=[];
    built.scene.traverse(o=>{
      if(o.name.startsWith('geometry-landmark-')
          ||o.name.startsWith('schematic-landmark-')){
        const p=new THREE.Vector3();o.getWorldPosition(p);
        if(p.z<-38&&Math.abs(p.x)<16.5)poles.push(o.name);
      }});
    expect(poles).toEqual([]);
  },90000);

  it('Ch.3 (and by construction others): slab + tight clamp stay',()=>{
    const level=LINEAR_LEVELS[2]!;
    const built=buildLinearMap(worldById(level.worldId),level);
    expect(built.boundary).toBeUndefined();
    const b=level.bounds!;
    expect(built.bounds).toMatchObject({minX:b.minX-0.4,
      maxX:b.maxX+0.4,zMin:b.minZ,zMax:b.maxZ});
    // Slab segments still built on both sides.
    expect(built.solids!.some(s=>Math.abs((s.maxX-s.minX)-1.4)<0.01
      &&Math.abs((s.maxZ-s.minZ)-8.2)<0.01&&s.top>15)).toBe(true);
  },90000);
});
