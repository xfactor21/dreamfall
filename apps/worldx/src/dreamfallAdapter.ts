import {createWorld,identityTransform,type EntityKind,type WorldDocument,type WorldEntity} from './worldSchema';
import type {MissionGraph,MissionNodeType} from './missionGraph';
import type {DreamfallRuntimeData} from './dreamfallRuntime';
type PlacementItem={id:string;type:string;label?:string;x?:number;y?:number;z?:number;w?:number;d?:number;rotDeg?:number;layer?:string;canon?:boolean;sectionId?:string;subtype?:string;[key:string]:unknown};
type PlacementDoc={schema:'dreamfall-level-placement/v1';level:string;title?:string;units?:string;theme?:string;route?:unknown[];items:PlacementItem[];barriers?:PlacementItem[];sections?:Array<{id:string;label?:string;x?:number;z?:number;w?:number;d?:number;rotDeg?:number;color?:string;canon?:boolean;[key:string]:unknown}>;[key:string]:unknown};
const kinds:Record<string,EntityKind>={asset:'mesh',enemy:'enemy',objective:'objective',trigger:'trigger',pickup:'pickup',cover:'cover',barrier:'barrier',zone:'zone',secret:'secret',start:'start',finish:'finish',light:'light',camera:'camera',checkpoint:'checkpoint',cutscene:'cutscene'};
const colors:Record<EntityKind,string>={mesh:'#9a8ba8',enemy:'#ff5b76',objective:'#ffc440',trigger:'#22d3ee',pickup:'#a855f7',cover:'#7f8ea3',barrier:'#d97757',zone:'#22d3ee',secret:'#ffc440',start:'#22d3ee',finish:'#ff2d95',light:'#fff1b8',camera:'#a855f7',checkpoint:'#65e5be',cutscene:'#f3a5ff'};
export function importDreamfallPlacement(raw:PlacementDoc):WorldDocument{
 const doc=createWorld(raw.title??raw.level);doc.theme=raw.theme??'Dreamfall';
 doc.source={format:'dreamfall-level-placement/v1',payload:raw as unknown as Record<string,unknown>};
 const toEntity=(item:PlacementItem,forcedKind?:EntityKind):WorldEntity=>{const kind=forcedKind??kinds[item.type]??'mesh';const t=identityTransform();t.x=Number(item.x??0);t.y=Number(item.y??0);t.z=Number(item.z??0);t.ry=(Number(item.rotDeg??0)*Math.PI)/180;t.sx=Math.max(.1,Number(item.w??3)/3);t.sy=Math.max(.1,Number(item.h??(kind==='barrier'?2.8:3))/3);t.sz=Math.max(.1,Number(item.d??3)/3);return {id:item.id,name:item.label??item.id,kind,transform:t,visible:true,locked:false,color:colors[kind],layer:item.layer??(kind==='barrier'?'Barriers':'World'),canon:item.canon,sectionId:item.sectionId,source:item as Record<string,unknown>}};
 doc.entities=[...raw.items.map(item=>toEntity(item)),...(raw.barriers??[]).map(item=>toEntity(item,'barrier'))];
 doc.entities.push(...(raw.sections??[]).map((section:any)=>({id:'section:'+section.id,name:section.label??section.id,kind:'zone' as EntityKind,transform:{...identityTransform(),x:Number(section.x??0),z:Number(section.z??0),sx:Math.max(.1,Number(section.w??1)/3),sz:Math.max(.1,Number(section.d??1)/3),ry:Number(section.rotDeg??0)*Math.PI/180},visible:true,locked:false,color:section.color??'#5b3d79',layer:'Sections',canon:!!section.canon,sectionId:section.id,source:section as Record<string,unknown>})));
 return doc;
}
export function exportDreamfallPlacement(doc:WorldDocument):PlacementDoc{
 const payload=doc.source?.payload as PlacementDoc|undefined;if(!payload)throw new Error('This project has no Dreamfall placement source.');
 const current=new Map(doc.entities.map(e=>[e.id,e]));
 const seen=new Set<string>();
 const sectionEntities=doc.entities.filter(e=>e.id.startsWith('section:'));
 const sections=sectionEntities.map(e=>({...((e.source??{}) as Record<string,unknown>),id:e.id.slice(8),label:e.name,x:e.transform.x,z:e.transform.z,w:e.transform.sx*3,d:e.transform.sz*3,rotDeg:e.transform.ry*180/Math.PI,color:e.color,canon:e.canon}));
 const items=payload.items.flatMap(item=>{const e=current.get(item.id);if(!e)return [];seen.add(item.id);return [{...item,label:e.name,x:e.transform.x,y:e.transform.y,z:e.transform.z,rotDeg:e.transform.ry*180/Math.PI,w:e.transform.sx*3,d:e.transform.sz*3,layer:e.layer,canon:e.canon,sectionId:e.sectionId}];});
 const barriers=(payload.barriers??[]).flatMap(item=>{const e=current.get(item.id);if(!e)return [];return [{...item,label:e.name,x:e.transform.x,y:e.transform.y,z:e.transform.z,rotDeg:e.transform.ry*180/Math.PI,w:e.transform.sx*3,h:e.transform.sy*3,d:e.transform.sz*3,layer:e.layer,canon:e.canon,sectionId:e.sectionId}]});
 const sourceTypes:Record<EntityKind,string>={mesh:'asset',enemy:'enemy',objective:'objective',trigger:'trigger',pickup:'pickup',cover:'cover',zone:'zone',secret:'secret',start:'start',finish:'finish',light:'asset',camera:'asset',checkpoint:'checkpoint',cutscene:'cutscene',barrier:'barrier'};
 for(const e of doc.entities){if(e.id.startsWith('section:')||seen.has(e.id)||e.kind==='barrier'||e.source?.runtimeSpawn||e.source?.runtimeGeometry)continue;items.push({id:e.id,type:sourceTypes[e.kind],label:e.name,x:e.transform.x,y:e.transform.y,z:e.transform.z,w:e.transform.sx*3,d:e.transform.sz*3,rotDeg:e.transform.ry*180/Math.PI,layer:e.layer,canon:e.canon,sectionId:e.sectionId,...(e.source??{})});}
 const seenBarriers=new Set((payload.barriers??[]).map(item=>item.id));for(const e of doc.entities){if(e.kind!=='barrier'||seenBarriers.has(e.id)||e.source?.runtimeGeometry)continue;barriers.push({id:e.id,type:'barrier',label:e.name,x:e.transform.x,y:e.transform.y,z:e.transform.z,w:e.transform.sx*3,h:e.transform.sy*3,d:e.transform.sz*3,rotDeg:e.transform.ry*180/Math.PI,layer:e.layer,canon:e.canon,sectionId:e.sectionId,...(e.source??{})})}
 return {...payload,title:doc.name,sections,items,barriers};
}

