import {describe,it,expect} from 'vitest';
import {mapStockClips,AUTHORED_HEIGHT_M} from './playerAvatar';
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
  it('maps imported Alice B clips (Idle/Run/Jump/Hurt/ShardFan)',()=>{
    const roles=mapStockClips(['Idle','Run','Jump','MirrorStep_Attack',
      'ShardFan_Ranged','KeyTurn_Melee','SplitHeart_Power','Hurt',
      'Victory','Caged_Idle','Warn','Rescue']);
    expect(roles).toMatchObject({idle:'Idle',run:'Run',jump:'Jump',
      hit:'Hurt',gun:'ShardFan_Ranged',aim:'Idle'});
  });
  it('maps spade knight clips (Idle/Walk/Attack/Hit/Death)',()=>{
    const roles=mapStockClips(['Idle','Walk','Attack','Hit','Death']);
    expect(roles).toMatchObject({idle:'Idle',walk:'Walk',run:'Walk',
      hit:'Hit',death:'Death',gun:'Attack',aim:'Idle'});
  });
  it('maps Mischief kit clips (IDLE/RUN/JUMP/HURT/SPRAY, walk=RUN)',()=>{
    const roles=mapStockClips(['DODGE_ROLL','GOGGLES_PULL_DOWN',
      'GRAFFITI_TAG','HURT','IDLE','JUMP','RUN','SPARKLER_BURST',
      'SPRAY_BLASTER_ATTACK','VICTORY']);
    expect(roles).toMatchObject({idle:'IDLE',walk:'RUN',run:'RUN',
      jump:'JUMP',hit:'HURT',death:'HURT',gun:'SPRAY_BLASTER_ATTACK',
      aim:'IDLE'});
  });
  it('maps Mischief kit v6 weapon clips (WEAPON_FIRE/AIM, real DEATH)',()=>{
    const roles=mapStockClips(['CROUCH_SLIDE','DEATH','DODGE_ROLL',
      'GOGGLES_PULL_DOWN','GRAFFITI_TAG','HURT','IDLE','JUMP','MELEE',
      'RUN','SPARKLER_BURST','SPRAY_BLASTER_ATTACK','VICTORY',
      'WEAPON_AIM','WEAPON_EQUIP','WEAPON_FIRE','WEAPON_IDLE',
      'WEAPON_RELOAD']);
    expect(roles).toMatchObject({idle:'IDLE',walk:'RUN',run:'RUN',
      jump:'JUMP',hit:'HURT',death:'DEATH',gun:'WEAPON_FIRE',
      aim:'WEAPON_AIM'});
  });
  it('maps 0.22 Chris kit clips (Weapon_Aim/Fire, Jump_Start)',()=>{
    const roles=mapStockClips(['Crouch_Slide','Death','Hurt','Idle',
      'Jump_Fall','Jump_Start','Land','Melee_Punch','Run','Victory',
      'Weapon_Aim','Weapon_Fire','Weapon_Idle','Weapon_Reload']);
    expect(roles).toMatchObject({idle:'Idle',run:'Run',jump:'Jump_Start',
      hit:'Hurt',death:'Death',gun:'Weapon_Fire',aim:'Weapon_Aim'});
  });
  it('maps 0.24.17 Chris v0.05 clips; height stays 1.70m normalized',()=>{
    // v0.05 adds Code_Deploy/Music_Overdrive (ability one-shots via
    // playClip, never gait/gun roles) and drops blink/dead morphs
    // (smile/grin/hurt/angry/shout only — no code may assume them).
    const roles=mapStockClips(['Code_Deploy','Crouch_Slide','Death',
      'Hurt','Idle','Jump_Fall','Jump_Start','Land','Melee_Punch',
      'Music_Overdrive','Run','Victory','Weapon_Aim','Weapon_Fire',
      'Weapon_Idle','Weapon_Reload']);
    expect(roles).toMatchObject({idle:'Idle',run:'Run',jump:'Jump_Start',
      hit:'Hurt',death:'Death',gun:'Weapon_Fire',aim:'Weapon_Aim'});
    expect(Object.values(roles)).not.toContain('Code_Deploy');
    expect(Object.values(roles)).not.toContain('Music_Overdrive');
    // Kit is authored 1.78m; game normalization stays 1.70m (no drift).
    expect(AUTHORED_HEIGHT_M.chris).toBe(1.70);
  });
  it('maps 0.22 xFactor kit fallback (never idles on Death)',()=>{
    const roles=mapStockClips(['Death_Fall','Death_Kneel',
      'Unsorted_Gesture','Unsorted_Move','Unsorted_Step']);
    expect(roles).toMatchObject({idle:'Unsorted_Gesture',
      walk:'Unsorted_Move',run:'Unsorted_Move',jump:'Unsorted_Step',
      death:'Death_Fall',gun:'Unsorted_Gesture',aim:'Unsorted_Gesture'});
  });
  it('xFactor stock is the default operator/skin for a fresh save',()=>{
    expect(DEFAULT_SAVE.equippedSkin).toBe('xfactor-stock');
    expect(DEFAULT_SAVE.owned).toContain('xfactor-stock');
    expect(mergeSave(null).equippedSkin).toBe('xfactor-stock');
    // 0.19: EGO skin Xed — legacy ego save lands on plain xFactor.
    const migrated=mergeSave({equippedSkin:'ego'});
    expect(migrated.equippedSkin).toBe('xfactor-stock');
    expect(migrated.equippedAvatarSkin['xfactor-stock'])
      .toBe('xfactor-stock-default');
  });
});
