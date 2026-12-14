import * as THREE from 'three';
import { material } from '../../materials.js';

export function createTorso(shirtName = 'shirt') {
  const group = new THREE.Group(); const shirt = material(shirtName);
  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.78, 0.4), shirt);
  jacket.position.y = 1.06; jacket.castShadow = true; group.add(jacket);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.64, 0.025), material('shirtCream'));
  inner.position.set(0, 1.08, 0.215); group.add(inner);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.11, 8), material('shirtCream'));
  collar.position.y = 1.47; group.add(collar);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.12, 0.34), material('belt'));
  belt.position.y = 0.61; group.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.025), material('gold'));
  buckle.position.set(0, 0.61, 0.19); group.add(buckle);
  for (const y of [0.92, 1.12, 1.31]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), material('gold'));
    button.position.set(0, y, 0.232); group.add(button);
  }
  return group;
}
