import * as THREE from 'three';
import { createPlayerModel } from '../models/characters/player/index.js';
import { resolveWorldPosition } from '../core/Physics.js';
import { CITY_LIMIT_METERS, PLAYER_HEIGHT_METERS } from '../world/WorldScale.js';

export class Player {
  constructor(scene, position = [0, 0, 30], appearance = {}) {
    this.model = createPlayerModel(appearance); this.model.position.set(...position); scene.add(this.model);
    this.position = this.model.position; this.heightMeters = PLAYER_HEIGHT_METERS;
    this.velocityY = 0; this.health = 100;
    this.armour = 25; this.money = 1250; this.walkCycle = 0; this.alive = true;
  }
  update(dt, axis, yaw, input, obstacles) {
    if (!this.alive) return;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const move = forward.multiplyScalar(-axis.z).add(right.multiplyScalar(axis.x));
    if (move.lengthSq() > 1) move.normalize();
    const sprint = input.isAction('sprint'); const speed = sprint ? 8.6 : 5.2;
    this.position.addScaledVector(move, speed * dt);
    const hit = resolveWorldPosition(this.position, 0.32, obstacles, CITY_LIMIT_METERS);
    if (hit) this.position.addScaledVector(move, -speed * dt * 1.1);
    if (move.lengthSq() > 0.01) this.model.rotation.y = Math.atan2(move.x, move.z);
    if (input.takeAction('jump') && this.position.y < 0.04) this.velocityY = 6.5;
    this.velocityY -= 17 * dt; this.position.y = Math.max(0, this.position.y + this.velocityY * dt);
    if (!this.position.y) this.velocityY = 0;
    this.animate(dt, move.length());
  }
  animate(dt, amount) {
    this.walkCycle += dt * (amount > 0.05 ? 10 : 2);
    const parts = this.model.userData.animation;
    const swing = amount > 0.05 ? Math.sin(this.walkCycle) * 0.55 : 0;
    parts.legs.forEach((limb, i) => { limb.rotation.x = (i ? -1 : 1) * swing; });
    parts.arms.forEach((limb, i) => { limb.rotation.x = (i ? 1 : -1) * swing * 0.68; });
  }
  damage(amount) {
    const absorbed = Math.min(this.armour, amount * 0.5);
    this.armour -= absorbed; this.health = Math.max(0, this.health - (amount - absorbed));
    if (this.health <= 0) { this.alive = false; this.model.visible = false; }
  }
  respawn(position = [0, 0, 30]) {
    this.position.set(...position); this.velocityY = 0; this.health = 100;
    this.armour = 25; this.alive = true; this.model.visible = true;
  }
}
