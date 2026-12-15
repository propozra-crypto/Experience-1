import * as THREE from 'three';
import { material } from '../materials.js';

export function createBench() {
  const group = new THREE.Group(); const wood = material('palm'); const metal = material('metal');
  for (const z of [-0.12, 0.12]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.075, 0.19), wood);
    board.position.set(0, 0.52, z); group.add(board);
  }
  for (const y of [0.78, 0.98]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.09, 0.075), wood);
    board.position.set(0, y, -0.23); group.add(board);
  }
  for (const x of [-0.62, 0.62]) {
    const support = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.075), metal);
    support.position.set(x, 0.31, -0.03); support.castShadow = true; group.add(support);
  }
  group.userData.kind = 'park-bench'; return group;
}
