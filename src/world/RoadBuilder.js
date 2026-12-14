import { makePlane, makeRoadMarkings, environmentMaterials } from '../models/world/EnvironmentParts.js';

export function buildRoads(scene, roadConfig, worldConfig) {
  console.info(`[RoadBuilder] Laying ${roadConfig.roads.length} configured roads`);
  const m = environmentMaterials();
  const span = worldConfig.worldSize * 0.78;
  for (const road of roadConfig.roads) {
    const horizontal = road.axis === 'x';
    const roadMesh = makePlane(horizontal ? span : road.width, horizontal ? road.width : span, m.asphalt, 0.02);
    roadMesh.position.set(horizontal ? 0 : road.at, 0.02, horizontal ? road.at : 0);
    scene.add(roadMesh);
    const curb = road.width / 2 + 2.2;
    for (const side of [-1, 1]) {
      const sidewalk = makePlane(horizontal ? span : 3.8, horizontal ? 3.8 : span, m.sidewalk, 0.035);
      sidewalk.position.set(horizontal ? 0 : road.at + side * curb, 0.035, horizontal ? road.at + side * curb : 0);
      scene.add(sidewalk);
    }
    scene.add(makeRoadMarkings(span, road.axis, road.at, m.line));
  }
}
