import * as THREE from 'three';
/** Renderer seam: WebGL2 today; WebGPURenderer+TSL is the plan §3 target —
 *  swap inside this file only, gameplay never touches the renderer directly.
 *  ACES filmic tone mapping + PCF-soft shadows for the emissive-heavy arena;
 *  pixel ratio capped for phone thermals (the in-game quality scaler in
 *  Game/beta2 lowers it further per tier and toggles shadows/bloom). */

export const QUALITY_TIERS=['low','medium','high','ultra'] as const;

/** Initial pixel-ratio cap: 1.75 on touch (thermals/battery), 2 on desktop
 *  (crisp menu text/edges). The quality scaler may only lower it from here. */
export function cappedPixelRatio(cap?:number){
  const coarse=typeof matchMedia==='function'&&
    matchMedia('(pointer: coarse)').matches;
  return Math.min(devicePixelRatio||1,cap??(coarse?1:2));
}

let maxAnisotropyCap=4;
/** Highest anisotropy the GPU reports (clamped to 8 — beyond that the cost
 *  buys nothing on 256px procedural textures). Valid after createRenderer. */
export function maxAnisotropy(){return maxAnisotropyCap}

/** Raise every texture under `root` to the anisotropy cap. Procedural world
 *  textures set it at creation; call this after GLB loads so model textures
 *  (floor-grazing angles especially) stop shimmering. Safe to re-run. */
export function applyAnisotropy(root:THREE.Object3D){
  const seen=new Set<THREE.Texture>();
  root.traverse((obj)=>{
    const mesh=obj as THREE.Mesh;
    const materials=Array.isArray(mesh.material)
      ?mesh.material:mesh.material?[mesh.material]:[];
    for(const material of materials){
      for(const value of Object.values(material as unknown as
          Record<string,unknown>)){
        if(value instanceof THREE.Texture&&!seen.has(value)){
          seen.add(value);
          if(value.anisotropy!==maxAnisotropyCap){
            value.anisotropy=maxAnisotropyCap;
            value.needsUpdate=true;
          }
        }
      }
    }
  });
}

export function createRenderer(canvas:HTMLCanvasElement){
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:!coarse,
    powerPreference:coarse?'default':'high-performance',stencil:false});
  maxAnisotropyCap=Math.min(coarse?2:8,renderer.capabilities.getMaxAnisotropy()||1);
  renderer.setPixelRatio(cappedPixelRatio());
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=coarse?THREE.PCFShadowMap:THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.32;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.setClearColor(0x07030f,1);
  // Draw-call audit: accumulate across composer passes; Game resets
  // per frame and publishes window.__dreamfallStats.
  renderer.info.autoReset=false;
  // innerWidth/innerHeight stay the single source of truth — Game's camera
  // aspect uses the same values, so canvas and projection never disagree.
  // orientation/fullscreen changes also fire resize in modern browsers, but
  // listen explicitly: some Android WebViews report the new size late.
  let lastW=0,lastH=0;
  const resize=()=>{
    if(innerWidth===lastW&&innerHeight===lastH)return;
    lastW=innerWidth;lastH=innerHeight;
    renderer.setSize(innerWidth,innerHeight);
  };
  addEventListener('resize',resize);
  addEventListener('orientationchange',resize);
  document.addEventListener('fullscreenchange',resize);
  resize();
  // GPU context loss (tab switch / driver reset on phones): preventDefault
  // opts into restoration instead of a permanently black canvas.
  canvas.addEventListener('webglcontextlost',(e)=>e.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{lastW=0;resize()});
  return renderer;
}

export type QualityTier=typeof QUALITY_TIERS[number];

/** Shadow-map resolution per tier (0.10 lighting pass). The quality
 *  scaler in Game/beta2 decides the tier and toggles shadowMap.enabled;
 *  it never applied its shadowMapSize, so post.setTier calls this.
 *  Ultra is 4096 only on fine-pointer (desktop) GPUs — 4096² depth on a
 *  phone is bandwidth the frame does not have. */
export const SHADOW_TIERS:Record<QualityTier,number>={
  low:512,medium:1024,high:2048,ultra:4096,
};
export function shadowMapSizeFor(tier:QualityTier,coarsePointer:boolean){
  const size=SHADOW_TIERS[tier];
  return coarsePointer?Math.min(size,2048):size;
}
/** Resize every shadow-casting directional light in the scene to the
 *  tier's map size. Disposes the old target so three reallocates.
 *  Returns how many lights changed (0 = already at size / no casters). */
export function applyShadowTier(scene:THREE.Scene,tier:QualityTier):number{
  const coarse=typeof matchMedia==='function'&&
    matchMedia('(pointer: coarse)').matches;
  const size=shadowMapSizeFor(tier,coarse);
  let changed=0;
  scene.traverse(o=>{
    const light=o as THREE.DirectionalLight;
    if(!light.isDirectionalLight||!light.castShadow)return;
    if(light.shadow.mapSize.x===size&&light.shadow.mapSize.y===size)return;
    light.shadow.mapSize.set(size,size);
    if(light.shadow.map){light.shadow.map.dispose();light.shadow.map=null}
    // tighter normal bias at higher res: less peter-panning on trim
    light.shadow.normalBias=size>=4096?0.03:size>=2048?0.05:0.08;
    changed++;
  });
  return changed;
}
