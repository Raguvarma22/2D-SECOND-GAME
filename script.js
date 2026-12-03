(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const TILE = 40;
  const COLS = 20;
  const ROWS = 12;
  const GRID_X = (WIDTH - COLS * TILE) / 2;
  const GRID_Y = (HEIGHT - ROWS * TILE) / 2;
  const GRAVITY = 1450;
  const TERMINAL_VELOCITY = 620;
  const PLAYER_SPEED = 270;
  const SHADOW_SPEED_FACTOR = 0.68;
  const JUMP_SPEED = 500;
  const COYOTE_TIME = 0.1;
  const JUMP_BUFFER_TIME = 0.12;
  const MAX_DEATHS = 5;

  const State = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
    EDITOR: "EDITOR"
  });

  const Tile = Object.freeze({
    EMPTY: 0,
    WALL: 1,
    SHADOW_GATE: 2,
    LIGHT_BEAM: 3,
    SPIKES: 4,
    EXIT: 5,
    PRESSURE_PLATE: 6,
    DOOR: 7
  });

  const EDITOR_PALETTE = [
    { id: "wall", label: "WALL", tile: Tile.WALL },
    { id: "gate", label: "GATE", tile: Tile.SHADOW_GATE },
    { id: "beam", label: "LIGHT", tile: Tile.LIGHT_BEAM },
    { id: "spikes", label: "SPIKES", tile: Tile.SPIKES },
    { id: "exit", label: "EXIT", tile: Tile.EXIT },
    { id: "plate", label: "PLATE", tile: Tile.PRESSURE_PLATE },
    { id: "door", label: "DOOR", tile: Tile.DOOR },
    { id: "erase", label: "ERASE", tile: Tile.EMPTY },
    { id: "player", label: "P SPAWN" },
    { id: "shadow", label: "S SPAWN" }
  ];

  function makeGrid({ gates = [], beams = [], spikes = [], exits = [[17, 10]], plates = [], doors = [] } = {}) {
    const grid = Array.from({ length: ROWS }, (_, row) =>
      Array.from({ length: COLS }, (_, column) =>
        row === 0 || row === ROWS - 1 || column === 0 || column === COLS - 1
          ? Tile.WALL
          : Tile.EMPTY
      )
    );
    const set = (tile, x, y) => {
      if (x > 0 && x < COLS - 1 && y > 0 && y < ROWS - 1) grid[y][x] = tile;
    };
    const setColumns = (tile, columns) => {
      for (const { x, from = 8, to = 10 } of columns) {
        for (let y = from; y <= to; y += 1) set(tile, x, y);
      }
    };

    setColumns(Tile.SHADOW_GATE, gates);
    setColumns(Tile.LIGHT_BEAM, beams);
    setColumns(Tile.DOOR, doors);
    for (const [x, y] of spikes) set(Tile.SPIKES, x, y);
    for (const [x, y] of exits) set(Tile.EXIT, x, y);
    for (const [x, y] of plates) set(Tile.PRESSURE_PLATE, x, y);
    return grid;
  }

  function makeLevel(name, hint, layout = {}, options = {}) {
    return {
      name,
      hint,
      grid: makeGrid(layout),
      spawn: options.spawn || {
        player: { x: 64, y: 410 },
        shadow: { x: 640, y: 410 }
      },
      crates: options.crates || [],
      platforms: options.platforms || []
    };
  }

  const levels = [
    makeLevel("First Crossing", "Jump the spikes, then swap through the gate.", {
      gates: [{ x: 9 }],
      beams: [{ x: 14 }],
      spikes: [[3, 10], [4, 10]]
    }),
    makeLevel("Violet Divide", "The Shadow crosses violet gates. You do not.", {
      gates: [{ x: 9 }],
      beams: [{ x: 15 }],
      spikes: [[3, 10], [4, 10]]
    }),
    makeLevel("Lightfall", "The Player passes through light; the Shadow cannot.", {
      beams: [{ x: 15 }],
      gates: [{ x: 11 }]
    }),
    makeLevel("Thin Air", "Spend your single airborne swap to clear the long spike bed.", {
      gates: [{ x: 12 }],
      beams: [{ x: 15 }],
      spikes: [[5, 10], [6, 10], [7, 10], [8, 10]]
    }),
    makeLevel("Hold the Line", "Stand the Shadow on the plate and anchor it with S.", {
      doors: [{ x: 13 }],
      plates: [[10, 10]]
    }, {
      spawn: {
        player: { x: 64, y: 410 },
        shadow: { x: 400, y: 410 }
      }
    }),
    makeLevel("Heavy Answer", "Push the crate over the spikes and onto the switch.", {
      beams: [{ x: 15 }],
      doors: [{ x: 14, from: 10, to: 10 }],
      plates: [[12, 10]],
      spikes: [[6, 10], [7, 10], [8, 10]]
    }, {
      crates: [{ x: 4 * TILE, y: 412 }]
    }),
    makeLevel("Stillness", "Anchor the Shadow on the plate, then cross the open door.", {
      beams: [{ x: 9 }],
      doors: [{ x: 15 }],
      plates: [[12, 10]]
    }, {
      spawn: {
        player: { x: 64, y: 410 },
        shadow: { x: 12 * TILE + 8, y: 410 }
      }
    }),
    makeLevel("Between Worlds", "Ride the moving platforms. Time the swap over the pit.", {
      beams: [{ x: 13 }],
      spikes: [[5, 10], [6, 10], [7, 10], [8, 10], [9, 10], [10, 10], [11, 10], [12, 10]]
    }, {
      platforms: [
        { x: 220, y: 380, width: 112, height: 12, axis: "x", range: 88, speed: 1.15 },
        { x: 466, y: 330, width: 92, height: 12, axis: "y", range: 58, speed: 1.05, phase: 1.4 }
      ]
    }),
    makeLevel("Counterweight", "Push the crate to the plate; preserve momentum through the light.", {
      gates: [{ x: 8 }],
      beams: [{ x: 15 }],
      doors: [{ x: 12, from: 10, to: 10 }],
      plates: [[10, 10]],
      spikes: [[5, 10], [6, 10], [7, 10]]
    }, {
      crates: [{ x: 3 * TILE, y: 412 }],
      platforms: [
        { x: 390, y: 350, width: 92, height: 12, axis: "x", range: 64, speed: 1.35 }
      ]
    }),
    makeLevel("The Last Exchange", "Two switches, one crate, and a final passage through shadow and light.", {
      gates: [{ x: 8 }],
      beams: [{ x: 14 }],
      doors: [{ x: 11, from: 10, to: 10 }],
      plates: [[7, 10], [15, 10]],
      spikes: [[4, 10], [5, 10], [9, 10], [10, 10], [12, 10]]
    }, {
      crates: [{ x: 3 * TILE, y: 412 }],
      platforms: [
        { x: 430, y: 350, width: 104, height: 12, axis: "y", range: 48, speed: 1.25, phase: 0.8 }
      ]
    })
  ];

  const SAVE_KEY = "umbra-save-v1";
  const EDITOR_SAVE_KEY = "eclipse-editor-draft-v1";
  const SWAP_PAR = [1, 1, 1, 2, 1, 2, 1, 2, 2, 3];

  function defaultSaveData() {
    return {
      unlockedLevel: 1,
      bestTimes: Array(levels.length).fill(null),
      fewestSwaps: Array(levels.length).fill(null),
      touchControls: null,
      audioEnabled: true
    };
  }

  function readSaveData() {
    const defaults = defaultSaveData();
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaults;
      const unlockedLevel = Number.isInteger(parsed.unlockedLevel) ? parsed.unlockedLevel : 1;
      return {
        unlockedLevel: Math.max(1, Math.min(levels.length, unlockedLevel)),
        bestTimes: defaults.bestTimes.map((_, index) =>
          Number.isFinite(parsed.bestTimes && parsed.bestTimes[index])
            && parsed.bestTimes[index] >= 0
            ? parsed.bestTimes[index]
            : null
        ),
        fewestSwaps: defaults.fewestSwaps.map((_, index) =>
          Number.isInteger(parsed.fewestSwaps && parsed.fewestSwaps[index])
            && parsed.fewestSwaps[index] >= 0
            ? parsed.fewestSwaps[index]
            : null
        ),
        touchControls: typeof parsed.touchControls === "boolean" ? parsed.touchControls : null,
        audioEnabled: parsed.audioEnabled !== false
      };
    } catch (error) {
      console.warn("Unable to read ECLIPSE progress from localStorage.", error);
      return defaults;
    }
  }

  const saveData = readSaveData();

  function writeSaveData() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
    } catch (error) {
      console.warn("Unable to save ECLIPSE progress to localStorage.", error);
    }
  }

  function readEditorDraft() {
    try {
      const raw = window.localStorage.getItem(EDITOR_SAVE_KEY);
      if (!raw) return null;
      const draft = JSON.parse(raw);
      const gridIsValid = Array.isArray(draft.grid)
        && draft.grid.length === ROWS
        && draft.grid.every((row) =>
          Array.isArray(row)
          && row.length === COLS
          && row.every((tile) => Number.isInteger(tile) && tile >= Tile.EMPTY && tile <= Tile.DOOR)
        );
      const spawnIsValid = (spawn) => spawn
        && Number.isFinite(spawn.x)
        && Number.isFinite(spawn.y)
        && spawn.x >= 0
        && spawn.x + 24 <= COLS * TILE
        && spawn.y >= 0
        && spawn.y + 30 <= ROWS * TILE;
      if (!gridIsValid || !spawnIsValid(draft.player) || !spawnIsValid(draft.shadow)) return null;
      return {
        grid: draft.grid.map((row) => row.slice()),
        player: { ...draft.player },
        shadow: { ...draft.shadow }
      };
    } catch (error) {
      console.warn("Unable to read the ECLIPSE editor draft.", error);
      return null;
    }
  }

  function writeEditorDraft() {
    try {
      window.localStorage.setItem(EDITOR_SAVE_KEY, JSON.stringify({
        grid: editorGrid,
        player: editorSpawn.player,
        shadow: editorSpawn.shadow
      }));
    } catch (error) {
      console.warn("Unable to save the ECLIPSE editor draft.", error);
    }
  }

  function isTouchDevice() {
    return ("ontouchstart" in window)
      || Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function getStarRating(index, swaps) {
    if (!Number.isInteger(swaps)) return 0;
    if (swaps <= SWAP_PAR[index]) return 3;
    if (swaps <= SWAP_PAR[index] + 1) return 2;
    return 1;
  }

  const player = makeEntity(64, 410, "player");
  const shadow = makeEntity(640, 410, "shadow");
  let state = State.MENU;
  let levelIndex = 0;
  let selectedLevel = 0;
  let currentLevel = levels[0];
  let crates = [];
  let platforms = [];
  let particles = [];
  let deaths = 0;
  let swapCount = 0;
  let levelTimer = 0;
  let hitStop = 0;
  let blockedFlash = 0;
  let doorOpen = false;
  let campaignFinished = false;
  let elapsed = 0;
  let lastTime = 0;
  let cameraShakeTime = 0;
  let cameraShakeStrength = 0;
  let menuTargets = [];
  let editorGrid = null;
  let editorSpawn = {
    player: { x: 64, y: 410 },
    shadow: { x: 640, y: 410 }
  };
  let editorTool = "wall";
  let editorTestMode = false;
  let touchControlsEnabled = saveData.touchControls === null ? isTouchDevice() : saveData.touchControls;
  let audioEnabled = saveData.audioEnabled;
  let audioContext = null;
  const keys = new Set();
  const pressed = new Set();
  const virtualKeys = new Set();
  const virtualPointers = new Map();

  function initializeAudio() {
    if (!audioEnabled) return null;
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        console.warn("Web Audio is unavailable; ECLIPSE sound effects are disabled.");
        audioEnabled = false;
        return null;
      }
      try {
        audioContext = new AudioContextClass();
      } catch (error) {
        console.warn("Unable to initialize ECLIPSE audio.", error);
        audioEnabled = false;
        return null;
      }
    }
    if (audioContext.state === "suspended") {
      audioContext.resume().catch((error) => console.warn("Unable to resume ECLIPSE audio.", error));
    }
    return audioContext;
  }

  function playTone(frequency, endFrequency, duration, type, volume) {
    const audio = initializeAudio();
    if (!audio) return;
    try {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + duration);
    } catch (error) {
      console.warn("Unable to play an ECLIPSE sound effect.", error);
    }
  }

  function playSwapWhoosh() {
    const audio = initializeAudio();
    if (!audio) return;
    try {
      const duration = 0.22;
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < channel.length; i += 1) {
        channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length);
      }
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      source.buffer = buffer;
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1500, audio.currentTime);
      filter.frequency.exponentialRampToValueAtTime(280, audio.currentTime + duration);
      gain.gain.setValueAtTime(0.0001, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);
      source.start();
      source.stop(audio.currentTime + duration);
    } catch (error) {
      console.warn("Unable to play the ECLIPSE swap effect.", error);
    }
  }

  function playSound(name) {
    if (!audioEnabled) return;
    if (name === "jump") playTone(300, 610, 0.11, "triangle", 0.09);
    else if (name === "land") playTone(155, 95, 0.09, "sine", 0.075);
    else if (name === "swap") {
      playSwapWhoosh();
      playTone(420, 820, 0.2, "sine", 0.07);
    } else if (name === "blocked") playTone(170, 72, 0.17, "square", 0.055);
    else if (name === "switch") playTone(520, 760, 0.08, "square", 0.04);
    else if (name === "complete") {
      playTone(440, 660, 0.2, "sine", 0.07);
      window.setTimeout(() => playTone(660, 990, 0.25, "sine", 0.06), 110);
    }
  }

  function triggerCameraShake(strength, duration) {
    cameraShakeStrength = Math.max(cameraShakeStrength, strength);
    cameraShakeTime = Math.max(cameraShakeTime, duration);
  }

  function vibrateDevice(pattern) {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  }

  function setSquash(entity, scaleX, scaleY) {
    entity.scaleX = scaleX;
    entity.scaleY = scaleY;
  }

  function updateEntityEffects(entity, dt) {
    const blend = Math.min(1, dt * 13);
    entity.scaleX += (1 - entity.scaleX) * blend;
    entity.scaleY += (1 - entity.scaleY) * blend;
    entity.trailClock += dt;
    if (Math.abs(entity.vx) > 10 || Math.abs(entity.vy) > 20) {
      while (entity.trailClock >= 0.028) {
        entity.trailClock -= 0.028;
        entity.trail.unshift({ x: entity.x, y: entity.y, age: 0 });
      }
    } else {
      entity.trailClock = 0;
    }
    for (const sample of entity.trail) sample.age += dt;
    entity.trail = entity.trail.filter((sample) => sample.age < 0.18).slice(0, 5);
  }

  function makeEntity(x, y, kind) {
    return {
      x,
      y,
      width: 24,
      height: 30,
      vx: 0,
      vy: 0,
      grounded: false,
      kind,
      airSwapAvailable: true,
      anchored: false,
      coyoteTime: 0,
      jumpBufferTime: 0,
      scaleX: 1,
      scaleY: 1,
      trail: [],
      trailClock: 0
    };
  }

  function resetEntityVisual(entity) {
    entity.scaleX = 1;
    entity.scaleY = 1;
    entity.trail = [];
    entity.trailClock = 0;
  }

  function loadLevel(index, levelOverride = null) {
    levelIndex = index;
    selectedLevel = index;
    currentLevel = levelOverride || levels[levelIndex];
    player.x = currentLevel.spawn.player.x;
    player.y = currentLevel.spawn.player.y;
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.airSwapAvailable = true;
    player.coyoteTime = COYOTE_TIME;
    player.jumpBufferTime = 0;
    player.anchored = false;
    resetEntityVisual(player);
    shadow.x = currentLevel.spawn.shadow.x;
    shadow.y = currentLevel.spawn.shadow.y;
    shadow.vx = 0;
    shadow.vy = 0;
    shadow.grounded = true;
    shadow.coyoteTime = COYOTE_TIME;
    shadow.anchored = false;
    resetEntityVisual(shadow);
    crates = currentLevel.crates.map((crate) => ({
      ...crate,
      width: crate.width || 28,
      height: crate.height || 28,
      vx: 0,
      vy: 0,
      grounded: false,
      kind: "crate"
    }));
    platforms = currentLevel.platforms.map((platform) => ({
      ...platform,
      originX: platform.x,
      originY: platform.y,
      previousX: platform.x,
      previousY: platform.y,
      phase: platform.phase || 0
    }));
    particles = [];
    swapCount = 0;
    levelTimer = 0;
    deaths = 0;
    hitStop = 0;
    blockedFlash = 0;
    doorOpen = false;
    updateDoorState();
  }

  function beginGame(index = selectedLevel) {
    campaignFinished = false;
    editorTestMode = false;
    loadLevel(index);
    state = State.PLAYING;
  }

  function openEditor() {
    editorTestMode = false;
    platforms = [];
    doorOpen = false;
    const savedDraft = readEditorDraft();
    editorGrid = savedDraft ? savedDraft.grid : makeGrid();
    editorSpawn = savedDraft
      ? { player: savedDraft.player, shadow: savedDraft.shadow }
      : {
        player: { x: 64, y: 410 },
        shadow: { x: 640, y: 410 }
      };
    editorTool = "wall";
    state = State.EDITOR;
  }

  function startEditorTest() {
    if (!editorGrid) openEditor();
    const customLevel = {
      name: "Custom Test",
      hint: "Editor test — Escape returns to the editor.",
      grid: editorGrid.map((row) => row.slice()),
      spawn: {
        player: { ...editorSpawn.player },
        shadow: { ...editorSpawn.shadow }
      },
      crates: [],
      platforms: []
    };
    editorTestMode = true;
    campaignFinished = false;
    loadLevel(selectedLevel, customLevel);
    editorTestMode = true;
    state = State.PLAYING;
  }

  function advanceLevel() {
    if (levelIndex === levels.length - 1) {
      campaignFinished = true;
      beginGame(0);
      return;
    }
    editorTestMode = false;
    loadLevel(levelIndex + 1);
    state = State.PLAYING;
  }

  function tileAt(column, row) {
    if (column < 0 || column >= COLS || row < 0 || row >= ROWS) return Tile.WALL;
    if (state === State.EDITOR && editorGrid) return editorGrid[row][column];
    return currentLevel.grid[row][column];
  }

  function isSolid(tile, kind) {
    if (tile === Tile.WALL) return true;
    if (tile === Tile.DOOR) return !doorOpen;
    if (kind === "crate") return tile === Tile.SHADOW_GATE || tile === Tile.LIGHT_BEAM;
    if (kind === "player") return tile === Tile.SHADOW_GATE;
    if (kind === "shadow") return tile === Tile.LIGHT_BEAM;
    return false;
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x
      && a.y < b.y + b.height && a.y + a.height > b.y;
  }

  function collidesAt(entity, x, y, options = {}) {
    const minCol = Math.floor(x / TILE);
    const maxCol = Math.floor((x + entity.width - 0.001) / TILE);
    const minRow = Math.floor(y / TILE);
    const maxRow = Math.floor((y + entity.height - 0.001) / TILE);
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let column = minCol; column <= maxCol; column += 1) {
        if (isSolid(tileAt(column, row), entity.kind)) return true;
      }
    }

    const candidate = { x, y, width: entity.width, height: entity.height };
    if (!options.ignorePlatforms && platforms.some((platform) => rectsOverlap(candidate, platform))) return true;
    if (!options.ignoreCrates && crates.some((crate) => crate !== entity && rectsOverlap(candidate, crate))) return true;
    return false;
  }

  function resolveRect(entity, rect, amount, axis) {
    if (!rectsOverlap(entity, rect)) return false;
    if (axis === "x") {
      entity.x = amount > 0
        ? Math.min(entity.x, rect.x - entity.width)
        : Math.max(entity.x, rect.x + rect.width);
      entity.vx = 0;
    } else {
      if (amount > 0) {
        entity.y = Math.min(entity.y, rect.y - entity.height);
        entity.grounded = true;
      } else {
        entity.y = Math.max(entity.y, rect.y + rect.height);
      }
      entity.vy = 0;
    }
    return true;
  }

  function moveAxis(entity, amount, axis) {
    if (amount === 0) return 0;
    const start = axis === "x" ? entity.x : entity.y;
    if (axis === "x") entity.x += amount;
    else entity.y += amount;

    const minCol = Math.floor(entity.x / TILE);
    const maxCol = Math.floor((entity.x + entity.width - 0.001) / TILE);
    const minRow = Math.floor(entity.y / TILE);
    const maxRow = Math.floor((entity.y + entity.height - 0.001) / TILE);
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let column = minCol; column <= maxCol; column += 1) {
        if (!isSolid(tileAt(column, row), entity.kind)) continue;
        resolveRect(entity, {
          x: column * TILE,
          y: row * TILE,
          width: TILE,
          height: TILE
        }, amount, axis);
      }
    }

    for (const platform of platforms) resolveRect(entity, platform, amount, axis);

    for (const crate of crates) {
      if (crate === entity || !rectsOverlap(entity, crate)) continue;
      if (entity.kind === "player" && axis === "x") {
        const pushAmount = amount > 0
          ? entity.x + entity.width - crate.x
          : crate.x + crate.width - entity.x;
        const requestedPush = amount > 0 ? pushAmount : -pushAmount;
        const moved = moveAxis(crate, requestedPush, "x");
        const crateMoved = Math.abs(moved - requestedPush) < 0.001;
        if (crateMoved && !rectsOverlap(entity, crate)) continue;
      }
      resolveRect(entity, crate, amount, axis);
    }
    return (axis === "x" ? entity.x : entity.y) - start;
  }

  function updateEntity(entity, dt) {
    entity.grounded = false;
    entity.vy = Math.min(entity.vy + GRAVITY * dt, TERMINAL_VELOCITY);
    moveAxis(entity, entity.vx * dt, "x");
    moveAxis(entity, entity.vy * dt, "y");
  }

  function updateCrates(dt) {
    for (const crate of crates) {
      crate.grounded = false;
      crate.vy = Math.min(crate.vy + GRAVITY * dt, TERMINAL_VELOCITY);
      moveAxis(crate, crate.vx * dt, "x");
      crate.vx *= 0.82;
      if (Math.abs(crate.vx) < 4) crate.vx = 0;
      moveAxis(crate, crate.vy * dt, "y");
    }
  }

  function updatePlatforms(dt) {
    for (const platform of platforms) {
      const riders = [player, shadow, ...crates].filter((entity) =>
        !(entity.kind === "shadow" && entity.anchored)
        && Math.abs(entity.y + entity.height - platform.previousY) < 3
        && entity.x + entity.width > platform.previousX
        && entity.x < platform.previousX + platform.width
      );

      const phase = levelTimer * platform.speed + platform.phase;
      if (platform.axis === "x") platform.x = platform.originX + Math.sin(phase) * platform.range;
      else platform.y = platform.originY + Math.sin(phase) * platform.range;
      const dx = platform.x - platform.previousX;
      const dy = platform.y - platform.previousY;

      for (const rider of riders) {
        moveAxis(rider, dx, "x");
        moveAxis(rider, dy, "y");
      }
      platform.previousX = platform.x;
      platform.previousY = platform.y;
    }
  }

  function entityOnPlate(entity, column, row) {
    const plateX = column * TILE;
    const plateY = (row + 1) * TILE;
    return Math.abs(entity.y + entity.height - plateY) <= 3
      && entity.x + entity.width > plateX
      && entity.x < plateX + TILE;
  }

  function updateDoorState() {
    const wasOpen = doorOpen;
    let active = false;
    for (let row = 0; row < ROWS && !active; row += 1) {
      for (let column = 0; column < COLS && !active; column += 1) {
        if (tileAt(column, row) !== Tile.PRESSURE_PLATE) continue;
        active = [player, shadow, ...crates].some((entity) => entityOnPlate(entity, column, row));
      }
    }
    let occupied = false;
    if (wasOpen && !active) {
      for (let row = 0; row < ROWS && !occupied; row += 1) {
        for (let column = 0; column < COLS && !occupied; column += 1) {
          if (tileAt(column, row) !== Tile.DOOR) continue;
          const door = { x: column * TILE, y: row * TILE, width: TILE, height: TILE };
          occupied = [player, shadow, ...crates].some((entity) => rectsOverlap(entity, door));
        }
      }
    }
    doorOpen = active || occupied;
    if (wasOpen !== doorOpen && state === State.PLAYING) playSound("switch");
  }

  function spikeIsCovered(column, row) {
    const spike = { x: column * TILE, y: row * TILE, width: TILE, height: TILE };
    return crates.some((crate) => rectsOverlap(crate, spike));
  }

  function crateShieldsPlayer() {
    if (player.vx === 0) return false;
    return crates.some((crate) => {
      const touching = player.vx > 0
        ? Math.abs(player.x + player.width - crate.x) < 3
        : Math.abs(crate.x + crate.width - player.x) < 3;
      return touching && player.y + player.height > crate.y && player.y < crate.y + crate.height;
    });
  }

  function touchesSpikes(entity) {
    if (entity.kind === "player" && crateShieldsPlayer()) return false;
    const minCol = Math.floor(entity.x / TILE);
    const maxCol = Math.floor((entity.x + entity.width - 0.001) / TILE);
    const minRow = Math.floor(entity.y / TILE);
    const maxRow = Math.floor((entity.y + entity.height - 0.001) / TILE);
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let column = minCol; column <= maxCol; column += 1) {
        if (tileAt(column, row) === Tile.SPIKES && !spikeIsCovered(column, row)) return true;
      }
    }
    return false;
  }

  function spawnSwapBurst(x, y) {
    for (let i = 0; i < 20; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 230;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        lifetime: 0.35 + Math.random() * 0.45,
        size: 2 + Math.random() * 3
      });
    }
  }

  function trySwap() {
    if (state !== State.PLAYING || hitStop > 0) return;
    const airborne = !player.grounded;
    if (airborne && !player.airSwapAvailable) {
      blockedFlash = 0.2;
      hitStop = 0.05;
      triggerCameraShake(3, 0.14);
      vibrateDevice(18);
      playSound("blocked");
      return;
    }

    const playerDestination = { x: shadow.x, y: shadow.y };
    const shadowDestination = { x: player.x, y: player.y };
    if (
      collidesAt(player, playerDestination.x, playerDestination.y) ||
      collidesAt(shadow, shadowDestination.x, shadowDestination.y)
    ) {
      blockedFlash = 0.24;
      hitStop = 0.05;
      triggerCameraShake(4, 0.16);
      vibrateDevice(24);
      playSound("blocked");
      return;
    }

    spawnSwapBurst(player.x + player.width / 2, player.y + player.height / 2);
    spawnSwapBurst(shadow.x + shadow.width / 2, shadow.y + shadow.height / 2);
    [player.x, shadow.x] = [shadow.x, player.x];
    [player.y, shadow.y] = [shadow.y, player.y];
    [player.vx, shadow.vx] = [shadow.vx, player.vx];
    [player.vy, shadow.vy] = [shadow.vy, player.vy];
    player.grounded = false;
    shadow.grounded = false;
    shadow.anchored = false;
    swapCount += 1;
    if (airborne) player.airSwapAvailable = false;
    triggerCameraShake(2.5, 0.12);
    vibrateDevice(12);
    playSound("swap");
  }

  function handleDeath() {
    deaths += 1;
    hitStop = 0.05;
    triggerCameraShake(7, 0.22);
    vibrateDevice([35, 25, 45]);
    playSound("blocked");
    player.x = currentLevel.spawn.player.x;
    player.y = currentLevel.spawn.player.y;
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.airSwapAvailable = true;
    player.coyoteTime = COYOTE_TIME;
    player.jumpBufferTime = 0;
    resetEntityVisual(player);
    shadow.x = currentLevel.spawn.shadow.x;
    shadow.y = currentLevel.spawn.shadow.y;
    shadow.vx = 0;
    shadow.vy = 0;
    shadow.grounded = true;
    shadow.anchored = false;
    resetEntityVisual(shadow);
    for (const crate of crates) {
      const start = currentLevel.crates[crates.indexOf(crate)];
      crate.x = start.x;
      crate.y = start.y;
      crate.vx = 0;
      crate.vy = 0;
      crate.grounded = false;
    }
    swapCount = 0;
    particles = [];
    updateDoorState();
  }

  function getExitRect() {
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLS; column += 1) {
        if (tileAt(column, row) === Tile.EXIT) {
          return { x: column * TILE, y: row * TILE, width: TILE, height: TILE };
        }
      }
    }
    return null;
  }

  function isKeyDown(code) {
    return keys.has(code) || virtualKeys.has(code);
  }

  function returnToEditor() {
    editorTestMode = false;
    state = State.EDITOR;
    keys.clear();
    virtualKeys.clear();
    virtualPointers.clear();
  }

  function recordLevelCompletion() {
    if (editorTestMode) return;
    const previousTime = saveData.bestTimes[levelIndex];
    const previousSwaps = saveData.fewestSwaps[levelIndex];
    if (previousTime === null || levelTimer < previousTime) saveData.bestTimes[levelIndex] = levelTimer;
    if (previousSwaps === null || swapCount < previousSwaps) saveData.fewestSwaps[levelIndex] = swapCount;
    saveData.unlockedLevel = Math.max(saveData.unlockedLevel, Math.min(levels.length, levelIndex + 2));
    writeSaveData();
  }

  function update(dt) {
    elapsed += dt;
    if (cameraShakeTime > 0) {
      cameraShakeTime = Math.max(0, cameraShakeTime - dt);
      if (cameraShakeTime === 0) cameraShakeStrength = 0;
    }

    if (state === State.EDITOR) {
      if (pressed.has("Escape")) state = State.MENU;
      return;
    }

    if (state === State.MENU) {
      let nextLevel = selectedLevel;
      if (pressed.has("ArrowLeft")) nextLevel -= 1;
      else if (pressed.has("ArrowRight")) nextLevel += 1;
      else if (pressed.has("ArrowUp")) nextLevel -= 5;
      else if (pressed.has("ArrowDown")) nextLevel += 5;
      selectedLevel = Math.max(0, Math.min(saveData.unlockedLevel - 1, nextLevel));
    }

    blockedFlash = Math.max(0, blockedFlash - dt);

    if (pressed.has("Enter")) {
      if (state === State.MENU) beginGame(selectedLevel);
      else if (state === State.GAME_OVER) {
        if (editorTestMode) returnToEditor();
        else beginGame(levelIndex);
      }
      else if (state === State.LEVEL_COMPLETE) {
        if (editorTestMode) returnToEditor();
        else if (campaignFinished) beginGame(0);
        else advanceLevel();
      } else if (state === State.PAUSED) {
        state = State.PLAYING;
      }
    }
    if (state === State.PAUSED && (pressed.has("Escape") || pressed.has("KeyP"))) {
      state = State.PLAYING;
      return;
    }
    if (state === State.PLAYING && (pressed.has("Escape") || pressed.has("KeyP"))) {
      if (editorTestMode) returnToEditor();
      else state = State.PAUSED;
      return;
    }
    if (
      (state === State.PLAYING || state === State.PAUSED || state === State.GAME_OVER)
      && pressed.has("KeyR")
    ) {
      if (editorTestMode) startEditorTest();
      else {
        loadLevel(levelIndex);
        state = State.PLAYING;
      }
      return;
    }
    if (state !== State.PLAYING) return;

    if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - dt);
      if (hitStop === 0 && deaths >= MAX_DEATHS) state = State.GAME_OVER;
      return;
    }

    particles = particles.filter((particle) => {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 220 * dt;
      return particle.age < particle.lifetime;
    });
    levelTimer += dt;
    updatePlatforms(dt);
    if (pressed.has("KeyS") || pressed.has("ShiftLeft") || pressed.has("ShiftRight")) {
      shadow.anchored = !shadow.anchored;
      if (shadow.anchored) {
        shadow.vx = 0;
        shadow.vy = 0;
      }
    }

    const direction = (isKeyDown("ArrowRight") || isKeyDown("KeyD") ? 1 : 0)
      - (isKeyDown("ArrowLeft") || isKeyDown("KeyA") ? 1 : 0);
    player.vx = direction * PLAYER_SPEED;
    shadow.vx = shadow.anchored ? 0 : -direction * PLAYER_SPEED * SHADOW_SPEED_FACTOR;

    const playerWasGrounded = player.grounded;
    const shadowWasGrounded = shadow.grounded;
    player.coyoteTime = player.grounded
      ? COYOTE_TIME
      : Math.max(0, player.coyoteTime - dt);
    const jumpPressed = pressed.has("ArrowUp") || pressed.has("KeyW") || virtualKeys.has("ArrowUp");
    player.jumpBufferTime = jumpPressed
      ? JUMP_BUFFER_TIME
      : Math.max(0, player.jumpBufferTime - dt);
    if (player.jumpBufferTime > 0 && (player.grounded || player.coyoteTime > 0)) {
      player.vy = -JUMP_SPEED;
      player.grounded = false;
      player.coyoteTime = 0;
      player.jumpBufferTime = 0;
      setSquash(player, 0.8, 1.24);
      setSquash(shadow, 0.86, 1.16);
      playSound("jump");
    }
    if (pressed.has("Space") || pressed.has("KeyE")) trySwap();

    updateCrates(dt);
    updateEntity(player, dt);
    if (!shadow.anchored) updateEntity(shadow, dt);
    if (!playerWasGrounded && player.grounded) {
      setSquash(player, 1.26, 0.72);
      playSound("land");
    }
    if (!shadowWasGrounded && shadow.grounded) setSquash(shadow, 1.22, 0.76);
    updateEntityEffects(player, dt);
    updateEntityEffects(shadow, dt);
    if (player.grounded) player.airSwapAvailable = true;
    updateDoorState();

    if (touchesSpikes(player) || touchesSpikes(shadow)) {
      handleDeath();
      return;
    }

    const exit = getExitRect();
    if (exit && rectsOverlap(player, exit)) {
      state = State.LEVEL_COMPLETE;
      campaignFinished = !editorTestMode && levelIndex === levels.length - 1;
      recordLevelCompletion();
      playSound("complete");
    }
  }

  function roundRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
  }

  function drawBackground() {
    ctx.fillStyle = "#101320";
    ctx.fillRect(-16, -16, WIDTH + 32, HEIGHT + 32);
    const glow = ctx.createRadialGradient(WIDTH * 0.53, HEIGHT * 0.6, 40, WIDTH * 0.53, HEIGHT * 0.6, 470);
    glow.addColorStop(0, "rgba(54, 53, 96, 0.20)");
    glow.addColorStop(1, "rgba(15, 17, 29, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = "rgba(157, 166, 207, 0.035)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= HEIGHT; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(WIDTH, y + 0.5);
      ctx.stroke();
    }
  }

  function drawWall(x, y) {
    const gradient = ctx.createLinearGradient(x, y, x + TILE, y + TILE);
    gradient.addColorStop(0, "#272b40");
    gradient.addColorStop(1, "#1c2031");
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = "rgba(171, 179, 221, 0.12)";
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
    ctx.fillStyle = "rgba(205, 211, 245, 0.07)";
    ctx.fillRect(x + 1, y + 1, TILE - 2, 2);
  }

  function drawGate(x, y) {
    ctx.fillStyle = "rgba(112, 82, 183, 0.34)";
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = "rgba(181, 143, 255, 0.42)";
    ctx.fillRect(x + 4, y, 2, TILE);
    ctx.fillRect(x + TILE - 6, y, 2, TILE);
    ctx.strokeStyle = "rgba(193, 159, 255, 0.65)";
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
    for (let stripe = 8; stripe < TILE; stripe += 10) {
      ctx.fillStyle = "rgba(210, 187, 255, 0.18)";
      ctx.fillRect(x + 8, y + stripe, TILE - 16, 1);
    }
  }

  function drawBeam(x, y) {
    ctx.fillStyle = "rgba(255, 194, 75, 0.13)";
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = "rgba(255, 199, 89, 0.56)";
    ctx.fillRect(x + 17, y, 6, TILE);
    ctx.fillStyle = "rgba(255, 237, 177, 0.9)";
    ctx.fillRect(x + 19, y, 2, TILE);
    ctx.strokeStyle = "rgba(255, 210, 109, 0.38)";
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
  }

  function drawSpikes(x, y) {
    ctx.fillStyle = "#ed7181";
    ctx.beginPath();
    ctx.moveTo(x, y + TILE);
    ctx.lineTo(x + TILE * 0.25, y + 10);
    ctx.lineTo(x + TILE * 0.5, y + TILE);
    ctx.lineTo(x + TILE * 0.75, y + 10);
    ctx.lineTo(x + TILE, y + TILE);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 228, 231, 0.62)";
    ctx.beginPath();
    ctx.moveTo(x + 8, y + TILE);
    ctx.lineTo(x + TILE * 0.25, y + 10);
    ctx.lineTo(x + TILE * 0.4, y + TILE);
    ctx.closePath();
    ctx.fill();
  }

  function drawExit(x, y) {
    const pulse = 0.65 + Math.sin(elapsed * 3) * 0.12;
    ctx.save();
    ctx.shadowColor = "#8fffd0";
    ctx.shadowBlur = 20;
    ctx.fillStyle = `rgba(111, 255, 196, ${pulse * 0.18})`;
    roundRect(x + 5, y + 2, TILE - 10, TILE - 2, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(143, 255, 210, ${pulse})`;
    ctx.lineWidth = 2;
    roundRect(x + 10, y + 5, TILE - 20, TILE - 5, 10);
    ctx.stroke();
    ctx.fillStyle = "#9effd5";
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + 18, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlate(x, y) {
    const active = doorOpen;
    ctx.fillStyle = active ? "#94ffca" : "#c79cff";
    roundRect(x + 5, y + 33, TILE - 10, 5, 2);
    ctx.fill();
    ctx.fillStyle = active ? "rgba(148, 255, 202, 0.24)" : "rgba(199, 156, 255, 0.18)";
    ctx.fillRect(x + 8, y + 38, TILE - 16, 2);
  }

  function drawDoor(x, y) {
    if (doorOpen) {
      ctx.fillStyle = "rgba(130, 255, 193, 0.10)";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = "rgba(130, 255, 193, 0.35)";
      ctx.setLineDash([4, 5]);
      ctx.strokeRect(x + 4.5, y + 0.5, TILE - 9, TILE - 1);
      ctx.setLineDash([]);
      return;
    }
    ctx.fillStyle = "#45495b";
    ctx.fillRect(x + 4, y, TILE - 8, TILE);
    ctx.fillStyle = "#7b8091";
    ctx.fillRect(x + 8, y + 3, 3, TILE - 6);
    ctx.fillStyle = "#242838";
    ctx.fillRect(x + 14, y + 3, TILE - 24, TILE - 6);
    ctx.fillStyle = "#e5bd68";
    ctx.beginPath();
    ctx.arc(x + TILE - 12, y + TILE / 2, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(220, 226, 242, 0.38)";
    ctx.strokeRect(x + 4.5, y + 0.5, TILE - 9, TILE - 1);
  }

  function drawLevel() {
    for (let row = 0; row < ROWS; row += 1) {
      for (let column = 0; column < COLS; column += 1) {
        const tile = tileAt(column, row);
        const x = GRID_X + column * TILE;
        const y = GRID_Y + row * TILE;
        if (tile === Tile.WALL) drawWall(x, y);
        else if (tile === Tile.SHADOW_GATE) drawGate(x, y);
        else if (tile === Tile.LIGHT_BEAM) drawBeam(x, y);
        else if (tile === Tile.SPIKES) drawSpikes(x, y);
        else if (tile === Tile.EXIT) drawExit(x, y);
        else if (tile === Tile.PRESSURE_PLATE) drawPlate(x, y);
        else if (tile === Tile.DOOR) drawDoor(x, y);
      }
    }
    for (const platform of platforms) drawPlatform(platform);
  }

  function drawPlatform(platform) {
    const x = GRID_X + platform.x;
    const y = GRID_Y + platform.y;
    ctx.save();
    ctx.shadowColor = "#9e8cff";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#5f5b83";
    roundRect(x, y, platform.width, platform.height, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#c5b9ff";
    ctx.fillRect(x + 6, y + 2, platform.width - 12, 2);
    ctx.restore();
  }

  function drawCrate(crate) {
    const x = GRID_X + crate.x;
    const y = GRID_Y + crate.y;
    ctx.save();
    ctx.shadowColor = "rgba(255, 187, 112, 0.4)";
    ctx.shadowBlur = 8;
    const gradient = ctx.createLinearGradient(x, y, x + crate.width, y + crate.height);
    gradient.addColorStop(0, "#bd8250");
    gradient.addColorStop(1, "#704c3d");
    ctx.fillStyle = gradient;
    roundRect(x, y, crate.width, crate.height, 4);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 220, 164, 0.55)";
    ctx.strokeRect(x + 3.5, y + 3.5, crate.width - 7, crate.height - 7);
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5);
    ctx.lineTo(x + crate.width - 5, y + crate.height - 5);
    ctx.moveTo(x + crate.width - 5, y + 5);
    ctx.lineTo(x + 5, y + crate.height - 5);
    ctx.stroke();
    ctx.restore();
  }

  function drawEntity(entity) {
    const x = -entity.width / 2;
    const y = -entity.height;
    ctx.save();
    ctx.translate(GRID_X + entity.x + entity.width / 2, GRID_Y + entity.y + entity.height);
    ctx.scale(entity.scaleX, entity.scaleY);
    if (entity.kind === "player") {
      const ready = player.grounded || player.airSwapAvailable;
      ctx.shadowColor = blockedFlash > 0 ? "#ff586f" : "#c2b5ff";
      ctx.shadowBlur = blockedFlash > 0 ? 20 : 16;
      ctx.fillStyle = blockedFlash > 0 ? "#ff8996" : "#f4f3ff";
      roundRect(x, y, entity.width, entity.height, 4);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#a9a0ff";
      ctx.fillRect(x + 5, y + 7, 3, 3);
      ctx.fillRect(x + 16, y + 7, 3, 3);
      ctx.strokeStyle = ready ? "#b9aaff" : "#74778d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, y - 7, 4, -Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = ready ? "#c9beff" : "#777b8f";
      ctx.beginPath();
      ctx.arc(0, y - 7, 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = entity.anchored ? 0.9 : 0.72;
      ctx.shadowColor = entity.anchored ? "#a4f6c6" : "#8470c9";
      ctx.shadowBlur = entity.anchored ? 18 : 12;
      ctx.fillStyle = "#171522";
      roundRect(x, y, entity.width, entity.height, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = entity.anchored ? "rgba(164, 246, 198, 0.85)" : "rgba(179, 158, 255, 0.62)";
      ctx.lineWidth = 1;
      roundRect(x + 0.5, y + 0.5, entity.width - 1, entity.height - 1, 5);
      ctx.stroke();
      ctx.fillStyle = "rgba(180, 161, 255, 0.7)";
      ctx.fillRect(x + 5, y + 8, 3, 2);
      ctx.fillRect(x + 16, y + 8, 3, 2);
    }
    ctx.restore();
  }

  function drawMotionTrails() {
    for (const entity of [shadow, player]) {
      ctx.save();
      for (const sample of entity.trail) {
        ctx.globalAlpha = Math.max(0, 1 - sample.age / 0.18) * 0.22;
        ctx.fillStyle = entity.kind === "player" ? "#d9d4ff" : "#9b82e8";
        ctx.fillRect(
          GRID_X + sample.x,
          GRID_Y + sample.y,
          entity.width,
          entity.height
        );
      }
      ctx.restore();
    }
  }

  function drawAmbientLighting() {
    const playerX = GRID_X + player.x + player.width / 2;
    const playerY = GRID_Y + player.y + player.height / 2;
    const shadowX = GRID_X + shadow.x + shadow.width / 2;
    const shadowY = GRID_Y + shadow.y + shadow.height / 2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    let light = ctx.createRadialGradient(playerX, playerY, 2, playerX, playerY, 150);
    light.addColorStop(0, "rgba(255, 211, 157, 0.18)");
    light.addColorStop(0.45, "rgba(255, 185, 132, 0.07)");
    light.addColorStop(1, "rgba(255, 185, 132, 0)");
    ctx.fillStyle = light;
    ctx.fillRect(playerX - 150, playerY - 150, 300, 300);

    ctx.globalCompositeOperation = "multiply";
    const vignette = ctx.createRadialGradient(shadowX, shadowY, 4, shadowX, shadowY, 135);
    vignette.addColorStop(0, "rgba(11, 7, 27, 0.12)");
    vignette.addColorStop(0.58, "rgba(11, 7, 27, 0.2)");
    vignette.addColorStop(1, "rgba(11, 7, 27, 0)");
    ctx.fillStyle = vignette;
    ctx.fillRect(shadowX - 135, shadowY - 135, 270, 270);
    ctx.restore();
  }

  function drawTether() {
    const x1 = GRID_X + player.x + player.width / 2;
    const y1 = GRID_Y + player.y + player.height / 2;
    const x2 = GRID_X + shadow.x + shadow.width / 2;
    const y2 = GRID_Y + shadow.y + shadow.height / 2;
    ctx.save();
    ctx.strokeStyle = shadow.anchored ? "rgba(164, 246, 198, 0.22)" : "rgba(175, 158, 255, 0.16)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawParticles() {
    for (const particle of particles) {
      const alpha = Math.max(0, 1 - particle.age / particle.lifetime);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.age < 0.25 ? "#c6b8ff" : "#8fffd0";
      ctx.fillRect(
        GRID_X + particle.x - particle.size / 2,
        GRID_Y + particle.y - particle.size / 2,
        particle.size,
        particle.size
      );
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = "500 11px 'DM Mono', monospace";
    ctx.fillStyle = "#aeb3c9";
    ctx.fillText(`LVL ${String(levelIndex + 1).padStart(2, "0")}/${levels.length}`, GRID_X, 17);
    ctx.fillStyle = "#f3f4ff";
    ctx.font = "11px 'Space Grotesk', sans-serif";
    ctx.fillText(currentLevel.name.toUpperCase(), GRID_X + 98, 17);

    const chargeX = GRID_X + 352;
    ctx.strokeStyle = player.grounded || player.airSwapAvailable ? "#b9aaff" : "#656a80";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(chargeX, 17, 6, 0, Math.PI * 2);
    ctx.stroke();
    if (player.grounded || player.airSwapAvailable) {
      ctx.fillStyle = "#c9beff";
      ctx.beginPath();
      ctx.arc(chargeX, 17, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#aeb3c9";
    ctx.font = "11px 'DM Mono', monospace";
    ctx.fillText(`SWAPS ${String(swapCount).padStart(2, "0")}`, chargeX + 14, 17);
    if (shadow.anchored) {
      ctx.fillStyle = "#a4f6c6";
      ctx.fillText("ANCHOR ON", chargeX + 106, 17);
    }
    ctx.fillStyle = "#aeb3c9";
    ctx.fillText(`RESETS ${String(deaths).padStart(2, "0")}`, chargeX + 198, 17);
    const minutes = Math.floor(levelTimer / 60);
    const seconds = Math.floor(levelTimer % 60);
    const tenths = Math.floor((levelTimer % 1) * 10);
    ctx.textAlign = "right";
    ctx.fillStyle = "#aeb3c9";
    ctx.fillText(`${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`, WIDTH - GRID_X, 17);
    ctx.textAlign = "left";
    ctx.fillStyle = "#8d92aa";
    ctx.font = "9px 'DM Mono', monospace";
    ctx.fillText(currentLevel.hint.toUpperCase(), GRID_X, HEIGHT - 11);
  }

  function drawOverlay(title, subtitle, prompt, accent) {
    ctx.fillStyle = "rgba(8, 10, 19, 0.78)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = accent;
    ctx.font = "11px 'DM Mono', monospace";
    ctx.fillText(`LEVEL ${String(levelIndex + 1).padStart(2, "0")} / ${levels.length}  ·  ${currentLevel.name.toUpperCase()}`, WIDTH / 2, 184);
    ctx.fillStyle = "#f3f4ff";
    ctx.font = "700 43px 'Space Grotesk', sans-serif";
    ctx.fillText(title, WIDTH / 2, 235);
    ctx.fillStyle = "#b4b8cb";
    ctx.font = "15px 'Space Grotesk', sans-serif";
    ctx.fillText(subtitle, WIDTH / 2, 278);
    ctx.fillStyle = accent;
    ctx.font = "500 12px 'DM Mono', monospace";
    ctx.fillText(prompt, WIDTH / 2, 334);
    ctx.textAlign = "left";
  }

  function drawCanvasButton(label, x, y, width, height, action, options = {}) {
    const disabled = Boolean(options.disabled);
    ctx.save();
    ctx.fillStyle = disabled
      ? "rgba(28, 30, 43, 0.72)"
      : options.selected
        ? "rgba(128, 112, 221, 0.25)"
        : "rgba(28, 31, 47, 0.94)";
    ctx.strokeStyle = disabled
      ? "rgba(107, 111, 133, 0.24)"
      : options.selected
        ? "rgba(190, 177, 255, 0.78)"
        : "rgba(151, 155, 184, 0.36)";
    ctx.lineWidth = 1;
    roundRect(x, y, width, height, 5);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = disabled ? "#686c80" : options.selected ? "#f2efff" : "#cbd0e2";
    ctx.font = options.small ? "8px 'DM Mono', monospace" : "500 11px 'DM Mono', monospace";
    if (options.subtitle) {
      ctx.fillText(label, x + width / 2, y + height * 0.36, width - 8);
      ctx.fillStyle = disabled ? "#5d6072" : options.selected ? "#c7baff" : "#8e94ac";
      ctx.font = "8px 'DM Mono', monospace";
      ctx.fillText(options.subtitle, x + width / 2, y + height * 0.73, width - 8);
    } else {
      ctx.fillText(label, x + width / 2, y + height / 2, width - 8);
    }
    ctx.restore();
    if (!disabled) menuTargets.push({ x, y, width, height, action });
  }

  function drawMenuScreen() {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f3f4ff";
    ctx.font = "700 54px 'Space Grotesk', sans-serif";
    ctx.fillText("ECLIPSE", WIDTH / 2, 64);
    ctx.fillStyle = "#a9a0ff";
    ctx.font = "10px 'DM Mono', monospace";
    ctx.fillText("A SHADOW-SWAP PUZZLE", WIDTH / 2, 104);

    drawCanvasButton(
      `START GAME  ·  LEVEL ${String(selectedLevel + 1).padStart(2, "0")}`,
      WIDTH / 2 - 145, 126, 290, 42,
      { type: "start" },
      { selected: true }
    );
    ctx.fillStyle = "#8c91aa";
    ctx.font = "9px 'DM Mono', monospace";
    ctx.fillText(`SELECT LEVEL  ·  ${saveData.unlockedLevel} / ${levels.length} UNLOCKED`, WIDTH / 2, 193);

    const buttonWidth = 112;
    const buttonHeight = 45;
    const gap = 8;
    const startX = (WIDTH - (buttonWidth * 5 + gap * 4)) / 2;
    for (let index = 0; index < levels.length; index += 1) {
      const unlocked = index < saveData.unlockedLevel;
      const bestSwaps = saveData.fewestSwaps[index];
      const stars = getStarRating(index, bestSwaps);
      const bestTime = saveData.bestTimes[index];
      const starText = bestSwaps === null
        ? (unlocked ? "NEW" : "LOCKED")
        : `${"★".repeat(stars)}${"☆".repeat(3 - stars)}  ${bestTime === null ? "—" : `${bestTime.toFixed(1)}s`}`;
      const row = Math.floor(index / 5);
      const column = index % 5;
      drawCanvasButton(
        `${String(index + 1).padStart(2, "0")}  ${levels[index].name}`,
        startX + column * (buttonWidth + gap),
        207 + row * 52,
        buttonWidth,
        buttonHeight,
        { type: "level", index },
        {
          disabled: !unlocked,
          selected: selectedLevel === index,
          small: true,
          subtitle: starText
        }
      );
    }

    drawCanvasButton(
      "LEVEL EDITOR", 176, 322, 190, 36,
      { type: "editor" }
    );
    drawCanvasButton(
      `TOUCH ${touchControlsEnabled ? "ON" : "OFF"}`, 385, 322, 190, 36,
      { type: "touch" }
    );
    drawCanvasButton(
      `AUDIO ${audioEnabled ? "ON" : "OFF"}`, 594, 322, 190, 36,
      { type: "audio" }
    );

    ctx.fillStyle = "#9da2b8";
    ctx.font = "10px 'DM Mono', monospace";
    ctx.fillText("MOVE A/D · JUMP W/↑ · SWAP SPACE/E · ANCHOR S · PAUSE ESC/P", WIDTH / 2, 391);
    ctx.fillStyle = "#686e85";
    ctx.font = "9px 'DM Mono', monospace";
    ctx.fillText("LEVEL RECORDS AND UNLOCKS SAVE AUTOMATICALLY", WIDTH / 2, 421);
    ctx.textAlign = "left";
  }

  function drawPauseScreen() {
    ctx.fillStyle = "rgba(8, 10, 19, 0.82)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f3f4ff";
    ctx.font = "700 38px 'Space Grotesk', sans-serif";
    ctx.fillText("PAUSED", WIDTH / 2, 158);
    ctx.fillStyle = "#aeb3c9";
    ctx.font = "12px 'DM Mono', monospace";
    ctx.fillText("TAKE A BREATH. THE SHADOW CAN WAIT.", WIDTH / 2, 196);
    drawCanvasButton("RESUME", WIDTH / 2 - 110, 231, 220, 40, { type: "resume" }, { selected: true });
    drawCanvasButton("RESTART LEVEL", WIDTH / 2 - 110, 281, 220, 40, { type: "restart" });
    drawCanvasButton("MAIN MENU", WIDTH / 2 - 110, 331, 220, 40, { type: "main-menu" });
    ctx.fillStyle = "#777d94";
    ctx.font = "9px 'DM Mono', monospace";
    ctx.fillText("ESC / P TO RESUME  ·  R TO RESTART", WIDTH / 2, 402);
    ctx.textAlign = "left";
  }

  function drawEditorSpawns() {
    for (const [kind, spawn] of [["PLAYER", editorSpawn.player], ["SHADOW", editorSpawn.shadow]]) {
      const centerX = GRID_X + spawn.x + 12;
      const centerY = GRID_Y + spawn.y + 15;
      ctx.save();
      ctx.fillStyle = kind === "PLAYER" ? "rgba(244, 243, 255, 0.82)" : "rgba(163, 143, 226, 0.82)";
      ctx.shadowColor = kind === "PLAYER" ? "#d8c8a9" : "#ad95ff";
      ctx.shadowBlur = 12;
      ctx.fillRect(centerX - 7, centerY - 10, 14, 20);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#e5e5f2";
      ctx.font = "8px 'DM Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(kind, centerX, centerY - 18);
      ctx.restore();
    }
  }

  function drawEditorScreen() {
    drawBackground();
    drawLevel();
    drawEditorSpawns();
    ctx.fillStyle = "rgba(9, 11, 20, 0.96)";
    ctx.fillRect(0, 0, WIDTH, 30);
    const entries = [
      ...EDITOR_PALETTE.map((tool) => ({ id: tool.id, label: tool.label })),
      { id: "test", label: "TEST" },
      { id: "menu", label: "MENU" }
    ];
    const buttonWidth = 72;
    const gap = 3;
    const startX = (WIDTH - (buttonWidth * entries.length + gap * (entries.length - 1))) / 2;
    entries.forEach((entry, index) => {
      const x = startX + index * (buttonWidth + gap);
      const active = editorTool === entry.id;
      ctx.fillStyle = active ? "rgba(128, 112, 221, 0.35)" : "rgba(31, 34, 50, 0.92)";
      ctx.strokeStyle = active ? "rgba(190, 177, 255, 0.82)" : "rgba(151, 155, 184, 0.32)";
      ctx.lineWidth = 1;
      roundRect(x, 2, buttonWidth, 25, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = active ? "#f2efff" : "#b5bbd0";
      ctx.font = "8px 'DM Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(entry.label, x + buttonWidth / 2, 14);
      const action = entry.id === "test"
        ? { type: "editor-test" }
        : entry.id === "menu"
          ? { type: "editor-menu" }
          : { type: "editor-tool", tool: entry.id };
      menuTargets.push({ x, y: 2, width: buttonWidth, height: 25, action });
    });
    ctx.fillStyle = "#9298b2";
    ctx.font = "9px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("CLICK AN INTERIOR TILE TO PAINT · TEST PLAY WITH YOUR CUSTOM LEVEL · ESC TO MENU", WIDTH / 2, HEIGHT - 13);
    ctx.textAlign = "left";
  }

  function drawGameScene() {
    drawBackground();
    drawHud();
    drawLevel();
    drawAmbientLighting();
    drawTether();
    drawMotionTrails();
    for (const crate of crates) drawCrate(crate);
    drawParticles();
    drawEntity(shadow);
    drawEntity(player);
  }

  function drawTouchControls() {
    const controls = touchControlRects();
    ctx.save();
    for (const control of controls) {
      ctx.fillStyle = "rgba(190, 185, 232, 0.09)";
      ctx.strokeStyle = "rgba(220, 215, 255, 0.34)";
      ctx.lineWidth = 1.25;
      roundRect(control.x, control.y, control.width, control.height, Math.min(18, control.width * 0.22));
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(240, 239, 255, 0.78)";
      const fontSize = control.label.length > 3
        ? Math.max(14, Math.round(control.width * 0.18))
        : Math.max(24, Math.round(control.width * 0.42));
      ctx.font = control.label.length > 3
        ? `${fontSize}px 'DM Mono', monospace`
        : `${fontSize}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(control.label, control.x + control.width / 2, control.y + control.height / 2);
    }
    ctx.restore();
  }

  function touchControlRects() {
    const bounds = canvas.getBoundingClientRect();
    const canvasWidth = bounds.width || WIDTH;
    const size = Math.max(52, Math.min(136, Math.round(44 * WIDTH / canvasWidth)));
    const gap = 4;
    const margin = 12;
    const bottomY = HEIGHT - size - margin;
    const jumpY = Math.min(bottomY - size - gap, HEIGHT - 180);
    return [
      { x: margin, y: bottomY, width: size, height: size, label: "◀", key: "ArrowLeft" },
      { x: margin + size + gap, y: bottomY, width: size, height: size, label: "▶", key: "ArrowRight" },
      { x: margin, y: jumpY, width: size, height: size, label: "JUMP", key: "ArrowUp", tap: true },
      { x: WIDTH - margin - size * 2 - gap, y: bottomY, width: size, height: size, label: "SWAP", key: "Space", tap: true },
      { x: WIDTH - margin - size, y: bottomY, width: size, height: size, label: "ANCHOR", key: "KeyS", tap: true }
    ];
  }

  function drawCompletionScreen() {
    if (editorTestMode) {
      drawOverlay("TEST COMPLETE", "Your custom level reaches the exit.", "PRESS ENTER OR CLICK TO RETURN TO THE EDITOR", "#8fffd0");
      drawCanvasButton("BACK TO EDITOR", WIDTH / 2 - 115, 361, 230, 38, { type: "editor-return" });
      return;
    }
    if (campaignFinished) {
      drawOverlay("CAMPAIGN COMPLETE", "You crossed all ten divides.", "PRESS ENTER TO RETURN TO LEVEL SELECT", "#8fffd0");
    } else {
      const swapLabel = swapCount === 1 ? "swap" : "swaps";
      drawOverlay("LEVEL CLEARED", `${currentLevel.name} · ${levelTimer.toFixed(1)} seconds · ${swapCount} ${swapLabel}`, "PRESS ENTER OR CLICK TO CONTINUE", "#8fffd0");
    }
    drawCanvasButton(campaignFinished ? "LEVEL SELECT" : "NEXT LEVEL", WIDTH / 2 - 115, 361, 230, 38, { type: "continue" });
  }

  function drawGameOverScreen() {
    if (editorTestMode) {
      drawOverlay("TEST RESET", "This custom layout needs another try.", "PRESS ENTER OR CLICK TO RETURN TO THE EDITOR", "#ff8996");
      drawCanvasButton("BACK TO EDITOR", WIDTH / 2 - 115, 361, 230, 38, { type: "editor-return" });
      return;
    }
    drawOverlay("LOST IN THE DARK", "This level claimed too many attempts.", "PRESS ENTER OR CLICK TO RETRY THIS LEVEL", "#ff8996");
    drawCanvasButton("RETRY LEVEL", WIDTH / 2 - 115, 361, 230, 38, { type: "retry" });
  }

  function render() {
    menuTargets = [];
    announceGameState();
    ctx.save();
    if (cameraShakeTime > 0 && state !== State.MENU && state !== State.EDITOR) {
      const fade = Math.min(1, cameraShakeTime / 0.22);
      ctx.translate(
        (Math.random() - 0.5) * cameraShakeStrength * 2 * fade,
        (Math.random() - 0.5) * cameraShakeStrength * 2 * fade
      );
    }

    if (state === State.MENU) {
      drawBackground();
      drawMenuScreen();
    } else if (state === State.EDITOR) {
      drawEditorScreen();
    } else {
      drawGameScene();
      if (state === State.PAUSED) drawPauseScreen();
      else if (state === State.LEVEL_COMPLETE) drawCompletionScreen();
      else if (state === State.GAME_OVER) drawGameOverScreen();
      else if (hitStop > 0) {
        ctx.fillStyle = "rgba(255, 77, 104, 0.11)";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
      if (state === State.PLAYING && touchControlsEnabled) drawTouchControls();
    }
    ctx.restore();
  }

  let lastAnnouncedState = "";

  function announceGameState() {
    const status = document.getElementById("game-status");
    if (!status) return;
    const announcement = state === State.MENU
      ? "Eclipse main menu. Choose a level or start the game."
      : state === State.EDITOR
        ? "Level editor. Choose a tool and click a tile. Press Escape for the menu."
        : state === State.PAUSED
          ? "Game paused."
          : state === State.LEVEL_COMPLETE
            ? `Level complete. ${currentLevel.name}.`
            : state === State.GAME_OVER
              ? "Level ended. Restart or return to the menu."
              : `Level ${levelIndex + 1}. ${currentLevel.name}. Playing.`;
    const stateKey = `${state}:${levelIndex}:${currentLevel.name}`;
    if (stateKey !== lastAnnouncedState) {
      status.textContent = announcement;
      lastAnnouncedState = stateKey;
    }
  }

  function canvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * HEIGHT / bounds.height
    };
  }

  function actionAt(point) {
    for (let index = menuTargets.length - 1; index >= 0; index -= 1) {
      const target = menuTargets[index];
      if (
        point.x >= target.x && point.x <= target.x + target.width
        && point.y >= target.y && point.y <= target.y + target.height
      ) return target.action;
    }
    return null;
  }

  function handleCanvasAction(action) {
    if (!action) return;
    if (action.type === "start") beginGame(selectedLevel);
    else if (action.type === "level") {
      if (action.index < saveData.unlockedLevel) selectedLevel = action.index;
    } else if (action.type === "editor") openEditor();
    else if (action.type === "touch") {
      touchControlsEnabled = !touchControlsEnabled;
      saveData.touchControls = touchControlsEnabled;
      writeSaveData();
    } else if (action.type === "audio") {
      audioEnabled = !audioEnabled;
      saveData.audioEnabled = audioEnabled;
      writeSaveData();
      if (audioEnabled) initializeAudio();
    } else if (action.type === "resume") state = State.PLAYING;
    else if (action.type === "restart") {
      if (editorTestMode) startEditorTest();
      else {
        loadLevel(levelIndex);
        state = State.PLAYING;
      }
    } else if (action.type === "main-menu") {
      selectedLevel = levelIndex;
      editorTestMode = false;
      state = State.MENU;
      keys.clear();
      virtualKeys.clear();
      virtualPointers.clear();
    } else if (action.type === "continue") {
      if (editorTestMode) returnToEditor();
      else if (campaignFinished) beginGame(0);
      else advanceLevel();
    } else if (action.type === "retry") {
      if (editorTestMode) returnToEditor();
      else beginGame(levelIndex);
    } else if (action.type === "editor-return") returnToEditor();
    else if (action.type === "editor-test") startEditorTest();
    else if (action.type === "editor-menu") state = State.MENU;
    else if (action.type === "editor-tool") editorTool = action.tool;
  }

  function placeEditorTile(point) {
    const column = Math.floor((point.x - GRID_X) / TILE);
    const row = Math.floor((point.y - GRID_Y) / TILE);
    if (column <= 0 || column >= COLS - 1 || row <= 0 || row >= ROWS - 1) return;
    if (editorTool === "player") {
      editorSpawn.player = { x: column * TILE + 8, y: row * TILE + 5 };
    } else if (editorTool === "shadow") {
      editorSpawn.shadow = { x: column * TILE + 8, y: row * TILE + 5 };
    } else {
      const tool = EDITOR_PALETTE.find((entry) => entry.id === editorTool);
      if (tool) editorGrid[row][column] = tool.tile;
    }
    writeEditorDraft();
  }

  function getTouchControl(point) {
    return touchControlRects().find((control) =>
      point.x >= control.x && point.x <= control.x + control.width
      && point.y >= control.y && point.y <= control.y + control.height
    );
  }

  function rebuildVirtualKeys() {
    virtualKeys.clear();
    for (const key of virtualPointers.values()) virtualKeys.add(key);
  }

  function handlePointerDown(event) {
    event.preventDefault();
    initializeAudio();
    if (typeof canvas.setPointerCapture === "function") canvas.setPointerCapture(event.pointerId);
    canvas.focus();
    const point = canvasPoint(event);
    if (state === State.MENU || state === State.PAUSED || state === State.LEVEL_COMPLETE || state === State.GAME_OVER) {
      handleCanvasAction(actionAt(point));
      return;
    }
    if (state === State.EDITOR) {
      const action = actionAt(point);
      if (action) handleCanvasAction(action);
      else placeEditorTile(point);
      return;
    }
    if (state === State.PLAYING && touchControlsEnabled) {
      const control = getTouchControl(point);
      if (!control) return;
      if (control.tap) pressed.add(control.key);
      else {
        virtualPointers.set(event.pointerId, control.key);
        rebuildVirtualKeys();
      }
    }
  }

  function handlePointerMove(event) {
    if (state !== State.PLAYING || !touchControlsEnabled || !virtualPointers.has(event.pointerId)) return;
    const control = getTouchControl(canvasPoint(event));
    if (control && !control.tap) virtualPointers.set(event.pointerId, control.key);
    else virtualPointers.delete(event.pointerId);
    rebuildVirtualKeys();
  }

  function handlePointerUp(event) {
    if (virtualPointers.delete(event.pointerId)) rebuildVirtualKeys();
  }

  function frame(time) {
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.04) : 1 / 60;
    lastTime = time;
    update(dt);
    pressed.clear();
    render();
    requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", (event) => {
    const key = event.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(key)) event.preventDefault();
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
    if (!event.repeat) initializeAudio();
    if (state === State.EDITOR) {
      const toolByKey = {
        Digit1: "wall", Digit2: "gate", Digit3: "beam", Digit4: "spikes",
        Digit5: "exit", Digit6: "plate", Digit7: "door", Digit8: "erase",
        Digit9: "player", Digit0: "shadow"
      };
      if (toolByKey[key]) editorTool = toolByKey[key];
    }
  });

  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => {
    keys.clear();
    pressed.clear();
    virtualKeys.clear();
    virtualPointers.clear();
  });
  document.addEventListener("visibilitychange", () => {
    keys.clear();
    pressed.clear();
    virtualKeys.clear();
    virtualPointers.clear();
    lastTime = 0;
    if (document.hidden && state === State.PLAYING && !editorTestMode) {
      state = State.PAUSED;
    }
  });
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);

  loadLevel(0);
  ctx.imageSmoothingEnabled = false;
  requestAnimationFrame(frame);
})();
