import {describe,expect,it} from 'vitest';
import {defaultDeviceForPointers,hasFinePointer,readPointerCapabilities,
  shouldUseTouchDevice} from './InputManager';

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
