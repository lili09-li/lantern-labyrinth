// Lantern Labyrinth — game state, input and the main loop.
// Guide the lantern keeper through a freshly generated maze, gather every
// sun shard to unlock the gate, and escape while violet sentries patrol.
// The map fills in as you explore; every run is timed, step-counted, scored.
import { DIFFICULTIES, PLAYER_SPEED, LANTERN_RADIUS, CAUGHT_TIME_PENALTY,
  HINT_COST, SHARD_POINTS, GATE_POINTS, levelSpec } from './config.js';
import { makeRng, pick } from './random.js';
import { DIRS, generateMaze, canMove, neighbours, placeFeatures, shortestPath, distancesFrom } from './maze.js';
import { draw, layout, buttonsFor, formatTime } from './render.js';
import * as sfx from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);

const state = {
  screen: 'title',
  difficulty: 1,
  level: 1,
  spec: null,
  maze: null,
  gate: { x: 0, y: 0 },
  shards: [],
  solutionLength: 0,
  player: { x: 0, y: 0, px: 0, py: 0, tx: 0, ty: 0, moving: false, facing: 1 },
  sentries: [],
  explored: new Set(),
  trail: new Set(),
  particles: [],
  timer: 0,
  steps: 0,
  score: 0,
  caught: 0,
  stars: 0,
  bestSteps: null,
  message: '',
  messageUntil: 0,
  hintPath: [],
  hintUntil: 0,
  muted: false,
  autoPath: [],
  graceUntil: 0,
};

let rng = makeRng(baseSeed);
let heldDir = null;
let queuedDir = null;
let lastTime = performance.now() / 1000;
let elapsed = 0;

function announce(message) {
  statusEl.textContent = message;
}

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageUntil = elapsed + seconds;
  announce(message);
}

function reveal() {
  const { maze, player } = state;
  const r = Math.ceil(LANTERN_RADIUS);
  for (let y = player.y - r; y <= player.y + r; y++) {
    for (let x = player.x - r; x <= player.x + r; x++) {
      if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
      const d = Math.hypot(x - player.x, y - player.y);
      if (d <= LANTERN_RADIUS) state.explored.add(y * maze.cols + x);
    }
  }
}

function burst(cellX, cellY, colour, count = 22) {
  const lay = layout(state, canvas.clientWidth, canvas.clientHeight);
  const cx = lay.ox + (cellX + 0.5) * lay.cell;
  const cy = lay.oy + (cellY + 0.5) * lay.cell;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 130;
    state.particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      r: 1.6 + Math.random() * 3,
      life: 0.7 + Math.random() * 0.5,
      maxLife: 1.1,
      colour,
    });
  }
}

function newLevel(level, keepScore) {
  state.level = level;
  const difficulty = DIFFICULTIES[state.difficulty];
  state.spec = levelSpec(difficulty, level);
  rng = makeRng(baseSeed + level * 7919 + state.difficulty * 104729);
  state.maze = generateMaze(rng, state.spec.cols, state.spec.rows, state.spec.braid);
  const placed = placeFeatures(rng, state.maze, state.spec.shards);
  state.gate = placed.gate;
  state.shards = placed.shards;
  state.solutionLength = placed.solutionLength;
  state.player = { x: 0, y: 0, px: 0, py: 0, tx: 0, ty: 0, moving: false, facing: 1 };
  state.explored = new Set();
  state.trail = new Set([0]);
  state.particles = [];
  state.timer = 0;
  state.steps = 0;
  state.caught = 0;
  if (!keepScore) state.score = 0;
  state.hintPath = [];
  state.autoPath = [];
  state.graceUntil = elapsed + 2;
  // Sentries start far from the keeper, spread across the far half.
  const fromStart = distancesFrom(state.maze, 0, 0);
  const farCells = [];
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      if (fromStart[y * state.maze.cols + x] > state.solutionLength * 0.45) farCells.push([x, y]);
    }
  }
  state.sentries = [];
  for (let i = 0; i < state.spec.sentries; i++) {
    const [x, y] = pick(rng, farCells);
    state.sentries.push({ x, y, px: x, py: y, tx: x, ty: y, moving: false, lastX: -1, lastY: -1, wait: i * 0.7 });
  }
  try {
    const best = localStorage.getItem(`lantern-best-${difficulty.id}`);
    state.bestSteps = best ? Number(best) : null;
  } catch { state.bestSteps = null; }
  reveal();
}

