import {createWorld,identityTransform,type EntityKind,type WorldDocument,type WorldEntity} from './worldSchema';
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
 for(const e of doc.entities){if(e.id.startsWith('section:')||seen.has(e.id)||e.kind==='barrier')continue;items.push({id:e.id,type:sourceTypes[e.kind],label:e.name,x:e.transform.x,y:e.transform.y,z:e.transform.z,w:e.transform.sx*3,d:e.transform.sz*3,rotDeg:e.transform.ry*180/Math.PI,layer:e.layer,canon:e.canon,sectionId:e.sectionId,...(e.source??{})});}
 const seenBarriers=new Set((payload.barriers??[]).map(item=>item.id));for(const e of doc.entities){if(e.kind!=='barrier'||seenBarriers.has(e.id))continue;barriers.push({id:e.id,type:'barrier',label:e.name,x:e.transform.x,y:e.transform.y,z:e.transform.z,w:e.transform.sx*3,h:e.transform.sy*3,d:e.transform.sz*3,rotDeg:e.transform.ry*180/Math.PI,layer:e.layer,canon:e.canon,sectionId:e.sectionId,...(e.source??{})})}
 return {...payload,title:doc.name,sections,items,barriers};
}
