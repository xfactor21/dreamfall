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
   counterplay:'Use real cover, shoot around it; never trade in the open.'},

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
   role:'rifleman',operatorId:'royal',motion:'ground',health:140,scale:0.98,patrol:3.5,
   speedMul:0.92,fireIntervalMul:0.95,damageMul:1.1,aggroMul:1,
   preferredRange:14,assetId:'card-knight-sentry',
   tell:'Suit-rank shield wall, disciplined volleys in formation.',
   counterplay:'Resonance kills break the formation; flank the shield line.'},
  // id stays 'cheshire-drone' for placement/save compat; the mesh is
  // Chris's HQ Cheshire everywhere (0.15: stock/HQ A/B split removed).
  {id:'cheshire-drone',name:'Cheshire',levelId:'ch4-wonderland',
   role:'rusher',operatorId:'host',motion:'fly',hoverHeight:0.45,health:80,scale:0.9,patrol:6,
   speedMul:1.6,fireIntervalMul:0.6,damageMul:0.6,aggroMul:1.2,
   preferredRange:5.5,assetId:'cheshire-hq',
   tell:'A grin appears before the cat does — it blinks sideways.',
   counterplay:'Lead the grin, scattergun close, or drop a mushroom cap on it.'},
  // Neon Royal Teapot: Wonderland's second enemy after the Card Knights
  // (see WONDERLAND_SPAWN_ORDER); bigger tiers toward the castle via
  // teapotPlacement(). Rifleman behaviour on the standard bot FSM.
  {id:'neon-royal-teapot',name:'Neon Royal Teapot',levelId:'ch4-wonderland',
   role:'brute',operatorId:'host',motion:'hover',hoverHeight:0.35,
   health:300,scale:1.9,patrol:2.5,
   speedMul:0.55,fireIntervalMul:1.45,damageMul:2,aggroMul:1,
   preferredRange:13,assetId:'neon-royal-teapot',
   tell:'A ROYAL teapot — house-sized, spout steaming neon. It pours volleys, not tea.',
   counterplay:'Brute drill: kite it around cover, never trade in the open, punish the slow pour.'},
  // The Hatter himself (0.12 brain/rig in bots/hatter.ts + dummies.ts):
  // placed at the Mad Tea Party table — until Dec 16 he was only ever
  // talked about in beats, never actually spawned in the campaign.
  {id:'mad-hatter',name:'The Mad Hatter',levelId:'ch4-wonderland',
   role:'brute',operatorId:'host',motion:'ground',health:360,scale:1,
   patrol:3,speedMul:0.85,fireIntervalMul:1.05,damageMul:1.6,aggroMul:1.1,
   preferredRange:9,assetId:'mad-hatter-brute',
   tell:'Skips, never walks — hat boomerang, riddle confusion, March Hare guards him.',
   counterplay:'Shoot the watch on his chest; when he dances or sips tea, punish him.'},
  // March Hare (0.24.23 Chris model): duo partner at the tea table,
  // chained teapot flail, panic-hop rusher/brute hybrid guarding the
  // Hatter (kit 2C: Teapot Slam / Chain Swing / Panic Hop / Guard Host).
  {id:'march-hare',name:'March Hare',levelId:'ch4-wonderland',
   role:'brute',operatorId:'host',motion:'ground',health:300,scale:1,
   patrol:3,speedMul:1.05,fireIntervalMul:1.15,damageMul:1.45,aggroMul:1.15,
   preferredRange:7,assetId:'march-hare',
   tell:'Panic-hops around the Hatter, swinging a chained teapot.',
   counterplay:'Punish the slam recovery; do not let him body-block your Hatter shots.'},
  // Phantom Trickster Sovereign (0.15.2, Chris's model): Wonderland
  // ELITE — blinks to a flank leaving a decoy ghost, teapot-pour
  // bursts, scepter beam, cloak slash up close (bots/trickster.ts).
  // Placement order: Knights first, teapot second, Trickster late.
  {id:'phantom-trickster',name:'Phantom Trickster',levelId:'ch4-wonderland',
   role:'ambusher',operatorId:'host',motion:'hover',hoverHeight:0.3,
   health:420,scale:0.72,patrol:3,
   speedMul:0.9,fireIntervalMul:1.45,damageMul:1.15,aggroMul:1.15,
   preferredRange:13,assetId:'phantom-trickster',
   tell:'A giant top hat with a grin — it blinks, and the hat you shot was a decoy.',
   counterplay:'Track the real grin after each blink; punish the scepter charge, never face-tank the cloak.'},
  {id:'red-queen',name:'The Red Queen',levelId:'ch4-wonderland',
   role:'brute',operatorId:'royal',motion:'hover',hoverHeight:0.3,health:650,scale:1.5,patrol:2,
   speedMul:0.6,fireIntervalMul:1.35,damageMul:1.6,aggroMul:1.1,
   preferredRange:11,assetId:'red-queen',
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
   counterplay:'Break its lane with cover and dash; shoot the thread core.'},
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

