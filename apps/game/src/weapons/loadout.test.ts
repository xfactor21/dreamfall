import {describe,it,expect} from 'vitest';
import {WEAPONS,AVATARS,weaponIndexById,signatureWeaponIdForAvatar,
  isSignatureWeapon,meleeProfileForAvatar,goggleXColor,avatarHeightScale,
  GOGGLE_X_COLOR} from '@dreamfall/content';
import {SECONDARY_POOL,MELEE_ID,DEFAULT_LOADOUT,
  normalizeLoadout,loadoutIds,loadoutIndices,isInLoadout,
  resolveWeaponRequest,unreachableGuns} from './loadout';

const NEXT=99,PREV=98;
describe('0.16 signature loadout: signature [1] + second [2] + melee [3]',()=>{
  it('every avatar has a unique signature weapon',()=>{
    const sigs=AVATARS.map(a=>signatureWeaponIdForAvatar(a.id));
    expect(new Set(sigs).size).toBe(AVATARS.length);
    for(const a of AVATARS){
      const w=WEAPONS.find(x=>x.id===signatureWeaponIdForAvatar(a.id))!;
      expect(w.signatureFor,a.id).toBe(a.id);
    }
    expect(signatureWeaponIdForAvatar('xfactor-stock'))
      .toBe('x-shuriken-launcher');
    expect(signatureWeaponIdForAvatar('ego'))
      .toBe('x-shuriken-launcher'); // legacy ego id resolves to xFactor
    expect(signatureWeaponIdForAvatar('alice-b')).toBe('mirror-shard-fan');
    expect(signatureWeaponIdForAvatar('royal')).toBe('heart-lance');
    expect(signatureWeaponIdForAvatar('chris')).toBe('x-mic-cannon');
    expect(signatureWeaponIdForAvatar('gremlin')).toBe('chaos-sparkler');
    expect(signatureWeaponIdForAvatar('wanderer')).toBe('throwable-axes');
    // Chris specs: xFactor taller/no goggles, unique goggle X colors,
    // everyone melee, sword/force faster+stronger.
    expect(avatarHeightScale('xfactor-stock')).toBeGreaterThan(1);
    expect(GOGGLE_X_COLOR['xfactor-stock']).toBeUndefined();
    expect(new Set(Object.values(GOGGLE_X_COLOR)).size)
      .toBe(Object.keys(GOGGLE_X_COLOR).length);
    expect(goggleXColor('wanderer')).toBe('#f59e0b');
    for(const a of AVATARS){
      const m=meleeProfileForAvatar(a.id);
      if(m.swordOrForce){expect(m.dmgMul).toBeGreaterThan(1);
        expect(m.rateMul).toBeLessThan(1);}
      else{expect(m.dmgMul).toBe(1);expect(m.rateMul).toBe(1);}
    }
    expect(meleeProfileForAvatar('royal').swordOrForce).toBe(true);
    // Shadow Spade is royal's base: heavy, slower Blade Slash melee.
    expect(meleeProfileForAvatar('royal').dmgMul).toBeCloseTo(1.35*1.3);
    expect(meleeProfileForAvatar('royal').rateMul).toBeCloseTo(0.72*1.35);
    expect(meleeProfileForAvatar('wanderer').swordOrForce).toBe(true);
  });
  it('secondary pool = shared guns only, no signatures/melee',()=>{
    expect(unreachableGuns()).toEqual([]);
    expect(SECONDARY_POOL).not.toContain(MELEE_ID);
    for(const id of SECONDARY_POOL){
      expect(isSignatureWeapon(id),id).toBe(false);
      expect(WEAPONS.some(w=>w.id===id),id).toBe(true);
    }
    expect(SECONDARY_POOL).toContain('pulse-rifle');
    // Limited v4 ride slot [2], Crown melee included.
    for(const id of['chrono-loom','void-aquarium','crown-of-teeth'])
      expect(SECONDARY_POOL).toContain(id);
    expect(SECONDARY_POOL).not.toContain('keytar-blaster');
  });
  it('normalize forces signature primary, repairs secondary',()=>{
    expect(normalizeLoadout(null)).toEqual(DEFAULT_LOADOUT);
    expect(DEFAULT_LOADOUT.primaryId).toBe('x-shuriken-launcher');
    // Stale 0.15 save: picked primary is replaced by signature.
    expect(normalizeLoadout({primaryId:'comet-bazooka',
      secondaryId:'scattergun'},'alice-b'))
      .toEqual({primaryId:'mirror-shard-fan',secondaryId:'scattergun',
        grenadeId:'dream-pop'});
    // Another avatar's signature cannot be the second weapon.
    const l=normalizeLoadout({secondaryId:'heart-lance'},'chris');
    expect(l.primaryId).toBe('x-mic-cannon');
    expect(isSignatureWeapon(l.secondaryId)).toBe(false);
    for(const a of AVATARS)for(const s of SECONDARY_POOL){
      const lo=normalizeLoadout({secondaryId:s},a.id);
      expect(loadoutIds(lo)).toEqual(
        [signatureWeaponIdForAvatar(a.id),s,MELEE_ID]);
      expect(new Set(loadoutIndices(lo)).size).toBe(3);
    }
  });
  it('limited weapons locked until unlocked (owned gate)',()=>{
    for(const id of['chrono-loom','void-aquarium','crown-of-teeth']){
      // Locked: owned list without the unlock falls back to default.
      expect(normalizeLoadout({secondaryId:id},'xfactor-stock',
        undefined,[]).secondaryId).toBe('glitch-smg');
      // Unlocked by weapon id or by its limited look id.
      expect(normalizeLoadout({secondaryId:id},'xfactor-stock',
        undefined,[id]).secondaryId).toBe(id);
    }
    expect(normalizeLoadout({secondaryId:'crown-of-teeth'},
      'xfactor-stock',undefined,['w-crown']).secondaryId)
      .toBe('crown-of-teeth');
    // Non-limited secondaries never gated.
    expect(normalizeLoadout({secondaryId:'scattergun'},
      'xfactor-stock',undefined,[]).secondaryId).toBe('scattergun');
  });
  it('keys 1/2/3 equip signature/second/melee only',()=>{
    const l=normalizeLoadout({secondaryId:'glitch-smg'},'royal');
    expect(resolveWeaponRequest(l,0,0,NEXT,PREV))
      .toBe(weaponIndexById('heart-lance'));
    expect(resolveWeaponRequest(l,0,1,NEXT,PREV))
      .toBe(weaponIndexById('glitch-smg'));
    expect(resolveWeaponRequest(l,0,2,NEXT,PREV))
      .toBe(weaponIndexById(MELEE_ID));
    for(let req=3;req<WEAPONS.length;req++)
      expect(resolveWeaponRequest(l,0,req,NEXT,PREV)).toBeNull();
    const slots=loadoutIndices(l);
    let cur=slots[0]!;const visited=new Set<number>();
    for(let i=0;i<9;i++){cur=resolveWeaponRequest(l,cur,NEXT,NEXT,PREV)!;
      visited.add(cur);expect(isInLoadout(l,cur)).toBe(true)}
    expect(visited).toEqual(new Set(slots));
  });
});
