import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {operatorById,type Operator} from '@dreamfall/content';
/** Procedural operator rigs — one designed silhouette per skin (content
 *  `skin.kind`): beanie+stripes, void hood, brass knight, mushroom cap,
 *  monolith slab, keytar-on-back, horned nightmare, rookie cap, card-knight
 *  shield, singer gown+mic, surfer board, host top-hat. Beta 6 sculpt
 *  pass: lathed torso, capsule limbs with sphere joints, capsule boots,
 *  ellipsoid chest plate, rounded helm/backpack/keytar — no raw boxes.
 *  Still stylized primitives, but every operator reads differently in
 *  menu/store/in-game. Origin at feet, faces +z, ~1.95 m (gown/hat taller).
 *
 *  Preview API for menu/store (ui/Game integration):
 *    const preview=createOperatorPreview(save.equippedSkin); scene.add(preview)
 *    setOperatorSkin(preview, hoveredId)   // swap mesh in place, keeps transform
 *    updateOperatorPreview(preview, dt, t) // turntable + idle bob each frame
 *  In-game/bots keep using operatorMesh(op) directly. */
export interface OperatorMeshOptions{weapon?:boolean;shadow?:boolean}

type Add=(geo:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,
  rx?:number,ry?:number,rz?:number)=>THREE.Mesh;

