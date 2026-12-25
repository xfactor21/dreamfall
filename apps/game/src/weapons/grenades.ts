import {effectiveCoinCost,type Weapon} from '@dreamfall/content';

/** 0.17 GRENADES + AMMO ECONOMY (Task B). Pure data + physics — no
 *  THREE, no DOM — so balance and the throw/bounce/fuse state machine
 *  are unit-testable. Game.ts owns meshes, damage application and HUD;
 *  the UI agent owns store/loadout menus and reads the catalog, store
 *  items and purchase helpers below; the maps agent reads the pickup
 *  specs + find spots (Game also spawns fallback pads itself, so
 *  grenades are obtainable before any map places a pad).
 *
 *  Rules (Chris): carry MAX 2 grenades of your equipped type. Your
 *  SIGNATURE (slot [1]) has UNLIMITED reserve ammo — mag + reload
 *  still apply. Your SECONDARY (slot [2], the assigned/shared gun)
 *  has a finite reserve refilled by ammo pickups. Melee is unlimited.
 *  Grenade types + one universal mod are purchasable with in-game
 *  coins (permanent unlock) or FINDABLE in campaign caches (first
 *  find unlocks permanently via GameOptions.onGrenadeFound).
 *
 *  Terminology: the menu (ui/grenadeMods.ts, Task C) calls the
 *  equipped TYPE a "grenade mod" (save.grenadeMod). Its ids are
 *  accepted everywhere here via GRENADE_ID_ALIASES, so the menu pick
 *  drives gameplay today; when the menu swaps to this catalogue the
 *  aliases can retire. There is no second mod layer. */

export const GRENADE_CARRY_MAX=2;
export const DEFAULT_GRENADE_ID='dream-pop';
/** Pickup kind string for the maps agent: add 'grenade' (and optionally
 *  'grenade-cache') to worlds PickupKind and Game will honour pads
 *  placed by maps in addition to its own fallback pads. */
export const GRENADE_PICKUP_KIND='grenade';
export const GRENADE_CACHE_KIND='grenade-cache';
export const GRENADE_PICKUP_SPEC={kind:GRENADE_PICKUP_KIND,amount:1,
  radius:1.7,respawnSec:30} as const;
export const GRENADE_CACHE_SPEC={kind:GRENADE_CACHE_KIND,amount:2,
  radius:1.9,respawnSec:60} as const;

export type GrenadeBehavior=
  |'fuse'        // bounce around, boom on fuse (frag / freeze)
  |'bounce-boom' // boom on EVERY hard bounce, up to maxBooms
  |'triple'      // boom, hop, boom, hop, bigger boom
  |'decoy'       // lands, pops a hologram decoy, booms at the end
  |'cluster'     // splits into bomblets that boom on their own fuses
  |'gravity'     // opens a pull-well, then implodes
  |'seeker';     // homes toward the nearest enemy, proximity boom

export interface GrenadeDef{
  id:string;name:string;tagline:string;behavior:GrenadeBehavior;
  rarity:'common'|'rare'|'epic'|'legendary';
  /** Store price in in-game coins; 0 = owned from the start. */
  coins:number;
  /** Campaign chapter whose cache teaches/finds this type (null =
   *  store / arena-cache only). See GRENADE_FIND_SPOTS. */
  findChapter:number|null;
  /** Centre damage of ONE boom (falloff to 30% at the rim). */
  dmg:number;radiusM:number;
  /** Fraction of centre damage the thrower takes at the centre. */
  selfDmgMul:number;
  fuseMs:number;throwSpeedMps:number;
  /** Bounce energy kept (0..1). Ricochet types are bouncy on purpose. */
  restitution:number;
  /** bounce-boom / triple: total booms. cluster: bomblets spawned. */
  maxBooms?:number;
  /** triple: ms between booms. decoy/gravity: deployed lifetime. */
  phaseMs?:number;
  /** freeze: enemy slow while the chill lasts (radius-gated in Game). */
  slow?:{factor:number;durationMs:number};
  /** ember: lingering burn zone after the boom (floor denial). */
  burn?:{dps:number;durationMs:number;radiusM:number};
  /** gravity: pull radius/strength while the well is open. */
  pull?:{radiusM:number;strengthMps:number};
  /** seeker: homing turn rate + cruise speed + proximity trigger. */
  seek?:{turnRadPerSec:number;speedMps:number;proximityM:number;
    armMs:number;rangeM:number};
  /** Unique look: body colour, glow/trail colour, silhouette key the
   *  Game mesh builder switches on, one-line visual identity. */
  look:{body:string;glow:string;shape:'orb'|'disc'|'bell'|'shard'|
    'capsule'|'star'|'ring'|'dart';identity:string};
}

