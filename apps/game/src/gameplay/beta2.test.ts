import {describe,it,expect} from 'vitest';
import {ABILITIES,CAMPAIGN,OPERATORS,TUNING} from '@dreamfall/content';
import {
  BUILD_VERSION,BUILD_LABEL,chapterGoalProgress,spawnPlanForChapter,
  SPAWN_MAX_RADIUS,BOSS_HEALTH,shardPositions,abilityEffect,
  MATTER_MAX,MATTER_REGEN_PER_SEC,WEAVE_COSTS,weaveCost,canWeave,
  spendMatter,regenMatter,arenaWave,updateBestWave,qualityScaler,
  QUALITY_TIER_ORDER,dreamPassTiers,dreamPassTierPoints,
  DREAM_PASS_TIER_COUNT,
} from './beta2';

describe('BUILD_VERSION (C1/C5)',()=>{
  it('is a beta semver stamp with a player-facing label',()=>{
    expect(BUILD_VERSION).toMatch(/^\d+\.\d+\.\d+-beta\.\d+$/);
    expect(BUILD_LABEL).toBe(`DREAMFALL Beta ${BUILD_VERSION}`);
  });
});

describe('chapterGoalProgress (C2/C4)',()=>{
  it('ch2-4: linear story missions (5 sections, director-owned)',()=>{
    for(const ch of [2,3,4]){
      expect(chapterGoalProgress(ch,{kills:4}))
        .toMatchObject({done:false,current:4,need:5,goalType:'linear'});
      expect(chapterGoalProgress(ch,{kills:5}).done).toBe(true);
    }
    // Ch.4 is the Wonderland rescue, not the old survive trial
    expect(CAMPAIGN[3]!.title).toContain('Rabbit Hole');
  });
  it('ch5: 6 weaves',()=>{
    expect(chapterGoalProgress(5,{weaves:5}).done).toBe(false);
    expect(chapterGoalProgress(5,{weaves:6}).done).toBe(true);
  });
  it('ch6: 1 boss kill',()=>{
    expect(chapterGoalProgress(6,{bossKills:0,kills:50}).done).toBe(false);
    expect(chapterGoalProgress(6,{bossKills:1}))
      .toMatchObject({done:true,current:1,need:1,goalType:'boss'});
  });
  it('ch1 passthrough reads kills as encounters vs content need',()=>{
    const need=CAMPAIGN[0]!.goal.need;
    expect(chapterGoalProgress(1,{kills:2}))
      .toMatchObject({done:false,current:2,need,goalType:'linear'});
    expect(chapterGoalProgress(1,{kills:need}).done).toBe(true);
  });
  it('needs always match content campaign.json',()=>{
    for(const ch of CAMPAIGN)
      expect(chapterGoalProgress(ch.id,{}).need).toBe(ch.goal.need);
  });
  it('junk input never throws or goes negative',()=>{
    expect(chapterGoalProgress(2,{resonantKills:-3}).current).toBe(0);
    expect(chapterGoalProgress(2,{resonantKills:NaN}).current).toBe(0);
    expect(chapterGoalProgress(99,{kills:10}))
      .toMatchObject({done:false,current:0,need:0});
    expect(chapterGoalProgress(3).current).toBe(0);
  });
});

