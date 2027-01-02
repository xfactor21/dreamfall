import {describe,it,expect} from 'vitest';
import placement from './fixtures/ch4-wonderland-placement.json';
import {importDreamfallPlacement,exportDreamfallPlacement} from './dreamfallAdapter';

describe('Dreamfall placement adapter',()=>{
 it('imports the real Ch.4 placement with stable IDs and authoring metadata',()=>{
  const world=importDreamfallPlacement(placement as never);
  expect(world.schema).toBe('worldx-world/v1');
  expect(world.entities).toHaveLength(placement.items.length + (placement.barriers?.length??0) + placement.sections.length);
  expect(world.entities.find(e=>e.id==='section:sec-castle')?.name).toContain('RED QUEEN');
  expect(world.entities.find(e=>e.id==='castle')?.canon).toBe(true);
  expect(world.entities.find(e=>e.id==='enemy0')?.kind).toBe('enemy');
  expect(world.entities.find(e=>e.id==='barrier-west')?.kind).toBe('barrier');
  expect(world.entities.find(e=>e.id==='check0')?.kind).toBe('checkpoint');
  expect(world.entities.find(e=>e.id==='section:sec-tea')?.kind).toBe('zone');
  expect(world.entities.find(e=>e.id==='secret1')?.layer).toBe('secrets');
 });
 it('round-trips source-level structure and unknown fields without dropping items',()=>{
  const world=importDreamfallPlacement(placement as never);
  const output=exportDreamfallPlacement(world);
  expect(output.schema).toBe('dreamfall-level-placement/v1');
  expect(output.level).toBe(placement.level);
  expect(output.route).toEqual(placement.route);
  expect(output.mapId).toBe(placement.mapId);
  expect(output.sections?.map(s=>s.id)).toEqual(placement.sections.map(s=>s.id));
  expect(output.items.map(i=>i.id)).toEqual(placement.items.map(i=>i.id));
  expect(output.items.find(i=>i.id==='castle')?.subtype).toBe('gothic-castle');
 });
 it('round-trips edited route waypoints without replacing the source route metadata',()=>{
  const world=importDreamfallPlacement(placement as never);
  const payload=world.source!.payload;
  const route=[...(payload.route as Array<{x:number;z:number;sectionId?:string}>)];
  route[0]={...route[0],x:18.25,z:70,sectionId:'sec-hall'};
  route.push({x:4,z:-76,sectionId:'sec-castle'});
  world.source={...world.source!,payload:{...payload,route}};
  const output=exportDreamfallPlacement(world);
  expect(output.route).toEqual(route);
  expect(output.title).toBe(placement.title);
  expect(output.items).toHaveLength(placement.items.length);
 });
 it('exports intentional edits and additions while removing deleted objects',()=>{
  const world=importDreamfallPlacement(placement as never);
  const castle=world.entities.find(e=>e.id==='castle')!;
  castle.transform.x=12.5;
  world.entities=world.entities.filter(e=>e.id!=='secret1');
  world.entities.push({...castle,id:'new-prop',name:'New prop',kind:'mesh',source:undefined});
  const output=exportDreamfallPlacement(world);
  expect(output.items.find(i=>i.id==='castle')?.x).toBe(12.5);
  expect(output.items.some(i=>i.id==='secret1')).toBe(false);
  expect(output.items.some(i=>i.id==='new-prop')).toBe(true);
 });
 it('round-trips barrier geometry independently from placement items',()=>{
  const world=importDreamfallPlacement(placement as never);
  const west=world.entities.find(entity=>entity.id==='barrier-west')!;
  west.transform.x=-36.5;
  world.entities=world.entities.filter(entity=>entity.id!=='barrier-east');
  world.entities.push({...west,id:'barrier-new',name:'New maze wall',source:undefined});
  const output=exportDreamfallPlacement(world);
  expect(output.barriers?.find(item=>item.id==='barrier-west')?.x).toBe(-36.5);
  expect(output.barriers?.some(item=>item.id==='barrier-east')).toBe(false);
  expect(output.barriers?.some(item=>item.id==='barrier-new')).toBe(true);
  expect(output.items.map(item=>item.id)).toEqual(placement.items.map(item=>item.id));
 });
});
