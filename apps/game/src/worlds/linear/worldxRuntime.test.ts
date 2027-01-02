import {describe,it,expect} from 'vitest';
import {linearLevelByChapter} from './levels';
import {geometryForChapter} from './geometry';
import {applyWorldXRuntime,validateWorldXRuntime} from './worldxRuntime';
import {LinearDirector} from './director';

describe('DREAMFALL WORLD.X runtime adapter',()=>{
 const level=linearLevelByChapter(4)!;
 const geometry=geometryForChapter(4);
 const runtime={schema:'worldx-dreamfall-runtime/v1',version:1,level:{...level,title:'WORLD.X Wonderland Test'},geometry:{...geometry,shapeLabel:'WORLD.X authored geometry'},missionGraph:{nodes:level.sections.map(section=>({id:'node-'+section.id,type:'objective',data:{runtimeSectionId:section.id}})),edges:level.sections.slice(1).map((section,index)=>({from:'node-'+level.sections[index]!.id,to:'node-'+section.id}))},audioZones:[{id:'zone-1',name:'Reverb Hall',x:0,y:0,z:0,rotation:0,width:12,depth:14,height:8,reverb:.65,decaySec:3.2,rolloff:1,ambience:'hall',audioAsset:'',audioFilename:''}],navigation:{schema:'worldx-navigation-grid/v4',origin:{x:-5,z:-5},walkableMask:Array(121).fill(1),edgeMask:Array(121).fill(255),columns:11,rows:11,cellSize:1,agentRadius:.4,agentHeight:1.8,maxSlope:.9,maxStep:.45,polygons:[],path:[]}};
 it('validates and applies an authored chapter runtime and geometry',()=>{
  expect(validateWorldXRuntime(runtime)).toEqual([]);
  const applied=applyWorldXRuntime(level,runtime);
  expect(applied.level.title).toBe('WORLD.X Wonderland Test');
  expect(applied.geometry.shapeLabel).toBe('WORLD.X authored geometry');
  expect(applied.audioZones[0]?.reverb).toBe(.65);
  expect(applied.navigation?.schema).toBe('worldx-navigation-grid/v4');
  expect(applied.level.sections.map(section=>section.id)).toEqual(level.sections.map(section=>section.id));
 });
 it('validates and applies the authored heightfield and five-layer terrain weights',()=>{
  const terrain={width:12,depth:12,resolution:3,baseHeight:0,heights:[0,1,0,1,2,1,0,1,0],weights:Array.from({length:9},()=>[.2,.2,.2,.2,.2]),materials:Array.from({length:5},(_,index)=>({id:'mat-'+index,name:'Layer '+index,color:'#668855',uvScale:4}))};
  const raw={...runtime,terrain};
  expect(validateWorldXRuntime(raw)).toEqual([]);
  expect(applyWorldXRuntime(level,raw).terrain).toEqual(terrain);
  expect(validateWorldXRuntime({...raw,terrain:{...terrain,heights:[0]}})).not.toEqual([]);
  expect(validateWorldXRuntime({...raw,terrain:{...terrain,weights:Array.from({length:9},()=>[1,1,1,1,1])}})).not.toEqual([]);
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
 it('executes bound objective, encounter, trigger, checkpoint, cutscene and finish nodes in the live director',()=>{
  const sectionNodes=level.sections.map(section=>({id:'node-'+section.id,type:'objective',title:section.title,data:{runtimeSectionId:section.id,runtimeKind:section.kind}}));
  const objective={id:'objective-extra',type:'objective',title:'Reach the archive',entityId:'archive',data:{task:'Find the archive',runtimeEntity:{id:'archive',kind:'objective',x:1,y:0,z:12}}};
  const encounter={id:'encounter-extra',type:'encounter',title:'Editor Encounter',entityId:'enemy-editor',data:{runtimeEntity:{id:'enemy-editor',kind:'enemy',typeId:'card-knight',x:3,y:0,z:14}}};
  const trigger={id:'trigger-extra',type:'trigger',title:'Ambush Trigger',entityId:'trigger-volume',data:{triggerRadius:6,runtimeEntity:{id:'trigger-volume',kind:'zone',x:6,y:0,z:16}}};
  const checkpoint={id:'checkpoint-extra',type:'checkpoint',title:'Tea Garden Checkpoint',entityId:'checkpoint-marker',data:{runtimeEntity:{id:'checkpoint-marker',kind:'checkpoint',x:8,y:0,z:18}}};
  const cutscene={id:'cutscene-extra',type:'cutscene',title:'The Hatter Speaks',entityId:'tea-table',data:{dialogue:'The tea is ready.',runtimeEntity:{id:'tea-table',kind:'mesh',x:-3,y:0,z:5}}};
  const finish={id:'finish-extra',type:'finish',title:'Chapter Exit',entityId:'exit',data:{runtimeEntity:{id:'exit',kind:'finish',x:10,y:0,z:20}}};
  const nodes=[sectionNodes[0]!,objective,encounter,trigger,checkpoint,cutscene,finish,...sectionNodes.slice(1)],edges=nodes.slice(1).map((node,index)=>({from:nodes[index]!.id,to:node.id}));
  const applied=applyWorldXRuntime(level,{...runtime,missionGraph:{nodes,edges}});
  const find=(id:string)=>applied.level.sections.find(section=>section.id==='worldx-node-'+id)!;
  expect(find('objective-extra').kind).toBe('reach');expect(find('objective-extra').waypoint).toMatchObject({x:1,z:12});
  expect(find('encounter-extra').kind).toBe('clear');expect(find('encounter-extra').placements[0]).toMatchObject({typeId:'card-knight',x:3,z:14});
  expect(find('trigger-extra').trigger).toMatchObject({x:6,z:16,radius:6});
  expect(find('checkpoint-extra').checkpoint).toMatchObject({x:8,z:18});
  expect(find('cutscene-extra').beats.enter[0]?.line).toBe('The tea is ready.');
  expect(find('finish-extra').kind).toBe('reach');expect(applied.level.finish).toMatchObject({x:10,z:20});
  const director=new LinearDirector(applied.level),events=director.start();expect(events[0]).toMatchObject({type:'section-enter',sectionId:applied.level.sections[0]?.id});
 });
 it('rejects unbound generic mission nodes instead of silently ignoring them',()=>{
  const sectionNodes=level.sections.map(section=>({id:'node-'+section.id,type:'objective',title:section.title,data:{runtimeSectionId:section.id}}));
  const generic={id:'unbound',type:'objective',title:'Unbound task',data:{}};
  const nodes=[sectionNodes[0]!,generic,...sectionNodes.slice(1)],edges=nodes.slice(1).map((node,index)=>({from:nodes[index]!.id,to:node.id}));
  expect(()=>applyWorldXRuntime(level,{...runtime,missionGraph:{nodes,edges}})).toThrow('must bind a world entity or authored waypoint');
 });
 it('uses the authored mission graph order and rejects branching mission flows',()=>{
  const reversed=[...level.sections].reverse();
  const graph={nodes:reversed.map(section=>({id:'node-'+section.id,type:'objective',data:{runtimeSectionId:section.id}})),edges:reversed.slice(1).map((section,index)=>({from:'node-'+reversed[index]!.id,to:'node-'+section.id}))};
  const applied=applyWorldXRuntime(level,{...runtime,missionGraph:graph});
  expect(applied.level.sections.map(section=>section.id)).toEqual(reversed.map(section=>section.id));
  const branching={nodes:[{id:'a',type:'objective',data:{runtimeSectionId:level.sections[0]!.id}},{id:'b',type:'objective',data:{runtimeSectionId:level.sections[1]!.id}},{id:'c',type:'objective',data:{runtimeSectionId:level.sections[2]!.id}}],edges:[{from:'a',to:'b'},{from:'a',to:'c'}]};
  expect(()=>applyWorldXRuntime(level,{...runtime,missionGraph:branching})).toThrow('cannot execute branching mission flows yet');
 });
});
