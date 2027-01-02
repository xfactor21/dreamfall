export type MissionNodeType='start'|'objective'|'encounter'|'trigger'|'checkpoint'|'cutscene'|'finish';
export interface MissionNode {id:string;type:MissionNodeType;title:string;entityId?:string;data:Record<string,unknown>}
export interface MissionEdge {id:string;from:string;to:string;label?:string;condition?:string}
export interface MissionGraph {nodes:MissionNode[];edges:MissionEdge[]}
export const missionNodeTypes:MissionNodeType[]=['start','objective','encounter','trigger','checkpoint','cutscene','finish'];
export const createMissionGraph=():MissionGraph=>({nodes:[],edges:[]});
export function createMissionNode(type:MissionNodeType,id:string=crypto.randomUUID()):MissionNode{
 const title=type==='start'?'Mission Start':type==='finish'?'Mission Complete':type[0].toUpperCase()+type.slice(1);
 return {id,type,title,data:{}};
}
export function addMissionNode(graph:MissionGraph,node:MissionNode):MissionGraph{
 if(graph.nodes.some(item=>item.id===node.id))throw new Error('Mission node ID already exists.');
 return {...graph,nodes:[...graph.nodes,node]};
}
export function updateMissionNode(graph:MissionGraph,id:string,patch:Partial<Omit<MissionNode,'id'>>):MissionGraph{
 return {...graph,nodes:graph.nodes.map(node=>node.id===id?{...node,...patch}:node)};
}
export function removeMissionNode(graph:MissionGraph,id:string):MissionGraph{
 return {...graph,nodes:graph.nodes.filter(node=>node.id!==id),edges:graph.edges.filter(edge=>edge.from!==id&&edge.to!==id)};
}
export function connectMissionNodes(graph:MissionGraph,from:string,to:string,label=''):MissionGraph{
 if(from===to)throw new Error('A mission node cannot connect to itself.');
 if(!graph.nodes.some(node=>node.id===from)||!graph.nodes.some(node=>node.id===to))throw new Error('Both mission nodes must exist before connecting them.');
 if(graph.edges.some(edge=>edge.from===from&&edge.to===to))throw new Error('These mission nodes are already connected.');
 return {...graph,edges:[...graph.edges,{id:crypto.randomUUID(),from,to,label:label.trim()||undefined}]};
}
export function validateMissionGraph(graph:unknown,entityIds?:Set<string>):string[]{
 const issues:string[]=[];
 if(!graph||typeof graph!=='object'||Array.isArray(graph))return ['Mission graph must be an object.'];
 const value=graph as Record<string,unknown>;
 if(!Array.isArray(value.nodes))issues.push('Mission graph nodes must be an array.');
 if(!Array.isArray(value.edges))issues.push('Mission graph edges must be an array.');
 if(!Array.isArray(value.nodes)||!Array.isArray(value.edges))return issues;
 const ids=new Set<string>();
 value.nodes.forEach((raw,index)=>{
  if(!raw||typeof raw!=='object'||Array.isArray(raw)){issues.push('Mission node '+index+' must be an object.');return}
  const node=raw as Record<string,unknown>;
  if(typeof node.id!=='string'||!node.id.trim())issues.push('Mission node '+index+' has no valid ID.');
  else if(ids.has(node.id))issues.push('Duplicate mission node ID: '+node.id+'.');
  else ids.add(node.id);
  if(typeof node.type!=='string'||!missionNodeTypes.includes(node.type as MissionNodeType))issues.push('Mission node '+index+' has an unsupported type.');
  if(typeof node.title!=='string'||!node.title.trim())issues.push('Mission node '+index+' has no title.');
  if(node.entityId!==undefined&&typeof node.entityId!=='string')issues.push('Mission node '+index+' entity binding must be a string.');
  else if(typeof node.entityId==='string'&&entityIds&&!entityIds.has(node.entityId))issues.push('Mission node '+index+' references missing entity '+node.entityId+'.');
  if(!node.data||typeof node.data!=='object'||Array.isArray(node.data))issues.push('Mission node '+index+' data must be an object.');
 });
 const edgeIds=new Set<string>(),pairs=new Set<string>();
 value.edges.forEach((raw,index)=>{
  if(!raw||typeof raw!=='object'||Array.isArray(raw)){issues.push('Mission edge '+index+' must be an object.');return}
  const edge=raw as Record<string,unknown>;
  if(typeof edge.id!=='string'||!edge.id.trim())issues.push('Mission edge '+index+' has no valid ID.');
  else if(edgeIds.has(edge.id))issues.push('Duplicate mission edge ID: '+edge.id+'.');
  else edgeIds.add(edge.id);
  if(typeof edge.from!=='string'||!ids.has(edge.from))issues.push('Mission edge '+index+' has a missing source node.');
  if(typeof edge.to!=='string'||!ids.has(edge.to))issues.push('Mission edge '+index+' has a missing target node.');
  if(typeof edge.from==='string'&&typeof edge.to==='string'){
   if(edge.from===edge.to)issues.push('Mission edge '+index+' cannot connect a node to itself.');
   const pair=edge.from+'→'+edge.to;if(pairs.has(pair))issues.push('Duplicate mission connection '+pair+'.');else pairs.add(pair);
  }
  if(edge.label!==undefined&&typeof edge.label!=='string')issues.push('Mission edge '+index+' label must be a string.');
  if(edge.condition!==undefined&&typeof edge.condition!=='string')issues.push('Mission edge '+index+' condition must be a string.');
 });
 return issues;
}
