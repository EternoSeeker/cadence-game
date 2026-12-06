# Cadence

A side-view 2D puzzle platformer for the web. A beating heart emits waves on a fixed beat.
Waves shatter weak (gray) things, including the player, and stop at strong (near-black) blocks.
Reach the exit door. Death restarts the level instantly. There is no time limit.

Stack: TypeScript (strict) + Vite + PixiJS v8 (+ `pixi-filters` for bloom). Vitest for the sim,
Playwright for browser checks. Package manager: **pnpm**.

## Commands
- `pnpm dev`: dev server at http://localhost:5173
- `pnpm test`: vitest (sim unit tests + every level's recorded replay must win)
- `pnpm typecheck`: `tsc --noEmit`
- `pnpm e2e`: Playwright smoke test (boots, no console errors, hero screenshot)
- `pnpm build` / `pnpm preview`: production build to `dist/` (relative base path)
- `pnpm size`: gzipped bundle-size budget check (run after `pnpm build`)
- `pnpm validate [level] [--map]`: level validator + wave-exposure map
- `pnpm sim <level> [replay.json] [--trace 0.1]`: run a replay headlessly with a trace
- `pnpm shot "<query>" [--out file.png]`: headless screenshot (starts its own Vite server)

## Layout
- `src/config.ts`: **all** tuning constants and palette tokens.
- `src/sim/`: deterministic simulation (world, physics, wave, visibility, level parser, input).
- `src/render/`: Pixi views (`views/*`), bloom/vignette (`postfx.ts`), wordmark/hints/title (`title.ts`), icon-only volume sliders (`volume.ts`), debug overlay.
- `src/audio/heartbeat.ts`: WebAudio. Effects are procedural (no files); music is two looping files in `src/audio/music/` (`title-drone.mp3` for the title/end card, `play-drone.mp3` for levels; CC0, see `CREDITS.md` there).
  `mix.ts` holds the pure helpers (volume curve, loop crossfade), unit-tested in `tests/audio/`.
- `src/game.ts`: modes (title/play/frozen/end), fixed-step loop, death/win flow, progress.
- `src/levels/*.txt`: ASCII levels (32x18). `tests/replays/*.json`: one winning replay per level.
- `scripts/`: Node tools (sim-run, validate-level, shot, size-check). `scripts/lib.ts` loads levels/replays from disk.

## Invariants (do not break)
1. **Visuals = truth.** `waveFrontRadius` (src/sim/wave.ts) is the only definition of where a wave is.
   The renderer draws it and the sim hit-tests it. The wave mask (`visibilityPolygon`) and the sim's
   line of sight (`segmentBlocked`) use the same occluders. A test enforces their agreement.
2. **`src/sim/` never imports Pixi or touches the DOM.** It must run in Node (tests, scripts).
3. **Determinism.** Fixed 60 Hz step (`DT`) and seeded noise/RNG only. No `Math.random()` in `src/sim/`.
   Render effects that must match freeze-frames (shards) are analytic functions of event time.
4. **Weak blocks never occlude; strong blocks never break.** The player is weak.
5. **No time pressure in the UI and no rules text, ever.** No timer, score, health, or death counter.
   The only text is the small `CADENCE` wordmark (plus keycap glyphs on level 1). The volume sliders are icons only.
6. **Tuning lives in `src/config.ts`.** After changing a number there, run `pnpm test`, because the
   replays prove that every level is still solvable.
7. **Every level ships with a winning replay** in `tests/replays/<id>.json`. The tests also check
   that idling never wins, so the mechanic has to be engaged.

## Debug URL params
`?level=2` starts in a level · `&replay` uses its recorded replay · `&autoplay` plays it live ·
`&t=2.3&freeze` gives a deterministic freeze-frame · `&hero` freezes at the replay's `heroT` · `&debug` shows overlays.
In-game: `R` restart · `M` reduced motion · `[` `]` music volume · `-` `=` effects volume · `` ` `` debug · `Esc` title.
Volumes are saved in localStorage; the sliders are always shown on the title/end card and flash in play when a volume key is pressed.
In dev, each win logs its replay JSON to the console.

## Project skills (`.claude/skills/`)
`playtest` (run and look at the game) · `level-design` (author and verify levels) ·
`art-direction` (visual rules and screenshot review) · `game-feel` (tuning and juice) · `ship-web` (build and release).

## Commits
The user is the sole author of every commit. **Never add `Co-Authored-By` (or any Claude attribution) trailers** to commits or PR descriptions.
