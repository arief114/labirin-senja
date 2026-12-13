// maze.js — grows the village mazes and proves each one can be walked home.
// A level is a grid of walls and paths cut by a seeded recursive backtracker,
// braided with loops so wrong turns exist, then dressed with the mechanic the
// level teaches: a key and its gate, a fragile bridge, a lantern, a shadow
// gate that the setting sun closes. Placement is validated by breadth-first
// search, so the walk home always exists and the light budget is honest.

import { makeRng, shuffle, rngInt } from './random.js';

export const TILE = {
  WALL: 0, PATH: 1, HOME: 2, KEY: 3, DOOR: 4, BRIDGE: 5, RIVER: 6,
  LANTERN: 7, SHADOW_GATE: 8, STAR: 9, START: 10,
};

// The twelve walks home, easiest first. Each names a corner of the village,
// grows the maze, and stages one new tool that changes the route.
export const LEVELS = [
  { name: 'Rice Field Path',   cols: 15, rows: 11, slack: 1.68, tools: [] },
  { name: 'Banana Grove',      cols: 17, rows: 11, slack: 1.58, tools: ['stars'] },
  { name: 'Market Alley',      cols: 17, rows: 13, slack: 1.48, tools: ['key'] },
  { name: 'Old Well Lane',     cols: 19, rows: 13, slack: 1.43, tools: ['key', 'stars'] },
  { name: 'River Crossing',    cols: 19, rows: 13, slack: 1.38, tools: ['bridge'] },
  { name: 'Bamboo Thicket',    cols: 21, rows: 15, slack: 1.33, tools: ['bridge', 'stars'] },
  { name: 'Lantern Row',       cols: 21, rows: 15, slack: 1.28, tools: ['lantern'] },
  { name: 'Shadow Shortcut',   cols: 23, rows: 15, slack: 1.28, tools: ['shadow'] },
  { name: 'Two Gates',         cols: 23, rows: 17, slack: 1.23, tools: ['key', 'shadow'] },
  { name: 'Flooded Steps',     cols: 25, rows: 17, slack: 1.18, tools: ['bridge', 'lantern'] },
  { name: 'The Long Dusk',     cols: 27, rows: 19, slack: 1.18, tools: ['key', 'bridge', 'shadow'] },
  { name: 'Home Before Dark',  cols: 29, rows: 19, slack: 1.18, tools: ['key', 'bridge', 'lantern', 'shadow', 'stars'] },
];

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function key2(x, y) { return x + ',' + y; }

// Cut a maze into an odd-sized grid: walls everywhere, paths carved between
// cells two apart, then a few walls knocked down to braid in loops.
function carveMaze(rng, cols, rows) {
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(TILE.WALL));
  const stack = [[1, 1]];
  grid[1][1] = TILE.PATH;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = shuffle(rng, DIRS)
      .map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === TILE.WALL);
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = options[0];
    grid[wy][wx] = TILE.PATH;
    grid[ny][nx] = TILE.PATH;
    stack.push([nx, ny]);
  }
  // Braid: open some dead ends into loops so a wrong turn is a choice,
  // not a corridor with one answer.
  let braided = 0;
  const braidTarget = Math.floor(cols * rows / 55);
  for (let tries = 0; tries < cols * rows * 2 && braided < braidTarget; tries++) {
    const x = 1 + rngInt(rng, cols - 2);
    const y = 1 + rngInt(rng, rows - 2);
    if (grid[y][x] !== TILE.WALL) continue;
    const horiz = grid[y][x - 1] !== TILE.WALL && grid[y][x + 1] !== TILE.WALL;
    const vert = grid[y - 1][x] !== TILE.WALL && grid[y + 1][x] !== TILE.WALL;
    if (horiz !== vert) { grid[y][x] = TILE.PATH; braided++; }
  }
  return grid;
}

