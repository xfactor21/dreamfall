import {describe,it,expect} from 'vitest';
import {solid,resolveCircle,moveCircle,circleBlocked,groundHeightAt,
  segmentBlocked,coverNear,
  terrainHeight,inRiver,RIVER_Z,makeDestructible,damageDestructible,
  fallDamageAt} from './physics';

describe('physics core (A4: nobody walks through walls)',()=>{
  const wall=solid(0,0,10,1,0,5,'wall');
  it('resolveCircle pushes player/bot out of a wall, slide preserved',()=>{
    const pos={x:1,z:0.2};
    expect(resolveCircle(pos,0.42,0,[wall])).toBe(true);
    expect(Math.abs(pos.z)).toBeGreaterThanOrEqual(0.5+0.42-0.001);
    expect(pos.x).toBe(1); // tangential position untouched = sliding
  });
  it('centre-inside exits by the shallowest face',()=>{
    const pos={x:0,z:0};
    resolveCircle(pos,0.42,0,[wall]);
    expect(Math.abs(pos.z)).toBeCloseTo(0.92,2);
  });
  it('stairs/cover tops are steppable, overhead decks do not block',()=>{
    const step=solid(0,0,4,1.4,0,0.5,'platform');
    const pos={x:0,z:0};
    expect(resolveCircle(pos,0.42,0,[step])).toBe(false);
    const deck=solid(0,0,17,13,2.05,2.6,'platform');
    expect(resolveCircle({x:0,z:0},0.42,0,[deck])).toBe(false); // under deck
    expect(resolveCircle({x:8,z:0},0.42,2.6,[deck])).toBe(false); // on deck
  });
  it('moveCircle: lag-frame delta cannot tunnel a thin gate/wall',()=>{
    const gate=solid(0,0,7.2,0.5,0,5.2,'gate');
    const pos={x:0,z:1.2};
    // 1 m in one frame (dt 0.1 at retreat speed): endpoint resolve
    // used to land the centre inside/past the gate and pop out north
    expect(moveCircle(pos,0,-1,0.45,0,[gate])).toBe(true);
    expect(pos.z).toBeGreaterThan(0.25+0.45-0.001); // stayed south
    const pos2={x:0,z:0.8};
    moveCircle(pos2,0,-2.4,0.45,0,[gate]); // huge delta, still blocked
    expect(pos2.z).toBeGreaterThan(0.7-0.001);
    // sliding along the wall is preserved under substeps
    const pos3={x:-2,z:0.75};
    moveCircle(pos3,3,-0.5,0.45,0,[gate]);
    expect(pos3.x).toBeGreaterThan(0.9);
    expect(pos3.z).toBeGreaterThanOrEqual(0.7-0.001);
  });
  it('circleBlocked: spawn validation predicate',()=>{
    expect(circleBlocked({x:0,z:0},0.45,0,[wall])).toBe(true);
    expect(circleBlocked({x:0,z:2},0.45,0,[wall])).toBe(false);
    // flyer at hover height still blocked by a tall wall, not by cover
    const cover=solid(0,0,5,1.1,0,1.1,'cover');
    expect(circleBlocked({x:0,z:0},0.45,0.55,[wall])).toBe(true);
    expect(circleBlocked({x:0,z:0},0.45,0.55,[cover])).toBe(false);
  });
  it('groundHeightAt: terrain, stairs and decks',()=>{
    const stairs=[0.37,0.74,1.11,1.48].map((top,i)=>
      solid(0,10-i*1.4,4.6,1.4,0,top,'platform'));
    const flat=()=>0;
    expect(groundHeightAt(0,10,0,stairs,flat)).toBeCloseTo(0.37);
    expect(groundHeightAt(0,8.6,0.37,stairs,flat)).toBeCloseTo(0.74);
    expect(groundHeightAt(0,5.8,0,stairs,flat)).toBe(0); // too high to step
    expect(groundHeightAt(0,5.8,3,stairs,flat)).toBeCloseTo(1.48); // falling lands
  });
  it('segmentBlocked: walls and cover block sight, floor does not',()=>{
    const cover=solid(0,0,4,1.1,0,1.5,'cover');
    expect(segmentBlocked({x:0,y:1.4,z:6},{x:0,y:1.4,z:-6},[cover])).toBe(true);
    expect(segmentBlocked({x:6,y:1.4,z:6},{x:6,y:1.4,z:-6},[cover])).toBe(false);
    expect(segmentBlocked({x:0,y:2.2,z:6},{x:0,y:2.2,z:-6},[cover])).toBe(false);
    const floor=solid(0,0,40,40,-0.4,0,'platform');
    expect(segmentBlocked({x:0,y:1.4,z:6},{x:0,y:1.4,z:-6},[floor])).toBe(false);
  });
  it('coverNear finds hide spots within reach only',()=>{
    const cover=solid(0,0,5,1.1,0,1.5,'cover');
    expect(coverNear({x:0,z:1.4},0,[cover])?.dist).toBeLessThan(1.9);
    expect(coverNear({x:0,z:6},0,[cover])).toBeNull();
    const low=solid(0,0,5,1.1,0,0.5,'platform');
    expect(coverNear({x:0,z:1},0,[low])).toBeNull(); // step, not cover
  });
  it('terrain: hills rise at flanks, river channel dips, covert check',()=>{
    for(const theme of ['clock','void','burrow','wonderland'] as const){
      const rz=RIVER_Z[theme]!;
      expect(terrainHeight(theme,0,rz)).toBeLessThan(-0.6);
      expect(inRiver(theme,0,rz,terrainHeight(theme,0,rz))).toBe(true);
      expect(inRiver(theme,0,rz+12,0)).toBe(false);
      const hill=Math.max(terrainHeight(theme,-16,44),
        terrainHeight(theme,16,30),terrainHeight(theme,-17,8));
      expect(hill).toBeGreaterThan(1.4);
    }
  });
  it('destructible: stem damage fells once, fall AoE tapers',()=>{
    const d=makeDestructible('m1',0,0,70);
    expect(damageDestructible(d,30)).toBe('hit');
    expect(damageDestructible(d,50)).toBe('fallen');
    expect(damageDestructible(d,50)).toBe('already-down');
    expect(fallDamageAt(d,0)).toBe(150);
    expect(fallDamageAt(d,d.fallRadius)).toBeGreaterThan(30);
    expect(fallDamageAt(d,d.fallRadius+1)).toBe(0);
  });
});
