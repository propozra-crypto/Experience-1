import * as THREE from 'three';
import { createWheel } from '../../shared/Wheel.js';
import { createInterior } from '../sportcar/interior.js';
import { createGlass } from '../sportcar/glass.js';
import { createPoliceBody } from './body.js';
import { createPoliceDoors } from './doors.js';
import { createPoliceLights } from './lights.js';
import { createSiren } from './siren.js';

export function createPoliceCar() {
  const car = new THREE.Group();
  car.add(createPoliceBody(), createPoliceDoors(), createInterior(), createGlass(), createPoliceLights());
  const wheels = [];
  for (const x of [-0.98, 0.98]) for (const z of [-1.34, 1.34]) {
    const wheel = createWheel(); wheel.position.set(x, 0.43, z); car.add(wheel); wheels.push(wheel);
  }
  const siren = createSiren(); car.add(siren);
  car.userData.wheels = wheels; car.userData.siren = siren; car.userData.kind = 'police';
  console.info('[PoliceCar] Modular patrol model assembled');
  return car;
}
