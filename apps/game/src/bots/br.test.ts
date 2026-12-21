import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {OPERATORS,WEAPONS} from '@dreamfall/content';
import {BrMatch,BrBots,BR_ZONE_PHASES} from './br';

const playerAt=(x=0,z=34)=>({pos:{x,z},alive:true});
/** Step a match in 0.1s ticks; returns all events/shots seen. */
function run(m:BrMatch,seconds:number,player=playerAt()){
  const events:ReturnType<BrMatch['step']>['events']=[];
  const shots:ReturnType<BrMatch['step']>['shots']=[];
  for(let t=0;t<seconds;t+=0.1){
    const r=m.step(0.1,player);
    events.push(...r.events); shots.push(...r.shots);
    if(m.finished)break;
  }
  return{events,shots};
}

describe('BrMatch setup',()=>{
  it('default lobby: 11 avatar bots + player, distinct skins/callsigns',()=>{
    const m=new BrMatch({seed:42,playerOperatorId:'ego'});
    expect(m.totalCombatants).toBe(12);
    expect(m.bots).toHaveLength(11);
    expect(new Set(m.bots.map(b=>b.operatorId)).size).toBe(11);
    expect(m.bots.some(b=>b.operatorId==='ego')).toBe(false);
    expect(new Set(m.bots.map(b=>b.name)).size).toBe(11);
    for(const b of m.bots){
      expect(OPERATORS.some(o=>o.id===b.operatorId)).toBe(true);
      expect(WEAPONS.some(w=>w.id===b.weaponId)).toBe(true);
      expect(b.health).toBe(100); expect(b.shield).toBe(100);
      expect(Math.hypot(b.pos.x,b.pos.z)).toBeLessThanOrEqual(45);
    }
    expect(m.aliveCount).toBe(12);
  });
  it('seeded matches are deterministic',()=>{
    const a=new BrMatch({seed:7}),b=new BrMatch({seed:7});
    run(a,20); run(b,20);
    expect(a.bots.map(x=>[x.pos.x.toFixed(3),x.health]))
      .toEqual(b.bots.map(x=>[x.pos.x.toFixed(3),x.health]));
    expect(a.killFeed()).toEqual(b.killFeed());
  });
});

describe('BrMatch combat',()=>{
  it('bots target and damage EACH OTHER, not only the player',()=>{
    const m=new BrMatch({seed:99});
    // Player hides far south; bots must still find and fight each other.
    const {shots}=run(m,60,playerAt(0,44));
    const botVsBot=shots.filter(s=>s.targetId!=='player');
    expect(botVsBot.length).toBeGreaterThan(0);
    const damaged=m.bots.filter(b=>b.health<100||b.shield<100||!b.alive);
    expect(damaged.length).toBeGreaterThan(1);
  });
  it('kill feed + placements: first death is 12th, feed names killer',()=>{
    const m=new BrMatch({seed:5});
    const victim=m.bots[0]!;
    const res=m.damageBot(victim.id,9999,{weaponId:'monolith-lance'});
    expect(res).toEqual({killed:true,placement:12});
    const feed=m.killFeed();
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({killerId:'player',
      victimId:victim.id,placement:12,weaponId:'monolith-lance'});
    expect(m.aliveCount).toBe(11);
    // shield absorbs before health; headshot doubles
    const b2=m.bots[1]!;
    m.damageBot(b2.id,30);
    expect(b2.shield).toBe(70); expect(b2.health).toBe(100);
    m.damageBot(b2.id,40,{headshot:true}); // 80 dmg: 70 shield + 10 health
    expect(b2.shield).toBe(0); expect(b2.health).toBe(90);
  });
  it('player win: last bot down -> placement 1 + win event',()=>{
    const m=new BrMatch({seed:3,botCount:3});
    for(const b of[...m.bots])m.damageBot(b.id,9999);
    expect(m.finished).toBe(true);
    expect(m.winnerId).toBe('player');
    expect(m.playerPlacement).toBe(1);
    const {events}=run(m,1);
    expect(events.some(e=>e.type==='win'&&e.winnerId==='player')).toBe(true);
    expect(m.standings()[0]).toMatchObject({id:'player',placement:1});
  });
  it('player death locks placement; bots finish for spectating',()=>{
    const m=new BrMatch({seed:11,botCount:4});
    m.damageBot(m.bots[0]!.id,9999); // 4 combatants remain incl. player
    const placement=m.notifyPlayerDeath(m.bots[1]!.id);
    expect(placement).toBe(4);
    expect(m.playerPlacement).toBe(4);
    expect(m.killFeed().at(-1)).toMatchObject({victimId:'player',
      killerId:m.bots[1]!.id,placement:4});
    // match continues without the player until one bot remains
    const {events}=run(m,600,{pos:{x:0,z:44},alive:false});
    expect(m.finished).toBe(true);
    expect(m.winnerId).not.toBe('player');
    expect(events.some(e=>e.type==='win')).toBe(true);
    const places=m.standings().map(r=>r.placement).sort();
    expect(places).toEqual([1,2,3,4,5]);
  });
  it('shots at the player carry damage for Game cover-check',()=>{
    const m=new BrMatch({seed:21,botCount:6});
    // Stand in the middle: bots converge and shoot the player.
    const {shots}=run(m,45,playerAt(0,0));
    const atPlayer=shots.filter(s=>s.targetId==='player');
    expect(atPlayer.length).toBeGreaterThan(0);
    expect(atPlayer.some(s=>s.hit&&s.damage>0)).toBe(true);
    expect(atPlayer.filter(s=>!s.hit).every(s=>s.damage===0)).toBe(true);
  });
});

