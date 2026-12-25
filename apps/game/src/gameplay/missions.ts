/** 0.17 campaign mission layer (pure TS, no Three/DOM): every linear
 *  section and monument phase gets its OWN mission verb + themed puzzle
 *  instead of the old uniform clear/monument/clear/finale template, plus
 *  two secret paths per chapter with a one-time cache ("unlockable")
 *  at the end. This module is the single source of truth for:
 *   - section/phase mission taxonomy (director kinds live in levels.ts;
 *     `kind` here is the player-facing verb the data must match),
 *   - shootable puzzle targets for 'sequence' / 'destroy' sections
 *     (map.ts builds them, Game.ts feeds hits to MissionTracker),
 *   - secret-path geometry anchors (map.ts builds side doors, diagonal
 *     ledges, jump stacks and puzzle doors from these coordinates).
 *  It imports nothing, so worlds/linear/* and gameplay/Game.ts can both
 *  depend on it without a cycle. Cross-checks against the real level
 *  data (placements, waves, gates) live in missions.test.ts. */

export type MissionKind=
  |'wave-elimination'  // clear, but >=3 trickle waves, >=8 enemies
  |'boss-duel'         // clear centred on one brute/boss (+ adds)
  |'hold-ring'         // defend
  |'charge-ring'       // charge
  |'resonant-kills'    // resonant
  |'shard-collect'     // collect
  |'reach-exit'        // reach
  |'destroy-targets'   // destroy: shoot N themed targets, any order
  |'sequence-puzzle'   // sequence: shoot N targets in the taught order
  |'door-riddle'       // riddle: sequence doors, wrong door = ambush
  |'seam-untie'        // untie: hold seam ring, then boss clear
  |'monument-composite';

/** Director section kind each mission verb must be wired to. */
export const MISSION_DIRECTOR_KIND:Record<MissionKind,string>={
  'wave-elimination':'clear','boss-duel':'clear','hold-ring':'defend',
  'charge-ring':'charge','resonant-kills':'resonant',
  'shard-collect':'collect','reach-exit':'reach',
  'destroy-targets':'destroy','sequence-puzzle':'sequence',
  'door-riddle':'riddle','seam-untie':'untie',
  'monument-composite':'monument',
};

export interface MissionTarget{
  id:string; label:string;
  x:number; z:number;
  /** Orb centre height (pedestal top + orb). Sequence order is taught
   *  by height/position in the section hint; map.ts highlights the
   *  next target by scaling it up. */
  y:number;
}
export interface SectionMission{
  levelId:string; sectionId:string;
  kind:MissionKind;
  /** Unique player-facing mission title (never repeated campaign-wide). */
  title:string;
  /** The themed puzzle/mechanic that makes this section itself. */
  puzzle:string;
  /** Destructible / utilizable environment assets fielded here. */
  envAssets:string[];
  /** Shootable targets for destroy/sequence sections, in order. */
  targets?:MissionTarget[];
  /** Secret path anchored in this section, if any. */
  secretId?:string;
}
export interface PhaseMission{
  levelId:string; sectionId:string; phaseId:string;
  title:string; puzzle:string;
}

const m=(levelId:string,sectionId:string,kind:MissionKind,title:string,
  puzzle:string,envAssets:string[],
  extra:Partial<SectionMission>={}):SectionMission=>
  ({levelId,sectionId,kind,title,puzzle,envAssets,...extra});
const t=(id:string,label:string,x:number,z:number,y:number):MissionTarget=>
  ({id,label,x,z,y});

