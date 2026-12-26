/** Shared collision/physics core (Mega Upgrade A4/B5). Pure TS, no Three:
 *  one solid-box representation that the player, campaign enemies and BR
 *  bots ALL resolve against, so nobody walks through walls/props/terrain
 *  anymore (Chris playtest Dec 14). Visual meshes stay in the world
 *  builders; they register a SolidBox for everything that should block.
 *
 *  Conventions: pos = feet. A box blocks horizontally when its top is
 *  above step-up reach from the feet AND its bottom is below head height
 *  (so bridges overhead don't block, stairs/platforms are stepped onto).
 *  Ground = max(terrain, reachable box tops). */

export interface SolidBox{
  minX:number;maxX:number;minZ:number;maxZ:number;
  bottom:number;top:number;
  /** cover = low block you can hide behind; wall/prop/terrain dressing. */
  kind?:'wall'|'cover'|'prop'|'platform'|'gate'|'destructible';
  id?:string;
}
export const solid=(cx:number,cz:number,w:number,d:number,
  bottom:number,top:number,kind:SolidBox['kind']='wall',
  id?:string):SolidBox=>({minX:cx-w/2,maxX:cx+w/2,minZ:cz-d/2,
  maxZ:cz+d/2,bottom,top,kind,id});

export interface Vec2{x:number;z:number}
export const STEP_UP=0.92;      // stairs/hills you can walk up
export const HEAD=1.72;         // capsule height for overhead checks

/** Push a circle (feet at feetY) out of every blocking box, axis of least
 *  penetration first — sliding along walls is preserved. Mutates pos,
 *  returns true if anything blocked (for velocity kill / bump feedback). */
export function resolveCircle(pos:Vec2,radius:number,feetY:number,
  boxes:readonly SolidBox[],stepUp=STEP_UP):boolean{
  let blocked=false;
  for(let pass=0;pass<3;pass++){
    let moved=false;
    for(const b of boxes){
      if(b.top<=feetY+stepUp||b.bottom>=feetY+HEAD)continue;
      const cx=Math.max(b.minX,Math.min(b.maxX,pos.x));
      const cz=Math.max(b.minZ,Math.min(b.maxZ,pos.z));
      const dx=pos.x-cx,dz=pos.z-cz,d2=dx*dx+dz*dz;
      if(d2>=radius*radius)continue;
      blocked=true;moved=true;
      if(d2>1e-9){
        const d=Math.sqrt(d2);
        pos.x=cx+dx/d*radius;pos.z=cz+dz/d*radius;
      }else{ // centre inside the box: exit by the shallowest face
        const exits=[
          {d:pos.x-b.minX,x:b.minX-radius,z:pos.z},
          {d:b.maxX-pos.x,x:b.maxX+radius,z:pos.z},
          {d:pos.z-b.minZ,x:pos.x,z:b.minZ-radius},
          {d:b.maxZ-pos.z,x:pos.x,z:b.maxZ+radius},
        ].sort((a,b2)=>a.d-b2.d);
        pos.x=exits[0]!.x;pos.z=exits[0]!.z;
      }
    }
    if(!moved)break;
  }
  return blocked;
}

/** True when a circle at pos (feet at feetY) overlaps any blocking box.
 *  Spawn/teleport/waypoint validation: reject the point instead of
 *  depenetrating it to whichever face happens to be shallowest (which
 *  can pop a bot through a divider wall to the wrong side). */
export function circleBlocked(pos:Vec2,radius:number,feetY:number,
  boxes:readonly SolidBox[],stepUp=STEP_UP):boolean{
  for(const b of boxes){
    if(b.top<=feetY+stepUp||b.bottom>=feetY+HEAD)continue;
    const cx=Math.max(b.minX,Math.min(b.maxX,pos.x));
    const cz=Math.max(b.minZ,Math.min(b.maxZ,pos.z));
    const dx=pos.x-cx,dz=pos.z-cz;
    if(dx*dx+dz*dz<radius*radius)return true;
  }
  return false;
}