/** Cheshire (0.15): Chris's HQ GLB is THE Cheshire — every spawn, Queen
 *  summons included, no stock/HQ split and no floating label. The
 *  cheshire-drone.glb asset file is also a byte copy of the HQ model,
 *  so legacy assetId references (operator shells, BR cycle) render HQ
 *  too. cheshireVariant stays as a compat shim for Game.ts summons;
 *  its index argument is ignored now. */
export const CHESHIRE_ASSET_ID='cheshire-hq';
export const cheshireVariant=(_index=0)=>({assetId:CHESHIRE_ASSET_ID});
export const cheshirePlacement=(x:number,z:number,y=0,wave=0,_index=0):
  EnemyPlacement=>({typeId:'cheshire-drone',x,z,y,wave,
    assetId:CHESHIRE_ASSET_ID});

/** Teapot size tiers (0.15): the teapot is Wonderland's second enemy —
 *  introduced at tier 1 right after the first Card Knights, then bigger
 *  pours toward the castle. Tier scales mesh/hitbox AND health so a
 *  tier-3 reads as a mini-brute, not a balloon.
 *  Dec 24 nerf (Chris playtest: big brutes way too much health): was
 *  520/820/1250 — tier-3 was ~2x the Red Queen boss (650) and ~14s of
 *  sustained Pulse Rifle fire (~89 DPS incl. reload; ~120 burst).
 *  Now 300/420/560 ≈ 3.4/4.7/6.3s sustained TTK, in line with other
 *  chapter brutes (340–440), tier-3 still the toughest non-boss in
 *  Ch.4 but under the Queen. Damage was NOT an outlier (damageMul 2
 *  on a 1.45x-slow pour ≈ other brutes' 1.9–2.3) and is unchanged. */
export const TEAPOT_TIERS=[
  {tier:1,scale:1.9,health:300},
  {tier:2,scale:2.5,health:420},
  {tier:3,scale:3.2,health:560},
  // 0.24 Chris: occasional scaled-up brute for difficulty spikes
  // (castle courtyard only — never spammed).
  {tier:4,scale:3.9,health:640},
] as const;
export const teapotPlacement=(x:number,z:number,wave=0,tier=1,y=0):
  EnemyPlacement=>{
  const t=TEAPOT_TIERS[Math.min(TEAPOT_TIERS.length,
    Math.max(1,tier))-1]!;
  return{typeId:'neon-royal-teapot',x,z,y,wave,
    scale:t.scale,health:t.health};
};

/** Wonderland encounter order (0.15, Chris direction): Card Knights
 *  FIRST, teapot SECOND (growing tiers), Cheshire floating mixed in
 *  anytime, then the Hatter set-piece and the Queen. This is the
 *  composition contract levels.ts placements should follow per section;
 *  coordinates stay with levels.ts. */
export const WONDERLAND_SPAWN_ORDER=[
  {section:'hall-of-doors',order:['card-knight','neon-royal-teapot',
    'cheshire-drone'],teapotTier:1,
   note:'Knights flank, tier-1 teapot dead ahead on the route, one '+
    'Cheshire floating behind them — all south of the door ring.'},
  {section:'mushroom-forest',order:['cheshire-drone','card-knight',
    'neon-royal-teapot'],teapotTier:2,
   note:'Cheshire canopy ambush first here (their forest), knight on '+
    'the path, tier-2 teapot guarding the far stairs.'},
  {section:'mad-tea-party',order:['mad-hatter','card-knight',
    'neon-royal-teapot','cheshire-drone','phantom-trickster'],teapotTier:2,
   note:'Hatter set-piece; tier-2 teapot joins a later defend wave; '+
    'Cheshire trickle mixed in; Phantom Trickster elite crashes the '+
    'last wave.'},
  {section:'red-queen-castle',order:['card-knight','neon-royal-teapot',
    'cheshire-drone','phantom-trickster','red-queen'],teapotTier:3,
   note:'Courtyard knights, tier-3 teapot as courtyard mini-brute, '+
    'Cheshire floaters, Trickster elite guarding the hall approach, '+
    'Queen finale (summons knights + Cheshire).'},
] as const;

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
