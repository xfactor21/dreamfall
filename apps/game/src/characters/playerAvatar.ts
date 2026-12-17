import * as THREE from 'three';
import {operatorById} from '@dreamfall/content';
import {assets} from '../assets/loader';
import {operatorMesh,animateOperator,operatorFire,operatorHit,
  disposeObject} from './operatorMesh';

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
  idle:['gun_idle','idle','Idle'],
  walk:['walk','Walk'],
  run:['run','Run','walk'],
  jump:['jump','Jump'],
  hit:['hit','Hit','hurt'],
  death:['death','Death','die'],
  gun:['shoot','gun_fire','fire','attack','Attack'],
  aim:['aim','gun_idle','idle'],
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
  if(!out.aim)out.aim=out.idle;
  return out;
}

export interface PlayerAvatarState{
  speed:number; grounded:boolean; vy?:number;
  aiming?:boolean; dead?:boolean; crouch?:number;
}

export class PlayerAvatar{
  group=new THREE.Group();
  operatorId:string;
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
  private disposed=false;

  constructor(operatorId:string){
    this.operatorId=operatorId;
    this.group.name='player-avatar';
    this.inner=operatorMesh(operatorById(operatorId));
    this.group.add(this.inner);
    this.maybeLoadStock();
  }
  setOperator(operatorId:string){
    if(operatorId===this.operatorId&&this.source==='glb')return;
    this.operatorId=operatorId;
    this.loadSeq++;
    this.mixer?.stopAllAction();this.mixer=null;
    this.actions.clear();this.roles=null;this.current='';this.holdSec=0;
    disposeObject(this.inner);
    this.group.remove(this.inner);
    this.inner=operatorMesh(operatorById(operatorId));
    this.group.add(this.inner);
    this.source='procedural';
    this.maybeLoadStock();
  }
  /** Stock GLB swap: only xfactor-stock has an authored body; a failed
   *  fetch (file not dropped yet / offline) keeps the procedural rig. */
  private maybeLoadStock(){
    if(this.operatorId!=='xfactor-stock')return;
    const seq=++this.loadSeq;
    void assets.loadOperator('xfactor-stock').then(loaded=>{
      if(this.disposed||seq!==this.loadSeq||loaded.source!=='glb')return;
      const glb=loaded.group;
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
  /** Gun one-shot (shoot clip / procedural fire recoil). */
  fire(){
    if(this.mixer&&this.roles?.gun)this.playRole('gun',false,0.45);
    else operatorFire(this.inner);
  }
  /** Hit flinch one-shot. */
  hit(){
    if(this.mixer&&this.roles?.hit)this.playRole('hit',false,0.6);
    else operatorHit(this.inner);
  }
  update(dt:number,t:number,st:PlayerAvatarState){
    this.gait+=Math.min(st.speed,9)*dt*1.9;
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
  if(preview.userData.operatorId!=='xfactor-stock')return()=>{};
  void assets.loadOperator('xfactor-stock').then(loaded=>{
    const inner=preview.userData.preview as THREE.Group|undefined;
    if(cancelled||loaded.source!=='glb'||!inner
        ||preview.userData.operatorId!=='xfactor-stock')return;
    const glb=loaded.group;
    const box=new THREE.Box3().setFromObject(glb);
    if(Number.isFinite(box.min.y)&&Math.abs(box.min.y)<0.35)
      glb.position.y-=box.min.y;
    const old=inner.children[0] as THREE.Group|undefined;
    if(old)disposeObject(old);
    inner.clear();
    inner.add(glb);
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
