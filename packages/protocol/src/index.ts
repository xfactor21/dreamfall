/** Wire types shared client/server. Colyseus schemas land here in Phase 4;
 *  until then these plain types keep the net/ interface honest. */
export interface InputFrame{tick:number;moveX:number;moveY:number;lookX:number;lookY:number;
  buttons:{fire:boolean;ads:boolean;jump:boolean;sprint:boolean;dash:boolean;slide:boolean;grenade:boolean;melee:boolean;ability:boolean;dreamweaveWall:boolean;dreamweaveRamp:boolean;reload:boolean}}
export type ClientMessage={type:'join';name:string;operatorId:string}|{type:'input';frame:InputFrame}|{type:'leave'};
export type ServerMessage={type:'welcome';playerId:string;tickHz:number}|{type:'snapshot';tick:number;players:unknown[]}|{type:'error';message:string};
export const emptyInput=(tick=0):InputFrame=>({tick,moveX:0,moveY:0,lookX:0,lookY:0,buttons:{fire:false,ads:false,jump:false,sprint:false,dash:false,slide:false,grenade:false,melee:false,ability:false,dreamweaveWall:false,dreamweaveRamp:false,reload:false}});

/** Private-room multiplayer (mega upgrade addition): web + Electron exe
 *  connect to the same lightweight relay server. Room code only — no
 *  public matchmaking. Server owns health/kills/respawn/bots; clients
 *  send movement state + shot rays (private-test trust model, honest). */
export interface MpPlayerState{
  id:string;name:string;operatorId:string;bot:boolean;connected:boolean;
  x:number;y:number;z:number;yaw:number;pitch:number;
  health:number;shield:number;alive:boolean;
  weaponIndex:number;firing:boolean;kills:number;deaths:number;
}
export type MpRoomMode='arena'|'campaign';
/** Campaign co-op relay payloads (host-authoritative: host client runs
 *  the director + enemy AI, guests replicate enemies/objectives from
 *  'world' snapshots and send damage/objective intents back). The room
 *  server only relays these between humans in a campaign room. */
export interface CoopEnemyState{i:number;x:number;y:number;z:number;
  yaw:number;health:number;maxHealth:number;dead:boolean;
  /** Spawn info so guests can materialize host summons (Queen/Hatter/
   *  boss-phase adds) that never came from director placements. */
  enemyId?:string;scale?:number;boss?:boolean;queenRound?:number}
export type CoopPayload=
  |{kind:'world';chapterId:number;epoch:number;sectionIndex:number;
     phaseIndex:number;triggered:boolean;wavesSpawned:number[];
     finished:boolean;checkpoint:{x:number;y:number;z:number};
     alive:number;totalSpawned:number;shardsCollected:number;
     shardVisible:boolean[];objectiveHits:number;resonantKills:number;
     holdSec:number;elapsedSec:number;kills:number;enemies:CoopEnemyState[]}
  |{kind:'damage';enemy:number;amount:number;headshot:boolean;
     resonant?:boolean}
  |{kind:'aoe';x:number;z:number;radius:number;amount:number}
  |{kind:'objective-hit';target:string;key:string;onBeat:boolean;inChamber:boolean}
  |{kind:'shard';index:number}
  |{kind:'hurt';toId:string;amount:number;
     from:{x:number;y:number;z:number}}
  |{kind:'finish';chapterId:number}
  |{kind:'hello'};
export type MpClientMessage=
  |{type:'create';name:string;operatorId:string;worldId:string;target:number;
     mode?:MpRoomMode;chapterId?:number;
     /** Client-shown code: server honors it if valid+free so the code
      *  the host already sees (and may have shared) stays the room code. */
     code?:string}
  |{type:'join';code:string;name:string;operatorId:string}
  |{type:'rejoin';code:string;playerId:string;token:string}
  |{type:'state';x:number;y:number;z:number;yaw:number;pitch:number;
     weaponIndex:number;firing:boolean;
     /** Campaign co-op: health is client-owned (local respawn at the
      *  shared checkpoint); teleport marks a respawn/section jump the
      *  speed clamp must not smear across the map. */
     health?:number;shield?:number;alive?:boolean;teleport?:boolean}
  |{type:'coop';payload:CoopPayload}
  |{type:'shot';from:{x:number;y:number;z:number};
     dir:{x:number;y:number;z:number};weaponIndex:number;damage:number}
  |{type:'ping';t:number}
  |{type:'leave'};
export type MpServerMessage=
  |{type:'welcome';code:string;playerId:string;token:string;worldId:string;
     host:boolean;target:number;players:MpPlayerState[];
     mode?:MpRoomMode;chapterId?:number}
  |{type:'coop';fromId:string;payload:CoopPayload}
  |{type:'snapshot';tick:number;players:MpPlayerState[]}
  |{type:'event';kind:'join'|'leave'|'kill'|'respawn'|'hit';
     text:string;fromId?:string;toId?:string;
     from?:{x:number;y:number;z:number};to?:{x:number;y:number;z:number}}
  |{type:'pong';t:number}
  |{type:'error';message:string};
