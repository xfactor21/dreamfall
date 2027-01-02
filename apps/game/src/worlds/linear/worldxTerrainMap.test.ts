import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {worldById} from '@dreamfall/content';
import {buildLinearMap} from './map';
import {linearLevelByChapter} from './levels';
import type {WorldXRuntimeTerrain} from './worldxTerrain';

describe('DREAMFALL WORLD.X terrain runtime',()=>{
 it('builds the game ground from the authored heightfield and five material weights',()=>{
  const level=linearLevelByChapter(4)!;
  const terrain:WorldXRuntimeTerrain={width:20,depth:20,resolution:3,baseHeight:0,heights:Array(9).fill(7),weights:Array.from({length:9},()=>[.1,.2,.3,.2,.2]),materials:Array.from({length:5},(_,index)=>({id:'layer-'+index,name:'Layer '+index,color:'#668855',uvScale:4}))};
  const built=buildLinearMap(worldById(level.worldId),level,undefined,terrain);
  const ground=built.scene.children.find(child=>child instanceof THREE.Mesh&&child.geometry.getAttribute('wxWeights0')) as THREE.Mesh;
  expect(ground).toBeTruthy();
  const positions=ground.geometry.getAttribute('position') as THREE.BufferAttribute,weights=ground.geometry.getAttribute('wxWeights0') as THREE.BufferAttribute,weight4=ground.geometry.getAttribute('wxWeight4') as THREE.BufferAttribute;
  expect(weights.count).toBe(positions.count);expect(weight4.count).toBe(positions.count);
  let closest=0,distance=Infinity;
  for(let index=0;index<positions.count;index++){const d=Math.hypot(positions.getX(index),positions.getZ(index));if(d<distance){distance=d;closest=index}}
  expect(positions.getY(closest)).toBeCloseTo(7,1);
  expect(built.terrain(0,0)).toBe(7);
  expect((ground.material as THREE.MeshStandardMaterial).onBeforeCompile).toBeTypeOf('function');
 });
});
