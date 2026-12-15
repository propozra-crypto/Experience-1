import worldConfig from '../../data/map/worldConfig.json';
import roads from '../../data/map/roads.json';
import districts from '../../data/map/districts.json';
import { buildTerrain } from './TerrainBuilder.js';
import { buildRoads } from './RoadBuilder.js';
import { placeProps } from './PropsPlacer.js';
import { placeBuildings } from './BuildingPlacer.js';
import { ChunkManager } from './ChunkManager.js';
import { createCityPlan } from './CityLayout.js';

export class WorldManager {
  constructor(scene) {
    this.scene = scene; this.chunks = new ChunkManager(worldConfig.chunkSize, worldConfig.renderDistance);
    this.obstacles = []; this.cityPlan = null;
  }
  build() {
    try {
      this.cityPlan = createCityPlan(roads);
      buildTerrain(this.scene, worldConfig, this.cityPlan);
      const overpassSupports = buildRoads(this.scene, roads, worldConfig);
      this.obstacles = [...placeBuildings(this.scene, this.cityPlan), ...overpassSupports];
      placeProps(this.scene, this.cityPlan);
      this.scene.fog.color.set(worldConfig.fogColor);
      this.scene.fog.near = worldConfig.fogNear; this.scene.fog.far = worldConfig.fogFar;
      console.info('[WorldManager] World built:', districts.map(item => item.name).join(' · '));
    } catch (error) {
      console.error('[WorldManager] Failed to build world', error); throw error;
    }
  }
  update(position) { return this.chunks.update(position); }
}