export const SECTION_MISSIONS:SectionMission[]=[
  // --- Ch.1 Gearheart Run (clock) ---
  m('ch1-gearheart-run','gear-yard','wave-elimination',
    'Three Tolls of the Yard Bell',
    'The yard portcullis winds in thirds: each cleared wave tolls it one third open. Rushers flank through the side door between tolls.',
    ['gear pillar (shoot stem, cap falls)','chain barrels','side door','bounce pad'],
    {secretId:'ch1-yard-cache'}),
  m('ch1-gearheart-run','gearheart-clocktower','monument-composite',
    'Wind the Tower From Inside',
    'Gear-lane sweeps on the beat, gear lift + pendulum bridge, then strike the bell on the beat three times.',
    ['gear-tooth lane hazards','moving gear lift','pendulum bridge','shootable bell']),
  m('ch1-gearheart-run','warden-stairs','boss-duel',
    'Drop the Gear on the Warden',
    'Kite the Tower Warden around the destructible gear pillar — or shoot its stem out and drop the gear on it. Rusher adds trickle in.',
    ['gear pillar','hanging crate + switch','jump stack','diagonal secret ledge'],
    {secretId:'ch1-warden-rest'}),
  m('ch1-gearheart-run','crooked-gearworks','wave-elimination',
    'The Queen\'s Shadow on the Rim',
    'Three Gearworks waves among the checkpoint shrines, then the authored north-rim route west under the Queen effigy — foreshadow, not the boss.',
    ['east side gate','checkpoint shrines','north-rim route','Queen effigy']),
  m('ch1-gearheart-run','clocktower-defense','hold-ring',
    'Hold the Door Ring',
    'The door only winds while you stand in its ring; waves probe both flanks and the diagonal wall-ledge.',
    ['shootable cover','diagonal wall-ledge','bounce pad']),
  // --- Ch.2 Codefall Run (void) ---
  m('ch2-codefall-run','glyph-causeway','sequence-puzzle',
    'Read the Glyphs Low to High',
    'Three glyph pylons guard the firewall. Shoot them in rising order — low, mid, high — while stalkers strafe the lane. Wrong order does not count.',
    ['glyph pylons (sequence targets)','chain barrels','puzzle door (shootable cover)','bounce pad'],
    {secretId:'ch2-causeway-vault',
     targets:[t('ch2-glyph-low','LOW GLYPH',0,40,1.2),
       t('ch2-glyph-mid','MID GLYPH',7,37.5,2.2),
       t('ch2-glyph-high','HIGH GLYPH',12.5,38.5,3.2)]}),
  m('ch2-codefall-run','codefall-lake-waterfall','monument-composite',
    'Swim the Signal, Climb the Falls',
    'Covert-submerge the code lake for signal shards, climb de-rezzing platforms on the beat, hold the summit pylon.',
    ['covert water volume','de-rez moving platforms','summit pylon ring']),
  m('ch2-codefall-run','null-gate','boss-duel',
    'Delete the Deleter',
    'Null Brute on the deck with stalker reinforcements trickling up the jump stack side. Use cover/dash or drop the crystal pillar.',
    ['crystal pillar','hanging crate + switch','jump stack','vertical secret ledge'],
    {secretId:'ch2-null-cache'}),
  m('ch2-codefall-run','spire-overload','charge-ring',
    'Overload While They Push',
    'Stand in the spire ring to charge; stalkers climb to push you out and a sniper repositions to the diagonal ledge side.',
    ['shootable cover','diagonal wall-ledge','bounce pad']),
  // --- Ch.3 Rootway (burrow) ---
  m('ch3-rootway','fern-hollow','shard-collect',
    'Gather the Spore-Light',
    'Four spore-light shards (six glow, two spare) are scattered through the fern hollow and flank lane. Runners harass the gathering; the root curtain parts for light, not kills.',
    ['giant mushroom (shoot stem, cap falls)','chain barrels','side door','bounce pad'],
    {secretId:'ch3-fern-cache'}),
  m('ch3-rootway','hollow-elder','monument-composite',
    'Wake the Elder',
    'Clear the root cathedral, spiral the trunk or ride spore geysers, cross branch bridges, defend the heart-spore.',
    ['spore geyser lifts','destructible leaf cover','branch bridges','heart-spore ring']),
  m('ch3-rootway','resonance-roots','resonant-kills',
    'Play the Roots Three Notes',
    'Three on-beat Resonance kills wake the roots (full clear also works — no soft-lock).',
    ['mushroom pillar','hanging crate + switch','jump stack','diagonal secret ledge'],
    {secretId:'ch3-root-cache'}),
  m('ch3-rootway','mother-guardian','boss-duel',
    'Yield, Guardian',
    'Mother Guardian with runner waves trickling in; shoot the mushroom stem out from under its cap.',
    ['mushroom pillar','shootable cover','diagonal wall-ledge','bounce pad']),
  // --- Ch.4 Wonderland ---
  m('ch4-wonderland','hall-of-doors','door-riddle',
    'The Door That Isn\'t Lying',
    'Three lying doors on the checkerboard: shoot MOON, KEY, GRIN in order. Wrong door springs a Cheshire ambush; knights/teapot/Cheshires are pressure, not the lock.',
    ['riddle door nodes (sequence targets)','mushroom pillar','chain barrels','bounce pad'],
    {secretId:'ch4-hall-cache',
     targets:[t('ch4-door-moon','MOON DOOR',4,43,1.7),
       t('ch4-door-key','KEY DOOR',12,41.5,1.7),
       t('ch4-door-grin','GRIN DOOR',19,43,1.7)]}),
  m('ch4-wonderland','mushroom-forest','wave-elimination',
    'Grins in Three Waves',
    'Cheshire waves blink in over the deck while knights climb the stairs; drop mushroom caps on the grins between waves.',
    ['mushroom pillar','crystal + switch','side door']),
  m('ch4-wonderland','mad-tea-party','hold-ring',
    'Keep the Table Standing',
    'Hold the tea-table ring against the Mad Hatter; the river is a covert flank and the wall-ledge overlooks the table.',
    ['teacup cover','shootable cover','jump stack','vertical secret ledge','bounce pad'],
    {secretId:'ch4-tea-cache'}),
  m('ch4-wonderland','red-queen-castle','monument-composite',
    'Storm the Castle, Free Alice',
    'Winch the drawbridge (or swim the tea-moat), break the courtyard formation, wind the key in the cage ring while the Queen phases.',
    ['covert tea-moat','drawbridge winch ring','hedge cover','boss-gated cage ring']),
  // --- Ch.5 Loom of Echoes (weave) ---
  m('ch5-loom-of-echoes','atelier-gardens','destroy-targets',
    'Silence the Garden Statues',
    'Three echo statues in the gardens replay frozen dreamers and hold the gate shut. Shatter all three, any order, under wraith fire.',
    ['echo statues (destroy targets)','spool pillar','chain barrels','side door','bounce pad'],
    {secretId:'ch5-atelier-cache',
     targets:[t('ch5-statue-west','WEST STATUE',-2,39,1.6),
       t('ch5-statue-heart','HEART STATUE',6,34.5,2.4),
       t('ch5-statue-east','EAST STATUE',12,38,1.6)]}),
  m('ch5-loom-of-echoes','loom-of-echoes','monument-composite',
    'Weave, Ride, Shatter',
    'Dreamweave a crossing for anchor shards, ride the shuttle through the warp curtain, shatter the echo statues.',
    ['thread-bridge crossing','shuttle moving platform','echo statues']),
  m('ch5-loom-of-echoes','echo-gallery','wave-elimination',
    'The Gallery Wakes in Waves',
    'Wraith/archer waves and a second Spool Golem roll the gallery deck; use cover to break their lanes between waves.',
    ['spool pillar','hanging crate + switch','jump stack','puzzle door (shootable cover)'],
    {secretId:'ch5-gallery-vault'}),
  m('ch5-loom-of-echoes','loom-heart','hold-ring',
    'Hold the Weave',
    'Defend the heart ring while leXy re-spins Alice\'s thread; the diagonal ledge is the archer perch to deny them.',
    ['shootable cover','diagonal wall-ledge','bounce pad']),
  // --- Ch.6 Black Door (monolith) ---
  m('ch6-black-door','shattered-approach','sequence-puzzle',
    'Untie the Seam Low to High',
    'Three seam crystals stitch the approach shut. Shatter them in rising order — low, mid, high — while shard bats dive. Wrong order does not count.',
    ['seam crystals (sequence targets)','crystal pillar','chain barrels','diagonal secret ledge','bounce pad'],
    {secretId:'ch6-approach-cache',
     targets:[t('ch6-seam-low','LOW SEAM',-3,39,1.0),
       t('ch6-seam-mid','MID SEAM',6,37,2.0),
       t('ch6-seam-high','HIGH SEAM',12,38.5,3.0)]}),
  m('ch6-black-door','black-door-climb','monument-composite',
    'Climb the Door\'s Face',
    'Gravity-pulse shard platforms, three seal crystals, threshold guardians under the seam beam.',
    ['gravity columns','seal crystals','shard platforms']),
  m('ch6-black-door','broken-ring','boss-duel',
    'Break the Husk on the Ring',
    'Husk Brute guards the ring deck; shard-bat adds trickle over the jump stack. Its ember core is the weak point.',
    ['crystal pillar','hanging crate + switch','jump stack','side door'],
    {secretId:'ch6-ring-cache'}),
  m('ch6-black-door','monolith-warden','seam-untie',
    'Untie the Lock',
    'Hold the seam ring 12s under the Warden\'s hunt to untie the Door, then kill him core-exposed: summons at 66%/33%, nova charge, seam sweep.',
    ['seam ring (untie channel)','shootable cover','diagonal wall-ledge','bounce pad']),
];

