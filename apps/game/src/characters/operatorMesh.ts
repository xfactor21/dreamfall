import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {operatorById,skinById,goggleXColor,avatarHeightScale,type Operator} from '@dreamfall/content';
import {buildOperatorRig,RigPartBuilder,getOperatorAnimator,
  type OperatorBoneName,type RigPartHandle} from './rig';
export {getOperatorAnimator,operatorClips,OPERATOR_BONE_NAMES} from './rig';
export type {OperatorAnimator,OperatorAnimInput,OperatorRig,
  OperatorBoneName,OperatorClipName} from './rig';
/** Procedural operator rigs — one designed silhouette per skin (content
 *  `skin.kind`): beanie+stripes, void hood, brass knight, mushroom cap,
 *  monolith slab, keytar-on-back, horned nightmare, rookie cap, card-knight
 *  shield, singer gown+mic, surfer board, host top-hat.
 *
 *  0.10 Pass 1: parts are rigid-weighted SkinnedMeshes on a real
 *  18-bone skeleton (characters/rig.ts) with segmented thigh/shin and
 *  upper-arm/forearm so knees/elbows actually bend at the joint.
 *  AnimationMixer clips idle/walk/run blend by speed; aim/fire/hit/
 *  crouch/preview-poses layer additively; death is a clamped clip.
 *  Origin at feet, faces +z, ~1.95 m (gown/hat taller).
 *
 *  Preview API for menu/store (ui/Game integration):
 *    const preview=createOperatorPreview(save.equippedSkin); scene.add(preview)
 *    setOperatorSkin(preview, hoveredId)   // swap mesh in place, keeps transform
 *    updateOperatorPreview(preview, dt, t) // turntable + pose/idle each frame
 *  In-game/bots keep using operatorMesh(op) + animateOperator(group,{...}). */
export interface OperatorMeshOptions{weapon?:boolean;shadow?:boolean;
  /** Equipped avatar skin id (0.18): palette + design override for
   *  the procedural fallback (dark Alice / spades knight). Ignored
   *  when the skin belongs to a different avatar. */
  skinId?:string}

type Add=(bone:OperatorBoneName,geo:THREE.BufferGeometry,m:THREE.Material,
  x:number,y:number,z:number,rx?:number,ry?:number,rz?:number)=>RigPartHandle;

