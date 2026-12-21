import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'co.planetx.dreamfall',
  appName: 'DREAMFALL ARENA',
  webDir: '../game/dist',
  backgroundColor: '#07030f',
  android: { allowMixedContent: false },
  server: { androidScheme: 'https' }
};
export default config;
