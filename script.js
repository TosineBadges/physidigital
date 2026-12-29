const COLORS = ["#ef4444", "#3b82f6", "#22c55e", "#f59e0b"];
const LADDERS = { 3: 22, 8: 26, 20: 41, 28: 55, 36: 57, 50: 72, 62: 81, 71: 92 };
const SNAKES = { 98: 64, 95: 75, 88: 52, 79: 43, 67: 33, 54: 19, 46: 15, 29: 9 };

let playerCount = 2;
let players = [];
let currentIdx = 0;
let isAnimating = false;
let gameOver = false;
let historyStack = [];
let rules = { bonusSix: true, sixToStart: false };

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playTone(freq, type = "sine", duration = 0.12) {
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

const playerInputsEl = document.getElementById("playerInputs");
function renderPlayerInputs() {
  playerInputsEl.innerHTML = "";
  for (let i = 0; i < playerCount; i++) {
    const row = document.createElement("div");
    row.className = "player-row";
    row.innerHTML = `
      <span class="dot" style="background:${COLORS[i]}"></span>
      <input type="text" id="pName${i}" value="Player ${i + 1}" maxlength="14" />
    `;
    playerInputsEl.appendChild(row);
  }
}
renderPlayerInputs();

document.querySelectorAll(".count-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".count-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    playerCount = Number(btn.dataset.count);
    renderPlayerInputs();
  });
});

function getSquareCenter(sq) {
  if (sq <= 0) return { x: 4, y: 96 };
  const zeroIdx = sq - 1;
  const rowFromBottom = Math.floor(zeroIdx / 10);
  const colInRow = zeroIdx % 10;
  const actualCol = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const actualRow = 9 - rowFromBottom;
  return {
    x: actualCol * 10 + 5,
    y: actualRow * 10 + 5
  };
}

function buildBoard() {
  const grid = document.getElementById("boardGrid");
  grid.innerHTML = "";
  for (let r = 9; r >= 0; r--) {
    for (let c = 0; c < 10; c++) {
      const col = r % 2 === 0 ? c : 9 - c;
      const num = r * 10 + col + 1;
      const cell = document.createElement("div");
      cell.className = `cell ${(r + c) % 2 === 0 ? "even" : "odd"} ${num === 100 ? "goal" : ""}`;
      cell.textContent = num === 100 ? "100 🏆" : num;
      grid.appendChild(cell);
    }
  }

  const svg = document.getElementById("overlay");
  svg.innerHTML = "";

  Object.entries(LADDERS).forEach(([start, end]) => {
    const a = getSquareCenter(Number(start));
    const b = getSquareCenter(Number(end));
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = (-dy / len) * 1.4;
    const ny = (dx / len) * 1.4;

    const rail1 = `<line x1="${a.x + nx}" y1="${a.y + ny}" x2="${b.x + nx}" y2="${b.y + ny}" stroke="#34d399" stroke-width="0.9" stroke-linecap="round" opacity="0.85"/>`;
    const rail2 = `<line x1="${a.x - nx}" y1="${a.y - ny}" x2="${b.x - nx}" y2="${b.y - ny}" stroke="#34d399" stroke-width="0.9" stroke-linecap="round" opacity="0.85"/>`;
    let rungs = "";
    const steps = Math.floor(len / 4.5);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const rx = a.x + dx * t;
      const ry = a.y + dy * t;
      rungs += `<line x1="${rx + nx}" y1="${ry + ny}" x2="${rx - nx}" y2="${ry - ny}" stroke="#6ee7b7" stroke-width="0.7" opacity="0.85"/>`;
    }
    svg.innerHTML += rail1 + rail2 + rungs;
  });

  Object.entries(SNAKES).forEach(([head, tail]) => {
    const a = getSquareCenter(Number(head));
    const b = getSquareCenter(Number(tail));
    const midX = (a.x + b.x) / 2 + (a.y - b.y) * 0.18;
    const midY = (a.y + b.y) / 2 + (b.x - a.x) * 0.18;
    svg.innerHTML += `
      <path d="M ${a.x} ${a.y} Q ${midX} ${midY} ${b.x} ${b.y}" fill="none" stroke="#f43f5e" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>
      <circle cx="${a.x}" cy="${a.y}" r="1.8" fill="#fb7185"/>
    `;
  });
}

function renderTokens() {
  const layer = document.getElementById("tokensLayer");
  layer.innerHTML = "";
  const offsets = [
    { dx: -1.6, dy: -1.6 },
    { dx: 1.6, dy: -1.6 },
    { dx: -1.6, dy: 1.6 },
    { dx: 1.6, dy: 1.6 }
  ];

  players.forEach((p, idx) => {
    const token = document.createElement("div");
    token.className = "token";
    token.id = `token-${idx}`;
    token.style.background = p.color;
    const pos = getSquareCenter(p.pos);
    token.style.left = `${pos.x + offsets[idx].dx}%`;
    token.style.top = `${pos.y + offsets[idx].dy}%`;
    layer.appendChild(token);
  });
}

function updateTokenPosition(idx) {
  const offsets = [
    { dx: -1.6, dy: -1.6 },
    { dx: 1.6, dy: -1.6 },
    { dx: -1.6, dy: 1.6 },
    { dx: 1.6, dy: 1.6 }
  ];
  const token = document.getElementById(`token-${idx}`);
  const pos = getSquareCenter(players[idx].pos);
  token.style.left = `${pos.x + offsets[idx].dx}%`;
  token.style.top = `${pos.y + offsets[idx].dy}%`;
}