export function operatorMesh(baseOp:Operator,opts:OperatorMeshOptions={}):THREE.Group{
  const skin=opts.skinId?skinById(opts.skinId):undefined;
  const op:Operator=skin&&skin.avatarId===baseOp.id
    ?{...baseOp,accent:skin.accent,skin:skin.design,
      ...(skin.palette?{c1:skin.palette.c1,c2:skin.palette.c2}:{})}
    :baseOp;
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
  const W=bulky?1.22:slim?0.88:1; // torso width scale by silhouette
  const rig=buildOperatorRig(W);
  const parts=new RigPartBuilder(rig,opts.shadow??true);
  const add:Add=(bone,geo,m,x,y,z,rx=0,ry=0,rz=0)=>
    parts.add(bone,geo,m,x,y,z,rx,ry,rz);
  const side=(sx:number)=>sx<0?'l':'r';

  // ---- legs / gown / boots (segmented: thigh -> shin -> boot) ----
  if(gown){
    const gownMesh=add('hips',new THREE.LatheGeometry(
      [[0.52,0],[0.46,0.3],[0.34,0.7],[0.2,1.05],[0.16,1.15]]
        .map(([r=0,y=0])=>new THREE.Vector2(r,y)),26),c1,0,0.02,0);
    gownMesh.scale.z=0.92;
    add('hips',new THREE.TorusGeometry(0.5,0.035,8,24),accent,0,0.06,0,Math.PI/2);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
      add('hips',new THREE.OctahedronGeometry(0.045),accent,Math.cos(a)*0.44,0.35,Math.sin(a)*0.44);}
  }else{
    for(const sx of[-1,1]){
      const s=side(sx);
      parts.limb(`hip-${s}` as OperatorBoneName,
        new THREE.CapsuleGeometry(0.135*W,0.17,6,14),c2,
        rig.rest[`hip-${s}` as OperatorBoneName],
        rig.rest[`knee-${s}` as OperatorBoneName],`leg-${s}`);
      parts.limb(`knee-${s}` as OperatorBoneName,
        new THREE.CapsuleGeometry(0.11*W,0.14,6,14),c2,
        rig.rest[`knee-${s}` as OperatorBoneName],
        rig.rest[`ankle-${s}` as OperatorBoneName]);
      const boot=add(`ankle-${s}` as OperatorBoneName,
        new THREE.CapsuleGeometry(0.105,0.2,5,14),dark,
        sx*0.19*W,0.09,0.07,Math.PI/2);
      boot.name=`boot-${s}`;
      boot.scale.z=0.78;
      add(`knee-${s}` as OperatorBoneName,
        new THREE.SphereGeometry(0.125*W,16,12),c2,sx*0.19*W,0.5,0.04); // knee joint
      add(`knee-${s}` as OperatorBoneName,
        new THREE.TorusGeometry(0.14*W,0.038,8,20),accent,
        sx*0.19*W,0.54,0.01,Math.PI/2); // knee band
      if(kind==='knight'||kind==='royal'){
        const greave=add(`knee-${s}` as OperatorBoneName,
          new THREE.SphereGeometry(0.5,16,12),trim,sx*0.19*W,0.42,0.1);
        greave.scale.set(0.26,0.4,0.18);
      }
    }
  }
  // ---- torso, belt, chest plate + chest mark by design ----
  const torso=add('spine',new THREE.LatheGeometry(
    [[0.3,0],[0.42,0.18],[0.44,0.45],[0.4,0.72],[0.3,0.92],[0.16,1.02]]
      .map(([r=0,y=0])=>new THREE.Vector2(r*W,y)),28),c1,0,0.78,0);
  torso.scale.z=0.82;
  add('hips',new THREE.CylinderGeometry(0.41*W,0.44*W,0.16,24),dark,0,0.94,0);
  const chestPlate=add('chest',new THREE.SphereGeometry(0.5,22,17),c2,0,1.32,0.22*W);
  chestPlate.scale.set(0.62*W,0.68,0.34);
  const chest=op.skin?.chest??'✕';
  if(chest==='✕'||chest==='crack'){
    for(const r of[Math.PI/4,-Math.PI/4]){
      const bar=add('chest',new THREE.BoxGeometry(0.5,0.085,0.04),accent,0,1.36,0.4*W);
      bar.rotation.z=r;
    }
  }else if(chest==='gear'){
    add('chest',new THREE.TorusGeometry(0.17,0.055,8,18),trim,0,1.36,0.4*W);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
      add('chest',new THREE.BoxGeometry(0.07,0.1,0.04),trim,Math.cos(a)*0.21,1.36+Math.sin(a)*0.21,0.4*W,0,0,a);}
    add('chest',new THREE.OctahedronGeometry(0.07),accent,0,1.36,0.43*W);
  }else if(chest==='heart'){
    // True heart glyph (Card Knight Crimson Heart + Alice): two
    // lobes over a downward point — never a recolored spade.
    for(const sx of[-1,1]){
      const lobe=add('chest',new THREE.SphereGeometry(0.105,14,10),
        accent,sx*0.095,1.44,0.4*W);
      lobe.scale.set(1,1,0.38);lobe.name='suit-glyph-heart';
    }
    const point=add('chest',new THREE.ConeGeometry(0.17,0.34,4),
      accent,0,1.22,0.4*W,0,Math.PI/4,Math.PI);
    point.scale.set(1.15,1,0.38);point.name='suit-glyph-heart';
  }else if(chest==='spade'||chest==='star'||chest==='leaf'){
    const mark=add('chest',new THREE.OctahedronGeometry(0.19),accent,0,1.38,0.4*W);
    mark.scale.set(0.85,1.25,0.3);
    if(chest==='spade')mark.name='suit-glyph-spade';
    add('chest',new THREE.BoxGeometry(0.06,0.16,0.04),accent,0,1.14,0.4*W);
  }else if(chest==='keys'){
    for(let i=0;i<5;i++)
      add('chest',new THREE.BoxGeometry(0.075,0.3,0.04),i%2?dark:pale,-0.18+i*0.09,1.34,0.4*W);
  }else if(chest==='wave'||chest==='circuit'){
    for(let i=0;i<3;i++)
      add('chest',new THREE.TorusGeometry(0.16-i*0.035,0.028,6,18,Math.PI),accent,
        0,1.24+i*0.13,0.4*W,0,0,0);
  }else if(chest==='bowtie'){
    for(const sx of[-1,1])
      add('chest',new THREE.ConeGeometry(0.09,0.18,4),accent,sx*0.1,1.52,0.4*W,0,0,sx*Math.PI/2);
    add('chest',new THREE.SphereGeometry(0.05,10,10),trim,0,1.52,0.42*W);
  }
  // collar torus, hip spheres, belt pouches, back glow spine
  add('neck',new THREE.TorusGeometry(0.24*W,0.055,10,24),accent,0,1.68,0,Math.PI/2);
  for(const sx of[-1,1]){
    add('hips',new THREE.SphereGeometry(0.17*W,16,12),c2,sx*0.24*W,0.88,0);
    const pouch=add('hips',new THREE.SphereGeometry(0.13,14,11),dark,sx*0.36*W,0.92,0.18);
    pouch.scale.set(0.8,1,0.7);
  }
  for(let i=0;i<4;i++)
    add(i<2?'spine':'chest',new THREE.SphereGeometry(0.045,10,8),accent,0,1.05+i*0.18,-0.42);
  // ---- shoulders + segmented arms to the held weapon (or mic) ----
  for(const sx of[-1,1]){
    const s=side(sx);
    add(`shoulder-${s}` as OperatorBoneName,
      new THREE.SphereGeometry(0.21*W,20,15),bulky?trim:c2,sx*0.48*W,1.52,0);
    if(bulky)add(`shoulder-${s}` as OperatorBoneName,
      new THREE.TorusGeometry(0.2*W,0.045,8,20),accent,sx*0.48*W,1.52,0,0,Math.PI/2);
    parts.limb(`shoulder-${s}` as OperatorBoneName,
      new THREE.CapsuleGeometry(0.105,0.09,6,14),c1,
      rig.rest[`shoulder-${s}` as OperatorBoneName],
      rig.rest[`elbow-${s}` as OperatorBoneName],`arm-${s}`);
    add(`elbow-${s}` as OperatorBoneName,
      new THREE.SphereGeometry(0.095,14,11),trim,
      rig.rest[`elbow-${s}` as OperatorBoneName].x,
      rig.rest[`elbow-${s}` as OperatorBoneName].y,
      rig.rest[`elbow-${s}` as OperatorBoneName].z); // elbow joint
    parts.limb(`elbow-${s}` as OperatorBoneName,
      new THREE.CapsuleGeometry(0.09,0.19,6,14),c1,
      rig.rest[`elbow-${s}` as OperatorBoneName],
      rig.rest[`wrist-${s}` as OperatorBoneName]);
    add(`wrist-${s}` as OperatorBoneName,
      new THREE.SphereGeometry(0.1,14,11),dark,sx*0.3*W,1.02,0.38); // glove
  }
  if(opts.weapon??true){
    if(kind==='singer'){ // mic-stand lance held upright
      add('weapon',new THREE.CylinderGeometry(0.025,0.025,1.5,8),dark,0.34,1.15,0.4);
      add('weapon',new THREE.SphereGeometry(0.11,14,12),accent,0.34,1.98,0.4);
      add('weapon',new THREE.TorusGeometry(0.13,0.02,8,18),trim,0.34,1.98,0.4);
    }else{
      const held=add('weapon',new THREE.CapsuleGeometry(0.075,0.58,5,14),dark,
        0.14,1.28,0.52,Math.PI/2);
      held.scale.set(0.85,1,1.15);
      add('weapon',new RoundedBoxGeometry(0.1,0.05,0.2,2,0.02),accent,0.14,1.38,0.44);
      add('weapon',new THREE.CylinderGeometry(0.03,0.03,0.24,14),trim,0.14,1.3,0.95,Math.PI/2);
    }
  }
  // ---- head + face ----
  // Human types (0.15.7): regular skin face + eyes in menu, pull-down
  // goggles/visor with X lenses resting UP on the forehead; gameplay
  // start pulls them down (setGogglesDown). xFactor: XX mask full time.
  const HUMAN=['rookie','wanderer','host','keytar','singer','surfer','mushroom','chris','gremlin'];
  const human=HUMAN.includes(kind);
  const skinMat=mat('#d9a37e',0.55,0.05);
  add('head',new THREE.SphereGeometry(0.32,26,20),
    human?skinMat:kind==='xfactor'?dark:c2,0,1.86,0);
  if(human){
    for(const sx of[-1,1]){
      add('head',new THREE.SphereGeometry(0.045,10,8),dark,sx*0.12,1.92,0.29); // eye
      add('head',new THREE.BoxGeometry(0.11,0.025,0.02),dark,sx*0.12,2.0,0.3); // brow
    }
    add('head',new THREE.BoxGeometry(0.12,0.025,0.02),mat('#8a5a44',0.6,0),0,1.72,0.3); // mouth
    // goggles UP (forehead): frame + 2 X lenses + strap, named meshes
    const blackMat=mat('#050508',0.35,0.4);
    const frame=add('head',new RoundedBoxGeometry(0.52,0.16,0.07,2,0.03),blackMat,0,2.14,0.24);
    frame.name='goggles-frame';
    for(const sx of[-1,1]){
      const lens=add('head',new RoundedBoxGeometry(0.2,0.12,0.03,2,0.02),
        mat('#050508',0.15,0.7),sx*0.13,2.14,0.29);
      lens.name=`goggles-lens-${sx<0?'l':'r'}`;
      // DIGITAL X: segmented pixel bars in the character's unique color
      const xMat=new THREE.MeshStandardMaterial({color:goggleXColor(op.id),
        emissive:goggleXColor(op.id),emissiveIntensity:2.2,roughness:0.3});
      for(const r of[Math.PI/4,-Math.PI/4])for(let seg=-1;seg<=1;seg++){
        const bar=add('head',new THREE.BoxGeometry(0.045,0.03,0.02),xMat,
          sx*0.13+Math.cos(r)*seg*0.05,2.14+Math.sin(r)*seg*0.05,0.31);
        bar.rotation.z=r;bar.name=`goggles-x-${sx<0?'l':'r'}-${r>0?'a':'b'}${seg+1}`;
      }
    }
    const strap=add('head',new THREE.TorusGeometry(0.33,0.03,8,22),blackMat,0,2.14,0,Math.PI/2);
    strap.name='goggles-strap';
  }else if(kind==='ego'||kind==='mono'||kind==='royal'||kind==='nightmare'||kind==='xfactor'){
    for(const sx of[-1,1])for(const r of[Math.PI/4,-Math.PI/4]){ // ✕ eyes
      const bar=add('head',new THREE.BoxGeometry(0.15,0.035,0.03),accent,sx*0.13,1.9,0.29);
      bar.rotation.z=r;
    }
    if(kind==='xfactor'){ // FULL mask plate — no face, NO goggles, ever
      const mask=add('head',new THREE.SphereGeometry(0.335,24,18),mat('#0a0a12',0.4,0.3),0,1.86,0.03);
      mask.scale.set(0.92,1.05,0.82);mask.name='xfactor-full-mask';
      // stitched grin (mask, full time)
      add('head',new THREE.BoxGeometry(0.3,0.03,0.02),accent,0,1.68,0.29);
      for(let i=0;i<5;i++)
        add('head',new THREE.BoxGeometry(0.025,0.09,0.02),accent,-0.12+i*0.06,1.68,0.3);
    }
  }else{
    const visor=add('head',new THREE.CapsuleGeometry(0.07,0.3,5,14),accent,0,1.9,0.26,0,0,Math.PI/2);
    visor.scale.z=0.72;
  }
  // ---- headgear / back piece per skin kind (the silhouette read) ----
  switch(kind){
    case 'xfactor':{ // BASE xFactor (Chris refs): black/pink striped
      // hoodie up, XX stitched mask, X chest/back, crossbody, cargos
      const hood=add('head',new THREE.SphereGeometry(0.42,22,16,0,Math.PI*2,0,Math.PI*0.72),dark,0,1.92,-0.05);
      hood.scale.set(1,1.08,1);
      for(let i=0;i<3;i++) // hood pink stripes
        add('head',new THREE.TorusGeometry(0.4-i*0.045,0.04,8,24),accent,0,2.06+i*0.11,-0.05,Math.PI/2);
      add('head',new THREE.TorusGeometry(0.34,0.045,8,24),accent,0,1.86,0.1,Math.PI/2-0.35); // hood rim
      for(const sx of[-1,1])for(let i=0;i<3;i++) // sleeve stripes
        add(`shoulder-${sx<0?'l':'r'}` as OperatorBoneName,
          new THREE.TorusGeometry(0.13,0.035,8,16),accent,sx*0.52,1.42-i*0.16,0.08,0,0,sx*0.35);
      const strap=add('chest',new THREE.BoxGeometry(0.13,1.05,0.05),dark,0,1.32,0.43);
      strap.rotation.z=0.7; // crossbody strap
      add('hips',new RoundedBoxGeometry(0.42,0.3,0.18,2,0.05),dark,-0.3,1.02,0.36,0,0,0.15); // bag
      for(const r of[Math.PI/4,-Math.PI/4]){ // big back X
        const bar=add('chest',new THREE.BoxGeometry(0.72,0.13,0.04),accent,0,1.38,-0.46);
        bar.rotation.z=r;
      }
      for(const sx of[-1,1]) // cargo pockets
        add(`knee-${sx<0?'l':'r'}` as OperatorBoneName,
          new RoundedBoxGeometry(0.24,0.3,0.14,2,0.04),dark,sx*0.3,0.62,0.12);
      break}
    case 'gremlin':{ // petite chaotic girl: pink/cyan twin-tails,
      // oversized X hoodie, spray can + sparkler, modest full coverage
      const pink=mat('#ff2d95',0.45,0.1),cyan=mat('#22d3ee',0.45,0.1);
      for(const sx of[-1,1]){
        const tail=add('head',new THREE.CapsuleGeometry(0.13,0.55,6,12),
          sx<0?pink:cyan,sx*0.42,1.72,-0.08,0,0,sx*0.35);
        tail.scale.z=0.75;
        add('head',new THREE.SphereGeometry(0.11,12,10),sx<0?cyan:pink,sx*0.3,2.12,0.05); // tie
        add(`shoulder-${sx<0?'l':'r'}` as OperatorBoneName, // baggy sleeves
          new THREE.CapsuleGeometry(0.16,0.3,6,12),c1,sx*0.52,1.28,0.05,0,0,sx*0.25);
      }
      add('head',new THREE.SphereGeometry(0.35,20,12,0,Math.PI*2,0,Math.PI*0.45),dark,0,1.98,-0.03); // hair cap
      const hoodie=add('spine',new THREE.CylinderGeometry(0.52,0.62,0.85,20),c1,0,1.12,0);
      hoodie.scale.z=0.85; // oversized hoodie body
      add('hips',new THREE.TorusGeometry(0.56,0.05,8,22),accent,0,0.72,0,Math.PI/2);
      // spray can in right hand + sparkler sparks
      add('weapon',new THREE.CylinderGeometry(0.07,0.07,0.24,12),cyan,0.42,1.18,0.48);
      add('weapon',new THREE.CylinderGeometry(0.045,0.045,0.07,10),pink,0.42,1.33,0.48);
      for(let i=0;i<6;i++)
        add('weapon',new THREE.OctahedronGeometry(0.035),accent,
          0.42+Math.sin(i*2.4)*0.16,1.48+Math.cos(i*1.7)*0.1,0.52);
      break}
    case 'chris':{ // Chris himself: pink spiky hair, X tank, tattoos,
      // jeans (c2), white X sneakers; sunglasses = his pull-down goggles
      const hairMat=mat('#ff2d95',0.45,0.1),hairDark=mat('#1a1030',0.5,0.05);
      for(let i=0;i<9;i++){const a=(i/8-0.5)*1.9;
        const spike=add('head',new THREE.ConeGeometry(0.09,0.34,6),
          i%2?hairMat:hairDark,Math.sin(a)*0.24,2.24,Math.cos(a)*0.14-0.04);
        spike.rotation.z=-Math.sin(a)*0.55;spike.rotation.x=0.25;}
      add('head',new THREE.SphereGeometry(0.34,20,12,0,Math.PI*2,0,Math.PI*0.42),hairDark,0,1.96,-0.02);
      for(const sx of[-1,1]){ // tattoo bands on bare arms
        for(let i=0;i<3;i++)
          add(`shoulder-${sx<0?'l':'r'}` as OperatorBoneName,
            new THREE.TorusGeometry(0.115,0.028,8,16),dark,sx*0.5,1.44-i*0.13,0.06,0,0,sx*0.3);
        const shoe=add(`ankle-${sx<0?'l':'r'}` as OperatorBoneName,
          new RoundedBoxGeometry(0.2,0.13,0.42,2,0.05),pale,sx*0.19,0.07,0.1);
        shoe.name=`boot-${sx<0?'l':'r'}`;
        for(const r of[Math.PI/4,-Math.PI/4]){
          const bar=add(`ankle-${sx<0?'l':'r'}` as OperatorBoneName,
            new THREE.BoxGeometry(0.11,0.03,0.02),accent,sx*0.19,0.09,0.32);
          bar.rotation.z=r;
        }
      }
      break}    case 'beanie':{ // EGO pink/black striped beanie + pom
      add('head',new THREE.SphereGeometry(0.35,20,12,0,Math.PI*2,0,Math.PI*0.55),dark,0,1.92,0);
      for(let i=0;i<3;i++)
        add('head',new THREE.TorusGeometry(0.345-i*0.035,0.032,8,22),
          i%2?dark:accent,0,2.02+i*0.09,0,Math.PI/2);
      add('head',new THREE.SphereGeometry(0.09,12,10),accent,0,2.32,0);
      break}
    case 'hood':{ // void hood + mask + echo fins
      add('head',new THREE.ConeGeometry(0.44,0.85,16,1,true),c1,0,2.05,-0.06,-0.18);
      add('head',new RoundedBoxGeometry(0.34,0.2,0.08,2,0.035),dark,0,1.72,0.27);
      for(const sx of[-1,1])
        add('chest',new THREE.ConeGeometry(0.09,0.55,4),accent,sx*0.34,1.62,-0.34,0.7,0,sx*0.5);
      break}
    case 'knight':{ // brass helm, plume, gear shield on back
      add('head',new THREE.CylinderGeometry(0.35,0.38,0.42,16),trim,0,2.02,0);
      const plume=add('head',new THREE.SphereGeometry(0.5,16,12),accent,0,2.36,-0.05,-0.2);
      plume.scale.set(0.12,0.42,0.62);
      const shield=add('chest',new THREE.CylinderGeometry(0.42,0.42,0.07,20),trim,0,1.34,-0.46,Math.PI/2);
      shield.scale.y=1.15;
      add('chest',new THREE.TorusGeometry(0.2,0.05,8,16),accent,0,1.34,-0.52);
      break}
    case 'mushroom':{ // cap hood with spots + spore satchel
      add('head',new THREE.SphereGeometry(0.52,20,12,0,Math.PI*2,0,Math.PI*0.5),
        mat('#2c8a5e',0.7,0.05),0,1.98,0);
      const r=[0.2,0.85,1.7,2.6,3.6,4.8,5.6];
      for(const a of r)
        add('head',new THREE.SphereGeometry(0.07,10,8),accent,Math.cos(a)*0.36,2.28,Math.sin(a)*0.36);
      add('hips',new RoundedBoxGeometry(0.36,0.3,0.16,3,0.06),mat('#8a6a3f',0.8,0.05),0.3,1.05,-0.38,0,0,0.2);
      break}
    case 'monolith':{ // obsidian slab helm + floating shard
      const slab=add('head',new THREE.CapsuleGeometry(0.27,0.34,6,18),dark,0,2.08,-0.03);
      slab.scale.z=0.78;
      add('head',new THREE.TorusGeometry(0.28,0.04,8,22),accent,0,2.42,-0.03,Math.PI/2);
      const shard=add('head',new THREE.OctahedronGeometry(0.16),accent,0.42,2.15,-0.2);
      shard.scale.y=1.9; shard.name='float-shard';
      break}
    case 'keytar':{ // mohawk + keytar slung on back
      const mohawk=add('head',new THREE.SphereGeometry(0.5,16,12),accent,0,2.26,-0.04,-0.25);
      mohawk.scale.set(0.14,0.52,0.58);
      const body=add('chest',new RoundedBoxGeometry(0.62,0.34,0.1,3,0.045),c1,0.05,1.3,-0.46,0,0,0.65);
      body.name='back-keytar';
      for(let i=0;i<6;i++)
        add('chest',new THREE.BoxGeometry(0.07,0.2,0.04),i%2?dark:pale,
          -0.16+i*0.085,1.42-i*0.055,-0.53,0,0,0.65);
      add('chest',new THREE.BoxGeometry(0.09,0.55,0.08),c2,0.42,1.62,-0.46,0,0,0.65);
      break}
    case 'nightmare':{ // horns + cracked shell fins
      for(const sx of[-1,1])
        add('head',new THREE.ConeGeometry(0.09,0.55,8),dark,sx*0.3,2.28,0,0,0,sx*-0.55);
      for(let i=0;i<3;i++)
        add('chest',new THREE.ConeGeometry(0.13,0.6-i*0.12,4),c1,0,1.62-i*0.28,-0.44,0.55);
      break}
    case 'royal':{ // crown helm + playing-card shield
      add('head',new THREE.CylinderGeometry(0.36,0.34,0.3,8),trim,0,2.12,0);
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
        add('head',new THREE.ConeGeometry(0.06,0.2,4),accent,Math.cos(a)*0.3,2.36,Math.sin(a)*0.3);}
      add('chest',new RoundedBoxGeometry(0.62,0.88,0.06,3,0.03),pale,0,1.32,-0.46);
      if(op.skin?.chest==='heart'){
        for(const sx of[-1,1]){
          const lobe=add('chest',new THREE.SphereGeometry(0.11,14,10),
            accent,sx*0.1,1.5,-0.51);
          lobe.scale.set(1,1,0.35);lobe.name='suit-glyph-heart';
        }
        const point=add('chest',new THREE.ConeGeometry(0.18,0.36,4),
          accent,0,1.27,-0.51,0,Math.PI/4,Math.PI);
        point.scale.set(1.15,1,0.35);point.name='suit-glyph-heart';
      }else{
        const spade=add('chest',new THREE.OctahedronGeometry(0.2),accent,0,1.42,-0.51);
        spade.scale.set(0.85,1.25,0.25);spade.name='suit-glyph-spade';
        add('chest',new THREE.BoxGeometry(0.07,0.18,0.04),accent,0,1.16,-0.51);
      }
      break}
    case 'singer':{ // circlet + star
      add('head',new THREE.TorusGeometry(0.33,0.035,8,22),trim,0,2.08,0,Math.PI/2-0.25);
      const star=add('head',new THREE.OctahedronGeometry(0.11),accent,0,2.24,0.24);
      star.scale.set(1,1.5,0.4);
      break}
    case 'surfer':{ // storm hood + dream-board on back
      add('head',new THREE.ConeGeometry(0.42,0.7,16,1,true),c1,0,2.02,-0.05,-0.15);
      const board=add('chest',new THREE.CapsuleGeometry(0.24,0.85,4,12),c1,0,1.42,-0.48,0,0,0.35);
      board.scale.z=0.28;
      add('chest',new THREE.BoxGeometry(0.07,1.05,0.04),accent,0,1.42,-0.56,0,0,0.35);
      break}
    case 'host':{ // top hat + lantern pack
      add('head',new THREE.CylinderGeometry(0.42,0.42,0.05,20),dark,0,2.12,0);
      add('head',new THREE.CylinderGeometry(0.27,0.29,0.42,20),dark,0,2.34,0);
      add('head',new THREE.CylinderGeometry(0.3,0.3,0.1,20),accent,0,2.18,0);
      add('chest',new RoundedBoxGeometry(0.3,0.4,0.2,3,0.07),dark,0,1.3,-0.44);
      add('chest',new THREE.SphereGeometry(0.13,12,10),accent,0,1.3,-0.56);
      break}
    case 'alice':{ // Alice B fallback: split hair, opposite bows, mirror
      const blonde=mat('#e3c98f',0.5,0.05),blackHair=mat('#17141c',0.45,0.1);
      for(const sx of[-1,1]){
        const hair=add('head',new THREE.SphereGeometry(0.34,18,14),
          sx<0?blonde:blackHair,sx*0.16,1.82,-0.1);
        hair.scale.set(0.72,1.45,0.85);
        const fall=add('chest',new THREE.CapsuleGeometry(0.11,0.5,4,10),
          sx<0?blonde:blackHair,sx*0.3,1.28,-0.18);
        fall.scale.z=0.6;
        // opposite bows: black over blonde, crimson over black
        const bowMat=sx<0?dark:accent;
        for(const bx of[-1,1]){
          const wing=add('head',new THREE.ConeGeometry(0.09,0.22,4),bowMat,
            sx*0.17+bx*0.09,2.22,0.08,0,0,bx*Math.PI/2);
          wing.scale.z=0.45;
        }
      }
      // split apron: white half / black half + red seam stitches
      const apronW=add('hips',new THREE.ConeGeometry(0.34,0.85,10,1,false,0,Math.PI),
        pale,-0.02,0.55,0.1); apronW.rotation.y=Math.PI/2;
      const apronB=add('hips',new THREE.ConeGeometry(0.34,0.85,10,1,false,0,Math.PI),
        dark,0.02,0.55,0.1); apronB.rotation.y=-Math.PI/2;
      for(let i=0;i<6;i++)
        add('chest',new THREE.BoxGeometry(0.1,0.025,0.03),accent,0,1.55-i*0.16,0.42*W,0,0,i%2?0.6:-0.6);
      // gold cracked hand mirror in right hand
      add('weapon',new THREE.TorusGeometry(0.17,0.035,8,22),trim,0.34,1.62,0.5);
      const glass=add('weapon',new THREE.CircleGeometry(0.16,22),
        mat('#3a0a18',0.15,0.6),0.34,1.62,0.5);
      glass.name='alice-mirror';
      add('weapon',new THREE.CylinderGeometry(0.025,0.03,0.24,10),trim,0.34,1.34,0.5);
      break}
    case 'wanderer':{ // cooler layered outfit, subtle stitched Xs,
      // twin THROWABLE axes on back + one in hand
      add('head',new THREE.ConeGeometry(0.42,0.72,16,1,true),c1,0,2.04,-0.06,-0.16); // hood
      const coat=add('spine',new THREE.CylinderGeometry(0.46,0.58,0.95,18,1,true),c1,0,1.08,-0.04);
      coat.scale.z=0.85;
      add('hips',new THREE.TorusGeometry(0.5,0.045,8,22),dark,0,0.66,0,Math.PI/2); // coat hem
      for(const sx of[-1,1]){ // subtle small stitched Xs (sleeve + hem)
        for(const r of[Math.PI/4,-Math.PI/4]){
          const bar=add(`shoulder-${sx<0?'l':'r'}` as OperatorBoneName,
            new THREE.BoxGeometry(0.09,0.02,0.02),trim,sx*0.52,1.3,0.16);
          bar.rotation.z=r;
          const hem=add('hips',new THREE.BoxGeometry(0.08,0.018,0.02),trim,sx*0.3,0.78,0.42);
          hem.rotation.z=r;
        }
        // back axes crossed
        const handle=add('chest',new THREE.CylinderGeometry(0.028,0.028,0.72,8),dark,sx*0.16,1.42,-0.5,0,0,sx*0.55);
        handle.name=`throwable-axe-back-${sx<0?'l':'r'}`;
        const head=add('chest',new THREE.ConeGeometry(0.16,0.3,4),trim,sx*0.36,1.72,-0.5,0,0,sx*-0.9);
        head.scale.z=0.35;head.name=`throwable-axe-head-${sx<0?'l':'r'}`;
      }
      // held throwable axe
      const held=add('weapon',new THREE.CylinderGeometry(0.03,0.03,0.62,8),dark,0.38,1.28,0.52,0.5,0,0.35);
      held.name='throwable-axe-held';
      const blade=add('weapon',new THREE.ConeGeometry(0.19,0.36,4),trim,0.5,1.56,0.58,0,0,-0.9);
      blade.scale.z=0.32;blade.name='throwable-axe-blade';
      break}
    default:{ // rookie cap
      add('head',new THREE.SphereGeometry(0.35,20,12,0,Math.PI*2,0,Math.PI*0.5),c1,0,1.94,0);
      add('head',new RoundedBoxGeometry(0.4,0.05,0.3,2,0.025),accent,0,2.02,0.36);
    }
  }
  // backpack cell (skins with a signature back piece already have theirs)
  if(!['knight','royal','keytar','surfer','host','mushroom','alice','xfactor','chris','gremlin','wanderer'].includes(kind)){
    const pack=add('chest',new THREE.CapsuleGeometry(0.24*W,0.34,6,16),dark,0,1.3,-0.44);
    pack.scale.z=0.55;
    add('chest',new RoundedBoxGeometry(0.3*W,0.4,0.05,2,0.025),accent,0,1.3,-0.53);
  }
  // antenna with accent tip (comms read, all skins)
  add('head',new THREE.CylinderGeometry(0.016,0.016,0.42,6),dark,0.3*W,2.12,-0.08,0,0,-0.3);
  add('head',new THREE.SphereGeometry(0.05,10,10),accent,0.37*W,2.32,-0.08);
  parts.finalize(g);
  g.scale.setScalar(avatarHeightScale(op.id)); // xFactor 1.06 taller, Gremlin 0.82 petite
  g.userData={operatorId:op.id,skinId:skin?.avatarId===baseOp.id?skin.id:undefined,skinKind:kind,accent:op.accent,
    previewPose:op.skin?.previewPose??'hero',accentMat:accent,rarity,rig};
  return g;
}

