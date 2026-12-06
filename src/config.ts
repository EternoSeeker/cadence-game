/**
 * All tuning constants and palette tokens live here. Nothing else in the codebase
 * should hard-code gameplay numbers or colours (see CLAUDE.md).
 *
 * Sim units are tiles (1 tile = 1 unit), seconds, tiles/second. +y points down.
 */

// ---------------------------------------------------------------- layout
export const GRID_W = 32;
export const GRID_H = 18;
/** Logical pixels per tile. 32x18 tiles * 60 = 1920x1080 logical view. */
export const TILE = 60;
export const VIEW_W = GRID_W * TILE;
export const VIEW_H = GRID_H * TILE;

// ---------------------------------------------------------------- time
export const SIM_HZ = 60;
export const DT = 1 / SIM_HZ;

// ---------------------------------------------------------------- player
export const PLAYER = {
  width: 0.7,
  height: 1.5,
  crouchHeight: 0.72,
  runSpeed: 7,
  crouchSpeed: 3,
  pushSpeed: 3,
  groundAccel: 80,
  airAccel: 45,
  groundDecel: 90,
  gravity: 40,
  fallGravityMul: 1.35,
  jumpVelocity: 14.2, // apex ~2.5 tiles: clears 2-tile steps, not 3-tile walls
  jumpCutMul: 0.5,
  maxFall: 22,
  coyoteTime: 0.1,
  jumpBuffer: 0.1,
  /** How close (tiles) a movable block must be to be grabbed. */
  grabReach: 0.08,
} as const;

export const BOX = {
  gravity: 40,
  maxFall: 22,
} as const;

// ---------------------------------------------------------------- heart & wave
export const WAVE = {
  defaultSpeed: 9,
  defaultPeriod: 2.8,
  defaultDelay: 1.5,
  /** Fractional wobble of the wavefront (organic blob edge). Keep small: fairness. */
  amplitude: 0.05,
  /** Seconds before emission that the heart starts to swell (visual telegraph). */
  telegraph: 0.6,
  /** Seconds before emission of the softer "lub" beat (audio + small pulse). */
  lubLead: 0.32,
  /** Extra tiles past the farthest level corner before a wave is retired. */
  retireMargin: 2,
} as const;

export const HIT = {
  /** Inset of the player's hit sample points from its hitbox edges. */
  playerInset: 0.08,
  /** Inset of weak-tile sample points from tile edges. */
  tileInset: 0.15,
} as const;

// ---------------------------------------------------------------- flow
export const FLOW = {
  deathDelay: 0.85,
  winDelay: 0.9,
  fadeTime: 0.28,
} as const;

// ---------------------------------------------------------------- palette
export const PALETTE = {
  bgTop: 0x1c202b,
  bgBottom: 0x0e1016,
  bgSilhouette: 0x171a23,
  heartCore: 0xe0384b,
  heartInner: 0xff7f6e,
  heartGlow: 0xff5a4e,
  wave: 0xff6b5e,
  waveCore: 0xffd2c8,
  weak: 0x6f747d,
  weakLight: 0x8b9099,
  weakDark: 0x5a5e66,
  weakCrack: 0x4a4e56,
  strong: 0x111216,
  strongRim: 0x3a3d47,
  strongShadow: 0x0c0d10,
  movableRim: 0x3a3d46,
  player: 0x4fd6c4,
  playerLight: 0x9df0e4,
  playerEye: 0x0b1416,
  door: 0xf3dd8a,
  doorFrame: 0xb89b4a,
  doorDeep: 0xd9bd62,
  ui: 0xc9ccd6,
} as const;

/** Visual tuning (render-only; never affects the sim). */
export const FX = {
  bloomThreshold: 0.6,
  bloomScale: 1.15,
  bloomBlur: 8,
  shakeOnBeat: 3.5, // logical px
  shakeOnDeath: 9,
  vignette: 0.55,
} as const;

/** Audio mix (render/audio-only; never affects the sim). Volumes are slider positions, 0..1. */
export const AUDIO = {
  /** Master gain at full effects volume (the level the heartbeat was tuned at). */
  sfxBase: 0.55,
  /** Master gain at full music volume. The music is a quiet bed under the heartbeat. */
  musicBase: 0.6,
  /** Extra level for the heartbeat (lub, dub and the wave's breath). 1 = the original mix. */
  heartGain: 1.4,
  /** Extra level for the chime when the player reaches the door. 1 = the original mix. */
  doorGain: 1.6,
  defaultSfx: 1,
  defaultMusic: 0.7,
  /** Keyboard step for the volume keys. */
  volumeStep: 0.1,
  /** Seconds for the music to fade in after the first key press or click. */
  musicFadeIn: 4,
  /** Seconds to cross-fade between the title and play music when the scene changes. */
  sceneFade: 3,
  /** Time constant (s) for gain changes, so dragging a slider never clicks. */
  gainSmoothing: 0.04,
  /** Seconds the in-game volume panel stays visible after a volume key. */
  panelHold: 1.8,
} as const;

/**
 * The two music beds. `gain` levels the clips against each other; `crossfade` is the number of
 * seconds of each clip's end blended into its start to make the loop seamless.
 */
export const MUSIC = {
  title: { gain: 2.2, crossfade: 4 },
  play: { gain: 1, crossfade: 6 },
} as const;
