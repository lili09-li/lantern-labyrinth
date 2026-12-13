// All drawing for Lantern Labyrinth: a stone labyrinth lit by the keeper's
// lantern. Cells you have walked stay lit on both the board and the minimap,
// so the map visibly fills in as you explore.
import { DIFFICULTIES } from './config.js';

export const COLOURS = {
  ink: '#eef2ff',
  dim: '#93a4c8',
  gold: '#ffc857',
  ember: '#ff8c42',
  teal: '#3ee6c4',
  violet: '#b388ff',
  panel: 'rgba(16, 22, 42, 0.88)',
  panelEdge: 'rgba(140, 170, 255, 0.35)',
};

export function layout(state, width, height) {
  const sidebarW = width > 860 ? 308 : 0;
  const boardW = width - sidebarW - 48;
  const boardH = height - 48;
  const cell = Math.floor(Math.min(boardW / state.maze.cols, boardH / state.maze.rows));
  const mazeW = cell * state.maze.cols;
  const mazeH = cell * state.maze.rows;
  const ox = Math.floor((width - sidebarW - mazeW) / 2);
  const oy = Math.floor((height - mazeH) / 2);
  return {
    cell, ox, oy, mazeW, mazeH, sidebarW,
    sidebarX: width - sidebarW - 16,
    width, height,
  };
}

