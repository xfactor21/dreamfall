import operators from './data/operators.json';
import worlds from './data/worlds.json';
import weapons from './data/weapons.json';
import abilities from './data/abilities.json';
import campaign from './data/campaign.json';
import store from './data/store.json';
export type Rarity='common'|'rare'|'epic'|'legendary';
/** Designed skin data: drives the procedural silhouette in
 *  apps/game/src/characters/operatorMesh.ts (kind = headgear/back/chest build). */
export interface SkinDesign{kind:string;headgear:string;back:string;chest:string;
  pattern:string;visor:string;silhouette:'slim'|'standard'|'bulky'|'gown';
  trim:string;previewPose:string}
export interface Operator{id:string;name:string;rarity:string;desc:string;coins:number;shards:number;usd:string;c1:string;c2:string;accent:string;role:string;model:string;status:string;skin:SkinDesign}
export interface World{id:string;name:string;bg:string;fog:string;sky:string[];ground:string[];block:string;trim:string[];planet:string;ring:string;prop:string;pad:string;arenaRadius:number;blocks:[number,number,number,number,number][];pads:[number,number][];
  theme:string;tagline:string;landscape:string[];ambient:string;surface:string;landmark:string;
  unlock:{byChapter:number;defaultUnlocked:boolean}}
export interface WeaponDesign{silhouette:string;body:string;trim:string;glow:string;charm:string;muzzle:string}
export interface Weapon{id:string;name:string;dmg:number;rateMs:number;mag:number;spread:number;pellets:number;reloadMs:number;auto:boolean;keytar?:boolean;pierce?:boolean;ads?:boolean;design:WeaponDesign}
/** A store weapon look: cosmetic only, bound to one weapon, previewable as a
 *  real mesh via weapons/viewmodel.ts createWeaponPreview(lookId). */
export interface WeaponLook{id:string;name:string;rarity:string;desc:string;coins:number;shards:number;usd:string;icon:string;accent:string;
  weaponId:string;finish:string;pattern:string;palette:{body:string;trim:string;glow:string};preview:string}
export interface Ability{id:string;name:string;rarity:string;desc:string;coins:number;shards:number;usd:string;icon:string;accent:string;cooldownMs:number}

export interface CampaignSpawn{x:number;z:number;y:number;patrol:number;health:number;operatorId:string}
export interface CampaignObjective{id:string;label:string;kind:string;need:number;parTimeSec:number;
  waypoint:{x:number;z:number;y:number;radius:number};hint:string;spawns:CampaignSpawn[]}
export interface CampaignLevel{id:string;kind:'linear-ab';arena:string;parTimeSec:number;
  start:{id:string;label:string;x:number;z:number;y:number;yaw:number;spawn:{x:number;z:number;y:number}};
  finish:{id:string;label:string;x:number;z:number;y:number;radius:number};
  route:{x:number;z:number;y:number}[];objectives:CampaignObjective[];
  failState:string;rewards:{coins:number;unlockArena:string;unlockChapter:number}}
export interface CampaignChapter{id:number;arena:string;title:string;sub:string;
  goal:{type:string;need:number;label:string};reward:number;mode:string;parTimeSec:number;
  unlocks:{arena?:string;chapter?:number;note?:string};lines:[string,string][];
  level?:CampaignLevel}

