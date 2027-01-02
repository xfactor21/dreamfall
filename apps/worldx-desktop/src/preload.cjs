const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('worldxDesktop',{
  openProject:()=>ipcRenderer.invoke('worldx:open-project'),
  saveProject:(document)=>ipcRenderer.invoke('worldx:save-project',document)
});
