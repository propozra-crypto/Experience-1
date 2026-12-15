import * as THREE from 'three';

let cachedMaterial;

function leaf(context, x, y, angle, length, color) {
  context.save(); context.translate(x, y); context.rotate(angle);
  context.strokeStyle = color; context.lineWidth = 2.5; context.lineCap = 'round';
  context.beginPath(); context.moveTo(0, 0); context.quadraticCurveTo(0, -length * 0.45, 0, -length);
  context.stroke();
  for (let side = -1; side <= 1; side += 2) for (let index = 1; index <= 3; index++) {
    const t = index / 4; const py = -length * t;
    context.beginPath(); context.moveTo(0, py);
    context.quadraticCurveTo(side * length * 0.18, py - length * 0.06, side * length * 0.33, py + length * 0.08);
    context.stroke();
  }
  context.restore();
}

export function hawaiianShirtMaterial() {
  if (cachedMaterial) return cachedMaterial;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d'); context.fillStyle = '#4eaaa1'; context.fillRect(0, 0, 256, 256);
  for (const [x, y] of [[38, 42], [132, 28], [220, 64], [78, 148], [188, 176], [28, 230], [243, 238]]) {
    const color = (x + y) % 2 ? '#d8dfbd' : '#f2b398';
    context.strokeStyle = color; context.lineWidth = 2.8; context.lineCap = 'round';
    context.beginPath(); context.moveTo(x, y + 26); context.quadraticCurveTo(x + 4, y + 10, x, y - 3); context.stroke();
    for (let frond = 0; frond < 7; frond++) leaf(context, x, y + 1, -Math.PI * 0.92 + frond * Math.PI / 7, 13, color);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(1, 1);
  cachedMaterial = new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.84 });
  return cachedMaterial;
}
