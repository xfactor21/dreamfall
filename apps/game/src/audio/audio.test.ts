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
  it('accepts WORLD.X reverb zone overrides before audio starts',()=>{
    const a=new AudioEngine();
    expect(()=>a.setZoneReverb(.75,4.5)).not.toThrow();
    expect(()=>a.setZoneReverb(null)).not.toThrow();
    expect(a.isStarted).toBe(false);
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

import {spatialize,impulseData,duckGainAt,chapterAudioFor,
  CHAPTER_AUDIO} from './engine';

describe('spatialize (pan + distance attenuation)',()=>{
  const listener={x:0,y:1.6,z:0,yaw:0}; // facing -Z
  it('source ahead: centre pan, full gain inside ref distance',()=>{
    const s=spatialize(listener,{x:0,y:1.6,z:-3});
    expect(s.pan).toBeCloseTo(0,5); expect(s.gain).toBe(1);
    expect(s.distance).toBeCloseTo(3,5);
  });
  it('source right pans right, left pans left',()=>{
    expect(spatialize(listener,{x:10,y:1.6,z:0}).pan).toBeGreaterThan(0.9);
    expect(spatialize(listener,{x:-10,y:1.6,z:0}).pan).toBeLessThan(-0.9);
    expect(spatialize(listener,{x:5,y:1.6,z:-5}).pan).toBeGreaterThan(0.3);
    expect(spatialize(listener,{x:5,y:1.6,z:-5}).pan).toBeLessThan(0.95);
  });
  it('behind still reads on the correct side',()=>{
    expect(spatialize(listener,{x:6,y:1.6,z:8}).pan).toBeGreaterThan(0.2);
    expect(spatialize(listener,{x:-6,y:1.6,z:8}).pan).toBeLessThan(-0.2);
    expect(spatialize(listener,{x:0,y:1.6,z:8}).pan).toBeCloseTo(0,5);
  });
  it('yaw rotates the field (yaw +90deg faces -X)',()=>{
    const l={...listener,yaw:Math.PI/2};
    expect(spatialize(l,{x:-5,y:1.6,z:0}).pan).toBeCloseTo(0,5);
    expect(spatialize(l,{x:0,y:1.6,z:-5}).pan).toBeGreaterThan(0.9);
  });
  it('gain falls monotonically and reaches silence far away',()=>{
    const gains=[4,8,16,32,64,120].map(d=>
      spatialize(listener,{x:0,y:1.6,z:-d}).gain);
    for(let i=1;i<gains.length;i++)
      expect(gains[i]!).toBeLessThan(gains[i-1]!);
    expect(gains[0]).toBe(1);
    expect(spatialize(listener,{x:0,y:1.6,z:-200}).gain).toBe(0);
    expect(spatialize(listener,{x:0,y:1.6,z:-16}).gain)
      .toBeGreaterThan(0.1); // distant cues stay audible
  });
});

describe('generated reverb impulse',()=>{
  it('length follows seconds, tail decays, channels decorrelate',()=>{
    const [l,r]=impulseData(48000,2.5);
    expect(l.length).toBe(120000); expect(r.length).toBe(120000);
    const energy=(a:Float32Array,from:number,to:number)=>{
      let s=0;for(let i=from;i<to;i++)s+=a[i]!*a[i]!;return s};
    const head=energy(l,0,4800),tail=energy(l,l.length-4800,l.length);
    expect(head).toBeGreaterThan(tail*20);
    expect(l.some((v,i)=>Math.abs(v-r[i]!)>0.01)).toBe(true);
    expect(l.every(v=>Number.isFinite(v)&&Math.abs(v)<=1)).toBe(true);
  });
  it('deterministic for a seed',()=>{
    const [a]=impulseData(8000,0.5,2.6,42);
    const [b]=impulseData(8000,0.5,2.6,42);
    expect(Array.from(a.slice(0,32))).toEqual(Array.from(b.slice(0,32)));
  });
});

describe('ducking envelope',()=>{
  it('attacks fast, holds, recovers to 1',()=>{
    expect(duckGainAt(-1)).toBe(1);
    expect(duckGainAt(0)).toBe(1);
    expect(duckGainAt(0.03)).toBeCloseTo(0.45,5);
    expect(duckGainAt(0.2)).toBeCloseTo(0.45,5);
    expect(duckGainAt(1.15)).toBeGreaterThan(0.9);
    expect(duckGainAt(5)).toBeCloseTo(1,3);
  });
});

describe('chapter audio profiles + new API safety',()=>{
  it('all six chapters/worlds resolve',()=>{
    for(let ch=1;ch<=6;ch++)expect(chapterAudioFor(ch)).toBeTruthy();
    for(const id of Object.keys(CHAPTER_AUDIO))
      expect(chapterAudioFor(id)).toBe(CHAPTER_AUDIO[id]);
    expect(chapterAudioFor(7)).toBeNull();
    expect(chapterAudioFor('nope')).toBeNull();
    // monolith is the biggest space, burrow the driest
    expect(CHAPTER_AUDIO.monolith!.reverbSec)
      .toBeGreaterThan(CHAPTER_AUDIO.burrow!.reverbSec);
  });
  it('new methods are silent no-ops without AudioContext',()=>{
    const a=new AudioEngine();
    expect(()=>{a.setChapter(4);a.setChapter('void');a.setChapter(99);
      a.setListener(1,2,3,0.5);a.duck();a.bossStinger(3);
      a.enemyShoot({x:5,y:1,z:-5});a.enemyGrowl({x:-5,y:1,z:0});
      a.footstep('moss');a.footstep('metal',{x:2,y:0,z:-2});
      a.playAt('fire',{x:0,y:1,z:-9},{weapon:'lance'});
      a.playAt('footstep',{x:1,y:0,z:1},{surface:'code'});
      a.fire({weapon:'scatter'});a.kill({x:3,y:1,z:-3});
      a.bossNova({x:0,y:2,z:-20})}).not.toThrow();
    expect(a.chapter).toBe('void');
  });
});

import {weaponVoiceFor,WEAPON_VOICES} from './engine';
import {WEAPONS} from '@dreamfall/content';
describe('weapon voices (0.11 Pass 7)',()=>{
  it('every roster weapon has its own voice',()=>{
    const voices=WEAPONS.map(w=>weaponVoiceFor(w.id));
    expect(new Set(voices).size).toBe(WEAPONS.length);
    expect(Object.keys(WEAPON_VOICES).sort())
      .toEqual(WEAPONS.map(w=>w.id).sort());
  });
  it('legacy/loose ids still resolve; unknown falls back to pulse',()=>{
    expect(weaponVoiceFor('lance')).toBe('lance');
    expect(weaponVoiceFor('scatter')).toBe('scatter');
    expect(weaponVoiceFor(undefined)).toBe('pulse');
    expect(weaponVoiceFor('nope')).toBe('pulse');
  });
  it('new voices + explosion/meleeHit are safe without a context',()=>{
    const a=new AudioEngine();
    expect(()=>{for(const w of WEAPONS)a.fire({weapon:w.id});
      a.explosion({x:3,y:1,z:-3});a.meleeHit();
      a.playAt('explosion',{x:0,y:1,z:-5});
      a.playAt('meleeHit',{x:1,y:1,z:-2});
      a.playAt('fire',{x:0,y:1,z:-5},{weapon:'comet-bazooka'});
    }).not.toThrow();
  });
});

import {musicTrackFor,MUSIC_TRACKS,BR_PLAYLIST,nextBrTrackIndex,QUEEN_VOICE_LINES,QUEEN_TAUNTS,nextQueenTaunt} from './engine';
describe('recorded music tracks (0.17.1)',()=>{
  it('menu vocal theme louder than gameplay instrumental',()=>{
    expect(musicTrackFor('menu')!.src).toContain('menu-theme');
    expect(musicTrackFor('game')!.src).toContain('gameplay');
    expect(MUSIC_TRACKS.game.gain).toBeLessThan(MUSIC_TRACKS.menu.gain);
    expect(musicTrackFor('off')).toBeNull();
  });
  it('0.18 BR playlist rotates random with no immediate repeat',()=>{
    expect(BR_PLAYLIST).toEqual(['music/br-1.mp3','music/br-2.mp3','music/br-3.mp3']);
    expect(musicTrackFor('br')!.src).toContain('br-');
    for(let cur=0;cur<3;cur++)for(const r of[0,0.34,0.67,0.99])
      expect(nextBrTrackIndex(cur,()=>r)).not.toBe(cur);
  });
  it('0.18 queen voice lines + taunt rotation, safe pre-start',()=>{
    expect(Object.keys(QUEEN_VOICE_LINES).sort()).toEqual(
      ['defeat','heads','intro','round2','round3','stagger',
       'taunt-1','taunt-2','taunt-3']);
    expect(QUEEN_VOICE_LINES.heads.text).toBe('OFF WITH THEIR HEADS!');
    for(const l of Object.values(QUEEN_VOICE_LINES)){
      expect(l.src).toMatch(/^voice\/queen\/.+\.mp3$/);
      expect(l.cooldownMs).toBeGreaterThan(0);}
    for(let cur=0;cur<3;cur++)
      expect(nextQueenTaunt(cur,()=>0)).not.toBe(cur);
    expect(QUEEN_TAUNTS).toHaveLength(3);
    const a=new AudioEngine();
    expect(a.queenVoice('heads')).toBe(false); // no ctx in Node
    expect(a.queenTaunt()).toBe(false);
    expect(()=>a.setMusicMode('br')).not.toThrow();
    expect(a.musicMode).toBe('br');
  });
  it('setMusicMode is safe pre-start / in Node',()=>{
    const a=new AudioEngine();
    expect(()=>{a.setMusicMode('game');a.setMusicMode('menu');
      a.setMusicMode('off')}).not.toThrow();
    expect(a.musicMode).toBe('off');
    expect(a.musicTrackPlaying).toBe(false);
  });
});

import {LEVEL_MUSIC,adaptiveMusicState,menuTrackForEntry,
  MENU_DREAMWORLD_CAP_SEC,WONDERLAND_VOICE_LINES}
  from './engine';
describe('adaptive level music + menu rotation (0.23)',()=>{
  it('wonderland has battle + calm playlists',()=>{
    expect(LEVEL_MUSIC.wonderland!.battle).toHaveLength(2);
    expect(LEVEL_MUSIC.wonderland!.calm).toHaveLength(2);
  });
  it('battle when enemies near / boss / BR, calm when alone',()=>{
    expect(adaptiveMusicState({aliveEnemies:3,nearestEnemyM:12}))
      .toBe('battle');
    expect(adaptiveMusicState({aliveEnemies:0,nearestEnemyM:Infinity,
      quietMs:9000})).toBe('calm');
    expect(adaptiveMusicState({aliveEnemies:2,nearestEnemyM:80,
      quietMs:9000})).toBe('calm');
    expect(adaptiveMusicState({aliveEnemies:0,nearestEnemyM:Infinity,
      quietMs:2000})).toBe('battle'); // hysteresis
    expect(adaptiveMusicState({br:true,aliveEnemies:0,
      nearestEnemyM:Infinity,quietMs:99999})).toBe('battle');
    expect(adaptiveMusicState({boss:true,aliveEnemies:0,
      nearestEnemyM:Infinity,quietMs:99999})).toBe('battle');
  });
  it('menu alternates theme / Dreamworld capped ~1m45s',()=>{
    expect(menuTrackForEntry(0).src).toContain('menu-theme');
    expect(menuTrackForEntry(1).src).toContain('menu-dreamworld');
    expect(menuTrackForEntry(2).src).toContain('menu-theme');
    expect(MENU_DREAMWORLD_CAP_SEC).toBe(105);
  });
  it('wonderland voices are Alice/Hatter/Cheshire/Knight, queen is queen',()=>{
    const speakers=Object.values(WONDERLAND_VOICE_LINES)
      .map(l=>l.speaker);
    expect(speakers).not.toContain('leXy');
    expect(speakers).toContain('ALICE');
    expect(Object.keys(QUEEN_VOICE_LINES)).toContain('intro');
  });
  it('setAdaptiveMusic/wonderlandVoice safe pre-start',()=>{
    const a=new AudioEngine();
    expect(a.setAdaptiveMusic('wonderland','battle')).toBe(true);
    expect(a.setAdaptiveMusic('nope','calm')).toBe(false);
    expect(a.wonderlandVoice('alice-help')).toBe(false);
    expect(()=>a.wonderlandSfx('teapot')).not.toThrow();
  });
});

import {catchphraseFor,sfxVariant,CHARACTER_CATCHPHRASES,TEA_PARTY_CUES,CARD_CASTLE_CUES} from './engine';
describe('bouncy SFX variants + catchphrases (Chris standard)',()=>{
  it('variant never repeats last',()=>{
    for(let i=0;i<50;i++)expect(sfxVariant(1,3)).not.toBe(1);
    expect(sfxVariant(0,1)).toBe(0);
  });
  it('catchphrase slots for base roster + alice/royal/chris',()=>{
    for(const id of['mischief','xfactor','alice-b','royal','chris'])
      expect(catchphraseFor(id,'ability')).toBeTruthy();
    expect(Object.keys(CHARACTER_CATCHPHRASES).length).toBeGreaterThanOrEqual(10);
  });
  it('operator ids resolve via alias map (0.24.3 bug fix)',()=>{
    // Game calls with operator ids, table is keyed by display name.
    expect(catchphraseFor('clock','ability')).toBe('Systems hot!');
    expect(catchphraseFor('clock','hurt')).toBeTruthy();
    expect(catchphraseFor('gremlin','ability')).toBe('Chaos incoming!');
    expect(catchphraseFor('void','kill')).toBeTruthy();
    expect(catchphraseFor('xfactor-stock','victory')).toBeTruthy();
    expect(catchphraseFor('mono','ability')).toBeTruthy();
    expect(catchphraseFor('keytar','ability')).toBeTruthy();
    expect(catchphraseFor('wanderer','ability')).toBeTruthy();
    expect(catchphraseFor('royal','ability')).toBeTruthy();
    expect(catchphraseFor('nope','ability')).toBeNull();
    const a=new AudioEngine();
    expect(a.catchphrase('clock','ability')).toBe(true);
  });
  it('tea-party cue table covers the 22 sampled files',()=>{
    const files=Object.values(TEA_PARTY_CUES).flat();
    expect(files).toHaveLength(22);
    expect(new Set(files).size).toBe(22);
    for(const f of files)
      expect(f).toMatch(/^sfx\/tea-party\/tea-party_[\w-]+\.mp3$/);
    const a=new AudioEngine();
    expect(()=>{a.preloadTeaParty();
      a.teaPartyCue('defend-start');a.teaPartyAmbience(5);
      a.teaPartyAmbience(null)}).not.toThrow();
    expect(a.teaPartyCue('cup-rattle')).toBe(false); // pre-start
  });
  it('card-castle cue table covers the 16 sampled files',()=>{
    const files=Object.values(CARD_CASTLE_CUES).flat();
    expect(files).toHaveLength(16);
    expect(new Set(files).size).toBe(16);
    for(const f of files)
      expect(f).toMatch(/^sfx\/card-castle\/card-castle_[\w-]+\.mp3$/);
    const a=new AudioEngine();
    expect(()=>{a.preloadCardCastle();
      a.castleCue('gate-open');a.castleAmbience(5);
      a.castleAmbience(null)}).not.toThrow();
    expect(a.castleCue('gate-unlock')).toBe(false); // pre-start
  });
  it('new SFX safe pre-start',()=>{
    const a=new AudioEngine();
    expect(()=>{a.reload('scattergun');a.reload('prism-beam');
      a.grenadeThrow('brainfreeze');a.grenadeBoom('event-horizon');
      a.wonderlandSfx('mushroom-fall');a.wonderlandSfx('bridge-lower');
      a.wonderlandSfx('bounce');a.wonderlandSfx('splash')}).not.toThrow();
    expect(a.catchphrase('mischief','ability')).toBe(true);
    expect(a.catchphrase('mischief','ability')).toBe(false); // cooldown
  });
});

import {packAudioCuePath,isPackAudioWeapon,PACK_AUDIO_CUES,
  PACK_DEFAULT_AUDIO_SKIN} from './engine';
describe('weapons pack v3 sampled cues',()=>{
  it('twelve pack weapons; v3 default->nightmare, limited v4 default set',()=>{
    expect(Object.keys(PACK_AUDIO_CUES).sort()).toEqual(
      ['chrono-loom','comet-bazooka','crown-of-teeth','echo-burst-rifle',
       'glitch-smg','monolith-lance','nightmare-sword','prism-beam',
       'pulse-rifle','scattergun','void-aquarium','x-shuriken-launcher']);
    expect(PACK_DEFAULT_AUDIO_SKIN).toBe('nightmare');
    expect(packAudioCuePath('pulse-rifle','default','fire'))
      .toBe('weapons/audio/pulse-rifle/nightmare/fire.mp3');
    expect(packAudioCuePath('pulse-rifle','starlight-chrome','reload'))
      .toBe('weapons/audio/pulse-rifle/starlight-chrome/reload.mp3');
    expect(packAudioCuePath('prism-beam','wonderland-court','beam_loop'))
      .toBe('weapons/audio/prism-beam/wonderland-court/beam_loop.mp3');
    expect(packAudioCuePath('nightmare-sword','default','swing2'))
      .toBe('weapons/audio/nightmare-sword/nightmare/swing2.mp3');
    expect(packAudioCuePath('chrono-loom','default','rewind'))
      .toBe('weapons/audio/chrono-loom/default/rewind.mp3');
    expect(packAudioCuePath('void-aquarium','nightmare','bloom'))
      .toBe('weapons/audio/void-aquarium/default/bloom.mp3');
    expect(packAudioCuePath('crown-of-teeth','default','execute'))
      .toBe('weapons/audio/crown-of-teeth/default/execute.mp3');
    expect(packAudioCuePath('x-shuriken-launcher','nightmare','fire'))
      .toBe('weapons/audio/x-shuriken-launcher/default/fire.mp3');
  });
  it('unknown weapon/cue resolves null; skin state is safe pre-start',()=>{
    expect(isPackAudioWeapon('keytar-blaster')).toBe(false);
    expect(packAudioCuePath('keytar-blaster','default','fire')).toBeNull();
    expect(packAudioCuePath('pulse-rifle','default','beam_loop')).toBeNull();
    const a=new AudioEngine();
    expect(a.weaponSkin('pulse-rifle')).toBe('default');
    a.setWeaponSkin('pulse-rifle','wonderland-court');
    expect(a.weaponSkin('pulse-rifle')).toBe('wonderland-court');
    a.setWeaponSkin('keytar-blaster','nightmare'); // ignored, no throw
    expect(a.weaponCue('pulse-rifle','equip')).toBe(false); // no ctx
    expect(()=>{a.fire({weapon:'prism-beam'});
      a.fire({weapon:'nightmare-sword'});
      a.fire({weapon:'chrono-loom'});a.fire({weapon:'void-aquarium'});
      a.fire({weapon:'crown-of-teeth'});a.reload('comet-bazooka')})
      .not.toThrow();
  });
});

import {vi,afterEach} from 'vitest';
import {playableIndex,clampStepTime} from './engine';
describe('WORLD.X embedded spatial ambience',()=>{
  afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});
  it('decodes a bundled zone loop, spatializes it and fades it on exit',async()=>{
    FakeAudio.instances=[];FakeCtx.instances=[];FakeNode.started=0;FakeNode.stopped=0;
    vi.stubGlobal('AudioContext',FakeCtx);vi.stubGlobal('Audio',FakeAudio);vi.stubGlobal('document',{hidden:false,addEventListener(){}});
    const engine=new AudioEngine();expect(engine.start()).toBe(true);const before=FakeNode.started;
    engine.setZoneAmbience('data:audio/wav;base64,AAAA',{position:{x:12,y:0,z:-4},volume:.65,rolloff:1.4,refDistance:8,loop:true,reverbSend:.3});
    await Promise.resolve();await Promise.resolve();await Promise.resolve();
    expect(FakeNode.started).toBeGreaterThan(before);engine.setListener(2,1.6,1,Math.PI/3);engine.setZoneAmbience(null);
    expect(FakeNode.stopped).toBeGreaterThan(0);engine.stop();
  });
  it('rejects remote or oversized ambience URLs',()=>{
    const engine=new AudioEngine();
    expect(()=>engine.setZoneAmbience('https://example.com/ambience.mp3')).toThrow('embedded audio data URL');
    expect(()=>engine.setZoneAmbience('data:audio/wav;base64,'+'A'.repeat(16_000_001))).toThrow('under 16 MB');
  });
});
describe('0.24.19 audio audit: pure helpers',()=>{
  it('playableIndex skips failed tracks, -1 when all failed',()=>{
    const list=['a.mp3','b.mp3','c.mp3'];
    expect(playableIndex(list,new Set(),1)).toBe(1);
    expect(playableIndex(list,new Set(['b.mp3']),1)).toBe(0);
    expect(playableIndex(list,new Set(list),0)).toBe(-1);
    expect(playableIndex([],new Set(),0)).toBe(-1);
    expect(playableIndex(list,new Set(),-1)).toBe(2); // wraps
    expect(playableIndex(list,new Set(['c.mp3']),-1)).toBe(0);
  });
  it('clampStepTime resyncs after a hidden-tab gap, keeps normal steps',()=>{
    expect(clampStepTime(10,10.05,0.125)).toBe(10); // slightly behind: ok
    expect(clampStepTime(10,70,0.125)).toBeCloseTo(70.02); // 60s gap
    expect(clampStepTime(10.1,10,0.125)).toBe(10.1); // ahead: untouched
  });
  it('wonderland approxSec covers measured file durations',()=>{
    // ffprobe durations Dec 26: busy-window must not cut lines off.
    const measured:Record<string,number>={'alice-help':3.10,
      'alice-thanks':3.92,'hatter-tea':5.0,'hatter-riddle':4.85,
      'cheshire-grin':4.09,'cheshire-vanish':3.96,'knight-halt':3.53,
      'knight-paint':2.73};
    for(const [id,sec] of Object.entries(measured))
      expect(WONDERLAND_VOICE_LINES[id as keyof typeof
        WONDERLAND_VOICE_LINES].approxSec).toBeGreaterThanOrEqual(sec);
  });
});

