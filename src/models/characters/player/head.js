import * as THREE from 'three';
import { material } from '../../materials.js';

export function createHead(skinName = 'skin', hairName = 'hair', hairStyle = 'short') {
  const group = new THREE.Group(); const skin = material(skinName); const hair = material(hairName);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), skin);
  face.position.y = 1.56; face.castShadow = true; group.add(face);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.37, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
  cap.position.set(0, 1.68, -0.01); cap.castShadow = true; group.add(cap);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 7), skin);
    ear.scale.set(0.65, 1, 0.72); ear.position.set(side * 0.34, 1.55, 0); group.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), material('eyeWhite'));
    eye.position.set(side * 0.125, 1.61, 0.302); group.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.027, 7, 6), material('eyeBrown'));
    pupil.position.set(side * 0.125, 1.607, 0.35); group.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.035, 0.035), hair);
    brow.position.set(side * 0.13, 1.71, 0.292); group.add(brow);
  }
  if (hairStyle === 'long') {
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), hair);
    back.scale.set(1, 1.15, 0.68); back.position.set(0, 1.43, -0.16); group.add(back);
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.32, 2, 6), hair);
      lock.position.set(side * 0.29, 1.39, -0.03); group.add(lock);
    }
  } else if (hairStyle === 'curly') {
    for (let index = 0; index < 5; index++) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 6), hair);
      curl.position.set((index - 2) * 0.13, 1.82 + (index % 2) * 0.03, 0.02); group.add(curl);
    }
  } else if (hairStyle === 'cap') {
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, 0.28), material('shirtCream'));
    brim.position.set(0, 1.68, 0.27); group.add(brim);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 7), skin);
  nose.scale.set(0.68, 0.8, 0.75); nose.position.set(0, 1.52, 0.34); group.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.025), material('lip'));
  mouth.position.set(0, 1.42, 0.32); group.add(mouth);
  return group;
}