export function operatorMesh(op:Operator,opts:OperatorMeshOptions={}):THREE.Group{
  const g=new THREE.Group();
  g.name=`operator:${op.id}`;
  const kind=op.skin?.kind??'rookie';
  const bulky=op.skin?.silhouette==='bulky', slim=op.skin?.silhouette==='slim';
  const gown=op.skin?.silhouette==='gown';
  // 0.9 skin finishes by rarity: matte common -> satin rare -> metallic
  // epic -> iridescent-trim legendary (envMapIntensity rides the IBL).
  const rarity=op.rarity??'common';
  const finish=rarity==='legendary'?{rough:0.32,metal:0.72,env:1.25}
    :rarity==='epic'?{rough:0.42,metal:0.58,env:1.0}
    :rarity==='rare'?{rough:0.55,metal:0.42,env:0.8}
    :{rough:0.68,metal:0.28,env:0.6};
  const mat=(color:string,rough=finish.rough,metal=finish.metal)=>
    new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal,
      envMapIntensity:finish.env});
  const c1=mat(op.c1),c2=mat(op.c2),dark=mat('#1a1030',0.5);
  const trim=mat(op.skin?.trim??op.accent,0.32,0.85);
  trim.envMapIntensity=finish.env+0.25;
  const accent=new THREE.MeshStandardMaterial({color:op.accent,
    emissive:op.accent,emissiveIntensity:1.25,roughness:0.35,
    metalness:0.2,envMapIntensity:0.7});
  const pale=mat('#e8e4ff',0.45,0.1);
  const add:Add=(geo,m,x,y,z,rx=0,ry=0,rz=0)=>{
    const mesh=new THREE.Mesh(geo,m);
    mesh.position.set(x,y,z); mesh.rotation.set(rx,ry,rz);
    mesh.castShadow=opts.shadow??true; g.add(mesh); return mesh;
  };
  const W=bulky?1.22:slim?0.88:1; // torso width scale by silhouette

  // ---- legs / gown / boots ----
  if(gown){
    const gownMesh=add(new THREE.LatheGeometry(
      [[0.52,0],[0.46,0.3],[0.34,0.7],[0.2,1.05],[0.16,1.15]]
        .map(([r=0,y=0])=>new THREE.Vector2(r,y)),26),c1,0,0.02,0);
    gownMesh.scale.z=0.92;
    add(new THREE.TorusGeometry(0.5,0.035,8,24),accent,0,0.06,0,Math.PI/2);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
      add(new THREE.OctahedronGeometry(0.045),accent,Math.cos(a)*0.44,0.35,Math.sin(a)*0.44);}
  }else{
    for(const sx of[-1,1]){
      const leg=add(new THREE.CapsuleGeometry(0.14*W,0.52,6,14),c2,sx*0.19*W,0.48,0);
      leg.name=sx<0?'leg-l':'leg-r';
      const boot=add(new THREE.CapsuleGeometry(0.105,0.2,5,14),dark,
        sx*0.19*W,0.09,0.07,Math.PI/2);
      boot.name=sx<0?'boot-l':'boot-r';
      boot.scale.z=0.78;
      add(new THREE.SphereGeometry(0.13*W,16,12),c2,sx*0.19*W,0.82,0.04); // knee joint
      add(new THREE.TorusGeometry(0.155*W,0.04,8,20),accent,
        sx*0.19*W,0.86,0,Math.PI/2); // knee band
      if(kind==='knight'||kind==='royal'){
        const greave=add(new THREE.SphereGeometry(0.5,16,12),trim,
          sx*0.19*W,0.52,0.1);
        greave.scale.set(0.28,0.46,0.2);
      }
    }
  }
  // ---- torso, belt, chest plate + chest mark by design ----
  const torso=add(new THREE.LatheGeometry(
    [[0.3,0],[0.42,0.18],[0.44,0.45],[0.4,0.72],[0.3,0.92],[0.16,1.02]]
      .map(([r=0,y=0])=>new THREE.Vector2(r*W,y)),28),c1,0,0.78,0);
  torso.scale.z=0.82;
  add(new THREE.CylinderGeometry(0.41*W,0.44*W,0.16,24),dark,0,0.94,0);
  const chestPlate=add(new THREE.SphereGeometry(0.5,22,17),c2,0,1.32,0.22*W);
  chestPlate.scale.set(0.62*W,0.68,0.34);
  const chest=op.skin?.chest??'✕';
  if(chest==='✕'||chest==='crack'){
    for(const r of[Math.PI/4,-Math.PI/4]){
      const bar=add(new THREE.BoxGeometry(0.5,0.085,0.04),accent,0,1.36,0.4*W);
      bar.rotation.z=r;
    }
  }else if(chest==='gear'){
    add(new THREE.TorusGeometry(0.17,0.055,8,18),trim,0,1.36,0.4*W);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
      add(new THREE.BoxGeometry(0.07,0.1,0.04),trim,Math.cos(a)*0.21,1.36+Math.sin(a)*0.21,0.4*W,0,0,a);}
    add(new THREE.OctahedronGeometry(0.07),accent,0,1.36,0.43*W);
  }else if(chest==='spade'||chest==='star'||chest==='leaf'){
    const mark=add(new THREE.OctahedronGeometry(0.19),accent,0,1.38,0.4*W);
    mark.scale.set(0.85,1.25,0.3);
    add(new THREE.BoxGeometry(0.06,0.16,0.04),accent,0,1.14,0.4*W);
  }else if(chest==='keys'){
    for(let i=0;i<5;i++)
      add(new THREE.BoxGeometry(0.075,0.3,0.04),i%2?dark:pale,-0.18+i*0.09,1.34,0.4*W);
  }else if(chest==='wave'||chest==='circuit'){
    for(let i=0;i<3;i++)
      add(new THREE.TorusGeometry(0.16-i*0.035,0.028,6,18,Math.PI),accent,
        0,1.24+i*0.13,0.4*W,0,0,0);
  }else if(chest==='bowtie'){
    for(const sx of[-1,1])
      add(new THREE.ConeGeometry(0.09,0.18,4),accent,sx*0.1,1.52,0.4*W,0,0,sx*Math.PI/2);
    add(new THREE.SphereGeometry(0.05,10,10),trim,0,1.52,0.42*W);
  }
  // beta8 sculpt: collar torus, hip spheres, belt pouches, back glow spine
  add(new THREE.TorusGeometry(0.24*W,0.055,10,24),accent,0,1.68,0,Math.PI/2);
  for(const sx of[-1,1]){
    add(new THREE.SphereGeometry(0.17*W,16,12),c2,sx*0.24*W,0.88,0);
    const pouch=add(new THREE.SphereGeometry(0.13,14,11),dark,sx*0.36*W,0.92,0.18);
    pouch.scale.set(0.8,1,0.7);
  }
  for(let i=0;i<4;i++)add(new THREE.SphereGeometry(0.045,10,8),accent,0,1.05+i*0.18,-0.42);
  // ---- shoulders + arms to a stub rifle (or mic for singer) ----
  for(const sx of[-1,1]){
    add(new THREE.SphereGeometry(0.21*W,20,15),bulky?trim:c2,sx*0.48*W,1.52,0);
    if(bulky)add(new THREE.TorusGeometry(0.2*W,0.045,8,20),accent,sx*0.48*W,1.52,0,0,Math.PI/2);
    const arm=add(new THREE.CapsuleGeometry(0.11,0.42,6,14),c1,sx*0.44*W,1.18,0.14,0.9,0,sx*0.35);
    arm.name=sx<0?'arm-l':'arm-r';
    add(new THREE.SphereGeometry(0.095,14,11),trim,sx*0.52*W,1.27,0); // elbow joint
    add(new THREE.SphereGeometry(0.1,14,11),dark,sx*0.3*W,1.02,0.38); // glove
  }
  if(opts.weapon??true){
    if(kind==='singer'){ // mic-stand lance held upright
      add(new THREE.CylinderGeometry(0.025,0.025,1.5,8),dark,0.34,1.15,0.4);
      add(new THREE.SphereGeometry(0.11,14,12),accent,0.34,1.98,0.4);
      add(new THREE.TorusGeometry(0.13,0.02,8,18),trim,0.34,1.98,0.4);
    }else{
      const held=add(new THREE.CapsuleGeometry(0.075,0.58,5,14),dark,
        0.14,1.28,0.52,Math.PI/2);
      held.scale.set(0.85,1,1.15);
      add(new RoundedBoxGeometry(0.1,0.05,0.2,2,0.02),accent,0.14,1.38,0.44);
      add(new THREE.CylinderGeometry(0.03,0.03,0.24,14),trim,0.14,1.3,0.95,Math.PI/2);
    }
  }
  // ---- head + visor ----
  add(new THREE.SphereGeometry(0.32,26,20),c2,0,1.86,0);
  if(kind==='ego'||kind==='mono'||kind==='royal'||kind==='nightmare'){
    for(const sx of[-1,1])for(const r of[Math.PI/4,-Math.PI/4]){ // ✕ eyes
      const bar=add(new THREE.BoxGeometry(0.15,0.035,0.03),accent,sx*0.13,1.9,0.29);
      bar.rotation.z=r;
    }
  }else{
    const visor=add(new THREE.CapsuleGeometry(0.07,0.3,5,14),accent,0,1.9,0.26,0,0,Math.PI/2);
    visor.scale.z=0.72;
  }
  // ---- headgear / back piece per skin kind (the silhouette read) ----
  switch(kind){
    case 'beanie':{ // EGO pink/black striped beanie + pom
      add(new THREE.SphereGeometry(0.35,20,12,0,Math.PI*2,0,Math.PI*0.55),dark,0,1.92,0);
      for(let i=0;i<3;i++)
        add(new THREE.TorusGeometry(0.345-i*0.035,0.032,8,22),
          i%2?dark:accent,0,2.02+i*0.09,0,Math.PI/2);
      add(new THREE.SphereGeometry(0.09,12,10),accent,0,2.32,0);
      break}
    case 'hood':{ // void hood + mask + echo fins
      add(new THREE.ConeGeometry(0.44,0.85,16,1,true),c1,0,2.05,-0.06,-0.18);
      add(new RoundedBoxGeometry(0.34,0.2,0.08,2,0.035),dark,0,1.72,0.27);
      for(const sx of[-1,1])
        add(new THREE.ConeGeometry(0.09,0.55,4),accent,sx*0.34,1.62,-0.34,0.7,0,sx*0.5);
      break}
    case 'knight':{ // brass helm, plume, gear shield on back
      add(new THREE.CylinderGeometry(0.35,0.38,0.42,16),trim,0,2.02,0);
      const plume=add(new THREE.SphereGeometry(0.5,16,12),accent,0,2.36,-0.05,-0.2);
      plume.scale.set(0.12,0.42,0.62);
      const shield=add(new THREE.CylinderGeometry(0.42,0.42,0.07,20),trim,0,1.34,-0.46,Math.PI/2);
      shield.scale.y=1.15;
      add(new THREE.TorusGeometry(0.2,0.05,8,16),accent,0,1.34,-0.52);
      break}
    case 'mushroom':{ // cap hood with spots + spore satchel
      add(new THREE.SphereGeometry(0.52,20,12,0,Math.PI*2,0,Math.PI*0.5),
        mat('#2c8a5e',0.7,0.05),0,1.98,0);
      const r=[0.2,0.85,1.7,2.6,3.6,4.8,5.6];
      for(const a of r)
        add(new THREE.SphereGeometry(0.07,10,8),accent,Math.cos(a)*0.36,2.28,Math.sin(a)*0.36);
      add(new RoundedBoxGeometry(0.36,0.3,0.16,3,0.06),mat('#8a6a3f',0.8,0.05),0.3,1.05,-0.38,0,0,0.2);
      break}
    case 'monolith':{ // obsidian slab helm + floating shard
      const slab=add(new THREE.CapsuleGeometry(0.27,0.34,6,18),dark,0,2.08,-0.03);
      slab.scale.z=0.78;
      add(new THREE.TorusGeometry(0.28,0.04,8,22),accent,0,2.42,-0.03,Math.PI/2);
      const shard=add(new THREE.OctahedronGeometry(0.16),accent,0.42,2.15,-0.2);
      shard.scale.y=1.9; shard.name='float-shard';
      break}
    case 'keytar':{ // mohawk + keytar slung on back
      const mohawk=add(new THREE.SphereGeometry(0.5,16,12),accent,0,2.26,-0.04,-0.25);
      mohawk.scale.set(0.14,0.52,0.58);
      const body=add(new RoundedBoxGeometry(0.62,0.34,0.1,3,0.045),c1,0.05,1.3,-0.46,0,0,0.65);
      body.name='back-keytar';
      for(let i=0;i<6;i++)
        add(new THREE.BoxGeometry(0.07,0.2,0.04),i%2?dark:pale,
          -0.16+i*0.085,1.42-i*0.055,-0.53,0,0,0.65);
      add(new THREE.BoxGeometry(0.09,0.55,0.08),c2,0.42,1.62,-0.46,0,0,0.65);
      break}
    case 'nightmare':{ // horns + cracked shell fins
      for(const sx of[-1,1])
        add(new THREE.ConeGeometry(0.09,0.55,8),dark,sx*0.3,2.28,0,0,0,sx*-0.55);
      for(let i=0;i<3;i++)
        add(new THREE.ConeGeometry(0.13,0.6-i*0.12,4),c1,0,1.62-i*0.28,-0.44,0.55);
      break}
    case 'royal':{ // crown helm + playing-card shield
      add(new THREE.CylinderGeometry(0.36,0.34,0.3,8),trim,0,2.12,0);
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
        add(new THREE.ConeGeometry(0.06,0.2,4),accent,Math.cos(a)*0.3,2.36,Math.sin(a)*0.3);}
      add(new RoundedBoxGeometry(0.62,0.88,0.06,3,0.03),pale,0,1.32,-0.46);
      const spade=add(new THREE.OctahedronGeometry(0.2),accent,0,1.42,-0.51);
      spade.scale.set(0.85,1.25,0.25);
      break}
    case 'singer':{ // circlet + star
      add(new THREE.TorusGeometry(0.33,0.035,8,22),trim,0,2.08,0,Math.PI/2-0.25);
      const star=add(new THREE.OctahedronGeometry(0.11),accent,0,2.24,0.24);
      star.scale.set(1,1.5,0.4);
      break}
    case 'surfer':{ // storm hood + dream-board on back
      add(new THREE.ConeGeometry(0.42,0.7,16,1,true),c1,0,2.02,-0.05,-0.15);
      const board=add(new THREE.CapsuleGeometry(0.24,0.85,4,12),c1,0,1.42,-0.48,0,0,0.35);
      board.scale.z=0.28;
      add(new THREE.BoxGeometry(0.07,1.05,0.04),accent,0,1.42,-0.56,0,0,0.35);
      break}
    case 'host':{ // top hat + lantern pack
      add(new THREE.CylinderGeometry(0.42,0.42,0.05,20),dark,0,2.12,0);
      add(new THREE.CylinderGeometry(0.27,0.29,0.42,20),dark,0,2.34,0);
      add(new THREE.CylinderGeometry(0.3,0.3,0.1,20),accent,0,2.18,0);
      add(new RoundedBoxGeometry(0.3,0.4,0.2,3,0.07),dark,0,1.3,-0.44);
      add(new THREE.SphereGeometry(0.13,12,10),accent,0,1.3,-0.56);
      break}
    default:{ // rookie cap
      add(new THREE.SphereGeometry(0.35,20,12,0,Math.PI*2,0,Math.PI*0.5),c1,0,1.94,0);
      add(new RoundedBoxGeometry(0.4,0.05,0.3,2,0.025),accent,0,2.02,0.36);
    }
  }
  // backpack cell (skins with a signature back piece already have theirs)
  if(!['knight','royal','keytar','surfer','host','mushroom'].includes(kind)){
    const pack=add(new THREE.CapsuleGeometry(0.24*W,0.34,6,16),dark,0,1.3,-0.44);
    pack.scale.z=0.55;
    add(new RoundedBoxGeometry(0.3*W,0.4,0.05,2,0.025),accent,0,1.3,-0.53);
  }
  // antenna with accent tip (comms read, all skins)
  add(new THREE.CylinderGeometry(0.016,0.016,0.42,6),dark,0.3*W,2.12,-0.08,0,0,-0.3);
  add(new THREE.SphereGeometry(0.05,10,10),accent,0.37*W,2.32,-0.08);
  g.userData={operatorId:op.id,skinKind:kind,accent:op.accent,
    previewPose:op.skin?.previewPose??'hero',accentMat:accent,rarity};
  return g;
}

