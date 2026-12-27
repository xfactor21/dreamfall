/** SPUNKY MILA kit logic (0.24.22, Chris Dec 27 — Mila belongs in
 *  DREAMFALL as a LIMITED character beside Chris, god mode).
 *  Pure/deterministic core; Game.ts owns meshes/audio. Rules:
 *  - GOD MODE: no damage, no death, no stun/knockback/confusion.
 *    A hit is a giggle ("That tickles!"), never a health change.
 *    (MP arena health is server-authoritative and stays that way —
 *    god mode applies campaign/co-op/BR/practice, client-owned HP.)
 *  - 2-HIT KILLS: every direct hit deals half the target's pool
 *    (boss round pool included), so any enemy — Red Queen round
 *    included — falls in exactly two Mila hits.
 *  - Finger-gun Heart-X signature, unlimited ammo + grenades.
 *  - Exactly 3 autonomous plushies (pink cat X-eye, bear, black
 *    star pink highlights): tossed, they come alive on landing,
 *    hunt on their own, bonk, draw aggro. Player has no handle.
 *  - Skipping locomotion (skip clip), giggle voice lines. */

export const MILA_OPERATOR_ID='mila';
export const MILA_HEIGHT_M=1.15;
export const isMila=(operatorId:string)=>operatorId===MILA_OPERATOR_ID;

export const MILA_HIT_LINES=[
  {id:'tickles',text:'That tickles!',src:'voice/mila/mila-01-that-tickles.mp3'},
  {id:'hee-again',text:'Hee! Again!',src:'voice/mila/mila-02-hee-again.mp3'},
  {id:'cant-touch',text:"Can't touch this!",src:'voice/mila/mila-03-cant-touch-this.mp3'},
  {id:'too-slow',text:'Too slow!',src:'voice/mila/mila-04-too-slow.mp3'},
  {id:'was-that-a-hug',text:'Was that a hug?',src:'voice/mila/mila-05-was-that-a-hug.mp3'},
] as const;
export const MILA_VOICE_LINES=[
  ...MILA_HIT_LINES,
  {id:'pew-pew',text:'Pew pew!',src:'voice/mila/mila-06-pew-pew.mp3'},
  {id:'mini-maximum',text:'Mini Mila, MAXIMUM!',src:'voice/mila/mila-07-mini-mila-maximum.mp3'},
  {id:'again-again',text:'Again! Again!',src:'voice/mila/mila-08-again-again.mp3'},
  {id:'skylar-did-that',text:'Skylar probably did that.',src:'voice/mila/mila-09-skylar-probably-did-that.mp3'},
  {id:'tell-skylar',text:'Tell Skylar I said hi — then duck!',src:'voice/mila/mila-10-tell-skylar-hi-then-duck.mp3'},
  {id:'skylar-jealous',text:"Skylar's gonna be SO jealous.",src:'voice/mila/mila-11-skylars-gonna-be-so-jealous.mp3'},
] as const;
export type MilaVoiceId=typeof MILA_VOICE_LINES[number]['id'];
export const milaVoiceLine=(id:MilaVoiceId)=>
  MILA_VOICE_LINES.find(l=>l.id===id)!;

/** Rotating hit reaction: never repeats a line back to back. */
export class MilaHitReactions{
  private last=-1;
  constructor(private rng:()=>number=Math.random){}
  next():{damage:0;anim:string;line:typeof MILA_HIT_LINES[number]}{
    let i=Math.floor(this.rng()
      *(MILA_HIT_LINES.length-(this.last<0?0:1)));
    if(this.last>=0&&i>=this.last)i++;
    this.last=i;
    return{damage:0,anim:'hit_reaction_giggle_tickles',
      line:MILA_HIT_LINES[i]!};
  }
}

/** Damage one Mila hit must deal so the target dies in exactly two:
 *  half its pool, pre-divided by the multipliers downstream applies
 *  (headshot x2, boss damageMul, stun x1.6) so the landed damage is
 *  exactly pool/2 — never a 1-hit, never a 3-hit. */
export function milaTwoHitAmount(poolMaxHealth:number,
    opts:{headshot?:boolean;damageMul?:number;stunMul?:number}={}):number{
  const mul=(opts.headshot?2:1)*(opts.damageMul??1)*(opts.stunMul??1);
  return Math.max(1,(poolMaxHealth/2)/Math.max(0.01,mul));
}

export const PLUSH_IDS=['pink-cat-x-eye','cute-bear',
  'black-star-pink-highlights'] as const;
