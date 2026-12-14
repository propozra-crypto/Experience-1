import { createCitizenModel } from '../models/characters/CitizenModel.js';
import { resolveWorldPosition } from '../core/Physics.js';

export class PoliceAI {
  constructor(scene, onAttack = () => {}) {
    this.scene = scene; this.onAttack = onAttack; this.level = 0;
    this.timer = 0; this.attackTimer = 0; this.units = []; this.runClock = 0;
  }
  raise(amount = 1) {
    this.level = Math.min(5, this.level + amount); this.timer = 30;
    this.ensureUnits(); return this.level;
  }
  ensureUnits() {
    const desired = this.level >= 4 ? 3 : this.level >= 2 ? 2 : this.level ? 1 : 0;
    while (this.units.length < desired) {
      const model = createCitizenModel({ skin: 'skinDark', shirt: 'policeNavy', pants: 'pantsNavy', hair: 'hair' });
      const officer = { model, position: model.position, health: 100, phase: this.units.length * 2 };
      model.scale.setScalar(1.04); this.scene.add(model); this.units.push(officer);
    }
    this.units.forEach((officer, index) => { officer.model.visible = index < desired && officer.health > 0; });
  }
  update(dt, target, obstacles) {
    if (this.level > 0 && (this.timer -= dt) <= 0) {
      this.level--; this.timer = this.level ? 18 : 0; this.ensureUnits();
    }
    if (!this.level) return;
    this.runClock += dt;
    for (const [index, officer] of this.units.entries()) {
      if (!officer.model.visible) continue;
      const goal = target.position.clone();
      goal.x += (index - 0.5) * 4; goal.z += 4 + index * 2;
      const direction = goal.sub(officer.position); direction.y = 0;
      const distance = direction.length();
      if (distance > 1.8) {
        direction.normalize(); officer.model.rotation.y = Math.atan2(direction.x, direction.z);
        officer.position.addScaledVector(direction, Math.min(distance, 3.1 + this.level * 0.32) * dt);
        resolveWorldPosition(officer.position, 0.55, obstacles);
      }
      officer.phase += dt * 9;
      const animation = officer.model.userData.animation;
      animation.legs.forEach((leg, limb) => { leg.rotation.x = distance > 2 ? Math.sin(officer.phase + limb * Math.PI) * 0.45 : 0; });
      animation.arms.forEach((arm, limb) => { arm.rotation.x = distance > 2 ? -Math.sin(officer.phase + limb * Math.PI) * 0.3 : 0; });
      this.attackTimer -= dt;
      if (distance < 2 && this.attackTimer <= 0) { this.onAttack(8 + this.level * 2); this.attackTimer = 1.15; }
    }
  }
  shoot(origin, direction, damage = 18) {
    const hits = this.units.filter(unit => unit.model.visible && unit.health > 0).map(unit => {
      const center = unit.position.clone(); center.y += 1.05;
      const distance = center.sub(origin).dot(direction);
      const nearest = origin.clone().addScaledVector(direction, distance);
      return { unit, distance, miss: nearest.distanceTo(unit.position) };
    }).filter(hit => hit.distance > 0 && hit.distance < 70 && hit.miss < 1.4).sort((a, b) => a.distance - b.distance);
    if (!hits.length) return false;
    hits[0].unit.health -= damage * 2.2;
    if (hits[0].unit.health <= 0) hits[0].unit.model.visible = false;
    return true;
  }
  clear() { this.level = 0; this.timer = 0; this.ensureUnits(); }
  getStars() { return '★'.repeat(this.level) + '☆'.repeat(5 - this.level); }
}
