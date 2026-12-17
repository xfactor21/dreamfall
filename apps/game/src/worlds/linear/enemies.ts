import type {DummySpawn} from '../../bots/dummies';

/** Linear-campaign enemy archetypes: 3 DISTINCT types per level, distinct
 *  in behaviour (speed / fire cadence / damage / aggro / preferred range /
 *  scale / health via the per-spawn tuning in bots/dummies.ts) AND in body
 *  plan (Beta 6: each assetId is its own sculpted enemy — tripod lancer,
 *  knuckle ape, quadruped beast, eyeball sniper, firefly, ent, card
 *  knight, floating Cheshire head, hovering Queen; see
 *  docs/ENEMY-DESIGN-BETA6.md). operatorId is retained only as the legacy
 *  shell id for old spawn data/tests — runtime meshes come from assetId.
 *  Counterplay is the design intent the HUD/comms teach; keep it honest
 *  to the numbers below.
 *
 *  Difficulty still scales everything: these multipliers ride on top of
 *  BOT_DIFFICULTY (rookie/standard/nightmare) in dummies.ts. */
export type EnemyRole='rusher'|'rifleman'|'sniper'|'ambusher'|'brute';
export interface EnemyType{
  id:string; name:string; levelId:string; role:EnemyRole;
  /** Legacy shell id (kept for old spawn data); mesh comes from assetId. */
  operatorId:string;
  health:number; scale:number; patrol:number;
  speedMul:number; fireIntervalMul:number; damageMul:number; aggroMul:number;
  preferredRange:number;
  /** One-line tell + counter, for comms/HUD teaching. */
  tell:string; counterplay:string;
  /** GLB asset id (assets/models/enemies/<id>.glb, shared Dreamworld set). */
  assetId?:string;
  /** Body-plan motion: flyers/hoverers bob+bank, wings/rotors animate. */
  motion:'ground'|'hover'|'fly';
  /** Visual hover height override (metres). */
  hoverHeight?:number;
}

