/** Pure gamepad menu logic (0.15.6): simulated-pad unit tests cover
 *  tab cycling, B-back routing and slider adjustment without hardware.
 *  Button indices: A0 B1 LB4 RB5 Menu9, D-pad 12-15. */
export const PAD={A:0,B:1,LB:4,RB:5,MENU:9,UP:12,DOWN:13,LEFT:14,RIGHT:15} as const;
export function nextTabIndex(current:number,pressed:ReadonlySet<number>,count:number){
  if(pressed.has(PAD.RB))return (current+1)%count;
  if(pressed.has(PAD.LB))return (current-1+count)%count;
  return current;
}
export type BackAction='close-controls'|'close-online'|'exit-rearrange'|
  'resume'|'to-play-tab'|'none';
export function backAction(st:{showControls:boolean;showOnline:boolean;
  rearrange:boolean;paused:boolean;playing:boolean;tab:string}):BackAction{
  if(st.showControls)return 'close-controls';
  if(st.showOnline)return 'close-online';
  if(st.rearrange)return 'exit-rearrange';
  if(st.paused)return 'resume';
  if(!st.playing&&st.tab!=='play')return 'to-play-tab';
  return 'none';
}
export const adjustRange=(value:number,min:number,max:number,step:number,dx:number)=>
  Math.min(max,Math.max(min,value+step*dx));
/** Edge detection for a simulated/real pad snapshot. */
export function padEdges(prev:ReadonlySet<number>,now:ReadonlySet<number>){
  return new Set([...now].filter(i=>!prev.has(i)));
}

/** Pause menu sections (0.24.11): main list only; LB/RB cycle,
 *  B backs to main before it resumes. */
export const PAUSE_SECTIONS=['main','controls','settings','save'] as const;
export type PauseSection=typeof PAUSE_SECTIONS[number];
export function nextPauseSection(cur:PauseSection,pressed:ReadonlySet<number>):PauseSection{
  const i=PAUSE_SECTIONS.indexOf(cur);
  if(pressed.has(PAD.RB))return PAUSE_SECTIONS[(i+1)%PAUSE_SECTIONS.length]!;
  if(pressed.has(PAD.LB))return PAUSE_SECTIONS[(i-1+PAUSE_SECTIONS.length)%PAUSE_SECTIONS.length]!;
  return cur;
}
export const pauseBack=(cur:PauseSection):PauseSection|'resume'=>
  cur==='main'?'resume':'main';
