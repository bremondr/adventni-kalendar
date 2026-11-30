// Handles rendering and interactivity for the advent calendar experience.

const ORDER = [7, 22, 1, 14, 9, 18, 3, 24, 6, 13, 2, 17, 10, 5, 20, 11, 4, 16, 8, 21, 12, 19, 15, 23];
const TOTAL_DAYS = ORDER.length;
const ENFORCE_SERVER_DATE_LIMIT = false; // Flip to false for testing to keep every day clickable.
const ENABLE_SNOW = false; // Snowfall and ground accumulation; switched off during the testing period.
const ENCRYPTED_DIR = "images";
const FINAL_MESSAGE_URL = "messages/finale.json";
// Storage keys carry the year because every year's calendar lives on the same origin (grafit.games)
// and would otherwise read the previous year's passwords and finale message.
// DO NOT rename these after launch: players would lose their progress. (tools/check.py requires a year.)
const STORAGE_KEY = "calendarUnlocked-2026";
const FINAL_MESSAGE_STORAGE_KEY = "calendarFinalMessage-2026";
// After all 24 days are unlocked their images open as a jigsaw (puzzle.js). With the gate on, the
// final-code field appears only once the puzzle is solved; turn it off to show both at once.
const PUZZLE_GATES_FINALE = true;
const TIME_API_ENDPOINT = "https://worldtimeapi.org/api/timezone/Europe/Prague";

// Cached DOM lookups
const grid = document.getElementById("grid");
const modal = document.getElementById("dayModal");
const modalTitle = document.getElementById("modalTitle");
const dayImage = document.getElementById("dayImage");
const dayInput = document.getElementById("dayInput");
const submitNote = document.getElementById("submitNote");
const closeModal = document.getElementById("closeModal");
const unlockHint = document.getElementById("unlockHint");
const gamePanel = document.getElementById("gamePanel");
const replayGameLink = document.getElementById("replayGame");
const gameToolbar = document.getElementById("gameToolbar");
const fullscreenButton = document.getElementById("fullscreenGame");
const modalHead = modal.querySelector(".modal-head");
const modalBody = modal.querySelector(".modal-body");
const footerTrack = document.getElementById("footerTrack");
const footerRobot = document.getElementById("footerRobot");
const footerText = document.getElementById("footerText");
const lightsElement = document.querySelector(".lights");
const finalePanel = document.getElementById("finalePanel");
const puzzlePanel = document.getElementById("puzzlePanel");
const puzzleMount = document.getElementById("puzzleMount");
const finaleInput = document.getElementById("finaleInput");
const finaleSubmit = document.getElementById("finaleSubmit");
const finaleHint = document.getElementById("finaleHint");
const finaleMessage = document.getElementById("finaleMessage");

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const payloadCache = new Map();
const doorPreviewRefs = new Map();
const doorPreviewCache = new Map();
let activeObjectUrl = null;
let currentDay = null;
let storedPasswords = loadStoredPasswords();
let dateGateReady = !ENFORCE_SERVER_DATE_LIMIT;
let maxActiveDay = ENFORCE_SERVER_DATE_LIMIT ? 0 : 24;
let footerRobotState = null;
let footerRobotControls = { left: false, right: false, jump: false };
let footerAnimationFrame = null;
let calendarComplete = false;
let puzzleInstance = null;
let puzzleSolved = false;
let finalMessagePayloadPromise = null;
let storedFinalMessage = loadStoredFinalMessage();
let attemptedFinalAutoReveal = false;
let teardownSnowScene = null;

function renderDoors() {
  grid.innerHTML = "";
  ORDER.forEach((day) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "door";
    btn.dataset.theme = themeForDay(day).id;
    btn.setAttribute("aria-label", `Den ${day}`);
    btn.innerHTML = `<img class="door__preview" alt="" aria-hidden="true"><span>${day}</span>`;
    const previewImg = btn.querySelector(".door__preview");
    hydrateDoorPreview(day, previewImg, btn);
    btn.addEventListener("click", () => openDay(day));
    updateDoorInteractivity(day, btn);
    grid.appendChild(btn);
  });
  updateCompletionState();
}

function openDay(day) {
  currentDay = day;
  modalTitle.textContent = `Den ${day}`;
  resetModalState();
  setGameSource(day);
  modal.showModal();
  updateGameSize();
  autoUnlockIfStored(day);
}

function resetModalState() {
  if (!modal.open) {
    teardownGame();
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  dayImage.removeAttribute("src");
  dayImage.alt = "";
  dayImage.hidden = true;
  dayImage.setAttribute("aria-hidden", "true");
  dayInput.value = "";
  unlockHint.style.display = "none";
  setGamePanelHidden(false);
  replayGameLink.hidden = true;
}

function base64ToArrayBuffer(str) {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function loadEncryptedPayload(day) {
  if (!payloadCache.has(day)) {
    const url = `${ENCRYPTED_DIR}/${day}.json`;
    const request = fetch(url).then((response) => {
      if (!response.ok) {
        throw new Error(`Nepodarilo se nacist sifrovany soubor: ${url}`);
      }
      return response.json();
    });
    payloadCache.set(day, request);
  }
  return payloadCache.get(day);
}

// Passwords are always a single word typed by hand, so input is forgiving about case, diacritics
// and whitespace: "  Příšerně Žluťoučký " -> "prisernezlutoucky" (all whitespace is removed, not just
// collapsed, which also tolerates a stray space inside the word).
// encrypt-image.ps1 and encrypt-message.ps1 MUST apply the same steps (see README, "Hesla").
function normalizePassword(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

async function decryptImage(password, day) {
  if (!window.crypto?.subtle) {
    throw new Error("Prohlížeč nepodporuje Web Crypto API.");
  }
  if (!password) {
    throw new Error("Chybí heslo.");
  }

  const payload = await loadEncryptedPayload(day);
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: base64ToArrayBuffer(payload.salt),
      iterations: payload.iterations,
      hash: "SHA-1",
    },
    keyMaterial,
    { name: "AES-CBC", length: 256 },
    false,
    ["decrypt"],
  );

  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-CBC",
      iv: base64ToArrayBuffer(payload.iv),
    },
    key,
    base64ToArrayBuffer(payload.data),
  );

  const contentType = payload.contentType || "image/png";
  return new Blob([decrypted], { type: contentType });
}

