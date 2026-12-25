import type {EnemyPlacement} from './enemies';
import {gateZBetween} from './topology';
import type {LinearLevel,LinearSection,MonumentPhase,StoryBeat,Vec} from './levels';

/** Pure linear-campaign director (no Three/DOM): section gating, objective
 *  rules, defense/charge timers, reinforcement trickle, ambush triggers,
 *  checkpoints and story-beat emission for worlds/linear/levels.ts.
 *  Game.ts feeds live counts in each frame and applies the events out
 *  (spawn placements via enemies.placementsToSpawns into bots Dummies,
 *  show beats as comms, move the checkpoint). Unit-tested in
 *  linear.test.ts without a renderer.
 *
 *  Anti-soft-lock rules (same philosophy as gameplay/campaign.ts):
 *   - resonant completes on need OR full clear (off-beat kills still win)
 *   - collect levels ship spare pickups (validated in levels.ts)
 *   - defend/charge timers pause outside the ring, never reset
 *   - defend ends early if every wave is spawned and cleared
 *   - 0.17 wave elimination: a multi-wave 'clear' section completes
 *     only once EVERY wave has trickled in and died (killing wave 0
 *     fast no longer skips the rest); validation requires a trickle
 *     interval wherever wave>0 placements exist, so it cannot stall
 *   - 0.17 destroy/sequence sections complete on objectiveHits (Game
 *     counts only in-order hits for sequence — see missions.ts); the
 *     targets are always shootable, so neither can soft-lock
 *   - ambush sections cannot complete before their trigger is crossed
 *     (alive=0 before the spawn must never read as "cleared") */
export interface DirectorInput{
  dtSec:number;
  playerPos:{x:number;z:number;y?:number};
  /** Campaign co-op guests: reach/trigger/hold objectives count ANY
   *  human standing in the ring (host runs the director). */
  extraPlayerPositions?:{x:number;z:number;y?:number}[];
  /** Living enemies of the current section (Game's Dummies.aliveCount). */
  alive:number;
  /** Enemies spawned so far this section (for "x / y DOWN" labels). */
  totalSpawned:number;
  /** Per-section counters — Game resets these on section-enter/reset,
   *  exactly as it already resets resonantKills per objective. */
  resonantKills:number;
  shardsCollected:number;
  /** Shootable-objective hits this phase (bell strikes on the beat).
   *  Game counts only valid hits (on-beat, in the bell chamber). */
  objectiveHits?:number;
  /** Boss-gated finale: true while the boss lives (charge != win). */
  bossAlive?:boolean;
}
export type DirectorEvent=
  |{type:'section-enter';sectionIndex:number;sectionId:string;
    beats:StoryBeat[];checkpoint:Vec;
    /** Wave-0 placements to spawn now ([] when an ambush trigger arms
     *  first — those arrive on the 'triggered' event). */
    placements:EnemyPlacement[]}
  |{type:'triggered';sectionIndex:number;sectionId:string;
    placements:EnemyPlacement[]}
  |{type:'reinforcements';sectionIndex:number;sectionId:string;wave:number;
    placements:EnemyPlacement[]}
  |{type:'monument-phase';sectionIndex:number;sectionId:string;
    phaseIndex:number;phaseId:string;label:string;checkpoint:Vec;
    placements:EnemyPlacement[]}
  |{type:'section-complete';sectionIndex:number;sectionId:string;
    beats:StoryBeat[];sectionTimeSec:number}
  |{type:'level-complete';levelId:string;timeSec:number;parTimeSec:number};

const mmss=(sec:number)=>{
  const s=Math.max(0,Math.floor(sec));
  return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
};

