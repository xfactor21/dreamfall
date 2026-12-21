import {emptyInput,type InputFrame} from '@dreamfall/protocol';
import {WEAPONS} from '@dreamfall/content';
import {GAMEPAD_BINDINGS,type Action,type DeviceKind} from './actions';
import {loadSettings,persistSettings,sanitizeSettings,type ControlSettings} from './controls';
/** Controller + keyboard/mouse + touch, ALL usable at all times, auto-detected.
 *  First input wins for prompt glyphs; switching device mid-match re-labels live.
 *  No mode lock-in (Chris requirement, plan §5).
 *
 *  MOUSE AIM (beta fix): three layers so aim can never just be dead —
 *   1. Pointer lock (movementX/Y), requested on canvas press / PLAY / Resume,
 *      with unadjustedMovement where supported.
 *   2. Drag-look fallback: if lock is denied/errors/times out (iframe policy,
 *      Chrome's post-Esc relock cooldown, …) holding a mouse button and
 *      dragging aims; LMB also fires, RMB also ADS, MMB is pure look.
 *      Drag deltas are collected even while a lock request is pending, and a
 *      later press retries the lock in the background (>2.5 s after a failure)
 *      so the game self-heals back to locked aim without interrupting fire.
 *   3. Sensitivity settings (mouse / ADS / touch / pad / invert-Y), persisted.
 *  SIGN: sim yaw grows toward the LEFT (forward = [-sin yaw, -cos yaw]), so a
 *  rightward device delta must enter the frame as NEGATIVE lookX. The old code
 *  fed it positive — mouse-right turned left. poll() negates once, centrally,
 *  for mouse + touch + gamepad.
 *
 *  PAUSE: Esc / P / gamepad Start raise onPauseRequest. Esc while pointer-
 *  locked never reaches keydown (browser eats it to exit lock), so a lock
 *  loss that we did not request ourselves is treated as the Esc press. */
export type AimMode='locked'|'drag'|'click';
export interface AimState{mode:AimMode;locked:boolean;lockFailed:boolean}
const clampDelta=(v:number)=>Math.max(-260,Math.min(260,v)); // anti-spike on lock engage

/** poll().weapon contract (0.11 Pass 7): -1 = no request, 0..N-1 =
 *  direct slot (keys 1..N, N = roster size, max 9), WEAPON_NEXT =
 *  cycle (gamepad RB / touch WEAPON). The old sentinel was 4, which is
 *  now a real slot (glitch-smg) — Game.ts must compare against
 *  WEAPON_NEXT, not 4, or key 5 cycles instead of equipping. */
export const WEAPON_NEXT=99;
export const WEAPON_PREV=98;
/** Digit key (1-9) → weapon slot, or -1 if past the roster. Pure. */
export function weaponSlotForDigit(digit:number,
    rosterSize:number=WEAPONS.length):number{
  return digit>=1&&digit<=Math.min(9,rosterSize)?digit-1:-1;
}

/** Pointer capabilities, read FRESH each time (a mouse can be plugged into
 *  a tablet / a laptop undocked mid-session). `any-pointer` is the key
 *  query: a touchscreen PC reports a coarse pointer AND a fine one, and
 *  must default to keyboard/mouse — the beta5 bug was keying off
 *  `(pointer:coarse)` alone, which locked Chris's PC into touch mode. */
export interface PointerCapabilities{fine:boolean;coarse:boolean}
type MatchFn=(query:string)=>{matches:boolean};
export function readPointerCapabilities(match?:MatchFn):PointerCapabilities{
  const mq=match??(typeof matchMedia!=='undefined'
    ?(q:string)=>matchMedia(q):undefined);
  if(!mq)return{fine:true,coarse:false}; // no query support: assume desktop
  return{
    fine:mq('(any-pointer: fine)').matches||mq('(pointer: fine)').matches,
    coarse:mq('(any-pointer: coarse)').matches||mq('(pointer: coarse)').matches};
}
export function hasFinePointer(match?:MatchFn):boolean{
  return readPointerCapabilities(match).fine;
}
/** Touch is the default ONLY when there is no fine pointer at all
 *  (phone / pure tablet). Any mouse/trackpad/pen present → keyboard. */
