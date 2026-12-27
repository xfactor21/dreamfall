import operators from './data/operators.json';
import worlds from './data/worlds.json';
import weapons from './data/weapons.json';
import abilities from './data/abilities.json';
import campaign from './data/campaign.json';
import store from './data/store.json';
export type Rarity='common'|'rare'|'epic'|'legendary';
/** Designed skin data: drives the procedural silhouette in
 *  apps/game/src/characters/operatorMesh.ts (kind = headgear/back/chest build). */
export interface SkinDesign{kind:string;headgear:string;back:string;chest:string;
  pattern:string;visor:string;silhouette:'slim'|'standard'|'bulky'|'gown';
  trim:string;previewPose:string}
export interface Operator{id:string;name:string;rarity:string;desc:string;coins:number;shards:number;usd:string;c1:string;c2:string;accent:string;role:string;model:string;status:string;skin:SkinDesign}
export interface World{id:string;name:string;bg:string;fog:string;sky:string[];ground:string[];block:string;trim:string[];planet:string;ring:string;prop:string;pad:string;arenaRadius:number;blocks:[number,number,number,number,number][];pads:[number,number][];
  theme:string;tagline:string;landscape:string[];ambient:string;surface:string;landmark:string;
  unlock:{byChapter:number;defaultUnlocked:boolean}}
export interface WeaponDesign{silhouette:string;body:string;trim:string;glow:string;charm:string;muzzle:string}
/** How Game.ts resolves a trigger pull (0.11 Pass 7, docs/WEAPONS-0.11.md):
 *  hitscan = instant ray(s); projectile = travelling body + splash on
 *  impact; melee = arc check, no ammo; beam = hitscan ticks with ramp. */
export type WeaponKind='hitscan'|'projectile'|'melee'|'beam';
export type WeaponRangeClass='melee'|'close'|'mid'|'long'|'splash';
export interface Weapon{
  id:string;name:string;kind:WeaponKind;
  /** Avatar id this weapon is the SIGNATURE (locked primary) for. */
  signatureFor?:string;
  /** Limited-time purchasable weapon (0.24.4: Chrono Loom, Void
   *  Aquarium, Crown of Teeth). Equippable as second weapon [2]
   *  even when melee; store look carries the limited listing. */
  limited?:boolean;
  /** One-line identity + the tradeoff that keeps it from dominating. */
  role:string;weakness:string;rangeClass:WeaponRangeClass;
  /** Damage per pellet/round/tick/swing. Direct-hit total for projectile
   *  (splash-only damage is projectile.splashDmg). */
  dmg:number;
  /** Ms between trigger pulls (burst: ms between burst starts; beam:
   *  ms between ticks; melee: ms between swings). */
  rateMs:number;
  /** Rounds per mag (burst counts rounds, beam counts ticks).
   *  Melee sentinel: 999 = infinite, reloadMs 0 = never reloads. */
  mag:number;spread:number;pellets:number;reloadMs:number;auto:boolean;
  keytar?:boolean;pierce?:boolean;ads?:boolean;
  /** ADS camera FOV when ads (default 64 in Game). */
  adsFov?:number;
  /** Nominal range where the weapon is meant to fight, metres. */
  effectiveRangeM:number;
  /** Hard cap: rays/projectiles despawn, beam/melee cannot reach past. */
  maxRangeM:number;
  /** Damage falloff: full to falloffStartM, linear to falloffMinMul at
   *  falloffEndM, flat after (see weaponDamageMulAtRange). */
  falloffStartM:number;falloffEndM:number;falloffMinMul:number;
  /** Move-speed multiplier while equipped (sword 1.05 … bazooka 0.85). */
  moveMul:number;
  /** Viewmodel recoil strength (WeaponView.kick argument). */
  kick:number;
  /** Headshot damage multiplier (1 = no bonus: splash/melee/beam).
   *  NOTE: dummies/br currently hard-double headshots downstream. */
  headshotMul:number;
  /** On-beat resonance window multiplier (keytar identity). */
  resonanceWindowMul?:number;
  burst?:{count:number;intervalMs:number};
  projectile?:{speedMps:number;gravityMps2:number;splashRadiusM:number;
    /** Max splash-only damage at the centre, linear to 0 at the rim. */
    splashDmg:number;
    /** Fraction of splash the shooter takes from their own rocket. */
    selfDmgMul:number;
    /** Ms after launch before impact can detonate (point-blank safety). */
    armMs:number};
  melee?:{rangeM:number;arcDeg:number;
    /** Forward dash distance on swing (toward aim), if off cooldown. */
    lungeM:number;lungeCooldownMs:number;
    /** Fraction of damage dealt returned as health. */
    lifestealMul:number};
  beam?:{
    /** Ms of continuous on-target ticks to reach rampMaxMul. */
    rampMs:number;rampMaxMul:number};
  design:WeaponDesign}
/** Damage one trigger pull deals if everything connects (burst counts
 *  every round, scattergun every pellet). */
export const weaponDamagePerTrigger=(w:Weapon)=>
  w.dmg*w.pellets*(w.burst?.count??1);
/** Trigger pulls per magazine (burst: mag rounds / rounds per burst). */
export const weaponTriggersPerMag=(w:Weapon)=>
  Math.max(1,Math.floor(w.mag/(w.burst?.count??1)));
/** Burst DPS: perfect-connection damage rate inside one magazine.
 *  Beam excludes ramp (ramps to burstDps*beam.rampMaxMul on target);
 *  bazooka is single-target direct only (splash adds AoE on top). */
export const weaponBurstDps=(w:Weapon)=>
  weaponDamagePerTrigger(w)/w.rateMs*1000;
/** Sustained DPS across reload/vent cycles. Melee never reloads. */
export const weaponSustainedDps=(w:Weapon)=>{
  if(w.kind==='melee')return weaponBurstDps(w);
  const trig=weaponTriggersPerMag(w);
  return trig*weaponDamagePerTrigger(w)/(trig*w.rateMs+w.reloadMs)*1000;
};
/** Ideal time-to-kill (ms, first shot at t=0, everything connects at
 *  full damage). Excludes projectile travel, melee closing distance,
 *  beam ramp and resonance — see docs/WEAPONS-0.11.md. */
