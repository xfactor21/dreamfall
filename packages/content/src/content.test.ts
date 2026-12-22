import {describe,it,expect} from 'vitest';
import {OPERATORS,WORLDS,WEAPONS,WEAPON_LOOKS,CAMPAIGN,BETA_LEVEL_1,
  ALL_MAPS_UNLOCKED_FREE,ARENA_UNLOCKS,isArenaUnlocked,unlockedArenas,
  isArenaUnlockedByProgress,isChapterUnlocked,isChapterUnlockedByProgress,
  nextChapter,completeChapter,looksForWeapon,MENU_TABS,AVATARS,BASE_AVATARS,LIMITED_AVATARS,CORE_AVATARS,UNLOCKABLE_AVATARS,AVATAR_SECTIONS,AVATAR_SKINS,skinsForAvatar,featuredLimitedAvatar,SIGNATURE_UPGRADE_TIERS,applySignatureUpgrades,normalizeSignatureChoices,signatureWeaponForAvatar,weaponById,skinById,skinModelRef,applySkinAttackModifier,meleeProfileForAvatar} from './index';

describe('beta content data',()=>{
  it('every operator has a designed, distinct skin kind',()=>{
    const kinds=OPERATORS.map(o=>o.skin.kind);
    expect(new Set(kinds).size).toBe(OPERATORS.length);
    for(const o of OPERATORS)expect(o.skin.headgear.length).toBeGreaterThan(2);
  });
  it('every weapon look binds to a real weapon; original four have looks',()=>{
    for(const l of WEAPON_LOOKS)
      expect(WEAPONS.some(w=>w.id===l.weaponId),l.id).toBe(true);
    // Shared-pool weapons have store looks; signature weapons are
    // avatar-locked and intentionally have none (yet).
    for(const w of WEAPONS.filter(w=>!w.signatureFor))
      expect(looksForWeapon(w.id).length,w.id).toBeGreaterThan(0);
  });
  it('each world has a unique theme + landscape',()=>{
    expect(new Set(WORLDS.map(w=>w.theme)).size).toBe(6);
    for(const w of WORLDS)expect(w.landscape.length).toBeGreaterThanOrEqual(5);
  });
  it('chapter 1 is the linear A→B Gearheart Run (mega upgrade)',()=>{
    expect(CAMPAIGN[0]).toMatchObject({arena:'clock',mode:'linear-ab',parTimeSec:315});
    expect(CAMPAIGN.map(c=>c.parTimeSec)).toEqual([315,310,325,335,340,355]);
    expect(CAMPAIGN.every(c=>c.mode==='linear-ab'&&c.goal.type==='linear'
      &&c.goal.need===4)).toBe(true);
    expect(BETA_LEVEL_1.start.id).toBe('A');
    expect(BETA_LEVEL_1.finish.id).toBe('B');
    expect(BETA_LEVEL_1.objectives).toHaveLength(4);
    expect(BETA_LEVEL_1.objectives.reduce((s,o)=>s+o.parTimeSec,0)).toBe(120);
    expect(BETA_LEVEL_1.route.length).toBeGreaterThanOrEqual(8);
    for(const o of BETA_LEVEL_1.objectives){
      expect(o.spawns.length).toBeGreaterThanOrEqual(o.kind==='resonant'?2:1);
      for(const s of o.spawns)
        expect(OPERATORS.some(op=>op.id===s.operatorId),s.operatorId).toBe(true);
    }
  });
  it('progression rule kept: Clock arena unlocks by clearing chapter 1',()=>{
    expect(ARENA_UNLOCKS.find(a=>a.arena==='clock')?.byChapter).toBe(1);
    expect(isArenaUnlockedByProgress('clock',[])).toBe(false);
    expect(isArenaUnlockedByProgress('clock',[1])).toBe(true);
    expect(isArenaUnlockedByProgress('void',[1])).toBe(false);
    expect(isArenaUnlockedByProgress('void',[1,2])).toBe(true);
    expect(isArenaUnlockedByProgress('burrow',[1,2,3])).toBe(true);
    expect(isChapterUnlockedByProgress(4,1)).toBe(false);
    expect(isChapterUnlockedByProgress(4,4)).toBe(true);
  });
  it('0.14.0 free-for-now: fresh save gets every chapter + arena (Alice jump)',()=>{
    expect(ALL_MAPS_UNLOCKED_FREE).toBe(true);
    // No sign-in, no completions, frontier still 1 — everything playable.
    for(const c of CAMPAIGN)expect(isChapterUnlocked(c.id,1),`ch${c.id}`).toBe(true);
    expect(isChapterUnlocked(4,1)).toBe(true); // Wonderland / Alice
    for(const w of WORLDS)expect(isArenaUnlocked(w.id,[]),w.id).toBe(true);
    expect(unlockedArenas([]).sort()).toEqual(WORLDS.map(w=>w.id).sort());
    expect(nextChapter({unlocked:1,completed:[1,2,3],stars:{}})?.id).toBe(4);
    // Unknown ids stay locked even while free.
    expect(isArenaUnlocked('mars',[])).toBe(false);
    expect(isChapterUnlocked(99,1)).toBe(false);
  });
  it('completeChapter pays + unlocks once; replay is free of both',()=>{
    const fresh={unlocked:1,completed:[],stars:{}};
    const done=completeChapter(fresh,1,200);
    expect(done.rewardCoins).toBe(600);
    expect(done.newlyUnlockedArenas).toEqual(['clock']);
    expect(done.newlyUnlockedChapter).toBe(2);
    expect(done.progress).toMatchObject({unlocked:2,completed:[1],stars:{'1':3}});
    const replay=completeChapter(done.progress,1,90);
    expect(replay.rewardCoins).toBe(0);
    expect(replay.newlyUnlockedArenas).toEqual([]);
    expect(replay.progress.completed).toEqual([1]);
  });
});