export function defaultDeviceForPointers(caps:PointerCapabilities):DeviceKind{
  return caps.coarse&&!caps.fine?'touch':'keyboard';
}
/** Should a touch press switch the active device to touch? On a device
 *  with a fine pointer, a menu/overlay tap must NOT (it would summon the
 *  virtual pad and block pointer lock); only touch actually used during
 *  gameplay counts. With no fine pointer, any touch is the real input. */
export function shouldUseTouchDevice(caps:PointerCapabilities,
    gameplayActive:boolean,overlayOpen:boolean):boolean{
  return !caps.fine||(gameplayActive&&!overlayOpen);
}
export class InputManager{
  device:DeviceKind=defaultDeviceForPointers(readPointerCapabilities());
  settings:ControlSettings=loadSettings();
  touch={moveX:0,moveY:0,lookX:0,lookY:0,buttons:new Set<Action>()};
  private keys=new Set<string>(); private look={x:0,y:0};
  private mouse={fire:false,ads:false};
  private weaponReq=-1;
  private deviceListeners=new Set<(d:DeviceKind)=>void>();
  private aimListeners=new Set<(a:AimState)=>void>();
  private pauseListeners=new Set<()=>void>();
  private settingsListeners=new Set<(s:ControlSettings)=>void>();
  private prevPad=new Set<Action>(); private prevKeys=new Set<string>();
  private prevTouch=new Set<Action>();
  private el:HTMLElement|null=null; private attached=false;
  private gameplayActive=false; private overlayOpen=false;
  private locked=false; private lockFailed=false; private lastLockFailAt=0;
  private intentionalUnlock=false; private lockTimer=0;
  private drag:{pointerId:number;button:number;lastX:number;lastY:number}|null=null;
  private touchLook:{pointerId:number;lastX:number;lastY:number}|null=null;
  /** A touch press. Switches to the touch device only when it is real
   *  gameplay input or the hardware has no fine pointer (see
   *  shouldUseTouchDevice) — a menu tap on a touchscreen PC no longer
   *  permanently enables the virtual pad or blocks pointer lock, while
   *  phones/tablets still get the pad + drag-look. */
  noteTouch(){
    if(shouldUseTouchDevice(readPointerCapabilities(),
      this.gameplayActive,this.overlayOpen))this.setDevice('touch');
  }
  /** Mouse/pen press: keyboard/mouse is the active device again — the
   *  virtual pad hides and pointer lock is back on the table. */
  noteMouse(){this.setDevice('keyboard')}
  private heldButtons=new Set<number>();

