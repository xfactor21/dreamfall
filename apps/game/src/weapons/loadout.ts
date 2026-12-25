import {WEAPONS,weaponIndexById,signatureWeaponIdForAvatar,
  isSignatureWeapon,limitedWeaponUnlocked} from '@dreamfall/content';
import {DEFAULT_GRENADE_ID,resolveGrenadeId} from './grenades';

/** 0.16 signature loadout (Chris): slot [1] is your AVATAR's unique
 *  SIGNATURE weapon — locked, it comes with the character (xFactor
 *  shoots glowing pink X shurikens, Alice fans mirror shards, Card
 *  Knight throws heart lances...). Slot [2] is a second weapon you
 *  equip freely from the shared pool. Nightmare Sword melee [3] is
 *  always carried. Keys 1/2/3, weapon-next/prev cycles the three,
 *  legacy direct slots 4-9 are ignored.
 *
 *  Secondary pool = every shared (non-signature, non-melee) gun, so
 *  any owned second weapon works; another avatar's signature can
 *  never be equipped as a secondary — signatures stay unique. */
/** grenadeId: equipped grenade type (0.17, weapons/grenades.ts) —
 *  thrown with [G], carry max 2. Optional for legacy saves/callers;
 *  normalizeLoadout always fills it. */
export interface Loadout{primaryId:string;secondaryId:string;
  grenadeId?:string}
export const MELEE_ID='nightmare-sword';
export const SECONDARY_POOL:readonly string[]=WEAPONS
  .filter(w=>(w.kind!=='melee'||w.limited)&&!w.signatureFor)
  .map(w=>w.id);
/** Legacy export: primaries are no longer a pickable pool. */
export const PRIMARY_POOL:readonly string[]=[];
export const DEFAULT_AVATAR_ID='xfactor-stock';
export const DEFAULT_LOADOUT:Loadout={
  primaryId:signatureWeaponIdForAvatar(DEFAULT_AVATAR_ID),
  secondaryId:'glitch-smg',grenadeId:DEFAULT_GRENADE_ID};

const inPool=(pool:readonly string[],id:unknown):id is string=>
  typeof id==='string'&&pool.includes(id);

/** Defensive repair: primary is FORCED to the avatar's signature
 *  (stale saves with a picked primary migrate automatically);
 *  secondary must be a shared-pool gun different from the signature. */
export function normalizeLoadout(raw:unknown,
    avatarId:string=DEFAULT_AVATAR_ID,
    ownedGrenadeIds?:readonly string[],
    ownedIds?:readonly string[]):Loadout{
  const primaryId=signatureWeaponIdForAvatar(avatarId);
  const r=(raw&&typeof raw==='object')?raw as Partial<Loadout>:{};
  let secondaryId=inPool(SECONDARY_POOL,r.secondaryId)
    ?r.secondaryId:DEFAULT_LOADOUT.secondaryId;
  if(secondaryId===primaryId||isSignatureWeapon(secondaryId))
    secondaryId=SECONDARY_POOL.find(id=>id!==primaryId)!;
  // Limited weapons stay locked until unlocked (STORE -> LIMITED);
  // a locked pick (stale save / unowned) falls back to the default.
  if(ownedIds&&!limitedWeaponUnlocked(secondaryId,ownedIds))
    secondaryId=DEFAULT_LOADOUT.secondaryId;
  // Grenade: valid type, and owned when the caller knows ownership
  // (save merge passes save.grenades.owned; in-game equip is trusted).
  const picked=resolveGrenadeId(r.grenadeId);
  const grenadeId=picked
    &&(!ownedGrenadeIds||ownedGrenadeIds.includes(picked))
    ?picked:DEFAULT_GRENADE_ID;
  return{primaryId,secondaryId,grenadeId};
}
/** Slot order everywhere (HUD, keys 1-3, cycle): signature, secondary, melee. */
export const loadoutIds=(l:Loadout):[string,string,string]=>
  [l.primaryId,l.secondaryId,MELEE_ID];
export const loadoutIndices=(l:Loadout):[number,number,number]=>
  loadoutIds(l).map(weaponIndexById) as [number,number,number];
export const isInLoadout=(l:Loadout,weaponIndex:number)=>
  loadoutIndices(l).includes(weaponIndex);

export function resolveWeaponRequest(l:Loadout,currentIndex:number,
    request:number,nextSentinel:number,prevSentinel:number):number|null{
  const slots=loadoutIndices(l);
  if(request===nextSentinel||request===prevSentinel){
    const at=slots.indexOf(currentIndex);
    const from=at>=0?at:0;
    const step=request===nextSentinel?1:slots.length-1;
    return slots[(from+step)%slots.length]!;
  }
  if(request>=0&&request<slots.length)return slots[request]!;
  return null;
}
/** Shared guns not reachable as a secondary (should be none).
 *  Limited melee (Crown of Teeth) rides slot [2]; the always-carried
 *  Nightmare Sword stays slot [3]. */
export const unreachableGuns=()=>WEAPONS
  .filter(w=>(w.kind!=='melee'||w.limited)&&!w.signatureFor
    &&!SECONDARY_POOL.includes(w.id))
  .map(w=>w.id);
