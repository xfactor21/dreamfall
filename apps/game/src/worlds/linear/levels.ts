import type {CampaignLevel} from '@dreamfall/content';
import {enemyTypeById,enemyTypesForLevel,placementToSpawn,
  cheshirePlacement,teapotPlacement,type EnemyPlacement} from './enemies';
import {gateZBetween} from './topology';
import {SCHEMATIC_BY_CHAPTER,type LevelSchematic} from './schematic';
import {geometryForChapter} from './geometry';
export {GEOMETRY_BY_CHAPTER,geometryForChapter,geometryMetrics}
  from './geometry';
export type {ChapterGeometry} from './geometry';
export type {LevelSchematic,SchematicSection,SchematicUnlockable} from './schematic';

/** Campaign levels: TRUE A→B routes on shaped footprints
 *  (0.24.16 geometry rebuild, geometry.ts — S-curve district,
 *  lake basin, Elder loop, maze/flank, crossing X bridges, ring;
 *  NOT 42 m straight corridors). Sections march south→north with
 *  divider gates at the route's gate crossing; flank routes loop
 *  and rejoin inside their section. Finale landmark is the small
 *  original the unlocked BR arena redesigns bigger.
 *
 *  Ongoing story — the Alice thread: Ch.1 steal the Gearheart Key, Ch.2
 *  Alice's voice hides in the Codefall signal, Ch.3 the Mother Mushroom's
 *  spores reveal the Rabbit Hole, Ch.4 Wonderland: rescue Alice from the
 *  Red Queen. leXy = comms, EGO = tactics, beats on every section.
 *
 *  Completion rules live in director.ts (pure, tested). Map geometry is
 *  derived from this data (route/gates/platforms), so data and map agree.
 *
 *  Enemy redistribution (Chris Dec 26): placements no longer cluster
 *  on the route spine while the 0.24.16 flank/bridge/loop wings sit
 *  empty. A meaningful subset per section (rushers/snipers/flyers
 *  first) now holds the flank lanes, bridge decks (y = deck height)
 *  and loop wings inside the same section z-band, south of its
 *  divider gate. Counts per section/wave/type, bosses, monument
 *  phase areas and Ch.4 set-pieces are unchanged — difficulty is
 *  identical, only the ground it is fought over is wider.
 *  redistribution.test.ts pins the counts + spread metrics. */
export type SectionKind='clear'|'resonant'|'reach'|'defend'|'charge'|'collect'|'monument'
  /** 0.17: shootable-target missions (gameplay/missions.ts owns the
   *  target list/order; director counts objectiveHits). destroy = any
   *  order, sequence = taught order only (Game rejects wrong hits). */
  |'destroy'|'sequence'
  /** 0.24.15: riddle = sequence door nodes (wrong door = ambush,
   *  never soft-lock; hits complete it, waves are pressure not gate).
   *  untie = hold the seam ring for durationSec under boss pressure,
   *  THEN clear the boss (two-stage finale). */
  |'riddle'|'untie';
/** One ordered sub-objective inside a monument section (0.9 §3.3):
 *  traverse / clear / charge / resonant / collect reusing the existing
 *  kinds as phases, each with its own waypoint + checkpoint (threshold,
 *  summit, exit), so HUD/checkpoints/story beats work unchanged.
 *  Placements use wave = phase index. */
export interface MonumentPhase{
  id:string; title:string;
  kind:'clear'|'resonant'|'reach'|'defend'|'charge'|'collect'|'destroy';
  label:string; hint:string;
  waypoint:Vec&{radius:number};
  checkpoint:Vec;
  need?:number; durationSec?:number;
  /** Finale gate: charge alone never wins — boss must also be dead. */
  bossGate?:boolean;
}
export interface Vec{x:number;z:number;y:number}
export interface StoryBeat{speaker:'leXy'|'EGO';line:string}
export interface LinearSection{
  id:string; title:string; kind:SectionKind;
  label:string; hint:string;
  waypoint:Vec&{radius:number};
  need?:number;
  durationSec?:number;
  parTimeSec:number;
  checkpoint:Vec;
  trigger?:{x:number;z:number;radius:number};
  placements:EnemyPlacement[];
  trickleIntervalSec?:number;
  pickups?:Vec[];
  beats:{enter:StoryBeat[];complete?:StoryBeat[]};
  gate:string;
  /** Custom divider-gate z (Chris editor placement, Ch.4 Dec 24):
   *  overrides gateZBetween's midpoint when barriers are authored. */
  gateZ?:number;
  /** Monument sections only: ordered composite-gate phases. */
  phases?:MonumentPhase[];
  monumentName?:string;
}
export interface LinearLevel{
  id:string; chapter:number; title:string; sub:string; worldId:string;
  /** Map theme (wonderland rides the burrow world shell for unlocks). */
  theme:'clock'|'void'|'burrow'|'wonderland'|'weave'|'monolith';
  parTimeSec:number;
  start:{label:string;x:number;z:number;y:number;yaw:number;spawn:Vec};
  finish:{label:string;x:number;z:number;y:number;radius:number};
  route:Vec[]; sections:LinearSection[];
  /** Shaped footprint bounds from geometry.ts (0.24.16): 66-72 m
   *  wide chapters, Ch.1 authored district, Ch.4 canon west wing
   *  (minX -32, Chris blockout Dec 24) + east maze wing. */
  bounds?:{minX:number;maxX:number;minZ:number;maxZ:number};
  failState:string;
  /** 0.24.14 schematic overlay (SEC-1..4/tasks/boss/unlockable). */
  schematic:LevelSchematic;
  rewards:{coins:number;unlockArena?:string;unlockChapter?:number};
  distinctFromArena:string;
}
const beat=(speaker:StoryBeat['speaker'],line:string):StoryBeat=>({speaker,line});
const p=(typeId:string,x:number,z:number,y=0,wave=0):EnemyPlacement=>
  ({typeId,x,z,y,wave});
const FAIL='Death respawns at the section checkpoint; the section resets, cleared sections stay cleared.';

