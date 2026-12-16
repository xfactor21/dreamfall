import {describe,it,expect} from 'vitest';
import {platformsFor,WORLDS} from '@dreamfall/content';
import {
  platformPoseAt,platformCarryDelta,standingOnPlatform,volumeEffects,
  volumeActiveAt,findPath,nearestNode,validateWaypointGraph,
  arenaContract,ARENA_WORLD_IDS,VOID_LAKE,bossPhaseAt,bossPhasesCrossed,
  CH3_SPIRAL_STEPS,CH3_CANOPY_ROUTE,CH3_GEYSERS,CH5_MONUMENT_PLATFORMS,
  CH6_CLIMB_ROUTE,CH6_GRAVITY_COLUMNS,
  type MovingPlatformDef,type Volume} from './monument';

const lift:MovingPlatformDef={id:'lift',kind:'lift',
  from:{x:0,y:0,z:0},to:{x:0,y:8,z:0},w:3,d:3,thickness:0.35,
  periodSec:16,dwellFrac:0.3};

describe('moving platforms (0.9 Phase 1)',()=>{
  it('lift dwells at both ends and reaches full height mid-cycle',()=>{
    expect(platformPoseAt(lift,0).y).toBeCloseTo(0,5);
    expect(platformPoseAt(lift,1).y).toBeCloseTo(0,5); // still dwelling
    expect(platformPoseAt(lift,8).y).toBeCloseTo(8,5); // top, half cycle
    expect(platformPoseAt(lift,9).y).toBeCloseTo(8,5); // dwelling at top
    expect(platformPoseAt(lift,16).y).toBeCloseTo(0,5);
    // monotonic rise during travel
    const ys=[2,3,4,5,6].map(t=>platformPoseAt(lift,t).y);
    for(let i=1;i<ys.length;i++)expect(ys[i]!).toBeGreaterThan(ys[i-1]!);
  });
  it('carry delta transports a standing rider the full lift travel',()=>{
    const d=platformCarryDelta(lift,0,8);
    expect(d.y).toBeCloseTo(8,5);
    expect(standingOnPlatform(lift,platformPoseAt(lift,4),0.5,0.5,
      platformPoseAt(lift,4).y)).toBe(true);
    expect(standingOnPlatform(lift,platformPoseAt(lift,4),9,9,4)).toBe(false);
  });
  it('pendulum swings end to end with an arc lift',()=>{
    const pend:MovingPlatformDef={id:'p',kind:'pendulum',
      from:{x:0,y:4.2,z:-5},to:{x:0,y:4.2,z:-13},w:3.4,d:3,
      thickness:0.3,periodSec:6};
    expect(platformPoseAt(pend,0).z).toBeCloseTo(-5,5);
    expect(platformPoseAt(pend,3).z).toBeCloseTo(-13,5);
    expect(platformPoseAt(pend,1.5).y).toBeGreaterThan(4.2); // arc
    expect(platformPoseAt(pend,1.5).z).toBeCloseTo(-9,5);
  });
  it('derez platforms warn then vanish on the beat cycle',()=>{
    const dz:MovingPlatformDef={id:'d',kind:'derez',
      from:{x:0,y:3,z:0},to:{x:0,y:3,z:0},w:3,d:3,thickness:0.3,
      periodSec:4};
    expect(platformPoseAt(dz,0).active).toBe(true);
    expect(platformPoseAt(dz,2.6).warning).toBe(true);
    expect(platformPoseAt(dz,2.6).active).toBe(false);
    expect(platformPoseAt(dz,3.4).active).toBe(false);
    expect(platformPoseAt(dz,4).active).toBe(true);
    // no carry while vanished — the lake catches you instead
    expect(platformCarryDelta(dz,3.4,3.6)).toEqual({x:0,y:0,z:0});
  });
});

