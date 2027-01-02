export type TerrainBrushMode='raise'|'lower'|'flatten'|'smooth';
export interface TerrainDocument {width:number;depth:number;resolution:number;heights:number[];baseHeight:number}
export function createTerrain(width=96,depth=96,resolution=49):TerrainDocument{
 const size=Math.max(3,Math.floor(resolution));
 return {width,depth,resolution:size,baseHeight:0,heights:Array(size*size).fill(0)};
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
export function terrainHeightAt(terrain:TerrainDocument,x:number,z:number):number{
 const col=Math.max(0,Math.min(terrain.resolution-1,Math.round((x+terrain.width/2)/(terrain.width/(terrain.resolution-1)))));
 const row=Math.max(0,Math.min(terrain.resolution-1,Math.round((z+terrain.depth/2)/(terrain.depth/(terrain.resolution-1)))));
 return terrain.heights[row*terrain.resolution+col]??terrain.baseHeight;
}