  /** Haptic pulse on the connected pad (no-op unsupported). */
  rumble(strong=0.4,weak=0.2,ms=90){try{const pad=navigator.getGamepads?.().find(Boolean);
    pad?.vibrationActuator?.playEffect('dual-rumble',{duration:ms,strongMagnitude:strong,weakMagnitude:weak})}catch{/* unsupported */}}
  private prevMenuPad=new Set<number>(); private menuRepeatAt=0;
  /** Menu-context pad read (menus/pause/cinematics): edge buttons +
   *  D-pad/stick direction with hold-repeat. Call from rAF in UI. */
  pollMenuPad():{pressed:Set<number>;dir:{x:number;y:number}}{
    const pad=navigator.getGamepads?.().find(Boolean);
    const now=new Set<number>();let x=0,y=0;
    if(pad){pad.buttons.forEach((b,i)=>{if(b.pressed||b.value>0.5)now.add(i)});
      if(now.size)this.setDevice('gamepad');
      const ax=pad.axes[0]??0,ay=pad.axes[1]??0;
      if(now.has(14)||ax<-0.55)x=-1; if(now.has(15)||ax>0.55)x=1;
      if(now.has(12)||ay<-0.55)y=-1; if(now.has(13)||ay>0.55)y=1;}
    const pressed=new Set([...now].filter(i=>!this.prevMenuPad.has(i)));
    const t=performance.now();
    if((x||y)&&t<this.menuRepeatAt){x=0;y=0}
    else if(x||y)this.menuRepeatAt=t+(pressed.size?380:150);
    this.prevMenuPad=now;
    return{pressed,dir:{x,y}};
  }
  onDeviceChange(fn:(d:DeviceKind)=>void){this.deviceListeners.add(fn);
    return()=>{this.deviceListeners.delete(fn)}}
  onAimChange(fn:(a:AimState)=>void){this.aimListeners.add(fn);fn(this.aimState);
    return()=>{this.aimListeners.delete(fn)}}
  onPauseRequest(fn:()=>void){this.pauseListeners.add(fn);
    return()=>{this.pauseListeners.delete(fn)}}
  onSettingsChange(fn:(s:ControlSettings)=>void){this.settingsListeners.add(fn);
    return()=>{this.settingsListeners.delete(fn)}}
  get aimState():AimState{
    return{locked:this.locked,lockFailed:this.lockFailed,
      mode:this.locked?'locked':this.lockFailed?'drag':'click'};
  }
  updateSettings(patch:Partial<ControlSettings>){
    this.settings=sanitizeSettings({...this.settings,...patch,
      layout:patch.layout??this.settings.layout});
    persistSettings(this.settings);
    this.settingsListeners.forEach(f=>f(this.settings));
  }
  private setDevice(d:DeviceKind){if(d!==this.device){this.device=d;
    this.deviceListeners.forEach(f=>f(d))}}
  private emitAim(){const a=this.aimState;this.aimListeners.forEach(f=>f(a))}
  private requestPause(){if(this.gameplayActive)this.pauseListeners.forEach(f=>f())}

  /** Game shell state: only capture aim/fire while actually playing, and
   *  never while the pause/settings overlay is up. */
  setGameplayActive(active:boolean){
    this.gameplayActive=active;
    if(!active){this.clearHeld();this.exitLock()}
  }
  setOverlayOpen(open:boolean){
    if(open===this.overlayOpen)return;
    this.overlayOpen=open;
    if(open){this.clearHeld();this.exitLock()}
  }
  private clearHeld(){
    this.keys.clear();this.mouse.fire=this.mouse.ads=false;
    this.heldButtons.clear();this.drag=null;
    this.touch.buttons.clear();this.touch.moveX=this.touch.moveY=0;
    this.touchLook=null;
    this.look={x:0,y:0};this.touch.lookX=this.touch.lookY=0;
  }
  private exitLock(){
    if(this.el&&document.pointerLockElement===this.el){
      this.intentionalUnlock=true;document.exitPointerLock();
    }
  }
  /** Ask for pointer lock. Safe to call from any user gesture (PLAY click,
   *  Resume click, canvas press, HUD "click to lock" chip). Failure flips
   *  the drag-look fallback on instead of leaving aim dead. */
  requestAim(){
    const el=this.el;
    if(!el||!this.gameplayActive||this.overlayOpen||this.locked)return;
    if(document.pointerLockElement===el){this.locked=true;this.emitAim();return}
    const fail=()=>this.markLockFailed();
    const attempt=(plain:boolean)=>{
      try{
        const p=plain?el.requestPointerLock()
          :el.requestPointerLock({unadjustedMovement:true});
        // Older engines return undefined; success/failure arrive as events.
        p?.catch(()=>{if(!plain)attempt(true);else fail()});
      }catch{if(!plain)attempt(true);else fail()}
    };
    attempt(false);
    // Some embedded frames neither lock nor error — don't wait forever.
    clearTimeout(this.lockTimer);
    this.lockTimer=setTimeout(()=>{if(!this.locked)this.markLockFailed()},800) as unknown as number;
  }
  private markLockFailed(){
    clearTimeout(this.lockTimer);
    this.lockFailed=true;this.lastLockFailAt=performance.now();
    // A button already held for the click-to-play press becomes fire/ADS
    // now that drag-look is the aim path — hold + drag aims AND fires.
    if(this.drag&&this.gameplayActive&&!this.overlayOpen){
      if(this.drag.button===0)this.mouse.fire=true;
      if(this.drag.button===2)this.mouse.ads=true;
    }
    this.emitAim();
  }

