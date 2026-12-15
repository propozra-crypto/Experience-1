import * as THREE from 'three';
import { material } from '../materials.js';

console.info('[EnvironmentParts] Shared world geometry helpers ready');

export function makePlane(width, depth, mat, y = 0) {
  const geometry = new THREE.PlaneGeometry(width, depth);
  const uv = geometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index++) uv.setXY(index, uv.getX(index) * width / 4, uv.getY(index) * depth / 4);
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

export function makeLine(length, width, mat, x, z, rotation = 0, y = 0.08) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.025, length), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotation;
  return mesh;
}

export function makeBlock(width, height, depth, mat, x, z, y = height / 2) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function environmentMaterials() {
  return { sand: material('sand', { roughness: 0.94 }), grass: material('grass', { roughness: 0.96 }),
    ocean: material('ocean', { roughness: 0.28, metalness: 0.06 }),
    asphalt: material('asphalt', { color: 0xffffff, roughness: 0.92 }), sidewalk: material('sidewalk', { color: 0xffffff, roughness: 0.86 }),
    line: material('line'), foam: material('seaFoam', { transparent: true, opacity: 0.32 }) };
}

export function makeWaterRipple(length, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, 0.025, 0.42), material);
  mesh.receiveShadow = false;
  return mesh;
}

export function makeRoadMarkings(span, axis, at, material, roadWidth = 12) {
  const count = Math.ceil(span / 14); const offsets = [-roadWidth / 4, 0, roadWidth / 4];
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.025, 4.2), material, count * offsets.length);
  const transform = new THREE.Object3D(); let instance = 0;
  for (const offset of offsets) for (let index = 0; index < count; index++) {
    const along = -span / 2 + index * 14;
    transform.position.set(axis === 'x' ? along : at + offset, 0.055, axis === 'x' ? at + offset : along);
    transform.rotation.set(0, axis === 'x' ? Math.PI / 2 : 0, 0);
    transform.updateMatrix(); mesh.setMatrixAt(instance++, transform.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
