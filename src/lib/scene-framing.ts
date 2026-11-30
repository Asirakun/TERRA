import * as THREE from 'three';

/** Fit the whole district into the space between the fixed HUD and scenario
 * dock. Navigation always reserves the same strip so expanding it cannot pan
 * or shrink the map. Heights stay in true metres.
 */
export function fitDistrict(camera: THREE.OrthographicCamera, target: THREE.Vector3, width: number, height: number, immersive: boolean, desktopLayout = width > 850, districtWidth=320,districtHeight=240) {
  const desktop = immersive && desktopLayout;
  const left = desktop ? 151 + 14 : 14;
  const right = width - (desktop ? 365 + 14 : 14);
  const top = immersive ? (desktop ? 138 : 125) : 18;
  const bottom = height - (immersive ? (desktop ? 150 : 215) : 30);
  const usableWidth = Math.max(80, right - left), usableHeight = Math.max(100, bottom - top);
  camera.lookAt(target); camera.updateMatrixWorld();
  const inverse = camera.quaternion.clone().invert();
  const bounds = new THREE.Box3();
  for (const x of [-districtWidth/2, districtWidth/2]) for (const y of [-7, 20]) for (const z of [-districtHeight/2, districtHeight/2]) {
    bounds.expandByPoint(new THREE.Vector3(x, y, z).applyQuaternion(inverse));
  }
  const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
  const pixelsPerMetre = Math.min(usableWidth / size.x, usableHeight / size.y);
  const halfHeight = height / (2 * pixelsPerMetre), aspect = width / height;
  camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
  camera.top = halfHeight; camera.bottom = -halfHeight;
  // Offset the projection, retaining the world origin as OrbitControls target.
  camera.setViewOffset(width, height, width / 2 - (left + right) / 2 + center.x * pixelsPerMetre,
    height / 2 - (top + bottom) / 2 - center.y * pixelsPerMetre, width, height);
  camera.updateProjectionMatrix();
}