const ph=(levelId:string,sectionId:string,phaseId:string,title:string,
  puzzle:string):PhaseMission=>({levelId,sectionId,phaseId,title,puzzle});
export const PHASE_MISSIONS:PhaseMission[]=[
  ph('ch1-gearheart-run','gearheart-clocktower','gear-hall',
    'Cross Between Sweeps','Gear-tooth lanes sweep the hall sides on the bar; great gears are moving cover.'),
  ph('ch1-gearheart-run','gearheart-clocktower','gear-lift-climb',
    'Ride the Ribs','Gear lift to the balcony, pendulum bridge north, second lift to the bell chamber.'),
  ph('ch1-gearheart-run','gearheart-clocktower','bell-chamber',
    'Three Strikes on the Beat','Shoot the great bell only when the ring turns gold; each strike winds the gate a third.'),
  ph('ch2-codefall-run','codefall-lake-waterfall','code-lake',
    'Hidden in the Code','Submerge covert (integrity drains) or take the exposed causeways; gather 5 of 7 shards.'),
  ph('ch2-codefall-run','codefall-lake-waterfall','waterfall-climb',
    'Climb the Falling Code','De-rez platforms flicker before vanishing on the beat; the lake catches every fall.'),
  ph('ch2-codefall-run','codefall-lake-waterfall','summit-pylon',
    'Part the Falls','Hold the pylon ring 15s while stalkers climb to push you out.'),
  ph('ch3-rootway','hollow-elder','root-cathedral',
    'Check Every Arch','Ambushers hold the hollow knots until you cross their line.'),
  ph('ch3-rootway','hollow-elder','canopy-crossing',
    'Spiral or Geyser','Root-ramp spiral up the trunk, or ride spore geysers; leaf cover on the bridges is shootable.'),
  ph('ch3-rootway','hollow-elder','heart-spore',
    'Wake the Heart','Hold the heart ring 40s; stepping out pauses the waking, never resets it.'),
  ph('ch4-wonderland','red-queen-castle','drawbridge',
    'Winch or Swim','Hold the winch ring under rampart volleys, or swim the covert tea-moat.'),
  ph('ch4-wonderland','red-queen-castle','courtyard',
    'Break the Formation','Shield ranks in hedge lanes; Resonance kills and turret stairs flank them.'),
  ph('ch4-wonderland','red-queen-castle','great-hall',
    'Wind the Key, Drop the Queen','Cage ring charge only counts once the phased Queen falls.'),
  ph('ch5-loom-of-echoes','loom-of-echoes','weave-crossing',
    'Build Your Own Bridge','Gather 3 of 5 anchor shards; Cross the chasm on thread bridges.'),
  ph('ch5-loom-of-echoes','loom-of-echoes','shuttle-ride',
    'Through the Warp Curtain','Ride the shuttle north between the thread-saws; stay centred.'),
  ph('ch5-loom-of-echoes','loom-of-echoes','echo-statues',
    'Disperse the Echoes','Shatter 3 frozen-dreamer statues blocking the heart deck.'),
  ph('ch6-black-door','black-door-climb','shard-climb',
    'Ride the Embers Up','Gravity columns flip on the bar — rising embers lift, falling embers wait.'),
  ph('ch6-black-door','black-door-climb','seal-crystals',
    'Widen the Seam','Shatter 3 gold-sealed crystals ringing the summit.'),
  ph('ch6-black-door','black-door-climb','threshold',
    'Cross Between Sweeps','Seam beam sweeps the centre lane; acolytes and bats hold the ring.'),
];

