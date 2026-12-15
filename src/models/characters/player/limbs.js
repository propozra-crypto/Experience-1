import * as THREE from 'three';
import { material } from '../../materials.js';
import { hawaiianShirtMaterial } from './HawaiianShirt.js';

function capsule(radius, length, color) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 6, 12),
    color?.isMaterial ? color : material(color));
  mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
}

function shoe(color) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 5, 12), material(color));
  mesh.rotation.x = Math.PI / 2; mesh.position.set(0, -0.78, 0.07);
  mesh.scale.set(1, 1, 0.84); mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
}

export function createLimbs(options = {}) {
  const group = new THREE.Group(); const arms = []; const legs = [];
  const skin = options.skin ?? 'skin'; const pants = options.pants ?? 'pantsNavy';
  const shirt = options.shirt ?? 'shirtCoral'; const footwear = options.shoe ?? 'shoeWhite';
  const sleeveMaterial = options.hawaiian ? hawaiianShirtMaterial() : shirt;
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.27, 1.34, 0); group.add(arm);
    const sleeve = capsule(0.068, 0.23, sleeveMaterial); sleeve.position.set(0, -0.17, 0); arm.add(sleeve);
    const forearm = capsule(0.061, 0.22, skin); forearm.position.set(0, -0.44, 0.015); arm.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), material(skin));
    hand.scale.set(0.8, 1.15, 0.72); hand.position.set(0, -0.66, 0.025); arm.add(hand); arms.push(arm);

    const leg = new THREE.Group(); leg.position.set(side * 0.105, 0.86, 0); group.add(leg);
    const thigh = capsule(0.1, 0.2, pants); thigh.position.y = -0.2; leg.add(thigh);
    const shin = capsule(0.075, 0.3, pants); shin.position.set(0, -0.52, 0.008); leg.add(shin);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.078, 0.045, 10), material('belt'));
    cuff.position.set(0, -0.73, 0.008); leg.add(cuff);
    leg.add(shoe(footwear)); legs.push(leg);
  }
  return { group, arms, legs };
}
