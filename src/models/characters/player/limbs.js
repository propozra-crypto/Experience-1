import * as THREE from 'three';
import { material } from '../../materials.js';

function limb(width, height, mat) {
  const pivot = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(width, height, 3, 7), mat);
  mesh.position.y = -height * 0.42; mesh.castShadow = true; pivot.add(mesh);
  return pivot;
}

export function createLimbs() {
  const group = new THREE.Group();
  const armMat = material('skin'); const pants = material('pants'); const shoe = material('shoe');
  const arms = [-1, 1].map(side => {
    const pivot = limb(0.14, 0.54, armMat); pivot.position.set(side * 0.53, 1.18, 0);
    group.add(pivot); return pivot;
  });
  const legs = [-1, 1].map(side => {
    const pivot = limb(0.18, 0.62, pants); pivot.position.set(side * 0.22, 0.45, 0);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.52), shoe);
    boot.position.set(0, -0.55, 0.11); boot.castShadow = true; pivot.add(boot);
    group.add(pivot); return pivot;
  });
  return { group, arms, legs };
}
