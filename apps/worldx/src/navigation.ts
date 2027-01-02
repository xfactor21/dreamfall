import type {WorldDocument,WorldEntity} from './worldSchema';
import {terrainHeightAt} from './terrain';

export interface NavigationPoint {x:number;y:number;z:number}
export interface NavigationPolygon {id:number;vertices:[NavigationPoint,NavigationPoint,NavigationPoint,NavigationPoint];cellCount:number;maxCornerStep:number;neighbors:number[]}
export interface NavigationResult {
 schema:'worldx-navigation-grid/v4';
 origin:{x:number;z:number};
 walkableMask:number[];
 edgeMask:number[];
 polygons:NavigationPolygon[];
 agentRadius:number;
 agentHeight:number;
 maxSlope:number;
 maxStep:number;
 reachable:boolean;
 path:NavigationPoint[];
 pathDistance:number;
 reachablePercent:number;
 walkableCount:number;
 blockedCount:number;
 columns:number;
 rows:number;
 cellSize:number;
 issues:string[];
}

function isBlocked(x:number,z:number,entities:WorldEntity[],clearance:number,agentHeight:number):boolean{
 return entities.some(entity=>{
  if(!entity.visible||(entity.kind!=='barrier'&&entity.kind!=='cover'&&!(entity.kind==='mesh'&&entity.source?.navObstacle===true)))return false;
  if(Math.max(.1,entity.transform.sy*3)<agentHeight*.45)return false;
  const dx=x-entity.transform.x,dz=z-entity.transform.z,cos=Math.cos(entity.transform.ry),sin=Math.sin(entity.transform.ry);
  const localX=dx*cos+dz*sin,localZ=-dx*sin+dz*cos;
  const length=Math.max(.1,entity.transform.sx*3),width=Math.max(.1,entity.transform.sz*3);
  return Math.abs(localX)<=length/2+clearance&&Math.abs(localZ)<=width/2+clearance;
 });
}
function smoothPath(path:NavigationPoint[],cellSize:number,walkable:Uint8Array,columns:number,rows:number,minX:number,minZ:number,terrain:WorldDocument['terrain'],maxStep:number):NavigationPoint[]{
 if(path.length<3)return path;
 const clear=(a:NavigationPoint,b:NavigationPoint)=>{
  const distance=Math.hypot(b.x-a.x,b.z-a.z),steps=Math.max(1,Math.ceil(distance/(cellSize*.4)));
  for(let i=1;i<steps;i++){
   const t=i/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,col=Math.round((x-minX)/cellSize),row=Math.round((z-minZ)/cellSize);
   if(col<0||row<0||col>=columns||row>=rows||!walkable[row*columns+col])return false;
   if(terrain&&Math.abs(terrainHeightAt(terrain,x,z)-terrainHeightAt(terrain,a.x+(b.x-a.x)*(i-1)/steps,a.z+(b.z-a.z)*(i-1)/steps))>maxStep)return false;
  }
  return true;
 };
 const output=[path[0]!];let anchor=0;
 while(anchor<path.length-1){let candidate=path.length-1;while(candidate>anchor+1&&!clear(path[anchor]!,path[candidate]!))candidate--;output.push(path[candidate]!);anchor=candidate}
 return output;
}
function rectangleBake(walkable:Uint8Array,edgeMask:Uint8Array,columns:number,rows:number,minX:number,minZ:number,size:number,terrain:WorldDocument['terrain'],maxStep:number):NavigationPolygon[]{
 const visited=new Uint8Array(walkable.length),polygonForCell=new Int32Array(walkable.length).fill(-1),polygons:NavigationPolygon[]=[];
 for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
  const origin=row*columns+col;if(!walkable[origin]||visited[origin])continue;
  let endCol=col;
  while(endCol+1<columns&&walkable[row*columns+endCol+1]&&!visited[row*columns+endCol+1]&&(!terrain||Math.abs(terrainHeightAt(terrain,minX+(endCol+1)*size,minZ+row*size)-terrainHeightAt(terrain,minX+endCol*size,minZ+row*size))<=maxStep))endCol++;
  let endRow=row;
  rowExpand:while(endRow+1<rows){
   for(let x=col;x<=endCol;x++){
    const index=(endRow+1)*columns+x;
    if(!walkable[index]||visited[index]||(terrain&&Math.abs(terrainHeightAt(terrain,minX+x*size,minZ+(endRow+1)*size)-terrainHeightAt(terrain,minX+x*size,minZ+endRow*size))>maxStep))break rowExpand;
   }
   endRow++;
  }
  const polygonId=polygons.length;
  for(let y=row;y<=endRow;y++)for(let x=col;x<=endCol;x++){const index=y*columns+x;visited[index]=1;polygonForCell[index]=polygonId}
  const left=minX+(col-.5)*size,right=minX+(endCol+.5)*size,top=minZ+(row-.5)*size,bottom=minZ+(endRow+.5)*size;
  const height=(x:number,z:number)=>terrain?terrainHeightAt(terrain,x,z):0;
  const corners:[NavigationPoint,NavigationPoint,NavigationPoint,NavigationPoint]=[{x:left,y:height(left,top),z:top},{x:right,y:height(right,top),z:top},{x:right,y:height(right,bottom),z:bottom},{x:left,y:height(left,bottom),z:bottom}];
  const maxCornerStep=Math.max(...corners.map((point,index)=>Math.abs(point.y-corners[(index+1)%4]!.y)));
  polygons.push({id:polygonId,vertices:corners,cellCount:(endCol-col+1)*(endRow-row+1),maxCornerStep,neighbors:[]});
 }
 const neighbors=polygons.map(()=>new Set<number>()),directions=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
 for(let index=0;index<walkable.length;index++){
  const from=polygonForCell[index];if(from<0)continue;
  const row=Math.floor(index/columns),col=index%columns;
  for(let directionIndex=0;directionIndex<directions.length;directionIndex++){
   if(!((edgeMask[index]??0)&(1<<directionIndex)))continue;
   const [dx,dz]=directions[directionIndex]!,nx=col+dx,nz=row+dz;
   if(nx<0||nz<0||nx>=columns||nz>=rows)continue;
   const to=polygonForCell[nz*columns+nx];if(to>=0&&to!==from)neighbors[from]!.add(to);
  }
 }
 return polygons.map((polygon,index)=>({...polygon,neighbors:[...neighbors[index]!].sort((left,right)=>left-right)}));
}
export function analyzeNavigation(world:WorldDocument,cellSize=2,clearance=.35,maxSlope=.9,agentHeight=1.8,maxStep=.45):NavigationResult{
 const size=Math.max(.5,Math.min(8,Number.isFinite(cellSize)?cellSize:2)),safeClearance=Math.max(0,Math.min(8,Number.isFinite(clearance)?clearance:.35)),safeMaxSlope=Math.max(.05,Math.min(2.5,Number.isFinite(maxSlope)?maxSlope:.9)),safeAgentHeight=Math.max(.5,Math.min(5,Number.isFinite(agentHeight)?agentHeight:1.8)),safeMaxStep=Math.max(.05,Math.min(2,Number.isFinite(maxStep)?maxStep:.45));
 const terrain=world.terrain,entities=world.entities,start=entities.find(entity=>entity.kind==='start'),finish=entities.find(entity=>entity.kind==='finish'),issues:string[]=[];
 if(!start)issues.push('Add a start marker before navigation analysis.');
 if(!finish)issues.push('Add a finish marker before navigation analysis.');
 const minX=terrain?-terrain.width/2:(entities.length?Math.min(...entities.map(entity=>entity.transform.x))-8:-32),maxX=terrain?terrain.width/2:(entities.length?Math.max(...entities.map(entity=>entity.transform.x))+8:32),minZ=terrain?-terrain.depth/2:(entities.length?Math.min(...entities.map(entity=>entity.transform.z))-8:-32),maxZ=terrain?terrain.depth/2:(entities.length?Math.max(...entities.map(entity=>entity.transform.z))+8:32);
 const columns=Math.max(3,Math.min(512,Math.ceil((maxX-minX)/size)+1)),rows=Math.max(3,Math.min(512,Math.ceil((maxZ-minZ)/size)+1)),count=columns*rows,walkable=new Uint8Array(count);
 let walkableCount=0,blockedCount=0;
 const pointAt=(index:number):NavigationPoint=>{const row=Math.floor(index/columns),col=index%columns,x=minX+col*size,z=minZ+row*size;return {x,y:terrain?terrainHeightAt(terrain,x,z):0,z}};
 for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
  const index=row*columns+col,point=pointAt(index);
  if(isBlocked(point.x,point.z,entities,safeClearance,safeAgentHeight)){blockedCount++;continue}
  if(terrain){
   const slopeX=Math.abs(terrainHeightAt(terrain,point.x+size,point.z)-terrainHeightAt(terrain,point.x-size,point.z))/(2*size),slopeZ=Math.abs(terrainHeightAt(terrain,point.x,point.z+size)-terrainHeightAt(terrain,point.x,point.z-size))/(2*size);
   if(Math.hypot(slopeX,slopeZ)>safeMaxSlope){blockedCount++;continue}
  }
  walkable[index]=1;walkableCount++;
 }
 const toIndex=(entity:WorldEntity|undefined)=>{if(!entity)return -1;const col=Math.round((entity.transform.x-minX)/size),row=Math.round((entity.transform.z-minZ)/size);return col<0||row<0||col>=columns||row>=rows?-1:row*columns+col},startIndex=toIndex(start),finishIndex=toIndex(finish);
 if(start&&startIndex<0)issues.push('Start marker is outside the navigation bounds.');
 if(finish&&finishIndex<0)issues.push('Finish marker is outside the navigation bounds.');
 if(startIndex>=0&&!walkable[startIndex])issues.push('Start marker is blocked by an obstacle or steep terrain.');
 if(finishIndex>=0&&!walkable[finishIndex])issues.push('Finish marker is blocked by an obstacle or steep terrain.');
 const directions=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]],edgeMask=new Uint8Array(count);
 for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){const current=row*columns+col;if(!walkable[current])continue;const heightA=terrain?terrainHeightAt(terrain,minX+col*size,minZ+row*size):0;for(let directionIndex=0;directionIndex<directions.length;directionIndex++){const direction=directions[directionIndex]!,dx=direction[0]!,dz=direction[1]!,nx=col+dx,nz=row+dz;if(nx<0||nz<0||nx>=columns||nz>=rows)continue;const next=nz*columns+nx;if(!walkable[next])continue;if(dx!==0&&dz!==0&&(!walkable[row*columns+nx]||!walkable[nz*columns+col]))continue;const heightB=terrain?terrainHeightAt(terrain,minX+nx*size,minZ+nz*size):0;if(Math.abs(heightB-heightA)>safeMaxStep)continue;edgeMask[current]=edgeMask[current]!|(1<<directionIndex)}}
 const gScore=new Float64Array(count).fill(Infinity),parents=new Int32Array(count).fill(-1),closed=new Uint8Array(count),open:Array<{index:number;f:number}>=[];
 const heuristic=(index:number)=>{const col=index%columns,row=Math.floor(index/columns),goalCol=finishIndex%columns,goalRow=Math.floor(finishIndex/columns),dx=Math.abs(goalCol-col),dz=Math.abs(goalRow-row);return size*(Math.max(dx,dz)+(Math.SQRT2-1)*Math.min(dx,dz))};
 const push=(item:{index:number;f:number})=>{open.push(item);let child=open.length-1;while(child>0){const parent=Math.floor((child-1)/2);if(open[parent]!.f<=item.f)break;open[child]=open[parent]!;child=parent}open[child]=item};
 const pop=()=>{const first=open[0]!,last=open.pop()!;if(open.length){let parent=0;while(true){let child=parent*2+1;if(child>=open.length)break;if(child+1<open.length&&open[child+1]!.f<open[child]!.f)child++;if(open[child]!.f>=last.f)break;open[parent]=open[child]!;parent=child}open[parent]=last}return first};
 if(startIndex>=0&&finishIndex>=0&&walkable[startIndex]&&walkable[finishIndex]){
  gScore[startIndex]=0;push({index:startIndex,f:heuristic(startIndex)});
  while(open.length){const current=pop().index;if(closed[current])continue;closed[current]=1;const row=Math.floor(current/columns),col=current%columns;
   for(let directionIndex=0;directionIndex<directions.length;directionIndex++){if(!(edgeMask[current]!&(1<<directionIndex)))continue;const direction=directions[directionIndex]!,dx=direction[0]!,dz=direction[1]!,nx=col+dx,nz=row+dz,next=nz*columns+nx;if(closed[next])continue;
    const heightA=terrain?terrainHeightAt(terrain,minX+col*size,minZ+row*size):0,heightB=terrain?terrainHeightAt(terrain,minX+nx*size,minZ+nz*size):0,step=Math.abs(heightB-heightA),distance=size*(dx!==0&&dz!==0?Math.SQRT2:1),slope=distance?step/distance:0,cost=distance*(1+slope*.2),tentative=gScore[current]!+cost;if(tentative>=gScore[next]!)continue;parents[next]=current;gScore[next]=tentative;push({index:next,f:tentative+heuristic(next)});
   }
  }
 }
 let path:NavigationPoint[]=[];
 if(startIndex>=0&&finishIndex>=0&&parents[finishIndex]!==-1||startIndex===finishIndex&&startIndex>=0&&walkable[startIndex]){
  const reverse:number[]=[finishIndex];let cursor=finishIndex;while(cursor!==startIndex){cursor=parents[cursor]!;if(cursor<0)break;reverse.push(cursor)}if(reverse[reverse.length-1]===startIndex)path=smoothPath(reverse.reverse().map(pointAt),size,walkable,columns,rows,minX,minZ,terrain,safeMaxStep);
 }else if(startIndex>=0&&finishIndex>=0&&walkable[startIndex]&&walkable[finishIndex])issues.push('No walkable route connects the start and finish markers under the agent step and slope limits.');
 let pathDistance=0;for(let i=1;i<path.length;i++)pathDistance+=Math.hypot(path[i]!.x-path[i-1]!.x,path[i]!.z-path[i-1]!.z);
 const reachableCount=closed.reduce((total,value)=>total+(value?1:0),0),polygons=rectangleBake(walkable,edgeMask,columns,rows,minX,minZ,size,terrain,safeMaxStep);
 return {schema:'worldx-navigation-grid/v4',origin:{x:minX,z:minZ},walkableMask:Array.from(walkable),edgeMask:Array.from(edgeMask),polygons,agentRadius:safeClearance,agentHeight:safeAgentHeight,maxSlope:safeMaxSlope,maxStep:safeMaxStep,reachable:path.length>0,path,pathDistance,reachablePercent:walkableCount?reachableCount/walkableCount*100:0,walkableCount,blockedCount,columns,rows,cellSize:size,issues};
}
