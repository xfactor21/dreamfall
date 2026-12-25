/** Minimal Node type shims so the server typechecks without adding
 *  @types/node (pnpm minimumReleaseAge policy: no new deps for this).
 *  Only the surface index.ts uses; runtime is real Node via tsx. */
declare const process:{env:Record<string,string|undefined>;argv:string[];
  cwd():string;exitCode?:number};
declare class Buffer extends Uint8Array{
  static from(data:string|Buffer|Uint8Array|number[],enc?:string):Buffer;
  static alloc(size:number):Buffer;
  static concat(list:Buffer[]):Buffer;
  writeUInt16BE(v:number,off:number):void;
  writeBigUInt64BE(v:bigint,off:number):void;
  readUInt16BE(off:number):number;
  readBigUInt64BE(off:number):bigint;
  subarray(a?:number,b?:number):Buffer;
  toString(enc?:string):string;
  map(fn:(byte:number,i:number,arr:Buffer)=>number):Buffer;
}
declare module 'node:http'{
  export interface IncomingMessage{url?:string;
    headers:Record<string,string|string[]|undefined>}
  export interface ServerResponse{
    writeHead(code:number,headers?:Record<string,string>):void;
    end(data?:string|Buffer):void}
  export interface Socket{
    write(data:string|Buffer):void;end():void;destroy():void;
    on(ev:string,fn:(chunk:Buffer)=>void):void}
  export interface Server{
    on(ev:'upgrade',fn:(req:IncomingMessage,socket:Socket)=>void):void;
    once(ev:'error',fn:(err:Error)=>void):void;
    listen(port:number,fn?:()=>void):void;
    address():{port:number}|string|null;
    close(fn?:()=>void):void}
  export function createServer(
    fn:(req:IncomingMessage,res:ServerResponse)=>void):Server;
}
declare module 'node:crypto'{
  export function createHash(alg:string):{
    update(data:string):{digest(enc:string):string}};
}
declare module 'node:fs/promises'{
  export function readFile(path:string):Promise<Buffer>;
}
declare module 'node:fs'{
  export function existsSync(path:string):boolean;
}
declare module 'node:path'{
  const path:{resolve:(...p:string[])=>string;dirname:(p:string)=>string;
    extname:(p:string)=>string;sep:string};
  export default path;
}
declare module 'node:url'{
  export function fileURLToPath(url:string):string;
}
declare module 'node:dgram'{
  export interface RemoteInfo{address:string;port:number}
  export interface Socket{
    on(ev:'message',fn:(data:Buffer,rinfo:RemoteInfo)=>void):void;
    on(ev:'error',fn:(err:Error)=>void):void;
    bind(port:number):void;
    send(data:string,port:number,address:string):void;
    close():void}
  export function createSocket(
    opts:{type:'udp4';reuseAddr?:boolean}):Socket;
}
declare module 'node:os'{
  export function hostname():string;
}
