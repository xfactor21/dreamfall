import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {localLobbyPlayers,makeLocalRoomCode,MpClient,mpHealthUrl,
  normalizeWsUrl,prewarmMpServer,defaultServerUrl,
  mixedContentWarning,isPrivateHost,
  PRODUCTION_MP_SERVER} from './mp';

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
  it('wake 502 drop -> auto-retry, then local only after budget',()=>{
    // Dec 27: sleeping Render answers first upgrade with fast 502;
    // socket closes <1s. Old code failed instantly. Now it retries
    // through the wake window and only falls back after ~90s.
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    const code=mp.session!.code;
    last().drop(); // 502 during wake
    expect(mp.status).toBe('connecting'); // NOT local yet
    expect(mp.statusNote).toContain('waking');
    vi.advanceTimersByTime(2_000);
    expect(FakeWebSocket.instances.length).toBeGreaterThan(1);
    // keep dropping every retry until the budget is exhausted
    for(let i=0;i<40&&mp.status==='connecting';i++){
      last().drop();vi.advanceTimersByTime(6_000);
    }
    expect(mp.status).toBe('local');
    expect(mp.session?.code).toBe(code);
    expect(mp.hasLobby).toBe(true);
    expect(mp.connected).toBe(false);
    expect(mp.lastError).toContain('room server');
  });
  it('wake retry succeeds when server comes up mid-window',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    last().drop(); // 502
    vi.advanceTimersByTime(2_000); // retry socket
    last().open();
    const sent=JSON.parse(last().sent[0]!);
    expect(sent.type).toBe('create');
    expect(sent.protocol).toBe(2);
    last().message({...welcome(),protocol:2});
    expect(mp.status).toBe('connected');
    expect(mp.serverProtocol).toBe(2);
  });
  it('hanging server -> timeout -> local lobby',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    vi.advanceTimersByTime(65_001); // remote wake timeout
    expect(mp.status).toBe('local');
    expect(mp.lastError).toContain('timed out');
  });
  it('server welcome replaces the local code with the server code',()=>{
    const mp=new MpClient();
    mp.connect('http://localhost:8932',
      {type:'create',name:'xFactor',operatorId:'ego',
       worldId:'clock',target:8});
    const shown=mp.session!.code;
    last().open();
    expect(JSON.parse(last().sent[0]!).type).toBe('create');
    // server is asked for the code already on screen (no dead-code share)
    expect(JSON.parse(last().sent[0]!).code).toBe(shown);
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
    for(let i=0;i<40&&mp.status==='connecting';i++){
      last().drop();vi.advanceTimersByTime(6_000);
    }
    expect(mp.status).toBe('local');
    const before=FakeWebSocket.instances.length;
    mp.retry();
    expect(mp.status).toBe('connecting');
    expect(mp.session?.code).toBe(code);
    expect(FakeWebSocket.instances).toHaveLength(before+1);
  });
});

