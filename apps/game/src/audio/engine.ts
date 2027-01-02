/** WebAudio synth engine — no assets, no libraries. A 120 BPM adaptive
 *  beat loop (kick / hat / snare / bass / arp, density driven by
 *  setIntensity) plus layered one-shot SFX, all synthesized from
 *  oscillators and a shared noise buffer.
 *
 *  0.10 sound pass: spatialisation (playAt + setListener: equal-power
 *  pan + inverse-distance attenuation), a generated-IR convolver reverb
 *  whose decay/wet follows the chapter, music ducking under big events,
 *  per-chapter ambient beds + motifs (clock ticks, code blips, forest
 *  chirps, tea-room plucks, loom clicks, ember rumble), layered weapon
 *  fire, footsteps by surface, enemy growl/shoot, boss stingers.
 *  Existing zero-arg calls (fire/hit/kill/…) keep working and gain the
 *  layering/ducking/reverb internally; positional variants accept an
 *  optional world position. Parent wiring for full effect:
 *  audio.setChapter(chapterId), audio.setListener(x,y,z,yaw) per frame,
 *  audio.footstep(surface) on stride, enemy sounds with positions.
 *
 *  Integration: call `audio.start()` from a user gesture (click/keydown)
 *  — browsers refuse to run an AudioContext before one. Every other
 *  method is safe to call before start() / in Node / in tests: with no
 *  AudioContext available they are silent no-ops and start() returns
 *  false. Honest limits: procedural synth, not mastered stems; authored ambience uses HRTF 3D panning, while one-shot SFX use stereo equal-power pan; one fixed key (A minor). */

export const BPM=120;
export const BEAT_MS=60000/BPM; // 500ms — matches the resonance beat

export interface BeatPhase{
  /** Whole beats elapsed (can be negative for negative input). */
  beat:number;
  /** Position inside the current beat, 0..1 (0 = on the beat). */
  phase:number;
  /** Beat inside the 4/4 bar, 0..3. */
  barBeat:number;
  /** Within ±12% of a beat boundary — same window feel as resonance. */
  onBeat:boolean;
}
/** Pure beat math, unit-tested in audio.test.ts. */
export function beatPhaseAt(ms:number,bpm:number=BPM):BeatPhase{
  const beatMs=60000/bpm;
  const total=ms/beatMs;
  const beat=Math.floor(total);
  const phase=total-beat;
  return{beat,phase,barBeat:((beat%4)+4)%4,
    onBeat:phase<=0.12||phase>=0.88};
}

const clamp01=(v:number)=>Math.min(1,Math.max(0,v));
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));

export interface Vec3Like{x:number;y:number;z:number}
export interface SpatialResult{
  /** Stereo pan -1 (hard left) .. 1 (hard right). */
  pan:number;
  /** Distance attenuation 0..1 (1 at/inside refDistance). */
  gain:number;
  distance:number;
  /** Bearing relative to listener facing, radians (-PI..PI, + = right). */
  bearing:number;
}
/** Spatial math (pure, unit-tested). Yaw convention matches the game:
 *  yaw 0 faces -Z, positive yaw turns left (toward -X). Attenuation is
 *  inverse-distance with a soft floor so distant events stay audible
 *  as cues instead of vanishing: gain = ref/(ref+rolloff*(d-ref)). */
export function spatialize(listener:Vec3Like&{yaw:number},
    source:Vec3Like,refDistance=4,maxDistance=70,rolloff=1.4):SpatialResult{
  const dx=source.x-listener.x,dy=source.y-listener.y,dz=source.z-listener.z;
  const distance=Math.hypot(dx,dy,dz);
  // forward = (-sin yaw, -cos yaw) in XZ; right = (cos yaw, -sin yaw)... 
  // verify: yaw 0 -> forward (0,-1) i.e. -Z, right (1,0) i.e. +X. Turning
  // left (yaw +90deg) -> forward (-1,0) -X, right (0,-1) -Z. Correct.
  const fx=-Math.sin(listener.yaw),fz=-Math.cos(listener.yaw);
  const rx=Math.cos(listener.yaw),rz=-Math.sin(listener.yaw);
  const fwd=dx*fx+dz*fz,right=dx*rx+dz*rz;
  const bearing=Math.atan2(right,fwd);
  // equal-power-ish pan from bearing; behind folds toward centre-ish
  // extremes so a rear-left source still reads left
  const pan=clamp(Math.sin(bearing)*1.15,-1,1);
  const gain=distance<=refDistance?1
    :clamp(refDistance/(refDistance+rolloff*(distance-refDistance)),0,1)
      *(distance>maxDistance?Math.max(0,1-(distance-maxDistance)/40):1);
  return{pan,gain,distance,bearing};
}

/** Generated stereo impulse response data (pure, unit-tested):
 *  exponentially decaying noise, decorrelated per channel via seed.
 *  decay = exponent shaping (higher = faster tail falloff). */
export function impulseData(sampleRate:number,seconds:number,
    decay=2.6,seed=1234):[Float32Array<ArrayBuffer>,Float32Array<ArrayBuffer>]{
  const len=Math.max(1,Math.floor(sampleRate*seconds));
  const make=(s:number):Float32Array<ArrayBuffer>=>{
    let state=s>>>0;
    const rnd=()=>{state=(state*1664525+1013904223)>>>0;
      return state/4294967296*2-1};
    const out=new Float32Array(len);
    for(let i=0;i<len;i++){
      const t=i/len;
      out[i]=rnd()*Math.pow(1-t,decay);
    }
    return out;
  };
  return[make(seed),make(seed^0x9e3779b9)];
}

/** Ducking envelope (pure, unit-tested): music gain multiplier at time
 *  t after a duck trigger — fast attack to `depth`, hold, exp recover. */
export function duckGainAt(t:number,depth=0.45,holdSec=0.25,
    recoverSec=0.9):number{
  if(t<0)return 1;
  if(t<0.03)return 1-(1-depth)*(t/0.03);
  if(t<holdSec)return depth;
  const k=(t-holdSec)/recoverSec;
  return depth+(1-depth)*(1-Math.exp(-k*3));
}

export interface ChapterAudio{
  /** Ambient bed filter centre (Hz) + gain + noise colour. */
  bedFreq:number;bedGain:number;bedType:BiquadFilterType;
  /** Reverb tail seconds + wet send level. */
  reverbSec:number;reverbWet:number;
  /** Motif root (Hz) for chapter chimes/plucks/ticks. */
  root:number;
  /** Scheduler motif kind. */
  motif:'ticks'|'blips'|'chirps'|'plucks'|'clicks'|'rumble';
}
export const CHAPTER_AUDIO:Record<string,ChapterAudio>={
  clock:{bedFreq:420,bedGain:0.05,bedType:'bandpass',reverbSec:2.8,
    reverbWet:0.34,root:523.25,motif:'ticks'},
  void:{bedFreq:900,bedGain:0.035,bedType:'lowpass',reverbSec:3.6,
    reverbWet:0.42,root:659.25,motif:'blips'},
  burrow:{bedFreq:600,bedGain:0.06,bedType:'lowpass',reverbSec:1.6,
    reverbWet:0.22,root:587.33,motif:'chirps'},
  wonderland:{bedFreq:750,bedGain:0.04,bedType:'bandpass',reverbSec:2.4,
    reverbWet:0.3,root:698.46,motif:'plucks'},
  weave:{bedFreq:520,bedGain:0.045,bedType:'bandpass',reverbSec:3.2,
    reverbWet:0.46,root:440,motif:'clicks'},
  monolith:{bedFreq:140,bedGain:0.09,bedType:'lowpass',reverbSec:4.2,
    reverbWet:0.4,root:349.23,motif:'rumble'},
};
const CHAPTER_ORDER=['clock','void','burrow','wonderland','weave','monolith'];
export function chapterAudioFor(chapter:number|string):ChapterAudio|null{
  if(typeof chapter==='number'){
    const key=CHAPTER_ORDER[chapter-1];
    return key?CHAPTER_AUDIO[key]!:null;
  }
  return CHAPTER_AUDIO[chapter]??null;
}

interface ToneOpts{type?:OscillatorType;freq:number;freqEnd?:number;
  dur:number;gain:number;when?:number;filterFreq?:number;
  filterType?:BiquadFilterType;q?:number;
  pan?:number;reverb?:number}
interface NoiseOpts{dur:number;gain:number;when?:number;
  filterType?:BiquadFilterType;freq:number;freqEnd?:number;q?:number;
  pan?:number;reverb?:number}

export type SfxKind='fire'|'hit'|'kill'|'checkpoint'|'ability'|'weave'|
  'bossNova'|'enemyShoot'|'enemyGrowl'|'footstep'|'bossStinger'|
  'explosion'|'meleeHit';

/** Per-weapon fire voices (0.11 Pass 7). Game passes the weapon id:
 *  audio.fire({weapon:w.id}). Call ONCE per trigger pull — the burst
 *  voice schedules its own 3 pops 55 ms apart (burst.intervalMs), the
 *  beam voice is one 50 ms tick (call per tick, it is quiet on purpose),
 *  the sword voice is the swing whoosh (no gun transient), the bazooka
 *  voice is the launch; detonation is audio.explosion(pos). */
export type WeaponVoiceId='pulse'|'scatter'|'keytar'|'lance'|'smg'|
  'burst'|'bazooka'|'sword'|'beam'|'sparkler'|'xshuriken'|'needle'|'gear'|'spore'|'shard'|'talon'|'popper'|'heart'|'aria'|'wake'|'zapper'|'mirror'|'mic'|'axe'|'chrono'|'aquarium'|'crown'|'finger';
export const WEAPON_VOICES:Record<string,WeaponVoiceId>={
  'pulse-rifle':'pulse','scattergun':'scatter','keytar-blaster':'keytar',
  'monolith-lance':'lance','glitch-smg':'smg','echo-burst-rifle':'burst',
  'comet-bazooka':'bazooka','nightmare-sword':'sword','prism-beam':'beam',
  'chaos-sparkler':'sparkler', 'x-shuriken-launcher':'xshuriken', 'void-needle':'needle', 'gear-repeater':'gear', 'spore-burster':'spore', 'obsidian-shardcaster':'shard', 'dread-talon':'talon', 'dream-popper':'popper', 'heart-lance':'heart','heart-x-finger-gun':'finger', 'starlight-aria':'aria', 'wake-cannon':'wake', 'channel-zapper':'zapper', 'mirror-shard-fan':'mirror', 'x-mic-cannon':'mic','throwable-axes':'axe','chrono-loom':'chrono',
  'void-aquarium':'aquarium','crown-of-teeth':'crown',
};
export function weaponVoiceFor(weaponId?:string):WeaponVoiceId{
  if(!weaponId)return'pulse';
  const exact=WEAPON_VOICES[weaponId];
  if(exact)return exact;
  const w=weaponId.toLowerCase();
  if(w.includes('lance')||w.includes('monolith'))return'lance';
  if(w.includes('scatter')||w.includes('shotgun'))return'scatter';
  if(w.includes('keytar'))return'keytar';
  if(w.includes('smg')||w.includes('glitch'))return'smg';
  if(w.includes('burst')||w.includes('echo'))return'burst';
  if(w.includes('bazooka')||w.includes('comet')||w.includes('rocket'))
    return'bazooka';
  if(w.includes('sword')||w.includes('blade')||w.includes('melee'))
    return'sword';
  if(w.includes('beam')||w.includes('prism'))return'beam';
  return'pulse';
}
export type Surface='metal'|'stone'|'moss'|'wood'|'code'|'glass';

/** Weapons pack v3 sampled cues (Dec 24): per-skin MP3s (converted
 *  from the pack's 48 kHz WAV drafts) in
 *  public/weapons/audio/<weaponId>/<skin>/<cue>.mp3, routed through
 *  the SFX bus. The pack ships cues only under the three skins — the
 *  default finish maps to the nightmare set (closest dark finish).
 *  fire()/reload() prefer the sample once decoded and fall back to
 *  the synth voice until then / on any load failure, so the first
 *  shots after equip may be synth. Prism Beam uses beam_start +
 *  beam_loop + beam_stop instead of stacking fire ticks; the sword
 *  cycles swing1/2/3. Other cues (equip/inspect/impact/…) ship and
 *  are playable via audio.weaponCue(id, cue) but have no call site
 *  yet. Chrono Loom cues ship ahead of its roster entry. */
export type WeaponPackSkinId='default'|'nightmare'|'wonderland-court'|
  'starlight-chrome';
export const PACK_DEFAULT_AUDIO_SKIN:Exclude<WeaponPackSkinId,'default'>=
  'nightmare';
const PACK_BASE_CUES=['fire','reload','equip','inspect','idle_loop',
  'impact'] as const;
export const PACK_AUDIO_CUES:Record<string,readonly string[]>={
  'pulse-rifle':PACK_BASE_CUES,'scattergun':PACK_BASE_CUES,
  'glitch-smg':PACK_BASE_CUES,'echo-burst-rifle':PACK_BASE_CUES,
  'monolith-lance':[...PACK_BASE_CUES,'charge','vent'],
  'comet-bazooka':[...PACK_BASE_CUES,'backblast'],
  'prism-beam':[...PACK_BASE_CUES,'charge','vent','beam_start',
    'beam_loop','beam_stop'],
  'nightmare-sword':[...PACK_BASE_CUES,'swing1','swing2','swing3',
    'lunge'],
  // Limited v4 (0.24.4): single bespoke default set, no skins.
  'chrono-loom':[...PACK_BASE_CUES,'rewind','snip','stitch'],
  'void-aquarium':[...PACK_BASE_CUES,'alt_fire','bloom','kill',
    'launch','tentacle'],
  'crown-of-teeth':[...PACK_BASE_CUES,'swing1','swing2','swing3',
    'royal_drop','execute','bell','chain'],
  // xFactor B2 0.04 (0.24.9): launcher synth SFX, default set only.
  'x-shuriken-launcher':PACK_BASE_CUES,
};
/** Limited weapons ship only a default cue set (pack v4, no skins):
 *  every finish resolves to weapons/audio/<id>/default/. */
export const PACK_DEFAULT_ONLY:ReadonlySet<string>=new Set([
  'chrono-loom','void-aquarium','crown-of-teeth','x-shuriken-launcher']);
export const isPackAudioWeapon=(weaponId?:string):boolean=>
  !!weaponId&&weaponId in PACK_AUDIO_CUES;
