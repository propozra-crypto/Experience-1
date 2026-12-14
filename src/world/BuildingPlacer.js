import { createSkyscraper } from '../models/buildings/skyscraper/index.js';
import { createShop } from '../models/buildings/shop/index.js';

export function placeBuildings(scene) {
  const obstacles = [];
  const towers = [
    [-54, -168, 42, 33], [54, -168, 29, 30], [-54, -56, 34, 32], [54, -56, 50, 34],
    [-54, 168, 24, 31], [54, 168, 31, 32], [-166, -56, 26, 34]
  ];
  towers.forEach(([x, z, height], index) => {
    const color = ['buildingRose', 'concrete', 'buildingSand'][index % 3];
    const building = createSkyscraper({ height, color });
    building.position.set(x, 0, z); scene.add(building);
    obstacles.push({ x, z, halfX: 19, halfZ: 18, height });
  });
  for (const x of [-35, 35, 148]) {
    const shop = createShop(); shop.position.set(x, 0, 26); scene.add(shop);
    obstacles.push({ x, z: 26, halfX: 10, halfZ: 9, height: 8 });
  }
  console.info(`[BuildingPlacer] Added ${obstacles.length} city structures`);
  return obstacles;
}
