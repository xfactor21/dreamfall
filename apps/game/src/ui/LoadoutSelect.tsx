import {WEAPONS,weaponById,weaponDamagePerTrigger,weaponTtkMs}
  from '@dreamfall/content';
import {SECONDARY_POOL,MELEE_ID,normalizeLoadout,
  type Loadout} from '../weapons/loadout';
import {avatarById,meleeProfileForAvatar,goggleXColor,isHumanAvatar} from '@dreamfall/content';

/** Pre-mission loadout select (0.15): pick ONE primary [1] + ONE
 *  secondary [2]; Nightmare Sword melee [3] is always carried. Stats
 *  shown are the real balance numbers (docs/WEAPONS-0.15.md): damage
 *  per trigger and ideal TTK vs a standard (130 HP) enemy, so the
 *  choice is informed, not vibes. A gun picked in one slot is disabled
 *  in the other — same gun twice is not a loadout. */
function WeaponRow({label,keyHint,pool,selected,disabledId,onPick}:{
  label:string;keyHint:string;pool:readonly string[];
  selected:string;disabledId:string;onPick:(id:string)=>void}){
  return(<div className="loadout-row">
    <div className="loadout-row-head"><b>{label}</b>
      <small>key {keyHint} in game</small></div>
    <div className="loadout-opts">{pool.map(id=>{
      const w=weaponById(id);
      const disabled=id===disabledId&&id!==selected;
      return(<button key={id} disabled={disabled}
        className={`loadout-opt${id===selected?' sel':''}`}
        style={{borderColor:w.design.glow}}
        aria-pressed={id===selected}
        onClick={()=>onPick(id)}>
        <b>{w.name}</b>
        <small>{w.rangeClass.toUpperCase()} · {weaponDamagePerTrigger(w)} dmg
          {' · '}{(weaponTtkMs(w,130)/1000).toFixed(2)}s vs standard
          {' · '}{w.effectiveRangeM}m</small>
        <small>{disabled?'already in other slot':w.role}</small>
      </button>)})}
    </div>
  </div>);
}

export function LoadoutSelect({loadout,onChange,avatarId='xfactor-stock'}:{
  loadout:Loadout;onChange:(l:Loadout)=>void;avatarId?:string}){
  const l=normalizeLoadout(loadout,avatarId);
  const melee=weaponById(MELEE_ID);
  const sig=weaponById(l.primaryId);
  const avatar=avatarById(avatarId);
  return(<section className="loadout-select" aria-label="Loadout select">
    <h3>LOADOUT — SIGNATURE + SECOND WEAPON + MELEE</h3>
    <p className="sub">Slot [1] is {avatar.name.split('—')[0]!.trim()}'s
      unique SIGNATURE weapon — it comes with the character. Pick your
      second weapon for [2]. Swap with 1 / 2 / 3, RB/View or touch WEAPON.
      {avatarId==='xfactor-stock'?' xFactor: fully masked, no goggles, slightly taller.'
        :isHumanAvatar(avatarId)?` Black goggles, digital ✕ lenses in ${goggleXColor(avatarId)} — pull down at match start.`:''}</p>
    <div className="loadout-row">
      <div className="loadout-row-head"><b>SIGNATURE [1] — LOCKED TO {avatar.name.split('—')[0]!.trim().toUpperCase()}</b>
        <small>key 1 in game</small></div>
      <div className="loadout-opts">
        <div className="loadout-opt sel melee"
          style={{borderColor:sig.design.glow}}>
          <b>✦ {sig.name}</b>
          <small>{sig.rangeClass.toUpperCase()} · {weaponDamagePerTrigger(sig)} dmg
            {' · '}{(weaponTtkMs(sig,130)/1000).toFixed(2)}s vs standard
            {' · '}{sig.effectiveRangeM}m</small>
          <small>{sig.role}</small>
        </div>
      </div>
    </div>
    <WeaponRow label="SECOND WEAPON" keyHint="2" pool={SECONDARY_POOL}
      selected={l.secondaryId} disabledId={l.primaryId}
      onPick={id=>onChange(normalizeLoadout({...l,secondaryId:id},avatarId))}/>
    <div className="loadout-row">
      <div className="loadout-row-head"><b>MELEE — ALWAYS CARRIED</b>
        <small>key 3 in game</small></div>
      <div className="loadout-opts">
        <div className="loadout-opt sel melee"
          style={{borderColor:melee.design.glow}}>
          <b>{melee.name}</b>
          <small>MELEE · {Math.round(melee.dmg*meleeProfileForAvatar(avatarId).dmgMul)} dmg
            {' · '}{(melee.rateMs*meleeProfileForAvatar(avatarId).rateMul/1000).toFixed(2)}s swing
            {' · '}{melee.melee?.rangeM}m · lifesteal + lunge</small>
          <small>{meleeProfileForAvatar(avatarId).label}. Everyone has melee [3].</small>
        </div>
      </div>
    </div>
    <p className="sub">Every avatar brings their own signature — switch
      avatar above and slot [1] changes with them.</p>
  </section>);
}
