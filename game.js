(() => {
  const stageShell = document.getElementById("stage-shell");
  const canvas = document.getElementById("game-canvas");
  const startButton = document.getElementById("start-button");
  const statusEl = document.getElementById("sim-status");

  if (
    !(stageShell instanceof HTMLElement) ||
    !(canvas instanceof HTMLCanvasElement) ||
    !(startButton instanceof HTMLButtonElement) ||
    !(statusEl instanceof HTMLElement)
  ) {
    console.error("Fjord Commutator (G1538): required DOM elements are missing.");
    return;
  }

  const context = canvas.getContext("2d");
  if (!context) {
    console.error("Fjord Commutator (G1538): 2D Canvas context could not be initialized.");
    return;
  }

  const STATES = Object.freeze({
    MENU: "MENU",
    PLACEHOLDER: "SIMULATION_PLACEHOLDER",
  });

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let state = STATES.MENU;
  let elapsedTime = 0;
  let rotorAngle = 0;
  let previousTimestamp = null;
  let animationFrameId = null;
  let hoveredAction = null;
  const hitAreas = [];

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(bounds.width * dpr));
    const height = Math.max(1, Math.round(bounds.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function roundedRectPath(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function drawText(text, x, y, font, color, align = "center") {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = "middle";
    context.fillText(text, x, y);
  }

  function drawButton(label, action, x, y, width, height) {
    const hovered = hoveredAction === action;
    roundedRectPath(x, y, width, height, 8);
    context.fillStyle = hovered ? "rgba(109, 227, 240, 0.22)" : "rgba(109, 227, 240, 0.10)";
    context.fill();
    context.strokeStyle = hovered ? "#6de3f0" : "rgba(109, 227, 240, 0.45)";
    context.lineWidth = 1.2;
    context.stroke();
    drawText(label, x + width / 2, y + height / 2, "600 12px Consolas, monospace", "#ecf5f7");
    hitAreas.push({ action, x, y, width, height });
  }

  function drawFjordBackdrop(width, height) {
    const bg = context.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, "#0d222e");
    bg.addColorStop(1, "#08141c");
    context.fillStyle = bg;
    context.fillRect(0, 0, width, height);

    // Subtle fjord channel current bands
    const waveShift = reduceMotion ? 0 : Math.sin(elapsedTime * 0.7) * 8;
    context.save();
    context.strokeStyle = "rgba(109, 227, 240, 0.08)";
    context.lineWidth = 1;
    for (let i = 1; i <= 5; i += 1) {
      const y = (height / 6) * i;
      context.beginPath();
      context.moveTo(0, y + waveShift * (i % 2 === 0 ? 1 : -1));
      context.bezierCurveTo(
        width * 0.33,
        y - 14,
        width * 0.66,
        y + 14,
        width,
        y - waveShift * (i % 2 === 0 ? 1 : -1)
      );
      context.stroke();
    }
    context.restore();

    // Decorative commutator rotor preview on the right (menu) or center (placeholder)
    const centerX = state === STATES.MENU ? width * 0.76 : width * 0.5;
    const centerY = state === STATES.MENU ? height * 0.5 : height * 0.52;
    const radius = Math.min(width, height) * (state === STATES.MENU ? 0.22 : 0.19);

    context.save();
    context.translate(centerX, centerY);

    // Outer stator ring
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.strokeStyle = "rgba(109, 227, 240, 0.28)";
    context.lineWidth = 2;
    context.stroke();

    // Brush contact arcs
    context.strokeStyle = "#f5a65b";
    context.lineWidth = 4;
    context.beginPath();
    context.arc(0, 0, radius + 8, -0.32, 0.32);
    context.stroke();
    context.beginPath();
    context.arc(0, 0, radius + 8, Math.PI - 0.32, Math.PI + 0.32);
    context.stroke();

    // Rotating armature
    context.rotate(reduceMotion ? 0.4 : rotorAngle);
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      context.beginPath();
      context.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      context.lineTo(Math.cos(a) * (radius - 10), Math.sin(a) * (radius - 10));
      context.strokeStyle = i % 2 === 0 ? "rgba(109, 227, 240, 0.75)" : "rgba(245, 166, 91, 0.75)";
      context.lineWidth = 3;
      context.stroke();
    }

    context.beginPath();
    context.arc(0, 0, 14, 0, Math.PI * 2);
    context.fillStyle = "#143140";
    context.fill();
    context.strokeStyle = "#6de3f0";
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }

  function drawPlaceholderState(width, height) {
    const compact = width < 440;
    drawText("FJORD COMMUTATOR  //  G1538", 22, 26, `${compact ? "10px" : "12px"} Consolas, monospace`, "#6de3f0", "left");
    drawText("PHASE 01 FOUNDATION", width - 22, 26, `${compact ? "10px" : "11px"} Consolas, monospace`, "#f5a65b", "right");

    drawText(
      "SIMULATION STANDBY",
      width / 2,
      height * 0.19,
      `700 ${compact ? "20px" : "28px"} 'Segoe UI', system-ui, sans-serif`,
      "#ecf5f7"
    );
    drawText(
      "Placeholder game state active. Core rig controls will be built in upcoming phases.",
      width / 2,
      height * 0.26,
      `${compact ? "11px" : "13px"} 'Segoe UI', system-ui, sans-serif`,
      "#93adb6"
    );

    drawButton("RETURN TO MENU", "return-menu", width / 2 - 84, height - 62, 168, 38);
  }

  function render() {
    resizeCanvas();
    const bounds = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = bounds.width;
    const height = bounds.height;

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    hitAreas.length = 0;

    drawFjordBackdrop(width, height);
    if (state === STATES.PLACEHOLDER) {
      drawPlaceholderState(width, height);
    }
  }

  function startSimulation() {
    if (state === STATES.PLACEHOLDER) return true;
    state = STATES.PLACEHOLDER;
    stageShell.classList.add("is-running");
    canvas.tabIndex = 0;
    canvas.focus({ preventScroll: true });
    statusEl.textContent = "Simulation placeholder state active. Press Escape or select Return to Menu.";
    render();
    return true;
  }

  function returnToMenu() {
    if (state === STATES.MENU) return true;
    state = STATES.MENU;
    hoveredAction = null;
    canvas.style.cursor = "default";
    stageShell.classList.remove("is-running");
    canvas.tabIndex = -1;
    statusEl.textContent = "Main menu. Select Start Simulation to enter the placeholder state.";
    startButton.focus({ preventScroll: true });
    render();
    return true;
  }

  function frame(timestamp) {
    animationFrameId = null;
    const deltaTime = previousTimestamp === null
      ? 0
      : Math.min(Math.max((timestamp - previousTimestamp) / 1000, 0), 0.05);
    previousTimestamp = timestamp;

    elapsedTime += deltaTime;
    rotorAngle = (rotorAngle + deltaTime * (state === STATES.PLACEHOLDER ? 1.4 : 0.65)) % (Math.PI * 2);

    render();
    animationFrameId = window.requestAnimationFrame(frame);
  }

  function requestNextFrame() {
    if (animationFrameId === null) {
      animationFrameId = window.requestAnimationFrame(frame);
    }
  }

  startButton.addEventListener("click", startSimulation);

  canvas.addEventListener("pointermove", (event) => {
    if (state !== STATES.PLACEHOLDER) return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const hit = hitAreas.find((area) => x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height);
    hoveredAction = hit ? hit.action : null;
    canvas.style.cursor = hit ? "pointer" : "default";
  });

  canvas.addEventListener("pointerleave", () => {
    hoveredAction = null;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (state !== STATES.PLACEHOLDER) return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const hit = hitAreas.find((area) => x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height);
    if (hit && hit.action === "return-menu") {
      event.preventDefault();
      returnToMenu();
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state === STATES.PLACEHOLDER) {
      event.preventDefault();
      returnToMenu();
    }
  });

  window.addEventListener("resize", render);

  window.addEventListener("pagehide", () => {
    if (animationFrameId !== null) {
      window.cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      previousTimestamp = null;
      requestNextFrame();
    }
  });

  window.FjordCommutator = Object.freeze({
    states: STATES,
    getState: () => state,
    startSimulation,
    returnToMenu,
    getMetrics: () => Object.freeze({
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      elapsedTime,
      animationActive: animationFrameId !== null,
    }),
  });

  resizeCanvas();
  statusEl.textContent = "Fjord Commutator G1538 ready. Select Start Simulation.";
  render();
  requestNextFrame();
})();
