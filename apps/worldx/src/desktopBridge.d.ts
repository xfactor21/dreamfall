import type {WorldDocument} from './worldSchema';
declare global {
 interface Window {
  worldxDesktop?: {
   openProject:()=>Promise<WorldDocument|null>;
   saveProject:(document:WorldDocument)=>Promise<{saved:boolean;path?:string}>;
  };
 }
}
export {};