export type SecretEntrance='side-door'|'puzzle-door'|'diagonal-ledge'
  |'vertical-ledge';
export interface SecretPath{
  id:string; levelId:string; sectionId:string;
  name:string; entrance:SecretEntrance;
  /** Where the player leaves the spine/lane (door gap or first step). */
  entrancePos:{x:number;z:number};
  /** Cache pickup position; y is the ledge height (0 = ground lane). */
  reward:{x:number;z:number;y:number};
  /** One-time cache granted on pickup. Honest scope: a consumable
   *  cache + discovery toast, NOT a persistent save unlock (save/UI
   *  are owned by another workstream this pass). */
  unlockable:{kind:'health'|'ammo'|'matter';name:string;amount:number};
  hint:string;
}
const sec=(id:string,levelId:string,sectionId:string,name:string,
  entrance:SecretEntrance,entrancePos:{x:number;z:number},
  reward:{x:number;z:number;y:number},
  unlockable:SecretPath['unlockable'],hint:string):SecretPath=>
  ({id,levelId,sectionId,name,entrance,entrancePos,reward,unlockable,hint});

/** Two per chapter: one anchored in the opener, one in the
 *  post-monument section. Coordinates are inside that section's zone
 *  (south of its divider gate) and in/on the flank lane the map builds
 *  opposite the section waypoint — validated in missions.test.ts. */
