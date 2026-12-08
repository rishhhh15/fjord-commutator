# Fjord Commutator (G1538)

A 2D electrical simulation game built with HTML5 Canvas, vanilla JavaScript, and CSS.

## Concept

Players operate glacier-floe commutator rigs across narrow fjord channels. They flip brush contacts around each unit to maintain direct current as rotors spin, while managing dual batteries, high-speed dashes, and calving iceberg hazards.

## Current Progress (Phase 07 — Glacier & Iceberg Hazard System)

- **Phase 01 — Project Foundation**: Responsive HTML5 Canvas, `index.html`, `style.css`, `game.js`, and initial `MENU` -> placeholder flow.
- **Phase 02 — Main Menu & Visual Interface**: Arctic/Fjord visual theme, glacier horizon, drifting ice floes, **HOW TO PLAY** briefing dialog, and **SOUND ON / OFF** toggle UI.
- **Phase 03 — Canvas Engine & Game-State System**: Centralized state machine (`MENU`, `PLAYING`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`), clamped delta-time `requestAnimationFrame` loop, DPR scaling, and pause/resume.
- **Phase 04 — Core Commutator Mechanics**: Split-ring commutator rig on Canvas, continuous rotor animation, brush-flip controls (`F`, `Enter`, or clicking/tapping the rig), and live DC alignment status.
- **Phase 05 — Dual-Battery System**: Independent **CELL A · PORT** and **CELL B · STBD** gauges, controlled dash consumption (`30%` over `0.45s`), insufficient-charge protection, and DC-powered battery recovery.
- **Phase 06 — Dash Movement & Physics**: Smooth directional movement (`WASD` / Arrow keys / pointer steering), high-speed dash (`Shift`, `E`, **DASH**), channel boundaries, and pause freeze.
- **Phase 07 — Glacier & Iceberg Hazard System**:
  - Calving iceberg hazards with crystalline polygon rendering, predictable top-of-channel warning indicators, and lane projection lines before entry.
  - Level 1 (**FJORD CHANNEL**) and Level 2 (**GLACIER SURGE**) difficulty tuning for spawn rate, iceberg speed, warning duration, and collision penalty.
  - Rig-to-iceberg collision detection applying a battery surge drain (`18%` / `24%`), knockback impulse, and brief recovery window without breaking the dual-battery system.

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
