import type {EnemyPlacement} from './enemies';
import type {LinearLevel,LinearSection,StoryBeat,Vec} from './levels';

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
 *   - ambush sections cannot complete before their trigger is crossed
 *     (alive=0 before the spawn must never read as "cleared") */
export interface DirectorInput{
  dtSec:number;
  playerPos:{x:number;z:number};
  /** Living enemies of the current section (Game's Dummies.aliveCount). */
  alive:number;
  /** Enemies spawned so far this section (for "x / y DOWN" labels). */
  totalSpawned:number;
  /** Per-section counters — Game resets these on section-enter/reset,
   *  exactly as it already resets resonantKills per objective. */
  resonantKills:number;
  shardsCollected:number;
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
  /** Where death respawns the player right now. */
  get checkpoint():Vec{return{...this.section.checkpoint}}
  /** Waves already emitted for the current section (0 = opening spawn). */
  get wavesSpawned():number[]{return[...this.spawnedWaves].sort((a,b)=>a-b)}

  private wavePlacements(section:LinearSection,wave:number){
    return section.placements.filter(p=>(p.wave??0)===wave);
  }
  private enterEvents():DirectorEvent[]{
    const s=this.section;
    this.sectionElapsed=0; this.holdSec=0; this.triggered=false;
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

  private sectionDone(input:DirectorInput,distToWaypoint:number):boolean{
    const s=this.section;
    if(s.trigger&&!this.triggered)return false;
    switch(s.kind){
      case 'resonant':
        return input.resonantKills>=(s.need??1)||input.alive<=0;
      case 'reach':
        return distToWaypoint<=s.waypoint.radius;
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
      case 'clear':
      default:
        return input.alive<=0&&this.spawnedWaves.has(0);
    }
  }

  update(input:DirectorInput):DirectorEvent[]{
    if(!this.started||this.finishedFlag)return[];
    const events:DirectorEvent[]=[];
    const s=this.section;
    const dt=Math.max(0,input.dtSec);
    this.sectionElapsed+=dt; this.totalElapsed+=dt;
    const dist=Math.hypot(s.waypoint.x-input.playerPos.x,
      s.waypoint.z-input.playerPos.z);

    // Ambush trigger: spawn wave 0 only once the player crosses the line.
    if(s.trigger&&!this.triggered){
      const td=Math.hypot(s.trigger.x-input.playerPos.x,
        s.trigger.z-input.playerPos.z);
      if(td<=s.trigger.radius){
        this.triggered=true; this.spawnedWaves.add(0);
        events.push({type:'triggered',sectionIndex:this.index,
          sectionId:s.id,placements:this.wavePlacements(s,0)});
      }
    }
    // Reinforcement trickle (defend/charge set-pieces): wave n at
    // n × trickleIntervalSec of section time, regardless of ring state —
    // leaving the ring pauses your timer, not theirs.
    if(!s.trigger||this.triggered){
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
    // Hold timer: only runs while the player stands in the ring.
    if((s.kind==='defend'||s.kind==='charge')
      &&dist<=s.waypoint.radius)
      this.holdSec+=dt;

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
    'alive'|'totalSpawned'|'resonantKills'|'shardsCollected'|'playerPos'>):string{
    const s=this.section;
    if(this.finishedFlag)return'✓ POINT B';
    if(s.trigger&&!this.triggered)return'⚠ AMBUSH AHEAD — PUSH IN';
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
      case 'clear':
      default:{
        if(s.trigger&&!this.triggered)return'⚠ AMBUSH AHEAD — PUSH IN';
        const down=Math.max(0,input.totalSpawned-input.alive);
        return`${down} / ${input.totalSpawned} DOWN`;
      }
    }
  }
}
