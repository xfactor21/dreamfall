import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {Dummies,nextBotState,BOT_DIFFICULTY,BOSS_SCALE,BOSS_HEALTH,
  BOSS_NOVA_CHARGE_MS,mapRigClips,resolveQueenClip,findNavigationWaypoint,
  type BotStateInput} from './dummies';

const inp=(p:Partial<BotStateInput>):BotStateInput=>(
  {state:'patrol',healthFrac:1,distToTarget:50,stateMs:0,...p});


describe('WORLD.X baked navigation steering',()=>{
  it('routes around a sealed wall opening instead of steering through it',()=>{
    const columns=11,rows=11,walkableMask=Array(columns*rows).fill(1);
    for(let row=0;row<10;row++)walkableMask[row*columns+5]=0;
    const grid={schema:'worldx-navigation-grid/v4' as const,origin:{x:0,z:0},walkableMask,edgeMask:Array(columns*rows).fill(255),columns,rows,cellSize:1,agentRadius:.4,agentHeight:1.8,maxSlope:.9,maxStep:.45};
    let current={x:2,z:2};const visited=[current];
    for(let step=0;step<80;step++){
      const next=findNavigationWaypoint(grid,current,{x:8,z:2});if(!next)break;
      current=next;visited.push(current);
      if(Math.hypot(current.x-8,current.z-2)<.6)break;
    }
    expect(visited.some(point=>point.z>=9)).toBe(true);
    expect(visited.every(point=>!(Math.round(point.x)===5&&point.z<9))).toBe(true);
    expect(Math.hypot(current.x-8,current.z-2)).toBeLessThan(.6);
  });
});
  it('smooths clear runtime routes instead of steering one cell at a time',()=>{
    const columns=15,rows=15,grid={schema:'worldx-navigation-grid/v4' as const,origin:{x:0,z:0},walkableMask:Array(columns*rows).fill(1),edgeMask:Array(columns*rows).fill(255),columns,rows,cellSize:1,agentRadius:.4,agentHeight:1.8,maxSlope:.9,maxStep:.45};
    const waypoint=findNavigationWaypoint(grid,{x:1,z:1},{x:10,z:10});
    expect(waypoint).toEqual({x:10,z:10});
  });
  it('uses directed baked edges and rejects travel against a one-way link',()=>{
    const columns=3,rows=3,walkableMask=Array(9).fill(1),edgeMask=Array(9).fill(0);
    edgeMask[3]=1<<1;edgeMask[4]=1<<1;
    const grid={schema:'worldx-navigation-grid/v4' as const,origin:{x:0,z:0},walkableMask,edgeMask,columns,rows,cellSize:1,agentRadius:.4,agentHeight:1.8,maxSlope:.9,maxStep:.45};
    expect(findNavigationWaypoint(grid,{x:0,z:1},{x:2,z:1})).toEqual({x:2,z:1});
    expect(findNavigationWaypoint(grid,{x:2,z:1},{x:0,z:1})).toBeNull();
  });
  it('shares the shortest directed route for multiple agents targeting the same cell',()=>{
    const columns=7,rows=7,walkableMask=Array(49).fill(1),edgeMask=Array(49).fill(0);
    const directions=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++)for(let i=0;i<directions.length;i++){const dx=directions[i]![0]!,dz=directions[i]![1]!;const nx=col+dx,nz=row+dz;if(nx>=0&&nz>=0&&nx<columns&&nz<rows)edgeMask[row*columns+col]|=1<<i}
    const grid={schema:'worldx-navigation-grid/v4' as const,origin:{x:0,z:0},walkableMask,edgeMask,columns,rows,cellSize:1,agentRadius:.4,agentHeight:1.8,maxSlope:.9,maxStep:.45};
    const first=findNavigationWaypoint(grid,{x:1,z:1},{x:5,z:5}),second=findNavigationWaypoint(grid,{x:1,z:2},{x:5,z:5});
    expect(first).not.toBeNull();expect(second).not.toBeNull();
    expect(Math.hypot(first!.x-5,first!.z-5)).toBeLessThan(Math.hypot(1-5,1-5));
    expect(Math.hypot(second!.x-5,second!.z-5)).toBeLessThan(Math.hypot(1-5,2-5));
  });
