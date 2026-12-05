import { describe, expect, it } from 'vitest';
import { WAVE } from '../../src/config';
import { mulberry32 } from '../../src/core/rng';
import { T_EMPTY } from '../../src/sim/level';
import { visibilityPolygon } from '../../src/sim/visibility';
import { frontCrossed, segmentBlocked, waveFrontRadius } from '../../src/sim/wave';
import { World } from '../../src/sim/world';
import { distToPolygon, mkLevel, pointInPolygon, run } from './helpers';

// Heart on a 1-tall pedestal; a 1-tall cover at x=10; player spawns at x=9.
const COVER = [
  '...............H',
  '.........P#...###',
];
const WEAK_COVER = [
  '...............H',
  '.........P=...###',
];
const HDR = ['@heart period=10 delay=0.5 speed=9'];

describe('wave vs player', () => {
  it('a player crouched behind a 1-tall strong block survives the wave', () => {
    const w = run(new World(mkLevel(COVER, HDR)), [['C', 3]]);
    expect(w.status).toBe('playing');
    expect(w.player.crouched).toBe(true);
  });

  it('the same player standing is hit', () => {
    const w = run(new World(mkLevel(COVER, HDR)), [['', 3]]);
    expect(w.status).toBe('dead');
  });

  it('weak blocks do not shield: crouched behind gray still dies, and the block shatters', () => {
    const w = new World(mkLevel(WEAK_COVER, HDR));
    run(w, [['C', 3]]);
    expect(w.status).toBe('dead');
    expect(w.tileAt(10, 13)).toBe(T_EMPTY);
  });

  it('strong blocks never break', () => {
    const w = run(new World(mkLevel(COVER, HDR)), [['C', 3]]);
    expect(w.tileAt(10, 13)).not.toBe(T_EMPTY);
  });

  it('a wave does not kill after it has already passed (walking out of shadow is safe)', () => {
    // Crouch while the wave passes, then stand and walk into the open.
    const w = run(new World(mkLevel(COVER, HDR)), [['C', 1.6], ['L', 1.0]]);
    expect(w.status).toBe('playing');
  });
});

describe('swept front test', () => {
  it('catches a static point even with a huge time step', () => {
    expect(frontCrossed(0, 0, 9, 1, 0, 10, 5, 0, 5, 0)).toBe(true);
  });
  it('catches a point running into the front (relative crossing)', () => {
    // Front grows 3.0 -> 3.1 while the point jumps from 6 to 2 toward the heart.
    expect(frontCrossed(0, 0, 1, 1, 3.0, 3.1, 6, 0, 2, 0)).toBe(true);
  });
  it('does not re-hit a point already inside the front', () => {
    expect(frontCrossed(0, 0, 9, 1, 1, 1.1, 2, 0, 2, 0)).toBe(false);
  });
  it('front wobble stays within the amplitude and grows monotonically', () => {
    for (let th = 0; th < Math.PI * 2; th += 0.1) {
      let prev = 0;
      for (let age = 0.05; age < 5; age += 0.05) {
        const r = waveFrontRadius(9, age, th, 1234);
        expect(r).toBeGreaterThan(prev);
        expect(Math.abs(r / (9 * age) - 1)).toBeLessThanOrEqual(WAVE.amplitude + 1e-9);
        prev = r;
      }
    }
  });
});

describe('occlusion', () => {
  it('strong tiles occlude, weak tiles do not', () => {
    const strong = new World(mkLevel(COVER, HDR));
    const weak = new World(mkLevel(WEAK_COVER, HDR));
    expect(segmentBlocked(strong, 16.5, 12.5, 9.5, 13.5)).toBe(true);
    expect(segmentBlocked(weak, 16.5, 12.5, 9.5, 13.5)).toBe(false);
  });

  it('the rendered visibility polygon agrees with sim line-of-sight (visuals = truth)', () => {
    const w = new World(mkLevel(COVER, HDR));
    const h = w.hearts[0];
    const poly = visibilityPolygon(w, h.x, h.y);
    const rnd = mulberry32(42);
    let checked = 0;
    for (let i = 0; i < 4000; i++) {
      const x = rnd() * w.w;
      const y = rnd() * 14; // above the solid floor
      const tx = Math.floor(x);
      const ty = Math.floor(y);
      if (w.tiles[ty * w.w + tx] !== T_EMPTY) continue;
      if (Math.floor(h.x) === tx && Math.floor(h.y) === ty) continue;
      if (distToPolygon(x, y, poly) < 0.02) continue; // boundary: either answer is fine
      expect(pointInPolygon(x, y, poly), `point ${x.toFixed(3)},${y.toFixed(3)}`).toBe(!segmentBlocked(w, h.x, h.y, x, y));
      checked++;
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
