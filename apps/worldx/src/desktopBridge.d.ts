import type {WorldDocument} from './worldSchema';
declare global {
 interface Window {
  worldxDesktop?: {
   openProject:()=>Promise<WorldDocument|null>;
   saveProject:(document:WorldDocument)=>Promise<{saved:boolean;path?:string}>;
   saveProjectAs:(document:WorldDocument)=>Promise<{saved:boolean;path?:string;message?:string}>;
   backupProject:()=>Promise<{saved:boolean;path?:string;message?:string}>;
   importAsset:()=>Promise<{saved:boolean;message?:string;id?:string;filename?:string;relativePath?:string;mimeType?:string;size?:number;importedAt?:string;dependencies?:Array<{uri:string;relativePath:string;mimeType:string}>}>;
   importAudioAsset:()=>Promise<{saved:boolean;message?:string;id?:string;filename?:string;relativePath?:string;mimeType?:string;size?:number;importedAt?:string}>;
   importTextureAsset:()=>Promise<{saved:boolean;message?:string;id?:string;filename?:string;relativePath?:string;mimeType?:string;size?:number;importedAt?:string}>;
   readAsset:(relativePath:string)=>Promise<Uint8Array|null>;
   writeRecovery:(document:WorldDocument)=>Promise<{saved:boolean}>;
   readRecovery:()=>Promise<{schema:string;savedAt:string;projectPath:string;document:unknown}|null>;
   clearRecovery:()=>Promise<boolean>;
   newProject:()=>Promise<boolean>;
   listRecentProjects:()=>Promise<Array<{path:string;name:string;updatedAt:string;lastOpenedAt:string}>>;
   openRecentProject:(projectFile:string)=>Promise<WorldDocument|null>;
   listAssets:()=>Promise<Array<{id:string;filename:string;relativePath:string;mimeType:string;size:number;importedAt:string;dependencies?:Array<{uri:string;relativePath:string;mimeType:string}>}>>;
  };
 }
}
export {};
