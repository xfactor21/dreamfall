import {describe,it,expect} from 'vitest';
import {WEAPONS,weaponIndexById} from '@dreamfall/content';
import {PRIMARY_POOL,SECONDARY_POOL,MELEE_ID,DEFAULT_LOADOUT,
  normalizeLoadout,loadoutIds,loadoutIndices,isInLoadout,
  resolveWeaponRequest,unreachableGuns} from './loadout';

const NEXT=99,PREV=98; // InputManager WEAPON_NEXT/WEAPON_PREV values

describe('0.15 loadout: 1 primary + 1 secondary + melee, nothing else',()=>{
  it('pools: every gun reachable, melee in neither pool',()=>{
    expect(unreachableGuns()).toEqual([]);
    expect(PRIMARY_POOL).not.toContain(MELEE_ID);
    expect(SECONDARY_POOL).not.toContain(MELEE_ID);
    for(const id of[...PRIMARY_POOL,...SECONDARY_POOL])
      expect(WEAPONS.some(w=>w.id===id),id).toBe(true);
  });
  it('normalize repairs stale/illegal saves, never returns illegal',()=>{
    expect(normalizeLoadout(null)).toEqual(DEFAULT_LOADOUT);
    expect(normalizeLoadout({primaryId:'nope',secondaryId:'alsono'}))
      .toEqual(DEFAULT_LOADOUT);
    // SMG is secondary-only; lance is primary-only.
    expect(normalizeLoadout({primaryId:'glitch-smg',
      secondaryId:'monolith-lance'})).toEqual(DEFAULT_LOADOUT);
    // Same gun both slots -> secondary repaired to a different gun.
    const same=normalizeLoadout({primaryId:'pulse-rifle',
      secondaryId:'pulse-rifle'});
    expect(same.primaryId).toBe('pulse-rifle');
    expect(same.secondaryId).not.toBe('pulse-rifle');
    expect(SECONDARY_POOL).toContain(same.secondaryId);
    // Legal choice passes through untouched.
    expect(normalizeLoadout({primaryId:'comet-bazooka',
      secondaryId:'scattergun'}))
      .toEqual({primaryId:'comet-bazooka',secondaryId:'scattergun'});
  });
  it('exactly 3 carried weapons, melee always third',()=>{
    for(const p of PRIMARY_POOL)for(const s of SECONDARY_POOL){
      if(p===s)continue;
      const l=normalizeLoadout({primaryId:p,secondaryId:s});
      expect(loadoutIds(l)).toEqual([p,s,MELEE_ID]);
      expect(new Set(loadoutIndices(l)).size).toBe(3);
    }
  });
  it('keys 1/2/3 equip primary/secondary/melee only',()=>{
    const l={primaryId:'monolith-lance',secondaryId:'glitch-smg'};
    expect(resolveWeaponRequest(l,0,0,NEXT,PREV))
      .toBe(weaponIndexById('monolith-lance'));
    expect(resolveWeaponRequest(l,0,1,NEXT,PREV))
      .toBe(weaponIndexById('glitch-smg'));
    expect(resolveWeaponRequest(l,0,2,NEXT,PREV))
      .toBe(weaponIndexById(MELEE_ID));
    // Legacy direct slots 4-9 (requests 3-8) equip NOTHING.
    for(let req=3;req<WEAPONS.length;req++)
      expect(resolveWeaponRequest(l,0,req,NEXT,PREV),`key ${req+1}`)
        .toBeNull();
  });
  it('next/prev cycles only within the 3 carried weapons',()=>{
    const l={primaryId:'echo-burst-rifle',secondaryId:'keytar-blaster'};
    const slots=loadoutIndices(l);
    let cur=slots[0]!;
    const visited=new Set<number>();
    for(let i=0;i<9;i++){
      cur=resolveWeaponRequest(l,cur,NEXT,NEXT,PREV)!;
      visited.add(cur);
      expect(isInLoadout(l,cur)).toBe(true);
    }
    expect(visited).toEqual(new Set(slots));
    // Prev from primary wraps to melee, never to an uncarried gun.
    expect(resolveWeaponRequest(l,slots[0]!,PREV,NEXT,PREV))
      .toBe(slots[2]);
    // Current weapon somehow outside loadout (stale look equip):
    // cycling recovers into the loadout instead of sticking.
    const outside=WEAPONS.findIndex(w=>!isInLoadout(l,w.id===MELEE_ID
      ?weaponIndexById(MELEE_ID):weaponIndexById(w.id)));
    expect(isInLoadout(l,
      resolveWeaponRequest(l,outside,NEXT,NEXT,PREV)!)).toBe(true);
  });
});