describe('spawnPlanForChapter (C2/C3/C4)',()=>{
  it('every chapter: deterministic, in-radius, valid operators',()=>{
    for(let ch=1;ch<=6;ch++){
      const a=spawnPlanForChapter(ch),b=spawnPlanForChapter(ch);
      expect(a).toEqual(b);
      expect(a).not.toBe(b); // fresh objects, safe to mutate in Game
      expect(a.length).toBeGreaterThanOrEqual(3);
      for(const s of a){
        expect(Math.hypot(s.x,s.z)).toBeLessThanOrEqual(SPAWN_MAX_RADIUS);
        expect(s.y).toBe(0);
        expect(s.health).toBeGreaterThan(0);
        expect(s.patrol).toBeGreaterThan(0);
        expect(OPERATORS.some(o=>o.id===s.operatorId)).toBe(true);
        expect(s.worldId).toBe(CAMPAIGN[ch-1]!.arena);
        expect(s.chapterId).toBe(ch);
      }
      expect(new Set(a.map(s=>s.id)).size).toBe(a.length);
    }
  });
  it('ch2 spawns enough enemies to score 4 resonant kills',()=>{
    expect(spawnPlanForChapter(2).length).toBeGreaterThanOrEqual(4);
  });
  it('ch6 has exactly one boss: the Monolith, first, with enrage spec',()=>{
    const plan=spawnPlanForChapter(6);
    const bosses=plan.filter(s=>s.boss);
    expect(bosses).toHaveLength(1);
    expect(plan[0]).toBe(bosses[0]);
    expect(bosses[0]).toMatchObject({kind:'boss',operatorId:'mono',
      health:BOSS_HEALTH,enrageAtHealthFrac:0.35,novaCooldownMs:6000});
    expect(plan.length).toBeGreaterThan(1); // adds alongside the boss
    for(let ch=1;ch<=5;ch++)
      expect(spawnPlanForChapter(ch).some(s=>s.boss)).toBe(false);
  });
  it('later waves add bodies and scale health, positions rotate',()=>{
    const w1=spawnPlanForChapter(4,1),w5=spawnPlanForChapter(4,5);
    expect(w5.length).toBeGreaterThan(w1.length);
    expect(w5[0]!.health).toBeGreaterThan(w1[0]!.health);
    expect(w5.map(s=>[s.x,s.z])).not.toEqual(w1.map(s=>[s.x,s.z]));
    expect(spawnPlanForChapter(6,3).filter(s=>s.boss)).toHaveLength(1);
    expect(spawnPlanForChapter(6,3)[0]!.health).toBeGreaterThan(BOSS_HEALTH);
  });
  it('wave junk clamps to wave 1; huge waves stay bounded',()=>{
    expect(spawnPlanForChapter(2,0)).toEqual(spawnPlanForChapter(2,1));
    expect(spawnPlanForChapter(2,NaN)).toEqual(spawnPlanForChapter(2,1));
    const huge=spawnPlanForChapter(4,9999);
    expect(huge[0]!.wave).toBe(20);
    for(const s of huge)
      expect(Math.hypot(s.x,s.z)).toBeLessThanOrEqual(SPAWN_MAX_RADIUS);
  });
});

describe('shardPositions (C2)',()=>{
  it('8 deterministic, distinct, in-radius pickups',()=>{
    const a=shardPositions(),b=shardPositions();
    expect(a).toEqual(b);
    expect(a).toHaveLength(8);
    expect(new Set(a.map(s=>`${s.x},${s.z}`)).size).toBe(8);
    for(const s of a){
      expect(Math.hypot(s.x,s.z)).toBeLessThanOrEqual(SPAWN_MAX_RADIUS);
      expect(s.y).toBeGreaterThan(0);
    }
    // legacy arena pickups ship spares over the section need
    expect(a.length).toBeGreaterThanOrEqual(chapterGoalProgress(3,{}).need);
  });
});

describe('abilityEffect (C3)',()=>{
  it('covers all 6 content abilities, cooldowns data-driven',()=>{
    expect(ABILITIES).toHaveLength(6);
    for(const ab of ABILITIES){
      const fx=abilityEffect(ab.id);
      expect(fx).toBeDefined();
      expect(fx!.cooldownMs).toBe(ab.cooldownMs);
      expect(fx!.name).toBe(ab.name);
      expect(fx!.amount).toBeGreaterThan(0);
      expect(fx!.durationMs).toBeGreaterThanOrEqual(0);
    }
  });
  it('effect semantics match the content descriptions',()=>{
    expect(abilityEffect('ab-nova'))
      .toMatchObject({kind:'nova',cooldownMs:10000});
    expect(abilityEffect('ab-nova')!.radius).toBeGreaterThan(0);
    expect(abilityEffect('ab-bloom'))
      .toMatchObject({kind:'heal',amount:45,shieldAmount:30});
    expect(abilityEffect('ab-dilate'))
      .toMatchObject({kind:'slow',amount:0.45,durationMs:4000});
    expect(abilityEffect('ab-echo')!.kind).toBe('decoy');
    expect(abilityEffect('ab-echo')!.durationMs).toBeGreaterThan(0);
    expect(abilityEffect('ab-matter'))
      .toMatchObject({kind:'matter',amount:MATTER_MAX,freeWall:true});
    expect(abilityEffect('ab-resonance')).toMatchObject({kind:'beat-blast',
      resonanceWindowMs:TUNING.resonanceAmpWindowMs,
      resonanceMultiplier:TUNING.resonanceAmpMultiplier});
  });
  it('unknown ability is undefined, never a silent Nova',()=>{
    expect(abilityEffect('ab-nope')).toBeUndefined();
    expect(abilityEffect('')).toBeUndefined();
  });
});

