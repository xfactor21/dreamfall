import * as THREE from 'three';
import {createGltfLoader} from '../assets/gltfLoader';
import type {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as cloneSkinned} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {HatterBrain,type HatterClip,type HatterEvent} from './hatter';
import {TricksterBrain,TRICKSTER,type TricksterEvent} from './trickster';
import {RedQueenBrain,type QueenEvent} from './redQueen';
import {resolveCircle,moveCircle,circleBlocked,segmentBlocked,
  type SolidBox} from '../worlds/physics';
import {proceduralEnemy,enemyVisualSpec,
  type EnemyMotion,type EnemyVisualSpec} from '../assets/fallback';
import {ASSET_MANIFEST} from '../assets/manifest';
import {collectEnemyParts,animateEnemyParts,resetEnemyParts,
  disposeEnemySkin,type EnemyAnimPart} from '../characters/enemyRig';
import type {WorldXNavigationGrid} from '../worlds/linear/worldxRuntime';

/** Bot FSM enemies (upgraded from target dummies; class/exports kept for
 *  Game.ts compatibility). States: patrol → engage → strafe → cover →
 *  engage …, with retreat at low HP. Ground-plane movement only: a bot's
 *  y is always its spawn.y (visual hover/bob is a subgroup offset, so
 *  physics/tests see the ground plane), XZ is leashed around the
 *  spawn so bots stay on their platform/arena patch.
 *  Movement collision (0.15): every motion type (ground/hover/fly)
 *  moves via physics.moveCircle — substepped swept resolution against
 *  the shared solids at feet+hover height, so flyers cross low cover
 *  but never walls/gates, and lag frames cannot tunnel thin solids.
 *  A probe-ahead steer turns bots along walls toward their goal
 *  instead of face-planting them; patrol/cover waypoints and boss
 *  teleports are validated against solids before use. When a WORLD.X
 *  navigation bake is loaded, engage movement follows its step-safe directed
 *  grid edges around obstacles; legacy maps retain wall-steering fallback. */
export interface DummyShot{from:THREE.Vector3;to:THREE.Vector3;damage:number;
  /** Who the shot was aimed at: 'player' (local), 'decoy', or a co-op
   *  guest player id (host relays the damage). Decoy damage is 0. */
  target?:string}
/** Spawn spec; health/operatorId optional so campaign encounter data
 *  (content CampaignSpawn) drops straight in: new Dummies(obj.spawns,{respawn:false}) */
export interface DummySpawn{x:number;z:number;y:number;patrol:number;
  health?:number;operatorId?:string;
  /** Enemy GLB/fallback archetype id (assets/models/enemies/<id>.glb).
   *  Beta 6: enemies wear their OWN body plan, never an operator shell.
   *  Legacy/practice spawns without one are mapped from operatorId. */
  enemyId?:string;
  /** Override the archetype motion (ground|hover|fly). */
  motion?:EnemyMotion;
  /** Override visual hover height (metres above ground position). */
  hoverHeight?:number;
  /** Per-spawn boss flag (overrides opts.boss for this spawn). */
  boss?:boolean;
  /** Visual/hitbox scale; defaults 1.9 for a boss, else 1. */
  scale?:number;
  /** Per-spawn enemy-archetype tuning (worlds/linear/enemies.ts): multipliers
   *  on the difficulty table so a rusher/sniper/brute actually fight
   *  differently, not just wear a different skin. All default 1. */
  speedMul?:number; fireIntervalMul?:number; damageMul?:number;
  aggroMul?:number;
  /** Preferred combat range in metres (default 14, boss 11). Rushers ~5,
   *  snipers ~26. */
  preferredRange?:number;
  /** Floating comparison label above the health bar (model A/B spawns:
   *  Cheshire STOCK vs HQ, Neon Royal Teapot). Absent = no label. */
  label?:string}
export type BotDifficulty='rookie'|'standard'|'nightmare';
export type BotState='patrol'|'engage'|'strafe'|'cover'|'retreat'|'dead';
export interface DummiesOptions{
  respawn?:boolean;
  difficulty?:BotDifficulty;
  /** Every spawn is a boss (intended for a single-boss wave). Per-spawn
   *  DummySpawn.boss overrides this either way. */
  boss?:boolean;
  /** Time-Dilate multiplier for living bots (1 = normal, 0.35 = dilated).
   *  Clamped 0.05–1.5. Dead/respawn timers run unscaled. */
  slowFactor?:number;
  /** Mega Upgrade A4: shared world solids — bots resolve against walls/
   *  props/terrain exactly like the player (no through-wall movement). */
  solids?:()=>SolidBox[];
  /** Ground height fn (terrain + decks/stairs); bots ride it. */
  ground?:(x:number,z:number,feetY:number)=>number;
  /** Line-of-sight: blocked shots are never fired. */
  losBlocked?:(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number})=>boolean;
  /** Optional WORLD.X v3 walkability bake for A* steering around sealed geometry. */
  navigation?:WorldXNavigationGrid;
}
type NavigationFlowField={nextHop:Int32Array;distance:Float64Array};
const navigationFlowCache=new WeakMap<WorldXNavigationGrid,Map<number,NavigationFlowField>>();
const NAV_DIRECTIONS=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]] as const;
function directNavigationSegment(grid:WorldXNavigationGrid,from:number,to:number):boolean{
 const {columns,rows}=grid,startCol=from%columns,startRow=Math.floor(from/columns),endCol=to%columns,endRow=Math.floor(to/columns);
 const deltaCol=endCol-startCol,deltaRow=endRow-startRow,steps=Math.max(1,Math.ceil(Math.max(Math.abs(deltaCol),Math.abs(deltaRow))*4));
 let previous=from,previousCol=startCol,previousRow=startRow;
 for(let sample=1;sample<=steps;sample++){
  const col=Math.round(startCol+deltaCol*sample/steps),row=Math.round(startRow+deltaRow*sample/steps);
  if(col===previousCol&&row===previousRow)continue;
  const dx=Math.sign(col-previousCol),dz=Math.sign(row-previousRow),direction=NAV_DIRECTIONS.findIndex(([x,z])=>x===dx&&z===dz);
  if(direction<0||col<0||row<0||col>=columns||row>=rows)return false;
  const next=row*columns+col;
  if(grid.walkableMask[next]!==1||!((grid.edgeMask[previous]??0)&(1<<direction)))return false;
  if(dx!==0&&dz!==0){
   const sideX=previousRow*columns+(previousCol+dx),sideZ=(previousRow+dz)*columns+previousCol;
   if(grid.walkableMask[sideX]!==1||grid.walkableMask[sideZ]!==1)return false;
  }
  previous=next;previousCol=col;previousRow=row;
 }
 return true;
}
function buildNavigationFlowField(grid:WorldXNavigationGrid,goal:number):NavigationFlowField{
 const count=grid.columns*grid.rows,distance=new Float64Array(count).fill(Infinity),nextHop=new Int32Array(count).fill(-1);
 const heap:Array<{index:number;cost:number}>=[];
 const push=(entry:{index:number;cost:number})=>{heap.push(entry);let child=heap.length-1;while(child>0){const parent=(child-1)>>1;if(heap[parent]!.cost<=entry.cost)break;heap[child]=heap[parent]!;child=parent}heap[child]=entry};
 const pop=()=>{const first=heap[0]!,last=heap.pop()!;if(heap.length){let parent=0;while(true){let child=parent*2+1;if(child>=heap.length)break;if(child+1<heap.length&&heap[child+1]!.cost<heap[child]!.cost)child++;if(heap[child]!.cost>=last.cost)break;heap[parent]=heap[child]!;parent=child}heap[parent]=last}return first};
 distance[goal]=0;push({index:goal,cost:0});
 while(heap.length){const current=pop();if(current.cost!==distance[current.index])continue;const row=Math.floor(current.index/grid.columns),col=current.index%grid.columns;
  for(let directionIndex=0;directionIndex<NAV_DIRECTIONS.length;directionIndex++){
   const [dx,dz]=NAV_DIRECTIONS[directionIndex]!,fromCol=col-dx,fromRow=row-dz;
   if(fromCol<0||fromRow<0||fromCol>=grid.columns||fromRow>=grid.rows)continue;
   const from=fromRow*grid.columns+fromCol;
   if(grid.walkableMask[from]!==1||!((grid.edgeMask[from]??0)&(1<<directionIndex)))continue;
   if(dx!==0&&dz!==0){
    const sideX=fromRow*grid.columns+(fromCol+dx),sideZ=(fromRow+dz)*grid.columns+fromCol;
    if(grid.walkableMask[sideX]!==1||grid.walkableMask[sideZ]!==1)continue;
   }
   const step=grid.cellSize*(dx!==0&&dz!==0?Math.SQRT2:1),candidate=current.cost+step;
   if(candidate>=distance[from]!)continue;
   distance[from]=candidate;nextHop[from]=current.index;push({index:from,cost:candidate});
  }
 }
 return {nextHop,distance};
}
function navigationFlowField(grid:WorldXNavigationGrid,goal:number):NavigationFlowField{
 let cache=navigationFlowCache.get(grid);if(!cache){cache=new Map();navigationFlowCache.set(grid,cache)}
 const existing=cache.get(goal);if(existing){cache.delete(goal);cache.set(goal,existing);return existing}
 const field=buildNavigationFlowField(grid,goal);cache.set(goal,field);
 while(cache.size>8)cache.delete(cache.keys().next().value as number);
 return field;
}
/** Shared reverse-Dijkstra flow field: all bots chasing the same player cell
 * reuse one directed shortest-path solution instead of running a BFS per bot.
 * The baked edge mask preserves step limits and diagonal corner constraints. */
export function findNavigationWaypoint(grid:WorldXNavigationGrid,from:{x:number;z:number},target:{x:number;z:number}):{x:number;z:number}|null{
 const {columns,rows,cellSize,origin,walkableMask,edgeMask}=grid;
 if(columns<2||rows<2||walkableMask.length!==columns*rows||edgeMask.length!==columns*rows||!Number.isFinite(cellSize)||cellSize<=0)return null;
 const cell=(point:{x:number;z:number})=>({col:Math.round((point.x-origin.x)/cellSize),row:Math.round((point.z-origin.z)/cellSize)});
 const nearest=(point:{x:number;z:number})=>{const base=cell(point);let best=-1,bestDistance=Infinity;for(let radius=0;radius<=5;radius++)for(let row=base.row-radius;row<=base.row+radius;row++)for(let col=base.col-radius;col<=base.col+radius;col++){if(col<0||row<0||col>=columns||row>=rows)continue;const index=row*columns+col;if(walkableMask[index]!==1)continue;const distance=(col-base.col)**2+(row-base.row)**2;if(distance<bestDistance){best=index;bestDistance=distance}}return best};
 const start=nearest(from),goal=nearest(target);if(start<0||goal<0||start===goal)return null;
 const field=navigationFlowField(grid,goal),first=field.nextHop[start]!;
 if(first<0||!Number.isFinite(field.distance[start]!))return null;
 let cursor=start,best=first;
 for(let step=0;step<12;step++){
  const candidate=field.nextHop[cursor]!;
  if(candidate<0||!directNavigationSegment(grid,start,candidate))break;
  best=candidate;cursor=candidate;
 }
 return {x:origin.x+(best%columns)*cellSize,z:origin.z+Math.floor(best/columns)*cellSize};
}
export interface BotTuning{speed:number;fireIntervalMs:number;damage:number;
  /** Aim spread multiplier (lower = tighter). */ spread:number;
  reactionMs:number;telegraphMs:number;aggroRange:number}
