import * as THREE from 'three';
import {WEAPONS,BETA_LEVEL_1,CAMPAIGN,operatorById,weaponLookById,
  weaponIndexById,worldById,weaponDamageMulAtRange,meleeProfileForAvatar,
  applySignatureUpgrades} from '@dreamfall/content';
import {MOVE,createMatch,resonanceAt,stepPlayer} from '@dreamfall/sim';
import {createRenderer} from '../engine/renderer';
import {createPost} from '../engine/post';
import {buildWorld} from '../worlds/buildWorld';
import {createOperatorPreview,setOperatorSkin,updateOperatorPreview,
  operatorMesh,animateOperator,disposeObject} from '../characters/operatorMesh';
import type {MpClient} from '../net/mp';
import type {MpPlayerState} from '@dreamfall/protocol';
import {WeaponView,createWeaponPreview,setWeaponPreview,updateWeaponPreview}
  from '../weapons/viewmodel';
import {normalizeLoadout,loadoutIndices,isInLoadout,resolveWeaponRequest,
  type Loadout} from '../weapons/loadout';
import {PromptGate,type PromptCandidate} from './prompts';
import {Dummies,type DummySpawn,type DummiesOptions} from '../bots/dummies';
import {BrBots} from '../bots/br';
import {linearLevelByChapter} from '../worlds/linear/levels';
import {LinearDirector,type DirectorEvent} from '../worlds/linear/director';
import {placementsToSpawns} from '../worlds/linear/enemies';
import {buildLinearMap} from '../worlds/linear/map';
import {resolveCircle,groundHeightAt,segmentBlocked,coverNear,inRiver,
  fallDamageAt,playerDamageAt,type SolidBox} from '../worlds/physics';
import {platformPoseAt,platformCarryDelta,standingOnPlatform,
  volumeEffects,arenaContract,bossPhasesCrossed} from '../worlds/monument';
import {input,WEAPON_NEXT,WEAPON_PREV,type AimMode} from '../input/InputManager';
import {objectiveProgress,yawToward,formatClock} from './campaign';
import {chapterGoalProgress,spawnPlanForChapter,shardPositions,abilityEffect,
  arenaWave,qualityScaler,initialQualityTier,weaveCost,MATTER_MAX} from './beta2';
import {audio} from '../audio/engine';
import {QueenHazards,QUEEN_CAGE_POS} from './queenHazards';
import {PlayerAvatar,attachStockToPreview} from '../characters/playerAvatar';
import {CinematicDirector,levelStartShot,castleDialogueShot,
  landmarkForChapter,landmarkShot,inLandmarkTrigger}
  from './cinematics';
import {cheshireVariant} from '../worlds/linear/enemies';
import {ALICE_OPERATOR_ID,createAliceKit,castAliceKit,aliceNextAbility,
  aliceDamageMul,aliceRegenPerSec} from './aliceKit';

/** Campaign HUD snapshot (Ch.1 Gearheart Run linear A→B). */
export interface CampaignHud{
  chapter:number; title:string;
  objectiveIndex:number; objectiveTotal:number;
  label:string; hint:string; progress:string;
  distM:number; bearingRad:number; // waypoint marker (relative to yaw)
  elapsedSec:number; parSec:number; clock:string;
  comms:string; toast:string; toastSeq:number;
  finished:boolean;
}
/** HUD snapshot pushed to the React shell (throttled; events bump seq ids). */
export interface HudState{
  health:number; shield:number; ammo:number; mag:number; weaponName:string;
  weaponIndex:number; reloading:boolean; kills:number; deaths:number;
  speed:number; sprinting:boolean; sliding:boolean; dashReady:boolean;
  beatPhase:number; onBeat:boolean; locked:boolean; needsClick:boolean;
  aimMode:AimMode; lockFailed:boolean;
  hitSeq:number; hitKill:boolean; hitResonance:boolean; hitHeadshot:boolean;
  hurtSeq:number; hurtAngle:number;
  campaign:CampaignHud|null;
  wave:number; abilityReady:boolean; abilityName:string; matter:number;
  goalLabel:string;
  /** Environmental prompt: live status (in cover/river) or a once-ever
   *  context-triggered tutorial (see gameplay/prompts.ts). */
  envPrompt:string; envPromptId:string;
  envPromptKind:'status'|'tutorial'|'';
  inCover:boolean; inRiver:boolean;
  /** Carried weapons only (0.15 loadout): [primary,secondary,melee]
   *  roster indices. HUD renders exactly these three slots. */
  loadoutIndices:[number,number,number];
  mp:{code:string;players:MpPlayerState[];feed:string[];pingMs:number;
    status:string}|null;
  br:BrHud|null;
  boss:BossHud|null;
  /** Active cinematic (input locked, third-person avatar visible). */
  cinematic:CinematicHud|null;
}
export interface CinematicHud{
  kind:string;title:string;speaker:string;line:string;
}
/** Red Queen boss bar (Ch.4): 3 health ROUNDS, one heart pip each —
 *  emptying a round refills the bar, it does not kill her until ♥ 0. */
export interface BossHud{
  name:string; round:number; roundsTotal:number;
  healthFrac:number; hearts:number; // hearts = rounds remaining incl. current
  state:'active'|'transition'|'staggered';
  cageNotches:number; // 0..3, Alice's cage drops one per round cleared
}
/** Battle Royale HUD (offline player-avatar bots; no multiplayer). */
export interface BrHud{
  alive:number; total:number; placement:number|null;
  killFeed:string[]; zoneRadius:number; zonePhase:number;
  zoneDps:number; finished:boolean; winnerName:string|null;
  toast:string; toastSeq:number;
}
/** arena = legacy alias for br (Quick Play headline). practice = waves. */
export type SessionKind='arena'|'campaign'|'br'|'practice'|'mp';
export interface BrResult{placement:number;kills:number;coins:number}
export interface CampaignResult{chapter:number;timeSec:number;kills:number;deaths:number}
export interface GameOptions{
  worldId:string; operatorId:string; weaponLookId?:string|null;
  /** 0.15 loadout: 1 primary + 1 secondary (+ melee always). */
  loadout?:Loadout;
  /** 0.16.2 chosen signature mods [tier1,tier2,tier3] for this avatar. */
  signatureUpgrades?:readonly (string|null)[];
  /** Tutorial prompt ids already seen (persisted in save) + callback
   *  fired once when a new one finishes/dismisses, to persist it. */
  seenPrompts?:readonly string[];
  onPromptSeen?:(id:string)=>void;
  kind:SessionKind; chapterId?:number; abilityId?:string;
  difficulty?:'rookie'|'standard'|'nightmare';
  reducedFlash?:boolean; reducedMotion?:boolean;
  onHud:(h:HudState)=>void;
  onCampaignComplete?:(r:CampaignResult)=>void;
  onWaveClear?:(wave:number,rewardCoins:number)=>void;
  onBrComplete?:(r:BrResult)=>void;
  /** Private-room multiplayer client (kind 'mp'): server bots fill. */
  mp?:MpClient;
}
const STEP_MS=1000/60; // client steps sim at 60 Hz; server authority 30 Hz (P4)

/** Client game: menu orbit/preview backdrop + first-person arena and the
 *  Ch.1 Gearheart Run campaign (linear objectives, encounter waves,
 *  checkpoints, Point B finish). Sim owns movement (packages/sim); this
 *  file owns camera feel, shooting feedback, enemies, campaign state and
 *  the HUD bridge. Menu preview: hero turntable + weapon-look preview swap
 *  live on hover/equip (setOperator/setWeaponLook/setPreviewFocus). */
export class Game{
  private raf=0; private last=performance.now(); private acc=0;
  private mode:'menu'|'play'='menu';
  private kind:SessionKind;
  private overlay=false;
  private previewFocus:'orbit'|'operator'|'weapon'='orbit';
  dispose=()=>{};
  setMode(mode:'menu'|'play',kind:SessionKind=this.kind){
    this.mode=mode;this.kind=kind;
    if(mode==='menu'){this.overlay=false;input.setOverlayOpen(false)}
    input.setGameplayActive(mode==='play');
    this.pullGoggles(mode==='play'); // goggles down at gameplay start
  }
  /** Pause/settings overlay. ARENA: live menu — sim, enemies and the beat
   *  keep running on a neutral input frame (you can still be shot).
   *  CAMPAIGN: sim frozen solid — no stepping, timers, or world clock. */
  setOverlay(open:boolean,kind:SessionKind=this.kind){
    this.overlay=open;this.kind=kind;input.setOverlayOpen(open);
  }
  /** Menu backdrop framing: orbit (PLAY) vs hero/weapon preview close-up. */
  setPreviewFocus(focus:'orbit'|'operator'|'weapon'){this.previewFocus=focus}
  // Assigned in constructor (closure state): live equip swaps, no rebuild.
  setOperator:(operatorId:string)=>void=()=>{};
  pullGoggles:(down:boolean)=>void=()=>{};
  /** Skip the active cinematic (HUD button / Enter / Space / tap). */
  skipCinematic:()=>void=()=>{};
  setWeaponLook:(lookId:string|null)=>void=()=>{};
  /** Dismiss the showing tutorial prompt (HUD ✕); seen forever. */
  dismissPrompt:()=>void=()=>{};
  previewOperator:(operatorId:string)=>void=()=>{};
  previewWeaponLook:(lookId:string)=>void=()=>{};

