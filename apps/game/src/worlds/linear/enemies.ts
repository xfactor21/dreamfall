import type {DummySpawn} from '../../bots/dummies';

/** Linear-campaign enemy archetypes: 3 DISTINCT types per level, distinct
 *  in behaviour (speed / fire cadence / damage / aggro / preferred range /
 *  scale / health via the per-spawn tuning in bots/dummies.ts), not just
 *  operator skins. The operatorId is only the current procedural shell —
 *  swapping in dedicated enemy meshes later changes `operatorId`/`scale`
 *  here and nothing in level data. Counterplay is the design intent the
 *  HUD/comms teach; keep it honest to the numbers below.
 *
 *  Difficulty still scales everything: these multipliers ride on top of
 *  BOT_DIFFICULTY (rookie/standard/nightmare) in dummies.ts. */
export type EnemyRole='rusher'|'rifleman'|'sniper'|'ambusher'|'brute';
export interface EnemyType{
  id:string; name:string; levelId:string; role:EnemyRole;
  /** Procedural shell (content operator id) until dedicated meshes exist. */
  operatorId:string;
  health:number; scale:number; patrol:number;
  speedMul:number; fireIntervalMul:number; damageMul:number; aggroMul:number;
  preferredRange:number;
  /** One-line tell + counter, for comms/HUD teaching. */
  tell:string; counterplay:string;
  /** GLB asset id (assets/models/enemies/<id>.glb, shared Dreamworld set). */
  assetId?:string;
}

