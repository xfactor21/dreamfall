import * as THREE from 'three';
import {operatorById,skinModelRef,
  signatureWeaponIdForAvatar} from '@dreamfall/content';
import {assets} from '../assets/loader';
import {operatorMesh,animateOperator,operatorFire,operatorHit,
  setGogglesDown,disposeObject} from './operatorMesh';

/** Playable third-person player avatar (Dec 16): xFactor stock is the
 *  default operator — its authored GLB (assets/authored/xfactor-stock.glb,
 *  served as models/operators/xfactor-stock.glb) is loaded async and
 *  swapped over the procedural operatorMesh fallback, so the menu hero
 *  and the in-game body (visible during cinematics) are the stock model
 *  whenever the file is present, and a designed procedural xFactor when
 *  it is not. Other operators keep their procedural rig.
 *
 *  Authored stock clips: aim / death / gun_idle / hit / jump / run /
 *  shoot / walk. mapStockClips also fuzzy-matches renamed re-exports.
 *  Origin at feet, faces +Z (Game sets rotation.y = player.yaw + PI). */
export type StockClipRole='idle'|'walk'|'run'|'jump'|'hit'|'death'|'gun'|'aim';
const STOCK_CLIP_PREFS:Record<StockClipRole,string[]> = {
  // 0.22 kits: Chris 14 clips (Idle/Run/Jump_Start/Weapon_Aim/...),
  // xFactor v0.02 only Death_* + Unsorted_* (honest fallback until
  // idle/run/jump/weapon clips are authored — never idle on Death).
  idle:['Idle','IDLE','idle','Weapon_Idle','gun_idle','cage_idle_somber','Unsorted_Gesture'],
  walk:['walk','Walk','skip','walk_somber','Unsorted_Move','Run'], // Mila skips
  run:['Run','RUN','run','Unsorted_Move','walk'],
  jump:['Jump_Start','Jump','JUMP','jump','Unsorted_Step'],
  hit:['Hurt','HURT','hit_reaction_giggle_tickles','hit','Hit','hurt','Unsorted_Gesture'],
  death:['DEATH','Death','death','Death_Fall','Death_Kneel','die','Hurt','HURT','hurt'],
  gun:['WEAPON_FIRE','Weapon_Fire','finger_gun_heart_x','ShardFan_Ranged','SPRAY_BLASTER_ATTACK','shard_fan','key_turn','mirror_step','shoot','gun_fire','fire','attack','Attack','Unsorted_Gesture'],
  aim:['WEAPON_AIM','Weapon_Aim','Idle','IDLE','aim','gun_idle','idle','Unsorted_Gesture'],
};
const STOCK_CLIP_PATTERNS:Record<StockClipRole,RegExp> = {
  idle:/gun_idle|idle/i, walk:/walk/i, run:/run|sprint/i,
  jump:/jump|leap/i, hit:/hit|hurt|flinch/i, death:/death|die|collapse/i,
  gun:/shoot|fire|gun|attack/i, aim:/aim|gun_idle/i,
};
/** Map a GLB's clip names to avatar roles (pure; unit-tested). */
export function mapStockClips(clipNames:string[]):
    Record<StockClipRole,string|null>{
  const out={} as Record<StockClipRole,string|null>;
  for(const role of Object.keys(STOCK_CLIP_PREFS) as StockClipRole[]){
    out[role]=STOCK_CLIP_PREFS[role].find(n=>clipNames.includes(n))
      ??clipNames.find(n=>STOCK_CLIP_PATTERNS[role].test(n))??null;
  }
  if(!out.idle&&clipNames.length)out.idle=clipNames[0]!;
  if(!out.run)out.run=out.walk??out.idle;
  if(!out.walk)out.walk=out.run;
  if(!out.aim)out.aim=out.idle;
  return out;
}


