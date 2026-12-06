import { describe, expect, it } from 'vitest';
import { crossfadeLoop, stepVolume, volumeToGain } from '../../src/audio/mix';

describe('volumeToGain', () => {
  it('maps 0 to silence and 1 to full, with a gentle low end', () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(1)).toBe(1);
    expect(volumeToGain(0.5)).toBe(0.25);
  });
  it('clamps out-of-range input', () => {
    expect(volumeToGain(-3)).toBe(0);
    expect(volumeToGain(7)).toBe(1);
  });
});

describe('stepVolume', () => {
  it('steps on the grid without float drift', () => {
    let v = 0;
    for (let i = 0; i < 10; i++) v = stepVolume(v, 1, 0.1);
    expect(v).toBe(1);
    for (let i = 0; i < 10; i++) v = stepVolume(v, -1, 0.1);
    expect(v).toBe(0);
  });
  it('clamps at both ends', () => {
    expect(stepVolume(1, 1, 0.1)).toBe(1);
    expect(stepVolume(0, -1, 0.1)).toBe(0);
  });
  it('snaps an off-grid value (from the mouse) to the next grid line', () => {
    expect(stepVolume(0.43, 1, 0.1)).toBe(0.5);
    expect(stepVolume(0.43, -1, 0.1)).toBe(0.3);
  });
});

describe('crossfadeLoop', () => {
  const ramp = (n: number) => Float32Array.from({ length: n }, (_, i) => i);

  it('is exactly `overlap` samples shorter', () => {
    const [out] = crossfadeLoop([ramp(1000)], 100);
    expect(out.length).toBe(900);
  });

  it('runs the end straight into the start (no seam)', () => {
    const src = ramp(1000);
    const [out] = crossfadeLoop([src], 100);
    // The first output sample is the source sample that originally followed the last output sample.
    expect(out[0]).toBe(src[900]);
    expect(Math.abs(out[0] - out[out.length - 1])).toBeLessThanOrEqual(1);
  });

  it('leaves the middle untouched and handles every channel', () => {
    const a = ramp(1000);
    const b = ramp(1000).map((x) => -x);
    const [oa, ob] = crossfadeLoop([a, b], 100);
    expect(Array.from(oa.subarray(100))).toEqual(Array.from(a.subarray(100, 900)));
    expect(ob[500]).toBe(-500);
  });

  it('holds the level of uncorrelated material (equal power)', () => {
    // Seeded white noise (uniform, unit variance): head and tail are uncorrelated, like a real drone.
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000) * 2 - 1;
    const n = 20000;
    const src = Float32Array.from({ length: n }, () => rnd() * Math.sqrt(3));
    const overlap = 8000;
    const [out] = crossfadeLoop([src], overlap);
    const power = (a: Float32Array) => a.reduce((s, x) => s + x * x, 0) / a.length;
    const mid = power(out.subarray(overlap)); // untouched part, ~1
    const fade = power(out.subarray(0, overlap)); // blended part: equal power keeps it ~1
    expect(fade / mid).toBeGreaterThan(0.9);
    expect(fade / mid).toBeLessThan(1.1);
  });

  it('rejects a crossfade longer than half the clip', () => {
    expect(() => crossfadeLoop([ramp(100)], 50)).toThrow(RangeError);
    expect(() => crossfadeLoop([ramp(100)], 0)).toThrow(RangeError);
  });
});
