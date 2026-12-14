import * as THREE from 'three';
import { createStructure } from './structure.js';
import { createWindows } from './windows.js';

export function createSkyscraper(options = {}) {
  const { width = 34, height = 46, depth = 30, color = 'concrete' } = options;
  const group = new THREE.Group();
  group.add(createStructure(width, height, depth, color), createWindows(width, height, depth));
  group.userData.kind = 'building'; group.userData.bounds = { width, depth };
  return group;
}
