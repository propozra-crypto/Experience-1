import * as THREE from 'three';
import { CarEntity } from './vehicles/CarEntity.js';
import { createPoliceCar } from '../models/vehicles/police/index.js';
import { resolveWorldPosition } from '../core/Physics.js';

export class PoliceAI {
  constructor(scene, onAttack = () => {}) {
    this.scene = scene; this.onAttack = onAttack; this.level = 0;
    this.timer = 0; this.attackTimer = 0; this.sirenClock = 0; this.units = [];
  }
  raise(amount = 1) {
    this.level = Math.min(5, this.level + amount); this.timer = 28;
    this.ensureUnits(); return this.level;
  }
  ensureUnits() {
    const desired = this.level >= 3 ? 2 : this.level > 0 ? 1 : 0;
    while (this.units.length < desired) {
      const patrol = new CarEntity(this.scene, [0, 0, -220], { model: createPoliceCar(), kind: 'police' });
      patrol.maxSpeed = 32; this.units.push(patrol);
    }
    this.units.forEach((unit, index) => { unit.model.visible = index < desired; });
  }
  update(dt, target, obstacles) {
    if (this.level > 0) {
      this.timer -= dt;
      if (this.timer <= 0) { this.level--; this.timer = this.level ? 16 : 0; this.ensureUnits(); }
    }
    if (this.level === 0) return;
    this.sirenClock += dt;
    const targetPosition = target.position;
    this.units.forEach((unit, index) => {
      const bulbs = unit.model.userData.siren?.userData.bulbs ?? [];
      bulbs.forEach((bulb, bulbIndex) => { bulb.visible = Math.floor(this.sirenClock / 0.22) % 2 === bulbIndex; });
      if (!unit.alive) return;
      const offset = index ? 14 : -12;
      const goal = targetPosition.clone().add(new THREE.Vector3(offset, 0, 16 + index * 5));
      const delta = goal.sub(unit.position); delta.y = 0;
      const distance = delta.length();
      if (distance > 4) {
        delta.normalize(); unit.model.rotation.y = Math.atan2(-delta.x, -delta.z);
        unit.position.addScaledVector(delta, Math.min(distance, 19 + this.level * 2) * dt);
        resolveWorldPosition(unit.position, 1.4, obstacles);
      }
      this.attackTimer -= dt;
      if (distance < 5 && this.attackTimer <= 0) {
        this.onAttack(8 + this.level * 2); this.attackTimer = 1.4;
      }
    });
  }
  damageNearest(position, amount) {
    const police = this.units.filter(unit => unit.alive && unit.model.visible).sort((a, b) => a.position.distanceTo(position) - b.position.distanceTo(position))[0];
    if (!police || police.position.distanceTo(position) > 80) return false;
    police.damage(amount); this.raise(1); return true;
  }
  shoot(origin, direction, damage = 18) {
    const candidates = this.units.filter(unit => unit.alive && unit.model.visible).map(unit => {
      const point = unit.position.clone(); point.y += 0.8;
      const distance = point.clone().sub(origin).dot(direction);
      const closest = origin.clone().addScaledVector(direction, distance);
      return { unit, distance, miss: closest.distanceTo(point) };
    }).filter(hit => hit.distance > 0 && hit.distance < 75 && hit.miss < 2.4).sort((a, b) => a.distance - b.distance);
    if (!candidates.length) return false;
    candidates[0].unit.damage(damage * 2.2); return true;
  }
  clear() { this.level = 0; this.timer = 0; this.ensureUnits(); }
  getStars() { return '★'.repeat(this.level) + '☆'.repeat(5 - this.level); }
}
