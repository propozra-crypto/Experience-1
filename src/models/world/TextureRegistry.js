import * as THREE from 'three';
import { bindTexture } from '../materials.js';

const assets = [
  { file: 'asphalt-street.jpg', names: ['asphalt'], repeat: 1 },
  { file: 'sidewalk-concrete.jpg', names: ['sidewalk'], repeat: 1 },
  { file: 'miami-stucco.jpg', names: ['buildingRose', 'buildingSand', 'buildingTrim', 'concrete'], repeat: 7 }
];

export function loadWorldTextures(renderer) {
  const loader = new THREE.TextureLoader();
  for (const asset of assets) {
    const url = new URL(`${import.meta.env.BASE_URL}textures/${asset.file}`, document.baseURI).href;
    loader.load(url, texture => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(asset.repeat, asset.repeat);
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
      texture.generateMipmaps = true; texture.needsUpdate = true;
      bindTexture(asset.names, texture);
      console.info(`[TextureRegistry] Loaded ${asset.file}`);
    }, undefined, error => console.warn(`[TextureRegistry] Failed ${asset.file}`, error));
  }
}
