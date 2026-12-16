import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {World} from '@dreamfall/content';
import type {BuiltWorld} from '../buildWorld';
import type {LinearLevel} from './levels';
import {terrainHeight,RIVER_Z,RIVER_HALF,WATER_Y,solid,makeDestructible,
  damageDestructible as damageState,type SolidBox,
  type DestructibleState,type TerrainTheme} from '../physics';
import {buildSky,ambientParticles} from '../sky';
import {assets,normalizeToHeight} from '../../assets/loader';

/** TRUE linear campaign maps (Mega Upgrade A2/B1-B4): ~135 m winding A→B
 *  routes on their own themed maps — S-curve divider walls with offset
 *  energy gates, stairs + ramps to elevated decks, displaced terrain
 *  hills, a river crossing (bridge or covert wade), destructible pillars
 *  (shoot the stem, cap falls), cover everywhere, sky dome/planet/stars,
 *  ambient particles, dense themed props. Ch.1 Clock brass/gears, Ch.2
 *  Void code/monoliths, Ch.3 Burrow mushrooms/roots, Ch.4 Wonderland
 *  checkerboard/cards/teacups/Alice's cage — each matching its BR arena
 *  theme (BR itself stays the arena structure).
 *  Physics: every blocking mesh registers a SolidBox; terrainHeight()
 *  both displaces the ground mesh and grounds player/bots.
 *  Beta 6 sculpt pass: box() builds rounded boxes, stems/trunks/cups are
 *  lathed, bushes/ferns/canopies are displaced blobs — no Minecraft
 *  blocks. SolidBox dims are unchanged. */
export const LINEAR_BOUNDS={x:20.4,zMin:-74,zMax:60};
const PINK='#ff2d95',CYAN='#22d3ee',VIOLET='#a855f7',BRASS='#c9973f',
  GOLD='#ffc440',GREEN='#78ffaa',RED='#e11d48';
const rng=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;
  return seed/4294967296};

function canvasTex(size:number,draw:(c:CanvasRenderingContext2D,s:number)=>void,repeat=1){
  const cv=document.createElement('canvas');cv.width=cv.height=size;
  draw(cv.getContext('2d')!,size);
  const t=new THREE.CanvasTexture(cv);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
const plateTex=(base:string,repeat=6)=>canvasTex(256,(c,s)=>{
  c.fillStyle=base;c.fillRect(0,0,s,s);const r=rng(7);
  for(let i=0;i<700;i++){c.fillStyle=`rgba(255,255,255,${r()*0.06})`;
    c.fillRect(r()*s,r()*s,2,2)}
  c.strokeStyle='rgba(0,0,0,0.55)';c.lineWidth=3;c.strokeRect(2,2,s-4,s-4);
  c.beginPath();c.moveTo(s/2,0);c.lineTo(s/2,s);c.moveTo(0,s/2);c.lineTo(s,s/2);c.stroke();
  c.fillStyle='rgba(255,220,150,0.9)';
  for(const [x,y] of [[14,14],[s-14,14],[14,s-14],[s-14,s-14]] as const){
    c.beginPath();c.arc(x,y,4,0,7);c.fill()}
},repeat);
const codeTex=(repeat=6)=>canvasTex(256,(c,s)=>{
  c.fillStyle='#07021a';c.fillRect(0,0,s,s);const r=rng(123);
  const glyphs='01✕<>/{}[]=+*#@$%&ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾇ';
  c.font='700 15px monospace';c.textAlign='center';
  for(let x=10;x<s;x+=18)for(let y=12;y<s;y+=17){
    if(r()<0.35)continue;
    c.fillStyle=['#22d3ee','#ff2d95','#a5f3fc'][Math.floor(r()*3)]!;
    c.globalAlpha=0.25+r()*0.75;
    c.fillText(glyphs[Math.floor(r()*glyphs.length)]!,x,y)}
  c.globalAlpha=1;
},repeat);
const mossTex=(base:string,repeat=8)=>canvasTex(256,(c,s)=>{
  c.fillStyle=base;c.fillRect(0,0,s,s);const r=rng(77);
  for(let i=0;i<240;i++){
    c.fillStyle=`rgba(${18+r()*34},${78+r()*52},${34+r()*30},${0.1+r()*0.22})`;
    c.beginPath();c.arc(r()*s,r()*s,4+r()*20,0,7);c.fill()}
  c.strokeStyle='rgba(46,32,18,0.8)';c.lineWidth=5;
  for(let i=0;i<7;i++){c.beginPath();let x=r()*s,y=0;c.moveTo(x,y);
    while(y<s){y+=22+r()*26;x+=(r()-0.5)*46;c.lineTo(x,y)}c.stroke()}
},repeat);
const checkerTex=(repeat=10)=>canvasTex(256,(c,s)=>{
  const n=4,cell=s/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    c.fillStyle=(i+j)%2?'#2a0a2e':'#f5e6f0';c.fillRect(i*cell,j*cell,cell,cell)}
  const r=rng(9);
  for(let i=0;i<300;i++){c.fillStyle=`rgba(255,45,149,${r()*0.12})`;
    c.fillRect(r()*s,r()*s,3,3)}
},repeat);
const cardTex=(suit:string,color:string)=>canvasTex(128,(c,s)=>{
  c.fillStyle='#fdf6ec';c.fillRect(0,0,s,s);
  c.strokeStyle=color;c.lineWidth=6;c.strokeRect(6,6,s-12,s-12);
  c.fillStyle=color;c.font=`900 ${s*0.55}px serif`;
  c.textAlign='center';c.textBaseline='middle';c.fillText(suit,s/2,s/2+4);
  c.font=`900 ${s*0.2}px serif`;c.fillText(suit,20,22);c.fillText(suit,s-20,s-22);
});
const waterTex=()=>canvasTex(256,(c,s)=>{
  c.fillStyle='rgba(10,60,90,0.9)';c.fillRect(0,0,s,s);const r=rng(31);
  for(let i=0;i<90;i++){
    c.strokeStyle=`rgba(140,240,255,${0.15+r()*0.5})`;c.lineWidth=2;
    const y=r()*s,x=r()*s;c.beginPath();c.moveTo(x,y);
    c.lineTo(x+18+r()*40,y+(r()-0.5)*6);c.stroke()}
},4);

