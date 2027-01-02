import * as THREE from 'three';

export type WorldXViewMode = 'PERSPECTIVE' | 'TOP' | 'FRONT' | 'SIDE';
export type WorldXCamera = THREE.PerspectiveCamera | THREE.OrthographicCamera;

const ORTHO_HEIGHT = 180;

export function createViewportCamera(mode: WorldXViewMode, aspect = 1, target = new THREE.Vector3()): WorldXCamera {
  const camera: WorldXCamera = mode === 'PERSPECTIVE'
    ? new THREE.PerspectiveCamera(48, aspect, 0.1, 1000)
    : new THREE.OrthographicCamera(
        -(ORTHO_HEIGHT * aspect) / 2,
        (ORTHO_HEIGHT * aspect) / 2,
        ORTHO_HEIGHT / 2,
        -ORTHO_HEIGHT / 2,
        0.1,
        1000
      );

  camera.up.set(0, 1, 0);
  if (mode === 'TOP') {
    camera.position.copy(target).add(new THREE.Vector3(0, 180, 0));
    camera.up.set(0, 0, -1);
  } else if (mode === 'FRONT') {
    camera.position.copy(target).add(new THREE.Vector3(0, 0, 180));
  } else if (mode === 'SIDE') {
    camera.position.copy(target).add(new THREE.Vector3(180, 0, 0));
  } else {
    camera.position.copy(target).add(new THREE.Vector3(105, 100, 120));
  }

  camera.lookAt(target);
  camera.updateProjectionMatrix();
  return camera;
}

export function resizeViewportCamera(camera: WorldXCamera, aspect: number): void {
  if (camera instanceof THREE.PerspectiveCamera) {
    camera.aspect = aspect;
  } else {
    camera.left = -(ORTHO_HEIGHT * aspect) / 2;
    camera.right = (ORTHO_HEIGHT * aspect) / 2;
    camera.top = ORTHO_HEIGHT / 2;
    camera.bottom = -ORTHO_HEIGHT / 2;
  }
  camera.updateProjectionMatrix();
}