export class LinearDirector{
  readonly level:LinearLevel;
  private index=0;
  private started=false;
  private finishedFlag=false;
  private sectionElapsed=0;
  private totalElapsed=0;
  private holdSec=0;
  private triggered=false;
  private spawnedWaves=new Set<number>();
  private phaseIdx=0;
  /** Enemies already alive when the current monument phase began
   *  (leftovers from earlier phases — Game accumulates spawns inside a
   *  monument instead of despawning per phase). A 'clear' phase is
   *  done once alive drops back to this baseline: requiring alive==0
   *  soft-locked Ch.4 courtyard / Ch.6 threshold whenever a rampart
   *  knight or climb bat survived the previous phase somewhere the
   *  player could no longer reach. Killing any baseline-equivalent
   *  count (leftovers included) completes the phase. */
  private phaseAliveBaseline=0;
  /** Seconds in the current monument phase. Clear/defend-early
   *  completion requires >1.5 s here so the update that advances INTO
   *  a phase can never also complete it before Game has spawned the
   *  phase wave (alive still reads the pre-spawn count that frame). */
  private phaseElapsedSec=0;

  constructor(level:LinearLevel){this.level=level}

  get section():LinearSection{
    return this.level.sections[Math.min(this.index,
      this.level.sections.length-1)]!;
  }
  get sectionIndex(){return this.index}
  get sectionTotal(){return this.level.sections.length}
  get finished(){return this.finishedFlag}
  get elapsedSec(){return this.totalElapsed}
  get sectionElapsedSec(){return this.sectionElapsed}
  /** Defend/charge hold progress in seconds (0 for other kinds). */
  get holdProgressSec(){return this.holdSec}
  get ambushTriggered(){return this.triggered}
  /** Untie finale: seam channel finished (boss core exposed). */
  get untieDone(){return this.section.kind==='untie'
    &&this.holdSec>=(this.section.durationSec??0)}
  /** Current monument phase (null outside monument sections). */
  get monumentPhase():MonumentPhase|null{
    const s=this.section;
    return s.kind==='monument'?(s.phases?.[this.phaseIdx]??null):null;
  }
  get monumentPhaseIndex(){return this.phaseIdx}
  /** Where death respawns the player right now — inside a monument this
   *  is the current phase checkpoint (threshold / summit / exit), never
   *  the level start. */
  get checkpoint():Vec{
    return{...(this.monumentPhase?.checkpoint??this.section.checkpoint)};
  }
  /** Waves already emitted for the current section (0 = opening spawn). */
  get wavesSpawned():number[]{return[...this.spawnedWaves].sort((a,b)=>a-b)}

  private wavePlacements(section:LinearSection,wave:number){
    return section.placements.filter(p=>(p.wave??0)===wave);
  }
  private enterEvents():DirectorEvent[]{
    const s=this.section;
    this.sectionElapsed=0; this.holdSec=0; this.triggered=false;
    this.phaseIdx=0; this.phaseAliveBaseline=0; this.phaseElapsedSec=0;
    this.spawnedWaves=new Set();
    const armed=!!s.trigger;
    if(!armed)this.spawnedWaves.add(0);
    return[{type:'section-enter',sectionIndex:this.index,sectionId:s.id,
      beats:s.beats.enter,checkpoint:{...s.checkpoint},
      placements:armed?[]:this.wavePlacements(s,0)}];
  }
  /** Begin the level: emits section 0 enter (+ opening spawns). */
  start():DirectorEvent[]{
    if(this.started)return[];
    this.started=true; this.index=0; this.totalElapsed=0;
    this.finishedFlag=false;
    return this.enterEvents();
  }
  /** Death: reset the current section (timers, trickle, ambush trigger)
   *  and re-emit its enter event so Game respawns wave 0 and resets its
   *  per-section counters. Cleared sections stay cleared. */
  resetSection():DirectorEvent[]{
    if(this.finishedFlag)return[];
    return this.enterEvents();
  }

