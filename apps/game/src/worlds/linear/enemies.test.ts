import {describe,it,expect} from 'vitest';
import {enemyTypeById,placementToSpawn,cheshirePlacement,
  cheshireVariant,CHESHIRE_ASSET_ID,teapotPlacement,TEAPOT_TIERS,
  WONDERLAND_SPAWN_ORDER} from './enemies';
import {CH4_WONDERLAND} from './levels';

/** 0.15 Phase D: HQ Cheshire everywhere, teapot second + growing,
 *  Queen on her own authored asset. */
describe('wonderland spawns (0.15)',()=>{
  it('every Cheshire spawn is the HQ model, unlabeled',()=>{
    const placements=CH4_WONDERLAND.sections
      .flatMap(s=>s.placements).filter(p=>p.typeId==='cheshire-drone');
    expect(placements.length).toBeGreaterThanOrEqual(8);
    for(const p of placements){
      expect(p.assetId).toBe(CHESHIRE_ASSET_ID);
      expect(p.label).toBeUndefined();
      const sp=placementToSpawn(p);
      expect(sp.enemyId).toBe('cheshire-hq');
      expect(sp.label).toBeUndefined();
      expect(sp.motion).toBe('fly'); // floating, mixed in anytime
    }
    // Queen summons (Game.ts) go through cheshireVariant: HQ too.
    for(let i=0;i<6;i++)
      expect(cheshireVariant(i).assetId).toBe('cheshire-hq');
    expect(enemyTypeById('cheshire-drone')!.assetId).toBe('cheshire-hq');
    expect(cheshirePlacement(1,2).assetId).toBe('cheshire-hq');
  });
  it('teapot tiers grow in scale and health toward the castle',()=>{
    const spawns=TEAPOT_TIERS.map(t=>
      placementToSpawn(teapotPlacement(0,0,0,t.tier)));
    for(const sp of spawns){
      expect(sp.enemyId).toBe('neon-royal-teapot');
      expect(sp.motion).toBe('hover');
    }
    expect(spawns[0]!.scale).toBeGreaterThanOrEqual(1.9); // brute-sized (Chris Dec 21)
    expect(spawns[2]!.scale).toBeGreaterThanOrEqual(3);
    expect(spawns[1]!.scale).toBeGreaterThan(spawns[0]!.scale!);
    expect(spawns[2]!.scale).toBeGreaterThan(spawns[1]!.scale!);
    expect(spawns[2]!.health).toBeGreaterThan(spawns[0]!.health!);
    // Dec 24 nerf: no teapot tier out-tanks the Red Queen boss (650),
    // and tier-3 TTK at ~89 sustained Pulse DPS stays under ~7s.
    const queen=enemyTypeById('red-queen')!.health;
    for(const sp of spawns)expect(sp.health).toBeLessThan(queen);
    expect(spawns[2]!.health!/89).toBeLessThan(7);
    expect(TEAPOT_TIERS.map(t=>t.health)).toEqual([300,420,560,640]); // tier4 occasional scaled-up
    // Out-of-range tiers clamp instead of crashing level data.
    expect(teapotPlacement(0,0,0,99).scale).toBe(TEAPOT_TIERS[3].scale);
  });
  it('spawn order: knights first, teapot second, Cheshire anytime',()=>{
    const first=WONDERLAND_SPAWN_ORDER[0]!;
    expect(first.section).toBe('hall-of-doors');
    expect(first.order[0]).toBe('card-knight');
    expect(first.order[1]).toBe('neon-royal-teapot');
    expect(first.order).toContain('cheshire-drone');
    const tiers=WONDERLAND_SPAWN_ORDER.map(s=>s.teapotTier);
    expect(Math.max(...tiers)).toBe(3);
    expect(tiers[tiers.length-1]).toBe(3); // biggest at the castle
    for(const s of WONDERLAND_SPAWN_ORDER)
      expect(s.order).toContain('cheshire-drone');
  });
  it('teapot actually placed in the opening section, after knights',()=>{
    const first=CH4_WONDERLAND.sections[0]!;
    const kinds=first.placements.map(p=>p.typeId);
    expect(kinds).toContain('neon-royal-teapot');
    expect(kinds.indexOf('card-knight'))
      .toBeLessThan(kinds.indexOf('neon-royal-teapot'));
  });
  it('Red Queen wears her authored asset, not the eye',()=>{
    expect(enemyTypeById('red-queen')!.assetId).toBe('red-queen');
  });
  it('phantom trickster elite placed late, after knights/teapot (0.15.2)',()=>{
    const t=enemyTypeById('phantom-trickster')!;
    expect(t.assetId).toBe('phantom-trickster');
    expect(t.health).toBeGreaterThan(400); // 0.21.1: 680 was a wall
    const sections=CH4_WONDERLAND.sections;
    const placed=sections.flatMap(sec=>sec.placements
      .filter(p=>p.typeId==='phantom-trickster')
      .map(p=>({section:sec.id,wave:p.wave??0})));
    expect(placed.length).toBe(1); // 0.24 tea party thinned
    // never in the opening sections; elite waves only
    expect(placed.map(p=>p.section)).toEqual(
      ['red-queen-castle']);
    for(const p of placed)expect(p.wave).toBeGreaterThanOrEqual(1);
    const order=[...WONDERLAND_SPAWN_ORDER.at(-1)!.order] as string[];
    expect(order.indexOf('phantom-trickster'))
      .toBeGreaterThan(order.indexOf('neon-royal-teapot'));
  });
});

describe('Dec24 regressions',()=>{
  it('no overhead text logos on any Ch4 placement (teapot bug)',()=>{
    const placements=CH4_WONDERLAND.sections.flatMap(s=>s.placements);
    expect(placements.every(p=>p.label===undefined)).toBe(true);
    for(const p of placements)
      expect(placementToSpawn(p).label).toBeUndefined();
  });
  it('Shadow Spade is the Card Knight enemy sentry type',()=>{
    const knights=CH4_WONDERLAND.sections.flatMap(s=>s.placements)
      .filter(p=>p.typeId==='card-knight');
    expect(knights.length).toBeGreaterThan(0);
    for(const p of knights)
      expect(placementToSpawn(p).enemyId).toBe('card-knight-sentry');
    expect(enemyTypeById('card-knight')!.assetId).toBe('card-knight-sentry');
  });
});
