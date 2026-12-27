import {describe,it,expect} from 'vitest';
import {DemoPilot,yawToFace,angleDiff,type DemoInput} from './demoPilot';

const base=(over:Partial<DemoInput>={}):DemoInput=>({
  dtSec:1/60,pos:{x:0,y:0,z:55},yaw:0,pitch:0,grounded:true,
  waypoint:{x:0,y:0,z:-60,radius:5},objectiveKind:'reach',
  route:[{x:0,y:0,z:55},{x:-14,y:0,z:40},{x:-6,y:0,z:20},
    {x:8,y:0,z:0},{x:0,y:0,z:-40},{x:0,y:0,z:-60}],
  enemies:[],ammo:24,mag:24,weaponRangeM:60,grenades:2,
  abilityReady:true,goalKey:'ch1-sec1',...over});

describe('demoPilot',()=>{
  it('yaw convention matches sim forward [-sin,-cos]',()=>{
    expect(yawToFace(0,-1)).toBeCloseTo(0);       // north = yaw 0
    expect(Math.abs(angleDiff(yawToFace(1,0),-Math.PI/2))).toBeLessThan(0.01);
    expect(Math.abs(angleDiff(yawToFace(-1,0),Math.PI/2))).toBeLessThan(0.01);
  });
  it('walks the route toward the objective (segment completion)',()=>{
    // Tiny kinematic sim: apply pilot wish at walk speed, turn by look.
    const pilot=new DemoPilot();
    const pos={x:0,y:0,z:55};let yaw=0,pitch=0;
    let reached=false;
    for(let i=0;i<60*90;i++){
      const f=pilot.step(base({pos:{...pos},yaw,pitch}));
      yaw+=f.lookX*0.0025;pitch-=f.lookY*0.0025;
      const sin=Math.sin(yaw),cos=Math.cos(yaw);
      const wx=f.moveX*cos-f.moveY*sin, wz=-f.moveX*sin-f.moveY*cos;
      const sp=f.sprint?9.1:6.2;
      pos.x+=wx*sp/60;pos.z+=wz*sp/60;
      if(Math.hypot(pos.x-0,pos.z-(-60))<6){reached=true;break}
    }
    expect(reached).toBe(true);
  });
  it('aims and fires at a visible enemy, kites when close',()=>{
    const pilot=new DemoPilot();
    const far=pilot.step(base({objectiveKind:'clear',
      enemies:[{x:0,y:0,z:35,alive:true,los:true}]}));
    expect(far.fire).toBe(true);
    expect(far.action).toMatch(/fighting/);
    const close=new DemoPilot().step(base({objectiveKind:'clear',
      pos:{x:0,y:0,z:40},
      enemies:[{x:0,y:0,z:36,alive:true,los:true}]}));
    // Kiting: wish has a component away from the foe (+z here).
    expect(close.moveY).toBeLessThan(0.2);
    expect(close.fire).toBe(true);
  });
  it('grenades clusters and pops ability when surrounded',()=>{
    const p=new DemoPilot();
    const f=p.step(base({objectiveKind:'clear',
      enemies:[{x:0,y:0,z:38,alive:true,los:true},
        {x:2,y:0,z:37,alive:true,los:true},
        {x:-2,y:0,z:39,alive:true,los:true}]}));
    expect(f.pressed).toContain('grenade');
    const p2=new DemoPilot();
    const f2=p2.step(base({objectiveKind:'clear',pos:{x:0,y:0,z:45},
      enemies:[{x:3,y:0,z:42,alive:true,los:true},
        {x:-3,y:0,z:42,alive:true,los:true},
        {x:0,y:0,z:49,alive:true,los:true}]}));
    expect(f2.pressed).toContain('ability');
  });
  it('bell: only fires on the beat',()=>{
    const mk=(onBeat:boolean)=>new DemoPilot().step(base({
      objectiveKind:'monument',pos:{x:0,y:8,z:-14},
      waypoint:{x:0,y:8,z:-21,radius:6},
      shootTarget:{x:0,y:9,z:-21},shootOnBeatOnly:true,onBeat,
      route:[]}));
    expect(mk(false).fire).toBe(false);
    expect(mk(true).fire).toBe(true);
  });
  it('stuck recovery escalates strafe -> backtrack -> teleport',()=>{
    const pilot=new DemoPilot();
    const logs:string[]=[];let teleported=false;
    // Player never moves (wedged): pilot must escalate and finally
    // request a teleport-to-route, logging each stage.
    for(let i=0;i<60*30;i++){
      const f=pilot.step(base({pos:{x:3,y:0,z:30}}));
      logs.push(...f.log);
      if(f.teleportTo){teleported=true;
        expect(Number.isFinite(f.teleportTo.x)).toBe(true);break}
    }
    expect(logs.some(l=>l.includes('strafe'))).toBe(true);
    expect(logs.some(l=>l.includes('backtracking'))).toBe(true);
    expect(teleported).toBe(true);
    expect(pilot.recoveryLog.length).toBeGreaterThanOrEqual(3);
  });
  it('holds a defend ring instead of leaving it',()=>{
    const pilot=new DemoPilot();
    const f=pilot.step(base({objectiveKind:'defend',
      pos:{x:0,y:0,z:0},waypoint:{x:0,y:0,z:0,radius:6},route:[]}));
    expect(f.action).toMatch(/holding/);
    expect(Math.hypot(f.moveX,f.moveY)).toBeLessThanOrEqual(1);
  });
  it('reloads when empty',()=>{
    const f=new DemoPilot().step(base({ammo:0}));
    expect(f.pressed).toContain('reload');
  });
});
