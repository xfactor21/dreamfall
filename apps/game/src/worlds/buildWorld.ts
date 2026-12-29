import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {platformsFor,type CampaignLevel,type Platform,type World} from '@dreamfall/content';
import type {SolidBox,DestructibleState,DestructibleKind,PickupState,
  TerrainTheme} from './physics';
import type {MovingPlatformDef,Volume,WaypointGraph} from './monument';
import {arenaContract,bouncePadVolume,VOID_LAKE} from './monument';
import {solid,makeDestructible,makePickup,chainReaction,
  damageDestructible as damageState} from './physics';
import {applyEnvironment,softParticles,createWater,platePbr,barkPbr,
  codePbr,roundedBoxGeo,cylinderGeo,glowMaterial,
  createMovingPlatforms,lightShaft,batchStaticMeshes,dedupeMaterials,
  makeDistanceCuller,instancedScatter,scatterPoints,interactableProp,
  makeBlastFx,makePickupRig,placeScultaProps,
  type WaterRig,type BatchReport,type PropPalette} from './fx';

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
  bounds?:{x:number;minX?:number;maxX?:number;zMin:number;zMax:number};
  destructibles?:DestructibleState[];
  /** Shoot an interactable. On 'fallen', `chained` lists props the
   *  blast/switch also brought down (visuals+solids already handled
   *  here) — Game should AoE enemies (and the player, via
   *  playerDamageAt) for the source AND each chained entry. */
  damageDestructible?:(id:string,amount:number)=>
    {result:'hit'|'fallen'|'already-down';x:number;z:number;
     kind:DestructibleKind;
     chained:{id:string;kind:DestructibleKind;x:number;z:number;
       fallRadius:number;fallDamage:number}[]}|null;
  /** Pass 5 pickups: Game calls collectPickups(player.pos,matchSec)
   *  per frame and applies health/ammo/coin/matter amounts. */
  pickups?:PickupState[];
  collectPickups?:(pos:{x:number;y:number;z:number},tSec:number)=>
    PickupState[];
  /** Bounce pads (also present as lift volumes in `volumes`). */
  bouncePads?:{x:number;y:number;z:number;liftVel:number}[];
  /** Pass 4 dressing audit counts (instanced instances + Sculta ids). */
  dressing?:{scatter:number;skyline:number;sculta:string[]};
  /** 0.9 monument framework: kinematic platforms (carry in Game),
   *  hazard/water/lift volumes, BR bot waypoint graph. */
  movingPlatforms?:MovingPlatformDef[];
  volumes?:Volume[];
  waypoints?:WaypointGraph;
  /** Campaign monument phase changed (gate thirds / falls parting). */
  setMonumentPhase?:(phaseIndex:number)=>void;
  /** Shootable monument objective hit (bell clang visual/audio cue). */
  objectiveHit?:(id:string,onBeat:boolean,key?:string)=>void;
  /** Boss phase changed (2 at 66%, 3 at 33%): flare monument hazards. */
  setBossPhase?:(phase:number)=>void;
  /** Splash/shot ripple on the water shader. */
  waterRipple?:(x:number,z:number,t:number)=>void;
  /** Ch.4 tea-party mad turn (0.24.3): play cups_rattle/table_shake/
   *  chair_tip on the table GLB. Game fires it with the wave-2
   *  cutscene; no-op on other levels / before the GLB loads (queued). */
  teaPartyMad?:()=>void;
  /** 0.24.25 natural boundary (Ch.4 Tree Path only): soft steering
   *  inside the edge band + ground-glow feedback. Game applies the
   *  acceleration each fixed step and drives setGlow with the
   *  intensity; the hard stop is the visible front-row colliders
   *  in `solids`, and `bounds` is only the escape failsafe. */
  boundary?:{
    pushbackAt:(x:number,z:number)=>
      {ax:number;az:number;intensity:number};
    setGlow:(intensity:number)=>void;
    /** Audit/perf counts (props per row, front colliders). */
    stats:{props:number;front:number;mid:number;back:number;
      colliders:number;interiorTrees:number};
  };
  /** 0.10 static-batching report (draw calls before/after merge). */
  batchReport?:BatchReport;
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
  const isClock=world.id==='clock',isVoid=world.id==='void',isBurrow=world.id==='burrow';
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
  const matDarkMetal=std({map:isBurrow||isWonder?barkTex()
    :isVoid||isMono?codeTex('#0a0620',['#3b2a7a','#22d3ee','#ff2d95'],2)
    :plateTex('#241640','#120826',2),
    roughness:isBurrow||isWonder?0.92:0.62,
    metalness:isBurrow||isWonder?0.02:0.55});
  const matBlock=std({map:isBurrow?mossTex(world.block,1)
    :isWonder?plateTex('#6e3a6e','rgba(255,179,217,0.35)',1)
    :isWeave?plateTex('#3d2a5e','rgba(255,45,149,0.4)',1)
    :isVoid||isMono?codeTex('#120830',['#22d3ee','#ff78dc','#a855f7'],1)
    :plateTex('#4a3470','rgba(0,0,0,0.45)',1),
    roughness:isBurrow?0.9:0.5,metalness:isBurrow?0.02:0.45,
    emissive:isVoid||isMono?'#1c0a3d':isWeave?'#2a0a2e':'#000000',
    emissiveIntensity:isVoid||isMono?0.7:isWeave?0.45:0});
  const matBrass=std({color:BRASS,...platePbr(1),roughness:0.3,
    metalness:0.94,envMapIntensity:1.25});
  const matBrassDark=std({color:'#7a5a24',roughness:0.42,metalness:0.88,
    envMapIntensity:1.05});
  const matDeck=std({map:plateTex('#2c1c52','#160b33',3),...platePbr(3),
    roughness:0.5,metalness:0.65,envMapIntensity:0.95});
  const glow=(color:string,i=1.4)=>glowMaterial(color,i);
  const contract=arenaContract(world.id);
  const arenaAnims:((dt:number,t:number)=>void)[]=[];
  const extraSolids:SolidBox[]=[]; // monument cover/statues/hedges (0.9)
  let bossPhaseVisual=1;
  let arenaWater:WaterRig|null=null;
  const matPink=glow(PINK),matCyan=glow(CYAN),matViolet=glow(VIOLET,1.1),
        matTrimA=glow(trimA),matTrimB=glow(trimB);
  const matBark=std({map:barkTex(),roughness:0.95,metalness:0});
  const matMoss=std({map:mossTex('#173d26',2),roughness:0.95,metalness:0});
  const matStone=std({map:mossTex('#3d4a42',1),roughness:0.9,metalness:0.05});
  const matObsidian=std({color:'#150a33',...codePbr(2),roughness:0.2,
    metalness:0.78,envMapIntensity:1.2});
  const matLeaf=std({color:'#175c36',roughness:0.9,metalness:0,
    emissive:'#0b3520',emissiveIntensity:0.35});
  const box=(w:number,h:number,d:number,m:THREE.Material,x=0,y=0,z=0)=>{
    const mesh=new THREE.Mesh(roundedBoxGeo(w,h,d),m);
    mesh.position.set(x,y,z); mesh.castShadow=h>=0.45&&w>=0.45&&d>=0.45;
    mesh.receiveShadow=true; scene.add(mesh); return mesh;
  };
  const cyl=(rt:number,rb:number,h:number,m:THREE.Material,x=0,y=0,z=0,seg=24)=>{
    const mesh=new THREE.Mesh(cylinderGeo(rt,rb,h,seg),m);
    mesh.position.set(x,y,z);
    mesh.castShadow=h>=0.8&&Math.max(rt,rb)>=0.2;
    mesh.receiveShadow=true; scene.add(mesh); return mesh;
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
  // 0.9 IBL from the world sky (brass/obsidian/marble reflections)
  applyEnvironment(scene,world.sky[0]!,world.sky[1]!,world.sky[2]!,
    trimA,0.85);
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
  // 0.9 basins (code lake / pond / tea moat) are real depressions: the
  // ground disc gets a hole so the basin floor + water read from above.
  const basinHole=isVoid?{x:VOID_LAKE.x,z:VOID_LAKE.z,r:VOID_LAKE.radius}
    :world.id==='burrow'?{x:24,z:26,r:6.4}
    :isWonder?{x:0,z:0,r:13}:null;
  const groundGeo=(()=>{
    if(!basinHole)return new THREE.CircleGeometry(world.arenaRadius,64);
    const shape=new THREE.Shape();
    shape.absarc(0,0,world.arenaRadius,0,Math.PI*2,false);
    const hole=new THREE.Path();
    // shape XY maps to world XZ after rotateX(-PI/2): y_shape = -z_world
    hole.absarc(basinHole.x,-basinHole.z,basinHole.r,0,Math.PI*2,true);
    shape.holes.push(hole);
    return new THREE.ShapeGeometry(shape,48);
  })();
  const groundMat=std({map:isWonder?plateTex('#4d1c5e','rgba(255,209,232,0.35)',18):isBurrow?mossTex(world.ground[0]!,16)
      :isVoid?codeTex('#0d0524',['#24104d','#22d3ee','#ff2d95'],18)
      :plateTex('#38245c','rgba(0,0,0,0.5)',22),
      ...(isVoid?codePbr(18):isBurrow?barkPbr(16):platePbr(18)),
      roughness:isBurrow?0.95:0.5,metalness:isBurrow?0:0.55,
      envMapIntensity:isBurrow?0.35:0.8,
      emissive:isVoid?'#140838':'#000000',emissiveIntensity:isVoid?0.55:0});
  if(basinHole&&groundMat.map)groundMat.map.repeat.set(0.42,0.42);
  const ground=new THREE.Mesh(groundGeo,groundMat);
  ground.rotation.x=-Math.PI/2; ground.receiveShadow=true;
  scene.add(ground); colliders.push(ground);
  if(basinHole){ // basin walls + floor so the depression has depth
    const floorY=isVoid?VOID_LAKE.floorY:isWonder?-0.55:-0.6;
    const wall=new THREE.Mesh(
      new THREE.CylinderGeometry(basinHole.r,basinHole.r*0.92,
        Math.abs(floorY)+0.35,40,1,true),
      std({color:isVoid?'#120826':isWonder?'#3a1030':'#12301e',
        roughness:0.6,metalness:0.3,side:THREE.BackSide,
        envMapIntensity:0.7}));
    wall.position.set(basinHole.x,floorY/2+0.1,basinHole.z);
    scene.add(wall);
    const floor=new THREE.Mesh(new THREE.CircleGeometry(basinHole.r,40),
      std({color:isVoid?'#0d0524':isWonder?'#2a0a2e':'#0f2c1c',
        roughness:0.4,metalness:0.35,envMapIntensity:0.8}));
    floor.rotation.x=-Math.PI/2;
    floor.position.set(basinHole.x,floorY,basinHole.z);
    floor.receiveShadow=true;scene.add(floor);
    if(isWonder){ // castle hall floor stays dry inside the moat ring
      const hall=box(18,0.24,16,std({map:plateTex('#5e2a4d',
        'rgba(255,209,232,0.4)',6),roughness:0.45,metalness:0.3,
        envMapIntensity:0.8}),0,-0.1,0);
      hall.receiveShadow=true;
    }
  }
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
  }else if(isWonder){ // rose hedge + card towers + checker skyline
    const r=rng(41);
    for(let i=0;i<28;i++){
      const a=i/28*Math.PI*2,rr=R-0.4;
      const hedge=blob(3.2,matLeaf,Math.cos(a)*rr,0.7,Math.sin(a)*rr,i+11,0.68);
      hedge.scale.x=1.3;hedge.castShadow=false;
      if(i%2===0)for(let j=0;j<4;j++){
        const rose=new THREE.Mesh(new THREE.SphereGeometry(0.3,10,8),matPink);
        rose.position.set(Math.cos(a)*(rr-1.8)+(r()-0.5)*2,1.5+r(),
          Math.sin(a)*(rr-1.8)+(r()-0.5)*2);scene.add(rose);
      }
      if(i%4===0){
        const card=box(3.2,5.6,0.35,std({color:i%8?'#f5e6ff':'#2a0a2e',
          roughness:0.65,envMapIntensity:0.6}),
          Math.cos(a)*(rr-1.4),2.8,Math.sin(a)*(rr-1.4));
        card.rotation.y=-a+Math.PI/2;card.castShadow=false;
      }
    }
    for(let i=0;i<16;i++){
      const a=r()*Math.PI*2,d=72+r()*42,h=13+r()*20;
      const tower=cyl(2.4,3.2,h,std({color:'#5e2a5e',roughness:0.85}),
        Math.cos(a)*d,h/2-1,Math.sin(a)*d,14);
      tower.castShadow=false;
      const cone=new THREE.Mesh(new THREE.ConeGeometry(3.8,5,14),glow(PINK,0.35));
      cone.position.set(Math.cos(a)*d,h+1.4,Math.sin(a)*d);scene.add(cone);
    }
  }else if(isWeave){ // thread curtain ring + spool skyline + echo halos
    const r=rng(53);
    for(let i=0;i<32;i++){
      const a=i/32*Math.PI*2,rr=R-0.4;
      const spool=cyl(0.7,0.9,5.6,matBlock,Math.cos(a)*rr,2.8,Math.sin(a)*rr,12);
      spool.castShadow=false;
      for(const fy of[0.4,5.2]){
        const flange=cyl(1.25,1.25,0.35,matDarkMetal,
          Math.cos(a)*rr,fy,Math.sin(a)*rr,16);flange.castShadow=false;
      }
      if(i%2===0){
        const thread=cyl(0.045,0.045,6.4,i%4?matPink:matCyan,
          Math.cos(a)*(rr-1.5),3.2,Math.sin(a)*(rr-1.5),6);
        thread.castShadow=false;
      }
      if(i%4===0){
        const halo=new THREE.Mesh(new THREE.TorusGeometry(1.7,0.09,8,32),
          i%8?matCyan:matPink);
        halo.position.set(Math.cos(a)*(rr-2.6),5.4,Math.sin(a)*(rr-2.6));
        halo.rotation.y=-a+Math.PI/2;scene.add(halo);
        spinners.push({o:halo,axis:'z',speed:0.55});
      }
    }
    for(let i=0;i<14;i++){
      const a=r()*Math.PI*2,d=72+r()*44,h=15+r()*24;
      const tower=cyl(2,3,h,matBlock,Math.cos(a)*d,h/2-1,Math.sin(a)*d,14);
      tower.castShadow=false;
      const orb=new THREE.Mesh(new THREE.SphereGeometry(1.1,14,12),
        i%2?matCyan:matPink);
      orb.position.set(Math.cos(a)*d,h+1.2,Math.sin(a)*d);scene.add(orb);
      bobbers.push({o:orb,y:h+1.2,phase:i,amp:0.35});
    }
  }else if(isMono){ // obsidian shard ring + ember pylons + broken arcs
    const r=rng(67);
    for(let i=0;i<34;i++){
      const a=i/34*Math.PI*2,rr=R-0.3,h=5+((i*29)%6);
      const shard=new THREE.Mesh(new THREE.ConeGeometry(1.7,h,5),matObsidian);
      shard.position.set(Math.cos(a)*rr,h/2-0.4,Math.sin(a)*rr);
      shard.rotation.y=-a;shard.castShadow=false;scene.add(shard);
      const seam=box(0.14,h*0.72,0.14,glow('#ff2d5f',1.2),
        Math.cos(a)*(rr-1.15),h*0.4,Math.sin(a)*(rr-1.15));
      seam.castShadow=false;
      if(i%5===0){
        const ember=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),
          glow('#ff7a2d',1.5));
        ember.scale.y=1.8;ember.position.set(Math.cos(a)*(rr-2.4),4.8,
          Math.sin(a)*(rr-2.4));scene.add(ember);
        spinners.push({o:ember,axis:'y',speed:0.9});
        bobbers.push({o:ember,y:4.8,phase:i,amp:0.3});
      }
    }
    for(let i=0;i<12;i++){
      const a=r()*Math.PI*2,d=76+r()*42,h=18+r()*26;
      const pylon=box(3.6,h,3.6,matObsidian,Math.cos(a)*d,h/2-1,Math.sin(a)*d);
      pylon.castShadow=pylon.receiveShadow=false;pylon.rotation.y=-a;
      const tip=new THREE.Mesh(new THREE.OctahedronGeometry(1),glow('#ff2d5f',1));
      tip.scale.y=2.2;tip.position.set(Math.cos(a)*d,h+1.4,Math.sin(a)*d);
      scene.add(tip);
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
    }else if(isWonder){ // card slab + rose cap + suit pip
      box(w+0.1,0.16,d+0.1,matPink,x,h+0.08,z).castShadow=false;
      box(w*0.72,h*0.72,0.06,std({color:'#f5e6ff',roughness:0.65}),
        x,h*0.5,z+d/2+0.04).castShadow=false;
      const pip=new THREE.Mesh(new THREE.OctahedronGeometry(0.34),matPink);
      pip.scale.y=1.35;pip.position.set(x,h+0.55,z);scene.add(pip);
      spinners.push({o:pip,axis:'y',speed:0.8});
    }else if(isWeave){ // spool cap + wound thread rings
      box(w+0.1,0.14,d+0.1,matCyan,x,h+0.07,z).castShadow=false;
      for(let i=0;i<3;i++){
        const wrap=new THREE.Mesh(new THREE.TorusGeometry(Math.max(w,d)*0.42,0.07,8,28),
          i%2?matPink:matCyan);
        wrap.rotation.x=Math.PI/2;wrap.position.set(x,h*0.3+i*h*0.22,z);
        scene.add(wrap);
      }
      const orb=new THREE.Mesh(new THREE.SphereGeometry(0.3,12,10),matTrimB);
      orb.position.set(x,h+0.5,z);scene.add(orb);
      bobbers.push({o:orb,y:h+0.5,phase:x,amp:0.14});
    }else if(isMono){ // obsidian slab + seam + levitating shard
      box(w+0.1,0.14,d+0.1,glow('#ff2d5f',1.1),x,h+0.07,z).castShadow=false;
      box(0.14,h*0.78,0.06,glow('#ff2d5f',1.5),x,h*0.5,z+d/2+0.04).castShadow=false;
      if(h>=3.4){
        const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),
          glow('#ff2d5f',1.3));
        shard.scale.y=2;shard.position.set(x,h+1,z);scene.add(shard);
        spinners.push({o:shard,axis:'y',speed:1});
        bobbers.push({o:shard,y:h+1,phase:x,amp:0.2});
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
    // 0.9 centre code lake: hazard-or-hide (submerge covert, integrity
    // drain stops camping) with the living-code water shader
    arenaWater=createWater({deep:'#03101f',shallow:'#0a3a5e',glyph:CYAN,
      glyphDensity:2.4,flow:0.5,opacity:0.9,round:true,
      sizeX:VOID_LAKE.radius*2,sizeZ:VOID_LAKE.radius*2,
      centerX:VOID_LAKE.x,centerZ:VOID_LAKE.z});
    const lake=new THREE.Mesh(
      new THREE.CircleGeometry(VOID_LAKE.radius,44),arenaWater.material);
    lake.rotation.x=-Math.PI/2;
    lake.position.set(VOID_LAKE.x,VOID_LAKE.surfaceY,VOID_LAKE.z);
    scene.add(lake);
    const shore=new THREE.Mesh(new THREE.TorusGeometry(VOID_LAKE.radius,0.22,8,56),
      matObsidian);
    shore.rotation.x=Math.PI/2;shore.scale.z=0.4;
    shore.position.set(VOID_LAKE.x,0.08,VOID_LAKE.z);scene.add(shore);
    const shoreGlow=new THREE.Mesh(
      new THREE.TorusGeometry(VOID_LAKE.radius+0.35,0.07,8,56),matCyan);
    shoreGlow.rotation.x=Math.PI/2;
    shoreGlow.position.set(VOID_LAKE.x,0.1,VOID_LAKE.z);scene.add(shoreGlow);
    // Matrix waterfall = the arena's north side wall: cliff + layered
    // falling-glyph curtains behind the floating-platform climb
    const cliff=box(34,17,2,matObsidian,0,8.5,-39.6);colliders.push(cliff);
    for(const [z,op,sp] of [[-38.4,0.55,0.9],[-37.9,0.34,1.25]] as const){
      const tex=codeTex('#05020f',['#22d3ee','#ff78dc','#a855f7'],3);
      flowTex.push({tex,speed:sp});
      const curtain=new THREE.Mesh(new THREE.PlaneGeometry(30,16),
        new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:op,
          side:THREE.DoubleSide,depthWrite:false,
          blending:THREE.AdditiveBlending}));
      curtain.position.set(0,8,z); scene.add(curtain);
    }
    const mist=softParticles({color:'#67e8f9',count:180,
      area:{x:14,zMin:-38,zMax:-24,height:4,yBase:0.3},size:0.3,
      seed:63,drift:1,rise:0.5,opacity:0.5});
    scene.add(mist.points);
    arenaAnims.push((_dt,t)=>mist.update(t));
  }
  if(isBurrow){
    // dream pond (south-east), lily pads + glow reeds; flat visual, walkable edge
    arenaWater=createWater({deep:'#062a1e',shallow:'#0d5e4a',
      glyph:'#78ffaa',glyphDensity:0.3,flow:0.18,opacity:0.88,round:true,
      sizeX:12.8,sizeZ:12.8,centerX:24,centerZ:26});
    const pond=new THREE.Mesh(new THREE.CircleGeometry(6.4,36),
      arenaWater.material);
    pond.rotation.x=-Math.PI/2; pond.position.set(24,0.18,26); scene.add(pond);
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
    if(p.kind==='towerBase'||p.kind==='wall')return; // monument walls below
    if(p.kind==='deck'){
      if(p.top<0)return; // basin floor rendered with the ground hole
      const deck=box(p.w,h,p.d,isVoid||isMono?matObsidian:isBurrow?matStone:isWonder?std({color:'#6e3a6e',roughness:0.72,envMapIntensity:0.65}):isWeave?std({color:'#4a2c5e',roughness:0.68,envMapIntensity:0.7}):matDeck,
        p.x,p.bottom+h/2,p.z);
      colliders.push(deck);edges(deck,trimB,0.45);
      box(p.w+0.15,0.1,p.d+0.15,matTrimB,p.x,p.top+0.02,p.z).castShadow=false;
      if(p.bottom>1.2)for(const sx of[-1,1])for(const sz of[-1,1])
        cyl(0.32,0.5,p.bottom,matDarkMetal,
          p.x+sx*(p.w/2-0.7),p.bottom/2,p.z+sz*(p.d/2-0.7),10);
      return;
    }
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
    // 0.9 ENTERABLE Gearheart tower: door-gap walls into the gear hall,
    // gear lift (contract moving platform) to bridge walkways + the
    // exposed bell-chamber deck, clock housing + spire above.
    for(const sx of[-1,1])for(const sz of[-1,1]){
      const pillar=box(1.5,13.5,1.5,matDarkMetal,sx*5,6.75,sz*5);
      edges(pillar,BRASS,0.5);colliders.push(pillar);
      cyl(0.3,0.3,9,matBrassDark,sx*5.9,4.5,sz*5.9,10);
    }
    // wall segments matching content 'wall' platforms (3.2m door gaps)
    for(const sg of[-1,1]){
      for(const [x,z,w,d] of [[sg*3.3,5,3.4,1],[sg*3.3,-5,3.4,1],
          [5,sg*3.3,1,3.4],[-5,sg*3.3,1,3.4]] as const){
        const wall=box(w,5.2,d,matBlock,x,2.6,z);
        edges(wall,CYAN,0.3);colliders.push(wall);
        box(w===1?1.2:w,0.28,d===1?1.2:d,matBrass,x,5.35,z)
          .castShadow=false;
      }
    }
    // door lintels + glowing door frames (4 entries read at a glance)
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      const lintel=box(4.4,1.1,1.1,matDarkMetal,
        Math.sin(a)*5,5.75,Math.cos(a)*5);
      lintel.rotation.y=a;colliders.push(lintel);
      const frame=box(3.4,0.22,0.24,matPink,
        Math.sin(a)*5.55,5.1,Math.cos(a)*5.55);
      frame.rotation.y=a;frame.castShadow=false;
    }
    // gear hall: great gears turning on the interior walls (moving cover)
    for(const sx of[-4.3,4.3]){
      const g=gear(sx,3.1,0,1.9,matBrass,sx<0?0.5:-0.5,0,Math.PI/2);
      g.castShadow=true;
    }
    gear(0,3.4,4.4,1.35,matBrassDark,-0.45);
    gear(0,3.4,-4.4,1.35,matBrassDark,0.45);
    // bell-chamber housing ring above the deck + clock faces + spire
    for(const sg of[-1,1]){
      const hw1=box(10,3.6,1,matDarkMetal,0,11.2,sg*5);
      const hw2=box(1,3.6,10,matDarkMetal,sg*5,11.2,0);
      edges(hw1,PINK,0.4);edges(hw2,PINK,0.4);
      colliders.push(hw1,hw2);
    }
    const spire=new THREE.Mesh(new THREE.ConeGeometry(6.4,5.2,4),
      std({map:plateTex('#3a1c6e','#1d0f3d',2),...platePbr(2),
        roughness:0.5,metalness:0.55,envMapIntensity:0.9}));
    spire.position.y=15.6; spire.rotation.y=Math.PI/4;
    spire.castShadow=true; scene.add(spire);
    const finial=new THREE.Mesh(new THREE.OctahedronGeometry(0.8),matPink);
    finial.position.y=18.9; scene.add(finial);
    spinners.push({o:finial,axis:'y',speed:0.8});
    bobbers.push({o:finial,y:18.9,phase:0,amp:0.22});
    // the bell itself, exposed on the chamber deck (audio tell in BR:
    // Game clangs it when a shot lands near the high ground)
    const bell=new THREE.Mesh(new THREE.LatheGeometry(
      [[0.2,0],[0.72,-0.4],[1.0,-1.05],[1.16,-1.7],[1.3,-1.95],[1.2,-2.08]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),26),
      std({color:'#ffc440',roughness:0.28,metalness:0.95,
        emissive:'#ffc440',emissiveIntensity:0.25,envMapIntensity:1.4}));
    bell.position.set(2.8,11.6,2.8);bell.castShadow=true;
    bell.userData.monumentObjective='bell';
    scene.add(bell);colliders.push(bell);
    box(3.4,0.4,0.6,matDarkMetal,2.8,11.8,2.8).castShadow=false;
    const face=clockTex();
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      const dial=new THREE.Mesh(new THREE.CircleGeometry(1.85,36),
        std({map:face,emissive:'#ffffff',emissiveMap:face,
          emissiveIntensity:0.55}));
      dial.position.set(Math.sin(a)*5.53,11.2,Math.cos(a)*5.53);
      dial.rotation.y=a; scene.add(dial);
      const rim=new THREE.Mesh(new THREE.TorusGeometry(1.9,0.12,10,40),
        matBrass);
      rim.position.copy(dial.position); rim.rotation.y=a; scene.add(rim);
      const handG=new THREE.Group();
      handG.position.set(Math.sin(a)*5.62,11.2,Math.cos(a)*5.62);
      handG.rotation.y=a;
      const hour=box(0.14,1.0,0.05,matPink,0,0,0); hour.position.set(0,0.4,0);
      const minute=box(0.1,1.55,0.05,matCyan,0,0,0);
      minute.position.set(0,0.66,0.02);
      const hourPivot=new THREE.Group(),minPivot=new THREE.Group();
      hourPivot.add(hour); minPivot.add(minute);
      scene.remove(hour); scene.remove(minute);
      handG.add(hourPivot,minPivot); scene.add(handG);
      clockHands.push(hourPivot,minPivot);
    }
    // pendulum sweeping the south plaza (timed knockback hazard volume)
    const pendPivot=new THREE.Group();pendPivot.userData.noBatch=true;
    pendPivot.position.set(0,10.5,12.5);scene.add(pendPivot);
    const rod=cyl(0.09,0.09,8.6,matBrassDark,0,0,0,8);
    rod.position.set(0,-4.3,0);scene.remove(rod);pendPivot.add(rod);
    const bob=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,0.55,26),
      matBrass);
    bob.rotation.x=Math.PI/2;bob.position.y=-8.6;bob.castShadow=true;
    pendPivot.add(bob);
    const bobGlow=new THREE.Mesh(new THREE.TorusGeometry(1.5,0.12,8,30),
      matPink);
    bobGlow.position.y=-8.6;pendPivot.add(bobGlow);
    arenaAnims.push((_dt,t)=>{
      pendPivot.rotation.z=Math.sin(t*Math.PI/2)*0.62;
    });
    const shaft=lightShaft('#ffc440',2.2,4,10,0.1);
    shaft.position.set(0,8,0);scene.add(shaft);
    // glowing windows on the housing (instanced)
    const winGeo=new THREE.PlaneGeometry(0.42,0.72);
    const wins=new THREE.InstancedMesh(winGeo,glow('#ffc440',1.6),32);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();
    let wi=0;
    for(let i=0;i<4;i++)for(let j=0;j<8;j++){
      const a=i*Math.PI/2,y=10.1+(j%2)*2.1,off=-3.6+Math.floor(j/2)*2.4;
      e.set(0,a,0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(
        Math.sin(a)*5.53+Math.cos(a)*off,y,
        Math.cos(a)*5.53-Math.sin(a)*off),q,new THREE.Vector3(1,1,1));
      wins.setMatrixAt(wi++,m4);
    }
    scene.add(wins);
  }else if(isVoid){ // Codefall Spire: obsidian monolith, orbiting data rings
    const spire=box(3.4,15,3.4,matObsidian,0,17.5,-43); edges(spire,trimA,0.75); colliders.push(spire);
    const tex=codeTex('#05020f',['#22d3ee','#ff78dc'],2);
    flowTex.push({tex,speed:0.7});
    const face=new THREE.Mesh(new THREE.PlaneGeometry(3,11.5),
      new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0.85,
        depthWrite:false,blending:THREE.AdditiveBlending}));
    face.position.set(0,17.5,-41.25); scene.add(face);
    for(let i=0;i<3;i++){
      const ringM=new THREE.Mesh(new THREE.TorusGeometry(3.4-i*0.55,0.09,8,44),
        i%2?matPink:matCyan);
      ringM.position.set(0,21.5+i*1.7,-43); ringM.rotation.x=Math.PI/2.4;
      scene.add(ringM); spinners.push({o:ringM,axis:'z',speed:0.4+i*0.22});
    }
    const orb=new THREE.Mesh(new THREE.OctahedronGeometry(1),matTrimA);
    orb.position.set(0,26.5,-43); scene.add(orb);
    spinners.push({o:orb,axis:'y',speed:0.7});
    bobbers.push({o:orb,y:26.5,phase:0,amp:0.35});
    for(const sx of[-1,1]){ // flanking server pylons
      const py=box(1.6,7.5,1.6,matBlock,sx*8.4,14.75,-40);
      edges(py,CYAN,0.5); colliders.push(py);
      const tip=new THREE.Mesh(new THREE.OctahedronGeometry(0.4),matPink);
      tip.position.set(sx*8.4,19.3,-40); scene.add(tip);
      bobbers.push({o:tip,y:19.3,phase:sx,amp:0.25});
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
    // 0.9 Hollow Elder arena: hollow trunk shell around Mother stem with
    // S/E/W door gaps, root tunnels, twin spore geysers, canopy branches.
    for(let i=0;i<14;i++){
      const a=i/14*Math.PI*2;
      const deg=((a*180/Math.PI)+360)%360;
      const nearDoor=[90,0,180].some(d=>Math.abs(deg-d)<17);
      if(nearDoor)continue;
      const seg=box(3.1,7.2,0.85,matBark,Math.cos(a)*6.4,3.6,-30+Math.sin(a)*6.4);
      seg.rotation.y=-a+Math.PI/2;colliders.push(seg);
      extraSolids.push(solid(Math.cos(a)*6.4,-30+Math.sin(a)*6.4,2.6,2.6,0,7.2,'wall'));
    }
    const heartwood=cyl(0.75,1.05,6.8,glow('#78ffaa',0.9),0,3.4,-30,14);
    colliders.push(heartwood);
    for(const sx of[-1,1]){
      const arch=new THREE.Mesh(new THREE.TorusGeometry(2.5,0.42,9,22,Math.PI),matBark);
      arch.position.set(sx*16,0.2,-6);arch.rotation.y=Math.PI/2;
      arch.castShadow=true;scene.add(arch);
      const tunnelGlow=new THREE.Mesh(new THREE.TorusGeometry(2.1,0.09,8,24,Math.PI),matTrimA);
      tunnelGlow.position.copy(arch.position);tunnelGlow.rotation.y=Math.PI/2;
      scene.add(tunnelGlow);
      // spore geyser visual synced to lift volume (period 12)
      const mound=blob(1.7,matMoss,sx*7,0.25,-24,sx*3,0.55);
      mound.castShadow=false;
      const disc=new THREE.Mesh(new THREE.CircleGeometry(1.25,24),
        glow('#78ffaa',1.5));
      disc.rotation.x=-Math.PI/2;disc.position.set(sx*7,0.55,-24);scene.add(disc);
      const spores=softParticles({color:'#b8ffd0',count:90,
        area:{x:1.4,zMin:-25.4,zMax:-22.6,height:5.4,yBase:0.6},size:0.24,
        seed:sx>0?71:72,drift:0.4,rise:1.6,opacity:0.75});
      spores.points.position.x=sx*7;scene.add(spores.points);
      arenaAnims.push((_dt,t)=>spores.update(t));
      const branch=box(7,0.55,4.4,matBark,sx*12,5.12,-18);
      colliders.push(branch);
      for(let j=0;j<3;j++)
        blob(1.25,matLeaf,sx*(10+j*2),5.85,-19.5+(j%2)*2.6,sx+j,0.62);
    }
    const southBranch=box(9,0.55,4,matBark,0,5.12,-15.5);colliders.push(southBranch);
    for(let j=0;j<4;j++)blob(1.15,matLeaf,-3+j*2,5.8,-16.6+(j%2)*2,j+9,0.62);
    const capGlow=new THREE.PointLight('#78ffaa',55,34,1.8);
    capGlow.position.set(0,8.8,-30);scene.add(capGlow);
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
    // tea-moat ring water (hazard-or-hide: covert + slow, no drain)
    arenaWater=createWater({deep:'#2a0a1e',shallow:'#6e2a3a',
      glyph:'#ffb3d9',glyphDensity:0.35,flow:0.22,opacity:0.88,
      sizeX:26,sizeZ:24,centerX:0,centerZ:0});
    for(const [x,z,w,d] of [[0,10.5,26,3],[0,-10.5,26,3],
        [-11.5,0,3,18],[11.5,0,3,18]] as const){
      const strip=new THREE.Mesh(new THREE.PlaneGeometry(w,d),
        arenaWater.material);
      strip.rotation.x=-Math.PI/2;strip.position.set(x,0.15,z);
      scene.add(strip);
    }
    // 0.9 castle arena: rampart/turret balconies match platform contract,
    // courtyard hedge cover, secret west door, banners/stained glass.
    for(const sx of[-1,1])for(const sz of[-1,1]){
      const balcony=cyl(2.75,2.75,0.42,wallM,sx*9,7.38,sz*8,22);
      colliders.push(balcony);
      const railRing=new THREE.Mesh(new THREE.TorusGeometry(2.65,0.07,8,32),matTrimB);
      railRing.rotation.x=Math.PI/2;railRing.position.set(sx*9,8.25,sz*8);
      scene.add(railRing);
    }
    for(const [x,z] of [[-4,-3],[4,-3],[-4,4],[4,4],[0,0]] as const){
      if(x===0&&z===0)continue;
      const hedge=blob(1.65,matLeaf,x,0.75,z,x+z,0.72);colliders.push(hedge);
      extraSolids.push(solid(x,z,2.7,2.7,0,1.7,'cover'));
      for(let j=0;j<4;j++){
        const rose=new THREE.Mesh(new THREE.SphereGeometry(0.24,10,8),matPink);
        rose.position.set(x+(j%2?0.8:-0.8),1.35,z+(j<2?0.7:-0.7));scene.add(rose);
      }
    }
    const secret=box(0.35,3.6,2.6,std({color:'#2a0a2e',roughness:0.7,
      emissive:PINK,emissiveIntensity:0.22}),-9.15,1.8,0);
    secret.castShadow=false;
    const secretRing=new THREE.Mesh(new THREE.TorusGeometry(1.05,0.08,8,28),matTrimB);
    secretRing.position.set(-9.45,1.9,0);secretRing.rotation.y=Math.PI/2;
    scene.add(secretRing);
    for(const sx of[-5.5,5.5]){
      const banner=box(1.7,3.4,0.12,glow('#ff2d95',0.55),sx,4.2,-8.65);
      banner.castShadow=false;
      const glass=box(1.5,2.4,0.1,glow(sx<0?CYAN:'#ffc440',0.9),sx,3.8,8.65);
      glass.castShadow=false;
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
    // 0.9 Loom arena: warp curtain divider (centre gap), thread bridges,
    // echo statue cover, ghost replay, thread flowers.
    const curtainThreads:THREE.Object3D[]=[];
    for(let i=0;i<25;i++){
      const x=-13.2+i*1.1;
      if(Math.abs(x)<2.4)continue;
      const thread=cyl(0.04,0.04,8.2,i%2?matPink:matCyan,x,4.1,-18,6);
      thread.castShadow=false;thread.userData.noBatch=true;curtainThreads.push(thread);
    }
    box(11,0.4,0.4,matBlock,-7.7,8.35,-18);
    box(11,0.4,0.4,matBlock,7.7,8.35,-18);
    extraSolids.push(solid(-7.7,-18,11,0.7,0,8.2,'wall'));
    extraSolids.push(solid(7.7,-18,11,0.7,0,8.2,'wall'));
    arenaAnims.push((_dt,t)=>{
      curtainThreads.forEach((th,i)=>{th.rotation.z=Math.sin(t*1.7+i)*0.045});
    });
    for(const sx of[-1,1]){
      const bridge=box(6,0.5,9,std({color:'#6e4a2c',roughness:0.78}),
        sx*11,5.15,-17);colliders.push(bridge);
      for(const ex of[-2.7,2.7]){
        const railLine=cyl(0.045,0.045,9,sx<0?matCyan:matPink,
          sx*11+ex,6.15,-17,6);
        railLine.rotation.x=Math.PI/2;railLine.castShadow=false;
      }
      // echo statue cover at contract nodes
      const statue=cyl(0.55,0.85,3.1,std({color:'#8a9ab8',roughness:0.2,
        transparent:true,opacity:0.9,emissive:PINK,emissiveIntensity:0.3,
        envMapIntensity:1.1}),sx*16,1.55,6,16);
      colliders.push(statue);
      extraSolids.push(solid(sx*16,6,1.7,1.7,0,3.1,'cover'));
      const head=new THREE.Mesh(new THREE.SphereGeometry(0.42,16,12),
        glow('#cfe4ff',0.8));
      head.position.set(sx*16,3.55,6);scene.add(head);
      const halo=new THREE.Mesh(new THREE.TorusGeometry(0.72,0.06,8,28),matCyan);
      halo.rotation.x=Math.PI/2;halo.position.set(sx*16,4.25,6);scene.add(halo);
      spinners.push({o:halo,axis:'y',speed:0.9});
      for(let j=0;j<5;j++){
        const fx=sx*(14+j*1.6),fz=10+(j%2)*2;
        cyl(0.05,0.07,0.9,matLeaf,fx,0.45,fz,6).castShadow=false;
        const bloom=new THREE.Mesh(new THREE.TorusGeometry(0.32,0.09,8,20),
          j%2?matPink:matCyan);
        bloom.position.set(fx,1.05,fz);bloom.rotation.x=Math.PI/2.4;scene.add(bloom);
      }
    }
    const ghost=new THREE.Mesh(new THREE.CapsuleGeometry(0.42,1.05,6,16),
      std({color:'#cfe4ff',transparent:true,opacity:0.42,roughness:0.2,
        emissive:CYAN,emissiveIntensity:0.8,depthWrite:false}));
    ghost.position.set(0,5.8,-14);ghost.userData.noBatch=true;scene.add(ghost);
    arenaAnims.push((_dt,t)=>{
      ghost.position.set(Math.cos(t*0.55)*7,5.8+Math.sin(t*2)*0.25,
        -14+Math.sin(t*0.55)*5);
      ghost.rotation.y=-t*0.55;
    });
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
    // 0.9 Black Door arena: shard spiral visuals match platforms, seam
    // beam synced to volume period, ember updraft + gravity column,
    // broken ring. Boss phase flares seam/beam.
    for(const [x,y,z] of [[15,3.4,-11],[14,5.1,-19],[-15,3.4,-11]] as const){
      const shard=box(4.4,0.55,4.4,matObsidian,x,y-0.28,z);colliders.push(shard);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(1.7,2.6,5),matObsidian);
      tip.rotation.x=Math.PI;tip.position.set(x,y-1.85,z);scene.add(tip);
      const trim=box(4.55,0.12,4.55,glow('#ff2d5f',1.15),x,y+0.03,z);
      trim.castShadow=false;
    }
    const seamMat=glow('#ff2d5f',1.7);
    const seam=box(0.55,16,0.3,seamMat,0,8,-31.2);seam.castShadow=false;seam.userData.noBatch=true;
    const beamMat=new THREE.MeshBasicMaterial({color:'#ff2d5f',
      transparent:true,opacity:0.12,depthWrite:false,
      blending:THREE.AdditiveBlending});
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.35,1.35,24,18,1,true),beamMat);
    beam.rotation.x=Math.PI/2;beam.position.set(0,9.4,-18);scene.add(beam);
    arenaAnims.push((_dt,t)=>{
      const active=(t%8)/8<0.22;
      beamMat.opacity=(active?0.34:0.07)*(1+(bossPhaseVisual-1)*0.45);
      seam.scale.x=1+(bossPhaseVisual-1)*0.55+Math.sin(t*2.2)*0.08;
    });
    const updraft=softParticles({color:'#ff9a4d',count:150,
      area:{x:2.2,zMin:-22,zMax:-18,height:7,yBase:0.4},size:0.28,seed:83,
      drift:0.3,rise:2.2,opacity:0.8});
    updraft.points.position.x=9;scene.add(updraft.points);
    const gravityCol=new THREE.Mesh(
      new THREE.CylinderGeometry(2.25,2.25,5.7,24,1,true),
      new THREE.MeshBasicMaterial({color:'#a855f7',transparent:true,
        opacity:0.12,side:THREE.DoubleSide,depthWrite:false,
        blending:THREE.AdditiveBlending}));
    gravityCol.position.set(0,9.65,-26.25);scene.add(gravityCol);
    arenaAnims.push((_dt,t)=>{
      updraft.update(t);
      const active=(t%8)/8<0.45;
      (gravityCol.material as THREE.MeshBasicMaterial).opacity=
        active?0.3:0.07;
    });
    const broken=new THREE.Mesh(new THREE.TorusGeometry(8.5,0.45,9,48,Math.PI*1.25),
      matObsidian);
    broken.rotation.x=Math.PI/2;broken.rotation.z=0.7;
    broken.position.set(0,6.9,-24);broken.castShadow=true;scene.add(broken);
    const emberLight=new THREE.PointLight('#ff5a3c',60,40,1.8);
    emberLight.position.set(0,7,-26);scene.add(emberLight);
  }
  // visual pass: rounded organic caps on every cover block (all worlds)
  for(const [x,z,w,h,d] of world.blocks){
    const cap=blob(Math.max(w,d)*.52,world.id==='clock'?matBrassDark:isWonder?glow('#b83a7a',.25):isWeave?glow('#7a3aff',.35):isMono?matObsidian:isVoid?matObsidian:matLeaf,x,h+.12,z,x-z,.28);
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
      }else if(isWonder){ // rose bushes, card stacks, tea sets, lamps
        if(kind<0.36){
          const bush=blob(0.85+r()*0.6,matLeaf,x,0.55,z,x+z,0.72);
          bush.castShadow=true;
          for(let i=0;i<4;i++){
            const rose=new THREE.Mesh(new THREE.SphereGeometry(0.2,10,8),matPink);
            rose.position.set(x+(r()-0.5)*1.2,0.95+r()*0.4,z+(r()-0.5)*1.2);
            scene.add(rose);
          }
        }else if(kind<0.6){
          const card=box(1.15,1.7,0.14,std({color:r()>0.5?'#f5e6ff':'#2a0a2e',
            roughness:0.65}),x,0.85,z);
          card.rotation.y=r()*3;card.rotation.z=(r()-0.5)*0.18;colliders.push(card);
          const pip=new THREE.Mesh(new THREE.OctahedronGeometry(0.24),matPink);
          pip.scale.y=1.35;pip.position.set(x,1.95,z);scene.add(pip);
        }else if(kind<0.82){
          cyl(0.85,0.85,0.16,matStone,x,0.72,z,18);
          cyl(0.16,0.28,0.72,matStone,x,0.36,z,10);
          const pot=new THREE.Mesh(new THREE.SphereGeometry(0.34,14,10),
            r()>0.5?matCyan:matPink);
          pot.position.set(x-0.3,1.05,z);pot.scale.y=0.85;scene.add(pot);
          const cup=cyl(0.24,0.16,0.3,glow('#ffffff',0.45),x+0.38,0.98,z,12);
          cup.rotation.z=0.35;
        }else{
          cyl(0.08,0.13,2.6,matDarkMetal,x,1.3,z,8);
          const orb=new THREE.Mesh(new THREE.SphereGeometry(0.3,14,12),matTrimB);
          orb.position.set(x,2.85,z);scene.add(orb);
          bobbers.push({o:orb,y:2.85,phase:x+z,amp:0.12});
        }
      }else if(isWeave){ // thread flowers, mini spools, echo motes, statues
        if(kind<0.36){
          for(let i=0;i<5;i++){
            const fx=x+(r()-0.5)*1.4,fz=z+(r()-0.5)*1.4;
            cyl(0.045,0.065,0.85,matLeaf,fx,0.42,fz,6).castShadow=false;
            const bloom=new THREE.Mesh(new THREE.TorusGeometry(0.3,0.085,8,20),
              i%2?matPink:matCyan);
            bloom.position.set(fx,0.98,fz);bloom.rotation.x=Math.PI/2.4;
            scene.add(bloom);
          }
        }else if(kind<0.6){
          cyl(0.55,0.55,1.15,matBlock,x,0.58,z,16);
          cyl(0.78,0.78,0.18,matDarkMetal,x,0.09,z,18);
          cyl(0.78,0.78,0.18,matDarkMetal,x,1.08,z,18);
          for(let i=0;i<3;i++){
            const wrap=new THREE.Mesh(new THREE.TorusGeometry(0.58,0.06,8,24),
              i%2?matPink:matCyan);
            wrap.rotation.x=Math.PI/2;wrap.position.set(x,0.35+i*0.28,z);
            scene.add(wrap);
          }
        }else if(kind<0.82){
          const statue=cyl(0.34,0.52,1.9,std({color:'#8a9ab8',roughness:0.2,
            transparent:true,opacity:0.88,emissive:PINK,emissiveIntensity:0.28,
            envMapIntensity:1.1}),x,0.95,z,14);
          colliders.push(statue);
          const head=new THREE.Mesh(new THREE.SphereGeometry(0.3,14,10),
            glow('#cfe4ff',0.75));
          head.position.set(x,2.2,z);scene.add(head);
        }else{
          cyl(0.07,0.12,2.4,matDarkMetal,x,1.2,z,8);
          const orb=new THREE.Mesh(new THREE.OctahedronGeometry(0.32),
            r()>0.5?matCyan:matPink);
          orb.position.set(x,2.7,z);scene.add(orb);
          spinners.push({o:orb,axis:'y',speed:1.1});
          bobbers.push({o:orb,y:2.7,phase:x,amp:0.16});
        }
      }else if(isMono){ // obsidian shards, ember rocks, seam pylons
        if(kind<0.4){
          for(let i=0;i<3;i++){
            const h=0.9+r()*1.9;
            const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.44),
              matObsidian);
            shard.scale.set(0.72,h,0.72);
            shard.position.set(x+(r()-0.5)*0.9,h*0.42,z+(r()-0.5)*0.9);
            shard.rotation.set((r()-0.5)*0.45,r()*3,(r()-0.5)*0.45);
            shard.castShadow=true;scene.add(shard);
          }
          const seam=new THREE.Mesh(new THREE.OctahedronGeometry(0.22),
            glow('#ff2d5f',1.4));
          seam.scale.y=2;seam.position.set(x,1.15,z);scene.add(seam);
        }else if(kind<0.66){
          const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(0.65+r()*0.7),
            matObsidian);
          rock.position.set(x,0.45,z);rock.rotation.set(r()*3,r()*3,r()*3);
          rock.castShadow=rock.receiveShadow=true;scene.add(rock);colliders.push(rock);
          const ember=new THREE.Mesh(new THREE.OctahedronGeometry(0.24),
            glow('#ff7a2d',1.5));
          ember.position.set(x,1.25,z);scene.add(ember);
          bobbers.push({o:ember,y:1.25,phase:x+z,amp:0.14});
        }else if(kind<0.86){
          const pylon=box(0.7,2.6,0.7,matObsidian,x,1.3,z);
          pylon.rotation.y=r()*3;colliders.push(pylon);
          box(0.12,2.1,0.06,glow('#ff2d5f',1.5),x,1.3,z+0.38).castShadow=false;
        }else{
          cyl(0.08,0.13,2.5,matObsidian,x,1.25,z,8);
          const orb=new THREE.Mesh(new THREE.OctahedronGeometry(0.32),
            glow('#ff2d5f',1.4));
          orb.scale.y=1.7;orb.position.set(x,2.85,z);scene.add(orb);
          spinners.push({o:orb,axis:'y',speed:1});
          bobbers.push({o:orb,y:2.85,phase:x,amp:0.15});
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

  // ---- Pass 4/5: instanced terrain dressing, skyline depth layer,
  // shootable interactables, pickups, Sculta props, bounce-pad volumes.
  // All scatter/pickups instanced; interactables 2-3 meshes each.
  const palette:PropPalette={body:matBlock,dark:matDarkMetal,
    glow:matTrimA,accent:matTrimB};
  const reserved:{x:number;z:number}[]=[]; // interactable/pickup/sculta
  const clearSpot=(x:number,z:number,pad=2.2)=>{
    if(Math.hypot(x,z)>R-3.5)return false;
    if(reserved.some(r=>Math.hypot(x-r.x,z-r.z)<Math.max(pad,2.6)))
      return false;
    if(world.blocks.some(([bx,bz,bw,,bd])=>
      Math.abs(x-bx)<bw/2+pad&&Math.abs(z-bz)<bd/2+pad))return false;
    // ground-level platform solids (stairs/deck bases) bury props;
    // overhead decks (bottom>=1) are fine to dress under
    if(platformsFor(world.id).some(pl=>pl.bottom<1&&pl.top>0.9
      &&Math.abs(x-pl.x)<pl.w/2+pad&&Math.abs(z-pl.z)<pl.d/2+pad))
      return false;
    if(world.pads.some(([px,pz])=>Math.hypot(x-px,z-pz)<4.6))return false;
    if(basinHole&&Math.hypot(x-basinHole.x,z-basinHole.z)<basinHole.r+1.6)
      return false;
    if(isClock&&Math.abs(x)<13.5&&Math.abs(z)<13.5)return false;
    if(isWonder&&Math.abs(x)<15.5&&Math.abs(z)<14.5)return false;
    if(isMono&&Math.abs(x)<8&&z<-23)return false;
    if(isWeave&&Math.abs(x)<9.5&&z<-9&&z>-29)return false;
    if(isBurrow&&Math.abs(x)<5&&z<-24)return false;
    return true;
  };
  const ringSpot=(angles:number[],radii:number[],pad=2.2)=>{
    for(const r of radii)for(const deg of angles){
      const a=deg*Math.PI/180,x=Math.cos(a)*r,z=Math.sin(a)*r;
      if(clearSpot(x,z,pad))return{x,z,a};
    }
    return null;
  };
  let scatterCount=0,skylineCount=0;
  {
    const detailGeo=isClock?new THREE.TorusGeometry(0.3,0.1,5,10)
      :isVoid||isMono?new THREE.OctahedronGeometry(0.3)
      :isBurrow||isWonder?new THREE.SphereGeometry(0.22,8,6)
      :new THREE.TorusGeometry(0.28,0.09,5,10);
    const detailMat=isClock?matBrass:isVoid?glow(CYAN,0.9)
      :isMono?glow('#ff7a2d',1.0):isBurrow?glow('#ff9fd2',0.7)
      :isWonder?matPink:matPink;
    const detail=scatterPoints(isClock?4101:isVoid?4102:4103,240,r=>{
      const a=r()*Math.PI*2,d=6+r()*(R-9);
      const x=Math.cos(a)*d,z=Math.sin(a)*d;
      if(!clearSpot(x,z,0.7))return null;
      const s=0.5+r()*1.1;
      return{x,y:0.22*s,z,s,sy:isVoid||isMono?1.8:1,
        ry:r()*Math.PI*2,tilt:(r()-0.5)*0.7};
    });
    scene.add(instancedScatter(detailGeo,detailMat,detail,'ground-detail'));
    scatterCount+=detail.length;
    const rocks=scatterPoints(4200,90,r=>{
      const a=r()*Math.PI*2,d=8+r()*(R-11);
      const x=Math.cos(a)*d,z=Math.sin(a)*d;
      if(!clearSpot(x,z,0.9))return null;
      const s=0.35+r()*0.85;
      return{x,y:0.24*s,z,s,sy:0.72,ry:r()*Math.PI*2,tilt:r()*0.8};
    });
    scene.add(instancedScatter(new THREE.DodecahedronGeometry(0.62),
      isBurrow||isWonder?matStone:matObsidian,rocks,'rocks'));
    scatterCount+=rocks.length;
    // path-edge studs along the two main inlay rings (route dressing)
    const studs:import('./fx').ScatterPoint[]=[];
    for(const [ringR,n] of [[12.5,56],[30,72]] as const)
      for(let i=0;i<n;i++){
        const a=i/n*Math.PI*2;
        studs.push({x:Math.cos(a)*ringR,y:0.14,z:Math.sin(a)*ringR,
          s:0.32,sy:0.8,ry:a});
      }
    scene.add(instancedScatter(new THREE.OctahedronGeometry(0.4),
      matTrimB,studs,'path-studs'));
    scatterCount+=studs.length;
    // far skyline silhouette layer (depth behind the themed perimeter)
    const skyGeo=isVoid||isMono||isBurrow
      ?new THREE.ConeGeometry(1,1,5):new THREE.BoxGeometry(1,1,1);
    skyGeo.translate(0,0.5,0);
    const skyMat=std({color:isBurrow?'#0a2416':isWonder?'#2a1030'
      :isMono?'#160a2e':'#140a2e',roughness:1,metalness:0});
    const skyline=scatterPoints(4300,44,r=>{
      const a=r()*Math.PI*2,d=96+r()*42,h=16+r()*34,w=5+r()*8;
      return{x:Math.cos(a)*d,y:-1.5,z:Math.sin(a)*d,s:w,sy:h/w,
        ry:r()*Math.PI};
    });
    scene.add(instancedScatter(skyGeo,skyMat,skyline,'skyline'));
    skylineCount=skyline.length;
  }
  // interactables (barrels chain, crystal+switch, shootable cover)
  const destructibles:DestructibleState[]=[];
  const interactableGroups=new Map<string,THREE.Group>();
  const fallAnims:{group:THREE.Group;kind:DestructibleKind;t:number}[]=[];
  const blastFx=makeBlastFx(scene);
  let arenaSolidList:SolidBox[]|null=null;
  const addInteractable=(kind:Exclude<DestructibleKind,'pillar'>,
      x:number,z:number,ry=0,linkedId?:string)=>{
    const id=`arena-${world.id}-${kind}-${destructibles.length}`;
    const state=makeDestructible(id,x,z,undefined,{kind,linkedId});
    destructibles.push(state);reserved.push({x,z});
    const group=interactableProp(kind,palette);
    group.position.set(x,0,z);group.rotation.y=ry;scene.add(group);
    interactableGroups.set(id,group);
    group.traverse(o=>{
      if((o as THREE.Mesh).isMesh){
        o.userData.destructibleId=id;colliders.push(o);
      }
    });
    const dims=kind==='cover'?[3.4,0.9,1.5]:kind==='crystal'?[1.3,1.3,2.1]
      :kind==='switch'?[0.8,0.8,1.9]:[1.15,1.15,1.3];
    const ew=Math.abs(Math.cos(ry))*dims[0]!+Math.abs(Math.sin(ry))*dims[1]!;
    const ed=Math.abs(Math.sin(ry))*dims[0]!+Math.abs(Math.cos(ry))*dims[1]!;
    extraSolids.push(solid(x,z,ew,ed,0,dims[2]!,
      kind==='cover'?'cover':'prop',id));
    return state;
  };
  const onInteractableFall=(state:DestructibleState)=>{
    for(const list of [extraSolids,arenaSolidList??[]]){
      const si=list.findIndex(s=>s.id===state.id);
      if(si>=0)list.splice(si,1);
    }
    const group=interactableGroups.get(state.id);
    if(state.kind==='barrel'||state.kind==='crystal'){
      if(group)group.visible=false;
      blastFx.burst(state.x,1.1,state.z,state.fallRadius,
        state.kind==='crystal'?CYAN:'#ffc440');
    }else if(state.kind==='cover'&&group){
      fallAnims.push({group,kind:state.kind,t:0});
    }else if(state.kind==='switch'&&group){
      const orb=group.children[group.children.length-1] as THREE.Mesh;
      orb.material=glow('#78ffaa',1.8);
      blastFx.burst(state.x,1.7,state.z,1.8,'#78ffaa');
    }
  };
  const damageDestructible=(id:string,amount:number)=>{
    const state=destructibles.find(d=>d.id===id);
    if(!state)return null;
    const result=damageState(state,amount);
    const chained:{id:string;kind:DestructibleKind;x:number;z:number;
      fallRadius:number;fallDamage:number}[]=[];
    if(result==='fallen'){
      onInteractableFall(state);
      for(const c of chainReaction(destructibles,id)){
        damageState(c,9999);onInteractableFall(c);
        chained.push({id:c.id,kind:c.kind,x:c.x,z:c.z,
          fallRadius:c.fallRadius,fallDamage:c.fallDamage});
      }
    }
    return{result,x:state.x,z:state.z,kind:state.kind,chained};
  };
  {
    const pair=ringSpot([205,160,115,70,25,340,295,250],[26,30,22]);
    if(pair){
      const px=-Math.sin(pair.a),pz=Math.cos(pair.a);
      addInteractable('barrel',pair.x,pair.z);
      addInteractable('barrel',pair.x+px*3.4,pair.z+pz*3.4);
    }
    const single=ringSpot([25,70,115,340,295],[27,31,23]);
    if(single)addInteractable('barrel',single.x,single.z);
    const cry=ringSpot([115,160,70,250,205],[25,29,21]);
    if(cry){
      const crystal=addInteractable('crystal',cry.x,cry.z);
      const sx=cry.x-Math.cos(cry.a)*4.6,sz=cry.z-Math.sin(cry.a)*4.6;
      if(clearSpot(sx,sz,1.2))
        addInteractable('switch',sx,sz,-cry.a,crystal.id);
    }
    for(const angles of [[340,295,250,205],[70,25,115,160]] as const){
      const spot=ringSpot([...angles],[18,21,15,24,27]);
      if(spot)addInteractable('cover',spot.x,spot.z,-spot.a+Math.PI/2);
    }
  }
  // pickups around the fight ring
  const pickupStates:PickupState[]=[];
  {
    const plan:[PickupState['kind'],number[],number[]][]=[
      ['health',[90,140,230,320],[16,20,26]],
      ['health',[270,200,30,120],[29,24,18]],
      ['ammo',[45,95,180,300],[22,27,17]],
      ['ammo',[225,315,135,60],[20,25,30]],
      ['coin',[0,60,150,240],[14,19,24]],
      ['coin',[120,210,330,30],[28,23,18]],
      ['coin',[180,270,90,350],[15,21,26]],
      ['matter',[315,225,135,45],[24,19,29]],
    ];
    for(const [kind,angles,radii] of plan){
      const spot=ringSpot(angles,radii,1.4);
      if(spot)reserved.push({x:spot.x,z:spot.z});
      if(spot)pickupStates.push(makePickup(
        `arena-${world.id}-pickup-${pickupStates.length}`,kind,
        spot.x,0,spot.z));
    }
  }
  const pickupRig=makePickupRig(scene,pickupStates);
  // Sculta props as real cover/dressing (solids registered now, GLB async)
  const scultaIds=(()=>{
    const placements:import('./fx').ScultaPlacement[]=[];
    const spots:[string,number[],number[],number,number][]=[
      // id, angles, radii, footprint w, solid height
      ['barricade',[150,200,100,260],[24,28,20],2.4,1.1],
      ['barricade',[330,30,80,290],[24,28,20],2.4,1.1],
      ['dream-crate',[60,120,210,300],[19,23,27],1.1,1.02],
      [isClock||isWeave||isMono?'gear-console':'weapon-rack',
        [240,180,90,0],[26,30,22],1.5,1.05],
      ['lantern',[285,15,105,195],[17,21,25],0.5,2.17],
    ];
    for(const [id,angles,radii,w,h] of spots){
      const spot=ringSpot(angles,radii,1.8);
      if(!spot)continue;
      reserved.push({x:spot.x,z:spot.z});
      const ry=-spot.a+Math.PI/2;
      placements.push({id,x:spot.x,y:0,z:spot.z,ry});
      const ew=Math.abs(Math.cos(ry))*w+Math.abs(Math.sin(ry))*0.6;
      const ed=Math.abs(Math.sin(ry))*w+Math.abs(Math.cos(ry))*0.6;
      extraSolids.push(solid(spot.x,spot.z,ew,ed,0,h,
        h<=1.2?'cover':'prop'));
    }
    return placeScultaProps(scene,placements,palette);
  })();
  // bounce pads: the authored jump pads finally get lift volumes
  const bouncePads=world.pads.map(([x,z])=>({x,y:0,z,liftVel:14}));
  const bounceVolumes=world.pads.map(([x,z],i)=>
    bouncePadVolume(`arena-bounce-${i}`,x,z,0,14));

  // ---- ambient particles: soft round sprites (0.9, was square points)
  const amb=softParticles({
    color:isBurrow?'#c8ffb0':isVoid?'#67e8f9':isWonder?'#ffb3d9'
      :isWeave?'#ff9fd2':isMono?'#ff9a4d':'#ffd98a',
    count:320,area:{x:42,zMin:-42,zMax:42,
      height:isVoid?13:isClock||isMono?10:isWeave?8:5.5,yBase:0.4},
    size:isBurrow?0.2:0.3,seed:31,drift:isBurrow?1.2:0.6,
    rise:isBurrow?0:isMono?1.6:0.8,opacity:isBurrow?0.85:0.5});
  scene.add(amb.points);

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
  let distanceCuller:ReturnType<typeof makeDistanceCuller>|null=null;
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
    amb.update(t);
    distanceCuller?.update();
    arenaWater?.update(t);
    blastFx.update(dt);pickupRig.update(t);
    for(const fa of fallAnims){
      if(fa.t>=1)continue;
      fa.t=Math.min(1,fa.t+dt/0.7);
      fa.group.rotation.x=fa.t*1.35;
      fa.group.position.y=-fa.t*0.55;
      if(fa.t>=1)fa.group.visible=false;
    }
    platformRig?.update(t);
    for(const fn of arenaAnims)fn(dt,t);
  };
  // 0.9 arena contract runtime: explicit solids (blocks + platforms +
  // landmark walls), basin-aware terrain, moving platforms, volumes,
  // bot waypoint graph — Game/BR consume these, never collider AABBs.
  const arenaSolids:SolidBox[]=[
    ...world.blocks.map(([x,z,w,h,d])=>solid(x,z,w,d,0,h,'cover')),
    ...platformsFor(world.id).map(pl=>solid(pl.x,pl.z,pl.w,pl.d,
      pl.bottom,pl.top,pl.kind==='wall'?'wall':'platform')),
  ];
  if(isVoid)arenaSolids.push(solid(0,-39.6,34,2,0,17,'wall'));
  if(isClock)for(const sg of[-1,1]){ // bell housing ring above the deck
    arenaSolids.push(solid(0,sg*5,10,1,9.4,13,'wall'));
    arenaSolids.push(solid(sg*5,0,1,10,9.4,13,'wall'));
  }
  if(world.id==='burrow')arenaSolids.push(solid(0,-30,4.4,4.4,0,8.5,'prop'));
  if(isWonder){
    for(const [x,z,w,d] of [[-5.5,-8,7,1],[5.5,-8,7,1],[-5.5,8,7,1],
        [5.5,8,7,1],[-9,-4.5,1,7],[-9,4.5,1,7],[9,-4.5,1,7],
        [9,4.5,1,7]] as const)
      arenaSolids.push(solid(x,z,w,d,0,6,'wall'));
  }
  if(isWeave)for(const sx of[-1,1])
    arenaSolids.push(solid(sx*7,-24,2.6,2.6,0,12,'prop'));
  if(isMono)arenaSolids.push(solid(0,-32,10,1.2,0,18,'wall'));
  arenaSolids.push(...extraSolids);
  arenaSolidList=arenaSolids;
  const platformRig=contract?.movingPlatforms.length
    ?createMovingPlatforms(contract.movingPlatforms,{
      deck:isClock?matBrass:matObsidian,
      trim:glow(trimA,1.3),
      derez:std({color:'#3d1c7a',roughness:0.25,metalness:0.4,
        emissive:PINK,emissiveIntensity:0.75,transparent:true,
        envMapIntensity:1}),
    }):null;
  if(platformRig){
    scene.add(platformRig.group);
    arenaSolids.push(...platformRig.solids);
  }
  const arenaTerrain=(x:number,z:number):number=>{
    if(isVoid&&Math.hypot(x-VOID_LAKE.x,z-VOID_LAKE.z)<=VOID_LAKE.radius)
      return VOID_LAKE.floorY;
    if(world.id==='burrow'&&Math.hypot(x-24,z-26)<=6.4)return -0.6;
    if(isWonder&&Math.abs(x)<=13&&Math.abs(z)<=12
      &&!(Math.abs(x)<=9&&Math.abs(z)<=8))return -0.55;
    return 0;
  };
  // 0.10 perf: dedupe loop-minted materials, then merge static opaque
  // meshes per material+cell. Excluded: colliders (raycast identity),
  // animated (spinners/bobbers/pad rings/clock hands), beacons
  // (per-mesh material mutation), moving platforms. Transparent,
  // shader, instanced, points and sprites are skipped by the batcher.
  const batchExclude:THREE.Object3D[]=[
    ...spinners.map(s=>s.o),...bobbers.map(b=>b.o),...padRings,
    ...clockHands,...beacons.flatMap(b=>[b.ring,b.beam]),
    ...(platformRig?[platformRig.group]:[])];
  dedupeMaterials(scene,batchExclude);
  // Colliders merge visually; originals stay hidden for raycast identity
  // (monumentObjective / hit points / AABB derivation unchanged).
  const batchReport=batchStaticMeshes(scene,{exclude:batchExclude,cellSize:64,
    hiddenOriginals:colliders});
  distanceCuller=makeDistanceCuller(scene);
  return{scene,theme:world.theme,colliders,dummySpawns,batchReport,
    route:opts.campaignLevel?{levelId:opts.campaignLevel.id,beaconCount:beacons.length}:undefined,
    setObjective,update,solids:arenaSolids,terrain:arenaTerrain,
    movingPlatforms:contract?.movingPlatforms??[],
    volumes:[...(contract?.volumes??[]),...bounceVolumes],
    destructibles,damageDestructible,
    pickups:pickupStates,collectPickups:pickupRig.collect,
    bouncePads,dressing:{scatter:scatterCount,skyline:skylineCount,
      sculta:scultaIds},
    waypoints:contract?.waypoints,
    waterRipple:(x:number,z:number,t:number)=>arenaWater?.ripple(x,z,t),
    setBossPhase:(phase:number)=>{bossPhaseVisual=phase}};
}