/** Swept circle movement: subdivide the delta so no substep exceeds
 *  8 cm, resolving after each. A single endpoint resolve tunnels
 *  through thin solids (0.18 m rails, 0.5 m energy gates) whenever a
 *  lag frame (dt up to 0.1 s) moves a fast bot ~1 m, and a centre
 *  landing inside a wall exits by the shallowest face — often the
 *  far side. Substeps keep the circle on the side it came from and
 *  preserve wall sliding. Mutates pos; returns true if blocked. */
export function moveCircle(pos:Vec2,dx:number,dz:number,radius:number,
  feetY:number,boxes:readonly SolidBox[],stepUp=STEP_UP):boolean{
  const dist=Math.hypot(dx,dz);
  if(dist<1e-9)return resolveCircle(pos,radius,feetY,boxes,stepUp);
  const steps=Math.max(1,Math.ceil(dist/0.08));
  let blocked=false;
  for(let i=0;i<steps;i++){
    pos.x+=dx/steps;pos.z+=dz/steps;
    if(resolveCircle(pos,radius,feetY,boxes,stepUp))blocked=true;
  }
  return blocked;
}

/** Highest walkable surface at (x,z) reachable from feetY (step-up), or
 *  the terrain height. Falling callers pass max(prevY,newY) as feetY so a
 *  fast fall still lands on a platform instead of tunnelling through. */
export function groundHeightAt(x:number,z:number,feetY:number,
  boxes:readonly SolidBox[],terrain:(x:number,z:number)=>number,
  stepUp=STEP_UP):number{
  let g=terrain(x,z);
  for(const b of boxes){
    if(x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ
      &&b.top<=feetY+stepUp&&b.top>g)g=b.top;
  }
  return g;
}

export interface Vec3Like{x:number;y:number;z:number}
/** 3D segment vs solid boxes (slab test). Enemy line-of-sight + cover:
 *  a shot whose segment crosses a wall/cover box is blocked, full stop. */
export function segmentBlocked(a:Vec3Like,b:Vec3Like,
  boxes:readonly SolidBox[],shrink=0.25):boolean{
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  for(const box of boxes){
    if(box.top-box.bottom<0.4)continue; // floor slabs don't block sight
    let t0=0,t1=1,hit=true;
    const axes:[number,number,number,number][]=[
      [a.x,dx,box.minX,box.maxX],[a.y,dy,box.bottom,box.top],
      [a.z,dz,box.minZ,box.maxZ]];
    for(const [o,d,lo,hi] of axes){
      if(Math.abs(d)<1e-9){if(o<lo||o>hi){hit=false;break}continue}
      let ta=(lo-o)/d,tb=(hi-o)/d;
      if(ta>tb)[ta,tb]=[tb,ta];
      t0=Math.max(t0,ta);t1=Math.min(t1,tb);
      if(t0>t1){hit=false;break}
    }
    // shrink: ignore grazes right at the shooter/target ends
    if(hit&&t1>shrink/Math.max(1,Math.hypot(dx,dy,dz))
      &&t0<1-shrink/Math.max(1,Math.hypot(dx,dy,dz)))return true;
  }
  return false;
}

/** Nearest cover block you could tuck behind (within reach, chest-high+),
 *  for the hide prompt + damage reduction. Returns distance or null. */
export function coverNear(pos:Vec2,feetY:number,
  boxes:readonly SolidBox[],reach=1.9):{dist:number;box:SolidBox}|null{
  let best:{dist:number;box:SolidBox}|null=null;
  for(const b of boxes){
    const h=b.top-Math.max(b.bottom,feetY);
    if(h<1.05||b.top<=feetY+STEP_UP)continue;
    const cx=Math.max(b.minX,Math.min(b.maxX,pos.x));
    const cz=Math.max(b.minZ,Math.min(b.maxZ,pos.z));
    const d=Math.hypot(pos.x-cx,pos.z-cz);
    if(d<=reach&&(!best||d<best.dist))best={dist:d,box:b};
  }
  return best;
}

