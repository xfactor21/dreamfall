#!/usr/bin/env node
// Structure/content audit — runs with plain node, no install needed.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path'; import {fileURLToPath} from 'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
let fail=0; const ok=(c,m)=>{console.log((c?'✓ ':'✗ ')+m); if(!c)fail++};
for(const p of ['package.json','pnpm-workspace.yaml','tsconfig.base.json','README.md',
 'apps/game/src/main.tsx','apps/game/src/ui/App.tsx','apps/game/src/ui/VirtualGamepad.tsx',
 'apps/game/src/input/InputManager.ts','apps/game/src/engine/renderer.ts',
 'apps/game/src/gameplay/Game.ts','apps/game/src/worlds/buildWorld.ts',
 'apps/game/src/characters/operatorMesh.ts','apps/game/src/weapons/viewmodel.ts',
 'apps/server/src/index.ts','packages/sim/src/index.ts','packages/protocol/src/index.ts',
 'packages/content/src/index.ts','packages/ui-kit/src/index.ts',
 'assets/models','assets/textures','assets/audio','assets/icons','assets/CREDITS.md',
 'docs/BUILD-PLAN.md','docs/DESIGN.md','docs/INPUT.md'])
  ok(existsSync(join(root,p)),'exists '+p);
const data=n=>JSON.parse(readFileSync(join(root,'packages/content/src/data',n),'utf8'));
ok(data('operators.json').length===18,'18 operators (incl. Wanderer + Alice B + Chris + Mila limited)');
ok(data('worlds.json').length===6,'6 worlds');
ok(data('weapons.json').length===28,'28 weapons (9 shared + 15 signatures + 3 limited)');
ok(data('abilities.json').length===6,'6 abilities');
ok(data('campaign.json').length===6,'6 campaign chapters');
const sim=readFileSync(join(root,'packages/sim/src/index.ts'),'utf8');
ok(!/from 'three'|document\.|window\./.test(sim),'sim purity: no DOM/Three');
const app=readFileSync(join(root,'apps/game/src/ui/App.tsx'),'utf8');
for(const t of ['QUICK PLAY','CAMPAIGN','OPERATORS','STORE — FREE'])ok(app.includes(t),'menu: '+t);
for(const t of ['GEARHEART RUN','BATTLE ROYALE — LOCKED','isArenaUnlocked','completeChapter','equipLook'])
  ok(app.includes(t),'integration: '+t);
ok(existsSync(join(root,'apps/game/src/gameplay/campaign.ts')),'exists campaign objective logic');
ok(existsSync(join(root,'docs/BETA-SECOND-5-PHASE-PLAN.md')),'exists second 5-phase plan');
const camp=data('campaign.json');
ok(camp[0].goal?.need===5,'ch1: 5 objectives (Gearworks added 0.24.13)');
ok(camp[0].unlocks?.arena==='clock','ch1 unlocks clock arena');
const inp=readFileSync(join(root,'apps/game/src/input/actions.ts'),'utf8');
ok(inp.includes("'A Select'"),'gamepad A = select prompt');
const shots=readdirSync(join(root,'assets/reference/v5-screenshots')).filter(f=>f.endsWith('.png'));
ok(shots.length>=10,`v5 reference screenshots copied (${shots.length})`);
for(const f of ['apps/game/src/audio/engine.ts','apps/game/src/gameplay/beta2.ts','docs/KNOWN-ISSUES.md','vercel.json','.gitignore'])
  ok(existsSync(join(root,f)),'C1-C5 exists '+f);
