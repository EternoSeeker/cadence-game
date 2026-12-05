---
name: playtest
description: Run Cadence in a real browser and look at it, using deterministic freeze-frame screenshots, debug overlays, console-error checks and live autoplay of recorded replays. Use after ANY change to rendering, visuals, the sim, levels, or tuning, and whenever asked to "run", "see", "screenshot", or "check how it looks/plays".
---

# Playtest Cadence

Verify changes in the real renderer, not just in unit tests. Everything below is headless and
needs no running dev server, because `pnpm shot` starts its own Vite server.

## 1. Fast checks first
```bash
pnpm typecheck && pnpm test
```
`pnpm test` replays every level. If a replay fails, look at it with `pnpm sim <level> --trace 0.1`
before you look at pixels.

## 2. Screenshot what you changed
```bash
pnpm shot "level=2&hero"                         # the brief's hero scene (frozen at replay heroT)
pnpm shot "level=4&replay&t=9.0&freeze"          # any level at any sim time, driven by its replay
pnpm shot "level=3&replay&t=1.5&freeze&debug"    # + hitbox, sample points, visibility, raw fronts
pnpm shot "level=1" --wait 2500                  # live (not frozen) after 2.5 s
pnpm shot "" --wait 800                          # title screen
```
- Output goes to `shots/<query>.png` (gitignored), or use `--out`. **Read the PNG** with the Read tool and look at it.
- The script exits non-zero and prints messages if the page logged console errors. Treat that as a failure.
- Freeze-frames are deterministic: the same query always gives the same image. Use them for before/after comparisons.

## 3. Read the debug overlay
With `&debug`:
- The yellow outline is each heart's visibility polygon.
- Cyan rings are the raw wavefronts.
- Player sample points are **red** when visible to a heart and **green** when shadowed.

If a ring is drawn somewhere the sim disagrees with, or a red point survives a wave, the
"visuals = truth" invariant is broken. Check `src/sim/wave.ts` and `src/sim/visibility.ts`.

## 4. Interactive play (optional)
Start `pnpm dev` in the background and open `http://localhost:5173/?level=N`. To watch a level
being solved, use `?level=N&autoplay`. If a browser-automation skill is available (`claude-in-chrome`),
use it to drive the page and read console logs. Otherwise rely on `pnpm shot`.

## 5. Report
Say what you looked at (queries plus screenshots), what you saw, and anything off. Check visuals against
`.claude/skills/art-direction/SKILL.md`. Never claim something "looks right" without having read the screenshot.