  /** Campaign co-op guest: jump straight to the host's section/phase
   *  (join mid-chapter, or host death reset). Emits the same enter +
   *  wave/phase spawn events Game already applies, so enemy indices
   *  line up with the host's for snapshot replication. */
  seek(sectionIndex:number,phaseIndex=0,opts:{triggered?:boolean;
      wavesSpawned?:number[];holdSec?:number;elapsedSec?:number}={}):
      DirectorEvent[]{
    this.started=true;this.finishedFlag=false;
    this.index=Math.max(0,Math.min(sectionIndex,
      this.level.sections.length-1));
    const events=this.enterEvents();
    const s=this.section;
    const waves=new Set(opts.wavesSpawned??[]);
    if(s.trigger&&(opts.triggered||waves.has(0))){
      this.triggered=true;this.spawnedWaves.add(0);
      events.push({type:'triggered',sectionIndex:this.index,
        sectionId:s.id,placements:this.wavePlacements(s,0)});
    }
    if(s.kind==='monument'){
      const targetPhase=Math.max(0,Math.min(phaseIndex,
        (s.phases?.length??1)-1));
      for(let ph=1;ph<=targetPhase;ph++){
        this.phaseIdx=ph;this.spawnedWaves.add(ph);
        const phase=s.phases![ph]!;
        events.push({type:'monument-phase',sectionIndex:this.index,
          sectionId:s.id,phaseIndex:ph,phaseId:phase.id,
          label:phase.label,checkpoint:{...phase.checkpoint},
          placements:this.wavePlacements(s,ph)});
      }
    }else{
      for(const w of[...waves].sort((a,b)=>a-b)){
        if(w<=0)continue;
        this.spawnedWaves.add(w);
        events.push({type:'reinforcements',sectionIndex:this.index,
          sectionId:s.id,wave:w,placements:this.wavePlacements(s,w)});
      }
    }
    this.holdSec=opts.holdSec??0;
    if(opts.elapsedSec!==undefined)this.totalElapsed=opts.elapsedSec;
    return events;
  }
  /** Guest HUD timers follow the host snapshot (guest never ticks
   *  its own director). */
  syncTimers(holdSec:number,elapsedSec:number){
    this.holdSec=holdSec;this.totalElapsed=elapsedSec;
  }

