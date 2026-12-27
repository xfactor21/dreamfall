/** HUD navigation helpers (0.24.20): plain-language task text, corner
 *  radar projection, and the 3D objective arrow's spring physics.
 *  Everything here is pure math (no THREE, no DOM) so it unit-tests
 *  headless; Game.ts owns the meshes and App.tsx owns the SVG.
 *
 *  Sign conventions (match Game.ts / sim):
 *  - Player yaw 0 faces -z ("north"); forward = (-sin yaw, -cos yaw),
 *    right = (cos yaw, -sin yaw). Turning right DECREASES yaw
 *    (yawToward(east) = -PI/2), so yawVel < 0 means turning right.
 *  - bearingRad in CampaignHud = atan2(-dx,-dz) - yaw: 0 = dead ahead.
 *  - Radar coords are normalized -1..1 in SVG space, player-centred,
 *    rotated so up = facing: an enemy dead ahead is {x:0, y:-d/range}
 *    (negative y = up on screen), dead right is {x:+d/range, y:0},
 *    behind is y>0, left is x<0. Consistent with bearingRad:
 *    x = -sin(bearing)*d/range, y = -cos(bearing)*d/range.
 *  - Arrow roll > 0 = bank right (top of the arrow tilts right).
 *    Turning right (yawVel < 0) therefore targets roll > 0. In THREE
 *    (rotation order 'YXZ', arrow modelled pointing -z) bank-right is
 *    rotation.z = -roll, because +z rotation lifts the +x (right)
 *    side up on screen, which reads as banking left. */

export const RADAR_RANGE_M=40;
export const TASK_MAX_CHARS=42;

// ---------------------------------------------------------------------
// Plain-language task text
// ---------------------------------------------------------------------

/** Monument/place prefixes Game.ts prepends to phase labels
 *  ("Gearheart Clocktower — Strike the bell…"). Stripped when they
 *  lead the label; the generic Title-Case heuristic below catches
 *  future monuments, this list pins the current six. */
const MONUMENT_PREFIXES=[
  'Gearheart Clocktower','Codefall Lake & Matrix Waterfall',
  'The Hollow Elder',"The Red Queen's Castle",'The Loom of Echoes',
  'The Black Door',
];

/** Verb shortenings: fancy verb -> plain verb (whole-word, any case;
 *  replacement keeps the original's initial capital). */
const VERB_MAP:Record<string,string>={
  defeat:'beat',eliminate:'beat',vanquish:'beat',
  shatter:'break',destroy:'break',silence:'break',
  strike:'hit',gather:'get',collect:'get',retrieve:'get',
  untie:'cut',overload:'blast',activate:'turn on',
  deactivate:'turn off',investigate:'check',reach:'go to',
  proceed:'go',ascend:'climb',descend:'go down',
  rescue:'free',liberate:'free',
};

const NUMBER_WORDS:Record<string,number>={one:1,two:2,three:3,four:4,
  five:5,six:6,seven:7,eight:8,nine:9,ten:10};

/** True when a label segment reads as a place name rather than a task:
 *  every word capitalized (or a connector like of/the/&). Task labels
 *  start with a capitalized verb then lowercase ("Wake the Elder"),
 *  place names don't ("Gearheart Clocktower", "The Black Door"). */
const looksLikePlace=(seg:string):boolean=>{
  const words=seg.trim().split(/\s+/);
  if(words.length<2)return false;
  // Lowercase "the" disqualifies: "Wake the Elder" is a task, while
  // "The Black Door" / "Hall of Doors" are places.
  return words.every(w=>/^[A-Z]/.test(w)||
    /^(of|&|and)$/.test(w));
};

const capFirst=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);

/** Short plain wording for the objective tracker / mission popup.
 *  Keeps numbers, counts, boss names and taught orders (MOON KEY
 *  GRIN); drops the monument prefix, swaps fancy verbs for plain
 *  ones, and caps at ~42 chars by dropping detail tails / articles
 *  before ever truncating mid-thought. The full label stays in
 *  CampaignHud.label for other uses. */
