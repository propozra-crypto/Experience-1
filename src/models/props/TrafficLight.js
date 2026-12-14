import * as THREE from 'three';
import { material } from '../materials.js';

console.info('[TrafficLight] Traffic light model factory ready');

export function createTrafficLight() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5.8, 7), material('metal'));
  pole.position.y = 2.9; group.add(pole);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.8, 0.55), material('asphalt'));
  housing.position.set(0.35, 5.9, 0); group.add(housing);
  [0x54b978, 0xe2b94f, 0xd4675d].forEach((color, index) => {
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), new THREE.MeshBasicMaterial({ color }));
    bulb.position.set(0.35, 5.32 + index * 0.57, 0.29); group.add(bulb);
  });
  group.userData.kind = 'traffic-light';
  return group;
}
