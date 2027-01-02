const {app,BrowserWindow,dialog}=require('electron');
const path=require('node:path');
const fs=require('node:fs');
let win;
function createWindow(){
 win=new BrowserWindow({width:1600,height:1000,minWidth:1100,minHeight:720,backgroundColor:'#090911',title:'WORLD.X — World Production Studio',webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});
 const index=app.isPackaged?path.resolve(__dirname,'../worldx/dist/index.html'):path.resolve(__dirname,'../../worldx/dist/index.html');
 if(!fs.existsSync(index)){dialog.showErrorBox('WORLD.X not built','Run the WORLD.X build before launching the desktop shell.');app.quit();return;}
 win.loadFile(index);
 win.on('closed',()=>{win=null});
}
app.whenReady().then(()=>{createWindow();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow()})});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
