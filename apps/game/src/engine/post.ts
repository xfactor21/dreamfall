import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

/** B1 post: MSAA HDR composer + tiered bloom (half-res) + subtle vignette
 *  over the neon emissive look. Quality scaler gates it: ultra/high = full,
 *  medium = weaker bloom, low = direct render (no composer cost on weak
 *  phones). Any composer failure falls back to direct rendering — post must
 *  never break play. OutputPass applies the renderer's ACES tone mapping +
 *  sRGB output, so direct and composer paths match. */
export interface PostRig{
  render:(scene:THREE.Scene,camera:THREE.Camera)=>void;
  setTier:(tier:'low'|'medium'|'high'|'ultra')=>void;
  dispose:()=>void;
}

/** Cheap final grade in linear HDR (before OutputPass): gentle vignette to
 *  focus the arena centre + a whisper of saturation for the neon palette. */
const GradeShader={
  uniforms:{
    tDiffuse:{value:null as THREE.Texture|null},
    vignette:{value:0.32},
    saturation:{value:1.06},
  },
  vertexShader:/* glsl */`
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*
      vec4(position,1.0);}`,
  fragmentShader:/* glsl */`
    uniform sampler2D tDiffuse;
    uniform float vignette;
    uniform float saturation;
    varying vec2 vUv;
    void main(){
      vec4 c=texture2D(tDiffuse,vUv);
      float luma=dot(c.rgb,vec3(0.2126,0.7152,0.0722));
      c.rgb=mix(vec3(luma),c.rgb,saturation);
      float d=distance(vUv,vec2(0.5));
      c.rgb*=1.0-vignette*smoothstep(0.45,0.95,d);
      gl_FragColor=c;
    }`,
};

export function createPost(renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.Camera):PostRig{
  let composer:EffectComposer|null=null;
  let bloom:UnrealBloomPass|null=null;
  let grade:ShaderPass|null=null;
  let enabled=true;
  try{
    const size=new THREE.Vector2();
    renderer.getSize(size);
    // The canvas `antialias:true` does not apply inside a composer — give
    // the HDR target MSAA samples (WebGL2) so edges stay clean with bloom.
    // 4 samples desktop / 2 on coarse pointers (bandwidth on phones).
    const coarse=typeof matchMedia==='function'&&
      matchMedia('(pointer: coarse)').matches;
    const target=new THREE.WebGLRenderTarget(
      Math.max(2,size.x),Math.max(2,size.y),{
        type:THREE.HalfFloatType,
        samples:renderer.capabilities.isWebGL2?(coarse?2:4):0,
      });
    composer=new EffectComposer(renderer,target);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth,innerHeight);
    composer.addPass(new RenderPass(scene,camera));
    bloom=new UnrealBloomPass(
      new THREE.Vector2(Math.max(2,size.x/2),Math.max(2,size.y/2)),
      0.55,0.55,0.78);
    composer.addPass(bloom);
    grade=new ShaderPass(GradeShader);
    composer.addPass(grade);
    composer.addPass(new OutputPass());
  }catch{composer=null;bloom=null;grade=null;enabled=false}
  const onResize=()=>{
    if(!composer)return;
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth,innerHeight);
  };
  addEventListener('resize',onResize);
  addEventListener('orientationchange',onResize);
  document.addEventListener('fullscreenchange',onResize);
  return{
    render(s,c){
      if(enabled&&composer){
        try{composer.render();return}catch{enabled=false}
      }
      renderer.render(s,c);
    },
    setTier(tier){
      if(!composer||!bloom)return;
      enabled=tier!=='low';
      bloom.strength=tier==='ultra'?0.72:tier==='high'?0.55:0.34;
      bloom.radius=tier==='ultra'?0.65:0.5;
      if(grade){
        grade.uniforms.vignette!.value=tier==='medium'?0.22:0.32;
        grade.uniforms.saturation!.value=tier==='ultra'?1.09:1.06;
      }
      onResize(); // re-sync pixel ratio after the scaler changed it
    },
    dispose(){
      removeEventListener('resize',onResize);
      removeEventListener('orientationchange',onResize);
      document.removeEventListener('fullscreenchange',onResize);
      bloom?.dispose();
      composer?.dispose();
    },
  };
}
