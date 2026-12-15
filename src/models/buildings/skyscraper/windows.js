import * as THREE from 'three';
import { material } from '../../materials.js';

const paneGeometry = new THREE.BoxGeometry(2.25, 2.35, 0.13);

export function createWindows(width = 34, height = 46, depth = 30, seed = 0) {
  const group = new THREE.Group();
  const glass = material('glassBlue', { metalness: 0.28, roughness: 0.24, emissive: 0x102d3a, emissiveIntensity: 0.25 });
  const pane = paneGeometry;
  const colsX = Math.max(2, Math.floor((width - 3) / 3.7));
  const colsZ = Math.max(2, Math.floor((depth - 3) / 3.7));
  const floors = Math.max(1, Math.floor((height - 6) / 3.7));
  const total = (colsX + colsZ) * floors * 2;
  const mesh = new THREE.InstancedMesh(pane, glass, total);
  const pose = new THREE.Object3D(); const bright = new THREE.Color('#f5d9a1');
  const cool = new THREE.Color('#82b2c2'); let index = 0;
  const addWindow = (x, y, z, rotation) => {
    pose.position.set(x, y, z); pose.rotation.set(0, rotation, 0); pose.scale.set(1, 1, 1);
    pose.updateMatrix(); mesh.setMatrixAt(index, pose.matrix);
    const lit = Math.sin((index + 1) * 12.9898 + seed * 78.233) > 0.24;
    mesh.setColorAt(index++, lit ? bright : cool);
  };
  for (let floor = 0; floor < floors; floor++) for (let col = 0; col < colsX; col++) {
    const x = -width / 2 + 2.1 + col * (width - 4.2) / Math.max(1, colsX - 1);
    const y = 4 + floor * 3.7;
    addWindow(x, y, depth / 2 + 0.09, 0); addWindow(x, y, -depth / 2 - 0.09, Math.PI);
  }
  for (let floor = 0; floor < floors; floor++) for (let col = 0; col < colsZ; col++) {
    const z = -depth / 2 + 2.1 + col * (depth - 4.2) / Math.max(1, colsZ - 1);
    const y = 4 + floor * 3.7;
    addWindow(width / 2 + 0.09, y, z, Math.PI / 2);
    addWindow(-width / 2 - 0.09, y, z, -Math.PI / 2);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false; mesh.receiveShadow = true; group.add(mesh);
  return group;
}
