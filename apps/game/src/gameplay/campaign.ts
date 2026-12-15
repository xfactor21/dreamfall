import type {CampaignObjective} from '@dreamfall/content';

/** Pure Ch.1 Gearheart Run objective logic (no Three/DOM) so the linear
 *  A→B rules are unit-tested without a renderer. Game.ts feeds live counts
 *  in; this decides progress/completion. Objective kinds (content data):
 *   - clear:    every spawned enemy in the encounter is down
 *   - resonant: `need` Resonance (on-beat) kills — OR clear the encounter,
 *               so killing everyone off-beat can never soft-lock the run
 *   - reach:    stand inside the finish (Point B) radius */
export interface ObjectiveState{
  alive:number;          // living enemies in the active encounter
  total:number;          // enemies spawned for the active encounter
  resonantKills:number;  // on-beat kills this objective
  distToWaypoint:number; // metres (xz) to the objective waypoint
}
export interface ObjectiveProgress{
  done:boolean;
  /** Short HUD progress, e.g. "2 / 3 DOWN", "RESONANCE 1 / 2", "◆ 18m". */
  label:string;
}
export function objectiveProgress(
  obj:CampaignObjective,st:ObjectiveState):ObjectiveProgress{
  switch(obj.kind){
    case 'resonant':{
      const done=st.resonantKills>=obj.need||st.alive<=0;
      return{done,label:`RESONANCE KILLS ${Math.min(st.resonantKills,obj.need)} / ${obj.need}`};
    }
    case 'reach':{
      const done=st.distToWaypoint<=obj.waypoint.radius;
      return{done,label:done?'POINT B REACHED':`◆ ${Math.max(0,Math.round(st.distToWaypoint))}m TO POINT B`};
    }
    case 'clear':
    default:{
      const down=Math.max(0,st.total-st.alive);
      return{done:st.alive<=0,label:`${down} / ${st.total} DOWN`};
    }
  }
}
/** Yaw that faces (dx,dz) under the sim convention (yaw 0 = looking -z,
 *  look dir = (-sin yaw, -cos yaw)). Used for checkpoint respawns. */
export const yawToward=(dx:number,dz:number)=>Math.atan2(-dx,-dz);
/** mm:ss for the campaign timer / par display. */
export const formatClock=(sec:number)=>{
  const s=Math.max(0,Math.floor(sec));
  return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
};
