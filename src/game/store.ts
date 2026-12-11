import JSZip from 'jszip';
import { MapData, TerrainDef, WaterDef, builtinMaps } from './maps';
import { ModTankExtra, PartSpec, deleteModBlob, saveModBlob } from './modParts';
import { TANKS, TANK_BY_ID, TankDef } from './tanks';

/* ------------------------------------------------------------ Профиль */
export interface Profile {
  id: string; nick: string; avatar: number;
  wins: number; deaths: number; frags: number; battles: number; damage: number;
}

const PK = 'tb_profile_v2';
export function loadProfile(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(PK) || 'null');
    if (p && p.id) return p;
  } catch { /* ignore */ }
  const p: Profile = {
    id: String(Math.floor(100000 + Math.random() * 900000)),
    nick: 'Tanker' + Math.floor(Math.random() * 90 + 10),
    avatar: 0, wins: 0, deaths: 0, frags: 0, battles: 0, damage: 0,
  };
  saveProfile(p);
  return p;
}
export function saveProfile(p: Profile) { localStorage.setItem(PK, JSON.stringify(p)); }
export const winrate = (p: Profile) => (p.battles ? Math.round((p.wins / p.battles) * 100) : 0);

export function loadSelectedTank(): string { return localStorage.getItem('tb_tank') || 't3485'; }
export function saveSelectedTank(id: string) { localStorage.setItem('tb_tank', id); }

/* ------------------------------------------------------------ Моды */
export type ModKind = 'map' | 'tank' | 'boost' | 'script';
export interface Mod {
  id: string; kind: ModKind; name: string; enabled: boolean;
  data: Record<string, unknown>; code?: string; glbKey?: string; size: number;
}

const MK = 'tb_mods_v2';
export function loadMods(): Mod[] {
  try { return JSON.parse(localStorage.getItem(MK) || '[]'); } catch { return []; }
}
export function saveMods(m: Mod[]) {
  try {
    localStorage.setItem(MK, JSON.stringify(m));
  } catch (e) {
    console.warn('Не удалось сохранить моды в localStorage', e);
  }
}

export async function removeModAsset(m: Mod) {
  const key = m.glbKey ?? (typeof m.data.glbKey === 'string' ? m.data.glbKey : undefined);
  if (key) await deleteModBlob(key);
}

const KIND_ALIASES: Record<string, ModKind> = {
  map: 'map', maps: 'map',
  tank: 'tank', tanks: 'tank', vehicle: 'tank',
  strengthenings: 'boost', strengthening: 'boost', boost: 'boost', upgrade: 'boost',
  script: 'script', js: 'script', plugin: 'script',
};

function newId() {
  return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function normalizeMod(cfg: Record<string, unknown>, fileName: string, code?: string, glbKey?: string, extraBytes = 0): Mod {
  const type = String(cfg.type ?? cfg.category ?? (glbKey ? 'tank' : code ? 'script' : 'map')).toLowerCase();
  const kind = KIND_ALIASES[type] ?? 'map';
  const nested = typeof cfg.data === 'object' && cfg.data && !Array.isArray(cfg.data) ? (cfg.data as Record<string, unknown>) : {};
  const data: Record<string, unknown> = { ...nested, ...cfg };
  delete data.data;
  if (glbKey) data.glbKey = glbKey;
  return {
    id: newId(),
    kind,
    name: String(cfg.name ?? fileName.replace(/\.[^.]+$/, '')),
    enabled: true,
    data,
    code,
    glbKey,
    size: JSON.stringify(data).length + (code?.length ?? 0) + extraBytes,
  };
}

export async function importModFile(file: File): Promise<Mod[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.glb') || name.endsWith('.gltf')) {
    const buf = await file.arrayBuffer();
    const key = 'glb_' + newId();
    await saveModBlob(key, buf);
    return [normalizeMod({ type: 'tank', name: file.name.replace(/\.[^.]+$/, ''), base: 't3485', hideBase: true, vehicleType: 'custom' }, file.name, undefined, key, buf.byteLength)];
  }
  if (name.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    let cfg: Record<string, unknown> = {};
    let code: string | undefined;
    let glbKey: string | undefined;
    let glbSize = 0;
    for (const [fn, entry] of Object.entries(zip.files)) {
      if (entry.dir) continue;
      const l = fn.toLowerCase();
      if (l.endsWith('.json') && !Object.keys(cfg).length) cfg = JSON.parse(await entry.async('string'));
      else if (l.endsWith('.js') && !code) code = await entry.async('string');
      else if ((l.endsWith('.glb') || l.endsWith('.gltf')) && !glbKey) {
        const buf = await entry.async('arraybuffer');
        glbKey = 'glb_' + newId();
        glbSize = buf.byteLength;
        await saveModBlob(glbKey, buf);
      }
    }
    if (!Object.keys(cfg).length && !code && !glbKey) throw new Error('В ZIP нет .json, .js или .glb');
    if (glbKey && cfg.hideBase === undefined) cfg.hideBase = true;
    const m = normalizeMod(cfg, file.name, code, glbKey, glbSize);
    if (code && !cfg.type && !glbKey) m.kind = 'script';
    return [m];
  }
  const text = await file.text();
  if (name.endsWith('.js')) return [normalizeMod({ type: 'script', name: file.name.replace(/\.js$/i, '') }, file.name, text)];
  const j = JSON.parse(text);
  const arr = Array.isArray(j) ? j : [j];
  return arr.map((c) => normalizeMod(c, file.name));
}

