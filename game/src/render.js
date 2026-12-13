// render.js — painting the dusk. The sky sinks from amber to indigo as the
// light budget burns, wall-shadows stretch across the paths, fireflies rise,
// and the home gate glows gold so the way out is never lost in the picture.
// The HUD keeps the whole economy on screen: light left, steps home, time,
// steps taken, key, stars — and the village map inking in as you explore.

import { TILE } from './maze.js';
import { lightFraction, stepsHome, shadowGateOpen } from './world.js';

export const VIEW = { w: 1280, h: 720, hudH: 74 };

const INK = '#fff6e8';
const DIM = 'rgba(255,240,220,0.72)';

function lerp(a, b, t) { return a + (b - a) * t; }
function mixColor(c1, c2, t) {
  return [0, 1, 2].map((i) => Math.round(lerp(c1[i], c2[i], t)));
}
function css(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

// Sky stops from late afternoon (light = 1) to night (light = 0).
const SKY_TOP = [[74, 52, 130], [43, 30, 92], [16, 14, 48]];
const SKY_LOW = [[255, 150, 84], [232, 96, 84], [58, 40, 92]];
function skyAt(stops, light) {
  const t = 1 - light;
  return t < 0.5 ? mixColor(stops[0], stops[1], t * 2) : mixColor(stops[1], stops[2], (t - 0.5) * 2);
}

export function drawSky(ctx, light, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, css(skyAt(SKY_TOP, light)));
  grad.addColorStop(0.62, css(skyAt(SKY_LOW, light)));
  grad.addColorStop(1, css(mixColor(skyAt(SKY_LOW, light), [30, 18, 52], 0.55)));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // The sun itself, sinking with the budget — the clock you can see.
  const sunX = lerp(150, VIEW.w - 150, 1 - light);
  const sunY = lerp(96, VIEW.hudH + 210, 1 - light);
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255,214,140,0.95)');
  glow.addColorStop(0.25, 'rgba(255,160,90,0.45)');
  glow.addColorStop(1, 'rgba(255,140,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();

  // Stars prick through as the light fails.
  if (light < 0.55) {
    ctx.fillStyle = `rgba(255,250,230,${(0.55 - light) * 1.5})`;
    for (let i = 0; i < 90; i++) {
      const sx = (i * 173.3) % VIEW.w;
      const sy = (i * 97.7) % 300;
      const tw = 0.6 + 0.4 * Math.sin(now * 2 + i);
      ctx.fillRect(sx, sy, 2, 2 * tw);
    }
  }

  // Distant hills and village roofs on the horizon.
  ctx.fillStyle = 'rgba(38,24,70,0.85)';
  ctx.beginPath();
  ctx.moveTo(0, VIEW.hudH + 150);
  for (let x = 0; x <= VIEW.w; x += 64) {
    ctx.lineTo(x, VIEW.hudH + 118 + Math.sin(x * 0.011 + 2) * 26);
  }
  ctx.lineTo(VIEW.w, VIEW.h); ctx.lineTo(0, VIEW.h); ctx.closePath(); ctx.fill();
}

const TILE_PX = 46;

function cameraFor(run) {
  const { cols, rows } = run.level;
  const viewW = VIEW.w, viewH = VIEW.h - VIEW.hudH;
  const worldW = cols * TILE_PX, worldH = rows * TILE_PX;
  let camX = run.player.px * TILE_PX + TILE_PX / 2 - viewW / 2;
  let camY = run.player.py * TILE_PX + TILE_PX / 2 - viewH / 2;
  camX = worldW <= viewW ? (worldW - viewW) / 2 : Math.max(0, Math.min(worldW - viewW, camX));
  camY = worldH <= viewH ? (worldH - viewH) / 2 : Math.max(0, Math.min(worldH - viewH, camY));
  return { camX, camY };
}

