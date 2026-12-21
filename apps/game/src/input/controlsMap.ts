/** Detailed controls map (Mega Upgrade A1/A5): every action, every device.
 *  Rendered in the pause menu and from the main menu CONTROLS button, and
 *  mirrored by the label under every touch button. Keep in sync with
 *  actions.ts bindings + VirtualGamepad units. */
export interface ControlRow{
  action:string; keyboard:string; gamepad:string; touch:string;
}
export const CONTROLS_MAP:ControlRow[]=[
  {action:'Move',keyboard:'W A S D',gamepad:'Left stick',touch:'Lower-left touchpad: swipe + hold'},
  {action:'Look / aim',keyboard:'Mouse (click to lock)',gamepad:'Right stick',touch:'Swipe anywhere else'},
  {action:'Fire',keyboard:'Left mouse (hold)',gamepad:'RT',touch:'RT · FIRE button'},
  {action:'Aim down sights',keyboard:'Right mouse (hold)',gamepad:'LT',touch:'LT · ADS button'},
  {action:'Sprint',keyboard:'Shift (hold, forward)',gamepad:'L3 (click left stick)',touch:'Push touchpad swipe far'},
  {action:'Jump',keyboard:'Space',gamepad:'A',touch:'A · JUMP'},
  {action:'Dash',keyboard:'Alt',gamepad:'LB',touch:'LB · DASH'},
  {action:'Slide',keyboard:'Ctrl or C (at speed)',gamepad:'B',touch:'B · SLIDE'},
  {action:'Reload',keyboard:'R',gamepad:'X',touch:'X · RELOAD'},
  {action:'Ability',keyboard:'X',gamepad:'Y',touch:'Y · ABILITY'},
  {action:'Next / prev weapon',keyboard:'1/2/3 direct',gamepad:'RB / View',touch:'RB · WEAPON'},
  {action:'Melee (alt)',keyboard:'F',gamepad:'R3 or D-pad ◀',touch:'D-pad ◀ melee'},
  {action:'Skip cinematic',keyboard:'Enter / Space / F',gamepad:'A / B / Menu',touch:'Tap SKIP'},
  {action:'Dreamweave wall',keyboard:'Q',gamepad:'D-pad ▲',touch:'D-pad ▲ wall'},
  {action:'Dreamweave ramp',keyboard:'E',gamepad:'D-pad ▶',touch:'D-pad ▶ ramp'},
  {action:'Grenade',keyboard:'G',gamepad:'D-pad ▼',touch:'D-pad ▼ grenade'},
  {action:'Melee',keyboard:'F',gamepad:'D-pad ◀',touch:'D-pad ◀ melee'},
  {action:'Pause / resume',keyboard:'Esc or P',gamepad:'Start',touch:'❚❚ PAUSE (top right)'},
  {action:'Menu tabs',keyboard:'1–4',gamepad:'LB / RB',touch:'Tap PLAY · CAMPAIGN · OPERATORS · STORE'},
  {action:'Menu select / back',keyboard:'Enter / Esc',gamepad:'A / B',touch:'Tap'},
  {action:'Rearrange touch buttons',keyboard:'Pause → Rearrange',gamepad:'Pause → Rearrange',touch:'Pause → Rearrange, hold a button 3s, drag'},
  {action:'Hide behind cover',keyboard:'Tuck behind a block, stay still',gamepad:'Same',touch:'Same — watch for the 🛡 prompt'},
  {action:'River covert',keyboard:'Wade the river channel',gamepad:'Same',touch:'Same — 🌊 prompt, fire −45%'},
  {action:'Drop a pillar',keyboard:'Shoot the glowing stem band',gamepad:'Same',touch:'Same — cap falls on enemies'},
];
export const CONTROLS_TIPS=[
  'Fire on the 120 BPM beat (gold ring) for Resonance damage.',
  'Campaign pause freezes the sim; arena/BR pause is a live menu — you can still be shot.',
  'All inputs stay live at once: keyboard, mouse, controller and touch can mix mid-match.',
  'Stairs and ramps reach every deck; the glowing ribbon is the A→B route.',
];
