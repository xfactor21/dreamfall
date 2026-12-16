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

/** Arena geometry contract (0.9 Phase 1: ALL six worlds). ONE source of
 *  truth shared by the sim (collision) and the client world builder
 *  (visuals), so what you see is what you can stand on. Clock = enterable
 *  Gearheart tower (door-gap walls, bridge walkways, bell-chamber deck
 *  with a lift opening); Void = centre code-lake basin + Matrix-waterfall
 *  floating platforms to the high ledge; Burrow/Wonderland/Weave/Monolith
 *  get designed decks/steps/high ground ahead of their monument phases.
 *  Moving platforms, hazard/water volumes and bot waypoint graphs live in
 *  apps/game/src/worlds/monument.ts (arenaContract) and are test-checked
 *  against these static tops so the two never drift apart.
 *  Coordinates: x east, z south, top = walkable surface height (metres).
 *  kind 'wall'/'towerBase' = solid obstacle (top unreachable);
 *  'deck' = generic elevated slab; 'step' = stair tread. */
export type PlatformKind='plaza'|'bridge'|'tower'|'step'|'towerBase'|'deck'|'wall';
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
/** Stair run climbing toward -z (north): treads from z0 southward-down. */
const stairRun=(x:number,zTop:number,topY:number,steps:number,
    width=3.4,run=1.5,baseY=0):Platform[]=>{
  const out:Platform[]=[];
  for(let i=0;i<steps;i++){
    const top=baseY+(topY-baseY)*(steps-i)/steps;
    out.push({x,z:zTop+run*i+run/2,w:width,d:run,top,
      bottom:Math.max(0,top-0.9),kind:'step'});
  }
  return out;
};
const P=(x:number,z:number,w:number,d:number,top:number,
  kind:PlatformKind='deck',bottom?:number):Platform=>
  ({x,z,w,d,top,bottom:bottom??Math.max(0,top-0.85),kind});

export const CLOCK_PLATFORMS:Platform[]=[
  {x:0,z:0,w:18,d:18,top:0.8,bottom:0,kind:'plaza'},
  {x:0,z:10.2,w:6,d:2.4,top:0.4,bottom:0,kind:'step'},
  {x:0,z:-10.2,w:6,d:2.4,top:0.4,bottom:0,kind:'step'},
  {x:10.2,z:0,w:2.4,d:6,top:0.4,bottom:0,kind:'step'},
  {x:-10.2,z:0,w:2.4,d:6,top:0.4,bottom:0,kind:'step'},
  // Enterable tower: 10x10 walls (top 5.2) with a 3.2m door gap per side
  // into the gear hall. The gear lift (monument.ts) rides the centre.
  ...([-1,1] as const).flatMap((s):Platform[]=>[
    P(s*3.3,5,3.4,1,5.2,'wall',0),P(s*3.3,-5,3.4,1,5.2,'wall',0),
    P(5,s*3.3,1,3.4,5.2,'wall',0),P(-5,s*3.3,1,3.4,5.2,'wall',0),
  ]),
  // elevated ring bridges (top 4.8) — the second combat layer
  {x:0,z:-18,w:39.6,d:3.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:0,z:18,w:39.6,d:3.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:18,z:0,w:3.6,d:39.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:-18,z:0,w:3.6,d:39.6,top:4.8,bottom:3.95,kind:'bridge'},
  // tower-to-bridge walkways (lift mid-stop height) N + S
  P(0,-11.5,3.6,13,4.8,'bridge',3.95),P(0,11.5,3.6,13,4.8,'bridge',3.95),
  // bell-chamber deck (top 8.6, exposed high ground) around the lift shaft
  P(0,-3.4,9,2.6,8.6,'deck',7.9),P(0,3.4,9,2.6,8.6,'deck',7.9),
  P(-3.4,0,2.6,4.2,8.6,'deck',7.9),P(3.4,0,2.6,4.2,8.6,'deck',7.9),
  // corner towers (top 6.2) with a hop-step from the bridges
  ...([[18,18],[18,-18],[-18,18],[-18,-18]] as const).flatMap(([x,z]):Platform[]=>[
    {x,z,w:9,d:9,top:6.2,bottom:5.35,kind:'tower'},
    {x:x-Math.sign(x)*5.4,z,w:1.8,d:3.6,top:5.5,bottom:4.7,kind:'step'},
  ]),
  ...stairs(0,1),...stairs(0,-1),...stairs(1,0),...stairs(-1,0),
];
/** Back-compat name (Phase 1 greybox contract, now the full tower). */
export const PHASE1_PLATFORMS=CLOCK_PLATFORMS;