function startRun() {
  newLevel(1, false);
  state.screen = 'play';
  say(`Find ${state.spec.shards} sun shards to open the gate!`, 3.2);
  sfx.clickSound();
}

function tryStep(dir) {
  const p = state.player;
  if (p.moving || state.screen !== 'play') return false;
  if (!canMove(state.maze, p.x, p.y, dir)) {
    sfx.bumpSound();
    return false;
  }
  p.tx = p.x + dir.dx;
  p.ty = p.y + dir.dy;
  p.moving = true;
  if (dir.dx) p.facing = dir.dx;
  return true;
}

function arrivePlayer() {
  const p = state.player;
  p.x = p.tx;
  p.y = p.ty;
  p.px = p.x;
  p.py = p.y;
  p.moving = false;
  state.steps++;
  state.trail.add(p.y * state.maze.cols + p.x);
  reveal();
  sfx.stepSound();
  const shardIndex = state.shards.findIndex((s) => !s.taken && s.x === p.x && s.y === p.y);
  if (shardIndex >= 0) {
    state.shards[shardIndex].taken = true;
    const taken = state.shards.filter((s) => s.taken).length;
    state.score += SHARD_POINTS;
    burst(p.x, p.y, '#ffc857', 30);
    if (taken === state.shards.length) {
      sfx.unlockSound();
      say('✦ The gate is OPEN — run for the EXIT! ✦', 3.4);
    } else {
      sfx.shardSound(taken - 1);
      say(`Sun shard ${taken}/${state.shards.length} — +${SHARD_POINTS}`, 2.2);
    }
  }
  if (p.x === state.gate.x && p.y === state.gate.y) {
    if (state.shards.every((s) => s.taken)) {
      winLevel();
    } else {
      const left = state.shards.filter((s) => !s.taken).length;
      say(`The gate is sealed — ${left} shard${left === 1 ? '' : 's'} still hidden.`, 2.6);
      sfx.bumpSound();
    }
  }
  // Continue a click-to-walk path, then any held key.
  if (state.screen === 'play' && state.autoPath.length) {
    const [nx, ny] = state.autoPath.shift();
    const dir = DIRS.find((d) => p.x + d.dx === nx && p.y + d.dy === ny);
    if (dir) tryStep(dir);
  } else if (state.screen === 'play' && (queuedDir || heldDir)) {
    const dir = queuedDir || heldDir;
    queuedDir = null;
    tryStep(dir);
  }
}

function winLevel() {
  state.screen = 'win';
  const timeBonus = Math.max(0, Math.round((state.spec.parSeconds - state.timer) * 4));
  const exploreBonus = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 200);
  state.score += GATE_POINTS + timeBonus + exploreBonus;
  state.stars = 1
    + (state.timer <= state.spec.parSeconds ? 1 : 0)
    + (state.caught === 0 && state.steps <= state.solutionLength * 2.2 ? 1 : 0);
  burst(state.gate.x, state.gate.y, '#3ee6c4', 46);
  burst(state.gate.x, state.gate.y, '#ffc857', 30);
  sfx.winSound();
  try {
    const key = `lantern-best-${DIFFICULTIES[state.difficulty].id}`;
    const best = localStorage.getItem(key);
    if (!best || state.steps < Number(best)) localStorage.setItem(key, String(state.steps));
  } catch { /* private mode: best score simply is not kept */ }
  announce(`Gate cleared in ${formatTime(state.timer)}, ${state.steps} steps, score ${state.score}.`);
}