export function buttonsFor(state, lay) {
  const buttons = [];
  if (state.screen === 'title') {
    const cardW = Math.min(560, lay.width - 80);
    const x = (lay.width - cardW) / 2;
    DIFFICULTIES.forEach((d, i) => {
      buttons.push({ id: `difficulty-${i}`, x, y: lay.height / 2 - 58 + i * 76, w: cardW, h: 64 });
    });
    buttons.push({ id: 'start', x: lay.width / 2 - 150, y: lay.height / 2 + 182, w: 300, h: 56 });
  } else if (state.screen === 'win') {
    buttons.push({ id: 'next', x: lay.width / 2 - 170, y: lay.height / 2 + 128, w: 160, h: 52 });
    buttons.push({ id: 'again', x: lay.width / 2 + 10, y: lay.height / 2 + 128, w: 160, h: 52 });
  } else if (state.screen === 'paused') {
    buttons.push({ id: 'resume', x: lay.width / 2 - 130, y: lay.height / 2 + 30, w: 260, h: 52 });
    buttons.push({ id: 'quit', x: lay.width / 2 - 130, y: lay.height / 2 + 96, w: 260, h: 52 });
  }
  if (lay.sidebarW && state.screen !== 'title') {
    const y = lay.height - 118;
    const labels = [['hint', 'Hint (H)'], ['pause', 'Pause (P)'], ['restart', 'Restart (R)'], ['mute', state.muted ? 'Sound off' : 'Sound on']];
    labels.forEach(([id, label], i) => {
      buttons.push({
        id, label,
        x: lay.sidebarX + (i % 2) * 142,
        y: y + Math.floor(i / 2) * 48,
        w: 134, h: 40,
      });
    });
  }
  return buttons;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = COLOURS.panel) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = COLOURS.ink, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawBackground(ctx, lay, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, lay.height);
  grad.addColorStop(0, '#0d1330');
  grad.addColorStop(0.55, '#0a0e22');
  grad.addColorStop(1, '#070a18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, lay.width, lay.height);
  // Deterministic fireflies drifting over the dark.
  for (let i = 0; i < 70; i++) {
    const seed = i * 137.5;
    const x = ((seed * 7.13) % lay.width) + Math.sin(time * 0.4 + i) * 14;
    const y = ((seed * 3.71) % lay.height) + Math.cos(time * 0.3 + i * 1.7) * 10;
    const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(time * 0.8 + i * 2.3));
    ctx.beginPath();
    ctx.arc(x, y, i % 5 === 0 ? 2 : 1.2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 205, 110, ${twinkle * 0.5})`;
    ctx.fill();
  }
}

function cellCentre(lay, x, y) {
  return [lay.ox + (x + 0.5) * lay.cell, lay.oy + (y + 0.5) * lay.cell];
}

function drawMaze(ctx, state, lay, time) {
  const { maze } = state;
  const { cell } = lay;
  // Floor: explored stone is warm and lit, the unknown stays cold slate.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const seen = state.explored.has(y * maze.cols + x);
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = seen
        ? (checker ? '#2b3358' : '#252d4e')
        : (checker ? '#151b36' : '#121830');
      ctx.fillRect(lay.ox + x * cell, lay.oy + y * cell, cell + 1, cell + 1);
    }
  }
  // Trail of walked cells.
  ctx.fillStyle = 'rgba(62, 230, 196, 0.16)';
  for (const key of state.trail) {
    const x = key % maze.cols;
    const y = Math.floor(key / maze.cols);
    ctx.beginPath();
    ctx.arc(...cellCentre(lay, x, y), cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hint path, shown briefly after pressing H.
  if (state.hintPath.length && time < state.hintUntil) {
    ctx.strokeStyle = 'rgba(255, 200, 87, 0.85)';
    ctx.lineWidth = Math.max(3, cell * 0.14);
    ctx.lineCap = 'round';
    ctx.setLineDash([cell * 0.32, cell * 0.24]);
    ctx.beginPath();
    state.hintPath.forEach(([x, y], i) => {
      const [cx, cy] = cellCentre(lay, x, y);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Walls: thick rounded stone, brighter where explored.
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.walls[y * maze.cols + x];
      const seen = state.explored.has(y * maze.cols + x);
      ctx.strokeStyle = seen ? '#8fa3e8' : '#3d4a7d';
      ctx.lineWidth = Math.max(3, cell * 0.16);
      const left = lay.ox + x * cell;
      const top = lay.oy + y * cell;
      ctx.beginPath();
      if (walls & 1) { ctx.moveTo(left, top); ctx.lineTo(left + cell, top); }
      if (walls & 8) { ctx.moveTo(left, top); ctx.lineTo(left, top + cell); }
      if (y === maze.rows - 1 && (walls & 4)) { ctx.moveTo(left, top + cell); ctx.lineTo(left + cell, top + cell); }
      if (x === maze.cols - 1 && (walls & 2)) { ctx.moveTo(left + cell, top); ctx.lineTo(left + cell, top + cell); }
      ctx.stroke();
    }
  }
  // Start marker.
  const [sx, sy] = cellCentre(lay, 0, 0);
  ctx.strokeStyle = 'rgba(62, 230, 196, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
}

function drawShard(ctx, cx, cy, r, time, index) {
  const bob = Math.sin(time * 2.4 + index * 1.9) * r * 0.16;
  const glow = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, r * 2.6);
  glow.addColorStop(0, 'rgba(255, 200, 87, 0.55)');
  glow.addColorStop(1, 'rgba(255, 200, 87, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy + bob, r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(Math.sin(time * 1.8 + index) * 0.35);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.62, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.62, 0);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#fff3c4');
  grad.addColorStop(0.5, COLOURS.gold);
  grad.addColorStop(1, COLOURS.ember);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#fff8e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawGate(ctx, state, lay, time) {
  const { cell } = lay;
  const [cx, cy] = cellCentre(lay, state.gate.x, state.gate.y);
  const unlocked = state.shards.every((s) => s.taken);
  const pulse = 0.75 + 0.25 * Math.sin(time * 3);
  if (unlocked) {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.7);
    glow.addColorStop(0, `rgba(62, 230, 196, ${0.55 * pulse})`);
    glow.addColorStop(1, 'rgba(62, 230, 196, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Archway.
  ctx.strokeStyle = unlocked ? COLOURS.teal : '#7c8ab5';
  ctx.lineWidth = Math.max(3, cell * 0.14);
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.34, cy + cell * 0.38);
  ctx.lineTo(cx - cell * 0.34, cy - cell * 0.05);
  ctx.arc(cx, cy - cell * 0.05, cell * 0.34, Math.PI, 0);
  ctx.lineTo(cx + cell * 0.34, cy + cell * 0.38);
  ctx.stroke();
  ctx.fillStyle = unlocked ? 'rgba(62, 230, 196, 0.28)' : 'rgba(90, 105, 150, 0.25)';
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.34, cy + cell * 0.38);
  ctx.lineTo(cx - cell * 0.34, cy - cell * 0.05);
  ctx.arc(cx, cy - cell * 0.05, cell * 0.34, Math.PI, 0);
  ctx.lineTo(cx + cell * 0.34, cy + cell * 0.38);
  ctx.closePath();
  ctx.fill();
  text(ctx, unlocked ? 'EXIT' : '🔒', cx, cy + cell * 0.12, Math.max(10, cell * 0.3),
    unlocked ? '#d8fff4' : '#aebadd', 'center', 800);
}

function drawKeeper(ctx, state, lay, time) {
  const { cell } = lay;
  const [cx, cy] = cellCentre(lay, state.player.px, state.player.py);
  // Lantern light.
  const flicker = 1 + Math.sin(time * 9) * 0.03 + Math.sin(time * 23) * 0.02;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 2.7 * flicker);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.34)');
  glow.addColorStop(0.55, 'rgba(255, 160, 70, 0.13)');
  glow.addColorStop(1, 'rgba(255, 160, 70, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 2.7 * flicker, 0, Math.PI * 2);
  ctx.fill();
  const bob = state.player.moving ? Math.abs(Math.sin(time * 11)) * cell * 0.05 : 0;
  // Cloak.
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.36 - bob);
  ctx.quadraticCurveTo(cx + cell * 0.34, cy - cell * 0.1, cx + cell * 0.3, cy + cell * 0.36);
  ctx.quadraticCurveTo(cx, cy + cell * 0.46, cx - cell * 0.3, cy + cell * 0.36);
  ctx.quadraticCurveTo(cx - cell * 0.34, cy - cell * 0.1, cx, cy - cell * 0.36 - bob);
  const cloak = ctx.createLinearGradient(cx, cy - cell * 0.4, cx, cy + cell * 0.45);
  cloak.addColorStop(0, '#ffb35c');
  cloak.addColorStop(1, '#e85d3d');
  ctx.fillStyle = cloak;
  ctx.fill();
  ctx.strokeStyle = '#ffd9a0';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Hood and face.
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.14 - bob, cell * 0.19, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe3c2';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.2 - bob, cell * 0.21, Math.PI * 0.95, Math.PI * 2.05);
  ctx.strokeStyle = '#b23c2a';
  ctx.lineWidth = cell * 0.1;
  ctx.stroke();
  ctx.fillStyle = '#33241d';
  const look = state.player.facing * cell * 0.05;
  ctx.beginPath();
  ctx.arc(cx - cell * 0.07 + look, cy - cell * 0.13 - bob, cell * 0.028, 0, Math.PI * 2);
  ctx.arc(cx + cell * 0.07 + look, cy - cell * 0.13 - bob, cell * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand.
  const lx = cx + state.player.facing * cell * 0.36;
  const ly = cy + cell * 0.14 + Math.sin(time * 5) * cell * 0.03;
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + state.player.facing * cell * 0.2, cy + cell * 0.05);
  ctx.lineTo(lx, ly - cell * 0.14);
  ctx.stroke();
  roundRect(ctx, lx - cell * 0.1, ly - cell * 0.14, cell * 0.2, cell * 0.28, 3);
  ctx.fillStyle = '#ffe9a8';
  ctx.fill();
  ctx.strokeStyle = '#a87c2f';
  ctx.stroke();
}

function drawSentry(ctx, sentry, lay, time, index) {
  const { cell } = lay;
  const [cx, cy] = cellCentre(lay, sentry.px, sentry.py);
  const hover = Math.sin(time * 3.2 + index * 2.1) * cell * 0.06;
  const glow = ctx.createRadialGradient(cx, cy + hover, 0, cx, cy + hover, cell * 1.15);
  glow.addColorStop(0, 'rgba(179, 136, 255, 0.4)');
  glow.addColorStop(1, 'rgba(179, 136, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy + hover, cell * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.3, cy + cell * 0.34 + hover);
  ctx.quadraticCurveTo(cx - cell * 0.38, cy - cell * 0.3 + hover, cx, cy - cell * 0.38 + hover);
  ctx.quadraticCurveTo(cx + cell * 0.38, cy - cell * 0.3 + hover, cx + cell * 0.3, cy + cell * 0.34 + hover);
  for (let i = 0; i < 4; i++) {
    const x0 = cx + cell * (0.3 - i * 0.2);
    ctx.lineTo(x0 - cell * 0.1, cy + cell * 0.2 + hover + Math.sin(time * 6 + i) * cell * 0.03);
    ctx.lineTo(x0 - cell * 0.2, cy + cell * 0.34 + hover);
  }
  ctx.closePath();
  const body = ctx.createLinearGradient(cx, cy - cell * 0.4, cx, cy + cell * 0.4);
  body.addColorStop(0, '#6d4bc4');
  body.addColorStop(1, '#3a2a72');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = COLOURS.violet;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Eyes track the keeper.
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath();
  ctx.arc(cx - cell * 0.12, cy - cell * 0.08 + hover, cell * 0.055, 0, Math.PI * 2);
  ctx.arc(cx + cell * 0.12, cy - cell * 0.08 + hover, cell * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 230, 109, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy + cell * 0.14 + hover, cell * 0.1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMinimap(ctx, state, lay) {
  const { maze } = state;
  const x0 = lay.sidebarX;
  const y0 = 260;
  const w = 276;
  const cell = Math.min(w / maze.cols, 176 / maze.rows);
  const mw = cell * maze.cols;
  const mh = cell * maze.rows;
  text(ctx, 'MAP — fills as you explore', x0, y0 - 16, 12, COLOURS.dim, 'left', 700);
  panel(ctx, x0 - 6, y0 - 4, mw + 12, mh + 12, 'rgba(10, 14, 30, 0.9)');
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const seen = state.explored.has(y * maze.cols + x);
      ctx.fillStyle = seen ? '#46538c' : '#141a33';
      ctx.fillRect(x0 + x * cell, y0 + 2 + y * cell, cell - 0.6, cell - 0.6);
    }
  }
  for (const shard of state.shards) {
    if (shard.taken || !state.explored.has(shard.y * maze.cols + shard.x)) continue;
    ctx.fillStyle = COLOURS.gold;
    ctx.beginPath();
    ctx.arc(x0 + (shard.x + 0.5) * cell, y0 + 2 + (shard.y + 0.5) * cell, Math.max(2.4, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.explored.has(state.gate.y * maze.cols + state.gate.x) || state.shards.every((s) => s.taken)) {
    ctx.fillStyle = COLOURS.teal;
    ctx.fillRect(x0 + state.gate.x * cell + 1, y0 + 3 + state.gate.y * cell, cell - 2, cell - 2);
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x0 + (state.player.px + 0.5) * cell, y0 + 2 + (state.player.py + 0.5) * cell, Math.max(2.8, cell * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLOURS.ember;
  ctx.lineWidth = 2;
  ctx.stroke();
  return y0 + mh + 26;
}

function drawSidebar(ctx, state, lay, time) {
  if (!lay.sidebarW) return;
  const x = lay.sidebarX;
  text(ctx, '🏮 LANTERN', x, 36, 25, COLOURS.ink, 'left', 800);
  text(ctx, 'LABYRINTH', x, 64, 25, COLOURS.gold, 'left', 800);
  text(ctx, `${DIFFICULTIES[state.difficulty].label} · Level ${state.level}`, x, 92, 14, COLOURS.dim);
  // Stat cards.
  const stats = [
    ['TIME', formatTime(state.timer), `par ${formatTime(state.spec.parSeconds)}`],
    ['STEPS', String(state.steps), `best ${state.bestSteps ?? '—'}`],
    ['SCORE', String(state.score), `caught ×${state.caught}`],
    ['EXPLORED', `${Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100)}%`, `${state.explored.size}/${state.maze.cols * state.maze.rows} cells`],
  ];
  stats.forEach(([label, value, sub], i) => {
    const cx = x + (i % 2) * 142;
    const cy = 112 + Math.floor(i / 2) * 66;
    panel(ctx, cx, cy, 134, 58, 'rgba(18, 25, 50, 0.85)');
    text(ctx, label, cx + 12, cy + 15, 11, COLOURS.dim, 'left', 700);
    text(ctx, value, cx + 12, cy + 36, 23, COLOURS.ink, 'left', 800);
    text(ctx, sub, cx + 122, cy + 47, 10, COLOURS.dim, 'right');
  });
  const afterMap = drawMinimap(ctx, state, lay);
  // Shard tracker.
  text(ctx, 'SUN SHARDS', x, afterMap + 8, 12, COLOURS.dim, 'left', 700);
  state.shards.forEach((shard, i) => {
    const cx = x + 22 + i * 46;
    if (shard.taken) drawShard(ctx, cx, afterMap + 40, 13, time, i);
    else {
      ctx.strokeStyle = 'rgba(255, 200, 87, 0.4)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, afterMap + 27);
      ctx.lineTo(cx + 8, afterMap + 40);
      ctx.lineTo(cx, afterMap + 53);
      ctx.lineTo(cx - 8, afterMap + 40);
      ctx.closePath();
      ctx.stroke();
    }
  });
  const unlocked = state.shards.every((s) => s.taken);
  text(ctx, unlocked ? 'Gate open — run for the EXIT!' : 'Collect every shard to open the gate',
    x, afterMap + 68, 13,
    unlocked ? COLOURS.teal : COLOURS.dim, 'left', 700);
  // Controls.
  const controls = [
    'Move  WASD / arrows / swipe / click a cell',
    'Hint  H (−25 pts)    Pause  P    Restart  R',
    'Sentries send you back to the start, +10s.',
  ];
  controls.forEach((line, i) => {
    text(ctx, line, x, afterMap + 94 + i * 20, 12.5, COLOURS.dim);
  });
  // Sidebar buttons.
  for (const button of buttonsFor(state, lay)) {
    if (!button.label) continue;
    panel(ctx, button.x, button.y, button.w, button.h, 'rgba(28, 38, 74, 0.92)');
    text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2, 14, COLOURS.ink, 'center', 700);
  }
}

function drawMessage(ctx, state, lay, time) {
  if (!state.message || time > state.messageUntil) return;
  const w = Math.min(560, lay.width - 120);
  const x = (lay.width - lay.sidebarW - w) / 2;
  panel(ctx, x, 22, w, 46, 'rgba(24, 32, 64, 0.94)');
  text(ctx, state.message, x + w / 2, 45, 17, COLOURS.gold, 'center', 700);
}

function drawTitle(ctx, state, lay, time) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.62)';
  ctx.fillRect(0, 0, lay.width, lay.height);
  const cx = lay.width / 2;
  text(ctx, '🏮', cx, lay.height / 2 - 238, 54, COLOURS.ink, 'center');
  text(ctx, 'LANTERN LABYRINTH', cx, lay.height / 2 - 182, 52, COLOURS.ink, 'center', 800);
  text(ctx, 'Gather the sun shards. Open the gate. Outrun the sentries.',
    cx, lay.height / 2 - 140, 19, COLOURS.gold, 'center', 600);
  text(ctx, 'Every maze is generated fresh — your lantern lights the map as you walk.',
    cx, lay.height / 2 - 110, 15, COLOURS.dim, 'center');
  for (const button of buttonsFor(state, lay)) {
    if (button.id.startsWith('difficulty-')) {
      const index = Number(button.id.split('-')[1]);
      const d = DIFFICULTIES[index];
      const selected = index === state.difficulty;
      panel(ctx, button.x, button.y, button.w, button.h,
        selected ? 'rgba(62, 52, 20, 0.95)' : 'rgba(16, 22, 44, 0.9)');
      if (selected) {
        ctx.strokeStyle = COLOURS.gold;
        ctx.lineWidth = 2.4;
        roundRect(ctx, button.x, button.y, button.w, button.h, 18);
        ctx.stroke();
      }
      text(ctx, `${index + 1}.  ${d.label}`, button.x + 26, button.y + 22, 20,
        selected ? COLOURS.gold : COLOURS.ink, 'left', 800);
      text(ctx, d.blurb, button.x + 26, button.y + 46, 14, COLOURS.dim);
      text(ctx, selected ? '◆ selected' : '', button.x + button.w - 26, button.y + 32, 14,
        COLOURS.gold, 'right', 700);
    } else if (button.id === 'start') {
      const grad = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
      grad.addColorStop(0, '#ffb35c');
      grad.addColorStop(1, '#e85d3d');
      roundRect(ctx, button.x, button.y, button.w, button.h, 16);
      ctx.fillStyle = grad;
      ctx.fill();
      text(ctx, '▶  ENTER THE LABYRINTH', cx, button.y + button.h / 2 + 1, 19, '#fff7ea', 'center', 800);
    }
  }
  text(ctx, 'WASD / arrows / swipe / click to move · H hint · P pause · R restart · M mute',
    cx, lay.height / 2 + 272, 14, COLOURS.dim, 'center');
}

function drawWin(ctx, state, lay) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.66)';
  ctx.fillRect(0, 0, lay.width, lay.height);
  const cx = lay.width / 2;
  const cy = lay.height / 2;
  panel(ctx, cx - 300, cy - 230, 600, 430, 'rgba(14, 20, 42, 0.96)');
  text(ctx, '✦ GATE CLEARED ✦', cx, cy - 176, 38, COLOURS.teal, 'center', 800);
  text(ctx, `Level ${state.level} escaped in ${formatTime(state.timer)}`, cx, cy - 130, 19, COLOURS.ink, 'center', 700);
  const stars = state.stars;
  text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), cx, cy - 88, 44, COLOURS.gold, 'center', 800);
  const rows = [
    ['Time', `${formatTime(state.timer)}  (par ${formatTime(state.spec.parSeconds)})`],
    ['Steps', `${state.steps}  (shortest route ${state.solutionLength})`],
    ['Explored', `${Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100)}% of the labyrinth`],
    ['Caught', `${state.caught} time${state.caught === 1 ? '' : 's'}`],
    ['Score', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 220, cy - 34 + i * 34, 16, COLOURS.dim, 'left', 700);
    text(ctx, value, cx + 220, cy - 34 + i * 34, 16, COLOURS.ink, 'right', 700);
  });
  for (const button of buttonsFor(state, lay)) {
    if (button.label) continue; // sidebar buttons draw themselves
    const primary = button.id === 'next';
    panel(ctx, button.x, button.y, button.w, button.h,
      primary ? 'rgba(20, 70, 60, 0.95)' : 'rgba(24, 32, 64, 0.95)');
    text(ctx, primary ? 'Next level ▶' : '↻ Play again', button.x + button.w / 2,
      button.y + button.h / 2, 17, primary ? COLOURS.teal : COLOURS.ink, 'center', 800);
  }
}

function drawPaused(ctx, state, lay) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.66)';
  ctx.fillRect(0, 0, lay.width, lay.height);
  const cx = lay.width / 2;
  const cy = lay.height / 2;
  panel(ctx, cx - 220, cy - 150, 440, 330, 'rgba(14, 20, 42, 0.96)');
  text(ctx, '⏸ PAUSED', cx, cy - 92, 36, COLOURS.ink, 'center', 800);
  text(ctx, `${formatTime(state.timer)} · ${state.steps} steps · score ${state.score}`,
    cx, cy - 44, 16, COLOURS.dim, 'center');
  for (const button of buttonsFor(state, lay)) {
    if (button.label) continue;
    panel(ctx, button.x, button.y, button.w, button.h, 'rgba(24, 32, 64, 0.95)');
    text(ctx, button.id === 'resume' ? '▶ Resume' : '⌂ Back to title',
      button.x + button.w / 2, button.y + button.h / 2, 17, COLOURS.ink, 'center', 800);
  }
}

export function draw(ctx, state, width, height, time) {
  const lay = layout(state, width, height);
  drawBackground(ctx, lay, time);
  drawMaze(ctx, state, lay, time);
  state.shards.forEach((shard, i) => {
    if (shard.taken) return;
    const [cx, cy] = cellCentre(lay, shard.x, shard.y);
    drawShard(ctx, cx, cy, lay.cell * 0.3, time, i);
  });
  drawGate(ctx, state, lay, time);
  state.sentries.forEach((sentry, i) => drawSentry(ctx, sentry, lay, time, i));
  drawKeeper(ctx, state, lay, time);
  drawParticles(ctx, state);
  drawSidebar(ctx, state, lay, time);
  if (state.screen === 'play') drawMessage(ctx, state, lay, time);
  if (state.screen === 'title') drawTitle(ctx, state, lay, time);
  if (state.screen === 'win') drawWin(ctx, state, lay);
  if (state.screen === 'paused') drawPaused(ctx, state, lay);
  return lay;
}
