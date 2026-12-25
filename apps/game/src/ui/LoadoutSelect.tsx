import {weaponById,weaponDamagePerTrigger,weaponTtkMs,
  limitedWeaponUnlocked,TESTING_ALL_FREE_UNLOCK,
  SIGNATURE_UPGRADE_TIERS,applySignatureUpgrades,signatureTierOwned,
  applySkinAttackModifier,
  type Weapon}
  from '@dreamfall/content';
import {SECONDARY_POOL,MELEE_ID,normalizeLoadout,
  type Loadout} from '../weapons/loadout';
import {avatarById,meleeProfileForAvatar,goggleXColor,isHumanAvatar} from '@dreamfall/content';
import {GrenadeModPicker} from './GrenadeModPicker';
import {CardThumb} from './CardThumb';
import {DEFAULT_GRENADE_MOD,grenadeModById} from './grenadeMods';

/** Pre-mission loadout select: signature [1] + second weapon [2] +
 *  melee [3] + grenade mod [G]. Stats shown are the real balance
 *  numbers: damage per trigger and ideal TTK vs a standard (130 HP)
 *  enemy, so the choice is informed, not vibes. Enhancements are
 *  spelled out where you pick them: signature upgrade tiers show
 *  owned → next → locked with the exact stat change, and the grenade
 *  slot shows what each mod does before you commit to it. */
function StatBars({w}:{w:Weapon}){
  const rows:[string,number,string][]=[
    ['Damage',Math.min(100,weaponDamagePerTrigger(w)*1.1),
      `${weaponDamagePerTrigger(w)} / trigger`],
    ['Speed',Math.min(100,9000/w.rateMs),`${(1000/w.rateMs).toFixed(1)} /s`],
    ['Range',Math.min(100,w.effectiveRangeM*2.4),`${w.effectiveRangeM}m`],
    ['Magazine',Math.min(100,w.mag*2.6),`${w.mag}`],
  ];
  return(<span className="weapon-stats">{rows.map(([k,v,label])=>(
    <span key={k} className="stat-row"><span>{k}</span>
      <i><b style={{width:`${v}%`,background:w.design.glow}}/></i>
      <em>{label}</em></span>))}</span>);
}
function WeaponFacts({w}:{w:Weapon}){
  return(<>
    <small>{w.rangeClass.toUpperCase()} · {weaponDamagePerTrigger(w)} dmg
      {' · '}{(weaponTtkMs(w,130)/1000).toFixed(2)}s vs standard
      {' · '}{w.effectiveRangeM}m · {w.auto?'AUTO':'SEMI'}
      {w.pellets>1?` · ${w.pellets} pellets`:''}
      {w.burst?` · burst ×${w.burst.count}`:''}
      {w.reloadMs?` · ${(w.reloadMs/1000).toFixed(1)}s reload`:''}</small>
    <small>{w.role}</small>
    {w.weakness&&<small className="weapon-weak">Tradeoff: {w.weakness}</small>}
  </>);
}
function WeaponRow({label,keyHint,pool,selected,disabledId,onPick,
  lockedIds=[],onUnlockLocked}:{label:string;keyHint:string;pool:readonly string[];
  selected:string;disabledId:string;onPick:(id:string)=>void;
  lockedIds?:readonly string[];
  /** Testing-free: clicking a locked card unlocks it free + equips. */
  onUnlockLocked?:(id:string)=>void}){
  return(<div className="loadout-row">
    <div className="loadout-row-head"><b>{label}</b>
      <small>key {keyHint} in game · tap a card to equip it in this slot</small></div>
    <div className="loadout-opts">{pool.map(id=>{
      const w=weaponById(id);
      const locked=lockedIds.includes(id);
      const clickUnlock=locked&&TESTING_ALL_FREE_UNLOCK&&!!onUnlockLocked;
      const disabled=(locked&&!clickUnlock)||(id===disabledId&&id!==selected);
      return(<button key={id} disabled={disabled}
        className={`loadout-opt${id===selected?' sel':''}`}
        style={{borderColor:w.design.glow}}
        aria-pressed={id===selected}
        onClick={()=>clickUnlock?onUnlockLocked!(id):onPick(id)}>
        <CardThumb category="weapon" id={w.id} accent={w.design.glow} label={w.name}/>
        <b>{locked?'🔒 ':''}{w.name}{id===selected?' ✓':''}</b>
        {locked&&<span className="card-badge">{clickUnlock
          ?'🔓 UNLOCK FREE + EQUIP [2] — testing'
          :'🔒 LOCKED — unlock in STORE → ⏳ LIMITED'}</span>}
        {id===selected&&<span className="card-badge">EQUIPPED · [{keyHint}]</span>}
        <WeaponFacts w={w}/>
        <StatBars w={w}/>
        {disabled&&<small>already in other slot</small>}
      </button>)})}
    </div>
  </div>);
}

