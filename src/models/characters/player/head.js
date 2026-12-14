import * as THREE from 'three';
import { material } from '../../materials.js';

export function createHead() {
  const group = new THREE.Group();
  const skin = material('skin');
  const hair = material('hair');
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), skin);
  face.position.y = 1.52; face.castShadow = true; group.add(face);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.43, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), hair);
  cap.position.y = 1.68; cap.castShadow = true; group.add(cap);
  const eyeMat = material('white', { roughness: 0.4 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
    eye.position.set(side * 0.14, 1.54, 0.37); group.add(eye);
  }
  return group;
}
