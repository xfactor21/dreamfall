/** DREAMFALL private-room multiplayer server (mega upgrade addition).
 *  Zero dependencies: node:http static hosting (the web build) + a small
 *  RFC 6455 WebSocket implementation, so `pnpm --filter @dreamfall/server
 *  start` on any PC hosts BOTH the website and the rooms on one port —
 *  friend joins from a browser, Chris from the Electron exe, same room
 *  code. Bots fill empty slots (room.ts). Private test only: room code
 *  is the only gate, no public matchmaking, no anti-cheat claim.
 *
 *  0.24.7: startMpServer() is embeddable — the Electron exe bundles
 *  this file (tools/build-desktop-server.mjs) so HOST ON LAN runs a
 *  real room server inside the game, and a UDP discovery responder
 *  (discovery.ts) lets other exes on the same network find it.
 *
 *  Env: PORT (default 8932), DREAMFALL_DIST (game dist dir to serve),
 *  DREAMFALL_DISCOVERY_PORT (default 8933, 0 disables),
 *  DREAMFALL_MP_EMBED=1 (import without auto-starting). */
import {createServer,type Server} from 'node:http';
import {createHash} from 'node:crypto';
import {createSocket,type Socket as UdpSocket} from 'node:dgram';
import {hostname} from 'node:os';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {MpClientMessage,MpServerMessage} from '@dreamfall/protocol';
import {RoomRegistry,type Room} from './room';
import {DISCOVERY_PORT,buildDiscoveryReply,isDiscoveryRequest}
  from './discovery';

/** Wire protocol this server speaks. MUST match MP_PROTOCOL in
 *  packages/protocol (kept as a local literal: the Render Docker
 *  image copies only apps/server/src, protocol there is type-only).
 *  A test asserts the two stay in sync. */
export const SERVER_MP_PROTOCOL=2;
/** Every co-op kind relayed. MUST match COOP_KINDS in
 *  packages/protocol — the old hand list silently dropped
 *  destructible/relic/queen/cinematic payloads (Dec 27 audit). */
export const SERVER_COOP_KINDS=['world','damage','aoe',
  'destructible','destructible-down','relic-claim','relic',
  'queen-attack','queen-state','cinematic','objective-hit',
  'shard','hurt','finish','hello'];

const MIME:Record<string,string>={'.html':'text/html; charset=utf-8',
  '.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'};

export interface MpServerOptions{
  port?:number;dist?:string;discoveryPort?:number;
  hostName?:string;version?:string;
}
export interface RunningMpServer{
  server:Server;registry:RoomRegistry;
  /** Resolves with the actual bound port (port 0 = ephemeral). */
  ready:Promise<number>;close:()=>Promise<void>;
}

function defaultDist():string{
  if(process.env.DREAMFALL_DIST)return process.env.DREAMFALL_DIST;
  const candidates:string[]=[];
  try{candidates.push(path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),'../../game/dist'))}
  catch{/* bundled CJS: no import.meta */}
  candidates.push(path.resolve(process.cwd(),'../game/dist'),
    path.resolve(process.cwd(),'apps/game/dist'),
    path.resolve(process.cwd(),'../../game/dist'));
  return candidates.find(c=>existsSync(c))??candidates[0]!;
}

// --- minimal RFC 6455 framing -------------------------------------------
function encodeFrame(text:string):Buffer{
  const data=Buffer.from(text,'utf8');
  const len=data.length;
  let header:Buffer;
  if(len<126){header=Buffer.from([0x81,len])}
  else if(len<65536){header=Buffer.alloc(4);header[0]=0x81;header[1]=126;
    header.writeUInt16BE(len,2)}
  else{header=Buffer.alloc(10);header[0]=0x81;header[1]=127;
    header.writeBigUInt64BE(BigInt(len),2)}
  return Buffer.concat([header,data]);
}
interface Frame{opcode:number;payload:Buffer;fin:boolean}
function parseFrames(buf:Buffer):{frames:Frame[];rest:Buffer}{
  const frames:Frame[]=[];let off=0;
  while(true){
    if(buf.length-off<2)break;
    const b0=buf[off]!,b1=buf[off+1]!;
    const fin=(b0&0x80)!==0,opcode=b0&0x0f,masked=(b1&0x80)!==0;
    let len=b1&0x7f,headLen=2;
    if(len===126){if(buf.length-off<4)break;len=buf.readUInt16BE(off+2);headLen=4}
    else if(len===127){if(buf.length-off<10)break;
      len=Number(buf.readBigUInt64BE(off+2));headLen=10}
    const maskLen=masked?4:0;
    if(buf.length-off<headLen+maskLen+len)break;
    let payload=buf.subarray(off+headLen+maskLen,off+headLen+maskLen+len);
    if(masked){
      const mask=buf.subarray(off+headLen,off+headLen+4);
      payload=Buffer.from(payload.map((byte,i)=>byte^mask[i%4]!));
    }else payload=Buffer.from(payload);
    frames.push({opcode,payload,fin});
    off+=headLen+maskLen+len;
  }
  return{frames,rest:buf.subarray(off)};
}

