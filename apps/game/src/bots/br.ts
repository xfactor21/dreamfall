import * as THREE from 'three';
import {OPERATORS,WEAPONS,operatorById,signatureWeaponIdForAvatar} from '@dreamfall/content';
import {operatorMesh,animateOperator,operatorFire,operatorHit} from '../characters/operatorMesh';
import {resolveCircle,moveCircle,circleBlocked,segmentBlocked,
  groundHeightAt,type SolidBox} from '../worlds/physics';
import {findPath,nearestNode,nodeById,volumeEffects,
  type Volume,type WaypointGraph} from '../worlds/monument';
import {BOT_DIFFICULTY,nextBotState,
  type BotDifficulty,type BotState} from './dummies';

/** Battle Royale vs player-avatar bots (offline; no multiplayer exists —
 *  never label this otherwise). Bots are dressed as operators with
 *  callsigns and real weapons, target EACH OTHER as well as the player,
 *  rotate into a shrinking dream ring, and produce a kill feed,
 *  placements and a last-dreamer-standing win. This replaces "Arena
 *  Slayer waves" as the headline arena mode; waves are reclassified as
 *  offline Practice (gameplay/beta2.ts WAVE_MODE, docs/LINEAR-AND-BR.md).
 *
 *  Two layers, same pattern as the rest of the codebase:
 *   - BrMatch: pure match logic (no Three/DOM), seeded RNG, unit-tested.
 *     Game feeds the player position in; bot-vs-bot damage resolves
 *     inside; shots at the player come out as BrShot for Game to apply
 *     (so its cover-raycast rule still protects the player).
 *   - BrBots: Three wrapper mirroring the Dummies interface
 *     (group/hitMeshes/damage/isAlive/aliveCount/positions/update/
 *     dispose) so Game.ts can swap modes with a small, contained diff.
 *
 *  0.9: bots pathfind the arena waypoint graph (monument.ts) — doors,
 *  gear lift, bridges, bell chamber; lake, waterfall platforms, high
 *  ledge — with real height, volume effects (lake drain/covert, hazard
 *  knockback, lift pads) and a monument-anchored endgame ring.
 *  Honest limits: graph pathing, not a navmesh; no loot drops yet
 *  (fixed weapon per bot); bot aim is a hit-chance roll, not simulated
 *  projectiles. */
export interface BrZonePhase{waitSec:number;shrinkSec:number;
  radius:number;dps:number}
export const BR_ZONE_PHASES:BrZonePhase[]=[
  {waitSec:45,shrinkSec:20,radius:32,dps:2},
  {waitSec:35,shrinkSec:18,radius:20,dps:4},
  {waitSec:30,shrinkSec:15,radius:12,dps:7},
  {waitSec:25,shrinkSec:12,radius:7, dps:11},
  {waitSec:20,shrinkSec:10,radius:3.5,dps:16},
];
export const BR_DEFAULT_BOTS=11; // + player = 12, one per operator skin
export const BR_MAX_HEALTH=100,BR_MAX_SHIELD=100;
const CALLSIGNS=['xVoidQueen','GearGremlin','BeatDrop99','NullPointer',
  'SporeLord','ClockBlocked','DreamDasher','MonoNoAware','KeytarHeroine',
  'RoyalFlushX','WakeSurfer','NightmareFuel','RootRunner','GlyphWitch',
  'BrassBandit','CodeFallKid','MushroomMage','TempoTantrum','ShieldMaiden',
  'LagSwitchLarry','PlazaPhantom','RingRunner','ShardShark','FinalDreamer'];

export interface BrConfig{
  /** Bots only; total combatants = botCount + 1 player. Default 11. */
  botCount?:number;
  difficulty?:BotDifficulty;
  arenaRadius?:number;      // default 46 (content TUNING.arenaRadius)
  seed?:number;             // deterministic spawns/rolls (tests, replays)
  playerName?:string;
  /** Excluded from bot skins so no bot wears the player's operator. */
  playerOperatorId?:string;
  zonePhases?:BrZonePhase[];
  /** Mega Upgrade A4: arena solids — bots collide like the player and
   *  never fire through walls (bot-vs-bot included). */
  solids?:SolidBox[];
  /** 0.9 arena contract: bot waypoint graph + volumes + ring anchor. */
  waypoints?:WaypointGraph;
  volumes?:Volume[];
  zoneAnchor?:{x:number;z:number};
  /** Basin-aware arena terrain height (lake/pond/moat floors). */
  terrain?:(x:number,z:number)=>number;
}
export interface BrCombatant{
  id:string; name:string; operatorId:string; weaponId:string;
  pos:{x:number;y:number;z:number}; health:number; shield:number; alive:boolean;
  kills:number; placement:number|null; state:BotState;
  targetId:string|null; shootMs:number;
}
export interface BrShot{
  fromId:string; from:{x:number;y:number;z:number};
  to:{x:number;y:number;z:number};
  /** 'player' shots carry damage for Game to apply (cover check there);
   *  bot-target shots already resolved inside the match (damage 0). */
  targetId:string; damage:number; hit:boolean; weaponId:string;
}
export type BrEvent=
  |{type:'kill';killerId:string;killerName:string;victimId:string;
    victimName:string;weaponId:string;placement:number;atSec:number}
  |{type:'zone-phase';phase:number;radius:number;dps:number;atSec:number}
  |{type:'player-placement';placement:number;atSec:number}
  |{type:'win';winnerId:string;winnerName:string;atSec:number};
