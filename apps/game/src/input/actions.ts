/** Unified action map: gameplay/UI read actions, never raw keys (plan §5).
 *  Phase 1 bindings — movement feel set:
 *  keyboard/mouse: WASD move · mouse look · LMB fire · RMB ADS · Shift sprint
 *    · Alt dash · Ctrl/C slide · Space jump · 1/2/3 loadout · R reload · X ability
 *  gamepad = Halo Infinite DEFAULT layout exactly (Chris Dec 24):
 *    LS move · RS look · RT fire · LT zoom/ADS · LB throw grenade
 *    · RB use equipment (ability) · A jump · B crouch/slide · X reload
 *    · Y switch weapon · L3 sprint · R3 melee · Menu pause
 *    D-pad extras (no Halo core button taken): ▲ dash (DREAMFALL-only)
 *    · ◀ prev weapon · ▶ next weapon · ▼ ability alt
 *    (menus keep A=select / B=back / LB·RB tabs — same buttons, context read)
 *  touch: lower-left touchpad swipe+hold move · swipe-elsewhere look ·
 *    clustered buttons (VirtualGamepad) */
export type Action='fire'|'ads'|'jump'|'sprint'|'dash'|'slide'|'grenade'|'melee'|'ability'|'reload'|'select'|'back'|'tabNext'|'tabPrev'|'pause'|'weaponNext'|'weaponPrev';
export type DeviceKind='keyboard'|'gamepad'|'touch';
export const KEY_BINDINGS:Record<string,Action>={Enter:'select',Escape:'back',Tab:'tabNext',ShiftLeft:'sprint',ShiftRight:'sprint',AltLeft:'dash',ControlLeft:'slide',KeyC:'slide',Space:'jump',KeyG:'grenade',KeyF:'melee',KeyQ:'ability',KeyX:'ability',KeyR:'reload',KeyP:'pause'};
/** Halo Infinite default: A jump B slide X reload Y switch LB grenade RB equipment LT zoom RT fire L3 sprint R3 melee Menu pause. */
export const GAMEPAD_BINDINGS:Record<number,Action>={0:'jump',1:'slide',2:'reload',3:'weaponNext',4:'grenade',5:'ability',6:'ads',7:'fire',9:'pause',10:'sprint',11:'melee',12:'dash',13:'ability',14:'weaponPrev',15:'weaponNext'};
/** Standard-mapping button indices (W3C): every button on an Xbox pad. */
export const GAMEPAD_BUTTON_NAMES:Record<number,string>={0:'A',1:'B',2:'X',3:'Y',4:'LB',5:'RB',6:'LT',7:'RT',8:'View',9:'Menu',10:'L3',11:'R3',12:'D-pad Up',13:'D-pad Down',14:'D-pad Left',15:'D-pad Right',16:'Guide'};
/** Prompt glyphs per device — A = select on gamepad menus, always. */
export const PROMPTS:Record<DeviceKind,{select:string;back:string;tabs:string;nav:string}> ={
  keyboard:{select:'Enter Select',back:'Esc Back',tabs:'1–4 Tabs',nav:'Arrows Navigate'},
  gamepad:{select:'A Select',back:'B Back',tabs:'LB/RB Tabs',nav:'D-pad / Stick Navigate'},
  touch:{select:'Tap Select',back:'Tap ✕ Back',tabs:'Tap Tabs',nav:'Swipe / Tap'}};
/** In-match HUD prompts, re-labelled live when the active device switches. */
export const GAME_PROMPTS:Record<DeviceKind,string[]> ={
  keyboard:['WASD Move','Mouse Aim','Shift Sprint','Alt Dash','Ctrl Slide','Space Jump','LMB Fire · RMB ADS','1/2/3 Loadout','R Reload','G Grenade','Q Ability','F Melee','Esc/P Pause'],
  gamepad:['LS Move · RS Look','L3 Sprint','A Jump','B Slide','RT Fire · LT Zoom','LB Grenade','RB Ability','X Reload','Y Switch Weapon','R3 Melee','D-pad ▲ Dash','Menu Pause'],
  touch:['Touchpad Move','Swipe Look','FIRE','AIM','JUMP','❚❚ Pause']};