export function startMpServer(opts:MpServerOptions={}):RunningMpServer{
  const DIST=opts.dist??defaultDist();
  const registry=new RoomRegistry();
  interface Conn{
    send:(msg:MpServerMessage)=>void;
    room:Room|null;playerId:string|null;lastStateMs:number;
  }
  const conns=new Set<Conn>();
  const broadcast=(room:Room,msg:MpServerMessage)=>{
    for(const c of conns)if(c.room===room)c.send(msg);
  };
  const leaveRoom=(conn:Conn)=>{
    if(conn.room&&conn.playerId)conn.room.leave(conn.playerId);
    conn.room=null;conn.playerId=null;
  };

  function handleMessage(conn:Conn,raw:string){
    let msg:MpClientMessage;
    try{msg=JSON.parse(raw) as MpClientMessage}catch{return}
    const sendErr=(message:string)=>conn.send({type:'error',message});
    // Version handshake: a NEWER client than this server gets a
    // plain update message, not silent payload drops. Old clients
    // (no protocol field) are accepted as before.
    const clientProtocol=(msg as {protocol?:number}).protocol;
    if(typeof clientProtocol==='number'
      &&clientProtocol>SERVER_MP_PROTOCOL){
      sendErr(`Version mismatch: your game speaks multiplayer `+
        `protocol ${clientProtocol}, this room server speaks `+
        `${SERVER_MP_PROTOCOL}. Update the room server (or the `+
        `host's game) so both match, then try again.`);
      return;
    }
    switch(msg.type){
      case 'create':{
        leaveRoom(conn); // one room per connection, no leaked slots
        const room=registry.create(
          String(msg.worldId||'clock').slice(0,40),msg.target||8,msg.code,
          msg.mode==='campaign'?'campaign':'arena',msg.chapterId||1);
        const player=room.join(String(msg.name||'Dreamer'),
          String(msg.operatorId||'ego').slice(0,40));
        conn.room=room;conn.playerId=player.id;
        conn.send({type:'welcome',code:room.code,playerId:player.id,
          token:player.token,worldId:room.worldId,host:true,
          target:room.target,players:room.snapshot(),
          mode:room.mode,chapterId:room.chapterId,
          protocol:SERVER_MP_PROTOCOL,
          serverVersion:process.env.DREAMFALL_VERSION??'dev'});
        break}
      case 'join':{
        const room=registry.get(msg.code||'');
        if(!room){sendErr(`No room with code ${msg.code} — check the code or create one.`);return}
        try{
          const player=room.join(String(msg.name||'Dreamer'),
            String(msg.operatorId||'ego').slice(0,40));
          leaveRoom(conn); // after successful join: no leaked old slot
          conn.room=room;conn.playerId=player.id;
          conn.send({type:'welcome',code:room.code,playerId:player.id,
            token:player.token,worldId:room.worldId,
            host:room.hostId===player.id,target:room.target,
            players:room.snapshot(),mode:room.mode,chapterId:room.chapterId,
          protocol:SERVER_MP_PROTOCOL,
          serverVersion:process.env.DREAMFALL_VERSION??'dev'});
          broadcast(room,{type:'event',kind:'join',
            text:`${player.name} joined the room`,fromId:player.id});
        }catch(e){sendErr(e instanceof Error?e.message:'Join failed')}
        break}
      case 'rejoin':{
        const room=registry.get(msg.code||'');
        const player=room?.rejoin(msg.playerId,msg.token);
        if(!room||!player){sendErr('Reconnect failed — room or slot expired. Join again with the code.');return}
        if(conn.room!==room)leaveRoom(conn);
        conn.room=room;conn.playerId=player.id;
        conn.send({type:'welcome',code:room.code,playerId:player.id,
          token:player.token,worldId:room.worldId,
          host:room.hostId===player.id,target:room.target,
          players:room.snapshot(),mode:room.mode,chapterId:room.chapterId,
          protocol:SERVER_MP_PROTOCOL,
          serverVersion:process.env.DREAMFALL_VERSION??'dev'});
        break}
      case 'coop':{
        // Campaign co-op relay: host-authoritative payloads pass between
        // humans untouched (server never simulates the campaign).
        if(!conn.room||!conn.playerId||conn.room.mode!=='campaign')return;
        if(!msg.payload
          ||!SERVER_COOP_KINDS.includes(msg.payload.kind))return;
        if(JSON.stringify(msg.payload).length>65536)return;
        for(const c of conns)
          if(c.room===conn.room&&c!==conn)
            c.send({type:'coop',fromId:conn.playerId,payload:msg.payload});
        break}
      case 'state':{
        if(!conn.room||!conn.playerId)return;
        const now=Date.now();
        const dt=Math.min(0.5,Math.max(0.016,(now-conn.lastStateMs)/1000));
        conn.lastStateMs=now;
        conn.room.applyState(conn.playerId,msg,dt);
        break}
      case 'shot':{
        if(!conn.room||!conn.playerId)return;
        for(const ev of conn.room.applyShot(conn.playerId,msg.from,msg.dir,msg.damage))
          broadcast(conn.room,{type:'event',...ev});
        break}
      case 'ping':conn.send({type:'pong',t:msg.t});break;
      case 'leave':{
        if(conn.room&&conn.playerId){
          const p=conn.room.players.find(x=>x.id===conn.playerId);
          broadcast(conn.room,{type:'event',kind:'leave',
            text:`${p?.name??'A dreamer'} left`,fromId:conn.playerId});
        }
        leaveRoom(conn);
        break}
    }
  }

  const server=createServer(async(req,res)=>{
    const url=new URL(req.url??'/',`http://${req.headers.host}`);
    if(url.pathname==='/health'){
      res.writeHead(200,{'content-type':'application/json',
        'access-control-allow-origin':'*'});
      res.end(JSON.stringify({ok:true,service:'dreamfall-mp',
        protocol:SERVER_MP_PROTOCOL,
        version:process.env.DREAMFALL_VERSION??'dev',
        rooms:registry.rooms.size,
        players:[...registry.rooms.values()]
          .reduce((a,r)=>a+r.humans.length,0)}));
      return;
    }
    // static web build (same-origin ws => no CORS/mixed-content pain;
    // on LAN this is how a friend's browser joins the host's game)
    let rel=decodeURIComponent(url.pathname).replace(/^\/+/,'');
    if(rel===''||!path.extname(rel))rel='index.html';
    const file=path.resolve(DIST,rel);
    if(!file.startsWith(path.resolve(DIST))){
      res.writeHead(403);res.end('Forbidden');return;
    }
    try{
      const data=await readFile(file);
      res.writeHead(200,{'content-type':
        MIME[path.extname(file).toLowerCase()]??'application/octet-stream',
        'cache-control':rel==='index.html'?'no-cache':'public, max-age=3600'});
      res.end(data);
    }catch{
      res.writeHead(404,{'content-type':'text/plain'});
      res.end(existsSync(DIST)
        ?'Not found'
        :'Game build not found. Run: pnpm --filter @dreamfall/game build');
    }
  });

  server.on('upgrade',(req,socket)=>{
    const key=req.headers['sec-websocket-key'];
    if(!key){socket.destroy();return}
    const accept=createHash('sha1')
      .update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\n'
      +'Upgrade: websocket\r\nConnection: Upgrade\r\n'
      +`Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const conn:Conn={room:null,playerId:null,lastStateMs:Date.now(),
      send:(msg)=>{try{socket.write(encodeFrame(JSON.stringify(msg)))}catch{/* closed */}}};
    conns.add(conn);
    let buf:Buffer=Buffer.alloc(0);
    let fragments:Buffer[]=[];
    socket.on('data',(chunk:Buffer)=>{
      buf=Buffer.concat([buf,chunk]);
      if(buf.length>1_000_000){socket.destroy();return}
      const{frames,rest}=parseFrames(buf);
      buf=Buffer.from(rest);
      for(const frame of frames){
        if(frame.opcode===0x8){socket.end();return} // close
        if(frame.opcode===0x9){ // ping -> pong
          const pong=Buffer.concat([Buffer.from([0x8a,frame.payload.length]),
            frame.payload]);
          try{socket.write(pong)}catch{/* closed */}
          continue;
        }
        if(frame.opcode===0x1||frame.opcode===0x0){
          fragments.push(frame.payload);
          if(frame.fin){
            handleMessage(conn,Buffer.concat(fragments).toString('utf8'));
            fragments=[];
          }
        }
      }
    });
    let cleaned=false;
    const cleanup=()=>{
      if(cleaned)return;cleaned=true;
      conns.delete(conn);
      if(conn.room&&conn.playerId){
        conn.room.disconnect(conn.playerId);
        const p=conn.room.players.find(x=>x.id===conn.playerId);
        broadcast(conn.room,{type:'event',kind:'leave',
          text:`${p?.name??'A dreamer'} disconnected (slot held 90s)`,
          fromId:conn.playerId});
      }
    };
    socket.on('close',cleanup);
    socket.on('error',cleanup);
  });

  // 10 Hz room tick: bots, respawns, snapshots.
  const tick=setInterval(()=>{
    const now=Date.now();
    registry.prune(now);
    for(const room of registry.rooms.values()){
      for(const ev of room.step(0.1,now))
        broadcast(room,{type:'event',...ev});
      broadcast(room,{type:'snapshot',tick:room.tick,players:room.snapshot()});
    }
  },100);

  // LAN discovery responder (UDP). Best-effort: hosted deploys (Render)
  // may not allow UDP binds — failure must never take rooms down.
  let udp:UdpSocket|null=null;
  const discoveryPort=opts.discoveryPort
    ??Number(process.env.DREAMFALL_DISCOVERY_PORT??DISCOVERY_PORT);
  const ready=new Promise<number>((resolve,reject)=>{
    server.once('error',reject);
    server.listen(opts.port??Number(process.env.PORT??8932),()=>{
      const addr=server.address();
      const port=typeof addr==='object'&&addr?addr.port:8932;
      if(discoveryPort>0){
        try{
          udp=createSocket({type:'udp4',reuseAddr:true});
          udp.on('error',()=>{try{udp?.close()}catch{/* ok */}udp=null});
          udp.on('message',(data,rinfo)=>{
            if(!isDiscoveryRequest(data))return;
            const reply=buildDiscoveryReply({service:'dreamfall-mp',
              name:opts.hostName??hostname(),port,
              rooms:registry.rooms.size,
              players:[...registry.rooms.values()]
                .reduce((a,r)=>a+r.humans.length,0),
              version:opts.version
                ??process.env.DREAMFALL_VERSION??'dev'});
            try{udp?.send(reply,rinfo.port,rinfo.address)}catch{/* ok */}
          });
          udp.bind(discoveryPort);
        }catch{udp=null}
      }
      resolve(port);
    });
  });

  return{server,registry,ready,close:async()=>{
    clearInterval(tick);
    try{udp?.close()}catch{/* ok */}
    for(const c of conns)c.send({type:'error',
      message:'Room server shutting down'});
    await new Promise<void>(resolve=>server.close(()=>resolve()));
  }};
}

if(process.env.DREAMFALL_MP_EMBED!=='1'){
  const running=startMpServer();
  void running.ready.then(port=>{
    console.log(`DREAMFALL private-room server on http://localhost:${port}`);
    console.log('LAN discovery: other DREAMFALL exes on this network '+
      'can FIND LAN GAMES. Share the room code. Ctrl+C to stop.');
  }).catch(err=>{
    console.error('Room server failed to start:',err);
    process.exitCode=1;
  });
}
