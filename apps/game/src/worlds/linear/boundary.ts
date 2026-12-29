import {solid,type SolidBox} from '../physics';
import {distToPolyline,distToWall,type GeoPoint,type GeoWall}
  from './geometry';

/** 0.24.25 Wonderland Tree Path (Chris Dec 27 full-authority
 *  reshape, pitch: dreamfall-boundary-pitch-dec27 Ch.4 + shared
 *  system). Pure data/logic for the natural perimeter that replaces
 *  Ch.4's checker slab rectangle: 3 staggered rows of twisted
 *  trees / card topiary hedges / giant mushrooms / rose thickets
 *  (castle-garden ruins graduating in at the north end), real
 *  overlapping front-row colliders, soft pushback + glow inside
 *  2.5 m of the edge line, and the Game.ts bounds clamp demoted
 *  to a failsafe ~6 m outside the edge. map.ts renders this plan
 *  (instanced, back rows shadow-off); Game.ts applies pushback.
 *  Other chapters keep the slab perimeter untouched. */

export interface BoundsRect{minX:number;maxX:number;minZ:number;maxZ:number}

export const TREE_PATH={
  /** Front row centre offset outside the bounds edge line. Its
   *  colliders (3.3 m wide) reach 0.75 m inside the edge line, so
   *  the forest face is what the player bumps — never air. */
  frontOffset:0.9,
  midOffset:2.9,
  backOffset:4.9,
  /** Failsafe clamp distance outside the edge line (was ~0.4 m,
   *  felt before touching the slab). Back-row canopy overhangs it;
   *  normal play never reaches it through the front colliders. */
  clampOutside:6,
  /** Soft-guidance band inside the edge line. */
  pushbackBand:2.5,
  /** Peak steering acceleration (m/s^2) at the edge line. */
  pushbackAccel:17,
  frontSpacing:2.55,
  // 0.24.26 quality pass (Chris screenshots: crowded arch/forest):
  // front row spacing/colliders UNCHANGED (no-gap wall), mid/back
  // rows thinned ~20% so the wall reads as layered forest, not a
  // solid hedge of competing props.
  midSpacing:4.1,
  backSpacing:5.2,
  colliderSize:3.3,
  /** Same height standard as the 16 m divider walls: bounce pads
   *  launch ~12 m, so the forest wall must clear that or the
   *  perimeter (and every divider end) can be bounced over. The
   *  canopy layer fills the visual up to ~11-13 m. */
  colliderTop:16,
} as const;

export type PerimeterKind='tree'|'hedge'|'mushroom'|'rose'|'ruin';
export interface PerimeterProp{
  x:number;z:number;row:0|1|2;kind:PerimeterKind;
  /** Trunk/stem/column height (m); canopy sits on top. */
  height:number;
  canopyR:number;
  scale:number;ry:number;lean:number;
  /** Card suit for topiary hedges (alternates by index). */
  suit:'heart'|'spade';
  /** Inward facing angle (rad) for hedge suit cards. */
  faceRy:number;
  /** True in the castle-garden graduation zone (north end). */
  castleZone:boolean;
}

const rng=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;
  return seed/4294967296};

/** Walk a rectangle (expanded by offset) placing props at roughly
 *  `spacing` arclength with jitter. Corners get a prop each so the
 *  ring never opens at a turn. Deterministic per seed. */
function ringProps(b:BoundsRect,offset:number,spacing:number,
    row:0|1|2,seed:number,phase:number):PerimeterProp[]{
  const r=rng(seed);
  const minX=b.minX-offset,maxX=b.maxX+offset;
  const minZ=b.minZ-offset,maxZ=b.maxZ+offset;
  // Sides as [ax,az,bx,bz,inwardX,inwardZ], walked clockwise from
  // the SW corner: south edge eastward, east edge northward,
  // north edge westward, west edge southward.
  const sides:[number,number,number,number,number,number][]=[
    [minX,maxZ,maxX,maxZ,0,-1],
    [maxX,maxZ,maxX,minZ,-1,0],
    [maxX,minZ,minX,minZ,0,1],
    [minX,minZ,minX,maxZ,1,0],
  ];
  const out:PerimeterProp[]=[];
  let idx=0;
  for(const [ax,az,bx,bz,ix,iz] of sides){
    const len=Math.hypot(bx-ax,bz-az);
    const ux=(bx-ax)/len,uz=(bz-az)/len;
    // phase staggers each row against its neighbours; the corner
    // prop at t=0 is shared by construction (next side starts at
    // the same corner but phase>0 rows skip the duplicate).
    for(let d=row===0?0:phase;d<len-0.4;d+=spacing*(0.88+r()*0.24)){
      const jitter=(r()-0.5)*0.55;
      const x=ax+ux*d+ix*jitter,z=az+uz*d+iz*jitter;
      out.push(makeProp(x,z,row,idx++,r,ix,iz));
    }
  }
  return out;
}

