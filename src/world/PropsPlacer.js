import { createPalmTree } from '../models/props/PalmTree.js';
import { createStreetLight } from '../models/props/StreetLight.js';
import { createTrafficLight } from '../models/props/TrafficLight.js';
import { createInstancedProps } from '../models/props/InstancedProps.js';
import { createBench } from '../models/props/Bench.js';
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

function avenuePalms() {
  return roads.roads.filter(road => road.width >= 16).flatMap(road => [-1, 1].flatMap(side =>
    Array.from({ length: 9 }, (_, index) => {
      const along = -280 + index * 70; const offset = road.width / 2 + 8;
      return road.axis === 'z'
        ? { x: road.at + side * offset, z: along, scale: 0.72 }
        : { x: along, z: road.at + side * offset, scale: 0.72 };
    })));
}

function parkBenches(parks) {
  return parks.flatMap(park => [-1, 1].map((side, index) => ({
    x: park.x + side * park.size * 0.24, z: park.z, rotation: index * Math.PI, scale: 1
  })));
}

export function placeProps(scene, plan) {
  const lamps = streetFurniture(); const palms = [...parkPalms(plan.parks), ...avenuePalms()];
  const benches = parkBenches(plan.parks);
  const majorX = roads.roads.filter(road => road.axis === 'z' && road.width >= 16);
  const majorZ = roads.roads.filter(road => road.axis === 'x' && road.width >= 16);
  const signals = majorX.flatMap(xRoad => roads.roads.filter(road => road.axis === 'x')
    .map(zRoad => ({ x: xRoad.at + 3, z: zRoad.at + 3 })))
    .concat(majorZ.flatMap(zRoad => roads.roads.filter(road => road.axis === 'z')
      .filter(xRoad => xRoad.width < 16).map(xRoad => ({ x: xRoad.at + 3, z: zRoad.at + 3 }))));
  scene.add(createInstancedProps(createPalmTree(), palms));
  scene.add(createInstancedProps(createStreetLight(), lamps));
  scene.add(createInstancedProps(createTrafficLight(), signals));
  scene.add(createInstancedProps(createBench(), benches));
  console.info(`[PropsPlacer] Instanced ${palms.length} palms, ${lamps.length} lamps, ${signals.length} signals and ${benches.length} benches`);
}