interface ThemeKit{
  bg:string;fog:string;sky:[string,string,string];planet:string;ring:string;
  groundA:string;groundB:string;wall:string;cover:string;trimA:string;trimB:string;
  particle:string;particleCount:number;
}
const THEMES:Record<TerrainTheme,ThemeKit>={
  clock:{bg:'#140a24',fog:'#241040',sky:['#0a0520','#2a1450','#6d2a4d'],
    planet:'#7a4a21',ring:BRASS,groundA:'#4a3470',groundB:'#2c1c4d',
    wall:'#4a3470',cover:'#5b4020',trimA:GOLD,trimB:PINK,
    particle:'#ffd98a',particleCount:260},
  void:{bg:'#0d0524',fog:'#1c0a3d',sky:['#05020f','#1c0a3d','#3d0a4d'],
    planet:'#6d3aa8',ring:'#ff78dc',groundA:'#241640',groundB:'#120826',
    wall:'#241640',cover:'#4a2c7a',trimA:PINK,trimB:CYAN,
    particle:CYAN,particleCount:420},
  burrow:{bg:'#04120a',fog:'#0a2a18',sky:['#02120a','#0b3520','#14532d'],
    planet:'#2c6e4c',ring:GREEN,groundA:'#245c3a',groundB:'#12301e',
    wall:'#3a2a18',cover:'#2c5e40',trimA:GREEN,trimB:GOLD,
    particle:'#b6ff9e',particleCount:380},
  wonderland:{bg:'#1c0626',fog:'#33103d',sky:['#12041f','#3d0a4d','#7a1c4d'],
    planet:'#b83a6e',ring:'#ffd1e8',groundA:'#4d1c5e',groundB:'#2a0a3d',
    wall:'#5e1c3a',cover:'#f5e6f0',trimA:RED,trimB:'#ffd1e8',
    particle:'#ffb3d9',particleCount:340},
  arena:{bg:'#0d0524',fog:'#1c0a3d',sky:['#05020f','#1c0a3d','#3d0a4d'],
    planet:'#6d3aa8',ring:'#ff78dc',groundA:'#241640',groundB:'#120826',
    wall:'#241640',cover:'#4a2c7a',trimA:PINK,trimB:CYAN,
    particle:CYAN,particleCount:300},
};

