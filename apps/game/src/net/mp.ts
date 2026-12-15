import type {MpClientMessage,MpPlayerState,MpServerMessage}
  from '@dreamfall/protocol';

/** Private-room multiplayer client (web + Electron exe, same protocol).
 *  Auto-reconnects with the server-issued token (slot held 90s), queues
 *  the create/join intent, and surfaces snapshots/events to Game/App. */
export interface MpSession{
  code:string;playerId:string;token:string;worldId:string;
  host:boolean;target:number;serverUrl:string;
}
export type MpStatus='idle'|'connecting'|'connected'|'reconnecting'|'error';
export class MpClient{
  status:MpStatus='idle';
  session:MpSession|null=null;
  players:MpPlayerState[]=[];
  lastError='';
  pingMs=0;
  onSnapshot:((players:MpPlayerState[])=>void)|null=null;
  onEvent:((ev:Extract<MpServerMessage,{type:'event'}>)=>void)|null=null;
  onStatus:((status:MpStatus,session:MpSession|null)=>void)|null=null;
  private ws:WebSocket|null=null;
  private intent:MpClientMessage|null=null;
  private serverUrl='';
  private reconnectMs=800;
  private closedByUser=false;
  private pingTimer=0;

  private setStatus(s:MpStatus){this.status=s;this.onStatus?.(s,this.session)}
  connect(serverUrl:string,intent:MpClientMessage){
    this.serverUrl=normalizeWsUrl(serverUrl);
    this.intent=intent;this.closedByUser=false;
    this.open();
  }
  private open(){
    this.setStatus(this.session?'reconnecting':'connecting');
    let ws:WebSocket;
    try{ws=new WebSocket(this.serverUrl)}
    catch{this.lastError=`Bad server address: ${this.serverUrl}`;
      this.setStatus('error');return}
    this.ws=ws;
    ws.onopen=()=>{
      this.reconnectMs=800;
      if(this.session){
        this.sendRaw({type:'rejoin',code:this.session.code,
          playerId:this.session.playerId,token:this.session.token});
      }else if(this.intent)this.sendRaw(this.intent);
      clearInterval(this.pingTimer);
      this.pingTimer=setInterval(()=>
        this.sendRaw({type:'ping',t:performance.now()}),4000) as unknown as number;
    };
    ws.onmessage=(e)=>{
      let msg:MpServerMessage;
      try{msg=JSON.parse(String(e.data)) as MpServerMessage}catch{return}
      if(msg.type==='welcome'){
        this.session={code:msg.code,playerId:msg.playerId,token:msg.token,
          worldId:msg.worldId,host:msg.host,target:msg.target,
          serverUrl:this.serverUrl};
        this.players=msg.players;
        try{localStorage.setItem('dreamfall-mp-session',
          JSON.stringify(this.session))}catch{/* private mode */}
        this.setStatus('connected');
        this.onSnapshot?.(this.players);
      }else if(msg.type==='snapshot'){
        this.players=msg.players;this.onSnapshot?.(msg.players);
      }else if(msg.type==='event'){
        this.onEvent?.(msg);
      }else if(msg.type==='pong'){
        this.pingMs=Math.round(performance.now()-msg.t);
      }else if(msg.type==='error'){
        this.lastError=msg.message;
        if(!this.session)this.setStatus('error');
        this.onStatus?.(this.status,this.session);
      }
    };
    ws.onclose=()=>{
      clearInterval(this.pingTimer);
      if(this.closedByUser){this.setStatus('idle');return}
      this.setStatus('reconnecting');
      setTimeout(()=>{if(!this.closedByUser)this.open()},this.reconnectMs);
      this.reconnectMs=Math.min(6000,this.reconnectMs*1.7);
    };
    ws.onerror=()=>{try{ws.close()}catch{/* already closed */}};
  }
  private sendRaw(msg:MpClientMessage){
    if(this.ws?.readyState===WebSocket.OPEN)
      this.ws.send(JSON.stringify(msg));
  }
  sendState(s:Extract<MpClientMessage,{type:'state'}>){this.sendRaw(s)}
  sendShot(from:{x:number;y:number;z:number},
      dir:{x:number;y:number;z:number},weaponIndex:number,damage:number){
    this.sendRaw({type:'shot',from,dir,weaponIndex,damage});
  }
  leave(){
    this.closedByUser=true;
    this.sendRaw({type:'leave'});
    this.session=null;this.players=[];
    try{localStorage.removeItem('dreamfall-mp-session')}catch{/* ok */}
    try{this.ws?.close()}catch{/* ok */}
    this.setStatus('idle');
  }
  get connected(){return this.status==='connected'&&!!this.session}
}
/** Accept http(s)://, ws(s)://, or bare host:port; default same-origin. */
export function normalizeWsUrl(input:string):string{
  const raw=input.trim();
  if(!raw){
    if(typeof location!=='undefined'&&location.protocol.startsWith('http'))
      return `${location.protocol==='https:'?'wss':'ws'}://${location.host}`;
    return 'ws://localhost:8932';
  }
  if(/^wss?:\/\//.test(raw))return raw;
  if(/^https:\/\//.test(raw))return 'wss://'+raw.slice(8);
  if(/^http:\/\//.test(raw))return 'ws://'+raw.slice(7);
  return 'ws://'+raw;
}
export const defaultServerUrl=():string=>{
  try{
    const saved=localStorage.getItem('dreamfall-mp-server');
    if(saved)return saved;
  }catch{/* ok */}
  if(typeof location!=='undefined'&&location.protocol.startsWith('http')
    &&location.hostname!=='localhost'&&location.hostname!=='127.0.0.1')
    return location.origin;
  return 'http://localhost:8932';
};