export const GRENADES:GrenadeDef[]=[
  {id:'dream-pop',name:'DREAM POP',behavior:'fuse',rarity:'common',
    tagline:'The standard-issue dream frag. Bounces, beeps, pops.',
    coins:0,findChapter:null,dmg:90,radiusM:5.2,selfDmgMul:0.35,
    fuseMs:1700,throwSpeedMps:17,restitution:0.42,
    look:{body:'#ff2d95',glow:'#ffd7ee',shape:'orb',
      identity:'hot-pink orb with a white X band, pink spark trail'}},
  {id:'ricochet-rave',name:'RICOCHET RAVE',behavior:'bounce-boom',
    rarity:'rare',
    tagline:'Explodes on EVERY bounce — bank it around corners, up to 4 booms.',
    coins:600,findChapter:1,dmg:40,radiusM:3.6,selfDmgMul:0.25,
    fuseMs:4200,throwSpeedMps:18,restitution:0.8,maxBooms:4,
    look:{body:'#22d3ee',glow:'#a5f3fc',shape:'disc',
      identity:'cyan hockey-puck disc, spins flat, cyan ring flash per bounce'}},
  {id:'hype-decoy',name:'HYPE DECOY',behavior:'decoy',rarity:'rare',
    tagline:'Pops an inflatable xFactor hologram. They shoot it. Then it pops for real.',
    coins:750,findChapter:4,dmg:60,radiusM:4.6,selfDmgMul:0.3,
    fuseMs:2600,throwSpeedMps:16,restitution:0.3,phaseMs:5200,
    look:{body:'#a855f7',glow:'#e9d5ff',shape:'capsule',
      identity:'violet capsule; deploys a wobbling violet hologram figure'}},
  {id:'encore-triple',name:'ENCORE',behavior:'triple',rarity:'epic',
    tagline:'Triple-boom: boom, hop, boom, hop, BIG finish. The crowd goes wild.',
    coins:900,findChapter:5,dmg:45,radiusM:4.4,selfDmgMul:0.3,
    fuseMs:1500,throwSpeedMps:17,restitution:0.35,maxBooms:3,
    phaseMs:650,
    look:{body:'#ffc440',glow:'#fff3c4',shape:'bell',
      identity:'gold bell; each boom rings higher, final boom is 75 dmg'}},
  {id:'brainfreeze',name:'BRAINFREEZE',behavior:'fuse',rarity:'epic',
    tagline:'Small boom, huge chill: everything caught moves at 35% speed.',
    coins:900,findChapter:2,dmg:30,radiusM:5.6,selfDmgMul:0.15,
    fuseMs:1400,throwSpeedMps:17,restitution:0.38,
    slow:{factor:0.35,durationMs:3200},
    look:{body:'#7dd3fc',glow:'#e0f2fe',shape:'shard',
      identity:'pale-blue ice shard, frost burst + lingering snow sparks'}},
  {id:'confetti-cluster',name:'CONFETTI CANNON',behavior:'cluster',
    rarity:'epic',
    tagline:'Bursts into 6 bomblets that carpet the room in confetti fire.',
    coins:1200,findChapter:3,dmg:24,radiusM:2.7,selfDmgMul:0.3,
    fuseMs:1200,throwSpeedMps:17,restitution:0.4,maxBooms:6,
    look:{body:'#fb923c',glow:'#ff2d95',shape:'star',
      identity:'orange star shell; bomblets are pink/orange mini-stars'}},
  {id:'event-horizon',name:'EVENT HORIZON',behavior:'gravity',
    rarity:'legendary',
    tagline:'Opens a gravity well that drags the room together, then implodes.',
    coins:1400,findChapter:6,dmg:75,radiusM:5.5,selfDmgMul:0.2,
    fuseMs:1300,throwSpeedMps:16,restitution:0.3,phaseMs:1600,
    pull:{radiusM:7.5,strengthMps:6.5},
    look:{body:'#1e1033',glow:'#a855f7',shape:'ring',
      identity:'black core in a violet accretion ring, spiralling sparks'}},
  {id:'ember-bloom',name:'EMBER BLOOM',behavior:'fuse',rarity:'epic',
    tagline:'Pops, then leaves the floor burning. That doorway is closed.',
    coins:800,findChapter:null,dmg:35,radiusM:3.8,selfDmgMul:0.25,
    fuseMs:1100,throwSpeedMps:17,restitution:0.36,
    burn:{dps:14,durationMs:3000,radiusM:3.8},
    look:{body:'#ff6b35',glow:'#ffb37a',shape:'star',
      identity:'ember-orange bloom shell; orange burn disc + rising sparks'}},
  {id:'stalker-spark',name:'STALKER SPARK',behavior:'seeker',
    rarity:'legendary',
    tagline:'Hunts the nearest dreamer on its own. Dodgeable — barely.',
    coins:1600,findChapter:null,dmg:85,radiusM:3.4,selfDmgMul:0.2,
    fuseMs:3400,throwSpeedMps:15,restitution:0.2,
    seek:{turnRadPerSec:2.6,speedMps:13,proximityM:1.7,armMs:350,
      rangeM:20},
    look:{body:'#ef4444',glow:'#fca5a5',shape:'dart',
      identity:'red dart with a blinking eye-light, beeps faster as it closes'}},
];
/** Menu ids (ui/grenadeMods.ts save.grenadeMod) → canonical type id. */
export const GRENADE_ID_ALIASES:Record<string,string>={
  standard:'dream-pop','triple-boom':'encore-triple',
  bounce:'ricochet-rave',gravity:'event-horizon',
  freeze:'brainfreeze',ember:'ember-bloom'};
