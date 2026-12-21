import {WEAPONS,weaponIndexById} from '@dreamfall/content';

/** 0.15 loadout (Chris playtest 0.14.0): you no longer carry all 7-9
 *  guns. Before a mission you pick ONE primary + ONE secondary; the
 *  Nightmare Sword melee is always carried. In game only those three
 *  exist — keys 1/2/3 equip primary/secondary/melee, weapon-next/prev
 *  (RB/View, touch WEAPON) cycles the same three, and legacy direct
 *  slots 4-9 are ignored rather than equipping a gun you did not bring.
 *
 *  Pools: primaries are the mission-defining guns (mid/long/splash +
 *  scattergun as a primary shotgun); secondaries are the fast/light
 *  backups. Pulse/keytar/scatter sit in both pools (they work as either
 *  role) but the same gun can never fill both slots. Lance/burst/
 *  bazooka/beam are primary-only (heavy/specialist), SMG is
 *  secondary-only (it is a backup hose, not a mission gun). Every gun
 *  is reachable in at least one slot — no roster dead-ends. */
export interface Loadout{primaryId:string;secondaryId:string}
export const MELEE_ID='nightmare-sword';
export const PRIMARY_POOL:readonly string[]=[
  'pulse-rifle','scattergun','keytar-blaster','monolith-lance',
  'echo-burst-rifle','comet-bazooka','prism-beam'];
export const SECONDARY_POOL:readonly string[]=[
  'glitch-smg','scattergun','keytar-blaster','pulse-rifle'];
export const DEFAULT_LOADOUT:Loadout={
  primaryId:'pulse-rifle',secondaryId:'glitch-smg'};

const inPool=(pool:readonly string[],id:unknown):id is string=>
  typeof id==='string'&&pool.includes(id);

/** Defensive repair for saves / deep links / stale ids: each slot must
 *  be in its pool and the two slots must differ; anything else falls
 *  back per-slot (never throws, never returns an illegal loadout). */
export function normalizeLoadout(raw:unknown):Loadout{
  const r=(raw&&typeof raw==='object')?raw as Partial<Loadout>:{};
  const primaryId=inPool(PRIMARY_POOL,r.primaryId)
    ?r.primaryId:DEFAULT_LOADOUT.primaryId;
  let secondaryId=inPool(SECONDARY_POOL,r.secondaryId)
    ?r.secondaryId:DEFAULT_LOADOUT.secondaryId;
  if(secondaryId===primaryId)
    secondaryId=SECONDARY_POOL.find(id=>id!==primaryId)!;
  return{primaryId,secondaryId};
}
/** Slot order everywhere (HUD, keys 1-3, cycle): primary, secondary, melee. */
export const loadoutIds=(l:Loadout):[string,string,string]=>
  [l.primaryId,l.secondaryId,MELEE_ID];
export const loadoutIndices=(l:Loadout):[number,number,number]=>
  loadoutIds(l).map(weaponIndexById) as [number,number,number];
export const isInLoadout=(l:Loadout,weaponIndex:number)=>
  loadoutIndices(l).includes(weaponIndex);

/** Resolve an input weapon request to a roster index, or null = ignore.
 *  request: 0/1/2 = direct slot keys 1/2/3 (primary/secondary/melee);
 *  next/prev sentinels cycle within the loadout only; any other direct
 *  slot (legacy keys 4-9, out of range) is ignored — that gun is not
 *  carried this mission. Sentinels are passed in so this module stays
 *  free of input/ imports (InputManager owns WEAPON_NEXT/WEAPON_PREV). */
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
/** Sanity used by tests/docs: roster guns not reachable in any slot. */
export const unreachableGuns=()=>WEAPONS
  .filter(w=>w.kind!=='melee'
    &&!PRIMARY_POOL.includes(w.id)&&!SECONDARY_POOL.includes(w.id))
  .map(w=>w.id);