// ---------------------------------------------------------------------------
// Terrain: deterministic hills + a river channel per linear map. The same
// function displaces the ground mesh, grounds the player/bots, and decides
// the covert river bonus — visuals and physics can never drift apart.
// Route spine stays near-flat (combat readability); hills rise toward the
// walls and around section edges so elevation/hiding spots are real.
// ---------------------------------------------------------------------------
export type TerrainTheme='clock'|'void'|'burrow'|'wonderland'|'weave'|'monolith'|'arena';
const gauss=(x:number,z:number,cx:number,cz:number,r:number,h:number)=>{
  const d2=(x-cx)*(x-cx)+(z-cz)*(z-cz);
  return h*Math.exp(-d2/(r*r));
};
const HILLS:Record<TerrainTheme,[number,number,number,number][]> = {
  // [cx,cz,radius,height] — flanking hills + section-edge rises
  clock:[[-16,44,9,2.6],[16,30,8,2.2],[-17,8,10,3.1],[17,-16,9,2.7],
    [-16,-38,8,2.4],[16,-58,10,3.0],[-15,-70,8,2.2]],
  void:[[-16,42,9,2.2],[17,24,8,2.8],[-17,2,10,2.5],[16,-22,9,3.0],
    [-16,-44,8,2.3],[17,-64,9,2.6],
    // 0.24.16 basin wings
    [-29,44,9,2.6],[29,30,9,2.4],[-30,-30,9,2.8],[30,-56,9,2.5]],
  burrow:[[-15,46,10,3.0],[16,28,9,2.6],[-17,6,10,3.4],[17,-18,9,2.9],
    [-16,-40,9,2.7],[16,-60,10,3.2],[-14,-72,8,2.4],
    // 0.24.16 loop wings
    [-29,48,9,2.8],[29,44,9,2.6],[-30,-34,9,2.7],[30,-58,9,2.9]],
  wonderland:[[-16,44,9,2.7],[16,26,9,3.0],[-17,4,10,2.6],[17,-20,9,3.1],
    [-16,-42,8,2.5],[16,-62,10,2.9]],
  weave:[[-16,44,9,2.4],[16,28,8,2.6],[-17,4,10,2.8],[17,-18,9,2.5],
    [-16,-42,8,2.7],[16,-62,10,2.4],
    // 0.24.16 chasm/cathedral wings
    [-29,46,9,2.5],[29,40,9,2.7],[-30,-36,9,2.6],[30,-60,9,2.5]],
  monolith:[[-16,44,9,2.8],[16,26,8,2.4],[-17,2,10,3.0],[17,-20,9,2.7],
    [-16,-44,8,2.5],[16,-64,10,2.9],
    // 0.24.16 ring wings
    [-29,48,9,2.7],[29,42,9,2.5],[-30,-58,9,2.8],[30,-62,9,2.6]],
  arena:[],
};
/** River band centre z per theme (crosses the route; bridge + wade). */
export const RIVER_Z:Record<TerrainTheme,number|null>={
  clock:-2,void:-8,burrow:-4,wonderland:-10,weave:-6,monolith:null,arena:null,
};
export const RIVER_HALF=3.4;   // half-width of the channel
export const RIVER_DEPTH=1.05; // channel floor below bank level
export const WATER_Y=-0.42;    // water surface (bank level = 0)

export function terrainHeight(theme:TerrainTheme,x:number,z:number):number{
  let h=0;
  for(const [cx,cz,r,hh] of HILLS[theme])h+=gauss(x,z,cx,cz,r,hh);
  // gentle route undulation so the ground never reads as a flat slab
  h+=0.14*Math.sin(z*0.11+Math.sin(x*0.2)*1.3);
  const rz=RIVER_Z[theme];
  if(rz!==null){
    const d=Math.abs(z-rz)/RIVER_HALF;
    if(d<1.6){
      const t=Math.max(0,1-d/1.6);
      h-=RIVER_DEPTH*(t*t*(3-2*t)); // smoothstep channel
    }
  }
  return h;
}
export const inRiver=(theme:TerrainTheme,x:number,z:number,feetY:number)=>{
  const rz=RIVER_Z[theme];
  return rz!==null&&Math.abs(z-rz)<RIVER_HALF&&feetY<WATER_Y+0.55;
};

