import { makePlane, makeWaterRipple, environmentMaterials } from '../models/world/EnvironmentParts.js';
import { createTerrainSurface } from '../models/world/TerrainSurface.js';

export function buildTerrain(scene, config) {
  console.info('[TerrainBuilder] Creating beach, shoreline, and ocean');
  const mats = environmentMaterials();
  const size = config.worldSize;
  scene.add(createTerrainSurface(size));
  const ocean = makePlane(size * 1.5, size * 0.34, mats.ocean, 0.015);
  ocean.position.z = size * 0.56;
  scene.add(ocean);
  const beach = makePlane(size, size * 0.12, mats.sand, -0.04);
  beach.position.z = size * 0.36;
  scene.add(beach);
  const park = makePlane(88, 82, mats.grass, -0.035);
  park.position.set(168, -0.035, -56); scene.add(park);
  const path = makePlane(5, 82, mats.sidewalk, -0.025);
  path.position.set(168, -0.025, -56); scene.add(path);
  for (let i = 0; i < 22; i++) {
    const wave = makeWaterRipple(size * 1.2, mats.foam);
    wave.position.set(0, 0.035 + (i % 3) * 0.012, size * 0.45 + i * 3.2);
    scene.add(wave);
  }
  return { ground: size, oceanZ: size * 0.56 };
}