export interface BrStepResult{shots:BrShot[];events:BrEvent[];
  /** Zone damage per second the player is currently taking (0 inside).
   *  Game applies it to player shield/health; the match does not own
   *  player health. */
  playerZoneDps:number}

const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
/** mulberry32: tiny deterministic RNG (seeded matches = testable BR). */
export function brRng(seed:number){
  let a=seed>>>0;
  return()=>{a=(a+0x6d2b79f5)>>>0;let t=a;
    t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);
    return((t^(t>>>14))>>>0)/4294967296};
}
const WEAPON_RANGE:Record<string,number>={
  'pulse-rifle':15,'scattergun':8,'keytar-blaster':13,'monolith-lance':24,
  'glitch-smg':9,'echo-burst':20,'prism-beam':16};

interface BotInternal extends BrCombatant{
  stateMs:number; strafeDir:1|-1; lastHurtSec:number;
  lastAttackerId:string|null; waypoint:{x:number;z:number};
  path:string[]; pathIdx:number; lastNodeKind:string;
}

export class BrMatch{
  readonly bots:BrCombatant[]=[];
  private internals:BotInternal[]=[];
  private rng:()=>number;
  private difficulty:BotDifficulty;
  private arenaRadius:number;
  private phases:BrZonePhase[];
  private solids:SolidBox[];
  private graph?:WaypointGraph;
  private volumes:Volume[];
  private zoneAnchor?:{x:number;z:number};
  private terrainFn:(x:number,z:number)=>number;
  /** Monument-use evidence (tests + honest reporting): node kinds entered. */
  readonly stats={liftRides:0,lakeEntries:0,highGroundVisits:0,
    doorEntries:0,bridgeCrossings:0};
  private phaseIndex=-1;           // -1 = pre-first-shrink wait
  private phaseClock=0;            // sec in current wait/shrink segment
  private shrinking=false;
  zone={center:{x:0,z:0},radius:46,dps:0};
  private zoneFrom={center:{x:0,z:0},radius:46};
  private zoneTo={center:{x:0,z:0},radius:46};
  elapsedSec=0;
  playerAlive=true;
  playerPlacement:number|null=null;
  winnerId:string|null=null;
  private feedLog:Extract<BrEvent,{type:'kill'}>[]=[];
  private pending:BrEvent[]=[];
  readonly playerName:string;

  constructor(cfg:BrConfig={}){
    this.rng=brRng(cfg.seed??1337);
    this.difficulty=cfg.difficulty??'standard';
    this.arenaRadius=cfg.arenaRadius??46;
    this.phases=cfg.zonePhases??BR_ZONE_PHASES;
    this.solids=cfg.solids??[];
    this.graph=cfg.waypoints;
    this.volumes=cfg.volumes??[];
    this.zoneAnchor=cfg.zoneAnchor;
    this.terrainFn=cfg.terrain??(()=>0);
    this.playerName=cfg.playerName??'xFactor';
    this.zone={center:{x:0,z:0},radius:this.arenaRadius-2,dps:0};
    this.zoneFrom={center:{x:0,z:0},radius:this.zone.radius};
    this.zoneTo={center:{x:0,z:0},radius:this.zone.radius};
    const count=clamp(Math.floor(cfg.botCount??BR_DEFAULT_BOTS),1,23);
    const roster=OPERATORS.filter(o=>o.id!==cfg.playerOperatorId&&o.id!=='ego');
    const rot=Math.floor(this.rng()*roster.length);
    const skins=[...roster.slice(rot),...roster.slice(0,rot)];
    const spawnR=Math.min(34,this.arenaRadius-8);
    const angle0=this.rng()*Math.PI*2;
    for(let i=0;i<count;i++){
      const op=skins[i%skins.length]!;
      // 0.16: bots fight with their avatar's SIGNATURE weapon.
      const weapon=WEAPONS.find(w=>w.id===signatureWeaponIdForAvatar(op.id))!;
      const a=angle0+(i/count)*Math.PI*2;
      const bot:BotInternal={
        id:`br-${i+1}`,name:CALLSIGNS[i%CALLSIGNS.length]!,
        operatorId:op.id,weaponId:weapon.id,
        pos:{x:Math.cos(a)*spawnR,y:0,z:Math.sin(a)*spawnR},
        health:BR_MAX_HEALTH,shield:BR_MAX_SHIELD,alive:true,kills:0,
        placement:null,state:'patrol',targetId:null,
        shootMs:BOT_DIFFICULTY[this.difficulty].reactionMs+i*450,
        stateMs:0,strafeDir:i%2?1:-1,lastHurtSec:-99,
        lastAttackerId:null,waypoint:{x:0,z:0},path:[],pathIdx:0,
        lastNodeKind:''};
      bot.waypoint=this.zoneWaypoint(bot);
      bot.pos.y=this.terrainFn(bot.pos.x,bot.pos.z);
      if(this.solids.length)
        resolveCircle(bot.pos,0.45,bot.pos.y,this.solids);
      this.internals.push(bot); this.bots.push(bot);
    }
  }

