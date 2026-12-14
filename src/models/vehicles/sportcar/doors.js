import * as THREE from 'three';
import { material } from '../../materials.js';

export function createDoors(color = 'carRed') {
  const group = new THREE.Group(); const paint = material(color, { metalness: 0.32, roughness: 0.36 });
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 1.38), paint);
    door.position.set(side * 0.91, 0.78, 0.03); door.castShadow = true; group.add(door);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.07, 0.25), material('chrome'));
    handle.position.set(side * 0.985, 0.86, -0.04); group.add(handle);
  }
  return group;
}
