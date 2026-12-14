import * as THREE from 'three';
import { material } from '../materials.js';

console.info('[EnvironmentParts] Shared world geometry helpers ready');

export function makePlane(width, depth, mat, y = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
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
  return { sand: material('sand'), grass: material('grass'), ocean: material('ocean'),
    asphalt: material('asphalt'), sidewalk: material('sidewalk'), line: material('line'),
    foam: material('seaFoam', { transparent: true, opacity: 0.28 }) };
}

export function makeWaterRipple(length, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, 0.025, 0.42), material);
  mesh.receiveShadow = false;
  return mesh;
}

export function makeRoadMarkings(span, axis, at, material) {
  const count = Math.ceil(span / 16);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.025, 6), material, count);
  const transform = new THREE.Object3D();
  for (let index = 0; index < count; index++) {
    const along = -span / 2 + index * 16;
    transform.position.set(axis === 'x' ? along : at, 0.06, axis === 'x' ? at : along);
    transform.rotation.set(0, axis === 'x' ? Math.PI / 2 : 0, 0);
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
