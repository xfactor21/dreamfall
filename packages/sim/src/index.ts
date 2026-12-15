/** DETERMINISTIC CORE. Pure TS: no DOM, no Three, no Date.now/Math.random in step().
 *  Same code runs in browser (prediction/bots) and server (authority, P4).
 *
 *  Phase 1 movement: velocity-based capsule with gravity, jump (+coyote +
 *  buffer), sprint, dash impulse, slide, air control, step-up, AABB block /
 *  platform collision (content PHASE1_PLATFORMS + v5 world blocks), jump
 *  pads, arena clamp. pos = FEET position; eye height is a client concern
 *  derived from `sliding`. All tuning lives in MOVE below so playtest
 *  feedback maps to one table. Rapier decision point stays Phase 2. */
import {TUNING,WEAPONS,worldById,platformsFor} from '@dreamfall/content';
import type {InputFrame} from '@dreamfall/protocol';
export interface Vec3{x:number;y:number;z:number}
export interface PlayerState{
  id:string;pos:Vec3;vel:Vec3;yaw:number;pitch:number;
  health:number;shield:number;matter:number;weaponIndex:number;ammo:number;
  dashCooldownMs:number;abilityCooldownMs:number;dead:boolean;
  grounded:boolean;sprinting:boolean;sliding:boolean;
  slideMs:number;dashMs:number;coyoteMs:number;jumpBufferMs:number;
  prevJump:boolean;prevDash:boolean;prevSlide:boolean;landedMs:number;
}
export interface MatchState{tick:number;timeMs:number;worldId:string;players:PlayerState[];wave:number}
export const TICK_MS=1000/TUNING.tickHz;

/** Movement tuning (Phase 1 feel pass — every number here is a playtest knob). */
export const MOVE={
  walkSpeed:6.2, sprintSpeed:9.1, adsSpeed:3.6, slideSpeed:10.5,
  groundAccel:60, airAccel:14, groundFriction:10, slideFriction:1.1,
  gravity:23, jumpVel:8.6, coyoteMs:110, jumpBufferMs:130,
  dashSpeed:16, dashMs:190, dashCooldownMs:1500,
  slideMs:680, slideMinSpeed:4.6, stepUp:0.85, radius:0.42,
  padVel:13.5, eyeStand:1.62, eyeSlide:0.92,
} as const;

export function createPlayer(id:string):PlayerState{
  return{id,pos:{x:6,y:0,z:34},vel:{x:0,y:0,z:0},yaw:0.175,pitch:0,
    health:100,shield:100,matter:100,weaponIndex:0,ammo:WEAPONS[0]!.mag,
    dashCooldownMs:0,abilityCooldownMs:0,dead:false,
    grounded:true,sprinting:false,sliding:false,
    slideMs:0,dashMs:0,coyoteMs:0,jumpBufferMs:0,
    prevJump:false,prevDash:false,prevSlide:false,landedMs:0};
}
export function createMatch(worldId='void',playerIds=['local']):MatchState{
  return{tick:0,timeMs:0,worldId,players:playerIds.map(createPlayer),wave:1};
}
/** Resonance: firing within the window of a 120 BPM beat pays the multiplier (v5 spec). */
export function resonanceAt(timeMs:number,amp=false):{onBeat:boolean;multiplier:number;offsetMs:number}{
  const beatMs=60000/TUNING.bpm; const offset=((timeMs%beatMs)+beatMs)%beatMs;
  const dist=Math.min(offset,beatMs-offset);
  const win=amp?TUNING.resonanceAmpWindowMs:TUNING.resonanceWindowMs;
  const onBeat=dist<=win;
  return{onBeat,multiplier:onBeat?(amp?TUNING.resonanceAmpMultiplier:TUNING.resonanceMultiplier):1,offsetMs:dist};
}
export function weaponDamage(weaponIndex:number,timeMs:number,amp=false):number{
  const w=WEAPONS[weaponIndex]??WEAPONS[0]!; return w.dmg*w.pellets*resonanceAt(timeMs,amp).multiplier;
}

