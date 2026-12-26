/** 0.24.14 schematic overlay — Chris's two design sheets (isometric
 *  campaign/BR sheet + top-down editor blockouts, Dec 25) reconciled
 *  with the shipped linear levels.
 *
 *  The sheets describe every chapter as 4 sections (SEC-1..SEC-4),
 *  an 8-minute pace target, 4 tasks, one unlockable and one boss.
 *  The shipped game already implements most verbs (bell strikes,
 *  glyph sequence, lake shards, drawbridge winch, shuttle ride,
 *  gravity climb…), but its sectioning differs where authored
 *  placement wins: Ch.1 has 5 director sections (Chris's exact
 *  Gearheart district + Crooked Gearworks + door defense) and
 *  Ch.2/3/5/6 fold two schematic sections into one monument section
 *  with ordered phases. This module is the explicit mapping —
 *  each SEC points at the real director section (+ phase) that
 *  plays it — so HUD/menu/docs/tests all read the same canon
 *  instead of the sheets living only as images. Authored placement
 *  (Ch.1 district, Ch.4 west wing) is NOT moved; the 0.24.16
 *  geometry rebuild (geometry.ts) reshaped footprints/routes/
 *  walls/bridges around those anchors to match the sheets.
 *
 *  Unlockables are movement relics. 0.24.15: granted mid-chapter at
 *  the SEC-2 shrine (unlockable.grant), taught immediately, required
 *  in SEC-3/4 with a slower no-relic route at every gate, saved the
 *  moment they are picked up; completion derivation stays as the
 *  old-save migration. Verbs are real targeted tools riding the
 *  existing dash/jump inputs (Halo mapping untouched): grapple/hook
 *  pull to glowing anchors, blink teleports, glitch dash i-frames,
 *  glide rides updrafts, gravity boots wall-run. Where a relic is
 *  still partly a modifier, its effect text says so honestly. */

export interface SchematicSection{
  /** 'SEC-1' .. 'SEC-4' exactly as sheet 2 labels them. */
  id:string;
  /** Sheet section name, e.g. 'Gear Yard', 'Pendulum Bridge'. */
  name:string;
  /** The sheet task played in this section (Tasks & Flow 1..4). */
  task:string;
  /** Named landmarks from the sheets that exist (or are signposted)
   *  in this stretch of the shipped map. */
  landmarks:string[];
  /** Enemy flavour the sheets call for here. */
  enemies:string;
  /** Director section that plays this SEC, + monument phase if the
   *  SEC is one phase of a composite monument section. */
  mapsTo:{sectionId:string;phaseId?:string};
}
export interface RelicGrant{
  /** Director section (+ monument phase) whose SEC-2 shrine grants it. */
  sectionId:string; phaseId?:string;
  /** Shrine name shown on the signpost/HUD teach toast. */
  label:string;
  /** Teach beat right after pickup (safe practice before any gate). */
  teach:string;
  /** Where SEC-3/4 require it. */
  require:string;
  /** Slower no-relic route at every required gate (anti-soft-lock). */
  fallback:string;
  /** Shrine standing position (walk-over grant radius in Game). */
  shrine:{x:number;y:number;z:number};
}
export interface SchematicUnlockable{
  id:string; name:string;
  /** Sheet category: relic / ability / movement / teleport / upgrade. */
  kind:string;
  /** What it actually does in game (honest verb + modifier labels). */
  effect:string;
  grant:RelicGrant;
}
/** Glowing traversal anchors placed SEC-3/4 (map.ts builds them,
 *  Game feeds them to applyRelicMovement). */
export interface RelicAnchor{
  id:string;
  kind:'grapple'|'hook'|'updraft'|'wallrun'|'blink-gap'|'flicker-gate';
  x:number;y:number;z:number;label:string;
}
export interface LevelSchematic{
  /** 8-minute pace target from both sheets. */
  paceTargetSec:480;
  sections:[SchematicSection,SchematicSection,SchematicSection,SchematicSection];
  boss:{name:string;typeId:string};
  unlockable:SchematicUnlockable;
}