describe('weave / matter (C3/C4)',()=>{
  it('costs: wall+ramp combo from a full pool',()=>{
    expect(weaveCost('wall')).toBe(WEAVE_COSTS.wall);
    expect(weaveCost('ramp')).toBeGreaterThan(weaveCost('wall'));
    expect(weaveCost('wall')+weaveCost('ramp')).toBeLessThanOrEqual(MATTER_MAX);
    expect(MATTER_MAX/weaveCost('wall')).toBeGreaterThanOrEqual(3);
    // 6 weaves (Ch.5) is reachable: full pool + regen covers the cheapest path
    expect(MATTER_MAX+MATTER_REGEN_PER_SEC*10)
      .toBeGreaterThanOrEqual(6*weaveCost('wall'));
  });
  it('canWeave / spendMatter boundaries',()=>{
    expect(canWeave(weaveCost('wall'),'wall')).toBe(true);
    expect(canWeave(weaveCost('wall')-1,'wall')).toBe(false);
    expect(canWeave(NaN,'wall')).toBe(false);
    expect(spendMatter(100,'ramp')).toBe(100-weaveCost('ramp'));
    expect(spendMatter(10,'wall')).toBe(10); // unaffordable: unchanged
    expect(spendMatter(-5,'wall')).toBe(0);
  });
  it('regen clamps to [0, MATTER_MAX] and ignores junk dt',()=>{
    expect(regenMatter(0,1)).toBe(MATTER_REGEN_PER_SEC);
    expect(regenMatter(95,10)).toBe(MATTER_MAX);
    expect(regenMatter(50,NaN)).toBe(50);
    expect(regenMatter(50,-3)).toBe(50);
  });
});

describe('arenaWave + updateBestWave (C3)',()=>{
  it('composition sums to total and scales up',()=>{
    let prevTotal=0;
    for(let w=1;w<=12;w++){
      const wave=arenaWave(w);
      const sum=wave.composition.grunt+wave.composition.runner
        +wave.composition.brute;
      expect(sum).toBe(wave.totalEnemies);
      expect(wave.totalEnemies).toBeGreaterThanOrEqual(prevTotal);
      expect(wave.rewardCoins).toBeGreaterThan(0);
      expect(wave.healthMultiplier).toBeGreaterThanOrEqual(1);
      prevTotal=wave.totalEnemies;
    }
    // base reward grows wave over wave (milestone waves pay a bonus on top,
    // so the wave after a milestone can pay less than the milestone itself)
    expect(arenaWave(4).rewardCoins).toBeGreaterThan(arenaWave(1).rewardCoins);
    expect(arenaWave(9).rewardCoins).toBeGreaterThan(arenaWave(6).rewardCoins);
    expect(arenaWave(10).rewardCoins).toBeGreaterThan(arenaWave(5).rewardCoins);
  });
  it('wave 1 is gentle, wave 5 pays a milestone, brutes arrive later',()=>{
    expect(arenaWave(1)).toMatchObject({wave:1,healthMultiplier:1,
      composition:{brute:0}});
    expect(arenaWave(5).rewardCoins-arenaWave(4).rewardCoins)
      .toBeGreaterThan(arenaWave(4).rewardCoins-arenaWave(3).rewardCoins);
    expect(arenaWave(6).composition.brute).toBeGreaterThan(0);
    expect(arenaWave(6).composition.runner).toBeGreaterThan(0);
  });
  it('scaling is capped so endless waves stay bounded',()=>{
    const w=arenaWave(500);
    expect(w.totalEnemies).toBeLessThanOrEqual(24);
    expect(w.healthMultiplier).toBeLessThanOrEqual(3);
    expect(w.spawnIntervalMs).toBeGreaterThanOrEqual(600);
    expect(arenaWave(0).wave).toBe(1);
    expect(arenaWave(NaN).wave).toBe(1);
  });
  it('updateBestWave never regresses',()=>{
    expect(updateBestWave(3,5)).toBe(5);
    expect(updateBestWave(5,3)).toBe(5);
    expect(updateBestWave(0,1)).toBe(1);
    expect(updateBestWave(NaN,2)).toBe(2);
    expect(updateBestWave(4,NaN)).toBe(4);
  });
});

