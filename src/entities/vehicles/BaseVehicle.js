export class BaseVehicle {
  constructor(model, position = [0, 0, 0]) {
    this.model = model; this.model.position.set(...position);
    this.position = this.model.position; this.health = 100; this.speed = 0;
    this.maxSpeed = 42; this.alive = true; this.kind = 'vehicle';
  }
  damage(amount) {
    this.health = Math.max(0, this.health - amount);
    if (this.health === 0) { this.alive = false; this.model.userData.disabled = true; }
    return this.health;
  }
  repair() { this.health = 100; this.alive = true; this.model.userData.disabled = false; }
  get speedKmh() { return Math.round(Math.abs(this.speed) * 3.6); }
}
