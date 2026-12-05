---
name: ship-web
description: Build, size-check, smoke-test, and package Cadence for the web (static dist/ for itch.io or GitHub Pages). Use when asked to build, release, deploy, publish, or package the game. Always asks before publishing anywhere.
---

# Ship Cadence to the web

## 1. Gate
```bash
pnpm typecheck && pnpm test && pnpm build && pnpm size
```
- `pnpm build` writes a static `dist/` with a **relative base** (`base: './'`), so it works from any subpath.
- `pnpm size` fails if the gzipped JS exceeds the budget (400 KB). If it fails, look at what grew; Pixi plus filters is most of it.

## 2. Smoke-test the production build
```bash
pnpm e2e            # Playwright: boots with no console errors, takes the hero screenshot
pnpm preview        # http://localhost:4173 for a manual look
```
Read the screenshot. Follow the `playtest` skill if anything looks off.

## 3. Package
- **itch.io (HTML5):** zip the *contents* of `dist/` (with `index.html` at the zip root) into
  `cadence-web.zip`. Set the itch viewport to 1920x1080 with "fullscreen button" enabled; the game letterboxes itself.
- **GitHub Pages:** publish `dist/` (for example with a `gh-pages` branch or a Pages workflow). The relative base works under `/<repo>/`.

## 4. Publish: ask first
Uploading or pushing is outward-facing. **Confirm with the user before** pushing a Pages branch,
creating a release, or uploading to itch.io (for example with `butler push`), even if it was done before.
Report the exact command you would run and what it publishes.
