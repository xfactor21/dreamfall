import {OPERATORS,AVATARS,AVATAR_SKINS,defaultSkinId,WORLDS,WEAPON_LOOKS,STORE,ABILITIES,CORE_FREE_AVATAR_IDS,normalizeSignatureChoices,signaturePowerById} from '@dreamfall/content';
import {normalizeLoadout,DEFAULT_LOADOUT,type Loadout}
  from '../weapons/loadout';
import {normalizeGrenadeSave,DEFAULT_GRENADE_SAVE,type GrenadeSave}
  from '../weapons/grenades';
import {DEFAULT_GRENADE_MOD} from './grenadeMods';
import {ownedRelics} from '../worlds/linear/schematic';

/** Player save (localStorage `dreamfall-demo-v2`, v5-compatible key).
 *  Arena unlocks are NOT stored separately: they derive from
 *  campaign.completed via content isArenaUnlocked() — progression design:
 *  clear Ch.1 Gearheart Run to unlock the Clock arena, Ch.2 → Void,
 *  Ch.3 → Burrow. While ALL_MAPS_UNLOCKED_FREE (0.14.0) gating is off and
 *  a fresh save can play everything; progress below still records normally
 *  so flipping the flag restores gating with saves intact. */
export interface Save{
  coins:number; shards:number; owned:string[];
  /** Equipped AVATAR id (legacy field name; avatars ≠ skins, 0.15.6). */
  equippedSkin:string; equippedAbility:string;
  /** 0.19 BR signature-power choice (power-<avatarId>); campaign ignores it. */
  brPowerId:string;
  /** Equipped skin id per avatar id. */
  equippedAvatarSkin:Record<string,string>;
  /** Store weapon look id (WEAPON_LOOKS) or null = stock finish. */
  equippedWeaponLook:string|null;
  /** 0.15 loadout: 1 primary + 1 secondary (+ melee always carried). */
  loadout:Loadout;
  /** 0.16.2 signature upgrade choices per avatar: [tier1,tier2,tier3]
   *  mod ids or null. Owned tier = count of non-null (sequential). */
  signatureUpgrades:Record<string,(string|null)[]>;
  /** 0.17 grenades: owned/equipped type + mod (weapons/grenades.ts).
   *  loadout.grenadeId mirrors grenades.equipped after merge. */
  grenades:GrenadeSave;
  /** Equipped grenade mod id (ui/grenadeMods catalogue). */
  grenadeMod:string;
  /** Tutorial prompt ids already seen — each shows once ever. */
  seenPrompts:string[];
  arena:string; pass:boolean; totalKills:number; bestWave:number;
  equippedBanner:string; passTiersClaimed:number[];
  difficulty:'rookie'|'standard'|'nightmare';
  audioVolume:number; muted:boolean; reducedFlash:boolean; reducedMotion:boolean;
  campaign:{unlocked:number;completed:number[];stars:Record<string,number>};
  /** 0.24.14 schematic unlockable relics (one per chapter). Derived
   *  from campaign.completed on merge, so old saves migrate. */
  relics:string[];
}
export const SAVE_KEY='dreamfall-demo-v2';
export const DEFAULT_SAVE:Save={
  coins:1500,shards:300,owned:[...CORE_FREE_AVATAR_IDS],
  equippedSkin:'xfactor-stock', // xFactor = default avatar
  equippedAvatarSkin:{},
  equippedAbility:'ab-nova',brPowerId:'power-xfactor-stock',equippedWeaponLook:null,
  loadout:{...DEFAULT_LOADOUT},signatureUpgrades:{},grenadeMod:DEFAULT_GRENADE_MOD,grenades:structuredClone(DEFAULT_GRENADE_SAVE),seenPrompts:[],
  arena:'clock',pass:false,totalKills:0,bestWave:0,
  equippedBanner:'bn-x',passTiersClaimed:[],difficulty:'standard',
  audioVolume:0.8,muted:false,reducedFlash:false,reducedMotion:false,
  campaign:{unlocked:1,completed:[],stars:{}},relics:[],
};
/** Defensive merge: unknown/corrupt fields fall back, nested campaign is
 *  merged (not replaced), ids are validated against content so a stale save
 *  can never equip a skin/look/arena that no longer exists. */