/** Procedural locomotion for operator meshes (BR bots, MP remotes,
 *  menu preview): leg/arm swing from ground speed, body bob + lean,
 *  beat-pulsing accent trim. NOT skeletal animation — named-part
 *  procedural gait, honest to the stack. `phase` is caller-owned
 *  (advance by speed*dt) so stride matches travel. */
export function animateOperator(group:THREE.Group,
    opts:{speed:number;phase:number;t:number;aiming?:boolean}){
  const k=Math.min(1,Math.abs(opts.speed)/4.5);
  const swing=Math.sin(opts.phase)*0.62*k;
  const set=(name:string,rx:number)=>{
    const o=group.getObjectByName(name);
    if(o)o.rotation.x=rx;
  };
  set('leg-l',swing); set('leg-r',-swing);
  set('boot-l',swing*0.7); set('boot-r',-swing*0.7);
  if(!opts.aiming){set('arm-l',0.9-swing*0.55);set('arm-r',0.9+swing*0.55)}
  if(k>0.03)group.rotation.x=k*0.07; // forward lean at speed
  const accent=group.userData.accentMat as
    THREE.MeshStandardMaterial|undefined;
  if(accent){ // trim breathes on the 120 BPM beat (0.5 s period)
    const beat=1-Math.abs(((opts.t%0.5)/0.5)*2-1);
    accent.emissiveIntensity=1.05+beat*0.55;
  }
}
/** Idle preview poses from content skin.previewPose (menu/store). */
export function poseOperator(group:THREE.Group,t:number){
  const pose=(group.userData.previewPose as string)??'hero';
  const breathe=Math.sin(t*1.8)*0.02;
  group.rotation.x=pose==='crouch'?0.32:pose==='lurk'?0.18
    :pose==='scout'?0.1:breathe;
  group.rotation.z=pose==='stage'?Math.sin(t*2.4)*0.06
    :pose==='guard'?0.03:0;
  const armL=group.getObjectByName('arm-l');
  const armR=group.getObjectByName('arm-r');
  if(armL)armL.rotation.x=pose==='stage'?2.4+Math.sin(t*2.4)*0.3
    :pose==='guard'?1.25:0.9;
  if(armR)armR.rotation.x=pose==='stage'?0.4:pose==='guard'?1.25:0.9;
  const legL=group.getObjectByName('leg-l');
  const legR=group.getObjectByName('leg-r');
  if(legL)legL.rotation.x=pose==='crouch'?-0.5:pose==='scout'?0.3:0;
  if(legR)legR.rotation.x=pose==='crouch'?0.45:pose==='scout'?-0.25:0;
}

