import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {WEAPONS,weaponById,weaponIndexById,weaponLookById,type WeaponLook} from '@dreamfall/content';
import {assets} from '../assets/loader';
import {audio} from '../audio/engine';

/** Weapons pack v3 (Dec 24, Batches A+B+C — all nine): authored FPS
 *  view GLBs swap over the procedural builder for these ids. Stock
 *  uses the pack default finish; a store look mapped in
 *  PACK_SKIN_BY_LOOK uses the same GLB with that pack skin's PBR maps
 *  swapped in (other looks keep the procedural palette build). Pack
 *  axes +Z forward are pre-rotated to game muzzle -Z in the GLB
 *  wrapper; grip origin. Specs from the pack v3 weapon_<slug>.json
 *  (sight/muzzle/grip sockets, muzzle VFX colour/duration).
 *  Chrono Loom is not in the weapon roster yet — its spec/GLBs/audio
 *  are integrated so adding it to content is the only remaining step. */
export const WEAPON_PACK_SPECS:Record<string,{
  sightY:number; muzzle:[number,number,number];
  gripL:[number,number,number]; flashColor:string; flashMs:number;
  /** Limited v4 weapons: no skins — authored GLB shows for stock
   *  AND its store look (default finish), unlike pack v3 looks. */
  defaultOnly?:boolean;
  /** Fire-clip playback speed so the authored cycle matches the
   *  balance rateMs (sheet cycles were slower than game TTK bands). */
  fireClipRate?:number;
}> = {
  'pulse-rifle':{sightY:0.2119,muzzle:[0,0.0966,-0.5858],
    gripL:[0,0.053,-0.3365],flashColor:'#28ebff',flashMs:50},
  'scattergun':{sightY:0.2042,muzzle:[0,0.1175,-0.5892],
    gripL:[0,0.0181,-0.3543],flashColor:'#ff8c19',flashMs:80},
  'monolith-lance':{sightY:0.2133,muzzle:[0,0.1047,-1.0004],
    gripL:[0,0.0049,-0.3407],flashColor:'#a055ff',flashMs:120},
  'glitch-smg':{sightY:0.1426,muzzle:[0,0.087,-0.3518],
    gripL:[0,0.0381,-0.1849],flashColor:'#d326b8',flashMs:45},
  'echo-burst-rifle':{sightY:0.1842,muzzle:[0,0.1179,-0.6055],
    gripL:[0,0.0482,-0.3336],flashColor:'#28ebff',flashMs:70},
  'comet-bazooka':{sightY:0.3407,muzzle:[0,0.1866,-0.6279],
    gripL:[0,0.0779,-0.2401],flashColor:'#a055ff',flashMs:160},
  'prism-beam':{sightY:0.1772,muzzle:[0,0.0949,-0.5547],
    gripL:[0,0.0272,-0.2442],flashColor:'#53e8ff',flashMs:50},
  // Sword sight/eject sockets are compatibility anchors, not optics;
  // sightY is the pack anchor (melee ADS blend is partial anyway).
  'nightmare-sword':{sightY:0.0369,muzzle:[0,0.0878,-0.9656],
    gripL:[0,-0.0298,-0.072],flashColor:'#994bff',flashMs:120},
  // Limited v4 (0.24.4, Chris): bespoke default finish, no skins.
  'chrono-loom':{sightY:0.1916,muzzle:[0,0.1132,-0.5982],
    gripL:[0,0.0356,-0.3005],flashColor:'#57e8ff',flashMs:140,
    defaultOnly:true,fireClipRate:1.86},
  'void-aquarium':{sightY:0.214,muzzle:[0,0.1113,-0.7665],
    gripL:[0,0.0232,-0.4598],flashColor:'#ff2d95',flashMs:180,
    defaultOnly:true,fireClipRate:2.6},
  'crown-of-teeth':{sightY:0.1011,muzzle:[0,0.0847,-1.0288],
    gripL:[0,-0.0064,-0.2331],flashColor:'#ffb83f',flashMs:160,
    defaultOnly:true},
};

/** Pack v3 runtime-swappable finishes. Texture sets ship as WebP in
 *  public/weapons/skins/<weaponId>/<skin>/{basecolor,mr,normal,
 *  emissive}.webp; matching audio cues in public/weapons/audio/…
 *  (audio/engine.ts). 'default' = the finish baked into the GLB; its
 *  audio maps to the nightmare cue set (pack ships no default cues —
 *  nightmare is the closest dark finish; re-map in audio/engine.ts). */
export type WeaponPackSkin='default'|'nightmare'|'wonderland-court'|
  'starlight-chrome';
export const WEAPON_PACK_SKINS:readonly WeaponPackSkin[]=
  ['default','nightmare','wonderland-court','starlight-chrome'];
/** Store look -> pack skin (closest finish; look name/price unchanged).
 *  Looks not listed (keytar etc.) keep the procedural palette build. */
export const PACK_SKIN_BY_LOOK:Record<string,WeaponPackSkin>={
  'w-neonx':'starlight-chrome','w-void':'nightmare',
  'w-gold':'wonderland-court','w-burrow':'nightmare',
  'w-royal':'wonderland-court','w-gearheart':'wonderland-court',
  'w-glitch':'nightmare','w-echo':'starlight-chrome',
  'w-comet':'wonderland-court','w-nightmare':'wonderland-court',
  'w-prism':'starlight-chrome',
};
export function packSkinForLook(lookId?:string):WeaponPackSkin{
  return (lookId&&PACK_SKIN_BY_LOOK[lookId])||'default';
}
function packSkinTextureUrl(weaponId:string,skin:WeaponPackSkin,
    map:string):string{
  const base=(typeof import.meta!=='undefined'&&
    (import.meta as {env?:{BASE_URL?:string}}).env?.BASE_URL)||'./';
  return new URL(`weapons/skins/${weaponId}/${skin}/${map}.webp`,
    new URL(base,typeof location!=='undefined'
      ?location.href:'http://localhost/')).href;
}
/** Swap a pack GLB's body material maps to a skin finish. Materials
 *  are cloned first (loader clones share materials with the cache
 *  master — never mutate those). Flash material is left alone.
 *  Returns the number of materials re-mapped. */
export function applyWeaponPackSkin(group:THREE.Object3D,
    weaponId:string,skin:WeaponPackSkin,
    loadTexture:(url:string)=>THREE.Texture=
      (url)=>new THREE.TextureLoader().load(url)):number{
  if(skin==='default')return 0;
  const tex=(map:string,srgb:boolean)=>{
    const t=loadTexture(packSkinTextureUrl(weaponId,skin,map));
    t.flipY=false; t.wrapS=t.wrapT=THREE.RepeatWrapping;
    if(srgb)t.colorSpace=THREE.SRGBColorSpace;
    return t;
  };
  const mr=tex('mr',false); // glTF MR: G=roughness, B=metalness
  const maps={map:tex('basecolor',true),metalnessMap:mr,
    roughnessMap:mr,normalMap:tex('normal',false),
    emissiveMap:tex('emissive',true)};
  let n=0;
  group.traverse(o=>{
    if(!(o instanceof THREE.Mesh))return;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    const next=mats.map(m=>{
      if(!m.name.startsWith('mat_')||m.name.endsWith('_flash'))return m;
      const c=(m as THREE.MeshStandardMaterial).clone();
      c.map=maps.map; c.metalnessMap=maps.metalnessMap;
      c.roughnessMap=maps.roughnessMap; c.normalMap=maps.normalMap;
      c.emissiveMap=maps.emissiveMap;
      c.metalness=1; c.roughness=1; c.needsUpdate=true; n++;
      return c;
    });
    o.material=Array.isArray(o.material)?next:next[0]!;
  });
  return n;
}

/** Weapon viewmodels: one procedural builder per weapon in weapons.json
 *  (24), each with a silhouette that matches its name — no shared generic
 *  receiver. Pulse carbine, twin-bore scattergun, keyboard keytar, pronged
 *  monolith lance, glitch-sliced SMG, echo-ring burst rifle, comet bazooka,
 *  nightmare sword, coil/prism beam, spray-can sparkler, X-shuriken slot
 *  launcher, needle rifle with twin daggers, exposed-gear repeater, mushroom
 *  spore burster, obsidian shard cradle, claw-gauntlet dread talon, bubble
 *  dream popper, heart/spade lance, aria mic with star halo, wave-crest wake
 *  cannon, TV-remote channel zapper, mirror fan around an OPEN ring, X-grille
 *  mic cannon, and twin throwable axes (no gun at all).
 *  Shared dressing only: palette materials (body/trim/glow), glove hands,
 *  and sights that are always open in the centre (ring / open scope tube —
 *  never a filled disc in the aim point). Feel: walk bob, look sway, recoil
 *  spring, ADS centre lerp, sprint tilt, reload dip, muzzle flash.
 *  Camera-space only — never collides, depthTest kept on (near plane 0.05
 *  in Game keeps it out of walls at normal ranges).
 *  Store looks: new WeaponView(i, accent, lookId) / view.setLook(lookId)
 *  re-skins palette+pattern from content WEAPON_LOOKS (cosmetic only).
 *  Store/menu preview: createWeaponPreview(lookId) + updateWeaponPreview(). */
export interface ViewState{
  speed:number; grounded:boolean; ads:boolean; sprinting:boolean;
  sliding:boolean; reloading:number; // 0..1 progress, -1 = not reloading
  lookX:number; lookY:number;
}
function disposeGroup(root:THREE.Object3D){
  root.traverse(o=>{
    if(o instanceof THREE.Mesh){
      o.geometry.dispose();
      const m=o.material as THREE.Material|THREE.Material[];
      (Array.isArray(m)?m:[m]).forEach(x=>x.dispose());
    }
  });
}
const HIP=new THREE.Vector3(0.235,-0.215,-0.62);
const ADS_POS=new THREE.Vector3(0,-0.148,-0.42);
/** Sight centres sit near y=0.16 so ADS_POS puts the open ring on the
 *  crosshair (group -0.148 + inner 0.86*0.16 ≈ 0). */

