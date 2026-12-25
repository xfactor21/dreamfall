// Two-client private-room smoke test: spawns the real server, client A
// creates a room, client B joins by code, state syncs, a shot resolves,
// B disconnects and rejoins with its token. Then campaign co-op relay
// (host world -> guest, guest damage intent -> host, no bots/friendly
// fire) and LAN UDP discovery. Run: node tools/mp-smoke.mjs
import {spawn} from 'node:child_process';
import {createSocket} from 'node:dgram';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const PORT=8944,DISCOVERY_PORT=8945;
const server=spawn(path.join(root,'apps/server/node_modules/.bin/tsx'),
  ['src/index.ts'],{cwd:path.join(root,'apps/server'),
  env:{...process.env,PORT:String(PORT),
    DREAMFALL_DISCOVERY_PORT:String(DISCOVERY_PORT),
    DREAMFALL_VERSION:'0.24.7-smoke'},stdio:['ignore','pipe','pipe']});
let serverLog='';
server.stdout.on('data',d=>serverLog+=d);
server.stderr.on('data',d=>serverLog+=d);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fail=msg=>{console.error('MP SMOKE FAIL:',msg);
  console.error(serverLog.slice(-800));server.kill();process.exit(1)};

function client(name){
  const ws=new WebSocket(`ws://localhost:${PORT}`);
  const c={ws,name,msgs:[],waiters:[],
    send:o=>ws.send(JSON.stringify(o)),
    waitFor(pred,what,ms=6000){return new Promise((res,rej)=>{
      const hit=c.msgs.find(pred);if(hit)return res(hit);
      const t=setTimeout(()=>rej(new Error(`${name} timeout: ${what}`)),ms);
      c.waiters.push({pred,res,t});
    })}};
  ws.onmessage=e=>{
    const m=JSON.parse(String(e.data));c.msgs.push(m);
    c.waiters=c.waiters.filter(w=>{
      if(w.pred(m)){clearTimeout(w.t);w.res(m);return false}return true});
  };
  return new Promise((res,rej)=>{
    ws.onopen=()=>res(c);ws.onerror=()=>rej(new Error(`${name} ws error`));
  });
}

