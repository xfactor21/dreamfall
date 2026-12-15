import {describe,it,expect} from 'vitest';
import {OPERATORS} from '@dreamfall/content';
import {ENEMY_TYPES,enemyTypesForLevel,placementToSpawn} from './enemies';
import {LINEAR_LEVELS,CH1_GEARHEART_RUN,CH4_WONDERLAND,validateLinearLevel,
  toCampaignLevel,linearLevelByChapter} from './levels';
import {LinearDirector} from './director';
import {WAVE_MODE,MODE_TAXONOMY,arenaWave} from '../../gameplay/beta2';

describe('linear level data (mega upgrade A2/A3)',()=>{
  it('Ch1 Clock / Ch2 Void / Ch3 Burrow / Ch4 Wonderland all validate',()=>{
    expect(LINEAR_LEVELS.map(l=>l.chapter)).toEqual([1,2,3,4]);
    expect(LINEAR_LEVELS.map(l=>l.theme))
      .toEqual(['clock','void','burrow','wonderland']);
    for(const level of LINEAR_LEVELS)
      expect(validateLinearLevel(level),level.id).toEqual([]);
  });
  it('true linear: >115m routes, sections march north, stairs exist',()=>{
    for(const level of LINEAR_LEVELS){
      expect(level.start.z-level.finish.z).toBeGreaterThan(100);
      const zs=level.sections.map(s=>s.waypoint.z);
      for(let i=1;i<zs.length;i++)expect(zs[i-1]!-zs[i]!).toBeGreaterThanOrEqual(16);
      // elevation variety = stairs/decks, not a flat circled arena
      expect(Math.max(...level.sections.map(s=>s.waypoint.y)))
        .toBeGreaterThanOrEqual(2.6);
      expect(new Set(level.sections.map(s=>s.waypoint.y)).size)
        .toBeGreaterThanOrEqual(3);
    }
  });
  it('each level has 3 distinct enemy types, all placed, real skins',()=>{
    for(const level of LINEAR_LEVELS){
      const types=enemyTypesForLevel(level.id);
      expect(types).toHaveLength(3);
      const sigs=new Set(types.map(t=>[t.speedMul,t.fireIntervalMul,
        t.damageMul,t.preferredRange,t.health].join('/')));
      expect(sigs.size).toBe(3);
      for(const t of types){
        expect(OPERATORS.some(o=>o.id===t.operatorId),t.id).toBe(true);
        expect(t.assetId,t.id).toBeTruthy(); // GLB swap-ready
      }
    }
    expect(ENEMY_TYPES).toHaveLength(12);
  });
  it('Ch1 ends holding the Clocktower door; Ch4 frees Alice',()=>{
    const kinds=CH1_GEARHEART_RUN.sections.map(s=>s.kind);
    expect(kinds[kinds.length-1]).toBe('defend');
    expect(CH1_GEARHEART_RUN.sections.at(-1)!.durationSec).toBe(45);
    expect(CH1_GEARHEART_RUN.finish.label).toContain('Clocktower');
    const waves=CH1_GEARHEART_RUN.sections.at(-1)!.placements
      .map(p=>p.wave??0);
    expect(new Set(waves)).toEqual(new Set([0,1,2]));
    const finale=CH4_WONDERLAND.sections.at(-1)!;
    expect(finale.kind).toBe('charge');
    expect(finale.label).toContain('Alice');
    expect(finale.placements.some(p=>p.typeId==='red-queen')).toBe(true);
    expect(CH4_WONDERLAND.sections.map(s=>s.title)).toEqual([
      'Hall of Doors','Mushroom Forest','Mad Tea Party',
      'Croquet Court','Free Alice']);
  });
  it('objective variety across the campaign (unique missions)',()=>{
    const kinds=new Set(LINEAR_LEVELS.flatMap(l=>l.sections.map(s=>s.kind)));
    expect(kinds).toEqual(new Set(
      ['clear','resonant','defend','charge','collect','reach']));
    // no two chapters share the same objective sequence
    const seqs=LINEAR_LEVELS.map(l=>l.sections.map(s=>s.kind).join(','));
    expect(new Set(seqs).size).toBe(seqs.length);
  });
  it('Alice storyline threads every chapter',()=>{
    for(const level of LINEAR_LEVELS){
      const text=level.sections.flatMap(s=>[
        ...s.beats.enter.map(b=>b.line),
        ...(s.beats.complete??[]).map(b=>b.line)]).join(' ');
      expect(text,level.id).toContain('Alice');
    }
  });
  it('placementToSpawn carries archetype tuning into Dummies specs',()=>{
    const sp=placementToSpawn({typeId:'code-sniper',x:1,z:2});
    expect(sp.preferredRange).toBe(27);
    expect(sp.damageMul).toBeGreaterThan(2);
    expect(sp.operatorId).toBe('singer');
    expect(()=>placementToSpawn({typeId:'nope',x:0,z:0})).toThrow();
  });
  it('toCampaignLevel adapter: gates/beacons shape, wave-0 spawns only',()=>{
    for(const level of LINEAR_LEVELS){
      const adapted=toCampaignLevel(level);
      expect(adapted.kind).toBe('linear-ab');
      expect(adapted.arena).toBe(level.worldId);
      expect(adapted.objectives).toHaveLength(level.sections.length);
      adapted.objectives.forEach((obj,i)=>{
        const wave0=level.sections[i]!.placements
          .filter(p=>(p.wave??0)===0).length;
        expect(obj.spawns).toHaveLength(wave0);
      });
    }
    expect(linearLevelByChapter(4)!.id).toBe('ch4-wonderland');
  });
});