/** Operators with an authored Blender GLB body (others: procedural rig). */
// 0.20: EVERY playable character has a distinct authored Blender body
// (tools/blender-redesign-020.py) with Idle/Walk/Run/Jump/Hit/Death/
// Attack clips; the procedural operatorMesh is only the load fallback
// (and BR bot body). Supplied models scaled UP to match: xFactor and
// the Shadow Spade knight are full adult height, Rockfall/Gearbound
// tower, Mischief/Burrow stay petite by design.
export const AUTHORED_OPERATORS=new Set(['gremlin','clock','void',
  'xfactor-stock','wanderer','mono','keytar','rookie','host','singer',
  'surfer','burrow','nightmare','alice-b','royal','chris','mila']);
/** Authored body height per operator/skin model (metres). */
export const AUTHORED_HEIGHT_M:Record<string,number>={
  gremlin:1.79, // kit bbox incl. twin-tails; body ~1.52
  clock:2.04,void:1.84,'xfactor-stock':1.80,wanderer:1.88,
  mono:2.20,keytar:1.80,rookie:1.76,host:1.86,singer:1.82,surfer:1.84,
  burrow:1.58,nightmare:1.98,'alice-b':1.68,royal:2.70,chris:1.70,mila:1.15}; // Mila 1.15m kid (v4 kit)
export const authoredHeightM=(operatorId:string,skinId?:string)=>
  skinId==='alice-mirror-skin'?1.68
  :skinId==='xfactor-alt-v03'?1.80 // v.03 kit-native, same as base xFactor
  :AUTHORED_HEIGHT_M[operatorId]??1.85;
/** Prepare an authored Alice GLB for play/cage: hide the baked birdcage
 *  prop (the engine owns THE cage — showing both made a tiny Alice in a
 *  double cage), scale her BODY (cage+shadow excluded) to heightM, feet
 *  at y=0, centred on XZ. Shadow self stays for Split Heart. */
export function prepareAuthoredGlb(glb:THREE.Group,heightM=1.62):THREE.Group{
  const hidden:THREE.Object3D[]=[];
  glb.traverse(o=>{
    if(/^cage(__|$)/.test(o.name)){o.visible=false;hidden.push(o);}
    else if(/^(shadow|eye_flare)(__|$)/.test(o.name)&&o.visible){
      o.visible=false;hidden.push(o);}
  });
  const box=new THREE.Box3().setFromObject(glb);
  const size=box.getSize(new THREE.Vector3());
  const scale=size.y>0.01?heightM/size.y:1;
  glb.scale.setScalar(scale);
  glb.position.set(-(box.min.x+box.max.x)/2*scale,-box.min.y*scale,
    -(box.min.z+box.max.z)/2*scale);
  for(const o of hidden)
    if(!/^cage(__|$)/.test(o.name))o.visible=true;
  glb.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true});
  return glb;
}
/** Back-compat name (Alice cage/shadow handling lives above). */
export const prepareAliceGlb=prepareAuthoredGlb;

/** 0.22 character kits ship their unique weapon WITH the character
 *  (Chris standard): attach the signature weapon GLB to the kit's
 *  WeaponSocket_R at zero transform (kit contract). Only kits that
 *  carry the socket get one; failure leaves the body unarmed rather
 *  than breaking the avatar. Returns a cancel fn. */
export function attachSignatureWeapon(glb:THREE.Group,
    operatorId:string):()=>void{
  let socket:THREE.Object3D|undefined;
  let bakedWeapon=false;
  glb.traverse(o=>{
    if(o.name==='WeaponSocket_R')socket=o;
    // Mischief kit v6 ships her Chaos Sparkler baked into the GLB
    // (weapon_root scale-animated by WEAPON_* clips) — attaching the
    // signature weapon GLB too would double-gun her.
    if(o.name==='chaos_sparkler')bakedWeapon=true;
  });
  if(!socket||bakedWeapon)return()=>{};
  let cancelled=false;
  const weaponId=signatureWeaponIdForAvatar(operatorId);
  void assets.loadWeapon(weaponId).then(loaded=>{
    if(cancelled||loaded.source!=='glb')return;
    const weapon=loaded.group;
    weapon.name=`signature-weapon:${weaponId}`;
    weapon.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true});
    socket!.add(weapon);
  }).catch(()=>{/* unarmed body stays */});
  return()=>{cancelled=true};
}

export interface PlayerAvatarState{
  speed:number; grounded:boolean; vy?:number;
  aiming?:boolean; dead?:boolean; crouch?:number;
}

