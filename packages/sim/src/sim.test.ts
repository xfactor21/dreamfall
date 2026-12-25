
import {describe,it,expect} from 'vitest';
import {createMatch,stepMatch,resonanceAt,weaponDamage} from './index';
import {emptyInput} from '@dreamfall/protocol';
import {OPERATORS,WORLDS,WEAPONS,ABILITIES,CAMPAIGN} from '@dreamfall/content';
describe('v5 content preserved',()=>{
  it('counts',()=>{expect(OPERATORS).toHaveLength(17);expect(WORLDS).toHaveLength(6);
    expect(WEAPONS).toHaveLength(27);expect(ABILITIES).toHaveLength(6);expect(CAMPAIGN).toHaveLength(6)});
  // Pulse dmg 16->15 in 0.15 recalibration (docs/WEAPONS-0.15.md).
  it('weapon stats pinned',()=>{expect(WEAPONS[0]).toMatchObject({name:'PULSE RIFLE',dmg:15,mag:30});
    expect(WEAPONS[3]).toMatchObject({name:'MONOLITH LANCE',dmg:95,pierce:true})});
});
describe('sim',()=>{
  it('resonance window ±95ms pays 1.5x at 120bpm',()=>{
    expect(resonanceAt(0).onBeat).toBe(true); expect(resonanceAt(250).onBeat).toBe(false);
    expect(weaponDamage(0,0)).toBeCloseTo(22.5)});
  it('deterministic step',()=>{const a=createMatch(),b=createMatch();
    const i=emptyInput(); i.moveY=1;
    for(let t=0;t<30;t++){stepMatch(a,new Map([['local',i]]));stepMatch(b,new Map([['local',i]]))}
    expect(a.players[0]!.pos).toEqual(b.players[0]!.pos); expect(a.tick).toBe(30)});
});
describe('phase 1 movement',()=>{
  const run=(world:string,frames:(i:ReturnType<typeof emptyInput>,t:number)=>void,ticks:number)=>{
    const m=createMatch(world);
    for(let t=0;t<ticks;t++){const i=emptyInput(t);frames(i,t);stepMatch(m,new Map([['local',i]]))}
    return m.players[0]!;
  };
  it('sprint is faster than walk, both move toward centre (-z)',()=>{
    const walk=run('clock',i=>{i.moveY=1},60);
    const sprint=run('clock',i=>{i.moveY=1;i.buttons.sprint=true},60);
    expect(walk.pos.z).toBeLessThan(25); expect(sprint.pos.z).toBeLessThan(walk.pos.z-2);
  });
  it('jump leaves the ground and lands back on it',()=>{
    let peak=0; const m=createMatch('clock');
    for(let t=0;t<90;t++){const i=emptyInput(t); if(t===2)i.buttons.jump=true;
      stepMatch(m,new Map([['local',i]])); peak=Math.max(peak,m.players[0]!.pos.y)}
    expect(peak).toBeGreaterThan(1.1); expect(m.players[0]!.pos.y).toBe(0);
    expect(m.players[0]!.grounded).toBe(true);
  });
  it('dash is an impulse with a cooldown',()=>{
    const p=run('clock',(i,t)=>{i.moveY=1;if(t===5)i.buttons.dash=true},9);
    expect(Math.hypot(p.vel.x,p.vel.z)).toBeGreaterThan(11);
    expect(p.dashCooldownMs).toBeGreaterThan(0);
  });
  it('slide engages from sprint speed and lowers stance state',()=>{
    let slid=false; const m=createMatch('clock');
    for(let t=0;t<80;t++){const i=emptyInput(t); i.moveY=1; i.buttons.sprint=true;
      if(t===40)i.buttons.slide=true;
      stepMatch(m,new Map([['local',i]])); slid||=m.players[0]!.sliding}
    expect(slid).toBe(true);
  });
  it('clockwork plaza + stairs are standable (collision matches visuals)',()=>{
    // sprint north from the plaza approach: step up onto the plaza (top 0.8)
    let maxY=0; const m=createMatch('clock');
    m.players[0]!.pos={x:0,y:0,z:14}; m.players[0]!.yaw=0;
    for(let t=0;t<150;t++){const i=emptyInput(t); i.moveY=1; i.buttons.sprint=true;
      stepMatch(m,new Map([['local',i]])); maxY=Math.max(maxY,m.players[0]!.pos.y)}
    expect(maxY).toBeGreaterThanOrEqual(0.8);
    // south staircase climbs to the ring bridge (top 4.8), passing under/over decks
    let bridgeY=0; const m2=createMatch('clock');
    m2.players[0]!.pos={x:0,y:0,z:27.5}; m2.players[0]!.yaw=0;
    for(let t=0;t<120;t++){const i=emptyInput(t); i.moveY=1; i.buttons.sprint=true;
      stepMatch(m2,new Map([['local',i]])); bridgeY=Math.max(bridgeY,m2.players[0]!.pos.y)}
    expect(bridgeY).toBeGreaterThanOrEqual(4.8);
    // tower base is solid: cannot end inside it
    const p=m.players[0]!;
    expect(Math.abs(p.pos.x)>3.2||Math.abs(p.pos.z)>3.2).toBe(true);
  });
  it('jump pad launches the player',()=>{
    const m=createMatch('clock'); const p=m.players[0]!;
    p.pos.x=0; p.pos.z=29; // south pad
    stepMatch(m,new Map([['local',emptyInput()]]));
    expect(p.vel.y).toBeGreaterThan(10); expect(p.grounded).toBe(false);
  });
});