  get totalCombatants(){return this.bots.length+1}
  get botsAlive(){return this.internals.filter(b=>b.alive).length}
  /** Combatants still standing, player included — the placement clock. */
  get aliveCount(){return this.botsAlive+(this.playerAlive?1:0)}
  get finished(){return this.winnerId!==null}
  get zonePhase(){return this.phaseIndex+1} // 0 before first shrink
  killFeed(){return[...this.feedLog]}
  botById(id:string){return this.bots.find(b=>b.id===id)}
  /** Final/current standings: winner & alive first (by kills), then by
   *  placement. Player row included once placed or while alive. */
  standings(){
    const rows=this.bots.map(b=>({id:b.id,name:b.name,
      operatorId:b.operatorId,kills:b.kills,alive:b.alive,
      placement:b.placement,isPlayer:false}));
    rows.push({id:'player',name:this.playerName,operatorId:'',
      kills:this.feedLog.filter(e=>e.killerId==='player').length,
      alive:this.playerAlive,placement:this.playerPlacement,
      isPlayer:true});
    return rows.sort((a,b)=>
      (a.placement??0)-(b.placement??0)||b.kills-a.kills);
  }

  private zoneWaypoint(bot:BotInternal){
    // Graph rotation: pick a node inside the ring (high ground and the
    // lake are weighted — bots demonstrably use the monument), then
    // pathfind there from the nearest node.
    if(this.graph){
      const inside=this.graph.nodes.filter(n=>
        Math.hypot(n.x-this.zone.center.x,n.z-this.zone.center.z)
          <=this.zone.radius);
      if(inside.length){
        const weighted=inside.flatMap(n=>
          n.kind==='high'||n.kind==='lake'||n.kind==='summit'
            ?[n,n,n]:n.kind==='bridge'||n.kind==='lift'?[n,n]:[n]);
        const dest=weighted[Math.floor(this.rng()*weighted.length)]!;
        const from=nearestNode(this.graph,bot.pos);
        if(from){
          const path=findPath(this.graph,from.id,dest.id);
          if(path.length){bot.path=path;bot.pathIdx=0;
            return{x:dest.x,z:dest.z}}
        }
      }
    }
    bot.path=[];bot.pathIdx=0;
    // Off-graph fallback point must not sit inside a solid, or the
    // bot grinds against that wall for the whole rotation.
    for(let tries=0;tries<8;tries++){
      const a=this.rng()*Math.PI*2;
      const r=this.zone.radius*0.55*this.rng();
      const pt={x:this.zone.center.x+Math.cos(a)*r,
        z:this.zone.center.z+Math.sin(a)*r};
      if(!this.solids.length||!circleBlocked(pt,0.45,
        this.terrainFn(pt.x,pt.z),this.solids))return pt;
    }
    return{x:this.zone.center.x,z:this.zone.center.z};
  }
  private applyDamage(bot:BotInternal,amount:number,
    killer:{id:string;name:string;weaponId:string}):boolean{
    if(!bot.alive||amount<=0)return false;
    bot.lastHurtSec=this.elapsedSec;
    if(killer.id!=='zone')bot.lastAttackerId=killer.id;
    const absorbed=Math.min(bot.shield,amount);
    bot.shield-=absorbed; bot.health-=amount-absorbed;
    if(bot.health>0)return false;
    bot.health=0; bot.alive=false; bot.state='dead';
    bot.placement=this.aliveCount+1; // incl. victim, before removal count
    const killerBot=this.internals.find(b=>b.id===killer.id);
    if(killerBot)killerBot.kills++;
    const ev:Extract<BrEvent,{type:'kill'}>={type:'kill',
      killerId:killer.id,killerName:killer.name,victimId:bot.id,
      victimName:bot.name,weaponId:killer.weaponId,
      placement:bot.placement,atSec:this.elapsedSec};
    this.feedLog.push(ev); if(this.feedLog.length>30)this.feedLog.shift();
    this.pending.push(ev);
    this.checkWin();
    return true;
  }
  private checkWin(){
    if(this.winnerId!==null)return;
    if(this.playerAlive&&this.botsAlive===0){
      this.winnerId='player'; this.playerPlacement=1;
      this.pending.push({type:'player-placement',placement:1,
        atSec:this.elapsedSec});
      this.pending.push({type:'win',winnerId:'player',
        winnerName:this.playerName,atSec:this.elapsedSec});
    }else if(!this.playerAlive&&this.botsAlive===1){
      const w=this.internals.find(b=>b.alive)!;
      w.placement=1; this.winnerId=w.id;
      this.pending.push({type:'win',winnerId:w.id,winnerName:w.name,
        atSec:this.elapsedSec});
    }
  }
  /** Player (or ability) damage into a bot. Headshot doubles, mirroring
   *  Dummies.damage. Returns kill + placement for HUD/kill-feed. */
  damageBot(id:string,amount:number,
    opts:{headshot?:boolean;weaponId?:string}={}){
    const bot=this.internals.find(b=>b.id===id);
    if(!bot||!bot.alive)return{killed:false,placement:null as number|null};
    const killed=this.applyDamage(bot,amount*(opts.headshot?2:1),
      {id:'player',name:this.playerName,
       weaponId:opts.weaponId??'pulse-rifle'});
    return{killed,placement:killed?bot.placement:null};
  }
  /** Game reports player death (it owns player health). Placement is
   *  locked now; bots keep fighting if Game spectates the finish. */
  notifyPlayerDeath(killerId?:string){
    if(!this.playerAlive)return this.playerPlacement;
    this.playerAlive=false;
    this.playerPlacement=this.botsAlive+1;
    const killer=this.internals.find(b=>b.id===killerId);
    if(killer)killer.kills++;
    const ev:Extract<BrEvent,{type:'kill'}>={type:'kill',
      killerId:killerId??'zone',
      killerName:killer?.name??'The Dream Ring',victimId:'player',
      victimName:this.playerName,weaponId:killer?.weaponId??'zone',
      placement:this.playerPlacement,atSec:this.elapsedSec};
    this.feedLog.push(ev); this.pending.push(ev);
    this.pending.push({type:'player-placement',
      placement:this.playerPlacement,atSec:this.elapsedSec});
    this.checkWin();
    return this.playerPlacement;
  }