export interface AnimateOperatorOptions{
  speed:number;phase:number;t:number;aiming?:boolean;
  /** Frame dt; estimated from `t` when omitted (legacy callers). */
  dt?:number;
  /** 0..1 crouch/cover amount (additive layer). */
  crouch?:number;
  /** Latch the death clip (revive by passing false again). */
  dead?:boolean;
  /** Preview pose layer (stage|guard|scout|lurk). */
  pose?:string;
}
/** Skeletal locomotion for operator meshes (BR bots, MP remotes,
 *  menu preview): idle/walk/run blend by ground speed with stride
 *  pinned to the caller's gait `phase`, additive aim/crouch layers,
 *  beat-pulsing accent trim. API-compatible with the old procedural
 *  gait; dt is estimated from `t` for legacy callers. */
export function animateOperator(group:THREE.Group,opts:AnimateOperatorOptions){
  const animator=getOperatorAnimator(group);
  if(!animator)return;
  const dt=opts.dt??(animator.lastT!==undefined
    ?Math.min(0.05,Math.max(0.001,opts.t-animator.lastT)):1/60);
  animator.update(dt,{speed:opts.speed,phase:opts.phase,t:opts.t,
    aiming:opts.aiming,crouch:opts.crouch,dead:opts.dead,pose:opts.pose});
}
/** Pull-down goggles (0.15.7): t 0 = up on forehead (menu), 1 = down
 *  over eyes (gameplay). Named goggles-* meshes translate as one. */