async function showImageForPassword(password, day) {
  const blob = await decryptImage(password, day);
  const url = URL.createObjectURL(blob);
  unlockHint.style.display = "none";
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
  }
  activeObjectUrl = url;
  dayImage.src = url;
  dayImage.alt = `Obrazek pro den ${day}`;
  dayImage.hidden = false;
  dayImage.removeAttribute("aria-hidden");
  setGamePanelHidden(true);
  replayGameLink.hidden = false;
  updateGameSize();
  setDoorPreview(day, blob);
}

async function handleUnlock(event) {
  event.preventDefault();
  if (currentDay == null) {
    return;
  }

  submitNote.disabled = true;
  const password = normalizePassword(dayInput.value);

  try {
    await showImageForPassword(password, currentDay);
    rememberPassword(currentDay, password);
  } catch (error) {
    console.error("Decrypt failed", error);
    unlockHint.style.display = "inline";
    dayInput.focus();
  } finally {
    submitNote.disabled = false;
  }
}

function registerEvents() {
  submitNote.addEventListener("click", handleUnlock);
  ["keydown", "keypress", "keyup"].forEach((type) => {
    dayInput.addEventListener(
      type,
      (event) => {
        if (type === "keydown" && event.key === "Enter") {
          handleUnlock(event);
        }
        // Stop the game's global listeners from stealing keyboard events while typing.
        event.stopPropagation();
      },
      true,
    );
  });
  closeModal.addEventListener("click", () => modal.close());
  setupGameSizing();
  modal.addEventListener("close", () => {
    resetModalState();
    teardownGame();
  });
  if (finaleSubmit && finaleInput) {
    const submitFinale = (event) => {
      if (event) {
        event.preventDefault();
      }
      handleFinaleUnlock();
    };
    finaleSubmit.addEventListener("click", submitFinale);
    finaleInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        submitFinale(event);
      }
    });
  }
}

function initSnow() {
  const holder = document.getElementById("snow");
  if (!holder || !ENABLE_SNOW) {
    return;
  }
  if (typeof teardownSnowScene === "function") {
    teardownSnowScene();
    teardownSnowScene = null;
  }
  teardownSnowScene = mountSnowScene(holder);
}