export type PlushId=typeof PLUSH_IDS[number];
export const PLUSH_LABELS:Record<PlushId,string>={
  'pink-cat-x-eye':'Pink Cat (X eye)',
  'cute-bear':'Cute Bear',
  'black-star-pink-highlights':'Black Star (pink highlights)'};
/** Authored GLB ids (assets/authored/mila-plush-*.glb.gz.b64,
 *  served via manifest extras -> prop table in generate-assets). */
export const PLUSH_MODEL_IDS:Record<PlushId,string>={
  'pink-cat-x-eye':'mila-plush-cat',
  'cute-bear':'mila-plush-bear',
  'black-star-pink-highlights':'mila-plush-star'};

export interface PlushState{
  id:PlushId; x:number; y:number; z:number;
  /** Toss arc: while airborne the plush is a thrown toy; it comes
   *  alive on landing (Chris spec). */
  airborne:boolean; vx:number; vy:number; vz:number;
  lifeSec:number; bonkCdSec:number; alive:boolean;
  targetIndex:number; // enemy index it is hunting (-1 none)
  hopPhase:number;
}
export const PLUSH_LIFE_SEC=14;
export const PLUSH_SPEED=5.2;
export const PLUSH_REACH_M=1.15;
export const PLUSH_BONK_CD_SEC=0.85;
/** Plush bonk = quarter pool (two bonks + one Mila hit, or four
 *  bonks): the trio matters without soloing bosses. */
export const plushBonkAmount=(poolMaxHealth:number)=>
  Math.max(4,poolMaxHealth/4);

export function tossPlush(from:{x:number;y:number;z:number},
    yaw:number,pitch=0.12):PlushState[]{
  // Exactly 3, fanned left/centre/right off the throw direction.
  return PLUSH_IDS.map((id,i)=>{
    const spread=(i-1)*0.38;
    const a=yaw+spread;
    const speed=11.5;
    return{id,x:from.x,y:from.y+1.1,z:from.z,airborne:true,
      vx:-Math.sin(a)*Math.cos(pitch)*speed,
      vy:Math.sin(pitch)*speed+3.4,
      vz:-Math.cos(a)*Math.cos(pitch)*speed,
      lifeSec:PLUSH_LIFE_SEC,bonkCdSec:0,alive:true,
      targetIndex:-1,hopPhase:i*2.1};
  });
}
export interface PlushFoe{x:number;y:number;z:number;alive:boolean}
export type PlushEvent=
  |{type:'landed';id:PlushId}
  |{type:'bonk';id:PlushId;foeIndex:number}
  |{type:'pop';id:PlushId};
/** Step the trio. groundY resolves terrain height at (x,z).
 *  Returns events for Game (damage/sfx/mesh sync). */
export function stepPlush(plush:PlushState[],foes:readonly PlushFoe[],
    dtSec:number,groundY:(x:number,z:number)=>number):PlushEvent[]{
  const events:PlushEvent[]=[];
  for(const p of plush){
    if(!p.alive)continue;
    p.lifeSec-=dtSec;
    p.bonkCdSec=Math.max(0,p.bonkCdSec-dtSec);
    p.hopPhase+=dtSec*9;
    if(p.lifeSec<=0){p.alive=false;events.push({type:'pop',id:p.id});continue}
    if(p.airborne){
      p.vy-=16*dtSec;
      p.x+=p.vx*dtSec;p.y+=p.vy*dtSec;p.z+=p.vz*dtSec;
      const g=groundY(p.x,p.z);
      if(p.y<=g){p.y=g;p.airborne=false;
        events.push({type:'landed',id:p.id});}
      continue;
    }
    // Alive: hunt the nearest living foe on its own.
    let best=-1,bestD=Infinity;
    foes.forEach((f,i)=>{
      if(!f.alive)return;
      const d=Math.hypot(f.x-p.x,f.z-p.z);
      if(d<bestD){bestD=d;best=i}});
    p.targetIndex=best;
    if(best<0)continue;
    const f=foes[best]!;
    if(bestD>PLUSH_REACH_M){
      const step=Math.min(PLUSH_SPEED*dtSec,bestD-PLUSH_REACH_M*0.8);
      p.x+=(f.x-p.x)/bestD*step;
      p.z+=(f.z-p.z)/bestD*step;
      p.y=groundY(p.x,p.z);
    }else if(p.bonkCdSec<=0){
      p.bonkCdSec=PLUSH_BONK_CD_SEC;
      events.push({type:'bonk',id:p.id,foeIndex:best});
    }
  }
  return events;
}
