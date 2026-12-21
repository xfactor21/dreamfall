import {GRENADES,grenadeById,resolveGrenadeId,DEFAULT_GRENADE_ID,
  type GrenadeDef} from '../weapons/grenades';

/** Grenade mod slot — presentation layer over the real catalogue in
 *  weapons/grenades.ts (Task B). Names, damage, radius, fuse, prices
 *  and find-chapters all come from that file so the menu can never
 *  promise numbers the game does not use; this file only adds the
 *  icon, plain-language explanation and "best for" hint per type.
 *  The equipped type is save.grenades.equipped, mirrored to the legacy
 *  save.grenadeMod field the gameplay side also reads. */
export interface GrenadeMod{
  id:string;name:string;icon:string;accent:string;
  tagline:string;desc:string;bestFor:string;
  params:{k:string;v:string}[];
  stats:{power:number;radius:number;control:number};
  coins:number;rarity:GrenadeDef['rarity'];findChapter:number|null;
  def:GrenadeDef;
}
const PRESENTATION:Record<string,{icon:string;desc:string;bestFor:string;control:number}>={
  'dream-pop':{icon:'✸',control:70,
    desc:'The standard-issue dream frag: bounces, beeps, pops. One clean blast, no tricks — throw it, it goes off, the pocket is yours.',
    bestFor:'Everyday room-clearing and finishing a hurt dreamer behind cover.'},
  'ricochet-rave':{icon:'↯',control:90,
    desc:'Explodes on EVERY hard bounce, up to 4 booms. Bank it off walls, floors and ceilings into spots you cannot even see.',
    bestFor:'Trick shots around cover and flushing the far side of a wall.'},
  'hype-decoy':{icon:'✕',control:85,
    desc:'Lands and pops an inflatable xFactor hologram. Bots shoot the decoy instead of you — then it pops for real.',
    bestFor:'Drawing fire while you flank, heal, or line up the signature.'},
  'encore-triple':{icon:'✸✸✸',control:45,
    desc:'Triple-boom: boom, hop, boom, hop, BIG finish (45 / 45 / 75). The first flushes them out, the next two catch the dodge.',
    bestFor:'Chokepoints and campers who think one dodge-roll saves them.'},
  'brainfreeze':{icon:'❄',control:95,
    desc:'Small boom, huge chill: everything caught moves at 35% speed for 3.2s. A slowed target is a free headshot.',
    bestFor:'Stopping a rusher mid-dash and setting up your second weapon.'},
  'confetti-cluster':{icon:'✦',control:40,
    desc:'Bursts into 6 bomblets that carpet the room in confetti fire, each popping on its own fuse.',
    bestFor:'Saturating a whole room or the ring edge nobody wants to cross.'},
  'event-horizon':{icon:'◎',control:80,
    desc:'Opens a gravity well that drags dreamers together for 1.6s, then implodes. Pulls bots clean out of cover.',
    bestFor:'Stacking a squad for your signature or yanking campers off a pad.'},
  'ember-bloom':{icon:'♨',control:65,
    desc:'Pops, then leaves the floor burning for 3s. The zone stays dangerous while you reposition.',
    bestFor:'Denying a doorway, a pad, or a choke the ring is pushing them through.'},
  'stalker-spark':{icon:'➤',control:55,
    desc:'Hunts the nearest dreamer on its own and pops on proximity. Dodgeable — barely. It beeps faster as it closes.',
    bestFor:'Punishing runners and finishing fights you cannot chase.'},
};
const effectChip=(g:GrenadeDef):string=>
  g.behavior==='triple'?`×${g.maxBooms} booms`
  :g.behavior==='bounce-boom'?`boom ×${g.maxBooms} bounces`
  :g.behavior==='cluster'?`${g.maxBooms} bomblets`
  :g.behavior==='gravity'?`pull ${g.pull?.radiusM}m`
  :g.behavior==='decoy'?'hologram decoy'
  :g.behavior==='seeker'?'homing'
  :g.slow?`slow ${Math.round(g.slow.factor*100)}%`
  :g.burn?`burn ${g.burn.durationMs/1000}s`:'damage';
export const GRENADE_MODS:GrenadeMod[]=GRENADES.map(g=>{
  const p=PRESENTATION[g.id]??{icon:'✸',desc:g.tagline,bestFor:'',control:60};
  return{id:g.id,name:g.name,icon:p.icon,accent:g.id==='event-horizon'?g.look.glow:g.look.body,
    tagline:g.tagline,desc:p.desc,bestFor:p.bestFor,
    params:[{k:'DMG',v:String(g.dmg)},{k:'RADIUS',v:`${g.radiusM}m`},
      {k:'FUSE',v:`${(g.fuseMs/1000).toFixed(1)}s`},
      {k:'EFFECT',v:effectChip(g)}],
    stats:{power:Math.min(100,g.dmg*(g.maxBooms??1)*0.9),
      radius:Math.min(100,g.radiusM*15),control:p.control},
    coins:g.coins,rarity:g.rarity,findChapter:g.findChapter,def:g};
});
export const DEFAULT_GRENADE_MOD=DEFAULT_GRENADE_ID;
export const grenadeModById=(id:string|null|undefined):GrenadeMod=>
  GRENADE_MODS.find(m=>m.id===grenadeById(id).id)??GRENADE_MODS[0]!;
export const isGrenadeModId=(id:unknown):id is string=>
  resolveGrenadeId(id)!==null;
export const canonicalGrenadeId=(id:string|null|undefined):string=>
  grenadeById(id).id;
