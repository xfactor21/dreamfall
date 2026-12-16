import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {platformsFor,type CampaignLevel,type Platform,type World} from '@dreamfall/content';
import type {SolidBox,DestructibleState,TerrainTheme} from './physics';

/** Beta arena builder — each world has its OWN themed landscape, not a
 *  recolour: Clock = steampunk×cyberpunk (brass gears, clock tower, ring
 *  bridges, steam stacks), Void = neon rivers of living code (flowing glyph
 *  channels, code waterfalls, server monoliths, floating data islands),
 *  Burrow = living forest floor (giant mushrooms, root arches, pond, ferns,
 *  fireflies, canopy). Clock geometry is driven by content PHASE1_PLATFORMS
 *  so visuals == sim collision; Void/Burrow keep v5 block/pad collision
 *  under themed dressing. All procedural (canvas textures) — no external
 *  assets, honest stylized-not-AAA.
 *  Beta 6 sculpt pass: every box() is a rounded box (radius proportional
 *  to its smallest dimension), gears are bevel-extruded, canopies/mounds
 *  are displaced blobs, mushroom stems are lathed — cast/machined/organic
 *  masses instead of Minecraft blocks. Collision dims are unchanged.
 *  Campaign: buildWorld(world,{campaignLevel:BETA_LEVEL_1}) adds A/B gates,
 *  route ribbon + objective beacons; built.setObjective(i) highlights the
 *  active beacon. Perf: shared materials, instanced grass/windows/stars,
 *  ≤6 point lights, one 2048 shadow map. */
export interface BuiltWorld{
  scene:THREE.Scene;
  theme:string;
  colliders:THREE.Object3D[];          // raycast targets for shooting
  dummySpawns:{x:number;z:number;y:number;patrol:number}[];
  /** Campaign route beacons (present only with opts.campaignLevel). */
  route?:{levelId:string;beaconCount:number};
  setObjective:(index:number)=>void;
  update:(dt:number,t:number)=>void;
  /** Mega Upgrade physics contract (linear maps; arena derives solids
   *  from colliders in Game). Player/bots/enemies resolve against these. */
  solids?:SolidBox[];
  terrain?:(x:number,z:number)=>number;
  terrainTheme?:TerrainTheme;
  bounds?:{x:number;zMin:number;zMax:number};
  destructibles?:DestructibleState[];
  damageDestructible?:(id:string,amount:number)=>
    {result:'hit'|'fallen'|'already-down';x:number;z:number}|null;
}
export interface BuildWorldOptions{campaignLevel?:CampaignLevel}

const PINK='#ff2d95',VIOLET='#a855f7',CYAN='#22d3ee',BRASS='#c9973f',DARK='#17102b';
// deterministic scatter (same arena every load; no Math.random in layout)
const rng=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};

function canvasTex(size:number,draw:(c:CanvasRenderingContext2D,s:number)=>void,repeat=1){
  const cv=document.createElement('canvas'); cv.width=cv.height=size;
  draw(cv.getContext('2d')!,size);
  const tex=new THREE.CanvasTexture(cv);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(repeat,repeat);
  tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=8; // GPU-clamped; grazing-angle floors stay crisp
  return tex;
}
/** Riveted metal plate with panel seams — the steampunk surface language. */
const plateTex=(base:string,seam:string,repeat=1)=>canvasTex(256,(c,s)=>{
  c.fillStyle=base; c.fillRect(0,0,s,s);
  const r=rng(7);
  for(let i=0;i<900;i++){c.fillStyle=`rgba(255,255,255,${r()*0.05})`;
    c.fillRect(r()*s,r()*s,2,2)}
  c.strokeStyle=seam; c.lineWidth=3;
  c.strokeRect(2,2,s-4,s-4); c.beginPath();
  c.moveTo(s/2,0);c.lineTo(s/2,s);c.moveTo(0,s/2);c.lineTo(s,s/2);c.stroke();
  c.fillStyle='rgba(255,220,150,0.85)';
  for(const [x,y] of [[14,14],[s-14,14],[14,s-14],[s-14,s-14],[s/2,14],[s/2,s-14],[14,s/2],[s-14,s/2]]){
    c.beginPath(); c.arc(x!,y!,4,0,7); c.fill();
  }
},repeat);
const clockTex=()=>canvasTex(256,(c,s)=>{
  const g=c.createRadialGradient(s/2,s/2,10,s/2,s/2,s/2);
  g.addColorStop(0,'#2a1a4d'); g.addColorStop(0.8,'#170b30'); g.addColorStop(1,'#0d0524');
  c.fillStyle=g; c.beginPath(); c.arc(s/2,s/2,s/2-2,0,7); c.fill();
  c.strokeStyle=BRASS; c.lineWidth=7; c.beginPath(); c.arc(s/2,s/2,s/2-6,0,7); c.stroke();
  for(let i=0;i<12;i++){
    const a=i/12*Math.PI*2,big=i%3===0;
    c.strokeStyle=big?PINK:CYAN; c.lineWidth=big?7:3;
    c.beginPath();
    c.moveTo(s/2+Math.cos(a)*(s/2-(big?34:24)),s/2+Math.sin(a)*(s/2-(big?34:24)));
    c.lineTo(s/2+Math.cos(a)*(s/2-14),s/2+Math.sin(a)*(s/2-14)); c.stroke();
  }
  c.fillStyle=PINK; c.font=`900 ${s/4}px sans-serif`;
  c.textAlign='center'; c.textBaseline='middle'; c.fillText('✕',s/2,s/2);
});
const bannerTex=(color:string)=>canvasTex(128,(c,s)=>{
  c.fillStyle='#1d0f3d'; c.fillRect(0,0,s,s*1.6);
  c.strokeStyle=color; c.lineWidth=5; c.strokeRect(6,6,s-12,s-12);
  c.fillStyle=color; c.font=`900 ${s*0.72}px sans-serif`;
  c.textAlign='center'; c.textBaseline='middle'; c.fillText('✕',s/2,s/2);
});


/** Falling-code texture: glyph columns on near-black (Void rivers/walls). */
const GLYPHS='01✕<>/\\{}[]=+*#@$%&ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾇ';
const codeTex=(base='#07021a',colors=['#22d3ee','#ff2d95','#a5f3fc'],repeat=1)=>{
  const t=canvasTex(256,(c,s)=>{
    c.fillStyle=base; c.fillRect(0,0,s,s);
    const r=rng(123);
    c.font='700 15px monospace'; c.textAlign='center';
    for(let x=10;x<s;x+=18)for(let y=12;y<s;y+=17){
      if(r()<0.32)continue;
      c.fillStyle=colors[Math.floor(r()*colors.length)]!;
      c.globalAlpha=0.25+r()*0.75;
      c.fillText(GLYPHS[Math.floor(r()*GLYPHS.length)]!,x,y);
    }
    c.globalAlpha=1;
  },repeat);
  return t;
};
/** Mossy stone + root veins (Burrow ground/blocks). */
const mossTex=(base:string,repeat=1)=>canvasTex(256,(c,s)=>{
  c.fillStyle=base; c.fillRect(0,0,s,s);
  const r=rng(77);
  for(let i=0;i<240;i++){ // moss blotches
    c.fillStyle=`rgba(${18+r()*34},${78+r()*52},${34+r()*30},${0.1+r()*0.22})`;
    c.beginPath(); c.arc(r()*s,r()*s,4+r()*20,0,7); c.fill();
  }
  c.strokeStyle='rgba(46,32,18,0.8)'; c.lineWidth=5; // root veins
  for(let i=0;i<7;i++){
    c.beginPath(); let x=r()*s,y=0; c.moveTo(x,y);
    while(y<s){y+=22+r()*26;x+=(r()-0.5)*46;c.lineTo(x,y)} c.stroke();
  }
  for(let i=0;i<160;i++){c.fillStyle=`rgba(190,255,205,${r()*0.35})`;
    c.fillRect(r()*s,r()*s,2,2)}
},repeat);
/** Bark with glowing sap seams (Burrow trees/arches). */
const barkTex=()=>canvasTex(256,(c,s)=>{
  c.fillStyle='#2e2013'; c.fillRect(0,0,s,s);
  const r=rng(55);
  for(let x=0;x<s;x+=9){
    c.fillStyle=`rgba(${20+r()*40},${14+r()*26},8,0.85)`;
    c.fillRect(x+r()*4,0,4+r()*5,s);
  }
  c.strokeStyle='rgba(120,255,170,0.75)'; c.lineWidth=2;
  for(let i=0;i<9;i++){c.beginPath();const x=r()*s;c.moveTo(x,0);
    c.bezierCurveTo(x+14,s*0.33,x-14,s*0.66,x+6,s);c.stroke()}
},2);

/** Extruded gear: toothed ring with hub hole. Reused at many scales. */
function gearGeometry(teeth=12,rOut=1,rIn=0.78,depth=0.22){
  const shape=new THREE.Shape();
  const step=Math.PI*2/teeth;
  for(let i=0;i<teeth;i++){
    const a=i*step;
    const pts:[number,number][]=[[a,rIn],[a+step*0.28,rIn],[a+step*0.38,rOut],
      [a+step*0.62,rOut],[a+step*0.72,rIn]];
    for(const [ang,r] of pts){
      const x=Math.cos(ang)*r,y=Math.sin(ang)*r;
      if(i===0&&ang===a)shape.moveTo(x,y); else shape.lineTo(x,y);
    }
  }
  shape.closePath();
  const hole=new THREE.Path(); hole.absarc(0,0,0.3,0,Math.PI*2,true);
  shape.holes.push(hole);
  const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:0.03,bevelSize:0.03,bevelSegments:2,curveSegments:6});
  geo.translate(0,0,-depth/2);
  return geo;
}

