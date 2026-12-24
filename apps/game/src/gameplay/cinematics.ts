/** Cinematic director (Dec 16) — pure shot math + sequencing, no
 *  Three/DOM, so the camera paths are unit-tested headlessly. Game.ts
 *  owns rendering/input: while a cinematic is active it locks player
 *  input + sim, shows the third-person avatar, and asks this module
 *  for the camera pose each frame. Every shot is skippable (Enter /
 *  Space / tap / SKIP button) and eases back into the FPS eye pose.
 *
 *  Shots:
 *   - level-start: orbit around the landing showing character + map,
 *     then dolly into first person.
 *   - castle-dialogue (Ch.4): zoom toward the Red Queen's castle /
 *     Alice's cage with Queen/Alice dialogue, then return
 *     control.
 *   - landmark: one establishing spot per chapter (Matrix waterfall
 *     in Ch.2, clocktower, Mother Mushroom, tea party, Loom, Black
 *     Door) triggered by proximity, once per run. */
export interface Vec3{x:number;y:number;z:number}
export interface CinematicLine{speaker:string;line:string}
export type CinematicKind='level-start'|'castle-dialogue'|'landmark'|'tea-party';
export interface CinematicShot{
  id:string; kind:CinematicKind; title:string;
  durationSec:number;
  /** Camera path anchors (world space, resolved at trigger time). */
  focus:Vec3;          // what the camera looks at (player / landmark)
  orbitCenter:Vec3;    // orbit pivot (landing / player)
  orbitRadius:number; orbitHeight:number;
  orbitStartRad:number; orbitSweepRad:number;
  /** End pose = FPS eye (position + look target), eased in last 25%. */
  endPos:Vec3; endLook:Vec3;
  fovStart:number; fovEnd:number;
  lines:CinematicLine[];
}
export interface CameraPose{pos:Vec3;look:Vec3;fov:number; /** 0..1 */ t:number}

export const easeInOut=(t:number)=>{
  const x=Math.min(1,Math.max(0,t));
  return x<0.5?2*x*x:1-((-2*x+2)**2)/2;
};
export const smoothstep=(t:number)=>{
  const x=Math.min(1,Math.max(0,t));
  return x*x*(3-2*x);
};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const lerpVec=(a:Vec3,b:Vec3,t:number):Vec3=>({
  x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)});

/** Camera pose at `elapsedSec` into a shot. Orbit runs the whole shot;
 *  the final quarter blends position/look/FOV into the FPS end pose so
 *  control returns without a cut. */
export function cinematicPose(shot:CinematicShot,elapsedSec:number):CameraPose{
  const t=Math.min(1,Math.max(0,elapsedSec/shot.durationSec));
  const ang=shot.orbitStartRad+shot.orbitSweepRad*easeInOut(t);
  const orbitPos:Vec3={
    x:shot.orbitCenter.x+Math.sin(ang)*shot.orbitRadius,
    y:shot.orbitCenter.y+shot.orbitHeight*(1-0.35*t),
    z:shot.orbitCenter.z+Math.cos(ang)*shot.orbitRadius};
  const blend=smoothstep((t-0.72)/0.28);
  return{
    pos:lerpVec(orbitPos,shot.endPos,blend),
    look:lerpVec(shot.focus,shot.endLook,blend),
    fov:lerp(shot.fovStart,shot.fovEnd,easeInOut(t)),
    t};
}
/** Dialogue line visible at `elapsedSec` (lines split the shot evenly,
 *  first line from t=0). Null when the shot has no dialogue. */
export function cinematicLineAt(shot:CinematicShot,elapsedSec:number):
    CinematicLine|null{
  if(!shot.lines.length)return null;
  const t=Math.min(0.999,Math.max(0,elapsedSec/shot.durationSec));
  return shot.lines[Math.floor(t*shot.lines.length)]!;
}

/** Sequencer: one active shot, a played-set so triggers fire once per
 *  run, skip = finish now. Game polls `active` to lock input. */
export class CinematicDirector{
  private shot:CinematicShot|null=null;
  private elapsed=0;
  private played=new Set<string>();
  get active(){return this.shot!==null}
  get current(){return this.shot}
  get elapsedSec(){return this.elapsed}
  hasPlayed(id:string){return this.played.has(id)}
  /** Start a shot unless it already played this run. Returns started. */
  play(shot:CinematicShot):boolean{
    if(this.played.has(shot.id))return false;
    this.played.add(shot.id);
    this.shot=shot;this.elapsed=0;
    return true;
  }
  /** Advance; returns the pose, or null when finished/idle. */
  update(dtSec:number):CameraPose|null{
    if(!this.shot)return null;
    this.elapsed+=Math.max(0,dtSec);
    if(this.elapsed>=this.shot.durationSec){
      const pose=cinematicPose(this.shot,shotDuration(this.shot));
      this.shot=null;
      return pose; // final FPS pose, one last frame
    }
    return cinematicPose(this.shot,this.elapsed);
  }
  /** Skip to the end pose (still returns it once via update/skipPose). */
  skip():CameraPose|null{
    if(!this.shot)return null;
    const pose=cinematicPose(this.shot,this.shot.durationSec);
    this.shot=null;
    return pose;
  }
  line():CinematicLine|null{
    return this.shot?cinematicLineAt(this.shot,this.elapsed):null;
  }
  reset(){this.shot=null;this.elapsed=0;this.played.clear()}
}
const shotDuration=(s:CinematicShot)=>s.durationSec;

