import * as THREE from 'three';
import { material } from '../../materials.js';

export function createWindows(width = 34, height = 46, depth = 30) {
  const group = new THREE.Group(); const glass = material('glass', { metalness: 0.2, roughness: 0.28 });
  const pane = new THREE.BoxGeometry(2.45, 2.4, 0.12);
  const columns = Math.floor(width / 4.2); const floors = Math.floor((height - 5) / 4.5);
  const mesh = new THREE.InstancedMesh(pane, glass, columns * floors * 2);
  const pose = new THREE.Object3D(); let index = 0;
  for (let floor = 0; floor < floors; floor++) for (let col = 0; col < columns; col++) {
    const x = -width / 2 + 2.4 + col * 4.2; pose.rotation.y = 0; pose.position.set(x, 4 + floor * 4.5, depth / 2 + 0.08); pose.updateMatrix(); mesh.setMatrixAt(index++, pose.matrix);
    pose.position.z = -depth / 2 - 0.08; pose.rotation.y = Math.PI; pose.updateMatrix(); mesh.setMatrixAt(index++, pose.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true; group.add(mesh);
  return group;
}
