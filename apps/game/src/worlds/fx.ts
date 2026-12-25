import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {createGltfLoader} from '../assets/gltfLoader';
import type {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mergeStaticMeshes} from '../assets/optimize';
import {SCULTA_PROPS,scultaPropUrl} from '../assets/manifest';
import {collectPickups,pickupAvailable,type DestructibleKind,
  type PickupKind,type PickupState} from './physics';

/** DREAMFALL 0.9 engine foundations (Phase 1 graphics, §4 of
 *  docs/MONUMENTAL-REDESIGN-0.9.md): image-based lighting from each
 *  world's sky gradient, generated PBR normal/roughness maps from the
 *  same procedural drawings as the albedo, a soft round-sprite particle
 *  system (replacing square PointsMaterial points), a real water shader
 *  (glyph scroll + fresnel + ripple rings + shore foam), and geometry /
 *  material caches so monument density does not mint a new
 *  RoundedBoxGeometry + material per box() call.
 *  Everything is procedural canvas/GLSL — zero external assets, and every
 *  system degrades by quality tier without touching collision/gates. */

const rng=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;
  return seed/4294967296};

// ---------------------------------------------------------------------------
// Geometry + material caches (draw-call / memory budget, §4.5)
// ---------------------------------------------------------------------------
const geoCache=new Map<string,THREE.BufferGeometry>();
export function roundedBoxGeo(w:number,h:number,d:number):THREE.BufferGeometry{
  const key=`rb:${w.toFixed(2)},${h.toFixed(2)},${d.toFixed(2)}`;
  let geo=geoCache.get(key);
  if(!geo){
    const r=Math.min(0.16,Math.min(w,h,d)*0.3);
    geo=r>0.015?new RoundedBoxGeometry(w,h,d,2,r)
      :new THREE.BoxGeometry(w,h,d);
    geoCache.set(key,geo);
  }
  return geo;
}
export function cylinderGeo(rt:number,rb:number,h:number,seg=24):
    THREE.BufferGeometry{
  const key=`cy:${rt.toFixed(2)},${rb.toFixed(2)},${h.toFixed(2)},${seg}`;
  let geo=geoCache.get(key);
  if(!geo){geo=new THREE.CylinderGeometry(rt,rb,h,seg);geoCache.set(key,geo)}
  return geo;
}
export const geometryCacheSize=()=>geoCache.size;

const glowCache=new Map<string,THREE.MeshStandardMaterial>();
/** Shared emissive material per colour+intensity (trim/glow discipline:
 *  normalised intensities so bloom separates glow from lit surface). */
export function glowMaterial(color:string,intensity=1.4):
    THREE.MeshStandardMaterial{
  const key=`${color}:${intensity.toFixed(2)}`;
  let m=glowCache.get(key);
  if(!m){
    m=new THREE.MeshStandardMaterial({color,emissive:color,
      emissiveIntensity:intensity,roughness:0.4,metalness:0.05,
      envMapIntensity:0.5});
    glowCache.set(key,m);
  }
  return m;
}

// ---------------------------------------------------------------------------
// IBL environment: equirect canvas from the world sky gradient + accent
// light blobs (planet/sun). scene.environment picks this up through
// three's internal PMREM conversion — brass/obsidian/marble finally have
// something to reflect (§4.1, the cheapest big visual win).
// ---------------------------------------------------------------------------
export function environmentTexture(top:string,mid:string,horizon:string,
    accent:string):THREE.Texture{
  const cv=document.createElement('canvas');cv.width=512;cv.height=256;
  const c=cv.getContext('2d')!;
  const g=c.createLinearGradient(0,0,0,256);
  g.addColorStop(0,top);g.addColorStop(0.42,mid);
  g.addColorStop(0.58,horizon);g.addColorStop(0.72,mid);
  g.addColorStop(1,'#0a0518');
  c.fillStyle=g;c.fillRect(0,0,512,256);
  // bright accent sources so metal reflections have direction + sparkle
  const blob=(x:number,y:number,r:number,color:string,a:number)=>{
    const rg=c.createRadialGradient(x,y,2,x,y,r);
    rg.addColorStop(0,color);rg.addColorStop(1,'rgba(0,0,0,0)');
    c.globalAlpha=a;c.fillStyle=rg;
    c.beginPath();c.arc(x,y,r,0,7);c.fill();c.globalAlpha=1;
  };
  blob(120,92,86,accent,0.95);       // planet / key light
  blob(392,118,58,'#ffffff',0.75);   // moon / fill
  blob(256,150,120,horizon,0.55);    // horizon bounce
  blob(40,60,44,'#22d3ee',0.5);
  const tex=new THREE.CanvasTexture(cv);
  tex.mapping=THREE.EquirectangularReflectionMapping;
  tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}
/** Apply IBL to a scene + set a sane default env intensity. Materials
 *  opt up (brass 1.1, obsidian 1.2) or down (moss 0.25) individually. */
export function applyEnvironment(scene:THREE.Scene,top:string,mid:string,
    horizon:string,accent:string,intensity=0.85){
  scene.environment=environmentTexture(top,mid,horizon,accent);
  scene.environmentIntensity=intensity;
}