export const ENEMY_TYPES:EnemyType[]=[
  // --- Ch.1 Clockwork Tower (Gearheart Run) -------------------------------
  {id:'gear-rusher',assetId:'tick-drone',name:'Gear Rusher',levelId:'ch1-gearheart-run',
   role:'rusher',operatorId:'rookie',motion:'fly',hoverHeight:0.42,health:70,scale:0.94,patrol:5,
   speedMul:1.55,fireIntervalMul:0.62,damageMul:0.55,aggroMul:1.15,
   preferredRange:5,
   tell:'Sparks fly off its heels — it wants to be inside your guard.',
   counterplay:'Backpedal + slide; it folds fast, never let two corner you.'},
  {id:'brass-lancer',assetId:'cog-sentry',name:'Brass Lancer',levelId:'ch1-gearheart-run',
   role:'rifleman',operatorId:'clock',motion:'ground',health:120,scale:1,patrol:4,
   speedMul:1,fireIntervalMul:1,damageMul:1,aggroMul:1,
   preferredRange:15,
   tell:'Telegraphed lance-glow, disciplined strafes between cover.',
   counterplay:'Break line of sight on the telegraph; punish the strafe.'},
  {id:'tower-warden',assetId:'pendulum-brute',name:'Tower Warden',levelId:'ch1-gearheart-run',
   role:'brute',operatorId:'mono',motion:'ground',health:340,scale:1.32,patrol:2.5,
   speedMul:0.62,fireIntervalMul:1.35,damageMul:1.9,aggroMul:0.9,
   preferredRange:11,
   tell:'Slow, huge, hits like a falling gear. Never retreats far.',
   counterplay:'Kite around the tower base; Resonance headshots melt it.'},

  // --- Ch.2 Neon Void (Codefall Run) --------------------------------------
  {id:'glyph-stalker',assetId:'echo-wraith',name:'Glyph Stalker',levelId:'ch2-codefall-run',
   role:'rusher',operatorId:'void',motion:'hover',hoverHeight:0.22,health:85,scale:0.96,patrol:6,
   speedMul:1.45,fireIntervalMul:0.7,damageMul:0.7,aggroMul:1.25,
   preferredRange:7,
   tell:'Code-glyphs smear sideways — it strafes wider than anything.',
   counterplay:'Lead your shots or dash through it; do not chase the strafe.'},
  {id:'code-sniper',assetId:'void-eye',name:'Code Sniper',levelId:'ch2-codefall-run',
   role:'sniper',operatorId:'singer',motion:'fly',hoverHeight:0.55,health:95,scale:1,patrol:2,
   speedMul:0.8,fireIntervalMul:1.9,damageMul:2.4,aggroMul:1.6,
   preferredRange:27,
   tell:'Long pink telegraph from the monoliths. One shot, big chunk.',
   counterplay:'Sprint between monoliths on its reload; close the distance.'},
  {id:'null-brute',assetId:'code-stalker',name:'Null Brute',levelId:'ch2-codefall-run',
   role:'brute',operatorId:'nightmare',motion:'ground',health:380,scale:1.08,patrol:2.5,
   speedMul:0.58,fireIntervalMul:1.25,damageMul:2.1,aggroMul:0.95,
   preferredRange:10,
   tell:'A walking deletion. The code rivers dim around it.',
   counterplay:'Dreamweave a wall, shoot around it; never trade in the open.'},

  // --- Ch.3 Burrow Floor (Rootway) ----------------------------------------
  {id:'spore-runner',assetId:'firefly-wisp',name:'Spore Runner',levelId:'ch3-rootway',
   role:'rusher',operatorId:'burrow',motion:'fly',hoverHeight:0.4,health:75,scale:0.92,patrol:6,
   speedMul:1.65,fireIntervalMul:0.58,damageMul:0.5,aggroMul:1.1,
   preferredRange:4.5,
   tell:'Puffs of spores mark its zigzag through the ferns.',
   counterplay:'Scattergun country. One close blast ends the zigzag.'},
  {id:'root-ambusher',assetId:'spore-husk',name:'Root Ambusher',levelId:'ch3-rootway',
   role:'ambusher',operatorId:'host',motion:'ground',health:130,scale:1.02,patrol:3,
   speedMul:0.95,fireIntervalMul:0.9,damageMul:1.25,aggroMul:0.8,
   preferredRange:12,
   tell:'Holds still under the root arches until you cross its line.',
   counterplay:'Check the arches before you commit; grenade/dash the pocket.'},
  {id:'mother-guardian',assetId:'thorn-brute',name:'Mother Guardian',levelId:'ch3-rootway',
   role:'brute',operatorId:'royal',motion:'ground',health:420,scale:1.12,patrol:2,
   speedMul:0.55,fireIntervalMul:1.3,damageMul:2.2,aggroMul:1,
   preferredRange:10,
   tell:'The Mother Mushroom\'s bodyguard. The whole grove watches it.',
   counterplay:'Use the mushroom stem as a pillar; kill its runners first.'},
  // --- Ch.4 Wonderland (Down the Rabbit Hole) -----------------------------
  {id:'card-knight',name:'Card Knight',levelId:'ch4-wonderland',
   role:'rifleman',operatorId:'royal',motion:'ground',health:140,scale:0.94,patrol:3.5,
   speedMul:0.92,fireIntervalMul:0.95,damageMul:1.1,aggroMul:1,
   preferredRange:14,assetId:'card-knight-sentry',
   tell:'Suit-rank shield wall, disciplined volleys in formation.',
   counterplay:'Resonance kills break the formation; flank the shield line.'},
  {id:'cheshire-drone',name:'Cheshire Drone',levelId:'ch4-wonderland',
   role:'rusher',operatorId:'host',motion:'fly',hoverHeight:0.45,health:80,scale:0.9,patrol:6,
   speedMul:1.6,fireIntervalMul:0.6,damageMul:0.6,aggroMul:1.2,
   preferredRange:5.5,assetId:'cheshire-drone',
   tell:'A grin appears before the drone does — it blinks sideways.',
   counterplay:'Lead the grin, scattergun close, or drop a mushroom cap on it.'},
  // Comparison spawn (Dec 16): one Neon Royal Teapot beside the first
  // Card Knights so the authored model reads against them in situ.
  // Simple rifleman behaviour reusing the standard bot FSM.
  {id:'neon-royal-teapot',name:'Neon Royal Teapot',levelId:'ch4-wonderland',
   role:'rifleman',operatorId:'host',motion:'hover',hoverHeight:0.25,
   health:160,scale:1,patrol:3,
   speedMul:0.8,fireIntervalMul:1.1,damageMul:1.15,aggroMul:1,
   preferredRange:12,assetId:'neon-royal-teapot',
   tell:'A royal teapot, spout steaming neon — it pours volleys, not tea.',
   counterplay:'Same drill as a Card Knight: break line of sight, flank the spout.'},
  // The Hatter himself (0.12 brain/rig in bots/hatter.ts + dummies.ts):
  // placed at the Mad Tea Party table — until Dec 16 he was only ever
  // talked about in beats, never actually spawned in the campaign.
  {id:'mad-hatter',name:'The Mad Hatter',levelId:'ch4-wonderland',
   role:'brute',operatorId:'host',motion:'ground',health:360,scale:1.05,
   patrol:3,speedMul:0.85,fireIntervalMul:1.05,damageMul:1.6,aggroMul:1.1,
   preferredRange:9,assetId:'mad-hatter-brute',
   tell:'Skips, never walks — hat boomerang, riddle confusion, March Hare at half health.',
   counterplay:'Shoot the watch on his chest; when he dances or sips tea, punish him.'},
  {id:'red-queen',name:'The Red Queen',levelId:'ch4-wonderland',
   role:'brute',operatorId:'royal',motion:'hover',hoverHeight:0.3,health:520,scale:1.5,patrol:2,
   speedMul:0.6,fireIntervalMul:1.2,damageMul:2.3,aggroMul:1.1,
   preferredRange:11,assetId:'queen-of-hearts-eye',
   tell:'"Off with their heads" — huge, furious, guards Alice personally.',
   counterplay:'Use the cage bars as cover; wind the key between her volleys.'},
  // --- Ch.5 Dreamweaver Atelier (The Loom of Echoes) ----------------------
  {id:'thread-wraith',assetId:'thread-wraith',name:'Thread Wraith',
   levelId:'ch5-loom-of-echoes',role:'rusher',operatorId:'void',
   motion:'fly',hoverHeight:0.5,health:80,scale:0.95,patrol:6,
   speedMul:1.5,fireIntervalMul:0.65,damageMul:0.6,aggroMul:1.2,
   preferredRange:6,
   tell:'A ribbon body strafing in sine waves — it cuts woven structures.',
   counterplay:'Kill it before it unravels your bridge; lead the sine.'},
  {id:'echo-archer',assetId:'echo-archer',name:'Echo Archer',
   levelId:'ch5-loom-of-echoes',role:'sniper',operatorId:'singer',
   motion:'ground',health:110,scale:1,patrol:2.5,
   speedMul:0.75,fireIntervalMul:1.8,damageMul:2.2,aggroMul:1.5,
   preferredRange:24,
   tell:'A frozen statue that wakes, draws, and looses — long telegraph.',
   counterplay:'Break line of sight on the draw; it re-freezes between shots.'},
  {id:'spool-golem',assetId:'spool-golem',name:'Spool Golem',
   levelId:'ch5-loom-of-echoes',role:'brute',operatorId:'mono',
   motion:'ground',health:400,scale:1.18,patrol:2.5,
   speedMul:0.6,fireIntervalMul:1.3,damageMul:2.1,aggroMul:0.95,
   preferredRange:10,
   tell:'A rolling spool the size of a cart, wound with glowing thread.',
   counterplay:'Dreamweave a wall in its lane; shoot the thread core.'},
  // --- Ch.6 Nightmare Monolith (The Black Door) ---------------------------
  {id:'shard-bat',assetId:'shard-bat',name:'Shard Bat',
   levelId:'ch6-black-door',role:'rusher',operatorId:'nightmare',
   motion:'fly',hoverHeight:0.55,health:65,scale:0.9,patrol:6.5,
   speedMul:1.7,fireIntervalMul:0.55,damageMul:0.5,aggroMul:1.25,
   preferredRange:4.5,
   tell:'Obsidian wings, ember eyes — fast, fragile, dives on the climb.',
   counterplay:'Scattergun or one Resonance shot; never stop climbing for it.'},
  {id:'monolith-acolyte',assetId:'monolith-acolyte',name:'Monolith Acolyte',
   levelId:'ch6-black-door',role:'rifleman',operatorId:'mono',
   motion:'ground',health:135,scale:1.02,patrol:3.5,
   speedMul:0.95,fireIntervalMul:0.95,damageMul:1.2,aggroMul:1.05,
   preferredRange:15,
   tell:'Obsidian robe, seam-red telegraph — the Door\'s rifleman.',
   counterplay:'Use the broken ring as cover; punish the telegraph.'},
  {id:'husk-brute',assetId:'husk-brute',name:'Husk Brute',
   levelId:'ch6-black-door',role:'brute',operatorId:'nightmare',
   motion:'ground',health:440,scale:1.22,patrol:2,
   speedMul:0.55,fireIntervalMul:1.3,damageMul:2.3,aggroMul:1,
   preferredRange:10,
   tell:'Cracked shell, ember core glowing through the seams.',
   counterplay:'Kite it around the ring; the core is the weak point.'},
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
  /** Phased boss (Red Queen / Monolith Warden): nova + phase summons. */
  boss?:boolean;
  /** Visual/hitbox scale override (boss variants of a roster type). */
  scale?:number;
  /** Mesh override (the Warden wears its own body plan). */
  assetId?:string;
  /** Floating comparison label (model A/B spawns); rendered by Dummies. */
  label?:string;
}

