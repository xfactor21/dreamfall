import {useEffect, useRef} from 'react';
import * as THREE from 'three';
import {assets, normalizeToHeight, parseAssetId, type AssetRef} from '../assets';
import {disposeObject} from '../characters/operatorMesh';

/** Standalone rotating GLB preview (turntable on a pedestal ring).
 *  Self-contained: own renderer/scene/camera, inline styles only — drop it
 *  into menu/store/enemy-codex surfaces without touching their CSS.
 *
 *    <AssetPreview assetId="operator:ego" />
 *    <AssetPreview category="weaponLook" id="w-neonx" height={220} />
 *    <AssetPreview category="enemy" id="cog-sentry" accent="#ffc440" />
 *
 *  Loads through the asset loader, so a missing GLB transparently shows
 *  the procedural fallback. Changing id/category swaps the model in place.
 *  Weapons are auto-framed by bounding sphere; operators/enemies/props
 *  stand on the pedestal (origin at feet/base per pipeline convention). */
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
  /** Called with 'glb' | 'fallback' once the model is on the pedestal. */
  onSource?: (source: 'glb' | 'fallback') => void;
}

export function AssetPreview({
  assetId, category = 'operator', id = 'ego', height = 260,
  accent = '#ff2d95', autoRotate = true, onSource,
}: AssetPreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{swap?: (ref: AssetRef) => void}>({});
  const ref: AssetRef = (assetId ? parseAssetId(assetId) : undefined) ?? {category, id};
  const refKey = `${ref.category}:${ref.id}`;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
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
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.035, 10, 44),
      new THREE.MeshStandardMaterial({color: accent, emissive: accent, emissiveIntensity: 1.6}));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; turntable.add(ring);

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
      } else {
        normalizeToHeight(group, Math.min(Math.max(size.y, 0.6), 2.1));
        camera.position.set(0, 1.35, 4.4);
        camera.lookAt(0, 1.05, 0);
        return;
      }
      camera.position.set(0, 1.15, 3.2);
      camera.lookAt(0, 0.85, 0);
    };
    const swap = (r: AssetRef) => {
      const token = ++loadToken;
      void assets.load(r).then(({group, source}) => {
        if (token !== loadToken) return; // superseded / unmounted
        if (current) { turntable.remove(current); disposeObject(current); }
        current = group;
        frame(group, r);
        turntable.add(group);
        onSource?.(source);
      });
    };
    stateRef.current.swap = swap;

    const resize = () => {
      const w = host.clientWidth || 300, h = host.clientHeight || height;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    // Drag to orbit the full preview; auto-rotate resumes when released.
    let dragging = false, lastX = 0, vel = 0;
    const el = renderer.domElement;
    el.style.touchAction = 'none'; el.style.cursor = 'grab';
    const down = (e: PointerEvent) => { dragging = true; lastX = e.clientX;
      el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!dragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      turntable.rotation.y += dx * 0.012; vel = dx * 0.012; };
    const up = () => { dragging = false; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    let raf = 0, last = performance.now(), t = 0;
    let frameCount=0; const tick = (now: number) => {
      raf = requestAnimationFrame(tick); if(document.hidden||(++frameCount%2))return;
      const dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
      if (!dragging) {
        turntable.rotation.y += vel; vel *= 0.94;
        if (autoRotate && Math.abs(vel) < 0.002) turntable.rotation.y += dt * 0.7;
      }
      // animated idle: bob + slight sway so the preview feels alive
      turntable.position.y = Math.sin(t * 1.9) * 0.045;
      turntable.rotation.z = Math.sin(t * 1.3) * 0.02;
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
      stateRef.current.swap = undefined;
      if (current) disposeObject(current);
      disposeObject(turntable);
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
    // Renderer/scene built once; accent/height/autoRotate are mount-time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    stateRef.current.swap?.(ref);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey]);

  return (
    <div ref={hostRef} role="img" aria-label={`3D preview of ${refKey}`}
      style={{width: '100%', height, position: 'relative', overflow: 'hidden'}} />
  );
}
export default AssetPreview;
