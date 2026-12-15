import {describe,it,expect} from 'vitest';
import {audio,AudioEngine,beatPhaseAt,BPM,BEAT_MS} from './engine';

describe('beatPhaseAt (120 BPM)',()=>{
  it('beat length is 500ms',()=>{
    expect(BPM).toBe(120); expect(BEAT_MS).toBe(500);
  });
  it('phase wraps every beat',()=>{
    expect(beatPhaseAt(0)).toMatchObject({beat:0,phase:0,barBeat:0,
      onBeat:true});
    expect(beatPhaseAt(250).phase).toBeCloseTo(0.5);
    expect(beatPhaseAt(250).onBeat).toBe(false);
    expect(beatPhaseAt(500)).toMatchObject({beat:1,phase:0,barBeat:1});
    expect(beatPhaseAt(1250)).toMatchObject({beat:2,barBeat:2});
    expect(beatPhaseAt(1250).phase).toBeCloseTo(0.5);
  });
  it('bar position cycles 0..3 and on-beat window is ±12%',()=>{
    expect(beatPhaseAt(2000).barBeat).toBe(0);
    expect(beatPhaseAt(3500).barBeat).toBe(3);
    expect(beatPhaseAt(60).onBeat).toBe(true);   // phase .12 edge-ish
    expect(beatPhaseAt(440).onBeat).toBe(true);  // just before next beat
    expect(beatPhaseAt(100).onBeat).toBe(false);
  });
  it('handles negative time and other tempos',()=>{
    const p=beatPhaseAt(-250);
    expect(p.phase).toBeCloseTo(0.5); expect(p.barBeat).toBe(3);
    expect(beatPhaseAt(1000,60)).toMatchObject({beat:1,phase:0});
  });
});

describe('audio engine without AudioContext (Node/tests)',()=>{
  it('start() returns false and nothing throws',()=>{
    const a=new AudioEngine();
    expect(a.start()).toBe(false);
    expect(a.isStarted).toBe(false);
    expect(()=>{a.fire();a.hit();a.kill();a.checkpoint();a.ability();
      a.weave();a.bossNova();a.ui();a.stop()}).not.toThrow();
    expect(a.beatPhase().phase).toBe(0);
  });
  it('volume/mute/intensity clamp and persist pre-start',()=>{
    const a=new AudioEngine();
    a.setVolume(2); expect(a.volume).toBe(1);
    a.setVolume(-1); expect(a.volume).toBe(0);
    a.setVolume(0.5); expect(a.volume).toBe(0.5);
    a.setMuted(true); expect(a.muted).toBe(true);
    a.setIntensity(7); expect(a.intensity).toBe(1);
    a.setIntensity(-2); expect(a.intensity).toBe(0);
  });
  it('singleton exposes the full integration surface',()=>{
    for(const m of['start','stop','setVolume','setMuted','setIntensity',
      'fire','hit','kill','checkpoint','ability','weave','bossNova','ui',
      'beatPhase']as const)
      expect(typeof audio[m]).toBe('function');
  });
});
