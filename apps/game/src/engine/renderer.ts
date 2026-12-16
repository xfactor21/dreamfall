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
  return Math.min(devicePixelRatio||1,cap??(coarse?1.75:2));
}

let maxAnisotropyCap=8;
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
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,
    powerPreference:'high-performance',stencil:false});
  maxAnisotropyCap=Math.min(8,renderer.capabilities.getMaxAnisotropy()||1);
  renderer.setPixelRatio(cappedPixelRatio());
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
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