// ---------------------------------------------------------------------------
// Generated PBR maps: normal + roughness derived from a height drawing
// (plate seams become grooves, bark becomes relief, glyphs vary gloss).
// ---------------------------------------------------------------------------
function heightCanvas(size:number,
    draw:(c:CanvasRenderingContext2D,s:number)=>void):HTMLCanvasElement{
  const cv=document.createElement('canvas');cv.width=cv.height=size;
  const c=cv.getContext('2d')!;
  c.fillStyle='#808080';c.fillRect(0,0,size,size);
  draw(c,size);
  return cv;
}
export function normalMapFromHeight(cv:HTMLCanvasElement,strength=2.2,
    repeat=1):THREE.Texture{
  const s=cv.width;
  const src=cv.getContext('2d')!.getImageData(0,0,s,s).data;
  const out=document.createElement('canvas');out.width=out.height=s;
  const oc=out.getContext('2d')!;
  const img=oc.createImageData(s,s);
  const hAt=(x:number,y:number)=>
    src[(((y+s)%s)*s+((x+s)%s))*4]!/255;
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const dx=(hAt(x-1,y)-hAt(x+1,y))*strength;
    const dy=(hAt(x,y-1)-hAt(x,y+1))*strength;
    const inv=1/Math.hypot(dx,dy,1);
    const i=(y*s+x)*4;
    img.data[i]=(-dx*inv*0.5+0.5)*255;
    img.data[i+1]=(dy*inv*0.5+0.5)*255;
    img.data[i+2]=(inv*0.5+0.5)*255;
    img.data[i+3]=255;
  }
  oc.putImageData(img,0,0);
  const tex=new THREE.CanvasTexture(out);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(repeat,repeat);
  tex.anisotropy=8;
  return tex;
}
export function roughnessMapFromHeight(cv:HTMLCanvasElement,
    base=0.72,contrast=0.5,repeat=1):THREE.Texture{
  const s=cv.width;
  const src=cv.getContext('2d')!.getImageData(0,0,s,s).data;
  const out=document.createElement('canvas');out.width=out.height=s;
  const oc=out.getContext('2d')!;
  const img=oc.createImageData(s,s);
  for(let i=0;i<s*s;i++){
    const h=src[i*4]!/255;
    const v=Math.max(0.05,Math.min(1,base+(0.5-h)*contrast))*255;
    img.data[i*4]=img.data[i*4+1]=img.data[i*4+2]=v;
    img.data[i*4+3]=255;
  }
  oc.putImageData(img,0,0);
  const tex=new THREE.CanvasTexture(out);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(repeat,repeat);
  tex.anisotropy=8;
  return tex;
}
/** Riveted-plate PBR pair (clock brass/steel): seam grooves + rivets. */
export function platePbr(repeat=3){
  const cv=heightCanvas(256,(c,s)=>{
    const r=rng(7);
    for(let i=0;i<900;i++){
      const v=110+Math.floor(r()*40);
      c.fillStyle=`rgb(${v},${v},${v})`;c.fillRect(r()*s,r()*s,3,3);
    }
    c.strokeStyle='#2a2a2a';c.lineWidth=5;c.strokeRect(2,2,s-4,s-4);
    c.beginPath();c.moveTo(s/2,0);c.lineTo(s/2,s);
    c.moveTo(0,s/2);c.lineTo(s,s/2);c.stroke();
    c.fillStyle='#e8e8e8';
    for(const [x,y] of [[14,14],[s-14,14],[14,s-14],[s-14,s-14],
        [s/2,14],[s/2,s-14],[14,s/2],[s-14,s/2]] as const){
      c.beginPath();c.arc(x,y,5,0,7);c.fill();
    }
  });
  return{normalMap:normalMapFromHeight(cv,2.4,repeat),
    roughnessMap:roughnessMapFromHeight(cv,0.42,0.55,repeat)};
}
/** Bark/moss PBR pair (burrow/wonderland organic relief). */
export function barkPbr(repeat=3){
  const cv=heightCanvas(256,(c,s)=>{
    const r=rng(55);
    for(let x=0;x<s;x+=8){
      const v=70+Math.floor(r()*90);
      c.fillStyle=`rgb(${v},${v},${v})`;
      c.fillRect(x+r()*4,0,4+r()*6,s);
    }
    for(let i=0;i<240;i++){
      const v=120+Math.floor(r()*70);
      c.fillStyle=`rgba(${v},${v},${v},0.5)`;
      c.beginPath();c.arc(r()*s,r()*s,4+r()*18,0,7);c.fill();
    }
  });
  return{normalMap:normalMapFromHeight(cv,2.8,repeat),
    roughnessMap:roughnessMapFromHeight(cv,0.9,0.3,repeat)};
}
/** Code-glyph PBR pair (void obsidian: glyphs are polished inlay). */
export function codePbr(repeat=2){
  const cv=heightCanvas(256,(c,s)=>{
    const r=rng(123);
    c.font='700 15px monospace';c.textAlign='center';
    const glyphs='01<>/{}[]=+*#ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾇ';
    for(let x=10;x<s;x+=18)for(let y=12;y<s;y+=17){
      if(r()<0.32)continue;
      c.fillStyle='#d8d8d8';
      c.fillText(glyphs[Math.floor(r()*glyphs.length)]!,x,y);
    }
  });
  return{normalMap:normalMapFromHeight(cv,1.4,repeat),
    roughnessMap:roughnessMapFromHeight(cv,0.34,0.7,repeat)};
}
/** Radial brushed-metal normal for the bell (concentric lathe marks). */
export function brushedMetalPbr(repeat=1){
  const cv=heightCanvas(256,(c,s)=>{
    const r=rng(3);
    for(let i=0;i<2600;i++){
      const v=105+Math.floor(r()*46);
      c.fillStyle=`rgb(${v},${v},${v})`;
      c.fillRect(0,r()*s,s,1);
    }
  });
  return{normalMap:normalMapFromHeight(cv,1.1,repeat),
    roughnessMap:roughnessMapFromHeight(cv,0.3,0.45,repeat)};
}

