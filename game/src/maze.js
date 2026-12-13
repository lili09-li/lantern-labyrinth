// Procedural labyrinth generation: a recursive-backtracker maze, then a few
// walls knocked through ("braiding") so chases have escape loops instead of
// only dead ends. Walls are a bitmask per cell: 1 north, 2 east, 4 south, 8 west.
import { shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 1, opposite: 4, name: 'north' },
  { dx: 1, dy: 0, wall: 2, opposite: 8, name: 'east' },
  { dx: 0, dy: 1, wall: 4, opposite: 1, name: 'south' },
  { dx: -1, dy: 0, wall: 8, opposite: 2, name: 'west' },
];

export function generateMaze(rng, cols, rows, braidChance = 0.12) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  visited[0] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[ny * cols + nx]) options.push({ dir, nx, ny });
    }
    if (!options.length) {
      stack.pop();
      continue;
    }
    const { dir, nx, ny } = options[Math.floor(rng() * options.length)];
    walls[y * cols + x] &= ~dir.wall;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }
  // Braid: open extra loops so a sentry behind you is not a death sentence.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (rng() > braidChance) continue;
      const closed = DIRS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[y * cols + x] & dir.wall);
      });
      if (!closed.length) continue;
      const dir = closed[Math.floor(rng() * closed.length)];
      walls[y * cols + x] &= ~dir.wall;
      walls[(y + dir.dy) * cols + (x + dir.dx)] &= ~dir.opposite;
    }
  }
  return { cols, rows, walls };
}

export function canMove(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
  return !(maze.walls[y * maze.cols + x] & dir.wall);
}

export function neighbours(maze, x, y) {
  return DIRS.filter((dir) => canMove(maze, x, y, dir));
}

// Breadth-first distances from one cell; used to place the gate and the sun
// shards far apart, and to give the hint key a real shortest path.
export function distancesFrom(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const dir of neighbours(maze, x, y)) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (dist[ny * maze.cols + nx] === -1) {
        dist[ny * maze.cols + nx] = dist[y * maze.cols + x] + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

export function shortestPath(maze, sx, sy, tx, ty) {
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [[sx, sy]];
  prev[sy * maze.cols + sx] = -1;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const dir of neighbours(maze, x, y)) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (prev[ny * maze.cols + nx] === -2) {
        prev[ny * maze.cols + nx] = y * maze.cols + x;
        queue.push([nx, ny]);
      }
    }
  }
  if (prev[ty * maze.cols + tx] === -2) return [];
  const path = [];
  let at = ty * maze.cols + tx;
  while (at !== -1) {
    path.push([at % maze.cols, Math.floor(at / maze.cols)]);
    at = prev[at];
  }
  return path.reverse();
}

// Place the gate at the farthest cell from the start, then spread the shards
// so each one is a genuine detour: greedily maximise the minimum distance to
// the start, the gate and the shards already placed.
export function placeFeatures(rng, maze, shardCount) {
  const fromStart = distancesFrom(maze, 0, 0);
  let gate = [maze.cols - 1, maze.rows - 1];
  let best = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (fromStart[y * maze.cols + x] > best) {
        best = fromStart[y * maze.cols + x];
        gate = [x, y];
      }
    }
  }
  const anchors = [[0, 0], gate];
  const shards = [];
  const cells = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) cells.push([x, y]);
  }
  shuffle(rng, cells);
  // One distance field per anchor/shard, reused for every candidate cell —
  // recomputing BFS per cell made large mazes visibly stall on level start.
  const fields = anchors.map(([ax, ay]) => distancesFrom(maze, ax, ay));
  for (let s = 0; s < shardCount; s++) {
    let chosen = null;
    let chosenScore = -1;
    for (const [x, y] of cells) {
      if (anchors.some(([ax, ay]) => ax === x && ay === y)) continue;
      if (shards.some((sh) => sh.x === x && sh.y === y)) continue;
      let nearest = Infinity;
      for (const field of fields) {
        nearest = Math.min(nearest, field[y * maze.cols + x]);
      }
      // A little jitter keeps equal mazes from always hiding shards identically.
      const score = nearest + rng() * 2;
      if (score > chosenScore) {
        chosenScore = score;
        chosen = { x, y, taken: false };
      }
    }
    if (chosen) {
      shards.push(chosen);
      fields.push(distancesFrom(maze, chosen.x, chosen.y));
    }
  }
  return { gate: { x: gate[0], y: gate[1] }, shards, solutionLength: best };
}