export const weaponTtkMs=(w:Weapon,hp=200)=>{
  const per=weaponDamagePerTrigger(w),trig=weaponTriggersPerMag(w);
  const pulls=Math.ceil(hp/per);
  const reloads=w.kind==='melee'?0:Math.floor((pulls-1)/trig);
  return (pulls-1)*w.rateMs+reloads*w.reloadMs
    +(w.burst?(w.burst.count-1)*w.burst.intervalMs:0);
};
/** Falloff multiplier at a distance. 0 past maxRangeM for beam/melee
 *  (hard caps); hitscan/projectile keep falloffMinMul to maxRangeM. */
export const weaponDamageMulAtRange=(w:Weapon,distM:number)=>{
  if(distM>w.maxRangeM)return 0;
  if(distM<=w.falloffStartM)return 1;
  if(distM>=w.falloffEndM)return w.falloffMinMul;
  const t=(distM-w.falloffStartM)/(w.falloffEndM-w.falloffStartM);
  return 1+(w.falloffMinMul-1)*t;
};
/** A store weapon look: cosmetic only, bound to one weapon, previewable as a
 *  real mesh via weapons/viewmodel.ts createWeaponPreview(lookId). */
export interface WeaponLook{id:string;name:string;rarity:string;desc:string;coins:number;shards:number;usd:string;icon:string;accent:string;
  weaponId:string;finish:string;pattern:string;palette:{body:string;trim:string;glow:string};preview:string}
export interface Ability{id:string;name:string;rarity:string;desc:string;coins:number;shards:number;usd:string;icon:string;accent:string;cooldownMs:number}

export interface CampaignSpawn{x:number;z:number;y:number;patrol:number;health:number;operatorId:string}
export interface CampaignObjective{id:string;label:string;kind:string;need:number;parTimeSec:number;
  waypoint:{x:number;z:number;y:number;radius:number};hint:string;spawns:CampaignSpawn[]}
export interface CampaignLevel{id:string;kind:'linear-ab';arena:string;parTimeSec:number;
  start:{id:string;label:string;x:number;z:number;y:number;yaw:number;spawn:{x:number;z:number;y:number}};
  finish:{id:string;label:string;x:number;z:number;y:number;radius:number};
  route:{x:number;z:number;y:number}[];objectives:CampaignObjective[];
  failState:string;rewards:{coins:number;unlockArena:string;unlockChapter:number}}
export interface CampaignChapter{id:number;arena:string;title:string;sub:string;
  goal:{type:string;need:number;label:string};reward:number;mode:string;parTimeSec:number;
  unlocks:{arena?:string;chapter?:number;note?:string};lines:[string,string][];
  level?:CampaignLevel}

export const OPERATORS=operators as Operator[];
export const WORLDS=worlds as unknown as World[];
export const WEAPONS=weapons as Weapon[];
export const ABILITIES=abilities as Ability[];
export const CAMPAIGN=campaign as unknown as CampaignChapter[];
export const STORE=store;
export const WEAPON_LOOKS=store.weaponLooks as WeaponLook[];
export const MENU_TABS=[{id:'play',label:'PLAY'},{id:'campaign',label:'CAMPAIGN'},{id:'loadout',label:'LOADOUT'},{id:'store',label:'STORE — FREE'}] as const;
export type MenuTab=typeof MENU_TABS[number]['id'];
export const TUNING={bpm:120,resonanceWindowMs:95,resonanceMultiplier:1.5,resonanceAmpWindowMs:150,resonanceAmpMultiplier:1.75,arenaRadius:46,tickHz:30,saveKeys:{demo:'dreamfall-demo-v2',settings:'dreamfall-settings-v3'}} as const;
export const worldById=(id:string)=>WORLDS.find(w=>w.id===id)??WORLDS[0]!;
export const operatorById=(id:string)=>OPERATORS.find(o=>o.id===id)??OPERATORS[0]!;
/** AVATAR vs SKIN (0.15.6, Chris): an AVATAR is a base playable
 *  character (own silhouette/kit/identity), unlockable free. A SKIN
 *  belongs to exactly one avatar and changes that avatar's appearance
 *  (drastically, by design) — purchasable/claimable, equipped per
 *  avatar in LOADOUT, never a separate roster slot. The two xFactor
 *  entries merged and (0.19, Chris Xed the EGO skin) xFactor has only
 *  his default look; 'ego' stays in OPERATORS only so legacy
 *  bots/MP/campaign ids resolve — not a roster slot, not a skin.
 *  LIMITED avatars (Alice, Card Knight — Shadow Spade, Chris) are store characters with a
 *  limited-time rotation slot — free + indefinite for now, but the
 *  separation/flag/countdown architecture is real. */
export type AvatarAvailability='core'|'unlockable'|'limited';
export interface Avatar extends Operator{availability:AvatarAvailability;
  limited?:{slot:string;endsAt:string|null;freeForNow:true}}
const LIMITED:Record<string,{slot:string}>={'alice-b':{slot:'wonderland'},
  'royal':{slot:'wonderland'},'chris':{slot:'creator'},
  // 0.24.22 (Chris Dec 27): Spunky Mila, limited right beside Chris,
  // god mode (see gameplay/milaKit.ts). Order in operators.json puts
  // her immediately after Chris in the LIMITED section.
  'mila':{slot:'creator'}};
/** BASE FREE (0.19, Chris): exactly the promo top 7, in promo order
 *  (Mischief, Gearbound, Hex, xFactor centre, Wanderer, Rockfall,
 *  NeonKeys) — owned from the first save, coins 0.
 *  UNLOCKABLE/PURCHASABLE: Rookie/Host/Singer/Surfer/Burrow/Nightmare,
 *  bought with in-game coins (their `coins` price, all > 0).
 *  LIMITED: Alice/Card Knight — Shadow Spade/Chris. */
export const CORE_FREE_AVATAR_IDS=['gremlin','clock','void',
  'xfactor-stock','wanderer','mono','keytar'] as const;
export const UNLOCKABLE_AVATAR_IDS=['rookie','host','singer','surfer',
  'burrow','nightmare'] as const;
const availabilityOf=(id:string):AvatarAvailability=>
  LIMITED[id]?'limited'
  :(CORE_FREE_AVATAR_IDS as readonly string[]).includes(id)?'core':'unlockable';
export const AVATARS:Avatar[]=OPERATORS.filter(o=>o.id!=='ego').map(o=>({
  ...o,availability:availabilityOf(o.id),
  ...(LIMITED[o.id]?{limited:{slot:LIMITED[o.id]!.slot,endsAt:null,
    freeForNow:true as const}}:{})}));
export const CORE_AVATARS=CORE_FREE_AVATAR_IDS.map(id=>
  AVATARS.find(a=>a.id===id)!);