// ---------------------------------------------------------------------------
// Soft particles: shader points, round sprite, per-particle size/alpha/
// phase. One pooled system per field (ambient motes, steam, spores,
// embers, mist, splash glyphs). Tier-scaled via setCount (draw range).
// ---------------------------------------------------------------------------
export interface SoftParticles{
  points:THREE.Points;
  update:(t:number)=>void;
  setCount:(n:number)=>void;
}
export function softParticles(opts:{
  count:number;color:string;size?:number;opacity?:number;
  area:{x:number;zMin:number;zMax:number;height:number;yBase?:number};
  seed?:number;drift?:number;rise?:number;
}):SoftParticles{
  const {count}=opts;
  const r=rng(opts.seed??7);
  const pos=new Float32Array(count*3);
  const seedAttr=new Float32Array(count);
  const sizeAttr=new Float32Array(count);
  for(let i=0;i<count;i++){
    pos[i*3]=(r()-0.5)*2*opts.area.x;
    pos[i*3+1]=(opts.area.yBase??0.4)+r()*opts.area.height;
    pos[i*3+2]=opts.area.zMin+r()*(opts.area.zMax-opts.area.zMin);
    seedAttr[i]=r()*Math.PI*2;
    sizeAttr[i]=0.55+r()*0.9;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geo.setAttribute('aSeed',new THREE.BufferAttribute(seedAttr,1));
  geo.setAttribute('aSize',new THREE.BufferAttribute(sizeAttr,1));
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{
      uTime:{value:0},
      uColor:{value:new THREE.Color(opts.color)},
      uSize:{value:(opts.size??0.16)*220},
      uOpacity:{value:opts.opacity??0.75},
      uDrift:{value:opts.drift??0.9},
      uRise:{value:opts.rise??0},
      uHeight:{value:opts.area.height},
      uYBase:{value:opts.area.yBase??0.4},
    },
    vertexShader:/* glsl */`
      attribute float aSeed; attribute float aSize;
      uniform float uTime,uSize,uDrift,uRise,uHeight,uYBase;
      varying float vAlpha;
      void main(){
        vec3 p=position;
        p.x+=sin(uTime*0.35+aSeed*3.1)*uDrift;
        p.z+=cos(uTime*0.28+aSeed*2.3)*uDrift;
        p.y+=sin(uTime*0.6+aSeed*4.7)*0.45;
        if(uRise>0.001){
          float span=max(uHeight,0.001);
          p.y=uYBase+mod(p.y-uYBase+uTime*uRise*(0.6+fract(aSeed)*0.7),span);
        }
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_PointSize=uSize*aSize/max(1.0,-mv.z);
        vAlpha=0.55+0.45*sin(uTime*1.4+aSeed*5.3);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:/* glsl */`
      uniform vec3 uColor; uniform float uOpacity;
      varying float vAlpha;
      void main(){
        float d=distance(gl_PointCoord,vec2(0.5));
        float a=smoothstep(0.5,0.05,d);
        a*=a; // soft round falloff, no square points
        gl_FragColor=vec4(uColor,a*uOpacity*vAlpha);
      }`,
  });
  const points=new THREE.Points(geo,mat);
  points.frustumCulled=false;
  return{
    points,
    update:(t:number)=>{mat.uniforms.uTime!.value=t},
    setCount:(n:number)=>geo.setDrawRange(0,Math.max(0,Math.min(count,n))),
  };
}

// ---------------------------------------------------------------------------
// Water shader: scrolling glyph cells + fresnel + ripple rings + shore
// foam. One shader for code lake / rivers / tea moat / pond (§4.2);
// per-world uniforms (glyph density, colours, flow direction).
// ---------------------------------------------------------------------------
export interface WaterRig{
  material:THREE.ShaderMaterial;
  update:(t:number)=>void;
  /** Splash/shot ripple at world (x,z). */
  ripple:(x:number,z:number,t:number)=>void;
}
export function createWater(opts:{
  deep:string;shallow:string;glyph:string;
  glyphDensity?:number;flow?:number;opacity?:number;
  /** Plane size in metres, for shore-foam edge fade. */
  sizeX:number;sizeZ:number;centerX?:number;centerZ?:number;
  /** Circular lake: radial shore fade instead of rectangular. */
  round?:boolean;
}):WaterRig{
  const ripples=Array.from({length:8},()=>new THREE.Vector4(0,0,-99,0));
  let rippleIdx=0;
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{
      uTime:{value:0},
      uDeep:{value:new THREE.Color(opts.deep)},
      uShallow:{value:new THREE.Color(opts.shallow)},
      uGlyph:{value:new THREE.Color(opts.glyph)},
      uDensity:{value:opts.glyphDensity??1},
      uFlow:{value:opts.flow??0.35},
      uOpacity:{value:opts.opacity??0.88},
      uSize:{value:new THREE.Vector2(opts.sizeX,opts.sizeZ)},
      uCenter:{value:new THREE.Vector2(opts.centerX??0,opts.centerZ??0)},
      uRipples:{value:ripples},uRound:{value:opts.round?1:0},
    },
    vertexShader:/* glsl */`
      varying vec3 vWorld; varying vec2 vUv;
      void main(){
        vUv=uv;
        vec4 wp=modelMatrix*vec4(position,1.0);
        vWorld=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader:/* glsl */`
      uniform float uTime,uDensity,uFlow,uOpacity;
      uniform vec3 uDeep,uShallow,uGlyph;
      uniform vec2 uSize,uCenter; uniform float uRound;
      uniform vec4 uRipples[8];
      varying vec3 vWorld; varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        vec2 p=vWorld.xz;
        // living-code glyph cells scrolling with the flow
        vec2 cell=vec2(p.x*1.4*uDensity,
          (p.y+uTime*uFlow*3.0)*1.4*uDensity);
        vec2 id=floor(cell); vec2 f=fract(cell);
        float h=hash(id);
        float glyph=step(0.45,h)
          *step(0.3,f.x)*step(f.x,0.7)*step(0.15,f.y)*step(f.y,0.85)
          *step(0.35,hash(id+7.0)+0.35*sin(uTime*2.0+h*40.0));
        // gentle wave normal perturbation for fresnel sparkle
        float wave=sin(p.x*1.7+uTime*1.6)*sin(p.y*1.9-uTime*1.3);
        vec3 viewDir=normalize(cameraPosition-vWorld);
        float fres=pow(1.0-max(viewDir.y,0.0),2.2);
        vec3 col=mix(uDeep,uShallow,0.35+0.3*wave+fres*0.45);
        col+=uGlyph*glyph*(0.55+0.45*sin(uTime*3.0+h*30.0));
        // ripple rings from shots / splashes / surfacing
        float ring=0.0;
        for(int i=0;i<8;i++){
          vec4 rp=uRipples[i];
          float age=uTime-rp.z;
          if(age<0.0||age>2.4)continue;
          float d=distance(p,rp.xy);
          ring+=smoothstep(0.35,0.0,abs(d-age*2.6))
            *(1.0-age/2.4)*rp.w;
        }
        col+=uGlyph*ring*0.9;
        // shore foam: glyph-bright edge fade near the plane border
        vec2 e=abs(p-uCenter)/(uSize*0.5);
        float edge=mix(max(e.x,e.y),
          length(p-uCenter)/(uSize.x*0.5),uRound);
        float foam=smoothstep(0.86,0.995,edge)
          *(0.5+0.5*sin(uTime*2.4+p.x*3.0+p.y*2.0));
        col+=uGlyph*foam*0.5;
        float alpha=uOpacity*(0.82+fres*0.18)
          *smoothstep(1.02,0.97,edge);
        gl_FragColor=vec4(col,alpha);
      }`,
  });
  return{
    material,
    update:(t:number)=>{material.uniforms.uTime!.value=t},
    ripple:(x:number,z:number,t:number)=>{
      ripples[rippleIdx++%8]!.set(x,z,t,1);
    },
  };
}

/** Fake volumetric light shaft / god-ray cone: additive, fresnel-faded
 *  edges, animated dust streaks scrolling down the beam, brighter core
 *  near the source, soft ground pool fade. Monument windows / canopy
 *  gaps / door seam (§4.1). Time is driven from the render loop via the
 *  shared shaft clock — builders never wire update() per shaft. */
