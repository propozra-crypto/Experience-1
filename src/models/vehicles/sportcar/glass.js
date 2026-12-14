import * as THREE from 'three';
import { material } from '../../materials.js';

export function createGlass() {
  const group = new THREE.Group();
  const glass = material('window', { transparent: true, opacity: 0.68, metalness: 0.16, roughness: 0.2 });
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.7, 0.08), glass);
  windshield.position.set(0, 1.48, -0.55); windshield.rotation.x = -0.34; group.add(windshield);
  const rear = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.58, 0.07), glass);
  rear.position.set(0, 1.46, 1.06); rear.rotation.x = 0.36; group.add(rear);
  for (const side of [-1, 1]) {
    const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.53, 1.15), glass);
    windowMesh.position.set(side * 0.87, 1.47, 0.12); group.add(windowMesh);
  }
  return group;
}