export const BOT_DIFFICULTY:Record<BotDifficulty,BotTuning>={
  rookie:   {speed:2.2,fireIntervalMs:3400,damage:4, spread:1.5, reactionMs:900,telegraphMs:520,aggroRange:26},
  standard: {speed:3.2,fireIntervalMs:2400,damage:7, spread:1.0, reactionMs:550,telegraphMs:420,aggroRange:32},
  nightmare:{speed:4.4,fireIntervalMs:1500,damage:11,spread:0.62,reactionMs:280,telegraphMs:280,aggroRange:40},
};
export const BOSS_SCALE=1.9;
export const BOSS_HEALTH=720; // when boss && no explicit spawn.health
export const BOSS_NOVA_CHARGE_MS=9000;

export interface BotStateInput{
  state:BotState;
  healthFrac:number;       // 0..1
  distToTarget:number;     // metres, XZ
  stateMs:number;          // ms spent in current state
  alerted?:boolean;        // recently damaged / decoy present
  aggroRange?:number;     // default 32
  boss?:boolean;           // bosses never retreat
}
/** Pure FSM transition — unit-tested in bots.test.ts. Hysteresis: aggro at
 *  aggroRange, de-aggro at aggroRange+8; retreat entered ≤25% HP, left on
 *  timer/distance so a bot with no healing can't retreat forever. */
export function nextBotState(i:BotStateInput):BotState{
  if(i.healthFrac<=0)return 'dead';
  const aggro=i.aggroRange??32, leash=aggro+8;
  const low=i.healthFrac<=0.25&&!i.boss;
  switch(i.state){
    case 'dead': return 'patrol'; // respawned (health restored by caller)
    case 'patrol':
      return (i.distToTarget<=aggro||i.alerted)?'engage':'patrol';
    case 'engage':
      if(low)return 'retreat';
      if(i.distToTarget>leash&&!i.alerted)return 'patrol';
      if(i.distToTarget<7||i.stateMs>=1500)return 'strafe';
      return 'engage';
    case 'strafe':
      if(low)return 'retreat';
      if(i.distToTarget>leash&&!i.alerted)return 'patrol';
      if(i.stateMs>=1900)return 'cover';
      return 'strafe';
    case 'cover':
      if(low&&i.stateMs>=600)return 'retreat';
      if(i.distToTarget>leash&&!i.alerted)return 'patrol';
      if(i.stateMs>=1300)return 'engage';
      return 'cover';
    case 'retreat':
      if(i.stateMs>=2600||i.distToTarget>aggro)return 'cover';
      return 'retreat';
  }
}

interface Dummy{
  group:THREE.Group; visual:THREE.Group; enemyId:string;
  shadow:THREE.Mesh; prevX:number; prevZ:number; gaitPhase:number;
  spec:EnemyVisualSpec; anim:EnemyAnimPart[]; glb:boolean; baseY:number;
  hitMs:number; fireMs:number;
  hit:THREE.Mesh; bar:THREE.Mesh; barBg:THREE.Mesh;
  spawn:DummySpawn; boss:boolean; scale:number;
  health:number; maxHealth:number; phase:number; flashMs:number;
  dead:boolean; deadMs:number; shootMs:number; telegraph:THREE.Mesh;
  state:BotState; stateMs:number; alertedMs:number;
  waypoint:THREE.Vector3; waypointSeq:number; strafeDir:1|-1;
  navWaypoint:THREE.Vector3|null;navBlocked:boolean;navRefreshMs:number;navTargetX:number;navTargetZ:number;
  crouch:number; novaMs:number;
  /** 0.24.15 bell-stun / seam-exposed: ms of stagger left (no move/fire, exposed damage). */
  stunMs:number;
  mul:{speed:number;fire:number;damage:number;aggro:number};
  wantRange:number;
  mats:{m:THREE.MeshStandardMaterial;e:THREE.Color;i:number}[];
  /** Mad Hatter v3 authored rig (only enemyId mad-hatter-brute). */
  /** Red Queen 3-round boss brain (boss + queen asset only). */
  queen?:{brain:RedQueenBrain};
  /** Phantom Trickster elite brain + fading decoy ghosts. */
  trickster?:{brain:TricksterBrain;
    decoys:{group:THREE.Group;ms:number;shotDone:boolean}[]};
  /** Authored Wonderland rig playback (card/cheshire/queen/alice GLBs). */
  rig?:RigPlayback;
  /** Co-op guest replication target (host snapshot). */
  remote?:{x:number;y:number;z:number;yaw:number};
  hatter?:{brain:HatterBrain;mixer?:THREE.AnimationMixer;
    actions:Map<string,THREE.AnimationAction>;current:string;
    hatMeshes:THREE.Object3D[];hareMeshes:THREE.Object3D[];
    proj?:{mesh:THREE.Group;from:THREE.Vector3;to:THREE.Vector3;
      t:number;leg:'out'|'back';hitDone:boolean}};
}
const MAX_HEALTH=120;
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
/** Deterministic pseudo-random in [0,1) from an integer seed. */
const seeded=(n:number)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const angleLerp=(a:number,b:number,k:number)=>{
  let d=(b-a)%(Math.PI*2);
  if(d>Math.PI)d-=Math.PI*2; if(d<-Math.PI)d+=Math.PI*2;
  return a+d*clamp(k,0,1);
};
/** Legacy/practice spawns only carry an operatorId (their old shell);
 *  map each shell to a themed enemy body plan so no mode spawns a
 *  stock operator as an enemy. BR bots are separate (player avatars). */
const OPERATOR_TO_ENEMY:Record<string,string>={
  rookie:'tick-drone',clock:'cog-sentry',mono:'pendulum-brute',
  void:'echo-wraith',singer:'void-eye',nightmare:'code-stalker',
  burrow:'firefly-wisp',host:'mad-hatter-brute',royal:'card-knight-sentry',
  ego:'dreamworld-wraith',keytar:'cheshire-drone',surfer:'firefly-wisp'};
const ENEMY_CYCLE=['tick-drone','cog-sentry','echo-wraith','firefly-wisp',
  'spore-husk','void-eye','card-knight-sentry','cheshire-drone'];
export const resolveEnemyId=(spawn:DummySpawn,index:number,boss:boolean):string=>{
  const id=spawn.enemyId??(boss?'pendulum-brute'
    :spawn.operatorId?OPERATOR_TO_ENEMY[spawn.operatorId]??'cog-sentry'
    :ENEMY_CYCLE[index%ENEMY_CYCLE.length]!);
  // Ch.4 boss placement still names the old queen-of-hearts-eye asset
  // (worlds/linear/enemies.ts); the authored Red Queen rig replaces it
  // for bosses only — non-boss eye spawns keep their own body plan.
  return boss&&id==='queen-of-hearts-eye'?'red-queen':id;
};

/** Generic authored-rig playback for the Wonderland GLBs (like the
 *  Hatter's, but role-based): clips are mapped to idle/move/attack/
 *  hurt/death by explicit preference per enemy, falling back to fuzzy
 *  name matching so a re-export with renamed clips still animates.
 *  One-shot clips (attack/hurt/death/queen brain clips) latch for
 *  their duration — locomotion never interrupts them. */
export type RigClipRole='idle'|'move'|'attack'|'hurt'|'death';
export interface RigPlayback{
  mixer:THREE.AnimationMixer;
  actions:Map<string,THREE.AnimationAction>;
  roles:Record<RigClipRole,string[]>;
  current:string;
  /** Seconds the current one-shot still owns the rig. */
  holdSec:number;
  attackSeq:number;
  hurtCdSec:number;
}
export const WONDERLAND_RIG_IDS=new Set(
  ['card-knight-sentry','cheshire-drone','cheshire-hq','neon-royal-teapot',
   'phantom-trickster','red-queen','alice-mirror']);
const RIG_CLIP_PREFS:Record<string,Partial<Record<RigClipRole,string[]>>>={
  // 0.15.2 Chris models: Crimson Heart Knight + Phantom Trickster
  // clips are Idle/Walk/Attack(/_Scepter/_Cloak)/Hit/Death.
  'card-knight-sentry':{idle:['Idle','march'],move:['Walk','march'],
    attack:['Attack','spear_thrust','paint_splash'],
    hurt:['Hit','card_wall'],death:['Death','fold_death']},
  'phantom-trickster':{idle:['Idle'],move:['Walk'],
    attack:['Attack','Attack_Scepter','Attack_Cloak'],
    hurt:['Hit'],death:['Death']},
  // cheshire-drone asset IS Chris's HQ Cheshire (byte copy) — same
  // clip contract, no other Cheshire exists anywhere.
  'cheshire-drone':{idle:['Idle','float_idle'],move:['Walk','float_idle'],
    attack:['Attack','grin_bite'],hurt:['Hit'],death:['Death','teleport_vanish']},
  // HQ Cheshire: same clip contract as stock (fuzzy fallback covers
  // renamed re-exports); identical stats, mesh-only A/B.
  // Authored clips (Dec 16 exports): Idle/Walk/Attack/Hit/Death.
  'cheshire-hq':{idle:['Idle','float_idle'],move:['Walk','float_idle'],
    attack:['Attack','grin_bite'],hurt:['Hit'],death:['Death','teleport_vanish']},
  // Dec 24 asset pack 0.1.3: idle loop + charge telegraph clips.
  'neon-royal-teapot':{idle:['idle','Idle'],move:['idle','Walk'],
    attack:['charge','Attack'],hurt:['Hit'],death:['Death']},
  // 0.24.19 new Red Queen (Chris kit v0.01 + Heartrend merged under
  // WeaponSocket_L): 8 clips (idle_regal/idle_enraged/glide/
  // heartrend_arc/royal_decree_volley/thorn_snare_slam/stagger/
  // death_kneel). 0.18 kit + brain names stay as fallbacks.
  'red-queen':{idle:['idle_regal','Idle','idle_sway','idle_enraged'],
    move:['glide','Glide','Walk'],
    attack:['heartrend_arc','royal_decree_volley','thorn_snare_slam',
      'idle_enraged','Slam','HeartVolley','Summon','CageTap','ThornCast',
      'RoseNova','Combo','Dash','Guillotine','MirrorSummon','CageYank',
      'knife_chop','staff_volley','summon_off_with_heads','cage_tap'],
    hurt:['stagger','Hit','hurt'],
    death:['death_kneel','Death','death_collapse']},
  // 0.18 dark mirror Alice: same 12 clips as Alice B.
  'alice-mirror':{idle:['Idle','Caged_Idle','cage_idle_somber'],
    move:['Run','walk_somber'],
    attack:['MirrorStep_Attack','ShardFan_Ranged','KeyTurn_Melee',
      'SplitHeart_Power','mirror_raise','eye_flare','reach_bars'],
    hurt:['Hurt','hurt'],death:['Hurt','rescue_drop']},
};
const RIG_ROLE_PATTERNS:Record<RigClipRole,RegExp>={
  death:/death|fold|collapse|die|vanish/i,
  hurt:/hurt|stagger|flinch/i,
  attack:/attack|thrust|splash|bite|whip|chop|volley|summon|cast|nova|dash|combo|yank|tap|raise|flare|wall|flip|taunt/i,
  move:/march|walk|glide|skip|hop|float|move|run/i,
  idle:/idle|sway|float|march|somber/i,
};
/** Map a GLB's clip names to playback roles (pure; unit-testable). */
export function mapRigClips(enemyId:string,clipNames:string[]):
    Record<RigClipRole,string[]>{
  const prefs=RIG_CLIP_PREFS[enemyId]??{};
  const roles={} as Record<RigClipRole,string[]>;
  for(const role of['idle','move','attack','hurt','death']as RigClipRole[]){
    const preferred=(prefs[role]??[]).filter(n=>clipNames.includes(n));
    roles[role]=preferred.length?preferred
      :clipNames.filter(n=>RIG_ROLE_PATTERNS[role].test(n));
  }
  // Never leave locomotion empty: any clip beats a frozen rest pose
  // (authored FX props are scale-keyed inside clips, visible at rest).
  if(!roles.idle.length&&clipNames.length)roles.idle=[clipNames[0]!];
  if(!roles.move.length)roles.move=roles.idle;
  return roles;
}
/** Queen brain clips not yet authored in the GLB -> closest authored
 *  clip(s), in preference order. Authored names pass through. */
