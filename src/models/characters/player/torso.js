import * as THREE from 'three';
import { material } from '../../materials.js';
import { hawaiianShirtMaterial } from './HawaiianShirt.js';

function oval(width, height, depth, color, position) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material(color));
  mesh.scale.set(width, height, depth); mesh.position.set(...position);
  mesh.castShadow = true; mesh.receiveShadow = true; return mesh;
}

export function createTorso(options = {}) {
  const group = new THREE.Group();
  const jacketName = options.shirt ?? 'shirtCoral';
  const jacket = options.hawaiian ? hawaiianShirtMaterial() : material(jacketName, { roughness: 0.76 });
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.39, 6, 16), jacket);
  chest.scale.set(1.02, 1, 0.72); chest.position.y = 1.1; chest.castShadow = true; chest.receiveShadow = true;
  group.add(chest);
  group.add(oval(0.27, 0.13, 0.18, 'pantsNavy', [0, 0.76, 0]));
  group.add(oval(0.3, 0.15, 0.22, jacketName, [0, 1.38, 0]));
  group.add(oval(0.14, 0.11, 0.035, 'shirtCream', [0, 1.39, 0.184]));

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.13, 12), material(options.skin ?? 'skin'));
  neck.position.y = 1.48; group.add(neck);
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.3, 0.028), material('shirtCream'));
    lapel.position.set(side * 0.064, 1.22, 0.171); lapel.rotation.z = side * -0.16; group.add(lapel);
    const stitch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.28, 0.01), material('gold'));
    stitch.position.set(side * 0.19, 1.11, 0.158); group.add(stitch);
  }
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.25, 0.07, 14), material('belt'));
  belt.position.y = 0.79; group.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.026), material('gold'));
  buckle.position.set(0, 0.79, 0.223); group.add(buckle);
  for (const y of [1.12, 1.26]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), material('gold'));
    button.position.set(0, y, 0.185); group.add(button);
  }
  return group;
}
