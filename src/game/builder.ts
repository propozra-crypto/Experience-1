import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PI = Math.PI;
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();

export function xf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
}

export type P2 = [number, number];

/* ---------------------------------------------------------------- Batch */
/** Накопитель геометрии: все детали складываются в одну сетку на материал (мало draw-call'ов). */
export class Batch {
  geos: Record<string, THREE.BufferGeometry[]> = {};

  add(mat: string, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    let geo = g;
    if (g.index) {
      geo = g.toNonIndexed();
      g.dispose();
    }
    for (const k of Object.keys(geo.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    }
    if (m) geo.applyMatrix4(m);
    (this.geos[mat] ||= []).push(geo);
    return this;
  }

  /** Бокс, центр в (x,y,z) */
  box(mat: string, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d), xf(x, y, z, rx, ry, rz));
  }

  /** Усечённый бокс: верх масштабируется (tx,tz) и смещается по z на dz */
  tbox(mat: string, w: number, h: number, d: number, tx: number, tz: number, x = 0, y = 0, z = 0, dz = 0, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * tx, p.getY(i), p.getZ(i) * tz + dz);
    }
    g.computeVertexNormals();
    return this.add(mat, g, xf(x, y, z, rx, ry, rz));
  }

  /** Цилиндр. axis: 'y' | 'x' | 'z' (для z: верхний радиус смотрит в +z) */
  cyl(mat: string, rt: number, rb: number, len: number, x = 0, y = 0, z = 0, axis: 'x' | 'y' | 'z' = 'y', seg = 12) {
    const g = new THREE.CylinderGeometry(rt, rb, len, seg);
    if (axis === 'x') g.rotateZ(-PI / 2);
    if (axis === 'z') g.rotateX(PI / 2);
    return this.add(mat, g, xf(x, y, z));
  }

  sph(mat: string, rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, ws = 10, hs = 6) {
    return this.add(mat, new THREE.SphereGeometry(1, ws, hs), xf(x, y, z, 0, 0, 0, rx, ry, rz));
  }

  /** Боковой профиль корпуса (z,y) выдавленный по ширине (X). */
  profile(mat: string, pts: P2[], width: number, x = 0, bevel = 0.02) {
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const depth = width - 2 * bevel;
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      steps: 1,
    });
    g.rotateY(-PI / 2);
    g.translate(depth / 2 + x, 0, 0);
    return this.add(mat, g);
  }

  /** Призма по плану (x,z) от y0 высотой h. */
  plan(mat: string, pts: P2[], y0: number, h: number, bevel = 0.015) {
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: h - 2 * bevel,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      steps: 1,
    });
    g.rotateX(-PI / 2);
    g.translate(0, y0 + bevel, 0);
    return this.add(mat, g);
  }

  /** Призма из сечения (x,y), вытянутая вдоль Z от z0 на длину len; warp может сузить носовую часть. */
  prismZ(mat: string, pts: P2[], z0: number, len: number, warp?: (x: number, y: number, t: number) => P2) {
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, steps: 1 });
    if (warp) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = p.getZ(i) / len;
        const [nx, ny] = warp(p.getX(i), p.getY(i), t);
        p.setXYZ(i, nx, ny, p.getZ(i));
      }
      g.computeVertexNormals();
    }
    g.translate(0, 0, z0);
    return this.add(mat, g);
  }

  /** Башня-купол (lathe) с боковым сужением носа/кормы. prof: [r(0..1), y(0..1)]. */
  dome(
    mat: string,
    o: {
      prof: P2[]; rx: number; ry: number; rz: number; x?: number; y?: number; z?: number;
      tf?: number; tb?: number; pw?: number; seg?: number; zo?: number;
    },
  ) {
    const pts = o.prof.map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, o.seg ?? 20);
    const p = g.attributes.position;
    const { rx, ry, rz } = o;
    const tf = o.tf ?? 0, tb = o.tb ?? 0, pw = o.pw ?? 1.5, zo = o.zo ?? 0;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * rx;
      const y = p.getY(i) * ry;
      const z = p.getZ(i) * rz;
      const t = z / rz;
      x *= t > 0 ? 1 - tf * Math.pow(t, pw) : 1 - tb * Math.pow(-t, pw);
      p.setXYZ(i, x, y, z + zo);
    }
    g.computeVertexNormals();
    return this.add(mat, g, xf(o.x ?? 0, o.y ?? 0, o.z ?? 0));
  }

  star(mat: string, r: number, x: number, y: number, z: number, side: 1 | -1) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2 + PI / 2;
      const rr = i % 2 ? r * 0.42 : r;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) s.moveTo(px, py); else s.lineTo(px, py);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    g.rotateY(side * PI / 2);
    return this.add(mat, g, xf(x, y, z));
  }

  get tris() {
    let n = 0;
    for (const k in this.geos) for (const g of this.geos[k]) n += g.attributes.position.count / 3;
    return n;
  }

  build(pal: Record<string, THREE.Material>) {
    const grp = new THREE.Group();
    for (const k in this.geos) {
      const merged = mergeGeometries(this.geos[k], false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, pal[k] ?? pal.body);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);
    }
    for (const k in this.geos) for (const g of this.geos[k]) g.dispose();
    return grp;
  }
}

