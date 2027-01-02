import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {createViewportCamera,resizeViewportCamera} from './viewportCamera';

describe('WORLD.X viewport cameras',()=>{
 it('uses perspective projection only for the perspective view',()=>{
  expect(createViewportCamera('PERSPECTIVE',1.5)).toBeInstanceOf(THREE.PerspectiveCamera);
  expect(createViewportCamera('TOP',1.5)).toBeInstanceOf(THREE.OrthographicCamera);
  expect(createViewportCamera('FRONT',1.5)).toBeInstanceOf(THREE.OrthographicCamera);
  expect(createViewportCamera('SIDE',1.5)).toBeInstanceOf(THREE.OrthographicCamera);
 });
 it('aims orthographic presets along their expected world axes',()=>{
  const top=createViewportCamera('TOP');top.updateMatrixWorld(true);
  const front=createViewportCamera('FRONT');front.updateMatrixWorld(true);
  const side=createViewportCamera('SIDE');side.updateMatrixWorld(true);
  expect(top.getWorldDirection(new THREE.Vector3()).y).toBeCloseTo(-1);
  expect(front.getWorldDirection(new THREE.Vector3()).z).toBeCloseTo(-1);
  expect(side.getWorldDirection(new THREE.Vector3()).x).toBeCloseTo(-1);
 });
 it('updates the orthographic frustum when the viewport resizes',()=>{
  const camera=createViewportCamera('TOP',1) as THREE.OrthographicCamera;
  resizeViewportCamera(camera,2);
  expect(camera.left).toBe(-180);
  expect(camera.right).toBe(180);
  expect(camera.top).toBe(90);
  expect(camera.bottom).toBe(-90);
 });
 it('updates the perspective aspect ratio when the viewport resizes',()=>{
  const camera=createViewportCamera('PERSPECTIVE',1) as THREE.PerspectiveCamera;
  resizeViewportCamera(camera,2);
  expect(camera.aspect).toBe(2);
 });
});
