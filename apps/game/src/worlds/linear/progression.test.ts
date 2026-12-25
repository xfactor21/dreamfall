import {describe,it,expect} from 'vitest';
import {SCHEMATIC_BY_CHAPTER,RELIC_ANCHORS,applyRelicMovement,
  secForDirector,type RelicMoveState} from './schematic';
import {linearLevelByChapter} from './levels';
import {LinearDirector,type DirectorInput} from './director';
import {QUEEN_ATTACKS} from '../../bots/redQueen';
import {skinById,AVATAR_SKINS} from '@dreamfall/content';

const input=(p:Partial<DirectorInput>={}):DirectorInput=>({
  dtSec:1,playerPos:{x:0,z:0},alive:0,totalSpawned:0,
  resonantKills:0,shardsCollected:0,...p});
const move=(p:Partial<RelicMoveState>={}):RelicMoveState=>({
  vel:{x:0,y:0,z:-10},pos:{x:0,y:0,z:0},grounded:false,
  dashMs:200,dashCooldownMs:0,...p});

describe('0.24.15 progression simulation (all chapters)',()=>{
  for(let ch=1;ch<=6;ch++){
    it(`ch${ch}: SEC-1..4 ordered, relic granted SEC-2 before require`,()=>{
      const sch=SCHEMATIC_BY_CHAPTER[ch]!;
      const level=linearLevelByChapter(ch)!;
      expect(sch.sections.map(s=>s.id)).toEqual(
        ['SEC-1','SEC-2','SEC-3','SEC-4']);
      // every SEC maps to a real director section/phase, in order
      let lastSection=-1;
      for(const sec of sch.sections){
        const idx=level.sections.findIndex(
          s=>s.id===sec.mapsTo.sectionId);
        expect(idx,`${sec.id} section`).toBeGreaterThanOrEqual(0);
        expect(idx).toBeGreaterThanOrEqual(lastSection);
        lastSection=idx;
        if(sec.mapsTo.phaseId){
          const phases=level.sections[idx]!.phases??[];
          expect(phases.some(p=>p.id===sec.mapsTo.phaseId),
            `${sec.id} phase`).toBe(true);
        }
        // shared monument phase (Ch.1 SEC-2/3 both gear-lift-climb)
        // reads as the earliest SEC for that phase in the HUD
        const found=secForDirector(ch,sec.mapsTo.sectionId,
          sec.mapsTo.phaseId);
        expect(found).toBeTruthy();
        expect(sch.sections.indexOf(found!))
          .toBeLessThanOrEqual(sch.sections.indexOf(sec));
      }
      const g=sch.unlockable.grant!;
      expect(g).toBeTruthy();
      expect(g.teach.length).toBeGreaterThan(10);
      expect(g.require.length).toBeGreaterThan(10);
      expect(g.fallback.length).toBeGreaterThan(10);
      // grant lives in the SEC-2 mapped section (or its monument)
      const sec2=sch.sections[1]!;
      const grantIdx=level.sections.findIndex(
        s=>s.id===g.sectionId);
      const sec2Idx=level.sections.findIndex(
        s=>s.id===sec2.mapsTo.sectionId);
      expect(grantIdx).toBeLessThanOrEqual(sec2Idx);
      expect(RELIC_ANCHORS[ch]!.length).toBeGreaterThanOrEqual(2);
    });
  }

  it('relic verbs fire for real (grapple/hook/blink/glitch/glide/wallrun)',()=>{
    const grapple=move();
    expect(applyRelicMovement(grapple,['clockwork-grapple'],false,
      {anchors:RELIC_ANCHORS[1]!.map(a=>({...a,x:0,y:6,z:-12}))}))
      .toContain('grapple');
    expect(grapple.vel.y).toBeGreaterThan(2.8);
    const hook=move();
    expect(applyRelicMovement(hook,['echo-thread-hook'],false,
      {anchors:RELIC_ANCHORS[5]!.map(a=>({...a,x:0,y:6,z:-12}))}))
      .toContain('hook');
    const blink=move();
    expect(applyRelicMovement(blink,['cheshire-blink'],false,
      {dashStarted:true})).toContain('blink');
    expect(blink.pos!.z).toBeCloseTo(-3.2);
    const glitch=move({dashCooldownMs:2400});
    expect(applyRelicMovement(glitch,['glitch-dash'],false,
      {dashStarted:true})).toContain('glitch-iframes');
    expect(glitch.dashCooldownMs).toBe(900);
    const glide=move({vel:{x:0,y:-9,z:0},dashMs:0});
    expect(applyRelicMovement(glide,['spore-glide'],true,
      {anchors:[{id:'t',kind:'updraft',x:0,y:8,z:0,label:'t'}]}))
      .toContain('glide-updraft');
    expect(glide.vel.y).toBeGreaterThanOrEqual(3.4);
    const wall=move({vel:{x:8,y:-9,z:0},dashMs:0});
    expect(applyRelicMovement(wall,['gravity-boots'],false,
      {wallNear:true})).toContain('wallrun');
    expect(wall.vel.y).toBeGreaterThanOrEqual(-0.6);
    // no relic = no verb (fallbacks stay honest)
    expect(applyRelicMovement(move(),[],false,{dashStarted:true}))
      .toEqual([]);
  });

  it('untie finale: channel pauses outside ring, then boss must die',()=>{
    const d=new LinearDirector(linearLevelByChapter(6)!);
    d.start();
    // drive to monolith-warden with generous inputs
    let guard=0;
    while(d.section.id!=='monolith-warden'&&guard++<60){
      const wp=d.monumentPhase?.waypoint??d.section.waypoint;
      d.update(input({dtSec:60,playerPos:{x:wp.x,z:wp.z,y:wp.y},
        alive:0,resonantKills:99,shardsCollected:99,
        objectiveHits:99,bossAlive:false}));
    }
    expect(d.section.kind).toBe('untie');
    const wp=d.section.waypoint;
    d.update(input({dtSec:6,playerPos:{x:wp.x,z:wp.z,y:wp.y},
      alive:1,bossAlive:true}));
    expect(d.untieDone).toBe(false);
    d.update(input({dtSec:30,playerPos:{x:wp.x+40,z:wp.z},alive:1,
      bossAlive:true})); // outside ring: pauses, never resets
    expect(d.untieDone).toBe(false);
    expect(d.holdProgressSec).toBeGreaterThanOrEqual(6);
    d.update(input({dtSec:8,playerPos:{x:wp.x,z:wp.z,y:wp.y},
      alive:1,bossAlive:true}));
    expect(d.untieDone).toBe(true);
    expect(d.finished).toBe(false); // boss still alive
    d.update(input({dtSec:1,playerPos:{x:wp.x,z:wp.z,y:wp.y},
      alive:0,bossAlive:false}));
    expect(d.finished).toBe(true);
  });

  it('queen pack-v2: 2 attacks per cycle, C4 enrage round 3 only',()=>{
    const byCycle=(c:number)=>QUEEN_ATTACKS.filter(a=>a.cycle===c);
    for(const c of[1,2,3,4])expect(byCycle(c).length)
      .toBeGreaterThanOrEqual(2);
    for(const a of byCycle(4))expect(a.round).toBe(3);
    const names=QUEEN_ATTACKS.map(a=>a.name);
    for(const n of['Staff Volley','Heartrend','Rose Snare','Glassstep',
      'Execution Dash','Mirror Court','Meteor Card Rain',
      'Phantom Heartrends'])expect(names).toContain(n);
    // staff + twisted knife identity, never scepter/axe
    expect(QUEEN_ATTACKS.some(a=>/scepter|axe/i.test(a.id+a.name)))
      .toBe(false);
  });

  it('card knight suits: crimson heart design, no gilded',()=>{
    expect(skinById('royal-default')!.design?.chest).toBe('heart');
    expect(skinById('royal-spade-skin')!.design?.chest).toBe('spade');
    expect(AVATAR_SKINS.some(s=>/gilded/i.test(s.id+s.name)))
      .toBe(false);
  });
});
