/** Pure audio helpers (no WebAudio, no DOM) so they can be unit-tested in Node. */

/** Slider position (0..1) to linear gain. Squared, so the lower half of the slider stays usable. */
export function volumeToGain(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  return c * c;
}

/** Move a slider value one step up (dir = 1) or down (dir = -1), snapped to the step grid and clamped to 0..1. */
export function stepVolume(v: number, dir: 1 | -1, step: number): number {
  const n = Math.round(v / step) + dir;
  return Math.max(0, Math.min(1, Math.round(n * step * 1000) / 1000));
}

/**
 * Make a clip loop without a seam: the last `overlap` samples are blended (equal-power) into the
 * first `overlap` samples and then dropped. The result is `overlap` samples shorter, and its last
 * sample runs straight into its first, so looping it has no click and no dip in level.
 * Also hides MP3 encoder padding, because the clip's ragged ends sit inside the blend.
 */
export function crossfadeLoop(channels: Float32Array[], overlap: number): Float32Array[] {
  return channels.map((src) => {
    const n = Math.floor(overlap);
    if (n <= 0 || n * 2 >= src.length) throw new RangeError('crossfade must be shorter than half the clip');
    const out = new Float32Array(src.length - n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * (Math.PI / 2);
      out[i] = src[i] * Math.sin(a) + src[src.length - n + i] * Math.cos(a);
    }
    out.set(src.subarray(n, src.length - n), n);
    return out;
  });
}
