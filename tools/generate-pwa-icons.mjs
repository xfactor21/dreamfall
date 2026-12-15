import {deflateSync} from 'node:zlib';import {mkdirSync,writeFileSync} from 'node:fs';import {dirname,join} from 'node:path';import {fileURLToPath} from 'node:url';
import {existsSync,statSync} from 'node:fs';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');const out=join(root,'apps/game/public/icons');mkdirSync(out,{recursive:true});
const brandIcon=join(root,'apps/game/public/icons/icon-512.png');
if(existsSync(brandIcon)&&statSync(brandIcon).size>10000){console.log('brand PWA icons present — keeping');process.exit(0)}
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc=b=>{let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0};
const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const body=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(body));return Buffer.concat([l,body,c])};
function png(size,maskable=false){const raw=Buffer.alloc(size*(size*4+1));const c=size/2,r=size*(maskable?.34:.42);
 for(let y=0;y<size;y++){const row=y*(size*4+1);for(let x=0;x<size;x++){const dx=x-c,dy=y-c,d=Math.hypot(dx,dy);let R=7,G=3,B=15;
  if(d<r){const t=(dx+dy)/(2*r)+.5;R=40+120*t;G=8+30*t;B=80+100*(1-t)}
  if(Math.abs(d-r)<size*.025){R=255;G=45;B=150}
  const inX=Math.abs(Math.abs(dx)-Math.abs(dy))<size*.055&&Math.abs(dx)<r*.62&&Math.abs(dy)<r*.62;
  if(inX){R=0;G=235;B=255}
  const i=row+1+x*4;raw[i]=R;raw[i+1]=G;raw[i+2]=B;raw[i+3]=255}}
 const ih=Buffer.alloc(13);ih.writeUInt32BE(size,0);ih.writeUInt32BE(size,4);ih[8]=8;ih[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])}
for(const [n,s,m] of [['favicon-16.png',16],['favicon-32.png',32],['apple-touch-icon.png',180],['icon-192.png',192],['icon-512.png',512],['icon-maskable-192.png',192,1],['icon-maskable-512.png',512,1]])writeFileSync(join(out,n),png(s,!!m));
console.log('generated PWA icons');
