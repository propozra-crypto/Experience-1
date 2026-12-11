import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type AnimKind = 'spin' | 'oscillate' | 'piston';
export interface AnimSpec {
  type: AnimKind;
  axis?: 'x' | 'y' | 'z';
  speed?: number;
  amp?: number;
  phase?: number;
}

export interface PartSpec {
  preset?: string;
  shape?: 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus' | 'plane' | 'wedge';
  parent?: 'hull' | 'turret' | 'gun';
  pos?: [number, number, number];
  rot?: [number, number, number]; // градусы
  size?: [number, number, number]; // w, h, d (или r, len, rTop для cylinder)
  scale?: number | [number, number, number];
  mat?: string;
  color?: string;
  emissive?: string;
  opacity?: number;
  anim?: AnimSpec;
}

export interface SuspensionSpec {
  travel?: number;    // ход катка, м (по умолч. 0.24)
  stiffness?: number; // множитель жёсткости (0.4..2.5)
  damping?: number;   // множитель демпфирования (0.3..2.5)
}

export interface ModTankExtra {
  vehicleType?: string;
  fly?: boolean;
  hideBase?: boolean;
  scale?: number;
  shellSpeed?: number;
  shellColor?: string;
  splash?: number;
  burst?: number;
  recoilForce?: number;
  turretPos?: [number, number, number];
  muzzlePos?: [number, number, number];
  turretColor?: string;
  suspension?: SuspensionSpec;
  parts?: PartSpec[];
  glbKey?: string;
  glbScale?: number;
  glbOffset?: [number, number, number];
  glbRotY?: number;
}

export interface AnimHandle {
  obj: THREE.Object3D;
  kind: AnimKind;
  axis: 'x' | 'y' | 'z';
  speed: number;
  amp: number;
  phase: number;
  base: number;
}

/* ------------------------------------------------ IndexedDB для GLB/ZIP */
const DB_NAME = 'tb_mod_assets_v1';
const STORE = 'blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveModBlob(key: string, data: ArrayBuffer): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (e) {
    console.warn('saveModBlob failed', e);
  }
}

export async function loadModBlob(key: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openDb();
    const res = await new Promise<ArrayBuffer | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const r = tx.objectStore(STORE).get(key);
      r.onsuccess = () => resolve((r.result as ArrayBuffer) ?? null);
      r.onerror = () => reject(r.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function deleteModBlob(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch { /* ignore */ }
}

const gltfLoader = new GLTFLoader();
export async function loadGlbInto(
  target: THREE.Group,
  key: string,
  extra: ModTankExtra,
  onLoaded?: (addedTris: number) => void,
) {
  const buf = await loadModBlob(key);
  if (!buf) return;
  gltfLoader.parse(
    buf,
    '',
    (gltf) => {
      const scene = gltf.scene;
      let tris = 0;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          const g = m.geometry;
          tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
        }
      });
      const box = new THREE.Box3().setFromObject(scene);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      const maxDim = Math.max(sz.x, sz.y, sz.z) || 1;
      const sc = extra.glbScale ?? 6 / maxDim;
      scene.scale.setScalar(sc);
      box.setFromObject(scene);
      const center = new THREE.Vector3();
      box.getCenter(center);
      const off = extra.glbOffset ?? [0, 0, 0];
      scene.position.set(-center.x + off[0], -box.min.y + off[1], -center.z + off[2]);
      if (extra.glbRotY) scene.rotation.y = (extra.glbRotY * Math.PI) / 180;
      target.add(scene);
      onLoaded?.(Math.round(tris));
    },
    (err) => console.warn('GLTFLoader parse error', err),
  );
}

/* ------------------------------------------------ Библиотека 3D-деталей */
export interface PresetInfo {
  id: string;
  cat: string;
  label: string;
  items: PartSpec[];
}

const symX = (x: number, fn: (sx: number) => PartSpec[]): PartSpec[] => [...fn(x), ...fn(-x)];

