/** 0.24.16 geometry rebuild — Chris Dec 26: "rebuild all 6 level
 *  layouts to match the sheets". 0.24.15 implemented SEC-1..4
 *  tasks/flow/gates/relics/bosses; the FOOTPRINTS were still the
 *  old ~42 m wide straight south→north corridors, which is what
 *  Chris saw in the editor. This module is the sheet geometry as
 *  data: per chapter a shaped footprint (S-curve district, lake
 *  basin, loop around the Elder, maze/flank, crossing X bridges,
 *  ring), a main route that visibly curves/loops/crosses through
 *  the existing section anchors, flank routes that rejoin before
 *  their divider gate, shaped walls (arcs/ellipses/maze segments),
 *  elevated bridges, landmark beacons and SEC zone plates.
 *
 *  Canon preserved: section waypoints/checkpoints/placements,
 *  monument interiors, Chris's Ch.1 authored district anchors and
 *  Ch.4 59-item placement are NOT moved — routes/walls/terrain
 *  reshape around them (see docs/GEOMETRY-REBUILD-0.24.16.md).
 *  map.ts builds this layer; levels.ts takes route+bounds from
 *  here so data, map, tests and layout evidence cannot drift. */

export interface GeoPoint{x:number;z:number;y:number}
export interface GeoWall{
  ax:number;az:number;bx:number;bz:number;
  /** Wall height (m). >=2.2 reads as a shaped boundary, 1.1-1.6 cover. */
  h:number;label:string;
}
export interface GeoBridge{
  id:string;label:string;width:number;
  /** Polyline with deck-top y per point; ends step down to ground
   *  (or to the deck they join) in <=0.8 m rises per sample. */
  points:GeoPoint[];
  /** No-relic / on-foot fallback that crosses the same gap. */
  fallback:string;
}
export interface GeoFlank{
  id:string;label:string;points:GeoPoint[];
  /** True when the flank is a closed loop returning to its entry. */
  loop?:boolean;
}
export interface GeoZone{
  sec:string;label:string;cx:number;cz:number;w:number;d:number;
  color:string;
}
export interface GeoLandmark{label:string;x:number;z:number;y:number}
export interface ChapterGeometry{
  chapter:number;
  shape:'s-curve'|'lake-basin'|'loop'|'maze-flank'
    |'crossing-bridges'|'ring';
  shapeLabel:string;
  bounds:{minX:number;maxX:number;minZ:number;maxZ:number};
  route:GeoPoint[];
  flanks:GeoFlank[];
  walls:GeoWall[];
  bridges:GeoBridge[];
  zones:GeoZone[];
  landmarks:GeoLandmark[];
}

const p=(x:number,z:number,y=0):GeoPoint=>({x,z,y});
const wall=(ax:number,az:number,bx:number,bz:number,h:number,
  label:string):GeoWall=>({ax,az,bx,bz,h,label});
const polyWalls=(pts:[number,number][],h:number,label:string):GeoWall[]=>{
  const out:GeoWall[]=[];
  for(let i=1;i<pts.length;i++)
    out.push(wall(pts[i-1]![0],pts[i-1]![1],pts[i]![0],pts[i]![1],h,label));
  return out;
};
/** Ellipse arc walls (chord segments). Angles in degrees, point =
 *  (cx+rx*cos, cz+rz*sin); +z is south, so 90 = south edge,
 *  -90/270 = north edge. Gaps are [startDeg,endDeg] ranges skipped
 *  (entries/exits/bridge crossings) — the wall never seals a route. */
export function ellipseWalls(cx:number,cz:number,rx:number,rz:number,
    h:number,label:string,gaps:[number,number][]=[]):GeoWall[]{
  const out:GeoWall[]=[];const step=9;
  const inGap=(deg:number)=>gaps.some(([a,b])=>{
    const d=((deg%360)+360)%360;
    const ga=((a%360)+360)%360,gb=((b%360)+360)%360;
    return ga<=gb?d>=ga&&d<=gb:d>=ga||d<=gb;
  });
  for(let deg=0;deg<360;deg+=step){
    if(inGap(deg+step/2))continue;
    const a=deg*Math.PI/180,b=(deg+step)*Math.PI/180;
    out.push(wall(cx+rx*Math.cos(a),cz+rz*Math.sin(a),
      cx+rx*Math.cos(b),cz+rz*Math.sin(b),h,label));
  }
  return out;
}
/** Ellipse route points (for loop/ring routes + evidence). */
export function ellipsePoints(cx:number,cz:number,rx:number,rz:number,
    fromDeg:number,toDeg:number,n:number,y=0):GeoPoint[]{
  const out:GeoPoint[]=[];
  for(let i=0;i<=n;i++){
    const deg=fromDeg+(toDeg-fromDeg)*i/n,a=deg*Math.PI/180;
    out.push(p(cx+rx*Math.cos(a),cz+rz*Math.sin(a),y));
  }
  return out;
}

