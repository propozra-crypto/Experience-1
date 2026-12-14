import * as THREE from 'three';
import { material } from '../materials.js';

console.info('[PalmTree] Palm model factory ready');

export function createPalmTree(scale = 1) {
  const group = new THREE.Group();
  const trunkMat = material('palm');
  const leafMat = material('leaf', { side: THREE.DoubleSide });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.62, 8, 7), trunkMat);
  trunk.position.y = 4; trunk.rotation.z = -0.08; trunk.castShadow = true; group.add(trunk);
  for (let i = 0; i < 7; i++) {
    const angle = i * Math.PI * 2 / 7;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.72, 5.2, 5), leafMat);
    leaf.position.set(Math.cos(angle) * 1.5, 7.7, Math.sin(angle) * 1.5);
    leaf.rotation.z = -Math.cos(angle) * 0.72;
    leaf.rotation.x = Math.sin(angle) * 0.72;
    leaf.rotation.y = -angle; leaf.castShadow = true; group.add(leaf);
  }
  group.scale.setScalar(scale);
  group.userData.kind = 'palm';
  return group;
}