export function setGogglesDown(group:THREE.Group,t:number){
  const k=Math.min(1,Math.max(0,t));
  group.traverse(o=>{if(o.name.startsWith('goggles-')){
    o.position.y=-0.23*k;o.position.z=0.05*k;}});
  group.userData.gogglesDown=k;
}
/** One-shot additive fire recoil (weapon kick + chest/shoulder). */
export function operatorFire(group:THREE.Group){
  getOperatorAnimator(group)?.triggerFire();
}
/** One-shot additive hit flinch (chest/head snap + arm sprawl). */
export function operatorHit(group:THREE.Group){
  getOperatorAnimator(group)?.triggerHit();
}
/** Idle preview poses from content skin.previewPose (menu/store),
 *  as additive pose clips over the idle loop. */
export function poseOperator(group:THREE.Group,t:number){
  const animator=getOperatorAnimator(group);
  if(!animator)return;
  const pose=(group.userData.previewPose as string)??'hero';
  const dt=animator.lastT!==undefined
    ?Math.min(0.05,Math.max(0.001,t-animator.lastT)):1/60;
  animator.update(dt,{speed:0,t,pose:pose==='crouch'?undefined:pose,
    crouch:pose==='crouch'?1:0});
}

/** Dispose geometries/materials/skeleton/mixer under a group
 *  (preview swaps, world rebuilds). */
