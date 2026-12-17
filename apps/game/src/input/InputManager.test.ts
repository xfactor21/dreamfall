import {describe,expect,it} from 'vitest';
import {defaultDeviceForPointers,hasFinePointer,readPointerCapabilities,
  shouldUseTouchDevice,weaponSlotForDigit,WEAPON_NEXT} from './InputManager';
import {WEAPONS} from '@dreamfall/content';

/** Beta5 regression: a touchscreen PC defaulted to touch (virtual pad up,
 *  keyboard/mouse dead) because the default keyed off `(pointer:coarse)`
 *  alone. The rule now: any fine pointer → keyboard/mouse; touch only
 *  when coarse is all there is, or touch is used during gameplay. */
const match=(fine:boolean,coarse:boolean)=>(q:string)=>({
  matches:q.includes('fine')?fine:coarse});

describe('pointer capabilities → default device',()=>{
  it('touchscreen PC (fine + coarse) defaults to keyboard',()=>{
    const caps=readPointerCapabilities(match(true,true));
    expect(caps).toEqual({fine:true,coarse:true});
    expect(defaultDeviceForPointers(caps)).toBe('keyboard');
  });
  it('phone / pure tablet (coarse only) defaults to touch',()=>{
    const caps=readPointerCapabilities(match(false,true));
    expect(defaultDeviceForPointers(caps)).toBe('touch');
  });
  it('desktop (fine only) defaults to keyboard',()=>{
    expect(defaultDeviceForPointers(
      readPointerCapabilities(match(true,false)))).toBe('keyboard');
  });
  it('no pointer info defaults to keyboard',()=>{
    expect(defaultDeviceForPointers({fine:false,coarse:false}))
      .toBe('keyboard');
  });
  it('hasFinePointer sees any-pointer:fine on a touchscreen PC',()=>{
    expect(hasFinePointer(match(true,true))).toBe(true);
    expect(hasFinePointer(match(false,true))).toBe(false);
  });
});

describe('shouldUseTouchDevice (menu tap must not lock in touch)',()=>{
  const pc={fine:true,coarse:true};      // touchscreen PC
  const phone={fine:false,coarse:true};  // phone
  it('menu tap on a touchscreen PC does not switch to touch',()=>{
    expect(shouldUseTouchDevice(pc,false,false)).toBe(false);
  });
  it('pause/overlay tap on a touchscreen PC does not switch',()=>{
    expect(shouldUseTouchDevice(pc,true,true)).toBe(false);
  });
  it('touch actually used during gameplay switches to touch',()=>{
    expect(shouldUseTouchDevice(pc,true,false)).toBe(true);
  });
  it('any touch on a phone switches to touch',()=>{
    expect(shouldUseTouchDevice(phone,false,false)).toBe(true);
    expect(shouldUseTouchDevice(phone,true,true)).toBe(true);
  });
});

describe('weapon keys 1..N (0.11 Pass 7 roster)',()=>{
  it('every roster slot has a digit key, 1-based',()=>{
    expect(WEAPONS.length).toBeLessThanOrEqual(9);
    for(let i=0;i<WEAPONS.length;i++)
      expect(weaponSlotForDigit(i+1)).toBe(i);
  });
  it('digits past the roster / zero / negative are no-ops',()=>{
    expect(weaponSlotForDigit(WEAPONS.length+1)).toBe(-1);
    expect(weaponSlotForDigit(0)).toBe(-1);
    expect(weaponSlotForDigit(-3)).toBe(-1);
    expect(weaponSlotForDigit(9,4)).toBe(-1); // old 4-weapon roster
    expect(weaponSlotForDigit(4,4)).toBe(3);
  });
  it('cycle sentinel can never collide with a real slot',()=>{
    expect(WEAPON_NEXT).toBeGreaterThanOrEqual(WEAPONS.length);
    expect(WEAPON_NEXT).not.toBe(4); // 4 is glitch-smg now, not "next"
  });
});

import {GAMEPAD_BINDINGS} from './actions';
import {WEAPON_PREV} from './InputManager';
describe('external controller full mapping (0.13)',()=>{
  it('every standard Xbox button 0-15 is bound',()=>{
    for(let i=0;i<=15;i++)expect(GAMEPAD_BINDINGS[i],`button ${i}`).toBeTruthy();
  });
  it('d-pad + R3 + View cover weave/grenade/melee/weapon-prev',()=>{
    expect(GAMEPAD_BINDINGS[12]).toBe('dreamweaveWall');
    expect(GAMEPAD_BINDINGS[15]).toBe('dreamweaveRamp');
    expect(GAMEPAD_BINDINGS[13]).toBe('grenade');
    expect(GAMEPAD_BINDINGS[14]).toBe('melee');
    expect(GAMEPAD_BINDINGS[11]).toBe('melee');
    expect(GAMEPAD_BINDINGS[8]).toBe('weaponPrev');
    expect(WEAPON_PREV).not.toBe(WEAPON_NEXT);
  });
});
