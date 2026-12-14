import * as THREE from 'three';
import { material } from '../../materials.js';

export function createStructure(width = 34, height = 46, depth = 30, color = 'concrete') {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color));
  base.position.y = height / 2; base.castShadow = true; base.receiveShadow = true; group.add(base);
  const podium = new THREE.Mesh(new THREE.BoxGeometry(width + 2, 2.4, depth + 2), material('coral'));
  podium.position.y = 1.2; podium.castShadow = true; group.add(podium);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 1, 0.8, depth + 1), material('concrete'));
  roof.position.y = height + 0.4; group.add(roof);
  return group;
}
