import * as THREE from 'three';
import { material } from '../models/materials.js';
import { resolveWorldPosition } from '../core/Physics.js';
import { CITY_LIMIT_METERS } from '../world/WorldScale.js';

function box(group, size, color, position, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material(color, options));
  mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
}

export class Vehicle {
  constructor(scene, position = [18, 0, 270]) {
    this.home = new THREE.Vector3(...position);
    this.mesh = new THREE.Group(); this.mesh.position.copy(this.home); this.mesh.rotation.y = 0;
    this.wheels = []; this.speed = 0; this.occupied = false; this.steer = 0;
    this.collider = { x: position[0], z: position[2], halfX: 1.1, halfZ: 2.2 };
    box(this.mesh, [1.82, 0.52, 4.2], 'carRed', [0, 0.58, 0], { metalness: 0.3, roughness: 0.34 });
    box(this.mesh, [1.72, 0.26, 1.25], 'carRed', [0, 0.88, -1.37], { metalness: 0.3, roughness: 0.32 });
    box(this.mesh, [1.68, 0.25, 0.9], 'carRed', [0, 0.83, 1.42], { metalness: 0.3, roughness: 0.34 });
    box(this.mesh, [1.4, 0.56, 1.78], 'carRed', [0, 1.15, 0.08], { metalness: 0.28, roughness: 0.32 });
    box(this.mesh, [1.27, 0.39, 0.035], 'window', [0, 1.19, -0.84], { transparent: true, opacity: 0.68, roughness: 0.2 });
    box(this.mesh, [1.27, 0.37, 0.035], 'window', [0, 1.18, 0.99], { transparent: true, opacity: 0.62, roughness: 0.2 });
    for (const side of [-1, 1]) {
      box(this.mesh, [0.035, 0.37, 0.7], 'window', [side * 0.715, 1.2, 0.04], { transparent: true, opacity: 0.58, roughness: 0.2 });
      box(this.mesh, [0.055, 0.09, 0.5], 'chrome', [side * 0.91, 0.81, 0.04], { metalness: 0.7, roughness: 0.25 });
      for (const z of [-1.28, 1.26]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 20), material('rubber'));
        wheel.rotation.z = Math.PI / 2; wheel.position.set(side * 0.94, 0.34, z); wheel.castShadow = true;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.205, 16), material('chrome', { metalness: 0.8, roughness: 0.25 }));
        hub.rotation.z = Math.PI / 2; hub.position.copy(wheel.position); this.mesh.add(wheel, hub); this.wheels.push(wheel);
      }
      box(this.mesh, [0.34, 0.13, 0.045], 'lamp', [side * 0.58, 0.73, -2.12], { emissive: 0x493917, roughness: 0.2 });
      box(this.mesh, [0.3, 0.12, 0.045], 'tail', [side * 0.59, 0.72, 2.12], { emissive: 0x52110f, roughness: 0.25 });
    }
    box(this.mesh, [1.5, 0.06, 0.035], 'chrome', [0, 0.47, -2.13], { metalness: 0.8, roughness: 0.25 });
    scene.add(this.mesh);
  }
  near(position, range = 4.8) { return this.mesh.position.distanceTo(position) <= range; }
  enter(player, obstacles) {
    if (this.occupied) return false;
    this.occupied = true; player.model.visible = false; this.speed = 0;
    const index = obstacles.indexOf(this.collider); if (index >= 0) obstacles.splice(index, 1);
    return true;
  }
  exit(player, obstacles) {
    if (!this.occupied) return false;
    this.occupied = false; this.speed = 0;
    const right = new THREE.Vector3(Math.cos(this.mesh.rotation.y), 0, -Math.sin(this.mesh.rotation.y));
    player.position.copy(this.mesh.position).addScaledVector(right, 1.6);
    player.position.y = 0; player.model.rotation.y = this.mesh.rotation.y;
    player.model.visible = true; this.collider.x = this.mesh.position.x; this.collider.z = this.mesh.position.z;
    obstacles.push(this.collider); return true;
  }
  reset(player, obstacles) {
    if (this.occupied) { this.occupied = false; player.model.visible = true; }
    this.mesh.position.copy(this.home); this.mesh.rotation.y = 0; this.speed = 0;
    this.collider.x = this.home.x; this.collider.z = this.home.z;
    if (!obstacles.includes(this.collider)) obstacles.push(this.collider);
  }
  update(dt, axis, obstacles) {
    const throttle = -axis.z;
    this.speed = THREE.MathUtils.clamp(this.speed + throttle * 10 * dt, -4.5, 15);
    if (Math.abs(throttle) < 0.08) this.speed *= Math.exp(-0.9 * dt);
    this.steer = THREE.MathUtils.damp(this.steer, axis.x, 8, dt);
    if (Math.abs(this.speed) > 0.2) this.mesh.rotation.y -= this.steer * Math.sign(this.speed) * Math.min(Math.abs(this.speed) / 8, 1) * 0.9 * dt;
    const forward = new THREE.Vector3(-Math.sin(this.mesh.rotation.y), 0, -Math.cos(this.mesh.rotation.y));
    const previous = this.mesh.position.clone(); this.mesh.position.addScaledVector(forward, this.speed * dt);
    if (resolveWorldPosition(this.mesh.position, 1.05, obstacles, CITY_LIMIT_METERS)) {
      this.mesh.position.copy(previous); this.speed *= -0.16;
    }
    for (const wheel of this.wheels) wheel.rotation.x -= this.speed * dt / 0.34;
  }
  speedKmh() { return Math.round(Math.abs(this.speed) * 3.6); }
}
