const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('worldxDesktop',{
  openProject:()=>ipcRenderer.invoke('worldx:open-project'),
  saveProject:(document)=>ipcRenderer.invoke('worldx:save-project',document),
  saveProjectAs:(document)=>ipcRenderer.invoke('worldx:save-project-as',document),
  backupProject:()=>ipcRenderer.invoke('worldx:backup-project'),
  importAsset:()=>ipcRenderer.invoke('worldx:import-asset'),
  importAudioAsset:()=>ipcRenderer.invoke('worldx:import-audio-asset'),
  importTextureAsset:()=>ipcRenderer.invoke('worldx:import-texture-asset'),
  readAsset:(relativePath)=>ipcRenderer.invoke('worldx:read-asset',relativePath),
  writeRecovery:(document)=>ipcRenderer.invoke('worldx:write-recovery',document),
  readRecovery:()=>ipcRenderer.invoke('worldx:read-recovery'),
  clearRecovery:()=>ipcRenderer.invoke('worldx:clear-recovery'),
  newProject:()=>ipcRenderer.invoke('worldx:new-project'),
  listRecentProjects:()=>ipcRenderer.invoke('worldx:list-recent-projects'),
  openRecentProject:(projectFile)=>ipcRenderer.invoke('worldx:open-recent-project',projectFile),
  listAssets:()=>ipcRenderer.invoke('worldx:list-assets')
});
