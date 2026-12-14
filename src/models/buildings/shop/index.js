import * as THREE from 'three';
import { material } from '../../materials.js';
import { createShopDetails } from './details.js';

export function createShop() {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 16), material('concrete'));
  shell.position.y = 4; shell.castShadow = true; shell.receiveShadow = true; group.add(shell);
  group.add(createShopDetails());
  group.userData.kind = 'shop'; group.userData.bounds = { width: 18, depth: 16 };
  return group;
}
