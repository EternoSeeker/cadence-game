import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/config';
import { World } from '../../src/sim/world';
import { mkLevel, run } from './helpers';

// Far-away, slow heart so waves don't interfere with movement tests.
const CALM = ['@heart period=100 delay=100 speed=1'];

describe('player movement', () => {
  it('runs and stops at walls', () => {
    const w = run(new World(mkLevel(['P....#.........................H'], CALM)), [['R', 2]]);
    expect(w.player.x + w.player.w).toBeCloseTo(5, 5);
  });

  it('can jump onto a 2-tall step but not a 3-tall wall', () => {
    const two = run(new World(mkLevel(['....#', 'P...#', '....#..........................H'].map((r) => r), CALM)), [['R', 0.4], ['RJ', 0.5], ['R', 0.5]]);
    // 3 rows => wall is 3 tall: blocked.
    expect(two.player.x + two.player.w).toBeLessThanOrEqual(4 + 1e-6);
    const step = run(new World(mkLevel(['....#', 'P...#..........................H'], CALM)), [['R', 0.3], ['RJ', 0.5], ['R', 0.5]]);
    expect(step.player.x).toBeGreaterThan(4);
  });

  it('crouch shrinks the hitbox and fits under a 1-tile gap', () => {
    const w = run(new World(mkLevel(['....#####', 'P........................H'], CALM)), [['C', 0.1], ['CR', 2.0]]);
    expect(w.player.crouched).toBe(true);
    expect(w.player.h).toBeCloseTo(PLAYER.crouchHeight);
    expect(w.player.x).toBeGreaterThan(5);
  });

  it('cannot stand up under a low ceiling', () => {
    const w = run(new World(mkLevel(['....#####', 'P........................H'], CALM)), [['C', 0.1], ['CR', 1.6], ['', 0.3]]);
    expect(w.player.crouched).toBe(true);
  });
});

describe('movable blocks', () => {
  it('holding F next to a block pushes it, and it occludes', () => {
    const w = new World(mkLevel(['P.M.........................H'], CALM));
    run(w, [['R', 0.4], ['RF', 1.0]]);
    expect(w.boxes[0].x).toBeGreaterThan(3);
    expect(w.player.grab).not.toBeNull();
  });

  it('pulls when moving away while holding F', () => {
    const w = new World(mkLevel(['....P.M.....................H'], CALM));
    run(w, [['R', 0.4], ['RF', 0.1], ['LF', 0.8]]);
    expect(w.boxes[0].x).toBeLessThan(6);
  });

  it('a block falls when the weak floor under it shatters', () => {
    // Box rests on a weak tile whose right face is open to the heart.
    const w = new World(mkLevel(['P....M.........H', '....#=.........#'], ['@heart period=100 delay=0.2 speed=9']));
    expect(w.boxes[0].y).toBeCloseTo(12);
    run(w, [['C', 2.5]]);
    expect(w.boxes[0].y).toBeCloseTo(13);
  });
});

describe('door', () => {
  it('touching the door wins', () => {
    const w = run(new World(mkLevel(['P...D.........................H'], CALM)), [['R', 2]]);
    expect(w.status).toBe('won');
  });
});