export const OPERATORS=operators as Operator[];
export const WORLDS=worlds as unknown as World[];
export const WEAPONS=weapons as Weapon[];
export const ABILITIES=abilities as Ability[];
export const CAMPAIGN=campaign as unknown as CampaignChapter[];
export const STORE=store;
export const WEAPON_LOOKS=store.weaponLooks as WeaponLook[];
export const MENU_TABS=[{id:'play',label:'PLAY'},{id:'campaign',label:'CAMPAIGN'},{id:'operators',label:'OPERATORS'},{id:'store',label:'STORE — FREE'}] as const;
export type MenuTab=typeof MENU_TABS[number]['id'];
export const TUNING={bpm:120,resonanceWindowMs:95,resonanceMultiplier:1.5,resonanceAmpWindowMs:150,resonanceAmpMultiplier:1.75,arenaRadius:46,tickHz:30,saveKeys:{demo:'dreamfall-demo-v2',settings:'dreamfall-settings-v3'}} as const;
export const worldById=(id:string)=>WORLDS.find(w=>w.id===id)??WORLDS[0]!;
export const operatorById=(id:string)=>OPERATORS.find(o=>o.id===id)??OPERATORS[0]!;
export const weaponById=(id:string)=>WEAPONS.find(w=>w.id===id)??WEAPONS[0]!;
export const weaponIndexById=(id:string)=>Math.max(0,WEAPONS.findIndex(w=>w.id===id));
export const weaponLookById=(id:string)=>WEAPON_LOOKS.find(l=>l.id===id);
export const looksForWeapon=(weaponId:string)=>WEAPON_LOOKS.filter(l=>l.weaponId===weaponId);
export const chapterById=(id:number)=>CAMPAIGN.find(c=>c.id===id);

/** Beta campaign level 1: linear A→B corridor through Clockwork Tower,
 *  ~2 min par (4 objectives × 25/30/35/30 s). Route/spawns/checkpoints are
 *  data (campaign.json ch.1 `level`); worlds/buildWorld renders the A/B
 *  gates + objective beacons when called with {campaignLevel:BETA_LEVEL_1}. */
export const BETA_LEVEL_1:CampaignLevel=CAMPAIGN[0]!.level!;

/** Arena unlock logic (concept funnel): a layer's campaign corridor unlocks
 *  that layer's Arena Slayer arena. Ch.1 (Clock corridor) → Clock arena,
 *  Ch.2 → Void, Ch.3 → Burrow. Campaign itself is never gated by arena
 *  unlocks — you play the corridor first, then own the arena.
 *  INTEGRATION (ui/Game): gate the PLAY world-row + Quick Play arena choice
 *  with isArenaUnlocked(id, save.campaign.completed); a fresh save has NO
 *  arena unlocked, so default CTA = Campaign Ch.1. Deep links (?world=)
 *  should bypass for playtests. */
export interface ArenaUnlock{arena:string;byChapter:number;defaultUnlocked:boolean;label:string}
export const ARENA_UNLOCKS:ArenaUnlock[]=WORLDS.map(w=>({
  arena:w.id,byChapter:w.unlock.byChapter,defaultUnlocked:w.unlock.defaultUnlocked,
  label:`Clear Chapter ${w.unlock.byChapter} — ${chapterById(w.unlock.byChapter)?.title??''} to unlock ${w.name}`}));
export const isArenaUnlocked=(arenaId:string,completedChapters:readonly number[])=>{
  const u=ARENA_UNLOCKS.find(a=>a.arena===arenaId);
  return !!u&&(u.defaultUnlocked||completedChapters.includes(u.byChapter));
};
export const unlockedArenas=(completedChapters:readonly number[])=>
  ARENA_UNLOCKS.filter(a=>isArenaUnlocked(a.arena,completedChapters)).map(a=>a.arena);

export interface CampaignProgress{unlocked:number;completed:number[];stars:Record<string,number>}
/** Pure chapter-completion transition for the save layer. Returns the next
 *  progress plus what it newly unlocked (arena/chapter) and the coin reward,
 *  so UI can show "CLOCKWORK TOWER ARENA UNLOCKED" exactly once. Replays
 *  pay no reward and unlock nothing new. Stars: 3 = under par, 2 = under
 *  1.5× par, else 1 (timeSec optional). */