describe('hazard / water volumes',()=>{
  const lake:Volume={id:'lake',kind:'water',minX:-11,maxX:11,
    minZ:-9,maxZ:13,bottom:-0.85,top:0.32,surfaceY:0.32,
    drainDps:4.5,slowMul:0.58,covert:true};
  it('wading is slow + covert; submerged drains integrity',()=>{
    const wade=volumeEffects([lake],{x:0,y:-0.85,z:2},0.77,0);
    expect(wade.inWater).toBe(true);
    expect(wade.submerged).toBe(false);
    expect(wade.covert).toBe(true);
    expect(wade.drainDps).toBe(0);
    expect(wade.slowMul).toBeLessThan(1);
    const under=volumeEffects([lake],{x:0,y:-0.85,z:2},0.07,0);
    expect(under.submerged).toBe(true);
    expect(under.drainDps).toBe(4.5);
    expect(under.covert).toBe(true);
    const dry=volumeEffects([lake],{x:30,y:0,z:2},1.62,0);
    expect(dry.activeIds).toEqual([]);
    expect(dry.slowMul).toBe(1);
  });
  it('timed gear-lane hazards sweep on their cycle with knockback',()=>{
    const lane:Volume={id:'gear',kind:'hazard',minX:-7,maxX:7,
      minZ:10,maxZ:14,bottom:0,top:2.6,dps:9,knockback:{x:0,z:7},
      periodSec:4,activeFrac:0.34};
    expect(volumeActiveAt(lane,0)).toBe(true);
    expect(volumeActiveAt(lane,2)).toBe(false);
    const hit=volumeEffects([lane],{x:0,y:0.8,z:12},2.4,0);
    expect(hit.dps).toBe(9);
    expect(hit.knockback.z).toBe(7);
    expect(volumeEffects([lane],{x:0,y:0.8,z:12},2.4,2).dps).toBe(0);
  });
  it('lift volumes grant upward velocity (spore geyser / updraft)',()=>{
    const geyser:Volume={id:'g',kind:'lift',minX:5,maxX:9,minZ:-26,
      maxZ:-22,bottom:0,top:5.4,liftVel:10.5};
    expect(volumeEffects([geyser],{x:7,y:0,z:-24},1.6,0).liftVel)
      .toBe(10.5);
  });
});

describe('arena contracts — all six worlds',()=>{
  it('every world has platforms, a connected graph, volumes, high ground',()=>{
    expect(ARENA_WORLD_IDS.sort()).toEqual(
      WORLDS.map(w=>w.id).sort());
    for(const id of ARENA_WORLD_IDS){
      const c=arenaContract(id)!;
      expect(platformsFor(id).length,id).toBeGreaterThan(4);
      expect(validateWaypointGraph(c.waypoints),id).toEqual([]);
      expect(c.volumes.length,id).toBeGreaterThan(0);
      expect(c.highGround.y,id).toBeGreaterThan(5);
    }
  });
  it('waypoint heights sit on real platform tops (no drift)',()=>{
    for(const id of ARENA_WORLD_IDS){
      const c=arenaContract(id)!;
      const plats=platformsFor(id);
      for(const n of c.waypoints.nodes){
        if(n.y<=0.01)continue; // arena floor / basins
        const onStatic=plats.some(p=>
          Math.abs(n.x-p.x)<=p.w/2+0.6&&Math.abs(n.z-p.z)<=p.d/2+0.6
          &&Math.abs(p.top-n.y)<0.05);
        const onMoving=c.movingPlatforms.some(m=>
          n.y>=Math.min(m.from.y,m.to.y)-0.05
          &&n.y<=Math.max(m.from.y,m.to.y)+0.05
          &&Math.hypot(m.from.x-n.x,m.from.z-n.z)<7);
        const onPlaza=id==='clock'&&Math.abs(n.y-0.8)<0.05;
        expect(onStatic||onMoving||onPlaza,
          `${id}/${n.id} y=${n.y}`).toBe(true);
      }
    }
  });
  it('clock: bots path rim → door → gear hall → lift → bell chamber',()=>{
    const g=arenaContract('clock')!.waypoints;
    const path=findPath(g,'rim2','bell');
    expect(path).toContain('door-s');
    expect(path).toContain('lift-base');
    expect(path.at(-1)).toBe('bell');
    const bridge=findPath(g,'rim2','bridge-n');
    expect(bridge.length).toBeGreaterThan(2);
  });
  it('void: bots path shore → lake → waterfall platforms → high ledge',()=>{
    const c=arenaContract('void')!;
    const path=findPath(c.waypoints,'shore-s','fall-ledge');
    expect(path).toContain('lake-c');
    expect(path).toContain('fall-2');
    expect(path.at(-1)).toBe('fall-ledge');
    expect(c.zoneAnchor).toEqual({x:0,z:-4}); // lake north edge endgame
    expect(VOID_LAKE.surfaceY).toBeGreaterThan(VOID_LAKE.floorY);
    expect(c.movingPlatforms.every(m=>m.kind==='derez')).toBe(true);
  });
  it('nearestNode finds the lift from inside the gear hall',()=>{
    const g=arenaContract('clock')!.waypoints;
    expect(nearestNode(g,{x:0.4,z:0.4,y:0.8})?.id).toBe('lift-base');
  });
});

