import {describe,it,expect} from 'vitest';
import {linearLevelByChapter} from './levels';
import {geometryForChapter} from './geometry';
import {applyWorldXRuntime,validateWorldXRuntime} from './worldxRuntime';
import {LinearDirector} from './director';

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

 it('executes a bound objective inserted between runtime sections',()=>{
  const sectionNodes=level.sections.map(section=>({id:'node-'+section.id,type:'objective',title:section.title,data:{runtimeSectionId:section.id,runtimeKind:section.kind}}));
  const extraNode={id:'extra-objective',type:'objective',title:'Optional Intel',entityId:'intel',data:{task:'Collect the intel',runtimeEntity:{id:'intel',kind:'objective',x:4,y:0,z:18}}};
  const nodes=[sectionNodes[0]!,extraNode,...sectionNodes.slice(1)],edges=nodes.slice(1).map((node,index)=>({from:nodes[index]!.id,to:node.id}));
  const applied=applyWorldXRuntime(level,{...runtime,missionGraph:{nodes,edges}});
  expect(applied.level.sections.map(section=>section.id)).toContain('worldx-node-extra-objective');
  expect(applied.level.sections[1]?.kind).toBe('reach');
  expect(applied.level.sections[1]?.waypoint).toMatchObject({x:4,z:18});
 });
 it('executes bound objective, encounter, checkpoint and cutscene nodes in the live linear director',()=>{
  const sectionNodes=level.sections.map(section=>({id:'node-'+section.id,type:'objective',title:section.title,data:{runtimeSectionId:section.id,runtimeKind:section.kind}}));
  const encounter={id:'encounter-extra',type:'encounter',title:'Editor Encounter',entityId:'enemy-editor',data:{runtimeEntity:{id:'enemy-editor',kind:'enemy',typeId:'card-knight',x:3,y:0,z:14}}};
  const cutscene={id:'cutscene-extra',type:'cutscene',title:'The Hatter Speaks',entityId:'tea-table',data:{dialogue:'The tea is ready.',runtimeEntity:{id:'tea-table',kind:'mesh',x:-3,y:0,z:5}}};
  const nodes=[sectionNodes[0]!,encounter,cutscene,...sectionNodes.slice(1)],edges=nodes.slice(1).map((node,index)=>({from:nodes[index]!.id,to:node.id}));
  const applied=applyWorldXRuntime(level,{...runtime,missionGraph:{nodes,edges}});
  const encounterSection=applied.level.sections.find(section=>section.id==='worldx-node-encounter-extra')!;
  expect(encounterSection.kind).toBe('clear');expect(encounterSection.placements[0]).toMatchObject({typeId:'card-knight',x:3,z:14});
  const cutsceneSection=applied.level.sections.find(section=>section.id==='worldx-node-cutscene-extra')!;
  expect(cutsceneSection.kind).toBe('reach');expect(cutsceneSection.beats.enter[0]?.line).toBe('The tea is ready.');
  expect(applied.level.sections[1]?.id).toBe('worldx-node-encounter-extra');
  const director=new LinearDirector(applied.level),events=director.start();expect(events[0]?.sectionId).toBe(applied.level.sections[0]?.id);
 });
 it('rejects unbound generic mission nodes instead of silently ignoring them',()=>{
  const sectionNodes=level.sections.map(section=>({id:'node-'+section.id,type:'objective',title:section.title,data:{runtimeSectionId:section.id}}));
  const generic={id:'unbound',type:'objective',title:'Unbound task',data:{}};
  const nodes=[sectionNodes[0]!,generic,...sectionNodes.slice(1)],edges=nodes.slice(1).map((node,index)=>({from:nodes[index]!.id,to:node.id}));
  expect(()=>applyWorldXRuntime(level,{...runtime,missionGraph:{nodes,edges}})).toThrow('must bind a world entity or authored waypoint');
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