export const resolveGrenadeId=(id:unknown):string|null=>
  typeof id!=='string'?null
  :GRENADES.some(g=>g.id===id)?id
  :GRENADE_ID_ALIASES[id]??null;
export const grenadeById=(id:string|null|undefined):GrenadeDef=>
  GRENADES.find(g=>g.id===resolveGrenadeId(id))??GRENADES[0]!;
export const isGrenadeId=(id:unknown):id is string=>
  resolveGrenadeId(id)!==null;

/** Where each type is found in the world (maps agent: place a
 *  GRENADE_CACHE_KIND pad here; Game's fallback cache sits by the
 *  chapter's first checkpoint until then). First find = permanent
 *  unlock + carry refilled with that type. */
export const GRENADE_FIND_SPOTS:{grenadeId:string;chapter:number|null;
  where:string}[]=[
  {grenadeId:'ricochet-rave',chapter:1,
    where:'Ch.1 Gearheart Run — cache by the first checkpoint / gear hall side alcove'},
  {grenadeId:'brainfreeze',chapter:2,
    where:'Ch.2 Codefall Run — cache in the frozen-code side pocket'},
  {grenadeId:'confetti-cluster',chapter:3,
    where:'Ch.3 Rootway — cache under the spore canopy, off the main root'},
  {grenadeId:'hype-decoy',chapter:4,
    where:'Ch.4 Down the Rabbit Hole — cache by the tea-party table'},
  {grenadeId:'encore-triple',chapter:5,
    where:'Ch.5 Loom of Echoes — cache on the echo balcony'},
  {grenadeId:'event-horizon',chapter:6,
    where:'Ch.6 The Black Door — cache before the Warden door'},
  {grenadeId:'stalker-spark',chapter:null,
    where:'Arena/BR centre cache pad (rare) or store — no campaign cache'},
];

/** Triple-boom escalation: booms 1..n-1 at base dmg, final at 1.67×
 *  (ENCORE: 45 / 45 / 75). Other behaviors always base dmg. */