/** Dispose geometries/materials under a group (preview swaps, world rebuilds). */
export function disposeObject(root:THREE.Object3D){
  root.traverse(o=>{
    if(o instanceof THREE.Mesh){
      o.geometry.dispose();
      const m=o.material as THREE.Material|THREE.Material[];
      (Array.isArray(m)?m:[m]).forEach(x=>x.dispose());
    }
  });
}

/** Swap the skin on an existing group in place (menu/store hover+equip):
 *  transform/parent preserved, old meshes disposed. Works on a bare
 *  operatorMesh group or a createOperatorPreview group. */
export function setOperatorSkin(group:THREE.Group,operatorId:string):THREE.Group{
  const op=operatorById(operatorId);
  const preview=group.userData.preview as THREE.Group|undefined;
  if(preview){
    const fresh=operatorMesh(op);
    disposeObject(preview); preview.clear(); preview.add(fresh);
    group.userData.operatorId=op.id;
    const ring=group.userData.ring as THREE.Mesh|undefined;
    if(ring)(ring.material as THREE.MeshStandardMaterial).emissive.set(op.accent);
    return group;
  }
  const pos=group.position.clone(),rot=group.rotation.clone(),scale=group.scale.clone();
  const fresh=operatorMesh(op);
  disposeObject(group); group.clear();
  for(const child of[...fresh.children])group.add(child);
  group.position.copy(pos); group.rotation.copy(rot); group.scale.copy(scale);
  group.userData={operatorId:op.id,skinKind:op.skin.kind,accent:op.accent,
    previewPose:op.skin.previewPose};
  return group;
}

