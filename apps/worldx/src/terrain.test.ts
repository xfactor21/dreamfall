import {describe,it,expect} from 'vitest';
import {createTerrain,paintTerrain,sculptTerrain,terrainHeightAt} from './terrain';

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
});