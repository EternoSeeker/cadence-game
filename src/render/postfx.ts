import { AdvancedBloomFilter } from 'pixi-filters';
import { Sprite } from 'pixi.js';
import { FX, VIEW_H, VIEW_W } from '../config';
import { vignetteTexture } from './textures';

/** Restrained bloom on the lit world (heart, wave, door) and a soft vignette. */
export function createBloom(reduced: boolean): AdvancedBloomFilter {
  return new AdvancedBloomFilter({
    threshold: FX.bloomThreshold,
    bloomScale: reduced ? FX.bloomScale * 0.6 : FX.bloomScale,
    brightness: 1,
    blur: FX.bloomBlur,
    quality: 6,
  });
}

export function createVignette(): Sprite {
  const s = new Sprite(vignetteTexture(VIEW_W, VIEW_H, FX.vignette));
  s.width = VIEW_W;
  s.height = VIEW_H;
  return s;
}