export const grenadeBoomDamage=(def:GrenadeDef,boomIndex:number)=>
  def.behavior==='triple'&&boomIndex>=(def.maxBooms??3)-1
    ?Math.round(def.dmg*5/3):def.dmg;
/** Linear falloff: full at centre, 30% at the rim, 0 outside. */
export function grenadeDamageAt(def:GrenadeDef,distM:number,
    boomIndex=0):number{
  if(distM>def.radiusM)return 0;
  const t=Math.max(0,distM/def.radiusM);
  return grenadeBoomDamage(def,boomIndex)*(1-0.7*t);
}

// ---------------------------------------------------------------------------
// Save / store data hooks (UI agent renders menus from these)
// ---------------------------------------------------------------------------
export interface GrenadeSave{
  /** Permanently unlocked type ids (bought or found). */
  owned:string[];
  /** Equipped type id — always in owned after normalize. */
  equipped:string;
  /** Type ids found in world caches (subset of owned; for UI badges). */
  found:string[];
}
export const DEFAULT_GRENADE_SAVE:GrenadeSave={
  owned:[DEFAULT_GRENADE_ID],equipped:DEFAULT_GRENADE_ID,found:[]};
/** Canonical id list: aliases resolve, junk drops, dupes merge. */
const idList=(raw:unknown):string[]=>Array.isArray(raw)
  ?[...new Set(raw.map(resolveGrenadeId)
    .filter((x):x is string=>x!==null))]:[];
/** Defensive repair, same contract as mergeSave/normalizeLoadout. */
export function normalizeGrenadeSave(raw:unknown):GrenadeSave{
  const r=(raw&&typeof raw==='object')?raw as Partial<GrenadeSave>:{};
  const owned=idList(r.owned);
  if(!owned.includes(DEFAULT_GRENADE_ID))owned.unshift(DEFAULT_GRENADE_ID);
  const found=idList(r.found);
  for(const id of found)if(!owned.includes(id))owned.push(id);
  const equipped=resolveGrenadeId(r.equipped);
  return{owned,found,
    equipped:equipped&&owned.includes(equipped)
      ?equipped:DEFAULT_GRENADE_ID};
}
/** Store rows for the UI agent (price order). */
export const GRENADE_STORE_ITEMS=GRENADES.filter(g=>g.coins>0)
  .map(g=>({kind:'grenade' as const,id:g.id,name:g.name,
    desc:g.tagline,coins:g.coins,rarity:g.rarity,
    accent:g.look.body,findChapter:g.findChapter}))
  .sort((a,b)=>a.coins-b.coins);
export interface PurchaseResult{ok:boolean;coins:number;
  save:GrenadeSave;reason:'bought'|'already-owned'|'insufficient'|
  'unknown-item'}
/** Pure purchase: UI calls this, persists coins + save.grenades
 *  (+ save.grenadeMod/loadout.grenadeId = save.grenades.equipped). */
export function purchaseGrenadeItem(coins:number,save:GrenadeSave,
    itemId:string):PurchaseResult{
  const s=normalizeGrenadeSave(save);
  const id=resolveGrenadeId(itemId);
  const item=GRENADE_STORE_ITEMS.find(i=>i.id===id);
  if(!item||!id)return{ok:false,coins,save:s,reason:'unknown-item'};
  if(s.owned.includes(id))
    return{ok:false,coins,save:s,reason:'already-owned'};
  const cost=effectiveCoinCost(item.coins); // 0 while testing-free
  if(coins<cost)
    return{ok:false,coins,save:s,reason:'insufficient'};
  s.owned.push(id);s.equipped=id; // buy = equip, like avatars
  return{ok:true,coins:coins-cost,save:s,reason:'bought'};
}
/** First world find: permanent unlock + equip. Returns changed flag. */
export function findGrenade(save:GrenadeSave,grenadeId:string):
    {save:GrenadeSave;firstFind:boolean}{
  const s=normalizeGrenadeSave(save);
  const id=resolveGrenadeId(grenadeId);
  if(!id)return{save:s,firstFind:false};
  grenadeId=id;
  const firstFind=!s.owned.includes(grenadeId);
  if(firstFind)s.owned.push(grenadeId);
  if(!s.found.includes(grenadeId))s.found.push(grenadeId);
  s.equipped=grenadeId;
  return{save:s,firstFind};
}