export function tileAtScreen(run, sx, sy) {
  const { camX, camY } = cameraFor(run);
  return {
    x: Math.floor((sx + camX) / TILE_PX),
    y: Math.floor((sy - VIEW.hudH + camY) / TILE_PX),
  };
}

export function drawMaze(ctx, run, now, particles) {
  const { level } = run;
  const light = lightFraction(run);
  const { camX, camY } = cameraFor(run);
  const shadowLen = lerp(6, 34, 1 - light);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, VIEW.hudH, VIEW.w, VIEW.h - VIEW.hudH);
  ctx.clip();
  ctx.translate(-camX, VIEW.hudH - camY);

  // Ground: packed-earth paths between hedge walls, cooling as dusk falls.
  const pathCol = mixColor([232, 178, 116], [92, 70, 96], 1 - light);
  const pathAlt = mixColor([222, 164, 102], [84, 62, 90], 1 - light);
  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.cols; x++) {
    const t = level.grid[y][x];
    if (t === TILE.WALL) continue;
    ctx.fillStyle = css((x + y) % 2 ? pathCol : pathAlt);
    ctx.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
  }

  // The walk already taken, dotted in pale chalk.
  ctx.fillStyle = 'rgba(255,246,220,0.5)';
  for (const p of run.trail) {
    ctx.beginPath();
    ctx.arc(p.x * TILE_PX + TILE_PX / 2, p.y * TILE_PX + TILE_PX / 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wall shadows stretch east as the sun sinks — the visible clock.
  ctx.fillStyle = `rgba(30,18,60,${0.18 + (1 - light) * 0.3})`;
  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.cols; x++) {
    if (level.grid[y][x] !== TILE.WALL) continue;
    ctx.beginPath();
    const px = x * TILE_PX, py = y * TILE_PX;
    ctx.moveTo(px + TILE_PX, py + 6);
    ctx.lineTo(px + TILE_PX + shadowLen, py + 6 + shadowLen * 0.35);
    ctx.lineTo(px + TILE_PX + shadowLen, py + TILE_PX + shadowLen * 0.35);
    ctx.lineTo(px + TILE_PX, py + TILE_PX);
    ctx.closePath(); ctx.fill();
  }

  // Hedge walls with a lit rim on the sun side.
  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.cols; x++) {
    if (level.grid[y][x] !== TILE.WALL) continue;
    const px = x * TILE_PX, py = y * TILE_PX;
    const hedge = mixColor([64, 110, 66], [26, 44, 52], 1 - light);
    ctx.fillStyle = css(hedge);
    roundRect(ctx, px + 1, py + 1, TILE_PX - 2, TILE_PX - 2, 9); ctx.fill();
    ctx.fillStyle = css(mixColor(hedge, [255, 190, 110], 0.35 * light + 0.08));
    roundRect(ctx, px + 3, py + 3, TILE_PX - 6, 12, 6); ctx.fill();
    // Deterministic leaf speckle.
    ctx.fillStyle = 'rgba(255,230,180,0.13)';
    const s1 = (x * 31 + y * 17) % 30, s2 = (x * 13 + y * 29) % 30;
    ctx.fillRect(px + 6 + s1, py + 8 + s2, 3, 3);
    ctx.fillRect(px + 34 - s2, py + 30 - s1 / 2, 3, 3);
  }

  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.cols; x++) {
    drawTileProp(ctx, run, level.grid[y][x], x, y, now, light);
  }

  drawHomeGate(ctx, run, now);
  drawWalker(ctx, run, now);
  drawParticles(ctx, particles);

  // Darkness closes in; the lantern holds it back.
  if (light < 0.72) {
    const px = run.player.px * TILE_PX + TILE_PX / 2;
    const py = run.player.py * TILE_PX + TILE_PX / 2;
    const radius = (run.hasLantern ? 330 : 215) * (0.45 + light);
    const dark = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius * 1.9);
    dark.addColorStop(0, 'rgba(10,8,36,0)');
    dark.addColorStop(1, `rgba(10,8,36,${0.78 - light * 0.55})`);
    ctx.fillStyle = dark;
    ctx.fillRect(camX - 60, camY - 60, VIEW.w + 120, VIEW.h + 120);
  }
  ctx.restore();
}

