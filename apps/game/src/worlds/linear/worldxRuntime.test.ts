import {describe,it,expect} from 'vitest';
import {linearLevelByChapter} from './levels';
import {geometryForChapter} from './geometry';
import {applyWorldXRuntime,validateWorldXRuntime} from './worldxRuntime';

describe('DREAMFALL WORLD.X runtime adapter',()=>{
 const level=linearLevelByChapter(4)!;
 const geometry=geometryForChapter(4);
 const runtime={schema:'worldx-dreamfall-runtime/v1',version:1,level:{...level,title:'WORLD.X Wonderland Test'},geometry:{...geometry,shapeLabel:'WORLD.X authored geometry'},missionGraph:{nodes:level.sections.map(section=>({id:'node-'+section.id,data:{runtimeSectionId:section.id}})),edges:level.sections.slice(1).map((section,index)=>({from:'node-'+level.sections[index]!.id,to:'node-'+section.id}))},audioZones:[{id:'zone-1',name:'Reverb Hall',x:0,y:0,z:0,rotation:0,width:12,depth:14,height:8,reverb:.65,decaySec:3.2,rolloff:1,ambience:'hall',audioAsset:'',audioFilename:''}],navigation:{schema:'worldx-navigation-grid/v4',origin:{x:-5,z:-5},walkableMask:Array(121).fill(1),edgeMask:Array(121).fill(255),columns:11,rows:11,cellSize:1,agentRadius:.4,agentHeight:1.8,maxSlope:.9,maxStep:.45,polygons:[],path:[]}};
 it('validates and applies an authored chapter runtime and geometry',()=>{
  expect(validateWorldXRuntime(runtime)).toEqual([]);
  const applied=applyWorldXRuntime(level,runtime);
  expect(applied.level.title).toBe('WORLD.X Wonderland Test');
  expect(applied.geometry.shapeLabel).toBe('WORLD.X authored geometry');
  expect(applied.audioZones[0]?.reverb).toBe(.65);
  expect(applied.navigation?.schema).toBe('worldx-navigation-grid/v4');
  expect(applied.level.sections.map(section=>section.id)).toEqual(level.sections.map(section=>section.id));
 });
 it('accepts and preserves an embedded project-local zone audio bundle',()=>{
  const bundled={...runtime,audioZones:[{...runtime.audioZones[0],audioMimeType:'audio/wav',audioDataUrl:'data:audio/wav;base64,AAAA',volume:.6,loop:true}]};
  expect(validateWorldXRuntime(bundled)).toEqual([]);
  expect(applyWorldXRuntime(level,bundled).audioZones[0]?.audioDataUrl).toBe('data:audio/wav;base64,AAAA');
  expect(validateWorldXRuntime({...bundled,audioZones:[{...bundled.audioZones[0],audioDataUrl:'https://example.com/a.mp3'}]})).not.toEqual([]);
 });
 it('rejects malformed and cross-chapter runtime exports',()=>{
  expect(validateWorldXRuntime({schema:'bad',version:3})).not.toEqual([]);
  expect(()=>applyWorldXRuntime(level,{...runtime,level:{...level,chapter:3},geometry:{...geometry,chapter:3}})).toThrow('does not match the selected DREAMFALL chapter');
 });

 it('collapses sequential generic mission nodes between runtime sections',()=>{
  const sectionNodes=level.sections.map(section=>({id:'node-'+section.id,data:{runtimeSectionId:section.id}}));
  const extraNode={id:'extra-objective',type:'objective',title:'Optional Intel',data:{task:'Collect the intel'}};
  const edges:Array<{from:string;to:string}>=[];
  edges.push({from:sectionNodes[0]!.id,to:extraNode.id},{from:extraNode.id,to:sectionNodes[1]!.id});
  for(let index=2;index<sectionNodes.length;index++)edges.push({from:sectionNodes[index-1]!.id,to:sectionNodes[index]!.id});
  const applied=applyWorldXRuntime(level,{...runtime,missionGraph:{nodes:[...sectionNodes,extraNode],edges}});
  expect(applied.level.sections.map(section=>section.id)).toEqual(level.sections.map(section=>section.id));
 });
 it('uses the authored mission graph order and rejects branching mission flows',()=>{
  const reversed=[...level.sections].reverse();
  const graph={nodes:reversed.map(section=>({id:'node-'+section.id,data:{runtimeSectionId:section.id}})),edges:reversed.slice(1).map((section,index)=>({from:'node-'+reversed[index]!.id,to:'node-'+section.id}))};
  const applied=applyWorldXRuntime(level,{...runtime,missionGraph:graph});
  expect(applied.level.sections.map(section=>section.id)).toEqual(reversed.map(section=>section.id));
  const branching={nodes:[{id:'a',data:{runtimeSectionId:level.sections[0]!.id}},{id:'b',data:{runtimeSectionId:level.sections[1]!.id}},{id:'c',data:{runtimeSectionId:level.sections[2]!.id}}],edges:[{from:'a',to:'b'},{from:'a',to:'c'}]};
  expect(()=>applyWorldXRuntime(level,{...runtime,missionGraph:branching})).toThrow('cannot execute branching mission flows yet');
 });
});
