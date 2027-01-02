import type {LinearLevel,LinearSection,SectionKind,Vec} from './levels';
import type {EnemyPlacement} from './enemies';
import type {ChapterGeometry} from './geometry';
import type {WorldXRuntimeTerrain} from './worldxTerrain';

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
 terrain?:WorldXRuntimeTerrain|null;
 placement?:unknown;
}
export interface AppliedWorldXRuntime {level:LinearLevel;geometry:ChapterGeometry;audioZones:WorldXAudioZone[];navigation?:WorldXNavigationGrid;terrain?:WorldXRuntimeTerrain}
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const finite=(value:unknown)=>typeof value==='number'&&Number.isFinite(value);
function validateRuntimeTerrain(raw:unknown):{issues:string[];embeddedChars:number}{
 const issues:string[]=[],data=record(raw)?raw:null;if(!data)return {issues:['Runtime terrain must be an object.'],embeddedChars:0};
 const resolution=Number(data.resolution),cellCount=resolution*resolution;
 if(!finite(data.width)||Number(data.width)<=0||!finite(data.depth)||Number(data.depth)<=0||!Number.isInteger(resolution)||resolution<3||resolution>512||!finite(data.baseHeight)||!Array.isArray(data.heights)||data.heights.length!==cellCount||data.heights.some(value=>!finite(value)))issues.push('Runtime terrain dimensions or height samples are invalid.');
 if(!Array.isArray(data.materials)||data.materials.length<1||data.materials.length>5)issues.push('Runtime terrain needs between one and five material layers.');
 const materials=Array.isArray(data.materials)?data.materials:[],validImage=(value:unknown)=>typeof value==='string'&&value.length<=11_200_000&&/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]*={0,2}$/i.test(value);
 let embeddedChars=0;
 if(data.textureAsset!==undefined&&typeof data.textureAsset!=='string')issues.push('Runtime base terrain texture path is invalid.');
 if(data.textureAsset&&typeof data.textureAsset==='string'&&!data.textureDataUrl)issues.push('Runtime base terrain texture is not bundled.');
 if(data.textureDataUrl!==undefined){if(!validImage(data.textureDataUrl))issues.push('Runtime base terrain texture bundle is invalid.');else embeddedChars+=String(data.textureDataUrl).length}
 if(data.weights!==undefined){if(!Array.isArray(data.weights)||data.weights.length!==cellCount)issues.push('Runtime terrain material weights do not match the heightfield.');else data.weights.forEach((weights,index)=>{if(!Array.isArray(weights)||weights.length!==materials.length||weights.some(value=>!finite(value)||Number(value)<0||Number(value)>1)||Math.abs(weights.reduce((sum,value)=>sum+Number(value),0)-1)>.01)issues.push('Runtime terrain material weights are invalid at cell '+index+'.')})}
 if(data.paint!==undefined&&(!Array.isArray(data.paint)||data.paint.length!==cellCount||data.paint.some(value=>!Number.isInteger(value)||Number(value)<0||Number(value)>=materials.length)))issues.push('Runtime terrain paint indices are invalid.');
 materials.forEach((material,index)=>{if(!record(material)||typeof material.id!=='string'||typeof material.name!=='string'||typeof material.color!=='string')issues.push('Runtime terrain material '+index+' is malformed.');else{if(material.uvScale!==undefined&&(!finite(material.uvScale)||Number(material.uvScale)<.1||Number(material.uvScale)>128))issues.push('Runtime terrain material '+index+' has an invalid UV scale.');if(material.textureAsset&&typeof material.textureAsset==='string'&&!material.textureDataUrl)issues.push('Runtime terrain material '+index+' texture is not bundled.');if(material.textureDataUrl!==undefined){if(!validImage(material.textureDataUrl))issues.push('Runtime terrain material '+index+' texture bundle is invalid.');else embeddedChars+=String(material.textureDataUrl).length}}});
 for(const key of ['uvScale'])if(data[key]!==undefined&&(!finite(data[key])||Number(data[key])<.1||Number(data[key])>128))issues.push('Runtime terrain '+key+' is invalid.');
 for(const key of ['uvRotation'])if(data[key]!==undefined&&(!finite(data[key])||Number(data[key])< -360||Number(data[key])>360))issues.push('Runtime terrain '+key+' is invalid.');
 for(const key of ['uvOffsetX','uvOffsetY'])if(data[key]!==undefined&&(!finite(data[key])||Number(data[key])< -10||Number(data[key])>10))issues.push('Runtime terrain '+key+' is invalid.');
 return {issues,embeddedChars};
}
export function validateWorldXRuntime(raw:unknown):string[]{
 const issues:string[]=[];let embeddedChars=0;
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
 if(raw.terrain!==undefined&&raw.terrain!==null){const terrainResult=validateRuntimeTerrain(raw.terrain);issues.push(...terrainResult.issues);embeddedChars+=terrainResult.embeddedChars;}
 if(raw.audioZones!==undefined){if(!Array.isArray(raw.audioZones)||raw.audioZones.length>2048)issues.push('Runtime audio zones must be an array with at most 2,048 entries.');else raw.audioZones.forEach((zone,index)=>{if(!record(zone)||typeof zone.id!=='string'||!['x','y','z','rotation','width','depth','height','reverb','decaySec','rolloff'].every(key=>finite(zone[key])))issues.push('Runtime audio zone '+index+' is malformed.');else if(Number(zone.width)<=0||Number(zone.depth)<=0||Number(zone.height)<=0||Number(zone.reverb)<0||Number(zone.reverb)>1||Number(zone.decaySec)<.35||Number(zone.decaySec)>8||(zone.volume!==undefined&&(!finite(zone.volume)||Number(zone.volume)<0||Number(zone.volume)>1))||(zone.loop!==undefined&&typeof zone.loop!=='boolean')||(zone.audioAsset!==undefined&&typeof zone.audioAsset==='string'&&zone.audioAsset.length>0&&typeof zone.audioDataUrl!=='string')||(zone.audioDataUrl!==undefined&&(typeof zone.audioDataUrl!=='string'||zone.audioDataUrl.length>11_200_000||!/^data:audio\/[a-z0-9.+-]+;base64,[a-z0-9+/]*={0,2}$/i.test(zone.audioDataUrl))))issues.push('Runtime audio zone '+index+' has invalid dimensions, reverb or bundled audio data.')})}
 if(Array.isArray(raw.audioZones))for(const zone of raw.audioZones)if(record(zone)&&typeof zone.audioDataUrl==='string')embeddedChars+=zone.audioDataUrl.length;
 if(embeddedChars>14_000_000)issues.push('Combined embedded terrain and audio assets exceed the 10 MB source-asset budget.');
 if(raw.missionGraph!==undefined){
  if(!record(raw.missionGraph)||!Array.isArray(raw.missionGraph.nodes)||!Array.isArray(raw.missionGraph.edges)||raw.missionGraph.nodes.length>20000||raw.missionGraph.edges.length>40000)issues.push('Runtime mission graph must contain bounded node and edge arrays.');
  else{
   const ids=new Set<string>(),supported=new Set(['start','objective','encounter','trigger','checkpoint','cutscene','finish']);
   raw.missionGraph.nodes.forEach((node,index)=>{if(!record(node)||typeof node.id!=='string'||!node.id||typeof node.type!=='string'||!supported.has(node.type)||(node.data!==undefined&&!record(node.data))||(node.entityId!==undefined&&typeof node.entityId!=='string'))issues.push('Runtime mission node '+index+' is malformed or unsupported.');else if(ids.has(node.id))issues.push('Runtime mission graph contains duplicate node IDs.');else ids.add(node.id)});
   raw.missionGraph.edges.forEach((edge,index)=>{if(!record(edge)||typeof edge.from!=='string'||typeof edge.to!=='string'||!ids.has(edge.from)||!ids.has(edge.to)||edge.from===edge.to)issues.push('Runtime mission edge '+index+' references invalid nodes.')});
  }
 }
 if(record(raw.level)&&record(raw.geometry)&&Number(raw.level.chapter)!==Number(raw.geometry.chapter))issues.push('Runtime level and geometry chapters do not match.');
 return issues;
}
function missionPoint(node:Record<string,unknown>,placementItems:Record<string,unknown>[]):{x:number;y:number;z:number;kind:string;typeId?:string;name?:string}|null{
 const data=record(node.data)?node.data:{},runtimeEntity=record(data.runtimeEntity)?data.runtimeEntity:null;
 if(runtimeEntity&&finite(runtimeEntity.x)&&finite(runtimeEntity.z))return {x:Number(runtimeEntity.x),y:finite(runtimeEntity.y)?Number(runtimeEntity.y):0,z:Number(runtimeEntity.z),kind:String(runtimeEntity.kind??''),typeId:typeof runtimeEntity.typeId==='string'?runtimeEntity.typeId:undefined,name:typeof runtimeEntity.name==='string'?runtimeEntity.name:undefined};
 const entityId=typeof node.entityId==='string'?node.entityId:'',item=placementItems.find(candidate=>candidate.id===entityId);
 if(item&&finite(item.x)&&finite(item.z))return {x:Number(item.x),y:finite(item.y)?Number(item.y):0,z:Number(item.z),kind:String(item.type??''),typeId:typeof item.subtype==='string'?item.subtype:typeof item.typeId==='string'?item.typeId:undefined,name:typeof item.label==='string'?item.label:undefined};
 const waypoint=record(data.waypoint)?data.waypoint:null;
 if(waypoint&&finite(waypoint.x)&&finite(waypoint.z))return {x:Number(waypoint.x),y:finite(waypoint.y)?Number(waypoint.y):0,z:Number(waypoint.z),kind:'waypoint'};
 return null;
}
function authoredMissionSection(node:Record<string,unknown>,point:{x:number;y:number;z:number;kind:string;typeId?:string;name?:string},checkpoint:Vec):LinearSection{
 const type=String(node.type??''),data=record(node.data)?node.data:{},title=typeof node.title==='string'&&node.title.trim()?node.title:'WORLD.X Mission Step';
 const isEncounter=type==='encounter',placements:EnemyPlacement[]=[];
 if(isEncounter){
  const typeId=typeof data.enemyTypeId==='string'&&data.enemyTypeId.trim()?data.enemyTypeId:point.typeId;
  if(!typeId)throw new Error('Encounter node "'+title+'" needs an enemy entity with a DREAMFALL enemy type, or an Enemy Type ID.');
  placements.push({typeId,x:point.x,y:point.y,z:point.z,wave:0});
 }
 const radius=finite(data.radius)?Math.max(1,Math.min(30,Number(data.radius))):5;
 const kind:SectionKind=isEncounter?'clear':'reach';
 const trigger=type==='trigger'?{x:point.x,z:point.z,radius:finite(data.triggerRadius)?Math.max(1,Math.min(30,Number(data.triggerRadius))):3}:undefined;
 const enterBeats=type==='cutscene'?[{speaker:'leXy' as const,line:String(data.dialogue??data.task??title).slice(0,500)}]:[];
 const nextCheckpoint=type==='checkpoint'?{x:point.x,y:point.y,z:point.z}:{...checkpoint};
 return {id:'worldx-node-'+String(node.id).replace(/[^a-zA-Z0-9_-]/g,'-'),title,kind,label:title,hint:String(data.task??data.hint??title),waypoint:{x:point.x,y:point.y,z:point.z,radius},parTimeSec:finite(data.parTimeSec)?Math.max(5,Math.min(1800,Number(data.parTimeSec))):60,checkpoint:nextCheckpoint,trigger,placements,beats:{enter:enterBeats},gate:'WORLD.X authored mission graph'};
}
export function applyWorldXRuntime(base:LinearLevel,raw:unknown):AppliedWorldXRuntime{
 const issues=validateWorldXRuntime(raw);
 if(issues.length)throw new Error('Invalid WORLD.X runtime export: '+issues.join(' '));
 const data=raw as WorldXRuntimeExport;
 if(data.level.chapter!==base.chapter)throw new Error('WORLD.X runtime chapter '+data.level.chapter+' does not match the selected DREAMFALL chapter '+base.chapter+'.');
 let level:LinearLevel={...data.level,sections:[...data.level.sections]};
 if(record(data.missionGraph)&&Array.isArray(data.missionGraph.nodes)&&Array.isArray(data.missionGraph.edges)&&data.missionGraph.nodes.length){
  const nodes=data.missionGraph.nodes.filter((node):node is Record<string,unknown>=>record(node)&&typeof node.id==='string');
  if(nodes.length!==data.missionGraph.nodes.length)throw new Error('DREAMFALL mission graph contains a malformed node.');
  const byId=new Map<string,Record<string,unknown>>();
  for(const node of nodes){if(byId.has(String(node.id)))throw new Error('DREAMFALL mission graph contains duplicate node IDs.');byId.set(String(node.id),node)}
  const outgoing=new Map<string,string[]>(),incoming=new Map<string,number>();
  for(const node of nodes){outgoing.set(String(node.id),[]);incoming.set(String(node.id),0)}
  for(const rawEdge of data.missionGraph.edges){if(!record(rawEdge)||typeof rawEdge.from!=='string'||typeof rawEdge.to!=='string'||!byId.has(rawEdge.from)||!byId.has(rawEdge.to)||rawEdge.from===rawEdge.to)throw new Error('DREAMFALL mission graph contains an invalid connection.');outgoing.get(rawEdge.from)!.push(rawEdge.to);incoming.set(rawEdge.to,(incoming.get(rawEdge.to)??0)+1)}
  if([...outgoing.values()].some(targets=>targets.length>1))throw new Error('DREAMFALL linear campaign runtime cannot execute branching mission flows yet.');
  if([...incoming.values()].some(count=>count>1))throw new Error('DREAMFALL linear campaign runtime cannot execute merged mission branches yet.');
  const roots=nodes.filter(node=>(incoming.get(String(node.id))??0)===0);
  if(roots.length!==1)throw new Error('DREAMFALL runtime requires exactly one mission entry node.');
  const ordered:Record<string,unknown>[]=[],visited=new Set<string>();let cursor=String(roots[0]!.id);
  while(cursor){if(visited.has(cursor))throw new Error('DREAMFALL mission graph contains a cycle.');visited.add(cursor);const node=byId.get(cursor);if(!node)throw new Error('DREAMFALL mission graph references a missing node.');ordered.push(node);cursor=outgoing.get(cursor)?.[0]??''}
  if(ordered.length!==nodes.length)throw new Error('DREAMFALL mission graph contains disconnected nodes.');
  const sectionById=new Map(level.sections.map(section=>[section.id,section])),includedSections=new Set<string>(),sections:LinearSection[]=[];
  const placement=record(data.placement)?data.placement:{},placementItems=[...(Array.isArray(placement.items)?placement.items:[]),...(Array.isArray(placement.barriers)?placement.barriers:[])].filter(record);
  let checkpoint={...level.start.spawn};
  for(const node of ordered){
   const nodeData=record(node.data)?node.data:{},runtimeSectionId=typeof nodeData.runtimeSectionId==='string'?nodeData.runtimeSectionId:null;
   if(runtimeSectionId){
    if(includedSections.has(runtimeSectionId))throw new Error('DREAMFALL mission graph maps multiple nodes to section '+runtimeSectionId+'.');
    const original=sectionById.get(runtimeSectionId);if(!original)throw new Error('DREAMFALL mission graph references missing runtime section '+runtimeSectionId+'.');
    includedSections.add(runtimeSectionId);
    const section:LinearSection={...original,title:typeof node.title==='string'?node.title:original.title,kind:(typeof nodeData.runtimeKind==='string'?nodeData.runtimeKind:original.kind) as SectionKind,label:nodeData.label!==undefined?String(nodeData.label):original.label,hint:nodeData.hint!==undefined?String(nodeData.hint):nodeData.task!==undefined?String(nodeData.task):original.hint,need:finite(nodeData.need)?Number(nodeData.need):original.need,durationSec:finite(nodeData.durationSec)?Number(nodeData.durationSec):original.durationSec,parTimeSec:finite(nodeData.parTimeSec)?Number(nodeData.parTimeSec):original.parTimeSec,waypoint:record(nodeData.waypoint)?nodeData.waypoint as unknown as LinearSection['waypoint']:original.waypoint,checkpoint:record(nodeData.checkpoint)?nodeData.checkpoint as unknown as Vec:original.checkpoint,trigger:record(nodeData.trigger)?nodeData.trigger as unknown as LinearSection['trigger']:original.trigger,gate:nodeData.gate!==undefined?String(nodeData.gate):original.gate,gateZ:finite(nodeData.gateZ)?Number(nodeData.gateZ):original.gateZ,phases:Array.isArray(nodeData.phases)?nodeData.phases as LinearSection['phases']:original.phases,monumentName:nodeData.monumentName!==undefined?String(nodeData.monumentName):original.monumentName};
    sections.push(section);checkpoint={...section.checkpoint};continue;
   }
   const type=String(node.type??'');
   if(type==='start'){const point=missionPoint(node,placementItems);if(point)level.start={...level.start,x:point.x,y:point.y,z:point.z,spawn:{x:point.x,y:point.y,z:point.z}};checkpoint={...level.start.spawn};continue}
   const point=missionPoint(node,placementItems);
   if(!point)throw new Error('Mission node "'+String(node.title??node.id)+'" must bind a world entity or authored waypoint before it can run in DREAMFALL.');
   if(type==='finish')level.finish={...level.finish,x:point.x,y:point.y,z:point.z};
   if(!['objective','encounter','trigger','checkpoint','cutscene','finish'].includes(type))throw new Error('Unsupported executable DREAMFALL mission node type: '+type+'.');
   const section=authoredMissionSection(node,point,checkpoint);sections.push(section);checkpoint={...section.checkpoint};
  }
  if(includedSections.size!==level.sections.length)throw new Error('DREAMFALL mission graph must include every imported runtime section exactly once.');
  level={...level,sections};
 }
 return {level,geometry:data.geometry,audioZones:data.audioZones??[],navigation:data.navigation??undefined,terrain:data.terrain??undefined};
}
