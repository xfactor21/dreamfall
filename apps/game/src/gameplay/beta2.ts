import {ABILITIES,CAMPAIGN,OPERATORS,TUNING,chapterById,signaturePowerById} from '@dreamfall/content';

/** Pure logic for the second 5-phase plan (docs/BETA-SECOND-5-PHASE-PLAN.md,
 *  phases C1–C5). No Three/DOM/Date/Math.random: Game.ts/App.tsx feed live
 *  state in and render/apply what these functions decide, so every rule here
 *  is unit-tested in beta2.test.ts without a renderer.
 *
 *  C1 playtest hardening  → BUILD_VERSION (menu footer / bug reports)
 *  C2 chapters 2–3        → chapterGoalProgress, spawnPlanForChapter, shardPositions
 *  C3 bots + arena modes  → spawnPlanForChapter, arenaWave, updateBestWave,
 *                           abilityEffect, weave/matter
 *  C4 chapters 4–6 + pass → chapterGoalProgress, boss spawn, dreamPassTiers
 *  C5 release hardening   → qualityScaler, BUILD_VERSION */

/** Player-facing build stamp for the menu footer + bug reports (C5).
 *  Bump the beta counter per shipped beta; the hash is a deploy concern. */
export const BUILD_VERSION='0.24.10';
export const BUILD_LABEL=`DREAMFALL ${BUILD_VERSION}`;

/** Finite, non-negative number or 0 — live stats can be NaN before first tick. */
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,v):0;
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
const round2=(v:number)=>Math.round(v*100)/100;

// ---------------------------------------------------------------------------
// Chapter goals (C2/C4). Needs/labels come from content campaign.json so the
// HUD can never drift from the chapter data; this only maps goal type → stat.
// ---------------------------------------------------------------------------
export interface ChapterStats{
  resonantKills:number; // Ch.2 Beat Drop
  shards:number;        // Ch.3 Shard Run
  surviveSec:number;    // Ch.4 Gearheart Guard
  weaves:number;        // Ch.5 Dreamweaver Trial
  bossKills:number;     // Ch.6 Nightmare Monolith
  kills:number;         // Ch.1 passthrough (encounters cleared, of 4)
}
export interface ChapterGoalProgress{
  done:boolean;
  /** Progress toward the goal, clamped to [0, need]. */
  current:number;
  need:number;
  /** HUD-ready, e.g. "RESONANCE KILLS 3 / 4", "SURVIVE 41 / 75s". */
  label:string;
  chapterId:number;
  /** Content goal type: linear|resonant|shards|survive|weave|boss. */
  goalType:string;
}
const GOAL_STAT:Record<string,{stat:keyof ChapterStats;label:(c:number,n:number)=>string}>={
  linear:{stat:'kills',label:(c,n)=>`ENCOUNTERS ${c} / ${n}`},
  resonant:{stat:'resonantKills',label:(c,n)=>`RESONANCE KILLS ${c} / ${n}`},
  shards:{stat:'shards',label:(c,n)=>`DREAM SHARDS ${c} / ${n}`},
  survive:{stat:'surviveSec',label:(c,n)=>`SURVIVE ${c} / ${n}s`},
  weave:{stat:'weaves',label:(c,n)=>`DREAMWEAVES ${c} / ${n}`},
  boss:{stat:'bossKills',label:(c,n)=>`NIGHTMARE MONOLITH ${c} / ${n}`},
};
/** Goal progress for chapters 1–6. Ch.1 is a passthrough: its real A→B
 *  objective machinery lives in campaign.ts, so here `kills` is read as
 *  encounters cleared against the content need (4) for HUD/summary use —
 *  Game.ts must not complete Ch.1 from this alone. Unknown chapters return
 *  a not-done zero goal instead of throwing. Missing stats count as 0. */
export function chapterGoalProgress(
  chapterId:number,stats:Partial<ChapterStats>={}):ChapterGoalProgress{
  const chapter=chapterById(chapterId);
  if(!chapter)return{done:false,current:0,need:0,label:'UNKNOWN CHAPTER',
    chapterId,goalType:'unknown'};
  const need=Math.max(0,chapter.goal.need);
  const spec=GOAL_STAT[chapter.goal.type]??GOAL_STAT.linear!;
  const current=clamp(Math.floor(num(stats[spec.stat])),0,need);
  return{done:need>0&&current>=need,current,need,
    label:spec.label(current,need),chapterId:chapter.id,goalType:chapter.goal.type};
}