const input=(p:Partial<Parameters<LinearDirector['update']>[0]>={})=>({
  dtSec:0.1,playerPos:{x:0,z:55},alive:3,totalSpawned:3,
  resonantKills:0,shardsCollected:0,...p});
/** Drive a director through sections until `kind` (positions from data). */
function advanceTo(d:LinearDirector,kind:string){
  let guard=0;
  while(d.section.kind!==kind&&guard++<12){
    const s=d.section;
    if(s.trigger)d.update(input({playerPos:{x:s.trigger.x,z:s.trigger.z},alive:3}));
    d.update(input({playerPos:{x:s.waypoint.x,z:s.waypoint.z},alive:0,
      resonantKills:99,shardsCollected:99,dtSec:70}));
  }
  expect(d.section.kind).toBe(kind);
}

describe('LinearDirector',()=>{
  it('start emits enter beats + wave-0 spawns; clear advances + checkpoints',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    const start=d.start();
    expect(start[0]!.type).toBe('section-enter');
    if(start[0]!.type==='section-enter'){
      expect(start[0]!.placements).toHaveLength(3);
      expect(start[0]!.beats.length).toBeGreaterThan(0);
    }
    expect(d.start()).toEqual([]);
    expect(d.update(input({alive:1}))).toEqual([]);
    const events=d.update(input({alive:0}));
    expect(events.map(e=>e.type)).toEqual(['section-complete','section-enter']);
    expect(d.sectionIndex).toBe(1);
    expect(d.checkpoint).toEqual(CH1_GEARHEART_RUN.sections[1]!.checkpoint);
  });
  it('reach section completes on arrival, not on kills',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();d.update(input({alive:0})); // yard
    expect(d.section.kind).toBe('reach');
    expect(d.update(input({alive:0}))).toEqual([]); // kills alone: no
    const wp=d.section.waypoint;
    d.update(input({playerPos:{x:wp.x,z:wp.z},alive:3}));
    expect(d.section.kind).toBe('resonant');
  });
  it('resonant section cannot soft-lock (full clear also completes)',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();advanceTo(d,'resonant');
    expect(d.update(input({alive:2,resonantKills:1}))).toEqual([]);
    expect(d.progressLabel(input({alive:2,resonantKills:1})))
      .toBe('RESONANCE KILLS 1 / 2');
    d.update(input({alive:0,resonantKills:0}));
    expect(d.section.id).toBe('warden-stairs');
  });
  it('defense: hold timer only runs in the ring, trickle waves fire',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();advanceTo(d,'defend');
    const ring={x:d.section.waypoint.x,z:d.section.waypoint.z};
    let events=d.update(input({dtSec:20,playerPos:{x:0,z:55},alive:2}));
    expect(events.some(e=>e.type==='reinforcements'&&e.wave===1)).toBe(true);
    expect(d.holdProgressSec).toBe(0);
    expect(d.progressLabel(input({playerPos:ring}))).toBe('HOLD 0:00 / 0:45');
    events=d.update(input({dtSec:20,playerPos:ring,alive:4}));
    expect(events.some(e=>e.type==='reinforcements'&&e.wave===2)).toBe(true);
    events=d.update(input({dtSec:30,playerPos:ring,alive:2}));
    expect(events.map(e=>e.type)).toContain('level-complete');
    expect(d.finished).toBe(true);
    expect(d.update(input())).toEqual([]);
  });
  it('defense ends early when all waves spawned and cleared',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();advanceTo(d,'defend');
    d.update(input({dtSec:40,playerPos:{x:0,z:55},alive:3}));
    const events=d.update(input({dtSec:1,playerPos:{x:0,z:55},alive:0}));
    expect(events.map(e=>e.type)).toContain('level-complete');
  });
  it('ambush section: no spawns / no completion before the trigger',()=>{
    const d=new LinearDirector(linearLevelByChapter(3)!);
    d.start();
    d.update(input({alive:0})); // fern hollow
    expect(d.section.id).toBe('ambush-stairs');
    const trig=d.section.trigger!;
    expect(d.update(input({playerPos:{x:0,z:40},alive:0}))).toEqual([]);
    expect(d.progressLabel(input({playerPos:{x:0,z:40}})))
      .toContain('AMBUSH');
    const events=d.update(input({
      playerPos:{x:trig.x,z:trig.z},alive:3}));
    expect(events[0]!.type).toBe('triggered');
    if(events[0]!.type==='triggered')
      expect(events[0]!.placements).toHaveLength(3);
    const wp=d.section.waypoint;
    d.update(input({playerPos:{x:wp.x,z:wp.z},alive:0}));
    expect(d.section.id).toBe('shard-grove');
  });
  it('collect + charge sections complete on their own rules',()=>{
    const burrow=new LinearDirector(linearLevelByChapter(3)!);
    burrow.start();advanceTo(burrow,'collect');
    expect(burrow.update(input({shardsCollected:5}))).toEqual([]);
    burrow.update(input({shardsCollected:6}));
    expect(burrow.section.id).toBe('resonance-roots');

    const voidD=new LinearDirector(linearLevelByChapter(2)!);
    voidD.start();advanceTo(voidD,'charge');
    voidD.update(input({dtSec:10,playerPos:{x:0,z:55}})); // outside ring
    expect(voidD.holdProgressSec).toBe(0);
    const wp=voidD.section.waypoint;
    const events=voidD.update(input({dtSec:30,
      playerPos:{x:wp.x,z:wp.z}}));
    expect(events.map(e=>e.type)).toContain('level-complete');
  });
  it('Wonderland finale: charge frees Alice under Queen attack',()=>{
    const d=new LinearDirector(CH4_WONDERLAND);
    d.start();advanceTo(d,'charge');
    expect(d.section.id).toBe('free-alice');
    const wp=d.section.waypoint;
    const events=d.update(input({dtSec:25,playerPos:{x:wp.x,z:wp.z},alive:5}));
    expect(events.map(e=>e.type)).toContain('level-complete');
  });
  it('death resets only the current section',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();
    d.update(input({alive:0}));
    d.update(input({dtSec:10,alive:2}));
    const events=d.resetSection();
    expect(d.sectionIndex).toBe(1);
    expect(d.sectionElapsedSec).toBe(0);
    expect(events[0]!.type).toBe('section-enter');
  });
});

describe('waves reclassified as Practice',()=>{
  it('taxonomy: campaign + BR headline, waves practice',()=>{
    expect(WAVE_MODE.kind).toBe('practice');
    expect(WAVE_MODE.headline).toBe(false);
    expect(MODE_TAXONOMY.filter(m=>m.headline).map(m=>m.id))
      .toEqual(['campaign-linear','battle-royale']);
    expect(arenaWave(1).totalEnemies).toBe(5);
    expect(arenaWave(5).rewardCoins).toBeGreaterThan(arenaWave(4).rewardCoins);
  });
});
