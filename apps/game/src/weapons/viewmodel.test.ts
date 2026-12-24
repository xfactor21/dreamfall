import {describe,it,expect,vi} from 'vitest';
// WeaponView builds a canvas muzzle-flash texture in its constructor;
// stub just enough DOM for Node. Geometry/materials are real THREE.
vi.stubGlobal('document',{createElement:()=>({
  width:0,height:0,
  getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),
    fillRect(){},save(){},restore(){},translate(){},rotate(){},
    fillStyle:''})})});
import * as THREE from 'three';
import {WeaponView,WEAPON_PACK_SPECS,createWeaponPreview,setWeaponPreview,
  updateWeaponPreview} from './viewmodel';
import {WEAPONS,WEAPON_LOOKS} from '@dreamfall/content';

// Every weapon in weapons.json has its own builder branch in viewmodel.ts.
// If content renames/adds one, this list must change with a new silhouette —
// silently falling back to the plain carbine is the failure this guards.
const EXPECTED_IDS=[
  'pulse-rifle','scattergun','keytar-blaster','monolith-lance','glitch-smg',
  'echo-burst-rifle','comet-bazooka','nightmare-sword','prism-beam',
  'chaos-sparkler','x-shuriken-launcher','void-needle','gear-repeater',
  'spore-burster','obsidian-shardcaster','dread-talon','dream-popper',
  'heart-lance','starlight-aria','wake-cannon','channel-zapper',
  'mirror-shard-fan','x-mic-cannon','throwable-axes',
];
// Props held in the hand have no sight; everything else gets an open ring.
const NO_SIGHT=new Set(['nightmare-sword','dread-talon','starlight-aria',
  'throwable-axes']);

function meshesOf(v:WeaponView):THREE.Mesh[]{
  const out:THREE.Mesh[]=[];
  v.group.traverse(o=>{if(o instanceof THREE.Mesh)out.push(o)});
  return out;
}
/** Silhouette fingerprint: bounds + mesh count + geometry mix. Two weapons
 *  sharing a generic receiver would collide here. */
function fingerprint(v:WeaponView):string{
  const meshes=meshesOf(v);
  const box=new THREE.Box3().setFromObject(v.group);
  const size=box.getSize(new THREE.Vector3());
  const kinds=new Map<string,number>();
  for(const m of meshes)kinds.set(m.geometry.type,(kinds.get(m.geometry.type)??0)+1);
  return [size.x,size.y,size.z].map(n=>n.toFixed(2)).join('x')
    +`|${meshes.length}|`
    +[...kinds].sort().map(([k,n])=>`${k}:${n}`).join(',');
}

