import {describe,it,expect} from 'vitest';
import {OPERATORS,WORLDS,WEAPONS,WEAPON_LOOKS,CAMPAIGN,BETA_LEVEL_1,
  ALL_MAPS_UNLOCKED_FREE,TESTING_ALL_FREE_UNLOCK,effectiveCoinCost,LIMITED_WEAPONS,limitedWeaponUnlocked,ARENA_UNLOCKS,isArenaUnlocked,unlockedArenas,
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
    expect(CAMPAIGN[0]).toMatchObject({arena:'clock',mode:'linear-ab',parTimeSec:480});
    expect(CAMPAIGN.map(c=>c.parTimeSec)).toEqual([480,480,480,480,480,480]);
    expect(CAMPAIGN.every(c=>c.mode==='linear-ab'&&c.goal.type==='linear'
      &&c.goal.need===(c.id===1?5:4))).toBe(true); // Ch1 5 sections since 0.24.13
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
  it('0.24.5 testing: everything free by clicking, prices dormant',()=>{
    expect(TESTING_ALL_FREE_UNLOCK).toBe(true);
    expect(effectiveCoinCost(2400)).toBe(0);
    expect(effectiveCoinCost(0)).toBe(0);
    // End-state pricing data intact for when the flag flips off.
    expect(UNLOCKABLE_AVATARS.every(a=>a.coins>0)).toBe(true);
    expect(SIGNATURE_UPGRADE_TIERS.map(t=>t.costCoins))
      .toEqual([400,900,1800]);
    // Limited still locked until the unlock click records ownership.
    for(const w of LIMITED_WEAPONS){
      expect(limitedWeaponUnlocked(w.id,[]),w.id).toBe(false);
      expect(limitedWeaponUnlocked(w.id,[w.id]),w.id).toBe(true);}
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
  it('two xFactors merged; EGO skin Xed (0.19): default look only',()=>{
    expect(AVATARS.some(a=>a.id==='ego')).toBe(false);
    expect(skinsForAvatar('xfactor-stock').map(s=>s.id))
      .toEqual(['xfactor-stock-default','xfactor-alt-v03']); // EGO gone; Alt v.03 Dec 24
    expect(skinById('ego-original')).toBeUndefined();
    expect(skinById('card-knight-gilded')).toBeUndefined();
    expect(skinById('card-knight-spades')).toBeUndefined();
  });
  it('three sections: core free / unlockable / limited, one limited featured',()=>{
    expect(LIMITED_AVATARS.map(a=>a.id).sort()).toEqual(['alice-b','chris','mila','royal']);
    expect(BASE_AVATARS.length).toBe(AVATARS.length-4);
    expect(CORE_AVATARS.map(a=>a.id)).toEqual(['gremlin','clock','void','xfactor-stock','wanderer','mono','keytar']);
    expect(CORE_AVATARS.map(a=>a.name)).toEqual(['Mischief','Gearbound','Hex','xFactor','Wanderer','Rockfall','NeonKeys']);
    expect(CORE_AVATARS[3]!.id).toBe('xfactor-stock'); // centre of promo top 7
    for(const a of CORE_AVATARS){expect(a.coins,a.id).toBe(0);
      expect(a.usd,a.id).toBe('FREE');}
    expect(UNLOCKABLE_AVATARS.map(a=>a.id)).toEqual(['rookie','host','singer','surfer','burrow','nightmare']);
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
  it('0.19 versions: Dark Mirror Alice only; Shadow Spade is royal base',()=>{
    const dark=skinById('alice-mirror-skin')!;
    expect(dark.name).toContain('Dark Mirror');
    expect(skinModelRef(dark.id)).toEqual({category:'skin',id:'alice-mirror'});
    // Non-default versions: Dark Mirror + xFactor Alt v.03 (Dec 24).
    expect(AVATAR_SKINS.filter(s=>!s.id.endsWith('-default')).map(s=>s.id))
      .toEqual(['royal-spade-skin','alice-mirror-skin','xfactor-alt-v03']);
    const alt=skinById('xfactor-alt-v03')!;
    expect(alt.avatarId).toBe('xfactor-stock');
    expect(alt.coins).toBe(0);
    expect(skinModelRef(alt.id)).toEqual({category:'skin',id:'xfactor-alt'});
    expect(skinsForAvatar('xfactor-stock').map(s=>s.id))
      .toEqual(['xfactor-stock-default','xfactor-alt-v03']);
    const spade=skinById('royal-default')!;
    expect(spade.avatarId).toBe('royal');
    // 0.24: Hearts base, Spade alternate suit (no duplicate Spades)
    expect(spade.name).toBe('Card Knight — Crimson Heart');
    expect(skinModelRef(spade.id)).toEqual({category:'skin',id:'card-knight-hearts'});
    expect(skinModelRef('royal-spade-skin')).toEqual({category:'skin',id:'card-knight-spades'});
    expect(AVATARS.find(a=>a.id==='royal')!.model)
      .toBe('assets/models/operators/card-knight-hearts.glb');
    expect(skinsForAvatar('royal').map(s=>s.id))
      .toEqual(['royal-default','royal-spade-skin']);
    const lance=signatureWeaponForAvatar('royal');
    // Base variant applies with the default skin AND with no skinId.
    for(const variant of [applySkinAttackModifier(lance,spade.id),
        applySkinAttackModifier(lance,undefined)]){
      expect(variant.name).toBe('Heart Blade Lance');
      expect(variant.dmg).toBeLessThan(lance.dmg);       // ranged weaker
      expect(variant.rateMs).toBeGreaterThan(lance.rateMs);} // ranged slower
    const spadeMelee=meleeProfileForAvatar('royal');
    expect(spadeMelee).toEqual(meleeProfileForAvatar('royal',spade.id));
    expect(spadeMelee.dmgMul).toBeCloseTo(1.35*1.3);   // heavy Blade Slash
    expect(spadeMelee.rateMul).toBeCloseTo(0.72*1.35); // slower swing
    expect(spadeMelee.label).toContain('Blade Slash');
    // Non-signature weapons / no-attack skins pass through untouched.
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

import {SIGNATURE_POWERS,signaturePowerForAvatar,resolveSignaturePower,brPowerChoices,AVATARS as AV2} from './index';
describe('0.19 signature powers + roster sections',()=>{
  it('every avatar has exactly one signature power',()=>{
    for(const a of AV2)
      expect(SIGNATURE_POWERS.filter(p=>p.avatarId===a.id),a.id).toHaveLength(1);
  });
  it('campaign always uses character power; BR only owned choices',()=>{
    expect(resolveSignaturePower('campaign','alice-b','power-mono',['mono']).avatarId).toBe('alice-b');
    expect(resolveSignaturePower('br','alice-b','power-mono',['mono']).avatarId).toBe('mono');
    expect(resolveSignaturePower('br','alice-b','power-mono',[]).avatarId).toBe('alice-b');
    expect(brPowerChoices(['gremlin'],'xfactor-stock').map(p=>p.avatarId).sort())
      .toEqual(['gremlin','xfactor-stock']);
  });
  it('roster is base 7 / unlockable 6 / limited 4 (Mila Dec 27); Dark Mirror + xFactor Alt versions',()=>{
    expect(CORE_AVATARS).toHaveLength(7);
    expect(UNLOCKABLE_AVATARS).toHaveLength(6);
    expect(LIMITED_AVATARS.map(a=>a.id).sort()).toEqual(['alice-b','chris','mila','royal']);
    expect(AVATARS).toHaveLength(17);
    expect(skinsForAvatar('alice-b').some(s=>s.id==='alice-mirror-skin')).toBe(true);
    expect(skinsForAvatar('royal').map(s=>s.id)).toEqual(['royal-default','royal-spade-skin']);
    expect(signaturePowerForAvatar('royal').name).toBe('Heart Nova');
  });
});