export class WeaponView{
  group=new THREE.Group();
  muzzle=new THREE.Object3D();
  private inner=new THREE.Group();
  private flash:THREE.Mesh;
  private flashLight=new THREE.PointLight('#ffb3d9',0,9,2);
  private recoil=0; private recoilVel=0;
  private bobPhase=0; private adsBlend=0; private flashMs=0;
  private sway=new THREE.Vector2();
  private melee=false; private swingMs=-1; // sword swing anim (kick-driven)
  private lookId:string|undefined;
  private packMixer:THREE.AnimationMixer|null=null;
  private packActions=new Map<string,THREE.AnimationAction>();
  private packSeq=0; private packFlashNode:THREE.Object3D|null=null;
  private packSkin:WeaponPackSkin='default'; private swingIndex=0;
  /** Pack finish currently shown (default = baked GLB finish). */
  get currentPackSkin(){return this.packSkin}
  private packFlashBase=1; private wasReloading=false;
  /** Pack muzzle-flash colour for the Game sprite (undefined = stock). */
  flashColor:string|undefined;
  constructor(weaponIndex:number,private accent='#ff2d95',lookId?:string){
    this.lookId=lookId;
    this.inner.scale.setScalar(0.86); this.group.add(this.inner);
    this.group.position.copy(HIP);
    const flashTex=(()=>{ // starburst sprite texture
      const cv=document.createElement('canvas'); cv.width=cv.height=128;
      const c=cv.getContext('2d')!;
      const g=c.createRadialGradient(64,64,2,64,64,62);
      g.addColorStop(0,'rgba(255,255,255,1)');
      g.addColorStop(0.35,'rgba(255,180,220,0.85)');
      g.addColorStop(1,'rgba(255,45,149,0)');
      c.fillStyle=g; c.fillRect(0,0,128,128);
      c.fillStyle='rgba(255,255,255,0.9)';
      for(const a of[0,Math.PI/2,Math.PI/4,-Math.PI/4]){
        c.save(); c.translate(64,64); c.rotate(a);
        c.fillRect(-62,-3,124,6); c.restore();
      }
      const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; return t;
    })();
    this.flash=new THREE.Mesh(new THREE.PlaneGeometry(0.42,0.42),
      new THREE.MeshBasicMaterial({map:flashTex,transparent:true,depthWrite:false,
        blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    this.flash.visible=false;
    this.setWeapon(weaponIndex);
  }
  /** Equip a store look (or undefined = stock). Rebuilds the mesh in place;
   *  a look bound to another weapon also switches to that weapon. */
  setLook(lookId:string|undefined){
    this.lookId=lookId;
    const look=lookId?weaponLookById(lookId):undefined;
    this.setWeapon(look?weaponIndexById(look.weaponId):this.weaponIndex);
  }
  get currentLook(){return this.lookId}
  /** Operator accent re-skins the stock glow (menu equip swap). */
  setAccent(accent:string){this.accent=accent;this.setWeapon(this.weaponIndex)}
  private weaponIndex=0;
  setWeapon(weaponIndex:number,lookId?:string){
    if(lookId!==undefined)this.lookId=lookId;
    this.weaponIndex=weaponIndex;
    const w=WEAPONS[weaponIndex]??WEAPONS[0]!;
    const rawLook=this.lookId?weaponLookById(this.lookId):undefined;
    // A look only skins ITS weapon — switching to another slot is stock.
    const look=rawLook?.weaponId===w.id?rawLook:undefined;
    const pal=look?look.palette
      :{body:w.design.body,trim:w.design.trim,glow:this.accent};
    const glass=look?.finish==='voidglass'||look?.finish==='storm-glass';
    disposeGroup(this.inner); this.inner.clear();
    // ---- shared palette materials (the only dressing builders share) ----
    const dark=new THREE.MeshPhysicalMaterial({color:pal.body,roughness:glass?0.16:0.42,
      metalness:glass?0.2:0.72,transparent:glass,opacity:glass?0.82:1,
      emissive:pal.body,emissiveIntensity:0.22,clearcoat:0.55,
      clearcoatRoughness:0.32,sheen:0.3,sheenColor:new THREE.Color('#c9a8ff')});
    const violet=new THREE.MeshStandardMaterial({color:pal.body,roughness:0.5,metalness:0.6});
    violet.color.offsetHSL(0,0,0.09);
    const brass=new THREE.MeshPhysicalMaterial({color:pal.trim,roughness:0.28,metalness:0.92,clearcoat:0.4,clearcoatRoughness:0.25});
    const glowM=new THREE.MeshStandardMaterial({color:pal.glow,
      emissive:pal.glow,emissiveIntensity:1.7,roughness:0.35});
    const cyan=new THREE.MeshStandardMaterial({color:pal.trim,
      emissive:pal.trim,emissiveIntensity:0.9});
    const pale=new THREE.MeshStandardMaterial({color:'#f5f0ff',roughness:0.35,metalness:0.1});
    const steel=new THREE.MeshPhysicalMaterial({color:'#d8dcff',roughness:0.18,
      metalness:0.92,emissive:pal.glow,emissiveIntensity:0.28,
      clearcoat:0.7,clearcoatRoughness:0.18});
    const mirrorM=new THREE.MeshPhysicalMaterial({color:'#cfe9ff',roughness:0.06,
      metalness:1,emissive:pal.trim,emissiveIntensity:0.35,clearcoat:1});
    // 0.24 Chris: arms/hands must READ in FPS — brighter glove,
    // pink X cuff, full forearm sleeve running back to camera.
    const gloveM=new THREE.MeshStandardMaterial({color:'#4a2a7a',
      roughness:0.8,metalness:0.05,emissive:'#2a1050',
      emissiveIntensity:0.55});
    const sleeveM=new THREE.MeshStandardMaterial({color:'#1c1030',
      roughness:0.9,emissive:pal.glow,emissiveIntensity:0.12});
    this.melee=w.kind==='melee'; this.swingMs=-1;

    // ---- primitive helpers. Forward is -Z, up +Y. ----
    const add=(geo:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0,rx=0,rz=0,ry=0)=>{
      const mesh=new THREE.Mesh(geo,m);
      mesh.position.set(x,y,z); mesh.rotation.set(rx,ry,rz);
      this.inner.add(mesh); return mesh;
    };
    /** Rounded box — no raw sharp boxes in the player's face. */
    const B=(bw:number,bh:number,bd:number,m:THREE.Material,x=0,y=0,z=0,rx=0,rz=0,ry=0)=>
      add(new RoundedBoxGeometry(bw,bh,bd,2,
        Math.min(0.018,bw/2.2,bh/2.2,bd/2.2)),m,x,y,z,rx,rz,ry);
    const S=(r:number,m:THREE.Material,x=0,y=0,z=0,sx=1,sy=1,sz=1)=>{
      const q=add(new THREE.SphereGeometry(r,18,14),m,x,y,z);
      q.scale.set(sx,sy,sz); return q;
    };
    /** Tube along Z. r = rear radius, frontR = muzzle-end radius. */
    const tube=(r:number,len:number,m:THREE.Material,x=0,y=0,z=0,frontR=r,open=false)=>
      add(new THREE.CylinderGeometry(r,frontR,len,20,1,open),m,x,y,z,Math.PI/2);
    /** Cylinder along Y (tilt with rz/rx), rTop for cones/domes. */
    const cylY=(r:number,h:number,m:THREE.Material,x=0,y=0,z=0,rz=0,rx=0,rTop=r)=>
      add(new THREE.CylinderGeometry(rTop,r,h,18),m,x,y,z,rx,rz);
    /** Capsule along Y; rx=PI/2 lays it along Z. */
    const cap=(r:number,len:number,m:THREE.Material,x=0,y=0,z=0,rx=0,rz=0)=>
      add(new THREE.CapsuleGeometry(r,len,5,14),m,x,y,z,rx,rz);
    /** Torus in the XY plane (facing the player) unless tilted; arc<2PI
     *  makes a curl (wave crests, claw curves). */
    const ring=(r:number,t:number,m:THREE.Material,x=0,y=0,z=0,rx=0,rz=0,arc=Math.PI*2)=>
      add(new THREE.TorusGeometry(r,t,8,28,arc),m,x,y,z,rx,rz);
    /** Cone with tip pointing forward (-Z). */
    const coneF=(r:number,h:number,m:THREE.Material,x=0,y=0,z=0,rz=0)=>
      add(new THREE.ConeGeometry(r,h,16),m,x,y,z,-Math.PI/2,rz);
    const coneU=(r:number,h:number,m:THREE.Material,x=0,y=0,z=0,rz=0,rx=0)=>
      add(new THREE.ConeGeometry(r,h,14),m,x,y,z,rx,rz);
    const octa=(r:number,m:THREE.Material,x=0,y=0,z=0,sx=1,sy=1,sz=1,rz=0)=>{
      const q=add(new THREE.OctahedronGeometry(r),m,x,y,z,0,rz);
      q.scale.set(sx,sy,sz); return q;
    };
    /** Glove hand + brass cuff toward the camera. Named for tests. */
    const glove=(x:number,y:number,z:number,sx=0.95,sy=1.15,sz=1.2,rx=0)=>{
      const g=S(0.06,gloveM,x,y,z,sx,sy,sz); g.rotation.x=rx; g.name='glove';
      // fingers curled over the grip + thumb
      for(let i=0;i<4;i++){
        const fg=cap(0.013,0.045,gloveM,x-0.03+i*0.02,y+0.035,z-0.045,1.15);
        fg.name='glove-finger';
      }
      const th=cap(0.014,0.05,gloveM,x+0.055,y+0.01,z-0.02,0.9,0.7);
      th.name='glove-finger';
      // wrist cuff + FOREARM sleeve back toward camera/down-out,
      // so an arm visibly holds every weapon (0.24).
      cap(0.045,0.05,brass,x,y-0.015,z+0.075,Math.PI/2);
      const side=x>=0?1:-1;
      const arm=cap(0.052,0.34,sleeveM,x+side*0.045,y-0.085,z+0.24,1.25,side*0.32);
      arm.name='forearm';
      const stripe=cap(0.054,0.03,glowM,x+side*0.03,y-0.055,z+0.16,1.25,side*0.32);
      stripe.name='forearm-stripe';
      return g;
    };
    /** Pistol grip with the right glove wrapped on it. */
    const grip=(x=0,y=-0.13,z=0.09,tilt=0.3,m:THREE.Material=dark)=>{
      cap(0.038,0.11,m,x,y,z,tilt);
      ring(0.043,0.006,cyan,x,y+0.025,z-0.008,Math.PI/2+tilt);
      ring(0.043,0.006,cyan,x,y-0.03,z+0.008,Math.PI/2+tilt);
      glove(x+0.01,y-0.01,z+0.01,0.9,1.25,1.1,tilt);
    };
    const foreGlove=(x=0,y=-0.05,z=-0.36,sx=1.05)=>glove(x,y,z,sx,0.85,1.3);
    /** OPEN-CENTRE ring sight: two side posts + torus, bead at the bottom
     *  edge only. Nothing ever fills the aim point. Named for tests. */
    const sight=(y=0.16,z=-0.02,r=0.03)=>{
      for(const sx of[-1,1])B(0.016,0.075,0.05,dark,sx*(r+0.015),y-0.038,z);
      const q=ring(r,0.007,cyan,0,y,z); q.name='open-sight';
      S(0.007,glowM,0,y-r+0.009,z);
    };
    /** Open scope: open-ended tube + end rings, no lens disc. */
    const scope=(y:number,z:number,len=0.22,r=0.034)=>{
      tube(r,len,dark,0,y,z,r,true);
      const q=ring(r,0.007,cyan,0,y,z-len/2); q.name='open-sight';
      ring(r,0.007,brass,0,y,z+len/2);
      B(0.03,0.07,0.04,dark,0,y-r-0.03,z+len*0.25);
      B(0.03,0.07,0.04,dark,0,y-r-0.03,z-len*0.25);
      cylY(0.02,0.035,brass,0,y+r+0.012,z); // turret, above the tube
    };
    /** Exposed gear in the YZ plane (on a receiver side, axis X). */
    const gearSide=(x:number,y:number,z:number,r:number,m:THREE.Material=brass)=>{
      const q=ring(r,r*0.2,m,x,y,z); q.rotation.y=Math.PI/2;
      for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
        B(0.026,r*0.42,r*0.42,m,x,y+Math.cos(a)*r*1.12,z+Math.sin(a)*r*1.12,-a);}
      cylY(r*0.34,0.04,glowM,x,y,z,Math.PI/2);
    };
    /** Glowing X (emblem / shuriken / mic grille). ry turns it to a side. */
    const xMark=(x:number,y:number,z:number,s:number,m:THREE.Material=glowM,t=0.03,ry=0)=>{
      for(const r of[Math.PI/4,-Math.PI/4])B(t,s,t,m,x,y,z,0,r,ry);
    };
    const star=(x:number,y:number,z:number,r:number,m:THREE.Material=glowM)=>
      octa(r,m,x,y,z,1,1,0.4);
    /** Flat heart facing the player (lobes + downward point). */
    const heart=(x:number,y:number,z:number,s:number,m:THREE.Material)=>{
      S(s*0.52,m,x-s*0.45,y+s*0.32,z,1,1,0.45);
      S(s*0.52,m,x+s*0.45,y+s*0.32,z,1,1,0.45);
      const tip=coneU(s*0.95,s*1.5,m,x,y-s*0.38,z,0,Math.PI);
      tip.scale.set(1,1,0.45);
    };
    /** Flat spade (inverted heart + stem) facing the player. */
    const spade=(x:number,y:number,z:number,s:number,m:THREE.Material)=>{
      S(s*0.52,m,x-s*0.45,y-s*0.1,z,1,1,0.45);
      S(s*0.52,m,x+s*0.45,y-s*0.1,z,1,1,0.45);
      const tip=coneU(s*0.95,s*1.5,m,x,y+s*0.42,z);
      tip.scale.set(1,1,0.45);
      B(s*0.34,s*0.55,s*0.3,m,x,y-s*0.78,z);
    };
    /** Stage-mic head: ball + grille rings + glow band. */
    const micHead=(x:number,y:number,z:number,r:number,m:THREE.Material=violet)=>{
      S(r,m,x,y,z,1,1.08,1);
      ring(r*1.01,0.008,brass,x,y,z);
      const side=ring(r*1.01,0.008,brass,x,y,z); side.rotation.y=Math.PI/2;
      ring(r*0.84,0.01,glowM,x,y-r*0.55,z,Math.PI/2);
      ring(r*0.84,0.007,cyan,x,y+r*0.55,z,Math.PI/2);
    };
    /** Curved magazine: stacked segments arcing forward. */
    const magCurve=(x:number,y:number,z:number,n=3,m:THREE.Material=violet)=>{
      for(let i=0;i<n;i++)
        B(0.052,0.11,0.078,m,x,y-i*0.082,z-i*0.03,0.16+i*0.16);
    };
    /** Skeleton stock: twin rails + butt pad. */
    const stockRails=(y=0,z0=0.16,len=0.2)=>{
      for(const sx of[-1,1])cap(0.013,len,brass,sx*0.038,y,z0+len/2,Math.PI/2);
      B(0.095,0.16,0.035,dark,0,y-0.01,z0+len+0.02);
      S(0.055,violet,0,y+0.045,z0+len-0.03,0.85,0.65,1.4); // cheek rest
    };
    /** One throwable axe: handle, wedge head, glow edge, X rivet. */
    const axe=(x:number,y:number,z:number,rz:number,flip:1|-1)=>{
      cap(0.021,0.36,violet,x,y,z,0,rz);
      const hx=x-Math.sin(rz)*0.2, hy=y+Math.cos(rz)*0.2;
      const head=coneU(0.095,0.2,steel,hx+flip*0.075,hy,z,flip>0?-Math.PI/2:Math.PI/2);
      head.scale.set(1,1,0.3);
      const edge=coneU(0.07,0.12,glowM,hx+flip*0.15,hy,z,flip>0?-Math.PI/2:Math.PI/2);
      edge.scale.set(1,1,0.22);
      B(0.055,0.09,0.045,brass,hx,hy,z,0,rz); // poll
      star(hx+flip*0.06,hy,z-0.028,0.026);
      ring(0.028,0.007,cyan,x+Math.sin(rz)*0.16,y-Math.cos(rz)*0.16,z,Math.PI/2,rz);
    };

    // ---- per-weapon builders. Each returns muzzle + pattern length. ----
    type Built={m:[number,number,number];len:number};
    const builders:Record<string,()=>Built>={
    /** Baseline carbine: coil rings + ring muzzle + glowing cell magazine. */
    'pulse-rifle':()=>{
      const recv=cap(0.072,0.34,dark,0,0,-0.08,Math.PI/2); recv.scale.x=0.78;
      cap(0.052,0.26,violet,0,0.045,-0.3,Math.PI/2);
      tube(0.02,0.3,brass,0,0.045,-0.52);
      for(let i=0;i<3;i++)
        ring(0.042,0.011,i===1?glowM:brass,0,0.045,-0.44-i*0.09);
      tube(0.032,0.07,dark,0,0.045,-0.65);
      ring(0.05,0.014,cyan,0,0.045,-0.69); // open ring muzzle
      B(0.09,0.05,0.11,dark,0,-0.05,-0.15);
      B(0.068,0.17,0.088,glowM,0,-0.15,-0.16,0.15); // power-cell mag
      for(const sx of[-1,1]){
        cap(0.01,0.34,cyan,sx*0.055,-0.01,-0.16,Math.PI/2);
        B(0.018,0.025,0.26,dark,sx*0.04,0.115,-0.08); // carry-handle rails
      }
      sight(0.165,0.02,0.028);
      grip(); cap(0.032,0.09,violet,0,-0.08,-0.38,0.15); foreGlove(0,-0.09,-0.39);
      const stock=cap(0.058,0.16,dark,0,-0.01,0.22,Math.PI/2); stock.scale.x=0.75;
      B(0.07,0.15,0.04,violet,0,-0.02,0.33);
      gearSide(0.058,0.01,-0.02,0.04);
      return{m:[0,0.045,-0.72],len:0.62};
    },
    /** Wide twin bores, pump, shell saddle — no magazine, no single barrel. */
    'scattergun':()=>{
      B(0.13,0.13,0.3,dark,0,0,-0.02);
      B(0.03,0.02,0.52,brass,0,0.085,-0.32); // top rib
      for(const sx of[-1,1]){
        tube(0.042,0.52,dark,sx*0.046,0.035,-0.38,0.046);
        ring(0.046,0.01,brass,sx*0.046,0.035,-0.65);
        S(0.032,gloveM,sx*0.046,0.035,-0.64,1,1,0.25); // dark bore mouth
      }
      tube(0.03,0.42,brass,0,-0.045,-0.34); // under-barrel tube magazine
      const pump=cap(0.065,0.18,violet,0,-0.01,-0.36,Math.PI/2); pump.scale.x=1.25;
      for(let i=0;i<3;i++){
        const gr=ring(0.068,0.008,brass,0,-0.01,-0.29-i*0.07); gr.scale.x=1.25;
      }
      cylY(0.028,0.14,brass,0,-0.01,-0.15,Math.PI/2); // break-action hinge
      for(let i=0;i<3;i++) // shells in the side saddle
        cylY(0.016,0.07,i===1?glowM:brass,0.075,-0.02,0.04-i*0.055);
      sight(0.16,-0.02,0.026);
      grip(0,-0.14,0.1); foreGlove(0,-0.075,-0.36,1.2);
      B(0.08,0.13,0.24,violet,0,-0.03,0.24,-0.12);
      B(0.085,0.17,0.04,dark,0,-0.05,0.36);
      return{m:[0,0.035,-0.68],len:0.6};
    },
    /** A keytar: flat keyboard body, piano keys, neck, speaker muzzle. */
    'keytar-blaster':()=>{
      B(0.24,0.09,0.62,dark,0,0.02,-0.1);
      B(0.2,0.07,0.18,violet,0,0.015,-0.46);
      tube(0.075,0.06,dark,0,0.015,-0.56,0.09,true); // speaker bell
      ring(0.09,0.014,glowM,0,0.015,-0.59);
      add(new THREE.ConeGeometry(0.055,0.07,18),brass,0,0.015,-0.56,Math.PI/2);
      for(let i=0;i<8;i++) // white keys along the top
        B(0.17,0.018,0.042,pale,-0.01,0.075,0.1-i*0.046);
      for(const i of[0,1,3,4,5]) // black keys, raised and offset
        B(0.09,0.02,0.028,dark,-0.05,0.09,0.077-i*0.046);
      const neck=B(0.07,0.4,0.05,violet,0.15,0.13,0.2,0,-0.55); neck.name='neck';
      for(let i=0;i<5;i++){const t=-0.14+i*0.07; // fret buttons up the neck
        S(0.014,i%2?cyan:glowM,0.15+Math.sin(0.55)*t,0.13+Math.cos(0.55)*t,0.168);}
      ring(0.035,0.01,brass,0.125,0.02,-0.02,0,0).rotation.y=Math.PI/2; // pitch wheel
      for(let i=0;i<3;i++)cylY(0.016,0.025,brass,0.085,0.075,0.14-i*0.07); // knobs
      cap(0.012,0.5,cyan,0,-0.045,-0.08,Math.PI/2); // under-glow strip
      cap(0.008,0.14,dark,0,0.1,-0.3); // antenna stem to the open ring
      const q=ring(0.035,0.007,cyan,0,0.185,-0.3); q.name='open-sight';
      glove(0.07,0.03,0.02,1,0.7,1.25); // right hand over the keys
      glove(0.06,0.0,0.2,0.95,1.1,1.1); // left hand on the neck root
      return{m:[0,0.015,-0.62],len:0.62};
    },
    /** Tall monolith slab, very long rails, twin prongs, floating shard. */
    'monolith-lance':()=>{
      B(0.07,0.22,0.42,dark,0,0.02,-0.05);
      for(const sx of[-1,1])for(let i=0;i<3;i++) // glowing runes on the slab
        B(0.006,0.15,0.028,i===1?glowM:cyan,sx*0.037,0.02,0.08-i*0.13);
      tube(0.016,0.62,brass,0,0.045,-0.55);
      for(const sx of[-1,1])cap(0.008,0.55,cyan,sx*0.035,0.045,-0.52,Math.PI/2);
      for(const sx of[-1,1])coneF(0.018,0.34,steel,sx*0.045,0.045,-0.92);
      ring(0.055,0.01,brass,0,0.045,-0.8);
      octa(0.05,glowM,0,0.045,-0.86,0.55,1.4,0.55); // shard between prongs
      scope(0.185,-0.08,0.24,0.034);
      B(0.045,0.2,0.07,violet,0,-0.18,-0.12,0.1);
      grip(); cap(0.03,0.1,violet,0,-0.1,-0.28,0.15); foreGlove(0,-0.11,-0.29);
      B(0.06,0.18,0.22,dark,0,0,0.26);
      B(0.065,0.2,0.03,brass,0,0,0.38);
      for(const sx of[-1,1])cap(0.009,0.2,brass,sx*0.055,-0.13,-0.6,0.5,sx*0.35); // bipod
      return{m:[0,0.045,-1.04],len:0.95};
    },
    /** Receiver sliced into offset glitch segments + pixel cubes + can. */
    'glitch-smg':()=>{
      const off:[[number,number],...[number,number][]]=
        [[0,0],[0.02,0.016],[-0.016,-0.012],[0.012,0.022]];
      off.forEach(([ox,oy],i)=>
        B(0.11,0.13,0.11,i%2?violet:dark,ox,oy,0.08-i*0.115));
      for(let i=0;i<6;i++) // floating glitch pixels
        B(0.028,0.028,0.028,i%2?glowM:cyan,
          (i%2?1:-1)*(0.09+(i%3)*0.02),0.09-(i%3)*0.07,0.02-i*0.07,0,i*0.4);
      tube(0.05,0.26,dark,0,0.045,-0.52,0.045); // fat suppressor
      for(let i=0;i<3;i++)ring(0.052,0.008,cyan,0,0.045,-0.44-i*0.08);
      ring(0.045,0.01,glowM,0,0.045,-0.66);
      B(0.05,0.025,0.34,brass,0,0.115,-0.08);
      sight(0.165,-0.02,0.03);
      magCurve(0,-0.13,-0.1,3,dark); // long curved mag
      grip(0,-0.13,0.1);
      cap(0.032,0.09,violet,0,-0.09,-0.3,0.2); foreGlove(0,-0.1,-0.31);
      stockRails(0.01,0.16,0.18); // wire stock
      B(0.012,0.03,0.2,glowM,0.062,0.03,-0.12); // glitch strip
      return{m:[0,0.045,-0.68],len:0.55};
    },
    /** Angular wedge, open scope, shrinking echo rings, triple muzzle. */
    'echo-burst-rifle':()=>{
      B(0.1,0.14,0.44,dark,0,0,-0.08);
      const wedge=coneF(0.09,0.3,violet,0,0.02,-0.42); wedge.scale.x=0.65;
      tube(0.018,0.34,brass,0,0.045,-0.58);
      for(let i=0;i<3;i++) // echo rings, open centre, shrinking forward
        ring(0.078-i*0.015,0.008,i===1?glowM:cyan,0,0.045,-0.44-i*0.11);
      for(const[ox,oy]of[[0,0.035],[-0.035,-0.02],[0.035,-0.02]]as const)
        tube(0.016,0.12,brass,ox,0.045+oy,-0.72);
      scope(0.18,-0.1,0.22,0.036);
      for(const sx of[-1,1]){ // swept side fins
        const fin=add(new THREE.ConeGeometry(0.05,0.34,4),violet,
          sx*0.08,0,0.02,-Math.PI/2.4,sx*0.45);
        fin.scale.x=0.25;
      }
      B(0.055,0.19,0.09,violet,0,-0.16,-0.14,0.22);
      grip(); foreGlove(0,-0.06,-0.36);
      B(0.07,0.13,0.24,dark,0,-0.01,0.24);
      S(0.06,violet,0,0.05,0.2,0.8,0.65,1.5);
      return{m:[0,0.045,-0.8],len:0.7};
    },
    /** Fat launch tube, flared bell, comet warhead peeking out. */
    'comet-bazooka':()=>{
      tube(0.105,0.92,dark,0,0,-0.16,0.1);
      tube(0.1,0.22,violet,0,0,-0.68,0.165,true); // open bell
      ring(0.165,0.016,brass,0,0,-0.79);
      tube(0.065,0.18,dark,0,0,0.37,0.105); // rear vent cone
      coneF(0.075,0.32,brass,0,0,-0.8); // comet warhead
      S(0.032,glowM,0,0,-0.95);
      for(let i=0;i<3;i++){const a=i/3*Math.PI*2; // tail fins + sparkles
        const fin=coneF(0.03,0.14,cyan,Math.cos(a)*0.07,Math.sin(a)*0.07,-0.68);
        fin.scale.x=0.4; fin.rotation.z=a;
        star(Math.cos(a+0.6)*0.19,Math.sin(a+0.6)*0.19,-0.72,0.028);
      }
      for(const z of[-0.45,-0.1,0.22])ring(0.112,0.016,brass,0,0,z);
      B(0.08,0.045,0.3,glowM,0,0.115,-0.12); // top power cell
      for(const sx of[-1,1])cap(0.011,0.5,cyan,sx*0.108,-0.02,-0.16,Math.PI/2);
      sight(0.185,-0.42,0.03);
      cap(0.034,0.1,dark,0,-0.15,-0.34,0.15); foreGlove(0,-0.16,-0.35);
      grip(0,-0.16,0.14,0.3);
      B(0.12,0.04,0.2,violet,0,-0.12,0.3); // shoulder pad
      return{m:[0,0,-0.97],len:0.9};
    },
    /** Curved serrated blade, eye guard — no gun parts at all. */
    'nightmare-sword':()=>{
      for(let i=0;i<4;i++){ // blade curving upward in segments
        const seg=coneF(0.058-i*0.009,0.32,steel,0,0.02+i*0.02,-0.3-i*0.19);
        seg.scale.x=0.3; seg.rotation.x=-Math.PI/2+i*0.07;
      }
      cap(0.007,0.68,glowM,0,0.05,-0.56,Math.PI/2-0.09).scale.x=0.6; // fuller
      for(let i=0;i<4;i++) // serration teeth under the edge
        coneU(0.016,0.06,steel,0,-0.025+i*0.016,-0.36-i*0.16,0,Math.PI-0.4);
      for(const sx of[-1,1]){ // swept guard horns
        const horn=coneF(0.02,0.22,brass,sx*0.1,0.02,-0.12,sx*0.5);
        horn.scale.x=0.6;
      }
      ring(0.045,0.014,brass,0,0.02,-0.07);
      S(0.032,glowM,0,0.02,-0.07,1,1,0.55); // nightmare eye
      cap(0.026,0.13,dark,0,0,0.05,Math.PI/2);
      for(let i=0;i<3;i++)ring(0.03,0.006,cyan,0,0,i*0.045);
      octa(0.04,glowM,0,0,0.17,1,1,1.6); // pommel
      glove(0.01,-0.01,0.06,0.9,1.1,1.35);
      glove(-0.1,-0.12,-0.02,1,0.7,1.15); // off hand, palm up…
      S(0.026,glowM,-0.1,-0.04,-0.02,1,1,0.6); // …holding a second eye
      ring(0.04,0.008,brass,-0.1,-0.04,-0.02);
      return{m:[0,0.1,-1.04],len:0.9};
    },
    /** Triangular housing, coil rings, floating prism splitting the beam. */
    'prism-beam':()=>{
      add(new THREE.CylinderGeometry(0.11,0.09,0.5,3),dark,0,0.01,-0.12,Math.PI/2);
      for(let i=0;i<4;i++)
        ring(0.098-i*0.012,0.014,i%2?glowM:brass,0,0.045,-0.36-i*0.1);
      for(let i=0;i<3;i++){const a=i/3*Math.PI*2+0.5;
        cap(0.009,0.42,cyan,Math.cos(a)*0.072,0.045+Math.sin(a)*0.072,-0.52,Math.PI/2);}
      octa(0.058,glowM,0,0.045,-0.82,0.75,1.5,0.75); // the prism
      octa(0.032,cyan,-0.075,0.045,-0.78,0.7,1.4,0.7);
      octa(0.032,brass,0.075,0.045,-0.78,0.7,1.4,0.7);
      for(const sx of[-1,1]) // split-beam rods converging past the prism
        cap(0.006,0.16,glowM,sx*0.026,0.045,-0.93,Math.PI/2,sx*0.16);
      cylY(0.07,0.09,glowM,0,-0.14,-0.12,Math.PI/2); // cell drum
      cylY(0.075,0.02,brass,-0.055,-0.14,-0.12,Math.PI/2);
      cylY(0.075,0.02,brass,0.055,-0.14,-0.12,Math.PI/2);
      const q=ring(0.04,0.008,cyan,0,0.17,-0.18); q.name='open-sight';
      for(const sx of[-1,1])B(0.014,0.06,0.04,dark,sx*0.045,0.13,-0.18);
      grip(); foreGlove(0,-0.07,-0.44);
      octa(0.07,violet,0,0.01,0.24,0.8,1,1.9); // crystal stock
      return{m:[0,0.045,-0.98],len:0.62};
    },
    /** Spray can + sparkler wires fanning out with star sparks. */
    'chaos-sparkler':()=>{
      cylY(0.075,0.34,dark,0,-0.02,-0.16,0.1,-0.35); // tilted can
      cylY(0.078,0.15,glowM,0,-0.03,-0.145,0.1,-0.35); // label band
      S(0.075,brass,0.018,0.135,-0.215,1,0.6,1); // cap dome
      B(0.045,0.035,0.07,violet,0.02,0.17,-0.24,-0.35); // nozzle block
      B(0.02,0.015,0.12,cyan,0.02,0.185,-0.16,-0.15); // trigger lever
      for(let i=0;i<5;i++){ // sparkler wires + star sparks
        const a=(i-2)*0.32;
        cap(0.005,0.3,steel,Math.sin(a)*0.09,0.24,-0.36,-1.15,a);
        star(Math.sin(a)*0.19,0.31-Math.abs(i-2)*0.025,-0.5,0.03,
          i%2?cyan:glowM);
        S(0.011,glowM,Math.sin(a)*0.13,0.27,-0.43);
      }
      ring(0.078,0.01,brass,-0.018,-0.175,-0.105,Math.PI/2-0.35); // base rim
      const q=ring(0.05,0.007,cyan,0.02,0.2,-0.3,0.5); q.name='open-sight';
      glove(0.03,-0.1,-0.1,1.1,1.15,1.1,-0.3); // shaking hand on the can
      glove(-0.03,-0.21,-0.2,1.05,0.75,1.2); // other hand under it
      return{m:[0,0.28,-0.52],len:0.45};
    },
    /** Drum magazine + launch rails + a loaded glowing X shuriken. */
    'x-shuriken-launcher':()=>{
      B(0.16,0.17,0.42,dark,0,0,-0.1);
      B(0.05,0.025,0.3,brass,0,0.1,-0.08);
      sight(0.16,-0.02,0.03);
      cylY(0.11,0.07,violet,0,-0.17,-0.14,Math.PI/2); // drum mag
      xMark(0.045,-0.17,-0.14,0.15,glowM,0.032,Math.PI/2);
      xMark(-0.045,-0.17,-0.14,0.15,glowM,0.032,Math.PI/2);
      for(const sx of[-1,1]){
        cap(0.011,0.3,brass,sx*0.07,0.02,-0.45,Math.PI/2); // launch rails
        xMark(sx*0.082,0.01,-0.08,0.13,cyan,0.026,Math.PI/2); // side X
      }
      B(0.05,0.14,0.04,gloveM,0,0.02,-0.32); // dark launch slot
      xMark(0,0.02,-0.58,0.27,glowM,0.046); // loaded X shuriken
      ring(0.045,0.012,brass,0,0.02,-0.58);
      for(const a of[Math.PI/4,3*Math.PI/4,5*Math.PI/4,7*Math.PI/4]){
        const tip=coneU(0.026,0.09,steel,Math.cos(a)*0.16,0.02+Math.sin(a)*0.16,-0.58,a-Math.PI/2);
        tip.scale.z=0.35;
      }
      grip(); foreGlove(0,-0.08,-0.4);
      B(0.09,0.13,0.18,dark,0,-0.01,0.2);
      return{m:[0,0.02,-0.64],len:0.6};
    },
    /** Ultra-slim needle rifle, twin daggers flanking the fore-end. */
    'void-needle':()=>{
      B(0.065,0.1,0.36,dark,0,0.01,-0.02);
      tube(0.011,0.66,steel,0,0.045,-0.52);
      tube(0.028,0.3,dark,0,0.045,-0.78,0.02); // slim suppressor
      coneF(0.012,0.16,cyan,0,0.045,-0.99); // needle tip
      ring(0.06,0.008,cyan,0,0.045,-0.62); // void ring around the barrel
      scope(0.165,-0.06,0.26,0.028);
      for(const sx of[-1,1]){ // twin void daggers
        const blade=coneF(0.028,0.34,steel,sx*0.088,0,-0.48);
        blade.scale.x=0.35;
        B(0.075,0.018,0.03,brass,sx*0.088,0,-0.3);
        cap(0.014,0.12,dark,sx*0.088,0,-0.22,Math.PI/2);
        cap(0.005,0.24,glowM,sx*0.088,0.008,-0.46,Math.PI/2);
        octa(0.02,glowM,sx*0.088,0,-0.15,1,1,1.5);
      }
      B(0.035,0.17,0.06,violet,0,-0.14,-0.08,0.12); // needle-thin mag
      grip(0,-0.12,0.09,0.3); foreGlove(0,-0.06,-0.34);
      stockRails(0.02,0.18,0.18);
      return{m:[0,0.045,-1.06],len:0.85};
    },
    /** Exposed meshing gears, winding key, clock face, triple muzzle. */
    'gear-repeater':()=>{
      B(0.12,0.16,0.4,dark,0,0,-0.08);
      cap(0.05,0.22,violet,0,0.02,-0.4,Math.PI/2); // fore shroud
      tube(0.024,0.38,brass,0,0.045,-0.52);
      for(const[ox,oy]of[[0,0.032],[-0.032,-0.018],[0.032,-0.018]]as const)
        tube(0.015,0.11,brass,ox,0.045+oy,-0.72);
      gearSide(0.068,0.02,-0.24,0.075); // exposed gear train, right side
      gearSide(0.068,-0.065,-0.06,0.055);
      gearSide(0.068,0.07,0.07,0.045);
      gearSide(-0.068,0.0,-0.14,0.06);
      cap(0.012,0.09,brass,0.1,0.02,0.14,0,Math.PI/2); // winding-key stem
      const bow=ring(0.045,0.011,brass,0.15,0.02,0.14); bow.rotation.y=Math.PI/2;
      B(0.014,0.08,0.014,brass,0.15,0.02,0.14);
      const clock=ring(0.052,0.01,brass,-0.065,0.03,-0.3); // clock face, left
      clock.rotation.y=Math.PI/2;
      B(0.008,0.042,0.008,glowM,-0.068,0.045,-0.3,-0.7); // clock hands
      B(0.008,0.008,0.036,glowM,-0.068,0.03,-0.315);
      sight(0.165,-0.04,0.03);
      magCurve(0,-0.13,-0.12,3,brass);
      grip(0,-0.13,0.1,0.3,violet); foreGlove(0,-0.05,-0.42);
      B(0.08,0.14,0.22,violet,0,-0.01,0.24);
      B(0.085,0.16,0.03,brass,0,-0.01,0.36); // brass butt plate
      return{m:[0,0.045,-0.79],len:0.68};
    },
    /** Bulbous pod chamber, mushroom cap, gill bell, sprouting toadstools. */
    'spore-burster':()=>{
      S(0.13,dark,0,0,-0.14,0.95,1.05,1.5); // pod chamber
      for(const[ox,oy,oz]of[[0.09,0.06,-0.2],[-0.1,0.02,-0.08],[0.07,-0.07,-0.28],
          [-0.06,0.09,-0.3],[0.11,-0.02,-0.05]]as const)
        S(0.022,glowM,ox,oy,oz); // glowing spots
      const capTop=add(new THREE.SphereGeometry(0.135,20,12,0,Math.PI*2,0,Math.PI/2),
        violet,0,0.1,-0.16);
      capTop.scale.set(1,0.65,1.3); // mushroom cap
      ring(0.12,0.014,cyan,0,0.1,-0.16,Math.PI/2).scale.set(1,1.3,1);
      tube(0.07,0.24,violet,0,0.02,-0.48,0.13,true); // gill bell
      ring(0.13,0.018,glowM,0,0.02,-0.6);
      S(0.06,glowM,0,0.02,-0.58,1,1,1.3); // spore pod in the bell
      S(0.02,cyan,0.03,0.06,-0.62); S(0.016,cyan,-0.035,-0.01,-0.63);
      for(const[ox,oz,s]of[[0.08,-0.3,1],[-0.09,-0.02,0.8],[0.05,0.02,0.65]]as const){
        cylY(0.012*s,0.05*s,pale,ox,0.16*s+0.04,oz); // sprouting toadstools
        const c=add(new THREE.SphereGeometry(0.038*s,14,8,0,Math.PI*2,0,Math.PI/2),
          glowM,ox,0.185*s+0.04,oz);
        c.scale.y=0.7;
      }
      cap(0.008,0.12,pale,0,0.17,-0.34); // stem to the spore ring sight
      const q=ring(0.035,0.007,cyan,0,0.25,-0.34); q.name='open-sight';
      cap(0.04,0.14,violet,0,-0.16,0.02,0.3); glove(0.01,-0.17,0.03,0.9,1.2,1.1,0.3);
      foreGlove(0,-0.14,-0.32,1.15);
      for(const sx of[-1,1]) // root tendrils trailing back
        cap(0.014,0.24,violet,sx*0.06,-0.06,0.14,Math.PI/2-0.35,sx*0.3);
      return{m:[0,0.02,-0.68],len:0.6};
    },
    /** Massive cracked slab cradling one huge obsidian shard. */
    'obsidian-shardcaster':()=>{
      B(0.13,0.26,0.46,dark,0,0.03,-0.1);
      octa(0.09,violet,0,0.19,-0.22,0.75,1.1,1.4); // slab crown shard
      for(const sx of[-1,1])for(let i=0;i<3;i++) // glowing cracks
        B(0.006,0.13,0.02,i===1?glowM:cyan,sx*0.067,0.05-i*0.02,0.02-i*0.14,0,sx*0.55);
      for(const sx of[-1,1])coneF(0.025,0.36,brass,sx*0.06,0.05,-0.58);
      ring(0.085,0.012,cyan,0,0.05,-0.48);
      octa(0.09,steel,0,0.05,-0.64,0.7,1.7,0.7); // loaded shard
      octa(0.04,glowM,0,0.05,-0.64,0.5,1.2,0.5);
      B(0.035,0.09,0.05,dark,0,0.19,-0.1); // scope mount post
      scope(0.26,-0.1,0.2,0.032);
      for(let i=0;i<3;i++) // shard-cluster magazine
        octa(0.045,violet,0,-0.16,-0.02-i*0.07,0.65,1.5,0.65);
      grip(0,-0.15,0.12,0.3); foreGlove(0,-0.14,-0.3,1.1);
      B(0.11,0.22,0.2,dark,0,0.01,0.24);
      B(0.115,0.24,0.03,brass,0,0.01,0.35);
      return{m:[0,0.05,-0.82],len:0.75};
    },
    /** Claw gauntlet: husk forearm, palm core, four converging talons. */
    'dread-talon':()=>{
      const arm=cap(0.085,0.34,dark,0,-0.02,0.02,Math.PI/2); arm.scale.x=0.9;
      for(let i=0;i<4;i++){const a=i/4*Math.PI*2+0.4; // cracked husk plates
        octa(0.045,violet,Math.cos(a)*0.075,-0.02+Math.sin(a)*0.075,-0.02-i*0.02,
          0.7,0.7,1.6);}
      for(let i=0;i<3;i++) // glow cracks along the forearm
        B(0.008,0.02,0.16,glowM,(i-1)*0.045,0.055,-0.02+i*0.03,0,(i-1)*0.4);
      S(0.085,violet,0,0,-0.24,1,0.9,1.1); // palm
      S(0.04,glowM,0,0.02,-0.34); // dread core
      ring(0.065,0.01,cyan,0,0.02,-0.35); // open ring around the core
      for(const[ox,oy]of[[-0.07,0.07],[0.07,0.07],[-0.09,-0.03],[0.09,-0.03]]as const){
        S(0.034,brass,ox,oy,-0.3); // knuckle
        const base=coneF(0.03,0.3,dark,ox,oy,-0.44);
        base.rotation.z=ox>0?0.18:-0.18; base.rotation.x=-Math.PI/2+(oy>0?-0.15:0.15);
        const tip=coneF(0.017,0.26,steel,ox*0.5,oy*0.5+0.01,-0.68);
        tip.rotation.z=ox>0?0.3:-0.3; tip.rotation.x=-Math.PI/2+(oy>0?-0.28:0.28);
        cap(0.005,0.2,glowM,ox*0.8,oy*0.8,-0.5,Math.PI/2);
      }
      const thumb=coneF(0.024,0.24,steel,-0.11,-0.09,-0.42); // thumb talon
      thumb.rotation.z=-0.45;
      glove(0.01,-0.03,0.16,0.95,1.05,1.2); // hand inside the gauntlet
      glove(-0.02,-0.15,-0.04,1.05,0.75,1.25); // supporting hand
      return{m:[0,0.02,-0.82],len:0.7};
    },
    /** Short fat bubble carbine: bubble drum, cork ball, star charm. */
    'dream-popper':()=>{
      const body=cap(0.095,0.28,violet,0,0.01,-0.12,Math.PI/2); body.scale.x=0.95;
      S(0.1,dark,0,-0.14,-0.16,1,1,0.8); // bubble drum
      for(let i=0;i<5;i++){const a=i/5*Math.PI*2;
        S(0.026,i%2?cyan:glowM,Math.cos(a)*0.085,-0.14+Math.sin(a)*0.085,-0.2);}
      tube(0.035,0.24,brass,0,0.045,-0.42,0.05);
      ring(0.065,0.016,cyan,0,0.045,-0.56); // pop ring
      S(0.04,pale,0,0.045,-0.57); // cork ball
      star(0,0.13,-0.02,0.045);
      sight(0.17,-0.14,0.034);
      for(const sx of[-1,1])star(sx*0.092,0.02,-0.14,0.032,cyan);
      for(let i=0;i<4;i++) // confetti dots
        S(0.013,i%2?glowM:cyan,(i%2?1:-1)*0.08,0.07-(i%3)*0.05,-0.02-i*0.08);
      grip(0,-0.13,0.08,0.3); foreGlove(0,-0.06,-0.4);
      S(0.085,violet,0,0,0.22,0.85,0.95,1.3); // bubble butt stock
      ring(0.07,0.012,brass,0,0,0.3);
      return{m:[0,0.045,-0.63],len:0.55};
    },
    /** Thrown lance: heart head, spade guard, ribbons, both hands on shaft. */
    'heart-lance':()=>{
      tube(0.018,0.82,brass,0,0.03,-0.3);
      heart(0,0.06,-0.76,0.11,glowM); // heart head
      coneF(0.03,0.24,steel,0,0.03,-0.88); // lance tip through the heart
      ring(0.055,0.011,brass,0,0.03,-0.7);
      spade(0,0.05,-0.2,0.09,brass); // spade guard
      ring(0.04,0.009,cyan,0,0.03,-0.2);
      for(const sx of[-1,1]){ // ribbons streaming from the guard
        cap(0.011,0.3,glowM,sx*0.07,-0.05,-0.05,Math.PI/2-0.45,sx*0.35);
        star(sx*0.11,-0.13,0.06,0.026,cyan);
      }
      cap(0.032,0.22,dark,0,0.03,0.12,Math.PI/2); // wrapped grip section
      for(let i=0;i<3;i++)ring(0.036,0.006,cyan,0,0.03,0.05+i*0.07);
      heart(0,0.03,0.3,0.05,glowM); // heart pommel
      cap(0.007,0.1,brass,0,0.11,-0.2); // stem to the open ring sight
      const q=ring(0.03,0.007,cyan,0,0.175,-0.2); q.name='open-sight';
      glove(0.01,0.02,0.14,0.9,1.1,1.25);
      glove(-0.01,0.01,-0.34,0.95,0.95,1.25);
      return{m:[0,0.03,-1.0],len:0.85};
    },
    /** Elegant aria mic: star halo, floating notes, presenting off hand. */
    'starlight-aria':()=>{
      cap(0.032,0.34,dark,0,-0.02,-0.2,-1.0); // tilted mic handle
      for(let i=0;i<3;i++)
        ring(0.037,0.007,i===1?glowM:brass,0,-0.09+i*0.07,-0.14-i*0.06,Math.PI/2-1.0);
      micHead(0,0.1,-0.4,0.085);
      ring(0.135,0.01,glowM,0,0.1,-0.43); // star halo around the mic
      for(let i=0;i<5;i++){const a=i/5*Math.PI*2+0.3;
        star(Math.cos(a)*0.135,0.1+Math.sin(a)*0.135,-0.43,0.026,
          i%2?cyan:glowM);}
      star(0,0.1,-0.54,0.034); // beam emitter star
      for(const[ox,oy,oz]of[[-0.16,0.16,-0.3],[0.17,0.02,-0.22]]as const){
        S(0.028,glowM,ox,oy,oz,1.15,0.8,0.5); // music-note heads
        cap(0.006,0.11,cyan,ox+0.028,oy+0.05,oz,0,0.12); // note stems
        octa(0.02,cyan,ox+0.045,oy+0.1,oz,0.6,1.3,0.4,0.5); // note flags
      }
      cap(0.008,0.22,dark,0.03,-0.16,0.02,Math.PI/2-0.5,0.3); // cable
      cap(0.008,0.18,dark,0.07,-0.24,0.16,Math.PI/2-0.2,0.5);
      glove(0.01,-0.08,-0.1,0.9,1.2,1.1,-0.5); // hand on the handle
      glove(-0.09,-0.11,-0.34,1.05,0.65,1.2); // presenting palm
      return{m:[0,0.1,-0.58],len:0.55};
    },
    /** Surfboard body, water tank, curling wave crests, wide bell. */
    'wake-cannon':()=>{
      S(0.11,dark,0,-0.01,-0.1,0.85,0.75,2.2); // surfboard hull
      B(0.03,0.014,0.44,glowM,0,0.075,-0.1); // deck stripe
      cap(0.062,0.3,violet,0,0.1,-0.06,Math.PI/2); // water tank
      ring(0.066,0.01,cyan,0,0.1,-0.2); ring(0.066,0.01,cyan,0,0.1,0.08);
      tube(0.055,0.34,brass,0,0.02,-0.48,0.085);
      ring(0.095,0.016,cyan,0,0.02,-0.66);
      S(0.055,glowM,0,0.02,-0.64,1,1,0.7); // wave shell in the bell
      for(const sx of[-1,1]){ // curling wave crests
        ring(0.105,0.02,cyan,sx*0.11,0.1,-0.36,0,sx>0?2.4:0.7,Math.PI*1.25);
        star(sx*0.16,0.19,-0.36,0.024,glowM);
        const fin=coneU(0.045,0.16,violet,sx*0.08,-0.1,0.12,sx*0.7,0.5);
        fin.scale.z=0.35; // side fins
      }
      const tail=coneU(0.05,0.18,violet,0,-0.12,0.18,0,0.6); tail.scale.x=0.35;
      sight(0.2,-0.3,0.03);
      grip(0,-0.14,0.06,0.3); foreGlove(0,-0.08,-0.44);
      B(0.09,0.05,0.16,dark,0,0.03,0.3,-0.5); // upturned board tail
      return{m:[0,0.02,-0.71],len:0.65};
    },
    /** A TV remote: button grid, screen, rocker, antenna, IR emitter. */
    'channel-zapper':()=>{
      B(0.13,0.05,0.54,dark,0,0,-0.14,-0.06);
      B(0.09,0.012,0.11,cyan,0,0.032,0.08,-0.06); // screen
      cylY(0.024,0.016,glowM,-0.04,0.035,-0.04); // power button
      cylY(0.016,0.016,brass,0.04,0.035,-0.04);
      for(let r=0;r<4;r++)for(let c=0;c<3;c++) // button grid
        cylY(0.015,0.014,(r+c)%3===0?glowM:(r+c)%3===1?cyan:violet,
          -0.04+c*0.04,0.033,-0.12-r*0.055);
      B(0.035,0.02,0.12,violet,0.045,0.035,-0.36); // channel rocker
      B(0.035,0.02,0.12,brass,-0.045,0.035,-0.36); // volume rocker
      tube(0.035,0.1,dark,0,0.015,-0.45,0.046); // IR emitter housing
      ring(0.046,0.01,glowM,0,0.015,-0.5);
      S(0.02,glowM,0,0.015,-0.5,1,1,0.6); // IR lens
      cap(0.006,0.3,steel,0.05,0.14,0.16,0.7,-0.35); // antenna
      S(0.016,glowM,0.1,0.27,0.24);
      const dish=add(new THREE.ConeGeometry(0.055,0.04,18,1,true),brass,
        -0.07,0.07,0.1,-0.9,0.5); dish.name='dish';
      for(const sx of[-1,1])B(0.012,0.025,0.09,cyan,sx*0.068,0,-0.2); // side keys
      cap(0.007,0.1,dark,0,0.08,-0.34); // stem to the open ring sight
      const q=ring(0.032,0.007,cyan,0,0.16,-0.34); q.name='open-sight';
      glove(0.01,-0.07,0.08,1,0.8,1.3); // thumb-ready grip under the slab
      glove(-0.01,-0.07,-0.3,1.05,0.8,1.25);
      return{m:[0,0.015,-0.54],len:0.5};
    },
    /** Hand fan of mirror shards around an OPEN ring — centre stays clear. */
    'mirror-shard-fan':()=>{
      cap(0.03,0.17,dark,0,-0.16,-0.08,0.25); // fan pivot handle
      octa(0.035,glowM,0,-0.26,-0.04,1,1.4,1); // tassel gem
      for(let i=0;i<3;i++)S(0.013,cyan,0,-0.3-i*0.035,-0.03+i*0.008);
      const ringQ=ring(0.085,0.011,cyan,0,0.16,-0.3); ringQ.name='open-sight';
      ring(0.062,0.005,glowM,0,0.16,-0.3); // inner ring, still open centre
      for(let i=0;i<7;i++){const a=i/7*Math.PI*2+0.22;
        const shard=octa(0.045,i%2?mirrorM:glowM,
          Math.cos(a)*0.125,0.16+Math.sin(a)*0.125,-0.3,0.55,1.6,0.2,a+Math.PI/2);
        shard.name='mirror-shard';
      }
      for(let i=0;i<5;i++){const a=(i-2)*0.42; // fan ribs from the pivot
        cap(0.008,0.34,brass,Math.sin(a)*0.15,-0.02,-0.24,0,-a);
        const panel=octa(0.06,mirrorM,Math.sin(a)*0.27,0.1,-0.26,
          0.8,1.5,0.16,-a);
        panel.name='mirror-panel';
      }
      cap(0.009,0.2,brass,0,0.0,-0.27); // spine up to the ring
      glove(0.01,-0.17,-0.06,0.9,1.2,1.1,0.25);
      glove(-0.1,-0.13,-0.18,1,0.7,1.15); // supporting palm
      return{m:[0,0.1,-0.4],len:0.5};
    },
    /** Chunky stage mic cannon: X grille, triple ports, stand grip. */
    'x-mic-cannon':()=>{
      tube(0.075,0.42,dark,0,0.02,-0.16,0.07); // cannon body
      for(const z of[-0.3,-0.12,0.04])ring(0.08,0.013,brass,0,0.02,z);
      micHead(0,0.04,-0.47,0.11,dark);
      xMark(0,0.04,-0.575,0.17,glowM,0.038); // X across the grille
      for(const[ox,oy]of[[0,0.11],[-0.1,-0.06],[0.1,-0.06]]as const)
        tube(0.026,0.12,brass,ox,0.04+oy,-0.48,0.032); // triple ports
      for(const sx of[-1,1])xMark(sx*0.078,0.02,-0.16,0.12,cyan,0.026,Math.PI/2);
      S(0.065,violet,0,0.02,0.1,1,1,1.2); // counterweight ball
      cap(0.009,0.24,dark,0.04,-0.1,0.14,Math.PI/2-0.6,0.35); // cable
      const q=ring(0.035,0.008,cyan,0,0.175,-0.2); q.name='open-sight';
      B(0.014,0.07,0.04,dark,0,0.13,-0.2);
      cap(0.032,0.13,violet,0,-0.13,-0.05,0.15); // stand grip
      glove(0.01,-0.15,-0.04,0.9,1.2,1.1,0.15);
      foreGlove(0,-0.07,-0.34,1.1);
      cylY(0.07,0.025,brass,0,-0.22,0.02); // mic-stand base disc
      return{m:[0,0.04,-0.64],len:0.6};
    },
    /** Twin throwable axes, one in each glove — no receiver at all. */
    'throwable-axes':()=>{
      axe(0.1,-0.02,-0.28,-0.35,1); // raised right axe, ready to throw
      axe(-0.11,-0.07,-0.16,0.45,-1); // left axe crossed low
      glove(0.11,-0.04,-0.27,0.9,1.15,1.1,-0.2);
      glove(-0.12,-0.09,-0.15,0.9,1.15,1.1,0.2);
      for(const[ox,oy,oz]of[[0.02,0.14,-0.34],[-0.2,0.06,-0.22],[0.22,-0.1,-0.2]]as const)
        star(ox,oy,oz,0.024,cyan); // motion sparkles
      return{m:[0.16,0.12,-0.34],len:0.5};
    },
    /** LIMITED Chrono Loom: hourglass frame, thread spool, stitch needle. */
    'chrono-loom':()=>{
      B(0.09,0.16,0.4,dark,0,0,-0.08);
      for(const sx of[-1,1]){ // hourglass side frames
        cap(0.011,0.34,brass,sx*0.055,0.02,-0.2,Math.PI/2-0.5,sx*0.2);
        cap(0.011,0.34,brass,sx*0.055,0.02,-0.2,Math.PI/2+0.5,sx*0.2);
        ring(0.05,0.009,cyan,sx*0.058,0.02,-0.2).rotation.y=Math.PI/2;
      }
      octa(0.055,glowM,0,0.09,-0.2,0.7,1.3,0.7); // upper bulb
      octa(0.04,cyan,0,-0.05,-0.2,0.7,1.2,0.7); // lower bulb
      cylY(0.055,0.09,brass,0,-0.14,-0.08,Math.PI/2); // thread spool
      for(let i=0;i<3;i++)ring(0.057,0.006,glowM,0,-0.14,-0.11+i*0.03);
      tube(0.013,0.42,steel,0,0.045,-0.52);
      coneF(0.02,0.14,glowM,0,0.045,-0.78); // stitch needle
      ring(0.042,0.008,cyan,0,0.045,-0.66);
      scope(0.185,-0.06,0.2,0.03);
      grip(); foreGlove(0,-0.08,-0.34);
      stockRails(0,0.14,0.18);
      return{m:[0,0.045,-0.86],len:0.72};
    },
    /** LIMITED Void Aquarium: glass tank, jellyfish, tentacle hoses. */
    'void-aquarium':()=>{
      const tank=S(0.14,mirrorM,0,0.03,-0.18,0.85,1,1.5); tank.name='tank';
      S(0.075,glowM,0,0.08,-0.2,1,0.75,1); // jelly bell
      for(let i=0;i<5;i++){const a=i/5*Math.PI*2; // tentacles in tank
        cap(0.008,0.14,cyan,Math.cos(a)*0.04,-0.02,-0.2+Math.sin(a)*0.04,
          0.3,Math.cos(a)*0.4);}
      for(const z of[-0.36,0])ring(0.125,0.014,brass,0,0.03,z);
      tube(0.045,0.3,dark,0,0.03,-0.52,0.065,true); // launch bell
      ring(0.068,0.011,glowM,0,0.03,-0.68);
      for(const sx of[-1,1]) // side hoses
        cap(0.014,0.34,violet,sx*0.11,-0.06,-0.16,Math.PI/2-0.25,sx*0.3);
      B(0.07,0.05,0.2,brass,0,-0.13,-0.16); // tank cradle
      sight(0.2,-0.3,0.03);
      grip(0,-0.15,0.08); foreGlove(0,-0.12,-0.36,1.15);
      B(0.08,0.14,0.2,violet,0,-0.02,0.22);
      return{m:[0,0.03,-0.72],len:0.66};
    },
    /** LIMITED Crown of Teeth: crowned jaw blade, teeth, bell pommel. */
    'crown-of-teeth':()=>{
      for(let i=0;i<4;i++){ // heavy jaw blade segments
        const seg=coneF(0.075-i*0.011,0.34,i%2?steel:dark,
          0,0.03+i*0.018,-0.32-i*0.2);
        seg.scale.x=0.34; seg.rotation.x=-Math.PI/2+i*0.05;
      }
      for(let i=0;i<6;i++) // teeth under the edge
        coneU(0.02,0.085,pale,0,-0.045+i*0.014,-0.34-i*0.13,0,Math.PI-0.25);
      for(let i=0;i<5;i++){const a=(i/4-0.5)*1.5; // crown spikes at guard
        coneU(0.022,0.13,brass,Math.sin(a)*0.09,0.1,-0.1,Math.sin(a)*0.5);}
      ring(0.085,0.018,brass,0,0.03,-0.1); // crown band
      octa(0.035,glowM,0,0.03,-0.1,1,1,0.6); // crown jewel
      cap(0.03,0.15,dark,0,0,0.05,Math.PI/2);
      for(let i=0;i<3;i++)ring(0.035,0.007,cyan,0,0,i*0.05);
      S(0.045,brass,0,0,0.18,1,1.15,1); // bell pommel
      glove(0.01,-0.01,0.06,0.95,1.15,1.35);
      glove(-0.11,-0.13,-0.04,1,0.7,1.15);
      return{m:[0,0.09,-1.12],len:0.95};
    },
    };
    /** Future weapons without a builder yet: plain carbine, never a crash. */
    const fallback=():Built=>{
      cap(0.07,0.34,dark,0,0,-0.1,Math.PI/2);
      tube(0.02,0.34,brass,0,0.045,-0.52);
      ring(0.045,0.012,cyan,0,0.045,-0.68);
      sight(0.16,-0.02,0.03);
      magCurve(0,-0.13,-0.14,2);
      grip(); foreGlove(0,-0.05,-0.38);
      stockRails(0,0.14,0.18);
      return{m:[0,0.045,-0.7],len:0.62};
    };
    this.packSeq++; this.packMixer?.stopAllAction(); this.packMixer=null;
    this.packActions.clear(); this.packFlashNode=null;
    this.flashColor=undefined; this.wasReloading=false;
    this.packSkin=packSkinForLook(look?.id);
    // Pack GLB for stock + looks mapped to a pack skin; unmapped
    // looks keep the procedural palette build below.
    const packSpec=(!look||this.packSkin!=='default'
        ||WEAPON_PACK_SPECS[w.id]?.defaultOnly)
      ?WEAPON_PACK_SPECS[w.id]:undefined;
    if(packSpec)audio.setWeaponSkin(w.id,this.packSkin);
    const built=(builders[w.id]??fallback)();
    if(look)this.applyLookPattern(look,add,glowM,brass,built.len);
    this.muzzle.position.set(...built.m);
    this.inner.add(this.muzzle);
    this.flash.position.copy(this.muzzle.position);
    this.inner.add(this.flash);
    this.flashLight.position.copy(this.muzzle.position);
    this.inner.add(this.flashLight);
    this.recoil=0; this.recoilVel=0;
    if(packSpec)this.loadPackView(w.id,packSpec,this.packSkin);
  }
  /** Async authored view-GLB swap (procedural stays until it lands;
   *  any failure keeps procedural). Clips: equip/fire/reload/idle. */
  private loadPackView(weaponId:string,
      spec:(typeof WEAPON_PACK_SPECS)[string],
      skin:WeaponPackSkin='default'){
    const seq=++this.packSeq;
    void assets.loadWeaponView(weaponId).then(loaded=>{
      if(seq!==this.packSeq||loaded.source!=='glb')return;
      const glb=loaded.group;
      glb.name=`weapon-pack:${weaponId}`;
      applyWeaponPackSkin(glb,weaponId,skin);
      // Gloves on the pack grips (view GLB ships no hands).
      const gloveM=new THREE.MeshStandardMaterial({color:'#4a2a7a',
        roughness:0.8,emissive:'#2a1050',emissiveIntensity:0.55});
      const sleeveM=new THREE.MeshStandardMaterial({color:'#1c1030',
        roughness:0.9});
      for(const pos of[[0,0,0],spec.gripL] as const){
        const hand=new THREE.Mesh(new THREE.SphereGeometry(0.06,18,14),
          gloveM);
        hand.name='glove'; hand.position.set(pos[0],pos[1]-0.01,pos[2]);
        hand.scale.set(0.95,1.15,1.2); glb.add(hand);
        for(let i=0;i<4;i++){
          const fg=new THREE.Mesh(
            new THREE.CapsuleGeometry(0.013,0.045,4,10),gloveM);
          fg.name='glove-finger';
          fg.position.set(pos[0]-0.03+i*0.02,pos[1]+0.025,pos[2]-0.045);
          fg.rotation.x=1.15; glb.add(fg);
        }
        const side=pos[0]>=0?1:-1;
        const arm=new THREE.Mesh(
          new THREE.CapsuleGeometry(0.052,0.34,5,14),sleeveM);
        arm.name='forearm';
        arm.position.set(pos[0]+side*0.045,pos[1]-0.095,pos[2]+0.24);
        arm.rotation.set(1.25,0,side*0.32); glb.add(arm);
      }
      disposeGroup(this.inner); this.inner.clear();
      this.inner.add(glb);
      this.muzzle.position.set(...spec.muzzle);
      this.inner.add(this.muzzle);
      this.flash.position.copy(this.muzzle.position);
      this.inner.add(this.flash);
      this.flashLight.position.copy(this.muzzle.position);
      this.flashLight.color.set(spec.flashColor);
      this.inner.add(this.flashLight);
      this.flashColor=spec.flashColor;
      glb.traverse(o=>{if(o.name==='vfx_muzzle_flash'){
        this.packFlashNode=o; this.packFlashBase=o.scale.x||1;}});
      const clips=loaded.animations??[];
      if(clips.length){
        this.packMixer=new THREE.AnimationMixer(glb);
        for(const clip of clips){
          const a=this.packMixer.clipAction(clip);
          a.clampWhenFinished=true; this.packActions.set(clip.name,a);
        }
        this.playPackClip('equip');
        this.playPackClip('idle',true);
      }
    }).catch(()=>{/* procedural viewmodel stays */});
  }
  private playPackClip(name:string,loop=false,rate=1){
    const a=this.packActions.get(name); if(!a)return;
    a.reset().setEffectiveWeight(1); a.timeScale=rate;
    a.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,Infinity);
    a.clampWhenFinished=!loop; a.play();
  }
  private applyLookPattern(look:WeaponLook,
      add:(g:THREE.BufferGeometry,m:THREE.Material,x?:number,y?:number,z?:number,rx?:number,rz?:number)=>THREE.Mesh,
      glowM:THREE.Material,trimM:THREE.Material,len:number){
    switch(look.pattern){
      case 'x-engraving': // Neon X: glowing ✕ on both receiver sides
        for(const sx of[-1,1])for(const r of[Math.PI/4,-Math.PI/4]){
          const bar=add(new THREE.BoxGeometry(0.006,0.16,0.03),glowM,sx*0.052,0,-len*0.3);
          bar.rotation.x=r;
        }break;
      case 'dream-inlay':case 'spade-inlay': // gem/card inlay row
        for(let i=0;i<3;i++){
          const gem=add(new THREE.OctahedronGeometry(0.028),glowM,0.042,0.01,-len*(0.18+i*0.16));
          gem.scale.z=0.4;
        }break;
      case 'code-etch': // etched code ticks along the shroud
        for(let i=0;i<7;i++)
          add(new THREE.BoxGeometry(0.006,0.035,0.012),glowM,0.052,0.055,-len*(0.14+i*0.07));
        break;
      case 'encore-keys': // glowing key row over the keytar keys
        for(let i=0;i<7;i++)
          add(new THREE.BoxGeometry(0.08,0.012,0.04),i%2?glowM:trimM,0,0.092,-0.02-i*0.052);
        break;
      case 'wave': // wake fins sweeping back
        for(const sx of[-1,1]){
          const fin=add(new THREE.ConeGeometry(0.035,0.3,4),glowM,sx*0.07,-0.02,0.08,-Math.PI/2.4,sx*0.4);
          fin.scale.x=0.35;
        }break;
      case 'spores': // burrow bloom caps on the twin bore
        for(let i=0;i<4;i++){
          add(new THREE.CylinderGeometry(0.012,0.016,0.05,6),trimM,0,0.1,-len*(0.3+i*0.15));
          add(new THREE.SphereGeometry(0.035,10,8,0,Math.PI*2,0,Math.PI/2),glowM,0,0.125,-len*(0.3+i*0.15));
        }break;
      case 'gears': // gearheart: brass gear rings along the lance
        for(let i=0;i<3;i++){
          const ring=add(new THREE.TorusGeometry(0.055,0.018,8,14),trimM,0,0.045,-len*(0.35+i*0.22));
          ring.name='look-gear';
        }break;
      case 'static': // glitch pixels crawling down the receiver side
        for(let i=0;i<6;i++)
          add(new THREE.BoxGeometry(0.012,0.035,0.035),glowM,
            0.06,0.05-(i%3)*0.05,-len*(0.15+i*0.13));
        break;
      case 'echo-rings': // wider echo rings around the burst barrel
        for(let i=0;i<3;i++)
          add(new THREE.TorusGeometry(0.095-i*0.012,0.008,8,28),glowM,
            0,0.045,-len*(0.55+i*0.16));
        break;
      case 'ember': // embers studding the bazooka tube shoulders
        for(let i=0;i<5;i++)
          add(new THREE.SphereGeometry(0.02,10,8),glowM,
            (i%2?1:-1)*0.062,0.088,-len*(0.22+i*0.16));
        break;
      case 'crimson': // crimson gems set along the nightmare blade
        for(let i=0;i<3;i++){
          const gem=add(new THREE.OctahedronGeometry(0.026),glowM,
            0.02,0.055+i*0.018,-len*(0.32+i*0.2));
          gem.scale.set(0.5,1,1.6);
        }break;
      case 'aurora': // aurora rings around the prism coils
        for(let i=0;i<3;i++)
          add(new THREE.TorusGeometry(0.112-i*0.014,0.009,8,28),glowM,
            0,0.045,-len*(0.58+i*0.22));
        break;
    }
  }
  kick(strength=1){
    if(this.melee){
      this.swingMs=0;this.recoilVel+=1.2*strength;
      // Pack sword: cycle the authored swing1/2/3 clips (fire clip is
      // the fallback when a swing clip is missing).
      if(this.packMixer){
        const name=`swing${(this.swingIndex++%3)+1}`;
        this.playPackClip(this.packActions.has(name)?name:'fire');
      }
      return;
    }
    this.recoilVel+=3.4*strength;
    this.flash.visible=true;
    this.flash.rotation.z=Math.random()*Math.PI;
    const s=0.8+Math.random()*0.55;
    this.flash.scale.set(s,s,1);
    this.flashLight.intensity=26*strength;
    const spec=WEAPON_PACK_SPECS[WEAPONS[this.weaponIndex]?.id??''];
    this.flashMs=spec&&this.flashColor?spec.flashMs:42;
    if(this.packMixer)this.playPackClip('fire',false,
      WEAPON_PACK_SPECS[WEAPONS[this.weaponIndex]?.id??'']
        ?.fireClipRate??1);
    if(this.packFlashNode)
      this.packFlashNode.scale.setScalar(this.packFlashBase*1000);
  }
  update(dt:number,st:ViewState){
    // recoil spring (critically-damped-ish)
    this.recoilVel+=(-this.recoil*90-this.recoilVel*13)*dt;
    this.recoil+=this.recoilVel*dt;
    if(this.flashMs>0){this.flashMs-=dt*1000;
      if(this.flashMs<=0){this.flash.visible=false;this.flashLight.intensity=0;
        this.packFlashNode?.scale.setScalar(this.packFlashBase)}}
    this.packMixer?.update(dt);
    const reloadingNow=st.reloading>=0;
    if(reloadingNow&&!this.wasReloading&&this.packMixer)
      this.playPackClip('reload');
    this.wasReloading=reloadingNow;
    // ADS blend
    this.adsBlend+=((st.ads?1:0)-this.adsBlend)*Math.min(1,dt*11);
    const ads=this.adsBlend;
    // bob (suppressed in ADS / air)
    const moving=st.grounded&&st.speed>0.6;
    if(moving)this.bobPhase+=dt*(4.5+st.speed*0.85);
    const bobAmp=(1-ads*0.88)*(moving?Math.min(1,st.speed/7):0);
    const bobX=Math.sin(this.bobPhase)*0.011*bobAmp;
    const bobY=-Math.abs(Math.cos(this.bobPhase))*0.013*bobAmp;
    // look sway, lagging the camera
    this.sway.x+=((-st.lookX*0.00016)-this.sway.x)*Math.min(1,dt*7);
    this.sway.y+=((st.lookY*0.00013)-this.sway.y)*Math.min(1,dt*7);
    const packSpec=this.flashColor
      ?WEAPON_PACK_SPECS[WEAPONS[this.weaponIndex]?.id??'']:undefined;
    const adsPos=packSpec
      ?new THREE.Vector3(0,-0.86*packSpec.sightY,-0.42):ADS_POS;
    const pos=HIP.clone().lerp(adsPos,this.melee?ads*0.4:ads);
    pos.x+=bobX+this.sway.x; pos.y+=bobY+this.sway.y;
    pos.z+=this.recoil*0.035;
    if(st.sliding)pos.y-=0.05;
    this.group.position.copy(pos);
    // reload dip: rotate down and back up over the reload
    const reloadDip=st.reloading>=0?Math.sin(st.reloading*Math.PI):0;
    // sword: angled guard at rest; kick() sweeps it across the view
    let swingYaw=0,swingRoll=0;
    if(this.swingMs>=0){
      this.swingMs+=dt*1000;
      const k=Math.min(1,this.swingMs/260);
      const ease=1-(1-k)**3;
      swingYaw=0.95-ease*1.7; swingRoll=-0.6+ease*1.1;
      this.group.position.x+=Math.sin(ease*Math.PI)*0.09;
      if(k>=1)this.swingMs=-1;
    }
    this.group.rotation.set(
      this.recoil*0.055+reloadDip*0.85+this.sway.y*1.6
        +(this.melee?0.12:0),
      -0.07+this.sway.x*1.8+(st.sprinting&&!st.ads?-0.5:0)
        +(this.melee?-0.28:0)+swingYaw,
      (st.sprinting&&!st.ads?0.34:0)+reloadDip*0.3
        +(this.melee?-0.42:0)+swingRoll);
  }
}
/** Back-compat factory (menu turntable etc.). */
export function viewmodel(weaponIndex:number,accent='#ff2d95'):THREE.Group{
  return new WeaponView(weaponIndex,accent).group;
}

/** Store/menu weapon preview: the actual viewmodel mesh for a look (or a
 *  stock weapon id), centred on a pedestal ring, barrel toward camera-left.
 *  Swap on hover/select with setWeaponPreview(preview, lookId); spin with
 *  updateWeaponPreview(preview, dt, t). Caller owns scene/camera/renderer. */
export function createWeaponPreview(lookOrWeaponId:string):THREE.Group{
  const root=new THREE.Group(); root.name=`weapon-preview:${lookOrWeaponId}`;
  const inner=new THREE.Group(); root.add(inner);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(0.62,0.72,0.08,36),
    new THREE.MeshStandardMaterial({color:'#1d0f3d',roughness:0.45,metalness:0.6}));
  disc.position.y=-0.34; root.add(disc);
  const look=weaponLookById(lookOrWeaponId);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.64,0.025,10,44),
    new THREE.MeshStandardMaterial({color:look?.accent??'#ff2d95',
      emissive:look?.accent??'#ff2d95',emissiveIntensity:1.6}));
  ring.rotation.x=Math.PI/2; ring.position.y=-0.29; root.add(ring);
  root.userData={preview:inner,ring,lookId:lookOrWeaponId};
  setWeaponPreview(root,lookOrWeaponId);
  return root;
}
export function setWeaponPreview(root:THREE.Group,lookOrWeaponId:string){
  const inner=root.userData.preview as THREE.Group;
  disposeGroup(inner);
  const look=weaponLookById(lookOrWeaponId);
  const weaponId=look?.weaponId??weaponById(lookOrWeaponId).id;
  const view=new WeaponView(weaponIndexById(weaponId),look?.accent??'#ff2d95',look?.id);
  view.group.position.set(0,0,0); view.group.rotation.y=Math.PI/2.6;
  view.group.scale.setScalar(1.55);
  inner.clear(); inner.add(view.group);
  root.userData.lookId=lookOrWeaponId; root.userData.weaponId=weaponId;
  const ring=root.userData.ring as THREE.Mesh|undefined;
  if(ring)(ring.material as THREE.MeshStandardMaterial).emissive.set(look?.accent??'#ff2d95');
}
export function updateWeaponPreview(root:THREE.Group,dt:number,t:number){
  const inner=root.userData.preview as THREE.Group|undefined;
  if(!inner)return;
  inner.rotation.y+=dt*0.7;
  inner.position.y=Math.sin(t*1.6)*0.03;
}