/* -------------------------------------------------------------- Materials */
let grungeTex: THREE.CanvasTexture | null = null;
function grunge() {
  if (grungeTex) return grungeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const v = 175 + Math.random() * 80;
    g.fillStyle = `rgba(${v},${v},${v},${0.08 + Math.random() * 0.12})`;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 28, 0, PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(40,40,40,0.18)';
  for (let i = 0; i < 90; i++) {
    g.lineWidth = Math.random() * 1.2;
    const x = Math.random() * 256, y = Math.random() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30);
    g.stroke();
  }
  grungeTex = new THREE.CanvasTexture(c);
  grungeTex.colorSpace = THREE.SRGBColorSpace;
  grungeTex.wrapS = grungeTex.wrapT = THREE.RepeatWrapping;
  return grungeTex;
}

let trackTex: THREE.CanvasTexture | null = null;
let trackBump: THREE.CanvasTexture | null = null;
function trackTexture() {
  if (trackTex) return trackTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0e0d0a';
  g.fillRect(0, 0, 64, 64);
  // основная пластина трака
  g.fillStyle = '#3b372e';
  g.fillRect(5, 2, 54, 60);
  // яркие ребра грунтозацепов для явного ощущения движения
  g.fillStyle = '#746c59';
  g.fillRect(6, 3, 52, 8);
  g.fillStyle = '#211f1a';
  g.fillRect(6, 11, 52, 5);
  g.fillStyle = '#625b4b';
  g.fillRect(6, 30, 52, 6);
  // продольные прорези
  g.fillStyle = '#191813';
  g.fillRect(15, 2, 6, 60);
  g.fillRect(43, 2, 6, 60);
  // центральный гребень/палец
  g.fillStyle = '#7e755e';
  g.fillRect(26, 17, 12, 30);
  g.fillStyle = '#14130e';
  g.beginPath();
  g.arc(10, 22, 2.5, 0, PI * 2); g.arc(10, 50, 2.5, 0, PI * 2); g.arc(54, 22, 2.5, 0, PI * 2); g.arc(54, 50, 2.5, 0, PI * 2);
  g.fill();
  trackTex = new THREE.CanvasTexture(c);
  trackTex.colorSpace = THREE.SRGBColorSpace;
  trackTex.wrapS = trackTex.wrapT = THREE.RepeatWrapping;
  trackTex.anisotropy = 4;
  return trackTex;
}
function trackBumpTex() {
  if (trackBump) return trackBump;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#202020';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#909090';
  g.fillRect(5, 2, 54, 60);
  g.fillStyle = '#ffffff';
  g.fillRect(6, 3, 52, 9);
  g.fillRect(6, 30, 52, 6);
  g.fillRect(26, 17, 12, 30);
  g.fillStyle = '#101010';
  g.fillRect(15, 2, 6, 60);
  g.fillRect(43, 2, 6, 60);
  trackBump = new THREE.CanvasTexture(c);
  trackBump.wrapS = trackBump.wrapT = THREE.RepeatWrapping;
  return trackBump;
}

