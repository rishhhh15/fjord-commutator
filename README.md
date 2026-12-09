# Fjord Commutator (G1538)

A 2D electrical simulation game built with HTML5 Canvas, vanilla JavaScript, and CSS.

## Concept

Players operate glacier-floe commutator rigs across narrow fjord channels. They flip brush contacts around each unit to maintain direct current as rotors spin, while managing dual batteries, high-speed dashes, and calving iceberg hazards.

## Gameplay Features

- **Level 1 - Fjord Channel**: A seven-step guided tutorial introduces movement, rotor timing, brush flipping, DC alignment, battery recovery, dashing, and iceberg hazards. Maintain aligned DC for 12 seconds to complete the relay.
- **Level 2 - Glacier Surge**: Two visible lanes, Port and Starboard, each have an independent target that needs 20 seconds of powered DC alignment. Complete both targets to win.
- **Commutator and power**: Rotor timing determines DC flow. Two independently selectable batteries recover while DC flows; a dash spends 30% of its selected cell. Both cells depleted ends the run.
- **Iceberg hazards**: Lane-specific warnings precede blocking icebergs. Collisions apply a battery penalty, knockback, and a short recovery window.
- **Game flow**: Pause and resume, restart the current level, return to the main menu, and distinct victory and defeat states.
- **Canvas and audio**: Responsive HTML5 Canvas with keyboard, mouse, and touch input. Sound effects use the built-in Web Audio API; no external dependencies or audio assets are required.

## Controls

| Action | Keyboard | Mouse / touch |
| --- | --- | --- |
| Move | `WASD` or arrow keys | Press and drag in the channel |
| Flip brushes | `F` or `Enter` | Click or tap the commutator rig or the Flip Brushes button |
| Dash | `Shift` or `E` | Click or tap Dash |
| Select battery | `1` for Cell A, `2` for Cell B, `Q` to switch | Click or tap a battery gauge |
| Switch lane (Level 2) | `Tab` | Use the keyboard; steer within the selected lane |
| Pause / resume | `Space`, `P`, or `Escape` | Click or tap Pause / Resume |
| Return to menu | `M` | Click or tap Return to Menu |
| Restart after victory or defeat | `R` | Click or tap Restart Level |
| Toggle sound | Use the Sound button above the game | Click or tap the Sound button above the game |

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
