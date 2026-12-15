import * as THREE from 'three';
import { material } from '../../materials.js';

function addSphere(group, radius, color, position, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), material(color));
  mesh.position.set(...position); mesh.scale.set(...scale); mesh.castShadow = true;
  group.add(mesh); return mesh;
}

export function createHead(skinName = 'skin', hairName = 'hairBrown', hairStyle = 'short') {
  const group = new THREE.Group(); const skin = material(skinName); const hair = material(hairName);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), skin);
  face.position.y = 1.565; face.scale.set(0.88, 1.04, 0.9); face.castShadow = true; group.add(face);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.121, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  cap.position.set(0, 1.595, -0.006); cap.castShadow = true; group.add(cap);
  const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), hair);
  backHair.position.set(0, 1.545, -0.045); backHair.scale.set(1, 0.86, 0.67); backHair.castShadow = true; group.add(backHair);
  for (const side of [-1, 1]) {
    addSphere(group, 0.024, skinName, [side * 0.107, 1.56, 0]);
    addSphere(group, 0.015, 'eyeWhite', [side * 0.043, 1.577, 0.098], [1, 0.83, 0.58]);
    addSphere(group, 0.008, 'eyeBrown', [side * 0.043, 1.576, 0.107], [1, 1, 0.6]);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.038, 2, 6), hair);
    brow.position.set(side * 0.043, 1.606, 0.099); brow.rotation.z = Math.PI / 2 + side * -0.08; group.add(brow);
  }
  addSphere(group, 0.018, skinName, [0, 1.548, 0.106], [0.72, 0.8, 0.75]);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.008, 0.009), material('lip'));
  mouth.position.set(0, 1.515, 0.101); group.add(mouth);
  if (hairStyle === 'long') {
    addSphere(group, 0.104, hairName, [0, 1.52, -0.062], [1, 1.2, 0.72]);
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.13, 3, 7), hair);
      lock.position.set(side * 0.083, 1.49, -0.01); group.add(lock);
    }
  } else if (hairStyle === 'curly') {
    for (let index = 0; index < 5; index++) addSphere(group, 0.04, hairName,
      [(index - 2) * 0.043, 1.67 + (index % 2) * 0.008, 0.005], [1, 0.95, 0.92]);
  } else if (hairStyle === 'cap') {
    const brim = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material('shirtCream'));
    brim.scale.set(0.135, 0.012, 0.09); brim.position.set(0, 1.6, 0.05); group.add(brim);
  }
  return group;
}
