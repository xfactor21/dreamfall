/** Alice B legendary kit (0.15.4) — pure state machine, no Three/DOM.
 *  Equipping Alice replaces the single [Q/RB] ability slot with her kit,
 *  cycling in sheet order so every ability is reachable on one button
 *  (keyboard Q / gamepad RB / touch ability):
 *    Mirror Step → Shard Fan → Key Turn → Split Heart → (ult) Both of Her
 *  Each cast has its own cooldown; the ult only enters the cycle after
 *  the four basics have been cast once (charge), then the cycle resets.
 *  Split Heart toggles stance: storybook (regen) ⇄ dark (damage up).
 *  Numbers are deliberately in line with the generic abilities
 *  (Nova 55 dmg/10s, Bloom 45+30/16s) — legendary read, not pay-to-win. */
export type AliceAbilityId=
  'mirror-step'|'shard-fan'|'key-turn'|'split-heart'|'both-of-her';
export interface AliceAbility{
  id:AliceAbilityId;name:string;cooldownMs:number;
  /** mirror-step: blink metres · shard-fan: damage per enemy in cone ·
   *  key-turn: health restored · split-heart: stance toggle (0) ·
   *  both-of-her: shadow twin duration ms. */
  amount:number;
  /** shard-fan cone range / both-of-her slow factor. */
  radius?:number;shieldAmount?:number;matterAmount?:number;
}
export const ALICE_KIT:readonly AliceAbility[]=[
  {id:'mirror-step',name:'Mirror Step',cooldownMs:8000,amount:7},
  {id:'shard-fan',name:'Shard Fan',cooldownMs:10000,amount:38,radius:13},
  {id:'key-turn',name:'Key Turn',cooldownMs:14000,amount:30,
    shieldAmount:25,matterAmount:50},
  {id:'split-heart',name:'Split Heart',cooldownMs:6000,amount:0},
  {id:'both-of-her',name:'Both of Her',cooldownMs:30000,amount:10000,
    radius:0.55},
];
export const ALICE_OPERATOR_ID='alice-b';
export type AliceStance='storybook'|'dark';
export interface AliceKitState{
  /** Index into ALICE_KIT of the next cast. */
  next:number;
  /** Basics cast since last ult (0..4); ult unlocks at 4. */
  charge:number;
  stance:AliceStance;
  cooldownUntilMs:number;
}
export const createAliceKit=():AliceKitState=>({
  next:0,charge:0,stance:'storybook',cooldownUntilMs:0});
export const aliceNextAbility=(s:AliceKitState):AliceAbility=>
  ALICE_KIT[s.next]!;
export const aliceKitReady=(s:AliceKitState,nowMs:number)=>
  nowMs>=s.cooldownUntilMs;
/** Damage multiplier from stance (dark = bleeding-heart hits). */
export const aliceDamageMul=(s:AliceKitState)=>
  s.stance==='dark'?1.18:1;
/** Storybook stance regen, HP/sec (small; Bloom stays the burst heal). */
export const aliceRegenPerSec=(s:AliceKitState)=>
  s.stance==='storybook'?1.6:0;
/** Cast the next ability. Returns the cast ability + next state, or null
 *  while on cooldown (state unchanged — never eat the press silently
 *  into a different ability). */
export function castAliceKit(s:AliceKitState,nowMs:number):
    {ability:AliceAbility;state:AliceKitState}|null{
  if(!aliceKitReady(s,nowMs))return null;
  const ability=aliceNextAbility(s);
  const isUlt=ability.id==='both-of-her';
  const charge=isUlt?0:Math.min(4,s.charge+1);
  // After the 4 basics the ult is next; after the ult, back to Mirror Step.
  const next=isUlt?0:(charge>=4?4:(s.next+1)%4);
  return{ability,state:{
    next,charge,
    stance:ability.id==='split-heart'
      ?(s.stance==='storybook'?'dark':'storybook'):s.stance,
    cooldownUntilMs:nowMs+ability.cooldownMs,
  }};
}
