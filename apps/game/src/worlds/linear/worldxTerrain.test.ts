import {describe,it,expect} from 'vitest';
import {sampleWorldXTerrainHeight,sampleWorldXTerrainWeights,type WorldXRuntimeTerrain} from './worldxTerrain';
const terrain:WorldXRuntimeTerrain={
 width:4,depth:4,resolution:3,baseHeight:0,heights:[0,2,4,2,4,6,4,6,8],
 materials:[{id:'grass',name:'Grass',color:'#00ff00'},{id:'rock',name:'Rock',color:'#888888'}],
 weights:Array.from({length:9},(_,index)=>index<4?[1,0]:[0,1])
};
describe('WORLD.X runtime terrain',()=>{
 it('samples the edited heightfield bilinearly and keeps bounds explicit',()=>{
  expect(sampleWorldXTerrainHeight(terrain,0,0)).toBe(4);
  expect(sampleWorldXTerrainHeight(terrain,-2,-2)).toBe(0);
  expect(sampleWorldXTerrainHeight(terrain,3,0)).toBeNull();
 });
 it('interpolates normalized per-material weights for the runtime ground mesh',()=>{
  const weights=sampleWorldXTerrainWeights(terrain,-1,-1);
  expect(weights).toHaveLength(2);
  expect(weights.reduce((sum,value)=>sum+value,0)).toBeCloseTo(1,8);
  expect(weights[0]).toBeGreaterThan(0);
  expect(weights[1]).toBeGreaterThan(0);
 });
 it('uses the legacy paint index when explicit blend weights are absent',()=>{
  const legacy={...terrain,weights:undefined,paint:Array(9).fill(1)};
  expect(sampleWorldXTerrainWeights(legacy,0,0)).toEqual([0,1]);
 });
});
