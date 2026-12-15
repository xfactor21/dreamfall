/** WebAudio synth engine — no assets, no libraries. A 120 BPM adaptive
 *  beat loop (kick / hat / snare / bass / arp, density driven by
 *  setIntensity) plus one-shot SFX, all synthesized from oscillators and
 *  a shared noise buffer.
 *
 *  Integration: call `audio.start()` from a user gesture (click/keydown)
 *  — browsers refuse to run an AudioContext before one. Every other
 *  method is safe to call before start() / in Node / in tests: with no
 *  AudioContext available they are silent no-ops and start() returns
 *  false. Honest limits: this is a procedural synth loop, not mastered
 *  music stems; no spatialisation/panning; one fixed key (A minor). */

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

interface ToneOpts{type?:OscillatorType;freq:number;freqEnd?:number;
  dur:number;gain:number;when?:number;filterFreq?:number}
interface NoiseOpts{dur:number;gain:number;when?:number;
  filterType?:BiquadFilterType;freq:number;freqEnd?:number;q?:number}

export class AudioEngine{
  private ctx:AudioContext|null=null;
  private master:GainNode|null=null;
  private musicBus:GainNode|null=null;
  private sfxBus:GainNode|null=null;
  private noiseBuf:AudioBuffer|null=null;
  private timer:ReturnType<typeof setInterval>|null=null;
  private nextStepTime=0;
  private step=0;               // 16th-note step counter
  private startedAtCtx=0;       // ctx time of step 0
  private _volume=0.8;
  private _muted=false;
  private _intensity=0.35;

  get volume(){return this._volume}
  get muted(){return this._muted}
  get intensity(){return this._intensity}
  get isStarted(){return this.ctx!==null}
  get isRunning(){return this.ctx?.state==='running'}

  /** Create/resume the context and start the beat loop. Call from a user
   *  gesture. Returns false (no throw) when WebAudio is unavailable. */
  start():boolean{
    if(this.ctx){
      if(this.ctx.state==='suspended')void this.ctx.resume();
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
    this.musicBus=ctx.createGain(); this.musicBus.connect(this.master);
    this.sfxBus=ctx.createGain(); this.sfxBus.gain.value=0.9;
    this.sfxBus.connect(this.master);
    // shared 1s white-noise buffer for hats/snare/SFX
    this.noiseBuf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const data=this.noiseBuf.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    this.applyVolume(); this.applyIntensity();
    if(ctx.state==='suspended')void ctx.resume();
    this.step=0;
    this.nextStepTime=ctx.currentTime+0.08;
    this.startedAtCtx=this.nextStepTime;
    this.timer=setInterval(()=>this.schedule(),25);
    this.schedule();
    return true;
  }
  /** Suspend the loop (context kept for a fast restart via start()). */
  stop(){
    if(this.timer){clearInterval(this.timer);this.timer=null}
    if(this.ctx&&this.ctx.state==='running')void this.ctx.suspend();
  }
  setVolume(v:number){this._volume=clamp01(v);this.applyVolume()}
  setMuted(m:boolean){this._muted=m;this.applyVolume()}
  /** 0 = sparse pulse (menu), 1 = full combat loop. Safe pre-start. */
  setIntensity(v:number){this._intensity=clamp01(v);this.applyIntensity()}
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
    while(this.nextStepTime<this.ctx.currentTime+0.14){
      this.scheduleStep(this.step,this.nextStepTime);
      this.nextStepTime+=stepDur;
      this.step=(this.step+1)%64; // 4 bars
    }
  }
  private scheduleStep(step:number,when:number){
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
  }

  // ---- synth primitives (all no-op without a context) ------------------
  private tone(o:ToneOpts,music=false){
    if(!this.ctx)return;
    const ctx=this.ctx, when=o.when??ctx.currentTime;
    const osc=ctx.createOscillator(), g=ctx.createGain();
    osc.type=o.type??'sine';
    osc.frequency.setValueAtTime(o.freq,when);
    if(o.freqEnd!==undefined)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20,o.freqEnd),when+o.dur);
    g.gain.setValueAtTime(o.gain,when);
    g.gain.exponentialRampToValueAtTime(0.0001,when+o.dur);
    let head:AudioNode=osc;
    if(o.filterFreq!==undefined){
      const f=ctx.createBiquadFilter(); f.type='lowpass';
      f.frequency.value=o.filterFreq; osc.connect(f); head=f;
    }
    head.connect(g); g.connect(music?this.musicBus!:this.sfxBus!);
    osc.start(when); osc.stop(when+o.dur+0.02);
    osc.onended=()=>{g.disconnect()};
  }
  private noise(o:NoiseOpts,music=false){
    if(!this.ctx||!this.noiseBuf)return;
    const ctx=this.ctx, when=o.when??ctx.currentTime;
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
    src.connect(f); f.connect(g);
    g.connect(music?this.musicBus!:this.sfxBus!);
    src.start(when,Math.random()*0.5); src.stop(when+o.dur+0.02);
    src.onended=()=>{g.disconnect()};
  }
  private now(){return this.ctx?this.ctx.currentTime:0}

  // ---- SFX one-shots ----------------------------------------------------
  fire(){
    this.tone({type:'sawtooth',freq:920,freqEnd:170,dur:0.09,gain:0.20,
      filterFreq:2600});
    this.noise({dur:0.06,gain:0.12,filterType:'highpass',freq:2400});
  }
  hit(){this.tone({type:'sine',freq:1320,freqEnd:1180,dur:0.05,gain:0.16})}
  kill(){
    const t=this.now();
    [660,880,1320].forEach((f,i)=>
      this.tone({type:'triangle',freq:f,dur:0.14,gain:0.20,when:t+i*0.055}));
    this.noise({dur:0.22,gain:0.16,freq:3200,freqEnd:300});
  }
  checkpoint(){
    const t=this.now();
    [523.25,659.25,783.99,1046.5].forEach((f,i)=>
      this.tone({type:'triangle',freq:f,dur:0.34,gain:0.18,when:t+i*0.09}));
  }
  ability(){
    this.tone({type:'sawtooth',freq:220,freqEnd:1180,dur:0.32,gain:0.14,
      filterFreq:1800});
    this.tone({type:'sine',freq:440,freqEnd:1760,dur:0.32,gain:0.10});
  }
  weave(){ // echo weave: two glissandi crossing each other
    this.tone({type:'sine',freq:392,freqEnd:784,dur:0.38,gain:0.14});
    this.tone({type:'sine',freq:784,freqEnd:392,dur:0.38,gain:0.14});
    this.noise({dur:0.3,gain:0.05,filterType:'bandpass',freq:900,
      freqEnd:2400,q:2});
  }
  bossNova(){
    this.tone({type:'sine',freq:130,freqEnd:28,dur:0.85,gain:0.85});
    this.tone({type:'sawtooth',freq:98,freqEnd:49,dur:0.7,gain:0.22,
      filterFreq:700});
    this.noise({dur:0.8,gain:0.34,freq:2600,freqEnd:120});
    const t=this.now();
    [466.16,493.88,698.46].forEach(f=>
      this.tone({type:'triangle',freq:f,freqEnd:f*0.5,dur:0.6,gain:0.07,
        when:t+0.03}));
  }
  ui(){this.tone({type:'sine',freq:660,freqEnd:880,dur:0.05,gain:0.10})}
}

/** Shared singleton — the integration surface. */
export const audio=new AudioEngine();