function renderHUD(message) {
  const active = players[currentIdx];
  document.getElementById("turnDot").style.background = active.color;
  document.getElementById("turnName").textContent = gameOver
    ? `🏆 ${active.name} Wins!`
    : `${active.name}'s Turn`;

  if (message) {
    document.getElementById("statusBanner").textContent = message;
  }

  document.getElementById("undoBtn").disabled = historyStack.length === 0 || isAnimating;
  document.querySelectorAll(".die-btn").forEach(btn => {
    btn.disabled = isAnimating || gameOver;
  });

  const sb = document.getElementById("scoreboard");
  sb.innerHTML = "";
  players.forEach((p, i) => {
    const pill = document.createElement("div");
    pill.className = `score-pill ${i === currentIdx && !gameOver ? "active-turn" : ""}`;
    pill.innerHTML = `
      <span class="score-name"><span class="dot" style="width:10px;height:10px;background:${p.color}"></span>${p.name}</span>
      <span class="score-pos">${p.pos === 0 ? "Start" : p.pos}</span>
    `;
    sb.appendChild(pill);
  });
}

const sleep = ms => new Promise(res => setTimeout(res, ms));

async function handleRoll(roll) {
  if (isAnimating || gameOver) return;
  isAnimating = true;

  historyStack.push({
    positions: players.map(p => p.pos),
    currentIdx
  });

  const p = players[currentIdx];
  renderHUD(`${p.name} entered ${roll}...`);

  if (rules.sixToStart && p.pos === 0 && roll !== 6) {
    playTone(220, "triangle", 0.15);
    await sleep(500);
    const prevName = p.name;
    currentIdx = (currentIdx + 1) % players.length;
    isAnimating = false;
    renderHUD(`${prevName} needs a 6 to enter! ${players[currentIdx].name}'s turn.`);
    return;
  }

  if (p.pos + roll > 100) {
    playTone(240, "triangle", 0.15);
    await sleep(500);
    const prevName = p.name;
    if (!(rules.bonusSix && roll === 6)) {
      currentIdx = (currentIdx + 1) % players.length;
    }
    isAnimating = false;
    renderHUD(`${prevName} overshot 100! ${players[currentIdx].name}'s turn.`);
    return;
  }

  const steps = p.pos === 0 && rules.sixToStart ? 1 : roll;
  for (let s = 0; s < steps; s++) {
    p.pos += 1;
    updateTokenPosition(currentIdx);
    playTone(420 + s * 40, "sine", 0.08);
    await sleep(230);
  }

  let extraMsg = "";

  if (LADDERS[p.pos]) {
    const dest = LADDERS[p.pos];
    extraMsg = `🪜 Ladder! ${p.name} climbed ${p.pos} → ${dest}!`;
    renderHUD(extraMsg);
    playTone(620, "triangle", 0.25);
    await sleep(350);
    p.pos = dest;
    updateTokenPosition(currentIdx);
    await sleep(300);
  } else if (SNAKES[p.pos]) {
    const dest = SNAKES[p.pos];
    extraMsg = `🐍 Snake bite! ${p.name} slid ${p.pos} → ${dest}!`;
    renderHUD(extraMsg);
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    playTone(160, "sawtooth", 0.3);
    await sleep(350);
    p.pos = dest;
    updateTokenPosition(currentIdx);
    await sleep(300);
  }

  if (p.pos === 100) {
    gameOver = true;
    isAnimating = false;
    if (navigator.vibrate) navigator.vibrate([150, 80, 150, 80, 300]);
    playTone(780, "triangle", 0.4);
    renderHUD(`🎉 ${p.name} reached 100 and won the game!`);
    return;
  }

  if (rules.bonusSix && roll === 6) {
    isAnimating = false;
    renderHUD(`${extraMsg ? extraMsg + " " : ""}Rolled a 6! ${p.name} gets a bonus roll!`);
  } else {
    currentIdx = (currentIdx + 1) % players.length;
    isAnimating = false;
    renderHUD(`${extraMsg ? extraMsg + " " : ""}${players[currentIdx].name}, roll your physical die!`);
  }
}

document.querySelectorAll(".die-btn").forEach(btn => {
  btn.addEventListener("click", () => handleRoll(Number(btn.dataset.roll)));
});

document.getElementById("undoBtn").addEventListener("click", () => {
  if (historyStack.length === 0 || isAnimating) return;
  const last = historyStack.pop();
  last.positions.forEach((pos, i) => {
    players[i].pos = pos;
    updateTokenPosition(i);
  });
  currentIdx = last.currentIdx;
  gameOver = false;
  renderHUD(`Last move undone. ${players[currentIdx].name}'s turn.`);
});

document.getElementById("startBtn").addEventListener("click", () => {
  rules.bonusSix = document.getElementById("ruleBonusSix").checked;
  rules.sixToStart = document.getElementById("ruleSixToStart").checked;

  players = [];
  for (let i = 0; i < playerCount; i++) {
    const raw = document.getElementById(`pName${i}`).value.trim();
    players.push({
      name: raw || `Player ${i + 1}`,
      color: COLORS[i],
      pos: 0
    });
  }

  currentIdx = 0;
  gameOver = false;
  historyStack = [];

  document.getElementById("setupView").classList.add("hidden");
  document.getElementById("gameView").classList.remove("hidden");

  buildBoard();
renderTokens();
renderHUD(${players[0].name}, roll your physical die and tap 1–6!);
});
document.getElementById("resetBtn").addEventListener("click", () => {
document.getElementById("gameView").classList.add("hidden");
document.getElementById("setupView").classList.remove("hidden");
});