function drawTileProp(ctx, run, tile, x, y, now, light) {
  const px = x * TILE_PX, py = y * TILE_PX, c = TILE_PX / 2;
  const bob = Math.sin(now * 3 + x * 1.7 + y) * 2.5;
  if (tile === TILE.RIVER) {
    ctx.fillStyle = css(mixColor([70, 140, 190], [36, 52, 110], 1 - light));
    ctx.fillRect(px, py, TILE_PX, TILE_PX);
    ctx.strokeStyle = 'rgba(220,240,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const off = (now * 26 + y * 13) % 22;
    ctx.moveTo(px + 4, py + 12 + off * 0.4);
    ctx.quadraticCurveTo(px + c, py + 6 + off * 0.4, px + TILE_PX - 4, py + 12 + off * 0.4);
    ctx.stroke();
  } else if (tile === TILE.BRIDGE) {
    ctx.fillStyle = css(mixColor([70, 140, 190], [36, 52, 110], 1 - light));
    ctx.fillRect(px, py, TILE_PX, TILE_PX);
    ctx.fillStyle = '#a9743f';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 2, py + 4 + i * 11, TILE_PX - 4, 8);
    ctx.fillStyle = 'rgba(60,36,18,0.8)';
    ctx.fillRect(px + 8, py + 2, 3, TILE_PX - 4);
    ctx.fillRect(px + TILE_PX - 11, py + 2, 3, TILE_PX - 4);
  } else if (tile === TILE.KEY) {
    glowDot(ctx, px + c, py + c + bob, 17, 'rgba(255,205,90,0.5)');
    ctx.strokeStyle = '#ffd25e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px + c - 6, py + c + bob, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + c, py + c + bob); ctx.lineTo(px + c + 14, py + c + bob);
    ctx.moveTo(px + c + 10, py + c + bob); ctx.lineTo(px + c + 10, py + c + 7 + bob);
    ctx.stroke();
  } else if (tile === TILE.DOOR) {
    ctx.fillStyle = '#8a5a30';
    roundRect(ctx, px + 4, py + 2, TILE_PX - 8, TILE_PX - 4, 6); ctx.fill();
    ctx.fillStyle = '#6f4522';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 9 + i * 12, py + 4, 5, TILE_PX - 8);
    ctx.fillStyle = '#ffd25e';
    ctx.beginPath(); ctx.arc(px + c, py + c, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5c3a14';
    ctx.fillRect(px + c - 1.5, py + c, 3, 7);
  } else if (tile === TILE.LANTERN) {
    glowDot(ctx, px + c, py + c + bob, 24, 'rgba(255,190,90,0.55)');
    ctx.fillStyle = '#3c2a4d';
    roundRect(ctx, px + c - 9, py + c - 13 + bob, 18, 26, 7); ctx.fill();
    ctx.fillStyle = '#ffcf7d';
    roundRect(ctx, px + c - 6, py + c - 9 + bob, 12, 18, 5); ctx.fill();
    ctx.strokeStyle = '#3c2a4d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px + c, py + c - 15 + bob, 6, Math.PI, 0); ctx.stroke();
  } else if (tile === TILE.STAR) {
    glowDot(ctx, px + c, py + c + bob, 15, 'rgba(255,230,150,0.5)');
    drawStar(ctx, px + c, py + c + bob, 11, '#ffe58a');
  } else if (tile === TILE.SHADOW_GATE) {
    const open = shadowGateOpen(run);
    if (open) {
      ctx.fillStyle = 'rgba(120,90,190,0.35)';
      roundRect(ctx, px + 3, py + 3, TILE_PX - 6, TILE_PX - 6, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(210,190,255,0.9)';
      ctx.setLineDash([5, 5]); ctx.lineWidth = 2.5;
      roundRect(ctx, px + 5, py + 5, TILE_PX - 10, TILE_PX - 10, 7); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e9defc';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('shortcut', px + c, py + c + 5);
    } else {
      ctx.fillStyle = '#241a44';
      roundRect(ctx, px + 1, py + 1, TILE_PX - 2, TILE_PX - 2, 9); ctx.fill();
      ctx.fillStyle = 'rgba(190,170,240,0.6)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('shadow', px + c, py + c + 4);
    }
  } else if (tile === TILE.START) {
    ctx.fillStyle = 'rgba(255,246,220,0.85)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('start', px + c, py + TILE_PX - 6);
  }
}

