/** LAN discovery for DREAMFALL room servers (0.24.7).
 *  A room server answers a UDP broadcast on DISCOVERY_PORT so the PC
 *  exe on the same Wi-Fi/LAN can list it ("FIND LAN GAMES") without
 *  anyone typing an IP address. Browsers cannot send UDP, so the web
 *  build cannot scan — it can still JOIN a LAN server by address, and
 *  a LAN host also serves the web build over HTTP on the same port.
 *  Discovery only advertises existence + room/player counts; joining
 *  still needs the 6-letter room code. */
export const DISCOVERY_PORT=8933;
export const DISCOVERY_MAGIC='DREAMFALL_DISCOVER v1';
export interface DiscoveryReply{
  service:'dreamfall-mp';name:string;port:number;
  rooms:number;players:number;version:string;
}
export const isDiscoveryRequest=(data:Buffer|string):boolean=>
  data.toString('utf8').trim()===DISCOVERY_MAGIC;
export const buildDiscoveryReply=(r:DiscoveryReply):string=>
  JSON.stringify({...r,name:r.name.slice(0,48)||'DREAMFALL host',
    port:Math.floor(r.port),rooms:Math.max(0,Math.floor(r.rooms)),
    players:Math.max(0,Math.floor(r.players)),
    version:String(r.version).slice(0,24)});
/** Validate an untrusted UDP reply; address comes from the packet
 *  source, never from the payload (a reply must not redirect the
 *  client to some other host). */
export function parseDiscoveryReply(text:string,address:string):
    (DiscoveryReply&{address:string;url:string})|null{
  let raw:unknown;
  try{raw=JSON.parse(text)}catch{return null}
  if(!raw||typeof raw!=='object')return null;
  const r=raw as Record<string,unknown>;
  if(r.service!=='dreamfall-mp')return null;
  const port=Number(r.port);
  if(!Number.isInteger(port)||port<1||port>65535)return null;
  if(!/^[0-9a-fA-F.:[\]]+$/.test(address))return null;
  const host=address.includes(':')&&!address.startsWith('[')
    ?`[${address}]`:address;
  return{service:'dreamfall-mp',
    name:String(r.name??'DREAMFALL host').slice(0,48)||'DREAMFALL host',
    port,rooms:Math.max(0,Math.floor(Number(r.rooms)||0)),
    players:Math.max(0,Math.floor(Number(r.players)||0)),
    version:String(r.version??'').slice(0,24),
    address,url:`ws://${host}:${port}`};
}