export class PlayerAvatar{
  group=new THREE.Group();
  operatorId:string;
  skinId?:string;
  /** 'glb' once the authored stock model swapped in, else procedural. */
  source:'procedural'|'glb'='procedural';
  private inner:THREE.Group;
  private mixer:THREE.AnimationMixer|null=null;
  private actions=new Map<string,THREE.AnimationAction>();
  private roles:Record<StockClipRole,string|null>|null=null;
  private current='';
  private holdSec=0;      // one-shot (gun/hit/jump/death) latch
  private gait=0;
  private loadSeq=0;
  private gogglesT=0; private gogglesTarget=0;
  private disposed=false;
  // Mila v4 face plate (MilaFace mesh, face_swap material): expression
  // = texture swap from brand/mila-faces/<name>.jpg (11 plates).
  private faceMat:THREE.MeshStandardMaterial|null=null;
  private faceTexCache=new Map<string,THREE.Texture>();
  private expression='rest'; private expressionHoldSec=0;
  private blinkInSec=2.4; private blinkSec=0;
  // Mischief kit v6 face blendshapes (grin/laugh/focus/surprised/hurt
  // on the `face` mesh): grin on fire, hurt on hit, focus while aiming.
  private morphMesh:THREE.Mesh|null=null;
  private morphHoldSec=0;