export function buildLinearMap(world:World,level:LinearLevel):BuiltWorld{
  const theme=level.theme,kit=THEMES[theme];
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(kit.bg);
  scene.fog=new THREE.Fog(new THREE.Color(kit.fog),55,190);
  const colliders:THREE.Object3D[]=[];
  const solids:SolidBox[]=[];
  const spinners:THREE.Object3D[]=[];
  const pulsers:{m:THREE.MeshStandardMaterial;phase:number}[]=[];
  const terrain=(x:number,z:number)=>terrainHeight(theme,x,z);
  const std=(o:THREE.MeshStandardMaterialParameters)=>
    new THREE.MeshStandardMaterial(o);
  const glow=(c:string,i=1.5)=>std({color:c,emissive:c,emissiveIntensity:i,roughness:0.4});
  const wallTex=theme==='clock'?plateTex('#4a3470',3)
    :theme==='void'?codeTex(2)
    :theme==='burrow'?mossTex('#3a2a18',3):checkerTex(3);
  const matWall=std({map:wallTex,roughness:0.8,
    metalness:theme==='clock'?0.5:0.12});
  const matCover=std({color:kit.cover,roughness:0.72,
    metalness:theme==='clock'?0.45:0.08,
    map:theme==='wonderland'?cardTex('♥',RED):undefined});
  const matBrass=std({color:BRASS,roughness:0.32,metalness:0.92});
  const matDark=std({color:'#1d0f3d',roughness:0.55,metalness:0.4});
  const matTrimA=glow(kit.trimA),matTrimB=glow(kit.trimB),
    matPink=glow(PINK),matCyan=glow(CYAN);

  const sky=buildSky({top:kit.sky[0],mid:kit.sky[1],horizon:kit.sky[2],
    planet:kit.planet,ring:kit.ring,seed:level.chapter*17,centerZ:-8});
  scene.add(sky.group);
  scene.add(new THREE.HemisphereLight('#e6d4ff','#241640',1.35));
  const sun=new THREE.DirectionalLight('#ffe9f6',3.1);
  sun.position.set(34,52,26);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-42;sun.shadow.camera.right=42;
  sun.shadow.camera.top=86;sun.shadow.camera.bottom=-86;
  sun.shadow.camera.far=190;sun.shadow.bias=-0.0006;
  sun.target.position.set(0,0,-8);scene.add(sun,sun.target);
  const amb=ambientParticles(kit.particle,kit.particleCount,
    {x:20,zMin:-74,zMax:60,height:7},0.13,level.chapter*31);
  scene.add(amb.points);

  /** Box mesh + optional solid + raycast collider. y = centre. */
  const box=(w:number,h:number,d:number,m:THREE.Material,x=0,y=0,z=0,
      opts:{solid?:SolidBox['kind']|false;collide?:boolean;ry?:number}={})=>{
    const r=Math.min(0.16,Math.min(w,h,d)*0.3);
    const mesh=new THREE.Mesh(
      r>0.015?new RoundedBoxGeometry(w,h,d,2,r):new THREE.BoxGeometry(w,h,d),m);
    mesh.position.set(x,y,z);if(opts.ry)mesh.rotation.y=opts.ry;
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
    if(opts.collide!==false)colliders.push(mesh);
    if(opts.solid!==false){
      const ry=Math.abs(opts.ry??0);
      const ew=ry>0.01?w*Math.cos(ry)+d*Math.sin(ry):w;
      const ed=ry>0.01?w*Math.sin(ry)+d*Math.cos(ry):d;
      solids.push(solid(x,z,ew,ed,y-h/2,y+h/2,opts.solid||'wall'));
    }
    return mesh;
  };
  const cyl=(rt:number,rb:number,h:number,m:THREE.Material,x=0,y=0,z=0,
      seg=24,solidKind:SolidBox['kind']|false='prop')=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),m);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;
    scene.add(mesh);colliders.push(mesh);
    if(solidKind)solids.push(solid(x,z,Math.max(rt,rb)*1.7,
      Math.max(rt,rb)*1.7,y-h/2,y+h/2,solidKind));
    return mesh;
  };

  /** Displaced-icosahedron blob (bush/fern/canopy/rock), smooth normals. */
  const blob=(r:number,m:THREE.Material,x:number,y:number,z:number,
      seed=1,sy=0.75)=>{
    const geo=new THREE.IcosahedronGeometry(r,3);
    const pos=geo.attributes.position as THREE.BufferAttribute;
    const v=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i);
      const n=1+0.15*Math.sin(v.x/r*3.1+seed*1.7)*Math.cos(v.z/r*2.6-seed)
        +0.08*Math.sin(v.y/r*4.3+seed*2.9);
      pos.setXYZ(i,v.x*n,v.y*n,v.z*n);
    }
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,m);
    mesh.position.set(x,y,z); mesh.scale.y=sy;
    mesh.castShadow=true; mesh.receiveShadow=true; scene.add(mesh);
    return mesh;
  };
  /** Lathed profile mesh (stems, cups, dress, pillars). */
  const latheMesh=(profile:[number,number][],m:THREE.Material,
      x:number,y:number,z:number,seg=26)=>{
    const mesh=new THREE.Mesh(new THREE.LatheGeometry(
      profile.map(([r=0,h=0])=>new THREE.Vector2(r,h)),seg),m);
    mesh.position.set(x,y,z);
    mesh.castShadow=true; mesh.receiveShadow=true; scene.add(mesh);
    return mesh;
  };

  // --- terrain mesh (displaced by the same fn that grounds everyone) ---
  {
    const geo=new THREE.PlaneGeometry(48,152,48,152);
    geo.rotateX(-Math.PI/2);
    const posA=geo.attributes.position as THREE.BufferAttribute;
    const colors=new Float32Array(posA.count*3);
    const cA=new THREE.Color(kit.groundA),cB=new THREE.Color(kit.groundB),
      cSand=new THREE.Color('#8a6a3a'),tmp=new THREE.Color();
    const rz=RIVER_Z[theme]??-999;
    for(let i=0;i<posA.count;i++){
      const x=posA.getX(i),z=posA.getZ(i)-8;
      posA.setZ(i,z);
      const h=terrain(x,z);posA.setY(i,h);
      tmp.copy(cB).lerp(cA,Math.min(1,Math.max(0,(h+0.6)/2.6)));
      if(theme==='wonderland'&&((Math.floor(x/3)+Math.floor(z/3))%2===0))
        tmp.lerp(new THREE.Color('#e8d8ee'),0.35);
      if(Math.abs(z-rz)<RIVER_HALF+1.6)tmp.lerp(cSand,0.55);
      colors[i*3]=tmp.r;colors[i*3+1]=tmp.g;colors[i*3+2]=tmp.b;
    }
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const groundTex=theme==='clock'?plateTex('#ffffff',14)
      :theme==='void'?codeTex(10):theme==='burrow'?mossTex('#ffffff',12)
      :checkerTex(12);
    const ground=new THREE.Mesh(geo,std({vertexColors:true,map:groundTex,
      roughness:0.92,metalness:theme==='clock'?0.35:0.05}));
    ground.receiveShadow=true;scene.add(ground);colliders.push(ground);
  }
  // route ribbon (glowing A→B spine, follows elevation)
  const ribbonMat=new THREE.MeshBasicMaterial({color:kit.trimA,
    transparent:true,opacity:0.5,depthWrite:false});
  for(let i=0;i<level.route.length-1;i++){
    const a=level.route[i]!,b=level.route[i+1]!;
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    const seg=new THREE.Mesh(new THREE.PlaneGeometry(0.8,len),ribbonMat);
    seg.rotation.x=-Math.PI/2;
    seg.rotation.z=Math.atan2(b.x-a.x,b.z-a.z);
    const mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;
    seg.position.set(mx,Math.max(terrain(mx,mz),(a.y+b.y)/2)+0.07,mz);
    scene.add(seg);
  }
  // side + end walls with trim caps and themed pillars
  for(const side of[-1,1]){
    for(let z=58;z>=-74;z-=8){
      box(1.4,7,8.2,matWall,side*21.6,3.1,z-4);
      box(1.6,0.4,8.2,side<0?matTrimA:matTrimB,side*21.6,6.8,z-4,
        {solid:false,collide:false});
    }
  }
  box(46,8,1.4,matWall,0,3.6,62.4);
  box(46,9,1.4,matWall,0,4.1,-76.4);
  box(9,1,1,matCyan,0,6.2,level.start.z,{solid:false,collide:false});

  // --- river + bridge + stepping stones ---
  const riverZ=RIVER_Z[theme];
  let waterMat:THREE.MeshStandardMaterial|null=null;
  if(riverZ!==null){
    const wt=waterTex();
    waterMat=std({map:wt,transparent:true,opacity:0.82,roughness:0.15,
      metalness:0.1,emissive:theme==='void'?CYAN:'#0a3a4d',
      emissiveIntensity:theme==='void'?0.7:0.35});
    const water=new THREE.Mesh(new THREE.PlaneGeometry(44,RIVER_HALF*2+1.2),
      waterMat);
    water.rotation.x=-Math.PI/2;water.position.set(0,WATER_Y,riverZ);
    scene.add(water);
    // plank bridge on the route spine (x≈0) + rails
    for(let i=0;i<7;i++)
      box(3.6,0.22,1.15,theme==='clock'?matBrass:matCover,0,0.12,
        riverZ-3.6+i*1.2,{solid:'platform'});
    for(const sx of[-1.9,1.9]){
      box(0.18,0.9,8.6,matDark,sx,0.65,riverZ,{solid:'cover'});
      box(0.24,0.14,8.6,matTrimB,sx,1.14,riverZ,{solid:false,collide:false});
    }
    const r=rng(level.chapter*7);
    for(let i=0;i<16;i++){ // bank rocks
      const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(0.4+r()*0.7),
        matDark);
      const side=i%2?1:-1;
      rock.position.set((r()-0.5)*38,terrain(0,riverZ+side*(RIVER_HALF+1))+0.2,
        riverZ+side*(RIVER_HALF+0.8+r()*1.4));
      rock.rotation.set(r()*3,r()*3,r()*3);
      rock.castShadow=rock.receiveShadow=true;scene.add(rock);
    }
  }

  // --- destructibles: shoot the stem, the cap falls (A4) ---
  const destructibles:DestructibleState[]=[];
  const fallAnims:{pivot:THREE.Group;state:DestructibleState;t:number;
    dirX:number;dirZ:number}[]=[];
  const addDestructible=(x:number,z:number,sectionIdx:number)=>{
    const id=`dest-${level.chapter}-${destructibles.length}`;
    const state=makeDestructible(id,x,z,70);
    destructibles.push(state);
    const baseY=terrain(x,z);
    const pivot=new THREE.Group();pivot.position.set(x,baseY,z);scene.add(pivot);
    const stemMat=theme==='burrow'||theme==='wonderland'
      ?std({color:'#e8dcc8',roughness:0.85})
      :theme==='clock'?matBrass:std({color:'#2a1650',roughness:0.35,metalness:0.6});
    const stem=new THREE.Mesh(new THREE.LatheGeometry(
      [[0.62,0],[0.5,0.5],[0.42,1.6],[0.4,2.6],[0.5,3.4],[0.58,3.6]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),24),stemMat);
    stem.castShadow=stem.receiveShadow=true;
    stem.userData.destructibleId=id;pivot.add(stem);colliders.push(stem);
    solids.push(solid(x,z,1.1,1.1,baseY,baseY+3.6,'destructible',id));
    // glowing weak point band on the stem — shoot here
    const band=new THREE.Mesh(new THREE.TorusGeometry(0.48,0.16,10,26),
      glow(GOLD,1.9));
    band.rotation.x=Math.PI/2;
    band.position.y=1.1;band.userData.destructibleId=id;
    pivot.add(band);colliders.push(band);
    let cap:THREE.Object3D;
    if(theme==='clock'){
      const gear=new THREE.Group();
      const rim=new THREE.Mesh(new THREE.TorusGeometry(2.1,0.42,10,26),matBrass);
      rim.castShadow=true;gear.add(rim);
      for(let k=0;k<4;k++){
        const spoke=new THREE.Mesh(new THREE.CapsuleGeometry(0.17,3.5,5,14),matBrass);
        spoke.rotation.z=k*Math.PI/4;gear.add(spoke);
      }
      const hub=new THREE.Mesh(new THREE.SphereGeometry(0.55,14,12),glow(PINK,1.6));
      gear.add(hub);cap=gear;spinners.push(gear);
    }else if(theme==='void'){
      cap=new THREE.Mesh(new THREE.OctahedronGeometry(1.9),
        std({color:'#3d1c7a',roughness:0.2,metalness:0.5,emissive:VIOLET,
          emissiveIntensity:0.8}));
      cap.castShadow=true;spinners.push(cap);
    }else{
      cap=new THREE.Mesh(new THREE.SphereGeometry(2.3,28,17,0,Math.PI*2,0,Math.PI/2),
        std({color:theme==='wonderland'?RED:'#8b2d6e',roughness:0.65,
          emissive:PINK,emissiveIntensity:0.3}));
      cap.castShadow=true;
      const r=rng(sectionIdx*13+destructibles.length);
      for(let i=0;i<7;i++){ // spots
        const spot=new THREE.Mesh(new THREE.SphereGeometry(0.22,8,8),
          std({color:'#fff6ec',roughness:0.8}));
        const a=r()*Math.PI*2,rr=0.7+r()*1.3;
        spot.position.set(Math.cos(a)*rr,Math.sqrt(Math.max(0,2.3*2.3-rr*rr))*0.92,
          Math.sin(a)*rr);
        cap.add(spot);
      }
    }
    cap.position.y=3.7;pivot.add(cap);
    const wp=level.sections[sectionIdx]!.waypoint;
    const dx=wp.x-x,dz=wp.z-z,dl=Math.hypot(dx,dz)||1;
    fallAnims.push({pivot,state,t:0,dirX:dx/dl,dirZ:dz/dl});
    return state;
  };

  // --- section dressing: decks+stairs, cover, gates, beacons, props ---
  const gates:{mesh:THREE.Mesh;solidRef:SolidBox}[]=[];
  const beacons:THREE.Mesh[]=[];
  const routeXAt=(z:number)=>{
    const rt=level.route;
    for(let i=1;i<rt.length;i++){
      const a=rt[i-1]!,b=rt[i]!;
      if((z<=a.z&&z>=b.z)||(z>=a.z&&z<=b.z)){
        const t=(a.z-b.z)===0?0:(a.z-z)/(a.z-b.z);
        return a.x+(b.x-a.x)*t;
      }
    }
    return 0;
  };
  const stairs=(cx:number,topY:number,topZ:number,width=4.6)=>{
    // 7 steps climbing north from topZ+9.8 to the deck edge at topZ
    const steps=7,run=1.4;
    for(let i=0;i<steps;i++){
      const top=topY*(i+1)/steps;
      const z=topZ+run*(steps-i)-run/2;
      box(width,top,run,theme==='clock'?matBrass:matWall,cx,top/2,z,
        {solid:'platform'});
      box(width,0.1,0.3,matTrimA,cx,top+0.03,z+run/2-0.15,
        {solid:false,collide:false});
    }
    for(const sx of[-width/2-0.25,width/2+0.25]){ // rails
      for(let i=0;i<4;i++){
        const t=i/3,z=topZ+run*steps*(1-t),y=topY*t;
        cyl(0.07,0.07,1.0,matDark,cx+sx,y+0.5,z,8,false);
      }
    }
  };
  const ramp=(cx:number,topY:number,topZ:number)=>{
    // side ramp: stepped solid under a smooth visual slab
    const steps=6,run=1.7;
    for(let i=0;i<steps;i++){
      const top=topY*(i+1)/steps;
      box(3,top,run,matWall,cx,top/2,topZ+run*(steps-i)-run/2,
        {solid:'platform'});
    }
    const slab=new THREE.Mesh(new RoundedBoxGeometry(3.1,0.18,run*steps+1,2,0.08),
      matCover);
    slab.position.set(cx,topY/2+0.25,topZ+run*steps/2);
    slab.rotation.x=Math.atan2(topY,run*steps);
    slab.castShadow=slab.receiveShadow=true;scene.add(slab);
  };

  level.sections.forEach((s,i)=>{
    const wp=s.waypoint;
    const light=new THREE.PointLight(kit.trimA,30,36,1.9);
    light.position.set(wp.x,7,wp.z+3);scene.add(light);
    const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),
      glow(i===level.sections.length-1?PINK:CYAN,2.0));
    beacon.position.set(wp.x,wp.y+4.6,wp.z);
    scene.add(beacon);beacons.push(beacon);spinners.push(beacon);
    // elevated deck + stairs + ramp (the "no stairs" fix, every chapter)
    if(wp.y>=2){
      box(17,0.55,13,matWall,wp.x,wp.y-0.28,wp.z,{solid:'platform'});
      box(17.4,0.22,13.4,matTrimB,wp.x,wp.y+0.02,wp.z,
        {solid:false,collide:false});
      for(const px of[-7.5,7.5])for(const pz of[-5.5,5.5])
        cyl(0.55,0.75,wp.y,matDark,wp.x+px,wp.y/2,wp.z+pz,12,'prop');
      stairs(wp.x,wp.y,wp.z+6.5);
      ramp(wp.x+(wp.x<0?11.5:-11.5),wp.y,wp.z+6.5);
      // deck cover
      box(4.4,1.35,1.1,matCover,wp.x-4.5,wp.y+0.68,wp.z-2,{solid:'cover'});
      box(4.4,1.35,1.1,matCover,wp.x+4.5,wp.y+0.68,wp.z+2.5,
        {solid:'cover',ry:0.25});
    }else{
      // ground section: cover ring + hide spots near the objective
      const covers:[number,number,number,number][]=[
        [-8,5,5,0.2],[8,4,4.4,-0.25],[-7,-6,4.4,-0.15],[9,-7,5,0.3],[0,9,3.6,0]];
      for(const [ox,oz,w,ry] of covers){
        const cx=wp.x+ox,cz=wp.z+oz;
        box(w,1.5,1.15,matCover,cx,terrain(cx,cz)+0.75,cz,
          {solid:'cover',ry});
      }
    }
    // destructible pillar near the fight (environmental action)
    addDestructible(wp.x+(i%2?9.5:-9.5),wp.z-3,i);
    if(i===2)addDestructible(wp.x+(i%2?-10:10),wp.z+6,i);
    // themed set dressing per section
    dressSection(theme,s,i,wp);
    // --- District spine+loop geometry (Halo overhead audit Dec 14) ---
    // A thin partition wall splits a flank lane off the spine; the lane
    // runs parallel, holds cover + a terrain/banner GLB, and rejoins
    // ahead (both ends open — never a dead end, never behind a gate).
    // Even sections: full loop lane. Odd sections: shorter branch lane
    // beside the elevated deck (stairs up / ramp down already there).
    {
      const side=wp.x<0?1:-1;               // lane opposite the waypoint
      const laneX=side*16, wallX=side*11;
      const halfLen=i%2===0?7.5:5.5;
      box(0.9,4.6,halfLen*2,matWall,wallX,2.3,wp.z);
      box(1.1,0.35,halfLen*2,i%2?matTrimB:matTrimA,wallX,4.75,wp.z,
        {solid:false,collide:false});
      // lane cover so the flank is a real fight, not a corridor
      box(4.2,1.5,1.15,matCover,laneX,terrain(laneX,wp.z+2.5)+0.75,wp.z+2.5,
        {solid:'cover',ry:side*0.2});
      box(4.2,1.5,1.15,matCover,laneX,terrain(laneX,wp.z-3)+0.75,wp.z-3,
        {solid:'cover',ry:-side*0.2});
      // glowing lane ribbon: split south, rejoin north
      const laneMat=new THREE.MeshBasicMaterial({color:CYAN,transparent:true,
        opacity:0.45,depthWrite:false});
      const lanePts:[number,number][]=[[wp.x,wp.z+halfLen+2.5],
        [laneX,wp.z+halfLen+1],[laneX,wp.z-halfLen-1],
        [wp.x,wp.z-halfLen-2.5]];
      for(let k=0;k<lanePts.length-1;k++){
        const [ax,az]=lanePts[k]!,[bx,bz]=lanePts[k+1]!;
        const len=Math.hypot(bx-ax,bz-az);
        const seg=new THREE.Mesh(new THREE.PlaneGeometry(0.55,len),laneMat);
        seg.rotation.x=-Math.PI/2;seg.rotation.z=Math.atan2(bx-ax,bz-az);
        const mx=(ax+bx)/2,mz=(az+bz)/2;
        seg.position.set(mx,terrain(mx,mz)+0.09,mz);scene.add(seg);
      }
      // wired GLBs: themed terrain piece in the lane + banner at rejoin
      const terrainId=theme==='clock'?'clock-gear-arch'
        :theme==='void'?'void-monolith':theme==='burrow'?'burrow-root-arch'
        :'dream-gate';
      const bannerId=theme==='clock'?'bn-clock':theme==='void'?'bn-void'
        :theme==='burrow'?'bn-burrow':'bn-royal';
      void assets.loadTerrain(terrainId).then(({group})=>{
        normalizeToHeight(group,4.6);
        group.position.set(laneX,terrain(laneX,wp.z),wp.z);
        group.rotation.y=side>0?-Math.PI/2:Math.PI/2;
        scene.add(group);
      }).catch(()=>{/* fallback already resolved; never break map */});
      void assets.loadBanner(bannerId).then(({group})=>{
        normalizeToHeight(group,3.4);
        const bx=side*8.6,bz=wp.z-halfLen-2.2;
        group.position.set(bx,terrain(bx,bz),bz);
        group.rotation.y=Math.PI; // face incoming player (south)
        scene.add(group);
      }).catch(()=>{});
    }
    // divider gate to the next section (offset gap = S-curve)
    const next=level.sections[i+1];
    if(next){
      const gateZ=(wp.z+next.checkpoint.z)/2;
      const gapX=routeXAt(gateZ);
      const gapHalf=3.6;
      const leftW=(gapX-gapHalf)-(-21),rightW=21-(gapX+gapHalf);
      if(leftW>0.5)box(leftW,6.4,1.3,matWall,-21+leftW/2,3.2,gateZ);
      if(rightW>0.5)box(rightW,6.4,1.3,matWall,21-rightW/2,3.2,gateZ);
      box(1,7,1.3,matDark,gapX-gapHalf-0.4,3.5,gateZ);
      box(1,7,1.3,matDark,gapX+gapHalf+0.4,3.5,gateZ);
      box(gapHalf*2+2,1,1.3,i%2?matTrimB:matTrimA,gapX,6.9,gateZ,
        {solid:false,collide:false});
      const gateMat=std({color:kit.trimA,transparent:true,opacity:0.2,
        emissive:kit.trimA,emissiveIntensity:1.1,roughness:0.25,
        side:THREE.DoubleSide});
      const gate=new THREE.Mesh(new RoundedBoxGeometry(gapHalf*2,5.2,0.3,2,0.14),gateMat);
      gate.position.set(gapX,2.6,gateZ);scene.add(gate);colliders.push(gate);
      const gs=solid(gapX,gateZ,gapHalf*2,0.5,0,5.2,'gate');
      solids.push(gs);gates.push({mesh:gate,solidRef:gs});
      pulsers.push({m:gateMat,phase:i*1.3});
    }
  });

  function dressSection(th:TerrainTheme,s:typeof level.sections[number],
      i:number,wp:{x:number;z:number;y:number}){
    const r=rng(level.chapter*100+i*17);
    if(th==='clock'){
      for(const gx of[-18.5,18.5]){
        const gear=new THREE.Group();
        const rim=new THREE.Mesh(new THREE.TorusGeometry(2.7,0.5,10,26),matBrass);
        rim.castShadow=true;gear.add(rim);
        for(let k=0;k<4;k++){
          const spoke=new THREE.Mesh(new THREE.CapsuleGeometry(0.18,4.4,5,14),matBrass);
          spoke.rotation.z=k*Math.PI/4;gear.add(spoke);
        }
        gear.position.set(gx,4.6,wp.z);gear.rotation.y=Math.PI/2;
        scene.add(gear);spinners.push(gear);
      }
      for(const px of[-15,15]){ // steam stacks
        cyl(0.55,0.8,8,matDark,px,4,wp.z+7,14,'prop');
        cyl(0.75,0.55,1.1,matBrass,px,8.4,wp.z+7,14,false);
      }
      for(let k=0;k<5;k++){ // crates + barrels
        const cx=wp.x+(r()-0.5)*26,cz=wp.z+(r()-0.5)*16;
        if(Math.abs(cx-wp.x)<5)continue;
        box(1.3,1.3,1.3,matCover,cx,terrain(cx,cz)+0.65,cz,{solid:'cover',ry:r()});
      }
    }else if(th==='void'){
      for(const px of[-16,16]){
        const pillar=box(2.4,10,2.4,std({map:codeTex(1),roughness:0.4,
          emissive:VIOLET,emissiveIntensity:0.35}),px,5,wp.z);
        pulsers.push({m:pillar.material as THREE.MeshStandardMaterial,phase:i});
        box(2.7,0.4,2.7,matCyan,px,10.2,wp.z,{solid:false,collide:false});
      }
      for(let k=0;k<7;k++){ // crystals
        const cx=wp.x+(r()-0.5)*30,cz=wp.z+(r()-0.5)*18;
        if(Math.abs(cx-wp.x)<4.5)continue;
        const cry=new THREE.Mesh(new THREE.OctahedronGeometry(0.6+r()*0.9),
          std({color:'#3d1c7a',roughness:0.2,metalness:0.4,emissive:CYAN,
            emissiveIntensity:0.55}));
        cry.position.set(cx,terrain(cx,cz)+0.8,cz);
        cry.rotation.y=r()*3;cry.castShadow=true;scene.add(cry);
        solids.push(solid(cx,cz,1,1,terrain(cx,cz),terrain(cx,cz)+1.6,'prop'));
        colliders.push(cry);
      }
    }else if(th==='burrow'){
      for(const mx of[-16,16]){
        latheMesh([[1.25,0],[1.0,0.8],[0.82,2.2],[0.85,3.2],[1.1,3.8]],
          std({color:'#e8dcc8',roughness:0.85}),mx,0,wp.z);
        solids.push(solid(mx,wp.z,1.9,1.9,0,3.8,'prop'));
        const cap=new THREE.Mesh(new THREE.SphereGeometry(2.6,28,17,0,Math.PI*2,0,Math.PI/2),
          std({color:'#7c2d5e',roughness:0.7,emissive:PINK,emissiveIntensity:0.3}));
        cap.position.set(mx,3.8,wp.z);cap.castShadow=true;scene.add(cap);
      }
      const arch=new THREE.Mesh(new THREE.TorusGeometry(8,0.55,8,22,Math.PI),
        std({map:mossTex('#2e2013',2),roughness:0.95}));
      arch.position.set(wp.x,0,wp.z+5);arch.castShadow=true;scene.add(arch);
      for(let k=0;k<9;k++){ // ferns / logs
        const cx=wp.x+(r()-0.5)*30,cz=wp.z+(r()-0.5)*18;
        if(Math.abs(cx-wp.x)<4.5)continue;
        if(k%3===0){
          const log=cyl(0.45,0.45,3.4,std({color:'#3a2a18',roughness:0.95}),
            cx,terrain(cx,cz)+0.45,cz,10,'cover');
          log.rotation.z=Math.PI/2;log.rotation.y=r()*3;
        }else{
          blob(0.95,std({color:'#1e6e3e',roughness:0.9,emissive:GREEN,
            emissiveIntensity:0.12}),cx,terrain(cx,cz)+0.62,cz,cx-cz,0.85);
        }
      }
    }else{ // wonderland
      const suits:[string,string][]=[['♥',RED],['♠','#1c1030'],['♦',RED],['♣','#14532d']];
      for(let k=0;k<4;k++){ // giant playing cards as hedges/cover
        const [suit,col]=suits[(i+k)%4]!;
        const cx=wp.x+(k%2?13:-13),cz=wp.z-7+k*4.6;
        const card=box(2.6,3.9,0.22,std({map:cardTex(suit,col),roughness:0.6}),
          cx,terrain(cx,cz)+1.95,cz,{solid:'cover',ry:(r()-0.5)*0.5});
        card.rotation.z=(r()-0.5)*0.08;
      }
      // teacup (cover) + saucer
      const cupX=wp.x+(i%2?-11:11),cupZ=wp.z+4;
      latheMesh([[0.9,0],[1.15,0.15],[1.45,0.8],[1.7,1.6],[1.74,1.72]],
        std({color:'#fdf6ec',roughness:0.35}),cupX,terrain(cupX,cupZ),cupZ,30);
      solids.push(solid(cupX,cupZ,3.1,3.1,terrain(cupX,cupZ),
        terrain(cupX,cupZ)+1.7,'cover'));
      const handle=new THREE.Mesh(new THREE.TorusGeometry(0.75,0.16,8,18),
        std({color:'#fdf6ec',roughness:0.35}));
      handle.position.set(cupX+1.8,terrain(cupX,cupZ)+0.95,cupZ);
      handle.castShadow=true;scene.add(handle);
      cyl(2.3,2.3,0.18,std({color:'#f5d8e8',roughness:0.4}),cupX,
        terrain(cupX,cupZ)+0.09,cupZ,22,false);
      const tea=new THREE.Mesh(new THREE.CircleGeometry(1.55,20),
        std({color:'#7a3a14',roughness:0.15,emissive:'#3a1a05',emissiveIntensity:0.4}));
      tea.rotation.x=-Math.PI/2;
      tea.position.set(cupX,terrain(cupX,cupZ)+1.66,cupZ);scene.add(tea);
      for(let k=0;k<6;k++){ // rose bushes
        const cx=wp.x+(r()-0.5)*30,cz=wp.z+(r()-0.5)*18;
        if(Math.abs(cx-wp.x)<5)continue;
        blob(0.85,std({color:'#14532d',roughness:0.95}),
          cx,terrain(cx,cz)+0.7,cz,cx+cz,0.85);
        for(let j=0;j<5;j++){
          const rose=new THREE.Mesh(new THREE.SphereGeometry(0.17,8,8),
            glow(RED,0.9));
          rose.position.set(cx+(r()-0.5)*1.3,terrain(cx,cz)+0.7+r()*0.7,
            cz+(r()-0.5)*1.3);
          scene.add(rose);
        }
        solids.push(solid(cx,cz,1.4,1.4,terrain(cx,cz),terrain(cx,cz)+1.4,'cover'));
      }
    }
    void s;
  }

  // instanced scatter (B4 density, one draw call)
  {
    const N=150,r=rng(level.chapter*53);
    const geo=theme==='clock'?new THREE.TorusGeometry(0.32,0.11,6,14)
      :theme==='void'?new THREE.OctahedronGeometry(0.34)
      :theme==='burrow'?new THREE.ConeGeometry(0.4,1.1,6)
      :new RoundedBoxGeometry(0.55,0.8,0.06,2,0.03);
    const scatterColor=theme==='clock'?BRASS:theme==='void'?VIOLET
      :theme==='burrow'?'#1e6e3e':'#f5d8e8';
    const mat=std({color:scatterColor,roughness:0.55,
      metalness:theme==='clock'?0.85:0.1,
      emissive:scatterColor,emissiveIntensity:0.12});
    const inst=new THREE.InstancedMesh(geo,mat,N);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),
      e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3();
    for(let i=0;i<N;i++){
      const x=(r()-0.5)*39,z=58-r()*132;
      const s=0.45+r()*0.95;
      e.set(r()*0.4,r()*Math.PI*2,r()*0.4);q.setFromEuler(e);
      v.set(x,terrain(x,z)+0.35*s,z);sc.setScalar(s);
      m4.compose(v,q,sc);inst.setMatrixAt(i,m4);
    }
    inst.instanceMatrix.needsUpdate=true;scene.add(inst);
  }
  // lanterns along the route
  for(let i=0;i<level.route.length;i+=2){
    const pt=level.route[i]!;
    const lx=pt.x+(i%4?3.4:-3.4);
    cyl(0.09,0.12,3.1,matDark,lx,terrain(lx,pt.z)+1.55,pt.z,8,'prop');
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.3,12,10),
      glow(kit.trimA,2.2));
    lamp.position.set(lx,terrain(lx,pt.z)+3.25,pt.z);scene.add(lamp);
    pulsers.push({m:lamp.material as THREE.MeshStandardMaterial,phase:i});
  }

  // --- finale landmark (small original the BR arena enlarges) ---
  const f=level.finish;
  box(18,0.8,13,matWall,0,0.4,f.z+2,{solid:'platform'});
  box(18.4,0.2,13.4,matPink,0,0.85,f.z+2,{solid:false,collide:false});
  stairs(0,0.8,f.z+8.5,5.4);
  let alice:THREE.Group|null=null;
  if(theme==='clock'){
    box(8,15,8,matWall,0,7.5,f.z-7);
    box(9.2,1.1,9.2,matBrass,0,15.4,f.z-7,{solid:false});
    const cone=new THREE.Mesh(new THREE.ConeGeometry(4.6,5,4),
      std({color:'#2a1650',roughness:0.6,metalness:0.4}));
    cone.position.set(0,18.4,f.z-7);cone.rotation.y=Math.PI/4;
    cone.castShadow=true;scene.add(cone);
    const face=new THREE.Mesh(new THREE.CylinderGeometry(3,3,0.45,32),
      std({color:'#2a1a4d',emissive:VIOLET,emissiveIntensity:0.7,roughness:0.4}));
    face.rotation.x=Math.PI/2;face.position.set(0,11.5,f.z-2.8);
    scene.add(face);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(3.05,0.22,10,36),matBrass);
    rim.position.copy(face.position);scene.add(rim);
    for(let k=0;k<12;k++){
      const tick=box(0.18,k%3===0?0.75:0.45,0.1,k%3===0?matPink:matCyan,
        Math.sin(k/12*Math.PI*2)*2.55,11.5+Math.cos(k/12*Math.PI*2)*2.55,
        f.z-2.5,{solid:false,collide:false});
      tick.rotation.z=-k/12*Math.PI*2;
    }
    const hourHand=box(0.22,1.7,0.1,matPink,0,12.1,f.z-2.45,
      {solid:false,collide:false});
    const minHand=box(0.16,2.4,0.1,matCyan,0.7,11.9,f.z-2.45,
      {solid:false,collide:false});
    minHand.rotation.z=-0.9;hourHand.rotation.z=0.5;
    spinners.push(minHand);
    box(3.6,5.4,0.5,matPink,f.x,3.4,f.z-2.9,{solid:false}); // tower door
    const key=new THREE.Group(); // the Gearheart Key, floating at Point B
    const bow=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.16,10,22),glow(GOLD,1.8));
    key.add(bow);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,1.5,10),glow(GOLD,1.8));
    shaft.position.y=-1.1;key.add(shaft);
    const tooth=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.18,0.18),glow(GOLD,1.8));
    tooth.position.set(0.3,-1.7,0);key.add(tooth);
    key.position.set(0,3.4,f.z+1);scene.add(key);spinners.push(key);
  }else if(theme==='void'){
    const spire=box(4,17,4,std({map:codeTex(1),roughness:0.3,metalness:0.6,
      emissive:VIOLET,emissiveIntensity:0.5}),0,8.5,f.z-6);
    pulsers.push({m:spire.material as THREE.MeshStandardMaterial,phase:2});
    const orb=new THREE.Mesh(new THREE.OctahedronGeometry(1.9),glow(PINK,2.2));
    orb.position.set(0,18.6,f.z-6);scene.add(orb);spinners.push(orb);
    for(let k=0;k<3;k++){
      const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.8-k*0.15),
        glow(CYAN,1.7));
      shard.position.set(Math.cos(k*2.1)*4.4,6+k*3.4,f.z-6+Math.sin(k*2.1)*4.4);
      scene.add(shard);spinners.push(shard);
    }
    const ringMesh=new THREE.Mesh(new THREE.TorusGeometry(3.4,0.16,10,40),
      glow(CYAN,1.9));
    ringMesh.rotation.x=Math.PI/2;ringMesh.position.set(f.x,0.95,f.z+2);
    scene.add(ringMesh);spinners.push(ringMesh);
  }else if(theme==='burrow'){
    latheMesh([[3,0],[2.5,2],[2.05,6],[2.1,8.6],[2.7,10]],
      std({color:'#e8dcc8',roughness:0.85}),0,0,f.z-6,30);
    solids.push(solid(0,f.z-6,4.6,4.6,0,10,'prop'));
    const cap=new THREE.Mesh(new THREE.SphereGeometry(6.4,24,15,0,Math.PI*2,0,Math.PI/2),
      std({color:'#8b2d6e',roughness:0.65,emissive:PINK,emissiveIntensity:0.4}));
    cap.position.set(0,10,f.z-6);cap.castShadow=true;scene.add(cap);
    const r=rng(5);
    for(let i=0;i<12;i++){
      const spot=new THREE.Mesh(new THREE.SphereGeometry(0.4,8,8),
        std({color:'#fff6ec',roughness:0.8}));
      const a=r()*Math.PI*2,rr=1.5+r()*4;
      spot.position.set(Math.cos(a)*rr,10+Math.sqrt(Math.max(0,6.4*6.4-rr*rr))*0.94,
        f.z-6+Math.sin(a)*rr);
      scene.add(spot);
    }
    box(3.2,4.6,0.5,glow(GREEN,1.4),f.x,3,f.z-2.6,{solid:false}); // root door
    const hole=new THREE.Mesh(new THREE.TorusGeometry(1.7,0.3,10,28),
      glow(VIOLET,1.8));
    hole.position.set(5.5,2.6,f.z+1);scene.add(hole);spinners.push(hole);
  }else{ // wonderland: Alice's cage + Queen's court

    // Castle interior: route leads INTO castle; Alice cage + Queen inside.
    const castleM=std({color:'#6e3a6e',roughness:.8});
    for(const [x,z,w,d] of [[-8,f.z+4,1,18],[8,f.z+4,1,18],[-5,f.z-5,6,1],[5,f.z-5,6,1],
      [-6,f.z+12,4,1],[6,f.z+12,4,1]] as const){
      const m=box(w,8,d,castleM,x,4,z); }
    for(const sx of[-1,1])for(const zz of[f.z-5,f.z+12]){
      cyl(1.8,2.2,10,castleM,sx*8,5,zz,16,'prop');
      const cone=new THREE.Mesh(new THREE.ConeGeometry(2.6,3.2,16),glow(RED,.45));
      cone.position.set(sx*8,11.6,zz);cone.castShadow=true;scene.add(cone);
    }
    // arched doorway glow (entry)
    box(4.4,6.4,.3,glow(GOLD,1.1),0,3.2,f.z+12.4,{solid:false,collide:false});
    // cage: gold bars in a ring, domed top, Alice inside
    const cage=new THREE.Group();cage.position.set(0,0.8,f.z+1);scene.add(cage);
    const goldMat=std({color:GOLD,roughness:0.3,metalness:0.9,
      emissive:GOLD,emissiveIntensity:0.25});
    for(let k=0;k<14;k++){
      const a=k/14*Math.PI*2;
      const bar=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,4.4,8),goldMat);
      bar.position.set(Math.cos(a)*2.3,2.2,Math.sin(a)*2.3);
      bar.castShadow=true;cage.add(bar);
      solids.push(solid(Math.cos(a)*2.3,f.z+1+Math.sin(a)*2.3,0.3,0.3,0.8,5.2,'prop'));
    }
    for(const ry of[0.25,2.2,4.35]){
      const ringMesh=new THREE.Mesh(new THREE.TorusGeometry(2.3,0.09,8,36),goldMat);
      ringMesh.rotation.x=Math.PI/2;ringMesh.position.y=ry;cage.add(ringMesh);
    }
    const domeTop=new THREE.Mesh(new THREE.SphereGeometry(2.3,20,10,0,Math.PI*2,0,Math.PI/2),
      std({color:GOLD,transparent:true,opacity:0.28,roughness:0.3,metalness:0.7,
        side:THREE.DoubleSide}));
    domeTop.position.y=4.35;cage.add(domeTop);
    const finial=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),glow(RED,2));
    finial.position.y=6.9;cage.add(finial);spinners.push(finial);
    // Alice: lathed blue dress, head, blonde hair, white apron — waving
    alice=new THREE.Group();
    const dress=new THREE.Mesh(new THREE.LatheGeometry(
      [[0.62,0],[0.56,0.25],[0.38,0.75],[0.26,1.1],[0.2,1.35]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),26),
      std({color:'#3a7bd5',roughness:0.7,emissive:'#1c3a6e',emissiveIntensity:0.35}));
    dress.castShadow=true;alice.add(dress);
    const apron=new THREE.Mesh(new RoundedBoxGeometry(0.5,0.8,0.08,3,0.04),
      std({color:'#ffffff',roughness:0.8}));
    apron.position.set(0,0.85,0.4);apron.rotation.x=0.18;alice.add(apron);
    const head=new THREE.Mesh(new THREE.SphereGeometry(0.3,24,18),
      std({color:'#ffd9b8',roughness:0.65}));
    head.position.y=1.62;alice.add(head);
    const hair=new THREE.Mesh(new THREE.SphereGeometry(0.34,24,16,0,Math.PI*2,0,Math.PI*0.62),
      std({color:'#f5d76e',roughness:0.75,emissive:'#8a6a1c',emissiveIntensity:0.3}));
    hair.position.y=1.7;alice.add(hair);
    for(const sx of[-1,1]){ // bow loops + waving capsule arms
      const loop=new THREE.Mesh(new THREE.SphereGeometry(0.5,16,12),glow('#3a7bd5',0.9));
      loop.scale.set(0.3,0.16,0.1);loop.position.set(sx*0.16,1.98,0);
      loop.rotation.z=sx*0.5;alice.add(loop);
      const arm=new THREE.Mesh(new THREE.CapsuleGeometry(0.085,0.55,5,14),
        std({color:'#ffd9b8',roughness:0.65}));
      arm.position.set(sx*0.48,sx>0?1.45:1.05,0);
      arm.rotation.z=sx>0?-2.4:0.7;alice.add(arm);
      const hand=new THREE.Mesh(new THREE.SphereGeometry(0.1,14,11),
        std({color:'#ffd9b8',roughness:0.65}));
      hand.position.set(sx>0?0.82:-0.68,sx>0?1.78:0.78,0);alice.add(hand);
    }
    alice.position.set(0,0.1,0);cage.add(alice);
    const aliceGlow=new THREE.PointLight('#8ecbff',18,12,1.8);
    aliceGlow.position.set(0,3.4,f.z+1);scene.add(aliceGlow);
    // Queen's throne backdrop + croquet hoops
    box(7,9,1.6,std({map:cardTex('♥',RED),roughness:0.6}),0,4.5,f.z-6);
    const crown=new THREE.Mesh(new THREE.LatheGeometry(
      [[1.9,0],[1.7,0.5],[1.55,1.1],[1.5,1.4]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),24),glow(GOLD,1.2));
    crown.position.set(0,9.8,f.z-6);scene.add(crown);spinners.push(crown);
    for(const hx of[-6,6]){
      const hoop=new THREE.Mesh(new THREE.TorusGeometry(1.15,0.1,8,22,Math.PI),
        glow(RED,1.4));
      hoop.position.set(hx,0.8,f.z+3);scene.add(hoop);
    }
  }

  let objective=0;
  const setObjective=(index:number)=>{
    objective=index;
    gates.forEach((g,i)=>{
      const open=i<index;
      g.mesh.visible=!open;
      const si=solids.indexOf(g.solidRef);
      if(open&&si>=0)solids.splice(si,1);
      if(!open&&si<0)solids.push(g.solidRef);
      const ci=colliders.indexOf(g.mesh);
      if(open&&ci>=0)colliders.splice(ci,1);
      if(!open&&ci<0)colliders.push(g.mesh);
    });
    beacons.forEach((b,i)=>{
      (b.material as THREE.MeshStandardMaterial).emissiveIntensity=
        i===index?2.6:0.45;
      b.visible=i>=index;
    });
  };
  setObjective(0);
  const damageDestructible=(id:string,amount:number)=>{
    const state=destructibles.find(d=>d.id===id);
    if(!state)return null;
    const result=damageState(state,amount);
    if(result==='fallen'){
      const si=solids.findIndex(s=>s.id===id);
      if(si>=0)solids.splice(si,1);
    }
    return{result,x:state.x,z:state.z};
  };
  const update=(dt:number,t:number)=>{
    sky.update(dt,t);amb.update(t);
    for(const s of spinners)s.rotation.y+=dt*0.7;
    beacons.forEach((b,i)=>{if(b.visible)
      b.position.y+=Math.sin(t*2.6+i*1.4)*dt*0.4});
    for(const p of pulsers)
      p.m.emissiveIntensity=0.85+Math.sin(t*2.2+p.phase)*0.45;
    if(waterMat?.map){waterMat.map.offset.x=t*0.045;waterMat.map.offset.y=t*0.012}
    ribbonMat.opacity=0.38+Math.sin(t*3.2)*0.16;
    if(alice){alice.position.y=0.1+Math.abs(Math.sin(t*2.8))*0.14;
      alice.rotation.y=Math.sin(t*0.9)*0.5}
    for(const fa of fallAnims){
      if(!fa.state.fallen||fa.t>=1)continue;
      fa.t=Math.min(1,fa.t+dt/0.95);
      const ease=fa.t*fa.t*(3-2*fa.t);
      const ang=ease*Math.PI/2*0.94;
      fa.pivot.rotation.set(fa.dirZ*ang,0,-fa.dirX*ang);
      if(fa.t>=1)fa.pivot.position.y-=0.15;
    }
    void objective;
  };
  return{scene,theme:world.theme,colliders,dummySpawns:[],
    route:{levelId:level.id,beaconCount:beacons.length},
    setObjective,update,solids,terrain,terrainTheme:theme,
    bounds:{...LINEAR_BOUNDS},destructibles,damageDestructible};
}
