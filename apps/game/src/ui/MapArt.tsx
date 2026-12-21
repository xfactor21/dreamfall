import type {World} from '@dreamfall/content';

/** Full-card map imagery, recreated as inline SVG per arena — no
 *  external assets, no stock. Each scene is drawn from the world's own
 *  content palette (sky/trim/planet/ring/ground) plus its landmark
 *  motif: clock tower + gears, code spire + rivers, mother mushroom,
 *  Red Queen castle + checkerboard court, dream looms, black door.
 *  Rendered slice-cropped so it always bleeds to the card edges. */
const stars=(seed:number,n=26)=>Array.from({length:n},(_,i)=>{
  const x=(seed*37+i*53)%400,y=(seed*17+i*29)%130;
  return{x,y,r:(i%3)*0.7+0.8,o:0.25+((i*7)%10)/16};
});
function Gear({cx,cy,r,stroke,sw=7}:{cx:number;cy:number;r:number;stroke:string;sw?:number}){
  return(<g fill="none" stroke={stroke}>
    <circle cx={cx} cy={cy} r={r} strokeWidth={sw} strokeDasharray={`${r*0.52} ${r*0.3}`} opacity="0.9"/>
    <circle cx={cx} cy={cy} r={r*0.62} strokeWidth={2.5}/>
    <circle cx={cx} cy={cy} r={r*0.2} strokeWidth={2.5}/>
    {[0,60,120].map(a=>(<line key={a}
      x1={cx-r*0.6*Math.cos(a*Math.PI/180)} y1={cy-r*0.6*Math.sin(a*Math.PI/180)}
      x2={cx+r*0.6*Math.cos(a*Math.PI/180)} y2={cy+r*0.6*Math.sin(a*Math.PI/180)}
      strokeWidth={2.5}/>))}
  </g>);
}
function Mushroom({x,y,s,cap,glow}:{x:number;y:number;s:number;cap:string;glow:string}){
  return(<g>
    <path d={`M${x-6*s} ${y} Q${x-4*s} ${y-26*s} ${x} ${y-30*s} Q${x+4*s} ${y-26*s} ${x+6*s} ${y} Z`}
      fill="#e9ddff" opacity="0.92"/>
    <path d={`M${x-26*s} ${y-28*s} Q${x} ${y-62*s} ${x+26*s} ${y-28*s} Q${x} ${y-20*s} ${x-26*s} ${y-28*s} Z`}
      fill={cap}/>
    <circle cx={x-11*s} cy={y-38*s} r={3.4*s} fill={glow}/>
    <circle cx={x+8*s} cy={y-44*s} r={2.6*s} fill={glow}/>
    <circle cx={x+15*s} cy={y-32*s} r={2*s} fill={glow}/>
  </g>);
}
function Motif({w}:{w:World}){
  const[t0,t1]=[w.trim[0]!,w.trim[1]??w.trim[0]!];
  switch(w.id){
  case 'clock':return(<g>
    <Gear cx={66} cy={74} r={34} stroke={t0}/>
    <Gear cx={338} cy={58} r={24} stroke={t1} sw={5}/>
    <Gear cx={312} cy={118} r={15} stroke={t0} sw={4}/>
    {/* tower */}
    <path d="M176 218 L186 84 L214 84 L224 218 Z" fill="#241806"/>
    <path d="M182 84 L200 40 L218 84 Z" fill="#170e03"/>
    <rect x="197" y="22" width="6" height="22" fill={t0}/>
    <circle cx="200" cy="112" r="27" fill="#fff7e0" stroke={t0} strokeWidth="5"/>
    <line x1="200" y1="112" x2="200" y2="93" stroke="#241806" strokeWidth="4" strokeLinecap="round"/>
    <line x1="200" y1="112" x2="214" y2="120" stroke="#ff2d95" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="200" cy="112" r="4" fill="#241806"/>
    {[150,176,202].map(y=>(<rect key={y} x="192" y={y} width="16" height="12" fill={t1} opacity="0.85"/>))}
    {/* side towers + ring bridge */}
    <path d="M96 218 L102 140 L124 140 L130 218 Z" fill="#1c1204"/>
    <path d="M100 140 L113 112 L126 140 Z" fill="#120b02"/>
    <path d="M272 218 L278 150 L298 150 L304 218 Z" fill="#1c1204"/>
    <path d="M276 150 L288 124 L300 150 Z" fill="#120b02"/>
    <path d="M120 152 Q200 128 282 158" fill="none" stroke={t0} strokeWidth="3" strokeDasharray="6 5"/>
    {[60,340].map(x=>(<g key={x}><rect x={x-5} y={168} width="10" height="50" fill="#170e03"/>
      <circle cx={x} cy={160} r="7" fill={t1} opacity="0.5"/><circle cx={x+4} cy={146} r="10" fill={t1} opacity="0.3"/></g>))}
  </g>);
  case 'void':return(<g>
    {/* codefall spire */}
    <path d="M188 218 L196 66 L204 66 L212 218 Z" fill="#170a38"/>
    <path d="M196 66 L200 30 L204 66 Z" fill={t1}/>
    {[86,112,138,164].map(y=>(<rect key={y} x="193" y={y} width="14" height="5" fill={t0} opacity="0.9"/>))}
    {/* waterfall of code */}
    <path d="M200 218 L196 120 L204 120 Z" fill={t1} opacity="0.35"/>
    {/* monoliths */}
    {([[70,120,26],[118,152,20],[286,140,22],[332,108,28]] as [number,number,number][]).map(([x,y,wd],i)=>(
      <g key={i}><rect x={x} y={y} width={wd} height={218-y} fill="#12062a"/>
      <rect x={x} y={y} width={wd} height="4" fill={i%2?t0:t1}/>
      {[0,1,2].map(r=>(<rect key={r} x={x+4} y={y+14+r*18} width={wd-8} height="3"
        fill={t1} opacity={0.35+r*0.2}/>))}</g>))}
    {/* floating islands + glyphs */}
    {([[52,66],[150,44],[262,52],[352,84]] as [number,number][]).map(([x,y],i)=>(
      <path key={i} d={`M${x-26} ${y} L${x+26} ${y} L${x+8} ${y+14} L${x-10} ${y+14} Z`}
        fill="#1d0f3d" stroke={i%2?t0:t1} strokeWidth="1.6"/>))}
    <text x="36" y="120" fontSize="17" fontWeight="900" fill={t1} opacity="0.8">{'</>'}</text>
    <text x="330" y="170" fontSize="15" fontWeight="900" fill={t0} opacity="0.8">{'{ }'}</text>
    <text x="128" y="96" fontSize="13" fontWeight="900" fill={t1} opacity="0.65">01</text>
    {/* code rivers */}
    <path d="M0 226 Q90 206 170 224 T400 218" fill="none" stroke={t1} strokeWidth="5" opacity="0.75"/>
    <path d="M0 240 Q120 224 230 238 T400 234" fill="none" stroke={t0} strokeWidth="4" opacity="0.7"/>
  </g>);
  case 'burrow':return(<g>
    {/* root arches */}
    {[70,200,330].map((x,i)=>(<path key={x}
      d={`M${x-58} 220 Q${x} ${96+i*8} ${x+58} 220`} fill="none"
      stroke="#3f7d55" strokeWidth="13" strokeLinecap="round"/>))}
    {[70,200,330].map(x=>(<path key={`g${x}`}
      d={`M${x-58} 220 Q${x} 104 ${x+58} 220`} fill="none"
      stroke={t0} strokeWidth="2" strokeDasharray="3 9" opacity="0.8"/>))}
    {/* mother mushroom + family */}
    <Mushroom x={200} y={222} s={2.1} cap="#1e7a46" glow={t0}/>
    <Mushroom x={86} y={224} s={1.15} cap="#22a35a" glow={t1}/>
    <Mushroom x={318} y={224} s={1.35} cap="#1e7a46" glow={t0}/>
    <Mushroom x={140} y={228} s={0.7} cap="#22a35a" glow={t1}/>
    <Mushroom x={262} y={228} s={0.62} cap="#1e7a46" glow={t0}/>
    {/* pond + fireflies */}
    <ellipse cx="200" cy="236" rx="120" ry="11" fill={t1} opacity="0.28"/>
    {stars(7,22).map((s,i)=>(<circle key={i} cx={s.x} cy={60+s.y} r={2.1}
      fill={i%3?t0:t1} opacity={0.5+s.o/2}/>))}
    {/* canopy */}
    <path d="M0 0 L400 0 L400 26 Q300 52 200 30 Q100 54 0 24 Z" fill="#03130a" opacity="0.85"/>
  </g>);
  case 'wonderland':return(<g>
    {/* castle */}
    <g fill="#2a0a2e">
      <rect x="158" y="118" width="84" height="100"/>
      <rect x="128" y="140" width="34" height="78"/><rect x="238" y="140" width="34" height="78"/>
      <rect x="184" y="82" width="32" height="60"/>
    </g>
    <g fill={t0}>
      <path d="M124 140 L145 104 L166 140 Z"/><path d="M234 140 L255 104 L276 140 Z"/>
      <path d="M180 82 L200 44 L220 82 Z"/>
    </g>
    <path d="M200 44 L200 26 L218 32 L200 38" fill={t1}/>
    <path d="M188 218 L188 182 Q200 168 212 182 L212 218 Z" fill="#0a0214"/>
    <text x="200" y="150" textAnchor="middle" fontSize="26" fill={t0}>♥</text>
    {[104,296].map(x=>(<g key={x}><rect x={x-4} y={168} width="8" height="50" fill="#200c24"/>
      <circle cx={x} cy={158} r="17" fill="#3d1050"/><circle cx={x} cy={158} r="17"
      fill="none" stroke={t0} strokeWidth="2" strokeDasharray="4 5"/></g>))}
    <Mushroom x={58} y={226} s={1.0} cap="#7e1d5e" glow={t1}/>
    <Mushroom x={348} y={226} s={1.2} cap="#7e1d5e" glow={t0}/>
    {/* floating teacups + suits */}
    {([[84,72],[316,60],[356,116]] as [number,number][]).map(([x,y],i)=>(<g key={i}>
      <path d={`M${x-16} ${y} L${x+16} ${y} L${x+10} ${y+13} L${x-10} ${y+13} Z`} fill="#fff" opacity="0.92"/>
      <path d={`M${x+16} ${y+2} Q${x+26} ${y+6} ${x+13} ${y+11}`} fill="none" stroke="#fff" strokeWidth="3"/>
      <ellipse cx={x} cy={y+17} rx="17" ry="3" fill={t0}/></g>))}
    <text x="40" y="130" fontSize="20" fill={t0} opacity="0.85">♠</text>
    <text x="352" y="176" fontSize="18" fill="#fff" opacity="0.8">♦</text>
    <text x="118" y="66" fontSize="15" fill={t1} opacity="0.85">♣</text>
    {/* checkerboard court */}
    <g opacity="0.9">{Array.from({length:8},(_,i)=>(
      <path key={i} d={`M${i*50} 250 L${i*50+26} 218 L${i*50+50} 218 L${i*50+50} 250 Z`}
        fill={i%2?'#f5e6ff':'#2a0a2e'} opacity={i%2?0.75:0.9}/>))}</g>
  </g>);
  case 'weave':return(<g>
    {/* great loom */}
    <g stroke="#3b1d7a" strokeWidth="9">
      <line x1="140" y1="52" x2="140" y2="218"/><line x1="260" y1="52" x2="260" y2="218"/>
      <line x1="132" y1="56" x2="268" y2="56"/><line x1="132" y1="204" x2="268" y2="204"/>
    </g>
    {Array.from({length:9},(_,i)=>(<line key={i} x1={152+i*12} y1="60" x2={152+i*12} y2="200"
      stroke={i%2?t0:t1} strokeWidth="2" opacity="0.85"/>))}
    {[92,124,156].map((y,i)=>(<path key={y}
      d={`M146 ${y} Q200 ${y+(i%2?-14:14)} 254 ${y}`} fill="none"
      stroke={i%2?t1:'#ff2d95'} strokeWidth="4" opacity="0.9"/>))}
    <circle cx="200" cy="124" r="17" fill="none" stroke="#fff" strokeWidth="2.5" opacity="0.9"/>
    <text x="200" y="132" textAnchor="middle" fontSize="19" fontWeight="900" fill="#fff">✕</text>
    {/* spools */}
    {([[76,196],[330,190]] as [number,number][]).map(([x,y],i)=>(<g key={i}>
      <rect x={x-15} y={y-26} width="30" height="34" rx="5" fill={i?t1:t0} opacity="0.9"/>
      <rect x={x-19} y={y-32} width="38" height="8" rx="3" fill="#24124d"/>
      <rect x={x-19} y={y+6} width="38" height="8" rx="3" fill="#24124d"/>
      {[0,1,2].map(r=>(<line key={r} x1={x-15} y1={y-18+r*10} x2={x+15} y2={y-18+r*10}
        stroke="#0a0214" strokeWidth="2.4" opacity="0.55"/>))}</g>))}
    {/* thread bridges + motes */}
    <path d="M0 168 Q90 128 140 158" fill="none" stroke={t1} strokeWidth="3" strokeDasharray="7 5"/>
    <path d="M260 150 Q330 116 400 152" fill="none" stroke={t0} strokeWidth="3" strokeDasharray="7 5"/>
    {stars(11,18).map((s,i)=>(<circle key={i} cx={s.x} cy={40+s.y} r={2}
      fill={i%2?t0:t1} opacity={0.4+s.o/2}/>))}
  </g>);
  default:return(<g>{/* monolith */}
    {/* broken ring */}
    <path d="M96 96 A118 118 0 0 1 304 92" fill="none" stroke={t0} strokeWidth="7"
      strokeDasharray="46 16 90 22" opacity="0.9"/>
    <path d="M112 150 A96 96 0 0 0 288 148" fill="none" stroke={t1} strokeWidth="5"
      strokeDasharray="60 26 40 18" opacity="0.75"/>
    {/* black door */}
    <rect x="168" y="52" width="64" height="166" fill="#050109" stroke={t0} strokeWidth="3"/>
    <rect x="178" y="62" width="44" height="146" fill="none" stroke={t1} strokeWidth="2" opacity="0.8"/>
    <circle cx="214" cy="138" r="5" fill={t0}/>
    <path d="M200 52 L200 208" stroke={t0} strokeWidth="2" opacity="0.65"/>
    {/* nightmare shards */}
    {([[66,218,96],[112,218,64],[292,218,78],[340,218,110]] as [number,number,number][]).map(([x,y,h],i)=>(
      <path key={i} d={`M${x-17} ${y} L${x} ${y-h} L${x+17} ${y} Z`}
        fill="#1c0a2e" stroke={i%2?t1:t0} strokeWidth="2"/>))}
    {/* void stairs */}
    {[0,1,2,3].map(i=>(<rect key={i} x={150-i*16} y={212-i*2} width={100+i*32} height="6"
      fill="#2a0538" stroke={t0} strokeWidth="1" opacity={0.95-i*0.16}/>))}
    {stars(5,20).map((s,i)=>(<circle key={i} cx={s.x} cy={30+s.y} r={1.8}
      fill={t0} opacity={0.35+s.o/2}/>))}
  </g>);
  }
}
export function MapArt({world}:{world:World}){
  const gid=`mapart-${world.id}`;
  const seed=world.id.split('').reduce((a,c)=>a+c.charCodeAt(0),0);
  return(<svg className="map-art" viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${gid}-sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={world.sky[0]}/>
        <stop offset="55%" stopColor={world.sky[1]}/>
        <stop offset="100%" stopColor={world.sky[2]}/>
      </linearGradient>
      <linearGradient id={`${gid}-gnd`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={world.ground[0]}/>
        <stop offset="100%" stopColor={world.ground[1]}/>
      </linearGradient>
      <radialGradient id={`${gid}-glow`} cx="50%" cy="38%" r="55%">
        <stop offset="0%" stopColor={world.trim[0]} stopOpacity="0.34"/>
        <stop offset="100%" stopColor={world.trim[0]} stopOpacity="0"/>
      </radialGradient>
    </defs>
    <rect width="400" height="250" fill={`url(#${gid}-sky)`}/>
    {stars(seed).map((s,i)=>(<circle key={i} cx={s.x} cy={s.y} r={s.r}
      fill="#fff" opacity={s.o}/>))}
    {/* ringed planet, top-right in every layer of the dream */}
    <g opacity="0.95">
      <circle cx="336" cy="46" r="24" fill={world.planet}/>
      <circle cx="328" cy="38" r="6" fill="#fff" opacity="0.22"/>
      <ellipse cx="336" cy="46" rx="42" ry="11" fill="none"
        stroke={world.ring} strokeWidth="4" transform="rotate(-16 336 46)"/>
    </g>
    <rect width="400" height="250" fill={`url(#${gid}-glow)`}/>
    <path d="M0 250 L0 214 Q110 196 200 208 Q300 196 400 212 L400 250 Z"
      fill={`url(#${gid}-gnd)`}/>
    <g transform="translate(0,-30)"><Motif w={world}/></g>
    <path d="M0 250 L0 232 Q140 220 260 230 Q340 224 400 232 L400 250 Z"
      fill="#05020f" opacity="0.42"/>
  </svg>);
}