  constructor(operatorId:string,skinId?:string){
    this.operatorId=operatorId;this.skinId=skinId;
    this.group.name='player-avatar';
    this.inner=operatorMesh(operatorById(operatorId),{skinId});
    this.group.add(this.inner);
    this.maybeLoadStock();
  }
  /** Gameplay start: human avatars pull goggles down (menu = up). */
  pullGoggles(down=true){this.gogglesTarget=down?1:0}
  setOperator(operatorId:string,skinId?:string){
    if(operatorId===this.operatorId&&skinId===this.skinId
      &&this.source==='glb')return;
    this.operatorId=operatorId;this.skinId=skinId;
    this.loadSeq++;
    this.mixer?.stopAllAction();this.mixer=null;
    this.actions.clear();this.roles=null;this.current='';this.holdSec=0;
    disposeObject(this.inner);
    this.group.remove(this.inner);
    this.inner=operatorMesh(operatorById(operatorId),{skinId});
    this.group.add(this.inner);
    this.source='procedural';
    this.maybeLoadStock();
  }
  /** Authored GLB swap: skin model wins (dark Alice / spades knight),
   *  else authored operators (Alice B). A failed fetch keeps the
   *  procedural palette rig. */
  private maybeLoadStock(){
    const ref=skinModelRef(this.skinId);
    if(!ref&&!AUTHORED_OPERATORS.has(this.operatorId))return;
    const seq=++this.loadSeq;
    const load=ref?assets.loadSkin(ref.id)
      :assets.loadOperator(this.operatorId);
    void load.then(loaded=>{
      if(this.disposed||seq!==this.loadSeq||loaded.source!=='glb')return;
      const glb=loaded.group;
      prepareAuthoredGlb(glb,authoredHeightM(this.operatorId,this.skinId));
      // Feet-origin convention; nudge small ground offsets to y=0.
      const box=new THREE.Box3().setFromObject(glb);
      if(Number.isFinite(box.min.y)&&Math.abs(box.min.y)<0.35)
        glb.position.y-=box.min.y;
      glb.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true});
      disposeObject(this.inner);
      this.group.remove(this.inner);
      this.inner=glb;
      this.group.add(glb);
      this.source='glb';
      this.faceMat=null;
      this.morphMesh=null;
      glb.traverse(o=>{
        if(o.name==='face'&&o instanceof THREE.Mesh
          &&o.morphTargetDictionary)this.morphMesh=o;
      });
      if(this.operatorId==='mila'){
        glb.traverse(o=>{
          if(o.name==='MilaFace'&&o instanceof THREE.Mesh)
            this.faceMat=o.material as THREE.MeshStandardMaterial;
        });
        if(this.faceMat)this.setExpression('rest');
      }
      attachSignatureWeapon(glb,this.operatorId);
      const clips=loaded.animations??[];
      if(clips.length){
        this.mixer=new THREE.AnimationMixer(glb);
        for(const clip of clips){
          const a=this.mixer.clipAction(clip);
          a.clampWhenFinished=true;
          this.actions.set(clip.name,a);
        }
        this.roles=mapStockClips(clips.map(c=>c.name));
        this.playRole('idle',true);
      }
    }).catch(()=>{/* procedural fallback stays */});
  }
  private playRole(role:StockClipRole,loop:boolean,holdSec?:number){
    const name=this.roles?.[role];
    if(!name)return;
    const next=this.actions.get(name);
    if(!next)return;
    if(this.current===name&&(loop||this.holdSec>0))return;
    const prev=this.actions.get(this.current);
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
    next.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,Infinity);
    next.clampWhenFinished=!loop;
    next.play();
    if(prev&&prev!==next)prev.crossFadeTo(next,0.16,false);
    this.current=name;
    this.holdSec=loop?0:(holdSec??next.getClip().duration);
  }
  /** Play a named authored clip one-shot (Alice kit: MirrorStep_Attack
   *  / ShardFan_Ranged / KeyTurn_Melee / SplitHeart_Power / Victory). */
  playClip(name:string,holdSec?:number){
    const a=this.actions.get(name);if(!a)return false;
    const prev=this.actions.get(this.current);
    a.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
    a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=true;a.play();
    if(prev&&prev!==a)prev.crossFadeTo(a,0.12,false);
    this.current=name;this.holdSec=holdSec??a.getClip().duration;
    return true;
  }
  /** Mila expression plate swap (rest/blink/wink/giggling/laugh/
   *  happy_grin/surprised/determined/smug_smirk/tongue_out/sleepy).
   *  No-op for other operators / before the GLB lands. */
  setExpression(name:string,holdSec=1.4){
    if(this.operatorId!=='mila')return;
    this.expression=name;
    if(name!=='rest'&&name!=='blink')this.expressionHoldSec=holdSec;
    if(!this.faceMat)return;
    const apply=(tex:THREE.Texture)=>{
      if(!this.faceMat)return;
      tex.colorSpace=THREE.SRGBColorSpace;
      tex.flipY=false; // glTF UV convention
      this.faceMat.map=tex;this.faceMat.needsUpdate=true;
    };
    const cached=this.faceTexCache.get(name);
    if(cached){apply(cached);return}
    const base=(import.meta as {env?:{BASE_URL?:string}}).env?.BASE_URL??'/';
    new THREE.TextureLoader().load(
      `${base}brand/mila-faces/${name}.jpg`,
      tex=>{this.faceTexCache.set(name,tex);
        if(this.expression===name)apply(tex)},
      undefined,()=>{/* plate missing: rest face stays */});
  }
  private setMorph(name:string,holdSec:number){
    const m=this.morphMesh;
    if(!m?.morphTargetDictionary||!m.morphTargetInfluences)return;
    for(const k of Object.keys(m.morphTargetDictionary))
      m.morphTargetInfluences[m.morphTargetDictionary[k]!]=k===name?1:0;
    this.morphHoldSec=holdSec;
  }
  /** Gun one-shot (shoot clip / procedural fire recoil). */
  fire(){
    this.setMorph('grin',0.5);
    if(this.mixer&&this.roles?.gun)this.playRole('gun',false,0.45);
    else operatorFire(this.inner);
  }
  /** Hit flinch one-shot. */
  hit(){
    this.setMorph('hurt',0.6);
    if(this.mixer&&this.roles?.hit)this.playRole('hit',false,0.6);
    else operatorHit(this.inner);
  }
  update(dt:number,t:number,st:PlayerAvatarState){
    this.gait+=Math.min(st.speed,9)*dt*1.9;
    if(this.gogglesT!==this.gogglesTarget){
      this.gogglesT+=Math.sign(this.gogglesTarget-this.gogglesT)*dt*2.2;
      this.gogglesT=Math.min(1,Math.max(0,this.gogglesT));
      setGogglesDown(this.inner,this.gogglesT);}
    if(this.operatorId==='mila'&&this.faceMat){
      if(this.expressionHoldSec>0){
        this.expressionHoldSec-=dt;
        if(this.expressionHoldSec<=0)this.setExpression('rest');
      }else if(this.blinkSec>0){
        this.blinkSec-=dt;
        if(this.blinkSec<=0)this.setExpression('rest');
      }else{
        this.blinkInSec-=dt;
        if(this.blinkInSec<=0){this.blinkInSec=2.6+Math.random()*2.4;
          this.blinkSec=0.13;this.setExpression('blink')}
      }
    }
    if(this.morphMesh){
      if(this.morphHoldSec>0)this.morphHoldSec-=dt;
      else if(st.aiming)this.setMorph('focus',0.1);
      else this.setMorph('',0);
    }
    if(this.mixer&&this.roles){
      this.holdSec=Math.max(0,this.holdSec-dt);
      if(st.dead){
        if(this.holdSec<=0)this.playRole('death',false,999);
      }else if(!st.grounded){
        if(this.holdSec<=0)this.playRole('jump',false,0.7);
      }else if(this.holdSec<=0){
        if(st.speed>3.4)this.playRole('run',true);
        else if(st.speed>0.4)this.playRole('walk',true);
        else this.playRole(st.aiming?'aim':'idle',true);
        const a=this.actions.get(this.current);
        if(a&&(this.current===this.roles.run||this.current===this.roles.walk))
          a.setEffectiveTimeScale(
            Math.min(1.7,Math.max(0.7,0.65+st.speed*0.16)));
      }
      this.mixer.update(dt);
      return;
    }
    // Procedural rig: idle/walk/run blend + aim layer; jump reads as a
    // tucked crouch + forward pitch (no jump clip on the stock rig).
    animateOperator(this.inner,{speed:st.speed,phase:this.gait,t,dt,
      aiming:st.aiming,dead:st.dead,
      crouch:st.grounded?(st.crouch??0):0.65});
    this.inner.rotation.x=st.grounded?0:
      Math.max(-0.22,Math.min(0.3,-(st.vy??0)*0.02));
  }
  dispose(){
    this.disposed=true;
    this.loadSeq++;
    this.mixer?.stopAllAction();
    disposeObject(this.inner);
  }
}

