import type {CoopPayload,MpClientMessage,MpPlayerState,MpRoomMode,MpServerMessage}
  from '@dreamfall/protocol';

/** Private-room multiplayer client (web + Electron exe, same protocol).
 *  Auto-reconnects with the server-issued token (slot held 90s), queues
 *  the create/join intent, and surfaces snapshots/events to Game/App.
 *
 *  0.15 Phase B — "generating a code just not working at all":
 *  production (dreamfall.vercel.app) is a static Vercel deploy with NO
 *  room server behind it (Vercel cannot hold a long-lived WebSocket),
 *  so CREATE ROOM connected to wss://<the static site>, failed, and
 *  the old onclose handler looped "reconnecting" forever — no code was
 *  ever shown. Fixes:
 *   1. CREATE generates the 6-letter code CLIENT-SIDE, immediately.
 *      The lobby shows it while the server connection is attempted;
 *      a server welcome replaces it with the server's code.
 *   2. A connection that never reached welcome does NOT retry-loop:
 *      create falls back to a LOCAL lobby (code + bot fill, honest
 *      "friends can't join until a room server is reachable" state,
 *      drop in vs bots), join fails with a plain error + retry.
 *   3. Connect timeout, so a hanging socket can't spin forever.
 *  Reconnect-with-backoff still applies once a real server session
 *  exists (welcome received), which is what the 90s slot hold is for. */
export interface MpSession{
  code:string;playerId:string;token:string;worldId:string;
  host:boolean;target:number;serverUrl:string;
  mode?:MpRoomMode;chapterId?:number;
  /** True when this lobby exists only on this device (no room server
   *  reachable): the code is real and shown, but nobody can join it
   *  until the server app is deployed/reachable. Never claim otherwise. */
  local?:boolean;
}
/** 'local' = code generated + bot-filled lobby on this device only. */
export type MpStatus='idle'|'connecting'|'connected'|'local'|
  'reconnecting'|'error';
export const MP_CONNECT_TIMEOUT_MS=6000;
/** Remote (Render free) servers sleep when idle and can take ~50s to
 *  wake; a 6s timeout made CREATE/JOIN fail before the wake finished
 *  (Chris playtest Dec 23). Loopback/LAN keep the fast fail. */
export const MP_REMOTE_CONNECT_TIMEOUT_MS=65000;
export function connectTimeoutFor(wsUrl:string):number{
  try{const h=new URL(wsUrl).hostname;
    if(h==='localhost'||h==='127.0.0.1'||h==='[::1]'||
      /^192\.168\./.test(h)||/^10\./.test(h)||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h))
      return MP_CONNECT_TIMEOUT_MS;
  }catch{/* fall through */}
  return MP_REMOTE_CONNECT_TIMEOUT_MS;
}
const CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** Same alphabet/length as the server's makeRoomCode (room.ts), so a
 *  locally generated code is indistinguishable in shape from a
 *  server one. Ambiguous glyphs (I/L/O/0/1) excluded. */
export const makeLocalRoomCode=(rand:()=>number=Math.random):string=>
  Array.from({length:6},
    ()=>CODE_CHARS[Math.floor(rand()*CODE_CHARS.length)]).join('');
const LOCAL_BOT_NAMES=['xVoidQueen','GearGremlin','BeatDrop99',
  'NullPointer','SporeLord','ClockBlocked','DreamDasher'];
const LOCAL_BOT_SKINS=['void','clock','burrow','mono','keytar',
  'nightmare','rookie'];
/** Local lobby roster: you + bots filling to target (mirrors the
 *  server's fillBots so the lobby reads the same offline). */
export function localLobbyPlayers(name:string,operatorId:string,
    target=8):MpPlayerState[]{
  const mk=(id:string,n:string,op:string,bot:boolean,i:number):
      MpPlayerState=>{
    const a=(i/Math.max(1,target))*Math.PI*2;
    const x=Math.cos(a)*26,z=Math.sin(a)*26;
    return{id,name:n,operatorId:op,bot,connected:true,x,y:0,z,
      yaw:Math.atan2(-x,-z),pitch:0,health:100,shield:100,alive:true,
      weaponIndex:i%4,firing:false,kills:0,deaths:0};
  };
  const players=[mk('local-you',name.slice(0,24)||'Dreamer',
    operatorId,false,0)];
  for(let i=1;i<Math.max(2,Math.min(12,target));i++)
    players.push(mk(`local-bot-${i}`,
      LOCAL_BOT_NAMES[(i-1)%LOCAL_BOT_NAMES.length]!,
      LOCAL_BOT_SKINS[(i-1)%LOCAL_BOT_SKINS.length]!,true,i));
  return players;
}

