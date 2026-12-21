/** Unified action map: gameplay/UI read actions, never raw keys (plan §5).
 *  Phase 1 bindings — movement feel set:
 *  keyboard/mouse: WASD move · mouse look · LMB fire · RMB ADS · Shift sprint
 *    · Alt dash · Ctrl/C slide · Space jump · 1/2/3 loadout · R reload · X ability
 *  gamepad: sticks move/look · RT fire · LT ADS · A jump · B slide · LB dash
 *    · RB next weapon · View prev weapon · L3 sprint · R3 melee · X reload · Y ability
 *    · D-pad ▲ wall ▶ ramp ▼ grenade ◀ melee · Start pause
 *    (menus keep A=select / B=back / LB·RB tabs — same buttons, context read)
 *  touch: lower-left touchpad swipe+hold move · swipe-elsewhere look ·
 *    clustered buttons (VirtualGamepad) */
export type Action='fire'|'ads'|'jump'|'sprint'|'dash'|'slide'|'grenade'|'melee'|'ability'|'dreamweaveWall'|'dreamweaveRamp'|'reload'|'select'|'back'|'tabNext'|'tabPrev'|'pause'|'weaponNext'|'weaponPrev';
export type DeviceKind='keyboard'|'gamepad'|'touch';
export const KEY_BINDINGS:Record<string,Action>={Enter:'select',Escape:'back',Tab:'tabNext',ShiftLeft:'sprint',ShiftRight:'sprint',AltLeft:'dash',ControlLeft:'slide',KeyC:'slide',Space:'jump',KeyQ:'dreamweaveWall',KeyE:'dreamweaveRamp',KeyG:'grenade',KeyF:'melee',KeyX:'ability',KeyR:'reload',KeyP:'pause'};
export const GAMEPAD_BINDINGS:Record<number,Action>={0:'jump',1:'slide',2:'reload',3:'ability',4:'dash',5:'weaponNext',6:'ads',7:'fire',8:'weaponPrev',9:'pause',10:'sprint',11:'melee',12:'dreamweaveWall',13:'grenade',14:'melee',15:'dreamweaveRamp'};
/** Standard-mapping button indices (W3C): every button on an Xbox pad. */
export const GAMEPAD_BUTTON_NAMES:Record<number,string>={0:'A',1:'B',2:'X',3:'Y',4:'LB',5:'RB',6:'LT',7:'RT',8:'View',9:'Menu',10:'L3',11:'R3',12:'D-pad Up',13:'D-pad Down',14:'D-pad Left',15:'D-pad Right',16:'Guide'};
/** Prompt glyphs per device — A = select on gamepad menus, always. */
export const PROMPTS:Record<DeviceKind,{select:string;back:string;tabs:string;nav:string}> ={
  keyboard:{select:'Enter Select',back:'Esc Back',tabs:'1–4 Tabs',nav:'Arrows Navigate'},
  gamepad:{select:'A Select',back:'B Back',tabs:'LB/RB Tabs',nav:'D-pad / Stick Navigate'},
  touch:{select:'Tap Select',back:'Tap ✕ Back',tabs:'Tap Tabs',nav:'Swipe / Tap'}};
/** In-match HUD prompts, re-labelled live when the active device switches. */
export const GAME_PROMPTS:Record<DeviceKind,string[]> ={
  keyboard:['WASD Move','Mouse Aim','Shift Sprint','Alt Dash','Ctrl Slide','Space Jump','LMB Fire · RMB ADS','1/2/3 Loadout','R Reload','G Grenade','X Ability','Q/E Weave','Esc/P Pause'],
  gamepad:['Stick Move','L3 Sprint','LB Dash','B Slide','A Jump','RT Fire · LT ADS','RB/View Weapon','X Reload','Y Ability','D-pad Weave/Grenade/Melee','R3 Melee','Start Pause'],
  touch:['Touchpad Move','Swipe Look','FIRE','AIM','JUMP','❚❚ Pause']};