export const UNLOCKABLE_AVATARS=UNLOCKABLE_AVATAR_IDS.map(id=>
  AVATARS.find(a=>a.id===id)!);
/** Back-compat: non-limited roster. */
export const BASE_AVATARS=AVATARS.filter(a=>a.availability!=='limited');
export const LIMITED_AVATARS=AVATARS.filter(a=>a.availability==='limited'); // Alice/Card Knight/Chris/Mila
export const AVATAR_SECTIONS=[
  {id:'core' as const,label:'BASE FREE',avatars:CORE_AVATARS,
   blurb:'The promo top 7 — Mischief, Gearbound, Hex, xFactor, Wanderer, Rockfall, NeonKeys. Free and owned from the start.'},
  {id:'unlockable' as const,label:'UNLOCKABLE / PURCHASABLE',
   avatars:UNLOCKABLE_AVATARS,
   blurb:'Unlock with in-game coins earned by playing. No real money.'},
  {id:'limited' as const,label:'LIMITED TIME',avatars:LIMITED_AVATARS,
   blurb:'Limited-time characters — claim free during the window.'}];
export const isCoreFreeAvatar=(id:string)=>
  (CORE_FREE_AVATAR_IDS as readonly string[]).includes(id);
export const avatarById=(id:string)=>AVATARS.find(a=>a.id===id)??AVATARS[0]!;
/** The limited-time character featured beside the store right now:
 *  rotates daily through LIMITED_AVATARS so one is ALWAYS showing. */
export const featuredLimitedAvatar=(now=new Date())=>
  LIMITED_AVATARS[Math.floor(now.getTime()/86400000)%LIMITED_AVATARS.length]!;
export interface SkinAttackModifier{label:string;
  /** Signature weapon rename + stat multipliers (0.18 spades). */
  signatureName?:string;signatureDmgMul?:number;signatureRateMul?:number;
  /** Melee [3] multipliers on top of meleeProfileForAvatar. */
  meleeDmgMul?:number;meleeRateMul?:number}
export interface AvatarSkin{id:string;avatarId:string;name:string;
  rarity:string;desc:string;coins:number;accent:string;
  /** Drastic-appearance model override as an asset ref
   *  ('skin:alice-mirror'); resolved by assets/manifest TABLES.skin. */
  model?:string;
  /** Procedural-fallback palette when the GLB is unavailable. */
  palette?:{c1:string;c2:string;accent:string};
  /** Honest attack variant (never strictly stronger: see desc). */
  attack?:SkinAttackModifier;
  design:SkinDesign}
/** 0.19 (Chris Xed Card Knight Heart, Gilded, and the EGO skin):
 *  the ONLY non-default version left is Alice — Dark Mirror. The
 *  supplied Shadow Spade knight is royal's base/default itself, so
 *  'royal-default' carries the spade model + attack variant (weaker,
 *  slower Spade Blade Lance; much harder, slower Blade Slash melee)
 *  instead of 'card-knight-spades' existing as a separate skin. */
export const AVATAR_SKINS:AvatarSkin[]=[
  ...AVATARS.map(a=>a.id==='royal'
    ?{id:'royal-default',avatarId:'royal',
      // 0.24 Chris: Hearts incorporated (supersedes 0.19 removal);
      // base = Crimson Heart, Shadow Spade = alternate suit skin,
      // so Loadout no longer shows two identical Spades.
      name:'Card Knight — Crimson Heart',rarity:'legendary',
      desc:'Base/default Card Knight: crimson heart knight, 2.7m tower of red plate and crystal blade. Heart Blade Lance signature, heavy Blade Slash melee.',
      coins:0,accent:'#ff2e4d',model:'skin:card-knight-hearts',
      palette:{c1:'#7a1020',c2:'#14060a',accent:'#ff2e4d'},
      attack:{label:'Blade Slash — heavy melee, weaker lance',
        signatureName:'Heart Blade Lance',signatureDmgMul:0.82,
        signatureRateMul:1.18,meleeDmgMul:1.3,meleeRateMul:1.35},
      // 0.24.15 glyph fix: Crimson Heart wears a HEART glyph
      // (was inheriting the spade chest design = recolored spade).
      design:{...a.skin,trim:'#ff2e4d',pattern:'crimson-heart',
        chest:'heart'}}
    :{id:`${a.id}-default`,avatarId:a.id,
      name:`${a.name.split('—')[0]!.trim()} — Default`,rarity:'common',
      desc:'Base look. Always owned with the avatar.',coins:0,
      accent:a.accent,design:a.skin}),
  {id:'royal-spade-skin',avatarId:'royal',
    name:'Card Knight — Shadow Spade',rarity:'legendary',
    desc:'Alternate suit: violet-black spade knight. Same 2.7m tower, same Blade Slash kit — Spade Blade Lance naming.',
    coins:0,accent:'#b45cff',model:'skin:card-knight-spades',
    palette:{c1:'#3a1a66',c2:'#07070c',accent:'#b45cff'},
    attack:{label:'Blade Slash — heavy melee, weaker lance',
      signatureName:'Spade Blade Lance',signatureDmgMul:0.82,
      signatureRateMul:1.18,meleeDmgMul:1.3,meleeRateMul:1.35},
    design:{...avatarById('royal').skin,trim:'#b45cff',
      pattern:'spade-shadow',chest:'spade'}},
  {id:'alice-mirror-skin',avatarId:'alice-b',name:'Alice — Dark Mirror',
    rarity:'legendary',desc:'The dark mirror Alice: shadow palette, one glowing cyan eye, fixed smile. Same girl, wrong reflection — full authored model + kit clips.',
    coins:0,accent:'#4fe3ff',model:'skin:alice-mirror',
    palette:{c1:'#1b2438',c2:'#07070c',accent:'#4fe3ff'},
    design:{...avatarById('alice-b').skin,trim:'#4fe3ff',pattern:'mirror-shadow'}},
  // Dec 24: xFactor-2 v.03 kit as ALT SKIN for now (Chris) — selectable
  // only inside equipped xFactor's panel, free, same X-Shuriken
  // Launcher signature (kit weapon included, stats unchanged).
  {id:'xfactor-alt-v03',avatarId:'xfactor-stock',name:'xFactor — Alt v.03',
    rarity:'legendary',desc:'Alt skin: striped hood, stitched neon mask, crossbody bags, full 14-clip kit (idle/run/jump/slide/melee/hurt/death/victory/weapon). Same X-Shuriken Launcher.',
    coins:0,accent:'#ff2e9a',model:'skin:xfactor-alt',
    palette:{c1:'#14141c',c2:'#07070c',accent:'#ff2e9a'},
    design:{...avatarById('xfactor-stock').skin,trim:'#ff2e9a',pattern:'neon-stitch'}},
];
export const skinsForAvatar=(avatarId:string)=>
  AVATAR_SKINS.filter(s=>s.avatarId===avatarId);
