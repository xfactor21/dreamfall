/** Halo "District" top-down layout language, incorporated Dec 14:
 *  a readable main spine A→B with branching side loops that rejoin,
 *  vertical connectors (stairs/ramps), and landmark finale. Loops give
 *  flank/retreat choices without losing linear direction: every branch
 *  rejoins the spine ahead, never behind a cleared gate. */
export interface TopoNode{id:string;x:number;z:number;y:number;kind:'spine'|'branch'|'loop'|'vertical'|'finale'}
export interface TopoEdge{from:string;to:string;kind:'spine'|'branch'|'rejoin'|'stairs'|'ramp'|'bridge'}
export interface LevelTopology{nodes:TopoNode[];edges:TopoEdge[]}
/** District pattern applied to a 135m level: 5 spine beats, a loop in
 *  sections 1/3/5, branch decks in 2/4, finale landmark north. */
export function districtTopology(mirror=1):LevelTopology{
 const n=(id:string,x:number,z:number,y:number,kind:TopoNode['kind']):TopoNode=>({id,x:x*mirror,z,y,kind});
 const nodes=[n('A',0,58,0,'spine'),n('s1',-6,36,0,'spine'),n('loop1',-16,28,0,'loop'),n('s2',2,24,0,'spine'),
  n('deck2',7,12,2.6,'vertical'),n('branch2',16,16,2.6,'branch'),n('s3',0,0,0,'spine'),n('loop3',-14,-12,0,'loop'),
  n('river',6,-14,0,'branch'),n('s4',0,-26,0,'spine'),n('deck4',6,-40,3.4,'vertical'),n('branch4',16,-34,0,'branch'),
  n('s5',0,-52,0,'spine'),n('loop5',-14,-60,0,'loop'),n('B',0,-68,0.8,'finale')];
 const e=(from:string,to:string,kind:TopoEdge['kind']):TopoEdge=>({from,to,kind});
 const edges=[e('A','s1','spine'),e('s1','loop1','branch'),e('loop1','s2','rejoin'),e('s1','s2','spine'),
  e('s2','deck2','stairs'),e('deck2','branch2','branch'),e('branch2','s3','ramp'),e('deck2','s3','bridge'),
  e('s3','loop3','branch'),e('loop3','s4','rejoin'),e('s3','river','branch'),e('river','s4','rejoin'),
  e('s4','deck4','stairs'),e('deck4','branch4','branch'),e('branch4','s5','rejoin'),e('deck4','s5','ramp'),
  e('s5','loop5','branch'),e('loop5','B','rejoin'),e('s5','B','spine')];
 return{nodes,edges};
}
/** Divider-gate z between a section and the next (map.ts builds the
 *  S-curve wall + energy gate there; it opens when the section
 *  completes). Single source of truth: level validation and the spawn
 *  audit use the same line the map builds, so a placement can never
 *  again sit north of its own section's closed gate — the 0.14 bug
 *  where every chapter's first clear section fielded an enemy behind
 *  the divider and could not be completed. North is -z: a section's
 *  placements must satisfy z > gateZBetween(section,next). */
export function gateZBetween(
  section:{waypoint:{z:number}},
  next:{checkpoint:{z:number}}):number{
  return (section.waypoint.z+next.checkpoint.z)/2;
}
export function topologyIsLinear(t:LevelTopology):boolean{
 const spine=t.nodes.filter(n=>n.kind==='spine'||n.kind==='finale');
 return spine.every((n,i)=>i===0||n.z<(spine[i-1]?.z??Infinity));
}
