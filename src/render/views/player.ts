import { Container, Graphics, Sprite } from 'pixi.js';
import { PALETTE, PLAYER, TILE } from '../../config';
import type { World } from '../../sim/world';
import { glowTexture } from '../textures';

/** A small teal capsule with one eye: squashes when crouching, leans when running. */
export class PlayerView {
  readonly root = new Container();
  private glow = new Sprite(glowTexture());
  private body = new Graphics();

  constructor() {
    this.glow.anchor.set(0.5);
    this.glow.tint = PALETTE.player;
    this.glow.blendMode = 'add';
    this.glow.alpha = 0.22;
    this.root.addChild(this.glow, this.body);
  }

  update(world: World, x: number, y: number): void {
    const p = world.player;
    const visible = world.status !== 'dead';
    this.root.visible = visible;
    if (!visible) return;
    const winFade = world.status === 'won' ? Math.max(0, 1 - (world.t - world.statusT) / 0.5) : 1;
    this.root.alpha = winFade;

    const T = TILE;
    const w = p.w * T;
    const h = p.h * T;
    // Anchor at bottom-centre so lean/squash pivot on the feet.
    this.root.position.set((x + p.w / 2) * T, (y + p.h) * T);
    const lean = Math.max(-1, Math.min(1, p.vx / PLAYER.runSpeed));
    this.root.skew.x = -lean * 0.12;
    const stretch = p.grounded ? 1 : 1 + Math.max(-0.08, Math.min(0.1, -p.vy * 0.006));

    const g = this.body.clear();
    // Crouched: a wider, flatter, "ducked" pebble (slightly inside the hitbox height) rather than a ball.
    const hh = p.crouched ? h * 0.94 : h * stretch;
    const ww = p.crouched ? w * 1.16 : w / Math.sqrt(stretch);
    const r = p.crouched ? hh * 0.42 : Math.min(ww, hh) * 0.48;
    g.roundRect(-ww / 2, -hh, ww, hh, r).fill(PALETTE.player);
    if (p.crouched) {
      // Pressed-down top: a flat brow line reads as "ducking", not idling.
      g.roundRect(-ww / 2 + 6, -hh + 3, ww - 12, 4, 2).fill({ color: PALETTE.playerLight, alpha: 0.45 });
    } else {
      // Soft top highlight.
      g.roundRect(-ww / 2 + 5, -hh + 4, ww * 0.45, Math.min(10, hh * 0.18), 5).fill({ color: PALETTE.playerLight, alpha: 0.55 });
    }
    // Eye looks where we face; wider when crouched (alert).
    const eyeX = p.facing * ww * (p.crouched ? 0.24 : 0.18);
    const eyeY = -hh + (p.crouched ? hh * 0.45 : hh * 0.3);
    const blink = Math.sin(world.t * 0.9 + 1.3) > 0.985 ? 0.25 : 1;
    const er = p.crouched ? 5.5 : 4.5;
    g.ellipse(eyeX, eyeY, er, er * blink).fill(PALETTE.playerEye);
    if (p.grab) {
      // A small arm reaching to the held block.
      const side = p.grab.side;
      g.roundRect(side > 0 ? ww / 2 - 4 : -ww / 2 - 8, -hh * 0.5, 12, 6, 3).fill(PALETTE.player);
    }
    this.glow.position.set(0, -hh / 2);
    this.glow.width = this.glow.height = 2.4 * T;
  }
}
