import { createPalmTree } from '../models/props/PalmTree.js';
import { createStreetLight } from '../models/props/StreetLight.js';
import { createTrafficLight } from '../models/props/TrafficLight.js';
import { createInstancedProps } from '../models/props/InstancedProps.js';
import roads from '../../data/map/roads.json';

function streetFurniture() {
  const lamps = [];
  for (const road of roads.roads) for (const side of [-1, 1]) {
    for (let along = -280; along <= 280; along += 140) {
      const offset = road.width / 2 + 4;
      lamps.push(road.axis === 'z' ? { x: road.at + side * offset, z: along } : { x: along, z: road.at + side * offset });
    }
  }
  return lamps;
}

function parkPalms(parks) {
  return parks.flatMap(park => {
    const edge = park.size * 0.38;
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({
      x: park.x + x * edge, z: park.z + z * edge, scale: 0.72
    }));
  });
}

export function placeProps(scene, plan) {
  const lamps = streetFurniture(); const palms = parkPalms(plan.parks);
  for (const road of roads.roads.filter(item => item.axis === 'z' && item.at === 0)) {
    for (const z of [168, 224, 280]) for (const side of [-1, 1])
      palms.push({ x: road.at + side * 16, z, scale: 0.82 });
  }
  const majorX = roads.roads.filter(road => road.axis === 'z' && road.width >= 16);
  const majorZ = roads.roads.filter(road => road.axis === 'x' && road.width >= 16);
  const signals = majorX.flatMap(xRoad => roads.roads.filter(road => road.axis === 'x')
    .map(zRoad => ({ x: xRoad.at + 3, z: zRoad.at + 3 })))
    .concat(majorZ.flatMap(zRoad => roads.roads.filter(road => road.axis === 'z')
      .filter(xRoad => xRoad.width < 16).map(xRoad => ({ x: xRoad.at + 3, z: zRoad.at + 3 }))));
  scene.add(createInstancedProps(createPalmTree(), palms));
  scene.add(createInstancedProps(createStreetLight(), lamps));
  scene.add(createInstancedProps(createTrafficLight(), signals));
  console.info(`[PropsPlacer] Instanced ${palms.length} palms, ${lamps.length} lamps, ${signals.length} signals`);
}
