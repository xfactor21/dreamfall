const {app,BrowserWindow,dialog,ipcMain}=require('electron');
const path=require('node:path');
const fs=require('node:fs/promises');
const {randomUUID}=require('node:crypto');
const {resolveProjectAssetPath,copyProjectAssets,createProjectBackup,importProjectAsset}=require('./projectPaths.cjs');
let win;
let currentProjectPath=null;
const recentProjectsFile=()=>path.join(app.getPath('userData'),'worldx-recent-projects.json');
async function readRecentProjects(){
 try{const data=JSON.parse(await fs.readFile(recentProjectsFile(),'utf8'));return Array.isArray(data)?data:[]}catch{return []}
}
async function recordRecentProject(filePath,document){
 const normalized=path.resolve(filePath),recent=await readRecentProjects();
 const entry={path:normalized,name:typeof document?.name==='string'&&document.name.trim()?document.name:path.basename(normalized),updatedAt:typeof document?.updatedAt==='string'?document.updatedAt:'',lastOpenedAt:new Date().toISOString()};
 const next=[entry,...recent.filter(item=>item&&item.path!==normalized)].slice(0,12);
 await fs.mkdir(path.dirname(recentProjectsFile()),{recursive:true});
 await fs.writeFile(recentProjectsFile(),JSON.stringify(next,null,2),'utf8');
}
function createWindow(){
 win=new BrowserWindow({width:1600,height:1000,minWidth:1100,minHeight:720,backgroundColor:'#090911',title:'WORLD.X — World Production Studio',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 const index=app.isPackaged?path.resolve(__dirname,'../worldx/dist/index.html'):path.resolve(__dirname,'../../worldx/dist/index.html');
 fs.access(index).then(()=>win.loadFile(index)).catch(()=>{dialog.showErrorBox('WORLD.X not built','Run the WORLD.X build before launching the desktop shell.');app.quit()});
 win.on('closed',()=>{win=null});
}
ipcMain.handle('worldx:open-project',async()=>{
 const result=await dialog.showOpenDialog(win,{title:'Open WORLD.X project',properties:['openFile'],filters:[{name:'WORLD.X project',extensions:['json']}]});
 if(result.canceled||!result.filePaths[0])return null;
 try{currentProjectPath=result.filePaths[0];const document=JSON.parse(await fs.readFile(currentProjectPath,'utf8'));await recordRecentProject(currentProjectPath,document);return document}catch(error){currentProjectPath=null;dialog.showErrorBox('Could not open project',String(error));return null}
});
ipcMain.handle('worldx:save-project',async(_event,document)=>{
 if(currentProjectPath){await fs.writeFile(currentProjectPath,JSON.stringify(document,null,2),'utf8');await fs.rm(currentProjectPath+'.worldx-recovery.json',{force:true});await recordRecentProject(currentProjectPath,document);return {saved:true,path:currentProjectPath}}
 const result=await dialog.showSaveDialog(win,{title:'Save WORLD.X project',defaultPath:'worldx-project.json',filters:[{name:'WORLD.X project',extensions:['json']}]});
 if(result.canceled||!result.filePath)return {saved:false};
 await fs.writeFile(result.filePath,JSON.stringify(document,null,2),'utf8');
 currentProjectPath=result.filePath;
 await recordRecentProject(currentProjectPath,document);
 return {saved:true,path:result.filePath};
});
ipcMain.handle('worldx:save-project-as',async(_event,document)=>{
 const result=await dialog.showSaveDialog(win,{title:'Save WORLD.X project copy',defaultPath:typeof document?.name==='string'&&document.name.trim()?document.name.replace(/[^a-zA-Z0-9._-]+/g,'-')+'.json':'worldx-project-copy.json',filters:[{name:'WORLD.X project',extensions:['json']}]});
 if(result.canceled||!result.filePath)return {saved:false};
 try{
  const destination=path.resolve(result.filePath);
  if(currentProjectPath)await copyProjectAssets(currentProjectPath,destination);
  await fs.mkdir(path.dirname(destination),{recursive:true});
  await fs.writeFile(destination,JSON.stringify(document,null,2),'utf8');
  currentProjectPath=destination;
  await fs.rm(currentProjectPath+'.worldx-recovery.json',{force:true});
  await recordRecentProject(currentProjectPath,document);
  return {saved:true,path:destination};
 }catch(error){dialog.showErrorBox('Save As failed',String(error));return {saved:false,message:String(error)}}
});
ipcMain.handle('worldx:backup-project',async()=>{
 if(!currentProjectPath)return {saved:false,message:'Save the project before creating a backup.'};
 try{
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  const backupDirectory=path.join(path.dirname(currentProjectPath),'backups','WORLD-X-'+stamp);
  const backupFile=await createProjectBackup(currentProjectPath,backupDirectory);
  return {saved:true,path:backupFile};
 }catch(error){return {saved:false,message:String(error)}}
});
ipcMain.handle('worldx:import-asset',async()=>{
 if(!currentProjectPath)return {saved:false,message:'Save the project first so the asset can be stored inside it.'};
 const result=await dialog.showOpenDialog(win,{title:'Import GLB / glTF model into WORLD.X project',properties:['openFile'],filters:[{name:'3D model',extensions:['glb','gltf']}]});
 if(result.canceled||!result.filePaths[0])return {saved:false,message:'Asset import cancelled.'};
 try{
  const imported=await importProjectAsset(result.filePaths[0],currentProjectPath);
  const manifestPath=path.join(path.dirname(currentProjectPath),'assets','worldx-assets.json');
  let manifest={schema:'worldx-asset-registry/v1',assets:[]};
  try{manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'))}catch{}
  if(!Array.isArray(manifest.assets))manifest.assets=[];
  const asset={id:randomUUID(),...imported,importedAt:new Date().toISOString()};
  manifest.assets.push(asset);
  await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2),'utf8');
  return {saved:true,...asset};
 }catch(error){return {saved:false,message:String(error)}}
});
ipcMain.handle('worldx:import-audio-asset',async()=>{
 if(!currentProjectPath)return {saved:false,message:'Save the project first so audio can be stored inside it.'};
 const result=await dialog.showOpenDialog(win,{title:'Import audio into WORLD.X project',properties:['openFile'],filters:[{name:'Audio',extensions:['mp3','wav','ogg','flac','m4a']}]});
 if(result.canceled||!result.filePaths[0])return {saved:false,message:'Audio import cancelled.'};
 try{
  const imported=await importProjectAsset(result.filePaths[0],currentProjectPath);
  const manifestPath=path.join(path.dirname(currentProjectPath),'assets','worldx-assets.json');
  let manifest={schema:'worldx-asset-registry/v1',assets:[]};
  try{manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'))}catch{}
  if(!Array.isArray(manifest.assets))manifest.assets=[];
  const asset={id:randomUUID(),...imported,importedAt:new Date().toISOString()};
  manifest.assets.push(asset);
  await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2),'utf8');
  return {saved:true,...asset};
 }catch(error){return {saved:false,message:String(error)}}
});