export const PART_PRESETS: PresetInfo[] = [
  // Броня / ДЗ
  {
    id: 'era_block', cat: 'Броня', label: 'Блок ДЗ',
    items: [{ shape: 'box', size: [0.34, 0.14, 0.26], mat: 'era' }],
  },
  {
    id: 'era_panel', cat: 'Броня', label: 'Панель ДЗ (5×2)',
    items: Array.from({ length: 10 }, (_, i) => ({
      shape: 'box' as const,
      size: [0.34, 0.24, 0.12] as [number, number, number],
      pos: [((i % 5) - 2) * 0.37, (Math.floor(i / 5) - 0.5) * 0.27, 0] as [number, number, number],
      mat: 'era',
    })),
  },
  {
    id: 'side_skirt', cat: 'Броня', label: 'Бортовой экран',
    items: [
      { shape: 'box', size: [0.08, 0.72, 4.6], mat: 'rubber' },
      { shape: 'box', size: [0.11, 0.12, 4.6], pos: [0, 0.34, 0], mat: 'body2' },
    ],
  },
  {
    id: 'cage_armor', cat: 'Броня', label: 'Решётчатый экран',
    items: [
      ...Array.from({ length: 5 }, (_, i) => ({ shape: 'box' as const, size: [2.2, 0.04, 0.04] as [number, number, number], pos: [0, (i - 2) * 0.18, 0] as [number, number, number], mat: 'steel' })),
      ...symX(0.95, (sx) => [{ shape: 'box', size: [0.05, 0.85, 0.05], pos: [sx, 0, 0], mat: 'steel' }]),
    ],
  },
  {
    id: 'dozer_blade', cat: 'Отвалы', label: 'Бульдозерный отвал',
    items: [
      { shape: 'box', size: [3.3, 0.75, 0.12], rot: [-18, 0, 0], mat: 'steel' },
      { shape: 'box', size: [3.35, 0.12, 0.18], pos: [0, -0.34, 0.12], rot: [-35, 0, 0], mat: 'metal' },
      ...symX(1.05, (sx) => [
        { shape: 'box', size: [0.14, 0.16, 0.9], pos: [sx, -0.1, -0.45], mat: 'dark' },
        { shape: 'box', size: [0.08, 0.76, 0.35], pos: [sx * 1.56, 0, 0.12], mat: 'steel' },
      ]),
    ],
  },
  {
    id: 'spikes', cat: 'Отвалы', label: 'Таран с шипами',
    items: [
      { shape: 'box', size: [2.6, 0.24, 0.2], mat: 'steel' },
      ...Array.from({ length: 6 }, (_, i) => ({
        shape: 'cone' as const, size: [0.1, 0.55, 0] as [number, number, number],
        pos: [(i - 2.5) * 0.44, 0, 0.36] as [number, number, number], rot: [90, 0, 0] as [number, number, number], mat: 'metal',
      })),
    ],
  },
  {
    id: 'bumper', cat: 'Отвалы', label: 'Силовой бампер',
    items: [
      { shape: 'box', size: [2.4, 0.28, 0.26], mat: 'dark' },
      { shape: 'box', size: [1.8, 0.08, 0.08], pos: [0, 0.34, 0.05], mat: 'metal' },
      ...symX(0.7, (sx) => [{ shape: 'box', size: [0.08, 0.4, 0.08], pos: [sx, 0.18, 0.05], mat: 'metal' }]),
    ],
  },
  // Оптика / электроника
  {
    id: 'shtora', cat: 'Оптика', label: 'Пара «Штора-1»',
    items: symX(0.62, (sx) => [
      { shape: 'box', size: [0.34, 0.3, 0.32], pos: [sx, 0, 0], mat: 'dark' },
      { shape: 'cylinder', size: [0.12, 0.05, 0.12], pos: [sx, 0, 0.17], rot: [90, 0, 0], mat: 'glow', color: '#ff2222' },
    ]),
  },
  {
    id: 'headlight', cat: 'Оптика', label: 'Фара',
    items: [
      { shape: 'cylinder', size: [0.11, 0.14, 0.09], rot: [90, 0, 0], mat: 'dark' },
      { shape: 'cylinder', size: [0.09, 0.03, 0.09], pos: [0, 0, 0.08], rot: [90, 0, 0], mat: 'glow', color: '#fff3b8' },
    ],
  },
  {
    id: 'searchlight', cat: 'Оптика', label: 'Прожектор «Луна»',
    items: [
      { shape: 'cylinder', size: [0.22, 0.24, 0.18], rot: [90, 0, 0], mat: 'dark' },
      { shape: 'cylinder', size: [0.19, 0.03, 0.19], pos: [0, 0, 0.13], rot: [90, 0, 0], mat: 'glow', color: '#cfe8ff' },
    ],
  },
  {
    id: 'lightbar', cat: 'Оптика', label: 'Мигалка (красн./син.)',
    items: [
      { shape: 'box', size: [1.1, 0.07, 0.22], mat: 'dark' },
      { shape: 'box', size: [0.42, 0.12, 0.2], pos: [-0.28, 0.09, 0], mat: 'glow', color: '#ff2b2b' },
      { shape: 'box', size: [0.42, 0.12, 0.2], pos: [0.28, 0.09, 0], mat: 'glow', color: '#2b7bff' },
    ],
  },
  {
    id: 'optic_sight', cat: 'Оптика', label: 'Панорамный прицел',
    items: [
      { shape: 'cylinder', size: [0.2, 0.34, 0.22], mat: 'body2' },
      { shape: 'box', size: [0.26, 0.16, 0.08], pos: [0, 0.04, 0.19], mat: 'glass' },
    ],
  },
  // Радары
  {
    id: 'spin_radar', cat: 'Радары', label: 'Вращающийся радар',
    items: [
      { shape: 'cylinder', size: [0.12, 0.45, 0.16], pos: [0, 0.22, 0], mat: 'dark' },
      { shape: 'box', size: [1.45, 0.34, 0.12], pos: [0, 0.56, 0], mat: 'gray', anim: { type: 'spin', axis: 'y', speed: 3.6 } },
    ],
  },
  {
    id: 'afganit_radar', cat: 'Радары', label: 'Панель АФАР «Афганит»',
    items: [
      { shape: 'box', size: [0.82, 0.44, 0.08], mat: 'dark' },
      { shape: 'box', size: [0.74, 0.36, 0.04], pos: [0, 0, 0.05], mat: 'gray' },
    ],
  },
  {
    id: 'dish_radar', cat: 'Радары', label: 'Спутниковая тарелка',
    items: [
      { shape: 'cylinder', size: [0.06, 0.35, 0.08], pos: [0, 0.17, 0], mat: 'metal' },
      { shape: 'cylinder', size: [0.48, 0.12, 0.1], pos: [0, 0.44, 0.06], rot: [55, 0, 0], mat: 'white', anim: { type: 'oscillate', axis: 'y', speed: 1.6, amp: 0.7 } },
    ],
  },
  {
    id: 'wind_sensor', cat: 'Радары', label: 'Датчик ветра',
    items: [
      { shape: 'cylinder', size: [0.025, 0.58, 0.03], pos: [0, 0.29, 0], mat: 'dark' },
      { shape: 'box', size: [0.16, 0.06, 0.16], pos: [0, 0.59, 0], mat: 'gray' },
    ],
  },
  // Вооружение
  {
    id: 'rocket_pod', cat: 'Оружие', label: 'Блок НАР (9 труб)',
    items: [
      { shape: 'box', size: [0.72, 0.72, 1.15], mat: 'body2' },
      ...Array.from({ length: 9 }, (_, i) => ({
        shape: 'cylinder' as const, size: [0.08, 0.06, 0.08] as [number, number, number],
        pos: [((i % 3) - 1) * 0.2, (Math.floor(i / 3) - 1) * 0.2, 0.58] as [number, number, number],
        rot: [90, 0, 0] as [number, number, number], mat: 'dark',
      })),
    ],
  },
  {
    id: 'atgm_tube', cat: 'Оружие', label: 'ПТУР «Корнет»',
    items: [
      { shape: 'cylinder', size: [0.1, 1.25, 0.1], rot: [90, 0, 0], mat: 'era' },
      { shape: 'cylinder', size: [0.125, 0.08, 0.125], pos: [0, 0, 0.58], rot: [90, 0, 0], mat: 'dark' },
      { shape: 'cylinder', size: [0.125, 0.08, 0.125], pos: [0, 0, -0.58], rot: [90, 0, 0], mat: 'dark' },
    ],
  },
  {
    id: 'dshk_mg', cat: 'Оружие', label: 'Пулемёт ДШК',
    items: [
      { shape: 'cylinder', size: [0.03, 0.34, 0.04], pos: [0, 0.15, 0], mat: 'dark' },
      { shape: 'box', size: [0.12, 0.14, 0.38], pos: [0, 0.36, 0], mat: 'steel' },
      { shape: 'cylinder', size: [0.025, 1.15, 0.03], pos: [0, 0.37, 0.65], rot: [90, 0, 0], mat: 'steel' },
      { shape: 'box', size: [0.16, 0.2, 0.12], pos: [0.14, 0.32, 0.02], mat: 'era' },
    ],
  },
  {
    id: 'minigun', cat: 'Оружие', label: 'Миниган (вращ.)',
    items: [
      { shape: 'box', size: [0.24, 0.24, 0.38], mat: 'dark' },
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return {
          shape: 'cylinder' as const, size: [0.022, 1.1, 0.022] as [number, number, number],
          pos: [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.72] as [number, number, number],
          rot: [90, 0, 0] as [number, number, number], mat: 'metal',
        };
      }),
    ],
  },
  {
    id: 'katyusha', cat: 'Оружие', label: 'Пакет РСЗО',
    items: [
      { shape: 'box', size: [1.9, 0.16, 2.2], rot: [-18, 0, 0], mat: 'steel' },
      ...Array.from({ length: 6 }, (_, i) => ({
        shape: 'cylinder' as const, size: [0.09, 2.35, 0.09] as [number, number, number],
        pos: [(i - 2.5) * 0.32, 0.2, 0] as [number, number, number], rot: [72, 0, 0] as [number, number, number], mat: 'rust',
      })),
    ],
  },
  // Авиация / тяга
  {
    id: 'rotor_main', cat: 'Авиа', label: 'Несущий винт',
    items: [
      { shape: 'cylinder', size: [0.1, 0.45, 0.14], pos: [0, 0.22, 0], mat: 'steel' },
      { shape: 'box', size: [7.6, 0.05, 0.28], pos: [0, 0.46, 0], mat: 'dark', anim: { type: 'spin', axis: 'y', speed: 14 } },
      { shape: 'box', size: [0.28, 0.05, 7.6], pos: [0, 0.46, 0], mat: 'dark', anim: { type: 'spin', axis: 'y', speed: 14 } },
    ],
  },
  {
    id: 'drone_prop', cat: 'Авиа', label: 'Винт дрона',
    items: [
      { shape: 'torus', size: [0.68, 0.06, 0], rot: [90, 0, 0], mat: 'dark' },
      { shape: 'box', size: [1.22, 0.04, 0.14], mat: 'gray', anim: { type: 'spin', axis: 'y', speed: 22 } },
    ],
  },
  {
    id: 'wing', cat: 'Авиа', label: 'Крыло',
    items: [
      { shape: 'box', size: [2.8, 0.1, 1.3], mat: 'body2' },
      { shape: 'box', size: [0.1, 0.45, 1.1], pos: [1.4, 0.18, 0], mat: 'body' },
    ],
  },
  {
    id: 'jet_thruster', cat: 'Авиа', label: 'Реактивное сопло',
    items: [
      { shape: 'cylinder', size: [0.34, 0.85, 0.26], rot: [90, 0, 0], mat: 'steel' },
      { shape: 'cylinder', size: [0.24, 0.06, 0.24], pos: [0, 0, -0.44], rot: [90, 0, 0], mat: 'glow', color: '#45c4ff' },
    ],
  },
  // Баки / груз / декор
  {
    id: 'fuel_drum', cat: 'Груз', label: 'Топливная бочка',
    items: [
      { shape: 'cylinder', size: [0.22, 0.96, 0.22], rot: [90, 0, 0], mat: 'rust' },
      { shape: 'cylinder', size: [0.235, 0.05, 0.235], pos: [0, 0, 0.28], rot: [90, 0, 0], mat: 'metal' },
      { shape: 'cylinder', size: [0.235, 0.05, 0.235], pos: [0, 0, -0.28], rot: [90, 0, 0], mat: 'metal' },
    ],
  },
  {
    id: 'ammo_box', cat: 'Груз', label: 'Ящик ЗИП',
    items: [
      { shape: 'box', size: [0.46, 0.32, 0.85], mat: 'body2' },
      { shape: 'box', size: [0.49, 0.05, 0.88], pos: [0, 0.15, 0], mat: 'dark' },
    ],
  },
  {
    id: 'log', cat: 'Груз', label: 'Бревно самовытаск.',
    items: [{ shape: 'cylinder', size: [0.16, 2.3, 0.16], rot: [0, 0, 90], mat: 'wood' }],
  },
  {
    id: 'exhaust_pipe', cat: 'Декор', label: 'Выхлопная труба',
    items: [
      { shape: 'cylinder', size: [0.09, 1.15, 0.09], mat: 'rust' },
      { shape: 'cylinder', size: [0.1, 0.24, 0.1], pos: [0, 0.6, -0.07], rot: [-32, 0, 0], mat: 'dark' },
    ],
  },
  {
    id: 'flag', cat: 'Декор', label: 'Красный флаг',
    items: [
      { shape: 'cylinder', size: [0.02, 1.8, 0.02], pos: [0, 0.9, 0], mat: 'metal' },
      { shape: 'plane', size: [0.95, 0.52, 0], pos: [0, 1.52, -0.48], rot: [0, 90, 0], mat: 'fabric', color: '#c41e1e', anim: { type: 'oscillate', axis: 'y', speed: 5, amp: 0.18 } },
    ],
  },
  {
    id: 'antenna', cat: 'Декор', label: 'Длинная антенна',
    items: [
      { shape: 'cylinder', size: [0.05, 0.14, 0.06], pos: [0, 0.07, 0], mat: 'dark' },
      { shape: 'cylinder', size: [0.008, 2.2, 0.015], pos: [0, 1.18, 0], mat: 'dark', anim: { type: 'oscillate', axis: 'x', speed: 3.2, amp: 0.05 } },
    ],
  },
  {
    id: 'spoiler', cat: 'Декор', label: 'Спойлер',
    items: [
      { shape: 'box', size: [2.5, 0.08, 0.48], pos: [0, 0.56, 0], rot: [12, 0, 0], mat: 'dark' },
      ...symX(0.85, (sx) => [{ shape: 'box', size: [0.08, 0.58, 0.28], pos: [sx, 0.28, 0], mat: 'dark' }]),
    ],
  },
  {
    id: 'wheel_car', cat: 'Ходовая', label: 'Колесо',
    items: [
      { shape: 'cylinder', size: [0.46, 0.34, 0.46], rot: [0, 0, 90], mat: 'rubber' },
      { shape: 'cylinder', size: [0.27, 0.37, 0.27], rot: [0, 0, 90], mat: 'metal' },
    ],
  },
];

