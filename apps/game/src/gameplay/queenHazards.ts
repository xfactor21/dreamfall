import * as THREE from 'three';
import {createGltfLoader} from '../assets/gltfLoader';
import type {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {QueenAttack} from '../bots/redQueen';
import {prepareAliceGlb} from '../characters/playerAvatar';

/** Red Queen hazard damage + Alice's cage (Ch.4 finale, Dec 16).
 *
 *  The brain (bots/redQueen.ts) decides WHAT she casts and emits
 *  queenEvents; Dummies owns her mesh/health; this module owns the
 *  telegraphed floor hazards, heart projectiles and the cage prop.
 *  Fairness rule (BOSS-DESIGN.md): every damaging shape is drawn on
 *  the floor for the attack's full telegraphMs BEFORE it can hurt,
 *  damage lands in one dodgeable pulse (jump clears ground shapes),
 *  and volleys are physical projectiles you strafe through — never
 *  hitscan. Mirror-Alice decoy shots do no real damage, per design.
 *
 *  Cage: hangs behind the Queen at the great-hall end of Ch.4,
 *  drops one notch per cage-notch event, door swings + Alice steps
 *  out on cage-open. Alice tries models/operators/alice-b.glb
 *  and keeps the procedural figure until that GLB lands. */

export interface QueenHazardHost{
  /** Floor height for telegraph decals / jump-dodge checks. */
  groundY:(x:number,z:number)=>number;
  /** Apply shield-first player damage (Game owns hurt HUD/respawn). */
  hurt:(damage:number,from:THREE.Vector3)=>void;
  spark:(at:THREE.Vector3,color:string,scale?:number)=>void;
  burst:(at:THREE.Vector3,color:string,count?:number,speed?:number)=>void;
  /** True when world geometry blocks the segment (cage bars = cover). */
  blocked:(a:THREE.Vector3,b:THREE.Vector3)=>boolean;
  reducedFlash?:boolean;
}
export interface QueenFrameCtx{
  playerPos:THREE.Vector3; // feet
  queenPos:THREE.Vector3|null;
}

/** Cage anchor: great-hall end, Queen spawns at (0,-70) in front. */
export const QUEEN_CAGE_POS=new THREE.Vector3(6.8,0,-66.5); // 0.15.1: inside arena, focal right of ring (was -72.6 beyond wall)
const TELE_COLOR='#ff3355';
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));

interface Zone{
  group:THREE.Group; mat:THREE.MeshBasicMaterial;
  kind:'lane'|'disc'|'ring'|'sweep';
  // shape test data (world XZ)
  ox:number;oz:number;dx:number;dz:number; // origin + unit dir (lane/sweep)
  length:number;width:number;radius:number;
  angle:number;sweepFrom:number;sweepTo:number;
  telegraphMs:number;teleTotal:number;lingerMs:number;activeMs:number;
  damage:number;hitGroup:number;hitDone:boolean;activated:boolean;
  onActivate?:()=>void;
  onTick?:(teleFrac:number,active:boolean)=>void;
}
interface Projectile{
  mesh:THREE.Mesh;vel:THREE.Vector3;damage:number;lifeMs:number;
}
interface Scheduled{inMs:number;fn:(ctx:QueenFrameCtx)=>void}
interface TempProp{
  obj:THREE.Object3D;lifeMs:number;totalMs:number;
  onTick?:(frac:number)=>void;onExpire?:()=>void;
}

const distToSeg2D=(px:number,pz:number,ax:number,az:number,
    bx:number,bz:number)=>{
  const abx=bx-ax,abz=bz-az;
  const t=clamp(((px-ax)*abx+(pz-az)*abz)/Math.max(0.0001,abx*abx+abz*abz),0,1);
  return Math.hypot(px-(ax+abx*t),pz-(az+abz*t));
};

/** Procedural Alice (also the dark mirror silhouette, palette-swapped).
 *  ~1.5m: blue dress + apron, blonde hair, red bow, arms raised to
 *  the bars. Returns group with feet at y=0. */
function makeAliceFigure(shadow=false):THREE.Group{
  const g=new THREE.Group();
  const mat=(color:string,emissive=0)=>new THREE.MeshStandardMaterial({
    color,roughness:0.75,metalness:0.05,
    emissive:color,emissiveIntensity:emissive});
  const dress=mat(shadow?'#17102b':'#38bdf8',shadow?0.25:0.08);
  const cloth=mat(shadow?'#241547':'#f8f4ff');
  const skin=mat(shadow?'#2b1d4d':'#ffd9c2');
  const hair=mat(shadow?'#120a24':'#f5c542',shadow?0.1:0.05);
  const add=(geo:THREE.BufferGeometry,m:THREE.Material,
      x:number,y:number,z:number,rx=0,rz=0)=>{
    const mesh=new THREE.Mesh(geo,m);
    mesh.position.set(x,y,z);mesh.rotation.x=rx;mesh.rotation.z=rz;
    mesh.castShadow=true;g.add(mesh);return mesh;
  };
  add(new THREE.ConeGeometry(0.34,0.78,14),dress,0,0.42,0);        // skirt
  add(new THREE.ConeGeometry(0.2,0.55,12),cloth,0,0.45,0.14,0.18); // apron
  add(new THREE.CapsuleGeometry(0.15,0.3,4,10),dress,0,0.98,0);     // torso
  add(new THREE.SphereGeometry(0.155,16,12),skin,0,1.36,0);         // head
  const hairMesh=add(new THREE.SphereGeometry(0.175,16,12),hair,0,1.4,-0.045);
  hairMesh.scale.set(1,1.25,1);                                     // hair fall
  add(new THREE.BoxGeometry(0.2,0.07,0.05),
    mat(shadow?'#22d3ee':'#e11d48',shadow?0.7:0.15),0,1.55,0.02);    // bow
  for(const s of[-1,1]){
    add(new THREE.CapsuleGeometry(0.045,0.34,3,8),skin,
      s*0.24,1.08,0.14,-0.7,s*0.35);                                // arms to bars
    add(new THREE.CylinderGeometry(0.05,0.045,0.3,8),cloth,s*0.1,0.15,0);
    add(new THREE.BoxGeometry(0.1,0.06,0.2),
      mat(shadow?'#0d0721':'#1e1b2e'),s*0.1,0.03,0.04);              // shoes
  }
  if(shadow){ // one cyan eye — the tell that she isn't real
    const eye=new THREE.Mesh(new THREE.SphereGeometry(0.028,8,8),
      new THREE.MeshBasicMaterial({color:'#22d3ee'}));
    eye.position.set(0.055,1.39,0.145);g.add(eye);
  }
  return g;
}

