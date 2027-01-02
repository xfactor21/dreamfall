import {describe,it,expect} from 'vitest';
import {createTerrain,paintTerrain,sculptTerrain,terrainHeightAt,updateTerrainTexture,updateTerrainMaterialTexture} from './terrain';

describe('WORLD.X terrain sculpt core',()=>{
 it('creates a valid flat heightfield',()=>{
  const terrain=createTerrain(40,40,9);
  expect(terrain.heights).toHaveLength(81);
  expect(terrainHeightAt(terrain,0,0)).toBe(0);
 });
 it('raises terrain with radial falloff without mutating the source',()=>{
  const terrain=createTerrain(40,40,9),raised=sculptTerrain(terrain,0,0,12,4,'raise');
  expect(raised).not.toBe(terrain);
  expect(terrain.heights.every(h=>h===0)).toBe(true);
  expect(terrainHeightAt(raised,0,0)).toBeGreaterThan(0);
  expect(terrainHeightAt(raised,20,20)).toBe(0);
 });
 it('lowers, flattens and smooths a heightfield',()=>{
  const terrain=createTerrain(40,40,9),raised=sculptTerrain(terrain,0,0,12,4,'raise');
  const lowered=sculptTerrain(raised,0,0,12,2,'lower');
  const flattened=sculptTerrain(lowered,0,0,12,1,'flatten');
  const smoothed=sculptTerrain(flattened,0,0,12,.5,'smooth');
  expect(terrainHeightAt(lowered,0,0)).toBeLessThan(terrainHeightAt(raised,0,0));
  expect(smoothed.heights.every(Number.isFinite)).toBe(true);
 });
 it('rejects invalid heightfield dimensions',()=>{
  expect(()=>sculptTerrain({...createTerrain(),heights:[0]},0,0,4,1,'raise')).toThrow('Invalid terrain heightfield');
 });
 it('creates a persisted material palette and paints only within the brush radius',()=>{
  const terrain=createTerrain(8,8,9);
  expect(terrain.paint).toHaveLength(81);
  expect(terrain.materials?.[1].name).toBe('Grass');
  const painted=paintTerrain(terrain,0,0,2,1,1);
  expect(painted.paint?.[40]).toBe(1);
  expect(painted.paint?.[0]).toBe(0);
  expect(painted.weights?.[40]).toEqual([0,1,0,0,0]);
  expect(painted.heights).toEqual(terrain.heights);
 });
 it('blends materials smoothly and keeps every vertex weight normalized',()=>{
  const terrain=createTerrain(8,8,9),painted=paintTerrain(terrain,0,0,2,1,.5);
  expect(painted.weights?.[40]?.[0]).toBeCloseTo(.5);
  expect(painted.weights?.[40]?.[1]).toBeCloseTo(.5);
  expect(painted.weights?.[41]?.[1]).toBeCloseTo(.25);
  expect(painted.weights?.[41]?.[0]).toBeCloseTo(.75);
  expect(painted.weights?.every(row=>Math.abs(row.reduce((sum,value)=>sum+value,0)-1)<1e-9)).toBe(true);
  const layered=paintTerrain(painted,0,0,2,2,.5);
  expect(layered.weights?.[40]?.[0]).toBeCloseTo(.25);
  expect(layered.weights?.[40]?.[1]).toBeCloseTo(.25);
  expect(layered.weights?.[40]?.[2]).toBeCloseTo(.5);
 });
 it('stores a safe project-relative terrain texture and UV settings',()=>{
  const terrain=createTerrain(),textured=updateTerrainTexture(terrain,{textureAsset:'assets/textures/ground.png',textureMimeType:'image/png',uvScale:8,uvRotation:45,uvOffsetX:.25,uvOffsetY:-.5});
  expect(textured.textureAsset).toBe('assets/textures/ground.png');
  expect(textured.uvScale).toBe(8);
  expect(textured.uvRotation).toBe(45);
  expect(textured.uvOffsetX).toBe(.25);
  expect(textured.uvOffsetY).toBe(-.5);
  expect(terrain.textureAsset).toBeUndefined();
 });
 it('keeps five per-material texture maps independent while painting normalized blends',()=>{
  let terrain=createTerrain();
  for(let index=0;index<5;index++)terrain=updateTerrainMaterialTexture(terrain,index,{textureAsset:'assets/layers/layer-'+index+'.png',textureMimeType:'image/png',uvScale:index+1});
  expect(terrain.materials?.map(material=>material.textureAsset)).toEqual(Array.from({length:5},(_,index)=>'assets/layers/layer-'+index+'.png'));
  expect(terrain.materials?.map(material=>material.uvScale)).toEqual([1,2,3,4,5]);
  const painted=paintTerrain(terrain,0,0,4,4,.25);
  expect(painted.weights?.every(weights=>weights.length===5&&weights.every(weight=>weight>=0&&weight<=1)&&Math.abs(weights.reduce((sum,weight)=>sum+weight,0)-1)<1e-9)).toBe(true);
 });
 it('preserves embedded runtime textures for UV edits and clears them when removed',()=>{
  const base=createTerrain(),embedded={...base,textureDataUrl:'data:image/png;base64,AAAA',materials:base.materials?.map((material,index)=>index===1?{...material,textureDataUrl:'data:image/png;base64,BBBB'}:material)};
  const uvEdited=updateTerrainTexture(embedded,{uvScale:8});
  expect(uvEdited.textureDataUrl).toBe(embedded.textureDataUrl);
  const baseCleared=updateTerrainTexture(uvEdited,{textureAsset:undefined,textureMimeType:undefined});
  expect(baseCleared.textureDataUrl).toBeUndefined();
  const layerUv=updateTerrainMaterialTexture(embedded,1,{uvScale:9});
  expect(layerUv.materials?.[1]?.textureDataUrl).toBe(embedded.materials?.[1]?.textureDataUrl);
  const layerCleared=updateTerrainMaterialTexture(layerUv,1,{textureAsset:undefined,textureMimeType:undefined});
  expect(layerCleared.materials?.[1]?.textureDataUrl).toBeUndefined();
 });
 it('rejects unsafe texture paths, non-image assets and invalid UV ranges',()=>{
  const terrain=createTerrain();
  expect(()=>updateTerrainTexture(terrain,{textureAsset:'../outside.png'})).toThrow('safe project-relative');
  expect(()=>updateTerrainTexture(terrain,{textureAsset:'assets/ground.mp3',textureMimeType:'audio/mpeg'})).toThrow('image asset');
  expect(()=>updateTerrainTexture(terrain,{uvScale:0})).toThrow('UV scale');
  expect(()=>updateTerrainTexture(terrain,{uvRotation:720})).toThrow('UV rotation');
 });


 it('assigns independent project textures to terrain material layers',()=>{
  const terrain=createTerrain(),textured=updateTerrainMaterialTexture(terrain,1,{textureAsset:'assets/grass/albedo.png',textureMimeType:'image/png',uvScale:6});
  expect(textured.materials?.[1]?.textureAsset).toBe('assets/grass/albedo.png');
  expect(textured.materials?.[1]?.uvScale).toBe(6);
  expect(textured.materials?.[0]?.textureAsset).toBeUndefined();
  expect(()=>updateTerrainMaterialTexture(terrain,2,{textureAsset:'../outside.png'})).toThrow('safe project-relative');
  expect(()=>updateTerrainMaterialTexture(terrain,2,{textureAsset:'assets/rock.png',textureMimeType:'audio/mpeg'})).toThrow('image asset');
 });
});