const sec=(n:number,name:string,task:string,landmarks:string[],
  enemies:string,sectionId:string,phaseId?:string):SchematicSection=>({
  id:`SEC-${n}`,name,task,landmarks,enemies,
  mapsTo:phaseId?{sectionId,phaseId}:{sectionId}});

export const SCHEMATIC_BY_CHAPTER:Record<number,LevelSchematic>={
  1:{paceTargetSec:480,
    boss:{name:'Tower Warden',typeId:'tower-warden'},
    unlockable:{id:'clockwork-grapple',name:'Clockwork Grapple',kind:'relic',
      effect:'Air-dash toward a glowing grapple anchor and the winch pulls you to it; plain air-dash still lifts.',
      grant:{sectionId:'gearheart-clocktower',phaseId:'gear-lift-climb',
        label:'Clocktower Lift shrine',
        teach:'Air-dash at the glowing anchor over the lift shaft — the winch does the rest.',
        require:'Pendulum Bridge gap + bell-chamber rafters (SEC-3/4 anchors).',
        fallback:'The pendulum bridge and lifts cross without it, slower.',
        shrine:{x:3.5,y:0,z:10}}},
    sections:[
      sec(1,'Gear Yard','Clear Gear Yard & lower the portcullis',
        ['Gear Yard','Checkpoint Shrines','South Gate'],
        'Brass Lancers & Gear Rushers','gear-yard'),
      sec(2,'Clocktower Lift','Ride the Clocktower Lift',
        ['Gear Lift','Gear Hall','Clocktower Core'],
        'Brass Lancers & Gear Rushers',
        'gearheart-clocktower','gear-lift-climb'),
      sec(3,'Pendulum Bridge','Cross the Pendulum Bridge',
        ['Pendulum Bridge','Werdalrien Stairs'],
        'Balcony Brass Lancers','gearheart-clocktower','gear-lift-climb'),
      sec(4,'Bell Chamber',
        'Strike the Great Bell 3x to stun the Tower Warden, take the Gearheart Key',
        ['Bell Chamber','Great Bell','Gearheart Clocktower'],
        'Boss: Tower Warden (warden stairs, after the bell)',
        'gearheart-clocktower','bell-chamber'),
    ]},
  2:{paceTargetSec:480,
    boss:{name:'Null Brute',typeId:'null-brute'},
    unlockable:{id:'glitch-dash',name:'Glitch Dash',kind:'ability',
      effect:'Dash recharges in 900ms and you are untouchable mid-dash — flicker gates only let a dash through clean.',
      grant:{sectionId:'codefall-lake-waterfall',phaseId:'waterfall-climb',
        label:'Codefall Lake exit shrine',
        teach:'Dash through the flicker curtain on the climb — walking it stings.',
        require:'De-rez flicker gate + Null Brute nova dodge (SEC-3/4).',
        fallback:'The side platforms climb around the curtain; cover dodges the nova.',
        shrine:{x:3.5,y:0,z:2}}},
    sections:[
      sec(1,'Glyph Causeway','Shoot Glyph Pylons Low → Mid → High',
        ['Glyph Causeway','Glyph Pylons','Flickering Neon'],
        'Snipers & Stalkers','glyph-causeway'),
      sec(2,'Codefall Lake','Collect 5 Signal Shards in the lake (7 glow)',
        ['Codefall Lake','7 Signal Shards'],
        'Glyph Stalkers & Code Snipers',
        'codefall-lake-waterfall','code-lake'),
      sec(3,'De-Rez Waterfall Climb',
        'Climb de-rez platforms up the waterfall on the beat',
        ['Matrix Waterfall of Code','De-Rez Cliffs','Disappearing Platforms'],
        'Code Snipers on the ledges',
        'codefall-lake-waterfall','waterfall-climb'),
      sec(4,'Summit Spire','Overload the Spire & defeat the Null Brute',
        ['Summit Spire','Null Gate'],
        'Boss: Null Brute (Null Gate, before the overload)',
        'spire-overload'),
    ]},
  3:{paceTargetSec:480,
    boss:{name:'Mother Guardian',typeId:'mother-guardian'},
    unlockable:{id:'spore-glide',name:'Spore Glide',kind:'movement',
      effect:'Hold jump while falling to glide; spore updraft columns lift a gliding player.',
      grant:{sectionId:'hollow-elder',phaseId:'canopy-crossing',
        label:'Hollow Elder ramp shrine',
        teach:'Jump off the ramp and hold jump — ride the spore column up.',
        require:'Canopy gaps + Mother Grove ring shortcut (SEC-3/4).',
        fallback:'Branch bridges cross every gap on foot.',
        shrine:{x:3.5,y:0,z:19}}},
    sections:[
      sec(1,'Fern Hollow','Harvest 4 Spore-Light Shards',
        ['Fern Hollow','Spore-Light Shards'],
        'Spore Runners & Root Ambushers','fern-hollow'),
      sec(2,'Hollow Elder','Climb the spiraling Root Ramp inside the Hollow Elder',
        ['Hollow Elder Cathedral','Hollow Elder tree','Spiral Root Ramp'],
        'Root Ambusher Husks','hollow-elder','canopy-crossing'),
      sec(3,'Canopy Bridges',
        'Defend the Heart-Spore from Bark/Root Ambusher Husks',
        ['Canopy Bridges','Spore Geyser Launch Pads','Heart-Spore'],
        'Root Ambusher Husks & Spore Runners',
        'hollow-elder','heart-spore'),
      sec(4,'Mother Grove','Wake the Resonance Roots & defeat the Mother Guardian',
        ['Mother Mushroom Grove','Resonance Roots'],
        'Boss: Mother Guardian','mother-guardian'),
    ]},
  4:{paceTargetSec:480,
    boss:{name:'Red Queen',typeId:'red-queen'},
    unlockable:{id:'cheshire-blink',name:'Cheshire Blink',kind:'teleport',
      effect:'Dash is a true blink: you vanish and reappear 3.2m along it, untouchable in between.',
      grant:{sectionId:'mushroom-forest',
        label:'Mushroom Forest shrine',
        teach:'Blink the Tea River gap — or wade it covert and slow.',
        require:'Tea River flank + Queen hazard dodges (SEC-3/4).',
        fallback:'The river wade and teacup cover work without blinking.',
        shrine:{x:-19,y:2.6,z:24}}},
    sections:[
      sec(1,'Hall of Doors','Solve the door riddle on the checkerboard nodes',
        ['Hall of Doors','Checkerboard Door nodes'],
        'Card Knights, Cheshires & the Royal Teapot','hall-of-doors'),
      sec(2,'Mushroom Forest','Flank the Tea River behind giant teacup cover',
        ['Mushroom Forest','Teacup cover blocks','Tea River'],
        'Cheshires & Card Knights','mushroom-forest'),
      sec(3,'Mad Tea Party','Defend the tea table — the Hatter hides the castle road',
        ['Mad Tea Party','Mad Tea Table','Tea River flank'],
        'Mad Hatter, Card Knights & Cheshires','mad-tea-party'),
      sec(4,'Red Queen Castle',
        'Winch the drawbridge, survive the Red Queen\'s rounds & unlock Alice\'s Cage',
        ['Tea Moat Drawbridge','Drawbridge Winch','Red Queen\'s Gothic Castle','Alice\'s Cage'],
        'Boss: Red Queen & Alice\'s Cage','red-queen-castle'),
    ]},
  5:{paceTargetSec:480,
    boss:{name:'Spool Golem',typeId:'spool-golem'},
    unlockable:{id:'echo-thread-hook',name:'Echo Thread-Hook',kind:'relic',
      effect:'Air-dash toward a glowing thread anchor and the hook reels you to it; plain air-dash still pulls forward/up.',
      grant:{sectionId:'loom-of-echoes',phaseId:'weave-crossing',
        label:'Thread Bridges shrine',
        teach:'Hook the anchor over the chasm, then board the shuttle.',
        require:'Shuttle boarding gap + Loom-Heart ring anchors (SEC-3/4).',
        fallback:'The woven bridge and shuttle deck cross on foot.',
        shrine:{x:3.5,y:0,z:16}}},
    sections:[
      sec(1,'Atelier Gardens','Silence the Echo Statues',
        ['Atelier Gardens','Echo Statues'],
        'Thread Wraiths & Echo Archers','atelier-gardens'),
      sec(2,'Thread Bridges','Weave the crossing with Anchor Shards',
        ['Woven glowing thread bridges','Anchor Shards Chasm','Anchor Shards'],
        'Thread Wraiths','loom-of-echoes','weave-crossing'),
      sec(3,'Shuttle Rail','Survive the Shuttle ride across the warp curtain',
        ['Shuttle Rail','Shuttle','Warp Curtain'],
        'Thread Wraiths & Echo Archers','loom-of-echoes','shuttle-ride'),
      sec(4,'Loom-Heart','Defend the Loom-Heart during the re-spin',
        ['Loom-Heart','Loom-Heart Cathedral'],
        'Boss: Spool Golem (gallery + heart defense)','loom-heart'),
    ]},
  6:{paceTargetSec:480,
    boss:{name:'Monolith Warden',typeId:'husk-brute'},
    unlockable:{id:'gravity-boots',name:'Gravity Boots',kind:'permanent upgrade',
      effect:'Jump higher, and airborne against a glowing wall panel you wall-run (dash refreshes on the wall).',
      grant:{sectionId:'black-door-climb',phaseId:'shard-climb',
        label:'Gravity Climb base shrine',
        teach:'Run at the glowing panel and jump — the boots hold the wall.',
        require:'Broken Ring wall + seam-untie reach points (SEC-3/4).',
        fallback:'Gravity columns and stairs reach every point, slower.',
        shrine:{x:3.5,y:0,z:24}}},
    sections:[
      sec(1,'Shattered Approach','Shatter 3 Seam Crystals',
        ['Shattered Approach','Seam Crystals'],
        'Shard Bats & Monolith Acolytes','shattered-approach'),
      sec(2,'Gravity Climb','Ascend the Gravity-Pulse Columns up the Monolith face',
        ['Gravity Columns','Rising Gravity Columns','Jump up on rising Gravity Column'],
        'Shard Bats & Acolytes','black-door-climb','shard-climb'),
      sec(3,'Broken Ring','Clear the Broken Ring husks',
        ['The Broken Ring','Broken Ring cover'],
        'Shard bats & acolytes, Husk Brute','broken-ring'),
      sec(4,'The Black Door','Untie the door seams & defeat the Monolith Warden',
        ['Black Door','The Black Door Monolith'],
        'Boss: Monolith Warden','monolith-warden'),
    ]},
};

