---
name: game-feel
description: Tune Cadence's movement, heartbeat/wave timing, and "juice" (shake, bloom, audio, shards) safely. Covers where every constant lives, safe ranges, and the rule that replays must still win after tuning. Use when something feels floaty, unfair, too easy or hard, or when adding feedback effects.
---

# Game feel and tuning

All numbers live in `src/config.ts`: `PLAYER`, `BOX`, `WAVE`, `HIT`, `FLOW`, `FX`. Per-level heart
timing is in each level's `@heart` header. Do not hard-code numbers elsewhere.

## Safe ranges
| knob | default | range | effect |
|---|---|---|---|
| `PLAYER.runSpeed` | 7 | 6–8.5 | must stay below wave speed, or waves can never catch you |
| `PLAYER.jumpVelocity` / `gravity` | 14.2 / 40 | apex 2.2–2.7 tiles | levels assume 2-tall steps are climbable and 3-tall walls are not |
| `PLAYER.coyoteTime`, `jumpBuffer` | 0.1 | 0.08–0.12 s | forgiveness |
| `PLAYER.crouchHeight` | 0.72 | 0.6–0.85 | must fit under 1-tall cover (with `HIT.playerInset`) |
| `WAVE.speed` (per heart) | 9 | 8–12 | faster means harder to outrun |
| `WAVE.period` (per heart) | 2.2–3.3 | 1.6–4 | the cadence itself |
| `WAVE.telegraph` | 0.6 | 0.4–0.9 s | readability of the beat |
| `WAVE.amplitude` | 0.05 | ≤ 0.07 | wobble of the front; bigger is less fair |
| `HIT.playerInset` | 0.08 | 0.05–0.12 | larger is more forgiving at shadow edges |
| `FLOW.deathDelay` | 0.85 | 0.6–1.2 s | time to see *why* you died before the restart |
| `FX.shakeOnBeat` | 3.5 px | 0–6 | keep subtle; disabled by reduced motion |

## The rule
Tuning changes what is solvable. **After any change, run `pnpm test`**: every level's replay must still win.
If one fails, either revert, re-author the replay (see the `level-design` skill), or adjust the level.
Report which replays changed.

## Juice checklist (keep it restrained)
- The heart swells before the beat, kicks on "lub", and pops on emission (`render/views/heart.ts`).
- Audio: lub/dub thumps, a bandpassed "breath" on emission, glassy shatter pings (throttled), and a
  descending death tone and burst (`audio/heartbeat.ts`). The beat is the metronome, so keep it audible.
- Small camera shake on emission and a bigger one on death (off under reduced motion and in freeze-frames).
- Shards fly away from the heart, then settle and fade. They are analytic, so freeze-frames are deterministic.
- The restart fade is quick (`FLOW.fadeTime`).
- Music is a quiet looping bed under the heartbeat (one clip for the title/end card, one for play, cross-faded on
  scene change), on its own bus that skips the compressor. Mix numbers: `AUDIO` and `MUSIC` in `config.ts`
  (`sfxBase`, `musicBase`, `heartGain`, `doorGain`, defaults, fades, per-clip `gain` and loop `crossfade`). Users set volume with the
  title-screen sliders or `[` `]` (music) and `-` `=` (effects); sliders are squared, so the low end stays usable.
- Accessibility: `M` toggles reduced motion (no shake, lower bloom). Never encode meaning in colour alone.

## Verify
`pnpm test`, then follow the `playtest` skill. Look at a live screenshot mid-beat
(`pnpm shot "level=2" --wait 2000`) and at the hero freeze-frame.
