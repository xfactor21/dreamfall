const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('worldxDesktop',{
  openProject:()=>ipcRenderer.invoke('worldx:open-project'),
  saveProject:(document)=>ipcRenderer.invoke('worldx:save-project',document),
  importAsset:()=>ipcRenderer.invoke('worldx:import-asset'),
  readAsset:(relativePath)=>ipcRenderer.invoke('worldx:read-asset',relativePath)
});
