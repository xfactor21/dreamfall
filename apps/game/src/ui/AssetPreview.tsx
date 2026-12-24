import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {assets, normalizeToHeight, parseAssetId, type AssetRef} from '../assets';
import {disposeObject} from '../characters/operatorMesh';

/** Standalone rotating GLB preview (turntable on a pedestal ring).
 *  Self-contained: own renderer/scene/camera — drop it into
 *  menu/store/enemy-codex surfaces without touching their CSS.
 *
 *    <AssetPreview assetId="operator:ego" />
 *    <AssetPreview category="weaponLook" id="w-neonx" height={420} />
 *
 *  Full orbit (menu workshop): drag left/right to spin 360°, drag
 *  up/down to tilt over/under, scroll or pinch-free +/- buttons to
 *  zoom, double-click / ⟲ to reset, ⏸ to stop the turntable.
 *  Keyboard: focus the viewer, arrows orbit, +/- zoom, 0 resets.
 *  Loads through the asset loader, so a missing GLB transparently shows
 *  the procedural fallback. Changing id/category swaps the model in
 *  place (orbit is kept, so comparing items holds your angle). */
export interface AssetPreviewProps {
  /** `category:id`, e.g. "operator:ego". Wins over category/id. */
  assetId?: string;
  category?: AssetRef['category'];
  id?: string;
  /** CSS height of the canvas box (px). Default 260. */
  height?: number;
  /** Pedestal ring / rim light colour. Default planet.X pink. */
  accent?: string;
  autoRotate?: boolean;
  /** Show orbit/zoom/reset buttons. Default true. */
  controls?: boolean;
  /** Called with 'glb' | 'fallback' once the model is on the pedestal. */
  onSource?: (source: 'glb' | 'fallback') => void;
  /** Equipped weapon held beside the avatar (main-menu viewer). */
  companionWeaponId?: string;
}
interface Orbit{yaw:number;pitch:number;dist:number;targetY:number}
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));

