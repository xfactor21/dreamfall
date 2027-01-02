import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {World} from '@dreamfall/content';
import type {BuiltWorld} from '../buildWorld';
import type {LinearLevel} from './levels';
import type {WorldXRuntimeTerrain} from './worldxTerrain';
import {sampleWorldXTerrainHeight,sampleWorldXTerrainWeights} from './worldxTerrain';
import {gateZBetween} from './topology';
import {terrainHeight,RIVER_Z,RIVER_HALF,WATER_Y,solid,makeDestructible,
  makePickup,chainReaction,
  damageDestructible as damageState,type SolidBox,
  type DestructibleState,type DestructibleKind,type PickupState,
  type TerrainTheme} from '../physics';
import {buildSky} from '../sky';
import {applyEnvironment,softParticles,createWater,platePbr,barkPbr,
  codePbr,brushedMetalPbr,roundedBoxGeo,cylinderGeo,glowMaterial,
  createMovingPlatforms,lightShaft,batchStaticMeshes,dedupeMaterials,mergeAnimatedChildren,
  makeDistanceCuller,instancedScatter,scatterPoints,interactableProp,
  bouncePadVisual,makeBlastFx,makePickupRig,placeScultaProps,
  type WaterRig,type PropPalette,type ScultaPlacement} from '../fx';
import {bouncePadVolume} from '../monument';
import {CH1_MONUMENT_PLATFORMS,CH2_MONUMENT_PLATFORMS,CH2_FALL_STATICS,
  CH3_SPIRAL_STEPS,CH3_GEYSERS,CH5_MONUMENT_PLATFORMS,CH6_SHARD_STATICS,
  CH6_GRAVITY_COLUMNS,
  type MovingPlatformDef,type Volume} from '../monument';
import {assets,normalizeToHeight} from '../../assets/loader';
import {missionFor,secretForSection,secretPickupId,
  type SecretPath} from '../../gameplay/missions';
import {relicAnchorsForChapter} from './schematic';
import {geometryForChapter,distToPolyline,distToWall,type ChapterGeometry} from './geometry';
import {treePathPlan,treePathPushback,interiorForest,
  type PerimeterProp} from './boundary';

/** TRUE linear campaign maps (Mega Upgrade A2/B1-B4): ~135 m winding A→B
 *  routes on their own themed maps — S-curve divider walls with offset
 *  energy gates, stairs + ramps to elevated decks, displaced terrain
 *  hills, a river crossing (bridge or covert wade), destructible pillars
 *  (shoot the stem, cap falls), cover everywhere, sky dome/planet/stars,
 *  ambient particles, dense themed props. Ch.1 Clock brass/gears, Ch.2
 *  Void code/monoliths, Ch.3 Burrow mushrooms/roots, Ch.4 Wonderland
 *  checkerboard/cards/teacups/throne — each matching its BR arena
 *  theme (BR itself stays the arena structure).
 *  Physics: every blocking mesh registers a SolidBox; terrainHeight()
 *  both displaces the ground mesh and grounds player/bots.
 *  0.24.16: shaped sheet footprints from geometry.ts (S-curve /
 *  lake basin / Elder loop / maze-flank / crossing X bridges /
 *  ring) are built by buildGeometryLayer below — curved/ellipse/
 *  maze walls, elevated bridges, flank ribbons, zone plates and
 *  landmark beacons around the preserved section anchors.
 *  Beta 6 sculpt pass: box() builds rounded boxes, stems/trunks/cups are
 *  lathed, bushes/ferns/canopies are displaced blobs — no Minecraft
 *  blocks. SolidBox dims are unchanged. */
export const LINEAR_BOUNDS={x:20.4,zMin:-74,zMax:60};
/** 0.24.26 boss-arena floor top (visual). The generic finale
 *  platform solid tops at 0.8; its old pink slab visual topped at
 *  0.95 and buried every arena prop based at 0.8 (card covers,
 *  croquet hoops, throne seat — Chris screenshot Dec 27). The
 *  Wonderland inlay now sits flush: visual top 0.81, props based
 *  at 0.81, feet (ground 0.8) sink 1 cm, nothing buried. */
export const WONDERLAND_ARENA_FLOOR_TOP=0.81;
/** 0.24.18 card-castle hall COL column solids (world coords, anchor
 *  (0,0,-56)): the modeled hall columns at x±7. Procedural column
 *  solids are relocated onto these only when the hall shell loads
 *  (fallback keeps its own columns/solids paired). Cage (6.8,-66.5),
 *  Queen (0,-70) and hall knights (±6,-62) stay outside every box —
 *  asserted in linear.test.ts; canon spawns never move. */
export const CASTLE_HALL_COLUMN_SOLIDS=[
  {minX:-7.62,maxX:-6.38,minZ:-61.42,maxZ:-60.18},
  {minX:-7.62,maxX:-6.38,minZ:-64.82,maxZ:-63.58},
  {minX:-7.62,maxX:-6.38,minZ:-68.22,maxZ:-66.98},
  {minX:6.38,maxX:7.62,minZ:-61.42,maxZ:-60.18},
  {minX:6.38,maxX:7.62,minZ:-64.82,maxZ:-63.58},
  {minX:6.38,maxX:7.62,minZ:-68.22,maxZ:-66.98},
] as const;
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
  weave:{bg:'#160826',fog:'#2a104d',sky:['#0d0524','#3d166e','#7a2a6e'],
    planet:'#a855f7',ring:'#ff78dc',groundA:'#3a2060',groundB:'#1c0f3d',
    wall:'#3a2060',cover:'#6e4a2c',trimA:PINK,trimB:CYAN,
    particle:'#ff9fd2',particleCount:360},
  monolith:{bg:'#0a0318',fog:'#1c0830',sky:['#05020f','#240a3d','#4d0a2a'],
    planet:'#3a2a5e',ring:'#ff2d5f',groundA:'#241640',groundB:'#0d0524',
    wall:'#1c1030',cover:'#2c1c4d',trimA:RED,trimB:GOLD,
    particle:'#ff9a5c',particleCount:380},
  arena:{bg:'#0d0524',fog:'#1c0a3d',sky:['#05020f','#1c0a3d','#3d0a4d'],
    planet:'#6d3aa8',ring:'#ff78dc',groundA:'#241640',groundB:'#120826',
    wall:'#241640',cover:'#4a2c7a',trimA:PINK,trimB:CYAN,
    particle:CYAN,particleCount:300},
};

