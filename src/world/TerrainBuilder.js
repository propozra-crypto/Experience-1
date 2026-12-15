import * as THREE from 'three';
import { makePlane, environmentMaterials } from '../models/world/EnvironmentParts.js';
import { createTerrainSurface } from '../models/world/TerrainSurface.js';

function parkMesh(parks, material, shape, y) {
  const geometry = new THREE.PlaneGeometry(1, 1); const uv = geometry.getAttribute('uv');
  const [tileU, tileV] = shape(parks[0]);
  for (let index = 0; index < uv.count; index++) uv.setXY(index, uv.getX(index) * tileU / 4, uv.getY(index) * tileV / 4);
  uv.needsUpdate = true;
  const mesh = new THREE.InstancedMesh(geometry, material, parks.length);
  const pose = new THREE.Object3D();
  parks.forEach((park, index) => {
    const [width, depth] = shape(park); pose.position.set(park.x, y, park.z);
    pose.rotation.set(-Math.PI / 2, 0, 0); pose.scale.set(width, depth, 1);
    pose.updateMatrix(); mesh.setMatrixAt(index, pose.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true; mesh.receiveShadow = true; return mesh;
}

function addParks(scene, parks, grass, paths) {
  if (!parks.length) return;
  scene.add(parkMesh(parks, grass, park => [park.size, park.size], -0.025));
  scene.add(parkMesh(parks, paths, park => [park.size * 0.84, 2.4], -0.005));
  const cross = parkMesh(parks, paths, park => [2.4, park.size * 0.84], -0.004);
  cross.instanceMatrix.needsUpdate = true; scene.add(cross);
}

export function buildTerrain(scene, config, plan = { parks: [] }) {
  console.info('[TerrainBuilder] Shaping flat urban blocks, parks, beach and ocean');
  const mats = environmentMaterials(); const size = config.worldSize;
  scene.add(createTerrainSurface(size));
  const ocean = makePlane(size * 1.55, size * 0.36, mats.ocean, 0.012);
  ocean.position.z = size * 0.67; scene.add(ocean);
  const beach = makePlane(size * 1.45, size * 0.15, mats.sand, -0.035);
  beach.position.z = size * 0.405; scene.add(beach);
  const promenade = makePlane(size * 1.3, 7, mats.sidewalk, 0.018);
  promenade.position.set(0, 0.018, size * 0.42); scene.add(promenade);
  const grass = mats.grass; addParks(scene, plan.parks, grass, mats.sidewalk);
  const waves = new THREE.InstancedMesh(new THREE.BoxGeometry(size * 1.24, 0.025, 0.42), mats.foam, 18);
  const wavePose = new THREE.Object3D();
  for (let i = 0; i < 18; i++) {
    wavePose.position.set(0, 0.035 + (i % 3) * 0.012, size * 0.5 + i * 4.1);
    wavePose.updateMatrix(); waves.setMatrixAt(i, wavePose.matrix);
  }
  waves.instanceMatrix.needsUpdate = true; scene.add(waves);
  return { ground: size, oceanZ: size * 0.67 };
}