const num = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) ? v : d);
const vec3 = (v: unknown): [number, number, number] | undefined =>
  Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && isFinite(x))
    ? [v[0], v[1], v[2]]
    : undefined;
const boolOn = (v: unknown) => v === true || String(v).toLowerCase() === 'on' || v === 1;

export function modMaps(mods: Mod[]): MapData[] {
  return mods.filter((m) => m.kind === 'map' && m.enabled).map((m) => {
    const d = m.data;
    const size = Math.max(40, Math.min(600, num(d.mapSize ?? d.size, 130)));
    const tod = d.timeOfDay === 'sunset' || d.timeOfDay === 'night' ? d.timeOfDay : 'day';
    const defaultSky = tod === 'night' ? '#131d2e' : tod === 'sunset' ? '#e69f6b' : '#99c4ea';
    const rawWater = d.water;
    const water: WaterDef | undefined =
      typeof rawWater === 'number' && isFinite(rawWater)
        ? { level: rawWater }
        : rawWater && typeof rawWater === 'object' && isFinite(num((rawWater as WaterDef).level, NaN))
          ? (rawWater as WaterDef)
          : undefined;
    const terrain = d.terrain && typeof d.terrain === 'object' ? (d.terrain as TerrainDef) : undefined;
    return {
      id: 'mod:' + m.id,
      name: m.name,
      desc: String(d.desc ?? d.description ?? 'Пользовательская карта'),
      size,
      mod: true,
      ground: String(d.ground ?? d.groundColor ?? '#627340'),
      sky: String(d.sky ?? d.skyColor ?? defaultSky),
      fog: num(d.fog, tod === 'night' ? 0.0052 : 0.0032),
      timeOfDay: tod,
      sunColor: typeof d.sunColor === 'string' ? d.sunColor : undefined,
      sunIntensity: typeof d.sunIntensity === 'number' ? d.sunIntensity : undefined,
      gravity: typeof d.gravity === 'number' && isFinite(d.gravity) ? Math.max(2, Math.min(60, d.gravity)) : undefined,
      noBounds: boolOn(d.noBounds),
      snow: boolOn(d.snow),
      desert: boolOn(d.desert),
      terrain,
      water,
      autoTrees: num(d.autoTrees, 0),
      spawns: d.spawns && typeof d.spawns === 'object' ? (d.spawns as MapData['spawns']) : undefined,
      blocks: Array.isArray(d.blocks) ? (d.blocks as MapData['blocks']).filter((b) => b && isFinite(b.w) && isFinite(b.h)) : [],
      ramps: Array.isArray(d.ramps) ? (d.ramps as MapData['ramps']).filter((b) => b && isFinite(b.w) && isFinite(b.d)) : [],
      trees: Array.isArray(d.trees) ? (d.trees as MapData['trees']).filter((t) => t && isFinite(t.x) && isFinite(t.z)) : [],
    };
  });
}

export function allMaps(mods: Mod[]): MapData[] { return [...builtinMaps(), ...modMaps(mods)]; }

