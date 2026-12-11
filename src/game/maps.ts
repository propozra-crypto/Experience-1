import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface BlockDef {
  x: number; z: number; w: number; d: number; h: number;
  y?: number; rot?: number; color?: string; mat?: string;
}
export interface RampDef {
  x: number; z: number; w: number; d: number; h: number;
  y?: number; rot?: number; color?: string; mat?: string;
}
export interface TreeDef {
  x: number; z: number; s?: number;
  kind?: 'pine' | 'oak' | 'dead' | 'bush';
}
export interface HillDef { x: number; z: number; r: number; h: number }
export interface FlatDef { x: number; z: number; r: number }
export interface TerrainDef {
  amp?: number;    // амплитуда основных холмов, м
  scale?: number;  // масштаб холмов (больше = шире)
  bump?: number;   // мелкие кочки для работы подвески/катков, м
  seed?: number;
  hills?: HillDef[];
  flats?: FlatDef[];
}
export interface WaterDef {
  level: number;
  color?: string;
  opacity?: number;
}

export interface MapData {
  id: string; name: string; desc?: string; size: number;
  ground: string; sky: string; fog?: number; noBounds?: boolean;
  sunColor?: string; sunIntensity?: number;
  timeOfDay?: 'day' | 'sunset' | 'night';
  gravity?: number;
  terrain?: TerrainDef;
  water?: WaterDef;
  blocks: BlockDef[]; ramps: RampDef[]; trees: TreeDef[];
  autoTrees?: number;
  spawns?: { allies?: [number, number, number?][]; enemies?: [number, number, number?][] };
  snow?: boolean; desert?: boolean; mod?: boolean;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iz: number, seed: number) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
}

function makeTerrainFn(t: TerrainDef | undefined, size: number): (x: number, z: number) => number {
  if (!t) return () => 0;
  const amp = t.amp ?? 0;
  const scale = Math.max(8, t.scale ?? 40);
  const bump = t.bump ?? 0;
  const seed = t.seed ?? 17;
  const hills = t.hills ?? [];
  const flats = t.flats ?? [];
  const half = size / 2;

  return (x: number, z: number) => {
    let h = 0;
    if (amp !== 0) {
      h += vnoise(x / scale, z / scale, seed) * amp;
      h += vnoise(x / (scale * 0.46), z / (scale * 0.46), seed + 31) * (amp * 0.36);
    }
    if (bump !== 0) {
      // Живые пологие кочки (длина волны ~6-10 м), чтобы катки и подвеска постоянно «дышали»
      h += vnoise(x / 8.5, z / 8.5, seed + 97) * bump;
      h += vnoise(x / 4.2, z / 4.2, seed + 173) * (bump * 0.42);
    }
    for (const hl of hills) {
      const d = Math.hypot(x - hl.x, z - hl.z);
      if (d < hl.r) {
        const u = 0.5 * (1 + Math.cos((Math.PI * d) / hl.r));
        h += hl.h * u * u * (3 - 2 * u);
      }
    }
    for (const fl of flats) {
      const d = Math.hypot(x - fl.x, z - fl.z);
      if (d < fl.r) {
        const u = d / fl.r;
        const keep = u < 0.65 ? 0 : (u - 0.65) / 0.35;
        h *= keep * keep * (3 - 2 * keep);
      }
    }
    // Плавный подъём живописных холмов далеко за границами арены
    const edge = Math.max(Math.abs(x), Math.abs(z)) - (half + 8);
    if (edge > 0) {
      const k = Math.min(1, edge / 95);
      const ridge = 0.55 + 0.45 * vnoise(x / 48, z / 48, seed + 251);
      const detail = vnoise(x / 20, z / 20, seed + 311) * 3.2;
      h += k * k * (16 * ridge + detail);
    }
    return h;
  };
}

/** Разбивает периметр на сегменты, чтобы стена аккуратно повторяла рельеф. */
function borders(size: number, color = '#464641'): BlockDef[] {
  const h = size / 2;
  const segs = Math.max(4, Math.round(size / 22));
  const step = (size + 4) / segs;
  const out: BlockDef[] = [];
  for (let i = 0; i < segs; i++) {
    const c = -(size + 4) / 2 + (i + 0.5) * step;
    out.push({ x: c, z: h + 1, w: step + 0.3, d: 2, h: 3.4, color });
    out.push({ x: c, z: -h - 1, w: step + 0.3, d: 2, h: 3.4, color });
    out.push({ x: h + 1, z: c, w: 2, d: step + 0.3, h: 3.4, color });
    out.push({ x: -h - 1, z: c, w: 2, d: step + 0.3, h: 3.4, color });
  }
  return out;
}

function scatter(r: () => number, size: number, n: number, avoid: { x: number; z: number; r: number }[], keepSpawn = true) {
  const out: { x: number; z: number }[] = [];
  let guard = 0;
  while (out.length < n && guard++ < 4000) {
    const x = (r() - 0.5) * (size - 18), z = (r() - 0.5) * (size - 18);
    if (keepSpawn && Math.abs(z) > size / 2 - 24) continue;
    if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < a.r)) continue;
    out.push({ x, z });
    avoid.push({ x, z, r: 10 });
  }
  return out;
}

