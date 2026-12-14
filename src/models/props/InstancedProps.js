import * as THREE from 'three';

export function createInstancedProps(template, placements) {
  const group = new THREE.Group();
  template.updateMatrixWorld(true);
  const meshes = template.children.filter(child => child.isMesh);
  const transform = new THREE.Object3D();
  const parent = new THREE.Object3D();
  for (const source of meshes) {
    const instances = new THREE.InstancedMesh(source.geometry, source.material, placements.length);
    instances.castShadow = source.castShadow;
    instances.receiveShadow = source.receiveShadow;
    for (let index = 0; index < placements.length; index++) {
      const placement = placements[index];
      parent.position.set(placement.x, placement.y ?? 0, placement.z);
      parent.rotation.set(0, placement.rotation ?? 0, 0);
      parent.scale.setScalar(placement.scale ?? 1);
      parent.updateMatrix();
      transform.matrix.multiplyMatrices(parent.matrix, source.matrix);
      instances.setMatrixAt(index, transform.matrix);
    }
    instances.instanceMatrix.needsUpdate = true;
    group.add(instances);
  }
  return group;
}