export function disposeObject(root:THREE.Object3D){
  const animator=root.userData.animator as
    {dispose():void}|undefined;
  animator?.dispose();
  const rig=root.userData.rig as {skeleton:THREE.Skeleton}|undefined;
  rig?.skeleton.dispose();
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
export function setOperatorSkin(group:THREE.Group,operatorId:string,
    skinId?:string):THREE.Group{
  const op=operatorById(operatorId);
  const preview=group.userData.preview as THREE.Group|undefined;
  if(preview){
    const fresh=operatorMesh(op,{skinId});
    const old=preview.children[0] as THREE.Group|undefined;
    if(old)disposeObject(old);
    preview.clear(); preview.add(fresh);
    group.userData.operatorId=op.id;group.userData.skinId=skinId;
    group.userData.stockGlb=false;group.userData.stockMixer=undefined;
    const ring=group.userData.ring as THREE.Mesh|undefined;
    if(ring)(ring.material as THREE.MeshStandardMaterial).emissive.set(skinId?skinById(skinId)?.accent??op.accent:op.accent);
    return group;
  }
  const pos=group.position.clone(),rot=group.rotation.clone(),scale=group.scale.clone();
  const fresh=operatorMesh(op,{skinId});
  disposeObject(group); group.clear();
  for(const child of[...fresh.children])group.add(child);
  group.position.copy(pos); group.rotation.copy(rot); group.scale.copy(scale);
  group.userData={...fresh.userData};
  return group;
}

/** Menu/store turntable preview: operator on a glowing pedestal ring.
 *  Actually loads/changes via setOperatorSkin(preview,id) on hover/select;
 *  call updateOperatorPreview(preview,dt,t) per frame (slow spin + pose/idle
 *  skeletal animation; pauses are the caller's choice). Caller owns
 *  scene/camera/renderer. */
export function createOperatorPreview(operatorId:string,
    skinId?:string):THREE.Group{
  const op=operatorById(operatorId);
  const root=new THREE.Group(); root.name=`operator-preview:${op.id}`;
  const inner=new THREE.Group(); inner.add(operatorMesh(op,{skinId})); root.add(inner);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(0.85,1,0.12,36),
    new THREE.MeshStandardMaterial({color:'#1d0f3d',roughness:0.45,metalness:0.6}));
  disc.position.y=-0.06; disc.receiveShadow=true; root.add(disc);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.88,0.035,10,44),
    new THREE.MeshStandardMaterial({color:op.accent,emissive:op.accent,emissiveIntensity:1.6}));
  ring.rotation.x=Math.PI/2; ring.position.y=0.02; root.add(ring);
  const light=new THREE.PointLight(op.accent,7,6,1.8);
  light.position.set(1.4,2.2,1.8); root.add(light);
  root.userData={preview:inner,ring,operatorId:op.id,skinId,spin:0.6};
  return root;
}
export function updateOperatorPreview(root:THREE.Group,dt:number,t:number){
  const inner=root.userData.preview as THREE.Group|undefined;
  if(!inner)return;
  inner.rotation.y+=dt*(root.userData.spin as number??0.6);
  inner.position.y=Math.sin(t*1.8)*0.035;
  const stockMixer=root.userData.stockMixer as
    THREE.AnimationMixer|undefined;
  if(stockMixer)stockMixer.update(dt); // authored xFactor stock idle
  const mesh=inner.children[0] as THREE.Group|undefined;
  if(mesh&&!stockMixer){
    const pose=(mesh.userData.previewPose as string)??'hero';
    animateOperator(mesh,{speed:0,phase:0,t,dt,
      pose:pose==='crouch'?undefined:pose,crouch:pose==='crouch'?1:0});
  }
}
