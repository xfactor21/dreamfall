import {describe,it,expect} from 'vitest';
import {simplifyTask,radarPoint,buildRadar,createArrowState,
  stepArrowPhysics,arrowTargetYaw,wrapAngle,RADAR_RANGE_M,
  TASK_MAX_CHARS} from './hudNav';

describe('simplifyTask',()=>{
  it('strips the monument prefix and plain-words the phase',()=>{
    expect(simplifyTask(
      'Gearheart Clocktower — Strike the bell on the beat — 3 times'))
      .toBe('Hit the bell on the beat ×3');
    expect(simplifyTask(
      "The Red Queen's Castle — Defeat the Red Queen"))
      .toBe('Beat the Red Queen'); // boss name kept
    expect(simplifyTask('The Black Door — Shatter the 3 seal crystals'))
      .toBe('Break the 3 seal crystals'); // number kept
  });
  it('strips unknown Title-Case place prefixes too',()=>{
    expect(simplifyTask('Crystal Atelier Gardens — Gather 5 signal shards'))
      .toBe('Get 5 signal shards');
  });
  it('keeps the taught MOON KEY GRIN order exact',()=>{
    expect(simplifyTask('Solve the door riddle — MOON, KEY, GRIN'))
      .toBe('Shoot MOON → KEY → GRIN in order');
  });
  it('drops detail tails and location lead-ins over the cap',()=>{
    expect(simplifyTask(
      'Wake the Elder — climb the hollow trunk to the canopy'))
      .toBe('Wake the Elder');
    expect(simplifyTask(
      'Inside the castle — free Alice, hold the cage ring'))
      .toBe('Free Alice, hold the cage ring');
  });
  it('keeps boss names when compressing a long two-step task',()=>{
    const out=simplifyTask(
      'Untie the door seams — then defeat the Monolith Warden');
    expect(out).toContain('Monolith Warden');
    expect(out.length).toBeLessThanOrEqual(TASK_MAX_CHARS);
  });
  it('shortens fancy verbs and keeps counts',()=>{
    expect(simplifyTask('Bring down the Null Brute'))
      .toBe('Beat the Null Brute');
    expect(simplifyTask('Gather 3 anchor shards across the chasm'))
      .toContain('3');
    expect(simplifyTask('Survive three tolls of the Gear Yard'))
      .toBe('Survive three tolls of the Gear Yard');
  });
  it('leaves completion banners and short labels alone',()=>{
    expect(simplifyTask('GEARHEART RUN COMPLETE — POINT B'))
      .toBe('GEARHEART RUN COMPLETE — POINT B');
    expect(simplifyTask('Hold the Clocktower door'))
      .toBe('Hold the Clocktower door');
    expect(simplifyTask('')).toBe('Keep going');
  });
  it('caps very long labels at a word boundary',()=>{
    const out=simplifyTask('Defend the weave against every echo statue '+
      'in the whole cathedral while the loom unravels around you');
    expect(out.length).toBeLessThanOrEqual(TASK_MAX_CHARS);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('radarPoint (facing-up, SVG coords)',()=>{
  // yaw 0 faces -z. Ahead = -z, right = +x.
  it('ahead is up (negative y), right is +x, behind +y, left -x',()=>{
    const ahead=radarPoint(0,-20,0);
    expect(ahead.x).toBeCloseTo(0); expect(ahead.y).toBeCloseTo(-0.5);
    const right=radarPoint(20,0,0);
    expect(right.x).toBeCloseTo(0.5); expect(right.y).toBeCloseTo(0);
    const behind=radarPoint(0,20,0);
    expect(behind.x).toBeCloseTo(0); expect(behind.y).toBeCloseTo(0.5);
    const left=radarPoint(-20,0,0);
    expect(left.x).toBeCloseTo(-0.5); expect(left.y).toBeCloseTo(0);
  });
  it('rotates with facing: yaw -PI/2 faces +x, so +x is ahead/up',()=>{
    const p=radarPoint(20,0,-Math.PI/2);
    expect(p.x).toBeCloseTo(0); expect(p.y).toBeCloseTo(-0.5);
    // …and world -z (formerly ahead) is now on the left.
    const q=radarPoint(0,-20,-Math.PI/2);
    expect(q.x).toBeCloseTo(-0.5); expect(q.y).toBeCloseTo(0);
  });
  it('agrees with bearingRad=atan2(-dx,-dz)-yaw',()=>{
    for(const [dx,dz,yaw] of [[13,-7,0.4],[-22,9,-1.2],[5,31,2.6],
        [-3,-38,3.0]] as const){
      const bearing=Math.atan2(-dx,-dz)-yaw;
      const d=Math.hypot(dx,dz),p=radarPoint(dx,dz,yaw);
      expect(p.x).toBeCloseTo(-Math.sin(bearing)*d/RADAR_RANGE_M);
      expect(p.y).toBeCloseTo(-Math.cos(bearing)*d/RADAR_RANGE_M);
    }
  });
  it('clamps beyond-range points onto the rim with edge=true',()=>{
    const p=radarPoint(0,-120,0);
    expect(p.edge).toBe(true);
    expect(Math.hypot(p.x,p.y)).toBeCloseTo(1);
    expect(p.y).toBeCloseTo(-1);
    expect(radarPoint(0,-40,0).edge).toBe(false);
  });
});

describe('buildRadar',()=>{
  it('shows alive in-range enemies, flags bosses, drops the rest',()=>{
    const r=buildRadar({playerX:0,playerZ:0,yaw:0,
      enemies:[{x:0,z:-10},{x:30,z:0,boss:true},{x:0,z:-90},
        {x:5,z:-5,dead:true}],
      objective:{x:0,z:-200}});
    expect(r.rangeM).toBe(RADAR_RANGE_M);
    expect(r.enemies).toHaveLength(2);
    expect(r.enemies[0]).toMatchObject({boss:false});
    expect(r.enemies[0]!.y).toBeCloseTo(-0.25);
    expect(r.enemies[1]).toMatchObject({boss:true});
    expect(r.objective).toEqual({x:0,y:-1,edge:true});
  });
  it('objective inside range is not edge-clamped; null stays null',()=>{
    const r=buildRadar({playerX:10,playerZ:10,yaw:0,enemies:[],
      objective:{x:10,z:-10}});
    expect(r.objective!.edge).toBe(false);
    expect(r.objective!.y).toBeCloseTo(-0.5);
    expect(buildRadar({playerX:0,playerZ:0,yaw:0,enemies:[],
      objective:null}).objective).toBeNull();
  });
});

describe('arrow physics',()=>{
  const run=(s:ReturnType<typeof createArrowState>,
      input:Parameters<typeof stepArrowPhysics>[1],seconds:number)=>{
    let cur=s;
    for(let t=0;t<seconds;t+=1/60)
      cur=stepArrowPhysics(cur,{...input,timeSec:t});
    return cur;
  };
  it('position spring converges on the anchor',()=>{
    const end=run(createArrowState(0,2,0,0),
      {dt:1/60,anchor:{x:3,y:2.3,z:-4},targetYaw:0,timeSec:0},3);
    expect(end.x).toBeCloseTo(3,2);
    expect(end.y).toBeCloseTo(2.3,2);
    expect(end.z).toBeCloseTo(-4,2);
    expect(Math.abs(end.vx)).toBeLessThan(0.05);
  });
  it('position spring overshoots (underdamped, physical lag)',()=>{
    let s=createArrowState(0,0,0,0),maxX=0;
    for(let t=0;t<2;t+=1/60){
      s=stepArrowPhysics(s,{dt:1/60,anchor:{x:2,y:0,z:0},
        targetYaw:0,timeSec:t});
      maxX=Math.max(maxX,s.x);
    }
    expect(maxX).toBeGreaterThan(2.05); // swung past the anchor
  });
  it('yaw spring turns the short way and settles on target',()=>{
    // Facing -z (yaw 0), target due +x: yawTarget = -PI/2.
    expect(arrowTargetYaw(10,0)).toBeCloseTo(-Math.PI/2);
    expect(arrowTargetYaw(0,-10)).toBeCloseTo(0);
    const end=run(createArrowState(0,0,0,0),
      {dt:1/60,anchor:{x:0,y:0,z:0},targetYaw:-Math.PI/2,
        timeSec:0},3);
    expect(wrapAngle(end.yaw+Math.PI/2)).toBeCloseTo(0,2);
    // Wrap: from yaw 3.0 to target -3.0 is a short +0.28 turn.
    const wrapped=run(createArrowState(0,0,0,3.0),
      {dt:1/60,anchor:{x:0,y:0,z:0},targetYaw:-3.0,timeSec:0},3);
    expect(Math.abs(wrapAngle(wrapped.yaw+3.0))).toBeLessThan(0.02);
  });
  it('banks right (roll>0) turning right, left turning left',()=>{
    // Turning right = yaw decreasing toward -PI/2.
    let s=createArrowState(0,0,0,0),maxRoll=0;
    for(let t=0;t<1;t+=1/60){
      s=stepArrowPhysics(s,{dt:1/60,anchor:{x:0,y:0,z:0},
        targetYaw:-Math.PI/2,timeSec:t});
      maxRoll=Math.max(maxRoll,s.roll);
    }
    expect(maxRoll).toBeGreaterThan(0.1);
    let s2=createArrowState(0,0,0,0),minRoll=0;
    for(let t=0;t<1;t+=1/60){
      s2=stepArrowPhysics(s2,{dt:1/60,anchor:{x:0,y:0,z:0},
        targetYaw:Math.PI/2,timeSec:t});
      minRoll=Math.min(minRoll,s2.roll);
    }
    expect(minRoll).toBeLessThan(-0.1);
  });
  it('bob oscillates and scale pulses on the beat',()=>{
    let s=createArrowState(0,0,0,0),bobMin=0,bobMax=0;
    for(let t=0;t<2.5;t+=1/60){
      s=stepArrowPhysics(s,{dt:1/60,anchor:{x:0,y:0,z:0},
        targetYaw:0,timeSec:t,beatPhase:(t%0.5)/0.5});
      bobMin=Math.min(bobMin,s.bob);bobMax=Math.max(bobMax,s.bob);
    }
    expect(bobMax).toBeGreaterThan(0.05);
    expect(bobMin).toBeLessThan(-0.05);
    // Held on the beat, scale swells above rest; off-beat it relaxes.
    const onBeat=run(createArrowState(0,0,0,0),
      {dt:1/60,anchor:{x:0,y:0,z:0},targetYaw:0,timeSec:0,
        beatPhase:0},1);
    expect(onBeat.scale).toBeGreaterThan(1.1);
    const calm=run(createArrowState(0,0,0,0),
      {dt:1/60,anchor:{x:0,y:0,z:0},targetYaw:0,timeSec:0,
        beatPhase:0,reducedMotion:true},1);
    expect(calm.scale).toBeCloseTo(1,2);
    expect(calm.bob).toBeCloseTo(0,3);
  });
  it('is pure and survives a huge lag dt without exploding',()=>{
    const s0=createArrowState(0,0,0,0);
    const s1=stepArrowPhysics(s0,{dt:5,anchor:{x:10,y:0,z:0},
      targetYaw:1,timeSec:0});
    expect(s0.x).toBe(0); // input untouched
    expect(Number.isFinite(s1.x)).toBe(true);
    expect(Math.abs(s1.x)).toBeLessThan(10);
  });
});
