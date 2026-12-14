import * as THREE from 'three';
import { material } from '../../materials.js';

function oval(width, height, depth, color, position) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), material(color));
  mesh.scale.set(width, height, depth); mesh.position.set(...position); mesh.castShadow = true;
  return mesh;
}

export function createTorso(shirtName = 'shirt') {
  const group = new THREE.Group();
  const shirt = material(shirtName);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.45, 4, 10), shirt);
  body.scale.set(1.12, 1, 0.68); body.position.y = 1.05; body.castShadow = true; group.add(body);
  group.add(oval(0.41, 0.18, 0.29, shirtName, [0, 1.37, 0]));
  group.add(oval(0.29, 0.12, 0.2, 'shirtCream', [0, 1.39, 0.12]));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.19, 10), material('skin'));
  neck.position.y = 1.53; group.add(neck);
  const lapel = material('shirtCream');
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.035), lapel);
    panel.position.set(side * 0.105, 1.17, 0.205); panel.rotation.z = side * -0.12; group.add(panel);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.42, 0.012), material('gold'));
    seam.position.set(side * 0.22, 1.05, 0.204); group.add(seam);
  }
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.12, 12), material('belt'));
  belt.position.y = 0.57; group.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.035), material('gold'));
  buckle.position.set(0, 0.57, 0.2); group.add(buckle);
  for (const y of [0.91, 1.13]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.025, 7, 6), material('gold'));
    button.position.set(0, y, 0.219); group.add(button);
  }
  return group;
}
