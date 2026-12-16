import {describe,it,expect,vi} from 'vitest';
// WeaponView builds a canvas muzzle-flash texture in its constructor;
// stub just enough DOM for Node. Geometry/materials are real THREE.
vi.stubGlobal('document',{createElement:()=>({
  width:0,height:0,
  getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),
    fillRect(){},save(){},restore(){},translate(){},rotate(){},
    fillStyle:''})})});
import {WeaponView,createWeaponPreview,setWeaponPreview,
  updateWeaponPreview} from './viewmodel';
import {WEAPONS} from '@dreamfall/content';

describe('weapon viewmodels (0.11 Pass 7)',()=>{
  it('all 9 weapons build a distinct mesh, kick, update, preview',()=>{
    const st={speed:3,grounded:true,ads:false,sprinting:false,
      sliding:false,reloading:-1,lookX:0,lookY:0};
    const counts=new Set<number>();
    WEAPONS.forEach((w,i)=>{
      const v=new WeaponView(i,'#ff2d95');
      let meshes=0; v.group.traverse(o=>{if(o.type==='Mesh')meshes++});
      expect(meshes,w.id).toBeGreaterThan(8);
      counts.add(meshes);
      v.kick(w.kick); // sword: swing sweep, guns: recoil + flash
      for(let f=0;f<30;f++)v.update(1/60,st);
      v.setWeapon((i+1)%WEAPONS.length); v.setWeapon(i);
      const p=createWeaponPreview(w.id);
      setWeaponPreview(p,w.id); updateWeaponPreview(p,0.016,1);
      expect(p.userData.weaponId).toBe(w.id);
    });
    expect(counts.size).toBeGreaterThan(4); // silhouettes really differ
  });
  it('store look still skins its weapon; switching away is stock',()=>{
    const v=new WeaponView(0,'#ff2d95','w-neonx');
    expect(v.currentLook).toBe('w-neonx');
    v.setWeapon(6); // comet-bazooka has no look yet: must not throw
    v.setLook(undefined);
    v.setLook('w-gearheart'); // look bound to lance switches weapon
    expect(v.currentLook).toBe('w-gearheart');
  });
});
