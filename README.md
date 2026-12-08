# Fjord Commutator (G1538)

A 2D electrical simulation game built with HTML5 Canvas, vanilla JavaScript, and CSS.

## Concept

Players operate glacier-floe commutator rigs across narrow fjord channels. They flip brush contacts around each unit to maintain direct current as rotors spin, while managing dual batteries, high-speed dashes, and calving iceberg hazards.

## Current Progress (Phase 06 — Dash Movement & Physics)

- **Phase 01 — Project Foundation**: Responsive HTML5 Canvas, `index.html`, `style.css`, `game.js`, and initial `MENU` -> placeholder flow.
- **Phase 02 — Main Menu & Visual Interface**: Arctic/Fjord visual theme, glacier horizon, drifting ice floes, **HOW TO PLAY** briefing dialog, and **SOUND ON / OFF** toggle UI.
- **Phase 03 — Canvas Engine & Game-State System**: Centralized state machine (`MENU`, `PLAYING`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`), clamped delta-time `requestAnimationFrame` loop, DPR scaling, and pause/resume.
- **Phase 04 — Core Commutator Mechanics**: Split-ring commutator rig on Canvas, continuous rotor animation, brush-flip controls (`F`, `Enter`, or clicking/tapping the rig), and live DC alignment status.
- **Phase 05 — Dual-Battery System**: Independent **CELL A · PORT** and **CELL B · STBD** gauges, controlled dash consumption (`30%` over `0.45s`), insufficient-charge protection, and DC-powered battery recovery.
- **Phase 06 — Dash Movement & Physics**:
  - Smooth directional movement across the fjord channel using `WASD` / Arrow keys or pointer/touch steering.
  - High-speed dash (`Shift`, `E`, or **DASH** button) with acceleration/deceleration curve, wake trail animation, and proportional battery drain.
  - Playable channel boundary clamping and dashed channel-wall indicators.
  - Complete freeze of movement, dash physics, rotor rotation, and battery consumption when paused.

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
