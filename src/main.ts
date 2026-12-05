import { Sound } from './audio/heartbeat';
import { Keyboard } from './core/keyboard';
import { Game } from './game';
import { LEVELS, levelIndexFromParam } from './levels';
import { Renderer } from './render/renderer';
import type { Replay } from './sim/input';

/**
 * URL params (all optional):
 *   ?level=2            start directly in level 2 (1-based, or an id prefix)
 *   &replay             drive the sim with tests/replays/<level>.json
 *   &autoplay           play that replay in real time, then hand over to the keyboard
 *   &t=2.3&freeze       advance the sim to t seconds and freeze (deterministic screenshot)
 *   &hero               freeze at the replay's "heroT"
 *   &debug              show hitboxes, sample points, visibility, raw wavefronts
 */
const replays = import.meta.glob('../tests/replays/*.json', { import: 'default' }) as Record<string, () => Promise<Replay>>;

async function loadReplay(levelId: string): Promise<Replay | null> {
  const key = Object.keys(replays).find((k) => k.endsWith(`/${levelId}.json`));
  return key ? replays[key]() : null;
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const startLevel = levelIndexFromParam(params.get('level'));
  const levelId = LEVELS[Math.max(0, startLevel)].id;
  const wantsReplay = params.has('replay') || params.has('hero') || params.has('autoplay');
  const replay = wantsReplay ? await loadReplay(levelId) : null;
  let freezeT: number | null = null;
  if (params.has('hero') && replay?.heroT !== undefined) freezeT = replay.heroT;
  if (params.has('freeze') || params.has('t')) freezeT = Number(params.get('t') ?? replay?.heroT ?? 0);

  const renderer = new Renderer();
  await renderer.init();
  renderer.debug.enabled = params.has('debug');

  const game = new Game(LEVELS, renderer, new Sound(), new Keyboard(), {
    startLevel,
    freezeT,
    replay,
    autoplay: params.has('autoplay'),
    skipTitle: params.has('play'),
  });
  game.start();
  renderer.app.ticker.add((t) => game.frame(t.deltaMS / 1000));
  (window as unknown as { __cadence: Game }).__cadence = game;
}

boot().catch((e) => {
  console.error(e);
  document.body.textContent = 'Cadence failed to start (WebGL required).';
});
