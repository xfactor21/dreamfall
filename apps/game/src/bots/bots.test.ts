import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {Dummies,nextBotState,BOT_DIFFICULTY,BOSS_SCALE,BOSS_HEALTH,
  BOSS_NOVA_CHARGE_MS,type BotStateInput} from './dummies';

const inp=(p:Partial<BotStateInput>):BotStateInput=>(
  {state:'patrol',healthFrac:1,distToTarget:50,stateMs:0,...p});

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