export class QueenHazards{
  group=new THREE.Group();
  private zones:Zone[]=[];
  private projectiles:Projectile[]=[];
  private queue:Scheduled[]=[];
  private props:TempProp[]=[];
  private hitGroups=new Set<number>();
  private groupSeq=0;
  private elapsedMs=0;
  // shared projectile/thorn assets (disposed once, in dispose())
  private heartGeo=new THREE.OctahedronGeometry(0.32);
  private heartMat=new THREE.MeshBasicMaterial({color:'#ff2d95'});
  private decoyMat=new THREE.MeshBasicMaterial({color:'#22d3ee'});
  private thornGeo=new THREE.ConeGeometry(0.16,1.15,7);
  private thornMat=new THREE.MeshStandardMaterial({color:'#3f6212',
    emissive:'#65a30d',emissiveIntensity:0.35,roughness:0.8});
  // cage state
  private cageLift=new THREE.Group();
  private cageDoor=new THREE.Group();
  private chainLinks:THREE.Mesh[]=[];
  private alice=new THREE.Group();
  private aliceMixer:THREE.AnimationMixer|null=null;
  private cageMixer:THREE.AnimationMixer|null=null;
  private cageClips:THREE.AnimationClip[]=[];
  private cageBaseY=0; private cageTargetY=0;
  private notches=0; private cageOpened=false; private aliceOut=0;
  private disposed=false;

  constructor(private host:QueenHazardHost){
    this.buildCage();
  }