export const VOID_PLATFORMS:Platform[]=[
  // code-lake basin floor (below arena grade; water surface 0.32)
  P(0,2,19,19,-0.85,'deck',-1.3),
  // waterfall floating platforms (static ones; de-rez shards between
  // them are moving platforms in monument.ts) climbing the north face
  P(-9,-30,3.4,3,1.3),P(-1,-33.5,3.4,3,3.7),P(6,-36,3.4,3,6.1),
  P(-1,-38,3.4,3,8.5),
  // exposed high ledge under the spire + summit step
  P(0,-40,15,6,11,'deck',10.1),P(0,-38.8,4,1.8,9.7,'step',8.9),
  // side decks over the rivers (rotation-lane high spots)
  P(20,14,7,6,3.2),P(-20,14,7,6,3.2),
  ...stairRun(20,17,3.2,4,3.4,1.5),...stairRun(-20,17,3.2,4,3.4,1.5),
];
export const BURROW_PLATFORMS:Platform[]=[
  P(24,26,12,12,-0.6,'deck',-1.05),          // pond basin
  P(0,-30,11,9,7.4,'deck',6.6),               // Mother cap high ground
  P(7,-24,6,6,5.4,'deck',4.7),                // cap-ring decks (spore lifts)
  P(-7,-24,6,6,5.4,'deck',4.7),
  // canopy branch ring: cap-ring decks linked around the hollow trunk
  P(12,-18,7,4.4,5.4,'bridge',4.7),P(-12,-18,7,4.4,5.4,'bridge',4.7),
  P(0,-15.5,9,4,5.4,'bridge',4.7),
  P(18,8,7,6,3),P(-18,8,7,6,3),               // root decks
  ...stairRun(18,11,3,4),...stairRun(-18,11,3,4),
  ...stairRun(12,-13.5,5.4,6),...stairRun(-12,-13.5,5.4,6),
];
export const WONDERLAND_PLATFORMS:Platform[]=[
  // tea-moat ring basin around the castle (four strips, hall stays dry)
  P(0,10.5,26,3,-0.55,'deck',-1),P(0,-10.5,26,3,-0.55,'deck',-1),
  P(-11.5,0,3,18,-0.55,'deck',-1),P(11.5,0,3,18,-0.55,'deck',-1),
  // reachable ramparts + turret tops (castle walls are 6m in buildWorld)
  P(0,-8,19,2.2,6.4,'deck',5.7),P(0,8,19,2.2,6.4,'deck',5.7),
  P(-9,0,2.2,17,6.4,'deck',5.7),P(9,0,2.2,17,6.4,'deck',5.7),
  // turret balconies (jump from rampart) — exposed castle high ground
  P(9,-8,5,5,7.6,'deck',7),P(-9,-8,5,5,7.6,'deck',7),
  P(9,8,5,5,7.6,'deck',7),P(-9,8,5,5,7.6,'deck',7),
  ...stairRun(0,1.5,6.4,8,3,1.5),              // hall stair to rampart
];
export const WEAVE_PLATFORMS:Platform[]=[
  P(-7,-24,6,6,6.4),P(7,-24,6,6,6.4),         // spool-tower decks
  P(0,-24,8,5,8.8,'deck',8),                  // warp-curtain top
  P(-14,-10,6,6,4.6),P(14,-10,6,6,4.6),       // shuttle docks
  // thread bridges: docks up to the spool decks (the Loom's verb)
  P(11,-17,6,9,5.4,'bridge',4.7),P(-11,-17,6,9,5.4,'bridge',4.7),
  ...stairRun(-14,-7,4.6,6),...stairRun(14,-7,4.6,6),
  ...stairRun(-7,-21,6.4,8),...stairRun(7,-21,6.4,8),
];
export const MONOLITH_PLATFORMS:Platform[]=[
  P(9,-20,7,7,6.8),P(-9,-20,7,7,6.8),         // broken-ring platforms
  P(0,-30,10,6,10.4,'deck',9.6),               // summit perch
  // shard spiral up the Door's face (east side; west is the updraft)
  P(15,-11,4.4,4.4,3.4),P(14,-19,4.4,4.4,5.1),
  P(-15,-11,4.4,4.4,3.4),
  ...stairRun(0,-27,10.4,5,3.4,1.5,6.8),
  ...stairRun(-9,-16.5,6.8,8),
  ...stairRun(15,-8.5,3.4,4),
];
export const ARENA_PLATFORMS:Record<string,Platform[]>={
  clock:CLOCK_PLATFORMS,void:VOID_PLATFORMS,burrow:BURROW_PLATFORMS,
  wonderland:WONDERLAND_PLATFORMS,weave:WEAVE_PLATFORMS,
  monolith:MONOLITH_PLATFORMS,
};
/** Platforms that exist in a given world (0.9: every arena). */
export const platformsFor=(worldId:string):Platform[]=>
  ARENA_PLATFORMS[worldId]??[];
