import * as THREE from 'three';

export class CameraController {
  constructor(camera, input) {
    console.info('[CameraController] Third-person follow camera ready');
    this.camera = camera; this.input = input; this.yaw = 0; this.pitch = 0.29;
    this.target = null; this.driving = false; this.position = new THREE.Vector3(0, 5, 9);
    camera.position.copy(this.position);
  }
  follow(target, driving = false) { this.target = target; this.driving = driving; }
  movementYaw() { return this.yaw; }
  update(dt) {
    const look = this.input.consumeLook();
    this.yaw -= look.x * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch + look.y * 0.0025, 0.16, 0.95);
    if (!this.target) return;
    const focus = this.target.position.clone(); focus.y += this.driving ? 1.05 : 1.15;
    const distance = this.driving ? 11.5 : 7.2;
    const elevation = distance * Math.sin(this.pitch);
    const horizontal = distance * Math.cos(this.pitch);
    const desired = focus.clone().add(new THREE.Vector3(Math.sin(this.yaw) * horizontal, elevation, Math.cos(this.yaw) * horizontal));
    this.position.lerp(desired, 1 - Math.exp(-7 * dt));
    this.camera.position.copy(this.position); this.camera.lookAt(focus);
  }
  aimDirection() {
    const direction = new THREE.Vector3(); this.camera.getWorldDirection(direction); return direction.normalize();
  }
}
