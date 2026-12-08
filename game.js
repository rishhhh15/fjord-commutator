(() => {
  const stageShell = document.getElementById("stage-shell");
  const canvas = document.getElementById("game-canvas");
  const startButton = document.getElementById("start-button");
  const howToButton = document.getElementById("how-to-button");
  const soundToggleButton = document.getElementById("sound-toggle");
  const soundToggleLabel = document.getElementById("sound-toggle-label");
  const instructionsDialog = document.getElementById("instructions-dialog");
  const closeInstructionsButton = document.getElementById("close-instructions-button");
  const doneInstructionsButton = document.getElementById("done-instructions-button");
  const statusEl = document.getElementById("sim-status");

  if (
    !(stageShell instanceof HTMLElement) ||
    !(canvas instanceof HTMLCanvasElement) ||
    !(startButton instanceof HTMLButtonElement) ||
    !(howToButton instanceof HTMLButtonElement) ||
    !(soundToggleButton instanceof HTMLButtonElement) ||
    !(soundToggleLabel instanceof HTMLElement) ||
    !(instructionsDialog instanceof HTMLDialogElement) ||
    !(closeInstructionsButton instanceof HTMLButtonElement) ||
    !(doneInstructionsButton instanceof HTMLButtonElement) ||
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

  const iceMotes = Array.from({ length: 24 }, (_, index) => ({
    x: ((index * 139 + 31) % 997) / 997,
    y: ((index * 211 + 67) % 991) / 991,
    radius: 0.9 + (index % 3) * 0.55,
    speed: 0.008 + (index % 4) * 0.004,
    phase: index * 0.8,
  }));

  const iceFloes = Object.freeze([
    { baseX: 0.54, y: 0.72, width: 96, height: 18, speed: 0.012 },
    { baseX: 0.78, y: 0.84, width: 124, height: 22, speed: 0.009 },
    { baseX: 0.34, y: 0.88, width: 78, height: 15, speed: 0.015 },
    { baseX: 0.88, y: 0.64, width: 68, height: 14, speed: 0.011 },
  ]);

  let state = STATES.MENU;
  let soundMuted = false;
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
    context.fillStyle = hovered ? "rgba(116, 232, 245, 0.24)" : "rgba(116, 232, 245, 0.12)";
    context.fill();
    context.strokeStyle = hovered ? "#74e8f5" : "rgba(116, 232, 245, 0.48)";
    context.lineWidth = 1.2;
    context.stroke();
    drawText(label, x + width / 2, y + height / 2, "600 12px Consolas, monospace", "#f2f9fb");
    hitAreas.push({ action, x, y, width, height });
  }

  function drawGlacierHorizon(width, height) {
    const horizonY = height * 0.34;
    context.save();

    // Distant Arctic glacier ridge
    context.beginPath();
    context.moveTo(0, horizonY);
    context.lineTo(width * 0.14, horizonY - height * 0.09);
    context.lineTo(width * 0.28, horizonY - height * 0.03);
    context.lineTo(width * 0.45, horizonY - height * 0.13);
    context.lineTo(width * 0.62, horizonY - height * 0.05);
    context.lineTo(width * 0.79, horizonY - height * 0.16);
    context.lineTo(width * 0.92, horizonY - height * 0.07);
    context.lineTo(width, horizonY - height * 0.11);
    context.lineTo(width, horizonY + 12);
    context.lineTo(0, horizonY + 12);
    context.closePath();
    context.fillStyle = "rgba(182, 234, 246, 0.10)";
    context.fill();

    // Crisp glacier crest highlight
    context.beginPath();
    context.moveTo(0, horizonY);
    context.lineTo(width * 0.14, horizonY - height * 0.09);
    context.lineTo(width * 0.28, horizonY - height * 0.03);
    context.lineTo(width * 0.45, horizonY - height * 0.13);
    context.lineTo(width * 0.62, horizonY - height * 0.05);
    context.lineTo(width * 0.79, horizonY - height * 0.16);
    context.lineTo(width * 0.92, horizonY - height * 0.07);
    context.lineTo(width, horizonY - height * 0.11);
    context.strokeStyle = "rgba(223, 246, 251, 0.22)";
    context.lineWidth = 1.2;
    context.stroke();
    context.restore();
  }

  function drawFloatingIce(width, height, motionTime) {
    iceFloes.forEach((floe, index) => {
      const drift = reduceMotion ? 0 : (motionTime * floe.speed) % 1.3;
      const x = ((floe.baseX + drift) % 1.25 - 0.12) * width;
      const bob = reduceMotion ? 0 : Math.sin(motionTime * 0.9 + index) * 2.5;
      const y = floe.y * height + bob;

      context.save();
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + floe.width * 0.2, y - floe.height * 0.55);
      context.lineTo(x + floe.width * 0.82, y - floe.height * 0.45);
      context.lineTo(x + floe.width, y);
      context.lineTo(x + floe.width * 0.86, y + floe.height * 0.42);
      context.lineTo(x + floe.width * 0.14, y + floe.height * 0.38);
      context.closePath();
      context.fillStyle = "rgba(223, 246, 251, 0.12)";
      context.fill();
      context.strokeStyle = "rgba(116, 232, 245, 0.28)";
      context.lineWidth = 1;
      context.stroke();
      context.restore();
    });
  }

  function drawFjordBackdrop(width, height) {
    const motionTime = reduceMotion ? 0 : elapsedTime;
    const bg = context.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#071824");
    bg.addColorStop(0.36, "#0d2838");
    bg.addColorStop(1, "#06141d");
    context.fillStyle = bg;
    context.fillRect(0, 0, width, height);

    drawGlacierHorizon(width, height);

    // Subtle fjord channel current bands
    const waveShift = reduceMotion ? 0 : Math.sin(motionTime * 0.7) * 8;
    context.save();
    context.strokeStyle = "rgba(116, 232, 245, 0.10)";
    context.lineWidth = 1;
    for (let i = 2; i <= 5; i += 1) {
      const y = (height / 6) * i;
      context.beginPath();
      context.moveTo(0, y + waveShift * (i % 2 === 0 ? 1 : -1));
      context.bezierCurveTo(
        width * 0.33,
        y - 12,
        width * 0.66,
        y + 12,
        width,
        y - waveShift * (i % 2 === 0 ? 1 : -1)
      );
      context.stroke();
    }
    context.restore();

    drawFloatingIce(width, height, motionTime);

    // Subtle Arctic ice motes
    iceMotes.forEach((mote) => {
      const y = ((mote.y + motionTime * mote.speed) % 1) * height;
      const sway = reduceMotion ? 0 : Math.sin(motionTime * 0.8 + mote.phase) * 5;
      context.beginPath();
      context.arc(mote.x * width + sway, y, mote.radius, 0, Math.PI * 2);
      context.fillStyle = "rgba(223, 246, 251, 0.24)";
      context.fill();
    });

    // Commutator rotor motif
    const centerX = state === STATES.MENU ? width * 0.78 : width * 0.5;
    const centerY = state === STATES.MENU ? height * 0.49 : height * 0.54;
    const radius = Math.min(width, height) * (state === STATES.MENU ? 0.21 : 0.18);

    context.save();
    context.translate(centerX, centerY);

    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.strokeStyle = "rgba(116, 232, 245, 0.32)";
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
      context.strokeStyle = i % 2 === 0 ? "rgba(116, 232, 245, 0.78)" : "rgba(79, 209, 197, 0.78)";
      context.lineWidth = 3;
      context.stroke();
    }

    context.beginPath();
    context.arc(0, 0, 14, 0, Math.PI * 2);
    context.fillStyle = "#102b3a";
    context.fill();
    context.strokeStyle = "#74e8f5";
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }

  function drawPlaceholderState(width, height) {
    const compact = width < 440;
    drawText("FJORD COMMUTATOR  //  G1538", 22, 26, `${compact ? "10px" : "12px"} Consolas, monospace`, "#74e8f5", "left");
    drawText("PHASE 02 STANDBY", width - 22, 26, `${compact ? "10px" : "11px"} Consolas, monospace`, "#4fd1c5", "right");

    drawText(
      "SIMULATION STANDBY",
      width / 2,
      height * 0.2,
      `700 ${compact ? "20px" : "28px"} 'Segoe UI', system-ui, sans-serif`,
      "#f2f9fb"
    );
    drawText(
      "Placeholder simulation state active. Core commutator gameplay will be added in upcoming phases.",
      width / 2,
      height * 0.27,
      `${compact ? "11px" : "13px"} 'Segoe UI', system-ui, sans-serif`,
      "#98b4bf"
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

  function updateSoundToggleUI() {
    soundToggleLabel.textContent = soundMuted ? "SOUND OFF" : "SOUND ON";
    soundToggleButton.setAttribute("aria-pressed", String(soundMuted));
    soundToggleButton.setAttribute("aria-label", soundMuted ? "Unmute sound effects" : "Mute sound effects");
  }

  function toggleSound() {
    soundMuted = !soundMuted;
    updateSoundToggleUI();
    statusEl.textContent = soundMuted ? "Sound toggle set to off." : "Sound toggle set to on.";
  }

  function openInstructions() {
    if (instructionsDialog.open) return;
    if (typeof instructionsDialog.showModal === "function") {
      instructionsDialog.showModal();
    } else {
      instructionsDialog.setAttribute("open", "");
    }
    statusEl.textContent = "How to Play instructions opened.";
  }

  function closeInstructions() {
    if (typeof instructionsDialog.close === "function" && instructionsDialog.open) {
      instructionsDialog.close();
    } else {
      instructionsDialog.removeAttribute("open");
    }
    howToButton.focus({ preventScroll: true });
    statusEl.textContent = "How to Play instructions closed.";
  }

  function startSimulation() {
    if (instructionsDialog.open) closeInstructions();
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
    statusEl.textContent = "Main menu. Select Start Simulation or How to Play.";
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

  soundToggleButton.addEventListener("click", toggleSound);
  updateSoundToggleUI();

  startButton.addEventListener("click", startSimulation);
  howToButton.addEventListener("click", openInstructions);
  closeInstructionsButton.addEventListener("click", closeInstructions);
  doneInstructionsButton.addEventListener("click", closeInstructions);

  instructionsDialog.addEventListener("click", (event) => {
    if (event.target === instructionsDialog) closeInstructions();
  });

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
    if (event.key === "Escape") {
      if (instructionsDialog.open) {
        event.preventDefault();
        closeInstructions();
      } else if (state === STATES.PLACEHOLDER) {
        event.preventDefault();
        returnToMenu();
      }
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
    isSoundMuted: () => soundMuted,
    toggleSound,
    openInstructions,
    closeInstructions,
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
  statusEl.textContent = "Fjord Commutator G1538 ready. Select Start Simulation or How to Play.";
  render();
  requestNextFrame();
})();
