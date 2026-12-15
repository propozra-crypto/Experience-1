import * as THREE from 'three';
import { createStructure } from './structure.js';
import { createWindows } from './windows.js';

export function createSkyscraper(options = {}) {
  const { width = 34, height = 46, depth = 30, color = 'concrete', seed = 0 } = options;
  const group = new THREE.Group();
  group.add(createStructure(width, height, depth, color), createWindows(width, height, depth, seed));
  const crown = height > 60 ? Math.min(12, height * 0.075) + 0.55 + (height > 120 ? 7 : 0) : 0.4;
  group.userData.kind = 'building';
  group.userData.bounds = { width: width + 3, depth: depth + 3, height: height + crown };
  return group;
}