const PRESET_MAP = Object.fromEntries(PART_PRESETS.map((p) => [p.id, p]));

function makeMat(spec: PartSpec, pal: Record<string, THREE.Material>, own: THREE.Material[]): THREE.Material {
  const name = (spec.mat ?? 'body').toLowerCase();
  if (!spec.color && !spec.emissive && spec.opacity === undefined && pal[name]) return pal[name];
  const color = spec.color ?? (name === 'glow' ? '#4df3ff' : name === 'glass' ? '#7ec4e8' : '#7a8072');
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: name === 'glass' ? 0.08 : name === 'wool' ? 0.98 : name === 'fabric' ? 0.93 : name === 'metal' || name === 'steel' ? 0.38 : name === 'glow' ? 0.2 : 0.78,
    metalness: name === 'glass' ? 0.15 : name === 'metal' || name === 'steel' ? 0.78 : 0.1,
    emissive: spec.emissive ?? (name === 'glow' ? color : '#000000'),
    emissiveIntensity: name === 'glow' || spec.emissive ? 1.35 : 0,
    transparent: name === 'glass' || (spec.opacity !== undefined && spec.opacity < 1),
    opacity: spec.opacity ?? (name === 'glass' ? 0.45 : 1),
    side: spec.shape === 'plane' || name === 'fabric' ? THREE.DoubleSide : THREE.FrontSide,
  });
  own.push(m);
  return m;
}

