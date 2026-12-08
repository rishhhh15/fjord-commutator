# Fjord Commutator (G1538)

A 2D electrical simulation game built with HTML5 Canvas, vanilla JavaScript, and CSS.

## Concept

Players operate glacier-floe commutator rigs across narrow fjord channels. They flip brush contacts around each unit to maintain direct current as rotors spin, while managing dual batteries, high-speed dashes, and calving iceberg hazards.

## Phase 01 — Project Foundation

Current scope implemented in Phase 01:
- Responsive HTML5 Canvas with `devicePixelRatio` scaling.
- Initial title screen displaying **FJORD COMMUTATOR** and **G1538**.
- **Start Simulation** button transitioning into a placeholder simulation state (`SIMULATION_PLACEHOLDER`) with a **Return to Menu** action and `Escape` shortcut.

## Project Structure

```text
fjord-commutator/
├── index.html   # Page shell, stage container, and menu overlay
├── style.css    # Responsive layout, theme tokens, and accessibility styles
├── game.js      # Canvas initialization, DPR scaling, animation loop, and placeholder state
└── README.md    # Project overview and local run instructions
```

## Run Locally

Open `index.html` directly in a modern browser, or serve this folder with any static HTTP server:

```text
python -m http.server 8000
```

Then open `http://localhost:8000`. No build step or external dependencies are required.