export function packAudioCuePath(weaponId:string,
    skin:WeaponPackSkinId,cue:string):string|null{
  if(!isPackAudioWeapon(weaponId)||
      !PACK_AUDIO_CUES[weaponId]!.includes(cue))return null;
  const set=PACK_DEFAULT_ONLY.has(weaponId)?'default'
    :skin==='default'?PACK_DEFAULT_AUDIO_SKIN:skin;
  return `weapons/audio/${weaponId}/${set}/${cue}.mp3`;
}

/** Recorded music (0.17.1, Chris Dec 21): vocal theme in menus,
 *  instrumental under gameplay. Files in public/music (mp3, loudness-
 *  normalized, silence-trimmed). Routed through musicBus so existing
 *  ducking + master volume/mute apply; gameplay sits lower. While a
 *  track is actually playing the synth beat loop is silenced (no
 *  clash); if the file fails to load/decode, synth music resumes as
 *  fallback. */
export type MusicMode='menu'|'game'|'br'|'off';
export const MUSIC_TRACKS:Record<Exclude<MusicMode,'off'>,
  {src:string;gain:number}> = {
  menu:{src:'music/menu-theme.mp3',gain:0.9},
  game:{src:'music/gameplay.mp3',gain:0.42},
  // BR playlist entry point; applyMusicMode rotates BR_PLAYLIST.
  br:{src:'music/br-1.mp3',gain:0.5},
};
/** Battle Royale playlist (0.18, Chris tracks): rotation is random
 *  with no immediate repeat, advancing on track end. */
export const BR_PLAYLIST=['music/br-1.mp3','music/br-2.mp3',
  'music/br-3.mp3'] as const;
export function nextBrTrackIndex(current:number,
    rng:()=>number=Math.random):number{
  if(BR_PLAYLIST.length<2)return 0;
  let next=Math.floor(rng()*BR_PLAYLIST.length)%BR_PLAYLIST.length;
  if(next===current)next=(next+1)%BR_PLAYLIST.length;
  return next;
}
export function musicTrackFor(mode:MusicMode){
  return mode==='off'?null:MUSIC_TRACKS[mode];
}

/** Adaptive level music (0.23, Chris Dec 24): per-level battle/calm
 *  playlists crossfaded by combat state. Wonderland first; add a level
 *  by dropping tracks in public/music + one entry here. BR on a level
 *  with battle tracks = battle playlist the whole match. */
export type AdaptiveState='battle'|'calm';
export const LEVEL_MUSIC:Record<string,
  {battle:string[];calm:string[];battleGain:number;calmGain:number}> = {
  wonderland:{
    battle:['music/wonderland-battle-1.mp3','music/wonderland-battle-2.mp3'],
    calm:['music/wonderland-calm-1.mp3','music/wonderland-calm-2.mp3'],
    battleGain:0.55,calmGain:0.42},
};
export function levelMusicFor(level:string|null|undefined){
  return level?LEVEL_MUSIC[level]??null:null;
}
/** Combat-state decision (pure): battle when BR, a boss is up, or live
 *  enemies are near; calm when alone / puzzling. Hysteresis (calm only
 *  after a quiet spell) lives in the caller via quietMs. */
export function adaptiveMusicState(input:{br?:boolean;boss?:boolean;
    aliveEnemies:number;nearestEnemyM:number;quietMs?:number;
    calmAfterMs?:number}):AdaptiveState{
  if(input.br||input.boss)return'battle';
  const engaged=input.aliveEnemies>0&&input.nearestEnemyM<30;
  if(engaged)return'battle';
  return(input.quietMs??Infinity)>=(input.calmAfterMs??6000)
    ?'calm':'battle';
}
export function nextPlaylistIndex(current:number,length:number,
    rng:()=>number=Math.random):number{
  if(length<2)return 0;
  let next=Math.floor(rng()*length)%length;
  if(next===current)next=(next+1)%length;
  return next;
}
/** Index of a playable (not previously failed) track, preferring
 *  `preferred`; -1 when every track has failed (synth fallback).
 *  Without this, randomly landing on a failed track early-returned
 *  in crossfadeTo with no error event to advance from — silence. */
export function playableIndex(list:readonly string[],
    failed:ReadonlySet<string>,preferred:number):number{
  if(!list.length)return -1;
  const p=((preferred%list.length)+list.length)%list.length;
  if(!failed.has(list[p]!))return p;
  return list.findIndex(t=>!failed.has(t));
}
/** Scheduler catch-up clamp (pure): after a hidden tab throttles the
 *  25 ms interval, nextStepTime can be minutes behind ctx time;
 *  scheduling every missed 16th in the past fires them all at once
 *  (burst/clip on return). Resync to now instead. */
export function clampStepTime(next:number,now:number,
    stepDur:number):number{
  return next<now-stepDur*2?now+0.02:next;
}
/** Menu rotation (Chris Dec 24): DREAMFALL theme alternates with his
 *  Dreamworld song on menu returns; Dreamworld plays ~1m45s then fades
 *  back to the DREAMFALL theme. */
export const MENU_ROTATION=[
  {src:'music/menu-theme.mp3',gain:0.9,capSec:0},
  {src:'music/menu-dreamworld.mp3',gain:0.85,capSec:105},
] as const;
export const MENU_DREAMWORLD_CAP_SEC=105;
export function menuTrackForEntry(entry:number){
  return MENU_ROTATION[((entry%MENU_ROTATION.length)+
    MENU_ROTATION.length)%MENU_ROTATION.length]!;
}

/** Wonderland character voices (0.23): Alice / Hatter / Cheshire /
 *  approxSec = measured file duration (ffprobe) — under-estimates
 *  let the next line cut the previous one off mid-sentence.
 *  Card Knight. The female boss voice is the RED QUEEN (above) — never
 *  leXy. Files in public/voice/wonderland/. */
export type WonderlandVoiceId='alice-help'|'alice-thanks'|'hatter-tea'|
  'hatter-riddle'|'cheshire-grin'|'cheshire-vanish'|'knight-halt'|
  'knight-paint';
export const WONDERLAND_VOICE_LINES:Record<WonderlandVoiceId,
  {src:string;speaker:string;text:string;approxSec:number;
   cooldownMs:number}> = {
  'alice-help':{src:'voice/wonderland/alice-help.mp3',speaker:'ALICE',
    approxSec:3.2,cooldownMs:60000,
    text:'Dreamer! Up here — the cage key, please, hurry!'},
  'alice-thanks':{src:'voice/wonderland/alice-thanks.mp3',speaker:'ALICE',
    approxSec:4,cooldownMs:60000,
    text:'You came back for me. I knew the dream would.'},
  'hatter-tea':{src:'voice/wonderland/hatter-tea.mp3',speaker:'MAD HATTER',
    approxSec:5,cooldownMs:60000,
    text:'No room! No room! …Oh, very well. One cup, then chaos.'},
  'hatter-riddle':{src:'voice/wonderland/hatter-riddle.mp3',
    speaker:'MAD HATTER',approxSec:4.9,cooldownMs:60000,
    text:'Why is a dream like a writing desk? Because both bite.'},
  'cheshire-grin':{src:'voice/wonderland/cheshire-grin.mp3',
    speaker:'CHESHIRE',approxSec:4.1,cooldownMs:60000,
    text:"We're all mad here. You fit right in."},
  'cheshire-vanish':{src:'voice/wonderland/cheshire-vanish.mp3',
    speaker:'CHESHIRE',approxSec:4,cooldownMs:60000,
    text:"Now you see me… now you don't."},
  'knight-halt':{src:'voice/wonderland/knight-halt.mp3',
    speaker:'CARD KNIGHT',approxSec:3.6,cooldownMs:25000,
    text:'Halt! By order of the Red Queen!'},
  'knight-paint':{src:'voice/wonderland/knight-paint.mp3',
    speaker:'CARD KNIGHT',approxSec:2.8,cooldownMs:25000,
    text:'Paint them red! For the Queen!'},
};

/** Red Queen voice (0.18): regal-contralto TTS, pitch/formant-shifted
 *  + hall echo, in public/voice/queen/. Lines from the Queen bible. */
export type QueenVoiceId='intro'|'heads'|'round2'|'round3'|'stagger'|
  'defeat'|'taunt-1'|'taunt-2'|'taunt-3';
export const QUEEN_VOICE_LINES:Record<QueenVoiceId,
  {src:string;text:string;approxSec:number;cooldownMs:number}> = {
  intro:{src:'voice/queen/intro.mp3',approxSec:4.2,cooldownMs:30000,
    text:'A guest. How… unpainted. Paint them red. All of them. Starting with you.'},
  heads:{src:'voice/queen/heads.mp3',approxSec:1.2,cooldownMs:9000,
    text:'OFF WITH THEIR HEADS!'},
  round2:{src:'voice/queen/round2.mp3',approxSec:2.4,cooldownMs:30000,
    text:'You scratched the roses. PAINT THEM BACK!'},
  round3:{src:'voice/queen/round3.mp3',approxSec:3,cooldownMs:30000,
    text:'Enough! Off with HER head — and yours for watching!'},
  stagger:{src:'voice/queen/stagger.mp3',approxSec:3.1,cooldownMs:12000,
    text:'Ha! Ha ha ha! Oh… you dare. How delicious.'},
  defeat:{src:'voice/queen/defeat.mp3',approxSec:3.1,cooldownMs:60000,
    text:'No! My roses… my crown… paint them… red…'},
  'taunt-1':{src:'voice/queen/taunt-1.mp3',approxSec:2.2,cooldownMs:20000,
    text:'Kneel, little dreamer. The court is watching.'},
  'taunt-2':{src:'voice/queen/taunt-2.mp3',approxSec:2.1,cooldownMs:20000,
    text:'Run, run! The thorns are faster than you.'},
  'taunt-3':{src:'voice/queen/taunt-3.mp3',approxSec:2.2,cooldownMs:20000,
    text:'Is that all? My knights hit harder than you.'},
};
export const QUEEN_TAUNTS:QueenVoiceId[]=['taunt-1','taunt-2','taunt-3'];
export function nextQueenTaunt(current:number,
    rng:()=>number=Math.random):number{
  let next=Math.floor(rng()*QUEEN_TAUNTS.length)%QUEEN_TAUNTS.length;
  if(next===current)next=(next+1)%QUEEN_TAUNTS.length;
  return next;
}

/** Character catchphrase slots (Chris audio standard Dec 24): every
 *  operator gets ability/kill/victory/hurt slots; recorded lines drop
 *  into public/voice/catchphrase/<id>-<slot>.mp3 later, synth chirp
 *  motif plays until then. Text = intended line. */
export type CatchphraseSlot='ability'|'kill'|'victory'|'hurt';
export const CHARACTER_CATCHPHRASES:Record<string,
  Partial<Record<CatchphraseSlot,string>>> = {
  mischief:{ability:'Chaos incoming!',kill:'Oopsie!',victory:'Told ya — chaos wins!'},
  gearbound:{ability:'Systems hot!',kill:'Scrapped.',victory:'All gears turning.',
    hurt:'Gears grinding… still turning.'},
  hex:{ability:'Curse delivered.',kill:'Hexed.',victory:'The stars agree with me.'},
  xfactor:{ability:'Turn it up!',kill:'Encore denied.',victory:'Dream loud.'},
  wanderer:{ability:'Path found.',kill:'Keep walking.',victory:'Another horizon.'},
  rockfall:{ability:'Here comes the mountain!',kill:'Buried.',victory:'Still standing.'},
  neonkeys:{ability:'Drop the beat!',kill:'Off-key.',victory:'Neon forever.'},
  'alice-b':{ability:'Both of her!',kill:'Curiouser…',victory:'I found my way back.'},
  royal:{ability:'Paint them red!',kill:'Off with their heads!',victory:'The court is mine.'},
  chris:{ability:'Mic drop.',kill:'That is a wrap.',victory:'We built this dream.'},
  mila:{ability:'Mini Mila, MAXIMUM!',kill:'Pew pew!',victory:"Skylar's gonna be SO jealous.",hurt:'That tickles!'},
};
/** Operator id -> catchphrase table key (0.24.3 bug fix): the table
 *  is keyed by display name (mischief/gearbound/…) but Game calls
 *  with operator ids (gremlin/clock/…), so every line silently
 *  missed. Direct table keys still resolve (tests/tools). */
export const CATCHPHRASE_ALIASES:Record<string,string> = {
  gremlin:'mischief', clock:'gearbound', void:'hex',
  'xfactor-stock':'xfactor', mono:'rockfall', keytar:'neonkeys',
  wanderer:'wanderer', royal:'royal', 'alice-b':'alice-b',
  chris:'chris', mila:'mila',
};
export function catchphraseFor(operatorId:string,slot:CatchphraseSlot){
  const key=CATCHPHRASE_ALIASES[operatorId]??operatorId;
  return CHARACTER_CATCHPHRASES[key]?.[slot]??null;
}

/** Tea Party sampled cues (0.24.3, Chris pack Dec 24): 22 WAVs ->
 *  MP3 in public/sfx/tea-party/. Variant cues cycle non-repeating
 *  (sfxVariant). Voice slots from the pack have no files yet and are
 *  deliberately NOT wired. */
export type TeaPartyCue='defend-start'|'defend-complete'|'cup-rattle'|
  'chair-scrape'|'table-bang'|'teacup-clink'|'spoon-stir'|
  'steam-hiss'|'splash'|'pour';
const teaFiles=(base:string,n:number)=>Array.from({length:n},
  (_,i)=>`sfx/tea-party/tea-party_${base}_${String(i+1).padStart(2,'0')}.mp3`);
export const TEA_PARTY_CUES:Record<TeaPartyCue,string[]> = {
  'defend-start':teaFiles('defend-start',1),
  'defend-complete':teaFiles('defend-complete',1),
  'cup-rattle':teaFiles('cup-rattle',3),
  'chair-scrape':teaFiles('chair-scrape',3),
  'table-bang':['sfx/tea-party/tea-party_table-bang.mp3'],
  'teacup-clink':teaFiles('teacup-clink',3),
  'spoon-stir':teaFiles('spoon-stir',3),
  'steam-hiss':teaFiles('steam-hiss',3),
  'splash':teaFiles('splash',3),
  'pour':['sfx/tea-party/tea-party_pour.mp3'],
};
/** Card Castle sampled cues (0.24.18 kit v0.3.0, +bridge-thud
 *  0.24.28 pack v0.4.0): 16 of the kit's 44 WAVs -> MP3 in
 *  public/sfx/card-castle/, mirroring the tea-party pattern.
 *  Wired: gate unlock/open/chain + bridge groan/thud at the
 *  courtyard phase, hall ambience loop inside the great hall.
 *  The other 28 WAVs (slam/clang/steps/bell/thunder/torch/
 *  war-horn/wind/hall-door/chandelier) ship unwired in the kit
 *  only — no trigger in the current phase flow; voice slots empty. */