describe('nextBotState FSM',()=>{
  it('patrol aggros in range or when alerted, else keeps patrolling',()=>{
    expect(nextBotState(inp({}))).toBe('patrol');
    expect(nextBotState(inp({distToTarget:20}))).toBe('engage');
    expect(nextBotState(inp({alerted:true}))).toBe('engage');
  });
  it('engage → strafe on timer or when crowded; de-aggros past leash',()=>{
    expect(nextBotState(inp({state:'engage',distToTarget:15,stateMs:100})))
      .toBe('engage');
    expect(nextBotState(inp({state:'engage',distToTarget:15,stateMs:1500})))
      .toBe('strafe');
    expect(nextBotState(inp({state:'engage',distToTarget:5,stateMs:100})))
      .toBe('strafe');
    expect(nextBotState(inp({state:'engage',distToTarget:45,stateMs:100})))
      .toBe('patrol');
    // alerted bots hold aggro past the leash
    expect(nextBotState(inp({state:'engage',distToTarget:45,stateMs:100,
      alerted:true}))).toBe('engage');
  });
  it('strafe → cover → engage cycle',()=>{
    expect(nextBotState(inp({state:'strafe',distToTarget:14,stateMs:1900})))
      .toBe('cover');
    expect(nextBotState(inp({state:'cover',distToTarget:14,stateMs:500})))
      .toBe('cover');
    expect(nextBotState(inp({state:'cover',distToTarget:14,stateMs:1300})))
      .toBe('engage');
  });
  it('low HP retreats from combat states, then recovers via cover',()=>{
    for(const state of['engage','strafe']as const)
      expect(nextBotState(inp({state,healthFrac:0.2,distToTarget:14,
        stateMs:100}))).toBe('retreat');
    expect(nextBotState(inp({state:'retreat',healthFrac:0.2,
      distToTarget:14,stateMs:1000}))).toBe('retreat');
    expect(nextBotState(inp({state:'retreat',healthFrac:0.2,
      distToTarget:14,stateMs:2600}))).toBe('cover');
    expect(nextBotState(inp({state:'retreat',healthFrac:0.2,
      distToTarget:40,stateMs:100}))).toBe('cover');
  });
  it('bosses never retreat; dead wins over everything',()=>{
    expect(nextBotState(inp({state:'engage',healthFrac:0.1,boss:true,
      distToTarget:14,stateMs:100}))).toBe('engage');
    expect(nextBotState(inp({state:'engage',healthFrac:0,
      distToTarget:14,stateMs:100}))).toBe('dead');
    expect(nextBotState(inp({state:'dead',healthFrac:1}))).toBe('patrol');
  });
  it('difficulty scales speed, fire rate and damage monotonically',()=>{
    const r=BOT_DIFFICULTY.rookie,s=BOT_DIFFICULTY.standard,
      n=BOT_DIFFICULTY.nightmare;
    expect(r.speed).toBeLessThan(s.speed);
    expect(s.speed).toBeLessThan(n.speed);
    expect(r.fireIntervalMs).toBeGreaterThan(s.fireIntervalMs);
    expect(s.fireIntervalMs).toBeGreaterThan(n.fireIntervalMs);
    expect(r.damage).toBeLessThan(s.damage);
    expect(s.damage).toBeLessThan(n.damage);
  });
});

const cam=new THREE.PerspectiveCamera();
const player=new THREE.Vector3(0,1.6,20);
function run(d:Dummies,seconds:number,target=player){
  const shots:ReturnType<Dummies['update']>=[];
  for(let t=0;t<seconds;t+=1/30)shots.push(...d.update(1/30,t,target,cam));
  return shots;
}