describe('monument traversal is completable (no soft-locks)',()=>{
  // MOVE.jumpVel 8.6, gravity 23 → apex 1.61m; walk 6.2 m/s air control.
  const JUMP_APEX=8.6*8.6/(2*23);
  const hopOk=(a:{x:number;y:number;z:number},
      b:{x:number;y:number;z:number})=>{
    const dy=b.y-a.y;
    const gap=Math.hypot(b.x-a.x,b.z-a.z)-3.2; // platform half-widths
    return dy<=JUMP_APEX-0.15&&gap<=4.2;
  };
  it('Ch2 waterfall climb: every hop jumpable, lake catches falls',async()=>{
    const {CH2_CLIMB_ROUTE,CH1_MONUMENT_PLATFORMS}=await import('./monument');
    for(let i=1;i<CH2_CLIMB_ROUTE.length;i++)
      expect(hopOk(CH2_CLIMB_ROUTE[i-1]!,CH2_CLIMB_ROUTE[i]!),
        `hop ${i}`).toBe(true);
    // clocktower lifts span the full interior height in two rides
    const lifts=CH1_MONUMENT_PLATFORMS.filter(m=>m.kind==='lift');
    expect(lifts).toHaveLength(2);
    expect(lifts[0]!.to.y).toBe(4.2);
    expect(lifts[1]!.from.y).toBe(4.2);
    expect(lifts[1]!.to.y).toBe(8.4);
  });
  it('Void arena waterfall: every hop jumpable to the high ledge',async()=>{
    const {VOID_ARENA_CLIMB_ROUTE}=await import('./monument');
    for(let i=1;i<VOID_ARENA_CLIMB_ROUTE.length;i++)
      expect(hopOk(VOID_ARENA_CLIMB_ROUTE[i-1]!,
        VOID_ARENA_CLIMB_ROUTE[i]!),`hop ${i}`).toBe(true);
  });
});


describe('gravity pulses + boss phases (0.9)',()=>{
  it('gravity column lifts while active, reports idle while off',()=>{
    const col=CH6_GRAVITY_COLUMNS[0]!;
    const pos={x:0,y:3,z:8};
    const on=volumeEffects([col],pos,4.6,0);
    expect(on.gravityAccel).toBe(36);
    expect(on.gravityIdle).toBe(false);
    expect(on.activeIds).toContain('door-gravity-1');
    const off=volumeEffects([col],pos,4.6,6);
    expect(off.gravityAccel).toBe(0);
    expect(off.gravityIdle).toBe(true);
    const outside=volumeEffects([col],{x:20,y:3,z:8},4.6,0);
    expect(outside.gravityAccel).toBe(0);
    expect(outside.gravityIdle).toBe(false);
  });
  it('boss phases cross at 66% and 33% exactly once per threshold',()=>{
    expect(bossPhaseAt(1)).toBe(1);
    expect(bossPhaseAt(0.67)).toBe(1);
    expect(bossPhaseAt(0.66)).toBe(2);
    expect(bossPhaseAt(0.34)).toBe(2);
    expect(bossPhaseAt(0.33)).toBe(3);
    expect(bossPhaseAt(0)).toBe(3);
    expect(bossPhasesCrossed(1,0.7)).toEqual([]);
    expect(bossPhasesCrossed(0.7,0.6)).toEqual([2]);
    expect(bossPhasesCrossed(0.6,0.5)).toEqual([]);
    expect(bossPhasesCrossed(0.5,0.2)).toEqual([3]);
    expect(bossPhasesCrossed(1,0.1)).toEqual([2,3]);
  });
});