export function builtinMaps(): MapData[] {
  /* ---------- Полигон ---------- */
  const r1 = rng(11);
  const size1 = 156;
  const pond = { x: -42, z: -16, r: 25, h: -2.9 };
  const terrain1: TerrainDef = {
    amp: 1.48, scale: 44, bump: 0.24, seed: 19,
    hills: [
      pond,
      { x: 42, z: 16, r: 28, h: 3.4 },
      { x: 38, z: -32, r: 24, h: 2.5 },
      { x: -38, z: 34, r: 26, h: 3.0 },
    ],
    flats: [
      { x: 0, z: 0, r: 24 },
      { x: 0, z: -56, r: 18 },
      { x: 0, z: 56, r: 18 },
      { x: -16, z: -33, r: 13 },
    ],
  };
  const water1: WaterDef = { level: -1.88, color: '#388294', opacity: 0.8 };
  const avoid1 = [
    { x: 0, z: 0, r: 28 },
    { x: pond.x, z: pond.z, r: 19 },
    { x: -16, z: -36, r: 12 }, // свободный трамплин перед стартом
    { x: 0, z: -56, r: 16 },
    { x: 0, z: 56, r: 16 },
  ];
  const blocks1: BlockDef[] = [
    ...borders(size1),
    { x: 0, z: 0, w: 16, d: 16, h: 1.75, color: '#83837a', mat: 'concrete' },
    { x: 0, z: 0, w: 4, d: 4, h: 3.4, color: '#5f5f57', mat: 'concrete' },
  ];
  const ramps1: RampDef[] = [
    { x: 0, z: -12.5, w: 8.5, d: 9, h: 1.75, rot: 0, color: '#8b8b82' },
    { x: 0, z: 12.5, w: 8.5, d: 9, h: 1.75, rot: Math.PI, color: '#8b8b82' },
    { x: 12.5, z: 0, w: 8.5, d: 9, h: 1.75, rot: -Math.PI / 2, color: '#8b8b82' },
    { x: -12.5, z: 0, w: 8.5, d: 9, h: 1.75, rot: Math.PI / 2, color: '#8b8b82' },
    // Высокий трамплин с резким краем недалеко от спавна — удобно проверять переваливание и прыжок
    { x: -16, z: -36, w: 7, d: 11, h: 2.15, rot: 0, color: '#948f7e' },
  ];
  for (const p of scatter(r1, size1, 12, avoid1)) {
    const horiz = r1() > 0.5;
    blocks1.push({ x: p.x, z: p.z, w: horiz ? 11 + r1() * 6 : 2.1, d: horiz ? 2.1 : 11 + r1() * 6, h: 2.6 + r1() * 0.9, mat: 'brick' });
  }
  for (const p of scatter(r1, size1, 7, avoid1)) {
    blocks1.push({ x: p.x, z: p.z, w: 5.5, d: 5.5, h: 1.5 + r1() * 0.9, rot: r1() * 3 });
  }
  for (const p of scatter(r1, size1, 5, avoid1)) {
    ramps1.push({ x: p.x, z: p.z, w: 6.5, d: 11.5, h: 2.2, rot: r1() * Math.PI * 2 });
  }
  const tFn1 = makeTerrainFn(terrain1, size1);
  const trees1: TreeDef[] = [];
  let g1 = 0;
  while (trees1.length < 95 && g1++ < 2500) {
    const x = (r1() - 0.5) * (size1 - 10), z = (r1() - 0.5) * (size1 - 10);
    if (Math.abs(z) > size1 / 2 - 22 && Math.abs(x) < 28) continue;
    if (Math.hypot(x, z) < 23 || Math.hypot(x + 16, z + 36) < 12) continue;
    if (tFn1(x, z) < water1.level + 0.15) continue;
    if (blocks1.some((b) => Math.abs(b.x - x) < b.w / 2 + 3.5 && Math.abs(b.z - z) < b.d / 2 + 3.5)) continue;
    if (ramps1.some((rp) => Math.hypot(rp.x - x, rp.z - z) < 9.5)) continue;
    const roll = r1();
    const kind: TreeDef['kind'] = roll < 0.38 ? 'pine' : roll < 0.72 ? 'oak' : 'bush';
    trees1.push({ x, z, s: kind === 'bush' ? 0.75 + r1() * 0.75 : 0.85 + r1() * 0.65, kind });
  }

  /* ---------- Руины ---------- */
  const r2 = rng(77);
  const size2 = 160;
  const terrain2: TerrainDef = {
    amp: 1.9, scale: 48, bump: 0.22, seed: 73,
    hills: [
      { x: 45, z: -28, r: 30, h: 2.8 },
      { x: -46, z: 22, r: 28, h: 2.6 },
      { x: 0, z: 0, r: 24, h: -1.1 },
    ],
    flats: [
      { x: 0, z: -58, r: 16 },
      { x: 0, z: 58, r: 16 },
    ],
  };
  const blocks2: BlockDef[] = borders(size2, '#705e44');
  const ramps2: RampDef[] = [];
  const avoid2: { x: number; z: number; r: number }[] = [
    { x: 0, z: -58, r: 16 },
    { x: 0, z: 58, r: 16 },
  ];
  for (const p of scatter(r2, size2, 24, avoid2)) {
    const horiz = r2() > 0.5;
    const L = 8 + r2() * 11;
    blocks2.push({ x: p.x, z: p.z, w: horiz ? L : 2.1, d: horiz ? 2.1 : L, h: 2.4 + r2() * 1.8, color: r2() > 0.5 ? '#a48f69' : '#8e7a56', mat: 'brick' });
  }
  for (const p of scatter(r2, size2, 7, avoid2)) {
    blocks2.push({ x: p.x, z: p.z, w: 9.5, d: 9.5, h: 1.8, color: '#ab9876', mat: 'sand' });
    ramps2.push({ x: p.x, z: p.z - 9.25, w: 6.5, d: 9, h: 1.8, rot: 0, color: '#ab9876', mat: 'sand' });
  }
  for (const p of scatter(r2, size2, 4, avoid2)) {
    ramps2.push({ x: p.x, z: p.z, w: 7, d: 12, h: 2.3, rot: r2() * 6.28, color: '#ab9876', mat: 'sand' });
  }
  const trees2: TreeDef[] = [];
  for (let i = 0; i < 42; i++) {
    const x = (r2() - 0.5) * (size2 - 12), z = (r2() - 0.5) * (size2 - 12);
    if (blocks2.some((b) => Math.abs(b.x - x) < b.w / 2 + 3 && Math.abs(b.z - z) < b.d / 2 + 3)) continue;
    trees2.push({ x, z, s: 0.7 + r2() * 0.65, kind: r2() < 0.45 ? 'oak' : r2() < 0.7 ? 'dead' : 'bush' });
  }

  /* ---------- Снежная долина ---------- */
  const r3 = rng(5);
  const size3 = 188;
  const terrain3: TerrainDef = {
    amp: 3.1, scale: 50, bump: 0.28, seed: 105,
    hills: [
      { x: 0, z: 0, r: 32, h: 2.9 },
      { x: -52, z: -34, r: 34, h: 4.2 },
      { x: 54, z: 36, r: 34, h: 3.8 },
    ],
    flats: [
      { x: 0, z: -72, r: 18 },
      { x: 0, z: 72, r: 18 },
    ],
  };
  const blocks3: BlockDef[] = borders(size3, '#525b66');
  const ramps3: RampDef[] = [];
  const avoid3 = [{ x: 0, z: 0, r: 14 }, { x: 0, z: -72, r: 18 }, { x: 0, z: 72, r: 18 }];
  for (const p of scatter(r3, size3, 8, avoid3)) {
    const w = 13 + r3() * 8, d = 13 + r3() * 8, h = 1.4 + r3() * 0.8, rot = r3() * 3.14;
    blocks3.push({ x: p.x, z: p.z, w, d, h, rot, color: '#dce6ee' });
    ramps3.push({ x: p.x + Math.sin(rot) * (d / 2 + 5), z: p.z + Math.cos(rot) * (d / 2 + 5), w: 8, d: 10, h, rot: rot + Math.PI, color: '#dce6ee' });
  }
  for (const p of scatter(r3, size3, 12, avoid3)) {
    blocks3.push({ x: p.x, z: p.z, w: 3.5 + r3() * 3, d: 3.5 + r3() * 3, h: 2 + r3() * 1.5, rot: r3() * 3, color: '#86919c' });
  }
  const trees3: TreeDef[] = [];
  let g3 = 0;
  while (trees3.length < 130 && g3++ < 2800) {
    const x = (r3() - 0.5) * (size3 - 10), z = (r3() - 0.5) * (size3 - 10);
    if (Math.abs(z) > size3 / 2 - 22 && Math.abs(x) < 26) continue;
    if (blocks3.some((b) => Math.abs(b.x - x) < b.w / 2 + 4 && Math.abs(b.z - z) < b.d / 2 + 4)) continue;
    if (ramps3.some((rp) => Math.hypot(rp.x - x, rp.z - z) < 10)) continue;
    const isBush = r3() > 0.78;
    trees3.push({ x, z, s: isBush ? 0.7 + r3() * 0.6 : 0.9 + r3() * 0.85, kind: isBush ? 'bush' : 'pine' });
  }

  return [
    {
      id: 'polygon', name: 'Полигон', desc: 'Холмы, мелкий пруд, смешанный лес, центральная платформа и трамплины',
      size: size1, ground: '#627340', sky: '#99c4ea', fog: 0.0028,
      terrain: terrain1, water: water1, blocks: blocks1, ramps: ramps1, trees: trees1,
    },
    {
      id: 'ruins', name: 'Руины', desc: 'Барханы, каменные коридоры и крыши с трамплинами',
      size: size2, ground: '#b1996e', sky: '#e5caa0', fog: 0.0036, desert: true,
      terrain: terrain2, blocks: blocks2, ramps: ramps2, trees: trees2,
    },
    {
      id: 'winter', name: 'Снежная долина', desc: 'Крупные заснеженные холмы, сугробы и густой ельник',
      size: size3, ground: '#d9e3ec', sky: '#bccfdc', fog: 0.0038, snow: true,
      terrain: terrain3, blocks: blocks3, ramps: ramps3, trees: trees3,
    },
  ];
}