export const SECRET_PATHS:SecretPath[]=[
  sec('ch1-yard-cache','ch1-gearheart-run','gear-yard','Yard Side-Door Cache',
    'side-door',{x:11,z:36.5},{x:18.4,z:35.5,y:0},
    {kind:'matter',name:'Gearheart Matter Cache',amount:100},
    'A side door in the yard partition, east lane behind the gear arch.'),
  sec('ch1-warden-rest','ch1-gearheart-run','warden-stairs','Warden\'s Rest Ledge',
    'diagonal-ledge',{x:-18.8,z:-35.5},{x:-18.8,z:-40.5,y:2.6},
    {kind:'health',name:'Warden\'s Rest Cache',amount:100},
    'Diagonal steps hug the west wall up to a rest ledge over the lane.'),
  sec('ch2-causeway-vault','ch2-codefall-run','glyph-causeway','Causeway Puzzle Vault',
    'puzzle-door',{x:-11,z:36.5},{x:-18.4,z:35.5,y:0},
    {kind:'ammo',name:'Codefall Ammo Vault',amount:1},
    'The west partition door is shootable cover — shred it to slip through.'),
  sec('ch2-null-cache','ch2-codefall-run','null-gate','Null Gate Overlook',
    'vertical-ledge',{x:18.8,z:-35.5},{x:18.8,z:-40.5,y:2.6},
    {kind:'matter',name:'Null Matter Cache',amount:100},
    'Jump the wall steps east of the Null deck to the overlook ledge.'),
  sec('ch3-fern-cache','ch3-rootway','fern-hollow','Fern Side-Door Cache',
    'side-door',{x:11,z:36.5},{x:18.4,z:35.5,y:0},
    {kind:'health',name:'Fernheart Cache',amount:100},
    'East partition side door, behind the root arch in the flank lane.'),
  sec('ch3-root-cache','ch3-rootway','resonance-roots','Root Diagonal Ledge',
    'diagonal-ledge',{x:-18.8,z:-35.5},{x:-18.8,z:-40.5,y:2.6},
    {kind:'matter',name:'Resonance Matter Cache',amount:100},
    'Diagonal wall steps west of the root deck, above the lane.'),
  sec('ch4-hall-cache','ch4-wonderland','hall-of-doors','The Lying Door Vault',
    'puzzle-door',{x:-11,z:40},{x:-18.4,z:44,y:0},
    {kind:'ammo',name:'Card Guard Ammo Vault',amount:1},
    'One hall door is only painted cover — shoot it open, west lane.'),
  sec('ch4-tea-cache','ch4-wonderland','mad-tea-party','Tea Table Overlook',
    'vertical-ledge',{x:-18.8,z:2},{x:-18.8,z:-3,y:2.6},
    {kind:'health',name:'Hatter\'s Reserve Cache',amount:100},
    'Wall steps over the river bank west of the table to the overlook.'),
  sec('ch5-atelier-cache','ch5-loom-of-echoes','atelier-gardens','Atelier Side-Door Cache',
    'side-door',{x:-11,z:36.5},{x:-18.4,z:35.5,y:0},
    {kind:'matter',name:'Atelier Matter Cache',amount:100},
    'West partition side door behind the garden banner.'),
  sec('ch5-gallery-vault','ch5-loom-of-echoes','echo-gallery','Gallery Puzzle Vault',
    'puzzle-door',{x:11,z:-39.5},{x:18.4,z:-40.5,y:0},
    {kind:'ammo',name:'Echo Gallery Ammo Vault',amount:1},
    'East partition door is shootable cover beside the gallery deck.'),
  sec('ch6-approach-cache','ch6-black-door','shattered-approach','Approach Diagonal Ledge',
    'diagonal-ledge',{x:-18.8,z:40.5},{x:-18.8,z:35.5,y:2.6},
    {kind:'health',name:'Shattered Approach Cache',amount:100},
    'Diagonal wall steps west of the approach, above the shard field.'),
  sec('ch6-ring-cache','ch6-black-door','broken-ring','Broken Ring Side-Door Cache',
    'side-door',{x:11,z:-39.5},{x:18.4,z:-40.5,y:0},
    {kind:'matter',name:'Broken Ring Matter Cache',amount:100},
    'East partition side door beside the ring deck.'),
];

