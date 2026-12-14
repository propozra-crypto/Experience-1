import * as THREE from 'three';
import { material } from '../materials.js';

export function createWheel(radius = 0.42, width = 0.28) {
  const group = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), material('rubber'));
  tire.rotation.z = Math.PI / 2; tire.castShadow = true; group.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.57, radius * 0.57, width + 0.02, 10), material('chrome', { metalness: 0.72, roughness: 0.32 }));
  rim.rotation.z = Math.PI / 2; group.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.15, radius * 0.15, width + 0.04, 10), material('metal'));
  hub.rotation.z = Math.PI / 2; group.add(hub);
  group.userData.kind = 'wheel';
  return group;
}
