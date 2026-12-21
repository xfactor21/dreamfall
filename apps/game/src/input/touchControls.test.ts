import {describe,expect,it} from 'vitest';
import {isMoveZone,touchpadVector,TouchTracker} from './touchControls';

/** 0.15 Phase B regression: on mobile "nothing works but the aim
 *  button, not even moving or turning camera". Root cause was CSS
 *  hit-testing (.vg-touchpad never re-enabled pointer-events under
 *  the pointer-events:none .vgamepad root, so the move zone was dead
 *  and its swipes fell through to the look layer). These tests pin
 *  the logic the fixed zones drive: every direction, swipe-and-hold,
 *  simultaneous move+look, and clean release. */

describe('touchpadVector — all directions',()=>{
  const O=200; // origin
  it('swipe up = forward, down = back',()=>{
    expect(touchpadVector(O,O,O,O-70).moveY).toBeCloseTo(1);
    expect(touchpadVector(O,O,O,O+70).moveY).toBeCloseTo(-1);
  });
  it('swipe left = strafe left, right = strafe right',()=>{
    expect(touchpadVector(O,O,O-70,O).moveX).toBeCloseTo(-1);
    expect(touchpadVector(O,O,O+70,O).moveX).toBeCloseTo(1);
  });
  it('diagonals blend both axes',()=>{
    const v=touchpadVector(O,O,O-50,O+50); // left + back
    expect(v.moveX).toBeLessThan(-0.6);
    expect(v.moveY).toBeLessThan(-0.6);
  });
  it('deadzone: tiny drift does not move',()=>{
    const v=touchpadVector(O,O,O+4,O-4);
    expect(v.moveX).toBe(0);expect(v.moveY).toBe(0);
    expect(v.sprint).toBe(false);
  });
  it('past the radius stays clamped to full speed + sprint',()=>{
    const v=touchpadVector(O,O,O,O-400);
    expect(v.moveY).toBeCloseTo(1);expect(v.sprint).toBe(true);
  });
  it('half swipe is partial speed, no sprint',()=>{
    const v=touchpadVector(O,O,O,O-35);
    expect(v.moveY).toBeGreaterThan(0.2);
    expect(v.moveY).toBeLessThan(0.8);
    expect(v.sprint).toBe(false);
  });
});

describe('isMoveZone — large lower-left touchpad',()=>{
  it('lower-left is move, elsewhere is look',()=>{
    expect(isMoveZone(50,700,400,800)).toBe(true);
    expect(isMoveZone(160,400,400,800)).toBe(true);   // zone corner
    expect(isMoveZone(300,700,400,800)).toBe(false);  // lower-right
    expect(isMoveZone(50,100,400,800)).toBe(false);   // upper-left
    expect(isMoveZone(390,60,400,800)).toBe(false);   // upper-right
  });
});

describe('TouchTracker — swipe-and-hold + multi-touch',()=>{
  it('held vector persists with no further move events',()=>{
    const t=new TouchTracker();
    expect(t.down('move',1,100,600)).toBe(true);
    const r=t.movePointer(1,100,530); // swipe up, then hold still
    expect(r?.vector?.moveY).toBeCloseTo(1);
    // No more events: the vector the game polls stays forward.
    expect(t.vector.moveY).toBeCloseTo(1);
    expect(t.moveActive).toBe(true);
  });
  it('move and look thumbs work simultaneously, independently',()=>{
    const t=new TouchTracker();
    t.down('move',1,100,600);
    t.down('look',2,320,300);
    t.movePointer(1,30,600);            // strafe left
    const look=t.movePointer(2,360,280); // swipe right + up
    expect(t.vector.moveX).toBeCloseTo(-1);
    expect(look?.lookDX).toBe(40);
    expect(look?.lookDY).toBe(-20);
    // Lifting look does not disturb movement, and vice versa.
    expect(t.up(2)).toBe('look');
    expect(t.vector.moveX).toBeCloseTo(-1);
    expect(t.up(1)).toBe('move');
    expect(t.vector.moveX).toBe(0);
    expect(t.vector.sprint).toBe(false);
  });
  it('second finger in the same zone does not steal the pointer',()=>{
    const t=new TouchTracker();
    t.down('move',1,100,600);
    expect(t.down('move',2,120,620)).toBe(false);
    expect(t.movePointer(2,120,500)).toBeNull();
    t.movePointer(1,100,670); // original thumb: back
    expect(t.vector.moveY).toBeCloseTo(-1);
  });
  it('look deltas are clamped against spikes',()=>{
    const t=new TouchTracker();
    t.down('look',7,0,0);
    const r=t.movePointer(7,5000,-5000);
    expect(r?.lookDX).toBe(120);expect(r?.lookDY).toBe(-120);
  });
  it('cancel/unknown ids and clear() leave no stuck movement',()=>{
    const t=new TouchTracker();
    t.down('move',1,100,600);t.movePointer(1,170,600);
    expect(t.up(99)).toBeNull();
    expect(t.vector.moveX).toBeCloseTo(1);
    t.clear();
    expect(t.vector.moveX).toBe(0);expect(t.moveActive).toBe(false);
  });
});
