export class ChunkManager {
  constructor(chunkSize, renderDistance = 1) {
    console.info('[ChunkManager] Tracking active world grid');
    this.chunkSize = chunkSize;
    this.renderDistance = renderDistance;
    this.active = new Set();
    this.center = null;
  }
  update(position) {
    const cx = Math.floor(position.x / this.chunkSize);
    const cz = Math.floor(position.z / this.chunkSize);
    if (this.center?.x === cx && this.center?.z === cz) return this.active;
    this.center = { x: cx, z: cz };
    const next = new Set();
    for (let x = -this.renderDistance; x <= this.renderDistance; x++) {
      for (let z = -this.renderDistance; z <= this.renderDistance; z++) next.add(`${cx + x}:${cz + z}`);
    }
    this.active = next;
    return this.active;
  }
}
