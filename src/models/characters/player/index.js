import * as THREE from 'three';
import { PLAYER_HEIGHT_METERS } from '../../../world/WorldScale.js';
import { createHead } from './head.js';
import { createTorso } from './torso.js';
import { createLimbs } from './limbs.js';

export function createPlayerModel(options = {}) {
  const group = new THREE.Group(); const body = new THREE.Group();
  const parts = createLimbs(options);
  body.add(parts.group, createTorso(options), createHead(
    options.skin ?? 'skin', options.hair ?? 'hairBrown', options.hairStyle ?? 'short'));
  body.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(body);
  const visualHeight = bounds.max.y - bounds.min.y;
  body.scale.set(0.86, PLAYER_HEIGHT_METERS / visualHeight, 0.86);
  body.position.y = -bounds.min.y * body.scale.y;
  group.add(body);
  group.userData.animation = parts; group.userData.kind = 'character';
  group.userData.heightMeters = PLAYER_HEIGHT_METERS;
  group.userData.scaleReference = '1 world unit = 1 meter';
  return group;
}