// ---------------------------------------------------------------------------
// Spawn plans (C2/C3/C4). Specs are DummySpawn-compatible (x/y/z/patrol/
// health/operatorId drop straight into bots) plus kind/boss metadata for the
// real bot FSM. Deterministic: same chapter+wave → same plan, every run.
// ---------------------------------------------------------------------------
export type EnemyKind='grunt'|'runner'|'brute'|'boss';
export interface SpawnSpec{
  id:string; chapterId:number; wave:number;
  /** Content world id for the chapter (clock|void|burrow). */
  worldId:string;
  x:number; y:number; z:number;
  health:number; operatorId:string; patrol:number;
  kind:EnemyKind; boss:boolean;
  /** Boss only: health fraction where the enrage phase starts. */
  enrageAtHealthFrac?:number;
  /** Boss only: nova pulse cadence once enraged. */
  novaCooldownMs?:number;
}
/** Enemies never spawn past this radius (arena radius is 46; margin = walls). */
export const SPAWN_MAX_RADIUS=40;
const CHAPTER_SPAWNS:Record<number,{base:number;health:number;operators:string[]}>={
  1:{base:4,health:100,operators:['clock','nightmare','rookie']},
  2:{base:6,health:110,operators:['void','nightmare','keytar']},
  3:{base:5,health:110,operators:['burrow','nightmare','rookie']},
  4:{base:8,health:120,operators:['clock','nightmare','mono']},
  5:{base:6,health:130,operators:['void','nightmare','mono']},
  6:{base:3,health:140,operators:['mono','nightmare','clock']},
};
export const BOSS_HEALTH=1200;
export const BOSS_OPERATOR_ID='mono';
const validOperator=(id:string)=>OPERATORS.some(o=>o.id===id)?id:OPERATORS[0]!.id;
/** Deterministic ring position: golden-angle spread, radius 14–36 (inside
 *  SPAWN_MAX_RADIUS, outside the central tower/plaza), rotated per
 *  chapter+wave so replays/waves don't stack on the same points. */
function ringPos(seed:number,i:number,count:number){
  const angle=seed*1.7+i*2.399963+(count>0?(i/count)*0.6:0);
  const radius=14+((seed*7+i*11)%23); // 14..36
  return{x:round2(Math.cos(angle)*radius),z:round2(Math.sin(angle)*radius)};
}
/** Enemy spawn specs for a chapter (wave defaults to 1; later waves add
 *  bodies slowly and scale health). Ch.6 always contains exactly one boss
 *  (the Nightmare Monolith, first spec) plus adds. Unknown chapters fall
 *  back to the Ch.1 plan shape under their own id. Fresh objects per call. */
export function spawnPlanForChapter(chapterId:number,wave=1):SpawnSpec[]{
  const chapter=chapterById(chapterId);
  const worldId=chapter?.arena??'clock';
  const cfg=CHAPTER_SPAWNS[chapterId]??CHAPTER_SPAWNS[1]!;
  const w=clamp(Math.floor(num(wave))||1,1,20);
  const count=cfg.base+Math.min(6,Math.floor((w-1)/2));
  const healthMul=1+0.12*(w-1);
  const seed=chapterId*10+w;
  return Array.from({length:count},(_,i):SpawnSpec=>{
    const isBoss=chapterId===6&&i===0;
    const kind:EnemyKind=isBoss?'boss':i%5===4?'brute':i%3===2?'runner':'grunt';
    const pos=isBoss?{x:0,z:-28}:ringPos(seed,i,count);
    const kindMul=kind==='brute'?2.2:kind==='runner'?0.7:1;
    return{
      id:`ch${chapterId}-w${w}-${i}`,chapterId,wave:w,worldId,
      x:pos.x,y:0,z:pos.z,
      health:isBoss?Math.round(BOSS_HEALTH*healthMul)
        :Math.round(cfg.health*kindMul*healthMul),
      operatorId:validOperator(isBoss?BOSS_OPERATOR_ID
        :cfg.operators[i%cfg.operators.length]!),
      patrol:isBoss?0.8:round2(1.5+((seed+i*3)%6)*0.5), // 1.5..4.0
      kind,boss:isBoss,
      ...(isBoss?{enrageAtHealthFrac:0.35,novaCooldownMs:6000}:{}),
    };
  });
}