export const ENEMY_TYPES:EnemyType[]=[
  // --- Ch.1 Clockwork Tower (Gearheart Run) -------------------------------
  {id:'gear-rusher',assetId:'tick-drone',name:'Gear Rusher',levelId:'ch1-gearheart-run',
   role:'rusher',operatorId:'rookie',health:70,scale:0.94,patrol:5,
   speedMul:1.55,fireIntervalMul:0.62,damageMul:0.55,aggroMul:1.15,
   preferredRange:5,
   tell:'Sparks fly off its heels — it wants to be inside your guard.',
   counterplay:'Backpedal + slide; it folds fast, never let two corner you.'},
  {id:'brass-lancer',assetId:'cog-sentry',name:'Brass Lancer',levelId:'ch1-gearheart-run',
   role:'rifleman',operatorId:'clock',health:120,scale:1,patrol:4,
   speedMul:1,fireIntervalMul:1,damageMul:1,aggroMul:1,
   preferredRange:15,
   tell:'Telegraphed lance-glow, disciplined strafes between cover.',
   counterplay:'Break line of sight on the telegraph; punish the strafe.'},
  {id:'tower-warden',assetId:'pendulum-brute',name:'Tower Warden',levelId:'ch1-gearheart-run',
   role:'brute',operatorId:'mono',health:340,scale:1.32,patrol:2.5,
   speedMul:0.62,fireIntervalMul:1.35,damageMul:1.9,aggroMul:0.9,
   preferredRange:11,
   tell:'Slow, huge, hits like a falling gear. Never retreats far.',
   counterplay:'Kite around the tower base; Resonance headshots melt it.'},

  // --- Ch.2 Neon Void (Codefall Run) --------------------------------------
  {id:'glyph-stalker',assetId:'echo-wraith',name:'Glyph Stalker',levelId:'ch2-codefall-run',
   role:'rusher',operatorId:'void',health:85,scale:0.96,patrol:6,
   speedMul:1.45,fireIntervalMul:0.7,damageMul:0.7,aggroMul:1.25,
   preferredRange:7,
   tell:'Code-glyphs smear sideways — it strafes wider than anything.',
   counterplay:'Lead your shots or dash through it; do not chase the strafe.'},
  {id:'code-sniper',assetId:'void-eye',name:'Code Sniper',levelId:'ch2-codefall-run',
   role:'sniper',operatorId:'singer',health:95,scale:1,patrol:2,
   speedMul:0.8,fireIntervalMul:1.9,damageMul:2.4,aggroMul:1.6,
   preferredRange:27,
   tell:'Long pink telegraph from the monoliths. One shot, big chunk.',
   counterplay:'Sprint between monoliths on its reload; close the distance.'},
  {id:'null-brute',assetId:'code-stalker',name:'Null Brute',levelId:'ch2-codefall-run',
   role:'brute',operatorId:'nightmare',health:380,scale:1.38,patrol:2.5,
   speedMul:0.58,fireIntervalMul:1.25,damageMul:2.1,aggroMul:0.95,
   preferredRange:10,
   tell:'A walking deletion. The code rivers dim around it.',
   counterplay:'Dreamweave a wall, shoot around it; never trade in the open.'},

  // --- Ch.3 Burrow Floor (Rootway) ----------------------------------------
  {id:'spore-runner',assetId:'firefly-wisp',name:'Spore Runner',levelId:'ch3-rootway',
   role:'rusher',operatorId:'burrow',health:75,scale:0.92,patrol:6,
   speedMul:1.65,fireIntervalMul:0.58,damageMul:0.5,aggroMul:1.1,
   preferredRange:4.5,
   tell:'Puffs of spores mark its zigzag through the ferns.',
   counterplay:'Scattergun country. One close blast ends the zigzag.'},
  {id:'root-ambusher',assetId:'spore-husk',name:'Root Ambusher',levelId:'ch3-rootway',
   role:'ambusher',operatorId:'host',health:130,scale:1.02,patrol:3,
   speedMul:0.95,fireIntervalMul:0.9,damageMul:1.25,aggroMul:0.8,
   preferredRange:12,
   tell:'Holds still under the root arches until you cross its line.',
   counterplay:'Check the arches before you commit; grenade/dash the pocket.'},
  {id:'mother-guardian',assetId:'thorn-brute',name:'Mother Guardian',levelId:'ch3-rootway',
   role:'brute',operatorId:'royal',health:420,scale:1.45,patrol:2,
   speedMul:0.55,fireIntervalMul:1.3,damageMul:2.2,aggroMul:1,
   preferredRange:10,
   tell:'The Mother Mushroom\'s bodyguard. The whole grove watches it.',
   counterplay:'Use the mushroom stem as a pillar; kill its runners first.'},
  // --- Ch.4 Wonderland (Down the Rabbit Hole) -----------------------------
  {id:'card-knight',name:'Card Knight',levelId:'ch4-wonderland',
   role:'rifleman',operatorId:'royal',health:140,scale:1.04,patrol:3.5,
   speedMul:0.92,fireIntervalMul:0.95,damageMul:1.1,aggroMul:1,
   preferredRange:14,assetId:'card-knight-sentry',
   tell:'Suit-rank shield wall, disciplined volleys in formation.',
   counterplay:'Resonance kills break the formation; flank the shield line.'},
  {id:'cheshire-drone',name:'Cheshire Drone',levelId:'ch4-wonderland',
   role:'rusher',operatorId:'host',health:80,scale:0.9,patrol:6,
   speedMul:1.6,fireIntervalMul:0.6,damageMul:0.6,aggroMul:1.2,
   preferredRange:5.5,assetId:'cheshire-drone',
   tell:'A grin appears before the drone does — it blinks sideways.',
   counterplay:'Lead the grin, scattergun close, or drop a mushroom cap on it.'},
  {id:'red-queen',name:'The Red Queen',levelId:'ch4-wonderland',
   role:'brute',operatorId:'royal',health:520,scale:1.5,patrol:2,
   speedMul:0.6,fireIntervalMul:1.2,damageMul:2.3,aggroMul:1.1,
   preferredRange:11,assetId:'queen-of-hearts-eye',
   tell:'"Off with their heads" — huge, furious, guards Alice personally.',
   counterplay:'Use the cage bars as cover; wind the key between her volleys.'},
];

export const enemyTypeById=(id:string)=>ENEMY_TYPES.find(e=>e.id===id);
export const enemyTypesForLevel=(levelId:string)=>
  ENEMY_TYPES.filter(e=>e.levelId===levelId);

/** Authored placement of one enemy in a section. `wave` is only for
 *  defend/charge sections: wave 0 spawns on section start, later waves are
 *  director-scheduled reinforcements (see director.ts trickle). */
export interface EnemyPlacement{
  typeId:string; x:number; z:number; y?:number; wave?:number;
  /** Overrides the archetype health (set-pieces / weakened finale adds). */
  health?:number;
}

/** Placement → Dummies spawn spec. Throws on unknown typeId: level data
 *  typos must fail in tests, never silently spawn a default bot. */
export function placementToSpawn(p:EnemyPlacement):DummySpawn{
  const t=enemyTypeById(p.typeId);
  if(!t)throw new Error(`unknown enemy type: ${p.typeId}`);
  return{x:p.x,z:p.z,y:p.y??0,patrol:t.patrol,
    health:p.health??t.health,operatorId:t.operatorId,scale:t.scale,
    speedMul:t.speedMul,fireIntervalMul:t.fireIntervalMul,
    damageMul:t.damageMul,aggroMul:t.aggroMul,
    preferredRange:t.preferredRange};
}
export const placementsToSpawns=(ps:readonly EnemyPlacement[])=>
  ps.map(placementToSpawn);
