import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BlockDef, MapData, RampDef, World } from './maps';
import { TANKS, TANK_BY_ID, TankDef, TankModel, TankStats, buildTank } from './tanks';
import { Sfx } from './audio';
import type { Boost } from './store';

export type Mode = 'duel' | 'team' | 'ffa';

export interface Hud {
  hp: number; maxHp: number; reload: number; frags: number; damage: number;
  allies: number; enemies: number; spotted: boolean; repairs: number; repairCd: number;
  feed: { id: number; text: string; color: string }[]; time: number; speed: number;
  altitude?: number; fly?: boolean;
  hitSeq: number; hurtSeq: number; richSeq: number; hurtAngle: number;
  tankName: string; dead: boolean; msg?: string;
}
export interface Result { victory: boolean; frags: number; damage: number; time: number; tankName: string; mapName: string }

export interface GameConfig {
  canvas: HTMLCanvasElement; minimap: HTMLCanvasElement | null;
  tank: TankDef; map: MapData; mode: Mode; nick: string; boost: Boost;
  scripts: { name: string; code: string }[];
  onHud: (h: Hud) => void; onEnd: (r: Result) => void;
}

interface Ctl { thr: number; steer: number; fly: number; ax: number; ay: number; az: number; fire: boolean }
interface SuspSample { lx: number; lz: number; ly0: number; w: number; side: 1 | -1; bumpOnly: boolean }
interface AI {
  target: Unit | null; lastSeen: number; lx: number; lz: number; wpx: number; wpz: number; wpT: number;
  strafe: number; strafeT: number; errX: number; errZ: number; stuckT: number; lastX: number; lastZ: number;
  chk: number; revT: number; revSteer: number; sees: boolean; reactT: number;
}
export interface Unit {
  id: number; name: string; team: number; def: TankDef; model: TankModel; stats: TankStats;
  hp: number; maxHp: number; x: number; y: number; z: number; vy: number; heading: number; speed: number;
  turretYaw: number; gunPitch: number; reload: number; burstLeft: number; burstT: number;
  alive: boolean; isPlayer: boolean; fly: boolean;
  pitch: number; roll: number; vpitch: number; vroll: number;
  prevSpeed: number; distTrack: number; gripL: number; gripR: number; grounded: boolean; airTime: number;
  wheelOffL: number[]; wheelOffR: number[]; samples: SuspSample[]; ghBuf: Float32Array;
  trackMarkDist: number;
  hw: number; hl: number; halfSpanL: number; halfSpanW: number;
  frags: number; dmg: number; burn: number; ai?: AI; ctl: Ctl;
  vis: number; dustT: number; wreckTurret?: { vx: number; vy: number; vz: number; spin: number };
}
interface Shell { mesh: THREE.Group; vel: THREE.Vector3; owner: Unit; life: number; dmg: number; splash: number; materials: THREE.Material[] }

const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const BOT_NAMES = ['Иван', 'Борис', 'Степан', 'Mike', 'Hans', 'Олег', 'Viktor', 'Ghost', 'Тигр', 'Wolf', 'Макс', 'Ржавый'];

/** Генерирует плотную сетку опорных точек вдоль обеих гусениц + отбойники на ленивце и ведущем колесе. */
function buildSuspSamples(model: TankModel): { samples: SuspSample[]; halfSpanL: number; halfSpanW: number } {
  const g = model.gearInfo;
  const zList: number[] = [];
  const rz = g.roadZ;
  for (let i = 0; i < rz.length; i++) {
    zList.push(rz[i]);
    if (i < rz.length - 1) {
      const gap = rz[i + 1] - rz[i];
      const sub = Math.max(1, Math.ceil(gap / 0.44));
      for (let s = 1; s < sub; s++) zList.push(rz[i] + (gap * s) / sub);
    }
  }
  const primaryW = 1 / Math.max(1, zList.length * 2);
  const samples: SuspSample[] = [];
  for (const side of [1, -1] as const) {
    const lx = side * g.x;
    for (const lz of zList) {
      samples.push({ lx, lz, ly0: 0, w: primaryW, side, bumpOnly: false });
    }
    // Промежуточные и крайние отбойники на заходах к ведущему колесу и ленивцу, чтобы корма/нос не резали край трамплина
    const zMin = rz[0], zMax = rz[rz.length - 1];
    const ends = [
      { edge: g.sprocket.z < g.idler.z ? zMin : zMax, end: g.sprocket },
      { edge: g.idler.z > g.sprocket.z ? zMax : zMin, end: g.idler },
    ];
    for (const { edge, end } of ends) {
      const endLy = Math.max(0.02, end.y - end.r - g.t * 0.5);
      for (const f of [0.5, 1.0]) {
        samples.push({
          lx,
          lz: edge + (end.z - edge) * f,
          ly0: endLy * f,
          w: primaryW * 1.15,
          side,
          bumpOnly: true,
        });
      }
    }
  }
  const halfSpanL = Math.max(1.1, (rz[rz.length - 1] - rz[0]) * 0.52);
  const halfSpanW = Math.max(0.6, g.x);
  return { samples, halfSpanL, halfSpanW };
}

/* ------------------------------------------------------------ Следы гусениц */
class TrackMarks {
  mesh: THREE.InstancedMesh;
  tex: THREE.CanvasTexture;
  private idx = 0;
  private readonly max: number;
  private mtx = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private pos = new THREE.Vector3();
  private scl = new THREE.Vector3();

  constructor(scene: THREE.Scene, snow?: boolean, desert?: boolean, max = 320) {
    this.max = max;
    const c = document.createElement('canvas');
    c.width = 32; c.height = 64;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 32, 64);
    g.fillStyle = snow ? 'rgba(92,110,128,0.42)' : desert ? 'rgba(84,65,38,0.4)' : 'rgba(34,28,16,0.46)';
    for (let y = 4; y < 60; y += 12) g.fillRect(2, y, 28, 6);
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 0.92);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.scl.set(0, 0, 0);
    this.mtx.compose(this.pos, this.q, this.scl);
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, this.mtx);
    this.mesh.instanceMatrix.needsUpdate = true;
    scene.add(this.mesh);
  }

  stamp(x: number, y: number, z: number, heading: number, pitch: number, roll: number, width: number) {
    this.pos.set(x, y + 0.045, z);
    this.e.set(pitch, heading, roll);
    this.q.setFromEuler(this.e);
    this.scl.set(width, 1, 1);
    this.mtx.compose(this.pos, this.q, this.scl);
    this.mesh.setMatrixAt(this.idx, this.mtx);
    this.idx = (this.idx + 1) % this.max;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
  }
}

/* ------------------------------------------------------------ Эффекты */
class FX {
  pool: { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; s0: number; s1: number; op: number; g: number }[] = [];
  tex: THREE.CanvasTexture;
  light = new THREE.PointLight('#ffb050', 0, 42, 2);
  lightT = 0;
  constructor(scene: THREE.Scene, n = 280) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    this.tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false }));
      s.visible = false;
      scene.add(s);
      this.pool.push({ s, v: new THREE.Vector3(), life: 0, max: 1, s0: 1, s1: 1, op: 1, g: 0 });
    }
    scene.add(this.light);
  }
  spawn(p: THREE.Vector3, v: THREE.Vector3, s0: number, s1: number, life: number, color: string, op = 0.8, g = 0, add = false) {
    const f = this.pool.find((q) => q.life <= 0);
    if (!f) return;
    f.s.position.copy(p);
    f.v.copy(v);
    f.life = f.max = life;
    f.s0 = s0; f.s1 = s1; f.op = op; f.g = g;
    const m = f.s.material as THREE.SpriteMaterial;
    m.color.set(color);
    m.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.opacity = op;
    f.s.scale.setScalar(s0);
    f.s.visible = true;
  }
  flash(p: THREE.Vector3, power = 1) {
    this.light.position.copy(p);
    this.light.intensity = 60 * power;
    this.lightT = 0.12;
  }
  explode(p: THREE.Vector3, size = 1) {
    const v = new THREE.Vector3();
    for (let i = 0; i < Math.min(28, 12 * size); i++) {
      v.set((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6).multiplyScalar(size);
      this.spawn(p, v, 0.8 * size, 3.2 * size, 0.5 + Math.random() * 0.4, '#ff9a30', 0.9, 0, true);
    }
    for (let i = 0; i < Math.min(22, 10 * size); i++) {
      v.set((Math.random() - 0.5) * 3, 1 + Math.random() * 3, (Math.random() - 0.5) * 3);
      this.spawn(p, v, 1.2 * size, 5 * size, 1.5 + Math.random() * 1.2, '#2a2623', 0.65);
    }
    for (let i = 0; i < Math.min(22, 10 * size); i++) {
      v.set((Math.random() - 0.5) * 22, 4 + Math.random() * 12, (Math.random() - 0.5) * 22);
      this.spawn(p, v, 0.25, 0.08, 0.7 + Math.random() * 0.5, '#ffd27a', 1, -18, true);
    }
    this.flash(p, 1.4 * size);
  }
  spark(p: THREE.Vector3, n = 8) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set((Math.random() - 0.5) * 10, Math.random() * 8, (Math.random() - 0.5) * 10);
      this.spawn(p, v, 0.18, 0.05, 0.35 + Math.random() * 0.3, '#ffe3a0', 1, -16, true);
    }
  }
  dust(p: THREE.Vector3, color = '#a39574', n = 6, s = 1.4) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set((Math.random() - 0.5) * 2.4, 0.7 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4);
      this.spawn(p, v, 0.5 * s, 2.2 * s, 0.75 + Math.random() * 0.55, color, 0.42);
    }
  }
  waterSplash(p: THREE.Vector3, n = 10, s = 1.3) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set((Math.random() - 0.5) * 5.5, 2.5 + Math.random() * 5.2, (Math.random() - 0.5) * 5.5).multiplyScalar(s * 0.7);
      this.spawn(p, v, 0.35 * s, 1.5 * s, 0.65 + Math.random() * 0.35, '#e2f5fa', 0.65, -11);
    }
  }
  update(dt: number) {
    for (const f of this.pool) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.s.visible = false; continue; }
      const k = 1 - f.life / f.max;
      f.v.y += f.g * dt;
      f.s.position.addScaledVector(f.v, dt);
      f.v.multiplyScalar(1 - dt * 0.8);
      f.s.scale.setScalar(f.s0 + (f.s1 - f.s0) * k);
      (f.s.material as THREE.SpriteMaterial).opacity = f.op * (1 - k) * (1 - k * 0.3);
    }
    if (this.lightT > 0) {
      this.lightT -= dt;
      this.light.intensity *= 0.8;
      if (this.lightT <= 0) this.light.intensity = 0;
    }
  }
  dispose() {
    for (const f of this.pool) (f.s.material as THREE.Material).dispose();
    this.tex.dispose();
  }
}

