import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {localLobbyPlayers,makeLocalRoomCode,MpClient,normalizeWsUrl}
  from './mp';

/** 0.15 Phase B regression: "multiplayer not working, generating a
 *  code just not working at all". Production is static hosting with
 *  no room server; the old client retry-looped "reconnecting" forever
 *  and never showed a code. Now: code is generated client-side at
 *  once, an unreachable server lands in an honest local lobby (create)
 *  or a plain error (join), and only a welcomed session retry-loops. */

class FakeWebSocket{
  static instances:FakeWebSocket[]=[];
  static OPEN=1;
  readyState=0;
  sent:string[]=[];
  onopen:(()=>void)|null=null;
  onmessage:((e:{data:string})=>void)|null=null;
  onclose:(()=>void)|null=null;
  onerror:(()=>void)|null=null;
  constructor(public url:string){FakeWebSocket.instances.push(this)}
  send(data:string){this.sent.push(data)}
  close(){if(this.readyState!==3){this.readyState=3;this.onclose?.()}}
  // test drivers
  open(){this.readyState=1;this.onopen?.()}
  message(msg:unknown){this.onmessage?.({data:JSON.stringify(msg)})}
  drop(){this.readyState=3;this.onclose?.()}
}
const last=()=>FakeWebSocket.instances[FakeWebSocket.instances.length-1]!;
const welcome=(code='SRVR42')=>({type:'welcome',code,playerId:'p-0',
  token:'tok',worldId:'clock',host:true,target:8,
  players:localLobbyPlayers('xFactor','ego',8)});

beforeEach(()=>{
  FakeWebSocket.instances=[];
  vi.stubGlobal('WebSocket',FakeWebSocket);
  vi.useFakeTimers();
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});

describe('makeLocalRoomCode',()=>{
  it('is 6 chars from the unambiguous server alphabet',()=>{
    for(let i=0;i<200;i++)
      expect(makeLocalRoomCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });
  it('is deterministic under a seeded rand',()=>{
    expect(makeLocalRoomCode(()=>0)).toBe('AAAAAA');
  });
});

describe('localLobbyPlayers — bot fill',()=>{
  it('you + bots to target, exactly one human',()=>{
    const players=localLobbyPlayers('xFactor','ego',8);
    expect(players).toHaveLength(8);
    expect(players.filter(p=>!p.bot)).toHaveLength(1);
    expect(players[0]!.name).toBe('xFactor');
  });
});

describe('MpClient create',()=>{
  it('generates a code immediately, before any network answer',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    expect(mp.status).toBe('connecting');
    expect(mp.session?.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(mp.session?.local).toBe(true);
    expect(mp.players).toHaveLength(8); // bot-filled lobby already
  });
  it('unreachable server -> local lobby, no reconnect loop',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    const code=mp.session!.code;
    last().drop(); // static host refuses the WebSocket
    expect(mp.status).toBe('local');
    expect(mp.session?.code).toBe(code);
    expect(mp.hasLobby).toBe(true);
    expect(mp.connected).toBe(false);
    expect(mp.lastError).toContain('room server');
    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1); // no loop
    expect(mp.status).toBe('local');
  });
  it('hanging server -> timeout -> local lobby',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    vi.advanceTimersByTime(6_001);
    expect(mp.status).toBe('local');
    expect(mp.lastError).toContain('timed out');
  });
  it('server welcome replaces the local code with the server code',()=>{
    const mp=new MpClient();
    mp.connect('http://localhost:8932',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    last().open();
    expect(JSON.parse(last().sent[0]!).type).toBe('create');
    last().message(welcome());
    expect(mp.status).toBe('connected');
    expect(mp.session?.code).toBe('SRVR42');
    expect(mp.session?.local).toBeUndefined();
    expect(mp.connected).toBe(true);
  });
  it('retry keeps the same local code',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    const code=mp.session!.code;
    last().drop();
    expect(mp.status).toBe('local');
    mp.retry();
    expect(mp.status).toBe('connecting');
    expect(mp.session?.code).toBe(code);
    expect(FakeWebSocket.instances).toHaveLength(2);
  });
});

describe('MpClient join',()=>{
  it('unreachable server -> plain error, no fake lobby, no loop',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'join',code:'ABC234',name:'Friend',operatorId:'ego'});
    last().drop();
    expect(mp.status).toBe('error');
    expect(mp.session).toBeNull();
    expect(mp.hasLobby).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
  it('bad code error from server stops immediately',()=>{
    const mp=new MpClient();
    mp.connect('http://localhost:8932',
      {type:'join',code:'NOPE42',name:'Friend',operatorId:'ego'});
    last().open();
    last().message({type:'error',
      message:'No room with code NOPE42 — check the code or create one.'});
    expect(mp.status).toBe('error');
    expect(mp.lastError).toContain('NOPE42');
    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
  it('join welcome connects; drop after welcome DOES reconnect',()=>{
    const mp=new MpClient();
    mp.connect('http://localhost:8932',
      {type:'join',code:'SRVR42',name:'Friend',operatorId:'ego'});
    last().open();
    last().message(welcome());
    expect(mp.status).toBe('connected');
    last().drop();
    expect(mp.status).toBe('reconnecting');
    vi.advanceTimersByTime(1_000);
    expect(FakeWebSocket.instances).toHaveLength(2); // retrying
    last().open(); // rejoin with token
    const rejoin=JSON.parse(last().sent[0]!);
    expect(rejoin).toMatchObject(
      {type:'rejoin',code:'SRVR42',playerId:'p-0',token:'tok'});
  });
});

describe('normalizeWsUrl',()=>{
  it('upgrades http(s) and passes ws(s) through',()=>{
    expect(normalizeWsUrl('https://x.example')).toBe('wss://x.example');
    expect(normalizeWsUrl('http://192.168.1.42:8932'))
      .toBe('ws://192.168.1.42:8932');
    expect(normalizeWsUrl('wss://x.example')).toBe('wss://x.example');
    expect(normalizeWsUrl('192.168.1.42:8932'))
      .toBe('ws://192.168.1.42:8932');
  });
});
