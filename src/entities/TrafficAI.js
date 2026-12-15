import roads from '../../data/map/roads.json';
import { createCitizenModel } from '../models/characters/CitizenModel.js';
import { CITIZEN_HEIGHTS_METERS } from '../world/WorldScale.js';

const outfits = [
  { skin: 'skin', shirt: 'shirt', pants: 'pants', hair: 'hair', hairStyle: 'short' },
  { skin: 'skinLight', shirt: 'shirtCoral', pants: 'pantsNavy', hair: 'hairBrown', hairStyle: 'long' },
  { skin: 'skinDark', shirt: 'shirtCream', pants: 'pantsOlive', hair: 'hair', hairStyle: 'curly' },
  { skin: 'skinLight', shirt: 'shirtBlue', pants: 'pantsNavy', hair: 'hairBlonde', hairStyle: 'cap' },
  { skin: 'skin', shirt: 'shirtPurple', pants: 'pantsOlive', hair: 'hairBrown', hairStyle: 'long' },
  { skin: 'skinDark', shirt: 'shirtCream', pants: 'pantsNavy', hair: 'hair', hairStyle: 'curly' }
];

export class TrafficAI {
  constructor(scene) {
    this.scene = scene; this.people = [];
    const paths = this.makeWalkways();
    for (let index = 0; index < 8; index++) {
      const path = paths[index % paths.length];
      const height = CITIZEN_HEIGHTS_METERS[index % CITIZEN_HEIGHTS_METERS.length];
      const model = createCitizenModel({ ...outfits[index % outfits.length], height });
      const along = -155 + index * 39;
      model.position.set(path.axis === 'z' ? path.fixed : along, 0, path.axis === 'z' ? along : path.fixed);
      scene.add(model);
      this.people.push({ model, people: true, path, phase: index * 1.17, speed: 0.72 + index % 3 * 0.16,
        direction: index % 2 ? 1 : -1, health: 60, name: ['Майя', 'Лео', 'Роза', 'Диего', 'Нина', 'Марко', 'Луна', 'Рэй'][index] });
    }
    console.info(`[TrafficAI] ${this.people.length} жителей гуляют по улицам`);
  }
  makeWalkways() {
    const vertical = roads.roads.filter(road => road.axis === 'z' && Math.abs(road.at) <= 112);
    const horizontal = roads.roads.filter(road => road.axis === 'x');
    const zPaths = vertical.flatMap(road => [-1, 1].map(side => ({ axis: 'z', fixed: road.at + side * (road.width / 2 + 3), min: -215, max: 215 })));
    const xPaths = horizontal.map((road, index) => ({ axis: 'x', fixed: road.at + (index % 2 ? -1 : 1) * (road.width / 2 + 3), min: -245, max: 245 }));
    return [...zPaths, ...xPaths];
  }
  update(dt, player, obstacles) {
    for (const person of this.people) {
      const path = person.path; const sign = person.direction;
      if (path.axis === 'z') person.model.position.z += sign * person.speed * dt;
      else person.model.position.x += sign * person.speed * dt;
      const along = path.axis === 'z' ? person.model.position.z : person.model.position.x;
      if (along < path.min || along > path.max) person.direction *= -1;
      person.model.rotation.y = path.axis === 'z' ? (person.direction > 0 ? 0 : Math.PI) : (person.direction > 0 ? Math.PI / 2 : -Math.PI / 2);
      person.phase += dt * 7;
      const animation = person.model.userData.animation;
      animation.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(person.phase + index * Math.PI) * 0.25; });
      animation.arms.forEach((arm, index) => { arm.rotation.x = -Math.sin(person.phase + index * Math.PI) * 0.16; });
    }
  }
  nearest(position, range = 4) {
    return this.people.filter(person => person.health > 0)
      .sort((a, b) => a.model.position.distanceTo(position) - b.model.position.distanceTo(position))
      .find(person => person.model.position.distanceTo(position) < range) ?? null;
  }
  shoot(origin, direction, damage = 18) {
    let hit = false;
    for (const person of this.people) {
      if (person.health <= 0) continue;
      const center = person.model.position.clone(); center.y += 1.05;
      const along = center.sub(origin).dot(direction);
      if (along < 0 || along > 70) continue;
      const closest = origin.clone().addScaledVector(direction, along);
      if (closest.distanceTo(person.model.position) > 1.1) continue;
      person.health -= damage * 2; if (person.health <= 0) person.model.visible = false;
      hit = true;
    }
    return hit;
  }
  getActiveTargets() { return this.people.filter(person => person.health > 0); }
}
