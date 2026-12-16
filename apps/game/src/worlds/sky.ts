import * as THREE from 'three';
/** B1 sky: gradient dome (canvas texture, no raw GLSL), star field,
 *  ringed planet + moon, drifting cloud sprites. Shared by arena and
 *  linear maps so every theme reads as the same Dream sky. */
export interface SkyRig{group:THREE.Group;update:(dt:number,t:number)=>void}
const rng=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;
  return seed/4294967296};
function gradientTex(stops:[number,string][]){
  const cv=document.createElement('canvas');cv.width=64;cv.height=512;
  const c=cv.getContext('2d')!;
  const g=c.createLinearGradient(0,0,0,512);
  for(const [o,col] of stops)g.addColorStop(o,col);
  c.fillStyle=g;c.fillRect(0,0,64,512);
  // ±1-level dither: kills visible banding in the dark dome gradient.
  const img=c.getImageData(0,0,64,512),d=img.data,r=rng(9);
  for(let i=0;i<d.length;i+=4){const n=(r()-0.5)*3;
    d[i]=d[i]!+n;d[i+1]=d[i+1]!+n;d[i+2]=d[i+2]!+n}
  c.putImageData(img,0,0);
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}
const glowTexCache=new Map<string,THREE.Texture>();
function glowSprite(color:string,size:number,opacity=0.9){
  // one canvas texture per colour, shared by every glow/cloud sprite
  let t=glowTexCache.get(color);
  if(!t){
    const cv=document.createElement('canvas');cv.width=cv.height=128;
    const c=cv.getContext('2d')!;
    const g=c.createRadialGradient(64,64,2,64,64,64);
    g.addColorStop(0,'#ffffff');g.addColorStop(0.25,color);
    g.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=g;c.fillRect(0,0,128,128);
    t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;
    glowTexCache.set(color,t);
  }
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,
    opacity,depthWrite:false,blending:THREE.AdditiveBlending}));
  s.scale.setScalar(size);return s;
}
export function buildSky(opts:{top:string;mid:string;horizon:string;
  planet:string;ring:string;seed?:number;centerZ?:number}):SkyRig{
  const group=new THREE.Group();
  const cz=opts.centerZ??0;
  const dome=new THREE.Mesh(new THREE.SphereGeometry(340,24,16),
    new THREE.MeshBasicMaterial({map:gradientTex(
      [[0,opts.top],[0.45,opts.mid],[0.72,opts.horizon],[1,opts.mid]]),
      side:THREE.BackSide,fog:false,depthWrite:false}));
  dome.position.set(0,0,cz);group.add(dome);
  // stars
  const r=rng(opts.seed??42),N=900,pos=new Float32Array(N*3);
  for(let i=0;i<N;i++){
    const a=r()*Math.PI*2,e=Math.acos(r()*0.92),rad=320;
    pos[i*3]=Math.cos(a)*Math.sin(e)*rad;
    pos[i*3+1]=Math.cos(e)*rad*0.7+18;
    pos[i*3+2]=cz+Math.sin(a)*Math.sin(e)*rad;
  }
  const starGeo=new THREE.BufferGeometry();
  starGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const starMat=new THREE.PointsMaterial({
    color:'#e9ddff',size:1.6,sizeAttenuation:false,transparent:true,
    opacity:0.85,fog:false,depthWrite:false});
  const stars=new THREE.Points(starGeo,starMat);
  group.add(stars);
  // sparse tinted layer (pink/cyan) at a different radius for parallax depth
  const N2=260,pos2=new Float32Array(N2*3);
  for(let i=0;i<N2;i++){
    const a=r()*Math.PI*2,e=Math.acos(r()*0.92),rad=300;
    pos2[i*3]=Math.cos(a)*Math.sin(e)*rad;
    pos2[i*3+1]=Math.cos(e)*rad*0.7+14;
    pos2[i*3+2]=cz+Math.sin(a)*Math.sin(e)*rad;
  }
  const starGeo2=new THREE.BufferGeometry();
  starGeo2.setAttribute('position',new THREE.BufferAttribute(pos2,3));
  const starMat2=new THREE.PointsMaterial({
    color:'#ff9fd2',size:2.4,sizeAttenuation:false,transparent:true,
    opacity:0.55,fog:false,depthWrite:false,
    blending:THREE.AdditiveBlending});
  const stars2=new THREE.Points(starGeo2,starMat2);
  group.add(stars2);
  // ringed planet (the Dreamworld sky signature) + moon + glow
  const planet=new THREE.Group();
  const body=new THREE.Mesh(new THREE.SphereGeometry(26,32,24),
    new THREE.MeshStandardMaterial({color:opts.planet,roughness:0.85,
      emissive:opts.planet,emissiveIntensity:0.3,fog:false}));
  planet.add(body);
  const ring=new THREE.Mesh(new THREE.RingGeometry(34,52,48),
    new THREE.MeshBasicMaterial({color:opts.ring,transparent:true,
      opacity:0.5,side:THREE.DoubleSide,fog:false,depthWrite:false}));
  ring.rotation.x=Math.PI/2.6;planet.add(ring);
  const ring2=new THREE.Mesh(new THREE.RingGeometry(54,60,48),
    new THREE.MeshBasicMaterial({color:opts.ring,transparent:true,
      opacity:0.22,side:THREE.DoubleSide,fog:false,depthWrite:false}));
  ring2.rotation.x=Math.PI/2.6;planet.add(ring2);
  planet.position.set(-120,105,cz-240);group.add(planet);
  const atmo=glowSprite(opts.ring,86,0.34);
  atmo.position.copy(planet.position);group.add(atmo);
  const moon=glowSprite('#cbb8ff',42,0.95);
  moon.position.set(150,130,cz-230);group.add(moon);
  const sunGlow=glowSprite('#ff9fd2',90,0.55);
  sunGlow.position.set(90,60,cz-260);group.add(sunGlow);
  // drifting cloud sprites
  const clouds:THREE.Sprite[]=[];
  for(let i=0;i<10;i++){
    const cl=glowSprite(i%2?'#a855f7':'#ff2d95',60+r()*70,0.10+r()*0.08);
    cl.position.set((r()-0.5)*360,55+r()*70,cz-120-r()*160);
    cl.scale.y*=0.32;group.add(cl);clouds.push(cl);
  }
  const update=(dt:number,t:number)=>{
    planet.rotation.y+=dt*0.008;
    stars.rotation.y=t*0.0022;
    stars2.rotation.y=t*0.0016;
    starMat.opacity=0.78+Math.sin(t*0.9)*0.1;
    starMat2.opacity=0.45+Math.sin(t*1.7+2)*0.16;
    for(let i=0;i<clouds.length;i++){
      clouds[i]!.position.x+=dt*(0.7+i*0.05);
      if(clouds[i]!.position.x>220)clouds[i]!.position.x=-220;
    }
  };
  return{group,update};
}
/** Ambient particle field (motes / fireflies / code rain / spores). */
export function ambientParticles(color:string,count:number,
  area:{x:number;zMin:number;zMax:number;height:number},size=0.14,seed=7){
  const r=rng(seed),pos=new Float32Array(count*3),base=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    base[i*3]=(r()-0.5)*2*area.x;
    base[i*3+1]=0.4+r()*area.height;
    base[i*3+2]=area.zMin+r()*(area.zMax-area.zMin);
  }
  pos.set(base);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const points=new THREE.Points(geo,new THREE.PointsMaterial({color,size,
    transparent:true,opacity:0.75,depthWrite:false,
    blending:THREE.AdditiveBlending}));
  const update=(t:number)=>{
    const a=geo.attributes.position as THREE.BufferAttribute;
    for(let i=0;i<count;i++){
      a.array[i*3]=base[i*3]!+Math.sin(t*0.35+i*1.7)*0.9;
      a.array[i*3+1]=base[i*3+1]!+Math.sin(t*0.6+i*2.3)*0.45;
      a.array[i*3+2]=base[i*3+2]!+Math.cos(t*0.28+i)*0.9;
    }
    a.needsUpdate=true;
  };
  return{points,update};
}
