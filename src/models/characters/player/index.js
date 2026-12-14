import * as THREE from 'three';
import { createHead } from './head.js';
import { createTorso } from './torso.js';
import { createLimbs } from './limbs.js';

export function createPlayerModel(options = {}) {
  const group = new THREE.Group();
  const parts = createLimbs(options);
  group.add(parts.group, createTorso(options.shirt ?? 'shirt'), createHead(options.skin ?? 'skin', options.hair ?? 'hair', options.hairStyle ?? 'short'));
  group.userData.animation = parts; group.userData.kind = 'character';
  return group;
}