// --- shot builders -------------------------------------------------------
const eyeOf=(p:Vec3):Vec3=>({x:p.x,y:p.y+1.62,z:p.z});
const lookAhead=(p:Vec3,yaw:number):Vec3=>({
  x:p.x-Math.sin(yaw)*10,y:p.y+1.4,z:p.z-Math.cos(yaw)*10});

/** Level-start orbit: sweep ~200° around the landing at 9 m, character
 *  centre-frame with the map opening north, dolly into FPS. */
export function levelStartShot(opts:{
  chapter:number;title:string;spawn:Vec3;yaw:number;
  reducedMotion?:boolean}):CinematicShot{
  const {spawn,yaw}=opts;
  return{
    id:`level-start-ch${opts.chapter}`,kind:'level-start',
    title:opts.title,durationSec:opts.reducedMotion?2.2:4.6,
    focus:{x:spawn.x,y:spawn.y+1.2,z:spawn.z},
    orbitCenter:{...spawn},
    orbitRadius:9,orbitHeight:4.2,
    // Start south-east of the landing looking north over the map,
    // sweep around the character to behind-the-shoulder FPS.
    orbitStartRad:yaw+Math.PI+0.7,orbitSweepRad:-3.5,
    endPos:eyeOf(spawn),endLook:lookAhead(spawn,yaw),
    fovStart:58,fovEnd:78,
    lines:[{speaker:'leXy',line:`${opts.title}. Eyes up, dreamer — Point B is north.`}],
  };
}

/** Ch.4 castle zoom + Queen/Alice dialogue. Camera pushes
 *  from the player toward the castle gate, FOV narrows (zoom), focus
 *  rides up to the cage; then eases back to the player's eyes. */
export function castleDialogueShot(opts:{
  player:Vec3;yaw:number;castle:Vec3;cage:Vec3;
  reducedMotion?:boolean}):CinematicShot{
  const {player,yaw,castle,cage}=opts;
  return{
    id:'castle-queen-alice',kind:'castle-dialogue',
    title:"The Red Queen's Castle",
    durationSec:opts.reducedMotion?3:7,
    focus:{x:cage.x,y:cage.y+2.2,z:cage.z},
    // Orbit pivot between player and castle = a slow push-in arc.
    orbitCenter:{x:(player.x+castle.x)/2,y:player.y,
      z:(player.z+castle.z)/2},
    orbitRadius:Math.max(8,Math.hypot(castle.x-player.x,
      castle.z-player.z)/2),orbitHeight:5.5,
    orbitStartRad:yaw+Math.PI+0.35,orbitSweepRad:-0.7,
    endPos:eyeOf(player),endLook:lookAhead(player,yaw),
    fovStart:62,fovEnd:78,
    lines:[
      {speaker:'RED QUEEN',line:'“A guest. How… unpainted.”'},
      {speaker:'ALICE',line:'“Dreamer! The cage — the Gearheart Key fits!”'},
      {speaker:'RED QUEEN',line:'“Paint them red. All of them. Starting with you.”'},
      {speaker:'leXy',line:'Winch, courtyard, cage. You heard her, dreamer — move.'},
    ],
  };
}

export interface LandmarkSpot{
  id:string;chapter:number;title:string;
  /** Trigger centre + radius (player proximity, once per run). */
  trigger:Vec3;radius:number;
  /** Establishing focus (the landmark itself). */
  focus:Vec3;line:CinematicLine;
}
/** One landmark establishing spot per chapter. Coordinates from the
 *  linear level data / map builders (waterfall cliff z≈-9, castle
 *  gate z=-40, cage z=-72.6, clocktower bell z≈-21…). */