/* ================================================================ Текстуры */
function makeGroundTextures(base: string, snow?: boolean, desert?: boolean) {
  const S = 512;
  const c = document.createElement('canvas');
  const bc = document.createElement('canvas');
  c.width = c.height = bc.width = bc.height = S;
  const g = c.getContext('2d')!;
  const bg = bc.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, S, S);
  const col = new THREE.Color(base);
  const r = rng(snow ? 33 : desert ? 55 : 22);

  // Мягкие размытые пятна подложки (без резких «горошин»)
  for (let i = 0; i < 180; i++) {
    const x = r() * S, y = r() * S, rad = 18 + r() * 54;
    const k = 0.88 + r() * 0.24;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    const rr = Math.min(255, (col.r * 255 * k) | 0);
    const gg = Math.min(255, (col.g * 255 * (k + (snow ? 0.01 : 0))) | 0);
    const bb = Math.min(255, (col.b * 255 * k) | 0);
    grad.addColorStop(0, `rgba(${rr},${gg},${bb},0.16)`);
    grad.addColorStop(1, `rgba(${rr},${gg},${bb},0)`);
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    const bv = (105 + r() * 48) | 0;
    const bgr = bg.createRadialGradient(x, y, 0, x, y, rad);
    bgr.addColorStop(0, `rgba(${bv},${bv},${bv},0.22)`);
    bgr.addColorStop(1, `rgba(${bv},${bv},${bv},0)`);
    bg.fillStyle = bgr;
    bg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  if (desert) {
    // Ветровая песчаная рябь
    for (let y = 0; y < S; y += 8) {
      g.strokeStyle = y % 16 === 0 ? 'rgba(255,244,218,0.12)' : 'rgba(110,84,48,0.12)';
      bg.strokeStyle = y % 16 === 0 ? 'rgba(215,215,215,0.22)' : 'rgba(65,65,65,0.22)';
      g.lineWidth = bg.lineWidth = 3;
      g.beginPath(); bg.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const yy = y + Math.sin((x / S) * Math.PI * 4 + y * 0.04) * 3;
        if (x === 0) { g.moveTo(x, yy); bg.moveTo(x, yy); }
        else { g.lineTo(x, yy); bg.lineTo(x, yy); }
      }
      g.stroke(); bg.stroke();
    }
  } else if (snow) {
    // Мелкий зернистый наст
    for (let i = 0; i < 4800; i++) {
      const x = r() * S, y = r() * S;
      const hi = r() > 0.45;
      g.fillStyle = hi ? 'rgba(255,255,255,0.22)' : 'rgba(155,178,200,0.16)';
      g.fillRect(x, y, 2, 2);
      bg.fillStyle = hi ? 'rgba(185,185,185,0.22)' : 'rgba(95,95,95,0.2)';
      bg.fillRect(x, y, 2, 2);
    }
  } else {
    // Мелкие травинки и землистые крупинки
    for (let i = 0; i < 5400; i++) {
      const x = r() * S, y = r() * S;
      const len = 3 + r() * 7;
      const ang = -Math.PI / 2 + (r() - 0.5) * 1.4;
      const tone = r();
      g.strokeStyle = tone < 0.38
        ? 'rgba(52,70,28,0.26)'
        : tone < 0.78
          ? 'rgba(128,148,76,0.24)'
          : 'rgba(132,108,68,0.22)';
      g.lineWidth = 1 + r() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
      bg.fillStyle = tone < 0.5 ? 'rgba(90,90,90,0.24)' : 'rgba(175,175,175,0.24)';
      bg.fillRect(x, y, 2, 2);
    }
  }

  const wrapTex = (cv: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: wrapTex(c, true), bumpMap: wrapTex(bc, false) };
}

