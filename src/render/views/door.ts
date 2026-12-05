import { Container, Graphics, Sprite } from 'pixi.js';
import { PALETTE, TILE } from '../../config';
import type { World } from '../../sim/world';
import { glowTexture } from '../textures';

/** The exit: a warm pale-gold arch with a soft light spill. Always readable. */
export class DoorView {
  readonly root = new Container();
  private glow = new Sprite(glowTexture());
  private body = new Graphics();

  constructor() {
    this.glow.anchor.set(0.5);
    this.glow.tint = PALETTE.door;
    this.glow.blendMode = 'add';
    this.root.addChild(this.glow, this.body);
  }

  setLevel(world: World): void {
    const { tx, ty } = world.level.door;
    const T = TILE;
    const x = tx * T + 9;
    const w = T - 18;
    const top = (ty - 1) * T + 4;
    const bottom = (ty + 1) * T;
    const r = w / 2;
    const g = this.body.clear();
    const arch = (inset: number) => {
      const xi = x + inset;
      const wi = w - inset * 2;
      const ri = wi / 2;
      g.moveTo(xi, bottom)
        .lineTo(xi, top + r)
        .arc(xi + ri, top + r, ri, Math.PI, 0)
        .lineTo(xi + wi, bottom)
        .closePath();
    };
    arch(-4);
    g.fill(PALETTE.doorFrame);
    arch(2);
    g.fill(PALETTE.door);
    arch(9);
    g.fill({ color: PALETTE.doorDeep, alpha: 0.55 });
    g.circle(x + w - 11, top + (bottom - top) * 0.6, 3).fill(PALETTE.doorFrame);
    g.rect(x - 8, bottom - 4, w + 16, 4).fill({ color: PALETTE.doorFrame, alpha: 0.8 });
    this.glow.position.set(x + w / 2, top + (bottom - top) * 0.55);
    this.glow.width = this.glow.height = 4.2 * T;
  }

  update(world: World): void {
    const won = world.status === 'won' ? Math.min(1, (world.t - world.statusT) / 0.6) : 0;
    this.glow.alpha = 0.32 + 0.05 * Math.sin(world.t * 1.7) + won * 0.6;
    this.glow.scale.set((4.2 * TILE * (1 + won * 0.6)) / this.glow.texture.width);
  }
}