// ---------------------------------------------------------------------------
// Carry (max 2 of the equipped type; a cache swaps type + refills)
// ---------------------------------------------------------------------------
export interface GrenadeCarry{typeId:string;count:number}
export const freshCarry=(typeId:string):GrenadeCarry=>
  ({typeId:grenadeById(typeId).id,count:GRENADE_CARRY_MAX});
/** Throw one. Null = empty hands (Game toasts + click, no throw). */
export const tryThrow=(c:GrenadeCarry):GrenadeCarry|null=>
  c.count>0?{...c,count:c.count-1}:null;
/** Pad pickup of the equipped type. Null = already full (pad stays). */
export const tryGrenadePickup=(c:GrenadeCarry):GrenadeCarry|null=>
  c.count<GRENADE_CARRY_MAX?{...c,count:c.count+1}:null;
/** Cache pickup: swap to the cached type, refilled to max. */
export const cacheCarry=(grenadeId:string):GrenadeCarry=>
  freshCarry(grenadeId);

// ---------------------------------------------------------------------------
// Throw physics + fuse state machine (pure; Game renders + damages)
// ---------------------------------------------------------------------------
export interface Vec3{x:number;y:number;z:number}
export interface SolidLike{minX:number;maxX:number;minZ:number;
  maxZ:number;bottom:number;top:number}
export const GRENADE_GRAVITY_MPS2=18;
export const GRENADE_RADIUS_M=0.14;
/** Impact speed (m/s) that counts as a hard bounce. */
export const HARD_BOUNCE_MPS=2.4;

export interface GrenadeBody{
  def:GrenadeDef;pos:Vec3;vel:Vec3;ageMs:number;
  phase:'flying'|'deployed'|'done';
  booms:number;phaseAgeMs:number;
  /** Cluster bomblets are bodies too, with a derived def. */
  bomblet?:boolean;
}
export type GrenadeEvent=
  |{type:'bounce';pos:Vec3;impactMps:number}
  |{type:'boom';pos:Vec3;boomIndex:number}
  |{type:'deploy';pos:Vec3}       // decoy up / gravity well open
  |{type:'split';pos:Vec3};       // cluster → Game spawns bomblets

export const throwVelocity=(dir:Vec3,def:GrenadeDef,
    playerVel:Vec3):Vec3=>{
  const len=Math.hypot(dir.x,dir.y,dir.z)||1;
  const s=def.throwSpeedMps;
  return{x:dir.x/len*s+playerVel.x*0.5,
    y:dir.y/len*s+2.1+Math.max(0,playerVel.y)*0.3, // lob arc
    z:dir.z/len*s+playerVel.z*0.5};
};
export const makeGrenadeBody=(def:GrenadeDef,pos:Vec3,vel:Vec3,
    bomblet=false):GrenadeBody=>({def,pos:{...pos},vel:{...vel},
  ageMs:0,phase:'flying',booms:0,phaseAgeMs:0,bomblet});
/** Bomblet def derived from the cluster shell (own short fuse). */
export const clusterBombletDef=(def:GrenadeDef):GrenadeDef=>
  ({...def,id:`${def.id}-bomblet`,behavior:'fuse',fuseMs:750,
    restitution:0.45});
/** Deterministic-ish bomblet scatter velocities (Game passes rand). */
export function bombletVelocities(count:number,
    rand:()=>number):Vec3[]{
  const out:Vec3[]=[];
  for(let i=0;i<count;i++){
    const a=(i/count)*Math.PI*2+rand()*0.7;
    const sp=3.2+rand()*2.6;
    out.push({x:Math.cos(a)*sp,y:3.4+rand()*2.4,z:Math.sin(a)*sp});
  }
  return out;
}
/** Seeker steering: rotate velocity toward the target, capped turn
 *  rate, renormalised to cruise speed. Pure. */
