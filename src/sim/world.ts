import { BOX, DT, HIT, PLAYER, WAVE } from '../config';
import { BTN, type InputMask } from './input';
import { T_EMPTY, T_WEAK, type LevelDef } from './level';
import { moveX, moveY, onGround, rectsOverlap, solidsOverlapping, type Rect, type SolidWorld } from './physics';
import { frontCrossed, segmentBlocked, type OccluderSource } from './wave';

/**
 * Deterministic simulation of one level attempt. Pure TS: never import Pixi here.
 * Advance with `step(mask)` at a fixed DT; read state and drain `events`.
 */

export type Status = 'playing' | 'dead' | 'won';

export interface Box extends Rect {
  id: number;
  vy: number;
  grounded: boolean;
}

export interface Player extends Rect {
  vx: number;
  vy: number;
  grounded: boolean;
  crouched: boolean;
  facing: 1 | -1;
  coyote: number;
  jumpBuf: number;
  jumpHeld: boolean;
  grab: { box: number; side: 1 | -1 } | null;
}

export interface HeartState {
  index: number;
  x: number;
  y: number;
  period: number;
  speed: number;
  seed: number;
  nextEmit: number;
  lastEmit: number;
  beat: number;
  /** Distance beyond which this heart's waves are retired. */
  reach: number;
}

export interface Wave {
  heart: number;
  emitT: number;
  seed: number;
  alive: boolean;
}

export type SimEvent =
  | { type: 'lub'; heart: number; t: number }
  | { type: 'wave'; heart: number; t: number }
  | { type: 'shatter'; tx: number; ty: number; heart: number; t: number }
  | { type: 'death'; x: number; y: number; heart: number; t: number }
  | { type: 'win'; t: number }
  | { type: 'grab'; box: number; t: number };

export class World implements SolidWorld, OccluderSource {
  readonly level: LevelDef;
  readonly w: number;
  readonly h: number;
  readonly tiles: Uint8Array;
  readonly heartRects: Rect[];
  readonly boxes: Box[];
  readonly player: Player;
  readonly hearts: HeartState[];
  readonly waves: Wave[] = [];
  readonly doorRect: Rect;

  t = 0;
  tick = 0;
  status: Status = 'playing';
  /** Sim time at which status last changed. */
  statusT = 0;
  events: SimEvent[] = [];
  /** Bumped whenever a strong occluder moves (render caches visibility on it). */
  occluderVersion = 0;
  /** Bumped whenever tiles change (weak tile shattered). */
  tilesVersion = 0;

  private prevPts: number[];

  constructor(level: LevelDef) {
    this.level = level;
    this.w = level.w;
    this.h = level.h;
    this.tiles = level.tiles.slice();
    this.heartRects = level.hearts.map((h) => ({ x: h.tx, y: h.ty, w: 1, h: 1 }));
    this.boxes = level.movables.map((m, id) => ({ id, x: m.tx, y: m.ty, w: 1, h: 1, vy: 0, grounded: false }));
    this.player = {
      x: level.spawn.x - PLAYER.width / 2,
      y: level.spawn.y - PLAYER.height,
      w: PLAYER.width,
      h: PLAYER.height,
      vx: 0,
      vy: 0,
      grounded: false,
      crouched: false,
      facing: 1,
      coyote: 0,
      jumpBuf: 0,
      jumpHeld: false,
      grab: null,
    };
    this.player.grounded = onGround(this, this.player);
    const corners = [
      [0, 0],
      [this.w, 0],
      [0, this.h],
      [this.w, this.h],
    ];
    this.hearts = level.hearts.map((h, index) => ({
      index,
      x: h.x,
      y: h.y,
      period: h.period,
      speed: h.speed,
      seed: h.seed,
      nextEmit: h.delay,
      lastEmit: h.delay - h.period,
      beat: 0,
      reach: Math.max(...corners.map(([cx, cy]) => Math.hypot(cx - h.x, cy - h.y))) + WAVE.retireMargin,
    }));
    this.doorRect = { x: level.door.tx + 0.3, y: level.door.ty - 0.8, w: 0.4, h: 1.75 };
    this.prevPts = playerSamplePoints(this.player);
  }

  playerRect(): Rect | null {
    return this.status === 'dead' ? null : this.player;
  }

  tileAt(tx: number, ty: number): number {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return T_EMPTY;
    return this.tiles[ty * this.w + tx];
  }

  drainEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  step(mask: InputMask): void {
    const tPrev = this.t;
    this.tick++;
    this.t = this.tick * DT;
    const t = this.t;

    // ---- hearts: lub, then emit on the beat
    for (const h of this.hearts) {
      const lubT = h.nextEmit - WAVE.lubLead;
      if (tPrev < lubT && t >= lubT) this.events.push({ type: 'lub', heart: h.index, t: lubT });
      while (h.nextEmit <= t) {
        this.waves.push({ heart: h.index, emitT: h.nextEmit, seed: (h.seed + h.beat * 101) >>> 0, alive: true });
        this.events.push({ type: 'wave', heart: h.index, t: h.nextEmit });
        h.lastEmit = h.nextEmit;
        h.beat++;
        h.nextEmit += h.period;
      }
    }

    if (this.status === 'playing') this.updatePlayer(mask);
    this.updateBoxes();

    // ---- waves: swept + occluded hit tests
    const pts = this.status === 'playing' ? playerSamplePoints(this.player) : null;
    for (const wv of this.waves) {
      if (!wv.alive) continue;
      const h = this.hearts[wv.heart];
      const agePrev = tPrev - wv.emitT;
      const ageNow = t - wv.emitT;
      if (h.speed * ageNow * (1 - WAVE.amplitude) > h.reach) {
        wv.alive = false;
        continue;
      }
      if (pts && this.status === 'playing') {
        for (let i = 0; i < pts.length; i += 2) {
          const hit = frontCrossed(h.x, h.y, h.speed, wv.seed, agePrev, ageNow, this.prevPts[i], this.prevPts[i + 1], pts[i], pts[i + 1]);
          if (hit && !segmentBlocked(this, h.x, h.y, pts[i], pts[i + 1])) {
            this.kill(h.index);
            break;
          }
        }
      }
      this.shatterWeak(h, wv, agePrev, ageNow);
    }
    for (let i = this.waves.length - 1; i >= 0; i--) if (!this.waves[i].alive) this.waves.splice(i, 1);

    // ---- fell out of the level
    if (this.status === 'playing' && this.player.y > this.h + 1) this.kill(-1);

    // ---- door
    if (this.status === 'playing' && rectsOverlap(this.player, this.doorRect)) {
      this.status = 'won';
      this.statusT = t;
      this.events.push({ type: 'win', t });
    }

    if (pts) this.prevPts = pts;
  }

  private kill(heart: number): void {
    const p = this.player;
    this.status = 'dead';
    this.statusT = this.t;
    p.grab = null;
    this.events.push({ type: 'death', x: p.x + p.w / 2, y: p.y + p.h / 2, heart, t: this.t });
  }

  private shatterWeak(h: HeartState, wv: Wave, agePrev: number, ageNow: number): void {
    const inset = HIT.tileInset;
    for (let ty = 0; ty < this.h; ty++) {
      for (let tx = 0; tx < this.w; tx++) {
        if (this.tiles[ty * this.w + tx] !== T_WEAK) continue;
        const sx = [tx + 0.5, tx + inset, tx + 1 - inset, tx + inset, tx + 1 - inset];
        const sy = [ty + 0.5, ty + inset, ty + inset, ty + 1 - inset, ty + 1 - inset];
        for (let k = 0; k < 5; k++) {
          if (
            frontCrossed(h.x, h.y, h.speed, wv.seed, agePrev, ageNow, sx[k], sy[k], sx[k], sy[k]) &&
            !segmentBlocked(this, h.x, h.y, sx[k], sy[k])
          ) {
            this.tiles[ty * this.w + tx] = T_EMPTY;
            this.tilesVersion++;
            this.events.push({ type: 'shatter', tx, ty, heart: h.index, t: this.t });
            break;
          }
        }
      }
    }
  }

  private updatePlayer(mask: InputMask): void {
    const P = PLAYER;
    const p = this.player;
    const left = (mask & BTN.left) !== 0;
    const right = (mask & BTN.right) !== 0;
    const jump = (mask & BTN.jump) !== 0;
    const crouch = (mask & BTN.crouch) !== 0;
    const interact = (mask & BTN.interact) !== 0;

    // ---- crouch (grounded only); stand back up only if there is head room
    const wantCrouch = crouch && p.grounded;
    if (wantCrouch && !p.crouched) {
      p.y += p.h - P.crouchHeight;
      p.h = P.crouchHeight;
      p.crouched = true;
    } else if (!wantCrouch && p.crouched) {
      const stand = { x: p.x, y: p.y + p.h - P.height, w: p.w, h: P.height };
      if (solidsOverlapping(this, stand).length === 0) {
        p.y = stand.y;
        p.h = P.height;
        p.crouched = false;
      }
    }

    // ---- grab / release movable blocks (hold F next to one)
    if (p.grab) {
      const b = this.boxes[p.grab.box];
      if (!interact || !p.grounded || !b.grounded || !this.adjacent(b, p.grab.side)) p.grab = null;
    } else if (interact && p.grounded) {
      const order: (1 | -1)[] = p.facing === 1 ? [1, -1] : [-1, 1];
      outer: for (const side of order) {
        for (const b of this.boxes) {
          if (b.grounded && this.adjacent(b, side)) {
            p.grab = { box: b.id, side };
            p.facing = side;
            this.events.push({ type: 'grab', box: b.id, t: this.t });
            break outer;
          }
        }
      }
    }

    // ---- horizontal
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir !== 0 && !p.grab) p.facing = dir as 1 | -1;
    const maxSpeed = p.grab ? P.pushSpeed : p.crouched ? P.crouchSpeed : P.runSpeed;
    const accel = p.grounded ? (dir !== 0 ? P.groundAccel : P.groundDecel) : P.airAccel;
    p.vx = approach(p.vx, dir * maxSpeed, accel * DT);

