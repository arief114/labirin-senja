// world.js — one run home: the walker, the sinking sun, and what each step
// costs. Every step spends a minute of light; the HUD economy (light left
// versus steps home) is computed here so it can never drift from the truth.

import { TILE, buildLevel, bfsDistances, bfsNextStep, key2 } from './maze.js';

export const WALK_SECONDS_PER_TILE = 0.16;

export function startRun(def, seed) {
  const level = buildLevel(def, seed);
  const run = {
    level,
    player: { x: level.start.x, y: level.start.y, px: level.start.x, py: level.start.y, facing: 1 },
    lightLeft: level.lightBudget,
    steps: 0,
    seconds: 0,
    hasKey: false,
    hasLantern: false,
    starsGot: 0,
    explored: new Set(),
    bridgeCrossed: false,
    shadowWarned: false,
    state: 'walking', // walking | home | dark
    message: '',
    messageUntil: 0,
    bump: 0,
    trail: [],
  };
  revealAround(run, 3);
  return run;
}

export function lightFraction(run) {
  return Math.max(0, run.lightLeft / run.level.lightBudget);
}

export function shadowGateOpen(run) {
  return lightFraction(run) > (run.level.shadowClosesAt || 0);
}

// What the walker may step on right now, given key, bridge and shadow.
export function passableNow(run) {
  const { grid } = run.level;
  return (x, y) => {
    const t = grid[y][x];
    if (t === TILE.WALL || t === TILE.RIVER) return false;
    if (t === TILE.DOOR) return run.hasKey;
    if (t === TILE.SHADOW_GATE) return shadowGateOpen(run);
    if (t === TILE.BRIDGE) return !run.bridgeCrossed;
    return true;
  };
}

// Steps still needed to reach home from here — the number the whole game
// is priced against. With a key unclaimed, the detour is priced in.
export function stepsHome(run) {
  const { level } = run;
  const passable = passableNow(run);
  if (level.keySpot && !run.hasKey) {
    const toKey = bfsDistances(level, level.keySpot, passable).get(key2(run.player.x, run.player.y));
    const keyHome = bfsDistances(level, level.home, (x, y) => {
      const t = level.grid[y][x];
      return t !== TILE.WALL && t !== TILE.RIVER;
    }).get(key2(level.keySpot.x, level.keySpot.y));
    const around = bfsDistances(level, level.home, passable).get(key2(run.player.x, run.player.y));
    const viaKey = toKey === undefined || keyHome === undefined ? Infinity : toKey + keyHome;
    const best = Math.min(viaKey, around === undefined ? Infinity : around);
    return best === Infinity ? null : best;
  }
  const d = bfsDistances(level, level.home, passable).get(key2(run.player.x, run.player.y));
  return d === undefined ? null : d;
}

// The map fills as you go: cells within sight are inked onto the village map.
export function revealAround(run, radius) {
  const { cols, rows } = run.level;
  const r = run.hasLantern ? radius + 2 : radius;
  for (let y = run.player.y - r; y <= run.player.y + r; y++) {
    for (let x = run.player.x - r; x <= run.player.x + r; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      if (Math.abs(x - run.player.x) + Math.abs(y - run.player.y) <= r + 1) {
        run.explored.add(key2(x, y));
      }
    }
  }
}

function say(run, text, now) {
  run.message = text;
  run.messageUntil = now + 2.6;
}

