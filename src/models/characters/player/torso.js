import * as THREE from 'three';
import { material } from '../../materials.js';

export function createTorso() {
  const group = new THREE.Group();
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.95, 0.42), material('shirt'));
  shirt.position.y = 0.88; shirt.castShadow = true; group.add(shirt);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.44), material('belt'));
  belt.position.y = 0.37; group.add(belt);
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 5, 16, Math.PI), material('gold'));
  chain.position.set(0, 1.14, 0.22); chain.rotation.z = Math.PI; group.add(chain);
  return group;
}