export const RELIC_IDS=Object.values(SCHEMATIC_BY_CHAPTER)
  .map(s=>s.unlockable.id);
export const relicForChapter=(chapter:number)=>
  SCHEMATIC_BY_CHAPTER[chapter]?.unlockable;
/** Relics a save owns: stored list ∪ derived from completed chapters
 *  (pre-0.24.14 saves never stored relics; completing a chapter is
 *  the grant, so derivation is the migration). */
export function ownedRelics(stored:readonly string[]|undefined,
    completedChapters:readonly number[]):string[]{
  const out=new Set<string>();
  for(const id of stored??[])if(RELIC_IDS.includes(id))out.add(id);
  for(const ch of completedChapters){
    const r=relicForChapter(ch); if(r)out.add(r.id);}
  return[...out];
}

/** Traversal anchors per chapter: one teach anchor just past the
 *  SEC-2 shrine, then SEC-3/4 required-gate anchors (each gate keeps
 *  its no-relic fallback route — see grant.fallback). Coordinates sit
 *  on/over the shipped route waypoints; authored Ch.1/Ch.4 placement
 *  is not moved for them. */
export const RELIC_ANCHORS:Record<number,RelicAnchor[]>={
  1:[
    {id:'ch1-grapple-teach',kind:'grapple',x:0,y:5,z:2,label:'Grapple anchor — lift shaft'},
    {id:'ch1-grapple-pendulum',kind:'grapple',x:0,y:7.5,z:-9,label:'Grapple anchor — Pendulum Bridge'},
    {id:'ch1-grapple-bell',kind:'grapple',x:0,y:11.5,z:-21,label:'Grapple anchor — bell rafters'},
    {id:'ch1-grapple-warden',kind:'grapple',x:6,y:7,z:-36,label:'Grapple anchor — Warden stairs'},
  ],
  2:[
    {id:'ch2-flicker-climb',kind:'flicker-gate',x:0,y:5,z:-6,label:'Flicker gate — dash through'},
    {id:'ch2-flicker-summit',kind:'flicker-gate',x:0,y:11,z:-14,label:'Flicker gate — summit'},
  ],
  3:[
    {id:'ch3-updraft-teach',kind:'updraft',x:0,y:7,z:10,label:'Spore updraft'},
    {id:'ch3-updraft-canopy',kind:'updraft',x:0,y:11,z:-6,label:'Spore updraft — canopy gap'},
    {id:'ch3-updraft-heart',kind:'updraft',x:0,y:11,z:-18,label:'Spore updraft — Heart-Spore'},
    {id:'ch3-updraft-grove',kind:'updraft',x:0,y:6,z:-58,label:'Spore updraft — Mother Grove'},
  ],
  4:[
    {id:'ch4-blink-river',kind:'blink-gap',x:7,y:1.6,z:-10,label:'Blink gap — Tea River'},
    {id:'ch4-blink-moat',kind:'blink-gap',x:0,y:1.6,z:-32,label:'Blink gap — tea moat'},
  ],
  5:[
    {id:'ch5-hook-teach',kind:'hook',x:0,y:5.5,z:8,label:'Thread anchor — chasm'},
    {id:'ch5-hook-shuttle',kind:'hook',x:0,y:8,z:-10,label:'Thread anchor — shuttle boarding'},
    {id:'ch5-hook-heart',kind:'hook',x:0,y:8,z:-19,label:'Thread anchor — Loom-Heart ring'},
    {id:'ch5-hook-gallery',kind:'hook',x:-6,y:7,z:-40,label:'Thread anchor — Echo Gallery'},
  ],
  6:[
    {id:'ch6-wall-teach',kind:'wallrun',x:5,y:2.5,z:16,label:'Gravity wall panel'},
    {id:'ch6-wall-ring',kind:'wallrun',x:-6,y:5,z:-40,label:'Gravity wall — Broken Ring'},
    {id:'ch6-wall-door',kind:'wallrun',x:0,y:4,z:-58,label:'Gravity wall — seam reach'},
  ],
};
export const relicAnchorsForChapter=(chapter:number)=>
  RELIC_ANCHORS[chapter]??[];
