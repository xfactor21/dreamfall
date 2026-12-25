import type {MpPlayerState,MpRoomMode} from '@dreamfall/protocol';

/** Private-room match logic (pure, unit-tested; transport in index.ts).
 *  Bots fill empty slots to the room target. Server owns health, shield,
 *  kills, deaths, respawn and bot AI; human movement is client-reported
 *  with a speed clamp (private-test trust model — room code only, no
 *  public matchmaking, no anti-cheat claim). */
export interface RoomPlayer extends MpPlayerState{
  token:string;lastSeenMs:number;respawnAtMs:number;
  botShootMs:number;botStrafe:1|-1;lastHurtMs:number;
}
const BOT_NAMES=['xVoidQueen','GearGremlin','BeatDrop99','NullPointer',
  'SporeLord','ClockBlocked','DreamDasher','MonoNoAware','KeytarHeroine',
  'RoyalFlushX','WakeSurfer','NightmareFuel'];
const BOT_SKINS=['void','clock','burrow','mono','keytar','nightmare',
  'rookie','royal','singer','surfer','host','ego'];
const CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const makeRoomCode=(rand:()=>number=Math.random)=>
  Array.from({length:6},()=>CODE_CHARS[Math.floor(rand()*CODE_CHARS.length)]).join('');
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
const finite=(v:number,f=0)=>Number.isFinite(v)?v:f;

export interface RoomEvent{kind:'join'|'leave'|'kill'|'respawn'|'hit';
  text:string;fromId?:string;toId?:string;
  from?:{x:number;y:number;z:number};to?:{x:number;y:number;z:number}}

