export type TerrainBrushMode='raise'|'lower'|'flatten'|'smooth';
export interface TerrainMaterial {id:string;name:string;color:string;textureAsset?:string;textureMimeType?:string;textureDataUrl?:string;uvScale?:number}
export const defaultTerrainMaterials:TerrainMaterial[]=[{id:'base',name:'Slate',color:'#31455c'},{id:'grass',name:'Grass',color:'#397a5b'},{id:'rock',name:'Rock',color:'#8a7b77'},{id:'sand',name:'Sand',color:'#b89a66'},{id:'ice',name:'Ice',color:'#7bc5d8'}];
export interface TerrainDocument {width:number;depth:number;resolution:number;heights:number[];baseHeight:number;paint?:number[];weights?:number[][];materials?:TerrainMaterial[];textureAsset?:string;textureMimeType?:string;textureDataUrl?:string;uvScale?:number;uvRotation?:number;uvOffsetX?:number;uvOffsetY?:number}
export function updateTerrainTexture(terrain:TerrainDocument,settings:Pick<TerrainDocument,'textureAsset'|'textureMimeType'|'uvScale'|'uvRotation'|'uvOffsetX'|'uvOffsetY'>):TerrainDocument{
 const asset=settings.textureAsset;
 if(asset!==undefined&&asset!==''){
  const parts=asset.split('/');
  if(asset.startsWith('/')||asset.includes('\\')||parts.some(part=>!part||part==='.'||part==='..'||part.includes(':')))throw new Error('Terrain texture must use a safe project-relative asset path.');
 }
 if(settings.textureMimeType!==undefined&&!settings.textureMimeType.startsWith('image/'))throw new Error('Terrain texture must be an image asset.');
 const scale=settings.uvScale??terrain.uvScale??4,rotation=settings.uvRotation??terrain.uvRotation??0,offsetX=settings.uvOffsetX??terrain.uvOffsetX??0,offsetY=settings.uvOffsetY??terrain.uvOffsetY??0;
 if(!Number.isFinite(scale)||scale<.1||scale>128)throw new Error('Terrain UV scale must be between 0.1 and 128.');
 if(!Number.isFinite(rotation)||rotation< -360||rotation>360)throw new Error('Terrain UV rotation must be between -360 and 360 degrees.');
 if(!Number.isFinite(offsetX)||offsetX< -10||offsetX>10||!Number.isFinite(offsetY)||offsetY< -10||offsetY>10)throw new Error('Terrain UV offsets must be between -10 and 10.');
 const textureChanged=Object.prototype.hasOwnProperty.call(settings,'textureAsset')&&(settings.textureAsset===undefined||settings.textureAsset!==terrain.textureAsset);return {...terrain,...settings,...(textureChanged?{textureDataUrl:undefined}:{}),uvScale:scale,uvRotation:rotation,uvOffsetX:offsetX,uvOffsetY:offsetY};
}
export function updateTerrainMaterialTexture(terrain:TerrainDocument,index:number,settings:Pick<TerrainMaterial,'textureAsset'|'textureMimeType'|'uvScale'>):TerrainDocument{
 const materials=(terrain.materials?.length?terrain.materials:defaultTerrainMaterials).map(material=>({...material}));
 if(!Number.isInteger(index)||index<0||index>=materials.length)throw new Error('Terrain material index is out of range.');
 const asset=settings.textureAsset;
 if(asset!==undefined&&asset!==''){const parts=asset.split('/');if(!asset.startsWith('assets/')||asset.startsWith('/')||asset.includes('\\')||parts.some(part=>!part||part==='.'||part==='..'||part.includes(':')))throw new Error('Terrain material texture must use a safe project-relative asset path under assets/.' )}
 if(settings.textureMimeType!==undefined&&!settings.textureMimeType.startsWith('image/'))throw new Error('Terrain material texture must be an image asset.');
 const scale=settings.uvScale??materials[index]!.uvScale??terrain.uvScale??4;
 if(!Number.isFinite(scale)||scale<.1||scale>128)throw new Error('Terrain material UV scale must be between 0.1 and 128.');
 const textureChanged=Object.prototype.hasOwnProperty.call(settings,'textureAsset')&&(settings.textureAsset===undefined||settings.textureAsset!==materials[index]!.textureAsset);materials[index]={...materials[index]!,...settings,...(textureChanged?{textureDataUrl:undefined}:{}),uvScale:scale};
 return {...terrain,materials};
}
export function createTerrain(width=96,depth=96,resolution=49):TerrainDocument{
 const size=Math.max(3,Math.floor(resolution));
 const materials=defaultTerrainMaterials.map(material=>({...material}));return {width,depth,resolution:size,baseHeight:0,heights:Array(size*size).fill(0),paint:Array(size*size).fill(0),weights:Array.from({length:size*size},()=>materials.map((_,index)=>index===0?1:0)),materials};
}
export function sculptTerrain(terrain:TerrainDocument,x:number,z:number,radius:number,strength:number,mode:TerrainBrushMode):TerrainDocument{
 const {resolution,width,depth}=terrain;
 if(resolution<3||terrain.heights.length!==resolution*resolution)throw new Error('Invalid terrain heightfield.');
 const safeRadius=Math.max(.01,radius),next=[...terrain.heights];
 const spacingX=width/(resolution-1),spacingZ=depth/(resolution-1);
 const centerX=Math.max(0,Math.min(resolution-1,Math.round((x+width/2)/spacingX)));
 const centerZ=Math.max(0,Math.min(resolution-1,Math.round((z+depth/2)/spacingZ)));
 const centerHeight=terrain.heights[centerZ*resolution+centerX]??terrain.baseHeight;
 const snapshot=[...terrain.heights];
 for(let row=0;row<resolution;row++)for(let col=0;col<resolution;col++){
  const worldX=-width/2+col*spacingX,worldZ=-depth/2+row*spacingZ;
  const distance=Math.hypot(worldX-x,worldZ-z);if(distance>safeRadius)continue;
  const falloff=1-distance/safeRadius,index=row*resolution+col,current=snapshot[index]??terrain.baseHeight;
  if(mode==='raise')next[index]=current+strength*falloff;
  else if(mode==='lower')next[index]=current-Math.abs(strength)*falloff;
  else if(mode==='flatten')next[index]=current+(centerHeight-current)*Math.min(1,Math.max(0,strength)*falloff);
  else{
   let total=0,count=0;
   for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const nx=col+dx,nz=row+dz;if(nx>=0&&nx<resolution&&nz>=0&&nz<resolution){total+=snapshot[nz*resolution+nx]??current;count++}}
   const average=count?total/count:current;next[index]=current+(average-current)*Math.min(1,Math.max(0,strength)*falloff);
  }
 }
 return {...terrain,heights:next};
}
export function paintTerrain(terrain:TerrainDocument,x:number,z:number,radius:number,materialIndex:number,strength=1):TerrainDocument{
 const {resolution,width,depth}=terrain;
 if(resolution<3||terrain.heights.length!==resolution*resolution)throw new Error('Invalid terrain heightfield.');
 const materials=terrain.materials?.length?terrain.materials:defaultTerrainMaterials;
 const selected=Math.max(0,Math.min(materials.length-1,Math.floor(materialIndex)));
 const paint=terrain.paint&&terrain.paint.length===resolution*resolution?[...terrain.paint]:Array(resolution*resolution).fill(0);
 const weights=terrain.weights&&terrain.weights.length===resolution*resolution?terrain.weights.map((row,index)=>Array.isArray(row)&&row.length===materials.length&&row.every(value=>Number.isFinite(value)&&value>=0)&&Math.abs(row.reduce((sum,value)=>sum+value,0)-1)<1e-6?[...row]:materials.map((_,material)=>material===paint[index]?1:0)):paint.map(value=>materials.map((_,material)=>material===value?1:0));
 const safeRadius=Math.max(.01,radius),spacingX=width/(resolution-1),spacingZ=depth/(resolution-1),influence=Math.max(0,Math.min(1,strength));
 for(let row=0;row<resolution;row++)for(let col=0;col<resolution;col++){
  const worldX=-width/2+col*spacingX,worldZ=-depth/2+row*spacingZ,distance=Math.hypot(worldX-x,worldZ-z);
  if(distance>safeRadius)continue;
  const falloff=1-distance/safeRadius,amount=falloff*influence;if(amount<=0)continue;
  const index=row*resolution+col,current=weights[index]??materials.map((_,material)=>material===paint[index]?1:0),next=current.map(value=>value*(1-amount));next[selected]=(next[selected]??0)+amount;
  const total=next.reduce((sum,value)=>sum+value,0);weights[index]=total>0?next.map(value=>value/total):materials.map((_,material)=>material===selected?1:0);
  paint[index]=weights[index].reduce((best,value,material)=>value>weights[index][best]?material:best,0);
 }
 return {...terrain,paint,weights,materials};
}
export function terrainHeightAt(terrain:TerrainDocument,x:number,z:number):number{
 const col=Math.max(0,Math.min(terrain.resolution-1,Math.round((x+terrain.width/2)/(terrain.width/(terrain.resolution-1)))));
 const row=Math.max(0,Math.min(terrain.resolution-1,Math.round((z+terrain.depth/2)/(terrain.depth/(terrain.resolution-1)))));
 return terrain.heights[row*terrain.resolution+col]??terrain.baseHeight;
}