// Try to step one tile. Returns an event name for sound and particles.
export function stepWalker(run, dx, dy, now) {
  if (run.state !== 'walking') return null;
  const nx = run.player.x + dx;
  const ny = run.player.y + dy;
  const { grid, cols, rows } = run.level;
  if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) { run.bump = 1; return 'bump'; }
  const tile = grid[ny][nx];
  if (dx !== 0) run.player.facing = dx;

  if (tile === TILE.WALL || tile === TILE.RIVER) { run.bump = 1; return 'bump'; }
  if (tile === TILE.DOOR && !run.hasKey) {
    run.bump = 1; say(run, 'The bamboo gate is locked. Find the brass key.', now); return 'locked';
  }
  if (tile === TILE.SHADOW_GATE && !shadowGateOpen(run)) {
    run.bump = 1; say(run, 'Wall-shadow has swallowed the shortcut.', now); return 'locked';
  }
  if (tile === TILE.BRIDGE && run.bridgeCrossed) {
    run.bump = 1; say(run, 'The planks fell behind you. No way back.', now); return 'locked';
  }

  run.trail.push({ x: run.player.x, y: run.player.y });
  run.player.x = nx;
  run.player.y = ny;
  run.steps++;
  run.lightLeft--;
  revealAround(run, 3);

  let event = 'step';
  if (tile === TILE.KEY) {
    run.hasKey = true; grid[ny][nx] = TILE.PATH;
    say(run, 'Brass key! The bamboo gate will open.', now); event = 'key';
  } else if (tile === TILE.DOOR) {
    grid[ny][nx] = TILE.PATH;
    say(run, 'The gate swings open.', now); event = 'door';
  } else if (tile === TILE.LANTERN) {
    run.hasLantern = true; grid[ny][nx] = TILE.PATH;
    run.lightLeft += 15;
    say(run, 'A lantern! +15 minutes of light, and the dark pulls back.', now); event = 'lantern';
  } else if (tile === TILE.STAR) {
    run.starsGot++; grid[ny][nx] = TILE.PATH;
    say(run, 'A dusk star. ' + run.starsGot + ' of ' + run.level.starSpots.length + '.', now); event = 'star';
  } else if (tile === TILE.BRIDGE) {
    say(run, 'The planks creak under you…', now); event = 'bridge';
  } else if (tile === TILE.SHADOW_GATE) {
    say(run, 'Through the shadow shortcut, while it lasts!', now); event = 'shadow';
  }

  // Leaving the bridge tile drops the planks into the river.
  if (run.level.bridgeSpot && !run.bridgeCrossed) {
    const b = run.level.bridgeSpot;
    const onBridge = run.player.x === b.x && run.player.y === b.y;
    const wasOnBridge = run.trail.length && run.trail[run.trail.length - 1].x === b.x && run.trail[run.trail.length - 1].y === b.y;
    if (wasOnBridge && !onBridge) {
      run.bridgeCrossed = true;
      grid[b.y][b.x] = TILE.RIVER;
      say(run, 'The bridge is gone. Forward is the only way.', now);
      event = 'collapse';
    }
  }

  if (run.level.shadowSpot && !run.shadowWarned && lightFraction(run) <= (run.level.shadowClosesAt || 0) + 0.12) {
    run.shadowWarned = true;
    if (event === 'step') say(run, 'The shadow is reaching for the shortcut…', now);
  }

  if (tile === TILE.HOME) {
    run.state = 'home';
    event = 'home';
  } else if (run.lightLeft <= 0) {
    run.state = 'dark';
    event = 'dark';
  }
  return event;
}

// Score for a finished run: light to spare is the prize, stars are honour.
export function runScore(run) {
  if (run.state !== 'home') return 0;
  return Math.max(0, run.lightLeft) * 10 + run.starsGot * 150 + 500;
}

export function starsEarned(run) {
  if (run.state !== 'home') return 0;
  const frac = lightFraction(run);
  return frac > 0.35 ? 3 : frac > 0.15 ? 2 : 1;
}

// The autopilot walks the true shortest route — used for the menu demo,
// screenshots, and proving every level can be finished inside its budget.
export function autopilotStep(run, now) {
  const { level } = run;
  const passable = passableNow(run);
  let target = level.home;
  if (level.keySpot && !run.hasKey) {
    const around = bfsDistances(level, level.home, passable).get(key2(run.player.x, run.player.y));
    const toKey = bfsDistances(level, level.keySpot, passable).get(key2(run.player.x, run.player.y));
    if (around === undefined || (toKey !== undefined && toKey < around)) target = level.keySpot;
  }
  const next = bfsNextStep(level, run.player, target, passable);
  if (!next) return null;
  return stepWalker(run, next.x - run.player.x, next.y - run.player.y, now);
}