ipcMain.handle('worldx:import-texture-asset',async()=>{
 if(!currentProjectPath)return {saved:false,message:'Save the project first so textures can be stored inside it.'};
 const result=await dialog.showOpenDialog(win,{title:'Import terrain texture into WORLD.X project',properties:['openFile'],filters:[{name:'Image textures',extensions:['png','jpg','jpeg','webp','tif','tiff','bmp','ktx2']}]});
 if(result.canceled||!result.filePaths[0])return {saved:false,message:'Texture import cancelled.'};
 try{
  const imported=await importProjectAsset(result.filePaths[0],currentProjectPath);
  const manifestPath=path.join(path.dirname(currentProjectPath),'assets','worldx-assets.json');
  let manifest={schema:'worldx-asset-registry/v1',assets:[]};
  try{manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'))}catch{}
  if(!Array.isArray(manifest.assets))manifest.assets=[];
  const asset={id:randomUUID(),...imported,importedAt:new Date().toISOString()};
  manifest.assets.push(asset);
  await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2),'utf8');
  return {saved:true,...asset};
 }catch(error){return {saved:false,message:String(error)}}
});
ipcMain.handle('worldx:read-asset',async(_event,relativePath)=>{
 if(!currentProjectPath)return null;
 const target=await resolveProjectAssetPath(currentProjectPath,relativePath);
 const bytes=await fs.readFile(target);
 return new Uint8Array(bytes);
});
ipcMain.handle('worldx:list-recent-projects',async()=>{
 const entries=await readRecentProjects(),available=[];
 for(const entry of entries){try{await fs.access(entry.path);available.push(entry)}catch{}}
 return available;
});
ipcMain.handle('worldx:open-recent-project',async(_event,projectFile)=>{
 const entries=await readRecentProjects(),entry=entries.find(item=>item.path===projectFile);
 if(!entry)return null;
 try{currentProjectPath=entry.path;const document=JSON.parse(await fs.readFile(currentProjectPath,'utf8'));await recordRecentProject(currentProjectPath,document);return document}catch(error){currentProjectPath=null;dialog.showErrorBox('Could not open recent project',String(error));return null}
});
ipcMain.handle('worldx:list-assets',async()=>{
 if(!currentProjectPath)return [];
 const manifestPath=path.join(path.dirname(currentProjectPath),'assets','worldx-assets.json');
 let manifest;try{manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'))}catch{return []}
 if(manifest.schema!=='worldx-asset-registry/v1'||!Array.isArray(manifest.assets))return [];
 const available=[];
 for(const asset of manifest.assets){try{if(!asset||typeof asset.id!=='string'||typeof asset.relativePath!=='string')continue;const target=await resolveProjectAssetPath(currentProjectPath,asset.relativePath);const stat=await fs.stat(target);available.push({...asset,size:stat.size})}catch{}}
 return available;
});
ipcMain.handle('worldx:write-recovery',async(_event,document)=>{
 if(!currentProjectPath||!document||typeof document!=='object')return {saved:false};
 const payload={schema:'worldx-recovery/v1',projectPath:currentProjectPath,savedAt:new Date().toISOString(),document};
 await fs.writeFile(currentProjectPath+'.worldx-recovery.json',JSON.stringify(payload,null,2),'utf8');
 return {saved:true};
});
ipcMain.handle('worldx:read-recovery',async()=>{
 if(!currentProjectPath)return null;
 try{const payload=JSON.parse(await fs.readFile(currentProjectPath+'.worldx-recovery.json','utf8'));if(payload.schema==='worldx-recovery/v1'&&payload.projectPath===currentProjectPath)return payload}catch{}
 return null;
});
ipcMain.handle('worldx:clear-recovery',async()=>{
 if(!currentProjectPath)return false;
 await fs.rm(currentProjectPath+'.worldx-recovery.json',{force:true});
 return true;
});
ipcMain.handle('worldx:new-project',()=>{currentProjectPath=null;return true});
app.whenReady().then(()=>{createWindow();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow()})});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