function mountSnowScene(holder) {
  const canvas = document.createElement("canvas");
  canvas.className = "snow-canvas";
  canvas.setAttribute("aria-hidden", "true");
  holder.innerHTML = "";
  holder.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  const state = {
    ctx,
    canvas,
    width: 0,
    height: 0,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    flakes: [],
    bins: [],
    binWidth: 4,
    last: performance.now(),
    elapsed: 0,
    raf: null,
    running: true,
  };

  const targetFlakes = Math.min(500, 140 + (currentDay || 1) * 8);

  function createFlake(x, y) {
    return {
      x,
      y,
      r: 0.8 + Math.random() * 2.4,
      vy: 18 + Math.random() * 26,
      swayAmp: 10 + Math.random() * 26,
      swaySpeed: 0.2 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      angle: Math.random() * Math.PI * 2,
      spin: -0.35 + Math.random() * 0.7,
    };
  }

  function resetFlake(flake) {
    flake.x = Math.random() * state.width;
    flake.y = -20 - Math.random() * 40;
    flake.r = 0.8 + Math.random() * 2.4;
    flake.vy = 18 + Math.random() * 28;
    flake.swayAmp = 10 + Math.random() * 28;
    flake.swaySpeed = 0.2 + Math.random() * 0.45;
    flake.phase = Math.random() * Math.PI * 2;
    flake.angle = Math.random() * Math.PI * 2;
    flake.spin = -0.35 + Math.random() * 0.7;
  }

  function resize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    canvas.width = Math.floor(cssW * state.dpr);
    canvas.height = Math.floor(cssH * state.dpr);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(state.dpr, state.dpr);
    state.width = cssW;
    state.height = cssH;
    state.binWidth = Math.max(2, Math.floor(4 * state.dpr)) / state.dpr;
    const binCount = Math.max(1, Math.ceil(state.width / state.binWidth));
    state.bins = new Array(binCount).fill(0);
    if (!state.flakes.length) {
      for (let i = 0; i < targetFlakes; i++) {
        state.flakes.push(createFlake(Math.random() * state.width, Math.random() * state.height));
      }
    } else {
      state.flakes.forEach((flake) => {
        flake.x = Math.random() * state.width;
        flake.y = Math.random() * state.height;
      });
    }
  }

  function groundHeight(px) {
    if (!state.bins.length) {
      return 0;
    }
    const idx = Math.max(0, Math.min(state.bins.length - 1, Math.floor(px / state.binWidth)));
    return state.bins[idx];
  }

  function addSnow(px, amount) {
    if (!state.bins.length) {
      return;
    }
    const idx = Math.floor(px / state.binWidth);
    for (let k = -2; k <= 2; k++) {
      const j = idx + k;
      if (j < 0 || j >= state.bins.length) continue;
      const weight = k === 0 ? 1 : Math.abs(k) === 1 ? 0.65 : 0.35;
      state.bins[j] = Math.min(state.height * 0.35, state.bins[j] + amount * weight);
    }
    const center = Math.max(1, Math.min(state.bins.length - 2, idx));
    state.bins[center] = (state.bins[center - 1] + state.bins[center] + state.bins[center + 1]) / 3;
  }

  function drawGround() {
    if (!state.bins.length) {
      return;
    }
    const maxSnow = state.bins.reduce((m, v) => (v > m ? v : m), 0);
    if (maxSnow <= 0.5) {
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, state.height);
    for (let i = 0; i < state.bins.length; i++) {
      const x = i * state.binWidth;
      const y = state.height - state.bins[i];
      ctx.lineTo(x, y);
    }
    ctx.lineTo(state.width, state.height);
    ctx.closePath();

    const fadeTop = Math.max(state.height - maxSnow - 20, state.height - 220);
    const gradient = ctx.createLinearGradient(0, state.height, 0, fadeTop);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  function update(dt) {
    const wind = Math.sin(state.elapsed * 0.12) * 6;
    for (let i = 0; i < state.flakes.length; i++) {
      const flake = state.flakes[i];
      flake.y += flake.vy * dt;
      flake.x += wind * dt + Math.sin(flake.phase + state.elapsed * flake.swaySpeed) * flake.swayAmp * dt * 0.6;
      flake.angle += flake.spin * dt;

      if (flake.x < -20) flake.x = state.width + 20;
      if (flake.x > state.width + 20) flake.x = -20;

      const groundY = state.height - groundHeight(flake.x);
      if (flake.y + flake.r >= groundY) {
        addSnow(flake.x, flake.r * 4);
        resetFlake(flake);
        continue;
      }
      if (flake.y - flake.r > state.height + 40) {
        resetFlake(flake);
      }
    }
  }

  function drawFlakes() {
    ctx.save();
    for (let i = 0; i < state.flakes.length; i++) {
      drawStylizedFlake(state.flakes[i]);
    }
    ctx.restore();
  }

  function drawArmSegments(context, length) {
    const branch1 = -length * 0.58;
    const branch2 = -length * 0.82;
    context.moveTo(0, 0);
    context.lineTo(0, -length);
    context.moveTo(0, branch1);
    context.lineTo(length * 0.28, branch1 + length * 0.22);
    context.moveTo(0, branch1);
    context.lineTo(-length * 0.28, branch1 + length * 0.22);
    context.moveTo(0, branch2);
    context.lineTo(length * 0.22, branch2 + length * 0.18);
    context.moveTo(0, branch2);
    context.lineTo(-length * 0.22, branch2 + length * 0.18);
  }

  function drawHexPath(context, radius) {
    for (let i = 0; i <= 6; i++) {
      const ang = Math.PI / 6 + (i * Math.PI) / 3;
      const x = Math.cos(ang) * radius;
      const y = Math.sin(ang) * radius;
      if (i === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }
  }

  function drawStylizedFlake(flake) {
    const size = 6 + flake.r * 4.5;
    const alpha = Math.min(0.95, 0.35 + flake.r * 0.2);
    ctx.save();
    ctx.translate(flake.x, flake.y);
    ctx.rotate(flake.angle);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;

    ctx.lineWidth = Math.max(0.6, size * 0.12);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * i) / 6);
      drawArmSegments(ctx, size);
      ctx.restore();
    }
    ctx.stroke();

    const inner = size * 0.55;
    ctx.lineWidth = Math.max(0.5, size * 0.08);
    ctx.beginPath();
    drawHexPath(ctx, inner);
    ctx.stroke();

    const diagX = Math.cos(Math.PI / 6) * inner;
    const diagY = Math.sin(Math.PI / 6) * inner;
    ctx.beginPath();
    ctx.moveTo(0, -inner);
    ctx.lineTo(0, inner);
    ctx.moveTo(-diagX, -diagY);
    ctx.lineTo(diagX, diagY);
    ctx.moveTo(-diagX, diagY);
    ctx.lineTo(diagX, -diagY);
    ctx.stroke();
    ctx.restore();
  }

  function loop(now) {
    if (!state.running) {
      return;
    }
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    state.elapsed += dt;
    ctx.clearRect(0, 0, state.width, state.height);
    update(dt);
    drawFlakes();
    drawGround();
    state.raf = requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  resize();
  loop(performance.now());

  return () => {
    state.running = false;
    if (state.raf) {
      cancelAnimationFrame(state.raf);
    }
    window.removeEventListener("resize", resize);
  };
}

applyPageTheme(resolvePageTheme());
renderDoors();
updateCompletionState();
registerEvents();
initSnow();
bootstrapUnlockedPreviews();
initDateGate();
initFooterRobotEasterEgg();

function loadStoredPasswords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persistPasswords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storedPasswords));
  } catch {
    // Ignore storage failures (e.g., disabled cookies)
  }
}

