import {useState} from 'react';
import type {WorldEntity} from './worldSchema';
import {addMissionNode,connectMissionNodes,createMissionNode,missionNodeTypes,removeMissionNode,updateMissionNode,type MissionGraph,type MissionNodeType} from './missionGraph';

interface Props {graph:MissionGraph;entities:WorldEntity[];onChange:(graph:MissionGraph)=>void;notify:(message:string)=>void}
export function MissionGraphPanel({graph,entities,onChange,notify}:Props){
 const [selected,setSelected]=useState<string[]>([]);
 const add=(type:MissionNodeType)=>{try{const node=createMissionNode(type);onChange(addMissionNode(graph,node));setSelected([node.id])}catch(error){notify(error instanceof Error?error.message:'Could not add mission node')}};
 const toggle=(id:string)=>setSelected(items=>items.includes(id)?items.filter(item=>item!==id):items.length<2?[...items,id]:[items[1],id]);
 const connect=()=>{if(selected.length!==2)return;try{onChange(connectMissionNodes(graph,selected[0],selected[1]));notify('Mission connection added')}catch(error){notify(error instanceof Error?error.message:'Could not connect mission nodes')}};
 const update=(id:string,patch:Parameters<typeof updateMissionNode>[2])=>onChange(updateMissionNode(graph,id,patch));
 const remove=(id:string)=>{onChange(removeMissionNode(graph,id));setSelected(items=>items.filter(item=>item!==id))};
 const title=(id:string)=>graph.nodes.find(node=>node.id===id)?.title??'Missing node';
 return <section className="wx-mission-panel">
  <div className="panel-head"><b>MISSION GRAPH</b><span>{graph.nodes.length} NODES · {graph.edges.length} LINKS</span></div>
  <div className="route-actions">{missionNodeTypes.map(type=><button key={type} onClick={()=>add(type)}>＋ {type.toUpperCase()}</button>)}</div>
  {graph.nodes.length===0?<div className="empty-inspector">Add a start, objective, encounter or other mission node. Select two nodes to connect the flow.</div>:null}
  {graph.nodes.map((node,index)=><div className={'wx-mission-node '+(selected.includes(node.id)?'selected':'')} key={node.id}>
   <div className="wx-mission-node-head"><button onClick={()=>toggle(node.id)}><span>{index+1}</span><b>{node.type.toUpperCase()}</b></button><button className="danger" onClick={()=>remove(node.id)}>REMOVE</button></div>
   <label className="field-label">NODE TITLE<input value={node.title} onChange={event=>update(node.id,{title:event.target.value})}/></label>
   <label className="field-label">BOUND WORLD ENTITY<select value={node.entityId??''} onChange={event=>update(node.id,{entityId:event.target.value||undefined})}><option value="">Unbound</option>{entities.map(entity=><option key={entity.id} value={entity.id}>{entity.name}</option>)}</select></label>
  </div>)}
  <button className="wide" disabled={selected.length!==2} onClick={connect}>CONNECT 2 SELECTED NODES</button>
  {graph.edges.length?<div className="wx-mission-links"><div className="outliner-meta">MISSION CONNECTIONS</div>{graph.edges.map(edge=><div className="wx-mission-link" key={edge.id}><span>{title(edge.from)} → {title(edge.to)}</span><input value={edge.label??''} placeholder="Condition / label" onChange={event=>onChange({...graph,edges:graph.edges.map(item=>item.id===edge.id?{...item,label:event.target.value}:item)})}/><button className="danger" onClick={()=>onChange({...graph,edges:graph.edges.filter(item=>item.id!==edge.id)})}>×</button></div>)}</div>:null}
 </section>;
}