export function simplifyTask(label:string):string{
  let s=(label??'').replace(/\s+/g,' ').trim()
    .replace(/^[◆◇✓🔔🎯•·\-—\s]+/,'');
  if(!s)return 'Keep going';
  // Completion banners are already short and final; keep them whole.
  if(/\bCOMPLETE\b/i.test(s))return s.length<=TASK_MAX_CHARS?s
    :'Chapter complete ✓';
  // Taught-order riddles: the order IS the task. Keep it exact.
  const order=s.match(/\b(MOON|KEY|GRIN)\b/g);
  if(order&&order.length>=2)
    return `Shoot ${order.join(' → ')} in order`;
  // Strip a leading monument/place prefix ("X — task…").
  for(const name of MONUMENT_PREFIXES){
    if(s.toLowerCase().startsWith(name.toLowerCase())){
      const rest=s.slice(name.length).replace(/^\s*[—–-]\s*/,'');
      if(rest){s=rest;break}
    }
  }
  const dash=s.split(/\s+[—–]\s+/);
  if(dash.length>1&&looksLikePlace(dash[0]!))
    s=dash.slice(1).join(' — ');
  // "Inside the castle — free Alice, …": location lead-in, task tail.
  const leadIn=s.match(/^(?:inside|at|in)\s+(?:the\s+)?[^—–]+[—–]\s+(.+)$/i);
  if(leadIn)s=capFirst(leadIn[1]!);
  // "Bring down the Null Brute" -> "Beat the Null Brute".
  s=s.replace(/\bbring down\b/i,m=>/^[A-Z]/.test(m)?'Beat':'beat');
  // Plain verbs.
  s=s.replace(/[A-Za-z]+/g,w=>{
    const plain=VERB_MAP[w.toLowerCase()];
    if(!plain)return w;
    return /^[A-Z]/.test(w)?capFirst(plain):plain;
  });
  // "— 3 times" / "three times" -> "×3" (count kept, words dropped).
  s=s.replace(/\s*[—–-]?\s*\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+times\b/i,
    (_m,n:string)=>` ×${NUMBER_WORDS[n.toLowerCase()]??n}`);
  s=s.replace(/\s+/g,' ').trim();
  if(s.length<=TASK_MAX_CHARS)return capFirst(s);
  // Over cap: drop a detail tail ("— climb the hollow trunk…") only
  // when the tail carries no number, count or proper name to lose.
  const parts=s.split(/\s+[—–]\s+/);
  if(parts.length>1){
    const head=parts[0]!,tail=parts.slice(1).join(' — ');
    const tailMatters=/\d|×|\b[A-Z][a-z]+\s+[A-Z]/.test(tail);
    if(!tailMatters&&head.length>=10)s=head;
  }
  if(s.length<=TASK_MAX_CHARS)return capFirst(s);
  // Still over: shed articles/filler before truncating, so names and
  // numbers at the end of the sentence survive.
  s=s.replace(/\b(?:the|a|an|then|across|through|toward|towards)\s+/gi,'')
    .replace(/\s+/g,' ').trim();
  if(s.length<=TASK_MAX_CHARS)return capFirst(s);
  const cut=s.slice(0,TASK_MAX_CHARS-1);
  const atWord=cut.lastIndexOf(' ');
  return capFirst((atWord>20?cut.slice(0,atWord):cut).trim())+'…';
}

// ---------------------------------------------------------------------
// Corner radar (facing-up, player-centred)
// ---------------------------------------------------------------------

export interface RadarEnemy{x:number;y:number;boss:boolean}
export interface RadarObjective{x:number;y:number;edge:boolean}
export interface RadarHud{
  rangeM:number;
  enemies:RadarEnemy[];
  objective:RadarObjective|null;
}
export interface RadarEnemyInput{x:number;z:number;boss?:boolean;
  dead?:boolean}

/** Project a world offset (dx,dz from the player) into normalized
 *  radar space. Magnitude is clamped to 1; `edge` marks points that
 *  were beyond range and got pulled onto the rim. */
export function radarPoint(dx:number,dz:number,yaw:number,
    rangeM:number=RADAR_RANGE_M):{x:number;y:number;dist:number;
    edge:boolean}{
  const range=Math.max(1,rangeM);
  const dist=Math.hypot(dx,dz);
  // Forward/right components of the offset in player space.
  const fwd=dx*-Math.sin(yaw)+dz*-Math.cos(yaw);
  const right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
  const clamped=Math.min(dist,range);
  const k=dist>0?clamped/dist/range:0;
  return{x:right*k,y:-fwd*k,dist,edge:dist>range};
}

/** Build one radar snapshot. Enemies: alive only, inside range (no
 *  rim-clamping — off-radar enemies simply aren't shown). Objective:
 *  always shown, rim-clamped with edge=true when beyond range. */
export function buildRadar(input:{
  playerX:number;playerZ:number;yaw:number;
  enemies:readonly RadarEnemyInput[];
  objective:{x:number;z:number}|null;
  rangeM?:number;
}):RadarHud{
  const rangeM=input.rangeM??RADAR_RANGE_M;
  const enemies:RadarEnemy[]=[];
  for(const e of input.enemies){
    if(e.dead)continue;
    const p=radarPoint(e.x-input.playerX,e.z-input.playerZ,
      input.yaw,rangeM);
    if(p.edge)continue;
    enemies.push({x:p.x,y:p.y,boss:!!e.boss});
  }
  let objective:RadarObjective|null=null;
  if(input.objective){
    const p=radarPoint(input.objective.x-input.playerX,
      input.objective.z-input.playerZ,input.yaw,rangeM);
    objective={x:p.x,y:p.y,edge:p.edge};
  }
  return{rangeM,enemies,objective};
}