function rememberPassword(day, password) {
  if (!password) {
    return;
  }
  storedPasswords[day] = password;
  persistPasswords();
  updateCompletionState();
}

function forgetPassword(day) {
  if (storedPasswords[day]) {
    delete storedPasswords[day];
    persistPasswords();
    clearDoorPreview(day);
    updateCompletionState();
  }
}

async function autoUnlockIfStored(day) {
  const cached = storedPasswords[day];
  if (!cached) {
    return;
  }
  submitNote.disabled = true;
  try {
    dayInput.value = cached;
    await showImageForPassword(cached, day);
  } catch (error) {
    console.warn("Cached password invalid, clearing entry.", error);
    forgetPassword(day);
  } finally {
    submitNote.disabled = false;
  }
}

function setGameSource(day) {
  const url = `games/${day}/index.html`;
  replayGameLink.href = url;
  mountGameFrame(day, url);
}

// Every game is a self-contained page (games/N/index.html) shown in an iframe.
// Removing the iframe on close stops the game, its audio and its listeners.
function mountGameFrame(day, url) {
  teardownGame();
  gamePanel.innerHTML = `
    <div class="game-shell">
      <iframe title="Hra dne ${day}" allow="autoplay; fullscreen" allowfullscreen></iframe>
      <div class="game-loading" role="status">Načítám hru…</div>
    </div>
  `;
  const frame = gamePanel.querySelector("iframe");
  const loading = gamePanel.querySelector(".game-loading");
  frame.addEventListener("load", () => {
    loading.hidden = true;
    focusGameFrame();
  });
  frame.src = url;
  updateGameSize();
}

// Hand keyboard focus to the game so it reacts without an extra click.
function focusGameFrame() {
  const frame = gamePanel.querySelector("iframe");
  if (!frame) {
    return;
  }
  try {
    frame.focus();
    frame.contentWindow?.focus();
  } catch (error) {
    /* focus is best effort */
  }
}

// ---- Game size and full screen ----
// The game has a base size of 640x360 and is shown at a whole multiple of it (see gamesize.js).
const DIALOG_MARGIN = 16; // space the dialog keeps from the viewport edge

function gameShell() {
  return gamePanel.querySelector(".game-shell");
}

function isGameFullscreen() {
  const shell = gameShell();
  return Boolean(shell) && document.fullscreenElement === shell;
}

function setGamePanelHidden(hidden) {
  gamePanel.hidden = hidden;
  gameToolbar.hidden = hidden || !document.fullscreenEnabled;
}

function setGameVars(element, size) {
  element.style.setProperty("--game-w", `${size.cssW.toFixed(3)}px`);
  element.style.setProperty("--game-h", `${size.cssH.toFixed(3)}px`);
}

// Height of everything in the dialog except the game (or the unlocked image).
function dialogChromeHeight(main) {
  const bodyStyle = getComputedStyle(modalBody);
  const gap = parseFloat(bodyStyle.rowGap) || 0;
  let total = modalHead.offsetHeight + parseFloat(bodyStyle.paddingTop) + parseFloat(bodyStyle.paddingBottom);
  let visible = 0;
  for (const child of modalBody.children) {
    if (child === main) {
      visible += 1;
    } else if (child.getClientRects().length > 0 && getComputedStyle(child).position !== "absolute") {
      const style = getComputedStyle(child);
      total += child.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
      visible += 1;
    }
  }
  return total + gap * Math.max(visible - 1, 0);
}

function updateGameSize() {
  const dpr = window.devicePixelRatio || 1;
  if (isGameFullscreen()) {
    setGameVars(gameShell(), GameSize.pickGameScale(window.innerWidth, window.innerHeight, dpr));
    return;
  }
  gameShell()?.style.removeProperty("--game-w");
  gameShell()?.style.removeProperty("--game-h");
  if (!modal.open) {
    return;
  }
  const bodyStyle = getComputedStyle(modalBody);
  const padX = parseFloat(bodyStyle.paddingLeft) + parseFloat(bodyStyle.paddingRight);
  const main = gamePanel.hidden ? dayImage : gamePanel;
  const availW = window.innerWidth - DIALOG_MARGIN - padX;
  const availH = window.innerHeight - DIALOG_MARGIN - dialogChromeHeight(main);
  const size = GameSize.pickGameScale(availW, availH, dpr);
  setGameVars(modal, size);
  modal.style.setProperty("--dialog-w", `${(size.cssW + padX).toFixed(3)}px`);
}

async function toggleGameFullscreen() {
  const shell = gameShell();
  if (!shell || !document.fullscreenEnabled) {
    return;
  }
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await shell.requestFullscreen({ navigationUI: "hide" });
    }
  } catch (error) {
    console.warn("Full screen request failed.", error);
  }
}

function syncFullscreenButton() {
  const on = isGameFullscreen();
  fullscreenButton.setAttribute("aria-pressed", String(on));
  fullscreenButton.textContent = on ? "Zavřít celou obrazovku" : "Celá obrazovka";
}

function setupGameSizing() {
  gameToolbar.hidden = true;
  if (!document.fullscreenEnabled) {
    fullscreenButton.hidden = true; // e.g. iPhone Safari: no Fullscreen API for elements
  }
  fullscreenButton.addEventListener("click", toggleGameFullscreen);
  document.addEventListener("fullscreenchange", () => {
    syncFullscreenButton();
    updateGameSize();
    focusGameFrame(); // after either direction the keyboard must reach the game again
  });
  window.addEventListener("resize", updateGameSize);
  window.visualViewport?.addEventListener("resize", updateGameSize);
  // Browser zoom or moving the window to another screen changes devicePixelRatio.
  const watchDpr = () => {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query.addEventListener(
      "change",
      () => {
        updateGameSize();
        watchDpr();
      },
      { once: true },
    );
  };
  watchDpr();
}