export function buildWorld(world:World,opts:BuildWorldOptions={}):BuiltWorld{
  const isClock=world.id==='clock',isVoid=world.id==='void',isBurrow=world.id==='burrow'||world.id==='wonderland';
  const isWonder=world.id==='wonderland',isWeave=world.id==='weave',isMono=world.id==='monolith';
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(world.bg);
  scene.fog=new THREE.Fog(new THREE.Color(world.fog),isBurrow?44:58,isBurrow?170:210);
  const colliders:THREE.Object3D[]=[];
  const spinners:{o:THREE.Object3D;axis:'x'|'y'|'z';speed:number}[]=[];
  const pulsers:{m:THREE.MeshStandardMaterial;base:number;phase:number}[]=[];
  const bobbers:{o:THREE.Object3D;y:number;phase:number;amp:number}[]=[];
  const flowTex:{tex:THREE.Texture;speed:number}[]=[]; // code rivers/falls scroll
  const trimA=world.trim[0]!,trimB=world.trim[1]??CYAN;

  // ---- materials (shared) ----
  const std=(o:THREE.MeshStandardMaterialParameters)=>new THREE.MeshStandardMaterial(o);
  const matDarkMetal=std({map:isBurrow?barkTex():isVoid?codeTex('#0a0620',['#3b2a7a','#22d3ee','#ff2d95'],2)
    :plateTex('#241640','#120826',2),roughness:isBurrow?0.92:0.62,metalness:isBurrow?0.02:0.55});
  const matBlock=std({map:isBurrow?mossTex(world.block,1)
    :isVoid?codeTex('#120830',['#22d3ee','#ff78dc','#a855f7'],1)
    :plateTex('#4a3470','rgba(0,0,0,0.45)',1),
    roughness:isBurrow?0.9:0.5,metalness:isBurrow?0.02:0.45,
    emissive:isVoid?'#1c0a3d':'#000000',emissiveIntensity:isVoid?0.7:0});
  const matBrass=std({color:BRASS,roughness:0.34,metalness:0.9});
  const matBrassDark=std({color:'#7a5a24',roughness:0.45,metalness:0.85});
  const matDeck=std({map:plateTex('#2c1c52','#160b33',3),roughness:0.58,metalness:0.6});
  const glow=(color:string,i=1.4)=>std({color,emissive:color,emissiveIntensity:i,roughness:0.4});
  const matPink=glow(PINK),matCyan=glow(CYAN),matViolet=glow(VIOLET,1.1),
        matTrimA=glow(trimA),matTrimB=glow(trimB);
  const matBark=std({map:barkTex(),roughness:0.95,metalness:0});
  const matMoss=std({map:mossTex('#173d26',2),roughness:0.95,metalness:0});
  const matStone=std({map:mossTex('#3d4a42',1),roughness:0.9,metalness:0.05});
  const matObsidian=std({color:'#150a33',roughness:0.22,metalness:0.75});
  const matLeaf=std({color:'#175c36',roughness:0.9,metalness:0,
    emissive:'#0b3520',emissiveIntensity:0.35});
  const box=(w:number,h:number,d:number,m:THREE.Material,x=0,y=0,z=0)=>{
    const r=Math.min(0.16,Math.min(w,h,d)*0.3);
    const mesh=new THREE.Mesh(
      r>0.015?new RoundedBoxGeometry(w,h,d,2,r):new THREE.BoxGeometry(w,h,d),m);
    mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true;
    scene.add(mesh); return mesh;
  };
  const cyl=(rt:number,rb:number,h:number,m:THREE.Material,x=0,y=0,z=0,seg=24)=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),m);
    mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true;
    scene.add(mesh); return mesh;
  };
  const edges=(mesh:THREE.Mesh,color:string,opacity=0.55)=>{
    const e=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry,42),
      new THREE.LineBasicMaterial({color,transparent:true,opacity}));
    e.position.copy(mesh.position); e.rotation.copy(mesh.rotation);
    scene.add(e); return e;
  };
  const gearGeo=gearGeometry(12),gearGeoSmall=gearGeometry(9,1,0.74,0.18);
  const gear=(x:number,y:number,z:number,scale:number,m:THREE.Material,speed:number,
              rx=0,ry=0,small=false)=>{
    const g=new THREE.Mesh(small?gearGeoSmall:gearGeo,m);
    g.position.set(x,y,z); g.rotation.set(rx,ry,0); g.scale.setScalar(scale);
    g.castShadow=true; scene.add(g);
    spinners.push({o:g,axis:'z',speed});
    const hub=cyl(0.16*scale,0.16*scale,0.34*scale,matBrassDark,x,y,z,10);
    hub.rotation.x=Math.PI/2+rx; hub.rotation.z=ry;
    return g;
  };

  /** Displaced-icosahedron blob: organic canopy/mound/rock mass with
   *  smooth normals (deterministic per seed). */
  const blob=(r:number,m:THREE.Material,x:number,y:number,z:number,
      seed=1,sy=0.72)=>{
    const geo=new THREE.IcosahedronGeometry(r,3);
    const pos=geo.attributes.position as THREE.BufferAttribute;
    const v=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i);
      const n=1+0.14*Math.sin(v.x/r*3.1+seed*1.7)*Math.cos(v.z/r*2.6-seed)
        +0.08*Math.sin(v.y/r*4.3+seed*2.9);
      pos.setXYZ(i,v.x*n,v.y*n,v.z*n);
    }
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,m);
    mesh.position.set(x,y,z); mesh.scale.y=sy;
    mesh.castShadow=true; mesh.receiveShadow=true; scene.add(mesh);
    return mesh;
  };
  /** Lathed mushroom: tapered stem profile + domed cap + glow spots. */
  const mushroom=(x:number,y:number,z:number,s:number,capColor:string)=>{
    const stem=new THREE.Mesh(new THREE.LatheGeometry(
      [[0.34,0],[0.28,0.3],[0.2,0.8],[0.19,1.25],[0.27,1.5]]
        .map(([r=0,h=0])=>new THREE.Vector2(r*s,h*s)),22),matStone);
    stem.position.set(x,y,z); stem.castShadow=true; scene.add(stem);
    const cap=new THREE.Mesh(
      new THREE.SphereGeometry(0.95*s,26,16,0,Math.PI*2,0,Math.PI*0.54),
      glow(capColor,0.55));
    cap.position.set(x,y+1.48*s,z); cap.scale.y=0.78; cap.castShadow=true;
    scene.add(cap);
    for(let i=0;i<5;i++){
      const a=i*1.35+seedOf(x,z);
      const spot=new THREE.Mesh(new THREE.SphereGeometry(0.11*s,12,9),matTrimB);
      spot.position.set(x+Math.cos(a)*0.58*s,y+1.92*s,z+Math.sin(a)*0.58*s);
      spot.scale.y=0.55; scene.add(spot);
    }
    return cap;
  };
  const seedOf=(x:number,z:number)=>Math.abs(Math.sin(x*12.9+z*78.2))*6.28;

  // ---- sky, stars, planet ----
  const sky=new THREE.Mesh(new THREE.SphereGeometry(240,24,16),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{top:{value:new THREE.Color(world.sky[0])},
      mid:{value:new THREE.Color(world.sky[1])},
      bot:{value:new THREE.Color(world.sky[2])},
      glowC:{value:new THREE.Color(isBurrow?'#78ffaa':PINK)}},
    vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec3 vP;uniform vec3 top,mid,bot,glowC;
      void main(){float h=normalize(vP).y;
        vec3 c=h>0.12?mix(mid,top,smoothstep(0.12,0.65,h)):mix(bot,mid,smoothstep(-0.25,0.12,h));
        c+=glowC*pow(max(0.0,1.0-abs(h-0.02)*4.5),3.0)*0.28;
        gl_FragColor=vec4(c,1.0);}`,
  }));
  scene.add(sky);
  {
    const r=rng(42),pos=new Float32Array(900*3);
    for(let i=0;i<900;i++){
      const a=r()*Math.PI*2,e=Math.asin(r()*0.95),d=215;
      pos.set([Math.cos(a)*Math.cos(e)*d,Math.sin(e)*d+4,Math.sin(a)*Math.cos(e)*d],i*3);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    scene.add(new THREE.Points(g,new THREE.PointsMaterial({
      color:'#cdd6ff',size:1.15,sizeAttenuation:false,fog:false,transparent:true,opacity:0.85})));
  }
  const planet=new THREE.Mesh(new THREE.SphereGeometry(13,32,32),
    std({color:world.planet,emissive:world.planet,emissiveIntensity:0.32,roughness:0.9,fog:false})); // sky body: never fogged out
  planet.position.set(-62,44,-128); scene.add(planet);
  const ring=new THREE.Mesh(new THREE.RingGeometry(16,22.5,56),
    new THREE.MeshBasicMaterial({color:world.ring,side:THREE.DoubleSide,
      transparent:true,opacity:0.65,fog:false}));
  ring.position.copy(planet.position); ring.rotation.x=Math.PI/2.55; scene.add(ring);
  spinners.push({o:ring,axis:'z',speed:0.008});

  // ---- lights ----
  scene.add(new THREE.HemisphereLight(
    isBurrow?0xbfffd9:isVoid?0xa8c8ff:0xd8c8ff,
    isBurrow?0x14301e:isVoid?0x1c0a3d:0x2a1450,isBurrow?0.95:1.3));
  const sun=new THREE.DirectionalLight(isBurrow?0xd9ffd0:isVoid?0xcfe0ff:0xffe3c2,isBurrow?2.0:2.5);
  sun.position.set(34,46,20); sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-54; sun.shadow.camera.right=54;
  sun.shadow.camera.top=54; sun.shadow.camera.bottom=-54;
  sun.shadow.camera.near=8; sun.shadow.camera.far=140;
  sun.shadow.bias=-0.0004; sun.shadow.normalBias=0.05;
  scene.add(sun);
  const centreLight=new THREE.PointLight(isBurrow?'#78ffaa':isVoid?CYAN:PINK,900,70,1.9);
  centreLight.position.set(0,11,0); scene.add(centreLight);
  const accentLights:[number,number,string][]=isBurrow
    ?[[-26,26,'#ffc440'],[26,-26,'#78ffaa']]:[[-26,26,CYAN],[26,-26,VIOLET]];
  for(const [x,z,c] of accentLights){
    const pl=new THREE.PointLight(c,420,52,1.9); pl.position.set(x,7,z); scene.add(pl);
  }

  // ---- ground: plated disc + emissive inlay rings + outer apron ----
  const ground=new THREE.Mesh(new THREE.CircleGeometry(world.arenaRadius,64),
    std({map:isWonder?plateTex('#4d1c5e','rgba(255,209,232,0.35)',18):isBurrow?mossTex(world.ground[0]!,16)
      :isVoid?codeTex('#0d0524',['#24104d','#22d3ee','#ff2d95'],18)
      :plateTex('#38245c','rgba(0,0,0,0.5)',22),
      roughness:isBurrow?0.95:0.5,metalness:isBurrow?0:0.55,
      emissive:isVoid?'#140838':'#000000',emissiveIntensity:isVoid?0.55:0}));
  ground.rotation.x=-Math.PI/2; ground.receiveShadow=true;
  scene.add(ground); colliders.push(ground);
  const apron=new THREE.Mesh(new THREE.RingGeometry(world.arenaRadius,150,48),
    std({color:isBurrow?'#06180e':isVoid?'#05020f':'#0a0518',roughness:1}));
  apron.rotation.x=-Math.PI/2; apron.position.y=-0.06; scene.add(apron);
  for(const [r,m,op] of [[12.5,matPink,0.8],[18,matCyan,0.55],[30,matViolet,0.5],[43.5,matTrimA,0.75]] as const){
    const inlay=new THREE.Mesh(new THREE.TorusGeometry(r,0.09,8,80),
      new THREE.MeshBasicMaterial({color:(m as THREE.MeshStandardMaterial).color,
        transparent:true,opacity:op}));
    inlay.rotation.x=Math.PI/2; inlay.scale.z=0.35;
    inlay.position.y=0.03; scene.add(inlay);
  }

  // ---- perimeter + distant landscape (themed per world) ----
  const R=world.arenaRadius;
  if(isClock){ // panelled ring, neon crown, gate pillars, gear skyline
    for(let i=0;i<28;i++){
      const a=i/28*Math.PI*2,r=R-0.4;
      const panel=box(10.4,5.2,0.7,matDarkMetal,Math.cos(a)*r,2.6,Math.sin(a)*r);
      panel.rotation.y=-a+Math.PI/2; panel.castShadow=false;
      const strip=box(10.4,0.16,0.78,i%2?matCyan:matPink,Math.cos(a)*r,5.28,Math.sin(a)*r);
      strip.rotation.y=-a+Math.PI/2; strip.castShadow=false;
      if(i%4===0){
        const px=Math.cos(a)*(r-0.7),pz=Math.sin(a)*(r-0.7);
        cyl(0.42,0.55,7.4,matBrassDark,px,3.7,pz,10);
        const tip=new THREE.Mesh(new THREE.OctahedronGeometry(0.5),matPink);
        tip.position.set(px,7.9,pz); scene.add(tip);
        bobbers.push({o:tip,y:7.9,phase:i,amp:0.18});
        spinners.push({o:tip,axis:'y',speed:0.9});
      }
    }
    const r=rng(99);
    for(let i=0;i<34;i++){ // dream-city + steam stacks
      const a=r()*Math.PI*2,d=72+r()*46,h=10+r()*30;
      const t=box(6+r()*9,h,6+r()*9,std({color:'#160b33',roughness:1}),
        Math.cos(a)*d,h/2-1,Math.sin(a)*d);
      t.castShadow=t.receiveShadow=false; t.rotation.y=r()*3;
      if(r()>0.5)cyl(0.9,1.3,h*0.7,matBrassDark,Math.cos(a)*(d-7),h*0.35,Math.sin(a)*(d-7),10)
        .castShadow=false;
      if(r()>0.55)box(0.4,1.6,0.4,r()>0.5?matCyan:matPink,
        Math.cos(a)*(d-4),h*0.7,Math.sin(a)*(d-4)).castShadow=false;
    }
    gear(-52,20,-58,7,matBrassDark,0.05); gear(58,26,-44,5.5,matBrassDark,-0.07);
    gear(48,15,62,6,matBrassDark,0.06); gear(-60,13,40,4.5,matBrassDark,-0.09);
    // pipe aqueduct ring outside the wall
    const aqua=new THREE.Mesh(new THREE.TorusGeometry(R+7,0.55,10,64),matBrassDark);
    aqua.rotation.x=Math.PI/2; aqua.position.y=8.5; scene.add(aqua);
    const aquaGlow=new THREE.Mesh(new THREE.TorusGeometry(R+7,0.16,8,64),matCyan);
    aquaGlow.rotation.x=Math.PI/2; aquaGlow.position.y=9.15; scene.add(aquaGlow);
  }else if(isVoid){ // obsidian shard ring + floating data islands + codefalls
    const r=rng(7);
    for(let i=0;i<36;i++){
      const a=i/36*Math.PI*2,rr=R-0.2,h=4.5+((i*37)%5);
      const shard=new THREE.Mesh(new THREE.ConeGeometry(1.5,h,4),matObsidian);
      shard.position.set(Math.cos(a)*rr,h/2-0.4,Math.sin(a)*rr);
      shard.rotation.y=-a; shard.castShadow=false; scene.add(shard);
      const edge=box(0.14,h*0.8,0.14,i%2?matCyan:matPink,
        Math.cos(a)*(rr-1.1),h*0.42,Math.sin(a)*(rr-1.1));
      edge.castShadow=false;
      if(i%6===0){ // holo ring gate
        const halo=new THREE.Mesh(new THREE.TorusGeometry(2.2,0.09,8,36),
          i%12?matCyan:matPink);
        halo.position.set(Math.cos(a)*(rr-2.6),4.6,Math.sin(a)*(rr-2.6));
        halo.rotation.y=-a+Math.PI/2; scene.add(halo);
        spinners.push({o:halo,axis:'z',speed:0.5});
      }
    }
    for(let i=0;i<22;i++){ // floating data islands with code faces
      const a=r()*Math.PI*2,d=66+r()*55,y=9+r()*26,w=5+r()*9;
      const isl=box(w,1.1,w*0.7,matBlock,Math.cos(a)*d,y,Math.sin(a)*d);
      isl.castShadow=isl.receiveShadow=false; isl.rotation.y=r()*3;
      const under=new THREE.Mesh(new THREE.ConeGeometry(w*0.42,w*0.8,5),matObsidian);
      under.position.set(Math.cos(a)*d,y-w*0.45,Math.sin(a)*d);
      under.rotation.x=Math.PI; scene.add(under);
      bobbers.push({o:isl,y,phase:i*1.3,amp:0.7});
      if(i%3===0){ // code waterfall off the island edge (scrolling glyphs)
        const tex=codeTex('#05020f',['#22d3ee','#a5f3fc','#ff78dc'],2);
        flowTex.push({tex,speed:0.55});
        const fall=new THREE.Mesh(new THREE.PlaneGeometry(2.6,y),
          new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0.5,
            side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
        fall.position.set(Math.cos(a)*(d-3),y/2,Math.sin(a)*(d-3));
        fall.rotation.y=-a+Math.PI/2; scene.add(fall);
      }
    }
    for(let i=0;i<16;i++){ // distant server monoliths
      const a=r()*Math.PI*2,d=84+r()*40,h=16+r()*30;
      const m=box(4+r()*4,h,4,matBlock,Math.cos(a)*d,h/2-1,Math.sin(a)*d);
      m.castShadow=m.receiveShadow=false; m.rotation.y=-a;
    }
  }else{ // burrow: root-arch hedge ring + canopy forest + hills
    const r=rng(21);
    for(let i=0;i<26;i++){
      const a=i/26*Math.PI*2,rr=R-0.4;
      const mound=blob(3.4,matMoss,Math.cos(a)*rr,0.4,Math.sin(a)*rr,i+1,0.62);
      mound.scale.x=1.25; mound.castShadow=false;
      if(i%2===0){ // root arch over the hedge
        const arch=new THREE.Mesh(new THREE.TorusGeometry(3.1,0.34,8,18,Math.PI),matBark);
        arch.position.set(Math.cos(a)*(rr-1.2),0.2,Math.sin(a)*(rr-1.2));
        arch.rotation.y=-a+Math.PI/2; arch.castShadow=true; scene.add(arch);
      }
      if(i%3===0) // lathed glow mushroom on the mound
        mushroom(Math.cos(a)*(rr-2),0.65,Math.sin(a)*(rr-2),1,'#2c8a5e');
    }
    for(let i=0;i<30;i++){ // giant canopy trees beyond the hedge
      const a=r()*Math.PI*2,d=64+r()*52,h=16+r()*22;
      const trunk=cyl(1.1,2.1,h,matBark,Math.cos(a)*d,h/2-1,Math.sin(a)*d,14);
      trunk.castShadow=false;
      for(let j=0;j<3;j++)
        blob(5+r()*5,matLeaf,Math.cos(a)*d+(r()-0.5)*7,h+2+j*2.6,
          Math.sin(a)*d+(r()-0.5)*7,i*3+j+1,0.62).castShadow=false;
      if(r()>0.6){const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.5,12,10),matTrimB);
        lamp.position.set(Math.cos(a)*(d-6),h*0.55,Math.sin(a)*(d-6)); scene.add(lamp);
        bobbers.push({o:lamp,y:h*0.55,phase:i,amp:0.4});}
    }
    for(let i=0;i<10;i++){ // rolling hills
      const a=r()*Math.PI*2,d=105+r()*45;
      blob(22+r()*18,matMoss,Math.cos(a)*d,-2,Math.sin(a)*d,i+7,0.32)
        .castShadow=false;
    }
  }

  // ---- v5 cover blocks, dressed per theme (collision unchanged) ----
  for(const [x,z,w,h,d] of world.blocks){
    const m=box(w,h,d,matBlock,x,h/2,z); edges(m,trimA,isBurrow?0.25:0.5); colliders.push(m);
    if(isBurrow){ // moss cap + roots gripping the stone + glow flowers
      const cap=blob(Math.max(w,d)*0.58,matMoss,x,h+0.05,z,x-z,
        0.3/Math.max(w,d)); cap.scale.x=w/Math.max(w,d);
      cap.scale.z=d/Math.max(w,d); cap.castShadow=false;
      for(const sx of[-1,1]){
        const root=cyl(0.13,0.2,h*0.95,matBark,x+sx*(w/2+0.08),h*0.45,z+d/4,7);
        root.rotation.z=sx*0.16;
      }
      for(let i=0;i<3;i++){
        const f=new THREE.Mesh(new THREE.OctahedronGeometry(0.11),matTrimB);
        f.position.set(x-w/3+i*w/3,h+0.42,z); scene.add(f);
      }
    }else if(isVoid){ // obsidian slab, code face, levitating shard finial
      box(w+0.1,0.14,d+0.1,matTrimA,x,h+0.07,z).castShadow=false;
      const tex=codeTex('#05020f',['#22d3ee','#ff2d95'],1);
      flowTex.push({tex,speed:0.35});
      const face=new THREE.Mesh(new THREE.PlaneGeometry(w*0.86,h*0.8),
        new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0.75,
          depthWrite:false,blending:THREE.AdditiveBlending}));
      face.position.set(x,h/2,z+d/2+0.05); scene.add(face);
      if(h>=3.6){
        const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),matCyan);
        shard.scale.y=1.9; shard.position.set(x,h+1,z); scene.add(shard);
        spinners.push({o:shard,axis:'y',speed:1.1});
        bobbers.push({o:shard,y:h+1,phase:x,amp:0.22});
      }
    }else{
      box(w+0.1,0.14,d+0.1,matTrimA,x,h+0.07,z).castShadow=false;
      box(w*0.7,0.1,0.06,matCyan,x,h*0.55,z+d/2+0.04).castShadow=false;
      if(h>=4.4)gear(x,h+1.15,z,0.95,matBrass,x>0?0.5:-0.5,0,0,true);
    }
  }

  // ---- in-arena landscape: Void code rivers / Burrow pond+arches ----
  if(isVoid){
    // Rivers of code: three flowing glyph channels crossing the arena floor.
    // Flat + walkable (dream-code), obsidian banks read the edges.
    const river=(pts:[number,number][],width:number,speed:number)=>{
      for(let i=0;i<pts.length-1;i++){
        const [x1,z1]=pts[i]!,[x2,z2]=pts[i+1]!;
        const len=Math.hypot(x2-x1,z2-z1),ang=Math.atan2(z2-z1,x2-x1);
        const tex=codeTex('#03101f',['#22d3ee','#a5f3fc','#ff78dc'],1);
        tex.repeat.set(len/3.2,1); flowTex.push({tex,speed});
        const seg=new THREE.Mesh(new THREE.PlaneGeometry(len,width),
          new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0.92,
            depthWrite:false,blending:THREE.AdditiveBlending}));
        seg.rotation.set(-Math.PI/2,0,-ang);
        seg.position.set((x1+x2)/2,0.045,(z1+z2)/2); scene.add(seg);
        for(const side of[-1,1]){ // glowing bank line
          const bank=box(len,0.09,0.16,side>0?matCyan:matPink,
            (x1+x2)/2-Math.sin(ang)*side*(width/2+0.12),0.05,
            (z1+z2)/2+Math.cos(ang)*side*(width/2+0.12));
          bank.rotation.y=-ang; bank.castShadow=false;
        }
      }
    };
    river([[-44,16],[-22,8],[-4,12],[16,4],[44,-4]],3.4,0.5);
    river([[-30,-44],[-14,-22],[2,-26],[18,-14],[34,-30]],2.7,-0.42);
    river([[26,44],[18,24],[24,6],[36,-12]],2.4,0.62);
    // codefall curtain behind the north spire
    const tex=codeTex('#05020f',['#22d3ee','#ff78dc','#a855f7'],3);
    flowTex.push({tex,speed:0.8});
    const curtain=new THREE.Mesh(new THREE.PlaneGeometry(26,17),
      new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0.4,
        side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
    curtain.position.set(0,8.5,-41); scene.add(curtain);
  }
  if(isBurrow){
    // dream pond (south-east), lily pads + glow reeds; flat visual, walkable edge
    const pond=new THREE.Mesh(new THREE.CircleGeometry(6.4,36),
      std({color:'#0d4a3a',roughness:0.15,metalness:0.4,
        emissive:'#0b5e4a',emissiveIntensity:0.5,transparent:true,opacity:0.92}));
    pond.rotation.x=-Math.PI/2; pond.position.set(24,0.04,26); scene.add(pond);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(6.4,0.28,8,40),matStone);
    rim.rotation.x=Math.PI/2; rim.position.set(24,0.1,26); rim.scale.z=0.4; scene.add(rim);
    const rp=rng(4);
    for(let i=0;i<9;i++){
      const a=rp()*Math.PI*2,d=rp()*4.6;
      const lily=new THREE.Mesh(new THREE.CircleGeometry(0.5+rp()*0.5,12),matLeaf);
      lily.rotation.x=-Math.PI/2;
      lily.position.set(24+Math.cos(a)*d,0.09,26+Math.sin(a)*d); scene.add(lily);
      if(i%3===0){const bloom=new THREE.Mesh(new THREE.OctahedronGeometry(0.16),matTrimA);
        bloom.position.copy(lily.position); bloom.position.y=0.3; scene.add(bloom);}
    }
    // root arches over the two main lanes
    for(const [x,z,ry] of [[0,20,0],[0,-24,0],[-22,4,Math.PI/2],[22,4,Math.PI/2]] as const){
      const arch=new THREE.Mesh(new THREE.TorusGeometry(4.4,0.42,9,20,Math.PI),matBark);
      arch.position.set(x,0.1,z); arch.rotation.y=ry; arch.castShadow=true; scene.add(arch);
      for(let i=0;i<5;i++){const a=(i+0.5)/5*Math.PI;
        const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.17,10,10),matTrimB);
        lamp.position.set(x+Math.cos(a)*4.4*Math.cos(ry),Math.sin(a)*4.4-0.35,
          z-Math.cos(a)*4.4*Math.sin(ry));
        scene.add(lamp); bobbers.push({o:lamp,y:lamp.position.y,phase:i+x,amp:0.12});}
    }
    // burrow mounds with dark doorways (the burrow itself)
    for(const [x,z] of [[-30,26],[30,-28],[-32,-14]] as const){
      const mound=blob(4.2,matMoss,x,0.3,z,x+z,0.66);
      mound.scale.x=1.2;
      const door=new THREE.Mesh(new THREE.CircleGeometry(1.25,20),
        std({color:'#04120a',roughness:1}));
      door.position.set(x-Math.sign(x)*4.4,1.35,z); door.rotation.y=-Math.sign(x)*Math.PI/2;
      scene.add(door);
      const glowRing=new THREE.Mesh(new THREE.TorusGeometry(1.3,0.07,8,24),matTrimA);
      glowRing.position.copy(door.position); glowRing.rotation.y=door.rotation.y;
      scene.add(glowRing);
    }
  }

  // ---- Phase 1 platforms (clock): plaza / bridges / towers / stairs ----
  const rail=(x:number,y:number,z:number,len:number,alongX:boolean)=>{
    const top=box(alongX?len:0.09,0.09,alongX?0.09:len,matBrass,x,y+1.02,z);
    top.castShadow=false;
    const mid=box(alongX?len:0.06,0.06,alongX?0.06:len,matCyan,x,y+0.55,z);
    mid.castShadow=false;
    const n=Math.max(2,Math.round(len/2.4));
    for(let i=0;i<=n;i++){
      const t=-len/2+len*i/n;
      cyl(0.045,0.045,1.02,matBrassDark,alongX?x+t:x,y+0.51,alongX?z:z+t,6).castShadow=false;
    }
  };
  const buildPlatform=(p:Platform)=>{
    const h=p.top-p.bottom;
    if(p.kind==='towerBase')return; // central tower built separately below
    const deck=box(p.w,h,p.d,p.kind==='step'?matBlock:matDeck,p.x,p.bottom+h/2,p.z);
    colliders.push(deck);
    if(p.kind==='plaza'){
      edges(deck,PINK,0.7);
      box(p.w+2.4,0.34,p.d+2.4,matDarkMetal,p.x,0.17,p.z);
      const inlay=new THREE.Mesh(new THREE.RingGeometry(6.6,6.95,56),
        new THREE.MeshBasicMaterial({color:PINK,transparent:true,opacity:0.85}));
      inlay.rotation.x=-Math.PI/2; inlay.position.y=p.top+0.03; scene.add(inlay);
      for(const sx of[-1,1])for(const sz of[-1,1]){
        cyl(0.14,0.2,2.6,matBrassDark,sx*8.1,p.top+1.3,sz*8.1,8);
        const orb=new THREE.Mesh(new THREE.SphereGeometry(0.34,16,16),matCyan);
        orb.position.set(sx*8.1,p.top+2.85,sz*8.1); scene.add(orb);
        pulsers.push({m:matCyan,base:1.4,phase:sx+sz});
      }
    }
    if(p.kind==='step'){
      const alongX=p.w>p.d;
      box(alongX?p.w:0.16,0.1,alongX?0.16:p.d,matBrass,
        p.x+(alongX?0:Math.sign(p.x||1)*(p.w/2-0.08)),p.top+0.02,
        p.z+(alongX?Math.sign(p.z||1)*(p.d/2-0.08):0)).castShadow=false;
    }
    if(p.kind==='bridge'){
      const alongX=p.w>p.d,len=alongX?p.w:p.d;
      edges(deck,CYAN,0.45);
      // under-glow + side girders
      box(alongX?len:0.18,0.12,alongX?0.18:len,matCyan,
        p.x+(alongX?0:1.72),p.bottom+0.1,p.z+(alongX?1.72:0)).castShadow=false;
      box(alongX?len:0.18,0.12,alongX?0.18:len,matPink,
        p.x-(alongX?0:1.72),p.bottom+0.1,p.z-(alongX?1.72:0)).castShadow=false;
      // rails: inner side full, outer side gapped at the staircase (centre)
      const outer=alongX?Math.sign(p.z):Math.sign(p.x);
      const railAt=(side:number,offset:number,segLen:number)=>{
        rail(alongX?p.x+offset:p.x+side*1.68,p.top,
             alongX?p.z+side*1.68:p.z+offset,segLen,alongX);
      };
      railAt(-outer,0,len);
      railAt(outer,-len/4-1.1,len/2-2.2);
      railAt(outer,len/4+1.1,len/2-2.2);
      // support pillars + cross arches
      for(const t of[-14.7,-4.9,4.9,14.7]){
        const px=alongX?p.x+t:p.x,pz=alongX?p.z:p.z+t;
        cyl(0.55,0.85,p.bottom,matDarkMetal,px,p.bottom/2,pz,10);
        cyl(0.95,0.95,0.4,matBrass,px,p.bottom-0.25,pz,10);
        gear(px+(alongX?0:1.9),2.1,pz+(alongX?1.9:0),1.15,matBrassDark,
          t>0?0.35:-0.35,0,alongX?0:Math.PI/2,true);
      }
    }
    if(p.kind==='tower'){
      edges(deck,VIOLET,0.6);
      for(const sx of[-1,1])for(const sz of[-1,1]){
        cyl(0.5,0.8,p.bottom,matDarkMetal,p.x+sx*3.7,p.bottom/2,p.z+sz*3.7,10);
        cyl(0.11,0.11,3.6,matBrass,p.x+sx*3.9,p.top+1.8,p.z+sz*3.9,8);
      }
      const roof=new THREE.Mesh(new THREE.ConeGeometry(6.7,2.4,4),
        std({map:plateTex('#3a1c6e','#1d0f3d',2),roughness:0.55,metalness:0.5}));
      roof.position.set(p.x,p.top+4.9,p.z); roof.rotation.y=Math.PI/4;
      roof.castShadow=true; scene.add(roof);
      const finial=new THREE.Mesh(new THREE.OctahedronGeometry(0.55),matPink);
      finial.position.set(p.x,p.top+6.6,p.z); scene.add(finial);
      spinners.push({o:finial,axis:'y',speed:1.2});
      bobbers.push({o:finial,y:p.top+6.6,phase:p.x,amp:0.15});
      const lantern=new THREE.Mesh(new THREE.SphereGeometry(0.42,16,16),matTrimA);
      lantern.position.set(p.x,p.top+3.1,p.z); scene.add(lantern);
      gear(p.x+Math.sign(p.x)*4.75,p.top-0.6,p.z,1.7,matBrass,
        Math.sign(p.x)*0.4,0,Math.PI/2);
      const banner=new THREE.Mesh(new THREE.PlaneGeometry(1.7,2.7),
        std({map:bannerTex(PINK),side:THREE.DoubleSide,emissive:PINK,emissiveIntensity:0.25}));
      banner.position.set(p.x,p.top+1.7,p.z+Math.sign(p.z)*4.55);
      if(p.z<0)banner.rotation.y=Math.PI;
      scene.add(banner);
    }
  };
  for(const p of platformsFor(world.id))buildPlatform(p);

  // ---- central clock tower (clock) / monolith spire (other worlds) ----
  const clockHands:THREE.Object3D[]=[];
  if(isClock){
    const base=box(6.4,5,6.4,matDarkMetal,0,2.5,0); edges(base,BRASS,0.5); colliders.push(base);
    const tier=box(5.2,4,5.2,matBlock,0,7,0); edges(tier,CYAN,0.4); colliders.push(tier);
    const housing=box(5.8,4.2,5.8,matDarkMetal,0,11.1,0); edges(housing,PINK,0.55); colliders.push(housing);
    const spire=new THREE.Mesh(new THREE.ConeGeometry(4.4,4.6,4),
      std({map:plateTex('#3a1c6e','#1d0f3d',2),roughness:0.5,metalness:0.55}));
    spire.position.y=15.5; spire.rotation.y=Math.PI/4; spire.castShadow=true; scene.add(spire);
    const finial=new THREE.Mesh(new THREE.OctahedronGeometry(0.8),matPink);
    finial.position.y=18.4; scene.add(finial);
    spinners.push({o:finial,axis:'y',speed:0.8});
    bobbers.push({o:finial,y:18.4,phase:0,amp:0.22});
    const face=clockTex();
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      const dial=new THREE.Mesh(new THREE.CircleGeometry(2.35,40),
        std({map:face,emissive:'#ffffff',emissiveMap:face,emissiveIntensity:0.55}));
      dial.position.set(Math.sin(a)*2.93,11.1,Math.cos(a)*2.93);
      dial.rotation.y=a; scene.add(dial);
      const rim=new THREE.Mesh(new THREE.TorusGeometry(2.4,0.13,10,44),matBrass);
      rim.position.copy(dial.position); rim.rotation.y=a; scene.add(rim);
      // hands on every face, all driven by match time (120 BPM second hand!)
      const handG=new THREE.Group();
      handG.position.set(Math.sin(a)*3.02,11.1,Math.cos(a)*3.02); handG.rotation.y=a;
      const hour=box(0.16,1.25,0.05,matPink,0,0,0); hour.position.set(0,0.5,0);
      const minute=box(0.11,1.95,0.05,matCyan,0,0,0); minute.position.set(0,0.82,0.02);
      const hourPivot=new THREE.Group(),minPivot=new THREE.Group();
      hourPivot.add(hour); minPivot.add(minute);
      scene.remove(hour); scene.remove(minute);
      handG.add(hourPivot,minPivot); scene.add(handG);
      clockHands.push(hourPivot,minPivot);
    }
    // flanking great gears + corner pipes + buttress fins
    gear(4.6,6.4,0,2.5,matBrass,0.28,0,Math.PI/2);
    gear(-4.6,6.4,0,2.5,matBrass,-0.28,0,Math.PI/2);
    gear(0,3.4,4.4,1.6,matBrassDark,-0.45);
    gear(0,3.4,-4.4,1.6,matBrassDark,0.45);
    for(const sx of[-1,1])for(const sz of[-1,1]){
      cyl(0.3,0.3,9,matBrassDark,sx*3.35,4.5,sz*3.35,10);
      const elbow=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.3,8,12,Math.PI/2),matBrass);
      elbow.position.set(sx*3.35,9,sz*3.35); scene.add(elbow);
      const fin=box(0.35,4.6,1.7,matBlock,sx*3.6,2.3,sz*3.6);
      fin.rotation.y=Math.atan2(sx,sz);
    }
    // glowing windows up the tiers (instanced)
    const winGeo=new THREE.PlaneGeometry(0.42,0.72);
    const wins=new THREE.InstancedMesh(winGeo,glow('#ffc440',1.6),48);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();
    let wi=0;
    for(let i=0;i<4;i++)for(let j=0;j<12;j++){
      const a=i*Math.PI/2,y=1.4+(j%6)*1.45,off=-1.6+Math.floor(j/6)*3.2;
      const r=y<5?3.22:2.62;
      e.set(0,a,0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(
        Math.sin(a)*r+Math.cos(a)*off,y,Math.cos(a)*r-Math.sin(a)*off),
        q,new THREE.Vector3(1,1,1));
      wins.setMatrixAt(wi++,m4);
    }
    scene.add(wins);
  }else if(isVoid){ // Codefall Spire: obsidian monolith, orbiting data rings
    const spire=box(3.4,13,3.4,matObsidian,0,6.5,-30); edges(spire,trimA,0.75); colliders.push(spire);
    const tex=codeTex('#05020f',['#22d3ee','#ff78dc'],2);
    flowTex.push({tex,speed:0.7});
    const face=new THREE.Mesh(new THREE.PlaneGeometry(3,11.5),
      new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0.85,
        depthWrite:false,blending:THREE.AdditiveBlending}));
    face.position.set(0,6.5,-28.25); scene.add(face);
    for(let i=0;i<3;i++){
      const ringM=new THREE.Mesh(new THREE.TorusGeometry(3.4-i*0.55,0.09,8,44),
        i%2?matPink:matCyan);
      ringM.position.set(0,10.5+i*1.7,-30); ringM.rotation.x=Math.PI/2.4;
      scene.add(ringM); spinners.push({o:ringM,axis:'z',speed:0.4+i*0.22});
    }
    const orb=new THREE.Mesh(new THREE.OctahedronGeometry(1),matTrimA);
    orb.position.set(0,16.2,-30); scene.add(orb);
    spinners.push({o:orb,axis:'y',speed:0.7});
    bobbers.push({o:orb,y:16.2,phase:0,amp:0.35});
    for(const sx of[-1,1]){ // flanking server pylons
      const py=box(1.6,7.5,1.6,matBlock,sx*5.4,3.75,-30);
      edges(py,CYAN,0.5); colliders.push(py);
      const tip=new THREE.Mesh(new THREE.OctahedronGeometry(0.4),matPink);
      tip.position.set(sx*5.4,8.3,-30); scene.add(tip);
      bobbers.push({o:tip,y:8.3,phase:sx,amp:0.25});
    }
  }else if(world.id==='burrow'){ // Mother Mushroom landmark
    const stem=cyl(1.7,2.6,8.5,matStone,0,4.25,-30,14); colliders.push(stem);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(6.4,26,14,0,Math.PI*2,0,Math.PI/2),
      std({map:mossTex('#1e6e42',2),roughness:0.85,emissive:'#0b3520',emissiveIntensity:0.4}));
    cap.position.set(0,8.2,-30); cap.scale.y=0.62; cap.castShadow=true; scene.add(cap);
    const gills=new THREE.Mesh(new THREE.CircleGeometry(5.9,32),
      new THREE.MeshBasicMaterial({color:'#a7ffc4',transparent:true,opacity:0.5,
        side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
    gills.rotation.x=Math.PI/2; gills.position.set(0,8.05,-30); scene.add(gills);
    const rp=rng(8);
    for(let i=0;i<14;i++){ // glowing spots on the cap
      const a=rp()*Math.PI*2,d=1.4+rp()*4.4;
      const spot=new THREE.Mesh(new THREE.SphereGeometry(0.3+rp()*0.35,10,8),matTrimA);
      spot.position.set(Math.cos(a)*d,8.2+Math.sqrt(Math.max(0,40-d*d))*0.62,-30+Math.sin(a)*d);
      spot.scale.y=0.45; scene.add(spot);
    }
    for(const sx of[-1,1]){ // child mushrooms
      cyl(0.7,1.1,3.6,matStone,sx*6.4,1.8,-28.5,12);
      const child=new THREE.Mesh(new THREE.SphereGeometry(2.5,18,10,0,Math.PI*2,0,Math.PI/2),
        glow('#2c8a5e',0.5));
      child.position.set(sx*6.4,3.5,-28.5); child.scale.y=0.65; child.castShadow=true;
      scene.add(child);
    }
    const crown=new THREE.Mesh(new THREE.OctahedronGeometry(0.8),matTrimB);
    crown.position.set(0,13.6,-30); scene.add(crown);
    spinners.push({o:crown,axis:'y',speed:0.6});
    bobbers.push({o:crown,y:13.6,phase:0,amp:0.3});
  }


  // ---- beta8 new arenas: Wonderland castle / Weave loom / Monolith door ----
  if(isWonder){
    // Castle centre: walls with 4 door gaps (indoor fight), corner turrets
    const wallM=std({color:'#6e3a6e',roughness:.75}); const roofM=glow('#ff2d95',.35);
    for(const [x,z,w,d] of [[-5.5,-8,7,1],[5.5,-8,7,1],[-5.5,8,7,1],[5.5,8,7,1],
      [-9,-4.5,1,7],[-9,4.5,1,7],[9,-4.5,1,7],[9,4.5,1,7]] as const){
      const m=box(w,6,d,wallM,x,3,z); colliders.push(m);
      box(w===1?1.4:w,0.5,d===1?1.4:d,roofM,x,6.2,z).castShadow=false;
    }
    for(const sx of[-1,1])for(const sz of[-1,1]){
      const t=cyl(2,2.4,9,wallM,sx*9,4.5,sz*8,18); colliders.push(t);
      const cone=new THREE.Mesh(new THREE.ConeGeometry(2.9,3.4,18),roofM);
      cone.position.set(sx*9,10.7,sz*8); cone.castShadow=true; scene.add(cone);
      const orb=new THREE.Mesh(new THREE.SphereGeometry(.45,14,12),matTrimB);
      orb.position.set(sx*9,13,sz*8); scene.add(orb); bobbers.push({o:orb,y:13,phase:sx+sz,amp:.2});
    }
    // throne + Alice cage inside, tea party + mushrooms outside
    box(3,1,1.4,glow('#ffc440',.5),0,.5,-5.5); box(3,3.4,.6,glow('#ff2d95',.5),0,2.2,-6.2);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
      cyl(.07,.07,3,matTrimB,Math.cos(a)*1.6,1.5,3+Math.sin(a)*1.6,8)}
    const cageTop=new THREE.Mesh(new THREE.TorusGeometry(1.6,.12,8,28),matTrimB);
    cageTop.rotation.x=Math.PI/2;cageTop.position.set(0,3,3);scene.add(cageTop);
    for(const [x,z] of [[-22,18],[22,16],[-24,-18],[24,-20],[14,30]] as const)
      mushroom(x,0,z,2.2,'#b83a7a');
    for(const [x,z] of [[-18,-2],[18,2],[-14,26],[16,-28]] as const){
      cyl(1.7,1.7,.25,matStone,x,1,z,20); cyl(.25,.4,1,matStone,x,.5,z,12);
      const cup=cyl(.45,.3,.5,glow('#ffffff',.4),x+.6,1.4,z,14); cup.rotation.z=.4;
      const pot=new THREE.Mesh(new THREE.SphereGeometry(.55,16,12),glow('#22d3ee',.5));
      pot.position.set(x-.6,1.55,z);pot.scale.y=.85;scene.add(pot);
    }
    // checkerboard court ring
    for(let i=0;i<16;i++){const a=i/16*Math.PI*2;
      box(3.4,.12,3.4,std({color:i%2?'#f5e6ff':'#2a0a2e',roughness:.6}),
        Math.cos(a)*15,.06,Math.sin(a)*15).castShadow=false}
  }
  if(isWeave){
    for(const sx of[-1,1]){const t=cyl(1,1.6,12,matBlock,sx*7,6,-24,14);colliders.push(t);
      const spool=cyl(2.2,2.2,1.2,glow('#a855f7',.7),sx*7,13,-24,24);spool.rotation.z=Math.PI/2;
      spinners.push({o:spool,axis:'x',speed:.5})}
    box(15,.5,.5,matTrimA,0,11,-24);
    for(let i=0;i<9;i++){const x=-6+i*1.5;
      const thread=cyl(.035,.035,9,i%2?matCyan:matPink,x,6,-24,6);thread.castShadow=false}
    for(const [x,z] of [[-20,10],[20,8],[-18,-14],[18,-16]] as const){
      blob(2.6,glow('#7a3aff',.35),x,2.2,z,x+z,.8);
      const ringM=new THREE.Mesh(new THREE.TorusGeometry(3,.12,8,36),matCyan);
      ringM.position.set(x,4.6,z);ringM.rotation.x=Math.PI/2.3;scene.add(ringM);
      spinners.push({o:ringM,axis:'z',speed:.6})}
  }
  if(isMono){
    const door=box(10,18,1.2,matObsidian,0,9,-32);colliders.push(door);edges(door,'#ff2d5f',.9);
    box(7,14,.4,glow('#ff2d5f',.8),0,7,-31.3).castShadow=false;
    for(const sx of[-1,1]){const p=box(2,13,2,matBlock,sx*8,6.5,-30);colliders.push(p);
      const shard=new THREE.Mesh(new THREE.OctahedronGeometry(1),glow('#ff2d5f',1));
      shard.scale.y=2.4;shard.position.set(sx*8,15,-30);scene.add(shard);
      spinners.push({o:shard,axis:'y',speed:.7});bobbers.push({o:shard,y:15,phase:sx,amp:.3})}
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;
      blob(1.6,matObsidian,Math.cos(a)*24,.6,Math.sin(a)*24,i+3,.7)}
  }
  // visual pass: rounded organic caps on every cover block (all worlds)
  for(const [x,z,w,h,d] of world.blocks){
    const cap=blob(Math.max(w,d)*.52,world.id==='clock'?matBrassDark:isWonder?glow('#b83a7a',.25):matLeaf,x,h+.12,z,x-z,.28);
    cap.scale.x=w/Math.max(w,d);cap.scale.z=d/Math.max(w,d);cap.castShadow=false;
  }

  // ---- jump pads: base, beam, orbiting holo ring ----
  const padRings:THREE.Object3D[]=[];
  for(const [x,z] of world.pads){
    cyl(1.9,2.2,0.32,matDarkMetal,x,0.16,z,24);
    const disc=cyl(1.55,1.55,0.14,new THREE.MeshBasicMaterial({color:world.pad}),x,0.36,z,24);
    disc.castShadow=false;
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.55,7,20,1,true),
      new THREE.MeshBasicMaterial({color:world.pad,transparent:true,opacity:0.05,
        side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
    beam.position.set(x,3.8,z); scene.add(beam);
    const halo=new THREE.Mesh(new THREE.TorusGeometry(1.5,0.07,8,36),new THREE.MeshBasicMaterial({color:world.pad}));
    halo.position.set(x,1.5,z); halo.rotation.x=Math.PI/2; scene.add(halo);
    padRings.push(halo);
    bobbers.push({o:halo,y:1.5,phase:x+z,amp:0.35});
  }

  // ---- props scatter, themed (seeded; clear of lanes/pads/plaza) ----
  {
    const r=rng(isClock?1234:isVoid?777:31337);
    const clear=(x:number,z:number)=>{
      if(isClock){
        if(Math.abs(x)<12&&Math.abs(z)<12)return false;
        if(Math.abs(Math.abs(x)-18)<3.4||Math.abs(Math.abs(z)-18)<3.4)return false;
        if(Math.abs(x)<4&&Math.abs(z)>16)return false;
        if(Math.abs(z)<4&&Math.abs(x)>16)return false;
      }
      if(Math.hypot(x,z)>R-4)return false;
      if(isBurrow&&Math.hypot(x-24,z-26)<8)return false; // pond
      return world.pads.every(([px,pz])=>Math.hypot(x-px,z-pz)>4)
        &&world.blocks.every(([bx,bz,bw,,bd])=>Math.abs(x-bx)>bw/2+1.6||Math.abs(z-bz)>bd/2+1.6);
    };
    const mushroom=(x:number,z:number,scale:number)=>{
      cyl(0.16*scale,0.26*scale,1.1*scale,matStone,x,0.55*scale,z,9);
      const cap=new THREE.Mesh(new THREE.SphereGeometry(0.62*scale,14,9,0,Math.PI*2,0,Math.PI/2),
        glow(r()>0.4?'#2c8a5e':'#7a4a9e',0.55));
      cap.position.set(x,1.05*scale,z); cap.scale.y=0.7; cap.castShadow=true; scene.add(cap);
      const spot=new THREE.Mesh(new THREE.SphereGeometry(0.13*scale,8,6),matTrimA);
      spot.position.set(x+0.24*scale,1.32*scale,z); scene.add(spot);
    };
    let placed=0,guard=0;
    while(placed<52&&guard++<700){
      const a=r()*Math.PI*2,d=10+r()*32,x=Math.cos(a)*d,z=Math.sin(a)*d;
      if(!clear(x,z))continue;
      placed++;
      const kind=r();
      if(isBurrow){
        if(kind<0.34){mushroom(x,z,0.8+r()*1.7);
          if(r()>0.5)mushroom(x+0.9,z+0.5,0.5+r()*0.8);}
        else if(kind<0.58){ // fern cluster
          for(let i=0;i<6;i++){
            const frond=new THREE.Mesh(new THREE.ConeGeometry(0.16,1.25,5),matLeaf);
            const fa=i/6*Math.PI*2;
            frond.position.set(x+Math.cos(fa)*0.3,0.5,z+Math.sin(fa)*0.3);
            frond.rotation.set(Math.sin(fa)*0.65,0,-Math.cos(fa)*0.65);
            scene.add(frond);
          }
        }else if(kind<0.8){ // mossy boulders
          const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(0.55+r()*0.75),matStone);
          rock.position.set(x,0.4,z); rock.rotation.set(r()*3,r()*3,r()*3);
          rock.castShadow=rock.receiveShadow=true; scene.add(rock); colliders.push(rock);
        }else{ // stump + lantern
          cyl(0.55,0.7,0.85,matBark,x,0.42,z,12);
          const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.24,12,10),matTrimB);
          lamp.position.set(x,1.15,z); scene.add(lamp);
          bobbers.push({o:lamp,y:1.15,phase:x+z,amp:0.09});
        }
      }else if(isVoid){
        if(kind<0.36){ // crystal cluster
          for(let i=0;i<3;i++){
            const h=0.9+r()*1.9;
            const cry=new THREE.Mesh(new THREE.OctahedronGeometry(0.44),
              glow(i?CYAN:PINK,1.2));
            cry.scale.set(0.7,h,0.7);
            cry.position.set(x+(r()-0.5)*0.9,h*0.42,z+(r()-0.5)*0.9);
            cry.rotation.set((r()-0.5)*0.5,r()*3,(r()-0.5)*0.5);
            cry.castShadow=true; scene.add(cry);
          }
        }else if(kind<0.62){ // data cube stack (code faces)
          const sz=0.85+r()*0.8;
          const cube=box(sz,sz,sz,matBlock,x,sz/2,z); cube.rotation.y=r()*3;
          edges(cube,CYAN,0.65); colliders.push(cube);
          if(r()>0.55){const c2=box(sz*0.66,sz*0.66,sz*0.66,matObsidian,x+0.25,sz+sz*0.33,z);
            c2.rotation.y=r()*3; edges(c2,PINK,0.6);}
        }else if(kind<0.84){ // holo pylon
          cyl(0.09,0.16,2.7,matObsidian,x,1.35,z,8);
          const orb=new THREE.Mesh(new THREE.OctahedronGeometry(0.34),r()>0.5?matCyan:matPink);
          orb.position.set(x,3.05,z); scene.add(orb);
          spinners.push({o:orb,axis:'y',speed:1.3});
          bobbers.push({o:orb,y:3.05,phase:x,amp:0.16});
        }else{ // floating shard pair
          for(let i=0;i<2;i++){
            const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.3+r()*0.3),
              glow(VIOLET,1.1));
            shard.scale.y=2; shard.position.set(x+i*0.8,1.1+i*0.7,z);
            scene.add(shard); spinners.push({o:shard,axis:'y',speed:0.9});
            bobbers.push({o:shard,y:shard.position.y,phase:x+i,amp:0.2});
          }
        }
      }else{ // clock: crates, boiler barrels, crystals, lamps
        if(kind<0.34){
          const sz=0.9+r()*0.9;
          const c=box(sz,sz,sz,matBlock,x,sz/2,z); c.rotation.y=r()*3; edges(c,trimB,0.4);
          if(r()>0.5){const c2=box(sz*0.7,sz*0.7,sz*0.7,matDarkMetal,x+0.3,sz+sz*0.35,z);
            c2.rotation.y=r()*3}
          colliders.push(c);
        }else if(kind<0.58){
          cyl(0.55,0.55,1.5,matBrassDark,x,0.75,z,14);
          cyl(0.58,0.58,0.16,matBrass,x,1.15,z,14);
          cyl(0.58,0.58,0.16,matPink,x,0.4,z,14).castShadow=false;
        }else if(kind<0.8){
          for(let i=0;i<3;i++){
            const h=0.8+r()*1.7;
            const cry=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),
              glow(i?CYAN:PINK,1.15));
            cry.scale.set(0.7,h,0.7);
            cry.position.set(x+(r()-0.5)*0.9,h*0.42,z+(r()-0.5)*0.9);
            cry.rotation.set((r()-0.5)*0.5,r()*3,(r()-0.5)*0.5);
            cry.castShadow=true; scene.add(cry);
          }
        }else{
          cyl(0.09,0.14,3.1,matBrassDark,x,1.55,z,8);
          const orb=new THREE.Mesh(new THREE.SphereGeometry(0.3,14,14),
            r()>0.5?matCyan:matPink);
          orb.position.set(x,3.35,z); scene.add(orb);
          const cap=new THREE.Mesh(new THREE.ConeGeometry(0.55,0.5,8),matBrass);
          cap.position.set(x,3.85,z); scene.add(cap);
        }
      }
    }
    if(isClock)for(let i=0;i<7;i++){ // leaning spare gears against the wall
      const a=i/7*Math.PI*2+0.4;
      gear(Math.cos(a)*41.5,1.6,Math.sin(a)*41.5,1.5+r(),matBrassDark,
        0.12*(i%2?1:-1),0.22,-a+Math.PI/2);
    }
    if(isBurrow){ // instanced grass tufts across the floor
      const tuft=new THREE.ConeGeometry(0.13,0.55,5);
      const grass=new THREE.InstancedMesh(tuft,matLeaf,420);
      const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();
      const gr=rng(2024); let gi=0,gg=0;
      while(gi<420&&gg++<4000){
        const a=gr()*Math.PI*2,d=4+gr()*40,x=Math.cos(a)*d,z=Math.sin(a)*d;
        if(!clear(x,z))continue;
        e.set((gr()-0.5)*0.5,gr()*3,(gr()-0.5)*0.5); q.setFromEuler(e);
        const sc=0.45+gr()*0.75;
        m4.compose(new THREE.Vector3(x,0.28*sc,z),q,new THREE.Vector3(sc,sc,sc));
        grass.setMatrixAt(gi++,m4);
      }
      grass.count=gi; scene.add(grass);
    }
  }

  // ---- ambient particles: steam (clock) / rising code (void) / fireflies (burrow) ----
  const pCount=300,pPos=new Float32Array(pCount*3),pSeed=new Float32Array(pCount);
  {
    const r=rng(31);
    for(let i=0;i<pCount;i++){
      if(isClock){const a=r()*Math.PI*2,d=3.6+r()*2.2;
        pPos.set([Math.cos(a)*d,r()*9,Math.sin(a)*d],i*3);}
      else{const a=r()*Math.PI*2,d=r()*42;
        pPos.set([Math.cos(a)*d,0.4+r()*(isVoid?13:5),Math.sin(a)*d],i*3);}
      pSeed[i]=r();
    }
  }
  const pGeo=new THREE.BufferGeometry();
  pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));
  scene.add(new THREE.Points(pGeo,new THREE.PointsMaterial({
    color:isBurrow?'#c8ffb0':isVoid?'#67e8f9':'#9fd8ff',
    size:isBurrow?0.2:0.3,transparent:true,opacity:isBurrow?0.85:0.45,
    depthWrite:false,blending:THREE.AdditiveBlending})));

  // ---- campaign A→B route (opt-in): gates, ribbon, objective beacons ----
  const beacons:{ring:THREE.Mesh;beam:THREE.Mesh;label:string}[]=[];
  let activeObjective=0;
  const gate=(x:number,z:number,y:number,color:string,label:string)=>{
    const g=new THREE.Group(); g.position.set(x,y,z);
    const mat=glow(color,1.5);
    for(const sx of[-1,1]){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.34,5.6,10),
        isClock?matBrassDark:matObsidian);
      post.position.set(sx*3.1,2.8,0); post.castShadow=true; g.add(post);
      const tip=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),mat);
      tip.position.set(sx*3.1,6,0); g.add(tip);
      spinners.push({o:tip,axis:'y',speed:1.1});
    }
    const arch=new THREE.Mesh(new THREE.TorusGeometry(3.1,0.17,10,36,Math.PI),mat);
    arch.position.y=5.6; g.add(arch);
    const banner=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.9),
      std({map:bannerTex(color),side:THREE.DoubleSide,emissive:color,emissiveIntensity:0.5}));
    banner.position.y=4.1; g.add(banner);
    g.name=`campaign-gate:${label}`; scene.add(g);
    return g;
  };
  if(opts.campaignLevel){
    const level=opts.campaignLevel;
    gate(level.start.x,level.start.z,level.start.y,CYAN,'A');
    gate(level.finish.x,level.finish.z,level.finish.y,PINK,'B');
    // route ribbon on the ground along the authored path
    for(let i=0;i<level.route.length-1;i++){
      const a=level.route[i]!,b=level.route[i+1]!;
      const len=Math.hypot(b.x-a.x,b.z-a.z),ang=Math.atan2(b.z-a.z,b.x-a.x);
      const seg=new THREE.Mesh(new THREE.PlaneGeometry(len,0.85),
        new THREE.MeshBasicMaterial({color:CYAN,transparent:true,opacity:0.16,
          depthWrite:false,blending:THREE.AdditiveBlending}));
      seg.rotation.set(-Math.PI/2,0,-ang);
      seg.position.set((a.x+b.x)/2,Math.max(a.y,b.y)+0.06,(a.z+b.z)/2);
      scene.add(seg);
      for(let d=2;d<len;d+=4){ // chevron ticks pointing A→B
        const t=d/len;
        const chev=new THREE.Mesh(new THREE.ConeGeometry(0.34,0.8,4),
          new THREE.MeshBasicMaterial({color:CYAN,transparent:true,opacity:0.55,
            depthWrite:false,blending:THREE.AdditiveBlending}));
        chev.rotation.set(-Math.PI/2,0,-ang-Math.PI/2);
        chev.position.set(a.x+(b.x-a.x)*t,Math.max(a.y,b.y)+0.08,a.z+(b.z-a.z)*t);
        scene.add(chev);
      }
    }
    for(const [i,obj] of level.objectives.entries()){
      const w=obj.waypoint;
      const ring=new THREE.Mesh(new THREE.TorusGeometry(w.radius*0.55,0.12,10,44),
        glow(i===0?PINK:'#5a4a7a',1.4));
      ring.rotation.x=Math.PI/2; ring.position.set(w.x,w.y+0.25,w.z);
      ring.name=`objective-beacon:${obj.id}`; scene.add(ring);
      const beam=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.9,15,16,1,true),
        new THREE.MeshBasicMaterial({color:PINK,transparent:true,opacity:i===0?0.14:0.03,
          side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
      beam.position.set(w.x,w.y+7.5,w.z); scene.add(beam);
      beacons.push({ring,beam,label:obj.label});
    }
  }
  const setObjective=(index:number)=>{
    activeObjective=index;
    beacons.forEach((b,i)=>{
      const active=i===index,done=i<index;
      const m=b.ring.material as THREE.MeshStandardMaterial;
      m.color.set(active?PINK:done?'#78ffaa':'#5a4a7a');
      m.emissive.set(active?PINK:done?'#78ffaa':'#5a4a7a');
      m.emissiveIntensity=active?1.8:0.7;
      (b.beam.material as THREE.MeshBasicMaterial).opacity=active?0.16:0.03;
      (b.beam.material as THREE.MeshBasicMaterial).color.set(done?'#78ffaa':PINK);
    });
  };

  const dummySpawns=isClock?[
    {x:0,z:-18,y:4.8,patrol:9},{x:-18,z:6,y:4.8,patrol:7},
    {x:18,z:-18,y:6.2,patrol:2.4},{x:-12,z:-12,y:0,patrol:6},
    {x:13,z:8,y:0,patrol:6},{x:0,z:12,y:0,patrol:8},
  ]:isVoid?[
    {x:0,z:-18,y:0,patrol:8},{x:-16,z:-4,y:0,patrol:6},
    {x:16,z:2,y:0,patrol:6},{x:-8,z:16,y:0,patrol:7},
    {x:10,z:20,y:0,patrol:6},{x:0,z:-34,y:0,patrol:5},
  ]:[
    {x:0,z:-18,y:0,patrol:8},{x:-15,z:2,y:0,patrol:6},
    {x:15,z:-8,y:0,patrol:6},{x:-10,z:18,y:0,patrol:7},
    {x:12,z:14,y:0,patrol:5},{x:0,z:28,y:0,patrol:7},
  ];

  let elapsed=0;
  const update=(dt:number,t:number)=>{
    elapsed+=dt;
    for(const s of spinners)s.o.rotation[s.axis]+=s.speed*dt;
    for(const p of pulsers)p.m.emissiveIntensity=p.base+Math.sin(t*2.4+p.phase)*0.45;
    for(const b of bobbers)b.o.position.y=b.y+Math.sin(t*1.6+b.phase)*b.amp;
    for(const halo of padRings)halo.rotation.z+=dt*1.8;
    for(const f of flowTex)f.tex.offset.y=(f.tex.offset.y+dt*f.speed)%1; // rivers/falls flow
    beacons.forEach((b,i)=>{
      b.ring.rotation.z+=dt*(i===activeObjective?1.4:0.35);
      const sc=i===activeObjective?1+Math.sin(t*3.2)*0.07:1;
      b.ring.scale.set(sc,sc,1);
    });
    // clock: minute hand = one rev per 120 BPM beat-bar (2s), hour hand slow
    for(let i=0;i<clockHands.length;i+=2){
      clockHands[i]!.rotation.z=-t*0.05;
      clockHands[i+1]!.rotation.z=-(t%2)/2*Math.PI*2;
    }
    const arr=pGeo.attributes.position!.array as Float32Array;
    for(let i=0;i<pCount;i++){
      const seed=pSeed[i]!;
      if(isBurrow){ // fireflies wander
        arr[i*3]=arr[i*3]!+Math.sin(elapsed*0.7+seed*20)*dt*0.7;
        arr[i*3+1]=arr[i*3+1]!+Math.cos(elapsed*0.9+seed*14)*dt*0.35;
        arr[i*3+2]=arr[i*3+2]!+Math.cos(elapsed*0.6+seed*17)*dt*0.7;
        if(arr[i*3+1]!<0.3)arr[i*3+1]=0.3;
        if(arr[i*3+1]!>5.5)arr[i*3+1]=5.5;
      }else{ // steam / code rises and recycles
        arr[i*3+1]=arr[i*3+1]!+dt*(0.7+seed*1.1);
        arr[i*3]=arr[i*3]!+Math.sin(elapsed*0.8+seed*9)*dt*0.25;
        const top=isClock?10:14;
        if(arr[i*3+1]!>top)arr[i*3+1]=0.3;
      }
    }
    pGeo.attributes.position!.needsUpdate=true;
  };
  return{scene,theme:world.theme,colliders,dummySpawns,
    route:opts.campaignLevel?{levelId:opts.campaignLevel.id,beaconCount:beacons.length}:undefined,
    setObjective,update};
}
