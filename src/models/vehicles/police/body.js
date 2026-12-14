import * as THREE from 'three';
import { createSportBody } from '../sportcar/body.js';
import { material } from '../../materials.js';

export function createPoliceBody() {
  const group = createSportBody('police');
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 2.7), material('carBlue'));
    stripe.position.set(side * 0.94, 0.79, 0.05); group.add(stripe);
  }
  const guard = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.18), material('chrome'));
  guard.position.set(0, 0.53, -2.16); group.add(guard);
  return group;
}