// ---------------------------------------------------------------------------
// Destructibles / interactables (0.10 Pass 5). One state type drives every
// shootable prop so Game's existing destructibleId raycast hook works for
// all of them: pillar (shoot the stem, cap falls), barrel/crystal
// (explosive, chain-reacts), cover (shootable cover, no AoE — it just
// stops being cover), hanging (crate on a chain, drops), switch (shoot
// the orb, triggers its linked prop). `effect` tells Game/HUD what a
// fall means; fallRadius/fallDamage keep the original AoE contract.
// ---------------------------------------------------------------------------
export type DestructibleKind=
  'pillar'|'barrel'|'crystal'|'cover'|'hanging'|'switch';
export type DestructibleEffect='fall-aoe'|'explode'|'remove-cover'
  |'drop-aoe'|'trigger';
export interface DestructibleState{
  id:string;hp:number;maxHp:number;fallen:boolean;
  x:number;z:number;fallRadius:number;fallDamage:number;
  kind:DestructibleKind;effect:DestructibleEffect;
  /** Base/centre height of the prop (hanging: drop height). */
  y:number;
  /** Explosives within this radius of a detonation also detonate. */
  chainRadius:number;
  /** Fraction of fallDamage the PLAYER takes at the same distance
   *  (explosives are a risk to stand next to; cover/switch: 0). */
  playerDamageMul:number;
  /** Switch → prop it triggers when shot, regardless of distance. */
  linkedId?:string;
}
const DESTRUCTIBLE_DEFAULTS:Record<DestructibleKind,{
  hp:number;fallRadius:number;fallDamage:number;chainRadius:number;
  playerDamageMul:number;effect:DestructibleEffect}> ={
  pillar:{hp:70,fallRadius:6.5,fallDamage:150,chainRadius:0,
    playerDamageMul:0.35,effect:'fall-aoe'},
  barrel:{hp:35,fallRadius:5.5,fallDamage:120,chainRadius:6,
    playerDamageMul:0.55,effect:'explode'},
  crystal:{hp:50,fallRadius:6,fallDamage:140,chainRadius:7,
    playerDamageMul:0.55,effect:'explode'},
  cover:{hp:90,fallRadius:0,fallDamage:0,chainRadius:0,
    playerDamageMul:0,effect:'remove-cover'},
  hanging:{hp:30,fallRadius:5,fallDamage:130,chainRadius:0,
    playerDamageMul:0.5,effect:'drop-aoe'},
  switch:{hp:25,fallRadius:0,fallDamage:0,chainRadius:0,
    playerDamageMul:0,effect:'trigger'},
};
export interface DestructibleOptions{
  kind?:DestructibleKind;y?:number;fallRadius?:number;
  fallDamage?:number;chainRadius?:number;playerDamageMul?:number;
  linkedId?:string;
}
export const makeDestructible=(id:string,x:number,z:number,
  hp?:number,opts:DestructibleOptions={}):DestructibleState=>{
  const kind=opts.kind??'pillar';
  const def=DESTRUCTIBLE_DEFAULTS[kind];
  const maxHp=hp??def.hp;
  return{id,hp:maxHp,maxHp,fallen:false,x,z,kind,effect:def.effect,
    y:opts.y??0,
    fallRadius:opts.fallRadius??def.fallRadius,
    fallDamage:opts.fallDamage??def.fallDamage,
    chainRadius:opts.chainRadius??def.chainRadius,
    playerDamageMul:opts.playerDamageMul??def.playerDamageMul,
    linkedId:opts.linkedId};
};
export const isExplosive=(d:DestructibleState)=>
  d.kind==='barrel'||d.kind==='crystal';
/** Apply damage; returns 'fallen' exactly once, when it comes down. */
export function damageDestructible(d:DestructibleState,
  amount:number):'hit'|'fallen'|'already-down'{
  if(d.fallen)return 'already-down';
  d.hp-=amount;
  if(d.hp<=0){d.fallen=true;return 'fallen'}
  return 'hit';
}
/** Fall/explosion AoE: full damage at the centre, tapering to 25% at
 *  the edge. Cover/switch (radius 0) never deal AoE. */
export function fallDamageAt(d:DestructibleState,dist:number):number{
  if(d.fallRadius<=0||dist>d.fallRadius)return 0;
  return Math.round(d.fallDamage*(1-0.75*dist/d.fallRadius));
}
export const explosionDamageAt=fallDamageAt;
/** What the player takes for standing at `dist` when it goes off —
 *  Game integration: apply through shield like other env damage. */