try{
  // wait for health
  let health=null;
  for(let i=0;i<50&&!health;i++){
    try{const r=await fetch(`http://localhost:${PORT}/health`);
      if(r.ok)health=await r.json()}catch{await sleep(200)}
  }
  if(!health)fail('server never healthy');
  console.log('health',JSON.stringify(health));

  const a=await client('A');
  a.send({type:'create',name:'Chris',operatorId:'ego',worldId:'clock',
    target:8});
  const wa=await a.waitFor(m=>m.type==='welcome','A welcome');
  console.log(`A created room ${wa.code} host=${wa.host} players=${wa.players.length}`);
  if(wa.players.length!==8)fail('bots did not fill to 8');
  if(wa.players.filter(p=>p.bot).length!==7)fail('expected 7 bots');

  const b=await client('B');
  b.send({type:'join',code:wa.code.toLowerCase(),name:'Friend',
    operatorId:'void'});
  const wb=await b.waitFor(m=>m.type==='welcome','B welcome');
  console.log(`B joined ${wb.code} players=${wb.players.length} bots=${wb.players.filter(p=>p.bot).length}`);
  if(wb.players.filter(p=>!p.bot).length!==2)fail('expected 2 humans');
  if(wb.players.filter(p=>p.bot).length!==6)fail('bot should leave for B');

  // A moves; B must see it in a snapshot
  const meA=wa.players.find(p=>p.id===wa.playerId);
  a.send({type:'state',x:meA.x+1.5,y:0,z:meA.z,yaw:1.2,pitch:0,
    weaponIndex:2,firing:true});
  const snap=await b.waitFor(m=>m.type==='snapshot'&&
    m.players.some(p=>p.id===wa.playerId&&Math.abs(p.x-(meA.x+1.5))<0.6
      &&p.weaponIndex===2&&p.firing),'B sees A state');
  console.log('state sync OK');

  // A shoots toward B's chest; server resolves
  const meB=wb.players.find(p=>p.id===wb.playerId);
  const from={x:meB.x,y:1.62,z:meB.z+10};
  a.send({type:'state',x:from.x,y:0,z:from.z,yaw:Math.PI,pitch:0,
    weaponIndex:0,firing:false});
  await sleep(250);
  a.send({type:'shot',from,dir:{x:0,y:(1.05-1.62)/10,z:-1},
    weaponIndex:0,damage:40});
  const hit=await b.waitFor(m=>m.type==='event'&&m.kind==='hit'
    &&m.toId===wb.playerId,'B hit event');
  console.log('shot resolved:',hit.text);
  const snap2=await b.waitFor(m=>m.type==='snapshot'&&
    m.players.find(p=>p.id===wb.playerId)?.shield<100,'B shield dropped');
  console.log('B shield now',
    snap2.players.find(p=>p.id===wb.playerId).shield);

  // B disconnects, rejoins with token, keeps slot
  b.ws.close();await sleep(400);
  const b2=await client('B2');
  b2.send({type:'rejoin',code:wb.code,playerId:wb.playerId,
    token:wb.token});
  const wb2=await b2.waitFor(m=>m.type==='welcome','B rejoin');
  if(wb2.playerId!==wb.playerId)fail('rejoin changed playerId');
  console.log('rejoin OK, same slot');

  // wrong code rejected
  const c=await client('C');
  c.send({type:'join',code:'ZZZZZZ',name:'Nope',operatorId:'ego'});
  const err=await c.waitFor(m=>m.type==='error','bad code error');
  console.log('bad code rejected:',err.message);

  // static web served by same server (if dist built)
  const page=await fetch(`http://localhost:${PORT}/`);
  const html=await page.text();
  console.log('static / status',page.status,
    html.includes('DREAMFALL')?'contains DREAMFALL':'(dist missing?)');

  // --- campaign co-op: two clients, host-authoritative relay ---
  const h=await client('H');
  h.send({type:'create',name:'Host',operatorId:'ego',worldId:'campaign',
    target:4,mode:'campaign',chapterId:4});
  const wh=await h.waitFor(m=>m.type==='welcome','H welcome');
  if(wh.mode!=='campaign'||wh.chapterId!==4)fail('campaign welcome mode/chapter');
  if(wh.players.some(p=>p.bot))fail('campaign room must have no bots');
  const g=await client('G');
  g.send({type:'join',code:wh.code.toLowerCase(),name:'Guest',
    operatorId:'mischief'});
  const wg=await g.waitFor(m=>m.type==='welcome','G welcome');
  if(wg.players.filter(p=>!p.bot).length!==2)fail('campaign expected 2 humans');
  if(wg.players.some(p=>p.bot))fail('campaign join added bots');
  console.log(`campaign room ${wh.code} ch${wh.chapterId} 2 humans, no bots`);

  // guest hello -> host; host world snapshot -> guest
  g.send({type:'coop',payload:{kind:'hello'}});
  await h.waitFor(m=>m.type==='coop'&&m.fromId===wg.playerId
    &&m.payload.kind==='hello','host gets guest hello');
  h.send({type:'coop',payload:{kind:'world',chapterId:4,epoch:1,
    sectionIndex:2,phaseIndex:0,triggered:true,wavesSpawned:[1],
    finished:false,checkpoint:{x:7,y:0,z:7},alive:1,totalSpawned:5,
    shardsCollected:2,shardVisible:[true,false],objectiveHits:1,
    resonantKills:0,holdSec:3,elapsedSec:42,kills:4,
    enemies:[{i:0,x:8,y:0,z:2,yaw:1,health:80,maxHealth:100,dead:false,
      enemyId:'teapot',scale:1}]}});
  const world=await g.waitFor(m=>m.type==='coop'
    &&m.payload.kind==='world','guest gets world');
  if(world.fromId!==wh.playerId||world.payload.enemies[0].health!==80)
    fail('world relay payload mismatch');
  // guest damage intent -> host (host applies, confirms via snapshot)
  g.send({type:'coop',payload:{kind:'damage',enemy:0,amount:35,
    headshot:true}});
  const dmg=await h.waitFor(m=>m.type==='coop'
    &&m.payload.kind==='damage','host gets damage intent');
  if(dmg.fromId!==wg.playerId||dmg.payload.amount!==35)
    fail('damage intent mismatch');
  console.log('campaign coop relay OK (hello/world/damage)');

  // no friendly fire in campaign: host shot at guest resolves no hit
  const meG=wg.players.find(p=>p.id===wg.playerId);
  h.send({type:'state',x:meG.x,y:0,z:meG.z+10,yaw:Math.PI,pitch:0,
    weaponIndex:0,firing:false,teleport:true});
  await sleep(250);
  const hitsBefore=g.msgs.filter(m=>m.type==='event'&&m.kind==='hit').length;
  h.send({type:'shot',from:{x:meG.x,y:1.62,z:meG.z+10},
    dir:{x:0,y:(1.05-1.62)/10,z:-1},weaponIndex:0,damage:40});
  await sleep(400);
  if(g.msgs.filter(m=>m.type==='event'&&m.kind==='hit').length!==hitsBefore)
    fail('campaign friendly fire produced a hit');
  console.log('campaign no-friendly-fire OK');

  // --- LAN discovery: UDP query gets a valid reply ---
  const reply=await new Promise(res=>{
    const udp=createSocket('udp4');
    const t=setTimeout(()=>{udp.close();res(null)},4000);
    udp.on('message',d=>{clearTimeout(t);udp.close();
      try{res(JSON.parse(String(d)))}catch{res(null)}});
    udp.on('error',()=>{clearTimeout(t);res(null)});
    udp.send('DREAMFALL_DISCOVER v1',DISCOVERY_PORT,'127.0.0.1');
  });
  if(!reply){
    // Some sandboxes block UDP loopback entirely (even same-process);
    // strict mode (Chris PC / CI with UDP) turns this into a failure.
    if(process.env.MP_SMOKE_STRICT_LAN==='1')fail('discovery timeout');
    console.log('LAN discovery UNVERIFIED here (UDP timeout; '+
      'set MP_SMOKE_STRICT_LAN=1 to require it)');
  }else{
    if(reply.service!=='dreamfall-mp'||reply.port!==PORT||reply.rooms<2)
      fail(`discovery reply mismatch ${JSON.stringify(reply)}`);
    console.log('LAN discovery OK',JSON.stringify(reply));
  }

  console.log('MP SMOKE PASS');
  server.kill();process.exit(0);
}catch(e){fail(e.message)}
