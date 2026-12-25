import {describe,expect,it} from 'vitest';
import {Room,RoomRegistry,makeRoomCode} from './room';

const seeded=()=>{let n=0.1234;return()=>{n=(n*9301+49297)%233280;
  return n/233280}};

describe('private room logic',()=>{
  it('room codes are 6 unambiguous chars',()=>{
    const code=makeRoomCode(seeded());
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });
  it('bots fill to target and leave as humans join',()=>{
    const room=new Room('ABC234','clock',8,seeded());
    room.join('Chris','ego');
    expect(room.players).toHaveLength(8);
    expect(room.players.filter(p=>p.bot)).toHaveLength(7);
    room.join('Friend','void');
    expect(room.players).toHaveLength(8);
    expect(room.players.filter(p=>p.bot)).toHaveLength(6);
    expect(room.humans.map(p=>p.name)).toEqual(['Chris','Friend']);
  });
  it('registry lookup is case/space tolerant, codes unique',()=>{
    const reg=new RoomRegistry();
    const a=reg.create('clock',8),b=reg.create('void',8);
    expect(a.code).not.toBe(b.code);
    expect(reg.get(` ${a.code.toLowerCase()} `)).toBe(a);
    expect(reg.get('ZZZZZZ')).toBeUndefined();
  });
  it('registry honors a valid free desired code, else assigns its own',()=>{
    const reg=new RoomRegistry();
    expect(reg.create('clock',8,'abc234').code).toBe('ABC234');
    // taken / invalid (ambiguous glyphs) -> fresh valid code
    expect(reg.create('clock',8,'ABC234').code).not.toBe('ABC234');
    expect(reg.create('clock',8,'IO01LL').code)
      .toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });
  it('server resolves shots: damage, headshot, kill, respawn',()=>{
    const room=new Room('ABC234','clock',2,seeded());
    const a=room.join('Chris','ego');
    const b=room.join('Friend','void');
    a.x=0;a.z=10;b.x=0;b.z=0;b.y=0;
    // aim at chest (y=1.35) from eye height
    const ev=room.applyShot(a.id,{x:0,y:1.62,z:10},
      {x:0,y:(1.05-1.62)/10,z:-1},40);
    expect(ev.some(e=>e.kind==='hit'&&e.toId===b.id)).toBe(true);
    expect(b.shield).toBe(60);
    // lethal headshot (damage capped 90 x1.8)
    b.shield=0;b.health=50;
    const ev2=room.applyShot(a.id,{x:0,y:1.62,z:10},
      {x:0,y:(1.68-1.62)/10,z:-1},90);
    expect(ev2.some(e=>e.kind==='kill')).toBe(true);
    expect(b.alive).toBe(false);
    expect(a.kills).toBe(1);expect(b.deaths).toBe(1);
    const events=room.step(0.1,Date.now()+4000);
    expect(b.alive).toBe(true);
    expect(events.some(e=>e.kind==='respawn')).toBe(true);
    expect(b.health).toBe(100);expect(b.shield).toBe(100);
  });
  it('miss still emits a tracer event, no damage',()=>{
    const room=new Room('ABC234','clock',2,seeded());
    const a=room.join('Chris','ego');const b=room.join('Friend','void');
    a.x=0;a.z=10;b.x=20;b.z=0;
    const ev=room.applyShot(a.id,{x:0,y:1.62,z:10},{x:0,y:0,z:-1},40);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.toId).toBeUndefined();
    expect(b.health).toBe(100);
  });
  it('movement speed clamp stops teleports',()=>{
    const room=new Room('ABC234','clock',2,seeded());
    const a=room.join('Chris','ego');room.join('Friend','void');
    a.x=0;a.z=0;
    room.applyState(a.id,{x:44,y:0,z:44,yaw:0,pitch:0,weaponIndex:0,
      firing:false},0.1);
    expect(Math.hypot(a.x,a.z)).toBeLessThan(5);
    room.applyState(a.id,{x:a.x+1,y:99,z:a.z,yaw:0,pitch:9,
      weaponIndex:99,firing:true},0.1);
    expect(a.y).toBeLessThanOrEqual(16);
    expect(a.pitch).toBeLessThanOrEqual(1.5);
    expect(a.weaponIndex).toBeLessThanOrEqual(31); // 24-weapon roster
  });
  it('disconnect slot held, rejoin token restores score, prune refills bot',()=>{
    const room=new Room('ABC234','clock',4,seeded());
    const a=room.join('Chris','ego');
    a.kills=5;
    room.disconnect(a.id);
    expect(a.connected).toBe(false);
    expect(room.rejoin(a.id,'wrong-token')).toBeNull();
    const back=room.rejoin(a.id,a.token);
    expect(back).toBe(a);expect(back!.kills).toBe(5);
    expect(back!.connected).toBe(true);
    room.disconnect(a.id);
    room.prune(Date.now()+91_000);
    expect(room.humans).toHaveLength(0);
    expect(room.players.filter(p=>p.bot)).toHaveLength(4);
  });
  it('bots move and fight in step()',()=>{
    const room=new Room('ABC234','clock',6,seeded());
    room.join('Chris','ego');
    const before=room.players.filter(p=>p.bot)
      .map(p=>({x:p.x,z:p.z}));
    let events=0;
    for(let i=0;i<200;i++)events+=room.step(0.1,Date.now()+i*100).length;
    const after=room.players.filter(p=>p.bot);
    const moved=after.some((p,i)=>Math.hypot(p.x-before[i]!.x,
      p.z-before[i]!.z)>1);
    expect(moved).toBe(true);
    expect(events).toBeGreaterThan(0); // bot tracers/hits happened
  });
});

describe('campaign co-op room',()=>{
  it('no bots, cap 4, no friendly fire, campaign bounds/teleport',()=>{
    const room=new Room('COOP23','wonderland',8,seeded(),'campaign',4);
    expect(room.target).toBe(4);
    const a=room.join('Chris','ego');const b=room.join('Friend','void');
    expect(room.players.filter(p=>p.bot)).toHaveLength(0);
    expect(room.step(0.1)).toEqual([]);
    a.x=0;a.z=60;b.x=0;b.z=50;
    expect(room.applyShot(a.id,{x:0,y:1.4,z:60},{x:0,y:0,z:-1},50))
      .toEqual([]);
    expect(b.health).toBe(100);
    // linear-map z=-70 accepted; teleport jump not smeared
    room.applyState(a.id,{x:4,y:0,z:-70,yaw:0,pitch:0,weaponIndex:0,
      firing:false,health:55,shield:20,alive:true,teleport:true},0.1);
    expect(a.z).toBe(-70);expect(a.health).toBe(55);
    room.join('P3','clock');room.join('P4','mono');
    expect(()=>room.join('P5','ego')).toThrow(/full/);
  });
});