  constructor(private canvas:HTMLCanvasElement,opts:GameOptions){
    const {worldId,kind,onHud}=opts;
    this.kind=kind;
    const isCampaign=kind==='campaign';
    const isBr=kind==='br'||kind==='arena';
    const isPractice=kind==='practice';
    const isMp=kind==='mp'&&!!opts.mp;
    const mp=isMp?opts.mp!:null;
    const chapterId=opts.chapterId??1;
    const chapterDef=CAMPAIGN.find(c=>c.id===chapterId)??CAMPAIGN[0]!;
    audio.setChapter(chapterId);
    // Ch.1-3: separate linear maps + director. Ch.4-6: legacy trials.
    const linear=isCampaign?linearLevelByChapter(chapterId):undefined;
    const level=isCampaign&&chapterId===1&&!linear?BETA_LEVEL_1:undefined;
    const renderer=createRenderer(canvas);
    const world=worldById(isCampaign?chapterDef.arena:worldId);
    const difficulty=opts.difficulty??'standard';
    const ability=abilityEffect(opts.abilityId??'ab-nova')??abilityEffect('ab-nova')!;
    let op=operatorById(opts.operatorId);
    const built=linear?buildLinearMap(world,linear)
      :buildWorld(world,level?{campaignLevel:level}:undefined);
    const scene=built.scene;
    // A4 shared solids: linear maps register theirs; arena solids derive
    // from collider AABBs so props/walls block player+bots, not just shots.
    const arenaSolids:SolidBox[]=[];
    if(!built.solids){
      const bb=new THREE.Box3();
      for(const c of built.colliders){
        bb.setFromObject(c);
        const sx=bb.max.x-bb.min.x,sy=bb.max.y-bb.min.y,sz=bb.max.z-bb.min.z;
        if(sx>60||sz>60||sy<0.18||bb.max.y<0.25)continue; // ground/ribbons
        arenaSolids.push({minX:bb.min.x,maxX:bb.max.x,minZ:bb.min.z,
          maxZ:bb.max.z,bottom:bb.min.y,top:bb.max.y,kind:'prop'});
      }
    }
    const solids=():SolidBox[]=>built.solids??arenaSolids;
    const terrainFn=built.terrain??(()=>0);
    const groundFn=(x:number,z:number,feetY:number)=>
      groundHeightAt(x,z,feetY,solids(),terrainFn);
    const losBlocked=(a:{x:number;y:number;z:number},
      b:{x:number;y:number;z:number})=>segmentBlocked(a,b,solids());
    const makeDummies=(spawns:DummySpawn[],o:DummiesOptions={})=>
      new Dummies(spawns,{...o,solids,ground:linear?groundFn:undefined,
        losBlocked});
    const camera=new THREE.PerspectiveCamera(78,innerWidth/innerHeight,0.05,420);
    scene.add(camera);
    const post=createPost(renderer,scene,camera);

    // --- menu preview: operator turntable + weapon-look preview ---
    const heroY=linear?terrainFn(4,47):world.id==='clock'?0.8:0;
    const hero=createOperatorPreview(op.id);
    hero.position.set(linear?4:11,heroY+1.2,linear?47:22);
    scene.add(hero);
    let equippedLookId=opts.weaponLookId??null;
    const weaponPreview=createWeaponPreview(
      equippedLookId??WEAPONS[0]!.id);
    weaponPreview.position.set(linear?6.1:13.1,heroY+2.9,linear?47:22);
    weaponPreview.visible=false;
    scene.add(weaponPreview);

    // 0.15 loadout: you spawn holding your PRIMARY. An equipped store
    // look skins its weapon when that weapon is in hand; it no longer
    // decides what you spawn with (that was the 9-gun carry).
    const loadout=normalizeLoadout(opts.loadout,opts.operatorId);
    // 0.16.2: player's signature carries their chosen upgrade mods;
    // every other weapon (incl. bots' signatures) stays stock.
    const effWeapons=WEAPONS.map(w=>w.id===loadout.primaryId
      ?applySignatureUpgrades(w,opts.signatureUpgrades??[]):w);
    const carried=loadoutIndices(loadout);
    const startWeaponIndex=carried[0];
    const weaponView=new WeaponView(startWeaponIndex,op.accent,
      equippedLookId??undefined);
    camera.add(weaponView.group);
    const viewFill=new THREE.PointLight('#c9a8ff',2.6,3.2,1.6);
    viewFill.position.set(0.25,0.3,0.15); camera.add(viewFill);
    // xFactor stock body: menu hero GLB swap + in-game third-person
    // avatar (visible during cinematics; FPS keeps the viewmodel).
    let cancelStockPreview=attachStockToPreview(hero);
    const playerAvatar=new PlayerAvatar(op.id);
    this.pullGoggles=(down:boolean)=>playerAvatar.pullGoggles(down);
    playerAvatar.group.visible=false;
    scene.add(playerAvatar.group);
    // Cinematic director: level-start orbit (campaign), Ch.4 castle
    // Queen/Alice dialogue, one landmark spot per chapter. Input +
    // sim lock while active; Enter/Space/tap/SKIP ends the shot.
    const cine=new CinematicDirector();
    let pendingLevelStart=isCampaign&&!!linear;
    let lastCineLine='';
    let cheshireSummonSeq=8; // after the 8 placed Cheshires (A/B split)

    // --- enemies: arena dummies (respawn) or campaign encounter waves ---
    let wave=1,waveRewarded=0;
    const arenaSpawns=()=>spawnPlanForChapter(
      world.id==='void'?2:world.id==='burrow'?3:4,wave)
      .slice(0,arenaWave(wave).totalEnemies)
      .map(sp=>({...sp,health:Math.round(sp.health*arenaWave(wave).healthMultiplier)}));
    let dummies=makeDummies(
      isCampaign?(linear||level?[]:spawnPlanForChapter(chapterId))
        :isPractice?arenaSpawns():[],
      {respawn:false,difficulty});
    scene.add(dummies.group);
    // BR: player-avatar bots fighting each other + player (offline).
    const contract=arenaContract(world.id);
    const br=isBr?new BrBots({difficulty,playerOperatorId:opts.operatorId,
      playerName:'xFactor',seed:Date.now()%100000,
      solids:built.solids??arenaSolids,
      waypoints:built.waypoints,volumes:built.volumes,
      zoneAnchor:contract?.zoneAnchor,terrain:built.terrain}):null;
    if(br)scene.add(br.group);
    let brKills=0,brPlacement:number|null=null,brFinished=false,
      brRewardFired=false,lastBrAttacker:string|undefined,
      brToast='',brToastSeq=0,zoneHurtMs=0;
    const killFeed:string[]=[];
    const enemyHitMeshes=()=>br?br.hitMeshes:dummies.hitMeshes;
    const enemyAlive=(h:THREE.Object3D)=>br?br.isAlive(h):dummies.isAlive(h);
    const enemyPositions=()=>br?br.positions():dummies.positions();
    const damageEnemy=(h:THREE.Object3D,amt:number,head:boolean)=>{
      if(op.id===ALICE_OPERATOR_ID)amt*=aliceDamageMul(aliceKit);
      if(br){const killed=br.damage(h,amt,head,WEAPONS[weaponIndex]?.id);
        if(killed)brKills++; return killed}
      return dummies.damage(h,amt,head)};
    // Zone ring visual (shrinking dream ring wall).
    const zoneRing=new THREE.Mesh(
      new THREE.CylinderGeometry(1,1,14,48,1,true),
      new THREE.MeshBasicMaterial({color:'#ff2d95',transparent:true,
        opacity:0.16,side:THREE.DoubleSide,depthWrite:false}));
    zoneRing.visible=!!br; zoneRing.position.y=7; scene.add(zoneRing);
    const match=createMatch(world.id);
    const player=match.players[0]!;
    if(linear){
      player.pos={...linear.start.spawn};
      player.pos.y=groundFn(player.pos.x,player.pos.z,player.pos.y+2);
      player.yaw=linear.start.yaw; player.pitch=0;
    }else if(isCampaign&&level){
      player.pos={...level.start.spawn};
      player.yaw=level.start.yaw; player.pitch=0;
    }else{ // south-corridor spawn: clean sightline to the landmark
      player.pos={x:0,y:0,z:34}; player.yaw=0; player.pitch=0;
    }
    // Screenshot/playtest deep link: ?shot=x,y,z,yaw,pitch places the
    // player camera for headless verification shots (monument audits).
    try{
      const shot=new URLSearchParams(location.search).get('shot');
      if(shot){
        const [sx,sy,sz,syaw,spitch]=shot.split(',').map(Number);
        if([sx,sy,sz].every(v=>Number.isFinite(v))){
          player.pos={x:sx!,y:sy!,z:sz!};
          player.yaw=Number.isFinite(syaw)?syaw!:0;
          player.pitch=Number.isFinite(spitch)?spitch!:0;
        }
      }
    }catch{/* non-browser test env */}
    input.attach(canvas);

    // --- campaign state ---
    const chapter=chapterDef;
    let objectiveIndex=0,resonantKills=0,campaignKills=0,objectiveHits=0;
    let shardsCollected=0,weavesBuilt=0,bossKills=0,abilityCooldownMs=0;
    let dilateMs=0,echoMs=0,confusionMs=0,bossNovaMs=6000,bossEnraged=false;
    let aliceKit=createAliceKit(); // Alice B legendary kit state (0.15.4)
    let bossPrevFrac=1,bossPhaseSeen=1;
    // Red Queen arena (Ch.4 only): hazards + Alice cage, built below
    // once spark/burst exist; declared here so emitHud can read it.
    let queenArena:QueenHazards|null=null;
    let queenBossState:BossHud['state']='active';
    let queenCageNotches=0;
    const spentObjectives=new Set<string>();
    const weaveMeshes:{mesh:THREE.Mesh;lifeMs:number;solid?:SolidBox}[]=[];
    const shardMeshes:THREE.Mesh[]=[];
    if(isCampaign&&chapterId===3){
      for(const sp of shardPositions()){
        const m=new THREE.Mesh(new THREE.OctahedronGeometry(0.55),
          new THREE.MeshBasicMaterial({color:'#22d3ee'}));
        m.position.set(sp.x,1.4,sp.z);scene.add(m);shardMeshes.push(m);
      }
    }
    const echoMesh=new THREE.Mesh(new THREE.CapsuleGeometry(0.46,1.15,4,10),
      new THREE.MeshBasicMaterial({color:'#14102a',transparent:true,opacity:0.62}));
    for(const sx of[-1,1]){ // cyan glowing eyes of the shadow self
      const eye=new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8),
        new THREE.MeshBasicMaterial({color:'#4fe3ff'}));
      eye.position.set(sx*0.16,0.62,0.42);echoMesh.add(eye);}
    echoMesh.visible=false;scene.add(echoMesh);
    let finished=false,finishFired=false;
    let checkpoint={...linear?.start.spawn??level?.start.spawn??{x:0,y:0,z:34}};
    let toast='',toastSeq=0;
    let commsOverride='';
    const director=linear?new LinearDirector(linear):null;
    let sectionSpawned=0;
    const commsFor=(i:number)=>{
      if(commsOverride)return commsOverride;
      const line=chapter.lines[Math.min(i,chapter.lines.length-1)]!;
      return`${line[0]}: “${line[1]}”`;
    };
    const spawnShards=(pickups:{x:number;z:number;y:number}[])=>{
      for(const m of shardMeshes){scene.remove(m);
        m.geometry.dispose();(m.material as THREE.Material).dispose()}
      shardMeshes.length=0;
      for(const sp of pickups){
        const m=new THREE.Mesh(new THREE.OctahedronGeometry(0.55),
          new THREE.MeshBasicMaterial({color:'#22d3ee'}));
        m.position.set(sp.x,sp.y+0.9,sp.z);
        m.userData.baseY=m.position.y;scene.add(m);shardMeshes.push(m);
      }
    };
    const applyDirector=(events:DirectorEvent[])=>{
      for(const ev of events){
        if(ev.type==='section-enter'){
          objectiveIndex=ev.sectionIndex; resonantKills=0; objectiveHits=0;
          shardsCollected=0; sectionSpawned=ev.placements.length;
          bossPrevFrac=1;bossPhaseSeen=1;bossEnraged=false;
          queenArena?.reset();queenBossState='active';queenCageNotches=0;
          spentObjectives.clear();
          scene.remove(dummies.group); dummies.dispose();
          dummies=makeDummies(placementsToSpawns(ev.placements),
            {respawn:false,difficulty});
          scene.add(dummies.group);
          checkpoint={...ev.checkpoint};
          built.setObjective(ev.sectionIndex);
          const sec=linear!.sections[ev.sectionIndex]!;
          spawnShards(sec.pickups??[]);
          if(ev.beats[0])commsOverride=
            `${ev.beats[0].speaker}: “${ev.beats[0].line}”`;
          toast=`CHECKPOINT — ${sec.title.toUpperCase()}`; toastSeq++;
          // Castle arrival: zoom + Queen/Alice dialogue placeholder,
          // then control returns (skippable, input locked meanwhile).
          if(chapterId===4&&sec.id==='red-queen-castle')
            cine.play(castleDialogueShot({
              player:{...player.pos},yaw:player.yaw,
              castle:{x:0,y:0,z:-40},
              cage:{x:QUEEN_CAGE_POS.x,y:0,z:QUEEN_CAGE_POS.z},
              reducedMotion:opts.reducedMotion}));
        }else if(ev.type==='monument-phase'){
          const spawns=placementsToSpawns(ev.placements);
          sectionSpawned+=spawns.length;
          dummies.addSpawns(spawns);
          checkpoint={...ev.checkpoint};
          objectiveHits=0;
          built.setMonumentPhase?.(ev.phaseIndex);
          toast=`🏛 ${ev.label.toUpperCase()}`;toastSeq++;
          audio.checkpoint();emitHud();
        }else if(ev.type==='triggered'||ev.type==='reinforcements'){
          const spawns=placementsToSpawns(ev.placements);
          sectionSpawned+=spawns.length;
          dummies.addSpawns(spawns);
          toast=ev.type==='triggered'?'⚠ AMBUSH!':'REINFORCEMENTS INBOUND';
          toastSeq++; audio.checkpoint();
        }else if(ev.type==='section-complete'){
          if(ev.beats[0])commsOverride=
            `${ev.beats[0].speaker}: “${ev.beats[0].line}”`;
          player.shield=100;
          player.health=Math.max(player.health,75);
          audio.checkpoint();
        }else if(ev.type==='level-complete'){
          finishChapter();
        }
      }
      if(events.length)emitHud();
    };
    const activateObjective=(i:number,announce=true)=>{
      if(!level)return;
      objectiveIndex=i; resonantKills=0;
      scene.remove(dummies.group); dummies.dispose();
      const obj=level.objectives[i];
      dummies=makeDummies(obj?obj.spawns:[],{respawn:false,difficulty});
      scene.add(dummies.group);
      built.setObjective(i);
      if(announce&&obj){
        toast=i===0?`CHECKPOINT — ${level.start.label}`
          :`CHECKPOINT — ${level.objectives[i-1]!.label} ✓`;
        toastSeq++;
      }
    };
    if(!director&&isCampaign)activateObjective(0,false);

    // --- shooting state ---
    const ammo=effWeapons.map(w=>w.mag);
    let weaponIndex=startWeaponIndex,fireCooldownMs=0,reloadMs=-1,prevFire=false;
    let lastButtons={fire:false,ads:false};
    // 0.11 weapons: live rockets, queued burst rounds, beam ramp, lunge cd
    const rockets:{mesh:THREE.Object3D;vel:THREE.Vector3;ageMs:number;
      travelled:number;resMul:number;weaponId:string}[]=[];
    let burstQueue:{atMs:number}[]=[];
    let beamOnTargetMs=0,lungeReadyMs=0;
    let lastHurtMs=-99999,deaths=0;
    const hud:HudState={health:100,shield:100,ammo:ammo[weaponIndex]!,
      mag:effWeapons[weaponIndex]!.mag,weaponName:effWeapons[weaponIndex]!.name,
      weaponIndex,reloading:false,kills:0,deaths:0,
      speed:0,sprinting:false,sliding:false,dashReady:true,beatPhase:0,
      onBeat:false,locked:false,needsClick:true,aimMode:input.aimState.mode,
      lockFailed:false,hitSeq:0,hitKill:false,
      hitResonance:false,hitHeadshot:false,hurtSeq:0,hurtAngle:0,
      campaign:null,wave:1,abilityReady:true,abilityName:ability.name,
      matter:100,goalLabel:'',envPrompt:'',envPromptId:'',
      envPromptKind:'',loadoutIndices:carried,
      inCover:false,inRiver:false,
      mp:null,br:null,boss:null,cinematic:null};
    const campaignHud=():CampaignHud|null=>{
      if(!isCampaign)return null;
      if(linear&&director){
        const sec=director.section;
        const wp=finished?linear.finish:(director.monumentPhase?.waypoint??sec.waypoint);
        const dx=wp.x-player.pos.x,dz=wp.z-player.pos.z;
        const phase=director.monumentPhase;
        return{chapter:chapter.id,title:linear.title,
          objectiveIndex:director.sectionIndex+1,
          objectiveTotal:director.sectionTotal,
          label:finished?`${linear.title.toUpperCase()} COMPLETE — POINT B`
            :phase?`${sec.monumentName??sec.title} — ${phase.label}`:sec.label,
          hint:phase?phase.hint:sec.hint,
          progress:finished?'✓ POINT B':director.progressLabel({
            alive:dummies.aliveCount,totalSpawned:sectionSpawned,
            resonantKills,shardsCollected,playerPos:player.pos,
            objectiveHits}),
          distM:Math.hypot(dx,dz),
          bearingRad:Math.atan2(-dx,-dz)-player.yaw,
          elapsedSec:director.elapsedSec,parSec:linear.parTimeSec,
          clock:formatClock(director.elapsedSec),
          comms:commsFor(objectiveIndex),toast,toastSeq,finished};
      }
      if(!level){
        const prog=chapterGoalProgress(chapterId,{resonantKills,
          shards:shardsCollected,surviveSec:match.timeMs/1000,
          weaves:weavesBuilt,bossKills,kills:campaignKills});
        const target=chapterId===3&&shardMeshes.find(m=>m.visible)
          ?shardMeshes.find(m=>m.visible)!.position:{x:0,z:0};
        const dx=target.x-player.pos.x,dz=target.z-player.pos.z;
        return{chapter:chapter.id,title:chapter.title,objectiveIndex:1,
          objectiveTotal:1,label:finished?`${chapter.title.toUpperCase()} COMPLETE`:chapter.goal.label,
          hint:chapter.lines[1]?.[1]??'',progress:prog.label,
          distM:Math.hypot(dx,dz),bearingRad:Math.atan2(-dx,-dz)-player.yaw,
          elapsedSec:match.timeMs/1000,parSec:chapter.parTimeSec,
          clock:formatClock(match.timeMs/1000),comms:commsFor(0),
          toast,toastSeq,finished};
      }
      const obj=level.objectives[Math.min(objectiveIndex,level.objectives.length-1)]!;
      const wp=finished?level.finish:obj.waypoint;
      const dx=wp.x-player.pos.x,dz=wp.z-player.pos.z;
      const dist=Math.hypot(dx,dz);
      const prog=objectiveProgress(obj,{alive:dummies.aliveCount,
        total:dummies.totalCount,resonantKills,distToWaypoint:dist});
      const elapsedSec=match.timeMs/1000;
      return{chapter:chapter.id,title:chapter.title,
        objectiveIndex:Math.min(objectiveIndex+1,level.objectives.length),
        objectiveTotal:level.objectives.length,
        label:finished?'GEARHEART RUN COMPLETE — POINT B':obj.label,
        hint:obj.hint,progress:finished?'✓ NORTH GATE':prog.label,
        distM:dist,bearingRad:Math.atan2(-dx,-dz)-player.yaw,
        elapsedSec,parSec:level.parTimeSec,clock:formatClock(elapsedSec),
        comms:commsFor(objectiveIndex),toast,toastSeq,finished};
    };
    const emitHud=()=>{hud.campaign=campaignHud();
      hud.cinematic=cine.active&&cine.current?{kind:cine.current.kind,
        title:cine.current.title,
        speaker:cine.line()?.speaker??'',line:cine.line()?.line??''}:null;
      hud.boss=queenArena?(()=>{ // Queen bar: live round pool from Dummies
        const st=dummies.states().find(x=>x.boss&&x.queenRound);
        if(!st||st.health<=0)return null;
        return{name:'THE RED QUEEN',round:st.queenRound!,roundsTotal:3,
          healthFrac:st.healthFrac,hearts:4-st.queenRound!,
          state:queenBossState,cageNotches:queenCageNotches};
      })():null;
      hud.br=br?{alive:br.match.aliveCount,total:br.match.totalCombatants,
        placement:brPlacement,killFeed:[...killFeed],
        zoneRadius:Math.round(br.match.zone.radius),
        zonePhase:br.match.zonePhase,zoneDps:br.lastPlayerZoneDps,
        finished:brFinished,
        winnerName:br.match.winnerId==='player'?'xFactor'
          :br.match.bots.find(b=>b.id===br.match.winnerId)?.name??null,
        toast:brToast,toastSeq:brToastSeq}:null;
      onHud({...hud})};

    if(director)applyDirector(director.start());
    // Live equip swaps (menu hover preview + equip, store, operators).
    this.previewOperator=(id:string)=>{
      cancelStockPreview();setOperatorSkin(hero,id);
      cancelStockPreview=attachStockToPreview(hero)};
    this.setOperator=(id:string)=>{
      op=operatorById(id);
      cancelStockPreview();setOperatorSkin(hero,id);
      cancelStockPreview=attachStockToPreview(hero);
      playerAvatar.setOperator(id);
      weaponView.setAccent(op.accent);
    };
    this.skipCinematic=()=>{if(cine.active){cine.skip();emitHud()}};
    const onCineKey=(e:KeyboardEvent)=>{
      if(!cine.active||this.mode!=='play')return;
      const t=e.target as HTMLElement|null;
      if(t&&(t.tagName==='INPUT'||t.tagName==='SELECT'||
        t.tagName==='TEXTAREA'||t.isContentEditable))return;
      if(e.code==='Enter'||e.code==='Space'||e.code==='KeyF'){
        e.preventDefault();this.skipCinematic();
      }
    };
    const onCinePointer=()=>{if(cine.active&&this.mode==='play')
      this.skipCinematic()};
    addEventListener('keydown',onCineKey);
    canvas.addEventListener('pointerdown',onCinePointer);
    this.previewWeaponLook=(lookId:string)=>{setWeaponPreview(weaponPreview,lookId)};
    this.setWeaponLook=(lookId:string|null)=>{
      equippedLookId=lookId;
      setWeaponPreview(weaponPreview,lookId??WEAPONS[weaponIndex]!.id);
      weaponView.setLook(lookId??undefined);
      const look=lookId?weaponLookById(lookId):undefined;
      // Look equip previews the mesh; it only changes the held weapon
      // if that weapon is actually carried in this loadout.
      if(look&&isInLoadout(loadout,weaponIndexById(look.weaponId)))
        weaponIndex=weaponIndexById(look.weaponId);
      player.weaponIndex=weaponIndex; reloadMs=-1;
      emitHud();
    };

    // tracer + impact pools
    interface Tracer{line:THREE.Line;mat:THREE.LineBasicMaterial;life:number}
    const tracers:Tracer[]=[];
    for(let i=0;i<42;i++){
      const geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
      const mat=new THREE.LineBasicMaterial({color:'#ffd7ee',transparent:true,opacity:0,
        blending:THREE.AdditiveBlending,depthWrite:false});
      const line=new THREE.Line(geo,mat); line.frustumCulled=false; line.visible=false;
      scene.add(line); tracers.push({line,mat,life:0});
    }
    let tracerIdx=0;
    const spawnTracer=(from:THREE.Vector3,to:THREE.Vector3,color:string)=>{
      const tr=tracers[tracerIdx++%tracers.length]!;
      const pos=tr.line.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0,from.x,from.y,from.z); pos.setXYZ(1,to.x,to.y,to.z);
      pos.needsUpdate=true;
      tr.mat.color.set(color); tr.mat.opacity=0.95; tr.life=85; tr.line.visible=true;
    };
    interface Spark{sprite:THREE.Sprite;mat:THREE.SpriteMaterial;life:number;
      vel:THREE.Vector3;maxLife:number}
    const sparks:Spark[]=[];
    for(let i=0;i<90;i++){
      const mat=new THREE.SpriteMaterial({color:'#ffb3d9',transparent:true,opacity:0,
        blending:THREE.AdditiveBlending,depthWrite:false});
      const sprite=new THREE.Sprite(mat); sprite.visible=false; scene.add(sprite);
      sparks.push({sprite,mat,life:0,vel:new THREE.Vector3(),maxLife:130});
    }
    let sparkIdx=0;
    const spawnSpark=(at:THREE.Vector3,color:string,scale=0.5)=>{
      const sp=sparks[sparkIdx++%sparks.length]!;
      sp.sprite.position.copy(at); sp.sprite.scale.setScalar(scale);
      sp.mat.color.set(color); sp.mat.opacity=0.95; sp.life=130;
      sp.maxLife=130; sp.vel.set(0,0,0); sp.sprite.visible=true;
    };
    /** B4 impact burst: gravity particles with velocity + fade. */
    const spawnBurst=(at:THREE.Vector3,color:string,count=10,speed=3.4)=>{
      for(let i=0;i<count;i++){
        const sp=sparks[sparkIdx++%sparks.length]!;
        sp.sprite.position.copy(at);
        sp.sprite.scale.setScalar(0.16+Math.random()*0.3);
        sp.mat.color.set(color); sp.mat.opacity=1;
        sp.life=sp.maxLife=380+Math.random()*420;
        sp.vel.set((Math.random()-0.5)*2*speed,Math.random()*speed*0.9,
          (Math.random()-0.5)*2*speed);
        sp.sprite.visible=true;
      }
    };
    // B3 muzzle flash: sprite + point light at the muzzle, 45ms life.
    const muzzleFlash=new THREE.Sprite(new THREE.SpriteMaterial({
      color:'#ffd7ee',transparent:true,opacity:0,
      blending:THREE.AdditiveBlending,depthWrite:false}));
    muzzleFlash.visible=false;scene.add(muzzleFlash);
    const muzzleLight=new THREE.PointLight('#ff9fd2',0,9,1.9);
    scene.add(muzzleLight);
    let muzzleMs=0;
    // Red Queen hazards + Alice cage (Ch.4 finale only). Damage uses
    // the same shield-first / hurt-arc / respawn pattern as return fire.
    if(isCampaign&&chapterId===4){
      queenArena=new QueenHazards({
        groundY:(x,z)=>groundFn(x,z,2.5),
        hurt:(dmg,from)=>{
          if(player.dead||finished)return;
          lastHurtMs=match.timeMs;
          const dealt=dmg*envDamageMul();
          const absorbed=Math.min(player.shield,dealt);
          player.shield-=absorbed;player.health-=dealt-absorbed;
          hud.hurtAngle=Math.atan2(from.x-player.pos.x,
            from.z-player.pos.z)-(player.yaw+Math.PI);
          hud.hurtSeq++;emitHud();
          if(player.health<=0)respawnPlayer();
        },
        spark:spawnSpark,burst:spawnBurst,
        blocked:(a,b)=>losBlocked(a,b),
        reducedFlash:opts.reducedFlash,
      });
      scene.add(queenArena.group);
      // Cage footprint is solid cover (bars block volleys via losBlocked
      // solids too); queen spawn at z=-70 stays clear of it.
      solids().push({minX:QUEEN_CAGE_POS.x-1.7,maxX:QUEEN_CAGE_POS.x+1.7,
        minZ:QUEEN_CAGE_POS.z-1.7,maxZ:QUEEN_CAGE_POS.z+1.5,
        bottom:0,top:7,kind:'prop'});
    }

    // --- private-room multiplayer: remote avatars + server sync ---
    interface RemoteAvatar{group:THREE.Group;bar:THREE.Mesh;
      barBg:THREE.Mesh;nameTag:THREE.Sprite;state:MpPlayerState;
      tx:number;ty:number;tz:number;tyaw:number;gait:number}
    const remotes=new Map<string,RemoteAvatar>();
    const mpFeed:string[]=[];
    let mpStateMs=0,mpWasAlive=true;
    const nameSprite=(name:string,bot:boolean)=>{
      const cv=document.createElement('canvas');cv.width=256;cv.height=56;
      const c=cv.getContext('2d')!;
      c.font='900 30px system-ui,sans-serif';c.textAlign='center';
      c.shadowColor='#000';c.shadowBlur=6;
      c.fillStyle=bot?'#cbb8ff':'#ffd7ee';
      c.fillText((bot?'🤖 ':'')+name,128,38);
      const tex=new THREE.CanvasTexture(cv);
      tex.colorSpace=THREE.SRGBColorSpace;
      const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,
        transparent:true,depthWrite:false}));
      sp.scale.set(2.2,0.48,1);sp.position.y=2.95;
      return sp;
    };
    const syncRemotes=(players:MpPlayerState[])=>{
      if(!mp?.session)return;
      const seen=new Set<string>();
      for(const st of players){
        if(st.id===mp.session.playerId){
          // own authoritative health/respawn from server
          player.health=st.health;player.shield=st.shield;
          if(st.alive&&!mpWasAlive){
            player.pos={x:st.x,y:st.y,z:st.z};player.vel={x:0,y:0,z:0};
            toast='↻ RESPAWNED';toastSeq++;
          }
          mpWasAlive=st.alive;
          continue;
        }
        seen.add(st.id);
        let av=remotes.get(st.id);
        if(!av){
          const group=operatorMesh(operatorById(st.operatorId));
          group.position.set(st.x,st.y,st.z);
          const barBg=new THREE.Mesh(new THREE.PlaneGeometry(0.95,0.11),
            new THREE.MeshBasicMaterial({color:'#0d0524',transparent:true,
              opacity:0.75,depthTest:false}));
          barBg.position.y=2.62;barBg.renderOrder=9;group.add(barBg);
          const bar=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.07),
            new THREE.MeshBasicMaterial({color:'#78ffaa',depthTest:false}));
          bar.position.set(0,2.62,0.01);bar.renderOrder=10;group.add(bar);
          const nameTag=nameSprite(st.name,st.bot);group.add(nameTag);
          scene.add(group);
          av={group,bar,barBg,nameTag,state:st,tx:st.x,ty:st.y,tz:st.z,
            tyaw:st.yaw,gait:0};
          remotes.set(st.id,av);
        }
        av.state=st;av.tx=st.x;av.ty=st.y;av.tz=st.z;av.tyaw=st.yaw;
        av.group.visible=st.alive;
        const frac=Math.max(0.001,(st.health+st.shield)/200);
        av.bar.scale.x=frac;av.bar.position.x=-(1-frac)*0.45;
        (av.bar.material as THREE.MeshBasicMaterial).color.set(
          st.shield>0?'#22d3ee':st.health>35?'#78ffaa':'#ff2d95');
      }
      for(const [id,av] of remotes){
        if(seen.has(id))continue;
        scene.remove(av.group);disposeObject(av.group);
        remotes.delete(id);
      }
    };
    if(mp){
      mp.onSnapshot=(players)=>syncRemotes(players);
      mp.onEvent=(ev)=>{
        if(ev.kind==='hit'&&ev.from&&ev.to
            &&ev.fromId!==mp.session?.playerId){
          spawnTracer(new THREE.Vector3(ev.from.x,ev.from.y,ev.from.z),
            new THREE.Vector3(ev.to.x,ev.to.y,ev.to.z),'#22d3ee');
          spawnSpark(new THREE.Vector3(ev.to.x,ev.to.y,ev.to.z),'#22d3ee',0.45);
        }
        if(ev.text){
          mpFeed.unshift(ev.text);
          if(mpFeed.length>5)mpFeed.pop();
          if(ev.kind==='kill'){
            toast=ev.text;toastSeq++;
            if(ev.fromId===mp.session?.playerId){audio.kill();hud.hitSeq++;
              hud.hitKill=true}
            if(ev.toId===mp.session?.playerId)audio.bossNova();
          }
          emitHud();
        }
      };
      syncRemotes(mp.players);
      // spawn at own server slot
      const me=mp.players.find(p=>p.id===mp.session?.playerId);
      if(me){player.pos={x:me.x,y:me.y,z:me.z};
        player.yaw=Math.atan2(-me.x,-me.z)}
    }
    const updateRemotes=(dt:number)=>{
      const k=1-Math.exp(-dt*11);
      for(const av of remotes.values()){
        av.group.position.x+=(av.tx-av.group.position.x)*k;
        av.group.position.y+=(av.ty-av.group.position.y)*k;
        av.group.position.z+=(av.tz-av.group.position.z)*k;
        let dy=av.tyaw-av.group.rotation.y;
        while(dy>Math.PI)dy-=Math.PI*2;
        while(dy<-Math.PI)dy+=Math.PI*2;
        av.group.rotation.y+=dy*k;
        const spd=dt>0?Math.hypot(av.tx-av.group.position.x,av.tz-av.group.position.z)/dt:0;
        av.gait+=Math.min(spd,9)*dt*1.9;
        animateOperator(av.group,{speed:Math.min(spd,9),phase:av.gait,t:performance.now()/1000,dt,aiming:true,dead:!av.state.alive});
        av.bar.lookAt(camera.position);av.barBg.lookAt(camera.position);
      }
    };
    const raycaster=new THREE.Raycaster();
    raycaster.far=160;
    // Environmental state (A4): cover / river covert / destructibles.
    let envInCover=false,envInRiver=false,envPrompt='';
    let envPromptId='',envPromptKind:''|'status'|'tutorial'='';
    // Once-ever context tutorials + live status prompts (prompts.ts).
    const promptGate=new PromptGate(opts.seenPrompts??[]);
    this.dismissPrompt=()=>{
      const id=promptGate.dismiss();
      if(id){opts.onPromptSeen?.(id);envPrompt='';envPromptId='';
        envPromptKind='';emitHud()}
    };
    let envCovert=false,envSubmerged=false,wasInWater=false;
    let lastKnownPos=new THREE.Vector3(0,1.6,34);
    const envDamageMul=()=>envSubmerged?0.15
      :envInCover&&envInRiver?0.2
      :envInCover?0.3:envCovert?0.4:envInRiver?0.55:1;
    const shoot=(burstRound=false)=>{
      if(mp&&!mpWasAlive)return; // dead: server respawn pending
      const w=effWeapons[weaponIndex]!;
      if(w.kind!=='melee'&&ammo[weaponIndex]!<=0){startReload();return}
      if(w.kind!=='melee')ammo[weaponIndex]!--;
      if(!burstRound)fireCooldownMs=w.kind==='melee'
        ?w.rateMs*meleeProfileForAvatar(opts.operatorId).rateMul:w.rateMs;
      if(w.burst&&!burstRound)for(let i=1;i<w.burst.count;i++)
        burstQueue.push({atMs:match.timeMs+i*w.burst.intervalMs});
      const resonance=resonanceAt(match.timeMs,ability.kind==='beat-blast');
      if(!burstRound)audio.fire({weapon:w.id});
      playerAvatar.fire();
      weaponView.kick(w.kick);
      recoilPitch+=0.0085*w.kick;
      const muzzleWorld=new THREE.Vector3();
      weaponView.muzzle.getWorldPosition(muzzleWorld);
      muzzleFlash.position.copy(muzzleWorld);
      muzzleFlash.scale.setScalar(w.id==='monolith-lance'?0.85:0.55);
      (muzzleFlash.material as THREE.SpriteMaterial).color.set(
        resonance.onBeat?'#ffc440':'#ffd7ee');
      (muzzleFlash.material as THREE.SpriteMaterial).opacity=0.95;
      muzzleFlash.visible=true;
      muzzleLight.position.copy(muzzleWorld);
      muzzleLight.intensity=opts.reducedFlash?4:14;
      muzzleMs=48;
      const speed=Math.hypot(player.vel.x,player.vel.z);
      const spread=w.spread*(lastButtons.ads?0.35:1)*(1+speed*0.05)
        *(player.grounded?1:1.7);
      let anyHit=false,anyKill=false,anyHead=false;
      if(w.kind==='melee'&&w.melee){
        const fwd=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
        if(match.timeMs>=lungeReadyMs){
          lungeReadyMs=match.timeMs+w.melee.lungeCooldownMs;
          player.vel.x+=fwd.x*w.melee.lungeM*2.6;
          player.vel.z+=fwd.z*w.melee.lungeM*2.6;
        }
        const cosArc=Math.cos(w.melee.arcDeg*Math.PI/360);
        for(const pos of enemyPositions()){
          const to=pos.clone().add(new THREE.Vector3(0,1.1,0))
            .sub(camera.position);const dist=to.length();
          if(dist>w.melee.rangeM+0.6||to.normalize().dot(fwd)<cosArc)continue;
          const mesh=enemyHitMeshes().find(m=>enemyAlive(m)&&
            m.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2.2);
          if(!mesh)continue;
          anyHit=true;
          const dealt=w.dmg*meleeProfileForAvatar(opts.operatorId).dmgMul*resonance.multiplier;
          if(damageEnemy(mesh,dealt,false)){anyKill=true;campaignKills++}
          player.health=Math.min(100,player.health+dealt*w.melee.lifestealMul);
          audio.meleeHit(pos);spawnBurst(pos.clone().add(new THREE.Vector3(0,1.2,0)),'#ff2d95',10,4);
        }
        if(anyHit){audio.hit();hud.hitSeq++;hud.hitKill=anyKill;
          hud.hitResonance=resonance.onBeat;hud.hitHeadshot=false;
          hud.kills=isCampaign?campaignKills:br?brKills:dummies.kills;emitHud()}
        return;
      }
      if(w.kind==='projectile'&&w.projectile){
        const dir=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
        // Signature projectiles read as themselves: xFactor throws a
        // spinning glowing pink X, Card Knight a crimson heart.
        let mesh:THREE.Object3D;
        if(w.id==='x-shuriken-launcher'){
          mesh=new THREE.Group();
          const xm=new THREE.MeshBasicMaterial({color:'#ff2d95'});
          for(const r of[Math.PI/4,-Math.PI/4]){
            const bar=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.52,0.05),xm);
            bar.rotation.z=r;mesh.add(bar);}
        }else if(w.id==='throwable-axes'){ // spinning thrown axe
          mesh=new THREE.Group();
          const handle=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.62,8),
            new THREE.MeshBasicMaterial({color:'#3a2a1a'}));
          mesh.add(handle);
          const blade=new THREE.Mesh(new THREE.ConeGeometry(0.2,0.38,4),
            new THREE.MeshBasicMaterial({color:'#f59e0b'}));
          blade.position.set(0.14,0.28,0);blade.rotation.z=-0.9;blade.scale.z=0.32;
          mesh.add(blade);
        }else if(w.id==='heart-lance'){
          mesh=new THREE.Mesh(new THREE.OctahedronGeometry(0.22),
            new THREE.MeshBasicMaterial({color:'#ff2d5e'}));
          mesh.scale.set(1,1.35,0.55);
        }else mesh=new THREE.Mesh(new THREE.SphereGeometry(0.16,12,10),
          new THREE.MeshBasicMaterial({color:w.design.glow}));
        mesh.position.copy(muzzleWorld);scene.add(mesh);
        rockets.push({mesh,vel:dir.multiplyScalar(w.projectile.speedMps),
          ageMs:0,travelled:0,resMul:resonance.multiplier,weaponId:w.id});
        return;
      }
      for(let pellet=0;pellet<w.pellets;pellet++){
        const dir=new THREE.Vector3(
          (Math.random()-0.5)*2*spread,(Math.random()-0.5)*2*spread,-1)
          .normalize().applyQuaternion(camera.quaternion);
        // C1 aim assist (pad/touch): snap toward nearest bot inside ~3.5deg.
        if(input.device!=='keyboard'&&pellet===0){
          const fwd=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
          let best:THREE.Vector3|null=null,bestDot=0.998;
          for(const pos of enemyPositions()){
            const to=pos.clone().add(new THREE.Vector3(0,1.2,0)).sub(camera.position);
            const d=to.clone().normalize().dot(fwd);
            if(d>bestDot){bestDot=d;best=to.normalize()}
          }
          if(best)dir.lerp(best,0.65).normalize();
        }
        if(mp&&pellet===0){
          // Server resolves the shot vs players+bots; local ray is visual.
          mp.sendShot({x:camera.position.x,y:camera.position.y,
            z:camera.position.z},{x:dir.x,y:dir.y,z:dir.z},
            weaponIndex,w.dmg*resonance.multiplier);
        }
        raycaster.far=w.maxRangeM;
        raycaster.set(camera.position,dir);
        const hits=raycaster.intersectObjects(
          [...(mp?[]:enemyHitMeshes()),...built.colliders],false);
        // Corpses don't eat shots: first living enemy or world hit wins.
        const hit=hits.find(h=>(!h.object.userData.dummy&&!h.object.userData.brId)
          ||enemyAlive(h.object));
        const end=hit?hit.point:camera.position.clone().add(dir.multiplyScalar(Math.min(120,w.maxRangeM)));
        spawnTracer(muzzleWorld,end,resonance.onBeat?'#ffc440':'#ff9fd2');
        if(hit){
          spawnSpark(hit.point,resonance.onBeat?'#ffc440':'#ff9fd2',
            w.id==='monolith-lance'?0.95:0.5);
          spawnBurst(hit.point,resonance.onBeat?'#ffc440':'#ff9fd2',
            enemyAlive(hit.object)?7:12);
          const monumentObj=hit.object.userData.monumentObjective as
            string|undefined;
          if(monumentObj==='bell'){
            const inChamber=player.pos.y>7;
            built.objectiveHit?.('bell',resonance.onBeat&&inChamber);
            if(!inChamber){
              toast='🔔 THE BELL ONLY WINDS FROM THE BELL CHAMBER';
            }else if(resonance.onBeat){
              objectiveHits++;
              toast=`🔔 BELL STRUCK ON THE BEAT — ${Math.min(objectiveHits,3)} / 3`;
              audio.checkpoint();
            }else{
              toast='🔔 CLANG — OFF BEAT. STRIKE WHEN THE RING TURNS GOLD';
            }
            toastSeq++;emitHud();
          }else if(monumentObj==='seal-crystal'
            ||monumentObj==='echo-statue'||monumentObj==='leaf-cover'){
            const key=(hit.object.userData.objectiveKey as string|undefined)
              ??monumentObj;
            if(!spentObjectives.has(key)){
              spentObjectives.add(key);
              built.objectiveHit?.(monumentObj,resonance.onBeat,key);
              if(monumentObj==='leaf-cover'){
                toast='🍃 LEAF COVER SHREDDED';audio.checkpoint();
              }else{
                objectiveHits++;
                const need=director?.monumentPhase?.need??3;
                toast=monumentObj==='seal-crystal'
                  ?`◆ SEAL CRYSTAL SHATTERED — ${Math.min(objectiveHits,need)} / ${need}`
                  :`◆ ECHO STATUE SILENCED — ${Math.min(objectiveHits,need)} / ${need}`;
                audio.checkpoint();
              }
              toastSeq++;emitHud();
            }
          }
          const destId=hit.object.userData.destructibleId as string|undefined;
          if(destId&&built.damageDestructible){
            const res=built.damageDestructible(destId,
              w.dmg*resonance.multiplier);
            if(res?.result==='fallen'){
              const state=built.destructibles?.find(d=>d.id===destId);
              let felled=0;
              const aoe=(x:number,z:number,r:number,fn:(d:number)=>number)=>{
                if(br){let n=0;for(const pos of enemyPositions()){
                  const dist=Math.hypot(pos.x-x,pos.z-z);
                  if(dist>r)continue;
                  const mesh=enemyHitMeshes().find(m=>enemyAlive(m)&&
                    m.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2.2);
                  if(mesh&&damageEnemy(mesh,fn(dist),false))n++}
                  return n}
                return dummies.damageAt(x,z,r,fn)};
              if(state)felled+=aoe(res.x,res.z,state.fallRadius,
                dist=>fallDamageAt(state,dist));
              for(const c of res.chained??[]){
                const cs=built.destructibles?.find(d=>d.id===c.id);
                felled+=aoe(c.x,c.z,c.fallRadius,
                  dist=>cs?fallDamageAt(cs,dist):0);
                spawnBurst(new THREE.Vector3(c.x,1.2,c.z),'#ffc440',14,5);
              }
              // player risk: explosives/falling caps hurt you too
              const hurt=(st:typeof state)=>{
                if(!st)return;
                const pd=playerDamageAt(st,Math.hypot(
                  player.pos.x-st.x,player.pos.z-st.z));
                if(pd>0){const ab=Math.min(player.shield,pd);
                  player.shield-=ab;player.health-=pd-ab;
                  hud.hurtSeq++;lastHurtMs=match.timeMs;
                  if(player.health<=0)respawnPlayer()}};
              hurt(state);
              for(const c of res.chained??[])
                hurt(built.destructibles?.find(d=>d.id===c.id));
              campaignKills+=felled;
              const kindLabel=res.kind==='barrel'?'BARREL DETONATED'
                :res.kind==='crystal'?'CRYSTAL DETONATED'
                :res.kind==='cover'?'COVER SHREDDED'
                :res.kind==='hanging'?'CRATE DROPPED'
                :res.kind==='switch'?'SWITCH TRIGGERED':'PILLAR DOWN';
              toast=felled>0?`💥 ${kindLabel} — ${felled} ELIMINATED`
                :`💥 ${kindLabel}`;
              toastSeq++;audio.bossNova();emitHud();
              for(let i=0;i<10;i++)spawnSpark(
                hit.point.clone().add(new THREE.Vector3(
                  (Math.random()-0.5)*3,Math.random()*2.5,(Math.random()-0.5)*3)),
                '#ffc440',0.9);
            }else if(res?.result==='hit'){
              toast=res.kind==='pillar'?'🎯 STEM CRACKING — KEEP SHOOTING IT':'🎯 CRACKING — KEEP SHOOTING IT';toastSeq++;emitHud();
            }
          }
          if(enemyAlive(hit.object)){
            const dummyY=(hit.object.parent?.position.y??0);
            const headshot=hit.point.y-dummyY>1.58;
            anyHit=true; anyHead||=headshot;
            const beamMul=w.beam?1+(w.beam.rampMaxMul-1)*
              Math.min(1,beamOnTargetMs/w.beam.rampMs):1;
            const dmgAmt=w.dmg*resonance.multiplier*beamMul*
              weaponDamageMulAtRange(w,hit.distance)*
              (headshot?w.headshotMul/2:1);
            const killed=damageEnemy(hit.object,dmgAmt,headshot);
            if(w.pierce)for(const h2 of hits){
              if(h2.object===hit.object||!enemyAlive(h2.object))continue;
              if(damageEnemy(h2.object,w.dmg*resonance.multiplier*
                weaponDamageMulAtRange(w,h2.distance),false)){
                anyKill=true;campaignKills++}
            }
            if(killed){
              anyKill=true; campaignKills++; audio.kill();
              if(chapterId===6&&isCampaign)bossKills++;
              player.matter=Math.min(MATTER_MAX,player.matter+18);
              if(resonance.onBeat)resonantKills++;
              spawnSpark(hit.point,'#ff2d95',opts.reducedFlash?0.7:1.5);
              spawnBurst(hit.point,'#ff2d95',opts.reducedFlash?6:18,4.6);
            }
          }
        }
      }
      if(anyHit){audio.hit();
        hud.hitSeq++; hud.hitKill=anyKill;
        hud.hitResonance=resonance.onBeat; hud.hitHeadshot=anyHead;
        hud.kills=isCampaign?campaignKills:br?brKills:dummies.kills; emitHud();
      }
      if(w.beam)beamOnTargetMs=anyHit?beamOnTargetMs+w.rateMs:0;
      if(w.kind!=='melee'&&ammo[weaponIndex]===0)startReload();
    };
    const startReload=()=>{
      const w=effWeapons[weaponIndex]!;
      if(w.kind==='melee')return;
      if(reloadMs>=0||ammo[weaponIndex]===w.mag)return;
      reloadMs=w.reloadMs;
    };
    const switchWeapon=(idx:number)=>{
      // Loadout constraint: uncarried guns cannot be equipped, period.
      if(idx===weaponIndex||!isInLoadout(loadout,idx))return;
      weaponIndex=idx; reloadMs=-1; burstQueue=[]; beamOnTargetMs=0;
      fireCooldownMs=Math.max(fireCooldownMs,220);
      weaponView.setWeapon(idx); player.weaponIndex=idx;
      emitHud();
    };

    const spawnWeave=(kindW:'wall'|'ramp')=>{
      if(player.matter<weaveCost(kindW))return;
      player.matter-=weaveCost(kindW); weavesBuilt++; audio.weave();
      const fwd=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
      const at=new THREE.Vector3(player.pos.x,player.pos.y,player.pos.z)
        .addScaledVector(fwd,3.2);
      const geo=kindW==='wall'?new THREE.BoxGeometry(4.4,2.6,0.35)
        :new THREE.BoxGeometry(3.4,0.3,5.2);
      const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
        color:kindW==='wall'?'#ff2d95':'#22d3ee',transparent:true,opacity:0.72,
        emissive:kindW==='wall'?'#ff2d95':'#22d3ee',emissiveIntensity:0.55}));
      mesh.position.set(at.x,player.pos.y+(kindW==='wall'?1.3:1.1),at.z);
      mesh.rotation.y=player.yaw;
      if(kindW==='ramp')mesh.rotation.x=-0.62;
      scene.add(mesh); built.colliders.push(mesh);
      const weaveSolid:SolidBox={minX:at.x-2.2,maxX:at.x+2.2,
        minZ:at.z-0.6,maxZ:at.z+0.6,bottom:player.pos.y,
        top:player.pos.y+(kindW==='wall'?2.6:1.4),kind:'cover'};
      solids().push(weaveSolid);
      weaveMeshes.push({mesh,lifeMs:12000,solid:weaveSolid});
      toast=kindW==='wall'?'DREAMWALL WOVEN':'DREAM RAMP WOVEN';toastSeq++;emitHud();
    };
    const useAbility=()=>{
      if(op.id===ALICE_OPERATOR_ID){ // legendary kit replaces [X] slot
        const cast=castAliceKit(aliceKit,match.timeMs);
        if(!cast)return;
        aliceKit=cast.state;abilityCooldownMs=cast.ability.cooldownMs;
        audio.ability();
        // Imported Alice clips per kit ability (0.15.6); fire() fallback.
        if(!playerAvatar.playClip({'mirror-step':'MirrorStep_Attack',
          'shard-fan':'ShardFan_Ranged','key-turn':'KeyTurn_Melee',
          'split-heart':'SplitHeart_Power','both-of-her':'Victory'}
          [cast.ability.id]??''))playerAvatar.fire();
        const eye=new THREE.Vector3(player.pos.x,player.pos.y+1.4,player.pos.z);
        const fwd=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
        switch(cast.ability.id){
          case 'mirror-step':{ // blink forward, shadow decoy left behind
            echoMesh.position.set(player.pos.x,player.pos.y+1.05,player.pos.z);
            echoMesh.scale.set(1,1,1);
            echoMesh.visible=true;echoMs=3000;
            dummies.setDecoy(echoMesh.position.clone());
            br?.setDecoy(echoMesh.position.clone());
            spawnSpark(eye,'#4fe3ff',2.6);
            let dist=cast.ability.amount;
            while(dist>1&&losBlocked(player.pos,
              {x:player.pos.x+fwd.x*dist,y:player.pos.y+1,
               z:player.pos.z+fwd.z*dist}))dist-=1;
            player.pos.x+=fwd.x*dist;player.pos.z+=fwd.z*dist;
            player.pos.y=groundFn(player.pos.x,player.pos.z,player.pos.y+2);
            spawnSpark(new THREE.Vector3(player.pos.x,player.pos.y+1.4,
              player.pos.z),'#ff2d95',2.6);break}
          case 'shard-fan':{ // mirror shards, cone damage
            for(const pos of enemyPositions()){
              const to=pos.clone().sub(eye);const d=to.length();
              if(d>(cast.ability.radius??13)||d<0.01)continue;
              if(to.normalize().dot(fwd)<0.5)continue;
              const hit=enemyHitMeshes().find(h=>enemyAlive(h)&&
                h.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2);
              if(hit&&damageEnemy(hit,cast.ability.amount,false)){
                campaignKills++;if(chapterId===6&&isCampaign)bossKills++;}
            }
            spawnSpark(eye.clone().addScaledVector(fwd,2),'#c8d2ff',3);break}
          case 'key-turn': // winds her own lock: heal/shield/matter
            player.health=Math.min(100,player.health+cast.ability.amount);
            player.shield=Math.min(100,player.shield+
              (cast.ability.shieldAmount??0));
            player.matter=Math.min(MATTER_MAX,player.matter+
              (cast.ability.matterAmount??0));
            spawnSpark(eye,'#ffc440',2.6);break;
          case 'split-heart':
            spawnSpark(eye,aliceKit.stance==='dark'?'#b3122e':'#7fa8c9',3);
            break;
          case 'both-of-her':{ // ult: shadow twin decoy + slow + pulse
            echoMesh.position.set(player.pos.x-fwd.z*3,player.pos.y+1.35,
              player.pos.z+fwd.x*3);
            echoMesh.scale.set(1.25,1.55,1.25); // tall smoky shadow self
            echoMesh.visible=true;echoMs=cast.ability.amount;
            dummies.setDecoy(echoMesh.position.clone());
            br?.setDecoy(echoMesh.position.clone());
            dilateMs=cast.ability.amount;
            dummies.setSlowFactor(cast.ability.radius??0.55);
            br?.setSlowFactor(cast.ability.radius??0.55);
            for(const pos of enemyPositions()){
              if(pos.distanceTo(eye)>=11)continue;
              const hit=enemyHitMeshes().find(h=>enemyAlive(h)&&
                h.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2);
              if(hit&&damageEnemy(hit,45,false)){
                campaignKills++;if(chapterId===6&&isCampaign)bossKills++;}
            }
            spawnSpark(eye,'#4fe3ff',4.2);break}
        }
        toast=cast.ability.id==='split-heart'
          ?`SPLIT HEART — ${aliceKit.stance.toUpperCase()}`
          :`${cast.ability.name.toUpperCase()}!`;
        toastSeq++;emitHud();return;
      }
      if(abilityCooldownMs>0)return;
      abilityCooldownMs=ability.cooldownMs; audio.ability();
      const eye=new THREE.Vector3(player.pos.x,player.pos.y+1.4,player.pos.z);
      switch(ability.kind){
        case 'nova': case 'beat-blast':{
          for(const pos of enemyPositions()){
            if(pos.distanceTo(eye)<9){
              const hit=enemyHitMeshes().find(h=>enemyAlive(h)&&
                h.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2);
              if(hit&&damageEnemy(hit,ability.amount,false)){
                campaignKills++;if(chapterId===6&&isCampaign)bossKills++;
              }
            }
          }
          spawnSpark(eye,'#ff2d95',3.2);break}
        case 'heal':
          player.health=Math.min(100,player.health+45);
          player.shield=Math.min(100,player.shield+30);
          spawnSpark(eye,'#78ffaa',2.4);break;
        case 'slow': dilateMs=ability.durationMs;dummies.setSlowFactor(ability.amount);br?.setSlowFactor(ability.amount);break;
        case 'decoy':
          echoMs=ability.durationMs;
          echoMesh.position.set(player.pos.x,player.pos.y+1.05,player.pos.z);
          echoMesh.visible=true;
          dummies.setDecoy(echoMesh.position.clone());br?.setDecoy(echoMesh.position.clone());break;
        case 'matter':
          player.matter=MATTER_MAX;spawnWeave('wall');
          player.matter=MATTER_MAX;break;
      }
      toast=`${ability.name.toUpperCase()}!`;toastSeq++;emitHud();
    };
    const offAim=input.onAimChange(a=>{
      hud.locked=a.locked;hud.aimMode=a.mode;hud.lockFailed=a.lockFailed;
      hud.needsClick=a.mode==='click'&&input.device==='keyboard'&&!this.overlay;
      emitHud();
    });
    const onResize=()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()};
    addEventListener('resize',onResize);

    // camera feel state
    let eyeHeight=MOVE.eyeStand,bobPhase=0,lastStepCycle=0,recoilPitch=0,fov=78;
    let elapsed=0,lookSmoothX=0,lookSmoothY=0,lastHurtSeqSeen=0;
    const menuCamPos=new THREE.Vector3(0,9.5,30);
    const menuLook=new THREE.Vector3(0,4.6,0);

    const respawnPlayer=()=>{
      if(mp){ // server respawns in 3s; snapshot teleports us back
        toast='☠ DOWN — respawning…';toastSeq++;emitHud();return;
      }
      deaths++; hud.deaths=deaths;
      if(br){ // BR: no respawn — placement locks, match ends for player.
        brPlacement=br.setPlayerDead(lastBrAttacker);
        brFinished=true; finished=true;
        brToast=`#${brPlacement} — ${br.match.aliveCount} STILL DREAMING`;
        brToastSeq++; audio.bossNova();
        if(!brRewardFired){brRewardFired=true;
          const coins=Math.max(50,(13-(brPlacement??12))*75)+brKills*40;
          opts.onBrComplete?.({placement:brPlacement??12,kills:brKills,coins});}
        emitHud(); return;
      }
      if(linear&&director){
        player.health=100;player.shield=100;player.vel={x:0,y:0,z:0};
        player.pos={...director.checkpoint};
        player.pos.y=groundFn(player.pos.x,player.pos.z,player.pos.y+2);
        player.pitch=0;
        const sec=director.section;
        player.yaw=yawToward(sec.waypoint.x-player.pos.x,
          sec.waypoint.z-player.pos.z);
        toast='DOWN — BACK TO CHECKPOINT';toastSeq++;
        applyDirector(director.resetSection());
        emitHud(); return;
      }
      player.health=100; player.shield=100; player.vel={x:0,y:0,z:0};
      if(isCampaign&&!level){
        player.pos={x:0,y:0,z:34};player.yaw=0;player.pitch=0;
        toast='DOWN — BACK TO SPAWN';toastSeq++;
      }else if(isCampaign&&level){
        // Death = back to last checkpoint, current encounter resets.
        player.pos={...checkpoint};
        const obj=level.objectives[objectiveIndex]!;
        player.yaw=yawToward(obj.waypoint.x-checkpoint.x,
          obj.waypoint.z-checkpoint.z);
        player.pitch=0;
        toast='DOWN — BACK TO CHECKPOINT'; toastSeq++;
        activateObjective(objectiveIndex,false);
      }else{
        player.pos={x:0,y:0,z:34}; player.yaw=0;
      }
      emitHud();
    };

    const finishChapter=()=>{
      if(finished)return; finished=true;
      toast=`${chapter.title.toUpperCase()} COMPLETE`;toastSeq++;
      audio.checkpoint();emitHud();
      if(!finishFired){finishFired=true;
        opts.onCampaignComplete?.({chapter:chapter.id,
          timeSec:match.timeMs/1000,kills:campaignKills,deaths});}
    };
    const checkCampaign=()=>{
      if(!isCampaign||finished||director)return;
      if(!level){
        // respawn trickle for resonant/survive/weave so goals can't soft-lock
        if(chapterId!==6&&dummies.aliveCount<3&&chapterId!==3){
          scene.remove(dummies.group);dummies.dispose();
          dummies=makeDummies(spawnPlanForChapter(chapterId),{respawn:false,difficulty});
          scene.add(dummies.group);
        }
        const prog=chapterGoalProgress(chapterId,{resonantKills,
          shards:shardsCollected,surviveSec:match.timeMs/1000,
          weaves:weavesBuilt,bossKills,kills:campaignKills});
        if(prog.done)finishChapter();
        return;
      }
      const obj=level.objectives[objectiveIndex]!;
      const dist=Math.hypot(obj.waypoint.x-player.pos.x,
        obj.waypoint.z-player.pos.z);
      const prog=objectiveProgress(obj,{alive:dummies.aliveCount,
        total:dummies.totalCount,resonantKills,distToWaypoint:dist});
      if(!prog.done)return;
      if(objectiveIndex>=level.objectives.length-1){
        finished=true;
        toast='POINT B — GEARHEART RUN COMPLETE'; toastSeq++; audio.checkpoint();
        built.setObjective(level.objectives.length);
        emitHud();
        if(!finishFired){
          finishFired=true;
          opts.onCampaignComplete?.({chapter:chapter.id,
            timeSec:match.timeMs/1000,kills:campaignKills,deaths});
        }
        return;
      }
      // Checkpoint = cleared objective waypoint; partial restore (Halo rule).
      checkpoint={x:obj.waypoint.x,y:obj.waypoint.y,z:obj.waypoint.z};
      player.shield=100;
      player.health=Math.max(player.health,75);
      audio.checkpoint(); activateObjective(objectiveIndex+1);
      emitHud();
    };

    let frameAvg=16,qualityTier=initialQualityTier(typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches,navigator.hardwareConcurrency||8,(navigator as {deviceMemory?:number}).deviceMemory||8),qualityMs=0;post.setTier(qualityTier);
    const loop=(now:number)=>{
      this.raf=requestAnimationFrame(loop);
      const frameMs=Math.min(100,now-this.last); this.last=now;
      frameAvg=frameAvg*0.95+frameMs*0.05; qualityMs+=frameMs;
      if(qualityMs>750&&this.mode==='play'){
        qualityMs=0;
        const q=qualityScaler(frameAvg,qualityTier);
        if(q.tier!==qualityTier){qualityTier=q.tier;
          renderer.setPixelRatio(Math.min(devicePixelRatio,q.pixelRatio));
          renderer.shadowMap.enabled=q.shadows;
          post.setTier(q.tier);}
      }
      const dt=frameMs/1000;
      if(this.mode==='play'&&this.overlay&&this.kind==='campaign'){
        this.acc=0; // no banked sim time: resume never fast-forwards
        input.poll(match.tick); // still read gamepad Start so it can unpause
        post.render(scene,camera); // frozen frame; clock does not advance
        return;
      }
      const prevElapsed=elapsed;
      elapsed+=dt;
      renderer.info.reset();
      built.update(dt,elapsed);
      // 0.9 moving-platform carry: a standing rider inherits the
      // platform's motion (gear lifts, pendulum bridge, shuttle).
      if(this.mode==='play'&&built.movingPlatforms?.length){
        for(const def of built.movingPlatforms){
          const pose=platformPoseAt(def,prevElapsed);
          if(standingOnPlatform(def,pose,player.pos.x,player.pos.z,
              player.pos.y)){
            const d=platformCarryDelta(def,prevElapsed,elapsed);
            player.pos.x+=d.x;player.pos.y+=d.y;player.pos.z+=d.z;
            if(d.y!==0&&player.vel.y<0)player.vel.y=0;
            player.grounded=true;
          }
        }
      }

      if(this.mode==='menu'){
        hero.visible=true; weaponView.group.visible=false;
        dummies.group.visible=false; if(br)br.group.visible=false;
        if(queenArena)queenArena.group.visible=false;
        zoneRing.visible=false;
        updateOperatorPreview(hero,dt,elapsed);
        const focus=this.previewFocus!=='orbit';
        weaponPreview.visible=focus;
        if(focus)updateWeaponPreview(weaponPreview,dt,elapsed);
        const targetPos=focus
          ?new THREE.Vector3(hero.position.x-5,heroY+3.8,hero.position.z+9)
          :new THREE.Vector3(Math.sin(elapsed*0.07)*30,
              9.5+Math.sin(elapsed*0.21)*2.2,Math.cos(elapsed*0.07)*30);
        const targetLook=focus
          ?new THREE.Vector3(hero.position.x-1.1,heroY+2.4,hero.position.z)
          :new THREE.Vector3(0,4.6,0);
        const k=1-Math.exp(-dt*3.2);
        menuCamPos.lerp(targetPos,k); menuLook.lerp(targetLook,k);
        camera.position.copy(menuCamPos);
        camera.lookAt(menuLook);
        const targetFov=focus?50:62;
        if(Math.abs(camera.fov-targetFov)>0.05){
          camera.fov+=(targetFov-camera.fov)*k;camera.updateProjectionMatrix();
        }
        post.render(scene,camera);
        return;
      }
      hero.visible=false; weaponPreview.visible=false;
      weaponView.group.visible=true; dummies.group.visible=true;
      if(queenArena)queenArena.group.visible=true;
      if(br)br.group.visible=true; zoneRing.visible=!!br;
      // --- cinematic director: input + sim locked, avatar visible ---
      if(pendingLevelStart&&!this.overlay&&!finished){
        pendingLevelStart=false;
        cine.play(levelStartShot({chapter:chapterId,
          title:linear?.title??chapter.title,
          spawn:{...player.pos},yaw:player.yaw,
          reducedMotion:opts.reducedMotion}));
        emitHud();
      }
      if(!cine.active&&isCampaign&&linear&&!finished&&!this.overlay){
        const spot=landmarkForChapter(chapterId);
        if(spot&&!cine.hasPlayed(spot.id)
            &&inLandmarkTrigger(spot,player.pos)){
          cine.play(landmarkShot(spot,{player:{...player.pos},
            yaw:player.yaw,reducedMotion:opts.reducedMotion}));
          emitHud();
        }
      }
      if(cine.active){
        input.poll(match.tick); // drain look/buttons: no jump on return
        weaponView.group.visible=false;
        playerAvatar.group.visible=true;
        playerAvatar.group.position.set(
          player.pos.x,player.pos.y,player.pos.z);
        playerAvatar.group.rotation.y=player.yaw+Math.PI;
        playerAvatar.update(dt,elapsed,{speed:0,grounded:true,
          aiming:cine.current?.kind==='castle-dialogue'});
        const pose=cine.update(dt);
        if(pose){
          camera.position.set(pose.pos.x,pose.pos.y,pose.pos.z);
          camera.lookAt(pose.look.x,pose.look.y,pose.look.z);
          if(Math.abs(camera.fov-pose.fov)>0.01){
            camera.fov=pose.fov;camera.updateProjectionMatrix();
          }
          fov=pose.fov;
        }
        const lineKey=cine.line()
          ?`${cine.line()!.speaker}:${cine.line()!.line}`:'';
        if(lineKey!==lastCineLine||!cine.active){
          lastCineLine=lineKey;emitHud();
        }
        post.render(scene,camera);
        return;
      }
      playerAvatar.group.visible=false;
      if(finished){ // completion overlay up: world renders, sim halted
        queenArena?.update(frameMs,{playerPos:new THREE.Vector3(
          player.pos.x,player.pos.y,player.pos.z),
          queenPos:dummies.bossPosition()}); // cage-open beat still plays
        post.render(scene,camera);
        return;
      }

      // Fixed-step sim (60 Hz client), input polled per step. Arena overlay:
      // poll() returns a neutral frame, so the world/enemies/beat keep
      // living while the menu is up. Campaign overlay returned above.
      // Click-to-play gate (keyboard, not yet locked/drag): world renders
      // and animates, but sim/timer/enemies wait for the first click — you
      // can never be shot before you've started. Arena live-menu is the
      // overlay branch, unaffected.
      const awaitingClick=!this.overlay&&input.device==='keyboard'
        &&hud.aimMode==='click';
      if(awaitingClick)input.poll(match.tick); // device detect (pad/touch)
      this.acc+=awaitingClick?0:frameMs;
      let lookX=0,lookY=0;
      while(this.acc>=STEP_MS){
        this.acc-=STEP_MS;
        const {frame,pressed,weapon}=input.poll(match.tick);
        match.tick++; match.timeMs+=STEP_MS;
        const prevPos={...player.pos};
        // Linear maps: sim movement only; terrain/solids resolved here so
        // arena platform collision can never leak into campaign maps.
        const moveMul=(effWeapons[weaponIndex]?.moveMul??0.9)/0.9;
        frame.moveX*=moveMul;frame.moveY*=moveMul;
        if(confusionMs>0){confusionMs-=STEP_MS;
          frame.moveX*=-1;frame.moveY*=-1} // Hatter riddle confusion
        stepPlayer(player,frame,STEP_MS,world.id,
          linear?{collision:'none'}:{});
        if(linear&&built.bounds){
          player.pos.x=Math.max(-built.bounds.x,
            Math.min(built.bounds.x,player.pos.x));
          player.pos.z=Math.max(built.bounds.zMin,
            Math.min(built.bounds.zMax,player.pos.z));
        }
        // A4/B5: resolve against walls/props/cover (slide preserved),
        // kill the velocity component that ran into the wall.
        const preResolve={x:player.pos.x,z:player.pos.z};
        if(resolveCircle(player.pos,0.42,player.pos.y,solids())){
          if(Math.abs(player.pos.x-preResolve.x)>
             Math.abs(player.pos.z-preResolve.z))player.vel.x=0;
          else player.vel.z=0;
        }
        if(linear||built.solids){
          const g=groundFn(player.pos.x,player.pos.z,
            Math.max(prevPos.y,player.pos.y));
          if(player.pos.y<=g+0.03&&player.vel.y<=0.5){
            if(!player.grounded&&player.vel.y<-4)player.landedMs=220;
            player.pos.y=g;player.vel.y=0;player.grounded=true;
            player.coyoteMs=110;
          }else if(player.grounded&&g<player.pos.y-0.4){
            player.grounded=false; // walked off a deck/stair edge
          }
          // slope feel: uphill bleeds speed, downhill feeds it
          if(player.grounded&&linear){
            const slope=g-terrainFn(prevPos.x,prevPos.z);
            if(slope>0.02){player.vel.x*=0.985;player.vel.z*=0.985}
          }
          if(envInRiver){player.vel.x*=0.985;player.vel.z*=0.985}
        }
        lastButtons={fire:frame.buttons.fire,ads:frame.buttons.ads};
        lookX+=frame.lookX; lookY+=frame.lookY;
        if(weapon>=0){
          const target=resolveWeaponRequest(loadout,weaponIndex,weapon,
            WEAPON_NEXT,WEAPON_PREV);
          if(target!==null)switchWeapon(target);
        }
        if(pressed.has('melee'))switchWeapon(carried[2]);
        if(pressed.has('reload'))startReload();
        if(pressed.has('ability')&&!this.overlay)useAbility();
        if(pressed.has('dreamweaveWall')&&!this.overlay)spawnWeave('wall');
        if(pressed.has('dreamweaveRamp')&&!this.overlay)spawnWeave('ramp');
      }
      lookSmoothX+=(lookX-lookSmoothX)*0.55;
      lookSmoothY+=(lookY-lookSmoothY)*0.55;

      const w=effWeapons[weaponIndex]!;
      fireCooldownMs-=frameMs;
      if(reloadMs>=0){
        reloadMs-=frameMs;
        if(reloadMs<0)ammo[weaponIndex]=w.mag;
      }
      const wantFire=lastButtons.fire&&(w.auto||!prevFire);
      if(wantFire&&fireCooldownMs<=0&&reloadMs<0&&!this.overlay)shoot();
      while(burstQueue.length&&burstQueue[0]!.atMs<=match.timeMs){
        burstQueue.shift();
        if(effWeapons[weaponIndex]?.burst&&ammo[weaponIndex]!>0)shoot(true);
      }
      // rockets (bazooka): integrate, segment-hit, splash
      for(let ri=rockets.length-1;ri>=0;ri--){
        const r=rockets[ri]!;const wp=effWeapons.find(x=>x.id===r.weaponId)??effWeapons.find(x=>x.projectile)!;
        r.ageMs+=frameMs;
        r.vel.y-=wp.projectile!.gravityMps2*dt;
        const from=r.mesh.position.clone();
        const step=r.vel.clone().multiplyScalar(dt);
        r.travelled+=step.length();
        raycaster.far=step.length()+0.2;
        raycaster.set(from,step.clone().normalize());
        const hits=raycaster.intersectObjects(
          [...enemyHitMeshes(),...built.colliders],false);
        const hit=hits.find(h=>(!h.object.userData.dummy&&
          !h.object.userData.brId)||enemyAlive(h.object));
        const armed=r.ageMs>=wp.projectile!.armMs;
        if((hit&&armed)||r.travelled>=wp.maxRangeM||from.y<0){
          const at=hit?hit.point:from.clone().add(step);
          audio.explosion(at);
          spawnBurst(at,wp.design.glow,26,7);spawnSpark(at,wp.design.glow,1.6);
          const pr=wp.projectile!;
          for(const pos of enemyPositions()){
            const dist=pos.clone().add(new THREE.Vector3(0,1,0)).distanceTo(at);
            if(dist>pr.splashRadiusM)continue;
            const mesh=enemyHitMeshes().find(m=>enemyAlive(m)&&
              m.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2.2);
            if(!mesh)continue;
            const direct=hit&&mesh===hit.object;
            const amt=(direct?wp.dmg:pr.splashDmg*(1-dist/pr.splashRadiusM))
              *r.resMul;
            if(damageEnemy(mesh,amt,false)){campaignKills++;audio.kill()}
          }
          const pd=Math.hypot(player.pos.x-at.x,player.pos.y+1-at.y,
            player.pos.z-at.z);
          if(pd<pr.splashRadiusM){
            const dmg=pr.splashDmg*(1-pd/pr.splashRadiusM)*pr.selfDmgMul;
            const ab=Math.min(player.shield,dmg);
            player.shield-=ab;player.health-=dmg-ab;
            hud.hurtSeq++;lastHurtMs=match.timeMs;
            if(player.health<=0)respawnPlayer();
          }
          const destId=hit?.object.userData.destructibleId as string|undefined;
          if(destId)built.damageDestructible?.(destId,wp.dmg);
          scene.remove(r.mesh);
          r.mesh.traverse(o=>{if(o instanceof THREE.Mesh){
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();}});
          rockets.splice(ri,1);
        }else{r.mesh.position.add(step);
          if(r.weaponId==='x-shuriken-launcher'||r.weaponId==='throwable-axes')r.mesh.rotation.z+=dt*22;}
      }
      // pickups (Pass 5)
      if(built.collectPickups&&!player.dead&&!awaitingClick){
        for(const pk of built.collectPickups(player.pos,elapsed)){
          if(pk.kind==='health')player.health=Math.min(100,player.health+40);
          else if(pk.kind==='ammo')ammo[weaponIndex]=w.mag;
          else if(pk.kind==='matter')player.matter=Math.min(MATTER_MAX,player.matter+50);
          else if(pk.kind==='coin'){/* coins banked via HUD toast */}
          toast=`✦ ${pk.kind.toUpperCase()} PICKUP`;toastSeq++;
          audio.checkpoint();emitHud();
        }
      }
      prevFire=lastButtons.fire;

      if(mp){
        updateRemotes(dt);
        audio.setListener(player.pos.x,player.pos.y+1.6,player.pos.z,player.yaw);
        mpStateMs-=frameMs;
        if(mpStateMs<=0&&mp.connected){
          mpStateMs=66;
          mp.sendState({type:'state',x:player.pos.x,y:player.pos.y,
            z:player.pos.z,yaw:player.yaw,pitch:player.pitch,
            weaponIndex,firing:lastButtons.fire});
        }
      }
      // enemies + return fire
      const playerEye=new THREE.Vector3(player.pos.x,
        player.pos.y+eyeHeight-0.15,player.pos.z);
      // Environmental actions state (cover hide / river covert / stems)
      {
        const spd=Math.hypot(player.vel.x,player.vel.z);
        const cover=coverNear(player.pos,player.pos.y,solids());
        envInCover=!!cover&&spd<1.7&&player.grounded;
        envInRiver=!!linear&&inRiver(linear.theme,player.pos.x,
          player.pos.z,player.pos.y);
        // 0.9 volumes: hazard lanes, code-lake covert/drain, lift pads
        const volFx=built.volumes?.length
          ?volumeEffects(built.volumes,player.pos,
            player.pos.y+(player.sliding?0.92:1.62),elapsed)
          :null;
        envCovert=!!volFx?.covert;
        envSubmerged=!!volFx?.submerged;
        if(volFx?.inWater){
          envInRiver=true;
          if(!wasInWater)built.waterRipple?.(player.pos.x,player.pos.z,
            elapsed);
          player.vel.x*=0.985;player.vel.z*=0.985;
        }else if(wasInWater){
          // surfacing splashes glyphs that ping your position
          built.waterRipple?.(player.pos.x,player.pos.z,elapsed);
          lastKnownPos.copy(playerEye);
        }
        wasInWater=!!volFx?.inWater;
        if(volFx&&!awaitingClick&&!player.dead){
          const volDps=volFx.dps+volFx.drainDps;
          if(volDps>0){
            const dmg=volDps*dt;
            const absorbed=Math.min(player.shield,dmg);
            player.shield-=absorbed;player.health-=dmg-absorbed;
            lastHurtMs=match.timeMs;
            if(player.health<=0)respawnPlayer();
          }
          if(volFx.knockback.x||volFx.knockback.z){
            player.vel.x+=volFx.knockback.x*dt*3.2;
            player.vel.z+=volFx.knockback.z*dt*3.2;
          }
          if(volFx.liftVel>0&&player.grounded){
            player.vel.y=volFx.liftVel;player.grounded=false;
          }
          if(volFx.gravityAccel>0){
            // Gravity pulse: sim gravity is 23, column accel 36, so net
            // upward ~+13/s^2 while the pulse is active. Steer to land.
            player.vel.y+=(volFx.gravityAccel-23)*dt;
            if(player.vel.y>7)player.vel.y=7;
            player.grounded=false;
          }
        }
        if(!envCovert)lastKnownPos.copy(playerEye);
        // fall-through safety: never soft-lock below the world
        if(player.pos.y<-8){
          player.pos={...checkpoint};
          player.pos.y=groundFn(player.pos.x,player.pos.z,
            player.pos.y+3);
          player.vel={x:0,y:0,z:0};
        }
        const nearStem=built.destructibles?.some(d=>!d.fallen
          &&Math.hypot(d.x-player.pos.x,d.z-player.pos.z)<17);
        const activeIds=volFx?.activeIds??[];
        // Tutorial relevance needs a live enemy close enough for the
        // advice to matter — a mushroom stem with nobody under it, or
        // cover with nobody shooting, teaches nothing (0.14 complaint:
        // prompts scrolling at irrelevant times). Status prompts are
        // live state and show while true. Gate: tutorials once ever.
        const enemyNear=enemyPositions().some(pos=>
          Math.hypot(pos.x-player.pos.x,pos.z-player.pos.z)<30);
        const candidates:PromptCandidate[]=[
          {id:'gravity-pulse',kind:'status',
            text:'🌀 GRAVITY PULSE — ride it up, steer to the shard',
            relevant:!!volFx&&volFx.gravityAccel>0},
          {id:'gravity-idle',kind:'status',
            text:'🌀 GRAVITY COLUMN IDLE — wait for the pulse',
            relevant:!!volFx?.gravityIdle},
          {id:'seam-beam',kind:'status',
            text:'◆ SEAM BEAM — leave the centre lane',
            relevant:activeIds.some(id=>id.includes('seam'))},
          {id:'thread-saw',kind:'status',
            text:'◆ THREAD-SAW CURTAIN — use the centre gap',
            relevant:activeIds.some(id=>id.includes('thread-saw'))},
          {id:'spore-geyser',kind:'status',
            text:'🍄 SPORE GEYSER — ride the lift',
            relevant:activeIds.some(id=>id.includes('geyser'))},
          {id:'tea-moat',kind:'status',
            text:'☕ TEA MOAT — covert, slower wading',
            relevant:activeIds.some(id=>id.includes('tea'))},
          {id:'submerged',kind:'status',
            text:'🌊 SUBMERGED — covert, integrity draining · surface to breathe',
            relevant:envSubmerged},
          {id:'code-lake',kind:'status',
            text:'🌊 IN THE CODE LAKE — covert · slide/Ctrl to submerge fully',
            relevant:envCovert},
          {id:'in-cover',kind:'status',
            text:'🛡 IN COVER — enemy fire −70% · peek to shoot',
            relevant:envInCover},
          {id:'in-river',kind:'status',
            text:'🌊 IN THE RIVER — covert, enemy fire −45% · slower wading',
            relevant:envInRiver},
          {id:'tut-cover',kind:'tutorial',
            text:'🛡 HIDE — tuck behind cover and stay low',
            relevant:!!cover&&!envInCover&&enemyNear},
          {id:'tut-stem',kind:'tutorial',
            text:'🎯 SHOOT THE GLOWING STEM — drop the pillar on them',
            relevant:!!nearStem&&enemyNear},
        ];
        const active=promptGate.update(candidates,match.timeMs,
          id=>opts.onPromptSeen?.(id));
        envPrompt=active?.text??'';
        envPromptId=active?.id??'';
        envPromptKind=active?.kind??'';
      }
      if(br&&!awaitingClick){
        const shots=br.update(dt,elapsed,playerEye,camera,player.pos.y);
        zoneRing.position.x=br.match.zone.center.x;
        zoneRing.position.z=br.match.zone.center.z;
        zoneRing.scale.set(br.match.zone.radius,1,br.match.zone.radius);
        for(const ev of br.lastEvents){
          if(ev.type==='kill'){
            killFeed.unshift(`${ev.killerName} ✕ ${ev.victimName} · #${ev.placement}`);
            if(killFeed.length>5)killFeed.pop();
            if(ev.killerId==='player'){brToast=`ELIMINATED ${ev.victimName} — #${ev.placement}`;brToastSeq++}
          }else if(ev.type==='zone-phase'){
            brToast=`DREAM RING SHRINKING — ${ev.radius}m`;brToastSeq++;
            audio.checkpoint();
          }else if(ev.type==='win'&&ev.winnerId==='player'&&!brFinished){
            brPlacement=1;brFinished=true;finished=true;
            brToast='🏆 LAST DREAMER STANDING';brToastSeq++;audio.checkpoint();
            if(!brRewardFired){brRewardFired=true;
              opts.onBrComplete?.({placement:1,kills:brKills,
                coins:900+brKills*40});}
          }
        }
        if(br.lastPlayerZoneDps>0&&!player.dead){
          const dmg=br.lastPlayerZoneDps*dt;
          const absorbed=Math.min(player.shield,dmg);
          player.shield-=absorbed;player.health-=dmg-absorbed;
          lastHurtMs=match.timeMs;zoneHurtMs+=frameMs;
          if(zoneHurtMs>900){zoneHurtMs=0;hud.hurtSeq++;
            toast='⚠ OUTSIDE THE DREAM RING';toastSeq++}
          if(player.health<=0){lastBrAttacker=undefined;respawnPlayer()}
        }
        for(const shot of shots){
          const from=new THREE.Vector3(shot.from.x,shot.from.y,shot.from.z);
          const to=new THREE.Vector3(shot.to.x,shot.to.y,shot.to.z);
          spawnTracer(from,to,shot.targetId==='player'?'#22d3ee':'#a855f7');
          if(shot.targetId!=='player'||shot.damage<=0)continue;
          let blocked=false;
          const dir=playerEye.clone().sub(from);const dist=dir.length();
          raycaster.set(from,dir.normalize());
          blocked=raycaster.intersectObjects(built.colliders,false)
            .some(h=>h.distance<dist-0.6);
          if(!blocked&&!player.dead){
            lastHurtMs=match.timeMs;lastBrAttacker=shot.fromId;
            const dmg=shot.damage*envDamageMul();
            const absorbed=Math.min(player.shield,dmg);
            player.shield-=absorbed;player.health-=dmg-absorbed;
            hud.hurtAngle=Math.atan2(from.x-player.pos.x,from.z-player.pos.z)
              -(player.yaw+Math.PI);
            hud.hurtSeq++;emitHud();
            if(player.health<=0)respawnPlayer();
          }
        }
        if(br.lastEvents.length)emitHud();
      }
      for(const shot of awaitingClick||br?[]:dummies.update(dt,elapsed,
          envCovert?lastKnownPos:playerEye,camera)){
        spawnTracer(shot.from,shot.to,'#22d3ee');
        // Cover matters: world geometry blocks return fire (no wall-hacks).
        let blocked=false;
        if(shot.damage>0){
          const dir=playerEye.clone().sub(shot.from);
          const dist=dir.length();
          raycaster.set(shot.from,dir.normalize());
          blocked=raycaster.intersectObjects(built.colliders,false)
            .some(h=>h.distance<dist-0.6);
        }
        if(shot.damage>0&&!blocked&&!player.dead){
          lastHurtMs=match.timeMs;
          const dmg=shot.damage*envDamageMul();
          const absorbed=Math.min(player.shield,dmg);
          player.shield-=absorbed;
          player.health-=dmg-absorbed;
          const bearing=Math.atan2(shot.from.x-player.pos.x,shot.from.z-player.pos.z);
          hud.hurtAngle=bearing-(player.yaw+Math.PI);
          hud.hurtSeq++; emitHud();
          if(player.health<=0)respawnPlayer();
        }
      }
      for(const ev of dummies.hatterEvents.splice(0)){
        if(ev.type==='riddle-start'){
          toast='🎩 "WHY IS A RAVEN LIKE A WRITING-DESK?" — SHOOT HIM TO ANSWER';
          toastSeq++;emitHud();
        }else if(ev.type==='riddle-confusion'){
          confusionMs=ev.amount??2000;
          toast='🎩 NO ANSWER! CONTROLS INVERTED';toastSeq++;emitHud();
        }else if(ev.type==='watch-shot'){
          toast='⌚ WATCH SHOT — TIME STUTTERS, RIDDLE BROKEN';
          toastSeq++;emitHud();
        }else if(ev.type==='summon-hare'){
          toast='🐇 THE MARCH HARE JOINS THE TEA PARTY';toastSeq++;emitHud();
        }
      }
      if(match.timeMs-lastHurtMs>4000&&player.shield<100)
        player.shield=Math.min(100,player.shield+26*dt);

      abilityCooldownMs=Math.max(0,abilityCooldownMs-frameMs);
      if(op.id===ALICE_OPERATOR_ID&&player.health>0)
        player.health=Math.min(100,player.health+
          aliceRegenPerSec(aliceKit)*dt);
      player.matter=Math.min(MATTER_MAX,player.matter+dt*12);
      if(dilateMs>0){dilateMs-=frameMs;if(dilateMs<=0){dummies.setSlowFactor(1);br?.setSlowFactor(1)}}
      if(echoMs>0){echoMs-=frameMs;echoMesh.rotation.y+=dt*2;
        if(echoMs<=0){echoMesh.visible=false;dummies.setDecoy(null);br?.setDecoy(null)}}
      for(let i=weaveMeshes.length-1;i>=0;i--){
        const wv=weaveMeshes[i]!;wv.lifeMs-=frameMs;
        (wv.mesh.material as THREE.MeshStandardMaterial).opacity=
          Math.min(0.72,wv.lifeMs/3000*0.72);
        if(wv.lifeMs<=0){scene.remove(wv.mesh);
          const ci=built.colliders.indexOf(wv.mesh);
          if(ci>=0)built.colliders.splice(ci,1);
          if(wv.solid){const si=solids().indexOf(wv.solid);
            if(si>=0)solids().splice(si,1)}
          wv.mesh.geometry.dispose();
          (wv.mesh.material as THREE.Material).dispose();
          weaveMeshes.splice(i,1);}
      }
      for(const m of shardMeshes){
        if(!m.visible)continue;
        m.rotation.y+=dt*2.4;
        m.position.y=(m.userData.baseY??1.4)+Math.sin(elapsed*2.6+m.position.x)*0.25;
        if(Math.hypot(m.position.x-player.pos.x,m.position.z-player.pos.z)<2.1
          &&Math.abs(player.pos.y-m.position.y)<2.6){
          m.visible=false;shardsCollected++;audio.checkpoint();
          toast=`DREAM SHARD ${shardsCollected} / ${director?.monumentPhase?.need??director?.section.need??8}`;toastSeq++;emitHud();
        }
      }
      // Red Queen 3-round boss (Dec 16): bar empties -> refill +
      // stronger attacks; brain owns rounds/summons, Game spawns/toasts.
      for(const ev of dummies.queenEvents.splice(0)){
        const queenCtx={playerPos:new THREE.Vector3(
            player.pos.x,player.pos.y,player.pos.z),
          queenPos:dummies.bossPosition()};
        if(ev.type==='attack'&&ev.attack){
          queenArena?.attack(ev.attack,ev.round,queenCtx);
          if(ev.attack.id==='shuffle_teleport')
            dummies.teleportBoss(new THREE.Vector3(player.pos.x,player.pos.y,player.pos.z));
        }else if(ev.type==='cage-notch'){
          queenCageNotches=Math.min(3,queenCageNotches+1);
          queenArena?.cageNotch(queenCageNotches);
          emitHud(); // round-transition/death toast follows same drain
        }else if(ev.type==='round-transition'){
          queenBossState='transition';
          built.setBossPhase?.(ev.round);
          toast=`♥ ROUND ${ev.round-1} DOWN — CAGE DROPS A NOTCH. SHE LAUGHS. ROUND ${ev.round}`;
          toastSeq++;audio.bossStinger(ev.round);emitHud();
        }else if(ev.type==='round-start'){
          queenBossState='active';
          toast=`♥ ROUND ${ev.round} — NEW ATTACKS INCOMING`;
          toastSeq++;audio.bossStinger(ev.round);emitHud();
        }else if(ev.type==='stagger'){
          queenBossState='staggered';
          queenArena?.staggerFx(queenCtx.queenPos);
          toast='♥ HEART EXPOSED — HIT HER NOW!';
          toastSeq++;audio.bossNova();emitHud();
          // brain returns to active after staggerMs; bar label follows
          setTimeout(()=>{if(queenBossState==='staggered'&&!this.overlay){
            queenBossState='active';emitHud()}},2600);
        }else if(ev.type==='heal-channel'){
          dummies.healBoss(ev.amount??90);
          if(queenCtx.queenPos)
            queenArena?.paintChannel(queenCtx.queenPos,4200);
          toast='♥ PAINTING THE ROSES — INTERRUPT HER!';
          toastSeq++;audio.bossNova();emitHud();
        }else if(ev.type==='death'){
          queenArena?.clearHazards();
          toast='♥ THE RED QUEEN FALLS';
          toastSeq++;audio.bossStinger(3);emitHud();
        }else if(ev.type==='summon'&&ev.adds){
          const adds=placementsToSpawns([
            ...Array.from({length:ev.adds.cardKnights},(_,i)=>(
              {typeId:'card-knight',x:i%2?8:-8,z:-60,y:0,wave:2})),
            ...Array.from({length:ev.adds.cheshire},()=>(
              {typeId:'cheshire-drone',x:0,z:-58,y:0,wave:2,
                ...cheshireVariant(cheshireSummonSeq++)})),
          ]);
          if(adds.length){sectionSpawned+=adds.length;
            dummies.addSpawns(adds)}
          toast='♥ "OFF WITH THEIR HEADS!" — HER RANKS ANSWER';
          toastSeq++;audio.bossNova();emitHud();
        }else if(ev.type==='cage-open'){
          queenArena?.cageOpen();
          toast='♥ THE CAGE OPENS — ALICE IS FREE';
          toastSeq++;audio.bossStinger(3);emitHud();
        }
      }
      // Queen hazards tick with gameplay (never pre-click / in menu).
      if(queenArena&&!awaitingClick)queenArena.update(frameMs,{
        playerPos:new THREE.Vector3(player.pos.x,player.pos.y,player.pos.z),
        queenPos:dummies.bossPosition()});
      // Boss phases (0.9): Warden summon ranks at 66%/33% (Queen uses
      // the 3-round brain above); nova/enrage for non-Queen bosses.
      if(isCampaign&&chapterId!==4&&dummies.bossAlive()){
        const bossState=dummies.states().find(x=>x.boss);
        if(bossState){
          const crossed=bossPhasesCrossed(bossPrevFrac,bossState.healthFrac);
          bossPrevFrac=bossState.healthFrac;
          for(const phase of crossed){
            if(phase<=bossPhaseSeen)continue;
            bossPhaseSeen=phase;
            built.setBossPhase?.(phase);
            const adds=chapterId===4
              ?placementsToSpawns([
                {typeId:'card-knight',x:-8,z:-60,y:0,wave:2},
                {typeId:'card-knight',x:8,z:-60,y:0,wave:2},
                ...(phase===3?[{typeId:'cheshire-drone',x:0,z:-58,y:0,wave:2,
                  ...cheshireVariant(cheshireSummonSeq++)}]:[]),
              ])
              :chapterId===6
              ?placementsToSpawns([
                {typeId:'monolith-acolyte',x:-10,z:-60,y:0,wave:0},
                {typeId:'monolith-acolyte',x:10,z:-60,y:0,wave:0},
                ...(phase===3?[{typeId:'shard-bat',x:0,z:-62,y:2,wave:0}]:[]),
              ])
              :[];
            if(adds.length){
              sectionSpawned+=adds.length;
              dummies.addSpawns(adds);
            }
            toast=chapterId===4
              ?`♥ THE RED QUEEN SUMMONS HER RANKS — PHASE ${phase}`
              :`◆ THE MONOLITH WARDEN CRACKS — PHASE ${phase}`;
            toastSeq++;audio.bossNova();emitHud();
          }
          if(!bossEnraged&&bossState.healthFrac<=0.35){
            bossEnraged=true;
            toast=chapterId===4?'♥ THE RED QUEEN ENRAGED':'◆ MONOLITH ENRAGED';
            toastSeq++;audio.bossNova();emitHud();
          }
        }
        if(dummies.novaReady()&&dummies.consumeNova()){
          const bossPos=dummies.bossPosition()!;
          audio.bossNova();
          spawnSpark(bossPos.clone().add(new THREE.Vector3(0,1.6,0)),'#ff2d95',
            opts.reducedFlash?1.6:5);
          const dist=bossPos.distanceTo(new THREE.Vector3(player.pos.x,player.pos.y,player.pos.z));
          const novaName=chapterId===4?'QUEEN NOVA':'MONOLITH NOVA';
          toast=dist<11?`${novaName} — HIT!`:`${novaName} — DODGED`;toastSeq++;
          if(dist<11&&!player.dead){
            const dmg=bossEnraged?26:18;lastHurtMs=match.timeMs;
            const absorbed=Math.min(player.shield,dmg);
            player.shield-=absorbed;player.health-=dmg-absorbed;
            hud.hurtSeq++;if(player.health<=0)respawnPlayer();
          }
          emitHud();
        }
      }
      // Arena Slayer waves (C3)
      if(isPractice&&!awaitingClick&&dummies.aliveCount===0){
        const reward=arenaWave(wave).rewardCoins;
        if(waveRewarded<wave){waveRewarded=wave;opts.onWaveClear?.(wave,reward)}
        wave++;audio.checkpoint();
        toast=`WAVE ${wave} — +● ${reward}`;toastSeq++;
        scene.remove(dummies.group);dummies.dispose();
        dummies=makeDummies(arenaSpawns(),{respawn:false,difficulty});
        scene.add(dummies.group);emitHud();
      }
      if(!awaitingClick){
        if(director&&!finished)applyDirector(director.update({
          dtSec:dt,playerPos:player.pos,alive:dummies.aliveCount,
          totalSpawned:sectionSpawned,resonantKills,shardsCollected,
          objectiveHits,bossAlive:dummies.bossAlive()}));
        else checkCampaign();
      }

      for(const tr of tracers)if(tr.life>0){
        tr.life-=frameMs; tr.mat.opacity=Math.max(0,tr.life/85)*0.95;
        if(tr.life<=0)tr.line.visible=false;
      }
      for(const sp of sparks)if(sp.life>0){
        sp.life-=frameMs;
        if(sp.vel.lengthSq()>0){
          sp.vel.y-=7.5*dt;
          sp.sprite.position.addScaledVector(sp.vel,dt);
        }else sp.sprite.scale.multiplyScalar(1+dt*3.2);
        sp.mat.opacity=Math.max(0,sp.life/sp.maxLife)*0.95;
        if(sp.life<=0)sp.sprite.visible=false;
      }
      if(muzzleMs>0){muzzleMs-=frameMs;
        const k=Math.max(0,muzzleMs/48);
        (muzzleFlash.material as THREE.SpriteMaterial).opacity=k*0.95;
        muzzleLight.intensity=k*(opts.reducedFlash?4:14);
        if(muzzleMs<=0){muzzleFlash.visible=false;muzzleLight.intensity=0}}

      // --- camera feel: eye height, bob, landing dip, roll, FOV ---
      const speed=Math.hypot(player.vel.x,player.vel.z);
      const targetEye=player.sliding?MOVE.eyeSlide:MOVE.eyeStand;
      eyeHeight+=(targetEye-eyeHeight)*Math.min(1,dt*13);
      if(player.grounded&&speed>0.7){bobPhase+=dt*(5+speed*0.95);
        const cyc=Math.floor(bobPhase/Math.PI);
        if(cyc!==lastStepCycle){lastStepCycle=cyc;
          audio.footstep(chapterId===3?'moss':chapterId===2?'code':'stone');}}
      const bobAmp=opts.reducedMotion?0:player.grounded?Math.min(1,speed/8)*(lastButtons.ads?0.25:1):0;
      const bobY=Math.abs(Math.cos(bobPhase))*0.045*bobAmp;
      const bobX=Math.sin(bobPhase)*0.03*bobAmp;
      const landDip=player.landedMs>0?Math.sin(player.landedMs/220*Math.PI)*0.14:0;
      recoilPitch*=Math.max(0,1-dt*7.5);
      const strafeRoll=THREE.MathUtils.clamp(
        -(player.vel.x*Math.cos(player.yaw)-player.vel.z*Math.sin(player.yaw))*0.006,
        -0.035,0.035);
      const sin=Math.sin(player.yaw),cos=Math.cos(player.yaw);
      camera.position.set(
        player.pos.x+cos*bobX,
        player.pos.y+eyeHeight+bobY-landDip,
        player.pos.z-sin*bobX);
      camera.rotation.set(player.pitch+recoilPitch,player.yaw,
        strafeRoll+(player.sliding?0.05:0),'YXZ');
      const targetFov=lastButtons.ads?(w.adsFov??64)
        :78+(player.sprinting?6:0)+(player.dashMs>0?9:0)+(player.sliding?4:0);
      fov+=(targetFov-fov)*Math.min(1,dt*9);
      if(Math.abs(camera.fov-fov)>0.01){camera.fov=fov;camera.updateProjectionMatrix()}

      // Avatar clips track live state (run/jump/gun/hit/death) even
      // while FPS-hidden, so a cinematic never pops a stale pose.
      playerAvatar.group.position.set(
        player.pos.x,player.pos.y,player.pos.z);
      playerAvatar.group.rotation.y=player.yaw+Math.PI;
      playerAvatar.update(dt,elapsed,{speed,grounded:player.grounded,
        vy:player.vel.y,aiming:lastButtons.ads,dead:player.dead,
        crouch:player.sliding?1:0});
      weaponView.update(dt,{
        speed,grounded:player.grounded,ads:lastButtons.ads,
        sprinting:player.sprinting,sliding:player.sliding,
        reloading:reloadMs>=0?1-reloadMs/w.reloadMs:-1,
        lookX:-lookSmoothX,lookY:lookSmoothY,
      });

      if(hud.hurtSeq!==lastHurtSeqSeen){
        lastHurtSeqSeen=hud.hurtSeq;playerAvatar.hit();
      }
      this.hudTimer-=frameMs;
      if(this.hudTimer<=0){
        this.hudTimer=66;
        const res=resonanceAt(match.timeMs);
        Object.assign(hud,{
          health:Math.max(0,Math.round(player.health)),
          shield:Math.round(player.shield),
          ammo:ammo[weaponIndex]!,mag:w.mag,weaponName:w.name,weaponIndex,
          reloading:reloadMs>=0,
          kills:isCampaign?campaignKills:br?brKills:dummies.kills,speed,
          sprinting:player.sprinting,sliding:player.sliding,
          dashReady:player.dashCooldownMs<=0,
          beatPhase:(match.timeMs%500)/500,onBeat:res.onBeat,
          wave,abilityReady:abilityCooldownMs<=0,
          abilityName:op.id===ALICE_OPERATOR_ID
            ?`${aliceNextAbility(aliceKit).name} · ${aliceKit.stance}`
            :ability.name,
          matter:Math.round(player.matter),
          goalLabel:mp?`🌐 ROOM ${mp.session?.code??''} · ${mp.players.filter(p=>p.alive).length} ALIVE · ${mp.players.filter(p=>!p.bot).length} HUMANS + BOTS`
            :isCampaign?(linear?linear.sub:chapter.goal.label)
            :br?`BR · ${br.match.aliveCount} ALIVE · RING ${Math.round(br.match.zone.radius)}m`
            :`PRACTICE WAVE ${wave} · ${dummies.aliveCount} LEFT`,
          needsClick:hud.aimMode==='click'&&input.device==='keyboard'&&!this.overlay&&!cine.active,
          envPrompt,envPromptId,envPromptKind,loadoutIndices:carried,
          inCover:envInCover,inRiver:envInRiver,
          mp:mp?{code:mp.session?.code??'',players:mp.players,
            feed:[...mpFeed],pingMs:mp.pingMs,status:mp.status}:null,
        });
        emitHud();
      }
      post.render(scene,camera);
      // Draw-call audit hook (headless screenshot verification).
      try{
        const w=window as unknown as Record<string,unknown>;
        if(location.search.includes('shot=')&&elapsed>0.25
            &&!w.__shotDataUrl)
          w.__shotDataUrl=renderer.domElement.toDataURL('image/png');
        w.__dreamfallStats={
          calls:renderer.info.render.calls,
          triangles:renderer.info.render.triangles,
          geometries:renderer.info.memory.geometries,
          textures:renderer.info.memory.textures,
        };
      }catch{/* ignore */}
    };
    this.raf=requestAnimationFrame(loop);
    this.dispose=()=>{
      cancelAnimationFrame(this.raf);
      offAim();
      removeEventListener('keydown',onCineKey);
      canvas.removeEventListener('pointerdown',onCinePointer);
      cancelStockPreview();
      playerAvatar.dispose();
      removeEventListener('resize',onResize);
      input.setOverlayOpen(false);input.setGameplayActive(false);
      dummies.dispose(); br?.dispose(); queenArena?.dispose();
      if(mp){mp.onSnapshot=null;mp.onEvent=null}
      for(const av of remotes.values())disposeObject(av.group);
      remotes.clear();
      for(const wv of weaveMeshes){wv.mesh.geometry.dispose();
        (wv.mesh.material as THREE.Material).dispose()}
      post.dispose();
      renderer.dispose();
    };
  }
  private hudTimer=0;
}
