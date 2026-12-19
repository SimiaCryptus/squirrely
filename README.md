# Squirrely

[![CI](https://github.com/Simiacryptus/squirrely/actions/workflows/ci.yml/badge.svg)](https://github.com/Simiacryptus/squirrely/actions/workflows/ci.yml)
[![Play on GitHub Pages](https://img.shields.io/badge/Play-GitHub%20Pages-brightgreen)](https://Simiacryptus.github.io/squirrely/)
[![Cognotik Games](https://img.shields.io/badge/Arcade-Cognotik%20Games-blue)](https://games.cognotik.com/games/squirrely/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

> **Hop across a living 3D highway to fill four tree hollows while outsmarting six color-coded driver personalities powered by IDM + MOBIL traffic simulation.**

![Squirrely screenshot](demo/series/02-driver-personalities-hazards/screenshots/01-red-alert-traffic.webp)

## Play Online

- **Play this repo (GitHub Pages):** https://Simiacryptus.github.io/squirrely/
- **Play in the arcade:** https://games.cognotik.com/games/squirrely/
- **Player guide & game overview:** See [`COGNOTIK.md`](COGNOTIK.md).

## Quick Start (Local Development)

Requires **Node.js 20+** ([download here](https://nodejs.org/)).

```bash
git clone https://github.com/Simiacryptus/squirrely.git
cd squirrely
./setup
./serve
```

Open **http://localhost:8080** in your browser.
_(On Windows PowerShell/CMD, run `npm run setup` and `npm run serve`.)_

## Fork & Make It Yours

This repo is designed to be forked, customized, and self-hosted for free on GitHub Pages:

1. Click **Fork** at the top right of this repository.
2. In your fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any change to `main` — your live playable version will automatically deploy to `https://<your-username>.github.io/squirrely/`!

### Easy First Tweaks (5-Minute Experiments)

- **Tune driver personalities:** Edit aggression, reaction times, and swerve habits in `src/data/drivers.js` (Red, Yellow, Blue, Green, Purple, White) or their behavior hooks in `src/sim/drivers/`.
- **Design a new highway level:** Add or edit lane counts, weather, speed limits, and traffic mixes in `src/data/levels.js`, then verify with `./test`.
- **Change physics & scoring balance:** Adjust stamina, dash distance, and near-miss multipliers in `src/data/tuning.js`.
- **Remix themes or soundtrack:** Edit `theme.themecad.js` (`npm run solve:theme`) or `audio/soundtrack.tartlet` (`npm run check:audio`).

## Project Map

```text
├── index.html          # Main entry page, HUD, and overlays
├── src/
│   ├── core/           # Fixed-timestep loop, RNG, math, config validation
│   ├── data/           # Driver profiles, handcrafted/endless levels, tuning
│   ├── sim/            # Headless IDM/MOBIL traffic, collision, player, items
│   ├── render/         # Three.js 3D highway, vehicles, squirrel, camera rig
│   ├── ui/             # HUD, menus, settings drawer, keyboard/touch input
│   ├── audio/          # Tartlet adaptive soundtrack & Web Audio SFX
│   ├── color/          # ThemeCAD OKLab scene palette sync
│   └── main.js         # Entrypoint wiring simulation, rendering, and UI
├── styles/             # Main and HUD stylesheets
├── test/               # Fast unit & simulation determinism tests (./test)
├── tools/              # Headless batch traffic simulation runner
├── e2e/                # Playwright browser tests & narrated demo scripts
├── audio/              # Tartlet soundtrack definition
├── theme.themecad.js   # ThemeCAD perceptual color palette definitions
├── COGNOTIK.md         # Player-facing arcade description
├── scripts/build.mjs   # Zero-dependency static build script
├── setup / serve / build / test / check  # Standard lifecycle scripts
└── .github/workflows/  # CI validation & GitHub Pages auto-deploy
```

## Scripts

| Command   | Windows / npm   | What it does                                                              |
| :-------- | :-------------- | :------------------------------------------------------------------------ |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies                         |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`                        |
| `./test`  | `npm test`      | Runs fast simulation & collision tests (`./test --coverage` for coverage) |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`                                |
| `./check` | `npm run check` | Runs format, lint, theme/audio checks, tests, and build                   |

## Contributing & License

Ideas, bug reports, new driver personalities, custom levels, and pull requests are all welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for a beginner-friendly walkthrough.

Licensed under the [Apache License 2.0](LICENSE).