const shaftMats:THREE.ShaderMaterial[]=[];
let shaftClockStarted=false;
function startShaftClock(){
  if(shaftClockStarted||typeof requestAnimationFrame!=='function')return;
  shaftClockStarted=true;
  const tick=(ms:number)=>{
    const t=ms/1000;
    for(let i=shaftMats.length-1;i>=0;i--){
      const m=shaftMats[i]!;
      // prune shafts from disposed scenes (no parent chain to a scene)
      if(!m.userData.alive?.()){shaftMats.splice(i,1);continue}
      m.uniforms.uTime!.value=t;
    }
    if(shaftMats.length)requestAnimationFrame(tick);
    else shaftClockStarted=false;
  };
  requestAnimationFrame(tick);
}
export function lightShaft(color:string,radiusTop:number,
    radiusBottom:number,height:number,opacity=0.16):THREE.Mesh{
  const geo=new THREE.CylinderGeometry(radiusTop,radiusBottom,height,20,1,true);
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,
    uniforms:{uColor:{value:new THREE.Color(color)},
      uOpacity:{value:opacity},uHeight:{value:height},
      uTime:{value:0},uSeed:{value:Math.random()*40}},
    vertexShader:/* glsl */`
      varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld;
      void main(){vUv=uv;
        vNormal=normalize(mat3(modelMatrix)*normal);
        vec4 wp=modelMatrix*vec4(position,1.0); vWorld=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader:/* glsl */`
      uniform vec3 uColor; uniform float uOpacity,uTime,uSeed;
      varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld;
      float hash(float n){return fract(sin(n)*43758.5453);}
      void main(){
        vec3 viewDir=normalize(cameraPosition-vWorld);
        float rim=abs(dot(normalize(vNormal),viewDir));
        // vertical profile: bright at source (top), pool fade at floor
        float vert=smoothstep(0.0,0.32,vUv.y)*smoothstep(1.0,0.72,vUv.y);
        float core=0.55+0.65*vUv.y;
        // dust streaks: angular bands drifting downward, seeded per shaft
        float band=sin((vUv.x*28.0+uSeed)*6.2831
          +sin(vUv.y*9.0-uTime*0.35+uSeed)*1.6);
        float streak=0.78+0.22*band;
        float dust=0.85+0.3*hash(floor(vUv.x*36.0+uSeed)
          +floor(vUv.y*14.0+uTime*0.55)*57.0);
        float a=uOpacity*pow(rim,1.6)*vert*core*streak*dust;
        // slight warm-core lift so bloom picks the beam up as a god ray
        vec3 col=uColor*(1.0+0.55*pow(rim,3.0)*vUv.y);
        gl_FragColor=vec4(col,a);
      }`,
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.renderOrder=5;
  mesh.userData.noAO=true; // volume, not a surface — keep out of GTAO G-buffer
  mat.userData.alive=()=>{
    let o:THREE.Object3D|null=mesh;
    while(o){if((o as THREE.Scene).isScene)return true;o=o.parent}
    return false;
  };
  shaftMats.push(mat);
  startShaftClock();
  return mesh;
}

// ---------------------------------------------------------------------------
// Moving-platform visuals: mesh + live SolidBox per def. The builder owns
// the rig; Game reads poses from monument.ts for carry. De-rez platforms
// flicker in their warning window and drop their solid when vanished.
// ---------------------------------------------------------------------------
import {platformPoseAt,type MovingPlatformDef} from './monument';
import {solid,type SolidBox} from './physics';

export interface MovingPlatformRig{
  solids:SolidBox[];
  group:THREE.Group;
  update:(t:number)=>void;
}
export function createMovingPlatforms(
    defs:readonly MovingPlatformDef[],
    opts:{deck:THREE.Material;trim:THREE.Material;
      derez?:THREE.Material}):MovingPlatformRig{
  const group=new THREE.Group();
  const solids:SolidBox[]=[];
  const items=defs.map(def=>{
    const mesh=new THREE.Group();
    const slab=new THREE.Mesh(
      roundedBoxGeo(def.w,def.thickness,def.d),
      def.kind==='derez'?(opts.derez??opts.deck):opts.deck);
    slab.castShadow=true;slab.receiveShadow=true;mesh.add(slab);
    const trim=new THREE.Mesh(
      roundedBoxGeo(def.w+0.12,0.09,def.d+0.12),opts.trim);
    trim.position.y=def.thickness/2-0.02;mesh.add(trim);
    if(def.kind==='lift'){
      const gear=new THREE.Mesh(
        new THREE.TorusGeometry(Math.min(def.w,def.d)*0.34,0.14,8,20),
        opts.trim);
      gear.rotation.x=Math.PI/2;
      gear.position.y=-def.thickness/2-0.22;mesh.add(gear);
      mesh.userData.gear=gear;
    }
    if(def.kind==='pendulum'||def.kind==='shuttle'){
      const glowDisc=new THREE.Mesh(
        new THREE.CircleGeometry(Math.min(def.w,def.d)*0.42,20),
        new THREE.MeshBasicMaterial({color:'#22d3ee',transparent:true,
          opacity:0.5,side:THREE.DoubleSide,depthWrite:false,
          blending:THREE.AdditiveBlending}));
      glowDisc.rotation.x=Math.PI/2;
      glowDisc.position.y=-def.thickness/2-0.12;mesh.add(glowDisc);
    }
    group.add(mesh);
    const s=solid(def.from.x,def.from.z,def.w,def.d,
      def.from.y-def.thickness,def.from.y,'platform',def.id);
    solids.push(s);
    // pendulum chains to a fixed anchor above the swing midpoint
    let chains:THREE.Mesh[]=[];
    if(def.kind==='pendulum'){
      const chainMat=new THREE.MeshStandardMaterial({color:'#7a5a24',
        roughness:0.45,metalness:0.85});
      chains=[-1,1].map(()=>{
        const ch=new THREE.Mesh(
          new THREE.CylinderGeometry(0.045,0.045,1,6),chainMat);
        group.add(ch);return ch;
      });
    }
    return{def,mesh,solid:s,chains};
  });
  const anchor=new THREE.Vector3(),top=new THREE.Vector3(),
    mid=new THREE.Vector3(),dir=new THREE.Vector3(),
    up=new THREE.Vector3(0,1,0);
  const update=(t:number)=>{
    for(const it of items){
      const pose=platformPoseAt(it.def,t);
      it.mesh.position.set(pose.x,pose.y-it.def.thickness/2,pose.z);
      const gear=it.mesh.userData.gear as THREE.Mesh|undefined;
      if(gear)gear.rotation.z=t*1.4;
      if(it.def.kind==='derez'){
        const flicker=pose.warning
          ?(Math.sin(t*46)>0?0.85:0.18):pose.active?0.92:0;
        it.mesh.visible=flicker>0;
        it.mesh.traverse(o=>{
          const m=(o as THREE.Mesh).material as
            THREE.MeshStandardMaterial|undefined;
          if(m&&'opacity' in m){m.transparent=true;m.opacity=flicker}
        });
      }
      if(pose.active){
        it.solid.minX=pose.x-it.def.w/2;it.solid.maxX=pose.x+it.def.w/2;
        it.solid.minZ=pose.z-it.def.d/2;it.solid.maxZ=pose.z+it.def.d/2;
        it.solid.bottom=pose.y-it.def.thickness;it.solid.top=pose.y;
      }else{
        it.solid.bottom=-200;it.solid.top=-199; // vanished: no solid
      }
      if(it.chains.length){
        anchor.set((it.def.from.x+it.def.to.x)/2,
          Math.max(it.def.from.y,it.def.to.y)+7.5,
          (it.def.from.z+it.def.to.z)/2);
        it.chains.forEach((ch,i)=>{
          top.set(pose.x+(i?1:-1)*it.def.w*0.36,pose.y,pose.z);
          mid.addVectors(anchor,top).multiplyScalar(0.5);
          dir.subVectors(anchor,top);
          ch.position.copy(mid);
          ch.scale.set(1,dir.length(),1);
          ch.quaternion.setFromUnitVectors(up,dir.normalize());
        });
      }
    }
  };
  update(0);
  return{solids,group,update};
}

// ---------------------------------------------------------------------------
// Static batching (0.10 perf pass): merge static opaque meshes that share
// a material into one geometry per (material, shadow flags, spatial cell).
// This is the draw-call fix — arena/monument builders mint hundreds of
// small meshes (perimeter panels, skyline, trim, props); each was a draw
// call plus a shadow-pass draw. Merged cells keep frustum culling honest
// (a cell behind the camera is skipped whole) at the cost of baking
// transforms: batched meshes can never move again, so anything animated,
// raycast (colliders), transparent, or per-mesh-mutated must be excluded
// by the caller. Originals are removed; shared cached geometries are
// cloned before baking, never disposed.
// ---------------------------------------------------------------------------
export interface BatchOptions{
  /** Objects (and their subtrees) that must stay individual: colliders,
   *  animated meshes, beacons, anything mutated after build. */
  exclude?:Iterable<THREE.Object3D>;
  /** Spatial cell size in metres for frustum-culling buckets. */
  cellSize?:number;
  /** Groups smaller than this stay individual (merge overhead > gain). */
  minGroup?:number;
  /** Meshes that may merge visually but whose originals must stay in the
   *  graph for raycast identity (colliders): originals are hidden
   *  (visible=false skips render + shadow, Raycaster still hits them)
   *  instead of removed. Never use for anything toggled visible later. */
  hiddenOriginals?:Iterable<THREE.Object3D>;
}
export interface BatchReport{
  candidates:number; mergedMeshes:number; groups:number;
  drawsBefore:number; drawsAfter:number;
}

/** Worst-case draw census: one draw per visible Mesh/Line/Points/Sprite
 *  (InstancedMesh = one total) + one shadow-pass draw per castShadow
 *  mesh. Frustum culling lowers the real per-frame count; this is the
 *  budget number builders are held to. */
export function drawCensus(root:THREE.Object3D){
  let draws=0,shadowDraws=0,meshes=0,instanced=0,lines=0,points=0,
    sprites=0,triangles=0,lights=0;
  root.updateMatrixWorld(true);
  const walk=(o:THREE.Object3D)=>{
    if(o.visible===false)return;
    if((o as THREE.Light).isLight)lights++;
    const m=o as THREE.Mesh;
    if((o as THREE.InstancedMesh).isInstancedMesh){
      instanced++;draws++;if(m.castShadow)shadowDraws++;
      const g=m.geometry;
      triangles+=((g.index?g.index.count:g.attributes.position!.count)/3)*
        (o as THREE.InstancedMesh).count;
    }else if(m.isMesh){
      meshes++;draws++;if(m.castShadow)shadowDraws++;
      const g=m.geometry;
      triangles+=(g.index?g.index.count:g.attributes.position!.count)/3;
    }else if((o as THREE.LineSegments).isLineSegments){lines++;draws++}
    else if((o as THREE.Points).isPoints){points++;draws++}
    else if((o as THREE.Sprite).isSprite){sprites++;draws++}
    for(const c of o.children)walk(c);
  };
  walk(root);
  return{draws,shadowDraws,total:draws+shadowDraws,meshes,instanced,
    lines,points,sprites,triangles:Math.round(triangles),lights};
}

function materialKey(m:THREE.Material):string|null{
  const s=m as THREE.MeshStandardMaterial;
  const isStd=(m as THREE.MeshStandardMaterial).isMeshStandardMaterial;
  const isBasic=(m as THREE.MeshBasicMaterial).isMeshBasicMaterial;
  const isLine=(m as THREE.LineBasicMaterial).isLineBasicMaterial;
  if(!isStd&&!isBasic&&!isLine)return null;
  const tex=(t:THREE.Texture|null|undefined)=>t?t.uuid:'-';
  const col=(c:THREE.Color|undefined)=>c?c.getHexString():'-';
  return[m.type,col(s.color),isStd?col(s.emissive):'-',
    isStd?s.emissiveIntensity:0,isStd?s.roughness:0,isStd?s.metalness:0,
    tex(s.map),isStd?tex(s.emissiveMap):'-',isStd?tex(s.normalMap):'-',
    isStd?tex(s.roughnessMap):'-',isStd?tex(s.metalnessMap):'-',
    isStd?tex(s.aoMap):'-',isStd?tex(s.bumpMap):'-',
    m.transparent,m.opacity,m.side,m.depthWrite,m.blending,
    isStd?s.envMapIntensity:0,isStd?s.flatShading:false,
    s.vertexColors,s.wireframe,s.fog,
    isStd?`${s.normalScale.x},${s.normalScale.y}`:'-',
  ].join('|');
}

/** Replace duplicate materials (same type + every render-relevant prop)
 *  with the first instance, so loop-minted `std({color})` one-offs share
 *  one material — fewer programs/state changes and bigger batch groups.
 *  Excluded subtrees keep their own materials (per-mesh mutation). */
export function dedupeMaterials(root:THREE.Object3D,
    exclude?:Iterable<THREE.Object3D>):number{
  const excluded=new Set<THREE.Object3D>();
  if(exclude)for(const o of exclude)o.traverse(c=>excluded.add(c));
  const byKey=new Map<string,THREE.Material>();
  let replaced=0;
  const walk=(o:THREE.Object3D,blocked:boolean)=>{
    const nowBlocked=blocked||excluded.has(o)||!!o.userData.noBatch;
    if(!nowBlocked){
      const m=o as THREE.Mesh;
      if((m.isMesh||(o as THREE.LineSegments).isLineSegments)
          &&!Array.isArray(m.material)){
        const key=materialKey(m.material);
        if(key){
          const first=byKey.get(key);
          if(first&&first!==m.material){m.material=first;replaced++}
          else byKey.set(key,m.material);
        }
      }
    }
    for(const c of o.children)walk(c,nowBlocked);
  };
  walk(root,false);
  return replaced;
}

/** Merge each animated group's static children per material into one
 *  mesh (0.24.15 perf): gear spinners/beacons are excluded from static
 *  batching because they rotate/bob, but their teeth/parts never move
 *  relative to the group — Ch.1 carried 127 unmerged brass meshes this
 *  way. Subtrees rooted at another listed animated object are left
 *  alone so nested animation survives. */
export function mergeAnimatedChildren(groups:readonly THREE.Object3D[]):number{
  const listed=new Set(groups);
  let mergedAway=0;
  for(const group of groups){
    const meshes:THREE.Mesh[]=[];
    const walk=(o:THREE.Object3D,root:boolean)=>{
      if(!root&&listed.has(o))return;
      const m=o as THREE.Mesh;
      if(!root&&m.isMesh&&!(o as THREE.InstancedMesh).isInstancedMesh
          &&!Array.isArray(m.material)&&m.visible
          &&!m.userData.noBatch&&!m.userData.destructibleId
          &&!m.userData.monumentObjective
          &&m.geometry.attributes.position
          &&m.geometry.attributes.normal&&m.geometry.attributes.uv)
        meshes.push(m);
      for(const c of o.children)walk(c,false);
    };
    walk(group,true);
    if(meshes.length<2)continue;
    group.updateMatrixWorld(true);
    const inv=new THREE.Matrix4().copy(group.matrixWorld).invert();
    const byMat=new Map<string,THREE.Mesh[]>();
    for(const m of meshes){
      const key=[(m.material as THREE.Material).uuid,
        m.castShadow?1:0,m.receiveShadow?1:0,
        m.geometry.index?'i':'n'].join('|');
      const list=byMat.get(key);
      if(list)list.push(m);else byMat.set(key,[m]);
    }
    for(const list of byMat.values()){
      if(list.length<2)continue;
      const geos=list.map(m=>{
        const g=m.geometry.clone();
        for(const name of Object.keys(g.attributes))
          if(name!=='position'&&name!=='normal'&&name!=='uv')
            g.deleteAttribute(name);
        g.applyMatrix4(new THREE.Matrix4()
          .multiplyMatrices(inv,m.matrixWorld));
        return g;
      });
      const merged=mergeGeometries(geos,false);
      if(!merged){for(const g of geos)g.dispose();continue}
      merged.computeBoundingSphere();
      const mesh=new THREE.Mesh(merged,list[0]!.material);
      mesh.castShadow=list[0]!.castShadow;
      mesh.receiveShadow=list[0]!.receiveShadow;
      mesh.name=`animated-merged:${list.length}`;
      group.add(mesh);
      for(const m of list)m.removeFromParent();
      mergedAway+=list.length-1;
    }
  }
  return mergedAway;
}

export function batchStaticMeshes(root:THREE.Object3D,
    opts:BatchOptions={}):BatchReport{
  const cell=opts.cellSize??32, minGroup=opts.minGroup??2;
  const keepHidden=new Set<THREE.Object3D>(opts.hiddenOriginals??[]);
  const excluded=new Set<THREE.Object3D>();
  if(opts.exclude)for(const o of opts.exclude)o.traverse(c=>excluded.add(c));
  const before=drawCensus(root);
  root.updateMatrixWorld(true);
  const groups=new Map<string,THREE.Mesh[]>();
  const lineGroups=new Map<string,THREE.LineSegments[]>();
  let candidates=0;
  const pos=new THREE.Vector3();
  const walk=(o:THREE.Object3D,blocked:boolean)=>{
    const nowBlocked=blocked||excluded.has(o)||!!o.userData.noBatch;
    if(!nowBlocked)consider(o);
    for(const c of o.children)walk(c,nowBlocked);
  };
  const consider=(o:THREE.Object3D)=>{
    if((o as THREE.LineSegments).isLineSegments){
      const l=o as THREE.LineSegments;
      if(Array.isArray(l.material)||!l.visible||l.renderOrder!==0)return;
      candidates++;
      l.getWorldPosition(pos);
      const key=['line',(l.material as THREE.Material).uuid,
        Math.floor(pos.x/cell),Math.floor(pos.z/cell)].join('|');
      const list=lineGroups.get(key);
      if(list)list.push(l);else lineGroups.set(key,[l]);
      return;
    }
    const m=o as THREE.Mesh;
    if(!m.isMesh||(o as THREE.InstancedMesh).isInstancedMesh)return;
    if(Array.isArray(m.material))return;
    const mat=m.material as THREE.Material;
    // Transparent glow batches too when it doesn't write depth
    // (0.24.15 perf): one merged glow mesh sorts as a unit, and
    // depthWrite=false means no self-occlusion artifacts.
    if((mat.transparent&&mat.depthWrite)
      ||(mat as THREE.ShaderMaterial).isShaderMaterial)return;
    if(!m.visible||m.renderOrder!==0||!m.frustumCulled)return;
    if(m.userData.noBatch||m.userData.monumentObjective||
       m.userData.destructibleId||m.userData.dummy)return;
    const g=m.geometry;
    if(!g.attributes.position||!g.attributes.normal||!g.attributes.uv)return;
    if(Object.keys(g.morphAttributes).length)return;
    candidates++;
    // Tiny props don't cast (0.24.15 perf): sub-0.35m casters cost a
    // shadow draw each for an invisible shadow.
    if(m.castShadow){
      m.geometry.computeBoundingSphere();
      const r=(m.geometry.boundingSphere?.radius??1)
        *Math.max(m.scale.x,m.scale.y,m.scale.z);
      if(r<0.35)m.castShadow=false;
    }
    m.getWorldPosition(pos);
    const key=[mat.uuid,m.castShadow?1:0,m.receiveShadow?1:0,
      g.index?'i':'n',
      Math.floor(pos.x/cell),Math.floor(pos.z/cell)].join('|');
    const list=groups.get(key);
    if(list)list.push(m);else groups.set(key,[m]);
  };
  walk(root,false);
  let mergedMeshes=0,groupCount=0;
  for(const list of groups.values()){
    if(list.length<minGroup)continue;
    const geos:THREE.BufferGeometry[]=[];
    for(const m of list){
      const g=m.geometry.clone();
      // keep only the attributes every candidate shares, so merge never
      // fails on a stray tangent/color attribute
      for(const name of Object.keys(g.attributes))
        if(name!=='position'&&name!=='normal'&&name!=='uv')
          g.deleteAttribute(name);
      g.applyMatrix4(m.matrixWorld);
      geos.push(g);
    }
    const merged=mergeGeometries(geos,false);
    if(!merged){for(const g of geos)g.dispose();continue}
    merged.computeBoundingSphere();
    const first=list[0]!;
    const mesh=new THREE.Mesh(merged,first.material);
    mesh.castShadow=first.castShadow;
    mesh.receiveShadow=first.receiveShadow;
    mesh.name=`batched:${list.length}`;
    mesh.userData.batched=list.length;
    mesh.matrixAutoUpdate=false;
    root.add(mesh);
    for(const m of list){
      if(keepHidden.has(m)){m.visible=false;m.matrixAutoUpdate=false;
        m.userData.batchedHidden=true}
      else m.removeFromParent();
    }
    mergedMeshes+=list.length;groupCount++;
  }
  for(const list of lineGroups.values()){
    if(list.length<minGroup)continue;
    const geos=list.map(l=>{
      const g=l.geometry.clone();
      for(const name of Object.keys(g.attributes))
        if(name!=='position')g.deleteAttribute(name);
      g.applyMatrix4(l.matrixWorld);
      return g;
    });
    const merged=mergeGeometries(geos,false);
    if(!merged){for(const g of geos)g.dispose();continue}
    merged.computeBoundingSphere();
    const lines=new THREE.LineSegments(merged,list[0]!.material);
    lines.name=`batched-lines:${list.length}`;
    lines.userData.batched=list.length;
    lines.matrixAutoUpdate=false;
    root.add(lines);
    for(const l of list)l.removeFromParent();
    mergedMeshes+=list.length;groupCount++;
  }
  const after=drawCensus(root);
  return{candidates,mergedMeshes,groups:groupCount,
    drawsBefore:before.total,drawsAfter:after.total};
}

/** Fog-aware distance culling for batched cells: a cell whose nearest
 *  point is past fog.far is fully fogged out, so skip its draw entirely.
 *  Zero pop-in by construction. Call from the world's update(); the
 *  camera is found in the scene (Game adds it) and cached. */
export function makeDistanceCuller(root:THREE.Object3D){
  const cells:THREE.Mesh[]=[];
  root.traverse(o=>{
    if((o as THREE.Mesh).isMesh&&o.userData.batched)cells.push(o as THREE.Mesh);
  });
  let camera:THREE.Camera|null=null;
  const centre=new THREE.Vector3();
  return{
    cellCount:cells.length,
    update(){
      const scene=root as THREE.Scene;
      if(!camera||!camera.parent){
        camera=null;
        scene.traverse(o=>{
          if(!camera&&(o as THREE.PerspectiveCamera).isPerspectiveCamera)
            camera=o as THREE.Camera;
        });
        if(!camera)return;
      }
      const fog=scene.fog as THREE.Fog|null;
      const far=fog&&'far'in fog?fog.far:Infinity;
      if(!Number.isFinite(far))return;
      camera.getWorldPosition(centre);
      for(const cellMesh of cells){
        const bs=cellMesh.geometry.boundingSphere;
        if(!bs)continue;
        const d=centre.distanceTo(bs.center)-bs.radius;
        cellMesh.visible=d<far;
      }
    },
  };
}

// ---------------------------------------------------------------------------
// 0.10 Pass 4/5 dressing + interactables. Everything here is instanced or
// merged so richer terrain/interactables cost single-digit draw calls:
// scatter/skyline/pickups = one InstancedMesh per layer/kind, blast FX =
// a fixed pool, Sculta GLBs merge by material before cloning.
// ---------------------------------------------------------------------------
export interface ScatterPoint{x:number;y:number;z:number;s:number;
  sy?:number;ry?:number;tilt?:number}
/** One InstancedMesh for a whole scatter layer (rocks/grass/crystals/
 *  gears/flowers/skyline silhouettes). No shadow pass by default —
 *  ground detail reading through fog/ambient occlusion beats 300
 *  shadow draws; hero props still cast. */
export function instancedScatter(geometry:THREE.BufferGeometry,
    material:THREE.Material,points:readonly ScatterPoint[],
    label='scatter'):THREE.InstancedMesh{
  const inst=new THREE.InstancedMesh(geometry,material,points.length);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),
    e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3();
  points.forEach((p,i)=>{
    e.set(p.tilt??0,p.ry??0,(p.tilt??0)*0.6);q.setFromEuler(e);
    v.set(p.x,p.y,p.z);sc.set(p.s,p.s*(p.sy??1),p.s);
    m4.compose(v,q,sc);inst.setMatrixAt(i,m4);
  });
  inst.instanceMatrix.needsUpdate=true;
  inst.name=`scatter:${label}`;
  inst.userData.scatterCount=points.length;
  inst.receiveShadow=true;
  return inst;
}
/** Deterministic scatter points in an annulus/rect via a caller clear()
 *  test (blocks/pads/route), so dressing never lands inside gameplay
 *  geometry. Returns however many fit within the guard budget. */
export function scatterPoints(seed:number,count:number,
    place:(r:()=>number)=>{x:number;y:number;z:number;s:number;
      sy?:number;ry?:number;tilt?:number}|null):ScatterPoint[]{
  const r=rng(seed);const out:ScatterPoint[]=[];
  let guard=0;
  while(out.length<count&&guard++<count*14){
    const p=place(r);if(p)out.push(p);
  }
  return out;
}

export interface PropPalette{body:THREE.Material;dark:THREE.Material;
  glow:THREE.Material;accent:THREE.Material}
/** Shootable interactable prop visuals (Pass 5), 2-3 meshes each —
 *  they stay unbatched (destructibleId identity), so mesh count is the
 *  draw budget. Group origin: base centre, except hanging (crate
 *  centre, chain rises +3m) and switch (base, orb at 1.55m).
 *  Caller tags every mesh userData.destructibleId + colliders. */
export function interactableProp(kind:Exclude<DestructibleKind,'pillar'>,
    pal:PropPalette):THREE.Group{
  const g=new THREE.Group();g.name=`interactable:${kind}`;
  const add=(geo:THREE.BufferGeometry,m:THREE.Material,
      x=0,y=0,z=0,shadow=false)=>{
    const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);
    mesh.castShadow=shadow;mesh.receiveShadow=true;g.add(mesh);
    return mesh;
  };
  if(kind==='barrel'){
    add(cylinderGeo(0.55,0.6,1.25,18),pal.body,0,0.63,0);
    const band=add(new THREE.TorusGeometry(0.57,0.07,8,22),pal.glow,0,0.85,0);
    band.rotation.x=Math.PI/2;
  }else if(kind==='crystal'){
    const main=add(new THREE.OctahedronGeometry(0.85),pal.glow,0,1.25,0);
    main.scale.set(0.72,1.55,0.72);
    add(cylinderGeo(0.7,0.95,0.35,10),pal.dark,0,0.18,0);
  }else if(kind==='cover'){
    add(roundedBoxGeo(3.4,1.5,0.9),pal.body,0,0.75,0);
    add(roundedBoxGeo(3.5,0.18,1.0),pal.glow,0,1.55,0);
  }else if(kind==='hanging'){
    add(roundedBoxGeo(1.5,1.5,1.5),pal.body,0,0,0,true);
    const band=add(new THREE.TorusGeometry(0.95,0.08,8,24),pal.glow,0,0,0);
    band.rotation.x=Math.PI/2;
    add(cylinderGeo(0.06,0.06,3.1,8),pal.dark,0,2.3,0);
  }else{ // switch
    add(cylinderGeo(0.09,0.16,1.45,10),pal.body,0,0.72,0);
    add(new THREE.OctahedronGeometry(0.34),pal.glow,0,1.68,0);
  }
  return g;
}
/** Bounce-pad visual (disc + holo ring, 2 draws; ring spins in the
 *  caller's update via the returned ring). Pair with bouncePadVolume. */
export function bouncePadVisual(color:string,pal:PropPalette){
  const g=new THREE.Group();g.name='bounce-pad';
  const disc=new THREE.Mesh(cylinderGeo(1.55,1.85,0.34,24),
    glowMaterial(color,1.5));
  disc.position.y=0.17;disc.receiveShadow=true;g.add(disc);
  void pal;
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.3,0.07,8,36),
    new THREE.MeshBasicMaterial({color}));
  ring.rotation.x=Math.PI/2;ring.position.y=1.35;
  ring.userData.noBatch=true;g.add(ring);
  return{group:g,ring};
}

/** Explosion/drop flash pool: 6 additive spheres reused, zero lights,
 *  zero per-blast allocation. burst() at a destructible fall. */
export function makeBlastFx(scene:THREE.Scene){
  const pool:{mesh:THREE.Mesh;t:number;radius:number}[]=[];
  for(let i=0;i<6;i++){
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),
      new THREE.MeshBasicMaterial({color:'#ffc440',transparent:true,
        opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
    mesh.visible=false;mesh.name='blast-fx';scene.add(mesh);
    pool.push({mesh,t:1,radius:5});
  }
  let next=0;
  return{
    burst(x:number,y:number,z:number,radius:number,color='#ffc440'){
      const p=pool[next++%pool.length]!;
      p.mesh.position.set(x,y,z);p.radius=Math.max(1.5,radius);
      (p.mesh.material as THREE.MeshBasicMaterial).color.set(color);
      p.t=0;p.mesh.visible=true;
    },
    update(dt:number){
      for(const p of pool){
        if(p.t>=1){p.mesh.visible=false;continue}
        p.t=Math.min(1,p.t+dt/0.45);
        const s=0.4+p.radius*p.t;
        p.mesh.scale.set(s,s*0.72,s);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity=
          0.55*(1-p.t);
      }
    },
  };
}

const PICKUP_COLORS:Record<PickupKind,string>={
  health:'#78ffaa',ammo:'#ff9a3c',coin:'#ffc440',matter:'#ff2d95'};
function pickupGeometry(kind:PickupKind):THREE.BufferGeometry{
  if(kind==='health'){
    const a=new THREE.BoxGeometry(0.62,0.2,0.2);
    const b=new THREE.BoxGeometry(0.2,0.62,0.2);
    return mergeGeometries([a,b])!;
  }
  if(kind==='ammo')return roundedBoxGeo(0.55,0.4,0.4);
  if(kind==='coin'){
    const g=new THREE.CylinderGeometry(0.34,0.34,0.1,20);
    g.rotateX(Math.PI/2);return g;
  }
  const g=new THREE.OctahedronGeometry(0.38);g.scale(0.75,1.35,0.75);
  return g;
}
export interface PickupRig{
  states:PickupState[];
  /** Bob/spin + respawn visibility. tSec = same clock as collect(). */
  update:(tSec:number)=>void;
  /** Game hook: call each frame with player feet pos + match time;
   *  returns pickups collected this frame for Game to apply. */
  collect:(pos:{x:number;y:number;z:number},tSec:number)=>PickupState[];
}
/** Instanced pickups: one draw per kind present, matrices rewritten
 *  per frame for bob/spin/hide-on-taken (≤16 pads, trivial cost). */
export function makePickupRig(scene:THREE.Scene,
    states:PickupState[]):PickupRig{
  const byKind=new Map<PickupKind,PickupState[]>();
  for(const s of states){
    const list=byKind.get(s.kind)??[];list.push(s);byKind.set(s.kind,list);
  }
  const layers:{inst:THREE.InstancedMesh;list:PickupState[]}[]=[];
  for(const [kind,list] of byKind){
    const inst=new THREE.InstancedMesh(pickupGeometry(kind),
      glowMaterial(PICKUP_COLORS[kind],1.6),list.length);
    inst.name=`pickups:${kind}`;inst.frustumCulled=false;
    inst.userData.pickupCount=list.length;
    scene.add(inst);layers.push({inst,list});
  }
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),
    e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3();
  const update=(tSec:number)=>{
    for(const {inst,list} of layers){
      list.forEach((p,i)=>{
        const on=pickupAvailable(p,tSec);
        e.set(0,tSec*2.2+i*1.7,0);q.setFromEuler(e);
        v.set(p.x,p.y+0.85+Math.sin(tSec*2.6+i*1.3)*0.16,p.z);
        const s=on?1:0.0001;sc.set(s,s,s);
        m4.compose(v,q,sc);inst.setMatrixAt(i,m4);
      });
      inst.instanceMatrix.needsUpdate=true;
    }
  };
  update(0);
  return{states,update,
    collect:(pos,tSec)=>collectPickups(states,pos,tSec)};
}

// --- Sculta props (assets/models/props/sculta, served public/models) ---
export interface ScultaPlacement{id:string;x:number;y:number;z:number;
  ry?:number;height?:number}
const scultaCache=new Map<string,Promise<THREE.Group>>();
function loadScultaMaster(id:string):Promise<THREE.Group>{
  let pending=scultaCache.get(id);
  if(!pending){
    const url=scultaPropUrl(id);
    pending=(async()=>{
      if(!url)throw new Error(`unknown sculta prop ${id}`);
      const gltf=await createGltfLoader().loadAsync(url);
      const root=new THREE.Group();root.add(gltf.scene);
      root.name=`sculta:${id}`;
      mergeStaticMeshes(root); // one draw per material, then clone
      return root;
    })();
    pending.catch(()=>{if(scultaCache.get(id)===pending)
      scultaCache.delete(id)});
    scultaCache.set(id,pending);
  }
  return pending;
}
/** Procedural stand-in if the GLB can't load (offline/headless): same
 *  footprint/height language, built from the caller's palette. */
function scultaFallback(id:string,pal:PropPalette):THREE.Group{
  const g=new THREE.Group();g.name=`sculta-fallback:${id}`;
  const add=(geo:THREE.BufferGeometry,m:THREE.Material,
      x=0,y=0,z=0,shadow=true)=>{
    const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);
    mesh.castShadow=shadow;mesh.receiveShadow=true;g.add(mesh);
    return mesh;
  };
  if(id==='barricade'){
    add(roundedBoxGeo(2.4,1.1,0.5),pal.body,0,0.55,0);
    add(roundedBoxGeo(2.5,0.16,0.6),pal.glow,0,1.14,0,false);
  }else if(id==='dream-crate'){
    add(roundedBoxGeo(1.05,1.02,1.05),pal.body,0,0.51,0);
    add(roundedBoxGeo(1.12,0.14,1.12),pal.accent,0,1.05,0,false);
  }else if(id==='lantern'){
    add(cylinderGeo(0.09,0.14,1.7,10),pal.dark,0,0.85,0);
    add(new THREE.OctahedronGeometry(0.34),pal.glow,0,1.95,0,false);
  }else if(id==='gear-console'){
    add(roundedBoxGeo(1.3,1.03,0.7),pal.body,0,0.52,0);
    add(roundedBoxGeo(1.0,0.5,0.08),pal.glow,0,0.78,0.37,false);
  }else{ // weapon-rack
    add(roundedBoxGeo(1.7,1.89,0.45),pal.dark,0,0.95,0);
    add(roundedBoxGeo(1.5,0.14,0.55),pal.accent,0,1.6,0,false);
    add(roundedBoxGeo(1.5,0.14,0.55),pal.accent,0,0.5,0,false);
  }
  return g;
}
/** Place Sculta GLBs (async, merged, cloned from a shared master).
 *  Solids/colliders are the caller's job and registered synchronously,
 *  so gameplay never waits on the fetch; on failure a procedural
 *  equivalent drops in at the same transform. Returns placement ids
 *  attempted (audit/dressing report). */
export function placeScultaProps(scene:THREE.Scene,
    placements:readonly ScultaPlacement[],pal:PropPalette):string[]{
  for(const p of placements){
    const entry=SCULTA_PROPS[p.id];
    if(!entry)continue;
    void loadScultaMaster(p.id).then(master=>{
      const group=master.clone(true);
      const target=p.height??entry.height;
      group.scale.setScalar(target/entry.height);
      group.position.set(p.x,p.y,p.z);
      group.rotation.y=p.ry??0;
      group.traverse(o=>{
        const m=o as THREE.Mesh;
        if(m.isMesh){m.castShadow=true;m.receiveShadow=true}
      });
      scene.add(group);
    }).catch(()=>{
      const group=scultaFallback(p.id,pal);
      const target=p.height??entry.height;
      group.scale.setScalar(target/entry.height);
      group.position.set(p.x,p.y,p.z);
      group.rotation.y=p.ry??0;
      scene.add(group);
    });
  }
  return placements.filter(p=>SCULTA_PROPS[p.id]).map(p=>p.id);
}