describe('avatar vs skin + limited time (0.15.6)',()=>{
  it('LOADOUT tab replaces OPERATORS',()=>{
    expect(MENU_TABS.map(t=>t.label)).toEqual(['PLAY','CAMPAIGN','LOADOUT','STORE — FREE']);
  });
  it('two xFactors merged: ego is a skin, not a roster avatar',()=>{
    expect(AVATARS.some(a=>a.id==='ego')).toBe(false);
    expect(skinsForAvatar('xfactor-stock').map(s=>s.id))
      .toContain('ego-original');
  });
  it('three sections: core free / unlockable / limited, one limited featured',()=>{
    expect(LIMITED_AVATARS.map(a=>a.id).sort()).toEqual(['alice-b','chris','royal']);
    expect(BASE_AVATARS.length).toBe(AVATARS.length-3);
    expect(CORE_AVATARS.map(a=>a.id)).toEqual(['gremlin','rookie','wanderer','host','xfactor-stock','keytar','singer','surfer','burrow']);
    expect(CORE_AVATARS[4]!.id).toBe('xfactor-stock'); // centre of roster image
    expect(UNLOCKABLE_AVATARS.map(a=>a.id)).toEqual(['void','clock','mono','nightmare']);
    expect(AVATAR_SECTIONS.map(x=>x.id)).toEqual(['core','unlockable','limited']);
    expect(AVATAR_SECTIONS.flatMap(x=>x.avatars).length).toBe(AVATARS.length);
    for(const a of UNLOCKABLE_AVATARS)expect(a.coins).toBeGreaterThan(0);
    for(const a of LIMITED_AVATARS){
      expect(a.limited?.freeForNow).toBe(true);
      expect(a.limited?.endsAt).toBeNull();}
    expect(AVATARS[0]!.id).toBe('gremlin'); // permanent base, leftmost
    expect(CORE_AVATARS[0]!.id).toBe('gremlin');
    expect(LIMITED_AVATARS).toContain(featuredLimitedAvatar(new Date(0)));
    expect(featuredLimitedAvatar(new Date(86400000)).id)
      .not.toBe(featuredLimitedAvatar(new Date(0)).id);
    expect(new Set([0,1,2].map(d=>featuredLimitedAvatar(new Date(d*86400000)).id)).size).toBe(3);
  });
  it('0.18 skins: dark mirror Alice + spade knight attack variant',()=>{
    const dark=skinById('alice-mirror-skin')!;
    expect(dark.name).toContain('Dark Mirror');
    expect(skinModelRef(dark.id)).toEqual({category:'skin',id:'alice-mirror'});
    const spade=skinById('card-knight-spades')!;
    expect(spade.avatarId).toBe('royal');
    expect(skinModelRef(spade.id)).toEqual({category:'skin',id:'card-knight-spades'});
    const lance=signatureWeaponForAvatar('royal');
    const variant=applySkinAttackModifier(lance,spade.id);
    expect(variant.name).toBe('Spade Blade Lance');
    expect(variant.dmg).toBeLessThan(lance.dmg);       // ranged weaker
    expect(variant.rateMs).toBeGreaterThan(lance.rateMs); // ranged slower
    const heartMelee=meleeProfileForAvatar('royal');
    const spadeMelee=meleeProfileForAvatar('royal',spade.id);
    expect(spadeMelee.dmgMul).toBeGreaterThan(heartMelee.dmgMul);
    expect(spadeMelee.rateMul).toBeGreaterThan(heartMelee.rateMul);
    // Non-signature / no-attack skins pass through untouched.
    expect(applySkinAttackModifier(weaponById('pulse-rifle'),spade.id).name)
      .toBe(weaponById('pulse-rifle').name);
    expect(applySkinAttackModifier(lance,dark.id)).toBe(lance);
  });
  it('every skin belongs to a real avatar; every avatar has skins',()=>{
    for(const sk of AVATAR_SKINS)
      expect(AVATARS.some(a=>a.id===sk.avatarId),sk.id).toBe(true);
    for(const a of AVATARS)expect(skinsForAvatar(a.id).length).toBeGreaterThan(0);
  });
});

