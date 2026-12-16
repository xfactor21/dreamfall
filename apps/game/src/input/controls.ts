/** Player control settings: sensitivities + rearrangeable touch-pad layout.
 *  Persisted locally (dreamfall-controls-v1); merged defensively so a stale
 *  or hand-edited save can never produce NaN positions or dead buttons.
 *  Layout coordinates are button CENTRES as viewport fractions (0–1), so a
 *  layout survives rotation / resize / different phones. */
export type PadButtonId=
  |'ads'|'dash'|'fire'|'weapon'              // LT · LB · RT · RB
  |'ability'|'reload'|'slide'|'jump'|'weaveWall'|'weaveRamp'|'grenade';
export interface PadPos{x:number;y:number}
export interface ControlSettings{
  mouseSensitivity:number;      // multiplier on raw mouse px (1 = 0.0025 rad/px in sim)
  adsSensitivity:number;        // look multiplier while ADS, all devices
  touchSensitivity:number;      // multiplier on touch drag-look px
  gamepadSensitivity:number;    // multiplier on right-stick look
  invertY:boolean;
  buttonScale:number;           // virtual-pad unit size multiplier
  buttonOpacity:number;         // virtual-pad opacity 0.35–1
  layout:Record<PadButtonId,PadPos>;
}
/** Hold this long in rearrange mode before a button lifts for dragging.
 *  Long-press exists ONLY in rearrange/settings mode — in gameplay holding
 *  FIRE just fires (Chris beta requirement). */
export const HOLD_TO_DRAG_MS=3000;
export const PAD_BUTTON_IDS:PadButtonId[]=
  ['ads','dash','fire','weapon','ability','reload','slide','jump','weaveWall','weaveRamp','grenade'];
/** Xbox-style default: triggers/bumpers top corners, ABXY diamond bottom
 *  right (same mapping as a physical pad), stick bottom left, D-pad beside it. */
export const DEFAULT_LAYOUT:Record<PadButtonId,PadPos>={
  fire:{x:0.86,y:0.70}, jump:{x:0.93,y:0.52}, ads:{x:0.74,y:0.56},
  reload:{x:0.70,y:0.78}, weapon:{x:0.94,y:0.34}, ability:{x:0.82,y:0.38},
  dash:{x:0.62,y:0.86}, slide:{x:0.94,y:0.86},
  weaveWall:{x:0.60,y:0.62}, weaveRamp:{x:0.68,y:0.50}, grenade:{x:0.58,y:0.42},
};
export const DEFAULT_SETTINGS:ControlSettings={
  mouseSensitivity:1,adsSensitivity:0.65,touchSensitivity:1.9,
  gamepadSensitivity:1,invertY:false,buttonScale:1,buttonOpacity:0.92,
  layout:structuredClone(DEFAULT_LAYOUT),
};
const KEY='dreamfall-controls-v1';
export const clamp=(v:number,lo:number,hi:number)=>
  Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):lo;
const num=(v:unknown,fallback:number,lo:number,hi:number)=>
  typeof v==='number'&&Number.isFinite(v)?clamp(v,lo,hi):fallback;
/** Validate + clamp an unknown (saved / patched) settings object. */
export function sanitizeSettings(raw:unknown):ControlSettings{
  const s=(raw&&typeof raw==='object'?raw:{}) as Partial<ControlSettings>;
  const rawLayout=(s.layout&&typeof s.layout==='object'?s.layout:{}) as
    Partial<Record<PadButtonId,Partial<PadPos>>>;
  const layout={} as Record<PadButtonId,PadPos>;
  for(const id of PAD_BUTTON_IDS){
    const p=rawLayout[id],d=DEFAULT_LAYOUT[id];
    layout[id]={
      x:num(p?.x,d.x,0.04,0.96),
      y:num(p?.y,d.y,0.05,0.95),
    };
  }
  return{
    mouseSensitivity:num(s.mouseSensitivity,1,0.2,3),
    adsSensitivity:num(s.adsSensitivity,0.65,0.3,1.2),
    touchSensitivity:num(s.touchSensitivity,1.4,0.3,3),
    gamepadSensitivity:num(s.gamepadSensitivity,1,0.3,3),
    invertY:s.invertY===true,
    buttonScale:num(s.buttonScale,1,0.75,1.35),
    buttonOpacity:num(s.buttonOpacity,0.92,0.35,1),
    layout,
  };
}
export function loadSettings():ControlSettings{
  try{
    const raw=localStorage.getItem(KEY);
    if(raw)return sanitizeSettings(JSON.parse(raw));
  }catch{/* fresh settings */}
  return sanitizeSettings(null);
}
export function persistSettings(s:ControlSettings){
  try{localStorage.setItem(KEY,JSON.stringify(s))}catch{/* private mode */}
}