export function modTanks(mods: Mod[]): TankDef[] {
  const out: TankDef[] = [];
  for (const m of mods) {
    if (m.kind !== 'tank' || !m.enabled) continue;
    const d = m.data;
    const baseRaw = String(d.base ?? d.baseTank ?? d.model ?? 't3485').toLowerCase();
    const isCustom = baseRaw === 'none' || baseRaw === 'custom';
    const base = TANK_BY_ID[baseRaw] ?? TANK_BY_ID.t3485;
    const s = { ...base.stats };
    const st = (typeof d.stats === 'object' && d.stats ? d.stats : d) as Record<string, unknown>;
    s.hp = Math.max(50, num(st.hp, s.hp));
    s.dmg = Math.max(5, num(st.damage ?? st.dmg, s.dmg));
    s.reload = Math.max(0.08, num(st.reload, s.reload));
    s.speed = Math.max(1, num(st.speed, s.speed));
    s.turn = Math.max(0.2, num(st.turn, s.turn));
    s.tspeed = Math.max(0.2, num(st.turretSpeed ?? st.tspeed, s.tspeed));
    s.gunUp = num(st.maxPitch ?? st.gunUp, s.gunUp);
    s.gunDown = Math.abs(num(st.minPitch ?? st.gunDown, s.gunDown));

    const vehicleType = String(d.vehicleType ?? d.role ?? base.role);
    const fly = boolOn(d.fly) || vehicleType === 'drone' || vehicleType === 'helicopter';
    const susp = d.suspension && typeof d.suspension === 'object' ? (d.suspension as ModTankExtra['suspension']) : undefined;
    const extra: ModTankExtra = {
      vehicleType,
      fly,
      hideBase: isCustom || boolOn(d.hideBase),
      scale: typeof d.scale === 'number' && isFinite(d.scale) ? d.scale : undefined,
      shellSpeed: typeof d.shellSpeed === 'number' && isFinite(d.shellSpeed) ? Math.max(30, Math.min(500, d.shellSpeed)) : undefined,
      shellColor: typeof d.shellColor === 'string' ? d.shellColor : undefined,
      splash: typeof d.splash === 'number' && isFinite(d.splash) ? Math.max(0, Math.min(25, d.splash)) : undefined,
      burst: typeof d.burst === 'number' && isFinite(d.burst) ? Math.max(1, Math.min(10, Math.round(d.burst))) : undefined,
      recoilForce: typeof d.recoilForce === 'number' && isFinite(d.recoilForce) ? d.recoilForce : undefined,
      turretPos: vec3(d.turretPos),
      muzzlePos: vec3(d.muzzlePos),
      turretColor: typeof d.turretColor === 'string' ? d.turretColor : undefined,
      suspension: susp,
      parts: Array.isArray(d.parts) ? (d.parts as PartSpec[]) : undefined,
      glbKey: m.glbKey ?? (typeof d.glbKey === 'string' ? d.glbKey : undefined),
      glbScale: typeof d.glbScale === 'number' ? d.glbScale : undefined,
      glbOffset: vec3(d.glbOffset),
      glbRotY: typeof d.glbRotY === 'number' ? d.glbRotY : undefined,
    };
    const bodyCol = typeof d.color === 'string' ? d.color : base.colors.body;
    out.push({
      ...base,
      id: 'mod:' + m.id,
      name: m.name + ' [MOD]',
      roman: String(d.roman ?? 'M'),
      stats: s,
      desc: String(d.desc ?? d.description ?? `Мод (${vehicleType}) на базе ${base.name}`),
      colors: {
        ...base.colors,
        body: bodyCol,
        body2: typeof d.body2 === 'string' ? d.body2 : (d.color ? undefined : base.colors.body2),
        era: typeof d.era === 'string' ? d.era : base.colors.era,
        metal: typeof d.metal === 'string' ? d.metal : base.colors.metal,
      },
      role: vehicleType,
      extra,
    });
  }
  return out;
}

export function allTanks(mods: Mod[]): TankDef[] { return [...TANKS, ...modTanks(mods)]; }

export interface Boost {
  hp: number; dmg: number; speed: number; reload: number;
  turretSpeed: number; shellSpeed: number; gravity: number;
  repairBonus: number; regen: number; vampirism: number; splash: number; bounceBonus: number;
}

