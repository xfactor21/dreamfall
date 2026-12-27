import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'co.planetx.dreamfall',
  appName: 'DREAMFALL ARENA',
  webDir: '../game/dist',
  backgroundColor: '#07030f',
  // LAN multiplayer: the tablet joins a PC host over ws://192.168.x.x
  // from this https-scheme WebView — with mixed content blocked that
  // socket never leaves the device ("multiplayer broken", Dec 27).
  android: { allowMixedContent: true },
  server: { androidScheme: 'https' }
};
export default config;