export const skinById=(id:string)=>AVATAR_SKINS.find(s=>s.id===id);
/** Skin model asset ref ('skin:<id>') or undefined for palette-only. */
export const skinModelRef=(skinId:string|undefined|null)=>{
  const m=skinId?skinById(skinId)?.model:undefined;
  if(!m)return undefined;
  const i=m.indexOf(':');
  return i>0?{category:m.slice(0,i),id:m.slice(i+1)}:undefined;
};
/** Apply a skin's attack variant to its avatar signature weapon.
 *  Non-signature weapons and skins without `attack` pass through. */
export function applySkinAttackModifier(w:Weapon,
    skinId:string|undefined|null):Weapon{
  // No skinId = the avatar's default look, whose attack variant (the
  // Shadow Spade base knight) still applies to its signature.
  const a=skinById(skinId??(w.signatureFor
    ?defaultSkinId(w.signatureFor):''))?.attack;
  if(!a||!w.signatureFor)return w;
  return{...w,name:a.signatureName??w.name,
    dmg:Math.round(w.dmg*(a.signatureDmgMul??1)*10)/10,
    rateMs:Math.round(w.rateMs*(a.signatureRateMul??1)),
    ...(w.projectile?{projectile:{...w.projectile,
      splashDmg:Math.round(w.projectile.splashDmg*
        (a.signatureDmgMul??1)*10)/10}}:{})};
}
/** Human-type avatars: regular face/eyes in menu, pull-down goggles/
 *  visor (X lenses) at gameplay start. xFactor mask is full-time;
 *  Alice/Card Knight/knight/monolith keep their own face rules. */
export const HUMAN_AVATAR_IDS=['rookie','wanderer','host','keytar','singer','surfer','burrow','chris','gremlin'];
export const isHumanAvatar=(id:string)=>HUMAN_AVATAR_IDS.includes(id);
export const defaultSkinId=(avatarId:string)=>`${avatarId}-default`;
export const weaponById=(id:string)=>WEAPONS.find(w=>w.id===id)??WEAPONS[0]!;
export const weaponIndexById=(id:string)=>Math.max(0,WEAPONS.findIndex(w=>w.id===id));
export const weaponLookById=(id:string)=>WEAPON_LOOKS.find(l=>l.id===id);
/** Limited-time weapons (0.24.4): locked in loadout until unlocked
 *  in STORE -> LIMITED. Unlock record = weapon id (or its limited
 *  look id, for saves that claimed the look) in save.owned. */
export const LIMITED_WEAPONS=WEAPONS.filter(w=>w.limited);
/** TESTING: EVERYTHING FREE, UNLOCK BY CLICKING (0.24.5, Chris Dec 24):
 *  end-state pricing stays in the data (avatar/skin/look/grenade/tier
 *  coin prices, limited ●2400) but is dormant — every unlock click
 *  costs 0 while this is on. Flip to false and pricing/gating return
 *  exactly as designed, no other code change. Unlocks still record
 *  in save.owned on click (not pre-owned), so the click flow itself
 *  is what gets tested. */
export const TESTING_ALL_FREE_UNLOCK=true;
/** Coin cost actually charged today for a planned price. */
export const effectiveCoinCost=(plannedCoins:number)=>
  TESTING_ALL_FREE_UNLOCK?0:plannedCoins;
export const limitedWeaponUnlocked=(id:string,
    owned:readonly string[]|undefined):boolean=>{
  const w=weaponById(id);if(!w.limited)return true;
  if(!owned)return false;
  return owned.includes(id)
    ||WEAPON_LOOKS.some(l=>l.weaponId===id&&owned.includes(l.id));};
export const looksForWeapon=(weaponId:string)=>WEAPON_LOOKS.filter(l=>l.weaponId===weaponId);
export const chapterById=(id:number)=>CAMPAIGN.find(c=>c.id===id);

/** Beta campaign level 1: linear A→B corridor through Clockwork Tower,
 *  ~2 min par (4 objectives × 25/30/35/30 s). Route/spawns/checkpoints are
 *  data (campaign.json ch.1 `level`); worlds/buildWorld renders the A/B
 *  gates + objective beacons when called with {campaignLevel:BETA_LEVEL_1}. */
export const BETA_LEVEL_1:CampaignLevel=CAMPAIGN[0]!.level!;

/** ALL MAPS FREE FOR NOW (0.14.0, Chris Dec 16): like skins/weapons, every
 *  campaign chapter + rumble/BR arena is unlocked with no sign-in and no
 *  play-through gating, so a fresh phone save can jump straight to Ch.4
 *  Wonderland/Alice. This is a flag, not a deletion: the progression rules
 *  below (ARENA_UNLOCKS, *ByProgress, completeChapter rewards/unlock bumps,
 *  save.campaign.unlocked/completed) stay intact and keep recording
 *  progress. Flip this to false when accounts/progression ship and gating
 *  returns exactly as designed — no other code change needed. */
export const ALL_MAPS_UNLOCKED_FREE=true;
/** Arena unlock logic (concept funnel): a layer's campaign corridor unlocks
 *  that layer's Arena Slayer arena. Ch.1 (Clock corridor) → Clock arena,
 *  Ch.2 → Void, Ch.3 → Burrow. Campaign itself is never gated by arena
 *  unlocks — you play the corridor first, then own the arena.
 *  INTEGRATION (ui/Game): gate the PLAY world-row + Quick Play arena choice
 *  with isArenaUnlocked(id, save.campaign.completed); while
 *  ALL_MAPS_UNLOCKED_FREE is on that is always true for real arenas. */
export interface ArenaUnlock{arena:string;byChapter:number;defaultUnlocked:boolean;label:string}
export const ARENA_UNLOCKS:ArenaUnlock[]=WORLDS.map(w=>({
  arena:w.id,byChapter:w.unlock.byChapter,defaultUnlocked:w.unlock.defaultUnlocked,
  label:`Clear Chapter ${w.unlock.byChapter} — ${chapterById(w.unlock.byChapter)?.title??''} to unlock ${w.name}`}));
