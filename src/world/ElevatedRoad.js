import * as THREE from 'three';
import { material } from '../models/materials.js';
import { ELEVATED_ROUTE } from './HighwayPath.js';

const route = ELEVATED_ROUTE.map(point => new THREE.Vector3(...point));

function ribbon(curve, width, count) {
  const positions = []; const uvs = []; const indices = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count; const point = curve.getPointAt(t); const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize().multiplyScalar(width / 2);
    positions.push(point.x + side.x, point.y, point.z + side.z, point.x - side.x, point.y, point.z - side.z);
    uvs.push(curve.getLength() * t / 4, 0, curve.getLength() * t / 4, width / 4);
    if (i < count) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

export function buildElevatedRoad(scene) {
  const curve = new THREE.CatmullRomCurve3(route, false, 'catmullrom', 0.35);
  const count = 120; const width = 10.5;
  const deck = new THREE.Mesh(ribbon(curve, width, count), material('asphalt'));
  deck.receiveShadow = true; deck.castShadow = true; scene.add(deck);
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 0.72, 0.3), material('concrete'), count * 2);
  const support = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material('concrete'), 24);
  const mark = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.03, 3.2), material('line'), count * 3);
  const pose = new THREE.Object3D(); let railIndex = 0; let markIndex = 0; let supportIndex = 0;
  const obstacles = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count; const point = curve.getPointAt(t); const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    const yaw = Math.atan2(-tangent.z, tangent.x);
    for (const edge of [-1, 1]) {
      pose.position.set(point.x + side.x * (width / 2), point.y + 0.36, point.z + side.z * (width / 2));
      pose.rotation.set(0, yaw, 0); pose.scale.set(1, 1, 1); pose.updateMatrix(); rail.setMatrixAt(railIndex++, pose.matrix);
    }
    for (const offset of [-2.45, 0, 2.45]) {
      pose.position.set(point.x + side.x * offset, point.y + 0.025, point.z + side.z * offset);
      pose.rotation.set(0, yaw, 0); pose.updateMatrix(); mark.setMatrixAt(markIndex++, pose.matrix);
    }
    if (i % 5 === 2 && supportIndex < 24) {
      const height = Math.max(0.35, point.y);
      pose.position.set(point.x, height / 2, point.z); pose.scale.set(1.35, height, 1.35);
      pose.rotation.set(0, 0, 0); pose.updateMatrix(); support.setMatrixAt(supportIndex++, pose.matrix);
      obstacles.push({ x: point.x, z: point.z, halfX: 0.68, halfZ: 0.68, height });
    }
  }
  rail.instanceMatrix.needsUpdate = true; mark.instanceMatrix.needsUpdate = true;
  support.instanceMatrix.needsUpdate = true; scene.add(rail, mark, support);
  console.info(`[ElevatedRoad] Added elevated arterial and ${obstacles.length} support columns`);
  return obstacles;
}