function makeProp(x:number,z:number,row:0|1|2,idx:number,
    r:()=>number,ix:number,iz:number):PerimeterProp{
  // Castle-garden graduation: north of the moat line the forest
  // hands off to ruins + hedges (the Queen's grounds), so the
  // castle vista is framed by garden, not raw forest.
  const castleZone=z<-34;
  const pattern:PerimeterKind[]=castleZone
    ?['hedge','ruin','tree','hedge','ruin','mushroom']
    :['tree','hedge','tree','mushroom','tree','rose','tree','hedge'];
  const kind=pattern[idx%pattern.length]!;
  const rowScale=row===0?1:row===1?1.1:1.24; // 0.24.26: slimmer back rows
  const base=kind==='tree'?9.5+r()*3.2
    :kind==='hedge'?4.6+r()*1.4
    :kind==='mushroom'?4.8+r()*1.8
    :kind==='rose'?2.4+r()*0.9
    :6.5+r()*4.5; // ruin pillar, broken heights
  return{x,z,row,kind,
    height:base*rowScale,
    canopyR:(kind==='tree'?2.7+r()*1.0
      :kind==='hedge'?1.9+r()*0.5
      :kind==='mushroom'?2.1+r()*0.7
      :kind==='rose'?1.7+r()*0.5
      :1.5+r()*0.6)*rowScale,
    scale:(0.9+r()*0.25)*rowScale,
    ry:r()*Math.PI*2,
    lean:(r()-0.5)*0.16,
    suit:idx%2?'spade':'heart',
    faceRy:Math.atan2(ix,iz),
    castleZone};
}

export interface TreePathPlan{
  bounds:BoundsRect;
  props:PerimeterProp[];
  front:PerimeterProp[];
  /** Overlapping front-row colliders (the readable forest wall). */
  colliders:SolidBox[];
  clamp:BoundsRect;
}

export function treePathPlan(bounds:BoundsRect):TreePathPlan{
  const front=ringProps(bounds,TREE_PATH.frontOffset,
    TREE_PATH.frontSpacing,0,4025,0);
  const mid=ringProps(bounds,TREE_PATH.midOffset,
    TREE_PATH.midSpacing,1,4026,1.7);
  const back=ringProps(bounds,TREE_PATH.backOffset,
    TREE_PATH.backSpacing,2,4027,2.1);
  const colliders=front.map(p=>solid(p.x,p.z,
    TREE_PATH.colliderSize,TREE_PATH.colliderSize,
    -2,TREE_PATH.colliderTop,'wall'));
  const c=TREE_PATH.clampOutside;
  return{bounds,props:[...front,...mid,...back],front,colliders,
    clamp:{minX:bounds.minX-c,maxX:bounds.maxX+c,
      minZ:bounds.minZ-c,maxZ:bounds.maxZ+c}};
}

/** Largest arclength gap between neighbouring front-row centres
 *  along the ring (sorted by angle around the bounds centre is
 *  wrong for a rectangle, so this walks the same side order the
 *  generator used — props are already in ring order). */
export function maxFrontGap(plan:TreePathPlan):number{
  let best=0;
  const f=plan.front;
  for(let i=0;i<f.length;i++){
    const a=f[i]!,b=f[(i+1)%f.length]!;
    best=Math.max(best,Math.hypot(b.x-a.x,b.z-a.z));
  }
  return best;
}

/** Soft pushback inside the guidance band. Returns steering
 *  acceleration (m/s^2, inward) + 0..1 intensity for glow/audio.
 *  Zero beyond the band; full strength at/past the edge line.
 *  The north edge inside the castle footprint is suppressed —
 *  the castle walls are the boundary there and the boss arena
 *  (Queen z-70, bounds minZ-74) must not shove the player. */