export type CardCastleCue='gate-unlock'|'gate-open'|'chain-rattle'|
  'bridge-groan'|'bridge-thud'|'hall-ambience';
const castleFiles=(base:string,n:number)=>Array.from({length:n},
  (_,i)=>`sfx/card-castle/card-castle_${base}_${String(i+1).padStart(2,'0')}.mp3`);
export const CARD_CASTLE_CUES:Record<CardCastleCue,string[]> = {
  'gate-unlock':castleFiles('gate-unlock',3),
  'gate-open':castleFiles('gate-open',3),
  'chain-rattle':castleFiles('chain-rattle',3),
  'bridge-groan':castleFiles('bridge-groan',3),
  'bridge-thud':castleFiles('bridge-thud',3),
  'hall-ambience':castleFiles('hall-ambience-loop',1),
};
/** Bouncy variant picker (pure): cycles variants, never repeats last. */
export function sfxVariant(last:number,count:number,
    rng:()=>number=Math.random):number{
  if(count<2)return 0;
  let v=Math.floor(rng()*count)%count;
  if(v===last)v=(v+1)%count;
  return v;
}

export class AudioEngine{
  private ctx:AudioContext|null=null;
  private master:GainNode|null=null;
  private musicBus:GainNode|null=null;
  private duckNode:GainNode|null=null;
  private sfxBus:GainNode|null=null;
  private ambientBus:GainNode|null=null;
  private reverb:ConvolverNode|null=null;
  private reverbReturn:GainNode|null=null;
  private bedSource:AudioBufferSourceNode|null=null;
  private bedFilter:BiquadFilterNode|null=null;
  private bedGainNode:GainNode|null=null;
  private noiseBuf:AudioBuffer|null=null;
  private timer:ReturnType<typeof setInterval>|null=null;
  private nextStepTime=0;
  private step=0;               // 16th-note step counter
  private startedAtCtx=0;       // ctx time of step 0
  private _volume=0.8;
  private _muted=false;
  private _intensity=0.35;
  private _chapter='clock';
  private zoneReverb:{wet:number;seconds:number}|null=null;
  private listener:Vec3Like&{yaw:number}={x:0,y:1.6,z:0,yaw:0};
  private zoneAmbience:{url:string;position:Vec3Like;volume:number;rolloff:number;refDistance:number;loop:boolean;reverbSend:number}|null=null;
  private zoneAmbienceSource:AudioBufferSourceNode|null=null;
  private zoneAmbienceGain:GainNode|null=null;
  private zoneAmbiencePanner:PannerNode|null=null;
  private zoneAmbienceToken=0;
  private stepSide=1;           // footstep alternation
  private _musicMode:MusicMode='menu';
  private musicEl:HTMLAudioElement|null=null;
  private musicGain:GainNode|null=null;
  private deckB:{el:HTMLAudioElement;gain:GainNode}|null=null;
  private activeDeck=0; // 0 = musicEl, 1 = deckB
  private currentSrc='';
  private menuEntry=-1; // increments per menu entry (rotation)
  private menuCapTimer:ReturnType<typeof setTimeout>|null=null;
  private levelKey:string|null=null;
  private adaptiveState:AdaptiveState|null=null;
  private levelTrackIndex=0;
  private musicPlaying=false;   // track confirmed playing (synth off)
  private stopped=false;        // stop() called: no playback until start()
  private crossfadeGen=0;       // stale play() promises must not flip state
  private sampleFailed=new Set<string>(); // failed pack/tea fetches
  private musicFailed=new Set<string>(); // failed track srcs
  private brTrackIndex=Math.floor(Math.random()*BR_PLAYLIST.length);
  private voiceEl:HTMLAudioElement|null=null;
  private voiceGain:GainNode|null=null;
  private voiceLastAt=new Map<string,number>();
  private voiceBusyUntil=0;
  private tauntIndex=-1;
  private sfxVariantLast=new Map<string,number>();
  private weaponSkins=new Map<string,WeaponPackSkinId>();
  private packBuffers=new Map<string,AudioBuffer>();
  private packLoading=new Map<string,Promise<AudioBuffer|null>>();
  private packSwingIndex=0;
  private teaBuffers=new Map<string,AudioBuffer>();
  private teaLoading=new Set<string>();
  private teaLoop:{src:AudioBufferSourceNode;gain:GainNode}|null=null;
  private castleLoop:{src:AudioBufferSourceNode;gain:GainNode}|null=null;
  private teaAmbienceAt=0;
  private beamLoop:{src:AudioBufferSourceNode;
    timer:ReturnType<typeof setTimeout>}|null=null;
  get brTrack(){return BR_PLAYLIST[this.brTrackIndex]}

  get volume(){return this._volume}
  get muted(){return this._muted}
  get intensity(){return this._intensity}
  get chapter(){return this._chapter}
  get isStarted(){return this.ctx!==null}
  get isRunning(){return this.ctx?.state==='running'}
  get musicMode(){return this._musicMode}
  get musicTrackPlaying(){return this.musicPlaying}