function caughtBySentry() {
  if (elapsed < state.graceUntil) return;
  state.caught++;
  state.timer += CAUGHT_TIME_PENALTY;
  state.score = Math.max(0, state.score - 50);
  burst(state.player.x, state.player.y, '#b388ff', 30);
  state.player.x = 0;
  state.player.y = 0;
  state.player.px = 0;
  state.player.py = 0;
  state.player.tx = 0;
  state.player.ty = 0;
  state.player.moving = false;
  state.autoPath = [];
  state.graceUntil = elapsed + 2.5;
  reveal();
  sfx.caughtSound();
  say(`Caught! Back to the start, +${CAUGHT_TIME_PENALTY}s. Your shards stay lit.`, 3);
}

function moveSentry(sentry, dt) {
  if (sentry.wait > 0) {
    sentry.wait -= dt;
    return;
  }
  if (!sentry.moving) {
    const options = neighbours(state.maze, sentry.x, sentry.y)
      .filter((d) => !(sentry.x + d.dx === sentry.lastX && sentry.y + d.dy === sentry.lastY));
    const choices = options.length ? options : neighbours(state.maze, sentry.x, sentry.y);
    if (!choices.length) return;
    // Hunt when the keeper is near (by maze distance), otherwise patrol.
    const distToPlayer = distancesFrom(state.maze, state.player.x, state.player.y);
    const myDist = distToPlayer[sentry.y * state.maze.cols + sentry.x];
    let dir;
    if (myDist >= 0 && myDist <= 7 && elapsed > state.graceUntil) {
      dir = choices.reduce((best, d) => {
        const value = distToPlayer[(sentry.y + d.dy) * state.maze.cols + (sentry.x + d.dx)];
        return value < best.value ? { dir: d, value } : best;
      }, { dir: choices[0], value: Infinity }).dir;
    } else {
      dir = pick(rng, choices);
    }
    sentry.lastX = sentry.x;
    sentry.lastY = sentry.y;
    sentry.tx = sentry.x + dir.dx;
    sentry.ty = sentry.y + dir.dy;
    sentry.moving = true;
  }
  const speed = state.spec.sentrySpeed;
  const dx = sentry.tx - sentry.px;
  const dy = sentry.ty - sentry.py;
  const dist = Math.hypot(dx, dy);
  const step = speed * dt;
  if (dist <= step) {
    sentry.px = sentry.tx;
    sentry.py = sentry.ty;
    sentry.x = sentry.tx;
    sentry.y = sentry.ty;
    sentry.moving = false;
  } else {
    sentry.px += (dx / dist) * step;
    sentry.py += (dy / dist) * step;
  }
}

function showHint() {
  if (state.screen !== 'play') return;
  const target = state.shards.find((s) => !s.taken) || state.gate;
  state.hintPath = shortestPath(state.maze, state.player.x, state.player.y, target.x, target.y);
  state.hintUntil = elapsed + 2.4;
  state.score = Math.max(0, state.score - HINT_COST);
  say(state.shards.some((s) => !s.taken) ? 'The lantern traces a path to a shard…' : 'The lantern traces the way out…', 2);
  sfx.clickSound();
}

function update(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 160 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.screen !== 'play') return;
  state.timer += dt;
  const p = state.player;
  if (p.moving) {
    const dx = p.tx - p.px;
    const dy = p.ty - p.py;
    const dist = Math.hypot(dx, dy);
    const step = PLAYER_SPEED * dt;
    if (dist <= step) arrivePlayer();
    else {
      p.px += (dx / dist) * step;
      p.py += (dy / dist) * step;
    }
  } else if (heldDir) {
    tryStep(heldDir);
  }
  for (const sentry of state.sentries) {
    moveSentry(sentry, dt);
    if (Math.hypot(sentry.px - p.px, sentry.py - p.py) < 0.45) {
      caughtBySentry();
      break;
    }
  }
}

