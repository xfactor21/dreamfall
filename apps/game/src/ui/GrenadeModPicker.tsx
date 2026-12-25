import {GRENADE_MODS,grenadeModById,type GrenadeMod} from './grenadeMods';
import {TESTING_ALL_FREE_UNLOCK} from '@dreamfall/content';

/** Grenade mod slot UI, shared by Loadout (equip) and Store (browse +
 *  equip). Every card answers three questions at a glance: what does it
 *  do (icon + tagline), what are the numbers (param chips), and when do
 *  I want it (best-for line in the detail strip under the grid). */
export function GrenadeArt({mod,size=74}:{mod:GrenadeMod;size?:number}){
  const a=mod.accent;
  return(<svg className="grenade-art" width={size} height={size} viewBox="0 0 100 100"
    aria-hidden="true" focusable="false">
    <defs><radialGradient id={`gr-${mod.id}`} cx="38%" cy="32%" r="75%">
      <stop offset="0%" stopColor="#fff" stopOpacity="0.85"/>
      <stop offset="35%" stopColor={a}/>
      <stop offset="100%" stopColor="#120826"/>
    </radialGradient></defs>
    {mod.id==='event-horizon'&&<g fill="none" stroke={a}>
      <ellipse cx="50" cy="52" rx="44" ry="15" strokeWidth="3" transform="rotate(-18 50 52)"/>
      <ellipse cx="50" cy="52" rx="36" ry="11" strokeWidth="2" opacity="0.6" transform="rotate(24 50 52)"/></g>}
    {mod.id==='ricochet-rave'&&<g fill={a}>
      <circle cx="14" cy="78" r="4"/><circle cx="30" cy="58" r="4" opacity="0.75"/>
      <circle cx="48" cy="74" r="4" opacity="0.5"/><circle cx="66" cy="54" r="4" opacity="0.3"/></g>}
    {mod.id==='encore-triple'&&<g>
      <circle cx="26" cy="70" r="15" fill={`url(#gr-${mod.id})`}/>
      <circle cx="74" cy="70" r="15" fill={`url(#gr-${mod.id})`}/></g>}
    <circle cx="50" cy="54" r="27" fill={`url(#gr-${mod.id})`} stroke={a} strokeWidth="2.5"/>
    <path d="M28 44 Q50 58 72 44 M28 66 Q50 52 72 66" fill="none"
      stroke="#0a0214" strokeWidth="3" opacity="0.55"/>
    <rect x="43" y="18" width="14" height="12" rx="3" fill="#2a1650" stroke={a} strokeWidth="2"/>
    <circle cx="63" cy="20" r="6" fill="none" stroke={a} strokeWidth="3"/>
    <text x="50" y="63" textAnchor="middle" fontSize={mod.icon.length>2?15:22}
      fontWeight="900" fill="#fff">{mod.icon}</text>
    {mod.id==='brainfreeze'&&<g stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round">
      {[0,60,120].map(d=>(<line key={d}
        x1={50-40*Math.cos(d*Math.PI/180)} y1={52-40*Math.sin(d*Math.PI/180)}
        x2={50+40*Math.cos(d*Math.PI/180)} y2={52+40*Math.sin(d*Math.PI/180)} opacity="0.75"/>))}</g>}
    {mod.id==='ember-bloom'&&<path d="M50 96 Q34 82 42 68 Q46 80 52 72 Q60 84 66 74 Q70 88 50 96Z"
      fill="#ff6b35" opacity="0.9"/>}
  </svg>);
}
export function GrenadeModPicker({selectedId,onSelect,compact=false,
  ownedIds,foundIds=[],coins=0}:{
  selectedId:string;onSelect:(id:string)=>void;compact?:boolean;
  /** Owned type ids; omit = everything owned (preview contexts). */
  ownedIds?:readonly string[];foundIds?:readonly string[];coins?:number;
}){
  const sel=grenadeModById(selectedId);
  return(<div className="grenade-picker">
    <div className="grenade-grid" role="radiogroup" aria-label="Grenade mod">
      {GRENADE_MODS.map(m=>{
        const on=m.id===selectedId;
        const owned=!ownedIds||ownedIds.includes(m.id);
        const afford=TESTING_ALL_FREE_UNLOCK||coins>=m.coins;
        return(<button key={m.id} type="button" role="radio" aria-checked={on}
          className={`grenade-card${on?' sel':''}`}
          style={{'--gr-accent':m.accent} as React.CSSProperties}
          onClick={()=>onSelect(m.id)}>
          <GrenadeArt mod={m} size={compact?56:70}/>
          <b>{m.name}{on?' ✓':''}</b>
          <small className="grenade-tag">{m.tagline}</small>
          <span className="chip-row">{m.params.map(p=>(
            <i key={p.k}>{p.k} {p.v}</i>))}</span>
          {on?<span className="card-badge">✓ EQUIPPED · [G]</span>
            :owned?<span className="card-badge owned">
              {foundIds.includes(m.id)?'FOUND IN WORLD · ':'OWNED · '}tap to equip</span>
            :<span className={`card-badge buy${afford?'':' cant'}`}>
              {TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP'
                :afford?`BUY ● ${m.coins.toLocaleString()} + EQUIP`
                :`NEED ● ${m.coins.toLocaleString()}`}
              {!TESTING_ALL_FREE_UNLOCK&&m.findChapter?` · or find in Ch.${m.findChapter}`:''}</span>}
        </button>)})}
    </div>
    <div className="grenade-detail" style={{borderColor:sel.accent}}
      aria-live="polite">
      <GrenadeArt mod={sel} size={86}/>
      <div>
        <b>{sel.icon} {sel.name} — equipped grenade mod</b>
        <p>{sel.desc}</p>
        <p className="grenade-best"><b>Best for:</b> {sel.bestFor}</p>
        <div className="grenade-stats">
          {([['Power',sel.stats.power],['Radius',sel.stats.radius],
            ['Control',sel.stats.control]] as const).map(([k,v])=>(
            <div key={k} className="stat-row"><span>{k}</span>
              <i><b style={{width:`${v}%`,background:sel.accent}}/></i></div>))}
        </div>
        <small>Throw with <b>G</b> · gamepad <b>D-pad ▼</b> · touch <b>GRENADE</b>.
          Carry max <b>2</b> of your equipped type — grenade pads refill
          you. {TESTING_ALL_FREE_UNLOCK
            ?'Testing: every type unlocks free — just click it.'
            :'New types: buy with coins or find the cache in its chapter (first find unlocks it permanently).'}</small>
      </div>
    </div>
  </div>);
}