interface Box{x:number;z:number;hw:number;hd:number;top:number;bottom:number}
const boxCache=new Map<string,Box[]>();
function colliders(worldId:string):Box[]{
  let boxes=boxCache.get(worldId);
  if(!boxes){
    const world=worldById(worldId);
    boxes=[
      ...world.blocks.map(([x,z,w,h,d]):Box=>({x,z,hw:w/2,hd:d/2,top:h,bottom:0})),
      ...platformsFor(worldId).map((p):Box=>({x:p.x,z:p.z,hw:p.w/2,hd:p.d/2,top:p.top,bottom:p.bottom})),
    ];
    boxCache.set(worldId,boxes);
  }
  return boxes;
}
/** Highest walkable surface under (x,z) that the feet can reach from feetY. */
function groundHeight(boxes:Box[],x:number,z:number,feetY:number):number{
  let g=0;
  for(const b of boxes){
    if(Math.abs(x-b.x)<=b.hw&&Math.abs(z-b.z)<=b.hd&&b.top<=feetY+MOVE.stepUp&&b.top>g)g=b.top;
  }
  return g;
}

/** Fixed-tick movement step. worldId selects collision set (default void). */
export interface StepOptions{
  /** 'none' = linear campaign maps: the client resolves terrain/solids
   *  itself (worlds/physics.ts); arena boxes/pads/clamp must NOT leak in. */
  collision?:'world'|'none';
}
export function stepPlayer(p:PlayerState,input:InputFrame,dtMs=TICK_MS,worldId='void',opts:StepOptions={}):PlayerState{
  const dt=dtMs/1000,b=input.buttons;
  const boxes=opts.collision==='none'?[]:colliders(worldId);
  p.yaw+=input.lookX*0.0025;
  p.pitch=Math.max(-1.45,Math.min(1.45,p.pitch-input.lookY*0.0025));

  // wish direction in world space (yaw 0 = looking -z / toward arena centre)
  const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
  let wx=input.moveX*cos-input.moveY*sin;
  let wz=-input.moveX*sin-input.moveY*cos;
  const wl=Math.hypot(wx,wz);
  if(wl>1){wx/=wl;wz/=wl}
  const hSpeed=Math.hypot(p.vel.x,p.vel.z);
  const wantSprint=b.sprint&&input.moveY>0.25&&!b.ads&&!p.sliding;
  p.sprinting=wantSprint&&p.grounded;

  // --- dash (edge-triggered impulse, any direction incl. backwards) ---
  if(b.dash&&!p.prevDash&&p.dashCooldownMs<=0){
    const dx=wl>0.1?wx:-sin,dz=wl>0.1?wz:-cos;
    p.vel.x=dx*MOVE.dashSpeed; p.vel.z=dz*MOVE.dashSpeed;
    if(!p.grounded)p.vel.y=Math.max(p.vel.y,1.2); // slight air-dash lift
    p.dashMs=MOVE.dashMs; p.dashCooldownMs=MOVE.dashCooldownMs; p.sliding=false; p.slideMs=0;
  }
  // --- slide (edge-triggered from speed; steerable, low friction) ---
  if(b.slide&&!p.prevSlide&&p.grounded&&hSpeed>=MOVE.slideMinSpeed&&!p.sliding){
    p.sliding=true; p.slideMs=MOVE.slideMs;
    const s=Math.max(hSpeed,MOVE.slideSpeed)/Math.max(hSpeed,0.001);
    p.vel.x*=s; p.vel.z*=s;
  }
  if(p.sliding){
    p.slideMs-=dtMs;
    if(p.slideMs<=0||hSpeed<2.6||!p.grounded){p.sliding=false;p.slideMs=0}
  }
  // --- jump (buffered + coyote) ---
  if(b.jump&&!p.prevJump)p.jumpBufferMs=MOVE.jumpBufferMs;
  else p.jumpBufferMs=Math.max(0,p.jumpBufferMs-dtMs);
  if(p.jumpBufferMs>0&&(p.grounded||p.coyoteMs>0)){
    p.vel.y=MOVE.jumpVel; p.grounded=false; p.coyoteMs=0; p.jumpBufferMs=0;
    if(p.sliding){ // slide-jump keeps momentum, classic feel
      p.sliding=false; p.slideMs=0;
      p.vel.x*=1.08; p.vel.z*=1.08;
    }
  }

  // --- horizontal velocity: accelerate toward wish*speed, friction at rest ---
  const target=b.ads?MOVE.adsSpeed:p.sprinting?MOVE.sprintSpeed:MOVE.walkSpeed;
  if(p.dashMs>0){
    p.dashMs-=dtMs; // dash owns velocity; no friction/accel fighting it
  }else if(p.sliding){
    const f=Math.max(0,1-MOVE.slideFriction*dt);
    p.vel.x*=f; p.vel.z*=f;
    p.vel.x+=wx*6*dt; p.vel.z+=wz*6*dt; // gentle steering
  }else{
    const accel=p.grounded?MOVE.groundAccel:MOVE.airAccel;
    const tx=wx*target,tz=wz*target;
    const dx=tx-p.vel.x,dz=tz-p.vel.z,dl=Math.hypot(dx,dz),maxD=accel*dt;
    if(dl>0){const s=Math.min(1,maxD/dl);p.vel.x+=dx*s;p.vel.z+=dz*s}
    if(p.grounded&&wl<0.05){
      const f=Math.max(0,1-MOVE.groundFriction*dt);
      p.vel.x*=f; p.vel.z*=f;
    }
  }

  // --- integrate + collide ---
  const prevY=p.pos.y,wasGrounded=p.grounded;
  p.pos.x+=p.vel.x*dt; p.pos.z+=p.vel.z*dt;
  // push out of boxes whose top is above step-up reach (walls / tower base)
  for(const box of boxes){
    if(box.top<=prevY+MOVE.stepUp||box.bottom>=prevY+1.7)continue; // steppable, or overhead (bridge deck)
    const dx=p.pos.x-box.x,dz=p.pos.z-box.z;
    const px=box.hw+MOVE.radius-Math.abs(dx),pz=box.hd+MOVE.radius-Math.abs(dz);
    if(px>0&&pz>0){
      if(px<pz){p.pos.x=box.x+Math.sign(dx||1)*(box.hw+MOVE.radius);p.vel.x=0}
      else{p.pos.z=box.z+Math.sign(dz||1)*(box.hd+MOVE.radius);p.vel.z=0}
    }
  }
  if(opts.collision!=='none'){
    const r=Math.hypot(p.pos.x,p.pos.z),maxR=TUNING.arenaRadius-1;
    if(r>maxR){p.pos.x*=maxR/r;p.pos.z*=maxR/r}
  }

  // vertical: gravity, then land on highest reachable surface
  if(!p.grounded||p.vel.y>0)p.vel.y-=MOVE.gravity*(p.dashMs>0?0.35:1)*dt;
  p.pos.y+=p.vel.y*dt;
  const g=groundHeight(boxes,p.pos.x,p.pos.z,Math.max(prevY,p.pos.y));
  if(p.pos.y<=g){
    if(!wasGrounded&&p.vel.y<-4)p.landedMs=220; // client landing-dip cue
    p.pos.y=g; p.vel.y=0; p.grounded=true; p.coyoteMs=MOVE.coyoteMs;
    // jump pads (v5 pads, now live in sim; arena worlds only)
    for(const [padX,padZ] of opts.collision==='none'?[]:worldById(worldId).pads){
      if(Math.hypot(p.pos.x-padX,p.pos.z-padZ)<1.7){
        p.vel.y=MOVE.padVel; p.grounded=false; p.coyoteMs=0; p.pos.y=g+0.05;
      }
    }
  }else{
    p.grounded=false;
    p.coyoteMs=Math.max(0,p.coyoteMs-dtMs);
  }
  p.landedMs=Math.max(0,p.landedMs-dtMs);
  p.dashCooldownMs=Math.max(0,p.dashCooldownMs-dtMs);
  p.abilityCooldownMs=Math.max(0,p.abilityCooldownMs-dtMs);
  p.prevJump=b.jump; p.prevDash=b.dash; p.prevSlide=b.slide;
  return p;
}
export function stepMatch(m:MatchState,inputs:Map<string,InputFrame>):MatchState{
  m.tick++; m.timeMs+=TICK_MS;
  for(const p of m.players){const i=inputs.get(p.id); if(i&&!p.dead)stepPlayer(p,i,TICK_MS,m.worldId)}
  return m;
}