export function treePathPushback(bounds:BoundsRect,x:number,z:number):
    {ax:number;az:number;intensity:number}{
  const band=TREE_PATH.pushbackBand,peak=TREE_PATH.pushbackAccel;
  const ease=(d:number)=>{
    const t=Math.max(0,Math.min(1,1-d/band));
    return t*t*(3-2*t); // smoothstep: gentle far, firm at edge
  };
  let ax=0,az=0,intensity=0;
  const dW=x-bounds.minX,dE=bounds.maxX-x;
  const dS=bounds.maxZ-z,dN=z-bounds.minZ;
  if(dW<band){const e=ease(dW);ax+=peak*e;intensity=Math.max(intensity,e)}
  if(dE<band){const e=ease(dE);ax-=peak*e;intensity=Math.max(intensity,e)}
  if(dS<band){const e=ease(dS);az-=peak*e;intensity=Math.max(intensity,e)}
  const inCastle=x>-16&&x<16&&z<-38;
  if(dN<band&&!inCastle){
    const e=ease(dN);az+=peak*e;intensity=Math.max(intensity,e);
  }
  return{ax,az,intensity};
}

// ---------------------------------------------------------------------
// Interior forest: twisted trees/mushrooms/hedges scattered through
// the widened combat spaces as real cover + flank-loop anchors.
// Placement is clearance-driven (route/flanks/anchors/walls/gates),
// never hand-waved: anything that would bury a spawn, narrow a gate
// gap or sit on the checker path is rejected by construction.
// ---------------------------------------------------------------------
export interface InteriorTree{
  x:number;z:number;kind:'tree'|'mushroom'|'hedge';
  height:number;canopyR:number;ry:number;lean:number;
  suit:'heart'|'spade';faceRy:number;
}
export interface InteriorClearance{
  route:readonly GeoPoint[];
  flanks:readonly (readonly GeoPoint[])[];
  bridges:readonly (readonly GeoPoint[])[];
  walls:readonly GeoWall[];
  /** Spawns/checkpoints/pickups/shrines (x,z). */
  anchors:readonly {x:number;z:number}[];
  /** Divider gate lines (z) — keep the gaps fully clear. */
  gateZs:readonly number[];
  bounds:BoundsRect;
}

export function interiorForest(c:InteriorClearance,
    target=26):InteriorTree[]{ // 0.24.26: 34→26, wider separation below
  const r=rng(24025);
  const out:InteriorTree[]=[];
  const b=c.bounds;
  const kinds:InteriorTree['kind'][]=
    ['tree','tree','mushroom','tree','hedge','tree','mushroom'];
  let guard=0;
  while(out.length<target&&guard++<target*240){ // 0.24.26 clearances reject more; search longer
    const x=b.minX+4.5+r()*(b.maxX-b.minX-9);
    const z=b.minZ+4.5+r()*(b.maxZ-b.minZ-9);
    // Castle interior/courtyard stays built architecture.
    if(z<-36&&x>-17&&x<17)continue;
    // Tea banquet + river strip and the moat band stay clear.
    if(x>-6.5&&x<2&&z>-14&&z<25)continue;
    if(z>-35&&z<-29&&x>-17&&x<17)continue;
    // Mushroom deck + hall balcony decks stay clear overhead.
    if(Math.abs(x+22)<9.5&&Math.abs(z-24)<7.5)continue;
    // 0.24.26: monumental focals breathe — no interior prop crowds
    // the Mushroom Arch (4.5,25), Castle Vista Arch (0,-18.5) or
    // the west-wing mushroom cluster (-27,-2) sightlines.
    if(Math.hypot(x-4.5,z-25)<11)continue;
    if(Math.hypot(x,z+18.5)<10)continue;
    if(Math.hypot(x+27,z+2)<9)continue;
    if(distToPolyline(x,z,c.route)<7.5)continue;
    if(c.flanks.some(f=>distToPolyline(x,z,f)<4.5))continue;
    if(c.bridges.some(f=>distToPolyline(x,z,f)<4))continue;
    if(c.walls.some(w=>distToWall(x,z,w)<3.2))continue;
    if(c.anchors.some(a=>Math.hypot(x-a.x,z-a.z)<6))continue;
    if(c.gateZs.some(gz=>Math.abs(z-gz)<3))continue;
    if(out.some(t=>Math.hypot(x-t.x,z-t.z)<9))continue;
    const idx=out.length;
    const kind=kinds[idx%kinds.length]!;
    out.push({x,z,kind,
      height:kind==='tree'?8.5+r()*3:kind==='mushroom'?4.6+r()*1.6:4.2+r()*1.2,
      canopyR:kind==='tree'?2.6+r()*0.9:kind==='mushroom'?2+r()*0.6:1.8+r()*0.4,
      ry:r()*Math.PI*2,lean:(r()-0.5)*0.14,
      suit:idx%2?'spade':'heart',faceRy:r()*Math.PI*2});
  }
  return out;
}
