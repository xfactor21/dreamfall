// DREAMFALL core-free special moves (Chris Dec 21: unique per character,
// none imbalanced). Design data + pure cooldown state; Game.ts wiring is
// the next build step (no build/deploy this pass, push only).
// Balance rules: every special is telegraphed (sound/visual tell), has a
// counter, deals <=10 direct damage, and trades power for exposure,
// speed, firing lockout, or a long cooldown (16-30s).

export interface SpecialMove {
  operatorId: string;
  id: string;
  name: string;
  effect: string;
  durationSec: number;
  cooldownSec: number;
  directDamage: number;
  tell: string;
  counterplay: string;
  tradeoff: string;
}

export const SPECIAL_MOVES: SpecialMove[] = [
  { operatorId:'gremlin', id:'sparkler-vanish', name:'Sparkler Vanish',
    effect:'Invisible 2.5s, +15% move speed; breaks instantly on firing/melee',
    durationSec:2.5, cooldownSec:20, directDamage:0,
    tell:'Faint sparkle trail + audible fizz',
    counterplay:'Track sparkles/audio; AoE reveals',
    tradeoff:'Lowest core HP (180) and shortest weapon range (16m)' },
  { operatorId:'rookie', id:'second-wind', name:'Second Wind',
    effect:'Air-dash / double-jump burst + 25 temporary shield for 3s',
    durationSec:3, cooldownSec:16, directDamage:0,
    tell:'Cyan dash streak + shield bubble',
    counterplay:'Shield is small; dash path is predictable',
    tradeoff:'No burst, stealth, or team utility' },
  { operatorId:'wanderer', id:'axe-anchor', name:'Axe Anchor',
    effect:'Teleport to a thrown axe (max 20m); 0.4s vulnerable shimmer on arrival',
    durationSec:0.4, cooldownSec:18, directDamage:0,
    tell:'Axe landing spot + arrival shimmer',
    counterplay:'Pre-aim the axe; arrival is briefly vulnerable',
    tradeoff:'Consumes that axe until it returns; weakest sustained DPS' },
  { operatorId:'host', id:'channel-surf', name:'Channel Surf',
    effect:'Swap places with a static decoy placed up to 14m in line of sight; decoy crackles 4s, no damage',
    durationSec:4, cooldownSec:18, directDamage:0,
    tell:'Channel-change sound; decoy flickers, casts no shadow',
    counterplay:'Spot the flicker; swap needs line of sight',
    tradeoff:'Slowest core move speed (6.2 m/s)' },
  { operatorId:'xfactor-stock', id:'encore-giant', name:'Encore Giant',
    effect:'Grows to 1.35x size for 4s, +20% melee damage/knockback, -10% move speed, bigger hitbox, no damage resist',
    durationSec:4, cooldownSec:30, directDamage:0,
    tell:'Giant silhouette + X flare + deepened voice sting',
    counterplay:'Easy target: keep distance and focus fire',
    tradeoff:'Power traded for size/speed; longest core cooldown' },
  { operatorId:'keytar', id:'tempo-surge', name:'Tempo Surge',
    effect:'4s: on-beat window widens; on-beat hits grant +12% move/fire rate; off-beat hits grant nothing',
    durationSec:4, cooldownSec:24, directDamage:0,
    tell:'Audible tempo track + beat rings',
    counterplay:'Break rhythm with cover/knockback',
    tradeoff:'Strong only while rhythm is kept' },
  { operatorId:'singer', id:'aria-nova', name:'Aria Nova',
    effect:'30 shield to allies within 8m; enemies in radius slowed 20% for 2s; zero damage; 1s cast, cannot fire',
    durationSec:2, cooldownSec:28, directDamage:0,
    tell:'Rising aria + expanding star ring',
    counterplay:'Interrupt the cast or leave the radius; shield decays',
    tradeoff:'Support power, lowest burst, cast leaves her open' },
  { operatorId:'surfer', id:'tidal-ride', name:'Tidal Ride',
    effect:'Surfs a dream-wave 3s at high speed; contact knockback + 10 damage; cannot fire signature while riding',
    durationSec:3, cooldownSec:22, directDamage:10,
    tell:'Loud visible wave; rider exposed on top',
    counterplay:'Sidestep the wave path; shoot the rider',
    tradeoff:'Mobility traded for firing lockout + slowest reload' },
  { operatorId:'burrow', id:'burrow', name:'Burrow',
    effect:'Underground 3s at 80% speed as a visible moving mound; cannot attack; emerges with spore slow 25% for 1.5s, no damage',
    durationSec:3, cooldownSec:20, directDamage:0,
    tell:'Moving mound + spore puffs',
    counterplay:'Track the mound; AoE the emergence point',
    tradeoff:'Stealth is telegraphed; weakest TTK, low HP (185)' },
];

export const specialForOperator = (operatorId: string): SpecialMove | undefined =>
  SPECIAL_MOVES.find(s => s.operatorId === operatorId);

export interface SpecialState { readyAtMs: number; activeUntilMs: number }
export const createSpecialState = (): SpecialState => ({ readyAtMs: 0, activeUntilMs: 0 });

export function castSpecial(
  move: SpecialMove, state: SpecialState, nowMs: number,
): SpecialState | null {
  if (nowMs < state.readyAtMs) return null;
  return {
    readyAtMs: nowMs + move.cooldownSec * 1000,
    activeUntilMs: nowMs + move.durationSec * 1000,
  };
}
export const specialReady = (s: SpecialState, nowMs: number) => nowMs >= s.readyAtMs;
export const specialActive = (s: SpecialState, nowMs: number) => nowMs < s.activeUntilMs;
