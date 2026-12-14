import * as THREE from 'three';
import { createHead } from './head.js';
import { createTorso } from './torso.js';
import { createLimbs } from './limbs.js';

export function createPlayerModel() {
  const group = new THREE.Group();
  const parts = createLimbs();
  group.add(parts.group, createTorso(), createHead());
  group.userData.animation = parts;
  group.userData.kind = 'player';
  console.info('[PlayerModel] Modular character assembled');
  return group;
}
