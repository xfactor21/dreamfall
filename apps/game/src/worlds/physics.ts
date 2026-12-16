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
    [-16,-44,8,2.3],[17,-64,9,2.6]],
  burrow:[[-15,46,10,3.0],[16,28,9,2.6],[-17,6,10,3.4],[17,-18,9,2.9],
    [-16,-40,9,2.7],[16,-60,10,3.2],[-14,-72,8,2.4]],
  wonderland:[[-16,44,9,2.7],[16,26,9,3.0],[-17,4,10,2.6],[17,-20,9,3.1],
    [-16,-42,8,2.5],[16,-62,10,2.9]],
  weave:[[-16,44,9,2.4],[16,28,8,2.6],[-17,4,10,2.8],[17,-18,9,2.5],
    [-16,-42,8,2.7],[16,-62,10,2.4]],
  monolith:[[-16,44,9,2.8],[16,26,8,2.4],[-17,2,10,3.0],[17,-20,9,2.7],
    [-16,-44,8,2.5],[16,-64,10,2.9]],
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
// Destructibles (shoot the mushroom stem → cap falls on enemies).
// ---------------------------------------------------------------------------
export interface DestructibleState{
  id:string;hp:number;maxHp:number;fallen:boolean;
  x:number;z:number;fallRadius:number;fallDamage:number;
}
export const makeDestructible=(id:string,x:number,z:number,
  hp=70):DestructibleState=>({id,hp,maxHp:hp,fallen:false,x,z,
  fallRadius:6.5,fallDamage:150});
/** Apply damage; returns 'fallen' exactly once, when it comes down. */
export function damageDestructible(d:DestructibleState,
  amount:number):'hit'|'fallen'|'already-down'{
  if(d.fallen)return 'already-down';
  d.hp-=amount;
  if(d.hp<=0){d.fallen=true;return 'fallen'}
  return 'hit';
}
/** Fall AoE: full damage at the trunk, tapering to 25% at the edge. */
export function fallDamageAt(d:DestructibleState,dist:number):number{
  if(dist>d.fallRadius)return 0;
  return Math.round(d.fallDamage*(1-0.75*dist/d.fallRadius));
}