export interface PaletteColors {
  body: string; body2?: string; dark?: string; era?: string; metal?: string;
}

export function makePalette(c: PaletteColors): Record<string, THREE.Material> {
  const std = (color: string, rough: number, metal: number, map?: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map: map ?? null, ...extra });
  const body = new THREE.Color(c.body);
  const dim = (hex: string) => '#' + new THREE.Color(hex).multiplyScalar(0.72).getHexString();
  return {
    body: std(dim(c.body), 0.78, 0.12, grunge()),
    body2: std(dim(c.body2 ?? '#' + body.clone().multiplyScalar(0.75).getHexString()), 0.8, 0.1, grunge()),
    dark: std(c.dark ?? '#25251f', 0.85, 0.15),
    metal: std(c.metal ?? '#666a6b', 0.42, 0.75),
    steel: std('#383c3f', 0.38, 0.82),
    rubber: std('#17171a', 0.95, 0),
    glass: std('#16262e', 0.08, 0.9),
    red: std('#b81d1d', 0.55, 0.1, undefined, { emissive: '#3a0505' }),
    light: std('#fff4c0', 0.3, 0, undefined, { emissive: '#ffe9a0', emissiveIntensity: 0.9 }),
    era: std(c.era ?? '#3a3f30', 0.85, 0.2, grunge()),
    wood: std('#6b4a2b', 0.9, 0),
    rust: std('#6e3f26', 0.9, 0.2, grunge()),
    tan: std('#8b7d52', 0.85, 0.05, grunge()),
    white: std('#d8d8d2', 0.7, 0),
    gray: std('#8e9396', 0.5, 0.35),
    cloth: std('#4b5238', 0.95, 0),
    fabric: std('#555b44', 0.94, 0, undefined, { side: THREE.DoubleSide }),
    wool: std('#6a665a', 0.99, 0),
    glow: std('#4ef0ff', 0.2, 0.05, undefined, { emissive: '#38d8f0', emissiveIntensity: 1.4 }),
  };
}

/* ------------------------------------------------------------------ Gear */
export interface GearOpts {
  x: number; w: number; t?: number; pitch?: number;
  road: { z: number[]; r: number; kind?: 'single' | 'twin'; bolts?: number; y?: number };
  sprocket: { z: number; r: number; y: number };
  idler: { z: number; r: number; y: number };
  rollers?: { z: number[]; r: number };
}

export interface GearInfo {
  x: number; w: number; t: number;
  roadZ: number[]; roadR: number; roadY: number;
  sprocket: { z: number; r: number; y: number };
  idler: { z: number; r: number; y: number };
}

export interface WheelRef {
  mesh: THREE.Mesh; r: number; side: 1 | -1;
  baseY: number; z: number; isRoad: boolean; roadIdx: number;
}
export interface TrackRef {
  mat: THREE.MeshStandardMaterial;
  geo: THREE.BufferGeometry;
  pitch: number;
  side: 1 | -1;
  baseY: Float32Array;
  vertZ: Float32Array;
  i0: Uint8Array;
  i1: Uint8Array;
  lerp: Float32Array;
  botW: Float32Array;
  topW: Float32Array;
}

function strip(g: THREE.BufferGeometry) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  return g;
}

function cylX(rt: number, rb: number, len: number, seg: number, x = 0, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, len, seg, 1, open);
  g.rotateZ(PI / 2);
  g.translate(x, 0, 0);
  return strip(g.toNonIndexed());
}