  /** Create/resume the context and start the beat loop. Call from a user
   *  gesture. Returns false (no throw) when WebAudio is unavailable. */
  start():boolean{
    this.stopped=false;
    if(this.ctx){
      // 'interrupted' (iOS) as well as 'suspended' needs resume().
      if(this.ctx.state!=='running')
        void this.ctx.resume().catch(()=>{});
      if(!this.timer){ // stop() cleared it: restart the beat loop
        this.step=0;
        this.nextStepTime=this.ctx.currentTime+0.08;
        this.startedAtCtx=this.nextStepTime;
        this.timer=setInterval(()=>this.schedule(),25);
        this.schedule();
      }
      this.applyMusicMode();
      return true;
    }
    const AC=typeof globalThis!=='undefined'
      ?(globalThis as {AudioContext?:typeof AudioContext;
          webkitAudioContext?:typeof AudioContext}).AudioContext
        ??(globalThis as {webkitAudioContext?:typeof AudioContext})
          .webkitAudioContext
      :undefined;
    if(!AC)return false;
    try{this.ctx=new AC()}catch{return false}
    const ctx=this.ctx;
    const comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-14; comp.ratio.value=6;
    comp.connect(ctx.destination);
    this.master=ctx.createGain();
    this.master.connect(comp);
    // music -> duck -> master (ducking never touches SFX/ambient)
    this.duckNode=ctx.createGain(); this.duckNode.connect(this.master);
    this.musicBus=ctx.createGain(); this.musicBus.connect(this.duckNode);
    this.sfxBus=ctx.createGain(); this.sfxBus.gain.value=0.9;
    this.sfxBus.connect(this.master);
    this.ambientBus=ctx.createGain(); this.ambientBus.gain.value=0.8;
    this.ambientBus.connect(this.master);
    // generated-IR convolver reverb, return into master
    this.reverb=ctx.createConvolver();
    this.reverbReturn=ctx.createGain();
    this.reverb.connect(this.reverbReturn);
    this.reverbReturn.connect(this.master);
    // shared 1s white-noise buffer for hats/snare/SFX/ambient bed
    this.noiseBuf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const data=this.noiseBuf.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    this.updateListenerPose();
    this.applyVolume(); this.applyIntensity();
    this.applyChapter();
    this.startBed();
    if(this.zoneAmbience)void this.loadZoneAmbience(this.zoneAmbienceToken);
    if(ctx.state!=='running')void ctx.resume().catch(()=>{});
    this.step=0;
    this.nextStepTime=ctx.currentTime+0.08;
    this.startedAtCtx=this.nextStepTime;
    this.timer=setInterval(()=>this.schedule(),25);
    this.schedule();
    this.applyMusicMode();
    return true;
  }
  /** Suspend the loop (context kept for a fast restart via start()). */
  stop(){
    this.stopped=true;
    this.zoneAmbience=null;this.zoneAmbienceToken++;this.fadeZoneAmbience();
    this.musicEl?.pause(); this.deckB?.el.pause();
    this.voiceEl?.pause(); this.musicPlaying=false;
    this.voiceBusyUntil=0;
    // Ambience/beam loops are buffer sources: suspending the context
    // only silences them — they'd resume looping on the next start()
    // even outside their section. Kill them outright.
    for(const loop of[this.teaLoop,this.castleLoop]){
      if(!loop)continue;
      try{loop.src.stop()}catch{/* already stopped */}
      try{loop.gain.disconnect()}catch{/* noop */}
    }
    this.teaLoop=null; this.castleLoop=null;
    this.stopPackBeam();
    if(this.menuCapTimer){clearTimeout(this.menuCapTimer);
      this.menuCapTimer=null}
    if(this.timer){clearInterval(this.timer);this.timer=null}
    if(this.ctx&&this.ctx.state==='running')void this.ctx.suspend();
  }
  setVolume(v:number){this._volume=clamp01(v);this.applyVolume()}
  setMuted(m:boolean){this._muted=m;this.applyVolume()}
  /** 0 = sparse pulse (menu), 1 = full combat loop. Safe pre-start. */
  setIntensity(v:number){this._intensity=clamp01(v);this.applyIntensity()}
  /** Switch recorded music: 'menu' vocal theme / 'game' instrumental
   *  (lower, ducked) / 'off'. Safe pre-start; applies on start(). */
  setMusicMode(mode:MusicMode){
    if(mode==='menu'&&this._musicMode!=='menu')this.menuEntry++;
    if(mode!==this._musicMode){this.levelKey=null;
      this.adaptiveState=null}
    this._musicMode=mode; this.applyMusicMode();
  }
  /** Adaptive level music: crossfade battle<->calm playlists for a
   *  level in LEVEL_MUSIC. Returns false when the level has no tracks
   *  (caller keeps game/br mode). Safe pre-start; state is remembered
   *  and applied on start(). */
  setAdaptiveMusic(level:string,state:AdaptiveState):boolean{
    const def=levelMusicFor(level);
    if(!def)return false;
    const changed=this.levelKey!==level||this.adaptiveState!==state;
    this.levelKey=level; this.adaptiveState=state;
    this._musicMode='game';
    if(changed){
      const list=state==='battle'?def.battle:def.calm;
      this.levelTrackIndex=playableIndex(list,this.musicFailed,
        nextPlaylistIndex(-1,list.length));
      if(this.levelTrackIndex<0){this.musicPlaying=false;
        this.currentSrc='';
        this.musicEl?.pause();this.deckB?.el.pause()}
      else this.crossfadeTo(list[this.levelTrackIndex]!,
        state==='battle'?def.battleGain:def.calmGain,false);
    }
    return true;
  }
  get adaptiveMusic(){return this.levelKey
    ?{level:this.levelKey,state:this.adaptiveState}:null}
  private trackUrl(src:string){
    const base=(typeof import.meta!=='undefined'&&
      (import.meta as {env?:{BASE_URL?:string}}).env?.BASE_URL)||'./';
    return new URL(src,new URL(base,
      typeof location!=='undefined'?location.href:'http://localhost/'))
      .href;
  }
  private ensureDecks():boolean{
    if(!this.ctx||!this.musicBus||typeof Audio==='undefined')return false;
    try{
      if(!this.musicEl){
        this.musicEl=new Audio();
        this.musicEl.preload='auto'; this.musicEl.crossOrigin='anonymous';
        const src=this.ctx.createMediaElementSource(this.musicEl);
        this.musicGain=this.ctx.createGain(); this.musicGain.gain.value=0;
        src.connect(this.musicGain); this.musicGain.connect(this.musicBus);
        this.wireDeck(this.musicEl,0);
        if(typeof document!=='undefined')
          document.addEventListener('visibilitychange',()=>{
            if(document.hidden){
              // Both decks: the fading-out deck is still audible.
              this.musicEl?.pause(); this.deckB?.el.pause();
              this.voiceEl?.pause(); this.voiceBusyUntil=0;
              return;
            }
            if(this.stopped||this._musicMode==='off'||!this.currentSrc)
              return;
            // Browsers may suspend/interrupt the context in the
            // background; playing into it advances the track silently.
            if(this.ctx&&this.ctx.state!=='running')
              void this.ctx.resume().catch(()=>{});
            const el=this.activeDeck===0?this.musicEl:this.deckB?.el;
            if(el)void el.play().catch(()=>{});
          });
      }
      if(!this.deckB){
        const el=new Audio();
        el.preload='auto'; el.crossOrigin='anonymous';
        const src=this.ctx.createMediaElementSource(el);
        const gain=this.ctx.createGain(); gain.gain.value=0;
        src.connect(gain); gain.connect(this.musicBus);
        this.deckB={el,gain};
        this.wireDeck(el,1);
      }
      return true;
    }catch{return false}
  }
  private wireDeck(el:HTMLAudioElement,deck:number){
    el.addEventListener('playing',()=>{
      if(this.activeDeck===deck)this.musicPlaying=true});
    el.addEventListener('error',()=>{
      if(this.activeDeck!==deck||!this.currentSrc)return;
      this.musicFailed.add(this.currentSrc);
      this.musicPlaying=false;
      this.advanceAfterEndOrError();
    });
    el.addEventListener('ended',()=>{
      if(this.activeDeck!==deck)return;
      this.musicPlaying=false;
      this.advanceAfterEndOrError();
    });
  }
  /** Track ended/failed: rotate BR, level playlist, or menu pair. */
  private advanceAfterEndOrError(){
    if(this.levelKey&&this.adaptiveState){
      const def=levelMusicFor(this.levelKey)!;
      const list=this.adaptiveState==='battle'?def.battle:def.calm;
      this.levelTrackIndex=playableIndex(list,this.musicFailed,
        nextPlaylistIndex(this.levelTrackIndex,list.length));
      if(this.levelTrackIndex<0)return; // synth fallback
      this.crossfadeTo(list[this.levelTrackIndex]!,
        this.adaptiveState==='battle'?def.battleGain:def.calmGain,false);
      return;
    }
    if(this._musicMode==='br'){
      this.brTrackIndex=playableIndex(BR_PLAYLIST,this.musicFailed,
        nextBrTrackIndex(this.brTrackIndex));
      if(this.brTrackIndex<0)return; // synth fallback
      this.crossfadeTo(BR_PLAYLIST[this.brTrackIndex]!,
        MUSIC_TRACKS.br.gain,false);
      return;
    }
    if(this._musicMode==='menu'){
      this.menuEntry++;
      this.applyMusicMode();
    }
  }
  /** Dual-deck crossfade (2.5s): fade the idle deck in, old deck out. */
  private crossfadeTo(src:string,gain:number,loop:boolean){
    if(!this.ensureDecks()||!this.ctx)return;
    if(this.musicFailed.has(src)){
      // Pause whatever is playing: leaving the old track audible
      // while musicPlaying=false double-plays it under the synth.
      this.musicEl?.pause(); this.deckB?.el.pause();
      this.musicPlaying=false; this.currentSrc=''; return;
    }
    const url=this.trackUrl(src);
    const curDeck=this.activeDeck;
    const curEl=curDeck===0?this.musicEl!:this.deckB!.el;
    const curGain=curDeck===0?this.musicGain!:this.deckB!.gain;
    const t=this.ctx.currentTime;
    // Never start playback in a hidden tab or after stop(): the
    // visibility handler / start() resumes the active deck instead.
    const canPlay=!this.stopped&&
      !(typeof document!=='undefined'&&document.hidden);
    if(this.currentSrc===src&&curEl.src===url){
      // Same track already on the active deck: keep position (resume
      // if paused by visibility/stop/ended), just retarget gain.
      // Deliberately leaves menuCapTimer alone — applyMusicMode is
      // re-asserted on every user gesture and must not reset the cap.
      curEl.loop=loop;
      curGain.gain.cancelScheduledValues(t);
      curGain.gain.setValueAtTime(curGain.gain.value,t);
      curGain.gain.setTargetAtTime(gain,t,0.6);
      if(curEl.paused&&canPlay){
        const gen=++this.crossfadeGen;
        void curEl.play()
          .then(()=>{if(gen===this.crossfadeGen)this.musicPlaying=true})
          .catch(()=>{if(gen===this.crossfadeGen)this.musicPlaying=false});
      }
      return;
    }
    if(this.menuCapTimer){clearTimeout(this.menuCapTimer);
      this.menuCapTimer=null}
    const gen=++this.crossfadeGen;
    const nextDeck=curDeck===0?1:0;
    const nextEl=nextDeck===0?this.musicEl!:this.deckB!.el;
    const nextGain=nextDeck===0?this.musicGain!:this.deckB!.gain;
    const oldEl=curEl,oldGain=curGain;
    this.activeDeck=nextDeck; this.currentSrc=src;
    nextEl.loop=loop;
    if(nextEl.src!==url)nextEl.src=url;
    nextGain.gain.cancelScheduledValues(t);
    nextGain.gain.setValueAtTime(0,t);
    nextGain.gain.linearRampToValueAtTime(gain,t+2.5);
    oldGain.gain.cancelScheduledValues(t);
    oldGain.gain.setValueAtTime(oldGain.gain.value,t);
    oldGain.gain.linearRampToValueAtTime(0,t+2.5);
    if(canPlay)void nextEl.play()
      .then(()=>{if(gen===this.crossfadeGen)this.musicPlaying=true})
      .catch(()=>{if(gen===this.crossfadeGen)this.musicPlaying=false});
    // Pause the faded deck — unless a newer crossfade made it the
    // active deck again (A->B->A inside 2.7s: battle/calm flip,
    // menu->game->menu). Pausing it then silenced all music while
    // musicPlaying stayed true, suppressing the synth fallback too.
    setTimeout(()=>{if(this.activeDeck!==curDeck)oldEl.pause()},2700);
  }
  private applyMusicMode(){
    if(this.levelKey&&this.adaptiveState){
      const def=levelMusicFor(this.levelKey)!;
      const list=this.adaptiveState==='battle'?def.battle:def.calm;
      this.levelTrackIndex=playableIndex(list,this.musicFailed,
        this.levelTrackIndex);
      if(this.levelTrackIndex<0){this.musicPlaying=false;
        this.currentSrc='';
        this.musicEl?.pause();this.deckB?.el.pause();return}
      this.crossfadeTo(list[this.levelTrackIndex]!,
        this.adaptiveState==='battle'?def.battleGain:def.calmGain,false);
      return;
    }
    if(this._musicMode==='menu'){
      if(this.menuEntry<0)this.menuEntry=0;
      let track=menuTrackForEntry(this.menuEntry);
      if(this.musicFailed.has(track.src)){
        // Skip a failed menu track instead of going silent until the
        // next menu entry happens to land on the other one.
        const other=menuTrackForEntry(this.menuEntry+1);
        if(!this.musicFailed.has(other.src)){
          this.menuEntry++; track=other;
        }
      }
      this.crossfadeTo(track.src,track.gain,false);
      if(track.capSec>0&&!this.menuCapTimer){
        // Dreamworld ~1m45s, then fade back to the DREAMFALL theme.
        // Armed once per track: re-asserting menu mode on every
        // gesture must not keep pushing the cap out.
        this.menuCapTimer=setTimeout(()=>{
          this.menuCapTimer=null;
          if(this._musicMode!=='menu')return;
          this.menuEntry++;
          this.applyMusicMode();
        },track.capSec*1000);
      }
      return;
    }
    const baseTrack=musicTrackFor(this._musicMode);
    if(!baseTrack){
      this.musicEl?.pause(); this.deckB?.el.pause();
      this.musicPlaying=false; this.currentSrc=''; return;
    }
    if(this._musicMode==='br')
      this.brTrackIndex=playableIndex(BR_PLAYLIST,this.musicFailed,
        this.brTrackIndex);
    const src=this._musicMode==='br'
      ?(this.brTrackIndex>=0?BR_PLAYLIST[this.brTrackIndex]!:baseTrack.src)
      :baseTrack.src;
    this.crossfadeTo(src,baseTrack.gain,this._musicMode==='game');
  }
  /** Chapter 1-6 or world id: ambient bed, reverb tail, motif. */
  setChapter(chapter:number|string){
    const key=typeof chapter==='number'?CHAPTER_ORDER[chapter-1]:chapter;
    if(!key||!CHAPTER_AUDIO[key])return;
    this._chapter=key;
    this.applyChapter();
  }
  /** Listener pose for spatial SFX. Call per frame from Game. */
  setListener(x:number,y:number,z:number,yaw:number){
    this.listener={x,y,z,yaw};this.updateListenerPose();this.updateZoneAmbienceSpatial();
  }
  private updateListenerPose(){
    const ctx=this.ctx;if(!ctx)return;
    const listener=ctx.listener,time=ctx.currentTime,yaw=this.listener.yaw;
    const forwardX=-Math.sin(yaw),forwardZ=-Math.cos(yaw);
    listener.positionX.setTargetAtTime(this.listener.x,time,.04);
    listener.positionY.setTargetAtTime(this.listener.y,time,.04);
    listener.positionZ.setTargetAtTime(this.listener.z,time,.04);
    listener.forwardX.setTargetAtTime(forwardX,time,.04);
    listener.forwardY.setTargetAtTime(0,time,.04);
    listener.forwardZ.setTargetAtTime(forwardZ,time,.04);
    listener.upX.setTargetAtTime(0,time,.04);
    listener.upY.setTargetAtTime(1,time,.04);
    listener.upZ.setTargetAtTime(0,time,.04);
  }
  /** Play an embedded WORLD.X zone loop through spatial and reverb buses. */
  setZoneAmbience(dataUrl:string|null,options?:{position?:Vec3Like;volume?:number;rolloff?:number;refDistance?:number;loop?:boolean;reverbSend?:number}){
    if(!dataUrl){this.zoneAmbience=null;this.zoneAmbienceToken++;this.fadeZoneAmbience();return}
    if(!/^data:audio\/[a-z0-9.+-]+;base64,[a-z0-9+/]*={0,2}$/i.test(dataUrl)||dataUrl.length>16_000_000)throw new Error('WORLD.X ambience must be an embedded audio data URL under 16 MB.');
    const next={url:dataUrl,position:options?.position??{x:this.listener.x,y:this.listener.y,z:this.listener.z},volume:clamp01(options?.volume??0.7),rolloff:clamp(options?.rolloff??1,0,4),refDistance:clamp(options?.refDistance??8,1,40),loop:options?.loop??true,reverbSend:clamp01(options?.reverbSend??0.25)};
    if(this.zoneAmbience?.url===next.url&&this.zoneAmbience.loop===next.loop){this.zoneAmbience=next;this.updateZoneAmbienceSpatial();return}
    this.zoneAmbience=next;const token=++this.zoneAmbienceToken;this.fadeZoneAmbience();if(this.ctx)void this.loadZoneAmbience(token);
  }
  private async loadZoneAmbience(token:number){
    const config=this.zoneAmbience,ctx=this.ctx,bus=this.ambientBus;if(!config||!ctx||!bus)return;
    try{
      const separator=config.url.indexOf(',');if(separator<0)throw new Error('Invalid embedded audio data URL');
      const binary=atob(config.url.slice(separator+1)),audioBytes=new Uint8Array(binary.length);
      for(let index=0;index<binary.length;index++)audioBytes[index]=binary.charCodeAt(index);
      const buffer=await ctx.decodeAudioData(audioBytes.buffer as ArrayBuffer);
      if(token!==this.zoneAmbienceToken||this.ctx!==ctx||!this.zoneAmbience)return;
      const source=ctx.createBufferSource();source.buffer=buffer;source.loop=config.loop;
      const gain=ctx.createGain();gain.gain.value=0;const panner=ctx.createPanner();panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=config.refDistance;panner.maxDistance=90;panner.rolloffFactor=config.rolloff;panner.coneInnerAngle=360;panner.coneOuterAngle=360;panner.positionX.value=config.position.x;panner.positionY.value=config.position.y;panner.positionZ.value=config.position.z;
      source.connect(gain);gain.connect(panner);panner.connect(bus);
      if(config.reverbSend>0&&this.reverb){const send=ctx.createGain();send.gain.value=config.reverbSend;gain.connect(send);send.connect(this.reverb)}
      source.onended=()=>{try{source.disconnect();gain.disconnect();panner.disconnect()}catch{/* already disconnected */}};
      source.start();this.zoneAmbienceSource=source;this.zoneAmbienceGain=gain;this.zoneAmbiencePanner=panner;this.updateZoneAmbienceSpatial(true);
    }catch{/* A missing or unsupported bundled ambience must not break gameplay audio. */}
  }
  private updateZoneAmbienceSpatial(fadeIn=false){
    const config=this.zoneAmbience,ctx=this.ctx,gain=this.zoneAmbienceGain,panner=this.zoneAmbiencePanner;if(!config||!ctx||!gain||!panner)return;
    const time=ctx.currentTime;this.updateListenerPose();panner.refDistance=config.refDistance;panner.maxDistance=90;panner.rolloffFactor=config.rolloff;
    panner.positionX.setTargetAtTime(config.position.x,time,.12);
    panner.positionY.setTargetAtTime(config.position.y,time,.12);
    panner.positionZ.setTargetAtTime(config.position.z,time,.12);
    gain.gain.setTargetAtTime(config.volume,time,fadeIn?0.35:0.12);
  }
  private fadeZoneAmbience(){
    const source=this.zoneAmbienceSource,gain=this.zoneAmbienceGain,ctx=this.ctx;this.zoneAmbienceSource=null;this.zoneAmbienceGain=null;this.zoneAmbiencePanner=null;if(!source)return;
    try{if(ctx&&gain){const now=ctx.currentTime;gain.gain.cancelScheduledValues(now);gain.gain.setTargetAtTime(0,now,0.08);source.stop(now+0.4)}else source.stop()}catch{/* source already ended */}
  }
  /** Override chapter reverb while the listener occupies an authored audio zone. */
  setZoneReverb(wet:number|null,seconds=2.2){
    this.zoneReverb=wet===null?null:{wet:clamp01(wet),seconds:clamp(seconds,0.35,8)};
    this.applyChapter();
  }
  private applyVolume(){
    if(!this.ctx||!this.master)return;
    this.master.gain.setTargetAtTime(
      this._muted?0:this._volume,this.ctx.currentTime,0.03);
  }
  private applyIntensity(){
    if(!this.ctx||!this.musicBus)return;
    this.musicBus.gain.setTargetAtTime(
      0.35+this._intensity*0.55,this.ctx.currentTime,0.15);
  }
  private applyChapter(){
    if(!this.ctx)return;
    const prof=CHAPTER_AUDIO[this._chapter]!;
    const ctx=this.ctx,t=ctx.currentTime;
    // regenerate IR for the chapter's space (tower hall vs forest…)
    if(this.reverb&&this.reverbReturn){
      const seconds=this.zoneReverb?.seconds??prof.reverbSec;
      const wet=this.zoneReverb?.wet??prof.reverbWet;
      const [l,r]=impulseData(ctx.sampleRate,seconds);
      const ir=ctx.createBuffer(2,l.length,ctx.sampleRate);
      ir.copyToChannel(l,0); ir.copyToChannel(r,1);
      this.reverb.buffer=ir;
      this.reverbReturn.gain.setTargetAtTime(wet,t,0.2);
    }
    if(this.bedFilter&&this.bedGainNode){
      this.bedFilter.type=prof.bedType;
      this.bedFilter.frequency.setTargetAtTime(prof.bedFreq,t,0.4);
      this.bedGainNode.gain.setTargetAtTime(prof.bedGain,t,0.4);
    }
  }
  /** Looping filtered-noise ambient bed + slow swell LFO. */
  private startBed(){
    if(!this.ctx||!this.noiseBuf||!this.ambientBus||this.bedSource)return;
    const ctx=this.ctx,prof=CHAPTER_AUDIO[this._chapter]!;
    const src=ctx.createBufferSource();
    src.buffer=this.noiseBuf; src.loop=true;
    const filter=ctx.createBiquadFilter();
    filter.type=prof.bedType; filter.frequency.value=prof.bedFreq;
    filter.Q.value=0.6;
    const gain=ctx.createGain(); gain.gain.value=prof.bedGain;
    const lfo=ctx.createOscillator(); lfo.frequency.value=0.07;
    const lfoGain=ctx.createGain(); lfoGain.gain.value=prof.bedGain*0.45;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    src.connect(filter); filter.connect(gain); gain.connect(this.ambientBus);
    src.start(); lfo.start();
    this.bedSource=src; this.bedFilter=filter; this.bedGainNode=gain;
  }
  /** Duck the music bus under a big event (see duckGainAt envelope). */
  duck(depth=0.45,holdSec=0.25,recoverSec=0.9){
    if(!this.ctx||!this.duckNode)return;
    const t=this.ctx.currentTime,g=this.duckNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value,t);
    g.linearRampToValueAtTime(depth,t+0.03);
    g.setValueAtTime(depth,t+holdSec);
    g.setTargetAtTime(1,t+holdSec,recoverSec/3);
  }
  /** Play a Red Queen voice line (ducking music under her). Per-line
   *  cooldown + one line at a time; safe pre-start / in Node (false).
   *  force bypasses cooldowns (cinematic intro / defeat). */
  queenVoice(id:QueenVoiceId,opts:{force?:boolean}={}):boolean{
    const line=QUEEN_VOICE_LINES[id];
    if(!line||!this.ctx||!this.sfxBus||typeof Audio==='undefined')
      return false;
    const now=typeof performance!=='undefined'?performance.now():Date.now();
    if(!opts.force&&(now<this.voiceBusyUntil||
      now-(this.voiceLastAt.get(id)??-Infinity)<line.cooldownMs))
      return false;
    try{
      if(!this.voiceEl){
        this.voiceEl=new Audio(); this.voiceEl.preload='auto';
        this.voiceEl.crossOrigin='anonymous';
        const src=this.ctx.createMediaElementSource(this.voiceEl);
        this.voiceGain=this.ctx.createGain();
        this.voiceGain.gain.value=1.15;
        src.connect(this.voiceGain); this.voiceGain.connect(this.sfxBus);
      }
      if(this.voiceGain)this.voiceGain.gain.value=1.15;
      const base=(typeof import.meta!=='undefined'&&
        (import.meta as {env?:{BASE_URL?:string}}).env?.BASE_URL)||'./';
      this.voiceEl.src=new URL(line.src,new URL(base,
        typeof location!=='undefined'?location.href:'http://localhost/'))
        .href;
      this.voiceLastAt.set(id,now);
      this.voiceBusyUntil=now+line.approxSec*1000;
      this.duck(0.32,line.approxSec*0.8,1.1);
      void this.voiceEl.play().catch(()=>{this.voiceBusyUntil=0});
      return true;
    }catch{return false}
  }
  /** Random non-repeating Queen taunt (cooldown-gated). */
  queenTaunt():boolean{
    this.tauntIndex=nextQueenTaunt(this.tauntIndex);
    return this.queenVoice(QUEEN_TAUNTS[this.tauntIndex]!);
  }
  /** Wonderland character line (Alice/Hatter/Cheshire/Knight), same
   *  one-at-a-time + cooldown + duck rules as the Red Queen. */
  wonderlandVoice(id:WonderlandVoiceId):boolean{
    const line=WONDERLAND_VOICE_LINES[id];
    if(!line||!this.ctx||!this.sfxBus||typeof Audio==='undefined')
      return false;
    const now=typeof performance!=='undefined'?performance.now():Date.now();
    if(now<this.voiceBusyUntil||
      now-(this.voiceLastAt.get(id)??-Infinity)<line.cooldownMs)
      return false;
    try{
      if(!this.voiceEl){
        this.voiceEl=new Audio(); this.voiceEl.preload='auto';
        this.voiceEl.crossOrigin='anonymous';
        const src=this.ctx.createMediaElementSource(this.voiceEl);
        this.voiceGain=this.ctx.createGain();
        this.voiceGain.gain.value=1.1;
        src.connect(this.voiceGain); this.voiceGain.connect(this.sfxBus);
      }
      if(this.voiceGain)this.voiceGain.gain.value=1.1;
      this.voiceEl.src=this.trackUrl(line.src);
      this.voiceLastAt.set(id,now);
      this.voiceBusyUntil=now+line.approxSec*1000;
      this.duck(0.4,line.approxSec*0.8,1);
      void this.voiceEl.play().catch(()=>{this.voiceBusyUntil=0});
      return true;
    }catch{return false}
  }
  /** Spunky Mila voice line (0.24.22, kit audio in public/voice/mila/).
   *  Same one-at-a-time + duck rules; short per-line cooldown so hit
   *  giggles can rotate. Safe pre-start / in Node (false). */
  milaVoice(src:string,approxSec=1.6):boolean{
    if(!this.ctx||!this.sfxBus||typeof Audio==='undefined')return false;
    const now=typeof performance!=='undefined'?performance.now():Date.now();
    if(now<this.voiceBusyUntil)return false;
    if(now-(this.voiceLastAt.get(src)??-Infinity)<2500)return false;
    try{
      if(!this.voiceEl){
        this.voiceEl=new Audio(); this.voiceEl.preload='auto';
        this.voiceEl.crossOrigin='anonymous';
        const node=this.ctx.createMediaElementSource(this.voiceEl);
        this.voiceGain=this.ctx.createGain();
        this.voiceGain.gain.value=1.15;
        node.connect(this.voiceGain); this.voiceGain.connect(this.sfxBus);
      }
      if(this.voiceGain)this.voiceGain.gain.value=1.15;
      this.voiceEl.src=this.trackUrl(src);
      this.voiceLastAt.set(src,now);
      this.voiceBusyUntil=now+approxSec*1000;
      this.duck(0.45,approxSec*0.8,1);
      void this.voiceEl.play().catch(()=>{this.voiceBusyUntil=0});
      return true;
    }catch{return false}
  }
  /** Wonderland flavour SFX (synth, positional): teapot whistle,
   *  mushroom bounce, teacup clink, card flutter, cage rattle,
   *  door creak. Moderate use — section beats, not every step. */
  wonderlandSfx(kind:'teapot'|'mushroom'|'cup'|'cards'|'cage'|'door'|'mushroom-fall'|'bridge-lower'|'bounce'|'splash'|'rustle',
      pos?:Vec3Like,intensity=1){
    const {pan,gain}=this.spatial(pos);
    const t=this.now();
    const variant=sfxVariant(this.sfxVariantLast.get(kind)??-1,3);
    this.sfxVariantLast.set(kind,variant);
    const vp=[0.92,1,1.1][variant]!; // bouncy pitch variants
    switch(kind){
      case 'bounce': // cartoon boing, 3 pitches
        this.tone({type:'sine',freq:160*vp,freqEnd:560*vp,dur:0.24,
          gain:0.18*gain,pan,reverb:0.2});
        this.tone({type:'triangle',freq:320*vp,freqEnd:840*vp,dur:0.16,
          gain:0.07*gain,when:t+0.04,pan,reverb:0.2});
        break;
      case 'splash': // tea-moat plop + droplets
        this.tone({type:'sine',freq:420*vp,freqEnd:120,dur:0.18,
          gain:0.16*gain,pan,reverb:0.3});
        this.noise({dur:0.3,gain:0.1*gain,filterType:'bandpass',
          freq:1400*vp,freqEnd:700,q:1.2,pan,reverb:0.35});
        [1560,2093].forEach((f,i)=>this.tone({type:'sine',freq:f*vp,
          dur:0.09,gain:0.04*gain,when:t+0.12+i*0.08,pan,reverb:0.4}));
        break;
      case 'mushroom-fall': // tree-fall: creak, descending whoosh, thud, cap bounce
        for(let i=0;i<3;i++)
          this.tone({type:'sawtooth',freq:(120+i*35)*vp,
            freqEnd:(90+i*25)*vp,dur:0.22,gain:0.06*gain,
            filterFreq:520,filterType:'bandpass',q:5,when:t+i*0.16,
            pan,reverb:0.4});
        this.noise({dur:0.85,gain:0.2*gain,filterType:'bandpass',
          freq:2400,freqEnd:300,q:1.1,when:t+0.35,pan,reverb:0.45});
        this.tone({type:'sine',freq:130,freqEnd:34,dur:0.55,
          gain:0.55*gain,when:t+1.05,pan,reverb:0.35});
        this.noise({dur:0.4,gain:0.18*gain,filterType:'lowpass',
          freq:900,freqEnd:180,when:t+1.05,pan,reverb:0.4});
        this.tone({type:'sine',freq:170*vp,freqEnd:520*vp,dur:0.22,
          gain:0.12*gain,when:t+1.35,pan,reverb:0.3}); // cap boing
        this.duck(0.55,0.25,0.9);
        break;
      case 'bridge-lower': // chains ratchet, wood groan, thunk + tea splash
        for(let i=0;i<9;i++)
          this.noise({dur:0.035,gain:0.09*gain,filterType:'bandpass',
            freq:(2600+(i%3)*420)*vp,q:3,when:t+i*0.14,pan,reverb:0.4});
        this.tone({type:'sawtooth',freq:98*vp,freqEnd:73*vp,dur:1.25,
          gain:0.09*gain,filterFreq:420,filterType:'bandpass',q:3,
          when:t+0.1,pan,reverb:0.5});
        this.tone({type:'sine',freq:110,freqEnd:38,dur:0.5,
          gain:0.5*gain,when:t+1.3,pan,reverb:0.35});
        this.noise({dur:0.45,gain:0.14*gain,filterType:'bandpass',
          freq:1200,freqEnd:500,q:1,when:t+1.32,pan,reverb:0.4});
        this.duck(0.6,0.3,1);
        break;
      case 'teapot': // kettle whistle rising
        this.tone({type:'sine',freq:1560*vp,freqEnd:2350*vp,dur:0.55,
          gain:0.07*gain,pan,reverb:0.4});
        this.noise({dur:0.5,gain:0.05*gain,filterType:'bandpass',
          freq:3200,freqEnd:4200,q:3,pan,reverb:0.35});
        break;
      case 'mushroom': // springy boing
        this.tone({type:'sine',freq:180*vp,freqEnd:520*vp,dur:0.28,
          gain:0.16*gain,pan,reverb:0.25});
        this.tone({type:'triangle',freq:360,freqEnd:780,dur:0.2,
          gain:0.07*gain,when:t+0.03,pan,reverb:0.25});
        break;
      case 'cup': // porcelain clinks
        [2637,3520,4186].forEach((f,i)=>
          this.tone({type:'sine',freq:f,dur:0.16,gain:0.06*gain,
            when:t+i*0.07,pan,reverb:0.5}));
        break;
      case 'cards': // card flutter shuffle
        for(let i=0;i<5;i++)
          this.noise({dur:0.045,gain:0.08*gain,filterType:'bandpass',
            freq:2400+i*220,q:1.6,when:t+i*0.055,pan,reverb:0.3});
        break;
      case 'cage': // chain/bar rattle
        for(let i=0;i<4;i++)
          this.tone({type:'square',freq:1180+i*340,dur:0.07,
            gain:0.035*gain,filterFreq:3600,when:t+i*0.09,pan,
            reverb:0.55});
        this.noise({dur:0.35,gain:0.05*gain,filterType:'highpass',
          freq:3800,pan,reverb:0.5});
        break;
      case 'rustle': // 0.24.25 Tree Path edge: foliage swell + leaf
        // ticks as the forest guides you back to the path. Gain
        // scales with pushback intensity; Game throttles repeats.
        this.noise({dur:0.55,gain:0.11*gain*intensity,
          filterType:'bandpass',freq:1900*vp,freqEnd:1100,q:0.8,
          pan,reverb:0.35});
        for(let i=0;i<4;i++)
          this.noise({dur:0.05,gain:0.05*gain*intensity,
            filterType:'highpass',freq:3400+i*350,pan,
            when:t+0.06+i*0.11,reverb:0.3});
        break;
      case 'door': // creak + latch
        this.tone({type:'sawtooth',freq:140,freqEnd:210,dur:0.5,
          gain:0.05*gain,filterFreq:620,filterType:'bandpass',q:4,
          pan,reverb:0.45});
        this.noise({dur:0.05,gain:0.1*gain,filterType:'bandpass',
          freq:1900,q:2,when:t+0.48,pan,reverb:0.3});
        break;
    }
  }
  // ---- Tea Party sampled cues (0.24.3) --------------------------------
  private preloadTeaFile(path:string){
    if(!this.ctx||typeof fetch==='undefined')return;
    if(this.teaBuffers.has(path)||this.teaLoading.has(path)||
      this.sampleFailed.has(path))return;
    this.teaLoading.add(path);
    const ctx=this.ctx;
    void fetch(this.trackUrl(path))
      .then(r=>{if(!r.ok)throw new Error(String(r.status));
        return r.arrayBuffer()})
      .then(buf=>ctx.decodeAudioData(buf))
      .then(decoded=>{this.teaBuffers.set(path,decoded)})
      .catch(()=>{this.sampleFailed.add(path);
        /* synth flavour SFX remains the fallback; no refetch spam */})
      .finally(()=>{this.teaLoading.delete(path)});
  }
  /** Warm the defend/cutscene cues (call on Ch.4 section enter so
   *  defend-start is decoded before the table section begins). */
  preloadTeaParty(){
    for(const cue of['defend-start','defend-complete','cup-rattle',
        'chair-scrape','table-bang','steam-hiss','teacup-clink',
        'spoon-stir'] as TeaPartyCue[])
      for(const path of TEA_PARTY_CUES[cue])this.preloadTeaFile(path);
  }
  /** Play a sampled tea-party cue (variant cycles non-repeating).
   *  False when not decoded yet (preload kicked off) / pre-start. */
  teaPartyCue(cue:TeaPartyCue,pos?:Vec3Like,gainScale=0.8):boolean{
    if(!this.ctx||!this.sfxBus)return false;
    const files=TEA_PARTY_CUES[cue];
    const variant=sfxVariant(this.sfxVariantLast.get(`tea:${cue}`)??-1,
      files.length);
    this.sfxVariantLast.set(`tea:${cue}`,variant);
    const path=files[variant]!;
    const buf=this.teaBuffers.get(path);
    if(!buf){this.preloadTeaFile(path);return false}
    const {pan,gain}=this.spatial(pos);
    const src=this.ctx.createBufferSource(); src.buffer=buf;
    const g=this.ctx.createGain(); g.gain.value=gainScale*gain;
    let out:AudioNode=g;
    if(pan&&typeof this.ctx.createStereoPanner==='function'){
      const p=this.ctx.createStereoPanner(); p.pan.value=pan;
      g.connect(p); out=p;
    }
    src.connect(g); out.connect(this.sfxBus);
    src.onended=()=>{try{g.disconnect();out.disconnect()}catch{/*noop*/}};
    src.start();
    return true;
  }
  /** Proximity ambience at the tea table: steam-hiss loop whose gain
   *  follows distance (full <=6 m, silent >=22 m) plus sparse
   *  clink/stir one-shots up close. Game calls per frame with the
   *  distance to the table, or null when the section is inactive. */
  teaPartyAmbience(dist:number|null){
    if(!this.ctx||!this.sfxBus||this.stopped||dist===null||
        dist>=22){
      if(this.teaLoop){
        try{this.teaLoop.src.stop()}catch{/* already stopped */}
        try{this.teaLoop.gain.disconnect()}catch{/* noop */}
        this.teaLoop=null;
      }
      return;
    }
    const level=Math.max(0,Math.min(1,(22-dist)/16));
    if(!this.teaLoop){
      const buf=this.teaBuffers.get(TEA_PARTY_CUES['steam-hiss'][0]!);
      if(!buf){this.preloadTeaParty();return}
      const src=this.ctx.createBufferSource();
      src.buffer=buf; src.loop=true;
      const gain=this.ctx.createGain(); gain.gain.value=0;
      src.connect(gain); gain.connect(this.sfxBus);
      src.start();
      this.teaLoop={src,gain};
    }
    this.teaLoop.gain.gain.setTargetAtTime(0.16*level,
      this.ctx.currentTime,0.4);
    const now=typeof performance!=='undefined'?performance.now():Date.now();
    if(dist<11&&now-this.teaAmbienceAt>4200){
      this.teaAmbienceAt=now;
      this.teaPartyCue(Math.random()<0.5?'teacup-clink':'spoon-stir',
        {x:7,y:1.2,z:7},0.35);
    }
  }
  // ---- Card Castle sampled cues (0.24.18) ----------------------------
  // Shares the tea-party sampled-buffer cache (teaBuffers/teaLoading).
  /** Warm the gate/hall cues (call on Ch.4 section enter, with tea). */
  preloadCardCastle(){
    for(const cue of Object.keys(CARD_CASTLE_CUES) as CardCastleCue[])
      for(const path of CARD_CASTLE_CUES[cue])this.preloadTeaFile(path);
  }
  /** Play a sampled castle cue (variant cycles non-repeating).
   *  False when not decoded yet (preload kicked off) / pre-start —
   *  callers keep the synth flavour SFX as fallback. */
  castleCue(cue:CardCastleCue,pos?:Vec3Like,gainScale=0.85):boolean{
    if(!this.ctx||!this.sfxBus)return false;
    const files=CARD_CASTLE_CUES[cue];
    const variant=sfxVariant(this.sfxVariantLast.get(`castle:${cue}`)??-1,
      files.length);
    this.sfxVariantLast.set(`castle:${cue}`,variant);
    const path=files[variant]!;
    const buf=this.teaBuffers.get(path);
    if(!buf){this.preloadTeaFile(path);return false}
    const {pan,gain}=this.spatial(pos);
    const src=this.ctx.createBufferSource(); src.buffer=buf;
    const g=this.ctx.createGain(); g.gain.value=gainScale*gain;
    let out:AudioNode=g;
    if(pan&&typeof this.ctx.createStereoPanner==='function'){
      const p=this.ctx.createStereoPanner(); p.pan.value=pan;
      g.connect(p); out=p;
    }
    src.connect(g); out.connect(this.sfxBus);
    src.onended=()=>{try{g.disconnect();out.disconnect()}catch{/*noop*/}};
    src.start();
    return true;
  }
  /** Great-hall ambience loop: gain follows distance to the hall
   *  centre (full <=8 m, silent >=26 m). Game calls per frame with
   *  the distance while inside the hall, or null outside it. */
  castleAmbience(dist:number|null){
    if(!this.ctx||!this.sfxBus||this.stopped||dist===null||
        dist>=26){
      if(this.castleLoop){
        try{this.castleLoop.src.stop()}catch{/* already stopped */}
        try{this.castleLoop.gain.disconnect()}catch{/* noop */}
        this.castleLoop=null;
      }
      return;
    }
    const level=Math.max(0,Math.min(1,(26-dist)/18));
    if(!this.castleLoop){
      const buf=this.teaBuffers.get(CARD_CASTLE_CUES['hall-ambience'][0]!);
      if(!buf){this.preloadCardCastle();return}
      const src=this.ctx.createBufferSource();
      src.buffer=buf; src.loop=true;
      const gain=this.ctx.createGain(); gain.gain.value=0;
      src.connect(gain); gain.connect(this.sfxBus);
      src.start();
      this.castleLoop={src,gain};
    }
    this.castleLoop.gain.gain.setTargetAtTime(0.22*level,
      this.ctx.currentTime,0.4);
  }
  /** Current beat phase of the running loop (phase 0 if not started) —
   *  lets gameplay sync resonance checks to the audible beat. */
  beatPhase():BeatPhase{
    if(!this.ctx)return beatPhaseAt(0);
    return beatPhaseAt((this.ctx.currentTime-this.startedAtCtx)*1000);
  }

  // ---- beat loop scheduler (lookahead, 16th notes) ---------------------
  private schedule(){
    if(!this.ctx)return;
    const stepDur=60/BPM/4; // 0.125s
    this.nextStepTime=clampStepTime(this.nextStepTime,
      this.ctx.currentTime,stepDur);
    while(this.nextStepTime<this.ctx.currentTime+0.14){
      this.scheduleStep(this.step,this.nextStepTime);
      this.nextStepTime+=stepDur;
      this.step=(this.step+1)%64; // 4 bars
    }
  }
  private scheduleStep(step:number,when:number){
    if(this.musicPlaying)return; // recorded track owns the music bus
    const s=step%16, bar=Math.floor(step/16), k=this._intensity;
    // kick: four-on-the-floor, halved when calm
    if(s%4===0&&(k>=0.15||s%8===0))
      this.tone({freq:150,freqEnd:44,dur:0.15,gain:0.95,when},true);
    // hats: offbeats always, 16ths at high intensity
    if(s%4===2)this.noise({dur:0.04,gain:0.16,when,
      filterType:'highpass',freq:7200},true);
    else if(k>0.65&&s%2===1)this.noise({dur:0.025,gain:0.07,when,
      filterType:'highpass',freq:8200},true);
    // snare/clap on 2 & 4 once there's any action
    if(k>0.3&&(s===4||s===12)){
      this.noise({dur:0.13,gain:0.28,when,filterType:'bandpass',
        freq:1800,q:0.8},true);
      this.tone({type:'triangle',freq:196,freqEnd:150,dur:0.08,
        gain:0.14,when},true);
    }
    // bass line, A minor, bar 4 walks up
    const bass:Record<number,number>={0:55,3:55,6:65.41,8:49,11:55,14:82.41};
    const bf=bass[s];
    if(bf!==undefined&&(k>=0.1||s===0))
      this.tone({type:'sawtooth',freq:bar===3&&s===14?98:bf,dur:0.22,
        gain:0.30,when,filterFreq:320+k*500},true);
    // arp sparkle at high intensity
    if(k>0.7&&s%2===0){
      const notes=[440,523.25,659.25,783.99,659.25,523.25,587.33,440];
      this.tone({type:'square',freq:notes[(step>>1)%notes.length]!,
        dur:0.09,gain:0.045,when,filterFreq:3800},true);
    }
    this.scheduleMotif(step,when);
  }
  /** Per-chapter ambient motif, sparse and quiet, mostly when calm so
   *  combat stays readable. Deterministic pattern per 4-bar cycle. */
  private scheduleMotif(step:number,when:number){
    const prof=CHAPTER_AUDIO[this._chapter]!;
    const k=this._intensity,s=step%16;
    const quiet=k<0.55;
    switch(prof.motif){
      case 'ticks': // clocktower: escapement tick on every beat, bell
        // partial on bar starts when calm
        if(s%4===2)this.noise({dur:0.02,gain:0.05,when,
          filterType:'bandpass',freq:3400,q:6,pan:0.25,reverb:0.5});
        if(quiet&&s===0&&step%32===0)
          this.tone({type:'sine',freq:prof.root,dur:1.6,gain:0.05,when,
            pan:-0.2,reverb:0.8});
        break;
      case 'blips': // codefall: glyph blips + watery chirp
        if(quiet&&[3,7,10,14].includes(s)&&(step>>4)%2===0)
          this.tone({type:'square',freq:prof.root*(s%3?1.5:2),dur:0.05,
            gain:0.022,when,filterFreq:5200,
            pan:((s*37)%10)/10-0.5,reverb:0.4});
        if(s===6&&step%64===6)
          this.tone({type:'sine',freq:880,freqEnd:1320,dur:0.3,
            gain:0.03,when,pan:0.3,reverb:0.6});
        break;
      case 'chirps': // hollow elder: two-note bird/spore chirps
        if(quiet&&s===5&&step%32===5){
          this.tone({type:'sine',freq:prof.root*2,freqEnd:prof.root*2.6,
            dur:0.09,gain:0.035,when,pan:-0.45,reverb:0.35});
          this.tone({type:'sine',freq:prof.root*2.4,freqEnd:prof.root*1.9,
            dur:0.11,gain:0.03,when:when+0.13,pan:-0.4,reverb:0.35});
        }
        if(quiet&&s===12&&step%64===44)
          this.tone({type:'sine',freq:prof.root*3,freqEnd:prof.root*2.5,
            dur:0.08,gain:0.025,when,pan:0.5,reverb:0.35});
        break;
      case 'plucks': // red queen: tea-room music-box plucks
        if(quiet&&[0,6,10].includes(s)&&(step>>4)%2===1)
          this.tone({type:'triangle',
            freq:prof.root*[1,1.25,1.5][s===0?0:s===6?1:2]!,
            dur:0.5,gain:0.04,when,pan:0.15,reverb:0.55});
        break;
      case 'clicks': // loom: shuttle clicks + echo thread ping
        if(s%8===4)this.noise({dur:0.03,gain:0.045,when,
          filterType:'bandpass',freq:2100,q:4,
          pan:s===4?-0.5:0.5,reverb:0.45});
        if(quiet&&s===14&&step%32===14)
          this.tone({type:'sine',freq:prof.root*2,dur:0.9,gain:0.035,
            when,pan:0,reverb:0.85});
        break;
      case 'rumble': // black door: sub rumble swell + distant ember crackle
        if(s===0&&step%32===0)
          this.tone({type:'sine',freq:41,freqEnd:36,dur:1.8,gain:0.12,
            when,reverb:0.3});
        if(quiet&&[9,13].includes(s)&&(step>>4)%2===0)
          this.noise({dur:0.05,gain:0.03,when,filterType:'bandpass',
            freq:900,q:2,pan:((s*53)%10)/10-0.5,reverb:0.4});
        break;
    }
  }

  // ---- synth primitives (all no-op without a context) ------------------
  /** Output chain for one voice: gain -> [pan] -> bus, plus reverb send. */
  private chain(music:boolean,pan=0,reverb=0):GainNode|null{
    if(!this.ctx)return null;
    const ctx=this.ctx;
    const input=ctx.createGain();
    let head:AudioNode=input;
    if(pan!==0&&typeof ctx.createStereoPanner==='function'){
      const p=ctx.createStereoPanner();
      p.pan.value=clamp(pan,-1,1);
      input.connect(p); head=p;
    }
    head.connect(music?this.musicBus!:this.sfxBus!);
    if(reverb>0&&this.reverb){
      const send=ctx.createGain(); send.gain.value=reverb;
      input.connect(send); send.connect(this.reverb);
    }
    return input;
  }
  private tone(o:ToneOpts,music=false){
    if(!this.ctx)return;
    const ctx=this.ctx, when=o.when??ctx.currentTime;
    const out=this.chain(music,o.pan??0,o.reverb??0);
    if(!out)return;
    const osc=ctx.createOscillator(), g=ctx.createGain();
    osc.type=o.type??'sine';
    osc.frequency.setValueAtTime(o.freq,when);
    if(o.freqEnd!==undefined)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20,o.freqEnd),when+o.dur);
    g.gain.setValueAtTime(o.gain,when);
    g.gain.exponentialRampToValueAtTime(0.0001,when+o.dur);
    let head:AudioNode=osc;
    if(o.filterFreq!==undefined){
      const f=ctx.createBiquadFilter();
      f.type=o.filterType??'lowpass';
      f.frequency.value=o.filterFreq; f.Q.value=o.q??0.7;
      osc.connect(f); head=f;
    }
    head.connect(g); g.connect(out);
    osc.start(when); osc.stop(when+o.dur+0.02);
    osc.onended=()=>{g.disconnect();out.disconnect()};
  }
  private noise(o:NoiseOpts,music=false){
    if(!this.ctx||!this.noiseBuf)return;
    const ctx=this.ctx, when=o.when??ctx.currentTime;
    const out=this.chain(music,o.pan??0,o.reverb??0);
    if(!out)return;
    const src=ctx.createBufferSource(); src.buffer=this.noiseBuf;
    src.loop=true;
    const f=ctx.createBiquadFilter(); f.type=o.filterType??'lowpass';
    f.frequency.setValueAtTime(o.freq,when);
    if(o.freqEnd!==undefined)
      f.frequency.exponentialRampToValueAtTime(Math.max(40,o.freqEnd),when+o.dur);
    f.Q.value=o.q??0.7;
    const g=ctx.createGain();
    g.gain.setValueAtTime(o.gain,when);
    g.gain.exponentialRampToValueAtTime(0.0001,when+o.dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(when,Math.random()*0.5); src.stop(when+o.dur+0.02);
    src.onended=()=>{g.disconnect();out.disconnect()};
  }
  private now(){return this.ctx?this.ctx.currentTime:0}
  /** Pan/gain for an optional world position (centre/full if none). */
  private spatial(pos?:Vec3Like):{pan:number;gain:number}{
    if(!pos)return{pan:0,gain:1};
    const s=spatialize(this.listener,pos);
    return{pan:s.pan,gain:s.gain};
  }

  // ---- Weapons-pack sampled cues (v3) --------------------------------
  /** Equip finish for a pack weapon (viewmodel calls this on swap);
   *  preloads its fire/reload cues so samples are ready by first use. */
  setWeaponSkin(weaponId:string,skin:WeaponPackSkinId){
    if(!isPackAudioWeapon(weaponId))return;
    this.weaponSkins.set(weaponId,skin);
    this.preloadPackCue(weaponId,'fire');
    this.preloadPackCue(weaponId,'reload');
    this.preloadPackCue(weaponId,'equip');
    if(weaponId==='prism-beam'){
      this.preloadPackCue(weaponId,'beam_loop');
      this.preloadPackCue(weaponId,'beam_start');
      this.preloadPackCue(weaponId,'beam_stop');
    }
    if(weaponId==='nightmare-sword'||weaponId==='crown-of-teeth')
      for(const c of['swing1','swing2','swing3'])
        this.preloadPackCue(weaponId,c);
  }
  weaponSkin(weaponId:string):WeaponPackSkinId{
    return this.weaponSkins.get(weaponId)??'default';
  }
  private packCueKey(weaponId:string,cue:string){
    return `${weaponId}/${this.weaponSkin(weaponId)}/${cue}`;
  }
  private preloadPackCue(weaponId:string,cue:string){
    if(!this.ctx||typeof fetch==='undefined')return;
    const path=packAudioCuePath(weaponId,this.weaponSkin(weaponId),cue);
    if(!path)return;
    const key=this.packCueKey(weaponId,cue);
    if(this.packBuffers.has(key)||this.packLoading.has(key)||
      this.sampleFailed.has(key))return;
    const ctx=this.ctx;
    const p=fetch(this.trackUrl(path))
      .then(r=>{if(!r.ok)throw new Error(String(r.status));
        return r.arrayBuffer()})
      .then(buf=>ctx.decodeAudioData(buf))
      .then(decoded=>{this.packBuffers.set(key,decoded);return decoded})
      .catch(()=>{this.sampleFailed.add(key);return null})
      .finally(()=>{this.packLoading.delete(key)});
    this.packLoading.set(key,p);
  }
  /** Play a decoded pack cue through the SFX bus. False when the
   *  sample is not decoded yet (preload kicked off) or unavailable —
   *  callers fall back to the synth voice. */
  private playPackCue(weaponId:string,cue:string,
      opts:{pan?:number;gain?:number;loop?:boolean}={}):
      AudioBufferSourceNode|null{
    if(!this.ctx||!this.sfxBus)return null;
    const buf=this.packBuffers.get(this.packCueKey(weaponId,cue));
    if(!buf){this.preloadPackCue(weaponId,cue);return null}
    const src=this.ctx.createBufferSource(); src.buffer=buf;
    src.loop=!!opts.loop;
    const g=this.ctx.createGain(); g.gain.value=opts.gain??0.5;
    let out:AudioNode=g;
    if(opts.pan&&typeof this.ctx.createStereoPanner==='function'){
      const p=this.ctx.createStereoPanner(); p.pan.value=opts.pan;
      g.connect(p); out=p;
    }
    src.connect(g); out.connect(this.sfxBus);
    src.onended=()=>{try{g.disconnect();out.disconnect()}catch{/*noop*/}};
    src.start();
    return src;
  }
  /** Any shipped pack cue (equip/inspect/impact/charge/…). */
  weaponCue(weaponId:string,cue:string,pos?:Vec3Like):boolean{
    const {pan,gain}=this.spatial(pos);
    return !!this.playPackCue(weaponId,cue,{pan,gain:0.5*gain});
  }
  /** Prism Beam held-fire: start/refresh the beam loop; it stops
   *  (with beam_stop) 140 ms after the last fire tick. */
  private packBeamTick(pan:number,gain:number):boolean{
    if(this.beamLoop){
      clearTimeout(this.beamLoop.timer);
      this.beamLoop.timer=setTimeout(()=>this.stopPackBeam(),140);
      return true;
    }
    const src=this.playPackCue('prism-beam','beam_loop',
      {pan,gain:0.42*gain,loop:true});
    if(!src)return false;
    this.playPackCue('prism-beam','beam_start',{pan,gain:0.4*gain});
    this.beamLoop={src,
      timer:setTimeout(()=>this.stopPackBeam(),140)};
    return true;
  }
  private stopPackBeam(){
    if(!this.beamLoop)return;
    const {src}=this.beamLoop; this.beamLoop=null;
    try{src.stop()}catch{/* already stopped */}
    this.playPackCue('prism-beam','beam_stop',{gain:0.35});
  }

  // ---- SFX one-shots (layered; optional world position) -----------------
  /** Weapon fire: one voice per weapon (see WEAPON_VOICES). Guns share
   *  transient + body sweep + tail + sub thump, re-voiced per weapon;
   *  sword/bazooka/beam are their own shapes entirely. */
  fire(opts?:{weapon?:string;pos?:Vec3Like}){
    const {pan,gain}=this.spatial(opts?.pos);
    // Pack v3 sample first (synth below is the fallback until the
    // cue decodes / if it fails). Prism ticks drive the beam loop;
    // the sword cycles swing cues; bazooka keeps its music duck.
    if(opts?.weapon&&isPackAudioWeapon(opts.weapon)){
      if(opts.weapon==='prism-beam'){
        if(this.packBeamTick(pan,gain))return;
      }else if(opts.weapon==='nightmare-sword'
          ||opts.weapon==='crown-of-teeth'){
        const cue=`swing${(this.packSwingIndex++%3)+1}`;
        if(this.playPackCue(opts.weapon,cue,{pan,gain:0.5*gain}))return;
      }else if(this.playPackCue(opts.weapon,'fire',
          {pan,gain:0.5*gain})){
        if(opts.weapon==='comet-bazooka')this.duck(0.7,0.1,0.5);
        return;
      }
    }
    const voice=weaponVoiceFor(opts?.weapon);
    const detune=1+(Math.random()-0.5)*0.06;
    const t=this.now();
    const gun=(base:number,end:number,dur:number,body:number,
        tailDur:number,tailFreq:number,sub:number,when=t)=>{
      this.noise({dur:0.025,gain:0.16*gain,filterType:'highpass',
        freq:3200,pan,reverb:0.12,when});
      this.tone({type:'sawtooth',freq:base*detune,freqEnd:end,dur,
        gain:body*gain,filterFreq:2600,pan,reverb:0.18,when});
      this.noise({dur:tailDur,gain:0.13*gain,filterType:'bandpass',
        freq:tailFreq,freqEnd:tailFreq*0.4,pan,reverb:0.22,when});
      this.tone({type:'sine',freq:sub,freqEnd:45,dur:Math.max(0.08,dur),
        gain:0.14*gain,pan,when});
    };
    switch(voice){
      case 'pulse': gun(920,170,0.09,0.2,0.06,2400,120); break;
      case 'scatter': gun(640,90,0.16,0.26,0.17,1400,100);
        this.noise({dur:0.2,gain:0.16*gain,filterType:'lowpass',
          freq:900,freqEnd:300,pan,reverb:0.3}); break;
      case 'lance': gun(520,70,0.22,0.26,0.12,1800,90);
        this.tone({type:'sine',freq:1560,freqEnd:390,dur:0.3,
          gain:0.08*gain,pan,reverb:0.4}); break; // rail whine tail
      case 'smg': gun(1250,320,0.05,0.13,0.035,3000,140); break;
      case 'keytar':{ // a played note, not just a shot: A-minor pentatonic
        gun(880,240,0.07,0.12,0.05,2600,120);
        const notes=[440,523.25,587.33,659.25,783.99,880];
        const f=notes[Math.floor(Math.random()*notes.length)]!;
        this.tone({type:'square',freq:f,dur:0.16,gain:0.09*gain,
          filterFreq:2200,pan,reverb:0.35});
        this.tone({type:'triangle',freq:f*2,dur:0.1,gain:0.05*gain,
          pan,reverb:0.35});
        break}
      case 'burst': // 3 pops, 55 ms apart = burst.intervalMs
        for(let i=0;i<3;i++)
          gun(1040-i*60,210,0.06,0.17,0.045,2700,125,t+i*0.055);
        break;
      case 'bazooka': // launch whoosh + tube thump; boom is explosion()
        this.noise({dur:0.42,gain:0.3*gain,filterType:'lowpass',
          freq:500,freqEnd:2600,pan,reverb:0.25});
        this.noise({dur:0.3,gain:0.18*gain,filterType:'bandpass',
          freq:700,freqEnd:1800,q:1.2,pan,reverb:0.2});
        this.tone({type:'sine',freq:110,freqEnd:38,dur:0.34,
          gain:0.3*gain,pan});
        this.duck(0.7,0.1,0.5);
        break;
      case 'sword': // swing: bandpass whoosh + faint blade ring, no click
        this.noise({dur:0.22,gain:0.22*gain,filterType:'bandpass',
          freq:2600,freqEnd:700,q:2.4,pan,reverb:0.3});
        for(const f of[2093,3136])
          this.tone({type:'sine',freq:f*detune,dur:0.18,
            gain:0.035*gain,pan,reverb:0.45});
        break;
      case 'beam': // one 50 ms tick: quiet hum, called 20x/s while held
        this.tone({type:'sawtooth',freq:740*detune,freqEnd:720,
          dur:0.07,gain:0.045*gain,filterFreq:1800,pan,reverb:0.15});
        this.tone({type:'sine',freq:1480*detune,dur:0.07,
          gain:0.03*gain,pan,reverb:0.15});
        break;

      case 'sparkler': gun(1500,500,0.05,0.14,0.03,3400,160);
        this.noise({dur:0.12,gain:0.1*gain,filterType:'highpass',freq:4200,pan,reverb:0.2}); break;
      case 'xshuriken': // spinning X whoosh + pink zap
        this.noise({dur:0.28,gain:0.2*gain,filterType:'bandpass',freq:900,freqEnd:3400,q:3,pan,reverb:0.3});
        this.tone({type:'sawtooth',freq:1180,freqEnd:590,dur:0.18,gain:0.07*gain,filterFreq:2600,pan,reverb:0.3}); break;
      case 'needle': gun(1700,700,0.04,0.1,0.025,3600,180); break;
      case 'gear': for(let i=0;i<3;i++)gun(760-i*40,180,0.07,0.18,0.05,2100,110,t+i*0.055); break;
      case 'spore': gun(420,90,0.14,0.2,0.1,1100,90);
        this.noise({dur:0.25,gain:0.12*gain,filterType:'lowpass',freq:700,freqEnd:240,pan,reverb:0.35}); break;
      case 'shard': gun(560,80,0.2,0.24,0.11,1700,85);
        this.tone({type:'sine',freq:2093,freqEnd:1046,dur:0.22,gain:0.05*gain,pan,reverb:0.4}); break;
      case 'talon': this.tone({type:'sawtooth',freq:520*detune,freqEnd:500,dur:0.07,gain:0.05*gain,filterFreq:1400,pan,reverb:0.2}); break;
      case 'popper': gun(1100,300,0.06,0.15,0.04,2800,130); break;
      case 'heart': this.noise({dur:0.22,gain:0.16*gain,filterType:'bandpass',freq:1200,freqEnd:2600,q:2.5,pan,reverb:0.3});
        this.tone({type:'sine',freq:880,freqEnd:440,dur:0.16,gain:0.06*gain,pan,reverb:0.35}); break;
      case 'aria': this.tone({type:'sine',freq:1046*detune,freqEnd:1050,dur:0.06,gain:0.05*gain,pan,reverb:0.4}); break;
      case 'wake': gun(380,70,0.18,0.24,0.13,1000,80);
        this.noise({dur:0.35,gain:0.16*gain,filterType:'lowpass',freq:900,freqEnd:300,pan,reverb:0.35}); break;
      case 'zapper': for(let i=0;i<2;i++)gun(1320-i*120,260,0.05,0.15,0.04,3000,140,t+i*0.045); break;
      case 'mirror': gun(1400,420,0.07,0.16,0.04,3200,150);
        for(const f of[2637,3520])this.tone({type:'sine',freq:f*detune,dur:0.14,gain:0.03*gain,pan,reverb:0.45}); break;
      case 'axe': this.noise({dur:0.3,gain:0.18*gain,filterType:'bandpass',freq:700,freqEnd:2800,q:2.6,pan,reverb:0.3});
        this.tone({type:'sine',freq:1568,freqEnd:784,dur:0.16,gain:0.04*gain,pan,reverb:0.35}); break;
      case 'chrono': gun(620,90,0.18,0.22,0.1,1900,80);
        this.tone({type:'sine',freq:1760,freqEnd:440,dur:0.28,gain:0.06*gain,pan,reverb:0.45}); break;
      case 'aquarium': gun(360,80,0.16,0.2,0.12,900,70);
        this.noise({dur:0.3,gain:0.12*gain,filterType:'bandpass',freq:600,freqEnd:1600,q:2,pan,reverb:0.35}); break;
      case 'crown': this.noise({dur:0.26,gain:0.24*gain,filterType:'bandpass',freq:1800,freqEnd:500,q:2.2,pan,reverb:0.3});
        this.tone({type:'sine',freq:1175,dur:0.3,gain:0.05*gain,pan,reverb:0.5}); break;
      case 'finger': this.noise({dur:0.045,gain:0.18*gain,filterType:'highpass',freq:1800,freqEnd:6200,q:1.4,pan,reverb:0.12});
        this.tone({type:'triangle',freq:920,freqEnd:380,dur:0.08,gain:0.09*gain,pan,reverb:0.16}); break;
      case 'mic': gun(700,120,0.13,0.22,0.1,1600,95);
        this.tone({type:'square',freq:220,freqEnd:110,dur:0.14,gain:0.08*gain,filterFreq:900,pan,reverb:0.3}); break;
    }
  }
  /** Bazooka detonation (splash centre). Positional + music duck. */
  explosion(pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    this.tone({type:'sine',freq:150,freqEnd:30,dur:0.7,
      gain:0.7*gain,pan,reverb:0.3});
    this.noise({dur:0.65,gain:0.34*gain,filterType:'lowpass',
      freq:3200,freqEnd:140,pan,reverb:0.4});
    this.noise({dur:0.18,gain:0.2*gain,filterType:'highpass',
      freq:2400,pan,reverb:0.25});
    this.duck(0.5,0.15,0.8);
  }
  /** Sword connecting: meat thunk + blade ring (swing is fire()). */
  meleeHit(pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    this.tone({type:'sine',freq:180,freqEnd:70,dur:0.14,
      gain:0.28*gain,pan});
    this.noise({dur:0.1,gain:0.16*gain,filterType:'bandpass',
      freq:900,freqEnd:400,pan,reverb:0.2});
    this.tone({type:'sine',freq:2637,dur:0.22,gain:0.05*gain,
      pan,reverb:0.45});
  }
  hit(pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    this.tone({type:'sine',freq:1320,freqEnd:1180,dur:0.05,
      gain:0.16*gain,pan});
    this.noise({dur:0.03,gain:0.05*gain,filterType:'bandpass',
      freq:2600,q:2,pan});
  }
  kill(pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    const t=this.now();
    [660,880,1320].forEach((f,i)=>
      this.tone({type:'triangle',freq:f,dur:0.14,gain:0.2*gain,
        when:t+i*0.055,pan,reverb:0.3}));
    this.noise({dur:0.22,gain:0.16*gain,freq:3200,freqEnd:300,pan,
      reverb:0.25});
    this.duck(0.65,0.12,0.5);
  }
  checkpoint(){
    const t=this.now();
    const root=CHAPTER_AUDIO[this._chapter]!.root;
    [1,1.25,1.5,2].forEach((m,i)=>
      this.tone({type:'triangle',freq:root*m,dur:0.34,gain:0.18,
        when:t+i*0.09,reverb:0.45}));
    this.duck(0.6,0.2,0.7);
  }
  ability(){
    this.tone({type:'sawtooth',freq:220,freqEnd:1180,dur:0.32,gain:0.14,
      filterFreq:1800,reverb:0.3});
    this.tone({type:'sine',freq:440,freqEnd:1760,dur:0.32,gain:0.1,
      reverb:0.3});
    this.noise({dur:0.28,gain:0.05,filterType:'bandpass',freq:700,
      freqEnd:2800,q:1.6,reverb:0.35});
  }
  weave(){ // echo weave: two glissandi crossing each other
    this.tone({type:'sine',freq:392,freqEnd:784,dur:0.38,gain:0.14,
      pan:-0.3,reverb:0.5});
    this.tone({type:'sine',freq:784,freqEnd:392,dur:0.38,gain:0.14,
      pan:0.3,reverb:0.5});
    this.noise({dur:0.3,gain:0.05,filterType:'bandpass',freq:900,
      freqEnd:2400,q:2,reverb:0.4});
  }
  bossNova(pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    this.tone({type:'sine',freq:130,freqEnd:28,dur:0.85,gain:0.85*gain,
      pan,reverb:0.35});
    this.tone({type:'sawtooth',freq:98,freqEnd:49,dur:0.7,
      gain:0.22*gain,filterFreq:700,pan,reverb:0.3});
    this.noise({dur:0.8,gain:0.34*gain,freq:2600,freqEnd:120,pan,
      reverb:0.4});
    const t=this.now();
    [466.16,493.88,698.46].forEach(f=>
      this.tone({type:'triangle',freq:f,freqEnd:f*0.5,dur:0.6,
        gain:0.07*gain,when:t+0.03,pan,reverb:0.5}));
    this.duck(0.4,0.35,1.1);
  }
  /** Boss phase-change stinger: minor cluster + sub drop + choir swell. */
  bossStinger(phase=2,pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    const t=this.now();
    const root=phase>=3?98:110;
    [1,1.189,1.498,2].forEach((m,i)=>{ // minor cluster, detuned pairs
      for(const det of[-4,4])
        this.tone({type:'triangle',freq:root*m*2+det,
          freqEnd:root*m*1.94+det,dur:1.1,gain:0.06*gain,
          when:t+i*0.02,pan,reverb:0.7});
    });
    this.tone({type:'sine',freq:root*1.5,freqEnd:root*0.5,dur:1.0,
      gain:0.5*gain,when:t,pan,reverb:0.3});
    this.noise({dur:0.9,gain:0.1*gain,filterType:'bandpass',freq:500,
      freqEnd:1600,q:1.2,pan,reverb:0.6});
    this.duck(0.35,0.5,1.4);
  }
  enemyShoot(pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    const detune=1+(Math.random()-0.5)*0.1;
    this.tone({type:'square',freq:640*detune,freqEnd:180,dur:0.11,
      gain:0.13*gain,filterFreq:1900,pan,reverb:0.3});
    this.noise({dur:0.05,gain:0.07*gain,filterType:'bandpass',
      freq:1700,q:1,pan,reverb:0.3});
  }
  enemyGrowl(pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos);
    const t=this.now();
    for(const det of[-7,0,6])
      this.tone({type:'sawtooth',freq:82+det,freqEnd:64+det,dur:0.7,
        gain:0.09*gain,filterFreq:520,filterType:'bandpass',q:2.2,
        when:t,pan,reverb:0.45});
    this.tone({type:'sine',freq:55,freqEnd:44,dur:0.7,gain:0.16*gain,
      pan,reverb:0.25});
    this.noise({dur:0.55,gain:0.05*gain,filterType:'bandpass',freq:380,
      freqEnd:240,q:1.4,pan,reverb:0.4});
  }
  /** Footstep by surface; alternates slight L/R pan like real strides.
   *  With a position it spatialises (enemy footsteps). */
  footstep(surface:Surface='stone',pos?:Vec3Like){
    const sp=this.spatial(pos);
    this.stepSide*=-1;
    const pan=pos?sp.pan:this.stepSide*0.14;
    const gain=sp.gain*(pos?0.9:0.55);
    const voices:Record<Surface,{freq:number;type:BiquadFilterType;
      dur:number;thump:number;rev:number}>={
      metal:{freq:2400,type:'bandpass',dur:0.07,thump:180,rev:0.3},
      stone:{freq:900,type:'lowpass',dur:0.06,thump:110,rev:0.2},
      moss:{freq:420,type:'lowpass',dur:0.09,thump:70,rev:0.08},
      wood:{freq:650,type:'bandpass',dur:0.06,thump:140,rev:0.15},
      code:{freq:3200,type:'bandpass',dur:0.05,thump:220,rev:0.35},
      glass:{freq:4200,type:'highpass',dur:0.08,thump:300,rev:0.4},
    };
    const v=voices[surface]??voices.stone;
    this.noise({dur:v.dur,gain:0.11*gain,filterType:v.type,freq:v.freq,
      freqEnd:v.freq*0.6,pan,reverb:v.rev});
    this.tone({type:'sine',freq:v.thump,freqEnd:v.thump*0.6,dur:0.07,
      gain:0.07*gain,pan});
  }
  /** Generic positional dispatch for Game wiring. */
  playAt(kind:SfxKind,pos:Vec3Like,opts?:{weapon?:string;
      surface?:Surface;phase?:number}){
    switch(kind){
      case 'fire':this.fire({weapon:opts?.weapon,pos});break;
      case 'hit':this.hit(pos);break;
      case 'kill':this.kill(pos);break;
      case 'bossNova':this.bossNova(pos);break;
      case 'bossStinger':this.bossStinger(opts?.phase??2,pos);break;
      case 'enemyShoot':this.enemyShoot(pos);break;
      case 'enemyGrowl':this.enemyGrowl(pos);break;
      case 'footstep':this.footstep(opts?.surface??'stone',pos);break;
      case 'checkpoint':this.checkpoint();break;
      case 'ability':this.ability();break;
      case 'weave':this.weave();break;
      case 'explosion':this.explosion(pos);break;
      case 'meleeHit':this.meleeHit(pos);break;
    }
  }
  /** Per-weapon reload foley (Chris standard): mag out/in + charge,
   *  voiced by weapon family, bouncy pitch variants. */
  reload(weaponId?:string){
    if(weaponId&&isPackAudioWeapon(weaponId)&&
        this.playPackCue(weaponId,'reload',{gain:0.5}))return;
    const voice=weaponVoiceFor(weaponId);
    const variant=sfxVariant(this.sfxVariantLast.get('reload')??-1,3);
    this.sfxVariantLast.set('reload',variant);
    const vp=[0.94,1,1.07][variant]!,t=this.now();
    const click=(f:number,when:number,g=0.12)=>
      this.noise({dur:0.04,gain:g,filterType:'bandpass',freq:f*vp,q:2.4,
        when,reverb:0.22});
    switch(voice){
      case 'scatter': // pump rack x2 + shell tink
        click(900,t);click(620,t+0.16,0.16);click(980,t+0.34);
        this.tone({type:'sine',freq:2637*vp,dur:0.12,gain:0.045,
          when:t+0.42,reverb:0.4});break;
      case 'lance': case 'shard': // heavy cell swap + charge whine
        click(480,t,0.16);click(720,t+0.28,0.18);
        this.tone({type:'sine',freq:620*vp,freqEnd:1860*vp,dur:0.4,
          gain:0.06,when:t+0.34,reverb:0.35});break;
      case 'beam': case 'aria': case 'talon': // crystal reseat shimmer
        [1568,2093,2637].forEach((f,i)=>
          this.tone({type:'sine',freq:f*vp,dur:0.18,gain:0.055,
            when:t+i*0.09,reverb:0.5}));break;
      case 'sword': case 'axe': // blade flourish ring
        this.noise({dur:0.2,gain:0.12,filterType:'bandpass',freq:2400,
          freqEnd:800,q:2.4,reverb:0.35});
        this.tone({type:'sine',freq:2093*vp,dur:0.24,gain:0.05,
          when:t+0.12,reverb:0.5});break;
      case 'bazooka': case 'wake': // tube clunk + rocket slide
        click(380,t,0.18);
        this.noise({dur:0.3,gain:0.1,filterType:'bandpass',freq:600,
          freqEnd:1200,q:1.4,when:t+0.14,reverb:0.3});
        click(540,t+0.46,0.18);break;
      case 'keytar': case 'mic': // riff blip + mag slap
        [440,659.25,880].forEach((f,i)=>
          this.tone({type:'square',freq:f*vp,dur:0.09,gain:0.05,
            filterFreq:2000,when:t+i*0.07,reverb:0.3}));
        click(760,t+0.26,0.15);break;
      default: // mag out, mag in, charge handle
        click(1100,t);click(820,t+0.22,0.16);click(1350,t+0.4,0.14);
        this.tone({type:'triangle',freq:520*vp,freqEnd:780*vp,dur:0.08,
          gain:0.05,when:t+0.44,reverb:0.25});
    }
  }
  /** Distinct grenade throw + boom flavour per type (on top of the
   *  shared explosion): pop, ricochet ping, decoy jingle, triple
   *  ticks, freeze shatter, confetti, gravity suck, ember crackle,
   *  seeker beeps. */
  grenadeThrow(id:string){
    const t=this.now();
    this.noise({dur:0.16,gain:0.1,filterType:'bandpass',freq:900,
      freqEnd:2200,q:1.8,reverb:0.25});
    if(id==='hype-decoy')[880,1174,1568].forEach((f,i)=>
      this.tone({type:'triangle',freq:f,dur:0.1,gain:0.06,
        when:t+0.08+i*0.07,reverb:0.4}));
    else if(id==='stalker-spark')[1568,1568].forEach((f,i)=>
      this.tone({type:'sine',freq:f,dur:0.06,gain:0.06,
        when:t+0.1+i*0.14,reverb:0.3}));
    else if(id==='event-horizon')
      this.tone({type:'sine',freq:880,freqEnd:220,dur:0.35,gain:0.07,
        when:t+0.05,reverb:0.45});
  }
  grenadeBoom(id:string,pos?:Vec3Like){
    const {pan,gain}=this.spatial(pos),t=this.now();
    switch(id){
      case 'dream-pop': this.tone({type:'sine',freq:520,freqEnd:1040,
        dur:0.16,gain:0.14*gain,pan,reverb:0.3});break;
      case 'ricochet-rave':[2093,2637,3136].forEach((f,i)=>
        this.tone({type:'sine',freq:f,dur:0.12,gain:0.07*gain,
          when:t+i*0.06,pan:pan+(i-1)*0.3,reverb:0.45}));break;
      case 'hype-decoy':[659,880,1318].forEach((f,i)=>
        this.tone({type:'square',freq:f,dur:0.12,gain:0.05*gain,
          filterFreq:2400,when:t+i*0.08,pan,reverb:0.4}));break;
      case 'encore-triple':for(let i=0;i<3;i++)
        this.tone({type:'triangle',freq:440*(i+1),dur:0.1,
          gain:0.08*gain,when:t+i*0.07,pan,reverb:0.35});break;
      case 'brainfreeze':[3136,3520,4186,4698].forEach((f,i)=>
        this.tone({type:'sine',freq:f,dur:0.22,gain:0.055*gain,
          when:t+i*0.05,pan,reverb:0.6}));
        this.noise({dur:0.5,gain:0.08*gain,filterType:'highpass',
          freq:5200,pan,reverb:0.5});break;
      case 'confetti-cluster':for(let i=0;i<6;i++)
        this.noise({dur:0.05,gain:0.09*gain,filterType:'bandpass',
          freq:1800+i*320,q:1.6,when:t+i*0.05,pan,reverb:0.35});break;
      case 'event-horizon':this.tone({type:'sine',freq:1400,freqEnd:70,
        dur:0.7,gain:0.2*gain,pan,reverb:0.55});
        this.noise({dur:0.6,gain:0.12*gain,filterType:'bandpass',
          freq:2600,freqEnd:240,q:2,pan,reverb:0.5});break;
      case 'ember-bloom':this.noise({dur:0.8,gain:0.12*gain,
          filterType:'bandpass',freq:700,freqEnd:260,q:1.2,pan,
          reverb:0.4});
        [0.1,0.25,0.42].forEach(d=>this.noise({dur:0.04,
          gain:0.07*gain,filterType:'highpass',freq:3400,when:t+d,
          pan,reverb:0.3}));break;
      case 'stalker-spark':[2093,2637].forEach((f,i)=>
        this.tone({type:'sine',freq:f,dur:0.09,gain:0.07*gain,
          when:t+i*0.09,pan,reverb:0.4}));break;
    }
  }
  /** Catchphrase slot: synth motif now, recorded line later. Cooldown
   *  per operator+slot so it stays a treat, not spam. */
  catchphrase(operatorId:string,slot:CatchphraseSlot):boolean{
    if(!catchphraseFor(operatorId,slot))return false;
    const now=typeof performance!=='undefined'?performance.now():Date.now();
    const key=`catch:${operatorId}:${slot}`;
    if(now-(this.voiceLastAt.get(key)??-Infinity)<20000)return false;
    this.voiceLastAt.set(key,now);
    const seed=[...operatorId].reduce((a,c)=>a+c.charCodeAt(0),0);
    const root=392*Math.pow(2,(seed%5)/12),t=this.now();
    const notes=slot==='victory'?[1,1.25,1.5,2]
      :slot==='hurt'?[1,0.84]:[1,1.5,1.25];
    notes.forEach((m,i)=>this.tone({type:'triangle',freq:root*m,
      dur:0.16,gain:0.09,when:t+i*0.09,reverb:0.4}));
    return true;
  }
  ui(){this.tone({type:'sine',freq:660,freqEnd:880,dur:0.05,gain:0.10})}
}

/** Shared singleton — the integration surface. */
export const audio=new AudioEngine();