function teardownGame() {
  if (isGameFullscreen()) {
    document.exitFullscreen().catch(() => {});
  }
  const frame = gamePanel.querySelector("iframe");
  if (frame) {
    // Navigate away first so the game page unloads even if removal is delayed.
    frame.src = "about:blank";
  }
  gamePanel.innerHTML = "";
}

function updateDoorInteractivity(day, button) {
  const isUnlocked = isDayUnlocked(day);
  button.disabled = !isUnlocked;
  button.classList.toggle("door--locked", !isUnlocked);
}

function applyDoorLockState() {
  doorPreviewRefs.forEach(({ button }, day) => {
    if (button) {
      updateDoorInteractivity(day, button);
    }
  });
}

function isDayUnlocked(day) {
  if (!ENFORCE_SERVER_DATE_LIMIT) {
    return true;
  }
  if (!dateGateReady) {
    return false;
  }
  return day <= maxActiveDay;
}

// Page theme follows the calendar date (client clock until the server date arrives).
function resolvePageTheme() {
  const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const override = readThemeOverride(!ENFORCE_SERVER_DATE_LIMIT || isLocal);
  if (override) {
    return override;
  }
  const day =
    ENFORCE_SERVER_DATE_LIMIT && dateGateReady
      ? maxActiveDay
      : deriveMaxActiveDay(createCalendarInfoFromDate(new Date()));
  return themeForDay(day);
}

async function initDateGate() {
  if (!ENFORCE_SERVER_DATE_LIMIT) {
    return;
  }
  try {
    const serverCalendarInfo = await fetchServerCalendarInfo();
    maxActiveDay = deriveMaxActiveDay(serverCalendarInfo);
  } catch (error) {
    console.warn("Server date lookup failed, falling back to client clock.", error);
    maxActiveDay = deriveMaxActiveDay(createCalendarInfoFromDate(new Date()));
  } finally {
    dateGateReady = true;
    applyPageTheme(resolvePageTheme());
    applyDoorLockState();
  }
}