export function steerVelocity(vel:Vec3,pos:Vec3,target:Vec3,
    dtSec:number,turnRadPerSec:number,speedMps:number):Vec3{
  const cur=Math.hypot(vel.x,vel.y,vel.z);
  if(cur<0.01)return vel;
  const to={x:target.x-pos.x,y:target.y-pos.y,z:target.z-pos.z};
  const tl=Math.hypot(to.x,to.y,to.z)||1;
  const want={x:to.x/tl,y:to.y/tl,z:to.z/tl};
  const have={x:vel.x/cur,y:vel.y/cur,z:vel.z/cur};
  const dot=Math.max(-1,Math.min(1,
    have.x*want.x+have.y*want.y+have.z*want.z));
  const angle=Math.acos(dot);
  const maxTurn=turnRadPerSec*dtSec;
  if(angle<0.001||angle<=maxTurn)
    return{x:want.x*speedMps,y:want.y*speedMps,z:want.z*speedMps};
  const t=maxTurn/angle; // slerp-lite: lerp + renormalise
  const mix={x:have.x+(want.x-have.x)*t,y:have.y+(want.y-have.y)*t,
    z:have.z+(want.z-have.z)*t};
  const ml=Math.hypot(mix.x,mix.y,mix.z)||1;
  return{x:mix.x/ml*speedMps,y:mix.y/ml*speedMps,z:mix.z/ml*speedMps};
}

export interface GrenadeEnv{
  groundY:(x:number,z:number)=>number;
  solids:readonly SolidLike[];
  /** Seeker target (nearest living enemy chest) or null. */
  seekTarget?:Vec3|null;
}
/** Advance one grenade. Mutates body, returns events for Game to
 *  render/damage. Sub-stepped by the caller at frame dt; internally
 *  capped so a hitch cannot tunnel through the floor. */
