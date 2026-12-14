export function intersectsAABB(a, b) {
  return a.min.x <= b.max.x && a.max.x >= b.min.x &&
    a.min.y <= b.max.y && a.max.y >= b.min.y &&
    a.min.z <= b.max.z && a.max.z >= b.min.z;
}

export function resolveWorldPosition(position, radius, obstacles, worldSize = 330) {
  let collided = false;
  position.x = Math.max(-worldSize, Math.min(worldSize, position.x));
  position.z = Math.max(-worldSize, Math.min(worldSize, position.z));
  for (const box of obstacles) {
    const dx = position.x - box.x, dz = position.z - box.z;
    const overlapX = box.halfX + radius - Math.abs(dx);
    const overlapZ = box.halfZ + radius - Math.abs(dz);
    if (overlapX <= 0 || overlapZ <= 0) continue;
    collided = true;
    if (overlapX < overlapZ) position.x += Math.sign(dx || 1) * overlapX;
    else position.z += Math.sign(dz || 1) * overlapZ;
  }
  return collided;
}
