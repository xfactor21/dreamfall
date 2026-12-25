'use strict';
/** LAN multiplayer bridge (0.24.7): the only native surface exposed
 *  to the game. scan() finds DREAMFALL room servers on this network
 *  via UDP broadcast; host() starts the embedded room server so
 *  friends on the same Wi-Fi can discover + join this PC. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dreamfallLan', {
  scan: () => ipcRenderer.invoke('dreamfall:lan-scan'),
  host: () => ipcRenderer.invoke('dreamfall:lan-host'),
});
