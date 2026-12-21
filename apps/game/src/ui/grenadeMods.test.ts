import {describe,it,expect} from 'vitest';
import {GRENADE_MODS,grenadeModById,isGrenadeModId,canonicalGrenadeId}
  from './grenadeMods';
import {GRENADES} from '../weapons/grenades';
import {mergeSave} from './save';

describe('grenade mod menu catalogue',()=>{
  it('mirrors the gameplay catalogue 1:1 with real numbers',()=>{
    expect(GRENADE_MODS.map(m=>m.id)).toEqual(GRENADES.map(g=>g.id));
    for(const m of GRENADE_MODS){
      expect(m.params.find(p=>p.k==='DMG')?.v).toBe(String(m.def.dmg));
      expect(m.params.find(p=>p.k==='RADIUS')?.v).toBe(`${m.def.radiusM}m`);
      expect(m.coins).toBe(m.def.coins);
      expect(m.desc.length).toBeGreaterThan(30);
      expect(m.bestFor.length).toBeGreaterThan(10);
    }
  });
  it('covers triple-boom, bounce, gravity and freeze',()=>{
    const ids=GRENADE_MODS.map(m=>m.id);
    expect(ids).toContain('encore-triple');
    expect(ids).toContain('ricochet-rave');
    expect(ids).toContain('event-horizon');
    expect(ids).toContain('brainfreeze');
  });
  it('resolves legacy menu ids to canonical types',()=>{
    expect(canonicalGrenadeId('triple-boom')).toBe('encore-triple');
    expect(canonicalGrenadeId('bounce')).toBe('ricochet-rave');
    expect(canonicalGrenadeId('gravity')).toBe('event-horizon');
    expect(canonicalGrenadeId('freeze')).toBe('brainfreeze');
    expect(grenadeModById('standard').id).toBe('dream-pop');
    expect(isGrenadeModId('nope')).toBe(false);
  });
});
describe('save grenade sync',()=>{
  it('fresh save equips the default type in all three mirrors',()=>{
    const s=mergeSave(null);
    expect(s.grenades.equipped).toBe('dream-pop');
    expect(s.grenadeMod).toBe('dream-pop');
    expect(s.loadout.grenadeId).toBe('dream-pop');
  });
  it('legacy grenadeMod-only save seeds ownership',()=>{
    const s=mergeSave({grenadeMod:'freeze'});
    expect(s.grenades.owned).toContain('brainfreeze');
    expect(s.grenadeMod).toBe('brainfreeze');
    expect(s.loadout.grenadeId).toBe('brainfreeze');
  });
  it('explicit loadout pick wins and re-syncs the mirrors',()=>{
    const s=mergeSave({
      grenades:{owned:['dream-pop','event-horizon'],
        equipped:'dream-pop',found:[]},
      loadout:{secondaryId:'glitch-smg',grenadeId:'event-horizon'}});
    expect(s.grenades.equipped).toBe('event-horizon');
    expect(s.grenadeMod).toBe('event-horizon');
  });
  it('junk grenade data falls back to the default type',()=>{
    const s=mergeSave({grenadeMod:'bogus',grenades:{owned:'x'}});
    expect(s.grenadeMod).toBe('dream-pop');
    expect(s.grenades.owned).toEqual(['dream-pop']);
  });
});