export function AssetPreview({
  assetId, category = 'operator', id = 'ego', height = 260,
  accent = '#ff2d95', autoRotate = true, controls = true, onSource,
  companionWeaponId,
}: AssetPreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [spinning,setSpinning]=useState(autoRotate);
  const spinRef=useRef(spinning); spinRef.current=spinning;
  const apiRef=useRef<{swap?:(ref:AssetRef)=>void;setAccent?:(c:string)=>void;
    nudge?:(dyaw:number,dpitch:number,ddist:number)=>void;reset?:()=>void}>({});
  const ref: AssetRef = (assetId ? parseAssetId(assetId) : undefined) ?? {category, id};
  const refKey = `${ref.category}:${ref.id}`;
  // 0.24.3 Gearbound draft1: menu/loadout/store previews of Gearbound
  // show the new fused kit (gun+shield baked in, unrigged) from
  // operatorPreview:clock-preview; the playable animated clock.glb
  // stays in game. Companion weapon suppressed — the draft already
  // holds its gun, a second one would double up.
  const fusedPreview = ref.category === 'operator' && ref.id === 'clock';
  const loadRef: AssetRef = fusedPreview
    ? {category: 'operatorPreview', id: 'clock-preview'} : ref;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
    scene.add(new THREE.AmbientLight('#cfc4ff', 1.1));
    const key = new THREE.DirectionalLight('#ffffff', 2.4);
    key.position.set(2.5, 4, 3); scene.add(key);
    const rim = new THREE.PointLight(accent, 14, 12, 1.8);
    rim.position.set(-2.4, 1.8, -2); scene.add(rim);

    const turntable = new THREE.Group(); scene.add(turntable);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1, 0.12, 36),
      new THREE.MeshStandardMaterial({color: '#1d0f3d', roughness: 0.45, metalness: 0.6}));
    disc.position.y = -0.06; turntable.add(disc);
    const ringMat = new THREE.MeshStandardMaterial({color: accent,
      emissive: accent, emissiveIntensity: 1.6});
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.035, 10, 44), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; turntable.add(ring);
    apiRef.current.setAccent=(c:string)=>{
      rim.color.set(c); ringMat.color.set(c); ringMat.emissive.set(c);};

    // Orbit state: yaw spins the turntable, pitch/dist move the camera
    // on a sphere around the subject so tilt + zoom feel like holding
    // the model, not scrolling a picture.
    const home:Orbit={yaw:0.55,pitch:0.32,dist:4.4,targetY:1.0};
    const orbit:Orbit={...home};
    let velYaw=0,velPitch=0;
    const applyCamera=()=>{
      turntable.rotation.y=orbit.yaw;
      const cp=Math.cos(orbit.pitch);
      camera.position.set(0,
        orbit.targetY+Math.sin(orbit.pitch)*orbit.dist,
        cp*orbit.dist);
      camera.lookAt(0,orbit.targetY,0);
    };
    apiRef.current.nudge=(dyaw,dpitch,ddist)=>{
      orbit.yaw+=dyaw;
      orbit.pitch=clamp(orbit.pitch+dpitch,-0.55,1.25);
      orbit.dist=clamp(orbit.dist+ddist,2.1,6.5);
      applyCamera();};
    apiRef.current.reset=()=>{Object.assign(orbit,home);
      velYaw=0;velPitch=0;applyCamera();};

    let current: THREE.Group | undefined;
    let loadToken = 0;
    const frame = (group: THREE.Group, r: AssetRef) => {
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      if (r.category === 'weapon' || r.category === 'weaponLook') {
        // Grip-origin, muzzle -Z: centre it and turn it side-on.
        group.position.set(-centre.x, 0.85 - centre.y, -centre.z);
        group.rotation.y = Math.PI / 2.6;
        const fit = 1.5 / Math.max(size.x, size.y, size.z, 0.001);
        group.scale.setScalar(Math.min(fit, 2.2));
        home.dist=3.2;home.targetY=0.85;home.pitch=0.22;
      } else {
        normalizeToHeight(group, Math.min(Math.max(size.y, 0.6), 2.1));
        home.dist=4.4;home.targetY=1.0;home.pitch=0.32;
      }
      // Keep the player's angle when swapping items; only the framing
      // (distance/target) follows the new subject.
      orbit.dist=clamp(orbit.dist,2.1,6.5);
      if(Math.abs(orbit.targetY-home.targetY)>0.3)orbit.targetY=home.targetY;
      applyCamera();
    };
    let companion: THREE.Group | undefined;
    const swap = (r: AssetRef) => {
      const token = ++loadToken;
      void assets.load(r).then(({group, source}) => {
        if (token !== loadToken) return; // superseded / unmounted
        if (current) { turntable.remove(current); disposeObject(current); }
        // Companion weapon belongs to the previous subject — drop it
        // on every swap (else it lingers beside the next operator,
        // e.g. Gearbound's fused-gun preview).
        if (companion) { turntable.remove(companion);
          disposeObject(companion); companion = undefined; }
        current = group;
        frame(group, r);
        turntable.add(group);
        if(companionWeaponId && r.category !== 'operatorPreview'){
          void assets.load({category:'weapon',id:companionWeaponId})
            .then(w=>{ if(token!==loadToken)return;
              const wg=w.group; wg.name='companion-weapon';
              const wb=new THREE.Box3().setFromObject(wg);
              const ws=wb.getSize(new THREE.Vector3());
              const fit=1.15/Math.max(ws.x,ws.y,ws.z,0.001);
              wg.scale.setScalar(fit);
              // held at the avatar's right side, angled ready
              wg.position.set(0.62,1.05,0.18);
              wg.rotation.set(0.25,Math.PI/2.4,0.15);
              companion = wg;
              turntable.add(wg);
            }).catch(()=>{});
        }
        onSource?.(source);
      });
    };
    apiRef.current.swap = swap;

    const resize = () => {
      const w = host.clientWidth || 300, h = host.clientHeight || height;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    // Drag to orbit in every direction; release keeps a little inertia,
    // then the turntable resumes if it is switched on.
    let dragging = false, lastX = 0, lastY = 0;
    const el = renderer.domElement;
    el.style.touchAction = 'none'; el.style.cursor = 'grab';
    const down = (e: PointerEvent) => { dragging = true;
      lastX = e.clientX; lastY = e.clientY; velYaw = 0; velPitch = 0;
      el.style.cursor = 'grabbing';
      el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!dragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      orbit.yaw += dx * 0.012;
      orbit.pitch = clamp(orbit.pitch + dy * 0.008, -0.55, 1.25);
      velYaw = dx * 0.012; velPitch = dy * 0.008;
      applyCamera(); };
    const up = () => { dragging = false; el.style.cursor = 'grab'; };
    const wheel = (e: WheelEvent) => { e.preventDefault();
      orbit.dist = clamp(orbit.dist + Math.sign(e.deltaY) * 0.35, 2.1, 6.5);
      applyCamera(); };
    const dbl = () => apiRef.current.reset?.();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, {passive:false});
    el.addEventListener('dblclick', dbl);
    let raf = 0, last = performance.now(), t = 0;
    let frameCount=0; const tick = (now: number) => {
      raf = requestAnimationFrame(tick); if(document.hidden||(++frameCount%2))return;
      const dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
      if (!dragging) {
        if (Math.abs(velYaw) > 0.0004 || Math.abs(velPitch) > 0.0004) {
          orbit.yaw += velYaw;
          orbit.pitch = clamp(orbit.pitch + velPitch, -0.55, 1.25);
          velYaw *= 0.94; velPitch *= 0.94;
        } else if (spinRef.current) orbit.yaw += dt * 0.55;
        applyCamera();
      }
      // animated idle: gentle bob so the preview feels alive (no sway
      // roll any more — that fought the player's own tilt)
      turntable.position.y = Math.sin(t * 1.9) * 0.035;
      ring.scale.setScalar(1 + Math.sin(t * 2.6) * 0.05);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      loadToken++;
      cancelAnimationFrame(raf);
      observer.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('dblclick', dbl);
      apiRef.current = {};
      if (current) disposeObject(current);
      disposeObject(turntable);
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
    // Renderer/scene built once; height is mount-time, accent/swap are
    // pushed through apiRef by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { apiRef.current.swap?.(loadRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey]);
  useEffect(() => { apiRef.current.setAccent?.(accent); }, [accent]);

  const onKey=(e:React.KeyboardEvent)=>{
    const n=apiRef.current.nudge; if(!n)return;
    if(e.key==='ArrowLeft'){e.preventDefault();n(-0.35,0,0)}
    else if(e.key==='ArrowRight'){e.preventDefault();n(0.35,0,0)}
    else if(e.key==='ArrowUp'){e.preventDefault();n(0,0.18,0)}
    else if(e.key==='ArrowDown'){e.preventDefault();n(0,-0.18,0)}
    else if(e.key==='+'||e.key==='='){e.preventDefault();n(0,0,-0.45)}
    else if(e.key==='-'){e.preventDefault();n(0,0,0.45)}
    else if(e.key==='0'){e.preventDefault();apiRef.current.reset?.()}
  };
  return (
    <div className="asset-preview-wrap" style={{height}}>
      <div ref={hostRef} className="asset-preview-host" tabIndex={0}
        role="img" onKeyDown={onKey}
        aria-label={`3D preview of ${refKey}. Drag to rotate in any direction, scroll to zoom, arrow keys orbit.`}/>
      {controls&&(<div className="viewer-controls">
        <button type="button" aria-label="Rotate left"
          onClick={()=>apiRef.current.nudge?.(-0.6,0,0)}>⟲</button>
        <button type="button" aria-label="Rotate right"
          onClick={()=>apiRef.current.nudge?.(0.6,0,0)}>⟳</button>
        <button type="button" aria-label="Tilt up"
          onClick={()=>apiRef.current.nudge?.(0,0.3,0)}>▲</button>
        <button type="button" aria-label="Tilt down"
          onClick={()=>apiRef.current.nudge?.(0,-0.3,0)}>▼</button>
        <button type="button" aria-label="Zoom in"
          onClick={()=>apiRef.current.nudge?.(0,0,-0.6)}>＋</button>
        <button type="button" aria-label="Zoom out"
          onClick={()=>apiRef.current.nudge?.(0,0,0.6)}>－</button>
        <button type="button" aria-pressed={spinning}
          aria-label={spinning?'Pause turntable':'Resume turntable'}
          onClick={()=>setSpinning(s=>!s)}>{spinning?'⏸':'▶'}</button>
        <button type="button" aria-label="Reset view"
          onClick={()=>apiRef.current.reset?.()}>⌂</button>
      </div>)}
      <span className="viewer-hint">drag ⟳ rotate · scroll zoom · double-click reset</span>
    </div>
  );
}
export default AssetPreview;