/** Progression-only rule (future gating; kept tested while maps are free). */
export const isArenaUnlockedByProgress=(arenaId:string,completedChapters:readonly number[])=>{
  const u=ARENA_UNLOCKS.find(a=>a.arena===arenaId);
  return !!u&&(u.defaultUnlocked||completedChapters.includes(u.byChapter));
};
export const unlockedArenasByProgress=(completedChapters:readonly number[])=>
  ARENA_UNLOCKS.filter(a=>isArenaUnlockedByProgress(a.arena,completedChapters)).map(a=>a.arena);
/** What the UI gates on today: free-for-now flag wins, progression otherwise. */
export const isArenaUnlocked=(arenaId:string,completedChapters:readonly number[])=>
  ARENA_UNLOCKS.some(a=>a.arena===arenaId)&&
  (ALL_MAPS_UNLOCKED_FREE||isArenaUnlockedByProgress(arenaId,completedChapters));
export const unlockedArenas=(completedChapters:readonly number[])=>
  ARENA_UNLOCKS.filter(a=>isArenaUnlocked(a.arena,completedChapters)).map(a=>a.arena);
/** Campaign chapter gating, same flag: progression = chapter id <= the
 *  save's unlocked frontier; free-for-now = every built chapter playable. */
export const isChapterUnlockedByProgress=(chapterId:number,unlockedFrontier:number)=>
  CAMPAIGN.some(c=>c.id===chapterId)&&chapterId<=unlockedFrontier;
export const isChapterUnlocked=(chapterId:number,unlockedFrontier:number)=>
  CAMPAIGN.some(c=>c.id===chapterId)&&
  (ALL_MAPS_UNLOCKED_FREE||isChapterUnlockedByProgress(chapterId,unlockedFrontier));

export interface CampaignProgress{unlocked:number;completed:number[];stars:Record<string,number>}
/** Pure chapter-completion transition for the save layer. Returns the next
 *  progress plus what it newly unlocked (arena/chapter) and the coin reward,
 *  so UI can show "CLOCKWORK TOWER ARENA UNLOCKED" exactly once. Replays
 *  pay no reward and unlock nothing new. Stars: 3 = under par, 2 = under
 *  1.5× par, else 1 (timeSec optional). */
export function completeChapter(progress:CampaignProgress,chapterId:number,timeSec?:number){
  const chapter=chapterById(chapterId);
  const already=progress.completed.includes(chapterId);
  const completed=already?[...progress.completed]:[...progress.completed,chapterId].sort((a,b)=>a-b);
  const unlocked=Math.max(progress.unlocked,chapter?.unlocks.chapter??progress.unlocked);
  const stars={...progress.stars};
  if(chapter&&timeSec!==undefined){
    const earned=timeSec<=chapter.parTimeSec?3:timeSec<=chapter.parTimeSec*1.5?2:1;
    stars[String(chapterId)]=Math.max(stars[String(chapterId)]??0,earned);
  }else if(chapter&&!already)stars[String(chapterId)]=Math.max(stars[String(chapterId)]??0,1);
  // Banner diff uses progression, not the free flag: completing a chapter
  // still celebrates its arena even while every arena is already playable.
  const newlyUnlockedArenas=already?[]:unlockedArenasByProgress(completed)
    .filter(a=>!unlockedArenasByProgress(progress.completed).includes(a));
  return{progress:{unlocked,completed,stars},chapter,
    rewardCoins:already?0:(chapter?.reward??0),newlyUnlockedArenas,
    newlyUnlockedChapter:!already&&unlocked>progress.unlocked?unlocked:undefined};
}
export const nextChapter=(progress:CampaignProgress)=>
  CAMPAIGN.find(c=>!progress.completed.includes(c.id)&&
    isChapterUnlocked(c.id,progress.unlocked));

/** Arena geometry contract (0.9 Phase 1: ALL six worlds). ONE source of
 *  truth shared by the sim (collision) and the client world builder
 *  (visuals), so what you see is what you can stand on. Clock = enterable
 *  Gearheart tower (door-gap walls, bridge walkways, bell-chamber deck
 *  with a lift opening); Void = centre code-lake basin + Matrix-waterfall
 *  floating platforms to the high ledge; Burrow/Wonderland/Weave/Monolith
 *  get designed decks/steps/high ground ahead of their monument phases.
 *  Moving platforms, hazard/water volumes and bot waypoint graphs live in
 *  apps/game/src/worlds/monument.ts (arenaContract) and are test-checked
 *  against these static tops so the two never drift apart.
 *  Coordinates: x east, z south, top = walkable surface height (metres).
 *  kind 'wall'/'towerBase' = solid obstacle (top unreachable);
 *  'deck' = generic elevated slab; 'step' = stair tread. */
export type PlatformKind='plaza'|'bridge'|'tower'|'step'|'towerBase'|'deck'|'wall';
export interface Platform{x:number;z:number;w:number;d:number;top:number;bottom:number;kind:PlatformKind}
const stairs=(dirX:number,dirZ:number):Platform[]=>{
  // 5 brass steps from the arena floor up to the ring bridge (top 4.8).
  const out:Platform[]=[];
  for(let i=0;i<5;i++){
    const dist=25.9-i*1.55, top=0.8*(i+1);
    out.push(dirX!==0
      ?{x:dirX*dist,z:0,w:1.55,d:4.4,top,bottom:0,kind:'step'}
      :{x:0,z:dirZ*dist,w:4.4,d:1.55,top,bottom:0,kind:'step'});
  }
  return out;
};
/** Stair run climbing toward -z (north): treads from z0 southward-down. */
const stairRun=(x:number,zTop:number,topY:number,steps:number,
    width=3.4,run=1.5,baseY=0):Platform[]=>{
  const out:Platform[]=[];
  for(let i=0;i<steps;i++){
    const top=baseY+(topY-baseY)*(steps-i)/steps;
    out.push({x,z:zTop+run*i+run/2,w:width,d:run,top,
      bottom:Math.max(0,top-0.9),kind:'step'});
  }
  return out;
};
const P=(x:number,z:number,w:number,d:number,top:number,
  kind:PlatformKind='deck',bottom?:number):Platform=>
  ({x,z,w,d,top,bottom:bottom??Math.max(0,top-0.85),kind});

