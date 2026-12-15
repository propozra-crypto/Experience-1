import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSkyscraper } from '../models/buildings/skyscraper/index.js';
import { createShop } from '../models/buildings/shop/index.js';

function bucketFor(map, key, init) {
  if (!map.has(key)) map.set(key, init());
  return map.get(key);
}

function batchArchitecture(scene, groups) {
  const solid = new Map(); const instanced = new Map();
  const matrix = new THREE.Matrix4(); const color = new THREE.Color();
  for (const root of groups) {
    root.updateMatrixWorld(true);
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (mesh.isInstancedMesh) {
        const key = `${mesh.geometry.uuid}:${mesh.material.uuid}`;
        const batch = bucketFor(instanced, key, () => ({ geometry: mesh.geometry, material: mesh.material, matrices: [], colors: [] }));
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix); batch.matrices.push(mesh.matrixWorld.clone().multiply(matrix));
          batch.colors.push(mesh.instanceColor ? (mesh.getColorAt(i, color), color.clone()) : null);
        }
        return;
      }
      const key = mesh.material.uuid;
      const batch = bucketFor(solid, key, () => ({ material: mesh.material, geometries: [] }));
      const geometry = mesh.geometry.clone(); geometry.applyMatrix4(mesh.matrixWorld); batch.geometries.push(geometry);
    });
  }
  for (const batch of solid.values()) {
    const geometry = mergeGeometries(batch.geometries, false);
    batch.geometries.forEach(item => item.dispose());
    if (!geometry) { console.error('[BuildingPlacer] Could not merge building solids'); continue; }
    const mesh = new THREE.Mesh(geometry, batch.material); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
  }
  for (const batch of instanced.values()) {
    const mesh = new THREE.InstancedMesh(batch.geometry, batch.material, batch.matrices.length);
    batch.matrices.forEach((transform, i) => {
      mesh.setMatrixAt(i, transform);
      if (batch.colors[i]) mesh.setColorAt(i, batch.colors[i]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = false; mesh.receiveShadow = true; scene.add(mesh);
  }
}

export function placeBuildings(scene, plan) {
  const architecture = []; const obstacles = [];
  for (const [index, lot] of plan.buildings.entries()) {
    const building = lot.kind === 'shop' ? createShop() : createSkyscraper({
      width: lot.width, depth: lot.depth, height: lot.height, color: lot.color, seed: index
    });
    building.position.set(lot.x, 0, lot.z); architecture.push(building);
    const bounds = building.userData.bounds ?? { width: lot.width, depth: lot.depth, height: lot.height };
    obstacles.push({ x: lot.x, z: lot.z, halfX: bounds.width / 2, halfZ: bounds.depth / 2, height: bounds.height });
  }
  batchArchitecture(scene, architecture);
  const stores = plan.buildings.filter(lot => lot.kind === 'shop').length;
  console.info(`[BuildingPlacer] Batched ${plan.buildings.length - stores} towers and ${stores} shops into GPU-friendly geometry`);
  return obstacles;
}