// Breadth-first distances over walkable tiles. `passable(x, y)` decides what
// counts as walkable, so keys, bridges and shadow gates can be priced in.
export function bfsDistances(level, from, passable) {
  const { cols, rows } = level;
  const dist = new Map([[key2(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(key2(cur.x, cur.y));
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (dist.has(key2(nx, ny)) || !passable(nx, ny)) continue;
      dist.set(key2(nx, ny), d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// The next step on a shortest walk from `from` to `to`, or null.
export function bfsNextStep(level, from, to, passable) {
  if (from.x === to.x && from.y === to.y) return null;
  const dist = bfsDistances(level, to, passable);
  let best = null, bestD = Infinity;
  for (const [dx, dy] of DIRS) {
    const nx = from.x + dx, ny = from.y + dy;
    const d = dist.get(key2(nx, ny));
    if (d !== undefined && d < bestD && passable(nx, ny)) { bestD = d; best = { x: nx, y: ny }; }
  }
  return best;
}

function deadEnds(grid, cols, rows) {
  const out = [];
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
    if (grid[y][x] !== TILE.PATH) continue;
    const open = DIRS.filter(([dx, dy]) => grid[y + dy][x + dx] !== TILE.WALL).length;
    if (open === 1) out.push({ x, y });
  }
  return out;
}

// Build one level from its definition and a seed. Retries with the next seed
// until every placed tool keeps the walk home possible, so a level is never
// shipped broken.
export function buildLevel(def, seed) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const level = tryBuildLevel(def, seed + attempt * 7919);
    if (level) return level;
  }
  throw new Error('could not build level ' + def.name);
}

function tryBuildLevel(def, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = def;
  const grid = carveMaze(rng, cols, rows);
  const start = { x: 1, y: rows - 2 };
  const home = { x: cols - 2, y: 1 };
  grid[start.y][start.x] = TILE.START;
  grid[home.y][home.x] = TILE.HOME;
  const level = { def, seed, cols, rows, grid, start, home, tools: def.tools.slice() };

  const plain = (x, y) => grid[y][x] !== TILE.WALL && grid[y][x] !== TILE.RIVER;
  const distHome = bfsDistances(level, home, plain);
  const shortest = distHome.get(key2(start.x, start.y));
  if (!shortest) return null;

  const ends = shuffle(rng, deadEnds(grid, cols, rows))
    .filter((p) => !(p.x === start.x && p.y === start.y) && !(p.x === home.x && p.y === home.y));
  const distStart = bfsDistances(level, start, plain);
  const farEnds = ends.filter((p) => (distStart.get(key2(p.x, p.y)) || 0) > shortest * 0.35);
  let endCursor = 0;
  const takeEnd = () => farEnds[endCursor++] || ends[endCursor++] || null;

  // Fragile bridge: a river band crosses the maze with one plank bridge.
  // Crossing is one-way courage: the planks fall behind you.
  if (def.tools.includes('bridge')) {
    const riverX = Math.floor(cols / 2) | 1;
    let bridgeY = -1;
    for (let y = 1; y < rows - 1; y++) {
      if (grid[y][riverX - 1] !== TILE.WALL && grid[y][riverX + 1] !== TILE.WALL) { bridgeY = y; break; }
    }
    if (bridgeY < 0) return null;
    for (let y = 1; y < rows - 1; y++) {
      if (grid[y][riverX] === TILE.PATH) grid[y][riverX] = TILE.RIVER;
    }
    grid[bridgeY][riverX] = TILE.BRIDGE;
    level.bridgeSpot = { x: riverX, y: bridgeY };
    const across = bfsDistances(level, home, plain);
    if (!across.has(key2(start.x, start.y))) return null;
  }

  // Key and gate: the gate stands on the shortest walk home, the key hides
  // in a dead end you must detour to, so the route bends around both.
  if (def.tools.includes('key')) {
    const gateSpot = spotOnShortestWalk(level, start, home, plain, 0.55);
    const keySpot = takeEnd();
    if (!gateSpot || !keySpot) return null;
    grid[gateSpot.y][gateSpot.x] = TILE.DOOR;
    grid[keySpot.y][keySpot.x] = TILE.KEY;
    level.keySpot = keySpot; level.doorSpot = gateSpot;
    // Without the key the gate must matter; with it, home must be reachable.
    const noKey = bfsDistances(level, home, (x, y) => plain(x, y) && grid[y][x] !== TILE.DOOR);
    if (noKey.has(key2(start.x, start.y))) {
      // A way around exists: acceptable only if it is much longer.
      if (noKey.get(key2(start.x, start.y)) < shortest * 1.45) return null;
    }
  }

  // Shadow gate: a shortcut wall that stands open while the sun is high and
  // is swallowed by wall-shadow once the light falls past its threshold.
  if (def.tools.includes('shadow')) {
    const spot = shadowShortcutSpot(level, rng, plain);
    if (!spot) return null;
    grid[spot.y][spot.x] = TILE.SHADOW_GATE;
    level.shadowSpot = spot;
    level.shadowClosesAt = 0.45; // fraction of light remaining
  }

  if (def.tools.includes('lantern')) {
    const spot = takeEnd();
    if (!spot) return null;
    grid[spot.y][spot.x] = TILE.LANTERN;
    level.lanternSpot = spot;
  }

  level.starSpots = [];
  const starCount = def.tools.includes('stars') || def.tools.length >= 3 ? 3 : 2;
  for (let i = 0; i < starCount; i++) {
    const spot = takeEnd();
    if (!spot) break;
    grid[spot.y][spot.x] = TILE.STAR;
    level.starSpots.push(spot);
  }

  // The honest budget: the shortest true walk (key detour priced in),
  // stretched by the level's slack. Every step spends one minute of light.
  const trueWalk = trueWalkLength(level);
  if (!trueWalk) return null;
  level.shortestWalk = trueWalk;
  level.lightBudget = Math.ceil(trueWalk * def.slack) + 6;
  return level;
}

// Shortest walk that respects the key: start -> key -> home when a key exists.
// Priced with the shadow gate already closed, so the budget never depends on
// beating the shadow: the shortcut is a saving, never a requirement.
export function trueWalkLength(level) {
  const { grid } = level;
  const walkable = (x, y) => grid[y][x] !== TILE.WALL && grid[y][x] !== TILE.RIVER && grid[y][x] !== TILE.SHADOW_GATE;
  if (!level.keySpot) {
    const d = bfsDistances(level, level.home, walkable).get(key2(level.start.x, level.start.y));
    return d || null;
  }
  const toKey = bfsDistances(level, level.keySpot, (x, y) => walkable(x, y) && grid[y][x] !== TILE.DOOR)
    .get(key2(level.start.x, level.start.y));
  const keyHome = bfsDistances(level, level.home, walkable).get(key2(level.keySpot.x, level.keySpot.y));
  if (toKey === undefined || keyHome === undefined) return null;
  const around = bfsDistances(level, level.home, (x, y) => walkable(x, y) && grid[y][x] !== TILE.DOOR)
    .get(key2(level.start.x, level.start.y));
  return Math.min(toKey + keyHome, around === undefined ? Infinity : around);
}

function spotOnShortestWalk(level, start, home, passable, fraction) {
  const dist = bfsDistances(level, home, passable);
  let cur = { ...start };
  const path = [cur];
  while (!(cur.x === home.x && cur.y === home.y)) {
    const next = bfsNextStep(level, cur, home, passable);
    if (!next) return null;
    path.push(next);
    cur = next;
    if (path.length > level.cols * level.rows) return null;
  }
  const at = Math.min(path.length - 2, Math.max(1, Math.floor(path.length * fraction)));
  const spot = path[at];
  return level.grid[spot.y][spot.x] === TILE.PATH ? spot : null;
}

// A wall whose opening would shorten the walk home by a real margin: that is
// the shortcut the shadow will take away at dusk.
function shadowShortcutSpot(level, rng, plain) {
  const { grid, cols, rows } = level;
  const base = bfsDistances(level, level.home, plain).get(key2(level.start.x, level.start.y));
  const candidates = [];
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
    if (grid[y][x] !== TILE.WALL) continue;
    const horiz = grid[y][x - 1] !== TILE.WALL && grid[y][x + 1] !== TILE.WALL;
    const vert = grid[y - 1][x] !== TILE.WALL && grid[y + 1][x] !== TILE.WALL;
    if (horiz === vert) continue;
    grid[y][x] = TILE.PATH;
    const opened = bfsDistances(level, level.home, plain).get(key2(level.start.x, level.start.y));
    grid[y][x] = TILE.WALL;
    if (opened !== undefined && base - opened >= 6) candidates.push({ x, y, saving: base - opened });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.saving - a.saving);
  return candidates[rngInt(rng, Math.min(4, candidates.length))];
}

// Endless mode: the walk home that never repeats, one dusk after another.
export function endlessDef(round) {
  const size = Math.min(31, 17 + round * 2);
  const tools = [['stars'], ['key'], ['bridge'], ['shadow'], ['lantern', 'key'], ['bridge', 'shadow']][round % 6];
  return {
    name: 'Run Home — Dusk ' + (round + 1),
    cols: size, rows: Math.min(21, 13 + round),
    slack: Math.max(1.25, 1.7 - round * 0.06),
    tools,
  };
}
