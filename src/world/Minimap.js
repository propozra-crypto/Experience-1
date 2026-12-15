import roads from '../../data/map/roads.json';
import { ELEVATED_ROUTE } from './HighwayPath.js';

export class Minimap {
  constructor(canvas, plan = { buildings: [], parks: [] }) {
    this.canvas = canvas; this.context = canvas.getContext('2d');
    this.size = canvas.width; this.scale = this.size / 500; this.plan = plan;
    console.info('[Minimap] North-up district map initialized');
  }
  point(x, z, center) {
    return [this.size / 2 + (x - center.x) * this.scale, this.size / 2 + (z - center.z) * this.scale];
  }
  draw(player, police, population) {
    const ctx = this.context; const size = this.size; const center = player.position;
    ctx.clearRect(0, 0, size, size); ctx.fillStyle = '#748765'; ctx.fillRect(0, 0, size, size);
    this.drawLandmarks(center); this.drawRoads(center); this.drawHighway(center);
    for (const person of population.getActiveTargets()) this.dot(person.model.position, center, '#dfd0a8', 2);
    for (const unit of police.units.filter(item => item.model.visible)) this.dot(unit.position, center, '#ef706b', 3);
    this.playerArrow(player); this.drawNorth();
  }
  drawLandmarks(center) {
    const ctx = this.context; const size = this.size;
    const coast = this.point(0, 265, center)[1];
    ctx.fillStyle = '#dbbf8d'; ctx.fillRect(0, coast - 6, size, size - coast + 6);
    const water = this.point(0, 350, center)[1];
    ctx.fillStyle = '#4d98a2'; ctx.fillRect(0, water, size, size - water);
    for (const park of this.plan.parks) {
      const [x, y] = this.point(park.x, park.z, center); const half = park.size * this.scale / 2;
      ctx.fillStyle = '#4e795b'; ctx.fillRect(x - half, y - half, half * 2, half * 2);
    }
    for (const building of this.plan.buildings) {
      const [x, y] = this.point(building.x, building.z, center);
      ctx.fillStyle = building.height > 70 ? '#647c83' : building.kind === 'shop' ? '#c48e69' : '#a4a28b';
      ctx.fillRect(x - building.width * this.scale / 2, y - building.depth * this.scale / 2,
        building.width * this.scale, building.depth * this.scale);
    }
  }
  drawRoads(center) {
    const ctx = this.context; const size = this.size;
    ctx.lineCap = 'butt';
    for (const road of roads.roads) {
      ctx.beginPath(); ctx.strokeStyle = '#d0c9ad';
      ctx.lineWidth = Math.max(2, (road.width + 4) * this.scale);
      const offset = road.axis === 'x' ? this.point(0, road.at, center)[1] : this.point(road.at, 0, center)[0];
      if (road.axis === 'x') { ctx.moveTo(0, offset); ctx.lineTo(size, offset); }
      else { ctx.moveTo(offset, 0); ctx.lineTo(offset, size); }
      ctx.stroke(); ctx.beginPath(); ctx.strokeStyle = '#444f50';
      ctx.lineWidth = Math.max(1.5, road.width * this.scale);
      if (road.axis === 'x') { ctx.moveTo(0, offset); ctx.lineTo(size, offset); }
      else { ctx.moveTo(offset, 0); ctx.lineTo(offset, size); }
      ctx.stroke();
    }
  }
  drawHighway(center) {
    const ctx = this.context; ctx.beginPath();
    ELEVATED_ROUTE.forEach(([x, , z], index) => {
      const point = this.point(x, z, center);
      if (!index) ctx.moveTo(...point); else ctx.lineTo(...point);
    });
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#e3d5b3';
    ctx.lineWidth = Math.max(3, 10.5 * this.scale); ctx.stroke();
  }
  dot(position, center, color, radius) {
    const [x, y] = this.point(position.x, position.z, center); const ctx = this.context;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  }
  playerArrow(player) {
    const ctx = this.context; ctx.save(); ctx.translate(this.size / 2, this.size / 2);
    ctx.rotate(Math.PI - player.model.rotation.y); ctx.fillStyle = '#a4e5c4';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 3); ctx.lineTo(-5, 5);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  drawNorth() {
    const ctx = this.context; ctx.fillStyle = '#f2eada'; ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'right'; ctx.fillText('N', this.size - 8, 14);
  }
}