export const playerDamageAt=(d:DestructibleState,dist:number)=>
  Math.round(fallDamageAt(d,dist)*d.playerDamageMul);

/** Chain reaction, breadth-first in detonation order (excluding the
 *  source, which the caller has already felled): an explosive triggers
 *  every not-yet-fallen explosive within its chainRadius, and any prop
 *  fires its linkedId target. Pillars/cover never chain-detonate, so a
 *  blast beside a mushroom stem can't soft-lock a section by felling
 *  scenery the route depends on. Pure: does not mutate states. */
export function chainReaction(all:readonly DestructibleState[],
    sourceId:string):DestructibleState[]{
  const byId=new Map(all.map(d=>[d.id,d]));
  const source=byId.get(sourceId);
  if(!source)return [];
  const out:DestructibleState[]=[];
  const seen=new Set<string>([sourceId]);
  const queue:DestructibleState[]=[source];
  while(queue.length){
    const cur=queue.shift()!;
    const targets:DestructibleState[]=[];
    if(cur.linkedId){
      const linked=byId.get(cur.linkedId);
      if(linked&&!linked.fallen&&!seen.has(linked.id))
        targets.push(linked);
    }
    if(isExplosive(cur)&&cur.chainRadius>0){
      for(const d of all){
        if(seen.has(d.id)||d.fallen||!isExplosive(d))continue;
        if(Math.hypot(d.x-cur.x,d.z-cur.z)<=cur.chainRadius)
          targets.push(d);
      }
      targets.sort((a,b)=>
        Math.hypot(a.x-cur.x,a.z-cur.z)-Math.hypot(b.x-cur.x,b.z-cur.z));
    }
    for(const t of targets){
      if(seen.has(t.id))continue;
      seen.add(t.id);out.push(t);queue.push(t);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pickups (0.10 Pass 5): health/ammo/coin/matter pads in arenas + linear
// sections. Pure state + collection rule; builders render them instanced
// and expose collectPickups(pos,tSec) on BuiltWorld for Game to apply
// (health→player.health, ammo→reserve/mag, coin→run coins, matter→
// player.matter). Respawn keeps arena fights stocked without farming a
// single pad faster than respawnSec.
// ---------------------------------------------------------------------------
export type PickupKind='health'|'ammo'|'coin'|'matter';
export interface PickupState{
  id:string;kind:PickupKind;
  x:number;y:number;z:number;
  amount:number;radius:number;respawnSec:number;
  /** match-time seconds when collected; null = available. */
  takenAt:number|null;
}
export const PICKUP_DEFS:Record<PickupKind,
  {amount:number;radius:number;respawnSec:number}>={
  health:{amount:40,radius:1.6,respawnSec:25},
  ammo:{amount:1,radius:1.6,respawnSec:20}, // 1 = one full mag refill
  coin:{amount:25,radius:1.8,respawnSec:35},
  matter:{amount:50,radius:1.6,respawnSec:30},
};
export const makePickup=(id:string,kind:PickupKind,
  x:number,y:number,z:number):PickupState=>{
  const def=PICKUP_DEFS[kind];
  return{id,kind,x,y,z,amount:def.amount,radius:def.radius,
    respawnSec:def.respawnSec,takenAt:null};
};
export const pickupAvailable=(p:PickupState,tSec:number)=>
  p.takenAt===null||tSec-p.takenAt>=p.respawnSec;
/** Collect every available pickup within radius (horizontal; feet may
 *  be up to 2.2m below/above the pad so deck pickups need standing on
 *  the deck, ground pickups don't trigger from a bridge overhead).
 *  Mutates takenAt, returns what was collected this call. */
export function collectPickups(pickups:readonly PickupState[],
    pos:{x:number;y:number;z:number},tSec:number):PickupState[]{
  const got:PickupState[]=[];
  for(const p of pickups){
    if(!pickupAvailable(p,tSec))continue;
    if(Math.abs(pos.y-p.y)>2.2)continue;
    if(Math.hypot(pos.x-p.x,pos.z-p.z)>p.radius)continue;
    p.takenAt=tSec;got.push(p);
  }
  return got;
}
