import {describe,it,expect} from 'vitest';
import {linearLevelByChapter} from './levels';
import {geometryForChapter} from './geometry';
import {applyWorldXRuntime,validateWorldXRuntime} from './worldxRuntime';

describe('DREAMFALL WORLD.X runtime adapter',()=>{
 const level=linearLevelByChapter(4)!;
 const geometry=geometryForChapter(4);
 const runtime={schema:'worldx-dreamfall-runtime/v1',version:1,level:{...level,title:'WORLD.X Wonderland Test'},geometry:{...geometry,shapeLabel:'WORLD.X authored geometry'}};
 it('validates and applies an authored chapter runtime and geometry',()=>{
  expect(validateWorldXRuntime(runtime)).toEqual([]);
  const applied=applyWorldXRuntime(level,runtime);
  expect(applied.level.title).toBe('WORLD.X Wonderland Test');
  expect(applied.geometry.shapeLabel).toBe('WORLD.X authored geometry');
 });
 it('rejects malformed and cross-chapter runtime exports',()=>{
  expect(validateWorldXRuntime({schema:'bad',version:3})).not.toEqual([]);
  expect(()=>applyWorldXRuntime(level,{...runtime,level:{...level,chapter:3},geometry:{...geometry,chapter:3}})).toThrow('does not match the selected DREAMFALL chapter');
 });
});
