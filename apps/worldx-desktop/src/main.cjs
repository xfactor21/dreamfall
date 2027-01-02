const {app,BrowserWindow,dialog,ipcMain}=require('electron');
const path=require('node:path');
const fs=require('node:fs/promises');
let win;
function createWindow(){
 win=new BrowserWindow({width:1600,height:1000,minWidth:1100,minHeight:720,backgroundColor:'#090911',title:'WORLD.X — World Production Studio',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 const index=app.isPackaged?path.resolve(__dirname,'../worldx/dist/index.html'):path.resolve(__dirname,'../../worldx/dist/index.html');
 fs.access(index).then(()=>win.loadFile(index)).catch(()=>{dialog.showErrorBox('WORLD.X not built','Run the WORLD.X build before launching the desktop shell.');app.quit()});
 win.on('closed',()=>{win=null});
}
ipcMain.handle('worldx:open-project',async()=>{
 const result=await dialog.showOpenDialog(win,{title:'Open WORLD.X project',properties:['openFile'],filters:[{name:'WORLD.X project',extensions:['json']}]});
 if(result.canceled||!result.filePaths[0])return null;
 try{return JSON.parse(await fs.readFile(result.filePaths[0],'utf8'))}catch(error){dialog.showErrorBox('Could not open project',String(error));return null}
});
ipcMain.handle('worldx:save-project',async(_event,document)=>{
 const result=await dialog.showSaveDialog(win,{title:'Save WORLD.X project',defaultPath:'worldx-project.json',filters:[{name:'WORLD.X project',extensions:['json']}]});
 if(result.canceled||!result.filePath)return {saved:false};
 await fs.writeFile(result.filePath,JSON.stringify(document,null,2),'utf8');
 return {saved:true,path:result.filePath};
});
app.whenReady().then(()=>{createWindow();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow()})});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
