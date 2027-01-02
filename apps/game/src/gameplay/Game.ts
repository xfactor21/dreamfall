import * as THREE from 'three';
import {WEAPONS,BETA_LEVEL_1,CAMPAIGN,operatorById,weaponLookById,
  weaponIndexById,worldById,weaponDamageMulAtRange,meleeProfileForAvatar,
  applySignatureUpgrades,applySkinAttackModifier} from '@dreamfall/content';
import {MOVE,createMatch,resonanceAt,stepPlayer} from '@dreamfall/sim';
import {createRenderer} from '../engine/renderer';
import {createPost} from '../engine/post';
import {buildWorld} from '../worlds/buildWorld';
import {createOperatorPreview,setOperatorSkin,updateOperatorPreview,
  operatorMesh,animateOperator,disposeObject} from '../characters/operatorMesh';
import type {MpClient} from '../net/mp';
import type {CoopPayload} from '@dreamfall/protocol';
import type {MpPlayerState} from '@dreamfall/protocol';
import {WeaponView,createWeaponPreview,setWeaponPreview,updateWeaponPreview}
  from '../weapons/viewmodel';
import {normalizeLoadout,loadoutIndices,isInLoadout,resolveWeaponRequest,
  type Loadout} from '../weapons/loadout';
import {PromptGate,type PromptCandidate} from './prompts';
import {Dummies,type DummySpawn,type DummiesOptions} from '../bots/dummies';
import {BrBots} from '../bots/br';
import {linearLevelByChapter} from '../worlds/linear/levels';
import {applyWorldXRuntime} from '../worlds/linear/worldxRuntime';
import {LinearDirector,type DirectorEvent} from '../worlds/linear/director';
import {placementsToSpawns} from '../worlds/linear/enemies';
import {buildLinearMap} from '../worlds/linear/map';
import {applyRelicMovement,relicAnchorsForChapter,relicForChapter,
  secForDirector} from '../worlds/linear/schematic';
import {resolveCircle,groundHeightAt,segmentBlocked,coverNear,inRiver,
  fallDamageAt,playerDamageAt,circleBlocked,type SolidBox}
  from '../worlds/physics';
import {grenadeById,GRENADE_CARRY_MAX,freshCarry,tryThrow,
  tryGrenadePickup,cacheCarry,throwVelocity,makeGrenadeBody,
  stepGrenade,clusterBombletDef,bombletVelocities,grenadeDamageAt,
  hasUnlimitedAmmo,startReserveFor,applyAmmoPickup,reloadTransfer,
  GRENADES,type GrenadeDef,type GrenadeBody,type GrenadeCarry}
  from '../weapons/grenades';
import {platformPoseAt,platformCarryDelta,standingOnPlatform,
  volumeEffects,arenaContract,bossPhasesCrossed} from '../worlds/monument';
import {input,WEAPON_NEXT,WEAPON_PREV,type AimMode} from '../input/InputManager';
import {objectiveProgress,yawToward,formatClock} from './campaign';
import {simplifyTask,buildRadar,createArrowState,stepArrowPhysics,
  arrowTargetYaw,type RadarHud,type ArrowState} from './hudNav';
import {MissionTracker,missionFor,secretByPickupId} from './missions';
import {chapterGoalProgress,spawnPlanForChapter,shardPositions,abilityEffect,
  arenaWave,qualityScaler,initialQualityTier,MATTER_MAX} from './beta2';
import {audio,adaptiveMusicState} from '../audio/engine';
import {QueenHazards,QUEEN_CAGE_POS} from './queenHazards';
import {QUEEN_ATTACKS} from '../bots/redQueen';
import {PlayerAvatar,attachStockToPreview} from '../characters/playerAvatar';
import {CinematicDirector,levelStartShot,castleDialogueShot,teaPartyArrivalShot,teaPartyMadShot,
  landmarkForChapter,landmarkShot,inLandmarkTrigger}
  from './cinematics';
import {cheshireVariant} from '../worlds/linear/enemies';
import {ALICE_OPERATOR_ID,createAliceKit,castAliceKit,aliceNextAbility,
  aliceDamageMul,aliceRegenPerSec} from './aliceKit';
import {DemoPilot,type DemoObjectiveKind} from './demoPilot';
import {isMila,MilaHitReactions,milaVoiceLine,tossPlush,stepPlush,
  plushBonkAmount,PLUSH_MODEL_IDS,type PlushState} from './milaKit';
import {assets} from '../assets/loader';

/** Campaign HUD snapshot (Ch.1 Gearheart Run linear A→B). */
export interface CampaignHud{
  chapter:number; title:string;
  objectiveIndex:number; objectiveTotal:number;
  label:string; hint:string; progress:string;
  /** Short plain wording of label for the big tracker/popup text
   *  (hudNav.simplifyTask); label/hint stay intact for other uses. */
  simpleLabel:string;
  distM:number; bearingRad:number; // waypoint marker (relative to yaw)
  elapsedSec:number; parSec:number; clock:string;
  comms:string; toast:string; toastSeq:number;
  finished:boolean;
  /** 0.24.15 schematic HUD: SEC badge + relic chip state. */
  secLabel:string; relicName:string; relicOwned:boolean;
  relicTeach:string;
}
/** HUD snapshot pushed to the React shell (throttled; events bump seq ids). */
export interface HudState{
  health:number; shield:number; ammo:number; mag:number; weaponName:string;
  /** 0.17 ammo economy: reserve rounds for the held weapon, or null =
   *  UNLIMITED (signature [1] + melee). Secondary [2] is finite. */
  reserveAmmo:number|null;
  /** 0.17 grenades: carried count (max 2), equipped type id + name. */
  grenades:number; grenadeMax:number; grenadeId:string;
  grenadeName:string;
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
  /** Corner radar (hudNav): facing-up, player-centred, normalized
   *  -1..1. Null during cinematics / after finish; play only. */
  radar:RadarHud|null;
  /** DEMO MODE (0.24.22): autonomous pilot state for HUD badge. */
  demo:DemoHud|null;
}
export interface DemoHud{
  enabled:boolean;
  active:boolean; /** pilot driving right now */
  takeover:boolean; /** human grabbed control; resume available */
  speed:1|2|4; camera:'follow'|'cinematic';
  action:string; objective:string;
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
export interface CampaignResult{chapter:number;timeSec:number;kills:number;deaths:number;
  /** Demo-mode run: App must NOT pay coins/stars/unlocks for it. */
  demo?:boolean}
export interface GameOptions{
  worldId:string; operatorId:string; weaponLookId?:string|null;
  /** Equipped avatar skin id (0.18): model + attack variant. */
  skinId?:string;
  /** 0.15 loadout: 1 primary + 1 secondary (+ melee always). */
  loadout?:Loadout;
  /** 0.16.2 chosen signature mods [tier1,tier2,tier3] for this avatar. */
  signatureUpgrades?:readonly (string|null)[];
  /** 0.17 equipped grenade type id (canonical or menu alias, e.g.
   *  save.grenadeMod). Defaults to loadout.grenadeId. */
  grenadeId?:string;
  /** Fired when a world cache is collected: persist the unlock
   *  (weapons/grenades findGrenade) + equipped type in the save. */
  onGrenadeFound?:(grenadeId:string)=>void;
  /** Tutorial prompt ids already seen (persisted in save) + callback
   *  fired once when a new one finishes/dismisses, to persist it. */
  seenPrompts?:readonly string[];
  /** 0.24.14 schematic relic ids owned (movement modifiers, local
   *  player only — never applied in MP authority). */
  relics?:readonly string[];
  /** SEC-2 shrine grant: persist immediately (mid-chapter death
   *  keeps the relic). Party-wide in co-op. */
  onRelicGranted?:(relicId:string)=>void;
  onPromptSeen?:(id:string)=>void;
  /** Optional validated WORLD.X-authored campaign level + geometry export. */
  worldxRuntime?:unknown;
  kind:SessionKind; chapterId?:number; abilityId?:string;
  difficulty?:'rookie'|'standard'|'nightmare';
  reducedFlash?:boolean; reducedMotion?:boolean;
  onHud:(h:HudState)=>void;
  onCampaignComplete?:(r:CampaignResult)=>void;
  onWaveClear?:(wave:number,rewardCoins:number)=>void;
  onBrComplete?:(r:BrResult)=>void;
  /** Private-room multiplayer client: kind 'mp' arena (server bots
   *  fill) or kind 'campaign' with a campaign-mode room = co-op. */
  mp?:MpClient;
  /** DEMO MODE start state (menu/loadout/settings toggle). */
  demo?:{enabled:boolean;speed?:1|2|4;camera?:'follow'|'cinematic'};
  onDemoChange?:(d:DemoHud)=>void;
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
  setOperator:(operatorId:string,skinId?:string)=>void=()=>{};
  pullGoggles:(down:boolean)=>void=()=>{};
  /** Skip the active cinematic (HUD button / Enter / Space / tap). */
  skipCinematic:()=>void=()=>{};
  setWeaponLook:(lookId:string|null)=>void=()=>{};
  /** Dismiss the showing tutorial prompt (HUD ✕); seen forever. */
  dismissPrompt:()=>void=()=>{};
  previewOperator:(operatorId:string,skinId?:string)=>void=()=>{};
  previewWeaponLook:(lookId:string)=>void=()=>{};
  /** DEMO MODE controls (assigned in constructor). */
  setDemo:(enabled:boolean)=>void=()=>{};
  resumeDemo:()=>void=()=>{};
  setDemoSpeed:(speed:1|2|4)=>void=()=>{};
  cycleDemoSpeed:()=>void=()=>{};
  setDemoCamera:(camera:'follow'|'cinematic')=>void=()=>{};
  demoHud:()=>DemoHud|null=()=>null;