const game=readFileSync(join(root,'apps/game/src/gameplay/Game.ts'),'utf8');
for(const t of ['chapterId','ability','arenaWave'])ok(game.toLowerCase().includes(t.toLowerCase()),'game: '+t);
// 0.24.11: deployable walls/ramps removed, Halo default layout
ok(!game.includes('spawnWeave')&&!inp.includes('dreamweave'),'no deployable weave');
ok(inp.includes("4:'grenade'")&&inp.includes("5:'ability'")&&inp.includes("3:'weaponNext'"),'Halo LB grenade RB ability Y switch');
// 0.24.12 dark-gothic castle shell over procedural collision/gate
const linMap=readFileSync(join(root,'apps/game/src/worlds/linear/map.ts'),'utf8');
for(const t of ['wonderland-castle-exterior','wonderland-castle-hall',
  'wonderland-castle-causeway','castleGateBars','bridgeProcedural'])
  ok(linMap.includes(t),'castle shell: '+t);
for(const id of ['exterior-lod0','exterior','exterior-lod2','hall-lod0','hall','hall-lod2','causeway','causeway-lod2','drawbridge-lod0','drawbridge','drawbridge-lod2'])
  ok(existsSync(join(root,`assets/authored/wonderland-castle-${id}.glb.gz.b64`)),
    'castle authored encoded: '+id);
for(const t of ['new BrBots','new LinearDirector','buildLinearMap','onBrComplete'])
  ok(game.includes(t),'live wiring: '+t);
// 0.24.13 Chris Ch1 placement district
for(const t of ['ch1-authored-card-cover','crooked-gearworks','Queen effigy','authoredCheckpoints'])
  ok(linMap.includes(t)||readFileSync(join(root,'apps/game/src/worlds/linear/levels.ts'),'utf8').includes(t),'ch1 district: '+t);
ok(existsSync(join(root,'apps/game/src/worlds/linear/ch1-gearheart-placement.json')),'ch1 placement exact copy');
// 0.10 lighting/sound/perf pass (docs/LIGHTING-SOUND-PERF-0.10.md)
const post=readFileSync(join(root,'apps/game/src/engine/post.ts'),'utf8');
for(const t of ['GTAOPass','SMAAPass','FXAAPass','CHAPTER_GRADES',
  'exposureServoStep','setChapterGrade','TIER_POST'])
  ok(post.includes(t),'post: '+t);
const rend=readFileSync(join(root,'apps/game/src/engine/renderer.ts'),'utf8');
ok(rend.includes('applyShadowTier'),'renderer: shadow tiers');
const fx=readFileSync(join(root,'apps/game/src/worlds/fx.ts'),'utf8');
for(const t of ['batchStaticMeshes','dedupeMaterials','drawCensus',
  'makeDistanceCuller'])
  ok(fx.includes(t),'fx perf: '+t);
const bw=readFileSync(join(root,'apps/game/src/worlds/buildWorld.ts'),'utf8');
ok(bw.includes('batchStaticMeshes(scene'),'buildWorld: batching wired');
const au=readFileSync(join(root,'apps/game/src/audio/engine.ts'),'utf8');
for(const t of ['spatialize','playAt','setListener','setChapter',
  'impulseData','duck','bossStinger','footstep','enemyGrowl'])
  ok(au.includes(t),'audio: '+t);
for(const f of ['apps/game/src/engine/perf.test.ts',
  'apps/game/src/engine/post.test.ts','docs/LIGHTING-SOUND-PERF-0.10.md'])
  ok(existsSync(join(root,f)),'0.10 exists '+f);
// 0.24.14 schematic levels (SEC-1..4 / 8:00 par / unlockable relics)
for(const t of ['SEC-1','Clockwork Grapple','Glitch Dash','Spore Glide',
  'Cheshire Blink','Echo Thread-Hook','Gravity Boots','paceTargetSec:480'])
  ok(readFileSync(join(root,'apps/game/src/worlds/linear/schematic.ts'),'utf8')
    .includes(t),'schematic: '+t);
ok(existsSync(join(root,'docs/SCHEMATIC-LEVELS-0.24.14.md')),'exists schematic doc');
ok(linMap.includes('schematic-landmark-'),'schematic signposts in map');
console.log(fail?`\nAUDIT FAIL: ${fail}`:'\nAUDIT PASS');
process.exit(fail?1:0);
