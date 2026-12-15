import * as THREE from 'three';
import { loadWorldTextures } from '../models/world/TextureRegistry.js';

export class Engine {
  constructor(container) {
    console.info('[Engine] Initializing Three.js renderer');
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.scene.fog = new THREE.Fog('#c98e9b', 360, 900);
    this.camera = new THREE.PerspectiveCamera(49, 1, 0.1, 1300);
    this.isMobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !this.isMobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.2 : 1.5));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.pixelCap = this.isMobile ? 1.2 : 1.5;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);
    loadWorldTextures(this.renderer);
    this.addLighting();
    this.clock = new THREE.Clock();
    this.frameCount = 0; this.fpsTimer = 0; this.lastFps = 0;
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 120));
  }
  addLighting() {
    this.scene.add(new THREE.HemisphereLight(0xf3c3d5, 0x493742, 2.05));
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(24, 32, 24),
      new THREE.MeshBasicMaterial({ color: '#ffe09a', fog: false }));
    sunDisc.position.set(0, 54, -350); this.scene.add(sunDisc);
    const glowCanvas = document.createElement('canvas'); glowCanvas.width = glowCanvas.height = 128;
    const context = glowCanvas.getContext('2d');
    const glow = context.createRadialGradient(64, 64, 6, 64, 64, 64);
    glow.addColorStop(0, 'rgba(255,217,160,.8)'); glow.addColorStop(.32, 'rgba(255,136,173,.28)');
    glow.addColorStop(1, 'rgba(255,103,174,0)'); context.fillStyle = glow; context.fillRect(0, 0, 128, 128);
    const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCanvas),
      transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glowSprite.position.copy(sunDisc.position); glowSprite.scale.set(150, 150, 1); this.scene.add(glowSprite);
    const sun = new THREE.DirectionalLight(0xffc3a1, 3.2);
    this.sun = sun;
    sun.position.set(-120, 190, -75); sun.castShadow = true;
    sun.shadow.mapSize.set(768, 768);
    sun.shadow.camera.left = -240; sun.shadow.camera.right = 240;
    sun.shadow.camera.top = 240; sun.shadow.camera.bottom = -240;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 520;
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
  }
  resize() {
    const width = this.container.clientWidth, height = this.container.clientHeight;
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelCap));
  }
  setQuality(level) {
    const settings = { low: [0.82, false, 512], medium: [1.05, true, 768], high: [1.35, true, 1280] }[level] ?? [1.05, true, 768];
    this.pixelCap = settings[0];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelCap));
    this.renderer.shadowMap.enabled = settings[1]; this.sun.castShadow = settings[1];
    this.sun.shadow.mapSize.set(settings[2], settings[2]); this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null; this.renderer.shadowMap.needsUpdate = true;
    console.info(`[Engine] Graphics quality: ${level}, shadows ${settings[1] ? 'on' : 'off'}`);
  }
  setWeather(index) {
    const presets = [
      { fog: '#d8a995', sky: 'linear-gradient(165deg,#bd9d9d 0%,#e6a27f 52%,#e7bd91 100%)', light: 2.5 },
      { fog: '#929fa1', sky: 'linear-gradient(165deg,#82939c 0%,#a9b1a9 55%,#b9b5a6 100%)', light: 1.4 },
      { fog: '#b9c7b9', sky: 'linear-gradient(165deg,#9bbfca 0%,#d8bca0 52%,#dfb49d 100%)', light: 3.2 }
    ];
    const preset = presets[index % presets.length];
    this.scene.fog.color.set(preset.fog); this.sun.intensity = preset.light;
    this.container.parentElement.style.background = preset.sky;
  }
  render() { this.renderer.render(this.scene, this.camera); }
  delta() { return Math.min(this.clock.getDelta(), 0.05); }
  updateFps(dt) {
    this.frameCount++; this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.lastFps = Math.round(this.frameCount / this.fpsTimer);
      const target = document.querySelector('#fps'); if (target) target.textContent = `${this.lastFps} FPS`;
      this.frameCount = 0; this.fpsTimer = 0;
    }
    return this.lastFps;
  }
}