  constructor(private canvas:HTMLCanvasElement,opts:GameOptions){
    const {worldId,kind,onHud}=opts;
    this.kind=kind;
    const isCampaign=kind==='campaign';
    const isBr=kind==='br'||kind==='arena';
    const isPractice=kind==='practice';
    const isMp=kind==='mp'&&!!opts.mp;
    // Campaign co-op: same invite room, mode 'campaign'. Host client
    // runs director+enemy AI; guests replicate (see coop block below).
    const coop=isCampaign&&!!opts.mp
      &&opts.mp.session?.mode==='campaign';
    const mp=(isMp||coop)?opts.mp!:null;
    // --- DEMO MODE + MILA GOD MODE (0.24.22) ---
    const mila=isMila(opts.operatorId);
    let demoEnabled=!!opts.demo?.enabled;
    let demoTakeover=false;
    let demoSpeed:1|2|4=opts.demo?.speed??1;
    let demoCamera:'follow'|'cinematic'=opts.demo?.camera??'follow';
    let demoAction=''; let demoWasUsed=demoEnabled;
    const pilot=new DemoPilot();
    const demoActive=()=>demoEnabled&&!demoTakeover&&this.mode==='play'
      &&!this.overlay;
    /** God mode: Mila always; Demo pilot while driving. Client-owned
     *  HP only — MP arena health stays server-authoritative. */
    const godMode=()=>(mila||demoActive())&&!(mp&&!coop);
    const milaReactions=new MilaHitReactions();
    let milaGiggleCdMs=0;
    const demoHudState=():DemoHud|null=>demoEnabled?{
      enabled:true,
      active:demoActive(),takeover:demoTakeover,speed:demoSpeed,
      camera:demoCamera,action:demoTakeover?'you have control':demoAction,
      objective:''}:null;
    const emitDemo=()=>{opts.onDemoChange?.(demoHudState()??{
      enabled:false,active:false,takeover:false,speed:demoSpeed,
      camera:demoCamera,action:'off',objective:''})};
    this.setDemo=(enabled:boolean)=>{
      demoEnabled=enabled;demoTakeover=false;
      if(enabled){demoWasUsed=true;pilot.reset();
        toast='▶ DEMO MODE — pilot driving · any input = takeover · [T] off';
      }else toast='■ DEMO MODE OFF — you have control';
      toastSeq++;emitDemo();emitHud();};
    this.resumeDemo=()=>{if(demoEnabled){demoTakeover=false;
      toast='▶ DEMO RESUMED';toastSeq++;emitDemo();emitHud()}};
    this.setDemoSpeed=(sp)=>{demoSpeed=sp;emitDemo();emitHud()};
    this.cycleDemoSpeed=()=>{demoSpeed=demoSpeed===1?2:demoSpeed===2?4:1;
      toast=`▶ DEMO SPEED ${demoSpeed}×`;toastSeq++;emitDemo();emitHud()};
    this.setDemoCamera=(c)=>{demoCamera=c;emitDemo();emitHud()};
    this.demoHud=demoHudState;
    let coopHost=coop&&!!opts.mp?.session?.host;
    const coopGuest=()=>coop&&!coopHost;
    const chapterId=opts.chapterId??1;
    const chapterDef=CAMPAIGN.find(c=>c.id===chapterId)??CAMPAIGN[0]!;
    audio.setChapter(chapterId);
    // Ch.1-3: separate linear maps + director. Ch.4-6: legacy trials.
    const baseLinear=isCampaign?linearLevelByChapter(chapterId):undefined;
    const authoredRuntime=baseLinear&&opts.worldxRuntime?applyWorldXRuntime(baseLinear,opts.worldxRuntime):null;
    const linear=authoredRuntime?.level??baseLinear;
    let activeWorldXAudioZoneId='';
    const level=isCampaign&&chapterId===1&&!linear?BETA_LEVEL_1:undefined;
    const renderer=createRenderer(canvas);
    const world=worldById(isCampaign?chapterDef.arena:worldId);
    const difficulty=opts.difficulty??'standard';
    const ability=abilityEffect(opts.abilityId??'ab-nova')??abilityEffect('ab-nova')!;
    let op=operatorById(opts.operatorId);
    const built=linear?buildLinearMap(world,linear,authoredRuntime?.geometry,authoredRuntime?.terrain)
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
    const makeDummies=(spawns:DummySpawn[],o:DummiesOptions={})=>{
      const d=new Dummies(spawns,{...o,solids,
        ground:linear?groundFn:undefined,losBlocked,navigation:authoredRuntime?.navigation});
      if(coopGuest())d.remoteMode=true;
      return d;
    };
    const camera=new THREE.PerspectiveCamera(78,innerWidth/innerHeight,0.05,420);
    scene.add(camera);
    const post=createPost(renderer,scene,camera);

    // --- menu preview: operator turntable + weapon-look preview ---
    const heroY=linear?terrainFn(4,47):world.id==='clock'?0.8:0;
    const hero=createOperatorPreview(op.id,opts.skinId);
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
      ?applySkinAttackModifier(
        applySignatureUpgrades(w,opts.signatureUpgrades??[]),opts.skinId):w);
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
    const playerAvatar=new PlayerAvatar(op.id,opts.skinId);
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
    let coopResonantNext=false;
    const damageEnemy=(h:THREE.Object3D,amt:number,head:boolean,raw=false)=>{
      if(op.id===ALICE_OPERATOR_ID)amt*=aliceDamageMul(aliceKit);
      // MILA GOD MODE: exactly 2 hits kill anything (boss round pool
      // included) — amount sized to half the pool, never 1-hit.
      if(mila&&!raw&&!(mp&&!coop)){
        const two=br?br.twoHitAmount(head):dummies.twoHitAmount(h,head);
        if(two>0)amt=Math.max(amt,two);
      }
      if(coopGuest()&&mp){
        // Host owns enemy health: send intent, snapshot confirms.
        const idx=dummies.enemyIndex(h);
        if(idx>=0)mp.sendCoop({kind:'damage',enemy:idx,amount:amt,
          headshot:head,resonant:coopResonantNext});
        coopResonantNext=false;
        return false;
      }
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
    let shardsCollected=0,bossKills=0,abilityCooldownMs=0;
    let dilateMs=0,echoMs=0,confusionMs=0,bossNovaMs=6000,bossEnraged=false;
    let aliceKit=createAliceKit(); // Alice B legendary kit state (0.15.4)
    let bossPrevFrac=1,bossPhaseSeen=1;
    // Red Queen arena (Ch.4 only): hazards + Alice cage, built below
    // once spark/burst exist; declared here so emitHud can read it.
    let queenArena:QueenHazards|null=null;
    let queenBossState:BossHud['state']='active';
    let queenCageNotches=0;
    // Highest Queen round reached this run: death respawn restarts
    // her THERE, not round 1 (Chris Dec 23 unwinnable checkpoint loop).
    let queenBestRound:1|2|3=1;
    const spentObjectives=new Set<string>();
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
    // 0.24.15 relic state: local owned set (opts seed + SEC-2 shrine
    // grants during the run), bell-stun bank, seam exposure, dash
    // i-frames, flicker-gate sting cooldown.
    const localRelics=new Set<string>(opts.relics??[]);
    let bellStunBanked=0,untieExposed=false;
    let relicInvulnUntilMs=0,flickerStingMs=0,prevDashMs=0;
    const grantRelic=(relicId:string,announce=true)=>{
      if(localRelics.has(relicId))return false;
      localRelics.add(relicId);
      opts.onRelicGranted?.(relicId);
      const relic=relicForChapter(chapterId);
      if(announce&&relic&&relic.id===relicId){
        toast=`🔓 ${relic.name.toUpperCase()} — ${relic.grant.teach}`;
        toastSeq++;audio.checkpoint();
      }
      if(coop&&coopHost&&mp)mp.sendCoop({kind:'relic',relicId});
      return true;
    };
    /** SEC-2 shrine check: walk-over grant; auto-grant once past the
     *  grant section/phase so a missed shrine can never soft-lock
     *  SEC-3/4 (co-op guests claim through the host, party-wide). */
    const checkRelicShrine=()=>{
      if(!linear||!director)return;
      const relic=linear.schematic.unlockable;
      if(localRelics.has(relic.id))return;
      const g=relic.grant;
      const grantIdx=linear.sections.findIndex(x=>x.id===g.sectionId);
      const nearShrine=Math.hypot(player.pos.x-g.shrine.x,
        player.pos.z-g.shrine.z)<3.2
        &&Math.abs(player.pos.y-g.shrine.y)<4.5;
      let pastGrant=director.sectionIndex>grantIdx;
      if(!pastGrant&&director.sectionIndex===grantIdx&&g.phaseId){
        const phases=linear.sections[grantIdx]?.phases??[];
        const gp=phases.findIndex(ph=>ph.id===g.phaseId);
        pastGrant=director.monumentPhaseIndex>gp;
      }
      if(!nearShrine&&!pastGrant)return;
      if(coopGuest()&&mp)mp.sendCoop({kind:'relic-claim',
        relicId:relic.id});
      else grantRelic(relic.id);
    };
    const director=linear?new LinearDirector(linear):null;
    // --- campaign co-op state (host-authoritative replication) ---
    let coopEpoch=0,coopWorldMs=0,coopTeleportNext=false;
    let coopWavesKey='',coopSyncedOnce=false,coopSeekQuiet=false;
    const coopGuests=()=>mp?mp.players.filter(pl=>!pl.bot&&pl.connected
      &&pl.id!==mp.session?.playerId):[];
    function sendCoopWorld(){
      if(!coop||!coopHost||!mp||!director)return;
      mp.sendCoop({kind:'world',chapterId,epoch:coopEpoch,
        sectionIndex:director.sectionIndex,
        phaseIndex:director.monumentPhaseIndex,
        triggered:director.ambushTriggered,
        wavesSpawned:director.wavesSpawned,finished,
        checkpoint:{...checkpoint},alive:dummies.aliveCount,
        totalSpawned:sectionSpawned,shardsCollected,
        shardVisible:shardMeshes.map(m=>m.visible),
        objectiveHits,resonantKills,holdSec:director.holdProgressSec,
        elapsedSec:director.elapsedSec,kills:campaignKills,
        enemies:dummies.states().map((st,i)=>({i,
          x:st.position.x,y:st.position.y,z:st.position.z,yaw:st.yaw,
          health:st.health,maxHealth:st.maxHealth,dead:st.dead,
          enemyId:st.enemyId,scale:st.scale,boss:st.boss,
          queenRound:st.queenRound}))});
    }
    function applyCoopWorld(w:Extract<CoopPayload,{kind:'world'}>){
      if(!director||w.chapterId!==chapterId)return;
      const wavesKey=w.wavesSpawned.join(',');
      const needSeek=!coopSyncedOnce||w.epoch!==coopEpoch
        ||w.sectionIndex!==director.sectionIndex
        ||w.phaseIndex!==director.monumentPhaseIndex
        ||wavesKey!==coopWavesKey;
      if(needSeek){
        const sectionChanged=!coopSyncedOnce
          ||w.sectionIndex!==director.sectionIndex||w.epoch!==coopEpoch;
        coopEpoch=w.epoch;coopWavesKey=wavesKey;
        coopSeekQuiet=coopSyncedOnce&&!sectionChanged;
        applyDirector(director.seek(w.sectionIndex,w.phaseIndex,{
          triggered:w.triggered,wavesSpawned:w.wavesSpawned,
          holdSec:w.holdSec,elapsedSec:w.elapsedSec}));
        coopSeekQuiet=false;
        if(sectionChanged){
          // Drop in at the shared checkpoint (offset so partners
          // don't stack in one capsule).
          player.pos={x:w.checkpoint.x+1.6,y:w.checkpoint.y,
            z:w.checkpoint.z};
          player.pos.y=groundFn(player.pos.x,player.pos.z,
            player.pos.y+2);
          player.vel={x:0,y:0,z:0};coopTeleportNext=true;
          toast=coopSyncedOnce?toast
            :'🤝 JOINED CO-OP — HOST LEADS THE CHAPTER';
          toastSeq++;
        }
        coopSyncedOnce=true;
      }
      checkpoint={...w.checkpoint};
      sectionSpawned=w.totalSpawned;shardsCollected=w.shardsCollected;
      objectiveHits=w.objectiveHits;resonantKills=w.resonantKills;
      campaignKills=w.kills;
      director.syncTimers(w.holdSec,w.elapsedSec);
      w.shardVisible.forEach((vis,i)=>{
        if(shardMeshes[i])shardMeshes[i]!.visible=vis});
      // Host summons (Queen/Hatter/boss adds) materialize on guests.
      if(w.enemies.length>dummies.totalCount){
        const missing=w.enemies.slice(dummies.totalCount);
        dummies.addSpawns(missing.map(e=>({x:e.x,z:e.z,y:e.y,patrol:2,
          health:e.maxHealth,enemyId:e.enemyId,boss:e.boss,
          scale:e.scale})));
      }
      dummies.applyRemote(w.enemies);
      if(w.finished)finishChapter();
      emitHud();
    }
    const missionTracker=new MissionTracker(); // 0.17 puzzle targets
    // 0.17: assigned once the grenade/pad system exists (below);
    // section-enters restock + move checkpoint pads through this.
    let onSectionEnter:((cp:{x:number;y:number;z:number})=>void)|null=null;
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
          if(coop&&coopHost)coopEpoch++;
          objectiveIndex=ev.sectionIndex; resonantKills=0; objectiveHits=0;
          shardsCollected=0; sectionSpawned=ev.placements.length;
          bossPrevFrac=1;bossPhaseSeen=1;bossEnraged=false;
          queenArena?.reset();queenBossState='active';
          queenCageNotches=queenBestRound-1;
          spentObjectives.clear();
          // 0.17: ordered/any-order puzzle targets for this section
          {const sec0=linear!.sections[ev.sectionIndex]!;
           const mn=missionFor(linear!.id,sec0.id);
           missionTracker.reset(mn?.targets??[],
             sec0.kind==='sequence'||sec0.kind==='riddle');}
          scene.remove(dummies.group); dummies.dispose();
          dummies=makeDummies(placementsToSpawns(ev.placements),
            {respawn:false,difficulty});
          if(queenBestRound>1)dummies.setQueenRound(queenBestRound);
          scene.add(dummies.group);
          // 0.24.15 bell verb pays off: banked on-beat strikes stun
          // the Tower Warden as he takes the stairs (rooted, core
          // exposed x1.6). No strikes banked = no stun, honest.
          if(ev.sectionId==='warden-stairs'&&bellStunBanked>0){
            dummies.stunBoss(1.5+bellStunBanked*1.6);
            toast=`🔔 THE BELL STUNS THE WARDEN — ${bellStunBanked} STRIKES, CORE EXPOSED`;
            toastSeq++;
          }
          if(ev.sectionId==='monolith-warden')untieExposed=false;
          checkpoint={...ev.checkpoint};
          onSectionEnter?.(checkpoint);
          built.setObjective(ev.sectionIndex);
          const sec=linear!.sections[ev.sectionIndex]!;
          spawnShards(sec.pickups??[]);
          if(ev.beats[0])commsOverride=
            `${ev.beats[0].speaker}: “${ev.beats[0].line}”`;
          if(!coopSeekQuiet){
            toast=`CHECKPOINT — ${sec.title.toUpperCase()}`; toastSeq++;
          }
          // Castle arrival: zoom + Queen/Alice dialogue placeholder,
          // then control returns (skippable, input locked meanwhile).
          if(chapterId===4){ // Wonderland voices/SFX per section (0.23)
            audio.preloadTeaParty(); // 0.24.3 sampled tea cues warm
            audio.preloadCardCastle(); // 0.24.18 sampled castle cues
            if(sec.id==='hall-of-doors'){audio.wonderlandSfx('door');
              audio.wonderlandVoice('cheshire-grin')}
            else if(sec.id==='mushroom-forest'){
              audio.wonderlandSfx('mushroom');
              audio.wonderlandVoice('cheshire-vanish')}
            else if(sec.id==='mad-tea-party'){audio.wonderlandSfx('cup');
              audio.wonderlandSfx('teapot');
              audio.teaPartyCue('defend-start',{x:7,y:1.2,z:7});
              audio.wonderlandVoice('hatter-tea')}
            else if(sec.id==='red-queen-castle'){
              audio.wonderlandSfx('cage');
              audio.wonderlandVoice('alice-help')}
          }
          // Co-op: host plays + relays; guests play on relay so the
          // party watches together and nobody falls behind.
          if(chapterId===4&&sec.id==='mad-tea-party'&&!coopSeekQuiet
              &&!coopGuest()){
            cine.play(teaPartyArrivalShot({player:{...player.pos},
              yaw:player.yaw,reducedMotion:opts.reducedMotion}));
            if(coop&&coopHost&&mp)mp.sendCoop({kind:'cinematic',
              shot:'tea-party',action:'play'});
          }
          if(chapterId===4&&sec.id==='red-queen-castle'&&!coopSeekQuiet
              &&!coopGuest()){
            cine.play(castleDialogueShot({
              player:{...player.pos},yaw:player.yaw,
              castle:{x:0,y:0,z:-40},
              cage:{x:QUEEN_CAGE_POS.x,y:0,z:QUEEN_CAGE_POS.z},
              reducedMotion:opts.reducedMotion}));
            if(coop&&coopHost&&mp)mp.sendCoop({kind:'cinematic',
              shot:'castle',action:'play'});
          }
        }else if(ev.type==='monument-phase'){
          const spawns=placementsToSpawns(ev.placements);
          sectionSpawned+=spawns.length;
          dummies.addSpawns(spawns);
          checkpoint={...ev.checkpoint};
          objectiveHits=0;
          built.setMonumentPhase?.(ev.phaseIndex);
          toast=`🏛 ${ev.label.toUpperCase()}`;toastSeq++;
          audio.checkpoint();
          if(chapterId===4&&ev.phaseId==='courtyard'){
            // 0.24.18 sampled gate sequence (kit events.json timings
            // collapsed to the phase trigger); synth bridge-lower
            // stays the fallback until the samples decode.
            const gate={x:0,y:2.5,z:-40};
            const sampled=audio.castleCue('gate-unlock',gate,0.7);
            audio.castleCue('gate-open',gate,0.9);
            audio.castleCue('chain-rattle',gate,0.7);
            audio.castleCue('bridge-groan',{x:0,y:1,z:-32},0.8);
            // 0.24.28: deck lands at the end of the 2.5s
            // drawbridge_lower clip.
            setTimeout(()=>audio.castleCue('bridge-thud',
              {x:0,y:1,z:-32},0.85),2400);
            if(!sampled)
              audio.wonderlandSfx('bridge-lower',{x:0,y:1,z:-28});
          }
          emitHud();
        }else if(ev.type==='triggered'||ev.type==='reinforcements'){
          const spawns=placementsToSpawns(ev.placements);
          sectionSpawned+=spawns.length;
          dummies.addSpawns(spawns);
          if(chapterId===4&&ev.type==='reinforcements'
              &&ev.sectionId==='mad-tea-party'&&ev.wave===2){
            if(!coopGuest()){
              cine.play(teaPartyMadShot({player:{...player.pos},
                yaw:player.yaw,reducedMotion:opts.reducedMotion}));
              if(coop&&coopHost&&mp)mp.sendCoop({kind:'cinematic',
                shot:'tea-mad',action:'play'});
            }
            // 0.24.3 mad turn: table clips + sampled rattle/bang/scrape
            built.teaPartyMad?.();
            audio.teaPartyCue('cup-rattle',{x:7,y:1.2,z:7});
            audio.teaPartyCue('table-bang',{x:7,y:1.2,z:7});
            audio.teaPartyCue('chair-scrape',{x:7,y:0.6,z:7});
          }
          toast=ev.type==='triggered'?'⚠ AMBUSH!':'REINFORCEMENTS INBOUND';
          toastSeq++; audio.checkpoint();
          if(chapterId===4){audio.wonderlandSfx('cards');
            audio.wonderlandVoice(ev.type==='triggered'
              ?'knight-halt':'knight-paint')}
        }else if(ev.type==='section-complete'){
          if(ev.sectionId==='gearheart-clocktower')
            bellStunBanked=Math.min(3,objectiveHits);
          if(chapterId===4&&linear){
            const doneSec=linear.sections[objectiveIndex];
            if(doneSec?.id==='mad-tea-party'){
              audio.teaPartyCue('defend-complete',{x:7,y:1.2,z:7});
              audio.wonderlandVoice('hatter-riddle');
            }
            else if(doneSec?.id==='red-queen-castle')
              audio.wonderlandVoice('alice-thanks');
            else audio.wonderlandSfx('cup');
          }
          if(ev.beats[0])commsOverride=
            `${ev.beats[0].speaker}: “${ev.beats[0].line}”`;
          player.shield=100;
          player.health=Math.max(player.health,75);
          audio.checkpoint();
        }else if(ev.type==='level-complete'){
          finishChapter();
        }
      }
      if(events.length){emitHud();sendCoopWorld()}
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
    // 0.17 ammo economy: reserve per weapon index. Signature/melee
    // reserve is meaningless (unlimited); secondary starts with
    // startReserveFor() rounds and refills from ammo pickups.
    const reserve=effWeapons.map(w=>startReserveFor(w)??0);
    let grenadeCarry:GrenadeCarry=freshCarry(
      opts.grenadeId??loadout.grenadeId??'dream-pop');
    let grenadeCooldownMs=0,mpGrenadeToastShown=false;
    // Slow sources compose (ability dilate vs freeze grenade): the
    // stronger factor wins, neither expiry stomps the other.
    let abilitySlowFactor=1,grenadeSlowFactor=1,grenadeSlowUntilMs=0;
    let decoyOwner:''|'ability'|'grenade'='';
    const applySlow=()=>{
      const f=Math.min(abilitySlowFactor,
        match.timeMs<grenadeSlowUntilMs?grenadeSlowFactor:1);
      dummies.setSlowFactor(f);br?.setSlowFactor(f);};
    let weaponIndex=startWeaponIndex,fireCooldownMs=0,reloadMs=-1,prevFire=false;
    let lastButtons={fire:false,ads:false};
    // 0.11 weapons: live rockets, queued burst rounds, beam ramp, lunge cd
    const rockets:{mesh:THREE.Object3D;vel:THREE.Vector3;ageMs:number;
      travelled:number;resMul:number;weaponId:string}[]=[];
    let burstQueue:{atMs:number}[]=[];
    let beamOnTargetMs=0,lungeReadyMs=0;
    // Limited v4 (0.24.4): Chrono thread anchors per enemy mesh +
    // Crown connected-swing counter (third swing = full bite).
    const chronoThreads=new Map<THREE.Object3D,
      {pos:THREE.Vector3;untilMs:number}>();
    let crownHits=0,crownStacks=0,chronoCrits=0;
    let lastHurtMs=-99999,deaths=0;
    const hud:HudState={health:100,shield:100,ammo:ammo[weaponIndex]!,
      mag:effWeapons[weaponIndex]!.mag,weaponName:effWeapons[weaponIndex]!.name,
      reserveAmmo:null,grenades:grenadeCarry.count,
      grenadeMax:GRENADE_CARRY_MAX,grenadeId:grenadeCarry.typeId,
      grenadeName:grenadeById(grenadeCarry.typeId).name,
      weaponIndex,reloading:false,kills:0,deaths:0,
      speed:0,sprinting:false,sliding:false,dashReady:true,beatPhase:0,
      onBeat:false,locked:false,needsClick:true,aimMode:input.aimState.mode,
      lockFailed:false,hitSeq:0,hitKill:false,
      hitResonance:false,hitHeadshot:false,hurtSeq:0,hurtAngle:0,
      campaign:null,wave:1,abilityReady:true,abilityName:ability.name,
      matter:100,goalLabel:'',envPrompt:'',envPromptId:'',
      envPromptKind:'',loadoutIndices:carried,
      inCover:false,inRiver:false,
      mp:null,br:null,boss:null,cinematic:null,radar:null,demo:null};
    const campaignHud=():CampaignHud|null=>{
      if(!isCampaign)return null;
      if(linear&&director){
        const sec=director.section;
        const wp=finished?linear.finish:(director.monumentPhase?.waypoint??sec.waypoint);
        const dx=wp.x-player.pos.x,dz=wp.z-player.pos.z;
        const phase=director.monumentPhase;
        const label=finished?`${linear.title.toUpperCase()} COMPLETE — POINT B`
          :phase?`${sec.monumentName??sec.title} — ${phase.label}`:sec.label;
        return{chapter:chapter.id,title:linear.title,
          objectiveIndex:director.sectionIndex+1,
          objectiveTotal:director.sectionTotal,
          label,simpleLabel:simplifyTask(label),
          hint:phase?phase.hint:sec.hint,
          progress:finished?'✓ POINT B':director.progressLabel({
            alive:dummies.aliveCount,totalSpawned:sectionSpawned,
            resonantKills,shardsCollected,playerPos:player.pos,
            objectiveHits}),
          distM:Math.hypot(dx,dz),
          bearingRad:Math.atan2(-dx,-dz)-player.yaw,
          elapsedSec:director.elapsedSec,parSec:linear.parTimeSec,
          clock:formatClock(director.elapsedSec),
          comms:commsFor(objectiveIndex),toast,toastSeq,finished,
          secLabel:(()=>{const ss=secForDirector(chapterId,sec.id,
              phase?.id);return ss?`${ss.id} · ${ss.name}`
              :'POST-SEC-4 · '+sec.title})(),
          relicName:linear.schematic.unlockable.name,
          relicOwned:localRelics.has(linear.schematic.unlockable.id),
          relicTeach:localRelics.has(linear.schematic.unlockable.id)
            ?linear.schematic.unlockable.effect
            :`SEC-2 shrine: ${linear.schematic.unlockable.grant.label}`};
      }
      if(!level){
        const prog=chapterGoalProgress(chapterId,{resonantKills,
          shards:shardsCollected,surviveSec:match.timeMs/1000,
          weaves:0,bossKills,kills:campaignKills});
        const target=chapterId===3&&shardMeshes.find(m=>m.visible)
          ?shardMeshes.find(m=>m.visible)!.position:{x:0,z:0};
        const dx=target.x-player.pos.x,dz=target.z-player.pos.z;
        const label=finished?`${chapter.title.toUpperCase()} COMPLETE`:chapter.goal.label;
        return{chapter:chapter.id,title:chapter.title,objectiveIndex:1,
          objectiveTotal:1,label,simpleLabel:simplifyTask(label),
          hint:chapter.lines[1]?.[1]??'',progress:prog.label,
          distM:Math.hypot(dx,dz),bearingRad:Math.atan2(-dx,-dz)-player.yaw,
          elapsedSec:match.timeMs/1000,parSec:chapter.parTimeSec,
          clock:formatClock(match.timeMs/1000),comms:commsFor(0),
          toast,toastSeq,finished,secLabel:'',relicName:'',
          relicOwned:false,relicTeach:''};
      }
      const obj=level.objectives[Math.min(objectiveIndex,level.objectives.length-1)]!;
      const wp=finished?level.finish:obj.waypoint;
      const dx=wp.x-player.pos.x,dz=wp.z-player.pos.z;
      const dist=Math.hypot(dx,dz);
      const prog=objectiveProgress(obj,{alive:dummies.aliveCount,
        total:dummies.totalCount,resonantKills,distToWaypoint:dist});
      const elapsedSec=match.timeMs/1000;
      const label=finished?'GEARHEART RUN COMPLETE — POINT B':obj.label;
      return{chapter:chapter.id,title:chapter.title,
        objectiveIndex:Math.min(objectiveIndex+1,level.objectives.length),
        objectiveTotal:level.objectives.length,
        label,simpleLabel:simplifyTask(label),
        hint:obj.hint,progress:finished?'✓ NORTH GATE':prog.label,
        distM:dist,bearingRad:Math.atan2(-dx,-dz)-player.yaw,
        elapsedSec,parSec:level.parTimeSec,clock:formatClock(elapsedSec),
        comms:commsFor(objectiveIndex),toast,toastSeq,finished,
        secLabel:'',relicName:'',relicOwned:false,relicTeach:''};
    };
    /** Current campaign destination (radar objective + 3D arrow/ring).
     *  Mirrors campaignHud's waypoint choice per branch; null outside
     *  campaign or once finished (completion overlay owns the screen). */
    const currentWaypoint=():{x:number;y:number;z:number}|null=>{
      if(!isCampaign||finished)return null;
      if(linear&&director){
        const wp=director.monumentPhase?.waypoint
          ??director.section.waypoint;
        return{x:wp.x,y:wp.y,z:wp.z};
      }
      if(!level){
        const shard=chapterId===3
          ?shardMeshes.find(m=>m.visible):undefined;
        return shard?{x:shard.position.x,y:shard.position.y,
          z:shard.position.z}:{x:0,y:player.pos.y,z:0};
      }
      const obj=level.objectives[
        Math.min(objectiveIndex,level.objectives.length-1)]!;
      return{x:obj.waypoint.x,y:obj.waypoint.y,z:obj.waypoint.z};
    };
    const emitHud=()=>{hud.campaign=campaignHud();
      // Radar rides the existing emit cadence (events + the 66ms
      // hudTimer in the frame loop, ~15Hz during play).
      // Campaign + practice only: BR/MP-arena enemies aren't in
      // dummies, so a radar there would falsely read as "all clear".
      hud.radar=cine.active||finished||!(isCampaign||isPractice)
        ?null:buildRadar({
        playerX:player.pos.x,playerZ:player.pos.z,yaw:player.yaw,
        enemies:dummies.states().map(st=>({x:st.position.x,
          z:st.position.z,boss:st.boss,dead:st.dead})),
        objective:currentWaypoint()});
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
    this.previewOperator=(id:string,skinId?:string)=>{
      cancelStockPreview();setOperatorSkin(hero,id,skinId);
      cancelStockPreview=attachStockToPreview(hero)};
    this.setOperator=(id:string,skinId?:string)=>{
      op=operatorById(id);
      cancelStockPreview();setOperatorSkin(hero,id,skinId);
      cancelStockPreview=attachStockToPreview(hero);
      playerAvatar.setOperator(id,skinId);
      weaponView.setAccent(op.accent);
    };
    this.skipCinematic=()=>{if(cine.active){cine.skip();emitHud();
      if(coop&&coopHost&&mp)mp.sendCoop({kind:'cinematic',
        shot:'skip',action:'skip'})}};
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
          if(player.health<=0&&!godMode())respawnPlayer();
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
          if(coop)continue; // co-op vitals are client-owned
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
      if(coop){
        mp.onCoop=(fromId,payload)=>{
          if(coopHost){
            switch(payload.kind){
              case 'hello':sendCoopWorld();break;
              case 'damage':{
                const killed=dummies.damageByIndex(payload.enemy,
                  Math.min(400,Math.max(0,payload.amount)),
                  payload.headshot);
                if(killed){campaignKills++;
                  if(payload.resonant)resonantKills++;
                  if(chapterId===6)bossKills++;
                  audio.kill();emitHud()}
                sendCoopWorld();break}
              case 'aoe':{
                // Real falloff: peak at centre -> minAmount at rim
                // (was flat peak everywhere — guest barrels nuked).
                const peak=Math.min(400,Math.max(0,payload.amount));
                const rim=Math.min(peak,Math.max(0,
                  payload.minAmount??peak*0.25));
                const r=Math.min(12,Math.max(0.5,payload.radius));
                const felled=dummies.damageAt(payload.x,payload.z,r,
                  dist=>peak+(rim-peak)*Math.min(1,dist/r));
                if(felled){campaignKills+=felled;emitHud()}
                sendCoopWorld();break}
              case 'destructible':{
                const res=built.damageDestructible?.(payload.id,
                  Math.min(400,Math.max(0,payload.amount)));
                if(res?.result==='fallen'){
                  mp.sendCoop({kind:'destructible-down',id:payload.id});
                  const st=built.destructibles?.find(
                    d=>d.id===payload.id);
                  if(st)campaignKills+=dummies.damageAt(res.x,res.z,
                    st.fallRadius,dist=>fallDamageAt(st,dist));
                  for(const c of res.chained??[]){
                    mp.sendCoop({kind:'destructible-down',id:c.id});
                    const cs=built.destructibles?.find(d=>d.id===c.id);
                    if(cs)campaignKills+=dummies.damageAt(c.x,c.z,
                      c.fallRadius,dist=>fallDamageAt(cs,dist));
                  }
                  emitHud();
                }
                sendCoopWorld();break}
              case 'relic-claim':
                grantRelic(payload.relicId);break
              case 'objective-hit':
                countObjectiveHit(payload.target,payload.key,payload.onBeat,
                  payload.inChamber,true);
                sendCoopWorld();break;
              case 'shard':{
                const m=shardMeshes[payload.index];
                if(m&&m.visible){m.visible=false;shardsCollected++;
                  emitHud()}
                sendCoopWorld();break}
              default:break;
            }
          }else{
            switch(payload.kind){
              case 'world':applyCoopWorld(payload);break;
              case 'hurt':
                if(payload.toId===mp.session?.playerId
                    &&!player.dead&&!finished){
                  const dmg=payload.amount*envDamageMul();
                  const ab=Math.min(player.shield,dmg);
                  player.shield-=ab;player.health-=dmg-ab;
                  lastHurtMs=match.timeMs;
                  hud.hurtAngle=Math.atan2(payload.from.x-player.pos.x,
                    payload.from.z-player.pos.z)-(player.yaw+Math.PI);
                  hud.hurtSeq++;emitHud();
                  if(player.health<=0&&!godMode())respawnPlayer();
                }
                break;
              case 'finish':
                if(payload.chapterId===chapterId)finishChapter();
                break;
              case 'relic':grantRelic(payload.relicId);emitHud();break;
              case 'destructible-down':
                built.damageDestructible?.(payload.id,9999);break;
              case 'queen-attack':{
                // Guest runs the same hazard locally: telegraphs,
                // dodging and damage are per-client from here.
                const atk=QUEEN_ATTACKS.find(
                  a=>a.id===payload.attackId);
                if(atk&&queenArena)queenArena.attack(
                  {...atk,damage:payload.damage},payload.round,{
                  playerPos:new THREE.Vector3(player.pos.x,
                    player.pos.y,player.pos.z),
                  queenPos:new THREE.Vector3(payload.queen.x,
                    payload.queen.y,payload.queen.z)});
                break}
              case 'queen-state':
                if(payload.state==='cage-notch'){
                  queenCageNotches=payload.notches??queenCageNotches;
                  queenArena?.cageNotch(queenCageNotches);
                }else if(payload.state==='clear')
                  queenArena?.clearHazards();
                else if(payload.state==='cage-open')
                  queenArena?.cageOpen();
                else if(payload.state==='stagger')
                  queenArena?.staggerFx(dummies.bossPosition());
                emitHud();break;
              case 'cinematic':
                if(payload.action==='skip'){if(cine.active)cine.skip()}
                else if(payload.shot==='tea-party')
                  cine.play(teaPartyArrivalShot({player:{...player.pos},
                    yaw:player.yaw,reducedMotion:opts.reducedMotion}));
                else if(payload.shot==='castle')
                  cine.play(castleDialogueShot({player:{...player.pos},
                    yaw:player.yaw,castle:{x:0,y:0,z:-40},
                    cage:{x:QUEEN_CAGE_POS.x,y:0,z:QUEEN_CAGE_POS.z},
                    reducedMotion:opts.reducedMotion}));
                else if(payload.shot==='tea-mad')
                  cine.play(teaPartyMadShot({player:{...player.pos},
                    yaw:player.yaw,reducedMotion:opts.reducedMotion}));
                emitHud();break;
              default:break;
            }
          }
          void fromId;
        };
        if(coopGuest())mp.sendCoop({kind:'hello'});
      }
      syncRemotes(mp.players);
      // spawn at own server slot (arena only; co-op spawns at the
      // chapter start / host checkpoint)
      const me=mp.players.find(p=>p.id===mp.session?.playerId);
      if(me&&!coop){player.pos={x:me.x,y:me.y,z:me.z};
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
    const envDamageMul=()=>match.timeMs<relicInvulnUntilMs?0
      :envSubmerged?0.15
      :envInCover&&envInRiver?0.2
      :envInCover?0.3:envCovert?0.4:envInRiver?0.55:1;
    /** Shootable-objective hit (bell/mission/seal/statue/leaf).
     *  Co-op guest: relay intent to host, optimistic local spend;
     *  host (or solo) counts it for real. */
    const countObjectiveHit=(monumentObj:string,keyIn:string,
        onBeat:boolean,inChamber:boolean,remote=false)=>{
      if(coopGuest()&&mp&&!remote){
        if(monumentObj!=='bell'){
          const key=keyIn||monumentObj;
          if(spentObjectives.has(key))return;
          spentObjectives.add(key);
          built.objectiveHit?.(monumentObj,onBeat,key);
        }else built.objectiveHit?.('bell',onBeat&&inChamber);
        mp.sendCoop({kind:'objective-hit',target:monumentObj,
          key:keyIn,onBeat,inChamber});
        toast='◆ OBJECTIVE HIT — host confirms';toastSeq++;emitHud();
        return;
      }
if(monumentObj==='bell'){
  // 0.18.2 audit: early bell strikes (weave/bounce into the
  // chamber during gear-hall) opened the exit gate and
  // skipped the monument; hits count only in bell phase.
  if(director?.monumentPhase?.id!=='bell-chamber'){
    toast='🔔 THE BELL WINDS ONLY IN ITS OWN TRIAL';
    toastSeq++;emitHud();
  }else{
  
  built.objectiveHit?.('bell',onBeat&&inChamber);
  if(!inChamber){
    toast='🔔 THE BELL ONLY WINDS FROM THE BELL CHAMBER';
  }else if(onBeat){
    objectiveHits++;
    toast=`🔔 BELL STRUCK ON THE BEAT — ${Math.min(objectiveHits,3)} / 3`;
    audio.checkpoint();
  }else{
    toast='🔔 CLANG — OFF BEAT. STRIKE WHEN THE RING TURNS GOLD';
  }
  toastSeq++;emitHud();
  }
}else if(monumentObj==='mission-target'){
  // 0.17 sequence/destroy puzzle: only valid (in-order for
  // sequence) hits count or spend the target — wrong order
  // is rejected with the next target named, never soft-locks.

  const key=keyIn; const res=missionTracker.recordHit(key);
  if(res.accepted&&!spentObjectives.has(key)){
    spentObjectives.add(key);
    built.objectiveHit?.(monumentObj,onBeat,key);
    objectiveHits++;
    toast=`◆ ${missionTracker.progressLabel()}`;
    audio.checkpoint();
  }else if(!res.accepted&&res.nextLabel){
    if(director?.section.kind==='riddle'){
      // Wrong door springs the ambush (never a soft-lock: the
      // riddle stays solvable, the grin is the tuition).
      const ambush=placementsToSpawns([
        {typeId:'cheshire-drone',x:player.pos.x+4,z:player.pos.z-3,
          y:0,wave:0,...cheshireVariant(cheshireSummonSeq++)},
        {typeId:'cheshire-drone',x:player.pos.x-4,z:player.pos.z-3,
          y:0,wave:0,...cheshireVariant(cheshireSummonSeq++)}]);
      sectionSpawned+=ambush.length;dummies.addSpawns(ambush);
      toast=`🚪 WRONG DOOR — AMBUSH! NEXT: ${res.nextLabel}`;
      audio.wonderlandVoice('cheshire-grin');
    }else toast=`◆ WRONG ORDER — NEXT: ${res.nextLabel}`;
  }
  toastSeq++;emitHud();
}else if(monumentObj==='seal-crystal'
  ||monumentObj==='echo-statue'||monumentObj==='leaf-cover'){
  const key=keyIn||monumentObj;
  // Seal crystals / echo statues shot before their phase
  // used to spend the target while objectiveHits reset on
  // phase advance — need 3 with 0 left = soft-lock.
  const phaseId=director?.monumentPhase?.id;
  const inPhase=monumentObj==='leaf-cover'
    ||(monumentObj==='seal-crystal'&&phaseId==='seal-crystals')
    ||(monumentObj==='echo-statue'&&phaseId==='echo-statues');
  if(!inPhase){
    toast='◆ SEALED — ITS TRIAL HAS NOT BEGUN';
    toastSeq++;emitHud();
  }else if(!spentObjectives.has(key)){
    spentObjectives.add(key);
    built.objectiveHit?.(monumentObj,onBeat,key);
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
    };
    const shoot=(burstRound=false)=>{
      if(mp&&!coop&&!mpWasAlive)return; // dead: server respawn pending
      const w=effWeapons[weaponIndex]!;
      if(w.kind!=='melee'&&ammo[weaponIndex]!<=0){
        if(hasUnlimitedAmmo(w)||reserve[weaponIndex]!>0)startReload();
        else{ // secondary dry: never a soft-lock, signature is unlimited
          toast='SECONDARY DRY — signature unlimited · find an ammo pad';
          toastSeq++;audio.hit();switchWeapon(carried[0]);emitHud();}
        return}
      if(w.kind!=='melee'&&!mila)ammo[weaponIndex]!--; // Mila: unlimited ammo
      if(!burstRound)fireCooldownMs=w.kind==='melee'
        ?w.rateMs*meleeProfileForAvatar(opts.operatorId,opts.skinId).rateMul:w.rateMs;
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
        resonance.onBeat?'#ffc440':(weaponView.flashColor??'#ffd7ee'));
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
        const crownBite=w.id==='crown-of-teeth'&&(crownHits+1)%3===0;
        for(const pos of enemyPositions()){
          const to=pos.clone().add(new THREE.Vector3(0,1.1,0))
            .sub(camera.position);const dist=to.length();
          if(dist>w.melee.rangeM+0.6||to.normalize().dot(fwd)<cosArc)continue;
          const mesh=enemyHitMeshes().find(m=>enemyAlive(m)&&
            m.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2.2);
          if(!mesh)continue;
          anyHit=true;
          // Crown of Teeth: execute below 25% + kill-stack teeth.
          const crownExecute=w.id==='crown-of-teeth'&&(()=>{
            const st=dummies.states().find(x=>!x.dead
              &&x.position.distanceTo(pos)<2.2);
            return !!st&&st.healthFrac<0.25;})();
          const dealt=(w.dmg+(crownBite?34:0)
            +(w.id==='crown-of-teeth'?crownStacks*4:0)
            +(crownExecute?400:0))
            *meleeProfileForAvatar(opts.operatorId,opts.skinId).dmgMul
            *resonance.multiplier;
          if(damageEnemy(mesh,dealt,false)){anyKill=true;campaignKills++;
            if(w.id==='crown-of-teeth'&&crownStacks<5){
              crownStacks++;
              toast=crownExecute?'👑 EXECUTED — a tooth reveals itself'
                :`👑 TOOTH ${crownStacks} / 5 — the crown grows`;
              toastSeq++;}}
          player.health=Math.min(100,player.health+dealt*w.melee.lifestealMul);
          audio.meleeHit(pos);spawnBurst(pos.clone().add(new THREE.Vector3(0,1.2,0)),'#ff2d95',10,4);
        }
        if(w.id==='crown-of-teeth'){
          if(anyHit){crownHits=crownBite?0:crownHits+1;
            if(crownBite){ // full bite: shockwave + execute/bell cues
              spawnBurst(camera.position.clone()
                .add(fwd.clone().multiplyScalar(2.2)),
                '#28ebff',22,6);
              audio.weaponCue('crown-of-teeth','execute');
              audio.weaponCue('crown-of-teeth','bell');
              toast='👑 FULL BITE — the crown closes';toastSeq++;}}
          else crownHits=0; // whiff resets the bite count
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
        }else if(w.id==='void-aquarium'){ // living jellyfish pod
          mesh=new THREE.Group();
          const bell=new THREE.Mesh(
            new THREE.SphereGeometry(0.17,14,10,0,Math.PI*2,0,Math.PI/2),
            new THREE.MeshBasicMaterial({color:'#ff2d95',
              transparent:true,opacity:0.85}));
          mesh.add(bell);
          for(let i=0;i<5;i++){const a=i/5*Math.PI*2;
            const t=new THREE.Mesh(
              new THREE.CapsuleGeometry(0.018,0.22,3,6),
              new THREE.MeshBasicMaterial({color:'#b65cff'}));
            t.position.set(Math.cos(a)*0.09,-0.16,Math.sin(a)*0.09);
            mesh.add(t);}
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
        if(mp&&!coop&&pellet===0){
          // Server resolves the shot vs players+bots; local ray is visual.
          mp.sendShot({x:camera.position.x,y:camera.position.y,
            z:camera.position.z},{x:dir.x,y:dir.y,z:dir.z},
            weaponIndex,w.dmg*resonance.multiplier);
        }
        raycaster.far=w.maxRangeM;
        raycaster.set(camera.position,dir);
        const hits=raycaster.intersectObjects(
          [...(mp&&!coop?[]:enemyHitMeshes()),...built.colliders],false);
        // Corpses don't eat shots: first living enemy or world hit wins.
        const hit=hits.find(h=>(!h.object.userData.dummy&&!h.object.userData.brId)
          ||enemyAlive(h.object));
        const end=hit?hit.point:camera.position.clone().add(dir.multiplyScalar(Math.min(120,w.maxRangeM)));
        spawnTracer(muzzleWorld,end,resonance.onBeat?'#ffc440':w.design.glow); // per-character tracer colour
        if(hit){
          spawnSpark(hit.point,resonance.onBeat?'#ffc440':'#ff9fd2',
            w.id==='monolith-lance'?0.95:0.5);
          spawnBurst(hit.point,resonance.onBeat?'#ffc440':w.design.glow,
            enemyAlive(hit.object)?7:12);
          if(w.id==='mirror-shard-fan'){ // deranged mirror-crack echo
            spawnBurst(hit.point,'#4fe3ff',opts.reducedFlash?4:10,5.5);
            spawnSpark(hit.point,'#ffffff',0.8);}
          const monumentObj=hit.object.userData.monumentObjective as
            string|undefined;
          if(monumentObj)countObjectiveHit(monumentObj,
            (hit.object.userData.objectiveKey as string|undefined)??'',
            resonance.onBeat,player.pos.y>7);
          const destId=hit.object.userData.destructibleId as string|undefined;
          if(destId&&coopGuest()&&mp){
            // Host owns destructible state + falloff AoE; local
            // visual falls now, host broadcast confirms the prop.
            mp.sendCoop({kind:'destructible',id:destId,
              amount:w.dmg*resonance.multiplier});
            built.damageDestructible?.(destId,w.dmg*resonance.multiplier);
          }else if(destId&&built.damageDestructible){
            const res=built.damageDestructible(destId,
              w.dmg*resonance.multiplier);
            if(res?.result==='fallen'){
              if(chapterId===4)audio.wonderlandSfx('mushroom-fall',
                {x:res.x,y:1,z:res.z});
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
                if(coopGuest()&&mp)return 0; // host AoE via destructible intent below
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
                  if(player.health<=0&&!godMode())respawnPlayer()}};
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
            coopResonantNext=resonance.onBeat;
            // Chrono Loom crit spool: headshots refund the round;
            // every third crit refunds 3 more (spool rewinds).
            if(w.id==='chrono-loom'&&headshot){
              chronoCrits++;
              ammo[weaponIndex]=Math.min(w.mag,ammo[weaponIndex]!+1);
              if(chronoCrits%3===0){
                ammo[weaponIndex]=Math.min(w.mag,ammo[weaponIndex]!+3);
                toast='⏳ SPOOL REWOUND — crits refund rounds';
                toastSeq++;
              }
            }
            let killed=damageEnemy(hit.object,dmgAmt,headshot);
            if(w.id==='chrono-loom'&&!killed){
              const thread=chronoThreads.get(hit.object);
              if(thread&&match.timeMs<thread.untilMs){
                // Second hit snaps the thread: crossing damage +
                // slow, tracer sewn back to the anchor point. (Bot
                // sim owns positions, so no teleport desync.)
                chronoThreads.delete(hit.object);
                // Stitch spacing: wider stitches snap harder.
                const stitchM=thread.pos.distanceTo(hit.point);
                spawnTracer(thread.pos,hit.point,'#57e8ff');
                spawnBurst(hit.point,'#dfafff',16,5);
                audio.weaponCue('chrono-loom','rewind',hit.point);
                grenadeSlowFactor=0.65;
                grenadeSlowUntilMs=match.timeMs+900;applySlow();
                if(damageEnemy(hit.object,
                    (30+Math.min(36,stitchM*2.4))*resonance.multiplier,
                    false))killed=true;
                toast=`⏳ THREAD SNAPPED (${stitchM.toFixed(1)}m stitch) — time bites back`;
                toastSeq++;
              }else{
                chronoThreads.set(hit.object,
                  {pos:hit.point.clone(),
                   untilMs:match.timeMs+4000});
                audio.weaponCue('chrono-loom','stitch',hit.point);
              }
            }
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
      // Finite secondary with an empty reserve cannot reload.
      if(!hasUnlimitedAmmo(w)&&reserve[weaponIndex]!<=0)return;
      reloadMs=w.reloadMs;
      audio.reload(w.id);
    };
    const switchWeapon=(idx:number)=>{
      // Loadout constraint: uncarried guns cannot be equipped, period.
      if(idx===weaponIndex||!isInLoadout(loadout,idx))return;
      weaponIndex=idx; reloadMs=-1; burstQueue=[]; beamOnTargetMs=0;
      fireCooldownMs=Math.max(fireCooldownMs,220);
      weaponView.setWeapon(idx); player.weaponIndex=idx;
      audio.weaponCue(effWeapons[idx]!.id,'equip');
      if(ammo[weaponIndex]!<=0)startReload();
      emitHud();
    };

    // --- 0.17 grenades: real throwables (weapons/grenades.ts) ---
    // Carry max 2 of the equipped type; [G] throws with camera arc +
    // player-velocity inherit; pure stepGrenade() drives bounce/fuse,
    // this block renders bodies and applies booms/effects/pads.
    interface LiveGrenade{body:GrenadeBody;mesh:THREE.Group;
      fxMesh:THREE.Object3D|null;trailMs:number}
    const liveGrenades:LiveGrenade[]=[];
    interface BurnZone{pos:THREE.Vector3;radiusM:number;dps:number;
      untilMs:number;mesh:THREE.Mesh;
      /** Void Aquarium sting field: no self-damage, slows enemies. */
      sting?:boolean}
    const burnZones:BurnZone[]=[];
    const grenadeMesh=(def:GrenadeDef):THREE.Group=>{
      const g=new THREE.Group();
      const body=new THREE.MeshBasicMaterial({color:def.look.body});
      const glow=new THREE.MeshBasicMaterial({color:def.look.glow});
      const add=(geo:THREE.BufferGeometry,mat:THREE.Material,
        x=0,y=0,z=0)=>{const m=new THREE.Mesh(geo,mat);
        m.position.set(x,y,z);g.add(m);return m};
      switch(def.look.shape){
        case 'disc':{const m=add(new THREE.CylinderGeometry(0.2,0.2,0.09,18),body);
          m.rotation.x=Math.PI/2;add(new THREE.TorusGeometry(0.2,0.035,8,20),glow);break}
        case 'bell':add(new THREE.ConeGeometry(0.19,0.34,14),body);
          add(new THREE.SphereGeometry(0.07,10,8),glow,0,-0.2,0);break;
        case 'shard':{const m=add(new THREE.OctahedronGeometry(0.2),body);
          m.scale.set(0.7,1.5,0.7);add(new THREE.OctahedronGeometry(0.09),glow,0,0.16,0);break}
        case 'capsule':add(new THREE.CapsuleGeometry(0.13,0.22,4,10),body);
          add(new THREE.TorusGeometry(0.14,0.03,8,16),glow).rotation.x=Math.PI/2;break;
        case 'star':add(new THREE.IcosahedronGeometry(0.2,0),body);
          add(new THREE.IcosahedronGeometry(0.1,0),glow);break;
        case 'ring':add(new THREE.SphereGeometry(0.13,14,10),
            new THREE.MeshBasicMaterial({color:'#0a0618'}));
          add(new THREE.TorusGeometry(0.24,0.045,8,24),glow).rotation.x=1.1;break;
        case 'dart':{const m=add(new THREE.ConeGeometry(0.13,0.42,10),body);
          m.rotation.x=Math.PI/2;add(new THREE.SphereGeometry(0.06,10,8),glow,0,0,0.16);break}
        default: // orb + white X band (Dream Pop)
          add(new THREE.SphereGeometry(0.17,16,12),body);
          for(const r of[Math.PI/4,-Math.PI/4]){
            const bar=add(new THREE.BoxGeometry(0.05,0.3,0.36),glow);
            bar.rotation.x=r;}
      }
      return g;
    };
    const disposeGrenadeMesh=(o:THREE.Object3D)=>{
      scene.remove(o);
      o.traverse(x=>{if(x instanceof THREE.Mesh){
        x.geometry.dispose();
        (x.material as THREE.Material).dispose();}});};
    const explodeGrenade=(def:GrenadeDef,at:THREE.Vector3,
        boomIndex:number)=>{
      audio.explosion(at); audio.grenadeBoom(def.id,at);
      spawnBurst(at,def.look.glow,opts.reducedFlash?12:26,7);
      spawnSpark(at,def.look.body,opts.reducedFlash?0.9:1.7);
      let anyHit=false,anyKill=false;
      for(const pos of enemyPositions()){
        const chest=pos.clone().add(new THREE.Vector3(0,1,0));
        const dist=chest.distanceTo(at);
        if(dist>def.radiusM)continue;
        if(losBlocked(at,chest))continue; // cover really protects
        const mesh=enemyHitMeshes().find(m=>enemyAlive(m)&&
          m.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2.2);
        if(!mesh)continue;
        anyHit=true;
        if(damageEnemy(mesh,grenadeDamageAt(def,dist,boomIndex),false)){
          anyKill=true;campaignKills++;audio.kill();}
      }
      // AoE cracks barrels/crystals/cover like a rocket hit would.
      for(const d of built.destructibles??[]){
        if(d.fallen)continue;
        const dist=Math.hypot(d.x-at.x,d.z-at.z);
        if(dist<=def.radiusM)
          built.damageDestructible?.(d.id,grenadeDamageAt(def,dist,boomIndex));
      }
      // Self-blast: reduced, with a knockback hop (rocket-jump lite).
      const pd=Math.hypot(player.pos.x-at.x,player.pos.y+1-at.y,
        player.pos.z-at.z);
      if(pd<def.radiusM&&!player.dead){
        const dmg=grenadeDamageAt(def,pd,boomIndex)*def.selfDmgMul;
        if(dmg>0.5){
          const ab=Math.min(player.shield,dmg);
          player.shield-=ab;player.health-=dmg-ab;
          hud.hurtSeq++;lastHurtMs=match.timeMs;
          const k=(1-pd/def.radiusM)*6.5;
          const dx=player.pos.x-at.x,dz=player.pos.z-at.z;
          const dl=Math.hypot(dx,dz)||1;
          if(!godMode()){player.vel.x+=dx/dl*k;player.vel.z+=dz/dl*k;
            player.vel.y=Math.max(player.vel.y,k*0.55);
            player.grounded=false;}
          if(player.health<=0&&!godMode())respawnPlayer();
        }
      }
      if(def.slow&&anyHit){ // freeze: radius-gated global slow
        grenadeSlowFactor=def.slow.factor;
        grenadeSlowUntilMs=match.timeMs+def.slow.durationMs;
        applySlow();
        toast='❄ BRAINFREEZE — they are crawling';toastSeq++;
      }
      if(def.burn){ // ember zone denies the floor for a few seconds
        const gy=groundFn(at.x,at.z,at.y+1);
        const mesh=new THREE.Mesh(
          new THREE.CircleGeometry(def.burn.radiusM,26),
          new THREE.MeshBasicMaterial({color:def.look.body,
            transparent:true,opacity:0.4,depthWrite:false}));
        mesh.rotation.x=-Math.PI/2;mesh.position.set(at.x,gy+0.06,at.z);
        scene.add(mesh);
        burnZones.push({pos:new THREE.Vector3(at.x,gy,at.z),
          radiusM:def.burn.radiusM,dps:def.burn.dps,
          untilMs:match.timeMs+def.burn.durationMs,mesh});
      }
      if(anyHit){audio.hit();hud.hitSeq++;hud.hitKill=anyKill;
        hud.hitResonance=false;hud.hitHeadshot=false;
        hud.kills=isCampaign?campaignKills:br?brKills:dummies.kills;}
      emitHud();
    };
    const spawnLiveGrenade=(def:GrenadeDef,pos:THREE.Vector3,
        vel:{x:number;y:number;z:number},bomblet=false)=>{
      const mesh=grenadeMesh(def);
      mesh.position.copy(pos);scene.add(mesh);
      liveGrenades.push({body:makeGrenadeBody(def,
        {x:pos.x,y:pos.y,z:pos.z},vel,bomblet),mesh,fxMesh:null,
        trailMs:0});
    };
    const throwGrenade=()=>{
      if(mp&&!coop){ // arena: not in the wire protocol — never fake it
        if(!mpGrenadeToastShown){mpGrenadeToastShown=true;
          toast='GRENADES OFFLINE IN PRIVATE ROOM — not synced yet';
          toastSeq++;emitHud();}
        return;}
      if(player.dead||grenadeCooldownMs>0)return;
      const next=tryThrow(grenadeCarry);
      if(!next){
        toast=`NO ${grenadeById(grenadeCarry.typeId).name} LEFT — grenade pads refill [G]`;
        toastSeq++;audio.hit();emitHud();return;}
      grenadeCarry=mila?{...next,count:GRENADE_CARRY_MAX}:next;
      grenadeCooldownMs=450;
      const def=grenadeById(grenadeCarry.typeId);
      const dir=new THREE.Vector3(0,0,-1)
        .applyQuaternion(camera.quaternion);
      const from=camera.position.clone().addScaledVector(dir,0.55);
      audio.grenadeThrow(def.id);
      spawnLiveGrenade(def,from,throwVelocity(
        {x:dir.x,y:dir.y,z:dir.z},def,player.vel));
      playerAvatar.fire();weaponView.kick(0.7);
      emitHud();
    };
    const updateGrenades=(dt:number)=>{
      grenadeCooldownMs=Math.max(0,grenadeCooldownMs-dt*1000);
      for(let i=liveGrenades.length-1;i>=0;i--){
        const lg=liveGrenades[i]!,def=lg.body.def;
        // Seeker target: nearest living enemy chest in range.
        let seekTarget:{x:number;y:number;z:number}|null=null;
        if(def.behavior==='seeker'&&def.seek){
          let best=def.seek.rangeM;
          for(const pos of enemyPositions()){
            const d=Math.hypot(pos.x-lg.body.pos.x,
              pos.y+1-lg.body.pos.y,pos.z-lg.body.pos.z);
            if(d<best){best=d;seekTarget={x:pos.x,y:pos.y+1,z:pos.z};}}
        }
        const events=stepGrenade(lg.body,dt,{
          groundY:(x,z)=>groundFn(x,z,lg.body.pos.y+1.5),
          solids:solids(),seekTarget});
        lg.mesh.position.set(lg.body.pos.x,lg.body.pos.y,lg.body.pos.z);
        lg.mesh.rotation.x+=dt*9;lg.mesh.rotation.z+=dt*7;
        lg.trailMs-=dt*1000;
        if(lg.trailMs<=0&&lg.body.phase==='flying'){
          lg.trailMs=def.behavior==='seeker'?70:110;
          spawnSpark(lg.mesh.position.clone(),def.look.glow,0.32);}
        // Deployed gravity well drags enemies (+ the player, weakly).
        if(lg.body.phase==='deployed'&&def.behavior==='gravity'
            &&def.pull){
          dummies.pullToward(lg.body.pos,def.pull.radiusM,
            def.pull.strengthMps,dt);
          br?.pullToward(lg.body.pos,def.pull.radiusM,
            def.pull.strengthMps,dt);
          const dx=lg.body.pos.x-player.pos.x,
            dz=lg.body.pos.z-player.pos.z;
          const dist=Math.hypot(dx,dz);
          if(dist>1.2&&dist<def.pull.radiusM&&!player.dead){
            player.vel.x+=dx/dist*2.4*dt*3;
            player.vel.z+=dz/dist*2.4*dt*3;}
          if(lg.fxMesh){lg.fxMesh.rotation.z+=dt*3.4;
            const sc=1+Math.sin(match.timeMs/90)*0.08;
            lg.fxMesh.scale.set(sc,sc,1);}
        }
        if(lg.body.phase==='deployed'&&def.behavior==='decoy'
            &&lg.fxMesh){
          lg.fxMesh.rotation.y+=dt*1.6;
          lg.fxMesh.position.y=lg.body.pos.y+1.05
            +Math.sin(match.timeMs/160)*0.09; // inflatable wobble
        }
        for(const ev of events){
          const at=new THREE.Vector3(ev.pos.x,ev.pos.y,ev.pos.z);
          if(ev.type==='bounce'){
            spawnSpark(at,def.look.glow,0.4);
          }else if(ev.type==='boom'){
            explodeGrenade(def,at,ev.boomIndex);
            if(def.behavior==='decoy'&&decoyOwner==='grenade'){
              decoyOwner='';dummies.setDecoy(null);br?.setDecoy(null);}
            if(lg.fxMesh){disposeGrenadeMesh(lg.fxMesh);lg.fxMesh=null;}
          }else if(ev.type==='deploy'){
            if(def.behavior==='decoy'){
              const holo=new THREE.Group();
              const mat=new THREE.MeshBasicMaterial({color:def.look.body,
                transparent:true,opacity:0.62});
              const torso=new THREE.Mesh(
                new THREE.CapsuleGeometry(0.42,1.05,4,10),mat);
              holo.add(torso);
              for(const r of[Math.PI/4,-Math.PI/4]){
                const bar=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.62,0.05),
                  new THREE.MeshBasicMaterial({color:def.look.glow,
                    transparent:true,opacity:0.9}));
                bar.rotation.z=r;bar.position.set(0,0.25,0.44);
                holo.add(bar);}
              holo.position.set(ev.pos.x,ev.pos.y+1.05,ev.pos.z);
              scene.add(holo);lg.fxMesh=holo;
              decoyOwner='grenade';
              dummies.setDecoy(holo.position.clone());
              br?.setDecoy(holo.position.clone());
              toast='🎈 HYPE DECOY UP — they are shooting the inflatable';
              toastSeq++;audio.ability();emitHud();
            }else{ // gravity well visual: flat violet ring
              const ring=new THREE.Mesh(
                new THREE.RingGeometry(def.pull!.radiusM*0.82,
                  def.pull!.radiusM,40),
                new THREE.MeshBasicMaterial({color:def.look.glow,
                  transparent:true,opacity:0.35,side:THREE.DoubleSide,
                  depthWrite:false}));
              ring.rotation.x=-Math.PI/2;
              ring.position.set(ev.pos.x,
                groundFn(ev.pos.x,ev.pos.z,ev.pos.y+1)+0.08,ev.pos.z);
              scene.add(ring);lg.fxMesh=ring;
              audio.ability();
            }
          }else if(ev.type==='split'){
            audio.explosion(at);
            spawnBurst(at,def.look.glow,18,5);
            const bDef=clusterBombletDef(def);
            for(const vel of bombletVelocities(def.maxBooms??6,
                Math.random))
              spawnLiveGrenade(bDef,at,vel,true);
          }
        }
        if(lg.body.phase==='done'){
          disposeGrenadeMesh(lg.mesh);
          if(lg.fxMesh)disposeGrenadeMesh(lg.fxMesh);
          liveGrenades.splice(i,1);
        }
      }
      // Ember burn zones: tick damage, then fade out.
      for(let i=burnZones.length-1;i>=0;i--){
        const z=burnZones[i]!;
        const left=z.untilMs-match.timeMs;
        (z.mesh.material as THREE.MeshBasicMaterial).opacity=
          Math.max(0,Math.min(0.4,left/900*0.4));
        if(left<=0){disposeGrenadeMesh(z.mesh);
          burnZones.splice(i,1);continue;}
        if(z.sting)dummies.pullAt(z.pos.x,z.pos.z,z.radiusM+1.5,2.6,dt);
        for(const pos of enemyPositions()){
          if(Math.hypot(pos.x-z.pos.x,pos.z-z.pos.z)>z.radiusM)continue;
          const mesh=enemyHitMeshes().find(m=>enemyAlive(m)&&
            m.getWorldPosition(new THREE.Vector3()).distanceTo(pos)<2.2);
          if(mesh&&damageEnemy(mesh,z.dps*dt,false)){
            campaignKills++;audio.kill();}
          if(z.sting&&mesh){grenadeSlowFactor=0.75;
            grenadeSlowUntilMs=match.timeMs+300;applySlow();}
        }
        if(!z.sting&&!player.dead&&Math.hypot(player.pos.x-z.pos.x,
            player.pos.z-z.pos.z)<=z.radiusM
            &&Math.abs(player.pos.y-z.pos.y)<2){
          const dmg=z.dps*0.5*dt;
          const ab=Math.min(player.shield,dmg);
          player.shield-=ab;player.health-=dmg-ab;
          lastHurtMs=match.timeMs;
          if(player.health<=0&&!godMode())respawnPlayer();
        }
        if(Math.random()<dt*14)spawnSpark(z.pos.clone().add(
          new THREE.Vector3((Math.random()-0.5)*z.radiusM*1.4,0.4,
            (Math.random()-0.5)*z.radiusM*1.4)),'#ffb37a',0.4);
      }
    };
    // --- grenade / ammo / cache pads (Game-owned fallback placement;
    // maps may also place 'grenade'/'grenade-cache' pickups, honoured
    // in the collectPickups block below) ---
    interface GrenadePad{kind:'grenade'|'ammo'|'cache';
      grenadeId?:string;mesh:THREE.Group;pos:THREE.Vector3;
      respawnAtMs:number;toastAtMs:number}
    const grenadePads:GrenadePad[]=[];
    const cacheGrenadeId=isCampaign
      ?(GRENADES.find(g=>g.findChapter===chapterId)?.id??'stalker-spark')
      :'stalker-spark';
    const makePad=(kind:GrenadePad['kind'],
        grenadeId?:string):GrenadePad=>{
      const def=grenadeId?grenadeById(grenadeId):null;
      const color=kind==='ammo'?'#78ffaa':def!.look.body;
      const mesh=new THREE.Group();
      const ring=new THREE.Mesh(new THREE.TorusGeometry(0.85,0.07,8,26),
        new THREE.MeshBasicMaterial({color}));
      ring.rotation.x=Math.PI/2;ring.position.y=0.12;mesh.add(ring);
      const icon=kind==='ammo'
        ?(()=>{const g=new THREE.Group();
            for(const dx of[-0.22,0,0.22]){
              const cell=new THREE.Mesh(
                new THREE.CapsuleGeometry(0.11,0.3,4,8),
                new THREE.MeshBasicMaterial({color}));
              cell.position.x=dx;g.add(cell);}return g})()
        :grenadeMesh(def!);
      icon.position.y=1.05;icon.scale.setScalar(kind==='cache'?1.7:1.25);
      mesh.add(icon);mesh.userData.icon=icon;
      scene.add(mesh);
      const pad:GrenadePad={kind,grenadeId,mesh,
        pos:new THREE.Vector3(),respawnAtMs:0,toastAtMs:0};
      grenadePads.push(pad);return pad;
    };
    /** Find a clear spot near an anchor (not inside a solid, ground
     *  within reach) so pads never spawn embedded in a wall. */
    const padSpot=(ax:number,az:number,ay:number,
        preferAngle:number):THREE.Vector3=>{
      for(const r of[3.4,4.6,2.4,6]){
        for(let i=0;i<8;i++){
          const a=preferAngle+i*Math.PI/4;
          const x=ax+Math.cos(a)*r,z=az+Math.sin(a)*r;
          const y=groundFn(x,z,ay+2.5);
          if(Math.abs(y-ay)>2.6)continue;
          if(circleBlocked({x,z},0.7,y,solids()))continue;
          return new THREE.Vector3(x,y,z);
        }
      }
      return new THREE.Vector3(ax,groundFn(ax,az,ay+2.5),az);
    };
    const placePad=(pad:GrenadePad,at:THREE.Vector3)=>{
      pad.pos.copy(at);pad.mesh.position.copy(at);
      pad.respawnAtMs=0;pad.mesh.visible=true;};
    const checkpointGrenadePad=makePad('grenade',grenadeCarry.typeId);
    const checkpointAmmoPad=makePad('ammo');
    const cachePad=makePad('cache',cacheGrenadeId);
    const arenaGrenadePadB=makePad('grenade',grenadeCarry.typeId);
    const layoutPads=(anchor:{x:number;y:number;z:number})=>{
      if(mp&&!coop){for(const p of grenadePads)p.mesh.visible=false;return}
      if(isCampaign){
        placePad(checkpointGrenadePad,
          padSpot(anchor.x,anchor.z,anchor.y,Math.PI*0.75));
        placePad(checkpointAmmoPad,
          padSpot(anchor.x,anchor.z,anchor.y,-Math.PI*0.75));
        arenaGrenadePadB.mesh.visible=false;
      }else{ // arena / BR / practice: contested centre cache + flank pads
        placePad(checkpointGrenadePad,padSpot(15,0,0,0));
        placePad(arenaGrenadePadB,padSpot(-15,0,0,Math.PI));
        placePad(checkpointAmmoPad,padSpot(0,17,0,Math.PI/2));
      }
    };
    // Cache stays where it was first placed (chapter start / arena
    // centre) so it can be backtracked to; respawns after 60s.
    if(!mp||coop)placePad(cachePad,isCampaign
      ?padSpot(checkpoint.x,checkpoint.z,checkpoint.y,Math.PI)
      :padSpot(0,-6,0,-Math.PI/2));
    else cachePad.mesh.visible=false;
    layoutPads(checkpoint);
    const restockAtCheckpoint=()=>{
      // Halo rule: a fresh section tops you up, never past max.
      if(grenadeCarry.count<GRENADE_CARRY_MAX)
        grenadeCarry={...grenadeCarry,count:grenadeCarry.count+1};
      const secIdx=carried[1],sec=effWeapons[secIdx]!;
      reserve[secIdx]=Math.max(reserve[secIdx]!,
        startReserveFor(sec)??0);
    };
    onSectionEnter=(cp)=>{layoutPads(cp);restockAtCheckpoint();};
    const collectGrenadePad=(pad:GrenadePad)=>{
      const now=match.timeMs;
      if(pad.kind==='grenade'){
        const next=tryGrenadePickup(grenadeCarry);
        if(!next){
          if(now>pad.toastAtMs){pad.toastAtMs=now+4000;
            toast=`GRENADES FULL (${GRENADE_CARRY_MAX}/${GRENADE_CARRY_MAX})`;
            toastSeq++;emitHud();}
          return;}
        grenadeCarry=next;pad.respawnAtMs=now+30000;
        toast=`✦ +1 ${grenadeById(grenadeCarry.typeId).name} (${grenadeCarry.count}/${GRENADE_CARRY_MAX}) [G]`;
      }else if(pad.kind==='cache'){
        grenadeCarry=cacheCarry(pad.grenadeId!);
        pad.respawnAtMs=now+60000;
        opts.onGrenadeFound?.(grenadeCarry.typeId);
        toast=`✦ CACHE — ${grenadeById(grenadeCarry.typeId).name} EQUIPPED (${GRENADE_CARRY_MAX}/${GRENADE_CARRY_MAX}) [G]`;
      }else{ // ammo pad feeds the SECONDARY reserve
        const secIdx=carried[1],sec=effWeapons[secIdx]!;
        const got=applyAmmoPickup(reserve[secIdx]!,sec);
        if(got.taken<=0){
          if(now>pad.toastAtMs){pad.toastAtMs=now+4000;
            toast=`${sec.name} RESERVE FULL`;toastSeq++;emitHud();}
          return;}
        reserve[secIdx]=got.reserve;pad.respawnAtMs=now+25000;
        toast=`✦ AMMO +${got.taken} ${sec.name} RESERVE (${got.reserve})`;
        if(weaponIndex===secIdx&&ammo[weaponIndex]!<=0)startReload();
      }
      pad.mesh.visible=false;
      toastSeq++;audio.checkpoint();emitHud();
    };
    const updateGrenadePads=(dt:number)=>{
      if((mp&&!coop)||player.dead||this.overlay)return;
      for(const pad of grenadePads){
        if(pad.respawnAtMs>0){
          if(match.timeMs>=pad.respawnAtMs){
            pad.respawnAtMs=0;pad.mesh.visible=true;}
          else continue;
        }
        if(!pad.mesh.visible)continue;
        const icon=pad.mesh.userData.icon as THREE.Object3D;
        icon.rotation.y+=dt*2.2;
        icon.position.y=1.05+Math.sin(match.timeMs/380
          +pad.pos.x)*0.14;
        if(Math.hypot(player.pos.x-pad.pos.x,
            player.pos.z-pad.pos.z)<1.7
            &&Math.abs(player.pos.y-pad.pos.y)<2.3)
          collectGrenadePad(pad);
      }
    };
    /** Death refill (campaign/practice): full grenades, reserve back
     *  to at least its starting level. BR/MP never call this. */
    const refillOnRespawn=()=>{
      grenadeCarry=freshCarry(grenadeCarry.typeId);
      const secIdx=carried[1];
      reserve[secIdx]=Math.max(reserve[secIdx]!,
        startReserveFor(effWeapons[secIdx]!)??0);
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
            echoMesh.visible=true;echoMs=3000;decoyOwner='ability';
            dummies.setDecoy(echoMesh.position.clone());
            br?.setDecoy(echoMesh.position.clone());
            spawnSpark(eye,'#4fe3ff',2.6);
            let dist=cast.ability.amount;
            while(dist>1&&losBlocked(player.pos,
              {x:player.pos.x+fwd.x*dist,y:player.pos.y+1,
               z:player.pos.z+fwd.z*dist}))dist-=1;
            // 0.18.2 audit: at dist=1 the old code blinked anyway,
            // straight through divider gates/castle walls.
            if(losBlocked(player.pos,
              {x:player.pos.x+fwd.x*dist,y:player.pos.y+1,
               z:player.pos.z+fwd.z*dist}))dist=0;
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
            decoyOwner='ability';
            dummies.setDecoy(echoMesh.position.clone());
            br?.setDecoy(echoMesh.position.clone());
            dilateMs=cast.ability.amount;
            abilitySlowFactor=cast.ability.radius??0.55;applySlow();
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
      audio.catchphrase(opts.operatorId,'ability');
      // 0.24.17 Chris v0.05: Mic Drop (beat-blast) plays the kit's
      // Music_Overdrive clip. Code_Deploy has no ability hook yet
      // (no deploy/code power in the roster) — clip ships in the GLB,
      // unwired, noted in docs/MODELS-0.24.17.md.
      if(opts.operatorId==='chris'&&ability.kind==='beat-blast')
        playerAvatar.playClip('Music_Overdrive');
      if(mila){tossMilaPlush();
        playerAvatar.playClip('giggle_shockwave');
        playerAvatar.setExpression('laugh',2);
        audio.milaVoice(milaVoiceLine('mini-maximum').src,2);}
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
        case 'slow': dilateMs=ability.durationMs;abilitySlowFactor=ability.amount;applySlow();break;
        case 'decoy':
          echoMs=ability.durationMs;
          echoMesh.position.set(player.pos.x,player.pos.y+1.05,player.pos.z);
          echoMesh.visible=true;decoyOwner='ability';
          dummies.setDecoy(echoMesh.position.clone());br?.setDecoy(echoMesh.position.clone());break;
        case 'matter':
          player.matter=MATTER_MAX;player.shield=Math.min(100,player.shield+40);break;
      }
      toast=`${ability.name.toUpperCase()}!`;toastSeq++;emitHud();
    };
    // --- MILA PLUSH TRIO (0.24.22): exactly 3 autonomous plushies ---
    let plushies:PlushState[]=[];
    const plushMeshes=new Map<string,THREE.Group>();
    let plushTossedOnce=false;
    const plushFallback=(id:string)=>{
      const g=new THREE.Group();
      const color=id==='pink-cat-x-eye'?'#ff8fc7'
        :id==='cute-bear'?'#b07a4a':'#17141c';
      const body=new THREE.Mesh(new THREE.SphereGeometry(0.3,18,14),
        new THREE.MeshStandardMaterial({color,roughness:0.9}));
      body.position.y=0.3;body.castShadow=true;g.add(body);
      const trim=new THREE.Mesh(new THREE.TorusGeometry(0.16,0.045,8,20),
        new THREE.MeshBasicMaterial({color:'#ff2d95'}));
      trim.position.set(0,0.42,0.24);g.add(trim);
      return g;
    };
    const tossMilaPlush=()=>{
      if(!mila)return;
      for(const m of plushMeshes.values())scene.remove(m);
      plushMeshes.clear();
      plushies=tossPlush(player.pos,player.yaw,player.pitch);
      for(const p of plushies){
        const holder=new THREE.Group();
        holder.add(plushFallback(p.id));
        holder.position.set(p.x,p.y,p.z);
        scene.add(holder);plushMeshes.set(p.id,holder);
        void assets.loadProp(PLUSH_MODEL_IDS[p.id]).then(loaded=>{
          if(loaded.source!=='glb'||plushMeshes.get(p.id)!==holder)return;
          holder.clear();
          const glb=loaded.group;glb.scale.setScalar(2.3);
          glb.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true});
          holder.add(glb);
        }).catch(()=>{/* fallback plush stays */});
      }
      toast='💗 PLUSH TRIO — they hunt on their own!';
      toastSeq++;emitHud();
    };
    const updateMilaPlush=(dt:number)=>{
      if(!mila)return;
      if(!plushTossedOnce&&this.mode==='play'&&!this.overlay){
        plushTossedOnce=true;tossMilaPlush();
        audio.milaVoice(milaVoiceLine('again-again').src,1.4);
        playerAvatar.setExpression('happy_grin',2);
      }
      if(!plushies.length)return;
      const meshes=enemyHitMeshes();
      const foes=meshes.map(m=>{
        const v=m.getWorldPosition(new THREE.Vector3());
        return{x:v.x,y:v.y,z:v.z,alive:enemyAlive(m)};});
      const events=stepPlush(plushies,foes,dt,
        (x,z)=>groundFn(x,z,player.pos.y+3));
      for(const ev of events){
        if(ev.type==='bonk'){
          const mesh=meshes[ev.foeIndex];
          if(mesh&&enemyAlive(mesh)){
            const pool=br?200:dummies.poolOf(mesh);
            if(damageEnemy(mesh,plushBonkAmount(pool),false,true)){
              campaignKills++;audio.kill();
              playerAvatar.setExpression('giggling',1.6);
            }
            const p=plushies.find(q=>q.id===ev.id);
            if(p)spawnBurst(new THREE.Vector3(p.x,p.y+0.5,p.z),
              '#ff8fc7',8,3);
            audio.hit();
          }
        }else if(ev.type==='landed'){
          const p=plushies.find(q=>q.id===ev.id);
          if(p)spawnSpark(new THREE.Vector3(p.x,p.y+0.4,p.z),'#ff2d95',1.2);
        }
      }
      // Aggro: enemies chase the nearest living plush, not Mila.
      const alivePlush=plushies.filter(p=>p.alive&&!p.airborne);
      if(alivePlush.length){
        const p=alivePlush[0]!;
        dummies.setDecoy(new THREE.Vector3(p.x,p.y+0.4,p.z));
        br?.setDecoy(new THREE.Vector3(p.x,p.y+0.4,p.z));
      }
      for(const p of plushies){
        const holder=plushMeshes.get(p.id);if(!holder)continue;
        holder.visible=p.alive;
        const hop=p.airborne?0:Math.abs(Math.sin(p.hopPhase))*0.22;
        holder.position.set(p.x,p.y+hop,p.z);
        if(p.airborne)holder.rotation.x+=dt*7;
        else{
          holder.rotation.x=0;
          const foe=foes[p.targetIndex];
          if(foe)holder.rotation.y=Math.atan2(foe.x-p.x,foe.z-p.z);
        }
      }
      if(plushies.every(p=>!p.alive))plushies=[];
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
    let lastAdaptiveCheck=-9,lastEngagedAt=-99;
    let lastRustleAt=-9; // 0.24.25 Tree Path edge cue throttle
    const menuCamPos=new THREE.Vector3(0,9.5,30);
    const menuLook=new THREE.Vector3(0,4.6,0);

    const respawnPlayer=()=>{
      if(coopGuest()){
        // Guest death: back to shared checkpoint, section does NOT
        // reset (host keeps the run alive for the party).
        deaths++;hud.deaths=deaths;refillOnRespawn();
        player.health=100;player.shield=100;player.vel={x:0,y:0,z:0};
        player.pos={x:checkpoint.x+1.6,y:checkpoint.y,z:checkpoint.z};
        player.pos.y=groundFn(player.pos.x,player.pos.z,player.pos.y+2);
        coopTeleportNext=true;
        toast='DOWN — BACK TO CHECKPOINT (party holds the section)';
        toastSeq++;emitHud();return;
      }
      if(mp&&!coop){ // server respawns in 3s; snapshot teleports us back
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
        refillOnRespawn();
        player.health=100;player.shield=100;player.vel={x:0,y:0,z:0};
        // Reset FIRST: resetSection re-enters phase 0, so respawn
        // must use the section checkpoint it emits — the old order
        // respawned at the dead phase's checkpoint (e.g. inside the
        // castle) with the director back on drawbridge (0.18.2).
        applyDirector(director.resetSection());
        player.pos={...checkpoint};
        player.pos.y=groundFn(player.pos.x,player.pos.z,player.pos.y+2);
        player.pitch=0;
        const sec=director.section;
        player.yaw=yawToward(sec.waypoint.x-player.pos.x,
          sec.waypoint.z-player.pos.z);
        toast='DOWN — BACK TO CHECKPOINT';toastSeq++;
        emitHud(); return;
      }
      refillOnRespawn();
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
      if(coop&&coopHost&&mp)mp.sendCoop({kind:'finish',chapterId});
      toast=`${chapter.title.toUpperCase()} COMPLETE`;toastSeq++;
      audio.checkpoint();emitHud();
      if(!finishFired){finishFired=true;
        opts.onCampaignComplete?.({demo:demoWasUsed,chapter:chapter.id,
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
          weaves:0,bossKills,kills:campaignKills});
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
          opts.onCampaignComplete?.({demo:demoWasUsed,chapter:chapter.id,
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

    // --- 3D objective arrow + destination marker (hudNav physics) ---
    // Arrow floats ahead/above the player pointing at the waypoint;
    // ring + beam mark the destination itself. Both hide within 6m,
    // in menus/cinematics, and after finish. depthTest off so the
    // nav aid reads through walls; scene-lifetime, no disposal.
    const navArrow=new THREE.Group();
    navArrow.rotation.order='YXZ';
    const arrowShaftGeo=new THREE.CylinderGeometry(0.07,0.07,0.62,10);
    arrowShaftGeo.rotateX(Math.PI/2); // cylinder Y axis -> Z
    const arrowShaft=new THREE.Mesh(arrowShaftGeo,
      new THREE.MeshStandardMaterial({color:'#ff2d95',
        emissive:'#ff2d95',emissiveIntensity:1.6,transparent:true,
        opacity:0.92,depthTest:false}));
    arrowShaft.position.z=0.18; arrowShaft.renderOrder=50;
    const arrowHeadGeo=new THREE.ConeGeometry(0.21,0.5,14);
    arrowHeadGeo.rotateX(-Math.PI/2); // cone +Y tip -> -Z (forward)
    const arrowHead=new THREE.Mesh(arrowHeadGeo,
      new THREE.MeshStandardMaterial({color:'#ffc440',
        emissive:'#ffc440',emissiveIntensity:1.8,transparent:true,
        opacity:0.95,depthTest:false}));
    arrowHead.position.z=-0.38; arrowHead.renderOrder=50;
    navArrow.add(arrowShaft,arrowHead);
    navArrow.visible=false; scene.add(navArrow);
    const navMarker=new THREE.Group();
    const navRingGeo=new THREE.TorusGeometry(1.6,0.09,10,40);
    navRingGeo.rotateX(Math.PI/2); // lie flat on the ground plane
    const navRing=new THREE.Mesh(navRingGeo,
      new THREE.MeshStandardMaterial({color:'#ffc440',
        emissive:'#ffc440',emissiveIntensity:1.7,transparent:true,
        opacity:0.9,depthTest:false}));
    navRing.position.y=0.25; navRing.renderOrder=49;
    const navBeamMat=new THREE.MeshBasicMaterial({color:'#ff2d95',
      transparent:true,opacity:0.16,side:THREE.DoubleSide,
      depthWrite:false,depthTest:false,
      blending:THREE.AdditiveBlending});
    const navBeam=new THREE.Mesh(
      new THREE.CylinderGeometry(0.55,0.55,16,20,1,true),navBeamMat);
    navBeam.position.y=8; navBeam.renderOrder=49;
    navMarker.add(navRing,navBeam);
    navMarker.visible=false; scene.add(navMarker);
    let arrowState:ArrowState=createArrowState(0,0,0,0);
    let navArrowWasVisible=false;
    const navAnchor={x:0,y:0,z:0}; // reused, no per-frame allocation
    const updateNavArrow=(dt:number)=>{
      const wp=currentWaypoint();
      const dist=wp?Math.hypot(wp.x-player.pos.x,wp.z-player.pos.z):0;
      const show=!!wp&&this.mode==='play'&&!this.overlay
        &&!cine.active&&dist>6;
      navArrow.visible=show; navMarker.visible=show;
      if(!show||!wp){navArrowWasVisible=false;return}
      // Anchor ~2.6m ahead of the player, ~2.3m above their feet.
      navAnchor.x=player.pos.x-Math.sin(player.yaw)*2.6;
      navAnchor.y=player.pos.y+2.3;
      navAnchor.z=player.pos.z-Math.cos(player.yaw)*2.6;
      const targetYaw=arrowTargetYaw(wp.x-player.pos.x,
        wp.z-player.pos.z);
      if(!navArrowWasVisible){ // snap on (re)appear, no swoop-in
        arrowState=createArrowState(navAnchor.x,navAnchor.y,
          navAnchor.z,targetYaw);
        navArrowWasVisible=true;
      }
      arrowState=stepArrowPhysics(arrowState,{dt,anchor:navAnchor,
        targetYaw,timeSec:elapsed,beatPhase:(match.timeMs%500)/500,
        reducedMotion:opts.reducedMotion});
      navArrow.position.set(arrowState.x,
        arrowState.y+arrowState.bob,arrowState.z);
      // roll>0 banks right; THREE +z rotation banks left on screen.
      navArrow.rotation.set(0,arrowState.yaw,-arrowState.roll);
      navArrow.scale.setScalar(arrowState.scale);
      navMarker.position.set(wp.x,wp.y,wp.z);
      const ringPulse=opts.reducedMotion?1
        :1+Math.sin(elapsed*4)*0.12;
      navRing.scale.set(ringPulse,1,ringPulse);
      navRing.rotation.y=elapsed*0.8;
      navBeamMat.opacity=opts.reducedMotion?0.16
        :0.13+0.06*(0.5+0.5*Math.sin(elapsed*4));
    };

    // --- DEMO pilot frame: build live input, apply like real input ---
    const demoStep=()=>{
      const wp=currentWaypoint()
        ??{x:0,y:player.pos.y,z:br?0:-20};
      const sec=director?.section,phase=director?.monumentPhase;
      const kind=(phase?.kind??sec?.kind
        ??(br?'br':isPractice?'practice':'clear')) as DemoObjectiveKind;
      const radius=phase?.waypoint.radius??sec?.waypoint.radius??6;
      const bell=phase?.id==='bell-chamber';
      const eye={x:player.pos.x,y:player.pos.y+1.62,z:player.pos.z};
      const enemies=enemyHitMeshes().map(m=>{
        const v=m.getWorldPosition(new THREE.Vector3());
        return{x:v.x,y:v.y,z:v.z,alive:enemyAlive(m),
          boss:!!(m.userData.dummy as {boss?:boolean}|undefined)?.boss,
          los:!losBlocked(eye,{x:v.x,y:v.y+1.1,z:v.z})};});
      const w=effWeapons[weaponIndex]!;
      const out=pilot.step({
        dtSec:STEP_MS/1000,pos:{...player.pos},yaw:player.yaw,
        pitch:player.pitch,grounded:player.grounded,
        waypoint:{...wp,radius},objectiveKind:kind,
        route:linear?.route??[],enemies,
        pickups:shardMeshes.filter(m=>m.visible)
          .map(m=>({x:m.position.x,y:m.position.y,z:m.position.z})),
        shootTarget:bell?wp:null,shootOnBeatOnly:bell,
        onBeat:resonanceAt(match.timeMs).onBeat,
        ammo:ammo[weaponIndex]!,mag:w.mag,
        weaponRangeM:Math.min(w.maxRangeM,46),
        grenades:grenadeCarry.count,
        abilityReady:abilityCooldownMs<=0,
        goalKey:`${chapterId}:${director?.sectionIndex??0}:`+
          `${director?.monumentPhaseIndex??0}:${kind}`});
      demoAction=out.action;
      for(const line of out.log){
        console.info(line);
        toast=`▶ ${line}`;toastSeq++;
      }
      if(out.teleportTo){
        player.pos={x:out.teleportTo.x,
          y:groundFn(out.teleportTo.x,out.teleportTo.z,
            out.teleportTo.y+3),
          z:out.teleportTo.z};
        player.vel={x:0,y:0,z:0};
      }
      return out;
    };
    let frameAvg=16,qualityTier=initialQualityTier(typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches,navigator.hardwareConcurrency||8,(navigator as {deviceMemory?:number}).deviceMemory||8),qualityMs=0;post.setTier(qualityTier);
    const loop=(now:number)=>{
      this.raf=requestAnimationFrame(loop);
      const rawFrameMs=Math.min(100,now-this.last); this.last=now;
      // DEMO speed 1x/2x/4x: scale the whole frame clock (sim steps,
      // enemies, timers) — capped acc below prevents spiral-of-death.
      const frameMs=rawFrameMs*(demoActive()?demoSpeed:1);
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
      updateNavArrow(dt); // self-hides in menu/cinematic/finished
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
          if(cine.current?.kind==='castle-dialogue'&&
            cine.line()?.line.includes('A guest'))
            audio.queenVoice('intro',{force:true});
        }
        post.render(scene,camera);
        return;
      }
      playerAvatar.group.visible=demoActive()&&demoCamera==='cinematic';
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
      // Adaptive level music (0.23): Wonderland battle/calm crossfade
      // by combat state; BR on Wonderland = battle the whole match.
      // Generic via LEVEL_MUSIC — future levels just add tracks.
      if((isCampaign&&chapterId===4)||world.id==='wonderland'){
        if(elapsed-lastAdaptiveCheck>0.5){
          lastAdaptiveCheck=elapsed;
          let nearest=Infinity;
          for(const ep of dummies.positions()){
            const d=Math.hypot(ep.x-player.pos.x,ep.z-player.pos.z);
            if(d<nearest)nearest=d;
          }
          const engaged=br?true:dummies.aliveCount>0&&nearest<30;
          if(engaged)lastEngagedAt=elapsed;
          const state=adaptiveMusicState({br:!!br,
            boss:!!dummies.bossPosition(),
            aliveEnemies:dummies.aliveCount,nearestEnemyM:nearest,
            quietMs:(elapsed-lastEngagedAt)*1000});
          audio.setAdaptiveMusic('wonderland',state);
          audio.setIntensity(state==='battle'?0.85:0.35);
        }
      }
      const awaitingClick=!demoActive()&&!this.overlay
        &&input.device==='keyboard'&&hud.aimMode==='click';
      if(awaitingClick)input.poll(match.tick); // device detect (pad/touch)
      this.acc+=awaitingClick?0:frameMs;
      if(this.acc>STEP_MS*20)this.acc=STEP_MS*20;
      let lookX=0,lookY=0;
      while(this.acc>=STEP_MS){
        this.acc-=STEP_MS;
        const raw=input.poll(match.tick);
        let {frame,pressed,weapon}=raw;
        if(demoActive()){
          // Instant takeover: ANY real input grabs control back.
          const b=raw.frame.buttons;
          const human=Math.abs(raw.frame.moveX)>0.12
            ||Math.abs(raw.frame.moveY)>0.12
            ||Math.abs(raw.frame.lookX)>2.5||Math.abs(raw.frame.lookY)>2.5
            ||b.fire||b.jump||b.grenade||b.melee||b.ability||b.reload
            ||raw.pressed.size>0||raw.weapon>=0;
          if(human&&!this.overlay){
            demoTakeover=true;
            toast='✋ YOU HAVE CONTROL — DEMO paused · [T] resume demo';
            toastSeq++;emitDemo();emitHud();
          }else{
            const out=demoStep();
            frame={...raw.frame,moveX:out.moveX,moveY:out.moveY,
              lookX:out.lookX,lookY:out.lookY,
              buttons:{...raw.frame.buttons,fire:out.fire,ads:out.ads,
                jump:out.jump,sprint:out.sprint,dash:out.dash,
                slide:false,grenade:false,melee:false,ability:false,
                reload:false}};
            pressed=new Set(out.pressed);
            weapon=-1;
          }
        }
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
        if(kind!=='mp'&&localRelics.size){
          const dashStarted=player.dashMs>0&&prevDashMs<=0;
          // Wall-run probe: a solid within arm's reach sideways.
          const wallNear=!player.grounded&&solids().some(b=>
            player.pos.x>b.minX-0.75&&player.pos.x<b.maxX+0.75
            &&player.pos.z>b.minZ-0.75&&player.pos.z<b.maxZ+0.75
            &&b.top>player.pos.y+1.2&&b.bottom<player.pos.y+1.4);
          const verbs=applyRelicMovement(player,[...localRelics],
            frame.buttons.jump,{anchors:linear
              ?relicAnchorsForChapter(chapterId):[],
              dashStarted,wallNear});
          if(verbs.includes('blink')||verbs.includes('glitch-iframes'))
            relicInvulnUntilMs=match.timeMs+260;
          if(verbs.includes('wallrun'))
            player.dashCooldownMs=0; // wall touch refreshes dash
          if(verbs.includes('grapple')||verbs.includes('hook'))
            audio.checkpoint();
        }
        prevDashMs=player.dashMs;
        // 0.24.25 Tree Path soft guidance (Ch.4 only, built.boundary):
        // inside 2.5 m of the forest edge the world steers you back
        // toward the path — acceleration + ground glow + foliage
        // rustle — before the visible front-row trunks/hedges stop
        // you. The bounds clamp below is now only an escape failsafe
        // ~6 m outside the edge, never felt in normal play.
        if(linear&&built.boundary){
          const push=built.boundary.pushbackAt(player.pos.x,player.pos.z);
          if(push.intensity>0){
            player.vel.x+=push.ax*(STEP_MS/1000);
            player.vel.z+=push.az*(STEP_MS/1000);
            if(push.intensity>0.25&&elapsed-lastRustleAt>0.9){
              lastRustleAt=elapsed;
              audio.wonderlandSfx('rustle',
                {x:player.pos.x,y:player.pos.y+1,z:player.pos.z},
                push.intensity);
            }
          }
          built.boundary.setGlow(push.intensity);
        }
        if(linear&&built.bounds){
          player.pos.x=Math.max(built.bounds.minX??-built.bounds.x,
            Math.min(built.bounds.maxX??built.bounds.x,player.pos.x));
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
        if(pressed.has('grenade')&&!this.overlay)throwGrenade();
        if(pressed.has('ability')&&!this.overlay)useAbility();
      }
      lookSmoothX+=(lookX-lookSmoothX)*0.55;
      lookSmoothY+=(lookY-lookSmoothY)*0.55;

      const w=effWeapons[weaponIndex]!;
      fireCooldownMs-=frameMs;
      if(reloadMs>=0){
        reloadMs-=frameMs;
        if(reloadMs<0){
          if(hasUnlimitedAmmo(w))ammo[weaponIndex]=w.mag;
          else{const t=reloadTransfer(ammo[weaponIndex]!,
              reserve[weaponIndex]!,w.mag);
            ammo[weaponIndex]=t.mag;reserve[weaponIndex]=t.reserve;}
        }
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
            if(player.health<=0&&!godMode())respawnPlayer();
          }
          const destId=hit?.object.userData.destructibleId as string|undefined;
          if(destId)built.damageDestructible?.(destId,wp.dmg);
          if(wp.id==='void-aquarium'){
            // Sting field: 18 dps / 4 m / 5 s, max 2 active (sheet).
            audio.weaponCue('void-aquarium','bloom',at);
            audio.weaponCue('void-aquarium','tentacle',at);
            const stingZones=burnZones.filter(z=>z.sting);
            if(stingZones.length>=2){
              const old=stingZones[0]!;
              disposeGrenadeMesh(old.mesh);
              burnZones.splice(burnZones.indexOf(old),1);}
            const gy=groundFn(at.x,at.z,at.y+1);
            const mesh=new THREE.Mesh(
              new THREE.CircleGeometry(4,30),
              new THREE.MeshBasicMaterial({color:'#b65cff',
                transparent:true,opacity:0.38,depthWrite:false}));
            mesh.rotation.x=-Math.PI/2;
            mesh.position.set(at.x,gy+0.07,at.z);scene.add(mesh);
            burnZones.push({pos:new THREE.Vector3(at.x,gy,at.z),
              radiusM:4,dps:18,untilMs:match.timeMs+5000,mesh,
              sting:true});
          }
          scene.remove(r.mesh);
          r.mesh.traverse(o=>{if(o instanceof THREE.Mesh){
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();}});
          rockets.splice(ri,1);
        }else{r.mesh.position.add(step);
          if(r.weaponId==='x-shuriken-launcher'||r.weaponId==='throwable-axes')r.mesh.rotation.z+=dt*22;}
      }
      if(!awaitingClick){updateGrenades(dt);updateGrenadePads(dt);
        updateMilaPlush(dt);}
      // GOD MODE clamp: any damage that landed this frame is undone;
      // for Mila it becomes a giggle + voice line, never a wound.
      if(godMode()&&(player.health<100||player.shield<100)){
        if(mila&&match.timeMs>=milaGiggleCdMs){
          milaGiggleCdMs=match.timeMs+1600;
          const r=milaReactions.next();
          audio.milaVoice(r.line.src,1.5);
          playerAvatar.playClip(r.anim);
          playerAvatar.setExpression('giggling',1.5);
          toast=`💗 ${r.line.text}`;toastSeq++;
        }
        player.health=100;player.shield=100;
        if(confusionMs>0)confusionMs=0;
      }
      // pickups (Pass 5)
      if(built.collectPickups&&!player.dead&&!awaitingClick){
        for(const pk of built.collectPickups(player.pos,elapsed)){
          const kind=pk.kind as string;
          if(kind==='health'){player.health=Math.min(100,player.health+pk.amount); // 0.17 secret caches carry a bigger amount
            toast='✦ HEALTH PICKUP';}
          else if(kind==='ammo'){
            // 0.17: ammo pads feed the SECONDARY reserve (signature
            // is unlimited). Map pads are consumed by worlds on
            // collect, so a full reserve toasts instead of vanishing.
            const secIdx=carried[1],sec=effWeapons[secIdx]!;
            const got=applyAmmoPickup(reserve[secIdx]!,sec);
            reserve[secIdx]=got.reserve;
            toast=got.taken>0
              ?`✦ AMMO +${got.taken} ${sec.name} RESERVE (${got.reserve})`
              :`✦ ${sec.name} RESERVE ALREADY FULL`;
            if(weaponIndex===secIdx&&ammo[weaponIndex]!<=0)startReload();
          }
          else if(kind==='grenade'){
            const next=tryGrenadePickup(grenadeCarry);
            if(next){grenadeCarry=next;
              toast=`✦ +1 ${grenadeById(grenadeCarry.typeId).name} (${grenadeCarry.count}/${GRENADE_CARRY_MAX}) [G]`;}
            else toast=`✦ GRENADES FULL (${GRENADE_CARRY_MAX}/${GRENADE_CARRY_MAX})`;
          }
          else if(kind==='grenade-cache'){
            const gid=(pk as {grenadeId?:string}).grenadeId
              ??cacheGrenadeId;
            grenadeCarry=cacheCarry(gid);
            opts.onGrenadeFound?.(grenadeCarry.typeId);
            toast=`✦ CACHE — ${grenadeById(grenadeCarry.typeId).name} EQUIPPED [G]`;
          }
          else if(kind==='matter'){player.matter=Math.min(MATTER_MAX,player.matter+pk.amount);
            toast='✦ MATTER PICKUP';}
          else toast=`✦ ${kind.toUpperCase()} PICKUP`;
          {const secret=secretByPickupId(pk.id); // 0.17 secret cache
           if(secret)toast=
             `🔓 SECRET FOUND — ${secret.unlockable.name.toUpperCase()}`;}
          toastSeq++;audio.checkpoint();emitHud();
        }
      }
      prevFire=lastButtons.fire;

      // 0.24.3 tea-table proximity ambience (steam loop + clinks);
      // null outside the Mad Tea Party section stops the loop.
      audio.teaPartyAmbience(chapterId===4&&linear&&
        linear.sections[objectiveIndex]?.id==='mad-tea-party'
        ?Math.hypot(player.pos.x-7,player.pos.z-7):null);
      // 0.24.18 great-hall ambience loop inside the castle hall
      // (past the hall front z-58); null elsewhere stops it.
      audio.castleAmbience(chapterId===4&&linear&&
        linear.sections[objectiveIndex]?.id==='red-queen-castle'&&
        player.pos.z<-57
        ?Math.hypot(player.pos.x,player.pos.z+64):null);
      // WORLD.X-authored spatial ambience zones drive the existing DREAMFALL
      // convolver in real time; player pose is sent every frame in solo + MP.
      const authoredAudioZone=authoredRuntime?.audioZones.find(zone=>{
        const dx=player.pos.x-zone.x,dz=player.pos.z-zone.z,angle=zone.rotation*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
        const localX=dx*cos+dz*sin,localZ=-dx*sin+dz*cos;
        return Math.abs(localX)<=zone.width/2&&Math.abs(localZ)<=zone.depth/2
          &&Math.abs(player.pos.y-zone.y)<=zone.height/2;
      });
      const nextAudioZoneId=authoredAudioZone?.id??'';
      if(nextAudioZoneId!==activeWorldXAudioZoneId){
        activeWorldXAudioZoneId=nextAudioZoneId;
        audio.setZoneReverb(authoredAudioZone?.reverb??null,authoredAudioZone?.decaySec??2.2);
        audio.setZoneAmbience(authoredAudioZone?.audioDataUrl??null,authoredAudioZone?{position:{x:authoredAudioZone.x,y:authoredAudioZone.y,z:authoredAudioZone.z},volume:authoredAudioZone.volume??0.7,rolloff:authoredAudioZone.rolloff,refDistance:Math.max(4,Math.min(30,Math.max(authoredAudioZone.width,authoredAudioZone.depth)*.35)),loop:authoredAudioZone.loop??true,reverbSend:.3}:undefined);
      }
      audio.setListener(player.pos.x,player.pos.y+1.6,player.pos.z,player.yaw);

      if(mp){
        updateRemotes(dt);
        mpStateMs-=frameMs;
        if(mpStateMs<=0&&mp.connected){
          mpStateMs=66;
          mp.sendState({type:'state',x:player.pos.x,y:player.pos.y,
            z:player.pos.z,yaw:player.yaw,pitch:player.pitch,
            weaponIndex,firing:lastButtons.fire,
            ...(coop?{health:player.health,shield:player.shield,
              alive:player.health>0,teleport:coopTeleportNext}:{})});
          coopTeleportNext=false;
        }
        if(coop&&mp.connected){
          // Host migration: first connected human is host (server
          // hostId rule). Guest promoted if host leaves/disconnects.
          const humans=mp.players.filter(pl=>!pl.bot&&pl.connected);
          const shouldHost=humans[0]?.id===mp.session?.playerId;
          if(shouldHost&&!coopHost){
            coopHost=true;dummies.remoteMode=false;coopEpoch++;
            toast='🤝 HOST MIGRATED — you lead the chapter now';
            toastSeq++;emitHud();sendCoopWorld();
          }
          if(coopHost){
            coopWorldMs-=frameMs;
            if(coopWorldMs<=0){coopWorldMs=100;sendCoopWorld()}
          }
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
            if(player.health<=0&&!godMode())respawnPlayer();
          }
          if(!godMode()&&(volFx.knockback.x||volFx.knockback.z)){ // no knockback in god mode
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
          if(player.health<=0&&!godMode()){lastBrAttacker=undefined;respawnPlayer()}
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
            if(player.health<=0&&!godMode())respawnPlayer();
          }
        }
        if(br.lastEvents.length)emitHud();
      }
      for(const shot of awaitingClick||br?[]:dummies.update(dt,elapsed,
          envCovert?lastKnownPos:playerEye,camera,
          coop&&coopHost?coopGuests().filter(g=>g.alive).map(g=>({
            id:g.id,pos:new THREE.Vector3(g.x,g.y+1.45,g.z)})):[])){
        spawnTracer(shot.from,shot.to,'#22d3ee');
        if(coop&&coopHost&&shot.target&&shot.target!=='player'
            &&shot.target!=='decoy'){
          // Enemy shot aimed at a guest: relay damage (guest applies
          // own cover/env multipliers). LOS from host view approx.
          if(shot.damage>0&&mp)mp.sendCoop({kind:'hurt',
            toId:shot.target,amount:shot.damage,
            from:{x:shot.from.x,y:shot.from.y,z:shot.from.z}});
          continue;
        }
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
          // Void Aquarium projectile-eat: a live sting field around
          // you swallows half of incoming fire (jellyfish shield).
          const stingShield=burnZones.some(z=>z.sting
            &&Math.hypot(player.pos.x-z.pos.x,
              player.pos.z-z.pos.z)<=z.radiusM+1)?0.5:1;
          const dmg=shot.damage*envDamageMul()*stingShield;
          const absorbed=Math.min(player.shield,dmg);
          player.shield-=absorbed;
          player.health-=dmg-absorbed;
          const bearing=Math.atan2(shot.from.x-player.pos.x,shot.from.z-player.pos.z);
          hud.hurtAngle=bearing-(player.yaw+Math.PI);
          hud.hurtSeq++; emitHud();
          if(player.health<=0&&!godMode())respawnPlayer();
        }
      }
      for(const ev of dummies.hatterEvents.splice(0)){
        if(ev.type==='riddle-start'){
          toast='🎩 "WHY IS A RAVEN LIKE A WRITING-DESK?" — SHOOT HIM TO ANSWER';
          toastSeq++;emitHud();
        }else if(ev.type==='riddle-confusion'){
          if(!godMode())confusionMs=ev.amount??2000; // Mila/demo: no stun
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
      if(dilateMs>0){dilateMs-=frameMs;
        if(dilateMs<=0){abilitySlowFactor=1;applySlow()}}
      if(grenadeSlowFactor<1&&match.timeMs>=grenadeSlowUntilMs){
        grenadeSlowFactor=1;applySlow()}
      if(echoMs>0){echoMs-=frameMs;echoMesh.rotation.y+=dt*2;
        if(echoMs<=0){echoMesh.visible=false;
          if(decoyOwner==='ability'){decoyOwner='';
            dummies.setDecoy(null);br?.setDecoy(null)}}}
      shardMeshes.forEach((m,shardIdx)=>{
        if(!m.visible)return;
        m.rotation.y+=dt*2.4;
        m.position.y=(m.userData.baseY??1.4)+Math.sin(elapsed*2.6+m.position.x)*0.25;
        if(Math.hypot(m.position.x-player.pos.x,m.position.z-player.pos.z)<2.1
          &&Math.abs(player.pos.y-m.position.y)<2.6){
          m.visible=false;audio.checkpoint();
          if(coopGuest()&&mp){
            mp.sendCoop({kind:'shard',index:shardIdx});
            toast=`DREAM SHARD ${shardsCollected+1} / ${director?.monumentPhase?.need??director?.section.need??8} (party)`;
          }else{
            shardsCollected++;
            toast=`DREAM SHARD ${shardsCollected} / ${director?.monumentPhase?.need??director?.section.need??8}`;
          }
          toastSeq++;emitHud();
        }
      });
      // Red Queen 3-round boss (Dec 16): bar empties -> refill +
      // stronger attacks; brain owns rounds/summons, Game spawns/toasts.
      for(const ev of coopGuest()?[]:dummies.queenEvents.splice(0)){
        const queenCtx={playerPos:new THREE.Vector3(
            player.pos.x,player.pos.y,player.pos.z),
          queenPos:dummies.bossPosition()};
        if(ev.type==='attack'&&ev.attack){
          queenArena?.attack(ev.attack,ev.round,queenCtx);
          if(coop&&coopHost&&mp&&queenCtx.queenPos)
            mp.sendCoop({kind:'queen-attack',attackId:ev.attack.id,
              round:ev.round,damage:ev.attack.damage,
              queen:{x:queenCtx.queenPos.x,y:queenCtx.queenPos.y,
                z:queenCtx.queenPos.z}});
          if(ev.attack.id==='summon_ranks')audio.queenVoice('heads');
          else if(Math.random()<0.16)audio.queenTaunt();
          if(ev.attack.id==='shuffle_teleport'||ev.attack.id==='glassstep')
            dummies.teleportBoss(new THREE.Vector3(player.pos.x,player.pos.y,player.pos.z));
        }else if(ev.type==='cage-notch'){
          queenCageNotches=Math.min(3,queenCageNotches+1);
          queenArena?.cageNotch(queenCageNotches);
          if(coop&&coopHost&&mp)mp.sendCoop({kind:'queen-state',
            state:'cage-notch',notches:queenCageNotches});
          emitHud(); // round-transition/death toast follows same drain
        }else if(ev.type==='round-transition'){
          queenBestRound=Math.max(queenBestRound,ev.round) as 1|2|3;
          queenBossState='transition';
          built.setBossPhase?.(ev.round);
          toast=`♥ ROUND ${ev.round-1} DOWN — CAGE DROPS A NOTCH. SHE LAUGHS. ROUND ${ev.round}`;
          toastSeq++;audio.bossStinger(ev.round);
          audio.queenVoice(ev.round===2?'round2':'round3');emitHud();
        }else if(ev.type==='round-start'){
          queenBossState='active';
          toast=`♥ ROUND ${ev.round} — NEW ATTACKS INCOMING`;
          toastSeq++;audio.bossStinger(ev.round);emitHud();
        }else if(ev.type==='stagger'){
          queenBossState='staggered';
          queenArena?.staggerFx(queenCtx.queenPos);
          toast='♥ HEART EXPOSED — HIT HER NOW!';
          toastSeq++;audio.bossNova();audio.queenVoice('stagger');emitHud();
          // brain returns to active after staggerMs; bar label follows
          setTimeout(()=>{if(queenBossState==='staggered'&&!this.overlay){
            queenBossState='active';emitHud()}},2600);
        }else if(ev.type==='heal-channel'){
          dummies.healBoss(ev.amount??45);
          if(queenCtx.queenPos)
            queenArena?.paintChannel(queenCtx.queenPos,4200);
          toast='♥ PAINTING THE ROSES — INTERRUPT HER!';
          toastSeq++;audio.bossNova();emitHud();
        }else if(ev.type==='death'){
          queenArena?.clearHazards();
          if(coop&&coopHost&&mp)mp.sendCoop({kind:'queen-state',
            state:'clear'});
          toast='♥ THE RED QUEEN FALLS';
          toastSeq++;audio.bossStinger(3);
          audio.queenVoice('defeat',{force:true});emitHud();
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
          toastSeq++;audio.bossNova();audio.queenVoice('heads');emitHud();
        }else if(ev.type==='cage-open'){
          queenArena?.cageOpen();
          if(coop&&coopHost&&mp)mp.sendCoop({kind:'queen-state',
            state:'cage-open'});
          toast='♥ THE CAGE OPENS — ALICE IS FREE';
          toastSeq++;audio.bossStinger(3);emitHud();
        }
      }
      // Queen hazards tick with gameplay (never pre-click / in menu).
      // Guests tick relayed hazards locally (host sends attacks).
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
            hud.hurtSeq++;if(player.health<=0&&!godMode())respawnPlayer();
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
      if(!awaitingClick&&!coopGuest()){
        checkRelicShrine();
      // Flicker gate (Ch.2): crossing the curtain on foot stings +
      // knocks back; glitch-dashing (i-frames) passes clean. The
      // side platforms remain the no-relic route.
      if(linear&&chapterId===2&&!finished){
        for(const a of relicAnchorsForChapter(2)){
          if(Math.hypot(player.pos.x-a.x,player.pos.z-a.z)<1.7
              &&Math.abs(player.pos.y+1.4-a.y)<3.4
              &&match.timeMs>flickerStingMs){
            flickerStingMs=match.timeMs+900;
            if(match.timeMs>=relicInvulnUntilMs&&player.dashMs<=0){
              const dmg=9*envDamageMul();
              const ab=Math.min(player.shield,dmg);
              player.shield-=ab;player.health-=dmg-ab;
              if(!godMode())player.vel.z+=5;hud.hurtSeq++;lastHurtMs=match.timeMs;
              toast='⚡ FLICKER GATE — GLITCH-DASH THROUGH IT';
              toastSeq++;emitHud();
              if(player.health<=0&&!godMode())respawnPlayer();
            }
          }
        }
      }
      // Seam-untie exposure: channel done -> Warden core exposed.
      if(director?.untieDone&&!untieExposed){
        untieExposed=true;
        if(!coopGuest())dummies.stunBoss(4);
        toast='🧵 SEAMS UNTIED — WARDEN CORE EXPOSED, KILL HIM';
        toastSeq++;audio.bossNova();emitHud();
      }
      if(director&&!finished)applyDirector(director.update({
          dtSec:dt,playerPos:player.pos,
          extraPlayerPositions:coop?coopGuests().filter(g=>g.alive)
            .map(g=>({x:g.x,y:g.y,z:g.z})):undefined,
          alive:dummies.aliveCount,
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
      if(demoActive()&&demoCamera==='cinematic'){
        // Cinematic follow: slow orbit behind/above the avatar.
        const a=player.yaw+Math.PI+Math.sin(elapsed*0.24)*0.55;
        camera.position.set(
          player.pos.x-Math.sin(a)*7.5,
          player.pos.y+3.4+Math.sin(elapsed*0.17)*0.7,
          player.pos.z-Math.cos(a)*7.5);
        camera.lookAt(player.pos.x-Math.sin(player.yaw)*6,
          player.pos.y+1.5,player.pos.z-Math.cos(player.yaw)*6);
        weaponView.group.visible=false;
      }else weaponView.group.visible=true;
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
        hud.demo=demoHudState();
        if(hud.demo)hud.demo.objective=hud.campaign?.simpleLabel??'';
        Object.assign(hud,{
          health:Math.max(0,Math.round(player.health)),
          shield:Math.round(player.shield),
          ammo:ammo[weaponIndex]!,mag:w.mag,weaponName:w.name,weaponIndex,
          reserveAmmo:hasUnlimitedAmmo(w)?null:reserve[weaponIndex]!,
          grenades:grenadeCarry.count,grenadeMax:GRENADE_CARRY_MAX,
          grenadeId:grenadeCarry.typeId,
          grenadeName:grenadeById(grenadeCarry.typeId).name,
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
          goalLabel:coop?`🤝 CO-OP ${mp?.session?.code??''} · CH.${chapterId} · ${mp?.players.filter(p=>!p.bot&&p.connected).length??1} HUMANS · ${coopHost?'HOST':'GUEST'}`
            :mp?`🌐 ROOM ${mp.session?.code??''} · ${mp.players.filter(p=>p.alive).length} ALIVE · ${mp.players.filter(p=>!p.bot).length} HUMANS + BOTS`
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
      if(mp){mp.onSnapshot=null;mp.onEvent=null;mp.onCoop=null}
      for(const av of remotes.values())disposeObject(av.group);
      remotes.clear();
      for(const lg of liveGrenades){disposeGrenadeMesh(lg.mesh);
        if(lg.fxMesh)disposeGrenadeMesh(lg.fxMesh)}
      for(const z of burnZones)disposeGrenadeMesh(z.mesh);
      for(const pad of grenadePads)disposeGrenadeMesh(pad.mesh);
      post.dispose();
      renderer.dispose();
    };
  }
  private hudTimer=0;
}