const WIDE={minX:-36,maxX:36,minZ:-74,maxZ:62};

export const GEOMETRY_BY_CHAPTER:Record<number,ChapterGeometry>={
  // ---------------------------------------------------------------- Ch.1
  1:{chapter:1,shape:'s-curve',
    shapeLabel:'S-curve winding district: Gear Yard → portcullis → '
      +'Gear Lift → Pendulum Bridge → Bell Chamber → Warden '
      +'stairs/clocktower, east Gearworks, north-rim approach',
    // Chris authored district bounds (0.24.13) — unchanged.
    bounds:{minX:-92,maxX:68,minZ:-106,maxZ:68},
    route:[p(0,58),p(-18,52),p(-24,44),p(-18,38),p(-6,36),p(14,40),p(22,38),p(24,30),p(12,28.5),p(-6,29),
      p(0,30),p(0,16),p(0,4),p(0,-2,4.2),p(0,-9,4.2),p(0,-17,4.2),
      p(6,-17,8.4),p(0,-21,8.4),p(0,-31),p(6,-36,3.4),p(6,-40,3.4),
      p(24,-36),p(34.2,-40),p(34,-44),p(36,-50),p(48.7,-51.6),
      p(51,-81),p(53.4,-102),p(48.6,-98.1),p(42.8,-93.6),p(35.7,-88.8),
      p(29.8,-85.2),p(25,-82.9),p(18.9,-80.4),p(12.7,-78.4),
      p(7.9,-76.5),p(2.7,-73.3),p(-1.8,-70.3),p(-3.4,-70,0.8)],
    flanks:[
      {id:'ch1-west-wing-loop',label:'West wing loop (authored '
        +'shrines, returns to the tower door)',loop:true,
       points:[p(0,30),p(-18,28),p(-38,27),p(-50,28),p(-53,7),
         p(-53,-12),p(-42,-24),p(-30,-18),p(-24,2),p(-24,20),
         p(-8,29),p(0,30)]},
      {id:'ch1-east-yard-loop',label:'East yard loop to the '
        +'portcullis gate',loop:false,
       points:[p(14,40),p(30,44),p(34,38),p(26,34),p(23,33),p(0,30)]},
      {id:'ch1-gearworks-flank',label:'Gearworks south flank',
       points:[p(24,-36),p(30,-40),p(34,-45),p(30,-52),p(40,-56),p(48.7,-51.6)]},
    ],
    walls:[
      ...polyWalls([[-30,60],[-30,48],[-24,38]],2.6,'Gear Yard west curve'),
      ...polyWalls([[26,60],[30,48],[26,38]],2.6,'Gear Yard east curve'),
      ...polyWalls([[24,-42],[26,-50],[22,-56]],2.6,'Gearworks west S-wall'),
      ...polyWalls([[60,-32],[63,-45],[59,-57]],2.6,'Gearworks east rim'),
      ...polyWalls([[-20,-52],[-24,-64],[-18,-76]],2.6,'North-rim west curve'),
      ...polyWalls([[-16,-28],[-20,-38],[-15,-47]],2.6,'Warden stairs west curve'),
      ...polyWalls([[16,-30],[18,-36],[16,-42]],2.6,'Warden stairs east curve'),
    ],
    bridges:[
      {id:'ch1-yard-gear-bridge',label:'Gear Yard east gear-bridge',
       width:3.4,fallback:'Yard floor + east loop on foot',
       points:[p(16,54,0),p(22,50,1.6),p(26,44,3.2),p(24,37,3.2),
         p(20,32,1.6),p(15,30,0)]},
    ],
    zones:[
      {sec:'SEC-1',label:'Gear Yard',cx:-2,cz:47,w:64,d:30,color:'#ffc440'},
      {sec:'SEC-2/3',label:'Gear Lift · Pendulum Bridge',cx:0,cz:2,w:30,d:56,color:'#22d3ee'},
      {sec:'SEC-4',label:'Bell Chamber · Warden Stairs',cx:4,cz:-34,w:36,d:26,color:'#ff2d95'},
      {sec:'POST',label:'Crooked Gearworks · North Rim',cx:34,cz:-62,w:64,d:66,color:'#a855f7'},
      {sec:'WEST',label:'Authored west wing',cx:-53,cz:-10,w:22,d:134,color:'#a855f7'},
      {sec:'EAST',label:'Authored east wing',cx:48,cz:-19,w:32,d:100,color:'#22d3ee'},
    ],
    landmarks:[
      {label:'Gearheart Clocktower',x:0,z:-21,y:13},
      {label:'Gear Yard portcullis',x:23,z:33,y:6},
      {label:'Warden Stairs',x:6,z:-40,y:6},
      {label:'North-rim Queen effigy',x:-1,z:-70,y:8},
    ]},
  // ---------------------------------------------------------------- Ch.2
  2:{chapter:2,shape:'lake-basin',
    shapeLabel:'Wide lake basin + waterfall climb: Glyph Causeway '
      +'→ Codefall Lake (shards in/around lake) → de-rez platform '
      +'climb up Matrix Waterfall → Summit Spire',
    bounds:{...WIDE},
    route:[p(0,58),p(-16,50),p(7,40),p(7,36),p(-2,33),p(-24,26),
      p(-28,14),p(-18,6),p(0,8,-0.9),p(18,2),p(10,-4),p(0,-2,-0.9),
      p(-8,-6,1.4),p(6,-8,5),p(-6,-10,8.6),p(0,-14,11),p(0,-24),
      p(8,-32),p(-6,-36,3.4),p(-6,-40,3.4),p(-18,-48),p(0,-52),
      p(-14,-58),p(0,-64,0.8),p(0,-68,0.8)],
    flanks:[
      {id:'ch2-east-causeway',label:'East causeway + shore loop',
       points:[p(0,8),p(18,14),p(28,8),p(30,-4),p(18,-8),p(6,-8,5)]},
      {id:'ch2-west-shore',label:'West shore loop to the climb base',
       points:[p(-24,26),p(-32,12),p(-30,-2),p(-18,-6),p(-8,-6,1.4)]},
      {id:'ch2-spire-west',label:'Spire west approach',
       points:[p(-6,-40),p(-15,-46),p(-12,-56),p(0,-64)]},
    ],
    walls:[
      ...polyWalls([[-26,60],[-22,47],[-27,37]],2.6,'Causeway west curve'),
      ...polyWalls([[26,60],[29,47],[24,37]],2.6,'Causeway east curve'),
      // Basin rim: gaps at SW entry (~125°), north climb (~270°),
      // east bridge landing (~0°) and west bridge landing (~180°).
      ...ellipseWalls(0,8,31,21,3.4,'Codefall Lake basin rim',
        [[78,102],[112,140],[255,285],[-14,14],[166,194]]),
      ...ellipseWalls(0,-60,21,15,2.6,'Summit Spire ring',
        [[55,95]]),
    ],
    bridges:[
      {id:'ch2-east-lake-bridge',label:'East lake bridge',
       width:3.4,fallback:'East causeway + wade the lake',
       points:[p(16,22,0),p(24,17,1.6),p(28,10,2.6),p(28,0,2.6),
         p(22,-7,1.2),p(16,-9,0)]},
      {id:'ch2-west-lake-bridge',label:'West lake bridge',
       width:3.4,fallback:'West shore + wade the lake',
       points:[p(-16,22,0),p(-24,17,1.6),p(-28,10,2.6),p(-28,0,2.6),
         p(-22,-7,1.2),p(-16,-9,0)]},
    ],
    zones:[
      {sec:'SEC-1',label:'Glyph Causeway',cx:0,cz:47,w:62,d:28,color:'#22d3ee'},
      {sec:'SEC-2',label:'Codefall Lake basin',cx:0,cz:8,w:66,d:42,color:'#38bdf8'},
      {sec:'SEC-3',label:'De-Rez Waterfall Climb',cx:0,cz:-14,w:44,d:20,color:'#a855f7'},
      {sec:'SEC-4',label:'Summit Spire',cx:0,cz:-56,w:52,d:34,color:'#ff2d95'},
    ],
    landmarks:[
      {label:'Matrix Waterfall of Code',x:0,z:-9,y:15},
      {label:'Summit Spire',x:0,z:-14,y:13},
      {label:'Codefall Lake',x:0,z:8,y:5},
      {label:'Null Gate',x:-6,z:-40,y:7},
    ]},
  // ---------------------------------------------------------------- Ch.3
  3:{chapter:3,shape:'loop',
    shapeLabel:'Loop around the Hollow Elder: Fern Hollow → spiral '
      +'root ramp inside Elder → canopy bridges (east+west ring) '
      +'→ Mother Grove',
    bounds:{...WIDE},
    route:[p(0,58),p(-18,50),p(-7,40),p(-7,36),p(12,42),p(22,34),
      p(26,22),p(18,10),p(0,6),p(7,4,2.4),p(0,-6,5.6),p(-5,2,8),
      p(0,-13,8),p(0,-18,8),p(0,-26,2),p(7,-36,3.4),p(7,-40,3.4),
      p(20,-48),p(14,-60),p(0,-64,0.8),p(0,-68,0.8)],
    flanks:[
      {id:'ch3-canopy-east',label:'East canopy bridge (ring half)',
       loop:true,
       points:[p(0,-18,8),p(14,-14,7.2),p(24,-4,6.2),p(27,10,4.6),
         p(21,22,2.4),p(8,27,0.8),p(0,26,0)]},
      {id:'ch3-canopy-west',label:'West canopy bridge (ring half)',
       loop:true,
       points:[p(0,-18,8),p(-14,-14,7.2),p(-24,-4,6.2),p(-27,10,4.6),
         p(-21,22,2.4),p(-8,27,0.8),p(0,26,0)]},
      {id:'ch3-fern-west',label:'Fern Hollow west root loop',
       points:[p(-7,36),p(-20,44),p(-26,36),p(-18,33),p(-7,36)]},
      {id:'ch3-grove-west',label:'Mother Grove west approach',
       points:[p(7,-40),p(16,-44),p(14,-50),p(-8,-54),p(0,-64)]},
    ],
    walls:[
      ...polyWalls([[-28,60],[-30,45],[-23,35]],2.6,'Fern Hollow west curve'),
      ...polyWalls([[28,60],[30,46],[25,38]],2.6,'Fern Hollow east curve'),
      // Root ring around the Elder: gaps south door (90°), east
      // entry (~35°), north root-bridge exit (270°).
      ...ellipseWalls(0,0,31,25,3.6,'Hollow Elder root ring',
        [[78,102],[22,48],[258,282]]),
      ...ellipseWalls(0,-60,21,15,2.6,'Mother Grove ring',
        [[35,75]]),
    ],
    bridges:[
      {id:'ch3-canopy-bridge-east',label:'East canopy bridge',
       width:3.2,fallback:'Ground ring around the Elder trunk',
       points:[p(0,-18,8),p(8,-16,7.6),p(16,-12,7),p(23,-5,6.2),
         p(27,4,5.2),p(27,13,4),p(22,21,2.4),p(14,26,0.8),p(6,27,0)]},
      {id:'ch3-canopy-bridge-west',label:'West canopy bridge',
       width:3.2,fallback:'Ground ring around the Elder trunk',
       points:[p(0,-18,8),p(-8,-16,7.6),p(-16,-12,7),p(-23,-5,6.2),
         p(-27,4,5.2),p(-27,13,4),p(-22,21,2.4),p(-14,26,0.8),
         p(-6,27,0)]},
    ],
    zones:[
      {sec:'SEC-1',label:'Fern Hollow',cx:0,cz:47,w:62,d:28,color:'#78ffaa'},
      {sec:'SEC-2/3',label:'Hollow Elder loop · Canopy Bridges',cx:0,cz:2,w:66,d:56,color:'#22c55e'},
      {sec:'SEC-4',label:'Mother Grove',cx:0,cz:-56,w:52,d:34,color:'#ffc440'},
    ],
    landmarks:[
      {label:'Hollow Elder tree',x:0,z:2,y:16},
      {label:'Heart-Spore',x:0,z:-18,y:10},
      {label:'Mother Mushroom Grove',x:0,z:-64,y:9},
      {label:'Spore Geyser',x:24,z:-4,y:7},
    ]},
  // ---------------------------------------------------------------- Ch.4
  4:{chapter:4,shape:'maze-flank',
    shapeLabel:'Maze/flank: Hall of Doors riddle → Mushroom Forest '
      +'(west wing) → Tea River flank behind teacup cover → Mad '
      +'Tea Party → drawbridge winch → castle/Alice cage. Chris '
      +'59-item canon preserved exactly; east maze wing added '
      +'around it, nothing moved.',
    bounds:{minX:-32,maxX:34,minZ:-74,maxZ:65},
    route:[p(6,62),p(15,49),p(12,40),p(-8,44),p(-22,52),p(-22,60),
      p(-22,24,2.6),p(-22,20),p(9,29),p(0,21),p(18,24),p(24,14),
      p(18,4),p(7,7),p(7,-6),p(0,-24),p(0,-32),p(0,-40),p(0,-48),
      p(0,-58),p(0,-64,0.8),p(0,-68,0.8)],
    flanks:[
      {id:'ch4-hall-east-maze',label:'Hall east maze loop',loop:true,
       points:[p(12,40),p(26,44),p(28,54),p(18,60),p(6,62)]},
      {id:'ch4-tea-west-flank',label:'Tea River west flank behind '
        +'the banquet/teacup cover',
       points:[p(0,21),p(-8,14),p(-9,4),p(-12,-12),p(0,-24)]},
      {id:'ch4-castle-east-outer',label:'Castle east outer lane '
        +'(exploration loop; cage still through the gate)',loop:true,
       points:[p(2,-23),p(16,-26),p(24,-32),p(27,-48),p(22,-64),
         p(16,-68),p(24,-54),p(26,-38),p(16,-27),p(2,-23)]},
      // 0.24.25 Tree Path: east tea loop around the maze wall,
      // using the widened strip between maze and forest edge.
      // Rejoins the route at (24,14) before the z6 divider, so it
      // can never bypass a closed gate.
      {id:'ch4-tea-east-loop',label:'Tea east forest loop '
        +'(around the maze wall, rejoins before the divider)',
       points:[p(18,24),p(25,30),p(31,26),p(31,12),p(24,14)]},
    ],
    walls:[
      // East hall maze (canon items west/centre untouched).
      // 0.24.25 widened: cross-wall mouth +2 m, inner wall moved
      // east/shortened so the start→hall funnel is a combat space,
      // not a pinch (anchors/placements unmoved).
      ...polyWalls([[24,62],[24,50]],3,'Hall maze east wall'),
      ...polyWalls([[22,44],[30,44]],3,'Hall maze cross wall'),
      ...polyWalls([[30,52],[30,38]],3,'Hall maze outer wall'),
      ...polyWalls([[16,58],[16,53]],3,'Hall maze inner wall'),
      // East tea maze (0.24.25: cross mouth +2 m, SE wall eased
      // east so the tea fight's east flank is a real lane).
      ...polyWalls([[27,28],[27,16]],3,'Tea maze east wall'),
      ...polyWalls([[22,10],[29,10]],3,'Tea maze cross wall'),
      ...polyWalls([[30,2],[26,-12]],3,'Tea maze south-east wall'),
      // West tea flank partitions (west of canon banquet x-3).
      // 0.24.25: north end shortened z24→20, opening the flank
      // entry from the mushroom deck side.
      ...polyWalls([[-21.5,20],[-21.5,9]],2.6,'Tea west flank wall'),
      ...polyWalls([[-20,-3],[-14,-16]],2.6,'Tea west flank south wall'),
      // Castle east outer lane boundary.
      ...polyWalls([[22,-22],[29,-34],[29,-54],[23,-68]],3.2,
        'Castle east outer wall'),
    ],
    bridges:[
      {id:'ch4-hall-balcony',label:'Hall east balcony bridge',
       width:3.2,fallback:'Hall floor maze on foot',
       points:[p(16,61,0),p(23,56,1.6),p(27,49,2.6),p(27,42,2.6),
         p(21,38,1.2),p(15,37,0)]},
      {id:'ch4-teacup-bridge',label:'Teacup-cover east bridge',
       width:3.2,fallback:'Wade the Tea River / teacup cover lane',
       points:[p(14,26,0),p(21,21,1.4),p(25,14,2.2),p(21,6,2.2),
         p(14,1,1),p(9,0,0)]},
    ],
    zones:[
      {sec:'SEC-1',label:'Hall of Doors + east maze',cx:4,cz:51,w:62,d:27,color:'#a855f7'},
      {sec:'SEC-2',label:'Mushroom Forest west wing',cx:-20,cz:22,w:28,d:44,color:'#22c55e'},
      {sec:'SEC-3',label:'Mad Tea Party · Tea River flank',cx:6,cz:4,w:56,d:40,color:'#ff2d95'},
      {sec:'SEC-4',label:'Red Queen Castle',cx:4,cz:-52,w:56,d:44,color:'#e11d48'},
    ],
    landmarks:[
      {label:'Hall of Doors',x:12,z:40,y:7},
      {label:'Mad Tea Party',x:7,z:7,y:7},
      {label:'Drawbridge Winch',x:0,z:-28,y:6},
      {label:"Red Queen's Gothic Castle",x:0,z:-56,y:14},
      {label:"Alice's Cage",x:0,z:-64,y:9},
    ]},
  // ---------------------------------------------------------------- Ch.5
  5:{chapter:5,shape:'crossing-bridges',
    shapeLabel:'Crossing woven thread bridges over the chasm (X): '
      +'Atelier Gardens → Anchor Shards → crossing bridges → '
      +'Shuttle Rail ride → Loom-Heart cathedral',
    bounds:{...WIDE},
    route:[p(0,58),p(-16,50),p(6,40),p(6,36),p(2,32),p(-14,28),p(-28,20),
      p(-18,12),p(0,12),p(18,16),p(26,6),p(12,2),p(8,2,5),p(0,0,5),
      p(0,-10,5),p(0,-19,5),p(0,-28),p(16,-32),p(-6,-36,3.4),
      p(-6,-40,3.4),p(-18,-48),p(0,-52),p(14,-58),p(0,-64,0.8),
      p(0,-68,0.8)],
    flanks:[
      {id:'ch5-bridge-a',label:'Thread bridge A (NW→SE)',
       points:[p(-28,24),p(-18,19,2.4),p(0,14,3.2),p(18,7,2.4),
         p(28,0)]},
      {id:'ch5-bridge-b',label:'Thread bridge B (NE→SW, over A)',
       points:[p(-20,30),p(0,27),p(20,26),p(28,24),p(18,18,2.4),p(0,12,4),p(-18,5,2.4),
         p(-28,0),p(-20,-2),p(-14,8)]},
      {id:'ch5-gallery-east',label:'Echo Gallery east bridge loop',
       points:[p(0,-28),p(6,-29.5),p(18,-30),p(27,-36),p(16,-44),p(-6,-40)]},
      {id:'ch5-heart-west',label:'Loom-Heart west approach',
       points:[p(-6,-40),p(-15,-46),p(-10,-56),p(0,-64)]},
    ],
    walls:[
      ...polyWalls([[-28,60],[-30,45],[-23,35]],2.6,'Atelier west curve'),
      ...polyWalls([[28,60],[30,45],[24,35]],2.6,'Atelier east curve'),
      // Chasm rim arcs east/west (bridges cross between them).
      ...ellipseWalls(0,12,32,15,2.8,'Anchor Shards chasm rim',
        [[65,115],[245,295]]),
      ...ellipseWalls(0,-60,21,15,2.8,'Loom-Heart cathedral ring',
        [[45,85]]),
    ],
    bridges:[
      {id:'ch5-thread-bridge-a',label:'Woven thread bridge A',
       width:3.4,fallback:'Chasm trench floor + side steps',
       points:[p(-29,25,0),p(-22,21,1.6),p(-12,17,2.6),p(0,14,3.2),
         p(12,10,2.6),p(22,5,1.6),p(29,-1,0)]},
      {id:'ch5-thread-bridge-b',label:'Woven thread bridge B (over A)',
       width:3.4,fallback:'Chasm trench floor + side steps',
       points:[p(29,25,0),p(22,20,1.8),p(12,15,3),p(0,12,4),
         p(-12,7,3),p(-22,3,1.8),p(-29,-1,0)]},
      {id:'ch5-gallery-bridge',label:'Echo Gallery east bridge',
       width:3.2,fallback:'Gallery floor + deck stairs',
       points:[p(6,-27,0),p(17,-28,1.8),p(27,-32,3.2),p(26,-39,3.2),
         p(18,-44,1.4),p(10,-45,0)]},
    ],
    zones:[
      {sec:'SEC-1',label:'Atelier Gardens',cx:0,cz:47,w:62,d:28,color:'#ff9fd2'},
      {sec:'SEC-2',label:'Thread Bridges X · Anchor Shards Chasm',cx:0,cz:12,w:66,d:34,color:'#22d3ee'},
      {sec:'SEC-3',label:'Shuttle Rail',cx:0,cz:-12,w:40,d:26,color:'#a855f7'},
      {sec:'SEC-4',label:'Loom-Heart Cathedral',cx:0,cz:-56,w:52,d:34,color:'#ff2d95'},
    ],
    landmarks:[
      {label:'Woven thread bridges (X)',x:0,z:12,y:7},
      {label:'Shuttle Rail',x:0,z:-10,y:9},
      {label:'Loom-Heart',x:0,z:-19,y:10},
      {label:'Loom-Heart Cathedral',x:0,z:-62,y:12},
    ]},
  // ---------------------------------------------------------------- Ch.6
  6:{chapter:6,shape:'ring',
    shapeLabel:'Ring: Shattered Approach → gravity columns climb '
      +'→ Broken Ring arena loop → Black Door monolith',
    bounds:{...WIDE},
    route:[p(0,58),p(16,50),p(6,40),p(6,36),p(2,32),p(-14,27),p(-26,22),
      p(-18,12),p(-8,10,2.6),p(6,6,4),p(-6,0,6.8),p(5,-8,9.6),
      p(0,-13,10.4),p(0,-24,2),p(16,-27),p(25,-34),p(16,-41),
      p(12,-40),p(-6,-40,3.4),p(-2,-48),p(-18,-56),p(0,-64,0.8),
      p(0,-68,0.8)],
    flanks:[
      {id:'ch6-ring-west',label:'Broken Ring west arc (closes the loop)',
       points:[p(0,-28),p(-16,-27),p(-25,-34),p(-20,-43),p(-6,-40,3.4)]},
      {id:'ch6-climb-east',label:'Gravity climb east shard bridge',
       points:[p(2,32),p(-2,28),p(18,22),p(26,10,2.6),p(20,0,5.2),p(8,-6,7.8)]},
      {id:'ch6-climb-west',label:'Gravity climb west shard bridge',
       points:[p(-18,20),p(-26,10,2.6),p(-20,0,5.2),p(-8,-6,7.8)]},
      {id:'ch6-door-east',label:'Black Door east ring approach',
       points:[p(-6,-40),p(-3,-46),p(-16,-50),p(8,-56),p(18,-60),p(0,-64)]},
    ],
    walls:[
      ...polyWalls([[-28,60],[-30,45],[-24,36]],2.6,'Approach west curve'),
      ...polyWalls([[28,60],[30,45],[24,36]],2.6,'Approach east curve'),
      // Broken Ring ellipse: gaps south entry (90°) + NW exit (~-119°).
      ...ellipseWalls(0,-36,29,10.5,3.4,'The Broken Ring',
        [[76,104],[-132,-86]]), // NW exit gap widened to the gate crossing
      // Black Door ring: gap SW entry (~133° in ellipse param).
      ...ellipseWalls(0,-60,22,15,3,'Black Door monolith ring',
        [[118,150]]),
    ],
    bridges:[
      {id:'ch6-shard-bridge-east',label:'East gravity shard bridge',
       width:3.2,fallback:'Gravity columns + shard platforms',
       points:[p(16,22,0),p(23,15,1.6),p(26,7,3),p(21,-1,5),
         p(13,-5,6.8),p(7,-7,7.8)]},
      {id:'ch6-shard-bridge-west',label:'West gravity shard bridge',
       width:3.2,fallback:'Gravity columns + shard platforms',
       points:[p(-16,22,0),p(-23,15,1.6),p(-26,7,3),p(-21,-1,5),
         p(-13,-5,6.8),p(-7,-7,7.8)]},
      {id:'ch6-ring-bridge',label:'Broken Ring east arc bridge',
       width:3.4,fallback:'Ring floor around the deck',
       points:[p(8,-26,0),p(18,-28,1.6),p(25,-34,2.8),p(21,-42,2.8),
         p(12,-45,1.2),p(5,-45,0)]},
    ],
    zones:[
      {sec:'SEC-1',label:'Shattered Approach',cx:0,cz:47,w:62,d:28,color:'#ff7a2d'},
      {sec:'SEC-2',label:'Gravity Climb',cx:0,cz:8,w:62,d:42,color:'#a855f7'},
      {sec:'SEC-3',label:'The Broken Ring',cx:0,cz:-36,w:62,d:24,color:'#e11d48'},
      {sec:'SEC-4',label:'The Black Door',cx:0,cz:-60,w:52,d:28,color:'#ff2d5f'},
    ],
    landmarks:[
      {label:'Gravity Columns',x:0,z:6,y:10},
      {label:'The Broken Ring',x:0,z:-36,y:8},
      {label:'Black Door',x:0,z:-64,y:14},
      {label:'The Black Door Monolith',x:0,z:-70,y:16},
    ]},
};