function wheelGeo(r: number, w: number, kind: 'single' | 'twin', bolts: number, seg = 14, spokes = false) {
  const rub: THREE.BufferGeometry[] = [];
  const met: THREE.BufferGeometry[] = [];
  const xs = kind === 'twin' ? [-w * 0.26, w * 0.26] : [0];
  const ww = kind === 'twin' ? w * 0.4 : w;
  for (const x of xs) {
    rub.push(cylX(r, r, ww, seg, x, true));
    met.push(cylX(r * 0.7, r * 0.7, ww * 1.06, seg, x));
  }
  met.push(cylX(r * 0.26, r * 0.26, w * 1.22, 8));
  const sides = kind === 'twin' ? [-w * 0.5, w * 0.5] : [-w * 0.54, w * 0.54];
  for (const sx of sides) {
    const nb = Math.ceil(bolts / 2);
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * PI * 2;
      const b = new THREE.BoxGeometry(0.03, r * 0.1, r * 0.1).toNonIndexed();
      b.applyMatrix4(xf(sx, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, a));
      met.push(strip(b));
    }
    if (spokes) {
      for (let i = 0; i < 3; i++) {
        const b = new THREE.BoxGeometry(0.02, r * 1.05, r * 0.12).toNonIndexed();
        b.applyMatrix4(xf(sx * 0.98, 0, 0, (i / 3) * PI));
        met.push(strip(b));
      }
    }
  }
  const rubG = mergeGeometries(rub)!;
  const metG = mergeGeometries(met)!;
  return mergeGeometries([rubG, metG], true)!;
}

function convexHull(pts: P2[]): P2[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: P2[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop();
    lo.push(q);
  }
  const up: P2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 1e-9) up.pop();
    up.push(q);
  }
  lo.pop();
  up.pop();
  return lo.concat(up); // CCW (z вправо, y вверх)
}