export const QUEEN_CLIP_FALLBACK:Record<string,string[]>={
  // Brain clip -> 0.24.19 kit clip first, 0.18 kit + legacy names after.
  idle_sway:['idle_regal','Idle'],glide:['glide','Glide','Walk'],
  knife_chop:['heartrend_arc','Slam'],
  staff_volley:['royal_decree_volley','HeartVolley'],
  summon_off_with_heads:['idle_enraged','Summon'],
  cage_tap:['thorn_snare_slam','CageTap'],
  hurt:['stagger','Hit'],death_collapse:['death_kneel','Death'],
  round_transition_laugh:['idle_enraged','TransitionLaugh',
    'summon_off_with_heads','Idle'],
  stagger_heart_exposed:['stagger','Stagger','SlamStuck','Hit','hurt'],
  thorn_cast:['thorn_snare_slam','ThornCast','cage_tap','staff_volley'],
  rose_nova:['royal_decree_volley','RoseNova','summon_off_with_heads',
    'staff_volley'],
  shuffle_teleport:['glide','Shuffle','Glide'],
  paint_channel:['idle_enraged','PaintChannel','summon_off_with_heads',
    'Idle'],
  knife_combo:['heartrend_arc','Combo','Slam','knife_chop'],
  execution_dash:['glide','heartrend_arc','Dash','Slam','knife_chop'],
  guillotine_cast:['heartrend_arc','Guillotine','HeartVolley',
    'staff_volley'],
  mirror_summon:['idle_enraged','MirrorSummon','Summon',
    'summon_off_with_heads'],
  cage_yank:['thorn_snare_slam','CageYank','CageTap','cage_tap'],
};
export function resolveQueenClip(clip:string,available:string[]):string|null{
  if(available.includes(clip))return clip;
  for(const alt of QUEEN_CLIP_FALLBACK[clip]??[])
    if(available.includes(alt))return alt;
  return available.includes('idle_regal')?'idle_regal'
    :available.includes('Idle')?'Idle'
    :available.includes('idle_sway')?'idle_sway':available[0]??null;
}

/** Shared GLB masters per enemy id (canonical + Wonderland extras — the
 *  extras live outside the canonical manifest table, so resolve the path
 *  from both). Every dummy clones; failure keeps the procedural mesh. */