export function LoadoutSelect({loadout,onChange,avatarId='xfactor-stock',
  skinId,coins=0,signatureChoices=[null,null,null],onSignatureMod,
  grenadeMod=DEFAULT_GRENADE_MOD,onGrenadeMod,grenadeOwned,grenadeFound=[],
  grenadePicker=true,panel='all',ownedIds=[],onUnlockLimited}:{
  loadout:Loadout;onChange:(l:Loadout)=>void;avatarId?:string;
  /** Equipped skin (0.18 attack variant shows real stats). */
  skinId?:string;
  coins?:number;signatureChoices?:readonly (string|null)[];
  onSignatureMod?:(tier:number,modId:string)=>void;
  grenadeMod?:string;onGrenadeMod?:(id:string)=>void;
  grenadeOwned?:readonly string[];grenadeFound?:readonly string[];
  /** Play tab passes false: summary line only, full picker in Loadout. */
  grenadePicker?:boolean;panel?:'all'|'weapons'|'grenades';
  /** save.owned — gates limited weapons (locked until unlocked). */
  ownedIds?:readonly string[];
  /** Unlock a limited weapon (free while testing) + equip [2]. */
  onUnlockLimited?:(id:string)=>void}){
  const l=normalizeLoadout(loadout,avatarId,undefined,ownedIds);
  const melee=weaponById(MELEE_ID);
  const sigBase=weaponById(l.primaryId);
  const sig=applySkinAttackModifier(
    applySignatureUpgrades(sigBase,signatureChoices),skinId);
  const ownedTier=signatureTierOwned(signatureChoices);
  const avatar=avatarById(avatarId);
  const grenade=grenadeModById(grenadeMod);
  const upgraded=ownedTier>0;
  return(<section className="loadout-select" aria-label="Loadout select">
    <h3>LOADOUT — SIGNATURE + SECOND WEAPON + MELEE + GRENADE</h3>
    <p className="sub">Slot [1] is {avatar.name.split('—')[0]!.trim()}'s
      unique SIGNATURE weapon — it comes with the character. Pick your
      second weapon for [2] and a grenade mod for [G]. Swap weapons
      with 1 / 2 / 3, RB/View or touch WEAPON.
      {avatarId==='xfactor-stock'?' xFactor: fully masked, no goggles, slightly taller.'
        :isHumanAvatar(avatarId)?` Black goggles, digital ✕ lenses in ${goggleXColor(avatarId)} — pull down at match start.`:''}</p>
    <div className="loadout-summary" aria-label="Equipped loadout summary">
      <span><small>[1] SIGNATURE</small><b>{sig.name}</b></span>
      <span><small>[2] SECOND</small><b>{weaponById(l.secondaryId).name}</b></span>
      <span><small>[3] MELEE</small><b>{melee.name}</b></span>
      <span><small>[G] GRENADE</small><b>{grenade.icon} {grenade.name}</b></span>
    </div>
    <div className="loadout-row">
      <div className="loadout-row-head"><b>SIGNATURE [1] — LOCKED TO {avatar.name.split('—')[0]!.trim().toUpperCase()}</b>
        <small>key 1 in game</small></div>
      <div className="loadout-opts">
        <div className="loadout-opt sel melee"
          style={{borderColor:sig.design.glow}}>
          <CardThumb category="weapon" id={sig.id} accent={sig.design.glow} label={sig.name}/>
          <b>✦ {sig.name}</b>
          <span className="card-badge">EQUIPPED · [1]</span>
          <WeaponFacts w={sig}/>
          <StatBars w={sig}/>
          {upgraded&&<small className="upgrade-delta">
            Enhancements applied: dmg {weaponDamagePerTrigger(sigBase)} → {weaponDamagePerTrigger(sig)}
            {' · '}mag {sigBase.mag} → {sig.mag}
            {' · '}fire {(1000/sigBase.rateMs).toFixed(1)}/s → {(1000/sig.rateMs).toFixed(1)}/s
          </small>}
        </div>
      </div>
    </div>
    <div className="loadout-row">
      <div className="loadout-row-head"><b>SIGNATURE ENHANCEMENTS — MAKE IT YOURS</b>
        <small>{TESTING_ALL_FREE_UNLOCK
          ?'Testing: every tier unlocks free — click in order · switch owned mods free'
          :`● ${coins.toLocaleString()} coins · tiers unlock in order · switch owned mods free`}</small></div>
      <div className="tier-track" aria-label={`Enhancement progress: tier ${ownedTier} of 3 owned`}>
        {SIGNATURE_UPGRADE_TIERS.map((t,i)=>(
          <span key={t.tier} className={i<ownedTier?'done':i===ownedTier?'next':'locked'}>
            {i<ownedTier?'✓':i===ownedTier?'▶':'🔒'} TIER {t.tier}
            <small>{i<ownedTier?'owned':i===ownedTier
              ?(TESTING_ALL_FREE_UNLOCK?'FREE':`● ${t.costCoins}`):'locked'}</small>
          </span>))}
      </div>
      {SIGNATURE_UPGRADE_TIERS.map((t,i)=>{
        const owned=i<ownedTier, next=i===ownedTier;
        return(<div key={t.tier} className="loadout-opts" aria-label={`Upgrade tier ${t.tier}`}>
          {t.mods.map(m=>{
            const sel=signatureChoices[i]===m.id;
            const afford=TESTING_ALL_FREE_UNLOCK||coins>=t.costCoins;
            return(<button key={m.id} disabled={!owned&&(!next||!afford)}
              className={`loadout-opt${sel?' sel':''}`}
              style={{borderColor:sig.design.glow}} aria-pressed={sel}
              onClick={()=>onSignatureMod?.(t.tier,m.id)}>
              <b>T{t.tier} · {m.name}{sel?' ✓':''}</b>
              {sel&&<span className="card-badge">EQUIPPED</span>}
              <small>{m.desc}</small>
              <small>{owned?(sel?'equipped on your signature':'owned — tap to switch free')
                :next?(TESTING_ALL_FREE_UNLOCK?`▶ unlock tier ${t.tier} FREE`
                  :afford?`▶ buy tier ${t.tier} — ● ${t.costCoins}`:`need ● ${t.costCoins} (you have ● ${coins.toLocaleString()})`)
                :`🔒 unlock tier ${t.tier-1} first`}</small>
            </button>)})}
        </div>)})}
      <p className="sub">Bounded by design: max +16% damage or faster
        handling — your build, not a bigger gun than everyone else's.
        Enhancements belong to this avatar's signature and stay equipped
        between matches.</p>
    </div>
    <WeaponRow label="SECOND WEAPON" keyHint="2"
      pool={SECONDARY_POOL.filter(id=>!weaponById(id).limited)}
      selected={l.secondaryId} disabledId={l.primaryId}
      onPick={id=>onChange(normalizeLoadout({...l,secondaryId:id},
        avatarId,undefined,ownedIds))}/>
    <WeaponRow label="⏳ LIMITED WEAPONS — LIMITED TIME" keyHint="2"
      pool={SECONDARY_POOL.filter(id=>weaponById(id).limited)}
      selected={l.secondaryId} disabledId={l.primaryId}
      lockedIds={SECONDARY_POOL.filter(id=>weaponById(id).limited
        &&!limitedWeaponUnlocked(id,ownedIds))}
      onUnlockLocked={onUnlockLimited}
      onPick={id=>onChange(normalizeLoadout({...l,secondaryId:id},
        avatarId,undefined,ownedIds))}/>
    <div className="loadout-row">
      <div className="loadout-row-head"><b>MELEE — ALWAYS CARRIED</b>
        <small>key 3 in game</small></div>
      <div className="loadout-opts">
        <div className="loadout-opt sel melee"
          style={{borderColor:melee.design.glow}}>
          <CardThumb category="weapon" id={melee.id} accent={melee.design.glow} label={melee.name}/>
          <b>{melee.name}</b>
          <span className="card-badge">EQUIPPED · [3]</span>
          <small>MELEE · {Math.round(melee.dmg*meleeProfileForAvatar(avatarId,skinId).dmgMul)} dmg
            {' · '}{(melee.rateMs*meleeProfileForAvatar(avatarId,skinId).rateMul/1000).toFixed(2)}s swing
            {' · '}{melee.melee?.rangeM}m · lifesteal + lunge</small>
          <small>{meleeProfileForAvatar(avatarId,skinId).label}. Everyone has melee [3].</small>
        </div>
      </div>
    </div>
    {panel!=='weapons'&&<div className="loadout-row">
      <div className="loadout-row-head"><b>GRENADE MOD [G] — PICK YOUR BOOM</b>
        <small>throw: G · D-pad ▼ · touch GRENADE · carry max 2</small></div>
      <p className="sub">One type equipped at a time. It changes what your
        grenade <i>does</i> — split, bounce, pull, freeze — not just how
        hard it hits. Tap an owned card to equip it, or {TESTING_ALL_FREE_UNLOCK
          ?'click any new type to unlock it free'
          :'buy/find a new type'}; the detail strip explains exactly
        what you are bringing.</p>
      {grenadePicker?<GrenadeModPicker selectedId={grenade.id}
        onSelect={id=>onGrenadeMod?.(id)} ownedIds={grenadeOwned}
        foundIds={grenadeFound} coins={coins}/>
        :<p className="sub">Equipped: <b>{grenade.icon} {grenade.name}</b> — {grenade.tagline}
          {' '}Change it in the LOADOUT tab ({TESTING_ALL_FREE_UNLOCK
            ?'unlock new types free there':'buy/find new types there'} or in STORE → GRENADES).</p>}
    </div>}
    <p className="sub">Every avatar brings their own signature — switch
      avatar above and slot [1] changes with them. Your second weapon,
      grenade mod and enhancements carry over.</p>
  </section>);
}
