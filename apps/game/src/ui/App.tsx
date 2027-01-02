import {useEffect,useRef,useState} from 'react';
import {MENU_TABS,WORLDS,OPERATORS,AVATARS,LIMITED_AVATARS,AVATAR_SKINS,
  AVATAR_SECTIONS,SIGNATURE_UPGRADE_TIERS,signatureTierOwned,
  featuredLimitedAvatar,skinsForAvatar,skinById,defaultSkinId,skinModelRef,
  ABILITIES,CAMPAIGN,STORE,WEAPONS,
  WEAPON_LOOKS,LIMITED_WEAPONS,limitedWeaponUnlocked,TESTING_ALL_FREE_UNLOCK,effectiveCoinCost,ARENA_UNLOCKS,ALL_MAPS_UNLOCKED_FREE,isArenaUnlocked,
  isChapterUnlocked,unlockedArenas,completeChapter,
  operatorById,avatarById,weaponLookById,weaponById,worldById,signaturePowerForAvatar,brPowerChoices,resolveSignaturePower,applySkinAttackModifier,type MenuTab} from '@dreamfall/content';
import {Game,type HudState,type SessionKind,type CampaignResult}
  from '../gameplay/Game';
import {formatClock} from '../gameplay/campaign';
import {input,hasFinePointer} from '../input/InputManager';
import {GAME_PROMPTS,PROMPTS,type DeviceKind} from '../input/actions';
import {loadSave,persistSave,playerLevel,exportSave,importSave,bugReport,type Save} from './save';
import {dreamPassTiers,BUILD_VERSION} from '../gameplay/beta2';
import {audio} from '../audio/engine';
import {VirtualGamepad} from './VirtualGamepad';
import {LoadoutSelect} from './LoadoutSelect';
import {normalizeLoadout} from '../weapons/loadout';
import {AssetPreview} from './AssetPreview';
import {CardThumb} from './CardThumb';
import {MapCard,MapGrid} from './LevelSelect';
import {GrenadeModPicker,GrenadeArt} from './GrenadeModPicker';
import {grenadeModById,canonicalGrenadeId} from './grenadeMods';
import {purchaseGrenadeItem,normalizeGrenadeSave,findGrenade,GRENADES} from '../weapons/grenades';
import {ALICE_B_SHEET,ALICE_SHADOW_SELF} from './aliceSheet';
import {CONTROLS_MAP,CONTROLS_TIPS} from '../input/controlsMap';
import {nextPauseSection,pauseBack,type PauseSection} from '../input/menuPad';
import {linearLevelByChapter} from '../worlds/linear/levels';
import {validateWorldXRuntime} from '../worlds/linear/worldxRuntime';
import {ownedRelics,relicForChapter} from '../worlds/linear/schematic';
import {DEFAULT_LAYOUT,DEFAULT_SETTINGS,type ControlSettings} from '../input/controls';
import {MpClient,defaultServerUrl,prewarmMpServer,
  mixedContentWarning} from '../net/mp';
import {lanBridge,lanGameLabel,type LanGame,type LanHostInfo} from '../net/lan';
function Slider({label,value,min,max,step,format,onChange}:{
  label:string;value:number;min:number;max:number;step:number;
  format:(v:number)=>string;onChange:(v:number)=>void}){
  return(<label className="ctl-row"><span>{label}</span>
    <input type="range" min={min} max={max} step={step} value={value}
      onChange={e=>onChange(Number(e.target.value))}/>
    <b>{format(value)}</b></label>);
}
/** Corner radar: facing-up (top = where you look), player-centred.
 *  Red dots = enemies in range, bigger pink = boss, gold diamond =
 *  objective (pulsing on the rim when it's beyond radar range). */
function RadarView({radar,belowMp}:{radar:NonNullable<HudState['radar']>;
    belowMp:boolean}){
  const R=46; // normalized -1..1 -> SVG units (viewBox -50..50)
  const obj=radar.objective;
  return(<svg className={`radar${belowMp?' below-mp':''}`}
    viewBox="-50 -50 100 100" role="img"
    aria-label={`Radar, facing up: ${radar.enemies.length} `+
      `${radar.enemies.length===1?'enemy':'enemies'} within `+
      `${radar.rangeM} metres${obj?', gold diamond is the objective':''}`}>
    <circle cx="0" cy="0" r="49" className="radar-bg"/>
    <circle cx="0" cy="0" r="32.7" className="radar-ring"/>
    <circle cx="0" cy="0" r="16.3" className="radar-ring"/>
    <line x1="-49" y1="0" x2="49" y2="0" className="radar-cross"/>
    <line x1="0" y1="-49" x2="0" y2="49" className="radar-cross"/>
    <path d="M0 0 L-13 -47 A49 49 0 0 1 13 -47 Z" className="radar-cone"/>
    {radar.enemies.map((e,i)=>(<circle key={i} cx={e.x*R} cy={e.y*R}
      r={e.boss?4.4:2.8} className={e.boss?'radar-boss':'radar-enemy'}/>))}
    {obj&&(<rect x={obj.x*R-4} y={obj.y*R-4} width="8" height="8"
      transform={`rotate(45 ${obj.x*R} ${obj.y*R})`}
      className={`radar-objective${obj.edge?' edge':''}`}/>)}
    <path d="M0 -6.5 L4.5 5 L0 2.4 L-4.5 5 Z" className="radar-player"/>
  </svg>);
}
/** Full controls map — pause menu + main-menu overlay (A1/A5). */
function ControlsMap({device}:{device:DeviceKind}){
  return(<div className="controls-map">
    <table><thead><tr><th>Action</th><th>Keyboard / Mouse</th>
      <th>Controller (Xbox)</th><th>Touch</th></tr></thead>
    <tbody>{CONTROLS_MAP.map(r=>(<tr key={r.action}
      className={device==='keyboard'?'col-kb':device==='gamepad'?'col-pad':'col-touch'}>
      <td><b>{r.action}</b></td><td>{r.keyboard}</td>
      <td>{r.gamepad}</td><td>{r.touch}</td></tr>))}</tbody></table>
    {CONTROLS_TIPS.map(t=><p key={t} className="sub">• {t}</p>)}
  </div>);
}
/** Keyboard scrolling for every scroll container (menu panel, pause,
 *  controls, online lobby): PgUp/PgDn/arrows/Home/End work no matter
 *  which button inside has focus. Form fields keep their native keys
 *  (arrows adjust sliders/selects, typing stays typing). */
function scrollKeys(e:React.KeyboardEvent<HTMLElement>){
  const t=e.target as HTMLElement;
  if(t.tagName==='INPUT'||t.tagName==='SELECT'||t.tagName==='TEXTAREA'||
    t.isContentEditable)return;
  const el=e.currentTarget,page=Math.max(160,el.clientHeight*0.9);
  const delta:Record<string,number>={PageDown:page,PageUp:-page,
    ArrowDown:76,ArrowUp:-76};
  if(e.key==='Home'){e.preventDefault();el.scrollTo({top:0})}
  else if(e.key==='End'){e.preventDefault();el.scrollTo({top:el.scrollHeight})}
  else if(e.key===' '&&t===el){
    e.preventDefault();el.scrollBy({top:e.shiftKey?-page:page})}
  else if(e.key in delta){e.preventDefault();el.scrollBy({top:delta[e.key]})}
}
/** Campaign route diagram: A→B spine with section stops (linear proof). */
function RouteDiagram({chapter}:{chapter:number}){
  const level=linearLevelByChapter(chapter);
  if(!level)return null;
  const pts=level.route.map(r=>`${50+r.x*1.9},${8+(58-r.z)*0.62}`).join(' ');
  return(<svg className="route-diagram" viewBox="0 0 100 92" role="img"
    aria-label={`Overhead route map, spine with flank loops: ${level.sections.map(s=>s.title).join(' to ')}`}>
    <polyline points={pts} fill="none" stroke="#ff2d95" strokeWidth="1.6"
      strokeDasharray="3 2"/>
    {/* District flank loops: lane splits off spine, rejoins ahead */}
    {level.sections.map((sec,i)=>i%2===1?null:(
      <polyline key={`loop-${sec.id}`} fill="none" stroke="#22d3ee"
        strokeWidth="1.1" strokeDasharray="2 1.6" opacity="0.85"
        points={`${50+sec.waypoint.x*1.9},${8+(58-(sec.waypoint.z+9))*0.62} ${50+(sec.waypoint.x<0?16:-16)*1.9},${8+(58-(sec.waypoint.z+7))*0.62} ${50+(sec.waypoint.x<0?16:-16)*1.9},${8+(58-(sec.waypoint.z-7))*0.62} ${50+sec.waypoint.x*1.9},${8+(58-(sec.waypoint.z-9))*0.62}`}/>))}
    {level.sections.map((sec,i)=>(<g key={sec.id}>
      <circle cx={50+sec.waypoint.x*1.9} cy={8+(58-sec.waypoint.z)*0.62}
        r="3.2" fill={i===level.sections.length-1?'#ff2d95':'#22d3ee'}/>
      <text x={50+sec.waypoint.x*1.9} y={8+(58-sec.waypoint.z)*0.62+1.2}
        textAnchor="middle" fontSize="4.4" fontWeight="900" fill="#07030f">
        {i+1}</text></g>))}
    <text x="50" y="6" textAnchor="middle" fontSize="5" fill="#22d3ee"
      fontWeight="900">A</text>
    <text x="50" y="91" textAnchor="middle" fontSize="5" fill="#ff2d95"
      fontWeight="900">B · {level.finish.label.split('—')[0]}</text>
  </svg>);
}
/** React shell: menus/HUD only. 3D + frame loop stay imperative.
 *  Locked menu grammar: PLAY | CAMPAIGN | LOADOUT | STORE — FREE,
 *  wallet top-right, prompt bar bottom, Quick Play one tap in.
 *  Arena gating: progression design is fresh save = no arena, clearing a
 *  chapter unlocks its arena (persisted via campaign.completed). While
 *  ALL_MAPS_UNLOCKED_FREE (0.14.0) every campaign chapter + arena is open
 *  with no sign-in/play-through, like skins/weapons; flip the flag in
 *  @dreamfall/content to restore gating. ?play=1&world=… deep links remain. */
const PARAMS=new URLSearchParams(location.search);
const DEEP_PLAY=PARAMS.get('play')==='1';
const DEEP_CAMPAIGN=PARAMS.get('campaign')==='1';
const DEEP_PRACTICE=PARAMS.get('practice')==='1';
// 0.24.26: ?shot= screenshot deep link renders canvas only
// (no HUD/loading/click-to-play) for headless evidence captures.
const SHOT_MODE=PARAMS.has('shot');
interface Completion{result:CampaignResult;rewardCoins:number;
  newlyUnlockedArenas:string[];stars:number;relicName?:string}
/** 0.18 music routing: BR/arena/MP = BR playlist, campaign/practice
 *  = gameplay instrumental, menus = vocal theme. */
const musicModeForKind=(k:SessionKind)=>
  k==='br'||k==='arena'||k==='mp'?'br' as const:'game' as const;