export function completeChapter(progress:CampaignProgress,chapterId:number,timeSec?:number){
  const chapter=chapterById(chapterId);
  const already=progress.completed.includes(chapterId);
  const completed=already?[...progress.completed]:[...progress.completed,chapterId].sort((a,b)=>a-b);
  const unlocked=Math.max(progress.unlocked,chapter?.unlocks.chapter??progress.unlocked);
  const stars={...progress.stars};
  if(chapter&&timeSec!==undefined){
    const earned=timeSec<=chapter.parTimeSec?3:timeSec<=chapter.parTimeSec*1.5?2:1;
    stars[String(chapterId)]=Math.max(stars[String(chapterId)]??0,earned);
  }else if(chapter&&!already)stars[String(chapterId)]=Math.max(stars[String(chapterId)]??0,1);
  const newlyUnlockedArenas=already?[]:unlockedArenas(completed)
    .filter(a=>!unlockedArenas(progress.completed).includes(a));
  return{progress:{unlocked,completed,stars},chapter,
    rewardCoins:already?0:(chapter?.reward??0),newlyUnlockedArenas,
    newlyUnlockedChapter:!already&&unlocked>progress.unlocked?unlocked:undefined};
}
export const nextChapter=(progress:CampaignProgress)=>
  CAMPAIGN.find(c=>!progress.completed.includes(c.id)&&c.id<=progress.unlocked);

/** Phase 1 arena geometry contract. ONE source of truth shared by the sim
 *  (collision) and the client world builder (visuals), so what you see is
 *  what you can stand on. Clockwork Tower is the Phase 1 greybox+visual
 *  arena: central plaza + clock tower, elevated ring bridges, 4 corner
 *  towers, cardinal staircases. Void/Burrow keep their v5 block layouts (collision) under their own
 *  themed landscape dressing (worlds/buildWorld.ts).
 *  Coordinates: x east, z south, top = walkable surface height (metres).
 *  kind 'towerBase' is a solid obstacle (top is its roof, unreachable). */
export type PlatformKind='plaza'|'bridge'|'tower'|'step'|'towerBase';
export interface Platform{x:number;z:number;w:number;d:number;top:number;bottom:number;kind:PlatformKind}
const stairs=(dirX:number,dirZ:number):Platform[]=>{
  // 5 brass steps from the arena floor up to the ring bridge (top 4.8).
  const out:Platform[]=[];
  for(let i=0;i<5;i++){
    const dist=25.9-i*1.55, top=0.8*(i+1);
    out.push(dirX!==0
      ?{x:dirX*dist,z:0,w:1.55,d:4.4,top,bottom:0,kind:'step'}
      :{x:0,z:dirZ*dist,w:4.4,d:1.55,top,bottom:0,kind:'step'});
  }
  return out;
};
export const PHASE1_PLATFORMS:Platform[]=[
  {x:0,z:0,w:18,d:18,top:0.8,bottom:0,kind:'plaza'},
  {x:0,z:10.2,w:6,d:2.4,top:0.4,bottom:0,kind:'step'},
  {x:0,z:-10.2,w:6,d:2.4,top:0.4,bottom:0,kind:'step'},
  {x:10.2,z:0,w:2.4,d:6,top:0.4,bottom:0,kind:'step'},
  {x:-10.2,z:0,w:2.4,d:6,top:0.4,bottom:0,kind:'step'},
  {x:0,z:0,w:6.4,d:6.4,top:14,bottom:0,kind:'towerBase'},
  // elevated ring bridges (top 4.8) — the second combat layer
  {x:0,z:-18,w:39.6,d:3.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:0,z:18,w:39.6,d:3.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:18,z:0,w:3.6,d:39.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:-18,z:0,w:3.6,d:39.6,top:4.8,bottom:3.95,kind:'bridge'},
  // corner towers (top 6.2) with a hop-step from the bridges
  ...([[18,18],[18,-18],[-18,18],[-18,-18]] as const).flatMap(([x,z]):Platform[]=>[
    {x,z,w:9,d:9,top:6.2,bottom:5.35,kind:'tower'},
    {x:x-Math.sign(x)*5.4,z,w:1.8,d:3.6,top:5.5,bottom:4.7,kind:'step'},
  ]),
  ...stairs(0,1),...stairs(0,-1),...stairs(1,0),...stairs(-1,0),
];
/** Platforms that exist in a given world (Phase 1: clock only). */
export const platformsFor=(worldId:string):Platform[]=>worldId==='clock'?PHASE1_PLATFORMS:[];
