import { BTN, type InputMask } from '../sim/input';

const BINDINGS: Record<string, number> = {
  KeyA: BTN.left,
  ArrowLeft: BTN.left,
  KeyD: BTN.right,
  ArrowRight: BTN.right,
  KeyW: BTN.jump,
  ArrowUp: BTN.jump,
  Space: BTN.jump,
  KeyS: BTN.crouch,
  ArrowDown: BTN.crouch,
  KeyF: BTN.interact,
  KeyE: BTN.interact,
};

/** Keyboard state sampled once per sim tick as an InputMask; plus edge-triggered commands. */
export class Keyboard {
  private held = new Set<string>();
  private pressedQueue: string[] = [];
  /** True once any key has been pressed (used to fade control hints / unlock audio). */
  anyPressed = false;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (BINDINGS[e.code] !== undefined || e.code === 'Space') e.preventDefault();
      if (!e.repeat) this.pressedQueue.push(e.code);
      this.held.add(e.code);
      this.anyPressed = true;
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => this.held.clear());
  }

  mask(): InputMask {
    let m = 0;
    for (const code of this.held) m |= BINDINGS[code] ?? 0;
    return m;
  }

  /** Key codes pressed since the last call (non-repeating). */
  drainPressed(): string[] {
    const q = this.pressedQueue;
    this.pressedQueue = [];
    return q;
  }
}