/** Cheshire A/B split (Dec 16): half the Wonderland Cheshire spawns wear
 *  the existing cheshire-drone model, half the new cheshire-hq model —
 *  same type/stats/area, only the mesh + label differ so the two models
 *  can be compared side by side in play. Index = spawn order within the
 *  chapter (placements below alternate; Queen summons continue it). */
export const CHESHIRE_VARIANTS=[
  {assetId:'cheshire-drone',label:'CHESHIRE · STOCK'},
  {assetId:'cheshire-hq',label:'CHESHIRE · HQ'},
] as const;
export const cheshireVariant=(index:number)=>
  CHESHIRE_VARIANTS[((index%2)+2)%2]!;
export const cheshirePlacement=(x:number,z:number,y=0,wave=0,index=0):
  EnemyPlacement=>({typeId:'cheshire-drone',x,z,y,wave,
    ...cheshireVariant(index)});

/** Placement → Dummies spawn spec. Throws on unknown typeId: level data
 *  typos must fail in tests, never silently spawn a default bot. */
export function placementToSpawn(p:EnemyPlacement):DummySpawn{
  const t=enemyTypeById(p.typeId);
  if(!t)throw new Error(`unknown enemy type: ${p.typeId}`);
  return{x:p.x,z:p.z,y:p.y??0,patrol:t.patrol,
    health:p.health??t.health,operatorId:t.operatorId,
    enemyId:p.assetId??t.assetId,boss:p.boss,label:p.label,
    motion:t.motion,hoverHeight:t.hoverHeight,scale:p.scale??t.scale,
    speedMul:t.speedMul,fireIntervalMul:t.fireIntervalMul,
    damageMul:t.damageMul,aggroMul:t.aggroMul,
    preferredRange:t.preferredRange};
}
export const placementsToSpawns=(ps:readonly EnemyPlacement[])=>
  ps.map(placementToSpawn);