const runtimeSectionMap:Record<string,string>={'hall-of-doors':'sec-hall','mushroom-forest':'sec-mushroom','mad-tea-party':'sec-tea','red-queen-castle':'sec-castle'};
const runtimeMissionType=(kind:string):MissionNodeType=>kind==='clear'||kind==='defend'||kind==='monument'?'encounter':'objective';
export function importDreamfallRuntime(raw:PlacementDoc,runtime:DreamfallRuntimeData):WorldDocument{
 const doc=importDreamfallPlacement(raw);
 doc.source={...doc.source!,payload:{...doc.source!.payload,runtime:runtime as unknown as Record<string,unknown>}};
 const nodes:MissionGraph['nodes']=[],edges:MissionGraph['edges']=[];
 for(const section of runtime.level.sections){
  const placementSection=runtimeSectionMap[section.id],entityId=placementSection?'section:'+placementSection:undefined;
  const data:Record<string,unknown>={runtimeSectionId:section.id,runtimeKind:section.kind,label:section.label,hint:section.hint,need:section.need,durationSec:section.durationSec,parTimeSec:section.parTimeSec,waypoint:section.waypoint,checkpoint:section.checkpoint,trigger:section.trigger,gate:section.gate,gateZ:section.gateZ,phases:section.phases,monumentName:section.monumentName,placements:section.placements};
  nodes.push({id:'runtime-section:'+section.id,type:runtimeMissionType(section.kind),title:section.title,entityId,data});
  const sectionEntity=entityId?doc.entities.find(entity=>entity.id===entityId):undefined;
  if(sectionEntity)sectionEntity.source={...(sectionEntity.source??{}),runtimeSection:section,runtimeSectionId:section.id};
  (section.placements??[]).forEach((spawn,index)=>{
   const match=doc.entities.find(entity=>entity.kind==='enemy'&&!entity.source?.runtimeSpawn&&entity.source?.subtype===spawn.typeId&&Math.hypot(entity.transform.x-spawn.x,entity.transform.z-spawn.z)<.8);
   if(match){match.transform.x=Number(spawn.x??0);match.transform.y=Number(spawn.y??0);match.transform.z=Number(spawn.z??0);match.source={...(match.source??{}),...spawn,runtimeSpawn:true,runtimeSectionId:section.id,runtimeSpawnData:spawn,typeId:spawn.typeId};return}
   const transform=identityTransform(),scale=Number(spawn.scale??1);transform.x=Number(spawn.x??0);transform.y=Number(spawn.y??0);transform.z=Number(spawn.z??0);transform.sx=scale;transform.sy=scale;transform.sz=scale;
   doc.entities.push({id:'runtime-spawn:'+section.id+':'+index,name:String(spawn.typeId??'Enemy Spawn'),kind:'enemy',transform,visible:true,locked:false,color:'#ff5b76',layer:'Runtime Spawns',sectionId:placementSection,source:{...spawn,runtimeSpawn:true,runtimeSectionId:section.id,runtimeSpawnData:spawn,typeId:spawn.typeId}});
  });
 }
 for(let index=1;index<nodes.length;index++)edges.push({id:'runtime-link:'+index,from:nodes[index-1].id,to:nodes[index].id,label:'Next section'});
 doc.mission={nodes,edges};
 runtime.geometry.walls.forEach((wall,index)=>{const dx=wall.bx-wall.ax,dz=wall.bz-wall.az,length=Math.hypot(dx,dz),transform=identityTransform();transform.x=(wall.ax+wall.bx)/2;transform.y=wall.h/2;transform.z=(wall.az+wall.bz)/2;transform.sx=Math.max(.1,length/3);transform.sy=Math.max(.1,wall.h/3);transform.sz=.12;transform.ry=Math.atan2(-dz,dx);doc.entities.push({id:'runtime-wall:'+index,name:wall.label,kind:'barrier',transform,visible:true,locked:false,color:'#8b5cf6',layer:'Runtime Geometry / Walls',source:{runtimeGeometry:'wall',geometryIndex:index,geometryData:wall}})});
 const centerOf=(points:Array<{x:number;y:number;z:number}>)=>{const bounds=points.reduce((box,point)=>({minX:Math.min(box.minX,point.x),maxX:Math.max(box.maxX,point.x),minY:Math.min(box.minY,point.y),maxY:Math.max(box.maxY,point.y),minZ:Math.min(box.minZ,point.z),maxZ:Math.max(box.maxZ,point.z)}),{minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity,minZ:Infinity,maxZ:-Infinity});return {x:(bounds.minX+bounds.maxX)/2,y:(bounds.minY+bounds.maxY)/2,z:(bounds.minZ+bounds.maxZ)/2}};
 const addRuntimePath=(id:string,name:string,kind:'bridge'|'flank',data:{points:Array<{x:number;y:number;z:number}>;width?:number})=>{const center=centerOf(data.points),transform=identityTransform();transform.x=center.x;transform.y=center.y;transform.z=center.z;doc.entities.push({id,name,kind:'mesh',transform,visible:true,locked:false,color:kind==='bridge'?'#8b5cf6':'#22d3ee',layer:kind==='bridge'?'Runtime Geometry / Bridges':'Runtime Geometry / Flanks',source:{runtimeGeometry:kind,geometryData:data,geometryCenter:center}})};
 runtime.geometry.bridges.forEach(bridge=>addRuntimePath('runtime-bridge:'+bridge.id,bridge.label,'bridge',bridge));
 runtime.geometry.flanks.forEach(flank=>addRuntimePath('runtime-flank:'+flank.id,flank.label,'flank',flank));
 runtime.geometry.zones.forEach((zone,index)=>{const transform=identityTransform();transform.x=zone.cx;transform.y=.04;transform.z=zone.cz;transform.sx=Math.max(.1,zone.w/3);transform.sy=.05;transform.sz=Math.max(.1,zone.d/3);doc.entities.push({id:'runtime-zone:'+index,name:zone.label,kind:'zone',transform,visible:true,locked:false,color:zone.color,layer:'Runtime Geometry / Zones',source:{runtimeGeometry:'zone',geometryIndex:index,geometryData:zone}})});
 runtime.geometry.landmarks.forEach((landmark,index)=>{const transform=identityTransform();transform.x=landmark.x;transform.y=landmark.y;transform.z=landmark.z;doc.entities.push({id:'runtime-landmark:'+index,name:landmark.label,kind:'secret',transform,visible:true,locked:false,color:'#ffc440',layer:'Runtime Geometry / Landmarks',source:{runtimeGeometry:'landmark',geometryIndex:index,geometryData:landmark}})});
 return doc;
}
export function exportDreamfallRuntime(doc:WorldDocument){
 const payload=doc.source?.payload as (PlacementDoc&{runtime?:DreamfallRuntimeData})|undefined;
 if(!payload?.runtime)throw new Error('This project has no imported DREAMFALL runtime data.');
 const placement=exportDreamfallPlacement(doc),runtime=payload.runtime;
 const sections=runtime.level.sections.map(section=>{
  const node=doc.mission?.nodes.find(item=>item.data.runtimeSectionId===section.id);
  const data=node?.data??{};
  const placements=doc.entities.filter(entity=>entity.source?.runtimeSpawn&&entity.source.runtimeSectionId===section.id).map(entity=>{const source=entity.source??{},raw=source.runtimeSpawnData&&typeof source.runtimeSpawnData==='object'?source.runtimeSpawnData as Record<string,unknown>:source,spawn:Record<string,unknown>={...raw,x:entity.transform.x,y:entity.transform.y,z:entity.transform.z};for(const key of ['typeId','wave','health','scale','boss','patrol'])if(source[key]!==undefined)spawn[key]=source[key];return spawn;});
  return {...section,title:node?.title??section.title,kind:String(data.runtimeKind??section.kind) as typeof section.kind,label:data.label!==undefined?String(data.label):section.label,hint:data.hint!==undefined?String(data.hint):section.hint,need:typeof data.need==='number'?data.need:section.need,durationSec:typeof data.durationSec==='number'?data.durationSec:section.durationSec,parTimeSec:typeof data.parTimeSec==='number'?data.parTimeSec:section.parTimeSec,waypoint:(data.waypoint as typeof section.waypoint)??section.waypoint,checkpoint:(data.checkpoint as typeof section.checkpoint)??section.checkpoint,trigger:(data.trigger as typeof section.trigger)??section.trigger,gate:data.gate!==undefined?String(data.gate):section.gate,gateZ:typeof data.gateZ==='number'?data.gateZ:section.gateZ,phases:(data.phases as typeof section.phases)??section.phases,monumentName:data.monumentName!==undefined?String(data.monumentName):section.monumentName,placements};
 });
 const walls=doc.entities.filter(entity=>entity.source?.runtimeGeometry==='wall').map(entity=>{const source=entity.source??{},original=(source.geometryData??{}) as Record<string,unknown>,length=entity.transform.sx*3,dx=Math.cos(entity.transform.ry)*length/2,dz=-Math.sin(entity.transform.ry)*length/2;return {...original,label:entity.name,ax:entity.transform.x-dx,az:entity.transform.z-dz,bx:entity.transform.x+dx,bz:entity.transform.z+dz,h:entity.transform.sy*3}});
 const transformPath=(entity:WorldEntity,points:Array<{x:number;y:number;z:number}>)=>{const source=entity.source??{},center=source.geometryCenter&&typeof source.geometryCenter==='object'?source.geometryCenter as {x:number;y:number;z:number}:{x:0,y:0,z:0},t=entity.transform,c=Math.cos(t.ry),s=Math.sin(t.ry);return points.map(point=>{const x=(point.x-center.x)*t.sx,z=(point.z-center.z)*t.sz;return {...point,x:t.x+x*c+z*s,y:t.y+(point.y-center.y)*t.sy,z:t.z-x*s+z*c}})};
 const bridges=doc.entities.filter(entity=>entity.source?.runtimeGeometry==='bridge').map(entity=>{const original=(entity.source?.geometryData??{}) as typeof runtime.geometry.bridges[number];return {...original,label:entity.name,points:transformPath(entity,original.points),width:original.width*(entity.transform.sx+entity.transform.sz)/2}});
 const flanks=doc.entities.filter(entity=>entity.source?.runtimeGeometry==='flank').map(entity=>{const original=(entity.source?.geometryData??{}) as typeof runtime.geometry.flanks[number];return {...original,label:entity.name,points:transformPath(entity,original.points)}});
 const zones=doc.entities.filter(entity=>entity.source?.runtimeGeometry==='zone').map(entity=>{const original=(entity.source?.geometryData??{}) as typeof runtime.geometry.zones[number];return {...original,label:entity.name,cx:entity.transform.x,cz:entity.transform.z,w:entity.transform.sx*3,d:entity.transform.sz*3,color:entity.color}});
 const landmarks=doc.entities.filter(entity=>entity.source?.runtimeGeometry==='landmark').map(entity=>{const original=(entity.source?.geometryData??{}) as typeof runtime.geometry.landmarks[number];return {...original,label:entity.name,x:entity.transform.x,y:entity.transform.y,z:entity.transform.z}});
 const geometry={...runtime.geometry,walls,bridges,flanks,zones,landmarks};
 const route=runtime.level.route.map(point=>({x:point.x,z:point.z,y:point.y}));
 const start=doc.entities.find(entity=>entity.kind==='start'),finish=doc.entities.find(entity=>entity.kind==='finish');
 const level={...runtime.level,title:doc.name,route,sections,start:start?{...runtime.level.start,x:start.transform.x,z:start.transform.z,y:start.transform.y,spawn:{...runtime.level.start.spawn,x:start.transform.x,z:start.transform.z,y:start.transform.y}}:runtime.level.start,finish:finish?{...runtime.level.finish,x:finish.transform.x,z:finish.transform.z,y:finish.transform.y}:runtime.level.finish};
 return {placement,level:{...level,sections},geometry,schematic:runtime.level.schematic};
}
