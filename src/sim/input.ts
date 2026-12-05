/** Input is a per-tick bitmask so it can be recorded and replayed exactly. */
export const BTN = {
  left: 1,
  right: 2,
  jump: 4,
  crouch: 8,
  interact: 16,
} as const;

export type InputMask = number;

const LETTERS: Record<string, number> = {
  L: BTN.left,
  R: BTN.right,
  J: BTN.jump,
  C: BTN.crouch,
  F: BTN.interact,
};

/** A replay step: buttons as letters (L R J C F, "" = idle) held for N seconds. */
export type ReplayStep = [buttons: string, seconds: number];

export interface Replay {
  level: string;
  /** The game time at which a freeze-frame of this replay makes a good screenshot. */
  heroT?: number;
  steps: ReplayStep[];
}

export function lettersToMask(letters: string): InputMask {
  let m = 0;
  for (const ch of letters.toUpperCase()) {
    const b = LETTERS[ch];
    if (b === undefined) throw new Error(`Unknown replay button "${ch}" (use L R J C F)`);
    m |= b;
  }
  return m;
}

export function maskToLetters(mask: InputMask): string {
  let s = '';
  for (const [k, v] of Object.entries(LETTERS)) if (mask & v) s += k;
  return s;
}

/** Expand replay steps into one mask per sim tick. */
export function expandReplay(steps: ReplayStep[], hz: number): InputMask[] {
  const out: InputMask[] = [];
  for (const [letters, seconds] of steps) {
    const mask = lettersToMask(letters);
    const n = Math.round(seconds * hz);
    for (let i = 0; i < n; i++) out.push(mask);
  }
  return out;
}

/** Compress per-tick masks back into human-editable replay steps. */
export function compressMasks(masks: InputMask[], hz: number): ReplayStep[] {
  const steps: ReplayStep[] = [];
  let i = 0;
  while (i < masks.length) {
    const m = masks[i];
    let j = i;
    while (j < masks.length && masks[j] === m) j++;
    steps.push([maskToLetters(m), Math.round(((j - i) / hz) * 1000) / 1000]);
    i = j;
  }
  return steps;
}
