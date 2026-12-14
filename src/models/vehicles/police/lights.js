import * as THREE from 'three';
import { createLights } from '../sportcar/lights.js';
import { material } from '../../materials.js';

export function createPoliceLights() {
  const group = createLights();
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.2, 0.08), material('metal'));
  grille.position.set(0, 0.68, -2.14); group.add(grille);
  const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), material('gold'));
  emblem.position.set(0, 0.91, -2.19); group.add(emblem);
  return group;
}
