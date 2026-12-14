import * as THREE from 'three';
import { material } from '../../materials.js';
import { createSteeringWheel } from '../../shared/SteeringWheel.js';

export function createInterior() {
  const group = new THREE.Group(); const seatMat = material('interior');
  for (const z of [-0.58, 0.72]) for (const x of [-0.48, 0.48]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.62), seatMat);
    seat.position.set(x, 1.02, z); seat.castShadow = true; group.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.18), seatMat);
    back.position.set(x, 1.43, z + 0.22); back.rotation.x = -0.12; group.add(back);
  }
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.22, 0.24), material('metal'));
  dash.position.set(0, 1.28, -0.88); group.add(dash);
  const wheel = createSteeringWheel(); wheel.position.set(-0.48, 1.45, -0.7); wheel.rotation.x = -0.18; group.add(wheel);
  return group;
}
