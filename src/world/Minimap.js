import roads from '../../data/map/roads.json';

export class Minimap {
  constructor(canvas) {
    this.canvas = canvas; this.context = canvas.getContext('2d');
    this.size = canvas.width; this.scale = this.size / 560;
    console.info('[Minimap] Canvas map ready');
  }
  point(x, z, center) {
    return [this.size / 2 + (x - center.x) * this.scale, this.size / 2 + (z - center.z) * this.scale];
  }
  draw(player, vehicle, police, traffic) {
    const ctx = this.context, size = this.size;
    ctx.clearRect(0, 0, size, size); ctx.fillStyle = '#1b3136'; ctx.fillRect(0, 0, size, size);
    const center = vehicle?.position ?? player.position;
    const rotation = vehicle ? vehicle.model.rotation.y : player.model.rotation.y;
    ctx.save(); ctx.translate(size / 2, size / 2); ctx.rotate(-rotation);
    ctx.translate(-size / 2, -size / 2);
    ctx.strokeStyle = '#82958b'; ctx.lineWidth = 3;
    roads.roads.forEach(road => {
      ctx.beginPath();
      if (road.axis === 'x') { const y = size / 2 + (road.at - center.z) * this.scale; ctx.moveTo(0, y); ctx.lineTo(size, y); }
      else { const x = size / 2 + (road.at - center.x) * this.scale; ctx.moveTo(x, 0); ctx.lineTo(x, size); }
      ctx.stroke();
    });
    ctx.restore();
    traffic.getActiveTargets().filter(target => !target.people).forEach(target => this.dot(target.model.position, center, '#f0c56d', 2));
    police.units.filter(unit => unit.alive && unit.model.visible).forEach(unit => this.dot(unit.position, center, '#e76d64', 3));
    const target = vehicle?.position ?? player.position;
    this.dot(target, center, '#a4e5c4', 4);
  }
  dot(position, center, color, radius) {
    const [x, y] = this.point(position.x, position.z, center);
    const ctx = this.context; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  }
}
