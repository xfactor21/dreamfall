import {describe,it,expect} from 'vitest';
import {PAD,nextTabIndex,backAction,adjustRange,padEdges,nextPauseSection,pauseBack} from './menuPad';
describe('gamepad menu navigation (simulated pad)',()=>{
  it('LB/RB cycle PLAY/CAMPAIGN/LOADOUT/STORE both ways',()=>{
    expect(nextTabIndex(0,new Set([PAD.RB]),4)).toBe(1);
    expect(nextTabIndex(2,new Set([PAD.RB]),4)).toBe(3); // LOADOUT->STORE
    expect(nextTabIndex(3,new Set([PAD.RB]),4)).toBe(0);
    expect(nextTabIndex(0,new Set([PAD.LB]),4)).toBe(3);
    expect(nextTabIndex(1,new Set([PAD.A]),4)).toBe(1);
  });
  it('B backs out of pause/settings/online/rearrange, else to PLAY',()=>{
    const base={showControls:false,showOnline:false,rearrange:false,
      paused:false,playing:false,tab:'loadout'};
    expect(backAction({...base,paused:true,playing:true})).toBe('resume');
    expect(backAction({...base,showControls:true})).toBe('close-controls');
    expect(backAction({...base,showOnline:true})).toBe('close-online');
    expect(backAction({...base,rearrange:true,playing:true})).toBe('exit-rearrange');
    expect(backAction(base)).toBe('to-play-tab');
    expect(backAction({...base,tab:'play'})).toBe('none');
  });
  it('left/right adjusts sliders clamped; edges fire once per press',()=>{
    expect(adjustRange(1,0.2,3,0.05,1)).toBeCloseTo(1.05);
    expect(adjustRange(3,0.2,3,0.05,1)).toBe(3);
    expect(adjustRange(0.2,0.2,3,0.05,-1)).toBe(0.2);
    expect([...padEdges(new Set([0]),new Set([0,1]))]).toEqual([1]);
    expect([...padEdges(new Set([0]),new Set([0]))]).toEqual([]);
  });
  it('pause sections LB/RB cycle; B backs to main before resume',()=>{
    expect(nextPauseSection('main',new Set([PAD.RB]))).toBe('controls');
    expect(nextPauseSection('save',new Set([PAD.RB]))).toBe('main');
    expect(nextPauseSection('main',new Set([PAD.LB]))).toBe('save');
    expect(pauseBack('controls')).toBe('main');
    expect(pauseBack('main')).toBe('resume');
  });
});
