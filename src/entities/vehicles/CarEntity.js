import * as THREE from 'three';
import { createSportCar } from '../../models/vehicles/sportcar/index.js';
import { BaseVehicle } from './BaseVehicle.js';
import { resolveWorldPosition } from '../../core/Physics.js';
import vehicleConfig from '../../../data/vehicles.json';

export class CarEntity extends BaseVehicle {
  constructor(scene, position = [7, 0, 22], options = {}) {
    const model = options.model ?? createSportCar(options.color ?? 'carRed');
    super(model, position); this.kind = options.kind ?? 'sportcar';
    const spec = vehicleConfig[this.kind] ?? vehicleConfig.sportcar;
    this.maxSpeed = spec.maxSpeed; this.acceleration = spec.acceleration;
    this.steering = 0; this.scene = scene; this.onCollision = options.onCollision ?? (() => {});
    scene.add(model);
  }
  update(dt, axis, obstacles, accelerating = false, braking = false) {
    if (!this.alive) { this.speed *= 0.98; return; }
    const throttle = accelerating ? -1 : axis.z;
    const engine = braking ? -Math.sign(this.speed) * 55 : throttle < -0.1 ? this.acceleration : throttle > 0.1 ? -this.acceleration * 1.25 : 0;
    this.speed += engine * dt;
    this.speed *= Math.pow(throttle === 0 ? 0.982 : 0.995, dt * 60);
    this.speed = THREE.MathUtils.clamp(this.speed, -11, this.maxSpeed);
    const steerTarget = axis.x * Math.min(1, Math.abs(this.speed) / 8);
    this.steering = THREE.MathUtils.damp(this.steering, steerTarget, 7, dt);
    this.model.rotation.y -= this.steering * this.speed * dt * 0.025;
    const forward = new THREE.Vector3(-Math.sin(this.model.rotation.y), 0, -Math.cos(this.model.rotation.y));
    const before = this.position.clone();
    this.position.addScaledVector(forward, this.speed * dt);
    if (resolveWorldPosition(this.position, 1.5, obstacles)) {
      this.speed *= -0.22; this.onCollision();
      if (this.position.distanceTo(before) < 0.01) this.position.copy(before);
    }
    for (const wheel of this.model.userData.wheels ?? []) wheel.rotation.x -= this.speed * dt * 2.5;
  }
}