export function stepGrenade(b:GrenadeBody,dtSec:number,
    env:GrenadeEnv):GrenadeEvent[]{
  const events:GrenadeEvent[]=[];
  if(b.phase==='done')return events;
  const dt=Math.min(dtSec,0.05);
  const def=b.def;
  b.ageMs+=dt*1000;

  if(b.phase==='deployed'){ // decoy / gravity well ticking down
    b.phaseAgeMs+=dt*1000;
    if(b.phaseAgeMs>=(def.phaseMs??0)){
      events.push({type:'boom',pos:{...b.pos},boomIndex:b.booms});
      b.booms++;b.phase='done';
    }
    return events;
  }

  // Seeker homing (after arm time, target in range).
  if(def.behavior==='seeker'&&def.seek&&env.seekTarget
      &&b.ageMs>=def.seek.armMs){
    const d=Math.hypot(env.seekTarget.x-b.pos.x,
      env.seekTarget.y-b.pos.y,env.seekTarget.z-b.pos.z);
    if(d<=def.seek.proximityM){
      events.push({type:'boom',pos:{...b.pos},boomIndex:0});
      b.booms++;b.phase='done';return events;
    }
    if(d<=def.seek.rangeM)b.vel=steerVelocity(b.vel,b.pos,
      env.seekTarget,dt,def.seek.turnRadPerSec,def.seek.speedMps);
  }

  // Integrate.
  b.vel.y-=GRENADE_GRAVITY_MPS2*dt;
  b.pos.x+=b.vel.x*dt;b.pos.y+=b.vel.y*dt;b.pos.z+=b.vel.z*dt;

  // Collide: ground, then solid boxes (reflect smallest penetration).
  let impact=0;
  const gy=env.groundY(b.pos.x,b.pos.z)+GRENADE_RADIUS_M;
  if(b.pos.y<gy){
    impact=Math.max(impact,Math.abs(b.vel.y));
    b.pos.y=gy;
    b.vel.y=b.vel.y<-1.1?-b.vel.y*def.restitution:0;
    b.vel.x*=0.82;b.vel.z*=0.82; // ground friction / roll
    if(b.vel.y===0){b.vel.x*=0.9;b.vel.z*=0.9}
  }
  for(const s of env.solids){
    if(b.pos.x<s.minX-GRENADE_RADIUS_M||b.pos.x>s.maxX+GRENADE_RADIUS_M
      ||b.pos.z<s.minZ-GRENADE_RADIUS_M||b.pos.z>s.maxZ+GRENADE_RADIUS_M
      ||b.pos.y<s.bottom-GRENADE_RADIUS_M
      ||b.pos.y>s.top+GRENADE_RADIUS_M)continue;
    const pens=[
      {axis:'x' as const,amt:b.pos.x-(s.minX-GRENADE_RADIUS_M),sign:-1},
      {axis:'x' as const,amt:(s.maxX+GRENADE_RADIUS_M)-b.pos.x,sign:1},
      {axis:'z' as const,amt:b.pos.z-(s.minZ-GRENADE_RADIUS_M),sign:-1},
      {axis:'z' as const,amt:(s.maxZ+GRENADE_RADIUS_M)-b.pos.z,sign:1},
      {axis:'y' as const,amt:(s.top+GRENADE_RADIUS_M)-b.pos.y,sign:1},
      {axis:'y' as const,amt:b.pos.y-(s.bottom-GRENADE_RADIUS_M),sign:-1},
    ].sort((a,c)=>a.amt-c.amt);
    const p=pens[0]!;
    impact=Math.max(impact,Math.abs(b.vel[p.axis]));
    if(p.axis==='x'){b.pos.x=p.sign<0?s.minX-GRENADE_RADIUS_M
        :s.maxX+GRENADE_RADIUS_M;
      if(Math.sign(b.vel.x)!==p.sign)b.vel.x=-b.vel.x*def.restitution;}
    else if(p.axis==='z'){b.pos.z=p.sign<0?s.minZ-GRENADE_RADIUS_M
        :s.maxZ+GRENADE_RADIUS_M;
      if(Math.sign(b.vel.z)!==p.sign)b.vel.z=-b.vel.z*def.restitution;}
    else{b.pos.y=p.sign>0?s.top+GRENADE_RADIUS_M
        :s.bottom-GRENADE_RADIUS_M;
      if(Math.sign(b.vel.y)!==p.sign)
        b.vel.y=Math.abs(b.vel.y)>1.1?-b.vel.y*def.restitution:0;}
    b.vel.x*=0.94;b.vel.z*=0.94;
    break; // one box per step is enough at grenade scale
  }
  const hardBounce=impact>=HARD_BOUNCE_MPS;
  if(hardBounce)events.push({type:'bounce',pos:{...b.pos},
    impactMps:impact});

  const fuseUp=b.ageMs>=def.fuseMs;
  switch(def.behavior){
    case 'bounce-boom':
      if(hardBounce){
        events.push({type:'boom',pos:{...b.pos},boomIndex:b.booms});
        b.booms++;
        if(b.booms>=(def.maxBooms??4))b.phase='done';
      }else if(fuseUp){ // rolled to a stop: last boom where it lies
        events.push({type:'boom',pos:{...b.pos},boomIndex:b.booms});
        b.booms++;b.phase='done';
      }
      break;
    case 'triple':
      if(b.booms===0&&fuseUp){
        events.push({type:'boom',pos:{...b.pos},boomIndex:0});
        b.booms=1;b.phaseAgeMs=0;
        b.vel={x:b.vel.x*0.25,y:6.4,z:b.vel.z*0.25}; // hop!
      }else if(b.booms>0){
        b.phaseAgeMs+=dt*1000;
        if(b.phaseAgeMs>=(def.phaseMs??650)){
          events.push({type:'boom',pos:{...b.pos},boomIndex:b.booms});
          b.booms++;b.phaseAgeMs=0;
          if(b.booms>=(def.maxBooms??3))b.phase='done';
          else b.vel={x:b.vel.x*0.25,y:6.4,z:b.vel.z*0.25};
        }
      }
      break;
    case 'decoy':{
      const speed=Math.hypot(b.vel.x,b.vel.y,b.vel.z);
      if(hardBounce||fuseUp||(b.ageMs>500&&speed<0.8)){
        b.phase='deployed';b.phaseAgeMs=0;
        b.pos.y=env.groundY(b.pos.x,b.pos.z)+GRENADE_RADIUS_M;
        b.vel={x:0,y:0,z:0};
        events.push({type:'deploy',pos:{...b.pos}});
      }
      break}
    case 'gravity':
      if(fuseUp){
        b.phase='deployed';b.phaseAgeMs=0;
        b.vel={x:0,y:0,z:0};
        events.push({type:'deploy',pos:{...b.pos}});
      }
      break;
    case 'cluster':
      if(fuseUp||impact>=7){
        events.push({type:'split',pos:{...b.pos}});
        b.phase='done';
      }
      break;
    default: // fuse (frag/freeze) + seeker fuse fallback
      if(fuseUp){
        events.push({type:'boom',pos:{...b.pos},boomIndex:0});
        b.booms++;b.phase='done';
      }
  }
  return events;
}

