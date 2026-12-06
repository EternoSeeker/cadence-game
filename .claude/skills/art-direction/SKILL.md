---
name: art-direction
description: The visual rules for Cadence (palette tokens, weak-vs-strong material language, heart and wave treatment, bloom budget, banned UI) and a checklist for reviewing screenshots against the original brief. Use before changing anything in src/render/ or the PALETTE/FX tokens, and when reviewing a screenshot.
---

# Cadence art direction

Mood: dark, atmospheric, geometric, restrained. It should look like a real playable level, not key art.

## Tokens (only in `src/config.ts`: `PALETTE`, `FX`)
| role | token(s) | notes |
|---|---|---|
| background | `bgTop` → `bgBottom`, `bgSilhouette` | near-black blue; silhouettes are barely there |
| heart | `heartCore` crimson, `heartInner` coral, `heartGlow` | **the strongest focal point** |
| wave | `wave` coral, `waveCore` pale | additive, bloomed, crisp leading edge |
| weak | `weak`, `weakLight`, `weakDark`, `weakCrack` | muted gray; the only gray in the world |
| strong | `strong`, `strongRim`, `strongShadow`, `movableRim` | near-black; rims only on exposed faces |
| player | `player` teal, `playerLight`, `playerEye` | small accent |
| exit | `door`, `doorFrame`, `doorDeep` | pale gold accent with a soft light spill |

## Material language (shape first, then colour)
- **Weak:** separate bricks with gaps, one chipped corner, and a hairline crack. They break into geometric shards.
- **Strong:** merged slabs with no seams between tiles, a clean top bevel and a dark underside. They never show damage.
- **Movable strong:** a strong slab plus a lighter rim and two grip notches.

If you add a new object type, its role must read correctly in grayscale.

## Heart and wave
- Heart: a geometric heart (crimson body, coral core, pale centre), two faint rings and a glow.
  It swells during the telegraph (`WAVE.telegraph`), gives a small kick on "lub", and pops on emission.
- Wave: a faint lit interior, a wide dim trailing band, a mid glow band, and a crisp pale leading edge.
  It is masked by the visibility polygon, so it **visibly stops at strong blocks** and the shadow behind reads as darker space.
- Never draw anything that suggests the wave passes through strong blocks.

## Bloom budget
Only the heart, the wave core, the door and (faintly) the player should bloom (`FX.bloomThreshold`).
If gray blocks start to glow, raise the threshold instead of darkening the blocks.

## Banned
- Timers, scores, health bars and death counters (no time pressure).
- Explanatory text, labels and tutorials. The only text is the small `CADENCE` wordmark.
  Level 1 may show faint keycap glyphs that fade. The one allowed control is the volume panel (top-right):
  a note icon and a speaker icon, each with a thin slider, no words or numbers.
- Gore, weapons, enemies, extra characters.
- Clutter, and overlapping effects that hide the ring.

## Screenshot review checklist (use with `pnpm shot "level=2&hero"`)
- [ ] The heart is the strongest focal point, and its glow is restrained, not blown out.
- [ ] The wavefront is a clean luminous ring with readable negative space around it.
- [ ] A weak object is visibly shattering (shards in the air), and weak blocks in the ring's path are gone.
- [ ] The ring visibly **stops** at a strong block, and the block is intact.
- [ ] The player is crouched or sheltered in that block's shadow, not exposed.
- [ ] The exit door is clearly visible.
- [ ] The only UI is the small "CADENCE" wordmark (plus the icon-only volume sliders on the title/end card).
- [ ] It reads in grayscale: weak and strong are still distinguishable by shape.