export const LANDMARK_SPOTS:LandmarkSpot[]=[
  {id:'landmark-clocktower',chapter:1,title:'The Gearheart Clocktower',
   trigger:{x:0,y:0,z:16},radius:9,focus:{x:0,y:8,z:-21},
   line:{speaker:'EGO',line:'The Gearheart Clocktower. The Key winds at the top.'}},
  {id:'landmark-waterfall',chapter:2,title:'The Matrix Waterfall',
   trigger:{x:0,y:0,z:14},radius:10,focus:{x:0,y:7.5,z:-9},
   line:{speaker:'leXy',line:'The Matrix Waterfall. Alice is humming in the static below.'}},
  {id:'landmark-mother-mushroom',chapter:3,title:'The Hollow Elder',
   trigger:{x:0,y:0,z:14},radius:9,focus:{x:0,y:6,z:-18},
   line:{speaker:'leXy',line:'The Hollow Elder. Mind the spores, dreamer.'}},
  {id:'landmark-tea-party',chapter:4,title:'The Mad Tea Party',
   trigger:{x:0,y:0,z:21},radius:8,focus:{x:7,y:1.5,z:7},
   line:{speaker:'EGO',line:'The Mad Tea Party. The Hatter hides the castle road in a riddle.'}},
  {id:'landmark-loom',chapter:5,title:'The Loom of Echoes',
   trigger:{x:0,y:0,z:16},radius:9,focus:{x:0,y:6,z:-10},
   line:{speaker:'leXy',line:'The Loom. Her thread is the gold one — see it fraying?'}},
  {id:'landmark-black-door',chapter:6,title:'The Black Door',
   trigger:{x:0,y:0,z:14},radius:9,focus:{x:0,y:7,z:-30},
   line:{speaker:'EGO',line:'The Black Door. Whatever knocks from inside — do not answer.'}},
];
export const landmarkForChapter=(chapter:number)=>
  LANDMARK_SPOTS.find(s=>s.chapter===chapter);
export function landmarkShot(spot:LandmarkSpot,opts:{
  player:Vec3;yaw:number;reducedMotion?:boolean}):CinematicShot{
  const {player,yaw}=opts;
  return{
    id:spot.id,kind:'landmark',title:spot.title,
    durationSec:opts.reducedMotion?2:3.8,
    focus:{...spot.focus},
    orbitCenter:{...player},
    orbitRadius:7.5,orbitHeight:3.4,
    orbitStartRad:yaw+Math.PI+0.55,orbitSweepRad:-2.2,
    endPos:eyeOf(player),endLook:lookAhead(player,yaw),
    fovStart:56,fovEnd:78,
    lines:[spot.line],
  };
}
/** Proximity check (XZ; y ignored so decks above still trigger). */
export const inLandmarkTrigger=(spot:LandmarkSpot,p:Vec3)=>
  Math.hypot(p.x-spot.trigger.x,p.z-spot.trigger.z)<=spot.radius;

/** Tea Party arrival (0.24 Chris): zoom in on Hatter + March Hare
 *  mid crazy tea party; they demand the minions attack the player. */
export function teaPartyArrivalShot(opts:{player:Vec3;yaw:number;
    reducedMotion?:boolean}):CinematicShot{
  const {player,yaw}=opts;
  return{id:'tea-party-arrival',kind:'tea-party',
    title:'The Mad Tea Party',
    durationSec:opts.reducedMotion?3:7.5,
    focus:{x:7,y:1.6,z:6},
    orbitCenter:{x:7,y:0,z:7},orbitRadius:8.5,orbitHeight:3.2,
    orbitStartRad:yaw+Math.PI+0.5,orbitSweepRad:-1.5,
    endPos:eyeOf(player),endLook:lookAhead(player,yaw),
    fovStart:42,fovEnd:78,
    lines:[
      {speaker:'MAD HATTER',line:'“No room! No room! …Unless you brought cake?”'},
      {speaker:'MARCH HARE',line:'“He brought a WEAPON to tea! Rude! Wonderful! Rude!”'},
      {speaker:'MAD HATTER',line:'“Cards! Grins! Teapot! Show our guest the door — ALL the doors!”'},
      {speaker:'leXy',line:'They are sending everyone else first, dreamer. Hold the table.'},
    ]};
}
/** Tea Party mad turn (0.24 Chris): minions defeated, Hatter+Hare
 *  lose it — mad silliness and anger, they attack themselves. */
export function teaPartyMadShot(opts:{player:Vec3;yaw:number;
    reducedMotion?:boolean}):CinematicShot{
  const {player,yaw}=opts;
  return{id:'tea-party-mad',kind:'tea-party',
    title:'The Mad Tea Party — No More Manners',
    durationSec:opts.reducedMotion?2.6:6,
    focus:{x:7,y:1.8,z:5},
    orbitCenter:{x:7,y:0,z:7},orbitRadius:7,orbitHeight:2.6,
    orbitStartRad:yaw+Math.PI-0.4,orbitSweepRad:1.3,
    endPos:eyeOf(player),endLook:lookAhead(player,yaw),
    fovStart:40,fovEnd:78,
    lines:[
      {speaker:'MARCH HARE',line:'“They broke the party! THEY BROKE THE PARTY!”'},
      {speaker:'MAD HATTER',line:'“Then we shall be the party. A very angry party.”'},
      {speaker:'MAD HATTER',line:'“Hare — hats off. Teapot — UP. Guest — RUN.”'},
    ]};
}