/** Which SEC the player is in, for HUD/menu (null = post-SEC-4 beat
 *  such as Ch.1 Crooked Gearworks / Clocktower Defense). */
export function secForDirector(chapter:number,sectionId:string,
    phaseId?:string|null):SchematicSection|null{
  const sch=SCHEMATIC_BY_CHAPTER[chapter]; if(!sch)return null;
  const exact=sch.sections.find(ss=>ss.mapsTo.sectionId===sectionId
    &&(ss.mapsTo.phaseId??null)===(phaseId??null));
  if(exact)return exact;
  // Monument phase without its own SEC (gear-hall, root-cathedral…)
  // reads as the SEC that phase leads into.
  const bySection=sch.sections.filter(
    ss=>ss.mapsTo.sectionId===sectionId);
  return bySection[0]??null;
}

export interface RelicMoveState{
  vel:{x:number;y:number;z:number};
  pos?:{x:number;y:number;z:number};
  grounded:boolean; dashMs:number; dashCooldownMs:number;
}
export interface RelicMoveOptions{
  anchors?:readonly RelicAnchor[];
  /** True only on the step the dash started (blink/i-frame edge). */
  dashStarted?:boolean;
  /** Airborne against a wall/panel (Game probes solids). */
  wallNear?:boolean;
}
export type RelicVerb='grapple'|'hook'|'blink'|'glitch-iframes'
  |'glide-updraft'|'wallrun';
