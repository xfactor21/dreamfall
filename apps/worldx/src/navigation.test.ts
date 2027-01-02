import {describe,it,expect} from 'vitest';
import {analyzeNavigation} from './navigation';
import {createTerrain} from './terrain';
import {createWorld,identityTransform} from './worldSchema';

describe('WORLD.X navigation analysis',()=>{
 it('finds a walkable route between start and finish markers',()=>{
  const world=createWorld();
  world.entities=[
   {id:'start',name:'Start',kind:'start',transform:{...identityTransform(),x:-6},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish',transform:{...identityTransform(),x:6},visible:true,locked:false,color:'#65e5be',layer:'Markers'}
  ];
  const result=analyzeNavigation(world,2);
  expect(result.reachable).toBe(true);
  expect(result.path.length).toBeGreaterThanOrEqual(2);
  expect(result.pathDistance).toBeGreaterThan(0);
  expect(result.reachablePercent).toBeGreaterThan(0);
  expect(result.schema).toBe('worldx-navigation-grid/v4');
  expect(result.walkableMask).toHaveLength(result.columns*result.rows);
  expect(result.edgeMask).toHaveLength(result.columns*result.rows);
  expect(result.polygons.reduce((total,polygon)=>total+polygon.cellCount,0)).toBe(result.walkableCount);
  expect(result.polygons.every(polygon=>polygon.vertices.length===4&&polygon.maxCornerStep>=0)).toBe(true);
  expect(result.agentRadius).toBe(.35);
  expect(result.maxSlope).toBe(.9);
  expect(result.agentHeight).toBe(1.8);
  expect(result.maxStep).toBe(.45);
 });
 it('detects when a full-width barrier blocks the route',()=>{
  const world=createWorld();
  world.terrain=createTerrain(20,20,11);
  world.entities=[
   {id:'start',name:'Start',kind:'start',transform:{...identityTransform(),x:-5},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish',transform:{...identityTransform(),x:5},visible:true,locked:false,color:'#65e5be',layer:'Markers'},
   {id:'wall',name:'Wall',kind:'barrier',transform:{...identityTransform(),ry:Math.PI/2,sx:7,sz:.1},visible:true,locked:false,color:'#8b5cf6',layer:'Walls'}
  ];
  const result=analyzeNavigation(world,1,.4);
  expect(result.reachable).toBe(false);
  expect(result.issues).toContain('No walkable route connects the start and finish markers under the agent step and slope limits.');
 });
 it('bakes directed polygon adjacency across walkable regions',()=>{
  const world=createWorld(),terrain=createTerrain(12,12,7);world.terrain=terrain;
  world.entities=[
   {id:'start',name:'Start',kind:'start',transform:{...identityTransform(),x:-4},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish',transform:{...identityTransform(),x:4},visible:true,locked:false,color:'#65e5be',layer:'Markers'},
   {id:'obstacle',name:'Blockout obstacle',kind:'barrier',transform:{...identityTransform(),sx:1,sz:1},visible:true,locked:false,color:'#8b5cf6',layer:'Architecture'}
  ];
  const result=analyzeNavigation(world,2);
  expect(result.polygons.length).toBeGreaterThan(0);
  expect(result.polygons.every((polygon,index)=>polygon.id===index&&Array.isArray(polygon.neighbors))).toBe(true);
  expect(result.polygons.some(polygon=>polygon.neighbors.length>0)).toBe(true);
 });
 it('blocks explicitly marked mesh obstacles while leaving decorative meshes walkable',()=>{
  const world=createWorld();world.terrain=createTerrain(20,20,11);
  const markers=[
   {id:'start',name:'Start',kind:'start' as const,transform:{...identityTransform(),x:-5},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish' as const,transform:{...identityTransform(),x:5},visible:true,locked:false,color:'#65e5be',layer:'Markers'}
  ];
  const wall={id:'wall',name:'Wall',kind:'mesh' as const,transform:{...identityTransform(),ry:Math.PI/2,sx:7,sz:.1},visible:true,locked:false,color:'#8b5cf6',layer:'Architecture',source:{navObstacle:true}};
  world.entities=[...markers,{...wall,source:{navObstacle:false}}];
  expect(analyzeNavigation(world,1,.4).reachable).toBe(true);
  world.entities=[...markers,wall];
  expect(analyzeNavigation(world,1,.4).reachable).toBe(false);
 });
 it('reports missing start and finish markers without crashing',()=>{
  const result=analyzeNavigation(createWorld());
  expect(result.reachable).toBe(false);
  expect(result.issues).toContain('Add a start marker before navigation analysis.');
  expect(result.issues).toContain('Add a finish marker before navigation analysis.');
 });
 it('ignores hidden barriers and cover during reachability analysis',()=>{
  const world=createWorld();
  world.terrain=createTerrain(20,20,11);
  world.entities=[
   {id:'start',name:'Start',kind:'start',transform:{...identityTransform(),x:-5},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish',transform:{...identityTransform(),x:5},visible:true,locked:false,color:'#65e5be',layer:'Markers'},
   {id:'hidden-wall',name:'Hidden Wall',kind:'barrier',transform:{...identityTransform(),ry:Math.PI/2,sx:7,sz:.1},visible:false,locked:false,color:'#8b5cf6',layer:'Walls'},
   {id:'hidden-cover',name:'Hidden Cover',kind:'cover',transform:{...identityTransform(),ry:Math.PI/2,sx:7,sz:.1},visible:false,locked:false,color:'#8b5cf6',layer:'Cover'}
  ];
  const result=analyzeNavigation(world,1,.4);
  expect(result.reachable).toBe(true);
  expect(result.issues).not.toContain('No walkable route connects the start and finish markers.');
 });
 it('applies configurable agent slope limits',()=>{
  const world=createWorld();
  const terrain=createTerrain(20,20,11);
  terrain.heights=terrain.heights.map((_,index)=>Math.floor(index%terrain.resolution)*2);
  world.terrain=terrain;
  world.entities=[
   {id:'start',name:'Start',kind:'start',transform:{...identityTransform(),x:-4},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish',transform:{...identityTransform(),x:4},visible:true,locked:false,color:'#65e5be',layer:'Markers'}
  ];
  expect(analyzeNavigation(world,1,.35,.5).reachable).toBe(false);
  expect(analyzeNavigation(world,1,.35,1.1,1.8,3).reachable).toBe(true);
 });

 it('blocks step discontinuities above the configured agent step height',()=>{
  const world=createWorld(),terrain=createTerrain(20,20,11);
  terrain.heights=terrain.heights.map((_,index)=>index%terrain.resolution<5?0:2);
  world.terrain=terrain;
  world.entities=[
   {id:'start',name:'Start',kind:'start',transform:{...identityTransform(),x:-4,z:0},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish',transform:{...identityTransform(),x:4,z:0},visible:true,locked:false,color:'#65e5be',layer:'Markers'}
  ];
  expect(analyzeNavigation(world,1,.35,2,1.8,.4).reachable).toBe(false);
  expect(analyzeNavigation(world,1,.35,2,1.8,2.1).reachable).toBe(true);
 });
 it('does not bake polygon rectangles across step discontinuities',()=>{
  const world=createWorld(),terrain=createTerrain(20,20,11);
  terrain.heights=terrain.heights.map((_,index)=>Math.floor(index/terrain.resolution)<5?0:2);
  world.terrain=terrain;
  world.entities=[
   {id:'start',name:'Start',kind:'start',transform:{...identityTransform(),x:-4,z:0},visible:true,locked:false,color:'#22d3ee',layer:'Markers'},
   {id:'finish',name:'Finish',kind:'finish',transform:{...identityTransform(),x:4,z:0},visible:true,locked:false,color:'#65e5be',layer:'Markers'}
  ];
  const result=analyzeNavigation(world,1,.35,2,1.8,2.1);
  expect(result.polygons.reduce((sum,polygon)=>sum+polygon.cellCount,0)).toBe(result.walkableCount);
 });
});
