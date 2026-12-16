/** DREAMFALL 0.9 monument framework (Phase 1 of
 *  docs/MONUMENTAL-REDESIGN-0.9.md §3). Pure TS, no Three/DOM — the same
 *  contract style as physics.ts, so every piece is unit-tested headless:
 *
 *  1. Kinematic moving platforms — gear lifts, pendulum bridges, shuttles
 *     and beat de-rezzing data shards are ONE system with different motion
 *     curves. `platformPoseAt` is a pure function of time; Game carries a
 *     standing player by the pose delta, builders move the mesh + solid.
 *  2. Hazard / water / lift volumes — axis-aligned volumes with effects
 *     (damage-over-time, knockback lanes, covert+slow+drain water, lift
 *     pads). One `Volume` type for campaign monuments and BR arenas.
 *  3. Arena platform contracts + bot waypoint graphs for ALL six worlds
 *     (static platforms live in @dreamfall/content `platformsFor`, shared
 *     by sim collision + visuals; this file adds the moving platforms,
 *     volumes, waypoint graph and late-ring anchor per arena). BR bots
 *     pathfind the graph (doors → lift → bridges → bell chamber; lake →
 *     waterfall platforms → high ledge) instead of hugging walls.
 *
 *  Coordinates match the rest of the game: x east, z south, y = feet /
 *  walkable-surface height in metres. */

export interface Vec3Like{x:number;y:number;z:number}

// ---------------------------------------------------------------------------
// 1. Kinematic moving platforms
// ---------------------------------------------------------------------------
export type MovingPlatformKind='lift'|'pendulum'|'shuttle'|'derez';
export interface MovingPlatformDef{
  id:string;
  kind:MovingPlatformKind;
  /** Top-surface centre at each end of travel (derez: from === to). */
  from:Vec3Like; to:Vec3Like;
  w:number; d:number;
  /** Slab thickness below the top surface (solid bottom = top - this). */
  thickness:number;
  /** Full there-and-back cycle in seconds (derez: full flicker cycle). */
  periodSec:number;
  /** Cycle offset in seconds, so platforms can run out of phase. */
  phaseSec?:number;
  /** Fraction of each half-cycle spent dwelling at the ends (0..0.6). */
  dwellFrac?:number;
}
export interface PlatformPose{
  x:number; y:number; z:number;      // top-surface centre
  vx:number; vy:number; vz:number;  // m/s, for carry + landing feel
  /** false while a de-rez platform is vanished (no solid, no carry). */
  active:boolean;
  /** true during the flicker warning before a de-rez vanish. */
  warning:boolean;
}
const clamp01=(v:number)=>Math.min(1,Math.max(0,v));
const smooth=(t:number)=>t*t*(3-2*t);

/** Pure pose of a moving platform at time tSec.
 *  lift/shuttle: ping-pong with smoothstep easing + dwell at both ends
 *  (a lift you can actually board). pendulum: sinusoidal swing with a
 *  slight arc lift at mid-swing. derez: fixed in place, solid for the
 *  first 62% of its cycle, flicker-warning for 13%, gone for 25% —
 *  at 120 BPM a 4 s cycle is 8 beats: climb on the rhythm or fall. */
export function platformPoseAt(def:MovingPlatformDef,tSec:number):PlatformPose{
  const period=Math.max(0.5,def.periodSec);
  const t=(((tSec+(def.phaseSec??0))%period)+period)%period;
  const u=t/period; // 0..1 through the cycle
  if(def.kind==='derez'){
    const active=u<0.62,warning=u>=0.62&&u<0.75;
    return{x:def.from.x,y:def.from.y,z:def.from.z,vx:0,vy:0,vz:0,
      active,warning};
  }
  if(def.kind==='pendulum'){
    // u=0 at `from`, u=0.5 at `to`; cosine easing = natural pendulum.
    const k=0.5-0.5*Math.cos(u*Math.PI*2);
    const dk=(Math.PI/period)*Math.sin(u*Math.PI*2); // dk/dt
    const arc=Math.sin(k*Math.PI)*0.35; // rises through mid-swing
    return{
      x:def.from.x+(def.to.x-def.from.x)*k,
      y:def.from.y+(def.to.y-def.from.y)*k+arc,
      z:def.from.z+(def.to.z-def.from.z)*k,
      vx:(def.to.x-def.from.x)*dk,
      vy:(def.to.y-def.from.y)*dk+Math.cos(k*Math.PI)*Math.PI*0.35*dk,
      vz:(def.to.z-def.from.z)*dk,
      active:true,warning:false};
  }
  // lift / shuttle ping-pong: half-cycle out, half-cycle back, dwell split
  // across both ends of each half.
  const dwell=Math.min(0.6,Math.max(0,def.dwellFrac??0.28));
  const half=u<0.5?u*2:(u-0.5)*2;          // 0..1 within the half-cycle
  const dir=u<0.5?1:-1;
  const travel=clamp01((half-dwell/2)/Math.max(0.01,1-dwell));
  const kOut=smooth(travel);
  const k=dir>0?kOut:1-kOut;
  // dk/dt via the smoothstep derivative (0 while dwelling).
  const dTravel=(half>dwell/2&&half<1-dwell/2)
    ?(2/period)/Math.max(0.01,1-dwell):0;
  const dk=dir*6*travel*(1-travel)*dTravel;
  return{
    x:def.from.x+(def.to.x-def.from.x)*k,
    y:def.from.y+(def.to.y-def.from.y)*k,
    z:def.from.z+(def.to.z-def.from.z)*k,
    vx:(def.to.x-def.from.x)*dk,
    vy:(def.to.y-def.from.y)*dk,
    vz:(def.to.z-def.from.z)*dk,
    active:true,warning:false};
}

