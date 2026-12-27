/** DEMO MODE pilot (0.24.22, Chris Dec 27): an autonomous player that
 *  plays the campaign for you — attract mode / hands-free tour /
 *  testing driver. Pure + deterministic (no Three/DOM/Date/random):
 *  Game.ts feeds live state each sim step and applies the returned
 *  frame exactly like real input, so movement/combat/director rules
 *  are the real ones. Smarter than an arena bot because it is
 *  OBJECTIVE-aware: it follows the chapter route polyline toward the
 *  current section waypoint, fights what blocks it (aim/fire/grenade/
 *  ability/reload), holds defend/charge rings, shoots shootable
 *  objectives (bell only on the beat), grabs pickups, and recovers
 *  from stuck spots in stages (strafe+jump → backtrack to route →
 *  teleport-to-route as a logged last resort).
 *
 *  Yaw convention (packages/sim): forward = [-sin yaw, -cos yaw],
 *  yaw += lookX*0.0025, pitch -= lookY*0.0025 (pitch+ = up). */

export interface DemoVec{x:number;y:number;z:number}
export interface DemoEnemy extends DemoVec{alive:boolean;boss?:boolean;
  /** Line of sight from the player eye (Game computes vs solids). */
  los:boolean}
export type DemoObjectiveKind='clear'|'resonant'|'reach'|'defend'|'charge'
  |'collect'|'monument'|'destroy'|'sequence'|'riddle'|'untie'|'arena'
  |'br'|'practice';
export interface DemoInput{
  dtSec:number;
  pos:DemoVec; yaw:number; pitch:number; grounded:boolean;
  /** Current objective destination (section/phase waypoint, finish,
   *  or arena centre). radius = hold/arrive ring. */
  waypoint:DemoVec&{radius:number};
  objectiveKind:DemoObjectiveKind;
  /** Chapter route polyline (linear.route); [] outside campaign. */
  route:readonly DemoVec[];
  enemies:readonly DemoEnemy[];
  /** Collect targets (shards/relic/pickups) when kind=collect. */
  pickups?:readonly DemoVec[];
  /** Shootable objective position (bell/seal/statue) if this section
   *  is completed by shooting it; null otherwise. */
  shootTarget?:DemoVec|null;
  /** Bell-style: only fire at shootTarget on the beat. */
  shootOnBeatOnly?:boolean;
  onBeat?:boolean;
  ammo:number; mag:number; weaponRangeM:number;
  grenades:number; abilityReady:boolean;
  /** Changes when the objective/section changes: resets stuck state. */
  goalKey:string;
}
export interface DemoFrame{
  moveX:number; moveY:number; lookX:number; lookY:number;
  fire:boolean; ads:boolean; jump:boolean; sprint:boolean; dash:boolean;
  pressed:('grenade'|'ability'|'reload'|'melee')[];
  /** HUD readout: what the pilot is doing right now. */
  action:string;
  /** Last-resort stuck recovery: Game teleports the player here and
   *  logs it. Null in normal play. */
  teleportTo:DemoVec|null;
  /** One-shot log lines (recovery stages) for HUD/console. */
  log:string[];
}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export const angleDiff=(a:number,b:number)=>{
  let d=a-b;
  while(d>Math.PI)d-=Math.PI*2;
  while(d<-Math.PI)d+=Math.PI*2;
  return d;
};
/** Desired yaw to face (dx,dz) under the sim convention. */
export const yawToFace=(dx:number,dz:number)=>Math.atan2(-dx,-dz);
const dist2d=(a:DemoVec,b:DemoVec)=>Math.hypot(a.x-b.x,a.z-b.z);

const SHOOT_KINDS=new Set<DemoObjectiveKind>(['destroy','sequence','riddle']);
const HOLD_KINDS=new Set<DemoObjectiveKind>(['defend','charge','untie']);

export class DemoPilot{
  private routeIdx=0;
  private goalKey='';
  private bestGoalDist=Infinity;
  private noProgressSec=0;
  private recoveryStage=0; // 0 none, 1 strafe+jump, 2 backtrack
  private recoverySec=0;
  private strafeDir=1;
  private grenadeCdSec=0;
  private abilityCdSec=0;
  private dashCdSec=0;
  private timeSec=0;
  /** Recovery events, newest last (HUD/log evidence). */
  readonly recoveryLog:string[]=[];