  /** Is the current objective (section, or monument phase) complete?
   *  Monument phases reuse the section rules; reach phases also require
   *  the player's height to match the waypoint, so walking the hall
   *  floor under the bell deck never completes the climb. */
  private objectiveDone(
      obj:{kind:string;need?:number;durationSec?:number;bossGate?:boolean;
        waypoint:{x:number;z:number;y:number;radius:number};
        placements?:EnemyPlacement[]},
      input:DirectorInput):boolean{
    const dist=Math.hypot(obj.waypoint.x-input.playerPos.x,
      obj.waypoint.z-input.playerPos.z);
    switch(obj.kind){
      case 'resonant':
        // Monument resonant (bell): strikes only — the bell is always
        // shootable, so this cannot soft-lock, and killing the swarm
        // must not skip the gate verb.
        if(this.section.kind==='monument')
          return (input.objectiveHits??0)>=(obj.need??1);
        return input.resonantKills>=(obj.need??1)||input.alive<=0;
      case 'reach':{
        const all=[input.playerPos,...(input.extraPlayerPositions??[])];
        return all.some(pp=>Math.hypot(obj.waypoint.x-pp.x,
          obj.waypoint.z-pp.z)<=obj.waypoint.radius
          &&(pp.y===undefined||Math.abs(pp.y-obj.waypoint.y)<=2.4));
      }
      case 'collect':
        return input.shardsCollected>=(obj.need??1);
      case 'destroy':
      case 'sequence':
        // Shootable objectives (seal crystals / echo statues / 0.17
        // mission targets): Game counts each valid hit once (sequence:
        // in-order only); always shootable, so the gate cannot
        // soft-lock.
        return (input.objectiveHits??0)>=(obj.need??1);
      case 'defend':{
        if(this.holdSec>=(obj.durationSec??0))return true;
        const waves=new Set((obj.placements??this.section.placements)
          .map(p=>p.wave??0));
        return [...waves].every(w=>this.spawnedWaves.has(w))
          &&input.alive<=this.phaseAliveBaseline
          &&(this.phaseIdx===0||this.phaseElapsedSec>1.5);
      }
      case 'charge':
        return this.holdSec>=(obj.durationSec??0)
          &&(!obj.bossGate||input.bossAlive===false);
      case 'clear':
      default:{
        // Non-monument clear must wait for EVERY trickle wave to
        // spawn: killing wave 0 fast used to complete the section
        // and silently skip waves 1-2 (empty-section class, 0.18.2).
        const wavesOk=this.section.kind==='monument'
          ?this.spawnedWaves.has(this.phaseIdx)
          :[...new Set(this.section.placements.map(p=>p.wave??0))]
            .every(w=>this.spawnedWaves.has(w));
        return input.alive<=(this.section.kind==='monument'
            ?this.phaseAliveBaseline:0)
          &&(this.section.kind!=='monument'||this.phaseIdx===0
            ||this.phaseElapsedSec>1.5)
          &&wavesOk;
      }
    }
  }
  private sectionDone(input:DirectorInput,distToWaypoint:number):boolean{
    const s=this.section;
    if(s.trigger&&!this.triggered)return false;
    if(s.kind==='monument'){
      const phase=this.monumentPhase;
      return !!phase&&this.phaseIdx>=(s.phases?.length??1)-1
        &&this.objectiveDone(phase,input);
    }
    switch(s.kind){
      case 'resonant':
        return input.resonantKills>=(s.need??1)||input.alive<=0;
      case 'reach':{
        void distToWaypoint;
        const all=[input.playerPos,...(input.extraPlayerPositions??[])];
        return all.some(pp=>Math.hypot(s.waypoint.x-pp.x,
          s.waypoint.z-pp.z)<=s.waypoint.radius
          &&(pp.y===undefined||Math.abs(pp.y-s.waypoint.y)<=2.4));
      }
      case 'collect':
        return input.shardsCollected>=(s.need??1);
      case 'defend':{
        if(this.holdSec>=(s.durationSec??0))return true;
        // Early clear: every reinforcement wave already spawned and the
        // ring is empty — no dead time waiting out the clock.
        const waves=new Set(s.placements.map(p=>p.wave??0));
        return [...waves].every(w=>this.spawnedWaves.has(w))
          &&input.alive<=0&&this.sectionElapsed>1;
      }
      case 'charge':
        return this.holdSec>=(s.durationSec??0);
      case 'destroy':
      case 'sequence':
      case 'riddle':
        // Riddle doors: right-order hits open the gate; waves are
        // pressure (wrong door ambush is Game-side), never the lock.
        return (input.objectiveHits??0)>=(s.need??1);
      case 'untie':
        // Two-stage: seam channel held, then boss (alive includes
        // adds — full clear after the untie, same as boss-duel).
        return this.holdSec>=(s.durationSec??0)&&input.alive<=0;
      case 'clear':
      default:{
        // Wave elimination: every authored wave must have spawned
        // (trickle) and died — no skipping waves by clearing fast.
        const waves=new Set(s.placements.map(pl=>pl.wave??0));
        return input.alive<=0
          &&[...waves].every(w=>this.spawnedWaves.has(w));
      }
    }
  }

