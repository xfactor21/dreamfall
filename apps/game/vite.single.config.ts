import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
const r=(p:string)=>path.resolve(__dirname,p);
// Single-file play build: no manual chunks, inline dynamic imports, so the
// resulting JS/CSS can be inlined into one double-click HTML.
export default defineConfig({plugins:[react()],build:{outDir:'dist-single',chunkSizeWarningLimit:2000,assetsInlineLimit:100000000,rollupOptions:{output:{inlineDynamicImports:true}}},resolve:{alias:{
  '@dreamfall/content':r('../../packages/content/src/index.ts'),
  '@dreamfall/protocol':r('../../packages/protocol/src/index.ts'),
  '@dreamfall/sim':r('../../packages/sim/src/index.ts'),
  '@dreamfall/ui-kit':r('../../packages/ui-kit/src/index.ts')}}});
