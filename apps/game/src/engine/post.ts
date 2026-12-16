import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import {FXAAPass} from 'three/addons/postprocessing/FXAAPass.js';
import {applyShadowTier,type QualityTier} from './renderer';

/** Post stack (0.10 lighting pass). Tier contract — the Game quality
 *  scaler picks the tier from frame time, so every expensive effect is
 *  self-protecting: if it blows the frame budget the scaler drops a tier
 *  and the effect turns off.
 *    low    direct render, no composer (weak phones, unchanged)
 *    medium bloom (weak) + grade + FXAA
 *    high   bloom + grade + GTAO (half-res, 8 samples) + FXAA
 *    ultra  bloom (strong) + grade + GTAO (3/4-res, 16 samples) + SMAA
 *           + chromatic aberration + film grain
 *  Grade = per-chapter colour grade (tint/saturation/contrast/lift/
 *  vignette/exposure) inferred from the scene fog colour at build time
 *  (both world builders set a distinct fog per theme) or set explicitly
 *  via setChapterGrade(). Dynamic exposure: a tiny luminance probe of
 *  the composer's HDR buffer every ~45 frames servos exposure toward a
 *  target mean, clamped tight and eased slowly — looking at the bright
 *  planet dims the frame a touch, entering the dark tower lifts it.
 *  Any pass/composer failure falls back to direct rendering: post must
 *  never break play. OutputPass applies ACES + sRGB, so direct and
 *  composer paths match; FXAA/SMAA run after it in LDR. */
export interface PostRig{
  render:(scene:THREE.Scene,camera:THREE.Camera)=>void;
  setTier:(tier:QualityTier)=>void;
  /** Chapter 1-6 or world/theme id ('clock','void','burrow',
   *  'wonderland','weave','monolith'). Unknown ids are ignored. */
  setChapterGrade:(chapter:number|string)=>void;
  dispose:()=>void;
}

export interface ChapterGrade{
  tint:[number,number,number]; saturation:number; contrast:number;
  lift:number; vignette:number; exposure:number;
}
export const CHAPTER_GRADES:Record<string,ChapterGrade>={
  // Ch.1 Gearheart Clocktower — warm brass
  clock:{tint:[1.07,1.0,0.9],saturation:1.05,contrast:1.03,lift:0.004,
    vignette:0.3,exposure:1.0},
  // Ch.2 Codefall Lake — cool cyan code-light
  void:{tint:[0.9,1.0,1.12],saturation:1.1,contrast:1.04,lift:0.002,
    vignette:0.34,exposure:1.02},
  // Ch.3 Hollow Elder — living green
  burrow:{tint:[0.94,1.08,0.94],saturation:1.07,contrast:1.0,lift:0.006,
    vignette:0.28,exposure:1.04},
  // Ch.4 Red Queen's Castle — rose
  wonderland:{tint:[1.09,0.94,1.03],saturation:1.08,contrast:1.02,
    lift:0.004,vignette:0.32,exposure:1.0},
  // Ch.5 Loom of Echoes — violet thread-light
  weave:{tint:[1.03,0.95,1.1],saturation:1.09,contrast:1.03,lift:0.003,
    vignette:0.33,exposure:1.01},
  // Ch.6 Black Door — ember, hardest contrast/vignette
  monolith:{tint:[1.11,0.91,0.87],saturation:1.04,contrast:1.07,
    lift:0.0,vignette:0.4,exposure:0.98},
};
const CHAPTER_ORDER=['clock','void','burrow','wonderland','weave','monolith'];
export function gradeForChapter(chapter:number|string):ChapterGrade|null{
  if(typeof chapter==='number'){
    const key=CHAPTER_ORDER[chapter-1];
    return key?CHAPTER_GRADES[key]!:null;
  }
  return CHAPTER_GRADES[chapter]??null;
}
/** Fog colours both builders use per theme (arena worlds.json + linear
 *  THEMES) — nearest match infers the grade with zero Game wiring. */
