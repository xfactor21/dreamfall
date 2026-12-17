import {describe,it,expect} from 'vitest';
import {mapStockClips} from './playerAvatar';
import {DEFAULT_SAVE,mergeSave} from '../ui/save';

describe('xFactor stock avatar',()=>{
  it('maps the authored stock clips to idle/run/jump/hit/death/gun',()=>{
    const roles=mapStockClips(
      ['aim','death','gun_idle','hit','jump','run','shoot','walk']);
    expect(roles).toEqual({idle:'gun_idle',walk:'walk',run:'run',
      jump:'jump',hit:'hit',death:'death',gun:'shoot',aim:'aim'});
  });
  it('fuzzy-matches renamed re-exports and never leaves idle empty',()=>{
    const roles=mapStockClips(
      ['Idle','Walk','Attack','Hit','Death','Jump_Loop']);
    expect(roles.idle).toBe('Idle');
    expect(roles.run).toBe('Walk');
    expect(roles.gun).toBe('Attack');
    expect(roles.jump).toBe('Jump_Loop');
    expect(mapStockClips(['only']).idle).toBe('only');
    expect(mapStockClips([]).idle).toBeNull();
  });
  it('xFactor stock is the default operator/skin for a fresh save',()=>{
    expect(DEFAULT_SAVE.equippedSkin).toBe('xfactor-stock');
    expect(DEFAULT_SAVE.owned).toContain('xfactor-stock');
    expect(mergeSave(null).equippedSkin).toBe('xfactor-stock');
    // Existing saves keep their equipped skin.
    expect(mergeSave({equippedSkin:'ego'}).equippedSkin).toBe('ego');
  });
});