// ---------------------------------------------------------------------
// 3D objective arrow physics (spring-damper, semi-implicit Euler)
// ---------------------------------------------------------------------

export interface ArrowState{
  /** World position of the arrow + its velocity (m, m/s). */
  x:number;y:number;z:number;vx:number;vy:number;vz:number;
  /** Facing yaw (sim convention) + angular velocity (rad/s). */
  yaw:number;yawVel:number;
  /** Bank angle (rad, + = bank right) + angular velocity. */
  roll:number;rollVel:number;
  /** Bob offset (m, added to the anchor height) + velocity. */
  bob:number;bobVel:number;
  /** Pulse scale (1 = rest) + velocity. */
  scale:number;scaleVel:number;
}

export function createArrowState(x:number,y:number,z:number,
    yaw:number):ArrowState{
  return{x,y,z,vx:0,vy:0,vz:0,yaw,yawVel:0,roll:0,rollVel:0,
    bob:0,bobVel:0,scale:1,scaleVel:0};
}

/** Yaw that faces a world offset: atan2(-dx,-dz), the same base the
 *  HUD bearingRad is built from. */
export const arrowTargetYaw=(dx:number,dz:number):number=>
  Math.atan2(-dx,-dz);

/** Wrap an angle to -PI..PI (shortest turn direction). */
export const wrapAngle=(a:number):number=>
  Math.atan2(Math.sin(a),Math.cos(a));

const clamp=(v:number,lo:number,hi:number)=>
  Math.max(lo,Math.min(hi,v));

/** One spring channel: accel = k*(target-value) - c*velocity. */
const spring=(value:number,vel:number,target:number,k:number,
    c:number,dt:number):[number,number]=>{
  const nextVel=vel+(k*(target-value)-c*vel)*dt;
  return[value+nextVel*dt,nextVel];
};

/** Advance the arrow one frame. Pure: returns a fresh state, the
 *  input state is untouched. Position springs toward the anchor
 *  (underdamped, so it lags and overshoots when the player strafes
 *  or turns), yaw springs toward the destination bearing, roll
 *  banks into the turn, bob rides a gentle hover wave and scale
 *  pulses on the beat (beatPhase 0..1, 0 = on the beat).
 *  dt is clamped and substepped so a lag frame can't explode it. */
export function stepArrowPhysics(state:ArrowState,input:{
  dt:number;
  anchor:{x:number;y:number;z:number};
  targetYaw:number;
  timeSec:number;
  beatPhase?:number;
  reducedMotion?:boolean;
}):ArrowState{
  const s={...state};
  const total=clamp(input.dt,0,0.05);
  if(total<=0)return s;
  const steps=Math.max(1,Math.ceil(total/(1/120)));
  const dt=total/steps;
  const calm=!!input.reducedMotion;
  for(let i=0;i<steps;i++){
    // Position: k=28,c=7 -> zeta ~0.66, visible lag + overshoot.
    [s.x,s.vx]=spring(s.x,s.vx,input.anchor.x,28,7,dt);
    [s.y,s.vy]=spring(s.y,s.vy,input.anchor.y,28,7,dt);
    [s.z,s.vz]=spring(s.z,s.vz,input.anchor.z,28,7,dt);
    // Yaw: stiffer, still underdamped so it swings past then settles.
    const yawErr=wrapAngle(input.targetYaw-s.yaw);
    s.yawVel+=(90*yawErr-11*s.yawVel)*dt;
    s.yaw=wrapAngle(s.yaw+s.yawVel*dt);
    // Roll banks into the turn: turning right (yawVel<0) -> roll>0.
    const rollTarget=calm?0:clamp(-s.yawVel*0.38,-0.72,0.72);
    [s.roll,s.rollVel]=spring(s.roll,s.rollVel,rollTarget,42,8,dt);
    // Bob: hover wave target, spring gives it weight/lag.
    const bobTarget=calm?0:
      Math.sin(input.timeSec*Math.PI*2*0.8)*0.14;
    [s.bob,s.bobVel]=spring(s.bob,s.bobVel,bobTarget,60,6,dt);
    // Scale: beat pulse decays through the beat, spring smooths it.
    const pulse=input.beatPhase===undefined||calm?0:
      0.2*Math.exp(-clamp(input.beatPhase,0,1)*4);
    [s.scale,s.scaleVel]=spring(s.scale,s.scaleVel,1+pulse,80,9,dt);
  }
  return s;
}
