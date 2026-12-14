import * as THREE from 'three';
import { material } from '../../materials.js';

export function createSiren() {
  const group = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.13, 0.34), material('metal'));
  bar.position.set(0, 1.96, -0.08); group.add(bar);
  const bulbs = [];
  for (const side of [-1, 1]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.3), material(side < 0 ? 'sirenRed' : 'sirenBlue', { emissive: side < 0 ? 0xd3272f : 0x2446d8, emissiveIntensity: 1.2 }));
    light.position.set(side * 0.22, 2.08, -0.08); group.add(light); bulbs.push(light);
  }
  group.userData.bulbs = bulbs;
  return group;
}