export const CLOCK_PLATFORMS:Platform[]=[
  {x:0,z:0,w:18,d:18,top:0.8,bottom:0,kind:'plaza'},
  {x:0,z:10.2,w:6,d:2.4,top:0.4,bottom:0,kind:'step'},
  {x:0,z:-10.2,w:6,d:2.4,top:0.4,bottom:0,kind:'step'},
  {x:10.2,z:0,w:2.4,d:6,top:0.4,bottom:0,kind:'step'},
  {x:-10.2,z:0,w:2.4,d:6,top:0.4,bottom:0,kind:'step'},
  // Enterable tower: 10x10 walls (top 5.2) with a 3.2m door gap per side
  // into the gear hall. The gear lift (monument.ts) rides the centre.
  ...([-1,1] as const).flatMap((s):Platform[]=>[
    P(s*3.3,5,3.4,1,5.2,'wall',0),P(s*3.3,-5,3.4,1,5.2,'wall',0),
    P(5,s*3.3,1,3.4,5.2,'wall',0),P(-5,s*3.3,1,3.4,5.2,'wall',0),
  ]),
  // elevated ring bridges (top 4.8) — the second combat layer
  {x:0,z:-18,w:39.6,d:3.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:0,z:18,w:39.6,d:3.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:18,z:0,w:3.6,d:39.6,top:4.8,bottom:3.95,kind:'bridge'},
  {x:-18,z:0,w:3.6,d:39.6,top:4.8,bottom:3.95,kind:'bridge'},
  // tower-to-bridge walkways (lift mid-stop height) N + S
  P(0,-11.5,3.6,13,4.8,'bridge',3.95),P(0,11.5,3.6,13,4.8,'bridge',3.95),
  // bell-chamber deck (top 8.6, exposed high ground) around the lift shaft
  P(0,-3.4,9,2.6,8.6,'deck',7.9),P(0,3.4,9,2.6,8.6,'deck',7.9),
  P(-3.4,0,2.6,4.2,8.6,'deck',7.9),P(3.4,0,2.6,4.2,8.6,'deck',7.9),
  // corner towers (top 6.2) with a hop-step from the bridges
  ...([[18,18],[18,-18],[-18,18],[-18,-18]] as const).flatMap(([x,z]):Platform[]=>[
    {x,z,w:9,d:9,top:6.2,bottom:5.35,kind:'tower'},
    {x:x-Math.sign(x)*5.4,z,w:1.8,d:3.6,top:5.5,bottom:4.7,kind:'step'},
  ]),
  ...stairs(0,1),...stairs(0,-1),...stairs(1,0),...stairs(-1,0),
];
/** Back-compat name (Phase 1 greybox contract, now the full tower). */
export const PHASE1_PLATFORMS=CLOCK_PLATFORMS;

export const VOID_PLATFORMS:Platform[]=[
  // code-lake basin floor (below arena grade; water surface 0.32)
  P(0,2,19,19,-0.85,'deck',-1.3),
  // waterfall floating platforms (static ones; de-rez shards between
  // them are moving platforms in monument.ts) climbing the north face
  P(-9,-30,3.4,3,1.3),P(-1,-33.5,3.4,3,3.7),P(6,-36,3.4,3,6.1),
  P(-1,-38,3.4,3,8.5),
  // exposed high ledge under the spire + summit step
  P(0,-40,15,6,11,'deck',10.1),P(0,-38.8,4,1.8,9.7,'step',8.9),
  // side decks over the rivers (rotation-lane high spots)
  P(20,14,7,6,3.2),P(-20,14,7,6,3.2),
  ...stairRun(20,17,3.2,4,3.4,1.5),...stairRun(-20,17,3.2,4,3.4,1.5),
];
export const BURROW_PLATFORMS:Platform[]=[
  P(24,26,12,12,-0.6,'deck',-1.05),          // pond basin
  P(0,-30,11,9,7.4,'deck',6.6),               // Mother cap high ground
  P(7,-24,6,6,5.4,'deck',4.7),                // cap-ring decks (spore lifts)
  P(-7,-24,6,6,5.4,'deck',4.7),
  // canopy branch ring: cap-ring decks linked around the hollow trunk
  P(12,-18,7,4.4,5.4,'bridge',4.7),P(-12,-18,7,4.4,5.4,'bridge',4.7),
  P(0,-15.5,9,4,5.4,'bridge',4.7),
  P(18,8,7,6,3),P(-18,8,7,6,3),               // root decks
  ...stairRun(18,11,3,4),...stairRun(-18,11,3,4),
  ...stairRun(12,-13.5,5.4,6),...stairRun(-12,-13.5,5.4,6),
];
export const WONDERLAND_PLATFORMS:Platform[]=[
  // tea-moat ring basin around the castle (four strips, hall stays dry)
  P(0,10.5,26,3,-0.55,'deck',-1),P(0,-10.5,26,3,-0.55,'deck',-1),
  P(-11.5,0,3,18,-0.55,'deck',-1),P(11.5,0,3,18,-0.55,'deck',-1),
  // reachable ramparts + turret tops (castle walls are 6m in buildWorld)
  P(0,-8,19,2.2,6.4,'deck',5.7),P(0,8,19,2.2,6.4,'deck',5.7),
  P(-9,0,2.2,17,6.4,'deck',5.7),P(9,0,2.2,17,6.4,'deck',5.7),
  // turret balconies (jump from rampart) — exposed castle high ground
  P(9,-8,5,5,7.6,'deck',7),P(-9,-8,5,5,7.6,'deck',7),
  P(9,8,5,5,7.6,'deck',7),P(-9,8,5,5,7.6,'deck',7),
  ...stairRun(0,1.5,6.4,8,3,1.5),              // hall stair to rampart
];
export const WEAVE_PLATFORMS:Platform[]=[
  P(-7,-24,6,6,6.4),P(7,-24,6,6,6.4),         // spool-tower decks
  P(0,-24,8,5,8.8,'deck',8),                  // warp-curtain top
  P(-14,-10,6,6,4.6),P(14,-10,6,6,4.6),       // shuttle docks
  // thread bridges: docks up to the spool decks (the Loom's verb)
  P(11,-17,6,9,5.4,'bridge',4.7),P(-11,-17,6,9,5.4,'bridge',4.7),
  ...stairRun(-14,-7,4.6,6),...stairRun(14,-7,4.6,6),
  ...stairRun(-7,-21,6.4,8),...stairRun(7,-21,6.4,8),
];
export const MONOLITH_PLATFORMS:Platform[]=[
  P(9,-20,7,7,6.8),P(-9,-20,7,7,6.8),         // broken-ring platforms
  P(0,-30,10,6,10.4,'deck',9.6),               // summit perch
  // shard spiral up the Door's face (east side; west is the updraft)
  P(15,-11,4.4,4.4,3.4),P(14,-19,4.4,4.4,5.1),
  P(-15,-11,4.4,4.4,3.4),
  ...stairRun(0,-27,10.4,5,3.4,1.5,6.8),
  ...stairRun(-9,-16.5,6.8,8),
  ...stairRun(15,-8.5,3.4,4),
];
export const ARENA_PLATFORMS:Record<string,Platform[]>={
  clock:CLOCK_PLATFORMS,void:VOID_PLATFORMS,burrow:BURROW_PLATFORMS,
  wonderland:WONDERLAND_PLATFORMS,weave:WEAVE_PLATFORMS,
  monolith:MONOLITH_PLATFORMS,
};
/** Platforms that exist in a given world (0.9: every arena). */
export const platformsFor=(worldId:string):Platform[]=>
  ARENA_PLATFORMS[worldId]??[];