  update(input:DirectorInput):DirectorEvent[]{
    if(!this.started||this.finishedFlag)return[];
    const events:DirectorEvent[]=[];
    // Catch-up safety net (Chris playtest Dec 22): bounce pads/jump
    // stacks could carry the player OVER a divider gate into a later
    // section while the director still sat on section 0 — every later
    // area read empty, no enemies/tasks ever spawned. Gates are now
    // un-jumpable in map.ts, but if the player is ever north of the
    // current section's divider line, advance to the section they are
    // actually in so its enemies/objective always spawn.
    while(this.index<this.level.sections.length-1){
      const next=this.level.sections[this.index+1]!;
      const gateZ=gateZBetween(this.section,next)-1;
      const allPos=[input.playerPos,...(input.extraPlayerPositions??[])];
      if(allPos.every(pp=>pp.z>=gateZ))break;
      events.push({type:'section-complete',sectionIndex:this.index,
        sectionId:this.section.id,beats:this.section.beats.complete??[],
        sectionTimeSec:this.sectionElapsed});
      this.index++;
      events.push(...this.enterEvents());
    }
    const s=this.section;
    const dt=Math.max(0,input.dtSec);
    this.sectionElapsed+=dt; this.totalElapsed+=dt;
    this.phaseElapsedSec+=dt;
    const dist=Math.hypot(s.waypoint.x-input.playerPos.x,
      s.waypoint.z-input.playerPos.z);

    // Ambush trigger: spawn wave 0 only once the player crosses the line.
    if(s.trigger&&!this.triggered){
      const td=Math.min(...[input.playerPos,
        ...(input.extraPlayerPositions??[])].map(pp=>
        Math.hypot(s.trigger!.x-pp.x,s.trigger!.z-pp.z)));
      if(td<=s.trigger.radius){
        this.triggered=true; this.spawnedWaves.add(0);
        events.push({type:'triggered',sectionIndex:this.index,
          sectionId:s.id,placements:this.wavePlacements(s,0)});
      }
    }
    // Reinforcement trickle (defend/charge set-pieces): wave n at
    // n × trickleIntervalSec of section time, regardless of ring state —
    // leaving the ring pauses your timer, not theirs.
    if(s.kind!=='monument'&&(!s.trigger||this.triggered)){
      const interval=s.trickleIntervalSec??20;
      const waves=[...new Set(s.placements.map(p=>p.wave??0))]
        .filter(w=>w>0).sort((a,b)=>a-b);
      for(const w of waves){
        if(!this.spawnedWaves.has(w)&&this.sectionElapsed>=w*interval){
          this.spawnedWaves.add(w);
          events.push({type:'reinforcements',sectionIndex:this.index,
            sectionId:s.id,wave:w,placements:this.wavePlacements(s,w)});
        }
      }
    }
    // Hold timer: only runs while the player stands in the ring
    // (section ring, or the current monument phase ring).
    const holdObj=this.monumentPhase??s;
    const holdDist=Math.min(...[input.playerPos,
      ...(input.extraPlayerPositions??[])].map(pp=>
      Math.hypot(holdObj.waypoint.x-pp.x,holdObj.waypoint.z-pp.z)));
    // Boss-gated charge (Alice's cage) only winds once the boss is
    // dead — pre-charging during the fight contradicted the hint
    // and let the finale end the frame the Queen fell (0.18.2).
    const bossGateOpen=!(holdObj as {bossGate?:boolean}).bossGate
      ||input.bossAlive===false;
    if((holdObj.kind==='defend'||holdObj.kind==='charge'
        ||holdObj.kind==='untie')
      &&bossGateOpen
      &&holdDist<=holdObj.waypoint.radius
      &&[input.playerPos,...(input.extraPlayerPositions??[])].some(pp=>
        Math.hypot(holdObj.waypoint.x-pp.x,holdObj.waypoint.z-pp.z)
          <=holdObj.waypoint.radius
        &&(pp.y===undefined||Math.abs(pp.y-holdObj.waypoint.y)<=2.4)))
      this.holdSec+=dt;

    // Monument phase advance: composite gate, ordered sub-objectives.
    if(s.kind==='monument'&&this.monumentPhase
        &&this.phaseIdx<(s.phases?.length??1)-1
        &&this.objectiveDone(this.monumentPhase,input)){
      this.phaseAliveBaseline=input.alive;
      this.phaseElapsedSec=0;
      this.phaseIdx++;
      this.holdSec=0;
      const phase=this.monumentPhase!;
      this.spawnedWaves.add(this.phaseIdx);
      events.push({type:'monument-phase',sectionIndex:this.index,
        sectionId:s.id,phaseIndex:this.phaseIdx,phaseId:phase.id,
        label:phase.label,checkpoint:{...phase.checkpoint},
        placements:this.wavePlacements(s,this.phaseIdx)});
    }

    if(this.sectionDone(input,dist)){
      events.push({type:'section-complete',sectionIndex:this.index,
        sectionId:s.id,beats:s.beats.complete??[],
        sectionTimeSec:this.sectionElapsed});
      if(this.index>=this.level.sections.length-1){
        this.finishedFlag=true;
        events.push({type:'level-complete',levelId:this.level.id,
          timeSec:this.totalElapsed,parTimeSec:this.level.parTimeSec});
      }else{
        this.index++;
        events.push(...this.enterEvents());
      }
    }
    return events;
  }

