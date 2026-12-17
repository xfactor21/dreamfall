import {describe,it,expect} from 'vitest';
import {OPERATORS} from '@dreamfall/content';
import {ENEMY_TYPES,enemyTypesForLevel,placementToSpawn,
  cheshireVariant} from './enemies';
import {LINEAR_LEVELS,CH1_GEARHEART_RUN,CH4_WONDERLAND,validateLinearLevel,
  toCampaignLevel,linearLevelByChapter} from './levels';
import {LinearDirector} from './director';
import {WAVE_MODE,MODE_TAXONOMY,arenaWave} from '../../gameplay/beta2';

describe('linear level data (mega upgrade A2/A3)',()=>{
  it('all six chapters validate (0.9 monumental redesign)',()=>{
    expect(LINEAR_LEVELS.map(l=>l.chapter)).toEqual([1,2,3,4,5,6]);
    expect(LINEAR_LEVELS.map(l=>l.theme))
      .toEqual(['clock','void','burrow','wonderland','weave','monolith']);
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
      // Ch.4 carries extra types (Neon Royal Teapot + Mad Hatter).
      expect(types).toHaveLength(level.chapter===4?5:3);
      const sigs=new Set(types.map(t=>[t.speedMul,t.fireIntervalMul,
        t.damageMul,t.preferredRange,t.health].join('/')));
      expect(sigs.size).toBe(types.length);
      for(const t of types){
        expect(OPERATORS.some(o=>o.id===t.operatorId),t.id).toBe(true);
        expect(t.assetId,t.id).toBeTruthy(); // GLB swap-ready
      }
    }
    expect(ENEMY_TYPES).toHaveLength(20);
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
    expect(finale.kind).toBe('monument');
    expect(finale.label).toContain('Alice');
    expect(finale.phases?.map(ph=>ph.kind)).toEqual(['charge','clear','charge']);
    const queen=finale.placements.find(p=>p.typeId==='red-queen');
    expect(queen?.boss).toBe(true);
    expect(CH4_WONDERLAND.sections.map(s=>s.title)).toEqual([
      'Hall of Doors','Mushroom Forest','Mad Tea Party',
      "The Red Queen's Castle"]);
  });
  it('objective variety across the campaign (unique missions)',()=>{
    const kinds=new Set(LINEAR_LEVELS.flatMap(l=>[
      ...l.sections.map(s=>s.kind),
      ...l.sections.flatMap(s=>s.phases?.map(ph=>ph.kind)??[])]));
    expect(kinds).toEqual(new Set(
      ['clear','resonant','defend','charge','collect','reach','monument','destroy']));
    // no two chapters share the same objective sequence
    const seqs=LINEAR_LEVELS.map(l=>l.sections.map(s=>s.kind==='monument'
      ?`monument(${s.phases?.map(ph=>ph.kind).join('/')})`:s.kind).join(','));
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
    const warden=placementToSpawn({typeId:'husk-brute',x:0,z:-68,
      boss:true,scale:1.9,assetId:'monolith-warden',health:950});
    expect(warden).toMatchObject({boss:true,scale:1.9,
      enemyId:'monolith-warden',health:950});
    expect(()=>placementToSpawn({typeId:'nope',x:0,z:0})).toThrow();
  });
  it('Ch4 Cheshire A/B split: half stock, half HQ, same stats/areas',()=>{
    const placements=CH4_WONDERLAND.sections
      .flatMap(s=>s.placements).filter(p=>p.typeId==='cheshire-drone');
    expect(placements).toHaveLength(8);
    const stock=placements.filter(p=>p.assetId==='cheshire-drone');
    const hq=placements.filter(p=>p.assetId==='cheshire-hq');
    expect(stock).toHaveLength(4);
    expect(hq).toHaveLength(4);
    expect(stock.every(p=>p.label==='CHESHIRE · STOCK')).toBe(true);
    expect(hq.every(p=>p.label==='CHESHIRE · HQ')).toBe(true);
    // Same archetype tuning either way — mesh/label only.
    const tuning=(p:typeof placements[number])=>{
      const sp=placementToSpawn(p);
      return [sp.health,sp.speedMul,sp.fireIntervalMul,sp.damageMul,
        sp.aggroMul,sp.preferredRange,sp.scale,sp.motion,sp.label];
    };
    expect(tuning(stock[0]!)).toEqual(
      [...tuning(hq[0]!).slice(0,8),'CHESHIRE · STOCK']);
    expect(cheshireVariant(8).assetId).toBe('cheshire-drone');
    expect(cheshireVariant(9).assetId).toBe('cheshire-hq');
  });
  it('Ch4 teapot spawns near the start beside the Card Knights',()=>{
    const first=CH4_WONDERLAND.sections[0]!;
    const teapot=first.placements
      .find(p=>p.typeId==='neon-royal-teapot');
    expect(teapot).toBeTruthy();
    expect(teapot!.label).toBe('NEON ROYAL TEAPOT');
    const knights=first.placements.filter(p=>p.typeId==='card-knight');
    expect(knights.length).toBeGreaterThanOrEqual(2);
    for(const k of knights)
      expect(Math.hypot(k.x-teapot!.x,k.z-teapot!.z)).toBeLessThan(9);
    const sp=placementToSpawn(teapot!);
    expect(sp.enemyId).toBe('neon-royal-teapot');
    expect(sp.motion).toBe('hover');
    // Regression (Dec 16): 'reach' completes on entering the door ring
    // and the section despawns — the teapot must be met BEFORE that
    // ring, i.e. south of waypoint.z + radius on the approach.
    expect(teapot!.z).toBeGreaterThan(
      first.waypoint.z+first.waypoint.radius);
  });
  it('Ch4 Mad Hatter actually spawns at the tea table (wave 0)',()=>{
    const tea=CH4_WONDERLAND.sections
      .find(s=>s.id==='mad-tea-party')!;
    const hatter=tea.placements.find(p=>p.typeId==='mad-hatter');
    expect(hatter).toBeTruthy();
    expect(hatter!.wave??0).toBe(0);
    expect(hatter!.label).toBe('MAD HATTER');
    // At the defend ring, so he is in view the moment the section starts.
    expect(Math.hypot(hatter!.x-tea.waypoint.x,
      hatter!.z-tea.waypoint.z)).toBeLessThanOrEqual(tea.waypoint.radius);
    const sp=placementToSpawn(hatter!);
    expect(sp.enemyId).toBe('mad-hatter-brute'); // HatterBrain rig id
    expect(sp.health).toBeGreaterThan(300);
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
  while(d.section.kind!==kind&&guard++<24){
    const s=d.section;
    if(s.trigger)d.update(input({playerPos:{x:s.trigger.x,z:s.trigger.z},alive:3}));
    const wp=d.monumentPhase?.waypoint??s.waypoint;
    d.update(input({playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:0,
      resonantKills:99,shardsCollected:99,objectiveHits:99,dtSec:70}));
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
    const d=new LinearDirector(linearLevelByChapter(4)!);
    d.start();
    expect(d.section.kind).toBe('reach');
    expect(d.update(input({alive:0}))).toEqual([]); // kills alone: no
    const wp=d.section.waypoint;
    d.update(input({playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:3}));
    expect(d.section.id).toBe('mushroom-forest');
  });
  it('resonant section cannot soft-lock (full clear also completes)',()=>{
    const d=new LinearDirector(linearLevelByChapter(3)!);
    d.start();advanceTo(d,'resonant');
    expect(d.update(input({alive:2,resonantKills:1}))).toEqual([]);
    expect(d.progressLabel(input({alive:2,resonantKills:1})))
      .toBe('RESONANCE KILLS 1 / 3');
    d.update(input({alive:0,resonantKills:0}));
    expect(d.section.id).toBe('mother-guardian');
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
  it('monument ambush: Hollow Elder phases gate on clear/reach/defend',()=>{
    const d=new LinearDirector(linearLevelByChapter(3)!);
    d.start();
    d.update(input({alive:0})); // fern hollow
    expect(d.section.id).toBe('hollow-elder');
    expect(d.monumentPhase?.id).toBe('root-cathedral');
    expect(d.checkpoint).toEqual({x:0,z:26,y:0});
    expect(d.update(input({alive:2}))).toEqual([]);
    d.update(input({alive:0}));
    expect(d.monumentPhase?.id).toBe('canopy-crossing');
    // trunk floor under the canopy does not complete the crossing
    d.update(input({playerPos:{x:0,z:-18,y:0},alive:3}));
    expect(d.monumentPhase?.id).toBe('canopy-crossing');
    d.update(input({playerPos:{x:0,z:-18,y:8},alive:3}));
    expect(d.monumentPhase?.id).toBe('heart-spore');
    const wp=d.monumentPhase!.waypoint;
    d.update(input({dtSec:45,playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:3}));
    expect(d.section.id).toBe('resonance-roots');
  });
  it('collect + charge sections complete on their own rules',()=>{
    const loom=new LinearDirector(linearLevelByChapter(5)!);
    loom.start();loom.update(input({alive:0})); // atelier gardens
    expect(loom.section.id).toBe('loom-of-echoes');
    expect(loom.monumentPhase?.id).toBe('weave-crossing');
    expect(loom.update(input({shardsCollected:2,alive:3}))).toEqual([]);
    loom.update(input({shardsCollected:3,alive:3}));
    expect(loom.monumentPhase?.id).toBe('shuttle-ride');
    loom.update(input({playerPos:{x:0,z:-19,y:5},alive:3}));
    expect(loom.monumentPhase?.id).toBe('echo-statues');
    expect(loom.update(input({objectiveHits:2,alive:3}))).toEqual([]);
    loom.update(input({objectiveHits:3,alive:3}));
    expect(loom.section.id).toBe('echo-gallery');

    const voidD=new LinearDirector(linearLevelByChapter(2)!);
    voidD.start();advanceTo(voidD,'charge');
    voidD.update(input({dtSec:10,playerPos:{x:0,z:55}})); // outside ring
    expect(voidD.holdProgressSec).toBe(0);
    const wp=voidD.section.waypoint;
    const events=voidD.update(input({dtSec:30,
      playerPos:{x:wp.x,z:wp.z}}));
    expect(events.map(e=>e.type)).toContain('level-complete');
  });
  it('Wonderland finale: castle monument phases free Alice',()=>{
    const d=new LinearDirector(CH4_WONDERLAND);
    d.start();advanceTo(d,'monument');
    expect(d.section.id).toBe('red-queen-castle');
    expect(d.monumentPhase?.id).toBe('drawbridge');
    let wp=d.monumentPhase!.waypoint;
    d.update(input({dtSec:15,playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:3}));
    expect(d.monumentPhase?.id).toBe('courtyard');
    d.update(input({alive:0}));
    expect(d.monumentPhase?.id).toBe('great-hall');
    wp=d.monumentPhase!.waypoint;
    const events=d.update(input({dtSec:25,
      playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:5}));
    expect(events.map(e=>e.type)).toContain('level-complete');
  });
  it('Black Door: climb → seal crystals → threshold → Warden',()=>{
    const d=new LinearDirector(linearLevelByChapter(6)!);
    d.start();d.update(input({alive:0})); // shattered approach
    expect(d.section.id).toBe('black-door-climb');
    expect(d.monumentPhase?.id).toBe('shard-climb');
    d.update(input({playerPos:{x:0,z:-13,y:0},alive:3}));
    expect(d.monumentPhase?.id).toBe('shard-climb');
    d.update(input({playerPos:{x:0,z:-13,y:10.4},alive:3}));
    expect(d.monumentPhase?.id).toBe('seal-crystals');
    expect(d.update(input({objectiveHits:2,alive:3}))).toEqual([]);
    d.update(input({objectiveHits:3,alive:3}));
    expect(d.monumentPhase?.id).toBe('threshold');
    d.update(input({alive:0}));
    expect(d.section.id).toBe('broken-ring');
    d.update(input({alive:0}));
    expect(d.section.id).toBe('monolith-warden');
    const boss=d.section.placements.find(pl=>pl.boss);
    expect(boss).toMatchObject({typeId:'husk-brute',scale:1.9,
      assetId:'monolith-warden'});
  });
  it('death resets only the current section',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();
    d.update(input({alive:0}));
    d.update(input({dtSec:10,alive:2}));
    const events=d.resetSection();
    expect(d.sectionIndex).toBe(1);
    expect(d.monumentPhaseIndex).toBe(0);
    expect(d.sectionElapsedSec).toBe(0);
    expect(events[0]!.type).toBe('section-enter');
  });
});

describe('monument composite gates (0.9 Phase 2)',()=>{
  it('Ch1 clocktower: clear hall → climb → bell ×3, checkpoints move',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();d.update(input({alive:0})); // gear yard
    expect(d.section.id).toBe('gearheart-clocktower');
    expect(d.monumentPhase?.id).toBe('gear-hall');
    expect(d.checkpoint).toEqual({x:0,z:30,y:0}); // threshold
    // hall not clear: no advance
    expect(d.update(input({alive:2}))).toEqual([]);
    let ev=d.update(input({alive:0}));
    expect(ev.map(e=>e.type)).toContain('monument-phase');
    expect(d.monumentPhase?.id).toBe('gear-lift-climb');
    expect(d.checkpoint).toEqual({x:0,z:8,y:0});
    // walking the hall floor under the deck does NOT complete the climb
    d.update(input({playerPos:{x:0,z:-17,y:0},alive:3}));
    expect(d.monumentPhase?.id).toBe('gear-lift-climb');
    ev=d.update(input({playerPos:{x:0,z:-17,y:4.2},alive:3}));
    expect(ev.map(e=>e.type)).toContain('monument-phase');
    expect(d.monumentPhase?.id).toBe('bell-chamber');
    expect(d.checkpoint).toEqual({x:0,z:-17,y:4.2}); // summit-side
    // killing the swarm does not skip the bell; 2 strikes is not enough
    d.update(input({alive:0,objectiveHits:2}));
    expect(d.section.id).toBe('gearheart-clocktower');
    expect(d.progressLabel(input({objectiveHits:2}))).toContain('BELL 2 / 3');
    d.update(input({alive:0,objectiveHits:3}));
    expect(d.section.id).toBe('warden-stairs');
  });
  it('Ch2 lake/waterfall: collect → climb → pylon charge',()=>{
    const d=new LinearDirector(linearLevelByChapter(2)!);
    d.start();d.update(input({alive:0})); // causeway
    expect(d.section.id).toBe('codefall-lake-waterfall');
    expect(d.monumentPhase?.id).toBe('code-lake');
    d.update(input({shardsCollected:4,alive:3}));
    expect(d.monumentPhase?.id).toBe('code-lake');
    d.update(input({shardsCollected:5,alive:3}));
    expect(d.monumentPhase?.id).toBe('waterfall-climb');
    // lake floor under the summit does not complete the climb
    d.update(input({playerPos:{x:0,z:-14,y:-0.9},alive:3}));
    expect(d.monumentPhase?.id).toBe('waterfall-climb');
    d.update(input({playerPos:{x:0,z:-14,y:11},alive:3}));
    expect(d.monumentPhase?.id).toBe('summit-pylon');
    expect(d.checkpoint).toEqual({x:0,z:-14,y:11});
    d.update(input({dtSec:10,playerPos:{x:0,z:20,y:0},alive:3}));
    expect(d.holdProgressSec).toBe(0); // outside ring: paused
    d.update(input({dtSec:16,playerPos:{x:0,z:-14,y:11},alive:3}));
    expect(d.section.id).toBe('null-gate');
  });
  it('monument is main section in every chapter (final only Ch4)',()=>{
    for(const level of LINEAR_LEVELS){
      const monuments=level.sections.filter(s=>s.kind==='monument');
      expect(monuments,level.id).toHaveLength(1);
      const mi=level.sections.findIndex(s=>s.kind==='monument');
      expect(mi,level.id).toBeGreaterThan(0);
      if(level.chapter===4)expect(mi).toBe(level.sections.length-1);
      else expect(mi).toBeLessThan(level.sections.length-1);
      expect(monuments[0]!.phases).toHaveLength(3);
      expect(monuments[0]!.parTimeSec/level.parTimeSec)
        .toBeGreaterThanOrEqual(0.35);
      expect(validateLinearLevel(level)).toEqual([]);
    }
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