/** SIGNATURE WEAPONS (0.16, Chris): every avatar's first weapon is
 *  their own unique signature, locked to slot [1] — xFactor shoots
 *  glowing pink X shurikens, Alice fans mirror shards, Card Knight
 *  throws spade lances, Chris blasts an X mic cannon, etc. Slot [2]
 *  is a freely equipped second weapon. Legacy 'ego' ids resolve to
 *  xFactor's X-Shuriken Launcher. */
export const SIGNATURE_WEAPON_BY_AVATAR:Record<string,string>=
  Object.fromEntries(WEAPONS.filter(w=>w.signatureFor)
    .map(w=>[w.signatureFor!,w.id]));
export const signatureWeaponIdForAvatar=(avatarId:string)=>
  SIGNATURE_WEAPON_BY_AVATAR[avatarId==='ego'?'xfactor-stock':avatarId]
  ??SIGNATURE_WEAPON_BY_AVATAR['xfactor-stock']!;
export const signatureWeaponForAvatar=(avatarId:string)=>
  weaponById(signatureWeaponIdForAvatar(avatarId));
export const isSignatureWeapon=(weaponId:string)=>
  WEAPONS.some(w=>w.id===weaponId&&!!w.signatureFor);

/** Character specs (Chris, Dec 21): center xFactor fully masked, NO
 *  goggles, slightly taller than adjacent humans (1.06x). Humans wear
 *  BLACK goggles with DIGITAL X lenses in their unique color.
 *  Everyone has melee [3]; sword/force-weapon characters swing
 *  faster + stronger. */
export const AVATAR_HEIGHT_SCALE:Record<string,number>={
  'xfactor-stock':1.06,'gremlin':0.82,'mila':0.68}; // 1.15m kid
export const avatarHeightScale=(id:string)=>AVATAR_HEIGHT_SCALE[id]??1;
export const GOGGLE_X_COLOR:Record<string,string>={
  gremlin:'#22d3ee',rookie:'#67e8f9',wanderer:'#f59e0b',host:'#ffc440',
  keytar:'#ff78dc',singer:'#ffd7ee',surfer:'#2dd4bf',burrow:'#78ffaa',
  chris:'#ff2d95'};
export const goggleXColor=(id:string)=>GOGGLE_X_COLOR[id]??'#ff2d95';
export interface MeleeProfile{dmgMul:number;rateMul:number;label:string;
  swordOrForce:boolean}
const FORCE_MELEE=new Set(['clock','royal','mono','nightmare','alice-b','void','wanderer']);
export const meleeProfileForAvatar=(id:string,
    skinId?:string|null):MeleeProfile=>{
  const base:MeleeProfile=FORCE_MELEE.has(id)
    ?{dmgMul:1.35,rateMul:0.72,label:'Sword/force melee — faster + stronger',swordOrForce:true}
    :{dmgMul:1,rateMul:1,label:'Standard melee',swordOrForce:false};
  const a=skinById(skinId??defaultSkinId(id))?.attack;
  if(!a)return base;
  return{...base,dmgMul:base.dmgMul*(a.meleeDmgMul??1),
    rateMul:base.rateMul*(a.meleeRateMul??1),
    label:a.label};
};

/** SIGNATURE WEAPON UPGRADES (0.16.2, Chris): simple, bounded, and
 *  personal — 3 tiers, pick 1 of 2 mods per tier, bought in order
 *  with in-game coins, switchable free once the tier is owned, so
 *  two players' same signature can play differently without either
 *  being strictly stronger. Caps: damage ≤ +16%, rate ≥ 0.87×,
 *  mag ≤ +38%. Applies ONLY to the avatar's signature weapon. */
export interface SignatureMod{id:string;name:string;desc:string;
  dmgMul?:number;rateMul?:number;magMul?:number;spreadMul?:number}
export interface SignatureTier{tier:number;costCoins:number;mods:[SignatureMod,SignatureMod]}
export const SIGNATURE_UPGRADE_TIERS:SignatureTier[]=[
  {tier:1,costCoins:400,mods:[
    {id:'sharpened',name:'Sharpened Dream',desc:'+8% signature damage',dmgMul:1.08},
    {id:'swift',name:'Swift Hands',desc:'7% faster signature fire rate',rateMul:0.93}]},
  {tier:2,costCoins:900,mods:[
    {id:'extended',name:'Extended Dreamcell',desc:'+25% signature magazine',magMul:1.25},
    {id:'steady',name:'Steady Hand',desc:'25% tighter signature spread',spreadMul:0.75}]},
  {tier:3,costCoins:1800,mods:[
    {id:'surge',name:'Signature Surge',desc:'+7% damage, brighter signature glow',dmgMul:1.07},
    {id:'rapid',name:'Rapid Dream',desc:'6% faster fire rate, +10% magazine',rateMul:0.94,magMul:1.10}]},
];
export const signatureModById=(id:string|null|undefined)=>
  SIGNATURE_UPGRADE_TIERS.flatMap(t=>t.mods).find(m=>m.id===id);
/** Validate saved choices: array of ≤3, entry i must be a mod of tier
 *  i+1, and tiers are sequential (no tier 2 without tier 1). */
export function normalizeSignatureChoices(raw:unknown):(string|null)[]{
  const out:(string|null)[]=[null,null,null];
  if(!Array.isArray(raw))return out;
  for(let i=0;i<3;i++){
    const id=raw[i];
    if(typeof id!=='string'||!SIGNATURE_UPGRADE_TIERS[i]!.mods
      .some(m=>m.id===id))break;
    out[i]=id;}
  return out;
}
export const signatureTierOwned=(choices:readonly (string|null)[])=>
  normalizeSignatureChoices(choices).filter(Boolean).length;
