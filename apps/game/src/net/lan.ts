/** LAN multiplayer bridge types (0.24.7).
 *  Only the Electron exe can do this: browsers have no UDP broadcast,
 *  so the web build never sees window.dreamfallLan and the lobby
 *  hides LAN buttons there (honest capability gate, not a fake scan).
 *  Native side: apps/desktop/src/main.cjs + preload.cjs; wire protocol
 *  in apps/server/src/discovery.ts. */
export interface LanGame{
  name:string;address:string;port:number;url:string;
  rooms:number;players:number;version:string;
}
export interface LanHostInfo{
  port:number;url:string;lanUrls:string[];webUrls:string[];
}
export interface DreamfallLanBridge{
  scan:()=>Promise<LanGame[]>;
  host:()=>Promise<LanHostInfo>;
}
declare global{
  interface Window{dreamfallLan?:DreamfallLanBridge}
}
export const lanBridge=():DreamfallLanBridge|null=>
  typeof window!=='undefined'?window.dreamfallLan??null:null;
/** One-line label for a discovered host in the lobby list. */
export const lanGameLabel=(g:LanGame):string=>
  `📡 ${g.name} · ${g.address}:${g.port}`+
  (g.rooms?` · ${g.rooms} room${g.rooms===1?'':'s'}`:'')+
  (g.players?` · ${g.players} playing`:'')+
  (g.version?` · v${g.version}`:'');