describe('WORLD.X crowd avoidance',()=>{
  it('holds position when the baked navigation graph has no route to the target',()=>{
    const columns=11,rows=11,walkableMask=Array(columns*rows).fill(1),edgeMask=Array(columns*rows).fill(255);
    for(let row=0;row<rows;row++)walkableMask[row*columns+5]=0;
    const grid={schema:'worldx-navigation-grid/v4' as const,origin:{x:-5,z:-5},walkableMask,edgeMask,columns,rows,cellSize:1,agentRadius:.45,agentHeight:1.8,maxSlope:.9,maxStep:.45};
    const d=new Dummies([{x:-3,z:0,y:0,patrol:5}],{respawn:false,navigation:grid});
    run(d,1.5,new THREE.Vector3(3,1.6,0));
    expect(d.positions()[0]!.x).toBeCloseTo(-3,1);
    d.dispose();
  });
  it('separates nearby agents while they share a baked navigation flow field',()=>{
    const columns=31,rows=31,grid={schema:'worldx-navigation-grid/v4' as const,origin:{x:-15,z:-15},walkableMask:Array(columns*rows).fill(1),edgeMask:Array(columns*rows).fill(255),columns,rows,cellSize:1,agentRadius:.45,agentHeight:1.8,maxSlope:.9,maxStep:.45};
    const d=new Dummies([{x:0,z:0,y:0,patrol:5},{x:.15,z:0,y:0,patrol:5}],{respawn:false,navigation:grid});
    run(d,3,new THREE.Vector3(10,1.6,0));
    const positions=d.positions();
    expect(positions).toHaveLength(2);
    expect(Math.hypot(positions[0]!.x-positions[1]!.x,positions[0]!.z-positions[1]!.z)).toBeGreaterThan(1);
    d.dispose();
  });
});
describe('Dummies integration behaviour',()=>{
  it('bots stay on the spawn ground plane (y never changes)',()=>{
    const d=new Dummies([{x:0,z:0,y:4.8,patrol:6}],{respawn:false});
    run(d,6);
    expect(d.positions()[0]!.y).toBe(4.8);
    expect(d.aliveCount).toBe(1); expect(d.totalCount).toBe(1);
    d.dispose();
  });
  it('aggroed bot engages and fires damaging shots at the player',()=>{
    const d=new Dummies([{x:0,z:0,y:0,patrol:4}],
      {respawn:false,difficulty:'nightmare'});
    const shots=run(d,8,new THREE.Vector3(0,1.6,14));
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.every(s=>s.target==='player')).toBe(true);
    expect(d.states()[0]!.state).not.toBe('patrol');
    d.dispose();
  });
  it('decoy draws fire with zero player damage',()=>{
    const d=new Dummies([{x:0,z:0,y:0,patrol:4}],
      {respawn:false,difficulty:'nightmare'});
    d.setDecoy(new THREE.Vector3(6,1.2,8));
    expect(d.hasDecoy).toBe(true);
    const shots=run(d,8);
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.every(s=>s.damage===0&&s.target==='decoy')).toBe(true);
    d.setDecoy(null); expect(d.hasDecoy).toBe(false);
    d.dispose();
  });
  it('slowFactor dilates movement (Time Dilate)',()=>{
    const mk=(slowFactor:number)=>new Dummies(
      [{x:0,z:0,y:0,patrol:8}],{respawn:false,slowFactor});
    const fast=mk(1),slow=mk(0.2);
    const far=new THREE.Vector3(0,1.6,200); // patrol only, no aggro
    run(fast,3,far); run(slow,3,far);
    const dist=(d:Dummies)=>d.positions()[0]!.distanceTo(
      new THREE.Vector3(0,0,0));
    expect(dist(slow)).toBeLessThan(dist(fast));
    slow.setSlowFactor(0.35); expect(slow.getSlowFactor()).toBeCloseTo(0.35);
    slow.setSlowFactor(99); expect(slow.getSlowFactor()).toBe(1.5);
    fast.dispose(); slow.dispose();
  });
  it('boss: scale, health, positions, nova charge/consume',()=>{
    const d=new Dummies([{x:0,z:0,y:0,patrol:3}],
      {respawn:false,boss:true});
    expect(d.hasBoss).toBe(true); expect(d.bossAlive()).toBe(true);
    expect(d.states()[0]!.maxHealth).toBe(BOSS_HEALTH);
    expect(d.group.children[0]!.scale.x).toBeCloseTo(BOSS_SCALE);
    expect(d.bossPosition()).not.toBeNull();
    expect(d.novaReady()).toBe(false);
    expect(d.consumeNova()).toBe(false);
    run(d,BOSS_NOVA_CHARGE_MS/1000+3,new THREE.Vector3(0,1.6,13));
    expect(d.novaCharge).toBe(1);
    expect(d.novaReady()).toBe(true);
    expect(d.consumeNova()).toBe(true);
    expect(d.novaReady()).toBe(false);
    d.dispose();
  });
  it('damage/kill/isAlive contract unchanged; dead leave positions()',()=>{
    const d=new Dummies([{x:0,z:0,y:0,patrol:3,health:50}],
      {respawn:false});
    const hit=d.hitMeshes[0]!;
    expect(d.isAlive(hit)).toBe(true);
    expect(d.damage(hit,10,false)).toBe(false);
    expect(d.damage(hit,100,true)).toBe(true); // headshot doubles
    expect(d.kills).toBe(1);
    expect(d.isAlive(hit)).toBe(false);
    expect(d.positions()).toHaveLength(0);
    expect(d.aliveCount).toBe(0);
    d.dispose();
  });
});

