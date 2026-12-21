import {useEffect,useRef,useState} from 'react';
import {input} from '../input/InputManager';
import type {Action} from '../input/actions';
import {HOLD_TO_DRAG_MS,clamp,type ControlSettings,type PadButtonId,type PadPos} from '../input/controls';
import {TouchTracker} from '../input/touchControls';
/** Mobile-first touch controls (beta8, Fortnite-informed + Chris variant):
 *  large lower-left TOUCHPAD: touch anywhere in zone, swipe+hold direction
 *  = move (up=forward, down=back, left/right strafe; far=sprint).
 *  Swipe anywhere else (right/top) = camera. Big FIRE lower-right thumb,
 *  jump/ads beside it, small secondary cluster. No D-pad, no fixed stick
 *  (fixed stick was the only-right/forward bug surface). Rearrange: hold
 *  button 3s in settings, drag. */
interface Unit{id:PadButtonId;glyph:string;label:string;action:Action;kind:string}
const UNITS:Unit[]=[
 {id:'fire',glyph:'◎',label:'FIRE',action:'fire',kind:'fire'},
 {id:'jump',glyph:'▲',label:'JUMP',action:'jump',kind:'face'},
 {id:'ads',glyph:'⌖',label:'AIM',action:'ads',kind:'face'},
 {id:'reload',glyph:'↻',label:'RELOAD',action:'reload',kind:'small'},
 {id:'weapon',glyph:'⇄',label:'WEAPON',action:'weaponNext',kind:'small'},
 {id:'ability',glyph:'✦',label:'ABILITY',action:'ability',kind:'small'},
 {id:'dash',glyph:'»',label:'DASH',action:'dash',kind:'small'},
 {id:'slide',glyph:'▼',label:'SLIDE',action:'slide',kind:'small'},
 {id:'weaveWall',glyph:'▦',label:'WALL',action:'dreamweaveWall',kind:'small'},
 {id:'weaveRamp',glyph:'◢',label:'RAMP',action:'dreamweaveRamp',kind:'small'},
 {id:'grenade',glyph:'●',label:'GRENADE',action:'grenade',kind:'small'},
];
const buzz=(ms:number)=>{try{navigator.vibrate?.(ms)}catch{}};
export function VirtualGamepad({visible,rearrange,settings,onLayoutChange}:{
 visible:boolean;rearrange:boolean;settings:ControlSettings;
 onLayoutChange:(l:Record<PadButtonId,PadPos>)=>void}){
 const [pressed,setPressed]=useState<ReadonlySet<string>>(new Set());
 const [pad,setPad]=useState<{x:number;y:number;dx:number;dy:number}|null>(null);
 const [preview,setPreview]=useState<Record<PadButtonId,PadPos>|null>(null);
 const [holdUi,setHoldUi]=useState<{id:PadButtonId;progress:number;dragging:boolean}|null>(null);
 const hold=useRef<any>(null); const tracker=useRef(new TouchTracker()); const counts=useRef(new Map<Action,number>());
 const sprint=useRef(false); const layout=preview??settings.layout;
 const press=(a:Action)=>{counts.current.set(a,(counts.current.get(a)??0)+1);input.touch.buttons.add(a)};
 const release=(a:Action)=>{const n=(counts.current.get(a)??1)-1;
  if(n<=0){counts.current.delete(a);input.touch.buttons.delete(a)}else counts.current.set(a,n)};
 const clear=()=>{input.touch.buttons.clear();input.touch.moveX=0;input.touch.moveY=0;
  counts.current.clear();sprint.current=false;tracker.current.clear();
  setPressed(new Set());setPad(null)};
 useEffect(()=>{if(!visible||rearrange)clear()},[visible,rearrange]);
 if(!visible)return null;
 const setOn=(k:string,on:boolean)=>setPressed(p=>{const n=new Set(p);on?n.add(k):n.delete(k);return n});
 const cancelHold=()=>{if(hold.current)cancelAnimationFrame(hold.current.raf);hold.current=null;setHoldUi(null);setPreview(null)};
 const startHold=(u:Unit,e:React.PointerEvent)=>{cancelHold();
  const h={id:u.id,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,startT:performance.now(),dragging:false,raf:0};
  hold.current=h;setHoldUi({id:u.id,progress:0,dragging:false});
  const tick=()=>{if(hold.current!==h)return;const p=Math.min(1,(performance.now()-h.startT)/HOLD_TO_DRAG_MS);
   if(p>=1){h.dragging=true;buzz(35);setHoldUi({id:h.id,progress:1,dragging:true});return}
   setHoldUi({id:h.id,progress:p,dragging:false});h.raf=requestAnimationFrame(tick)};h.raf=requestAnimationFrame(tick)};
 const moveHold=(e:React.PointerEvent)=>{const h=hold.current;if(!h||e.pointerId!==h.pointerId)return;
  if(!h.dragging){if(Math.hypot(e.clientX-h.startX,e.clientY-h.startY)>16)cancelHold();return}
  setPreview({...settings.layout,[h.id]:{x:clamp(e.clientX/innerWidth,.04,.96),y:clamp(e.clientY/innerHeight,.05,.95)}})};
 const endHold=(e:React.PointerEvent)=>{const h=hold.current;if(!h||e.pointerId!==h.pointerId)return;
  if(h.dragging&&preview)onLayoutChange(preview);cancelHold()};
 // Touch zones (logic unit-tested in input/touchControls.ts): the
 // lower-left touchpad owns its pointer, swipe-elsewhere owns the
 // look pointer, buttons own theirs — all thumbs at once. The held
 // vector persists while the thumb is still (swipe-and-hold).
 const applyVector=()=>{const v=tracker.current.vector;
  input.touch.moveX=v.moveX;input.touch.moveY=v.moveY;
  if(v.sprint&&!sprint.current){sprint.current=true;press('sprint')}
  else if(!v.sprint&&sprint.current){sprint.current=false;release('sprint')}
  const o=tracker.current.moveOrigin;
  setPad(o?{x:o.x,y:o.y,dx:v.nubX,dy:v.nubY}:null)};
 const zoneDown=(zone:'move'|'look')=>(e:React.PointerEvent)=>{
  if(e.pointerType!=='touch'){input.noteMouse();return}
  e.preventDefault();input.noteTouch();
  if(tracker.current.down(zone,e.pointerId,e.clientX,e.clientY)){
   try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}catch{}
   if(zone==='move')applyVector()}};
 const zoneMove=(e:React.PointerEvent)=>{
  if(e.pointerType!=='touch')return;
  const r=tracker.current.movePointer(e.pointerId,e.clientX,e.clientY);
  if(!r)return;
  if(r.zone==='move')applyVector();
  else{input.touch.lookX+=(r.lookDX??0);input.touch.lookY+=(r.lookDY??0)}};
 const zoneUp=(e:React.PointerEvent)=>{
  if(tracker.current.up(e.pointerId)==='move')applyVector()};
 return(<div className={`vgamepad${rearrange?' rearrange':''}`}
  aria-label="Touch controls: lower-left touchpad moves, swipe elsewhere looks"
  style={{'--vg-scale':settings.buttonScale,'--vg-opacity':rearrange?1:settings.buttonOpacity} as React.CSSProperties}>
  {!rearrange&&<div className="vg-look" aria-hidden="true"
   onPointerDown={zoneDown('look')} onPointerMove={zoneMove}
   onPointerUp={zoneUp} onPointerCancel={zoneUp}
   onLostPointerCapture={zoneUp}/>}
  {!rearrange&&<div className="vg-touchpad" aria-label="Move touchpad: swipe and hold"
   onPointerDown={zoneDown('move')} onPointerMove={zoneMove}
   onPointerUp={zoneUp} onPointerCancel={zoneUp}
   onLostPointerCapture={zoneUp}
   onContextMenu={e=>e.preventDefault()}>
   <span className="vg-pad-hint">MOVE<br/><small>swipe + hold</small></span>
   {pad&&<><span className="vg-pad-origin" style={{left:pad.x,top:pad.y}}/>
    <span className="vg-pad-nub" style={{left:pad.x+pad.dx,top:pad.y+pad.dy}}/></>}
  </div>}
  {UNITS.map(u=>{const pos=layout[u.id];const holding=holdUi?.id===u.id;
   return(<div key={u.id} role="button" aria-label={u.label}
    className={`vg-unit vg-${u.kind} vg-${u.id}${pressed.has(u.id)?' on':''}${holding?' holding':''}`}
    style={{left:`${pos.x*100}%`,top:`${pos.y*100}%`,'--hold':holding?holdUi.progress:0} as React.CSSProperties}
    onPointerDown={e=>{if(!rearrange&&e.pointerType!=='touch'){input.noteMouse();return}
     e.preventDefault();try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}catch{}
     if(rearrange){startHold(u,e);return}press(u.action);setOn(u.id,true);buzz(6)}}
    onPointerMove={e=>{if(rearrange)moveHold(e)}}
    onPointerUp={e=>{if(rearrange){endHold(e);return}release(u.action);setOn(u.id,false)}}
    onPointerCancel={e=>{if(rearrange){cancelHold();return}release(u.action);setOn(u.id,false)}}
    onLostPointerCapture={()=>{if(!rearrange){release(u.action);setOn(u.id,false)}}}
    onContextMenu={e=>e.preventDefault()}>
    <b>{u.glyph}</b><small>{u.label}</small>
    {rearrange&&<span className="vg-tag">{holding&&!holdUi.dragging?`HOLD ${Math.ceil((1-holdUi.progress)*3)}…`:holding?'DRAG':u.label}</span>}
   </div>)})}
 </div>);
}