/** Is a capsule with feet at (x,z,feetY) standing on this platform pose?
 *  Small tolerance so a descending lift keeps its rider grounded. */
export function standingOnPlatform(def:MovingPlatformDef,pose:PlatformPose,
    x:number,z:number,feetY:number):boolean{
  return pose.active
    &&Math.abs(x-pose.x)<=def.w/2+0.25
    &&Math.abs(z-pose.z)<=def.d/2+0.25
    &&Math.abs(feetY-pose.y)<=0.45;
}

/** Carry delta between two times — Game adds this to a standing rider so
 *  lifts/pendulums/shuttles transport the player (and bots on graph
 *  lift edges mirror the same motion). Zero when de-rezzed away. */
export function platformCarryDelta(def:MovingPlatformDef,
    t0:number,t1:number):Vec3Like{
  const a=platformPoseAt(def,t0),b=platformPoseAt(def,t1);
  if(!a.active||!b.active)return{x:0,y:0,z:0};
  return{x:b.x-a.x,y:b.y-a.y,z:b.z-a.z};
}

// ---------------------------------------------------------------------------
// 2. Hazard / water / lift volumes
// ---------------------------------------------------------------------------
export type VolumeKind='hazard'|'water'|'lift'|'covert'|'gravity';
export interface Volume{
  id:string; kind:VolumeKind;
  minX:number;maxX:number;minZ:number;maxZ:number;
  bottom:number;top:number;
  /** hazard: damage per second while inside (and active). */
  dps?:number;
  /** water: code-integrity drain per second while fully submerged. */
  drainDps?:number;
  /** water/covert: movement multiplier while inside (0..1). */
  slowMul?:number;
  /** water/covert: enemy line-of-sight / targeting is broken inside. */
  covert?:boolean;
  /** Water surface height; submerged = eye below it. */
  surfaceY?:number;
  /** hazard: knockback impulse direction (m/s) applied while active. */
  knockback?:{x:number;z:number};
  /** lift: upward velocity granted inside (spore geyser / updraft). */
  liftVel?:number;
  /** gravity: upward acceleration (m/s^2) while the pulse is active —
   *  the Black Door's gravity flips on marked shard columns. */
  gravityAccel?:number;
  /** Timed volumes (gear-tooth lane sweeps): active for activeFrac of
   *  each periodSec cycle, offset by phaseSec. Absent = always active. */
  periodSec?:number; activeFrac?:number; phaseSec?:number;
}
/** Bounce pad (0.10 Pass 5): a lift volume sized to the pad disc.
 *  Game already grants liftVel to a grounded player inside a lift
 *  volume, so pads need no new Game hook — builders add the visual +
 *  this volume. Default liftVel 14 ≈ 4.3m apex (clears cover/decks,
 *  not the 6m+ monument walls); flank-lane pads use 15.5 to hop the
 *  4.6m partition wall as a shortcut. Top stays low so falling back
 *  through the column doesn't re-trigger mid-air (grounded gate). */
export function bouncePadVolume(id:string,x:number,z:number,
    groundY=0,liftVel=14,radius=1.7):Volume{
  return{id,kind:'lift',minX:x-radius,maxX:x+radius,
    minZ:z-radius,maxZ:z+radius,bottom:groundY-0.4,top:groundY+1.1,
    liftVel};
}
export function volumeActiveAt(v:Volume,tSec:number):boolean{
  if(!v.periodSec)return true;
  const u=(((tSec+(v.phaseSec??0))%v.periodSec)+v.periodSec)%v.periodSec
    /v.periodSec;
  return u<(v.activeFrac??0.5);
}
export function volumeContains(v:Volume,p:Vec3Like):boolean{
  return p.x>=v.minX&&p.x<=v.maxX&&p.z>=v.minZ&&p.z<=v.maxZ
    &&p.y>=v.bottom-0.5&&p.y<=v.top;
}
export interface VolumeEffects{
  /** Total hazard damage per second. */
  dps:number;
  /** Code-integrity drain per second (submerged in code water). */
  drainDps:number;
  /** Movement multiplier (1 = unaffected). */
  slowMul:number;
  /** True when a covert volume hides the occupant from enemy targeting. */
  covert:boolean;
  /** True when fully under a water surface (eye below surfaceY). */
  submerged:boolean;
  /** In any water volume (wading or submerged). */
  inWater:boolean;
  knockback:{x:number;z:number};
  liftVel:number;
  /** Upward acceleration from an active gravity pulse (0 = normal). */
  gravityAccel:number;
  /** True inside a gravity column whose pulse is currently OFF
   *  (telegraph: embers fall down, wait for the flip). */
  gravityIdle:boolean;
  /** Ids of volumes currently affecting the occupant (HUD prompts). */
  activeIds:string[];
}
/** Aggregate every active volume containing the occupant. eyeY decides
 *  submersion (slide/crouch eye height in the lake = under the code). */
