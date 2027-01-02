import type {LinearLevel} from './levels';
import type {ChapterGeometry} from './geometry';

export interface WorldXRuntimeExport {
 schema:'worldx-dreamfall-runtime/v1';
 version:1;
 level:LinearLevel;
 geometry:ChapterGeometry;
 schematic?:unknown;
 relicAnchors?:unknown[];
 placement?:unknown;
}
export interface AppliedWorldXRuntime {level:LinearLevel;geometry:ChapterGeometry}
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
  if(!Array.isArray(level.route)||level.route.length<2)issues.push('Runtime level needs at least two route points.');
  else level.route.forEach((point,index)=>{if(!record(point)||!finite(point.x)||!finite(point.z)||!finite(point.y))issues.push('Runtime route point '+index+' is malformed.')});
  if(!Array.isArray(level.sections)||level.sections.length<1)issues.push('Runtime level needs at least one section.');
  else level.sections.forEach((section,index)=>{if(!record(section)||typeof section.id!=='string'||typeof section.title!=='string'||!Array.isArray(section.placements))issues.push('Runtime section '+index+' is malformed.')});
  if(!record(level.start)||!record(level.finish))issues.push('Runtime start or finish data is missing.');
 }
 if(!record(raw.geometry))issues.push('WORLD.X runtime export is missing geometry data.');
 else{
  const geometry=raw.geometry;
  if(!Number.isInteger(geometry.chapter)||!record(geometry.bounds))issues.push('Runtime geometry chapter or bounds are invalid.');
  for(const key of ['walls','bridges','flanks','zones','landmarks'])if(!Array.isArray(geometry[key]))issues.push('Runtime geometry '+key+' must be an array.');
  if(Array.isArray(geometry.walls))geometry.walls.forEach((wall,index)=>{if(!record(wall)||!['ax','az','bx','bz','h'].every(key=>finite(wall[key])))issues.push('Runtime wall '+index+' is malformed.')});
 }
 if(record(raw.level)&&record(raw.geometry)&&Number(raw.level.chapter)!==Number(raw.geometry.chapter))issues.push('Runtime level and geometry chapters do not match.');
 return issues;
}
export function applyWorldXRuntime(base:LinearLevel,raw:unknown):AppliedWorldXRuntime{
 const issues=validateWorldXRuntime(raw);
 if(issues.length)throw new Error('Invalid WORLD.X runtime export: '+issues.join(' '));
 const data=raw as WorldXRuntimeExport;
 if(data.level.chapter!==base.chapter)throw new Error('WORLD.X runtime chapter '+data.level.chapter+' does not match the selected DREAMFALL chapter '+base.chapter+'.');
 return {level:data.level,geometry:data.geometry};
}
