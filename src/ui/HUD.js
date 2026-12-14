export class HUD {
  constructor() {
    this.health = document.querySelector('#health-value'); this.healthBar = document.querySelector('#health-bar');
    this.armour = document.querySelector('#armor-value'); this.armourBar = document.querySelector('#armor-bar');
    this.money = document.querySelector('#money'); this.speed = document.querySelector('#speed');
    this.speedBar = document.querySelector('#speed-bar'); this.wanted = document.querySelector('#wanted');
    this.mission = document.querySelector('#mission-progress'); this.ammo = document.querySelector('#ammo');
  }
  update(player, vehicle, police, mission, district, fps, ammo) {
    this.health.textContent = Math.ceil(player.health); this.healthBar.style.width = `${player.health}%`;
    this.armour.textContent = Math.ceil(player.armour); this.armourBar.style.width = `${player.armour}%`;
    this.money.textContent = player.money.toLocaleString('en-US');
    this.speed.textContent = vehicle ? vehicle.speedKmh : 0;
    this.speedBar.style.width = `${Math.min(100, (vehicle?.speedKmh ?? 0) / 2.2)}%`;
    this.wanted.textContent = police.getStars(); this.ammo.textContent = ammo;
    this.mission.style.width = `${Math.min(100, mission.progress)}%`;
    document.querySelector('#district').textContent = district;
    document.querySelector('#map-label').textContent = district;
    document.querySelector('#fps').textContent = `${fps} FPS`;
    document.querySelector('#vehicle-hud').classList.toggle('active', Boolean(vehicle));
  }
}