export function App(){
  const [tab,setTab]=useState<MenuTab>(()=>{
    const t=PARAMS.get('tab');
    return MENU_TABS.some(x=>x.id===t)?t as MenuTab:'play'});
  const [save,setSave]=useState<Save>(()=>{
    const s=loadSave();
    const w=PARAMS.get('world');
    if(w&&WORLDS.some(x=>x.id===w))s.arena=w;
    else if(!isArenaUnlocked(s.arena,s.campaign.completed)){
      const first=unlockedArenas(s.campaign.completed)[0];
      if(first)s.arena=first;
    }
    return s});
  const [device,setDevice]=useState<DeviceKind>(input.device);
  const [playing,setPlaying]=useState(DEEP_PLAY||DEEP_CAMPAIGN||DEEP_PRACTICE);
  const [kind,setKind]=useState<SessionKind>(DEEP_CAMPAIGN?'campaign':DEEP_PRACTICE?'practice':'br');
  const [runId,setRunId]=useState(0);
  const WORLDX_RUNTIME_DB='dreamfall-worldx-runtime';
const WORLDX_RUNTIME_STORE='runtime';
const WORLDX_RUNTIME_KEY='active';
function openWorldXRuntimeDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(new Error('IndexedDB is unavailable'));return}
  const request=indexedDB.open(WORLDX_RUNTIME_DB,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(WORLDX_RUNTIME_STORE))db.createObjectStore(WORLDX_RUNTIME_STORE)};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error??new Error('Could not open runtime storage'));
 });
}
async function loadPersistedWorldXRuntime():Promise<unknown>{
 try{
  const db=await openWorldXRuntimeDb();
  const value=await new Promise<unknown>((resolve,reject)=>{const request=db.transaction(WORLDX_RUNTIME_STORE,'readonly').objectStore(WORLDX_RUNTIME_STORE).get(WORLDX_RUNTIME_KEY);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error??new Error('Could not read runtime storage'))});
  db.close();if(value!==undefined)return value;
 }catch{}
 try{
  const raw=localStorage.getItem('dreamfall.worldxRuntime');if(!raw)return undefined;
  const parsed=JSON.parse(raw);try{await persistWorldXRuntime(parsed);localStorage.removeItem('dreamfall.worldxRuntime')}catch{}
  return parsed;
 }catch{return undefined}
}
async function persistWorldXRuntime(runtime:unknown):Promise<void>{
 try{
  const db=await openWorldXRuntimeDb();
  try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(WORLDX_RUNTIME_STORE,'readwrite');tx.objectStore(WORLDX_RUNTIME_STORE).put(runtime,WORLDX_RUNTIME_KEY);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error??new Error('Could not store WORLD.X runtime'));tx.onabort=()=>reject(tx.error??new Error('WORLD.X runtime storage was aborted'))})}finally{db.close()}
 }catch(error){
  const raw=JSON.stringify(runtime);if(raw.length>4_000_000)throw error;localStorage.setItem('dreamfall.worldxRuntime',raw);
 }
}
async function removePersistedWorldXRuntime():Promise<void>{
 try{const db=await openWorldXRuntimeDb();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(WORLDX_RUNTIME_STORE,'readwrite');tx.objectStore(WORLDX_RUNTIME_STORE).delete(WORLDX_RUNTIME_KEY);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error??new Error('Could not clear runtime storage'))})}finally{db.close()}}catch{}
}
const [worldxRuntime,setWorldxRuntime]=useState<unknown>(undefined);
  const [worldxRuntimeName,setWorldxRuntimeName]=useState(()=>{try{return localStorage.getItem('dreamfall.worldxRuntimeName')??''}catch{return ''}});
  const worldxRuntimeInputRef=useRef<HTMLInputElement|null>(null);
  const importWorldXRuntimeFile=(file?:File)=>{if(!file)return;if(file.size>20*1024*1024){window.alert('WORLD.X runtime JSON is larger than the 20 MB import limit.');return}void file.text().then(async raw=>{const parsed=JSON.parse(raw),issues=validateWorldXRuntime(parsed);if(issues.length)throw new Error(issues.join(' '));setWorldxRuntime(parsed);setWorldxRuntimeName(file.name);setChapterId(Number((parsed as {level:{chapter:number}}).level.chapter));try{await persistWorldXRuntime(parsed);localStorage.setItem('dreamfall.worldxRuntimeName',file.name);localStorage.removeItem('dreamfall.worldxRuntime')}catch(error){window.alert('WORLD.X runtime loaded for this session, but browser storage could not persist it. Re-import after reload. '+(error instanceof Error?error.message:''))}}).catch(error=>{window.alert('WORLD.X import failed: '+(error instanceof Error?error.message:String(error)))})};
  const clearWorldXRuntime=()=>{setWorldxRuntime(undefined);setWorldxRuntimeName('');void removePersistedWorldXRuntime();localStorage.removeItem('dreamfall.worldxRuntime');localStorage.removeItem('dreamfall.worldxRuntimeName')};
  useEffect(()=>{let active=true;void loadPersistedWorldXRuntime().then(parsed=>{if(active&&parsed&&validateWorldXRuntime(parsed).length===0){setWorldxRuntime(parsed);setChapterId(Number((parsed as {level:{chapter:number}}).level.chapter));if(!worldxRuntimeName)setWorldxRuntimeName(localStorage.getItem('dreamfall.worldxRuntimeName')??'')}}).catch(()=>{});return()=>{active=false}},[]);

  const [chapterId,setChapterId]=useState(()=>Number(PARAMS.get('chapter')??save.campaign.completed.at(-1)??1)||1); // recent level backdrop
  // Wonderland (Ch.4) loading screen: Queen holding Alice's cage keyframe.
  const [wonderlandLoading,setWonderlandLoading]=useState(
    !SHOT_MODE&&DEEP_CAMPAIGN
    &&(Number(PARAMS.get('chapter')??1)||1)===4);
  useEffect(()=>{const img=new Image();img.src='/brand/wonderland-loading.jpg'},[]);
  useEffect(()=>{
    if(!wonderlandLoading)return;
    const t=setTimeout(()=>setWonderlandLoading(false),3600);
    return()=>clearTimeout(t);
  },[wonderlandLoading,runId]);
  const [hud,setHud]=useState<HudState|null>(null);
  const [paused,setPaused]=useState(false);
  const [pauseSection,setPauseSection]=useState<PauseSection>('main');
  useEffect(()=>{if(paused){setPauseSection('main');requestAnimationFrame(()=>document.querySelector<HTMLElement>('.pause-panel .tile.big')?.focus())}},[paused]);
  useEffect(()=>{if(paused)requestAnimationFrame(()=>document.querySelector<HTMLElement>('.pause-panel button')?.focus())},[pauseSection,paused]);
  const [rearrange,setRearrange]=useState(false);
  const [showControls,setShowControls]=useState(false);
  // Private-room multiplayer (website + PC exe, bots fill empty slots)
  const mpRef=useRef<MpClient|null>(null);
  if(!mpRef.current)mpRef.current=new MpClient();
  const [,setMpTick]=useState(0);
  const [mpName,setMpName]=useState(
    ()=>localStorage.getItem('dreamfall-mp-name')??'xFactor');
  const [mpServer,setMpServer]=useState(
    ()=>PARAMS.get('server')??defaultServerUrl());
  const [mpCode,setMpCode]=useState(
    ()=>(PARAMS.get('mp')??'').toUpperCase());
  const [mpWorld,setMpWorld]=useState('clock');
  // Campaign co-op rooms: host leads the chapter, up to 4 humans.
  const [mpMode,setMpMode]=useState<'arena'|'campaign'>('arena');
  // LAN discovery/hosting: Electron exe only (browsers have no UDP).
  const [lanGames,setLanGames]=useState<LanGame[]|null>(null);
  const [lanBusy,setLanBusy]=useState(false);
  const [lanNote,setLanNote]=useState('');
  const [lanHostInfo,setLanHostInfo]=useState<LanHostInfo|null>(null);
  const [lanIp,setLanIp]=useState('');
  const lanScan=async()=>{
    const bridge=lanBridge();if(!bridge)return;
    setLanBusy(true);setLanNote('Scanning this network…');
    try{
      const games=await bridge.scan();
      setLanGames(games);
      setLanNote(games.length
        ?'Tap a host to use it, then JOIN with their room code.'
        :'No LAN hosts found. Friend taps HOST ON LAN in their exe '+
         '(same Wi-Fi; Windows may ask to allow DREAMFALL through '+
         'the firewall — allow Private networks).');
    }catch{setLanNote('LAN scan failed on this device.')}
    setLanBusy(false);
  };
  const lanHost=async()=>{
    const bridge=lanBridge();if(!bridge)return;
    setLanBusy(true);
    try{
      const info=await bridge.host();
      setLanHostInfo(info);setMpServer(info.url);
      setLanNote('LAN host running on this PC. CREATE ROOM, then '+
        'friends on this Wi-Fi tap FIND LAN GAMES in their exe and '+
        'join with your code — no internet server needed.');
    }catch{setLanNote('Could not start the LAN host on this PC.')}
    setLanBusy(false);
  };
  const [mpChapter,setMpChapter]=useState(4);
  // Local-lobby drop-in (no room server reachable): BR bot match in
  // the arena picked in the lobby, instead of the saved arena.
  const [localArena,setLocalArena]=useState<string|null>(null);
  const mp=mpRef.current;
  useEffect(()=>{
    mp.onStatus=()=>setMpTick(t=>t+1);
    const iv=setInterval(()=>{if(mp.status!=='idle')setMpTick(t=>t+1)},1200);
    return()=>clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const mpConnect=(create:boolean)=>{
    localStorage.setItem('dreamfall-mp-name',mpName);
    localStorage.setItem('dreamfall-mp-server',mpServer);
    mp.connect(mpServer,create
      ?{type:'create',name:mpName,operatorId:saveRef.current.equippedSkin,
        worldId:mpMode==='campaign'
          ?(CAMPAIGN.find(c=>c.id===mpChapter)?.arena??'clock'):mpWorld,
        target:mpMode==='campaign'?4:8,mode:mpMode,
        chapterId:mpMode==='campaign'?mpChapter:undefined}
      :{type:'join',code:mpCode.trim().toUpperCase(),name:mpName,
        operatorId:saveRef.current.equippedSkin});
    setMpTick(t=>t+1);
  };
  // Online private lobby lives in its own modal (🌐 ONLINE button), not
  // buried at the bottom of Play. A ?mp=CODE join link opens it directly.
  const [showOnline,setShowOnline]=useState(()=>!!PARAMS.get('mp'));
  const onlineCloseRef=useRef<HTMLButtonElement>(null);
  const onlineReturnFocusRef=useRef<HTMLElement|null>(null);
  const panelRef=useRef<HTMLElement>(null);
  const [completion,setCompletion]=useState<Completion|null>(null);
  const [settings,setSettings]=useState<ControlSettings>(input.settings);
  // DEMO MODE prefs (0.24.22): menu/pause/HUD toggles, [T] in game.
  const [demoPrefs,setDemoPrefs]=useState<{enabled:boolean;
    speed:1|2|4;camera:'follow'|'cinematic'}>(()=>{
    try{const raw=localStorage.getItem('dreamfall-demo');
      if(raw){const saved=JSON.parse(raw);
        return{speed:1,camera:'follow',...saved,
          enabled:PARAMS.get('demo')==='1'||!!saved.enabled}}
    }catch{/* fresh */}
    return{enabled:PARAMS.get('demo')==='1',speed:1,camera:'follow'}});
  const demoPrefsRef=useRef(demoPrefs);demoPrefsRef.current=demoPrefs;
  const patchDemo=(patch:Partial<typeof demoPrefs>)=>{
    setDemoPrefs(prev=>{const next={...prev,...patch};
      try{localStorage.setItem('dreamfall-demo',JSON.stringify(next))}catch{}
      return next});};
  const toggleDemo=()=>{
    const g=gameRef.current;
    if(playing&&g){
      if(hud?.demo?.takeover){g.resumeDemo();return}
      g.setDemo(!demoPrefsRef.current.enabled);
    }else patchDemo({enabled:!demoPrefsRef.current.enabled});
  };
  const [previewOp,setPreviewOp]=useState(
    PARAMS.get('previewOperator')??save.equippedSkin);
  const [loadoutPanel,setLoadoutPanel]=useState<'characters'|'weapons'|'grenades'|'power'>('characters');
  const [equipNotice,setEquipNotice]=useState('');
  const [storeCat,setStoreCat]=useState<'avatars'|'skins'|'weapons'|'grenades'|'pass'|'banners'|'bundles'>('avatars');
  const [previewWeapon,setPreviewWeapon]=useState<string|null>(null);
  const [selectedChapter,setSelectedChapter]=useState(()=>Number(PARAMS.get('chapter')??save.campaign.completed.at(-1)??1)||1); // recent level backdrop
  const [previewBanner,setPreviewBanner]=useState(save.equippedBanner);
  const [previewLook,setPreviewLook]=useState<string|null>(
    PARAMS.get('previewWeapon')??save.equippedWeaponLook);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const gameRef=useRef<Game|null>(null);
  const saveRef=useRef(save); saveRef.current=save;
  const stateRef=useRef({playing,kind,previewOp,previewLook});
  stateRef.current={playing,kind,previewOp,previewLook};

  const completed=save.campaign.completed;
  const arenaUnlocked=isArenaUnlocked(save.arena,completed);
  const anyArenaUnlocked=unlockedArenas(completed).length>0;
  const next=CAMPAIGN.find(c=>!completed.includes(c.id)&&
    isChapterUnlocked(c.id,save.campaign.unlocked));
  const op=operatorById(save.equippedSkin),prompts=PROMPTS[device];
  const equippedLook=save.equippedWeaponLook
    ?weaponLookById(save.equippedWeaponLook):undefined;

  useEffect(()=>{const off=input.onDeviceChange(setDevice);return()=>{off()}},[]);
  // Menu theme: browsers need a gesture before audio; first tap/key
  // anywhere starts the engine + vocal menu track (settings respected).
  useEffect(()=>{
    // 0.24.20: mode is asserted on the FIRST gesture only. Re-asserting
    // on every click/key cleared Wonderland adaptive battle/calm music
    // (mode 'br' for BR/arena/MP) and forced two crossfades per input;
    // start() owns mode changes after that. Volume/mute still re-apply
    // (cheap, and covers a suspended-context resume on gesture).
    let kicked=false;
    const kick=()=>{audio.start();
      audio.setVolume(saveRef.current.audioVolume);
      audio.setMuted(saveRef.current.muted);
      if(!kicked){kicked=true;
        audio.setMusicMode(stateRef.current.playing
          ?musicModeForKind(stateRef.current.kind):'menu')}};
    addEventListener('pointerdown',kick); addEventListener('keydown',kick);
    return()=>{removeEventListener('pointerdown',kick);
      removeEventListener('keydown',kick)};
  },[]);
  useEffect(()=>input.onSettingsChange(setSettings),[]);
  useEffect(()=>{persistSave(save)},[save]);

  const onCampaignComplete=(result:CampaignResult)=>{
    if(result.demo){ // DEMO run: marked, pays nothing, unlocks nothing
      setCompletion({result,rewardCoins:0,newlyUnlockedArenas:[],
        stars:0});
      input.setOverlayOpen(true);
      return;
    }
    const s=saveRef.current;
    const done=completeChapter(s.campaign,result.chapter,result.timeSec);
    const relic=relicForChapter(result.chapter);
    const hadRelic=relic?s.relics.includes(relic.id):true;
    setSave(prev=>({...prev,
      coins:prev.coins+done.rewardCoins,
      totalKills:prev.totalKills+result.kills,
      campaign:done.progress,
      relics:ownedRelics(prev.relics,done.progress.completed),
      arena:done.newlyUnlockedArenas[0]??prev.arena}));
    setCompletion({result,rewardCoins:done.rewardCoins,
      newlyUnlockedArenas:done.newlyUnlockedArenas,
      relicName:relic&&!hadRelic?relic.name:undefined,
      stars:done.progress.stars[String(result.chapter)]??1});
    input.setOverlayOpen(true); // exit pointer lock for the overlay
  };
  const completeRef=useRef(onCampaignComplete);
  completeRef.current=onCampaignComplete;

  // One Game per session descriptor (world/kind/run). Operator + weapon
  // look swaps go through live preview methods — no world rebuild.
  const sessionWorld=kind==='campaign'
    ?(CAMPAIGN.find(c=>c.id===chapterId)?.arena??'clock')
    :kind==='mp'?(mp.session?.worldId??mpWorld)
    :kind==='br'&&localArena?localArena:save.arena;
  const sessionKey=`${kind}:${sessionWorld}:${chapterId}:${runId}`;
  useEffect(()=>{
    if(!canvasRef.current)return;
    const s=saveRef.current,st=stateRef.current;
    const game=new Game(canvasRef.current,{
      worldId:sessionWorld,operatorId:s.equippedSkin,
      worldxRuntime:worldxRuntime&&Number((worldxRuntime as {level?:{chapter?:number}}).level?.chapter)===chapterId?worldxRuntime:undefined,
      skinId:s.equippedAvatarSkin[s.equippedSkin]??defaultSkinId(s.equippedSkin),
      weaponLookId:s.equippedWeaponLook,kind:st.kind,
      loadout:s.loadout,seenPrompts:s.seenPrompts,relics:s.relics,
      onRelicGranted:id=>setSave(prev=>prev.relics.includes(id)?prev
        :{...prev,relics:[...prev.relics,id]}),
      signatureUpgrades:s.signatureUpgrades[s.equippedSkin]??[null,null,null],
      onPromptSeen:id=>setSave(prev=>prev.seenPrompts.includes(id)?prev
        :{...prev,seenPrompts:[...prev.seenPrompts,id]}),
      chapterId,abilityId:resolveSignaturePower(st.kind,s.equippedSkin,s.brPowerId,s.owned).id,difficulty:s.difficulty,
      reducedFlash:s.reducedFlash,reducedMotion:s.reducedMotion,
      onHud:setHud,onCampaignComplete:r=>completeRef.current(r),
      onGrenadeFound:id=>setSave(prev=>{const g=findGrenade(normalizeGrenadeSave(prev.grenades),id).save;
        return{...prev,grenades:g,grenadeMod:g.equipped,
          loadout:{...prev.loadout,grenadeId:g.equipped}}}),
      onWaveClear:(wave,reward)=>setSave(prev=>({...prev,
        coins:prev.coins+reward,bestWave:Math.max(prev.bestWave,wave)})),
      onBrComplete:r=>setSave(prev=>({...prev,coins:prev.coins+r.coins,
        totalKills:prev.totalKills+r.kills})),
      demo:{enabled:demoPrefsRef.current.enabled,
        speed:demoPrefsRef.current.speed,
        camera:demoPrefsRef.current.camera},
      onDemoChange:d=>patchDemo({enabled:d.enabled,speed:d.speed,
        camera:d.camera}),
      mp:st.kind==='mp'||(st.kind==='campaign'
        &&mpRef.current?.session?.mode==='campaign')
        ?mpRef.current??undefined:undefined});
    gameRef.current=game;
    game.setMode(st.playing?'play':'menu',st.kind);
    game.previewOperator(st.previewOp,
      s.equippedAvatarSkin[st.previewOp]??defaultSkinId(st.previewOp));
    if(st.previewLook)game.previewWeaponLook(st.previewLook);
    return()=>{game.dispose();if(gameRef.current===game)gameRef.current=null};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[sessionKey,worldxRuntime]);
  useEffect(()=>{gameRef.current?.setMode(playing?'play':'menu',kind)},[playing,kind]);
   useEffect(()=>{gameRef.current?.setOverlay(playing&&paused,kind)},[playing,paused,kind]);
  useEffect(()=>{if(playing)audio.duck(paused?0.35:1,paused?9999:0.01,0.4)},[paused,playing]);
  // Menu backdrop framing + live previews (hover/focus swaps the hero and
  // weapon meshes; equip persists to save and re-skins the viewmodel).
  useEffect(()=>{
    if(playing)return;
    gameRef.current?.setPreviewFocus(
      tab==='loadout'?'operator':tab==='store'?'weapon':'orbit');
  },[tab,playing,sessionKey]);
  useEffect(()=>{if(!playing)gameRef.current?.previewOperator(previewOp,
      save.equippedAvatarSkin[previewOp]??defaultSkinId(previewOp))},
    [previewOp,playing,sessionKey,save.equippedAvatarSkin]);
  useEffect(()=>{
    if(!playing)gameRef.current?.previewWeaponLook(previewLook??WEAPONS[0]!.id);
  },[previewLook,playing,sessionKey]);

  // PLAY / Resume run inside the click gesture so pointer lock can engage.
  const start=(k:SessionKind,chapter=chapterId,arenaOverride?:string)=>{
    setLocalArena(arenaOverride??null);
    audio.start();audio.setVolume(saveRef.current.audioVolume);
    audio.setMuted(saveRef.current.muted);audio.setIntensity(k==='campaign'?0.7:0.9);
    audio.setMusicMode(musicModeForKind(k));
    setChapterId(chapter);
    setWonderlandLoading(k==='campaign'&&chapter===4);
    setCompletion(null);setKind(k);setPaused(false);setRearrange(false);
    setShowOnline(false);setShowControls(false);
    setRunId(id=>id+1);setPlaying(true);
    input.setOverlayOpen(false);input.setGameplayActive(true);
    // Any fine pointer (mouse/trackpad/pen) → pointer lock, even on a
    // touchscreen PC and even if touch was used earlier. Pure-touch
    // devices skip it and use the virtual pad + drag-look.
    if(!demoPrefsRef.current.enabled&&(hasFinePointer()||device==='keyboard'))input.requestAim();
  };
  const quickPlay=()=>arenaUnlocked?start('br')
    :start('campaign',next?.id??1);
  const resume=(gesture=false)=>{
    setPaused(false);setRearrange(false);
    input.setOverlayOpen(false);gameRef.current?.setOverlay(false,kind);
    if(device==='keyboard'||(gesture&&hasFinePointer()))input.requestAim();
  };
  const exitToMenu=()=>{
    audio.setMusicMode('menu');
    setCompletion(null);setPaused(false);setRearrange(false);setPlaying(false);
    // menu backdrop stays the current/recent level world (0.24)
    setPreviewOp(saveRef.current.equippedSkin);
    setPreviewLook(saveRef.current.equippedWeaponLook);
    input.setOverlayOpen(false);input.setGameplayActive(false);
  };
  const openOnline=(e:React.SyntheticEvent)=>{
    onlineReturnFocusRef.current=e.currentTarget as HTMLElement;
    setShowOnline(true);
  };
  const closeOnline=()=>{
    setShowOnline(false);
    onlineReturnFocusRef.current?.focus?.();
  };
  useEffect(()=>{if(showOnline)onlineCloseRef.current?.focus()},[showOnline]);
  // Pre-warm the room server the moment the lobby opens: free hosts
  // sleep when idle and wake slower than CREATE's 6s timeout, so the
  // wake overlaps reading/typing. Re-prewarm (debounced, no per-
  // keystroke spam) if the server address is edited while open.
  // Best-effort only — prewarmMpServer never throws or blocks.
  const onlineWasOpenRef=useRef(false);
  useEffect(()=>{
    const justOpened=showOnline&&!onlineWasOpenRef.current;
    onlineWasOpenRef.current=showOnline;
    if(!showOnline)return;
    if(justOpened){prewarmMpServer(mpServer);return}
    const t=setTimeout(()=>prewarmMpServer(mpServer),800);
    return()=>clearTimeout(t);
  },[showOnline,mpServer]);
  // Each menu tab starts at its top; the panel itself is the scroller.
  useEffect(()=>{panelRef.current?.scrollTo({top:0})},[tab]);
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&showOnline){closeOnline();return}
      if(e.key==='Escape'&&showControls){setShowControls(false);return}
      // Never steal keys from form fields (online name/code/server) or
      // fire menu shortcuts while a modal is up.
      const t=e.target as HTMLElement|null;
      if(showOnline||showControls||(t&&(t.tagName==='INPUT'||
        t.tagName==='SELECT'||t.tagName==='TEXTAREA'||t.isContentEditable)))
        return;
      if(!playing&&e.key>='1'&&e.key<='4')setTab(MENU_TABS[Number(e.key)-1]!.id);
      if(e.key==='Enter'&&tab==='play'&&!playing)quickPlay();
    };
    addEventListener('keydown',onKey); return()=>removeEventListener('keydown',onKey);
  });

  // External controller: FULL menu/pause/settings navigation (0.15.6).
  // A select/toggle, B back, LB/RB tabs, D-pad/stick spatial focus,
  // left/right adjusts sliders + selects, Menu pauses/resumes (via
  // InputManager pause request), focus trapped in open overlays and
  // always visible (button:focus-visible ring). rAF poll, pad edges only.
  useEffect(()=>{
    let raf=0;
    const overlayRoot=()=>document.querySelector<HTMLElement>(
      '.pause-overlay .pause-panel,.online-panel,.rearrange-bar');
    const focusables=()=>{
      const root=overlayRoot()??document;
      return [...root.querySelectorAll<HTMLElement>(
        'button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]')]
        .filter(el=>el.offsetParent!==null||el===document.activeElement);
    };
    const moveFocus=(dx:number,dy:number)=>{
      const els=focusables();if(!els.length)return;
      const cur=document.activeElement as HTMLElement;
      const i=els.indexOf(cur);
      if(i<0){(els.find(e=>e.tagName==='BUTTON')??els[0])!.focus();return}
      // Sliders/selects: left/right adjusts instead of moving focus.
      if(dx&&cur instanceof HTMLInputElement&&cur.type==='range'){
        const step=Number(cur.step||1)*dx;
        cur.value=String(Math.min(Number(cur.max),
          Math.max(Number(cur.min),Number(cur.value)+step)));
        cur.dispatchEvent(new Event('input',{bubbles:true}));
        cur.dispatchEvent(new Event('change',{bubbles:true}));return}
      if(dx&&cur instanceof HTMLSelectElement){
        cur.selectedIndex=Math.min(cur.options.length-1,
          Math.max(0,cur.selectedIndex+dx));
        cur.dispatchEvent(new Event('change',{bubbles:true}));return}
      const r=cur.getBoundingClientRect();
      const cx=r.left+r.width/2,cy=r.top+r.height/2;
      let best:HTMLElement|null=null,bestScore=1e18;
      for(const el of els){if(el===cur)continue;
        const q=el.getBoundingClientRect();
        const vx=q.left+q.width/2-cx,vy=q.top+q.height/2-cy;
        if(dx&&Math.sign(vx)!==dx)continue;
        if(dy&&Math.sign(vy)!==dy)continue;
        const score=Math.abs(dx?vx:vy)+Math.abs(dx?vy:vx)*3;
        if(score<bestScore){bestScore=score;best=el}}
      const next=best??els[(i+(dx||dy)+els.length)%els.length]!;
      next.focus();next.scrollIntoView({block:'nearest'});
    };
    const loop=()=>{
      raf=requestAnimationFrame(loop);
      const{pressed,dir}=input.pollMenuPad();
      if(!pressed.size&&!dir.x&&!dir.y)return;
      if(hud?.cinematic&&playing&&(pressed.has(0)||pressed.has(1)||pressed.has(9))){
        gameRef.current?.skipCinematic();return}
      if(playing&&!paused&&!rearrange&&!completion)return;
      if(showControls&&(pressed.has(1)||pressed.has(9))){setShowControls(false);return}
      if(showOnline&&(pressed.has(1)||pressed.has(9))){closeOnline();return}
      if(paused&&(pressed.has(4)||pressed.has(5))){
        setPauseSection(nextPauseSection(pauseSection,pressed));return}
      if(!playing&&(pressed.has(4)||pressed.has(5))){
        const i=MENU_TABS.findIndex(t=>t.id===tab);
        const n=(i+(pressed.has(5)?1:-1)+MENU_TABS.length)%MENU_TABS.length;
        selectTab(MENU_TABS[n]!.id);
        requestAnimationFrame(()=>focusables()
          .find(e=>e.classList.contains('mtab')&&e.classList.contains('on'))?.focus());
        return}
      if(dir.x||dir.y)moveFocus(dir.x,dir.y);
      if(pressed.has(0)){const el=document.activeElement as HTMLElement;
        if(el instanceof HTMLInputElement&&el.type==='checkbox')el.click();
        else if(el&&el.tagName==='BUTTON')el.click();
        else if(!playing&&tab==='play')quickPlay();
        else if(!focusables().includes(el))moveFocus(0,1)}
      if(pressed.has(1)){ // B = back everywhere
        if(rearrange)setRearrange(false);
        else if(paused){const b=pauseBack(pauseSection);if(b==='resume')resume();else setPauseSection(b)}
        else if(!playing&&tab!=='play')selectTab('play');}
    };
    raf=requestAnimationFrame(loop);
    return()=>cancelAnimationFrame(raf);
  });
  // Esc / P / gamepad Start / pointer-lock Esc / tab-hidden all land here.
  useEffect(()=>input.onPauseRequest(()=>{
    if(!playing||completion)return;
    if(rearrange){setRearrange(false);return}
    if(paused)resume();else setPaused(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }),[playing,paused,rearrange,device,kind,completion]);

  const patchSettings=(patch:Partial<ControlSettings>)=>input.updateSettings(patch);
  // DEMO hotkeys: T toggle/resume, Y speed 1/2/4x, V camera.
  useEffect(()=>{
    if(!playing)return;
    const onKey=(e:KeyboardEvent)=>{
      const t=e.target as HTMLElement|null;
      if(t&&(t.tagName==='INPUT'||t.tagName==='SELECT'
        ||t.tagName==='TEXTAREA'||t.isContentEditable))return;
      if(e.repeat)return;
      if(e.code==='KeyT')toggleDemo();
      else if(e.code==='KeyY')gameRef.current?.cycleDemoSpeed();
      else if(e.code==='KeyV')gameRef.current?.setDemoCamera(
        demoPrefsRef.current.camera==='follow'?'cinematic':'follow');
    };
    addEventListener('keydown',onKey);
    return()=>removeEventListener('keydown',onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[playing,hud?.demo?.takeover]);
  const claim=(id:string)=>setSave(s=>({...s,owned:[...new Set([...s.owned,id])]}));
  const equipSkin=(id:string)=>{ // equip AVATAR (legacy name)
    setSave(s=>({...s,equippedSkin:id,loadout:normalizeLoadout(s.loadout,id,undefined,s.owned),owned:[...new Set([...s.owned,id])]}));
    setPreviewOp(id);
    gameRef.current?.setOperator(id,
      saveRef.current.equippedAvatarSkin[id]??defaultSkinId(id));
  };
  /** 0.16.2 ownership: Base Free (promo top 7) owned; Unlockable bought with coins;
   *  Limited claimed free. Returns true if now owned+equipped. */
  const buyOrEquipAvatar=(id:string)=>{
    const a=avatarById(id),cur=saveRef.current;
    const owned=cur.owned.includes(id)||a.availability!=='unlockable';
    const cost=effectiveCoinCost(a.coins); // 0 while testing-free
    if(!owned&&cur.coins<cost)return false;
    // One atomic update: purchase + equip can never overwrite each other.
    setSave(s=>({...s,coins:owned?s.coins:s.coins-cost,
      owned:[...new Set([...s.owned,id])],equippedSkin:id,
      loadout:normalizeLoadout(s.loadout,id,undefined,s.owned)}));
    setPreviewOp(id);setEquipNotice(id==='mila'
      ?'✓ EQUIPPED — Spunky Mila 💗 GOD MODE: hits tickle, 2-hit Heart-X, 3 plushies [X], unlimited ammo/grenades.'
      :`✓ EQUIPPED — ${a.name}. This is who you will play.`);
    gameRef.current?.setOperator(id,cur.equippedAvatarSkin[id]??defaultSkinId(id));
    return true;
  };
  const signatureMod=(tier:number,modId:string)=>setSave(s=>{
    const av=s.equippedSkin;
    const cur=s.signatureUpgrades[av]??[null,null,null];
    const owned=signatureTierOwned(cur);
    if(tier<=owned){ // switch owned mod free
      const next=[...cur];next[tier-1]=modId;
      return{...s,signatureUpgrades:{...s.signatureUpgrades,[av]:next}};}
    const cost=effectiveCoinCost(SIGNATURE_UPGRADE_TIERS[tier-1]!.costCoins);
    if(tier!==owned+1||s.coins<cost)return s;
    const next=[...cur];next[tier-1]=modId;
    return{...s,coins:s.coins-cost,
      signatureUpgrades:{...s.signatureUpgrades,[av]:next}};
  });
  /** Equip a skin through the owned system: free skins claim on
   *  equip; priced skins buy with coins first (never equip unowned). */
  const equipAvatarSkin=(avatarId:string,skinId:string)=>{
    const sk=skinById(skinId);if(!sk||sk.avatarId!==avatarId)return;
    const cur=saveRef.current;
    const cost=effectiveCoinCost(sk.coins); // 0 while testing-free
    if(!cur.owned.includes(skinId)&&cost>0&&cur.coins<cost)return;
    setSave(s=>{
      const owned=s.owned.includes(skinId);
      if(!owned&&cost>0&&s.coins<cost)return s;
      return{...s,coins:owned?s.coins:s.coins-cost,
        owned:owned?s.owned:[...s.owned,skinId],
        equippedAvatarSkin:{...s.equippedAvatarSkin,[avatarId]:skinId}};});
    setPreviewOp(avatarId);setEquipNotice(`✓ SKIN EQUIPPED — ${sk.name} on ${avatarById(avatarId).name}.`);
    gameRef.current?.previewOperator(avatarId,skinId);
    if(avatarId===cur.equippedSkin)
      gameRef.current?.setOperator(avatarId,skinId);
  };
  const equippedSkinOf=(avatarId:string)=>
    skinById(save.equippedAvatarSkin[avatarId]??defaultSkinId(avatarId));
  const equipLook=(id:string|null)=>{
    const lk=id?weaponLookById(id):undefined;
    if(lk&&weaponById(lk.weaponId).limited
      &&!limitedWeaponUnlocked(lk.weaponId,saveRef.current.owned)){
      unlockLimitedWeapon(lk.weaponId);return;}
    setSave(s=>({...s,equippedWeaponLook:id,
      owned:id?[...new Set([...s.owned,id])]:s.owned}));
    setPreviewLook(id);gameRef.current?.setWeaponLook(id);
  };
  /** Limited weapons: locked in loadout until unlocked here
   *  (STORE -> LIMITED). Unlock costs the look's coin price and
   *  records weapon id + look id in owned; then equip [2]. */
  const unlockLimitedWeapon=(weaponId:string,equip=false)=>{
    const look=WEAPON_LOOKS.find(l=>l.weaponId===weaponId);
    const cost=effectiveCoinCost(look?.coins??2400),cur=saveRef.current;
    if(limitedWeaponUnlocked(weaponId,cur.owned)){
      if(equip)setSave(s=>({...s,loadout:normalizeLoadout(
        {...s.loadout,secondaryId:weaponId},s.equippedSkin,
        undefined,s.owned)}));
      return;}
    if(cur.coins<cost)return;
    setSave(s=>{const owned=[...new Set([...s.owned,weaponId,
      ...(look?[look.id]:[])])];
      return{...s,coins:s.coins-cost,owned,
        loadout:equip?normalizeLoadout(
          {...s.loadout,secondaryId:weaponId},s.equippedSkin,
          undefined,owned):s.loadout};});
    setEquipNotice(`⏳ UNLOCKED — ${weaponById(weaponId).name}`
      +(equip?' equipped as second weapon [2].':'. Equip it in LOADOUT.'));};
  /** Equip an owned grenade type, or buy+equip it with coins
   *  (purchaseGrenadeItem is the pure helper from weapons/grenades). */
  const equipGrenadeMod=(rawId:string)=>setSave(s=>{
    const id=canonicalGrenadeId(rawId);
    const grenades=normalizeGrenadeSave(s.grenades);
    if(grenades.owned.includes(id))
      return{...s,grenadeMod:id,grenades:{...grenades,equipped:id},
        loadout:normalizeLoadout({...s.loadout,grenadeId:id},
          s.equippedSkin,grenades.owned,s.owned)};
    const r=purchaseGrenadeItem(s.coins,grenades,id);
    return r.ok?{...s,coins:r.coins,grenades:r.save,
      grenadeMod:r.save.equipped,
      loadout:normalizeLoadout({...s.loadout,grenadeId:r.save.equipped},
        s.equippedSkin,r.save.owned,s.owned)}:s;});
  const claimEverything=()=>setSave(s=>({...s,pass:true,
    grenades:{...normalizeGrenadeSave(s.grenades),
      owned:GRENADES.map(g=>g.id)},
    owned:[...new Set([
    ...s.owned,...AVATARS.map(o=>o.id),...AVATAR_SKINS.map(x=>x.id),...ABILITIES.map(a=>a.id),
    ...WEAPON_LOOKS.map(l=>l.id),...LIMITED_WEAPONS.map(w=>w.id),...STORE.banners.map(i=>i.id),
    ...STORE.bundles.map(i=>i.id),...STORE.shardPacks.map(i=>i.id)])]}));
  const selectTab=(t:MenuTab)=>{
    setTab(t);
    setPreviewOp(save.equippedSkin);
    setPreviewLook(save.equippedWeaponLook);
    gameRef.current?.previewOperator(save.equippedSkin,
      save.equippedAvatarSkin[save.equippedSkin]??defaultSkinId(save.equippedSkin));
    if(save.equippedWeaponLook)
      gameRef.current?.previewWeaponLook(save.equippedWeaponLook);
  };
  const previewOpData=operatorById(previewOp);
  const previewLookData=previewLook?weaponLookById(previewLook):undefined;

  return(<div className="shell" onPointerDown={e=>{
      // Device follows the input actually used: mouse/pen reclaims
      // keyboard mode; touch only counts per noteTouch()'s rule (a menu
      // tap on a touchscreen PC changes nothing).
      if(e.pointerType==='touch')input.noteTouch();
      else if(e.pointerType==='mouse'||e.pointerType==='pen')input.noteMouse();
    }}>
    <canvas ref={canvasRef} className="game-canvas"/>
    {!playing&&(<>
    <header className="topbar">
      <div className="brand">✕ DREAMFALL</div>
      <nav>{MENU_TABS.map(t=>(
        <button key={t.id} className={tab===t.id?'mtab on':'mtab'}
          onClick={()=>selectTab(t.id)}>{t.label}</button>))}
      </nav>
      <button className="online-btn" onClick={openOnline} aria-haspopup="dialog">
        🌐 ONLINE{mp.session&&(mp.status==='connected'||mp.status==='local')
          ?` · ${mp.session.code}${mp.status==='local'?' (local)':''}`
          :mp.status==='connecting'&&mp.session?` · ${mp.session.code}…`
          :mp.status==='connecting'?' · …':''}</button>
      <button className="mtab controls-btn" onClick={()=>setShowControls(true)}>
        🎮 CONTROLS</button>
      <div className="wallet">
        <span className="chip" style={{borderColor:op.accent}}>{op.name.split('—')[0]} · LV {playerLevel(save)}</span>
        <span className="pill coins">● {save.coins.toLocaleString()}</span>
        <span className="pill shards">◆ {save.shards.toLocaleString()}</span>
        <span className="chip">{STORE.banners.find(b=>b.id===save.equippedBanner)?.icon} {STORE.banners.find(b=>b.id===save.equippedBanner)?.name.replace('Banner — ','')}</span>
      </div>
    </header>
    <main className="panel" ref={panelRef} tabIndex={0}
      aria-label={`${tab} menu — scrollable`} onKeyDown={scrollKeys}>
      {tab==='play'&&(<section>
        <div className="kicker">{arenaUnlocked
          ?`${save.arena.toUpperCase()} · BATTLE ROYALE · BOT LOBBY`
          :'CHAPTER 1 · GEARHEART RUN · ~2 MIN'}</div>
        <h1>DREAMFALL<br/>{arenaUnlocked?'ARENA':'CAMPAIGN'}</h1>
        <div className="menu-viewer" aria-label="Equipped avatar and weapon">
          {(()=>{const ref=skinModelRef(equippedSkinOf(op.id)?.id);
            return ref
              ?<AssetPreview category="skin" id={ref.id} height={300}
                  accent={op.accent} companionWeaponId={save.loadout.primaryId}/>
              :<AssetPreview category="operator" id={op.id} height={300}
                  accent={op.accent} companionWeaponId={save.loadout.primaryId}/>})()}
          <small>{op.name} · {WEAPONS.find(w=>w.id===save.loadout.primaryId)?.name}</small>
        </div>
        <p className="tag">Wake up winning. <b>120 BPM — the beat is a weapon.</b></p>
        {arenaUnlocked?(<>
          <button className="tile big" onClick={()=>start('br')}><b>▶ QUICK PLAY — BATTLE ROYALE ● READY</b>
            <small>12 dreamers, player-avatar bots fight each other + you · shrinking dream ring · last dreamer standing · {WORLDS.find(w=>w.id===save.arena)?.name} · offline bots — or tap 🌐 ONLINE for a private room</small></button>
          <button className="tile" onClick={()=>start('practice')}><b>🎯 PRACTICE — ARENA WAVES</b>
            <small>Offline wave training · best wave {save.bestWave} · pick any world below first — all arenas unlocked free</small></button>
        </>):(<>
          <button className="tile big" onClick={()=>start('campaign')}>
            <b>▶ QUICK PLAY — CHAPTER 1: GEARHEART RUN</b>
            <small>Linear A → B through Clockwork Tower · ~2 min · clear it to unlock the Clock arena</small></button>
          <button className="tile" disabled><b>🔒 BATTLE ROYALE — LOCKED</b>
            <small>Complete Chapter 1 first — the arena is earned, dreamer.</small></button>
        </>)}
        <button className="tile" onClick={()=>start('campaign',next?.id??1)}>
          <b>🏰 CAMPAIGN — {next?`CHAPTER ${next.id}: ${next.title.toUpperCase()}`:'ALL 6 COMPLETE — REPLAY'}</b>
          <small>{next?`${next.sub} · ${next.goal.label}`
            :'Replay any chapter from the Campaign tab for faster times'}</small></button>
        <button className="tile" onClick={toggleDemo}
          aria-pressed={demoPrefs.enabled}>
          <b>▶ DEMO MODE — {demoPrefs.enabled?'ON':'OFF'}</b>
          <small>{demoPrefs.enabled
            ?'Pilot plays for you (god mode, objective-aware). Any input = instant takeover. [T] toggle · [Y] 1×/2×/4× · [V] cinematic camera. Demo runs pay no coins/stars.'
            :'Watch the pilot play the campaign hands-free — attract/tour/testing. Toggle here, in pause, or [T] in game.'}</small></button>
        <h3 className="section-head">👑 BATTLE ROYALE — PICK YOUR ARENA</h3>
        <p className="sub">Tap a map to select it, ▶ to drop straight in.
          12 dreamers, player-avatar bots, shrinking dream ring — last
          dreamer standing. {ALL_MAPS_UNLOCKED_FREE
            ?'All 6 arenas unlocked free for now.':'Clear a chapter to unlock its arena.'}</p>
        <MapGrid label="Battle Royale arena select">
          {[...WORLDS].sort((a,b)=>a.unlock.byChapter-b.unlock.byChapter).map(w=>{
            const unlocked=isArenaUnlocked(w.id,completed);
            const unlock=ARENA_UNLOCKS.find(a=>a.arena===w.id);
            return(<MapCard key={w.id} world={w}
              kicker={`ARENA ${w.unlock.byChapter} · BATTLE ROYALE`}
              title={w.name.toUpperCase()}
              desc={unlocked?w.tagline
                :`Clear Chapter ${unlock?.byChapter} to unlock this arena.`}
              chips={['👥 12','◎ ring',`⚑ ${w.landmark}`]}
              badge={unlocked?undefined:'🔒 LOCKED'}
              selected={unlocked&&save.arena===w.id} locked={!unlocked}
              actionLabel={unlocked?'▶ PLAY':'🏰 CAMPAIGN'}
              onSelect={()=>unlocked?setSave(prev=>({...prev,arena:w.id}))
                :selectTab('campaign')}
              onAction={()=>{if(!unlocked){selectTab('campaign');return}
                setSave(prev=>({...prev,arena:w.id}));start('br',chapterId,w.id)}}/>)})}
        </MapGrid>
        <button className="play-btn" onClick={quickPlay}>
          {arenaUnlocked?'PLAY':'PLAY CHAPTER 1'}</button>
        <button className="tile" onClick={()=>selectTab('loadout')}><b>🎒 LOADOUT — {op.name}</b><small>Change character, weapons, grenade mod and BR power in the LOADOUT tab. Nothing to pick here before a match.</small></button>
        <div className="loadout">LOADOUT · {op.name}
          {' · '}{WEAPONS.find(w=>w.id===save.loadout.primaryId)?.name} [1]
          {' · '}{WEAPONS.find(w=>w.id===save.loadout.secondaryId)?.name} [2]
          {' · '}NIGHTMARE SWORD [3]
          {equippedLook?` · ${equippedLook.name}`:' · Stock weapon'}
          {' · '}{grenadeModById(save.grenadeMod).icon} {grenadeModById(save.grenadeMod).name} [G]
          {' · '}{signaturePowerForAvatar(save.equippedSkin).name} [X] campaign · BR: {resolveSignaturePower('br',save.equippedSkin,save.brPowerId,save.owned).name}</div>
        <p className="sub">{ALL_MAPS_UNLOCKED_FREE
          ?'All 6 campaign chapters + all 6 rumble arenas unlocked free for now — jump straight to Wonderland/Alice, no sign-in, no play-through. BR bots fight each other; waves = Practice. Private-room online via the 🌐 ONLINE button up top: website + PC together, bots fill.'
          :anyArenaUnlocked
          ?'6 chapters, 6 arenas — each chapter unlocks its arena, incl. Wonderland castle. BR bots fight each other; waves = Practice. Private-room online via the 🌐 ONLINE button up top: website + PC together, bots fill.'
          :'First dream first: run Gearheart Run — a linear A→B mission through its own Clockwork map, ending holding the tower door — and the Clock arena unlocks for Battle Royale. Progress saves on this device.'}</p>
        <button className="tile online-tile" onClick={openOnline}
          aria-haspopup="dialog">
          <b>🌐 ONLINE — PRIVATE ROOM{mp.session&&(mp.status==='connected'||mp.status==='local')
            ?` · ROOM ${mp.session.code} ${mp.status==='local'?'LOCAL':'READY'}`:' (WEBSITE + PC)'}</b>
          <small>{mp.session&&mp.status==='local'
            ?'Code generated on this device — no room server reachable yet, drop in vs bots or retry'
            :mp.status==='connected'&&mp.session
            ?'Tap to open the lobby and drop in — bots fill empty slots'
            :'Create a room, share the 6-letter code, friend joins from the website or the PC exe · bots fill empty slots'}</small>
        </button>
      </section>)}
      {tab==='campaign'&&(<section><h2>CAMPAIGN — 6 CHAPTERS</h2>
        <div className="menu-viewer" aria-label="Equipped avatar and weapon">
          {(()=>{const ref=skinModelRef(equippedSkinOf(op.id)?.id);
            return ref
              ?<AssetPreview category="skin" id={ref.id} height={300}
                  accent={op.accent} companionWeaponId={save.loadout.primaryId}/>
              :<AssetPreview category="operator" id={op.id} height={300}
                  accent={op.accent} companionWeaponId={save.loadout.primaryId}/>})()}
          <small>{op.name} · {WEAPONS.find(w=>w.id===save.loadout.primaryId)?.name}</small>
        </div>

        <div className="worldx-runtime-import">
          <input ref={worldxRuntimeInputRef} type="file" accept=".json,application/json" hidden
            onChange={event=>{importWorldXRuntimeFile(event.currentTarget.files?.[0]);event.currentTarget.value=''}}/>
          <div><b>WORLD.X LEVEL OVERRIDE</b><small>{worldxRuntime!==undefined&&worldxRuntime!==null?'Loaded: '+(worldxRuntimeName||'WORLD.X runtime')+' · Chapter '+Number((worldxRuntime as {level:{chapter:number}}).level.chapter):'Import an authored WORLD.X runtime JSON to play its edited level, geometry and encounters.'}</small></div>
          <button onClick={()=>worldxRuntimeInputRef.current?.click()}>IMPORT JSON</button>
          {worldxRuntime!==undefined&&<button onClick={clearWorldXRuntime}>CLEAR</button>}
        </div>
        <p className="sub">EGO runs tactics · leXy runs comms · {ALL_MAPS_UNLOCKED_FREE
          ?'all chapters unlocked free for now — play in any order'
          :'each chapter unlocks its arena layer'}</p>
        <MapGrid label="Campaign chapter select">
        {CAMPAIGN.map(c=>{
          const done=completed.includes(c.id);
          const playable=isChapterUnlocked(c.id,save.campaign.unlocked);
          const stars=save.campaign.stars[String(c.id)]??0;
          const w=worldById(c.arena);
          const sections=linearLevelByChapter(c.id)?.sections.length??4;
          return(<MapCard key={c.id} world={w}
            kicker={`CHAPTER ${c.id} · LINEAR A → B`}
            title={c.title.toUpperCase()}
            desc={playable?c.goal.label
              :`Locked — clear Chapter ${c.id-1} to open this layer.`}
            chips={[`⏱ par ${formatClock(c.parTimeSec)}`,`● ${c.reward}`,
              `🔓 ${linearLevelByChapter(c.id)?.schematic.unlockable.name??''}`,
              `🗺 ${sections} stops`,
              stars?`${'★'.repeat(stars)}${'☆'.repeat(3-stars)}`:'☆☆☆']}
            badge={done?'✓ COMPLETE':next?.id===c.id?'▶ UP NEXT':undefined}
            selected={selectedChapter===c.id} locked={!playable}
            actionLabel={playable?(done?'↻ REPLAY':'▶ PLAY'):'🔒 LOCKED'}
            onSelect={()=>setSelectedChapter(c.id)}
            onAction={()=>{if(playable)start('campaign',c.id)}}
            route={<RouteDiagram chapter={c.id}/>}/>)})}
        </MapGrid>
        {(()=>{const c=CAMPAIGN.find(x=>x.id===selectedChapter)??CAMPAIGN[0]!;
          const playable=isChapterUnlocked(c.id,save.campaign.unlocked);
          return(<div className="map-detail" aria-live="polite">
            <div>
              <b>CHAPTER {c.id} — {c.title}</b>
              <small>{c.sub}</small>
              <small>🎯 {c.goal.label} · Reward ● {c.reward}
                {c.unlocks.note?` · ${c.unlocks.note}`:''}</small>
              <small>{c.lines[0]![0]}: “{c.lines[0]![1]}”</small>
              {linearLevelByChapter(c.id)&&<small className="route-stops">
                🗺 {linearLevelByChapter(c.id)!.schematic.sections.map(sec=>
                  `${sec.id} ${sec.name}`).join(' → ')}</small>}
              {linearLevelByChapter(c.id)&&<small>
                ☠ Boss: {linearLevelByChapter(c.id)!.schematic.boss.name}
                {' · '}🔓 Unlockable: {linearLevelByChapter(c.id)!.schematic.unlockable.name}
                {save.relics.includes(linearLevelByChapter(c.id)!.schematic.unlockable.id)
                  ?' (owned)':' — SEC-2 shrine: '
                    +linearLevelByChapter(c.id)!.schematic.unlockable.grant.label}
                {' · '}{linearLevelByChapter(c.id)!.schematic.unlockable.effect}
                {' · '}Requires: {linearLevelByChapter(c.id)!.schematic.unlockable.grant.require}
                {' '}Fallback: {linearLevelByChapter(c.id)!.schematic.unlockable.grant.fallback}</small>}
            </div>
            <button className="play-btn" disabled={!playable}
              onClick={()=>start('campaign',c.id)}>
              {playable?(completed.includes(c.id)?'↻ REPLAY CHAPTER':'▶ PLAY CHAPTER')
                :'🔒 LOCKED'}</button>
          </div>)})()}
        <p className="sub">The Alice thread: Gearheart Run (steal the key) → Codefall Run
          (her voice in the signal) → Rootway (follow her trail) → Down the Rabbit Hole
          (rescue her from the Red Queen) → Loom of Echoes (re-weave her thread)
          → The Black Door (untie the lock). All six chapters are linear A→B
          missions built around a monumental mid-level section (8:00 par, SEC-1→SEC-4 schematic flow);
          {ALL_MAPS_UNLOCKED_FREE
            ?'Every chapter and arena is unlocked free for now.'
            :'Every chapter unlocks its own BR arena.'}</p>
      </section>)}
      {tab==='loadout'&&(<section><h2>LOADOUT — EVERYTHING YOU OWN + EQUIP</h2>
        <p className="sub">Avatar ≠ skin. Three sections: BASE FREE (the
          promo top 7 — Mischief, Gearbound, Hex, xFactor, Wanderer,
          Rockfall, NeonKeys — owned from the start), UNLOCKABLE
          ({TESTING_ALL_FREE_UNLOCK?'free for testing — click to unlock':'in-game coins'}), LIMITED TIME (Alice, Card Knight
          — Shadow Spade, Chris). Skins belong to one avatar and change
          its look; Alice's Dark Mirror is the only extra version.</p>
        <div className="loadout-slots">
          <div className="slot-card" style={{borderColor:op.accent}}><small>AVATAR</small>
            <b>{op.name}</b><small>skin: {equippedSkinOf(op.id)?.name}</small></div>
          <div className="slot-card"><small>SIGNATURE [1] ✦</small>
            <b>{applySkinAttackModifier(weaponById(save.loadout.primaryId),save.equippedAvatarSkin[save.equippedSkin]??defaultSkinId(save.equippedSkin)).name}</b>
            <small>{equippedLook?equippedLook.name:'stock finish'}</small></div>
          <div className="slot-card"><small>SECOND WEAPON [2]</small>
            <b>{WEAPONS.find(w=>w.id===save.loadout.secondaryId)?.name}</b>
            <small>swap in game</small></div>
          <div className="slot-card"><small>MELEE [3]</small><b>NIGHTMARE SWORD</b>
            <small>always carried</small></div>
          <div className="slot-card"><small>SIGNATURE POWER [X]</small>
            <b>{signaturePowerForAvatar(op.id).icon} {signaturePowerForAvatar(op.id).name}</b>
            <small>campaign: always {op.name.split('—')[0]!.trim()}'s · BR choice in POWER tab</small></div>
          <div className="slot-card" style={{borderColor:grenadeModById(save.grenadeMod).accent}}>
            <small>GRENADE MOD [G]</small>
            <b>{grenadeModById(save.grenadeMod).icon} {grenadeModById(save.grenadeMod).name}</b>
            <small>{grenadeModById(save.grenadeMod).tagline}</small></div>
          <div className="slot-card"><small>BANNER</small>
            <b>{STORE.banners.find(b=>b.id===save.equippedBanner)?.name}</b>
            <small>store → banners</small></div>
        </div>
        <nav className="loadout-navbar" aria-label="Loadout sections">
          {([['characters','👤 CHARACTERS'],['weapons','🔫 WEAPONS'],['grenades','💣 GRENADES'],['power','✦ POWER']] as const).map(([id,label])=>(
            <button key={id} aria-pressed={loadoutPanel===id}
              className={loadoutPanel===id?'sel':''}
              onClick={()=>setLoadoutPanel(id)}>{label}</button>))}
        </nav>
        {equipNotice&&<p className="equip-notice" role="status">{equipNotice}</p>}
        <p className="equip-truth">✓ EQUIPPED CHARACTER: <b>{op.name}</b>
          {' · '}skin: {equippedSkinOf(op.id)?.name}
          {previewOp!==save.equippedSkin&&<> · 👀 PREVIEWING {previewOpData.name} — <b>not equipped</b> until you tap CONFIRM EQUIP</>}</p>
        {loadoutPanel==='characters'&&(<>
        <div className="detail-stage" style={{borderColor:previewOpData.accent}}>
          <div className="detail-viewer">
            {(()=>{const ref=skinModelRef(equippedSkinOf(previewOp)?.id);
              return ref
                ?<AssetPreview category="skin" id={ref.id} height={620} accent={equippedSkinOf(previewOp)?.accent}/>
                :<AssetPreview category="operator" id={previewOp} height={620} accent={previewOpData.accent}/>})()}
          </div>
          <aside className="detail-panel" aria-live="polite">
            <small className="detail-kicker">
              {previewOp===save.equippedSkin?'✓ EQUIPPED AVATAR':'PREVIEWING AVATAR'}
              {avatarById(previewOp).availability==='limited'?' · ⏳ LIMITED TIME'
                :avatarById(previewOp).availability==='core'?' · BASE FREE'
                :TESTING_ALL_FREE_UNLOCK?' · UNLOCKABLE — FREE (testing)'
                :` · UNLOCKABLE ● ${avatarById(previewOp).coins}`}</small>
            <b className="detail-title">{previewOpData.name}</b>
            <span className="chip-row">
              <i>{previewOpData.rarity.toUpperCase()}</i>
              <i>skin: {equippedSkinOf(previewOp)?.name}</i>
              <i>{save.owned.includes(previewOp)?'OWNED':'NOT OWNED'}</i>
            </span>
            <p>{previewOpData.desc}</p>
            <div className="detail-rows">
              <span><small>SIGNATURE [1] ✦</small>
                <b>{applySkinAttackModifier(WEAPONS.find(w=>w.signatureFor===previewOp)!,equippedSkinOf(previewOp)?.id).name}</b></span>
              <span><small>LOOK</small>
                <b>{previewOpData.skin.headgear} · {previewOpData.skin.back}</b></span>
              <span><small>YOUR LOADOUT</small>
                <b>{WEAPONS.find(w=>w.id===save.loadout.secondaryId)?.name} [2] · Nightmare Sword [3]
                  {' · '}{grenadeModById(save.grenadeMod).name} [G]</b></span>
            </div>
            <button className="play-btn detail-cta"
              disabled={previewOp===save.equippedSkin||
                (!TESTING_ALL_FREE_UNLOCK&&avatarById(previewOp).availability==='unlockable'&&
                 !save.owned.includes(previewOp)&&
                 save.coins<avatarById(previewOp).coins)}
              onClick={()=>buyOrEquipAvatar(previewOp)}>
              {previewOp===save.equippedSkin?'✓ EQUIPPED'
                :save.owned.includes(previewOp)?'✓ CONFIRM EQUIP — PLAY AS THIS CHARACTER'
                :avatarById(previewOp).availability==='unlockable'
                  ?(TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP'
                    :save.coins>=avatarById(previewOp).coins
                    ?`BUY ● ${avatarById(previewOp).coins} + EQUIP`
                    :`NEED ● ${avatarById(previewOp).coins} — earn coins`)
                   :'CLAIM FREE + CONFIRM EQUIP'}</button>
            <small className="detail-hint">Drag the model to rotate it fully —
              tilt, zoom, double-click to reset. Tap any card below to
              preview it here; nothing equips until you tap EQUIP.</small>
          </aside>
        </div>
        {AVATAR_SECTIONS.map(sec=>(<div key={sec.id}>
        <h3>{sec.label} — {sec.avatars.length}</h3>
        <p className="sub">{sec.blurb}</p>
        <div className="grid">
          {sec.avatars.map(o=>(
          <div key={o.id} role="button" tabIndex={0} aria-pressed={previewOp===o.id}
            className={`${o.rarity==='legendary'?'card legendary':'card'} selectable${previewOp===o.id?' sel':''}${save.equippedSkin===o.id?' equipped':''}`}
            style={{borderColor:o.accent}}
            onFocus={()=>setPreviewOp(o.id)}
            onClick={()=>setPreviewOp(o.id)}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setPreviewOp(o.id)}}}>
            <CardThumb category="operator" id={o.id} accent={o.accent} label={o.name}/>
            <b>{o.name}</b><small>{o.rarity.toUpperCase()}
              {o.availability==='limited'?' · ⏳ LIMITED TIME':o.availability==='core'?' · BASE FREE':TESTING_ALL_FREE_UNLOCK?' · FREE (testing)':` · ● ${o.coins}`} · {save.equippedSkin===o.id?'EQUIPPED':save.owned.includes(o.id)?'OWNED':o.availability==='unlockable'?(TESTING_ALL_FREE_UNLOCK?'TAP TO UNLOCK FREE + EQUIP':save.coins>=o.coins?'TAP TO BUY + EQUIP':'LOCKED — earn coins'):'CLAIM FREE'}</small>
            <small>{o.desc}</small>
            {save.equippedSkin===o.id
              ?<span className="card-badge">✓ EQUIPPED</span>
              :<button onClick={e=>{e.stopPropagation();buyOrEquipAvatar(o.id)}}>
                {save.owned.includes(o.id)?'EQUIP'
                  :o.availability==='unlockable'
                    ?(TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP'
                      :save.coins>=o.coins?`BUY ● ${o.coins} + EQUIP`:`NEED ● ${o.coins}`)
                    :'CLAIM + EQUIP FREE'}</button>}
            </div>))}
        </div></div>))}
        {previewOp===save.equippedSkin?(<>
        <h3>{previewOpData.name.split('—')[0]!.trim().toUpperCase()} — SKINS / VERSIONS</h3>
        <p className="sub">You equipped this character, so their versions live here.
          {previewOp==='alice-b'?' Regular Alice is the base; Dark Mirror is her ghost version — small extra unlock, free for now.':''}
          {previewOp==='royal'?' Crimson Heart is the base Card Knight; Shadow Spade is his alternate suit. Both tower at 2.7m — Blade Lance signature, heavy Blade Slash melee.':''}</p>
        <div className="grid">
          {skinsForAvatar(previewOp).map(sk=>(
          <div key={sk.id} className={sk.rarity==='legendary'?'card legendary':'card'}
            style={{borderColor:sk.accent}}>
            {(()=>{const ref=skinModelRef(sk.id);return ref
              ?<CardThumb category="skin" id={ref.id} accent={sk.accent} label={sk.name}/>
              :<CardThumb category="operator" id={previewOp} accent={sk.accent} label={sk.name}/>})()}
            <b>{sk.name}</b>
            <small>{sk.rarity.toUpperCase()} · {TESTING_ALL_FREE_UNLOCK||!sk.coins?'FREE':`● ${sk.coins}`}
              {' · '}{(save.equippedAvatarSkin[previewOp]??defaultSkinId(previewOp))===sk.id
                ?'EQUIPPED':save.owned.includes(sk.id)||sk.coins===0||TESTING_ALL_FREE_UNLOCK?'OWNED / FREE':'LOCKED'}</small>
            <small>{sk.desc}</small>
            {sk.attack&&<small>⚔ {sk.attack.label}</small>}
            <button disabled={!TESTING_ALL_FREE_UNLOCK&&!save.owned.includes(sk.id)&&sk.coins>save.coins}
              onClick={()=>equipAvatarSkin(previewOp,sk.id)}>
              {(save.equippedAvatarSkin[previewOp]??defaultSkinId(previewOp))===sk.id
                ?'EQUIPPED':save.owned.includes(sk.id)?'EQUIP SKIN'
                :TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP'
                :sk.coins?`BUY ● ${sk.coins} + EQUIP`:'CLAIM + EQUIP FREE'}</button></div>))}
        </div></>):<p className="sub">🔒 Skins/versions unlock in this panel after you CONFIRM EQUIP {previewOpData.name}.</p>}
        </>)}
        {loadoutPanel==='weapons'&&(<>
          <div className="detail-stage loadout-weapon-stage">
            <div className="detail-viewer">
              <AssetPreview category="weapon"
                id={previewWeapon??save.loadout.primaryId} height={520}
                accent={op.accent}/>
            </div>
            <aside className="detail-panel"><small className="detail-kicker">WEAPON VIEWER</small>
              <b className="detail-title">{WEAPONS.find(w=>w.id===(previewWeapon??save.loadout.primaryId))?.name}</b>
              <p>Just the weapon, big and focused. Pick below to preview/equip.</p>
            </aside>
          </div>
          <LoadoutSelect panel="weapons" loadout={save.loadout} avatarId={save.equippedSkin}
          skinId={save.equippedAvatarSkin[save.equippedSkin]??defaultSkinId(save.equippedSkin)}
          coins={save.coins}
          signatureChoices={save.signatureUpgrades[save.equippedSkin]??[null,null,null]}
          onSignatureMod={signatureMod}
          grenadeMod={save.grenadeMod} onGrenadeMod={equipGrenadeMod}
          grenadeOwned={save.grenades.owned} grenadeFound={save.grenades.found}
          ownedIds={save.owned}
          onUnlockLimited={id=>unlockLimitedWeapon(id,true)}
          onChange={l=>setSave(s=>({...s,loadout:l}))}/></>)}
        {loadoutPanel==='grenades'&&(<><h3>GRENADE MOD [G] — {grenadeModById(save.grenadeMod).name} EQUIPPED</h3>
          <GrenadeModPicker selectedId={save.grenadeMod}
            onSelect={id=>{equipGrenadeMod(id);setEquipNotice(`✓ GRENADE EQUIPPED — ${grenadeModById(id).name} [G]`)}}
            ownedIds={save.grenades.owned} foundIds={save.grenades.found} coins={save.coins}/></>)}
        {loadoutPanel==='power'&&(<>
          <h3>SIGNATURE POWER [X]</h3>
          <p className="sub">Campaign: <b>{signaturePowerForAvatar(op.id).icon} {signaturePowerForAvatar(op.id).name}</b> — {op.name.split('—')[0]!.trim()}'s own power, always. No choosing, no generic abilities.</p>
          <p className="sub">Battle Royale: choose any power from characters you own. Currently bringing <b>{resolveSignaturePower('br',save.equippedSkin,save.brPowerId,save.owned).name}</b>.</p>
          <div className="grid">{brPowerChoices(save.owned,save.equippedSkin).map(pw=>(
            <button key={pw.id} className={`card selectable${resolveSignaturePower('br',save.equippedSkin,save.brPowerId,save.owned).id===pw.id?' sel equipped':''}`}
              style={{borderColor:pw.accent}} aria-pressed={save.brPowerId===pw.id}
              onClick={()=>{setSave(s2=>({...s2,brPowerId:pw.id}));
                setEquipNotice(`✓ BR POWER EQUIPPED — ${pw.name} (${avatarById(pw.avatarId).name})`)}}>
              <b>{pw.icon} {pw.name}</b>
              <small>{avatarById(pw.avatarId).name} · {(pw.cooldownMs/1000)}s cooldown
                {resolveSignaturePower('br',save.equippedSkin,save.brPowerId,save.owned).id===pw.id?' · ✓ BR EQUIPPED':''}</small>
              <small>{pw.desc}</small></button>))}
          </div></>)}
        </section>)}
      {tab==='store'&&(<section><h2>STORE — FREE</h2>
        <p className="sub">{TESTING_ALL_FREE_UNLOCK
          ?'Testing: everything unlocks FREE — just click it. Planned end-state prices stay dormant.'
          :'Everything free · planned prices struck through · no card, no payment, ever.'}
          Hover any avatar or weapon look to preview it live on the turntable.</p>
        {(()=>{const selWeapon=previewWeapon?weaponById(previewWeapon):null;
          const selBanner=STORE.banners.find(b=>b.id===previewBanner);
          const grenade=grenadeModById(save.grenadeMod);
          const accent=storeCat==='grenades'?grenade.accent
            :storeCat==='banners'?(selBanner?.accent??'#ff2d95')
            :selWeapon&&storeCat==='weapons'?selWeapon.design.glow
            :previewLookData&&storeCat==='weapons'?previewLookData.accent
            :previewOpData.accent;
          return(<div className="detail-stage" style={{borderColor:accent}}>
          <div className="detail-viewer">
            {storeCat==='grenades'
              ?<div className="grenade-stage"><GrenadeArt mod={grenade} size={300}/>
                  <span className="viewer-hint">equipped grenade mod — pick another below</span></div>
              :storeCat==='banners'
              ?<AssetPreview category="banner" id={previewBanner} height={420} accent={accent}/>
              :selWeapon&&storeCat==='weapons'
              ?<AssetPreview category="weapon" id={selWeapon.id} height={420} accent={accent}/>
              :previewLookData&&storeCat==='weapons'
              ?<AssetPreview category="weaponLook" id={previewLookData.id} height={420} accent={accent}/>
              :<AssetPreview category="operator" id={previewOp} height={420} accent={accent}/>}
          </div>
          <aside className="detail-panel" aria-live="polite">
          {storeCat==='grenades'?(<>
            <small className="detail-kicker">✓ EQUIPPED GRENADE MOD [G]</small>
            <b className="detail-title">{grenade.icon} {grenade.name}</b>
            <span className="chip-row">{grenade.params.map(p2=>(
              <i key={p2.k}>{p2.k} {p2.v}</i>))}</span>
            <p>{grenade.desc}</p>
            <p><b>Best for:</b> {grenade.bestFor}</p>
            <small className="detail-hint">{TESTING_ALL_FREE_UNLOCK
              ?'Click any type below to unlock it free —'
              :'Buy or find new types below —'}
              equipping puts it straight in your loadout. Throw with G /
              LB / touch GRENADE · carry max 2.</small>
          </>):storeCat==='banners'&&selBanner?(<>
            <small className="detail-kicker">
              {save.equippedBanner===selBanner.id?'✓ EQUIPPED BANNER':'PREVIEWING BANNER'}</small>
            <b className="detail-title">{selBanner.icon} {selBanner.name}</b>
            <p>{selBanner.desc}</p>
            <p><s>{selBanner.usd}</s> <b className="free">FREE</b></p>
            <button className="play-btn detail-cta"
              disabled={save.equippedBanner===selBanner.id}
              onClick={()=>setSave(prev=>({...prev,equippedBanner:selBanner.id,
                owned:[...new Set([...prev.owned,selBanner.id])]}))}>
              {save.equippedBanner===selBanner.id?'✓ EQUIPPED':'CLAIM + EQUIP FREE'}</button>
          </>):selWeapon&&storeCat==='weapons'?(<>
            <small className="detail-kicker">
              {save.loadout.primaryId===selWeapon.id?'✓ YOUR SIGNATURE [1]'
                :save.loadout.secondaryId===selWeapon.id?'✓ EQUIPPED SECOND WEAPON [2]'
                :selWeapon.signatureFor?'SIGNATURE WEAPON — comes with its avatar'
                :'PREVIEWING WEAPON'}</small>
            <b className="detail-title">{selWeapon.name}</b>
            <span className="chip-row">
              <i>{selWeapon.rangeClass.toUpperCase()}</i>
              <i>{selWeapon.dmg}{selWeapon.pellets>1?`×${selWeapon.pellets}`:''} dmg</i>
              <i>MAG {selWeapon.mag}</i><i>{selWeapon.auto?'AUTO':'SEMI'}</i>
              <i>{selWeapon.effectiveRangeM}m</i></span>
            <p>{selWeapon.role}</p>
            {selWeapon.weakness&&<p className="weapon-weak">Tradeoff: {selWeapon.weakness}</p>}
            {[['Damage',Math.min(100,selWeapon.dmg*selWeapon.pellets)],
              ['Fire rate',Math.min(100,13000/selWeapon.rateMs)],
              ['Magazine',Math.min(100,selWeapon.mag*2.6)],
              ['Control',Math.max(5,100-selWeapon.spread*900)]].map(([k,v])=>(
              <div key={k as string} className="stat-row"><span>{k}</span>
                <i><b style={{width:`${v}%`,background:selWeapon.design.glow}}/></i></div>))}
            {!selWeapon.signatureFor
              &&(selWeapon.kind!=='melee'||selWeapon.limited)&&(
              <button className="play-btn detail-cta"
                disabled={save.loadout.secondaryId===selWeapon.id
                  ||(!TESTING_ALL_FREE_UNLOCK&&selWeapon.limited&&!limitedWeaponUnlocked(selWeapon.id,save.owned)
                    &&save.coins<(WEAPON_LOOKS.find(l=>l.weaponId===selWeapon.id)?.coins??2400))}
                onClick={()=>selWeapon.limited
                  ?unlockLimitedWeapon(selWeapon.id,true)
                  :setSave(prev=>({...prev,
                    loadout:normalizeLoadout({...prev.loadout,secondaryId:selWeapon.id},
                      prev.equippedSkin,undefined,prev.owned)}))}>
                {save.loadout.secondaryId===selWeapon.id?'✓ EQUIPPED [2]'
                  :selWeapon.limited&&!limitedWeaponUnlocked(selWeapon.id,save.owned)
                    ?(TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP [2]'
                      :`🔒 UNLOCK ● ${WEAPON_LOOKS.find(l=>l.weaponId===selWeapon.id)?.coins??2400} + EQUIP [2]`)
                    :'EQUIP AS SECOND WEAPON [2]'}</button>)}
            <small className="detail-hint">Drag to rotate fully · scroll to
              zoom · double-click resets. Signature enhancements live in
              LOADOUT.</small>
          </>):previewLookData&&storeCat==='weapons'?(<>
            <small className="detail-kicker">
              {previewLook===save.equippedWeaponLook?'✓ EQUIPPED LOOK':'PREVIEWING LOOK'}</small>
            <b className="detail-title">{previewLookData.icon} {previewLookData.name}</b>
            <span className="chip-row"><i>{previewLookData.rarity.toUpperCase()}</i>
              <i>for {weaponById(previewLookData.weaponId).name}</i></span>
            <p>{previewLookData.desc}</p>
            <p><s>{previewLookData.usd}</s> <b className="free">FREE</b> · cosmetic only</p>
            <button className="play-btn detail-cta"
              disabled={previewLook===save.equippedWeaponLook}
              onClick={()=>equipLook(previewLookData.id)}>
              {previewLook===save.equippedWeaponLook?'✓ EQUIPPED'
                :save.owned.includes(previewLookData.id)?'EQUIP LOOK':'CLAIM + EQUIP FREE'}</button>
          </>):(<>
            <small className="detail-kicker">
              {previewOp===save.equippedSkin?'✓ EQUIPPED AVATAR':'PREVIEWING AVATAR'}
              {avatarById(previewOp).availability==='limited'?' · ⏳ LIMITED TIME':''}</small>
            <b className="detail-title">{previewOpData.name}</b>
            <span className="chip-row"><i>{previewOpData.rarity.toUpperCase()}</i>
              <i>signature: {applySkinAttackModifier(WEAPONS.find(w=>w.signatureFor===previewOp)!,equippedSkinOf(previewOp)?.id).name}</i></span>
            <p>{previewOpData.desc}</p>
            <button className="play-btn detail-cta"
              disabled={previewOp===save.equippedSkin}
              onClick={()=>buyOrEquipAvatar(previewOp)}>
              {previewOp===save.equippedSkin?'✓ EQUIPPED'
                :save.owned.includes(previewOp)?'✓ CONFIRM EQUIP — PLAY AS THIS CHARACTER'
                :avatarById(previewOp).availability==='unlockable'
                  ?(TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP'
                    :`BUY ● ${avatarById(previewOp).coins} + EQUIP`):'CLAIM + EQUIP FREE'}</button>
            <small className="detail-hint">Tap any card below to preview it
              here in full 3D — drag to rotate, scroll to zoom.</small>
          </>)}
          </aside>
        </div>)})()}
        {(()=>{const f=featuredLimitedAvatar();return(
        <aside className="limited-feature" style={{borderColor:f.accent}}
          aria-label={`Limited time character: ${f.name}`}>
          <div className="limited-model">
            <AssetPreview category="operator" id={f.id} height={300} accent={f.accent}/>
          </div>
          <div className="limited-copy">
            <div className="kicker">⏳ LIMITED TIME CHARACTER</div>
            <h3>{f.name}</h3>
            <p className="sub">{f.desc}</p>
            {f.id==='alice-b'&&<><img className="limited-sheet shadow-self" src={ALICE_SHADOW_SELF}
              alt="Alice B with her tall smoky dark shadow self behind her — cyan glowing eyes, wrong grin"/>
            <img className="limited-sheet" src={ALICE_B_SHEET}
              alt="Alice B character sheet — split blonde/black, bleeding-heart apron, cracked gold mirror, dark shadow self behind her"/></>}
            <p className="sub">Rotation slot: {f.limited?.slot} · free + indefinite
              for now — the limited separation is live so the rotation is real
              when it starts ending. Also in store: {LIMITED_AVATARS.filter(a=>a.id!==f.id)
              .map(a=>a.name).join(', ')}.</p>
            <button className="play-btn" onClick={()=>equipSkin(f.id)}>
              {save.equippedSkin===f.id?'EQUIPPED':save.owned.includes(f.id)
                ?'EQUIP IN LOADOUT' :'CLAIM FREE + CONFIRM EQUIP'}</button>
          </div>
        </aside>)})()}
        <button className="tile big" onClick={claimEverything}>
          <b>🎁 CLAIM EVERYTHING + DREAM PASS</b><small><s>{STORE.dreamPass.usd}</s> FREE</small></button>
        <nav className="store-cats">{(['avatars','skins','weapons','grenades','pass','banners','bundles'] as const).map(c=>(
          <button key={c} className={storeCat===c?'scat on':'scat'} onClick={()=>setStoreCat(c)}>{c.toUpperCase()}</button>))}</nav>
        {storeCat==='avatars'&&(<>
        {AVATAR_SECTIONS.map(sec=>(<div key={sec.id}>
        <h3>{sec.label} — {sec.avatars.length}</h3>
        <p className="sub">{sec.blurb}</p>
        <div className="grid">
          {sec.avatars.map(o=>(
          <div key={o.id} className={`${o.rarity==='legendary'?'card legendary':'card'} selectable${previewOp===o.id?' sel':''}${save.equippedSkin===o.id?' equipped':''}`} style={{borderColor:o.accent}}
            onMouseEnter={()=>setPreviewOp(o.id)} onClick={()=>setPreviewOp(o.id)}>
            <CardThumb category="operator" id={o.id} accent={o.accent} label={o.name}/>
            <b>{o.name}</b>
            <small>{o.availability==='unlockable'&&!save.owned.includes(o.id)&&!TESTING_ALL_FREE_UNLOCK
              ?<>● {o.coins.toLocaleString()} coins · no real money</>
              :<><s>{o.usd}</s> <b className="free">FREE</b></>}
              {o.availability==='limited'?' · ⏳ LIMITED TIME':o.availability==='core'?' · BASE FREE':' · UNLOCKABLE'}</small>
            <button disabled={!TESTING_ALL_FREE_UNLOCK&&o.availability==='unlockable'&&!save.owned.includes(o.id)&&save.coins<o.coins}
              onClick={()=>buyOrEquipAvatar(o.id)}>
              {save.equippedSkin===o.id?'EQUIPPED':save.owned.includes(o.id)?'EQUIP'
                :o.availability==='unlockable'?(TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP'
                  :save.coins>=o.coins?`BUY ● ${o.coins} + EQUIP`:`NEED ● ${o.coins}`):'CLAIM + EQUIP FREE'}</button></div>))}
        </div></div>))}
</>)}
        {storeCat==='skins'&&(<><h3>SKINS — PER AVATAR</h3>
        <p className="sub">Skins change one avatar's appearance; they are not
          separate characters. Free for now, in-game currency later — no real money.</p>
        <div className="grid">
          {AVATAR_SKINS.filter(sk=>!sk.id.endsWith('-default')).map(sk=>(
          <div key={sk.id} className={sk.rarity==='legendary'?'card legendary':'card'}
            style={{borderColor:sk.accent}}
            onMouseEnter={()=>setPreviewOp(sk.avatarId)}>
            {(()=>{const ref=skinModelRef(sk.id);return ref
              ?<CardThumb category="skin" id={ref.id} accent={sk.accent} label={sk.name}/>
              :<CardThumb category="operator" id={sk.avatarId} accent={sk.accent} label={sk.name}/>})()}
            <b>{sk.name}</b>
            <small>skin for {avatarById(sk.avatarId).name} · {sk.rarity.toUpperCase()}
              {' · '}<b className="free">FREE</b></small>
            <small>{sk.desc}</small>
            {sk.attack&&<small>⚔ {sk.attack.label}</small>}
            <button disabled={!TESTING_ALL_FREE_UNLOCK&&!save.owned.includes(sk.id)&&sk.coins>save.coins}
              onClick={()=>equipAvatarSkin(sk.avatarId,sk.id)}>
              {(save.equippedAvatarSkin[sk.avatarId]??defaultSkinId(sk.avatarId))===sk.id
                ?'EQUIPPED':save.owned.includes(sk.id)?'EQUIP SKIN'
                :TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP'
                :sk.coins?`BUY ● ${sk.coins} + EQUIP`:'CLAIM + EQUIP FREE'}</button></div>))}
        </div>
</>)}
        {storeCat==='weapons'&&(<>
        <h3>⏳ LIMITED WEAPONS — LIMITED TIME</h3>
        <p className="sub">{TESTING_ALL_FREE_UNLOCK
          ?'Testing: click to unlock FREE + equip as second weapon [2]. Also clickable in LOADOUT.'
          :'Locked in your loadout until unlocked here. Unlock once, equip as second weapon [2] in LOADOUT.'}</p>
        <div className="grid">{LIMITED_WEAPONS.map(w=>{
          const look=WEAPON_LOOKS.find(l=>l.weaponId===w.id);
          const unlocked=limitedWeaponUnlocked(w.id,save.owned);
          const cost=look?.coins??2400;
          return(<div key={w.id} className={`card selectable${previewWeapon===w.id?' sel':''}${save.loadout.secondaryId===w.id?' equipped':''}`}
            style={{borderColor:w.design.glow}}
            onMouseEnter={()=>{setPreviewWeapon(w.id);setPreviewLook(null)}}
            onClick={()=>{setPreviewWeapon(w.id);setPreviewLook(null)}}>
            <CardThumb category="weapon" id={w.id} accent={w.design.glow} label={w.name}/>
            <b>{unlocked?'⏳':'🔒'} {w.name}</b>
            <small>⏳ LIMITED TIME · {w.rangeClass.toUpperCase()} · {w.dmg} dmg · MAG {w.mag}</small>
            <small>{w.role}</small>
            {save.loadout.secondaryId===w.id
              ?<span className="card-badge">✓ EQUIPPED [2]</span>
              :unlocked
                ?<button onClick={()=>unlockLimitedWeapon(w.id,true)}>EQUIP AS SECOND [2]</button>
                :<button disabled={!TESTING_ALL_FREE_UNLOCK&&save.coins<cost}
                  onClick={()=>unlockLimitedWeapon(w.id,true)}>
                  {TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP [2]'
                    :save.coins<cost?`🔒 LOCKED — need ● ${cost} (you have ● ${save.coins})`
                    :`🔒 UNLOCK ● ${cost} + EQUIP [2]`}</button>}
          </div>)})}
        </div>
        <h3>WEAPON LOOKS</h3>
        <div className="grid">
          {WEAPON_LOOKS.filter(l=>!weaponById(l.weaponId).limited).map(l=>(
          <div key={l.id} className={`card selectable${previewLook===l.id&&!previewWeapon?' sel':''}${save.equippedWeaponLook===l.id?' equipped':''}`}
            style={{borderColor:l.accent}}
            onMouseEnter={()=>{setPreviewLook(l.id);setPreviewWeapon(null)}}
            onClick={()=>{setPreviewLook(l.id);setPreviewWeapon(null)}}>
            <CardThumb category="weaponLook" id={l.id} accent={l.accent} label={l.name}/>
            <b>{l.icon} {l.name}</b>
            <small><s>{l.usd}</s> <b className="free">FREE</b> · {l.rarity}</small>
            <small>{l.desc}</small>
            {save.equippedWeaponLook===l.id
              ?<span className="card-badge">✓ EQUIPPED</span>
              :<button onClick={()=>equipLook(l.id)}>
                {save.owned.includes(l.id)?'EQUIP LOOK':'CLAIM + EQUIP FREE'}</button>}</div>))}
          <div className="card" style={{borderColor:'#8b7bb8'}}>
            <b>STOCK FINISH</b><small>Operator-accent glow, no look equipped</small>
            <button onClick={()=>equipLook(null)}>
              {save.equippedWeaponLook===null?'EQUIPPED':'EQUIP STOCK'}</button></div>
        </div>
        <h3>WEAPON INSPECT — STATS (pinned to sim content)</h3>
        <div className="grid">{WEAPONS.map(w=>(
          <div key={w.id} role="button" tabIndex={0} aria-pressed={previewWeapon===w.id}
            className={`card selectable${previewWeapon===w.id?' sel':''}${save.loadout.primaryId===w.id||save.loadout.secondaryId===w.id?' equipped':''}`}
            style={{borderColor:w.design.glow}}
            onMouseEnter={()=>setPreviewWeapon(w.id)}
            onClick={()=>setPreviewWeapon(w.id)}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setPreviewWeapon(w.id)}}}>
            <CardThumb category="weapon" id={w.id} accent={w.design.glow} label={w.name}/>
            <b>{w.name}</b>
            <small>DMG {w.dmg}{w.pellets>1?`×${w.pellets}`:''} · MAG {w.mag} · {w.auto?'AUTO':'SEMI'}{w.limited?' · ⏳ LIMITED TIME':''}</small>
            {[['Damage',Math.min(100,w.dmg*w.pellets)],['Fire rate',Math.min(100,13000/w.rateMs)],
              ['Magazine',Math.min(100,w.mag*2.6)],['Control',Math.max(5,100-w.spread*900)]].map(([k,v])=>(
              <div key={k as string} className="stat-row"><span>{k}</span>
                <i><b style={{width:`${v}%`,background:w.design.glow}}/></i></div>))}
            {save.loadout.primaryId===w.id
              ?<span className="card-badge">✓ SIGNATURE [1]</span>
              :save.loadout.secondaryId===w.id
              ?<span className="card-badge">✓ EQUIPPED [2]</span>
              :w.signatureFor?<small>signature — equip its avatar to use it</small>
              :w.kind==='melee'&&!w.limited
              ?<span className="card-badge">✓ MELEE [3]</span>
              :w.limited&&!limitedWeaponUnlocked(w.id,save.owned)
              ?<button disabled={!TESTING_ALL_FREE_UNLOCK&&save.coins<(WEAPON_LOOKS.find(l=>l.weaponId===w.id)?.coins??2400)}
                  onClick={e=>{e.stopPropagation();unlockLimitedWeapon(w.id,true)}}>
                  {TESTING_ALL_FREE_UNLOCK?'🔓 UNLOCK FREE + EQUIP [2]'
                    :`🔒 UNLOCK ● ${WEAPON_LOOKS.find(l=>l.weaponId===w.id)?.coins??2400} + EQUIP [2]`}</button>
              :<button onClick={e=>{e.stopPropagation();
                  setSave(prev=>({...prev,loadout:normalizeLoadout(
                    {...prev.loadout,secondaryId:w.id},prev.equippedSkin,
                    undefined,prev.owned)}))}}>
                  EQUIP AS SECOND [2]</button>}
          </div>))}</div>
        <h3>ENHANCEMENTS — MAKE YOUR KIT YOURS</h3>
        <div className="grid">
          <div className="card" style={{borderColor:'#ff2d95'}}>
            <b>✦ SIGNATURE ENHANCEMENTS</b>
            <small>3 tiers per avatar signature — damage, magazine, handling.
              {TESTING_ALL_FREE_UNLOCK?'Testing: tiers unlock free in order':'Tiers unlock in order with coins'}; switch owned mods free.
              Your equipped build shows its exact stat change in LOADOUT.</small>
            <span className="chip-row">{TESTING_ALL_FREE_UNLOCK
              ?<><i>T1 FREE</i><i>T2 FREE</i><i>T3 FREE</i></>
              :<><i>T1 ● 400</i><i>T2 ● 900</i><i>T3 ● 1800</i></>}</span>
            <button onClick={()=>selectTab('loadout')}>OPEN IN LOADOUT →</button>
          </div>
          <div className="card" style={{borderColor:grenadeModById(save.grenadeMod).accent}}>
            <b>{grenadeModById(save.grenadeMod).icon} GRENADE MODS [G]</b>
            <small>Encore triple-boom, Ricochet bounce, Event Horizon gravity,
              Brainfreeze, Ember Bloom + more — {TESTING_ALL_FREE_UNLOCK?'unlock free by clicking':'buy or find'}. Currently: {grenadeModById(save.grenadeMod).name}.</small>
            <span className="chip-row"><i>×3 blasts</i><i>bounce</i><i>pull</i><i>freeze</i></span>
            <button onClick={()=>setStoreCat('grenades')}>BROWSE GRENADE MODS →</button>
          </div>
        </div>
</>)}
        {storeCat==='grenades'&&(<><h3>GRENADE MODS [G] — PICK YOUR BOOM</h3>
        <p className="sub">One type equipped at a time; it changes what your
          grenade does — split, bounce, pull, freeze, burn, hunt. {TESTING_ALL_FREE_UNLOCK
            ?'Testing: click any type to unlock it free.'
            :'Buy with in-game coins or find the cache in its chapter (first find unlocks it permanently).'} Carry max 2; pads refill you.</p>
        <GrenadeModPicker selectedId={save.grenadeMod}
          onSelect={equipGrenadeMod} ownedIds={save.grenades.owned}
          foundIds={save.grenades.found} coins={save.coins}/>
        </>)}
        {storeCat==='pass'&&(<><h3>DREAM PASS — FREE TIERS</h3>
        <div className="grid">{dreamPassTiers(save.totalKills,completed,save.bestWave,save.passTiersClaimed).tiers.map(t=>(
          <div key={t.tier} className="card" style={{borderColor:'#ffc440'}}>
            <b>TIER {t.tier} — ● {t.rewardCoins}</b><small>{t.requiredPoints} pts · {t.status.toUpperCase()}</small>
            <button disabled={!t.available||save.passTiersClaimed.includes(t.tier)}
              onClick={()=>setSave(s=>({...s,coins:s.coins+t.rewardCoins,
                passTiersClaimed:[...s.passTiersClaimed,t.tier]}))}>
              {save.passTiersClaimed.includes(t.tier)?'CLAIMED':t.available?'CLAIM FREE':'LOCKED'}</button>
          </div>))}</div>
</>)}
        {storeCat==='banners'&&(<><h3>BANNERS — EQUIP</h3>
        <div className="grid">{STORE.banners.map(i=>(
          <div key={i.id} className="card" style={{borderColor:i.accent}}
            onMouseEnter={()=>setPreviewBanner(i.id)} onClick={()=>setPreviewBanner(i.id)}>
            <CardThumb category="banner" id={i.id} accent={i.accent} label={i.name}/>
            <b>{i.icon} {i.name}</b>
            <small>{i.desc}</small>
            <small><s>{i.usd}</s> <b className="free">FREE</b></small>
            <button onClick={()=>setSave(s=>({...s,equippedBanner:i.id,
              owned:[...new Set([...s.owned,i.id])]}))}>
              {save.equippedBanner===i.id?'EQUIPPED':'CLAIM + EQUIP FREE'}</button></div>))}
        </div>
</>)}
        {storeCat==='bundles'&&(<><h3>BUNDLES / X SHARDS</h3>
        <div className="grid">{[...STORE.bundles,...STORE.shardPacks].map(i=>(
          <div key={i.id} className="card" style={{borderColor:i.accent}}><b>{i.icon} {i.name}</b>
            <small><s>{i.usd}</s> <b className="free">FREE</b></small>
            <button onClick={()=>claim(i.id)}>{save.owned.includes(i.id)?'OWNED':'CLAIM FREE'}</button></div>))}
        </div></>)}</section>)}
    </main>
    <footer className="promptbar menu-promptbar">
      <span>{prompts.select}</span><span>{prompts.nav}</span><span>{prompts.tabs}</span><span>{prompts.back}</span>
      <span className="device">{device.toUpperCase()} · all inputs live · {BUILD_VERSION}</span>
    </footer>
    {showOnline&&(
      <div className="online-overlay"
        onMouseDown={e=>{if(e.target===e.currentTarget)closeOnline()}}>
        <div className="online-panel" role="dialog" aria-modal="true"
          aria-label="Online private room lobby" tabIndex={-1}
          onKeyDown={scrollKeys}>
          <div className="online-head">
            <div>
              <div className="kicker">PRIVATE LOBBY · WEBSITE + PC</div>
              <h2>🌐 ONLINE — PRIVATE ROOM</h2>
            </div>
            <button ref={onlineCloseRef} className="modal-close"
              onClick={closeOnline} aria-label="Close online lobby">✕</button>
          </div>
          <div className="mp-panel">
              <p className="sub">Create a room, share the 6-letter code — that's
              all your friend types. Works on the same Wi-Fi or across
              the internet, no addresses to enter. Arena: bots fill empty slots
              (8 combatants). Campaign co-op: up to 4 humans run a chapter
              together — host leads, enemies/objectives shared, drop in at
              the party checkpoint. Private test only — no public
              matchmaking, no account.</p>
            <div className="mp-row" role="group" aria-label="Room mode">
              <button className={mpMode==='arena'?'':'ghost'}
                onClick={()=>setMpMode('arena')}>⚔ ARENA ROOM</button>
              <button className={mpMode==='campaign'?'':'ghost'}
                onClick={()=>setMpMode('campaign')}>🤝 CAMPAIGN CO-OP</button>
              {mpMode==='campaign'&&(
              <select aria-label="Co-op chapter" value={mpChapter}
                onChange={e=>setMpChapter(Number(e.target.value))}>
                {CAMPAIGN.map(c=><option key={c.id} value={c.id}>
                  Ch.{c.id} {c.title}</option>)}
              </select>)}
            </div>
            <div className="mp-row">
              <input aria-label="Your name" value={mpName} maxLength={18}
                onChange={e=>setMpName(e.target.value)} placeholder="Your name"/>
              <select aria-label="Arena" value={mpWorld}
                onChange={e=>setMpWorld(e.target.value)}>
                {WORLDS.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <details><summary className="sub">Advanced (diagnostics only — code-only play needs none of this)</summary>
            <div className="mp-row">
              <input aria-label="Server address" value={mpServer}
                onChange={e=>setMpServer(e.target.value)}
                placeholder="Server: https://dreamfall-mp.onrender.com"/>
            </div>
            <div className="mp-row">
              <input aria-label="LAN host IP address" value={lanIp}
                inputMode="decimal" placeholder="LAN host IP — e.g. 192.168.1.50"
                onChange={e=>setLanIp(e.target.value)}/>
              <button className="ghost" disabled={!lanIp.trim()}
                onClick={()=>{const ip=lanIp.trim()
                  .replace(/^https?:\/\//,'').replace(/\/.*$/,'');
                  setMpServer(ip.includes(':')?ip:ip+':8932');
                  setLanNote('Server set to the LAN host at '+ip+
                    ' — now CREATE ROOM there, or type their code '+
                    'below and JOIN. Same Wi-Fi required.')}}>
                📡 USE LAN IP</button>
            </div>
            {mixedContentWarning(mpServer)&&(
              <p className="sub">⚠ {mixedContentWarning(mpServer)}</p>)}
            </details>
            {lanBridge()?(<>
            <div className="mp-row">
              <button className="ghost" disabled={lanBusy}
                onClick={()=>void lanScan()}>📡 FIND LAN GAMES</button>
              <button className="ghost" disabled={lanBusy}
                onClick={()=>void lanHost()}>
                🏠 {lanHostInfo?'LAN HOST RUNNING':'HOST ON LAN'}</button>
            </div>
            {lanGames?.map(g=>(
              <div className="mp-row" key={g.url}>
                <button className={mpServer===g.url?'':'ghost'}
                  onClick={()=>{setMpServer(g.url);
                    setLanNote(`Using ${g.name} — now JOIN with `+
                      'their room code.')}}>
                  {lanGameLabel(g)}</button>
              </div>))}
            {lanHostInfo&&lanHostInfo.webUrls.length>0&&(
              <p className="sub">Browser friends on this Wi-Fi can open{' '}
                {lanHostInfo.webUrls[0]} and join with the code.</p>)}
            {lanNote&&<p className="sub">{lanNote}</p>}
            </>):(
            <p className="sub">📡 Same-Wi-Fi play: the PC exe can FIND LAN
              GAMES / HOST ON LAN with no internet server. On a phone/
              tablet app, type the host PC's IP above (USE LAN IP),
              then JOIN with their code. In a browser, open the host's
              own page (http://HOST-IP:8932) — https pages can't dial
              LAN hosts directly.</p>)}
            {mp.session&&(mp.status==='connected'||mp.status==='local'
              ||mp.status==='connecting')?(<>
              <div>ROOM CODE <span className="mp-code">{mp.session.code}</span>
                {mp.session.mode==='campaign'
                  ?` · 🤝 CO-OP CH.${mp.session.chapterId??1}`:' · ⚔ ARENA'}
                {mp.session.host?' · you host':''}
                {mp.status==='connected'
                  ?` · ✅ READY — share this code · ${mp.pingMs}ms`
                  :mp.status==='local'?' · LOCAL ONLY':' · connecting…'}</div>
              <div className="mp-players">{mp.players.map(pl=>(
                <span key={pl.id}
                  className={`${pl.bot?'bot':''} ${pl.id===mp.session!.playerId?'me':''}`}>
                  {pl.bot?'🤖 ':''}{pl.name}{pl.connected?'':' (away)'}
                  {' · '}{pl.kills}K</span>))}</div>
              {mp.status==='connecting'&&<p className="sub">⏳ {mp.statusNote}
                {' '}Share the code once it says ✅ READY above.</p>}
              {mp.status==='connected'&&mp.statusNote&&(
                <p className="sub">{mp.statusNote}</p>)}
              {mp.status==='local'&&<p className="sub">⚠ {mp.lastError}.
                Your code <b>{mp.session.code}</b> was generated on this
                device and bots fill the lobby, but a friend can't join
                until a room server is reachable at that address (the
                default dreamfall-mp.onrender.com server sleeps when
                idle — first connect can take up to a minute to wake).
                Drop in
                vs bots now, or fix the address and retry.</p>}
              <div className="mp-row">
                {mp.status==='connected'
                  ?mp.session.mode==='campaign'
                    ?<button onClick={()=>start('campaign',
                        mp.session!.chapterId??1)}>
                      ▶ DROP IN CO-OP CH.{mp.session.chapterId??1} — {mp.session.code}</button>
                    :<button onClick={()=>start('mp')}>▶ DROP IN — ROOM {mp.session.code}</button>
                  :mp.session.mode==='campaign'
                    ?<button disabled={mp.status==='connecting'}
                      onClick={()=>start('campaign',mp.session!.chapterId??1)}>
                      ▶ START CH.{mp.session.chapterId??1} SOLO — {mp.session.code} (LOCAL)</button>
                    :<button disabled={mp.status==='connecting'}
                      onClick={()=>start('br',chapterId,mp.session!.worldId)}>
                      ▶ DROP IN vs BOTS — {mp.session.code} (LOCAL)</button>}
                {mp.status==='local'&&<button className="ghost"
                  onClick={()=>{mp.retry();setMpTick(t=>t+1)}}>
                  ↻ RETRY SERVER</button>}
                <button className="ghost"
                  onClick={()=>{mp.leave();setMpTick(t=>t+1)}}>Leave room</button>
              </div>
              {mp.status==='connected'&&<p className="sub">Share just
                the code {mp.session.code}. Friend opens the game
                (web, exe or tablet), types the code, hits JOIN.</p>}
            </>):(<>
              <div className="mp-row">
                <button disabled={mp.status==='connecting'}
                  onClick={()=>mpConnect(true)}>＋ CREATE ROOM</button>
                <input aria-label="Room code" value={mpCode} maxLength={6}
                  onChange={e=>setMpCode(e.target.value.toUpperCase())}
                  placeholder="CODE"/>
                <button className="ghost"
                  disabled={mp.status==='connecting'||mpCode.trim().length<4}
                  onClick={()=>mpConnect(false)}>JOIN</button>
              </div>
              {mp.status==='connecting'&&<p className="sub">⏳ {mp.statusNote}</p>}
              {mp.status==='reconnecting'&&<p className="sub">⚠ Connection lost —
                reconnecting automatically (your slot + score are held 90s).</p>}
              {mp.status==='error'&&<><p className="sub">⚠ {mp.lastError} —
                joining needs the room server running at that address.
                The default server sleeps when idle, so give the first
                try up to a minute, then RETRY. Or CREATE ROOM to get a
                code + local bot lobby right away.</p>
              <div className="mp-row"><button className="ghost"
                onClick={()=>{mp.retry();setMpTick(t=>t+1)}}>
                ↻ RETRY</button></div></>}
            </>)}
          </div>
        </div>
      </div>)}
    </>)}
    {showControls&&!playing&&(
      <div className="pause-overlay"
        onMouseDown={e=>{if(e.target===e.currentTarget)setShowControls(false)}}>
        <div className="pause-panel controls-panel" role="dialog"
          aria-modal="true" aria-label="Controls map" tabIndex={-1}
          onKeyDown={scrollKeys}>
          <div className="online-head">
            <div>
              <div className="kicker">EVERY BUTTON, EVERY DEVICE</div>
              <h2>🎮 CONTROLS MAP</h2>
            </div>
            <button className="modal-close" autoFocus
              onClick={()=>setShowControls(false)}
              aria-label="Close controls map">✕</button>
          </div>
          <ControlsMap device={device}/>
          <div className="pause-actions">
            <button onClick={()=>setShowControls(false)}>DONE</button>
          </div>
        </div>
      </div>)}
    {playing&&wonderlandLoading&&kind==='campaign'&&chapterId===4&&(
      <div className="wonderland-loading" role="status"
        aria-label="Loading Chapter 4, Down the Rabbit Hole">
        <div className="wonderland-loading-caption">
          <small>CHAPTER 4 · WONDERLAND</small>
          <b>DOWN THE RABBIT HOLE</b>
          <span>The Red Queen has Alice. Rescue her.</span>
          <i className="wonderland-loading-bar"><em/></i>
        </div>
      </div>)}
    {playing&&hud&&!SHOT_MODE&&(<>
      {hud.br&&!completion?(<div className="br-minimal">
        <span>👥 {hud.br.alive} LEFT</span><span>🎯 {hud.kills} KILLS</span>
        <span>♥ {hud.health}</span>
        <button className="pause-btn" aria-label="Pause" onClick={()=>setPaused(true)}>❚❚</button>
      </div>):(<div className="hud">
        <span className={hud.onBeat?'beat on':'beat'}>● 120 BPM</span>
        <span>🎯 {hud.kills}</span>
        {!completion&&<button className="pause-btn" aria-label={device==='keyboard'?'Pause (Esc or P)':'Pause'}
          onClick={()=>setPaused(true)}>❚❚ <span>PAUSE</span></button>}
      </div>)}
      {hud.campaign&&!completion&&!hud.cinematic&&(<>
        <div className="objective-tracker">
          <span className="obj-arrow" style={{transform:`rotate(${hud.campaign.bearingRad}rad)`}}>◆</span>
          <span className="obj-text">
            <span className="obj-main">{hud.campaign.simpleLabel}</span>
            <span className="obj-sub">
              {hud.campaign.secLabel&&<b className="sec-badge">{hud.campaign.secLabel}</b>}
              {' '}{hud.campaign.progress} · {Math.round(hud.campaign.distM)}m
            </span>
          </span>
        </div>
        {hud.campaign.relicName&&(
          <div className={`relic-chip ${hud.campaign.relicOwned?'owned':'locked'}`}
            title={hud.campaign.relicTeach}>
            {hud.campaign.relicOwned?'◆':'◇'} {hud.campaign.relicName}
            {hud.campaign.relicOwned?'':' — SEC-2 shrine'}
          </div>)}
        <div key={`${hud.campaign.chapter}-${hud.campaign.objectiveIndex}`} className="mission-popup">
          <small>CHAPTER {hud.campaign.chapter} · OBJECTIVE {hud.campaign.objectiveIndex}/{hud.campaign.objectiveTotal}</small>
          <b>{hud.campaign.simpleLabel}</b><small>{hud.campaign.hint}</small>
        </div>
      </>)}
      {hud.boss&&!completion&&(
        <div className={`boss-bar ${hud.boss.state}`} role="status"
          aria-label={`${hud.boss.name}, round ${hud.boss.round} of ${hud.boss.roundsTotal}`}>
          <div className="boss-bar-head">
            <span className="boss-hearts" aria-hidden="true">
              {'♥'.repeat(hud.boss.hearts)}
              <i>{'♡'.repeat(hud.boss.roundsTotal-hud.boss.hearts)}</i>
            </span>
            <b>{hud.boss.name}</b>
            <span className="boss-round">
              {hud.boss.state==='transition'?'SHE LAUGHS — BAR REFILLING'
                :hud.boss.state==='staggered'?'HEART EXPOSED!'
                :`ROUND ${hud.boss.round} / ${hud.boss.roundsTotal}`}
            </span>
          </div>
          <div className="boss-bar-track">
            <span style={{width:`${Math.round(hud.boss.healthFrac*100)}%`}}/>
          </div>
          <small>ALICE'S CAGE {'▾'.repeat(hud.boss.cageNotches)}
            {'·'.repeat(3-hud.boss.cageNotches)} {hud.boss.cageNotches}/3 NOTCHES</small>
        </div>)}
      {hud.campaign&&hud.campaign.toastSeq>0&&!completion&&(
        <div key={hud.campaign.toastSeq} className="checkpoint-toast">
          {hud.campaign.toast}</div>)}
      {hud.cinematic&&!completion&&(
        <div className="cinematic" role="status"
          aria-label={`Cinematic: ${hud.cinematic.title}`}>
          <div className="cine-bar top"/>
          <div className="cine-caption">
            <small>{hud.cinematic.title.toUpperCase()}</small>
            {hud.cinematic.line&&(<p>
              <b>{hud.cinematic.speaker}</b> {hud.cinematic.line}</p>)}
          </div>
          <button className="cine-skip"
            onClick={()=>gameRef.current?.skipCinematic()}>
            SKIP ▸▸ <span>Enter / tap</span></button>
          <div className="cine-bar bottom"/>
        </div>)}
      {hud.mp&&!paused&&(<div className="mp-hud">
        <b>🌐 ROOM {hud.mp.code}</b> · {hud.mp.pingMs}ms
        {hud.mp.status!=='connected'&&<div>⚠ {hud.mp.status}…</div>}
        {[...hud.mp.players].sort((x,y)=>y.kills-x.kills).slice(0,8).map(pl=>(
          <div key={pl.id}>{pl.alive?'●':'☠'} {pl.bot?'🤖 ':''}{pl.name}
            {kind==='campaign'
              ?` — ♥${Math.round(pl.health)} ⛨${Math.round(pl.shield)}`
              :` — ${pl.kills}K / ${pl.deaths}D`}</div>))}
        {hud.mp.feed.slice(0,3).map((f,i)=><div key={i} style={{opacity:0.75}}>{f}</div>)}
      </div>)}
      {hud.demo&&!paused&&!completion&&(
        <div className="demo-badge" role="status">
          <b>{hud.demo.takeover?'✋ DEMO PAUSED — YOU HAVE CONTROL'
            :`▶ DEMO ${hud.demo.speed}× · ${hud.demo.camera.toUpperCase()}`}</b>
          <span>{hud.demo.action}{hud.demo.objective
            ?` · ${hud.demo.objective}`:''}</span>
          <span className="demo-btns">
            {hud.demo.takeover
              ?<button onClick={()=>gameRef.current?.resumeDemo()}>▶ RESUME DEMO</button>
              :<button onClick={()=>gameRef.current?.setDemo(false)}>■ STOP</button>}
            <button onClick={()=>gameRef.current?.cycleDemoSpeed()}>{hud.demo.speed}×</button>
            <button onClick={()=>gameRef.current?.setDemoCamera(
              hud.demo!.camera==='follow'?'cinematic':'follow')}>🎥</button>
          </span>
        </div>)}
      {hud.radar&&!paused&&!completion&&!hud.cinematic&&(
        <RadarView radar={hud.radar} belowMp={!!hud.mp}/>)}
      {hud.envPrompt&&!paused&&!completion&&(
        <div className={`env-prompt${hud.inCover?' cover':''}${hud.inRiver?' river':''}`}>
          {hud.envPrompt}
          {hud.envPromptKind==='tutorial'&&(
            <button className="env-prompt-x" aria-label="Dismiss tip"
              onClick={()=>gameRef.current?.dismissPrompt()}>✕</button>)}
        </div>)}
      <div className="crosshair" style={{'--spread':`${6+Math.min(16,hud.speed*1.6)}px`} as React.CSSProperties}>
        <i className="ch t"/><i className="ch b"/><i className="ch l"/><i className="ch r"/><i className="ch dot"/>
      </div>
      {hud.hitSeq>0&&<div key={hud.hitSeq}
        className={`hitmarker${hud.hitKill?' kill':''}${hud.hitResonance?' resonance':''}`}>
        {hud.hitHeadshot?'✕':'╳'}</div>}
      {hud.hurtSeq>0&&<div key={`hurt${hud.hurtSeq}`} className="hurt-arc"
        style={{transform:`translate(-50%,-50%) rotate(${hud.hurtAngle}rad)`}}/>}
      <div className="hud-bl">
        <div className="bar shield"><span style={{width:`${hud.shield}%`}}/><b>SHIELD {hud.shield}</b></div>
        <div className="bar health"><span style={{width:`${hud.health}%`}}/><b>HP {hud.health}</b></div>
        <div className="move-state">
          <span className={hud.abilityReady?'ready':''}>{device==='keyboard'?'[Q] ':device==='touch'?'✦ ':'RB '}{hud.abilityName} {hud.abilityReady?'● READY':'○…'}</span>
          <span className={hud.dashReady?'ready':''}>DASH {hud.dashReady?'●':'○'}</span>
          <span>{hud.sliding?'SLIDING':hud.sprinting?'SPRINT':`${hud.speed.toFixed(1)} m/s`}</span>
        </div>
      </div>
      <div className="hud-br">
        <div className="weapon-slots">{hud.loadoutIndices.map((wi,slot)=>(
          <span key={slot} title={WEAPONS[wi]?.name}
            className={wi===hud.weaponIndex?'slot on':'slot'}>{slot===0?'✦1':slot+1}</span>))}</div>
        <div className="weapon-name">{hud.weaponName}
          {equippedLook&&equippedLook.weaponId===WEAPONS[hud.weaponIndex]?.id
            ?` · ${equippedLook.name.split('—')[1]?.trim()??''}`:''}</div>
        <div className="ammo">{hud.reloading?'RELOADING…':<>{hud.ammo}<small> / {hud.mag} · {hud.reserveAmmo===null?'∞':hud.reserveAmmo} reserve</small></>}</div>
        <div className="grenade-hud" title={hud.grenadeName}>💣 {hud.grenadeName} ×{hud.grenades}/{hud.grenadeMax} <small>{device==='gamepad'?'[LB]':'[G]'}</small></div>
      </div>
      {hud.br&&!completion&&(<>
        <div className="kill-feed">{hud.br.killFeed.map((k,i)=>
          <div key={`${k}-${i}`}>{k}</div>)}</div>
        {hud.br.toastSeq>0&&<div key={hud.br.toastSeq}
          className="checkpoint-toast">{hud.br.toast}</div>}
      </>)}
      {hud.br?.finished&&!completion&&(
      <div className="pause-overlay" role="dialog" aria-label="Battle Royale result">
        <div className="pause-panel complete-panel" tabIndex={-1} onKeyDown={scrollKeys}>
          <div className="kicker">BATTLE ROYALE — BOT LOBBY</div>
          <h2>{hud.br.placement===1?'🏆 LAST DREAMER STANDING':`#${hud.br.placement} OF ${hud.br.total}`}</h2>
          <p className="sub">{hud.kills} eliminations · {hud.br.alive} still dreaming
            {hud.br.winnerName&&hud.br.placement!==1?` · winner ${hud.br.winnerName}`:''}
            {' '}· placement coins banked</p>
          <div className="kill-feed static">{hud.br.killFeed.map((k,i)=>
            <div key={`${k}-${i}`}>{k}</div>)}</div>
          <button className="tile big" onClick={()=>start('br')}>
            <b>▶ DROP AGAIN</b><small>Fresh lobby, same arena</small></button>
          <button className="tile" onClick={()=>start('practice')}>
            <b>🎯 PRACTICE WAVES</b><small>Offline wave training</small></button>
          <div className="pause-actions">
            <button onClick={exitToMenu}>BACK TO MENU</button>
          </div>
        </div>
      </div>)}
      {hud.needsClick&&device==='keyboard'&&!paused&&!completion&&!hud.br?.finished&&(
        <div className="click-to-play"><b>CLICK TO PLAY</b>
          <small>Mouse aim + fire · WASD move · Shift sprint · Alt dash · Ctrl slide · Esc/P pause</small></div>)}
      {hud.aimMode==='drag'&&device==='keyboard'&&!paused&&!completion&&(
        <button className="drag-chip" onClick={()=>input.requestAim()}>
          DRAG AIM — hold + drag to aim/fire · click to lock mouse</button>)}
      <footer className="promptbar game">
        {GAME_PROMPTS[device].map(p=><span key={p}>{p}</span>)}
        <span className="device">{device.toUpperCase()} · all inputs live</span>
      </footer>
      <VirtualGamepad visible={(device==='touch'&&!paused&&!completion&&!hud.br?.finished)||rearrange}
        rearrange={rearrange} settings={settings}
        onLayoutChange={layout=>patchSettings({layout})}/>
      {completion&&(
      <div className="pause-overlay" role="dialog" aria-label="Chapter complete">
        <div className="pause-panel complete-panel" tabIndex={-1} onKeyDown={scrollKeys}>
          <div className="kicker">CHAPTER {completion.result.chapter} COMPLETE</div>
          <h2>🏰 {CAMPAIGN.find(c=>c.id===completion.result.chapter)?.title.toUpperCase()} COMPLETE</h2>
          <div className="complete-stars">{'★'.repeat(completion.stars)}
            {'☆'.repeat(3-completion.stars)}</div>
          <p className="sub">Time {formatClock(completion.result.timeSec)} (par {formatClock(CAMPAIGN.find(c=>c.id===completion.result.chapter)?.parTimeSec??120)}) ·
            {' '}{completion.result.kills} down · {completion.result.deaths} deaths
            {completion.rewardCoins>0?` · +● ${completion.rewardCoins}`:' · replay — reward already claimed'}</p>
          {completion.relicName&&(<p className="sub">🔓 UNLOCKABLE — {completion.relicName} is yours, permanently.</p>)}
          {completion.newlyUnlockedArenas.map(a=>(
            <div key={a} className="unlock-banner">
              🔓 {WORLDS.find(w=>w.id===a)?.name.toUpperCase()} ARENA UNLOCKED
              <small>Arena Slayer is open — progress saved on this device.</small></div>))}
          <button className="tile big" onClick={()=>start('br')}>
            <b>▶ PLAY BATTLE ROYALE</b>
            <small>Bot lobby in the layer you just earned · waves live in Practice</small></button>
          {completion.result.chapter<6&&(
          <button className="tile big" onClick={()=>start('campaign',completion.result.chapter+1)}>
            <b>▶ NEXT — CHAPTER {completion.result.chapter+1}</b>
            <small>{CAMPAIGN[completion.result.chapter]?.title} · {CAMPAIGN[completion.result.chapter]?.goal.label}</small></button>)}
          <button className="tile" onClick={()=>start('campaign',completion.result.chapter)}>
            <b>↻ REPLAY CHAPTER {completion.result.chapter}</b><small>Beat your time for 3★</small></button>
          <div className="pause-actions">
            <button onClick={exitToMenu}>BACK TO MENU</button>
          </div>
        </div>
      </div>)}
      {paused&&!rearrange&&!completion&&!hud.br?.finished&&(
      <div className="pause-overlay" role="dialog" aria-label="Pause menu">
        <div className="pause-panel" tabIndex={-1} onKeyDown={scrollKeys}>
          <div className="kicker">{kind==='campaign'?'CAMPAIGN · PAUSED':'ARENA · LIVE MENU'}</div>
          <h2>{kind==='campaign'?'❚❚ PAUSED':'❚❚ LIVE MENU'}</h2>
          <p className="sub">{kind==='campaign'
            ?'Campaign sim is frozen — nothing moves, shoots, or ticks until you resume.'
            :'The match keeps running behind this menu — bots, ring, beat and damage are live. Resume fast.'}</p>
          {kind==='campaign'&&hud.campaign?.relicName&&(
            <p className="sub relic-pause-line">
              {hud.campaign.relicOwned?'◆':'◇'} {hud.campaign.relicName}
              {' — '}{hud.campaign.relicTeach}</p>)}
          <button className="tile big" autoFocus onClick={()=>resume(true)}><b>▶ RESUME</b>
            <small>{device==='gamepad'?'Menu':device==='touch'?'Tap':'Esc / P'} also resumes</small></button>
          {pauseSection==='main'&&(<>
          <button className="tile" onClick={()=>start(kind)}><b>↻ RESTART {kind==='campaign'?'CHAPTER':'ARENA'}</b>
            <small>{kind==='campaign'?'Back to Point A — checkpoints reset':kind==='br'?'Fresh 12-dreamer lobby, full shield':'Fresh waves, full shield'}</small></button>
          <button className="tile" onClick={()=>{toggleDemo();resume()}}>
            <b>▶ DEMO MODE — {demoPrefs.enabled?(hud?.demo?.takeover?'RESUME PILOT':'ON (tap = off)'):'OFF (tap = on)'}</b>
            <small>Pilot drives, god mode, objective-aware · any input takes over · [Y] speed {demoPrefs.speed}× · [V] {demoPrefs.camera} camera</small></button>
          <div className="pause-actions">
            <button onClick={()=>gameRef.current?.cycleDemoSpeed()}>DEMO SPEED {demoPrefs.speed}×</button>
            <button onClick={()=>gameRef.current?.setDemoCamera(
              demoPrefs.camera==='follow'?'cinematic':'follow')}>
              CAMERA: {demoPrefs.camera.toUpperCase()}</button>
          </div>
          <button className="tile" onClick={()=>setPauseSection('controls')}><b>🎮 CONTROLS</b>
            <small>Halo layout · sensitivity · every button</small></button>
          <button className="tile" onClick={()=>setPauseSection('settings')}><b>⚙ SETTINGS</b>
            <small>Difficulty · audio · accessibility</small></button>
          <button className="tile" onClick={()=>setPauseSection('save')}><b>💾 SAVE / EXIT</b>
            <small>Export · import · bug report · exit</small></button>
          <p className="sub">{device==='gamepad'?'D-pad / stick navigate · A select · B back · LB/RB sections · Menu resume':'Esc/P resume'}</p>
          </>)}
          {pauseSection!=='main'&&(
          <button className="tile" onClick={()=>setPauseSection('main')}><b>◀ BACK</b>
            <small>{device==='gamepad'?'B also goes back':''}</small></button>)}
          {pauseSection==='controls'&&(<>
          <button className="tile" onClick={()=>setRearrange(true)}><b>✥ REARRANGE TOUCH BUTTONS</b>
            <small>Hold any touch button 3 seconds, then drag it.</small></button>
          <h3>CONTROLS</h3>
          <Slider label="Mouse sensitivity" value={settings.mouseSensitivity}
            min={0.2} max={3} step={0.05} format={v=>`${v.toFixed(2)}×`}
            onChange={v=>patchSettings({mouseSensitivity:v})}/>
          <Slider label="ADS sensitivity" value={settings.adsSensitivity}
            min={0.3} max={1.2} step={0.05} format={v=>`${v.toFixed(2)}×`}
            onChange={v=>patchSettings({adsSensitivity:v})}/>
          <Slider label="Touch look sensitivity" value={settings.touchSensitivity}
            min={0.3} max={3} step={0.05} format={v=>`${v.toFixed(2)}×`}
            onChange={v=>patchSettings({touchSensitivity:v})}/>
          <Slider label="Controller look sensitivity" value={settings.gamepadSensitivity}
            min={0.3} max={3} step={0.05} format={v=>`${v.toFixed(2)}×`}
            onChange={v=>patchSettings({gamepadSensitivity:v})}/>
          <Slider label="Touch button size" value={settings.buttonScale}
            min={0.75} max={1.35} step={0.05} format={v=>`${Math.round(v*100)}%`}
            onChange={v=>patchSettings({buttonScale:v})}/>
          <Slider label="Touch button opacity" value={settings.buttonOpacity}
            min={0.35} max={1} step={0.05} format={v=>`${Math.round(v*100)}%`}
            onChange={v=>patchSettings({buttonOpacity:v})}/>
          <h3>CONTROLS MAP — HALO LAYOUT</h3>
          <ControlsMap device={device}/>
          <div className="pause-actions">
            <button onClick={()=>patchSettings({...DEFAULT_SETTINGS,
              layout:structuredClone(DEFAULT_LAYOUT)})}>RESET CONTROLS</button>
          </div>
          </>)}
          {pauseSection==='settings'&&(<>
          <h3>GAME / AUDIO / ACCESSIBILITY</h3>
          <label className="ctl-row"><span>Difficulty</span>
            <select value={save.difficulty} onChange={e=>setSave(s=>({...s,
              difficulty:e.target.value as Save['difficulty']}))}>
              <option value="rookie">Rookie</option>
              <option value="standard">Standard</option>
              <option value="nightmare">Nightmare</option></select><b/></label>
          <Slider label="Audio volume" value={save.audioVolume} min={0} max={1} step={0.05}
            format={v=>`${Math.round(v*100)}%`}
            onChange={v=>{setSave(s=>({...s,audioVolume:v}));audio.setVolume(v)}}/>
          <label className="ctl-row check"><span>Mute audio</span>
            <input type="checkbox" checked={save.muted}
              onChange={e=>{setSave(s=>({...s,muted:e.target.checked}));audio.setMuted(e.target.checked)}}/></label>
          <label className="ctl-row check"><span>Reduced flash</span>
            <input type="checkbox" checked={save.reducedFlash}
              onChange={e=>setSave(s=>({...s,reducedFlash:e.target.checked}))}/></label>
          <label className="ctl-row check"><span>Reduced motion (bob)</span>
            <input type="checkbox" checked={save.reducedMotion}
              onChange={e=>setSave(s=>({...s,reducedMotion:e.target.checked}))}/></label>
          <label className="ctl-row check"><span>Invert Y (look)</span>
            <input type="checkbox" checked={settings.invertY}
              onChange={e=>patchSettings({invertY:e.target.checked})}/></label>
          </>)}
          {pauseSection==='save'&&(<>
          <h3>SAVE</h3>
          <div className="pause-actions">
            <button onClick={()=>{const b=new Blob([exportSave(save)],{type:'application/json'});
              const a=document.createElement('a');a.href=URL.createObjectURL(b);
              a.download='dreamfall-save.json';a.click()}}>EXPORT SAVE</button>
            <button onClick={()=>{const i=document.createElement('input');i.type='file';
              i.accept='.json';i.onchange=async()=>{const f=i.files?.[0];if(!f)return;
                const imported=importSave(await f.text());
                if(imported)setSave(imported);else alert('Save file not recognized — current save kept.')};
              i.click()}}>IMPORT SAVE</button>
            <button onClick={()=>{const b=new Blob([bugReport(save,{world:sessionWorld,
              chapter:kind==='campaign'?chapterId:undefined,build:BUILD_VERSION})],
              {type:'application/json'});const a=document.createElement('a');
              a.href=URL.createObjectURL(b);a.download='dreamfall-bug-report.json';a.click()}}>
              BUG REPORT</button>
          </div>
          <p className="sub">Known issues: private-room multiplayer + bots, procedural art,
            synth audio, phone perf varies — quality scaler adapts resolution/shadows/bloom.
            Build {BUILD_VERSION}.</p>
          <div className="pause-actions">
            <button className="danger" onClick={exitToMenu}>EXIT TO MENU</button>
          </div>
          </>)}
        </div>
      </div>)}
      {rearrange&&(
      <div className="rearrange-bar" role="dialog" aria-label="Rearrange buttons">
        <b>✥ REARRANGE</b>
        <span>Hold any button <b>3 seconds</b> until it lifts, drag, release to place. Layout saves automatically.</span>
        <button onClick={()=>patchSettings({layout:structuredClone(DEFAULT_LAYOUT)})}>RESET LAYOUT</button>
        <button className="done" onClick={()=>setRearrange(false)}>DONE</button>
      </div>)}
    </>)}
  </div>);
}