// Fake WebAudio + media elements: enough surface for start/crossfade/
// visibility/stop paths, which pure tests cannot reach.
class FakeParam{value=0;lastTarget=0;setValueAtTime(value:number){this.value=value}linearRampToValueAtTime(){}
  exponentialRampToValueAtTime(){}setTargetAtTime(value:number){this.lastTarget=value}
  cancelScheduledValues(){}}
class FakeNode{static started=0;static stopped=0;gain=new FakeParam();frequency=new FakeParam();
  pan=new FakeParam();positionX=new FakeParam();positionY=new FakeParam();positionZ=new FakeParam();panningModel='';distanceModel='';refDistance=1;maxDistance=100;rolloffFactor=1;coneInnerAngle=360;coneOuterAngle=360;
  Q=new FakeParam();threshold=new FakeParam();ratio=new FakeParam();
  type='';buffer:unknown=null;loop=false;onended:unknown=null;
  connect(){}disconnect(){}start(){FakeNode.started++}stop(){FakeNode.stopped++}}
class FakeAudio{
  static instances:FakeAudio[]=[];
  src='';paused=true;loop=false;preload='';crossOrigin='';
  private listeners=new Map<string,(()=>void)[]>();
  constructor(){FakeAudio.instances.push(this)}
  addEventListener(t:string,fn:()=>void){
    this.listeners.set(t,[...(this.listeners.get(t)??[]),fn])}
  fire(t:string){for(const fn of this.listeners.get(t)??[])fn()}
  play(){this.paused=false;this.fire('playing');return Promise.resolve()}
  pause(){this.paused=true}
}
class FakeCtx{
  static instances:FakeCtx[]=[];
  currentTime=0;state='running';sampleRate=48000;destination={};listener={positionX:new FakeParam(),positionY:new FakeParam(),positionZ:new FakeParam(),forwardX:new FakeParam(),forwardY:new FakeParam(),forwardZ:new FakeParam(),upX:new FakeParam(),upY:new FakeParam(),upZ:new FakeParam()};panners:FakeNode[]=[];
  oscillators=0;
  constructor(){FakeCtx.instances.push(this)}
  private node(){return new FakeNode()}
  createGain(){return this.node()} createDynamicsCompressor(){return this.node()}
  createConvolver(){return this.node()} createBiquadFilter(){return this.node()}
  createStereoPanner(){return this.node()} createPanner(){const panner=this.node();this.panners.push(panner);return panner}
  createMediaElementSource(){return this.node()}
  createOscillator(){this.oscillators++;return this.node()}
  createBufferSource(){return this.node()}
  decodeAudioData(_data:ArrayBuffer){return Promise.resolve({duration:1} as AudioBuffer)}
  createBuffer(_c:number,len:number){
    return{getChannelData:()=>new Float32Array(len),
      copyToChannel(){}}}
  resume(){this.state='running';return Promise.resolve()}
  suspend(){this.state='suspended';return Promise.resolve()}
}
describe('WORLD.X authored 3D ambience',()=>{
 afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});
 it('uses HRTF panning, inverse-distance rolloff and listener elevation/orientation',async()=>{
  FakeAudio.instances=[];FakeCtx.instances=[];vi.useFakeTimers();vi.stubGlobal('AudioContext',FakeCtx);vi.stubGlobal('Audio',FakeAudio);vi.stubGlobal('document',{hidden:false,addEventListener(){}});
  const audio=new AudioEngine();expect(audio.start()).toBe(true);
  audio.setListener(1,2,3,Math.PI/2);
  audio.setZoneAmbience('data:audio/wav;base64,AAAA',{position:{x:10,y:4,z:8},volume:.7,rolloff:1.3,refDistance:5});
  await Promise.resolve();await Promise.resolve();
  const ctx=FakeCtx.instances[0]!,panner=ctx.panners[0]!;
  expect(panner.panningModel).toBe('HRTF');expect(panner.distanceModel).toBe('inverse');
  expect(panner.refDistance).toBe(5);expect(panner.rolloffFactor).toBe(1.3);
  expect(panner.positionX.value).toBe(10);expect(panner.positionY.value).toBe(4);expect(panner.positionZ.value).toBe(8);
  expect(ctx.listener.positionX.lastTarget).toBe(1);expect(ctx.listener.positionY.lastTarget).toBe(2);expect(ctx.listener.positionZ.lastTarget).toBe(3);
  expect(ctx.listener.forwardX.lastTarget).toBeCloseTo(-1);expect(ctx.listener.forwardZ.lastTarget).toBeCloseTo(0);
  audio.stop();
 });
});
describe('0.24.19 audio audit: deck/visibility/stop behaviour',()=>{
  let visHandler:(()=>void)|null=null;
  const doc={hidden:false,addEventListener:(t:string,fn:()=>void)=>{
    if(t==='visibilitychange')visHandler=fn}};
  const setup=()=>{
    FakeAudio.instances=[];FakeCtx.instances=[];visHandler=null;
    doc.hidden=false;
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext',FakeCtx);
    vi.stubGlobal('Audio',FakeAudio);
    vi.stubGlobal('document',doc);
    const a=new AudioEngine();
    expect(a.start()).toBe(true);
    return a;
  };
  afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});

  it('A->B->A crossfade inside fade window does not pause active deck',()=>{
    const a=setup(); // menu theme on deck B
    a.setMusicMode('game'); // gameplay on deck A
    a.setMusicMode('menu'); // back to deck B (dreamworld entry)
    vi.advanceTimersByTime(3000); // all fade-out pause timers fire
    const [deckA,deckB]=FakeAudio.instances;
    expect(deckB!.src).toContain('menu-dreamworld');
    expect(deckB!.paused).toBe(false); // active deck still playing
    expect(deckA!.paused).toBe(true); // faded deck paused
    a.stop();
  });
  it('hidden pauses both decks; visible resumes only the active one',()=>{
    const a=setup();
    a.setMusicMode('game'); // deck A active, deck B fading (unpaused)
    const [deckA,deckB]=FakeAudio.instances;
    expect(deckA!.paused).toBe(false);
    doc.hidden=true; visHandler!();
    expect(deckA!.paused).toBe(true);
    expect(deckB!.paused).toBe(true);
    doc.hidden=false; visHandler!();
    expect(deckA!.paused).toBe(false);
    expect(deckB!.paused).toBe(true);
    a.stop();
  });
  it('stop() blocks visibility resume; start() resumes track + beat loop',()=>{
    const a=setup();
    const deckB=FakeAudio.instances[1]!;
    expect(deckB.paused).toBe(false);
    a.setMusicMode('off'); a.stop();
    doc.hidden=false; visHandler!();
    expect(deckB.paused).toBe(true); // stopped: no resurrection
    const ctx=FakeCtx.instances[0]!;
    const before=ctx.oscillators;
    ctx.currentTime+=2; vi.advanceTimersByTime(500);
    expect(ctx.oscillators).toBe(before); // beat timer dead while stopped
    a.start();
    ctx.currentTime+=2; vi.advanceTimersByTime(500);
    expect(ctx.oscillators).toBeGreaterThan(before); // loop restarted
    a.stop();
  });
  it('menu Dreamworld cap is not reset by re-asserting start()',()=>{
    const a=setup();
    a.setMusicMode('game'); a.setMusicMode('menu'); // dreamworld, cap armed
    vi.advanceTimersByTime(60000);
    a.start(); // gesture re-assert (App kick) must not push cap out
    vi.advanceTimersByTime(46000+3000); // cap (105s) + fade pause
    const playing=FakeAudio.instances.filter(e=>!e.paused);
    expect(playing).toHaveLength(1);
    expect(playing[0]!.src).toContain('menu-theme');
    a.stop();
  });
  it('failed menu track is skipped on later menu entries',()=>{
    const a=setup(); // menu-theme on deck B
    const deckB=FakeAudio.instances[1]!;
    expect(deckB.src).toContain('menu-theme');
    deckB.fire('error'); // theme fails -> advance to dreamworld
    a.setMusicMode('game'); a.setMusicMode('menu'); // entry lands on theme
    const playing=FakeAudio.instances.filter(e=>!e.paused);
    expect(playing.some(e=>e.src.includes('menu-dreamworld'))).toBe(true);
    expect(playing.some(e=>e.src.includes('menu-theme'))).toBe(false);
    a.stop();
  });
});