describe('signature upgrades (0.16.2)',()=>{
  it('3 tiers x 2 mods, sequential validation',()=>{
    expect(SIGNATURE_UPGRADE_TIERS.length).toBe(3);
    for(const t of SIGNATURE_UPGRADE_TIERS)expect(t.mods.length).toBe(2);
    expect(normalizeSignatureChoices([null,'extended',null]))
      .toEqual([null,null,null]);
    expect(normalizeSignatureChoices(['sharpened','bogus','surge']))
      .toEqual(['sharpened',null,null]);
    expect(normalizeSignatureChoices('junk')).toEqual([null,null,null]);
  });
  it('bounded: max damage path <=+16%, rate path >=0.87x, mag capped',()=>{
    const sig=signatureWeaponForAvatar('xfactor-stock');
    const dmg=applySignatureUpgrades(sig,['sharpened','extended','surge']);
    expect(dmg.dmg/sig.dmg).toBeLessThanOrEqual(1.161);
    expect(dmg.mag).toBeLessThanOrEqual(Math.ceil(sig.mag*1.38));
    const fast=applySignatureUpgrades(sig,['swift','steady','rapid']);
    expect(fast.rateMs/sig.rateMs).toBeGreaterThanOrEqual(0.865);
    expect(fast.spread).toBeLessThan(sig.spread);
    expect(fast.dmg).toBe(sig.dmg); // handling path is not more damage
  });
  it('non-signature weapons never upgrade',()=>{
    const shared=weaponById('glitch-smg');
    expect(applySignatureUpgrades(shared,['sharpened','extended','surge']))
      .toBe(shared);
  });
});
