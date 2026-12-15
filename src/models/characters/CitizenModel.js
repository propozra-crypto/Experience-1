import { createPlayerModel } from './player/index.js';
import { PLAYER_HEIGHT_METERS } from '../../world/WorldScale.js';

export function createCitizenModel(options = {}) {
  const model = createPlayerModel({
    ...options,
    shirt: options.shirt ?? 'shirtBlue',
    pants: options.pants ?? 'pantsOlive',
    shoe: options.shoe ?? 'shoeWhite'
  });
  const height = options.height ?? 1.65;
  model.scale.y = height / PLAYER_HEIGHT_METERS;
  model.userData.kind = 'citizen';
  model.userData.heightMeters = height;
  return model;
}
