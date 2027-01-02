import type {LinearLevel} from './levels';
import type {ChapterGeometry} from './geometry';

export interface WorldXAudioZone {id:string;name:string;x:number;y:number;z:number;rotation:number;width:number;depth:number;height:number;reverb:number;decaySec:number;rolloff:number;ambience:string;audioAsset:string;audioFilename:string;audioMimeType?:string;audioDataUrl?:string;volume?:number;loop?:boolean}
export interface WorldXNavigationGrid {schema:'worldx-navigation-grid/v4';origin:{x:number;z:number};walkableMask:number[];edgeMask:number[];columns:number;rows:number;cellSize:number;agentRadius:number;agentHeight:number;maxSlope:number;maxStep:number;polygons?:unknown[];path?:unknown[]}
export interface WorldXRuntimeExport {
 schema:'worldx-dreamfall-runtime/v1';
 version:1;
 level:LinearLevel;
 geometry:ChapterGeometry;
 schematic?:unknown;
 relicAnchors?:unknown[];
 audioZones?:WorldXAudioZone[];
 missionGraph?:unknown;
 navigation?:WorldXNavigationGrid|null;
 placement?:unknown;
}
export interface AppliedWorldXRuntime {level:LinearLevel;geometry:ChapterGeometry;audioZones:WorldXAudioZone[];navigation?:WorldXNavigationGrid}
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const finite=(value:unknown)=>typeof value==='number'&&Number.isFinite(value);
export function validateWorldXRuntime(raw:unknown):string[]{
 const issues:string[]=[];
 if(!record(raw))return ['WORLD.X runtime export must be a JSON object.'];
 if(raw.schema!=='worldx-dreamfall-runtime/v1')issues.push('Unsupported WORLD.X runtime schema.');
 if(raw.version!==1)issues.push('Unsupported WORLD.X runtime version.');
 if(!record(raw.level))issues.push('WORLD.X runtime export is missing its level data.');
 else{
  const level=raw.level;
  if(typeof level.id!=='string'||!level.id.trim())issues.push('Runtime level ID is missing.');
  if(!Number.isInteger(level.chapter)||Number(level.chapter)<1)issues.push('Runtime chapter number is invalid.');
  if(!Array.isArray(level.route)||level.route.length<2||level.route.length>10000)issues.push('Runtime level needs between two and 10,000 route points.');
  else level.route.forEach((point,index)=>{if(!record(point)||!finite(point.x)||!finite(point.z)||!finite(point.y))issues.push('Runtime route point '+index+' is malformed.')});
  if(!Array.isArray(level.sections)||level.sections.length<1||level.sections.length>256)issues.push('Runtime level needs between one and 256 sections.');
  else level.sections.forEach((section,index)=>{if(!record(section)||typeof section.id!=='string'||typeof section.title!=='string'||!Array.isArray(section.placements)||section.placements.length>10000)issues.push('Runtime section '+index+' is malformed.');else section.placements.forEach((placement,placementIndex)=>{if(!record(placement)||!finite(placement.x)||!finite(placement.z)||(placement.y!==undefined&&!finite(placement.y)))issues.push('Runtime section '+index+' placement '+placementIndex+' has invalid coordinates.')})});
  if(!record(level.start)||!record(level.finish))issues.push('Runtime start or finish data is missing.');else if(!record(level.start.spawn)||!finite(level.start.spawn.x)||!finite(level.start.spawn.z)||!finite(level.finish.x)||!finite(level.finish.z))issues.push('Runtime start or finish coordinates are invalid.');
 }
 if(!record(raw.geometry))issues.push('WORLD.X runtime export is missing geometry data.');
 else{
  const geometry=raw.geometry;
  if(!Number.isInteger(geometry.chapter)||!record(geometry.bounds))issues.push('Runtime geometry chapter or bounds are invalid.');
  for(const key of ['walls','bridges','flanks','zones','landmarks'])if(!Array.isArray(geometry[key])||(geometry[key] as unknown[]).length>50000)issues.push('Runtime geometry '+key+' must be an array with at most 50,000 entries.');
  if(Array.isArray(geometry.walls))geometry.walls.forEach((wall,index)=>{if(!record(wall)||!['ax','az','bx','bz','h'].every(key=>finite(wall[key])))issues.push('Runtime wall '+index+' is malformed.')});
 }
 if(raw.navigation!==undefined&&raw.navigation!==null){if(!record(raw.navigation)||raw.navigation.schema!=='worldx-navigation-grid/v4'||!record(raw.navigation.origin)||!finite(raw.navigation.origin.x)||!finite(raw.navigation.origin.z)||!Array.isArray(raw.navigation.walkableMask)||!Array.isArray(raw.navigation.edgeMask)||!Number.isInteger(raw.navigation.columns)||!Number.isInteger(raw.navigation.rows)||Number(raw.navigation.columns)<1||Number(raw.navigation.rows)<1||Number(raw.navigation.columns)>512||Number(raw.navigation.rows)>512||raw.navigation.walkableMask.length!==Number(raw.navigation.columns)*Number(raw.navigation.rows)||raw.navigation.edgeMask.length!==Number(raw.navigation.columns)*Number(raw.navigation.rows)||!finite(raw.navigation.cellSize)||Number(raw.navigation.cellSize)<=0||!finite(raw.navigation.agentRadius)||!finite(raw.navigation.agentHeight)||!finite(raw.navigation.maxSlope)||!finite(raw.navigation.maxStep))issues.push('Runtime navigation bake is malformed or unsupported.');else if(raw.navigation.walkableMask.some(value=>value!==0&&value!==1)||raw.navigation.edgeMask.some(value=>!Number.isInteger(value)||value<0||value>255))issues.push('Runtime navigation walkability mask contains invalid values.');}
 if(raw.audioZones!==undefined){if(!Array.isArray(raw.audioZones)||raw.audioZones.length>2048)issues.push('Runtime audio zones must be an array with at most 2,048 entries.');else raw.audioZones.forEach((zone,index)=>{if(!record(zone)||typeof zone.id!=='string'||!['x','y','z','rotation','width','depth','height','reverb','decaySec','rolloff'].every(key=>finite(zone[key])))issues.push('Runtime audio zone '+index+' is malformed.');else if(Number(zone.width)<=0||Number(zone.depth)<=0||Number(zone.height)<=0||Number(zone.reverb)<0||Number(zone.reverb)>1||Number(zone.decaySec)<.35||Number(zone.decaySec)>8||(zone.volume!==undefined&&(!finite(zone.volume)||Number(zone.volume)<0||Number(zone.volume)>1))||(zone.loop!==undefined&&typeof zone.loop!=='boolean')||(zone.audioDataUrl!==undefined&&(typeof zone.audioDataUrl!=='string'||zone.audioDataUrl.length>15_000_000||!/^data:audio\\/[a-z0-9.+-]+;base64,[a-z0-9+/]*={0,2}$/i.test(zone.audioDataUrl))))issues.push('Runtime audio zone '+index+' has invalid dimensions, reverb or bundled audio data.')})}
 if(raw.missionGraph!==undefined){if(!record(raw.missionGraph)||!Array.isArray(raw.missionGraph.nodes)||!Array.isArray(raw.missionGraph.edges)||raw.missionGraph.nodes.length>20000||raw.missionGraph.edges.length>40000)issues.push('Runtime mission graph must contain bounded node and edge arrays.');}
 if(record(raw.level)&&record(raw.geometry)&&Number(raw.level.chapter)!==Number(raw.geometry.chapter))issues.push('Runtime level and geometry chapters do not match.');
 return issues;
}
export function applyWorldXRuntime(base:LinearLevel,raw:unknown):AppliedWorldXRuntime{
 const issues=validateWorldXRuntime(raw);
 if(issues.length)throw new Error('Invalid WORLD.X runtime export: '+issues.join(' '));
 const data=raw as WorldXRuntimeExport;
 if(data.level.chapter!==base.chapter)throw new Error('WORLD.X runtime chapter '+data.level.chapter+' does not match the selected DREAMFALL chapter '+base.chapter+'.');
 let sections=data.level.sections;
 if(record(data.missionGraph)&&Array.isArray(data.missionGraph.nodes)&&Array.isArray(data.missionGraph.edges)){
  const nodes=data.missionGraph.nodes.filter((node):node is Record<string,unknown>=>record(node)&&typeof node.id==='string');
  const sectionNodes=nodes.filter(node=>record(node.data)&&typeof node.data.runtimeSectionId==='string');
  if(sectionNodes.length){
   const nodeToSection=new Map<string,string>(),sectionNodeIds=new Set<string>(),outgoingNodes=new Map<string,string[]>();
   for(const node of sectionNodes){const sectionId=String((node.data as Record<string,unknown>).runtimeSectionId);if(nodeToSection.has(String(node.id)))throw new Error('DREAMFALL mission graph contains duplicate section node IDs.');nodeToSection.set(String(node.id),sectionId);sectionNodeIds.add(String(node.id))}
   for(const edge of data.missionGraph.edges){if(!record(edge)||typeof edge.from!=='string'||typeof edge.to!=='string')continue;const list=outgoingNodes.get(edge.from)??[];list.push(edge.to);outgoingNodes.set(edge.from,list)}
   const nextSectionIds=(nodeId:string,visited:Set<string>):string[]=>{const found=new Set<string>();for(const target of outgoingNodes.get(nodeId)??[]){if(sectionNodeIds.has(target)){const sectionId=nodeToSection.get(target);if(sectionId)found.add(sectionId)}else if(!visited.has(target)){visited.add(target);for(const sectionId of nextSectionIds(target,visited))found.add(sectionId)}}return [...found]};
   const outgoing=new Map<string,string>(),incoming=new Map<string,string>();
   for(const [nodeId,sectionId] of nodeToSection){const next=nextSectionIds(nodeId,new Set([nodeId]));if(next.length>1)throw new Error('DREAMFALL linear campaign runtime cannot execute branching mission flows yet.');if(next.length===1){const nextId=next[0]!;if(outgoing.has(sectionId)||incoming.has(nextId))throw new Error('DREAMFALL linear campaign runtime requires a single sequential mission path.');outgoing.set(sectionId,nextId);incoming.set(nextId,sectionId)}}
   const ids=new Set(nodeToSection.values());if(ids.size!==sectionNodes.length)throw new Error('DREAMFALL mission graph maps multiple nodes to the same runtime section.');
   const roots=[...ids].filter(id=>!incoming.has(id));if(roots.length!==1)throw new Error('DREAMFALL runtime requires one mission entry section.');
   const order:string[]=[];let cursor=roots[0]!;while(cursor&&!order.includes(cursor)){order.push(cursor);cursor=outgoing.get(cursor)??''}
   if(order.length!==ids.size)throw new Error('DREAMFALL runtime mission graph contains a cycle or disconnected section.');
   const byId=new Map(sections.map(section=>[section.id,section]));if(order.some(id=>!byId.has(id)))throw new Error('DREAMFALL mission graph references a missing runtime section.');
   if(order.length!==sections.length)throw new Error('DREAMFALL mission graph must map every runtime section before export.');
   sections=order.map(id=>byId.get(id)!);
  }
 }
 return {level:{...data.level,sections},geometry:data.geometry,audioZones:data.audioZones??[],navigation:data.navigation??undefined};
}