  /** HUD progress line for the current section, e.g. "3 / 5 DOWN",
   *  "HOLD 0:23 / 1:00", "OVERLOAD 41%", "◆ 18m". */
  progressLabel(input:Pick<DirectorInput,
    'alive'|'totalSpawned'|'resonantKills'|'shardsCollected'|'playerPos'
    |'objectiveHits'>):string{
    const s=this.section;
    if(this.finishedFlag)return'✓ POINT B';
    if(s.trigger&&!this.triggered)return'⚠ AMBUSH AHEAD — PUSH IN';
    const phase=this.monumentPhase;
    if(phase){
      const tag=`${this.phaseIdx+1}/${s.phases?.length??1}`;
      switch(phase.kind){
        case 'resonant':
          return`🔔 ${phase.id==='bell-chamber'?'BELL':'RESONANCE'} ${Math.min(input.objectiveHits??0,phase.need??1)} / ${phase.need??1} · ${tag}`;
        case 'collect':
          return`DREAM SHARDS ${Math.min(input.shardsCollected,phase.need??1)} / ${phase.need??1} · ${tag}`;
        case 'destroy':
          return`◆ OBJECTIVES ${Math.min(input.objectiveHits??0,phase.need??1)} / ${phase.need??1} · ${tag}`;
        case 'charge':{
          const pct=Math.min(100,Math.floor(
            this.holdSec/(phase.durationSec??1)*100));
          return`PYLON ${pct}% · ${tag}`;
        }
        case 'reach':{
          const d=Math.hypot(phase.waypoint.x-input.playerPos.x,
            phase.waypoint.z-input.playerPos.z);
          return`◆ ${Math.max(0,Math.round(d))}m · ${tag}`;
        }
        case 'defend':
          return`HOLD ${mmss(this.holdSec)} / ${mmss(phase.durationSec??0)} · ${tag}`;
        case 'clear':
        default:{
          const down=Math.max(0,input.totalSpawned-input.alive);
          return`${down} / ${input.totalSpawned} DOWN · ${tag}`;
        }
      }
    }
    switch(s.kind){
      case 'resonant':
        return`RESONANCE KILLS ${Math.min(input.resonantKills,s.need??1)} / ${s.need??1}`;
      case 'collect':
        return`DREAM SHARDS ${Math.min(input.shardsCollected,s.need??1)} / ${s.need??1}`;
      case 'defend':
        return`HOLD ${mmss(this.holdSec)} / ${mmss(s.durationSec??0)}`;
      case 'charge':{
        const pct=Math.min(100,Math.floor(
          this.holdSec/(s.durationSec??1)*100));
        return`OVERLOAD ${pct}%`;
      }
      case 'reach':{
        const d=Math.hypot(s.waypoint.x-input.playerPos.x,
          s.waypoint.z-input.playerPos.z);
        return`◆ ${Math.max(0,Math.round(d))}m`;
      }
      case 'destroy':
        return`◆ TARGETS ${Math.min(input.objectiveHits??0,s.need??1)} / ${s.need??1}`;
      case 'sequence':
        return`◆ SEQUENCE ${Math.min(input.objectiveHits??0,s.need??1)} / ${s.need??1}`;
      case 'riddle':
        return`🚪 DOORS ${Math.min(input.objectiveHits??0,s.need??1)} / ${s.need??1}`;
      case 'untie':{
        if(this.holdSec<(s.durationSec??0))
          return`🧵 UNTYING SEAMS ${Math.min(100,Math.floor(
            this.holdSec/(s.durationSec??1)*100))}% — HOLD THE RING`;
        const down=Math.max(0,input.totalSpawned-input.alive);
        return`🧵 SEAMS OPEN — ${down} / ${input.totalSpawned} DOWN`;
      }
      case 'clear':
      default:{
        if(s.trigger&&!this.triggered)return'⚠ AMBUSH AHEAD — PUSH IN';
        const down=Math.max(0,input.totalSpawned-input.alive);
        const waves=new Set(s.placements.map(pl=>pl.wave??0));
        if(waves.size>1){
          const wave=Math.min(waves.size,this.spawnedWaves.size);
          return`WAVE ${wave} / ${waves.size} · ${down} / ${input.totalSpawned} DOWN`;
        }
        return`${down} / ${input.totalSpawned} DOWN`;
      }
    }
  }
}
