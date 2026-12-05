import { Texture } from 'pixi.js';

const cache = new Map<string, Texture>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Soft white radial falloff; tint the sprite to colour it. */
export function glowTexture(size = 256): Texture {
  const key = `glow${size}`;
  let t = cache.get(key);
  if (!t) {
    const [c, ctx] = canvas(size, size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    t = Texture.from(c);
    cache.set(key, t);
  }
  return t;
}

export function verticalGradient(w: number, h: number, top: number, bottom: number): Texture {
  const [c, ctx] = canvas(4, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, hex(top));
  g.addColorStop(1, hex(bottom));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, h);
  void w;
  return Texture.from(c);
}

export function vignetteTexture(w: number, h: number, strength: number): Texture {
  const [c, ctx] = canvas(w / 4, h / 4);
  const cw = c.width;
  const ch = c.height;
  const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.hypot(cw, ch) * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  return Texture.from(c);
}

/** Very subtle static film grain to keep large dark areas from banding. */
export function grainTexture(size = 256): Texture {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return Texture.from(c);
}

export function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}