describe('BrMatch zone',()=>{
  it('ring shrinks on schedule and hurts bots + reports player dps',()=>{
    const phases=[{waitSec:2,shrinkSec:2,radius:10,dps:50}];
    const m=new BrMatch({seed:8,botCount:4,zonePhases:phases});
    expect(m.zone.radius).toBe(44);
    const {events}=run(m,3,playerAt(0,40));
    expect(events.some(e=>e.type==='zone-phase'&&e.phase===1)).toBe(true);
    const r=m.step(0.1,playerAt(0,40));
    expect(m.zone.radius).toBeLessThan(44);
    // player far outside the shrinking ring takes zone dps
    run(m,3,playerAt(0,40));
    expect(m.zone.radius).toBeCloseTo(10,0);
    expect(m.step(0.1,playerAt(0,40)).playerZoneDps).toBe(50);
    expect(m.step(0.1,playerAt(m.zone.center.x,m.zone.center.z))
      .playerZoneDps).toBe(0);
    void r;
  });
  it('default phases end in a tiny high-dps ring',()=>{
    const last=BR_ZONE_PHASES.at(-1)!;
    expect(last.radius).toBeLessThanOrEqual(4);
    expect(last.dps).toBeGreaterThan(BR_ZONE_PHASES[0]!.dps);
    for(let i=1;i<BR_ZONE_PHASES.length;i++)
      expect(BR_ZONE_PHASES[i]!.radius)
        .toBeLessThan(BR_ZONE_PHASES[i-1]!.radius);
  });
  it('zone deaths credit The Dream Ring in the feed',()=>{
    const phases=[{waitSec:0.1,shrinkSec:0.1,radius:2,dps:500}];
    const m=new BrMatch({seed:4,botCount:3,zonePhases:phases});
    run(m,5,{pos:{x:0,z:0},alive:true});
    const zoneKills=m.killFeed().filter(e=>e.killerId==='zone');
    expect(zoneKills.length).toBeGreaterThan(0);
    expect(zoneKills[0]!.killerName).toBe('The Dream Ring');
  });
});

describe('BrBots Three wrapper (Dummies-shaped)',()=>{
  it('hitMeshes damage bots; update syncs meshes and emits shots',()=>{
    const br=new BrBots({seed:17,botCount:5,playerOperatorId:'ego'});
    expect(br.totalCount).toBe(5);
    expect(br.hitMeshes).toHaveLength(5);
    expect(br.aliveCount).toBe(5);
    const hit=br.hitMeshes[0]!;
    expect(br.isAlive(hit)).toBe(true);
    expect(br.damage(hit,9999,false,'pulse-rifle')).toBe(true);
    expect(br.isAlive(hit)).toBe(false);
    expect(br.aliveCount).toBe(4);
    const camera=new THREE.PerspectiveCamera();
    camera.position.set(0,2,40);
    let shots=0;
    for(let t=0;t<300;t++)
      shots+=br.update(0.1,t*0.1,new THREE.Vector3(0,1.4,34),camera).length;
    expect(shots).toBeGreaterThan(0);
    expect(br.positions().length).toBe(br.aliveCount);
    br.dispose();
    expect(br.hitMeshes).toHaveLength(0);
  });
  it('setPlayerDead locks placement and stops player targeting',()=>{
    const br=new BrBots({seed:23,botCount:4});
    expect(br.setPlayerDead()).toBe(5);
    const camera=new THREE.PerspectiveCamera();
    const shots=br.update(0.1,0,new THREE.Vector3(0,1.4,0),camera);
    expect(shots.every(s=>s.targetId!=='player')).toBe(true);
    expect(br.match.playerPlacement).toBe(5);
    br.dispose();
  });
});