export class MpClient{
  status:MpStatus='idle';
  session:MpSession|null=null;
  players:MpPlayerState[]=[];
  lastError='';
  pingMs=0;
  onSnapshot:((players:MpPlayerState[])=>void)|null=null;
  onEvent:((ev:Extract<MpServerMessage,{type:'event'}>)=>void)|null=null;
  onCoop:((fromId:string,payload:CoopPayload)=>void)|null=null;
  onStatus:((status:MpStatus,session:MpSession|null)=>void)|null=null;
  private ws:WebSocket|null=null;
  private intent:MpClientMessage|null=null;
  private serverUrl='';
  private reconnectMs=800;
  private closedByUser=false;
  private pingTimer=0;
  private connectTimer=0;
  /** True only after a server welcome — the gate for retry-looping. */
  private welcomed=false;
  /** Bumped per open() so a stale socket can't clobber a retry. */
  private generation=0;

  private setStatus(s:MpStatus){this.status=s;this.onStatus?.(s,this.session)}
  connect(serverUrl:string,intent:MpClientMessage){
    this.serverUrl=normalizeWsUrl(serverUrl);
    this.intent=intent;this.closedByUser=false;this.welcomed=false;
    this.lastError='';
    if(intent.type==='create'){
      // Code first, network second: the player always gets a code.
      const keep=this.session?.local&&this.session.worldId===intent.worldId
        ?this.session.code:makeLocalRoomCode();
      this.session={code:keep,playerId:'local-you',token:'',
        worldId:intent.worldId,host:true,target:intent.target,
        serverUrl:this.serverUrl,local:true,
        mode:intent.mode??'arena',chapterId:intent.chapterId??1};
      this.players=intent.mode==='campaign'
        ?localLobbyPlayers(intent.name,intent.operatorId,1)
        :localLobbyPlayers(intent.name,intent.operatorId,intent.target);
      // Ask the server for the code already on screen, so sharing it
      // during the (possibly ~1min) wake doesn't hand out a dead code.
      this.intent={...intent,code:keep};
    }else{
      this.session=null;this.players=[];
    }
    this.open();
  }
  /** Re-attempt the last create/join (same local code kept on create;
   *  a reachable server may still assign its own code on welcome). */
  retry(){
    if(!this.intent||this.status==='connecting')return;
    this.connect(this.serverUrl,this.intent);
  }
  private open(){
    const gen=++this.generation;
    this.setStatus(this.welcomed?'reconnecting':'connecting');
    let ws:WebSocket;
    try{ws=new WebSocket(this.serverUrl)}
    catch{this.failBeforeWelcome(
      `Bad server address: ${this.serverUrl}`);return}
    this.ws=ws;
    clearTimeout(this.connectTimer);
    if(!this.welcomed){const timeoutMs=connectTimeoutFor(this.serverUrl);
    this.connectTimer=setTimeout(()=>{
      if(gen!==this.generation||this.welcomed)return;
      try{ws.close()}catch{/* already closed */}
      this.failBeforeWelcome(
        `No room server answered at ${this.serverUrl} `+
        `(timed out after ${timeoutMs/1000}s)`);
    },timeoutMs) as unknown as number;}
    ws.onopen=()=>{
      if(gen!==this.generation)return;
      this.reconnectMs=800;
      if(this.welcomed&&this.session){
        this.sendRaw({type:'rejoin',code:this.session.code,
          playerId:this.session.playerId,token:this.session.token});
      }else if(this.intent)this.sendRaw(this.intent);
      clearInterval(this.pingTimer);
      this.pingTimer=setInterval(()=>
        this.sendRaw({type:'ping',t:performance.now()}),4000) as unknown as number;
    };
    ws.onmessage=(e)=>{
      if(gen!==this.generation)return;
      let msg:MpServerMessage;
      try{msg=JSON.parse(String(e.data)) as MpServerMessage}catch{return}
      if(msg.type==='welcome'){
        clearTimeout(this.connectTimer);
        this.welcomed=true;
        this.session={code:msg.code,playerId:msg.playerId,token:msg.token,
          worldId:msg.worldId,host:msg.host,target:msg.target,
          serverUrl:this.serverUrl,mode:msg.mode??'arena',
          chapterId:msg.chapterId??1};
        this.players=msg.players;
        try{localStorage.setItem('dreamfall-mp-session',
          JSON.stringify(this.session))}catch{/* private mode */}
        this.setStatus('connected');
        this.onSnapshot?.(this.players);
      }else if(msg.type==='snapshot'){
        this.players=msg.players;this.onSnapshot?.(msg.players);
      }else if(msg.type==='event'){
        this.onEvent?.(msg);
      }else if(msg.type==='coop'){
        this.onCoop?.(msg.fromId,msg.payload);
      }else if(msg.type==='pong'){
        this.pingMs=Math.round(performance.now()-msg.t);
      }else if(msg.type==='error'){
        this.lastError=msg.message;
        if(!this.welcomed){
          // e.g. join with a bad code: a real answer, not a drop.
          // Stop here — retry-looping would never fix the code.
          clearTimeout(this.connectTimer);
          this.session=this.intent?.type==='create'?this.session:null;
          if(this.intent?.type!=='create')this.players=[];
          this.setStatus(this.intent?.type==='create'?'local':'error');
          try{ws.close()}catch{/* already closed */}
        }else this.onStatus?.(this.status,this.session);
      }
    };
    ws.onclose=()=>{
      if(gen!==this.generation)return;
      clearInterval(this.pingTimer);
      clearTimeout(this.connectTimer);
      if(this.closedByUser){this.setStatus('idle');return}
      if(this.welcomed){
        // Real session dropped: slot+score held 90s server-side.
        this.setStatus('reconnecting');
        setTimeout(()=>{if(!this.closedByUser)this.open()},this.reconnectMs);
        this.reconnectMs=Math.min(6000,this.reconnectMs*1.7);
      }else if(this.status==='connecting'){
        this.failBeforeWelcome(
          `Could not reach a room server at ${this.serverUrl}`);
      }
    };
    ws.onerror=()=>{try{ws.close()}catch{/* already closed */}};
  }
  /** The server never answered. Create keeps its locally generated
   *  code + bot lobby ('local'); join has nothing to fall back to. */
  private failBeforeWelcome(message:string){
    clearTimeout(this.connectTimer);
    this.lastError=message;
    if(this.intent?.type==='create'&&this.session){
      this.session={...this.session,local:true};
      this.setStatus('local');
    }else{
      this.session=null;this.players=[];
      this.setStatus('error');
    }
  }
  private sendRaw(msg:MpClientMessage){
    if(this.ws?.readyState===WebSocket.OPEN)
      this.ws.send(JSON.stringify(msg));
  }
  sendState(s:Extract<MpClientMessage,{type:'state'}>){this.sendRaw(s)}
  sendCoop(payload:CoopPayload){this.sendRaw({type:'coop',payload})}
  sendShot(from:{x:number;y:number;z:number},
      dir:{x:number;y:number;z:number},weaponIndex:number,damage:number){
    this.sendRaw({type:'shot',from,dir,weaponIndex,damage});
  }
  leave(){
    this.closedByUser=true;this.welcomed=false;this.generation++;
    clearTimeout(this.connectTimer);
    this.sendRaw({type:'leave'});
    this.session=null;this.players=[];this.intent=null;
    try{localStorage.removeItem('dreamfall-mp-session')}catch{/* ok */}
    try{this.ws?.close()}catch{/* ok */}
    this.setStatus('idle');
  }
  get connected(){return this.status==='connected'&&!!this.session
    &&!this.session.local}
  /** A lobby (server or local) the player can drop in from. */
  get hasLobby(){return!!this.session
    &&(this.status==='connected'||this.status==='local')}
}
/** Accept http(s)://, ws(s)://, or bare host:port; default same-origin. */
export function normalizeWsUrl(input:string):string{
  const raw=input.trim();
  if(!raw){
    // Empty = production room server. Same-origin only works when the
    // page itself is served by the room server (local dev); the static
    // site / APK / exe can never host rooms (Chris Dec 23 screenshot:
    // localhost:8932 default made multiplayer unreachable).
    if(typeof location!=='undefined'&&
      (location.hostname==='localhost'||location.hostname==='127.0.0.1'))
      return 'ws://localhost:8932';
    return 'wss://dreamfall-mp.onrender.com';
  }
  if(/^wss?:\/\//.test(raw))return raw;
  if(/^https:\/\//.test(raw))return 'wss://'+raw.slice(8);
  if(/^http:\/\//.test(raw))return 'ws://'+raw.slice(7);
  return 'ws://'+raw;
}
/** Health-check URL for waking a sleeping free-tier room server
 *  (Railway/Render sleep when idle; wake can take far longer than
 *  MP_CONNECT_TIMEOUT_MS, so the lobby pings /health on open and the
 *  wake overlaps the player reading/typing instead of CREATE).
 *  Accepts the same shapes as normalizeWsUrl (https/http/ws/wss or
 *  bare host:port), strips any path/query/hash. Returns null when a
 *  ping would be pointless or blocked:
 *   - empty input (means same-origin default — see below)
 *   - same origin as the page: either the static Vercel deploy (no
 *     room server there; /health would just 404) or a self-hosted
 *     server already serving this page (demonstrably awake)
 *   - http:// target from an https:// page (mixed content blocks the
 *     fetch — and the WebSocket too), loopback excepted
 *   - unparseable input
 *  pageOrigin is injectable for tests; defaults to location.origin. */
export function mpHealthUrl(input:string,
    pageOrigin?:string|null):string|null{
  const raw=input.trim();
  if(!raw)return null;
  const httpish=/^wss:\/\//i.test(raw)?'https://'+raw.slice(6)
    :/^ws:\/\//i.test(raw)?'http://'+raw.slice(5)
    :/^https?:\/\//i.test(raw)?raw
    :'http://'+raw;
  let url:URL;
  try{url=new URL(httpish)}catch{return null}
  if(!url.hostname)return null;
  const origin=pageOrigin!==undefined?pageOrigin
    :typeof location!=='undefined'?location.origin:null;
  if(origin&&url.origin===origin)return null;
  const loopback=url.hostname==='localhost'
    ||url.hostname==='127.0.0.1'||url.hostname==='[::1]';
  if(origin?.startsWith('https://')&&url.protocol==='http:'&&!loopback)
    return null;
  return `${url.origin}/health`;
}
/** Best-effort wake ping. Never throws, never blocks: fire-and-forget.
 *  mode:'no-cors' because the response is never read and a sleeping
 *  host's wake proxy may not send CORS headers (the server's own
 *  /health does send access-control-allow-origin:*). The request
 *  reaching the host is what starts the wake. fetchFn injectable
 *  for tests. */
export function prewarmMpServer(input:string,
    fetchFn:typeof fetch|undefined=
      typeof fetch!=='undefined'?fetch:undefined):void{
  const url=mpHealthUrl(input);
  if(!url||!fetchFn)return;
  try{
    void fetchFn(url,{method:'GET',mode:'no-cors',cache:'no-store'})
      .catch(()=>{/* wake ping only — CREATE surfaces real errors */});
  }catch{/* never throw into the lobby UI */}
}
/** Production room server (Render free, live Dec 21 2026). Baked in
 *  0.15.1 so join-by-code works out of the box on web + exe; the
 *  lobby field still overrides it, and pre-warm pings its /health. */
export const PRODUCTION_MP_SERVER='https://dreamfall-mp.onrender.com';
export const defaultServerUrl=():string=>{
  try{
    const saved=localStorage.getItem('dreamfall-mp-server');
    // Ignore stale saves that can never host rooms for this device:
    // same-origin (static site) and loopback (localhost:8932 saved by
    // an old build / dev session — on Chris's phone that points at the
    // phone itself). Real LAN/custom overrides still win.
    const pageLoopback=typeof location!=='undefined'&&
      (location.hostname==='localhost'||location.hostname==='127.0.0.1');
    if(saved&&!(typeof location!=='undefined'
      &&saved.replace(/\/$/,'')===location.origin)&&
      !(pageLoopback===false&&/^(https?|wss?):\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/.test(saved)))
      return saved;
  }catch{/* ok */}
  if(typeof location!=='undefined'
    &&(location.hostname==='localhost'||location.hostname==='127.0.0.1'))
    return 'http://localhost:8932';
  return PRODUCTION_MP_SERVER;
};