function trackGeo(loop: P2[], w: number, t: number, pitch: number) {
  const n = loop.length;
  const dist: number[] = [0];
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n];
    dist.push(dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = dist[n];
  const links = Math.max(8, Math.round(total / pitch));
  const norm: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = loop[(i + n - 1) % n], b = loop[i], c = loop[(i + 1) % n];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const nz = (b[1] - a[1]) / l1 + (c[1] - b[1]) / l2;
    const ny = -((b[0] - a[0]) / l1 + (c[0] - b[0]) / l2);
    const l = Math.hypot(nz, ny) || 1;
    norm.push([nz / l, ny / l]); // [z, y] составляющие наружной нормали
  }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const hw = w / 2, ht = t / 2;
  const V = (i: number, sx: number, off: number): number[] => {
    const c = loop[i % n], nn = norm[i % n];
    return [sx * hw, c[1] + nn[1] * off, c[0] + nn[0] * off];
  };
  const tri = (p0: number[], p1: number[], p2: number[], n0: number[], n1: number[], n2: number[], uvs: number[][]) => {
    pos.push(...p0, ...p1, ...p2);
    nor.push(...n0, ...n1, ...n2);
    uv.push(...uvs[0], ...uvs[1], ...uvs[2]);
  };
  for (let i = 0; i < n; i++) {
    const j = i + 1;
    const u0 = (dist[i] / total) * links, u1 = (dist[j] / total) * links;
    const ni = norm[i], nj = norm[j % n];
    const nO0 = [0, ni[1], ni[0]], nO1 = [0, nj[1], nj[0]];
    const nI0 = [0, -ni[1], -ni[0]], nI1 = [0, -nj[1], -nj[0]];
    let a = V(i, -1, ht), b = V(i, 1, ht), c = V(j, -1, ht), d = V(j, 1, ht);
    tri(a, b, c, nO0, nO0, nO1, [[u0, 0], [u0, 1], [u1, 0]]);
    tri(b, d, c, nO0, nO1, nO1, [[u0, 1], [u1, 1], [u1, 0]]);
    a = V(i, -1, -ht); b = V(i, 1, -ht); c = V(j, -1, -ht); d = V(j, 1, -ht);
    tri(a, c, b, nI0, nI1, nI0, [[u0, 0], [u1, 0], [u0, 1]]);
    tri(b, c, d, nI0, nI1, nI1, [[u0, 1], [u1, 0], [u1, 1]]);
    for (const sx of [-1, 1]) {
      const o0 = V(i, sx, ht), o1 = V(j, sx, ht), i0 = V(i, sx, -ht), i1 = V(j, sx, -ht);
      const sn = [sx, 0, 0];
      tri(o0, i0, o1, sn, sn, sn, [[u0, 0.5], [u0, 0.5], [u1, 0.5]]);
      tri(i0, i1, o1, sn, sn, sn, [[u0, 0.5], [u1, 0.5], [u1, 0.5]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return { geo: g, links, total };
}

function topY(loop: P2[], z: number) {
  let best = -1e9;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    if ((a[0] - z) * (b[0] - z) <= 0 && a[0] !== b[0]) {
      const k = (z - a[0]) / (b[0] - a[0]);
      best = Math.max(best, a[1] + k * (b[1] - a[1]));
    }
  }
  return best;
}

export function makeGear(o: GearOpts, pal: Record<string, THREE.Material>) {
  const t = o.t ?? 0.06;
  const grp = new THREE.Group();
  const wheels: WheelRef[] = [];
  const tracks: TrackRef[] = [];
  let tris = 0;
  const roadY = o.road.y ?? t + o.road.r;
  const circles = [
    ...o.road.z.map((z) => ({ z, y: roadY, r: o.road.r })),
    { z: o.sprocket.z, y: o.sprocket.y, r: o.sprocket.r },
    { z: o.idler.z, y: o.idler.y, r: o.idler.r },
  ];
  const pts: P2[] = [];
  for (const c of circles) {
    const n = c.r > 0.2 ? 24 : 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      pts.push([c.z + Math.cos(a) * (c.r + t / 2), c.y + Math.sin(a) * (c.r + t / 2)]);
    }
  }
  const rawLoop = convexHull(pts);
  // Разбиваем длинные прямые участки (нижнюю и верхнюю ветви), чтобы гусеница гибко повторяла ход каждого катка
  const loop: P2[] = [];
  const maxSeg = 0.24;
  for (let i = 0; i < rawLoop.length; i++) {
    const a = rawLoop[i], b = rawLoop[(i + 1) % rawLoop.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / maxSeg));
    for (let s = 0; s < steps; s++) {
      const k = s / steps;
      loop.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
  }
  const tg = trackGeo(loop, o.w, t, o.pitch ?? 0.2);
  const trackTris = tg.geo.attributes.position.count / 3;

  // Сортируем катки по Z от кормы к носу для привязки нижней ветви гусеницы
  const roadZ = o.road.z.slice().sort((a, b) => a - b);
  const zMin = roadZ[0], zMax = roadZ[roadZ.length - 1];
  const zBack = Math.min(o.sprocket.z, o.idler.z);
  const zFront = Math.max(o.sprocket.z, o.idler.z);
  const posAttr0 = tg.geo.attributes.position;
  const vCount = posAttr0.count;
  const baseY = new Float32Array(vCount);
  const vertZ = new Float32Array(vCount);
  const i0Arr = new Uint8Array(vCount);
  const i1Arr = new Uint8Array(vCount);
  const lerpArr = new Float32Array(vCount);
  const botW = new Float32Array(vCount);
  const topW = new Float32Array(vCount);
  const midY = roadY + o.road.r * 0.15;

  for (let i = 0; i < vCount; i++) {
    const vy = posAttr0.getY(i);
    const vz = posAttr0.getZ(i);
    baseY[i] = vy;
    vertZ[i] = vz;
    // Индексы ближайших опорных катков
    let a = 0, b = roadZ.length - 1, l = 0;
    if (vz <= zMin) { a = b = 0; l = 0; }
    else if (vz >= zMax) { a = b = roadZ.length - 1; l = 0; }
    else {
      for (let k = 0; k < roadZ.length - 1; k++) {
        if (vz >= roadZ[k] && vz <= roadZ[k + 1]) {
          a = k; b = k + 1;
          l = (vz - roadZ[k]) / Math.max(1e-4, roadZ[k + 1] - roadZ[k]);
          break;
        }
      }
    }
    i0Arr[i] = a; i1Arr[i] = b; lerpArr[i] = l;
    if (vy < midY) {
      let w = Math.max(0, Math.min(1, (midY - vy) / (o.road.r * 0.55)));
      if (vz < zMin) w *= Math.max(0, 1 - (zMin - vz) / Math.max(0.2, zMin - zBack));
      else if (vz > zMax) w *= Math.max(0, 1 - (vz - zMax) / Math.max(0.2, zFront - zMax));
      // Плавная S-кривая для отсутствия изломов у ленивца/ведущего
      botW[i] = w * w * (3 - 2 * w);
    } else {
      const span = Math.max(0.2, zFront - zBack);
      const u = (vz - zBack) / span;
      if (u > 0.08 && u < 0.92) topW[i] = Math.sin(((u - 0.08) / 0.84) * PI);
    }
  }

  const rg = wheelGeo(o.road.r, o.w * 0.92, o.road.kind ?? 'single', o.road.bolts ?? 5);
  const sg = wheelGeo(o.sprocket.r, o.w * 0.8, 'single', 8, 12, false);
  const ig = wheelGeo(o.idler.r, o.w * 0.9, 'single', 6, 14, true);
  const rollers = o.rollers;
  const roG = rollers ? wheelGeo(rollers.r, o.w * 0.6, 'single', 0, 10) : null;
  const pal2: THREE.Material[] = [pal.rubber, pal.metal];
  const sprPal: THREE.Material[] = [pal.steel, pal.metal];

  for (const side of [1, -1] as const) {
    const x = o.x * side;
    const map = trackTexture().clone();
    map.repeat.set(tg.links, 1);
    map.needsUpdate = true;
    const bump = trackBumpTex().clone();
    bump.repeat.set(tg.links, 1);
    bump.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map, bumpMap: bump, bumpScale: 0.035, roughness: 0.84, metalness: 0.34, side: THREE.DoubleSide,
    });
    const geo = side === 1 ? tg.geo : tg.geo.clone();
    const tm = new THREE.Mesh(geo, mat);
    tm.position.x = x;
    tm.castShadow = true;
    grp.add(tm);
    tracks.push({
      mat, geo, pitch: tg.total / tg.links, side,
      baseY, vertZ, i0: i0Arr, i1: i1Arr, lerp: lerpArr, botW, topW,
    });
    tris += trackTris;

    const addW = (wgeo: THREE.BufferGeometry, mats: THREE.Material[], z: number, y: number, r: number, isRoad = false, roadIdx = -1) => {
      const m = new THREE.Mesh(wgeo, mats);
      m.position.set(x, y, z);
      m.castShadow = true;
      if (side < 0) m.rotation.y = PI;
      grp.add(m);
      wheels.push({ mesh: m, r, side, baseY: y, z, isRoad, roadIdx });
      tris += wgeo.attributes.position.count / 3;
    };
    roadZ.forEach((z, idx) => addW(rg, pal2, z, roadY, o.road.r, true, idx));
    addW(sg, sprPal, o.sprocket.z, o.sprocket.y, o.sprocket.r);
    addW(ig, pal2, o.idler.z, o.idler.y, o.idler.r);
    if (rollers && roG) {
      for (const z of rollers.z) {
        addW(roG, pal2, z, topY(loop, z) - t / 2 - rollers.r, rollers.r);
      }
    }
  }

  const info: GearInfo = {
    x: o.x, w: o.w, t, roadZ, roadR: o.road.r, roadY,
    sprocket: { ...o.sprocket }, idler: { ...o.idler },
  };
  const hasRollers = !!(o.rollers && o.rollers.z.length);
  const deform = (side: 1 | -1, offsets: number[], phase: number, speedRatio: number) => {
    const tr = tracks[side === 1 ? 0 : 1];
    if (!tr) return;
    const pos = tr.geo.attributes.position as THREE.BufferAttribute;
    const flutter = (hasRollers ? 0.01 : 0.024) * Math.min(1.2, speedRatio);
    const sag = hasRollers ? 0.008 : 0.022 * Math.max(0, 1 - speedRatio * 0.7);
    const nOff = offsets.length;
    for (let i = 0; i < pos.count; i++) {
      let dy = 0;
      const bw = tr.botW[i];
      if (bw > 0.001 && nOff > 0) {
        const o0 = offsets[Math.min(nOff - 1, tr.i0[i])];
        const o1 = offsets[Math.min(nOff - 1, tr.i1[i])];
        dy = (o0 + (o1 - o0) * tr.lerp[i]) * bw;
      } else {
        const tw = tr.topW[i];
        if (tw > 0.001) {
          dy = (-sag + Math.sin(tr.vertZ[i] * 4.2 - phase) * flutter) * tw;
        }
      }
      pos.setY(i, tr.baseY[i] + dy);
    }
    pos.needsUpdate = true;
  };

  return { group: grp, wheels, tracks, tris, info, deform };
}

