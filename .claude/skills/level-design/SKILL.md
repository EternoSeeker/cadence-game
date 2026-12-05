---
name: level-design
description: Author, edit, and verify Cadence levels (ASCII files in src/levels/), including the format, design rules for teaching without text, the wave-exposure map, and recording or searching a winning replay so tests prove each level is solvable. Use when creating a level, changing level geometry or heart timing, or when a level replay test fails.
---

# Level design for Cadence

## Format (`src/levels/NN-name.txt`, 32 x 18 chars)
```
@name Shelter
@heart period=2.8 delay=1.6 speed=9     # one line per H, in reading order (defaults in config.ts WAVE)
@hint keys                              # optional: faint WASD/F keycaps under the spawn
################################ ...
```
| char | meaning |
|---|---|
| `.` | empty |
| `#` | strong: solid, occludes waves, never breaks |
| `=` | weak: solid, does NOT occlude, shatters when a wavefront reaches it |
| `M` | movable strong block (hold F next to it to push or pull) |
| `H` | heart: wave origin, 1x1 solid |
| `P` | spawn (player stands on the tile below) |
| `D` | door, bottom tile (the door is 1x2) |

Files sort by name, and that order is the play order.

Useful numbers:
- Player: 0.7 wide, 1.5 tall standing, 0.72 crouched.
- Jump apex is about 2.5 tiles: a 2-tall step can be climbed, a 3-tall wall cannot.
- Run speed is 7 tiles/s; crouching or pushing is 3 tiles/s.
- Waves travel at about 9 tiles/s.

## Design rules
1. **One new idea per level.** The level must teach it without text: the first beat should *show* the rule.
2. **The door is always visible**, and the heart is the strongest focal point.
3. **The spawn is safe for the first beat.** Either it is shadowed, or the first wave arrives ≥ 2.5 s after start (the validator enforces this).
4. **Every death is readable.** The player must be able to see why they died: the ring visibly touched them.
5. **No time pressure** beyond the beat itself. There is no level timer, ever.
6. **The mechanic must be required.** Running straight at the door must fail (the tests check that idling never wins; also try a naive run).
7. Prefer a few large, clear shapes. Keep weak blocks muted and strong cover dark.

Shadow geometry to remember:
- A cover block shelters the area behind it, below the line from the heart through its far top corner.
- With a low heart, low covers give long crouch-shadows.
- With a heart above the cover top, shadows shrink with distance.
- A 2-tall block next to a heart shadows everything behind it forever. Avoid that unless it is intended.

## Workflow
1. Edit the `.txt`.
2. `pnpm validate <level> --map`. This checks the structure, a coarse reachability from spawn to door, and spawn safety, and it prints an **exposure map** per heart:
   - `S`: safe standing.
   - `c`: safe only crouched.
   - `x`: exposed.
   Use the map to place covers deliberately.
3. Get a winning replay into `tests/replays/<id>.json`:
   - **By hand:** steps are `[buttons, seconds]` with buttons from `L R J C F` (`""` = idle). Iterate with
     `pnpm sim <level> --trace 0.1`, which prints position, crouch and air state per tick plus lub/wave/death/win events.
   - **In the browser:** in `pnpm dev`, win the level. The console logs the replay JSON (also `window.__lastReplay`).
   - **By search:** for timing-heavy levels, write a small greedy search over wait times with `runReplay` from
     `scripts/lib.ts` (wait, then move to the next shelter, then crouch; take the first wait that survives).
   - Optionally add `"heroT": <seconds>` for a good freeze-frame (`pnpm shot "level=N&hero"`).
4. `pnpm test` must pass. Then screenshot the level (see the `playtest` skill) at its first beat and at heroT.
5. Check that a naive approach dies. Sweep a few start delays with `runReplay` and report the win/death counts.