/** Effective signature stats with chosen mods. Non-signature weapons
 *  pass through unchanged; projectile splash scales with damage. */
export function applySignatureUpgrades(w:Weapon,
    choices:readonly (string|null)[]):Weapon{
  if(!w.signatureFor)return w;
  let dmgMul=1,rateMul=1,magMul=1,spreadMul=1;
  for(const id of normalizeSignatureChoices(choices)){
    const m=signatureModById(id);if(!m)continue;
    dmgMul*=m.dmgMul??1;rateMul*=m.rateMul??1;
    magMul*=m.magMul??1;spreadMul*=m.spreadMul??1;}
  dmgMul=Math.min(dmgMul,1.16);rateMul=Math.max(rateMul,0.87);
  magMul=Math.min(magMul,1.38);
  return{...w,dmg:Math.round(w.dmg*dmgMul*10)/10,
    rateMs:Math.round(w.rateMs*rateMul),
    mag:Math.max(w.mag,Math.round(w.mag*magMul)),
    spread:w.spread*spreadMul,
    ...(w.projectile?{projectile:{...w.projectile,
      splashDmg:Math.round(w.projectile.splashDmg*dmgMul*10)/10}}:{})};
}

/** SIGNATURE POWERS (0.19, Chris): power-ups rebuilt from scratch.
 *  The old generic 6 abilities are retired as an equip system.
 *  Every character owns ONE signature power [X]. Campaign always
 *  uses the equipped character's power. Battle Royale may choose
 *  any power belonging to a character the player owns/unlocked.
 *  kind reuses the proven Game effect families; numbers, names,
 *  cooldowns and fantasy are per-character. */
export type SignaturePowerKind='nova'|'heal'|'slow'|'decoy'|'matter'|'beat-blast';
export interface SignaturePower{id:string;avatarId:string;name:string;
  icon:string;accent:string;desc:string;cooldownMs:number;
  kind:SignaturePowerKind;amount:number;durationMs:number;
  shieldAmount?:number;radius?:number}
const PWR=(avatarId:string,name:string,icon:string,kind:SignaturePowerKind,
  amount:number,cooldownMs:number,desc:string,extra:Partial<SignaturePower>={}):
  SignaturePower=>({id:`power-${avatarId}`,avatarId,name,icon,kind,amount,
  cooldownMs,desc,durationMs:0,accent:avatarById(avatarId).accent,...extra});
export const SIGNATURE_POWERS:SignaturePower[]=[
  PWR('gremlin','Chaos Bloom','💥','nova',62,9000,'Mischief detonates: shockwave damage + knockback around her.',{radius:7.5}),
  PWR('rookie','Second Wind','🌱','heal',50,15000,'Rookie refuses to fall: restore health + shield.',{shieldAmount:25}),
  PWR('wanderer','Trail Snare','🪓','slow',0.5,16000,'Thrown-axe trail tangles the dream: enemies move/fire at 50% for 4s.',{durationMs:4000}),
  PWR('host','Channel Surf','📺','decoy',1,13000,'Host cuts to a decoy broadcast bots chase instead of you.',{durationMs:6000}),
  PWR('xfactor-stock','X Nova','✕','beat-blast',64,11000,'xFactor beat blast: pink X shockwave, resonance window widened.',{radius:8}),
  PWR('keytar','Encore Echo','🎹','decoy',1,12000,'NeonKeys encore clone performs; bots chase the encore.',{durationMs:6500}),
  PWR('singer','Starlight Aria','🎤','heal',42,14000,'Aria restores health + a bigger shield of starlight.',{shieldAmount:45}),
  PWR('surfer','Riptide','🌊','slow',0.45,17000,'Wake riptide drags enemies to 45% speed for 4.5s.',{durationMs:4500}),
  PWR('burrow','Spore Bloom','🍄','matter',100,11000,'Refill Dream Matter + restore shield.'),
  PWR('void','Void Mirage','🕳️','decoy',1,14000,'Hex leaves a mirage; enemies hunt the wrong assassin.',{durationMs:7000}),
  PWR('clock','Time Dilate','⏳','slow',0.4,18000,'Gearbound slows enemies to 40% for 4.5s. You do not slow.',{durationMs:4500}),
  PWR('mono','Rockfall Slam','🗿','nova',72,12000,'Rockfall shockwave: biggest radius, longest wind-up cooldown.',{radius:9}),
  PWR('nightmare','Dread Pulse','🌑','nova',58,10000,'Nightmare pulse of dread around the Husk.',{radius:7}),
  PWR('alice-b','Mirror Step Kit','🪞','decoy',1,9000,'Alice kit: Mirror Step blink + split-heart echo (legendary kit replaces generic [X]).',{durationMs:5000}),
  PWR('royal','Heart Nova','♥','nova',66,11000,'Card Knight — Crimson Heart shockwave (Shadow Spade suit: same nova, violet).',{radius:8}),
  PWR('chris','Mic Drop','🎙️','beat-blast',68,12000,'Chris drops the mic: sonic X blast + resonance amp.',{radius:8.5}),
  PWR('mila','Giggle Shockwave','💗','nova',100,7000,'Mila giggles: Heart-X shockwave + her 3 plushies come alive and hunt on their own.',{radius:9}),
];
export const signaturePowerForAvatar=(avatarId:string)=>
  SIGNATURE_POWERS.find(p=>p.avatarId===(avatarId==='ego'?'xfactor-stock':avatarId))
  ??SIGNATURE_POWERS.find(p=>p.avatarId==='xfactor-stock')!;
export const signaturePowerById=(id:string|undefined|null)=>
  SIGNATURE_POWERS.find(p=>p.id===id);
/** BR choices: powers of owned characters only (core/limited claimed
 *  count via owned list; equipped character always included). */
export const brPowerChoices=(owned:readonly string[],equippedAvatarId:string)=>
  SIGNATURE_POWERS.filter(p=>owned.includes(p.avatarId)||p.avatarId===equippedAvatarId);
/** Campaign = character power, no exceptions. BR/MP/practice =
 *  chosen power if it belongs to an owned character, else own. */
export function resolveSignaturePower(mode:string,avatarId:string,
    chosenPowerId:string|undefined|null,owned:readonly string[]=[]):SignaturePower{
  const own=signaturePowerForAvatar(avatarId);
  if(mode==='campaign')return own;
  const chosen=signaturePowerById(chosenPowerId);
  return chosen&&(owned.includes(chosen.avatarId)||chosen.avatarId===avatarId)
    ?chosen:own;
}
