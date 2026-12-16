/** Unified action map: gameplay/UI read actions, never raw keys (plan §5).
 *  Phase 1 bindings — movement feel set:
 *  keyboard/mouse: WASD move · mouse look · LMB fire · RMB ADS · Shift sprint
 *    · Alt dash · Ctrl/C slide · Space jump · 1–9 weapons · R reload · X ability
 *  gamepad: sticks move/look · RT fire · LT ADS · A jump · B slide · LB dash
 *    · RB next weapon · L3 sprint · X reload · Y ability · Start pause
 *    (menus keep A=select / B=back / LB·RB tabs — same buttons, context read)
 *  touch: floating stick · drag look · clustered buttons (VirtualGamepad) */
export type Action='fire'|'ads'|'jump'|'sprint'|'dash'|'slide'|'grenade'|'melee'|'ability'|'dreamweaveWall'|'dreamweaveRamp'|'reload'|'select'|'back'|'tabNext'|'tabPrev'|'pause'|'weaponNext';
export type DeviceKind='keyboard'|'gamepad'|'touch';
export const KEY_BINDINGS:Record<string,Action>={Enter:'select',Escape:'back',Tab:'tabNext',ShiftLeft:'sprint',ShiftRight:'sprint',AltLeft:'dash',ControlLeft:'slide',KeyC:'slide',Space:'jump',KeyQ:'dreamweaveWall',KeyE:'dreamweaveRamp',KeyG:'grenade',KeyF:'melee',KeyX:'ability',KeyR:'reload',KeyP:'pause'};
export const GAMEPAD_BINDINGS:Record<number,Action>={0:'jump',1:'slide',2:'reload',3:'ability',4:'dash',5:'weaponNext',6:'ads',7:'fire',9:'pause',10:'sprint'};
/** Prompt glyphs per device — A = select on gamepad menus, always. */
export const PROMPTS:Record<DeviceKind,{select:string;back:string;tabs:string;nav:string}> ={
  keyboard:{select:'Enter Select',back:'Esc Back',tabs:'1–4 Tabs',nav:'Arrows Navigate'},
  gamepad:{select:'A Select',back:'B Back',tabs:'LB/RB Tabs',nav:'D-pad / Stick Navigate'},
  touch:{select:'Tap Select',back:'Tap ✕ Back',tabs:'Tap Tabs',nav:'Swipe / Tap'}};
/** In-match HUD prompts, re-labelled live when the active device switches. */
export const GAME_PROMPTS:Record<DeviceKind,string[]> ={
  keyboard:['WASD Move','Mouse Aim','Shift Sprint','Alt Dash','Ctrl Slide','Space Jump','LMB Fire · RMB ADS','1–9 Weapons','R Reload','X Ability','Q/E Weave','Esc/P Pause'],
  gamepad:['Stick Move','L3 Sprint','LB Dash','B Slide','A Jump','RT Fire · LT ADS','RB Weapon','X Reload','Start Pause'],
  touch:['Stick Move','Drag Look','RT Fire','LT ADS','LB Dash','A Jump','RB Weapon','❚❚ Pause']};