describe('arena monument contracts Ch3–Ch6 (0.9)',()=>{
  it('burrow: bots path rim → tunnels → geyser → branch ring → cap',()=>{
    const c=arenaContract('burrow')!;
    const path=findPath(c.waypoints,'rim2','mother-cap');
    expect(path.at(-1)).toBe('mother-cap');
    expect(c.zoneAnchor).toEqual({x:0,z:-24});
    expect(c.movingPlatforms).toHaveLength(2);
    expect(c.volumes.some(v=>v.id==='arena-spore-geyser'
      &&v.liftVel===15)).toBe(true);
    const branch=findPath(c.waypoints,'branch-e','branch-w');
    expect(branch).toContain('branch-s');
  });
  it('wonderland: moat/secret door → hall → ramparts → turret',()=>{
    const c=arenaContract('wonderland')!;
    const secret=findPath(c.waypoints,'rim4','hall');
    expect(secret).toContain('secret-door');
    const turret=findPath(c.waypoints,'hall','turret-ne');
    expect(turret.at(-1)).toBe('turret-ne');
    expect(c.highGround.y).toBe(7.6);
    expect(c.volumes.filter(v=>v.kind==='water')).toHaveLength(4);
  });
  it('weave: curtain gap, shuttle, thread bridges, spool high ground',()=>{
    const c=arenaContract('weave')!;
    const path=findPath(c.waypoints,'rim6','warp-top');
    expect(path).toContain('curtain-gap');
    expect(path.at(-1)).toBe('warp-top');
    const shuttle=findPath(c.waypoints,'shuttle-e','spool-e');
    expect(shuttle).toContain('bridge-e');
    expect(c.volumes.some(v=>v.id==='arena-warp-curtain-w')).toBe(true);
    expect(c.movingPlatforms[0]!.kind).toBe('shuttle');
  });
  it('monolith: shard spiral + gravity column to summit',()=>{
    const c=arenaContract('monolith')!;
    const path=findPath(c.waypoints,'rim1','summit');
    expect(path).toContain('shard-1');
    expect(path.at(-1)).toBe('summit');
    expect(c.volumes.some(v=>v.kind==='gravity'
      &&v.gravityAccel===36)).toBe(true);
    expect(c.highGround).toEqual({x:0,y:10.4,z:-30});
  });
});

describe('campaign monument routes Ch3/Ch5/Ch6 (0.9)',()=>{
  it('Ch3 spiral steps ascend 0.8m; canopy route stays at deck height',()=>{
    expect(CH3_SPIRAL_STEPS).toHaveLength(10);
    for(let i=1;i<CH3_SPIRAL_STEPS.length;i++)
      expect(CH3_SPIRAL_STEPS[i]![1]-CH3_SPIRAL_STEPS[i-1]![1])
        .toBeCloseTo(0.8,5);
    expect(CH3_SPIRAL_STEPS.at(-1)![1]).toBe(8);
    expect(CH3_CANOPY_ROUTE.every(p=>p.y===8)).toBe(true);
    expect(CH3_CANOPY_ROUTE.at(-1)).toEqual({x:0,y:8,z:-18});
    expect(CH3_GEYSERS.every(v=>v.liftVel===15)).toBe(true);
  });
  it('Ch5 shuttle rides dock to heart deck through the curtain gap',()=>{
    const shuttle=CH5_MONUMENT_PLATFORMS[0]!;
    expect(shuttle.from).toEqual({x:0,y:5,z:1});
    expect(shuttle.to).toEqual({x:0,y:5,z:-16});
    expect(platformPoseAt(shuttle,0).z).toBeCloseTo(1,5);
    expect(platformPoseAt(shuttle,8).z).toBeCloseTo(-16,5);
  });
  it('Ch6 climb ascends to summit; gravity columns cover tall gaps',()=>{
    expect(CH6_CLIMB_ROUTE.at(-1)).toEqual({x:0,y:10.4,z:-13});
    for(let i=1;i<CH6_CLIMB_ROUTE.length;i++)
      expect(CH6_CLIMB_ROUTE[i]!.y).toBeGreaterThan(CH6_CLIMB_ROUTE[i-1]!.y);
    expect(CH6_GRAVITY_COLUMNS).toHaveLength(2);
    expect(CH6_GRAVITY_COLUMNS.every(v=>v.kind==='gravity'
      &&v.gravityAccel===36)).toBe(true);
  });
});