const FOG_GRADES:[string,string][]=[
  ['#201404','clock'],['#241040','clock'],
  ['#1c0a3d','void'],
  ['#082416','burrow'],['#0a2a18','burrow'],
  ['#2a0a2e','wonderland'],['#33103d','wonderland'],
  ['#1e0f45','weave'],['#2a104d','weave'],
  ['#18042a','monolith'],['#1c0830','monolith'],
];
export function gradeKeyForFog(fog:THREE.Color):string{
  let best='clock',bestD=Infinity;
  for(const [hex,key] of FOG_GRADES){
    const c=new THREE.Color(hex);
    const d=(c.r-fog.r)**2+(c.g-fog.g)**2+(c.b-fog.b)**2;
    if(d<bestD){bestD=d;best=key}
  }
  return best;
}

export interface TierPost{
  composer:boolean; bloomStrength:number; bloomRadius:number;
  gtao:boolean; gtaoScale:number; gtaoSamples:number; gtaoBlend:number;
  aa:'none'|'fxaa'|'smaa'; chromatic:number; grain:number;
}
export const TIER_POST:Record<QualityTier,TierPost>={
  low:{composer:false,bloomStrength:0,bloomRadius:0,gtao:false,
    gtaoScale:0,gtaoSamples:0,gtaoBlend:0,aa:'none',chromatic:0,grain:0},
  medium:{composer:true,bloomStrength:0.34,bloomRadius:0.5,gtao:false,
    gtaoScale:0,gtaoSamples:0,gtaoBlend:0,aa:'fxaa',chromatic:0,grain:0},
  high:{composer:true,bloomStrength:0.55,bloomRadius:0.55,gtao:true,
    gtaoScale:0.5,gtaoSamples:8,gtaoBlend:0.75,aa:'fxaa',
    chromatic:0.0012,grain:0},
  ultra:{composer:true,bloomStrength:0.72,bloomRadius:0.65,gtao:true,
    gtaoScale:0.75,gtaoSamples:16,gtaoBlend:0.9,aa:'smaa',
    chromatic:0.0022,grain:0.035},
};

/** One exposure-servo step (pure, unit-tested). avgLuma is the probed
 *  mean luminance of the graded HDR frame; exposure eases toward the
 *  value that would put the mean on target, clamped to [0.82,1.28] so
 *  adaptation is a nudge, never a swing. dt in seconds. */
export function exposureServoStep(current:number,avgLuma:number,
    dt:number,target=0.32):number{
  if(!Number.isFinite(avgLuma)||avgLuma<=0.001)return current;
  const desired=Math.min(1.28,Math.max(0.82,
    current*Math.pow(target/avgLuma,0.35)));
  const k=1-Math.exp(-Math.max(0,dt)*0.7); // ~1.4s time constant
  return current+(desired-current)*k;
}

/** Final grade in linear HDR (before OutputPass): chapter tint /
 *  saturation / contrast / lift / vignette, exposure, subtle chromatic
 *  aberration (radial, ultra/high), optional film grain (ultra). */
