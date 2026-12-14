import * as THREE from 'three';
import { material } from '../../materials.js';

function capsule(radius, length, color) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 3, 8), material(color));
  mesh.castShadow = true; return mesh;
}

export function createLimbs(options = {}) {
  const group = new THREE.Group(); const arms = []; const legs = [];
  const skin = options.skin ?? 'skin'; const pants = options.pants ?? 'pants';
  const shirt = options.shirt ?? 'shirt'; const shoe = options.shoe ?? 'shoe';
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.47, 1.35, 0); group.add(arm);
    const sleeve = capsule(0.16, 0.36, shirt); sleeve.position.y = -0.18; arm.add(sleeve);
    const forearm = capsule(0.12, 0.28, skin); forearm.position.set(0, -0.54, 0.01); arm.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), material(skin));
    hand.position.set(0, -0.78, 0.035); hand.castShadow = true; arm.add(hand); arms.push(arm);
    const leg = new THREE.Group(); leg.position.set(side * 0.2, 0.62, 0); group.add(leg);
    const thigh = capsule(0.18, 0.34, pants); thigh.position.y = -0.18; leg.add(thigh);
    const shin = capsule(0.14, 0.34, pants); shin.position.set(0, -0.57, 0.015); leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.15, 0.46), material(shoe));
    boot.position.set(0, -0.83, 0.09); boot.castShadow = true; leg.add(boot); legs.push(leg);
  }
  return { group, arms, legs };
}