function makeShapeGeo(spec: PartSpec): THREE.BufferGeometry {
  const [a, b, c] = spec.size ?? [0.6, 0.6, 0.6];
  switch (spec.shape) {
    case 'cylinder': return new THREE.CylinderGeometry(c || a, a, b, 14);
    case 'sphere': {
      const g = new THREE.SphereGeometry(a, 14, 10);
      if (b && b !== a || c && c !== a) g.scale(1, (b || a) / a, (c || a) / a);
      return g;
    }
    case 'cone': return new THREE.ConeGeometry(a, b, 12);
    case 'torus': return new THREE.TorusGeometry(a, b || a * 0.18, 10, 22);
    case 'plane': return new THREE.PlaneGeometry(a, b);
    case 'wedge': {
      const sh = new THREE.Shape([new THREE.Vector2(-c / 2, -b / 2), new THREE.Vector2(c / 2, -b / 2), new THREE.Vector2(-c / 2, b / 2)]);
      const g = new THREE.ExtrudeGeometry(sh, { depth: a, bevelEnabled: false });
      g.rotateY(-Math.PI / 2);
      g.translate(a / 2, 0, 0);
      return g;
    }
    case 'box':
    default: return new THREE.BoxGeometry(a, b, c);
  }
}

export function attachModParts(
  roots: { hull: THREE.Group; turret: THREE.Group; gun: THREE.Group },
  parts: PartSpec[],
  palette: Record<string, THREE.Material>,
) {
  const anims: AnimHandle[] = [];
  const mats: THREE.Material[] = [];
  let tris = 0;

  const buildOne = (spec: PartSpec): THREE.Object3D => {
    let node: THREE.Object3D;
    if (spec.preset && PRESET_MAP[spec.preset]) {
      const g = new THREE.Group();
      for (const child of PRESET_MAP[spec.preset].items) {
        const merged: PartSpec = {
          ...child,
          color: spec.color ?? child.color,
          mat: spec.mat ?? child.mat,
          emissive: spec.emissive ?? child.emissive,
          opacity: spec.opacity ?? child.opacity,
        };
        g.add(buildOne(merged));
      }
      node = g;
    } else {
      const geo = makeShapeGeo(spec);
      const mesh = new THREE.Mesh(geo, makeMat(spec, palette, mats));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      tris += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      node = mesh;
    }
    if (spec.pos) node.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    if (spec.rot) node.rotation.set((spec.rot[0] * Math.PI) / 180, (spec.rot[1] * Math.PI) / 180, (spec.rot[2] * Math.PI) / 180);
    if (typeof spec.scale === 'number') node.scale.setScalar(spec.scale);
    else if (Array.isArray(spec.scale)) node.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
    if (spec.anim) {
      const axis = spec.anim.axis ?? 'y';
      const base = spec.anim.type === 'piston' ? node.position[axis] : node.rotation[axis];
      anims.push({
        obj: node,
        kind: spec.anim.type,
        axis,
        speed: spec.anim.speed ?? 3,
        amp: spec.anim.amp ?? 0.35,
        phase: spec.anim.phase ?? 0,
        base,
      });
    }
    return node;
  };

  for (const spec of parts) {
    if (!spec || (!spec.preset && !spec.shape)) continue;
    const host = spec.parent === 'turret' ? roots.turret : spec.parent === 'gun' ? roots.gun : roots.hull;
    host.add(buildOne(spec));
  }
  return { anims, mats, tris: Math.round(tris) };
}

export function stepAnims(anims: AnimHandle[], time: number, dt: number) {
  for (const a of anims) {
    if (a.kind === 'spin') a.obj.rotation[a.axis] += a.speed * dt;
    else if (a.kind === 'oscillate') a.obj.rotation[a.axis] = a.base + Math.sin(time * a.speed + a.phase) * a.amp;
    else if (a.kind === 'piston') a.obj.position[a.axis] = a.base + Math.sin(time * a.speed + a.phase) * a.amp;
  }
}
