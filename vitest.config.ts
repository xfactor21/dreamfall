
import {defineConfig} from 'vitest/config';
import path from 'node:path';
const r=(p:string)=>path.resolve(__dirname,p);
export default defineConfig({resolve:{alias:{
  '@dreamfall/content':r('packages/content/src/index.ts'),
  '@dreamfall/protocol':r('packages/protocol/src/index.ts'),
  '@dreamfall/sim':r('packages/sim/src/index.ts')}},
  test:{include:['packages/**/src/**/*.test.ts','apps/game/src/**/*.test.ts','apps/server/src/**/*.test.ts','apps/worldx/src/**/*.test.ts']}});