describe('weapon viewmodels (24 distinct silhouettes)',()=>{
  it('weapons.json roster matches the builder roster',()=>{
    expect(WEAPONS.map(w=>w.id)).toEqual(EXPECTED_IDS);
  });
  it('all 24 build a genuinely distinct mesh, kick, update, preview',()=>{
    const st={speed:3,grounded:true,ads:false,sprinting:false,
      sliding:false,reloading:-1,lookX:0,lookY:0};
    const prints=new Map<string,string>();
    WEAPONS.forEach((w,i)=>{
      const v=new WeaponView(i,'#ff2d95');
      expect(meshesOf(v).length,w.id).toBeGreaterThan(12);
      const fp=fingerprint(v);
      expect(prints.has(fp),`${w.id} duplicates ${prints.get(fp)}`).toBe(false);
      prints.set(fp,w.id);
      v.kick(w.kick); // sword: swing sweep, guns: recoil + flash
      for(let f=0;f<30;f++)v.update(1/60,st);
      v.setWeapon((i+1)%WEAPONS.length); v.setWeapon(i);
      const p=createWeaponPreview(w.id);
      setWeaponPreview(p,w.id); updateWeaponPreview(p,0.016,1);
      expect(p.userData.weaponId).toBe(w.id);
    });
    expect(prints.size).toBe(WEAPONS.length);
  });
  it('every weapon has glove hands and a sane forward muzzle',()=>{
    WEAPONS.forEach((w,i)=>{
      const v=new WeaponView(i,'#ff2d95');
      const gloves=meshesOf(v).filter(m=>m.name==='glove');
      expect(gloves.length,w.id).toBeGreaterThanOrEqual(2);
      // 0.24: forearms + fingers visibly hold every weapon
      expect(meshesOf(v).filter(m=>m.name==='forearm').length,w.id)
        .toBeGreaterThanOrEqual(2);
      expect(meshesOf(v).filter(m=>m.name==='glove-finger').length,w.id)
        .toBeGreaterThanOrEqual(8);
      const m=v.muzzle.position;
      expect(Number.isFinite(m.x+m.y+m.z),w.id).toBe(true);
      expect(m.z,w.id).toBeLessThan(-0.3); // ahead of the receiver
      expect(Math.abs(m.x),w.id).toBeLessThan(0.2);
      expect(m.y,w.id).toBeGreaterThan(-0.1);
      expect(m.y,w.id).toBeLessThan(0.3);
    });
  });
  it('sights are open-centre rings, never a filled disc',()=>{
    WEAPONS.forEach((w,i)=>{
      const v=new WeaponView(i,'#ff2d95');
      const sights=meshesOf(v).filter(m=>m.name==='open-sight');
      if(NO_SIGHT.has(w.id)){expect(sights.length,w.id).toBe(0);return}
      expect(sights.length,w.id).toBeGreaterThanOrEqual(1);
      for(const s of sights)
        expect(s.geometry.type,w.id).toBe('TorusGeometry');
      // Mirror fan: shards orbit the ring, nothing sits in its centre.
      if(w.id==='mirror-shard-fan'){
        const ring=sights[0]!;
        const centre=ring.position;
        for(const m of meshesOf(v)){
          if(m===ring||m.name==='glove')continue;
          if(m.geometry.type==='TorusGeometry')continue; // rings are open
          const d=Math.hypot(m.position.x-centre.x,m.position.y-centre.y);
          if(Math.abs(m.position.z-centre.z)<0.03)
            expect(d,'shard in ring centre').toBeGreaterThan(0.055);
        }
      }
    });
  });
  it('every store look builds on its weapon (pattern overlays included)',()=>{
    for(const look of WEAPON_LOOKS){
      const p=createWeaponPreview(look.id);
      expect(p.userData.weaponId,look.id).toBe(look.weaponId);
      let meshes=0; p.traverse(o=>{if(o.type==='Mesh')meshes++});
      expect(meshes,look.id).toBeGreaterThan(12);
    }
  });
  it('weapons pack Batch A+B specs: muzzle forward, sight above grip',()=>{
    expect(Object.keys(WEAPON_PACK_SPECS).sort()).toEqual(
      ['comet-bazooka','echo-burst-rifle','glitch-smg',
       'monolith-lance','pulse-rifle','scattergun']);
    for(const [id,spec] of Object.entries(WEAPON_PACK_SPECS)){
      expect(spec.muzzle[2],id).toBeLessThan(-0.35);
      expect(spec.sightY,id).toBeGreaterThan(0.15);
      expect(spec.gripL[2],id).toBeLessThan(-0.2);
      expect(spec.flashMs,id).toBeGreaterThan(0);
    }
  });
  it('store look still skins its weapon; switching away is stock',()=>{
    const v=new WeaponView(0,'#ff2d95','w-neonx');
    expect(v.currentLook).toBe('w-neonx');
    v.setWeapon(6); // comet-bazooka: look bound elsewhere must not throw
    v.setLook(undefined);
    v.setLook('w-gearheart'); // look bound to lance switches weapon
    expect(v.currentLook).toBe('w-gearheart');
  });
});
