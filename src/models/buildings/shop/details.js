import * as THREE from 'three';
import { material } from '../../materials.js';

export function createShopDetails() {
  const group = new THREE.Group();
  const awning = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 3.2), material('coral'));
  awning.position.set(0, 5.2, -7.4); group.add(awning);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(11, 3.4, 0.18), material('glass', { metalness: 0.15, roughness: 0.25 }));
  glass.position.set(0, 2.7, -7.85); group.add(glass);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(9, 1.1, 0.3), material('neon', { emissive: 0x6c173a, emissiveIntensity: 0.6 }));
  sign.position.set(0, 6.65, -7.5); group.add(sign);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.22, 0.3), material('white'));
  trim.position.set(0, 7.6, -7.5); group.add(trim);
  return group;
}
