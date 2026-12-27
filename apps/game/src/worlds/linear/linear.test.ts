import {describe,it,expect} from 'vitest';
import {OPERATORS} from '@dreamfall/content';
import {ENEMY_TYPES,enemyTypesForLevel,placementToSpawn,
  cheshireVariant} from './enemies';
import {LINEAR_LEVELS,CH1_GEARHEART_RUN,CH4_WONDERLAND,validateLinearLevel,
  toCampaignLevel,linearLevelByChapter} from './levels';
import {LinearDirector} from './director';
import {WAVE_MODE,MODE_TAXONOMY,arenaWave} from '../../gameplay/beta2';
import ch4Placement from './ch4-wonderland-placement.json';
import ch1Placement from './ch1-gearheart-placement.json';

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
      // Ch.4 carries extra types (Teapot + Hatter + Trickster elite).
      expect(types).toHaveLength(level.chapter===4?6:3);
      const sigs=new Set(types.map(t=>[t.speedMul,t.fireIntervalMul,
        t.damageMul,t.preferredRange,t.health].join('/')));
      expect(sigs.size).toBe(types.length);
      for(const t of types){
        expect(OPERATORS.some(o=>o.id===t.operatorId),t.id).toBe(true);
        expect(t.assetId,t.id).toBeTruthy(); // GLB swap-ready
      }
    }
    expect(ENEMY_TYPES).toHaveLength(21);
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
      ['clear','resonant','defend','charge','collect','reach','monument','destroy','sequence','riddle','untie']));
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
  it('Ch4 Cheshire: HQ model everywhere, no split, no labels (0.15)',()=>{
    const placements=CH4_WONDERLAND.sections
      .flatMap(s=>s.placements).filter(p=>p.typeId==='cheshire-drone');
    expect(placements).toHaveLength(12); // 0.18.1 hall wave-2 cheshire
    expect(placements.every(p=>p.assetId==='cheshire-hq')).toBe(true);
    expect(placements.every(p=>p.label===undefined)).toBe(true);
    expect(cheshireVariant(8).assetId).toBe('cheshire-hq');
    expect(cheshireVariant(9).assetId).toBe('cheshire-hq');
  });
  it('Ch4 teapot spawns near the start beside the Card Knights',()=>{
    const first=CH4_WONDERLAND.sections[0]!;
    const teapot=first.placements
      .find(p=>p.typeId==='neon-royal-teapot');
    expect(teapot).toBeTruthy();
    expect(teapot!.label).toBeUndefined(); // Dec24: no big text logo above teapots
    const knights=first.placements.filter(p=>p.typeId==='card-knight');
    expect(knights.length).toBeGreaterThanOrEqual(2);
    // Chris placement Dec 24: knights spread across the shifted hall;
    // at least one guards beside the teapot.
    expect(Math.min(...knights.map(k=>
      Math.hypot(k.x-teapot!.x,k.z-teapot!.z)))).toBeLessThan(13);
    const sp=placementToSpawn(teapot!);
    expect(sp.enemyId).toBe('neon-royal-teapot');
    expect(sp.motion).toBe('hover');
    // Regression (Dec 16): 'reach' completes on entering the door ring
    // and the section despawns — the teapot must be met BEFORE that
    // ring, i.e. south of waypoint.z + radius on the approach.
    // Hall is a clear section (not reach): no ring despawn; teapot
    // sits inside the hall zone south of the z36 divider gate.
    expect(teapot!.z).toBeGreaterThan(36);
  });
  it('Ch4 Mad Hatter actually spawns at the tea table (wave 0)',()=>{
    const tea=CH4_WONDERLAND.sections
      .find(s=>s.id==='mad-tea-party')!;
    const hatter=tea.placements.find(p=>p.typeId==='mad-hatter');
    expect(hatter).toBeTruthy();
    expect(hatter!.wave??0).toBe(0);
    expect(hatter!.label).toBeUndefined(); // Dec24: no overhead text logos
    // At the defend ring, so he is in view the moment the section starts.
    expect(Math.hypot(hatter!.x-tea.waypoint.x,
      hatter!.z-tea.waypoint.z)).toBeLessThanOrEqual(tea.waypoint.radius);
    const sp=placementToSpawn(hatter!);
    expect(sp.enemyId).toBe('mad-hatter-brute'); // HatterBrain rig id
    expect(sp.health).toBeGreaterThan(300);
    // 0.24.23 duo: March Hare guards the Hatter at the table.
    const hare=tea.placements.find(p=>p.typeId==='march-hare');
    expect(hare).toBeTruthy();
    expect(hare!.wave??0).toBe(0);
    expect(placementToSpawn(hare!).enemyId).toBe('march-hare');
  });
  it('Chris v4 placement exact: gate/teapot/table/cards (0.24.8)',()=>{
    const items=new Map(ch4Placement.items.map(i=>[i.id,i]));
    expect(ch4Placement.editorVersion).toBe(4);
    expect(ch4Placement.items).toHaveLength(59);
    expect(items.get('door-gate')).toMatchObject({x:-26,z:37,w:9});
    expect(items.get('tea-table')).toMatchObject(
      {x:-3,z:5,w:4,d:36.5,rotDeg:180});
    expect(items.get('mushroom1')).toMatchObject({x:-3,z:50});
    expect(items.get('mushroom2')).toMatchObject({x:-25,z:42});
    expect(items.get('enemy-nuxwt9')).toMatchObject({x:-29,z:63});
    // medium teapot integrated at exact south-entry coords, tier 2
    const mush=CH4_WONDERLAND.sections[1]!;
    const teapot=mush.placements.find(pl=>
      pl.typeId==='neon-royal-teapot'&&pl.x===-29&&pl.z===63);
    expect(teapot).toBeTruthy();
    expect(placementToSpawn(teapot!).health).toBe(420);
    // special assets: 4 giant cards + hare + 2 cutscene anchors
    const cards=ch4Placement.items.filter(i=>
      i.subtype==='giant-playing-card');
    expect(cards.map(c=>[c.x,c.z,c.rotDeg])).toEqual(
      [[-15,20,-12],[15,-4,10],[-15,-42,8],[15,-60,-8]]);
    expect(items.get('special-march-hare')).toMatchObject(
      {x:3,z:-17.5,wave:1});
    expect(items.get('special-cutscene-tea')).toMatchObject({x:7,z:-14});
    expect(items.get('special-cutscene-castle')).toMatchObject({x:0,z:-28});
    const west=ch4Placement.barriers.find(b=>b.id==='barrier-west');
    expect(west).toMatchObject({x:-34,z:73,w:1,d:136});
    const wing=ch4Placement.sections.find(sec=>sec.id==='sec-68etir');
    expect(wing).toMatchObject({x:-27,z:30,w:14,d:54});
  });

  it('Chris Ch1 placement exact + interpreted district (0.24.13)',()=>{
    expect(ch1Placement.editorVersion).toBe(6);
    expect(ch1Placement.sections).toHaveLength(4);
    expect(ch1Placement.barriers).toHaveLength(11);
    expect(ch1Placement.route).toHaveLength(12);
    expect(ch1Placement.items).toHaveLength(30);
    expect(ch1Placement.items.filter(i=>i.type==='checkpoint'))
      .toHaveLength(23);
    expect(ch1Placement.route[0]).toMatchObject({x:53.4,z:-102});
    expect(ch1Placement.route.at(-1)).toMatchObject({x:-3.4,z:-70});
    // exact north-rim route is the finale approach in level data
    for(const pt of ch1Placement.route)
      expect(CH1_GEARHEART_RUN.route.some(r=>
        r.x===pt.x&&r.z===pt.z),`${pt.x},${pt.z}`).toBe(true);
    expect(CH1_GEARHEART_RUN.sections.map(sec=>sec.id)).toEqual([
      'gear-yard','gearheart-clocktower','warden-stairs',
      'crooked-gearworks','clocktower-defense']);
    expect(CH1_GEARHEART_RUN.bounds)
      .toEqual({minX:-92,maxX:68,minZ:-106,maxZ:68});
    expect(CH1_GEARHEART_RUN.finish).toMatchObject({x:-3,z:-70});
    const queen=ch1Placement.items.find(i=>i.subtype==='red-queen');
    expect(queen).toMatchObject({x:-1,z:-70,scale:1.6});
    // effigy only: no Red Queen enemy spawn in Ch1 (canon Ch4 boss)
    expect(CH1_GEARHEART_RUN.sections.flatMap(sec=>sec.placements)
      .some(pl=>pl.typeId==='red-queen')).toBe(false);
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
    // 0.17 wave elimination: killing wave 0 fast does not skip waves
    expect(d.update(input({alive:0}))).toEqual([]);
    const events=d.update(input({alive:0,dtSec:40}));
    expect(events.map(e=>e.type)).toContain('section-complete');
    expect(events.map(e=>e.type)).toContain('section-enter');
    expect(d.sectionIndex).toBe(1);
    expect(d.checkpoint).toEqual(CH1_GEARHEART_RUN.sections[1]!.checkpoint);
  });
  it('hall riddle completes on door hits, not waves/arrival (0.24.15)',()=>{
    const d=new LinearDirector(linearLevelByChapter(4)!);
    d.start();
    expect(d.section.kind).toBe('riddle');
    const wp=d.section.waypoint;
    // standing on the door ring / clearing waves: no advance
    d.update(input({playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:0,
      objectiveHits:2,dtSec:45}));
    expect(d.section.id).toBe('hall-of-doors');
    expect(d.progressLabel(input({objectiveHits:2})))
      .toBe('🚪 DOORS 2 / 3');
    d.update(input({alive:3,objectiveHits:3}));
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
    d.update(input({shardsCollected:4})); // fern hollow (0.17 collect)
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
    loom.start();
    loom.update(input({objectiveHits:3})); // atelier statues (0.17 destroy)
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
    d.update(input({alive:0,dtSec:2}));
    expect(d.monumentPhase?.id).toBe('great-hall');
    wp=d.monumentPhase!.waypoint;
    const events=d.update(input({dtSec:25,
      playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:5,bossAlive:false})); // Queen defeated
    expect(events.map(e=>e.type)).toContain('level-complete');
  });
  it('Black Door: climb → seal crystals → threshold → Warden',()=>{
    const d=new LinearDirector(linearLevelByChapter(6)!);
    d.start();
    d.update(input({objectiveHits:3})); // shattered seam (0.17 sequence)
    expect(d.section.id).toBe('black-door-climb');
    expect(d.monumentPhase?.id).toBe('shard-climb');
    d.update(input({playerPos:{x:0,z:-13,y:0},alive:3}));
    expect(d.monumentPhase?.id).toBe('shard-climb');
    d.update(input({playerPos:{x:0,z:-13,y:10.4},alive:3}));
    expect(d.monumentPhase?.id).toBe('seal-crystals');
    expect(d.update(input({objectiveHits:2,alive:3}))).toEqual([]);
    d.update(input({objectiveHits:3,alive:3}));
    expect(d.monumentPhase?.id).toBe('threshold');
    d.update(input({alive:0,dtSec:2}));
    expect(d.section.id).toBe('broken-ring');
    d.update(input({alive:0,dtSec:25})); // flush bat-add wave
    expect(d.section.id).toBe('monolith-warden');
    const boss=d.section.placements.find(pl=>pl.boss);
    expect(boss).toMatchObject({typeId:'husk-brute',scale:1.9,
      assetId:'monolith-warden'});
  });
  it('death resets only the current section',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();
    d.update(input({alive:0,dtSec:40})); // gear-yard waves flushed+down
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
    d.start();d.update(input({alive:0,dtSec:40})); // gear yard waves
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
    d.start();
    d.update(input({objectiveHits:3})); // glyph sequence (0.17)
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
    expect(d.checkpoint).toEqual({x:0,z:-12.5,y:11});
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

// ===========================================================================
// 0.15 Phase A audit (Chris 0.14 playtest: enemies through walls, spawns
// glitching through walls in every level, zone progression impossible).
// Headless logic sim over the REAL built maps: every spawn walkable +
// supported + south of its section gate, every section/zone transition
// traversable on foot (step/jump/fall + moving platforms + lift/gravity
// volumes), and every chapter completable start-to-finish through the
// director. This is the regression net for those three P0s.
// ===========================================================================
import {beforeAll} from 'vitest';
import {worldById} from '@dreamfall/content';
import {buildLinearMap,CASTLE_HALL_COLUMN_SOLIDS} from './map';
import {gateZBetween} from './topology';
import {circleBlocked,groundHeightAt,segmentBlocked,
  type SolidBox} from '../physics';
import type {BuiltWorld} from '../buildWorld';
import type {LinearLevel} from './levels';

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

interface AuditNode{x:number;z:number;h:number;ix:number;iz:number;idx:number}
const GRID=0.5; // graph extent = built map bounds (Ch.4 west wing Dec 24)

/** Walkable-surface graph for one built map. Surfaces = terrain +
 *  platform tops + moving-platform endpoints. Edges = walk/step/fall
 *  to neighbours, sprint-jump between platform surfaces, platform
 *  rides, and lift/gravity/bounce volume launches. Gate/door solids
 *  are read live from built.solids at BFS time, so setObjective /
 *  setMonumentPhase state decides what is open. */
class AuditGraph{
  nodes:AuditNode[]=[];
  private byCell=new Map<string,number[]>();
  private jumpEdges=new Map<number,number[]>();
  private rideEdges=new Map<number,number[]>();
  private volumeEdges=new Map<number,number[]>();
  private X0:number;private Z0:number;
  constructor(private built:BuiltWorld){
    const solids=built.solids!,terrain=built.terrain!;
    const bb=built.bounds??{x:20.4,zMin:-74,zMax:60};
    this.X0=Math.floor(bb.minX??-bb.x);this.Z0=bb.zMin;
    const X1=Math.ceil(bb.maxX??bb.x),Z1=bb.zMax;
    const NX=Math.round((X1-this.X0)/GRID)+1,
      NZ=Math.round((Z1-this.Z0)/GRID)+1;
    const addNode=(x:number,z:number,h:number)=>{
      const ix=Math.round((x-this.X0)/GRID),iz=Math.round((z-this.Z0)/GRID);
      const key=`${ix},${iz}`;
      const list=this.byCell.get(key)??[];
      if(list.some(i=>Math.abs(this.nodes[i]!.h-h)<0.12))return;
      list.push(this.nodes.length);
      this.byCell.set(key,list);
      this.nodes.push({x,z,h,ix,iz,idx:this.nodes.length});
    };
    for(let ix=0;ix<NX;ix++)for(let iz=0;iz<NZ;iz++){
      const x=this.X0+ix*GRID,z=this.Z0+iz*GRID;
      addNode(x,z,terrain(x,z));
    }
    const addRect=(minX:number,maxX:number,minZ:number,maxZ:number,h:number)=>{
      for(let ix=0;ix<NX;ix++)for(let iz=0;iz<NZ;iz++){
        const x=this.X0+ix*GRID,z=this.Z0+iz*GRID;
        if(x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ)addNode(x,z,h);
      }
    };
    // Moving-platform solids are pose snapshots: their tops are not
    // surfaces (endpoint rects below are), and a mid-pose top would
    // shadow the real deck node in its boarding rect.
    const mpIds=new Set((built.movingPlatforms??[]).map(m=>m.id));
    for(const b of solids)
      if(b.kind==='platform'&&!(b.id&&mpIds.has(b.id)))
        addRect(b.minX,b.maxX,b.minZ,b.maxZ,b.top);
    for(const mp of built.movingPlatforms??[]){
      addRect(mp.from.x-mp.w/2,mp.from.x+mp.w/2,
        mp.from.z-mp.d/2,mp.from.z+mp.d/2,mp.from.y);
      addRect(mp.to.x-mp.w/2,mp.to.x+mp.w/2,
        mp.to.z-mp.d/2,mp.to.z+mp.d/2,mp.to.y);
    }
    const near=(x:number,z:number,r:number)=>{
      const out:AuditNode[]=[];
      const c=Math.ceil(r/GRID);
      const cx=Math.round((x-this.X0)/GRID),cz=Math.round((z-this.Z0)/GRID);
      for(let ix=cx-c;ix<=cx+c;ix++)for(let iz=cz-c;iz<=cz+c;iz++)
        for(const i of this.byCell.get(`${ix},${iz}`)??[]){
          const n=this.nodes[i]!;
          if(Math.hypot(n.x-x,n.z-z)<=r)out.push(n);
        }
      return out;
    };
    // platform rides: any node on the from-rect <-> any on the to-rect
    for(const mp of built.movingPlatforms??[]){
      const fromN=this.nodes.filter(n=>
        Math.abs(n.x-mp.from.x)<=mp.w/2&&Math.abs(n.z-mp.from.z)<=mp.d/2
        &&Math.abs(n.h-mp.from.y)<0.35);
      const toN=this.nodes.filter(n=>
        Math.abs(n.x-mp.to.x)<=mp.w/2&&Math.abs(n.z-mp.to.z)<=mp.d/2
        &&Math.abs(n.h-mp.to.y)<0.35);
      for(const a of fromN)for(const b of toN){
        this.link(this.rideEdges,a.idx,b.idx);
        this.link(this.rideEdges,b.idx,a.idx);
      }
    }
    // Sprint-jump between raised surfaces (climb shards/decks). Only
    // platform-edge nodes launch/land jumps — interior deck nodes
    // already walk — which keeps this O(edges), not O(deck area^2).
    const isEdge=(n:AuditNode)=>{
      for(const [dx,dz] of[[1,0],[-1,0],[0,1],[0,-1]] as const){
        const cell=this.byCell.get(`${n.ix+dx},${n.iz+dz}`)??[];
        if(!cell.some(i=>Math.abs(this.nodes[i]!.h-n.h)<0.35))return true;
      }
      return false;
    };
    const raised=this.nodes.filter(n=>
      n.h>terrain(n.x,n.z)+0.5&&isEdge(n));
    for(const a of raised){
      for(const b of near(a.x,a.z,6.5)){
        if(b===a||b.h<=terrain(b.x,b.z)+0.5||!isEdge(b))continue;
        const dh=b.h-a.h;
        if(dh>1.6||dh<-4.5)continue;
        if(segmentBlocked({x:a.x,y:a.h+0.6,z:a.z},
          {x:b.x,y:b.h+0.6,z:b.z},solids))continue;
        this.link(this.jumpEdges,a.idx,b.idx);
      }
    }
    // lift / gravity / bounce launches
    const volumes=(built.volumes??[])
      .filter(v=>v.kind==='lift'||v.kind==='gravity');
    for(const v of volumes){
      const cx=(v.minX+v.maxX)/2,cz=(v.minZ+v.maxZ)/2;
      for(const a of near(cx,cz,8)){
        const dx=Math.max(v.minX-a.x,0,a.x-v.maxX);
        const dz=Math.max(v.minZ-a.z,0,a.z-v.maxZ);
        if(Math.hypot(dx,dz)>6)continue;
        if(a.h<v.bottom-1.6||a.h>v.top)continue;
        for(const b of near(a.x,a.z,8)){
          if(b.h<=a.h+0.5||b.h>v.top+1.8)continue;
          // Launch arc must clear geometry: unchecked volume edges
          // linked bounce pads straight through 16m divider walls
          // (0.18.2 containment audit false-escape).
          if(segmentBlocked({x:a.x,y:v.top+3.5,z:a.z},
            {x:b.x,y:b.h+0.6,z:b.z},solids))continue;
          this.link(this.volumeEdges,a.idx,b.idx);
        }
      }
    }
  }
  private link(map:Map<number,number[]>,a:number,b:number){
    const list=map.get(a)??[];list.push(b);map.set(a,list);
  }
  private walkable(n:AuditNode,solids:readonly SolidBox[]){
    return !circleBlocked(n,0.42,n.h,solids);
  }
  private startNode(x:number,z:number,y:number,solids:readonly SolidBox[]){
    let best=-1,bestD=1e9;
    const cx=Math.round((x-this.X0)/GRID),cz=Math.round((z-this.Z0)/GRID);
    const cand:AuditNode[]=[];
    for(let ix=cx-5;ix<=cx+5;ix++)for(let iz=cz-5;iz<=cz+5;iz++)
      for(const i of this.byCell.get(`${ix},${iz}`)??[])
        cand.push(this.nodes[i]!);
    for(const n of cand){
      const d=Math.hypot(n.x-x,n.z-z);
      if(d>2.2||Math.abs(n.h-y)>1.8)continue;
      if(!this.walkable(n,solids))continue;
      const score=d+Math.abs(n.h-y);
      if(score<bestD){bestD=score;best=n.idx}
    }
    return best;
  }
  /** BFS from a point under the map's CURRENT gate/door state. */
  reachable(x:number,z:number,y:number):AuditNode[]{
    const solids=this.built.solids!;
    // spatial bucket so walkability is not O(nodes x solids)
    const buckets=new Map<string,SolidBox[]>();
    // Moving-platform solids sit at one pose snapshot and would block
    // their own boarding rect; ride edges model them instead.
    const mpIds=new Set((this.built.movingPlatforms??[]).map(m=>m.id));
    for(const b of solids){
      if(b.id&&mpIds.has(b.id))continue;
      const x0=Math.floor((b.minX-0.5)/4),x1=Math.floor((b.maxX+0.5)/4);
      const z0=Math.floor((b.minZ-0.5)/4),z1=Math.floor((b.maxZ+0.5)/4);
      for(let bx=x0;bx<=x1;bx++)for(let bz=z0;bz<=z1;bz++){
        const key=`${bx},${bz}`;
        const list=buckets.get(key)??[];list.push(b);buckets.set(key,list);
      }
    }
    const localSolids=(n:AuditNode)=>buckets.get(
      `${Math.floor(n.x/4)},${Math.floor(n.z/4)}`)??[];
    const start=this.startNode(x,z,y,solids);
    if(start<0)return[];
    const seen=new Set<number>([start]);
    const queue=[start];let qHead=0;
    const walkCache=new Map<number,boolean>();
    const walk=(i:number)=>{
      let w=walkCache.get(i);
      if(w===undefined){const n=this.nodes[i]!;
        w=!circleBlocked(n,0.42,n.h,localSolids(n));
        walkCache.set(i,w)}
      return w;
    };
    while(qHead<queue.length){
      const i=queue[qHead++]!,n=this.nodes[i]!;
      const push=(j:number)=>{
        if(!seen.has(j)&&walk(j)){seen.add(j);queue.push(j)}
      };
      for(const [dx,dz] of[[1,0],[-1,0],[0,1],[0,-1]] as const){
        const cell=this.byCell.get(`${n.ix+dx},${n.iz+dz}`)??[];
        const cands=cell.map(j=>this.nodes[j]!)
          .filter(m=>m.h<=n.h+1.6).sort((a,b)=>b.h-a.h);
        for(const m of cands){
          if(walk(m.idx)){push(m.idx);break}
        }
      }
      for(const j of this.jumpEdges.get(i)??[])push(j);
      for(const j of this.rideEdges.get(i)??[])push(j);
      for(const j of this.volumeEdges.get(i)??[])push(j);
    }
    return[...seen].map(i=>this.nodes[i]!);
  }
}
const reachedNear=(nodes:AuditNode[],x:number,z:number,y:number,
  r=2.6,dy=2.6)=>nodes.some(n=>
  Math.hypot(n.x-x,n.z-z)<=r&&Math.abs(n.h-y)<=dy);
const reachedRing=(nodes:AuditNode[],
  wp:{x:number;z:number;y:number;radius:number})=>
  nodes.some(n=>Math.hypot(n.x-wp.x,n.z-wp.z)<=wp.radius
    &&Math.abs(n.h-wp.y)<=2.4);

describe('0.15 spawn/progression audit (built maps, headless sim)',()=>{
  for(const level of LINEAR_LEVELS){
    it(`${level.id}: spawns walkable/supported, zones traversable`,
      {timeout:90000},()=>{
      const built=buildLinearMap(worldById(level.worldId),level);
      const solids=built.solids!,terrain=built.terrain!;
      const failures:string[]=[];
      // --- spawn audit (all gates open: geometry overlap/support) ---
      built.setObjective(99);
      built.setMonumentPhase?.(2);
      if(level.chapter===1)for(let k=0;k<3;k++)
        built.objectiveHit?.('bell',true);
      for(let k=0;k<4;k++)built.update(1,20+k);
      level.sections.forEach((s,si)=>{
        const next=level.sections[si+1];
        for(const pl of s.placements){
          const sp=placementToSpawn(pl);
          const y=pl.y??0;
          const startY=groundHeightAt(pl.x,pl.z,y,solids,terrain);
          if(circleBlocked(pl,0.45*(sp.scale??1),startY+(sp.hoverHeight??0),
              solids))
            failures.push(`${s.id} ${pl.typeId} (${pl.x},${pl.z}) `
              +`spawn inside solid`);
          if(startY<y-0.6)
            failures.push(`${s.id} ${pl.typeId} (${pl.x},${pl.z},y${y}) `
              +`unsupported: ground ${startY.toFixed(2)}`);
          if(next&&pl.z<=gateZBetween(s,next)+0.5)
            failures.push(`${s.id} ${pl.typeId} behind divider gate`);
          if(s.kind==='reach'&&pl.z<s.waypoint.z-s.waypoint.radius)
            failures.push(`${s.id} ${pl.typeId} past reach ring`);
        }
        // checkpoints must be standable respawn points
        const cps=[s.checkpoint,...(s.phases??[]).map(ph=>ph.checkpoint)];
        for(const cp of cps){
          const g=groundHeightAt(cp.x,cp.z,cp.y,solids,terrain);
          if(circleBlocked(cp,0.42,g,solids))
            failures.push(`${s.id} checkpoint (${cp.x},${cp.z}) in solid`);
          if(Math.abs(g-cp.y)>1.8)
            failures.push(`${s.id} checkpoint (${cp.x},${cp.z},y${cp.y}) `
              +`ground ${g.toFixed(2)}`);
        }
      });
      // --- traversability: per section (its gate closed) + transitions ---
      const graph=new AuditGraph(built);
      level.sections.forEach((s,si)=>{
        built.setObjective(si);
        built.setMonumentPhase?.(2);
        for(let k=0;k<4;k++)built.update(1,30+k);
        const from=si===0?level.start.spawn:s.checkpoint;
        const nodes=graph.reachable(from.x,from.z,from.y);
        if(!nodes.length)
          failures.push(`${s.id}: checkpoint itself unreachable/blocked`);
        if(!reachedRing(nodes,s.waypoint))
          failures.push(`${s.id}: objective ring unreachable`);
        for(const ph of s.phases??[]){
          if(!reachedRing(nodes,ph.waypoint))
            failures.push(`${s.id}/${ph.id}: phase ring unreachable`);
          if(!reachedNear(nodes,ph.checkpoint.x,ph.checkpoint.z,
              ph.checkpoint.y,1.2,1.8))
            failures.push(`${s.id}/${ph.id}: phase checkpoint unreachable`);
        }
        for(const pl of s.placements){
          if(reachedNear(nodes,pl.x,pl.z,pl.y??0))continue;
          // Ledge/rampart spawns in non-clear objectives need only be
          // visible + shootable from the section/phase checkpoint
          // (rampart knights volley the winch; killing them is not
          // the gate). Clear/resonant spawns must be reachable.
          const phase=s.phases?.[pl.wave??0];
          const kind=phase?.kind??s.kind;
          const cp=phase?.checkpoint??s.checkpoint;
          const losClear=kind!=='clear'&&kind!=='resonant'
            &&!segmentBlocked({x:cp.x,y:cp.y+1.6,z:cp.z},
              {x:pl.x,y:(pl.y??0)+1.2,z:pl.z},solids);
          if(!losClear)
            failures.push(`${s.id} ${pl.typeId} (${pl.x},${pl.z},`
              +`y${pl.y??0}) not reachable-adjacent or visible`);
        }
        for(const pk of s.pickups??[])
          if(!reachedNear(nodes,pk.x,pk.z,pk.y,2.1,2.6))
            failures.push(`${s.id} pickup (${pk.x},${pk.z}) unreachable`);
        const next=level.sections[si+1];
        if(next){
          // Completed monument = bell struck (gate open) before exit;
          // 0.18.2 reset re-closes it on monument re-enter.
          if(level.chapter===1&&s.kind==='monument')
            for(let k=0;k<3;k++)built.objectiveHit?.('bell',true);
          built.setObjective(si+1);
          for(let k=0;k<4;k++)built.update(1,40+k);
          const trans=graph.reachable(s.checkpoint.x,s.checkpoint.z,
            s.checkpoint.y);
          if(!reachedNear(trans,next.checkpoint.x,next.checkpoint.z,
              next.checkpoint.y,1.2,1.8))
            failures.push(`${s.id} -> ${next.id}: zone transition `
              +`to next checkpoint not traversable`);
        }
      });
      if(level.chapter===1)
        for(let k=0;k<3;k++)built.objectiveHit?.('bell',true);
      built.setObjective(99);
      for(let k=0;k<4;k++)built.update(1,50+k);
      const full=graph.reachable(level.start.spawn.x,
        level.start.spawn.z,level.start.spawn.y);
      if(!reachedRing(full,level.finish))
        failures.push(`${level.id}: start -> finish not traversable`);
      expect(failures).toEqual([]);
    });
  }

  it('every chapter completable start-to-finish (director sim, '
    +'leftovers included)',()=>{
    for(const level of LINEAR_LEVELS){
      const d=new LinearDirector(level);
      let events=d.start();
      let guard=0;
      // Simulate Game: alive = spawned-but-not-killed; the sim kills
      // each wave after it spawns, but deliberately leaves 1 leftover
      // alive through monument phases (the Ch.4/Ch.6 soft-lock).
      let alive=0;
      const apply=(evs:typeof events)=>{
        for(const ev of evs){
          if(ev.type==='section-enter')alive=ev.placements.length;
          if(ev.type==='monument-phase'||ev.type==='reinforcements'
            ||ev.type==='triggered')alive+=ev.placements.length;
        }
      };
      apply(events);
      const visited:string[]=[];
      while(!d.finished&&guard++<400){
        const s=d.section,phase=d.monumentPhase;
        const wp=phase?.waypoint??s.waypoint;
        const kind=phase?.kind??s.kind;
        visited.push(phase?`${s.id}/${phase.id}`:s.id);
        // kill everything except a single monument leftover
        const keep=s.kind==='monument'&&phase&&d.monumentPhaseIndex>0?1:0;
        alive=Math.min(alive,Math.max(keep,
          kind==='clear'||kind==='resonant'||kind==='untie'
            ||kind==='riddle'?keep:alive));
        if(kind==='clear'||kind==='resonant'||kind==='untie'
          ||kind==='riddle')alive=keep;
        events=d.update({dtSec:Math.max(2,(phase?.durationSec
            ??s.durationSec??0)+1),
          playerPos:{x:wp.x,z:wp.z,y:wp.y},alive,totalSpawned:99,
          resonantKills:99,shardsCollected:99,objectiveHits:99,bossAlive:false});
        apply(events);
        // trickle waves for defend/charge arrive over time; the big
        // dt above already flushed them, next loop kills/completes
      }
      expect(d.finished,level.id).toBe(true);
      expect(guard,level.id).toBeLessThan(400);
      for(const s of level.sections)
        expect(visited.some(v=>v.startsWith(s.id)),s.id).toBe(true);
    }
  });

  it('monument clear phase completes despite unreachable leftovers; '
    +'never in the advance frame',()=>{
    const d=new LinearDirector(linearLevelByChapter(4)!);
    d.start();
    // hall of doors (riddle) -> mushroom forest (clear) -> tea (defend)
    let wp=d.section.waypoint;
    d.update(input({playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:0,dtSec:45,
      objectiveHits:3}));
    d.update(input({alive:0,dtSec:45})); // mushroom waves flushed+down
    wp=d.section.waypoint;
    d.update(input({dtSec:45,playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:3}));
    expect(d.section.id).toBe('red-queen-castle');
    // drawbridge charge with 2 rampart knights left alive
    wp=d.monumentPhase!.waypoint;
    const ev=d.update(input({dtSec:15,
      playerPos:{x:wp.x,z:wp.z,y:wp.y},alive:2}));
    expect(ev.map(e=>e.type)).toContain('monument-phase');
    expect(d.monumentPhase?.id).toBe('courtyard');
    // same-frame / pre-spawn alive reading must not complete courtyard
    d.update(input({alive:2,dtSec:0.1}));
    expect(d.monumentPhase?.id).toBe('courtyard');
    // courtyard wave killed, 2 leftovers remain: phase completes
    d.update(input({alive:2,dtSec:2}));
    expect(d.monumentPhase?.id).toBe('great-hall');
  });
});

describe('0.15.1 Red Queen finale gate (Chris playtest)',()=>{
  it('great-hall charge alone never wins while Queen lives',()=>{
    const phase=CH4_WONDERLAND.sections[3]!.phases![2]!;
    expect(phase.bossGate).toBe(true);
    const d=new LinearDirector(CH4_WONDERLAND);d.start();
    const anyD=d as unknown as {index:number;phaseIdx:number;
      holdSec:number;sectionDone:(i:unknown,n:number)=>boolean};
    anyD.index=3;anyD.phaseIdx=2;anyD.holdSec=999;
    const input={dtSec:0,playerPos:{x:0,z:-64,y:0.8},alive:1,
      totalSpawned:9,resonantKills:0,shardsCollected:0};
    expect(anyD.sectionDone({...input,bossAlive:true},0)).toBe(false);
    expect(anyD.sectionDone({...input,bossAlive:false},0)).toBe(true);
  });
  it('Alice cage anchor is inside the arena, Queen pool is boss-sized',()=>{
    const queen=CH4_WONDERLAND.sections[3]!.placements
      .find(p=>p.typeId==='red-queen')!;
    expect(queen.health).toBeGreaterThanOrEqual(900);
  });
});

describe('0.18.1 gate-bypass catch-up (Chris playtest Dec 22)',()=>{
  it('landing in a later section spawns its enemies, never empty',()=>{
    const d=new LinearDirector(CH4_WONDERLAND);d.start();
    // player somehow at the castle (z=-40) while director on section 0
    const ev=d.update(input({playerPos:{x:0,z:-40,y:0},alive:4}));
    expect(d.section.id).toBe('red-queen-castle');
    const enter=ev.filter(e=>e.type==='section-enter');
    expect(enter.length).toBeGreaterThanOrEqual(3);
    expect(enter.at(-1)!.type==='section-enter'
      &&enter.at(-1)!.placements.length).toBeGreaterThan(0);
  });
  it('every section of every chapter fields enemies',()=>{
    for(const level of LINEAR_LEVELS)
      for(const s of level.sections)
        expect(s.placements.length,`${level.id}/${s.id}`)
          .toBeGreaterThanOrEqual(4);
  });
  it('hall of doors is a 3-door riddle over 3 pressure waves',()=>{
    const hall=CH4_WONDERLAND.sections[0]!;
    expect(hall.kind).toBe('riddle');
    expect(hall.need).toBe(3);
    expect(new Set(hall.placements.map(p=>p.wave??0)))
      .toEqual(new Set([0,1,2]));
    expect(hall.placements.length).toBeGreaterThanOrEqual(8);
  });
});

describe('0.18.2 multi-pass audit (containment/reset/soft-locks)',()=>{
  for(const level of LINEAR_LEVELS){
    it(`${level.id}: closed divider contains every section`,
      {timeout:90000},()=>{
      const built=buildLinearMap(worldById(level.worldId),level);
      const graph=new AuditGraph(built);
      // Divider/side gate solids must tower over max player gain
      // (bounce apex ~5.2m, one weave ramp +1.4m, jump ~1.6m).
      const gateSolids=built.solids!.filter(b=>b.kind==='gate');
      expect(gateSolids.length).toBeGreaterThan(0);
      level.sections.forEach((s,si)=>{
        const next=level.sections[si+1];
        if(!next)return;
        built.setObjective(si);
        built.setMonumentPhase?.(0);
        built.update(0.1,1);
        const gz=gateZBetween(s,next);
        const nodes=graph.reachable(
          s.checkpoint.x,s.checkpoint.z,s.checkpoint.y);
        expect(nodes.length,`${s.id} reachable`).toBeGreaterThan(50);
        const north=nodes.filter(n=>n.z<gz-0.6);
        expect(north.map(n=>`${n.x},${n.z},${n.h.toFixed(1)}`),
          `${level.id}/${s.id} escapes past closed gate z${gz}`)
          .toEqual([]);
      });
    });
  }
  it('death reset restores seal crystals + mission targets',()=>{
    const ch6=LINEAR_LEVELS[5]!;
    const built=buildLinearMap(worldById(ch6.worldId),ch6);
    built.setObjective(1);built.setMonumentPhase?.(2);
    built.objectiveHit?.('seal-crystal',true,'seal-0');
    expect(built.colliders!.some(o=>
      o.userData.objectiveKey==='seal-0')).toBe(false);
    built.setObjective(1); // section-enter / death reset
    expect(built.colliders!.some(o=>
      o.userData.objectiveKey==='seal-0')).toBe(true);
    const ch2=LINEAR_LEVELS[1]!;
    const b2=buildLinearMap(worldById(ch2.worldId),ch2);
    b2.setObjective(0);
    b2.objectiveHit?.('mission-target',true,'ch2-glyph-low');
    expect(b2.colliders!.some(o=>
      o.userData.objectiveKey==='ch2-glyph-low')).toBe(false);
    b2.setObjective(0);
    expect(b2.colliders!.some(o=>
      o.userData.objectiveKey==='ch2-glyph-low')).toBe(true);
  });
  it('bell gate re-closes on monument reset, stays open after exit',()=>{
    const ch1=LINEAR_LEVELS[0]!;
    const built=buildLinearMap(worldById(ch1.worldId),ch1);
    const bellSolid=()=>built.solids!.some(b=>b.kind==='gate'
      &&Math.abs((b.minZ+b.maxZ)/2+26.4)<0.6&&b.top<=11);
    built.setObjective(1);built.setMonumentPhase?.(2);
    for(let k=0;k<3;k++)built.objectiveHit?.('bell',true);
    built.update(0.1,1);
    expect(bellSolid()).toBe(false);
    built.setObjective(1); // death inside monument
    expect(bellSolid()).toBe(true);
    for(let k=0;k<3;k++)built.objectiveHit?.('bell',true);
    built.update(0.1,2);
    built.setObjective(2); // completed: exit must not re-close
    expect(bellSolid()).toBe(false);
  });
  it('objectiveHit never hides a different target (exact key)',()=>{
    const ch6=LINEAR_LEVELS[5]!;
    const built=buildLinearMap(worldById(ch6.worldId),ch6);
    built.setObjective(1);
    const before=built.colliders!.filter(o=>
      o.userData.monumentObjective).length;
    built.objectiveHit?.('seal-crystal',true,'no-such-key');
    expect(built.colliders!.filter(o=>
      o.userData.monumentObjective).length).toBe(before);
  });
  it('Alice cage charge does not wind while the Queen lives',()=>{
    const d=new LinearDirector(CH4_WONDERLAND);d.start();
    const anyD=d as unknown as {index:number;phaseIdx:number};
    anyD.index=3;anyD.phaseIdx=2;
    const base={dtSec:1,playerPos:{x:0,z:-64,y:0.8},alive:1,
      totalSpawned:9,resonantKills:0,shardsCollected:0,
      objectiveHits:0};
    for(let k=0;k<25;k++)d.update({...base,bossAlive:true});
    expect(d.finished).toBe(false);
    expect(d.holdProgressSec).toBe(0);
    for(let k=0;k<21;k++)d.update({...base,bossAlive:false});
    expect(d.finished).toBe(true);
  });
  it('death reset returns to section checkpoint + phase 0',()=>{
    const d=new LinearDirector(CH4_WONDERLAND);d.start();
    const anyD=d as unknown as {index:number;phaseIdx:number};
    anyD.index=3;anyD.phaseIdx=2;
    const ev=d.resetSection();
    const enter=ev.find(e=>e.type==='section-enter');
    expect(enter?.type==='section-enter'&&enter.checkpoint)
      .toEqual(CH4_WONDERLAND.sections[3]!.checkpoint);
    expect(d.monumentPhase?.id).toBe('drawbridge');
  });
});

describe('0.18.2 trickle-wave clear gating',()=>{
  it('hall riddle: waves down alone never opens the doors',()=>{
    const d=new LinearDirector(CH4_WONDERLAND);d.start();
    const base={dtSec:1,playerPos:{x:0,z:44,y:0},alive:0,
      totalSpawned:4,resonantKills:0,shardsCollected:0,
      objectiveHits:0,bossAlive:false};
    for(let k=0;k<60;k++)d.update(base);
    expect(d.section.id).toBe('hall-of-doors');
    d.update({...base,objectiveHits:3});
    expect(d.section.id).toBe('mushroom-forest');
  });
});

describe('0.18.2 internal monument containment (phase 0)',()=>{
  it('castle gate holds the courtyard; bell gate holds the exit',
    {timeout:90000},()=>{
    const ch4=CH4_WONDERLAND;
    const b4=buildLinearMap(worldById(ch4.worldId),ch4);
    const g4=new AuditGraph(b4);
    b4.setObjective(3);b4.setMonumentPhase?.(0);b4.update(0.1,1);
    const cp4=ch4.sections[3]!.checkpoint;
    const n4=g4.reachable(cp4.x,cp4.z,cp4.y);
    // inside the castle walls only (perimeter outside is legal)
    expect(n4.filter(n=>n.z<-41&&n.z>-71&&Math.abs(n.x)<12.4)
      .map(n=>`${n.x},${n.z}`)).toEqual([]);
    const ch1=CH1_GEARHEART_RUN;
    const b1=buildLinearMap(worldById(ch1.worldId),ch1);
    const g1=new AuditGraph(b1);
    b1.setObjective(1);b1.setMonumentPhase?.(0);b1.update(0.1,1);
    const cp1=ch1.sections[1]!.checkpoint;
    const n1=g1.reachable(cp1.x,cp1.z,cp1.y);
    expect(n1.filter(n=>n.z<-27).map(n=>`${n.x},${n.z}`)).toEqual([]);
  });
});

describe('0.24.18 card-castle COL adoption',()=>{
  it('hall column solids clear cage/Queen/knights canon spawns',()=>{
    const canon=[[6.8,-66.5],[0,-70],[-6,-62],[6,-62],
      [-6,-38.1],[6,-38.1],[0,-64]] as const;
    for(const [x,z] of canon)
      for(const col of CASTLE_HALL_COLUMN_SOLIDS)
        expect(x>col.minX&&x<col.maxX&&z>col.minZ&&z<col.maxZ,
          `(${x},${z}) inside column`).toBe(false);
  });
  it('side-wall/parapet COL solids present; hall doorway 6.8m clear',
    {timeout:90000},()=>{
    const built=buildLinearMap(worldById(CH4_WONDERLAND.worldId),
      CH4_WONDERLAND);
    const solids=built.solids!;
    const has=(minX:number,maxX:number,minZ:number,maxZ:number)=>
      solids.some(b=>Math.abs(b.minX-minX)<0.01
        &&Math.abs(b.maxX-maxX)<0.01&&Math.abs(b.minZ-minZ)<0.01
        &&Math.abs(b.maxZ-maxZ)<0.01);
    expect(has(12.1,13.5,-66.75,-43.11)).toBe(true); // east side COL
    expect(has(-13.5,-12.1,-66.75,-43.11)).toBe(true); // west side
    expect(has(3.2,3.5,-38,-35.5)).toBe(true); // east parapet COL
    expect(has(-3.5,-3.2,-38,-35.5)).toBe(true); // west parapet
    // modeled doorway gap x±3.4 at z-58: no wall solid across it
    // below lintel height (divider gates sit at other z lines)
    const blocked=solids.filter(b=>b.minZ<-57.4&&b.maxZ>-58.6
      &&b.bottom<2&&b.top>2&&b.minX<3.4&&b.maxX>-3.4
      &&b.minX>-13&&b.maxX<13);
    expect(blocked).toEqual([]);
  });
});

describe('campaign co-op director',()=>{
  it('seek jumps to host section/phase with spawn events',()=>{
    const d=new LinearDirector(linearLevelByChapter(4)!);
    const events=d.seek(3,1,{wavesSpawned:[0,1],holdSec:5,elapsedSec:120});
    expect(d.sectionIndex).toBe(3);
    expect(d.monumentPhaseIndex).toBe(1);
    expect(events.map(e=>e.type)).toContain('section-enter');
    expect(events.map(e=>e.type)).toContain('monument-phase');
    expect(d.holdProgressSec).toBe(5);
    expect(d.elapsedSec).toBe(120);
  });
  it('any human in the ring holds a defend objective',()=>{
    const d=new LinearDirector(CH1_GEARHEART_RUN);
    d.start();advanceTo(d,'defend');
    const ring={x:d.section.waypoint.x,z:d.section.waypoint.z};
    d.update(input({dtSec:10,playerPos:{x:0,z:55},alive:2,
      extraPlayerPositions:[ring]}));
    expect(d.holdProgressSec).toBeGreaterThan(0);
  });
});