export class Room{
  readonly code:string;
  readonly worldId:string;
  readonly target:number;
  /** arena = server bots + friendly fire; campaign = co-op relay,
   *  no bots, no friendly fire, host client authoritative. */
  readonly mode:MpRoomMode;
  readonly chapterId:number;
  players:RoomPlayer[]=[];
  tick=0;
  private seq=0;
  private rand:()=>number;
  constructor(code:string,worldId='clock',target=8,rand=Math.random,
      mode:MpRoomMode='arena',chapterId=1){
    this.code=code;this.worldId=worldId;this.mode=mode;
    this.chapterId=clamp(Math.floor(chapterId)||1,1,6);
    this.target=mode==='campaign'
      ?clamp(Math.floor(target)||4,2,4)
      :clamp(Math.floor(target)||8,2,12);
    this.rand=rand;
  }
  private spawnPoint(i:number){
    const a=(i/Math.max(1,this.target))*Math.PI*2+this.rand()*0.4;
    return{x:Math.cos(a)*26,z:Math.sin(a)*26};
  }
  private newPlayer(name:string,operatorId:string,bot:boolean):RoomPlayer{
    const i=this.seq++;
    const sp=this.spawnPoint(i);
    return{id:bot?`bot-${i}`:`p-${i}`,name:name.slice(0,24)||'Dreamer',
      operatorId,bot,connected:true,
      x:sp.x,y:0,z:sp.z,yaw:Math.atan2(-sp.x,-sp.z),pitch:0,
      health:100,shield:100,alive:true,weaponIndex:i%4,firing:false,
      kills:0,deaths:0,
      token:bot?'':makeRoomCode(this.rand)+makeRoomCode(this.rand),
      lastSeenMs:Date.now(),respawnAtMs:0,
      botShootMs:1200+this.rand()*1600,
      botStrafe:this.rand()>0.5?1:-1,lastHurtMs:0};
  }
  get humans(){return this.players.filter(p=>!p.bot)}
  get hostId(){return this.humans.find(p=>p.connected)?.id??null}
  /** Bots fill to target; extra bots leave when humans join. */
  private fillBots(){
    if(this.mode==='campaign')return; // co-op: humans only, no fill
    const humans=this.humans.length;
    const wantBots=Math.max(0,this.target-humans);
    let bots=this.players.filter(p=>p.bot);
    while(bots.length<wantBots){
      const n=bots.length;
      const bot=this.newPlayer(BOT_NAMES[n%BOT_NAMES.length]!,
        BOT_SKINS[n%BOT_SKINS.length]!,true);
      this.players.push(bot);bots.push(bot);
    }
    while(bots.length>wantBots){
      const bot=bots.pop()!;
      this.players=this.players.filter(p=>p!==bot);
    }
  }
  join(name:string,operatorId:string):RoomPlayer{
    const cap=this.mode==='campaign'?4:12;
    if(this.humans.length>=cap)
      throw new Error(`Room is full (${cap} dreamers)`);
    const player=this.newPlayer(name,operatorId,false);
    this.players.push(player);
    this.fillBots();
    return player;
  }
  /** Reconnect with the issued token: same slot, score kept. */
  rejoin(playerId:string,token:string):RoomPlayer|null{
    const p=this.players.find(x=>x.id===playerId&&!x.bot);
    if(!p||!token||p.token!==token)return null;
    p.connected=true;p.lastSeenMs=Date.now();
    return p;
  }
  disconnect(playerId:string){
    const p=this.players.find(x=>x.id===playerId);
    if(p){p.connected=false;p.firing=false;p.lastSeenMs=Date.now()}
  }
  leave(playerId:string){
    this.players=this.players.filter(p=>p.id!==playerId);
    this.fillBots();
  }
  /** Drop humans disconnected >90s (slot freed, bot refills). */
  prune(nowMs:number){
    const before=this.players.length;
    this.players=this.players.filter(p=>
      p.bot||p.connected||nowMs-p.lastSeenMs<90_000);
    if(this.players.length!==before)this.fillBots();
  }
  /** Client movement state with sanity clamps (speed/teleport guard). */
  applyState(playerId:string,s:{x:number;y:number;z:number;yaw:number;
      pitch:number;weaponIndex:number;firing:boolean;
      health?:number;shield?:number;alive?:boolean;teleport?:boolean},
      dtSec=0.1){
    const p=this.players.find(x=>x.id===playerId&&!x.bot);
    if(!p)return;
    if(this.mode==='campaign'){
      // Client-owned vitals (local checkpoint respawn); mirror for
      // remote nameplates only.
      if(s.health!==undefined)p.health=clamp(finite(s.health,100),0,100);
      if(s.shield!==undefined)p.shield=clamp(finite(s.shield,100),0,100);
      if(s.alive!==undefined)p.alive=!!s.alive;
    }else if(!p.alive)return;
    // Campaign maps run z +65..-76 (Wonderland), wider than the arena.
    const bx=this.mode==='campaign'?52:44,bzLo=this.mode==='campaign'?-92:-44,
      bzHi=this.mode==='campaign'?82:44;
    const nx=clamp(finite(s.x,p.x),-bx,bx),nz=clamp(finite(s.z,p.z),bzLo,bzHi);
    const dist=Math.hypot(nx-p.x,nz-p.z);
    const maxStep=22*Math.max(dtSec,0.05)+1.5; // sprint/dash headroom
    if(s.teleport&&this.mode==='campaign'){p.x=nx;p.z=nz}
    else if(dist>maxStep&&dist>0){
      p.x+=(nx-p.x)/dist*maxStep;p.z+=(nz-p.z)/dist*maxStep;
    }else{p.x=nx;p.z=nz}
    p.y=clamp(finite(s.y,0),-2,16);
    p.yaw=finite(s.yaw,p.yaw);p.pitch=clamp(finite(s.pitch,0),-1.5,1.5);
    p.weaponIndex=clamp(Math.floor(s.weaponIndex)||0,0,31);
    p.firing=!!s.firing;p.lastSeenMs=Date.now();
  }
  private damage(victim:RoomPlayer,amount:number,attacker:RoomPlayer|null,
      nowMs:number,events:RoomEvent[]){
    if(!victim.alive||amount<=0)return;
    const absorbed=Math.min(victim.shield,amount);
    victim.shield-=absorbed;victim.health-=amount-absorbed;
    victim.lastHurtMs=nowMs;
    if(victim.health<=0){
      victim.health=0;victim.alive=false;victim.deaths++;
      victim.firing=false;victim.respawnAtMs=nowMs+3000;
      if(attacker&&attacker!==victim)attacker.kills++;
      events.push({kind:'kill',fromId:attacker?.id,toId:victim.id,
        text:`${attacker?.name??'The Dream'} ✕ ${victim.name}`});
    }
  }
  /** Server-resolved shot: ray vs combatant capsules (approx spheres at
   *  chest/head). Returns events; damage capped per shot. */
  applyShot(shooterId:string,from:{x:number;y:number;z:number},
      dir:{x:number;y:number;z:number},damage:number,nowMs=Date.now()):RoomEvent[]{
    if(this.mode==='campaign')return[]; // co-op: no friendly fire
    const shooter=this.players.find(p=>p.id===shooterId);
    if(!shooter||!shooter.alive)return[];
    const len=Math.hypot(dir.x,dir.y,dir.z)||1;
    const d={x:dir.x/len,y:dir.y/len,z:dir.z/len};
    let best:RoomPlayer|null=null,bestT=140,bestHead=false;
    for(const p of this.players){
      if(p===shooter||!p.alive)continue;
      for(const [cy,r,head] of [[1.05,0.62,false],[1.68,0.34,true]] as const){
        const cx=p.x-from.x,cz=p.z-from.z,cyv=p.y+cy-from.y;
        const t=cx*d.x+cyv*d.y+cz*d.z;
        if(t<0.5||t>bestT)continue;
        const px=from.x+d.x*t-p.x,py=from.y+d.y*t-(p.y+cy),
          pz=from.z+d.z*t-p.z;
        if(Math.hypot(px,py,pz)<=r){best=p;bestT=t;bestHead=head}
      }
    }
    const events:RoomEvent[]=[];
    const end=best?{x:best.x,y:best.y+1.2,z:best.z}
      :{x:from.x+d.x*60,y:from.y+d.y*60,z:from.z+d.z*60};
    events.push({kind:'hit',fromId:shooter.id,toId:best?.id,
      text:'',from:{...from},to:end});
    if(best)this.damage(best,
      clamp(finite(damage,20),1,90)*(bestHead?1.8:1),shooter,nowMs,events);
    return events;
  }
  /** Bot AI + respawns + shield regen. Call at ~10 Hz. */
  step(dtSec:number,nowMs=Date.now()):RoomEvent[]{
    this.tick++;
    const events:RoomEvent[]=[];
    if(this.mode==='campaign')return events; // host client simulates
    for(const p of this.players){
      if(!p.alive&&nowMs>=p.respawnAtMs){
        const sp=this.spawnPoint(this.seq++);
        p.x=sp.x;p.z=sp.z;p.y=0;p.health=100;p.shield=100;p.alive=true;
        events.push({kind:'respawn',toId:p.id,text:`${p.name} respawned`});
      }
      if(p.alive&&nowMs-p.lastHurtMs>4000&&p.shield<100)
        p.shield=Math.min(100,p.shield+24*dtSec);
    }
    for(const bot of this.players.filter(p=>p.bot&&p.alive)){
      let target:RoomPlayer|null=null,bestD=1e9;
      for(const p of this.players){
        if(p===bot||!p.alive)continue;
        const d=Math.hypot(p.x-bot.x,p.z-bot.z);
        if(d<bestD){bestD=d;target=p}
      }
      if(!target)continue;
      const dx=target.x-bot.x,dz=target.z-bot.z;
      const ux=dx/(bestD||1),uz=dz/(bestD||1);
      bot.yaw=Math.atan2(-dx,-dz);
      const want=13;
      let mx=0,mz=0;
      if(bestD>want+2){mx=ux;mz=uz}
      else if(bestD<want-5){mx=-ux;mz=-uz}
      else{mx=-uz*bot.botStrafe;mz=ux*bot.botStrafe;
        if(this.rand()<dtSec*0.25)bot.botStrafe=bot.botStrafe===1?-1:1}
      const speed=3.4;
      bot.x=clamp(bot.x+mx*speed*dtSec,-42,42);
      bot.z=clamp(bot.z+mz*speed*dtSec,-42,42);
      bot.firing=false;
      bot.botShootMs-=dtSec*1000;
      if(bestD<40&&bot.botShootMs<=0){
        bot.botShootMs=1500+this.rand()*1600;
        bot.firing=true;
        const hitChance=clamp(0.62-bestD*0.011,0.14,0.6);
        const from={x:bot.x,y:bot.y+1.4,z:bot.z};
        const to={x:target.x,y:target.y+1.2,z:target.z};
        events.push({kind:'hit',fromId:bot.id,toId:target.id,text:'',from,to});
        if(this.rand()<hitChance)
          this.damage(target,6+this.rand()*8,bot,nowMs,events);
      }
    }
    return events;
  }
  snapshot():MpPlayerState[]{
    return this.players.map(p=>({id:p.id,name:p.name,
      operatorId:p.operatorId,bot:p.bot,connected:p.connected,
      x:p.x,y:p.y,z:p.z,yaw:p.yaw,pitch:p.pitch,health:Math.round(p.health),
      shield:Math.round(p.shield),alive:p.alive,
      weaponIndex:p.weaponIndex,firing:p.firing,kills:p.kills,
      deaths:p.deaths}));
  }
}
export class RoomRegistry{
  rooms=new Map<string,Room>();
  create(worldId:string,target:number,desiredCode?:string,
      mode:MpRoomMode='arena',chapterId=1):Room{
    const want=(desiredCode??'').trim().toUpperCase();
    let code=/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(want)
      &&!this.rooms.has(want)?want:makeRoomCode();
    while(this.rooms.has(code))code=makeRoomCode();
    const room=new Room(code,worldId,target,Math.random,mode,chapterId);
    this.rooms.set(code,room);
    return room;
  }
  get(code:string){return this.rooms.get(code.trim().toUpperCase())}
  /** Remove empty rooms (no connected humans for a while). */
  prune(nowMs:number){
    for(const [code,room] of this.rooms){
      room.prune(nowMs);
      if(room.humans.length===0)this.rooms.delete(code);
    }
  }
}