  reset(){
    this.routeIdx=0;this.goalKey='';this.bestGoalDist=Infinity;
    this.noProgressSec=0;this.recoveryStage=0;this.recoverySec=0;
    this.grenadeCdSec=0;this.abilityCdSec=0;this.dashCdSec=0;
  }

  step(inp:DemoInput):DemoFrame{
    const dt=Math.max(0.001,inp.dtSec);
    this.timeSec+=dt;
    this.grenadeCdSec=Math.max(0,this.grenadeCdSec-dt);
    this.abilityCdSec=Math.max(0,this.abilityCdSec-dt);
    this.dashCdSec=Math.max(0,this.dashCdSec-dt);
    const log:string[]=[];
    const pos=inp.pos, eyeY=pos.y+1.62;

    if(inp.goalKey!==this.goalKey){
      this.goalKey=inp.goalKey;
      this.bestGoalDist=Infinity;this.noProgressSec=0;
      this.recoveryStage=0;this.recoverySec=0;
      // Re-anchor on the route at the point nearest the player.
      let best=Infinity;
      inp.route.forEach((r,i)=>{const d=dist2d(pos,r);
        if(d<best){best=d;this.routeIdx=i}});
    }

    // --- pick the fight target: boss first, then nearest with LOS ---
    const alive=inp.enemies.filter(e=>e.alive);
    const visible=alive.filter(e=>e.los&&dist2d(pos,e)<46);
    const boss=visible.find(e=>e.boss);
    const nearest=visible.sort((a,b)=>dist2d(pos,a)-dist2d(pos,b))[0];
    const foe=boss&&dist2d(pos,boss)<58?boss:nearest;
    const foeDist=foe?dist2d(pos,foe):Infinity;

    // --- pick the move goal ---
    let goal:DemoVec=inp.waypoint;
    let goalLabel='objective';
    if(inp.objectiveKind==='collect'&&inp.pickups?.length){
      const p=[...inp.pickups].sort((a,b)=>dist2d(pos,a)-dist2d(pos,b))[0]!;
      goal=p;goalLabel='pickup';
    }else if(inp.route.length&&dist2d(pos,inp.waypoint)>14){
      // Follow the route: advance past reached points, aim at the
      // farthest route point that still heads toward the waypoint.
      while(this.routeIdx<inp.route.length-1
          &&dist2d(pos,inp.route[this.routeIdx]!)<4.5)this.routeIdx++;
      let pick=this.routeIdx;
      for(let i=this.routeIdx;i<Math.min(inp.route.length,this.routeIdx+4);i++){
        const r=inp.route[i]!;
        if(dist2d(pos,r)<22&&dist2d(r,inp.waypoint)
            <=dist2d(inp.route[pick]!,inp.waypoint)+2)pick=i;
      }
      // Only detour via route if it is not wildly off the direct line.
      if(dist2d(inp.route[pick]!,inp.waypoint)<dist2d(pos,inp.waypoint)+10){
        goal=inp.route[pick]!;goalLabel='route';
      }
    }
    const goalDist=dist2d(pos,goal);
    const wpDist=dist2d(pos,inp.waypoint);
    const holding=HOLD_KINDS.has(inp.objectiveKind)
      &&wpDist<=Math.max(2.5,inp.waypoint.radius);

    // --- stuck detection (not while holding a ring or mid-fight) ---
    const fighting=!!foe&&foeDist<20;
    if(!holding&&!fighting&&goalDist>3){
      if(goalDist<this.bestGoalDist-0.6){
        this.bestGoalDist=goalDist;this.noProgressSec=0;
        if(this.recoveryStage)this.recoveryStage=0;
      }else{
        this.noProgressSec+=dt;
      }
    }else{this.noProgressSec=0;this.bestGoalDist=Math.min(this.bestGoalDist,goalDist)}

    let teleportTo:DemoVec|null=null;
    let recovering=false;
    if(this.noProgressSec>4&&this.recoveryStage===0){
      this.recoveryStage=1;this.recoverySec=0.9;this.noProgressSec=0;
      this.strafeDir=this.strafeDir*-1;
      log.push('DEMO stuck: strafe + jump recovery');
    }else if(this.noProgressSec>4&&this.recoveryStage===1){
      this.recoveryStage=2;this.recoverySec=1.6;this.noProgressSec=0;
      log.push('DEMO stuck: backtracking to route');
    }else if(this.noProgressSec>4&&this.recoveryStage>=2){
      // Last resort: snap to the route point nearest the waypoint
      // that is still ahead of us (or the waypoint edge itself).
      const ahead=inp.route.length
        ?[...inp.route].sort((a,b)=>
            dist2d(a,inp.waypoint)-dist2d(b,inp.waypoint))[0]!
        :inp.waypoint;
      teleportTo={x:ahead.x,y:ahead.y,z:ahead.z};
      this.recoveryStage=0;this.noProgressSec=0;this.bestGoalDist=Infinity;
      log.push('DEMO stuck: teleport-to-route (last resort)');
    }
    if(this.recoveryStage>0){
      recovering=true;
      this.recoverySec-=dt;
      if(this.recoverySec<=0)this.recoverySec=0; // stage persists till progress/timeout
    }
    this.recoveryLog.push(...log);

    // --- decide where to look + whether to fire ---
    let lookAt:DemoVec|null=null;
    let fire=false;
    let action='';
    const pressed:DemoFrame['pressed']=[];
    const shootable=inp.shootTarget
      ??(SHOOT_KINDS.has(inp.objectiveKind)?inp.waypoint:null);
    if(foe){
      lookAt={x:foe.x,y:foe.y+1.15,z:foe.z};
      action=foe.boss?'fighting the boss':`fighting (${Math.round(foeDist)}m)`;
      const dyaw=Math.abs(angleDiff(
        yawToFace(foe.x-pos.x,foe.z-pos.z),inp.yaw));
      fire=dyaw<0.09&&foeDist<=inp.weaponRangeM;
      // Cluster grenade / panic ability — smarter than a plain bot.
      const clustered=alive.filter(e=>
        Math.hypot(e.x-foe.x,e.z-foe.z)<6).length;
      if(clustered>=2&&foeDist>9&&foeDist<27&&inp.grenades>0
          &&this.grenadeCdSec<=0){
        pressed.push('grenade');this.grenadeCdSec=7;
        action='grenade into the cluster';
      }
      const close=alive.filter(e=>dist2d(pos,e)<9).length;
      if((close>=3||(foe.boss&&foeDist<11))&&inp.abilityReady
          &&this.abilityCdSec<=0){
        pressed.push('ability');this.abilityCdSec=8;
        action='signature power';
      }
    }else if(shootable&&dist2d(pos,shootable)<34
        &&(SHOOT_KINDS.has(inp.objectiveKind)||inp.shootTarget)){
      lookAt={x:shootable.x,y:shootable.y+1.4,z:shootable.z};
      action=inp.shootOnBeatOnly?'waiting for the beat — bell'
        :'shooting the objective';
      const dyaw=Math.abs(angleDiff(
        yawToFace(shootable.x-pos.x,shootable.z-pos.z),inp.yaw));
      fire=dyaw<0.07&&(!inp.shootOnBeatOnly||!!inp.onBeat);
    }else{
      lookAt={x:goal.x,y:goal.y+1.4,z:goal.z};
      action=holding?'holding the ring'
        :goalLabel==='pickup'?'grabbing the pickup'
        :`heading to objective (${Math.round(wpDist)}m)`;
    }
    if(inp.ammo<=0||(inp.ammo<=Math.max(2,inp.mag*0.2)&&!foe)){
      pressed.push('reload');
      if(!foe)action='reloading';
    }

    // --- movement wish (world dir -> frame axes) ---
    let wishX=0,wishZ=0,sprint=false,jump=false,dash=false;
    const toGoal={x:goal.x-pos.x,z:goal.z-pos.z};
    const gl=Math.hypot(toGoal.x,toGoal.z)||1;
    if(recovering&&this.recoveryStage===1){
      // Strafe sideways around the blocker + hop.
      wishX=(-toGoal.z/gl)*this.strafeDir+toGoal.x/gl*0.4;
      wishZ=(toGoal.x/gl)*this.strafeDir+toGoal.z/gl*0.4;
      jump=inp.grounded;
      action='stuck recovery: strafe + jump';
    }else if(recovering&&this.recoveryStage===2){
      // Backtrack: head for the nearest route point / away from goal.
      const back=inp.route.length
        ?[...inp.route].sort((a,b)=>dist2d(pos,a)-dist2d(pos,b))[0]!
        :{x:pos.x-toGoal.x,z:pos.z-toGoal.z,y:pos.y};
      wishX=back.x-pos.x;wishZ=back.z-pos.z;
      jump=inp.grounded&&Math.sin(this.timeSec*3)>0.6;
      action='stuck recovery: backtracking';
    }else if(holding){
      // Orbit inside the ring, facing the fight.
      const a=this.timeSec*0.55;
      const tx=inp.waypoint.x+Math.cos(a)*Math.max(1.6,inp.waypoint.radius*0.55);
      const tz=inp.waypoint.z+Math.sin(a)*Math.max(1.6,inp.waypoint.radius*0.55);
      wishX=tx-pos.x;wishZ=tz-pos.z;
      if(Math.hypot(wishX,wishZ)<0.8){wishX=0;wishZ=0}
    }else if(foe&&foeDist<7){
      // Too close: back off while strafing (kiting), keep firing.
      const fx=(pos.x-foe.x)/(foeDist||1),fz=(pos.z-foe.z)/(foeDist||1);
      wishX=fx*0.85+(-fz)*this.strafeDir*0.55;
      wishZ=fz*0.85+(fx)*this.strafeDir*0.55;
      if(Math.sin(this.timeSec*0.9)>0.92)this.strafeDir*=-1;
    }else if(foe&&foeDist<=17
        &&(inp.objectiveKind==='clear'||inp.objectiveKind==='resonant'
          ||inp.objectiveKind==='arena'||inp.objectiveKind==='br'
          ||inp.objectiveKind==='practice'||foe.boss)){
      // Mid-range fight: slow strafe, don't run past the encounter.
      const fx=(foe.x-pos.x)/(foeDist||1),fz=(foe.z-pos.z)/(foeDist||1);
      wishX=(-fz)*this.strafeDir*0.7+fx*0.25;
      wishZ=(fx)*this.strafeDir*0.7+fz*0.25;
      if(Math.sin(this.timeSec*0.7)>0.95)this.strafeDir*=-1;
    }else if(goalDist>2.2||wpDist>Math.max(2.2,inp.waypoint.radius*0.7)){
      wishX=toGoal.x/gl;wishZ=toGoal.z/gl;
      sprint=!foe||foeDist>24;
      // Dash long straight stretches; hop up ledges/steps.
      if(goalDist>26&&this.dashCdSec<=0&&inp.grounded){
        dash=true;this.dashCdSec=2.2;
      }
      if(goal.y>pos.y+1.15&&goalDist<7&&inp.grounded)jump=true;
      if(foe&&foeDist<26)sprint=false; // fight-walk into encounters
    }
    // Convert world wish to frame axes under current yaw.
    const sin=Math.sin(inp.yaw),cos=Math.cos(inp.yaw);
    const wl=Math.hypot(wishX,wishZ);
    let moveX=0,moveY=0;
    if(wl>0.05){
      const nx=wishX/wl,nz=wishZ/wl;
      moveY=nx*(-sin)+nz*(-cos);   // dot with forward
      moveX=nx*cos+nz*(-sin);      // dot with right
      const mag=clamp(wl,0,1);
      moveX*=mag;moveY*=mag;
    }

    // --- look deltas toward lookAt (turn-rate capped) ---
    let lookX=0,lookY=0;
    if(lookAt){
      const dx=lookAt.x-pos.x,dz=lookAt.z-pos.z;
      const dyaw=angleDiff(yawToFace(dx,dz),inp.yaw);
      const maxTurn=3.6*dt; // rad this step
      lookX=clamp(dyaw,-maxTurn,maxTurn)/0.0025;
      const horiz=Math.hypot(dx,dz)||1;
      const wantPitch=Math.atan2(lookAt.y-eyeY,horiz);
      const dpitch=clamp(wantPitch-inp.pitch,-maxTurn,maxTurn);
      lookY=-dpitch/0.0025;
    }

    return{moveX,moveY,lookX,lookY,fire,
      ads:!!foe&&foeDist>20,jump,sprint,dash,pressed,action,
      teleportTo,log};
  }
}