// ---- Input ---------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: DIRS[0], KeyW: DIRS[0],
  ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowLeft: DIRS[3], KeyA: DIRS[3],
};

window.addEventListener('keydown', (event) => {
  if (event.repeat && !KEY_DIRS[event.code]) return;
  const dir = KEY_DIRS[event.code];
  if (dir) {
    event.preventDefault();
    state.autoPath = [];
    heldDir = dir;
    if (state.player.moving) queuedDir = dir;
    else tryStep(dir);
    return;
  }
  if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
    if (state.screen === 'title') {
      state.difficulty = Number(event.code.slice(-1)) - 1;
      newLevel(1, false);
      sfx.clickSound();
    }
  } else if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    if (state.screen === 'title') startRun();
    else if (state.screen === 'win') { newLevel(state.level + 1, true); state.screen = 'play'; }
    else if (state.screen === 'paused') state.screen = 'play';
  } else if (event.code === 'KeyH') showHint();
  else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (state.screen === 'play') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'play';
  } else if (event.code === 'KeyR') {
    if (state.screen === 'play' || state.screen === 'paused' || state.screen === 'win') startRun();
  } else if (event.code === 'KeyM') toggleMute();
});

window.addEventListener('keyup', (event) => {
  if (KEY_DIRS[event.code] && heldDir === KEY_DIRS[event.code]) heldDir = null;
});

function toggleMute() {
  state.muted = !state.muted;
  sfx.setMuted(state.muted);
  say(state.muted ? 'Sound off' : 'Sound on', 1.2);
}

function handleButton(id) {
  if (id.startsWith('difficulty-')) {
    state.difficulty = Number(id.split('-')[1]);
    newLevel(1, false);
    sfx.clickSound();
  } else if (id === 'start' || id === 'again') startRun();
  else if (id === 'next') { newLevel(state.level + 1, true); state.screen = 'play'; say(`Level ${state.level} — a deeper labyrinth…`, 2.6); }
  else if (id === 'resume') state.screen = 'play';
  else if (id === 'quit') { state.screen = 'title'; newLevel(1, false); }
  else if (id === 'hint') showHint();
  else if (id === 'pause') { if (state.screen === 'play') state.screen = 'paused'; }
  else if (id === 'restart') startRun();
  else if (id === 'mute') toggleMute();
}

let pointerStart = null;
canvas.addEventListener('pointerdown', (event) => {
  pointerStart = { x: event.clientX, y: event.clientY, time: performance.now() };
});
canvas.addEventListener('pointerup', (event) => {
  if (!pointerStart) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  pointerStart = null;
  // Swipe: one step in the swipe direction (touch and mouse drag alike).
  if (Math.hypot(dx, dy) > 28 && state.screen === 'play') {
    const dir = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? DIRS[1] : DIRS[3])
      : (dy > 0 ? DIRS[2] : DIRS[0]);
    state.autoPath = [];
    if (state.player.moving) queuedDir = dir;
    else tryStep(dir);
    return;
  }
  const lay = layout(state, canvas.clientWidth, canvas.clientHeight);
  for (const button of buttonsFor(state, lay)) {
    if (event.clientX >= button.x && event.clientX <= button.x + button.w
      && event.clientY >= button.y && event.clientY <= button.y + button.h) {
      handleButton(button.id);
      return;
    }
  }
  // Click a maze cell: walk the shortest route there, step by step.
  if (state.screen === 'play') {
    const cx = Math.floor((event.clientX - lay.ox) / lay.cell);
    const cy = Math.floor((event.clientY - lay.oy) / lay.cell);
    if (cx >= 0 && cy >= 0 && cx < state.maze.cols && cy < state.maze.rows
      && !(cx === state.player.x && cy === state.player.y)) {
      const path = shortestPath(state.maze, state.player.x, state.player.y, cx, cy);
      if (path.length > 1) {
        state.autoPath = path.slice(1);
        if (!state.player.moving) {
          const [nx, ny] = state.autoPath.shift();
          const dir = DIRS.find((d) => state.player.x + d.dx === nx && state.player.y + d.dy === ny);
          if (dir) tryStep(dir);
        }
      }
    }
  }
});