/** The 8 Dream Shard pickup positions for Ch.3 Shard Run (Burrow Floor).
 *  Deterministic route: alternating inner/outer ring so collecting all 8 is
 *  a loop around the arena, never a straight line. y = pickup hover height. */
export interface ShardPosition{id:string;x:number;y:number;z:number}
export function shardPositions():ShardPosition[]{
  return Array.from({length:8},(_,i)=>{
    const angle=(i/8)*Math.PI*2+Math.PI/8;
    const radius=i%2===0?16:30;
    return{id:`shard-${i+1}`,x:round2(Math.cos(angle)*radius),y:1.2,
      z:round2(Math.sin(angle)*radius)};
  });
}

// ---------------------------------------------------------------------------
// Abilities (C3). Cooldowns/names are data-driven from content ABILITIES;
// the effect table only adds gameplay semantics, keyed by ability id.
// `amount` meaning depends on kind (documented per row); durationMs 0 =
// instant. Unknown ids return undefined — never silently cast Nova.
// ---------------------------------------------------------------------------
export type AbilityEffectKind=
  'nova'|'heal'|'slow'|'decoy'|'matter'|'beat-blast';
export interface AbilityEffect{
  id:string; name:string; cooldownMs:number;
  kind:AbilityEffectKind;
  /** nova/beat-blast: damage · heal: health restored · slow: enemy speed
   *  multiplier (0.45 = 45% speed) · decoy: clone count · matter: matter
   *  restored. */
  amount:number;
  durationMs:number;
  /** heal only: shield restored alongside health. */
  shieldAmount?:number;
  /** nova/beat-blast only: effect radius in metres. */
  radius?:number;
  /** matter only: also drops a free dream-wall ahead. */
  freeWall?:boolean;
  /** beat-blast only: passive Resonance window/multiplier while equipped. */
  resonanceWindowMs?:number; resonanceMultiplier?:number;
}
const EFFECTS:Record<string,Omit<AbilityEffect,'id'|'name'|'cooldownMs'>>={
  'ab-nova':{kind:'nova',amount:55,durationMs:0,radius:7},
  'ab-bloom':{kind:'heal',amount:45,durationMs:0,shieldAmount:30},
  'ab-dilate':{kind:'slow',amount:0.45,durationMs:4000},
  'ab-echo':{kind:'decoy',amount:1,durationMs:6000},
  'ab-matter':{kind:'matter',amount:100,durationMs:0,freeWall:true},
  'ab-resonance':{kind:'beat-blast',amount:60,durationMs:0,radius:8,
    resonanceWindowMs:TUNING.resonanceAmpWindowMs,
    resonanceMultiplier:TUNING.resonanceAmpMultiplier},
};
/** Effect for an ability id, cooldown read live from content ABILITIES.
 *  Every content ability has an effect row (pinned by test). */
export function abilityEffect(abilityId:string):AbilityEffect|undefined{
  const power=signaturePowerById(abilityId);
  if(power)return{id:power.id,name:power.name,cooldownMs:power.cooldownMs,
    kind:power.kind,amount:power.amount,durationMs:power.durationMs,
    shieldAmount:power.shieldAmount,radius:power.radius,freeWall:power.freeWall,
    ...(power.kind==='beat-blast'?{resonanceWindowMs:TUNING.resonanceAmpWindowMs,
      resonanceMultiplier:TUNING.resonanceAmpMultiplier}:{})};
  const ability=ABILITIES.find(a=>a.id===abilityId);
  const effect=EFFECTS[abilityId];
  if(!ability||!effect)return undefined;
  return{id:ability.id,name:ability.name,cooldownMs:ability.cooldownMs,...effect};
}

// ---------------------------------------------------------------------------
// Dreamweave + Dream Matter (C3/C4). Matter pool matches sim createPlayer
// (100). A full pool buys a wall+ramp combo plus change; regen refills a
// wall in ~2s so building stays fluid during the Ch.5 trial.
// ---------------------------------------------------------------------------
export type WeaveKind='wall'|'ramp';
export const MATTER_MAX=100;
export const MATTER_REGEN_PER_SEC=12;
export const WEAVE_COSTS:Record<WeaveKind,number>={wall:25,ramp:35};
export const weaveCost=(kind:WeaveKind):number=>WEAVE_COSTS[kind];
export const canWeave=(matter:number,kind:WeaveKind):boolean=>
  num(matter)>=weaveCost(kind);
/** Matter after spending on a weave; unchanged if the player can't afford it
 *  (caller checks canWeave for feedback — this never goes negative). */
