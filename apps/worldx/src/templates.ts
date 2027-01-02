import {createWorld,identityTransform,type EntityKind,type WorldDocument,type WorldEntity} from './worldSchema';
import {createTerrain} from './terrain';
import {createMissionGraph,type MissionNodeType} from './missionGraph';

export type MapTemplateId='arena'|'linear-shooter'|'stealth'|'boss-arena'|'hub';
export type AssetTemplateId='cover-kit'|'gothic-gate'|'sci-fi-control'|'bridge-kit'|'crate-stack'|'lamp-post';
export type HudTemplateId='arena-shooter'|'tactical'|'objective-focused'|'boss-fight'|'minimal';

export interface TemplateInfo<T extends string>{id:T;name:string;description:string;tags:string[]}
export const mapTemplates:TemplateInfo<MapTemplateId>[]=[
 {id:'arena',name:'Combat Arena',description:'Symmetric combat space with cover, pickups, spawn lanes and a central objective.',tags:['shooter','combat','arena']},
 {id:'linear-shooter',name:'Linear Shooter',description:'Start-to-finish route with encounters, checkpoints, triggers and a finale.',tags:['campaign','encounters','route']},
 {id:'stealth',name:'Stealth Infiltration',description:'Perimeter routes, patrols, sightline cover, optional secrets and an extraction.',tags:['stealth','patrol','secrets']},
 {id:'boss-arena',name:'Boss Encounter',description:'Large central arena, boss anchor, phase triggers, support spawns and exit.',tags:['boss','phases','combat']},
 {id:'hub',name:'Exploration Hub',description:'Safe central hub with branching landmarks, portals, collectibles and discovery zones.',tags:['hub','exploration','branching']}
];
export const assetTemplates:TemplateInfo<AssetTemplateId>[]=[
 {id:'cover-kit',name:'Combat Cover Kit',description:'Low and tall cover blocks with clear lane spacing.',tags:['cover','blockout']},
 {id:'gothic-gate',name:'Gothic Gate',description:'Paired pillars, arch beam and entry markers.',tags:['architecture','fantasy']},
 {id:'sci-fi-control',name:'Sci-Fi Control Point',description:'Console, side terminals, lighting anchors and interaction marker.',tags:['sci-fi','prop']},
 {id:'bridge-kit',name:'Bridge Kit',description:'Deck segments, rails and two approach anchors.',tags:['bridge','environment']},
 {id:'crate-stack',name:'Crate Stack',description:'Reusable stacked cargo blockout with varied dimensions.',tags:['prop','industrial']},
 {id:'lamp-post',name:'Lamp Post',description:'Post, lamp head and light entity anchor.',tags:['lighting','prop']}
];
export interface HudWidget {id:string;type:'health'|'ammo'|'objective'|'minimap'|'interaction'|'boss-health'|'ability'|'reticle';anchor:'top-left'|'top-center'|'top-right'|'bottom-left'|'bottom-center'|'bottom-right'|'center';x:number;y:number;width:number;height:number;visible:boolean;style:Record<string,unknown>}
export interface HudTemplate {schema:'worldx-hud-layout/v1';name:string;theme:string;canvas:{width:number;height:number;safeMargin:number};widgets:HudWidget[]}
export const hudTemplates:TemplateInfo<HudTemplateId>[]=[
 {id:'arena-shooter',name:'Arena Shooter',description:'Health, ammo, reticle, minimap and objective tracker.',tags:['shooter','combat']},
 {id:'tactical',name:'Tactical HUD',description:'Minimal reticle, compact status and objective callouts.',tags:['tactical','minimal']},
 {id:'objective-focused',name:'Objective Focus',description:'Large mission objective, interaction prompt and minimap.',tags:['campaign','objective']},
 {id:'boss-fight',name:'Boss Fight',description:'Prominent boss health, player status and phase objective.',tags:['boss','combat']},
 {id:'minimal',name:'Minimal Immersive',description:'Small health and interaction hints with generous screen space.',tags:['immersive','minimal']}
];
const makeEntity=(id:string,name:string,kind:EntityKind,x:number,z:number,scaleX=1,scaleZ=1,source:Record<string,unknown>={},y=0):WorldEntity=>({id,name,kind,transform:{...identityTransform(),x,y,z,sx:scaleX,sz:scaleZ},visible:true,locked:false,color:({mesh:'#9a8ba8',enemy:'#ff5b76',objective:'#ffc440',trigger:'#22d3ee',pickup:'#a855f7',cover:'#7f8ea3',barrier:'#d97757',zone:'#22d3ee',secret:'#ffc440',start:'#22d3ee',finish:'#ff2d95',checkpoint:'#65e5be',light:'#fff1b8'} as Record<string,string>)[kind]??'#9a8ba8',layer:kind==='enemy'?'Enemies':kind==='cover'?'Cover':kind==='secret'?'Secrets':kind==='light'?'Lighting':'World',source});
const mission=(items:Array<{id:string;type:MissionNodeType;title:string;entityId?:string}>):WorldDocument['mission']=>{
 const graph=createMissionGraph();
 graph.nodes=items.map(item=>({...item,data:{generatedBy:'WORLD.X template generator'}}));
 graph.edges=items.slice(1).map((item,index)=>({id:'edge-'+(index+1),from:items[index]!.id,to:item.id}));
 return graph;
};
export function generateMapTemplate(id:MapTemplateId):WorldDocument{
 const world=createWorld(mapTemplates.find(item=>item.id===id)?.name??'Generated World');
 world.theme=id==='stealth'?'Dark Fantasy':id==='boss-arena'?'Sci-Fi':id==='hub'?'Nature':'Industrial';
 world.terrain=createTerrain(id==='hub'?128:96,id==='hub'?128:96,49);
 const entities:WorldEntity[]=[];
 const push=(...items:WorldEntity[])=>entities.push(...items);
 push(makeEntity('start','Player Start','start',0,38),makeEntity('finish',id==='hub'?'Hub Return':'Exit / Finish','finish',0,-38));
 if(id==='arena'){
  push(makeEntity('objective-core','Arena Control Point','objective',0,0,1.2,1.2,{objectiveType:'hold',targetCount:1}));
  for(const [i,x,z] of [[1,-18,-16],[2,18,-16],[3,-18,16],[4,18,16],[5,0,-24],[6,0,24]] as number[][])push(makeEntity('cover-'+i,'Arena Cover '+i,'cover',x,z,2.4,1.1));
  for(const [i,x,z] of [[1,-27,-28],[2,27,28],[3,-27,28],[4,27,-28]] as number[][])push(makeEntity('enemy-'+i,'Arena Spawn '+i,'enemy',x,z,1,1,{behavior:'guard',health:100,spawnCount:2,spawnDelay:i*1.5,waveId:'arena-wave-1'}));
  push(makeEntity('pickup-ammo','Ammo Cache','pickup',0,12),makeEntity('trigger-wave','Wave Trigger','trigger',0,-10,1.5,1.5,{triggerAction:'start-wave',targetId:'arena-wave-1'}));
 }else if(id==='linear-shooter'){
  for(let i=0;i<4;i++){const z=24-i*17;push(makeEntity('checkpoint-'+(i+1),'Checkpoint '+(i+1),'checkpoint',i%2?10:-10,z),makeEntity('enemy-'+(i+1),'Encounter '+(i+1),'enemy',i%2?-6:6,z-6,1,1,{behavior:i===3?'ambush':'patrol',health:100+i*25,waveId:'wave-'+(i+1),spawnCount:2+i,spawnDelay:2}));}
  push(makeEntity('objective-exit','Secure the Exit','objective',0,-28,1.2,1.2,{objectiveType:'reach',targetCount:1}),makeEntity('trigger-gate','Exit Gate Trigger','trigger',0,-34,2,1,{triggerAction:'exit'}));
 }else if(id==='stealth'){
  push(makeEntity('objective-infiltrate','Infiltrate Compound','objective',0,4,1.4,1.4,{objectiveType:'reach'}),makeEntity('objective-intel','Steal Intel','objective',14,-8,1,1,{objectiveType:'interact'}),makeEntity('secret-cache','Optional Hidden Cache','secret',-17,-18));
  for(let i=0;i<5;i++)push(makeEntity('patrol-'+(i+1),'Guard Patrol '+(i+1), 'enemy',-22+i*11,18-(i%2)*16,1,1,{behavior:'patrol',patrolRouteId:'perimeter-'+(i+1),detectionRadius:16,health:80}));
  push(makeEntity('cover-east','East Sightline Cover','cover',20,0,1,7),makeEntity('cover-west','West Sightline Cover','cover',-20,0,1,7),makeEntity('extraction','Extraction Zone','zone',0,-34,2,2));
 }else if(id==='boss-arena'){
  push(makeEntity('boss','Boss Anchor','enemy',0,0,2,2,{behavior:'boss',health:2500,aggression:.9,attackRange:18,waveId:'boss-phase-1'}),makeEntity('boss-objective','Defeat the Guardian','objective',0,4,1.2,1.2,{objectiveType:'eliminate',targetEntityId:'boss'}));
  for(let i=0;i<4;i++)push(makeEntity('support-'+(i+1),'Support Spawn '+(i+1),'enemy',Math.cos(i*Math.PI/2)*24,Math.sin(i*Math.PI/2)*24,1,1,{behavior:'ambush',health:140,waveId:'boss-support',spawnCount:1}));
  push(makeEntity('phase-trigger','Phase Transition Trigger','trigger',0,-18,2,2,{triggerAction:'start-wave',targetId:'boss-phase-2'}),makeEntity('arena-cover','Arena Pillar','cover',18,0,1.2,1.2));
 }else{
  push(makeEntity('hub-center','Central Plaza','mesh',0,0,4,4),makeEntity('north-portal','North Portal','trigger',0,34,1.5,1.5,{triggerAction:'activate',targetId:'north-zone'}),makeEntity('east-portal','East Portal','trigger',34,0,1.5,1.5,{triggerAction:'activate',targetId:'east-zone'}),makeEntity('west-portal','West Portal','trigger',-34,0,1.5,1.5,{triggerAction:'activate',targetId:'west-zone'}),makeEntity('hub-secret','Hidden Discovery','secret',-22,-22),makeEntity('hub-light','Plaza Light','light',0,0,1,1,{lightType:'point',intensity:4,range:50}));
  push(makeEntity('north-zone','North Garden','zone',0,34,5,5),makeEntity('east-zone','East Ruins','zone',34,0,5,5),makeEntity('west-zone','West Workshop','zone',-34,0,5,5));
 }
 world.entities=entities;
 const missionItems=[{id:'mission-start',type:'start' as const,title:'Mission Start',entityId:'start'},...entities.filter(entity=>['objective','enemy','trigger','checkpoint'].includes(entity.kind)).slice(0,8).map((entity,index)=>({id:'mission-'+(index+1),type:(entity.kind==='enemy'?'encounter':entity.kind==='trigger'?'trigger':entity.kind==='checkpoint'?'checkpoint':'objective') as MissionNodeType,title:entity.name,entityId:entity.id})),{id:'mission-finish',type:'finish' as const,title:'Mission Complete',entityId:'finish'}];
 world.mission=mission(missionItems);
 return world;
}
export function generateAssetTemplate(id:AssetTemplateId,origin:{x?:number;z?:number}={}):WorldEntity[]{
 const x=origin.x??0,z=origin.z??0,items:WorldEntity[]=[];
 const add=(name:string,kind:EntityKind,dx:number,dz:number,sx=1,sz=1,source:Record<string,unknown>={},y=0)=>items.push(makeEntity(id+'-'+items.length,name,kind,x+dx,z+dz,sx,sz,source,y));
 if(id==='cover-kit'){add('Tall Cover','cover',-3,0,1,3,{},1.5);add('Low Cover','cover',0,0,2,1,{},.55);add('Flank Cover','cover',3,0,1,2,{},1)}
 if(id==='gothic-gate'){add('Left Gate Pillar','mesh',-3,0,1,1,{},2);add('Right Gate Pillar','mesh',3,0,1,1,{},2);add('Gothic Arch Beam','mesh',0,-.5,3.5,.8,{},4.2);add('Gate Trigger','trigger',0,2,1.5,1.5,{triggerAction:'activate'})}
 if(id==='sci-fi-control'){add('Central Console','mesh',0,0,1.6,1,{},.8);add('Left Terminal','mesh',-3,1,.6,.6,{},.8);add('Right Terminal','mesh',3,1,.6,.6,{},.8);add('Control Light','light',0,-2,1,1,{lightType:'point',intensity:3,range:12},2.5);add('Interact Trigger','trigger',0,0,2,2,{triggerAction:'activate'})}
 if(id==='bridge-kit'){for(let i=0;i<5;i++)add('Bridge Deck '+(i+1),'mesh',0,i*2,2.5,1,{},.2);add('Left Rail','barrier',-2.6,4,.2,5,{},1.2);add('Right Rail','barrier',2.6,4,.2,5,{},1.2);add('Bridge Entry','checkpoint',0,-2)}
 if(id==='crate-stack'){add('Crate Base','mesh',0,0,1.4,1.4,{},.75);add('Crate Upper Left','mesh',-.65,-.65,.75,.75,{},2.25);add('Crate Upper Right','mesh',.65,-.65,.75,.75,{},2.25)}
 if(id==='lamp-post'){add('Lamp Base','mesh',0,0,.5,.5,{},.25);add('Lamp Post','mesh',0,0,.15,.15,{},1.5);add('Lamp Head','mesh',0,0,.6,.6,{},3);add('Light Anchor','light',0,0,.4,.4,{lightType:'point',intensity:2.5,range:18,castShadows:true},3)}
 return items;
}
export function generateHudTemplate(id:HudTemplateId):HudTemplate{
 const widgets:HudWidget[]=[{id:'health',type:'health',anchor:'bottom-left',x:4,y:91,width:20,height:5,visible:true,style:{accent:'#ff2d95',label:'HEALTH'}},{id:'reticle',type:'reticle',anchor:'center',x:50,y:50,width:2,height:2,visible:true,style:{accent:'#22d3ee'}},{id:'objective',type:'objective',anchor:'top-center',x:50,y:6,width:34,height:7,visible:true,style:{accent:'#a855f7',label:'CURRENT OBJECTIVE'}},{id:'ammo',type:'ammo',anchor:'bottom-right',x:88,y:91,width:10,height:5,visible:true,style:{accent:'#22d3ee',label:'AMMO'}}];
 if(id==='arena-shooter')widgets.push({id:'minimap',type:'minimap',anchor:'top-right',x:88,y:12,width:14,height:20,visible:true,style:{accent:'#22d3ee'}});
 if(id==='tactical'){widgets.find(widget=>widget.id==='ammo')!.width=7;widgets.find(widget=>widget.id==='objective')!.width=26;widgets.push({id:'interaction',type:'interaction',anchor:'bottom-center',x:50,y:83,width:28,height:5,visible:true,style:{accent:'#65e5be'}})}
 if(id==='objective-focused'){widgets.find(widget=>widget.id==='objective')!.width=44;widgets.push({id:'minimap',type:'minimap',anchor:'top-right',x:88,y:12,width:16,height:22,visible:true,style:{accent:'#a855f7'}},{id:'interaction',type:'interaction',anchor:'bottom-center',x:50,y:82,width:30,height:6,visible:true,style:{accent:'#22d3ee'}})}
 if(id==='boss-fight')widgets.push({id:'boss-health',type:'boss-health',anchor:'top-center',x:50,y:17,width:62,height:5,visible:true,style:{accent:'#ff2d95',label:'BOSS'}});
 if(id==='minimal'){widgets.splice(2,1);widgets.find(widget=>widget.id==='ammo')!.width=6;widgets.push({id:'interaction',type:'interaction',anchor:'bottom-center',x:50,y:84,width:22,height:4,visible:true,style:{accent:'#22d3ee'}})}
 return {schema:'worldx-hud-layout/v1',name:hudTemplates.find(item=>item.id===id)?.name??id,theme:'planet.X / WORLD.X',canvas:{width:1920,height:1080,safeMargin:4},widgets};
}
