import { createPalmTree } from '../models/props/PalmTree.js';
import { createStreetLight } from '../models/props/StreetLight.js';
import { createTrafficLight } from '../models/props/TrafficLight.js';
import { createInstancedProps } from '../models/props/InstancedProps.js';

export function placeProps(scene, worldConfig) {
  const limit = worldConfig.worldSize * 0.34;
  const palms = [];
  const lamps = [];
  for (let z = -limit; z < limit; z += 48) {
    for (const x of [-62, 62]) palms.push({ x, z: z + 17, scale: 0.9 });
  }
  for (let z = -limit; z < limit; z += 76) {
    for (const x of [-43, 43]) lamps.push({ x, z: z + 5 });
  }
  const signals = [[-16, -112], [16, 112], [-16, 0], [16, 224]]
    .map(([x, z]) => ({ x, z }));
  scene.add(createInstancedProps(createPalmTree(), palms));
  scene.add(createInstancedProps(createStreetLight(), lamps));
  scene.add(createInstancedProps(createTrafficLight(), signals));
  console.info(`[PropsPlacer] Instanced ${palms.length} palms, ${lamps.length} lamps, ${signals.length} signals`);
}
