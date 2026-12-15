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
export type MpClientMessage=
  |{type:'create';name:string;operatorId:string;worldId:string;target:number}
  |{type:'join';code:string;name:string;operatorId:string}
  |{type:'rejoin';code:string;playerId:string;token:string}
  |{type:'state';x:number;y:number;z:number;yaw:number;pitch:number;
     weaponIndex:number;firing:boolean}
  |{type:'shot';from:{x:number;y:number;z:number};
     dir:{x:number;y:number;z:number};weaponIndex:number;damage:number}
  |{type:'ping';t:number}
  |{type:'leave'};
export type MpServerMessage=
  |{type:'welcome';code:string;playerId:string;token:string;worldId:string;
     host:boolean;target:number;players:MpPlayerState[]}
  |{type:'snapshot';tick:number;players:MpPlayerState[]}
  |{type:'event';kind:'join'|'leave'|'kill'|'respawn'|'hit';
     text:string;fromId?:string;toId?:string;
     from?:{x:number;y:number;z:number};to?:{x:number;y:number;z:number}}
  |{type:'pong';t:number}
  |{type:'error';message:string};
