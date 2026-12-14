import * as THREE from 'three';
import { material } from '../materials.js';

export function createSteeringWheel() {
  const group = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 18), material('rubber'));
  group.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), material('chrome'));
  hub.rotation.x = Math.PI / 2; group.add(hub);
  for (const angle of [0, Math.PI / 2, Math.PI]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.25, 0.035), material('metal'));
    spoke.rotation.z = angle; group.add(spoke);
  }
  return group;
}
