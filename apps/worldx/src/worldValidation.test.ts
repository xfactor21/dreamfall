import {describe,it,expect} from 'vitest';
import placement from './fixtures/ch4-wonderland-placement.json';
import {importDreamfallPlacement} from './dreamfallAdapter';
import {createWorld} from './worldSchema';
import {createTerrain} from './terrain';
import {assertWorldDocument,validateWorldDocument} from './worldValidation';

describe('WORLD.X project validation',()=>{
 it('accepts a new blank world and the authored Wonderland fixture',()=>{
  expect(validateWorldDocument(createWorld()).valid).toBe(true);
  expect(validateWorldDocument(importDreamfallPlacement(placement as never)).valid).toBe(true);
 });
 it('rejects unknown schemas and missing document fields',()=>{
  const result=validateWorldDocument({schema:'worldx-world/v99',entities:[]});
  expect(result.valid).toBe(false);
  expect(result.issues.some(issue=>issue.includes('Unsupported or missing world schema'))).toBe(true);
  expect(result.issues.some(issue=>issue.includes('World name'))).toBe(true);
 });
 it('rejects duplicate IDs and invalid entity transforms',()=>{
  const world=createWorld();
  const entity={id:'same',name:'Object',kind:'mesh',transform:{x:0,y:0,z:0,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1},visible:true,locked:false,color:'#fff',layer:'World'};
  world.entities=[entity as never,{...entity,transform:{...entity.transform,x:Number.NaN}} as never];
  const result=validateWorldDocument(world);
  expect(result.issues.some(issue=>issue.includes('Duplicate entity ID: same'))).toBe(true);
  expect(result.issues.some(issue=>issue.includes('transform x must be a finite number'))).toBe(true);
 });
 it('rejects malformed terrain dimensions and samples',()=>{
  const world=createWorld();
  world.terrain={width:96,depth:96,resolution:3,baseHeight:0,heights:[0,0]};
  expect(validateWorldDocument(world).issues).toContain('Terrain height sample count does not match its resolution.');
 });
 it('rejects malformed route waypoint coordinates',()=>{
  const world=importDreamfallPlacement(placement as never);
  world.source!.payload.route=[{x:0,z:Number.NaN}];
  expect(validateWorldDocument(world).issues.some(issue=>issue.includes('Route waypoint 0'))).toBe(true);
 });
 it('throws a useful error when asserting an invalid project',()=>{
  expect(()=>assertWorldDocument({})).toThrow(/Unsupported or missing world schema/);
 });
 it('rejects terrain paint samples that reference missing palette entries',()=>{
  const world=createWorld();
  world.terrain={width:8,depth:8,resolution:3,baseHeight:0,heights:Array(9).fill(0),paint:Array(9).fill(8),materials:[{id:'base',name:'Base',color:'#111111'}]};
  expect(validateWorldDocument(world).issues).toContain('Terrain paint references an invalid material index.');
 });
 it('rejects malformed blended terrain weights',()=>{
  const world=createWorld();
  world.terrain=createTerrain();
  if(world.terrain.weights?.[0])world.terrain.weights[0]=[.4,0,0,0,0];
  expect(validateWorldDocument(world).issues).toContain('Terrain material weights must be finite, non-negative and sum to one.');
 });
 it('rejects mission nodes bound to missing world entities',()=>{
  const world=createWorld();
  world.mission={nodes:[{id:'objective',type:'objective',title:'Find key',entityId:'missing',data:{}}],edges:[]};
  expect(validateWorldDocument(world).issues.some(issue=>issue.includes('references missing entity'))).toBe(true);
 });
 it('rejects out-of-range gameplay tuning values',()=>{
  const world=createWorld();
  world.entities=[{id:'enemy',name:'Enemy',kind:'enemy',transform:{x:0,y:0,z:0,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1},visible:true,locked:false,color:'#ff0000',layer:'Enemies',source:{aggression:1.5,spawnCount:0}}];
  const issues=validateWorldDocument(world).issues;
  expect(issues).toContain('Entity 0 aggression must be between 0 and 1.');
  expect(issues).toContain('Entity 0 spawn count must be a positive integer.');
 });
 it('rejects invalid material, light and audio values',()=>{
  const world=createWorld();
  world.entities=[{id:'zone',name:'Audio Zone',kind:'zone',transform:{x:0,y:0,z:0,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1},visible:true,locked:false,color:'#22d3ee',layer:'World',source:{volume:1.5,range:-2,material:{roughness:1.4}}}];
  const issues=validateWorldDocument(world).issues;
  expect(issues).toContain('Entity 0 audio volume must be between 0 and 1.');
  expect(issues).toContain('Entity 0 source range cannot be negative.');
  expect(issues).toContain('Entity 0 material roughness must be between 0 and 1.');
 });

 it('validates each terrain material texture path, MIME and UV scale',()=>{
  const world=createWorld();world.terrain=createTerrain();
  world.terrain.materials![1]={...world.terrain.materials![1]!,textureAsset:'assets/grass/albedo.png',textureMimeType:'image/png',uvScale:8};
  expect(validateWorldDocument(world).valid).toBe(true);
  world.terrain.materials![1]!.textureAsset='../outside.png';
  expect(validateWorldDocument(world).issues).toContain('Terrain material 1 has an unsafe texture path.');
 });
});
