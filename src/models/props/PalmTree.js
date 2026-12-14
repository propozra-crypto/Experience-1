import * as THREE from 'three';
import { material } from '../materials.js';

function makeCurvedTrunk() {
  const positions = []; const indices = []; const rings = 9; const sides = 8;
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings; const radius = 0.38 - t * 0.2;
    const centerX = Math.sin(t * 1.25) * 0.28; const y = t * 8.4;
    for (let side = 0; side <= sides; side++) {
      const angle = side / sides * Math.PI * 2;
      positions.push(centerX + Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      if (ring < rings && side < sides) {
        const a = ring * (sides + 1) + side; const b = a + sides + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

function makeFrond() {
  const positions = []; const indices = []; const rows = 8;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows; const width = Math.sin(t * Math.PI) * 0.44;
    const z = -t * 5.5; const y = -t * t * 1.55;
    positions.push(-width, y, z, 0, y + 0.08 * Math.sin(t * Math.PI), z, width, y, z);
    if (row < rows) {
      const a = row * 3; const b = a + 3;
      indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

export function createPalmTree(scale = 1) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(makeCurvedTrunk(), material('palm'));
  trunk.castShadow = true; group.add(trunk);
  const leaves = material('leaf', { side: THREE.DoubleSide, roughness: 0.92 });
  const frond = makeFrond();
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI * 2 / 8;
    const leaf = new THREE.Mesh(frond, leaves);
    leaf.position.set(Math.sin(angle) * 0.25, 8.25, Math.cos(angle) * 0.25);
    leaf.rotation.y = angle; leaf.rotation.z = -Math.sin(angle) * 0.1;
    leaf.castShadow = true; group.add(leaf);
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), material('leaf'));
  crown.position.y = 8.2; group.add(crown);
  group.scale.setScalar(scale); group.userData.kind = 'palm'; return group;
}