// The way out, impossible to miss: a house with a lit window and a gold halo.
function drawHomeGate(ctx, run, now) {
  const { home } = run.level;
  const px = home.x * TILE_PX, py = home.y * TILE_PX, c = TILE_PX / 2;
  const pulse = 1 + Math.sin(now * 2.6) * 0.12;
  glowDot(ctx, px + c, py + c, 44 * pulse, 'rgba(255,196,80,0.55)');
  ctx.fillStyle = '#fff1d6';
  roundRect(ctx, px + 7, py + 18, TILE_PX - 14, TILE_PX - 20, 4); ctx.fill();
  ctx.fillStyle = '#c6533a';
  ctx.beginPath();
  ctx.moveTo(px + 2, py + 20); ctx.lineTo(px + c, py + 3); ctx.lineTo(px + TILE_PX - 2, py + 20);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffca5f';
  roundRect(ctx, px + c - 7, py + 27, 14, 15, 3); ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(px + c - 1, py + 27, 2, 15);
  ctx.fillStyle = '#fff6e8';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOME', px + c, py - 6);
}

// The walker: a kid in a red cap, scarf trailing, lantern swinging if carried.
function drawWalker(ctx, run, now) {
  const p = run.player;
  const px = p.px * TILE_PX + TILE_PX / 2;
  const py = p.py * TILE_PX + TILE_PX / 2;
  const walking = Math.abs(p.px - p.x) + Math.abs(p.py - p.y) > 0.02;
  const bob = walking ? Math.abs(Math.sin(now * 16)) * 3 : Math.sin(now * 2.4) * 1.2;
  const bumpX = run.bump > 0 ? Math.sin(run.bump * 22) * 2.5 * run.bump : 0;

  ctx.fillStyle = 'rgba(30,18,50,0.35)';
  ctx.beginPath(); ctx.ellipse(px, py + 17, 13, 5, 0, 0, Math.PI * 2); ctx.fill();

  const x = px + bumpX, y = py - bob;
  // Scarf
  ctx.strokeStyle = '#e8b13c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - p.facing * 4, y - 2);
  ctx.quadraticCurveTo(x - p.facing * 16, y + 2 + Math.sin(now * 6) * 2, x - p.facing * 22, y + 9);
  ctx.stroke();
  // Body and legs
  ctx.fillStyle = '#2e7f86';
  roundRect(ctx, x - 9, y - 4, 18, 19, 7); ctx.fill();
  ctx.fillStyle = '#31456e';
  const legSwing = walking ? Math.sin(now * 16) * 6 : 0;
  roundRect(ctx, x - 8 + legSwing * 0.5, y + 13, 7, 9, 3); ctx.fill();
  roundRect(ctx, x + 1 - legSwing * 0.5, y + 13, 7, 9, 3); ctx.fill();
  // Head and red cap
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(x, y - 13, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c93b2e';
  ctx.beginPath(); ctx.arc(x, y - 16, 10.5, Math.PI, 0); ctx.fill();
  ctx.fillRect(x + (p.facing > 0 ? 2 : -15), y - 17, 13, 4);
  ctx.fillStyle = '#2b1c34';
  ctx.beginPath(); ctx.arc(x + p.facing * 4.5, y - 12, 1.7, 0, Math.PI * 2); ctx.fill();

  if (run.hasLantern) {
    const lx = x + p.facing * 16, ly = y + 8 + Math.sin(now * 5) * 2;
    glowDot(ctx, lx, ly, 30, 'rgba(255,196,90,0.6)');
    ctx.fillStyle = '#3c2a4d';
    roundRect(ctx, lx - 6, ly - 8, 12, 17, 5); ctx.fill();
    ctx.fillStyle = '#ffcf7d';
    roundRect(ctx, lx - 3.5, ly - 5, 7, 11, 3); ctx.fill();
  }
}

export function spawnParticles(particles, x, y, kind) {
  const colors = {
    step: 'rgba(255,230,190,', star: 'rgba(255,229,138,', key: 'rgba(255,210,94,',
    home: 'rgba(255,196,80,', collapse: 'rgba(150,190,230,', lantern: 'rgba(255,190,90,',
  };
  const n = kind === 'home' ? 60 : 14;
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * (kind === 'home' ? 260 : 120),
      vy: -Math.random() * (kind === 'home' ? 240 : 90) - 20,
      life: 0.9 + Math.random() * 0.7,
      age: 0,
      color: colors[kind] || colors.step,
      size: 2 + Math.random() * 3.5,
    });
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color + (a * 0.9) + ')';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
}