/* ------------------------------------------------------------ Игра */
export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.3, 900);
  sun: THREE.DirectionalLight;
  world: World;
  sfx = new Sfx();
  fx: FX;
  marks: TrackMarks;
  gravity: number;
  units: Unit[] = [];
  shells: Shell[] = [];
  player!: Unit;
  input = { sx: 0, sy: 0, lookX: 0, lookY: 0, fly: 0, fire: false, repair: false };
  keys = new Set<string>();
  paused = false;
  over = false;
  time = 0;
  private camYaw = 0;
  private camElev = -0.2;
  private aim = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  private camDir = new THREE.Vector3();
  private shake = 0;
  private raf = 0;
  private last = 0;
  private hudT = 0;
  private endT = 0;
  private nextId = 1;
  private feed: { id: number; text: string; color: string; t: number }[] = [];
  private hitSeq = 0; private hurtSeq = 0; private richSeq = 0; private hurtAngle = 0;
  private repairs = 3; private repairCd = 0;
  private spottedT = 0;
  private visT = 0;
  private cleanup: (() => void)[] = [];
  private scriptCleanups: (() => void)[] = [];
  private scriptObjs: THREE.Object3D[] = [];
  private scriptTimers: number[] = [];
  // A readable arcade shell: metal body, bright nose and a short volumetric tracer.
  private shellBodyGeo = new THREE.CylinderGeometry(0.095, 0.125, 0.72, 8).rotateX(Math.PI / 2);
  private shellTipGeo = new THREE.ConeGeometry(0.125, 0.3, 8).rotateX(Math.PI / 2);
  private shellCoreGeo = new THREE.SphereGeometry(0.105, 8, 6);
  private shellTailGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.12, 8).rotateX(Math.PI / 2);
  private shellTrailGeo = new THREE.CylinderGeometry(0.025, 0.078, 2.35, 8).rotateX(Math.PI / 2);
  private pmrem: THREE.PMREMGenerator;
  private hooks: Record<string, ((e?: unknown) => void)[]> = {};
  private msg?: string;
  private msgT = 0;
  private mapCache: HTMLCanvasElement | null = null;
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();

  constructor(public cfg: GameConfig) {
    const { canvas, map, boost } = cfg;
    this.gravity = (map.gravity ?? 22) * boost.gravity;
    this.repairs = 3 + Math.round(boost.repairBonus);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = map.timeOfDay === 'night' ? 0.78 : map.timeOfDay === 'sunset' ? 1.08 : 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(map.sky);
    this.scene.fog = new THREE.FogExp2(map.sky, map.fog ?? 0.003);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = map.timeOfDay === 'night' ? 0.2 : 0.46;

    const hemiSky = map.timeOfDay === 'night' ? '#4a6490' : map.timeOfDay === 'sunset' ? '#ffc999' : '#d2e6ff';
    const hemiGnd = map.timeOfDay === 'night' ? '#1c2026' : '#5b523e';
    this.scene.add(new THREE.HemisphereLight(hemiSky, hemiGnd, map.timeOfDay === 'night' ? 0.45 : 0.75));

    const sunCol = map.sunColor ?? (map.timeOfDay === 'night' ? '#9cbaff' : map.timeOfDay === 'sunset' ? '#ffae6b' : '#fff2d8');
    const sunInt = map.sunIntensity ?? (map.timeOfDay === 'night' ? 1.05 : map.timeOfDay === 'sunset' ? 2.5 : 2.65);
    this.sun = new THREE.DirectionalLight(sunCol, sunInt);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 1; sc.far = 175;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);

    this.world = new World(map);
    this.scene.add(this.world.group);
    this.marks = new TrackMarks(this.scene, map.snow, map.desert);
    this.fx = new FX(this.scene);
    this.bakeMinimapBg();
    this.spawnAll();
    this.setupInput();
    this.setupScripts();
    this.resize();
    this.sfx.init();
    this.sfx.startEngine();
    this.emit('start');
    this.say(`Бой начался! Карта: ${map.name}`);
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ---------- Скрипты-моды (с полной очисткой) ---------- */
  emit(ev: string, data?: unknown) {
    for (const f of this.hooks[ev] ?? []) {
      try { f(data); } catch (e) { console.warn('script error', e); }
    }
  }

  private setupScripts() {
    const self = this;
    const api = {
      THREE,
      on: (ev: string, fn: (e?: unknown) => void) => { (self.hooks[ev] ||= []).push(fn); },
      onCleanup: (fn: () => void) => { self.scriptCleanups.push(fn); },
      addObject: (obj: THREE.Object3D) => { self.scene.add(obj); self.scriptObjs.push(obj); return obj; },
      setTimeout: (fn: () => void, ms: number) => {
        const id = window.setTimeout(() => { if (!self.over) try { fn(); } catch (e) { console.warn('mod timer', e); } }, ms);
        self.scriptTimers.push(id);
        return id;
      },
      setInterval: (fn: () => void, ms: number) => {
        const id = window.setInterval(() => { if (!self.paused && !self.over) try { fn(); } catch (e) { console.warn('mod interval', e); } }, Math.max(16, ms));
        self.scriptTimers.push(id);
        return id;
      },
      say: (t: string) => self.say(String(t)),
      log: (...a: unknown[]) => console.log('[mod]', ...a),
      game: {
        get player() { return self.player; },
        get units() { return self.units; },
        get shells() { return self.shells; },
        get scene() { return self.scene; },
        get world() { return self.world; },
        get time() { return self.time; },
        get gravity() { return self.gravity; },
        set gravity(g: number) { self.gravity = clamp(Number(g) || 22, 1, 80); },
        setGravity: (g: number) => { self.gravity = clamp(Number(g) || 22, 1, 80); },
        setWind: (w: number) => self.world.setWind(w),
        setSky: (color: string, fog?: number) => {
          self.scene.background = new THREE.Color(color);
          self.scene.fog = new THREE.FogExp2(color, fog ?? (self.cfg.map.fog ?? 0.003));
        },
        heightAt: (x: number, z: number) => self.world.heightAt(x, z),
        heal: (u: Unit, n: number) => { if (u.alive) u.hp = Math.min(u.maxHp, u.hp + n); },
        damage: (u: Unit, n: number, attacker?: Unit) => {
          if (!u.alive) return;
          u.hp -= n;
          if (attacker) attacker.dmg += n;
          if (u.hp <= 0) self.destroy(u, attacker ?? u);
        },
        teleport: (u: Unit, x: number, z: number, y?: number) => {
          u.x = x; u.z = z; u.y = y ?? self.world.heightAt(x, z) + 0.1; u.vy = 0;
        },
        shake: (power: number) => { self.shake = Math.max(self.shake, clamp(power, 0, 2)); },
        explode: (x: number, y: number, z: number, size = 1.2, dmg = 0, radius = 0, attacker?: Unit) => {
          const p = new THREE.Vector3(x, y, z);
          self.fx.explode(p, size);
          const d = Math.hypot(x - self.player.x, z - self.player.z);
          self.sfx.boom(clamp(1 - d / 200, 0, 1) * Math.min(1, size * 0.7));
          self.shake = Math.max(self.shake, clamp(1 - d / 65, 0, 1) * size * 0.55);
          if (dmg > 0 && radius > 0) self.applySplash(p, radius, dmg, attacker ?? self.player);
        },
        spawnBot: (tankId: string, team: number, x: number, z: number, name?: string) => {
          const def = TANK_BY_ID[tankId] ?? TANKS[4];
          const [sx, sz] = self.findSpot(x, z);
          return self.makeUnit(def, team, name ?? 'Бот ' + def.name, false, sx, sz, 0);
        },
        addBlock: (b: BlockDef) => { const m = self.world.addBlock(b); self.bakeMinimapBg(); return m; },
        addRamp: (r: RampDef) => { const m = self.world.addRamp(r); self.bakeMinimapBg(); return m; },
        sfx: self.sfx,
      },
    };
    for (const s of this.cfg.scripts) {
      try { new Function('TB', s.code)(api); }
      catch (e) { this.say(`Ошибка мода «${s.name}»: ${(e as Error).message}`); }
    }
  }

  private say(t: string) {
    this.msg = t;
    this.msgT = 3.5;
  }

  /* ---------- Создание юнитов ---------- */
  private findSpot(x: number, z: number): [number, number] {
    for (let i = 0; i < 70; i++) {
      const px = x + (i ? (Math.random() - 0.5) * i * 1.4 : 0);
      const pz = z + (i ? (Math.random() - 0.5) * i * 1.4 : 0);
      if (!this.world.data.noBounds && (Math.abs(px) > this.world.half - 6 || Math.abs(pz) > this.world.half - 6)) continue;
      const th = this.world.terrainAt(px, pz);
      const sh = this.world.heightAt(px, pz);
      let ok = Math.abs(sh - th) < 0.1 && !this.world.inWater(px, pz) && !this.world.treeAt(px, pz, 4);
      for (const u of this.units) if (Math.hypot(u.x - px, u.z - pz) < 12) ok = false;
      if (ok) return [px, pz];
    }
    return [x, z];
  }

  private makeUnit(def: TankDef, team: number, name: string, isPlayer: boolean, x: number, z: number, heading: number): Unit {
    const model = buildTank(def);
    model.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.scene.add(model.root);
    const stats = { ...def.stats };
    if (isPlayer) {
      const b = this.cfg.boost;
      stats.hp *= b.hp; stats.dmg *= b.dmg; stats.speed *= b.speed;
      stats.reload *= b.reload; stats.tspeed *= b.turretSpeed;
    }
    const sc = def.extra?.scale ? clamp(def.extra.scale, 0.35, 3) : 1;
    const { samples, halfSpanL, halfSpanW } = buildSuspSamples(model);
    const roadN = model.gearInfo.roadZ.length;
    const y0 = this.world.heightAt(x, z);
    const sn = Math.sin(heading), cs = Math.cos(heading);
    const hF = this.world.heightAt(x + sn * halfSpanL, z + cs * halfSpanL);
    const hR = this.world.heightAt(x - sn * halfSpanL, z - cs * halfSpanL);
    const hL = this.world.heightAt(x + cs * halfSpanW, z - sn * halfSpanW);
    const hRt = this.world.heightAt(x - cs * halfSpanW, z + sn * halfSpanW);
    const u: Unit = {
      id: this.nextId++, name, team, def, model, stats, hp: stats.hp, maxHp: stats.hp,
      x, y: y0, z, vy: 0, heading, speed: 0,
      turretYaw: 0, gunPitch: 0, reload: 1.2, burstLeft: 0, burstT: 0,
      alive: true, isPlayer, fly: !!def.extra?.fly,
      pitch: clamp(-Math.atan2(hF - hR, halfSpanL * 2), -0.45, 0.45),
      roll: clamp(Math.atan2(hL - hRt, halfSpanW * 2), -0.45, 0.45),
      vpitch: 0, vroll: 0, prevSpeed: 0, distTrack: 0,
      gripL: 1, gripR: 1, grounded: true, airTime: 0,
      wheelOffL: new Array(roadN).fill(0),
      wheelOffR: new Array(roadN).fill(0),
      samples, ghBuf: new Float32Array(samples.length),
      trackMarkDist: 0,
      hw: def.dims.W * sc * 0.5 * 0.82,
      hl: (def.hullL ?? def.dims.L * 0.75) * sc * 0.5,
      halfSpanL, halfSpanW,
      frags: 0, dmg: 0, burn: 0,
      ctl: { thr: 0, steer: 0, fly: 0, ax: 0, ay: 0, az: 0, fire: false },
      vis: 0, dustT: 0,
    };
    if (!isPlayer) {
      u.ai = {
        target: null, lastSeen: -99, lx: 0, lz: 0, wpx: x, wpz: z, wpT: 0, strafe: Math.random() > 0.5 ? 1 : -1, strafeT: 3,
        errX: 0, errZ: 0, stuckT: 0, lastX: x, lastZ: z, chk: Math.random() * 0.3, revT: 0, revSteer: 1, sees: false, reactT: 0,
      };
    }
    this.units.push(u);
    return u;
  }

  private spawnAll() {
    const { map, mode, tank, nick } = this.cfg;
    const half = map.size / 2 - 19;
    const pt = tank.tier || 5;
    const pool = TANKS.filter((t) => Math.abs(t.tier - pt) <= 1);
    const pick = () => pool[Math.floor(Math.random() * pool.length)] ?? TANKS[4];
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    let ni = 0;
    const place = (team: number, i: number, n: number) => {
      const custom = team === 0 ? map.spawns?.allies : map.spawns?.enemies;
      if (custom && custom[i]) {
        const [cx, cz, ch] = custom[i];
        return { x: cx, z: cz, h: ch ?? (team === 0 ? 0 : Math.PI) };
      }
      if (mode === 'ffa') {
        const a = (i / n) * Math.PI * 2 + 0.4;
        return { x: Math.sin(a) * half, z: Math.cos(a) * half, h: wrap(a + Math.PI) };
      }
      const side = team === 0 ? -1 : 1;
      const x = (i - (n - 1) / 2) * 16;
      return { x, z: side * half, h: side < 0 ? 0 : Math.PI };
    };
    const nAllies = mode === 'team' ? 3 : 1;
    const nEnemies = mode === 'duel' ? 1 : mode === 'team' ? 3 : 5;
    const spawn = (def: TankDef, team: number, name: string, isP: boolean, i: number, n: number) => {
      const p = place(team, i, mode === 'ffa' ? nEnemies + 1 : n);
      const [x, z] = this.findSpot(p.x, p.z);
      return this.makeUnit(def, team, name, isP, x, z, p.h);
    };
    if (mode === 'ffa') {
      this.player = spawn(tank, 0, nick, true, 0, 1);
      for (let i = 0; i < nEnemies; i++) spawn(pick(), i + 1, 'Бот ' + names[ni++ % names.length], false, i + 1, 1);
    } else {
      this.player = spawn(tank, 0, nick, true, 0, nAllies);
      for (let i = 1; i < nAllies; i++) spawn(pick(), 0, 'Бот ' + names[ni++ % names.length], false, i, nAllies);
      for (let i = 0; i < nEnemies; i++) spawn(pick(), 1, 'Бот ' + names[ni++ % names.length], false, i, nEnemies);
    }
    this.camYaw = this.player.heading;
    for (const u of this.units) this.syncModel(u, 0);
  }

  /* ---------- Ввод ---------- */
  private setupInput() {
    const cv = this.cfg.canvas;
    const kd = (e: KeyboardEvent) => {
      const k = e.code;
      const repeat = this.keys.has(k);
      this.keys.add(k);
      if (k === 'KeyR') this.input.repair = true;
      if (k === 'Space') { this.input.fire = true; e.preventDefault(); }
      if (k === 'Escape') this.paused = true;
      if (!repeat && !this.paused && !this.over) this.emit('key', k);
    };
    const ku = (e: KeyboardEvent) => { this.keys.delete(e.code); if (e.code === 'Space') this.input.fire = false; };
    const mm = (e: MouseEvent) => {
      if (document.pointerLockElement === cv || (e.buttons & 2)) { this.input.lookX += e.movementX; this.input.lookY += e.movementY; }
    };
    const md = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      this.sfx.init();
      if (e.button === 0) {
        if (document.pointerLockElement !== cv) { try { void cv.requestPointerLock(); } catch { /* ignore */ } }
        this.input.fire = true;
      }
    };
    const mu = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button === 0) this.input.fire = false; };
    const ctx = (e: Event) => e.preventDefault();
    const rs = () => this.resize();
    let wasLocked = false;
    const plc = () => {
      const locked = document.pointerLockElement === cv;
      if (wasLocked && !locked && !this.over) this.paused = true;
      wasLocked = locked;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('mousemove', mm);
    window.addEventListener('resize', rs);
    document.addEventListener('pointerlockchange', plc);
    cv.addEventListener('pointerdown', md);
    window.addEventListener('pointerup', mu);
    cv.addEventListener('contextmenu', ctx);
    this.cleanup.push(() => {
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      window.removeEventListener('mousemove', mm); window.removeEventListener('resize', rs);
      document.removeEventListener('pointerlockchange', plc);
      cv.removeEventListener('pointerdown', md); window.removeEventListener('pointerup', mu);
      cv.removeEventListener('contextmenu', ctx);
      if (document.pointerLockElement === cv) document.exitPointerLock();
    });
  }

  resize() {
    const cv = this.cfg.canvas;
    const w = cv.clientWidth || window.innerWidth, h = cv.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setPaused(p: boolean) { this.paused = p; if (p && document.pointerLockElement) document.exitPointerLock(); }
  mute(m: boolean) { this.sfx.muted = m; }

  /* ---------- Цикл ---------- */
  private frame = (t: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (!this.last) this.last = t;
    const dt = clamp((t - this.last) / 1000, 0, 0.05);
    this.last = t;
    if (!this.paused) this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  update(dt: number) {
    this.time += dt;
    this.world.update(this.time);
    this.msgT -= dt;
    if (this.msgT <= 0) this.msg = undefined;
    const p = this.player;

    // обзор
    this.camYaw -= this.input.lookX * 0.0032;
    this.camElev = clamp(this.camElev - this.input.lookY * 0.0028, -0.78, 0.36);
    if (this.keys.has('ArrowLeft')) this.camYaw += dt * 1.8;
    if (this.keys.has('ArrowRight')) this.camYaw -= dt * 1.8;
    if (this.keys.has('ArrowUp')) this.camElev = clamp(this.camElev + dt * 0.9, -0.78, 0.36);
    if (this.keys.has('ArrowDown')) this.camElev = clamp(this.camElev - dt * 0.9, -0.78, 0.36);
    this.input.lookX = this.input.lookY = 0;

    if (this.input.repair) { this.input.repair = false; this.useRepair(); }
    this.repairCd = Math.max(0, this.repairCd - dt);
    if (p.alive && this.cfg.boost.regen > 0) p.hp = Math.min(p.maxHp, p.hp + this.cfg.boost.regen * dt);

    // управление игроком
    if (p.alive) {
      const c = p.ctl;
      let thr = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
      let steer = (this.keys.has('KeyA') ? 1 : 0) - (this.keys.has('KeyD') ? 1 : 0);
      const { sx, sy } = this.input;
      const mag = Math.min(1, Math.hypot(sx, sy));
      if (mag > 0.12) {
        const sn = Math.sin(this.camYaw), cs = Math.cos(this.camYaw);
        const dx = sn * sy - cs * sx, dz = cs * sy + sn * sx;
        const want = Math.atan2(dx, dz);
        let diff = wrap(want - p.heading);
        if (Math.abs(diff) > 2.3 && mag > 0.5) {
          const bh = wrap(want + Math.PI);
          diff = wrap(bh - p.heading);
          steer = clamp(diff * 2.5, -1, 1);
          thr = -mag * Math.max(0.25, Math.cos(diff));
        } else {
          steer = clamp(diff * 2.5, -1, 1);
          thr = mag * Math.max(0.12, Math.cos(diff));
        }
      }
      c.thr = thr;
      c.steer = steer;
      c.fly = clamp((this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0) + this.input.fly, -1, 1);
      c.ax = this.aim.x; c.ay = this.aim.y; c.az = this.aim.z;
      c.fire = this.input.fire;
    }

    for (const u of this.units) if (u.alive && u.ai) this.think(u, dt);
    for (const u of this.units) {
      if (u.alive) {
        this.moveUnit(u, u.ctl, dt);
        this.aimAndFire(u, dt);
      } else {
        // Уничтоженный остов тоже оседает по трамплину/рельефу, а не висит в воздухе
        u.ctl.thr = u.ctl.steer = 0;
        this.stepSuspension(u, dt, 0);
      }
      this.syncModel(u, dt);
    }
    this.collideUnits();
    this.updateShells(dt);
    this.updateWrecks(dt);
    this.updateCamera(dt);
    this.fx.update(dt);
    this.emit('tick', dt);

    // видимость врагов для миникарты
    this.visT -= dt;
    if (this.visT <= 0) {
      this.visT = 0.25;
      for (const u of this.units) {
        if (u === p) continue;
        const sees = u.alive && (u.team === p.team || (p.alive && Math.hypot(u.x - p.x, u.z - p.z) < 300 && this.world.los(p.x, p.y + 2.2, p.z, u.x, u.y + 1.6, u.z)));
        u.vis = sees ? 1 : Math.max(0, u.vis - 0.25);
      }
      const seen = this.units.some((u) => u.alive && u.ai && u.ai.target === p && u.ai.sees);
      this.spottedT = seen ? this.spottedT + 0.25 : 0;
    }

    // конец боя
    if (!this.over) {
      const enemiesAlive = this.units.filter((u) => u.alive && u.team !== p.team).length;
      if (!p.alive) { this.endT += dt; if (this.endT > 3) this.finish(false); }
      else if (enemiesAlive === 0) { this.endT += dt; if (this.endT > 2) this.finish(true); }
      else this.endT = 0;
    }

    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); this.drawMinimap(); }
    this.sfx.setEngine(p.alive ? Math.abs(p.ctl.thr) + Math.abs(p.ctl.steer) * 0.4 + (p.fly ? 0.35 : 0) : 0, Math.abs(p.speed) / p.stats.speed);
  }

  private finish(victory: boolean) {
    this.over = true;
    const p = this.player;
    this.cfg.onEnd({ victory, frags: p.frags, damage: Math.round(p.dmg), time: this.time, tankName: p.def.name, mapName: this.cfg.map.name });
  }

  private useRepair() {
    const p = this.player;
    if (!p.alive || this.repairs <= 0 || this.repairCd > 0 || p.hp >= p.maxHp) return;
    this.repairs--; this.repairCd = 12;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);
    this.sfx.repair();
    this.say('Ремкомплект: +35% прочности');
    this.emit('repair', { unit: p });
  }

  /* ---------- Движение и многокатковая подвеска ---------- */
  private passable(u: Unit, nx: number, nz: number, h: number) {
    const w = this.world;
    const lim = w.data.noBounds ? 1e9 : w.half - 2;
    if (Math.abs(nx) > lim || Math.abs(nz) > lim) return false;
    if (u.fly && u.y > w.heightAt(nx, nz) + 1.4) return true;
    const sn0 = Math.sin(u.heading), cs0 = Math.cos(u.heading);
    const sn = Math.sin(h), cs = Math.cos(h);
    const sinP = Math.sin(u.pitch), sinR = Math.sin(u.roll);
    const pts: [number, number][] = [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0]];
    for (const [a, b] of pts) {
      const lx = a * u.hw * 0.94, lz = b * u.hl * 0.96;
      const ox = u.x + lx * cs0 + lz * sn0, oz = u.z - lx * sn0 + lz * cs0;
      const px = nx + lx * cs + lz * sn, pz = nz - lx * sn + lz * cs;
      const ptY = u.y - lz * sinP + lx * sinR;
      // Сравниваем с высотой именно этой точки корпуса/гусеницы, чтобы наклонённый на трамплине танк не клинил кормой
      const refY = Math.max(ptY, w.heightAt(ox, oz, ptY + 1.2)) + 0.68;
      if (w.heightAt(px, pz, ptY + 1.1) > refY) return false;
    }
    if (w.treeAt(nx, nz, u.hw * 0.78)) return false;
    return true;
  }

  private moveUnit(u: Unit, c: Ctl, dt: number) {
    const st = u.stats;
    const inWater = this.world.hasWater && u.y < this.world.waterLevel - 0.08;
    const waterDrag = inWater ? clamp(1 - (this.world.waterLevel - u.y) * 0.24, 0.55, 0.96) : 1;

    if (u.fly) {
      const target = c.thr >= 0 ? c.thr * st.speed : c.thr * st.speed * 0.6;
      u.speed += clamp(target - u.speed, -14 * dt, 10 * dt);
      u.heading += c.steer * st.turn * 1.15 * dt;
      const fx = Math.sin(u.heading), fz = Math.cos(u.heading);
      const nx = u.x + fx * u.speed * dt, nz = u.z + fz * u.speed * dt;
      if (this.passable(u, nx, nz, u.heading)) { u.x = nx; u.z = nz; }
      else u.speed *= 0.4;
      const minY = this.world.heightAt(u.x, u.z) + 0.05;
      const targetVy = c.fly * 11;
      u.vy += (targetVy - u.vy) * Math.min(1, dt * 4.5);
      u.y += u.vy * dt;
      if (u.y < minY) { u.y = minY; u.vy = Math.max(0, u.vy); }
      u.y = Math.min(u.y, 65);
      const pT = clamp((u.speed / st.speed) * 0.24, -0.32, 0.32);
      const rT = clamp(-c.steer * (0.22 + 0.14 * Math.abs(u.speed / st.speed)), -0.38, 0.38);
      u.pitch += (pT - u.pitch) * Math.min(1, dt * 4.5);
      u.roll += (rT - u.roll) * Math.min(1, dt * 4.5);
      u.vpitch = u.vroll = 0;
      u.grounded = u.y <= minY + 0.12;
      u.gripL = u.gripR = u.grounded ? 1 : 0;
      const hang = u.grounded ? 0 : -0.22;
      for (let i = 0; i < u.wheelOffL.length; i++) {
        u.wheelOffL[i] += (hang - u.wheelOffL[i]) * Math.min(1, dt * 8);
        u.wheelOffR[i] += (hang - u.wheelOffR[i]) * Math.min(1, dt * 8);
      }
      u.prevSpeed = u.speed;
      return;
    }

    const totalGrip = Math.max(u.gripL, u.gripR) * 0.55 + (u.gripL + u.gripR) * 0.225;
    const hasTraction = totalGrip > 0.08;
    const slope = clamp(Math.sin(-u.pitch), -0.62, 0.62);
    const maxF = st.speed * waterDrag * (1 - clamp(slope * 0.78, -0.28, 0.52));
    const target = c.thr >= 0 ? c.thr * maxF : c.thr * st.speed * waterDrag * 0.52;
    if (hasTraction) {
      const gripScale = 0.35 + 0.65 * totalGrip;
      const accel = (c.thr !== 0 && Math.sign(c.thr) !== Math.sign(u.speed) && Math.abs(u.speed) > 0.6 ? 11.5 : 5.6) * gripScale;
      const decel = 9.5 * gripScale;
      u.speed += clamp(target - u.speed, -decel * dt, accel * dt);
      // Гравитационное скатывание на крутом склоне при отпущенном газе
      if (Math.abs(c.thr) < 0.05 && Math.abs(slope) > 0.14) {
        u.speed -= Math.sin(-u.pitch) * this.gravity * 0.28 * dt;
      }
    } else {
      u.speed *= Math.exp(-0.18 * dt);
    }

    const trn = st.turn * (1 - 0.36 * Math.min(1, Math.abs(u.speed) / st.speed));
    u.heading += (hasTraction ? c.steer * (0.4 + 0.6 * totalGrip) : c.steer * 0.05) * trn * dt;

    const fx = Math.sin(u.heading), fz = Math.cos(u.heading);
    const nx = u.x + fx * u.speed * dt, nz = u.z + fz * u.speed * dt;
    if (this.passable(u, nx, nz, u.heading)) { u.x = nx; u.z = nz; }
    else if (this.passable(u, nx, u.z, u.heading)) { u.x = nx; u.speed *= 0.88; }
    else if (this.passable(u, u.x, nz, u.heading)) { u.z = nz; u.speed *= 0.88; }
    else u.speed *= 0.35;

    // Реальные торсионные импульсы корпуса от ускорения/торможения и поворота
    const acc = (u.speed - u.prevSpeed) / Math.max(dt, 1e-3);
    u.prevSpeed = u.speed;
    if (hasTraction) {
      u.vpitch -= clamp(acc, -16, 16) * 0.042 * dt;
      u.vroll -= clamp(c.steer * u.speed, -15, 15) * 0.026 * dt;
    }

    u.distTrack += Math.abs(u.speed) * dt + Math.abs(c.steer) * dt * 1.4;
    const speedRatio = clamp(Math.abs(u.speed) / st.speed, 0, 1.3);
    this.stepSuspension(u, dt, speedRatio);

    // Следы гусениц (для игрока, чтобы беречь производительность)
    if (u.isPlayer && (u.gripL > 0.25 || u.gripR > 0.25) && !inWater) {
      u.trackMarkDist += Math.abs(u.speed) * dt + Math.abs(c.steer * trn) * u.halfSpanW * dt;
      if (u.trackMarkDist >= 0.78) {
        u.trackMarkDist = 0;
        const cs = fz, sn = fx, g = u.model.gearInfo;
        const zOff = -u.halfSpanL * 0.55 * (u.speed >= 0 ? 1 : -1);
        for (const side of [1, -1] as const) {
          if ((side > 0 ? u.gripL : u.gripR) < 0.25) continue;
          const lx = side * g.x;
          const mx = u.x + lx * cs + zOff * sn, mz = u.z - lx * sn + zOff * cs;
          const my = this.world.heightAt(mx, mz, u.y + 1.4);
          const ptY = u.y - zOff * Math.sin(u.pitch) + lx * Math.sin(u.roll);
          if (Math.abs(my - ptY) < 0.32) {
            this.marks.stamp(mx, my, mz, u.heading, u.pitch, u.roll, g.w * 0.92);
          }
        }
      }
    }

    // Пыль из-под гусениц или водные брызги
    u.dustT -= dt;
    if (u.dustT <= 0 && (Math.abs(u.speed) > 1.8 || (inWater && Math.abs(c.steer) > 0.5)) && hasTraction) {
      u.dustT = inWater ? 0.08 : 0.11;
      const cs = fz, sn = fx, g = u.model.gearInfo;
      const side = Math.random() > 0.5 ? 1 : -1;
      const lz = -u.halfSpanL * Math.sign(u.speed || 1);
      const px = u.x + side * g.x * cs + lz * sn;
      const pz = u.z - side * g.x * sn + lz * cs;
      if (inWater) {
        this.fx.waterSplash(this.tmpV.set(px, this.world.waterLevel + 0.08, pz), 3, 0.75 + speedRatio * 0.4);
      } else {
        const col = this.world.data.snow ? '#e8eef2' : this.world.data.desert ? '#c2ad84' : '#9c8d6a';
        this.fx.dust(this.tmpV.set(px, this.world.heightAt(px, pz, u.y + 1.2) + 0.18, pz), col, 1, 0.95 + speedRatio * 0.35);
      }
    }
  }

  /**
   * Настоящая многоопорная торсионная подвеска:
   * - каждый участок левой и правой гусеницы опирается на свою реальную высоту поверхности;
   * - при выезде носа за край трамплина задние катки не проваливаются внутрь — возникает
   *   честный опрокидывающий момент вокруг кромки;
   * - в воздухе угловая скорость сохраняется без мгновенного выравнивания;
   * - каждый опорный каток получает собственное вертикальное смещение для анимации и деформации ленты.
   */
  private stepSuspension(u: Unit, dt: number, speedRatio: number) {
    if (dt <= 0) return;
    const susp = u.def.extra?.suspension;
    const travel = clamp(susp?.travel ?? 0.26, 0.08, 0.6);
    const stiffMul = clamp(susp?.stiffness ?? 1, 0.35, 2.8);
    const dampMul = clamp(susp?.damping ?? 1, 0.25, 2.8);

    const sag = 0.14;
    const maxUp = travel * 0.82;
    const gAcc = this.gravity;
    const K = (gAcc / sag) * stiffMul;
    const D = 2 * 0.43 * Math.sqrt(K) * dampMul;
    const Ipitch = u.halfSpanL * u.halfSpanL * 0.34;
    const Iroll = u.halfSpanW * u.halfSpanW * 0.56;

    const sn = Math.sin(u.heading), cs = Math.cos(u.heading);
    const samples = u.samples;
    const nS = samples.length;
    const ghBuf = u.ghBuf;
    const maxYQuery = u.y + 2.2;
    for (let i = 0; i < nS; i++) {
      const s = samples[i];
      const wx = u.x + s.lx * cs + s.lz * sn;
      const wz = u.z - s.lx * sn + s.lz * cs;
      ghBuf[i] = this.world.heightAt(wx, wz, maxYQuery);
    }

    const prevVy = u.vy;
    const sub = Math.max(2, Math.min(6, Math.ceil(dt / 0.01)));
    const h = dt / sub;
    let lastL = 0, lastR = 0, totalL = 0, totalR = 0;
    for (let i = 0; i < nS; i++) {
      if (!samples[i].bumpOnly) { if (samples[i].side > 0) totalL++; else totalR++; }
    }

    for (let step = 0; step < sub; step++) {
      const sinP = Math.sin(u.pitch), cosP = Math.cos(u.pitch);
      const sinR = Math.sin(u.roll), cosR = Math.cos(u.roll);
      let ay = -gAcc, apitch = 0, aroll = 0;
      let cL = 0, cR = 0;

      for (let i = 0; i < nS; i++) {
        const s = samples[i];
        const gh = ghBuf[i];
        const wy = u.y + s.ly0 - s.lz * sinP + s.lx * sinR;
        const comp = s.bumpOnly ? (gh - wy) : (gh - wy + sag);
        if (comp <= 0) continue;
        const vwy = u.vy - s.lz * cosP * u.vpitch + s.lx * cosR * u.vroll;
        let f: number;
        if (s.bumpOnly) {
          f = s.w * (K * 4.0 * comp - D * 1.45 * vwy);
        } else {
          const over = comp - (sag + maxUp * 0.72);
          const bump = over > 0 ? K * 5.2 * over : 0;
          f = s.w * (K * comp + bump - D * vwy);
          if (s.side > 0) cL++; else cR++;
        }
        if (f <= 0) continue;
        const maxF = gAcc * 11 * s.w;
        if (f > maxF) f = maxF;
        ay += f;
        apitch += (-s.lz * cosP * f) / Ipitch;
        aroll += (s.lx * cosR * f) / Iroll;
      }

      u.vy += ay * h;
      u.vpitch += apitch * h;
      u.vroll += aroll * h;
      const rotDrag = cL + cR > 0 ? Math.exp(-1.1 * h) : Math.exp(-0.42 * h);
      u.vpitch *= rotDrag;
      u.vroll *= rotDrag;

      u.y += u.vy * h;
      u.pitch += u.vpitch * h;
      u.roll += u.vroll * h;

      // Жёсткое 3-проходное решение непроникновения: задняя/передняя часть гусеницы не тонет в ребре трамплина
      for (let it = 0; it < 3; it++) {
        const sp = Math.sin(u.pitch), sr = Math.sin(u.roll);
        for (let i = 0; i < nS; i++) {
          const s = samples[i];
          const gh = ghBuf[i];
          const wy = u.y + s.ly0 - s.lz * sp + s.lx * sr;
          const allow = s.bumpOnly ? 0.015 : maxUp * 0.58;
          const pen = gh - wy - allow;
          if (pen <= 0) continue;
          const invM = 1 + (s.lz * s.lz) / Ipitch + (s.lx * s.lx) / Iroll;
          const imp = (pen * 0.82) / invM;
          u.y += imp;
          u.pitch += (-s.lz * imp) / Ipitch;
          u.roll += (s.lx * imp) / Iroll;
          const vwy = u.vy - s.lz * u.vpitch + s.lx * u.vroll;
          if (vwy < 0) {
            const j = (-vwy * 1.02) / invM;
            u.vy += j;
            u.vpitch += (-s.lz * j) / Ipitch;
            u.vroll += (s.lx * j) / Iroll;
          }
          if (!s.bumpOnly) { if (s.side > 0) cL = Math.max(cL, 1); else cR = Math.max(cR, 1); }
        }
      }

      if (u.pitch > 0.78) { u.pitch = 0.78; if (u.vpitch > 0) u.vpitch = 0; }
      else if (u.pitch < -0.78) { u.pitch = -0.78; if (u.vpitch < 0) u.vpitch = 0; }
      if (u.roll > 0.66) { u.roll = 0.66; if (u.vroll > 0) u.vroll = 0; }
      else if (u.roll < -0.66) { u.roll = -0.66; if (u.vroll < 0) u.vroll = 0; }

      lastL = cL; lastR = cR;
    }

    u.gripL = totalL ? clamp(lastL / totalL, 0, 1) : 0;
    u.gripR = totalR ? clamp(lastR / totalR, 0, 1) : 0;
    const nowGrounded = lastL + lastR > 0;
    if (nowGrounded && !u.grounded && u.airTime > 0.28 && prevVy < -3.8) {
      const impact = -prevVy;
      const inWater = this.world.hasWater && u.y < this.world.waterLevel + 0.1;
      const p = this.tmpV.set(u.x, (inWater ? this.world.waterLevel : u.y) + 0.25, u.z);
      if (inWater) {
        this.fx.waterSplash(p, 16, clamp(impact / 7, 0.9, 2));
        if (u.isPlayer) this.sfx.splash(clamp(impact / 9, 0.35, 1));
      } else {
        const col = this.world.data.snow ? '#e8eef2' : this.world.data.desert ? '#c2ad84' : '#a39574';
        this.fx.dust(p, col, 10, clamp(impact / 5, 1.1, 2.4));
        if (u.isPlayer) this.sfx.thud(clamp(impact / 10, 0.3, 1));
      }
      if (u.isPlayer) this.shake = Math.max(this.shake, clamp(impact / 18, 0.14, 0.55));
      this.emit('land', { unit: u, impact });
    }
    u.grounded = nowGrounded;
    u.airTime = nowGrounded ? 0 : u.airTime + dt;

    // Индивидуальный ход каждого опорного катка (свободное свисание над обрывом, сжатие на кочках + дрожь траков)
    const g = u.model.gearInfo;
    const sp = Math.sin(u.pitch), sr = Math.sin(u.roll);
    const kUp = 1 - Math.exp(-34 * dt);
    const kDown = 1 - Math.exp(-12.5 * dt);
    for (let i = 0; i < g.roadZ.length; i++) {
      const lz = g.roadZ[i];
      for (const side of [1, -1] as const) {
        const lx = side * g.x;
        const wx = u.x + lx * cs + lz * sn;
        const wz = u.z - lx * sn + lz * cs;
        const wy = u.y - lz * sp + lx * sr;
        const gh = this.world.heightAt(wx, wz, u.y + 1.8);
        const diff = gh - wy;
        const touching = diff > -travel + 0.025;
        const rumble = touching && speedRatio > 0.08
          ? Math.sin(u.distTrack * 15 + i * 2.15 + (side > 0 ? 0 : 1.1)) * 0.015 * speedRatio
          : 0;
        const want = clamp(diff + rumble, -travel, maxUp);
        const arr = side > 0 ? u.wheelOffL : u.wheelOffR;
        const cur = arr[i];
        arr[i] = cur + (want - cur) * (want > cur ? kUp : kDown);
      }
    }
  }

  private collideUnits() {
    const us = this.units;
    for (let i = 0; i < us.length; i++) {
      for (let j = i + 1; j < us.length; j++) {
        const a = us[i], b = us[j];
        if (!a.alive && !b.alive) continue;
        if (Math.abs(a.y - b.y) > 1.8) continue;
        const ca = this.circles(a), cb = this.circles(b);
        let px = 0, pz = 0, hit = false;
        for (const p of ca) for (const q of cb) {
          const dx = q[0] - p[0], dz = q[1] - p[1];
          const d = Math.hypot(dx, dz), min = p[2] + q[2];
          if (d < min && d > 0.001) { px -= (dx / d) * (min - d); pz -= (dz / d) * (min - d); hit = true; }
        }
        if (!hit) continue;
        const n = ca.length * cb.length;
        px /= n * 0.6; pz /= n * 0.6;
        const wa = a.alive ? (b.alive ? 0.5 : 1) : 0, wb = b.alive ? (a.alive ? 0.5 : 1) : 0;
        const tryMove = (u: Unit, mx: number, mz: number) => {
          if (mx * mx + mz * mz > 1) { const l = Math.hypot(mx, mz); mx /= l; mz /= l; }
          if (this.passable(u, u.x + mx, u.z + mz, u.heading)) { u.x += mx; u.z += mz; }
          u.speed *= 0.97;
        };
        if (wa) tryMove(a, px * wa, pz * wa);
        if (wb) tryMove(b, -px * wb, -pz * wb);
      }
    }
  }

  private circles(u: Unit): [number, number, number][] {
    const sn = Math.sin(u.heading), cs = Math.cos(u.heading), r = u.hw * 0.95;
    const o = [-u.hl + r, 0, u.hl - r];
    return o.map((k) => [u.x + sn * k, u.z + cs * k, r]);
  }

  private syncModel(u: Unit, dt: number) {
    const m = u.model;
    m.root.position.set(u.x, u.y, u.z);
    m.root.rotation.y = u.heading;
    m.hull.rotation.set(u.pitch, 0, u.roll);
    if (u.alive) {
      m.turret.rotation.y = u.turretYaw;
      m.gunPivot.rotation.x = -u.gunPitch;
      const v = u.speed, w = u.ctl.steer * u.stats.turn * u.halfSpanW;
      const speedRatio = clamp((Math.abs(v) + Math.abs(w) * 0.5) / u.stats.speed, 0, 1.3);
      m.step(dt, v - w, v + w, u.wheelOffL, u.wheelOffR, speedRatio);
    } else {
      m.step(dt, 0, 0, u.wheelOffL, u.wheelOffR, 0);
    }
  }

  /* ---------- Орудие ---------- */
  private aimAndFire(u: Unit, dt: number) {
    const c = u.ctl, st = u.stats;
    const want = Math.atan2(c.ax - u.x, c.az - u.z);
    const local = wrap(want - u.heading);
    const err = wrap(local - u.turretYaw);
    const maxStep = st.tspeed * dt;
    u.turretYaw = wrap(u.turretYaw + clamp(err, -maxStep, maxStep));
    const gp = this.tmpV2;
    u.model.gunPivot.getWorldPosition(gp);
    const horiz = Math.hypot(c.ax - gp.x, c.az - gp.z);
    const hullSlopeAlongGun = -u.pitch * Math.cos(u.turretYaw) - u.roll * Math.sin(u.turretYaw);
    const wantP = clamp(
      Math.atan2(c.ay - gp.y, Math.max(horiz, 0.1)) - hullSlopeAlongGun,
      (-st.gunDown * Math.PI) / 180,
      (st.gunUp * Math.PI) / 180,
    );
    u.gunPitch += clamp(wantP - u.gunPitch, -maxStep * 0.75, maxStep * 0.75);
    u.reload = Math.max(0, u.reload - dt);
    if (u.burstLeft > 0) {
      u.burstT -= dt;
      if (u.burstT <= 0) {
        u.burstLeft--;
        u.burstT = 0.17;
        this.spawnShot(u, Math.abs(err) < 0.06);
      }
    } else if (c.fire && u.reload <= 0) {
      u.reload = u.stats.reload;
      const burst = Math.max(1, u.def.extra?.burst ?? 1);
      u.burstLeft = burst - 1;
      u.burstT = 0.17;
      this.spawnShot(u, Math.abs(err) < 0.06);
    }
  }

  private spawnShot(u: Unit, aligned: boolean) {
    u.model.root.updateMatrixWorld(true);
    const mp = new THREE.Vector3(), dir = new THREE.Vector3();
    u.model.muzzle.getWorldPosition(mp);
    u.model.muzzle.getWorldDirection(dir);
    if (u.isPlayer && aligned) {
      const to = new THREE.Vector3(u.ctl.ax, u.ctl.ay, u.ctl.az).sub(mp);
      if (to.length() > 4) { to.normalize(); if (to.angleTo(dir) < 0.1) dir.copy(to); }
    }
    if (!u.isPlayer) {
      const spread = 0.012 + Math.random() * 0.012;
      dir.x += (Math.random() - 0.5) * spread * 2;
      dir.y += (Math.random() - 0.5) * spread * 2;
      dir.z += (Math.random() - 0.5) * spread * 2;
      dir.normalize();
    }
    const color = u.def.extra?.shellColor ?? (u.team === this.player.team ? '#62e8ff' : '#ffb45f');
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#d9e4eb', metalness: 0.72, roughness: 0.27, emissive: color, emissiveIntensity: 0.22,
    });
    const tipMat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const coreMat = new THREE.MeshBasicMaterial({ color: '#fff4d2', toneMapped: false });
    const trailMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const mesh = new THREE.Group();
    const tracer = new THREE.Mesh(this.shellTrailGeo, trailMat);
    tracer.position.z = -0.72;
    tracer.renderOrder = 2;
    const body = new THREE.Mesh(this.shellBodyGeo, bodyMat);
    body.position.z = 0.02;
    const tail = new THREE.Mesh(this.shellTailGeo, bodyMat);
    tail.position.z = -0.34;
    const tip = new THREE.Mesh(this.shellTipGeo, tipMat);
    tip.position.z = 0.42;
    const core = new THREE.Mesh(this.shellCoreGeo, coreMat);
    core.position.z = 0.52;
    mesh.add(tracer, body, tail, tip, core);
    mesh.position.copy(mp);
    dir.normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    mesh.scale.setScalar(clamp(Math.sqrt(u.stats.dmg / 160), 0.82, 1.42));
    this.scene.add(mesh);
    const speed = (u.def.extra?.shellSpeed ?? 175) * (u.isPlayer ? this.cfg.boost.shellSpeed : 1);
    const splash = (u.def.extra?.splash ?? 0) + (u.isPlayer ? this.cfg.boost.splash : 0);
    const shell: Shell = {
      mesh, vel: dir.multiplyScalar(speed), owner: u, life: 2.5, dmg: u.stats.dmg, splash,
      materials: [bodyMat, tipMat, coreMat, trailMat],
    };
    this.shells.push(shell);
    u.model.kick();
    // Реалистичная отдача подвески с проекцией на направление ствола
    const kick = (u.def.extra?.recoilForce ?? 1) * clamp(u.stats.dmg / 220, 0.45, 2.2) * 0.92;
    u.vpitch -= Math.cos(u.turretYaw) * kick;
    u.vroll -= Math.sin(u.turretYaw) * kick * 1.15;
    this.fx.flash(mp, 1);
    const v = new THREE.Vector3();
    for (let i = 0; i < 7; i++) {
      v.copy(dir).normalize().multiplyScalar(6 + Math.random() * 10).add(this.tmpV.set((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3));
      this.fx.spawn(mp, v, 0.6, 2.6, 0.48 + Math.random() * 0.38, i < 3 ? '#ffc060' : '#8a8680', i < 3 ? 0.9 : 0.5, 0, i < 3);
    }
    const dist = u.isPlayer ? 0 : Math.hypot(u.x - this.player.x, u.z - this.player.z);
    const vol = clamp(1 - dist / 220, 0, 1);
    this.sfx.shot(vol, u.stats.dmg / 250);
    if (u.isPlayer) this.shake = Math.max(this.shake, 0.38);
    else if (dist < 40) this.shake = Math.max(this.shake, 0.08);
    this.emit('fire', { unit: u, shell });
  }

  private unitHit(u: Unit, p: THREE.Vector3): { lx: number; lz: number } | null {
    const dx = p.x - u.x, dz = p.z - u.z;
    const sn = Math.sin(u.heading), cs = Math.cos(u.heading);
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    if (Math.abs(lx) < u.hw * 1.08 && Math.abs(lz) < u.hl && p.y > u.y && p.y < u.y + u.model.dims.H * 0.85) return { lx, lz };
    return null;
  }

  private applySplash(p: THREE.Vector3, radius: number, baseDmg: number, attacker: Unit, skip?: Unit) {
    for (const u of this.units) {
      if (!u.alive || u === skip) continue;
      const d = Math.hypot(u.x - p.x, u.y + 1.1 - p.y, u.z - p.z);
      if (d > radius) continue;
      const falloff = 1 - d / radius;
      const dmg = Math.round(baseDmg * (0.25 + 0.65 * falloff));
      if (dmg <= 0) continue;
      u.hp -= dmg;
      if (u !== attacker) attacker.dmg += dmg;
      if (attacker === this.player && u !== this.player) {
        this.hitSeq++;
        if (this.cfg.boost.vampirism > 0) attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * this.cfg.boost.vampirism);
      }
      if (u === this.player) {
        this.hurtSeq++;
        this.hurtAngle = wrap(Math.atan2(p.x - u.x, p.z - u.z) - this.camYaw);
        this.shake = Math.max(this.shake, 0.55 * falloff);
      }
      this.emit('hit', { attacker, victim: u, dmg });
      if (u.hp <= 0) this.destroy(u, attacker);
    }
  }

  private updateShells(dt: number) {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      const dist = s.vel.length() * dt;
      const n = Math.max(1, Math.ceil(dist / 0.75));
      const step = s.vel.clone().multiplyScalar(dt / n);
      const p = s.mesh.position;
      let done = s.life <= 0;
      for (let k = 0; k < n && !done; k++) {
        p.add(step);
        if (this.world.hasWater && p.y <= this.world.waterLevel && this.world.inWater(p.x, p.z)) {
          this.fx.waterSplash(p, 12, 1.25);
          const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
          this.sfx.splash(clamp(1 - d / 140, 0, 1));
          if (s.splash > 0) this.applySplash(p, s.splash, s.dmg, s.owner);
          done = true; break;
        }
        if (p.y < this.world.heightAt(p.x, p.z)) {
          this.impact(p, s.splash);
          if (s.splash > 0) this.applySplash(p, s.splash, s.dmg, s.owner);
          done = true; break;
        }
        if (this.world.treeAt(p.x, p.z, 0.2) && p.y < this.world.terrainAt(p.x, p.z) + 3.4) {
          this.impact(p, s.splash);
          if (s.splash > 0) this.applySplash(p, s.splash, s.dmg, s.owner);
          done = true; break;
        }
        for (const u of this.units) {
          if (u === s.owner && s.life > 2.3) continue;
          if (!u.alive && Math.hypot(u.x - p.x, u.z - p.z) > 6) continue;
          const h = this.unitHit(u, p);
          if (h) {
            this.hitUnit(u, s, p, h);
            if (s.splash > 0) this.applySplash(p, s.splash, s.dmg * 0.7, s.owner, u);
            done = true; break;
          }
        }
      }
      if (done) {
        this.scene.remove(s.mesh);
        s.materials.forEach((material) => material.dispose());
        this.shells.splice(i, 1);
      }
    }
  }

  private impact(p: THREE.Vector3, splash = 0) {
    if (splash > 0) {
      this.fx.explode(p, clamp(splash / 4.2, 0.7, 2.2));
      const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
      this.sfx.boom(clamp(1 - d / 160, 0, 1) * 0.7);
      return;
    }
    const col = this.world.data.snow ? '#e8eef2' : this.world.data.desert ? '#c2ad84' : '#a39574';
    this.fx.dust(p, col, 6, 1.6);
    this.fx.spark(p, 5);
    const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
    this.sfx.hit(clamp(1 - d / 120, 0, 1) * 0.6);
  }

  private hitUnit(u: Unit, s: Shell, p: THREE.Vector3, h: { lx: number; lz: number }) {
    const att = s.owner;
    if (!u.alive) { this.fx.explode(p, 0.4); return; }
    const front = h.lz > u.hl * 0.45, rear = h.lz < -u.hl * 0.45;
    const tierDiff = u.def.tier - att.def.tier;
    const bounceChance = (front && tierDiff > 0 ? Math.min(0.6, 0.15 * tierDiff) : 0) + (u === this.player ? this.cfg.boost.bounceBonus : 0);
    if (front && bounceChance > 0 && Math.random() < bounceChance) {
      this.fx.spark(p, 14);
      const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
      this.sfx.ricochet(clamp(1 - d / 150, 0, 1));
      if (u === this.player) { this.richSeq++; this.say('Рикошет!'); }
      if (att === this.player) { this.richSeq++; this.say('Рикошет — снаряд не пробил'); }
      return;
    }
    const mul = front ? 0.82 : rear ? 1.25 : 1;
    const dmg = Math.round(s.dmg * mul * (0.85 + Math.random() * 0.3));
    u.hp -= dmg;
    att.dmg += dmg;
    // Качнём корпус цели от попадания снаряда
    const ang = Math.atan2(p.x - u.x, p.z - u.z) - u.heading;
    u.vpitch -= Math.cos(ang) * 0.45;
    u.vroll -= Math.sin(ang) * 0.55;
    this.fx.explode(p, 0.55);
    const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
    this.sfx.boom(clamp(1 - d / 160, 0, 1) * 0.7);
    this.sfx.hit(clamp(1 - d / 160, 0, 1));
    if (att === this.player && u !== this.player) {
      this.hitSeq++;
      if (this.cfg.boost.vampirism > 0) att.hp = Math.min(att.maxHp, att.hp + dmg * this.cfg.boost.vampirism);
    }
    if (u === this.player) {
      this.hurtSeq++;
      this.hurtAngle = wrap(Math.atan2(att.x - u.x, att.z - u.z) - this.camYaw);
      this.shake = Math.max(this.shake, 0.7);
    }
    if (u.ai) { u.ai.lastSeen = this.time; u.ai.target = att; u.ai.lx = att.x; u.ai.lz = att.z; }
    this.emit('hit', { attacker: att, victim: u, dmg });
    if (u.hp <= 0) this.destroy(u, att);
  }

  private destroy(u: Unit, killer: Unit) {
    u.alive = false; u.hp = 0; u.burn = 25; u.speed = 0; u.burstLeft = 0;
    u.ctl.thr = u.ctl.steer = 0; u.ctl.fire = false;
    u.model.char();
    if (killer !== u && (killer.team !== u.team || this.cfg.mode === 'ffa')) killer.frags++;
    const pos = new THREE.Vector3(u.x, u.y + 1.2, u.z);
    this.fx.explode(pos, 2.2);
    this.shake = Math.max(this.shake, clamp(1 - Math.hypot(u.x - this.player.x, u.z - this.player.z) / 80, 0, 1));
    const t = u.model.turret;
    u.wreckTurret = { vx: (Math.random() - 0.5) * 5, vy: 9 + Math.random() * 4, vz: (Math.random() - 0.5) * 5, spin: (Math.random() - 0.5) * 6 };
    this.scene.attach(t);
    const mine = u === this.player;
    this.feed.push({
      id: this.nextId++,
      text: `${killer.name} ▸ ${u.name} (${u.def.name})`,
      color: killer === this.player ? '#ffe14d' : mine ? '#ff6b5e' : '#ffffff',
      t: this.time,
    });
    this.sfx.boom(clamp(1 - Math.hypot(u.x - this.player.x, u.z - this.player.z) / 220, 0, 1));
    this.emit('kill', { killer, victim: u });
  }

  private updateWrecks(dt: number) {
    for (const u of this.units) {
      if (u.alive) continue;
      const w = u.wreckTurret;
      if (w) {
        const t = u.model.turret;
        w.vy -= this.gravity * 0.9 * dt;
        t.position.x += w.vx * dt; t.position.y += w.vy * dt; t.position.z += w.vz * dt;
        t.rotation.y += w.spin * dt; t.rotation.x += w.spin * 0.4 * dt;
        const gy = this.world.heightAt(t.position.x, t.position.z);
        if (t.position.y < gy + 0.65) {
          t.position.y = gy + 0.65;
          if (Math.abs(w.vy) > 4) { w.vy = -w.vy * 0.3; w.vx *= 0.5; w.vz *= 0.5; w.spin *= 0.5; this.fx.dust(t.position, '#8a7d5e', 6, 2); }
          else u.wreckTurret = undefined;
        }
      }
      if (u.burn > 0) {
        u.burn -= dt;
        if (Math.random() < dt * 14) {
          this.tmpV.set(u.x + (Math.random() - 0.5) * 2, u.y + 1.6, u.z + (Math.random() - 0.5) * 3);
          this.fx.spawn(this.tmpV, this.tmpV2.set(0.3, 2.4, 0.2), 0.8, 3.4, 2.2, '#1f1d1b', 0.55);
          if (Math.random() < 0.5) this.fx.spawn(this.tmpV, this.tmpV2.set(0, 1.8, 0), 0.7, 0.2, 0.5, '#ff7a1a', 0.9, 0, true);
        }
      }
    }
  }

  /* ---------- Камера и прицел ---------- */
  private updateCamera(dt: number) {
    const p = this.player;
    const cam = this.camera;
    const tgt = this.tmpV.set(p.x, p.y + p.model.dims.H * 0.55, p.z);
    const ce = Math.cos(this.camElev);
    this.camDir.set(Math.sin(this.camYaw) * ce, Math.sin(this.camElev), Math.cos(this.camYaw) * ce);
    let dist = 9.2 + uLen(p) * 0.55;
    const base = tgt.clone().add(new THREE.Vector3(0, 1.5, 0));
    for (let k = 0; k < 8; k++) {
      const cp = base.clone().addScaledVector(this.camDir, -dist);
      const minH = this.world.heightAt(cp.x, cp.z) + 0.85;
      if (cp.y > minH) { this.camPos.copy(cp); break; }
      dist *= 0.82;
      this.camPos.copy(base).addScaledVector(this.camDir, -dist);
      this.camPos.y = Math.max(this.camPos.y, this.world.heightAt(this.camPos.x, this.camPos.z) + 0.85);
    }
    cam.position.copy(this.camPos);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (this.shake > 0) {
      cam.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.shake * 0.35));
    }
    cam.lookAt(cam.position.clone().add(this.camDir));

    // 3D-рейкастинг прицела из центра экрана
    const o = this.camPos, d = this.camDir;
    const q = new THREE.Vector3();
    let hit = false, last = 0;
    const maxD = 350;
    for (let t = 4; t < maxD; t += 1.5 + t * 0.012) {
      q.copy(o).addScaledVector(d, t);
      let h = q.y < this.world.heightAt(q.x, q.z);
      if (!h) {
        for (const u of this.units) {
          if (u === p || (!u.alive && Math.hypot(u.x - q.x, u.z - q.z) > 8)) continue;
          if (this.unitHit(u, q)) { h = true; break; }
        }
      }
      if (!h && q.y < this.world.terrainAt(q.x, q.z) + 3.5 && this.world.treeAt(q.x, q.z, 0.2)) h = true;
      if (h) {
        let lo = last, hi = t;
        for (let i = 0; i < 6; i++) {
          const mid = (lo + hi) / 2;
          q.copy(o).addScaledVector(d, mid);
          const hh = q.y < this.world.heightAt(q.x, q.z) || this.units.some((u) => u !== p && this.unitHit(u, q));
          if (hh) hi = mid; else lo = mid;
        }
        this.aim.copy(o).addScaledVector(d, hi);
        hit = true;
        break;
      }
      last = t;
    }
    if (!hit) this.aim.copy(o).addScaledVector(d, maxD);

    const sunY = this.cfg.map.timeOfDay === 'sunset' ? 34 : 72;
    this.sun.position.set(p.x + 44, p.y + sunY, p.z + 26);
    this.sun.target.position.set(p.x, p.y, p.z);
  }

  /* ---------- Честный ИИ ---------- */
  private think(u: Unit, dt: number) {
    const ai = u.ai!;
    const c = u.ctl;
    const enemies = this.units.filter((e) => e.alive && e.team !== u.team);
    ai.chk -= dt;
    if (ai.chk <= 0) {
      ai.chk = 0.2 + Math.random() * 0.1;
      const tw = u.heading + u.turretYaw;
      let best: Unit | null = null, bd = 1e9;
      for (const e of enemies) {
        const d = Math.hypot(e.x - u.x, e.z - u.z);
        if (d > 140 || d >= bd) continue;
        const ang = Math.abs(wrap(Math.atan2(e.x - u.x, e.z - u.z) - tw));
        if (ang > Math.PI / 2 && d > 22) continue;
        if (!this.world.los(u.x, u.y + 2.2, u.z, e.x, e.y + 1.6, e.z)) continue;
        best = e; bd = d;
      }
      if (best) {
        if (ai.target !== best || !ai.sees) {
          ai.reactT = 0.5 + Math.random() * 0.8;
          const sp = 1.2 + Math.random() * 2.2;
          ai.errX = (Math.random() - 0.5) * sp * 2; ai.errZ = (Math.random() - 0.5) * sp * 2;
        }
        ai.target = best; ai.lastSeen = this.time; ai.lx = best.x; ai.lz = best.z; ai.sees = true;
      } else {
        ai.sees = false;
        if (this.time - ai.lastSeen > 2) ai.target = null;
      }
    }
    ai.reactT -= dt;
    ai.strafeT -= dt;
    if (ai.strafeT <= 0) { ai.strafe *= -1; ai.strafeT = 2.5 + Math.random() * 4; }

    let desired = u.heading, thr = 0, hasDir = false;
    c.fire = false;
    if (ai.target && ai.target.alive && this.time - ai.lastSeen <= 2) {
      const t = ai.target;
      const tx = ai.sees ? t.x : ai.lx, tz = ai.sees ? t.z : ai.lz;
      if (ai.sees) { ai.lx = t.x; ai.lz = t.z; }
      c.ax = tx + ai.errX; c.az = tz + ai.errZ; c.ay = (ai.sees ? t.y : this.world.heightAt(tx, tz)) + 1.3;
      const d = Math.hypot(tx - u.x, tz - u.z);
      const toward = Math.atan2(tx - u.x, tz - u.z);
      const err = Math.abs(wrap(Math.atan2(c.ax - u.x, c.az - u.z) - u.heading - u.turretYaw));
      if (ai.sees && ai.reactT <= 0 && err < 0.045 && d < 130) c.fire = true;
      hasDir = true;
      if (d > 62) { desired = toward; thr = 1; }
      else if (d < 26) { desired = toward; thr = -0.8; }
      else { desired = toward + ai.strafe * 1.2; thr = 0.8; }
      if (d <= 62 && d >= 26) ai.errX += (Math.random() - 0.5) * dt * 0.5;
    } else {
      ai.wpT -= dt;
      if (ai.wpT <= 0 || Math.hypot(ai.wpx - u.x, ai.wpz - u.z) < 8) {
        const lim = this.world.half - 12;
        const targetE = enemies[Math.floor(Math.random() * enemies.length)];
        ai.wpx = Math.random() < 0.5 && targetE ? targetE.x + (Math.random() - 0.5) * 60 : (Math.random() - 0.5) * lim * 2;
        ai.wpz = Math.random() < 0.5 && targetE ? targetE.z + (Math.random() - 0.5) * 60 : (Math.random() - 0.5) * lim * 2;
        ai.wpx = clamp(ai.wpx, -lim, lim); ai.wpz = clamp(ai.wpz, -lim, lim);
        ai.wpT = 14 + Math.random() * 8;
      }
      desired = Math.atan2(ai.wpx - u.x, ai.wpz - u.z); thr = 0.85; hasDir = true;
      const sweep = u.heading + Math.sin(this.time * 0.5 + u.id) * 1.1;
      c.ax = u.x + Math.sin(sweep) * 40; c.az = u.z + Math.cos(sweep) * 40; c.ay = this.world.heightAt(c.ax, c.az) + 1.5;
    }
    let steer = 0;
    if (hasDir) {
      const diff = wrap(desired - u.heading);
      steer = clamp(diff * 2, -1, 1);
      if (thr > 0 && Math.abs(diff) > 1.1) thr *= 0.22;
      if (thr < 0) steer = clamp(-diff * 1.2, -0.7, 0.7);
    }
    // Обход стен и деревьев с учётом рельефа (пологий холм не считается стеной)
    const dirS = thr >= 0 ? 1 : -1;
    const probe = (ang: number, dist: number) => {
      const a = u.heading + ang;
      const px0 = u.x + Math.sin(a) * Math.max(1, dist - 2.2) * dirS, pz0 = u.z + Math.cos(a) * Math.max(1, dist - 2.2) * dirS;
      const px = u.x + Math.sin(a) * dist * dirS, pz = u.z + Math.cos(a) * dist * dirS;
      const stepH = this.world.heightAt(px, pz) - this.world.heightAt(px0, pz0);
      return stepH > 0.9 || this.world.treeAt(px, pz, 1.1) || (!this.world.data.noBounds && (Math.abs(px) > this.world.half - 3.5 || Math.abs(pz) > this.world.half - 3.5));
    };
    if (thr !== 0 && (probe(0, 5.5 + u.hl) || probe(0, 10 + u.hl))) {
      const l = probe(0.6, 8 + u.hl), r = probe(-0.6, 8 + u.hl);
      steer = !l ? 1 : !r ? -1 : ai.strafe;
      thr = Math.sign(thr) * 0.45;
      if (l && r) { ai.revT = 1.0; ai.revSteer = ai.strafe; }
    }
    ai.stuckT += dt;
    if (ai.stuckT > 1.2) {
      const moved = Math.hypot(u.x - ai.lastX, u.z - ai.lastZ);
      if (Math.abs(thr) > 0.3 && moved < 0.5 && ai.revT <= 0) { ai.revT = 1.3; ai.revSteer = Math.random() > 0.5 ? 1 : -1; }
      ai.lastX = u.x; ai.lastZ = u.z; ai.stuckT = 0;
    }
    if (ai.revT > 0) { ai.revT -= dt; thr = -0.9; steer = ai.revSteer; }
    c.thr = thr; c.steer = steer;
  }

  /* ---------- HUD и миникарта ---------- */
  private pushHud() {
    const p = this.player;
    this.feed = this.feed.filter((f) => this.time - f.t < 7).slice(-5);
    const allies = this.units.filter((u) => u.alive && u.team === p.team).length;
    const enemies = this.units.filter((u) => u.alive && u.team !== p.team).length;
    this.cfg.onHud({
      hp: Math.max(0, p.hp), maxHp: p.maxHp, reload: 1 - p.reload / p.stats.reload, frags: p.frags, damage: Math.round(p.dmg),
      allies, enemies, spotted: this.spottedT >= 3, repairs: this.repairs, repairCd: this.repairCd,
      feed: this.feed.map((f) => ({ id: f.id, text: f.text, color: f.color })), time: this.time, speed: Math.abs(p.speed) * 3.6,
      fly: p.fly, altitude: p.fly ? Math.max(0, p.y - this.world.heightAt(p.x, p.z)) : undefined,
      hitSeq: this.hitSeq, hurtSeq: this.hurtSeq, richSeq: this.richSeq, hurtAngle: this.hurtAngle,
      tankName: p.def.name, dead: !p.alive, msg: this.msg,
    });
  }

  private bakeMinimapBg() {
    const S = 132;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    if (!g) return;
    const size = this.world.data.size;
    const img = g.createImageData(S, S);
    const base = new THREE.Color(this.world.data.ground);
    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const wx = ((px + 0.5) / S - 0.5) * size;
        const wz = (0.5 - (py + 0.5) / S) * size;
        const h = this.world.terrainAt(wx, wz);
        const idx = (py * S + px) * 4;
        if (this.world.inWater(wx, wz)) {
          img.data[idx] = 48; img.data[idx + 1] = 114; img.data[idx + 2] = 136; img.data[idx + 3] = 220;
        } else {
          const shade = clamp(0.42 + h * 0.075, 0.22, 0.92);
          img.data[idx] = (base.r * 255 * shade) | 0;
          img.data[idx + 1] = (base.g * 255 * shade) | 0;
          img.data[idx + 2] = (base.b * 255 * shade) | 0;
          img.data[idx + 3] = 212;
        }
      }
    }
    g.putImageData(img, 0, 0);
    const k = S / size;
    const X = (x: number) => S / 2 + x * k, Y = (z: number) => S / 2 - z * k;
    for (const s of this.world.solids) {
      g.save();
      g.translate(X(s.x), Y(s.z));
      g.rotate(Math.atan2(s.s, s.c));
      g.fillStyle = s.ramp ? '#e0c66c' : s.topY - s.baseY > 4.5 ? '#c7c7bd' : '#8d8d84';
      g.fillRect((-s.w / 2) * k, (-s.d / 2) * k, s.w * k, s.d * k);
      g.restore();
    }
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.strokeRect(0.5, 0.5, S - 1, S - 1);
    this.mapCache = cv;
  }

  private drawMinimap() {
    const cv = this.cfg.minimap;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const S = cv.width, size = this.world.data.size, k = S / size;
    const X = (x: number) => S / 2 + x * k, Y = (z: number) => S / 2 - z * k;
    g.clearRect(0, 0, S, S);
    if (this.mapCache) g.drawImage(this.mapCache, 0, 0, S, S);
    const p = this.player;
    for (const u of this.units) {
      if (u === p) continue;
      const ally = u.team === p.team;
      if (!ally && u.vis <= 0) continue;
      if (!u.alive) { g.fillStyle = '#444'; g.fillRect(X(u.x) - 2, Y(u.z) - 2, 4, 4); continue; }
      g.fillStyle = ally ? '#4bd66a' : '#ff4d3d';
      g.beginPath(); g.arc(X(u.x), Y(u.z), 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
    }
    g.save();
    g.translate(X(p.x), Y(p.z));
    g.rotate(-this.camYaw + Math.PI);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 42, Math.PI * 1.5 - 0.55, Math.PI * 1.5 + 0.55); g.closePath(); g.fill();
    g.restore();
    g.save();
    g.translate(X(p.x), Y(p.z));
    g.rotate(-p.heading);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill();
    g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
    g.restore();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    for (const id of this.scriptTimers) { clearTimeout(id); clearInterval(id); }
    this.scriptCleanups.forEach((f) => { try { f(); } catch { /* ignore */ } });
    for (const o of this.scriptObjs) this.scene.remove(o);
    this.hooks = {};
    this.sfx.dispose();
    for (const u of this.units) {
      this.scene.remove(u.model.turret);
      this.scene.remove(u.model.root);
      u.model.dispose();
    }
    for (const s of this.shells) {
      this.scene.remove(s.mesh);
      s.materials.forEach((material) => material.dispose());
    }
    this.marks.dispose();
    this.fx.dispose();
    this.world.dispose();
    this.shellBodyGeo.dispose(); this.shellTipGeo.dispose(); this.shellCoreGeo.dispose();
    this.shellTailGeo.dispose(); this.shellTrailGeo.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}

function uLen(u: Unit) {
  return u.hl * 2;
}