    // ---- jump: buffer + coyote, variable height
    const pressed = jump && !p.jumpHeld;
    const released = !jump && p.jumpHeld;
    p.jumpHeld = jump;
    p.jumpBuf = pressed ? P.jumpBuffer : p.jumpBuf - DT;
    p.coyote = p.grounded ? P.coyoteTime : p.coyote - DT;
    if (p.jumpBuf > 0 && p.coyote > 0 && !p.grab && !p.crouched) {
      p.vy = -P.jumpVelocity;
      p.jumpBuf = 0;
      p.coyote = 0;
      p.grounded = false;
    }
    if (released && p.vy < 0) p.vy *= P.jumpCutMul;
    const g = P.gravity * (p.vy > 0 ? P.fallGravityMul : 1);
    p.vy = Math.min(p.vy + g * DT, P.maxFall);

    // ---- move X (with push/pull)
    const dx = p.vx * DT;
    if (p.grab && dx !== 0) {
      const b = this.boxes[p.grab.box];
      const q = { excludeBox: b.id, includePlayer: true };
      if (Math.sign(dx) === p.grab.side) {
        const moved = moveX(this, b, dx, q);
        if (moved !== 0) this.occluderVersion++;
        const pm = moveX(this, p, dx);
        if (Math.abs(pm - dx) > 1e-9) p.vx = 0;
      } else {
        const pm = moveX(this, p, dx);
        if (Math.abs(pm - dx) > 1e-9) p.vx = 0;
        if (moveX(this, b, pm, q) !== 0) this.occluderVersion++;
      }
    } else if (dx !== 0) {
      const moved = moveX(this, p, dx);
      if (Math.abs(moved - dx) > 1e-9) p.vx = 0;
    }

    // ---- move Y
    if (moveY(this, p, p.vy * DT)) p.vy = 0;
    p.grounded = p.vy >= 0 && onGround(this, p);
  }

  private adjacent(b: Box, side: 1 | -1): boolean {
    const p = this.player;
    const feetLevel = Math.abs(b.y + b.h - (p.y + p.h)) < 0.12;
    if (!feetLevel) return false;
    const gap = side === 1 ? b.x - (p.x + p.w) : p.x - (b.x + b.w);
    return gap >= -1e-4 && gap <= PLAYER.grabReach;
  }

  private updateBoxes(): void {
    for (const b of this.boxes) {
      const q = { excludeBox: b.id, includePlayer: true };
      b.vy = Math.min(b.vy + BOX.gravity * DT, BOX.maxFall);
      const y0 = b.y;
      if (moveY(this, b, b.vy * DT, q)) b.vy = 0;
      if (b.y !== y0) this.occluderVersion++;
      b.grounded = onGround(this, b, q);
    }
  }
}

function approach(v: number, target: number, step: number): number {
  if (v < target) return Math.min(v + step, target);
  if (v > target) return Math.max(v - step, target);
  return v;
}

/** The player's wave-hit sample points: inset corners + centre, flat [x,y,...]. */
export function playerSamplePoints(p: Rect): number[] {
  const i = HIT.playerInset;
  const x0 = p.x + i;
  const x1 = p.x + p.w - i;
  const y0 = p.y + i;
  const y1 = p.y + p.h - i;
  return [x0, y0, x1, y0, x0, y1, x1, y1, p.x + p.w / 2, p.y + p.h / 2];
}

/** Seconds until the heart's next emission (for telegraph visuals/audio). */
export function heartPhase(h: HeartState, t: number): { untilNext: number; sinceLast: number } {
  return { untilNext: h.nextEmit - t, sinceLast: t - h.lastEmit };
}