export function updateParticles(particles, dt) {
  for (const p of particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i].age >= particles[i].life) particles.splice(i, 1);
  }
}

// Fireflies drift up as the dark arrives.
export function drawFireflies(ctx, light, now) {
  if (light > 0.6) return;
  const alpha = Math.min(0.9, (0.6 - light) * 1.8);
  for (let i = 0; i < 26; i++) {
    const fx = ((i * 211.7 + now * (9 + i % 5)) % (VIEW.w + 80)) - 40;
    const fy = VIEW.hudH + 90 + ((i * 131.3) % 480) + Math.sin(now * 1.7 + i * 2.1) * 16;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(now * 2.2 + i * 1.3));
    glowDot(ctx, fx, fy, 9, `rgba(255,240,160,${alpha * tw * 0.5})`);
    ctx.fillStyle = `rgba(255,246,190,${alpha * tw})`;
    ctx.beginPath(); ctx.arc(fx, fy, 2.1, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- HUD: the economy, always on screen -----------------------------------

export function drawHud(ctx, run, now, muted) {
  ctx.fillStyle = 'rgba(24,14,48,0.88)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.hudH);
  ctx.fillStyle = 'rgba(255,190,110,0.5)';
  ctx.fillRect(0, VIEW.hudH - 2, VIEW.w, 2);

  const light = lightFraction(run);
  const home = stepsHome(run);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText(run.level.def.name, 18, 30);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('every step costs a minute of light', 18, 54);

  // Sun bar: light left against the steps still needed to get home.
  const barX = 330, barW = 430, barY = 16, barH = 20;
  ctx.fillStyle = 'rgba(255,246,232,0.16)';
  roundRect(ctx, barX, barY, barW, barH, 10); ctx.fill();
  const danger = home !== null && run.lightLeft < home;
  const sunGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  sunGrad.addColorStop(0, danger ? '#ff5a4e' : '#ff9a4e');
  sunGrad.addColorStop(1, danger ? '#ff8a5e' : '#ffd25e');
  ctx.fillStyle = sunGrad;
  roundRect(ctx, barX, barY, Math.max(14, barW * light), barH, 10); ctx.fill();
  if (home !== null) {
    const needX = barX + barW * Math.min(1, home / run.level.lightBudget);
    ctx.fillStyle = '#fff6e8';
    ctx.fillRect(needX - 1.5, barY - 4, 3, barH + 8);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('home', needX, barY - 5);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = 'bold 20px system-ui, sans-serif';
  const lightText = 'Light ' + Math.max(0, run.lightLeft);
  ctx.fillText(lightText, barX, 62);
  ctx.fillStyle = danger ? '#ff8a7a' : '#ffe1a8';
  const homeText = home === null ? 'No way home?!' : home + ' steps home';
  ctx.fillText(homeText, barX + 150, 62);
  if (danger) {
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('not enough light — hurry!', barX + 372, 62);
  }

  // Counted run: time, steps, key, stars.
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.font = 'bold 21px system-ui, sans-serif';
  const mm = Math.floor(run.seconds / 60), ss = Math.floor(run.seconds % 60);
  ctx.fillText('Time ' + mm + ':' + String(ss).padStart(2, '0') + '   Steps ' + run.steps, VIEW.w - 18, 30);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  const kit = (run.hasKey ? 'Key held  ' : '') + (run.hasLantern ? 'Lantern lit  ' : '') +
    'Stars ' + run.starsGot + '/' + run.level.starSpots.length + (muted ? '   (muted)' : '');
  ctx.fillText(kit, VIEW.w - 18, 56);

  if (run.message && now < run.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 21px system-ui, sans-serif';
    const w = ctx.measureText(run.message).width + 44;
    ctx.fillStyle = 'rgba(24,14,48,0.85)';
    roundRect(ctx, VIEW.w / 2 - w / 2, VIEW.h - 58, w, 40, 20); ctx.fill();
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(run.message, VIEW.w / 2, VIEW.h - 31);
  }
}

// The village map, inking in as you explore it.
export function drawMinimap(ctx, run) {
  const { level } = run;
  const cell = Math.max(4, Math.floor(196 / Math.max(level.cols, level.rows)));
  const mapW = level.cols * cell, mapH = level.rows * cell;
  const x0 = VIEW.w - mapW - 16, y0 = VIEW.hudH + 42;
  ctx.fillStyle = 'rgba(24,14,48,0.82)';
  roundRect(ctx, x0 - 10, y0 - 26, mapW + 20, mapH + 40, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,0.45)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x0 - 10, y0 - 26, mapW + 20, mapH + 40, 12); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('VILLAGE MAP', x0, y0 - 9);
  ctx.textAlign = 'right';
  ctx.fillStyle = DIM;
  ctx.fillText(Math.round(run.explored.size / (level.cols * level.rows) * 100) + '% inked', x0 + mapW, y0 - 9);
  ctx.textAlign = 'left';

  for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.cols; x++) {
    const seen = run.explored.has(x + ',' + y);
    const t = level.grid[y][x];
    if (!seen) {
      ctx.fillStyle = 'rgba(70,54,110,0.5)';
    } else if (t === TILE.WALL) ctx.fillStyle = '#3d6b46';
    else if (t === TILE.RIVER) ctx.fillStyle = '#4a8cc2';
    else if (t === TILE.HOME) ctx.fillStyle = '#ffca5f';
    else if (t === TILE.KEY || t === TILE.STAR || t === TILE.LANTERN) ctx.fillStyle = '#ffe58a';
    else if (t === TILE.DOOR) ctx.fillStyle = '#b07a3f';
    else if (t === TILE.SHADOW_GATE) ctx.fillStyle = shadowGateOpen(run) ? '#9a7fe0' : '#241a44';
    else ctx.fillStyle = '#e8c491';
    ctx.fillRect(x0 + x * cell, y0 + y * cell, cell - 0.5, cell - 0.5);
  }
  // Home is always marked — worth finding, never hidden.
  ctx.fillStyle = '#ffca5f';
  ctx.beginPath();
  ctx.arc(x0 + level.home.x * cell + cell / 2, y0 + level.home.y * cell + cell / 2, cell * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c93b2e';
  ctx.beginPath();
  ctx.arc(x0 + run.player.x * cell + cell / 2, y0 + run.player.y * cell + cell / 2, Math.max(3, cell * 0.62), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff6e8'; ctx.lineWidth = 1.5; ctx.stroke();
}

// A gold arrow at the screen edge pointing home when home is off-screen.
export function drawHomeCompass(ctx, run, now) {
  const { camX, camY } = cameraFor(run);
  const hx = run.level.home.x * TILE_PX + TILE_PX / 2 - camX;
  const hy = run.level.home.y * TILE_PX + TILE_PX / 2 - camY + VIEW.hudH;
  if (hx > 30 && hx < VIEW.w - 30 && hy > VIEW.hudH + 30 && hy < VIEW.h - 30) return;
  const cx = Math.max(44, Math.min(VIEW.w - 44, hx));
  const cy = Math.max(VIEW.hudH + 44, Math.min(VIEW.h - 44, hy));
  const angle = Math.atan2(hy - cy, hx - cx);
  const pulse = 1 + Math.sin(now * 4) * 0.15;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffca5f';
  ctx.beginPath();
  ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOME', cx, cy + 30);
}

// ---- Screens ---------------------------------------------------------------

export function drawTitle(ctx, game, now) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,12,44,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 92px Georgia, serif';
  ctx.shadowColor = 'rgba(255,150,70,0.8)';
  ctx.shadowBlur = 34;
  ctx.fillText('Labirin Senja', VIEW.w / 2, 196);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillStyle = '#ffd9a8';
  ctx.fillText('— home before dark —', VIEW.w / 2, 244);
  ctx.font = '21px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('The maze is the same every evening. The light is not.', VIEW.w / 2, 302);
  ctx.fillText('Every step costs a minute of sunlight. Wall-shadows swallow the shortcuts.', VIEW.w / 2, 334);
  ctx.fillText('Find the key, cross the planks, carry the lantern — and get home.', VIEW.w / 2, 366);

  const buttons = [];
  buttons.push(menuButton(ctx, VIEW.w / 2 - 170, 410, 340, 62, '▶  Walk home — 12 evenings', 'levels'));
  buttons.push(menuButton(ctx, VIEW.w / 2 - 170, 490, 340, 62, '∞  Run Home — endless dusks', 'endless'));
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Arrows / WASD to walk · click a tile or swipe · R restart · M mute', VIEW.w / 2, 606);
  if (game.totalStars > 0) {
    ctx.fillStyle = '#ffe58a';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('★ ' + game.totalStars + ' of 36 evening stars', VIEW.w / 2, 648);
  }
  return buttons;
}

export function drawLevelSelect(ctx, game) {
  ctx.fillStyle = 'rgba(20,12,44,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('Twelve Evenings Home', VIEW.w / 2, 92);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('Each walk teaches one new way the dusk can stop you.', VIEW.w / 2, 128);

  const buttons = [];
  const cardW = 272, cardH = 118, gap = 18;
  const x0 = VIEW.w / 2 - (cardW * 4 + gap * 3) / 2;
  game.levels.forEach((def, i) => {
    const cx = x0 + (i % 4) * (cardW + gap);
    const cy = 162 + Math.floor(i / 4) * (cardH + gap);
    const unlocked = i === 0 || game.progress[i - 1] > 0;
    const stars = game.progress[i] || 0;
    ctx.fillStyle = unlocked ? 'rgba(52,34,92,0.92)' : 'rgba(34,26,60,0.8)';
    roundRect(ctx, cx, cy, cardW, cardH, 16); ctx.fill();
    ctx.strokeStyle = unlocked ? 'rgba(255,190,110,0.65)' : 'rgba(160,150,190,0.3)';
    ctx.lineWidth = 2;
    roundRect(ctx, cx, cy, cardW, cardH, 16); ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = unlocked ? INK : 'rgba(220,210,240,0.45)';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText((i + 1) + '. ' + def.name, cx + 18, cy + 36);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    const tools = def.tools.length ? def.tools.join(' + ') : 'just walk';
    ctx.fillText(def.cols + '×' + def.rows + ' maze · ' + tools, cx + 18, cy + 62);
    ctx.font = (unlocked ? '20px' : '15px') + ' system-ui, sans-serif';
    ctx.fillStyle = unlocked ? '#ffe58a' : DIM;
    ctx.fillText(unlocked ? '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars) : 'locked — finish the evening before', cx + 18, cy + 94);
    if (game.bestTimes[i]) {
      ctx.textAlign = 'right';
      ctx.fillStyle = DIM;
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText('best ' + game.bestTimes[i], cx + cardW - 16, cy + 94);
    }
    if (unlocked) buttons.push({ x: cx, y: cy, w: cardW, h: cardH, action: 'level:' + i });
  });
  buttons.push(menuButton(ctx, VIEW.w / 2 - 110, 612, 220, 52, '← Back', 'title'));
  return buttons;
}

export function drawEndCard(ctx, game, run) {
  const home = run.state === 'home';
  ctx.fillStyle = 'rgba(16,10,40,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const cardW = 560, cardH = 430;
  const cx = VIEW.w / 2 - cardW / 2, cy = VIEW.h / 2 - cardH / 2;
  ctx.fillStyle = 'rgba(40,26,78,0.96)';
  roundRect(ctx, cx, cy, cardW, cardH, 24); ctx.fill();
  ctx.strokeStyle = home ? 'rgba(255,202,95,0.9)' : 'rgba(150,140,200,0.6)';
  ctx.lineWidth = 3;
  roundRect(ctx, cx, cy, cardW, cardH, 24); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = home ? '#ffe9c4' : '#cfc6ee';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText(home ? 'Home before dark!' : 'The dark caught you', VIEW.w / 2, cy + 84);
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = DIM;
  ctx.fillText(home
    ? 'The window is lit, dinner is warm, the maze keeps its shadows.'
    : 'Somewhere behind you, the shortcut closed. Tomorrow, walk smarter.',
    VIEW.w / 2, cy + 122);

  if (home) {
    for (let i = 0; i < 3; i++) {
      drawStar(ctx, VIEW.w / 2 - 64 + i * 64, cy + 178, 26,
        i < game.lastStars ? '#ffe58a' : 'rgba(160,150,200,0.35)');
    }
  }
  ctx.font = '21px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const mm = Math.floor(run.seconds / 60), ss = Math.floor(run.seconds % 60);
  const lines = [
    'Time ' + mm + ':' + String(ss).padStart(2, '0') + '    Steps ' + run.steps,
    'Light to spare ' + Math.max(0, run.lightLeft) + '    Dusk stars ' + run.starsGot + '/' + run.level.starSpots.length,
    home ? 'score ' + game.lastScore : 'the shortest walk was ' + run.level.shortestWalk + ' steps',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, cy + 238 + i * 36));

  const buttons = [];
  if (home && game.mode === 'levels' && game.levelIndex < game.levels.length - 1) {
    buttons.push(menuButton(ctx, VIEW.w / 2 - 250, cy + cardH - 86, 240, 56, 'Next evening →', 'next'));
  } else if (home && game.mode === 'endless') {
    buttons.push(menuButton(ctx, VIEW.w / 2 - 250, cy + cardH - 86, 240, 56, 'Next dusk →', 'next'));
  }
  buttons.push(menuButton(ctx, VIEW.w / 2 + 10, cy + cardH - 86, 240, 56,
    home ? '↻ Walk it again' : '↻ Try again', 'retry'));
  buttons.push(menuButton(ctx, VIEW.w / 2 - 110, cy + cardH - 22, 220, 44, 'Evenings', 'levels'));
  return buttons;
}

function menuButton(ctx, x, y, w, h, label, action) {
  ctx.fillStyle = 'rgba(255,150,80,0.92)';
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,196,0.9)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, h / 2); ctx.stroke();
  ctx.fillStyle = '#341a10';
  ctx.font = 'bold ' + Math.min(23, h * 0.42) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 8);
  return { x, y, w, h, action };
}

function glowDot(ctx, x, y, radius, color) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function drawStar(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