export function boostFor(mods: Mod[]): Boost {
  const b: Boost = {
    hp: 1, dmg: 1, speed: 1, reload: 1,
    turretSpeed: 1, shellSpeed: 1, gravity: 1,
    repairBonus: 0, regen: 0, vampirism: 0, splash: 0, bounceBonus: 0,
  };
  for (const m of mods) {
    if (m.kind !== 'boost' || !m.enabled) continue;
    const d = m.data;
    b.hp *= num(d.hpMul ?? d.hp, 1);
    b.dmg *= num(d.damageMul ?? d.dmgMul ?? d.damage, 1);
    b.speed *= num(d.speedMul ?? d.speed, 1);
    b.reload *= num(d.reloadMul ?? d.reload, 1);
    b.turretSpeed *= num(d.turretSpeedMul ?? d.turretSpeed, 1);
    b.shellSpeed *= num(d.shellSpeedMul ?? d.shellSpeed, 1);
    b.gravity *= num(d.gravityMul, 1);
    b.repairBonus += num(d.repairBonus, 0);
    b.regen += num(d.regen, 0);
    b.vampirism += num(d.vampirism, 0);
    b.splash += num(d.splash, 0);
    b.bounceBonus += num(d.bounceBonus, 0);
  }
  const cl = (v: number, a = 0.2, c = 5) => Math.max(a, Math.min(c, v));
  return {
    hp: cl(b.hp), dmg: cl(b.dmg), speed: cl(b.speed), reload: cl(b.reload, 0.15, 4),
    turretSpeed: cl(b.turretSpeed), shellSpeed: cl(b.shellSpeed, 0.4, 3), gravity: cl(b.gravity, 0.25, 2.5),
    repairBonus: cl(b.repairBonus, 0, 10), regen: cl(b.regen, 0, 120),
    vampirism: cl(b.vampirism, 0, 0.8), splash: cl(b.splash, 0, 18), bounceBonus: cl(b.bounceBonus, 0, 0.5),
  };
}

export function scriptsFor(mods: Mod[]) {
  return mods.filter((m) => m.enabled && m.code).map((m) => ({ name: m.name, code: m.code! }));
}

export const TEMPLATES: Record<ModKind, { file: string; content: unknown }> = {
  map: {
    file: 'my_map.json',
    content: {
      type: 'map',
      name: 'Моя карта',
      desc: 'Холмы, вода и трамплины',
      mapSize: 130,
      ground: '#627340',
      timeOfDay: 'day',
      gravity: 22,
      noBounds: false,
      autoTrees: 45,
      terrain: {
        amp: 2.2,
        scale: 38,
        bump: 0.26,
        seed: 42,
        hills: [{ x: 25, z: 10, r: 22, h: 3.6 }],
        flats: [{ x: 0, z: 0, r: 18 }],
      },
      water: { level: -1.0, color: '#357b8f', opacity: 0.78 },
      blocks: [
        { x: 0, z: 0, w: 14, d: 14, h: 2.0, mat: 'concrete', color: '#8a8a82' },
        { x: 20, z: -8, w: 10, d: 4, h: 0.5, y: 2.6, mat: 'metal', color: '#6b727a' },
      ],
      ramps: [{ x: 0, z: -12, w: 8, d: 10, h: 2.0, rot: 0 }],
      trees: [{ x: -20, z: 15, kind: 'oak', s: 1.2 }, { x: -25, z: -10, kind: 'pine', s: 1.1 }],
    },
  },
  tank: {
    file: 'my_tank.json',
    content: {
      type: 'tank',
      name: 'Т-34 Тюнинг',
      base: 't3485',
      vehicleType: 'tank',
      fly: 'off',
      color: '#6b4232',
      scale: 1,
      splash: 4,
      burst: 1,
      shellSpeed: 190,
      shellColor: '#ffd37a',
      suspension: { travel: 0.3, stiffness: 0.9, damping: 0.85 },
      stats: { hp: 1300, damage: 210, reload: 2.5, speed: 15, maxPitch: 24, minPitch: 8 },
      parts: [
        { preset: 'dozer_blade', parent: 'hull', pos: [0, 0.68, 3.25] },
        { preset: 'spin_radar', parent: 'turret', pos: [0, 0.58, -0.75] },
        { preset: 'flag', parent: 'turret', pos: [-0.75, 0.52, -0.95] },
      ],
    },
  },
  boost: {
    file: 'my_boost.json',
    content: {
      type: 'Strengthenings',
      name: 'Броня + Реген',
      hpMul: 1.4,
      damageMul: 1.25,
      speedMul: 1.2,
      reloadMul: 0.85,
      regen: 12,
      vampirism: 0.18,
      splash: 2.5,
      repairBonus: 2,
    },
  },
  script: {
    file: 'my_script.js',
    content:
      "// События: start, tick, fire, hit, kill, repair, land, key\n" +
      "// Автоочистка: TB.addObject(mesh), TB.setInterval(fn, ms), TB.onCleanup(fn)\n" +
      "TB.on('start', () => TB.say('Скрипт активен! Нажми [G] для прыжка'));\n" +
      "TB.on('key', (code) => {\n" +
      "  if (code === 'KeyG' && TB.game.player.alive) {\n" +
      "    TB.game.player.vy = 11;\n" +
      "    TB.say('Прыжок!');\n" +
      "  }\n" +
      "});\n",
  },
};