export const spendMatter=(matter:number,kind:WeaveKind):number=>
  canWeave(matter,kind)?clamp(num(matter)-weaveCost(kind),0,MATTER_MAX)
    :clamp(num(matter),0,MATTER_MAX);
/** Matter after dtSec of regen, clamped to [0, MATTER_MAX]. */
export const regenMatter=(matter:number,dtSec:number):number=>
  clamp(num(matter)+MATTER_REGEN_PER_SEC*num(dtSec),0,MATTER_MAX);

// ---------------------------------------------------------------------------
// PRACTICE waves (C3, reclassified Dec 14): Arena Slayer waves are offline
// PRACTICE — not the headline mode, not campaign, not BR. Headline modes
// are the linear campaign (worlds/linear/) and Battle Royale vs
// player-avatar bots (bots/br.ts); see docs/LINEAR-AND-BR.md. Function
// names (arenaWave/updateBestWave) are kept for save/Game compatibility;
// bestWave is a practice personal best. Composition scales with wave,
// health scales separately so late waves stay clearable by positioning.
// ---------------------------------------------------------------------------
export const WAVE_MODE={id:'practice-waves',kind:'practice',
  label:'Practice — Arena Waves',headline:false,
  description:'Offline practice vs escalating bot waves. No placement, no zone, no story — warm up, test weapons/abilities, chase a best wave.'} as const;
/** Mode taxonomy (single source for menu copy): campaign + BR headline,
 *  waves practice. Menu/store UI reads labels from here when wired. */
export const MODE_TAXONOMY=[
  {id:'campaign-linear',kind:'campaign',label:'Campaign — Linear Missions',
   headline:true,
   description:'Authored A→B missions with sections, objectives and story beats (worlds/linear/).'},
  {id:'battle-royale',kind:'battle-royale',label:'Battle Royale — Bot Lobby',
   headline:true,
   description:'Last dreamer standing vs player-avatar bots who fight each other; shrinking dream ring, kill feed, placements (bots/br.ts). Offline bots only — no multiplayer.'},
  WAVE_MODE,
] as const;
export interface ArenaWave{
  wave:number; totalEnemies:number;
  composition:Record<'grunt'|'runner'|'brute',number>;
  healthMultiplier:number;
  /** Coins paid on wave clear (milestone bonus every 5th wave). */
  rewardCoins:number;
  spawnIntervalMs:number;
}
export function arenaWave(wave:number):ArenaWave{
  const w=Math.max(1,Math.floor(num(wave))||1);
  const totalEnemies=Math.min(4+w,24);
  const brute=w<3?0:Math.min(Math.floor((w-1)/3),6);
  const runner=Math.min(Math.floor(w/2),8);
  const grunt=Math.max(0,totalEnemies-brute-runner);
  return{
    wave:w,totalEnemies,
    composition:{grunt,runner,brute},
    healthMultiplier:round2(Math.min(1+0.15*(w-1),3)),
    rewardCoins:50+w*25+totalEnemies*5+(w%5===0?150:0),
    spawnIntervalMs:Math.max(600,1800-(w-1)*120),
  };
}
/** bestWave persistence helper: never regresses, ignores junk input. */
export const updateBestWave=(currentBest:number,waveCleared:number):number=>
  Math.max(Math.floor(num(currentBest)),Math.floor(num(waveCleared)));

// ---------------------------------------------------------------------------
// Quality scaler (C5). Tier names match engine/renderer QUALITY_TIERS.
// Hysteresis: upgrade only with real headroom, downgrade when frames slip,
// drop two tiers on severe jank — one decision per call, caller re-measures.
// ---------------------------------------------------------------------------
export type QualityTier='low'|'medium'|'high'|'ultra';
export const QUALITY_TIER_ORDER:QualityTier[]=['low','medium','high','ultra'];
export const QUALITY_FRAME_MS={upgradeBelow:11,downgradeAbove:20,severeAbove:34} as const;
/** Starting tier: touch/tablet starts LOW and earns its way up — starting
 *  at high with bloom+GTAO made Roblox-class tablets crawl for seconds. */
