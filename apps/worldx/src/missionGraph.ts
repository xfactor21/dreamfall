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

export interface MissionGraphAnalysis {issues:string[];warnings:string[];reachableNodeIds:string[];previewPath:string[];rootIds:string[];terminalIds:string[]}
export function analyzeMissionGraph(graph:MissionGraph):MissionGraphAnalysis{
 const issues=validateMissionGraph(graph),warnings:string[]=[];
 if(issues.length)return {issues,warnings,reachableNodeIds:[],previewPath:[],rootIds:[],terminalIds:[]};
 if(!graph.nodes.length)return {issues:['Add mission nodes before previewing the flow.'],warnings,reachableNodeIds:[],previewPath:[],rootIds:[],terminalIds:[]};
 const outgoing=new Map<string,MissionEdge[]>(),incoming=new Map<string,number>();
 for(const node of graph.nodes){outgoing.set(node.id,[]);incoming.set(node.id,0)}
 for(const edge of graph.edges){outgoing.get(edge.from)!.push(edge);incoming.set(edge.to,(incoming.get(edge.to)??0)+1)}
 const rootIds=graph.nodes.filter(node=>(incoming.get(node.id)??0)===0).map(node=>node.id);
 const terminalIds=graph.nodes.filter(node=>(outgoing.get(node.id)??[]).length===0).map(node=>node.id);
 const explicitStarts=graph.nodes.filter(node=>node.type==='start').map(node=>node.id);
 const explicitFinishes=graph.nodes.filter(node=>node.type==='finish').map(node=>node.id);
 if(explicitStarts.length>1)issues.push('Mission flow should have one explicit Start node.');
 if(explicitStarts.length===0)warnings.push('No explicit Start node; preview begins at the first unconnected node.');
 if(rootIds.length===0)issues.push('Mission graph has no entry node.');
 if(rootIds.length>1&&explicitStarts.length===0)warnings.push('Multiple entry nodes exist; preview uses the first.');
 if(explicitFinishes.length===0)warnings.push('No explicit Finish node; terminal nodes are treated as completion.');
 if(terminalIds.length===0)issues.push('Mission graph has no terminal node.');
 const entries=explicitStarts.length?[explicitStarts[0]!]:rootIds.slice(0,1);
 const reachable=new Set<string>(),queue=[...entries];
 while(queue.length){const id=queue.shift()!;if(reachable.has(id))continue;reachable.add(id);for(const edge of outgoing.get(id)??[])queue.push(edge.to)}
 const reachableNodeIds=graph.nodes.filter(node=>reachable.has(node.id)).map(node=>node.id);
 const unreachable=graph.nodes.filter(node=>!reachable.has(node.id));
 if(unreachable.length)issues.push('Unreachable mission nodes: '+unreachable.map(node=>node.title).join(', ')+'.');
 const colors=new Map<string,number>();let hasCycle=false;
 const visit=(id:string)=>{const color=colors.get(id)??0;if(color===1){hasCycle=true;return}if(color===2)return;colors.set(id,1);for(const edge of outgoing.get(id)??[])visit(edge.to);colors.set(id,2)};
 for(const node of graph.nodes)visit(node.id);
 if(hasCycle)issues.push('Mission graph contains a cycle; preview requires an acyclic flow.');
 const finishIds=new Set(explicitFinishes.length?explicitFinishes:terminalIds);
 if(explicitFinishes.length&&!explicitFinishes.some(id=>reachable.has(id)))issues.push('No Finish node is reachable from the Start node.');
 if(explicitFinishes.length){const deadEnds=graph.nodes.filter(node=>reachable.has(node.id)&&(outgoing.get(node.id)??[]).length===0&&node.type!=='finish');if(deadEnds.length)issues.push('Flow ends before Finish at: '+deadEnds.map(node=>node.title).join(', ')+'.')}
 const findPath=(id:string,visited:Set<string>):string[]|null=>{
  if(finishIds.has(id))return [id];
  if(visited.has(id))return null;
  const nextVisited=new Set(visited);nextVisited.add(id);
  for(const edge of outgoing.get(id)??[]){const tail=findPath(edge.to,nextVisited);if(tail)return [id,...tail]}
  return null;
 };
 const previewPath=entries.length?findPath(entries[0]!,new Set())??[]:[];
 if(!previewPath.length)issues.push('No complete path reaches a Finish or terminal node.');
 if(previewPath.some(id=>(outgoing.get(id)??[]).length>1))warnings.push('Preview follows the first complete branch; edge conditions are not executed.');
 return {issues:[...new Set(issues)],warnings:[...new Set(warnings)],reachableNodeIds,previewPath,rootIds,terminalIds};
}
