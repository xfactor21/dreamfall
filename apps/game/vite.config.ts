
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
const r=(p:string)=>path.resolve(__dirname,p);
export default defineConfig({plugins:[react()],build:{chunkSizeWarningLimit:700,rollupOptions:{output:{manualChunks:{three:['three'],react:['react','react-dom']}}}},resolve:{alias:{
  '@dreamfall/content':r('../../packages/content/src/index.ts'),
  '@dreamfall/protocol':r('../../packages/protocol/src/index.ts'),
  '@dreamfall/sim':r('../../packages/sim/src/index.ts'),
  '@dreamfall/ui-kit':r('../../packages/ui-kit/src/index.ts')}}});