// ---------------------------------------------------------------------------
// AMMO ECONOMY: signature unlimited, secondary finite reserve
// ---------------------------------------------------------------------------
/** Reserve tuning per secondary (shared-pool) weapon, in magazines.
 *  Heavy single-shot guns get fewer mags + 1-mag pickups; hose guns
 *  get deep reserves so the secondary stays a real choice, not a
 *  ration. Signature/melee never read this table. */
export const AMMO_ECONOMY:Record<string,{reserveCapMags:number;
  startReserveMags:number;pickupMags:number}>={
  'pulse-rifle':{reserveCapMags:6,startReserveMags:2,pickupMags:2},
  'scattergun':{reserveCapMags:6,startReserveMags:2,pickupMags:1},
  'monolith-lance':{reserveCapMags:4,startReserveMags:2,pickupMags:1},
  'glitch-smg':{reserveCapMags:6,startReserveMags:2,pickupMags:2},
  'echo-burst-rifle':{reserveCapMags:6,startReserveMags:2,pickupMags:2},
  'comet-bazooka':{reserveCapMags:4,startReserveMags:1,pickupMags:1},
  'prism-beam':{reserveCapMags:5,startReserveMags:2,pickupMags:2},
  // Limited (0.24.4): heavy single-shot economy like the lance.
  'chrono-loom':{reserveCapMags:4,startReserveMags:2,pickupMags:1},
  'void-aquarium':{reserveCapMags:4,startReserveMags:2,pickupMags:1},
};
const DEFAULT_ECONOMY={reserveCapMags:5,startReserveMags:2,pickupMags:2};
export const ammoEconomyFor=(weaponId:string)=>
  AMMO_ECONOMY[weaponId]??DEFAULT_ECONOMY;
/** Unlimited reserve: melee + every avatar's signature weapon. This
 *  is THE rule — slot [1] can never run dry, so a dry secondary is a
 *  reason to swap, never a soft-lock. */
export const hasUnlimitedAmmo=(w:Pick<Weapon,'kind'|'signatureFor'>)=>
  w.kind==='melee'||!!w.signatureFor;
export const reserveCapFor=(w:Weapon)=>
  hasUnlimitedAmmo(w)?null:w.mag*ammoEconomyFor(w.id).reserveCapMags;
export const startReserveFor=(w:Weapon)=>
  hasUnlimitedAmmo(w)?null:w.mag*ammoEconomyFor(w.id).startReserveMags;
export const ammoPickupRounds=(w:Weapon)=>
  hasUnlimitedAmmo(w)?0:w.mag*ammoEconomyFor(w.id).pickupMags;
/** Reload transfer: move min(needed, reserve) into the mag. Partial
 *  mags are allowed (last rounds still fire); reserve never negative. */
export function reloadTransfer(mag:number,reserve:number,magSize:number):
    {mag:number;reserve:number;moved:number}{
  const moved=Math.max(0,Math.min(magSize-mag,reserve));
  return{mag:mag+moved,reserve:reserve-moved,moved};
}
/** Ammo pickup into reserve, capped. Returns rounds actually taken
 *  (0 = already full; Game toasts instead of silently eating it —
 *  map pads are consumed by worlds before Game sees them, Game-owned
 *  pads check first and stay put when full). */
export function applyAmmoPickup(reserve:number,w:Weapon):
    {reserve:number;taken:number}{
  const cap=reserveCapFor(w);
  if(cap===null)return{reserve,taken:0};
  const taken=Math.max(0,Math.min(ammoPickupRounds(w),cap-reserve));
  return{reserve:reserve+taken,taken};
}
