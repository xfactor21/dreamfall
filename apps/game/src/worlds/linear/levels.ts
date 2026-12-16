import type {CampaignLevel} from '@dreamfall/content';
import {enemyTypeById,enemyTypesForLevel,placementToSpawn,
  type EnemyPlacement} from './enemies';

/** Linear COD-style campaign levels (Mega Upgrade A2/A3): TRUE A→B routes,
 *  ~135 m south→north on their own maps (worlds/linear/map.ts) — winding
 *  S-curve divider walls with offset gates, stairs/ramps to elevated
 *  platforms, terrain hills, a river crossing, destructible pillars.
 *  NOT circled arena maps: sections sit ~26 m apart, waypoint z strictly
 *  decreases, and the finale landmark is the small original the unlocked
 *  BR arena redesigns bigger (same theme, arena structure).
 *
 *  Ongoing story — the Alice thread: Ch.1 steal the Gearheart Key, Ch.2
 *  Alice's voice hides in the Codefall signal, Ch.3 the Mother Mushroom's
 *  spores reveal the Rabbit Hole, Ch.4 Wonderland: rescue Alice from the
 *  Red Queen. leXy = comms, EGO = tactics, beats on every section.
 *
 *  Completion rules live in director.ts (pure, tested). Map geometry is
 *  derived from this data (route/gates/platforms), so data and map agree. */