/** Menu hero: swap the stock GLB into an operator preview when the
 *  previewed operator is xfactor-stock (procedural hero otherwise /
 *  on fetch failure). Returns a cancel fn for hover churn. */
export function attachStockToPreview(preview:THREE.Group):()=>void{
  let cancelled=false;
  const operatorId=preview.userData.operatorId as string;
  const skinId=preview.userData.skinId as string|undefined;
  const ref=skinModelRef(skinId);
  if(!ref&&!AUTHORED_OPERATORS.has(operatorId))return()=>{};
  const load=ref?assets.loadSkin(ref.id):assets.loadOperator(operatorId);
  void load.then(loaded=>{
    const inner=preview.userData.preview as THREE.Group|undefined;
    if(cancelled||loaded.source!=='glb'||!inner
        ||preview.userData.operatorId!==operatorId
        ||preview.userData.skinId!==skinId)return;
    const glb=loaded.group;
    prepareAuthoredGlb(glb,authoredHeightM(operatorId,skinId));
    const box=new THREE.Box3().setFromObject(glb);
    if(Number.isFinite(box.min.y)&&Math.abs(box.min.y)<0.35)
      glb.position.y-=box.min.y;
    const old=inner.children[0] as THREE.Group|undefined;
    if(old)disposeObject(old);
    inner.clear();
    inner.add(glb);
    attachSignatureWeapon(glb,operatorId);
    preview.userData.stockGlb=true;
    const clips=loaded.animations??[];
    if(clips.length){
      const mixer=new THREE.AnimationMixer(glb);
      const roles=mapStockClips(clips.map(c=>c.name));
      const idle=clips.find(c=>c.name===roles.idle)??clips[0]!;
      mixer.clipAction(idle).play();
      preview.userData.stockMixer=mixer;
    }
  }).catch(()=>{/* procedural hero stays */});
  return()=>{cancelled=true};
}
