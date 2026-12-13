// main.js — Labirin Senja: home before dark. Wires the screens together:
// title over a living autopilot demo, twelve evenings, endless dusks, and
// the run itself, where every step spends a minute of sunlight.

import { LEVELS, endlessDef } from './maze.js';
import {
  startRun, stepWalker, autopilotStep, runScore, starsEarned, lightFraction,
} from './world.js';
import {
  VIEW, drawSky, drawMaze, drawHud, drawMinimap, drawHomeCompass,
  drawFireflies, drawTitle, drawLevelSelect, drawEndCard,
  spawnParticles, updateParticles, tileAtScreen,
} from './render.js';
import { createInput } from './input.js';
import { playEvent, ambientCrickets, setMuted, isMuted } from './audio.js';
import { SHOT_SCENES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const game = {
  screen: 'title', // title | levels | play | end
  mode: 'levels',
  levelIndex: 0,
  endlessRound: 0,
  run: null,
  demoRun: null,
  demoTimer: 0,
  levels: LEVELS,
  progress: loadJson('labirin-senja-progress', []),
  bestTimes: loadJson('labirin-senja-best', []),
  particles: [],
  buttons: [],
  lastScore: 0,
  lastStars: 0,
  paused: false,
  get totalStars() { return this.progress.reduce((a, b) => a + (b || 0), 0); },
  finishRun() { finishRun(); },
};

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

function beginLevel(index) {
  game.mode = 'levels';
  game.levelIndex = index;
  game.run = startRun(LEVELS[index], 1207 + index * 131);
  game.screen = 'play';
  game.paused = false;
  announce(LEVELS[index].name + '. Walk home before the light runs out.');
}

function beginEndless(round) {
  game.mode = 'endless';
  game.endlessRound = round;
  game.run = startRun(endlessDef(round), 9042 + round * 733);
  game.screen = 'play';
  game.paused = false;
  announce('Run Home, dusk ' + (round + 1) + '.');
}

function finishRun() {
  const run = game.run;
  game.lastScore = runScore(run);
  game.lastStars = starsEarned(run);
  if (run.state === 'home' && game.mode === 'levels') {
    const i = game.levelIndex;
    game.progress[i] = Math.max(game.progress[i] || 0, game.lastStars);
    const mm = Math.floor(run.seconds / 60), ss = Math.floor(run.seconds % 60);
    const stamp = mm + ':' + String(ss).padStart(2, '0');
    if (!game.bestTimes[i] || stamp < game.bestTimes[i]) game.bestTimes[i] = stamp;
    saveJson('labirin-senja-progress', game.progress);
    saveJson('labirin-senja-best', game.bestTimes);
  }
  announce(run.state === 'home' ? 'Home before dark!' : 'The dark caught you.');
}

function announce(text) { statusLine.textContent = text; }

let moveCooldown = 0;
function tryStep(dx, dy, now) {
  if (game.screen !== 'play' || game.paused || !game.run) return;
  const event = stepWalker(game.run, dx, dy, now);
  if (event) {
    playEvent(event);
    const p = game.run.player;
    spawnParticles(game.particles, p.x * 46 + 23, p.y * 46 + 23, event === 'step' ? 'step' : event);
    if (game.run.state !== 'walking') {
      finishRun();
      setTimeout(() => { if (game.screen === 'play') game.screen = 'end'; }, 900);
    }
  }
  moveCooldown = 0.145;
}

const input = createInput(canvas, {
  onDirection(dx, dy) { tryStep(dx, dy, performance.now() / 1000); },
  onConfirm() {
    if (game.screen === 'title') game.screen = 'levels';
    else if (game.screen === 'end') nextOrRetry();
  },
  onBack() {
    if (game.screen === 'play' || game.screen === 'end') game.screen = 'levels';
    else if (game.screen === 'levels') game.screen = 'title';
  },
  onRestart() {
    if (game.screen === 'play' || game.screen === 'end') {
      if (game.mode === 'levels') beginLevel(game.levelIndex);
      else beginEndless(game.endlessRound);
    }
  },
  onMute() { setMuted(!isMuted()); },
  onPause() { if (game.screen === 'play') game.paused = !game.paused; },
  onTap(sx, sy) {
    const scale = canvasScale();
    const x = sx / scale.s - scale.ox, y = sy / scale.s - scale.oy;
    for (const b of game.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        pressButton(b.action);
        return;
      }
    }
    if (game.screen === 'play' && game.run) {
      const tile = tileAtScreen(game.run, x, y);
      const dx = Math.sign(tile.x - game.run.player.x);
      const dy = Math.sign(tile.y - game.run.player.y);
      if (Math.abs(tile.x - game.run.player.x) + Math.abs(tile.y - game.run.player.y) === 1) {
        tryStep(dx, dy, performance.now() / 1000);
      }
    }
  },
});