// ---- Screenshot staging (?shot=start|play|deep|end&seed=n) ---------------
function walkPathInstantly(path) {
  for (const [x, y] of path) {
    state.player.x = x;
    state.player.y = y;
    state.player.px = x;
    state.player.py = y;
    state.player.tx = x;
    state.player.ty = y;
    state.steps++;
    state.trail.add(y * state.maze.cols + x);
    reveal();
    const shard = state.shards.find((s) => !s.taken && s.x === x && s.y === y);
    if (shard) {
      shard.taken = true;
      state.score += SHARD_POINTS;
    }
  }
}

function stageShot(kind) {
  if (kind === 'start') {
    state.screen = 'title';
    // Light a welcoming patch behind the title panel.
    walkPathInstantly(shortestPath(state.maze, 0, 0, state.shards[0].x, state.shards[0].y).slice(0, 9));
    state.steps = 0;
    state.score = 0;
    state.shards.forEach((s) => { s.taken = false; });
    return;
  }
  state.screen = 'play';
  if (kind === 'deep') {
    state.difficulty = 2;
    newLevel(3, false);
    state.screen = 'play';
  }
  // Walk to the first shard, then most of the way to the second.
  const first = state.shards[0];
  walkPathInstantly(shortestPath(state.maze, 0, 0, first.x, first.y));
  const second = state.shards[1];
  const leg = shortestPath(state.maze, state.player.x, state.player.y, second.x, second.y);
  walkPathInstantly(leg.slice(1, Math.max(2, Math.floor(leg.length * 0.72))));
  state.timer = kind === 'deep' ? 96 : 47;
  state.score += 120;
  say(kind === 'deep'
    ? 'Level 3 — the sentries are faster down here…'
    : `Sun shard 1/${state.shards.length} — the map fills as you explore`, 30);
  // Park a sentry a few cells away so the threat reads in the still.
  if (state.sentries.length) {
    const near = shortestPath(state.maze, state.player.x, state.player.y, state.gate.x, state.gate.y);
    const spot = near[Math.min(near.length - 1, 5)] || [state.gate.x, state.gate.y];
    Object.assign(state.sentries[0], { x: spot[0], y: spot[1], px: spot[0], py: spot[1], tx: spot[0], ty: spot[1], wait: 999 });
  }
  if (kind === 'end') {
    for (const shard of state.shards) {
      if (!shard.taken) {
        walkPathInstantly(shortestPath(state.maze, state.player.x, state.player.y, shard.x, shard.y).slice(1));
      }
    }
    walkPathInstantly(shortestPath(state.maze, state.player.x, state.player.y, state.gate.x, state.gate.y).slice(1));
    state.timer = 83;
    state.caught = 0;
    state.score = 300;
    winLevel();
  }
}

// ---- Boot and loop ---------------------------------------------------------
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

newLevel(1, false);
const shot = params.get('shot');
if (shot) stageShot(shot);
announce('Lantern Labyrinth. Choose a difficulty and press Enter, or click Enter the Labyrinth.');

function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.05, now - lastTime);
  lastTime = now;
  elapsed += dt;
  if (!shot) update(dt);
  else {
    // Staged screenshots keep particles and fireflies alive but freeze play.
    for (const p of state.particles) { p.life -= dt; }
    state.particles = state.particles.filter((p) => p.life > 0);
  }
  draw(ctx, state, window.innerWidth, window.innerHeight, elapsed);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
