import {useEffect,useRef,useState} from 'react';
import {input} from '../input/InputManager';
import type {Action} from '../input/actions';
import {HOLD_TO_DRAG_MS,clamp,type ControlSettings,type PadButtonId,type PadPos} from '../input/controls';
/** Premium Xbox-style virtual controller.
 *  Layout mirrors a physical pad (same mapping as GAMEPAD_BINDINGS):
 *  LT ADS · LB dash · RT fire · RB weapon across the top, Y/X/B/A diamond
 *  bottom-right (ability/reload/slide/jump), left stick (push far = L3
 *  sprint), D-pad for dreamweave/grenade/melee, drag anywhere else to look.
 *  Multi-touch throughout (stick + look + fire at once), pointer-capture so
 *  slides off a button don't stick it, haptic tick on press.
 *
 *  REARRANGE (settings mode only): hold any unit 3 s — progress ring fills —
 *  then drag it anywhere and release to place; layout persists as viewport
 *  fractions. Long-press does NOT exist in gameplay: holding RT just fires,
 *  so there is no fire-vs-drag conflict to solve mid-match. */
interface Unit{id:PadButtonId;glyph:string;label:string;action?:Action;
  kind:'trigger'|'bumper'|'face'|'stick'|'dpad'}
const UNITS:Unit[]=[
  {id:'ads',glyph:'LT',label:'ADS',action:'ads',kind:'trigger'},
  {id:'dash',glyph:'LB',label:'DASH',action:'dash',kind:'bumper'},
  {id:'fire',glyph:'RT',label:'FIRE',action:'fire',kind:'trigger'},
  {id:'weapon',glyph:'RB',label:'WEAPON',action:'weaponNext',kind:'bumper'},
  {id:'ability',glyph:'Y',label:'ABILITY',action:'ability',kind:'face'},
  {id:'reload',glyph:'X',label:'RELOAD',action:'reload',kind:'face'},
  {id:'slide',glyph:'B',label:'SLIDE',action:'slide',kind:'face'},
  {id:'jump',glyph:'A',label:'JUMP',action:'jump',kind:'face'},
  {id:'stick',glyph:'◉',label:'MOVE · push = sprint',kind:'stick'},
  {id:'dpad',glyph:'✚',label:'D-PAD',kind:'dpad'},
];
const DPAD:{dir:string;glyph:string;label:string;action:Action}[]=[
  {dir:'up',glyph:'▲',label:'Weave wall',action:'dreamweaveWall'},
  {dir:'right',glyph:'▶',label:'Weave ramp',action:'dreamweaveRamp'},
  {dir:'down',glyph:'▼',label:'Grenade',action:'grenade'},
  {dir:'left',glyph:'◀',label:'Melee',action:'melee'},
];
const buzz=(ms:number)=>{try{navigator.vibrate?.(ms)}catch{/* no haptics */}};
interface Hold{id:PadButtonId;pointerId:number;startX:number;startY:number;
  startT:number;dragging:boolean;raf:number}