export const missionFor=(levelId:string,sectionId:string)=>
  SECTION_MISSIONS.find(mn=>mn.levelId===levelId&&mn.sectionId===sectionId);
export const secretsForLevel=(levelId:string)=>
  SECRET_PATHS.filter(s=>s.levelId===levelId);
export const secretForSection=(levelId:string,sectionId:string)=>
  SECRET_PATHS.find(s=>s.levelId===levelId&&s.sectionId===sectionId);
export const secretPickupId=(secretId:string)=>`secret-${secretId}`;
export const secretByPickupId=(pickupId:string)=>
  SECRET_PATHS.find(s=>secretPickupId(s.id)===pickupId);

/** Ordered-target puzzle state for one section. Game feeds every
 *  mission-target hit; only the next target in order counts, wrong
 *  targets are rejected (not spent) so the puzzle can never soft-lock
 *  or be brute-forced by shooting everything. Destroy sections use
 *  the same tracker with `ordered=false` (any order counts). */
export class MissionTracker{
  private targets:MissionTarget[]=[];
  private hitIds=new Set<string>();
  private ordered=true;
  reset(targets:MissionTarget[]=[],ordered=true){
    this.targets=[...targets];this.hitIds.clear();this.ordered=ordered;
  }
  get total(){return this.targets.length}
  get hits(){return this.hitIds.size}
  get complete(){return this.total>0&&this.hits>=this.total}
  get next():MissionTarget|null{
    if(!this.ordered)
      return this.targets.find(tg=>!this.hitIds.has(tg.id))??null;
    return this.targets[this.hits]??null;
  }
  recordHit(id:string):{accepted:boolean;complete:boolean;
      nextLabel:string|null}{
    const target=this.targets.find(tg=>tg.id===id);
    if(!target||this.hitIds.has(id))
      return{accepted:false,complete:this.complete,
        nextLabel:this.next?.label??null};
    if(this.ordered&&this.next?.id!==id)
      return{accepted:false,complete:false,
        nextLabel:this.next?.label??null};
    this.hitIds.add(id);
    return{accepted:true,complete:this.complete,
      nextLabel:this.next?.label??null};
  }
  progressLabel():string{
    if(this.total===0)return'';
    const verb=this.ordered?'SEQUENCE':'TARGETS';
    return`${verb} ${this.hits} / ${this.total}`;
  }
}
