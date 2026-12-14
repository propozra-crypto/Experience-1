import * as THREE from 'three';
import { material } from '../../materials.js';

export function createSportBody(color = 'carRed') {
  const group = new THREE.Group(); const paint = material(color, { metalness: 0.32, roughness: 0.36 });
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.58, 4.15), paint);
  lower.position.y = 0.67; lower.castShadow = true; group.add(lower);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 1.16), paint);
  hood.position.set(0, 1.02, -1.38); group.add(hood);
  const rear = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.28, 0.72), paint);
  rear.position.set(0, 1, 1.58); group.add(rear);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.2, 0.22), material('metal'));
  bumper.position.set(0, 0.48, -2.08); group.add(bumper);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.28), paint);
  spoiler.position.set(0, 1.37, 1.78); group.add(spoiler);
  return group;
}