/** Menu/store turntable preview: operator on a glowing pedestal ring.
 *  Actually loads/changes via setOperatorSkin(preview,id) on hover/select;
 *  call updateOperatorPreview(preview,dt,t) per frame (slow spin + idle bob,
 *  pauses are the caller's choice). Caller owns scene/camera/renderer. */
export function createOperatorPreview(operatorId:string):THREE.Group{
  const op=operatorById(operatorId);
  const root=new THREE.Group(); root.name=`operator-preview:${op.id}`;
  const inner=new THREE.Group(); inner.add(operatorMesh(op)); root.add(inner);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(0.85,1,0.12,36),
    new THREE.MeshStandardMaterial({color:'#1d0f3d',roughness:0.45,metalness:0.6}));
  disc.position.y=-0.06; disc.receiveShadow=true; root.add(disc);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.88,0.035,10,44),
    new THREE.MeshStandardMaterial({color:op.accent,emissive:op.accent,emissiveIntensity:1.6}));
  ring.rotation.x=Math.PI/2; ring.position.y=0.02; root.add(ring);
  const light=new THREE.PointLight(op.accent,7,6,1.8);
  light.position.set(1.4,2.2,1.8); root.add(light);
  root.userData={preview:inner,ring,operatorId:op.id,spin:0.6};
  return root;
}
export function updateOperatorPreview(root:THREE.Group,dt:number,t:number){
  const inner=root.userData.preview as THREE.Group|undefined;
  if(!inner)return;
  inner.rotation.y+=dt*(root.userData.spin as number??0.6);
  inner.position.y=Math.sin(t*1.8)*0.035;
  const mesh=inner.children[0] as THREE.Group|undefined;
  if(mesh){poseOperator(mesh,t);
    animateOperator(mesh,{speed:0,phase:0,t,aiming:true})}
  const shard=inner.getObjectByName('float-shard');
  if(shard){shard.rotation.y+=dt*1.6;shard.position.y=2.15+Math.sin(t*2.2)*0.07}
}
