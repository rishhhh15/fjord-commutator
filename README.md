# Fjord Commutator (G1538)

A 2D electrical simulation game built with HTML5 Canvas, vanilla JavaScript, and CSS.

## Concept

Players operate glacier-floe commutator rigs across narrow fjord channels. They flip brush contacts around each unit to maintain direct current as rotors spin, while managing dual batteries, high-speed dashes, and calving iceberg hazards.

## Current Progress (Phase 05 — Dual-Battery System)

- **Phase 01 — Project Foundation**: Responsive HTML5 Canvas, `index.html`, `style.css`, `game.js`, and initial `MENU` -> placeholder flow.
- **Phase 02 — Main Menu & Visual Interface**: Arctic/Fjord visual theme, glacier horizon, drifting ice floes, **HOW TO PLAY** briefing dialog, and **SOUND ON / OFF** toggle UI.
- **Phase 03 — Canvas Engine & Game-State System**:
  - Centralized state machine (`MENU`, `PLAYING`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`) with validated transitions via `transitionTo()`.
  - `requestAnimationFrame` loop with clamped delta-time (`MAX_DELTA_TIME = 0.05s`) and separated `update(deltaTime)` and `render()` passes.
  - Responsive Canvas sizing scaled by `window.devicePixelRatio`.
  - Keyboard and pointer input tracking with pause/resume (`pause()`, `resume()`, `togglePause()`).
- **Phase 04 — Core Commutator Mechanics**:
  - Visual split-ring commutator rig on Canvas with continuous rotor rotation during `PLAYING`, positive (`+`) and negative (`-`) rotor segments, and two stationary brush contacts.
  - Brush-flipping controls via mouse click/touch on the rig or **FLIP BRUSHES** button, plus keyboard (`F`, `Enter`, or Arrow keys).
  - Live direct-current alignment logic (`dcFlowing`) with animated DC output bus leads and **DC OUTPUT: FLOWING** / **DC INTERRUPTED — FLIP BRUSHES** status indicator.
- **Phase 05 — Dual-Battery System**:
  - Two independent battery gauges (**CELL A · PORT** and **CELL B · STBD**) rendered on the Canvas HUD with responsive desktop and mobile layouts.
  - Controlled high-speed dash (`Shift`, `D`, or **DASH** button) that smoothly consumes `30%` charge from the selected cell over `0.45s`.
  - Insufficient-charge guard preventing dashes below `30%` with low-battery visual feedback (`<= 25%` warning state).
  - Independent battery recovery while direct current is flowing (`dcFlowing`), and complete freeze of consumption/recovery when paused.
  - Cell selection via `1`, `2`, `Q`, or clicking/tapping either battery gauge.

## Project Structure

```text
fjord-commutator/
├── index.html   # Page shell, stage container, menu overlay, and briefing dialog
├── style.css    # Arctic/Fjord theme, responsive layout, and focus styles
├── game.js      # Canvas engine, state machine, input handling, and render/update loop
└── README.md    # Project overview, phase progress, and local run instructions
```

## Run Locally

Open `index.html` directly in a modern browser, or serve this folder with any static HTTP server:

```text
python -m http.server 8000
```

Then open `http://localhost:8000`. No build step or external dependencies are required.
