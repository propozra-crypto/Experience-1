import * as THREE from 'three';
import { createWheel } from '../../shared/Wheel.js';
import { createSportBody } from './body.js';
import { createDoors } from './doors.js';
import { createInterior } from './interior.js';
import { createGlass } from './glass.js';
import { createLights } from './lights.js';

export function createSportCar(color = 'carRed') {
  const group = new THREE.Group();
  group.add(createSportBody(color), createDoors(color), createInterior(), createGlass(), createLights());
  const wheels = [];
  for (const x of [-0.98, 0.98]) for (const z of [-1.34, 1.34]) {
    const wheel = createWheel(); wheel.position.set(x, 0.43, z);
    group.add(wheel); wheels.push(wheel);
  }
  group.userData.wheels = wheels;
  group.userData.kind = 'sportcar';
  console.info('[SportCar] Component model assembled');
  return group;
}