export const geometryForChapter=(chapter:number):ChapterGeometry=>{
  const g=GEOMETRY_BY_CHAPTER[chapter];
  if(!g)throw new Error(`no geometry for chapter ${chapter}`);
  return g;
};

export interface GeometryMetrics{
  routeLength:number;routeXExtent:number;routeZExtent:number;
  boundsWidth:number;boundsDepth:number;
  /** Sum of absolute heading changes (rad) — a straight corridor
   *  scores ~0; S-curves/loops/rings score several radians. */
  curvature:number;
  /** Largest |x| the route reaches (corridor spine stays <= ~8). */
  maxAbsRouteX:number;
  flankCount:number;wallCount:number;bridgeCount:number;
  maxBridgeY:number;
}
export function geometryMetrics(g:ChapterGeometry):GeometryMetrics{
  let len=0,curv=0,prevHeading:number|null=null;
  const xs=g.route.map(r=>r.x),zs=g.route.map(r=>r.z);
  for(let i=1;i<g.route.length;i++){
    const a=g.route[i-1]!,b=g.route[i]!;
    len+=Math.hypot(b.x-a.x,b.z-a.z);
    const heading=Math.atan2(b.x-a.x,-(b.z-a.z));
    if(prevHeading!==null){
      let d=Math.abs(heading-prevHeading)%(Math.PI*2);
      if(d>Math.PI)d=Math.PI*2-d;
      curv+=d;
    }
    prevHeading=heading;
  }
  return{routeLength:len,
    routeXExtent:Math.max(...xs)-Math.min(...xs),
    routeZExtent:Math.max(...zs)-Math.min(...zs),
    boundsWidth:g.bounds.maxX-g.bounds.minX,
    boundsDepth:g.bounds.maxZ-g.bounds.minZ,
    curvature:curv,
    maxAbsRouteX:Math.max(...xs.map(Math.abs)),
    flankCount:g.flanks.length,wallCount:g.walls.length,
    bridgeCount:g.bridges.length,
    maxBridgeY:Math.max(0,...g.bridges.flatMap(br=>
      br.points.map(pt=>pt.y)))};
}

/** Distance from a point to a polyline (route/flank clearance). */
export function distToPolyline(x:number,z:number,
    pts:readonly GeoPoint[]):number{
  let best=Infinity;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1]!,b=pts[i]!;
    const dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,
      ((x-a.x)*dx+(z-a.z)*dz)/((dx*dx+dz*dz)||1)));
    best=Math.min(best,Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t)));
  }
  return best;
}
export const distToWall=(x:number,z:number,w:GeoWall):number=>
  distToPolyline(x,z,[{x:w.ax,z:w.az,y:0},{x:w.bx,z:w.bz,y:0}]);
