import type {TerrainDocument} from './terrain';
import {createMissionGraph,type MissionGraph} from './missionGraph';
export type EntityKind='mesh'|'enemy'|'objective'|'trigger'|'pickup'|'cover'|'barrier'|'zone'|'secret'|'start'|'finish'|'light'|'camera'|'checkpoint'|'cutscene';
export interface Transform {x:number;y:number;z:number;rx:number;ry:number;rz:number;sx:number;sy:number;sz:number}
export interface WorldEntity {
  id:string;name:string;kind:EntityKind;transform:Transform;visible:boolean;locked:boolean;
  color:string;asset?:string;canon?:boolean;sectionId?:string;layer:string;
  source?:Record<string,unknown>;
}
export interface WorldDocument {
  source?:{format:'dreamfall-level-placement/v1';payload:Record<string,unknown>};terrain?:TerrainDocument;mission?:MissionGraph;
  schema:'worldx-world/v1';name:string;units:'meters';theme:string;
  entities:WorldEntity[];createdAt:string;updatedAt:string;
}
export const identityTransform=():Transform=>({x:0,y:0,z:0,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1});
export function createWorld(name='Untitled World'):WorldDocument{
  return {schema:'worldx-world/v1',name,units:'meters',theme:'Dreamfall / Wonderland',entities:[],mission:createMissionGraph(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
}