describe('0.15 enemy collision (no through-wall movement, any motion)',()=>{
  // Divider wall across x -10..10 at z=0, player north of it.
  const wall={minX:-30,maxX:30,minZ:-0.45,maxZ:0.45,bottom:0,top:6.4,
    kind:'wall' as const};
  const ground=(x:number,z:number)=>0;
  for(const motion of['ground','hover','fly'] as const){
    it(`${motion} bot never crosses a wall, even on lag frames`,()=>{
      const d=new Dummies(
        [{x:0,z:6,y:0,patrol:3,motion,hoverHeight:0.5,
          speedMul:1.7,preferredRange:4}],
        {respawn:false,difficulty:'nightmare',
         solids:()=>[wall],ground,
         losBlocked:()=>true});
      const target=new THREE.Vector3(0,1.6,-14);
      // dt=0.1 lag frames at nightmare retreat-class speed
      for(let t=0;t<20;t+=0.1){
        d.update(0.1,t,target,cam);
        const pos=d.positions()[0]!;
        expect(pos.z,motion).toBeGreaterThanOrEqual(0.899); // never inside/past
      }
      d.dispose();
    });
  }
  it('bot steers around a wall end to reach the player side',()=>{
    const seg={minX:-6,maxX:6,minZ:-0.45,maxZ:0.45,bottom:0,top:6.4,
      kind:'wall' as const};
    const d=new Dummies(
      [{x:0,z:7,y:0,patrol:3,motion:'ground',preferredRange:4}],
      {respawn:false,difficulty:'standard',
       solids:()=>[seg],ground,losBlocked:()=>false});
    const target=new THREE.Vector3(0,1.6,-12);
    let crossed=false;
    for(let t=0;t<30;t+=1/30){
      d.update(1/30,t,target,cam);
      if(d.positions()[0]!.z<-2)crossed=true;
    }
    expect(crossed).toBe(true);
    d.dispose();
  });
  it('spawn inside cover is depenetrated, never embedded',()=>{
    const cover={minX:-2,maxX:2,minZ:-0.6,maxZ:0.6,bottom:0,top:1.5,
      kind:'cover' as const};
    const d=new Dummies([{x:0,z:0,y:0,patrol:3}],
      {respawn:false,solids:()=>[cover],ground});
    const pos=d.positions()[0]!;
    expect(Math.abs(pos.z)).toBeGreaterThanOrEqual(0.6+0.45-0.01);
    d.dispose();
  });
  it('boss teleport never lands inside a solid',()=>{
    const ring=[
      {minX:-14,maxX:14,minZ:9.5,maxZ:10.5,bottom:0,top:7,kind:'wall' as const},
      {minX:-14,maxX:14,minZ:-10.5,maxZ:-9.5,bottom:0,top:7,kind:'wall' as const},
      {minX:9.5,maxX:10.5,minZ:-14,maxZ:14,bottom:0,top:7,kind:'wall' as const},
      {minX:-10.5,maxX:-9.5,minZ:-14,maxZ:14,bottom:0,top:7,kind:'wall' as const}];
    const d=new Dummies([{x:0,z:-16,y:0,patrol:3,boss:true}],
      {respawn:false,solids:()=>ring,ground});
    for(let k=0;k<24;k++){
      d.teleportBoss(new THREE.Vector3(0,0,0));
      const pos=d.bossPosition()!;
      for(const b of ring)
        expect(pos.x<b.minX-0.4||pos.x>b.maxX+0.4
          ||pos.z<b.minZ-0.4||pos.z>b.maxZ+0.4).toBe(true);
    }
    d.dispose();
  });
});