  private stepZone(dt:number,events:BrEvent[]){
    const next=this.phases[this.phaseIndex+1];
    this.phaseClock+=dt;
    if(!this.shrinking){
      if(next&&this.phaseClock>=next.waitSec){
        this.shrinking=true; this.phaseClock=0; this.phaseIndex++;
        const phase=this.phases[this.phaseIndex]!;
        this.zoneFrom={center:{...this.zone.center},radius:this.zone.radius};
        // New center stays inside the old ring (fair rotation).
        // Monument endgame: late rings centre on the tower / lake edge
        // so the final fight happens through the monument.
        if(this.zoneAnchor&&phase.radius<=12){
          this.zoneTo={radius:phase.radius,
            center:{...this.zoneAnchor}};
        }else{
          const a=this.rng()*Math.PI*2;
          const maxShift=Math.max(0,this.zone.radius-phase.radius)*0.7;
          const shift=maxShift*this.rng();
          this.zoneTo={radius:phase.radius,center:{
            x:this.zone.center.x+Math.cos(a)*shift,
            z:this.zone.center.z+Math.sin(a)*shift}};
        }
        this.zone.dps=phase.dps;
        events.push({type:'zone-phase',phase:this.phaseIndex+1,
          radius:phase.radius,dps:phase.dps,atSec:this.elapsedSec});
        for(const b of this.internals)if(b.alive)b.waypoint=this.zoneWaypoint(b);
      }
    }else{
      const phase=this.phases[this.phaseIndex]!;
      const k=clamp(this.phaseClock/phase.shrinkSec,0,1);
      this.zone.radius=this.zoneFrom.radius
        +(this.zoneTo.radius-this.zoneFrom.radius)*k;
      this.zone.center.x=this.zoneFrom.center.x
        +(this.zoneTo.center.x-this.zoneFrom.center.x)*k;
      this.zone.center.z=this.zoneFrom.center.z
        +(this.zoneTo.center.z-this.zoneFrom.center.z)*k;
      if(k>=1){this.shrinking=false; this.phaseClock=0}
    }
  }

