import { CITY_LIMIT_METERS } from './WorldScale.js';

const unique = values => [...new Set(values)].sort((a, b) => a - b);
const variation = (x, z, seed = 0) => Math.abs(Math.sin(x * 12.7 + z * 4.1 + seed * 17.3) * 43758.5) % 1;

export function createCityPlan(roadConfig) {
  const xRoads = unique(roadConfig.roads.filter(road => road.axis === 'z').map(road => road.at));
  const zRoads = unique(roadConfig.roads.filter(road => road.axis === 'x').map(road => road.at));
  const buildings = []; const parks = [];
  for (let row = 0; row < zRoads.length - 1; row++) for (let col = 0; col < xRoads.length - 1; col++) {
    const x = (xRoads[col] + xRoads[col + 1]) / 2;
    const z = (zRoads[row] + zRoads[row + 1]) / 2;
    const seed = variation(x, z, row + col); const beach = z > 145;
    const downtown = z < -105 && Math.abs(x) < 190;
    const park = seed > (beach ? 0.75 : 0.92) || (x > 155 && z > -110 && z < 110);
    if (park) { parks.push({ x, z, size: beach ? 46 : 38, kind: beach ? 'shore' : 'city' }); continue; }
    const district = downtown ? 'downtown' : beach ? 'beach' : 'midtown';
    const shop = !downtown && (row + col) % 4 === 0 && Math.abs(x) < CITY_LIMIT_METERS - 40;
    if (shop) {
      buildings.push({ x, z, width: 18, depth: 16, height: 8, color: 'concrete', kind: 'shop', district });
      continue;
    }
    const height = downtown ? 58 + Math.floor(seed * 5) * 22 :
      beach ? 9 + Math.floor(seed * 4) * 3 : 15 + Math.floor(seed * 6) * 5;
    const landmark = downtown && x < -20 && x > -100 && z < -150;
    const finalHeight = landmark ? 188 : height;
    const width = downtown ? 29 + Math.floor(seed * 3) * 3 : 32 + Math.floor(seed * 3) * 4;
    const depth = downtown ? 29 + Math.floor(seed * 3) * 3 : 30 + Math.floor(seed * 3) * 4;
    const colors = ['buildingRose', 'buildingSand', 'concrete'];
    buildings.push({ x, z, width, depth, height: finalHeight, color: colors[Math.floor(seed * colors.length)], landmark, district });
  }
  console.info(`[CityLayout] Planned ${buildings.length} structures and ${parks.length} public spaces`);
  return { buildings, parks, xRoads, zRoads };
}