describe('0.18 authored clip mapping',()=>{
  const queenClips=['Idle','Glide','Intro','Slam','SlamStuck','HeartVolley',
    'Summon','CageTap','CageYank','ThornCast','RoseNova','Shuffle',
    'PaintChannel','Combo','Dash','Guillotine','MirrorSummon',
    'TransitionLaugh','Stagger','Hit','Death','State_R1','State_R2','State_R3'];
  it('queen brain clips resolve to kit clips',()=>{
    expect(resolveQueenClip('idle_sway',queenClips)).toBe('Idle');
    expect(resolveQueenClip('glide',queenClips)).toBe('Glide');
    expect(resolveQueenClip('knife_chop',queenClips)).toBe('Slam');
    expect(resolveQueenClip('staff_volley',queenClips)).toBe('HeartVolley');
    expect(resolveQueenClip('summon_off_with_heads',queenClips)).toBe('Summon');
    expect(resolveQueenClip('round_transition_laugh',queenClips))
      .toBe('TransitionLaugh');
    expect(resolveQueenClip('stagger_heart_exposed',queenClips)).toBe('Stagger');
    expect(resolveQueenClip('mirror_summon',queenClips)).toBe('MirrorSummon');
    expect(resolveQueenClip('cage_yank',queenClips)).toBe('CageYank');
    expect(resolveQueenClip('death_collapse',queenClips)).toBe('Death');
    const roles=mapRigClips('red-queen',queenClips);
    expect(roles.idle).toEqual(['Idle']);expect(roles.move[0]).toBe('Glide');
    expect(roles.hurt).toEqual(['Hit']);expect(roles.death).toEqual(['Death']);
  });
  it('0.24.19 queen brain clips resolve to the 8 new kit clips',()=>{
    const clips=['idle_regal','idle_enraged','glide','heartrend_arc',
      'royal_decree_volley','thorn_snare_slam','stagger','death_kneel'];
    expect(resolveQueenClip('idle_sway',clips)).toBe('idle_regal');
    expect(resolveQueenClip('glide',clips)).toBe('glide');
    expect(resolveQueenClip('knife_chop',clips)).toBe('heartrend_arc');
    expect(resolveQueenClip('knife_combo',clips)).toBe('heartrend_arc');
    expect(resolveQueenClip('staff_volley',clips))
      .toBe('royal_decree_volley');
    expect(resolveQueenClip('rose_nova',clips))
      .toBe('royal_decree_volley');
    expect(resolveQueenClip('thorn_cast',clips))
      .toBe('thorn_snare_slam');
    expect(resolveQueenClip('cage_tap',clips)).toBe('thorn_snare_slam');
    expect(resolveQueenClip('cage_yank',clips)).toBe('thorn_snare_slam');
    expect(resolveQueenClip('summon_off_with_heads',clips))
      .toBe('idle_enraged');
    expect(resolveQueenClip('mirror_summon',clips)).toBe('idle_enraged');
    expect(resolveQueenClip('paint_channel',clips)).toBe('idle_enraged');
    expect(resolveQueenClip('round_transition_laugh',clips))
      .toBe('idle_enraged');
    expect(resolveQueenClip('shuffle_teleport',clips)).toBe('glide');
    expect(resolveQueenClip('execution_dash',clips)).toBe('glide');
    expect(resolveQueenClip('hurt',clips)).toBe('stagger');
    expect(resolveQueenClip('stagger_heart_exposed',clips))
      .toBe('stagger');
    expect(resolveQueenClip('death_collapse',clips)).toBe('death_kneel');
    const roles=mapRigClips('red-queen',clips);
    expect(roles.idle[0]).toBe('idle_regal');
    expect(roles.move[0]).toBe('glide');
    expect(roles.attack[0]).toBe('heartrend_arc');
    expect(roles.hurt).toEqual(['stagger']);
    expect(roles.death).toEqual(['death_kneel']);
  });
  it('dark mirror Alice roles use the 12 kit clips',()=>{
    const roles=mapRigClips('alice-mirror',['Idle','Run','Jump',
      'MirrorStep_Attack','ShardFan_Ranged','KeyTurn_Melee',
      'SplitHeart_Power','Hurt','Victory','Caged_Idle','Warn','Rescue']);
    expect(roles.idle[0]).toBe('Idle');expect(roles.move[0]).toBe('Run');
    expect(roles.attack[0]).toBe('MirrorStep_Attack');
    expect(roles.hurt).toEqual(['Hurt']);
  });
});

describe('campaign co-op enemies',()=>{
  it('remote mode replicates host state without AI/fire',()=>{
    const d=new Dummies([{x:0,z:0,y:0,patrol:2,health:100}],
      {respawn:false});
    d.remoteMode=true;
    d.applyRemote([{i:0,x:5,y:0,z:-5,yaw:1,health:40,maxHealth:100,
      dead:false}]);
    const cam=new THREE.PerspectiveCamera();
    for(let t=0;t<30;t++)
      expect(d.update(1/30,t,new THREE.Vector3(0,1.4,20),cam))
        .toEqual([]);
    const st=d.states()[0]!;
    expect(st.health).toBe(40);
    expect(st.position.x).toBeGreaterThan(4);
    d.applyRemote([{i:0,x:5,y:0,z:-5,yaw:1,health:0,maxHealth:100,
      dead:true}]);
    expect(d.aliveCount).toBe(0);
  });
  it('damageByIndex + enemyIndex round-trip (guest intent)',()=>{
    const d=new Dummies([{x:0,z:0,y:0,patrol:2,health:50}],
      {respawn:false});
    expect(d.enemyIndex(d.hitMeshes[0]!)).toBe(0);
    expect(d.damageByIndex(0,60,false)).toBe(true);
    expect(d.aliveCount).toBe(0);
  });
});
