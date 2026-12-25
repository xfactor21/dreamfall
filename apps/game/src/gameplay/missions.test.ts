import {describe,it,expect,beforeAll} from 'vitest';
import {worldById} from '@dreamfall/content';
import {SECTION_MISSIONS,PHASE_MISSIONS,SECRET_PATHS,MissionTracker,
  MISSION_DIRECTOR_KIND,missionFor,secretsForLevel,secretPickupId}
  from './missions';
import {LINEAR_LEVELS,validateLinearLevel} from '../worlds/linear/levels';
import {LinearDirector} from '../worlds/linear/director';
import {gateZBetween,campaignBranchTopology,topologyIsLinear}
  from '../worlds/linear/topology';
import {buildLinearMap} from '../worlds/linear/map';
import {circleBlocked} from '../worlds/physics';

describe('0.17 section missions (unique per section/level)',()=>{
  it('every section + monument phase has exactly one mission',()=>{
    for(const level of LINEAR_LEVELS){
      expect(validateLinearLevel(level),level.id).toEqual([]);
      for(const s of level.sections){
        const mn=missionFor(level.id,s.id);
        expect(mn,`${level.id}/${s.id}`).toBeTruthy();
        // mission verb is wired to the director kind that gates it
        expect(MISSION_DIRECTOR_KIND[mn!.kind],mn!.title).toBe(s.kind);
        expect(mn!.puzzle.length).toBeGreaterThan(30);
        expect(mn!.envAssets.length).toBeGreaterThanOrEqual(3);
        for(const ph of s.phases??[])
          expect(PHASE_MISSIONS.some(p=>p.levelId===level.id
            &&p.sectionId===s.id&&p.phaseId===ph.id),
            `${level.id}/${s.id}/${ph.id}`).toBe(true);
      }
    }
    expect(SECTION_MISSIONS).toHaveLength(25); // +Crooked Gearworks 0.24.13
    expect(PHASE_MISSIONS).toHaveLength(18);
    // titles unique campaign-wide; no chapter repeats a mission verb
    // sequence (less uniform than clear/monument/clear/finale)
    expect(new Set(SECTION_MISSIONS.map(m=>m.title)).size).toBe(25);
    const seqs=LINEAR_LEVELS.map(l=>l.sections
      .map(s=>missionFor(l.id,s.id)!.kind).join(','));
    expect(new Set(seqs).size).toBe(seqs.length);
    const kinds=new Set(SECTION_MISSIONS.map(m=>m.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(9);
  });
  it('wave elimination is larger and actually waved; bosses have adds',()=>{
    for(const mn of SECTION_MISSIONS){
      const level=LINEAR_LEVELS.find(l=>l.id===mn.levelId)!;
      const s=level.sections.find(x=>x.id===mn.sectionId)!;
      const waves=new Set(s.placements.map(p=>p.wave??0));
      if(mn.kind==='wave-elimination'){
        expect(waves.size,mn.title).toBeGreaterThanOrEqual(3);
        expect(s.placements.length,mn.title).toBeGreaterThanOrEqual(8);
        expect(s.trickleIntervalSec).toBeGreaterThan(0);
      }
      if(mn.kind==='boss-duel')
        expect(s.placements.length,mn.title).toBeGreaterThanOrEqual(3);
      if(mn.kind==='destroy-targets'||mn.kind==='sequence-puzzle'
        ||mn.kind==='door-riddle'){
        expect(mn.targets,mn.title).toHaveLength(s.need!);
        expect(new Set(mn.targets!.map(t=>t.id)).size).toBe(s.need);
        for(const tg of mn.targets!){
          expect(Math.abs(tg.x)).toBeLessThanOrEqual(20);
          // targets sit in their section zone (south of its gate)
          const idx=level.sections.indexOf(s);
          const next=level.sections[idx+1];
          if(next)expect(tg.z).toBeGreaterThan(gateZBetween(s,next));
        }
        if(mn.kind==='sequence-puzzle'){
          // taught order = rising height, strictly
          const ys=mn.targets!.map(t=>t.y);
          for(let i=1;i<ys.length;i++)expect(ys[i]!).toBeGreaterThan(ys[i-1]!);
        }
      }
    }
    // at least one wave-elimination + one puzzle mission per campaign
    expect(SECTION_MISSIONS.filter(m=>m.kind==='wave-elimination'))
      .toHaveLength(4); // 0.24.15 hall became door-riddle
    expect(SECTION_MISSIONS.filter(m=>m.kind==='door-riddle'))
      .toHaveLength(1);
    expect(SECTION_MISSIONS.filter(m=>m.kind==='seam-untie'))
      .toHaveLength(1);
    expect(SECTION_MISSIONS.filter(m=>m.kind==='sequence-puzzle'))
      .toHaveLength(2);
    expect(SECTION_MISSIONS.filter(m=>m.kind==='destroy-targets'))
      .toHaveLength(1);
  });
  it('director: multi-wave clear cannot be skipped by clearing fast',()=>{
    const level=LINEAR_LEVELS[0]!; // gear yard: 3 waves, trickle 18s
    const d=new LinearDirector(level);d.start();
    const input=(p:object)=>({dtSec:0.1,playerPos:{x:0,z:55},alive:0,
      totalSpawned:3,resonantKills:0,shardsCollected:0,...p});
    // wave 0 dead instantly: section must NOT complete
    expect(d.update(input({}))).toEqual([]);
    expect(d.progressLabel(input({}))).toContain('WAVE 1 / 3');
    const ev1=d.update(input({dtSec:19,alive:3,totalSpawned:6}));
    expect(ev1.some(e=>e.type==='reinforcements'&&e.wave===1)).toBe(true);
    expect(d.update(input({alive:0,totalSpawned:6}))).toEqual([]);
    const ev2=d.update(input({dtSec:19,alive:3,totalSpawned:9}));
    expect(ev2.some(e=>e.type==='reinforcements'&&e.wave===2)).toBe(true);
    const done=d.update(input({alive:0,totalSpawned:9}));
    expect(done.map(e=>e.type)).toContain('section-complete');
  });
  it('director: sequence/destroy complete on objective hits only',()=>{
    const level=LINEAR_LEVELS[1]!; // glyph causeway sequence
    const d=new LinearDirector(level);d.start();
    const input=(p:object)=>({dtSec:0.1,playerPos:{x:0,z:55},alive:0,
      totalSpawned:3,resonantKills:0,shardsCollected:0,...p});
    expect(d.section.kind).toBe('sequence');
    expect(d.update(input({objectiveHits:2}))).toEqual([]); // kills: no
    expect(d.progressLabel(input({objectiveHits:2})))
      .toBe('◆ SEQUENCE 2 / 3');
    d.update(input({objectiveHits:3}));
    expect(d.section.id).toBe('codefall-lake-waterfall');
  });
  it('MissionTracker: wrong order rejected, never spent, no soft-lock',()=>{
    const targets=missionFor('ch2-codefall-run','glyph-causeway')!.targets!;
    const tr=new MissionTracker();tr.reset(targets,true);
    expect(tr.recordHit(targets[1]!.id))
      .toMatchObject({accepted:false,nextLabel:'LOW GLYPH'});
    expect(tr.hits).toBe(0);
    expect(tr.recordHit(targets[0]!.id).accepted).toBe(true);
    expect(tr.recordHit(targets[0]!.id).accepted).toBe(false); // dupe
    expect(tr.recordHit(targets[2]!.id).accepted).toBe(false);
    expect(tr.recordHit(targets[1]!.id).accepted).toBe(true);
    expect(tr.recordHit(targets[2]!.id))
      .toMatchObject({accepted:true,complete:true});
    expect(tr.progressLabel()).toBe('SEQUENCE 3 / 3');
    // destroy: any order
    const dt=missionFor('ch5-loom-of-echoes','atelier-gardens')!.targets!;
    const tr2=new MissionTracker();tr2.reset(dt,false);
    expect(tr2.recordHit(dt[2]!.id).accepted).toBe(true);
    expect(tr2.recordHit(dt[0]!.id).accepted).toBe(true);
    expect(tr2.recordHit(dt[1]!.id).complete).toBe(true);
  });
});

describe('0.17 secret paths',()=>{
  it('two per chapter, in-zone, varied entrances, branch topology',()=>{
    expect(SECRET_PATHS).toHaveLength(12);
    const entrances=new Set(SECRET_PATHS.map(s=>s.entrance));
    expect(entrances).toEqual(new Set(
      ['side-door','puzzle-door','diagonal-ledge','vertical-ledge']));
    for(const level of LINEAR_LEVELS){
      const secrets=secretsForLevel(level.id);
      expect(secrets,level.id).toHaveLength(2);
      const topo=campaignBranchTopology(level);
      expect(topologyIsLinear(topo),level.id).toBe(true);
      for(const secret of secrets){
        const idx=level.sections.findIndex(s=>s.id===secret.sectionId);
        expect(idx,secret.id).toBeGreaterThanOrEqual(0);
        const s=level.sections[idx]!;
        expect(missionFor(level.id,s.id)!.secretId).toBe(secret.id);
        // reward + entrance inside the section zone: south of the
        // divider gate to the next section (never a gate bypass)
        const next=level.sections[idx+1];
        if(next){
          expect(secret.reward.z,secret.id)
            .toBeGreaterThan(gateZBetween(s,next));
          expect(secret.entrancePos.z,secret.id)
            .toBeGreaterThan(gateZBetween(s,next));
        }
        expect(Math.abs(secret.reward.x)).toBeLessThanOrEqual(19.5);
        expect(secret.unlockable.amount).toBeGreaterThan(0);
        // branch + rejoin edges exist for this secret
        expect(topo.edges.some(e=>e.to===secret.id)).toBe(true);
        expect(topo.edges.some(e=>e.from===secret.id
          &&e.kind==='rejoin'&&e.to===secret.sectionId)).toBe(true);
      }
    }
  });
});

// Built-map geometry: side doors are real gaps, puzzle doors are
// shootable cover, secret caches + targets exist and are standable.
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

describe('0.17 built-map kit (Ch2 sequence + Ch5 destroy)',()=>{
  for(const chapter of [2,5]){
    it(`ch${chapter}: targets, secret caches, doors, ledges built`,()=>{
      const level=LINEAR_LEVELS[chapter-1]!;
      const built=buildLinearMap(worldById(level.worldId),level);
      const solids=built.solids!,terrain=built.terrain!;
      // mission targets are shootable colliders with objective keys
      const targets=built.colliders.filter(
        c=>c.userData.monumentObjective==='mission-target');
      const want=SECTION_MISSIONS.filter(m=>m.levelId===level.id)
        .flatMap(m=>m.targets??[]);
      expect(targets.map(c=>c.userData.objectiveKey).sort())
        .toEqual(want.map(t=>t.id).sort());
      // secret caches: one-time pickups, standable at their height
      for(const secret of secretsForLevel(level.id)){
        const pk=built.pickups!.find(
          p=>p.id===secretPickupId(secret.id));
        expect(pk,secret.id).toBeTruthy();
        expect(pk!.kind).toBe(secret.unlockable.kind);
        expect(pk!.amount).toBe(secret.unlockable.amount);
        expect(pk!.respawnSec).toBeGreaterThan(9000);
        const feetY=secret.reward.y>0?secret.reward.y
          :terrain(secret.reward.x,secret.reward.z);
        expect(circleBlocked(secret.reward,0.42,feetY,solids),
          `${secret.id} reward inside solid`).toBe(false);
        if(secret.entrance==='puzzle-door'){
          // shootable cover fills the partition gap at the entrance
          const door=built.destructibles!.find(d=>d.kind==='cover'
            &&Math.hypot(d.x-secret.entrancePos.x,
              d.z-secret.entrancePos.z)<0.6);
          expect(door,`${secret.id} puzzle door`).toBeTruthy();
          const res=built.damageDestructible!(door!.id,9999);
          expect(res!.result).toBe('fallen');
        }
        if(secret.entrance==='side-door'){
          // the door gap itself is walkable (no partition solid)
          const feet=terrain(secret.entrancePos.x,secret.entrancePos.z);
          expect(circleBlocked(secret.entrancePos,0.42,feet,solids),
            `${secret.id} side door blocked`).toBe(false);
        }
      }
      // jump-stack + finale-ledge matter pads exist
      expect(built.pickups!.some(
        p=>p.id===`ch${chapter}-jumpstack-matter`)).toBe(true);
      expect(built.pickups!.some(
        p=>p.id===`ch${chapter}-finale-ledge-matter`)).toBe(true);
      // destructible/utilizable variety beyond the old pillar
      const kinds=new Set(built.destructibles!.map(d=>d.kind));
      for(const k of ['pillar','barrel','crystal','cover','hanging',
          'switch'] as const)
        expect(kinds.has(k),`${level.id} missing ${k}`).toBe(true);
    });
  }
});
