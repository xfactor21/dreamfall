import {useEffect,useState} from 'react';
import * as THREE from 'three';
import {assets,type AssetRef} from '../assets';
import {disposeObject} from '../characters/operatorMesh';

/** Preview ON the card (Mega Upgrade A1): every operator/weapon/store
 *  card shows its real 3D model. One shared offscreen renderer renders
 *  thumbnails through a queue and caches data URLs — 20+ cards must not
 *  create 20+ WebGL contexts (browsers kill them past ~8-16). Selecting
 *  a card still brings up the big animated AssetPreview stage. */
const cache=new Map<string,string>();
const waiters=new Map<string,((url:string)=>void)[]>();
let queue:AssetRef[]=[];
let busy=false;
let renderer:THREE.WebGLRenderer|null=null;

async function renderThumb(ref:AssetRef):Promise<string>{
  if(!renderer){
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,
      preserveDrawingBuffer:true});
    renderer.setSize(240,240);
    renderer.setPixelRatio(1);
  }
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(36,1,0.05,60);
  scene.add(new THREE.AmbientLight('#cfc4ff',1.25));
  const key=new THREE.DirectionalLight('#ffffff',2.6);
  key.position.set(2.5,4,3);scene.add(key);
  const rim=new THREE.PointLight('#ff2d95',16,14,1.8);
  rim.position.set(-2.4,1.8,-2);scene.add(rim);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(0.85,1,0.12,32),
    new THREE.MeshStandardMaterial({color:'#1d0f3d',roughness:0.45,metalness:0.6}));
  disc.position.y=-0.06;scene.add(disc);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.88,0.035,10,40),
    new THREE.MeshStandardMaterial({color:'#ff2d95',emissive:'#ff2d95',
      emissiveIntensity:1.6}));
  ring.rotation.x=Math.PI/2;ring.position.y=0.02;scene.add(ring);
  const {group}=await assets.load(ref);
  const box=new THREE.Box3().setFromObject(group);
  const size=box.getSize(new THREE.Vector3());
  const centre=box.getCenter(new THREE.Vector3());
  const holder=new THREE.Group();holder.add(group);scene.add(holder);
  if(ref.category==='weapon'||ref.category==='weaponLook'){
    group.position.set(-centre.x,0.85-centre.y,-centre.z);
    group.rotation.y=Math.PI/2.6;
    const fit=1.55/Math.max(size.x,size.y,size.z,0.001);
    group.scale.setScalar(Math.min(fit,2.2));
    camera.position.set(1.6,1.5,2.9);camera.lookAt(0,0.85,0);
  }else{
    const h=Math.max(size.y,0.001);
    group.scale.setScalar(1.95/h);
    group.position.set(-centre.x*1.95/h,-box.min.y*1.95/h,-centre.z*1.95/h);
    holder.rotation.y=0.55;
    camera.position.set(1.9,1.7,3.9);camera.lookAt(0,1.0,0);
  }
  renderer.render(scene,camera);
  const url=renderer.domElement.toDataURL('image/png');
  disposeObject(holder);disposeObject(disc);disposeObject(ring);
  return url;
}
function pump(){
  if(busy)return;
  const ref=queue.shift();
  if(!ref)return;
  busy=true;
  const key=`${ref.category}:${ref.id}`;
  renderThumb(ref).then(url=>{
    cache.set(key,url);
    waiters.get(key)?.forEach(fn=>fn(url));
    waiters.delete(key);
  }).catch(()=>{waiters.delete(key)})
    .finally(()=>{busy=false;pump()});
}
export function CardThumb({category,id,accent,label}:{
  category:AssetRef['category'];id:string;accent?:string;label:string;
}){
  const key=`${category}:${id}`;
  const [url,setUrl]=useState<string|undefined>(()=>cache.get(key));
  useEffect(()=>{
    if(cache.has(key)){setUrl(cache.get(key));return}
    let live=true;
    const fn=(u:string)=>{if(live)setUrl(u)};
    const list=waiters.get(key)??[];
    list.push(fn);waiters.set(key,list);
    if(list.length===1){queue.push({category,id});pump()}
    return()=>{live=false};
  },[key,category,id]);
  return(<div className="card-thumb" style={{borderColor:accent}}
    role="img" aria-label={`3D preview: ${label}`}>
    {url?<img src={url} alt=""/>:<span className="card-thumb-loading">✕</span>}
  </div>);
}