  step(dtSec:number,player:{pos:{x:number;y?:number;z:number};alive:boolean}):
      BrStepResult{
    const dt=clamp(dtSec,0,0.25);
    const shots:BrShot[]=[]; const events:BrEvent[]=[...this.pending];
    this.pending=[];
    if(this.finished)return{shots,events,playerZoneDps:0};
    this.elapsedSec+=dt;
    if(player.alive!==this.playerAlive&&!player.alive)
      this.notifyPlayerDeath();
    this.stepZone(dt,events);
    const tune=BOT_DIFFICULTY[this.difficulty];
    const aggro=tune.aggroRange+6;

    for(const bot of this.internals){
      if(!bot.alive)continue;
      // Zone damage + shield regen (player-mirrored 4s / 26-per-sec rule).
      const dz=Math.hypot(bot.pos.x-this.zone.center.x,
        bot.pos.z-this.zone.center.z);
      if(dz>this.zone.radius&&this.zone.dps>0){
        this.applyDamage(bot,this.zone.dps*dt,
          {id:'zone',name:'The Dream Ring',weaponId:'zone'});
        if(!bot.alive)continue;
      }
      if(this.elapsedSec-bot.lastHurtSec>4&&bot.shield<BR_MAX_SHIELD)
        bot.shield=Math.min(BR_MAX_SHIELD,bot.shield+26*dt);

      // Target: nearest living opponent (bots fight each other), with a
      // grudge bonus for whoever shot them last.
      let target:{id:string;pos:{x:number;z:number};dist:number}|null=null;
      const covertAt=(pos:{x:number;y?:number;z:number})=>{
        if(!this.volumes.length)return false;
        const y=pos.y??0;
        return volumeEffects(this.volumes,{x:pos.x,y,z:pos.z},
          y+0.5,this.elapsedSec).covert;
      };
      const consider=(id:string,pos:{x:number;y?:number;z:number})=>{
        const dist=Math.hypot(pos.x-bot.pos.x,pos.z-bot.pos.z);
        if(dist>9&&covertAt(pos))return; // submerged = hidden
        const score=dist-(bot.lastAttackerId===id?9:0);
        if(dist<=aggro&&(!target||score<target.dist))
          target={id,pos,dist:score};
      };
      for(const other of this.internals)
        if(other!==bot&&other.alive)consider(other.id,other.pos);
      // Slight player bias: avatar bots notice the human dreamer.
      if(this.playerAlive&&!(Math.hypot(player.pos.x-bot.pos.x,
          player.pos.z-bot.pos.z)>9&&covertAt(player.pos))){
        const dist=Math.hypot(player.pos.x-bot.pos.x,
          player.pos.z-bot.pos.z)*0.85;
        const cur=target as {id:string;pos:{x:number;z:number};dist:number}|null;
        if(dist<=aggro&&(!cur||dist<cur.dist))
          target={id:'player',pos:player.pos,dist};
      }
      bot.targetId=target?.id??null;
      const realDist=target?Math.hypot(target.pos.x-bot.pos.x,
        target.pos.z-bot.pos.z):999;
      const outsideZone=dz>this.zone.radius-2;

      bot.stateMs+=dt*1000;
      const next=nextBotState({state:bot.state,
        healthFrac:(bot.health+bot.shield)/(BR_MAX_HEALTH+BR_MAX_SHIELD),
        distToTarget:target?realDist:999,stateMs:bot.stateMs,
        alerted:bot.lastAttackerId!==null
          &&this.elapsedSec-bot.lastHurtSec<6,
        aggroRange:aggro});
      if(next!==bot.state){
        bot.state=next; bot.stateMs=0;
        if(next==='engage')
          bot.shootMs=Math.max(bot.shootMs,tune.reactionMs);
        if(next==='strafe'&&this.rng()>0.5)
          bot.strafeDir=bot.strafeDir===1?-1:1;
      }

      // Movement: rotate into the ring first when caught outside it;
      // otherwise fight at weapon range / orbit / break away.
      const want=WEAPON_RANGE[bot.weaponId]??Math.min(24,Math.max(8,(WEAPONS.find(w=>w.id===bot.weaponId)?.effectiveRangeM??28)*0.45));
      let mx=0,mz=0,speed=tune.speed;
      const toward=(x:number,z:number)=>{
        const dx=x-bot.pos.x,dz2=z-bot.pos.z,d=Math.hypot(dx,dz2)||1;
        return{ux:dx/d,uz:dz2/d,d};
      };
      let pathNodeY:number|null=null;
      if(outsideZone||!target||realDist>26){
        // Follow the waypoint graph (lift rides, waterfall climb, lake
        // rotation); fall back to a zone point off-graph.
        let node=this.graph&&bot.pathIdx<bot.path.length
          ?nodeById(this.graph,bot.path[bot.pathIdx]!):undefined;
        if(node&&Math.hypot(node.x-bot.pos.x,node.z-bot.pos.z)<1.4
            &&Math.abs(node.y-bot.pos.y)<1.6){
          if(node.kind&&node.kind!==bot.lastNodeKind){
            if(node.kind==='lift')this.stats.liftRides++;
            if(node.kind==='lake')this.stats.lakeEntries++;
            if(node.kind==='high'||node.kind==='summit')
              this.stats.highGroundVisits++;
            if(node.kind==='door')this.stats.doorEntries++;
            if(node.kind==='bridge')this.stats.bridgeCrossings++;
            bot.lastNodeKind=node.kind;
          }
          bot.pathIdx++;
          node=bot.pathIdx<bot.path.length
            ?nodeById(this.graph!,bot.path[bot.pathIdx]!):undefined;
        }
        if(!node&&Math.hypot(bot.waypoint.x-bot.pos.x,
            bot.waypoint.z-bot.pos.z)<2.5)
          bot.waypoint=this.zoneWaypoint(bot);
        node=this.graph&&bot.pathIdx<bot.path.length
          ?nodeById(this.graph,bot.path[bot.pathIdx]!):undefined;
        const dest=node??bot.waypoint;
        const t=toward(dest.x,dest.z);
        mx=t.ux; mz=t.uz; speed*=outsideZone?1.25:0.95;
        if(node)pathNodeY=node.y;
        if(t.d<0.6){mx=0;mz=0} // riding the lift: hold position, rise
      }else{
        const t=toward(target.pos.x,target.pos.z);
        if(bot.state==='retreat'){mx=-t.ux;mz=-t.uz;speed*=1.3}
        else if(bot.state==='strafe'){
          const radial=clamp((realDist-want)/4,-1.4,1.4);
          mx=-t.uz*bot.strafeDir+t.ux*radial;
          mz=t.ux*bot.strafeDir+t.uz*radial;
          const m=Math.hypot(mx,mz)||1; mx/=m; mz/=m; speed*=0.9;
        }else if(bot.state==='cover'){
          mx=-t.uz*bot.strafeDir-t.ux*0.4;
          mz=t.ux*bot.strafeDir-t.uz*0.4;
          const m=Math.hypot(mx,mz)||1; mx/=m; mz/=m;
        }else{ // engage / patrol-with-target: close to weapon range
          if(realDist>want+1.5){mx=t.ux;mz=t.uz}
          else if(realDist<want-4){mx=-t.ux;mz=-t.uz;speed*=0.7}
        }
      }
      // No wall-steer here: BR rotation is waypoint-graph pathing and
      // a tangential combat steer measurably broke monument use
      // (bots orbited the tower instead of entering/riding). Combat
      // movement slides along solids via the swept move below.
      // Swept substep movement: a lag frame must not tunnel a bot
      // through a thin wall/gate (endpoint resolve popped it out the
      // far side). Knockback below joins the same swept delta.
      let moveDx=mx*speed*dt,moveDz=mz*speed*dt;
      if(pathNodeY!==null){
        // vertical travel along the graph edge (lift / climb / descent)
        const dy=pathNodeY-bot.pos.y;
        const maxStep=(Math.abs(dy)>2?1.15:3.2)*dt;
        bot.pos.y+=Math.max(-maxStep*2.2,Math.min(maxStep,dy));
      }else if(this.solids.length){
        const g=groundHeightAt(bot.pos.x,bot.pos.z,bot.pos.y+0.4,
          this.solids,this.terrainFn);
        if(bot.pos.y>g+0.05)bot.pos.y=Math.max(g,bot.pos.y-9*dt);
        else if(g>bot.pos.y&&g-bot.pos.y<=0.95)bot.pos.y=g;
      }
      if(this.volumes.length){
        const fx=volumeEffects(this.volumes,bot.pos,bot.pos.y+0.5,
          this.elapsedSec);
        const volDps=fx.dps+fx.drainDps;
        if(volDps>0){
          this.applyDamage(bot,volDps*dt,
            {id:'zone',name:'The Monument',weaponId:'zone'});
          if(!bot.alive)continue;
        }
        moveDx+=fx.knockback.x*dt*2.2;
        moveDz+=fx.knockback.z*dt*2.2;
        if(fx.liftVel>0)bot.pos.y+=fx.liftVel*dt*0.55;
        if(fx.gravityAccel>0)bot.pos.y+=2.6*dt; // gravity pulse ride
      }
      if(this.solids.length)moveCircle(bot.pos,moveDx,moveDz,0.45,
        bot.pos.y,this.solids);
      else{bot.pos.x+=moveDx;bot.pos.z+=moveDz}
      const r=Math.hypot(bot.pos.x,bot.pos.z),maxR=this.arenaRadius-1;
      if(r>maxR){bot.pos.x*=maxR/r;bot.pos.z*=maxR/r;
        // arena clamp can shove a bot back into a perimeter solid
        if(this.solids.length)
          resolveCircle(bot.pos,0.45,bot.pos.y,this.solids)}

      // Fire: telegraphed cadence from the difficulty table; hit chance
      // falls with distance and difficulty spread. Bot-vs-bot resolves
      // here; player shots are emitted for Game's cover check.
      const targetY=target?.id==='player'?(player.pos.y??0)
        :this.internals.find(b=>b.id===target?.id)?.pos.y??0;
      const losClear=!target||!this.solids.length||!segmentBlocked(
        {x:bot.pos.x,y:bot.pos.y+1.34,z:bot.pos.z},
        {x:target.pos.x,y:targetY+1.25,z:target.pos.z},this.solids);
      const canFire=!!target&&!outsideZone&&losClear
        &&(bot.state==='engage'||bot.state==='strafe')&&realDist<42;
      if(canFire){
        bot.shootMs-=dt*1000;
        if(bot.shootMs<=0){
          bot.shootMs=tune.fireIntervalMs*0.42*(0.8+this.rng()*0.5);
          const weapon=WEAPONS.find(w=>w.id===bot.weaponId)??WEAPONS[0]!;
          const pHit=clamp((0.8-realDist*0.014)/tune.spread,0.2,0.8);
          const hit=this.rng()<pHit;
          // Near-player damage (pellet weapons partially connect, lance
          // capped so it never one-shots shield+health), difficulty-scaled.
          const dmg=Math.min(weapon.dmg*weapon.pellets,46)*0.9
            *(0.75+this.rng()*0.5)*(tune.damage/7);
          const from={x:bot.pos.x,y:bot.pos.y+1.34,z:bot.pos.z};
          const to={x:target!.pos.x,y:targetY+1.25,z:target!.pos.z};
          if(target!.id==='player'){
            shots.push({fromId:bot.id,from,to,targetId:'player',
              damage:hit?dmg:0,hit,weaponId:bot.weaponId});
          }else{
            shots.push({fromId:bot.id,from,to,targetId:target!.id,
              damage:0,hit,weaponId:bot.weaponId});
            if(hit){
              const victim=this.internals.find(b=>b.id===target!.id);
              if(victim)this.applyDamage(victim,dmg,
                {id:bot.id,name:bot.name,weaponId:bot.weaponId});
            }
          }
        }
      }
    }
    // Separation: avatar bots never stack into one capsule.
    const alive=this.internals.filter(b=>b.alive);
    for(let i=0;i<alive.length;i++)for(let j=i+1;j<alive.length;j++){
      const a=alive[i]!,b=alive[j]!;
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z;
      const d=Math.hypot(dx,dz);
      if(d>0.001&&d<1.3){
        const push=(1.3-d)/2,ux=dx/d,uz=dz/d;
        a.pos.x-=ux*push;a.pos.z-=uz*push;
        b.pos.x+=ux*push;b.pos.z+=uz*push;
      }
    }
    if(this.solids.length)for(const b of alive)
      resolveCircle(b.pos,0.45,b.pos.y,this.solids);
    events.push(...this.pending); this.pending=[];
    const playerDz=Math.hypot(player.pos.x-this.zone.center.x,
      player.pos.z-this.zone.center.z);
    return{shots,events,
      playerZoneDps:this.playerAlive&&playerDz>this.zone.radius
        ?this.zone.dps:0};
  }
}