describe('BR monument use (0.9 Phase 2)',()=>{
  const contractMatch=async(worldId:string,seed:number)=>{
    const {arenaContract}=await import('../worlds/monument');
    const {platformsFor,worldById}=await import('@dreamfall/content');
    const {solid}=await import('../worlds/physics');
    const c=arenaContract(worldId)!;
    const world=worldById(worldId);
    const solids=[
      ...world.blocks.map(([x,z,w,h,d])=>solid(x,z,w,d,0,h,'cover' as const)),
      ...platformsFor(worldId).map(pl=>solid(pl.x,pl.z,pl.w,pl.d,
        pl.bottom,pl.top,pl.kind==='wall'?'wall' as const:'platform' as const)),
    ];
    return new BrMatch({seed,solids,waypoints:c.waypoints,
      volumes:c.volumes,zoneAnchor:c.zoneAnchor,
      terrain:(x,z)=>worldId==='void'
        &&Math.hypot(x,z-2)<=11?-0.85:0});
  };
  it('clock bots enter the tower, ride the lift, reach high ground',async()=>{
    const m=await contractMatch('clock',99);
    let maxY=0;
    for(let t=0;t<240&&!m.finished;t+=0.1){
      m.step(0.1,{pos:{x:0,y:0.8,z:34},alive:true});
      for(const b of m.bots)if(b.alive)maxY=Math.max(maxY,b.pos.y);
    }
    expect(m.stats.doorEntries).toBeGreaterThan(0);
    expect(m.stats.liftRides+m.stats.bridgeCrossings).toBeGreaterThan(0);
    expect(maxY).toBeGreaterThan(4); // bridges / bell chamber height
  });
  it('void bots use the lake and climb toward the falls ledge',async()=>{
    const m=await contractMatch('void',123);
    let maxY=0,minY=0;
    for(let t=0;t<240&&!m.finished;t+=0.1){
      m.step(0.1,{pos:{x:0,y:0,z:34},alive:true});
      for(const b of m.bots)if(b.alive){
        maxY=Math.max(maxY,b.pos.y);minY=Math.min(minY,b.pos.y);
      }
    }
    expect(m.stats.lakeEntries).toBeGreaterThan(0);
    expect(minY).toBeLessThan(-0.3); // down in the lake basin
    expect(maxY).toBeGreaterThan(2.5); // up the waterfall platforms
  });
  it('late ring centres on the monument anchor',async()=>{
    const m=await contractMatch('clock',5);
    // fast-forward through zone phases with a harmless player
    for(let t=0;t<420&&m.zonePhase<4;t+=0.25)
      m.step(0.25,{pos:{x:0,y:8.6,z:0},alive:true});
    expect(m.zonePhase).toBeGreaterThanOrEqual(3);
    expect(Math.hypot(m.zone.center.x,m.zone.center.z)).toBeLessThan(6);
  });
});

describe('0.15 BR bot collision (swept, no wall tunnelling)',()=>{
  it('bots never end a step inside a solid, lag frames included',async()=>{
    const {solid,circleBlocked}=await import('../worlds/physics');
    const solids=[
      solid(0,0,30,1,0,6.4,'wall'),solid(0,20,1,24,0,6.4,'wall'),
      solid(-14,-12,12,1,0,6.4,'wall'),solid(16,-16,1,20,0,6.4,'wall'),
      solid(0,-30,24,1,0,6.4,'wall')];
    const m=new BrMatch({seed:7,solids});
    for(let t=0;t<120&&!m.finished;t+=0.1){
      m.step(0.1,{pos:{x:0,y:0,z:-38},alive:true});
      for(const b of m.bots)if(b.alive)
        expect(circleBlocked(b.pos,0.44,b.pos.y,solids),
          `${b.id} inside solid at ${b.pos.x.toFixed(1)},${b.pos.z.toFixed(1)}`)
          .toBe(false);
    }
  });
});