/** Apply owned-relic verbs/modifiers after a sim step (local player
 *  only; MP authority untouched — co-op guests run it locally too,
 *  host enemy targeting reads replicated positions). Pure +
 *  unit-tested. jumpHeld = jump button currently held (glide).
 *  Returns verbs that fired this step for FX/i-frames in Game. */
export function applyRelicMovement(p:RelicMoveState,
    relics:readonly string[],jumpHeld:boolean,
    opts:RelicMoveOptions={}):RelicVerb[]{
  const fired:RelicVerb[]=[];
  const has=(id:string)=>relics.includes(id);
  if(has('glitch-dash')&&p.dashCooldownMs>900)p.dashCooldownMs=900;
  if(opts.dashStarted&&has('glitch-dash'))fired.push('glitch-iframes');
  if(p.dashMs>0){
    const h=Math.hypot(p.vel.x,p.vel.z);
    if(has('cheshire-blink')&&h>0.1){
      if(opts.dashStarted&&p.pos){
        // True blink: teleport 3.2m along the dash (Game resolves
        // the landing against solids right after this step).
        p.pos.x+=p.vel.x/h*3.2; p.pos.z+=p.vel.z/h*3.2;
        fired.push('blink');
      }
      if(h<20.5){const s=20.5/h; p.vel.x*=s; p.vel.z*=s;}
    }
    // Targeted grapple/hook: air-dash toward a glowing anchor in
    // range + facing cone and the winch/thread reels you to it.
    const anchorKind=has('clockwork-grapple')?'grapple'
      :has('echo-thread-hook')?'hook':null;
    let anchored=false;
    if(anchorKind&&!p.grounded&&p.pos&&opts.anchors?.length&&h>0.1){
      let best:RelicAnchor|null=null,bestD=18;
      for(const a of opts.anchors){
        if(a.kind!==anchorKind)continue;
        const dx=a.x-p.pos.x,dy=a.y-(p.pos.y+1.4),dz=a.z-p.pos.z;
        const d=Math.hypot(dx,dy,dz);
        if(d<2.2||d>bestD)continue;
        const dot=(dx*p.vel.x+dz*p.vel.z)/(Math.hypot(dx,dz)*h||1);
        if(dot<0.35)continue; // must dash roughly toward it
        best=a;bestD=d;
      }
      if(best){
        const dx=best.x-p.pos.x,dy=best.y-(p.pos.y+1.4),
          dz=best.z-p.pos.z;
        const d=Math.hypot(dx,dy,dz)||1;
        const speed=anchorKind==='grapple'?17:18;
        p.vel.x=dx/d*speed; p.vel.z=dz/d*speed;
        p.vel.y=Math.max(dy/d*speed,2.8);
        anchored=true; fired.push(anchorKind);
      }
    }
    if(!anchored&&!p.grounded&&has('clockwork-grapple'))
      p.vel.y=Math.max(p.vel.y,2.8);
    if(!anchored&&!p.grounded&&has('echo-thread-hook')){
      p.vel.y=Math.max(p.vel.y,2.0);
      const hh=Math.hypot(p.vel.x,p.vel.z);
      if(hh>0.1&&hh<18){const s=18/hh;p.vel.x*=s;p.vel.z*=s;}
    }
  }
  if(has('spore-glide')&&jumpHeld&&!p.grounded){
    if(p.vel.y<-2.2)p.vel.y=-2.2;
    if(p.pos&&opts.anchors)for(const a of opts.anchors){
      if(a.kind!=='updraft')continue;
      if(Math.hypot(a.x-p.pos.x,a.z-p.pos.z)<=3.6&&p.pos.y<a.y){
        p.vel.y=Math.max(p.vel.y,3.4);
        if(!fired.includes('glide-updraft'))fired.push('glide-updraft');
      }
    }
  }
  // Gravity Boots: a fresh jump leaves the sim at vel.y≈8.6 (pads
  // are 13.5, gravity columns cap at 7 — neither is in this band).
  if(has('gravity-boots')&&!p.grounded&&p.vel.y>7.8&&p.vel.y<9.2)
    p.vel.y=9.9;
  // Wall-run: airborne, moving, against a wall — gravity mostly
  // cancelled while speed lasts; Game refreshes the dash on it.
  if(has('gravity-boots')&&!p.grounded&&opts.wallNear
      &&Math.hypot(p.vel.x,p.vel.z)>4){
    p.vel.y=Math.max(p.vel.y,-0.6);
    fired.push('wallrun');
  }
  return fired;
}
