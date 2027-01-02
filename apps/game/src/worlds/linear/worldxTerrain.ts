export interface WorldXRuntimeTerrainMaterial{
 id:string;name:string;color:string;textureAsset?:string;textureMimeType?:string;
 textureDataUrl?:string;uvScale?:number;
}
export interface WorldXRuntimeTerrain{
 width:number;depth:number;resolution:number;heights:number[];baseHeight:number;
 weights?:number[][];paint?:number[];materials:WorldXRuntimeTerrainMaterial[];
 textureAsset?:string;textureMimeType?:string;textureDataUrl?:string;
 uvScale?:number;uvRotation?:number;uvOffsetX?:number;uvOffsetY?:number;
}
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
function gridPoint(terrain:WorldXRuntimeTerrain,x:number,z:number){
 const {width,depth,resolution}=terrain;
 if(x< -width/2||x>width/2||z< -depth/2||z>depth/2)return null;
 const gx=clamp((x+width/2)/(width/(resolution-1)),0,resolution-1);
 const gz=clamp((z+depth/2)/(depth/(resolution-1)),0,resolution-1);
 const x0=Math.floor(gx),z0=Math.floor(gz),x1=Math.min(resolution-1,x0+1),z1=Math.min(resolution-1,z0+1);
 return {x0,x1,z0,z1,tx:gx-x0,tz:gz-z0};
}
function bilinear(a:number,b:number,c:number,d:number,tx:number,tz:number){
 return (a*(1-tx)+b*tx)*(1-tz)+(c*(1-tx)+d*tx)*tz;
}
export function sampleWorldXTerrainHeight(terrain:WorldXRuntimeTerrain,x:number,z:number):number|null{
 const grid=gridPoint(terrain,x,z);if(!grid)return null;
 const {x0,x1,z0,z1,tx,tz}=grid,values=terrain.heights;
 const at=(row:number,col:number)=>values[row*terrain.resolution+col]??terrain.baseHeight;
 return bilinear(at(z0,x0),at(z0,x1),at(z1,x0),at(z1,x1),tx,tz);
}
/** Bilinearly samples authored per-layer weights and renormalizes them for the runtime ground shader. */
export function sampleWorldXTerrainWeights(terrain:WorldXRuntimeTerrain,x:number,z:number):number[]{
 const count=Math.max(1,terrain.materials?.length??1),fallback=Array.from({length:count},(_,index)=>index===0?1:0);
 const grid=gridPoint(terrain,x,z);if(!grid)return fallback;
 const {x0,x1,z0,z1,tx,tz}=grid,weights=terrain.weights,paint=terrain.paint;
 const sample=(row:number,col:number,index:number)=>{
  const cell=row*terrain.resolution+col;
  if(weights?.[cell]?.length===count)return clamp(Number(weights[cell]![index]??0),0,1);
  return index===(paint?.[cell]??0)?1:0;
 };
 const result=Array.from({length:count},(_,index)=>bilinear(sample(z0,x0,index),sample(z0,x1,index),sample(z1,x0,index),sample(z1,x1,index),tx,tz));
 const total=result.reduce((sum,value)=>sum+value,0);
 return total>1e-8?result.map(value=>value/total):fallback;
}
