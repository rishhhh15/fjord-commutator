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
  const level1Button = document.getElementById("level-1-button");
  const level2Button = document.getElementById("level-2-button");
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
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
  });

  const TRANSITIONS = Object.freeze({
    MENU: Object.freeze([STATES.PLAYING]),
    PLAYING: Object.freeze([STATES.PAUSED, STATES.LEVEL_COMPLETE, STATES.GAME_OVER, STATES.MENU]),
    PAUSED: Object.freeze([STATES.PLAYING, STATES.MENU]),
    LEVEL_COMPLETE: Object.freeze([STATES.PLAYING, STATES.MENU]),
    GAME_OVER: Object.freeze([STATES.PLAYING, STATES.MENU]),
  });

  const MAX_DELTA_TIME = 0.05;
  const BRUSH_FLIP_FEEDBACK_DURATION = 0.42;
  const LANE_SWITCH_DURATION = 0.28;
  const ICEBERG_INVULNERABILITY_DURATION = 1.25;
  const ICEBERG_KNOCKBACK_SPEED = 220;
  const ICEBERG_KNOCKBACK_DAMPING = 7.5;
  const DASH_COST = 30;
  const DASH_DURATION = 0.45;
  const LOW_BATTERY_THRESHOLD = 25;
  const BATTERY_RECOVERY_ACTIVE = 7;
  const BATTERY_RECOVERY_STANDBY = 4;
  const TUTORIAL_PRE_BATTERY_CAP = 90;
  const MAX_ACTIVE_SOUND_VOICES = 8;
  const SOUND_PROFILES = Object.freeze({
    brushFlip: Object.freeze({ frequency: 540, endFrequency: 260, duration: 0.11, gain: 0.08, type: "square", cooldown: 0.06 }),
    alignment: Object.freeze({ frequency: 440, endFrequency: 880, duration: 0.28, gain: 0.11, type: "triangle", cooldown: 0.16 }),
    batteryWarning: Object.freeze({ frequency: 240, endFrequency: 175, duration: 0.22, gain: 0.09, type: "square", cooldown: 1.8 }),
    dash: Object.freeze({ frequency: 180, endFrequency: 680, duration: 0.19, gain: 0.09, type: "sawtooth", cooldown: 0.12 }),
    icebergWarning: Object.freeze({ frequency: 760, endFrequency: 520, duration: 0.24, gain: 0.075, type: "sine", cooldown: 0.45 }),
    collision: Object.freeze({ frequency: 190, endFrequency: 72, duration: 0.26, gain: 0.14, type: "triangle", cooldown: 0.28 }),
    victory: Object.freeze({ frequency: 523, endFrequency: 1046, duration: 0.55, gain: 0.12, type: "sine", cooldown: 0.6 }),
    defeat: Object.freeze({ frequency: 330, endFrequency: 82, duration: 0.52, gain: 0.11, type: "triangle", cooldown: 0.6 }),
  });
  const NORMAL_MAX_SPEED = 0.52;
  const DASH_PEAK_SPEED = 1.65;
  const NORMAL_ACCEL = 3.6;
  const NORMAL_DAMPING = 7.0;
  const TUTORIAL_STEPS = Object.freeze([
    Object.freeze({
      title: "PILOT THE RIG",
      lines: ["Use WASD / arrows, or press and drag with mouse or touch.", "Move through the channel to continue."],
    }),
    Object.freeze({
      title: "WATCH THE ROTOR",
      lines: ["The split-ring commutator spins and changes polarity", "each half-turn. Watch one full polarity change."],
    }),
    Object.freeze({
      title: "FLIP THE BRUSHES",
      lines: ["Flip with F, Enter, the rig, or FLIP BRUSHES.", "Time the contacts as the rotor changes polarity."],
    }),
    Object.freeze({
      title: "READ DC OUTPUT",
      lines: ["Cyan means current is flowing; coral means interrupted.", "Restore the cyan flow and keep it aligned briefly."],
    }),
    Object.freeze({
      title: "SELECT & RECHARGE",
      lines: ["Select Cell B with 2 / Q or tap its gauge.", "Flowing DC recharges the selected cell faster."],
    }),
    Object.freeze({
      title: "HIGH-SPEED DASH",
      lines: ["Dash with Shift / E or the DASH button.", "It spends 30% from the selected cell. Try a dash."],
    }),
    Object.freeze({
      title: "CALVING ICEBERG",
      lines: ["An amber warning marks the iceberg's path.", "Steer clear of the lane and let the berg pass."],
    }),
  ]);
  const LEVELS = Object.freeze({
    1: Object.freeze({
      number: 1,
      name: "FJORD CHANNEL",
      spawnInterval: 3.2,
      icebergSpeed: 0.24,
      warningDuration: 1.25,
      maxActive: 2,
      penaltyDrain: 18,
    }),
    2: Object.freeze({
      number: 2,
      name: "GLACIER SURGE",
      spawnInterval: 2.0,
      icebergSpeed: 0.36,
      warningDuration: 1.25,
      maxActive: 4,
      penaltyDrain: 24,
    }),
  });
  const OBJECTIVES = Object.freeze({
    1: Object.freeze({
      requiredAlignedSeconds: 12,
      targets: Object.freeze([
        Object.freeze({ id: "fjord-relay", label: "RELAY" }),
      ]),
    }),
    2: Object.freeze({
      requiredAlignedSeconds: 20,
      targets: Object.freeze([
        Object.freeze({ id: "port-relay", label: "PORT", lane: "port", normX: 0.5, normY: 0.32 }),
        Object.freeze({ id: "starboard-relay", label: "STARBOARD", lane: "starboard", normX: 0.5, normY: 0.68 }),
      ]),
    }),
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

  function createObjectiveState(levelNumber) {
    const objective = OBJECTIVES[levelNumber];
    return {
      requiredAlignedSeconds: objective.requiredAlignedSeconds,
      targets: objective.targets.map((target) => ({
        ...target,
        requiredSeconds: objective.requiredAlignedSeconds,
        progressSeconds: 0,
        active: false,
      })),
    };
  }

  function createInitialSimulationState() {
    const tutorialActive = selectedLevel === 1;
    return {
      simulationTime: 0,
      rotorAngle: 0,
      objectives: createObjectiveState(selectedLevel),
      tutorial: {
        active: tutorialActive,
        completed: false,
        stepIndex: 0,
        stepElapsed: 0,
        moveDistance: 0,
        rotorPhase: true,
        flipBaseline: 0,
        sawInterrupt: false,
        alignmentObservedTime: 0,
        batteryBaseline: 0,
        dashBaseline: 0,
        hazardsPassed: 0,
        completionRemaining: 0,
      },
      rig: {
        normX: 0.5,
        normY: 0.5,
        lane: selectedLevel === 2 ? "port" : null,
        laneFrom: selectedLevel === 2 ? "port" : null,
        laneSwitchRemaining: 0,
        laneSwitchFeedbackRemaining: 0,
        laneSwitchBlockedRemaining: 0,
        laneSwitchBlockedLane: null,
        knockbackVX: 0,
        knockbackVY: 0,
        knockbackRemaining: 0,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        dashDirX: 1,
        dashDirY: 0,
        speedRatio: 0,
        trail: [],
      },
      commutator: {
        ready: true,
        brushPolarity: 1,
        dcFlowing: true,
        flipCount: 0,
        alignmentTime: 0,
        alignmentStreakTime: 0,
        flipFeedbackRemaining: 0,
      },
      batteries: {
        ready: true,
        primary: tutorialActive ? 72 : 100,
        secondary: tutorialActive ? 54 : 100,
        activeBank: "primary",
        dashBank: null,
        dashRemaining: 0,
        dashCount: 0,
        lowWarningTime: 0,
      },
      icebergs: {
        ready: true,
        spawnTimer: 1.3,
        nextId: 1,
        activeCount: 0,
        collisionCount: 0,
        invulnerableRemaining: 0,
        items: [],
      },
    };
  }

  let state = STATES.MENU;
  let selectedLevel = 1;
  let simState = createInitialSimulationState();
  let soundMuted = false;
  let audioContext = null;
  let masterGain = null;
  let rotorGain = null;
  let rotorOscillators = [];
  let rotorMode = null;
  let audioUnavailable = false;
  const activeAudioVoices = new Set();
  const audioCooldowns = new Map();
  let elapsedTime = 0;
  let previousTimestamp = null;
  let frameCount = 0;
  let lastDeltaTime = 0;
  let animationFrameId = null;
  let hoveredAction = null;
  const hitAreas = [];
  const pointerState = { x: 0, y: 0, active: false, isDown: false };
  const inputKeys = new Set();
  const movementCodes = new Set([
    "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
    "KeyA", "KeyD", "KeyW", "KeyS",
  ]);

  function ensureAudioContext() {
    if (audioContext || audioUnavailable) return Boolean(audioContext);
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      audioUnavailable = true;
      return false;
    }

    try {
      audioContext = new AudioContextClass();
      masterGain = audioContext.createGain();
      masterGain.gain.value = soundMuted ? 0 : 0.42;
      masterGain.connect(audioContext.destination);
      return true;
    } catch (error) {
      audioUnavailable = true;
      audioContext = null;
      masterGain = null;
      console.warn("Fjord Commutator (G1538): Web Audio could not be initialized.", error);
      return false;
    }
  }

  function setAudioParam(param, value, timeConstant = 0.02) {
    const now = audioContext.currentTime;
    if (typeof param.cancelScheduledValues === "function") param.cancelScheduledValues(now);
    if (typeof param.setTargetAtTime === "function") param.setTargetAtTime(value, now, timeConstant);
    else if (typeof param.setValueAtTime === "function") param.setValueAtTime(value, now);
    else param.value = value;
  }

  function setMasterMuted(muted) {
    if (!masterGain || !audioContext) return;
    const gain = masterGain.gain;
    const now = audioContext.currentTime;
    if (typeof gain.cancelScheduledValues === "function") gain.cancelScheduledValues(now);
    if (typeof gain.setValueAtTime === "function") gain.setValueAtTime(muted ? 0 : 0.42, now);
    else gain.value = muted ? 0 : 0.42;
  }

  function unlockAudioFromInteraction() {
    if (soundMuted || !ensureAudioContext()) return false;
    if (audioContext.state === "suspended" && typeof audioContext.resume === "function") {
      audioContext.resume().catch(() => {});
    }
    return true;
  }

  function playGameSound(name) {
    const profile = SOUND_PROFILES[name];
    if (!profile || soundMuted || !audioContext || !masterGain || activeAudioVoices.size >= MAX_ACTIVE_SOUND_VOICES) return false;
    const now = audioContext.currentTime;
    const lastPlayed = audioCooldowns.get(name) ?? -Infinity;
    if (now - lastPlayed < profile.cooldown) return false;

    try {
      const oscillator = audioContext.createOscillator();
      const envelope = audioContext.createGain();
      oscillator.type = profile.type;
      oscillator.frequency.setValueAtTime(profile.frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(profile.endFrequency, now + profile.duration);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(profile.gain, now + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + profile.duration);
      oscillator.connect(envelope);
      envelope.connect(masterGain);
      const voice = { oscillator, envelope };
      activeAudioVoices.add(voice);
      oscillator.onended = () => {
        activeAudioVoices.delete(voice);
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + profile.duration + 0.025);
      audioCooldowns.set(name, now);
      return true;
    } catch (error) {
      return false;
    }
  }

  function stopTransientAudio() {
    if (!audioContext) return;
    const now = audioContext.currentTime;
    activeAudioVoices.forEach(({ oscillator, envelope }) => {
      try {
        envelope.gain.cancelScheduledValues(now);
        envelope.gain.setValueAtTime(0, now);
        oscillator.stop(now);
      } catch (error) {
        // A voice may already have ended while its callback is queued.
      }
    });
  }

  function stopRotorAudio() {
    if (!rotorGain || !audioContext) return;
    const now = audioContext.currentTime;
    const gainNode = rotorGain;
    const oscillators = rotorOscillators;
    setAudioParam(gainNode.gain, 0, 0.035);
    rotorGain = null;
    rotorOscillators = [];
    rotorMode = null;
    let remaining = oscillators.length;
    oscillators.forEach((oscillator) => {
      oscillator.onended = () => {
        oscillator.disconnect();
        remaining -= 1;
        if (remaining === 0) gainNode.disconnect();
      };
      try {
        oscillator.stop(now + 0.08);
      } catch (error) {
        remaining -= 1;
        if (remaining === 0) gainNode.disconnect();
      }
    });
  }

  function updateRotorAudioMode(isDashing = false) {
    if (!rotorGain || !audioContext) return;
    const mode = isDashing ? "dash" : `level-${selectedLevel}`;
    if (mode === rotorMode) return;
    rotorMode = mode;
    const baseFrequency = isDashing ? 82 : selectedLevel === 2 ? 56 : 46;
    rotorOscillators[0].frequency.setTargetAtTime(baseFrequency, audioContext.currentTime, 0.12);
    rotorOscillators[1].frequency.setTargetAtTime(baseFrequency * 2, audioContext.currentTime, 0.12);
  }

  function startRotorAudio() {
    if (soundMuted || !audioContext || !masterGain) return;
    if (!rotorGain) {
      try {
        rotorGain = audioContext.createGain();
        rotorGain.gain.value = 0;
        rotorGain.connect(masterGain);
        const fundamental = audioContext.createOscillator();
        const harmonic = audioContext.createOscillator();
        const harmonicGain = audioContext.createGain();
        fundamental.type = "triangle";
        harmonic.type = "sine";
        const isDashing = simState.batteries.dashRemaining > 0;
        const mode = isDashing ? "dash" : `level-${selectedLevel}`;
        const baseFrequency = isDashing ? 82 : selectedLevel === 2 ? 56 : 46;
        fundamental.frequency.value = baseFrequency;
        harmonic.frequency.value = baseFrequency * 2;
        harmonicGain.gain.value = 0.22;
        fundamental.connect(rotorGain);
        harmonic.connect(harmonicGain);
        harmonicGain.connect(rotorGain);
        fundamental.start();
        harmonic.start();
        rotorOscillators = [fundamental, harmonic];
        rotorMode = mode;
        setAudioParam(rotorGain.gain, 0.055, 0.12);
      } catch (error) {
        stopRotorAudio();
        return;
      }
    }
    updateRotorAudioMode(simState.batteries.dashRemaining > 0);
  }

  function syncRotorAudioWithGameState() {
    if (state === STATES.PLAYING && !soundMuted) startRotorAudio();
    else {
      stopRotorAudio();
      if (state === STATES.PAUSED || state === STATES.MENU) stopTransientAudio();
    }
  }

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

  function drawButton(label, action, x, y, width, height, primary = false) {
    const hovered = hoveredAction === action;
    roundedRectPath(x, y, width, height, 8);
    if (primary) {
      context.fillStyle = hovered ? "#9bf1fa" : "#74e8f5";
    } else {
      context.fillStyle = hovered ? "rgba(116, 232, 245, 0.24)" : "rgba(116, 232, 245, 0.12)";
    }
    context.fill();
    context.strokeStyle = primary
      ? "rgba(116, 232, 245, 0.85)"
      : hovered ? "#74e8f5" : "rgba(116, 232, 245, 0.48)";
    context.lineWidth = 1.2;
    context.stroke();
    const fontSize = Math.max(8, Math.min(12, (width - 16) / Math.max(1, label.length * 0.62)));
    drawText(
      label,
      x + width / 2,
      y + height / 2,
      `600 ${fontSize}px Consolas, monospace`,
      primary ? "#061620" : "#f2f9fb"
    );
    hitAreas.push({ action, x, y, width, height });
  }

  function findHitAreaAt(x, y) {
    for (let index = hitAreas.length - 1; index >= 0; index -= 1) {
      const area = hitAreas[index];
      if (area.shape === "circle") {
        if (Math.hypot(x - area.centerX, y - area.centerY) <= area.radius) return area;
      } else if (x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height) {
        return area;
      }
    }
    return null;
  }

  function drawGlacierHorizon(width, height) {
    const horizonY = height * 0.34;
    context.save();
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

    iceMotes.forEach((mote) => {
      const y = ((mote.y + motionTime * mote.speed) % 1) * height;
      const sway = reduceMotion ? 0 : Math.sin(motionTime * 0.8 + mote.phase) * 5;
      context.beginPath();
      context.arc(mote.x * width + sway, y, mote.radius, 0, Math.PI * 2);
      context.fillStyle = "rgba(223, 246, 251, 0.24)";
      context.fill();
    });

    // Decorative commutator rotor preview on the main menu only
    if (state === STATES.MENU) {
      const centerX = width * 0.78;
      const centerY = height * 0.49;
      const radius = Math.min(width, height) * 0.21;

      context.save();
      context.translate(centerX, centerY);

      context.beginPath();
      context.arc(0, 0, radius, 0, Math.PI * 2);
      context.strokeStyle = "rgba(116, 232, 245, 0.32)";
      context.lineWidth = 2;
      context.stroke();

      context.strokeStyle = "#f5a65b";
      context.lineWidth = 4;
      context.beginPath();
      context.arc(0, 0, radius + 8, -0.32, 0.32);
      context.stroke();
      context.beginPath();
      context.arc(0, 0, radius + 8, Math.PI - 0.32, Math.PI + 0.32);
      context.stroke();

      context.rotate(reduceMotion ? 0.4 : simState.rotorAngle);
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
  }

  function getChannelBounds(width, height) {
    const compact = width < 560;
    const radius = Math.max(34, Math.min(width, height) * (compact ? 0.115 : 0.135));
    const marginX = compact ? 16 : 44;
    const topY = compact ? 136 : 158;
    const bottomY = height - 108;
    const padX = radius + 24;
    const padY = radius + 10;
    const minX = marginX + padX;
    const maxX = Math.max(minX, width - marginX - padX);
    const minY = topY + padY;
    const maxY = Math.max(minY, bottomY - padY);
    return {
      compact,
      radius,
      channelLeft: marginX,
      channelRight: width - marginX,
      channelTop: topY,
      channelBottom: bottomY,
      minX,
      maxX,
      minY,
      maxY,
    };
  }

  function getLaneBounds(bounds, lane) {
    const dividerX = (bounds.channelLeft + bounds.channelRight) / 2;
    const laneGap = bounds.compact ? 12 : 18;
    const laneLeft = lane === "port" ? bounds.channelLeft : dividerX + laneGap / 2;
    const laneRight = lane === "port" ? dividerX - laneGap / 2 : bounds.channelRight;
    const lanePadding = bounds.radius + 8;
    const minX = laneLeft + lanePadding;
    const maxX = Math.max(minX, laneRight - lanePadding);
    return { laneLeft, laneRight, minX, maxX, dividerX, laneGap };
  }

  function getRigGeometry(width, height) {
    const bounds = getChannelBounds(width, height);
    let centerX;
    if (selectedLevel === 2) {
      const rig = simState.rig;
      const laneCenter = (lane) => {
        const laneBounds = getLaneBounds(bounds, lane);
        return laneBounds.minX + rig.normX * (laneBounds.maxX - laneBounds.minX);
      };
      const fromX = laneCenter(rig.laneFrom || rig.lane || "port");
      const toX = laneCenter(rig.lane || "port");
      const blend = 1 - rig.laneSwitchRemaining / LANE_SWITCH_DURATION;
      centerX = fromX + (toX - fromX) * Math.max(0, Math.min(1, blend));
    } else {
      centerX = bounds.minX + simState.rig.normX * (bounds.maxX - bounds.minX);
    }
    const centerY = bounds.minY + simState.rig.normY * (bounds.maxY - bounds.minY);
    return {
      centerX,
      centerY,
      radius: bounds.radius,
      hitRadius: bounds.radius + 28,
      compact: bounds.compact,
      bounds,
    };
  }

  function drawChannelBoundaries(width, height) {
    const bounds = getChannelBounds(width, height);
    const { channelLeft, channelRight, channelTop, channelBottom } = bounds;
    if (selectedLevel === 2) {
      const port = getLaneBounds(bounds, "port");
      const starboard = getLaneBounds(bounds, "starboard");
      const activeLane = simState.rig.lane || "port";
      const feedback = simState.rig.laneSwitchFeedbackRemaining > 0
        ? 0.12 * (simState.rig.laneSwitchFeedbackRemaining / 0.65)
        : 0;

      context.save();
      context.fillStyle = activeLane === "port" ? `rgba(116, 232, 245, ${0.09 + feedback})` : "rgba(116, 232, 245, 0.035)";
      context.fillRect(channelLeft, channelTop, port.laneRight - channelLeft, channelBottom - channelTop);
      context.fillStyle = activeLane === "starboard" ? `rgba(79, 209, 197, ${0.10 + feedback})` : "rgba(79, 209, 197, 0.035)";
      context.fillRect(starboard.laneLeft, channelTop, channelRight - starboard.laneLeft, channelBottom - channelTop);

      context.lineWidth = 1;
      context.strokeStyle = "rgba(116, 232, 245, 0.12)";
      for (let index = 0; index < 4; index += 1) {
        const y = channelTop + 62 + index * 68;
        context.beginPath();
        context.moveTo(channelLeft + 22, y);
        context.lineTo(channelLeft + 46, y - 7);
        context.lineTo(channelLeft + 70, y + 4);
        context.lineTo(port.laneRight - 22, y - 2);
        context.stroke();
      }
      context.strokeStyle = "rgba(79, 209, 197, 0.14)";
      for (let index = 0; index < 4; index += 1) {
        const y = channelTop + 62 + index * 68;
        context.beginPath();
        context.moveTo(starboard.laneLeft + 18, y);
        context.bezierCurveTo(starboard.laneLeft + 46, y - 12, starboard.laneLeft + 68, y + 12, starboard.laneLeft + 96, y);
        context.stroke();
      }

      context.strokeStyle = "rgba(116, 232, 245, 0.34)";
      context.lineWidth = 1.5;
      context.setLineDash([6, 6]);
      context.beginPath();
      context.moveTo(channelLeft, channelTop);
      context.lineTo(channelLeft, channelBottom);
      context.moveTo(channelRight, channelTop);
      context.lineTo(channelRight, channelBottom);
      context.moveTo(port.laneRight, channelTop);
      context.lineTo(port.laneRight, channelBottom);
      context.moveTo(starboard.laneLeft, channelTop);
      context.lineTo(starboard.laneLeft, channelBottom);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = "rgba(223, 246, 251, 0.45)";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(port.dividerX, channelTop);
      context.lineTo(port.dividerX, channelBottom);
      context.stroke();

      const labelY = channelTop + 6;
      const drawLaneLabel = (lane, label) => {
        const selected = activeLane === lane;
        const laneBounds = getLaneBounds(bounds, lane);
        const labelWidth = Math.min(112, laneBounds.laneRight - laneBounds.laneLeft - 12);
        const labelX = (laneBounds.laneLeft + laneBounds.laneRight - labelWidth) / 2;
        roundedRectPath(labelX, labelY, labelWidth, 22, 8);
        context.fillStyle = selected ? "rgba(6, 19, 28, 0.86)" : "rgba(6, 19, 28, 0.62)";
        context.fill();
        context.strokeStyle = selected
          ? lane === "port" ? "rgba(116, 232, 245, 0.92)" : "rgba(79, 209, 197, 0.92)"
          : "rgba(223, 246, 251, 0.22)";
        context.lineWidth = selected ? 1.6 : 1;
        context.stroke();
        drawText(`${label}${selected ? " · ACTIVE" : ""}`, labelX + labelWidth / 2, labelY + 11,
          `700 ${bounds.compact ? "8px" : "9px"} Consolas, monospace`, selected ? "#dff6fb" : "#98b4bf");
      };
      drawLaneLabel("port", "PORT");
      drawLaneLabel("starboard", "STARBOARD");
      if (simState.rig.laneSwitchBlockedRemaining > 0 && simState.rig.laneSwitchBlockedLane) {
        const blockedLane = simState.rig.laneSwitchBlockedLane;
        const laneBounds = getLaneBounds(bounds, blockedLane);
        const labelWidth = Math.min(112, laneBounds.laneRight - laneBounds.laneLeft - 12);
        const labelX = (laneBounds.laneLeft + laneBounds.laneRight - labelWidth) / 2;
        roundedRectPath(labelX, labelY, labelWidth, 22, 8);
        context.fillStyle = "rgba(61, 37, 20, 0.94)";
        context.fill();
        context.strokeStyle = "rgba(245, 166, 91, 0.95)";
        context.lineWidth = 1.8;
        context.stroke();
        drawText(`${blockedLane === "port" ? "PORT" : "STBD"} Â· BLOCKED`, labelX + labelWidth / 2, labelY + 11,
          `700 ${bounds.compact ? "8px" : "9px"} Consolas, monospace`, "#f5a65b");
      }
      context.restore();
      return;
    }

    context.save();
    context.strokeStyle = "rgba(116, 232, 245, 0.18)";
    context.lineWidth = 1.5;
    context.setLineDash([6, 6]);
    context.beginPath();
    context.moveTo(channelLeft, channelTop);
    context.lineTo(channelLeft, channelBottom);
    context.moveTo(channelRight, channelTop);
    context.lineTo(channelRight, channelBottom);
    context.stroke();
    context.restore();
  }

  function getObjectiveTargetPosition(target, bounds) {
    const lane = getLaneBounds(bounds, target.lane);
    return {
      x: lane.minX + target.normX * (lane.maxX - lane.minX),
      y: bounds.minY + target.normY * (bounds.maxY - bounds.minY),
    };
  }

  function drawLevel2Targets(width, height) {
    if (selectedLevel !== 2) return;
    const bounds = getChannelBounds(width, height);
    const cardY = bounds.channelTop + 34;
    const cardH = 24;

    simState.objectives.targets.forEach((target) => {
      const lane = getLaneBounds(bounds, target.lane);
      const x = lane.laneLeft + 7;
      const cardW = lane.laneRight - lane.laneLeft - 14;
      const complete = target.progressSeconds >= target.requiredSeconds;
      const switching = simState.rig.laneSwitchRemaining > 0 &&
        (target.lane === simState.rig.lane || target.lane === simState.rig.laneFrom);
      const batteryKey = target.lane === "port" ? "primary" : "secondary";
      const lowPower = simState.batteries[batteryKey] <= LOW_BATTERY_THRESHOLD;
      const interrupted = target.active && !simState.commutator.dcFlowing;
      const color = complete
        ? "#4fd1c5"
        : switching
          ? "#f5a65b"
          : interrupted
            ? "#ff8a65"
            : target.active && lowPower
              ? "#f5a65b"
              : target.active ? "#74e8f5" : "#98b4bf";
      const stateLabel = complete
        ? "COMPLETE"
        : switching
          ? "SWITCHING"
          : interrupted
            ? "DC LOST"
            : target.active && lowPower
              ? "LOW POWER"
              : target.active
                ? "CHARGING"
                : "SEEKING";
      const statusFill = complete
        ? "rgba(79, 209, 197, 0.17)"
        : switching
          ? "rgba(245, 166, 91, 0.16)"
          : interrupted
            ? "rgba(255, 138, 101, 0.16)"
            : lowPower && target.active
              ? "rgba(245, 166, 91, 0.16)"
              : target.active ? "rgba(116, 232, 245, 0.13)" : "rgba(6, 19, 28, 0.72)";
      const displayLabel = target.label === "STARBOARD" ? "STBD" : target.label;

      roundedRectPath(x, cardY, cardW, cardH, 6);
      context.fillStyle = statusFill;
      context.fill();
      context.strokeStyle = complete
        ? "rgba(79, 209, 197, 0.85)"
        : switching ? "rgba(245, 166, 91, 0.85)" : target.active ? color : "rgba(223, 246, 251, 0.27)";
      context.lineWidth = target.active || complete || switching ? 1.4 : 1;
      context.stroke();
      const progressLabel = `${Math.min(target.progressSeconds, target.requiredSeconds).toFixed(1)}/${target.requiredSeconds}s`;
      drawText(`${displayLabel} ${progressLabel} ${stateLabel}`, x + 6, cardY + 8, `700 ${bounds.compact ? "7px" : "8px"} Consolas, monospace`, color, "left");

      const progressX = x + 6;
      const progressY = cardY + 15;
      const progressW = cardW - 12;
      roundedRectPath(progressX, progressY, progressW, 4, 2);
      context.fillStyle = "rgba(223, 246, 251, 0.16)";
      context.fill();
      const ratio = Math.max(0, Math.min(1, target.progressSeconds / target.requiredSeconds));
      if (ratio > 0) {
        roundedRectPath(progressX, progressY, Math.max(3, progressW * ratio), 4, 2);
        context.fillStyle = color;
        context.fill();
      }

      const position = getObjectiveTargetPosition(target, bounds);
      const markerRadius = Math.max(13, Math.min(19, bounds.radius * 0.4));
      context.save();
      context.beginPath();
      context.arc(position.x, position.y, markerRadius, 0, Math.PI * 2);
      context.fillStyle = complete
        ? "rgba(79, 209, 197, 0.22)"
        : target.active
          ? interrupted ? "rgba(255, 138, 101, 0.18)" : lowPower ? "rgba(245, 166, 91, 0.18)" : "rgba(116, 232, 245, 0.18)"
          : "rgba(6, 19, 28, 0.72)";
      context.fill();
      context.strokeStyle = color;
      context.lineWidth = complete || target.active ? 2.5 : 1.4;
      context.setLineDash(complete ? [] : [4, 3]);
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.arc(position.x, position.y, markerRadius * 0.45, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
      drawText(complete ? "✓" : displayLabel === "PORT" ? "P" : "S", position.x, position.y, "700 10px Consolas, monospace", "#061620");
      context.restore();
    });
  }

  function getIcebergScreenPosition(iceberg, bounds) {
    let x;
    if (selectedLevel === 2 && iceberg.lane) {
      const laneBounds = getLaneBounds(bounds, iceberg.lane);
      x = laneBounds.laneLeft + 14 + iceberg.normX * Math.max(1, laneBounds.laneRight - laneBounds.laneLeft - 28);
    } else {
      x = bounds.channelLeft + 26 + iceberg.normX * Math.max(1, bounds.channelRight - bounds.channelLeft - 52);
    }
    const y = bounds.channelTop + iceberg.normY * Math.max(1, bounds.channelBottom - bounds.channelTop);
    const radius = Math.min(bounds.channelRight - bounds.channelLeft, bounds.channelBottom - bounds.channelTop) * iceberg.radiusNorm;
    return { x, y, radius };
  }

  function getRigHorizontalMetrics(bounds) {
    const rig = simState.rig;
    const fromBounds = getLaneBounds(bounds, rig.laneFrom || rig.lane || "port");
    const toBounds = getLaneBounds(bounds, rig.lane || "port");
    const blend = selectedLevel === 2
      ? Math.max(0, Math.min(1, 1 - rig.laneSwitchRemaining / LANE_SWITCH_DURATION))
      : 0;
    const minX = fromBounds.minX + (toBounds.minX - fromBounds.minX) * blend;
    const span = (fromBounds.maxX - fromBounds.minX) +
      ((toBounds.maxX - toBounds.minX) - (fromBounds.maxX - fromBounds.minX)) * blend;
    return { minX, span };
  }

  function rigNormXAtScreenX(screenX, bounds) {
    const { minX, span } = getRigHorizontalMetrics(bounds);
    return span > 0 ? Math.max(0, Math.min(1, (screenX - minX) / span)) : simState.rig.normX;
  }

  function resolveLevel2IcebergImpact(position, dx, dy, hitDistance, newContact) {
    const rig = simState.rig;
    const rect = canvas.getBoundingClientRect();
    const bounds = getChannelBounds(rect.width, rect.height);
    const rigGeometry = getRigGeometry(rect.width, rect.height);
    const horizontal = getRigHorizontalMetrics(bounds);
    const minX = horizontal.minX;
    const maxX = horizontal.minX + horizontal.span;
    const minY = bounds.minY;
    const maxY = bounds.maxY;
    const separation = hitDistance + 2;
    let correctedX = rigGeometry.centerX;
    let correctedY = rigGeometry.centerY;
    let nearestValidDistance = Infinity;
    let greatestFallbackSeparation = -1;
    let fallbackDistance = Infinity;

    // Search for the nearest non-overlapping point that stays inside the lane.
    // If the obstacle fills the available space, choose the point that opens
    // the largest escape gap so the rig can slide clear on the next frame.
    for (let index = 0; index < 32; index += 1) {
      const angle = (index / 32) * Math.PI * 2;
      const candidateX = Math.max(minX, Math.min(maxX, position.x + Math.cos(angle) * separation));
      const candidateY = Math.max(minY, Math.min(maxY, position.y + Math.sin(angle) * separation));
      const candidateSeparation = Math.hypot(candidateX - position.x, candidateY - position.y);
      const movementDistance = Math.hypot(candidateX - rigGeometry.centerX, candidateY - rigGeometry.centerY);
      if (candidateSeparation >= separation - 0.5 && movementDistance < nearestValidDistance) {
        correctedX = candidateX;
        correctedY = candidateY;
        nearestValidDistance = movementDistance;
      }
      if (candidateSeparation > greatestFallbackSeparation ||
        (candidateSeparation === greatestFallbackSeparation && movementDistance < fallbackDistance)) {
        greatestFallbackSeparation = candidateSeparation;
        fallbackDistance = movementDistance;
        if (nearestValidDistance === Infinity) {
          correctedX = candidateX;
          correctedY = candidateY;
        }
      }
    }

    let normalX = correctedX - rigGeometry.centerX;
    let normalY = correctedY - rigGeometry.centerY;
    const correctionLength = Math.hypot(normalX, normalY);
    if (correctionLength > 0.001) {
      normalX /= correctionLength;
      normalY /= correctionLength;
    } else {
      const distance = Math.hypot(dx, dy);
      normalX = distance > 0.001 ? dx / distance : 0;
      normalY = distance > 0.001 ? dy / distance : -1;
      if (distance <= 0.001 && Math.hypot(rig.vx, rig.vy) > 0.001) {
        const speed = Math.hypot(rig.vx, rig.vy);
        normalX = -rig.vx / speed;
        normalY = -rig.vy / speed;
      }
    }

    rig.normX = rigNormXAtScreenX(correctedX, bounds);
    rig.normY = (correctedY - minY) / Math.max(1, maxY - minY);

    if (newContact) {
      rig.vx = 0;
      rig.vy = 0;
      if (simState.batteries.dashRemaining > 0) {
        simState.batteries.dashRemaining = 0;
        simState.batteries.dashBank = null;
      }
      const { span } = getRigHorizontalMetrics(bounds);
      const verticalSpan = Math.max(1, bounds.maxY - bounds.minY);
      rig.knockbackVX = normalX * ICEBERG_KNOCKBACK_SPEED / Math.max(1, span);
      rig.knockbackVY = normalY * ICEBERG_KNOCKBACK_SPEED / verticalSpan;
      rig.knockbackRemaining = 0.34;
    } else {
      const { span } = getRigHorizontalMetrics(bounds);
      const verticalSpan = Math.max(1, bounds.maxY - bounds.minY);
      let velocityX = (rig.vx + rig.knockbackVX) * Math.max(1, span);
      let velocityY = (rig.vy + rig.knockbackVY) * verticalSpan;
      const inwardSpeed = velocityX * normalX + velocityY * normalY;
      if (inwardSpeed < 0) {
        velocityX -= inwardSpeed * normalX;
        velocityY -= inwardSpeed * normalY;
        rig.vx = velocityX / Math.max(1, span) - rig.knockbackVX;
        rig.vy = velocityY / verticalSpan - rig.knockbackVY;
      }
    }
    rig.speedRatio = Math.min(1, Math.hypot(rig.vx + rig.knockbackVX, rig.vy + rig.knockbackVY) / DASH_PEAK_SPEED);
  }

  function drawIcebergHazards(width, height) {
    const bounds = getChannelBounds(width, height);
    simState.icebergs.items.forEach((iceberg) => {
      const { x, y, radius } = getIcebergScreenPosition(iceberg, bounds);
      if (iceberg.warningRemaining > 0) {
        const pulse = 0.55 + 0.45 * Math.sin(elapsedTime * 12);
        const warnY = bounds.channelTop + (selectedLevel === 2 ? 94 : 14);
        context.save();
        context.setLineDash([4, 5]);
        context.strokeStyle = `rgba(245, 166, 91, ${0.28 * pulse})`;
        context.lineWidth = 1.2;
        context.beginPath();
        context.moveTo(x, warnY + 10);
        context.lineTo(x, bounds.channelBottom);
        context.stroke();
        context.setLineDash([]);

        context.beginPath();
        context.moveTo(x, warnY - 9);
        context.lineTo(x + 9, warnY + 7);
        context.lineTo(x - 9, warnY + 7);
        context.closePath();
        context.fillStyle = `rgba(245, 166, 91, ${0.75 * pulse})`;
        context.fill();
        drawText("!", x, warnY + 2, "700 10px Consolas, monospace", "#061620");
        if (selectedLevel === 2) {
          const lane = getLaneBounds(bounds, iceberg.lane);
          const bannerW = Math.min(140, lane.laneRight - lane.laneLeft - 10);
          const bannerX = Math.max(lane.laneLeft + 5, Math.min(x - bannerW / 2, lane.laneRight - bannerW - 5));
          roundedRectPath(bannerX, bounds.channelTop + 60, bannerW, 18, 5);
          context.fillStyle = `rgba(66, 39, 19, ${0.7 + 0.2 * pulse})`;
          context.fill();
          context.strokeStyle = "rgba(245, 166, 91, 0.95)";
          context.lineWidth = 1;
          context.stroke();
          const laneLabel = iceberg.lane === "port" ? "PORT" : "STARBOARD";
          drawText(`CALVING: ${laneLabel}`, bannerX + bannerW / 2, bounds.channelTop + 69, "700 7px Consolas, monospace", "#ffd19a");
        }
        context.restore();
        return;
      }

      context.save();
      context.translate(x, y);
      context.rotate(iceberg.rotation);
      context.beginPath();
      iceberg.vertices.forEach((scale, idx) => {
        const angle = (idx / iceberg.vertices.length) * Math.PI * 2;
        const px = Math.cos(angle) * radius * scale;
        const py = Math.sin(angle) * radius * scale;
        if (idx === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.closePath();
      context.fillStyle = "rgba(218, 244, 252, 0.28)";
      context.fill();
      context.strokeStyle = "#9bf1fa";
      context.lineWidth = 1.6;
      context.stroke();
      context.restore();
    });
  }

  function drawCommutatorRig(width, height) {
    const { centerX, centerY, radius, hitRadius, compact, bounds } = getRigGeometry(width, height);
    const { brushPolarity, dcFlowing } = simState.commutator;
    const leftIsPositive = brushPolarity === -1;
    const rightIsPositive = brushPolarity === 1;
    const leftColor = leftIsPositive ? "#74e8f5" : "#f5a65b";
    const rightColor = rightIsPositive ? "#74e8f5" : "#f5a65b";
    const wireColor = dcFlowing ? "#74e8f5" : "#ff8a65";

    // Draw dash wake trail behind the rig
    if (!reduceMotion && simState.rig.trail.length > 0) {
      simState.rig.trail.forEach((point, index) => {
        let tx;
        if (selectedLevel === 2) {
          const trailLane = getLaneBounds(bounds, point.lane || "port");
          tx = trailLane.minX + point.normX * (trailLane.maxX - trailLane.minX);
        } else {
          tx = bounds.minX + point.normX * (bounds.maxX - bounds.minX);
        }
        const ty = bounds.minY + point.normY * (bounds.maxY - bounds.minY);
        const alpha = ((index + 1) / (simState.rig.trail.length + 1)) * 0.28;
        context.beginPath();
        context.arc(tx, ty, radius * (0.72 + index * 0.04), 0, Math.PI * 2);
        context.strokeStyle = `rgba(116, 232, 245, ${alpha})`;
        context.lineWidth = 2;
        context.stroke();
      });
    }

    // Register a circular hit area so corners around the rig remain available for movement.
    hitAreas.push({
      action: "flip-brushes",
      shape: "circle",
      centerX,
      centerY,
      radius: hitRadius,
    });

    context.save();
    context.translate(centerX, centerY);

    // DC bus leads extending from left and right brushes
    const leadLength = compact ? 22 : 34;
    context.save();
    context.strokeStyle = wireColor;
    context.lineWidth = 3;
    if (dcFlowing && !reduceMotion) {
      context.setLineDash([8, 6]);
      context.lineDashOffset = -simState.simulationTime * 42;
    }
    context.beginPath();
    context.moveTo(-(radius + 22), 0);
    context.lineTo(-(radius + 22 + leadLength), 0);
    context.moveTo(radius + 22, 0);
    context.lineTo(radius + 22 + leadLength, 0);
    context.stroke();
    context.restore();

    // Outer rig housing ring
    context.beginPath();
    context.arc(0, 0, radius + 16, 0, Math.PI * 2);
    context.strokeStyle = dcFlowing ? "rgba(116, 232, 245, 0.34)" : "rgba(255, 138, 101, 0.58)";
    context.lineWidth = 2;
    context.stroke();

    if (selectedLevel === 2 && simState.icebergs.invulnerableRemaining > 0) {
      const shieldPulse = 0.55 + Math.sin(simState.simulationTime * 18) * 0.2;
      context.beginPath();
      context.arc(0, 0, radius + 31, 0, Math.PI * 2);
      context.strokeStyle = `rgba(245, 166, 91, ${shieldPulse})`;
      context.lineWidth = 2.5;
      context.stroke();
    }

    if (simState.commutator.flipFeedbackRemaining > 0) {
      const alpha = simState.commutator.flipFeedbackRemaining / BRUSH_FLIP_FEEDBACK_DURATION;
      context.beginPath();
      context.arc(0, 0, radius + 25, 0, Math.PI * 2);
      context.strokeStyle = `rgba(116, 232, 245, ${0.8 * alpha})`;
      context.lineWidth = 3;
      context.stroke();
    }

    // Rotating split-ring commutator + armature
    context.save();
    context.rotate(simState.rotorAngle);

    const gap = 0.14;
    // Positive (+) split-ring half (centered at angle 0 in local rotor space)
    context.beginPath();
    context.arc(0, 0, radius, -Math.PI / 2 + gap, Math.PI / 2 - gap);
    context.strokeStyle = "#74e8f5";
    context.lineWidth = compact ? 10 : 12;
    context.stroke();

    // Negative (-) split-ring half (centered at angle PI in local rotor space)
    context.beginPath();
    context.arc(0, 0, radius, Math.PI / 2 + gap, (Math.PI * 3) / 2 - gap);
    context.strokeStyle = "#f5a65b";
    context.lineWidth = compact ? 10 : 12;
    context.stroke();

    // Rotor spokes
    context.lineWidth = 3;
    context.strokeStyle = "rgba(116, 232, 245, 0.55)";
    context.beginPath();
    context.moveTo(14, 0);
    context.lineTo(radius - 10, 0);
    context.stroke();

    context.strokeStyle = "rgba(245, 166, 91, 0.55)";
    context.beginPath();
    context.moveTo(-14, 0);
    context.lineTo(-(radius - 10), 0);
    context.stroke();

    // Rotor polarity markers
    drawText("+", radius * 0.58, 0, "700 13px Consolas, monospace", "#74e8f5");
    drawText("-", -radius * 0.58, 0, "700 14px Consolas, monospace", "#f5a65b");

    // Center hub
    context.beginPath();
    context.arc(0, 0, 15, 0, Math.PI * 2);
    context.fillStyle = "#102b3a";
    context.fill();
    context.strokeStyle = dcFlowing ? "#74e8f5" : "#ff8a65";
    context.lineWidth = 2;
    context.stroke();
    context.restore();

    // Stationary Brush Contacts (Left & Right)
    const brushW = 14;
    const brushH = 30;
    // Left brush
    roundedRectPath(-(radius + brushW + 6), -brushH / 2, brushW, brushH, 4);
    context.fillStyle = leftColor;
    context.fill();
    context.strokeStyle = dcFlowing ? "#f2f9fb" : "#ff8a65";
    context.lineWidth = 1.5;
    context.stroke();
    drawText(leftIsPositive ? "+" : "-", -(radius + brushW + 20), 0, "700 13px Consolas, monospace", leftColor);

    // Right brush
    roundedRectPath(radius + 6, -brushH / 2, brushW, brushH, 4);
    context.fillStyle = rightColor;
    context.fill();
    context.strokeStyle = dcFlowing ? "#f2f9fb" : "#ff8a65";
    context.lineWidth = 1.5;
    context.stroke();
    drawText(rightIsPositive ? "+" : "-", radius + brushW + 20, 0, "700 13px Consolas, monospace", rightColor);

    context.restore();
  }

  function drawDcStatusIndicator(width, compact) {
    const { dcFlowing } = simState.commutator;
    const pillW = compact ? Math.min(264, width - 32) : 310;
    const pillH = 30;
    const pillX = (width - pillW) / 2;
    const pillY = compact ? 52 : 54;

    roundedRectPath(pillX, pillY, pillW, pillH, pillH / 2);
    context.fillStyle = dcFlowing ? "rgba(116, 232, 245, 0.14)" : "rgba(255, 138, 101, 0.18)";
    context.fill();
    context.strokeStyle = dcFlowing ? "rgba(116, 232, 245, 0.68)" : "rgba(255, 138, 101, 0.85)";
    context.lineWidth = 1.2;
    context.stroke();

    context.beginPath();
    context.arc(pillX + 18, pillY + pillH / 2, 4.5, 0, Math.PI * 2);
    context.fillStyle = dcFlowing ? "#74e8f5" : "#ff8a65";
    context.fill();

    const label = dcFlowing ? "DC OUTPUT: FLOWING" : "DC INTERRUPTED — FLIP BRUSHES";
    drawText(
      label,
      width / 2 + 6,
      pillY + pillH / 2,
      `700 ${compact ? "10px" : "11px"} Consolas, monospace`,
      dcFlowing ? "#74e8f5" : "#ffad91"
    );
  }

  function drawBatteryGauge(label, bankKey, level, x, y, width, height, compact) {
    const { activeBank, dashBank, dashRemaining, lowWarningTime } = simState.batteries;
    const isActive = activeBank === bankKey;
    const isDashing = dashRemaining > 0 && dashBank === bankKey;
    const isLow = level <= LOW_BATTERY_THRESHOLD;
    const clamped = Math.max(0, Math.min(100, level));
    const fillRatio = clamped / 100;

    hitAreas.push({ action: `select-${bankKey}`, x, y, width, height });

    roundedRectPath(x, y, width, height, 10);
    context.fillStyle = isDashing
      ? "rgba(116, 232, 245, 0.16)"
      : isLow
        ? "rgba(255, 138, 101, 0.12)"
        : "rgba(10, 26, 36, 0.84)";
    context.fill();
    context.strokeStyle = isLow
      ? "#ff8a65"
      : isActive
        ? "#74e8f5"
        : "rgba(116, 232, 245, 0.28)";
    context.lineWidth = isActive ? 1.6 : 1;
    context.stroke();

    const pad = compact ? 8 : 10;
    const headerY = y + (compact ? 11 : 14);
    drawText(
      label,
      x + pad,
      headerY,
      `700 ${compact ? "9px" : "10px"} Consolas, monospace`,
      isActive ? "#74e8f5" : "#98b4bf",
      "left"
    );

    drawText(
      isLow ? `LOW ${Math.round(clamped)}%` : `${Math.round(clamped)}%`,
      x + width - pad,
      headerY,
      `700 10px Consolas, monospace`,
      isLow ? "#ffad91" : "#f2f9fb",
      "right"
    );

    const barX = x + pad;
    const barY = y + (compact ? 22 : 27);
    const barW = width - pad * 2;
    const barH = compact ? 8 : 10;
    roundedRectPath(barX, barY, barW, barH, 4);
    context.fillStyle = "rgba(223, 246, 251, 0.12)";
    context.fill();

    if (fillRatio > 0) {
      roundedRectPath(barX, barY, Math.max(4, barW * fillRatio), barH, 4);
      context.fillStyle = isLow ? "#ff8a65" : isDashing ? "#9bf1fa" : "#4fd1c5";
      context.fill();
    }

    const feedback = lowWarningTime > 0 && isLow
      ? "LOW BATTERY - RECOVER"
      : isLow
        ? "LOW - RECHARGE"
        : isDashing
          ? "DASH DRAIN"
          : simState.commutator.dcFlowing && clamped < 100
            ? "RECOVERING"
            : isActive ? "SELECTED" : "STANDBY";
    drawText(
      feedback,
      x + pad,
      y + height - (compact ? 3 : 8),
      `${compact ? "7px" : "8px"} Consolas, monospace`,
      isLow && lowWarningTime > 0 ? "#ffad91" : isLow ? "#ff8a65" : "#7794a0",
      "left"
    );
  }

  function drawDualBatteries(width, compact) {
    const { primary, secondary } = simState.batteries;
    if (width < 560) {
      const gap = 8;
      const gaugeW = (width - 28 - gap) / 2;
      const gaugeH = 43;
      const y = 88;
      drawBatteryGauge("CELL A", "primary", primary, 14, y, gaugeW, gaugeH, true);
      drawBatteryGauge("CELL B", "secondary", secondary, 14 + gaugeW + gap, y, gaugeW, gaugeH, true);
    } else {
      const gaugeW = 152;
      const gaugeH = 54;
      const y = 96;
      drawBatteryGauge("CELL A · PORT", "primary", primary, 22, y, gaugeW, gaugeH, false);
      drawBatteryGauge("CELL B · STBD", "secondary", secondary, width - gaugeW - 22, y, gaugeW, gaugeH, false);
    }
  }

  function drawObjectiveProgress(compact) {
    const laneLabel = simState.rig.lane === "starboard" ? "STARBOARD" : "PORT";
    const streak = simState.commutator.alignmentStreakTime.toFixed(1);
    const relay = simState.objectives.targets[0];
    const relayProgress = `${Math.min(relay.progressSeconds, relay.requiredSeconds).toFixed(1)}/${relay.requiredSeconds}s`;
    const text = selectedLevel === 2
      ? compact ? `${laneLabel} · DC ${streak}s` : `${laneLabel} LANE  ·  DC STREAK ${streak}s`
      : compact ? `RELAY ${relayProgress} · DC ${streak}s` : `RELAY ${relayProgress}  ·  DC STREAK ${streak}s`;
    drawText(
      text,
      22,
      43,
      `${compact ? "8px" : "9px"} Consolas, monospace`,
      simState.commutator.dcFlowing ? "#74e8f5" : "#ffad91",
      "left"
    );
  }

  function drawTutorialGuide(width, height, compact) {
    const tutorial = simState.tutorial;
    if (!tutorial.active && tutorial.completionRemaining <= 0) return;

    const stepIndex = tutorial.active ? tutorial.stepIndex : TUTORIAL_STEPS.length - 1;
    const step = TUTORIAL_STEPS[stepIndex];
    const x = compact ? 12 : 22;
    const panelWidth = Math.min(compact ? width - 24 : 390, width - x * 2);
    const titleFontSize = width < 360 ? 8 : compact ? 9 : 10;
    const titleFont = `700 ${titleFontSize}px Consolas, monospace`;
    const lines = tutorial.active ? step.lines : ["You have learned the rig controls. Keep both cells charged", "and watch for amber iceberg warnings in the channel."];
    const bodyFontSize = compact ? 8 : 10;
    const bodyFont = `${bodyFontSize}px 'Segoe UI', system-ui, sans-serif`;
    const wrappedLines = wrapCanvasLines(lines, panelWidth - 24, bodyFont);
    const lineGap = compact ? 10 : 14;
    const panelHeight = Math.max(82, 39 + Math.max(0, wrappedLines.length - 1) * lineGap + bodyFontSize / 2 + 12);
    const y = height - 108 - panelHeight;
    roundedRectPath(x, y, panelWidth, panelHeight, 10);
    context.fillStyle = "rgba(6, 19, 28, 0.92)";
    context.fill();
    context.strokeStyle = tutorial.active ? "rgba(116, 232, 245, 0.7)" : "rgba(79, 209, 197, 0.75)";
    context.lineWidth = 1.2;
    context.stroke();

    const title = tutorial.active
      ? `TRAINING ${stepIndex + 1}/${TUTORIAL_STEPS.length} · ${Math.round(getTutorialProgressRatio(tutorial) * 100)}% · ${step.title}`
      : "TUTORIAL COMPLETE   ·   ICEBERG HAZARDS ACTIVE";
    drawText(title, x + 12, y + 17, titleFont, "#74e8f5", "left");

    wrappedLines.forEach((line, index) => {
      drawText(line, x + 12, y + 39 + index * lineGap, bodyFont, "#dff6fb", "left");
    });

    const gap = 4;
    const segmentWidth = (panelWidth - 24 - gap * (TUTORIAL_STEPS.length - 1)) / TUTORIAL_STEPS.length;
    const stepRatio = getTutorialStepRatio(tutorial);
    for (let index = 0; index < TUTORIAL_STEPS.length; index += 1) {
      roundedRectPath(x + 12 + index * (segmentWidth + gap), y + panelHeight - 8, segmentWidth, 3, 1.5);
      context.fillStyle = index < stepIndex ? "#74e8f5" : "rgba(223, 246, 251, 0.2)";
      context.fill();
      if (tutorial.active && index === stepIndex && stepRatio > 0) {
        roundedRectPath(x + 12 + index * (segmentWidth + gap), y + panelHeight - 8, segmentWidth * stepRatio, 3, 1.5);
        context.fillStyle = "#74e8f5";
        context.fill();
      }
    }
  }

  function wrapCanvasLines(lines, maxWidth, font) {
    context.font = font;
    return lines.flatMap((line) => {
      const wrapped = [];
      let current = "";
      line.split(/\s+/).forEach((word) => {
        const candidate = current ? `${current} ${word}` : word;
        if (current && context.measureText(candidate).width > maxWidth) {
          wrapped.push(current);
          current = word;
        } else {
          current = candidate;
        }
      });
      if (current) wrapped.push(current);
      return wrapped;
    });
  }

  function getTutorialStepRatio(tutorial) {
    if (!tutorial.active) return 1;
    switch (tutorial.stepIndex) {
      case 0: return Math.min(1, tutorial.moveDistance / 0.09);
      case 1: return Math.min(1, tutorial.stepElapsed / 1.4);
      case 2: return simState.commutator.flipCount > tutorial.flipBaseline ? 1 : 0;
      case 3: return tutorial.sawInterrupt ? Math.min(1, tutorial.alignmentObservedTime / 0.6) : 0;
      case 4: return simState.batteries.activeBank === "secondary"
        ? Math.min(1, Math.max(0, simState.batteries.secondary - tutorial.batteryBaseline) / 1.5)
        : 0;
      case 5: return simState.batteries.dashCount > tutorial.dashBaseline ? 1 : 0;
      case 6: return Math.min(1, tutorial.hazardsPassed);
      default: return 0;
    }
  }

  function getTutorialProgressRatio(tutorial) {
    if (!tutorial.active) return 1;
    return Math.min(1, (tutorial.stepIndex + getTutorialStepRatio(tutorial)) / TUTORIAL_STEPS.length);
  }

  function drawEngineOverlay(width, height) {
    const compact = width < 440;
    if (state !== STATES.PLAYING) {
      drawText("FJORD COMMUTATOR  //  G1538", 22, 26, `${compact ? "10px" : "12px"} Consolas, monospace`, "#74e8f5", "left");
    }

    if (state === STATES.PLAYING) {
      drawText(`LVL ${selectedLevel} · ${LEVELS[selectedLevel].name}`, 22, 26, `${compact ? "10px" : "11px"} Consolas, monospace`, "#74e8f5", "left");
      drawObjectiveProgress(compact);
      drawButton("PAUSE Ⅱ", "pause", width - 106, 12, 84, 32, false);
      drawDcStatusIndicator(width, compact);
      drawDualBatteries(width, compact);
      drawChannelBoundaries(width, height);
      drawLevel2Targets(width, height);
      drawIcebergHazards(width, height);
      drawCommutatorRig(width, height);

      const activeCharge = simState.batteries[simState.batteries.activeBank];
      const canDash = simState.batteries.dashRemaining === 0 && activeCharge >= DASH_COST;
      const dashLabel = simState.batteries.dashRemaining > 0
        ? "DASHING · DRAIN"
        : canDash
          ? `DASH READY · -${DASH_COST}%`
          : `DASH NEEDS ${DASH_COST}%`;

      if (compact) {
        const btnW = (width - 36) / 2;
        drawButton("FLIP BRUSHES", "flip-brushes", 14, height - 96, btnW, 34, !simState.commutator.dcFlowing);
        drawButton(dashLabel, "dash", 14 + btnW + 8, height - 96, btnW, 34, canDash);
      } else {
        drawButton("FLIP BRUSHES", "flip-brushes", width / 2 - 174, height - 96, 166, 34, !simState.commutator.dcFlowing);
        drawButton(dashLabel, "dash", width / 2 + 8, height - 96, 166, 34, canDash);
      }

      drawButton("RETURN TO MENU", "menu", compact ? 14 : 22, height - 54, compact ? 126 : 136, 30, false);
      const controls = selectedLevel === 2
        ? compact
          ? "WASD/ARROWS · MOVE  |  TAB · LANE  |  F · FLIP  |  E · DASH"
          : "WASD / ARROWS · MOVE   |   TAB · SWITCH LANE   |   F · FLIP BRUSHES   |   SHIFT / E · DASH   |   SPACE · PAUSE"
        : compact
          ? "WASD/ARROWS · MOVE  |  F · FLIP  |  SHIFT · DASH"
          : "WASD / ARROWS · MOVE   |   F · FLIP BRUSHES   |   SHIFT / E · DASH   |   SPACE · PAUSE";
      drawText(
        controls,
        width / 2,
        height - 14,
        `${compact ? "9px" : "10px"} Consolas, monospace`,
        "#7794a0"
      );
      drawTutorialGuide(width, height, compact);
      return;
    }

    if (state === STATES.PAUSED) {
      context.fillStyle = "rgba(6, 16, 24, 0.74)";
      context.fillRect(0, 0, width, height);
      drawText("PAUSED", width / 2, height * 0.34, "700 32px 'Segoe UI', system-ui, sans-serif", "#f2f9fb");
      drawText(
        `SIMULATION FROZEN AT ${simState.simulationTime.toFixed(1)}s`,
        width / 2,
        height * 0.43,
        "12px Consolas, monospace",
        "#98b4bf"
      );
      drawButton("RESUME", "resume", width / 2 - 84, height * 0.52, 168, 40, true);
      drawButton("RETURN TO MENU", "menu", width / 2 - 84, height * 0.52 + 52, 168, 38, false);
      return;
    }

    if (state === STATES.LEVEL_COMPLETE) {
      context.fillStyle = "rgba(6, 16, 24, 0.76)";
      context.fillRect(0, 0, width, height);
      drawText("OBJECTIVE SECURED", width / 2, height * 0.31, "700 28px 'Segoe UI', system-ui, sans-serif", "#74e8f5");
      drawText(
        selectedLevel === 1 ? "FJORD RELAY SYNCHRONIZED" : "PORT + STARBOARD TARGETS SYNCHRONIZED",
        width / 2,
        height * 0.40,
        `${compact ? "11px" : "14px"} Consolas, monospace`,
        "#dff6fb"
      );
      drawText(
        `DIRECT CURRENT HELD FOR ${OBJECTIVES[selectedLevel].requiredAlignedSeconds} SECONDS`,
        width / 2,
        height * 0.47,
        `${compact ? "9px" : "11px"} Consolas, monospace`,
        "#98b4bf"
      );
      if (selectedLevel === 2) {
        drawText("PORT TARGET 20/20s  ·  STARBOARD TARGET 20/20s", width / 2, height * 0.51, `${compact ? "8px" : "10px"} Consolas, monospace`, "#74e8f5");
      } else {
        drawText("RELAY TARGET COMPLETE  ·  12/12s", width / 2, height * 0.51, `${compact ? "9px" : "10px"} Consolas, monospace`, "#74e8f5");
      }
      drawButton("RESTART LEVEL", "restart", width / 2 - 92, height * 0.58, 184, 38, true);
      drawButton("MAIN MENU", "menu", width / 2 - 92, height * 0.58 + 50, 184, 36, false);
      return;
    }

    if (state === STATES.GAME_OVER) {
      context.fillStyle = "rgba(18, 12, 16, 0.76)";
      context.fillRect(0, 0, width, height);
      drawText("BATTERY FAILURE", width / 2, height * 0.31, "700 28px 'Segoe UI', system-ui, sans-serif", "#f5a65b");
      drawText("Both battery cells are depleted.", width / 2, height * 0.41, `${compact ? "12px" : "14px"} 'Segoe UI', system-ui, sans-serif`, "#f2f9fb");
      drawText("DC interrupted; target charging has stopped.", width / 2, height * 0.47, `${compact ? "10px" : "12px"} 'Segoe UI', system-ui, sans-serif`, "#98b4bf");
      drawText(`CELL A ${Math.round(simState.batteries.primary)}%  ·  CELL B ${Math.round(simState.batteries.secondary)}%`, width / 2, height * 0.51, `${compact ? "8px" : "10px"} Consolas, monospace`, "#ffad91");
      drawButton("RESTART LEVEL", "restart", width / 2 - 92, height * 0.55, 184, 38, true);
      drawButton("MAIN MENU", "menu", width / 2 - 92, height * 0.55 + 50, 184, 36, false);
    }
  }

  function evaluateCommutatorAlignment() {
    const expectedRightPolarity = Math.cos(simState.rotorAngle) >= 0 ? 1 : -1;
    return simState.commutator.brushPolarity === expectedRightPolarity;
  }

  function flipBrushes() {
    if (state !== STATES.PLAYING) return false;
    unlockAudioFromInteraction();
    const wasDcFlowing = simState.commutator.dcFlowing;
    simState.commutator.brushPolarity *= -1;
    simState.commutator.flipCount += 1;
    simState.commutator.flipFeedbackRemaining = BRUSH_FLIP_FEEDBACK_DURATION;
    simState.commutator.dcFlowing = evaluateCommutatorAlignment();
    playGameSound("brushFlip");
    if (!wasDcFlowing && simState.commutator.dcFlowing) playGameSound("alignment");
    updateTutorialProgress(0);
    statusEl.textContent = simState.commutator.dcFlowing
      ? "Brushes aligned. Direct current flowing."
      : "Brushes flipped. Polarity misaligned; flip again to restore direct current.";
    render();
    return true;
  }

  function selectBatteryBank(bankKey) {
    if (state !== STATES.PLAYING) return false;
    if (bankKey !== "primary" && bankKey !== "secondary") return false;
    simState.batteries.activeBank = bankKey;
    statusEl.textContent = bankKey === "primary" ? "Cell A (Port) selected." : "Cell B (Starboard) selected.";
    updateTutorialProgress(0);
    render();
    return true;
  }

  function switchLane() {
    if (state !== STATES.PLAYING || selectedLevel !== 2) return false;
    const rig = simState.rig;
    if (rig.laneSwitchRemaining > 0) return false;
    const destinationLane = rig.lane === "port" ? "starboard" : "port";
    if (findLaneSwitchBlocker(destinationLane)) {
      rig.laneSwitchBlockedRemaining = 0.9;
      rig.laneSwitchBlockedLane = destinationLane;
      statusEl.textContent = `Lane switch blocked: an active iceberg occupies the ${destinationLane} lane.`;
      render();
      return false;
    }
    rig.laneSwitchBlockedRemaining = 0;
    rig.laneSwitchBlockedLane = null;
    rig.laneFrom = rig.lane;
    rig.lane = destinationLane;
    rig.laneSwitchRemaining = LANE_SWITCH_DURATION;
    rig.laneSwitchFeedbackRemaining = 0.65;
    statusEl.textContent = `Switching to ${rig.lane === "port" ? "Port" : "Starboard"}; target charging pauses during lane transfer.`;
    render();
    return true;
  }

  function distanceToSegment(pointX, pointY, startX, startY, endX, endY) {
    const segmentX = endX - startX;
    const segmentY = endY - startY;
    const lengthSquared = segmentX * segmentX + segmentY * segmentY;
    const projection = lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((pointX - startX) * segmentX + (pointY - startY) * segmentY) / lengthSquared));
    const nearestX = startX + projection * segmentX;
    const nearestY = startY + projection * segmentY;
    return Math.hypot(pointX - nearestX, pointY - nearestY);
  }

  function findLaneSwitchBlocker(destinationLane) {
    const rect = canvas.getBoundingClientRect();
    const bounds = getChannelBounds(rect.width, rect.height);
    const rig = simState.rig;
    const currentGeometry = getRigGeometry(rect.width, rect.height);
    const destinationBounds = getLaneBounds(bounds, destinationLane);
    const destinationX = destinationBounds.minX + rig.normX * (destinationBounds.maxX - destinationBounds.minX);
    const startX = currentGeometry.centerX;
    const startY = currentGeometry.centerY;

    return simState.icebergs.items.find((iceberg) => {
      if (iceberg.warningRemaining > 0 || (iceberg.lane !== rig.lane && iceberg.lane !== destinationLane)) return false;
      const position = getIcebergScreenPosition(iceberg, bounds);
      const blockingDistance = currentGeometry.radius * 0.85 + position.radius * 0.85 + 4;
      return distanceToSegment(position.x, position.y, startX, startY, destinationX, startY) < blockingDistance;
    });
  }

  function getMovementInputVector() {
    let dx = 0;
    let dy = 0;
    if (inputKeys.has("ArrowLeft") || inputKeys.has("KeyA")) dx -= 1;
    if (inputKeys.has("ArrowRight") || inputKeys.has("KeyD")) dx += 1;
    if (inputKeys.has("ArrowUp") || inputKeys.has("KeyW")) dy -= 1;
    if (inputKeys.has("ArrowDown") || inputKeys.has("KeyS")) dy += 1;

    if (dx === 0 && dy === 0 && pointerState.isDown && pointerState.active) {
      const bounds = canvas.getBoundingClientRect();
      const { centerX, centerY } = getRigGeometry(bounds.width, bounds.height);
      const px = pointerState.x - centerX;
      const py = pointerState.y - centerY;
      const dist = Math.hypot(px, py);
      if (dist > 14) {
        dx = px / dist;
        dy = py / dist;
      }
    }

    const length = Math.hypot(dx, dy);
    if (length > 1) {
      dx /= length;
      dy /= length;
    }
    return { x: dx, y: dy };
  }

  function triggerDash(bankKey = simState.batteries.activeBank) {
    if (state !== STATES.PLAYING) return false;
    unlockAudioFromInteraction();
    if (bankKey !== "primary" && bankKey !== "secondary") return false;
    if (simState.batteries.dashRemaining > 0) return false;

    if (simState.batteries[bankKey] < DASH_COST) {
      simState.batteries.lowWarningTime = 0.75;
      playGameSound("batteryWarning");
      statusEl.textContent = "Insufficient battery charge for dash. Maintain direct current to recharge.";
      render();
      return false;
    }

    const moveVec = getMovementInputVector();
    if (Math.hypot(moveVec.x, moveVec.y) > 0.1) {
      simState.rig.dashDirX = moveVec.x;
      simState.rig.dashDirY = moveVec.y;
      simState.rig.facingX = moveVec.x;
      simState.rig.facingY = moveVec.y;
    } else {
      simState.rig.dashDirX = simState.rig.facingX;
      simState.rig.dashDirY = simState.rig.facingY;
    }

    simState.batteries.dashBank = bankKey;
    simState.batteries.dashRemaining = DASH_DURATION;
    simState.batteries.dashCount += 1;
    playGameSound("dash");
    statusEl.textContent = `High-speed dash engaged on ${bankKey === "primary" ? "Cell A" : "Cell B"}.`;
    render();
    return true;
  }

  function updateRigMovement(deltaTime, isDashing) {
    const rig = simState.rig;
    if (selectedLevel === 2) {
      rig.laneSwitchRemaining = Math.max(0, rig.laneSwitchRemaining - deltaTime);
      rig.laneSwitchFeedbackRemaining = Math.max(0, rig.laneSwitchFeedbackRemaining - deltaTime);
      rig.laneSwitchBlockedRemaining = Math.max(0, rig.laneSwitchBlockedRemaining - deltaTime);
      if (rig.laneSwitchBlockedRemaining === 0) rig.laneSwitchBlockedLane = null;
      if (rig.laneSwitchRemaining === 0) rig.laneFrom = rig.lane;
    }
    if (rig.knockbackRemaining > 0) {
      rig.knockbackRemaining = Math.max(0, rig.knockbackRemaining - deltaTime);
      const knockbackDamping = Math.exp(-ICEBERG_KNOCKBACK_DAMPING * deltaTime);
      rig.knockbackVX *= knockbackDamping;
      rig.knockbackVY *= knockbackDamping;
      if (rig.knockbackRemaining === 0) {
        rig.knockbackVX = 0;
        rig.knockbackVY = 0;
      }
    }
    const moveVec = getMovementInputVector();
    if (Math.hypot(moveVec.x, moveVec.y) > 0.05) {
      rig.facingX = moveVec.x;
      rig.facingY = moveVec.y;
    }

    if (isDashing) {
      const progress = 1 - simState.batteries.dashRemaining / DASH_DURATION;
      let dashCurve = 1;
      if (progress < 0.22) {
        dashCurve = 0.45 + (progress / 0.22) * 0.55;
      } else if (progress > 0.72) {
        dashCurve = 1 - ((progress - 0.72) / 0.28) * 0.55;
      }
      const speed = DASH_PEAK_SPEED * dashCurve;
      rig.vx = rig.dashDirX * speed;
      rig.vy = rig.dashDirY * speed;
      rig.trail.push({ normX: rig.normX, normY: rig.normY, lane: rig.lane });
      if (rig.trail.length > 6) rig.trail.shift();
    } else {
      if (rig.trail.length > 0) rig.trail.shift();
      if (Math.hypot(moveVec.x, moveVec.y) > 0.05) {
        const targetVx = moveVec.x * NORMAL_MAX_SPEED;
        const targetVy = moveVec.y * NORMAL_MAX_SPEED;
        const blend = Math.min(1, deltaTime * NORMAL_ACCEL * 2.5);
        rig.vx += (targetVx - rig.vx) * blend;
        rig.vy += (targetVy - rig.vy) * blend;
      } else {
        const damping = Math.exp(-NORMAL_DAMPING * deltaTime);
        rig.vx *= damping;
        rig.vy *= damping;
        if (Math.abs(rig.vx) < 0.005) rig.vx = 0;
        if (Math.abs(rig.vy) < 0.005) rig.vy = 0;
      }
    }

    const totalVx = rig.vx + rig.knockbackVX;
    const totalVy = rig.vy + rig.knockbackVY;
    rig.normX += totalVx * deltaTime;
    rig.normY += totalVy * deltaTime;

    if (rig.normX <= 0) {
      rig.normX = 0;
      if (rig.vx < 0) rig.vx = 0;
      if (rig.knockbackVX < 0) rig.knockbackVX = 0;
    } else if (rig.normX >= 1) {
      rig.normX = 1;
      if (rig.vx > 0) rig.vx = 0;
      if (rig.knockbackVX > 0) rig.knockbackVX = 0;
    }

    if (rig.normY <= 0) {
      rig.normY = 0;
      if (rig.vy < 0) rig.vy = 0;
      if (rig.knockbackVY < 0) rig.knockbackVY = 0;
    } else if (rig.normY >= 1) {
      rig.normY = 1;
      if (rig.vy > 0) rig.vy = 0;
      if (rig.knockbackVY > 0) rig.knockbackVY = 0;
    }

    rig.speedRatio = Math.min(1, Math.hypot(rig.vx + rig.knockbackVX, rig.vy + rig.knockbackVY) / DASH_PEAK_SPEED);
  }

  function spawnIceberg(levelConfig) {
    const id = simState.icebergs.nextId++;
    const lane = selectedLevel === 2 ? (id % 2 === 1 ? "port" : "starboard") : null;
    const normX = selectedLevel === 2
      ? 0.18 + ((id * 0.37 + simState.simulationTime * 0.19) % 0.64)
      : 0.12 + ((id * 0.37 + simState.simulationTime * 0.19) % 0.76);
    const vertices = Array.from({ length: 6 }, (_, idx) => 0.78 + (((id + idx * 3) % 5) * 0.08));
    simState.icebergs.items.push({
      id,
      lane,
      normX,
      normY: -0.05,
      radiusNorm: levelConfig.number === 2 ? 0.072 : 0.062,
      warningRemaining: levelConfig.warningDuration,
      speed: levelConfig.icebergSpeed,
      rotation: (id * 0.7) % (Math.PI * 2),
      vertices,
    });
    simState.icebergs.activeCount = simState.icebergs.items.length;
    playGameSound("icebergWarning");
  }

  function updateIcebergHazards(deltaTime) {
    const levelConfig = LEVELS[selectedLevel];
    const iceState = simState.icebergs;
    if (simState.tutorial.active && simState.tutorial.stepIndex < TUTORIAL_STEPS.length - 1) {
      iceState.activeCount = 0;
      return;
    }
    if (iceState.invulnerableRemaining > 0) {
      iceState.invulnerableRemaining = Math.max(0, iceState.invulnerableRemaining - deltaTime);
    }

    iceState.spawnTimer -= deltaTime;
    if (iceState.spawnTimer <= 0) {
      if (iceState.items.length < levelConfig.maxActive) {
        spawnIceberg(levelConfig);
      }
      iceState.spawnTimer = levelConfig.spawnInterval;
    }

    const bounds = canvas.getBoundingClientRect();
    const initialRigGeom = getRigGeometry(bounds.width, bounds.height);
    const channelBounds = initialRigGeom.bounds;

    for (let i = iceState.items.length - 1; i >= 0; i -= 1) {
      const iceberg = iceState.items[i];
      if (iceberg.warningRemaining > 0) {
        iceberg.warningRemaining = Math.max(0, iceberg.warningRemaining - deltaTime);
        continue;
      }

      iceberg.normY += iceberg.speed * deltaTime;
      iceberg.rotation = (iceberg.rotation + deltaTime * 0.35) % (Math.PI * 2);

      const rigGeom = selectedLevel === 2
        ? getRigGeometry(bounds.width, bounds.height)
        : initialRigGeom;
      const icePos = getIcebergScreenPosition(iceberg, channelBounds);
      const dx = rigGeom.centerX - icePos.x;
      const dy = rigGeom.centerY - icePos.y;
      const hitDist = rigGeom.radius * 0.85 + icePos.radius * 0.85;
      const sharesLane = selectedLevel !== 2 ||
        iceberg.lane === simState.rig.lane ||
        (simState.rig.laneSwitchRemaining > 0 && iceberg.lane === simState.rig.laneFrom);
      const collided = sharesLane && Math.hypot(dx, dy) < hitDist;
      if (collided) {
        const newContact = !iceberg.contactingRig;
        iceberg.hitRig = true;
        if ((selectedLevel === 2 && newContact) || (selectedLevel === 1 && iceState.invulnerableRemaining === 0)) {
          playGameSound("collision");
        }
        if (selectedLevel === 2) {
          resolveLevel2IcebergImpact(icePos, dx, dy, hitDist, newContact);
        }
        if (iceState.invulnerableRemaining === 0 && (selectedLevel !== 2 || newContact)) {
          iceState.invulnerableRemaining = selectedLevel === 2
            ? ICEBERG_INVULNERABILITY_DURATION
            : 1.0;
          iceState.collisionCount += 1;
          const bank = simState.batteries.activeBank;
          simState.batteries[bank] = Math.max(0, simState.batteries[bank] - levelConfig.penaltyDrain);
          if (simState.batteries[bank] <= LOW_BATTERY_THRESHOLD) {
            simState.batteries.lowWarningTime = 0.75;
          }
          if (selectedLevel !== 2) {
            const pushLen = Math.max(1, Math.hypot(dx, dy));
            simState.rig.vx = (dx / pushLen) * 0.65;
            simState.rig.vy = (dy / pushLen) * 0.65;
          }
          statusEl.textContent = selectedLevel === 2
            ? `Impact! ${iceberg.lane === "port" ? "Port" : "Starboard"} iceberg blocks the lane; ${levelConfig.penaltyDrain}% battery surge drained.`
            : `Iceberg collision! ${levelConfig.penaltyDrain}% battery surge drain.`;
        }
      }
      if (selectedLevel === 2) {
        const contactDistance = hitDist + 12;
        iceberg.contactingRig = sharesLane && Math.hypot(dx, dy) < contactDistance;
      }

      if (iceberg.normY > 1.15) {
        iceState.items.splice(i, 1);
        if (simState.tutorial.active && simState.tutorial.stepIndex === TUTORIAL_STEPS.length - 1 && !iceberg.hitRig) {
          simState.tutorial.hazardsPassed += 1;
        }
      }
    }
    iceState.activeCount = iceState.items.length;
  }

  function batteriesDepleted() {
    return simState.batteries.primary <= 0 && simState.batteries.secondary <= 0;
  }

  function objectivesComplete() {
    return simState.objectives.targets.length > 0 &&
      simState.objectives.targets.every((target) => target.progressSeconds >= target.requiredSeconds);
  }

  function updateLevel2TargetProgress(deltaTime) {
    const bounds = canvas.getBoundingClientRect();
    const channel = getChannelBounds(bounds.width, bounds.height);
    const rig = getRigGeometry(bounds.width, bounds.height);
    simState.objectives.targets.forEach((target) => {
      const position = getObjectiveTargetPosition(target, channel);
      const complete = target.progressSeconds >= target.requiredSeconds;
      const inCorrectLane = target.lane === simState.rig.lane && simState.rig.laneSwitchRemaining === 0;
      const targetBattery = simState.batteries[target.lane === "port" ? "primary" : "secondary"];
      const hasTargetPower = targetBattery > LOW_BATTERY_THRESHOLD;
      const inRange = inCorrectLane && Math.hypot(rig.centerX - position.x, rig.centerY - position.y) <= rig.radius * 0.78 + 18;
      target.active = !complete && inRange;
      if (target.active && simState.commutator.dcFlowing && hasTargetPower) {
        target.progressSeconds = Math.min(target.requiredSeconds, target.progressSeconds + deltaTime);
        if (target.progressSeconds >= target.requiredSeconds) target.active = false;
      }
    });
  }

  function checkBatteryFailure() {
    if (!batteriesDepleted()) return false;
    transitionTo(STATES.GAME_OVER);
    return true;
  }

  function updateSimulationSystems(deltaTime) {
    if (checkBatteryFailure()) return;
    simState.simulationTime += deltaTime;
    const batteryLevelsAtFrameStart = {
      primary: simState.batteries.primary,
      secondary: simState.batteries.secondary,
    };
    const previousX = simState.rig.normX;
    const previousY = simState.rig.normY;
    simState.commutator.flipFeedbackRemaining = Math.max(
      0,
      simState.commutator.flipFeedbackRemaining - deltaTime
    );
    const isDashing = simState.batteries.dashRemaining > 0;
    updateRigMovement(deltaTime, isDashing);
    updateIcebergHazards(deltaTime);
    if (checkBatteryFailure()) return;

    const rotorRate = isDashing ? 2.4 : selectedLevel === 2 ? 1.32 : 1.15;
    simState.rotorAngle = (simState.rotorAngle + deltaTime * rotorRate) % (Math.PI * 2);
    const wasDcFlowing = simState.commutator.dcFlowing;
    simState.commutator.dcFlowing = evaluateCommutatorAlignment();
    if (!wasDcFlowing && simState.commutator.dcFlowing) playGameSound("alignment");
    updateRotorAudioMode(isDashing);
    if (simState.commutator.dcFlowing) {
      simState.commutator.alignmentTime += deltaTime;
      simState.commutator.alignmentStreakTime += deltaTime;
    } else {
      simState.commutator.alignmentStreakTime = 0;
    }
    if (selectedLevel === 2) {
      updateLevel2TargetProgress(deltaTime);
    } else if (simState.commutator.dcFlowing) {
      simState.objectives.targets.forEach((target) => {
        target.progressSeconds = Math.min(
          target.requiredSeconds,
          target.progressSeconds + deltaTime
        );
      });
    }

    if (simState.batteries.lowWarningTime > 0) {
      simState.batteries.lowWarningTime = Math.max(0, simState.batteries.lowWarningTime - deltaTime);
    }

    if (isDashing) {
      const dashStep = Math.min(deltaTime, simState.batteries.dashRemaining);
      const drain = (DASH_COST / DASH_DURATION) * dashStep;
      const bank = simState.batteries.dashBank;
      if (bank) {
        simState.batteries[bank] = Math.max(0, simState.batteries[bank] - drain);
      }
      simState.batteries.dashRemaining = Math.max(0, simState.batteries.dashRemaining - deltaTime);
      if (simState.batteries.dashRemaining === 0) {
        simState.batteries.dashBank = null;
      }
    }

    if (batteryLevelsAtFrameStart.primary > LOW_BATTERY_THRESHOLD &&
      simState.batteries.primary <= LOW_BATTERY_THRESHOLD) {
      simState.batteries.lowWarningTime = 0.75;
      playGameSound("batteryWarning");
    }
    if (batteryLevelsAtFrameStart.secondary > LOW_BATTERY_THRESHOLD &&
      simState.batteries.secondary <= LOW_BATTERY_THRESHOLD) {
      simState.batteries.lowWarningTime = 0.75;
      playGameSound("batteryWarning");
    }

    // A simultaneous depletion is terminal before current can recharge either cell.
    if (checkBatteryFailure()) return;

    if (!isDashing && simState.commutator.dcFlowing) {
      const activeRate = BATTERY_RECOVERY_ACTIVE;
      const standbyRate = BATTERY_RECOVERY_STANDBY;
      const secondaryCap = simState.tutorial.active && simState.tutorial.stepIndex < 4
        ? TUTORIAL_PRE_BATTERY_CAP
        : 100;
      simState.batteries.primary = Math.min(
        100,
        simState.batteries.primary + (simState.batteries.activeBank === "primary" ? activeRate : standbyRate) * deltaTime
      );
      simState.batteries.secondary = Math.min(
        secondaryCap,
        simState.batteries.secondary + (simState.batteries.activeBank === "secondary" ? activeRate : standbyRate) * deltaTime
      );
    }

    simState.tutorial.moveDistance += Math.hypot(simState.rig.normX - previousX, simState.rig.normY - previousY);
    updateTutorialProgress(deltaTime);

    if (state === STATES.PLAYING && objectivesComplete()) {
      transitionTo(STATES.LEVEL_COMPLETE);
    }
  }

  function setTutorialStep(stepIndex) {
    const tutorial = simState.tutorial;
    tutorial.stepIndex = stepIndex;
    tutorial.stepElapsed = 0;
    if (stepIndex === 1) tutorial.rotorPhase = Math.cos(simState.rotorAngle) >= 0;
    if (stepIndex === 2) tutorial.flipBaseline = simState.commutator.flipCount;
    if (stepIndex === 3) {
      tutorial.sawInterrupt = false;
      tutorial.alignmentObservedTime = 0;
    }
    if (stepIndex === 4) tutorial.batteryBaseline = simState.batteries.secondary;
    if (stepIndex === 5) tutorial.dashBaseline = simState.batteries.dashCount;
    if (stepIndex === TUTORIAL_STEPS.length - 1) simState.icebergs.spawnTimer = 0.65;
  }

  function completeTutorial() {
    const tutorial = simState.tutorial;
    if (!tutorial.active) return;
    tutorial.active = false;
    tutorial.completed = true;
    tutorial.stepIndex = TUTORIAL_STEPS.length - 1;
    tutorial.completionRemaining = 7;
    statusEl.textContent = "Level 1 tutorial complete. Iceberg hazards are now active.";
  }

  function updateTutorialProgress(deltaTime) {
    const tutorial = simState.tutorial;
    if (!tutorial.active) {
      if (tutorial.completionRemaining > 0 && state === STATES.PLAYING) {
        tutorial.completionRemaining = Math.max(0, tutorial.completionRemaining - deltaTime);
      }
      return;
    }

    tutorial.stepElapsed += deltaTime;
    let advance = false;
    switch (tutorial.stepIndex) {
      case 0:
        advance = tutorial.moveDistance >= 0.09;
        break;
      case 1:
        advance = tutorial.stepElapsed >= 0.2 && (Math.cos(simState.rotorAngle) >= 0) !== tutorial.rotorPhase;
        break;
      case 2:
        advance = simState.commutator.flipCount > tutorial.flipBaseline;
        break;
      case 3:
        if (!simState.commutator.dcFlowing) {
          tutorial.sawInterrupt = true;
          tutorial.alignmentObservedTime = 0;
        } else if (tutorial.sawInterrupt) {
          tutorial.alignmentObservedTime += deltaTime;
          advance = tutorial.alignmentObservedTime >= 0.6;
        }
        break;
      case 4:
        advance = simState.batteries.activeBank === "secondary" &&
          simState.batteries.secondary >= tutorial.batteryBaseline + 1.5;
        break;
      case 5:
        advance = simState.batteries.dashCount > tutorial.dashBaseline;
        break;
      case 6:
        if (tutorial.hazardsPassed > 0) {
          completeTutorial();
          return;
        }
        break;
      default:
        return;
    }

    if (advance) {
      const nextStep = tutorial.stepIndex + 1;
      if (nextStep < TUTORIAL_STEPS.length) {
        setTutorialStep(nextStep);
        const next = TUTORIAL_STEPS[nextStep];
        statusEl.textContent = `Level 1 tutorial ${nextStep + 1} of ${TUTORIAL_STEPS.length}: ${next.title.toLowerCase()}.`;
      }
    }
  }

  function update(deltaTime) {
    if (state !== STATES.PAUSED) {
      elapsedTime += deltaTime;
    }
    if (state === STATES.MENU) {
      simState.rotorAngle = (simState.rotorAngle + deltaTime * 0.65) % (Math.PI * 2);
    } else if (state === STATES.PLAYING) {
      updateSimulationSystems(deltaTime);
    }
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
    if (state !== STATES.MENU) {
      drawEngineOverlay(width, height);
    }
  }

  function resetSimulationState() {
    simState = createInitialSimulationState();
    elapsedTime = 0;
    clearActiveInput();
    previousTimestamp = null;
  }

  function clearActiveInput() {
    inputKeys.clear();
    pointerState.x = 0;
    pointerState.y = 0;
    pointerState.active = false;
    pointerState.isDown = false;
    hoveredAction = null;
    canvas.style.cursor = "default";
  }

  function isTerminalState() {
    return state === STATES.LEVEL_COMPLETE || state === STATES.GAME_OVER;
  }

  function transitionTo(nextState) {
    if (!Object.values(STATES).includes(nextState)) return false;
    if (nextState === state) return true;
    if (!TRANSITIONS[state].includes(nextState)) {
      console.warn(`Fjord Commutator (G1538): invalid transition ${state} -> ${nextState}.`);
      return false;
    }

    const previousState = state;
    state = nextState;

    if (state !== STATES.PLAYING) clearActiveInput();

    if (isTerminalState() && animationFrameId !== null) {
      window.cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }

    if (state === STATES.PLAYING && previousState !== STATES.PAUSED) {
      resetSimulationState();
    } else if (state === STATES.PLAYING && previousState === STATES.PAUSED) {
      previousTimestamp = null;
    } else if (state === STATES.MENU) {
      resetSimulationState();
    }

    const inEngine = state !== STATES.MENU;
    stageShell.classList.toggle("is-running", inEngine);
    canvas.tabIndex = inEngine ? 0 : -1;
    canvas.style.cursor = "default";
    hoveredAction = null;

    if (state === STATES.MENU) {
      canvas.setAttribute("aria-label", "Fjord Commutator simulation canvas");
      statusEl.textContent = "Main menu. Select Start Simulation or How to Play.";
      startButton.focus({ preventScroll: true });
    } else if (state === STATES.PLAYING) {
      canvas.setAttribute("aria-label", simState.tutorial.active
        ? `Level 1 tutorial, step ${simState.tutorial.stepIndex + 1} of ${TUTORIAL_STEPS.length}. Press Escape, Space, or P to pause.`
        : "Simulation active. Press Escape, Space, or P to pause.");
      statusEl.textContent = simState.tutorial.active
        ? `Level 1 tutorial 1 of ${TUTORIAL_STEPS.length}: pilot the rig.`
        : "Simulation active. Press Escape, Space, or P to pause.";
      canvas.focus({ preventScroll: true });
    } else if (state === STATES.PAUSED) {
      canvas.setAttribute("aria-label", "Simulation paused. Press Escape, Space, or P to resume.");
      statusEl.textContent = "Simulation paused.";
    } else if (state === STATES.LEVEL_COMPLETE) {
      canvas.setAttribute("aria-label", "Sector complete.");
      statusEl.textContent = selectedLevel === 1
        ? "Victory. Fjord Relay synchronized after 12 seconds of aligned direct current."
        : "Victory. Both Port and Starboard targets synchronized after 20 seconds of aligned direct current.";
    } else if (state === STATES.GAME_OVER) {
      canvas.setAttribute("aria-label", "Simulation halted. Select Retry or Return to Menu.");
      statusEl.textContent = "Defeat. Both battery cells are depleted; the commutator can no longer sustain the rig.";
    }

    if (state === STATES.PLAYING) {
      syncRotorAudioWithGameState();
    } else if (state === STATES.LEVEL_COMPLETE) {
      stopTransientAudio();
      playGameSound("victory");
      stopRotorAudio();
    } else if (state === STATES.GAME_OVER) {
      stopTransientAudio();
      playGameSound("defeat");
      stopRotorAudio();
    } else {
      syncRotorAudioWithGameState();
    }

    render();
    if (!isTerminalState()) requestNextFrame();
    return true;
  }

  function selectLevel(levelNumber) {
    if (!LEVELS[levelNumber]) return false;
    selectedLevel = levelNumber;
    if (level1Button && level2Button) {
      level1Button.classList.toggle("is-selected", selectedLevel === 1);
      level1Button.setAttribute("aria-pressed", String(selectedLevel === 1));
      level2Button.classList.toggle("is-selected", selectedLevel === 2);
      level2Button.setAttribute("aria-pressed", String(selectedLevel === 2));
    }
    statusEl.textContent = `Level ${selectedLevel} (${LEVELS[selectedLevel].name}) selected.`;
    return true;
  }

  function startSimulation() {
    unlockAudioFromInteraction();
    if (instructionsDialog.open) closeInstructions();
    return transitionTo(STATES.PLAYING);
  }

  function pause() {
    return state === STATES.PLAYING && transitionTo(STATES.PAUSED);
  }

  function resume() {
    unlockAudioFromInteraction();
    return state === STATES.PAUSED && transitionTo(STATES.PLAYING);
  }

  function togglePause() {
    if (state === STATES.PLAYING) return pause();
    if (state === STATES.PAUSED) return resume();
    return false;
  }

  function returnToMenu() {
    return state === STATES.MENU ? true : transitionTo(STATES.MENU);
  }

  function updateSoundToggleUI() {
    soundToggleLabel.textContent = soundMuted ? "SOUND OFF" : "SOUND ON";
    soundToggleButton.setAttribute("aria-pressed", String(soundMuted));
    soundToggleButton.setAttribute("aria-label", soundMuted ? "Unmute sound effects" : "Mute sound effects");
  }

  function toggleSound() {
    soundMuted = !soundMuted;
    updateSoundToggleUI();
    if (soundMuted) {
      setMasterMuted(true);
      stopTransientAudio();
      stopRotorAudio();
    } else {
      unlockAudioFromInteraction();
      setMasterMuted(false);
      if (state === STATES.PLAYING) startRotorAudio();
    }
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

  function handleCanvasAction(action) {
    if (action === "pause") pause();
    else if (action === "resume") resume();
    else if (action === "menu") returnToMenu();
    else if (action === "restart") {
      unlockAudioFromInteraction();
      transitionTo(STATES.PLAYING);
    }
    else if (action === "flip-brushes") flipBrushes();
    else if (action === "dash") triggerDash();
    else if (action === "select-primary") selectBatteryBank("primary");
    else if (action === "select-secondary") selectBatteryBank("secondary");
  }

  function frame(timestamp) {
    animationFrameId = null;
    const deltaTime = previousTimestamp === null
      ? 0
      : Math.min(Math.max((timestamp - previousTimestamp) / 1000, 0), MAX_DELTA_TIME);
    previousTimestamp = timestamp;
    lastDeltaTime = deltaTime;
    frameCount += 1;

    update(deltaTime);
    render();
    requestNextFrame();
  }

  function requestNextFrame() {
    if (animationFrameId === null && !isTerminalState()) {
      animationFrameId = window.requestAnimationFrame(frame);
    }
  }

  soundToggleButton.addEventListener("click", toggleSound);
  updateSoundToggleUI();

  if (level1Button && level2Button) {
    level1Button.addEventListener("click", () => selectLevel(1));
    level2Button.addEventListener("click", () => selectLevel(2));
  }

  startButton.addEventListener("click", startSimulation);
  howToButton.addEventListener("click", openInstructions);
  closeInstructionsButton.addEventListener("click", closeInstructions);
  doneInstructionsButton.addEventListener("click", closeInstructions);

  instructionsDialog.addEventListener("click", (event) => {
    if (event.target === instructionsDialog) closeInstructions();
  });

  canvas.addEventListener("pointermove", (event) => {
    const bounds = canvas.getBoundingClientRect();
    pointerState.x = event.clientX - bounds.left;
    pointerState.y = event.clientY - bounds.top;
    pointerState.active = true;
    if (state === STATES.MENU) return;
    const hit = findHitAreaAt(pointerState.x, pointerState.y);
    hoveredAction = hit ? hit.action : null;
    canvas.style.cursor = hit ? "pointer" : "default";
  });

  canvas.addEventListener("pointerleave", () => {
    pointerState.active = false;
    pointerState.isDown = false;
    hoveredAction = null;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (state === STATES.MENU) return;
    if (event.isPrimary === false || (event.pointerType === "mouse" && event.button !== 0)) return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    pointerState.x = x;
    pointerState.y = y;
    pointerState.active = true;
    pointerState.isDown = true;

    const hit = findHitAreaAt(x, y);
    if (hit) {
      event.preventDefault();
      // Canvas actions are taps/clicks, not pointer-steering gestures.
      pointerState.isDown = false;
      handleCanvasAction(hit.action);
    } else {
      event.preventDefault();
      if (typeof canvas.setPointerCapture === "function") {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch (error) {
          // Pointer capture can fail after an interrupted gesture.
        }
      }
    }
  });

  canvas.addEventListener("pointerup", () => {
    pointerState.isDown = false;
  });

  canvas.addEventListener("pointercancel", () => {
    pointerState.active = false;
    pointerState.isDown = false;
  });

  window.addEventListener("keydown", (event) => {
    if (state === STATES.PLAYING && movementCodes.has(event.code)) inputKeys.add(event.code);
    if (instructionsDialog.open) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeInstructions();
      }
      return;
    }

    if (state === STATES.PLAYING || state === STATES.PAUSED) {
      if (event.key === "Escape" || event.code === "Space" || event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (!event.repeat) togglePause();
      } else if (event.key.toLowerCase() === "m") {
        event.preventDefault();
        returnToMenu();
      } else if (state === STATES.PLAYING && selectedLevel === 2 && event.key === "Tab") {
        event.preventDefault();
        if (!event.repeat) switchLane();
      } else if (
        state === STATES.PLAYING &&
        (event.key.toLowerCase() === "f" || event.key === "Enter")
      ) {
        event.preventDefault();
        if (!event.repeat) flipBrushes();
      } else if (state === STATES.PLAYING && (event.key.toLowerCase() === "e" || event.key === "Shift")) {
        event.preventDefault();
        if (!event.repeat) triggerDash();
      } else if (
        state === STATES.PLAYING &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        event.preventDefault();
      } else if (state === STATES.PLAYING && event.key === "1") {
        event.preventDefault();
        if (!event.repeat) selectBatteryBank("primary");
      } else if (state === STATES.PLAYING && event.key === "2") {
        event.preventDefault();
        if (!event.repeat) selectBatteryBank("secondary");
      } else if (state === STATES.PLAYING && event.key.toLowerCase() === "q") {
        event.preventDefault();
        if (!event.repeat) {
          selectBatteryBank(simState.batteries.activeBank === "primary" ? "secondary" : "primary");
        }
      }
    } else if (isTerminalState()) {
      if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        if (!event.repeat) {
          unlockAudioFromInteraction();
          transitionTo(STATES.PLAYING);
        }
      } else if (event.key === "Escape") {
        event.preventDefault();
        returnToMenu();
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    inputKeys.delete(event.code);
  });

  window.addEventListener("blur", clearActiveInput);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      previousTimestamp = null;
      syncRotorAudioWithGameState();
      requestNextFrame();
    } else {
      clearActiveInput();
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
      stopTransientAudio();
      stopRotorAudio();
    }
  });

  window.addEventListener("resize", render);

  window.addEventListener("pagehide", () => {
    clearActiveInput();
    if (animationFrameId !== null) {
      window.cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
    stopTransientAudio();
    stopRotorAudio();
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      previousTimestamp = null;
      syncRotorAudioWithGameState();
      requestNextFrame();
    }
  });

  window.FjordCommutator = Object.freeze({
    states: STATES,
    getState: () => state,
    getLevel: () => selectedLevel,
    selectLevel,
    isSoundMuted: () => soundMuted,
    transitionTo,
    startSimulation,
    pause,
    resume,
    togglePause,
    flipBrushes,
    selectBatteryBank,
    triggerDash,
    switchLane,
    returnToMenu,
    resetSimulationState,
    toggleSound,
    openInstructions,
    closeInstructions,
    getSimulationSnapshot: () => Object.freeze({
      simulationTime: simState.simulationTime,
      rotorAngle: simState.rotorAngle,
      rig: Object.freeze({
        normX: simState.rig.normX,
        normY: simState.rig.normY,
        lane: simState.rig.lane,
        laneFrom: simState.rig.laneFrom,
        laneSwitchRemaining: simState.rig.laneSwitchRemaining,
        knockbackVX: simState.rig.knockbackVX,
        knockbackVY: simState.rig.knockbackVY,
        knockbackRemaining: simState.rig.knockbackRemaining,
        vx: simState.rig.vx,
        vy: simState.rig.vy,
        speedRatio: simState.rig.speedRatio,
      }),
      commutator: Object.freeze({ ...simState.commutator }),
      batteries: Object.freeze({ ...simState.batteries }),
      objectives: Object.freeze({
        requiredAlignedSeconds: simState.objectives.requiredAlignedSeconds,
        totalAlignedSeconds: simState.commutator.alignmentTime,
        currentAlignmentStreak: simState.commutator.alignmentStreakTime,
        targets: Object.freeze(simState.objectives.targets.map((target) => Object.freeze({
          ...target,
          complete: target.progressSeconds >= target.requiredSeconds,
        }))),
        allTargetsComplete: simState.objectives.targets.every((target) => target.progressSeconds >= target.requiredSeconds),
      }),
      icebergs: Object.freeze({
        ready: simState.icebergs.ready,
        activeCount: simState.icebergs.activeCount,
        collisionCount: simState.icebergs.collisionCount,
        invulnerableRemaining: simState.icebergs.invulnerableRemaining,
        items: simState.icebergs.items.map((item) => Object.freeze({ ...item })),
      }),
      tutorial: Object.freeze({
        active: simState.tutorial.active,
        completed: simState.tutorial.completed,
        stepIndex: simState.tutorial.stepIndex,
        hazardsPassed: simState.tutorial.hazardsPassed,
      }),
    }),
    getInputSnapshot: () => Object.freeze({
      pointer: Object.freeze({ ...pointerState }),
      pressedKeys: Array.from(inputKeys),
    }),
    getMetrics: () => Object.freeze({
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      dpr: window.devicePixelRatio || 1,
      elapsedTime,
      simulationTime: simState.simulationTime,
      frameCount,
      lastDeltaTime,
      animationActive: animationFrameId !== null,
    }),
  });

  resizeCanvas();
  statusEl.textContent = "Fjord Commutator G1538 ready. Select Start Simulation or How to Play.";
  render();
  requestNextFrame();
})();