export function initialQualityTier(coarse:boolean,cores=8,memoryGB=8):QualityTier{
  if(coarse&&(cores<=4||memoryGB<=3))return 'low';
  if(coarse)return 'medium';
  return cores<=4?'medium':'high';
}
const QUALITY_SETTINGS:Record<QualityTier,
  {pixelRatio:number;shadows:boolean;shadowMapSize:number}>={
  low:{pixelRatio:0.75,shadows:false,shadowMapSize:0},
  medium:{pixelRatio:1,shadows:true,shadowMapSize:1024},
  high:{pixelRatio:1.25,shadows:true,shadowMapSize:2048},
  ultra:{pixelRatio:1.5,shadows:true,shadowMapSize:2048},
};
export interface QualityDecision{
  tier:QualityTier; pixelRatio:number; shadows:boolean; shadowMapSize:number;
  changed:boolean; direction:'up'|'down'|'hold';
}
export function qualityScaler(
  frameMsAvg:number,currentTier:QualityTier):QualityDecision{
  const idx=QUALITY_TIER_ORDER.indexOf(currentTier);
  const from=idx>=0?idx:QUALITY_TIER_ORDER.indexOf('high');
  let to=from;
  if(Number.isFinite(frameMsAvg)&&frameMsAvg>0){
    if(frameMsAvg>QUALITY_FRAME_MS.severeAbove)to=from-2;
    else if(frameMsAvg>QUALITY_FRAME_MS.downgradeAbove)to=from-1;
    else if(frameMsAvg<QUALITY_FRAME_MS.upgradeBelow)to=from+1;
  }
  to=clamp(to,0,QUALITY_TIER_ORDER.length-1);
  const tier=QUALITY_TIER_ORDER[to]!;
  return{tier,...QUALITY_SETTINGS[tier],changed:to!==from,
    direction:to>from?'up':to<from?'down':'hold'};
}

// ---------------------------------------------------------------------------
// Dream Pass (C4, free tier track). Points mirror ui/save playerLevel
// weights (kill 10 · chapter 200 · bestWave 50) so pass progress and player
// level can never tell different stories. Claim state is caller-persisted:
// pass already-claimed tier numbers in, get claimed vs available back.
// ---------------------------------------------------------------------------
export const DREAM_PASS_TIER_COUNT=10;
export const DREAM_PASS_POINTS={perKill:10,perChapter:200,perBestWave:50} as const;
/** Cumulative points to earn tier n (1-based): 100, 300, 600, 1000, … */
export const dreamPassTierPoints=(tier:number):number=>
  50*Math.max(0,Math.floor(num(tier)))*(Math.floor(num(tier))+1);
export interface DreamPassTier{
  tier:number; requiredPoints:number; rewardCoins:number;
  earned:boolean;
  /** Earned and already claimed (per the claimedTiers argument). */
  claimed:boolean;
  /** Earned but not yet claimed — ready for a claim button. */
  available:boolean;
  status:'claimed'|'available'|'locked';
}
export interface DreamPassProgress{
  points:number;
  /** Highest earned tier (0 = none yet). */
  currentTier:number;
  tiers:DreamPassTier[];
  claimedCount:number; availableCount:number;
  nextTier:DreamPassTier|null;
}
/** completedChapters accepts a count or the save's completed-chapter array. */
export function dreamPassTiers(
  totalKills:number,
  completedChapters:number|readonly number[],
  bestWave:number,
  claimedTiers:readonly number[]=[]):DreamPassProgress{
  const chapters=Array.isArray(completedChapters)
    ?new Set(completedChapters.filter(c=>c>=1&&c<=CAMPAIGN.length)).size
    :Math.floor(num(completedChapters));
  const points=Math.floor(num(totalKills))*DREAM_PASS_POINTS.perKill
    +chapters*DREAM_PASS_POINTS.perChapter
    +Math.floor(num(bestWave))*DREAM_PASS_POINTS.perBestWave;
  const claimedSet=new Set(claimedTiers);
  const tiers=Array.from({length:DREAM_PASS_TIER_COUNT},(_,i):DreamPassTier=>{
    const tier=i+1,requiredPoints=dreamPassTierPoints(tier);
    const earned=points>=requiredPoints;
    const claimed=earned&&claimedSet.has(tier);
    return{tier,requiredPoints,rewardCoins:tier*100,earned,claimed,
      available:earned&&!claimed,
      status:claimed?'claimed':earned?'available':'locked'};
  });
  return{points,
    currentTier:tiers.filter(t=>t.earned).length,
    tiers,
    claimedCount:tiers.filter(t=>t.claimed).length,
    availableCount:tiers.filter(t=>t.available).length,
    nextTier:tiers.find(t=>!t.earned)??null};
}