function makeBlockTexture(kind = 'brick') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#dedede';
  g.fillRect(0, 0, 128, 128);
  if (kind === 'metal') {
    g.strokeStyle = 'rgba(0,0,0,0.32)';
    g.lineWidth = 3;
    g.strokeRect(2, 2, 124, 124);
    g.strokeRect(64, 2, 62, 124);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (const x of [10, 56, 72, 118]) for (const y of [10, 64, 118]) { g.beginPath(); g.arc(x, y, 2.5, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'wood') {
    g.strokeStyle = 'rgba(60,35,10,0.28)';
    for (let y = 0; y < 128; y += 16) { g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    for (let i = 0; i < 60; i++) { g.lineWidth = 1; g.beginPath(); const y = Math.random() * 128; g.moveTo(0, y); g.lineTo(128, y + (Math.random() - 0.5) * 4); g.stroke(); }
  } else if (kind === 'concrete' || kind === 'sand') {
    g.strokeStyle = 'rgba(0,0,0,0.16)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, 126, 62);
    g.strokeRect(1, 65, 126, 62);
  } else {
    g.strokeStyle = 'rgba(0,0,0,0.26)';
    g.lineWidth = 2;
    for (let y = 0; y < 128; y += 32) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke();
      for (let x = (y / 32) % 2 ? 0 : 32; x < 128; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
    }
  }
  const r = rng(42);
  for (let i = 0; i < 360; i++) {
    const d = r() > 0.5;
    g.fillStyle = d ? `rgba(0,0,0,${r() * 0.08})` : `rgba(255,255,255,${r() * 0.06})`;
    g.fillRect(r() * 128, r() * 128, 2 + r() * 7, 2 + r() * 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBarkTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5c4028';
  g.fillRect(0, 0, 64, 128);
  const r = rng(91);
  for (let i = 0; i < 110; i++) {
    const x = r() * 64, y = r() * 128;
    g.fillStyle = r() > 0.45 ? 'rgba(32,20,10,0.45)' : 'rgba(122,92,62,0.32)';
    g.fillRect(x, y, 1.5 + r() * 2.5, 10 + r() * 28);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#cfcfcf';
  g.fillRect(0, 0, 128, 128);
  const r = rng(64);
  for (let i = 0; i < 650; i++) {
    const x = r() * 128, y = r() * 128;
    const v = (145 + r() * 110) | 0;
    g.fillStyle = `rgba(${v},${v},${v},0.42)`;
    g.beginPath();
    g.ellipse(x, y, 2 + r() * 4.5, 1.2 + r() * 2.6, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWaterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 128, 128);
  const r = rng(12);
  for (let i = 0; i < 180; i++) {
    const x = r() * 128, y = r() * 128;
    g.strokeStyle = r() > 0.5 ? 'rgba(235,235,235,0.28)' : 'rgba(35,35,35,0.28)';
    g.lineWidth = 1.5 + r() * 2;
    g.beginPath();
    g.arc(x, y, 4 + r() * 14, 0, Math.PI);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(16, 16);
  return t;
}

/* ======================================================== Геометрия деревьев */
function prepGeo(g: THREE.BufferGeometry, topHex: string, botHex: string, yMin: number, yMax: number) {
  const ng = g.index ? g.toNonIndexed() : g;
  if (ng !== g) g.dispose();
  for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') ng.deleteAttribute(k);
  const pos = ng.attributes.position;
  if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  const cTop = new THREE.Color(topHex), cBot = new THREE.Color(botHex), tmp = new THREE.Color();
  const cols = new Float32Array(pos.count * 3);
  const span = Math.max(0.01, yMax - yMin);
  for (let i = 0; i < pos.count; i++) {
    const k = Math.max(0, Math.min(1, (pos.getY(i) - yMin) / span));
    tmp.copy(cBot).lerp(cTop, k);
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  ng.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  ng.computeVertexNormals();
  return ng;
}

function buildPineGeos(snow?: boolean) {
  // Слегка изогнутый ствол с расширением у корней
  const trunk = new THREE.CylinderGeometry(0.11, 0.34, 4.9, 8, 5);
  trunk.translate(0, 2.35, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    const flare = y < 0.8 ? 1 + (0.8 - y) * 0.45 : 1;
    tp.setX(i, tp.getX(i) * flare + Math.sin(y * 0.55) * 0.07);
    tp.setZ(i, tp.getZ(i) * flare + Math.cos(y * 0.45) * 0.05);
  }
  const trunkG = prepGeo(trunk, '#805b3a', '#3d2817', 0, 5);

  const layers: THREE.BufferGeometry[] = [];
  const snowLayers: THREE.BufferGeometry[] = [];
  const tiers = [
    { y: 2.35, r: 2.25, h: 1.95, lobes: 9, rot: 0.0, droop: 0.34 },
    { y: 3.45, r: 1.88, h: 1.78, lobes: 8, rot: 0.4, droop: 0.28 },
    { y: 4.5, r: 1.5, h: 1.62, lobes: 8, rot: 0.85, droop: 0.22 },
    { y: 5.45, r: 1.12, h: 1.4, lobes: 7, rot: 1.3, droop: 0.16 },
    { y: 6.28, r: 0.68, h: 1.12, lobes: 6, rot: 0.2, droop: 0.09 },
  ];
  for (const t of tiers) {
    const c = new THREE.ConeGeometry(t.r, t.h, t.lobes * 2, 2, false);
    const p = c.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const rad = Math.hypot(vx, vz);
      if (rad > 0.04) {
        const ang = Math.atan2(vz, vx);
        const star = 0.72 + 0.32 * Math.cos(ang * t.lobes) + 0.08 * Math.sin(ang * 3 + t.rot);
        const low = Math.max(0, (t.h / 2 - vy) / t.h);
        const scaleR = 1 + (star - 1) * low;
        const droop = low * low * t.droop * (0.5 + 0.5 * Math.cos(ang * t.lobes));
        p.setXYZ(i, vx * scaleR, vy - droop, vz * scaleR);
      }
    }
    c.rotateY(t.rot);
    c.translate(0, t.y, 0);
    layers.push(prepGeo(c, snow ? '#6f9680' : '#65964a', snow ? '#233b2e' : '#1e3c1b', t.y - t.h * 0.7, t.y + t.h * 0.55));
    if (snow) {
      const sc = new THREE.ConeGeometry(t.r * 0.9, t.h * 0.52, t.lobes * 2, 1, false);
      const sp = sc.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const vx = sp.getX(i), vy = sp.getY(i), vz = sp.getZ(i);
        const rad = Math.hypot(vx, vz);
        if (rad > 0.04) {
          const ang = Math.atan2(vz, vx);
          const low = Math.max(0, (t.h * 0.26 - vy) / (t.h * 0.52));
          const star = 0.76 + 0.28 * Math.cos(ang * t.lobes);
          sp.setXYZ(i, vx * (1 + (star - 1) * low), vy - low * t.droop * 0.45, vz * (1 + (star - 1) * low));
        }
      }
      sc.rotateY(t.rot);
      sc.translate(0, t.y + t.h * 0.28, 0);
      snowLayers.push(prepGeo(sc, '#ffffff', '#cadbe8', t.y, t.y + t.h * 0.6));
    }
  }
  return {
    trunk: trunkG,
    leaves: mergeGeometries(layers, false)!,
    snow: snowLayers.length ? mergeGeometries(snowLayers, false)! : null,
  };
}

function buildOakGeos(desert?: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.19, 0.38, 3.0, 8, 4);
  main.translate(0, 1.4, 0);
  const mp = main.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const y = mp.getY(i);
    const flare = y < 0.7 ? 1 + (0.7 - y) * 0.5 : 1;
    mp.setX(i, mp.getX(i) * flare + Math.sin(y * 0.7) * 0.14);
  }
  parts.push(prepGeo(main, '#94704c', '#533923', 0, 3.1));
  const branchSpecs = [
    [0.52, 2.75, 0.25, 0.35, 0.0, -0.68, 1.85],
    [-0.55, 2.85, 0.3, 0.32, 0.0, 0.72, 1.75],
    [0.12, 2.9, -0.58, -0.7, 0.0, -0.15, 1.7],
    [-0.22, 3.1, 0.48, 0.62, 0.0, 0.28, 1.5],
  ];
  for (const [x, y, z, rx, ry, rz, len] of branchSpecs) {
    const b = new THREE.CylinderGeometry(0.08, 0.16, len, 6);
    b.rotateX(rx); b.rotateY(ry); b.rotateZ(rz);
    b.translate(x, y, z);
    parts.push(prepGeo(b, '#7f5e3e', '#4c3420', 1.8, 4.0));
  }
  const r = rng(desert ? 15 : 88);
  const clusters: THREE.BufferGeometry[] = [];
  const blobs = desert
    ? [
      [0, 3.95, 0, 1.65, 0.72, 1.5],
      [1.25, 3.7, 0.5, 1.15, 0.58, 1.05],
      [-1.3, 3.8, 0.45, 1.2, 0.55, 1.1],
      [0.2, 3.75, -1.2, 1.25, 0.58, 1.05],
      [-0.6, 4.25, -0.45, 0.95, 0.55, 0.9],
      [0.75, 4.2, 0.25, 0.9, 0.52, 0.9],
    ]
    : [
      [0, 4.75, 0, 1.48, 1.28, 1.42],
      [1.22, 3.92, 0.48, 1.18, 0.96, 1.12],
      [-1.26, 4.05, 0.52, 1.22, 1.02, 1.08],
      [0.22, 4.0, -1.28, 1.24, 0.98, 1.16],
      [-0.85, 3.78, -0.95, 0.98, 0.85, 0.98],
      [1.02, 3.72, -0.82, 0.95, 0.82, 0.94],
      [-0.38, 3.95, 1.22, 1.12, 0.9, 1.08],
      [0.78, 4.08, 1.08, 0.96, 0.86, 0.92],
      [0.65, 5.15, -0.35, 0.94, 0.82, 0.92],
      [-0.62, 5.2, 0.28, 0.98, 0.84, 0.96],
      [0.05, 5.65, 0.05, 0.85, 0.72, 0.85],
    ];
  for (const [bx, by, bz, sx, sy, sz] of blobs) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const jitter = 0.84 + 0.3 * hash2(Math.round(vx * 7), Math.round(vz * 7 + vy * 11), Math.round(bx * 10 + by * 3));
      p.setXYZ(i, vx * sx * jitter, vy * sy * jitter, vz * sz * jitter);
    }
    g.rotateY(r() * Math.PI);
    g.translate(bx, by, bz);
    clusters.push(prepGeo(g, desert ? '#bcc076' : '#96c75a', desert ? '#626a3f' : '#355e28', 2.9, desert ? 4.7 : 6.1));
  }
  return { trunk: mergeGeometries(parts, false)!, leaves: mergeGeometries(clusters, false)! };
}

function buildBushGeo(snow?: boolean, desert?: boolean) {
  const clusters: THREE.BufferGeometry[] = [];
  const blobs = [
    [0, 0.52, 0, 0.95, 0.65, 0.92],
    [0.62, 0.4, 0.28, 0.68, 0.5, 0.65],
    [-0.58, 0.42, 0.32, 0.64, 0.48, 0.66],
    [0.12, 0.42, -0.58, 0.7, 0.52, 0.64],
    [-0.35, 0.68, -0.18, 0.58, 0.45, 0.56],
  ];
  for (const [bx, by, bz, sx, sy, sz] of blobs) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const j = 0.8 + 0.35 * hash2(Math.round(vx * 9), Math.round(vz * 9 + vy * 7), Math.round(bx * 13 + bz * 5));
      p.setXYZ(i, vx * sx * j, vy * sy * j, vz * sz * j);
    }
    g.translate(bx, by, bz);
    clusters.push(
      prepGeo(
        g,
        snow ? '#d8e4ec' : desert ? '#9ea362' : '#7ea84a',
        snow ? '#3b5848' : desert ? '#4f5230' : '#26421d',
        0,
        1.15,
      ),
    );
  }
  return mergeGeometries(clusters, false)!;
}