  // ---------------------------------------------------------------- cage
  private buildCage(){
    const pos=QUEEN_CAGE_POS;
    const groundY=this.host.groundY(pos.x,pos.z);
    this.cageBaseY=groundY+2.1;
    this.cageTargetY=this.cageBaseY;
    const gold=new THREE.MeshStandardMaterial({color:'#8a6d2f',
      metalness:0.75,roughness:0.38,emissive:'#ffc440',emissiveIntensity:0.06});
    const iron=new THREE.MeshStandardMaterial({color:'#2b2138',
      metalness:0.6,roughness:0.5});
    const lift=this.cageLift;
    lift.position.set(pos.x,this.cageBaseY,pos.z);
    const add=(parent:THREE.Object3D,geo:THREE.BufferGeometry,
        m:THREE.Material,x:number,y:number,z:number)=>{
      const mesh=new THREE.Mesh(geo,m);
      mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);
      return mesh;
    };
    add(lift,new THREE.CylinderGeometry(1.72,1.85,0.2,24),iron,0,0.1,0);
    add(lift,new THREE.TorusGeometry(1.58,0.07,8,32),gold,0,0.24,0)
      .rotation.x=Math.PI/2;
    add(lift,new THREE.TorusGeometry(1.58,0.06,8,32),gold,0,2.55,0)
      .rotation.x=Math.PI/2;
    add(lift,new THREE.ConeGeometry(1.7,0.85,24),iron,0,3.0,0);
    const heart=add(lift,new THREE.OctahedronGeometry(0.3),
      new THREE.MeshBasicMaterial({color:'#ff2d95'}),0,2.72,1.62);
    heart.scale.set(1,1.25,0.5);heart.name='cage-heart';
    // Bars around the ring, leaving the front arc for the hinged door.
    const barGeo=new THREE.CylinderGeometry(0.045,0.045,2.35,6);
    for(let i=0;i<20;i++){
      const a=i/20*Math.PI*2;
      const x=Math.sin(a)*1.58,z=Math.cos(a)*1.58;
      if(z>1.15&&Math.abs(x)<1.05)continue; // door arc (faces +z, player)
      add(lift,barGeo,gold,x,1.4,z);
    }
    // Door: pivot on its left edge so cage-open swings it wide.
    this.cageDoor.position.set(-0.95,0,1.28);
    for(let i=0;i<5;i++)
      add(this.cageDoor,barGeo,gold,0.12+i*0.42,1.4,
        Math.sqrt(Math.max(0,1.58*1.58-( -0.83+i*0.42)**2))-1.28);
    add(this.cageDoor,new THREE.TorusGeometry(0.16,0.035,6,14),gold,
      1.72,1.35,0.12); // lock ring
    lift.add(this.cageDoor);
    // Alice inside (procedural until the GLB lands).
    this.alice.add(makeAliceFigure());
    this.alice.position.set(0,0.2,0);
    this.alice.rotation.y=0; // faces +z, toward the player
    lift.add(this.alice);
    this.group.add(lift);
    // Chain: torus links from cage crown to a ceiling anchor disc.
    const linkGeo=new THREE.TorusGeometry(0.14,0.035,6,12);
    for(let i=0;i<16;i++){
      const link=new THREE.Mesh(linkGeo,iron);
      link.position.set(pos.x,0,pos.z);
      link.rotation.y=i%2?Math.PI/2:0;
      this.chainLinks.push(link);this.group.add(link);
    }
    const anchor=new THREE.Mesh(new THREE.CylinderGeometry(0.7,0.9,0.3,16),iron);
    anchor.position.set(pos.x,groundY+11.4,pos.z);
    this.group.add(anchor);
    this.layoutChain();
    this.tryLoadAliceGlb();
    this.tryLoadCageGlb();
  }
  /** Asset pack 0.1.3 cage LOD1 replaces procedural cage; lift/notch/
   *  Alice logic unchanged, sway loop + open clip from the GLB. */
  private tryLoadCageGlb(){
    if(typeof document==='undefined')return;
    const base=(import.meta as {env?:{BASE_URL?:string}}).env?.BASE_URL??'/';
    const url=`${base.endsWith('/')?base:`${base}/`}models/props/terrain/wonderland-cage.glb`;
    createGltfLoader().loadAsync(url).then(gltf=>{
      if(this.disposed)return;
      const model=gltf.scene as THREE.Group;
      model.position.y=-2.1; // GLB origin = ground ring centre
      model.traverse(o=>{
        if(o instanceof THREE.Mesh)o.castShadow=true;
        if(/ring_glyphs|charge_ring/i.test(o.name))o.visible=false;
      });
      for(const child of[...this.cageLift.children])
        if(child!==this.alice)child.visible=false;
      this.cageLift.add(model);
      this.cageClips=gltf.animations;
      if(gltf.animations.length){
        this.cageMixer=new THREE.AnimationMixer(model);
        const sway=gltf.animations.find(a=>a.name==='sway');
        if(sway)this.cageMixer.clipAction(sway).play();
        if(this.cageOpened)this.playCageOpen();
      }
    }).catch(()=>{/* procedural cage stays */});
  }
  private playCageOpen(){
    const open=this.cageClips.find(a=>a.name==='open');
    if(open&&this.cageMixer){
      const act=this.cageMixer.clipAction(open);
      act.setLoop(THREE.LoopOnce,1);act.clampWhenFinished=true;
      act.reset().play();
    }
  }
  private layoutChain(){
    const pos=QUEEN_CAGE_POS;
    const topY=this.host.groundY(pos.x,pos.z)+11.25;
    const crownY=this.cageLift.position.y+3.45;
    const n=this.chainLinks.length;
    for(let i=0;i<n;i++){
      const t=n===1?0:i/(n-1);
      this.chainLinks[i]!.position.y=crownY+(topY-crownY)*t;
    }
  }
  /** Swap in the authored Alice B GLB (0.18 kit); the dark mirror
   *  variant is the playable skin / Mirror Alice summon, not the
   *  prisoner. Procedural stays on any failure. */
  private tryLoadAliceGlb(){
    if(typeof document==='undefined')return;
    const base=(import.meta as {env?:{BASE_URL?:string}}).env?.BASE_URL??'/';
    const url=`${base.endsWith('/')?base:`${base}/`}models/operators/alice-b.glb`;
    createGltfLoader().loadAsync(url).then(gltf=>{
      if(this.disposed)return;
      // Alice B body at 1.52m inside THE engine cage at QUEEN_CAGE_POS
      // (6.8,-66.5, inside arena). prepareAliceGlb hides her baked
      // birdcage prop + scales by body, not cage+shadow (0.15.4 fix:
      // she was ~0.8m in a double cage).
      const model=prepareAliceGlb(gltf.scene as THREE.Group,1.52);
      for(const child of[...this.alice.children]){
        this.alice.remove(child);this.disposeObj(child);
      }
      this.alice.add(model);
      if(gltf.animations.length){
        this.aliceMixer=new THREE.AnimationMixer(model);
        const clip=gltf.animations.find(a=>a.name==='Caged_Idle')
          ??gltf.animations.find(a=>a.name==='cage_idle_somber')
          ??gltf.animations.find(a=>/idle/i.test(a.name))
          ??gltf.animations[0]!;
        this.aliceMixer.clipAction(clip).play();
      }
    }).catch(()=>{/* procedural Alice stays */});
  }
  /** One notch per cleared round: cage drops 0.85m toward the floor. */
  cageNotch(notches:number){
    this.notches=clamp(notches,0,3);
    if(!this.cageOpened)
      this.cageTargetY=this.cageBaseY-this.notches*0.85;
    const at=this.cageLift.position.clone().add(new THREE.Vector3(0,2.7,1.6));
    this.host.burst(at,'#ffc440',16,3.6);
    this.host.spark(at,'#ff2d95',1.4);
  }
  cageOpen(){
    this.cageOpened=true;
    this.playCageOpen();
    this.cageTargetY=this.host.groundY(QUEEN_CAGE_POS.x,QUEEN_CAGE_POS.z)+0.12;
    const at=this.cageLift.position.clone().add(new THREE.Vector3(0,1.5,1.6));
    this.host.burst(at,'#ffc440',26,5);
    this.host.burst(at,'#ff2d95',18,4);
  }
  get cageNotches(){return this.notches}

  // ------------------------------------------------------------- hazards
  private teleMat(color=TELE_COLOR){
    return new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.3,
      depthWrite:false,side:THREE.DoubleSide});
  }
  private addZone(z:Zone){
    if(this.zones.length+this.projectiles.length>64){
      this.disposeObj(z.group);return; // perf guard: drop, never pile up
    }
    z.group.renderOrder=2;
    this.group.add(z.group);this.zones.push(z);
  }
  private lane(ox:number,oz:number,dx:number,dz:number,length:number,
      width:number,telegraphMs:number,damage:number,
      opts:{lingerMs?:number;hitGroup?:number;color?:string;
        onActivate?:()=>void}={}){
    const group=new THREE.Group();
    const mat=this.teleMat(opts.color);
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,length),mat);
    mesh.rotation.x=-Math.PI/2;mesh.position.z=-length/2;
    const edge=new THREE.Mesh(new THREE.PlaneGeometry(width,0.22),
      new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,
        opacity:0.65,depthWrite:false,side:THREE.DoubleSide}));
    edge.rotation.x=-Math.PI/2;edge.position.z=-length;
    group.add(mesh,edge);
    group.position.set(ox,this.host.groundY(ox,oz)+0.07,oz);
    group.rotation.y=Math.atan2(-dx,-dz);
    this.addZone({group,mat,kind:'lane',ox,oz,dx,dz,length,width,radius:0,
      angle:0,sweepFrom:0,sweepTo:0,telegraphMs,teleTotal:telegraphMs,
      lingerMs:opts.lingerMs??380,activeMs:0,damage,
      hitGroup:opts.hitGroup??++this.groupSeq,hitDone:false,
      activated:false,onActivate:opts.onActivate});
  }
  private disc(cx:number,cz:number,radius:number,telegraphMs:number,
      damage:number,opts:{lingerMs?:number;hitGroup?:number;
        color?:string;onActivate?:()=>void;
        onTick?:Zone['onTick']}={}){
    const group=new THREE.Group();
    const mat=this.teleMat(opts.color);
    const mesh=new THREE.Mesh(new THREE.CircleGeometry(radius,36),mat);
    mesh.rotation.x=-Math.PI/2;
    const rim=new THREE.Mesh(new THREE.RingGeometry(radius-0.16,radius,36),
      new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,
        opacity:0.6,depthWrite:false,side:THREE.DoubleSide}));
    rim.rotation.x=-Math.PI/2;rim.position.y=0.01;
    group.add(mesh,rim);
    group.position.set(cx,this.host.groundY(cx,cz)+0.07,cz);
    this.addZone({group,mat,kind:'disc',ox:cx,oz:cz,dx:0,dz:0,length:0,
      width:0,radius,angle:0,sweepFrom:0,sweepTo:0,telegraphMs,
      teleTotal:telegraphMs,lingerMs:opts.lingerMs??420,activeMs:0,damage,
      hitGroup:opts.hitGroup??++this.groupSeq,hitDone:false,
      activated:false,onActivate:opts.onActivate,onTick:opts.onTick});
  }
  private projectile(from:THREE.Vector3,vel:THREE.Vector3,damage:number,
      decoy=false){
    if(this.projectiles.length>48)return;
    const mesh=new THREE.Mesh(this.heartGeo,decoy?this.decoyMat:this.heartMat);
    mesh.scale.set(1,1.25,0.55);
    mesh.position.copy(from);
    this.group.add(mesh);
    this.projectiles.push({mesh,vel,damage,lifeMs:4200});
  }
  private volley(ctx:QueenFrameCtx,count:number,spreadRad:number,
      speed:number,damage:number,angleOffset=0){
    const q=ctx.queenPos;if(!q)return;
    const from=q.clone().add(new THREE.Vector3(0,2.25,0));
    const target=ctx.playerPos.clone().add(new THREE.Vector3(0,1.25,0));
    const base=Math.atan2(target.x-from.x,target.z-from.z)+angleOffset;
    const pitch=Math.atan2(target.y-from.y,
      Math.hypot(target.x-from.x,target.z-from.z));
    for(let i=0;i<count;i++){
      const a=base+(count===1?0:(i/(count-1)-0.5)*spreadRad);
      const vel=new THREE.Vector3(Math.sin(a)*Math.cos(pitch),
        Math.sin(pitch),Math.cos(a)*Math.cos(pitch)).multiplyScalar(speed);
      this.projectile(from.clone(),vel,damage);
    }
    this.host.spark(from,'#ff2d95',this.host.reducedFlash?0.8:1.5);
  }
  private schedule(inMs:number,fn:(ctx:QueenFrameCtx)=>void){
    this.queue.push({inMs,fn});
  }
  private addProp(obj:THREE.Object3D,lifeMs:number,
      onTick?:TempProp['onTick'],onExpire?:()=>void){
    this.group.add(obj);
    this.props.push({obj,lifeMs,totalMs:lifeMs,onTick,onExpire});
  }

  /** Cast one brain attack event into telegraphs/projectiles. */
  attack(atk:QueenAttack,round:number,ctx:QueenFrameCtx){
    const q=ctx.queenPos??QUEEN_CAGE_POS.clone().add(new THREE.Vector3(0,0,2.6));
    const p=ctx.playerPos;
    const toP=new THREE.Vector2(p.x-q.x,p.z-q.z);
    const dist=Math.max(0.001,toP.length());
    const dir=toP.clone().divideScalar(dist);
    const tele=atk.telegraphMs,dmg=atk.damage;
    switch(atk.id){
      case 'knife_chop':
        this.lane(q.x,q.z,dir.x,dir.y,8.5,2.8,tele,dmg,{lingerMs:500,
          onActivate:()=>this.host.burst(
            new THREE.Vector3(q.x+dir.x*5,this.host.groundY(q.x,q.z)+0.5,
              q.z+dir.y*5),'#ffc440',14,4.5)});
        break;
      case 'knife_combo':{
        this.lane(q.x,q.z,dir.x,dir.y,8.5,2.8,tele,dmg,{lingerMs:420});
        // Second cross-chop re-aims at where you dodged to.
        this.schedule(tele+620,c=>{
          const qq=c.queenPos??q;
          const d=new THREE.Vector2(c.playerPos.x-qq.x,c.playerPos.z-qq.z)
            .normalize();
          this.lane(qq.x,qq.z,d.x,d.y,8.5,2.8,560,dmg,
            {lingerMs:520});
        });
        break}
      case 'execution_dash':
        this.lane(q.x,q.z,dir.x,dir.y,30,3.2,tele,dmg,{lingerMs:450,
          onActivate:()=>{
            for(let i=1;i<=5;i++)this.host.spark(new THREE.Vector3(
              q.x+dir.x*i*5,this.host.groundY(q.x,q.z)+1.1,q.z+dir.y*i*5),
              '#ff2d95',1.6);
          }});
        break;
      case 'thorn_lanes':{
        const grp=++this.groupSeq;
        for(const off of[-4.2,0,4.2]){
          const ox=q.x-dir.y*off,oz=q.z+dir.x*off;
          this.lane(ox,oz,dir.x,dir.y,24,2.3,tele,dmg,
            {lingerMs:1150,hitGroup:grp,color:'#65a30d',
             onActivate:()=>{
               // Thorn spikes erupt along the lane, linger as the root.
               const spikes=new THREE.Group();
               for(let i=0;i<9;i++){
                 const t=2+i*2.6;
                 const s=new THREE.Mesh(this.thornGeo,this.thornMat);
                 s.userData.shared=true;
                 s.position.set(ox+dir.x*t+(Math.random()-0.5)*1.2,
                   this.host.groundY(ox,oz)+0.5,oz+dir.y*t+(Math.random()-0.5)*1.2);
                 s.rotation.z=(Math.random()-0.5)*0.5;
                 spikes.add(s);
               }
               this.addProp(spikes,1150,frac=>{
                 spikes.position.y=-0.9*Math.max(0,frac-0.75)/0.25;
               });
             }});
        }
        break}
      case 'rose_nova':{
        const group=new THREE.Group();
        const mat=this.teleMat('#ff2d95');
        const discMesh=new THREE.Mesh(new THREE.CircleGeometry(13,44),mat);
        discMesh.rotation.x=-Math.PI/2;group.add(discMesh);
        const ring=new THREE.Mesh(new THREE.RingGeometry(0.82,1,44),
          new THREE.MeshBasicMaterial({color:'#ff77bb',transparent:true,
            opacity:0,depthWrite:false,side:THREE.DoubleSide}));
        ring.rotation.x=-Math.PI/2;ring.position.y=0.03;ring.name='nova-ring';
        group.add(ring);
        group.position.set(q.x,this.host.groundY(q.x,q.z)+0.07,q.z);
        this.addZone({group,mat,kind:'ring',ox:q.x,oz:q.z,dx:0,dz:0,
          length:0,width:1.7,radius:13,angle:0,sweepFrom:0,sweepTo:0,
          telegraphMs:tele,teleTotal:tele,lingerMs:900,activeMs:0,
          damage:dmg,hitGroup:++this.groupSeq,hitDone:false,activated:false,
          onActivate:()=>this.host.burst(
            q.clone().add(new THREE.Vector3(0,1,0)),'#ff2d95',22,6)});
        break}
      case 'guillotine_hearts':{
        // One zone on your cast-time spot, four scattered — never all
        // of the arena; checkerboard gaps always remain.
        const spots=[{x:p.x,z:p.z}];
        for(let i=0;i<4;i++){
          const a=Math.random()*Math.PI*2,r=4.5+Math.random()*6;
          spots.push({x:p.x+Math.cos(a)*r,z:p.z+Math.sin(a)*r});
        }
        spots.forEach((s,i)=>{
          this.schedule(i*170,()=>{
            const heart=new THREE.Mesh(this.heartGeo,this.heartMat);
            heart.userData.shared=true;
            heart.scale.set(2.6,3.2,1.4);
            heart.position.set(s.x,this.host.groundY(s.x,s.z)+10,s.z);
            this.addProp(heart,tele+520); // tracked for clear/dispose
            this.disc(s.x,s.z,3,tele,dmg,{lingerMs:420,
              onTick:(frac,active)=>{
                heart.position.y=this.host.groundY(s.x,s.z)
                  +0.6+9.4*(active?0:frac);
              },
              onActivate:()=>{
                this.host.burst(heart.position.clone(),'#ff3355',16,5);
                this.group.remove(heart);
              }});
          });
        });
        break}
      case 'cage_swing':{
        // Cage shadow sweeps the arena: lane anchored at the cage,
        // rotating through the player's cast-time bearing.
        const cage=QUEEN_CAGE_POS;
        const baseA=Math.atan2(p.x-cage.x,p.z-cage.z);
        const sweep=1.25; // ±~72°
        const group=new THREE.Group();
        const mat=this.teleMat('#8b5cf6');
        const mesh=new THREE.Mesh(new THREE.PlaneGeometry(3.6,17),mat);
        mesh.rotation.x=-Math.PI/2;mesh.position.z=-8.5;
        group.add(mesh);
        group.position.set(cage.x,this.host.groundY(cage.x,cage.z)+0.07,cage.z);
        const startA=baseA-sweep;
        group.rotation.y=Math.atan2(-Math.sin(startA),-Math.cos(startA));
        this.addZone({group,mat,kind:'sweep',ox:cage.x,oz:cage.z,
          dx:Math.sin(startA),dz:Math.cos(startA),length:17,width:3.6,
          radius:0,angle:startA,sweepFrom:startA,sweepTo:baseA+sweep,
          telegraphMs:tele,teleTotal:tele,
          lingerMs:Math.max(900,atk.durationMs-tele),activeMs:0,damage:dmg,
          hitGroup:++this.groupSeq,hitDone:false,activated:false});
        break}
      case 'cage_yank':{
        const grp=++this.groupSeq;
        const cage=QUEEN_CAGE_POS;
        this.disc(cage.x,cage.z,6,tele,dmg,{lingerMs:500,hitGroup:grp,
          color:'#8b5cf6'});
        const d=new THREE.Vector2(p.x-cage.x,p.z-cage.z).normalize();
        this.lane(cage.x,cage.z,d.x,d.y,15,2.6,tele,dmg,
          {lingerMs:500,hitGroup:grp,color:'#8b5cf6'});
        break}
      case 'staff_volley':
        this.schedule(tele,c=>this.volley(c,round>=2?7:5,0.62,17,dmg));
        this.host.spark(q.clone().add(new THREE.Vector3(0,2.6,0)),
          '#ffc440',1.2); // staff flare = the tell
        break;
      case 'spiral_volley':{
        // Rotating stream sweeping -55°..+55°; rotate with the gap.
        const shots=16;
        for(let i=0;i<shots;i++){
          const off=(-55+110*(i/(shots-1)))*Math.PI/180;
          this.schedule(tele+i*165,c=>this.volley(c,1,0,15,dmg,off));
        }
        break}
      case 'mirror_alice':{
        // Cracked mirror + shadow Alice; her shots are decoys (0 dmg).
        const side=new THREE.Vector2(-dir.y,dir.x);
        const mx=q.x+side.x*3.4,mz=q.z+side.y*3.4;
        const my=this.host.groundY(mx,mz);
        const mirror=new THREE.Group();
        const frame=new THREE.Mesh(new THREE.TorusGeometry(1.05,0.09,8,28),
          new THREE.MeshStandardMaterial({color:'#4a3566',metalness:0.7,
            roughness:0.35,emissive:'#8b5cf6',emissiveIntensity:0.25}));
        frame.position.y=1.6;frame.scale.y=1.35;mirror.add(frame);
        const glass=new THREE.Mesh(new THREE.CircleGeometry(1.0,28),
          new THREE.MeshBasicMaterial({color:'#164e63',transparent:true,
            opacity:0.55,side:THREE.DoubleSide}));
        glass.position.y=1.6;glass.scale.y=1.35;mirror.add(glass);
        const shadow=makeAliceFigure(true);
        shadow.position.set(0,0,0.55);mirror.add(shadow);
        mirror.position.set(mx,my,mz);
        mirror.rotation.y=Math.atan2(p.x-mx,p.z-mz);
        this.addProp(mirror,atk.durationMs,frac=>{
          mirror.position.y=my+Math.sin(frac*Math.PI)*0.25;
        },()=>this.host.burst(new THREE.Vector3(mx,my+1.6,mz),
          '#22d3ee',18,4.5));
        for(let i=0;i<3;i++)this.schedule(tele+450+i*650,c=>{
          const from=new THREE.Vector3(mx,my+1.5,mz);
          const target=c.playerPos.clone().add(new THREE.Vector3(0,1.25,0));
          const vel=target.sub(from).normalize().multiplyScalar(13);
          this.projectile(from,vel,0,true); // decoy: no real damage
        });
        break}
      case 'heartrend':
        // Seam rips along the lane to the player (lingers = tear).
        this.lane(q.x,q.z,dir.x,dir.y,Math.min(34,dist+6),2.2,tele,dmg,
          {lingerMs:900,color:'#ff2d5e',
           onActivate:()=>this.host.burst(
             new THREE.Vector3(p.x,this.host.groundY(p.x,p.z)+0.8,p.z),
             '#ff2d5e',18,5)});
        break;
      case 'snare':{
        const grp=++this.groupSeq;
        for(const [ox,oz] of [[0,0],[-4.5,2],[4.5,2]] as const)
          this.disc(p.x+ox,p.z+oz,2.6,tele,dmg,
            {lingerMs:1300,hitGroup:grp,color:'#65a30d'});
        break}
      case 'glassstep':
        // Teleport itself is Game-side (dummies.teleportBoss); the
        // shard burst ring lands where she steps through.
        this.schedule(tele,c=>{
          const qq=c.queenPos??q;
          this.disc(qq.x,qq.z,4.2,420,dmg,
            {lingerMs:500,color:'#a5f3fc'});
          this.host.burst(qq.clone().add(new THREE.Vector3(0,1.6,0)),
            '#a5f3fc',20,5);
        });
        break;
      case 'mirror_court':{
        // Four mirror volleys in crossfire (real damage, physical).
        for(let i=0;i<4;i++){
          const a=i/4*Math.PI*2+0.6;
          const mx=q.x+Math.cos(a)*7,mz=q.z+Math.sin(a)*7;
          const my=this.host.groundY(mx,mz);
          const frame=new THREE.Mesh(
            new THREE.TorusGeometry(0.95,0.08,8,26),
            new THREE.MeshStandardMaterial({color:'#4a3566',
              metalness:0.7,roughness:0.35,emissive:'#8b5cf6',
              emissiveIntensity:0.4}));
          frame.position.set(mx,my+1.7,mz);frame.scale.y=1.35;
          frame.rotation.y=Math.atan2(p.x-mx,p.z-mz);
          this.addProp(frame,atk.durationMs);
          this.schedule(tele+i*320,c=>{
            const from=new THREE.Vector3(mx,my+1.7,mz);
            const target=c.playerPos.clone()
              .add(new THREE.Vector3(0,1.25,0));
            const vel=target.sub(from).normalize().multiplyScalar(15);
            this.projectile(from,vel,dmg);
          });
        }
        break}
      case 'meteor_card_rain':{
        for(let i=0;i<9;i++){
          const a=Math.random()*Math.PI*2,r=i===0?0:3.5+Math.random()*8;
          const sx=p.x+Math.cos(a)*r,sz=p.z+Math.sin(a)*r;
          this.schedule(i*260,()=>{
            const card=new THREE.Mesh(
              new THREE.BoxGeometry(0.9,1.3,0.06),
              new THREE.MeshBasicMaterial({color:'#fff7ed'}));
            card.position.set(sx,this.host.groundY(sx,sz)+11,sz);
            card.rotation.z=0.6;
            this.addProp(card,tele+400);
            this.disc(sx,sz,2.7,tele,dmg,{lingerMs:420,
              onTick:(frac,active)=>{
                card.position.y=this.host.groundY(sx,sz)
                  +0.7+10.3*(active?0:frac);
                card.rotation.y+=0.2;
              },
              onActivate:()=>this.host.burst(
                card.position.clone(),'#ffb020',14,5)});
          });
        }
        break}
      case 'phantom_heartrends':
        // Slow wide fan of ghost hearts (cover/strafe counterplay).
        for(let i=0;i<5;i++)
          this.schedule(tele+i*240,c=>this.volley(c,1,0,10.5,dmg,
            (i-2)*0.16));
        break;
      case 'paint_channel':
        break; // visual rides the paired heal-channel event (Game)
      case 'summon_ranks':
        this.disc(q.x,q.z,4.5,tele,0,{lingerMs:600,color:'#ffc440'});
        break;
      case 'shuffle_teleport':
        this.schedule(tele,()=>{
          this.host.burst(q.clone().add(new THREE.Vector3(0,1.6,0)),
            '#e9d5ff',20,4);
        });
        break;
    }
  }
  /** Paint-the-roses channel visual: white roses ring her, reddening.
   *  (Heal itself has no Dummies API yet — Game toasts the interrupt.) */
  paintChannel(queenPos:THREE.Vector3,durationMs:number){
    const roses=new THREE.Group();
    const geo=new THREE.SphereGeometry(0.17,10,8);
    const mats:THREE.MeshStandardMaterial[]=[];
    for(let i=0;i<12;i++){
      const a=i/12*Math.PI*2;
      const m=new THREE.MeshStandardMaterial({color:'#f8f4ff',
        emissive:'#ff2d95',emissiveIntensity:0});
      mats.push(m);
      const rose=new THREE.Mesh(geo,m);
      rose.position.set(queenPos.x+Math.cos(a)*2.6,
        this.host.groundY(queenPos.x,queenPos.z)+0.35+Math.sin(a*3)*0.15,
        queenPos.z+Math.sin(a)*2.6);
      roses.add(rose);
    }
    this.addProp(roses,durationMs,frac=>{
      for(const m of mats){
        m.emissiveIntensity=frac*0.9;
        m.color.setHSL(0.95,frac*0.85,0.97-frac*0.45);
      }
      roses.rotation.y=frac*1.4;
    });
  }
  /** Queen staggered/dead: heart-exposed burst, clear live hazards
   *  on death so nothing cheap-shots during the cage-open beat. */
  staggerFx(queenPos:THREE.Vector3|null){
    if(!queenPos)return;
    this.host.burst(queenPos.clone().add(new THREE.Vector3(0,2,0)),
      '#ffc440',24,5.5);
    this.host.spark(queenPos.clone().add(new THREE.Vector3(0,2,0)),
      '#ff2d95',2.2);
  }
  clearHazards(){
    for(const z of this.zones){this.group.remove(z.group);this.disposeObj(z.group)}
    for(const pr of this.projectiles)this.group.remove(pr.mesh);
    for(const pr of this.props){
      this.group.remove(pr.obj);this.disposeObj(pr.obj);
    }
    this.zones=[];this.projectiles=[];this.props=[];this.queue=[];
    this.hitGroups.clear();
  }
  /** Section reset / player death: brain resets in Dummies, cage too. */
  reset(){
    this.clearHazards();
    this.notches=0;this.cageOpened=false;this.aliceOut=0;
    this.cageTargetY=this.cageBaseY;
    this.cageLift.position.y=this.cageBaseY;
    this.cageDoor.rotation.y=0;
    this.alice.position.set(0,0.2,0);
    this.layoutChain();
  }

  private zoneContains(z:Zone,px:number,pz:number):boolean{
    if(z.kind==='disc')
      return Math.hypot(px-z.ox,pz-z.oz)<=z.radius;
    if(z.kind==='ring'){
      const r=z.radius*Math.min(1,z.activeMs/z.lingerMs);
      return Math.abs(Math.hypot(px-z.ox,pz-z.oz)-r)<=z.width/2+0.35;
    }
    // lane / sweep: distance to the centre segment
    return distToSeg2D(px,pz,z.ox,z.oz,
      z.ox+z.dx*z.length,z.oz+z.dz*z.length)<=z.width/2+0.3;
  }
  private tryHit(z:Zone,ctx:QueenFrameCtx){
    if(z.hitDone||z.damage<=0||this.hitGroups.has(z.hitGroup))return;
    const p=ctx.playerPos;
    // Jump clears ground shapes; standing on a deck above them too.
    if(p.y-this.host.groundY(p.x,p.z)>0.85)return;
    if(!this.zoneContains(z,p.x,p.z))return;
    z.hitDone=true;this.hitGroups.add(z.hitGroup);
    this.host.hurt(z.damage,new THREE.Vector3(z.ox,p.y+1,z.oz));
  }

  update(dtMs:number,ctx:QueenFrameCtx){
    if(dtMs<=0)return;
    this.elapsedMs+=dtMs;
    const dt=dtMs/1000;
    // scheduled casts (volleys, second chop, guillotine stagger…)
    for(let i=this.queue.length-1;i>=0;i--){
      const s=this.queue[i]!;
      s.inMs-=dtMs;
      if(s.inMs<=0){this.queue.splice(i,1);s.fn(ctx)}
    }
    // zones: telegraph (harmless) → pulse/linger (damage) → fade
    for(let i=this.zones.length-1;i>=0;i--){
      const z=this.zones[i]!;
      if(!z.activated){
        z.telegraphMs-=dtMs;
        const frac=clamp(z.telegraphMs/Math.max(1,z.teleTotal),0,1);
        const pulse=0.5+0.5*Math.sin(this.elapsedMs/90);
        z.mat.opacity=(this.host.reducedFlash?0.34:0.26+0.3*pulse)
          +(1-frac)*0.18;
        z.onTick?.(frac,false);
        if(z.telegraphMs<=0){
          z.activated=true;z.activeMs=0;
          z.mat.opacity=this.host.reducedFlash?0.55:0.85;
          z.onActivate?.();
          if(z.kind!=='ring'&&z.kind!=='sweep')this.tryHit(z,ctx);
        }
        continue;
      }
      z.activeMs+=dtMs;
      if(z.kind==='sweep'){
        const t=clamp(z.activeMs/z.lingerMs,0,1);
        z.angle=z.sweepFrom+(z.sweepTo-z.sweepFrom)*t;
        z.dx=Math.sin(z.angle);z.dz=Math.cos(z.angle);
        z.group.rotation.y=Math.atan2(-z.dx,-z.dz);
      }
      if(z.kind==='ring'){
        const ring=z.group.getObjectByName('nova-ring') as THREE.Mesh;
        const r=Math.max(0.01,z.radius*Math.min(1,z.activeMs/z.lingerMs));
        ring.scale.set(r,r,1);
        (ring.material as THREE.MeshBasicMaterial).opacity=
          this.host.reducedFlash?0.5:0.8;
        z.mat.opacity=0.12;
      }
      z.onTick?.(0,true);
      this.tryHit(z,ctx); // linger/root/sweep/ring catch late entry
      const remain=z.lingerMs-z.activeMs;
      if(remain<220)z.mat.opacity*=Math.max(0,remain/220);
      if(remain<=0){
        this.group.remove(z.group);this.disposeObj(z.group);
        this.zones.splice(i,1);
      }
    }
    // heart projectiles: physical, strafeable, blocked by cover
    const p=ctx.playerPos;
    for(let i=this.projectiles.length-1;i>=0;i--){
      const pr=this.projectiles[i]!;
      pr.lifeMs-=dtMs;
      const from=pr.mesh.position.clone();
      pr.mesh.position.addScaledVector(pr.vel,dt);
      pr.mesh.rotation.y+=dt*9;pr.mesh.rotation.x+=dt*5;
      const pos=pr.mesh.position;
      let dead=pr.lifeMs<=0
        ||pos.y<this.host.groundY(pos.x,pos.z)+0.08;
      if(!dead&&this.host.blocked(from,pos))dead=true;
      if(!dead&&pr.damage>0){
        // distance to player capsule segment (feet→head)
        const cy=clamp(pos.y,p.y+0.25,p.y+1.65);
        if(Math.hypot(pos.x-p.x,pos.y-cy,pos.z-p.z)<0.78){
          this.host.hurt(pr.damage,from);
          dead=true;
        }
      }
      if(dead){
        this.host.spark(pos,pr.damage>0?'#ff2d95':'#22d3ee',0.7);
        this.group.remove(pr.mesh);
        this.projectiles.splice(i,1);
      }
    }
    // temp props (mirror, thorns, roses)
    for(let i=this.props.length-1;i>=0;i--){
      const pr=this.props[i]!;
      pr.lifeMs-=dtMs;
      pr.onTick?.(clamp(1-pr.lifeMs/pr.totalMs,0,1));
      if(pr.lifeMs<=0){
        pr.onExpire?.();
        this.group.remove(pr.obj);this.disposeObj(pr.obj);
        this.props.splice(i,1);
      }
    }
    // cage: ease to notch height, door swing, Alice idle/exit
    const k=1-Math.exp(-dt*2.6);
    this.cageLift.position.y+=(this.cageTargetY-this.cageLift.position.y)*k;
    this.cageLift.rotation.z=Math.sin(this.elapsedMs/1400)*0.012;
    this.layoutChain();
    if(this.cageOpened){
      this.cageDoor.rotation.y+=(-1.95-this.cageDoor.rotation.y)*k;
      if(this.aliceOut<1){
        this.aliceOut=Math.min(1,this.aliceOut+dt/2.4);
        const t=this.aliceOut;
        this.alice.position.z=t*3.4;
        this.alice.position.y=0.2+Math.abs(Math.sin(t*Math.PI*6))*0.07
          -t*0.08;
      }
    }else{
      this.alice.position.y=0.2+Math.sin(this.elapsedMs/620)*0.03;
      this.alice.rotation.y=Math.sin(this.elapsedMs/1900)*0.16;
    }
    this.aliceMixer?.update(dt);
    this.cageMixer?.update(dt);
  }

  private disposeObj(obj:THREE.Object3D){
    obj.traverse(o=>{
      if(o.userData.shared)return;
      if(o instanceof THREE.Mesh){
        o.geometry.dispose();
        const m=o.material as THREE.Material|THREE.Material[];
        if(Array.isArray(m))m.forEach(x=>x.dispose());else m.dispose();
      }
    });
  }
  dispose(){
    this.disposed=true;
    this.clearHazards();
    this.disposeObj(this.group);
    this.heartGeo.dispose();this.heartMat.dispose();this.decoyMat.dispose();
    this.thornGeo.dispose();this.thornMat.dispose();
  }
}
