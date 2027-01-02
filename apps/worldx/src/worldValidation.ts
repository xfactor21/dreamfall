import type {EntityKind,WorldDocument} from './worldSchema';
import {validateMissionGraph} from './missionGraph';

const entityKinds:EntityKind[]=['mesh','enemy','objective','trigger','pickup','cover','barrier','zone','secret','start','finish','light','camera','checkpoint','cutscene'];
const transformKeys=['x','y','z','rx','ry','rz','sx','sy','sz'] as const;
type RecordValue=Record<string,unknown>;
const isRecord=(value:unknown):value is RecordValue=>typeof value==='object'&&value!==null&&!Array.isArray(value);

export interface WorldValidationResult {valid:boolean;issues:string[]}

export function validateWorldDocument(input:unknown):WorldValidationResult {
 const issues:string[]=[];
 if(!isRecord(input))return {valid:false,issues:['Project document must be a JSON object.']};
 if(input.schema!=='worldx-world/v1')issues.push('Unsupported or missing world schema; expected worldx-world/v1.');
 if(typeof input.name!=='string'||!input.name.trim())issues.push('World name must be a non-empty string.');
 if(input.units!=='meters')issues.push('World units must be meters.');
 if(typeof input.theme!=='string')issues.push('World theme must be a string.');
 if(!Array.isArray(input.entities))issues.push('World entities must be an array.');
 else {
  const ids=new Set<string>();
  input.entities.forEach((candidate,index)=>{
   const prefix='Entity '+index;
   if(!isRecord(candidate)){issues.push(prefix+' must be an object.');return}
   if(typeof candidate.id!=='string'||!candidate.id.trim())issues.push(prefix+' has no valid ID.');
   else if(ids.has(candidate.id))issues.push('Duplicate entity ID: '+candidate.id+'.');
   else ids.add(candidate.id);
   if(typeof candidate.name!=='string'||!candidate.name.trim())issues.push(prefix+' has no valid name.');
   if(typeof candidate.kind!=='string'||!entityKinds.includes(candidate.kind as EntityKind))issues.push(prefix+' has an unsupported entity kind.');
   if(typeof candidate.layer!=='string'||!candidate.layer.trim())issues.push(prefix+' has no valid layer.');
   if(typeof candidate.visible!=='boolean'||typeof candidate.locked!=='boolean')issues.push(prefix+' visibility and lock flags must be boolean.');
   if(typeof candidate.color!=='string'||!candidate.color.trim())issues.push(prefix+' has no valid display color.');
   if(!isRecord(candidate.transform))issues.push(prefix+' transform must be an object.');
   else for(const key of transformKeys)if(typeof candidate.transform[key]!=='number'||!Number.isFinite(candidate.transform[key]))issues.push(prefix+' transform '+key+' must be a finite number.');
   if(candidate.asset!==undefined&&typeof candidate.asset!=='string')issues.push(prefix+' asset reference must be a string.');
   if(candidate.source!==undefined){if(!isRecord(candidate.source))issues.push(prefix+' source metadata must be an object.');else{const source=candidate.source;for(const key of ['health','detectionRadius','attackRange','moveSpeed','aggression','spawnCount','spawnDelay','targetCount','order','intensity','range','angle','penumbra','volume','reverb'])if(source[key]!==undefined&&(typeof source[key]!=='number'||!Number.isFinite(source[key])))issues.push(prefix+' source '+key+' must be a finite number.');for(const key of ['health','detectionRadius','attackRange','moveSpeed','intensity','range','spawnDelay'])if(typeof source[key]==='number'&&source[key]<0)issues.push(prefix+' source '+key+' cannot be negative.');if(typeof source.angle==='number'&&(source.angle<=0||source.angle>=Math.PI/2))issues.push(prefix+' spot angle must be between 0 and 90 degrees.');if(typeof source.aggression==='number'&&(source.aggression<0||source.aggression>1))issues.push(prefix+' aggression must be between 0 and 1.');if(typeof source.spawnCount==='number'&&(!Number.isInteger(source.spawnCount)||source.spawnCount<1))issues.push(prefix+' spawn count must be a positive integer.');if(typeof source.targetCount==='number'&&(!Number.isInteger(source.targetCount)||source.targetCount<1))issues.push(prefix+' target count must be a positive integer.');if(typeof source.order==='number'&&(!Number.isInteger(source.order)||source.order<0))issues.push(prefix+' checkpoint order must be a non-negative integer.');if(typeof source.volume==='number'&&(source.volume<0||source.volume>1))issues.push(prefix+' audio volume must be between 0 and 1.');if(typeof source.reverb==='number'&&(source.reverb<0||source.reverb>1))issues.push(prefix+' audio reverb must be between 0 and 1.');if(typeof source.penumbra==='number'&&(source.penumbra<0||source.penumbra>1))issues.push(prefix+' light penumbra must be between 0 and 1.');if(typeof source.castShadows!=='undefined'&&typeof source.castShadows!=='boolean')issues.push(prefix+' cast shadows flag must be boolean.');if(typeof source.loop!=='undefined'&&typeof source.loop!=='boolean')issues.push(prefix+' audio loop flag must be boolean.');if(source.material!==undefined){if(!isRecord(source.material))issues.push(prefix+' material settings must be an object.');else{for(const key of ['roughness','metalness','emissiveIntensity','opacity'])if(source.material[key]!==undefined&&(typeof source.material[key]!=='number'||!Number.isFinite(source.material[key])))issues.push(prefix+' material '+key+' must be a finite number.');for(const key of ['baseColor','emissiveColor'])if(source.material[key]!==undefined&&typeof source.material[key]!=='string')issues.push(prefix+' material '+key+' must be a string.');for(const key of ['roughness','metalness','opacity'])if(typeof source.material[key]==='number'&&(source.material[key]<0||source.material[key]>1))issues.push(prefix+' material '+key+' must be between 0 and 1.')}}}}
  });
 }
 if(input.terrain!==undefined){
  const terrain=input.terrain;
  if(!isRecord(terrain))issues.push('Terrain document must be an object.');
  else{
   const resolution=terrain.resolution;
   if(typeof terrain.width!=='number'||!Number.isFinite(terrain.width)||terrain.width<=0)issues.push('Terrain width must be a positive finite number.');
   if(typeof terrain.depth!=='number'||!Number.isFinite(terrain.depth)||terrain.depth<=0)issues.push('Terrain depth must be a positive finite number.');
   if(typeof resolution!=='number'||!Number.isInteger(resolution)||resolution<3)issues.push('Terrain resolution must be an integer of at least 3.');
   if(!Array.isArray(terrain.heights))issues.push('Terrain heights must be an array.');
   else if(typeof resolution==='number'&&terrain.heights.length!==resolution*resolution)issues.push('Terrain height sample count does not match its resolution.');
   else if(terrain.heights.some(value=>typeof value!=='number'||!Number.isFinite(value)))issues.push('Terrain height samples must all be finite numbers.');
   if(typeof terrain.baseHeight!=='number'||!Number.isFinite(terrain.baseHeight))issues.push('Terrain base height must be a finite number.');
   if(terrain.materials!==undefined){if(!Array.isArray(terrain.materials)||terrain.materials.length===0)issues.push('Terrain material palette must be a non-empty array.');else{const materialIds=new Set<string>();terrain.materials.forEach((material,index)=>{if(!isRecord(material)||typeof material.id!=='string'||!material.id.trim()||typeof material.name!=='string'||!material.name.trim()||typeof material.color!=='string'||!material.color.trim())issues.push('Terrain material '+index+' is malformed.');else{if(materialIds.has(material.id))issues.push('Duplicate terrain material ID: '+material.id+'.');else materialIds.add(material.id);if(material.textureAsset!==undefined&&(typeof material.textureAsset!=='string'||!material.textureAsset.startsWith('assets/')||material.textureAsset.includes('\\\\')||material.textureAsset.split('/').some(part=>!part||part==='.'||part==='..'||part.includes(':'))))issues.push('Terrain material '+index+' has an unsafe texture path.');if(material.textureMimeType!==undefined&&(typeof material.textureMimeType!=='string'||!material.textureMimeType.startsWith('image/')))issues.push('Terrain material '+index+' texture must be an image.');if(material.uvScale!==undefined&&(typeof material.uvScale!=='number'||!Number.isFinite(material.uvScale)||material.uvScale<.1||material.uvScale>128))issues.push('Terrain material '+index+' UV scale must be between 0.1 and 128.')}})}}
   if(terrain.paint!==undefined){if(!Array.isArray(terrain.paint))issues.push('Terrain paint data must be an array.');else if(typeof resolution==='number'&&terrain.paint.length!==resolution*resolution)issues.push('Terrain paint sample count does not match its resolution.');else{const paletteSize=Array.isArray(terrain.materials)?terrain.materials.length:5;if(terrain.paint.some(value=>!Number.isInteger(value)||value<0||value>=paletteSize))issues.push('Terrain paint references an invalid material index.')}}
   if(terrain.weights!==undefined){if(!Array.isArray(terrain.weights))issues.push('Terrain material weights must be an array.');else if(typeof resolution==='number'&&terrain.weights.length!==resolution*resolution)issues.push('Terrain material weight sample count does not match its resolution.');else{const paletteSize=Array.isArray(terrain.materials)?terrain.materials.length:5;if(terrain.weights.some(row=>!Array.isArray(row)||row.length!==paletteSize||row.some(value=>typeof value!=='number'||!Number.isFinite(value)||value<0||value>1)||Math.abs(row.reduce((sum,value)=>sum+value,0)-1)>.001))issues.push('Terrain material weights must be finite, non-negative and sum to one.')}}
  }
 }
 if(input.mission!==undefined){const entityIds=new Set<string>();if(Array.isArray(input.entities))input.entities.forEach(entity=>{if(isRecord(entity)&&typeof entity.id==='string')entityIds.add(entity.id)});issues.push(...validateMissionGraph(input.mission,entityIds))}
 if(input.source!==undefined){
  if(!isRecord(input.source))issues.push('Source adapter data must be an object.');
  else{
   if(input.source.format!=='dreamfall-level-placement/v1')issues.push('Unsupported source adapter format.');
   if(!isRecord(input.source.payload))issues.push('Source adapter payload must be an object.');
   else if(input.source.payload.route!==undefined&&!Array.isArray(input.source.payload.route))issues.push('Source route must be an array when present.');
   else if(Array.isArray(input.source.payload.route)){
    input.source.payload.route.forEach((point,index)=>{
     if(!isRecord(point)||typeof point.x!=='number'||!Number.isFinite(point.x)||typeof point.z!=='number'||!Number.isFinite(point.z))issues.push('Route waypoint '+index+' must have finite X and Z coordinates.');
    });
   }
  }
 }
 return {valid:issues.length===0,issues};
}

export function assertWorldDocument(input:unknown):WorldDocument {
 const result=validateWorldDocument(input);
 if(!result.valid)throw new Error(result.issues.join(' '));
 return input as WorldDocument;
}