const GradeShader={
  uniforms:{
    tDiffuse:{value:null as THREE.Texture|null},
    uTint:{value:new THREE.Vector3(1,1,1)},
    uSaturation:{value:1.06},uContrast:{value:1.02},uLift:{value:0.003},
    uVignette:{value:0.32},uExposure:{value:1},
    uChromatic:{value:0},uGrain:{value:0},uTime:{value:0},
  },
  vertexShader:/* glsl */`
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*
      vec4(position,1.0);}`,
  fragmentShader:/* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec3 uTint;
    uniform float uSaturation,uContrast,uLift,uVignette,uExposure;
    uniform float uChromatic,uGrain,uTime;
    varying vec2 vUv;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))
      *43758.5453);}
    void main(){
      vec2 d=vUv-0.5;
      vec3 c;
      if(uChromatic>0.0001){
        vec2 off=d*uChromatic*length(d)*4.0;
        c=vec3(texture2D(tDiffuse,vUv+off).r,
               texture2D(tDiffuse,vUv).g,
               texture2D(tDiffuse,vUv-off).b);
      }else c=texture2D(tDiffuse,vUv).rgb;
      c*=uExposure*uTint;
      float luma=dot(c,vec3(0.2126,0.7152,0.0722));
      c=mix(vec3(luma),c,uSaturation);
      c=(c-0.18)*uContrast+0.18+uLift;
      c*=1.0-uVignette*smoothstep(0.45,0.95,length(d)*1.4142);
      if(uGrain>0.0001){
        float g=hash(vUv*vec2(1920.0,1080.0)+fract(uTime)*371.0)-0.5;
        c+=g*uGrain*(0.35+0.65*(1.0-clamp(luma,0.0,1.0)));
      }
      gl_FragColor=vec4(max(c,vec3(0.0)),1.0);
    }`,
};

/** IEEE 754 half-float decode for the exposure probe (pure, tested). */
export function decodeHalf(h:number):number{
  const sign=(h>>15)&1,exp=(h>>10)&0x1f,frac=h&0x3ff;
  if(exp===0)return (sign?-1:1)*(frac/1024)*Math.pow(2,-14);
  if(exp===31)return frac?NaN:(sign?-Infinity:Infinity);
  return (sign?-1:1)*(1+frac/1024)*Math.pow(2,exp-15);
}

/** GTAO with two fixes for this scene: render AO at a tier-scaled
 *  resolution (blend upscales bilinearly), and hide transparent /
 *  sprite / noAO objects during its G-buffer render so light shafts,
 *  water, glow planes and sky sprites don't write fake depth/normals
 *  (the stock pass only hides Points/Lines). Hiding happens inside
 *  this pass only — RenderPass already drew them into readBuffer. */
class DreamGtaoPass extends GTAOPass{
  scale=0.5;
  private hidden:THREE.Object3D[]=[];
  override setSize(width:number,height:number){
    super.setSize(Math.max(2,Math.floor(width*this.scale)),
      Math.max(2,Math.floor(height*this.scale)));
  }
  override render(renderer:THREE.WebGLRenderer,
      writeBuffer:THREE.WebGLRenderTarget,
      readBuffer:THREE.WebGLRenderTarget,
      deltaTime:number,maskActive:boolean){
    this.hidden.length=0;
    this.scene.traverse(o=>{
      if(!o.visible)return;
      const m=o as THREE.Mesh;
      const mat=m.material as THREE.Material|undefined;
      if((o as THREE.Sprite).isSprite||o.userData.noAO||
          (m.isMesh&&mat&&!Array.isArray(mat)&&mat.transparent)){
        o.visible=false;this.hidden.push(o);
      }
    });
    try{
      super.render(renderer,writeBuffer,readBuffer,deltaTime,maskActive);
    }finally{
      for(const o of this.hidden)o.visible=true;
      this.hidden.length=0;
    }
  }
}

export function createPost(renderer:THREE.WebGLRenderer,
  scene:THREE.Scene,camera:THREE.Camera):PostRig{
  let composer:EffectComposer|null=null;
  let bloom:UnrealBloomPass|null=null;
  let gtao:DreamGtaoPass|null=null;
  let grade:ShaderPass|null=null;
  let fxaa:FXAAPass|null=null;
  let smaa:SMAAPass|null=null;
  let enabled=true;
  let tier:QualityTier='high';
  let gradeDef:ChapterGrade=CHAPTER_GRADES[
    gradeKeyForFog((scene.fog as THREE.Fog|null)?.color
      ??new THREE.Color('#241040'))]!;
  let exposure=1;           // servo state, multiplies grade exposure
  let frame=0,lastProbe=0;
  const probeBuf=new Uint16Array(16*4*4); // HalfFloat RT readback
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
    gtao=new DreamGtaoPass(scene,camera,
      Math.max(2,size.x),Math.max(2,size.y));
    gtao.output=GTAOPass.OUTPUT.Default;
    composer.addPass(gtao);
    bloom=new UnrealBloomPass(
      new THREE.Vector2(Math.max(2,size.x/2),Math.max(2,size.y/2)),
      0.55,0.55,0.78);
    composer.addPass(bloom);
    grade=new ShaderPass(GradeShader);
    composer.addPass(grade);
    composer.addPass(new OutputPass());
    fxaa=new FXAAPass();
    composer.addPass(fxaa);
    smaa=new SMAAPass();
    composer.addPass(smaa);
  }catch{
    composer=null;bloom=null;gtao=null;grade=null;fxaa=null;smaa=null;
    enabled=false;
  }
  const applyGrade=()=>{
    if(!grade)return;
    const u=grade.uniforms;
    (u.uTint!.value as THREE.Vector3).set(...gradeDef.tint);
    u.uSaturation!.value=gradeDef.saturation;
    u.uContrast!.value=gradeDef.contrast;
    u.uLift!.value=gradeDef.lift;
    u.uVignette!.value=tier==='medium'
      ?gradeDef.vignette*0.7:gradeDef.vignette;
    u.uExposure!.value=gradeDef.exposure*exposure;
  };
  const applyTier=()=>{
    const t=TIER_POST[tier];
    enabled=t.composer&&!!composer;
    if(bloom){bloom.strength=t.bloomStrength;bloom.radius=t.bloomRadius}
    if(gtao){
      gtao.enabled=t.gtao;
      gtao.scale=t.gtaoScale||0.5;
      gtao.blendIntensity=t.gtaoBlend;
      if(t.gtao)gtao.updateGtaoMaterial({
        radius:0.55,distanceExponent:1,thickness:1,scale:1,
        samples:t.gtaoSamples,distanceFallOff:1,screenSpaceRadius:false});
    }
    if(fxaa)fxaa.enabled=t.aa==='fxaa';
    if(smaa)smaa.enabled=t.aa==='smaa';
    if(grade){
      grade.uniforms.uChromatic!.value=t.chromatic;
      grade.uniforms.uGrain!.value=t.grain;
    }
    applyGrade();
    applyShadowTier(scene,tier);
  };
  const onResize=()=>{
    if(!composer)return;
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth,innerHeight);
  };
  addEventListener('resize',onResize);
  addEventListener('orientationchange',onResize);
  document.addEventListener('fullscreenchange',onResize);
  applyTier();
  /** Dynamic exposure probe: read a 16x4 strip from the middle of the
   *  composer's readBuffer (after render it holds the AA pass input:
   *  graded, tone-mapped LDR). Tiny + infrequent; failure disables it. */
  let probeOk=true;
  const probeExposure=(now:number)=>{
    if(!probeOk||!composer||tier==='medium')return;
    if(frame%45!==0)return;
    try{
      const rt=composer.readBuffer;
      const w=rt.width,h=rt.height;
      if(w<32||h<16)return;
      renderer.readRenderTargetPixels(rt,
        Math.floor(w/2)-8,Math.floor(h/2)-2,16,4,probeBuf);
      let sum=0,n=0;
      for(let i=0;i<probeBuf.length;i+=4){
        const r=decodeHalf(probeBuf[i]!),g=decodeHalf(probeBuf[i+1]!),
          b=decodeHalf(probeBuf[i+2]!);
        if(Number.isFinite(r+g+b)){sum+=0.2126*r+0.7152*g+0.0722*b;n++}
      }
      if(!n)return;
      const dt=lastProbe?Math.min(2,(now-lastProbe)/1000):0.75;
      lastProbe=now;
      exposure=exposureServoStep(exposure,sum/n,dt);
      applyGrade();
    }catch{probeOk=false}
  };
  return{
    render(s,c){
      if(enabled&&composer){
        try{
          frame++;
          if(grade)grade.uniforms.uTime!.value=performance.now()/1000;
          composer.render();
          probeExposure(performance.now());
          return;
        }catch{enabled=false}
      }
      renderer.render(s,c);
    },
    setTier(next){
      tier=next;
      if(!composer){enabled=false;applyShadowTier(scene,tier);return}
      applyTier();
      onResize(); // re-sync pixel ratio after the scaler changed it
    },
    setChapterGrade(chapter){
      const g=gradeForChapter(chapter);
      if(!g)return;
      gradeDef=g;exposure=1;applyGrade();
    },
    dispose(){
      removeEventListener('resize',onResize);
      removeEventListener('orientationchange',onResize);
      document.removeEventListener('fullscreenchange',onResize);
      bloom?.dispose();gtao?.dispose();smaa?.dispose();
      composer?.dispose();
    },
  };
}
