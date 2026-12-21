import {WEAPONS,weaponById,weaponDamagePerTrigger,weaponTtkMs}
  from '@dreamfall/content';
import {PRIMARY_POOL,SECONDARY_POOL,MELEE_ID,normalizeLoadout,
  type Loadout} from '../weapons/loadout';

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

export function LoadoutSelect({loadout,onChange}:{
  loadout:Loadout;onChange:(l:Loadout)=>void}){
  const l=normalizeLoadout(loadout);
  const melee=weaponById(MELEE_ID);
  return(<section className="loadout-select" aria-label="Loadout select">
    <h3>LOADOUT — PICK 2 GUNS + MELEE</h3>
    <p className="sub">You carry only what you pick here. Swap with
      1 / 2 / 3, RB/View or touch WEAPON. Everything else stays home.</p>
    <WeaponRow label="PRIMARY" keyHint="1" pool={PRIMARY_POOL}
      selected={l.primaryId} disabledId={l.secondaryId}
      onPick={id=>onChange(normalizeLoadout({...l,primaryId:id}))}/>
    <WeaponRow label="SECONDARY" keyHint="2" pool={SECONDARY_POOL}
      selected={l.secondaryId} disabledId={l.primaryId}
      onPick={id=>onChange(normalizeLoadout({...l,secondaryId:id}))}/>
    <div className="loadout-row">
      <div className="loadout-row-head"><b>MELEE — ALWAYS CARRIED</b>
        <small>key 3 in game</small></div>
      <div className="loadout-opts">
        <div className="loadout-opt sel melee"
          style={{borderColor:melee.design.glow}}>
          <b>{melee.name}</b>
          <small>MELEE · {melee.dmg} dmg · {melee.melee?.rangeM}m
            {' · '}lifesteal swing + lunge</small>
          <small>{melee.role}</small>
        </div>
      </div>
    </div>
    <p className="sub">Carrying 3 of {WEAPONS.length} weapons this
      mission — pick for the range you expect to fight at.</p>
  </section>);
}
