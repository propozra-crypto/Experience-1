import * as THREE from 'three';
import { material } from '../materials.js';

const smooth = (a, b, value) => {
  const t = THREE.MathUtils.clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createTerrainSurface(size = 720, segments = 112) {
  const geometry = new THREE.BufferGeometry();
  const positions = []; const colors = []; const indices = [];
  const lowland = new THREE.Color('#728d71');
  const highland = new THREE.Color('#92927a');
  const dry = new THREE.Color('#a0a07f');
  for (let row = 0; row <= segments; row++) for (let col = 0; col <= segments; col++) {
    const x = (col / segments - 0.5) * size;
    const z = (row / segments - 0.5) * size;
    const radius = Math.max(Math.abs(x), Math.abs(z));
    const edge = smooth(270, size * 0.5, radius);
    const ridges = 2.2 * Math.sin(x * 0.018 + z * 0.009) + 1.7 * Math.cos(z * 0.023 - x * 0.013);
    const hillA = 13 * Math.exp(-((x - 246) ** 2 + (z + 190) ** 2) / 11500);
    const hillB = 11 * Math.exp(-((x + 278) ** 2 + (z - 160) ** 2) / 9300);
    const coastFade = smooth(220, 330, z);
    const height = edge * (5.5 + ridges + hillA + hillB) * (1 - coastFade * 0.96);
    positions.push(x, height - 0.09, z);
    const color = lowland.clone().lerp(highland, THREE.MathUtils.clamp((height - 5) / 18, 0, 0.7));
    const patch = (Math.sin(x * 0.11) * Math.cos(z * 0.09) + 1) * 0.045;
    color.lerp(dry, THREE.MathUtils.clamp(patch + smooth(310, 350, radius) * 0.25, 0, 0.32));
    colors.push(color.r, color.g, color.b);
    if (row < segments && col < segments) {
      const a = row * (segments + 1) + col; const b = a + segments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  const terrain = new THREE.Mesh(geometry, material('terrain', { vertexColors: true, roughness: 0.96 }));
  terrain.receiveShadow = true; terrain.userData.kind = 'terrain';
  console.info(`[TerrainSurface] Sculpted ${positions.length / 3} terrain vertices`);
  return terrain;
}