export type SectionKind='clear'|'resonant'|'reach'|'defend'|'charge'|'collect';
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
}
export interface LinearLevel{
  id:string; chapter:number; title:string; sub:string; worldId:string;
  /** Map theme (wonderland rides the burrow world shell for unlocks). */
  theme:'clock'|'void'|'burrow'|'wonderland';
  parTimeSec:number;
  start:{label:string;x:number;z:number;y:number;yaw:number;spawn:Vec};
  finish:{label:string;x:number;z:number;y:number;radius:number};
  route:Vec[]; sections:LinearSection[];
  failState:string;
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
  worldId:'clock',parTimeSec:265,
  start:{label:'South Gate — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Clocktower Door — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:[{x:0,z:58,y:0},{x:-6,z:40,y:0},{x:-6,z:36,y:0},{x:2,z:24,y:0},
    {x:7,z:14,y:2.6},{x:7,z:12,y:2.6},{x:0,z:0,y:0},{x:-7,z:-10,y:0},
    {x:-7,z:-14,y:0},{x:0,z:-26,y:0},{x:6,z:-36,y:3.4},{x:6,z:-40,y:3.4},
    {x:0,z:-52,y:0},{x:0,z:-64,y:0.8},{x:0,z:-68,y:0.8}],
  failState:FAIL,
  rewards:{coins:600,unlockArena:'clock',unlockChapter:2},
  distinctFromArena:'Arena Clock is a ring fight around the tower; Gearheart Run is a one-way 135m push — yard, stair bridge, river, plaza, warden stairs, door defense. No respawning ring.',
  sections:[
    {id:'gear-yard',title:'The Gear Yard',kind:'clear',parTimeSec:40,
     label:'Clear the Gear Yard',hint:'Rushers close fast and fold fast. Hide behind the gear crates — still and low takes far less fire. Shoot a gear pillar stem and it falls on them.',
     waypoint:{x:-6,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'Yard portcullis winds open once the yard is clear.',
     placements:[p('gear-rusher',-12,32),p('gear-rusher',0,30),p('brass-lancer',-6,24)],
     beats:{enter:[beat('leXy','South gate, dreamer. Point A. Somewhere north is a key that winds every locked door in the Dream.'),
                   beat('EGO','Gearheart Key. The Red Queen has been locking dreamers in. We start by stealing her spare.')],
            complete:[beat('leXy','Yard clear. Stairs ahead — yes, actual stairs this time. You are welcome.')]}},
    {id:'stair-bridge',title:'Stair Bridge',kind:'reach',parTimeSec:45,
     label:'Climb the stairs — take the bridge deck',hint:'Follow the glowing route up the brass stairs (or the side ramp). Lancers hold the deck — break line of sight on their telegraph.',
     waypoint:{x:7,z:12,y:2.6,radius:4.5},checkpoint:{x:-2,z:26,y:0},
     gate:'Bridge gate drops when you hold the deck.',
     placements:[p('brass-lancer',3,8,2.6),p('brass-lancer',11,8,2.6),p('gear-rusher',7,2)],
     beats:{enter:[beat('EGO','High ground wins fights. Stairs on the route, ramp on the flank — your call.')],
            complete:[beat('leXy','Deck is ours. Hear that water? Aqueduct river below. Wade it quiet or take the planks loud.')]}},
    {id:'aqueduct-plaza',title:'Aqueduct Plaza',kind:'resonant',need:2,parTimeSec:55,
     label:'Cross the river — plaza on the beat',hint:'In the river you are covert: enemy fire hurts far less, but you move slower. Fire on the 120 BPM beat for Resonance kills.',
     waypoint:{x:-7,z:-14,y:0,radius:7},checkpoint:{x:2,z:2,y:0},
     gate:'Plaza resonance locks release on-beat — or on a full clear.',
     placements:[p('brass-lancer',-13,-18),p('gear-rusher',-1,-20),p('gear-rusher',-12,-8),p('brass-lancer',0,-26)],
     beats:{enter:[beat('leXy','The plaza runs on the beat, and so do you. Two on-beat eliminations, dreamer.')],
            complete:[beat('EGO','Locks open. Warden stairs north. It guards the key personally.')]}},
    {id:'warden-stairs',title:'Warden Stairs',kind:'clear',parTimeSec:55,
     label:'Break the Tower Warden',hint:'Kite it around the pillar — or shoot the pillar stem out and drop the whole gear on it. Kill its rushers first.',
     waypoint:{x:6,z:-40,y:3.4,radius:6},checkpoint:{x:-2,z:-26,y:0},
     gate:'The tower door unseals when its Warden falls.',
     placements:[{typeId:'tower-warden',x:6,z:-44,y:3.4,health:300},
       p('gear-rusher',0,-34),p('gear-rusher',12,-34)],
     beats:{enter:[beat('leXy','That is the Warden. Big, slow, furious, and wearing our key like a trophy.')],
            complete:[beat('EGO','Warden down. Key secured — and the tower is calling every gear it has left.')]}},
    {id:'clocktower-defense',title:'Clocktower Defense',kind:'defend',
     durationSec:45,parTimeSec:70,trickleIntervalSec:16,
     label:'Hold the Clocktower door',hint:'Stay in the door ring — the timer only runs while you hold it. Use the crates as cover between waves.',
     waypoint:{x:0,z:-64,y:0.8,radius:7},checkpoint:{x:0,z:-52,y:0},
     gate:'The door winds open over 45 seconds of held ground. Point B is through it.',
     placements:[p('brass-lancer',-10,-58),p('gear-rusher',10,-58),
       p('gear-rusher',-12,-66,0,1),p('gear-rusher',12,-66,0,1),p('brass-lancer',0,-54,0,1),
       {typeId:'tower-warden',x:0,z:-56,y:0,wave:2,health:240},p('gear-rusher',-8,-56,0,2)],
     beats:{enter:[beat('EGO','Forty-five seconds. Hold the ring, watch both flanks.'),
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
  worldId:'void',parTimeSec:260,
  start:{label:'South Edge — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Codefall Spire — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:[{x:0,z:58,y:0},{x:7,z:40,y:0},{x:7,z:36,y:0},{x:0,z:24,y:0},
    {x:-7,z:14,y:2.6},{x:-7,z:12,y:2.6},{x:0,z:0,y:0},{x:6,z:-10,y:0},
    {x:6,z:-14,y:0},{x:0,z:-26,y:0},{x:-6,z:-36,y:3.4},{x:-6,z:-40,y:3.4},
    {x:0,z:-52,y:0},{x:0,z:-64,y:0.8},{x:0,z:-68,y:0.8}],
  failState:FAIL,
  rewards:{coins:800,unlockArena:'void',unlockChapter:3},
  distinctFromArena:'Arena Void is an open ring around the spire; Codefall Run funnels 135m up the causeway — crossfire deck, shard river, brute gate, stand-in-the-ring overload.',
  sections:[
    {id:'glyph-causeway',title:'Glyph Causeway',kind:'clear',parTimeSec:45,
     label:'Push up the Glyph Causeway',hint:'Stalkers strafe wide — lead your shots. The sniper owns the long lane; monoliths are real cover now.',
     waypoint:{x:7,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'Causeway firewall drops when the lane is clear.',
     placements:[p('glyph-stalker',1,32),p('glyph-stalker',13,30),p('code-sniper',7,24)],
     beats:{enter:[beat('EGO','The Void runs at 120 BPM. So do I. So, apparently, do you.'),
                   beat('leXy','And somewhere in this static is a girl humming off-key. That is Alice, dreamer. Follow her.')],
            complete:[beat('leXy','Causeway clear. The monoliths ahead are already aiming.')]}},
    {id:'monolith-crossfire',title:'Monolith Crossfire',kind:'resonant',need:3,parTimeSec:55,
     label:'Take the deck — break the crossfire on the beat',hint:'Stairs up to the monolith deck. Snipers both ends; sprint cover to cover on their reload.',
     waypoint:{x:-7,z:12,y:2.6,radius:6},checkpoint:{x:2,z:26,y:0},
     gate:'Crossfire locks release after 3 Resonance kills — or a full clear.',
     placements:[p('code-sniper',-13,8,2.6),p('code-sniper',-1,8,2.6),
       p('glyph-stalker',-12,16),p('glyph-stalker',0,18)],
     beats:{enter:[beat('leXy','Fire when the ring turns gold. Three on-beat eliminations. Feel it, do not count it.'),
                   beat('EGO','Counting also works. I counted.')],
            complete:[beat('EGO','Crossfire broken. Her signal is stronger past the river.')]}},
    {id:'shard-river',title:'Shard River',kind:'collect',need:5,parTimeSec:55,
     label:'Gather 5 signal shards',hint:'Seven shards glow along the code river; you need five. Wade covert in the channel or dash the banks.',
     waypoint:{x:6,z:-14,y:0,radius:8},checkpoint:{x:0,z:0,y:0},
     gate:'The Null Gate reads five shards and opens.',
     pickups:[{x:-4,z:-6,y:1.2},{x:4,z:-8,y:1.2},{x:12,z:-10,y:1.2},
       {x:-8,z:-14,y:1.2},{x:6,z:-18,y:1.2},{x:14,z:-18,y:1.2},{x:0,z:-22,y:1.2}],
     placements:[p('glyph-stalker',0,-16),p('glyph-stalker',12,-14),p('code-sniper',6,-24)],
     beats:{enter:[beat('leXy','Shards of her voice, scattered in the river. Pick up five and I can stitch her back together.')],
            complete:[beat('leXy','—can anyone hear me? The Queen keeps the key to— …dreamer, that was her. North. Now.')]}},
    {id:'null-gate',title:'The Null Gate',kind:'clear',parTimeSec:50,
     label:'Bring down the Null Brute',hint:'Never trade with the Brute in the open. Dreamweave a wall (Q), or drop a crystal pillar on it.',
     waypoint:{x:-6,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-26,y:0},
     gate:'The Null Gate opens over the Brute\'s body.',
     placements:[p('null-brute',-6,-44,3.4),p('glyph-stalker',-12,-34),p('glyph-stalker',0,-34)],
     beats:{enter:[beat('leXy','That one deletes things. Walls, plans, confidence. Keep moving.')],
            complete:[beat('EGO','Null Brute down. Spire is yours to overload.')]}},
    {id:'spire-overload',title:'Spire Overload',kind:'charge',
     durationSec:25,parTimeSec:55,trickleIntervalSec:11,
     label:'Overload the Codefall Spire',hint:'Stand in the ring to charge. Stepping out pauses it — stalkers will try to push you out.',
     waypoint:{x:0,z:-64,y:0.8,radius:5.5},checkpoint:{x:0,z:-52,y:0},
     gate:'The spire door (Point B) opens at full overload.',
     placements:[p('glyph-stalker',-10,-60),p('glyph-stalker',10,-60),
       p('glyph-stalker',-8,-68,0,1),p('glyph-stalker',8,-68,0,1),
       p('code-sniper',14,-56,0,2)],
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
  worldId:'burrow',parTimeSec:270,
  start:{label:'South Trail — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Mother Mushroom — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:[{x:0,z:58,y:0},{x:-7,z:40,y:0},{x:-7,z:36,y:0},{x:0,z:24,y:0},
    {x:6,z:14,y:2.6},{x:6,z:12,y:2.6},{x:0,z:0,y:0},{x:-6,z:-10,y:0},
    {x:-6,z:-14,y:0},{x:0,z:-26,y:0},{x:7,z:-36,y:3.4},{x:7,z:-40,y:3.4},
    {x:0,z:-52,y:0},{x:0,z:-64,y:0.8},{x:0,z:-68,y:0.8}],
  failState:FAIL,
  rewards:{coins:900,unlockArena:'burrow',unlockChapter:4},
  distinctFromArena:'Arena Burrow rings the Mother Mushroom; Rootway is a 135m trail — hollow, ambush stairs, shard grove, resonance roots, Guardian at the stem.',
  sections:[
    {id:'fern-hollow',title:'Fern Hollow',kind:'clear',parTimeSec:45,
     label:'Clear the Fern Hollow',hint:'Spore Runners zigzag — scattergun country. The giant mushrooms are destructible: shoot a stem, drop the cap.',
     waypoint:{x:-7,z:36,y:0,radius:6},checkpoint:{x:0,z:52,y:0},
     gate:'Root curtain parts when the hollow is clear.',
     placements:[p('spore-runner',-13,32),p('spore-runner',-1,30),p('root-ambusher',-7,24)],
     beats:{enter:[beat('leXy','Alice ran this trail, dreamer. Small footprints, big trouble behind them.'),
                   beat('EGO','Runners first. One close blast ends the zigzag.')],
            complete:[beat('leXy','Hollow clear. Mind the root stairs ahead — they mind you.')]}},
    {id:'ambush-stairs',title:'Ambush Stairs',kind:'reach',parTimeSec:50,
     label:'Climb the root stairs',hint:'Ambushers hold still until you cross their line. Check the arches, use the logs as cover, keep climbing.',
     waypoint:{x:6,z:12,y:2.6,radius:4.5},checkpoint:{x:-2,z:26,y:0},
     trigger:{x:0,z:20,radius:7},
     gate:'The trail north opens at the top of the stairs.',
     placements:[p('root-ambusher',0,10,2.6),p('root-ambusher',12,10,2.6),p('spore-runner',6,4)],
     beats:{enter:[beat('EGO','Quiet arches. Too quiet. Weapons up.')],
            complete:[beat('leXy','Top of the stairs. The grove below is glittering — and the river runs right through it.')]}},
    {id:'shard-grove',title:'Shard Grove',kind:'collect',need:6,parTimeSec:60,
     label:'Gather 6 Dream Shards',hint:'Eight shards, six needed. Wade the river covert between banks; runners hunt collectors.',
     waypoint:{x:-6,z:-14,y:0,radius:8},checkpoint:{x:0,z:0,y:0},
     gate:'The Mother\'s root door opens for six shards.',
     pickups:[{x:-14,z:-8,y:1.2},{x:-4,z:-10,y:1.2},{x:6,z:-12,y:1.2},
       {x:-12,z:-18,y:1.2},{x:-2,z:-20,y:1.2},{x:8,z:-20,y:1.2},
       {x:-16,z:-22,y:1.2},{x:2,z:-26,y:1.2}],
     placements:[p('spore-runner',-12,-14),p('spore-runner',2,-14),p('root-ambusher',-6,-22)],
     beats:{enter:[beat('leXy','Eight glowing, six needed. Speed is a love language. Go.')],
            complete:[beat('EGO','Six shards. The spores are arranging themselves — that is a map, dreamer.')]}},
    {id:'resonance-roots',title:'Resonance Roots',kind:'resonant',need:3,parTimeSec:55,
     label:'Wake the roots on the beat',hint:'Stairs to the root deck. Three Resonance kills wake the old roots — or clear everyone.',
     waypoint:{x:7,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-26,y:0},
     gate:'Awakened roots pull the final curtain aside.',
     placements:[p('root-ambusher',1,-44,3.4),p('spore-runner',13,-36),
       p('spore-runner',1,-34),p('root-ambusher',13,-44,3.4)],
     beats:{enter:[beat('leXy','The roots remember music. Play them three notes on the beat.')],
            complete:[beat('leXy','They are awake — and pointing north. Something huge guards the Mother.')]}},
    {id:'mother-guardian',title:'The Mother Guardian',kind:'clear',parTimeSec:60,
     label:'Defeat the Mother Guardian',hint:'Use the mushroom stem as a pillar — or shoot it out from under the cap. Kill its runners first.',
     waypoint:{x:0,z:-64,y:0.8,radius:7},checkpoint:{x:0,z:-52,y:0},
     gate:'Point B — the Mother wakes when her Guardian yields.',
     placements:[{typeId:'mother-guardian',x:0,z:-68,y:0,health:420},
       p('spore-runner',-10,-60),p('spore-runner',10,-60),p('root-ambusher',-14,-66)],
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
  worldId:'wonderland',parTimeSec:285,
  start:{label:'Rabbit Hole — Point A',x:0,z:58,y:0,yaw:0,spawn:{x:0,z:55,y:0}},
  finish:{label:'Alice\'s Cage — Point B',x:0,z:-68,y:0.8,radius:4.5},
  route:[{x:0,z:58,y:0},{x:6,z:40,y:0},{x:6,z:36,y:0},{x:0,z:24,y:0},
    {x:-6,z:14,y:2.6},{x:-6,z:12,y:2.6},{x:0,z:0,y:0},{x:7,z:-10,y:0},
    {x:7,z:-14,y:0},{x:0,z:-26,y:0},{x:-7,z:-36,y:3.4},{x:-7,z:-40,y:3.4},
    {x:0,z:-52,y:0},{x:0,z:-64,y:0.8},{x:0,z:-68,y:0.8}],
  failState:FAIL,
  rewards:{coins:1200,unlockArena:'wonderland',unlockChapter:5},
  distinctFromArena:'Wonderland arena is outdoor mushroom/tea gardens around a castle; campaign leads INTO the castle where Alice cage + Red Queen finale waits.',
  sections:[
    {id:'hall-of-doors',title:'Hall of Doors',kind:'reach',parTimeSec:45,
     label:'Find the way through the Hall of Doors',hint:'Card Knights guard the checkerboard hall. The glowing door is the way — reach it.',
     waypoint:{x:6,z:36,y:0,radius:4.5},checkpoint:{x:0,z:52,y:0},
     gate:'The little door swings open — the Gearheart Key fits.',
     placements:[p('card-knight',0,32),p('card-knight',12,30),p('cheshire-drone',6,26)],
     beats:{enter:[beat('leXy','Down the rabbit hole, dreamer. Mind the doors — half of them are lying.'),
                   beat('EGO','Card Knights. Shield discipline, suit ranks. Break their line, take the glowing door.')],
            complete:[beat('leXy','Through! Alice is close — I can hear her arguing with someone royal.')]}},
    {id:'mushroom-forest',title:'Mushroom Forest',kind:'clear',parTimeSec:55,
     label:'Clear the Mushroom Forest',hint:'Stairs through the giant mushrooms. Shoot a stem and the cap falls — Cheshire drones hate that.',
     waypoint:{x:-6,z:12,y:2.6,radius:6},checkpoint:{x:2,z:26,y:0},
     gate:'The forest path opens when the grins are gone.',
     placements:[p('cheshire-drone',-12,8,2.6),p('cheshire-drone',0,8,2.6),
       p('card-knight',-6,2),p('cheshire-drone',-12,18)],
     beats:{enter:[beat('EGO','Cheshire drones blink sideways. Lead them, or drop a mushroom on the grin.')],
            complete:[beat('leXy','Forest clear. Is that… a tea party? Of course it is. Defend the table, dreamer.')]}},
    {id:'mad-tea-party',title:'Mad Tea Party',kind:'defend',
     durationSec:40,parTimeSec:65,trickleIntervalSec:15,
     label:'Defend the tea table',hint:'Hold the table ring across the river. Teacups are cover; the river is your covert flank.',
     waypoint:{x:7,z:-14,y:0,radius:7},checkpoint:{x:0,z:0,y:0},
     gate:'The Hatter\'s riddle opens the croquet gate.',
     placements:[p('card-knight',0,-20),p('cheshire-drone',14,-18),
       p('card-knight',0,-8,0,1),p('cheshire-drone',14,-10,0,1),
       p('card-knight',7,-24,0,2)],
     beats:{enter:[beat('leXy','Forty seconds, dreamer. The Hatter hides Alice\'s cage key in a riddle — keep his table standing.')],
            complete:[beat('EGO','Riddle solved: "the key is where the Queen plays." Croquet court, north.')]}},
    {id:'croquet-court',title:'Croquet Court',kind:'resonant',need:3,parTimeSec:55,
     label:'Cross the court on the beat',hint:'Stairs to the court deck. Card Knights in formation — Resonance kills break their ranks.',
     waypoint:{x:-7,z:-40,y:3.4,radius:6},checkpoint:{x:0,z:-26,y:0},
     gate:'The court gate opens for a broken formation.',
     placements:[p('card-knight',-13,-44,3.4),p('card-knight',-1,-44,3.4),
       p('cheshire-drone',-13,-34),p('card-knight',-1,-34)],
     beats:{enter:[beat('leXy','She plays croquet with flamingos and grudges. Three on-beat eliminations, break the formation.')],
            complete:[beat('EGO','Formation broken. There — the cage. And there — her.')]}},
    {id:'free-alice',title:'Free Alice',kind:'charge',
     durationSec:20,parTimeSec:65,trickleIntervalSec:12,
     label:'Inside the castle — free Alice, hold the cage ring',hint:'Stand in the ring to wind the Gearheart Key. The Red Queen will not watch quietly — use the cage bars as cover.',
     waypoint:{x:0,z:-64,y:0.8,radius:5.5},checkpoint:{x:0,z:-52,y:0},
     gate:'Point B — the cage opens. Alice walks free.',
     placements:[{typeId:'red-queen',x:0,z:-70,y:0,health:520},
       p('card-knight',-10,-60),p('card-knight',10,-60),
       p('cheshire-drone',-8,-68,0,1),p('cheshire-drone',8,-68,0,1),
       p('card-knight',0,-56,0,2)],
     beats:{enter:[beat('leXy','Alice! Hold on — dreamer, wind the key, I will keep her talking.'),
                   beat('EGO','Twenty seconds in the ring. Queen first if she closes, knights if they flank.')],
            complete:[beat('leXy','Cage open. Alice, meet the dreamer who stole a key, crossed three worlds, and never once was late.')]}},
  ],
};

export const LINEAR_LEVELS:LinearLevel[]=
  [CH1_GEARHEART_RUN,CH2_CODEFALL_RUN,CH3_ROOTWAY,CH4_WONDERLAND];
export const linearLevelByChapter=(chapter:number)=>
  LINEAR_LEVELS.find(l=>l.chapter===chapter);
export const linearLevelById=(id:string)=>LINEAR_LEVELS.find(l=>l.id===id);

/** Structural validation (tests + dev assert). Empty = valid. Guards the
 *  exact failures Chris hit: circled/short maps (route length, section
 *  spacing, strictly-north waypoints), missing stairs/elevation variety,
 *  soft-locks (collect spares, timed sections), unknown enemies. */
export function validateLinearLevel(level:LinearLevel):string[]{
  const issues:string[]=[];
  const inBounds=(x:number,z:number)=>Math.abs(x)<=20&&z>=-76&&z<=62;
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
  for(let i=1;i<level.sections.length;i++){
    const dz=level.sections[i-1]!.waypoint.z-level.sections[i]!.waypoint.z;
    if(dz<16)issues.push(`${level.id}: sections ${i-1}->${i} only ${dz}m apart`);
  }
  const elevations=new Set(level.sections.map(s=>s.waypoint.y));
  if(elevations.size<3||Math.max(...elevations)<2.5)
    issues.push(`${level.id}: needs stairs/elevation variety (max waypoint y ${Math.max(...elevations)})`);
  const usedTypes=new Set<string>();
  for(const s of level.sections){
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
    }
    if(s.beats.enter.length===0)
      issues.push(`${level.id}/${s.id}: missing enter story beat`);
  }
  const defined=enemyTypesForLevel(level.id);
  if(defined.length!==3)
    issues.push(`${level.id}: must define exactly 3 enemy types, has ${defined.length}`);
  for(const t of defined)
    if(!usedTypes.has(t.id))
      issues.push(`${level.id}: enemy type ${t.id} defined but never placed`);
  const first=level.route[0]!,last=level.route[level.route.length-1]!;
  if(Math.hypot(first.x-level.start.x,first.z-level.start.z)>4)
    issues.push(`${level.id}: route does not start at Point A`);
  if(Math.hypot(last.x-level.finish.x,last.z-level.finish.z)>4)
    issues.push(`${level.id}: route does not end at Point B`);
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
      kind:s.kind==='resonant'?'resonant':s.kind==='reach'?'reach':'clear',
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