export function mergeSave(raw:unknown):Save{
  const s=structuredClone(DEFAULT_SAVE);
  if(!raw||typeof raw!=='object')return s;
  const r=raw as Partial<Save>;
  if(typeof r.coins==='number'&&Number.isFinite(r.coins))s.coins=Math.max(0,Math.floor(r.coins));
  if(typeof r.shards==='number'&&Number.isFinite(r.shards))s.shards=Math.max(0,Math.floor(r.shards));
  if(Array.isArray(r.owned))s.owned=[...new Set(r.owned.filter(x=>typeof x==='string'))];
  // 0.19 roster migration (Chris Xed Card Knight Heart/Gilded/EGO):
  // removed skin ids land on their avatar's default look — the EGO
  // skin becomes plain xFactor, and both old Card Knight skins
  // (spades separate skin + Gilded) become the Shadow Spade base
  // knight ('royal-default'). Removed ids never stay in `owned`.
  const REMOVED_SKINS:Record<string,string>={'ego-original':defaultSkinId('xfactor-stock'),
    'card-knight-spades':defaultSkinId('royal'),
    'card-knight-gilded':defaultSkinId('royal')};
  s.owned=s.owned.filter(id=>id!=='ego'&&!(id in REMOVED_SKINS));
  if(r.equippedSkin==='ego'){s.equippedSkin='xfactor-stock';
    s.equippedAvatarSkin['xfactor-stock']='xfactor-stock-default';}
  else if(r.equippedSkin&&AVATARS.some(o=>o.id===r.equippedSkin))
    s.equippedSkin=r.equippedSkin;
  if(r.equippedAvatarSkin&&typeof r.equippedAvatarSkin==='object')
    for(const [av,rawSk] of Object.entries(r.equippedAvatarSkin)){
      const sk=REMOVED_SKINS[rawSk]??rawSk;
      const def=AVATAR_SKINS.find(x=>x.id===sk&&x.avatarId===av);
      // Priced skins stay equipped only when owned (0.18 gating).
      if(def&&(def.coins===0||s.owned.includes(sk)))
        s.equippedAvatarSkin[av]=sk;}
  if(typeof r.equippedAbility==='string')s.equippedAbility=r.equippedAbility;
  if(typeof r.brPowerId==='string'&&signaturePowerById(r.brPowerId))s.brPowerId=r.brPowerId;
  if(r.equippedWeaponLook===null)s.equippedWeaponLook=null;
  else if(r.equippedWeaponLook&&WEAPON_LOOKS.some(l=>l.id===r.equippedWeaponLook))
    s.equippedWeaponLook=r.equippedWeaponLook;
  // Grenades: canonical save.grenades wins; a legacy grenadeMod-only
  // save seeds ownership with that type so nobody loses their pick.
  s.grenades=normalizeGrenadeSave(r.grenades??(r.grenadeMod
    ?{owned:[r.grenadeMod],equipped:r.grenadeMod,found:[]}:undefined));
  // Equipped grenade lives in three mirrors (grenades.equipped,
  // loadout.grenadeId, grenadeMod): an explicit loadout pick wins,
  // else the store-equipped type; merge keeps all three in sync.
  const rawLoadout=(r.loadout&&typeof r.loadout==='object')
    ?r.loadout as Partial<Loadout>:{};
  s.loadout=normalizeLoadout(
    {...rawLoadout,grenadeId:rawLoadout.grenadeId??s.grenades.equipped},
    s.equippedSkin,s.grenades.owned,s.owned);
  s.grenades.equipped=s.loadout.grenadeId!;
  s.grenadeMod=s.grenades.equipped;
  if(r.signatureUpgrades&&typeof r.signatureUpgrades==='object')
    for(const [av,ch] of Object.entries(r.signatureUpgrades))
      if(AVATARS.some(a=>a.id===av)){
        const norm=normalizeSignatureChoices(ch);
        if(norm.some(Boolean))s.signatureUpgrades[av]=norm;}
  // Base Free promo top 7 are owned from the start, every save.
  // (Previously-owned now-unlockable avatars stay owned — migration
  // never takes a character away; fresh saves start with only the 7.)
  for(const id of CORE_FREE_AVATAR_IDS)
    if(!s.owned.includes(id))s.owned.push(id);
  if(Array.isArray(r.seenPrompts))
    s.seenPrompts=[...new Set(r.seenPrompts.filter(
      (x):x is string=>typeof x==='string'))];
  if(r.arena&&WORLDS.some(w=>w.id===r.arena))s.arena=r.arena;
  if(typeof r.pass==='boolean')s.pass=r.pass;
  if(typeof r.totalKills==='number'&&Number.isFinite(r.totalKills))s.totalKills=Math.max(0,Math.floor(r.totalKills));
  if(typeof r.bestWave==='number'&&Number.isFinite(r.bestWave))s.bestWave=Math.max(0,Math.floor(r.bestWave));
  const c=r.campaign;
  if(c&&typeof c==='object'){
    if(typeof c.unlocked==='number')s.campaign.unlocked=Math.max(1,Math.min(6,c.unlocked));
    if(Array.isArray(c.completed))
      s.campaign.completed=[...new Set(c.completed.filter(
        (x):x is number=>typeof x==='number'&&x>=1&&x<=6))].sort((a,b)=>a-b);
    if(c.stars&&typeof c.stars==='object')for(const [k,v] of Object.entries(c.stars))if(typeof v==='number'&&Number.isFinite(v))s.campaign.stars[k]=Math.max(0,Math.min(3,Math.floor(v)));
    // Completing a chapter always implies the next is unlocked, even if an
    // old save recorded completion without the unlock bump.
    for(const done of s.campaign.completed)
      s.campaign.unlocked=Math.max(s.campaign.unlocked,Math.min(6,done+1));
  }
  s.relics=ownedRelics(Array.isArray(r.relics)?r.relics.filter(
    (x):x is string=>typeof x==='string'):undefined,s.campaign.completed);
  if(typeof r.equippedBanner==='string'&&STORE.banners.some(b=>b.id===r.equippedBanner))s.equippedBanner=r.equippedBanner;
  if(Array.isArray(r.passTiersClaimed))s.passTiersClaimed=[...new Set(r.passTiersClaimed.filter((x):x is number=>typeof x==='number'&&x>=1&&x<=20))];
  if(r.difficulty==='rookie'||r.difficulty==='standard'||r.difficulty==='nightmare')s.difficulty=r.difficulty;
  if(typeof r.audioVolume==='number'&&Number.isFinite(r.audioVolume))s.audioVolume=Math.max(0,Math.min(1,r.audioVolume));
  if(typeof r.muted==='boolean')s.muted=r.muted;
  if(typeof r.reducedFlash==='boolean')s.reducedFlash=r.reducedFlash;
  if(typeof r.reducedMotion==='boolean')s.reducedMotion=r.reducedMotion;
  if(!ABILITIES.some(a=>a.id===s.equippedAbility))s.equippedAbility='ab-nova';
  if(!s.owned.includes(s.equippedSkin))s.owned.push(s.equippedSkin);
  if(s.equippedWeaponLook&&!s.owned.includes(s.equippedWeaponLook))
    s.owned.push(s.equippedWeaponLook);
  return s;
}
export function loadSave():Save{
  try{
    const raw=localStorage.getItem(SAVE_KEY);
    if(raw)return mergeSave(JSON.parse(raw));
  }catch{/* fresh save */}
  return structuredClone(DEFAULT_SAVE);
}
export function persistSave(s:Save){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify(s))}catch{/* private mode */}
}
export const playerLevel=(s:Save)=>
  1+Math.floor((s.totalKills*10+s.bestWave*50+s.campaign.completed.length*200)/500);

/** C5: save export/import + corruption fallback (mergeSave validates). */
export const exportSave=(s:Save)=>JSON.stringify({game:'DREAMFALL',version:2,exportedAt:new Date().toISOString(),save:s},null,2);
export function importSave(text:string):Save|null{
  try{const raw=JSON.parse(text);if(raw?.game&&raw.game!=='DREAMFALL')return null;const inner=raw?.save??raw;if(!inner||typeof inner!=='object'||!('coins' in inner||'campaign' in inner||'owned' in inner))return null;return mergeSave(inner)}catch{return null}
}
export function bugReport(s:Save,ctx:{world:string;chapter?:number;build:string}){
  return JSON.stringify({game:'DREAMFALL',build:ctx.build,at:new Date().toISOString(),
    device:navigator.userAgent,world:ctx.world,chapter:ctx.chapter??null,
    campaign:s.campaign,bestWave:s.bestWave,totalKills:s.totalKills,
    difficulty:s.difficulty},null,2);
}