function nextOrRetry() {
  if (game.run && game.run.state === 'home') {
    if (game.mode === 'levels' && game.levelIndex < LEVELS.length - 1) beginLevel(game.levelIndex + 1);
    else if (game.mode === 'endless') beginEndless(game.endlessRound + 1);
    else game.screen = 'levels';
  } else if (game.mode === 'levels') beginLevel(game.levelIndex);
  else beginEndless(game.endlessRound);
}

function pressButton(action) {
  if (action === 'levels') game.screen = 'levels';
  else if (action === 'title') game.screen = 'title';
  else if (action === 'endless') beginEndless(0);
  else if (action === 'next' || action === 'retry') {
    if (action === 'retry') {
      if (game.mode === 'levels') beginLevel(game.levelIndex);
      else beginEndless(game.endlessRound);
    } else nextOrRetry();
  } else if (action.startsWith('level:')) beginLevel(Number(action.slice(6)));
}

function canvasScale() {
  const s = Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  return { s, ox: (canvas.width - VIEW.w * s) / 2 / s, oy: (canvas.height - VIEW.h * s) / 2 / s };
}

function resize() {
  canvas.width = window.innerWidth * Math.min(2, window.devicePixelRatio || 1);
  canvas.height = window.innerHeight * Math.min(2, window.devicePixelRatio || 1);
}
window.addEventListener('resize', resize);
resize();

// The title screen plays itself behind the words: an autopilot walking home
// through the shadow-shortcut evening, dusk falling as it goes.
function ensureDemo() {
  if (!game.demoRun || game.demoRun.state !== 'walking') {
    game.demoRun = startRun(LEVELS[7], 1207);
  }
}

let lastTime = performance.now() / 1000;
function frame() {
  const now = performance.now() / 1000;
  const dt = Math.min(0.05, now - lastTime);
  lastTime = now;

  const scale = canvasScale();
  ctx.setTransform(scale.s, 0, 0, scale.s, scale.ox * scale.s, scale.oy * scale.s);
  ctx.fillStyle = '#1b1035';
  ctx.fillRect(-scale.ox, -scale.oy, VIEW.w + scale.ox * 2, VIEW.h + scale.oy * 2);

  if (game.screen === 'title' || game.screen === 'levels') {
    ensureDemo();
    game.demoTimer -= dt;
    if (game.demoTimer <= 0) {
      autopilotStep(game.demoRun, now);
      game.demoTimer = 0.21;
    }
    smoothPlayer(game.demoRun, dt);
    drawSky(ctx, lightFraction(game.demoRun), now);
    drawMaze(ctx, game.demoRun, now, []);
    drawFireflies(ctx, lightFraction(game.demoRun), now);
    game.buttons = game.screen === 'title' ? drawTitle(ctx, game, now) : drawLevelSelect(ctx, game);
  } else if (game.run) {
    const run = game.run;
    if (game.screen === 'play' && !game.paused && run.state === 'walking') {
      run.seconds += dt;
      moveCooldown -= dt;
      const held = input.heldDirection();
      if (held && moveCooldown <= 0) tryStep(held[0], held[1], now);
      ambientCrickets(dt, 1 - lightFraction(run));
    }
    run.bump = Math.max(0, run.bump - dt * 3.2);
    smoothPlayer(run, dt);
    updateParticles(game.particles, dt);
    drawSky(ctx, lightFraction(run), now);
    drawMaze(ctx, run, now, game.particles);
    drawFireflies(ctx, lightFraction(run), now);
    drawHomeCompass(ctx, run, now);
    drawMinimap(ctx, run);
    drawHud(ctx, run, now, isMuted());
    if (game.paused) {
      ctx.fillStyle = 'rgba(16,10,40,0.55)';
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      ctx.fillStyle = '#ffe9c4';
      ctx.font = 'bold 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused — the sun waits for no one', VIEW.w / 2, VIEW.h / 2);
    }
    game.buttons = game.screen === 'end' ? drawEndCard(ctx, game, run) : [];
  }

  requestAnimationFrame(frame);
}

// The walker glides between tiles; the grid decides, the eye enjoys.
function smoothPlayer(run, dt) {
  const p = run.player;
  const speed = 9.5 * dt;
  p.px += Math.max(-speed, Math.min(speed, p.x - p.px));
  p.py += Math.max(-speed, Math.min(speed, p.y - p.py));
}

// Screenshot scenes and a headless self-check hook for the maker.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot && SHOT_SCENES[shot]) SHOT_SCENES[shot](game);
window.__labirinSenja = { game, LEVELS, startRun, autopilotStep };

requestAnimationFrame(frame);
