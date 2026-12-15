import * as THREE from 'three';
import { material } from '../../materials.js';

const cornerGeometry = new THREE.BoxGeometry(0.34, 1, 0.34);

export function createStructure(width = 34, height = 46, depth = 30, color = 'concrete') {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color, { roughness: 0.72 }));
  base.position.y = height / 2; base.castShadow = true; base.receiveShadow = true; group.add(base);
  const podium = new THREE.Mesh(new THREE.BoxGeometry(width + 3, 3.4, depth + 3), material('buildingTrim'));
  podium.position.y = 1.7; podium.castShadow = true; group.add(podium);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 0.65, depth + 1.2), material('concrete'));
  roof.position.y = height + 0.3; group.add(roof);
  const corners = new THREE.InstancedMesh(cornerGeometry, material('chrome'), 4);
  const pose = new THREE.Object3D();
  for (let i = 0; i < 4; i++) {
    pose.position.set(i % 2 ? width / 2 - 0.3 : -width / 2 + 0.3, height / 2, i < 2 ? depth / 2 - 0.3 : -depth / 2 + 0.3);
    pose.scale.set(1, Math.max(2, height - 4), 1); pose.updateMatrix(); corners.setMatrixAt(i, pose.matrix);
  }
  corners.instanceMatrix.needsUpdate = true; group.add(corners);
  if (height > 60) {
    const crownHeight = Math.min(12, height * 0.075);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, crownHeight, depth * 0.68), material('glassBlue'));
    crown.position.y = height + crownHeight / 2; crown.castShadow = true; group.add(crown);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.55, depth * 0.74), material('chrome'));
    cap.position.y = height + crownHeight + 0.25; group.add(cap);
    if (height > 120) {
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 7, 6), material('metal'));
      antenna.position.set(0, height + crownHeight + 4, 0); group.add(antenna);
    }
  }
  return group;
}
