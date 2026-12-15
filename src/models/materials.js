import * as THREE from 'three';

console.info('[Materials] Shared material registry ready');
const cache = new Map(); const names = new Map(); const textures = new Map();
const palette = {
  asphalt: 0x343b3b, sidewalk: 0xb9b5a4, sand: 0xe5c89d, grass: 0x809578,
  ocean: 0x478d91, line: 0xe8dfbd, palm: 0x756047, leaf: 0x476f5d,
  concrete: 0xc2b9a5, glass: 0x5f9a9b, metal: 0x555c58, lamp: 0xe5d29e,
  white: 0xe9e4d5, coral: 0xc87d63, mint: 0x9cb79b, seaFoam: 0xb5d0c2,
  skin: 0xb9825f, hair: 0x292824, shirt: 0x54a89a, pants: 0x394253,
  shoe: 0xe4d4b5, belt: 0x3c2c25, gold: 0xdab66e, carRed: 0xb84c47,
  carBlue: 0x3d7187, police: 0xe7e5d9, window: 0x7aadb2, neon: 0xd778b5,
  rubber: 0x242626, chrome: 0x9aa7a5, interior: 0x352e2a, tail: 0xc6453c,
  buildingRose: 0xd2a995, buildingSand: 0xc6b994, buildingTrim: 0x777b74, glassBlue: 0x376b81,
  sirenRed: 0xc8323b, sirenBlue: 0x385ae2,
  skinLight: 0xd3a17c, skinDark: 0x80563f, hairBrown: 0x493226, hairBlonde: 0xc9a86b,
  shirtCream: 0xd6ccab, shirtCoral: 0xc67059, shirtBlue: 0x47768c, shirtPurple: 0x76546d,
  pantsNavy: 0x303d4a, pantsOlive: 0x62664d, shoeWhite: 0xe6dfce, policeNavy: 0x293b4d,
  eyeWhite: 0xf2eadc, eyeBrown: 0x38271f, lip: 0x754e42, terrain: 0xffffff
};

export function bindTexture(materialNames, texture) {
  const list = Array.isArray(materialNames) ? materialNames : [materialNames];
  for (const name of list) {
    textures.set(name, texture);
    for (const mat of names.get(name) ?? []) { mat.map = texture; mat.needsUpdate = true; }
  }
}

export function material(name, options = {}) {
  const color = palette[name] ?? name; const key = `${name}:${JSON.stringify(options)}`;
  if (!cache.has(key)) {
    const defaults = { color, roughness: 0.86, metalness: 0.03, map: textures.get(name) ?? null };
    const created = new THREE.MeshStandardMaterial({ ...defaults, ...options });
    cache.set(key, created);
    if (!names.has(name)) names.set(name, new Set()); names.get(name).add(created);
  }
  return cache.get(key);
}

export function getPalette() { return { ...palette }; }