describe('MpClient join',()=>{
  it('unreachable server -> wake retries, then plain error',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'join',code:'ABC234',name:'Friend',operatorId:'ego'});
    last().drop(); // wake 502: must NOT error instantly
    expect(mp.status).toBe('connecting');
    for(let i=0;i<40&&mp.status==='connecting';i++){
      vi.advanceTimersByTime(6_000);
      if(mp.status==='connecting')last().drop();
    }
    expect(mp.status).toBe('error');
    expect(mp.session).toBeNull();
    expect(mp.hasLobby).toBe(false);
    expect(mp.lastError).toContain('tries');
  });
  it('no-room yet (host still waking) retries same code, then errors',()=>{
    const mp=new MpClient();
    mp.connect('https://dreamfall.example',
      {type:'join',code:'NOPE42',name:'Friend',operatorId:'ego'});
    last().open();
    last().message({type:'error',
      message:'No room with code NOPE42 — check the code or create one.'});
    expect(mp.status).toBe('connecting'); // host may still be creating
    expect(mp.statusNote).toContain('Waiting for the host');
    vi.advanceTimersByTime(3_100);
    expect(FakeWebSocket.instances.length).toBeGreaterThan(1);
    // host room appears: join lands with code only
    last().open();last().message({...welcome('NOPE42'),protocol:2});
    expect(mp.status).toBe('connected');
    expect(mp.session?.code).toBe('NOPE42');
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

describe('mpHealthUrl — pre-warm derivation',()=>{
  const page='https://dreamfall.planet-x.co';
  it('https/http pass through to origin + /health, path stripped',()=>{
    expect(mpHealthUrl('https://dreamfall-mp.up.railway.app',page))
      .toBe('https://dreamfall-mp.up.railway.app/health');
    expect(mpHealthUrl('https://x.example/some/path?mp=ABC#frag',page))
      .toBe('https://x.example/health');
    expect(mpHealthUrl('http://localhost:8932',page))
      .toBe('http://localhost:8932/health');
  });
  it('ws/wss downgrade to http/https; bare host:port gets http',()=>{
    expect(mpHealthUrl('wss://x.example',page))
      .toBe('https://x.example/health');
    expect(mpHealthUrl('ws://192.168.1.42:8932/rooms',null))
      .toBe('http://192.168.1.42:8932/health');
    expect(mpHealthUrl('192.168.1.42:8932',null))
      .toBe('http://192.168.1.42:8932/health');
    expect(mpHealthUrl('  https://x.example:8443  ',page))
      .toBe('https://x.example:8443/health');
  });
  it('same-origin (Vercel default / self-hosted) is a no-op',()=>{
    expect(mpHealthUrl('https://dreamfall.planet-x.co',page)).toBeNull();
    expect(mpHealthUrl('wss://dreamfall.planet-x.co',page)).toBeNull();
    expect(mpHealthUrl('',page)).toBeNull();
    expect(mpHealthUrl('   ',page)).toBeNull();
  });
  it('http target from https page is blocked mixed content (loopback ok)',()=>{
    expect(mpHealthUrl('http://192.168.1.42:8932',page)).toBeNull();
    expect(mpHealthUrl('http://127.0.0.1:8932',page))
      .toBe('http://127.0.0.1:8932/health');
    // From an http page (LAN self-host) the same target is fine.
    expect(mpHealthUrl('http://192.168.1.42:8932','http://192.168.1.9'))
      .toBe('http://192.168.1.42:8932/health');
  });
  it('unparseable input is a no-op, never throws',()=>{
    expect(mpHealthUrl('http://',page)).toBeNull();
    expect(mpHealthUrl('://nope',page)).toBeNull();
  });
});

describe('prewarmMpServer',()=>{
  it('fires one no-cors GET at /health and swallows rejection',async()=>{
    const fetchFn=vi.fn(()=>Promise.reject(new Error('wake proxy')));
    expect(()=>prewarmMpServer('https://x.example',
      fetchFn as unknown as typeof fetch)).not.toThrow();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith('https://x.example/health',
      expect.objectContaining({method:'GET',mode:'no-cors'}));
    await Promise.resolve(); // rejection handled, no unhandled throw
  });
  it('no-ops for empty input and missing fetch',()=>{
    const fetchFn=vi.fn(()=>Promise.resolve(new Response()));
    prewarmMpServer('',fetchFn as unknown as typeof fetch);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(()=>prewarmMpServer('https://x.example',undefined))
      .not.toThrow();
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

describe('defaultServerUrl (0.15.1)',()=>{
  it('bakes in the production Render server, wss-upgradable',()=>{
    expect(PRODUCTION_MP_SERVER).toBe('https://dreamfall-mp.onrender.com');
    expect(normalizeWsUrl(PRODUCTION_MP_SERVER))
      .toBe('wss://dreamfall-mp.onrender.com');
    expect(mpHealthUrl(PRODUCTION_MP_SERVER,'https://dreamfall.planet-x.co'))
      .toBe('https://dreamfall-mp.onrender.com/health');
  });
});

describe('0.24.21 LAN + mixed content',()=>{
  it('bare LAN IP gets default room port',()=>{
    expect(normalizeWsUrl('192.168.1.50'))
      .toBe('ws://192.168.1.50:8932');
    expect(normalizeWsUrl('10.0.0.9:9000')).toBe('ws://10.0.0.9:9000');
  });
  it('isPrivateHost covers RFC1918 + loopback only',()=>{
    expect(isPrivateHost('192.168.1.5')).toBe(true);
    expect(isPrivateHost('172.20.0.5')).toBe(true);
    expect(isPrivateHost('172.32.0.5')).toBe(false);
    expect(isPrivateHost('dreamfall-mp.onrender.com')).toBe(false);
  });
  it('https page + ws LAN = plain warning; wss/loopback fine',()=>{
    expect(mixedContentWarning('192.168.1.50','https:'))
      .toContain('blocks');
    expect(mixedContentWarning('https://dreamfall-mp.onrender.com',
      'https:')).toBeNull();
    expect(mixedContentWarning('ws://127.0.0.1:8932','https:'))
      .toBeNull();
    expect(mixedContentWarning('192.168.1.50','http:')).toBeNull();
  });
});
