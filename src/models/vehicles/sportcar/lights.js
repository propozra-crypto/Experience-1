import * as THREE from 'three';
import { material } from '../../materials.js';

export function createLights() {
  const group = new THREE.Group();
  const head = material('lamp', { emissive: 0xffd78a, emissiveIntensity: 0.6 });
  const tail = material('tail', { emissive: 0x9b2525, emissiveIntensity: 0.45 });
  for (const side of [-1, 1]) {
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), head);
    front.position.set(side * 0.61, 0.83, -2.1); group.add(front);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.08), tail);
    back.position.set(side * 0.62, 0.85, 2.1); group.add(back);
  }
  return group;
}
