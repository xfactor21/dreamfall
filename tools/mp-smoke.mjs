// Two-client private-room smoke test: spawns the real server, client A
// creates a room, client B joins by code, state syncs, a shot resolves,
// B disconnects and rejoins with its token. Run: node tools/mp-smoke.mjs
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const PORT=8944;
const server=spawn(path.join(root,'apps/server/node_modules/.bin/tsx'),
  ['src/index.ts'],{cwd:path.join(root,'apps/server'),
  env:{...process.env,PORT:String(PORT)},stdio:['ignore','pipe','pipe']});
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

  console.log('MP SMOKE PASS');
  server.kill();process.exit(0);
}catch(e){fail(e.message)}
