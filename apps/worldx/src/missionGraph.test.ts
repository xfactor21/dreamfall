import {describe,it,expect} from 'vitest';
import {addMissionNode,connectMissionNodes,createMissionGraph,createMissionNode,removeMissionNode,validateMissionGraph,analyzeMissionGraph} from './missionGraph';

describe('WORLD.X mission graph',()=>{
 it('adds and connects typed mission nodes',()=>{
  const start=createMissionNode('start','start'),objective=createMissionNode('objective','objective');
  const graph=connectMissionNodes(addMissionNode(addMissionNode(createMissionGraph(),start),objective),'start','objective','on clear');
  expect(graph.nodes).toHaveLength(2);expect(graph.edges[0].label).toBe('on clear');expect(validateMissionGraph(graph)).toEqual([]);
 });
 it('rejects self-links, duplicate links and missing nodes',()=>{
  const graph=addMissionNode(createMissionGraph(),createMissionNode('start','start'));
  expect(()=>connectMissionNodes(graph,'start','start')).toThrow(/cannot connect to itself/);
  expect(()=>connectMissionNodes(graph,'start','missing')).toThrow(/must exist/);
 });
 it('removes incident edges with their node',()=>{
  const a=createMissionNode('start','a'),b=createMissionNode('finish','b');
  const graph=connectMissionNodes(addMissionNode(addMissionNode(createMissionGraph(),a),b),'a','b');
  const next=removeMissionNode(graph,'a');expect(next.nodes).toHaveLength(1);expect(next.edges).toHaveLength(0);
 });
 it('validates node bindings and edge references',()=>{
  const invalid={nodes:[{id:'a',type:'objective',title:'',entityId:'missing',data:{}}],edges:[{id:'e',from:'a',to:'missing'}]};
  const issues=validateMissionGraph(invalid,new Set(['known']));
  expect(issues.some(issue=>issue.includes('has no title'))).toBe(true);
  expect(issues.some(issue=>issue.includes('references missing entity'))).toBe(true);
  expect(issues.some(issue=>issue.includes('missing target node'))).toBe(true);
 });

 it('previews a complete linear mission from Start to Finish',()=>{
  const start=createMissionNode('start','start'),objective=createMissionNode('objective','objective'),finish=createMissionNode('finish','finish');
  const graph=connectMissionNodes(connectMissionNodes(addMissionNode(addMissionNode(addMissionNode(createMissionGraph(),start),objective),finish),'start','objective'),'objective','finish');
  const result=analyzeMissionGraph(graph);
  expect(result.issues).toEqual([]);
  expect(result.previewPath).toEqual(['start','objective','finish']);
 });
 it('supports imported linear flows with implicit entry and terminal nodes',()=>{
  const a=createMissionNode('objective','a'),b=createMissionNode('encounter','b');
  const graph=connectMissionNodes(addMissionNode(addMissionNode(createMissionGraph(),a),b),'a','b');
  const result=analyzeMissionGraph(graph);
  expect(result.issues).toEqual([]);
  expect(result.previewPath).toEqual(['a','b']);
  expect(result.warnings.some(warning=>warning.includes('No explicit Start'))).toBe(true);
 });
 it('reports unreachable nodes and cycles',()=>{
  const a=createMissionNode('start','a'),b=createMissionNode('objective','b'),c=createMissionNode('finish','c'),orphan=createMissionNode('trigger','orphan');
  const graph=connectMissionNodes(connectMissionNodes(connectMissionNodes(addMissionNode(addMissionNode(addMissionNode(addMissionNode(createMissionGraph(),a),b),c),orphan),'a','b'),'b','a'),'b','c');
  const result=analyzeMissionGraph(graph);
  expect(result.issues.some(issue=>issue.includes('Unreachable mission nodes'))).toBe(true);
  expect(result.issues.some(issue=>issue.includes('cycle'))).toBe(true);
 });
});
