/** Pure touch-control logic (0.15 Phase B), extracted from
 *  VirtualGamepad so the exact math Chris's thumbs drive is unit-tested
 *  headlessly — no DOM, no React.
 *
 *  Scheme (Chris variant, Fortnite-informed):
 *   - Large lower-left TOUCHPAD: touch anywhere in the zone, swipe and
 *     HOLD a direction to move (up=forward, down=back, left/right
 *     strafe, diagonals blend, far edge = sprint). The vector persists
 *     while the thumb is held still — no repeated swiping.
 *   - Swipe anywhere else = camera look.
 *   - Buttons (FIRE/AIM/…) are separate elements above both zones.
 *  Move, look and buttons are independent pointers: all three thumbs
 *  can be down at once and none steals another's pointerId. */

/** Touchpad geometry, shared with styles.css (.vg-touchpad). */
export const MOVE_ZONE_WIDTH_FRAC=0.42;   // left 42% of the screen
export const MOVE_ZONE_HEIGHT_FRAC=0.58;  // bottom 58% of the screen
/** Swipe distance (px) from touch origin that = full speed. */
export const TOUCHPAD_RADIUS_PX=70;
export const TOUCHPAD_DEADZONE=0.12;
export const TOUCHPAD_SPRINT_AT=0.92;
export const LOOK_DELTA_CLAMP_PX=120;

const clamp=(v:number,lo:number,hi:number)=>
  Math.max(lo,Math.min(hi,v));

/** Is this viewport point in the lower-left move touchpad? */
export function isMoveZone(x:number,y:number,
    viewportW:number,viewportH:number):boolean{
  return x<=viewportW*MOVE_ZONE_WIDTH_FRAC
    &&y>=viewportH*(1-MOVE_ZONE_HEIGHT_FRAC);
}

export interface TouchpadVector{
  /** Strafe: -1 full left … +1 full right (sim moveX). */
  moveX:number;
  /** Forward/back: +1 full forward (swipe up), -1 full back. */
  moveY:number;
  /** 0..1 swipe magnitude after deadzone scaling. */
  magnitude:number;
  sprint:boolean;
  /** Nub offset (px) for the origin/nub visual, capped at 44px. */
  nubX:number;nubY:number;
}

/** Swipe-and-hold vector from the touch origin to the current thumb
 *  position. Screen-down is back, screen-up is forward, so moveY is
 *  the negated screen dy. All directions work — including left and
 *  back, which the dead (pointer-events) touchpad never delivered. */
export function touchpadVector(originX:number,originY:number,
    x:number,y:number,radiusPx=TOUCHPAD_RADIUS_PX):TouchpadVector{
  let dx=(x-originX)/radiusPx,dy=(y-originY)/radiusPx;
  const rawMag=Math.hypot(dx,dy);
  if(rawMag>1){dx/=rawMag;dy/=rawMag}
  const mag=Math.min(1,rawMag);
  const scaled=mag<TOUCHPAD_DEADZONE?0
    :(mag-TOUCHPAD_DEADZONE)/(1-TOUCHPAD_DEADZONE);
  const ux=mag>0.001?dx/mag:0,uy=mag>0.001?dy/mag:0;
  return{
    moveX:ux*scaled,
    moveY:-uy*scaled,
    magnitude:scaled,
    sprint:mag>TOUCHPAD_SPRINT_AT,
    nubX:dx*44,nubY:dy*44,
  };
}

export type TouchZone='move'|'look';
export interface TouchMoveResult{
  zone:TouchZone;
  /** Present for the move pointer: current held vector. */
  vector?:TouchpadVector;
  /** Present for the look pointer: px delta since last event
   *  (right/down positive; InputManager.poll negates lookX once). */
  lookDX?:number;lookDY?:number;
}

/** Tracks the move + look pointers by pointerId. First pointer in a
 *  zone owns it until it lifts; extra fingers in the same zone are
 *  ignored (they can still press buttons, which live above the zones
 *  and never reach this tracker). */
export class TouchTracker{
  private move:{id:number;originX:number;originY:number}|null=null;
  private look:{id:number;lastX:number;lastY:number}|null=null;
  /** Current held move vector (zero when no move thumb is down). */
  vector:TouchpadVector=touchpadVector(0,0,0,0);
  get moveActive(){return this.move!==null}
  get lookActive(){return this.look!==null}
  get moveOrigin(){return this.move
    ?{x:this.move.originX,y:this.move.originY}:null}

  down(zone:TouchZone,pointerId:number,x:number,y:number):boolean{
    if(zone==='move'){
      if(this.move)return false;
      this.move={id:pointerId,originX:x,originY:y};
      this.vector=touchpadVector(x,y,x,y);
      return true;
    }
    if(this.look)return false;
    this.look={id:pointerId,lastX:x,lastY:y};
    return true;
  }
  movePointer(pointerId:number,x:number,y:number):TouchMoveResult|null{
    if(this.move&&pointerId===this.move.id){
      this.vector=touchpadVector(
        this.move.originX,this.move.originY,x,y);
      return{zone:'move',vector:this.vector};
    }
    if(this.look&&pointerId===this.look.id){
      const lookDX=clamp(x-this.look.lastX,
        -LOOK_DELTA_CLAMP_PX,LOOK_DELTA_CLAMP_PX);
      const lookDY=clamp(y-this.look.lastY,
        -LOOK_DELTA_CLAMP_PX,LOOK_DELTA_CLAMP_PX);
      this.look.lastX=x;this.look.lastY=y;
      return{zone:'look',lookDX,lookDY};
    }
    return null;
  }
  /** Lift/cancel: returns which zone ended, or null for unknown ids.
   *  Ending the move thumb zeroes movement + sprint immediately. */
  up(pointerId:number):TouchZone|null{
    if(this.move&&pointerId===this.move.id){
      this.move=null;
      this.vector=touchpadVector(0,0,0,0);
      return'move';
    }
    if(this.look&&pointerId===this.look.id){
      this.look=null;
      return'look';
    }
    return null;
  }
  clear(){
    this.move=null;this.look=null;
    this.vector=touchpadVector(0,0,0,0);
  }
}
