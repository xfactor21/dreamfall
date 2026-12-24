import {describe,it,expect} from 'vitest';
import {CinematicDirector,levelStartShot,castleDialogueShot,
  landmarkForChapter,landmarkShot,inLandmarkTrigger,cinematicPose,teaPartyArrivalShot,teaPartyMadShot,
  cinematicLineAt,LANDMARK_SPOTS} from './cinematics';

const spawn={x:0,y:0,z:55};

describe('cinematic director',()=>{
  it('level-start orbits the landing and ends at the FPS eye',()=>{
    const shot=levelStartShot({chapter:4,title:'Down the Rabbit Hole',
      spawn,yaw:0});
    const start=cinematicPose(shot,0);
    const mid=cinematicPose(shot,shot.durationSec/2);
    const end=cinematicPose(shot,shot.durationSec);
    // Orbit stays ~9m out early, character centre-frame.
    expect(Math.hypot(start.pos.x-spawn.x,start.pos.z-spawn.z))
      .toBeCloseTo(9,0);
    expect(start.look).toMatchObject({x:0,z:55});
    expect(mid.pos.x).not.toBeCloseTo(start.pos.x,1); // it sweeps
    // Ends exactly at eye height looking north (-z), FPS FOV.
    expect(end.pos).toEqual({x:0,y:1.62,z:55});
    expect(end.look.z).toBeLessThan(spawn.z);
    expect(end.fov).toBe(78);
    expect(end.t).toBe(1);
  });
  it('castle shot zooms with Queen/Alice dialogue, returns control',()=>{
    const shot=castleDialogueShot({player:{x:0,y:0,z:-24},yaw:0,
      castle:{x:0,y:0,z:-40},cage:{x:0,y:0,z:-72.6}});
    expect(shot.kind).toBe('castle-dialogue');
    expect(shot.lines.map(l=>l.speaker)).toContain('RED QUEEN');
    expect(shot.lines.map(l=>l.speaker)).toContain('ALICE');
    expect(cinematicLineAt(shot,0)?.speaker).toBe('RED QUEEN');
    expect(cinematicPose(shot,0).fov).toBeLessThan(78); // zoomed
    expect(cinematicPose(shot,shot.durationSec).pos)
      .toEqual({x:0,y:1.62,z:-24});
  });
  it('director plays once, skips to end pose, locks via active',()=>{
    const d=new CinematicDirector();
    const shot=levelStartShot({chapter:1,title:'Gearheart Run',
      spawn,yaw:0});
    expect(d.active).toBe(false);
    expect(d.play(shot)).toBe(true);
    expect(d.active).toBe(true);
    expect(d.update(0.1)).not.toBeNull();
    const end=d.skip();
    expect(end?.pos).toEqual({x:0,y:1.62,z:55});
    expect(d.active).toBe(false);
    expect(d.play(shot)).toBe(false); // once per run
    d.reset();
    expect(d.play(shot)).toBe(true);
    // Natural finish returns the final pose once, then idle.
    expect(d.update(shot.durationSec+1)?.t).toBe(1);
    expect(d.active).toBe(false);
    expect(d.update(0.1)).toBeNull();
  });
  it('one landmark spot per chapter incl. Ch.2 waterfall',()=>{
    expect(LANDMARK_SPOTS.map(s=>s.chapter)).toEqual([1,2,3,4,5,6]);
    const falls=landmarkForChapter(2)!;
    expect(falls.title).toContain('Waterfall');
    expect(inLandmarkTrigger(falls,{x:0,y:0,z:14})).toBe(true);
    expect(inLandmarkTrigger(falls,{x:0,y:0,z:55})).toBe(false);
    const shot=landmarkShot(falls,{player:{x:0,y:0,z:14},yaw:0});
    expect(shot.focus).toEqual(falls.focus);
    expect(cinematicPose(shot,shot.durationSec).pos)
      .toEqual({x:0,y:1.62,z:14});
  });
  it('tea party arrival + mad cutscenes zoom the table (0.24)',()=>{
    const a=teaPartyArrivalShot({player:{x:0,y:0,z:21},yaw:0});
    expect(a.kind).toBe('tea-party');
    expect(a.focus).toMatchObject({x:7,z:6});
    expect(a.lines.map(l=>l.speaker)).toContain('MAD HATTER');
    expect(a.lines.map(l=>l.speaker)).toContain('MARCH HARE');
    expect(cinematicPose(a,0).fov).toBeLessThan(50); // zoomed in
    const m=teaPartyMadShot({player:{x:0,y:0,z:21},yaw:0});
    expect(m.id).toBe('tea-party-mad');
    expect(m.lines[0]!.speaker).toBe('MARCH HARE');
    expect(cinematicPose(m,m.durationSec).pos.y).toBe(1.62);
  });
});
