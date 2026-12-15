import * as THREE from 'three';
import { environmentMaterials } from '../models/world/EnvironmentParts.js';
import { buildElevatedRoad } from './ElevatedRoad.js';

function addRoadSurfaceBatches(scene, roads, span, material, sidewalks = false) {
  const batches = new Map();
  for (const road of roads) {
    const horizontal = road.axis === 'x';
    for (const side of sidewalks ? [-1, 1] : [0]) {
      const width = sidewalks ? 4.3 : road.width;
      const key = `${horizontal ? 'h' : 'v'}:${sidewalks ? 'sidewalk' : road.width}`;
      if (!batches.has(key)) batches.set(key, { horizontal, width, placements: [] });
      const offset = sidewalks ? side * (road.width / 2 + 2.15) : 0;
      batches.get(key).placements.push({
        x: horizontal ? 0 : road.at + offset,
        z: horizontal ? road.at + offset : 0
      });
    }
  }
  for (const { horizontal, width, placements } of batches.values()) {
    const geometry = new THREE.PlaneGeometry(1, 1); const uv = geometry.getAttribute('uv');
    const along = span / 4; const across = width / 4;
    for (let index = 0; index < uv.count; index++) {
      uv.setXY(index, uv.getX(index) * (horizontal ? along : across), uv.getY(index) * (horizontal ? across : along));
    }
    uv.needsUpdate = true;
    const mesh = new THREE.InstancedMesh(geometry, material, placements.length); const pose = new THREE.Object3D();
    placements.forEach((point, index) => {
      pose.position.set(point.x, sidewalks ? 0.045 : 0.025, point.z);
      pose.rotation.set(-Math.PI / 2, 0, 0);
      pose.scale.set(horizontal ? span : width, horizontal ? width : span, 1);
      pose.updateMatrix(); mesh.setMatrixAt(index, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.receiveShadow = true; scene.add(mesh);
  }
}

function roadMarkings(roads, span, material) {
  const steps = Math.ceil(span / 14); const perRoad = steps * 3;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.025, 4.2), material, roads.length * perRoad);
  const pose = new THREE.Object3D(); let index = 0;
  for (const road of roads) for (const offset of [-road.width / 4, 0, road.width / 4]) {
    for (let step = 0; step < steps; step++) {
      const along = -span / 2 + step * 14;
      pose.position.set(road.axis === 'x' ? along : road.at + offset, 0.055,
        road.axis === 'x' ? road.at + offset : along);
      pose.rotation.set(0, road.axis === 'x' ? Math.PI / 2 : 0, 0);
      pose.updateMatrix(); mesh.setMatrixAt(index++, pose.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true; return mesh;
}

function crosswalks(scene, roads, material) {
  const horizontal = roads.filter(road => road.axis === 'x');
  const vertical = roads.filter(road => road.axis === 'z');
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.035, 0.65), material,
    horizontal.length * vertical.length * 28);
  const pose = new THREE.Object3D(); let index = 0;
  for (const h of horizontal) for (const v of vertical) {
    for (const side of [-1, 1]) for (let stripe = -3; stripe <= 3; stripe++) {
      pose.position.set(v.at + side * (v.width / 2 + 2.3) + stripe * 1.05, 0.075, h.at);
      pose.scale.set(1, 1, h.width - 4); pose.updateMatrix(); mesh.setMatrixAt(index++, pose.matrix);
    }
    for (const side of [-1, 1]) for (let stripe = -3; stripe <= 3; stripe++) {
      pose.position.set(v.at, 0.075, h.at + side * (h.width / 2 + 2.3) + stripe * 1.05);
      pose.scale.set(v.width - 4, 1, 1); pose.updateMatrix(); mesh.setMatrixAt(index++, pose.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true; scene.add(mesh);
}

export function buildRoads(scene, roadConfig, worldConfig) {
  const crossings = roadConfig.roads.filter(road => road.axis === 'x').length *
    roadConfig.roads.filter(road => road.axis === 'z').length;
  console.info(`[RoadBuilder] Laying ${roadConfig.roads.length} streets and ${crossings} crossings`);
  const mats = environmentMaterials(); const span = worldConfig.worldSize * 0.92;
  addRoadSurfaceBatches(scene, roadConfig.roads, span, mats.asphalt);
  addRoadSurfaceBatches(scene, roadConfig.roads, span, mats.sidewalk, true);
  scene.add(roadMarkings(roadConfig.roads, span, mats.line));
  crosswalks(scene, roadConfig.roads, mats.line);
  return buildElevatedRoad(scene);
}
