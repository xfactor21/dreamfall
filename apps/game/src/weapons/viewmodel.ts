import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {WEAPONS,weaponById,weaponIndexById,weaponLookById,type WeaponLook} from '@dreamfall/content';

/** Phase 1 weapon viewmodel: procedural per-weapon silhouette (pulse rifle /
 *  scattergun / keytar blaster with keys / monolith lance with prongs),
 *  brass+violet steampunk-cyberpunk dressing, emissive power cell in the
 *  operator accent. Feel: walk bob, look sway, recoil spring, ADS centre
 *  lerp, sprint tilt, reload dip, muzzle flash (sprite + point light).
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

export class WeaponView{
  group=new THREE.Group();
  muzzle=new THREE.Object3D();
  private inner=new THREE.Group();
  private flash:THREE.Mesh;
  private flashLight=new THREE.PointLight('#ffb3d9',0,9,2);
  private recoil=0; private recoilVel=0;
  private bobPhase=0; private adsBlend=0; private flashMs=0;
  private sway=new THREE.Vector2();
  private lookId:string|undefined;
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
    const dark=new THREE.MeshStandardMaterial({color:pal.body,roughness:glass?0.16:0.42,
      metalness:glass?0.2:0.72,transparent:glass,opacity:glass?0.82:1,
      emissive:pal.body,emissiveIntensity:0.22});
    const violet=new THREE.MeshStandardMaterial({color:pal.body,roughness:0.5,metalness:0.6});
    violet.color.offsetHSL(0,0,0.09);
    const brass=new THREE.MeshStandardMaterial({color:pal.trim,roughness:0.3,metalness:0.92});
    const glowM=new THREE.MeshStandardMaterial({color:pal.glow,
      emissive:pal.glow,emissiveIntensity:1.7,roughness:0.35});
    const cyan=new THREE.MeshStandardMaterial({color:pal.trim,
      emissive:pal.trim,emissiveIntensity:0.9});
    const add=(geo:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0,rx=0,rz=0)=>{
      const mesh=new THREE.Mesh(geo,m);
      mesh.position.set(x,y,z); mesh.rotation.x=rx; mesh.rotation.z=rz;
      this.inner.add(mesh); return mesh;
    };
    const len=w.id==='monolith-lance'?0.95:w.id==='scattergun'?0.52:0.62;
    // Beta 6 sculpt: capsule receiver/shroud, rounded furniture, glove
    // hands — no raw boxes in the player's face.
    const receiver=add(new THREE.CapsuleGeometry(0.075,len*0.55,6,18),dark,
      0,0,-len*0.18,Math.PI/2);
    receiver.scale.set(0.72,1,1.05);
    const shroud=add(new THREE.CapsuleGeometry(0.055,len*0.36,6,16),violet,
      0,0.055,-len*0.34,Math.PI/2);
    shroud.scale.set(0.95,1,0.9);
    add(new THREE.CylinderGeometry(0.021,0.021,len*0.42,16),brass,0,0.045,-len*0.72,Math.PI/2);
    add(new THREE.CylinderGeometry(0.034,0.038,0.09,16),dark,0,0.045,-len*0.9,Math.PI/2);
    // glowing power cell + side strips
    add(new RoundedBoxGeometry(0.096,0.045,0.24,2,0.02),glowM,0,0.115,-len*0.3);
    add(new THREE.CapsuleGeometry(0.011,len*0.4,4,10),cyan,0.052,-0.01,-len*0.3,Math.PI/2);
    add(new THREE.CapsuleGeometry(0.011,len*0.4,4,10),cyan,-0.052,-0.01,-len*0.3,Math.PI/2);
    // grip, mag, stock, sight — all rounded, glove hands wrapped on
    add(new THREE.CapsuleGeometry(0.04,0.12,5,14),dark,0,-0.13,0.1,0.32);
    add(new RoundedBoxGeometry(0.055,0.2,0.09,2,0.025),violet,0,-0.15,-len*0.28,0.18);
    const stock=add(new THREE.CapsuleGeometry(0.06,0.14,5,14),dark,0,-0.02,0.24,Math.PI/2);
    stock.scale.set(0.75,1,1);
    add(new THREE.CapsuleGeometry(0.012,0.05,4,10),brass,0,0.14,-len*0.78);
    add(new RoundedBoxGeometry(0.055,0.055,0.1,2,0.02),dark,0,0.135,0.02);
    add(new THREE.TorusGeometry(0.032,0.008,8,22),cyan,0,0.16,0.02);
    const gloveM=new THREE.MeshStandardMaterial({color:'#241640',roughness:0.85,metalness:0.05});
    const gloveR=add(new THREE.SphereGeometry(0.055,16,12),gloveM,0.01,-0.14,0.11,0.32);
    gloveR.scale.set(0.9,1.25,1.1);
    const gloveL=add(new THREE.SphereGeometry(0.052,16,12),gloveM,-0.01,-0.045,-len*0.52);
    gloveL.scale.set(1.05,0.85,1.3);
    // beta8: barrel rings, rounded cheek rest, finger grooves
    for(let i=0;i<3;i++)add(new THREE.TorusGeometry(0.042,0.009,8,20),brass,0,0.045,-len*(0.55+i*0.14));
    const cheek=add(new THREE.SphereGeometry(0.07,16,12),violet,0,0.045,0.2);cheek.scale.set(.8,.7,1.6);
    for(let i=0;i<3;i++)add(new THREE.TorusGeometry(0.045,0.007,6,16),cyan,0,-0.1-i*0.045,0.09+i*0.015,0.32);
    // brass gear charm on the receiver — steampunk signature
    const charm=add(new THREE.TorusGeometry(0.045,0.016,8,18),brass,0.052,0.02,-0.05);
    charm.rotation.y=Math.PI/2;
    if(w.id==='scattergun'){
      add(new THREE.CylinderGeometry(0.045,0.045,0.34,18),dark,0,-0.015,-len*0.62,Math.PI/2);
      const pump=add(new THREE.CapsuleGeometry(0.07,0.2,5,16),brass,0,0.01,-len*0.42,Math.PI/2);
      pump.scale.set(0.95,1,0.95);
    }
    if(w.keytar){ // piano keys along the top — it IS a keytar
      for(let i=0;i<7;i++)
        add(new RoundedBoxGeometry(0.075,0.018,0.045,2,0.008),
          i%2?dark:new THREE.MeshStandardMaterial({color:'#f5f0ff',roughness:0.35}),
          0,0.108,-0.02-i*0.052);
      add(new RoundedBoxGeometry(0.03,0.3,0.05,2,0.014),violet,0.02,-0.16,0.3,0,0.5); // neck
    }
    if(w.id==='monolith-lance'){ // twin prongs + floating shard
      for(const sx of[-1,1])
        add(new THREE.ConeGeometry(0.02,0.3,8),brass,sx*0.05,0.045,-len*1.02,-Math.PI/2);
      const shard=add(new THREE.OctahedronGeometry(0.05),glowM,0,0.16,-len*0.62);
      shard.scale.y=1.9;
    }
    if(look)this.applyLookPattern(look,add,glowM,brass,len);
    this.muzzle.position.set(0,0.045,-len*0.98);
    this.inner.add(this.muzzle);
    this.flash.position.copy(this.muzzle.position);
    this.inner.add(this.flash);
    this.flashLight.position.copy(this.muzzle.position);
    this.inner.add(this.flashLight);
    this.recoil=0; this.recoilVel=0;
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
          const gem=add(new THREE.OctahedronGeometry(0.028),glowM,0.052,0.01,-len*(0.18+i*0.16));
          gem.scale.z=0.4;
        }break;
      case 'code-etch': // etched code ticks along the shroud
        for(let i=0;i<7;i++)
          add(new THREE.BoxGeometry(0.006,0.035,0.012),glowM,0.052,0.055,-len*(0.14+i*0.07));
        break;
      case 'encore-keys': // extra glowing key row + star
        for(let i=0;i<7;i++)
          add(new THREE.BoxGeometry(0.08,0.012,0.04),i%2?glowM:trimM,0,0.122,-0.02-i*0.052);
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
    }
  }
  kick(strength=1){
    this.recoilVel+=3.4*strength;
    this.flash.visible=true;
    this.flash.rotation.z=Math.random()*Math.PI;
    const s=0.8+Math.random()*0.55;
    this.flash.scale.set(s,s,1);
    this.flashLight.intensity=26*strength;
    this.flashMs=42;
  }
  update(dt:number,st:ViewState){
    // recoil spring (critically-damped-ish)
    this.recoilVel+=(-this.recoil*90-this.recoilVel*13)*dt;
    this.recoil+=this.recoilVel*dt;
    if(this.flashMs>0){this.flashMs-=dt*1000;
      if(this.flashMs<=0){this.flash.visible=false;this.flashLight.intensity=0}}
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
    const pos=HIP.clone().lerp(ADS_POS,ads);
    pos.x+=bobX+this.sway.x; pos.y+=bobY+this.sway.y;
    pos.z+=this.recoil*0.035;
    if(st.sliding)pos.y-=0.05;
    this.group.position.copy(pos);
    // reload dip: rotate down and back up over the reload
    const reloadDip=st.reloading>=0?Math.sin(st.reloading*Math.PI):0;
    this.group.rotation.set(
      this.recoil*0.055+reloadDip*0.85+this.sway.y*1.6,
      -0.07+this.sway.x*1.8+(st.sprinting&&!st.ads?-0.5:0),
      (st.sprinting&&!st.ads?0.34:0)+reloadDip*0.3);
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