const enemyGlbCache=new Map<string,Promise<{root:THREE.Group;animations:THREE.AnimationClip[]}>>();
function loadEnemyGlb(enemyId:string):Promise<{root:THREE.Group;animations:THREE.AnimationClip[]}>{
  let pending=enemyGlbCache.get(enemyId);
  if(!pending){
    const entry=(ASSET_MANIFEST.enemies as Record<string,{path:string}>)[enemyId]
      ??(ASSET_MANIFEST.extras.wonderlandEnemies as
        Record<string,{path:string}>)[enemyId];
    const base=(import.meta as {env?:{BASE_URL?:string}}).env?.BASE_URL??'/';
    pending=(async()=>{
      if(!entry||typeof document==='undefined')
        throw new Error(`no GLB for enemy ${enemyId}`);
      const gltf=await createGltfLoader().loadAsync(
        `${base.endsWith('/')?base:`${base}/`}models/${entry.path}`);
      const root=new THREE.Group(); root.add(gltf.scene);
      // Teapot pack origin sits 0.42m above its feet (legs below 0).
      if(enemyId==='neon-royal-teapot')gltf.scene.position.y=0.42;
      root.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true});
      return {root,animations:gltf.animations};
    })();
    enemyGlbCache.set(enemyId,pending);
    pending.catch(()=>{if(enemyGlbCache.get(enemyId)===pending)
      enemyGlbCache.delete(enemyId)});
  }
  return pending;
}
export class Dummies{
  group=new THREE.Group();
  hitMeshes:THREE.Object3D[]=[];
  private list:Dummy[]=[];
  kills=0;
  private respawn:boolean;
  private difficulty:BotDifficulty;
  private slowFactor:number;
  private decoy:THREE.Vector3|null=null;
  private defaultBoss=false;
  private solidsFn?:()=>SolidBox[];
  private groundFn?:(x:number,z:number,feetY:number)=>number;
  private losFn?:DummiesOptions['losBlocked'];
  private navigation?:WorldXNavigationGrid;
  private disposed=false;
  /** Campaign co-op guest: enemies are host-replicated puppets —
   *  update() only interpolates/animates, never AI/fire. */
  remoteMode=false;
  constructor(spawns:DummySpawn[],opts:DummiesOptions={}){
    this.respawn=opts.respawn??true;
    this.difficulty=opts.difficulty??'standard';
    this.slowFactor=clamp(opts.slowFactor??1,0.05,1.5);
    this.defaultBoss=opts.boss??false;
    this.solidsFn=opts.solids;this.groundFn=opts.ground;this.losFn=opts.losBlocked;this.navigation=opts.navigation;
    this.addSpawns(spawns);
  }
  /** Append spawns live (linear-campaign reinforcements/ambush triggers)
   *  without resetting kills or existing bots. */
  addSpawns(spawns:DummySpawn[]){
    const base=this.list.length;
    spawns.forEach((spawn,j)=>{
      const i=base+j;
      const boss=spawn.boss??this.defaultBoss;
      const scale=spawn.scale??(boss?BOSS_SCALE:1);
      const enemyId=resolveEnemyId(spawn,i,boss);
      const spec={...enemyVisualSpec(enemyId),
        ...(spawn.motion?{motion:spawn.motion}:{}),
        ...(spawn.hoverHeight!==undefined?{hover:spawn.hoverHeight}:{})};
      const group=new THREE.Group();
      group.name=`enemy:${enemyId}`;
      const visual=new THREE.Group();
      visual.name='visual';
      visual.add(proceduralEnemy(enemyId));
      group.add(visual);
      const startY=this.groundFn?this.groundFn(spawn.x,spawn.z,spawn.y):spawn.y;
      group.position.set(spawn.x,startY,spawn.z);
      // Spawn depenetration: authored/summoned spawns that land inside
      // cover/props start clear of the solid, never embedded in it.
      if(this.solidsFn)resolveCircle(group.position,0.45*scale,
        startY+spec.hover,this.solidsFn());
      group.scale.setScalar(scale);
      const hit=new THREE.Mesh(
        new THREE.CapsuleGeometry(spec.hitRadius,spec.hitLength,4,12),
        new THREE.MeshBasicMaterial({visible:false}));
      hit.position.y=spec.hitY; group.add(hit);
      const barBg=new THREE.Mesh(new THREE.PlaneGeometry(0.95,0.11),
        new THREE.MeshBasicMaterial({color:'#0d0524',transparent:true,opacity:0.75,depthTest:false}));
      barBg.position.y=spec.barY; barBg.renderOrder=9; group.add(barBg);
      const bar=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.07),
        new THREE.MeshBasicMaterial({color:boss?'#ff2d95':'#78ffaa',depthTest:false}));
      bar.position.set(0,spec.barY,0.01); bar.renderOrder=10; group.add(bar);
      const telegraph=new THREE.Mesh(new THREE.SphereGeometry(0.09,10,10),
        new THREE.MeshBasicMaterial({color:'#ff2d95'}));
      telegraph.position.set(...spec.muzzle); telegraph.visible=false;
      group.add(telegraph);
      if(spawn.label&&typeof document!=='undefined'){ // model-comparison tag (Cheshire A/B, teapot)
        const cv=document.createElement('canvas');cv.width=384;cv.height=64;
        const c=cv.getContext('2d')!;
        c.font='900 34px system-ui,sans-serif';c.textAlign='center';
        c.shadowColor='#000';c.shadowBlur=8;
        c.fillStyle=enemyId==='cheshire-hq'?'#22d3ee':'#ffd7ee';
        c.fillText(spawn.label,192,42);
        const tex=new THREE.CanvasTexture(cv);
        tex.colorSpace=THREE.SRGBColorSpace;
        const tag=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,
          transparent:true,depthWrite:false}));
        // Counter-scale: group scale (teapot tiers 1.9-3+) multiplied
        // this into a giant overhead logo (Chris Dec 24). Debug tags
        // only — production placements carry no label.
        tag.scale.set(2.6/scale,0.43/scale,1);tag.position.y=spec.barY+0.42;
        tag.name='comparison-label';group.add(tag);
      }
      // contact shadow blob (grounding on every tier, §4.1) + boss ring
      const shadow=new THREE.Mesh(new THREE.CircleGeometry(
        boss?0.95:0.62,20),
        new THREE.MeshBasicMaterial({color:boss?'#ff2d95':'#000000',
          transparent:true,opacity:boss?0.4:0.34,depthWrite:false}));
      shadow.rotation.x=-Math.PI/2;shadow.position.y=0.04;
      shadow.renderOrder=1;group.add(shadow);
      const hp=spawn.health??(boss?BOSS_HEALTH:MAX_HEALTH);
      const dummy:Dummy={group,visual,enemyId,shadow,
        prevX:group.position.x,prevZ:group.position.z,gaitPhase:i*1.7,
        spec,anim:collectEnemyParts(visual),hitMs:0,fireMs:0,
        glb:false,baseY:startY,hit,bar,barBg,spawn,boss,scale,health:hp,
        maxHealth:hp,phase:i*1.7,flashMs:0,dead:false,deadMs:0,
        shootMs:BOT_DIFFICULTY[this.difficulty].reactionMs+i*700,telegraph,mats:[],
        state:'patrol',stateMs:0,alertedMs:0,
        waypoint:new THREE.Vector3(spawn.x,spawn.y,spawn.z),waypointSeq:i*13+1,navWaypoint:null,navBlocked:false,navRefreshMs:0,navTargetX:NaN,navTargetZ:NaN,
        strafeDir:i%2?1:-1,crouch:0,novaMs:0,stunMs:0,
        mul:{speed:spawn.speedMul??1,fire:spawn.fireIntervalMul??1,
          damage:spawn.damageMul??1,aggro:spawn.aggroMul??1},
        wantRange:spawn.preferredRange??(boss?11:14)};
      if(enemyId==='phantom-trickster')
        dummy.trickster={brain:new TricksterBrain(),decoys:[]};
      if(boss&&(enemyId==='queen-of-hearts-eye'||enemyId==='red-queen')){
        dummy.queen={brain:new RedQueenBrain(hp,
          this.difficulty==='rookie'?'rookie'
          :this.difficulty==='nightmare'?'nightmare':'standard')};
        dummy.health=dummy.maxHealth=dummy.queen.brain.poolHealth();
      }
      this.refreshMats(dummy);
      // Swap the distinct procedural mesh for the sculpted GLB when it
      // loads; offline/single-file keeps the fallback (never an operator).
      void loadEnemyGlb(enemyId).then(({root:master,animations})=>{
        if(this.disposed||!this.list.includes(dummy))return;
        const clone=cloneSkinned(master) as THREE.Group;
        clone.traverse(o=>{if(o instanceof THREE.Mesh)
          o.userData.sharedGeometry=true});
        disposeEnemySkin(visual); // fallback rig mixer/skeleton
        for(const child of[...visual.children]){
          visual.remove(child);
          child.traverse(o=>{
            if(o instanceof THREE.Mesh){
              o.geometry.dispose();
              const mm=o.material as THREE.Material|THREE.Material[];
              (Array.isArray(mm)?mm:[mm]).forEach(x=>x.dispose());
            }});
        }
        // 0.20: Shadow Spade sentry scaled up to match the playable
        // knight (1.76m authored -> 1.90m in game, Chris: supplied
        // models were miniature next to the procedural cast).
        if(enemyId==='card-knight-sentry')clone.scale.setScalar(2.70/1.76); // 0.24 towering knights
        // 0.24.23 Chris duo kits are normalized 1.0 tall: scale to
        // kit canon (Hatter hat top 1.85m, Hare ear tips 2.05m).
        // Hare body centre sits x~-0.10 (teapot flail floats +x).
        if(enemyId==='mad-hatter-brute')clone.scale.setScalar(1.85);
        if(enemyId==='march-hare'){clone.scale.setScalar(2.05);
          clone.position.x=0.21}
        visual.add(clone);
        if(WONDERLAND_RIG_IDS.has(enemyId)&&animations.length){
          // Authored Wonderland rig: generic role-based clip playback,
          // never the procedural part-overlay skin.
          dummy.anim=[];
          const mixer=new THREE.AnimationMixer(clone);
          const actions=new Map<string,THREE.AnimationAction>();
          for(const clip of animations){
            const a=mixer.clipAction(clip);
            a.clampWhenFinished=true; actions.set(clip.name,a);
          }
          dummy.rig={mixer,actions,
            roles:mapRigClips(enemyId,animations.map(c=>c.name)),
            current:'',holdSec:0,attackSeq:0,hurtCdSec:0};
          // Cheshire arrives grin-first; the Queen rises (Intro);
          // the rest start on idle/move.
          if((enemyId==='cheshire-drone'||enemyId==='cheshire-hq')
              &&actions.has('fade_in_grin'))
            this.playRigClip(dummy,'fade_in_grin',false);
          else if(enemyId==='red-queen'&&actions.has('Intro'))
            this.playRigClip(dummy,'Intro',false,3);
          else this.playRigRole(dummy,'idle');
          if(enemyId==='red-queen')this.applyQueenDamageState(dummy);
        }else if(enemyId==='mad-hatter-brute'||enemyId==='march-hare'){
          // 0.24.23 Chris duo: fused 52-joint skin, ZERO clips.
          // HatterBrain still drives decisions; motion is procedural
          // code transforms (animateDuo) — never re-skin the sculpt.
          dummy.anim=[];
          if(enemyId==='mad-hatter-brute'){
            const actions=new Map<string,THREE.AnimationAction>();
            const mixer=animations.length
              ?new THREE.AnimationMixer(clone):undefined;
            if(mixer)for(const clip of animations){
              const a=mixer.clipAction(clip);
              a.setLoop(clip.name==='skip_maniacal'||clip.name==='hop'
                ?THREE.LoopRepeat:THREE.LoopOnce,Infinity);
              a.clampWhenFinished=true; actions.set(clip.name,a);
            }
            dummy.hatter={brain:new HatterBrain(),mixer,actions,
              current:'',hatMeshes:[],hareMeshes:[]};
            this.playHatterClip(dummy,'hop');
          }
        }else dummy.anim=collectEnemyParts(visual);
        dummy.glb=true;
        this.refreshMats(dummy);
      }).catch(()=>{/* procedural fallback stays */});
      dummy.waypoint=this.patrolPoint(dummy);
      hit.userData.dummy=dummy;
      this.list.push(dummy); this.hitMeshes.push(hit);
      this.group.add(group);
    });
  }
  /** Clone visual materials per dummy (hit-flash must not bleed across
   *  clones sharing the GLB master) and snapshot their emissive. */
  private refreshMats(d:Dummy){
    d.mats=[];
    d.visual.traverse(o=>{
      if(o instanceof THREE.Mesh&&o.material instanceof THREE.MeshStandardMaterial){
        o.material=o.material.clone();
        d.mats.push({m:o.material,e:o.material.emissive.clone(),
          i:o.material.emissiveIntensity});
      }
    });
  }
  private patrolPoint(d:Dummy):THREE.Vector3{
    // Validate candidates: a patrol point inside a wall or off the
    // spawn deck sends the bot face-first into geometry / off its
    // platform. Reject blocked or unsupported points, fall back to
    // the spawn point itself.
    for(let tries=0;tries<8;tries++){
      const a=seeded(d.waypointSeq++)*Math.PI*2;
      const r=Math.max(1.5,d.spawn.patrol)*(0.45+seeded(d.waypointSeq++)*0.55);
      const x=d.spawn.x+Math.cos(a)*r,z=d.spawn.z+Math.sin(a)*r;
      if(this.solidsFn&&circleBlocked({x,z},0.45*d.scale,
        d.spawn.y+d.spec.hover,this.solidsFn()))continue;
      if(this.groundFn&&Math.abs(
        this.groundFn(x,z,d.spawn.y)-d.spawn.y)>1.2)continue;
      return new THREE.Vector3(x,d.spawn.y,z);
    }
    return new THREE.Vector3(d.spawn.x,d.spawn.y,d.spawn.z);
  }
  // ---- integration API -------------------------------------------------
  setSlowFactor(f:number){this.slowFactor=clamp(f,0.05,1.5)}
  getSlowFactor(){return this.slowFactor}
  setDifficulty(d:BotDifficulty){this.difficulty=d}
  getDifficulty(){return this.difficulty}
  /** Echo decoy: living bots target this point instead of the player
   *  (movement, facing and fire; decoy shots carry damage 0). null clears. */
  setDecoy(pos:THREE.Vector3|null){this.decoy=pos?pos.clone():null}
  get hasDecoy(){return this.decoy!==null}
  /** 0.17 gravity grenade: drag living bots toward a point for one
   *  tick (Game calls per frame while the well is open). Bosses
   *  resist at 25%. Horizontal only; bots re-ground themselves. */
  pullToward(center:{x:number;z:number},radiusM:number,
      strengthMps:number,dtSec:number){
    for(const d of this.list){
      if(d.dead)continue;
      const dx=center.x-d.group.position.x,dz=center.z-d.group.position.z;
      const dist=Math.hypot(dx,dz);
      if(dist<0.4||dist>radiusM)continue;
      const step=Math.min(dist-0.4,
        strengthMps*(1-dist/radiusM*0.5)*(d.boss?0.25:1)*dtSec);
      d.group.position.x+=dx/dist*step;
      d.group.position.z+=dz/dist*step;
      d.prevX=d.group.position.x;d.prevZ=d.group.position.z;
    }
  }
  /** Mad Hatter events for Game (riddle/toasts/confusion). Drained by caller. */
  hatterEvents:HatterEvent[]=[];
  /** Red Queen events for Game (transitions/summons/attacks). */
  queenEvents:QueenEvent[]=[];
  /** Phantom Trickster events (blink/taunt) for Game toasts/audio. */
  tricksterEvents:TricksterEvent[]=[];
  /** Crossfade the authored rig to a clip. One-shots latch (holdSec)
   *  for `holdSec` or the clip duration so locomotion/brain idle
   *  ticks cannot interrupt an attack/hurt/death mid-swing. */
  private playRigClip(d:Dummy,name:string,loop:boolean,holdSec?:number){
    const r=d.rig; if(!r)return;
    const next=r.actions.get(name); if(!next)return;
    if(r.current===name&&(loop||r.holdSec>0))return;
    const prev=r.actions.get(r.current);
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
    next.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,Infinity);
    next.clampWhenFinished=!loop;
    next.play();
    if(prev&&prev!==next)prev.crossFadeTo(next,0.18,false);
    r.current=name;
    r.holdSec=loop?0:(holdSec??next.getClip().duration);
  }
  private playRigRole(d:Dummy,role:RigClipRole,holdSec?:number){
    const r=d.rig; if(!r)return;
    const names=r.roles[role]; if(!names.length)return;
    const name=role==='attack'
      ?names[r.attackSeq++%names.length]!:names[0]!;
    // Attack clips run longer than the fire interval; latch 80% so
    // locomotion breathes between shots instead of freezing mid-swing.
    const hold=holdSec??(role==='attack'
      ?(r.actions.get(name)?.getClip().duration??1)*0.8:undefined);
    this.playRigClip(d,name,role==='idle'||role==='move',hold);
  }

  /** Phantom Trickster blink: leave a fading decoy ghost at the old
   *  spot, reappear at a validated mid-range flank (never inside a
   *  wall, never point-blank). Decoy has no hitbox; it fires one
   *  harmless fake tracer so the player tracks the wrong hat. */
  private tricksterBlink(d:Dummy,target:THREE.Vector3){
    const pos=d.group.position;
    if(d.trickster){
      const ghost=cloneSkinned(d.visual) as THREE.Group;
      ghost.traverse(o=>{
        if(o instanceof THREE.Mesh){
          o.userData.sharedGeometry=true;
          const mats=Array.isArray(o.material)?o.material:[o.material];
          o.material=mats.map(m=>{const c=(m as THREE.Material).clone();
            c.transparent=true;c.opacity=0.45;return c}) as never;
        }});
      const holder=new THREE.Group();
      holder.position.copy(pos); holder.rotation.y=d.group.rotation.y;
      holder.scale.setScalar(d.scale); holder.add(ghost);
      ghost.position.y=d.visual.position.y;
      this.group.add(holder);
      d.trickster.decoys.push({group:holder,ms:TRICKSTER.decoyLifeMs,
        shotDone:false});
    }
    const a0=Math.random()*Math.PI*2;
    // Chris playtest Dec 23: blink ring (8-14m, any angle, solids-only
    // check) landed it off-map / behind gates / out of sight, then it
    // sniped from nowhere. Candidates must now: stay within 18m of
    // its spawn (its section), have line-of-sight to the player, and
    // land closer (8-11m) so the reappear is readable.
    for(const radius of[10,9,11,8]){
      for(let k=0;k<16;k++){
        const a=a0+k/16*Math.PI*2;
        const x=target.x+Math.cos(a)*radius;
        const z=target.z+Math.sin(a)*radius;
        if(Math.hypot(x-d.spawn.x,z-d.spawn.z)>18)continue;
        const y=this.groundFn?this.groundFn(x,z,pos.y):pos.y;
        if(Math.abs(y-pos.y)>2.6)continue;
        if(this.solidsFn&&circleBlocked({x,z},0.45*d.scale,
          y+d.spec.hover,this.solidsFn()))continue;
        if(this.losFn&&this.losFn(
          {x,y:y+1.4,z},{x:target.x,y:target.y+1.4,z:target.z}))continue;
        pos.set(x,y,z); d.prevX=x; d.prevZ=z; d.baseY=y;
        d.group.rotation.y=Math.atan2(target.x-x,target.z-z);
        if(d.rig){d.rig.holdSec=0;
          this.playRigClip(d,'Teleport',false,1.1)}
        return;
      }
    }
  }
  /** Per-tick rig drive for living bots: queen follows brain.clip
   *  (unauthored clips fall back), others idle/move by ground speed.
   *  Attack one-shots are triggered at the fire moment in update(). */
  private updateRig(d:Dummy,sdt:number,groundSpeed:number){
    const r=d.rig; if(!r)return;
    r.holdSec=Math.max(0,r.holdSec-sdt);
    r.hurtCdSec=Math.max(0,r.hurtCdSec-sdt);
    if(d.queen){
      const brain=d.queen.brain;
      this.applyQueenDamageState(d);
      const clip=resolveQueenClip(brain.clip,[...r.actions.keys()]);
      if(clip){
        const locomotion=brain.state==='active'&&
          (brain.clip==='idle_sway'||brain.clip==='glide');
        if(locomotion){if(r.holdSec<=0)this.playRigClip(d,clip,true)}
        else if(r.current!==clip||r.holdSec<=0){
          // Attack/transition/stagger/death: latch the whole window
          // (brain.clip itself resets to glide next tick).
          const hold=brain.state==='transition'?3.6
            :brain.state==='staggered'?2.6:undefined;
          r.holdSec=0; // allow re-trigger of a repeated attack clip
          this.playRigClip(d,clip,false,hold);
        }
      }
    }else if(r.holdSec<=0){
      this.playRigRole(d,groundSpeed>0.35?'move':'idle');
      const a=r.actions.get(r.current);
      if(a)a.setEffectiveTimeScale(
        clamp(0.7+groundSpeed*0.22,0.7,1.6));
    }
    r.mixer.update(sdt);
  }
  /** Queen kit damage states: dmg_r2_* crack slivers show from round
   *  2, dmg_r3_* from round 3 (State_R2/R3 pose equivalent, driven
   *  directly so it never fights the brain clip on the mixer). */
  private applyQueenDamageState(d:Dummy){
    const round=d.queen?.brain.round??1;
    if(d.visual.userData.queenDmgRound===round)return;
    d.visual.userData.queenDmgRound=round;
    d.visual.traverse(o=>{
      if(/^dmg_r2/.test(o.name))o.visible=round>=2;
      else if(/^dmg_r3/.test(o.name))o.visible=round>=3;
    });
  }
  /** 0.24.23 procedural duo animation (Chris Hatter/Hare GLBs have
   *  a 52-joint skin but no clips): whole-body code transforms keyed
   *  to brain clip / gait / fire — skip-hop bob + lean, dance spin,
   *  backbend dodge, tea-sip tilt, riddle sway, hat-throw lunge,
   *  summon crouch-rise; Hare panic-hops and teapot-slams on fire.
   *  Visual subgroup only; physics/hit capsule untouched. */
  private animateDuo(d:Dummy,t:number,groundSpeed:number){
    if(d.enemyId!=='mad-hatter-brute'&&d.enemyId!=='march-hare')return;
    const moving=Math.min(1,groundSpeed/2.5);
    const hop=Math.abs(Math.sin(d.gaitPhase*1.6));
    let bob=hop*(d.enemyId==='march-hare'?0.16:0.11)*moving;
    let lean=0.12*moving, sway=Math.sin(d.gaitPhase*1.6)*0.09*moving;
    let spin=0, squash=1-hop*0.05*moving;
    const clip=d.hatter?.brain.clip;
    if(clip==='dance'){spin=Math.sin(t*6+d.phase)*0.55;
      bob+=Math.abs(Math.sin(t*9+d.phase))*0.14}
    else if(clip==='backbend'){lean=-0.62;bob+=0.05}
    else if(clip==='tea_sip'){lean=0.18;sway=Math.sin(t*2.2+d.phase)*0.06}
    else if(clip==='riddle'){sway=Math.sin(t*3.4+d.phase)*0.22;lean=0.08}
    else if(clip==='hat_throw'){lean=0.45;squash=0.92}
    else if(clip==='summon_hare'){squash=0.82+hop*0.1;bob+=hop*0.2}
    if(d.enemyId==='march-hare'&&d.fireMs>0){
      // Teapot Slam / Chain Swing: overhead lunge on the shot.
      const k=d.fireMs/200; lean+=0.55*k; bob+=0.12*k; squash-=0.06*k;
    }
    if(d.flashMs>0)lean-=0.18; // hit flinch
    d.visual.position.y=d.spec.hover+bob;
    d.visual.rotation.x+=lean;
    d.visual.rotation.z+=sway;
    d.visual.rotation.y=spin;
    d.visual.scale.set(2-squash>1.06?1.06:2-squash,squash,2-squash>1.06?1.06:2-squash);
  }
  private playHatterClip(d:Dummy,name:HatterClip){
    const h=d.hatter; if(!h||h.current===name)return;
    const next=h.actions.get(name); if(!next)return;
    const prev=h.actions.get(h.current);
    next.reset().setEffectiveWeight(1).play();
    if(prev&&prev!==next)prev.crossFadeTo(next,0.18,false);
    h.current=name;
  }
  /** Feet positions (y = spawn.y) of living bots, cloned. */
  positions():THREE.Vector3[]{
    return this.list.filter(d=>!d.dead).map(d=>d.group.position.clone());
  }
  get hasBoss(){return this.list.some(d=>d.boss)}
  bossAlive():boolean{return this.list.some(d=>d.boss&&!d.dead)}
  bossPosition():THREE.Vector3|null{
    const b=this.list.find(d=>d.boss&&!d.dead);
    return b?b.group.position.clone():null;
  }
  /** Restart the Queen at a persisted round (player-death respawn). */
  setQueenRound(round:1|2|3){const b=this.list.find(d=>d.queen&&!d.dead);
    if(b?.queen){b.queen.brain.startAtRound(round);
      b.health=b.maxHealth=b.queen.brain.poolHealth()}}
  queenRound():number{return this.list.find(d=>d.queen)?.queen?.brain.round??1}
  /** Queen paint-channel heal (capped at current round pool). */
  healBoss(amount:number){const b=this.list.find(d=>d.boss&&!d.dead);
    if(b)b.health=Math.min(b.maxHealth,b.health+amount)}
  /** 0.24.15: stagger the living boss (Great Bell strikes banked in
   *  SEC-4, seam-untie exposure). No movement/fire while stunned and
   *  damage taken is x1.6 — the sheet verb pays off in the duel. */
  stunBoss(seconds:number){
    const b=this.list.find(d=>d.boss&&!d.dead);
    if(b)b.stunMs=Math.max(b.stunMs,seconds*1000);
  }
  get bossStunned(){return this.list.some(d=>d.boss&&!d.dead&&d.stunMs>0)}
  /** Queen shuffle-teleport: flank reposition at mid-range from player. */
  teleportBoss(player:THREE.Vector3){const b=this.list.find(d=>d.boss&&!d.dead);
    if(!b)return;
    // Validated flank reposition: the old blind ring teleport could
    // land the Queen inside a wall/hedge/cage solid. Try ring
    // candidates, keep the first clear + supported one; if none is
    // clear she stays put rather than embedding in geometry.
    const a0=Math.random()*Math.PI*2;
    for(const radius of[11,9,13,7]){
      for(let k=0;k<16;k++){
        const a=a0+k/16*Math.PI*2;
        const x=player.x+Math.cos(a)*radius;
        const z=player.z+Math.sin(a)*radius;
        const y=this.groundFn?this.groundFn(x,z,b.group.position.y)
          :b.group.position.y;
        if(Math.abs(y-b.group.position.y)>2.6)continue;
        if(this.solidsFn&&circleBlocked({x,z},0.45*b.scale,
          y+b.spec.hover,this.solidsFn()))continue;
        b.group.position.set(x,y,z);
        b.prevX=x;b.prevZ=z;b.baseY=y;
        return;
      }
    }
  }
  /** 0..1 nova charge of the (first) living boss; 0 when no living boss. */
  get novaCharge():number{
    const b=this.list.find(d=>d.boss&&!d.dead);
    return b?clamp(b.novaMs/BOSS_NOVA_CHARGE_MS,0,1):0;
  }
  /** True once a boss has fully charged its nova (only charges while
   *  engage/strafe). Integration polls this, plays audio.bossNova(),
   *  applies AoE, then calls consumeNova(). Never auto-fires. */
  novaReady():boolean{return this.novaCharge>=1}
  consumeNova():boolean{
    const b=this.list.find(d=>d.boss&&!d.dead&&d.novaMs>=BOSS_NOVA_CHARGE_MS);
    if(!b)return false;
    b.novaMs=0; return true;
  }
  /** Debug/HUD snapshot of every bot. */
  states(){return this.list.map(d=>({state:d.dead?'dead' as BotState:d.state,
    health:Math.max(0,d.health),maxHealth:d.maxHealth,
    healthFrac:clamp(d.health/d.maxHealth,0,1),boss:d.boss,queenRound:d.queen?.brain.round,
    enemyId:d.enemyId,label:d.spawn.label,motion:d.spec.motion,glb:d.glb,rigClip:d.rig?.current,yaw:d.group.rotation.y,dead:d.dead,
    scale:d.scale,position:d.group.position.clone()}))}
  // ---- combat ----------------------------------------------------------
  /** Apply damage; returns true on kill. headshot = hit above shoulders. */
  damage(hitMesh:THREE.Object3D,amount:number,headshot:boolean):boolean{
    const d=hitMesh.userData.dummy as Dummy|undefined;
    if(!d||d.dead)return false;
    if(d.hatter){
      amount*=d.hatter.brain.damageMul(headshot);
      this.hatterEvents.push(...d.hatter.brain.onHit(headshot));
    }
    if(d.queen)amount*=d.queen.brain.damageMul(headshot);
    if(d.stunMs>0)amount*=1.6; // bell-stunned / seam-exposed core
    d.health-=amount*(headshot?2:1);
    d.flashMs=90; d.alertedMs=6000; d.hitMs=340;
    if(d.health<=0&&d.queen){
      const ev=d.queen.brain.onHealthDepleted();
      this.queenEvents.push(...ev);
      if(d.queen.brain.state!=='dead'){
        // Round cleared, not killed: bar refills bigger (Chris spec).
        d.health=d.maxHealth=d.queen.brain.poolHealth();
        d.novaMs=0;
        return false;
      }
    }
    if(d.health<=0){
      d.dead=true; d.deadMs=2600; d.state='dead'; d.stateMs=0; this.kills++;
      d.bar.visible=d.barBg.visible=false; d.telegraph.visible=false;
      if(d.rig){
        d.rig.holdSec=0;this.playRigRole(d,'death');
        // Let a long authored collapse (queen 3.04s) finish playing.
        const deathClip=d.rig.roles.death[0];
        const dur=deathClip?d.rig.actions.get(deathClip)
          ?.getClip().duration:undefined;
        if(dur)d.deadMs=Math.max(d.deadMs,dur*1000);
      }
      return true;
    }
    // Hurt flinch (throttled; never interrupts a latched attack clip).
    if(d.rig&&d.rig.holdSec<=0&&d.rig.hurtCdSec<=0&&
        d.rig.roles.hurt.length){
      d.rig.hurtCdSec=1.2;
      this.playRigRole(d,'hurt',0.85);
    }
    return false;
  }
  /** Mila god mode (0.24.22): amount that lands exactly half this
   *  enemy's current pool after downstream multipliers (headshot x2,
   *  queen/hatter damageMul, stun x1.6) — two hits always kill,
   *  Red Queen round pool included. 0 if dead/unknown. */
  twoHitAmount(hitMesh:THREE.Object3D,headshot:boolean):number{
    const d=hitMesh.userData.dummy as Dummy|undefined;
    if(!d||d.dead)return 0;
    let mul=headshot?2:1;
    if(d.hatter)mul*=d.hatter.brain.damageMul(headshot);
    if(d.queen)mul*=d.queen.brain.damageMul(headshot);
    if(d.stunMs>0)mul*=1.6;
    return Math.max(1,(d.maxHealth/2)/Math.max(0.01,mul));
  }
  /** Pool max health for a hit mesh (plush bonk sizing). */
  poolOf(hitMesh:THREE.Object3D):number{
    const d=hitMesh.userData.dummy as Dummy|undefined;
    return d&&!d.dead?d.maxHealth:0;
  }
  /** Co-op: stable enemy index (spawn order matches on host/guest). */
  enemyIndex(hitMesh:THREE.Object3D):number{
    return this.list.findIndex(d=>d.hit===hitMesh);
  }
  damageByIndex(i:number,amount:number,headshot:boolean):boolean{
    const d=this.list[i]; if(!d)return false;
    return this.damage(d.hit,amount,headshot);
  }
  /** Co-op guest: apply a host enemy snapshot by index. Health/death
   *  are host truth; position/yaw become interpolation targets. */
  applyRemote(enemies:{i:number;x:number;y:number;z:number;yaw:number;
      health:number;maxHealth:number;dead:boolean;queenRound?:number}[]){
    for(const e of enemies){
      const d=this.list[e.i]; if(!d)continue;
      d.remote={x:e.x,y:e.y,z:e.z,yaw:e.yaw};
      d.maxHealth=e.maxHealth; d.health=e.health;
      if(e.queenRound&&d.queen)
        (d.queen.brain as {round:number}).round=e.queenRound;
      if(e.dead&&!d.dead){
        d.dead=true;d.deadMs=2600;d.state='dead';d.stateMs=0;
        d.bar.visible=d.barBg.visible=false;d.telegraph.visible=false;
        if(d.rig){d.rig.holdSec=0;this.playRigRole(d,'death')}
      }else if(!e.dead&&d.dead){
        d.dead=false;d.deadMs=0;d.state='engage';d.stateMs=0;
        d.group.rotation.x=0;d.group.visible=true;
        d.group.scale.set(d.scale,d.scale,d.scale);
        for(const rec of d.mats){rec.m.emissive.copy(rec.e);
          rec.m.emissiveIntensity=rec.i;rec.m.opacity=1;
          rec.m.transparent=false}
        d.bar.visible=d.barBg.visible=true;
        if(d.rig){d.rig.current='';this.playRigRole(d,'idle')}
      }
    }
  }
  /** Living bots — campaign objective clear check (need<=0 when 0). */
  get aliveCount(){return this.list.filter(d=>!d.dead).length}
  get totalCount(){return this.list.length}
  /** Free GPU resources when a campaign wave is replaced/removed. */
  dispose(){
    this.disposed=true;
    for(const d of this.list){
      disposeEnemySkin(d.visual);
      d.rig?.mixer.stopAllAction();
      d.hatter?.mixer?.stopAllAction();
    }
    this.group.traverse(o=>{
      if(o instanceof THREE.Mesh){
        // GLB clone geometry is shared with the cached master/other
        // dummies — only dispose geometry this dummy owns.
        if(!o.userData.sharedGeometry||o.userData.ownGeometry)
          o.geometry.dispose();
        const m=o.material as THREE.Material|THREE.Material[];
        (Array.isArray(m)?m:[m]).forEach(x=>x.dispose());
      }
    });
    this.group.clear(); this.list=[]; this.hitMeshes=[]; this.decoy=null;
  }
  isAlive(hitMesh:THREE.Object3D):boolean{
    const d=hitMesh.userData.dummy as Dummy|undefined;
    return !!d&&!d.dead;
  }
  /** AoE damage at a point (destructible fall): returns kill count. */
  damageAt(x:number,z:number,radius:number,amount:(dist:number)=>number):number{
    let kills=0;
    for(const d of this.list){
      if(d.dead)continue;
      const dist=Math.hypot(d.group.position.x-x,d.group.position.z-z);
      if(dist<=radius&&this.damage(d.hit,amount(dist),false))kills++;
    }
    return kills;
  }
  /** Void Aquarium soft-pull: drag non-boss enemies toward a point
   *  (sting field). Host/solo only — guests puppet host positions. */
  pullAt(x:number,z:number,radius:number,strength:number,dt:number){
    if(this.remoteMode)return;
    for(const d of this.list){
      if(d.dead||d.boss)continue;
      const dx=x-d.group.position.x,dz=z-d.group.position.z;
      const dist=Math.hypot(dx,dz);
      if(dist<0.6||dist>radius)continue;
      const step=Math.min(dist-0.6,strength*dt*(1-dist/radius+0.4));
      d.group.position.x+=dx/dist*step;
      d.group.position.z+=dz/dist*step;
    }
  }
  update(dt:number,t:number,playerPos:THREE.Vector3,camera:THREE.Camera,
      extraTargets:{id:string;pos:THREE.Vector3}[]=[]):DummyShot[]{
    const shots:DummyShot[]=[];
    const tune=BOT_DIFFICULTY[this.difficulty];
    const sdt=dt*this.slowFactor; // dilated clock for living bots
    if(this.remoteMode){
      // Guest puppets: interpolate to host transforms, animate, bars.
      const k=1-Math.exp(-dt*12);
      for(const d of this.list){
        const pos=d.group.position;
        if(d.remote){
          const px=pos.x,pz=pos.z;
          pos.x+=(d.remote.x-pos.x)*k;
          pos.y+=(d.remote.y-pos.y)*k;
          pos.z+=(d.remote.z-pos.z)*k;
          let dy=d.remote.yaw-d.group.rotation.y;
          while(dy>Math.PI)dy-=Math.PI*2;
          while(dy<-Math.PI)dy+=Math.PI*2;
          d.group.rotation.y+=dy*k;
          const spd=dt>0?Math.hypot(pos.x-px,pos.z-pz)/dt:0;
          d.gaitPhase+=sdt*(2.2+spd*1.9);
          d.visual.position.y=d.spec.hover+
            Math.abs(Math.sin(d.gaitPhase))*d.spec.bobAmp*
            Math.min(1,spd/2.5);
          if(d.dead){
            d.deadMs-=dt*1000;
            if(d.rig)d.rig.mixer.update(dt);
            else d.group.rotation.x=
              Math.max(-Math.PI/2,d.group.rotation.x-dt*5);
            if(d.deadMs<=0)d.group.visible=false;
          }else{
            if(d.rig)this.updateRig(d,sdt,spd);
            if(d.hatter){this.playHatterClip(d,'hop');
              d.hatter.mixer?.update(sdt)}
            animateEnemyParts(d.anim,{speed:spd,phase:d.gaitPhase,t,
              dt:sdt,state:spd>0.4?'engage':'patrol',aiming:false,
              hit:0,fire:0});
            this.animateDuo(d,t,spd);
            const frac=clamp(d.health/d.maxHealth,0,1);
            d.bar.scale.x=Math.max(0.001,frac);
            d.bar.position.x=-(1-frac)*0.45;
            d.barBg.lookAt(camera.position);d.bar.lookAt(camera.position);
          }
        }
      }
      return shots;
    }
    for(const d of this.list){
      if(d.dead){
        d.deadMs-=dt*1000;
        animateEnemyParts(d.anim,{speed:0,phase:d.gaitPhase,t,dt,
          state:'dead',death:Math.min(1,1-d.deadMs/2600)});
        // Authored death clip (fold/collapse/vanish) owns the fall;
        // only tip the whole group when there is no rig death clip.
        if(d.rig){
          if(d.rig.roles.death.length&&
              d.rig.current!==d.rig.roles.death[0]){
            d.rig.holdSec=0;this.playRigRole(d,'death');
          }
          d.rig.mixer.update(dt);
        }else d.group.rotation.x=
          Math.max(-Math.PI/2,d.group.rotation.x-dt*5);
        // dream-dissolve: emissive burn + shrink as the body sinks
        const burn=d.deadMs<1400?1-d.deadMs/1400:0;
        for(const rec of d.mats){
          rec.m.emissive.set('#ff2d95');
          rec.m.emissiveIntensity=burn*1.6;
          rec.m.transparent=burn>0;rec.m.opacity=1-burn*0.85;
        }
        const shrink=1-burn*0.35;
        d.group.scale.set(d.scale*shrink,d.scale*shrink,d.scale*shrink);
        if(d.deadMs<700)d.group.position.y=d.baseY-(700-d.deadMs)/700*1.6;
        if(!this.respawn&&d.deadMs<=0){d.group.visible=false;continue}
        if(d.deadMs<=0){ // respawn fresh at spawn point
          d.dead=false; d.health=d.maxHealth; d.group.rotation.x=0;
          d.group.position.set(d.spawn.x,d.baseY,d.spawn.z);
          if(this.solidsFn)resolveCircle(d.group.position,0.45*d.scale,
            d.baseY+d.spec.hover,this.solidsFn());
          d.visual.position.y=0; d.visual.rotation.set(0,0,0);
          d.visual.scale.set(1,1,1);
          d.group.scale.set(d.scale,d.scale,d.scale); d.crouch=0;
          for(const rec of d.mats){rec.m.emissive.copy(rec.e);
            rec.m.emissiveIntensity=rec.i;rec.m.opacity=1;
            rec.m.transparent=false}
          d.state='patrol'; d.stateMs=0; d.alertedMs=0; d.novaMs=0;
          d.hitMs=0; d.fireMs=0; resetEnemyParts(d.anim);
          if(d.rig){d.rig.current='';d.rig.holdSec=0;d.rig.hurtCdSec=0;
            d.rig.mixer.stopAllAction();this.playRigRole(d,'idle')}
          if(d.queen){d.queen.brain.reset();
            d.health=d.maxHealth=d.queen.brain.poolHealth()}
          if(d.trickster){d.trickster.brain.reset();
            for(const decoy of d.trickster.decoys)
              this.group.remove(decoy.group);
            d.trickster.decoys=[]}
          if(d.hatter){d.hatter.brain.reset();
            d.hatter.hareMeshes.forEach(m=>m.visible=false);
            d.hatter.hatMeshes.forEach(m=>m.visible=true);
            if(d.hatter.proj){this.group.remove(d.hatter.proj.mesh);
              d.hatter.proj=undefined}}
          d.shootMs=tune.reactionMs;
          d.waypoint=this.patrolPoint(d);
          d.bar.visible=d.barBg.visible=true;
        }
        continue;
      }
      const pos=d.group.position;
      // Co-op: each enemy hunts the nearest human (host or guest).
      let target=this.decoy??playerPos;
      let targetId=this.decoy?'decoy':'player';
      if(!this.decoy&&extraTargets.length){
        let bestD=Math.hypot(playerPos.x-pos.x,playerPos.z-pos.z);
        for(const et of extraTargets){
          const dd=Math.hypot(et.pos.x-pos.x,et.pos.z-pos.z);
          if(dd<bestD){bestD=dd;target=et.pos;targetId=et.id}
        }
      }
      const dx=target.x-pos.x, dz=target.z-pos.z;
      const dist=Math.hypot(dx,dz);
      const ux=dist>0.001?dx/dist:0, uz=dist>0.001?dz/dist:1;
      let navWaypoint:THREE.Vector3|null=null;
      if(this.navigation){
        d.navRefreshMs-=sdt*1000;
        const targetMoved=Math.hypot(target.x-d.navTargetX,target.z-d.navTargetZ)>this.navigation.cellSize*1.5;
        const waypointReached=!!d.navWaypoint&&Math.hypot(d.navWaypoint.x-pos.x,d.navWaypoint.z-pos.z)<this.navigation.cellSize*.55;
        if(d.navRefreshMs<=0||targetMoved||waypointReached){
          const point=findNavigationWaypoint(this.navigation,{x:pos.x,z:pos.z},{x:target.x,z:target.z});
          d.navWaypoint=point?new THREE.Vector3(point.x,pos.y,point.z):null;
          const fromCol=Math.round((pos.x-this.navigation.origin.x)/this.navigation.cellSize),fromRow=Math.round((pos.z-this.navigation.origin.z)/this.navigation.cellSize),toCol=Math.round((target.x-this.navigation.origin.x)/this.navigation.cellSize),toRow=Math.round((target.z-this.navigation.origin.z)/this.navigation.cellSize);
          d.navBlocked=!point&&(fromCol!==toCol||fromRow!==toRow);
          d.navRefreshMs=420;d.navTargetX=target.x;d.navTargetZ=target.z;
        }
        navWaypoint=d.navWaypoint;
      }
      const navDx=navWaypoint?navWaypoint.x-pos.x:dx,navDz=navWaypoint?navWaypoint.z-pos.z:dz,navDistance=Math.hypot(navDx,navDz),navUx=navDistance>.001?navDx/navDistance:0,navUz=navDistance>.001?navDz/navDistance:1;
      d.stateMs+=sdt*1000;
      d.alertedMs=Math.max(0,d.alertedMs-sdt*1000);
      const next=nextBotState({state:d.state,healthFrac:d.health/d.maxHealth,
        distToTarget:dist,stateMs:d.stateMs,
        alerted:d.alertedMs>0||this.decoy!==null,
        aggroRange:tune.aggroRange*d.mul.aggro+(d.boss?8:0),boss:d.boss});
      if(next!==d.state){
        d.state=next; d.stateMs=0;
        if(next==='engage')d.shootMs=Math.max(d.shootMs,tune.reactionMs);
        if(next==='strafe'&&seeded(d.waypointSeq++)>0.5)d.strafeDir=d.strafeDir===1?-1:1;
        if(next==='cover'){ // lateral cover point, biased away from target
          // Validate both flanks; a cover point inside a wall/deck
          // edge is worse than holding position.
          let placed=false;
          for(const side of[d.strafeDir,-d.strafeDir] as const){
            const cx=pos.x-uz*side*4.5-ux*2.5;
            const cz=pos.z+ux*side*4.5-uz*2.5;
            if(this.solidsFn&&circleBlocked({x:cx,z:cz},0.45*d.scale,
              pos.y+d.spec.hover,this.solidsFn()))continue;
            if(this.groundFn&&Math.abs(
              this.groundFn(cx,cz,pos.y)-pos.y)>1.6)continue;
            d.waypoint.set(cx,d.spawn.y,cz);placed=true;break;
          }
          if(!placed)d.waypoint.set(pos.x,d.spawn.y,pos.z);
        }
      }
      // --- movement (ground plane, leashed around spawn) ---
      const speed=tune.speed*d.mul.speed*(d.boss?0.72:1)*(d.hatter?d.hatter.brain.speedMul():1)*(d.queen?d.queen.brain.speedMul()/0.6:1);
      let mx=0,mz=0,moveSpeed=0,faceYaw=Math.atan2(dx,dz);
      switch(d.state){
        case 'patrol':{
          const wx=d.waypoint.x-pos.x, wz=d.waypoint.z-pos.z;
          const wd=Math.hypot(wx,wz);
          if(wd<0.6)d.waypoint=this.patrolPoint(d);
          else{mx=wx/wd;mz=wz/wd;moveSpeed=speed*0.5;faceYaw=Math.atan2(wx,wz)}
          break}
        case 'engage':{ // close to preferred range, back off if crowded
          const want=d.wantRange;
          if(dist>want+1.5){mx=this.navigation?(navWaypoint?navUx:0):ux;mz=this.navigation?(navWaypoint?navUz:0):uz;moveSpeed=this.navigation&&!navWaypoint?0:speed}
          else if(dist<want-4){mx=-ux;mz=-uz;moveSpeed=speed*0.7}
          break}
        case 'strafe':{ // orbit the target, holding the range band
          const want=d.wantRange;
          const radial=clamp((dist-want)/6,-1,1);
          mx=-uz*d.strafeDir+ux*radial; mz=ux*d.strafeDir+uz*radial;
          const m=Math.hypot(mx,mz)||1; mx/=m; mz/=m; moveSpeed=speed*0.9;
          break}
        case 'cover':{
          const wx=d.waypoint.x-pos.x, wz=d.waypoint.z-pos.z;
          const wd=Math.hypot(wx,wz);
          if(wd>0.5){mx=wx/wd;mz=wz/wd;moveSpeed=speed*1.05}
          break}
        case 'retreat':{ // break away toward spawn side, faster
          const sx=d.spawn.x-pos.x, sz=d.spawn.z-pos.z;
          const sd=Math.hypot(sx,sz)||1;
          mx=-ux*0.75+sx/sd*0.55; mz=-uz*0.75+sz/sd*0.55;
          const m=Math.hypot(mx,mz)||1; mx/=m; mz/=m; moveSpeed=speed*1.3;
          break}
        case 'dead': break;
      }
      // Wall steer: probe ahead; if the direct line is blocked, turn
      // along the wall (strafe side first) so bots path around cover
      // and divider ends instead of grinding face-first into them.
      if(this.solidsFn&&moveSpeed>0&&(mx||mz)){
        const solids=this.solidsFn();
        const feet=pos.y+d.spec.hover,radius=0.45*d.scale;
        const probe=(vx:number,vz:number)=>circleBlocked(
          {x:pos.x+vx*1.15,z:pos.z+vz*1.15},radius,feet,solids);
        if(probe(mx,mz)){
          for(const side of[d.strafeDir,-d.strafeDir] as const){
            const cos=Math.cos(side*1.15),sin=Math.sin(side*1.15);
            const rx=mx*cos-mz*sin,rz=mx*sin+mz*cos;
            if(!probe(rx,rz)){mx=rx;mz=rz;break}
          }
        }
      }
      // Local crowd separation: navigation supplies the global route;
      // this short-range steering keeps nearby agents from stacking on
      // the same cell while preserving their shared flow-field target.
      if(this.navigation&&moveSpeed>0){
        let separateX=0,separateZ=0;
        for(const other of this.list){
          if(other===d||other.dead||other.state==='dead')continue;
          let ox=pos.x-other.group.position.x,oz=pos.z-other.group.position.z;
          let distance=Math.hypot(ox,oz);
          const radius=0.65*(d.scale+other.scale)+0.15;
          if(distance>=radius)continue;
          if(distance<0.001){ox=d.group.id<other.group.id?1:-1;oz=0;distance=1}
          const strength=(radius-distance)/radius;
          separateX+=ox/distance*strength;separateZ+=oz/distance*strength;
        }
        if(separateX||separateZ){mx+=separateX*1.15;mz+=separateZ*1.15;const magnitude=Math.hypot(mx,mz)||1;mx/=magnitude;mz/=magnitude}
      }
      if(this.navigation&&d.navBlocked){moveSpeed=0;mx=0;mz=0}\n      const leash=Math.max(d.spawn.patrol+14,26);
      if(d.stunMs>0)moveSpeed=0; // staggered: rooted, core exposed
      let destX=pos.x+mx*moveSpeed*sdt, destZ=pos.z+mz*moveSpeed*sdt;
      const lx=destX-d.spawn.x, lz=destZ-d.spawn.z, ld=Math.hypot(lx,lz);
      if(ld>leash){destX=d.spawn.x+lx/ld*leash;destZ=d.spawn.z+lz/ld*leash}
      // Swept collision for EVERY motion type at feet+hover height:
      // flyers (hover ~0.5 m) cross low cover, never walls/gates;
      // substeps stop lag-frame tunnelling through thin solids.
      if(this.solidsFn)moveCircle(pos,destX-pos.x,destZ-pos.z,
        0.45*d.scale,pos.y+d.spec.hover,this.solidsFn());
      else{pos.x=destX;pos.z=destZ}
      if(this.groundFn){
        const g=this.groundFn(pos.x,pos.z,pos.y);
        const dy=g-pos.y;
        pos.y+=Math.max(-sdt*10,Math.min(sdt*6.5,dy));
      }else pos.y=d.spawn.y;
      d.baseY=pos.y;
      d.group.rotation.y=angleLerp(d.group.rotation.y,faceYaw,sdt*7);
      d.group.rotation.z=moveSpeed>0?Math.sin(t*7+d.phase)*0.035:0;
      // --- visual life: hover/bob/bank + wing/rotor/orbit/paw animation.
      // Subgroup offset only — ground position/physics unchanged. ---
      const fly=d.spec.motion==='fly',hover=d.spec.motion==='hover';
      // measured velocity drives gait/bank/pitch (no more gliding)
      const vx=sdt>0?(pos.x-d.prevX)/sdt:0,vz=sdt>0?(pos.z-d.prevZ)/sdt:0;
      d.prevX=pos.x;d.prevZ=pos.z;
      const groundSpeed=Math.hypot(vx,vz);
      d.gaitPhase+=sdt*(2.2+groundSpeed*1.9);
      const bob=fly||hover?Math.sin(t*(fly?2.6:2.0)+d.phase)*d.spec.bobAmp
        :Math.abs(Math.sin(d.gaitPhase))*d.spec.bobAmp
          *Math.min(1,groundSpeed/2.5);
      d.visual.position.y=d.spec.hover+bob;
      const heading=Math.atan2(vx,vz);
      let relHeading=heading-d.group.rotation.y;
      while(relHeading>Math.PI)relHeading-=Math.PI*2;
      while(relHeading<-Math.PI)relHeading+=Math.PI*2;
      const bank=(fly?Math.sin(t*1.7+d.phase)*0.09:hover?Math.sin(t*1.3+d.phase)*0.05:0)
        +clamp(Math.sin(relHeading)*groundSpeed*0.045,-0.3,0.3)
        +(d.state==='strafe'?d.strafeDir*(fly?0.2:0.08):0);
      d.visual.rotation.z+=(bank-d.visual.rotation.z)*clamp(sdt*6,0,1);
      const pitch=((d.state==='engage'||d.state==='strafe')&&(fly||hover)?0.1:0)
        +clamp(Math.cos(relHeading)*groundSpeed*0.028,0,0.22)
        +(d.flashMs>0?-0.14:0); // hit flinch
      d.visual.rotation.x+=(pitch-d.visual.rotation.x)*clamp(sdt*7,0,1);
      (d.shadow.material as THREE.MeshBasicMaterial).opacity=
        (d.boss?0.4:0.34)*(fly?0.55:1);
      // cover duck (real: hitbox shrinks with the group)
      const crouchTarget=d.state==='cover'?1:0;
      d.crouch+=(crouchTarget-d.crouch)*clamp(sdt*8,0,1);
      d.group.scale.set(d.scale,d.scale*(1-d.crouch*(d.spec.motion==='fly'?0.08:0.24)),d.scale);
      // boss nova charge (engage/strafe only)
      if(d.boss&&d.stunMs<=0&&(d.state==='engage'||d.state==='strafe'))
        d.novaMs=Math.min(BOSS_NOVA_CHARGE_MS,d.novaMs+sdt*1000);
      // health bar billboard + width/colour
      const frac=clamp(d.health/d.maxHealth,0,1);
      d.bar.scale.x=Math.max(0.001,frac);
      d.bar.position.x=-(1-frac)*0.45;
      (d.bar.material as THREE.MeshBasicMaterial).color.set(
        d.boss?'#ff2d95':frac>0.5?'#78ffaa':frac>0.25?'#ffc440':'#ff2d95');
      d.barBg.lookAt(camera.position); d.bar.lookAt(camera.position);
      // hit flash
      if(d.flashMs>0){
        d.flashMs-=sdt*1000;
        const on=d.flashMs>0;
        for(const rec of d.mats){
          if(on){rec.m.emissive.set('#ffffff');rec.m.emissiveIntensity=0.85}
          else{rec.m.emissive.copy(rec.e);rec.m.emissiveIntensity=rec.i}
        }
      }
      // telegraphed return fire — engage/strafe only, never from cover/retreat
      const losClear=!this.losFn||!this.losFn(
        {x:pos.x,y:pos.y+d.spec.muzzle[1]*d.scale,z:pos.z},
        {x:target.x,y:target.y,z:target.z});
      if(d.stunMs>0)d.stunMs=Math.max(0,d.stunMs-sdt*1000);
      const canFire=d.stunMs<=0
        &&(d.state==='engage'||d.state==='strafe')
        &&dist<Math.max(42,d.wantRange+14)&&losClear;
      if(canFire)d.shootMs-=sdt*1000;
      d.telegraph.visible=canFire&&d.shootMs<tune.telegraphMs;
      if(d.telegraph.visible){
        const s=1+(tune.telegraphMs-d.shootMs)/tune.telegraphMs*1.6;
        d.telegraph.scale.setScalar(s);
      }
      d.hitMs=Math.max(0,d.hitMs-sdt*1000);
      d.fireMs=Math.max(0,d.fireMs-sdt*1000);
      if(d.queen){
        const aliveAdds=this.list.filter(x=>!x.dead&&!x.boss).length;
        this.queenEvents.push(...d.queen.brain.update(sdt*1000,{
          engaged:d.state==='engage'||d.state==='strafe'||d.alertedMs>0,
          distToPlayer:dist,aliveAdds}));
      }
      if(d.trickster){
        const engaged=d.state==='engage'||d.state==='strafe'||d.alertedMs>0;
        for(const ev of d.trickster.brain.update(sdt*1000,
            {engaged,dist,healthFrac:d.health/d.maxHealth})){
          this.tricksterEvents.push(ev);
          if(ev.type==='blink')this.tricksterBlink(d,target);
          if(ev.type==='taunt'&&d.rig){d.rig.holdSec=0;
            this.playRigClip(d,'Taunt',false,1.4)}
        }
        for(const decoy of[...d.trickster.decoys]){
          decoy.ms-=sdt*1000;
          const fade=Math.max(0,decoy.ms/TRICKSTER.decoyLifeMs);
          decoy.group.traverse(o=>{
            if(o instanceof THREE.Mesh){
              const mats=Array.isArray(o.material)?o.material:[o.material];
              mats.forEach(m=>{(m as THREE.Material).opacity=0.45*fade});
            }});
          if(!decoy.shotDone&&decoy.ms<TRICKSTER.decoyLifeMs-700){
            decoy.shotDone=true;
            shots.push({from:decoy.group.position.clone()
              .add(new THREE.Vector3(0,1.8*d.scale,0)),
              to:target.clone(),damage:0,target:targetId});
          }
          if(decoy.ms<=0){this.group.remove(decoy.group);
            d.trickster.decoys.splice(d.trickster.decoys.indexOf(decoy),1)}
        }
      }
      if(d.rig)this.updateRig(d,sdt,groundSpeed);
      if(d.hatter){
        const h=d.hatter, engaged=d.state==='engage'||d.state==='strafe';
        for(const ev of h.brain.update(sdt*1000,d.health/d.maxHealth,engaged)){
          this.hatterEvents.push(ev);
          if(ev.type==='heal')d.health=Math.min(d.maxHealth,d.health+(ev.amount??0));
          // summon-hare / hare-tea: the March Hare is a real duo
          // dummy since 0.24.23 — he shoots for himself, no
          // mesh toggle or phantom tea shot from the Hatter.
        }
        this.playHatterClip(d,h.brain.clip);
        h.mixer?.update(sdt);
        // Boomerang hat projectile: out to the player's spot, back home.
        if(h.proj){
          const pr=h.proj; pr.t+=sdt/0.85;
          const dest=pr.leg==='out'?pr.to
            :pos.clone().add(new THREE.Vector3(0,1.95*d.scale,0));
          pr.mesh.position.lerpVectors(pr.from,dest,Math.min(1,pr.t));
          pr.mesh.position.y+=Math.sin(Math.min(1,pr.t)*Math.PI)*0.7;
          pr.mesh.rotation.y+=sdt*14;
          if(!pr.hitDone&&pr.mesh.position.distanceTo(target)<1.0){
            pr.hitDone=true;
            shots.push({from:pr.mesh.position.clone(),to:target.clone(),
              damage:this.decoy?0:tune.damage*1.6,
              target:targetId});
          }
          if(pr.t>=1){
            if(pr.leg==='out'){pr.leg='back';pr.t=0;pr.hitDone=false;
              pr.from=pr.mesh.position.clone()}
            else{this.group.remove(pr.mesh);h.proj=undefined;
              h.hatMeshes.forEach(m=>m.visible=true);
              this.hatterEvents.push(...h.brain.hatCaught())}
          }
        }
      }
      animateEnemyParts(d.anim,{speed:groundSpeed,phase:d.gaitPhase,t,
        dt:sdt,state:d.state,aiming:d.telegraph.visible,
        hit:d.hitMs/340,fire:d.fireMs/200});
      this.animateDuo(d,t,groundSpeed);
      if(canFire&&d.shootMs<=0&&d.hatter&&!d.hatter.proj&&
          seeded(d.waypointSeq++)<0.55&&d.hatter.brain.tryHatThrow().length){
        d.fireMs=200;
        d.shootMs=tune.fireIntervalMs*d.mul.fire*1.4;
        const h=d.hatter;
        h.hatMeshes.forEach(m=>m.visible=false);
        const mesh=new THREE.Group();
        const green=new THREE.MeshStandardMaterial({color:'#8a0f4a',
          roughness:0.55});
        const brim=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,0.05,20),green);
        const crown=new THREE.Mesh(new THREE.CylinderGeometry(0.24,0.27,0.5,20),green);
        crown.position.y=0.27; mesh.add(brim,crown);
        mesh.position.copy(pos).add(new THREE.Vector3(0,1.95*d.scale,0));
        this.group.add(mesh);
        h.proj={mesh,from:mesh.position.clone(),
          to:target.clone().add(new THREE.Vector3(0,0.4,0)),
          t:0,leg:'out',hitDone:false};
        this.hatterEvents.push({type:'hat-thrown'});
      }else if(canFire&&d.shootMs<=0){
        d.fireMs=200;
        // Phantom Trickster: brain picks pour burst / scepter beam /
        // cloak slash by range and drives its own clip.
        const trick=d.trickster?.brain.pickAttack(dist);
        if(trick)this.tricksterEvents.push(trick);
        if(d.rig&&!d.queen&&d.rig.holdSec<=0){
          if(trick){d.rig.holdSec=0;
            this.playRigClip(d,trick.clip,false,
              (d.rig.actions.get(trick.clip)?.getClip().duration??1)*0.8)}
          else this.playRigRole(d,'attack');
        }
        d.shootMs=tune.fireIntervalMs*d.mul.fire*(0.8+Math.random()*0.5)*(d.boss?0.8:1);
        const from=pos.clone().add(new THREE.Vector3(...d.spec.muzzle)
          .multiplyScalar(d.scale)
          .applyAxisAngle(new THREE.Vector3(0,1,0),d.group.rotation.y));
        const spread=(0.5+dist*0.035)*tune.spread*(d.boss?0.8:1);
        const burst=trick?.shots??1;
        for(let b=0;b<burst;b++){
          const to=target.clone().add(new THREE.Vector3(
            (Math.random()-0.5)*spread*2,(Math.random()-0.5)*spread,
            (Math.random()-0.5)*spread*2));
          const hitTarget=to.distanceTo(target)<0.85;
          shots.push({from:from.clone(),to:hitTarget?target.clone():to,
            damage:this.decoy?0:hitTarget?tune.damage*d.mul.damage
              *(trick?.damageMul??1)*(0.75+Math.random()*0.5):0,
            target:targetId});
        }
      }
    }
    // Separation: enemies never stack into one capsule (or into walls).
    const alive=this.list.filter(d=>!d.dead);
    for(let i=0;i<alive.length;i++)for(let j=i+1;j<alive.length;j++){
      const a=alive[i]!.group.position,b=alive[j]!.group.position;
      const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
      if(d>0.001&&d<1.25&&Math.abs(a.y-b.y)<1.6){
        const push=(1.25-d)/2,ux=dx/d,uz=dz/d;
        a.x-=ux*push;a.z-=uz*push;b.x+=ux*push;b.z+=uz*push;
      }
    }
    if(this.solidsFn)for(const d of alive)
      resolveCircle(d.group.position,0.45*d.scale,
        d.group.position.y+d.spec.hover,this.solidsFn());
    return shots;
  }
}
