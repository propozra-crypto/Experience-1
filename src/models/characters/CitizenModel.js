import * as THREE from 'three';
import { material } from '../materials.js';

const bodyShape = new THREE.BoxGeometry(0.68, 0.78, 0.36);
const headShape = new THREE.SphereGeometry(0.31, 10, 8);
const hairShape = new THREE.SphereGeometry(0.32, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
const armShape = new THREE.CapsuleGeometry(0.12, 0.4, 2, 6);
const legShape = new THREE.CapsuleGeometry(0.15, 0.42, 2, 6);
const eyesShape = new THREE.SphereGeometry(0.035, 6, 5);

export function createCitizenModel(options = {}) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(bodyShape, material(options.shirt ?? 'shirt'));
  body.position.y = 1.03; body.castShadow = true; group.add(body);
  const face = new THREE.Mesh(headShape, material(options.skin ?? 'skin'));
  face.position.set(0, 1.58, 0.015); face.castShadow = true; group.add(face);
  const hair = new THREE.Mesh(hairShape, material(options.hair ?? 'hair'));
  hair.position.set(0, 1.66, 0); group.add(hair);
  const eyes = new THREE.InstancedMesh(eyesShape, material('eyeWhite'), 2);
  const pupils = new THREE.InstancedMesh(eyesShape, material('eyeBrown'), 2);
  const pose = new THREE.Object3D();
  for (let index = 0; index < 2; index++) {
    const x = index ? 0.11 : -0.11;
    pose.scale.setScalar(1); pose.position.set(x, 1.59, 0.293); pose.updateMatrix(); eyes.setMatrixAt(index, pose.matrix);
    pose.position.set(x, 1.59, 0.326); pose.scale.setScalar(0.5); pose.updateMatrix(); pupils.setMatrixAt(index, pose.matrix);
  }
  group.add(eyes, pupils);
  const arms = []; const legs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.43, 1.28, 0); group.add(arm);
    const sleeve = new THREE.Mesh(armShape, material(options.shirt ?? 'shirt'));
    sleeve.position.y = -0.25; sleeve.castShadow = true; arm.add(sleeve); arms.push(arm);
    const leg = new THREE.Group(); leg.position.set(side * 0.19, 0.62, 0); group.add(leg);
    const pants = new THREE.Mesh(legShape, material(options.pants ?? 'pants'));
    pants.position.y = -0.29; pants.castShadow = true; leg.add(pants);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.4), material('shoe'));
    shoe.position.set(0, -0.59, 0.07); leg.add(shoe); legs.push(leg);
  }
  group.userData.animation = { arms, legs }; group.userData.kind = 'citizen';
  return group;
}
