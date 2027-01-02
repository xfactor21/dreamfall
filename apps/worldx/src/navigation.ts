import type {WorldDocument,WorldEntity} from './worldSchema';
import {terrainHeightAt} from './terrain';

export interface NavigationPoint {x:number;y:number;z:number}
export interface NavigationPolygon {vertices:[NavigationPoint,NavigationPoint,NavigationPoint,NavigationPoint];cellCount:number}
export interface NavigationResult {
  schema:'worldx-navigation-grid/v2';
  origin:{x:number;z:number};
  walkableMask:number[];
  polygons:NavigationPolygon[];
  agentRadius:number;
  maxSlope:number;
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

function isBlocked(x:number,z:number,entities:WorldEntity[],clearance:number):boolean{
  return entities.some(entity=>{
    if(!entity.visible||(entity.kind!=='barrier'&&entity.kind!=='cover'))return false;
    const dx=x-entity.transform.x,dz=z-entity.transform.z,cos=Math.cos(entity.transform.ry),sin=Math.sin(entity.transform.ry);
    const localX=dx*cos+dz*sin,localZ=-dx*sin+dz*cos;
    const length=Math.max(.1,entity.transform.sx*3),width=Math.max(.1,entity.transform.sz*3);
    return Math.abs(localX)<=length/2+clearance&&Math.abs(localZ)<=width/2+clearance;
  });
}

export function analyzeNavigation(world:WorldDocument,cellSize=2,clearance=.35,maxSlope=.9):NavigationResult{
  const size=Math.max(.5,Math.min(8,Number.isFinite(cellSize)?cellSize:2));
  const safeClearance=Math.max(0,Math.min(8,Number.isFinite(clearance)?clearance:.35));
  const safeMaxSlope=Math.max(.05,Math.min(2.5,Number.isFinite(maxSlope)?maxSlope:.9));
  const terrain=world.terrain;
  const entities=world.entities;
  const start=entities.find(entity=>entity.kind==='start');
  const finish=entities.find(entity=>entity.kind==='finish');
  const issues:string[]=[];
  if(!start)issues.push('Add a start marker before navigation analysis.');
  if(!finish)issues.push('Add a finish marker before navigation analysis.');
  const minX=terrain?-terrain.width/2:(entities.length?Math.min(...entities.map(entity=>entity.transform.x))-8:-32);
  const maxX=terrain?terrain.width/2:(entities.length?Math.max(...entities.map(entity=>entity.transform.x))+8:32);
  const minZ=terrain?-terrain.depth/2:(entities.length?Math.min(...entities.map(entity=>entity.transform.z))-8:-32);
  const maxZ=terrain?terrain.depth/2:(entities.length?Math.max(...entities.map(entity=>entity.transform.z))+8:32);
  const columns=Math.max(3,Math.min(512,Math.ceil((maxX-minX)/size)+1));
  const rows=Math.max(3,Math.min(512,Math.ceil((maxZ-minZ)/size)+1));
  const count=columns*rows,walkable=new Uint8Array(count),parents=new Int32Array(count).fill(-1);
  let walkableCount=0,blockedCount=0;
  const pointAt=(index:number):NavigationPoint=>{const row=Math.floor(index/columns),col=index%columns,x=minX+col*size,z=minZ+row*size;return {x,y:terrain?terrainHeightAt(terrain,x,z):0,z}};
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const index=row*columns+col,point=pointAt(index),blocked=isBlocked(point.x,point.z,entities,safeClearance);
    if(blocked){blockedCount++;continue}
    if(terrain){const slopeX=Math.abs(terrainHeightAt(terrain,point.x+size,point.z)-terrainHeightAt(terrain,point.x-size,point.z))/(2*size),slopeZ=Math.abs(terrainHeightAt(terrain,point.x,point.z+size)-terrainHeightAt(terrain,point.x,point.z-size))/(2*size);if(Math.max(slopeX,slopeZ)>safeMaxSlope){blockedCount++;continue}}
    walkable[index]=1;walkableCount++;
  }
  const toIndex=(entity:WorldEntity|undefined)=>{if(!entity)return -1;const col=Math.round((entity.transform.x-minX)/size),row=Math.round((entity.transform.z-minZ)/size);return col<0||row<0||col>=columns||row>=rows?-1:row*columns+col};
  const startIndex=toIndex(start),finishIndex=toIndex(finish);
  if(start&&startIndex<0)issues.push('Start marker is outside the navigation bounds.');
  if(finish&&finishIndex<0)issues.push('Finish marker is outside the navigation bounds.');
  if(startIndex>=0&&!walkable[startIndex])issues.push('Start marker is blocked by an obstacle or steep terrain.');
  if(finishIndex>=0&&!walkable[finishIndex])issues.push('Finish marker is blocked by an obstacle or steep terrain.');
  let path:NavigationPoint[]=[];
  if(startIndex>=0&&finishIndex>=0&&walkable[startIndex]&&walkable[finishIndex]){
    const queue=new Int32Array(count);let read=0,write=0;queue[write++]=startIndex;parents[startIndex]=startIndex;
    const directions=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    while(read<write&&parents[finishIndex]===-1){
      const current=queue[read++],row=Math.floor(current/columns),col=current%columns;
      for(const [dx,dz] of directions){const nx=col+dx,nz=row+dz;if(nx<0||nz<0||nx>=columns||nz>=rows)continue;const next=nz*columns+nx;if(!walkable[next]||parents[next]!==-1)continue;if(dx!==0&&dz!==0){const sideA=row*columns+nx,sideB=nz*columns+col;if(!walkable[sideA]||!walkable[sideB])continue}parents[next]=current;queue[write++]=next}
    }
    if(parents[finishIndex]!==-1){const reverse:number[]=[];let cursor=finishIndex;while(cursor!==startIndex){reverse.push(cursor);cursor=parents[cursor];if(cursor<0)break}reverse.push(startIndex);path=reverse.reverse().map(pointAt)}
    else issues.push('No walkable route connects the start and finish markers.');
  }
  let pathDistance=0;for(let i=1;i<path.length;i++)pathDistance+=Math.hypot(path[i]!.x-path[i-1]!.x,path[i]!.z-path[i-1]!.z);
  const reachableCount=parents.reduce((total,parent)=>total+(parent!==-1?1:0),0);
  const rectangles=new Map<string,{startCol:number;endCol:number;startRow:number;endRow:number}>(),completed:Array<{startCol:number;endCol:number;startRow:number;endRow:number}>=[];
  for(let row=0;row<=rows;row++){
    const runs:Array<{start:number;end:number}>=[];
    if(row<rows){let col=0;while(col<columns){while(col<columns&&!walkable[row*columns+col])col++;if(col>=columns)break;const start=col;while(col+1<columns&&walkable[row*columns+col+1])col++;runs.push({start,end:col});col++}}
    const next=new Map<string,{startCol:number;endCol:number;startRow:number;endRow:number}>();
    for(const run of runs){const key=run.start+':'+run.end,previous=rectangles.get(key);next.set(key,previous?{...previous,endRow:row}:{startCol:run.start,endCol:run.end,startRow:row,endRow:row})}
    for(const [key,rectangle] of rectangles)if(!next.has(key))completed.push(rectangle);
    rectangles.clear();for(const [key,rectangle] of next)rectangles.set(key,rectangle);
  }
  for(const rectangle of rectangles.values())completed.push(rectangle);
  const polygons:NavigationPolygon[]=completed.map(rectangle=>{
    const left=minX+(rectangle.startCol-.5)*size,right=minX+(rectangle.endCol+.5)*size,top=minZ+(rectangle.startRow-.5)*size,bottom=minZ+(rectangle.endRow+.5)*size;
    const height=(x:number,z:number)=>terrain?terrainHeightAt(terrain,x,z):0;
    return {vertices:[{x:left,y:height(left,top),z:top},{x:right,y:height(right,top),z:top},{x:right,y:height(right,bottom),z:bottom},{x:left,y:height(left,bottom),z:bottom}],cellCount:(rectangle.endCol-rectangle.startCol+1)*(rectangle.endRow-rectangle.startRow+1)};
  });
  return {schema:'worldx-navigation-grid/v2',origin:{x:minX,z:minZ},walkableMask:Array.from(walkable),polygons,agentRadius:safeClearance,maxSlope:safeMaxSlope,reachable:path.length>0,path,pathDistance,reachablePercent:walkableCount?reachableCount/walkableCount*100:0,walkableCount,blockedCount,columns,rows,cellSize:size,issues};
}