export function VirtualGamepad({visible,rearrange,settings,onLayoutChange}:{
  visible:boolean;rearrange:boolean;settings:ControlSettings;
  onLayoutChange:(layout:Record<PadButtonId,PadPos>)=>void;
}){
  const [pressed,setPressed]=useState<ReadonlySet<string>>(new Set());
  const [stickVec,setStickVec]=useState({x:0,y:0});
  const [preview,setPreview]=useState<Record<PadButtonId,PadPos>|null>(null);
  const [holdUi,setHoldUi]=useState<{id:PadButtonId;progress:number;dragging:boolean}|null>(null);
  const hold=useRef<Hold|null>(null);
  const stickPointer=useRef<number|null>(null);
  const lookPointer=useRef<{id:number;x:number;y:number}|null>(null);
  const actionCount=useRef(new Map<Action,number>());
  const stickSprint=useRef(false);
  const layout=preview??settings.layout;

  const pressAction=(a:Action)=>{
    actionCount.current.set(a,(actionCount.current.get(a)??0)+1);
    input.touch.buttons.add(a);
  };
  const releaseAction=(a:Action)=>{
    const n=(actionCount.current.get(a)??1)-1;
    if(n<=0){actionCount.current.delete(a);input.touch.buttons.delete(a)}
    else actionCount.current.set(a,n);
  };
  const clearTouch=()=>{
    input.touch.buttons.clear();input.touch.moveX=0;input.touch.moveY=0;
    actionCount.current.clear();stickSprint.current=false;stickPointer.current=null;lookPointer.current=null;
    setPressed(new Set());setStickVec({x:0,y:0});
  };
  // Entering rearrange / hiding the pad must never leave a button stuck on.
  useEffect(()=>{if(!visible||rearrange)clearTouch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[visible,rearrange]);
  useEffect(()=>()=>{if(hold.current)cancelAnimationFrame(hold.current.raf)},[]);
  if(!visible)return null;

  const setOn=(key:string,on:boolean)=>setPressed(prev=>{
    const next=new Set(prev);if(on)next.add(key);else next.delete(key);return next});

  // --- rearrange: hold 3 s, then drag (settings mode only) ---
  const cancelHold=()=>{
    if(hold.current)cancelAnimationFrame(hold.current.raf);
    hold.current=null;setHoldUi(null);setPreview(null);
  };
  const startHold=(unit:Unit,e:React.PointerEvent)=>{
    cancelHold();
    const h:Hold={id:unit.id,pointerId:e.pointerId,startX:e.clientX,
      startY:e.clientY,startT:performance.now(),dragging:false,raf:0};
    hold.current=h;setHoldUi({id:unit.id,progress:0,dragging:false});
    const tick=()=>{
      if(hold.current!==h)return;
      const p=Math.min(1,(performance.now()-h.startT)/HOLD_TO_DRAG_MS);
      if(p>=1){h.dragging=true;buzz(35);
        setHoldUi({id:h.id,progress:1,dragging:true});return}
      setHoldUi({id:h.id,progress:p,dragging:false});
      h.raf=requestAnimationFrame(tick);
    };
    h.raf=requestAnimationFrame(tick);
  };
  const moveHold=(e:React.PointerEvent)=>{
    const h=hold.current;if(!h||e.pointerId!==h.pointerId)return;
    if(!h.dragging){
      // Moving before the 3 s hold completes cancels it — deliberate lifts only.
      if(Math.hypot(e.clientX-h.startX,e.clientY-h.startY)>16)cancelHold();
      return;
    }
    setPreview({...settings.layout,[h.id]:{
      x:clamp(e.clientX/innerWidth,0.04,0.96),
      y:clamp(e.clientY/innerHeight,0.05,0.95)}});
  };
  const endHold=(e:React.PointerEvent)=>{
    const h=hold.current;if(!h||e.pointerId!==h.pointerId)return;
    if(h.dragging&&preview)onLayoutChange(preview);
    cancelHold();
  };

  // --- gameplay stick ---
  const moveStick=(e:React.PointerEvent)=>{
    const r=(e.currentTarget as HTMLElement).getBoundingClientRect();
    let dx=(e.clientX-(r.left+r.width/2))/(r.width/2);
    let dy=(e.clientY-(r.top+r.height/2))/(r.height/2);
    const mag=Math.hypot(dx,dy);
    if(mag>1){dx/=mag;dy/=mag}
    const m=Math.min(1,mag),dead=0.12;
    const scaled=m<dead?0:(m-dead)/(1-dead);
    const ux=m>0.001?dx/m:0,uy=m>0.001?dy/m:0;
    input.touch.moveX=ux*scaled;input.touch.moveY=-uy*scaled;
    if(m>0.92&&!stickSprint.current){stickSprint.current=true;pressAction('sprint')}
    else if(m<=0.92&&stickSprint.current){stickSprint.current=false;releaseAction('sprint')}
    setStickVec({x:dx*40,y:dy*40});
  };
  const endStick=()=>{
    stickPointer.current=null;input.touch.moveX=0;input.touch.moveY=0;
    if(stickSprint.current){stickSprint.current=false;releaseAction('sprint')}
    setStickVec({x:0,y:0});setOn('stick',false);
  };

  const unitHandlers=(unit:Unit)=>({
    onPointerDown:(e:React.PointerEvent)=>{
      // Gameplay pad is touch-only: a mouse/pen press means the player
      // switched back to keyboard/mouse — hand the device back (pad
      // hides) instead of firing touch buttons with the mouse.
      // Rearrange mode still allows mouse drags on PC.
      if(!rearrange&&e.pointerType!=='touch'){input.noteMouse();return}
      e.preventDefault();
      try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}catch{/* ok */}
      if(rearrange){startHold(unit,e);return}
      if(unit.kind==='stick'){stickPointer.current=e.pointerId;setOn('stick',true);moveStick(e)}
      else if(unit.action){pressAction(unit.action);setOn(unit.id,true);buzz(6)}
    },
    onPointerMove:(e:React.PointerEvent)=>{
      if(rearrange){moveHold(e);return}
      if(unit.kind==='stick'&&stickPointer.current===e.pointerId)moveStick(e);
    },
    onPointerUp:(e:React.PointerEvent)=>{
      if(rearrange){endHold(e);return}
      if(unit.kind==='stick'&&stickPointer.current===e.pointerId)endStick();
      else if(unit.action){releaseAction(unit.action);setOn(unit.id,false)}
    },
    onPointerCancel:(e:React.PointerEvent)=>{
      if(rearrange){cancelHold();return}
      if(unit.kind==='stick'&&stickPointer.current===e.pointerId)endStick();
      else if(unit.action){releaseAction(unit.action);setOn(unit.id,false)}
    },
    onContextMenu:(e:React.MouseEvent)=>e.preventDefault(),
  });

  return(<div className={`vgamepad${rearrange?' rearrange':''}`}
    aria-label={rearrange?'Rearrange touch buttons':'Virtual Xbox-style controller'}
    style={{'--vg-scale':settings.buttonScale,
      '--vg-opacity':rearrange?1:settings.buttonOpacity} as React.CSSProperties}>
    {!rearrange&&<div className="vg-look" aria-hidden="true"
      onPointerDown={e=>{
        if(e.pointerType!=='touch'){input.noteMouse();return}
        lookPointer.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}catch{/* ok */}}}
      onPointerMove={e=>{const l=lookPointer.current;
        if(e.pointerType!=='touch'||!l||l.id!==e.pointerId)return;
        input.touch.lookX+=clamp(e.clientX-l.x,-90,90);
        input.touch.lookY+=clamp(e.clientY-l.y,-90,90);
        lookPointer.current={id:e.pointerId,x:e.clientX,y:e.clientY}}}
      onPointerUp={e=>{if(lookPointer.current?.id===e.pointerId)lookPointer.current=null}}
      onPointerCancel={e=>{if(lookPointer.current?.id===e.pointerId)lookPointer.current=null}}/>}
    {UNITS.map(unit=>{
      const pos=layout[unit.id];
      const holding=holdUi?.id===unit.id;
      return(<div key={unit.id} role="button"
        aria-label={rearrange?`Hold 3 seconds then drag: ${unit.label}`:unit.label}
        className={`vg-unit vg-${unit.kind} vg-${unit.id}`+
          `${pressed.has(unit.id)?' on':''}${holding?' holding':''}`+
          `${holding&&holdUi.dragging?' dragging':''}`}
        style={{left:`${pos.x*100}%`,top:`${pos.y*100}%`,
          '--hold':holding?holdUi.progress:0} as React.CSSProperties}
        {...unitHandlers(unit)}>
        {unit.kind==='stick'?(<>
          <span className="vg-stick-ring"/>
          <span className="vg-stick-nub"
            style={{transform:`translate(calc(-50% + ${stickVec.x}px),calc(-50% + ${stickVec.y}px))`}}/>
          <small className="vg-under">MOVE · push = sprint</small>
        </>):unit.kind==='dpad'?(<>
          <span className="vg-dpad-inner">{DPAD.map(d=>(
            <span key={d.dir} role="button" aria-label={d.label}
              className={`vg-dpad-btn ${d.dir}${pressed.has(`dpad-${d.dir}`)?' on':''}`}
              onPointerDown={e=>{if(rearrange)return;e.stopPropagation();
                if(e.pointerType!=='touch'){input.noteMouse();return}
                e.preventDefault();
                try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}catch{/* ok */}
                pressAction(d.action);setOn(`dpad-${d.dir}`,true);buzz(6)}}
              onPointerUp={e=>{if(rearrange)return;e.stopPropagation();
                releaseAction(d.action);setOn(`dpad-${d.dir}`,false)}}
              onPointerCancel={()=>{if(!rearrange){releaseAction(d.action);
                setOn(`dpad-${d.dir}`,false)}}}>
              <b>{d.glyph}</b><i>{d.label.replace('Weave ','')}</i></span>))}
            <span className="vg-dpad-hub">✕</span>
          </span>
          <small className="vg-under">▲wall ▶ramp ▼grenade ◀melee</small>
        </>):(<>
          <b>{unit.glyph}</b><small>{unit.label}</small>
        </>)}
        {rearrange&&<span className="vg-tag">
          {holding&&!holdUi.dragging
            ?`HOLD ${Math.ceil((1-holdUi.progress)*3)}…`
            :holding?'DRAG · release to place':unit.label}
        </span>}
      </div>);
    })}
  </div>);
}
