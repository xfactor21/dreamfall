import {describe,it,expect} from 'vitest';
import {BETA_LEVEL_1} from '@dreamfall/content';
import {objectiveProgress,yawToward,formatClock} from './campaign';
import {mergeSave,DEFAULT_SAVE} from '../ui/save';

const [yard,ring,plaza,gate]=BETA_LEVEL_1.objectives as [
  typeof BETA_LEVEL_1.objectives[0],typeof BETA_LEVEL_1.objectives[0],
  typeof BETA_LEVEL_1.objectives[0],typeof BETA_LEVEL_1.objectives[0]];
const st=(p:Partial<Parameters<typeof objectiveProgress>[1]>={})=>(
  {alive:3,total:3,resonantKills:0,distToWaypoint:40,...p});

describe('Gearheart Run objectives',()=>{
  it('clear objectives complete only when the encounter is down',()=>{
    expect(objectiveProgress(yard,st({alive:1})).done).toBe(false);
    expect(objectiveProgress(yard,st({alive:0})).done).toBe(true);
    expect(objectiveProgress(ring,st({alive:0})).label).toBe('3 / 3 DOWN');
  });
  it('resonant objective needs on-beat kills but cannot soft-lock',()=>{
    expect(objectiveProgress(plaza,st({alive:2,total:4,resonantKills:1})).done).toBe(false);
    expect(objectiveProgress(plaza,st({alive:2,total:4,resonantKills:2})).done).toBe(true);
    // killed everyone off-beat: still completes
    expect(objectiveProgress(plaza,st({alive:0,total:4,resonantKills:0})).done).toBe(true);
  });
  it('reach objective completes inside the Point B radius',()=>{
    expect(objectiveProgress(gate,st({distToWaypoint:gate.waypoint.radius+0.1})).done).toBe(false);
    expect(objectiveProgress(gate,st({distToWaypoint:gate.waypoint.radius})).done).toBe(true);
  });
  it('yawToward matches sim look convention (0 = -z/north)',()=>{
    expect(yawToward(0,-10)).toBeCloseTo(0);
    expect(yawToward(10,0)).toBeCloseTo(-Math.PI/2);
    expect(formatClock(125)).toBe('2:05');
  });
});

describe('save merge / migration',()=>{
  it('fresh save: no campaign done (maps free via flag), stock weapon',()=>{
    const s=mergeSave(null);
    expect(s.campaign.completed).toEqual([]);
    expect(s.equippedWeaponLook).toBeNull();
  });
  it('v5 save without new fields keeps progress, defaults the rest',()=>{
    const s=mergeSave({coins:42,campaign:{unlocked:1,completed:[1],stars:{'1':2}}});
    expect(s.coins).toBe(42);
    expect(s.campaign.completed).toEqual([1]);
    expect(s.campaign.unlocked).toBe(2); // completion implies next unlock
    expect(s.equippedWeaponLook).toBeNull();
  });
  it('invalid ids fall back; equipped look is owned',()=>{
    const s=mergeSave({equippedSkin:'nope',arena:'mars',equippedWeaponLook:'w-gold'});
    expect(s.equippedSkin).toBe(DEFAULT_SAVE.equippedSkin);
    expect(s.arena).toBe('clock');
    expect(s.equippedWeaponLook).toBe('w-gold');
    expect(s.owned).toContain('w-gold');
  });
  it('0.19 roster: fresh save owns base 7 only; unlockables priced in content',()=>{
    const s=mergeSave(null);
    expect([...s.owned].sort()).toEqual(
      ['clock','gremlin','keytar','mono','void','wanderer','xfactor-stock']);
    expect(DEFAULT_SAVE.owned).toHaveLength(7);
  });
  it('0.19 migration: ego/gilded/spade skins land on defaults, core 7 owned',()=>{
    const s=mergeSave({equippedSkin:'ego',owned:['ego','ego-original',
        'card-knight-gilded','card-knight-spades','rookie'],
      equippedAvatarSkin:{'xfactor-stock':'ego-original',
        royal:'card-knight-gilded'}});
    expect(s.equippedSkin).toBe('xfactor-stock');
    expect(s.equippedAvatarSkin['xfactor-stock']).toBe('xfactor-stock-default');
    expect(s.equippedAvatarSkin['royal']).toBe('royal-default');
    for(const gone of ['ego','ego-original','card-knight-gilded','card-knight-spades'])
      expect(s.owned).not.toContain(gone);
    for(const id of ['gremlin','clock','void','xfactor-stock','wanderer','mono','keytar'])
      expect(s.owned).toContain(id);
    // Previously-owned now-unlockable character is never taken away.
    expect(s.owned).toContain('rookie');
    const spade=mergeSave({equippedSkin:'royal',owned:['royal'],
      equippedAvatarSkin:{royal:'card-knight-spades'}});
    expect(spade.equippedAvatarSkin['royal']).toBe('royal-default');
    expect(spade.owned).toContain('royal');
  });
  it('corrupt shapes never throw',()=>{
    expect(mergeSave('junk').coins).toBe(DEFAULT_SAVE.coins);
    expect(mergeSave({campaign:{completed:'x'}}).campaign.completed).toEqual([]);
  });
});
