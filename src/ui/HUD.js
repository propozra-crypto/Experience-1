export class HUD {
  constructor() {
    this.health = document.querySelector('#health-value'); this.healthBar = document.querySelector('#health-bar');
    this.armour = document.querySelector('#armor-value'); this.armourBar = document.querySelector('#armor-bar');
    this.money = document.querySelector('#money'); this.wanted = document.querySelector('#wanted');
    this.mission = document.querySelector('#mission-progress'); this.ammo = document.querySelector('#ammo');
  }
  update(player, police, mission, district, fps, ammo) {
    this.health.textContent = Math.ceil(player.health); this.healthBar.style.width = `${player.health}%`;
    this.armour.textContent = Math.ceil(player.armour); this.armourBar.style.width = `${player.armour}%`;
    this.money.textContent = player.money.toLocaleString('en-US'); this.wanted.textContent = police.getStars();
    this.mission.style.width = `${Math.min(100, mission.progress)}%`; this.ammo.textContent = ammo;
    document.querySelector('#district').textContent = district;
    document.querySelector('#map-label').textContent = district;
    document.querySelector('#fps').textContent = `${fps} FPS`;
  }
}
