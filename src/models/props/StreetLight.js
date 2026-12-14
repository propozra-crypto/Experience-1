import * as THREE from 'three';
import { material } from '../materials.js';

console.info('[StreetLight] Street light model factory ready');

export function createStreetLight() {
  const group = new THREE.Group();
  const metal = material('metal');
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 8, 7), metal);
  pole.position.y = 4; pole.castShadow = true; group.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.17), metal);
  arm.position.set(0.92, 7.7, 0); group.add(arm);
  const shade = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.5), material('lamp', { emissive: 0x72552a, emissiveIntensity: 0.16 }));
  shade.position.set(1.8, 7.55, 0); group.add(shade);
  group.userData.kind = 'street-light';
  return group;
}