export function buildLinearMap(world:World,level:LinearLevel,geometryOverride?:ChapterGeometry,terrainOverride?:WorldXRuntimeTerrain):BuiltWorld{
  const theme=level.theme,kit=THEMES[theme];
  // Authored bounds (Ch.4 west wing Dec 24); defaults = classic map.
  const B=level.bounds??{minX:-20,maxX:20,minZ:-74,maxZ:60};
  const midX=(B.minX+B.maxX)/2,spanX=B.maxX-B.minX;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(kit.bg);
  scene.fog=new THREE.Fog(new THREE.Color(kit.fog),55,level.id==='ch1-gearheart-run'?280:190);
  const colliders:THREE.Object3D[]=[];
  const solids:SolidBox[]=[];
  const spinners:THREE.Object3D[]=[];
  const pulsers:{m:THREE.MeshStandardMaterial;phase:number}[]=[];
  const terrain=(x:number,z:number)=>terrainOverride?(sampleWorldXTerrainHeight(terrainOverride,x,z)??terrainHeight(theme,x,z)):terrainHeight(theme,x,z);
  // 0.24.26 buried-item audit: generic scatter/lanterns/landmark
  // pillars/signposts were terrain-based and landed INSIDE the
  // castle (hall/arena floors at 0.1/0.81) — black poles and
  // half-buried cards in the boss arena. Castle interior is
  // built architecture; generic dressing stays out.
  const inCastle=(x:number,z:number)=>
    theme==='wonderland'&&z<-38&&Math.abs(x)<16.5;
  const std=(o:THREE.MeshStandardMaterialParameters)=>
    new THREE.MeshStandardMaterial({envMapIntensity:0.7,...o});
  const glow=(c:string,i=1.5)=>glowMaterial(c,i);
  // 0.9 PBR: generated normal/roughness from the procedural drawings
  const pbr=theme==='clock'?platePbr(3):theme==='void'||theme==='monolith'?codePbr(2):barkPbr(3);
  const wallTex=theme==='clock'?plateTex('#4a3470',3)
    :theme==='void'||theme==='monolith'?codeTex(2)
    :theme==='burrow'?mossTex('#3a2a18',3)
    :theme==='weave'?mossTex('#3a2060',3)
    // 0.24.25 Tree Path: Wonderland divider/maze walls read as
    // sculpted hedge, not checker slab (castle/hall interior use
    // their own materials and stay built architecture).
    :mossTex('#234d33',3);
  const matWall=std({map:wallTex,...pbr,roughness:0.8,
    metalness:theme==='clock'?0.55:0.12,
    envMapIntensity:theme==='clock'?0.95:0.6});
  const matCover=std({color:kit.cover,roughness:0.72,
    metalness:theme==='clock'?0.45:0.08,
    map:theme==='wonderland'?cardTex('♥',RED):undefined});
  const matBrass=std({color:BRASS,...platePbr(1),roughness:0.3,
    metalness:0.94,envMapIntensity:1.25});
  const matDark=std({color:'#1d0f3d',roughness:0.42,metalness:0.55,
    envMapIntensity:0.9});
  const matTrimA=glow(kit.trimA),matTrimB=glow(kit.trimB),
    matPink=glow(PINK),matCyan=glow(CYAN);

  const sky=buildSky({top:kit.sky[0],mid:kit.sky[1],horizon:kit.sky[2],
    planet:kit.planet,ring:kit.ring,seed:level.chapter*17,centerZ:-8});
  scene.add(sky.group);
  // 0.9 IBL: environment from the sky gradient (brass/obsidian reflect)
  applyEnvironment(scene,kit.sky[0],kit.sky[1],kit.sky[2],kit.trimA,0.8);
  scene.add(new THREE.HemisphereLight('#e6d4ff','#241640',1.35));
  const sun=new THREE.DirectionalLight('#ffe9f6',3.1);
  sun.position.set(34,52,26);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  const shadowSpan=level.id==='ch1-gearheart-run'?105:54;
  sun.shadow.camera.left=-shadowSpan;sun.shadow.camera.right=shadowSpan;
  sun.shadow.camera.top=level.id==='ch1-gearheart-run'?115:86;
  sun.shadow.camera.bottom=level.id==='ch1-gearheart-run'?-115:-86;
  sun.shadow.camera.far=190;sun.shadow.bias=-0.0006;
  sun.target.position.set(0,0,-8);scene.add(sun,sun.target);
  const amb=softParticles({color:kit.particle,count:kit.particleCount,
    area:{x:Math.max(20,spanX/2),zMin:B.minZ,zMax:B.maxZ,height:7},size:0.13,
    seed:level.chapter*31,drift:0.9,
    rise:theme==='void'?0.55:theme==='monolith'?1.1:theme==='clock'?0.35:0});
  scene.add(amb.points);

  /** Box mesh + optional solid + raycast collider. y = centre. */
  const box=(w:number,h:number,d:number,m:THREE.Material,x=0,y=0,z=0,
      opts:{solid?:SolidBox['kind']|false;collide?:boolean;ry?:number}={})=>{
    const mesh=new THREE.Mesh(roundedBoxGeo(w,h,d),m);
    mesh.position.set(x,y,z);if(opts.ry)mesh.rotation.y=opts.ry;
    mesh.castShadow=h>=0.45&&w>=0.45&&d>=0.45;mesh.receiveShadow=true;scene.add(mesh);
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
    const mesh=new THREE.Mesh(cylinderGeo(rt,rb,h,seg),m);
    mesh.position.set(x,y,z);mesh.castShadow=h>=0.8&&Math.max(rt,rb)>=0.2;
    mesh.receiveShadow=true;scene.add(mesh);colliders.push(mesh);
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

  // =====================================================================
  // 0.24.25 WONDERLAND TREE PATH (Ch.4 only): the checker slab
  // perimeter is replaced by a twisted forest in 3 staggered rows
  // (boundary.ts plan) — card topiary hedges, rose thickets, giant
  // mushrooms, castle-garden ruins graduating in at the north end —
  // plus interior forest cover, a canopy tunnel over the route,
  // monumental arches and a readable checker path. Everything is
  // instanced (one draw per part type; front row casts shadows,
  // mid/back rows are shadow-off silhouettes). Front-row colliders
  // overlap with no gaps; soft pushback/glow/rustle live in
  // boundary.ts + Game.ts; the bounds clamp is a 6 m failsafe.
  // Hall of Doors + castle interior walls are untouched.
  // =====================================================================
  const isTreePath=level.id==='ch4-wonderland';
  let treeBoundary:BuiltWorld['boundary'];
  let treeGlowMat:THREE.MeshBasicMaterial|null=null;
  let treeGlowTarget=0,treeGlowLevel=0;
  const buildWonderlandTreePath=()=>{
    const geo=geometryOverride??geometryForChapter(4);
    const plan=treePathPlan(B);
    solids.push(...plan.colliders);
    const anchors:{x:number;z:number}[]=[level.start.spawn,level.finish,
      {x:-26,z:32},{x:28,z:58},{x:-12,z:-12},{x:-29,z:12},
      // bounce pads (dressSection lane formula) stay unburied
      {x:-16,z:45.4},{x:-16,z:12.4},
      level.schematic.unlockable.grant.shrine];
    for(const s of level.sections){
      anchors.push(s.checkpoint,s.waypoint);
      for(const ph of s.phases??[])anchors.push(ph.checkpoint,ph.waypoint);
      for(const pl of s.placements)anchors.push(pl);
    }
    const gateZs=level.sections.slice(0,-1).map((s,i)=>
      gateZBetween(s,level.sections[i+1]!));
    const interior=interiorForest({route:geo.route,
      flanks:geo.flanks.map(f=>f.points),
      bridges:geo.bridges.map(br=>br.points),walls:geo.walls,
      anchors,gateZs,bounds:B});
    for(const t of interior){
      const gy=terrain(t.x,t.z);
      solids.push(t.kind==='hedge'
        ?solid(t.x,t.z,2.7,2.7,gy-1,gy+t.height+1,'cover')
        :solid(t.x,t.z,1.7,1.7,gy-1,gy+t.height+1,'prop'));
    }
    // Canopy-tunnel trees astride the route (offset ±7.5 m,
    // alternating sides): the path reads as a tunnel through
    // forest, widest where the route goes. Same clearance rules
    // as the interior forest; skipped on the west deck wing and
    // inside the castle.
    interface TunnelTree{x:number;z:number;height:number;
      canopyR:number;ry:number;lean:number}
    const tunnel:TunnelTree[]=[];
    {
      const r=rng(9025);
      let travelled=0,nextAt=14,side=1;
      for(let i=1;i<geo.route.length;i++){
        const a=geo.route[i-1]!,bb=geo.route[i]!;
        const len=Math.hypot(bb.x-a.x,bb.z-a.z);
        while(nextAt<travelled+len){
          const t=(nextAt-travelled)/len;
          const cx=a.x+(bb.x-a.x)*t,cz=a.z+(bb.z-a.z)*t;
          const cy=a.y+(bb.y-a.y)*t;
          const px=-(bb.z-a.z)/(len||1),pz=(bb.x-a.x)/(len||1);
          // 0.24.26: tunnel thinned (13→17 m), pushed out to
          // ±8.5 m and raised — canopy overhead, not in the face.
          const x=cx+px*8.5*side,z=cz+pz*8.5*side;
          side*=-1;nextAt+=17;
          if(cy>0.5||cx<-18||cz>58||cz<-36)continue;
          if(x<B.minX+3.5||x>B.maxX-3.5||z<B.minZ+3.5||z>B.maxZ-3.5)
            continue;
          if(z<-36&&x>-17&&x<17)continue;
          if(x>-6.5&&x<2&&z>-14&&z<25)continue;
          if(distToPolyline(x,z,geo.route)<5.5)continue;
          if(geo.flanks.some(f=>distToPolyline(x,z,f.points)<4))continue;
          if(geo.walls.some(w=>distToWall(x,z,w)<3.2))continue;
          if(anchors.some(an=>Math.hypot(x-an.x,z-an.z)<4.5))continue;
          if(gateZs.some(gz=>Math.abs(z-gz)<3))continue;
          if(interior.some(tr=>Math.hypot(x-tr.x,z-tr.z)<7))continue;
          // focals breathe (same clearances as interiorForest)
          if(Math.hypot(x-4.5,z-25)<11)continue;
          if(Math.hypot(x,z+18.5)<10)continue;
          tunnel.push({x,z,height:10+r()*3,canopyR:2.7+r()*0.7,
            ry:r()*Math.PI*2,lean:(r()-0.5)*0.12});
          solids.push(solid(x,z,1.7,1.7,terrain(x,z)-1,
            terrain(x,z)+11,'prop'));
        }
        travelled+=len;
      }
    }
    // --- instanced part collections ---
    interface InstItem{x:number;y:number;z:number;sx:number;sy:number;
      sz:number;ry:number;tiltX?:number;tiltZ?:number;
      color?:string;shadow:boolean}
    const parts=new Map<string,{geo:THREE.BufferGeometry;
      mat:THREE.Material;items:InstItem[];collide:boolean}>();
    const part=(name:string,geo2:THREE.BufferGeometry,
        mat:THREE.Material,collide=true)=>{
      let p=parts.get(name);
      if(!p){p={geo:geo2,mat,items:[],collide};parts.set(name,p)}
      return p.items;
    };
    // 0.24.26 low-poly upgrade: near (front/interior/tunnel)
    // instances get detail-2 displaced blobs + smooth shading;
    // far rows keep detail-1 silhouettes (same instancing, +6
    // draws, tris spent only where the player stands close).
    const displaced=(seed:number,detail=1)=>{
      const g=new THREE.IcosahedronGeometry(1,detail);
      const pos=g.attributes.position as THREE.BufferAttribute;
      const v=new THREE.Vector3();
      for(let i=0;i<pos.count;i++){
        v.fromBufferAttribute(pos,i);
        const n=1+0.13*Math.sin(v.x*3.1+seed)*Math.cos(v.z*2.6-seed)
          +0.06*Math.sin(v.y*4.3+seed*2);
        pos.setXYZ(i,v.x*n,v.y*n,v.z*n);
      }
      g.computeVertexNormals();return g;
    };
    // Tapered, root-flared, gently bent trunk (unit height, base
    // at y0): bend/flare baked in unit space, instanced scale
    // stretches it — no two rows read as straight poles.
    const trunkGeoOf=(seg:number)=>{
      const g=new THREE.CylinderGeometry(0.3,0.58,1,seg,4);
      g.translate(0,0.5,0);
      const pos=g.attributes.position as THREE.BufferAttribute;
      for(let i=0;i<pos.count;i++){
        const y=pos.getY(i);
        const flare=1+0.55*Math.exp(-y*7);
        pos.setX(i,pos.getX(i)*flare+0.14*y*y);
        pos.setZ(i,pos.getZ(i)*flare);
      }
      g.computeVertexNormals();return g;
    };
    const branchGeo=new THREE.CylinderGeometry(0.07,0.18,1,9,2);
    branchGeo.translate(0,0.5,0);
    // Lathed mushroom stem (waist + flare) and cap with a rolled
    // underside lip, so caps read solid from below, not shells.
    const stemGeoOf=(seg:number)=>new THREE.LatheGeometry(
      [[0.72,0],[0.58,0.22],[0.45,0.55],[0.47,0.82],[0.62,1]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),seg);
    const capGeoOf=(seg:number)=>new THREE.LatheGeometry(
      [[0.01,0.06],[0.5,0.02],[0.88,0.05],[1,0.17],[0.9,0.38],
       [0.62,0.55],[0.28,0.64],[0.01,0.66]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),seg);
    const ruinGeo=new RoundedBoxGeometry(1,1,1,2,0.07);
    ruinGeo.translate(0,0.5,0);
    const roseGeo=new THREE.SphereGeometry(0.17,10,8);
    const suitGeo=new THREE.PlaneGeometry(1.5,1.9);
    const barkM=std({color:'#4a2c3a',...barkPbr(2),roughness:0.95});
    const canopyM=std({color:'#ffffff',roughness:0.92,
      emissive:'#3d0a2e',emissiveIntensity:0.28});
    const hedgeM=std({color:'#ffffff',roughness:0.95,
      emissive:'#0b3520',emissiveIntensity:0.26});
    const stemM=std({color:'#ffffff',roughness:0.8});
    const capM=std({color:'#ffffff',roughness:0.55,
      emissive:PINK,emissiveIntensity:0.2});
    const ruinM=std({color:'#6e5a7a',...barkPbr(2),roughness:0.85});
    const roseM=glow(RED,0.95);
    const suitHeartM=std({map:cardTex('♥',RED),side:THREE.DoubleSide,
      roughness:0.55,emissive:'#ffffff',
      emissiveMap:cardTex('♥',RED),emissiveIntensity:0.3});
    const suitSpadeM=std({map:cardTex('♠','#1c1030'),
      side:THREE.DoubleSide,roughness:0.55,emissive:'#ffffff',
      emissiveMap:cardTex('♠','#1c1030'),emissiveIntensity:0.3});
    const canopyCols=['#9b2d6e','#7a2d9b','#b83a7a','#5e2d8b','#c44a8a'];
    const hedgeCols=['#1e6e3e','#2c8a4a','#14532d','#3aa85e'];
    const capCols=[RED,'#ff2d95','#a855f7','#e11d48'];
    const trunks=part('trunk',trunkGeoOf(12),barkM);
    const trunksFar=part('trunk-far',trunkGeoOf(8),barkM);
    const branches=part('branch',branchGeo,barkM,false);
    const canopies=part('canopy',displaced(3,2),canopyM);
    const canopiesFar=part('canopy-far',displaced(3,1),canopyM);
    const hedges=part('hedge',displaced(7,2),hedgeM);
    const hedgesFar=part('hedge-far',displaced(7,1),hedgeM);
    const stems=part('mushroom-stem',stemGeoOf(18),stemM);
    const stemsFar=part('mushroom-stem-far',stemGeoOf(12),stemM);
    const caps=part('mushroom-cap',capGeoOf(24),capM);
    const capsFar=part('mushroom-cap-far',capGeoOf(16),capM);
    // bark/stem instance tints (multiplied into material colour)
    const barkTints=['#ffffff','#e8d8f0','#cdb4d8','#f5e6da'];
    const stemTints=['#e8dcc8','#f2e4ce','#e2d2e8','#efe0c0'];
    const ruins=part('ruin',ruinGeo,ruinM);
    const roses=part('rose',roseGeo,roseM,false);
    const suitHearts=part('suit-heart',suitGeo,suitHeartM,false);
    const suitSpades=part('suit-spade',suitGeo,suitSpadeM,false);
    const rr=rng(777);
    const addTree=(x:number,z:number,height:number,canopyR:number,
        scale:number,ry:number,lean:number,shadow:boolean,
        colIdx:number)=>{
      const gy=terrain(x,z);
      (shadow?trunks:trunksFar).push({x,y:gy-0.4,z,sx:1.5*scale,
        sy:height+0.4,sz:1.5*scale,ry,tiltZ:lean,tiltX:lean*0.6,
        shadow,color:barkTints[colIdx%barkTints.length]});
      for(let k=0;k<2;k++){
        const ba=ry+k*2.4+0.7;
        branches.push({x:x+Math.sin(ba)*0.3,
          y:gy+height*(0.58+k*0.16),z:z+Math.cos(ba)*0.3,
          sx:scale,sy:2.8*scale,sz:scale,ry:ba,
          tiltZ:0.75,shadow:false});
      }
      (shadow?canopies:canopiesFar).push(
        {x:x+lean*height*0.7,y:gy+height+canopyR*0.42,z,
        sx:canopyR,sy:canopyR*0.78,sz:canopyR,ry,shadow,
        color:canopyCols[colIdx%canopyCols.length]});
      (shadow?canopies:canopiesFar).push(
        {x:x-canopyR*0.55,y:gy+height*0.82,
        z:z+canopyR*0.4,sx:canopyR*0.62,sy:canopyR*0.5,
        sz:canopyR*0.62,ry:ry+1.3,shadow,
        color:canopyCols[(colIdx+2)%canopyCols.length]});
    };
    const addHedge=(x:number,z:number,height:number,canopyR:number,
        scale:number,ry:number,shadow:boolean,colIdx:number,
        suit:'heart'|'spade'|null,faceRy:number)=>{
      const gy=terrain(x,z);
      (shadow?hedges:hedgesFar).push(
        {x,y:gy+height*0.52,z,sx:canopyR,sy:height*0.62,
        sz:canopyR,ry,shadow:false, // canopy above casts the shadow
        color:hedgeCols[colIdx%hedgeCols.length]});
      // canopy ball on top: the forest wall stays continuous
      // overhead even where the hedge itself is garden height.
      (shadow?canopies:canopiesFar).push(
        {x,y:gy+height+canopyR*0.55,z,sx:canopyR*0.95,
        sy:canopyR*0.72,sz:canopyR*0.95,ry:ry+0.6,shadow,
        color:canopyCols[(colIdx+1)%canopyCols.length]});
      if(suit){
        const ix=Math.sin(faceRy),iz=Math.cos(faceRy);
        (suit==='heart'?suitHearts:suitSpades).push({
          x:x+ix*canopyR*1.2,y:gy+2.7,z:z+iz*canopyR*1.2,
          sx:scale,sy:scale,sz:1,ry:faceRy,shadow:false});
      }
      void scale;
    };
    const addMushroom=(x:number,z:number,height:number,
        canopyR:number,scale:number,ry:number,shadow:boolean,
        colIdx:number)=>{
      const gy=terrain(x,z);
      (shadow?stems:stemsFar).push({x,y:gy-0.3,z,sx:1.35*scale,
        sy:height+0.3,sz:1.35*scale,ry,tiltZ:(rr()-0.5)*0.08,
        shadow:false,color:stemTints[colIdx%stemTints.length]});
      (shadow?caps:capsFar).push({x,y:gy+height,z,sx:canopyR,
        sy:canopyR*0.94,sz:canopyR,ry,shadow:false,
        color:capCols[colIdx%capCols.length]});
      (shadow?canopies:canopiesFar).push(
        {x:x+canopyR*0.7,y:gy+height+canopyR*0.85,
        z:z-canopyR*0.4,sx:canopyR*0.7,sy:canopyR*0.52,
        sz:canopyR*0.7,ry:ry+2,shadow,
        color:canopyCols[(colIdx+3)%canopyCols.length]});
    };
    const addRoseThicket=(p:PerimeterProp,colIdx:number)=>{
      const gy=terrain(p.x,p.z),shadow=p.row===0;
      (shadow?hedges:hedgesFar).push(
        {x:p.x,y:gy+1.15,z:p.z,sx:p.canopyR,sy:1.5,
        sz:p.canopyR,ry:p.ry,shadow:false,
        color:hedgeCols[colIdx%hedgeCols.length]});
      // arching canes + canopy above: thicket, not a lawn ornament
      (shadow?canopies:canopiesFar).push(
        {x:p.x,y:gy+p.height+2.2,z:p.z,
        sx:p.canopyR*1.05,sy:p.canopyR*0.7,sz:p.canopyR*1.05,
        ry:p.ry+0.4,shadow,
        color:canopyCols[(colIdx+4)%canopyCols.length]});
      if(p.row<2)for(let k=0;k<5;k++){
        const a=rr()*Math.PI*2,rad=p.canopyR*(0.55+rr()*0.4);
        roses.push({x:p.x+Math.cos(a)*rad,
          y:gy+0.8+rr()*1.6,z:p.z+Math.sin(a)*rad,
          sx:1,sy:1,sz:1,ry:0,shadow:false});
      }
    };
    const addRuin=(p:PerimeterProp,colIdx:number)=>{
      const gy=terrain(p.x,p.z),shadow=p.row===0;
      ruins.push({x:p.x,y:gy-0.4,z:p.z,sx:2.3*p.scale,
        sy:p.height+0.4,sz:1.7*p.scale,ry:p.faceRy,shadow:false});
      ruins.push({x:p.x,y:gy+p.height,z:p.z,sx:2.8*p.scale,sy:0.55,
        sz:2.1*p.scale,ry:p.faceRy,shadow:false});
      // ivy/hedge cap + canopy behind: ruins grow out of the forest
      (shadow?hedges:hedgesFar).push(
        {x:p.x,y:gy+p.height+0.75,z:p.z,sx:p.canopyR*0.8,
        sy:0.8,sz:p.canopyR*0.8,ry:p.ry,shadow:false,
        color:hedgeCols[colIdx%hedgeCols.length]});
      (shadow?canopies:canopiesFar).push(
        {x:p.x,y:gy+p.height+2.6,z:p.z,
        sx:p.canopyR*1.15,sy:p.canopyR*0.8,sz:p.canopyR*1.15,
        ry:p.ry+1,shadow,
        color:canopyCols[colIdx%canopyCols.length]});
    };
    plan.props.forEach((p,i)=>{
      const shadow=p.row===0;
      if(p.kind==='tree')addTree(p.x,p.z,p.height,p.canopyR,p.scale,
        p.ry,p.lean,shadow,i);
      else if(p.kind==='hedge')addHedge(p.x,p.z,p.height,p.canopyR,
        p.scale,p.ry,shadow,i,p.row===0?p.suit:null,p.faceRy);
      else if(p.kind==='mushroom')addMushroom(p.x,p.z,p.height,
        p.canopyR,p.scale,p.ry,shadow,i);
      else if(p.kind==='rose')addRoseThicket(p,i);
      else addRuin(p,i);
    });
    interior.forEach((t,i)=>{
      if(t.kind==='tree')addTree(t.x,t.z,t.height,t.canopyR,1,t.ry,
        t.lean,true,i+11);
      else if(t.kind==='mushroom')addMushroom(t.x,t.z,t.height,
        t.canopyR,1,t.ry,true,i+11);
      else addHedge(t.x,t.z,t.height,t.canopyR,1,t.ry,true,i+11,
        t.suit,t.faceRy);
    });
    tunnel.forEach((t,i)=>addTree(t.x,t.z,t.height,t.canopyR,1.05,
      t.ry,t.lean,true,i+31));
    // --- checker path tiles (route + flanks): the readable trail
    // through the forest. Instanced, alternating cream/violet. ---
    const tileItems:InstItem[]=[];
    const samplePath=(pts:readonly {x:number;z:number;y:number}[],
        spacing:number,offsets:number[],size:number)=>{
      let travelled=0,nextAt=0,idx=0;
      for(let i=1;i<pts.length;i++){
        const a=pts[i-1]!,bb=pts[i]!;
        const len=Math.hypot(bb.x-a.x,bb.z-a.z);
        while(nextAt<travelled+len){
          const t=(nextAt-travelled)/(len||1);
          const cx=a.x+(bb.x-a.x)*t,cz=a.z+(bb.z-a.z)*t;
          const cy=a.y+(bb.y-a.y)*t;
          nextAt+=spacing;idx++;
          if(cy>1.2)continue; // decks keep their own floor read
          if(cz<-38&&Math.abs(cx)<15.5)continue; // castle interior
          if(cz>-34.5&&cz<-29.5&&Math.abs(cx)<16)continue; // moat
          const px=-(bb.z-a.z)/(len||1),pz=(bb.x-a.x)/(len||1);
          const ry=Math.atan2(bb.x-a.x,bb.z-a.z);
          offsets.forEach((off,oi)=>{
            const x=cx+px*off,z=cz+pz*off;
            // 0.24.26: deck-approach route heights left tiles
            // floating ~1 m over terrain; skip those samples.
            if(cy>terrain(x,z)+0.35)return;
            tileItems.push({x,y:Math.max(terrain(x,z),cy)+0.1,z,
              sx:size,sy:0.12,sz:size,ry,shadow:false,
              color:(idx+oi)%2?'#2a0a2e':'#f5e6f0'});
          });
        }
        travelled+=len;
      }
    };
    samplePath(geo.route,1.75,[-0.88,0.88],1.7);
    for(const flank of geo.flanks)
      samplePath(flank.points,2.1,[0],1.45);
    parts.set('checker-path',{geo:new THREE.BoxGeometry(1,1,1),
      mat:std({color:'#ffffff',roughness:0.5,metalness:0.08}),
      items:tileItems,collide:false});
    // --- emit instanced meshes (shadow split = guardrail) ---
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),
      e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3(),
      col=new THREE.Color();
    for(const [name,p] of parts){
      for(const shadow of[true,false]){
        const items=p.items.filter(it=>it.shadow===shadow);
        if(!items.length)continue;
        const inst=new THREE.InstancedMesh(p.geo,p.mat,items.length);
        inst.name=`treepath-${name}${shadow?'-front':''}`;
        items.forEach((it,i)=>{
          e.set(it.tiltX??0,it.ry,it.tiltZ??0);q.setFromEuler(e);
          v.set(it.x,it.y,it.z);sc.set(it.sx,it.sy,it.sz);
          m4.compose(v,q,sc);inst.setMatrixAt(i,m4);
          if(it.color)inst.setColorAt(i,col.set(it.color));
        });
        inst.instanceMatrix.needsUpdate=true;
        if(inst.instanceColor)inst.instanceColor.needsUpdate=true;
        inst.castShadow=shadow;inst.receiveShadow=true;
        scene.add(inst);
        if(p.collide)colliders.push(inst);
      }
    }
    // --- monumental focal arches ---
    const capMatArch=std({color:RED,roughness:0.6,emissive:PINK,
      emissiveIntensity:0.3});
    { // Giant Mushroom Arch astride the route into the Tea Party
      const cx=4.5,cz=25;
      for(const [sx,sz] of [[7.8,21.3],[1.2,28.8]] as const){
        // 0.24.26 (Chris circled these): stems ~30% slimmer with
        // a waist curve, 28-seg smooth lathe — arch reads as two
        // elegant stems, not two crowded pillars.
        const stem=latheMesh([[0.84,0],[0.64,2.2],[0.5,4.6],
          [0.54,6.8],[0.74,8.2]],
          std({color:'#e8dcc8',roughness:0.8}),
          sx,terrain(sx,sz)-0.3,sz,28);
        stem.name='ch4-mushroom-arch-stem';
        solids.push(solid(sx,sz,2,2,terrain(sx,sz)-1,
          terrain(sx,sz)+8.2,'prop'));
      }
      const cap=blob(5.0,capMatArch,cx,9.3,cz,5,0.4);
      cap.name='ch4-mushroom-arch';
      const spotM=std({color:'#fff6ec',roughness:0.8});
      for(let i=0;i<9;i++){
        const a=i*2.4,rad=1.3+(i%3)*1.4;
        const spot=new THREE.Mesh(new THREE.SphereGeometry(0.42,14,10),
          spotM);
        spot.scale.y=0.5;
        spot.position.set(cx+Math.cos(a)*rad,
          9.3+Math.sqrt(Math.max(0,5.0*5.0-rad*rad))*0.38,
          cz+Math.sin(a)*rad);
        scene.add(spot);
      }
    }
    { // Castle Vista Arch: twisted trees + rose garland framing
      // the divider gate, drawbridge and castle beyond.
      for(const sx of[-7.5,7.5]){
        const trunk=latheMesh([[0.86,0],[0.62,2.6],[0.47,5.4],
          [0.44,8],[0.6,10.2]],barkM,sx,terrain(sx,-18.5)-0.3,-18.5,28);
        trunk.rotation.z=sx<0?-0.14:0.14;
        trunk.name='ch4-castle-vista-arch';
        solids.push(solid(sx,-18.5,1.9,1.9,terrain(sx,-18.5)-1,
          terrain(sx,-18.5)+10,'prop'));
        blob(3.4,std({color:'#7a1c5e',roughness:0.92,
          emissive:'#3d0a2e',emissiveIntensity:0.35}),
          sx*0.72,11.2,-18.5,sx,0.72);
      }
      blob(3.8,std({color:'#5e1c7a',roughness:0.92,
        emissive:'#3d0a2e',emissiveIntensity:0.35}),0,12.6,-18.5,9,0.66);
      const garland=new THREE.Mesh(
        new THREE.TorusGeometry(7.5,0.2,8,36,Math.PI),
        std({color:'#14532d',roughness:0.95}));
      garland.position.set(0,1.2,-18.5);garland.scale.y=1.28;
      scene.add(garland); // decor: no shadow draw
      for(let i=0;i<=12;i++){
        const a=i/12*Math.PI;
        const rose=new THREE.Mesh(new THREE.SphereGeometry(0.3,12,10),
          glow(i%2?RED:PINK,1.1));
        rose.position.set(Math.cos(a)*7.5,1.2+Math.sin(a)*9.6,-18.5);
        scene.add(rose);
      }
    }
    { // West-wing giant mushroom cluster (focal + cover, north of
      // the z6 divider so the wing fight has a landmark).
      for(const [mx,mz,mh,mr] of [[-27,2,7.5,3.4],[-24,-4,6,2.8],
          [-29,-10,8.5,3.8]] as const){
        latheMesh([[0.78,0],[0.58,1.8],[0.46,mh*0.6],[0.54,mh]],
          std({color:'#e8dcc8',roughness:0.8}),
          mx,terrain(mx,mz)-0.3,mz,24);
        const cap=new THREE.Mesh(
          new THREE.SphereGeometry(mr,28,16,0,Math.PI*2,0,Math.PI/2),
          capMatArch);
        cap.position.set(mx,terrain(mx,mz)+mh,mz);
        cap.scale.y=0.62;cap.castShadow=true;scene.add(cap);
        cap.name='ch4-west-mushroom-cluster';
        solids.push(solid(mx,mz,1.9,1.9,terrain(mx,mz)-1,
          terrain(mx,mz)+mh,'prop'));
      }
    }
    // --- ground glow band inside the edge (brightens on approach;
    // north segment splits around the castle footprint) ---
    {
      const segs:[number,number,number,number][]=[
        [B.minX+1.25,B.minZ,B.minX+1.25,B.maxZ],
        [B.maxX-1.25,B.minZ,B.maxX-1.25,B.maxZ],
        [B.minX,B.maxZ-1.25,B.maxX,B.maxZ-1.25],
        [B.minX,B.minZ+1.25,-16,B.minZ+1.25],
        [16,B.minZ+1.25,B.maxX,B.minZ+1.25],
      ];
      const positions:number[]=[],indices:number[]=[];
      let vi=0;
      for(const [ax,az,bx,bz] of segs){
        const len=Math.hypot(bx-ax,bz-az);
        const px=-(bz-az)/len,pz=(bx-ax)/len;
        const steps=Math.max(2,Math.round(len/4));
        for(let i=0;i<=steps;i++){
          const t=i/steps,cx=ax+(bx-ax)*t,cz=az+(bz-az)*t;
          for(const off of[-1.25,1.25]){
            const x=cx+px*off,z=cz+pz*off;
            positions.push(x,terrain(x,z)+0.09,z);
          }
          if(i>0){
            const a0=vi+(i-1)*2;
            indices.push(a0,a0+1,a0+2,a0+1,a0+3,a0+2);
          }
        }
        vi+=(steps+1)*2;
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',
        new THREE.Float32BufferAttribute(positions,3));
      g.setIndex(indices);
      treeGlowMat=new THREE.MeshBasicMaterial({color:PINK,
        transparent:true,opacity:0.06,blending:THREE.AdditiveBlending,
        depthWrite:false,side:THREE.DoubleSide});
      const band=new THREE.Mesh(g,treeGlowMat);
      band.name='treepath-glow-band';band.renderOrder=2;
      scene.add(band);
    }
    treeBoundary={
      pushbackAt:(x,z)=>treePathPushback(B,x,z),
      setGlow:(intensity)=>{treeGlowTarget=intensity},
      stats:{props:plan.props.length,
        front:plan.props.filter(p=>p.row===0).length,
        mid:plan.props.filter(p=>p.row===1).length,
        back:plan.props.filter(p=>p.row===2).length,
        colliders:plan.colliders.length,
        interiorTrees:interior.length+tunnel.length},
    };
  };

  // --- terrain mesh (displaced by the same fn that grounds everyone) ---
  {
    const spanZ=B.maxZ-B.minZ,midZ=(B.minZ+B.maxZ)/2;
    const geo=new THREE.PlaneGeometry(spanX+10,spanZ+18,
      Math.min(160,Math.max(64,Math.round(spanX))),152);
    geo.rotateX(-Math.PI/2);
    const posA=geo.attributes.position as THREE.BufferAttribute;
    const colors=new Float32Array(posA.count*3);
    const cA=new THREE.Color(kit.groundA),cB=new THREE.Color(kit.groundB),
      cSand=new THREE.Color('#8a6a3a'),tmp=new THREE.Color();
    const rz=RIVER_Z[theme]??-999;
    for(let i=0;i<posA.count;i++){
      const x=posA.getX(i)+midX,z=posA.getZ(i)+midZ;posA.setX(i,x);
      posA.setZ(i,z);
      const h=terrain(x,z);posA.setY(i,h);
      tmp.copy(cB).lerp(cA,Math.min(1,Math.max(0,(h+0.6)/2.6)));
      // 0.24.25: ground checker calmed (bigger cells, lower
      // contrast) so the checker PATH tiles carry the readability
      // and the forest floor reads as forest floor.
      if(theme==='wonderland'&&((Math.floor(x/4.5)+Math.floor(z/4.5))%2===0))
        tmp.lerp(new THREE.Color('#e8d8ee'),0.16);
      if(Math.abs(z-rz)<RIVER_HALF+1.6)tmp.lerp(cSand,0.55);
      colors[i*3]=tmp.r;colors[i*3+1]=tmp.g;colors[i*3+2]=tmp.b;
    }
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    if(terrainOverride){
      const weights0=new Float32Array(posA.count*4),weight4=new Float32Array(posA.count);
      for(let i=0;i<posA.count;i++){
        const x=posA.getX(i),z=posA.getZ(i),weights=sampleWorldXTerrainWeights(terrainOverride,x,z);
        for(let layer=0;layer<4;layer++)weights0[i*4+layer]=weights[layer]??0;
        weight4[i]=weights[4]??0;
      }
      geo.setAttribute('wxWeights0',new THREE.BufferAttribute(weights0,4));
      geo.setAttribute('wxWeight4',new THREE.BufferAttribute(weight4,1));
    }
    geo.computeVertexNormals();
    const groundTex=theme==='clock'?plateTex('#ffffff',14)
      :theme==='void'||theme==='monolith'?codeTex(10)
      :theme==='burrow'||theme==='weave'?mossTex('#ffffff',12)
      :checkerTex(6); // wonderland: calmer ground, path tiles pop
    const groundMaterial=std({vertexColors:true,map:groundTex,
      roughness:0.92,metalness:theme==='clock'?0.35:0.05});
    if(terrainOverride){
      const layerMaterials=terrainOverride.materials.slice(0,5),loader=new THREE.TextureLoader();
      const textures=Array.from({length:5},(_,index)=>{
        const source=layerMaterials[index]?.textureDataUrl??(index===0?terrainOverride.textureDataUrl:undefined);
        if(!source)return null;
        const texture=loader.load(source);texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;return texture;
      });
      groundMaterial.onBeforeCompile=shader=>{
        const rotation=THREE.MathUtils.degToRad(terrainOverride.uvRotation??0),cos=Math.cos(rotation),sin=Math.sin(rotation);
        shader.uniforms.worldxUvCos={value:cos};
        shader.uniforms.worldxUvSin={value:sin};
        shader.uniforms.worldxUvOffset={value:new THREE.Vector2(terrainOverride.uvOffsetX??0,terrainOverride.uvOffsetY??0)};
        for(let index=0;index<5;index++){
          const material=layerMaterials[index],scale=Math.max(.1,Number(material?.uvScale??terrainOverride.uvScale??4));
          shader.uniforms['worldxMap'+index]={value:textures[index]??groundTex};
          shader.uniforms['worldxColor'+index]={value:new THREE.Color(material?.color??'#ffffff')};
          shader.uniforms['worldxHasMap'+index]={value:textures[index]?1:0};
          shader.uniforms['worldxUvScale'+index]={value:new THREE.Vector2((spanX+10)/scale,(spanZ+18)/scale)};
        }
        shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
attribute vec4 wxWeights0;
attribute float wxWeight4;
varying vec4 vWorldXWeights0;
varying float vWorldXWeight4;
varying vec2 vWorldXUv;`);
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
vWorldXWeights0=wxWeights0;
vWorldXWeight4=wxWeight4;
vWorldXUv=uv;`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D worldxMap0;
uniform sampler2D worldxMap1;
uniform sampler2D worldxMap2;
uniform sampler2D worldxMap3;
uniform sampler2D worldxMap4;
uniform vec3 worldxColor0;
uniform vec3 worldxColor1;
uniform vec3 worldxColor2;
uniform vec3 worldxColor3;
uniform vec3 worldxColor4;
uniform float worldxHasMap0;
uniform float worldxHasMap1;
uniform float worldxHasMap2;
uniform float worldxHasMap3;
uniform float worldxHasMap4;
uniform vec2 worldxUvScale0;
uniform vec2 worldxUvScale1;
uniform vec2 worldxUvScale2;
uniform vec2 worldxUvScale3;
uniform vec2 worldxUvScale4;
uniform float worldxUvCos;
uniform float worldxUvSin;
uniform vec2 worldxUvOffset;
varying vec4 vWorldXWeights0;
varying float vWorldXWeight4;
varying vec2 vWorldXUv;`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
vec4 worldxWeights=vWorldXWeights0;
float worldxTotal=max(dot(worldxWeights,vec4(1.0))+vWorldXWeight4,0.0001);
vec2 worldxCentered=vWorldXUv-vec2(0.5);
vec2 worldxUv=vec2(worldxCentered.x*worldxUvCos-worldxCentered.y*worldxUvSin,worldxCentered.x*worldxUvSin+worldxCentered.y*worldxUvCos)+vec2(0.5)+worldxUvOffset;
vec3 worldxLayer0=mix(worldxColor0,texture2D(worldxMap0,worldxUv*worldxUvScale0).rgb,worldxHasMap0);
vec3 worldxLayer1=mix(worldxColor1,texture2D(worldxMap1,worldxUv*worldxUvScale1).rgb,worldxHasMap1);
vec3 worldxLayer2=mix(worldxColor2,texture2D(worldxMap2,worldxUv*worldxUvScale2).rgb,worldxHasMap2);
vec3 worldxLayer3=mix(worldxColor3,texture2D(worldxMap3,worldxUv*worldxUvScale3).rgb,worldxHasMap3);
vec3 worldxLayer4=mix(worldxColor4,texture2D(worldxMap4,worldxUv*worldxUvScale4).rgb,worldxHasMap4);
diffuseColor.rgb=(worldxLayer0*worldxWeights.x+worldxLayer1*worldxWeights.y+worldxLayer2*worldxWeights.z+worldxLayer3*worldxWeights.w+worldxLayer4*vWorldXWeight4)/worldxTotal;`);
      };
      groundMaterial.customProgramCacheKey=()=>`worldx-terrain-five-layer-${layerMaterials.length}`;
    }
    const ground=new THREE.Mesh(geo,groundMaterial);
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
  // Perimeter: Ch.4 gets the Tree Path forest (0.24.25); every
  // other chapter keeps the slab side + end walls with trim caps.
  if(isTreePath)buildWonderlandTreePath();
  else{
    for(const side of[-1,1]){
      const wx=side<0?B.minX-1.6:B.maxX+1.6;
      for(let z=B.maxZ-2;z>=B.minZ;z-=8){
        box(1.4,16,8.2,matWall,wx,7.6,z-4);
        box(1.6,0.4,8.2,side<0?matTrimA:matTrimB,wx,15.8,z-4,
          {solid:false,collide:false});
      }
    }
    box(spanX+6,8,1.4,matWall,midX,3.6,B.maxZ+2.4);
    box(spanX+6,9,1.4,matWall,midX,4.1,B.minZ-2.4);
  }
  box(9,1,1,matCyan,0,6.2,level.start.z,{solid:false,collide:false});

  // --- river + bridge + stepping stones ---
  const riverZ=RIVER_Z[theme];
  let waterRig:WaterRig|null=null;
  const hasMonument=level.sections.some(sec=>sec.kind==='monument');
  if(riverZ!==null){
    waterRig=createWater({deep:theme==='void'?'#03101f':'#0a2a3d',
      shallow:theme==='void'?'#0a3a5e':'#14506e',
      glyph:theme==='void'?CYAN:'#7dd3fc',
      glyphDensity:theme==='void'?1.2:0.35,flow:0.4,
      sizeX:spanX+6,sizeZ:RIVER_HALF*2+1.2,centerZ:riverZ});
    const water=new THREE.Mesh(new THREE.PlaneGeometry(spanX+6,RIVER_HALF*2+1.2),
      waterRig.material);
    water.rotation.x=-Math.PI/2;water.position.set(midX,WATER_Y,riverZ);
    scene.add(water);
    // plank bridge on the route spine (x≈0) + rails (monument chapters
    // cross inside the monument instead — no bridge shortcut)
    for(let i=0;!hasMonument&&i<7;i++)
      box(3.6,0.22,1.15,theme==='clock'?matBrass:matCover,0,0.12,
        riverZ-3.6+i*1.2,{solid:'platform'});
    for(const sx of hasMonument?[]:[-1.9,1.9]){
      box(0.18,0.9,8.6,matDark,sx,0.65,riverZ,{solid:'cover'});
      box(0.24,0.14,8.6,matTrimB,sx,1.14,riverZ,{solid:false,collide:false});
    }
    const r=rng(level.chapter*7);
    for(let i=0;i<16;i++){ // bank rocks
      const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(0.4+r()*0.7),
        matDark);
      const side=i%2?1:-1;
      rock.position.set(midX+(r()-0.5)*(spanX-4),terrain(0,riverZ+side*(RIVER_HALF+1))+0.2,
        riverZ+side*(RIVER_HALF+0.8+r()*1.4));
      rock.rotation.set(r()*3,r()*3,r()*3);
      rock.castShadow=rock.receiveShadow=true;scene.add(rock);
    }
  }

  // --- destructibles: shoot the stem, the cap falls (A4) ---
  const destructibles:DestructibleState[]=[];
  const fallAnims:{pivot:THREE.Group;state:DestructibleState;t:number;
    dirX:number;dirZ:number}[]=[];
  // 0.24 mushroom damage looks: crack stages + lean + squash as HP
  // drops, full crack + spore burst when it falls/destroys.
  const damageVisuals=new Map<string,{pivot:THREE.Group;
    cracks:THREE.Group;cap:THREE.Object3D;lean:number}>();
  const applyDamageLook=(state:DestructibleState)=>{
    const v=damageVisuals.get(state.id); if(!v)return;
    const frac=state.fallen?0:Math.max(0,state.hp/state.maxHp);
    const stage=frac>0.75?0:frac>0.5?1:frac>0.25?2:3;
    v.cracks.children.forEach((c,i)=>{c.visible=i<stage*3});
    if(!state.fallen){
      v.pivot.rotation.z=v.lean*(1-frac)*0.16;
      v.pivot.scale.y=1-(1-frac)*0.14;
      v.cap.rotation.z=(1-frac)*0.22;
    }
  };
  const addDestructible=(x:number,z:number,sectionIdx:number)=>{
    const id=`dest-${level.chapter}-${destructibles.length}`;
    const state=makeDestructible(id,x,z,70);
    destructibles.push(state);
    const baseY=terrain(x,z);
    const pivot=new THREE.Group();pivot.position.set(x,baseY,z);scene.add(pivot);
    const stemMat=theme==='burrow'||theme==='wonderland'
      ?std({color:'#e8dcc8',roughness:0.85})
      :theme==='clock'?matBrass
      :theme==='weave'?std({color:'#6e4a2c',roughness:0.8})
      :std({color:'#2a1650',roughness:0.35,metalness:0.6});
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
    }else if(theme==='weave'){
      const spool=new THREE.Group();
      const barrel=new THREE.Mesh(new THREE.CylinderGeometry(1.35,1.35,1.7,22),
        std({color:'#4a2c7a',roughness:0.6,emissive:PINK,
          emissiveIntensity:0.35}));
      barrel.rotation.z=Math.PI/2;barrel.castShadow=true;spool.add(barrel);
      for(const sx of[-0.95,0.95]){
        const flange=new THREE.Mesh(new THREE.CylinderGeometry(1.8,1.8,0.28,24),
          std({color:'#6e4a2c',roughness:0.8}));
        flange.rotation.z=Math.PI/2;flange.position.x=sx;
        flange.castShadow=true;spool.add(flange);
      }
      cap=spool;spinners.push(spool);
    }else if(theme==='void'||theme==='monolith'){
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
    if(theme==='wonderland'){
      // Asset pack 0.1.3 mushroom LOD1 replaces procedural stem/cap;
      // pivot fall + weak-band collider + solid stay (gameplay same).
      void assets.loadTerrain('wonderland-mushroom').then(({group,source})=>{
        if(source!=='glb')return;
        stem.visible=false;band.visible=false;cap.visible=false;
        group.traverse(o=>{if(o instanceof THREE.Mesh){
          o.castShadow=true;o.userData.destructibleId=id;
          colliders.push(o)}});
        pivot.add(group);
      }).catch(()=>{/* procedural mushroom stays */});
    }
    { // crack decals: dark jagged slashes on stem + cap (staged)
      const cracks=new THREE.Group(); cracks.name='damage-cracks';
      const crackM=std({color:'#1a0d08',roughness:1});
      for(let i=0;i<9;i++){
        const a=i*2.4, yy=0.7+(i%3)*1.15;
        const slash=new THREE.Mesh(
          new THREE.BoxGeometry(0.05,0.75,0.03),crackM);
        slash.position.set(Math.cos(a)*0.5,yy,Math.sin(a)*0.5);
        slash.rotation.set(0,-a+Math.PI/2,0.5+(i%2)*0.5);
        slash.visible=false; cracks.add(slash);
      }
      pivot.add(cracks);
      damageVisuals.set(id,{pivot,cracks,cap,
        lean:(destructibles.length%2?1:-1)});
    }
    const wp=level.sections[sectionIdx]!.waypoint;
    const dx=wp.x-x,dz=wp.z-z,dl=Math.hypot(dx,dz)||1;
    fallAnims.push({pivot,state,t:0,dirX:dx/dl,dirZ:dz/dl});
    return state;
  };

  // --- Pass 5 interactables: barrels/crystal/cover/hanging/switch on
  // the same destructibleId contract as the pillars above. ---
  const palette:PropPalette={body:matCover,dark:matDark,
    glow:matTrimA,accent:matTrimB};
  const blastFx=makeBlastFx(scene);
  const propGroups=new Map<string,THREE.Group>();
  const propAnims:{group:THREE.Group;kind:DestructibleKind;t:number;
    fromY:number;toY:number;state:DestructibleState}[]=[];
  const bouncePads:{x:number;y:number;z:number;liftVel:number}[]=[];
  const bounceVolumes:Volume[]=[];
  const pickupStates:PickupState[]=[];
  const scultaPlacements:ScultaPlacement[]=[];
  const addInteractable=(kind:Exclude<DestructibleKind,'pillar'>,
      x:number,z:number,opts:{ry?:number;y?:number;linkedId?:string}={})=>{
    const id=`dest-${level.chapter}-${kind}-${destructibles.length}`;
    const baseY=opts.y??terrain(x,z);
    const state=makeDestructible(id,x,z,undefined,
      {kind,y:baseY,linkedId:opts.linkedId});
    destructibles.push(state);
    const group=interactableProp(kind,palette);
    group.position.set(x,baseY,z);group.rotation.y=opts.ry??0;
    scene.add(group);propGroups.set(id,group);
    group.traverse(o=>{
      if((o as THREE.Mesh).isMesh){
        o.userData.destructibleId=id;colliders.push(o);
      }
    });
    if(kind==='hanging'){
      solids.push(solid(x,z,1.5,1.5,baseY-0.75,baseY+0.75,
        'destructible',id));
    }else{
      const dims=kind==='cover'?[3.4,0.9,1.5]:kind==='crystal'
        ?[1.3,1.3,2.1]:kind==='switch'?[0.8,0.8,1.9]:[1.15,1.15,1.3];
      const ry=opts.ry??0;
      const ew=Math.abs(Math.cos(ry))*dims[0]!
        +Math.abs(Math.sin(ry))*dims[1]!;
      const ed=Math.abs(Math.sin(ry))*dims[0]!
        +Math.abs(Math.cos(ry))*dims[1]!;
      solids.push(solid(x,z,ew,ed,baseY,baseY+dims[2]!,
        kind==='cover'?'cover':'destructible',id));
    }
    return state;
  };
  const onPropFall=(state:DestructibleState)=>{
    const si=solids.findIndex(s=>s.id===state.id);
    if(si>=0)solids.splice(si,1);
    const group=propGroups.get(state.id);
    if(state.kind==='barrel'||state.kind==='crystal'){
      if(group)group.visible=false;
      blastFx.burst(state.x,state.y+1.1,state.z,state.fallRadius,
        state.kind==='crystal'?CYAN:'#ffc440');
    }else if(state.kind==='cover'&&group){
      propAnims.push({group,kind:state.kind,t:0,
        fromY:group.position.y,toY:group.position.y-0.55,state});
    }else if(state.kind==='hanging'&&group){
      propAnims.push({group,kind:state.kind,t:0,
        fromY:group.position.y,toY:terrain(state.x,state.z)+0.75,state});
    }else if(state.kind==='switch'&&group){
      const orb=group.children[group.children.length-1] as THREE.Mesh;
      orb.material=glow('#78ffaa',1.8);
      blastFx.burst(state.x,state.y+1.7,state.z,1.8,'#78ffaa');
    }
  };
  let nonMonumentOrdinal=0;

  // --- section dressing: decks+stairs, cover, gates, beacons, props ---
  const gates:{mesh:THREE.Mesh;solidRef:SolidBox;openAfter?:number}[]=[];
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

  // =======================================================================
  // 0.9 MONUMENTS (Phase 2): Ch.1 Gearheart Clocktower interior climb +
  // Ch.2 Codefall Lake / Matrix Waterfall. Bespoke geometry on the shared
  // framework: moving platforms (gear lifts, pendulum bridge, de-rez
  // shards), hazard/water volumes, shootable bell, summit pylon.
  // =======================================================================
  const monumentPlatforms:MovingPlatformDef[]=[];
  const monumentVolumes:Volume[]=[];
  const monumentAnims:((dt:number,t:number)=>void)[]=[];
  // 0.24.3 tea-party mad turn: Game fires this at the wave-2
  // cutscene; the Ch.4 block below wires it to the table clips
  // (queued if the GLB is still loading).
  let teaPartyMadTrigger:(()=>void)|null=null;
  // 0.24.18 castle gate: resetObjectives drops the modeled bars
  // (gate_bars_drop) via this hook, wired when the exterior shell
  // loads; null in the procedural fallback (bars lerp by phase).
  let castleGateDrop:(()=>void)|null=null;
  // 0.24.28 drawbridge: resetObjectives raises the modeled deck
  // via this hook (drawbridge_raise), wired on shell load.
  let castleBridgeRaise:(()=>void)|null=null;
  let monumentWater:WaterRig|null=null;
  let monumentPhaseVisual=0;
  const objectiveMeshes:{key:string;mesh:THREE.Object3D;
    solidRef?:SolidBox}[]=[];
  let bellSwing=0,bellStrikesVisual=0;
  // Internal monument gate solids, restored on section reset (0.18.2
  // audit: death reset counters but left gates open/targets gone).
  let bellGateSolidRef:SolidBox|null=null;
  let castleGateSolidRef:SolidBox|null=null;
  const gateBars:THREE.Mesh[]=[];
  const fallsHalves:THREE.Mesh[]=[];
  const gearMesh=(r:number,m:THREE.Material)=>{
    const g=new THREE.Group();
    const rim=new THREE.Mesh(new THREE.TorusGeometry(r,r*0.18,10,28),m);
    rim.castShadow=true;g.add(rim);
    for(let k=0;k<4;k++){
      const spoke=new THREE.Mesh(
        new THREE.CapsuleGeometry(r*0.07,r*1.7,5,12),m);
      spoke.rotation.z=k*Math.PI/4;g.add(spoke);
    }
    const hub=new THREE.Mesh(new THREE.SphereGeometry(r*0.22,14,12),
      glow(PINK,1.5));
    g.add(hub);
    return g;
  };

  const buildClocktowerMonument=()=>{
    // tower shell: side walls, south door, north wall with upper exit
    for(const sx of[-11,11])box(1.2,13,52,matWall,sx,6.5,0);
    for(const sx of[-6.5,6.5]){
      box(9,13,1.2,matWall,sx,6.5,26);       // south wall + door gap
      box(9,13,1.2,matWall,sx,6.5,-26);      // north wall
    }
    box(4,8,1.2,matWall,0,9,26);             // south lintel (door h=5)
    box(4,8.4,1.2,matWall,0,4.2,-26);        // north centre below deck
    box(4,2,1.2,matWall,0,12,-26);           // north lintel (exit 8.4-11)
    for(const sx of[-7,7])box(8,0.5,52,matDark,sx,13.2,0,{solid:false});
    box(6.4,0.4,52,matDark,0,13.35,0,{solid:false}); // roof centre
    box(1.2,0.2,52,matTrimA,0,13.1,0,{solid:false,collide:false});
    // interior lighting + wall trim so the hall reads as a place
    for(const [lx,ly,lz,lc] of [[0,6,18,'#ffc440'],[0,7,0,'#ff9fd2'],
        [0,7,-14,'#ffc440']] as const){
      const pl=new THREE.PointLight(lc,55,34,1.8);
      pl.position.set(lx,ly,lz);scene.add(pl);
    }
    for(const sx of[-10.35,10.35])for(const ty of[2.8,6.8,10.8])
      box(0.14,0.16,50,ty===6.8?matTrimB:matTrimA,sx,ty,0,
        {solid:false,collide:false});
    box(6,0.4,3,matWall,0,8.2,-28,{solid:'platform'}); // exit balcony
    // interior floor (flat over terrain/river channel)
    box(22,0.3,52,std({map:plateTex('#3a2a5e',6),...platePbr(6),
      roughness:0.5,metalness:0.6,envMapIntensity:0.9}),0,0,0,
      {solid:'platform'});
    // gear-hall cover + great turning gears as moving cover on the walls
    for(const [cx,cz] of [[-5,18],[5,18],[-5,10],[5,10]] as const)
      box(2.6,1.5,1.2,matCover,cx,0.9,cz,{solid:'cover'});
    for(const sx of[-10.2,10.2])for(const gz of[20,6,-8]){
      const gear=gearMesh(2.6,matBrass);
      gear.position.set(sx,4.4,gz);gear.rotation.y=Math.PI/2;
      scene.add(gear);
      monumentAnims.push((dt)=>{gear.rotation.x+=dt*(sx<0?0.5:-0.5)});
    }
    // gear-tooth lane sweeps: rotating sweep bars in the side lanes
    for(const sx of[-8.9,8.9]){
      const sweep=box(2.6,1.7,0.5,glow(GOLD,0.9),sx,1.0,12,
        {solid:false,collide:false});
      monumentAnims.push((_dt,t)=>{
        const u=((t+(sx<0?2:0))%4)/4;
        sweep.position.z=22-u*30;
        (sweep.material as THREE.MeshStandardMaterial).emissiveIntensity=
          u<0.34?1.6:0.25;
        sweep.visible=u<0.9;
      });
      monumentVolumes.push({id:`gear-lane-${sx<0?'w':'e'}`,kind:'hazard',
        minX:sx-1.5,maxX:sx+1.5,minZ:-6,maxZ:24,bottom:0,top:2.6,
        dps:8,knockback:{x:sx<0?6:-6,z:0},periodSec:4,activeFrac:0.34,
        phaseSec:sx<0?2:0});
      // lane warning strip on the floor
      box(3,0.06,30,glow(GOLD,0.7),sx,0.2,9,{solid:false,collide:false});
    }
    // balcony decks (y 4.2): south deck, side balconies, north deck
    box(14,0.4,7,matWall,0,4.0,-1,{solid:'platform'});
    for(const sx of[-9,9])box(4,0.4,20,matWall,sx,4.0,-8,
      {solid:'platform'});
    box(16,0.4,7,matWall,0,4.0,-17.5,{solid:'platform'});
    for(const sx of[-6.8,6.8]) // deck trim rails (visual)
      box(0.18,0.9,18,matBrass,sx,4.65,-8,{solid:'cover'});
    // bell-chamber deck (y 8.4) with lift opening x 4..8
    box(15,0.4,10,matWall,-3.5,8.2,-21,{solid:'platform'});
    box(3,0.4,10,matWall,9.5,8.2,-21,{solid:'platform'});
    box(22,0.25,1,matTrimA,0,8.5,-16.2,{solid:false,collide:false});
    // clock-face window wall (north, glowing) + god-ray shaft
    const face=new THREE.Mesh(new THREE.CylinderGeometry(2.7,2.7,0.3,36),
      std({color:'#2a1a4d',emissive:VIOLET,emissiveIntensity:0.55,
        roughness:0.35,envMapIntensity:1}));
    face.rotation.x=Math.PI/2;face.position.set(0,10.6,-25.2);
    scene.add(face);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(2.75,0.2,10,40),
      matBrass);
    rim.position.copy(face.position);scene.add(rim);
    const hourHand=box(0.2,1.6,0.1,matPink,0,11.1,-25,
      {solid:false,collide:false});
    const minHand=box(0.14,2.3,0.1,matCyan,0.6,10.9,-25,
      {solid:false,collide:false});
    monumentAnims.push((_dt,t)=>{
      minHand.rotation.z=-((t%2)/2)*Math.PI*2; // 120 BPM second hand
      hourHand.rotation.z=0.6-bellStrikesVisual*0.7;
    });
    const shaft=lightShaft('#ffc440',2.4,4.2,11,0.13);
    shaft.position.set(0,7.6,-20);shaft.rotation.x=0.5;scene.add(shaft);
    // the great bell (shootable objective) on its beam
    box(9,0.6,0.8,matDark,0,12.3,-23.5,{solid:false});
    const bellPivot=new THREE.Group();
    bellPivot.position.set(0,12.1,-23.5);scene.add(bellPivot);
    const bell=new THREE.Mesh(new THREE.LatheGeometry(
      [[0.25,0],[0.9,-0.5],[1.25,-1.3],[1.45,-2.1],[1.62,-2.45],[1.5,-2.6]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),30),
      std({color:GOLD,...brushedMetalPbr(1),roughness:0.28,metalness:0.95,
        emissive:GOLD,emissiveIntensity:0.45,envMapIntensity:1.4}));
    bell.castShadow=true;
    bell.userData.monumentObjective='bell';
    bellPivot.add(bell);colliders.push(bell);
    const clapper=new THREE.Mesh(new THREE.SphereGeometry(0.34,14,12),
      glow(PINK,1.6));
    clapper.position.y=-2.7;clapper.userData.monumentObjective='bell';
    bellPivot.add(clapper);colliders.push(clapper);
    monumentAnims.push((dt,t)=>{
      bellSwing=Math.max(0,bellSwing-dt*0.55);
      bellPivot.rotation.x=Math.sin(t*3.4)*0.22*bellSwing;
    });
    // north-gate thirds: three bars over the exit, retract per strike.
    // The bars carry a real solid (removed at 3 strikes) — visual-only
    // bars let the player walk out of the bell chamber before ringing.
    for(let i=0;i<3;i++){
      const bar=box(3.8,0.55,0.35,glow(GOLD,1.3),0,9.1+i*0.75,-26.4,
        {solid:false,collide:false});
      bar.userData.baseY=bar.position.y;
      gateBars.push(bar);
    }
    const bellGateSolid=solid(0,-26.4,3.8,0.5,8.4,11,'gate');
    bellGateSolidRef=bellGateSolid;
    solids.push(bellGateSolid);
    monumentAnims.push(()=>{
      if(bellStrikesVisual>=3){
        const si=solids.indexOf(bellGateSolid);
        if(si>=0)solids.splice(si,1);
      }
    });
    // steam + dust in the shafts (soft particles)
    const steam=softParticles({color:'#ffd98a',count:170,
      area:{x:9,zMin:-24,zMax:24,height:10,yBase:0.4},size:0.2,
      seed:91,drift:0.5,rise:0.5,opacity:0.5});
    scene.add(steam.points);
    monumentAnims.push((_dt,t)=>steam.update(t));
    const bellLight=new THREE.PointLight(GOLD,60,30,1.8);
    bellLight.position.set(0,10.5,-21);scene.add(bellLight);
    monumentPlatforms.push(...CH1_MONUMENT_PLATFORMS);
  };

  const buildCodefallMonument=()=>{
    // lake basin + living-code water shader
    box(34,0.3,30,std({color:'#120826',...codePbr(6),roughness:0.35,
      metalness:0.4,envMapIntensity:0.9}),0,-1.05,8,{solid:'platform'});
    monumentWater=createWater({deep:'#03101f',shallow:'#0a3a5e',
      glyph:CYAN,glyphDensity:2.4,flow:0.5,opacity:0.9,
      sizeX:34,sizeZ:30,centerX:0,centerZ:8});
    const lake=new THREE.Mesh(new THREE.PlaneGeometry(34,30),
      monumentWater.material);
    lake.rotation.x=-Math.PI/2;lake.position.set(0,0.32,8);
    scene.add(lake);
    // exposed causeways (dry, fast, sniper lanes) + shore steps
    for(const sx of[-14.5,14.5]){
      box(5,0.5,30,matWall,sx,0.35,8,{solid:'platform'});
      box(0.3,0.14,30,matTrimB,sx+(sx<0?2.4:-2.4),0.66,8,
        {solid:false,collide:false});
    }
    box(20,0.5,4,matWall,0,0.35,24.5,{solid:'platform'}); // south shore
    // glyph rivers feeding the lake from the side channels
    for(const sx of[-1,1]){
      const river=new THREE.Mesh(new THREE.PlaneGeometry(10,3.2),
        monumentWater.material);
      river.rotation.x=-Math.PI/2;
      river.position.set(sx*19,0.3,sx<0?14:2);scene.add(river);
    }
    // Matrix waterfall cliff (north shore) + layered glyph curtains
    const cliffMat=std({map:codeTex(3),...codePbr(3),roughness:0.3,
      metalness:0.55,emissive:VIOLET,emissiveIntensity:0.12,
      envMapIntensity:1.1});
    // Cliff split with a centre gap: a solid 36 m cliff (top 16.1)
    // walled the summit deck (y11, z-18.5..-9.5) off from the climb
    // platforms south of it — the waterfall phase could not be
    // completed. The falls curtains part over this gap.
    for(const sx of[-10.5,10.5])box(15,17,2,cliffMat,sx,7.6,-9.2);
    for(const sx of[-15.5,15.5]){ // server monoliths flanking the falls
      const mono=box(3.4,15,3.4,cliffMat,sx,7.5,-7);
      pulsers.push({m:mono.material as THREE.MeshStandardMaterial,
        phase:sx});
      box(3.8,0.4,3.8,matCyan,sx,15.2,-7,{solid:false,collide:false});
    }
    for(const sx of[-1,1]){
      const tex=codeTex(3);
      const curtain=new THREE.Mesh(new THREE.PlaneGeometry(15,15.5),
        new THREE.MeshBasicMaterial({map:tex,transparent:true,
          opacity:0.36,side:THREE.DoubleSide,depthWrite:false,
          blending:THREE.AdditiveBlending}));
      curtain.position.set(sx*7.5,7.4,-7.9);scene.add(curtain);
      fallsHalves.push(curtain);
      monumentAnims.push((dt)=>{
        tex.offset.y=(tex.offset.y+dt*0.85)%1;
        // falls part when the summit phase begins / completes
        const target=monumentPhaseVisual>=2?sx*10.5:sx*7.5;
        curtain.position.x+=(target-curtain.position.x)*dt*0.8;
      });
    }
    // floating platform climb: static shards + de-rez shards between
    const statics=CH2_FALL_STATICS;
    for(const [x,y,z] of statics){
      box(3.4,0.35,3,std({color:'#2a1650',...codePbr(1),roughness:0.3,
        metalness:0.5,emissive:VIOLET,emissiveIntensity:0.4,
        envMapIntensity:1}),x,y-0.18,z,{solid:'platform'});
      box(3.55,0.09,3.15,matCyan,x,y+0.02,z,
        {solid:false,collide:false});
    }
    monumentPlatforms.push(...CH2_MONUMENT_PLATFORMS);
    // summit plateau + pylon (charge ring) over the falls
    box(14,0.5,9,matWall,0,10.75,-14,{solid:'platform'});
    box(14.4,0.18,9.4,matTrimA,0,11.02,-14,{solid:false,collide:false});
    const pylon=new THREE.Mesh(new THREE.OctahedronGeometry(1.15),
      glow(PINK,2.1));
    pylon.position.set(0,13.1,-15);pylon.scale.y=1.9;scene.add(pylon);
    spinners.push(pylon);
    cyl(0.5,0.9,2,matDark,0,12,-15,12,'prop');
    const ringMesh=new THREE.Mesh(new THREE.TorusGeometry(3.2,0.14,10,44),
      glow(CYAN,1.9));
    ringMesh.rotation.x=Math.PI/2;ringMesh.position.set(0,11.15,-14);
    scene.add(ringMesh);
    monumentAnims.push((dt,t)=>{
      ringMesh.rotation.z+=dt*1.2;
      pylon.position.y=13.1+Math.sin(t*2.2)*0.22;
    });
    const summitLight=new THREE.PointLight(PINK,55,32,1.8);
    summitLight.position.set(0,14,-13);scene.add(summitLight);
    // mist at the falls base + rising code motes over the lake
    const mist=softParticles({color:'#67e8f9',count:220,
      area:{x:14,zMin:-8,zMax:20,height:4.5,yBase:0.3},size:0.3,
      seed:47,drift:1.1,rise:0.45,opacity:0.55});
    scene.add(mist.points);
    monumentAnims.push((_dt,t)=>mist.update(t));
    monumentVolumes.push(
      {id:'code-lake',kind:'water',minX:-17,maxX:17,minZ:-7,maxZ:23,
       bottom:-0.9,top:0.32,surfaceY:0.32,drainDps:4.5,slowMul:0.58,
       covert:true},
      {id:'fall-mist',kind:'covert',minX:-13,maxX:13,minZ:-8.5,maxZ:-3,
       bottom:-0.9,top:3,slowMul:0.92},
    );
  };
  // --- 0.9 Ch.3: The Hollow Elder (trunk interior + canopy) ---
  const buildHollowElderMonument=()=>{
    const barkMat=std({map:mossTex('#3a2a18',3),...barkPbr(3),
      roughness:0.95,metalness:0,envMapIntensity:0.35});
    const leafMat=std({color:'#175c36',roughness:0.9,
      emissive:'#0b3520',emissiveIntensity:0.5,envMapIntensity:0.4});
    const heartMat=glow(GREEN,1.6);
    // trunk shell: 12 tangent segments, south door + north canopy exit
    for(let i=0;i<12;i++){
      const a=i/12*Math.PI*2;
      const x=Math.cos(a)*11,z=2+Math.sin(a)*11;
      const ry=-a+Math.PI/2;
      if(i===3){ // south door (lintel only, 5 m opening)
        box(6.4,12,1.5,barkMat,x,11,z,{ry});
        box(6.8,0.5,1.8,heartMat,x,5.1,z,{ry,solid:false,collide:false});
      }else if(i===9){ // north: wall below canopy, lintel above exit
        box(6.4,7.6,1.5,barkMat,x,3.8,z,{ry});
        box(6.4,5,1.5,barkMat,x,14,z,{ry});
      }else box(6.4,17,1.5,barkMat,x,8.5,z,{ry});
      // root buttress outside each segment
      const root=cyl(0.5,0.95,5.5,barkMat,Math.cos(a)*12.6,1.6,
        2+Math.sin(a)*12.6,10,'prop');
      root.rotation.z=Math.cos(a)*0.5;root.rotation.x=-Math.sin(a)*0.5;
    }
    // interior floor + heartwood column + light shafts + fireflies
    cyl(10.8,11.2,0.35,std({map:mossTex('#1e3a26',6),roughness:0.95}),
      0,0,2,28,false);
    box(15,0.32,15,matDark,0,-0.02,2,{solid:'platform',collide:false});
    latheMesh([[1.5,0],[1.15,2.4],[0.95,5],[1.05,7.6],[0.7,9.6]],
      std({color:'#2c5e40',roughness:0.8,emissive:GREEN,
        emissiveIntensity:0.55,envMapIntensity:0.5}),0,0.15,2,22);
    solids.push(solid(0,2,2.4,2.4,0,9.6,'prop'));
    for(const [sx,sz] of [[-4,6],[4,-2],[0,-6]] as const){
      const shaft=lightShaft('#b6ff9e',1.4,3.2,13,0.1);
      shaft.position.set(sx,7,sz);shaft.rotation.z=0.18;scene.add(shaft);
    }
    const flies=softParticles({color:'#d8ffb0',count:240,
      area:{x:13,zMin:-20,zMax:20,height:11,yBase:0.5},size:0.16,
      seed:71,drift:1.2,rise:0.25,opacity:0.85});
    scene.add(flies.points);
    monumentAnims.push((_dt,t)=>flies.update(t));
    const heartLight=new THREE.PointLight(GREEN,60,34,1.8);
    heartLight.position.set(0,6,2);scene.add(heartLight);
    // spiral root-ramp treads up the trunk wall
    for(const [x,y,z] of CH3_SPIRAL_STEPS){
      box(4.4,0.38,3.6,barkMat,x,y-0.19,z,{solid:'platform'});
      box(4.55,0.1,3.75,heartMat,x,y+0.03,z,{solid:false,collide:false});
      cyl(0.32,0.5,y,barkMat,x,y/2,z,9,'prop');
    }
    // spore geysers (fast lane) + volumes
    monumentVolumes.push(...CH3_GEYSERS);
    for(const [gx,gz,gy] of [[4,6,0],[-4,-3,3.2]] as const){
      const mound=blob(1.5,leafMat,gx,gy+0.3,gz,gx+gz,0.5);
      mound.castShadow=false;
      const disc=new THREE.Mesh(new THREE.CircleGeometry(1.25,22),
        glow(GREEN,1.8));
      disc.rotation.x=-Math.PI/2;disc.position.set(gx,gy+0.55,gz);
      scene.add(disc);
      const spores=softParticles({color:'#b6ff9e',count:90,
        area:{x:1.3,zMin:-1.3,zMax:1.3,height:4.6,yBase:0.4},size:0.2,
        seed:gx*10+gz,drift:0.35,rise:2.6,opacity:0.8});
      spores.points.position.set(gx,gy,gz);scene.add(spores.points);
      monumentAnims.push((_dt,t)=>spores.update(t));
    }
    // canopy branch bridges + heart chamber platform
    box(3.2,0.4,9,barkMat,-4.5,7.8,3.5,{solid:'platform'});
    box(3.6,0.4,8,barkMat,-3,7.8,-3.5,{solid:'platform'});
    box(4.2,0.4,7,barkMat,-1,7.8,-10.5,{solid:'platform'});
    box(11,0.45,7.5,barkMat,0,7.78,-18,{solid:'platform'});
    box(11.4,0.16,7.9,heartMat,0,8.03,-18,{solid:false,collide:false});
    for(const [bx,bz] of [[-4.5,3.5],[-3,-3.5],[-1,-10.5],[0,-18]] as const){
      const branch=cyl(0.42,0.6,7,barkMat,bx,4.4,bz,10,'prop');
      branch.rotation.x=0.12;
    }
    // destructible leaf cover on the bridges (shoot it away)
    for(const [lx,lz] of [[-6.2,0],[-1.2,-7],[3.4,-16]] as const){
      const leaf=blob(1.35,leafMat,lx,8.9,lz,lx-lz,0.85);
      leaf.userData.monumentObjective='leaf-cover';
      leaf.userData.objectiveKey='leaf-'+lx+'-'+lz;
      colliders.push(leaf);
      const s=solid(lx,lz,2.2,2.2,8,9.9,'cover');
      solids.push(s);
      objectiveMeshes.push({key:leaf.userData.objectiveKey as string,
        mesh:leaf,solidRef:s});
    }
    // heart-spore + defend ring
    const heart=new THREE.Mesh(new THREE.SphereGeometry(1.15,24,18),
      glow('#ffc440',1.9));
    heart.position.set(0,9.6,-20);heart.castShadow=true;scene.add(heart);
    spinners.push(heart);
    latheMesh([[1.3,0],[0.8,0.7],[0.55,1.4]],
      std({color:'#e8dcc8',roughness:0.85}),0,8,-20,20);
    solids.push(solid(0,-20,2,2,8,10.4,'prop'));
    const ringMesh=new THREE.Mesh(new THREE.TorusGeometry(3.4,0.13,10,44),
      heartMat);
    ringMesh.rotation.x=Math.PI/2;ringMesh.position.set(0,8.15,-18);
    scene.add(ringMesh);
    monumentAnims.push((dt,t)=>{
      ringMesh.rotation.z+=dt*1.1;
      heart.position.y=9.6+Math.sin(t*2.2)*0.18;
      (heart.material as THREE.MeshStandardMaterial).emissiveIntensity=
        1.6+Math.sin(t*3.1)*0.5;
    });
    const heartLight2=new THREE.PointLight('#ffc440',55,30,1.8);
    heartLight2.position.set(0,11,-18);scene.add(heartLight2);
    // canopy crown overhead + root bridge descending north
    for(let i=0;i<9;i++){
      const a=i/9*Math.PI*2;
      blob(4.6,leafMat,Math.cos(a)*8.5,15.5+((i*37)%3),2+Math.sin(a)*8.5,
        i+3,0.62);
    }
    blob(6,leafMat,0,18,2,7,0.6);
    for(const [x,y,z] of [[0,6.8,-23],[0,5.2,-26.5],[0,3.6,-30],
        [0,2,-33.5]] as const){
      box(4.4,0.4,3.6,barkMat,x,y-0.2,z,{solid:'platform'});
      box(4.55,0.1,3.75,heartMat,x,y+0.03,z,{solid:false,collide:false});
    }
  };

  // --- 0.9 Ch.4: Red Queen's Castle (final 40%) ---
  const castleGateBars:THREE.Mesh[]=[];
  const castleProcedural:THREE.Object3D[]=[];
  const bridgeProcedural:THREE.Object3D[]=[];
  // 0.24.18: procedural dressing the modeled shell duplicates
  // (courtyard checker, hall floor/beams/chandeliers/dais/throne)
  // hides when its shell piece loads; solids stay authoritative.
  const castleShellDressing:THREE.Object3D[]=[];
  const castleHallDressing:THREE.Object3D[]=[];
  const castleColumnSolids:SolidBox[]=[];
  const buildCastleMonument=()=>{
    const castleM=std({color:'#6e3a6e',...barkPbr(3),roughness:0.72,
      metalness:0.15,envMapIntensity:0.7});
    const roofM=glow(RED,0.5);
    const hedgeM=std({color:'#14532d',roughness:0.95,
      emissive:'#0b3520',emissiveIntensity:0.3});
    // tea-moat: covert swim either side of the drawbridge
    monumentWater=createWater({deep:'#2a0a1e',shallow:'#6e2a3a',
      glyph:'#ffb3d9',glyphDensity:0.35,flow:0.22,opacity:0.9,
      sizeX:13,sizeZ:4,centerX:8.5,centerZ:-32});
    for(const sx of[-8.5,8.5]){
      const strip=new THREE.Mesh(new THREE.PlaneGeometry(13,4),
        monumentWater.material);
      strip.rotation.x=-Math.PI/2;strip.position.set(sx,0.15,-32);
      scene.add(strip);
      box(13,0.3,4.4,matDark,sx,-0.72,-32,{solid:'platform'});
      monumentVolumes.push({id:'tea-moat-'+sx,kind:'water',
        minX:sx-6.5,maxX:sx+6.5,minZ:-34,maxZ:-30,bottom:-0.55,top:0.15,
        surfaceY:0.15,drainDps:0,slowMul:0.55,covert:true});
    }
    // drawbridge + winch ring (south bank)
    // GIANT drawbridge (0.24): 7m wide, chains to the gate towers.
    const bridgeHideFrom=scene.children.length;
    box(7,0.4,8,std({color:'#8a6a3f',roughness:0.85}),0,0,-32,
      {solid:'platform'});
    for(const px of[-2.3,0,2.3])
      box(0.18,0.08,8,matDark,px,0.24,-32,{solid:false,collide:false});
    for(const sx of[-3.6,3.6]){
      box(0.25,1,8,matDark,sx,0.65,-32,{solid:'cover'});
      const chain=new THREE.Mesh(
        new THREE.CylinderGeometry(0.07,0.07,11,8),glow(GOLD,0.8));
      chain.position.set(sx,4.4,-34.5);chain.rotation.x=0.72;
      scene.add(chain);
    }
    bridgeProcedural.push(...scene.children.slice(bridgeHideFrom));
    // 0.24.18 causeway COL parapets (x±3.35, z-38..-35.5, top1.1):
    // modeled parapets protrude 0.28m inside the procedural rails.
    for(const sx of[-3.35,3.35])
      solids.push(solid(sx,-36.75,0.3,2.5,0.2,1.1,'cover'));
    for(const sx of[-2.6,2.6])cyl(0.22,0.3,3.4,matDark,sx,1.7,-28.5,10,'prop');
    const wheel=new THREE.Mesh(new THREE.TorusGeometry(1.05,0.14,10,26),
      glow(GOLD,1.2));
    wheel.position.set(3.4,1.6,-28);wheel.rotation.y=Math.PI/2;
    scene.add(wheel);
    monumentAnims.push((dt)=>{wheel.rotation.x+=
      dt*(monumentPhaseVisual===0?0.7:0.05)});
    const winchRing=new THREE.Mesh(new THREE.TorusGeometry(3,0.13,10,40),
      glow(GOLD,1.8));
    winchRing.rotation.x=Math.PI/2;winchRing.position.set(0,0.18,-28);
    scene.add(winchRing);spinners.push(winchRing);
    const castleHideFrom=scene.children.length;
    // castle walls: south with gate gap, sides, north; ramparts + turrets
    for(const sx of[-8.25,8.25]){
      box(12.5,12,1.6,castleM,sx,6,-40);
      box(12.9,0.7,2,roofM,sx,12.3,-40,{solid:false,collide:false});
      // gothic arched windows glowing suit-red/violet
      for(let wi=0;wi<3;wi++){
        const win=new THREE.Mesh(new THREE.PlaneGeometry(1.1,3.4),
          glow(wi%2?'#a855f7':RED,1.1));
        win.position.set(sx-4+wi*4,8.2,-39.1);scene.add(win);
        const arch=new THREE.Mesh(new THREE.ConeGeometry(0.85,1.4,4),
          roofM);
        arch.position.set(sx-4+wi*4,10.6,-39.1);
        arch.rotation.y=Math.PI/4;scene.add(arch);
      }
      // crenellations
      for(let ci=0;ci<3;ci++)
        box(1.4,1.1,1.7,castleM,sx-4+ci*4,13,-40,
          {solid:false,collide:false});
    }
    box(5.6,3.4,1.6,castleM,0,10.3,-40); // gate lintel
    { // giant heart crest over the gate
      const crest=new THREE.Mesh(new THREE.PlaneGeometry(3.4,3.4),
        std({map:cardTex('♥',RED),transparent:true,
          emissive:'#ffffff',emissiveMap:cardTex('♥',RED),
          emissiveIntensity:0.9,roughness:0.4}));
      crest.position.set(0,10.3,-39);scene.add(crest);
    }
    for(let i=0;i<5;i++){ // drawbridge gate bars (retract phase 2)
      const bar=cyl(0.09,0.09,5,glow(GOLD,1.1),-1.6+i*0.8,2.5,-40,8,false);
      castleGateBars.push(bar);
    }
    // Gate bars carry a solid until the drawbridge phase completes —
    // visual-only bars let the player stroll into the courtyard (and
    // past the winch objective) before lowering the bridge.
    const castleGateSolid=solid(0,-40,4.4,0.6,0,5,'gate');
    castleGateSolidRef=castleGateSolid;
    solids.push(castleGateSolid);
    monumentAnims.push((dt)=>{
      for(const bar of castleGateBars){
        const target=monumentPhaseVisual>=1?7.6:2.5;
        bar.position.y+=(target-bar.position.y)*Math.min(1,dt*1.4);
      }
      if(monumentPhaseVisual>=1){
        const si=solids.indexOf(castleGateSolid);
        if(si>=0)solids.splice(si,1);
      }
    });
    for(const sx of[-14.5,14.5]){
      box(1.6,12,34,castleM,sx,6,-56);
      box(2,0.7,34,roofM,sx,12.3,-56,{solid:false,collide:false});
      // Rampart walkway strip (turret-stair flank route): 0.24.18
      // shifted inward to centre x±12.8 so a 1m lane (x11.1..12.1)
      // stays clear of the modeled side-wall COL solid below.
      box(3.4,0.4,32,castleM,sx+(sx<0?1.7:-1.7),4.8,-56,
        {solid:'platform'});
    }
    // 0.24.18 exterior COL side walls (x±12.1..13.5, z-66.75..-43.11,
    // h12): the modeled wall face sits 1.6m inside the procedural
    // side solid (x13.7..15.3) — without these the player walks
    // into the visible wall. Procedural outer solid stays as the
    // containment backstop / fallback pairing.
    for(const sx of[-12.8,12.8])
      solids.push(solid(sx,-54.93,1.4,23.64,0,12,'wall'));
    box(30.5,12,1.6,castleM,0,6,-72);
    // south rampart: platform protrudes south of the wall face so the
    // rampart knights stand on it clear of the wall solid itself
    box(26,0.4,5.2,castleM,0,4.8,-38.9,{solid:'platform'}); // knights clear of thicker wall
    // Corner spires, each crowned with a GIANT suit shape (0.24):
    // ♥ front-left, ♠ front-right, ♦ back-left, ♣ back-right.
    const spireSuits:[number,number,string,string][]=[
      [-14.5,-40,'♥',RED],[14.5,-40,'♠','#a855f7'],
      [-14.5,-70,'♦',RED],[14.5,-70,'♣','#78ffaa']];
    for(const [sx,zz,suit,col] of spireSuits){
      cyl(3,3.5,16,castleM,sx,8,zz,18,'prop');
      const cone=new THREE.Mesh(new THREE.ConeGeometry(4.2,6,18),roofM);
      cone.position.set(sx,19,zz);cone.castShadow=true;scene.add(cone);
      const suitMesh=new THREE.Mesh(new THREE.PlaneGeometry(3.6,3.6),
        std({map:cardTex(suit,col),transparent:true,side:THREE.DoubleSide,
          emissive:'#ffffff',emissiveMap:cardTex(suit,col),
          emissiveIntensity:1,roughness:0.35}));
      suitMesh.name=`suit-spire-${suit}`;
      suitMesh.position.set(sx,23.6,zz);scene.add(suitMesh);
      spinners.push(suitMesh);
      const orb=new THREE.Mesh(new THREE.SphereGeometry(0.5,14,12),
        glow(GOLD,1.8));
      orb.position.set(sx,21.6,zz);scene.add(orb);
    }
    // turret stairs inside the south corners (flank route to ramparts)
    for(const sx of[-11,11])for(let i=0;i<6;i++){
      const top=0.85*(i+1);
      box(3,top,1.7,castleM,sx,top/2,-44-i*1.7,{solid:'platform'});
    }
    castleProcedural.push(...scene.children.slice(castleHideFrom));
    // courtyard: checkerboard floor, hedge lanes, card formation cover
    castleShellDressing.push(box(25,0.24,19,
      std({map:checkerTex(8),roughness:0.4,metalness:0.2,
      envMapIntensity:0.9}),0,-0.02,-50,{solid:'platform'}));
    for(const [hx,hz] of [[-7,-46],[7,-46],[-7,-54],[7,-54],
        [-10,-50],[10,-50]] as const){
      blob(1.9,hedgeM,hx,1.1,hz,hx-hz,0.8);
      solids.push(solid(hx,hz,3,3,0,2.2,'cover'));
      for(let j=0;j<5;j++){
        const rose=new THREE.Mesh(new THREE.SphereGeometry(0.18,8,8),
          glow(RED,1));
        rose.position.set(hx+Math.sin(j*2.4)*1.2,1.6+((j*37)%3)*0.4,
          hz+Math.cos(j*2.4)*1.2);
        scene.add(rose);
      }
    }
    for(const cx of[-4,0,4]){
      const card=box(2.4,3.4,0.22,std({map:cardTex(cx===0?'♥':'♠',
        cx===0?RED:'#1c1030'),roughness:0.55}),cx,1.8,-51.5,
        {solid:'cover'}); // base on courtyard checker top (0.10)
      card.rotation.z=(cx===0?0:cx>0?-0.05:0.05);
    }
    const hallHideFrom=scene.children.length;
    // great-hall inner wall + stained-glass suit windows + banners
    // 0.24.18: wall spans match hall-front COL (x3.4..12.1 each side,
    // z-58.6..-57.4) so the modeled 6.8m doorway has no invisible
    // 1.4m strips; lintel keeps the fallback doorway 5.4m tall
    // (modeled lintel bottom is 8m — visual only above head height).
    for(const sx of[-7.75,7.75])box(8.7,8,1.2,castleM,sx,4,-58);
    box(6.8,2.6,1.1,castleM,0,6.7,-58);
    const suits:[string,string][]=[['♥',RED],['♠','#a855f7'],
      ['♦',RED],['♣','#78ffaa']];
    suits.forEach(([suit,col],i)=>{
      const win=new THREE.Mesh(new THREE.PlaneGeometry(2.2,3.6),
        std({map:cardTex(suit,col),emissive:'#ffffff',
          emissiveMap:cardTex(suit,col),emissiveIntensity:0.85,
          roughness:0.3}));
      win.position.set(-9+i*6,5.4,-57.4);scene.add(win);
      const shaft=lightShaft(col,1.1,2.4,8,0.09);
      shaft.position.set(-9+i*6,3.4,-55);shaft.rotation.x=0.5;
      scene.add(shaft);
    });
    for(const bx of[-6,6]){
      const banner=new THREE.Mesh(new THREE.PlaneGeometry(2,4.6,6,10),
        std({map:cardTex('♥',RED),side:THREE.DoubleSide,roughness:0.7,
          emissive:RED,emissiveIntensity:0.18}));
      banner.position.set(bx,5.6,-59.5);scene.add(banner);
      const base=(banner.geometry.attributes.position as THREE.BufferAttribute).clone();
      monumentAnims.push((_dt,t)=>{
        const pos=banner.geometry.attributes.position as
          THREE.BufferAttribute;
        for(let i=0;i<pos.count;i++){
          const y=base.getY(i);
          pos.setZ(i,Math.sin(t*2.2+y*1.4+bx)*(2.3-y)*0.09);
        }
        pos.needsUpdate=true;
      });
    }
    castleProcedural.push(...scene.children.slice(hallHideFrom));
    // Indoor great-hall mini-level dressing (0.24): columns,
    // checker floor, chandeliers, throne dais, roof beams — the
    // inside reads as its own place once through the gate.
    castleHallDressing.push(box(25,0.24,15,
      std({map:checkerTex(8),roughness:0.35,
      metalness:0.25,envMapIntensity:0.9}),0,-0.02,-65,
      {solid:'platform'}));
    for(const cx of[-10,-5,5,10])for(const cz of[-61,-68]){
      castleHallDressing.push(
        cyl(0.55,0.7,11,castleM,cx,5.6,cz,20,'prop')); // base 0.10
      castleColumnSolids.push(solids[solids.length-1]!);
      castleHallDressing.push(box(1.6,0.6,1.6,roofM,cx,11.2,cz,
        {solid:false,collide:false}));
    }
    for(let bi=0;bi<4;bi++)
      castleHallDressing.push(box(26,0.7,0.9,matDark,0,12,
        -59.5-bi*4,{solid:false,collide:false}));
    for(const cz of[-62,-67]){
      const chand=new THREE.Mesh(new THREE.TorusGeometry(1.6,0.14,8,28),
        glow(GOLD,1.6));
      chand.rotation.x=Math.PI/2;chand.position.set(0,9.4,cz);
      scene.add(chand);spinners.push(chand);
      castleHallDressing.push(chand);
      for(let ci=0;ci<4;ci++){
        const candle=new THREE.Mesh(new THREE.SphereGeometry(0.14,8,8),
          glow('#ffd9a0',2));
        candle.position.set(Math.cos(ci/4*Math.PI*2)*1.6,9.7,
          cz+Math.sin(ci/4*Math.PI*2)*1.6);scene.add(candle);
        castleHallDressing.push(candle);
      }
    }
    // throne dais + card (solids stay; modeled dais/throne replace
    // the visuals when the hall shell loads — Queen ground stays the
    // procedural dais top 0.7, 0.2 under the modeled step top 0.9)
    // 0.24.26: old dais (top 0.7) sat wholly UNDER the finale
    // platform (top 0.8) — invisible in procedural fallback. It
    // is now a throne step ON the arena floor in front of the
    // Queen (z-70); solid stays when the GLB hall hides the
    // visual (modeled step top ~0.9, this tops 1.16, step-up).
    const daisStep=box(6,0.35,1.6,roofM,0,
      WONDERLAND_ARENA_FLOOR_TOP+0.175,-69.2,{solid:'platform'});
    daisStep.name='ch4-arena-dais-step';
    castleHallDressing.push(daisStep);
    castleHallDressing.push(box(2.2,3.6,0.6,
      std({map:cardTex('♥',RED),roughness:0.5}),
      0,WONDERLAND_ARENA_FLOOR_TOP+1.8,-71.6,{solid:'cover'}));
    const hallLight=new THREE.PointLight('#ffb3d9',65,38,1.8);
    hallLight.position.set(0,7,-64);scene.add(hallLight);
    const courtLight=new THREE.PointLight(GOLD,45,34,1.8);
    courtLight.position.set(0,8,-48);scene.add(courtLight);
    // 0.24.18: everything the modeled shell may hide async must
    // stay out of the static batcher — batched merges bake these
    // meshes into shared groups, and hiding the originals then
    // hides nothing (the 0.24.12 shell hid originals only, so the
    // procedural castle stayed merged-visible inside the shell).
    for(const list of[castleProcedural,bridgeProcedural,
        castleGateBars,castleShellDressing,castleHallDressing])
      for(const o of list)o.traverse(c=>{c.userData.noBatch=true});
  };

  // --- 0.9 Ch.5: The Loom of Echoes ---
  const buildLoomMonument=()=>{
    const woodM=std({color:'#6e4a2c',...barkPbr(2),roughness:0.8,
      envMapIntensity:0.5});
    const threadM=glow(PINK,1.5),threadC=glow(CYAN,1.5);
    // chasm trench (falls caught, side steps climb out)
    box(38,0.35,17,std({color:'#1c0f3d',roughness:0.7,metalness:0.3,
      envMapIntensity:0.6}),0,-2.35,12,{solid:'platform'});
    box(38,2.4,1,matWall,0,-1.1,20.2);
    box(38,2.4,1,matWall,0,-1.1,3.8);
    for(const sx of[-15,15])for(let i=0;i<3;i++){
      const top=-1.5+i*0.85;
      box(4,top+2.2,2.2,matWall,sx,(top-2.2)/2+top/2+0.4,17.5-i*2.2,
        {solid:'platform'});
    }
    // anchor pillars under the shards
    for(const [px,pz] of [[-9,18],[9,14],[0,10],[-8,6],[8,4]] as const){
      cyl(0.5,0.8,3.4,woodM,px,-0.6,pz,12,'prop');
      const ringM=new THREE.Mesh(new THREE.TorusGeometry(0.85,0.07,8,24),
        threadC);
      ringM.rotation.x=Math.PI/2;ringM.position.set(px,1.15,pz);
      scene.add(ringM);spinners.push(ringM);
    }
    // south dock deck + stairs (east climb, west mirror)
    box(17,0.45,6,matWall,0,4.78,3.5,{solid:'platform'});
    box(17.4,0.16,6.4,threadM,0,5.03,3.5,{solid:false,collide:false});
    stairs(8,5,0.5,4.6);stairs(-8,5,0.5,4.6);
    for(const px of[-7.5,7.5])cyl(0.55,0.8,5,woodM,px,2.5,3.5,12,'prop');
    // spool towers + top beam
    for(const sx of[-10,10]){
      cyl(2.1,2.5,14,woodM,sx,7,-10,20,'prop');
      for(const fy of[0.6,13.4]){
        const flange=cyl(3.1,3.1,0.7,woodM,sx,fy,-10,24,'prop');
        flange.castShadow=true;
      }
      for(let i=0;i<8;i++){
        const wrap=new THREE.Mesh(new THREE.TorusGeometry(2.25,0.16,8,30),
          i%2?threadM:threadC);
        wrap.rotation.x=Math.PI/2;
        wrap.position.set(sx,2+i*1.45,-10);scene.add(wrap);
      }
      const orb=new THREE.Mesh(new THREE.OctahedronGeometry(0.65),
        glow(GOLD,1.9));
      orb.position.set(sx,15,-10);scene.add(orb);spinners.push(orb);
    }
    box(23,0.7,0.9,woodM,0,13.6,-10,{solid:false});
    box(23,0.22,0.3,threadM,0,13.1,-10,{solid:false,collide:false});
    // warp curtain: vibrating threads, centre gap for the shuttle
    const curtain=new THREE.Group();scene.add(curtain);
    for(let x=-9;x<=9;x+=1.15){
      if(Math.abs(x)<2.3)continue;
      const thread=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,
        12.6,6),Math.round(x*10)%2?threadM:threadC);
      thread.position.set(x,6.8,-10);curtain.add(thread);
    }
    monumentAnims.push((_dt,t)=>{
      curtain.rotation.z=Math.sin(t*3.1)*0.008;
      curtain.position.x=Math.sin(t*1.7)*0.12;
    });
    for(const sx of[-1,1])
      monumentVolumes.push({id:'warp-saw-'+sx,kind:'hazard',
        minX:sx<0?-9.5:2.3,maxX:sx<0?-2.3:9.5,minZ:-10.8,maxZ:-9.2,
        bottom:0,top:11,dps:7,knockback:{x:0,z:5},periodSec:4,
        activeFrac:0.55,phaseSec:sx<0?0:2});
    // shuttle rails
    for(const sx of[-2,2])
      box(0.22,0.22,24,threadC,sx,4.55,-7.5,{solid:false,collide:false});
    monumentPlatforms.push(...CH5_MONUMENT_PLATFORMS);
    // north heart deck + echo statues (shootable) + ghost replay
    box(17,0.45,8.5,matWall,0,4.78,-19,{solid:'platform'});
    box(17.4,0.16,8.9,threadC,0,5.03,-19,{solid:false,collide:false});
    for(const px of[-7.5,7.5])cyl(0.55,0.8,5,woodM,px,2.5,-19,12,'prop');
    const statueM=std({color:'#8a9ab8',roughness:0.18,metalness:0.1,
      transparent:true,opacity:0.88,emissive:PINK,emissiveIntensity:0.3,
      envMapIntensity:1.1});
    for(const [sx,sz] of [[-6,-22],[0,-23.5],[6,-22]] as const){
      const statue=new THREE.Group();
      statue.position.set(sx,5,sz);scene.add(statue);
      const body=new THREE.Mesh(new THREE.LatheGeometry(
        [[0.55,0],[0.42,0.5],[0.34,1.2],[0.4,1.9],[0.24,2.4],[0.1,2.7]]
          .map(([r=0,h=0])=>new THREE.Vector2(r,h)),22),statueM);
      body.castShadow=true;
      body.userData.monumentObjective='echo-statue';
      body.userData.objectiveKey='echo-'+sx;
      statue.add(body);colliders.push(body);
      const head=new THREE.Mesh(new THREE.SphereGeometry(0.34,18,14),
        statueM);
      head.position.y=2.95;
      head.userData.monumentObjective='echo-statue';
      head.userData.objectiveKey='echo-'+sx;
      statue.add(head);colliders.push(head);
      const halo=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.05,8,26),
        threadM);
      halo.rotation.x=Math.PI/2;halo.position.y=3.5;statue.add(halo);
      const s=solid(sx,sz,1.5,1.5,5,8.2,'prop');
      solids.push(s);
      objectiveMeshes.push({key:'echo-'+sx,mesh:statue,solidRef:s});
      monumentAnims.push((_dt,t)=>{
        statue.position.y=5+Math.sin(t*1.6+sx)*0.07;
        halo.rotation.z=t*1.4;
      });
    }
    const ghost=new THREE.Mesh(new THREE.CapsuleGeometry(0.42,1.1,4,12),
      new THREE.MeshBasicMaterial({color:CYAN,transparent:true,
        opacity:0.35,depthWrite:false}));
    scene.add(ghost);
    monumentAnims.push((_dt,t)=>{
      ghost.position.set(Math.sin(t*0.55)*5.5,6.1,-19+Math.cos(t*0.55)*2.6);
      ghost.rotation.y=t*0.55+Math.PI/2;
    });
    // exit steps north + thread flowers
    for(const [y,z] of [[3.6,-25],[2.2,-27.5],[0.9,-30]] as const)
      box(5,0.4,2.6,matWall,0,y-0.2,z,{solid:'platform'});
    const r=rng(515);
    for(let i=0;i<26;i++){
      const fx=(r()-0.5)*34,fz=24-r()*16;
      if(Math.abs(fx)<4)continue;
      cyl(0.035,0.05,1.1,matDark,fx,terrain(fx,fz)+0.55,fz,6,false);
      const bloom=new THREE.Mesh(new THREE.OctahedronGeometry(0.2),
        i%2?threadM:threadC);
      bloom.position.set(fx,terrain(fx,fz)+1.25,fz);scene.add(bloom);
      spinners.push(bloom);
    }
    const loomLight=new THREE.PointLight(PINK,70,42,1.8);
    loomLight.position.set(0,10,-10);scene.add(loomLight);
    const motes=softParticles({color:'#ff9fd2',count:220,
      area:{x:16,zMin:-26,zMax:24,height:10,yBase:0.5},size:0.15,
      seed:97,drift:0.8,rise:0.4,opacity:0.7});
    scene.add(motes.points);
    monumentAnims.push((_dt,t)=>motes.update(t));
  };

  // --- 0.9 Ch.6: The Black Door ---
  const doorHalves:THREE.Mesh[]=[];
  let doorSeam:THREE.Mesh|null=null;
  const buildBlackDoorMonument=()=>{
    const obsidian=std({color:'#120826',...codePbr(3),roughness:0.18,
      metalness:0.8,emissive:'#1c0a3d',emissiveIntensity:0.35,
      envMapIntensity:1.25});
    const seamM=glow('#ff2d5f',2.0);
    // the Door: two halves + seam of red light (parts after the seals)
    const doorSolids:SolidBox[]=[];
    for(const sx of[-5.6,5.6]){
      const half=box(10.4,26,2.2,obsidian,sx,13,-26);
      doorHalves.push(half);
      // box() registered the half's solid last; keep a ref so the
      // solid parts WITH the visual below. Without this the seam
      // gap stayed an invisible 0.8 m slot the player capsule
      // (0.84 m) could not pass — progression past the Door was
      // impossible even after the seals broke.
      doorSolids.push(solids[solids.length-1]!);
      box(10.8,0.6,2.6,seamM,sx,26.2,-26,{solid:false,collide:false});
      box(0.5,24,0.4,seamM,sx+(sx<0?5:-5),13,-24.8,
        {solid:false,collide:false});
    }
    doorSeam=box(0.7,24,0.5,seamM,0,13,-25.2,{solid:false,collide:false});
    const shaft=lightShaft('#ff2d5f',1.2,4.5,22,0.14);
    shaft.position.set(0,11,-22);shaft.rotation.x=0.35;scene.add(shaft);
    monumentAnims.push((dt,t)=>{
      const part=monumentPhaseVisual>=2?2.6:monumentPhaseVisual>=1?1.1:0;
      doorHalves.forEach((half,i)=>{
        const target=(i===0?-5.6:5.6)+(i===0?-part:part);
        half.position.x+=(target-half.position.x)*Math.min(1,dt*0.9);
        const ds=doorSolids[i]!;
        ds.minX=half.position.x-5.2;ds.maxX=half.position.x+5.2;
      });
      if(doorSeam){
        const w=1+part*1.4+Math.sin(t*2.6)*0.16;
        doorSeam.scale.x=w;
        (doorSeam.material as THREE.MeshStandardMaterial)
          .emissiveIntensity=1.7+Math.sin(t*3.4)*0.5;
      }
    });
    for(const sx of[-12.5,12.5]){ // flanking pylons
      box(2.4,19,2.4,obsidian,sx,9.5,-25);
      const shard=new THREE.Mesh(new THREE.OctahedronGeometry(1.1),seamM);
      shard.scale.y=2.3;shard.position.set(sx,21,-25);scene.add(shard);
      spinners.push(shard);
    }
    // shard climb platforms + summit ring deck
    for(const [x,y,z] of CH6_SHARD_STATICS){
      box(3.8,0.38,3.4,obsidian,x,y-0.19,z,{solid:'platform'});
      box(3.95,0.1,3.55,seamM,x,y+0.03,z,{solid:false,collide:false});
      const tip=new THREE.Mesh(new THREE.ConeGeometry(0.8,2.6,5),
        obsidian);
      tip.rotation.x=Math.PI;tip.position.set(x,y-1.7,z);scene.add(tip);
    }
    box(19,0.5,9.5,obsidian,0,10.15,-14,{solid:'platform'});
    box(19.4,0.16,9.9,seamM,0,10.43,-14,{solid:false,collide:false});
    const ringArc=new THREE.Mesh(new THREE.TorusGeometry(8.6,0.42,9,40,
      Math.PI*1.35),obsidian);
    ringArc.rotation.x=Math.PI/2;ringArc.rotation.z=0.6;
    ringArc.position.set(0,10.9,-14);ringArc.castShadow=true;
    scene.add(ringArc);
    // gravity columns: translucent shafts, bright while the pulse is on
    monumentVolumes.push(...CH6_GRAVITY_COLUMNS);
    for(const [gx,gz,gy,phase] of [[0,8,4,0],[0,-8,9.7,4]] as const){
      const col=new THREE.Mesh(new THREE.CylinderGeometry(1.9,2.3,7,18,1,
        true),new THREE.MeshBasicMaterial({color:'#ff7847',
          transparent:true,opacity:0.13,side:THREE.DoubleSide,
          depthWrite:false,blending:THREE.AdditiveBlending}));
      col.position.set(gx,gy,gz);scene.add(col);
      const embers=softParticles({color:'#ffb37a',count:80,
        area:{x:1.7,zMin:-1.7,zMax:1.7,height:6.6,yBase:0.2},size:0.17,
        seed:gx+gz*7,drift:0.3,rise:3.2,opacity:0.9});
      embers.points.position.set(gx,gy-3.3,gz);scene.add(embers.points);
      monumentAnims.push((_dt,t)=>{
        const u=(((t+phase)%8)+8)%8/8;
        (col.material as THREE.MeshBasicMaterial).opacity=
          u<0.45?0.3:0.07;
        embers.update(t);
      });
    }
    // seal crystals (shootable objectives)
    for(const [sx,sz] of [[-8,-17],[0,-19.5],[8,-17]] as const){
      const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(0.95),
        glow(GOLD,1.9));
      crystal.scale.y=1.8;
      crystal.position.set(sx,12.1,sz);crystal.castShadow=true;
      crystal.userData.monumentObjective='seal-crystal';
      crystal.userData.objectiveKey='seal-'+sx;
      scene.add(crystal);colliders.push(crystal);spinners.push(crystal);
      const s=solid(sx,sz,1.4,1.4,10.4,13.4,'prop');
      solids.push(s);
      objectiveMeshes.push({key:'seal-'+sx,mesh:crystal,solidRef:s});
      cyl(0.4,0.7,1.6,obsidian,sx,11.1,sz,10,'prop');
    }
    // seam beam lane hazard (threshold phase) + visual
    monumentVolumes.push({id:'door-seam-beam',kind:'hazard',
      minX:-1.6,maxX:1.6,minZ:-24,maxZ:-6,bottom:8,top:13,dps:12,
      knockback:{x:6,z:0},periodSec:8,activeFrac:0.22});
    const beam=box(3.2,4.6,18,new THREE.MeshBasicMaterial({
      color:'#ff2d5f',transparent:true,opacity:0.1,depthWrite:false,
      blending:THREE.AdditiveBlending}),0,10.6,-15,
      {solid:false,collide:false});
    monumentAnims.push((_dt,t)=>{
      const u=((t%8)+8)%8/8;
      (beam.material as THREE.MeshBasicMaterial).opacity=
        u<0.22?0.34:0.05;
    });
    // descent north through the parted Door
    for(const [y,z] of [[8.4,-29.5],[6,-32.5],[3.6,-35.5]] as const){
      box(4.6,0.4,3.2,obsidian,0,y-0.2,z,{solid:'platform'});
      box(4.75,0.1,3.35,seamM,0,y+0.03,z,{solid:false,collide:false});
    }
    // ember fall (rising) + floating shards + eclipse disc
    const embers=softParticles({color:'#ff9a5c',count:300,
      area:{x:17,zMin:-30,zMax:24,height:15,yBase:0.4},size:0.16,
      seed:131,drift:0.7,rise:1.5,opacity:0.85});
    scene.add(embers.points);
    monumentAnims.push((_dt,t)=>embers.update(t));
    const r=rng(613);
    for(let i=0;i<14;i++){
      const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.5+r()*0.8),
        obsidian);
      shard.scale.y=2.1;
      shard.position.set((r()-0.5)*34,3+r()*13,20-r()*48);
      shard.castShadow=true;scene.add(shard);spinners.push(shard);
      const baseY=shard.position.y,ph=r()*6;
      monumentAnims.push((_dt,t)=>{
        shard.position.y=baseY+Math.sin(t*0.9+ph)*0.45});
    }
    const eclipse=new THREE.Mesh(new THREE.CircleGeometry(9,36),
      new THREE.MeshBasicMaterial({color:'#05020f',fog:false}));
    eclipse.position.set(0,34,-120);scene.add(eclipse);
    const corona=new THREE.Mesh(new THREE.TorusGeometry(9.2,0.35,8,44),
      new THREE.MeshBasicMaterial({color:'#ff2d5f',transparent:true,
        opacity:0.75,fog:false}));
    corona.position.copy(eclipse.position);scene.add(corona);
    const doorLight=new THREE.PointLight('#ff2d5f',80,48,1.8);
    doorLight.position.set(0,13,-20);scene.add(doorLight);
  };

  if(theme==='clock')buildClocktowerMonument();
  if(theme==='void')buildCodefallMonument();
  if(theme==='burrow')buildHollowElderMonument();
  if(theme==='wonderland')buildCastleMonument();
  if(theme==='weave')buildLoomMonument();
  if(theme==='monolith')buildBlackDoorMonument();
  const platformRig=monumentPlatforms.length
    ?createMovingPlatforms(monumentPlatforms,{
      deck:theme==='clock'?matBrass
        :theme==='weave'?std({color:'#6e4a2c',roughness:0.75,
          emissive:PINK,emissiveIntensity:0.22,envMapIntensity:0.6})
        :std({color:'#2a1650',roughness:0.3,
        metalness:0.5,emissive:VIOLET,emissiveIntensity:0.4,
        envMapIntensity:1}),
      trim:theme==='clock'?glow(GOLD,1.2)
        :theme==='weave'?glow(CYAN,1.4):glow(PINK,1.4),
      derez:std({color:'#3d1c7a',roughness:0.25,metalness:0.4,
        emissive:PINK,emissiveIntensity:0.75,transparent:true,
        envMapIntensity:1}),
    }):null;
  if(platformRig){
    scene.add(platformRig.group);
    solids.push(...platformRig.solids);
  }


  // =======================================================================
  // 0.17 MAP EXTENSION KIT (missions.ts is the data source): shootable
  // puzzle targets, secret paths (side/puzzle doors in the flank
  // partition, diagonal/vertical wall ledges), a jump stack in the
  // post-monument section and a diagonal wall-ledge in the finale.
  // Everything registers real solids/pickups/destructibles on the
  // existing contracts — no new Game plumbing beyond the target hook.
  // =======================================================================
  const missionTargetOrbs:{key:string;orb:THREE.Mesh}[]=[];
  const buildMissionTargets=(s:typeof level.sections[number])=>{
    const targets=missionFor(level.id,s.id)?.targets??[];
    targets.forEach((tg,idx)=>{
      const baseY=terrain(tg.x,tg.z);
      const top=tg.y-0.35,h=Math.max(0.35,top-baseY);
      cyl(0.3,0.48,h,matDark,tg.x,baseY+h/2,tg.z,12,'prop');
      const ring=new THREE.Mesh(new THREE.TorusGeometry(0.62,0.07,8,24),
        idx===0?matTrimA:matTrimB);
      ring.rotation.x=Math.PI/2;ring.position.set(tg.x,baseY+0.12,tg.z);
      scene.add(ring);spinners.push(ring);
      const orb=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),
        glow(kit.trimA,2.1));
      orb.position.set(tg.x,tg.y,tg.z);
      // Next-target read: the first (then each next, via objectiveHit)
      // orb is scaled up so sequence order is legible in-world.
      if(idx===0)orb.scale.setScalar(1.45);
      orb.userData.monumentObjective='mission-target';
      orb.userData.objectiveKey=tg.id;
      scene.add(orb);colliders.push(orb);spinners.push(orb);
      missionTargetOrbs.push({key:tg.id,orb});
      objectiveMeshes.push({key:tg.id,mesh:orb});
    });
  };
  /** Diagonal/vertical wall ledge: three ascending steps hugging the
   *  side wall to a ledge platform (secret cache or finale overlook). */
  const buildWallLedge=(x:number,rewardZ:number,topY:number)=>{
    const steps:[number,number][]=[[5.0,topY*0.33],[3.3,topY*0.65],
      [1.6,topY*0.96]];
    for(const [dz,h] of steps){
      const z=rewardZ+dz;
      box(2.2,0.35,2.0,matWall,x,h-0.175,z,{solid:'platform'});
      box(2.35,0.09,2.15,matTrimB,x,h+0.02,z,{solid:false,collide:false});
      cyl(0.22,0.34,Math.max(0.3,h),matDark,x,h/2,z,9,'prop');
    }
    box(2.6,0.4,5.2,matWall,x,topY-0.2,rewardZ-1.0,{solid:'platform'});
    box(2.75,0.1,5.35,matTrimA,x,topY+0.03,rewardZ-1.0,
      {solid:false,collide:false});
    cyl(0.3,0.45,Math.max(0.3,topY),matDark,x,topY/2,rewardZ-2.6,9,'prop');
  };
  const buildSecret=(secret:SecretPath)=>{
    const {reward}=secret;
    const ledge=secret.entrance==='diagonal-ledge'
      ||secret.entrance==='vertical-ledge';
    if(ledge)buildWallLedge(reward.x,reward.z,reward.y);
    const groundY=ledge?reward.y:terrain(reward.x,reward.z);
    // cache arch (posts + lintel) so the secret reads as a place
    for(const dz of[-1.35,1.35])
      box(0.45,2.9,0.45,matDark,reward.x,groundY+1.45,reward.z+dz,
        {solid:'prop'});
    box(0.55,0.45,3.3,matTrimA,reward.x,groundY+3.05,reward.z,
      {solid:false,collide:false});
    const pk=makePickup(secretPickupId(secret.id),
      secret.unlockable.kind,reward.x,groundY,reward.z);
    pk.amount=secret.unlockable.amount;
    pk.respawnSec=99999; // one-time cache, not a farmable pad
    pickupStates.push(pk);
    // guard interactable: destructible/utilizable, rotating by chapter
    const guardKind=(['barrel','crystal','cover'] as const)
      [level.chapter%3]!;
    if(ledge)addInteractable('barrel',reward.x,reward.z-2.2,
      {y:reward.y});
    else addInteractable(guardKind,reward.x,reward.z-3.4);
    // glow trail from the entrance toward the cache (subtle tell)
    for(let k=1;k<=3;k++){
      const tx=secret.entrancePos.x
        +(reward.x-secret.entrancePos.x)*k/4;
      const tz=secret.entrancePos.z
        +(reward.z-secret.entrancePos.z)*k/4;
      const dot=new THREE.Mesh(new THREE.CircleGeometry(0.32,14),
        glow(kit.trimB,1.1));
      dot.rotation.x=-Math.PI/2;
      dot.position.set(tx,terrain(tx,tz)+0.09,tz);
      scene.add(dot);
    }
  };
  /** Jump stack (post-monument section): four ascending platforms on
   *  the spine side of the flank partition — a divergent vertical
   *  route over the partition into the lane, or down onto the deck. */
  const buildJumpStack=(side:number,wp:{x:number;z:number;y:number})=>{
    const x=side*9.8;
    const steps:[number,number][]=[[6,1.4],[3.5,2.8],[1,4.2]];
    for(const [dz,h] of steps){
      const z=wp.z+dz;
      box(2.4,0.35,2.2,matWall,x,h-0.175,z,{solid:'platform'});
      box(2.55,0.09,2.35,matTrimB,x,h+0.02,z,{solid:false,collide:false});
      cyl(0.24,0.38,h,matDark,x,h/2,z,9,'prop');
    }
    box(2.6,0.4,3.0,matWall,x,4.4,wp.z-1.8,{solid:'platform'});
    box(2.75,0.1,3.15,matTrimA,x,4.63,wp.z-1.8,
      {solid:false,collide:false});
    cyl(0.28,0.42,4.6,matDark,x,2.3,wp.z-1.8,9,'prop');
    pickupStates.push(makePickup(
      `ch${level.chapter}-jumpstack-matter`,'matter',x,4.6,wp.z-1.8));
  };

  // =======================================================================
  // 0.24.16 GEOMETRY REBUILD LAYER (geometry.ts data): shaped sheet
  // footprints around the preserved anchors — zone plates, curved /
  // ellipse / maze walls, elevated bridges, flank ribbons + pickups,
  // landmark beacons. Diagonal walls/decks register sampled square
  // solids (a rotated long box's AABB would swallow the route).
  // =======================================================================
  const buildGeometryLayer=()=>{
    const geo=geometryOverride??geometryForChapter(level.chapter);
    // SEC zone plates (terrain-following tint, visual only)
    for(const zone of geo.zones){
      if(theme==='wonderland'&&zone.cz<-30)continue; // castle floor
      const segX=Math.max(4,Math.round(zone.w/4));
      const segZ=Math.max(4,Math.round(zone.d/4));
      const plateGeo=new THREE.PlaneGeometry(zone.w,zone.d,segX,segZ);
      plateGeo.rotateX(-Math.PI/2);
      const pos=plateGeo.attributes.position as THREE.BufferAttribute;
      for(let vi=0;vi<pos.count;vi++){
        const px=pos.getX(vi)+zone.cx,pz=pos.getZ(vi)+zone.cz;
        pos.setX(vi,px);pos.setZ(vi,pz);
        pos.setY(vi,terrain(px,pz)+0.055);
      }
      plateGeo.computeVertexNormals();
      const plate=new THREE.Mesh(plateGeo,new THREE.MeshBasicMaterial(
        {color:zone.color,transparent:true,opacity:0.13,
         depthWrite:false}));
      plate.name=`geometry-zone-${zone.sec}`;
      scene.add(plate);
    }
    // Shaped walls: visual chord + trim cap + sampled solids
    for(const w of geo.walls){
      const dx=w.bx-w.ax,dz=w.bz-w.az,len=Math.hypot(dx,dz);
      if(len<0.4)continue;
      const mx=(w.ax+w.bx)/2,mz=(w.az+w.bz)/2;
      const ry=-Math.atan2(dz,dx);
      const baseY=Math.min(terrain(w.ax,w.az),terrain(mx,mz),
        terrain(w.bx,w.bz));
      const mesh=box(len+0.5,w.h,0.9,matWall,mx,baseY+w.h/2,mz,
        {solid:false,ry});
      mesh.name=`geometry-wall-${w.label}`;
      box(len+0.5,0.28,1.08,matTrimA,mx,baseY+w.h+0.12,mz,
        {solid:false,collide:false,ry});
      const n=Math.max(1,Math.round(len/1.0));
      for(let k=0;k<=n;k++){
        const t=k/n,x=w.ax+dx*t,z=w.az+dz*t;
        const gy=terrain(x,z);
        solids.push(solid(x,z,1.15,1.15,gy-0.6,gy+w.h,'wall'));
      }
    }
    // Elevated bridges: segment decks + trim edges + sampled
    // platform solids + offset support pillars at vertices.
    for(const bridge of geo.bridges){
      const deckMat=theme==='clock'?matBrass:matCover;
      for(let i=1;i<bridge.points.length;i++){
        const a=bridge.points[i-1]!,b=bridge.points[i]!;
        const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        if(len<0.4)continue;
        const mx=(a.x+b.x)/2,mz=(a.z+b.z)/2,my=(a.y+b.y)/2;
        const ry=-Math.atan2(dz,dx);
        const deck=box(len+0.4,0.35,bridge.width,deckMat,mx,my-0.18,mz,
          {solid:false,ry});
        deck.name=`geometry-bridge-${bridge.id}`;
        const px=-dz/len,pz=dx/len;
        for(const side of[-1,1])
          box(len+0.4,0.14,0.3,side<0?matTrimA:matTrimB,
            mx+px*side*(bridge.width/2-0.16),my+0.03,
            mz+pz*side*(bridge.width/2-0.16),
            {solid:false,collide:false,ry});
        const n=Math.max(1,Math.round(len/1.2));
        for(let k=0;k<=n;k++){
          const t=k/n,x=a.x+dx*t,z=a.z+dz*t,y=a.y+(b.y-a.y)*t;
          solids.push(solid(x,z,bridge.width,bridge.width,
            y-0.4,y,'platform'));
        }
      }
      bridge.points.forEach((pt,idx)=>{
        if(pt.y<1.6||idx===0||idx===bridge.points.length-1)return;
        const side=idx%2?1:-1;
        const next=bridge.points[idx+1]!;
        const dx=next.x-pt.x,dz=next.z-pt.z,len=Math.hypot(dx,dz)||1;
        const ox=pt.x+(-dz/len)*side*(bridge.width/2+0.5);
        const oz=pt.z+(dx/len)*side*(bridge.width/2+0.5);
        cyl(0.3,0.48,pt.y,matDark,ox,pt.y/2,oz,10,'prop');
      });
    }
    // Flank ribbons + a pickup at each flank's midpoint so the
    // loop/flank is worth taking (never required: fallback route).
    const flankMat=new THREE.MeshBasicMaterial({color:CYAN,
      transparent:true,opacity:0.4,depthWrite:false});
    geo.flanks.forEach((flank,fi)=>{
      for(let i=1;i<flank.points.length;i++){
        const a=flank.points[i-1]!,b=flank.points[i]!;
        const len=Math.hypot(b.x-a.x,b.z-a.z);
        if(len<0.4)continue;
        const seg=new THREE.Mesh(new THREE.PlaneGeometry(0.55,len),
          flankMat);
        seg.rotation.x=-Math.PI/2;
        seg.rotation.z=Math.atan2(b.x-a.x,b.z-a.z);
        const mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;
        seg.position.set(mx,
          Math.max(terrain(mx,mz),(a.y+b.y)/2)+0.09,mz);
        seg.name=`geometry-flank-${flank.id}`;
        scene.add(seg);
      }
      const mid=flank.points[Math.floor(flank.points.length/2)]!;
      const kinds=['health','ammo','coin','matter'] as const;
      pickupStates.push(makePickup(
        `ch${level.chapter}-flank-${fi}`,kinds[fi%4]!,
        mid.x,Math.max(mid.y,terrain(mid.x,mid.z)),mid.z));
    });
    // Landmark beacons: tall thin pillar + spinning gem, visible
    // across the widened footprint (visual only, no solid).
    for(const lm of geo.landmarks){
      if(inCastle(lm.x,lm.z))continue; // no pole through the arena
      const baseY=terrain(lm.x,lm.z);
      const pillar=cyl(0.14,0.26,Math.max(2,lm.y-baseY),matDark,
        lm.x,baseY+Math.max(2,lm.y-baseY)/2,lm.z,8,false);
      pillar.name=`geometry-landmark-${lm.label}`;
      const gem=new THREE.Mesh(new THREE.OctahedronGeometry(0.55),
        glow(PINK,2.0));
      gem.position.set(lm.x,lm.y+0.6,lm.z);
      scene.add(gem);spinners.push(gem);
    }
  };
  buildGeometryLayer();

  level.sections.forEach((s,i)=>{
    const wp=s.waypoint;
    const light=new THREE.PointLight(kit.trimA,30,36,1.9);
    light.position.set(wp.x,7,wp.z+3);scene.add(light);
    const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(0.42),
      glow(i===level.sections.length-1?PINK:CYAN,2.0));
    beacon.position.set(wp.x,wp.y+4.6,wp.z);
    scene.add(beacon);beacons.push(beacon);spinners.push(beacon);
    // 0.24.14 schematic landmark signposts: every SEC-1..4 that maps
    // to this director section gets a glowing in-world sign naming
    // the sheet section + its landmarks, at the phase waypoint when
    // the SEC is a monument phase. Visual only (no solid/collider),
    // offset off the route spine so it never blocks a fight lane.
    level.schematic.sections
      .filter(ss=>ss.mapsTo.sectionId===s.id)
      .forEach((ss,k)=>{
        const phase=ss.mapsTo.phaseId
          ?s.phases?.find(ph=>ph.id===ss.mapsTo.phaseId):undefined;
        const anchor=phase?.waypoint??wp;
        if(inCastle(anchor.x,anchor.z))return; // arena stays clean
        const side=(i+k)%2?1:-1;
        const sx=Math.max(B.minX+2,Math.min(B.maxX-2,anchor.x+side*6.5));
        const sz=anchor.z+4.5+k*1.5;
        const sy=Math.max(terrain(sx,sz),anchor.y);
        const grp=new THREE.Group();
        grp.name=`schematic-landmark-${ss.id}`;
        const post=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.13,2.6,8),
          matDark);
        post.position.set(0,1.3,0);grp.add(post);
        const gem=new THREE.Mesh(new THREE.OctahedronGeometry(0.3),
          glow(ss.id==='SEC-4'?PINK:GOLD,1.9));
        gem.position.set(0,2.85,0);grp.add(gem);spinners.push(gem);
        const cv=document.createElement('canvas');
        cv.width=512;cv.height=128;
        const c=cv.getContext('2d')!;
        c.fillStyle='rgba(7,3,18,0.82)';
        c.beginPath();c.roundRect(6,6,500,116,18);c.fill();
        c.strokeStyle=ss.id==='SEC-4'?'#ff2d95':'#ffc440';
        c.lineWidth=4;c.stroke();
        c.textAlign='center';
        c.fillStyle='#ffffff';c.font='900 40px system-ui,sans-serif';
        c.fillText(`${ss.id} · ${ss.name.toUpperCase()}`,256,56,480);
        c.fillStyle='#a5f3fc';c.font='600 25px system-ui,sans-serif';
        c.fillText(ss.landmarks.join(' · '),256,96,480);
        const tex=new THREE.CanvasTexture(cv);
        tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
        const label=new THREE.Sprite(new THREE.SpriteMaterial(
          {map:tex,transparent:true,depthWrite:false}));
        label.scale.set(7.2,1.8,1);label.position.set(0,3.9,0);
        grp.add(label);
        grp.position.set(sx,sy,sz);
        scene.add(grp);
      });
    const isMonument=s.kind==='monument';
    // elevated deck + stairs + ramp (the "no stairs" fix, every chapter)
    // Monument sections bring their own bespoke geometry (above).
    if(isMonument){
      // threshold beacon ring at the monument door / lake shore
      const ring=new THREE.Mesh(new THREE.TorusGeometry(2.6,0.12,8,36),
        glow(GOLD,1.7));
      ring.rotation.x=Math.PI/2;
      ring.position.set(s.checkpoint.x,s.checkpoint.y+0.25,s.checkpoint.z);
      scene.add(ring);spinners.push(ring);
    }else if(wp.y>=2){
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
    if(!isMonument){
      addDestructible(wp.x+(i%2?9.5:-9.5),wp.z-3,i);
      if(i===2)addDestructible(wp.x+(i%2?-10:10),wp.z+6,i);
      // themed set dressing per section
      dressSection(theme,s,i,wp);
      // Pass 5: rotate interactable set per non-monument section so
      // every chapter gets chain barrels, crystal+switch, hanging+cover
      const ordinal=nonMonumentOrdinal++;
      const clampX=(x:number)=>Math.max(B.minX+2.5,Math.min(B.maxX-2.5,x));
      // flank side: same side as the waypoint offset (never the spine)
      const away=wp.x!==0?Math.sign(wp.x):(i%2?-1:1);
      if(ordinal===0){
        const bx=clampX(wp.x+away*7);
        addInteractable('barrel',bx,wp.z+4);
        addInteractable('barrel',clampX(bx+away*3.4),wp.z+4.6);
      }else if(ordinal===1){
        const cx=clampX(wp.x+away*8);
        const crystal=addInteractable('crystal',cx,wp.z+5);
        addInteractable('switch',clampX(cx-away*4.6),wp.z+5,
          {linkedId:crystal.id});
      }else{
        // Keep destructible cover off the route spine (Ch.1 authored
        // route bends through the generic offset — audit caught it).
        let coverX=clampX(wp.x+away*6.5);const coverZ=wp.z+6;
        const routeDist=(x:number,z:number)=>{
          let best=Infinity;
          for(let ri=0;ri<level.route.length-1;ri++){
            const ra=level.route[ri]!,rb=level.route[ri+1]!;
            const dx=rb.x-ra.x,dz=rb.z-ra.z;
            const t=Math.max(0,Math.min(1,
              ((x-ra.x)*dx+(z-ra.z)*dz)/(dx*dx+dz*dz||1)));
            best=Math.min(best,Math.hypot(x-(ra.x+dx*t),z-(ra.z+dz*t)));
          }
          return best;
        };
        // 0.24.16: curved routes can run along the shift direction
        // (Ch.2 spire cover chased the route west); try both sides.
        for(let k=1;k<=6&&routeDist(coverX,coverZ)<3.2;k++){
          const east=clampX(coverX+1.8*k),west=clampX(coverX-1.8*k);
          coverX=routeDist(east,coverZ)>=routeDist(west,coverZ)
            ?east:west;
        }
        addInteractable('cover',coverX,coverZ,{ry:away*0.3});
      }
      // pickups: health at the checkpoint, ammo/coin in the fight
      // health at the section's south entrance (checkpoint offsets
      // land inside monument/gate walls in several chapters)
      const unbury=(x:number,z:number)=>{
        let px=x;
        for(let k=0;k<8;k++){
          const py=terrain(px,z);
          const buried=solids.some(b=>b.bottom<1&&b.top>py+0.9
            &&px>b.minX&&px<b.maxX&&z>b.minZ&&z<b.maxZ)
            // tea banquet solid (Chris v4 -3,5 4x36.5) authored later
            ||(level.id==='ch4-wonderland'&&px>-5&&px<-1&&z>-13.25&&z<23.25);
          if(!buried)break;
          px+=2.5;
        }
        return px;
      };
      const hx=unbury(clampX(wp.x-away*4),wp.z+8.5);
      pickupStates.push(makePickup(
        `ch${level.chapter}-pickup-${pickupStates.length}`,'health',
        hx,terrain(hx,wp.z+8.5),wp.z+8.5));
      const ax=unbury(clampX(wp.x-away*5),wp.z+1);
      pickupStates.push(makePickup(
        `ch${level.chapter}-pickup-${pickupStates.length}`,
        ordinal===1?'coin':'ammo',
        ax,terrain(ax,wp.z+1),wp.z+1));
      // Sculta dressing at the section entrance (solid cover)
      const scultaId=['barricade','dream-crate','lantern'][ordinal%3]!;
      const sx2=clampX(wp.x+(ordinal%2?12:-12)),sz2=wp.z+7.5;
      scultaPlacements.push({id:scultaId,x:sx2,y:terrain(sx2,sz2),
        z:sz2,ry:ordinal%2?-0.4:0.4});
      solids.push(solid(sx2,sz2,scultaId==='barricade'?2.4:1.1,
        scultaId==='barricade'?0.7:1.1,terrain(sx2,sz2),
        terrain(sx2,sz2)+(scultaId==='lantern'?2.17:1.1),
        scultaId==='lantern'?'prop':'cover'));
    }
    // --- District spine+loop geometry (Halo overhead audit Dec 14) ---
    // A thin partition wall splits a flank lane off the spine; the lane
    // runs parallel, holds cover + a terrain/banner GLB, and rejoins
    // ahead (both ends open — never a dead end, never behind a gate).
    // Even sections: full loop lane. Odd sections: shorter branch lane
    // beside the elevated deck (stairs up / ramp down already there).
    if(!isMonument){
      const side=wp.x<0?1:-1;               // lane opposite the waypoint
      const laneX=side*16, wallX=side*11;
      const halfLen=i%2===0?7.5:5.5;
      // 0.17 side doors: the partition is segmented with a framed
      // door gap (position rotates by chapter/section so no two
      // chapters read the same), plus the secret-path door when this
      // section anchors one — a puzzle door is filled with shootable
      // cover the player shreds (or vaults) to slip through.
      const secretHere=secretForSection(level.id,s.id);
      const doorZ=wp.z+[-4.5,0,4.5][(level.chapter+i)%3]!;
      const gaps=[doorZ];
      if(secretHere&&(secretHere.entrance==='side-door'
          ||secretHere.entrance==='puzzle-door')){
        if(Math.abs(secretHere.entrancePos.z-doorZ)<4.2)gaps.length=0;
        gaps.push(secretHere.entrancePos.z);
      }
      gaps.sort((a,b)=>b-a);
      const wallSeg=(zSouth:number,zNorth:number)=>{
        if(zSouth-zNorth<0.4)return;
        box(0.9,4.6,zSouth-zNorth,matWall,wallX,2.3,(zSouth+zNorth)/2);
        box(1.1,0.35,zSouth-zNorth,i%2?matTrimB:matTrimA,wallX,4.75,
          (zSouth+zNorth)/2,{solid:false,collide:false});
      };
      let cursor=wp.z+halfLen;
      for(const gz of gaps){
        wallSeg(cursor,gz+1.6);
        for(const dz of[-1.85,1.85])
          box(1.1,3.4,0.5,matDark,wallX,1.7,gz+dz);
        box(1.1,0.5,4.2,i%2?matTrimA:matTrimB,wallX,3.65,gz,
          {solid:false,collide:false});
        if(secretHere?.entrance==='puzzle-door'
          &&gz===secretHere.entrancePos.z)
          addInteractable('cover',wallX,gz,{ry:Math.PI/2});
        cursor=gz-1.6;
      }
      wallSeg(cursor,wp.z-halfLen);
      // lane cover so the flank is a real fight, not a corridor.
      // 0.24.16: skip the north cover when it would sit in the
      // divider gate gap (curved routes move gaps onto the lane;
      // Ch.2 lake gate was sealed by its own lane cover).
      box(4.2,1.5,1.15,matCover,laneX,terrain(laneX,wp.z+2.5)+0.75,wp.z+2.5,
        {solid:'cover',ry:side*0.2});
      const nextSec=level.sections[i+1];
      const gateBlocksCover=nextSec
        &&Math.abs(wp.z-3-gateZBetween(s,nextSec))<2.6
        &&Math.abs(laneX-routeXAt(gateZBetween(s,nextSec)))<6;
      if(!gateBlocksCover)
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
    if(!isMonument){
      // Pass 5 flank-lane interactables: bounce pad (lift volume) in
      // sections 0/2, hanging crate + linked switch over the lane in 2
      const ordinal=level.sections.slice(0,i)
        .filter(sec=>sec.kind!=='monument').length;
      const side=wp.x<0?1:-1,laneX=side*16;
      if(ordinal!==1){
        // south end of the lane: landmark pillars sit at wp.z, lane
        // cover at wp.z+2.5/-3 — pad disc clears both
        const padZ=wp.z+5.4,gy=terrain(laneX,padZ);
        const pad=bouncePadVisual(kit.trimB,palette);
        pad.group.position.set(laneX,gy,padZ);scene.add(pad.group);
        spinners.push(pad.ring);
        bouncePads.push({x:laneX,y:gy,z:padZ,liftVel:15.5});
        bounceVolumes.push(bouncePadVolume(
          `ch${level.chapter}-bounce-${ordinal}`,laneX,padZ,gy,15.5));
      }else{
        const hz=wp.z-5,hy=terrain(laneX,hz)+3.6;
        box(10.5,0.35,0.35,matDark,side*16,hy+3.15,hz,
          {solid:false,collide:false});
        const hanging=addInteractable('hanging',laneX,hz,{y:hy});
        addInteractable('switch',side*9.6,hz,{linkedId:hanging.id});
      }
    }
    if(!isMonument){
      // 0.17 kit: puzzle targets, secret path, divergent verticals
      buildMissionTargets(s);
      const secretHere=secretForSection(level.id,s.id);
      if(secretHere)buildSecret(secretHere);
      const side=wp.x<0?1:-1;
      if(i===2)buildJumpStack(side,wp);
      if(i===3){
        // finale diagonal wall-ledge overlook (matter + barrel)
        buildWallLedge(side*18.8,wp.z-0.8,2.6);
        pickupStates.push(makePickup(
          `ch${level.chapter}-finale-ledge-matter`,'matter',
          side*18.8,2.6,wp.z-0.8));
        addInteractable('barrel',side*18.8,wp.z-3.0,{y:2.6});
      }
    }
    // divider gate to the next section (offset gap = S-curve)
    const next=level.sections[i+1];
    if(next){
      const gateZ=gateZBetween(s,next);
      // Chris Ch.4 barriers Dec 24: authored walls + gate at the gap
      // his route uses (hall: west passage; mushroom: east passage
      // past the z6 west barrier; tea: castle-road centre gap).
      const ch4Gate=level.id==='ch4-wonderland'
        ?[{gapX:-24,gapHalf:8.5,wallL:B.minX-1.5,wallR:B.maxX+1.5},
          {gapX:6,gapHalf:15,wallL:B.minX-1.5,wallR:B.maxX+1.5},
          {gapX:0,gapHalf:5.5,wallL:B.minX-1.5,wallR:B.maxX+1.5}][i]:undefined;
      // Chris Ch.1 district Dec 25: dividers span the authored city
      // so lower wings cannot bypass the tower; the Gearworks gate
      // gap is the east route (x49), the Warden gate gap is east too
      // (entry itself is the side gate built below).
      const ch1Gate=level.id==='ch1-gearheart-run'
        ?[{gapX:routeXAt(gateZ),gapHalf:3.6,wallL:B.minX-1.5,wallR:B.maxX+1.5},
          {gapX:routeXAt(gateZ),gapHalf:3.6,wallL:B.minX-1.5,wallR:B.maxX+1.5},
          {gapX:34,gapHalf:5,wallL:B.minX-1.5,wallR:B.maxX+1.5},
          {gapX:49,gapHalf:6,wallL:B.minX-1.5,wallR:B.maxX+1.5}][i]:undefined;
      const authoredGate=ch4Gate??ch1Gate;
      const gapX=authoredGate?.gapX??routeXAt(gateZ);
      const gapHalf=authoredGate?.gapHalf??3.6;
      const wallL=authoredGate?.wallL??B.minX-1.5,wallR=authoredGate?.wallR??B.maxX+1.5;
      const leftW=(gapX-gapHalf)-wallL,rightW=wallR-(gapX+gapHalf);
      // Divider + gate are 16m tall (Chris playtest Dec 22): bounce
      // pads launch ~12m, so the old 6.4m wall was a ramp over every
      // section gate — the rest of the level never spawned.
      if(leftW>0.5)box(leftW,16,1.3,matWall,wallL+leftW/2,8,gateZ);
      if(rightW>0.5)box(rightW,16,1.3,matWall,wallR-rightW/2,8,gateZ);
      box(1,16,1.3,matDark,gapX-gapHalf-0.4,8,gateZ);
      box(1,16,1.3,matDark,gapX+gapHalf+0.4,8,gateZ);
      box(gapHalf*2+2,1,1.3,i%2?matTrimB:matTrimA,gapX,5.6,gateZ,
        {solid:false,collide:false});
      const gateMat=std({color:kit.trimA,transparent:true,opacity:0.2,
        emissive:kit.trimA,emissiveIntensity:1.1,roughness:0.25,
        side:THREE.DoubleSide});
      const gate=new THREE.Mesh(new RoundedBoxGeometry(gapHalf*2,16,0.3,2,0.14),gateMat);
      gate.position.set(gapX,8,gateZ);scene.add(gate);colliders.push(gate);
      for(const cy of[3.4,4.4]){
        const chev=new THREE.Mesh(new THREE.ConeGeometry(0.55,1.1,4),
          glow(i%2?kit.trimB:kit.trimA,2.2));
        chev.rotation.x=Math.PI;chev.rotation.y=Math.PI/4;
        chev.position.set(gapX,cy,gateZ+1.1);scene.add(chev);
        spinners.push(chev);
      }
      const gs=solid(gapX,gateZ,gapHalf*2,0.5,0,16,'gate');
      solids.push(gs);gates.push({mesh:gate,solidRef:gs});
      pulsers.push({m:gateMat,phase:i*1.3});
    }
  });

  // Chris Ch.4 placement props Dec 24: destructible mushrooms at his
  // coords, tea table + teacup cover, tea-river covert strip, and the
  // random-grenade-mod secret cache between the still guards.
  if(level.id==='ch4-wonderland'){
    addDestructible(-3,50,0);addDestructible(-25,42,1);
    addDestructible(4,58,0); // Chris v4 exact mushroom coords
    // Procedural tea set = fallback. 0.24.3: new tea-table GLB
    // (Chris pack Dec 24, LOD1 table-only: chairs/candelabra/place
    // settings, idle flame flicker + cups_rattle/table_shake/
    // chair_tip) replaces the table; the giant cover cups split out
    // of the previous GLB into wonderland-tea-cups (same transforms,
    // cup cover solids below stay authoritative).
    // Chris v4 exact: long north-south banquet (-3,5), footprint
    // 4 x 36.5, rot180, along the tea river's west bank. Built on
    // as three GLB table segments end-to-end (no grotesque stretch);
    // procedural fallback is the full exact footprint.
    const teaTableProcedural:THREE.Object3D[]=[];
    teaTableProcedural.push(box(4,1.1,36.5,matCover,-3,
      terrain(-3,5)+0.55,5,{solid:false}));
    teaTableProcedural.push(box(4.4,0.22,36.9,matTrimA,-3,
      terrain(-3,5)+1.2,5,{solid:false,collide:false}));
    // Table solid: exact footprint, cover height 1.1 under the
    // 1.54 m tabletop+candelabra read. Giant teapot (-2,-3) hovers
    // over the banquet's north stretch; defend ring stays east bank.
    solids.push(solid(-3,5,4,36.5,0,1.1,'cover'));
    const teaCupProcedural:THREE.Object3D[]=[];
    for(const [cx,cz] of [[2,10],[12,4],[2,-2],
        [2,16]] as const){ // Chris v4 teacup cover (2,10)/(12,4) + east-bank pair
      teaCupProcedural.push(cyl(1.05,0.8,1.5,
        std({color:'#fdf6ec',roughness:0.35}),cx,
        terrain(cx,cz)+0.75,cz,20,'cover'));
      teaCupProcedural.push(cyl(1.5,1.5,0.16,
        std({color:'#f5d8e8',roughness:0.4}),cx,
        terrain(cx,cz)+0.08,cz,22,false));
    }
    // Mad-turn trigger (wave-2 cutscene via Game): one-shot clips
    // over the idle loop; queued until the GLB + mixer exist.
    let teaMixer:THREE.AnimationMixer|null=null;
    let teaClips:THREE.AnimationClip[]=[];
    let teaMadPending=false;
    const playTeaMad=()=>{
      if(!teaMixer){teaMadPending=true;return}
      for(const name of['cups_rattle','table_shake','chair_tip']){
        const clip=teaClips.find(a=>a.name===name);
        if(!clip)continue;
        const act=teaMixer.clipAction(clip);
        act.setLoop(THREE.LoopOnce,1);act.clampWhenFinished=false;
        act.reset().play();
      }
    };
    teaPartyMadTrigger=playTeaMad;
    void assets.loadTerrain('wonderland-tea-party')
      .then(({group,source,animations})=>{
      if(source!=='glb')return;
      for(const o of teaTableProcedural)o.visible=false;
      // Model table runs north-south = Chris v4 banquet axis.
      // Three segments fill the exact 36.5 m footprint; centre
      // segment carries the mixer/idle/mad-turn clips, flanks are
      // static clones (shared geometry, no extra draw setup).
      group.position.set(-3,0.14,5);group.rotation.y=Math.PI;
      for(const dz of[-12.17,12.17]){
        const seg=group.clone(true);
        seg.position.set(-3,0.14,5+dz);seg.rotation.y=Math.PI;
        seg.traverse(o=>{if(o instanceof THREE.Mesh){
          o.receiveShadow=true;
          o.castShadow=!/flame|setcup|plate|spare|stack|centre/
            .test(o.name);}});
        scene.add(seg);
      }
      group.traverse(o=>{
        if(o instanceof THREE.Mesh){
          o.receiveShadow=true;
          // Selective casters: furniture yes, flames/place settings
          // no (tiny, animated, shadow-map noise).
          o.castShadow=!/flame|setcup|plate|spare|stack|centre/
            .test(o.name);
        }
      });
      scene.add(group);
      teaClips=animations??[];
      teaMixer=new THREE.AnimationMixer(group);
      const idle=teaClips.find(a=>a.name==='idle');
      if(idle)teaMixer.clipAction(idle).play(); // flame flicker loop
      const mixer=teaMixer;
      monumentAnims.push(dt=>mixer.update(dt));
      if(teaMadPending){teaMadPending=false;playTeaMad()}
    }).catch(()=>{/* procedural tea table stays */});
    void assets.loadTerrain('wonderland-tea-cups')
      .then(({group,source})=>{
      if(source!=='glb')return;
      for(const o of teaCupProcedural)o.visible=false;
      group.position.set(-3,0,5);group.rotation.y=Math.PI;
      group.traverse(o=>{
        if(o instanceof THREE.Mesh){
          o.castShadow=true;o.receiveShadow=true;
        }
      });
      scene.add(group);
    }).catch(()=>{/* procedural cover cups stay */});
    const river=new THREE.Mesh(new THREE.PlaneGeometry(4.2,36),
      std({color:'#7a3a14',roughness:0.15,emissive:'#3a1a05',
        emissiveIntensity:0.5,transparent:true,opacity:0.92}));
    river.rotation.x=-Math.PI/2;
    // 0.24.26: visual channel east of the banquet footprint
    // (was slicing through the table legs); covert volume below
    // keeps its authored extent.
    river.position.set(-0.4,0.16,7);
    scene.add(river);
    monumentVolumes.push({id:'tea-river',kind:'water',minX:-4.75,
      maxX:0.75,minZ:-11,maxZ:25,bottom:-0.4,top:0.16,surfaceY:0.16,
      drainDps:0,slowMul:0.6,covert:true});
    // grenade-mod secret cache (-26,32): arch + one-time ammo cache
    for(const dz of[-1.35,1.35])
      box(0.45,2.9,0.45,matDark,-26,terrain(-26,32)+1.45,32+dz,
        {solid:'prop'});
    box(0.55,0.45,3.3,glow(GOLD,1.6),-26,terrain(-26,32)+3.05,32,
      {solid:false,collide:false});
    // Castle: procedural build (buildCastleMonument) carries all
    // collision/gate logic; 0.24.12 dark-gothic modeled shell
    // replaces its visuals when loaded (loader below).
    // Hall of Doors gate at Chris v4 exact (-26,37), w9: the west
    // passage into the Mushroom wing (divider gate gapX -24,z36).
    // Flank solids + gate solid until hall clears, then open clip.
    solids.push(solid(-29.2,37,2.6,1,0,7,'wall'));
    solids.push(solid(-22.8,37,2.6,1,0,7,'wall'));
    const doorGateSolid=solid(-26,37,4.4,1,0,5,'gate');
    solids.push(doorGateSolid);
    void assets.loadTerrain('wonderland-gate').then(({group,source,animations})=>{
      if(source!=='glb')return;
      group.position.set(-26,0,37);group.rotation.y=0;
      group.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true});
      scene.add(group);
      const mixer=new THREE.AnimationMixer(group);
      const idle=animations?.find(a=>a.name==='idle');
      if(idle)mixer.clipAction(idle).play();
      let opened=false;
      monumentAnims.push((dt)=>{
        mixer.update(dt);
        if(!opened&&objective>0){
          opened=true;
          const si=solids.indexOf(doorGateSolid);
          if(si>=0)solids.splice(si,1);
          const open=animations?.find(a=>a.name==='open');
          if(open){
            const act=mixer.clipAction(open);
            act.setLoop(THREE.LoopOnce,1);act.clampWhenFinished=true;
            act.reset().play();
          }
        }
      });
    }).catch(()=>{/* divider gate still carries progression */});
    // 0.24.18 updated dark-gothic card castle (Chris Dec 26, kit
    // v0.3.0): exterior/hall LOD0/1/2 + causeway LOD0/LOD2 at the
    // pack anchor (0,0,-56), +Z front, floors authored at y0.02/0.04
    // so the LOD sits at y=0 (0.24.12 shell needed -0.2). LOD switch
    // [0,25,60] (kit manifest; LOD2 is 2.6k/2.3k tris, cheap) —
    // causeway keeps [0,55] (LOD0 only 6.7k, chains read far).
    // Modeled gate bars WIN over the procedural gold bars (present
    // in every exterior LOD at the exact gate solid, z-40/y0..5):
    // procedural bars hide when the exterior loads and remain the
    // fallback if it never does. Procedural collision/gate solid
    // stay authoritative (plus the COL side-wall/parapet solids and
    // hall-gap spans in buildCastleMonument). Procedural castle
    // hides only once exterior+hall both load; any failure keeps
    // the procedural castle exactly as before.
    {
      type GateLevel={retract?:THREE.AnimationAction;
        drop?:THREE.AnimationAction;barsNode?:THREE.Object3D};
      type BridgeLevel={lower?:THREE.AnimationAction;
        raise?:THREE.AnimationAction;deckNode?:THREE.Object3D};
      const shellPiece=(ids:string[],dists:number[],
          kind:'exterior'|'hall'|'causeway'|'drawbridge')=>
        Promise.all(ids.map(id=>assets.loadTerrain(id)))
        .then(loaded=>{
          if(loaded.some(l=>l.source!=='glb'))return null;
          const lod=new THREE.LOD();
          const mixers:THREE.AnimationMixer[]=[];
          const gateLevels:GateLevel[]=[];
          const bridgeLevels:BridgeLevel[]=[];
          loaded.forEach((l,i)=>{
            l.group.traverse(o=>{
              if(o instanceof THREE.Mesh){
                o.castShadow=true;o.receiveShadow=true;
              }
            });
            lod.addLevel(l.group,dists[i]??55);
            // Per-LOD mixers (LOD0+1 ship clips, LOD2 static): loops
            // run on both so an LOD swap mid-sway never pops.
            const clips=l.animations??[];
            if(clips.length){
              const mixer=new THREE.AnimationMixer(l.group);
              mixers.push(mixer);
              // 0.24.28 pack v0.4.0: banner_sway_P renamed
              // banner_cloth_P; heart pulse + hall light shafts
              // join the always-on loops.
              const loops=kind==='exterior'
                ?['suit_spire_rotate','banner_cloth_P',
                  'heart_crest_pulse']
                :kind==='hall'?['chandelier_sway_P',
                  'banner_cloth_P','light_shaft_breathe']:[];
              for(const name of loops){
                const clip=clips.find(a=>a.name===name);
                if(clip)mixer.clipAction(clip).play();
              }
              if(kind==='exterior'){
                const gl:GateLevel={};
                const retract=clips.find(
                  a=>a.name==='gate_bars_retract');
                const drop=clips.find(a=>a.name==='gate_bars_drop');
                if(retract){
                  gl.retract=mixer.clipAction(retract);
                  gl.retract.setLoop(THREE.LoopOnce,1);
                  gl.retract.clampWhenFinished=true;
                }
                if(drop){
                  gl.drop=mixer.clipAction(drop);
                  gl.drop.setLoop(THREE.LoopOnce,1);
                  gl.drop.clampWhenFinished=true;
                }
                gateLevels.push(gl);
              }
              if(kind==='drawbridge'){
                const bl:BridgeLevel={};
                const lower=clips.find(
                  a=>a.name==='drawbridge_lower');
                const raise=clips.find(
                  a=>a.name==='drawbridge_raise');
                if(lower){
                  bl.lower=mixer.clipAction(lower);
                  bl.lower.setLoop(THREE.LoopOnce,1);
                  bl.lower.clampWhenFinished=true;
                }
                if(raise){
                  bl.raise=mixer.clipAction(raise);
                  bl.raise.setLoop(THREE.LoopOnce,1);
                  bl.raise.clampWhenFinished=true;
                }
                bridgeLevels.push(bl);
              }
            }else if(kind==='drawbridge'){
              // LOD2 ships no clips; deck node lerps rotation so
              // raised/lowered reads at range (rest = lowered).
              const deckNode=l.group.getObjectByName(
                'drawbridge_deck');
              if(deckNode)bridgeLevels.push({deckNode});
            }else if(kind==='exterior'){
              // LOD2 has no clips: its gate_bars node (kept unmerged
              // by the optimize.ts name exemption) is lerped by the
              // gate state machine so the gate state reads at range.
              const barsNode=l.group.getObjectByName('gate_bars');
              if(barsNode){
                if(monumentPhaseVisual>=1)barsNode.position.y=7.6;
                gateLevels.push({barsNode});
              }
            }
          });
          lod.position.set(0,0,-56);
          scene.add(lod);
          if(kind==='exterior'){
            // Gate state machine: retract one-shot clamped when the
            // drawbridge phase completes (phase>=1, same trigger
            // that removes the gate solid); drop on section reset
            // via castleGateDrop (resetObjectives, restore only).
            // Both LOD0+1 actions fire together, staying in sync
            // across the 25m LOD swap. Loading after the phase
            // already completed snaps to the retracted pose.
            let gateOpen=false,dropPending=false;
            const snapOpen=monumentPhaseVisual>=1;
            castleGateDrop=()=>{dropPending=true};
            monumentAnims.push(dt=>{
              for(const m of mixers)m.update(dt);
              if(!gateOpen&&monumentPhaseVisual>=1){
                gateOpen=true;
                for(const gl of gateLevels){
                  gl.drop?.stop();
                  if(gl.retract){
                    gl.retract.reset().play();
                    if(snapOpen)gl.retract.time=
                      gl.retract.getClip().duration;
                  }
                }
              }
              if(dropPending){
                dropPending=false;
                if(gateOpen){
                  gateOpen=false;
                  for(const gl of gateLevels){
                    gl.retract?.stop();
                    gl.drop?.reset().play();
                  }
                }
              }
              for(const gl of gateLevels)if(gl.barsNode){
                const target=gateOpen?7.6:2.5;
                gl.barsNode.position.y+=(target
                  -gl.barsNode.position.y)*Math.min(1,dt*2.2);
              }
            });
          }else if(kind==='drawbridge'){
            // 0.24.28 animated drawbridge (pack v0.4.0): rest pose
            // is lowered, so snap to raised (raise clip end,
            // clamped) until the winch phase completes
            // (monumentPhaseVisual>=1, same trigger as gate bars),
            // then play drawbridge_lower; section reset plays
            // drawbridge_raise via castleBridgeRaise. Loading
            // after the phase completed stays lowered. The deck
            // platform solid is unchanged (gate solid stays the
            // authoritative block, as shipped).
            let bridgeDown=false,raisePending=false;
            const snapDown=monumentPhaseVisual>=1;
            castleBridgeRaise=()=>{raisePending=true};
            if(!snapDown)for(const bl of bridgeLevels){
              if(bl.raise){bl.raise.reset().play();
                bl.raise.time=bl.raise.getClip().duration;}
              if(bl.deckNode)bl.deckNode.rotation.x=-1.13;
            }
            monumentAnims.push(dt=>{
              for(const m of mixers)m.update(dt);
              if(!bridgeDown&&monumentPhaseVisual>=1){
                bridgeDown=true;
                for(const bl of bridgeLevels){
                  bl.raise?.stop();
                  if(bl.lower){
                    bl.lower.reset().play();
                    if(snapDown)bl.lower.time=
                      bl.lower.getClip().duration;
                  }
                }
              }
              if(raisePending){
                raisePending=false;
                if(bridgeDown){
                  bridgeDown=false;
                  for(const bl of bridgeLevels){
                    bl.lower?.stop();
                    bl.raise?.reset().play();
                  }
                }
              }
              for(const bl of bridgeLevels)if(bl.deckNode){
                const target=bridgeDown?0:-1.13;
                bl.deckNode.rotation.x+=(target
                  -bl.deckNode.rotation.x)*Math.min(1,dt*1.4);
              }
            });
          }else if(mixers.length){
            monumentAnims.push(dt=>{
              for(const m of mixers)m.update(dt)});
          }
          return lod;
        }).catch(()=>null);
      void Promise.all([
        shellPiece(['wonderland-castle-exterior-lod0',
          'wonderland-castle-exterior',
          'wonderland-castle-exterior-lod2'],[0,25,60],'exterior'),
        shellPiece(['wonderland-castle-hall-lod0',
          'wonderland-castle-hall',
          'wonderland-castle-hall-lod2'],[0,25,60],'hall'),
      ]).then(([ext,hall])=>{
        if(ext){
          // Modeled bars/floor replace the procedural pair.
          for(const o of castleGateBars)o.visible=false;
          for(const o of castleShellDressing)o.visible=false;
        }
        if(hall){
          for(const o of castleHallDressing)o.visible=false;
          // Relocate procedural column solids onto the modeled
          // hall columns (CASTLE_HALL_COLUMN_SOLIDS); the two
          // surplus solids collapse to degenerate boxes.
          castleColumnSolids.forEach((sol,i)=>{
            const col=CASTLE_HALL_COLUMN_SOLIDS[i];
            if(col){sol.minX=col.minX;sol.maxX=col.maxX;
              sol.minZ=col.minZ;sol.maxZ=col.maxZ;
              sol.bottom=0;sol.top=10}
            else{sol.minX=sol.maxX=0;sol.minZ=sol.maxZ=-56;
              sol.bottom=sol.top=0}
          });
        }
        if(!ext||!hall)return;
        for(const o of castleProcedural)o.visible=false;
      });
      void shellPiece(['wonderland-castle-causeway',
        'wonderland-castle-causeway-lod2'],[0,55],'causeway')
        .then(causeway=>{
        if(!causeway)return;
        for(const o of bridgeProcedural)o.visible=false;
      });
      // 0.24.28 modeled drawbridge deck+chains over the causeway
      // (procedural bridge already hidden by causeway load; if
      // this fails the causeway deck read remains).
      void shellPiece(['wonderland-castle-drawbridge-lod0',
        'wonderland-castle-drawbridge',
        'wonderland-castle-drawbridge-lod2'],[0,25,60],
        'drawbridge');
    }
    // Chris v4 special assets: giant playing cards at exact
    // centres/rotations (footprint 3x9 in editor; built on as
    // 4.5 x 6.75 standing cards, cover solids).
    for(const [suit,col,cx,cz,deg] of [
        ['♠','#1c1030',-15,20,-12],['♥',RED,15,-4,10],
        ['♦',RED,-15,-42,8],['♣','#14532d',15,-60,-8]] as const){
      const card=box(4.5,6.75,0.3,std({map:cardTex(suit,col),
        roughness:0.55,emissive:'#ffffff',
        emissiveMap:cardTex(suit,col),emissiveIntensity:0.22}),
        cx,terrain(cx,cz)+3.38,cz,
        {solid:'cover',ry:deg*Math.PI/180});
      card.name='giant-playing-card-chris-v4';
    }
    // Chris v4 west-wing section (-27,30) 14x54 zone tint. The v4
    // west barrier slab (-34,73) 1x136 is REPLACED by the Tree
    // Path forest front row (0.24.25, Chris full-authority
    // reshape) — same containment line, readable as forest.
    const wing=new THREE.Mesh(new THREE.PlaneGeometry(14,54),
      new THREE.MeshBasicMaterial({color:'#1e3a5f',transparent:true,
        opacity:0.18,depthWrite:false}));
    wing.rotation.x=-Math.PI/2;wing.position.set(-27,0.06,30);
    scene.add(wing);
    const cache=makePickup('ch4-grenade-mod-cache','ammo',-26,
      terrain(-26,32),32);
    cache.amount=2;cache.respawnSec=99999;pickupStates.push(cache);
    // 0.24.25 flank-loop rewards in the widened spaces: hall east
    // maze corner, tea west flank, mushroom west wing south.
    pickupStates.push(makePickup('ch4-treepath-hall-east','coin',
      28,terrain(28,58),58));
    pickupStates.push(makePickup('ch4-treepath-tea-west','ammo',
      -12,terrain(-12,-12),-12));
    pickupStates.push(makePickup('ch4-treepath-wing-south','health',
      -29,terrain(-29,12),12));
  }

  // Chris Ch.1 placement Dec 25 (editorVersion 6): authored city
  // districts/barriers/checkpoint shrines exact, built on as a
  // clockwork district around the tower. Core-crossing barrier
  // lines become step-over gear rails (0.5m) so the monument route
  // stays traversable; outer lines are full walls. The drawn route
  // is the north-rim finale approach (levels.ts route), the Red
  // Queen item is an effigy/foreshadow (canon boss stays Ch.4),
  // card cover + grenade cache + bounce mushroom are exact.
  if(level.id==='ch1-gearheart-run'){
    const district=(x:number,z:number,w:number,d:number,col:string)=>{
      const geo=new THREE.PlaneGeometry(w,d,
        Math.max(4,Math.round(w/4)),Math.max(4,Math.round(d/4)));
      geo.rotateX(-Math.PI/2);
      const pos=geo.attributes.position as THREE.BufferAttribute;
      for(let i=0;i<pos.count;i++){
        const px=pos.getX(i)+x,pz=pos.getZ(i)+z;
        pos.setX(i,px);pos.setZ(i,pz);pos.setY(i,terrain(px,pz)+0.07);
      }
      geo.computeVertexNormals();
      const plate=new THREE.Mesh(geo,new THREE.MeshBasicMaterial(
        {color:col,transparent:true,opacity:0.16,depthWrite:false}));
      scene.add(plate);
      for(const [ex,ez,ew,ed] of [[x,z-d/2,w,0.35],[x,z+d/2,w,0.35],
          [x-w/2,z,0.35,d],[x+w/2,z,0.35,d]] as const)
        box(ew,0.28,ed,matTrimA,ex,terrain(ex,ez)+0.14,ez,
          {solid:false,collide:false});
    };
    // exact authored sections: centre-east, south, east, west
    const authoredSections:[number,number,number,number][]=[
      [17,-19,30,24],
      [1,44,92,40],
      [48,-19,32,100],
      [-53,-10,22,134]];
    const districtCols=['#22d3ee','#ffc440','#ff2d95','#a855f7'];
    authoredSections.forEach(([x,z,w,d],i)=>
      district(x,z,w,d,districtCols[i]!));
    // exact authored barriers [x,z,w,d,rotDeg,height]
    const authoredBarriers:[number,number,number,number,number,number][]=[
      [0,66,45,1,0,6],
      [-20.5,1.5,9.5,1,161.6,3],
      [-42,-4.5,55,1,90,7],
      [29,8,30,1,-90,7],
      [1,-19.5,25,1,-90,0.5],
      [-7.5,22,71,1,180,0.5],
      [-7,-98,38,1,180,9],
      [16,-3,20,1,90,5],
      [-16.5,-22,56.1,1,86.9,7],
      [-3.5,7,41,1,180,0.5],
      [34.5,63,23.3,1,-9.9,5]];
    for(const [x,z,w,d,deg,h] of authoredBarriers){
      const rotated=Math.abs(((deg%90)+90)%90)>2
        &&Math.abs(((deg%90)+90)%90)<88;
      box(w,h,d,h<=0.5?matBrass:matWall,x,terrain(x,z)+h/2,z,
        {solid:rotated?false:h<=0.5?'cover':'wall',
         ry:deg*Math.PI/180});
      if(rotated){ // segmented solids: AABB of a long rotated wall
        // would swallow spawns/checkpoints beside the real line
        const rad=deg*Math.PI/180,dx=Math.cos(rad),dz=-Math.sin(rad);
        const n=Math.max(2,Math.ceil(w/3));
        for(let k=0;k<n;k++){
          const t=-w/2+(k+0.5)*w/n;
          solids.push(solid(x+dx*t,z+dz*t,2.4,2.4,0,
            terrain(x,z)+h,h<=0.5?'cover':'wall'));
        }
      }
      if(h>0.5)box(w,0.32,d+0.25,matTrimA,x,terrain(x,z)+h+0.16,z,
        {solid:false,collide:false,ry:deg*Math.PI/180});
    }
    // Built-on seals: lower east wing cannot bypass the Warden,
    // west wing cannot bypass to the finale, Gearworks entry is a
    // side gate that opens when its section starts (openAfter 2).
    box(47,9,1.3,matWall,44.5,4.5,-30); // east lower seal z-30
    box(74,9,1.3,matWall,-55,4.5,-58); // west seal z-58
    box(1.3,9,29,matWall,21.5,4.5,-54.5); // Gearworks west wall
    const eastGateMat=std({color:GOLD,transparent:true,opacity:0.22,
      emissive:GOLD,emissiveIntensity:1.1,roughness:0.25,
      side:THREE.DoubleSide});
    const eastGate=new THREE.Mesh(
      new RoundedBoxGeometry(0.3,9,8,2,0.14),eastGateMat);
    eastGate.position.set(21.5,4.5,-36);scene.add(eastGate);
    colliders.push(eastGate);
    const eastGateSolid=solid(21.5,-36,0.6,8,0,9,'gate');
    solids.push(eastGateSolid);
    gates.push({mesh:eastGate,solidRef:eastGateSolid,openAfter:2});
    pulsers.push({m:eastGateMat,phase:2.6});
    // exact checkpoint shrines: ring + gear totem + rotating pickup
    const authoredCheckpoints:[number,number][]=[
      [-33.3,48.7],
      [-54,7.3],
      [-54.3,-21.6],
      [-42.2,-42.6],
      [-27.1,-39.1],
      [-30.1,-70.3],
      [20.3,41],
      [37.8,15.2],
      [34.2,-12.2],
      [19.4,9.7],
      [-12.6,10.4],
      [-30.7,2.6],
      [-29.4,-29.7],
      [-22.3,-71.6],
      [30.3,40.4],
      [42.6,16.2],
      [57.5,-14.8],
      [34.2,-20.3],
      [41,-25.5],
      [48.7,-51.6],
      [51,-81],
      [29.8,-85.2],
      [2.7,-73.3]];
    const pickupKinds=['health','ammo','coin','matter'] as const;
    authoredCheckpoints.forEach(([x,z],i)=>{
      const gy=terrain(x,z);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1.5,0.1,8,28),
        glow(i%2?CYAN:GOLD,1.7));
      ring.rotation.x=Math.PI/2;ring.position.set(x,gy+0.16,z);
      scene.add(ring);spinners.push(ring);
      cyl(0.16,0.24,2.2,matDark,x,gy+1.1,z,10,false); // shrine totem: no solid (exact checkpoint standable)
      const orb=new THREE.Mesh(new THREE.OctahedronGeometry(0.34),
        glow(i%2?GOLD:PINK,1.9));
      orb.position.set(x,gy+2.55,z);scene.add(orb);spinners.push(orb);
      pickupStates.push(makePickup(`ch1-shrine-${i}`,
        pickupKinds[i%4]!,x,gy,z));
    });
    // exact special items: phase-trigger zone, Queen effigy,
    // card cover, grenade cache, cutscene arch, bounce mushroom
    const phaseRing=new THREE.Mesh(new THREE.TorusGeometry(9,0.16,8,44),
      glow(RED,1.6));
    phaseRing.rotation.x=Math.PI/2;
    phaseRing.position.set(2,terrain(2,-80)+0.18,-80);
    scene.add(phaseRing);spinners.push(phaseRing);
    const effigy=new THREE.Group();
    const dress=new THREE.Mesh(new THREE.ConeGeometry(1.5,3.4,18),
      std({color:'#8a1a3a',roughness:0.55,emissive:RED,
        emissiveIntensity:0.22}));
    dress.position.y=1.7;dress.castShadow=true;effigy.add(dress);
    const torso=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.62,1.1,14),
      std({color:'#2a0a2e',roughness:0.5}));
    torso.position.y=3.8;effigy.add(torso);
    const heart=new THREE.Mesh(new THREE.OctahedronGeometry(0.34),
      glow(RED,2.2));
    heart.position.set(0,3.95,0.55);effigy.add(heart);
    const crown=new THREE.Mesh(new THREE.CylinderGeometry(0.62,0.42,0.55,8),
      matBrass);
    crown.position.y=4.85;effigy.add(crown);
    effigy.position.set(-1,0.8,-70);effigy.scale.setScalar(1.6);
    scene.add(effigy);spinners.push(effigy);
    solids.push(solid(-1,-70,3,3,0.8,8,'prop'));
    for(const [x,z,deg] of [[-9,-62,25],[7,-62,-25]] as const){
      const card=box(8,3.2,0.35,std({map:cardTex('♥',RED),
        roughness:0.55,emissive:RED,emissiveIntensity:0.14}),
        x,terrain(x,z)+1.6,z,{solid:false,ry:deg*Math.PI/180});
      card.name='ch1-authored-card-cover';
      const rad=deg*Math.PI/180;
      for(let k=0;k<4;k++){
        const t=-3+k*2;
        solids.push(solid(x+Math.cos(rad)*t,z-Math.sin(rad)*t,
          1.8,1.8,0,terrain(x,z)+3.2,'cover'));
      }
    }
    const cache=makePickup('ch1-authored-grenade-cache','ammo',-1,
      terrain(-1,-58),-58);
    cache.amount=2;cache.respawnSec=99999;pickupStates.push(cache);
    for(const dx of[-7,7])
      box(0.7,6,0.7,matDark,-13+dx,terrain(-13,-71)+3,-71);
    box(14.7,0.7,0.7,matTrimB,-13,terrain(-13,-71)+6.2,-71,
      {solid:false,collide:false});
    // NW secret: bounce over the west seal to the exact mushroom,
    // bounce back south. Isolated enclave, no finale bypass.
    const addBounce=(x:number,z:number)=>{
      const gy=terrain(x,z);
      const pad=bouncePadVisual(GOLD,palette);
      pad.group.position.set(x,gy,z);scene.add(pad.group);
      spinners.push(pad.ring);
      bouncePads.push({x,y:gy,z,liftVel:17});
      bounceVolumes.push(bouncePadVolume(
        `ch1-secret-bounce-${x}`,x,z,gy,17));
    };
    addBounce(-84,-52);addBounce(-89,-82);
    const mushStem=cyl(0.7,1.0,1.6,std({color:'#e8dcc8',roughness:0.85}),
      -89,terrain(-89,-82)+0.8,-82,18,false); // bounce mushroom: pad center must be standable
    void mushStem;
    const mushCap=new THREE.Mesh(
      new THREE.SphereGeometry(1.75,22,13,0,Math.PI*2,0,Math.PI/2),
      std({color:'#8b2d6e',roughness:0.65,emissive:PINK,
        emissiveIntensity:0.4}));
    mushCap.position.set(-89,terrain(-89,-82)+1.55,-82);
    mushCap.castShadow=true;scene.add(mushCap);
    const secretCache=makePickup('ch1-nw-secret-cache','coin',-86,
      terrain(-86,-84),-84);
    secretCache.amount=150;secretCache.respawnSec=99999;
    pickupStates.push(secretCache);
    // district dressing: gear arches + cover in the wings so the
    // optional loops read as places, not empty plates
    for(const [x,z] of [[-53,30],[-53,-30],[48,20],[48,-44],
        [-33,49],[30,44]] as const){
      addDestructible(x,z,0);
      box(5,1.5,1.15,matCover,x+5,terrain(x+5,z+4)+0.75,z+4,
        {solid:'cover',ry:0.3});
      box(5,1.5,1.15,matCover,x-5,terrain(x-5,z-4)+0.75,z-4,
        {solid:'cover',ry:-0.3});
    }
  }

  function dressSection(th:TerrainTheme,s:typeof level.sections[number],
      i:number,wp:{x:number;z:number;y:number}){
    const r=rng(level.chapter*100+i*17);
    // 0.24.16: routes curve away from the old spine, so random
    // dressing solids must clear every gameplay anchor explicitly
    // (a void crystal landed on the Ch.2 lake checkpoint).
    const nearAnchor=(x:number,z:number)=>{
      const pts:{x:number;z:number}[]=[level.start.spawn,level.finish];
      for(const sec of level.sections){
        pts.push(sec.checkpoint,sec.waypoint);
        for(const ph of sec.phases??[])pts.push(ph.checkpoint,ph.waypoint);
        for(const pl of sec.placements)if((pl.y??0)<1)pts.push(pl);
      }
      return pts.some(pt=>Math.hypot(x-pt.x,z-pt.z)<2.8);
    };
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
        if(Math.abs(cx-wp.x)<5||nearAnchor(cx,cz))continue;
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
        if(Math.abs(cx-routeXAt(cz))<2.6||nearAnchor(cx,cz))continue; // never on route/cp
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
        if(Math.abs(cx-wp.x)<4.5||nearAnchor(cx,cz))continue;
        if(k%3===0){
          const log=cyl(0.45,0.45,3.4,std({color:'#3a2a18',roughness:0.95}),
            cx,terrain(cx,cz)+0.45,cz,10,'cover');
          log.rotation.z=Math.PI/2;log.rotation.y=r()*3;
        }else{
          blob(0.95,std({color:'#1e6e3e',roughness:0.9,emissive:GREEN,
            emissiveIntensity:0.12}),cx,terrain(cx,cz)+0.62,cz,cx-cz,0.85);
        }
      }
    }else if(th==='wonderland'){
      const suits:[string,string][]=[['♥',RED],['♠','#1c1030'],['♦',RED],['♣','#14532d']];
      for(let k=0;k<4;k++){ // GIANT playing cards (0.24.26: 6→4, less crowding)
        const [suit,col]=suits[(i+k)%4]!;
        const cx=wp.x+(k%2?14:-14),cz=wp.z-8+k*5.2;
        const card=box(3.4,5.1,0.24,std({map:cardTex(suit,col),
          roughness:0.55,emissive:'#ffffff',
          emissiveMap:cardTex(suit,col),emissiveIntensity:0.22}),
          cx,terrain(cx,cz)+2.55,cz,{solid:'cover',ry:(r()-0.5)*0.5});
        card.rotation.z=(r()-0.5)*0.08;card.name='giant-playing-card';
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
      for(let k=0;k<4;k++){ // rose bushes (0.24.26: 6→4)
        const cx=wp.x+(r()-0.5)*30,cz=wp.z+(r()-0.5)*18;
        if(Math.abs(cx-wp.x)<5||nearAnchor(cx,cz))continue;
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
    }else if(th==='weave'){
      for(const px of[-16,16]){ // spool towers + thread curtains
        cyl(1.1,1.5,9,std({color:'#6e4a2c',roughness:0.8}),px,4.5,wp.z,16,'prop');
        for(let i=0;i<5;i++){
          const wrap=new THREE.Mesh(new THREE.TorusGeometry(1.3,0.09,8,24),
            i%2?matPink:matCyan);
          wrap.rotation.x=Math.PI/2;
          wrap.position.set(px,1.6+i*1.6,wp.z);scene.add(wrap);
        }
        const orb=new THREE.Mesh(new THREE.OctahedronGeometry(0.5),
          glow(GOLD,1.7));
        orb.position.set(px,9.8,wp.z);scene.add(orb);spinners.push(orb);
      }
      for(let k=0;k<8;k++){ // thread flowers + echo statues
        const cx=wp.x+(r()-0.5)*30,cz=wp.z+(r()-0.5)*18;
        if(Math.abs(cx-wp.x)<4.5||nearAnchor(cx,cz))continue;
        if(k%3===0){
          latheMesh([[0.5,0],[0.38,0.6],[0.3,1.4],[0.16,2]],
            std({color:'#8a9ab8',roughness:0.25,transparent:true,
              opacity:0.85,emissive:PINK,emissiveIntensity:0.25}),
            cx,terrain(cx,cz),cz,18);
          solids.push(solid(cx,cz,1.1,1.1,terrain(cx,cz),
            terrain(cx,cz)+2.2,'prop'));
        }else{
          cyl(0.035,0.05,1.2,matDark,cx,terrain(cx,cz)+0.6,cz,6,false);
          const bloom=new THREE.Mesh(new THREE.OctahedronGeometry(0.24),
            k%2?matPink:matCyan);
          bloom.position.set(cx,terrain(cx,cz)+1.4,cz);scene.add(bloom);
          spinners.push(bloom);
        }
      }
    }else{ // monolith
      for(const px of[-16,16]){ // obsidian pylons with seam light
        box(2.2,10,2.2,std({map:codeTex(1),roughness:0.25,metalness:0.7,
          emissive:VIOLET,emissiveIntensity:0.3,envMapIntensity:1.1}),
          px,5,wp.z);
        box(0.3,9,0.3,glow(RED,1.6),px+(px<0?1.2:-1.2),4.5,wp.z,
          {solid:false,collide:false});
        const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.7),
          glow(RED,1.4));
        shard.scale.y=2.2;shard.position.set(px,11.4,wp.z);
        scene.add(shard);spinners.push(shard);
      }
      for(let k=0;k<8;k++){ // floating shards + ember rocks
        const cx=wp.x+(r()-0.5)*30,cz=wp.z+(r()-0.5)*18;
        if(Math.abs(cx-wp.x)<4.5||nearAnchor(cx,cz))continue;
        const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.45+r()*0.6),
          std({color:'#1c1030',roughness:0.25,metalness:0.6,
            emissive:RED,emissiveIntensity:0.35,envMapIntensity:1}));
        shard.scale.y=2;
        shard.position.set(cx,terrain(cx,cz)+1.2+r()*2.4,cz);
        shard.castShadow=true;scene.add(shard);spinners.push(shard);
        if(k%3===0)solids.push(solid(cx,cz,1,1,terrain(cx,cz),
          terrain(cx,cz)+1.4,'prop'));
      }
    }
    void s;
  }

  // instanced scatter (B4 density, one draw call)
  {
    const N=theme==='wonderland'?90:150,r=rng(level.chapter*53);
    const geo=theme==='clock'?new THREE.TorusGeometry(0.32,0.11,6,14)
      :theme==='void'||theme==='monolith'?new THREE.OctahedronGeometry(0.34)
      :theme==='burrow'?new THREE.ConeGeometry(0.4,1.1,6)
      :theme==='weave'?new THREE.TorusGeometry(0.3,0.09,6,16)
      :new RoundedBoxGeometry(0.55,0.8,0.06,2,0.03);
    const scatterColor=theme==='clock'?BRASS:theme==='void'?VIOLET
      :theme==='burrow'?'#1e6e3e':theme==='weave'?PINK
      :theme==='monolith'?RED:'#f5d8e8';
    const mat=std({color:scatterColor,roughness:0.55,
      metalness:theme==='clock'?0.85:0.1,
      emissive:scatterColor,emissiveIntensity:0.12});
    const inst=new THREE.InstancedMesh(geo,mat,N);
    const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),
      e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3();
    for(let i=0;i<N;i++){
      let x=B.minX+r()*spanX,z=B.maxZ-r()*(B.maxZ-B.minZ);
      for(let tries=0;tries<8&&(inCastle(x,z)
          ||(theme==='wonderland'&&Math.hypot(x-4.5,z-25)<8));tries++){
        x=B.minX+r()*spanX;z=B.maxZ-r()*(B.maxZ-B.minZ);
      }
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
    if(inCastle(lx,pt.z))continue; // buried pole in arena (0.24.26)
    cyl(0.09,0.12,3.1,matDark,lx,terrain(lx,pt.z)+1.55,pt.z,12,'prop');
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.3,16,12),
      glow(kit.trimA,2.2));
    lamp.position.set(lx,terrain(lx,pt.z)+3.25,pt.z);scene.add(lamp);
    pulsers.push({m:lamp.material as THREE.MeshStandardMaterial,phase:i});
  }

  // --- Pass 4 dressing: ground detail, path-edge studs, skyline
  // silhouettes beyond the side walls (all instanced, 3 draws) ---
  let scatterCount=0,skylineCount=0;
  {
    const detailGeo=theme==='clock'||theme==='weave'
      ?new THREE.TorusGeometry(0.3,0.1,5,10)
      :theme==='void'||theme==='monolith'
      ?new THREE.OctahedronGeometry(0.3)
      :theme==='burrow'?new THREE.ConeGeometry(0.34,0.95,6)
      :new THREE.SphereGeometry(0.22,8,6);
    const detailMat=theme==='clock'?matBrass
      :theme==='void'?glow(CYAN,0.9):theme==='monolith'?glow('#ff7a2d',1)
      :theme==='burrow'?std({color:'#1e6e3e',roughness:0.9,
        emissive:GREEN,emissiveIntensity:0.14})
      :theme==='wonderland'?glow(RED,0.7):matPink;
    const rz2=RIVER_Z[theme];
    const detail=scatterPoints(level.chapter*6100,230,r=>{
      const x=B.minX+r()*spanX,z=B.maxZ-r()*(B.maxZ-B.minZ);
      if(inCastle(x,z))return null; // castle floors stay clean
      if(Math.abs(x-routeXAt(z))<2.4)return null; // keep route clear
      if(rz2!==null&&Math.abs(z-rz2)<RIVER_HALF+0.6)return null;
      const s=0.5+r()*1.05;
      return{x,y:terrain(x,z)+0.2*s,z,s,
        sy:theme==='void'||theme==='monolith'?1.8:1,
        ry:r()*Math.PI*2,tilt:(r()-0.5)*0.7};
    });
    scene.add(instancedScatter(detailGeo,detailMat,detail,'ground-detail'));
    scatterCount+=detail.length;
    // path-edge studs flanking the A→B ribbon
    const studs:import('../fx').ScatterPoint[]=[];
    for(let i=0;i<level.route.length-1;i++){
      const a=level.route[i]!,b=level.route[i+1]!;
      const len=Math.hypot(b.x-a.x,b.z-a.z);
      const px=(b.z-a.z)/(len||1),pz=-(b.x-a.x)/(len||1);
      for(let d=2;d<len;d+=4.5)for(const side of[-1,1]){
        const x=a.x+(b.x-a.x)*d/len+px*1.7*side;
        const z=a.z+(b.z-a.z)*d/len+pz*1.7*side;
        if(x<B.minX||x>B.maxX||inCastle(x,z))continue;
        studs.push({x,y:terrain(x,z)+0.14,z,s:0.3,sy:0.85,ry:d});
      }
    }
    scene.add(instancedScatter(new THREE.OctahedronGeometry(0.4),
      matTrimB,studs,'path-studs'));
    scatterCount+=studs.length;
    // skyline silhouettes beyond both walls (chapter depth layer;
    // wonderland = distant tree cones behind the Tree Path forest)
    const skyGeo=theme==='clock'||theme==='weave'
      ?new THREE.BoxGeometry(1,1,1):new THREE.ConeGeometry(1,1,5);
    skyGeo.translate(0,0.5,0);
    const skyMat=std({color:theme==='burrow'?'#0a2416'
      :theme==='wonderland'?'#2a1030':'#140a2e',roughness:1});
    const skyline=scatterPoints(level.chapter*6200,48,r=>{
      const side=r()<0.5?-1:1;
      const h=11+r()*22,w=4.5+r()*7;
      return{x:side<0?B.minX-7-r()*20:B.maxX+7+r()*20,y:-1.5,z:B.maxZ-r()*(B.maxZ-B.minZ+12),s:w,sy:h/w,
        ry:r()*Math.PI};
    });
    scene.add(instancedScatter(skyGeo,skyMat,skyline,'skyline'));
    skylineCount=skyline.length;
  }
  const scultaIds=placeScultaProps(scene,scultaPlacements,palette);

  // --- finale landmark (small original the BR arena enlarges) ---
  const f=level.finish;
  box(18,0.8,13,matWall,0,0.4,f.z+2,{solid:'platform'});
  if(theme==='wonderland'){
    // 0.24.26: flush checker inlay instead of the raised pink
    // slab that buried covers/hoops (see floor-top constant).
    const inlay=box(18.4,0.16,13.4,
      std({map:checkerTex(9),roughness:0.42,metalness:0.18,
        envMapIntensity:0.85}),
      0,WONDERLAND_ARENA_FLOOR_TOP-0.08,f.z+2,
      {solid:false,collide:false});
    inlay.name='ch4-arena-floor';
    const trim=box(18.7,0.1,13.7,matPink,0,
      WONDERLAND_ARENA_FLOOR_TOP-0.14,f.z+2,
      {solid:false,collide:false});
    trim.name='ch4-arena-floor-trim';
  }else{
    box(18.4,0.2,13.4,matPink,0,0.85,f.z+2,
      {solid:false,collide:false});
  }
  stairs(0,0.8,f.z+8.5,5.4);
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
  }else if(theme==='wonderland'){
    // Castle walls/turrets/moat come from buildCastleMonument (0.9 final
    // 40%); finale is only great-hall throne/hoops/cover — Alice's cage
    // lives in gameplay/queenHazards, no duplicate
    // mini-castle.
    // NO cage/Alice here (0.15): gameplay/queenHazards owns THE cage —
    // hanging at (0,-72.6) behind the Queen, dropping a notch per round,
    // with the redesigned alice-mirror GLB inside. This finale used to
    // build a second ground cage with a procedural blocky Alice at the
    // ring centre, so Chris saw two Alices. Two card covers flank the
    // ring instead, replacing the old cage-bar cover vs Queen volleys.
    // 0.24.25 boss-arena widening: card covers eased ±3.6→±5.2 so
    // the cage ring centre is a real fighting lane vs the Queen
    // (covers still flank the ring vs her volleys).
    for(const sx of[-5.2,5.2]){
      const cover=box(2.4,1.5,0.35,std({map:cardTex(sx<0?'♥':'♦',RED),
        roughness:0.55,emissive:RED,emissiveIntensity:0.12}),
        sx,WONDERLAND_ARENA_FLOOR_TOP+0.75,f.z+1.5,{solid:'cover'});
      cover.rotation.z=sx<0?0.04:-0.04;
      cover.name='ch4-arena-card-cover';
    }
    const aliceGlow=new THREE.PointLight('#8ecbff',22,13,1.8);
    aliceGlow.position.set(0,4.6,f.z-4.6);scene.add(aliceGlow);
    const giantCard=box(7,9,1.6,std({map:cardTex('♥',RED),
      roughness:0.55,emissive:RED,emissiveIntensity:0.16,
      envMapIntensity:0.8}),0,WONDERLAND_ARENA_FLOOR_TOP+4.5,f.z-6);
    giantCard.name='ch4-arena-giant-card';
    const throneSeat=box(2.4,0.8,1.8,
      std({color:'#8a1a3a',roughness:0.55,envMapIntensity:0.8}),
      0,WONDERLAND_ARENA_FLOOR_TOP+0.4,f.z-4.6,{solid:'prop'});
    throneSeat.name='ch4-arena-throne-seat';
    const crown=new THREE.Mesh(new THREE.LatheGeometry(
      [[1.9,0],[1.7,0.5],[1.55,1.1],[1.5,1.4]]
        .map(([r=0,h=0])=>new THREE.Vector2(r,h)),26),glow(GOLD,1.25));
    crown.position.set(0,WONDERLAND_ARENA_FLOOR_TOP+9.8,f.z-6);scene.add(crown);spinners.push(crown);
    for(const hx of[-6,6]){
      const hoop=new THREE.Mesh(
        new THREE.TorusGeometry(1.15,0.1,12,36,Math.PI),
        glow(RED,1.4));
      // feet exactly on the arena floor top (were buried 0.15 m
      // under the old pink slab)
      hoop.position.set(hx,WONDERLAND_ARENA_FLOOR_TOP,f.z+3);
      hoop.name='ch4-arena-hoop';scene.add(hoop);
    }
  }else if(theme==='weave'){
    // Loom-heart finale: spool towers, gold heart-thread, kneeling echoes.
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2.9,0.13,10,44),matPink);
    ring.rotation.x=Math.PI/2;ring.position.set(0,0.95,f.z+2);
    scene.add(ring);spinners.push(ring);
    const woodM=std({color:'#6e4a2c',roughness:0.78,envMapIntensity:0.55});
    for(const sx of[-5,5]){
      cyl(1.5,1.9,9,woodM,sx,4.5,f.z-4,20,'prop');
      for(const fy of[0.5,8.6])cyl(2.3,2.3,0.6,woodM,sx,fy,f.z-4,24,'prop');
      for(let i=0;i<6;i++){
        const wrap=new THREE.Mesh(new THREE.TorusGeometry(1.62,0.13,8,30),
          i%2?matPink:matCyan);
        wrap.rotation.x=Math.PI/2;wrap.position.set(sx,1.6+i*1.25,f.z-4);
        scene.add(wrap);
      }
    }
    box(13,0.6,0.8,woodM,0,9.3,f.z-4,{solid:false});
    const heart=new THREE.Mesh(new THREE.OctahedronGeometry(1.15),glow(GOLD,2));
    heart.scale.y=1.45;heart.position.set(0,4.7,f.z-2);scene.add(heart);
    spinners.push(heart);
    for(const sx of[-1,1]){
      const thread=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,5.8,8),
        glow(GOLD,1.6));
      thread.position.set(sx*1.8,7,f.z-3);thread.rotation.z=sx*0.62;
      scene.add(thread);
    }
    for(const sx of[-7,7])
      latheMesh([[0.55,0],[0.42,0.6],[0.34,1.5],[0.18,2.3]],
        std({color:'#8a9ab8',roughness:0.2,transparent:true,opacity:0.88,
          emissive:PINK,emissiveIntensity:0.3,envMapIntensity:1.1}),
        sx,0.8,f.z+2,22);
    const heartLight=new THREE.PointLight(GOLD,65,38,1.8);
    heartLight.position.set(0,6,f.z);scene.add(heartLight);
  }else if(theme==='monolith'){
    // Threshold finale: inner Door face, broken ring, seam, pylons.
    const obsidian=std({color:'#120826',roughness:0.18,metalness:0.8,
      emissive:'#1c0a3d',emissiveIntensity:0.35,envMapIntensity:1.25});
    const ring=new THREE.Mesh(new THREE.TorusGeometry(3,0.13,10,44),glow(RED,1.45));
    ring.rotation.x=Math.PI/2;ring.position.set(0,0.95,f.z+2);
    scene.add(ring);spinners.push(ring);
    for(const sx of[-6.4,6.4]){
      box(11,20,2,obsidian,sx,10,f.z-9);
      box(11.4,0.5,2.4,glow('#ff2d5f',1.4),sx,20.2,f.z-9,
        {solid:false,collide:false});
    }
    box(0.9,18,0.5,glow('#ff2d5f',2),0,10,f.z-7.8,
      {solid:false,collide:false});
    const arc=new THREE.Mesh(new THREE.TorusGeometry(7.5,0.5,9,44,Math.PI*1.3),obsidian);
    arc.rotation.x=Math.PI/2;arc.rotation.z=0.8;arc.position.set(0,1.1,f.z-2);
    arc.castShadow=true;scene.add(arc);
    for(const sx of[-11,11]){
      box(2.4,13,2.4,obsidian,sx,6.5,f.z-4);
      const shard=new THREE.Mesh(new THREE.OctahedronGeometry(0.9),glow(RED,1.5));
      shard.scale.y=2.3;shard.position.set(sx,14.6,f.z-4);scene.add(shard);
      spinners.push(shard);
    }
    const doorLight=new THREE.PointLight('#ff2d5f',75,44,1.8);
    doorLight.position.set(0,8,f.z-2);scene.add(doorLight);
  }

  let objective=0;
  /** Restore every shootable objective + internal monument gate to
   *  its authored state. Called on every section-enter (incl. death
   *  reset): Game resets objectiveHits/spentObjectives there, so the
   *  targets MUST come back too — previously dying after shattering
   *  seal crystals / echo statues / mission targets (or ringing the
   *  bell / lowering the drawbridge) left counters at 0 with no
   *  targets left to hit: a hard soft-lock (0.18.2 audit). */
  const resetObjectives=(restoreInternalGates=true)=>{
    monumentPhaseVisual=0;
    if(restoreInternalGates){
      bellStrikesVisual=0;
      for(const bar of gateBars)
        bar.position.y=(bar.userData.baseY as number|undefined)
          ??bar.position.y;
      for(const ref of[bellGateSolidRef,castleGateSolidRef])
        if(ref&&!solids.includes(ref))solids.push(ref);
      castleGateDrop?.(); // 0.24.18 modeled bars drop with the reset
      castleBridgeRaise?.(); // 0.24.28 deck raises with the reset
    }
    for(const rec of objectiveMeshes){
      rec.mesh.visible=true;
      rec.mesh.traverse(o=>{
        if(o.userData.monumentObjective&&!colliders.includes(o))
          colliders.push(o);
      });
      if(rec.solidRef&&!solids.includes(rec.solidRef))
        solids.push(rec.solidRef);
    }
    missionTargetOrbs.forEach((o,i)=>
      o.orb.scale.setScalar(i===0?1.45:1));
  };
  const setObjective=(index:number)=>{
    objective=index;
    // Internal monument gates restore only when (re)entering the
    // monument or earlier — entering the NEXT section must not
    // re-close the bell/drawbridge gate behind a player still
    // standing in the monument exit.
    const monumentIdx=level.sections.findIndex(
      sec=>sec.kind==='monument');
    resetObjectives(index<=monumentIdx);
    gates.forEach((g,i)=>{
      const open=index>(g.openAfter??i);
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
    if(state.kind==='pillar'){applyDamageLook(state);
      if(result==='fallen')blastFx.burst(state.x,2.2,state.z,
        state.fallRadius,'#ffb3d9');}
    const chained:{id:string;kind:DestructibleKind;x:number;z:number;
      fallRadius:number;fallDamage:number}[]=[];
    if(result==='fallen'){
      if(state.kind==='pillar'){
        const si=solids.findIndex(s=>s.id===id);
        if(si>=0)solids.splice(si,1);
      }else onPropFall(state);
      for(const c of chainReaction(destructibles,id)){
        damageState(c,9999);onPropFall(c);
        chained.push({id:c.id,kind:c.kind,x:c.x,z:c.z,
          fallRadius:c.fallRadius,fallDamage:c.fallDamage});
      }
    }
    return{result,x:state.x,z:state.z,kind:state.kind,chained};
  };
  // --- 0.24.15 schematic recreation layer: SEC-2 relic shrine,
  // traversal anchors, bespoke landmark meshes. Shared geometries +
  // theme materials; static parts batch below, rings spin. No solids
  // on shrine/anchors (walk-over grant, dash-through verbs). ---
  {
    const grant=level.schematic.unlockable.grant;
    const shrineGeo=new THREE.CylinderGeometry(0.32,0.48,2.3,10);
    const ringGeo=new THREE.TorusGeometry(0.85,0.09,8,28);
    const gemGeo=new THREE.OctahedronGeometry(0.42);
    const sy=Math.max(terrain(grant.shrine.x,grant.shrine.z),
      grant.shrine.y);
    const shrine=new THREE.Group();
    shrine.name=`relic-shrine-${level.schematic.unlockable.id}`;
    const post=new THREE.Mesh(shrineGeo,matDark);
    post.position.y=1.15;post.castShadow=true;shrine.add(post);
    const sring=new THREE.Mesh(ringGeo,matTrimA);
    sring.rotation.x=Math.PI/2;sring.position.y=0.16;shrine.add(sring);
    spinners.push(sring);
    const sgem=new THREE.Mesh(gemGeo,glow(kit.trimA,2.4));
    sgem.position.y=2.75;shrine.add(sgem);spinners.push(sgem);
    for(const sx of[-1,1]){
      const wing=new THREE.Mesh(new THREE.BoxGeometry(0.16,1.7,0.5),
        matTrimB);
      wing.position.set(sx*0.75,1.5,0);wing.rotation.z=sx*-0.35;
      shrine.add(wing);
    }
    shrine.position.set(grant.shrine.x,sy,grant.shrine.z);
    scene.add(shrine);
    // Traversal anchors: glowing ring + core, labelled by kind colour.
    const anchorRingGeo=new THREE.TorusGeometry(0.95,0.1,8,30);
    const anchorCoreGeo=new THREE.OctahedronGeometry(0.3);
    for(const a of relicAnchorsForChapter(level.chapter)){
      const g=new THREE.Group();g.name=`relic-anchor-${a.id}`;
      const col=a.kind==='updraft'?GREEN:a.kind==='flicker-gate'?CYAN
        :a.kind==='wallrun'?RED:PINK;
      const ring=new THREE.Mesh(anchorRingGeo,glow(col,2.2));
      g.add(ring);spinners.push(ring);
      const core=new THREE.Mesh(anchorCoreGeo,glow('#ffffff',1.8));
      g.add(core);
      if(a.kind==='updraft'||a.kind==='flicker-gate'){
        const col2=new THREE.Mesh(
          new THREE.CylinderGeometry(1.5,1.9,Math.max(2,a.y),14,1,true),
          new THREE.MeshBasicMaterial({color:col,transparent:true,
            opacity:0.14,side:THREE.DoubleSide,depthWrite:false}));
        col2.position.y=-a.y/2+0.4;g.add(col2);
      }
      if(a.kind==='wallrun'){
        const panel=new THREE.Mesh(new THREE.BoxGeometry(3.4,4.6,0.3),
          std({color:'#2c1c4d',roughness:0.5,metalness:0.4,
            emissive:RED,emissiveIntensity:0.35}));
        panel.position.set(0,-0.6,-1.1);g.add(panel);
      }
      g.position.set(a.x,a.y,a.z);scene.add(g);
    }
    // Bespoke landmarks the sheets name (were signpost-only).
    if(level.chapter===1){
      // Werdalrien Stairs: brass stair flight beside the lift shaft.
      for(let i=0;i<6;i++)
        box(2.6,0.32,1.1,matBrass,-4.6,0.35+i*0.62,6-i*1.15,
          {solid:'platform'});
      // Gearheart Key: floating key at the Warden stairs deck.
      const key=new THREE.Group();key.name='gearheart-key';
      const bow=new THREE.Mesh(new THREE.TorusGeometry(0.42,0.11,8,22),
        glow(GOLD,2.2));key.add(bow);
      const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,1.5,8),
        glow(GOLD,2.2));shaft.position.y=-0.95;key.add(shaft);
      for(const dy of[-1.35,-1.65]){
        const tooth=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.14,0.14),
          glow(GOLD,2.2));tooth.position.set(0.24,dy,0);key.add(tooth);
      }
      key.position.set(9,5.2,-40);scene.add(key);spinners.push(key);
    }
    if(level.chapter===3){
      // Mother Grove: ring of giant mushrooms around the boss deck.
      for(let i=0;i<7;i++){
        const a=i/7*Math.PI*2,x=Math.cos(a)*11,z=-64+Math.sin(a)*9;
        cyl(0.5,0.8,3.4,matCover,x,terrain(x,z)+1.7,z,10,false); // grove ring visual: never blocks boss-deck spawns
        blob(2.1,glow(GREEN,0.55),x,terrain(x,z)+3.9,z,i+3,0.45);
      }
    }
    if(level.chapter===4){
      // Riddle door frames around the MOON/KEY/GRIN nodes.
      for(const [x,z] of [[4,43],[12,41.5],[19,43]] as const){
        const gy=terrain(x,z);
        for(const sx of[-1,1])
          box(0.4,3.6,0.4,matDark,x+sx*1.15,gy+1.8,z,{solid:'prop'});
        box(2.7,0.45,0.5,matTrimA,x,gy+3.75,z,
          {solid:false,collide:false});
      }
    }
    if(level.chapter===6){
      // Seam ring at the Black Door (untie channel read).
      const seam=new THREE.Mesh(new THREE.TorusGeometry(4.6,0.16,8,44),
        glow(RED,2.0));
      seam.rotation.x=Math.PI/2;seam.position.set(0,1.05,-64);
      seam.name='seam-untie-ring';scene.add(seam);spinners.push(seam);
      for(let i=0;i<3;i++){
        const a=i/3*Math.PI*2;
        const cry=new THREE.Mesh(new THREE.OctahedronGeometry(0.55),
          glow('#ff9a5c',2.0));
        cry.position.set(Math.cos(a)*4.6,2.2,-64+Math.sin(a)*4.6);
        scene.add(cry);spinners.push(cry);
      }
    }
  }
  // Unbury pickups: authored shrine/cache points can land inside
  // barrier/divider solids (exact placement vs interpreted walls).
  // Meshes stay exact; the collectible point spirals to the nearest
  // standable spot so every pickup is actually reachable.
  for(const pk of pickupStates){
    const buried=(x:number,z:number,y:number)=>solids.some(b=>
      b.bottom<1&&b.top>y+0.9&&b.bottom<y+1
      &&x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ);
    if(!buried(pk.x,pk.z,pk.y))continue;
    outer:for(let r=1;r<=11;r+=0.8){
      for(let k=0;k<12;k++){
        const a=k/12*Math.PI*2;
        const nx=pk.x+Math.cos(a)*r,nz=pk.z+Math.sin(a)*r;
        const ny=terrain(nx,nz);
        if(!buried(nx,nz,ny)){pk.x=nx;pk.z=nz;pk.y=ny;break outer}
      }
    }
  }
  const pickupRig=makePickupRig(scene,pickupStates);
  // 0.10 perf: batch static meshes (exclude animated/objective/gates/
  // destructible pivots/platforms); colliders hidden-originals.
  const batchExclude:THREE.Object3D[]=[...spinners,...beacons,...gateBars,
    ...gates.map(g=>g.mesh),...objectiveMeshes.map(o=>o.mesh),
    ...fallAnims.map(f=>f.pivot),
    ...(platformRig?[platformRig.group]:[])];
  mergeAnimatedChildren([...spinners,...beacons]);
  dedupeMaterials(scene,batchExclude);
  const batchReport=batchStaticMeshes(scene,{exclude:batchExclude,
    // 512m cells (0.24.15 perf): fog is 190m and the distance
    // culler hides far groups, so coarser cells merge far more
    // (Ch.1 authored district was 515 draws at 96m) without losing
    // meaningful culling.
    cellSize:512,hiddenOriginals:colliders});
  const distanceCuller=makeDistanceCuller(scene);
  const update=(dt:number,t:number)=>{
    sky.update(dt,t);amb.update(t);distanceCuller.update();
    platformRig?.update(t);
    for(const fn of monumentAnims)fn(dt,t);
    for(const s of spinners)s.rotation.y+=dt*0.7;
    beacons.forEach((b,i)=>{if(b.visible)
      b.position.y+=Math.sin(t*2.6+i*1.4)*dt*0.4});
    for(const p of pulsers)
      p.m.emissiveIntensity=0.85+Math.sin(t*2.2+p.phase)*0.45;
    waterRig?.update(t);monumentWater?.update(t);
    ribbonMat.opacity=0.38+Math.sin(t*3.2)*0.16;
    if(treeGlowMat){ // Tree Path edge glow: eased approach pulse
      treeGlowLevel+=(treeGlowTarget-treeGlowLevel)*Math.min(1,dt*5);
      treeGlowMat.opacity=0.05+0.5*treeGlowLevel
        *(0.85+0.15*Math.sin(t*4));
    }
    for(const fa of fallAnims){
      if(!fa.state.fallen||fa.t>=1)continue;
      fa.t=Math.min(1,fa.t+dt/0.95);
      const ease=fa.t*fa.t*(3-2*fa.t);
      const ang=ease*Math.PI/2*0.94;
      fa.pivot.rotation.set(fa.dirZ*ang,0,-fa.dirX*ang);
      if(fa.t>=1)fa.pivot.position.y-=0.15;
    }
    blastFx.update(dt);pickupRig.update(t);
    for(const pa of propAnims){
      if(pa.t>=1)continue;
      pa.t=Math.min(1,pa.t+dt/(pa.kind==='hanging'?0.55:0.7));
      const ease=pa.kind==='hanging'?pa.t*pa.t:pa.t*(2-pa.t);
      pa.group.position.y=pa.fromY+(pa.toY-pa.fromY)*ease;
      if(pa.kind==='cover')pa.group.rotation.x=pa.t*1.35;
      if(pa.t>=1){
        if(pa.kind==='hanging')blastFx.burst(pa.state.x,pa.toY+0.4,
          pa.state.z,pa.state.fallRadius,'#ffc440');
        pa.group.visible=false;
      }
    }
    void objective;
  };
  return{scene,theme:world.theme,colliders,dummySpawns:[],batchReport,
    route:{levelId:level.id,beaconCount:beacons.length},
    setObjective,update,solids,terrain,terrainTheme:theme,
    // Clamp: slab chapters keep the tight 0.4 m box; Ch.4 Tree
    // Path demotes it to a failsafe 6 m outside the forest edge.
    bounds:isTreePath
      ?{x:Math.max(-B.minX,B.maxX)+6,minX:B.minX-6,maxX:B.maxX+6,
        zMin:B.minZ-6,zMax:B.maxZ+6}
      :{x:Math.max(-B.minX,B.maxX)+0.4,minX:B.minX-0.4,maxX:B.maxX+0.4,
        zMin:B.minZ,zMax:B.maxZ},
    boundary:treeBoundary,
    destructibles,damageDestructible,
    movingPlatforms:monumentPlatforms,
    volumes:[...monumentVolumes,...bounceVolumes],
    pickups:pickupStates,collectPickups:pickupRig.collect,
    bouncePads,dressing:{scatter:scatterCount,skyline:skylineCount,
      sculta:scultaIds},
    setMonumentPhase:(phaseIndex:number)=>{
      monumentPhaseVisual=phaseIndex;
    },
    objectiveHit:(id:string,onBeat:boolean,key?:string)=>{
      if(id==='bell'){
        bellSwing=1;
        if(onBeat&&bellStrikesVisual<3){
          bellStrikesVisual++;
          const bar=gateBars[bellStrikesVisual-1];
          if(bar)bar.position.y+=2.6; // gate winds open one third
        }
        return;
      }
      // Exact key only: the old any-visible fallback could hide a
      // DIFFERENT section's target (e.g. a leaf-cover hit eating a
      // seal crystal), soft-locking that objective (0.18.2 audit).
      const rec=objectiveMeshes.find(o=>o.key===key&&o.mesh.visible);
      if(!rec)return;
      if(id==='mission-target'){
        // highlight the next sequence/destroy target (scale read)
        const idx=missionTargetOrbs.findIndex(o=>o.key===key);
        const nextOrb=missionTargetOrbs.slice(idx+1)
          .find(o=>o.orb.visible);
        if(nextOrb)nextOrb.orb.scale.setScalar(1.45);
      }
      rec.mesh.visible=false;
      rec.mesh.traverse(o=>{
        const ci=colliders.indexOf(o);
        if(ci>=0)colliders.splice(ci,1);
      });
      if(rec.solidRef){
        const si=solids.indexOf(rec.solidRef);
        if(si>=0)solids.splice(si,1);
      }
    },
    setBossPhase:(phase:number)=>{
      // Torch/seam flare: monument phase visuals already key off
      // monumentPhaseVisual; boss phase widens the same read.
      monumentPhaseVisual=Math.max(monumentPhaseVisual,phase);
    },
    waterRipple:(x:number,z:number,t:number)=>{
      monumentWater?.ripple(x,z,t);waterRig?.ripple(x,z,t);
    },
    teaPartyMad:()=>{teaPartyMadTrigger?.()}};
}
