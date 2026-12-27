/** Wire types shared client/server. Colyseus schemas land here in Phase 4;
 *  until then these plain types keep the net/ interface honest. */
export interface InputFrame{tick:number;moveX:number;moveY:number;lookX:number;lookY:number;
  buttons:{fire:boolean;ads:boolean;jump:boolean;sprint:boolean;dash:boolean;slide:boolean;grenade:boolean;melee:boolean;ability:boolean;reload:boolean}}
export type ClientMessage={type:'join';name:string;operatorId:string}|{type:'input';frame:InputFrame}|{type:'leave'};
export type ServerMessage={type:'welcome';playerId:string;tickHz:number}|{type:'snapshot';tick:number;players:unknown[]}|{type:'error';message:string};
export const emptyInput=(tick=0):InputFrame=>({tick,moveX:0,moveY:0,lookX:0,lookY:0,buttons:{fire:false,ads:false,jump:false,sprint:false,dash:false,slide:false,grenade:false,melee:false,ability:false,reload:false}});

/** Wire protocol version (0.24.21). Client sends it on create/join/
 *  rejoin; server echoes it in welcome + /health and rejects a
 *  mismatched NEWER client with a plain update message instead of
 *  silently dropping payload kinds it does not know. Old clients
 *  (no field) are still accepted. Bump when CoopPayload kinds or
 *  message shapes change. */
export const MP_PROTOCOL=2;
/** Every co-op payload kind the relay must pass through. Server
 *  imports this list — a hand-copied allowlist in the server dropped
 *  destructible/relic/queen/cinematic kinds silently (Dec 27 audit). */
export const COOP_KINDS=['world','damage','aoe','destructible',
  'destructible-down','relic-claim','relic','queen-attack',
  'queen-state','cinematic','objective-hit','shard','hurt',
  'finish','hello'] as const;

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
  /** Guest destructible/grenade AoE intent: host applies real
   *  falloff (peak at centre -> minAmount at rim), never flat. */
  |{kind:'aoe';x:number;z:number;radius:number;amount:number;
     minAmount?:number}
  /** Guest shot a destructible: host owns its state, broadcasts
   *  destructible-down so every client drops the same prop. */
  |{kind:'destructible';id:string;amount:number}
  |{kind:'destructible-down';id:string}
  /** 0.24.15 SEC-2 relic shrine: guest claim -> host party grant. */
  |{kind:'relic-claim';relicId:string}
  |{kind:'relic';relicId:string}
  /** Queen hazards are host-simulated; attack + state relay so
   *  guests see/dodge/take the same hazards locally. */
  |{kind:'queen-attack';attackId:string;round:number;damage:number;
     queen:{x:number;y:number;z:number}}
  |{kind:'queen-state';state:'stagger'|'cage-notch'|'clear'|'cage-open';
     notches?:number}
  /** Cinematic sync: host play/skip drives guests (no fall-behind). */
  |{kind:'cinematic';shot:string;action:'play'|'skip'}
  |{kind:'objective-hit';target:string;key:string;onBeat:boolean;inChamber:boolean}
  |{kind:'shard';index:number}
  |{kind:'hurt';toId:string;amount:number;
     from:{x:number;y:number;z:number}}
  |{kind:'finish';chapterId:number}
  |{kind:'hello'};
export type MpClientMessage=
  |{type:'create';name:string;operatorId:string;worldId:string;target:number;
     mode?:MpRoomMode;chapterId?:number;protocol?:number;
     /** Client-shown code: server honors it if valid+free so the code
      *  the host already sees (and may have shared) stays the room code. */
     code?:string}
  |{type:'join';code:string;name:string;operatorId:string;protocol?:number}
  |{type:'rejoin';code:string;playerId:string;token:string;protocol?:number}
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
     mode?:MpRoomMode;chapterId?:number;protocol?:number;
     serverVersion?:string}
  |{type:'coop';fromId:string;payload:CoopPayload}
  |{type:'snapshot';tick:number;players:MpPlayerState[]}
  |{type:'event';kind:'join'|'leave'|'kill'|'respawn'|'hit';
     text:string;fromId?:string;toId?:string;
     from?:{x:number;y:number;z:number};to?:{x:number;y:number;z:number}}
  |{type:'pong';t:number}
  |{type:'error';message:string};