describe('qualityScaler (C5)',()=>{
  it('holds tier inside the hysteresis band',()=>{
    for(const tier of QUALITY_TIER_ORDER){
      const d=qualityScaler(16.7,tier); // ~60fps: no change either way
      expect(d).toMatchObject({tier,changed:false,direction:'hold'});
    }
  });
  it('downgrades one tier when frames slip, two on severe jank',()=>{
    expect(qualityScaler(28,'ultra'))
      .toMatchObject({tier:'high',changed:true,direction:'down'});
    expect(qualityScaler(50,'ultra')).toMatchObject({tier:'medium'});
    expect(qualityScaler(50,'medium')).toMatchObject({tier:'low'});
    expect(qualityScaler(50,'low'))
      .toMatchObject({tier:'low',changed:false,direction:'hold'});
  });
  it('upgrades only with headroom, capped at ultra',()=>{
    expect(qualityScaler(8,'low'))
      .toMatchObject({tier:'medium',changed:true,direction:'up'});
    expect(qualityScaler(8,'ultra'))
      .toMatchObject({tier:'ultra',changed:false});
    expect(qualityScaler(13,'low').tier).toBe('low'); // not enough headroom
  });
  it('settings per tier: pixel ratio + shadows',()=>{
    expect(qualityScaler(16,'low'))
      .toMatchObject({pixelRatio:1,shadows:false,shadowMapSize:0});
    expect(qualityScaler(16,'medium'))
      .toMatchObject({pixelRatio:1.25,shadows:true,shadowMapSize:1024});
    expect(qualityScaler(16,'high'))
      .toMatchObject({pixelRatio:1.5,shadows:true,shadowMapSize:2048});
    expect(qualityScaler(16,'ultra'))
      .toMatchObject({pixelRatio:1.75,shadows:true,shadowMapSize:2048});
  });
  it('junk frame times hold the current tier',()=>{
    expect(qualityScaler(NaN,'high').tier).toBe('high');
    expect(qualityScaler(0,'medium').tier).toBe('medium');
    expect(qualityScaler(-5,'low').tier).toBe('low');
  });
});

describe('dreamPassTiers (C4)',()=>{
  it('fresh save: no tiers, tier 1 is next',()=>{
    const p=dreamPassTiers(0,[],0);
    expect(p.points).toBe(0);
    expect(p.currentTier).toBe(0);
    expect(p.availableCount).toBe(0);
    expect(p.claimedCount).toBe(0);
    expect(p.tiers).toHaveLength(DREAM_PASS_TIER_COUNT);
    expect(p.nextTier?.tier).toBe(1);
    expect(p.tiers.every(t=>t.status==='locked')).toBe(true);
  });
  it('points use playerLevel weights; count and array forms agree',()=>{
    const byArray=dreamPassTiers(10,[1,2],3);
    const byCount=dreamPassTiers(10,2,3);
    expect(byArray.points).toBe(10*10+2*200+3*50);
    expect(byCount.points).toBe(byArray.points);
    // duplicate/invalid chapter ids in the array don't double-count
    expect(dreamPassTiers(0,[1,1,99],0).points).toBe(200);
  });
  it('earned tiers are available until claimed, then claimed',()=>{
    const p=dreamPassTiers(30,0,0); // 300 pts = tiers 1+2 exactly
    expect(p.currentTier).toBe(2);
    expect(p.availableCount).toBe(2);
    expect(p.tiers[0]).toMatchObject({tier:1,requiredPoints:100,
      earned:true,available:true,claimed:false,status:'available'});
    expect(p.nextTier?.tier).toBe(3);
    const claimed=dreamPassTiers(30,0,0,[1]);
    expect(claimed.claimedCount).toBe(1);
    expect(claimed.availableCount).toBe(1);
    expect(claimed.tiers[0]!.status).toBe('claimed');
    expect(claimed.tiers[1]!.status).toBe('available');
    // claiming an unearned tier does nothing
    expect(dreamPassTiers(0,0,0,[5]).claimedCount).toBe(0);
  });
  it('thresholds rise and rewards scale; maxing out has no next tier',()=>{
    for(let t=2;t<=DREAM_PASS_TIER_COUNT;t++)
      expect(dreamPassTierPoints(t)).toBeGreaterThan(dreamPassTierPoints(t-1));
    const maxed=dreamPassTiers(100000,[1,2,3,4,5,6],99);
    expect(maxed.currentTier).toBe(DREAM_PASS_TIER_COUNT);
    expect(maxed.nextTier).toBeNull();
    expect(maxed.tiers.at(-1)!.rewardCoins)
      .toBe(DREAM_PASS_TIER_COUNT*100);
  });
  it('junk stats count as zero',()=>{
    expect(dreamPassTiers(NaN,NaN,NaN).points).toBe(0);
    expect(dreamPassTiers(-50,-2,-1).points).toBe(0);
  });
});