// ===========================================================================
// Ch.1 — Gearheart Run (Clock): South Gate → Gear Yard → stair bridge →
// river aqueduct → plaza → Warden stairs → hold the Clocktower door.
// Story: the Gearheart Key winds every locked door in the Dream — steal it.
// ===========================================================================
export const CH1_GEARHEART_RUN:LinearLevel={
  id:'ch1-gearheart-run',chapter:1,title:'Gearheart Run',theme:'clock',
  sub:'Clockwork Tower · linear A → B · steal the Gearheart Key',
  worldId:'clock',parTimeSec:480,schematic:SCHEMATIC_BY_CHAPTER[1]!,
  // Chris editor placement Dec 25 (ch1-gearheart-placement.json,
  // editorVersion 6, exact copy beside this file): four huge authored
  // districts (south / east / west / centre-east), 11 barriers, 23
  // checkpoint shrines and a drawn north-rim route from (53.4,-102)
  // to the Queen-shadow exit (-3.4,-70). Interpreted as a clockwork
  // city around the tower: south yard, optional west/east lower
  // wings, tower + Warden core, then the east Gearworks and the
  // exact north-rim approach to the Clocktower Door. Editor bounds
  // (-17..17,-61..61) are stale vs its own items; bounds below are
  // the built-on playable extent incl. the NW bounce-mushroom secret.
  bounds:{minX:-92,maxX:68,minZ:-106,maxZ:68},
  start:{label:'South Gate — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Clocktower Door — Point B',x:-3,z:-70,y:0.8,radius:4.5},
  route:geometryForChapter(1).route,
  failState:FAIL,
  rewards:{coins:600,unlockArena:'clock',unlockChapter:2},
  distinctFromArena:'Arena Clock is a ring fight around/inside the tower; Gearheart Run climbs THROUGH the Gearheart Clocktower mid-level — gear hall, gear lift, pendulum bridge, bell chamber — then warden stairs + door defense.',
  sections:[
    {id:'gear-yard',title:'The Gear Yard',kind:'clear',parTimeSec:75,
     trickleIntervalSec:18,
     label:'Survive three tolls of the Gear Yard',hint:'Wave elimination: the portcullis winds a third per wave — three waves, flankers through the east side door. Hide behind the gear crates; shoot a gear pillar stem and it falls on them.',
     waypoint:{x:-6,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'Yard portcullis winds open once all three waves are down.',
     // Redistribution: wave rushers hold the east gear-bridge deck
     // (y3.2 vertex), the west yard curve and both yard wings;
     // lancers + one rusher keep the spine each toll.
     placements:[p('gear-rusher',-13,38),p('gear-rusher',24,37,3.2),p('brass-lancer',-6,34.5),
       p('gear-rusher',-21,40,0,1),p('gear-rusher',20,44,0,1),p('brass-lancer',-6,39.5,0,1),
       p('gear-rusher',-19,48,0,2),p('gear-rusher',-12,37,0,2),p('brass-lancer',2,36,0,2)],
     beats:{enter:[beat('leXy','South gate, dreamer. Point A. Somewhere north is a key that winds every locked door in the Dream.'),
                   beat('EGO','Gearheart Key. The Red Queen has been locking dreamers in. We start by stealing her spare.')],
            complete:[beat('leXy','Yard clear. South door of the tower ahead — in we go, dreamer.')]}},
    {id:'gearheart-clocktower',title:'The Gearheart Clocktower',
     kind:'monument',parTimeSec:175,monumentName:'Gearheart Clocktower',
     label:'Wind the tower — climb the Gearheart Clocktower',
     hint:'Clear the gear hall (gear teeth sweep the side lanes on the beat), ride the gear lift + pendulum bridge, then strike the bell ON THE BEAT three times. Falling drops you to the hall floor — re-climb, no death.',
     waypoint:{x:0,z:-21,y:8.4,radius:6},checkpoint:{x:0,z:30,y:0},
     gate:'Each on-beat bell strike winds the north gate open one third.',
     phases:[
       {id:'gear-hall',title:'The Gear Hall',kind:'clear',
        label:'Clear the gear hall',
        hint:'Great gears turn as moving cover; the glowing side lanes sweep with gear teeth every bar — cross between sweeps. Lancers hold the hall.',
        waypoint:{x:0,z:14,y:0,radius:8},checkpoint:{x:0,z:30,y:0}},
       {id:'gear-lift-climb',title:'The Gear Lift',kind:'reach',
        label:'Ride the gear lift — cross the pendulum bridge',
        hint:'Board the gear platform at the shaft, step off at the balcony deck, ride the pendulum bridge north, then take the second lift to the bell chamber. Balcony Lancers will shoot the ride.',
        waypoint:{x:0,z:-17,y:4.2,radius:5},checkpoint:{x:0,z:8,y:0}},
       {id:'bell-chamber',title:'The Bell Chamber',kind:'resonant',need:3,
        label:'Strike the bell on the beat — 3 times',
        hint:'Shoot the great bell when the ring turns gold. Off-beat strikes clang and wind nothing. Rushers swarm the rafters between strikes — and every strike rattles the Tower Warden waiting on the stairs beyond.',
        waypoint:{x:0,z:-21,y:8.4,radius:6},checkpoint:{x:0,z:-17,y:4.2}},
     ],
     // Tower interior is narrow by design (side lanes are the
     // gear-tooth hazards): spread stays inside each phase area —
     // north-deck west end + bell-deck west edge.
     placements:[
       p('brass-lancer',-7,16),p('gear-rusher',7,14),p('brass-lancer',0,9),
       p('brass-lancer',-8,-2,4.2,1),p('brass-lancer',8,-16,4.2,1),
       p('gear-rusher',-6,-19,4.2,1),
       p('gear-rusher',-9.5,-18,8.4,2),p('gear-rusher',2,-24,8.4,2),
       {typeId:'brass-lancer',x:0,z:-25,y:8.4,wave:2,health:190},
     ],
     beats:{enter:[beat('leXy','There it is, dreamer. The Gearheart Clocktower — and we are going up through its ribs.'),
                   beat('EGO','Gear hall, gear lift, pendulum bridge, bell. Wind the tower and the north gate opens. Mind the sweeping lanes.')],
            complete:[beat('leXy','Three strikes, gate wound open, hands moving. The tower likes you. Warden stairs north — drop down and keep going.')]}},
    {id:'warden-stairs',title:'Warden Stairs',kind:'clear',parTimeSec:75,
     trickleIntervalSec:22,
     label:'Break the Tower Warden',hint:'Boss duel: kite it around the pillar — or shoot the pillar stem out and drop the whole gear on it. Rusher adds trickle in; the west wall-ledge overlooks the deck.',
     waypoint:{x:6,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-31,y:0},gateZ:-46,
     gate:'The tower door unseals when its Warden and adds fall.',
     // Warden keeps the deck; adds trickle from the NW approach
     // and east of the curve wall (west of it is a sealed pocket,
     // the west lane itself is authored-district solids).
     placements:[{typeId:'tower-warden',x:6,z:-44,y:3.4,health:300},
       p('gear-rusher',-13,-31),p('gear-rusher',12,-34),
       p('gear-rusher',19,-40,0,1),p('gear-rusher',16,-36,0,1)],
     beats:{enter:[beat('leXy','That is the Warden. Big, slow, furious, and wearing our key like a trophy.')],
            complete:[beat('EGO','Warden down. Key secured — and the tower is calling every gear it has left.')]}},
    {id:'crooked-gearworks',title:'The Crooked Gearworks',kind:'clear',
     parTimeSec:80,trickleIntervalSec:18,
     label:'Fight the east Gearworks — take the north rim',
     hint:'East gate open: clear three waves among the checkpoint shrines, then follow the gold route north-east and west along the rim. The Queen\'s shadow watches the door — a warning, not her yet.',
     waypoint:{x:34,z:-56,y:0,radius:8},checkpoint:{x:24,z:-36,y:0},gateZ:-58,
     gate:'The north-rim gate winds open when the Gearworks waves fall.',
     // Already the widest district; wave 0 now triangles the
     // Gearworks (NW shrine, NE rim, SW S-wall corner).
     placements:[p('gear-rusher',34.2,-40),p('brass-lancer',54,-36),
       p('gear-rusher',26,-54),
       p('gear-rusher',57,-44,0,1),p('brass-lancer',48.7,-51.6,0,1),
       p('gear-rusher',34.2,-56,0,1),
       {typeId:'tower-warden',x:42,z:-56,y:0,wave:2,health:260},
       p('gear-rusher',30,-56.5,0,2),p('brass-lancer',52,-56.5,0,2)],
     beats:{enter:[beat('EGO','East Gearworks. Her spare key wound this whole district — and something royal is casting a long shadow over the north door.'),
                   beat('leXy','Not her, dreamer. Not yet. Just her warning, painted on the rim. Clear the works, follow the gold line.')],
            complete:[beat('leXy','Gearworks silent. North rim, dreamer — walk her shadow to the door.')]}},
    {id:'clocktower-defense',title:'Clocktower Defense',kind:'defend',
     durationSec:45,parTimeSec:75,trickleIntervalSec:16,
     label:'Hold the Clocktower door',hint:'Stay in the door ring — the timer only runs while you hold it. Card cover and the grenade cache are exact authored placements; the Queen effigy is a foreshadow, not a boss.',
     waypoint:{x:-3,z:-72,y:0.8,radius:7},checkpoint:{x:2.7,z:-72.2,y:0},
     gate:'The door winds open over 45 seconds of held ground. Point B is through it.',
     placements:[p('brass-lancer',51,-81),p('gear-rusher',29.8,-85.2),
       p('brass-lancer',-10,-63),p('gear-rusher',10,-63),
       p('gear-rusher',-14,-68,0,1),p('gear-rusher',19,-64,0,1),p('brass-lancer',-19,-62,0,1),
       p('gear-rusher',12,-60,0,1),
       {typeId:'tower-warden',x:0,z:-60,y:0,wave:2,health:240},p('gear-rusher',20,-61,0,2),
       p('brass-lancer',-15,-61,0,2)],
     beats:{enter:[beat('EGO','Forty-five seconds. Hold the ring, watch both flanks. Her shadow does not get a vote.'),
                   beat('leXy','I will keep time. You keep standing. Deal?')],
            complete:[beat('leXy','Door open, key ours. Point B. One lock down, dreamer — Alice is still behind hers.')]}},
  ],
};

// ===========================================================================
// Ch.2 — Codefall Run (Void): causeway → monolith crossfire → data-shard
// river → Null Brute gate → overload the Spire. Story: Alice's voice is
// buried in the Codefall signal; the overload will let her speak.
// ===========================================================================
export const CH2_CODEFALL_RUN:LinearLevel={
  id:'ch2-codefall-run',chapter:2,title:'Codefall Run',theme:'void',
  sub:'Neon Void · linear A → B · find Alice in the signal',
  worldId:'void',parTimeSec:480,schematic:SCHEMATIC_BY_CHAPTER[2]!,
  bounds:geometryForChapter(2).bounds,
  start:{label:'South Edge — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Codefall Spire — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:geometryForChapter(2).route,
  failState:FAIL,
  rewards:{coins:800,unlockArena:'void',unlockChapter:3},
  distinctFromArena:'Arena Void rings the code lake under the waterfall side wall; Codefall Run crosses the lake covert and climbs the Matrix waterfall itself — de-rezzing platforms, summit pylon, then brute gate + spire overload.',
  sections:[
    {id:'glyph-causeway',title:'Glyph Causeway',kind:'sequence',need:3,
     parTimeSec:70,trickleIntervalSec:25,
     label:'Read the glyphs low to high',hint:'Sequence puzzle: shoot the three glyph pylons in rising order — low (west), mid, high (east). The next pylon pulses big; wrong order does not count. Stalkers strafe wide — lead your shots.',
     waypoint:{x:7,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'Causeway firewall drops when the glyph sequence is read.',
     // Stalkers strafe in from both causeway wings; sniper +
     // east stalker keep pressure on the glyph lane.
     placements:[p('glyph-stalker',-20,40),p('glyph-stalker',13,37),p('code-sniper',7,33.5),
       p('glyph-stalker',21,38,0,1)],
     beats:{enter:[beat('EGO','The Void runs at 120 BPM. So do I. So, apparently, do you.'),
                   beat('leXy','And somewhere in this static is a girl humming off-key. That is Alice, dreamer. Follow her.')],
            complete:[beat('leXy','Causeway clear. The basin ahead is glowing — that is the lake, dreamer.')]}},
    {id:'codefall-lake-waterfall',title:'The Codefall Lake & Matrix Waterfall',
     kind:'monument',parTimeSec:220,monumentName:'Codefall Lake & Matrix Waterfall',
     label:'Cross the code lake — climb the Matrix waterfall',
     hint:'Wade the lake covert (slide/Ctrl to submerge fully — hidden, but code-integrity drains) and gather signal shards, or take the exposed causeways. Then climb the floating platforms inside the falls: de-rez shards flicker before they vanish on the beat. The lake catches every fall.',
     waypoint:{x:0,z:-14,y:11,radius:6},checkpoint:{x:0,z:28,y:0},
     gate:'The summit pylon parts the falls and opens the Null Gate path.',
     pickups:[{x:-9,z:18,y:0.6},{x:8,z:14,y:0.6},{x:-5,z:8,y:0.6},
       {x:10,z:4,y:0.6},{x:-11,z:0,y:0.6},{x:4,z:-2,y:0.6},{x:0,z:20,y:0.6}],
     phases:[
       {id:'code-lake',title:'The Codefall Lake',kind:'collect',need:5,
        label:'Gather 5 signal shards from the lake',
        hint:'Seven shards glow in the code lake; you need five. Submerged = covert but draining; surfacing splashes glyphs that ping your position. Causeways are dry, fast, and under sniper fire.',
        waypoint:{x:0,z:8,y:-0.9,radius:10},checkpoint:{x:0,z:28,y:0}},
       {id:'waterfall-climb',title:'The Matrix Waterfall',kind:'reach',
        label:'Climb the waterfall platforms to the summit',
        hint:'Floating data-shards stair up the falls. Pink de-rez shards flicker, then vanish for a beat-cycle — cross on the rhythm. Snipers reposition on the ledges; the lake catches falls.',
        waypoint:{x:0,z:-14,y:11,radius:5},checkpoint:{x:0,z:0,y:0}},
       {id:'summit-pylon',title:'The Summit Pylon',kind:'charge',durationSec:15,
        label:'Hold the summit pylon — part the falls',
        hint:'Stand in the pylon ring for 15 seconds. Stalkers climb to push you out; stepping out pauses the charge, never resets it.',
        waypoint:{x:0,z:-14,y:11,radius:5.5},checkpoint:{x:0,z:-12.5,y:11}},
     ],
     // Lake phase: west-shore stalker + sniper on the east lake
     // bridge deck (y2.6 vertex) covering the shard water;
     // climb/summit waves keep their platform areas.
     placements:[
       p('glyph-stalker',-22,8),p('glyph-stalker',8,6),p('code-sniper',28,10,2.6),
       p('code-sniper',-8,-5,1.2,1),p('code-sniper',4.8,-6.5,3.8,1),
       p('glyph-stalker',2,-7,6.2,1),
       p('glyph-stalker',-5,-16,11,2),p('glyph-stalker',5,-16,11,2),
       p('code-sniper',0,-11,11,2),
     ],
     beats:{enter:[beat('leXy','Hear that? A lake made of falling code, and a waterfall you climb like a ladder. Alice is humming in the static below.'),
                   beat('EGO','Cross covert, gather her shards, climb the falls on the beat, hold the pylon. The lake catches you — integrity drain is the price.')] ,
            complete:[beat('leXy','—can anyone hear me? The Queen keeps the key to— …dreamer, that was her, clear as glass. The falls are parting. North. Now.')]}},
    {id:'null-gate',title:'The Null Gate',kind:'clear',parTimeSec:90,
     trickleIntervalSec:20,
     label:'Bring down the Null Brute',hint:'Boss duel with stalker reinforcements. Never trade with the Brute in the open. Use cover and dash, or drop a crystal pillar on it.',
     waypoint:{x:-6,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-26,y:0},
     gate:'The Null Gate opens over the Brute\'s body, once its adds are down.',
     // Brute keeps the deck; stalkers reinforce from the west
     // wing and the east ledge side instead of the stair foot.
     placements:[p('null-brute',-6,-44,3.4),p('glyph-stalker',-22,-32),p('glyph-stalker',0,-34),
       p('glyph-stalker',-13,-30,0,1),p('glyph-stalker',22,-38,0,1)],
     beats:{enter:[beat('leXy','That one deletes things. Walls, plans, confidence. Keep moving.')],
            complete:[beat('EGO','Null Brute down. Spire is yours to overload.')]}},
    {id:'spire-overload',title:'Spire Overload',kind:'charge',
     durationSec:25,parTimeSec:100,trickleIntervalSec:11,
     label:'Overload the Codefall Spire',hint:'Stand in the ring to charge. Stepping out pauses it — stalkers will try to push you out.',
     waypoint:{x:0,z:-64,y:0.8,radius:5.5},checkpoint:{x:0,z:-52,y:0},
     gate:'The spire door (Point B) opens at full overload.',
     // Ring-wide pressure: NW approach, west ring and an east-ring
     // sniper, with spine stalkers still pushing the ring itself.
     placements:[p('glyph-stalker',-17,-56),p('glyph-stalker',10,-63),
       p('glyph-stalker',-8,-68,0,1),p('glyph-stalker',8,-68,0,1),
       p('glyph-stalker',-15,-52,0,1),
       p('code-sniper',18,-58,0,2),p('glyph-stalker',6,-69,0,2)],
     beats:{enter:[beat('EGO','Twenty-five seconds in the ring. I will watch the approaches.'),
                   beat('leXy','Stand your ground and hum with it. She is almost through.')],
            complete:[beat('leXy','Alice, clear as a bell: "Rabbit hole. Mushroom forest. Hurry." Point B, dreamer.')]}},
  ],
};

// ===========================================================================
// Ch.3 — Rootway (Burrow): fern hollow → ambush stairs → shard grove →
// resonance roots → Mother Guardian. Story: follow Alice's trail; the
// Mother's spores show where the Rabbit Hole opens.
// ===========================================================================
export const CH3_ROOTWAY:LinearLevel={
  id:'ch3-rootway',chapter:3,title:'Rootway',theme:'burrow',
  sub:'Burrow Floor · linear A → B · follow Alice\'s trail',
  worldId:'burrow',parTimeSec:480,schematic:SCHEMATIC_BY_CHAPTER[3]!,
  bounds:geometryForChapter(3).bounds,
  start:{label:'South Trail — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Mother Mushroom — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:geometryForChapter(3).route,
  failState:FAIL,
  rewards:{coins:900,unlockArena:'burrow',unlockChapter:4},
  distinctFromArena:'Arena Burrow rings the climbable Mother + canopy ring; Rootway goes THROUGH the Hollow Elder mid-level — spiral trunk climb, spore geysers, canopy branch bridges, heart-spore defense — then resonance roots + Guardian.',
  sections:[
    {id:'fern-hollow',title:'Fern Hollow',kind:'collect',need:4,
     parTimeSec:80,trickleIntervalSec:25,
     label:'Gather the spore-light',hint:'Collect 4 spore-light shards (six glow — two spare, one in the east flank lane). Runners zigzag through the ferns; giant mushrooms are destructible: shoot a stem, drop the cap.',
     waypoint:{x:-7,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'Root curtain parts for gathered light, not for kills.',
     pickups:[{x:-14,z:42,y:0.6},{x:-2,z:44,y:0.6},{x:-12,z:34,y:0.6},
       {x:2,z:36,y:0.6},{x:-16,z:38,y:0.6},{x:14,z:38,y:0.6}],
     // East-flank runner guards the spare shard lane; ambusher
     // holds the west pickups. West runner + wave-1 centre stay.
     placements:[p('spore-runner',-14,38),p('spore-runner',21,40),p('root-ambusher',-18,33.5),
       p('spore-runner',-4,42,0,1)],
     beats:{enter:[beat('leXy','Alice ran this trail, dreamer. Small footprints, big trouble behind them.'),
                   beat('EGO','Runners first. One close blast ends the zigzag.')],
            complete:[beat('leXy','Hollow clear. See that tree? It is not a tree, it is a building with leaves. In we go.')]}},
    {id:'hollow-elder',title:'The Hollow Elder',kind:'monument',
     parTimeSec:220,monumentName:'The Hollow Elder',
     label:'Wake the Elder — climb the hollow trunk to the canopy',
     hint:'Clear the root cathedral (Ambushers hold the hollow knots), spiral up the root ramp or ride the spore geysers, cross the canopy branch bridges, then defend the heart-spore. Falling drops you a level, never to the start.',
     waypoint:{x:0,z:-18,y:8,radius:6},checkpoint:{x:0,z:26,y:0},
     gate:'The heart-spore blooms and drops a root bridge north.',
     phases:[
       {id:'root-cathedral',title:'The Root Cathedral',kind:'clear',
        label:'Clear the hollow trunk',
        hint:'Ambushers hold still in the hollow knots until you cross their line. Check every arch; the heartwood glow is your light.',
        waypoint:{x:0,z:6,y:0,radius:9},checkpoint:{x:0,z:26,y:0}},
       {id:'canopy-crossing',title:'The Canopy Crossing',kind:'reach',
        label:'Spiral up — cross the canopy branch bridges',
        hint:'Root-ramp treads spiral up the trunk wall; green spore geysers are the fast lane. Branch bridges are narrow and Runners harass the crossing — leaf cover can be shot away, so can theirs.',
        waypoint:{x:0,z:-18,y:8,radius:5.5},checkpoint:{x:0,z:17,y:0}},
       {id:'heart-spore',title:'The Heart-Spore',kind:'defend',
        durationSec:40,
        label:'Defend the Elder\'s heart-spore',
        hint:'Hold the heart ring for 40 seconds while it wakes. Stepping out pauses the waking, never resets it.',
        waypoint:{x:0,z:-18,y:8,radius:6},checkpoint:{x:0,z:-13,y:8}},
     ],
     // Cathedral ambushers hold the west/east ground loop inside
     // the root ring; canopy runner harasses from the east branch
     // bridge deck (y7 vertex). Heart wave unchanged.
     placements:[
       p('root-ambusher',-24,6),p('root-ambusher',22,0),p('spore-runner',0,-4),
       p('spore-runner',16,-12,7,1),p('spore-runner',-3,-16,8,1),
       p('root-ambusher',-8,3,7.2,1),
       p('spore-runner',-4,-20,8,2),p('root-ambusher',4,-20,8,2),
       {typeId:'mother-guardian',x:0,z:-16.5,y:8,wave:2,health:260},
     ],
     beats:{enter:[beat('leXy','The Hollow Elder. Alice hid in its heart once — the spores still remember her humming.'),
                   beat('EGO','Trunk, spiral, canopy, heart. Wake it and it will point us at the Rabbit Hole.')],
            complete:[beat('leXy','It bloomed! Root bridge north, dreamer — the Elder likes you too.')]}},
    {id:'resonance-roots',title:'Resonance Roots',kind:'resonant',need:3,parTimeSec:80,
     label:'Wake the roots on the beat',hint:'Stairs to the root deck. Three Resonance kills wake the old roots — or clear everyone.',
     waypoint:{x:7,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-26,y:0},
     gate:'Awakened roots pull the final curtain aside.',
     // Ambushers keep both deck ends; runners zigzag in from the
     // east wing and the west secret-ledge approach.
     placements:[p('root-ambusher',1,-44,3.4),p('spore-runner',22,-34),
       p('spore-runner',-21,-30),p('root-ambusher',13,-44,3.4)],
     beats:{enter:[beat('leXy','The roots remember music. Play them three notes on the beat.')],
            complete:[beat('leXy','They are awake — and pointing north. Something huge guards the Mother.')]}},
    {id:'mother-guardian',title:'The Mother Guardian',kind:'clear',
     parTimeSec:100,trickleIntervalSec:18,
     label:'Defeat the Mother Guardian',hint:'Boss duel with runner waves. Use the mushroom stem as a pillar — or shoot it out from under the cap. Kill its runners first.',
     waypoint:{x:0,z:-64,y:0.8,radius:7},checkpoint:{x:0,z:-52,y:0},
     gate:'Point B — the Mother wakes when her Guardian and brood yield.',
     // Guardian keeps the Mother; runners work the grove ring
     // (west wall, NE entry, NW approach), ambushers hold flanks.
     placements:[{typeId:'mother-guardian',x:0,z:-68,y:0,health:420},
       p('spore-runner',-18,-58),p('spore-runner',17,-53),p('root-ambusher',-13,-62),
       p('spore-runner',-16,-54,0,1),p('spore-runner',6,-58,0,1),
       p('root-ambusher',13,-62,0,2)],
     beats:{enter:[beat('leXy','She is not angry, dreamer. She is protective. There is a difference, and it is mostly size.')],
            complete:[beat('leXy','The Mother wakes, spores spiral down — there. The Rabbit Hole. Alice, we are coming.')]}},
  ],
};

// ===========================================================================
// Ch.4 — Wonderland: Hall of Doors → Mushroom Forest → Mad Tea Party →
// Croquet Court → free Alice's cage while the Red Queen attacks.
// ===========================================================================
export const CH4_WONDERLAND:LinearLevel={
  id:'ch4-wonderland',chapter:4,title:'Down the Rabbit Hole',theme:'wonderland',
  sub:'Wonderland · linear A → B · rescue Alice from the Red Queen',
  worldId:'wonderland',parTimeSec:480,schematic:SCHEMATIC_BY_CHAPTER[4]!,
  // Chris blockout export Dec 24 evening v4
  // (ch4-wonderland-placement.json, editorVersion 4, exact copy in
  // ch4-wonderland-placement.json beside this file): start offset
  // east, Hall gate moved to the west passage (-26,37), Mushroom
  // Forest west wing (new section -27,30 14x54) behind still-guard
  // knights, medium teapot at the wing's south entry (-29,63),
  // mushrooms (-3,50)/(-25,42)/(4,58), tea table now a long
  // north-south banquet (-3,5) 4x36.5 rot180 along the tea river,
  // giant cards/cutscene anchors/March Hare special assets, castle
  // as-is. Editor bounds (-20..20) are stale vs its own west items;
  // game bounds below are the built-on playable extent.
  bounds:geometryForChapter(4).bounds,
  start:{label:'Rabbit Hole — Point A',x:6,z:62,y:0,yaw:0,spawn:{x:6,z:59,y:0}},
  finish:{label:'Alice\'s Cage — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:geometryForChapter(4).route,
  failState:FAIL,
  rewards:{coins:1200,unlockArena:'wonderland',unlockChapter:5},
  distinctFromArena:'Wonderland arena rings the castle (ramparts, turrets, moat); the campaign STORMS it as the final 40% — tea-moat drawbridge, courtyard formation, great hall, phased Red Queen, Alice\'s cage.',
  sections:[
    {id:'hall-of-doors',title:'Hall of Doors',kind:'riddle',need:3,parTimeSec:95,
     trickleIntervalSec:16,
     label:'Solve the door riddle — MOON, KEY, GRIN',hint:'Three lying doors guard the hall. Shoot them in the taught order — MOON, then KEY, then GRIN (the next door glows biggest). A wrong door springs a Cheshire ambush; the right three open the gate. Knights and the royal teapot are pressure, not the lock.',
     waypoint:{x:12,z:40,y:0,radius:4.5},checkpoint:{x:6,z:56,y:0},gateZ:36,
     gate:'The little door swings open — the Gearheart Key fits.',
     // Cluster sits SOUTH of the door ring (waypoint z36, r4.5): a
     // 'reach' section completes on entering the ring and Game despawns
     // the whole section, so placements north of it (the old z32..26)
     // vanished before the player ever reached them — Chris never saw
     // the teapot. Teapot dead ahead on the route, knights flanking.
     // Redistribution within canon: wave-1 Cheshire grins from
     // the east balcony bridge deck (y2.6 vertex), wave-2 knight
     // reinforces from the west hall wing. Teapots, door-ring
     // south cluster and the 12th Cheshire are untouched.
     placements:[p('card-knight',3,48),p('card-knight',18,54),
       {...teapotPlacement(-8,42,0,1)},
       cheshirePlacement(27,49,2.6,1,0),cheshirePlacement(5,47,0,1,1),
       {...teapotPlacement(-8,52,2,2)},
       p('card-knight',8,44,0,2),p('card-knight',-18,54,0,2),
       // 0.24.15: restored 12th Cheshire (0.18.1 hall wave-2 grin,
       // lost in the v4 placement pass; test pinned 12 throughout).
       // South of the door ring, off the route spine, floats over
       // the checkerboard between the wave-2 knights.
       cheshirePlacement(11,50,0,2,9)],
     beats:{enter:[beat('leXy','Down the rabbit hole, dreamer. Mind the doors — half of them are lying.'),
                   beat('EGO','Card Knights. Shield discipline, suit ranks. Break their line, take the glowing door.')],
            complete:[beat('leXy','Through! Alice is close — I can hear her arguing with someone royal.')]}},
    {id:'mushroom-forest',title:'Mushroom Forest',kind:'clear',
     parTimeSec:100,trickleIntervalSec:20,
     label:'Grins in three waves',hint:'Wave elimination on the mushroom deck: Cheshire waves blink in while knights climb the stairs. Shoot a stem and the cap falls — Cheshires hate that.',
     waypoint:{x:-22,z:24,y:2.6,radius:6},checkpoint:{x:-20,z:56,y:0},gateZ:6,
     gate:'The forest path opens when all three waves of grins are gone.',
     // Chris Dec 24: medium teapot + two STILL-GUARD knights holding
     // the west-wing lane (patrol 0 via health/scale defaults; they
     // hold position until aggro), grins on the deck, grenade-mod
     // secret cache at (-26,32) between the guards (map.ts).
     placements:[{...teapotPlacement(-29,63,0,2)}, // Chris v4: medium teapot, south entry
       p('card-knight',-28,36),p('card-knight',-22,36),
       // Wave 1 is the east flank wave: grins intercept the gate
       // approach from the east maze ground + teacup bridge deck
       // (y1.4 vertex) instead of stacking in the west wing.
       cheshirePlacement(-28,31,0,1,3),cheshirePlacement(19,33,0,1,4),
       p('card-knight',-24,18,0,2),cheshirePlacement(-22,24,2.6,2,5),
       cheshirePlacement(-29,48,0,0,6),cheshirePlacement(21,21,1.4,1,7),
       cheshirePlacement(-27,14,0,2,8)],
     beats:{enter:[beat('EGO','Cheshire drones blink sideways. Lead them, or drop a mushroom on the grin.')],
            complete:[beat('leXy','Forest clear. Is that… a tea party? Of course it is. Defend the table, dreamer.')]}},
    {id:'mad-tea-party',title:'Mad Tea Party',kind:'defend',
     durationSec:40,parTimeSec:85,trickleIntervalSec:15,
     label:'Defend the tea table',hint:'The Mad Hatter himself guards the table — hold the ring across the river and survive him. Teacups are cover; the river is your covert flank.',
     waypoint:{x:7,z:7,y:0,radius:7},checkpoint:{x:0,z:21,y:0},gateZ:-20,
     gate:'The Hatter\'s riddle opens the castle road.',
     // 0.24 Chris: too many enemies near the tea party — thinned
     // 9 -> 5. Arrival cutscene: Hatter+Hare demand the minions
     // attack (wave 0/1); wave 2 mad cutscene, they attack
     // themselves with the giant teapot.
     // Thinned count + Hatter/teapots untouched; knight holds the
     // west tea-river flank, Cheshire the teacup bridge deck
     // (y2.2 vertex) east of the table.
     placements:[{...p('mad-hatter',7,5)},p('march-hare',11,9),
       p('card-knight',-13,-4),cheshirePlacement(25,14,2.2,0,4),
       // 0.24.3: wave-2 teapot spawn south of the new table
       // (was (4,8.5), inside the table solid/footprint; spec
       // (4,10.3) sits inside a pole solid's audit radius at
       // tier-2 scale, so x nudged to 5 — spawn audit green).
       {...teapotPlacement(5,10.3,1,2)},
       // Chris Dec 24: GIANT teapot north of the table — tier-3
       // body, tier-2 health (brute nerf stands).
       {...teapotPlacement(-2,-3,2,3),health:420}],
     beats:{enter:[beat('leXy','Forty seconds, dreamer. The Hatter hides the castle road in a riddle — keep his table standing.')],
            complete:[beat('EGO','Riddle solved: "the Queen plays at home." The castle, north. Storm it.')]}},
    {id:'red-queen-castle',title:'The Red Queen\'s Castle',kind:'monument',
     parTimeSec:200,monumentName:'The Red Queen\'s Castle',
     label:'Storm the castle — free Alice',
     hint:'Charge the drawbridge winch (or swim the tea-moat covert), break the courtyard formation, then wind the Gearheart Key in the cage ring. The Queen fights in phases: at 66% and 33% she summons her ranks.',
     waypoint:{x:0,z:-64,y:0.8,radius:5.5},checkpoint:{x:0,z:-24,y:0},
     gate:'Point B — the cage opens. Alice walks free.',
     phases:[
       {id:'drawbridge',title:'The Drawbridge',kind:'charge',
        durationSec:12,
        label:'Hold the winch ring — lower the drawbridge',
        hint:'Stand in the winch ring south of the tea-moat. Knights volley from the ramparts; the moat itself is covert and slow if you would rather swim.',
        waypoint:{x:0,z:-28,y:0,radius:5.5},checkpoint:{x:0,z:-24,y:0}},
       {id:'courtyard',title:'The Courtyard',kind:'clear',
        label:'Break the courtyard formation',
        hint:'Shield ranks in the hedge lanes. Resonance kills break formations; the turret stairs flank them.',
        waypoint:{x:0,z:-48,y:0,radius:8},checkpoint:{x:0,z:-36,y:0}},
       {id:'great-hall',title:'The Great Hall',kind:'charge',
        durationSec:20,bossGate:true,
        label:'Inside the castle — free Alice, hold the cage ring',
        hint:'Defeat the Red Queen through all 3 rounds AND wind the Gearheart Key in the ring — the cage only opens when she falls. Each round she gains new attacks; cage drops a notch per round.',
        waypoint:{x:0,z:-64,y:0.8,radius:5.5},checkpoint:{x:0,z:-54,y:0}},
     ],
     // Phase areas kept: rampart knights + Queen untouched;
     // Cheshire probes the west moat bank, courtyard knights hold
     // the hedge lanes, wave-1 Cheshire dives from the west
     // rampart walkway (y5 deck lane), hall knights flank the cage.
     placements:[
       p('card-knight',-6,-38.1,5),p('card-knight',6,-38.1,5),
       cheshirePlacement(-16,-28,0,0,6),
       p('card-knight',-8,-52,0,1),p('card-knight',8.8,-43,0,1),
       p('card-knight',0,-53,0,1),cheshirePlacement(-11.6,-48,5,1,7),
       // tier-3 teapot: courtyard mini-brute in the centre hedge lane
       {...teapotPlacement(0,-46,1,4)}, // 0.24 occasional scaled-up brute
       {...p('phantom-trickster',7,-52,0,1)},
       {typeId:'red-queen',x:0,z:-70,y:0,wave:2,health:900,boss:true},
       p('card-knight',-8,-64,0,2),p('card-knight',8,-64,0,2),
     ],
     beats:{enter:[beat('leXy','There it is, dreamer. Her castle, her moat, her temper. Alice is in the great hall.'),
                   beat('EGO','Winch, courtyard, cage. She will not watch quietly — phases, dreamer. Watch her crown.')],
            complete:[beat('leXy','Cage open. Alice, meet the dreamer who stole a key, crossed four worlds, and never once was late.')]}},
  ],
};

// ===========================================================================
// Ch.5 — The Loom of Echoes (Weave): NEW linear level (0.9). Atelier
// Gardens → the Loom monument (weave the crossing, shuttle ride, echo
// statues) → Echo Gallery → Loom-heart finale. Story: the Queen cut
// Alice's thread; Ch.5 re-weaves it, setting up the Black Door.
// ===========================================================================
export const CH5_LOOM:LinearLevel={
  id:'ch5-loom-of-echoes',chapter:5,title:'The Loom of Echoes',theme:'weave',
  sub:'Dreamweaver Atelier · linear A → B · re-weave Alice\'s thread',
  worldId:'weave',parTimeSec:480,schematic:SCHEMATIC_BY_CHAPTER[5]!,
  bounds:geometryForChapter(5).bounds,
  start:{label:'Atelier Gate — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Loom-Heart — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:geometryForChapter(5).route,
  failState:FAIL,
  rewards:{coins:1400,unlockArena:'weave',unlockChapter:6},
  distinctFromArena:'Weave arena rings the Loom (curtain divider, shuttle route, thread bridges); the campaign weaves THROUGH it — anchor-shard chasm, shuttle ride through the warp curtain, echo statues, Loom-heart defense.',
  sections:[
    {id:'atelier-gardens',title:'Atelier Gardens',kind:'destroy',need:3,
     parTimeSec:75,trickleIntervalSec:25,
     label:'Silence the garden statues',hint:'Destroy mission: shatter the 3 echo statues (west, heart, east — any order) holding the garden gate. Thread Wraiths strafe in sine waves; Use the statue lanes and dash for cover here.',
     waypoint:{x:6,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'The garden gate threads open when the statues sleep again.',
     // Wraiths cut in from both garden wings; statue lane keeps
     // its east wraith + archer.
     placements:[p('thread-wraith',-21,34),p('thread-wraith',12,37),
       p('echo-archer',6,33),p('thread-wraith',20,44,0,1)],
     beats:{enter:[beat('leXy','Alice is free, dreamer, but her thread is cut. No thread, no way home. The Loom can re-spin it.'),
                   beat('EGO','Anyone can shoot. Dreamers build. This whole chapter is building under fire.')],
            complete:[beat('leXy','Gardens clear. Mind the chasm ahead — there is no bridge. There is you.')]}},
    {id:'loom-of-echoes',title:'The Loom of Echoes',kind:'monument',
     parTimeSec:215,monumentName:'The Loom of Echoes',
     label:'Weave the crossing — ride the shuttle through the warp',
     hint:'Gather 3 anchor shards across the chasm (thread bridges and the trench floor route cross it; falls are caught), ride the shuttle north through the warp curtain, then shatter the 3 echo statues blocking the heart deck.',
     waypoint:{x:0,z:-19,y:5,radius:6},checkpoint:{x:0,z:26,y:0},
     pickups:[{x:-9,z:18,y:0.6},{x:9,z:14,y:0.6},{x:0,z:10,y:1.6},
       {x:-8,z:6,y:0.6},{x:8,z:4,y:0.6}],
     gate:'The warp curtain parts; the Echo Gallery opens north.',
     phases:[
       {id:'weave-crossing',title:'Weave the Crossing',kind:'collect',
        need:3,
        label:'Gather 3 anchor shards across the chasm',
        hint:'Five shards glow over the trench; you need three. Cross on the thread bridges / trench floor — Wraiths will try to cut you off.',
        waypoint:{x:0,z:12,y:0,radius:10},checkpoint:{x:0,z:26,y:0}},
       {id:'shuttle-ride',title:'The Shuttle Ride',kind:'reach',
        label:'Ride the shuttle through the warp curtain',
        hint:'Climb the dock stairs east, board the shuttle at the south dock, and ride it north through the curtain gap. Thread-saws vibrate either side — stay centred.',
        waypoint:{x:0,z:-19,y:5,radius:5.5},checkpoint:{x:0,z:6,y:0}},
       {id:'echo-statues',title:'The Echo Statues',kind:'destroy',
        need:3,
        label:'Shatter the 3 echo statues',
        hint:'Frozen dreamers replay your last steps and block the heart deck. Shoot each statue to disperse its echo.',
        waypoint:{x:0,z:-19,y:5,radius:7},checkpoint:{x:0,z:-19,y:5}},
     ],
     // Crossing phase fights ON the X: wraiths hold both thread
     // bridge decks (A west y2.6, B east y3 vertices), archer
     // snipes from bridge A's east deck (y1.6). Shuttle/statue
     // waves keep their deck areas.
     placements:[
       p('thread-wraith',-12,17,2.6),p('thread-wraith',12,15,3),
       p('echo-archer',22,5,1.6),
       p('thread-wraith',-6,3,5,1),p('echo-archer',6,-16,5,1),
       p('thread-wraith',0,-20,5,2),p('echo-archer',-3,-21,5,2),
       {typeId:'spool-golem',x:3,z:-21,y:5,wave:2,health:300},
     ],
     beats:{enter:[beat('leXy','A loom the size of a cathedral, dreamer. Alice\'s thread is the gold one. I can see it fraying.'),
                   beat('EGO','Anchors, shuttle, statues. Build the crossing, ride the warp, break the echoes.')],
            complete:[beat('leXy','Statues shattered, curtain parted. Her thread is humming again — nearly home.')]}},
    {id:'echo-gallery',title:'Echo Gallery',kind:'clear',parTimeSec:95,
     trickleIntervalSec:18,
     label:'The gallery wakes in waves',hint:'Wave elimination on the gallery deck: wraith/archer waves, then a second Spool Golem. Archers own the long lane; use cover to break it.',
     waypoint:{x:-6,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-28,y:0},
     gate:'The gallery threads part when every wave is silenced.',
     // Golems keep the deck; wraiths work the west wing and
     // wave-1 archer owns the east gallery bridge deck (y3.2).
     placements:[p('spool-golem',-6,-44,3.4),p('thread-wraith',-22,-33),
       p('echo-archer',0,-34),
       p('thread-wraith',-18,-29,0,1),p('echo-archer',26,-39,3.2,1),
       p('thread-wraith',8,-30,0,1),
       p('thread-wraith',-2,-32,0,2),
       {typeId:'spool-golem',x:-6,z:-36,y:3.4,wave:2,health:260}],
     beats:{enter:[beat('leXy','Past dreamers, frozen mid-pose. Do not end up as decor, dreamer.')],
            complete:[beat('EGO','Gallery clear. Loom-heart north. Hold it while her thread re-spins.')]}},
    {id:'loom-heart',title:'The Loom-Heart',kind:'defend',
     durationSec:35,parTimeSec:95,trickleIntervalSec:14,
     label:'Defend the weave — re-spin Alice\'s thread',
     hint:'Hold the heart ring for 35 seconds. Wraiths cut, Archers snipe, the Golem rolls — use cover to break their lanes.',
     waypoint:{x:0,z:-64,y:0.8,radius:7},checkpoint:{x:0,z:-52,y:0},
     gate:'Point B — Alice\'s thread re-spun, whole and gold.',
     // Cathedral-ring pressure: NW wraith, east-ring archer,
     // SW wraith; east wraith + Golem keep the heart approach.
     placements:[p('thread-wraith',-17,-56),p('thread-wraith',10,-63),
       p('echo-archer',17,-56,0,1),p('thread-wraith',-13,-66,0,1),
       {typeId:'spool-golem',x:0,z:-70,y:0,wave:2,health:340}],
     beats:{enter:[beat('leXy','Thirty-five seconds, dreamer. I will sing her thread back together. You keep the scissors off us.')],
            complete:[beat('leXy','Whole. Gold. Hers. Now the last lock: the Black Door itself. Alice\'s thread is the key that unties.')]}},
  ],
};

// ===========================================================================
// Ch.6 — The Black Door (Monolith): NEW linear level (0.9). Shattered
// Approach → the Monolith climb monument (gravity-pulse shards, seal
// crystals, threshold guardians) → Broken Ring → phased Warden boss.
// Story: the Queen was a jailer; the Door is the lock itself.
// ===========================================================================
export const CH6_BLACK_DOOR:LinearLevel={
  id:'ch6-black-door',chapter:6,title:'The Black Door',theme:'monolith',
  sub:'Nightmare Monolith · linear A → B · untie the lock',
  worldId:'monolith',parTimeSec:480,schematic:SCHEMATIC_BY_CHAPTER[6]!,
  bounds:geometryForChapter(6).bounds,
  start:{label:'Shattered Approach — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'The Black Door — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:geometryForChapter(6).route,
  failState:FAIL,
  rewards:{coins:1800,unlockArena:'monolith'},
  distinctFromArena:'Monolith arena rings the Door (shard spiral, seam beam, gravity column); the campaign CLIMBS it — gravity-pulse shards, seal crystals, threshold guardians — then the phased Warden on the broken ring.',
  sections:[
    {id:'shattered-approach',title:'Shattered Approach',kind:'sequence',
     need:3,parTimeSec:75,trickleIntervalSec:25,
     label:'Untie the seam low to high',
     hint:'Sequence puzzle: shatter the three seam crystals in rising order — low (west), mid, high (east). The next crystal pulses big; wrong order does not count. Shard Bats dive fast and fold fast.',
     waypoint:{x:6,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'The shard field parts when the seam is untied.',
     // Bats dive from both approach wings; crystal lane keeps
     // its acolyte + east bat.
     placements:[p('shard-bat',-22,33),p('shard-bat',12,37),
       p('monolith-acolyte',6,33),p('shard-bat',20,43,0,1)],
     beats:{enter:[beat('EGO','That is not a nightmare, dreamer. That is the door they all come through.'),
                   beat('leXy','Alice\'s thread is gold in my hand. It does not turn in this lock. It unties it.')],
            complete:[beat('leXy','Approach clear. The Door is… looking at us. Climb its face, dreamer.')]}},
    {id:'black-door-climb',title:'The Black Door',kind:'monument',
     parTimeSec:215,monumentName:'The Black Door',
     label:'Climb the Door — break the seals',
     hint:'Shard platforms stair up the Door\'s face; gravity columns flip on the bar (embers rising = ride, falling = wait). Shatter 3 seal crystals at the summit, then clear the threshold guardians.',
     waypoint:{x:0,z:-13,y:10.4,radius:6},checkpoint:{x:0,z:26,y:0},
     gate:'The seam cracks wide; the broken ring opens north.',
     phases:[
       {id:'shard-climb',title:'The Shard Climb',kind:'reach',
        label:'Climb the gravity shards to the summit ring',
        hint:'Jump the low shards; ride the gravity columns over the tall gaps — they pulse every bar. Falling lands you on the shard field, climb again.',
        waypoint:{x:0,z:-13,y:10.4,radius:5.5},checkpoint:{x:0,z:22,y:0}},
       {id:'seal-crystals',title:'The Seal Crystals',kind:'destroy',
        need:3,
        label:'Shatter the 3 seal crystals',
        hint:'Gold-sealed crystals ring the summit. Each one widens the Door\'s seam of red light.',
        waypoint:{x:0,z:-13,y:10.4,radius:8},checkpoint:{x:0,z:-13,y:10.4}},
       {id:'threshold',title:'The Threshold',kind:'clear',
        label:'Clear the threshold guardians',
        hint:'Acolytes on the ring, Bats in the ember fall. The seam beam sweeps the centre lane — cross between sweeps.',
        waypoint:{x:0,z:-16,y:10.4,radius:8},checkpoint:{x:0,z:-13,y:10.4}},
     ],
     // Climb bats roost on both gravity shard bridge decks
     // (y3 vertices) flanking the face; summit waves unchanged.
     placements:[
       p('shard-bat',-26,7,3),p('shard-bat',26,7,3),
       p('monolith-acolyte',0,-11,10.4),
       p('shard-bat',-7,-12,10.4,1),p('shard-bat',7,-12,10.4,1),
       p('monolith-acolyte',-5,-17,10.4,2),
       p('monolith-acolyte',5,-17,10.4,2),
       {typeId:'husk-brute',x:0,z:-17,y:10.4,wave:2,health:320},
     ],
     beats:{enter:[beat('leXy','Forty metres of black door, dreamer, and the seam is leaking red. It knows her thread.'),
                   beat('EGO','Shards, seals, threshold. Gravity flips on the bar — ride the embers up.')],
            complete:[beat('leXy','Seals broken, seam wide. One guardian left between us and the lock.')]}},
    {id:'broken-ring',title:'The Broken Ring',kind:'clear',parTimeSec:90,
     trickleIntervalSec:20,
     label:'Break the Husk on the Ring',hint:'Boss duel with shard-bat adds trickling over the jump stack. Stairs to the ring deck; the Husk Brute\'s ember core is the weak point.',
     waypoint:{x:-6,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-28,y:0},
     gate:'The ring gate opens over the Husk\'s shell, once its adds fall.',
     // Ring-wide duel: Husk on deck, bat west arc, acolyte east
     // ring floor, wave-1 bat on the east arc bridge deck (y2.8).
     placements:[p('husk-brute',-6,-44,3.4),p('shard-bat',-22,-35),
       p('monolith-acolyte',20,-36),
       p('shard-bat',-9,-31,0,1),p('shard-bat',25,-34,2.8,1)],
     beats:{enter:[beat('leXy','The ring the Door broke when it arrived. Mind the cracks, dreamer.')],
            complete:[beat('EGO','Ring clear. Warden north. Phases, nova, summons — everything at once.')]}},
    {id:'monolith-warden',title:'The Monolith Warden',kind:'untie',
     durationSec:12,parTimeSec:100,
     label:'Untie the door seams — then defeat the Monolith Warden',
     hint:'Stand in the seam ring at the Door and untie the seams (12s, pauses if you leave, never resets) while the Warden hunts you — then kill him with his core exposed. Summons at 66% and 33%, nova when it charges, seam beam sweeps the centre.',
     waypoint:{x:0,z:-64,y:0.8,radius:7},checkpoint:{x:0,z:-52,y:0},
     gate:'Point B — the Door unties. Alice walks home.',
     placements:[
       {typeId:'husk-brute',x:0,z:-68,y:0,health:950,boss:true,
        scale:1.9,assetId:'monolith-warden'},
       // Warden keeps the Door; acolytes hold both ring walls,
       // bats the NW/SE approaches to the seam ring.
       p('monolith-acolyte',-17,-56),p('monolith-acolyte',19,-57),
       p('shard-bat',-13,-57),p('shard-bat',15.5,-53),
     ],
     beats:{enter:[beat('leXy','Big, slow, furious — and wearing the lock like a crown. Untie it, dreamer.'),
                   beat('EGO','Break the shield, ride the beat, dodge the nova. This is the one they will sing about.')],
            complete:[beat('leXy','It untied. No explosion, no fanfare — just a door, opening, and Alice laughing on the other side. Wake up winning, dreamer.')]}},
  ],
};

export const LINEAR_LEVELS:LinearLevel[]=
  [CH1_GEARHEART_RUN,CH2_CODEFALL_RUN,CH3_ROOTWAY,CH4_WONDERLAND,
   CH5_LOOM,CH6_BLACK_DOOR];
export const linearLevelByChapter=(chapter:number)=>
  LINEAR_LEVELS.find(l=>l.chapter===chapter);
export const linearLevelById=(id:string)=>LINEAR_LEVELS.find(l=>l.id===id);

/** Structural validation (tests + dev assert). Empty = valid. Guards the
 *  exact failures Chris hit: circled/short maps (route length, section
 *  spacing, strictly-north waypoints), missing stairs/elevation variety,
 *  soft-locks (collect spares, timed sections), unknown enemies. */
export function validateLinearLevel(level:LinearLevel):string[]{
  const issues:string[]=[];
  const b=level.bounds??{minX:-20,maxX:20,minZ:-76,maxZ:62};
  const inBounds=(x:number,z:number)=>x>=b.minX&&x<=b.maxX
    &&z>=b.minZ-2&&z<=b.maxZ;
  if(level.sections.length<4)issues.push(`${level.id}: needs >=4 sections`);
  const parSum=level.sections.reduce((a,s)=>a+s.parTimeSec,0);
  if(parSum!==level.parTimeSec)
    issues.push(`${level.id}: section par ${parSum} != level par ${level.parTimeSec}`);
  if(!inBounds(level.start.spawn.x,level.start.spawn.z))
    issues.push(`${level.id}: start spawn outside map`);
  if(!inBounds(level.finish.x,level.finish.z))
    issues.push(`${level.id}: finish outside map`);
  // True linear: long route, sections march north with real spacing.
  let routeLen=0;
  for(let i=1;i<level.route.length;i++)
    routeLen+=Math.hypot(level.route[i]!.x-level.route[i-1]!.x,
      level.route[i]!.z-level.route[i-1]!.z);
  if(routeLen<115)issues.push(`${level.id}: route ${Math.round(routeLen)}m < 115m (arena-circle risk)`);
  // 0.24.16 sheet geometry: a straight 42m corridor must fail here.
  {
    const xs=level.route.map(r=>r.x);
    const xExtent=Math.max(...xs)-Math.min(...xs);
    if(xExtent<40)issues.push(
      `${level.id}: route x-extent ${Math.round(xExtent)}m < 40m (straight-corridor risk)`);
    if(b.maxX-b.minX<60)issues.push(
      `${level.id}: bounds width ${b.maxX-b.minX}m < 60m (corridor footprint)`);
  }
  for(let i=1;i<level.sections.length;i++){
    const dz=level.sections[i-1]!.waypoint.z-level.sections[i]!.waypoint.z;
    if(dz<16)issues.push(`${level.id}: sections ${i-1}->${i} only ${dz}m apart`);
  }
  const elevations=new Set(level.sections.map(s=>s.waypoint.y));
  if(elevations.size<3||Math.max(...elevations)<2.5)
    issues.push(`${level.id}: needs stairs/elevation variety (max waypoint y ${Math.max(...elevations)})`);
  const usedTypes=new Set<string>();
  for(let si=0;si<level.sections.length;si++){
    const s=level.sections[si]!;
    if(!inBounds(s.waypoint.x,s.waypoint.z))
      issues.push(`${level.id}/${s.id}: waypoint outside map`);
    if(!inBounds(s.checkpoint.x,s.checkpoint.z))
      issues.push(`${level.id}/${s.id}: checkpoint outside map`);
    if(s.waypoint.radius<=0)
      issues.push(`${level.id}/${s.id}: waypoint radius must be > 0`);
    if((s.kind==='defend'||s.kind==='charge')&&!(s.durationSec&&s.durationSec>0))
      issues.push(`${level.id}/${s.id}: ${s.kind} needs durationSec > 0`);
    if(s.kind==='collect'&&((s.pickups?.length??0)<(s.need??0)+1))
      issues.push(`${level.id}/${s.id}: collect needs pickups >= need+1 (spare)`);
    if(s.kind==='resonant'&&!(s.need&&s.need>0))
      issues.push(`${level.id}/${s.id}: resonant needs need > 0`);
    if((s.kind==='destroy'||s.kind==='sequence'||s.kind==='riddle')
      &&!(s.need&&s.need>0))
      issues.push(`${level.id}/${s.id}: ${s.kind} needs need > 0`);
    if(s.kind==='untie'&&!(s.durationSec&&s.durationSec>0))
      issues.push(`${level.id}/${s.id}: untie needs durationSec > 0`);
    // 0.24.15 schematic relic: SEC-2 grant + teach/require/fallback
    // + shrine inside bounds (anti-soft-lock contract).
    {
      const g=level.schematic.unlockable.grant;
      if(!g||!g.teach||!g.require||!g.fallback)
        issues.push(`${level.id}: relic grant needs teach/require/fallback`);
      else{
        const gs=level.sections.find(x=>x.id===g.sectionId);
        if(!gs)issues.push(`${level.id}: relic grant section ${g.sectionId} unknown`);
        else if(g.phaseId&&!gs.phases?.some(ph=>ph.id===g.phaseId))
          issues.push(`${level.id}: relic grant phase ${g.phaseId} unknown`);
        if(!inBounds(g.shrine.x,g.shrine.z))
          issues.push(`${level.id}: relic shrine outside map`);
      }
    }
    // 0.17 wave gating: a non-monument section fielding wave>0
    // placements completes only after every wave has spawned, so it
    // MUST trickle — otherwise the later waves never arrive and the
    // section soft-locks (or, pre-0.17, was silently skipped).
    if(s.kind!=='monument'
      &&s.placements.some(pl=>(pl.wave??0)>0)
      &&!(s.trickleIntervalSec&&s.trickleIntervalSec>0))
      issues.push(`${level.id}/${s.id}: wave placements need trickleIntervalSec > 0`);
    if(s.kind==='monument'){
      const phases=s.phases??[];
      if(phases.length<2)
        issues.push(`${level.id}/${s.id}: monument needs >=2 phases`);
      if(!s.monumentName)
        issues.push(`${level.id}/${s.id}: monument needs monumentName`);
      for(const ph of phases){
        if(!inBounds(ph.waypoint.x,ph.waypoint.z))
          issues.push(`${level.id}/${s.id}/${ph.id}: phase waypoint outside map`);
        if(!inBounds(ph.checkpoint.x,ph.checkpoint.z))
          issues.push(`${level.id}/${s.id}/${ph.id}: phase checkpoint outside map`);
        if((ph.kind==='defend'||ph.kind==='charge')
          &&!(ph.durationSec&&ph.durationSec>0))
          issues.push(`${level.id}/${s.id}/${ph.id}: ${ph.kind} needs durationSec > 0`);
        if(ph.kind==='collect'&&((s.pickups?.length??0)<(ph.need??0)+1))
          issues.push(`${level.id}/${s.id}/${ph.id}: collect needs pickups >= need+1 (spare)`);
        if((ph.kind==='resonant'||ph.kind==='collect'||ph.kind==='destroy')&&!(ph.need&&ph.need>0))
          issues.push(`${level.id}/${s.id}/${ph.id}: ${ph.kind} needs need > 0`);
      }
      // every phase must field its own wave (wave index = phase index)
      phases.forEach((ph,i)=>{
        if(!s.placements.some(pl=>(pl.wave??0)===i))
          issues.push(`${level.id}/${s.id}/${ph.id}: no wave-${i} placements`);
      });
    }
    // 0.18.2 audit: waypoints, phase checkpoints/waypoints and
    // collect pickups must sit SOUTH of this section's closed
    // divider gate — anything north is unreachable until the
    // section it belongs to completes (the 0.18.0 soft-lock class).
    {
      const next=level.sections[si+1];
      if(next){
        const gz=gateZBetween(s,next);
        if(s.waypoint.z<=gz+0.5)
          issues.push(`${level.id}/${s.id}: waypoint z${s.waypoint.z} behind divider gate z${gz}`);
        for(const ph of s.phases??[]){
          if(ph.waypoint.z<=gz+0.5)
            issues.push(`${level.id}/${s.id}/${ph.id}: phase waypoint behind divider gate z${gz}`);
          if(ph.checkpoint.z<=gz+0.5)
            issues.push(`${level.id}/${s.id}/${ph.id}: phase checkpoint behind divider gate z${gz}`);
        }
        for(const pk of s.pickups??[])
          if(pk.z<=gz+0.5)
            issues.push(`${level.id}/${s.id}: pickup at z${pk.z} behind divider gate z${gz}`);
      }
    }
    if(s.placements.length===0)
      issues.push(`${level.id}/${s.id}: section has no enemies`);
    if(s.placements.every(pl=>(pl.wave??0)>0))
      issues.push(`${level.id}/${s.id}: no wave-0 placements`);
    for(const pl of s.placements){
      usedTypes.add(pl.typeId);
      const t=enemyTypeById(pl.typeId);
      if(!t)issues.push(`${level.id}/${s.id}: unknown enemy type ${pl.typeId}`);
      else if(t.levelId!==level.id)
        issues.push(`${level.id}/${s.id}: enemy ${pl.typeId} belongs to ${t.levelId}`);
      if(!inBounds(pl.x,pl.z))
        issues.push(`${level.id}/${s.id}: spawn ${pl.typeId} outside map`);
      // 0.15 spawn audit: never north of this section's closed divider
      // gate (unreachable until the section it gates completes), and
      // 'reach' sections despawn on ring entry, so their placements
      // must be met south of the ring, not past it.
      const next=level.sections[si+1];
      if(next&&pl.z<=gateZBetween(s,next)+0.5)
        issues.push(`${level.id}/${s.id}: spawn ${pl.typeId} at z${pl.z} `
          +`behind divider gate z${gateZBetween(s,next)}`);
      if(s.kind==='reach'&&pl.z<s.waypoint.z-s.waypoint.radius)
        issues.push(`${level.id}/${s.id}: spawn ${pl.typeId} past the `
          +`reach ring (despawns before it is met)`);
    }
    if(s.beats.enter.length===0)
      issues.push(`${level.id}/${s.id}: missing enter story beat`);
  }
  // 0.9: EVERY chapter has exactly one monument — the level's main
  // section. Mid-level everywhere except Ch.4, where the castle is the
  // final ~40% (storming it IS the finale).
  {
    const monuments=level.sections.filter(s=>s.kind==='monument');
    if(monuments.length!==1)
      issues.push(`${level.id}: exactly one monument section required, has ${monuments.length}`);
    const mi=level.sections.findIndex(s=>s.kind==='monument');
    if(mi===0)
      issues.push(`${level.id}: monument cannot open the level`);
    if(mi===level.sections.length-1&&level.chapter!==4)
      issues.push(`${level.id}: monument must be a mid-level main section`);
    if(mi>=0&&level.sections[mi]!.parTimeSec<level.parTimeSec*0.35)
      issues.push(`${level.id}: monument must be the main section (>=35% of par)`);
  }
  const defined=enemyTypesForLevel(level.id);
  // 3 core types per chapter; Ch.4 adds Teapot, Mad Hatter and the
  // Phantom Trickster elite as 4th/5th/6th (0.15.2).
  const wantTypes=level.chapter===4?6:3;
  if(defined.length!==wantTypes)
    issues.push(`${level.id}: must define exactly ${wantTypes} enemy types, has ${defined.length}`);
  for(const t of defined)
    if(!usedTypes.has(t.id))
      issues.push(`${level.id}: enemy type ${t.id} defined but never placed`);
  const first=level.route[0]!,last=level.route[level.route.length-1]!;
  if(Math.hypot(first.x-level.start.x,first.z-level.start.z)>4)
    issues.push(`${level.id}: route does not start at Point A`);
  if(Math.hypot(last.x-level.finish.x,last.z-level.finish.z)>4)
    issues.push(`${level.id}: route does not end at Point B`);
  // 0.24.14 schematic overlay: SEC-1..4, 8-min pace, boss placed,
  // unlockable present, every SEC maps to a real section/phase.
  {
    const sch=level.schematic;
    if(!sch)issues.push(`${level.id}: missing schematic overlay`);
    else{
      if(sch.paceTargetSec!==480||level.parTimeSec!==480)
        issues.push(`${level.id}: schematic pace/par must be 480s (8:00)`);
      if(sch.sections.length!==4)
        issues.push(`${level.id}: schematic needs exactly SEC-1..SEC-4`);
      sch.sections.forEach((ss,i)=>{
        if(ss.id!==`SEC-${i+1}`)
          issues.push(`${level.id}: schematic section ${i} id ${ss.id}`);
        const target=level.sections.find(x=>x.id===ss.mapsTo.sectionId);
        if(!target)issues.push(
          `${level.id}/${ss.id}: mapsTo unknown section ${ss.mapsTo.sectionId}`);
        else if(ss.mapsTo.phaseId
          &&!target.phases?.some(ph=>ph.id===ss.mapsTo.phaseId))
          issues.push(`${level.id}/${ss.id}: mapsTo unknown phase ${ss.mapsTo.phaseId}`);
        if(!ss.task||ss.landmarks.length===0)
          issues.push(`${level.id}/${ss.id}: schematic needs task + landmarks`);
      });
      if(!sch.unlockable?.id||!sch.unlockable?.name)
        issues.push(`${level.id}: schematic unlockable missing`);
      const bossPlaced=level.sections.some(x=>x.placements
        .some(pl=>pl.typeId===sch.boss.typeId));
      if(!bossPlaced)issues.push(
        `${level.id}: schematic boss ${sch.boss.name} (${sch.boss.typeId}) never placed`);
    }
  }
  if(!(level.finish.z<level.start.z-100))
    issues.push(`${level.id}: finish must be a real A→B push >100m north`);
  return issues;
}

/** Legacy-shape adapter (gates/beacons shape only; director is authority). */
export function toCampaignLevel(level:LinearLevel):CampaignLevel{
  return{
    id:level.id,kind:'linear-ab',arena:level.worldId,
    parTimeSec:level.parTimeSec,
    start:{id:'A',label:level.start.label,x:level.start.x,z:level.start.z,
      y:level.start.y,yaw:level.start.yaw,spawn:{...level.start.spawn}},
    finish:{id:'B',label:level.finish.label,x:level.finish.x,
      z:level.finish.z,y:level.finish.y,radius:level.finish.radius},
    route:level.route.map(r=>({...r})),
    objectives:level.sections.map(s=>({
      id:s.id,label:s.label,
      kind:s.kind==='resonant'?'resonant':s.kind==='reach'?'reach':'clear', // monument/destroy/sequence adapt as clear (legacy shape only)
      need:s.need??s.placements.filter(pl=>(pl.wave??0)===0).length,
      parTimeSec:s.parTimeSec,
      waypoint:{x:s.waypoint.x,z:s.waypoint.z,y:s.waypoint.y,
        radius:s.waypoint.radius},
      hint:s.hint,
      spawns:s.placements.filter(pl=>(pl.wave??0)===0).map(pl=>{
        const sp=placementToSpawn(pl);
        return{x:sp.x,z:sp.z,y:sp.y,patrol:sp.patrol,
          health:sp.health??100,operatorId:sp.operatorId??'rookie'};
      }),
    })),
    failState:level.failState,
    rewards:{coins:level.rewards.coins,
      unlockArena:level.rewards.unlockArena??level.worldId,
      unlockChapter:level.rewards.unlockChapter??level.chapter+1},
  };
}
