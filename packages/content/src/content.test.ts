import {describe,it,expect} from 'vitest';
import {OPERATORS,WORLDS,WEAPONS,WEAPON_LOOKS,CAMPAIGN,BETA_LEVEL_1,
  ALL_MAPS_UNLOCKED_FREE,ARENA_UNLOCKS,isArenaUnlocked,unlockedArenas,
  isArenaUnlockedByProgress,isChapterUnlocked,isChapterUnlockedByProgress,
  nextChapter,completeChapter,looksForWeapon} from './index';

describe('beta content data',()=>{
  it('every operator has a designed, distinct skin kind',()=>{
    const kinds=OPERATORS.map(o=>o.skin.kind);
    expect(new Set(kinds).size).toBe(OPERATORS.length);
    for(const o of OPERATORS)expect(o.skin.headgear.length).toBeGreaterThan(2);
  });
  it('every weapon look binds to a real weapon; original four have looks',()=>{
    for(const l of WEAPON_LOOKS)
      expect(WEAPONS.some(w=>w.id===l.weaponId),l.id).toBe(true);
    for(const w of WEAPONS)
      expect(looksForWeapon(w.id).length,w.id).toBeGreaterThan(0);
  });
  it('each world has a unique theme + landscape',()=>{
    expect(new Set(WORLDS.map(w=>w.theme)).size).toBe(6);
    for(const w of WORLDS)expect(w.landscape.length).toBeGreaterThanOrEqual(5);
  });
  it('chapter 1 is the linear A→B Gearheart Run (mega upgrade)',()=>{
    expect(CAMPAIGN[0]).toMatchObject({arena:'clock',mode:'linear-ab',parTimeSec:315});
    expect(CAMPAIGN.map(c=>c.parTimeSec)).toEqual([315,310,325,335,340,355]);
    expect(CAMPAIGN.every(c=>c.mode==='linear-ab'&&c.goal.type==='linear'
      &&c.goal.need===4)).toBe(true);
    expect(BETA_LEVEL_1.start.id).toBe('A');
    expect(BETA_LEVEL_1.finish.id).toBe('B');
    expect(BETA_LEVEL_1.objectives).toHaveLength(4);
    expect(BETA_LEVEL_1.objectives.reduce((s,o)=>s+o.parTimeSec,0)).toBe(120);
    expect(BETA_LEVEL_1.route.length).toBeGreaterThanOrEqual(8);
    for(const o of BETA_LEVEL_1.objectives){
      expect(o.spawns.length).toBeGreaterThanOrEqual(o.kind==='resonant'?2:1);
      for(const s of o.spawns)
        expect(OPERATORS.some(op=>op.id===s.operatorId),s.operatorId).toBe(true);
    }
  });
  it('progression rule kept: Clock arena unlocks by clearing chapter 1',()=>{
    expect(ARENA_UNLOCKS.find(a=>a.arena==='clock')?.byChapter).toBe(1);
    expect(isArenaUnlockedByProgress('clock',[])).toBe(false);
    expect(isArenaUnlockedByProgress('clock',[1])).toBe(true);
    expect(isArenaUnlockedByProgress('void',[1])).toBe(false);
    expect(isArenaUnlockedByProgress('void',[1,2])).toBe(true);
    expect(isArenaUnlockedByProgress('burrow',[1,2,3])).toBe(true);
    expect(isChapterUnlockedByProgress(4,1)).toBe(false);
    expect(isChapterUnlockedByProgress(4,4)).toBe(true);
  });
  it('0.14.0 free-for-now: fresh save gets every chapter + arena (Alice jump)',()=>{
    expect(ALL_MAPS_UNLOCKED_FREE).toBe(true);
    // No sign-in, no completions, frontier still 1 — everything playable.
    for(const c of CAMPAIGN)expect(isChapterUnlocked(c.id,1),`ch${c.id}`).toBe(true);
    expect(isChapterUnlocked(4,1)).toBe(true); // Wonderland / Alice
    for(const w of WORLDS)expect(isArenaUnlocked(w.id,[]),w.id).toBe(true);
    expect(unlockedArenas([]).sort()).toEqual(WORLDS.map(w=>w.id).sort());
    expect(nextChapter({unlocked:1,completed:[1,2,3],stars:{}})?.id).toBe(4);
    // Unknown ids stay locked even while free.
    expect(isArenaUnlocked('mars',[])).toBe(false);
    expect(isChapterUnlocked(99,1)).toBe(false);
  });
  it('completeChapter pays + unlocks once; replay is free of both',()=>{
    const fresh={unlocked:1,completed:[],stars:{}};
    const done=completeChapter(fresh,1,200);
    expect(done.rewardCoins).toBe(600);
    expect(done.newlyUnlockedArenas).toEqual(['clock']);
    expect(done.newlyUnlockedChapter).toBe(2);
    expect(done.progress).toMatchObject({unlocked:2,completed:[1],stars:{'1':3}});
    const replay=completeChapter(done.progress,1,90);
    expect(replay.rewardCoins).toBe(0);
    expect(replay.newlyUnlockedArenas).toEqual([]);
    expect(replay.progress.completed).toEqual([1]);
  });
});
