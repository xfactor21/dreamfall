import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {CHAPTER_GRADES,gradeForChapter,gradeKeyForFog,TIER_POST,
  exposureServoStep,decodeHalf} from './post';
import {SHADOW_TIERS,shadowMapSizeFor,applyShadowTier} from './renderer';

describe('chapter colour grades',()=>{
  it('all six chapters + world ids resolve, unknown does not',()=>{
    for(let ch=1;ch<=6;ch++)expect(gradeForChapter(ch)).toBeTruthy();
    for(const id of Object.keys(CHAPTER_GRADES))
      expect(gradeForChapter(id)).toBe(CHAPTER_GRADES[id]);
    expect(gradeForChapter(0)).toBeNull();
    expect(gradeForChapter('nope')).toBeNull();
    expect(gradeForChapter(1)).toBe(CHAPTER_GRADES.clock);
    expect(gradeForChapter(6)).toBe(CHAPTER_GRADES.monolith);
  });
  it('grades stay subtle (tint/exposure near 1)',()=>{
    for(const g of Object.values(CHAPTER_GRADES)){
      for(const c of g.tint){expect(c).toBeGreaterThan(0.85);
        expect(c).toBeLessThan(1.15)}
      expect(g.exposure).toBeGreaterThan(0.9);
      expect(g.exposure).toBeLessThan(1.1);
      expect(g.vignette).toBeLessThanOrEqual(0.4);
    }
  });
  it('fog colour infers the right theme (both builders)',()=>{
    const cases:[string,string][]=[
      ['#201404','clock'],['#241040','clock'],['#1c0a3d','void'],
      ['#082416','burrow'],['#0a2a18','burrow'],
      ['#2a0a2e','wonderland'],['#33103d','wonderland'],
      ['#1e0f45','weave'],['#2a104d','weave'],
      ['#18042a','monolith'],['#1c0830','monolith']];
    for(const [hex,key] of cases)
      expect(gradeKeyForFog(new THREE.Color(hex))).toBe(key);
  });
});

describe('post tier contract',()=>{
  it('low is direct render, effects scale with tier',()=>{
    expect(TIER_POST.low.composer).toBe(false);
    expect(TIER_POST.medium.gtao).toBe(false);
    expect(TIER_POST.medium.aa).toBe('fxaa');
    expect(TIER_POST.high.gtao).toBe(true);
    expect(TIER_POST.high.gtaoScale).toBeLessThan(1);
    expect(TIER_POST.ultra.aa).toBe('smaa');
    expect(TIER_POST.ultra.gtaoSamples)
      .toBeGreaterThan(TIER_POST.high.gtaoSamples);
    expect(TIER_POST.ultra.grain).toBeGreaterThan(0);
    expect(TIER_POST.medium.grain).toBe(0);
    expect(TIER_POST.ultra.chromatic).toBeLessThan(0.005); // subtle
  });
});

describe('dynamic exposure servo',()=>{
  it('dark frame lifts exposure, bright frame lowers it',()=>{
    expect(exposureServoStep(1,0.08,1)).toBeGreaterThan(1);
    expect(exposureServoStep(1,0.8,1)).toBeLessThan(1);
    expect(exposureServoStep(1,0.32,1)).toBeCloseTo(1,5);
  });
  it('clamped and eased (no swings)',()=>{
    let e=1;
    for(let i=0;i<200;i++)e=exposureServoStep(e,0.01,0.75);
    expect(e).toBeLessThanOrEqual(1.28);
    e=1;
    for(let i=0;i<200;i++)e=exposureServoStep(e,2.5,0.75);
    expect(e).toBeGreaterThanOrEqual(0.82);
    // one probe step moves only partway
    expect(exposureServoStep(1,0.01,0.75)).toBeLessThan(1.15);
    expect(exposureServoStep(1,0,0.75)).toBe(1);
    expect(exposureServoStep(1,NaN,0.75)).toBe(1);
  });
});

describe('half-float decode (exposure probe)',()=>{
  it('known values',()=>{
    expect(decodeHalf(0x3c00)).toBe(1);
    expect(decodeHalf(0x3800)).toBe(0.5);
    expect(decodeHalf(0x0000)).toBe(0);
    expect(decodeHalf(0xbc00)).toBe(-1);
    expect(decodeHalf(0x3555)).toBeCloseTo(0.3333,3);
  });
});

describe('shadow tiers',()=>{
  it('sizes scale, coarse pointers capped at 2048',()=>{
    expect(SHADOW_TIERS.medium).toBe(1024);
    expect(shadowMapSizeFor('ultra',false)).toBe(4096);
    expect(shadowMapSizeFor('ultra',true)).toBe(2048);
    expect(shadowMapSizeFor('high',true)).toBe(2048);
  });
  it('applyShadowTier resizes casters only, idempotent',()=>{
    const scene=new THREE.Scene();
    const sun=new THREE.DirectionalLight();
    sun.castShadow=true; sun.shadow.mapSize.set(2048,2048);
    const fill=new THREE.DirectionalLight(); // not a caster
    fill.shadow.mapSize.set(512,512);
    scene.add(sun,fill);
    expect(applyShadowTier(scene,'medium')).toBe(1);
    expect(sun.shadow.mapSize.x).toBe(1024);
    expect(fill.shadow.mapSize.x).toBe(512);
    expect(applyShadowTier(scene,'medium')).toBe(0);
  });
});