export function volumeEffects(volumes:readonly Volume[],pos:Vec3Like,
    eyeY:number,tSec:number):VolumeEffects{
  const out:VolumeEffects={dps:0,drainDps:0,slowMul:1,covert:false,
    submerged:false,inWater:false,knockback:{x:0,z:0},liftVel:0,
    gravityAccel:0,gravityIdle:false,activeIds:[]};
  for(const v of volumes){
    if(!volumeContains(v,pos))continue;
    if(!volumeActiveAt(v,tSec)){
      if(v.kind==='gravity')out.gravityIdle=true;
      continue;
    }
    out.activeIds.push(v.id);
    if(v.kind==='hazard'){
      out.dps+=v.dps??0;
      if(v.knockback){out.knockback.x+=v.knockback.x;
        out.knockback.z+=v.knockback.z}
    }else if(v.kind==='water'){
      out.inWater=true;
      out.slowMul=Math.min(out.slowMul,v.slowMul??0.62);
      const surface=v.surfaceY??v.top;
      if(eyeY<surface){
        out.submerged=true;
        out.drainDps+=v.drainDps??0;
        if(v.covert)out.covert=true;
      }else if(v.covert&&pos.y<surface-0.35){
        // Wading deep (feet well under the surface): partial covert —
        // the existing river rule, grown up. Full covert needs submersion.
        out.covert=true;
      }
    }else if(v.kind==='covert'){
      out.covert=true;
      out.slowMul=Math.min(out.slowMul,v.slowMul??0.8);
    }else if(v.kind==='lift'){
      out.liftVel=Math.max(out.liftVel,v.liftVel??9);
    }else if(v.kind==='gravity'){
      out.gravityAccel=Math.max(out.gravityAccel,v.gravityAccel??34);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2b. Boss phases (Red Queen / Monolith Warden): HP-threshold phases with
//     summons + hazards, shared by both phased bosses. Pure + tested;
//     Game watches the boss dummy's health fraction and applies the
//     phase's summons/hazard once per crossing.
// ---------------------------------------------------------------------------
export type BossPhase=1|2|3;
export const BOSS_PHASE_THRESHOLDS=[0.66,0.33] as const;
export function bossPhaseAt(healthFrac:number):BossPhase{
  if(healthFrac<=BOSS_PHASE_THRESHOLDS[1])return 3;
  if(healthFrac<=BOSS_PHASE_THRESHOLDS[0])return 2;
  return 1;
}
/** Phases newly entered when health drops from prevFrac to nextFrac. */
export function bossPhasesCrossed(prevFrac:number,nextFrac:number):BossPhase[]{
  const out:BossPhase[]=[];
  for(let p=bossPhaseAt(prevFrac)+1;p<=bossPhaseAt(nextFrac);p++)
    out.push(p as BossPhase);
  return out;
}

// ---------------------------------------------------------------------------
// 3. Bot waypoint graphs (monument interiors + arena verticality)
// ---------------------------------------------------------------------------
export interface WaypointNode{
  id:string;x:number;y:number;z:number;
  /** door/lift/bridge/high/lake… — HUD/debug + bot preference weights. */
  kind?:'door'|'lift'|'bridge'|'high'|'lake'|'ground'|'summit';
}
export interface WaypointGraph{
  nodes:WaypointNode[];
  edges:[string,string][];
}
export const nodeById=(g:WaypointGraph,id:string)=>
  g.nodes.find(n=>n.id===id);
export function nearestNode(g:WaypointGraph,p:{x:number;z:number;y?:number}):
    WaypointNode|undefined{
  let best:WaypointNode|undefined,bestD=Infinity;
  for(const n of g.nodes){
    const d=Math.hypot(n.x-p.x,n.z-p.z)
      +(p.y!==undefined?Math.abs(n.y-p.y)*1.6:0);
    if(d<bestD){bestD=d;best=n}
  }
  return best;
}
/** Dijkstra shortest path (edge cost = 3D distance, vertical travel
 *  penalised so bots prefer stairs/ramps over lift shafts when both
 *  exist, but still ride the lift when it is the way up). */
export function findPath(g:WaypointGraph,fromId:string,toId:string):string[]{
  if(fromId===toId)return[fromId];
  const adj=new Map<string,string[]>();
  for(const [a,b] of g.edges){
    if(!adj.has(a))adj.set(a,[]);
    if(!adj.has(b))adj.set(b,[]);
    adj.get(a)!.push(b);adj.get(b)!.push(a);
  }
  const dist=new Map<string,number>([[fromId,0]]);
  const prev=new Map<string,string>();
  const open=new Set<string>([fromId]);
  while(open.size){
    let cur='';let curD=Infinity;
    for(const id of open){
      const d=dist.get(id)??Infinity;
      if(d<curD){curD=d;cur=id}
    }
    if(cur===toId)break;
    open.delete(cur);
    const cn=nodeById(g,cur);if(!cn)continue;
    for(const next of adj.get(cur)??[]){
      const nn=nodeById(g,next);if(!nn)continue;
      const cost=Math.hypot(nn.x-cn.x,nn.z-cn.z)
        +Math.abs(nn.y-cn.y)*2.2;
      const nd=curD+cost;
      if(nd<(dist.get(next)??Infinity)){
        dist.set(next,nd);prev.set(next,cur);open.add(next);
      }
    }
  }
  if(!prev.has(toId)&&toId!==fromId)return[];
  const path=[toId];
  let cur=toId;
  while(cur!==fromId){
    cur=prev.get(cur)!;
    if(cur===undefined)return[];
    path.unshift(cur);
  }
  return path;
}
/** Graph sanity for tests: every edge endpoint exists, graph is connected
 *  (bots can reach every node — no decorative unreachable high ground). */
export function validateWaypointGraph(g:WaypointGraph):string[]{
  const issues:string[]=[];
  const ids=new Set(g.nodes.map(n=>n.id));
  if(ids.size!==g.nodes.length)issues.push('duplicate waypoint ids');
  for(const [a,b] of g.edges){
    if(!ids.has(a))issues.push(`edge from unknown node ${a}`);
    if(!ids.has(b))issues.push(`edge to unknown node ${b}`);
  }
  if(g.nodes.length){
    const first=g.nodes[0]!.id;
    for(const n of g.nodes)
      if(findPath(g,first,n.id).length===0)
        issues.push(`node ${n.id} unreachable from ${first}`);
  }
  return issues;
}

// ---------------------------------------------------------------------------
// 4. Arena contracts — all six worlds (0.9 Phase 1)
// ---------------------------------------------------------------------------
export interface ArenaContract{
  worldId:string;
  waypoints:WaypointGraph;
  volumes:Volume[];
  movingPlatforms:MovingPlatformDef[];
  /** Late ring phases centre here (monument endgame), when set. */
  zoneAnchor?:{x:number;z:number};
  /** The arena's exposed high ground (best sightlines, no cover). */
  highGround:Vec3Like;
}
const N=(id:string,x:number,y:number,z:number,
  kind:WaypointNode['kind']='ground'):WaypointNode=>({id,x,y,z,kind});
const ringNodes=(prefix:string,r:number,y:number,count=8):WaypointNode[]=>{
  const out:WaypointNode[]=[];
  for(let i=0;i<count;i++){
    const a=i/count*Math.PI*2;
    out.push(N(`${prefix}${i}`,Math.cos(a)*r,y,Math.sin(a)*r));
  }
  return out;
};
const ringEdges=(prefix:string,count=8):[string,string][]=>{
  const out:[string,string][]=[];
  for(let i=0;i<count;i++)out.push([`${prefix}${i}`,`${prefix}${(i+1)%count}`]);
  return out;
};

/** Clockwork Tower arena: the centre tower is ENTERABLE (4 doors into the
 *  gear hall), a gear lift rides to the ring-bridge walkways and the bell
 *  chamber high ground, and the pendulum sweeps the south plaza as a
 *  timed knockback hazard. Ring endgame centres on the tower. */
const CLOCK_CONTRACT:ArenaContract={
  worldId:'clock',
  zoneAnchor:{x:0,z:0},
  highGround:{x:0,y:8.6,z:0},
  movingPlatforms:[
    {id:'arena-gear-lift',kind:'lift',from:{x:0,y:0.8,z:0},
     to:{x:0,y:8.6,z:0},w:3,d:3,thickness:0.35,periodSec:16,
     dwellFrac:0.3},
  ],
  volumes:[
    {id:'arena-pendulum-sweep',kind:'hazard',minX:-7,maxX:7,
     minZ:10.5,maxZ:14.5,bottom:0,top:2.6,dps:9,
     knockback:{x:0,z:7},periodSec:4,activeFrac:0.34},
    {id:'arena-gear-lane-w',kind:'hazard',minX:-4.6,maxX:-3.2,
     minZ:-4.6,maxZ:4.6,bottom:0,top:2.4,dps:7,
     knockback:{x:5,z:0},periodSec:4,activeFrac:0.3,phaseSec:2},
    {id:'arena-gear-lane-e',kind:'hazard',minX:3.2,maxX:4.6,
     minZ:-4.6,maxZ:4.6,bottom:0,top:2.4,dps:7,
     knockback:{x:-5,z:0},periodSec:4,activeFrac:0.3},
  ],
  waypoints:{
    nodes:[
      ...ringNodes('rim',34,0),
      N('plaza-s',0,0.8,13),N('plaza-n',0,0.8,-13),
      N('plaza-e',13,0.8,0),N('plaza-w',-13,0.8,0),
      N('door-s',0,0.8,6.2,'door'),N('door-n',0,0.8,-6.2,'door'),
      N('door-e',6.2,0.8,0,'door'),N('door-w',-6.2,0.8,0,'door'),
      N('gear-hall',0,0.8,2.6),N('lift-base',0,0.8,0,'lift'),
      N('lift-bridge',0,4.8,0,'lift'),
      N('walk-n',0,4.8,-11,'bridge'),N('walk-s',0,4.8,11,'bridge'),
      N('bridge-n',0,4.8,-18,'bridge'),N('bridge-s',0,4.8,18,'bridge'),
      N('bridge-e',18,4.8,0,'bridge'),N('bridge-w',-18,4.8,0,'bridge'),
      N('bell',0,8.6,0,'high'),
      N('tower-ne',18,6.2,-18,'high'),N('tower-nw',-18,6.2,-18,'high'),
      N('tower-se',18,6.2,18,'high'),N('tower-sw',-18,6.2,18,'high'),
    ],
    edges:[
      ...ringEdges('rim'),
      ['rim2','plaza-s'],['rim6','plaza-n'],['rim0','plaza-e'],
      ['rim4','plaza-w'],
      ['plaza-s','door-s'],['plaza-n','door-n'],['plaza-e','door-e'],
      ['plaza-w','door-w'],
      ['door-s','gear-hall'],['door-n','gear-hall'],
      ['door-e','gear-hall'],['door-w','gear-hall'],
      ['gear-hall','lift-base'],['lift-base','lift-bridge'],
      ['lift-bridge','walk-n'],['lift-bridge','walk-s'],
      ['walk-n','bridge-n'],['walk-s','bridge-s'],
      ['bridge-n','bridge-e'],['bridge-e','bridge-s'],
      ['bridge-s','bridge-w'],['bridge-w','bridge-n'],
      ['lift-bridge','bell'],
      ['bridge-n','tower-ne'],['bridge-n','tower-nw'],
      ['bridge-s','tower-se'],['bridge-s','tower-sw'],
      ['bridge-e','tower-ne'],['bridge-e','tower-se'],
      ['bridge-w','tower-nw'],['bridge-w','tower-sw'],
    ],
  },
};

/** Neon Void arena (Chris's layout): Matrix waterfall = the north side
 *  wall, floating platforms stair up it to an exposed high ledge, code
 *  lake at centre as hazard-or-hide, glyph rivers as rotation lanes.
 *  Late ring phases anchor on the lake's north edge. */
export const VOID_LAKE={x:0,z:2,radius:11,floorY:-0.85,surfaceY:0.32};
const VOID_CONTRACT:ArenaContract={
  worldId:'void',
  zoneAnchor:{x:0,z:-4},
  highGround:{x:0,y:11,z:-40},
  movingPlatforms:[
    {id:'arena-fall-derez-1',kind:'derez',from:{x:-6,y:2.5,z:-32},
     to:{x:-6,y:2.5,z:-32},w:3.2,d:3,thickness:0.3,periodSec:4},
    {id:'arena-fall-derez-2',kind:'derez',from:{x:4,y:4.9,z:-34.5},
     to:{x:4,y:4.9,z:-34.5},w:3.2,d:3,thickness:0.3,periodSec:4,
     phaseSec:2},
    {id:'arena-fall-derez-3',kind:'derez',from:{x:1,y:7.3,z:-37},
     to:{x:1,y:7.3,z:-37},w:3.2,d:3,thickness:0.3,periodSec:4,
     phaseSec:1},
  ],
  volumes:[
    {id:'arena-code-lake',kind:'water',
     minX:VOID_LAKE.x-VOID_LAKE.radius,maxX:VOID_LAKE.x+VOID_LAKE.radius,
     minZ:VOID_LAKE.z-VOID_LAKE.radius,maxZ:VOID_LAKE.z+VOID_LAKE.radius,
     bottom:VOID_LAKE.floorY,top:VOID_LAKE.surfaceY,
     surfaceY:VOID_LAKE.surfaceY,drainDps:4.5,slowMul:0.58,covert:true},
    {id:'arena-fall-mist',kind:'covert',minX:-13,maxX:13,
     minZ:-39,maxZ:-29,bottom:0,top:3,slowMul:0.9},
  ],
  waypoints:{
    nodes:[
      ...ringNodes('rim',34,0),
      N('lake-s',0,VOID_LAKE.floorY,10,'lake'),
      N('lake-c',0,VOID_LAKE.floorY,2,'lake'),
      N('lake-n',0,VOID_LAKE.floorY,-6,'lake'),
      N('shore-s',0,0,15),N('shore-e',14,0,2),N('shore-w',-14,0,2),
      N('shore-n',0,0,-12),
      N('fall-base',-9,0,-27),
      N('fall-1',-9,1.3,-30,'bridge'),N('fall-2',-6,2.5,-32,'bridge'),
      N('fall-3',-1,3.7,-33.5,'bridge'),N('fall-4',4,4.9,-34.5,'bridge'),
      N('fall-5',6,6.1,-36,'bridge'),N('fall-6',1,7.3,-37,'bridge'),
      N('fall-7',-1,8.5,-38,'bridge'),N('fall-8',0,9.7,-38.8,'bridge'),
      N('fall-ledge',0,11,-40,'high'),
      N('deck-e',20,3.2,14,'bridge'),N('deck-w',-20,3.2,14,'bridge'),
    ],
    edges:[
      ...ringEdges('rim'),
      ['rim2','shore-s'],['rim0','shore-e'],['rim4','shore-w'],
      ['rim6','fall-base'],
      ['shore-s','lake-s'],['lake-s','lake-c'],['lake-c','lake-n'],
      ['lake-n','shore-n'],['shore-e','lake-c'],['shore-w','lake-c'],
      ['shore-n','fall-base'],
      ['fall-base','fall-1'],['fall-1','fall-2'],['fall-2','fall-3'],
      ['fall-3','fall-4'],['fall-4','fall-5'],['fall-5','fall-6'],
      ['fall-6','fall-7'],['fall-7','fall-8'],['fall-8','fall-ledge'],
      ['shore-e','deck-e'],['shore-w','deck-w'],
      ['deck-e','rim1'],['deck-w','rim3'],
    ],
  },
};

/** Burrow arena — the Hollow Elder redesigned for BR: climbable Mother
 *  at the north end (hollow trunk, twin spore-geyser lifts, canopy
 *  branch ring to the cap high ground), root tunnels as rotation lanes,
 *  pond hazard-or-hide. Ring endgame centres on the Mother. */
const BURROW_CONTRACT:ArenaContract={
  worldId:'burrow',zoneAnchor:{x:0,z:-24},highGround:{x:0,y:7.4,z:-30},
  movingPlatforms:[
    {id:'arena-spore-lift',kind:'lift',from:{x:7,y:0,z:-24},
     to:{x:7,y:5.4,z:-24},w:2.8,d:2.8,thickness:0.3,periodSec:12,
     dwellFrac:0.3},
    {id:'arena-spore-lift-w',kind:'lift',from:{x:-7,y:0,z:-24},
     to:{x:-7,y:5.4,z:-24},w:2.8,d:2.8,thickness:0.3,periodSec:12,
     phaseSec:6,dwellFrac:0.3},
  ],
  volumes:[
    {id:'arena-pond',kind:'water',minX:17.6,maxX:30.4,minZ:19.6,
     maxZ:32.4,bottom:-0.6,top:0.18,surfaceY:0.18,drainDps:3,
     slowMul:0.6,covert:true},
    {id:'arena-spore-geyser',kind:'lift',minX:5.6,maxX:8.4,
     minZ:-25.4,maxZ:-22.6,bottom:0,top:5.4,liftVel:15},
    {id:'arena-spore-geyser-w',kind:'lift',minX:-8.4,maxX:-5.6,
     minZ:-25.4,maxZ:-22.6,bottom:0,top:5.4,liftVel:15},
  ],
  waypoints:{
    nodes:[...ringNodes('rim',34,0),
      N('pond',24,-0.6,26,'lake'),N('mother-base',0,0,-17),
      N('tunnel-w',-16,0,-6),N('tunnel-e',16,0,-6),
      N('spore-base',7,0,-24,'lift'),N('spore-base-w',-7,0,-24,'lift'),
      N('cap-ring',7,5.4,-24,'bridge'),N('cap-ring-w',-7,5.4,-24,'bridge'),
      N('branch-e',12,5.4,-18,'bridge'),N('branch-w',-12,5.4,-18,'bridge'),
      N('branch-s',0,5.4,-15.5,'bridge'),
      N('mother-cap',0,7.4,-30,'high'),
      N('deck-e',18,3,8,'bridge'),N('deck-w',-18,3,8,'bridge')],
    edges:[...ringEdges('rim'),
      ['rim1','pond'],['rim6','mother-base'],
      ['rim0','tunnel-e'],['rim4','tunnel-w'],
      ['tunnel-e','mother-base'],['tunnel-w','mother-base'],
      ['mother-base','spore-base'],['mother-base','spore-base-w'],
      ['spore-base','cap-ring'],['spore-base-w','cap-ring-w'],
      ['cap-ring','mother-cap'],['cap-ring-w','mother-cap'],
      ['cap-ring','branch-e'],['cap-ring-w','branch-w'],
      ['branch-e','branch-s'],['branch-w','branch-s'],
      ['rim0','deck-e'],['rim4','deck-w'],
      ['deck-e','tunnel-e'],['deck-w','tunnel-w'],
      ['pond','deck-e']],
  },
};
/** Wonderland arena — the Red Queen's Castle completed: reachable
 *  ramparts + turret balconies, courtyard hedge cover, tea-moat ring
 *  hazard-or-hide, Hatter's secret door (west, covert shortcut).
 *  Endgame ring centres on the great hall. */
const WONDERLAND_CONTRACT:ArenaContract={
  worldId:'wonderland',zoneAnchor:{x:0,z:0},highGround:{x:9,y:7.6,z:-8},
  movingPlatforms:[],
  volumes:[
    // tea-moat ring: four strips so the castle hall stays dry
    ...([
      {minX:-13,maxX:13,minZ:9,maxZ:12},{minX:-13,maxX:13,minZ:-12,maxZ:-9},
      {minX:-13,maxX:-10,minZ:-9,maxZ:9},{minX:10,maxX:13,minZ:-9,maxZ:9},
    ] as const).map((r,i):Volume=>({id:`arena-tea-moat-${i}`,kind:'water',
      ...r,bottom:-0.55,top:0.15,surfaceY:0.15,drainDps:0,
      slowMul:0.55,covert:true})),
    {id:'arena-secret-door',kind:'covert',minX:-10.5,maxX:-7.5,
     minZ:-1.8,maxZ:1.8,bottom:0,top:3,slowMul:0.85},
  ],
  waypoints:{
    nodes:[...ringNodes('rim',34,0),
      N('moat-s',0,-0.55,10.5,'lake'),N('moat-n',0,-0.55,-10.5,'lake'),
      N('moat-e',11.5,-0.55,0,'lake'),N('moat-w',-11.5,-0.55,0,'lake'),
      N('door-s',0,0,8,'door'),N('door-n',0,0,-8,'door'),
      N('door-e',9,0,0,'door'),N('secret-door',-9,0,0,'door'),
      N('hall',0,0,0),N('courtyard',0,0,4),
      N('rampart-n',0,6.4,-8,'bridge'),N('rampart-s',0,6.4,8,'bridge'),
      N('rampart-e',9,6.4,0,'bridge'),N('rampart-w',-9,6.4,0,'bridge'),
      N('turret-ne',9,7.6,-8,'high'),N('turret-nw',-9,7.6,-8,'high'),
      N('turret-se',9,7.6,8,'high'),N('turret-sw',-9,7.6,8,'high')],
    edges:[...ringEdges('rim'),
      ['rim2','moat-s'],['moat-s','door-s'],['door-s','courtyard'],
      ['courtyard','hall'],['hall','door-n'],['door-n','moat-n'],
      ['moat-n','rim6'],['rim0','moat-e'],['moat-e','door-e'],
      ['door-e','hall'],['rim4','moat-w'],['moat-w','secret-door'],
      ['secret-door','hall'],
      ['hall','rampart-n'],['hall','rampart-s'],
      ['rampart-n','rampart-e'],['rampart-e','rampart-s'],
      ['rampart-s','rampart-w'],['rampart-w','rampart-n'],
      ['rampart-n','turret-ne'],['rampart-n','turret-nw'],
      ['rampart-s','turret-se'],['rampart-s','turret-sw'],
      ['rampart-e','turret-ne'],['rampart-w','turret-nw']],
  },
};
/** Weave arena — the Loom of Echoes at centre-north: warp curtain as a
 *  timed thread-saw divider (gap at centre), shuttle moving route
 *  between docks, thread bridges to spool-tower high grounds, echo
 *  statues as cover. Proper weave dressing replaces the fall-through. */
const WEAVE_CONTRACT:ArenaContract={
  worldId:'weave',zoneAnchor:{x:0,z:-14},highGround:{x:0,y:8.8,z:-24},
  movingPlatforms:[
    {id:'arena-shuttle',kind:'shuttle',from:{x:-14,y:4.6,z:-10},
     to:{x:14,y:4.6,z:-10},w:3.4,d:3,thickness:0.3,periodSec:18,
     dwellFrac:0.22},
  ],
  volumes:[
    {id:'arena-thread-saw',kind:'hazard',minX:-8,maxX:8,minZ:-25,
     maxZ:-23,bottom:0,top:8,dps:8,knockback:{x:0,z:6},
     periodSec:4,activeFrac:0.3},
    // warp curtain divider: vibrating thread walls either side of the
    // centre gap — cross at the gap or take the saw.
    {id:'arena-warp-curtain-w',kind:'hazard',minX:-15,maxX:-2.2,
     minZ:-18.7,maxZ:-17.3,bottom:0,top:7,dps:7,knockback:{x:0,z:5},
     periodSec:4,activeFrac:0.55},
    {id:'arena-warp-curtain-e',kind:'hazard',minX:2.2,maxX:15,
     minZ:-18.7,maxZ:-17.3,bottom:0,top:7,dps:7,knockback:{x:0,z:5},
     periodSec:4,activeFrac:0.55,phaseSec:2},
  ],
  waypoints:{
    nodes:[...ringNodes('rim',34,0),
      N('loom-base',0,0,-14),N('curtain-gap',0,0,-18,'door'),
      N('shuttle-w',-14,4.6,-10,'lift'),N('shuttle-e',14,4.6,-10,'lift'),
      N('bridge-w',-11,5.4,-17,'bridge'),N('bridge-e',11,5.4,-17,'bridge'),
      N('warp-top',0,8.8,-24,'high'),
      N('spool-w',-7,6.4,-24,'bridge'),N('spool-e',7,6.4,-24,'bridge'),
      N('echo-w',-16,0,6),N('echo-e',16,0,6)],
    edges:[...ringEdges('rim'),
      ['rim6','loom-base'],['loom-base','curtain-gap'],
      ['curtain-gap','spool-w'],['curtain-gap','spool-e'],
      ['spool-w','warp-top'],['spool-e','warp-top'],
      ['shuttle-w','shuttle-e'],
      ['shuttle-w','rim4'],['shuttle-e','rim0'],
      ['shuttle-w','bridge-w'],['shuttle-e','bridge-e'],
      ['bridge-w','spool-w'],['bridge-e','spool-e'],
      ['rim3','echo-w'],['rim1','echo-e'],
      ['echo-w','loom-base'],['echo-e','loom-base']],
  },
};
/** Monolith arena — the Black Door: climbable shard spiral to the
 *  summit perch, broken-ring mid tier, seam-beam lane hazard, ember
 *  updraft + gravity-pulse column on the summit approach. */
const MONOLITH_CONTRACT:ArenaContract={
  worldId:'monolith',zoneAnchor:{x:0,z:-20},highGround:{x:0,y:10.4,z:-30},
  movingPlatforms:[
    {id:'arena-shard-lift',kind:'lift',from:{x:9,y:0,z:-20},
     to:{x:9,y:6.8,z:-20},w:2.8,d:2.8,thickness:0.3,periodSec:14,
     dwellFrac:0.3},
  ],
  volumes:[
    {id:'arena-seam-beam',kind:'hazard',minX:-1.6,maxX:1.6,
     minZ:-31,maxZ:-6,bottom:0,top:9,dps:12,knockback:{x:6,z:0},
     periodSec:8,activeFrac:0.22},
    {id:'arena-ember-updraft',kind:'lift',minX:-10.4,maxX:-7.6,
     minZ:-21.4,maxZ:-18.6,bottom:0,top:6.8,liftVel:15},
    {id:'arena-gravity-column',kind:'gravity',minX:-2.4,maxX:2.4,
     minZ:-28.5,maxZ:-24,bottom:6.8,top:12.5,gravityAccel:36,
     periodSec:8,activeFrac:0.45},
  ],
  waypoints:{
    nodes:[...ringNodes('rim',34,0),
      N('door-base',0,0,-24),N('shard-base',9,0,-20,'lift'),
      N('shard-1',15,3.4,-11,'bridge'),N('shard-2',14,5.1,-19,'bridge'),
      N('shard-w',-15,3.4,-11,'bridge'),
      N('ring-e',9,6.8,-20,'bridge'),N('ring-w',-9,6.8,-20,'bridge'),
      N('summit',0,10.4,-30,'summit')],
    edges:[...ringEdges('rim'),
      ['rim6','door-base'],['door-base','shard-base'],
      ['shard-base','ring-e'],['ring-e','summit'],
      ['ring-w','summit'],['door-base','ring-w'],
      ['rim0','shard-base'],['rim4','ring-w'],
      ['rim1','shard-1'],['shard-1','shard-2'],['shard-2','ring-e'],
      ['rim5','shard-w'],['shard-w','ring-w']],
  },
};

export const ARENA_CONTRACTS:Record<string,ArenaContract>={
  clock:CLOCK_CONTRACT,void:VOID_CONTRACT,burrow:BURROW_CONTRACT,
  wonderland:WONDERLAND_CONTRACT,weave:WEAVE_CONTRACT,
  monolith:MONOLITH_CONTRACT,
};
export const ARENA_WORLD_IDS=Object.keys(ARENA_CONTRACTS);
export const arenaContract=(worldId:string):ArenaContract|undefined=>
  ARENA_CONTRACTS[worldId];

// ---------------------------------------------------------------------------
// 5. Campaign monument platform layouts (Ch.1 clocktower / Ch.2 falls).
//    Geometry builders consume these; tests prove every hop is jumpable
//    (jump apex ~1.6m at MOVE.jumpVel 8.6 / gravity 23) or rideable, so
//    the monument gates can never soft-lock on traversal.
// ---------------------------------------------------------------------------
export const CH1_MONUMENT_PLATFORMS:MovingPlatformDef[]=[
  {id:'gear-lift-1',kind:'lift',from:{x:0,y:0.15,z:5},
   to:{x:0,y:4.2,z:5},w:3.4,d:3.4,thickness:0.35,periodSec:14,
   dwellFrac:0.3},
  {id:'pendulum-bridge',kind:'pendulum',from:{x:0,y:4.2,z:-6},
   to:{x:0,y:4.2,z:-12.5},w:3.6,d:3,thickness:0.32,periodSec:6},
  {id:'gear-lift-2',kind:'lift',from:{x:6,y:4.2,z:-17.5},
   to:{x:6,y:8.4,z:-17.5},w:3,d:3,thickness:0.35,periodSec:12,
   phaseSec:3,dwellFrac:0.3},
];
/** Static data-shard steps of the Ch.2 waterfall climb [x, topY, z]. */
export const CH2_FALL_STATICS:[number,number,number][]=[
  [-8,-0.1,-1],[-8,1.2,-5],[4,3.8,-6.5],[2,6.2,-7],[-8,8.6,-7.5]];
export const CH2_MONUMENT_PLATFORMS:MovingPlatformDef[]=[
  {id:'fall-derez-1',kind:'derez',from:{x:-2,y:2.4,z:-6},
   to:{x:-2,y:2.4,z:-6},w:3.4,d:3,thickness:0.32,periodSec:4},
  {id:'fall-derez-2',kind:'derez',from:{x:8,y:5,z:-7},
   to:{x:8,y:5,z:-7},w:3.4,d:3,thickness:0.32,periodSec:4,phaseSec:2},
  {id:'fall-derez-3',kind:'derez',from:{x:-4,y:7.4,z:-7.2},
   to:{x:-4,y:7.4,z:-7.2},w:3.4,d:3,thickness:0.32,periodSec:4,
   phaseSec:1},
  {id:'fall-derez-4',kind:'derez',from:{x:-2,y:9.8,z:-8},
   to:{x:-2,y:9.8,z:-8},w:3.4,d:3,thickness:0.32,periodSec:4,
   phaseSec:3},
];
/** Ordered climb route up the Ch.2 falls: lake floor → statics/derez
 *  alternating → summit plateau. Each hop must be jumpable. */
export const CH2_CLIMB_ROUTE:Vec3Like[]=[
  {x:-8,y:-0.9,z:2},
  {x:-8,y:-0.1,z:-1},{x:-8,y:1.2,z:-5},{x:-2,y:2.4,z:-6},
  {x:4,y:3.8,z:-6.5},{x:8,y:5,z:-7},{x:2,y:6.2,z:-7},
  {x:-4,y:7.4,z:-7.2},{x:-8,y:8.6,z:-7.5},{x:-2,y:9.8,z:-8},
  {x:0,y:11,z:-11},
];
/** Ordered climb route up the Void arena waterfall side wall. */
export const VOID_ARENA_CLIMB_ROUTE:Vec3Like[]=[
  {x:-9,y:0,z:-27},{x:-9,y:1.3,z:-30},{x:-6,y:2.5,z:-32},
  {x:-1,y:3.7,z:-33.5},{x:4,y:4.9,z:-34.5},{x:6,y:6.1,z:-36},
  {x:1,y:7.3,z:-37},{x:-1,y:8.5,z:-38},{x:0,y:9.7,z:-38.8},
  {x:0,y:11,z:-40},
];

/** Ch.3 Hollow Elder: spiral root-ramp steps inside the trunk
 *  [x, topY, z], ascending 0.8 m per tread (walkable, no jump needed)
 *  from the south door to the canopy deck (y 8). Spore geysers beside
 *  the ramp are the fast lane. */
export const CH3_SPIRAL_STEPS:[number,number,number][]=[
  [6.5,0.8,10],[8,1.6,5],[8,2.4,0],[6.5,3.2,-5],[3,4,-8.5],
  [-2,4.8,-9.5],[-6.5,5.6,-7],[-8,6.4,-2],[-8,7.2,3],[-5,8,7.5]];
/** Canopy branch bridges north from the trunk deck to the heart
 *  chamber platform, then the root bridge descending north. */
export const CH3_CANOPY_ROUTE:Vec3Like[]=[
  {x:-5,y:8,z:7.5},{x:-4,y:8,z:0},{x:-2,y:8,z:-7},
  {x:0,y:8,z:-13},{x:0,y:8,z:-18},
];
export const CH3_GEYSERS:Volume[]=[
  {id:'elder-geyser-1',kind:'lift',minX:2.6,maxX:5.4,minZ:4.6,maxZ:7.4,
   bottom:0,top:4.6,liftVel:15},
  {id:'elder-geyser-2',kind:'lift',minX:-5.4,maxX:-2.6,minZ:-4.4,
   maxZ:-1.6,bottom:3.2,top:8.6,liftVel:15},
];
/** Ch.5 Loom shuttle: rides north through the warp curtain gap. */
export const CH5_MONUMENT_PLATFORMS:MovingPlatformDef[]=[
  {id:'loom-shuttle',kind:'shuttle',from:{x:0,y:5,z:1},
   to:{x:0,y:5,z:-16},w:3.6,d:3.2,thickness:0.32,periodSec:16,
   dwellFrac:0.3},
];
/** Ch.6 Black Door shard climb: static shards [x, topY, z] ascending
 *  the Door's face; two gravity-pulse columns cover the tall gaps. */
export const CH6_SHARD_STATICS:[number,number,number][]=[
  [-8,1.2,14],[-8,2.6,9],[6,4,8],[8,5.4,2],[-6,6.8,0],
  [-8,8.2,-6],[5,9.6,-8],[0,10.4,-13]];
export const CH6_CLIMB_ROUTE:Vec3Like[]=[
  {x:0,y:0,z:18},{x:-8,y:1.2,z:14},{x:-8,y:2.6,z:9},
  {x:6,y:4,z:8},{x:8,y:5.4,z:2},{x:-6,y:6.8,z:0},
  {x:-8,y:8.2,z:-6},{x:5,y:9.6,z:-8},{x:0,y:10.4,z:-13},
];
export const CH6_GRAVITY_COLUMNS:Volume[]=[
  {id:'door-gravity-1',kind:'gravity',minX:-1.5,maxX:1.5,
   minZ:5.5,maxZ:11,bottom:1.5,top:6.5,gravityAccel:36,
   periodSec:8,activeFrac:0.45},
  {id:'door-gravity-2',kind:'gravity',minX:-2.5,maxX:2.5,
   minZ:-11,maxZ:-5,bottom:7,top:12.5,gravityAccel:36,
   periodSec:8,activeFrac:0.45,phaseSec:4},
];