/* ---------------------------------------------------------------- Barrel */
export interface BarrelOpts {
  len: number; r: number; rEnd?: number; z0?: number;
  evac?: { z: number; len: number; r: number };
  brake?: 'double' | 'slot' | 'flash';
  sleeve?: { z0: number; z1: number; r: number };
  seg?: number;
}

export function barrel(G: Batch, o: BarrelOpts) {
  const rEnd = o.rEnd ?? o.r * 0.8;
  const z0 = o.z0 ?? 0;
  const seg = o.seg ?? 14;
  G.cyl('steel', rEnd, o.r, o.len - z0, 0, 0, (z0 + o.len) / 2, 'z', seg);
  G.cyl('dark', rEnd * 0.5, rEnd * 0.5, 0.02, 0, 0, o.len + 0.006, 'z', 8);
  if (o.evac) {
    G.cyl('steel', o.evac.r, o.evac.r, o.evac.len, 0, 0, o.evac.z, 'z', seg);
    G.cyl('metal', o.evac.r * 1.12, o.evac.r * 1.12, 0.05, 0, 0, o.evac.z - o.evac.len / 2, 'z', seg);
    G.cyl('metal', o.evac.r * 1.12, o.evac.r * 1.12, 0.05, 0, 0, o.evac.z + o.evac.len / 2, 'z', seg);
  }
  if (o.sleeve) {
    const l = o.sleeve.z1 - o.sleeve.z0;
    G.cyl('dark', o.sleeve.r, o.sleeve.r, l, 0, 0, o.sleeve.z0 + l / 2, 'z', 16);
    for (let i = 1; i < 4; i++) G.cyl('steel', o.sleeve.r * 1.06, o.sleeve.r * 1.06, 0.06, 0, 0, o.sleeve.z0 + (l * i) / 4, 'z', 16);
    G.cyl('steel', o.sleeve.r * 1.04, o.sleeve.r * 1.04, 0.08, 0, 0, o.sleeve.z0 + 0.04, 'z', 16);
    G.cyl('steel', o.sleeve.r * 1.04, o.sleeve.r * 1.04, 0.08, 0, 0, o.sleeve.z1 - 0.04, 'z', 16);
  }
  if (o.brake === 'double') {
    const L = 0.62, W = rEnd * 3.6, Hh = rEnd * 2.4;
    G.box('steel', W, Hh, L, 0, 0, o.len - L / 2);
    for (let i = 0; i < 3; i++) G.box('dark', W + 0.012, Hh * 0.55, 0.045, 0, 0, o.len - 0.12 - i * 0.15);
    G.box('steel', W * 0.7, Hh * 1.12, 0.06, 0, 0, o.len - L - 0.03);
  } else if (o.brake === 'slot') {
    G.cyl('steel', rEnd * 1.5, rEnd * 1.5, 0.4, 0, 0, o.len - 0.2, 'z', 12);
    for (let i = 0; i < 3; i++) G.cyl('dark', rEnd * 1.56, rEnd * 1.56, 0.04, 0, 0, o.len - 0.1 - i * 0.1, 'z', 12);
  } else if (o.brake === 'flash') {
    G.cyl('steel', rEnd * 1.35, rEnd * 1.15, 0.22, 0, 0, o.len - 0.11, 'z', 12);
  }
}
