import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {WEAPONS,weaponById,weaponIndexById,weaponLookById,type WeaponLook} from '@dreamfall/content';

/** Weapon viewmodel: procedural per-weapon silhouette (pulse rifle /
 *  scattergun / keytar with keys / lance prongs / stubby SMG / scoped
 *  burst rifle / fat bazooka tube / nightmare blade / coil-ring beam),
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
  private melee=false; private swingMs=-1; // sword swing anim (kick-driven)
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
    const add=(geo:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0,rx=0,rz=0)=>{
      const mesh=new THREE.Mesh(geo,m);
      mesh.position.set(x,y,z); mesh.rotation.x=rx; mesh.rotation.z=rz;
      this.inner.add(mesh); return mesh;
    };
    const len=w.id==='monolith-lance'?0.95:w.id==='scattergun'?0.52
      :w.id==='glitch-smg'?0.42:w.id==='echo-burst-rifle'?0.7
      :w.id==='prism-beam'?0.58:0.62;
    this.melee=w.kind==='melee'; this.swingMs=-1;
    const gloveM=new THREE.MeshStandardMaterial({color:'#241640',
      roughness:0.85,metalness:0.05});
    const finish=(mx:number,my:number,mz:number)=>{
      this.muzzle.position.set(mx,my,mz);
      this.inner.add(this.muzzle);
      this.flash.position.copy(this.muzzle.position);
      this.inner.add(this.flash);
      this.flashLight.position.copy(this.muzzle.position);
      this.inner.add(this.flashLight);
      this.recoil=0; this.recoilVel=0;
    };
    if(w.kind==='melee'){ // nightmare sword: blade, guard, eye charm — no gun
      const steel=new THREE.MeshPhysicalMaterial({color:'#d8dcff',
        roughness:0.18,metalness:0.92,emissive:pal.glow,
        emissiveIntensity:0.35,clearcoat:0.7,clearcoatRoughness:0.18});
      const blade=add(new THREE.ConeGeometry(0.062,0.92,4),steel,
        0,0.02,-0.52,-Math.PI/2);
      blade.scale.set(0.32,1,1); blade.rotation.y=Math.PI/4;
      const fuller=add(new THREE.CapsuleGeometry(0.008,0.62,4,8),glowM,
        0,0.02,-0.46,Math.PI/2);
      fuller.scale.x=0.6;
      // swept guard: two horns curving toward the blade
      for(const sx of[-1,1]){
        const horn=add(new THREE.ConeGeometry(0.02,0.22,8),brass,
          sx*0.1,0.02,-0.1,-Math.PI/2.6,sx*0.5);
        horn.scale.x=0.6;
      }
      add(new THREE.TorusGeometry(0.045,0.014,8,20),brass,0,0.02,-0.06);
      const eye=add(new THREE.SphereGeometry(0.032,16,12),glowM,0,0.02,-0.06);
      eye.scale.set(1,1,0.55);
      add(new THREE.CapsuleGeometry(0.026,0.13,5,12),dark,0,0.0,0.05,Math.PI/2);
      for(let i=0;i<3;i++)
        add(new THREE.TorusGeometry(0.03,0.006,6,16),cyan,0,0,0.0+i*0.045);
      const pommel=add(new THREE.OctahedronGeometry(0.04),glowM,0,0,0.17);
      pommel.scale.z=1.6;
      const glove=add(new THREE.SphereGeometry(0.052,16,12),gloveM,
        0.01,-0.01,0.06);
      glove.scale.set(0.9,1.1,1.35);
      finish(0,0.02,-0.98); return;
    }
    if(w.kind==='projectile'){ // comet bazooka: fat tube, bell, warhead
      add(new THREE.CylinderGeometry(w.signatureFor?0.07:0.105,w.signatureFor?0.08:0.115,0.98,22),dark,
        0,0.07,-0.18,Math.PI/2);
      add(new THREE.CylinderGeometry(0.16,0.108,0.2,22,1,true),violet,
        0,0.07,-0.72,Math.PI/2); // flared bell muzzle
      add(new THREE.CylinderGeometry(0.115,0.07,0.18,22),dark,
        0,0.07,0.38,Math.PI/2); // rear vent cone
      const warhead=add(new THREE.ConeGeometry(0.075,0.3,18),brass,
        0,0.07,-0.78,-Math.PI/2); // comet peeking out of the bell
      warhead.scale.set(1,1,1);
      add(new THREE.SphereGeometry(0.035,14,10),glowM,0,0.07,-0.94);
      for(const z of[-0.55,-0.2,0.15])
        add(new THREE.TorusGeometry(0.115,0.016,8,26),brass,0,0.07,z);
      add(new RoundedBoxGeometry(0.09,0.05,0.3,2,0.02),glowM,0,0.19,-0.1);
      add(new THREE.CapsuleGeometry(0.012,0.4,4,10),cyan,
        0.108,0.02,-0.18,Math.PI/2);
      add(new THREE.CapsuleGeometry(0.012,0.4,4,10),cyan,
        -0.108,0.02,-0.18,Math.PI/2);
      // top sight + twin grips, both gloves on
      add(new RoundedBoxGeometry(0.05,0.07,0.12,2,0.018),dark,0,0.22,-0.42);
      add(new THREE.TorusGeometry(0.03,0.008,8,20),cyan,0,0.24,-0.42);
      add(new THREE.CapsuleGeometry(0.036,0.11,5,12),dark,0,-0.1,0.16,0.3);
      add(new THREE.CapsuleGeometry(0.034,0.1,5,12),dark,0,-0.09,-0.34,0.15);
      const gR=add(new THREE.SphereGeometry(0.054,16,12),gloveM,0.01,-0.11,0.17,0.3);
      gR.scale.set(0.9,1.2,1.1);
      const gL=add(new THREE.SphereGeometry(0.052,16,12),gloveM,-0.01,-0.1,-0.35);
      gL.scale.set(1.05,0.9,1.25);
      const charm=add(new THREE.TorusGeometry(0.045,0.016,8,18),brass,
        0.112,0.12,0.05);
      charm.rotation.y=Math.PI/2;
      if(look)this.applyLookPattern(look,add,glowM,brass,0.9);
      finish(0,0.07,-0.95); return;
    }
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
    if(w.id==='glitch-smg'){ // suppressor, long curved mag, stubby stock
      add(new THREE.CylinderGeometry(0.052,0.052,0.2,18),dark,
        0,0.045,-len*1.02,Math.PI/2);
      for(let i=0;i<3;i++)
        add(new THREE.TorusGeometry(0.054,0.008,8,20),cyan,
          0,0.045,-len*(0.92+i*0.11));
      const mag2=add(new RoundedBoxGeometry(0.05,0.26,0.08,2,0.022),dark,
        0,-0.24,-len*0.3,0.42);
      mag2.rotation.x=0.42;
      add(new THREE.CapsuleGeometry(0.034,0.09,5,12),violet,
        0,-0.1,-len*0.72,0.2); // foregrip
    }
    if(w.id==='echo-burst-rifle'){ // scope + triple muzzle + angular fins
      add(new THREE.CylinderGeometry(0.04,0.04,0.2,16),dark,
        0,0.17,-len*0.32,Math.PI/2);
      const lens=add(new THREE.CylinderGeometry(0.033,0.033,0.012,16),glowM,
        0,0.17,-len*0.32-0.1,Math.PI/2);
      lens.scale.set(1,1,1);
      for(const[ox,oy]of[[0,0.075],[-0.04,0.02],[0.04,0.02]]as const)
        add(new THREE.CylinderGeometry(0.016,0.02,0.1,10),brass,
          ox,oy,-len*0.98,Math.PI/2);
      for(const sx of[-1,1]){
        const fin=add(new THREE.ConeGeometry(0.045,0.3,4),violet,
          sx*0.075,0.0,-len*0.1,-Math.PI/2.3,sx*0.45);
        fin.scale.x=0.3;
      }
    }
    if(w.id==='prism-beam'){ // coil rings + floating prism at the muzzle
      for(let i=0;i<3;i++)
        add(new THREE.TorusGeometry(0.085-i*0.012,0.014,8,26),
          i===1?glowM:brass,0,0.045,-len*(0.55+i*0.18));
      for(const sx of[-1,1])
        add(new THREE.CapsuleGeometry(0.01,len*0.5,4,8),cyan,
          sx*0.07,0.045,-len*0.62,Math.PI/2);
      const prism=add(new THREE.OctahedronGeometry(0.055),glowM,
        0,0.045,-len*1.04);
      prism.scale.set(0.7,1.5,0.7);
    }
    if(w.signatureFor){ // signature emblem floating over receiver
      if(w.id==='x-shuriken-launcher'||w.id==='x-mic-cannon'){
        for(const r of[Math.PI/4,-Math.PI/4]){
          const bar=add(new THREE.BoxGeometry(0.035,0.2,0.035),glowM,0,0.24,-len*0.35);
          bar.rotation.z=r;}
      }else if(w.id==='mirror-shard-fan'){
        const mir=add(new THREE.CylinderGeometry(0.09,0.09,0.02,24),glowM,0,0.24,-len*0.35,Math.PI/2);
        mir.scale.set(1,1,1.25);
        add(new THREE.TorusGeometry(0.095,0.014,8,26),brass,0,0.24,-len*0.35);
      }else if(w.id==='heart-lance'){
        const h=add(new THREE.OctahedronGeometry(0.08),glowM,0,0.24,-len*0.35);
        h.scale.set(1,1.35,0.55);
      }else{
        const gem=add(new THREE.OctahedronGeometry(0.06),glowM,0,0.23,-len*0.35);
        gem.scale.y=1.6;
        add(new THREE.TorusGeometry(0.085,0.012,8,24),brass,0,0.23,-len*0.35);
      }
    }
    if(look)this.applyLookPattern(look,add,glowM,brass,len);
    finish(0,0.045,-len*0.98);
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
    if(this.melee){this.swingMs=0;this.recoilVel+=1.2*strength;return}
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
    const pos=HIP.clone().lerp(ADS_POS,this.melee?ads*0.4:ads);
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
