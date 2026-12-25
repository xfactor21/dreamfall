import {describe,it,expect} from 'vitest';
import {LINEAR_LEVELS,validateLinearLevel} from './levels';
import {SCHEMATIC_BY_CHAPTER,RELIC_IDS,ownedRelics,
  applyRelicMovement} from './schematic';
import {CAMPAIGN} from '@dreamfall/content';

/** 0.24.14: Chris's schematic sheets pinned to the shipped game —
 *  4 SEC sections/chapter, 8:00 pace, boss placed, unlockable. */
describe('schematic levels (0.24.14)',()=>{
  it('every chapter: SEC-1..4, 480s par, boss + unlockable',()=>{
    expect(LINEAR_LEVELS).toHaveLength(6);
    for(const level of LINEAR_LEVELS){
      const sch=level.schematic;
      expect(sch).toBe(SCHEMATIC_BY_CHAPTER[level.chapter]);
      expect(sch.paceTargetSec).toBe(480);
      expect(level.parTimeSec).toBe(480);
      expect(level.sections.reduce((a,s)=>a+s.parTimeSec,0)).toBe(480);
      expect(sch.sections.map(s=>s.id))
        .toEqual(['SEC-1','SEC-2','SEC-3','SEC-4']);
      expect(sch.boss.name.length).toBeGreaterThan(0);
      expect(sch.unlockable.name.length).toBeGreaterThan(0);
      expect(validateLinearLevel(level)).toEqual([]);
    }
    expect(CAMPAIGN.map(c=>c.parTimeSec))
      .toEqual([480,480,480,480,480,480]);
  });
  it('sheet canon: section names, bosses, unlockables',()=>{
    const names=LINEAR_LEVELS.map(l=>
      l.schematic.sections.map(s=>s.name).join('>'));
    expect(names).toEqual([
      'Gear Yard>Clocktower Lift>Pendulum Bridge>Bell Chamber',
      'Glyph Causeway>Codefall Lake>De-Rez Waterfall Climb>Summit Spire',
      'Fern Hollow>Hollow Elder>Canopy Bridges>Mother Grove',
      'Hall of Doors>Mushroom Forest>Mad Tea Party>Red Queen Castle',
      'Atelier Gardens>Thread Bridges>Shuttle Rail>Loom-Heart',
      'Shattered Approach>Gravity Climb>Broken Ring>The Black Door',
    ]);
    expect(LINEAR_LEVELS.map(l=>l.schematic.boss.name)).toEqual([
      'Tower Warden','Null Brute','Mother Guardian','Red Queen',
      'Spool Golem','Monolith Warden']);
    expect(LINEAR_LEVELS.map(l=>l.schematic.unlockable.name)).toEqual([
      'Clockwork Grapple','Glitch Dash','Spore Glide','Cheshire Blink',
      'Echo Thread-Hook','Gravity Boots']);
    expect(new Set(RELIC_IDS).size).toBe(6);
  });
  it('authored placement wins over sheet bounds (Ch1 district, Ch4 west wing)',()=>{
    const ch1=LINEAR_LEVELS[0]!,ch4=LINEAR_LEVELS[3]!;
    expect(ch1.bounds!.minX).toBeLessThan(-21);
    expect(ch1.sections.map(s=>s.id)).toContain('crooked-gearworks');
    expect(ch4.bounds!.minX).toBe(-32);
    // Ch2 shard decision: need 5, 7 placed (sheet1 need / sheet2 count)
    const lake=LINEAR_LEVELS[1]!.sections
      .find(s=>s.id==='codefall-lake-waterfall')!;
    expect(lake.phases![0]!.need).toBe(5);
    expect(lake.pickups).toHaveLength(7);
  });
  it('relics derive from completed chapters (old-save migration)',()=>{
    expect(ownedRelics(undefined,[])).toEqual([]);
    expect(ownedRelics(undefined,[1,4]))
      .toEqual(['clockwork-grapple','cheshire-blink']);
    expect(ownedRelics(['gravity-boots','bogus'],[2]))
      .toEqual(['gravity-boots','glitch-dash']);
  });
  it('relic movement modifiers are real and bounded',()=>{
    const base=()=>({vel:{x:16,y:-5,z:0},grounded:false,
      dashMs:100,dashCooldownMs:1500});
    const p=base();applyRelicMovement(p,['glitch-dash'],false);
    expect(p.dashCooldownMs).toBe(900);
    const b=base();applyRelicMovement(b,['cheshire-blink'],false);
    expect(Math.hypot(b.vel.x,b.vel.z)).toBeCloseTo(20.5);
    const g=base();applyRelicMovement(g,['clockwork-grapple'],false);
    expect(g.vel.y).toBe(2.8);
    const glide={vel:{x:0,y:-9,z:0},grounded:false,dashMs:0,
      dashCooldownMs:0};
    applyRelicMovement(glide,['spore-glide'],true);
    expect(glide.vel.y).toBe(-2.2);
    applyRelicMovement(glide,['spore-glide'],false);
    expect(glide.vel.y).toBe(-2.2); // no jump held = no further lift
    const boots={vel:{x:0,y:8.6,z:0},grounded:false,dashMs:0,
      dashCooldownMs:0};
    applyRelicMovement(boots,['gravity-boots'],false);
    expect(boots.vel.y).toBe(9.9);
    const pad={vel:{x:0,y:13.5,z:0},grounded:false,dashMs:0,
      dashCooldownMs:0};
    applyRelicMovement(pad,['gravity-boots'],false);
    expect(pad.vel.y).toBe(13.5); // pads untouched
  });
});