  attach(el:HTMLElement){
    this.el=el;
    if(this.attached)return; this.attached=true;
    addEventListener('keydown',e=>{
      this.setDevice('keyboard');
      // Typing in a form field (online name/code/server, settings) is
      // never gameplay input: no pause, no weapon keys, no preventDefault
      // eating Space/Tab out of the field.
      const t=e.target as HTMLElement|null;
      if(t&&(t.tagName==='INPUT'||t.tagName==='SELECT'||
        t.tagName==='TEXTAREA'||t.isContentEditable))return;
      if(!e.repeat&&(e.code==='Escape'||e.code==='KeyP')&&this.gameplayActive){
        e.preventDefault();this.requestPause();return;
      }
      // Only swallow browser keys while actually playing. In menus and
      // overlays Tab/Space/arrows/PgUp/PgDn must keep their native job:
      // focus movement and scrolling the panel (beta5: nothing scrolled).
      if(!this.gameplayActive||this.overlayOpen)return;
      if(['Tab','AltLeft','Space'].includes(e.code))e.preventDefault();
      if(!e.repeat&&e.code.startsWith('Digit')){
        const slot=weaponSlotForDigit(Number(e.code.slice(5)));
        if(slot>=0)this.weaponReq=slot;
      }
      this.keys.add(e.code);
    });
    // Device switching anywhere, not just on the canvas: a mouse/pen
    // press (menus included) means keyboard/mouse is back; a touch press
    // only counts per noteTouch()'s gameplay/no-fine-pointer rule.
    addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch')this.noteTouch();
      else if(e.pointerType==='mouse'||e.pointerType==='pen')this.noteMouse();
    });
    // Mouse wheel / trackpad scroll and mouse movement also reclaim the
    // device from touch (pad hides) without stealing prompts from a
    // gamepad player who merely bumped the mouse.
    addEventListener('wheel',()=>{
      if(this.device==='touch')this.setDevice('keyboard');
    },{passive:true});
    addEventListener('keyup',e=>this.keys.delete(e.code));
    addEventListener('blur',()=>this.clearHeld());
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&this.gameplayActive&&!this.overlayOpen)this.requestPause();
    });
    addEventListener('gamepadconnected',()=>this.setDevice('gamepad'));
    document.addEventListener('pointerlockchange',()=>{
      const wasLocked=this.locked;
      this.locked=!!this.el&&document.pointerLockElement===this.el;
      if(this.locked){
        clearTimeout(this.lockTimer);
        this.lockFailed=false;this.drag=null;
        // Buttons held through the lock transition keep firing/ADS.
        this.mouse.fire=this.heldButtons.has(0);
        this.mouse.ads=this.heldButtons.has(2);
      }else{
        this.mouse.fire=this.mouse.ads=false;
        // Lock lost without us asking = user pressed Esc: open pause menu.
        if(wasLocked&&!this.intentionalUnlock&&this.gameplayActive&&!this.overlayOpen)
          this.requestPause();
      }
      this.intentionalUnlock=false;
      this.emitAim();
    });
    document.addEventListener('pointerlockerror',()=>this.markLockFailed());

    el.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch')this.noteTouch();
      else this.noteMouse();
      if(e.pointerType==='touch'){
        // Canvas drag-look fallback: even if the virtual pad overlay is
        // hidden/rearranged, dragging the view itself always looks.
        if(this.gameplayActive&&!this.overlayOpen&&!this.touchLook){
          this.touchLook={pointerId:e.pointerId,lastX:e.clientX,lastY:e.clientY};
          try{el.setPointerCapture(e.pointerId)}catch{/* best effort */}
        }
        return;
      }
      if((e.pointerType!=='mouse'&&e.pointerType!=='pen')||
        !this.gameplayActive||this.overlayOpen)return;
      this.heldButtons.add(e.button);
      if(this.locked){
        if(e.button===0)this.mouse.fire=true;
        if(e.button===2)this.mouse.ads=true;
        return;
      }
      // Unlocked: begin drag-look immediately (aim works no matter what the
      // lock request does), capture so drags outside the canvas still track.
      this.drag={pointerId:e.pointerId,button:e.button,lastX:e.clientX,lastY:e.clientY};
      try{el.setPointerCapture(e.pointerId)}catch{/* capture is best-effort */}
      if(e.button===1){this.lockFailed=true;this.emitAim();return} // MMB: pure drag-look
      if(this.lockFailed){
        if(e.button===0)this.mouse.fire=true;
        if(e.button===2)this.mouse.ads=true;
        // Self-heal: retry lock in the background once the failure is stale.
        if(performance.now()-this.lastLockFailAt>2500)this.requestAim();
      }else{
        this.requestAim(); // first click = click-to-play; fire starts locked/drag
      }
    });
    addEventListener('pointermove',e=>{
      if(e.pointerType==='touch'){
        const tl=this.touchLook;
        if(tl&&e.pointerId===tl.pointerId&&this.gameplayActive&&!this.overlayOpen){
          this.touch.lookX+=clampDelta(e.clientX-tl.lastX);
          this.touch.lookY+=clampDelta(e.clientY-tl.lastY);
          tl.lastX=e.clientX;tl.lastY=e.clientY;
        }
        return;
      }
      if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return;
      // Real mouse movement reclaims the device from touch mid-game.
      if(this.device==='touch'&&(e.movementX||e.movementY||e.buttons))
        this.setDevice('keyboard');
      if(!this.gameplayActive||this.overlayOpen)return;
      if(this.locked){
        this.look.x+=clampDelta(e.movementX);this.look.y+=clampDelta(e.movementY);
      }else if(this.drag&&e.pointerId===this.drag.pointerId){
        this.look.x+=clampDelta(e.clientX-this.drag.lastX);
        this.look.y+=clampDelta(e.clientY-this.drag.lastY);
        this.drag.lastX=e.clientX;this.drag.lastY=e.clientY;
      }
    });
    const release=(e:PointerEvent)=>{
      if(this.touchLook&&e.pointerId===this.touchLook.pointerId)
        this.touchLook=null;
      this.heldButtons.delete(e.button);
      if(e.button===0)this.mouse.fire=false;
      if(e.button===2)this.mouse.ads=false;
      if(this.drag&&e.pointerId===this.drag.pointerId)this.drag=null;
    };
    addEventListener('pointerup',release);
    addEventListener('pointercancel',release);
    el.addEventListener('contextmenu',e=>e.preventDefault());
  }

  /** Poll every sim tick; merges whichever devices are active right now.
   *  While the overlay is open the frame is neutral (arena keeps stepping
   *  it so the world lives; campaign doesn't step at all) — but the gamepad
   *  Start edge is still read so the pad can close the menu it opened. */
  poll(tick:number):{frame:InputFrame;pressed:Set<Action>;weapon:number}{
    const f=emptyInput(tick),pressed=new Set<Action>(),k=this.keys;
    const pad=navigator.getGamepads?.().find(Boolean);
    const padNow=new Set<Action>();
    if(pad)pad.buttons.forEach((btn,i)=>{
      if(btn.pressed||btn.value>0.25){const a=GAMEPAD_BINDINGS[i];if(a)padNow.add(a)}});
    if(padNow.has('pause')&&!this.prevPad.has('pause'))this.requestPause();
    if(this.overlayOpen||!this.gameplayActive){
      this.prevPad=padNow;this.prevKeys=new Set(k);this.prevTouch=new Set();
      this.look={x:0,y:0};this.touch.lookX=0;this.touch.lookY=0;this.weaponReq=-1;
      return{frame:f,pressed,weapon:-1};
    }
    f.moveX=(k.has('KeyD')?1:0)-(k.has('KeyA')?1:0)+this.touch.moveX;
    f.moveY=(k.has('KeyW')?1:0)-(k.has('KeyS')?1:0)+this.touch.moveY;
    const b=f.buttons;
    b.jump=k.has('Space');
    b.sprint=k.has('ShiftLeft')||k.has('ShiftRight');
    b.dash=k.has('AltLeft')||k.has('AltRight');
    b.slide=k.has('ControlLeft')||k.has('ControlRight')||k.has('KeyC');
    b.fire=this.mouse.fire; b.ads=this.mouse.ads;
    b.dreamweaveWall=k.has('KeyQ'); b.dreamweaveRamp=k.has('KeyE'); b.grenade=k.has('KeyG');
    b.melee=k.has('KeyF'); b.ability=k.has('KeyX'); b.reload=k.has('KeyR');
    for(const code of k)if(!this.prevKeys.has(code)){
      if(code==='KeyR')pressed.add('reload');
      if(code==='KeyF')pressed.add('melee');
      if(code==='KeyX')pressed.add('ability');
      if(code==='Space')pressed.add('jump');
      // 0.17: G/Q/E set held buttons but never entered `pressed`, so
      // keyboard grenade + dreamweave were dead (pad/touch worked).
      if(code==='KeyG')pressed.add('grenade');
      if(code==='KeyQ')pressed.add('dreamweaveWall');
      if(code==='KeyE')pressed.add('dreamweaveRamp');
    }
    this.prevKeys=new Set(k);
    for(const a of this.touch.buttons){
      if(a==='weaponNext'){if(!this.prevTouch.has(a))this.weaponReq=WEAPON_NEXT;continue}
      if(a in b)(b as unknown as Record<string,boolean>)[a]=true;
      if(!this.prevTouch.has(a))pressed.add(a);
    }
    this.prevTouch=new Set(this.touch.buttons);
    // gamepad: dual-stick + triggers, standard mapping, response curve
    let padLookX=0,padLookY=0;
    if(pad){
      const dz=(v:number)=>{const a=Math.abs(v);return a<0.14?0:Math.sign(v)*((a-0.14)/0.86)**1.35};
      const mx=dz(pad.axes[0]??0),my=dz(pad.axes[1]??0),lx=dz(pad.axes[2]??0),ly=dz(pad.axes[3]??0);
      if(mx||my||lx||ly||pad.buttons.some(x=>x.pressed||x.value>0.25))this.setDevice('gamepad');
      f.moveX+=mx; f.moveY+=-my;
      padLookX=lx*26; padLookY=ly*26;
      for(const a of padNow){
        if(a==='weaponNext'||a==='weaponPrev'){if(!this.prevPad.has(a))this.weaponReq=a==='weaponNext'?WEAPON_NEXT:WEAPON_PREV;continue}
        if(a in b)(b as unknown as Record<string,boolean>)[a]=true;
        if(!this.prevPad.has(a))pressed.add(a);
      }
    }
    this.prevPad=padNow;
    // Look: device deltas are "right/down positive"; sim lookX is
    // "turn-left positive", hence the negation (see header). ADS + invert-Y
    // apply uniformly so every device feels like the same settings page.
    const s=this.settings,adsScale=b.ads?s.adsSensitivity:1;
    const right=this.look.x*s.mouseSensitivity
      +this.touch.lookX*s.touchSensitivity
      +padLookX*s.gamepadSensitivity;
    const down=this.look.y*s.mouseSensitivity
      +this.touch.lookY*s.touchSensitivity
      +padLookY*s.gamepadSensitivity;
    f.lookX=-right*adsScale;
    f.lookY=down*adsScale*(s.invertY?-1:1);
    this.look={x:0,y:0}; this.touch.lookX=0; this.touch.lookY=0;
    f.moveX=Math.max(-1,Math.min(1,f.moveX)); f.moveY=Math.max(-1,Math.min(1,f.moveY));
    const weapon=this.weaponReq; this.weaponReq=-1;
    return{frame:f,pressed,weapon};
  }
}
export const input=new InputManager();