async function fetchServerCalendarInfo() {
  const response = await fetch(TIME_API_ENDPOINT, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Time endpoint responded with ${response.status}`);
  }
  const payload = await response.json();
  if (typeof payload.datetime !== "string" || payload.datetime.length < 10) {
    throw new Error("Time endpoint response missing datetime.");
  }

  const isoDate = payload.datetime;
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  if (Number.isNaN(month) || Number.isNaN(day)) {
    throw new Error("Unable to parse datetime from server.");
  }
  return { month, day };
}

function deriveMaxActiveDay(calendarInfo) {
  if (!calendarInfo) {
    return 24;
  }
  const monthIndex = Number(calendarInfo.month) - 1;
  const day = Number(calendarInfo.day);
  if (Number.isNaN(monthIndex) || Number.isNaN(day)) {
    return 24;
  }
  if (monthIndex < 11) {
    return 0;
  }
  if (monthIndex > 11) {
    return 24;
  }
  return Math.max(0, Math.min(day, 24));
}

function createCalendarInfoFromDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return { month: 1, day: 0 };
  }
  return {
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

function hydrateDoorPreview(day, imgEl, button) {
  doorPreviewRefs.set(day, { imgEl, button });
  const cachedUrl = doorPreviewCache.get(day.toString());
  if (cachedUrl) {
    imgEl.src = cachedUrl;
    button.classList.add("has-preview");
  }
}

function setDoorPreview(day, blob) {
  const key = day.toString();
  const existing = doorPreviewCache.get(key);
  if (existing) {
    URL.revokeObjectURL(existing);
  }
  const previewUrl = URL.createObjectURL(blob);
  doorPreviewCache.set(key, previewUrl);
  const refs = doorPreviewRefs.get(day);
  if (refs) {
    refs.imgEl.src = previewUrl;
    refs.button.classList.add("has-preview");
  }
  updateCompletionState();
}

function clearDoorPreview(day) {
  const key = day.toString();
  const cached = doorPreviewCache.get(key);
  if (cached) {
    URL.revokeObjectURL(cached);
    doorPreviewCache.delete(key);
  }
  const refs = doorPreviewRefs.get(day);
  if (refs) {
    refs.imgEl.removeAttribute("src");
    refs.button.classList.remove("has-preview");
  }
  updateCompletionState();
}

function hasDoorPreview(day) {
  return doorPreviewCache.has(day.toString());
}

function hasAllStoredPasswords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return false;
    }
    const snapshot = JSON.parse(raw);
    return ORDER.every((day) => Boolean(snapshot?.[day]));
  } catch {
    return false;
  }
}

// Opens the jigsaw from the unlocked day images (day N is piece N) once every day is unlocked.
function syncPuzzle(complete) {
  if (!puzzlePanel || !puzzleMount || typeof mountPuzzle !== "function") {
    puzzleSolved = true; // no puzzle on this page: never hold the finale back
    return;
  }
  if (!complete) {
    if (puzzleInstance) {
      puzzleInstance.destroy();
      puzzleInstance = null;
      puzzleMount.textContent = "";
    }
    puzzleSolved = false;
    puzzlePanel.hidden = true;
    return;
  }
  puzzlePanel.hidden = false;
  if (puzzleInstance) {
    return;
  }
  const pieces = ORDER.slice().sort((a, b) => a - b).map((day) => ({ day, src: doorPreviewCache.get(day.toString()) }));
  puzzleInstance = mountPuzzle(puzzleMount, {
    pieces,
    boards: 4,
    cols: 3,
    rows: 2,
    year: 2026,
    onSolved: ({ restored }) => {
      puzzleSolved = true;
      toggleFinalePanel(calendarComplete);
      if (!restored && finalePanel) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        finalePanel.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
      }
    },
  });
}

function updateCompletionState() {
  if (!grid) {
    toggleFinalePanel(false);
    return;
  }
  const previewsComplete = doorPreviewCache.size >= TOTAL_DAYS && ORDER.every(hasDoorPreview);
  const passwordsComplete = hasAllStoredPasswords();
  const complete = previewsComplete && passwordsComplete;
  grid.classList.toggle("grid--complete", complete);
  calendarComplete = complete;
  syncPuzzle(complete);
  toggleFinalePanel(complete && (!PUZZLE_GATES_FINALE || puzzleSolved));
}

async function bootstrapUnlockedPreviews() {
  const entries = Object.entries(storedPasswords);
  for (const [dayStr, password] of entries) {
    const dayNum = Number(dayStr);
    if (!password || Number.isNaN(dayNum)) {
      continue;
    }
    try {
      const blob = await decryptImage(password, dayNum);
      setDoorPreview(dayNum, blob);
    } catch (error) {
      console.warn(`Failed to restore preview for day ${dayNum}`, error);
      forgetPassword(dayNum);
    }
  }
}

function loadFinalMessagePayload() {
  if (!finalMessagePayloadPromise) {
    finalMessagePayloadPromise = fetch(FINAL_MESSAGE_URL, { cache: "no-store" }).then((response) => {
      if (!response.ok) {
        throw new Error(`Nepodarilo se nacist tajnou zpravu: ${response.status}`);
      }
      return response.json();
    });
  }
  return finalMessagePayloadPromise;
}

async function decryptFinalMessage(password) {
  if (!window.crypto?.subtle) {
    throw new Error("Prohlížeč nepodporuje Web Crypto API.");
  }
  if (!password) {
    throw new Error("Chybí heslo.");
  }
  const payload = await loadFinalMessagePayload();
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: base64ToArrayBuffer(payload.salt),
      iterations: payload.iterations,
      hash: "SHA-1",
    },
    keyMaterial,
    { name: "AES-CBC", length: 256 },
    false,
    ["decrypt"],
  );
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-CBC",
      iv: base64ToArrayBuffer(payload.iv),
    },
    key,
    base64ToArrayBuffer(payload.data),
  );
  return decoder.decode(new Uint8Array(decrypted));
}

async function handleFinaleUnlock() {
  if (!calendarComplete || !finaleInput || !finaleSubmit) {
    return;
  }
  const password = normalizePassword(finaleInput.value);
  if (!password) {
    finaleInput.focus();
    return;
  }
  setFinaleHintMessage("");
  setFinaleLoading(true);
  try {
    const message = await decryptFinalMessage(password);
    showFinalMessage(message);
    rememberFinalMessage(password, message);
  } catch (error) {
    console.error("Final message decrypt failed", error);
    setFinaleHintMessage("Tenhle kód to není. Zkus to ještě jednou, na velikosti písmen ani na diakritice nezáleží.");
    finaleInput.focus();
  } finally {
    setFinaleLoading(false);
  }
}

function showFinalMessage(text) {
  if (!finaleMessage || !finalePanel) {
    return;
  }
  finaleMessage.innerHTML = text;
  finaleMessage.hidden = false;
  finalePanel.classList.add("finale-panel--unlocked");
  setFinaleHintMessage("");
}

function setFinaleLoading(isLoading) {
  if (finaleSubmit) {
    finaleSubmit.disabled = isLoading;
  }
  if (finaleInput) {
    finaleInput.disabled = isLoading;
  }
}

function setFinaleHintMessage(text) {
  if (!finaleHint) {
    return;
  }
  if (!text) {
    finaleHint.textContent = "";
    finaleHint.hidden = true;
    return;
  }
  finaleHint.textContent = text;
  finaleHint.hidden = false;
}

function toggleFinalePanel(show) {
  if (!finalePanel) {
    return;
  }
  finalePanel.hidden = !show;
  finalePanel.style.display = show ? "flex" : "none";
  if (show && !attemptedFinalAutoReveal) {
    attemptedFinalAutoReveal = true;
    autoRevealFinalMessage();
  } else if (!show) {
    attemptedFinalAutoReveal = false;
    setFinaleHintMessage("");
    if (finaleInput) {
      finaleInput.value = "";
      finaleInput.disabled = false;
    }
    if (finaleMessage) {
      finaleMessage.hidden = true;
      finaleMessage.textContent = "";
    }
    finalePanel.classList.remove("finale-panel--unlocked");
  }
}

async function autoRevealFinalMessage() {
  if (!storedFinalMessage) {
    return;
  }
  if (storedFinalMessage.text) {
    showFinalMessage(storedFinalMessage.text);
  }
  if (!storedFinalMessage.password) {
    return;
  }
  try {
    setFinaleLoading(true);
    const message = await decryptFinalMessage(storedFinalMessage.password);
    showFinalMessage(message);
    rememberFinalMessage(storedFinalMessage.password, message);
    if (finaleInput) {
      finaleInput.value = storedFinalMessage.password;
    }
  } catch (error) {
    console.warn("Stored finale password invalid, clearing entry.", error);
    forgetFinalMessage();
    if (finaleInput) {
      finaleInput.value = "";
    }
  } finally {
    setFinaleLoading(false);
  }
}

function rememberFinalMessage(password, message) {
  storedFinalMessage = { password, text: message };
  persistFinalMessage();
}

function persistFinalMessage() {
  try {
    if (storedFinalMessage) {
      localStorage.setItem(FINAL_MESSAGE_STORAGE_KEY, JSON.stringify(storedFinalMessage));
    } else {
      localStorage.removeItem(FINAL_MESSAGE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadStoredFinalMessage() {
  try {
    const raw = localStorage.getItem(FINAL_MESSAGE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function forgetFinalMessage() {
  storedFinalMessage = null;
  persistFinalMessage();
  if (finaleMessage) {
    finaleMessage.hidden = true;
    finaleMessage.textContent = "";
  }
  if (finalePanel) {
    finalePanel.classList.remove("finale-panel--unlocked");
  }
}

function initFooterRobotEasterEgg() {
  if (!footerTrack || !footerRobot || !footerText) {
    return;
  }
  footerRobotState = createFooterRobotState();
  applyFooterRobotTransforms();
  window.addEventListener("keydown", handleFooterRobotKeyDown);
  window.addEventListener("keyup", handleFooterRobotKeyUp);
  window.addEventListener("resize", () => {
    if (!footerRobotState) {
      return;
    }
    recalcFooterRobotStage();
  });
  footerAnimationFrame = requestAnimationFrame(stepFooterRobot);
}

function createFooterRobotState() {
  const margin = 0;
  const trackWidth = getFooterTrackWidth();
  const robotWidth = footerRobot.offsetWidth || 36;
  const robotHeight = footerRobot.offsetHeight || 36;
  const textWidth = footerText.offsetWidth || 150;
  const usableWidth = trackWidth;
  const textStart = clampValue((usableWidth - textWidth) / 2, 0, Math.max(usableWidth - textWidth, 0));
  const startOnLeft = Math.random() < 0.5;
  const startX = startOnLeft ? 0 : Math.max(usableWidth - robotWidth, 0);
  return {
    margin,
    trackWidth,
    usableWidth,
    robotWidth,
    robotHeight,
    textWidth,
    robotX: startX,
    robotY: 0,
    robotVX: 0,
    robotVY: 0,
    textX: textStart,
    textVX: 0,
    grounded: true,
    currentPlatform: null,
    lastTextEdge: null,
    facing: startOnLeft ? "right" : "left",
  };
}

function handleFooterRobotKeyDown(event) {
  if (!footerRobotState || isTypingTarget(event.target)) {
    return;
  }
  if (event.code === "ArrowLeft" || event.code === "ArrowRight" || event.code === "Space") {
    event.preventDefault();
  }
  if (event.code === "ArrowLeft") {
    footerRobotControls.left = true;
  }
  if (event.code === "ArrowRight") {
    footerRobotControls.right = true;
  }
  if (event.code === "Space") {
    footerRobotControls.jump = true;
  }
}

function handleFooterRobotKeyUp(event) {
  if (!footerRobotState) {
    return;
  }
  if (event.code === "ArrowLeft") {
    footerRobotControls.left = false;
  }
  if (event.code === "ArrowRight") {
    footerRobotControls.right = false;
  }
  if (event.code === "Space") {
    footerRobotControls.jump = false;
  }
}

function stepFooterRobot() {
  if (!footerRobotState) {
    return;
  }
  updateFooterRobotPhysics();
  applyFooterRobotTransforms();
  footerAnimationFrame = requestAnimationFrame(stepFooterRobot);
}

function updateFooterRobotPhysics() {
  const state = footerRobotState;
  const controls = footerRobotControls;
  const ACCEL = 0.28;
  const FRICTION = 0.86;
  const MAX_SPEED = 3.4;
  const GRAVITY = -0.3;
  const JUMP_FORCE = 5.5;
  const TEXT_PLATFORM_MARGIN = 5;

  if (controls.left) {
    state.robotVX = Math.max(state.robotVX - ACCEL, -MAX_SPEED);
  }
  if (controls.right) {
    state.robotVX = Math.min(state.robotVX + ACCEL, MAX_SPEED);
  }
  if (!controls.left && !controls.right) {
    state.robotVX *= FRICTION;
    if (Math.abs(state.robotVX) < 0.01) {
      state.robotVX = 0;
    }
  }

  if (controls.jump && state.grounded) {
    state.robotVY = JUMP_FORCE;
    state.grounded = false;
  }
  if (!state.grounded) {
    state.robotVY += GRAVITY;
  }
  state.robotY += state.robotVY;
  let groundedNow = false;
  const platform = getFooterPlatformCollision(state, TEXT_PLATFORM_MARGIN);
  if (platform?.landed) {
    state.robotY = platform.height;
    if (state.robotVY < 0) {
      state.robotVY = 0;
    }
    groundedNow = true;
    state.currentPlatform = platform.id;
  } else if (state.robotY <= 0) {
    state.robotY = 0;
    if (state.robotVY < 0) {
      state.robotVY = 0;
    }
    groundedNow = true;
    state.currentPlatform = null;
  } else {
    state.currentPlatform = null;
  }
  state.grounded = groundedNow;

  state.robotX += state.robotVX;
  const maxRobotX = Math.max(state.usableWidth - state.robotWidth, 0);
  if (state.robotX < 0) {
    state.robotX = 0;
    state.robotVX = 0;
  } else if (state.robotX > maxRobotX) {
    state.robotX = maxRobotX;
    state.robotVX = 0;
  }
  if (state.robotVX > 0.1) {
    state.facing = "right";
  } else if (state.robotVX < -0.1) {
    state.facing = "left";
  }

  state.textWidth = footerText.offsetWidth || state.textWidth;
  state.textVX *= 0.9;
  handleFooterTextCollision(state, controls);
  state.textX += state.textVX;
  const maxTextX = Math.max(state.usableWidth - state.textWidth, 0);
  if (state.textX < 0) {
    state.textX = 0;
    state.textVX = 0;
  } else if (state.textX > maxTextX) {
    state.textX = maxTextX;
    state.textVX = 0;
  }
  let currentEdge = null;
  if (state.textX <= 0) {
    currentEdge = "left";
  } else if (state.textX >= maxTextX) {
    currentEdge = "right";
  }
  if (currentEdge && currentEdge !== state.lastTextEdge) {
    triggerLights();
  }
  state.lastTextEdge = currentEdge;
}

function handleFooterTextCollision(state, controls) {
  const textMin = state.textX;
  const textMax = state.textX + state.textWidth;
  const robotMin = state.robotX;
  const robotMax = state.robotX + state.robotWidth;
  const verticalOverlap = state.robotY < state.robotHeight * 0.25;
  const horizontalContact = robotMax > textMin && robotMin < textMax;
  if (!horizontalContact || !verticalOverlap || state.currentPlatform === "text") {
    return;
  }
  const direction = resolveFooterDirection(state, controls);
  if (!direction) {
    return;
  }
  const overlap = direction > 0 ? robotMax - textMin : textMax - robotMin;
  state.textVX += direction * Math.min(Math.max(Math.abs(state.robotVX) * 0.4, 0.18), 1);
  if (direction > 0) {
    state.robotX -= overlap;
  } else {
    state.robotX += overlap;
  }
}

function resolveFooterDirection(state, controls) {
  if (state.robotVX > 0.05) {
    return 1;
  }
  if (state.robotVX < -0.05) {
    return -1;
  }
  if (controls.right && !controls.left) {
    return 1;
  }
  if (controls.left && !controls.right) {
    return -1;
  }
  return 0;
}

function applyFooterRobotTransforms() {
  if (!footerRobotState) {
    return;
  }
  const state = footerRobotState;
  footerRobot.style.left = `${state.robotX}px`;
  const flip = state.facing === "left" ? " scaleX(-1)" : "";
  footerRobot.style.transform = `translate3d(0, ${-state.robotY}px, 0)${flip}`;
  footerRobot.classList.toggle("robot-left", state.facing === "left");
  // sprite frames: 0-2 walking, 4 standing, 7 in the air
  let frame = 4;
  if (state.robotY > 0.5) {
    frame = 7;
  } else if (Math.abs(state.robotVX) > 0.1) {
    frame = Math.floor(state.robotX / 8) % 3;
  }
  footerRobot.style.setProperty("--frame", String(frame));
  footerText.style.left = `${state.textX}px`;
}

function recalcFooterRobotStage() {
  if (!footerRobotState) {
    return;
  }
  const state = footerRobotState;
  const previousUsable = state.usableWidth || 1;
  state.trackWidth = getFooterTrackWidth();
  state.usableWidth = state.trackWidth;
  const scale = previousUsable > 0 ? state.usableWidth / previousUsable : 1;
  state.robotWidth = footerRobot.offsetWidth || state.robotWidth;
  state.robotHeight = footerRobot.offsetHeight || state.robotHeight;
  state.textWidth = footerText.offsetWidth || state.textWidth;
  state.robotX = clampValue(state.robotX * scale, 0, Math.max(state.usableWidth - state.robotWidth, 0));
  state.textX = clampValue(state.textX * scale, 0, Math.max(state.usableWidth - state.textWidth, 0));
}

function isTypingTarget(element) {
  if (!element) {
    return false;
  }
  const tag = element.tagName?.toLowerCase();
  return tag === "input" || tag === "textarea" || element.isContentEditable;
}

function clampValue(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getFooterTrackWidth() {
  return footerTrack?.offsetWidth || Math.max(window.innerWidth || 0, document.documentElement?.clientWidth || 0);
}

function getFooterPlatformCollision(state, margin) {
  const platformHeight = state.robotHeight * 0.5;
  const textMin = state.textX - margin;
  const textMax = state.textX + state.textWidth + margin;
  const robotMin = state.robotX;
  const robotMax = state.robotX + state.robotWidth;
  const robotCenter = robotMin + state.robotWidth / 2;
  const horizontalOverlap = robotCenter > textMin && robotCenter < textMax;
  const descending = state.robotVY <= 0;
  const nearPlatform = Math.abs(state.robotY - platformHeight) <= state.robotHeight * 0.35;
  if (!horizontalOverlap || !descending || !nearPlatform) {
    return null;
  }
  return {
    id: "text",
    landed: true,
    height: platformHeight,
  };
}

function triggerLights() {
  if (!lightsElement) {
    return;
  }
  lightsElement.classList.add("lights-on");
}
