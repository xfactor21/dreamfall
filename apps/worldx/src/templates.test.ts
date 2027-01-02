import {describe,it,expect} from 'vitest';
import {assetTemplates,generateAssetTemplate,generateHudTemplate,generateMapTemplate,hudTemplates,mapTemplates} from './templates';
import {validateWorldDocument} from './worldValidation';
import {analyzeMissionGraph} from './missionGraph';

describe('WORLD.X authoring templates and generators',()=>{
 it('provides valid map templates with a connected mission graph and terrain',()=>{
  for(const template of mapTemplates){
   const world=generateMapTemplate(template.id);
   expect(validateWorldDocument(world).issues).toEqual([]);
   expect(world.terrain?.heights.length).toBe(world.terrain!.resolution**2);
   expect(world.entities.some(entity=>entity.kind==='start')).toBe(true);
   expect(world.entities.some(entity=>entity.kind==='finish')).toBe(true);
   expect(analyzeMissionGraph(world.mission!).issues).toEqual([]);
  }
 });
 it('generates usable blockout asset kits with unique IDs and finite transforms',()=>{
  for(const template of assetTemplates){
   const entities=generateAssetTemplate(template.id,{x:12,z:-4});
   expect(entities.length).toBeGreaterThan(0);
   expect(new Set(entities.map(entity=>entity.id)).size).toBe(entities.length);
   expect(entities.every(entity=>Number.isFinite(entity.transform.x)&&Number.isFinite(entity.transform.z))).toBe(true);
   expect(entities.every(entity=>Object.values(entity.transform).every(Number.isFinite))).toBe(true);
  }
 });
 it('places generated vertical asset-kit pieces at distinct 3D heights',()=>{
  const gate=generateAssetTemplate('gothic-gate');
  expect(Math.max(...gate.map(entity=>entity.transform.y))).toBeGreaterThan(3);
  expect(new Set(gate.map(entity=>entity.transform.y)).size).toBeGreaterThan(1);
 });
 it('generates HUD layouts with bounded normalized placement and a known schema',()=>{
  for(const template of hudTemplates){
   const hud=generateHudTemplate(template.id);
   expect(hud.schema).toBe('worldx-hud-layout/v1');
   expect(hud.canvas.width).toBe(1920);
   expect(hud.widgets.length).toBeGreaterThan(1);
   expect(hud.widgets.every(widget=>widget.x>=0&&widget.x<=100&&widget.y>=0&&widget.y<=100&&widget.width>0&&widget.height>0)).toBe(true);
  }
 });
});