// ---------------------------------------------------------------------------
// Three wrapper — Dummies-shaped so Game.ts swaps modes with a small diff.
// ---------------------------------------------------------------------------
interface BrMesh{group:THREE.Group;hit:THREE.Mesh;bar:THREE.Mesh;
  barBg:THREE.Mesh;telegraph:THREE.Mesh;bot:BrCombatant;deadMs:number;
  prevX:number;prevZ:number;gaitPhase:number;
  prevShootMs:number;prevHealth:number}
export class BrBots{
  group=new THREE.Group();
  hitMeshes:THREE.Object3D[]=[];
  readonly match:BrMatch;
  private meshes:BrMesh[]=[];
  private slowFactor=1;
  private decoy:THREE.Vector3|null=null;
  private playerAliveFlag=true;
  /** Events from the most recent update (kill feed / zone / win) for HUD. */
  lastEvents:BrEvent[]=[];
  lastPlayerZoneDps=0;
  constructor(cfg:BrConfig={}){
    this.match=new BrMatch(cfg);
    for(const bot of this.match.bots){
      const group=operatorMesh(operatorById(bot.operatorId));
      group.position.set(bot.pos.x,0,bot.pos.z);
      const hit=new THREE.Mesh(
        new THREE.CapsuleGeometry(0.46,1.15,4,10),
        new THREE.MeshBasicMaterial({visible:false}));
      hit.position.y=1.05; hit.userData.brId=bot.id; group.add(hit);
      const barBg=new THREE.Mesh(new THREE.PlaneGeometry(0.95,0.11),
        new THREE.MeshBasicMaterial({color:'#0d0524',transparent:true,
          opacity:0.75,depthTest:false}));
      barBg.position.y=2.62; barBg.renderOrder=9; group.add(barBg);
      const bar=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.07),
        new THREE.MeshBasicMaterial({color:'#22d3ee',depthTest:false}));
      bar.position.set(0,2.62,0.01); bar.renderOrder=10; group.add(bar);
      const telegraph=new THREE.Mesh(new THREE.SphereGeometry(0.09,10,10),
        new THREE.MeshBasicMaterial({color:'#ff2d95'}));
      telegraph.position.set(0.14,1.34,0.95); telegraph.visible=false;
      group.add(telegraph);
      this.meshes.push({group,hit,bar,barBg,telegraph,bot,deadMs:0,
        prevX:bot.pos.x,prevZ:bot.pos.z,gaitPhase:0,
        prevShootMs:bot.shootMs,prevHealth:bot.health+bot.shield});
      this.hitMeshes.push(hit); this.group.add(group);
    }
  }
  setSlowFactor(f:number){this.slowFactor=clamp(f,0.05,1.5)}
  /** Game owns player health: call on death so placement locks and bots
   *  stop hunting the corpse (they finish the match for spectating). */
  setPlayerDead(killerId?:string){
    this.playerAliveFlag=false;
    return this.match.notifyPlayerDeath(killerId);
  }
  /** Echo decoy: bots hunt the decoy instead of the player; shots at it
   *  carry damage 0 (mirrors Dummies.setDecoy). null clears. */
  setDecoy(pos:THREE.Vector3|null){this.decoy=pos?pos.clone():null}
  /** 0.17 gravity grenade: drag living bots toward a point for one
   *  tick (mirrors Dummies.pullToward). */
  pullToward(center:{x:number;z:number},radiusM:number,
      strengthMps:number,dtSec:number){
    for(const b of this.match.bots){
      if(!b.alive)continue;
      const dx=center.x-b.pos.x,dz=center.z-b.pos.z;
      const dist=Math.hypot(dx,dz);
      if(dist<0.4||dist>radiusM)continue;
      const step=Math.min(dist-0.4,
        strengthMps*(1-dist/radiusM*0.5)*dtSec);
      b.pos.x+=dx/dist*step;b.pos.z+=dz/dist*step;
    }
  }
  get aliveCount(){return this.match.botsAlive}
  get totalCount(){return this.match.bots.length}
  get kills(){return this.match.bots.filter(b=>!b.alive).length}
  positions():THREE.Vector3[]{
    return this.match.bots.filter(b=>b.alive)
      .map(b=>new THREE.Vector3(b.pos.x,b.pos.y,b.pos.z));
  }
  isAlive(hitMesh:THREE.Object3D):boolean{
    const bot=this.match.botById(hitMesh.userData.brId as string);
    return !!bot&&bot.alive;
  }
  /** Mila god mode: half the bot's health+shield pool, pre-divided
   *  by the headshot x2 — exactly two hits kill. */
  twoHitAmount(headshot:boolean):number{
    return Math.max(1,((BR_MAX_HEALTH+BR_MAX_SHIELD)/2)/(headshot?2:1));
  }
  /** Player shot into a bot; true on kill (placement via match/killFeed). */
  damage(hitMesh:THREE.Object3D,amount:number,headshot:boolean,
    weaponId?:string):boolean{
    return this.match.damageBot(hitMesh.userData.brId as string,amount,
      {headshot,weaponId}).killed;
  }
  update(dt:number,_t:number,playerPos:THREE.Vector3,
    camera:THREE.Camera,playerFeetY=0):BrShot[]{
    const target=this.decoy??playerPos;
    const result=this.match.step(dt*this.slowFactor,
      {pos:{x:target.x,y:this.decoy?0:playerFeetY,z:target.z},
       alive:this.playerAliveFlag});
    this.lastEvents=result.events;
    this.lastPlayerZoneDps=this.decoy?0:result.playerZoneDps;
    const tune=BOT_DIFFICULTY.standard;
    for(const m of this.meshes){
      const bot=m.bot;
      if(!bot.alive){
        m.deadMs+=dt*1000;
        animateOperator(m.group,{speed:0,phase:m.gaitPhase,t:_t,dt,dead:true});
        if(m.deadMs>2600)m.group.visible=false;
        m.bar.visible=m.barBg.visible=m.telegraph.visible=false;
        continue;
      }
      const spd=dt>0?Math.hypot(bot.pos.x-m.prevX,bot.pos.z-m.prevZ)/dt:0;
      m.prevX=bot.pos.x;m.prevZ=bot.pos.z;
      m.gaitPhase+=dt*(2.2+spd*1.9);
      m.group.position.set(bot.pos.x,
        bot.pos.y+Math.abs(Math.sin(m.gaitPhase))*0.05
          *Math.min(1,spd/3),bot.pos.z);
      if(bot.health+bot.shield<m.prevHealth-0.01)operatorHit(m.group);
      m.prevHealth=bot.health+bot.shield;
      if(bot.shootMs>m.prevShootMs+1&&bot.targetId)operatorFire(m.group);
      m.prevShootMs=bot.shootMs;
      animateOperator(m.group,{speed:spd,phase:m.gaitPhase,t:_t,dt,
        aiming:!!bot.targetId,crouch:bot.state==='cover'?1:0});
      const targetBot=bot.targetId&&bot.targetId!=='player'
        ?this.match.botById(bot.targetId):null;
      const face=targetBot?targetBot.pos
        :bot.targetId==='player'?{x:target.x,z:target.z}:null;
      if(face)m.group.rotation.y=Math.atan2(face.x-bot.pos.x,
        face.z-bot.pos.z);
      const frac=clamp((bot.health+bot.shield)
        /(BR_MAX_HEALTH+BR_MAX_SHIELD),0,1);
      m.bar.scale.x=Math.max(0.001,frac);
      m.bar.position.x=-(1-frac)*0.45;
      (m.bar.material as THREE.MeshBasicMaterial).color.set(
        bot.shield>0?'#22d3ee':frac>0.25?'#78ffaa':'#ff2d95');
      m.barBg.lookAt(camera.position); m.bar.lookAt(camera.position);
      m.telegraph.visible=!!bot.targetId&&bot.shootMs<tune.telegraphMs
        &&(bot.state==='engage'||bot.state==='strafe');
    }
    if(this.decoy)for(const s of result.shots)
      if(s.targetId==='player')s.damage=0;
    return result.shots;
  }
  dispose(){
    this.group.traverse(o=>{
      if(o instanceof THREE.Mesh){
        o.geometry.dispose();
        const m=o.material as THREE.Material|THREE.Material[];
        (Array.isArray(m)?m:[m]).forEach(x=>x.dispose());
      }
    });
    this.group.clear(); this.meshes=[]; this.hitMeshes=[];
  }
}