export interface SampleMod {
  key: string;
  kind: ModKind;
  title: string;
  desc: string;
  create: () => Mod;
}

export const SAMPLE_MODS: SampleMod[] = [
  {
    key: 'ramp_park',
    kind: 'map',
    title: 'Трамплин-парк (Закат)',
    desc: 'Холмы, большое озеро, мостик, серия высоких трамплинов и лёгкая гравитация 15',
    create: () =>
      normalizeMod(
        {
          type: 'map',
          name: 'Трамплин-парк',
          desc: 'Трамплины, холмы, озеро, гравитация 15',
          mapSize: 160,
          ground: '#6c7542',
          timeOfDay: 'sunset',
          gravity: 15,
          autoTrees: 55,
          terrain: {
            amp: 2.0,
            scale: 42,
            bump: 0.32,
            seed: 303,
            hills: [
              { x: -36, z: 2, r: 29, h: -3.5 },
              { x: 36, z: 22, r: 25, h: 4.5 },
              { x: 34, z: -26, r: 23, h: 3.5 },
            ],
            flats: [
              { x: 0, z: -34, r: 18 },
              { x: 0, z: 0, r: 22 },
            ],
          },
          water: { level: -2.15, color: '#2f7285', opacity: 0.82 },
          blocks: [
            { x: 0, z: 0, w: 14, d: 14, h: 2.6, mat: 'concrete', color: '#8e8a80' },
            { x: 0, z: 22, w: 12, d: 12, h: 2.6, mat: 'metal', color: '#6b7278' },
            { x: 0, z: 11, w: 6.5, d: 10, h: 0.55, y: 2.05, mat: 'wood', color: '#8f6942' },
            { x: 18, z: -18, w: 9, d: 9, h: 1.8, mat: 'brick', color: '#9c785c' },
          ],
          ramps: [
            { x: 0, z: -13, w: 8.5, d: 12, h: 2.6, rot: 0, color: '#9a9280' },
            { x: -13, z: 0, w: 7, d: 11, h: 2.6, rot: Math.PI / 2 },
            { x: 13, z: 0, w: 7, d: 11, h: 2.6, rot: -Math.PI / 2 },
            { x: -12, z: -34, w: 7, d: 11, h: 2.9, rot: 0, color: '#b5935a' },
            { x: 12, z: -34, w: 7, d: 11, h: 3.4, rot: 0, color: '#b57b5a' },
            { x: 0, z: 34, w: 8, d: 12, h: 2.6, rot: Math.PI },
          ],
          trees: [],
        },
        'ramp_park.json',
      ),
  },
  {
    key: 't90_heavy',
    kind: 'tank',
    title: 'Т-90А Штурмовой',
    desc: 'Отвал, вращающийся радар, блоки НАР, залп ×2, фугасный радиус 5 м, мягкая подвеска',
    create: () =>
      normalizeMod(
        {
          type: 'tank',
          name: 'Т-90А Штурмовой',
          desc: 'Отвал, радар, ракетницы НАР, залп ×2 и мягкие торсионы',
          base: 't90a',
          vehicleType: 'tank',
          color: '#4e583b',
          turretColor: '#3f4a32',
          splash: 5.5,
          burst: 2,
          shellSpeed: 200,
          shellColor: '#ffaa44',
          recoilForce: 1.35,
          suspension: { travel: 0.34, stiffness: 0.8, damping: 0.72 },
          stats: { hp: 2200, damage: 240, reload: 3.8, speed: 15, maxPitch: 18, minPitch: 7 },
          parts: [
            { preset: 'dozer_blade', parent: 'hull', pos: [0, 0.72, 3.65] },
            { preset: 'spin_radar', parent: 'turret', pos: [0, 0.85, -1.25] },
            { preset: 'rocket_pod', parent: 'turret', pos: [1.48, 0.58, 0.15] },
            { preset: 'rocket_pod', parent: 'turret', pos: [-1.48, 0.58, 0.15] },
            { preset: 'flag', parent: 'turret', pos: [0.95, 0.72, -1.35] },
          ],
        },
        't90_assault.json',
      ),
  },
  {
    key: 'heli_tank',
    kind: 'tank',
    title: 'Верто-танк К-34',
    desc: 'Летающий танк (E / Q или ▲ / ▼), вращающийся несущий винт, крылья и сопла',
    create: () =>
      normalizeMod(
        {
          type: 'tank',
          name: 'Верто-танк К-34',
          desc: 'Режим полёта: E/Q на ПК или ▲/▼ на телефоне',
          base: 't3485',
          vehicleType: 'helicopter',
          fly: 'on',
          color: '#3f4f5c',
          shellSpeed: 230,
          shellColor: '#56e8ff',
          splash: 4,
          stats: { hp: 1100, damage: 190, reload: 2.2, speed: 19, maxPitch: 30, minPitch: 38 },
          parts: [
            { preset: 'rotor_main', parent: 'turret', pos: [0, 0.66, -0.15] },
            { preset: 'wing', parent: 'hull', pos: [2.25, 1.32, -0.2], rot: [0, 0, 5] },
            { preset: 'wing', parent: 'hull', pos: [-2.25, 1.32, -0.2], rot: [0, 180, 5] },
            { preset: 'jet_thruster', parent: 'hull', pos: [0.75, 1.22, -3.15] },
            { preset: 'jet_thruster', parent: 'hull', pos: [-0.75, 1.22, -3.15] },
            { preset: 'lightbar', parent: 'turret', pos: [0, 0.64, 0.6] },
          ],
        },
        'heli_tank.json',
      ),
  },
  {
    key: 'turbo_vamp',
    kind: 'boost',
    title: 'Турбо + Вампиризм',
    desc: '+30% скорости, -20% перезарядки, реген 14 HP/с и лечение 20% от нанесённого урона',
    create: () =>
      normalizeMod(
        {
          type: 'Strengthenings',
          name: 'Турбо + Вампиризм',
          speedMul: 1.3,
          reloadMul: 0.8,
          turretSpeedMul: 1.25,
          regen: 14,
          vampirism: 0.2,
          repairBonus: 2,
        },
        'turbo_vamp.json',
      ),
  },
  {
    key: 'airstrike_js',
    kind: 'script',
    title: 'Авиаудар по [G]',
    desc: 'Нажмите G в бою — вызывает серию из 6 взрывов в точке прицела (перезарядка 10 с)',
    create: () =>
      normalizeMod(
        { type: 'script', name: 'Авиаудар [G]' },
        'airstrike.js',
        "let next = 0;\n" +
          "TB.on('start', () => TB.say('Авиаудар готов — нажми [G]!'));\n" +
          "TB.on('key', (code) => {\n" +
          "  if (code !== 'KeyG') return;\n" +
          "  if (TB.game.time < next) return TB.say('Перезарядка: ' + Math.ceil(next - TB.game.time) + ' с');\n" +
          "  const p = TB.game.player;\n" +
          "  if (!p.alive) return;\n" +
          "  next = TB.game.time + 10;\n" +
          "  const ax = p.ctl.ax, az = p.ctl.az;\n" +
          "  TB.say('Вызов авиаудара!');\n" +
          "  for (let i = 0; i < 6; i++) {\n" +
          "    TB.setTimeout(() => {\n" +
          "      const x = ax + (Math.random() - 0.5) * 14;\n" +
          "      const z = az + (Math.random() - 0.5) * 14;\n" +
          "      const y = TB.game.heightAt(x, z) + 0.4;\n" +
          "      TB.game.explode(x, y, z, 1.5, 190, 9, p);\n" +
          "    }, 350 + i * 240);\n" +
          "  }\n" +
          "});\n",
      ),
  },
];