function attachWind(mat: THREE.MeshStandardMaterial, uTime: { value: number }, uWind: { value: number }, amp = 0.14) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uTime;
    shader.uniforms.uWindAmp = uWind;
    shader.vertexShader = 'uniform float uWindTime;\nuniform float uWindAmp;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float wh = max(0.0, position.y - 0.6);
       vec2 wOrigin = vec2(0.0);
       #ifdef USE_INSTANCING
         wOrigin = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
       #endif
       float wPhase = uWindTime * 1.45 + wOrigin.x * 0.17 + wOrigin.y * 0.21 + position.y * 0.35;
       float sway = (sin(wPhase) + 0.35 * sin(wPhase * 2.3 + position.x)) * wh * ${amp.toFixed(4)} * uWindAmp;
       transformed.x += sway;
       transformed.z += sway * 0.55;`,
    );
  };
  mat.customProgramCacheKey = () => `tb_wind_${amp.toFixed(3)}`;
}

/* ================================================================ World */
interface Solid {
  x: number; z: number; w: number; d: number;
  baseY: number; topY: number; hStart: number; hEnd: number;
  c: number; s: number; ramp: boolean; floating: boolean;
}

export class World {
  group = new THREE.Group();
  solids: Solid[] = [];
  trees: { x: number; z: number; r: number }[] = [];
  half: number;
  terrainAt: (x: number, z: number) => number;
  waterLevel: number;
  hasWater: boolean;
  private windTime = { value: 0 };
  private windAmp = { value: 1 };
  private waterTex: THREE.CanvasTexture | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private blockMats = new Map<string, THREE.Material>();
  private blockTexs = new Map<string, THREE.CanvasTexture>();

  constructor(public data: MapData) {
    this.half = data.size / 2;
    this.terrainAt = makeTerrainFn(data.terrain, data.size);
    this.hasWater = !!data.water && isFinite(data.water.level);
    this.waterLevel = data.water ? data.water.level : -1e9;

    this.buildTerrain();
    if (this.hasWater && data.water) this.buildWater(data.water);
    for (const b of data.blocks) this.addBlock(b);
    for (const r of data.ramps) this.addRamp(r);
    this.buildTrees();
    this.buildRocks();
  }

  setWind(strength: number) {
    this.windAmp.value = Math.max(0, Math.min(4, strength));
  }

  update(time: number) {
    this.windTime.value = time;
    if (this.waterTex) {
      this.waterTex.offset.set(time * 0.025, Math.sin(time * 0.3) * 0.02);
    }
    if (this.waterMesh) {
      this.waterMesh.position.y = this.waterLevel + Math.sin(time * 1.4) * 0.03;
    }
  }

  private getBlockMat(color: string, kind = 'brick') {
    const key = `${kind}_${color}`;
    let m = this.blockMats.get(key);
    if (m) return m;
    if (kind === 'glow') {
      m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.15, roughness: 0.25 });
    } else if (kind === 'glass') {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.45 });
    } else {
      let tex = this.blockTexs.get(kind);
      if (!tex) { tex = makeBlockTexture(kind); this.blockTexs.set(kind, tex); }
      m = new THREE.MeshStandardMaterial({
        color, map: tex,
        roughness: kind === 'metal' ? 0.42 : 0.92,
        metalness: kind === 'metal' ? 0.68 : 0.04,
      });
    }
    this.blockMats.set(key, m);
    return m;
  }

  addBlock(b: BlockDef) {
    const rot = b.rot ?? 0;
    const floating = b.y !== undefined;
    const c = Math.cos(rot), s = Math.sin(rot);
    const hw = b.w / 2, hd = b.d / 2;
    let minT = this.terrainAt(b.x, b.z);
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const th = this.terrainAt(b.x + sx * hw * c + sz * hd * s, b.z - sx * hw * s + sz * hd * c);
      if (th < minT) minT = th;
    }
    const refT = this.terrainAt(b.x, b.z);
    const baseY = floating ? b.y! : minT - 2.6;
    const topY = floating ? b.y! + b.h : refT + b.h;
    const meshH = Math.max(0.1, topY - baseY);

    const g = new THREE.BoxGeometry(b.w, meshH, b.d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * Math.max(1, Math.max(b.w, b.d) / 4), uv.getY(i) * Math.max(1, meshH / 2));
    }
    const m = new THREE.Mesh(g, this.getBlockMat(b.color ?? '#8b8b82', b.mat ?? 'brick'));
    m.position.set(b.x, (baseY + topY) / 2, b.z);
    m.rotation.y = rot;
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    this.solids.push({
      x: b.x, z: b.z, w: b.w, d: b.d, baseY, topY, hStart: topY, hEnd: topY,
      c, s, ramp: false, floating,
    });
    return m;
  }

  addRamp(r: RampDef) {
    const rot = r.rot ?? 0;
    const floating = r.y !== undefined;
    const c = Math.cos(rot), s = Math.sin(rot);
    const entryX = r.x - s * (r.d / 2), entryZ = r.z - c * (r.d / 2);
    const exitX = r.x + s * (r.d / 2), exitZ = r.z + c * (r.d / 2);
    const beyondX = r.x + s * (r.d / 2 + 0.8), beyondZ = r.z + c * (r.d / 2 + 0.8);
    // Сглаживаем въезд по ширине, чтобы ни одна гусеница не упиралась в порог
    const hEL = this.terrainAt(entryX + c * (r.w * 0.35), entryZ - s * (r.w * 0.35));
    const hER = this.terrainAt(entryX - c * (r.w * 0.35), entryZ + s * (r.w * 0.35));
    const hStart = floating ? r.y! : Math.min(this.terrainAt(entryX, entryZ), (hEL + hER) * 0.5) - 0.04;
    let hEnd = hStart + r.h;
    // Если сразу за трамплином блок близкой высоты — стыкуем ровно в его крышу
    if (!floating) {
      const adj = this.surfaceOfSolids(beyondX, beyondZ, hEnd + 1.2);
      if (adj !== null && Math.abs(adj - hEnd) < 0.85) hEnd = adj;
    }
    const minT = Math.min(hStart, this.terrainAt(exitX, exitZ), this.terrainAt(r.x, r.z));
    const baseY = floating ? r.y! - 0.3 : minT - 3.2;

    // Монолитный клин с фундаментом, уходящим глубоко в склон — никакого воздуха снизу
    const shape = new THREE.Shape([
      new THREE.Vector2(-r.d / 2, baseY),
      new THREE.Vector2(r.d / 2, baseY),
      new THREE.Vector2(r.d / 2, hEnd),
      new THREE.Vector2(-r.d / 2, hStart),
    ]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: r.w, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate(r.w / 2, 0, 0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.28, uv.getY(i) * 0.28);
    const m = new THREE.Mesh(g, this.getBlockMat(r.color ?? '#919187', r.mat ?? 'concrete'));
    m.position.set(r.x, 0, r.z);
    m.rotation.y = rot;
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    this.solids.push({
      x: r.x, z: r.z, w: r.w, d: r.d, baseY, topY: Math.max(hStart, hEnd),
      hStart, hEnd, c, s, ramp: true, floating,
    });
    return m;
  }

  private buildTerrain() {
    const span = this.data.size + 180;
    const segs = 128;
    const geo = new THREE.PlaneGeometry(span, span, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const lowCol = new THREE.Color(this.data.snow ? '#b7c7d6' : this.data.desert ? '#998259' : '#4a5a30');
    const midCol = new THREE.Color('#ffffff');
    const highCol = new THREE.Color(this.data.snow ? '#ffffff' : this.data.desert ? '#e8d7b5' : '#cdd19e');
    const slopeCol = new THREE.Color(this.data.snow ? '#8b99a8' : this.data.desert ? '#8a724d' : '#7f7153');
    const shoreCol = new THREE.Color(this.data.snow ? '#92a2b0' : '#bfa97a');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, this.terrainAt(x, z));
    }
    geo.computeVertexNormals();
    const nor = geo.attributes.normal as THREE.BufferAttribute;
    const seed = this.data.terrain?.seed ?? 7;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ny = nor.getY(i);
      const tint = vnoise(x / 24, z / 24, seed + 401) * 0.08;
      if (y < 0) tmp.copy(midCol).lerp(lowCol, Math.min(1, -y / 2.6));
      else tmp.copy(midCol).lerp(highCol, Math.min(1, y / 5.5));
      const slope = Math.max(0, Math.min(1, (1 - ny) * 9));
      tmp.lerp(slopeCol, slope * 0.72);
      if (this.hasWater && y < this.waterLevel + 0.55) {
        const sw = Math.max(0, Math.min(1, (this.waterLevel + 0.55 - y) / 0.7));
        tmp.lerp(shoreCol, sw * 0.75);
      }
      cols[i * 3] = Math.max(0, Math.min(1, tmp.r + tint));
      cols[i * 3 + 1] = Math.max(0, Math.min(1, tmp.g + tint * 0.9));
      cols[i * 3 + 2] = Math.max(0, Math.min(1, tmp.b + tint * 0.6));
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const { map, bumpMap } = makeGroundTextures(this.data.ground, this.data.snow, this.data.desert);
    const rep = span / 18;
    map.repeat.set(rep, rep);
    bumpMap.repeat.set(rep, rep);
    const mat = new THREE.MeshStandardMaterial({
      map, bumpMap, bumpScale: this.data.snow ? 0.08 : 0.14,
      vertexColors: true, roughness: this.data.snow ? 0.88 : 0.96, metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildWater(w: WaterDef) {
    this.waterTex = makeWaterTexture();
    const mat = new THREE.MeshStandardMaterial({
      color: w.color ?? '#35798b',
      bumpMap: this.waterTex,
      bumpScale: 0.08,
      roughness: 0.14,
      metalness: 0.42,
      transparent: true,
      opacity: w.opacity ?? 0.78,
    });
    const geo = new THREE.PlaneGeometry(this.data.size + 4, this.data.size + 4);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.y = w.level;
    m.receiveShadow = true;
    this.waterMesh = m;
    this.group.add(m);
  }

  private buildTrees() {
    const list = this.data.trees.slice();
    if (this.data.autoTrees && this.data.autoTrees > 0) {
      const r = rng(this.data.size + list.length + 99);
      let guard = 0;
      while (list.length < this.data.trees.length + this.data.autoTrees && guard++ < 2000) {
        const x = (r() - 0.5) * (this.data.size - 12), z = (r() - 0.5) * (this.data.size - 12);
        if (Math.abs(z) > this.half - 20 && Math.abs(x) < 22) continue;
        if (this.inWater(x, z)) continue;
        if (this.surfaceOfSolids(x, z) !== null) continue;
        const k = r();
        list.push({
          x, z, s: 0.8 + r() * 0.7,
          kind: this.data.snow ? (k < 0.8 ? 'pine' : 'bush') : this.data.desert ? (k < 0.5 ? 'oak' : 'bush') : (k < 0.4 ? 'pine' : k < 0.75 ? 'oak' : 'bush'),
        });
      }
    }
    if (!list.length) return;

    const pines = list.filter((t) => (t.kind ?? (this.data.snow ? 'pine' : 'pine')) === 'pine');
    const oaks = list.filter((t) => t.kind === 'oak');
    const deads = list.filter((t) => t.kind === 'dead');
    const bushes = list.filter((t) => t.kind === 'bush');

    const barkMat = new THREE.MeshStandardMaterial({ map: makeBarkTexture(), vertexColors: true, roughness: 0.96 });
    const folTex = makeFoliageTexture();
    const pineLeafMat = new THREE.MeshStandardMaterial({ map: folTex, vertexColors: true, roughness: 0.88, metalness: 0.02 });
    const oakLeafMat = new THREE.MeshStandardMaterial({ map: folTex, vertexColors: true, roughness: 0.86, metalness: 0.02 });
    const snowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
    const bushMat = new THREE.MeshStandardMaterial({ map: folTex, vertexColors: true, roughness: 0.9 });
    attachWind(pineLeafMat, this.windTime, this.windAmp, 0.06);
    attachWind(snowMat, this.windTime, this.windAmp, 0.06);
    attachWind(oakLeafMat, this.windTime, this.windAmp, 0.085);
    attachWind(bushMat, this.windTime, this.windAmp, 0.11);

    const mtx = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const tint = new THREE.Color();

    const makeInst = (items: TreeDef[], geo: THREE.BufferGeometry, mat: THREE.Material, tintFn?: (i: number) => THREE.Color, shadow = true, collideR = 0) => {
      if (!items.length) return;
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((t, i) => {
        const s = t.s ?? 1;
        const y = this.terrainAt(t.x, t.z) - 0.16;
        const h1 = hash2(Math.round(t.x * 3), Math.round(t.z * 3), 5);
        const h2 = hash2(Math.round(t.x * 3), Math.round(t.z * 3), 17);
        euler.set((h1 - 0.5) * 0.09, h2 * Math.PI * 2, (h2 - 0.5) * 0.09);
        quat.setFromEuler(euler);
        pos.set(t.x, y, t.z);
        scl.set(s * (0.9 + h1 * 0.22), s * (0.9 + h2 * 0.25), s * (0.9 + h1 * 0.22));
        mtx.compose(pos, quat, scl);
        im.setMatrixAt(i, mtx);
        if (tintFn) im.setColorAt(i, tintFn(i));
        if (collideR > 0) this.trees.push({ x: t.x, z: t.z, r: collideR * s });
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = shadow;
      im.receiveShadow = true;
      this.group.add(im);
    };

    if (pines.length) {
      const pg = buildPineGeos(this.data.snow);
      makeInst(pines, pg.trunk, barkMat, undefined, true, 0.38);
      makeInst(pines, pg.leaves, pineLeafMat, (i) => {
        const k = 0.84 + ((i * 37) % 100) / 310;
        return tint.setRGB(k * (0.94 + (i % 3) * 0.04), k, k * 0.95);
      });
      if (pg.snow) makeInst(pines, pg.snow, snowMat, undefined, false);
    }
    if (oaks.length || deads.length) {
      const og = buildOakGeos(this.data.desert);
      if (oaks.length) {
        makeInst(oaks, og.trunk, barkMat, undefined, true, 0.42);
        makeInst(oaks, og.leaves, oakLeafMat, (i) => {
          const w = ((i * 53) % 100) / 100;
          return tint.setRGB(0.86 + w * 0.24, 0.88 + (1 - w * 0.35) * 0.16, 0.78 + w * 0.14);
        });
      }
      if (deads.length) makeInst(deads, og.trunk, barkMat, undefined, true, 0.38);
    }
    if (bushes.length) {
      const bg = buildBushGeo(this.data.snow, this.data.desert);
      // Кусты без коллизии: красиво скрывают танк и не тормозят движение
      makeInst(bushes, bg, bushMat, (i) => {
        const k = 0.82 + ((i * 29) % 100) / 280;
        return tint.setRGB(k, k * 1.03, k * 0.92);
      }, false, 0);
    }
  }

  private buildRocks() {
    const r = rng(this.data.size * 7 + 3);
    const pts: { x: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
    for (let i = 0; i < 42; i++) {
      const x = (r() - 0.5) * (this.data.size - 10), z = (r() - 0.5) * (this.data.size - 10);
      if (this.surfaceOfSolids(x, z) !== null) continue;
      if (Math.hypot(x, z) < 22) continue;
      pts.push({ x, z, sx: 0.4 + r() * 0.65, sy: 0.22 + r() * 0.35, sz: 0.38 + r() * 0.6, ry: r() * Math.PI * 2 });
    }
    if (!pts.length) return;
    const g = new THREE.DodecahedronGeometry(0.7, 0);
    const m = new THREE.MeshStandardMaterial({ color: this.data.desert ? '#9f8b67' : this.data.snow ? '#8e9aa6' : '#777870', roughness: 0.95 });
    const im = new THREE.InstancedMesh(g, m, pts.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    pts.forEach((p, i) => {
      e.set(i * 0.4, p.ry, i * 0.2);
      q.setFromEuler(e);
      mtx.compose(new THREE.Vector3(p.x, this.terrainAt(p.x, p.z) + p.sy * 0.18, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sz));
      im.setMatrixAt(i, mtx);
    });
    im.receiveShadow = true;
    this.group.add(im);
  }

  private surfaceOfSolids(x: number, z: number, maxY?: number): number | null {
    let best: number | null = null;
    for (const s of this.solids) {
      const dx = x - s.x, dz = z - s.z;
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
      if (Math.abs(lx) > s.w / 2 || Math.abs(lz) > s.d / 2) continue;
      const h = s.ramp ? s.hStart + ((s.hEnd - s.hStart) * (lz + s.d / 2)) / s.d : s.topY;
      if (maxY !== undefined && s.floating && h > maxY) continue;
      if (best === null || h > best) best = h;
    }
    return best;
  }

  /** Высота поверхности (рельеф + крыши блоков + склоны трамплинов). maxY позволяет проезжать под навесными мостами. */
  heightAt(x: number, z: number, maxY?: number): number {
    const th = this.terrainAt(x, z);
    const sh = this.surfaceOfSolids(x, z, maxY);
    return sh !== null && sh > th ? sh : th;
  }

  inWater(x: number, z: number) {
    return this.hasWater && this.terrainAt(x, z) < this.waterLevel - 0.05;
  }

  treeAt(x: number, z: number, r: number) {
    for (const t of this.trees) if (Math.hypot(t.x - x, t.z - z) < t.r + r) return true;
    return false;
  }

  los(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.ceil(d / 2.2));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
      if (this.heightAt(x, z) > y) return false;
    }
    return true;
  }

  dispose() {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        if (m.geometry) geos.add(m.geometry);
        const arr = Array.isArray(m.material) ? m.material : [m.material];
        for (const mt of arr) if (mt) mats.add(mt);
      }
    });
    mats.forEach((mt) => {
      const s = mt as THREE.MeshStandardMaterial;
      if (s.map) texs.add(s.map);
      if (s.bumpMap) texs.add(s.bumpMap);
      mt.dispose();
    });
    geos.forEach((g) => g.dispose());
    texs.forEach((t) => t.dispose());
  }
}
