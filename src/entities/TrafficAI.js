import * as THREE from 'three';
import roads from '../../data/map/roads.json';
import { createSportCar } from '../models/vehicles/sportcar/index.js';
import { createPlayerModel } from '../models/characters/player/index.js';

export class TrafficAI {
  constructor(scene, onCollision = () => {}) {
    this.scene = scene; this.onCollision = onCollision; this.cars = []; this.people = [];
    const lanes = this.makeLanes(); const template = createSportCar('carBlue');
    lanes.forEach((lane, index) => {
      const model = index === 0 ? template : template.clone(true);
      const position = lane.axis === 'z' ? [lane.fixed, 0, lane.along] : [lane.along, 0, lane.fixed];
      model.position.set(...position);
      model.rotation.y = lane.axis === 'z' ? (lane.direction > 0 ? 0 : Math.PI) : (lane.direction > 0 ? -Math.PI / 2 : Math.PI / 2);
      scene.add(model); this.cars.push({ model, ...lane, speed: 7 + index % 3 * 2, health: 100, hitTimer: 0 });
    });
    this.spawnPeople();
    console.info(`[TrafficAI] Spawned ${this.cars.length} cars and ${this.people.length} pedestrians`);
  }
  makeLanes() {
    const vertical = roads.roads.filter(road => road.axis === 'z' && Math.abs(road.at) <= 112);
    const horizontal = roads.roads.filter(road => road.axis === 'x');
    const lanes = vertical.flatMap((road, index) => [
      { axis: 'z', fixed: road.at - 5, along: -180 + index * 51, direction: 1 },
      { axis: 'z', fixed: road.at + 5, along: 190 - index * 47, direction: -1 }
    ]);
    horizontal.forEach((road, index) => lanes.push({ axis: 'x', fixed: road.at + 5, along: -155 + index * 130, direction: index % 2 ? 1 : -1 }));
    return lanes;
  }
  spawnPeople() {
    for (let i = 0; i < 5; i++) {
      const model = createPlayerModel(); model.scale.setScalar(0.78);
      const person = { model, people: true, x: i % 2 ? 27 : -28, originZ: -100 + i * 42, phase: i, health: 50 };
      model.position.set(person.x, 0, person.originZ); this.scene.add(model); this.people.push(person);
    }
  }
  update(dt, player, vehicle = null) {
    const target = vehicle?.position ?? player.position;
    for (const car of this.cars) {
      if (car.axis === 'z') {
        car.model.position.z -= car.direction * car.speed * dt;
        if (car.model.position.z < -260) car.model.position.z = 250;
        if (car.model.position.z > 260) car.model.position.z = -250;
      } else {
        car.model.position.x += car.direction * car.speed * dt;
        if (car.model.position.x < -260) car.model.position.x = 250;
        if (car.model.position.x > 260) car.model.position.x = -250;
      }
      car.hitTimer = Math.max(0, car.hitTimer - dt);
      if (car.hitTimer === 0 && Math.hypot(car.model.position.x - target.x, car.model.position.z - target.z) < 2.7) {
        car.hitTimer = 2; this.onCollision(vehicle ? 8 : 12);
      }
    }
    this.people.forEach(person => {
      person.phase += dt * 0.65; person.model.position.z = person.originZ + Math.sin(person.phase) * 5;
      person.model.rotation.y = Math.cos(person.phase) > 0 ? Math.PI : 0;
    });
  }
  shoot(origin, direction, damage = 18) {
    let hit = false;
    for (const target of [...this.cars, ...this.people]) {
      if (target.health <= 0) continue;
      const center = target.model.position.clone(); center.y += target.people ? 1 : 0.8;
      const along = center.sub(origin).dot(direction);
      if (along < 0 || along > 70) continue;
      const closest = origin.clone().addScaledVector(direction, along);
      if (closest.distanceTo(target.model.position) > 2.2) continue;
      target.health -= target.people ? damage * 2 : damage * 1.8;
      if (target.health <= 0) target.model.visible = false;
      hit = true;
    }
    return hit;
  }
  getActiveTargets() { return [...this.cars, ...this.people].filter(target => target.health > 0); }
}
